import React, { useLayoutEffect, useRef } from 'react';
import type { ChessPiece } from '../games/chessEngine';
import type { CheckersPiece } from '../games/checkersEngine';
import { ChessPieceSvg } from './ChessPieceSvg';
import { CheckersPieceSvg } from './CheckersPieceSvg';

export interface BoardSquareProps {
  row: number;
  col: number;
  isDark: boolean;
  lightClass: string;
  darkClass: string;
  coordLightClass: string;
  coordDarkClass: string;
  rankLabel: string | null;
  fileLabel: string | null;
  isSelected: boolean;
  isLastFrom: boolean;
  isLastTo: boolean;
  isHintFrom: boolean;
  isHintTo: boolean;
  isTarget: boolean;
  isHoverTarget: boolean;
  isCheckedKing: boolean;
  isCheckmatedKing: boolean;
  isMandatoryOrigin: boolean;
  isDimmedCaptured: boolean;
  isDragOrigin: boolean;
  canInteract: boolean;
  rotatePiece180: boolean;
  chessPiece: ChessPiece | null;
  checkersPiece: CheckersPiece | null;
  slideTrigger: string | null; // "moveId:dx:dy"
  onSquareClick: (row: number, col: number) => void;
  onPiecePointerDown: (e: React.PointerEvent, row: number, col: number) => void;
}

export const BoardSquare = React.memo<BoardSquareProps>(
  ({
    row,
    col,
    isDark,
    lightClass,
    darkClass,
    coordLightClass,
    coordDarkClass,
    rankLabel,
    fileLabel,
    isSelected,
    isLastFrom,
    isLastTo,
    isHintFrom,
    isHintTo,
    isTarget,
    isHoverTarget,
    isCheckedKing,
    isCheckmatedKing,
    isMandatoryOrigin,
    isDimmedCaptured,
    isDragOrigin,
    canInteract,
    rotatePiece180,
    chessPiece,
    checkersPiece,
    slideTrigger,
    onSquareClick,
    onPiecePointerDown,
  }) => {
    const pieceWrapRef = useRef<HTMLDivElement | null>(null);
    const prevTriggerRef = useRef<string | null>(null);

    useLayoutEffect(() => {
      if (!slideTrigger || slideTrigger === prevTriggerRef.current) return;
      prevTriggerRef.current = slideTrigger;
      const el = pieceWrapRef.current;
      if (!el || typeof el.animate !== 'function') return;

      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (prefersReduced) return;

      const parts = slideTrigger.split(':');
      const dx = Number(parts[1]) || 0;
      const dy = Number(parts[2]) || 0;
      if (dx === 0 && dy === 0) return;

      const baseRotate = rotatePiece180 ? ' rotate(180deg)' : '';
      el.animate(
        [
          {
            transform: `translate3d(${dx * 100}%, ${dy * 100}%, 0) scale(1.06)${baseRotate}`,
          },
          {
            transform: `translate3d(0, 0, 0) scale(1)${baseRotate}`,
          },
        ],
        {
          duration: 185,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        }
      );
    }, [rotatePiece180, slideTrigger]);

    const hasPiece = Boolean(chessPiece || checkersPiece);

    return (
      <button
        type="button"
        onClick={() => onSquareClick(row, col)}
        aria-label={`${fileLabel ?? ''}${rankLabel ?? ''}` || `Square ${row},${col}`}
        className={`relative flex select-none items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.08),inset_0_-1px_0_rgba(0,0,0,0.14)] focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-amber-400 ${
          isDark ? darkClass : lightClass
        }`}
      >
        {(isLastFrom || isLastTo) && (
          <div className="pointer-events-none absolute inset-0 bg-amber-400/26 shadow-[inset_0_0_0_1px_rgba(251,191,36,0.22)]" />
        )}

        {isSelected && (
          <div className="pointer-events-none absolute inset-0 bg-amber-500/35 ring-2 ring-inset ring-amber-300" />
        )}

        {isHoverTarget && isTarget && (
          <div className="pointer-events-none absolute inset-0 bg-amber-300/32 ring-2 ring-inset ring-amber-200" />
        )}

        {isMandatoryOrigin && !isSelected && (
          <div className="pointer-events-none absolute inset-1 rounded-full ring-2 ring-amber-400/85" />
        )}

        {(isHintFrom || isHintTo) && (
          <div className="pointer-events-none absolute inset-0 bg-emerald-400/32 ring-2 ring-inset ring-emerald-300" />
        )}

        {(isCheckedKing || isCheckmatedKing) && (
          <div
            className={`animate-check-ring pointer-events-none absolute inset-0 ${
              isCheckmatedKing
                ? 'bg-[radial-gradient(circle,rgba(220,38,38,0.82)_0%,rgba(153,27,27,0.58)_65%,rgba(127,29,29,0.45)_100%)] ring-2 ring-inset ring-red-300'
                : 'bg-[radial-gradient(circle,rgba(239,68,68,0.65)_0%,rgba(220,38,38,0.24)_72%,transparent_100%)] ring-2 ring-inset ring-red-400'
            }`}
          />
        )}

        {isCheckmatedKing && (
          <span
            aria-label="Mot"
            className="pointer-events-none absolute right-0.5 top-0.5 z-30 flex h-4 w-4 items-center justify-center rounded bg-red-600 font-mono-tabular text-[10px] font-bold leading-none text-white shadow ring-1 ring-amber-200/80"
          >
            #
          </span>
        )}

        {rankLabel && (
          <span
            className={`pointer-events-none absolute left-1 top-0.5 font-mono-tabular text-[10px] font-semibold leading-none ${
              isDark ? coordDarkClass : coordLightClass
            } opacity-85`}
          >
            {rankLabel}
          </span>
        )}

        {fileLabel && (
          <span
            className={`pointer-events-none absolute bottom-0.5 right-1 font-mono-tabular text-[10px] font-semibold leading-none ${
              isDark ? coordDarkClass : coordLightClass
            } opacity-85`}
          >
            {fileLabel}
          </span>
        )}

        {(chessPiece || checkersPiece) && (
          <div
            ref={pieceWrapRef}
            onPointerDown={
              canInteract ? (e) => onPiecePointerDown(e, row, col) : undefined
            }
            style={{
              transform: rotatePiece180 ? 'rotate(180deg)' : undefined,
              touchAction: canInteract ? 'none' : undefined,
            }}
            className={`relative z-10 h-[86%] w-[86%] will-change-transform ${
              isDragOrigin ? 'opacity-20' : 'opacity-100'
            } ${
              canInteract
                ? 'cursor-grab active:cursor-grabbing'
                : 'cursor-default'
            }`}
          >
            {chessPiece ? (
              <ChessPieceSvg type={chessPiece.type} color={chessPiece.color} />
            ) : checkersPiece ? (
              <CheckersPieceSvg
                color={checkersPiece.color}
                isKing={checkersPiece.isKing}
                dimmed={isDimmedCaptured}
              />
            ) : null}
          </div>
        )}

        {isTarget && !hasPiece && (
          <span className="pointer-events-none relative z-20 h-[25%] w-[25%] rounded-full bg-[#16110E]/45 shadow-[0_1px_2px_rgba(0,0,0,0.35)] ring-2 ring-amber-200/75" />
        )}
        {isTarget && hasPiece && (
          <span className="pointer-events-none absolute inset-[5%] z-20 rounded-full border-[3px] border-amber-300/95 shadow-[inset_0_0_8px_rgba(251,191,36,0.45)]" />
        )}
      </button>
    );
  }
);

BoardSquare.displayName = 'BoardSquare';
