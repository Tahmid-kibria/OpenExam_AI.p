import React, { useEffect, useRef } from 'react';
import type { ThemeMode, UserRole } from '../types/workspace';
import { useDevicePerfTier } from '../utils/deviceTier';

interface HeaderPixieLoopProps {
  themeMode: ThemeMode;
  role: UserRole;
  reduceMotion?: boolean;
}

interface AmbientMote {
  xFrac: number;
  yFrac: number;
  speed: number;
  phase: number;
  color: string;
  size: number;
}

export const HeaderPixieLoop: React.FC<HeaderPixieLoopProps> = ({
  themeMode,
  role,
  reduceMotion = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const perfTier = useDevicePerfTier();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isLow = perfTier === 'low';
    const isMid = perfTier === 'mid';
    const staticOnly = reduceMotion || isLow;

    const isLight = themeMode === 'light';
    const isTeacher = role === 'teacher';

    const palette = isTeacher
      ? ['#E11D48', '#F59E0B', '#FB7185', '#38BDF8']
      : ['#38BDF8', '#A855F7', '#FBBF24', '#22D3EE'];

    const motes: AmbientMote[] = Array.from({ length: isLow ? 8 : isMid ? 10 : 14 }, (_, i) => ({
      xFrac: (i + 0.5) / (isLow ? 8 : isMid ? 10 : 14),
      yFrac: i % 2 === 0 ? 0.18 + (i % 3) * 0.08 : 0.72 + (i % 3) * 0.07,
      speed: 0.015 + (i % 4) * 0.004,
      phase: i * 1.15,
      color: palette[i % palette.length],
      size: i % 3 === 0 ? 2 : 1.5,
    }));

    let width = 1;
    let height = 1;
    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const r = parent.getBoundingClientRect();
      const dpr = isLow || isMid ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, r.width);
      height = Math.max(1, r.height);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    let t = 0;
    let lastTime = performance.now();
    let lastDraw = 0;
    let raf = 0;

    const tick = (now: number) => {
      if (!staticOnly && isMid && now - lastDraw < 42) {
        raf = window.requestAnimationFrame(tick);
        return;
      }
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      lastDraw = now;
      if (!staticOnly) t += dt;

      ctx.clearRect(0, 0, width, height);

      for (const m of motes) {
        const x = ((m.xFrac + t * m.speed) % 1) * width;
        const y = height * m.yFrac + Math.sin(t * 1.8 + m.phase) * 2.5;
        const twinkle = 0.14 + 0.34 * (0.5 + 0.5 * Math.sin(t * 2.8 + m.phase));
        ctx.globalAlpha = isLight ? twinkle * 0.65 : twinkle;
        ctx.fillStyle = m.color;
        ctx.fillRect(Math.round(x), Math.round(y), m.size, m.size);
        if (twinkle > 0.42) {
          ctx.fillRect(Math.round(x) - 2, Math.round(y), 5, 1);
          ctx.fillRect(Math.round(x), Math.round(y) - 2, 1, 5);
        }
      }
      ctx.globalAlpha = 1;

      if (!staticOnly) {
        raf = window.requestAnimationFrame(tick);
      }
    };

    if (staticOnly) {
      tick(performance.now());
    } else {
      raf = window.requestAnimationFrame(tick);
    }

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [themeMode, role, reduceMotion, perfTier]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 w-full h-full rounded-full opacity-80"
    />
  );
};
