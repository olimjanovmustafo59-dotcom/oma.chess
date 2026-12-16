import React, { useState } from 'react';
import { RotateCcw, Home, Play, Trophy, Handshake, Copy, Check, Link2, Eye, Crown } from 'lucide-react';
import { motion } from 'motion/react';
import { ChessPieceType } from '../games/chessEngine';
import { GameMode, GameResult, GameType, PlayerColor } from '../types/game';
import { ChessPieceSvg } from './ChessPieceSvg';

interface PromotionModalProps {
  color: PlayerColor;
  onSelect: (piece: ChessPieceType) => void;
}

export const PromotionModal: React.FC<PromotionModalProps> = ({ color, onSelect }) => {
  const options: { type: ChessPieceType; label: string }[] = [
    { type: 'q', label: 'Farzin' },
    { type: 'r', label: 'Rux' },
    { type: 'b', label: 'Fil' },
    { type: 'n', label: 'Ot' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-sm rounded-xl border border-[#F5EFE6]/15 bg-[#1E1713] p-5 shadow-2xl"
      >
        <h3 className="mb-1 text-center font-display text-lg font-bold text-[#FBF7EE]">
          Piyodani almashtirish
        </h3>
        <p className="mb-4 text-center text-xs text-[#A89885]">
          Qaysi donaga aylantirishni tanlang
        </p>

        <div className="grid grid-cols-4 gap-2.5">
          {options.map((opt) => (
            <button
              key={opt.type}
              type="button"
              onClick={() => onSelect(opt.type)}
              className="flex flex-col items-center gap-1.5 rounded-lg border border-[#F5EFE6]/12 bg-[#2A201A] p-3 transition-colors hover:border-amber-500/60 hover:bg-[#352922]"
            >
              <div className="h-11 w-11">
                <ChessPieceSvg type={opt.type} color={color} />
              </div>
              <span className="text-xs font-medium text-[#E5DACB]">{opt.label}</span>
            </button>
          ))}
        </div>
      </motion.div>
    </div>
  );
};

interface PauseModalProps {
  gameMode: GameMode;
  onResume: () => void;
  onRestart: () => void;
  onMainMenu: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  gameMode,
  onResume,
  onRestart,
  onMainMenu,
}) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-xs rounded-xl border border-[#F5EFE6]/15 bg-[#1E1713] p-6 shadow-2xl"
      >
        <h2 className="mb-1 text-center font-display text-2xl font-bold text-[#FBF7EE]">
          {gameMode === 'online' ? 'Xona menyusi' : "O'yin to'xtatildi"}
        </h2>
        <p className="mb-6 text-center text-xs text-[#A89885]">
          Davom etish uchun tanlang
        </p>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={onResume}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-600 px-4 py-2.5 text-sm font-semibold text-[#16100C] hover:bg-amber-500 whitespace-nowrap"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>Davom ettirish</span>
          </button>

          {gameMode !== 'online' && (
            <button
              type="button"
              onClick={onRestart}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#F5EFE6]/15 bg-[#2A201A] px-4 py-2.5 text-sm font-medium text-[#F5EFE6] hover:border-[#F5EFE6]/30 hover:bg-[#342821] whitespace-nowrap"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Qayta boshlash</span>
            </button>
          )}

          <button
            type="button"
            onClick={onMainMenu}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#F5EFE6]/10 bg-transparent px-4 py-2.5 text-sm font-medium text-[#B8A896] hover:bg-[#2A201A] hover:text-white whitespace-nowrap"
          >
            <Home className="h-4 w-4" />
            <span>{gameMode === 'online' ? 'Xonadan chiqish' : 'Bosh menyu'}</span>
          </button>
        </div>
      </motion.div>
    </div>
  );
};

interface WaitingRoomModalProps {
  roomId: string;
  gameType: GameType;
  myColor: PlayerColor;
  onCancel: () => void;
}

export const WaitingRoomModal: React.FC<WaitingRoomModalProps> = ({
  roomId,
  gameType,
  myColor,
  onCancel,
}) => {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const copyCode = () => {
    navigator.clipboard?.writeText(roomId).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const copyInviteLink = () => {
    const url = `${window.location.origin}/?room=${roomId}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-sm rounded-xl border border-[#F5EFE6]/15 bg-[#1E1713] p-6 shadow-2xl"
      >
        <h2 className="mb-1 text-center font-display text-xl font-bold text-[#FBF7EE]">
          Raqib kutilmoqda
        </h2>
        <p className="mb-5 text-center text-xs text-[#A89885]">
          {gameType === 'chess' ? 'Shaxmat' : 'Shashka'} · Sizning rangingiz:{' '}
          {myColor === 'w' ? 'Oq' : 'Qora'}
        </p>

        <div className="mb-4 rounded-lg border border-amber-500/35 bg-[#140F0C] px-4 py-3 text-center">
          <span className="mb-1 block text-[11px] text-[#A89885]">Xona kodi</span>
          <span className="font-mono-tabular text-2xl font-bold tracking-[0.22em] text-amber-300">
            {roomId}
          </span>
        </div>

        <div className="mb-5 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={copyCode}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-[#F5EFE6]/15 bg-[#2A201A] px-3 py-2 text-xs font-medium text-[#F5EFE6] hover:border-amber-500/40 whitespace-nowrap"
          >
            {copiedCode ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copiedCode ? 'Nusxalandi' : 'Kodni nusxalash'}</span>
          </button>
          <button
            type="button"
            onClick={copyInviteLink}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-[#F5EFE6]/15 bg-[#2A201A] px-3 py-2 text-xs font-medium text-[#F5EFE6] hover:border-amber-500/40 whitespace-nowrap"
          >
            {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Link2 className="h-3.5 w-3.5" />}
            <span>{copiedLink ? 'Havola tayyor' : 'Havola yuborish'}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onCancel}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#F5EFE6]/10 bg-transparent px-4 py-2 text-xs font-medium text-[#B8A896] hover:bg-[#2A201A] hover:text-white"
        >
          Bekor qilish
        </button>
      </motion.div>
    </div>
  );
};

interface GameOverModalProps {
  gameType: GameType;
  gameMode: GameMode;
  myColor?: PlayerColor;
  rematchVotes?: { w: boolean; b: boolean };
  result: GameResult;
  movesCount: number;
  capturesCount: number;
  onInspectBoard: () => void;
  onPlayAgain: () => void;
  onMainMenu: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  gameType,
  gameMode,
  myColor = 'w',
  rematchVotes,
  result,
  movesCount,
  capturesCount,
  onInspectBoard,
  onPlayAgain,
  onMainMenu,
}) => {
  const isDraw = result.winner === 'draw';
  const isCheckmate = result.reason.startsWith('Mot!');
  const isStalemate = result.reason.startsWith('Pat!');

  const title = isCheckmate
    ? 'Shoh va Mot!'
    : isStalemate
      ? 'Pat — Durang'
      : isDraw
        ? 'Durang'
        : result.winner === 'w'
          ? "Oqlar g'alabasi!"
          : "Qoralar g'alabasi!";

  const iVotedRematch = Boolean(rematchVotes && rematchVotes[myColor]);
  const oppColor: PlayerColor = myColor === 'w' ? 'b' : 'w';
  const oppVotedRematch = Boolean(rematchVotes && rematchVotes[oppColor]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-sm rounded-xl border border-[#F5EFE6]/15 bg-[#1E1713] p-6 shadow-2xl"
      >
        <div
          className={`mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full ${
            isCheckmate
              ? 'bg-red-500/18 text-amber-300 ring-1 ring-amber-400/40'
              : 'bg-amber-500/15 text-amber-400'
          }`}
        >
          {isDraw ? (
            <Handshake className="h-6 w-6" />
          ) : isCheckmate ? (
            <Crown className="h-6 w-6" />
          ) : (
            <Trophy className="h-6 w-6" />
          )}
        </div>

        <h2 className="mb-1 text-center font-display text-2xl font-bold text-[#FBF7EE]">
          {title}
        </h2>
        <p className="mb-5 text-center text-sm text-[#C7B9A6]">{result.reason}</p>

        <div className="mb-5 flex items-center justify-center gap-4 border-y border-[#F5EFE6]/10 py-3 text-xs text-[#A89885] font-mono-tabular">
          <span>{gameType === 'chess' ? 'Shaxmat' : 'Shashka'}</span>
          <span aria-hidden="true">·</span>
          <span>{movesCount} yurish</span>
          <span aria-hidden="true">·</span>
          <span>{capturesCount} ta urish</span>
        </div>

        {gameMode === 'online' && oppVotedRematch && !iVotedRematch && (
          <p className="mb-3 text-center text-xs font-medium text-amber-300">
            Raqib qayta o'ynashni taklif qildi
          </p>
        )}

        <div className="space-y-2">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onPlayAgain}
              disabled={gameMode === 'online' && iVotedRematch}
              className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-amber-600 px-4 py-2.5 text-sm font-semibold text-[#16100C] hover:bg-amber-500 disabled:opacity-60 whitespace-nowrap"
            >
              <RotateCcw className="h-4 w-4" />
              <span>
                {gameMode === 'online' && iVotedRematch
                  ? 'Raqib kutilmoqda...'
                  : "Qayta o'ynash"}
              </span>
            </button>
            <button
              type="button"
              onClick={onMainMenu}
              className="flex items-center justify-center gap-2 rounded-lg border border-[#F5EFE6]/15 bg-[#2A201A] px-4 py-2.5 text-sm font-medium text-[#E5DACB] hover:border-[#F5EFE6]/30 hover:text-white whitespace-nowrap"
            >
              <Home className="h-4 w-4" />
              <span>Menyu</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onInspectBoard}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#F5EFE6]/10 bg-transparent px-4 py-2 text-xs font-medium text-[#B8A896] hover:bg-[#2A201A] hover:text-white whitespace-nowrap"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Taxtani ko'rish</span>
          </button>
        </div>
      </motion.div>
    </div>
  );
};
