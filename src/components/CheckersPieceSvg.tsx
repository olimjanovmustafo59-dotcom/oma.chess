import React, { useId } from 'react';
import { PlayerColor } from '../types/game';

interface CheckersPieceSvgProps {
  color: PlayerColor;
  isKing: boolean;
  dimmed?: boolean;
  className?: string;
}

export const CheckersPieceSvg: React.FC<CheckersPieceSvgProps> = ({
  color,
  isKing,
  dimmed = false,
  className = 'w-full h-full',
}) => {
  const uid = useId().replace(/:/g, '');
  const isWhite = color === 'w';

  const topGradId = `chk-top-${uid}`;
  const skirtGradId = `chk-skirt-${uid}`;
  const goldGradId = `chk-gold-${uid}`;

  const rimStroke = isWhite ? '#5C442E' : '#0D0907';
  const grooveDark = isWhite ? '#BFA37B' : '#140E0B';
  const grooveLight = isWhite ? '#FFFDF8' : '#56473E';

  return (
    <svg
      viewBox="0 0 64 64"
      className={`${className} select-none transition-opacity duration-150 ${
        dimmed ? 'opacity-35' : 'opacity-100'
      } drop-shadow-[0_4px_6px_rgba(0,0,0,0.56)]`}
      aria-hidden="true"
    >
      <defs>
        {isWhite ? (
          <>
            <radialGradient id={topGradId} cx="36%" cy="32%" r="72%">
              <stop offset="0%" stopColor="#FFFDF7" />
              <stop offset="55%" stopColor="#EFE0C6" />
              <stop offset="100%" stopColor="#CCA979" />
            </radialGradient>
            <linearGradient id={skirtGradId} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#B89262" />
              <stop offset="50%" stopColor="#8C673E" />
              <stop offset="100%" stopColor="#5C4227" />
            </linearGradient>
          </>
        ) : (
          <>
            <radialGradient id={topGradId} cx="36%" cy="30%" r="72%">
              <stop offset="0%" stopColor="#4F4037" />
              <stop offset="55%" stopColor="#261E1A" />
              <stop offset="100%" stopColor="#120D0B" />
            </radialGradient>
            <linearGradient id={skirtGradId} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#382C25" />
              <stop offset="50%" stopColor="#1C1512" />
              <stop offset="100%" stopColor="#0A0706" />
            </linearGradient>
          </>
        )}
        <linearGradient id={goldGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FDE68A" />
          <stop offset="48%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#92400E" />
        </linearGradient>
      </defs>

      {/* Drop shadow on felt/wood */}
      <ellipse cx="32" cy="39" rx="24.5" ry="21.5" fill="#000000" opacity="0.28" />

      {/* 3D Turned Wood Thickness Skirt */}
      <ellipse cx="32" cy="35.5" rx="24" ry="22" fill={`url(#${skirtGradId})`} stroke={rimStroke} strokeWidth="1.6" />

      {/* Main Disc Top Face */}
      <circle cx="32" cy="30.5" r="24" fill={`url(#${topGradId})`} stroke={rimStroke} strokeWidth="1.8" />

      {/* Outer beveled rim highlight */}
      <circle
        cx="32"
        cy="30.5"
        r="21.2"
        fill="none"
        stroke={grooveLight}
        strokeWidth="1.1"
        opacity="0.65"
      />

      {/* Concentric Lathe Grooves */}
      <circle cx="32" cy="30.5" r="18.2" fill="none" stroke={grooveDark} strokeWidth="1.4" opacity="0.85" />
      <circle cx="32" cy="30.5" r="17.2" fill="none" stroke={grooveLight} strokeWidth="0.7" opacity="0.4" />
      <circle cx="32" cy="30.5" r="12.5" fill="none" stroke={grooveDark} strokeWidth="1.2" opacity="0.75" />
      <circle cx="32" cy="30.5" r="7.2" fill="none" stroke={grooveDark} strokeWidth="0.95" opacity="0.6" />

      {/* Damka Golden Inlay Medallion */}
      {isKing && (
        <g transform="translate(0, -1.5)">
          <circle
            cx="32"
            cy="32"
            r="14.5"
            fill="none"
            stroke={`url(#${goldGradId})`}
            strokeWidth="1.6"
            opacity="0.92"
          />
          <path
            d="M21.5 37h21l2-11.5-6.5 4.8-6-7.8-6 7.8-6.5-4.8 2 11.5z"
            fill={`url(#${goldGradId})`}
            stroke={isWhite ? '#78350F' : '#FEF3C7'}
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
          <rect
            x="21.5"
            y="38.2"
            width="21"
            height="2.6"
            rx="1.2"
            fill={`url(#${goldGradId})`}
            stroke={isWhite ? '#78350F' : '#FEF3C7'}
            strokeWidth="0.85"
          />
          <circle cx="32" cy="32.5" r="1.6" fill="#FEF3C7" opacity="0.9" />
        </g>
      )}
    </svg>
  );
};
