import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Moon, Sun, Volume2, VolumeX } from 'lucide-react';
import {
  IPHONE_DISPLAY_FONT,
  OPENEXAM_CURSIVE_STROKES,
  OPENEXAM_TOTAL_LENGTH,
  WELCOME_CURSIVE_PATH,
  WELCOME_LANGUAGES,
  buildRandomWelcomeSequence,
  type WelcomeLanguage,
} from '../utils/cursivePaths';
import {
  type LoaderConfig,
  type LoaderPhase,
} from '../types/loader';
import { soundEngine } from '../utils/soundEngine';
import { AnimatedOpenExamBook } from './AnimatedOpenExamBook';
import { useDevicePerfTier } from '../utils/deviceTier';

interface HelloLoaderProps {
  config: LoaderConfig;
  isPlaying?: boolean;
  runKey?: number;
  isFullscreen?: boolean;
  forcedPhase?: 'auto' | LoaderPhase;
  forcedLanguageId?: string | null;
  enableAudio?: boolean;
  isLoggedIn?: boolean;
  userCountryCode?: string | null;
  userCountryName?: string | null;
  userLanguageId?: string | null;
  onComplete?: () => void;
  onSkip?: () => void;
  onToggleTheme?: () => void;
  onPhaseChange?: (phase: LoaderPhase) => void;
  onProgressChange?: (progress: number) => void;
  onActiveLanguageChange?: (lang: WelcomeLanguage) => void;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutExpo(x: number): number {
  const t = clamp01(x);
  return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

function easeInOutCubic(x: number): number {
  const t = clamp01(x);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

const THEME_STYLES = {
  light: {
    canvasBg: 'bg-[#F6F9FF]',
    glassSurface: 'bg-white/78',
    glassBorder: 'border-white/90',
    glassShadow:
      '0 30px 80px -18px rgba(37, 99, 235, 0.14), 0 12px 32px -10px rgba(99, 102, 241, 0.14), inset 0 2px 2px rgba(255, 255, 255, 1), inset 0 -2px 10px rgba(14, 165, 233, 0.10)',
    textPrimary: 'text-[#1E293B]',
    textMuted: 'text-[#475569]',
    trackBg: 'bg-[#CBD5E1]/45',
    pillBtn:
      'text-[#1E293B] hover:bg-white bg-white/88 border border-[#CBD5E1]/70 backdrop-blur-2xl shadow-sm',
  },
  navy: {
    canvasBg: 'bg-[#060919]',
    glassSurface: 'bg-[#0F172A]/45',
    glassBorder: 'border-white/20',
    glassShadow:
      '0 36px 96px -18px rgba(0, 0, 0, 0.72), 0 0 68px -16px rgba(99, 102, 241, 0.28), inset 0 1.5px 1px rgba(255, 255, 255, 0.28), inset 0 -2px 12px rgba(56, 189, 248, 0.16)',
    textPrimary: 'text-[#F8FAFC]',
    textMuted: 'text-[#CBD5E1]',
    trackBg: 'bg-white/14',
    pillBtn:
      'text-slate-100 hover:text-white bg-white/10 hover:bg-white/18 border border-white/20 backdrop-blur-2xl',
  },
  obsidian: {
    canvasBg: 'bg-[#040611]',
    glassSurface: 'bg-[#0B1024]/50',
    glassBorder: 'border-white/20',
    glassShadow:
      '0 36px 96px -18px rgba(0, 0, 0, 0.8), 0 0 60px -14px rgba(56, 189, 248, 0.24), inset 0 1.5px 1px rgba(255, 255, 255, 0.26)',
    textPrimary: 'text-white',
    textMuted: 'text-slate-300',
    trackBg: 'bg-white/14',
    pillBtn:
      'text-slate-100 hover:text-white bg-white/10 hover:bg-white/18 border border-white/20 backdrop-blur-2xl',
  },
} as const;

export const HelloLoader: React.FC<HelloLoaderProps> = ({
  config,
  isPlaying = true,
  runKey = 0,
  isFullscreen = false,
  forcedPhase = 'auto',
  forcedLanguageId = null,
  enableAudio = false,
  isLoggedIn = false,
  userCountryCode = null,
  userCountryName = null,
  userLanguageId = null,
  onComplete,
  onSkip,
  onToggleTheme,
  onPhaseChange,
  onProgressChange,
  onActiveLanguageChange,
}) => {
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [audioMutedLocal, setAudioMutedLocal] = useState(false);
  const perfTier = useDevicePerfTier();
  const isLowPerf = perfTier === 'low';
  const isMidPerf = perfTier === 'mid';

  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const listener = (e: MediaQueryListEvent) =>
      setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', listener);
    return () => mq.removeEventListener('change', listener);
  }, []);

  // Build sequence:
  // - Logged in: 3 unique languages [English, Bangla, user's country main language or a non-repeating fallback]
  // - Logged out: ALL 20 unique languages (English, Bangla, then remaining shuffled without repeats)
  const activeSequence = useMemo(() => {
    void runKey;
    return buildRandomWelcomeSequence(config.welcomeDurationSec, {
      isLoggedIn,
      countryCode: userCountryCode,
      countryName: userCountryName,
      fallbackLangId: userLanguageId,
    });
  }, [
    runKey,
    config.welcomeDurationSec,
    isLoggedIn,
    userCountryCode,
    userCountryName,
    userLanguageId,
  ]);

  // Equal uniform slots so every language (starting with English) runs at the exact same speed
  const sequenceSlots = useMemo(() => {
    const count = activeSequence.length;
    return activeSequence.map((lang, idx) => ({
      lang,
      idx,
      start: idx / count,
      end: (idx + 1) / count,
    }));
  }, [activeSequence]);

  const effectiveWelcomeDurationSec = useMemo(() => {
    if (isLoggedIn) {
      return Math.max(4.8, activeSequence.length * 1.8);
    }
    return Math.max(config.welcomeDurationSec, activeSequence.length * 1.1);
  }, [isLoggedIn, activeSequence.length, config.welcomeDurationSec]);

  const totalDurationMs = useMemo(() => {
    if (config.mode === 'brand-only') return config.brandDurationSec * 1000;
    if (config.mode === 'welcome-only') return effectiveWelcomeDurationSec * 1000;
    return (config.brandDurationSec + effectiveWelcomeDurationSec) * 1000;
  }, [config.mode, config.brandDurationSec, effectiveWelcomeDurationSec]);

  const brandSplitFraction = useMemo(() => {
    if (config.mode === 'brand-only') return 1;
    if (config.mode === 'welcome-only') return 0;
    const total = config.brandDurationSec + effectiveWelcomeDurationSec;
    return total > 0 ? config.brandDurationSec / total : 0.14;
  }, [config.mode, config.brandDurationSec, effectiveWelcomeDurationSec]);

  const [progress, setProgress] = useState<number>(0);
  const progressRef = useRef<number>(0);
  const fastCompletingRef = useRef<boolean>(false);
  const completedRef = useRef<boolean>(false);
  const lastPhaseRef = useRef<LoaderPhase>('brand');
  const lastLangIdRef = useRef<string>('');
  const brandChimePlayedRef = useRef<boolean>(false);

  // Sync sound engine settings
  useEffect(() => {
    if (!enableAudio) return;
    soundEngine.setOptions({
      musicEnabled: config.musicEnabled && !audioMutedLocal,
      sfxEnabled: config.sfxEnabled && !audioMutedLocal,
      volume: config.audioVolume,
    });
  }, [
    enableAudio,
    config.musicEnabled,
    config.sfxEnabled,
    config.audioVolume,
    audioMutedLocal,
  ]);

  // Start / stop ambient music + unlock listener when audio is active
  useEffect(() => {
    if (!enableAudio) return;

    const tryStartAudio = async () => {
      if (
        !isPlaying ||
        audioMutedLocal ||
        forcedPhase !== 'auto' ||
        fastCompletingRef.current
      ) {
        soundEngine.stopAmbientMusic();
        return;
      }
      const unlocked = await soundEngine.unlock();
      setAudioUnlocked(unlocked);
      if (unlocked && config.musicEnabled) {
        await soundEngine.startAmbientMusic();
      }
    };

    tryStartAudio();

    const handleFirstGesture = () => {
      tryStartAudio();
    };

    window.addEventListener('pointerdown', handleFirstGesture, { once: true });
    window.addEventListener('keydown', handleFirstGesture, { once: true });

    return () => {
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
      if (isFullscreen) {
        soundEngine.stopAmbientMusic();
      }
    };
  }, [
    enableAudio,
    isPlaying,
    audioMutedLocal,
    forcedPhase,
    config.musicEnabled,
    isFullscreen,
    runKey,
  ]);

  // Reset timeline on runKey, mode, or forcedPhase
  useEffect(() => {
    brandChimePlayedRef.current = false;
    fastCompletingRef.current = false;
    lastLangIdRef.current = '';

    if (forcedLanguageId) {
      const slot = sequenceSlots.find((s) => s.lang.id === forcedLanguageId);
      if (slot) {
        const mid = (slot.start + slot.end) / 2;
        const p =
          config.mode === 'welcome-only'
            ? mid
            : brandSplitFraction + mid * (1 - brandSplitFraction);
        progressRef.current = p;
        setProgress(p);
        return;
      }
      // Fallback if inspected language isn't in this random sample
      progressRef.current =
        config.mode === 'welcome-only'
          ? 0.5
          : brandSplitFraction + (1 - brandSplitFraction) * 0.5;
      setProgress(progressRef.current);
      return;
    }

    if (forcedPhase === 'brand') {
      progressRef.current =
        config.mode === 'brand-only' ? 0.55 : brandSplitFraction * 0.62;
      setProgress(progressRef.current);
      completedRef.current = false;
      return;
    }
    if (forcedPhase === 'welcome') {
      progressRef.current =
        config.mode === 'welcome-only'
          ? 0.08
          : brandSplitFraction + (1 - brandSplitFraction) * 0.08;
      setProgress(progressRef.current);
      completedRef.current = false;
      return;
    }
    if (forcedPhase === 'exit') {
      progressRef.current = 0.99;
      setProgress(0.99);
      return;
    }

    progressRef.current = 0;
    setProgress(0);
    completedRef.current = false;
  }, [
    runKey,
    config.mode,
    forcedPhase,
    forcedLanguageId,
    brandSplitFraction,
    sequenceSlots,
  ]);

  // Master rAF timeline loop
  useEffect(() => {
    if (forcedPhase !== 'auto' || forcedLanguageId) return;
    if (!isPlaying) return;

    if (prefersReducedMotion) {
      progressRef.current = 0.5;
      setProgress(0.5);
      const timer = window.setTimeout(() => {
        if (!config.loop && !completedRef.current) {
          completedRef.current = true;
          setProgress(1);
          onProgressChange?.(1);
          if (enableAudio && !audioMutedLocal) {
            soundEngine.playCompleteChord();
            soundEngine.stopAmbientMusic();
          }
          onComplete?.();
        }
      }, 1500);
      return () => window.clearTimeout(timer);
    }

    let rafId = 0;
    let finishTimer = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(now - lastTs, 64);
      lastTs = now;

      // Tap/click surges smoothly to 100% before entering site
      const step = fastCompletingRef.current
        ? dt / 380
        : dt / Math.max(400, totalDurationMs);

      const next = progressRef.current + step;

      if (next >= 1) {
        if (config.loop && !fastCompletingRef.current) {
          progressRef.current = 0;
          completedRef.current = false;
          brandChimePlayedRef.current = false;
          lastLangIdRef.current = '';
          setProgress(0);
          onProgressChange?.(0);
        } else {
          progressRef.current = 1;
          setProgress(1);
          onProgressChange?.(1);
          if (!completedRef.current) {
            completedRef.current = true;
            if (enableAudio && !audioMutedLocal) {
              soundEngine.playCompleteChord();
              soundEngine.stopAmbientMusic();
            }
            const holdMs = fastCompletingRef.current ? 160 : 0;
            finishTimer = window.setTimeout(() => {
              onComplete?.();
            }, holdMs);
          }
          return;
        }
      } else {
        progressRef.current = next;
        setProgress(next);
        onProgressChange?.(next);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      if (finishTimer) window.clearTimeout(finishTimer);
    };
  }, [
    isPlaying,
    forcedPhase,
    forcedLanguageId,
    totalDurationMs,
    config.loop,
    prefersReducedMotion,
    enableAudio,
    audioMutedLocal,
    onComplete,
    onProgressChange,
  ]);

  // Compute Phase 1 (2s OpenExam AI cursive write/erase) and Phase 2 (English first + random languages at uniform speed)
  const timeline = useMemo(() => {
    const t = progress;
    const inBrandOnly = config.mode === 'brand-only';
    const inWelcomeOnly = config.mode === 'welcome-only';

    let brandOpacity = 0;
    let brandScale = 1;
    let brandY = 0;
    let brandWrite = 1;
    let brandErase = 0;
    let bookOpenProgress = 1;

    if (!inWelcomeOnly) {
      const bLocal = inBrandOnly
        ? t
        : clamp01(t / Math.max(0.01, brandSplitFraction));

      if (forcedPhase === 'brand' || prefersReducedMotion) {
        brandOpacity = 1;
        brandScale = 1;
        brandY = 0;
        brandWrite = 1;
        brandErase = 0;
        bookOpenProgress = 1;
      } else {
        const enter = easeOutExpo(clamp01(bLocal / 0.16));
        bookOpenProgress = clamp01(bLocal / 0.62);

        // 0.04 -> 0.56: cursive stroke write-on; 0.56 -> 0.72: crisp hold; 0.72 -> 0.98: stroke tail un-draw
        brandWrite = easeInOutCubic(clamp01((bLocal - 0.04) / 0.52));
        brandErase = easeInOutCubic(clamp01((bLocal - 0.72) / 0.26));

        const logoFade =
          bLocal > 0.88 ? 1 - clamp01((bLocal - 0.88) / 0.12) : 1;

        brandOpacity =
          t <= brandSplitFraction || inBrandOnly ? enter * logoFade : 0;
        brandScale = 0.96 + 0.04 * enter;
        brandY = 6 * (1 - enter);
      }
    }

    let welcomeOpacity = 0;
    let welcomeWrite = 1;
    let welcomeErase = 0;
    let welcomeLabelOpacity = 1;
    let activeSlot = sequenceSlots[0];

    if (!inBrandOnly && (inWelcomeOnly || t >= brandSplitFraction - 0.01)) {
      const wLocal = inWelcomeOnly
        ? t
        : clamp01(
            (t - brandSplitFraction) / Math.max(0.01, 1 - brandSplitFraction)
          );

      const slotIdx = Math.min(
        sequenceSlots.length - 1,
        Math.max(0, Math.floor(wLocal * sequenceSlots.length))
      );
      activeSlot = sequenceSlots[slotIdx] ?? sequenceSlots[sequenceSlots.length - 1];

      if (forcedLanguageId) {
        const forcedLang = WELCOME_LANGUAGES.find(
          (l) => l.id === forcedLanguageId
        );
        if (forcedLang) {
          activeSlot = {
            lang: forcedLang,
            idx: 0,
            start: 0,
            end: 1,
          };
        }
        welcomeOpacity = 1;
        welcomeWrite = 1;
        welcomeErase = 0;
        welcomeLabelOpacity = 1;
      } else if (prefersReducedMotion) {
        welcomeOpacity = 1;
        welcomeWrite = 1;
        welcomeErase = 0;
        welcomeLabelOpacity = 1;
      } else {
        const slotSpan = Math.max(0.0001, activeSlot.end - activeSlot.start);
        const slotLocal = clamp01((wLocal - activeSlot.start) / slotSpan);

        // Fixed uniform timing per language:
        // 0.00 -> 0.44: smooth stroke write-on
        // 0.44 -> 0.68: clean hold
        // 0.68 -> 0.95: stroke tail un-draw (hello -> ello -> empty)
        // 0.95 -> 1.00: clean pause before next greeting
        welcomeWrite = easeInOutCubic(clamp01(slotLocal / 0.44));
        welcomeErase = easeInOutCubic(clamp01((slotLocal - 0.68) / 0.27));

        const slotVisible = slotLocal < 0.97 ? 1 : 0;
        const containerFadeIn = easeOutExpo(clamp01(wLocal / 0.025));
        const containerFadeOut =
          wLocal > 0.975 ? 1 - clamp01((wLocal - 0.975) / 0.025) : 1;

        welcomeOpacity = containerFadeIn * containerFadeOut * slotVisible;
        welcomeLabelOpacity =
          clamp01(welcomeWrite * 2.2) * (1 - clamp01(welcomeErase * 1.4));
      }
    }

    let phase: LoaderPhase = 'brand';
    if (t >= 0.97) phase = 'exit';
    else if (!inBrandOnly && (inWelcomeOnly || t >= brandSplitFraction)) {
      phase = 'welcome';
    }

    return {
      phase,
      brandOpacity,
      brandScale,
      brandY,
      brandWrite,
      brandErase,
      bookOpenProgress,
      welcomeOpacity,
      welcomeWrite,
      welcomeErase,
      welcomeLabelOpacity,
      activeSlot,
      barFill: clamp01(t / 0.97),
    };
  }, [
    progress,
    config.mode,
    brandSplitFraction,
    forcedLanguageId,
    forcedPhase,
    prefersReducedMotion,
    sequenceSlots,
  ]);

  // Trigger brand chime once on brand entrance
  useEffect(() => {
    if (
      enableAudio &&
      isPlaying &&
      !audioMutedLocal &&
      forcedPhase === 'auto' &&
      !brandChimePlayedRef.current &&
      timeline.phase === 'brand' &&
      progress > 0.01
    ) {
      brandChimePlayedRef.current = true;
      soundEngine.playBrandChime();
    }
  }, [
    enableAudio,
    isPlaying,
    audioMutedLocal,
    forcedPhase,
    timeline.phase,
    progress,
  ]);

  useEffect(() => {
    if (lastPhaseRef.current !== timeline.phase) {
      lastPhaseRef.current = timeline.phase;
      onPhaseChange?.(timeline.phase);
    }
  }, [timeline.phase, onPhaseChange]);

  // Trigger subtle glass drop SFX on each language transition
  useEffect(() => {
    if (lastLangIdRef.current !== timeline.activeSlot.lang.id) {
      lastLangIdRef.current = timeline.activeSlot.lang.id;
      onActiveLanguageChange?.(timeline.activeSlot.lang);

      if (
        enableAudio &&
        isPlaying &&
        !audioMutedLocal &&
        forcedPhase === 'auto' &&
        timeline.phase === 'welcome'
      ) {
        soundEngine.playLanguageTransition(timeline.activeSlot.idx);
      }
    }
  }, [
    timeline.activeSlot,
    timeline.phase,
    enableAudio,
    isPlaying,
    audioMutedLocal,
    forcedPhase,
    onActiveLanguageChange,
  ]);

  const handleToggleAudio = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextMuted = !audioMutedLocal;
    setAudioMutedLocal(nextMuted);
    if (!nextMuted) {
      const ok = await soundEngine.unlock();
      setAudioUnlocked(ok);
      if (ok && config.musicEnabled && isPlaying) {
        soundEngine.startAmbientMusic();
      }
    } else {
      soundEngine.stopAmbientMusic();
    }
  };

