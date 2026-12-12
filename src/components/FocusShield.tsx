import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Shield,
  ShieldAlert,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { getTranslations } from '../data/languages';
import { ScrollReveal3D } from './ScrollReveal3D';
import { ScrollTextReveal } from './ScrollTextReveal';
import type { DistractionDomain, FocusSessionLog, UILanguage } from '../types/workspace';
import { soundEngine } from '../utils/soundEngine';

interface FocusShieldProps {
  language: UILanguage;
  activeSubject: string;
  blocklist: DistractionDomain[];
  logs: FocusSessionLog[];
  onToggleDomain: (domain: string) => void;
  onAddDomain: (domain: string, category: DistractionDomain['category']) => void;
  onRemoveDomain: (domain: string) => void;
  onLogSession: (log: Omit<FocusSessionLog, 'id' | 'timestamp'>) => void;
}

export const FocusShield: React.FC<FocusShieldProps> = ({
  language,
  activeSubject,
  blocklist,
  logs,
  onToggleDomain,
  onAddDomain,
  onRemoveDomain,
  onLogSession,
}) => {
  const t = getTranslations(language);
  const [subject, setSubject] = useState(activeSubject || 'Physics (পদার্থবিজ্ঞান)');
  const [presetMinutes, setPresetMinutes] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [shieldActive, setShieldActive] = useState(true);
  const [ambientOn, setAmbientOn] = useState(false);
  const [interruptCount, setInterruptCount] = useState(0);
  const [newDomain, setNewDomain] = useState('');
  const [newCategory, setNewCategory] = useState<DistractionDomain['category']>('Social');
  const [sessionStatusMsg, setSessionStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (activeSubject) setSubject(activeSubject);
  }, [activeSubject]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          setRunning(false);
          soundEngine.playCompleteChord();
          soundEngine.stopAmbientMusic();
          setAmbientOn(false);
          onLogSession({
            subject,
            plannedMinutes: presetMinutes,
            completedMinutes: presetMinutes,
            blockedInterruptions: interruptCount,
            status: 'completed',
            note: 'Completed uninterrupted OpenExam Focus block.',
          });
          setSessionStatusMsg(`Completed ${presetMinutes}m Focus session for ${subject}.`);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, subject, presetMinutes, interruptCount, onLogSession]);

  const handleSelectPreset = (mins: number) => {
    setRunning(false);
    setPresetMinutes(mins);
    setSecondsLeft(mins * 60);
    setSessionStatusMsg(null);
  };

  const handleToggleRun = async () => {
    if (!running) {
      if (ambientOn) {
        await soundEngine.unlock();
        soundEngine.setOptions({ musicEnabled: true, sfxEnabled: true, volume: 0.45 });
        soundEngine.startAmbientMusic();
      }
      setSessionStatusMsg(null);
      setRunning(true);
    } else {
      soundEngine.stopAmbientMusic();
      setRunning(false);
    }
  };

  const handleEmergencyBreak = () => {
    const elapsed = Math.max(1, Math.round((presetMinutes * 60 - secondsLeft) / 60));
    setRunning(false);
    soundEngine.stopAmbientMusic();
    setAmbientOn(false);
    onLogSession({
      subject,
      plannedMinutes: presetMinutes,
      completedMinutes: elapsed,
      blockedInterruptions: interruptCount + 1,
      status: 'emergency-exit',
      note: 'Paused early — logged honestly so tomorrow adjusts gently.',
    });
    setSecondsLeft(presetMinutes * 60);
    setInterruptCount(0);
    setSessionStatusMsg('Logged an honest pause. Take a short stretch when ready.');
  };

  const handleToggleAmbient = async () => {
    const next = !ambientOn;
    setAmbientOn(next);
    if (next) {
      await soundEngine.unlock();
      soundEngine.setOptions({ musicEnabled: true, sfxEnabled: true, volume: 0.45 });
      if (running) soundEngine.startAmbientMusic();
    } else {
      soundEngine.stopAmbientMusic();
    }
  };

  const handleAddBlockDomain = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newDomain.trim().replace(/^https?:\/\//, '').replace(/\/$/, '');
    if (!cleaned) return;
    onAddDomain(cleaned, newCategory);
    setNewDomain('');
  };

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const pct =
    presetMinutes > 0
      ? Math.round(((presetMinutes * 60 - secondsLeft) / (presetMinutes * 60)) * 100)
      : 0;
  const blockedCount = blocklist.filter((d) => d.blocked).length;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6 sm:space-y-8">
      <ScrollReveal3D direction="left" distancePx={56}>
        <div>
          <ScrollTextReveal
            as="p"
            text={t.focusEyebrow}
            direction="left"
            staggerMs={26}
            className="font-display text-xs font-semibold tracking-[0.2em] uppercase text-[var(--oe-cyan)]"
          />
          <ScrollTextReveal
            as="h1"
            text={t.focusTitle}
            direction="split"
            staggerMs={40}
            className="mt-1 font-display font-extrabold text-2xl sm:text-4xl tracking-tight text-[var(--oe-ink)]"
          />
        </div>
      </ScrollReveal3D>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Pomodoro + Soundscape Focus Timer */}
        <ScrollReveal3D direction="left" distancePx={68} className="lg:col-span-6">
          <div className="h-full oe-win-static">
          <div className="oe-win-bar justify-between">
            <span>{t.navFocus} · {shieldActive ? 'Shield Armed' : 'Timer Only'}</span>
            <span className="font-mono tabular-nums">{pct}%</span>
          </div>

          <div className="p-6 sm:p-8 flex flex-col items-center text-center space-y-6">
            <div className="w-full max-w-sm">
              <label className="block text-xs font-semibold text-[var(--oe-muted)] mb-1.5 text-left">
                Current Focus Task / Subject
              </label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="oe-input w-full px-3.5 py-2.5 text-sm font-display font-semibold"
              />
            </div>

            {/* Duration Presets */}
            <div className="flex flex-wrap justify-center gap-2">
              {[15, 25, 45, 60].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => handleSelectPreset(m)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-mono font-bold border transition-colors cursor-pointer ${
                    presetMinutes === m
                      ? 'bg-[var(--oe-cyan)] text-white border-transparent'
                      : 'border-[var(--oe-line)] bg-[var(--oe-surface)] text-[var(--oe-ink)] hover:border-[var(--oe-cyan)]'
                  }`}
                >
                  {m}m
                </button>
              ))}
            </div>

            {/* Circular Readout */}
            <div className="relative w-44 h-44 sm:w-52 sm:h-52 rounded-full border-4 border-[var(--oe-cyan)]/60 flex flex-col items-center justify-center bg-gradient-to-b from-[#0E225C] to-[#060D24] text-white shadow-[0_0_48px_rgba(0,164,214,0.28)]">
              <p className="text-[11px] font-mono uppercase tracking-widest text-[#7DD3FC]">
                {running ? 'Focusing' : 'Ready'}
              </p>
              <p className="font-mono text-4xl sm:text-5xl font-bold tracking-tight tabular-nums mt-1">
                {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
              </p>
              <p className="text-xs text-sky-100/80 mt-1.5">
                {blockedCount} sites shielded
              </p>
            </div>

            {/* Controls */}
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleToggleRun}
                className="oe-btn-sun inline-flex items-center gap-2 px-6 py-3 text-sm cursor-pointer"
              >
                {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{running ? t.focusPauseBtn : t.focusStartBtn}</span>
              </button>

              <button
                type="button"
                onClick={handleToggleAmbient}
                className={`inline-flex items-center gap-1.5 px-4 py-3 rounded-full text-xs font-display font-bold border cursor-pointer ${
                  ambientOn
                    ? 'bg-[var(--oe-cyan)]/20 text-[var(--oe-cyan)] border-[var(--oe-cyan)]'
                    : 'border-[var(--oe-line)] bg-[var(--oe-surface)] text-[var(--oe-ink)] hover:border-[var(--oe-cyan)]'
                }`}
              >
                {ambientOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                <span>{ambientOn ? 'Ambient On' : 'Ambient Audio'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectPreset(presetMinutes)}
                aria-label="Reset focus timer"
                className="oe-btn-ink p-3 rounded-full cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>

            {/* Guardrails / Simulation of blocking impulse */}
            <div className="w-full pt-3 border-t border-[var(--oe-line)] flex flex-wrap items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => setInterruptCount((c) => c + 1)}
                className="oe-btn-ink inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5 text-[var(--oe-cyan)]" />
                <span>Log Blocked Urge ({interruptCount})</span>
              </button>

              {running && (
                <button
                  type="button"
                  onClick={handleEmergencyBreak}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-amber-700 dark:text-amber-300 border border-amber-500/40 bg-amber-500/15 cursor-pointer"
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>Emergency Pause</span>
                </button>
              )}
            </div>

            {sessionStatusMsg && (
              <p className="text-xs font-medium text-[var(--oe-cyan)] flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{sessionStatusMsg}</span>
              </p>
            )}
          </div>
          </div>
        </ScrollReveal3D>

        {/* Right: Distraction Blocker Rules & Session History */}
        <div className="lg:col-span-6 space-y-6">
          <ScrollReveal3D direction="right" delayMs={50} distancePx={68}>
            <div className="oe-win-static">
            <div className="oe-win-bar moss justify-between">
              <span>Distraction Blocker Rules</span>
              <button
                type="button"
                onClick={() => setShieldActive((v) => !v)}
                className="text-[11px] underline cursor-pointer"
              >
                {shieldActive ? 'Active' : 'Disabled'}
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-4">
              <form onSubmit={handleAddBlockDomain} className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={newDomain}
                  onChange={(e) => setNewDomain(e.target.value)}
                  placeholder="Add distracting site (e.g. twitch.tv)"
                  className="oe-input w-full sm:flex-1 sm:min-w-[180px] px-3 py-2 text-sm"
                />
                <select
                  value={newCategory}
                  onChange={(e) =>
                    setNewCategory(e.target.value as DistractionDomain['category'])
                  }
                  className="oe-input px-3 py-2 text-sm"
                >
                  <option value="Social">Social</option>
                  <option value="Video">Video</option>
                  <option value="Gaming">Gaming</option>
                  <option value="News">News</option>
                  <option value="Custom">Custom</option>
                </select>
                <button
                  type="submit"
                  className="oe-btn-ink px-4 py-2 text-xs inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Block</span>
                </button>
              </form>

              <div className="divide-y divide-[var(--oe-line)] max-h-60 overflow-y-auto">
                {blocklist.map((item) => (
                  <div
                    key={item.domain}
                    className="py-2.5 flex items-center justify-between gap-3 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-xs sm:text-sm font-medium truncate text-[var(--oe-ink)]">
                        {item.domain}
                      </p>
                      <span className="text-[11px] text-[var(--oe-muted)]">{item.category}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onToggleDomain(item.domain)}
                        className={`px-3 py-1 rounded-full text-xs font-bold border cursor-pointer ${
                          item.blocked
                            ? 'bg-[var(--oe-cyan)]/20 text-[var(--oe-cyan)] border-[var(--oe-cyan)]/45'
                            : 'border-[var(--oe-line)] text-[var(--oe-muted)]'
                        }`}
                      >
                        {item.blocked ? 'Blocked' : 'Allowed'}
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${item.domain}`}
                        onClick={() => onRemoveDomain(item.domain)}
                        className="p-1 text-[var(--oe-muted)] hover:text-rose-500 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            </div>
          </ScrollReveal3D>

          {/* Session Log */}
          <ScrollReveal3D direction="up" delayMs={90} distancePx={64}>
            <div className="oe-win-static">
            <div className="oe-win-bar deep">
              <span>Focus Session Log ({logs.length})</span>
            </div>
            <div className="p-5 space-y-2.5 max-h-56 overflow-y-auto">
              {logs.map((log) => (
                <div
                  key={log.id}
                  className="oe-subcard p-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-display font-bold truncate text-[var(--oe-ink)]">{log.subject}</p>
                    <p className="text-[var(--oe-muted)] mt-0.5 truncate">
                      {log.note || log.timestamp}
                    </p>
                  </div>
                  <div className="text-right shrink-0 font-mono tabular-nums">
                    <p className="font-bold text-[var(--oe-ink)]">
                      {log.completedMinutes}/{log.plannedMinutes}m
                    </p>
                    <span
                      className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] uppercase font-bold ${
                        log.status === 'completed'
                          ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-200 border border-emerald-500/35'
                          : 'bg-amber-500/20 text-amber-700 dark:text-amber-200 border border-amber-500/35'
                      }`}
                    >
                      {log.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
            </div>
          </ScrollReveal3D>
        </div>
      </div>
    </div>
  );
};
