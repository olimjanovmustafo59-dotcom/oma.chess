import React from 'react';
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
  const isWhite = color === 'w';
  const baseFill = isWhite ? '#EFE3CD' : '#26201C';
  const rimStroke = isWhite ? '#6A533D' : '#110D0B';
  const topFill = isWhite ? '#F9F2E4' : '#332B26';
  const grooveStroke = isWhite ? '#C9B390' : '#4E4139';
  const crownFill = isWhite ? '#B45309' : '#F59E0B';

  return (
    <svg
      viewBox="0 0 64 64"
      className={`${className} select-none transition-opacity duration-150 ${
        dimmed ? 'opacity-35' : 'opacity-100'
      } drop-shadow-[0_4px_5px_rgba(0,0,0,0.5)]`}
      aria-hidden="true"
    >
      {/* 3D thickness skirt */}
      <ellipse cx="32" cy="35" rx="24" ry="22" fill={rimStroke} />
      {/* Main disc */}
      <circle cx="32" cy="31" r="24" fill={baseFill} stroke={rimStroke} strokeWidth="2" />
      <circle cx="32" cy="31" r="20.5" fill={topFill} stroke={grooveStroke} strokeWidth="1.5" />
      <circle cx="32" cy="31" r="14.5" fill="none" stroke={grooveStroke} strokeWidth="1.25" />
      <circle cx="32" cy="31" r="8.5" fill="none" stroke={grooveStroke} strokeWidth="1" opacity="0.7" />

      {/* Damka Crown */}
      {isKing && (
        <g transform="translate(0, -1)">
          <path
            d="M21 37h22l2-12-7 5-6-8-6 8-7-5 2 12z"
            fill={crownFill}
            stroke={isWhite ? '#78350F' : '#FEF3C7'}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <rect
            x="21"
            y="38.5"
            width="22"
            height="3"
            rx="1.2"
            fill={crownFill}
          />
        </g>
      )}
    </svg>
  );
};
