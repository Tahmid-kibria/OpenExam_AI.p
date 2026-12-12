import React, { useEffect, useRef } from 'react';
import { useDevicePerfTier } from '../utils/deviceTier';

export type ScrollRevealDirection = 'left' | 'right' | 'up' | 'down' | 'center';

interface ScrollReveal3DProps {
  children: React.ReactNode;
  className?: string;
  delayMs?: number;
  direction?: ScrollRevealDirection;
  tiltDirection?: 'left' | 'right' | 'center';
  variant?: 'rise' | 'zoom' | 'flip' | 'cascade' | 'wipe';
  scrub?: boolean;
  distancePx?: number;
}

export const ScrollReveal3D: React.FC<ScrollReveal3DProps> = ({
  children,
  className = '',
  delayMs = 0,
  direction,
  tiltDirection = 'center',
  variant = 'rise',
  scrub = true,
  distancePx = 76,
}) => {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const perfTier = useDevicePerfTier();

  const resolvedDir: ScrollRevealDirection =
    direction ?? (tiltDirection === 'center' ? 'up' : tiltDirection);

  useEffect(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      (window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
        document.documentElement.classList.contains('oe-reduce-motion'));

    if (prefersReduced) {
      inner.style.opacity = '1';
      inner.style.transform = 'none';
      inner.style.filter = 'none';
      inner.style.willChange = 'auto';
      return;
    }

    // LOW-END PHONES: Zero scroll listeners, zero rAF, zero blur, zero layout thrash.
    // Instant visibility for above-fold, ultra-snappy 1-shot CSS slide for below-fold.
    if (perfTier === 'low') {
      inner.style.filter = 'none';
      inner.style.willChange = 'auto';

      const rect = outer.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      if (rect.top < vh * 1.05) {
        inner.style.transition = 'none';
        inner.style.opacity = '1';
        inner.style.transform = 'none';
        return;
      }

      inner.style.opacity = '0.01';
      inner.style.transform = 'translate3d(0, 12px, 0)';
      inner.style.transition = 'transform 180ms ease-out, opacity 180ms ease-out';

      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              inner.style.opacity = '1';
              inner.style.transform = 'none';
              observer.disconnect();
            }
          }
        },
        { threshold: 0.02, rootMargin: '120px 0px 120px 0px' }
      );
      observer.observe(outer);
      return () => observer.disconnect();
    }

    // MID-RANGE PHONES: Single one-shot transition with pure GPU transform+opacity (NO scroll polling, NO blur)
    if (perfTier === 'mid') {
      inner.style.filter = 'none';
      inner.style.willChange = 'transform, opacity';

      const startX =
        resolvedDir === 'left' ? -24 : resolvedDir === 'right' ? 24 : 0;
      const startY =
        resolvedDir === 'down' ? -22 : resolvedDir === 'up' || resolvedDir === 'center' ? 26 : 14;
      const startScale = variant === 'zoom' ? 0.95 : 0.98;
      const clampedDelay = Math.min(120, delayMs);

      inner.style.transition = 'none';
      inner.style.opacity = '0.01';
      inner.style.transform = `translate3d(${startX}px, ${startY}px, 0) scale(${startScale})`;

      const rect = outer.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      if (rect.top < vh * 0.98 && rect.bottom > 0) {
        let raf1 = 0;
        let raf2 = 0;
        raf1 = window.requestAnimationFrame(() => {
          inner.style.transition = `transform 300ms cubic-bezier(0.22, 1, 0.36, 1) ${clampedDelay}ms, opacity 260ms ease-out ${clampedDelay}ms`;
          raf2 = window.requestAnimationFrame(() => {
            inner.style.opacity = '1';
            inner.style.transform = 'translate3d(0, 0, 0) scale(1)';
          });
        });
        return () => {
          window.cancelAnimationFrame(raf1);
          window.cancelAnimationFrame(raf2);
        };
      }

      inner.style.transition = `transform 320ms cubic-bezier(0.22, 1, 0.36, 1) ${clampedDelay}ms, opacity 280ms ease-out ${clampedDelay}ms`;

      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              inner.style.opacity = '1';
              inner.style.transform = 'translate3d(0, 0, 0) scale(1)';
              observer.disconnect();
            }
          }
        },
        { threshold: 0.04, rootMargin: '90px 0px 90px 0px' }
      );
      observer.observe(outer);
      return () => observer.disconnect();
    }

    // HIGH-END DEVICES: Full rich 3D parallax & scroll scrub, gated by near-viewport observer so offscreen blocks cost 0ms
    inner.style.transition = 'none';
    inner.style.willChange = 'transform, opacity';

    let rafId = 0;
    let currentEase = 0;
    let targetEase = 0;
    let currentParallaxY = 0;
    let currentParallaxX = 0;
    let targetParallaxY = 0;
    let targetParallaxX = 0;
    let currentVelTilt = 0;
    let targetVelTilt = 0;
    let lastScrollY = window.scrollY;
    let scrollDir: 1 | -1 = 1;
    let isNearViewport = true;
    const delayFactor = Math.min(0.32, delayMs * 0.0014);

    const computeTargets = () => {
      const rect = outer.getBoundingClientRect();
      const vh = Math.max(1, window.innerHeight || 800);
      const isMobile = window.innerWidth < 640;

      const centerNorm = (rect.top + rect.height * 0.5 - vh * 0.5) / (vh * 0.62);
      const clampedCenter = Math.max(-1.25, Math.min(1.25, centerNorm));

      const enterBottom = (vh + 36 - rect.top) / Math.min(vh * 0.42, 320);
      const enterTop = (rect.bottom + 36) / Math.min(vh * 0.36, 260);
      const rawProgress = Math.max(0, Math.min(1, Math.min(enterBottom, enterTop)));

      const shifted = Math.max(
        0,
        Math.min(1, (rawProgress - delayFactor) / Math.max(0.22, 1 - delayFactor))
      );
      targetEase = shifted * shifted * shifted * (shifted * (shifted * 6 - 15) + 10);

      if (scrub) {
        const yAmp = isMobile ? 8 : 20;
        const xAmp = isMobile ? 4 : 12;
        targetParallaxY = clampedCenter * yAmp;
        targetParallaxX =
          resolvedDir === 'left'
            ? -clampedCenter * xAmp
            : resolvedDir === 'right'
              ? clampedCenter * xAmp
              : 0;
      } else {
        targetParallaxY = 0;
        targetParallaxX = 0;
      }
    };

    const applyTransform = (ease: number, px: number, py: number, velTilt: number) => {
      const isMobile = window.innerWidth < 640;
      const inv = 1 - ease;
      const distX = isMobile ? Math.min(34, distancePx * 0.45) : distancePx;
      const distY = isMobile ? 30 : 48;

      let offsetX = 0;
      let offsetY = 0;
      let rotX = 0;
      let rotY = 0;
      let rotZ = 0;

      if (resolvedDir === 'left') {
        offsetX = -distX * inv;
        offsetY = (scrollDir === 1 ? 24 : -24) * inv;
        rotY = (isMobile ? 4.5 : 10.5) * inv;
        rotX = (scrollDir === 1 ? 5 : -5) * inv;
        rotZ = -1.6 * inv;
      } else if (resolvedDir === 'right') {
        offsetX = distX * inv;
        offsetY = (scrollDir === 1 ? 24 : -24) * inv;
        rotY = (isMobile ? -4.5 : -10.5) * inv;
        rotX = (scrollDir === 1 ? 5 : -5) * inv;
        rotZ = 1.6 * inv;
      } else if (resolvedDir === 'down') {
        offsetY = -distY * inv;
        rotX = -11 * inv;
      } else {
        offsetY = distY * scrollDir * inv;
        rotX = (variant === 'flip' ? 15 : 10) * scrollDir * inv;
      }

      const zOffset = inv * (variant === 'zoom' ? -84 : -52);
      const scale =
        variant === 'zoom'
          ? 0.88 + 0.12 * ease
          : variant === 'cascade'
            ? 0.92 + 0.08 * ease
            : 0.94 + 0.06 * ease;

      const totalX = offsetX + px * 0.55;
      const totalY = offsetY + py * 0.55;
      const blurPx = inv > 0.08 ? inv * 3.2 : 0;

      inner.style.opacity = String(Math.min(1, 0.04 + ease * 0.96));
      inner.style.filter = blurPx > 0.15 ? `blur(${blurPx.toFixed(2)}px)` : 'none';
      inner.style.transform = `perspective(1280px) translate3d(${totalX.toFixed(2)}px, ${totalY.toFixed(2)}px, ${zOffset.toFixed(2)}px) rotateX(${(rotX + velTilt).toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) rotateZ(${rotZ.toFixed(2)}deg) scale(${scale.toFixed(4)})`;
    };

    let settling = false;
    const step = () => {
      if (!isNearViewport) {
        settling = false;
        return;
      }
      computeTargets();
      currentEase += (targetEase - currentEase) * 0.16;
      currentParallaxX += (targetParallaxX - currentParallaxX) * 0.16;
      currentParallaxY += (targetParallaxY - currentParallaxY) * 0.16;
      currentVelTilt += (targetVelTilt - currentVelTilt) * 0.18;
      targetVelTilt *= 0.85;

      const settled =
        Math.abs(targetEase - currentEase) < 0.002 &&
        Math.abs(targetParallaxX - currentParallaxX) < 0.05 &&
        Math.abs(targetParallaxY - currentParallaxY) < 0.05 &&
        Math.abs(currentVelTilt) < 0.04;

      if (settled) {
        currentEase = targetEase;
        currentParallaxX = targetParallaxX;
        currentParallaxY = targetParallaxY;
        currentVelTilt = 0;
      }

      applyTransform(currentEase, currentParallaxX, currentParallaxY, currentVelTilt);

      if (!settled) {
        rafId = window.requestAnimationFrame(step);
      } else {
        settling = false;
      }
    };

    const kick = () => {
      if (!isNearViewport) return;
      const y = window.scrollY;
      const dy = y - lastScrollY;
      if (Math.abs(dy) > 1) {
        scrollDir = dy >= 0 ? 1 : -1;
        targetVelTilt = Math.max(-3.5, Math.min(3.5, dy * 0.04));
        lastScrollY = y;
      }
      if (!settling) {
        settling = true;
        rafId = window.requestAnimationFrame(step);
      }
    };

    computeTargets();
    currentEase = 0;
    currentParallaxX = targetParallaxX;
    currentParallaxY = targetParallaxY;
    applyTransform(0, currentParallaxX, currentParallaxY, 0);
    if (targetEase > 0.01) {
      kick();
    }

    window.addEventListener('scroll', kick, { passive: true });
    window.addEventListener('resize', kick, { passive: true });

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          isNearViewport = entry.isIntersecting;
          if (entry.isIntersecting) {
            kick();
          }
        }
      },
      { threshold: 0, rootMargin: '420px 0px 420px 0px' }
    );
    observer.observe(outer);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', kick);
      window.removeEventListener('resize', kick);
      observer.disconnect();
    };
  }, [delayMs, resolvedDir, variant, scrub, distancePx, perfTier]);

  return (
    <div ref={outerRef} className={className}>
      <div ref={innerRef} className="h-full">
        {children}
      </div>
    </div>
  );
};
