import React from 'react';
import type { LoaderTheme } from '../types/loader';

interface AnimatedOpenExamBookProps {
  /** Normalized progress [0..1] controlling the book-opening & star-bloom choreography */
  progress: number;
  theme?: LoaderTheme;
  className?: string;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutBack(x: number): number {
  const t = clamp01(x);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function easeOutCubic(x: number): number {
  const t = clamp01(x);
  return 1 - Math.pow(1 - t, 3);
}

/**
 * Vector recreation of the OpenExam AI book + neural star emblem
 * with theme-harmonized crystalline palettes for both Light and Dark glass.
 */
export const AnimatedOpenExamBook: React.FC<AnimatedOpenExamBookProps> = ({
  progress,
  theme = 'navy',
  className = 'w-full h-full',
}) => {
  const coverOpen = easeOutCubic(clamp01(progress / 0.46));
  const midPageOpen = easeOutCubic(clamp01((progress - 0.1) / 0.46));
  const innerSpreadOpen = easeOutCubic(clamp01((progress - 0.18) / 0.46));
  const starBloom = easeOutBack(clamp01((progress - 0.34) / 0.4));
  const sparklePop = easeOutBack(clamp01((progress - 0.48) / 0.36));

  const coverScaleX = 0.18 + 0.82 * coverOpen;
  const coverTiltDeg = 14 * (1 - coverOpen);

  const midScaleX = 0.12 + 0.88 * midPageOpen;
  const midTiltDeg = 18 * (1 - midPageOpen);

  const innerScaleX = 0.08 + 0.92 * innerSpreadOpen;
  const innerTiltDeg = 22 * (1 - innerSpreadOpen);

  const starScale = 0.25 + 0.75 * starBloom;
  const starY = 20 * (1 - clamp01((progress - 0.34) / 0.38));
  const starOpacity = clamp01((progress - 0.32) / 0.22);
  const sparkleOpacity = clamp01((progress - 0.46) / 0.2);

  // Harmonized palettes: crisp luminous sapphire-iris for Light mode, glowing sky-indigo for Dark mode
  const isLight = theme === 'light';
  const coverFill = isLight ? '#2563EB' : '#312E81';
  const midFill = isLight ? '#6366F1' : '#4338CA';
  const pageFill = isLight ? '#0EA5E9' : '#38BDF8';
  const innerPageFill = isLight ? '#7DD3FC' : '#7DD3FC';
  const nodeStroke = isLight ? '#0EA5E9' : '#38BDF8';
  const starFill = '#FFFFFF';
  const sparkleFill = isLight ? '#818CF8' : '#C4B5FD';

  return (
    <svg
      viewBox="0 0 200 165"
      className={`${className} overflow-visible`}
      aria-label="OpenExam AI Animated Book Logo"
    >
      {/* Center Spine & Outer Covers */}
      <g>
        <path
          d="M 88 144 Q 100 154 112 144 L 106 138 Q 100 144 94 138 Z"
          fill={coverFill}
        />

        <g
          style={{
            transformOrigin: '100px 142px',
            transform: `scaleX(${coverScaleX}) skewY(${coverTiltDeg}deg)`,
          }}
        >
          <path
            d="M 99 144 C 75 133, 50 132, 22 136 L 22 72 L 32 72 L 32 126 C 56 123, 78 125, 99 138 Z"
            fill={coverFill}
          />
        </g>

        <g
          style={{
            transformOrigin: '100px 142px',
            transform: `scaleX(${coverScaleX}) skewY(${-coverTiltDeg}deg)`,
          }}
        >
          <path
            d="M 101 144 C 125 133, 150 132, 178 136 L 178 72 L 168 72 L 168 126 C 144 123, 122 125, 101 138 Z"
            fill={coverFill}
          />
        </g>
      </g>

      {/* Middle Sky & Indigo Page Layers */}
      <g>
        <g
          style={{
            transformOrigin: '100px 136px',
            transform: `scaleX(${midScaleX}) skewY(${midTiltDeg}deg)`,
          }}
        >
          <path
            d="M 98 136 C 78 124, 56 120, 36 123 L 36 62 L 48 60 L 48 113 C 64 112, 82 116, 98 130 Z"
            fill={pageFill}
          />
          <path
            d="M 98 128 C 82 114, 65 110, 51 111 L 51 56 L 68 54 L 98 120 Z"
            fill={midFill}
          />
        </g>

        <g
          style={{
            transformOrigin: '100px 136px',
            transform: `scaleX(${midScaleX}) skewY(${-midTiltDeg}deg)`,
          }}
        >
          <path
            d="M 102 136 C 122 124, 144 120, 164 123 L 164 62 L 152 60 L 152 113 C 136 112, 118 116, 102 130 Z"
            fill={pageFill}
          />
          <path
            d="M 102 128 C 118 114, 135 110, 149 111 L 149 56 L 132 54 L 102 120 Z"
            fill={midFill}
          />
        </g>
      </g>

      {/* Inner Luminous V-Spread Pages Fanning Open */}
      <g>
        <g
          style={{
            transformOrigin: '100px 132px',
            transform: `scaleX(${innerScaleX}) skewY(${innerTiltDeg}deg)`,
          }}
        >
          <path
            d="M 98 132 C 84 102, 68 74, 52 50 C 70 54, 86 62, 98 76 Z"
            fill={innerPageFill}
          />
        </g>
        <g
          style={{
            transformOrigin: '100px 132px',
            transform: `scaleX(${innerScaleX}) skewY(${-innerTiltDeg}deg)`,
          }}
        >
          <path
            d="M 102 132 C 116 102, 132 74, 148 50 C 130 54, 114 62, 102 76 Z"
            fill={innerPageFill}
          />
        </g>
      </g>

      {/* Neural AI Star + 3 Connected Nodes Rising Out of Open Book */}
      <g
        opacity={starOpacity}
        style={{
          transformOrigin: '100px 42px',
          transform: `translate3d(0, ${starY}px, 0) scale(${starScale})`,
        }}
      >
        <line
          x1="106"
          y1="34"
          x2="122"
          y2="18"
          stroke={nodeStroke}
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <line
          x1="93"
          y1="44"
          x2="78"
          y2="56"
          stroke={nodeStroke}
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <line
          x1="107"
          y1="44"
          x2="122"
          y2="56"
          stroke={nodeStroke}
          strokeWidth="3.5"
          strokeLinecap="round"
        />

        <circle cx="122" cy="18" r="5" fill={nodeStroke} />
        <circle cx="78" cy="56" r="5" fill={nodeStroke} />
        <circle cx="122" cy="56" r="5" fill={nodeStroke} />

        <path
          d="M 100 22 Q 102 36 115 39 Q 102 42 100 56 Q 98 42 85 39 Q 98 36 100 22 Z"
          fill={starFill}
          stroke={nodeStroke}
          strokeWidth="3.2"
          strokeLinejoin="round"
        />
      </g>

      {/* 4 Diamond Sparkles */}
      <g
        opacity={sparkleOpacity}
        style={{
          transformOrigin: '100px 39px',
          transform: `scale(${0.4 + 0.6 * sparklePop})`,
        }}
      >
        <path d="M 100 6 L 102.5 13 L 100 19 L 97.5 13 Z" fill={sparkleFill} />
        <path d="M 100 60 L 102.5 66 L 100 72 L 97.5 66 Z" fill={sparkleFill} />
        <path d="M 67 39 L 73 36.5 L 79 39 L 73 41.5 Z" fill={sparkleFill} />
        <path d="M 121 39 L 127 36.5 L 133 39 L 127 41.5 Z" fill={sparkleFill} />
      </g>
    </svg>
  );
};