  const handleDismissSplash = useCallback(() => {
    if (!isFullscreen || !onSkip || fastCompletingRef.current) return;
    if (prefersReducedMotion) {
      soundEngine.stopAmbientMusic();
      onSkip();
      return;
    }
    fastCompletingRef.current = true;
    window.setTimeout(() => {
      if (!completedRef.current) {
        completedRef.current = true;
        soundEngine.stopAmbientMusic();
        onSkip();
      }
    }, 600);
  }, [isFullscreen, onSkip, prefersReducedMotion]);

  useEffect(() => {
    if (!isFullscreen || !onSkip) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        handleDismissSplash();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFullscreen, onSkip, handleDismissSplash]);

  const theme = THEME_STYLES[config.theme];

  // Single, clean solid text color per theme (no multi-color gradients)
  const loaderTextColor = useMemo(() => {
    return config.theme === 'light' ? '#0284C7' : '#F8FAFC';
  }, [config.theme]);

  const causticOpacity =
    config.glassIntensity === 'subtle'
      ? 0.65
      : config.glassIntensity === 'prism'
        ? 1
        : 0.9;

  // Sequenced stroke intervals for "OpenExam AI"
  const brandStrokeSegments = useMemo(() => {
    const writeCursor = timeline.brandWrite * OPENEXAM_TOTAL_LENGTH;
    const eraseCursor = timeline.brandErase * OPENEXAM_TOTAL_LENGTH;
    let offsetAcc = 0;

    return OPENEXAM_CURSIVE_STROKES.map((seg, idx) => {
      const start = offsetAcc;
      offsetAcc += seg.length;
      const visStart = Math.max(0, Math.min(seg.length, eraseCursor - start));
      const visEnd = Math.max(0, Math.min(seg.length, writeCursor - start));
      const visLen = Math.max(0, visEnd - visStart);

      return {
        idx,
        d: seg.d,
        length: seg.length,
        visStart,
        visLen,
      };
    });
  }, [timeline.brandWrite, timeline.brandErase]);

