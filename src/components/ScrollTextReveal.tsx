import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useDevicePerfTier } from '../utils/deviceTier';

export type TextRevealDirection = 'up' | 'down' | 'left' | 'right' | 'split';

interface ScrollTextRevealProps {
  text: string;
  as?: 'h1' | 'h2' | 'h3' | 'p' | 'span' | 'div';
  className?: string;
  wordClassName?: string;
  style?: React.CSSProperties;
  direction?: TextRevealDirection;
  staggerMs?: number;
  durationMs?: number;
  baseDelayMs?: number;
  replayOnScroll?: boolean;
  immediate?: boolean;
}

function splitTokens(text: string): string[] {
  if (!text) return [];
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    try {
      const SegmenterCtor = (Intl as unknown as {
        Segmenter: new (
          locale?: string,
          opts?: { granularity: 'word' | 'grapheme' | 'sentence' }
        ) => {
          segment: (s: string) => Iterable<{ segment: string }>;
        };
      }).Segmenter;
      const seg = new SegmenterCtor(undefined, { granularity: 'word' });
      const parts: string[] = [];
      for (const item of seg.segment(text)) {
        parts.push(item.segment);
      }
      if (parts.length > 0) return parts;
    } catch {
      // Fallback below
    }
  }
  return text.split(/(\s+)/).filter((p) => p.length > 0);
}

export const ScrollTextReveal: React.FC<ScrollTextRevealProps> = ({
  text,
  as = 'span',
  className = '',
  wordClassName = '',
  style,
  direction = 'up',
  staggerMs = 34,
  durationMs = 560,
  baseDelayMs = 0,
  replayOnScroll = true,
  immediate = false,
}) => {
  const perfTier = useDevicePerfTier();
  const containerRef = useRef<HTMLElement | null>(null);
  const [visible, setVisible] = useState<boolean>(immediate || perfTier === 'low');
  const [scrollDir, setScrollDir] = useState<1 | -1>(1);
  const lastScrollYRef = useRef<number>(
    typeof window !== 'undefined' ? window.scrollY : 0
  );

  const tokens = useMemo(
    () => (perfTier === 'low' ? [] : splitTokens(text)),
    [text, perfTier]
  );

  useEffect(() => {
    if (perfTier === 'low') {
      setVisible(true);
      return;
    }

    const el = containerRef.current;
    if (!el) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      (window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
        document.documentElement.classList.contains('oe-reduce-motion'));

    if (prefersReduced || immediate) {
      setVisible(true);
      return;
    }

    const allowReplay = perfTier === 'high' && replayOnScroll;
    let removeScroll = () => {};

    if (perfTier === 'high') {
      const onScroll = () => {
        const y = window.scrollY;
        if (Math.abs(y - lastScrollYRef.current) > 2) {
          setScrollDir(y >= lastScrollYRef.current ? 1 : -1);
          lastScrollYRef.current = y;
        }
      };
      window.addEventListener('scroll', onScroll, { passive: true });
      removeScroll = () => window.removeEventListener('scroll', onScroll);
    }

    const rect = el.getBoundingClientRect();
    const vh = Math.max(1, window.innerHeight || 800);
    if (rect.top < vh * 0.98 && rect.bottom > 0) {
      const raf = window.requestAnimationFrame(() => setVisible(true));
      if (!allowReplay) {
        return () => {
          window.cancelAnimationFrame(raf);
          removeScroll();
        };
      }
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            if (!allowReplay) observer.disconnect();
          } else if (allowReplay) {
            setVisible(false);
          }
        }
      },
      { threshold: 0.02, rootMargin: '80px 0px 80px 0px' }
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
      removeScroll();
    };
  }, [text, immediate, replayOnScroll, perfTier]);

  const Tag = as;

  // LOW-END PHONES: Zero extra spans, zero observers, zero scroll listeners
  if (perfTier === 'low') {
    const lowClass = wordClassName ? `${className} ${wordClassName}`.trim() : className;
    return (
      <Tag className={lowClass} style={style}>
        {text}
      </Tag>
    );
  }

  let wordIndex = 0;
  const isMid = perfTier === 'mid';

  return (
    <Tag
      ref={containerRef as React.RefObject<never>}
      className={className}
      style={style}
      aria-label={text}
    >
      {tokens.map((tok, idx) => {
        if (/^\s+$/.test(tok)) {
          return (
            <React.Fragment key={`sp-${idx}`}>{tok}</React.Fragment>
          );
        }

        const currentWord = wordIndex++;
        const effectiveDir: 'up' | 'down' | 'left' | 'right' =
          direction === 'split'
            ? currentWord % 2 === 0
              ? 'left'
              : 'right'
            : direction === 'up' && scrollDir === -1
              ? 'down'
              : direction;

        let hiddenTransform = isMid
          ? 'translate3d(0, 14px, 0)'
          : 'translate3d(0, 115%, 0) rotateX(16deg)';
        if (effectiveDir === 'down') {
          hiddenTransform = isMid
            ? 'translate3d(0, -14px, 0)'
            : 'translate3d(0, -115%, 0) rotateX(-16deg)';
        } else if (effectiveDir === 'left') {
          hiddenTransform = isMid
            ? 'translate3d(-16px, 0, 0)'
            : 'translate3d(-34px, 24%, 0) skewX(6deg)';
        } else if (effectiveDir === 'right') {
          hiddenTransform = isMid
            ? 'translate3d(16px, 0, 0)'
            : 'translate3d(34px, 24%, 0) skewX(-6deg)';
        }

        const effectiveStagger = isMid ? Math.min(18, staggerMs) : staggerMs;
        const effectiveDuration = isMid ? Math.min(340, durationMs) : durationMs;
        const delay = Math.min(isMid ? 180 : 480, baseDelayMs + currentWord * effectiveStagger);

        return (
          <span
            key={`w-${idx}`}
            aria-hidden="true"
            className="inline-block overflow-hidden align-baseline py-[0.04em]"
          >
            <span
              className={wordClassName ? `inline-block ${wordClassName}` : 'inline-block'}
              style={{
                transform: visible
                  ? 'translate3d(0, 0, 0) rotateX(0deg) skewX(0deg)'
                  : hiddenTransform,
                opacity: visible ? 1 : 0,
                ...(isMid ? {} : { filter: visible ? 'blur(0px)' : 'blur(4px)' }),
                transitionProperty: isMid ? 'transform, opacity' : 'transform, opacity, filter',
                transitionDuration: `${effectiveDuration}ms`,
                transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
                transitionDelay: `${visible ? delay : 0}ms`,
              }}
            >
              {tok}
            </span>
          </span>
        );
      })}
    </Tag>
  );
};
