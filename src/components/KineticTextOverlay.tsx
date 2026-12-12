import React, { useEffect, useRef, useState } from 'react';
import { getDevicePerfTier } from '../utils/deviceTier';

interface KineticGlyph {
  id: number;
  text: string;
  x: number;
  y: number;
  driftX: number;
  tiltDeg: number;
  hueIndex: number;
}

const GRADIENT_CLASSES = [
  'from-[#38BDF8] via-[#818CF8] to-[#C084FC]',
  'from-[#22D3EE] via-[#0284C7] to-[#7C3AED]',
  'from-[#F472B6] via-[#C084FC] to-[#38BDF8]',
  'from-[#34D399] via-[#38BDF8] to-[#818CF8]',
];

function isAnimatableTextControl(
  el: EventTarget | null
): el is HTMLInputElement | HTMLTextAreaElement {
  if (!el || !(el instanceof HTMLElement)) return false;
  if (el instanceof HTMLTextAreaElement) {
    return !el.readOnly && !el.disabled;
  }
  if (el instanceof HTMLInputElement) {
    if (el.readOnly || el.disabled) return false;
    const type = (el.type || 'text').toLowerCase();
    return (
      type === 'text' ||
      type === 'search' ||
      type === 'email' ||
      type === 'url' ||
      type === 'tel'
    );
  }
  return false;
}

export const KineticTextOverlay: React.FC<{ disabled?: boolean }> = ({
  disabled = false,
}) => {
  const [glyphs, setGlyphs] = useState<KineticGlyph[]>([]);
  const nextIdRef = useRef(1);
  const prevValuesRef = useRef(new WeakMap<HTMLElement, string>());
  const typingTimersRef = useRef(new WeakMap<HTMLElement, number>());
  const measureCtxRef = useRef<CanvasRenderingContext2D | null>(null);

  useEffect(() => {
    if (disabled) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const getMeasureCtx = () => {
      if (!measureCtxRef.current && typeof document !== 'undefined') {
        const c = document.createElement('canvas');
        measureCtxRef.current = c.getContext('2d');
      }
      return measureCtxRef.current;
    };

    const spawnGlyph = (el: HTMLInputElement | HTMLTextAreaElement, text: string) => {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const style = window.getComputedStyle(el);
      const paddingLeft = parseFloat(style.paddingLeft || '12') || 12;
      const paddingRight = parseFloat(style.paddingRight || '12') || 12;

      const caretIndex = el.selectionStart ?? el.value.length;
      const fullBefore = el.value.slice(0, caretIndex);
      const lastLine = fullBefore.split('\n').pop() || '';

      let caretX = rect.left + paddingLeft + Math.min(rect.width * 0.45, lastLine.length * 7.5);
      const ctx = getMeasureCtx();
      if (ctx) {
        ctx.font = `${style.fontWeight || '400'} ${style.fontSize || '14px'} ${
          style.fontFamily || 'sans-serif'
        }`;
        const measured = ctx.measureText(lastLine).width;
        const scrollLeft = el.scrollLeft || 0;
        const innerOffset = Math.max(
          8,
          Math.min(rect.width - paddingRight - 14, paddingLeft + measured - scrollLeft)
        );
        caretX = rect.left + innerOffset;
      }

      const lineCount = Math.max(1, fullBefore.split('\n').length);
      const lineHeight = parseFloat(style.lineHeight || '20') || 20;
      const approxTopOffset =
        el instanceof HTMLTextAreaElement
          ? Math.min(rect.height - 18, Math.max(4, (lineCount - 1) * lineHeight - el.scrollTop))
          : 2;

      const id = nextIdRef.current++;
      const driftX = (Math.random() - 0.5) * 20;
      const tiltDeg = (Math.random() - 0.5) * 14;
      const hueIndex = id % GRADIENT_CLASSES.length;

      const tier = getDevicePerfTier();
      const maxPrev = tier === 'low' ? 3 : tier === 'mid' ? 7 : 17;

      setGlyphs((prev) => [
        ...prev.slice(-maxPrev),
        {
          id,
          text,
          x: caretX,
          y: Math.max(14, rect.top + approxTopOffset),
          driftX,
          tiltDeg,
          hueIndex,
        },
      ]);

      window.setTimeout(() => {
        setGlyphs((prev) => prev.filter((g) => g.id !== id));
      }, 680);
    };

    const pulseInputGlow = (el: HTMLElement) => {
      el.classList.add('oe-input-typing');
      const prevTimer = typingTimersRef.current.get(el);
      if (prevTimer) window.clearTimeout(prevTimer);
      const timer = window.setTimeout(() => {
        el.classList.remove('oe-input-typing');
      }, 260);
      typingTimersRef.current.set(el, timer);
    };

    const onFocusIn = (e: FocusEvent) => {
      if (!isAnimatableTextControl(e.target)) return;
      prevValuesRef.current.set(e.target, e.target.value);
    };

    const onInput = (e: Event) => {
      if (!isAnimatableTextControl(e.target)) return;
      const inputEvent = e as InputEvent;
      if (inputEvent.isComposing) return;

      const el = e.target;
      const prevVal = prevValuesRef.current.get(el) ?? '';
      const nextVal = el.value;
      prevValuesRef.current.set(el, nextVal);

      if (nextVal.length < prevVal.length) {
        return;
      }

      let createdText = typeof inputEvent.data === 'string' ? inputEvent.data : '';
      if (!createdText && nextVal.length > prevVal.length) {
        createdText = nextVal.slice(prevVal.length);
      }
      const trimmed = createdText.trim();
      if (!trimmed) return;

      const displaySnippet =
        trimmed.length > 14 ? `${trimmed.slice(0, 12)}…` : trimmed;

      pulseInputGlow(el);
      spawnGlyph(el, displaySnippet);
    };

    document.addEventListener('focusin', onFocusIn, true);
    document.addEventListener('input', onInput, true);
    return () => {
      document.removeEventListener('focusin', onFocusIn, true);
      document.removeEventListener('input', onInput, true);
    };
  }, [disabled]);

  if (disabled || glyphs.length === 0) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[9999] overflow-hidden select-none"
    >
      {glyphs.map((g) => (
        <span
          key={g.id}
          className={`oe-kinetic-glyph bg-gradient-to-r ${GRADIENT_CLASSES[g.hueIndex]} bg-clip-text text-transparent font-display font-extrabold`}
          style={
            {
              left: `${g.x}px`,
              top: `${g.y}px`,
              '--oe-drift-x': `${g.driftX.toFixed(1)}px`,
              '--oe-tilt-deg': `${g.tiltDeg.toFixed(1)}deg`,
            } as React.CSSProperties
          }
        >
          {g.text}
        </span>
      ))}
    </div>
  );
};
