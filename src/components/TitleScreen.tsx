import React, { useEffect, useState } from 'react';
import { BookOpen, Bot, Globe, Plus, LogIn, Users, Play, X, RefreshCw } from 'lucide-react';
import {
  Difficulty,
  GameMode,
  GameStats,
  GameType,
  PublicRoomSummary,
  SideChoice,
  TimeControlSeconds,
} from '../types/game';
import type { OnlineTransport } from '../utils/onlineClient';

interface TitleScreenProps {
  gameType: GameType;
  setGameType: (g: GameType) => void;
  gameMode: GameMode;
  setGameMode: (m: GameMode) => void;
  difficulty: Difficulty;
  setDifficulty: (d: Difficulty) => void;
  sideChoice: SideChoice;
  setSideChoice: (s: SideChoice) => void;
  timeControl: TimeControlSeconds;
  setTimeControl: (t: TimeControlSeconds) => void;
  playerName: string;
  setPlayerName: (name: string) => void;
  joinCode: string;
  setJoinCode: (code: string) => void;
  isPublicRoom: boolean;
  setIsPublicRoom: (v: boolean) => void;
  publicRooms: PublicRoomSummary[];
  wsConnected: boolean;
  onlineTransport: OnlineTransport;
  onlineError: string | null;
  clearOnlineError: () => void;
  stats: GameStats;
  onStartLocal: () => void;
  onCreateOnlineRoom: () => void;
  onJoinOnlineRoom: (code: string) => void;
}

const BACKDROP_URL = '/src/assets/images/chess_checkers_table_backdrop_1797165959511.jpg';
const TIME_OPTIONS: TimeControlSeconds[] = [0, 180, 300, 600, 900, 1800];

