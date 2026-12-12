import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Compass,
  Pause,
  Play,
  RotateCcw,
  StepForward,
  Zap,
} from 'lucide-react';
import type { UILanguage } from '../types/workspace';
import { ScrollReveal3D } from './ScrollReveal3D';

interface ConceptLabProps {
  language: UILanguage;
  onLogDiscovery?: (topic: string, formula: string) => void;
}

type SimId = 'motion' | 'circuit' | 'trig';

export const ConceptLab: React.FC<ConceptLabProps> = ({
  onLogDiscovery,
}) => {
  const [activeSim, setActiveSim] = useState<SimId>('motion');
  const [playing, setPlaying] = useState(true);

  // Simulation 1: Kinematics (s = ut + 1/2 a t^2)
  const [useKmh, setUseKmh] = useState(true);
  const [uInput, setUInput] = useState(36); // 36 km/h = 10 m/s
  const [accel, setAccel] = useState(4); // m/s^2
  const [tSim, setTSim] = useState(2.0); // 0..6s
  const [motionPredict, setMotionPredict] = useState('');
  const [motionFeedback, setMotionFeedback] = useState<'none' | 'correct' | 'trap'>('none');

  // Simulation 2: Ohm's Law Circuit (V = I R)
  const [voltage, setVoltage] = useState(12); // V
  const [resistance, setResistance] = useState(6); // Ohm
  const [electronPhase, setElectronPhase] = useState(0);

  // Simulation 3: Trigonometry Unit Circle
  const [angleDeg, setAngleDeg] = useState(37); // 0..360

  const rafRef = useRef<number>(0);

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (activeSim === 'motion') {
        setTSim((prev) => (prev + dt > 6 ? 0 : Number((prev + dt).toFixed(3))));
      } else if (activeSim === 'circuit') {
        const current = voltage / Math.max(1, resistance);
        setElectronPhase((prev) => (prev + dt * (0.4 + current * 0.35)) % 1);
      } else {
        setAngleDeg((prev) => (prev + dt * 36) % 360);
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };
    rafRef.current = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafRef.current);
  }, [playing, activeSim, voltage, resistance]);

  // Derived Kinematics values
  const uMs = useMemo(() => (useKmh ? uInput / 3.6 : uInput), [useKmh, uInput]);
  const velocityNow = useMemo(() => uMs + accel * tSim, [uMs, accel, tSim]);
  const distanceNow = useMemo(
    () => uMs * tSim + 0.5 * accel * tSim * tSim,
    [uMs, accel, tSim]
  );
  const trapWrongDistance = useMemo(
    () => uInput * tSim + 0.5 * accel * tSim * tSim,
    [uInput, accel, tSim]
  );

  // Derived Circuit values
  const currentA = useMemo(() => voltage / Math.max(0.5, resistance), [voltage, resistance]);
  const powerW = useMemo(() => voltage * currentA, [voltage, currentA]);
  const circuitElevated = currentA > 4.0;

  // Derived Trig values
  const angleRad = (angleDeg * Math.PI) / 180;
  const sinVal = Math.sin(angleRad);
  const cosVal = Math.cos(angleRad);
  const tanVal = Math.abs(cosVal) < 0.01 ? null : sinVal / cosVal;

  const handleReset = () => {
    if (activeSim === 'motion') {
      setTSim(0);
      setMotionFeedback('none');
    } else if (activeSim === 'circuit') {
      setVoltage(12);
      setResistance(6);
    } else {
      setAngleDeg(30);
    }
  };

  const handleStep = () => {
    setPlaying(false);
    if (activeSim === 'motion') {
      setTSim((p) => (p + 0.5 > 6 ? 0 : Number((p + 0.5).toFixed(2))));
    } else if (activeSim === 'circuit') {
      setElectronPhase((p) => (p + 0.12) % 1);
    } else {
      setAngleDeg((p) => (Math.round(p) + 15) % 360);
    }
  };

  const checkMotionPredict = (e: React.FormEvent) => {
    e.preventDefault();
    const guess = Number(motionPredict);
    if (!Number.isFinite(guess)) return;
    const expectedAt4s = uMs * 4 + 0.5 * accel * 16;
    const trapAt4s = uInput * 4 + 0.5 * accel * 16;
    if (Math.abs(guess - expectedAt4s) <= 1.5) {
      setMotionFeedback('correct');
      onLogDiscovery?.(
        'Motion Unit Conversion (÷ 3.6)',
        `s = ut + ½at² = ${expectedAt4s.toFixed(1)} m at t=4s`
      );
    } else if (useKmh && Math.abs(guess - trapAt4s) <= 2) {
      setMotionFeedback('trap');
    } else {
      setMotionFeedback('trap');
    }
  };

  return (
    <div className="space-y-6">
      {/* Lab Selector Header */}
      <ScrollReveal3D direction="down" distancePx={54}>
        <div className="oe-win-static p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-display font-bold uppercase tracking-wider text-[var(--oe-cyan)]">
            Interactive Visual Concept Lab · Simulation Sandbox
          </p>
          <h2 className="font-display font-extrabold text-xl sm:text-2xl text-[var(--oe-ink)]">
            See Formulas Move Before Exam Day
          </h2>
          <p className="text-xs text-[var(--oe-muted)] mt-0.5">
            Manipulate variables live to eliminate unit-conversion, circuit, and trigonometry slips before solving board questions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl border border-[var(--oe-line)] bg-[var(--oe-surface-strong)]">
          {[
            { id: 'motion' as SimId, label: '01 · Motion & Units', icon: Activity },
            { id: 'circuit' as SimId, label: '02 · Ohm’s Law', icon: Zap },
            { id: 'trig' as SimId, label: '03 · Trig Circle', icon: Compass },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeSim === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSim(item.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-display font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#0284C7] text-white shadow-sm'
                    : 'text-[var(--oe-muted)] hover:text-[var(--oe-ink)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
        </div>
      </ScrollReveal3D>

      {/* Two-Zone Sandbox Layout: 7-col Interactive Stage + 5-col Control & Concept Deck */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* LEFT ZONE: Interactive Visual Canvas Stage */}
        <ScrollReveal3D direction="left" delayMs={40} distancePx={68} className="lg:col-span-7">
        <div className="h-full oe-win-static p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--oe-line)] pb-3">
            <span className="font-mono text-xs font-bold text-[var(--oe-cyan)]">
              {activeSim === 'motion'
                ? 's = ut + ½at²  ·  v = u + at'
                : activeSim === 'circuit'
                  ? 'V = I × R  ·  P = V × I'
                  : 'x = cos θ  ·  y = sin θ  ·  tan θ = y/x'}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                className="oe-btn-ink px-3 py-1.5 text-xs inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{playing ? 'Pause' : 'Play'}</span>
              </button>
              <button
                type="button"
                onClick={handleStep}
                className="oe-btn-ink px-3 py-1.5 text-xs inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <StepForward className="w-3.5 h-3.5" />
                <span>Step</span>
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="oe-btn-ink px-3 py-1.5 text-xs inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          {/* SIMULATION 1 STAGE: Kinematics Track + Live s(t) Curve */}
          {activeSim === 'motion' && (
            <div className="space-y-5">
              {/* Motion Track */}
              <div className="oe-subcard p-4 space-y-3">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-[var(--oe-muted)]">
                    t = {tSim.toFixed(2)} s
                  </span>
                  <span className="font-bold text-[var(--oe-cyan)] tabular-nums">
                    v = {velocityNow.toFixed(1)} m/s · s = {distanceNow.toFixed(1)} m
                  </span>
                </div>
                <div className="relative h-14 rounded-xl bg-slate-900/10 dark:bg-slate-950/60 border border-[var(--oe-line)] overflow-hidden flex items-center px-3">
                  {/* Distance grid markers */}
                  {[0, 25, 50, 75, 100].map((pct) => (
                    <div
                      key={pct}
                      className="absolute top-0 bottom-0 border-l border-dashed border-[var(--oe-line)]"
                      style={{ left: `${pct}%` }}
                    />
                  ))}
                  {/* Moving Cart */}
                  <div
                    className="relative z-10 w-10 h-7 rounded-lg bg-gradient-to-r from-[#0284C7] to-[#6366F1] text-white font-mono text-[10px] font-bold flex items-center justify-center shadow-md transition-[left] duration-75 ease-linear"
                    style={{
                      left: `${Math.min(88, (distanceNow / 160) * 88)}%`,
                    }}
                  >
                    m
                  </div>
                </div>
              </div>

              {/* Synchronized Displacement vs Time Coordinate Curve */}
              <div className="oe-subcard p-4">
                <p className="text-[11px] font-mono text-[var(--oe-muted)] mb-2">
                  Displacement Curve s(t) = ut + ½at² (0s → 6s)
                </p>
                <svg viewBox="0 0 360 150" className="w-full h-40 overflow-visible text-[var(--oe-ink)]">
                  {/* Axes */}
                  <line x1="36" y1="125" x2="345" y2="125" stroke="currentColor" strokeOpacity="0.25" />
                  <line x1="36" y1="12" x2="36" y2="125" stroke="currentColor" strokeOpacity="0.25" />
                  {/* Curve path */}
                  {(() => {
                    const maxS = Math.max(40, uMs * 6 + 0.5 * accel * 36);
                    const pts: string[] = [];
                    for (let i = 0; i <= 30; i++) {
                      const t = (i / 30) * 6;
                      const s = uMs * t + 0.5 * accel * t * t;
                      const x = 36 + (t / 6) * 300;
                      const y = 125 - (s / maxS) * 105;
                      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
                    }
                    const dotX = 36 + (tSim / 6) * 300;
                    const dotY = 125 - (distanceNow / maxS) * 105;
                    return (
                      <>
                        <polyline
                          fill="none"
                          stroke="#0EA5E9"
                          strokeWidth="3"
                          strokeLinecap="round"
                          points={pts.join(' ')}
                        />
                        <circle cx={dotX} cy={dotY} r="5.5" fill="#E11D48" stroke="#FFFFFF" strokeWidth="2" />
                        <text x={dotX + 8} y={Math.max(18, dotY - 6)} fontSize="10" fill="currentColor" className="font-mono">
                          {distanceNow.toFixed(1)}m
                        </text>
                      </>
                    );
                  })()}
                </svg>
              </div>
            </div>
          )}

          {/* SIMULATION 2 STAGE: Ohm's Law Circuit Loop + V-I Slope */}
          {activeSim === 'circuit' && (
            <div className="space-y-5">
              <div className="oe-subcard p-4">
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="font-mono text-[var(--oe-muted)]">
                    Circuit Loop · Drift Speed ∝ I
                  </span>
                  <span
                    className={`font-mono font-bold ${
                      circuitElevated ? 'text-[#E11D48] dark:text-[#FB7185]' : 'text-[#059669] dark:text-[#34D399]'
                    }`}
                  >
                    {circuitElevated ? '▲ ELEVATED CURRENT' : '● NOMINAL FLOW'} · {currentA.toFixed(2)} A
                  </span>
                </div>

                <svg viewBox="0 0 380 175" className="w-full h-44 text-[var(--oe-ink)]">
                  {/* Circuit wire rectangle */}
                  <rect
                    x="48"
                    y="30"
                    width="284"
                    height="115"
                    rx="14"
                    fill="none"
                    stroke={circuitElevated ? '#F59E0B' : '#0EA5E9'}
                    strokeWidth="4"
                    strokeOpacity="0.45"
                  />

                  {/* Moving electron charges along perimeter */}
                  {[0, 0.16, 0.33, 0.5, 0.66, 0.83].map((offset, idx) => {
                    const p = (electronPhase + offset) % 1;
                    let ex = 48;
                    let ey = 30;
                    if (p < 0.35) {
                      ex = 48 + (p / 0.35) * 284;
                      ey = 30;
                    } else if (p < 0.5) {
                      ex = 332;
                      ey = 30 + ((p - 0.35) / 0.15) * 115;
                    } else if (p < 0.85) {
                      ex = 332 - ((p - 0.5) / 0.35) * 284;
                      ey = 145;
                    } else {
                      ex = 48;
                      ey = 145 - ((p - 0.85) / 0.15) * 115;
                    }
                    return (
                      <circle
                        key={idx}
                        cx={ex}
                        cy={ey}
                        r="5"
                        fill={circuitElevated ? '#FB7185' : '#38BDF8'}
                      />
                    );
                  })}

                  {/* Battery node (Left) */}
                  <rect x="24" y="64" width="48" height="46" rx="10" fill="var(--oe-bg-elevated)" stroke="#0284C7" strokeWidth="2" />
                  <text x="48" y="91" textAnchor="middle" fontSize="12" fontWeight="700" fill="currentColor" className="font-mono">
                    {voltage}V
                  </text>

                  {/* Resistor / Load (Right) */}
                  <rect x="306" y="62" width="52" height="50" rx="10" fill="var(--oe-bg-elevated)" stroke="#7C3AED" strokeWidth="2" />
                  <text x="332" y="91" textAnchor="middle" fontSize="12" fontWeight="700" fill="currentColor" className="font-mono">
                    {resistance}Ω
                  </text>

                  {/* Glowing Bulb on Top Wire */}
                  <circle
                    cx="190"
                    cy="30"
                    r={14 + Math.min(10, powerW / 12)}
                    fill={circuitElevated ? '#F43F5E' : '#FBBF24'}
                    opacity={Math.min(0.45, 0.12 + powerW / 180)}
                  />
                  <circle cx="190" cy="30" r="11" fill="#FEF08A" stroke="#D97706" strokeWidth="2" />
                  <text x="190" y="60" textAnchor="middle" fontSize="11" fill="currentColor" className="font-mono">
                    Power P = {powerW.toFixed(1)} W
                  </text>
                </svg>
              </div>

              <div className="oe-subcard p-3.5 text-xs flex items-center justify-between">
                <span className="text-[var(--oe-muted)]">I = V / R Formula Check</span>
                <span className="font-mono font-bold text-[var(--oe-ink)] tabular-nums">
                  {voltage} V ÷ {resistance} Ω = {currentA.toFixed(2)} A
                </span>
              </div>
            </div>
          )}

          {/* SIMULATION 3 STAGE: Trigonometry Unit Circle + Wave Sync */}
          {activeSim === 'trig' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div className="oe-subcard p-3 flex items-center justify-center">
                <svg viewBox="-115 -115 230 230" className="w-52 h-52 text-[var(--oe-ink)]">
                  <circle cx="0" cy="0" r="85" fill="none" stroke="currentColor" strokeOpacity="0.22" strokeWidth="2" />
                  <line x1="-100" y1="0" x2="100" y2="0" stroke="currentColor" strokeOpacity="0.25" />
                  <line x1="0" y1="-100" x2="0" y2="100" stroke="currentColor" strokeOpacity="0.25" />
                  {(() => {
                    const px = cosVal * 85;
                    const py = -sinVal * 85;
                    return (
                      <>
                        {/* cos projection (adjacent) */}
                        <line x1="0" y1="0" x2={px} y2="0" stroke="#0EA5E9" strokeWidth="4" />
                        {/* sin projection (opposite) */}
                        <line x1={px} y1="0" x2={px} y2={py} stroke="#E11D48" strokeWidth="4" />
                        {/* radius vector */}
                        <line x1="0" y1="0" x2={px} y2={py} stroke="#7C3AED" strokeWidth="3" />
                        <circle cx={px} cy={py} r="6" fill="#7C3AED" stroke="#FFFFFF" strokeWidth="2" />
                      </>
                    );
                  })()}
                </svg>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="oe-subcard p-3 flex items-center justify-between">
                  <span className="font-bold text-[#E11D48] dark:text-[#FB7185]">sin({Math.round(angleDeg)}°)</span>
                  <span className="font-mono font-bold tabular-nums text-[var(--oe-ink)]">{sinVal.toFixed(3)}</span>
                </div>
                <div className="oe-subcard p-3 flex items-center justify-between">
                  <span className="font-bold text-[#0284C7] dark:text-[#38BDF8]">cos({Math.round(angleDeg)}°)</span>
                  <span className="font-mono font-bold tabular-nums text-[var(--oe-ink)]">{cosVal.toFixed(3)}</span>
                </div>
                <div className="oe-subcard p-3 flex items-center justify-between">
                  <span className="font-bold text-[#7C3AED] dark:text-[#C084FC]">tan({Math.round(angleDeg)}°)</span>
                  <span className="font-mono font-bold tabular-nums text-[var(--oe-ink)]">
                    {tanVal === null ? 'Undefined (∞)' : tanVal.toFixed(3)}
                  </span>
                </div>
                <div className="oe-subcard p-3 text-[11px] font-mono text-[var(--oe-muted)]">
                  Identity Check: sin²θ + cos²θ = {(sinVal * sinVal + cosVal * cosVal).toFixed(3)}
                </div>
              </div>
            </div>
          )}

          {/* Readout Footer */}
          <div className="text-xs text-[var(--oe-muted)] border-t border-[var(--oe-line)] pt-3 flex items-center justify-between">
            <span>Adjust parameters on the right to see real-time equation behavior.</span>
            <span className="font-mono text-[var(--oe-cyan)] font-semibold">Live Canvas</span>
          </div>
        </div>
        </ScrollReveal3D>

        {/* RIGHT ZONE: Labeled Sliders, Trap Alerts & Exam Mini-Challenge */}
        <ScrollReveal3D direction="right" delayMs={80} distancePx={68} className="lg:col-span-5">
        <div className="h-full oe-win-static p-5 sm:p-6 flex flex-col justify-between gap-4">
          {activeSim === 'motion' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display font-extrabold text-base text-[var(--oe-ink)]">
                  Motion Parameters
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setUseKmh((v) => !v);
                    setUInput((prev) => (useKmh ? Math.round(prev / 3.6) : Math.round(prev * 3.6)));
                  }}
                  className="px-3 py-1 rounded-lg border border-[var(--oe-line)] bg-[var(--oe-surface-strong)] text-xs font-mono font-bold text-[var(--oe-cyan)] cursor-pointer"
                >
                  Unit: {useKmh ? 'km/h (Exam Trap!)' : 'm/s (SI Unit)'}
                </button>
              </div>

              <label className="block space-y-1.5 text-xs">
                <div className="flex justify-between font-semibold">
                  <span className="text-[var(--oe-muted)]">Initial Velocity (u)</span>
                  <span className="font-mono text-[var(--oe-ink)] tabular-nums">
                    {uInput} {useKmh ? 'km/h' : 'm/s'} ({uMs.toFixed(1)} m/s)
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={useKmh ? 108 : 30}
                  step={useKmh ? 9 : 1}
                  value={uInput}
                  onChange={(e) => setUInput(Number(e.target.value))}
                  className="w-full accent-[#0284C7]"
                />
              </label>

              <label className="block space-y-1.5 text-xs">
                <div className="flex justify-between font-semibold">
                  <span className="text-[var(--oe-muted)]">Acceleration (a)</span>
                  <span className="font-mono text-[var(--oe-ink)] tabular-nums">{accel} m/s²</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={10}
                  step={0.5}
                  value={accel}
                  onChange={(e) => setAccel(Number(e.target.value))}
                  className="w-full accent-[#7C3AED]"
                />
              </label>

              <label className="block space-y-1.5 text-xs">
                <div className="flex justify-between font-semibold">
                  <span className="text-[var(--oe-muted)]">Time (t)</span>
                  <span className="font-mono text-[var(--oe-ink)] tabular-nums">{tSim.toFixed(1)} s</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={6}
                  step={0.2}
                  value={tSim}
                  onChange={(e) => {
                    setPlaying(false);
                    setTSim(Number(e.target.value));
                  }}
                  className="w-full accent-[#E11D48]"
                />
              </label>

              {useKmh && (
                <div className="p-3.5 rounded-xl border border-amber-500/40 bg-amber-500/10 text-xs space-y-1">
                  <p className="font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    ▲ SSC Lost-Mark Trap Active
                  </p>
                  <p className="text-[var(--oe-ink)] leading-relaxed">
                    Without dividing {uInput} km/h by 3.6, plugging raw km/h gives{' '}
                    <strong className="font-mono">{trapWrongDistance.toFixed(1)} m</strong> instead of the true{' '}
                    <strong className="font-mono text-emerald-600 dark:text-emerald-400">{distanceNow.toFixed(1)} m</strong>!
                  </p>
                </div>
              )}

              {/* Interactive Predict Check */}
              <form onSubmit={checkMotionPredict} className="oe-subcard p-3.5 space-y-2">
                <p className="text-xs font-bold text-[var(--oe-ink)]">
                  Predict: What is total distance s at t = 4s?
                </p>
                <div className="flex gap-2">
                  <input
                    type="number"
                    step="0.1"
                    value={motionPredict}
                    onChange={(e) => setMotionPredict(e.target.value)}
                    placeholder="Enter meters..."
                    className="oe-input flex-1 px-3 py-1.5 text-xs font-mono"
                  />
                  <button type="submit" className="oe-btn-sun px-3.5 py-1.5 text-xs cursor-pointer">
                    Check
                  </button>
                </div>
                {motionFeedback === 'correct' && (
                  <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Spot on! You converted units before substituting.
                  </p>
                )}
                {motionFeedback === 'trap' && (
                  <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                    Hint: First convert u = {uInput} {useKmh ? 'km/h ÷ 3.6' : 'm/s'} = {uMs.toFixed(1)} m/s, then compute {uMs.toFixed(1)}×4 + 0.5×{accel}×16.
                  </p>
                )}
              </form>
            </div>
          )}

          {activeSim === 'circuit' && (
            <div className="space-y-4">
              <h3 className="font-display font-extrabold text-base text-[var(--oe-ink)]">
                Circuit Controls (V = I × R)
              </h3>
              <label className="block space-y-1.5 text-xs">
                <div className="flex justify-between font-semibold">
                  <span className="text-[var(--oe-muted)]">Source Voltage (V)</span>
                  <span className="font-mono text-[var(--oe-ink)] tabular-nums">{voltage} V</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={24}
                  step={1}
                  value={voltage}
                  onChange={(e) => setVoltage(Number(e.target.value))}
                  className="w-full accent-[#0284C7]"
                />
              </label>

              <label className="block space-y-1.5 text-xs">
                <div className="flex justify-between font-semibold">
                  <span className="text-[var(--oe-muted)]">Load Resistance (R)</span>
                  <span className="font-mono text-[var(--oe-ink)] tabular-nums">{resistance} Ω</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={20}
                  step={1}
                  value={resistance}
                  onChange={(e) => setResistance(Number(e.target.value))}
                  className="w-full accent-[#7C3AED]"
                />
              </label>

              <div className="oe-subcard p-4 space-y-2 text-xs">
                <p className="font-bold text-[var(--oe-ink)]">Board Exam Insight</p>
                <p className="text-[var(--oe-muted)] leading-relaxed">
                  For a fixed voltage, halving Resistance (R) doubles Current (I) and quadruples Power dissipation (P = V²/R). Watch electron drift speed surge when R drops below 3 Ω!
                </p>
              </div>
            </div>
          )}

          {activeSim === 'trig' && (
            <div className="space-y-4">
              <h3 className="font-display font-extrabold text-base text-[var(--oe-ink)]">
                Unit Circle Angle Sweep
              </h3>
              <label className="block space-y-1.5 text-xs">
                <div className="flex justify-between font-semibold">
                  <span className="text-[var(--oe-muted)]">Angle (θ)</span>
                  <span className="font-mono text-[var(--oe-ink)] tabular-nums">{Math.round(angleDeg)}°</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={360}
                  step={1}
                  value={Math.round(angleDeg)}
                  onChange={(e) => {
                    setPlaying(false);
                    setAngleDeg(Number(e.target.value));
                  }}
                  className="w-full accent-[#7C3AED]"
                />
              </label>

              <div className="flex flex-wrap gap-1.5">
                {[0, 30, 45, 60, 90, 120, 180].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setPlaying(false);
                      setAngleDeg(preset);
                    }}
                    className="px-2.5 py-1 rounded-lg border border-[var(--oe-line)] bg-[var(--oe-surface-strong)] font-mono text-xs font-bold text-[var(--oe-ink)] hover:border-[var(--oe-cyan)] cursor-pointer"
                  >
                    {preset}°
                  </button>
                ))}
              </div>

              <div className="oe-subcard p-4 space-y-1.5 text-xs">
                <p className="font-bold text-[var(--oe-ink)]">Why tan(90°) is Undefined</p>
                <p className="text-[var(--oe-muted)] leading-relaxed">
                  Tap <strong>90°</strong> above: cos(90°) shrinks to 0 (no horizontal adjacent projection), so sin θ / cos θ divides by zero!
                </p>
              </div>
            </div>
          )}

          <div className="oe-subcard p-3.5 text-xs flex items-center justify-between gap-2">
            <span className="text-[var(--oe-muted)]">Ready to test this concept in a mock?</span>
            <button
              type="button"
              onClick={() =>
                onLogDiscovery?.(
                  activeSim === 'motion'
                    ? 'Kinematics Unit Lab'
                    : activeSim === 'circuit'
                      ? 'Ohm’s Law Circuit Lab'
                      : 'Trig Unit Circle Lab',
                  'Completed interactive visual verification'
                )
              }
              className="oe-btn-ink px-3 py-1.5 text-xs cursor-pointer whitespace-nowrap"
            >
              Save Insight ✓
            </button>
          </div>
        </div>
        </ScrollReveal3D>
      </div>
    </div>
  );
};
