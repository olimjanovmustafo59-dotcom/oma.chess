import React, { useId } from 'react';
import { ChessPieceType } from '../games/chessEngine';
import { PlayerColor } from '../types/game';

interface ChessPieceSvgProps {
  type: ChessPieceType;
  color: PlayerColor;
  className?: string;
}

export const ChessPieceSvg: React.FC<ChessPieceSvgProps> = ({
  type,
  color,
  className = 'w-full h-full',
}) => {
  const uid = useId().replace(/:/g, '');
  const isWhite = color === 'w';

  const bodyGradId = `chess-body-${uid}`;
  const shadeGradId = `chess-shade-${uid}`;
  const baseGradId = `chess-base-${uid}`;
  const accentGradId = `chess-accent-${uid}`;

  const stroke = isWhite ? '#2D2118' : '#120D0A';
  const innerLine = isWhite ? '#6E553D' : '#D9BE94';
  const rimHighlight = isWhite ? '#FFFFFF' : '#7A6353';

  return (
    <svg
      viewBox="0 0 48 48"
      className={`${className} drop-shadow-[0_3px_4px_rgba(0,0,0,0.52)] select-none`}
      aria-hidden="true"
    >
      <defs>
        {isWhite ? (
          <>
            <linearGradient id={bodyGradId} x1="18%" y1="8%" x2="86%" y2="92%">
              <stop offset="0%" stopColor="#FFFDF8" />
              <stop offset="48%" stopColor="#F4E6CC" />
              <stop offset="100%" stopColor="#D7BA8E" />
            </linearGradient>
            <linearGradient id={shadeGradId} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.65" />
              <stop offset="45%" stopColor="#F2DFBE" stopOpacity="0" />
              <stop offset="100%" stopColor="#9A7952" stopOpacity="0.35" />
            </linearGradient>
            <linearGradient id={baseGradId} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#FBF3E4" />
              <stop offset="50%" stopColor="#E5CCA2" />
              <stop offset="100%" stopColor="#BA9666" />
            </linearGradient>
            <linearGradient id={accentGradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#B45309" />
            </linearGradient>
          </>
        ) : (
          <>
            <linearGradient id={bodyGradId} x1="16%" y1="8%" x2="88%" y2="94%">
              <stop offset="0%" stopColor="#52433B" />
              <stop offset="45%" stopColor="#28201B" />
              <stop offset="100%" stopColor="#120E0C" />
            </linearGradient>
            <linearGradient id={shadeGradId} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#9C8474" stopOpacity="0.32" />
              <stop offset="45%" stopColor="#2A211C" stopOpacity="0" />
              <stop offset="100%" stopColor="#080605" stopOpacity="0.55" />
            </linearGradient>
            <linearGradient id={baseGradId} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#4A3C35" />
              <stop offset="50%" stopColor="#261E1A" />
              <stop offset="100%" stopColor="#100C0A" />
            </linearGradient>
            <linearGradient id={accentGradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FCD34D" />
              <stop offset="100%" stopColor="#D97706" />
            </linearGradient>
          </>
        )}
      </defs>

      {/* Subtle contact shadow */}
      <ellipse cx="24" cy="43.5" rx="14.5" ry="2.2" fill="#000000" opacity="0.28" />

      {type === 'p' && (
        <g stroke={stroke} strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round">
          {/* Finial head */}
          <circle cx="24" cy="12.5" r="4.8" fill={`url(#${bodyGradId})`} />
          <path d="M21.4 10.6a3 3 0 0 1 3.6-1" fill="none" stroke={rimHighlight} strokeWidth="0.9" opacity="0.7" />
          {/* Collar ring */}
          <ellipse cx="24" cy="17.8" rx="4.9" ry="1.6" fill={`url(#${baseGradId})`} />
          {/* Sculpted waist / stem */}
          <path
            d="M20.3 19.1c.2 3.8-2.2 6.8-4.7 9.4 2.3 1.4 14.5 1.4 16.8 0-2.5-2.6-4.9-5.6-4.7-9.4z"
            fill={`url(#${bodyGradId})`}
          />
          <path
            d="M20.3 19.1c.2 3.8-2.2 6.8-4.7 9.4 2.3 1.4 14.5 1.4 16.8 0-2.5-2.6-4.9-5.6-4.7-9.4z"
            fill={`url(#${shadeGradId})`}
            stroke="none"
          />
          {/* Turned mid-ring */}
          <path d="M14.2 30.2c0-1.2 4.4-2 9.8-2s9.8.8 9.8 2v2c0 1.2-4.4 2-9.8 2s-9.8-.8-9.8-2z" fill={`url(#${baseGradId})`} />
          {/* Stepped Pedestal Base */}
          <path d="M11.8 36.2c0-1.7 5.5-2.8 12.2-2.8s12.2 1.1 12.2 2.8v3.6c0 1.3-5.5 2.4-12.2 2.4s-12.2-1.1-12.2-2.4z" fill={`url(#${baseGradId})`} />
          <path d="M13.5 39.2c2.8 1.2 18.2 1.2 21 0" fill="none" stroke={innerLine} strokeWidth="0.95" opacity="0.85" />
          <path d="M15.6 35.5c2.4-.9 14.4-.9 16.8 0" fill="none" stroke={rimHighlight} strokeWidth="0.8" opacity="0.45" />
        </g>
      )}

      {type === 'r' && (
        <g stroke={stroke} strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round">
          {/* Crown Battlements */}
          <path
            d="M12.5 15.5V9.2h3.8v2.6h3.2V9.2h9v2.6h3.2V9.2h3.8v6.3l-2.6 2.7H15.1z"
            fill={`url(#${bodyGradId})`}
          />
          {/* Tower Shaft */}
          <path
            d="M15.4 18.2h17.2l1.4 13.8H14z"
            fill={`url(#${bodyGradId})`}
          />
          <path d="M15.4 18.2h17.2l1.4 13.8H14z" fill={`url(#${shadeGradId})`} stroke="none" />
          {/* Masonry bevel grooves */}
          <path d="M14.5 15.5h19" fill="none" stroke={innerLine} strokeWidth="1" />
          <path d="M16.2 18.3h15.6" fill="none" stroke={innerLine} strokeWidth="0.95" />
          <path d="M19.5 19.5l-.6 10.5M28.5 19.5l.6 10.5" fill="none" stroke={innerLine} strokeWidth="0.85" opacity="0.55" />
          {/* Pedestal collar & base */}
          <path d="M12.4 32h23.2l1.4 3.4H11z" fill={`url(#${baseGradId})`} />
          <path d="M9.8 35.4h28.4v4.8c0 1.1-6.4 2-14.2 2s-14.2-.9-14.2-2z" fill={`url(#${baseGradId})`} />
          <path d="M12 38.6h24" fill="none" stroke={innerLine} strokeWidth="0.95" opacity="0.8" />
          <path d="M11.2 35.9h25.6" fill="none" stroke={rimHighlight} strokeWidth="0.8" opacity="0.45" />
        </g>
      )}

      {type === 'n' && (
        <g stroke={stroke} strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round">
          {/* Flowing arched neck & back mane */}
          <path
            d="M23.5 10.4c11 1.2 16.6 8.8 15.8 25.4H15.2c0-7.2 8.2-6.8 8.3-17.2"
            fill={`url(#${bodyGradId})`}
          />
          {/* Sculpted head, muzzle, jaw & ear */}
          <path
            d="M24.2 18.4c.5 3.1-4.8 7-7.4 8.6-2.8 1.7-3.4 4.1-5.6 3.7-1.1-.2.9-2.4-.5-2.6-1.1-.1.2 1.4-1.3 1.9-1.5.5-3.8-.3-3.6-4.4.1-2.4 5.9-10.7 6.8-12 .5-.7 1.4-1.6 1.6-3.1-.7-1-.6-2.2-.3-3 .9-.9 2.7 1.9 2.7 1.9l2.1-.3s1-2 2.8-2.6c1 .2 1.1 2.7 1.1 2.7"
            fill={`url(#${bodyGradId})`}
          />
          {/* Mane crest detail */}
          <path
            d="M25.5 12.2c7.2 2 11.4 8.2 11.2 21.8"
            fill="none"
            stroke={innerLine}
            strokeWidth="1.05"
            opacity="0.72"
          />
          <path
            d="M27.8 16.5c4.5 2.4 6.7 7.2 6.8 16.2"
            fill="none"
            stroke={rimHighlight}
            strokeWidth="0.8"
            opacity="0.38"
          />
          {/* Sculpted cheek muscle & bridle ridge */}
          <path
            d="M14.5 18.5c-1.8 1.8-3.4 4.1-4.3 5.5"
            fill="none"
            stroke={innerLine}
            strokeWidth="0.9"
            opacity="0.65"
          />
          {/* Eye & nostril */}
          <circle cx="15.4" cy="15.2" r="1.15" fill={innerLine} stroke="none" />
          <circle cx="15.1" cy="14.9" r="0.35" fill={rimHighlight} stroke="none" opacity="0.85" />
          <ellipse cx="9.2" cy="25.8" rx="0.65" ry="0.9" transform="rotate(-25 9.2 25.8)" fill={innerLine} stroke="none" />
          {/* Pedestal Base */}
          <path d="M11.6 35.6c0-1.4 5.6-2.3 12.4-2.3s12.4.9 12.4 2.3v4.4c0 1.2-5.6 2.2-12.4 2.2s-12.4-1-12.4-2.2z" fill={`url(#${baseGradId})`} />
          <path d="M13.6 38.9c3 1 17.8 1 20.8 0" fill="none" stroke={innerLine} strokeWidth="0.95" opacity="0.82" />
        </g>
      )}

      {type === 'b' && (
        <g stroke={stroke} strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round">
          {/* Finial orb */}
          <circle cx="24" cy="7.6" r="2.6" fill={`url(#${accentGradId})`} />
          {/* Mitre dome */}
          <path
            d="M16.2 31.2c2.5 2.1 13.1 2.1 15.6 0 .4-1.3 0-2 0-2 0-2.1-2.2-3.5-2.2-3.5 5.4-1.7 5.7-11.2-5.6-15.6-11.3 4.4-11 13.9-5.6 15.6 0 0-2.2 1.4-2.2 3.5 0 0-.4.7 0 2z"
            fill={`url(#${bodyGradId})`}
          />
          <path
            d="M16.2 31.2c2.5 2.1 13.1 2.1 15.6 0 .4-1.3 0-2 0-2 0-2.1-2.2-3.5-2.2-3.5 5.4-1.7 5.7-11.2-5.6-15.6-11.3 4.4-11 13.9-5.6 15.6 0 0-2.2 1.4-2.2 3.5 0 0-.4.7 0 2z"
            fill={`url(#${shadeGradId})`}
            stroke="none"
          />
          {/* Mitre cleft & cross inlay */}
          <path d="M24 14.5v5.8M21.2 17.3h5.6" stroke={innerLine} strokeWidth="1.35" fill="none" />
          <path d="M18.4 25.7h11.2M16.5 29.2h15" stroke={innerLine} strokeWidth="1.05" fill="none" opacity="0.85" />
          {/* Draped Ribbons & Base */}
          <path
            d="M10.2 36.2c3.2-1 10.2.3 13.8-2 3.6 2.3 10.6 1 13.8 2 0 0 1.4.7 2.4 2-.7.9-1.6.9-2.8.5-3.4-1-10.2.5-13.4-1-3.2 1.5-10 0-13.4 1-1.2.4-2.1.4-2.8-.5 1-1.3 2.4-2 2.4-2z"
            fill={`url(#${baseGradId})`}
          />
          <path d="M12.5 39.2c3.5 1.5 19.5 1.5 23 0" fill="none" stroke={innerLine} strokeWidth="0.95" opacity="0.8" />
        </g>
      )}

      {type === 'q' && (
        <g stroke={stroke} strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round">
          {/* Crown Spire Pearls */}
          <circle cx="7.2" cy="12.5" r="2.2" fill={`url(#${accentGradId})`} />
          <circle cx="15" cy="9.5" r="2.2" fill={`url(#${accentGradId})`} />
          <circle cx="24" cy="8.2" r="2.4" fill={`url(#${accentGradId})`} />
          <circle cx="33" cy="9.5" r="2.2" fill={`url(#${accentGradId})`} />
          <circle cx="40.8" cy="12.5" r="2.2" fill={`url(#${accentGradId})`} />
          {/* 5-point Coronet */}
          <path
            d="M10.2 26.8c8.2-1.4 19.4-1.4 27.6 0l2.6-12.1-7.4 10.8-.3-13.7-5.2 13.2L24 10.8 20.5 25l-5.2-13.2-.3 13.7-7.4-10.8 2.6 12.1z"
            fill={`url(#${bodyGradId})`}
          />
          <path
            d="M10.2 26.8c8.2-1.4 19.4-1.4 27.6 0l2.6-12.1-7.4 10.8-.3-13.7-5.2 13.2L24 10.8 20.5 25l-5.2-13.2-.3 13.7-7.4-10.8 2.6 12.1z"
            fill={`url(#${shadeGradId})`}
            stroke="none"
          />
          {/* Sculpted Waist & Royal Plinth */}
          <path
            d="M10.2 26.8c0 2 1.5 2.2 2.4 4.1.9 1.4.8 1.2.4 3.5-1.4 1-1.3 2.4-1.3 2.4-1.3 1.4.5 2.4.5 2.4 6.2 1.1 17.4 1.1 23.6 0 0 0 1.8-1 .5-2.4 0 0 .1-1.4-1.3-2.4-.4-2.3-.5-2.1.4-3.5.9-1.9 2.4-2.1 2.4-4.1-8.2-1.4-19.4-1.4-27.6 0z"
            fill={`url(#${baseGradId})`}
          />
          {/* Royal Band & Jewels */}
          <path d="M12.6 30.8c4-1 18.8-1 22.8 0M13 34.4c6-.9 16-.9 22 0" fill="none" stroke={innerLine} strokeWidth="1" opacity="0.88" />
          <circle cx="24" cy="28.3" r="1.2" fill={`url(#${accentGradId})`} stroke="none" />
          <circle cx="17.5" cy="28.7" r="0.9" fill={innerLine} stroke="none" opacity="0.75" />
          <circle cx="30.5" cy="28.7" r="0.9" fill={innerLine} stroke="none" opacity="0.75" />
        </g>
      )}

      {type === 'k' && (
        <g stroke={stroke} strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round">
          {/* Imperial Cross */}
          <path d="M24 12.2V5.6M21 8.2h6" stroke={isWhite ? '#B45309' : '#F59E0B'} strokeWidth="2.1" />
          <path d="M24 12.2V5.6M21 8.2h6" stroke={stroke} strokeWidth="0.9" />
          {/* Central Miter Arch */}
          <path
            d="M24 25.8s4.4-7.4 3-10.6c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.4 3.2 3 10.6 3 10.6z"
            fill={`url(#${bodyGradId})`}
          />
          {/* Lobed Crown Body */}
          <path
            d="M12.6 38.2c5.8 3.2 17 3.2 22.8 0v-7.1s9-4.5 6-10.5c-4-6.4-13.6-3.3-16 4v3.1-3.1c-3.4-7.3-13-10.4-16-4-3 6 5.2 10 5.2 10z"
            fill={`url(#${bodyGradId})`}
          />
          <path
            d="M12.6 38.2c5.8 3.2 17 3.2 22.8 0v-7.1s9-4.5 6-10.5c-4-6.4-13.6-3.3-16 4v3.1-3.1c-3.4-7.3-13-10.4-16-4-3 6 5.2 10 5.2 10z"
            fill={`url(#${shadeGradId})`}
            stroke="none"
          />
          {/* Crown Ribs & Jewelled Pedestal Bands */}
          <path
            d="M13.8 22.2c2.5-2.6 6.2-1.8 8.3 2.2M34.2 22.2c-2.5-2.6-6.2-1.8-8.3 2.2"
            fill="none"
            stroke={rimHighlight}
            strokeWidth="0.85"
            opacity="0.4"
          />
          <path
            d="M12.6 31.2c5.8-2.6 17-2.6 22.8 0m-22.8 3.5c5.8-2.6 17-2.6 22.8 0m-22.8 3.5c5.8-2.6 17-2.6 22.8 0"
            fill="none"
            stroke={innerLine}
            strokeWidth="1.05"
            opacity="0.9"
          />
          <circle cx="24" cy="18.2" r="1.15" fill={`url(#${accentGradId})`} stroke="none" />
        </g>
      )}
    </svg>
  );
};