export const TitleScreen: React.FC<TitleScreenProps> = ({
  gameType,
  setGameType,
  gameMode,
  setGameMode,
  difficulty,
  setDifficulty,
  sideChoice,
  setSideChoice,
  timeControl,
  setTimeControl,
  playerName,
  setPlayerName,
  joinCode,
  setJoinCode,
  isPublicRoom,
  setIsPublicRoom,
  publicRooms,
  wsConnected,
  onlineTransport,
  onlineError,
  clearOnlineError,
  stats,
  onStartLocal,
  onCreateOnlineRoom,
  onJoinOnlineRoom,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [onlineTab, setOnlineTab] = useState<'create' | 'join'>(() =>
    joinCode.trim().length > 0 ? 'join' : 'create'
  );

  useEffect(() => {
    if (joinCode.trim().length > 0) {
      setOnlineTab('join');
    }
  }, [joinCode]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (showRules) {
        if (e.key === 'Escape') setShowRules(false);
        return;
      }
      if (gameMode === 'online') return;
      if (e.key === 'Enter' || e.key === ' ') {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'BUTTON' || tag === 'INPUT') return;
        e.preventDefault();
        onStartLocal();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [gameMode, onStartLocal, showRules]);

  const totalChess = stats.chess.wins + stats.chess.losses + stats.chess.draws;
  const totalCheckers = stats.checkers.wins + stats.checkers.losses + stats.checkers.draws;

  return (
    <div className="relative h-dvh w-screen overflow-y-auto overflow-x-hidden bg-[#140F0C] text-[#F5EFE6]">
      {/* Key Art Backdrop with CSS Fallback */}
      <div className="fixed inset-0 bg-[radial-gradient(circle_at_72%_45%,#3A2618_0%,#1A130E_55%,#110C09_100%)]">
        {!imgFailed && (
          <img
            src={BACKDROP_URL}
            alt="Yog'och shaxmat va shashka taxtasi"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover object-center opacity-80"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-[#130E0B] via-[#130E0B]/92 to-[#130E0B]/30" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#130E0B] via-transparent to-[#130E0B]/50" />
      </div>

      {/* Main Content Stage */}
      <div className="relative z-10 flex min-h-dvh flex-col justify-between px-5 py-5 sm:px-10 sm:py-7 lg:px-16 lg:py-8">
        {/* Top Row: Quiet brand lockup + Rules button */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <svg
              viewBox="0 0 36 36"
              className="h-8 w-8 shrink-0 text-amber-400"
              aria-hidden="true"
            >
              <rect x="2" y="2" width="32" height="32" rx="4" fill="#2A1F18" stroke="#D97706" strokeWidth="1.5" />
              <rect x="6" y="6" width="12" height="12" fill="#E7D5B8" />
              <rect x="18" y="6" width="12" height="12" fill="#7C4D30" />
              <rect x="6" y="18" width="12" height="12" fill="#7C4D30" />
              <rect x="18" y="18" width="12" height="12" fill="#E7D5B8" />
              <circle cx="12" cy="12" r="3.5" fill="#261D17" />
              <circle cx="24" cy="24" r="3.5" fill="#F5EFE6" />
            </svg>
            <span className="font-display text-lg font-semibold tracking-tight text-[#F5EFE6] whitespace-nowrap">
              Taxta Ustasi
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowRules(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-[#F5EFE6]/15 bg-[#231B16]/80 px-3.5 py-2 text-xs font-medium text-[#E5DACB] transition-colors duration-150 hover:border-amber-500/40 hover:text-white focus-visible:outline-2 focus-visible:outline-amber-400 whitespace-nowrap shrink-0"
          >
            <BookOpen className="h-3.5 w-3.5 text-amber-400" />
            <span>Qoidalar</span>
          </button>
        </div>

        {/* Left Focal Column */}
        <div className="my-auto max-w-xl py-4">
          <div className="mb-2.5">
            <h1 className="font-display text-4xl font-bold tracking-tight text-[#FBF7EE] sm:text-5xl lg:text-[3.35rem] leading-[1.08] [text-wrap:balance]">
              Shaxmat <span className="text-amber-400">&amp;</span> Shashka
            </h1>
          </div>

          <p className="mb-5 max-w-md text-sm leading-relaxed text-[#C7B9A6] sm:text-base">
            Aqlli bot, bitta taxtada ikki kishilik bahs yoki internet orqali jonli online bellashuv.
          </p>

          {/* Configuration Controls */}
          <div className="space-y-4 rounded-xl border border-[#F5EFE6]/10 bg-[#1D1612]/92 p-5 shadow-2xl">
            {/* Opponent Mode */}
            <div>
              <span className="mb-2 block text-xs font-medium text-[#A89885]">
                O'yin rejimi
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    clearOnlineError();
                    setGameMode('ai');
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-all duration-150 sm:text-sm whitespace-nowrap ${
                    gameMode === 'ai'
                      ? 'border-amber-500/70 bg-amber-500/15 text-amber-200'
                      : 'border-[#F5EFE6]/10 bg-[#271E19] text-[#C7B9A6] hover:border-[#F5EFE6]/25 hover:text-white'
                  }`}
                >
                  <Bot className="h-4 w-4 shrink-0" />
                  <span>Bot</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearOnlineError();
                    setGameMode('pvp');
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-all duration-150 sm:text-sm whitespace-nowrap ${
                    gameMode === 'pvp'
                      ? 'border-amber-500/70 bg-amber-500/15 text-amber-200'
                      : 'border-[#F5EFE6]/10 bg-[#271E19] text-[#C7B9A6] hover:border-[#F5EFE6]/25 hover:text-white'
                  }`}
                >
                  <Users className="h-4 w-4 shrink-0" />
                  <span>2 O'yinchi</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearOnlineError();
                    setGameMode('online');
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-all duration-150 sm:text-sm whitespace-nowrap ${
                    gameMode === 'online'
                      ? 'border-amber-500/70 bg-amber-500/15 text-amber-200'
                      : 'border-[#F5EFE6]/10 bg-[#271E19] text-[#C7B9A6] hover:border-[#F5EFE6]/25 hover:text-white'
                  }`}
                >
                  <Globe className="h-4 w-4 shrink-0" />
                  <span>Online</span>
                </button>
              </div>
            </div>

            {gameMode !== 'online' ? (
              <>
                {/* Game Selector */}
                <div>
                  <span className="mb-2 block text-xs font-medium text-[#A89885]">
                    O'yinni tanlang
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setGameType('chess')}
                      className={`flex items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-semibold transition-all duration-150 whitespace-nowrap ${
                        gameType === 'chess'
                          ? 'border-amber-500/70 bg-amber-500/15 text-amber-200'
                          : 'border-[#F5EFE6]/10 bg-[#271E19] text-[#C7B9A6] hover:border-[#F5EFE6]/25 hover:text-white'
                      }`}
                    >
                      <span>Shaxmat</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setGameType('checkers')}
                      className={`flex items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-semibold transition-all duration-150 whitespace-nowrap ${
                        gameType === 'checkers'
                          ? 'border-amber-500/70 bg-amber-500/15 text-amber-200'
                          : 'border-[#F5EFE6]/10 bg-[#271E19] text-[#C7B9A6] hover:border-[#F5EFE6]/25 hover:text-white'
                      }`}
                    >
                      <span>Shashka</span>
                    </button>
                  </div>
                </div>

                {/* Bot Difficulty & Side */}
                {gameMode === 'ai' && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <span className="mb-1.5 block text-xs font-medium text-[#A89885]">
                        Bot darajasi
                      </span>
                      <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#140F0C] p-1">
                        {(['easy', 'medium', 'hard'] as Difficulty[]).map((level) => {
                          const label =
                            level === 'easy' ? 'Oson' : level === 'medium' ? "O'rta" : 'Qiyin';
                          return (
                            <button
                              key={level}
                              type="button"
                              onClick={() => setDifficulty(level)}
                              className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                                difficulty === level
                                  ? 'bg-[#332720] text-amber-300 shadow-sm'
                                  : 'text-[#A89885] hover:text-[#F5EFE6]'
                              }`}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <span className="mb-1.5 block text-xs font-medium text-[#A89885]">
                        Sizning rangingiz
                      </span>
                      <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#140F0C] p-1">
                        {(['w', 'b', 'random'] as SideChoice[]).map((side) => {
                          const label = side === 'w' ? 'Oq' : side === 'b' ? 'Qora' : 'Tasodif';
                          return (
                            <button
                              key={side}
                              type="button"
                              onClick={() => setSideChoice(side)}
                              className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                                sideChoice === side
                                  ? 'bg-[#332720] text-amber-300 shadow-sm'
                                  : 'text-[#A89885] hover:text-[#F5EFE6]'
                              }`}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* Time Control up to 30 min */}
                <div>
                  <span className="mb-1.5 block text-xs font-medium text-[#A89885]">
                    Vaqt nazorati (30 daqiqagacha)
                  </span>
                  <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#140F0C] p-1 sm:grid-cols-6">
                    {TIME_OPTIONS.map((sec) => {
                      const label = sec === 0 ? 'Cheksiz' : `${sec / 60} daq`;
                      return (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => setTimeControl(sec)}
                          className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                            timeControl === sec
                              ? 'bg-[#332720] text-amber-300 shadow-sm'
                              : 'text-[#A89885] hover:text-[#F5EFE6]'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Primary Start CTA */}
                <button
                  type="button"
                  onClick={onStartLocal}
                  className="mt-1 flex w-full items-center justify-center gap-2.5 rounded-lg bg-amber-600 px-6 py-3 text-sm font-semibold text-[#16100C] transition-all duration-150 hover:bg-amber-500 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 whitespace-nowrap"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>O'yinni boshlash</span>
                </button>
              </>
            ) : (
              /* Online Multiplayer Panel */
              <div className="space-y-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex-1">
                    <label htmlFor="player-name" className="mb-1 block text-xs font-medium text-[#A89885]">
                      Ismingiz
                    </label>
                    <input
                      id="player-name"
                      type="text"
                      maxLength={20}
                      value={playerName}
                      onChange={(e) => setPlayerName(e.target.value)}
                      placeholder="Ismingizni kiriting"
                      className="w-full rounded-lg border border-[#F5EFE6]/15 bg-[#140F0C] px-3 py-2 text-sm text-[#F5EFE6] placeholder:text-[#786857] focus:border-amber-500 focus:outline-none"
                    />
                  </div>
                  <div className="pt-5 text-xs text-[#A89885] whitespace-nowrap">
                    {wsConnected
                      ? onlineTransport === 'p2p'
                        ? 'P2P tayyor'
                        : 'Serverga ulangan'
                      : 'Ulanmoqda...'}
                  </div>
                </div>

                {/* Create vs Join Tabs */}
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#140F0C] p-1">
                  <button
                    type="button"
                    onClick={() => {
                      clearOnlineError();
                      setOnlineTab('create');
                    }}
                    className={`flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      onlineTab === 'create'
                        ? 'bg-[#332720] text-amber-300'
                        : 'text-[#A89885] hover:text-white'
                    }`}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Xona yaratish</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      clearOnlineError();
                      setOnlineTab('join');
                    }}
                    className={`flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      onlineTab === 'join'
                        ? 'bg-[#332720] text-amber-300'
                        : 'text-[#A89885] hover:text-white'
                    }`}
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    <span>
                      {onlineTransport === 'ws'
                        ? `Xonaga kirish (${publicRooms.length})`
                        : 'Kod bilan kirish'}
                    </span>
                  </button>
                </div>

                {onlineError && (
                  <div className="rounded-lg border border-red-500/40 bg-red-950/40 px-3 py-2 text-xs text-red-200">
                    {onlineError}
                  </div>
                )}

                {onlineTab === 'create' ? (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <span className="mb-1 block text-xs font-medium text-[#A89885]">O'yin</span>
                        <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#140F0C] p-1">
                          <button
                            type="button"
                            onClick={() => setGameType('chess')}
                            className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                              gameType === 'chess'
                                ? 'bg-[#332720] text-amber-300'
                                : 'text-[#A89885] hover:text-white'
                            }`}
                          >
                            Shaxmat
                          </button>
                          <button
                            type="button"
                            onClick={() => setGameType('checkers')}
                            className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                              gameType === 'checkers'
                                ? 'bg-[#332720] text-amber-300'
                                : 'text-[#A89885] hover:text-white'
                            }`}
                          >
                            Shashka
                          </button>
                        </div>
                      </div>

                      <div>
                        <span className="mb-1 block text-xs font-medium text-[#A89885]">Tomon</span>
                        <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#140F0C] p-1">
                          {(['w', 'b', 'random'] as SideChoice[]).map((side) => (
                            <button
                              key={side}
                              type="button"
                              onClick={() => setSideChoice(side)}
                              className={`rounded-md px-1.5 py-1.5 text-xs font-medium transition-colors ${
                                sideChoice === side
                                  ? 'bg-[#332720] text-amber-300'
                                  : 'text-[#A89885] hover:text-white'
                              }`}
                            >
                              {side === 'w' ? 'Oq' : side === 'b' ? 'Qora' : 'Tasodif'}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div>
                      <span className="mb-1 block text-xs font-medium text-[#A89885]">
                        Vaqt nazorati (30 daqiqagacha)
                      </span>
                      <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#140F0C] p-1 sm:grid-cols-6">
                        {TIME_OPTIONS.map((sec) => (
                          <button
                            key={sec}
                            type="button"
                            onClick={() => setTimeControl(sec)}
                            className={`rounded-md px-1.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                              timeControl === sec
                                ? 'bg-[#332720] text-amber-300'
                                : 'text-[#A89885] hover:text-white'
                            }`}
                          >
                            {sec === 0 ? 'Cheksiz' : `${sec / 60} daq`}
                          </button>
                        ))}
                      </div>
                    </div>

                    {onlineTransport === 'ws' && (
                      <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[#F5EFE6]/10 bg-[#140F0C] px-3 py-2 text-xs">
                        <span className="text-[#D4C7B6]">Ochiq xona (barchaga ko'rinsin)</span>
                        <input
                          type="checkbox"
                          checked={isPublicRoom}
                          onChange={(e) => setIsPublicRoom(e.target.checked)}
                          className="h-4 w-4 accent-amber-500"
                        />
                      </label>
                    )}

                    <button
                      type="button"
                      onClick={onCreateOnlineRoom}
                      disabled={!wsConnected}
                      className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-600 px-6 py-3 text-sm font-semibold text-[#16100C] transition-all duration-150 hover:bg-amber-500 disabled:opacity-50 whitespace-nowrap"
                    >
                      <Plus className="h-4 w-4" />
                      <span>Online xona yaratish</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        onJoinOnlineRoom(joinCode);
                      }}
                      className="flex gap-2"
                    >
                      <input
                        type="text"
                        maxLength={8}
                        value={joinCode}
                        onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                        placeholder="Xona kodi (masalan: K7M9P2)"
                        className="flex-1 rounded-lg border border-[#F5EFE6]/15 bg-[#140F0C] px-3 py-2 font-mono-tabular text-sm uppercase tracking-wider text-[#F5EFE6] placeholder:normal-case placeholder:tracking-normal placeholder:text-[#786857] focus:border-amber-500 focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={!wsConnected || joinCode.trim().length < 3}
                        className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-[#16100C] transition-colors hover:bg-amber-500 disabled:opacity-45 whitespace-nowrap"
                      >
                        Kirish
                      </button>
                    </form>

                    {onlineTransport === 'ws' ? (
                      <div>
                        <div className="mb-1.5 flex items-center justify-between text-xs text-[#A89885]">
                          <span>Ochiq xonalar</span>
                          <RefreshCw className="h-3 w-3 opacity-60" />
                        </div>
                        <div className="ledger-scroll max-h-36 space-y-1.5 overflow-y-auto pr-0.5">
                          {publicRooms.length === 0 ? (
                            <div className="rounded-lg border border-[#F5EFE6]/8 bg-[#140F0C]/80 px-3 py-4 text-center text-xs text-[#8C7B68]">
                              Hozircha ochiq xona yo'q — o'zingiz yarating yoki kod kiriting
                            </div>
                          ) : (
                            publicRooms.map((r) => (
                              <div
                                key={r.roomId}
                                className="flex items-center justify-between gap-2 rounded-lg border border-[#F5EFE6]/10 bg-[#140F0C] px-3 py-2"
                              >
                                <div className="min-w-0">
                                  <div className="truncate text-xs font-semibold text-[#F5EFE6]">
                                    {r.hostName}
                                  </div>
                                  <div className="text-[11px] text-[#A89885] font-mono-tabular">
                                    {r.gameType === 'chess' ? 'Shaxmat' : 'Shashka'} ·{' '}
                                    {r.timeControl === 0 ? 'Cheksiz' : `${r.timeControl / 60} daq`} ·{' '}
                                    {r.roomId}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => onJoinOnlineRoom(r.roomId)}
                                  className="rounded-md bg-amber-600/90 px-3 py-1.5 text-xs font-semibold text-[#16100C] hover:bg-amber-500 whitespace-nowrap shrink-0"
                                >
                                  Qo'shilish
                                </button>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-lg border border-[#F5EFE6]/8 bg-[#140F0C]/80 px-3 py-3 text-xs text-[#A89885]">
                        Do'stingiz yaratgan 6 xonali kodni kiriting yoki u yuborgan taklif havolasini oching.
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Unboxed Personal Stats Metadata */}
          {(totalChess > 0 || totalCheckers > 0) && (
            <div className="mt-3.5 flex flex-wrap items-center gap-2 text-xs text-[#A89885] font-mono-tabular">
              <span>Shaxmat: {stats.chess.wins} g'alaba · {stats.chess.draws} durang · {stats.chess.losses} mag'lubiyat</span>
              <span aria-hidden="true">/</span>
              <span>Shashka: {stats.checkers.wins} g'alaba · {stats.checkers.losses} mag'lubiyat</span>
            </div>
          )}
        </div>

        {/* Single flat control-hint line */}
        <div className="text-xs text-[#9B8B78] whitespace-nowrap overflow-hidden text-ellipsis">
          Bosish yoki sudrash: yurish · Z: ortga · H: maslahat · R: aylantirish · Esc: pauza
        </div>
      </div>

      {/* Rules Modal */}
      {showRules && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-lg rounded-xl border border-[#F5EFE6]/15 bg-[#1E1713] p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-[#FBF7EE]">
                O'yin qoidalari
              </h2>
              <button
                type="button"
                onClick={() => setShowRules(false)}
                className="rounded-lg p-1.5 text-[#A89885] hover:bg-[#2B211B] hover:text-white"
                aria-label="Yopish"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 text-sm leading-relaxed text-[#D4C7B6]">
              <div>
                <h3 className="mb-1 font-semibold text-amber-300">Shaxmat</h3>
                <p>
                  To'liq klassik qoidalar: rokirovka, yo'l-yo'lakay urish (en passant), piyodani
                  oxirgi qatorda istalgan donaga almashtirish, shoh, mot va pat holatlari
                  hisobga olinadi. Vaqt nazorati 30 daqiqagacha mavjud.
                </p>
              </div>
              <div className="h-px bg-[#F5EFE6]/10" />
              <div>
                <h3 className="mb-1 font-semibold text-amber-300">Shashka (Klassik 64 katak)</h3>
                <p>
                  Oddiy toshlar oldinga diagonal bo'ylab bir katak yuradi, lekin raqib toshini
                  oldinga ham, orqaga ham urib o'ta oladi. Urish imkoniyati bo'lsa, urish
                  majburiydir. Oxirgi qatorga yetgan tosh <strong className="text-white">Damka</strong> bo'ladi va
                  diagonal bo'ylab istalgan masofaga yurib, uzoqdan ura oladi.
                </p>
              </div>
              <div className="h-px bg-[#F5EFE6]/10" />
              <div>
                <h3 className="mb-1 font-semibold text-amber-300">Online o'yin</h3>
                <p>
                  Xona yarating va kodni yoki taklif havolasini do'stingizga yuboring — yoki
                  ochiq xonalar ro'yxatidan istalgan raqibga darhol qo'shiling.
                </p>
              </div>
            </div>

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setShowRules(false)}
                className="rounded-lg bg-amber-600 px-5 py-2 text-sm font-semibold text-[#16100C] hover:bg-amber-500"
              >
                Tushunarli
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