  return (
    <div
      onClick={isFullscreen && onSkip ? handleDismissSplash : undefined}
      className={`@container relative w-full h-full flex flex-col items-center justify-center overflow-hidden select-none transition-colors duration-500 ${
        isFullscreen ? 'px-3 pt-6 pb-24 sm:py-12' : ''
      } ${isFullscreen && onSkip ? 'cursor-pointer' : ''} ${theme.canvasBg}`}
      role="status"
      aria-live="polite"
      aria-label="OpenExam AI loading"
    >
      {/* Harmonized Refractive Caustic Orbs Behind the Liquid Glass Lens */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
        style={{ opacity: causticOpacity }}
      >
        <div
          className="animate-caustic-a absolute left-[6%] top-[8%] w-[72cqw] max-w-[490px] aspect-square rounded-full blur-3xl"
          style={{
            background:
              config.theme === 'light'
                ? 'radial-gradient(circle, rgba(14, 165, 233, 0.28) 0%, rgba(56, 189, 248, 0.14) 52%, transparent 74%)'
                : 'radial-gradient(circle, rgba(56, 189, 248, 0.34) 0%, rgba(37, 99, 235, 0.18) 52%, transparent 74%)',
          }}
        />
        <div
          className="animate-caustic-b absolute right-[6%] bottom-[8%] w-[70cqw] max-w-[470px] aspect-square rounded-full blur-3xl"
          style={{
            background:
              config.theme === 'light'
                ? 'radial-gradient(circle, rgba(99, 102, 241, 0.22) 0%, rgba(168, 85, 247, 0.12) 52%, transparent 74%)'
                : 'radial-gradient(circle, rgba(139, 92, 246, 0.32) 0%, rgba(99, 102, 241, 0.16) 54%, transparent 74%)',
          }}
        />
        <div
          className="animate-caustic-a absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[62cqw] max-w-[380px] aspect-[3/2] rounded-full blur-3xl"
          style={{
            background:
              config.theme === 'light'
                ? 'radial-gradient(circle, rgba(244, 114, 182, 0.14) 0%, rgba(125, 211, 252, 0.12) 55%, transparent 75%)'
                : 'radial-gradient(circle, rgba(99, 102, 241, 0.22) 0%, rgba(56, 189, 248, 0.14) 55%, transparent 75%)',
          }}
        />

        {/* Subtle Refractive Floating Bokeh Particles */}
        {!prefersReducedMotion && !isLowPerf && !isMidPerf && (
          <>
            {[
              { left: '14%', top: '22%', size: 8, delay: '0s', color: config.theme === 'light' ? 'rgba(14,165,233,0.34)' : 'rgba(56,189,248,0.45)' },
              { left: '84%', top: '18%', size: 10, delay: '1.2s', color: config.theme === 'light' ? 'rgba(99,102,241,0.28)' : 'rgba(167,139,250,0.42)' },
              { left: '22%', top: '76%', size: 7, delay: '2.1s', color: config.theme === 'light' ? 'rgba(244,114,182,0.24)' : 'rgba(129,140,248,0.38)' },
              { left: '78%', top: '74%', size: 9, delay: '0.8s', color: config.theme === 'light' ? 'rgba(14,165,233,0.30)' : 'rgba(125,211,252,0.42)' },
              { left: '48%', top: '12%', size: 6, delay: '2.9s', color: config.theme === 'light' ? 'rgba(124,58,237,0.26)' : 'rgba(196,181,253,0.40)' },
              { left: '62%', top: '86%', size: 8, delay: '1.7s', color: config.theme === 'light' ? 'rgba(56,189,248,0.30)' : 'rgba(96,165,250,0.42)' },
            ].map((pt, idx) => (
              <span
                key={idx}
                className="animate-bokeh-float absolute rounded-full blur-[1px]"
                style={{
                  left: pt.left,
                  top: pt.top,
                  width: pt.size,
                  height: pt.size,
                  background: pt.color,
                  animationDelay: pt.delay,
                  boxShadow: `0 0 ${pt.size * 2.2}px ${pt.color}`,
                }}
              />
            ))}
          </>
        )}
      </div>

      {/* Counter-Rotating Orbital Prism Halo Rings Around Glass Lens */}
      {!prefersReducedMotion && !isLowPerf && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute z-0 flex items-center justify-center"
        >
          <div
            className="animate-orbit-cw w-[340px] h-[340px] @md:w-[540px] @md:h-[540px] rounded-full border border-dashed"
            style={{
              borderColor:
                config.theme === 'light'
                  ? 'rgba(14, 165, 233, 0.22)'
                  : 'rgba(125, 211, 252, 0.18)',
            }}
          />
          <div
            className="animate-orbit-ccw absolute w-[410px] h-[410px] @md:w-[660px] @md:h-[660px] rounded-full border"
            style={{
              borderColor:
                config.theme === 'light'
                  ? 'rgba(99, 102, 241, 0.16)'
                  : 'rgba(167, 139, 250, 0.14)',
            }}
          />
        </div>
      )}

      {/* Responsive Container-Aware Optical Apple Liquid Glass Lens */}
      <div className="relative z-10 w-[92%] sm:w-[88%] max-w-[630px]">
        <div
          className="pointer-events-none absolute -inset-[1.5px] rounded-[34px] @md:rounded-[46px] opacity-85 blur-[1px]"
          style={{
            background:
              config.theme === 'light'
                ? 'linear-gradient(125deg, rgba(14,165,233,0.34), rgba(99,102,241,0.24), rgba(255,255,255,0.92), rgba(56,189,248,0.28))'
                : 'linear-gradient(125deg, rgba(56,189,248,0.42), rgba(139,92,246,0.36), rgba(129,140,248,0.30), rgba(56,189,248,0.38))',
          }}
        />
        <div
          className={`relative rounded-[32px] @md:rounded-[44px] border backdrop-blur-[34px] backdrop-saturate-[195%] px-4 sm:px-5 pt-6 pb-16 @md:px-10 @md:pt-10 @md:pb-16 min-h-[240px] @md:min-h-[315px] flex flex-col items-center justify-center overflow-hidden transition-all duration-500 ${theme.glassSurface} ${theme.glassBorder}`}
          style={{ boxShadow: theme.glassShadow }}
        >
          {/* Curved Top Optical Dome Reflection (Cabochon Specular Cap) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-10 left-[6%] right-[6%] h-24 @md:h-32 rounded-[100%]"
            style={{
              background:
                config.theme === 'light'
                  ? 'linear-gradient(180deg, rgba(255,255,255,0.88) 0%, rgba(255,255,255,0.22) 62%, transparent 100%)'
                  : 'linear-gradient(180deg, rgba(255,255,255,0.34) 0%, rgba(255,255,255,0.06) 62%, transparent 100%)',
            }}
          />

          {/* Diagonal Specular Refraction Wash + Bottom Edge Caustic Rim */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[inherit]"
            style={{
              background:
                config.theme === 'light'
                  ? 'linear-gradient(135deg, rgba(255,255,255,0.72) 0%, rgba(255,255,255,0.16) 34%, rgba(255,255,255,0.04) 64%, rgba(56,189,248,0.16) 100%)'
                  : 'linear-gradient(135deg, rgba(255,255,255,0.24) 0%, rgba(255,255,255,0.04) 36%, transparent 64%, rgba(56,189,248,0.16) 100%)',
            }}
          />

          {/* Chromatic Prismatic Inner Rim Ring */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-[1px] rounded-[inherit]"
            style={{
              boxShadow:
                config.theme === 'light'
                  ? 'inset 0 0 0 1px rgba(255,255,255,0.72), inset 0 -10px 26px -12px rgba(14,165,233,0.22)'
                  : 'inset 0 0 0 1px rgba(255,255,255,0.18), inset 0 -10px 26px -12px rgba(56,189,248,0.28)',
            }}
          />

          {/* Subtle Moving Liquid Sheen */}
          {!isLowPerf && (
            <div
              aria-hidden="true"
              className="animate-liquid-sheen pointer-events-none absolute -top-1/2 bottom-[-50%] w-36 @md:w-48 blur-2xl"
              style={{
                background:
                  config.theme === 'light'
                    ? 'linear-gradient(90deg, transparent, rgba(255,255,255,0.65), transparent)'
                    : 'linear-gradient(90deg, transparent, rgba(255,255,255,0.22), transparent)',
              }}
            />
          )}

          {/* Phase 1 (2s): Monoline Cursive Stroke Write-On -> Hold -> Tail Un-Draw "OpenExam AI" */}
          {timeline.brandOpacity > 0.005 && (
            <div
              className="relative z-10 w-full flex flex-col items-center justify-center will-change-transform"
              style={{
                opacity: timeline.brandOpacity,
                transform: `translate3d(0, ${timeline.brandY}px, 0) scale(${timeline.brandScale})`,
              }}
            >
              {config.showLogoMark && (
                <div
                  className={`mb-2.5 @md:mb-3.5 w-14 h-12 @md:w-20 @md:h-16 rounded-[15px] @md:rounded-[20px] p-2 flex items-center justify-center ${
                    config.theme === 'light'
                      ? 'bg-white/95 border border-[#E2E8F0] shadow-[0_12px_28px_rgba(37,99,235,0.12)]'
                      : 'bg-white/10 border border-white/25 backdrop-blur-xl shadow-[0_16px_38px_rgba(56,189,248,0.25)]'
                  }`}
                >
                  <AnimatedOpenExamBook
                    progress={timeline.bookOpenProgress}
                    theme={config.theme}
                    className="w-full h-full"
                  />
                </div>
              )}

              <svg
                viewBox="0 0 680 140"
                className="w-full max-w-[490px] h-auto overflow-visible"
                aria-label="OpenExam AI"
              >
                {/* Luminous Under-Glow Bloom Stroke */}
                {!isLowPerf && !isMidPerf &&
                  brandStrokeSegments.map((seg) =>
                    seg.visLen > 0.1 ? (
                      <path
                        key={`glow-${seg.idx}`}
                        d={seg.d}
                        fill="none"
                        stroke={loaderTextColor}
                        strokeWidth="18"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        opacity={config.theme === 'light' ? 0.14 : 0.22}
                        strokeDasharray={`${seg.visLen.toFixed(2)} ${(seg.length + 40).toFixed(2)}`}
                        strokeDashoffset={-seg.visStart}
                        style={{ filter: 'blur(5px)' }}
                      />
                    ) : null
                  )}

                {brandStrokeSegments.map((seg) =>
                  seg.visLen > 0.1 ? (
                    <path
                      key={seg.idx}
                      d={seg.d}
                      fill="none"
                      stroke={loaderTextColor}
                      strokeWidth="9.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray={`${seg.visLen.toFixed(2)} ${(seg.length + 40).toFixed(2)}`}
                      strokeDashoffset={-seg.visStart}
                    />
                  ) : null
                )}
              </svg>
            </div>
          )}

          {/* Phase 2 (15s): English First (Cursive Stroke) -> Random Global Languages at Uniform Fixed Speed */}
          {timeline.welcomeOpacity > 0.005 && (
            <div
              className="absolute inset-x-0 z-10 flex flex-col items-center justify-center px-4 @md:px-6 pb-8 @md:pb-10"
              style={{ opacity: timeline.welcomeOpacity }}
            >
              <span
                className={`mb-0.5 @md:mb-1 text-[11px] @md:text-xs font-display font-bold tracking-wide ${theme.textMuted}`}
              >
                OpenExam AI
              </span>

              <div className="relative w-full min-h-[84px] @md:min-h-[118px] flex flex-col items-center justify-center">
                {timeline.activeSlot.lang.id === 'en' ? (
                  (() => {
                    const total = WELCOME_CURSIVE_PATH.length;
                    const visStart = Math.max(
                      0,
                      Math.min(total, timeline.welcomeErase * total)
                    );
                    const visEnd = Math.max(
                      0,
                      Math.min(total, timeline.welcomeWrite * total)
                    );
                    const visLen = Math.max(0, visEnd - visStart);

                    return (
                      <svg
                        viewBox="0 0 500 140"
                        className="w-full max-w-[340px] @md:max-w-[400px] h-auto overflow-visible"
                        aria-label="Welcome"
                      >
                        {visLen > 0.1 && (
                          <>
                            {!isLowPerf && !isMidPerf && (
                              <path
                                d={WELCOME_CURSIVE_PATH.d}
                                fill="none"
                                stroke={loaderTextColor}
                                strokeWidth="20"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                opacity={config.theme === 'light' ? 0.14 : 0.22}
                                strokeDasharray={`${visLen.toFixed(2)} ${(total + 60).toFixed(2)}`}
                                strokeDashoffset={-visStart}
                                style={{ filter: 'blur(5px)' }}
                              />
                            )}
                            <path
                              d={WELCOME_CURSIVE_PATH.d}
                              fill="none"
                              stroke={loaderTextColor}
                              strokeWidth="10.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeDasharray={`${visLen.toFixed(2)} ${(total + 60).toFixed(2)}`}
                              strokeDashoffset={-visStart}
                            />
                          </>
                        )}
                      </svg>
                    );
                  })()
                ) : (
                  (() => {
                    // Multilingual scripts: trace outline strokes in (+L -> 0) and out (0 -> -L), with synced fill
                    const strokeSpan = 260;
                    const visStart = Math.max(
                      0,
                      Math.min(strokeSpan, timeline.welcomeErase * strokeSpan)
                    );
                    const visEnd = Math.max(
                      0,
                      Math.min(strokeSpan, timeline.welcomeWrite * strokeSpan)
                    );
                    const visLen = Math.max(0, visEnd - visStart);
                    const fillOpacity =
                      clamp01((timeline.welcomeWrite - 0.22) / 0.42) *
                      (1 - clamp01(timeline.welcomeErase / 0.52));

                    return (
                      <svg
                        viewBox="0 0 560 94"
                        className="w-full max-w-[460px] h-auto overflow-visible"
                        aria-label={timeline.activeSlot.lang.text}
                      >
                        {visLen > 0.1 && (
                          <text
                            x="280"
                            y="64"
                            textAnchor="middle"
                            direction={timeline.activeSlot.lang.dir}
                            fontFamily={timeline.activeSlot.lang.fontFamily}
                            fontSize="54"
                            fontWeight="700"
                            fill="none"
                            stroke={loaderTextColor}
                            strokeWidth="2.1"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeDasharray={`${visLen.toFixed(1)} ${(strokeSpan + 40).toFixed(1)}`}
                            strokeDashoffset={-visStart}
                          >
                            {timeline.activeSlot.lang.text}
                          </text>
                        )}

                        <text
                          x="280"
                          y="64"
                          textAnchor="middle"
                          direction={timeline.activeSlot.lang.dir}
                          fontFamily={timeline.activeSlot.lang.fontFamily}
                          fontSize="54"
                          fontWeight="700"
                          fill={loaderTextColor}
                          opacity={fillOpacity}
                        >
                          {timeline.activeSlot.lang.text}
                        </text>
                      </svg>
                    );
                  })()
                )}

                <p
                  className={`mt-1 text-[11px] @md:text-xs font-medium transition-opacity duration-75 ${theme.textMuted}`}
                  style={{ opacity: timeline.welcomeLabelOpacity }}
                >
                  {timeline.activeSlot.lang.languageName} ·{' '}
                  {timeline.activeSlot.lang.nativeLabel}
                </p>
              </div>
            </div>
          )}

          {/* Live Phase Indicator + Liquid Specular Progress Bar */}
          {config.showProgress && (
            <div className="absolute bottom-3.5 @md:bottom-4.5 left-1/2 -translate-x-1/2 z-10 w-[min(14rem,calc(100%-2.5rem))] @md:w-64 flex flex-col gap-1.5">
              <div
                className={`flex items-center justify-between text-[10px] @md:text-[11px] font-medium tabular-nums ${theme.textMuted}`}
              >
                <span className="font-mono uppercase tracking-wider text-[10px]">
                  {Math.round(timeline.barFill * 100) >= 100
                    ? 'Ready'
                    : timeline.phase === 'brand'
                      ? '01 · Brand Reveal'
                      : `02 · ${activeSequence.length} Languages`}
                </span>
                <span className="font-mono font-semibold">
                  {Math.round(timeline.barFill * 100)}%
                </span>
              </div>
              <div
                className={`relative w-full h-[4.5px] @md:h-[5px] rounded-full overflow-hidden backdrop-blur-sm ${theme.trackBg}`}
              >
                <div
                  className={`h-full rounded-full transition-[width] duration-75 ease-linear ${
                    config.theme === 'light'
                      ? 'bg-[#0284C7] shadow-[0_0_10px_rgba(2,132,199,0.35)]'
                      : 'bg-[#38BDF8] shadow-[0_0_12px_rgba(56,189,248,0.45)]'
                  }`}
                  style={{
                    width: `${Math.round(timeline.barFill * 100)}%`,
                  }}
                />
              </div>
            </div>
          )}
        </div>

        <p
          className={`mt-3 @md:mt-4 text-center text-[10px] @md:text-xs font-medium tracking-wide opacity-85 ${theme.textMuted}`}
        >
          Made by RSIC Team Leader Tahmid Kibria
        </p>
      </div>

      {/* Fullscreen Sound, Theme Switch & Skip Controls (Unified Responsive Bar — Zero Overlap on Phones) */}
      {isFullscreen && (
        <div className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] sm:inset-x-6 sm:bottom-6 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
          <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto">
            {(config.musicEnabled || config.sfxEnabled) && (
              <button
                type="button"
                onClick={handleToggleAudio}
                className={`inline-flex items-center gap-1.5 sm:gap-2 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-full text-[11px] sm:text-xs font-medium transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00A4D6] ${theme.pillBtn}`}
              >
                {audioMutedLocal ? (
                  <>
                    <VolumeX className="w-3.5 h-3.5" />
                    <span>Sound Off</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-[#38BDF8]" />
                    <span>{audioUnlocked ? 'Sound On' : 'Tap for Sound'}</span>
                  </>
                )}
              </button>
            )}

            {onToggleTheme && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleTheme();
                }}
                aria-label={config.theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-full text-[11px] sm:text-xs font-medium transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00A4D6] ${theme.pillBtn}`}
              >
                {config.theme === 'light' ? (
                  <>
                    <Moon className="w-3.5 h-3.5 text-[#4F46E5]" />
                    <span>Dark</span>
                  </>
                ) : (
                  <>
                    <Sun className="w-3.5 h-3.5 text-amber-300" />
                    <span>Light</span>
                  </>
                )}
              </button>
            )}
          </div>

          {onSkip && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleDismissSplash();
              }}
              className={`pointer-events-auto ml-auto px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-full text-[11px] sm:text-xs font-medium transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00A4D6] ${theme.pillBtn}`}
            >
              <span className="sm:hidden">Tap to continue</span>
              <span className="hidden sm:inline">Tap anywhere to continue</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
