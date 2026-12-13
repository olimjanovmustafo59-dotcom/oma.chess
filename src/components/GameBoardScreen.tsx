import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Flag,
  Handshake,
  Lightbulb,
  MessageSquare,
  Palette,
  Pause,
  RefreshCw,
  Send,
  Undo2,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  applyChessMove,
  ChessMove,
  ChessPieceType,
  ChessState,
  chooseChessAIMove,
  createInitialChessState,
  findKing,
  getChessMaterialDiff,
  getLegalChessMoves,
} from '../games/chessEngine';
import {
  CheckersState,
  chooseCheckersAIMove,
  createInitialCheckersState,
  getInteractiveCheckersTargets,
  getLegalCheckersMoves,
  stepInteractiveCheckers,
} from '../games/checkersEngine';
import {
  BoardTheme,
  Coord,
  Difficulty,
  GameMode,
  GameResult,
  GameScreenState,
  GameType,
  MoveRecord,
  PlayerColor,
  TimeControlSeconds,
} from '../types/game';
import { OnlineRoomSnapshot, onlineClient } from '../utils/onlineClient';
import { soundEngine } from '../utils/sound';
import { ChessPieceSvg } from './ChessPieceSvg';
import { CheckersPieceSvg } from './CheckersPieceSvg';
import {
  GameOverModal,
  PauseModal,
  PromotionModal,
  WaitingRoomModal,
} from './GameModals';

interface GameBoardScreenProps {
  gameType: GameType;
  gameMode: GameMode;
  difficulty: Difficulty;
  humanColor: PlayerColor;
  timeControl: TimeControlSeconds;
  screenState: GameScreenState;
  setScreenState: (s: GameScreenState) => void;
  onlineSnapshot: OnlineRoomSnapshot | null;
  onRecordResult: (
    gameType: GameType,
    result: GameResult,
    humanColor: PlayerColor,
    mode: GameMode
  ) => void;
  onBackToMenu: () => void;
  onRestartSession: () => void;
}

const THEME_STYLES: Record<
  BoardTheme,
  { name: string; light: string; dark: string; frame: string; coordLight: string; coordDark: string }
> = {
  walnut: {
    name: "Yong'oq",
    light: 'bg-[#E7D5B8]',
    dark: 'bg-[#8D5B3C]',
    frame: 'border-[#3B281C] bg-[#241A13]',
    coordLight: 'text-[#73482D]',
    coordDark: 'text-[#EAD9BD]',
  },
  olive: {
    name: 'Zaytun',
    light: 'bg-[#ECECD0]',
    dark: 'bg-[#6D8C54]',
    frame: 'border-[#2B3924] bg-[#1B2417]',
    coordLight: 'text-[#557040]',
    coordDark: 'text-[#ECECD0]',
  },
  slate: {
    name: 'Marmar',
    light: 'bg-[#DCE2E8]',
    dark: 'bg-[#5A6E80]',
    frame: 'border-[#25303B] bg-[#171E25]',
    coordLight: 'text-[#485A6A]',
    coordDark: 'text-[#DCE2E8]',
  },
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

function formatClock(sec: number): string {
  const clamped = Math.max(0, sec);
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function sameCoord(a: Coord | null | undefined, b: Coord | null | undefined): boolean {
  if (!a || !b) return false;
  return a.row === b.row && a.col === b.col;
}

export const GameBoardScreen: React.FC<GameBoardScreenProps> = ({
  gameType,
  gameMode,
  difficulty,
  humanColor,
  timeControl,
  screenState,
  setScreenState,
  onlineSnapshot,
  onRecordResult,
  onBackToMenu,
  onRestartSession,
}) => {
  const [localChessState, setLocalChessState] = useState<ChessState>(() =>
    createInitialChessState()
  );
  const [localCheckersState, setLocalCheckersState] = useState<CheckersState>(() =>
    createInitialCheckersState()
  );

  // Undo snapshots (local modes)
  const [chessUndoStack, setChessUndoStack] = useState<ChessState[]>([]);
  const [checkersUndoStack, setCheckersUndoStack] = useState<CheckersState[]>([]);

  // Clocks
  const [whiteTime, setWhiteTime] = useState<number>(timeControl);
  const [blackTime, setBlackTime] = useState<number>(timeControl);
  const [timeoutResult, setTimeoutResult] = useState<GameResult | null>(null);
  const [resignResult, setResignResult] = useState<GameResult | null>(null);

  // UI preferences & board interaction
  const [flipped, setFlipped] = useState<boolean>(
    (gameMode === 'ai' || gameMode === 'online') && humanColor === 'b'
  );
  const [theme, setTheme] = useState<BoardTheme>('walnut');
  const [muted, setMuted] = useState<boolean>(() => soundEngine.isMuted());
  const [selected, setSelected] = useState<Coord | null>(null);
  const [dragFrom, setDragFrom] = useState<Coord | null>(null);
  const [hintMove, setHintMove] = useState<{ from: Coord; to: Coord } | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: Coord;
    to: Coord;
    candidates: ChessMove[];
  } | null>(null);

  // Online side panel tab & chat input
  const [sideTab, setSideTab] = useState<'moves' | 'chat'>('moves');
  const [chatInput, setChatInput] = useState('');

  const ledgerRef = useRef<HTMLDivElement | null>(null);
  const chatRef = useRef<HTMLDivElement | null>(null);
  const recordedGameOverRef = useRef<boolean>(false);
  const aiTimerRef = useRef<number | null>(null);
  const aiCheckersQueueRef = useRef<Coord[] | null>(null);
  const wasDraggedRef = useRef<boolean>(false);

  // Resolve active state (authoritative server state in online mode vs local state)
  const chessState: ChessState =
    gameMode === 'online' && onlineSnapshot?.chessState
      ? onlineSnapshot.chessState
      : localChessState;

  const checkersState: CheckersState =
    gameMode === 'online' && onlineSnapshot?.checkersState
      ? onlineSnapshot.checkersState
      : localCheckersState;

  const effectiveGameType: GameType =
    gameMode === 'online' && onlineSnapshot ? onlineSnapshot.gameType : gameType;
  const effectiveTimeControl: TimeControlSeconds =
    gameMode === 'online' && onlineSnapshot ? onlineSnapshot.timeControl : timeControl;

  const waitingForOpponent =
    gameMode === 'online' &&
    (!onlineSnapshot?.white || !onlineSnapshot?.black);

  const activeTurn: PlayerColor =
    effectiveGameType === 'chess' ? chessState.turn : checkersState.turn;

  const engineResult: GameResult | null =
    gameMode === 'online'
      ? onlineSnapshot?.result ?? null
      : effectiveGameType === 'chess'
        ? chessState.result
        : checkersState.result;

  const finalResult =
    gameMode === 'online' ? engineResult : resignResult ?? timeoutResult ?? engineResult;

  const isAiTurn = gameMode === 'ai' && activeTurn !== humanColor && !finalResult;
  const isWaitingTurnOnline =
    gameMode === 'online' && (waitingForOpponent || activeTurn !== humanColor) && !finalResult;
  const inputLocked = isAiTurn || isWaitingTurnOnline;

  // Keep board orientation synced when online rematch swaps colors
  useEffect(() => {
    if (gameMode === 'online') {
      setFlipped(humanColor === 'b');
    }
  }, [gameMode, humanColor]);

  // Sync online clocks & sound cue from server snapshot
  useEffect(() => {
    if (gameMode !== 'online' || !onlineSnapshot) return;
    setWhiteTime(onlineSnapshot.whiteTimeSec);
    setBlackTime(onlineSnapshot.blackTimeSec);
    if (!onlineSnapshot.result) {
      recordedGameOverRef.current = false;
    }

    if (onlineSnapshot.soundCue === 'check') soundEngine.playCheck();
    else if (onlineSnapshot.soundCue === 'promote') soundEngine.playPromote();
    else if (onlineSnapshot.soundCue === 'capture') soundEngine.playCapture();
    else if (onlineSnapshot.soundCue === 'move') soundEngine.playMove();
  }, [gameMode, onlineSnapshot]);

  // Reset helper (local modes)
  const resetMatch = useCallback(() => {
    if (aiTimerRef.current !== null) {
      window.clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    aiCheckersQueueRef.current = null;
    setLocalChessState(createInitialChessState());
    setLocalCheckersState(createInitialCheckersState());
    setChessUndoStack([]);
    setCheckersUndoStack([]);
    setWhiteTime(timeControl);
    setBlackTime(timeControl);
    setTimeoutResult(null);
    setResignResult(null);
    setSelected(null);
    setDragFrom(null);
    setHintMove(null);
    setPendingPromotion(null);
    recordedGameOverRef.current = false;
    setScreenState('PLAYING');
  }, [setScreenState, timeControl]);

  // Clear hint after 2.2s
  useEffect(() => {
    if (!hintMove) return;
    const t = window.setTimeout(() => setHintMove(null), 2200);
    return () => window.clearTimeout(t);
  }, [hintMove]);

  // Animation step counter so slide animation runs smoothly on move change
  const historyList: MoveRecord[] =
    effectiveGameType === 'chess' ? chessState.history : checkersState.history;
  const moveStepIndex =
    effectiveGameType === 'chess'
      ? historyList.length
      : historyList.length + (checkersState.activeChain?.steps.length ?? 0);

  useEffect(() => {
    const id = window.setTimeout(() => {
      wasDraggedRef.current = false;
    }, 30);
    return () => window.clearTimeout(id);
  }, [moveStepIndex]);

  // Auto-scroll move ledger & chat
  useEffect(() => {
    if (ledgerRef.current) {
      ledgerRef.current.scrollTop = ledgerRef.current.scrollHeight;
    }
  }, [historyList.length]);

  useEffect(() => {
    if (chatRef.current && sideTab === 'chat') {
      chatRef.current.scrollTop = chatRef.current.scrollHeight;
    }
  }, [onlineSnapshot?.chat.length, sideTab]);

  // Handle Game Over stats & sound once
  useEffect(() => {
    if (finalResult && !recordedGameOverRef.current) {
      recordedGameOverRef.current = true;
      const isWinForHuman =
        gameMode === 'pvp'
          ? finalResult.winner !== 'draw'
          : finalResult.winner === humanColor;
      soundEngine.playVictory(isWinForHuman);
      onRecordResult(effectiveGameType, finalResult, humanColor, gameMode);
      setScreenState('GAME_OVER');
    } else if (!finalResult && screenState === 'GAME_OVER') {
      setScreenState('PLAYING');
    }
  }, [
    effectiveGameType,
    finalResult,
    gameMode,
    humanColor,
    onRecordResult,
    screenState,
    setScreenState,
  ]);

  // Clock countdown (authoritative in local modes; smooth visual tick between server syncs in online mode)
  useEffect(() => {
    if (
      effectiveTimeControl === 0 ||
      screenState !== 'PLAYING' ||
      finalResult ||
      waitingForOpponent
    ) {
      return;
    }

    const interval = window.setInterval(() => {
      if (activeTurn === 'w') {
        setWhiteTime((prev) => {
          if (gameMode === 'online') return Math.max(0, prev - 1);
          if (prev <= 1) {
            setTimeoutResult({
              winner: 'b',
              reason: "Oqlarning vaqti tugadi — Qoralar g'alaba qozondi",
            });
            return 0;
          }
          return prev - 1;
        });
      } else {
        setBlackTime((prev) => {
          if (gameMode === 'online') return Math.max(0, prev - 1);
          if (prev <= 1) {
            setTimeoutResult({
              winner: 'w',
              reason: "Qoralarning vaqti tugadi — Oqlar g'alaba qozondi",
            });
            return 0;
          }
          return prev - 1;
        });
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [activeTurn, effectiveTimeControl, finalResult, gameMode, screenState, waitingForOpponent]);

  // Legal moves memoization
  const legalChessMoves = useMemo(() => {
    if (effectiveGameType !== 'chess' || finalResult) return [];
    return getLegalChessMoves(chessState, chessState.turn);
  }, [chessState, effectiveGameType, finalResult]);

  const legalCheckersMoves = useMemo(() => {
    if (effectiveGameType !== 'checkers' || finalResult) return [];
    return getLegalCheckersMoves(checkersState, checkersState.turn);
  }, [checkersState, effectiveGameType, finalResult]);

  const checkersMustCapture = useMemo(() => {
    if (effectiveGameType !== 'checkers') return false;
    return legalCheckersMoves.some((m) => m.captures.length > 0);
  }, [effectiveGameType, legalCheckersMoves]);

  // Valid destinations for currently selected square
  const validTargets: Coord[] = useMemo(() => {
    if (!selected || finalResult || inputLocked) return [];
    if (effectiveGameType === 'chess') {
      const seen = new Set<string>();
      const out: Coord[] = [];
      for (const m of legalChessMoves) {
        if (sameCoord(m.from, selected)) {
          const key = `${m.to.row},${m.to.col}`;
          if (!seen.has(key)) {
            seen.add(key);
            out.push(m.to);
          }
        }
      }
      return out;
    } else {
      return getInteractiveCheckersTargets(checkersState, selected);
    }
  }, [checkersState, effectiveGameType, finalResult, inputLocked, legalChessMoves, selected]);

  // Commit a Chess move (local vs online)
  const commitChessMove = useCallback(
    (move: ChessMove) => {
      setSelected(null);
      setDragFrom(null);
      setHintMove(null);

      if (gameMode === 'online') {
        onlineClient.sendMove(move.from, move.to, move.promotion);
        return;
      }

      setChessUndoStack((prev) => [...prev, localChessState]);
      const next = applyChessMove(localChessState, move);
      setLocalChessState(next);

      if (next.inCheck) {
        soundEngine.playCheck();
      } else if (move.promotion) {
        soundEngine.playPromote();
      } else if (move.captured) {
        soundEngine.playCapture();
      } else {
        soundEngine.playMove();
      }
    },
    [gameMode, localChessState]
  );

  // Commit interactive Checkers step (local vs online)
  const commitCheckersStep = useCallback(
    (from: Coord, to: Coord, recordUndoIfStart: boolean) => {
      setDragFrom(null);
      setHintMove(null);

      if (gameMode === 'online') {
        onlineClient.sendMove(from, to);
        setSelected(null);
        return;
      }

      if (recordUndoIfStart && !localCheckersState.activeChain) {
        setCheckersUndoStack((prev) => [...prev, localCheckersState]);
      }

      const { nextState, wasCapture, becameKing, turnCompleted } = stepInteractiveCheckers(
        localCheckersState,
        from,
        to
      );
      setLocalCheckersState(nextState);

      if (becameKing) {
        soundEngine.playPromote();
      } else if (wasCapture) {
        soundEngine.playCapture();
      } else {
        soundEngine.playMove();
      }

      if (turnCompleted) {
        setSelected(null);
      } else {
        setSelected(to);
      }
    },
    [gameMode, localCheckersState]
  );

  // Auto-reselect active checkers chain piece on online multi-jump
  useEffect(() => {
    if (
      gameMode === 'online' &&
      effectiveGameType === 'checkers' &&
      checkersState.activeChain &&
      checkersState.turn === humanColor
    ) {
      setSelected(checkersState.activeChain.current);
    }
  }, [checkersState.activeChain, checkersState.turn, effectiveGameType, gameMode, humanColor]);

  // AI Turn Execution
  useEffect(() => {
    if (!isAiTurn || screenState !== 'PLAYING' || pendingPromotion) return;

    if (effectiveGameType === 'chess') {
      aiTimerRef.current = window.setTimeout(() => {
        const move = chooseChessAIMove(localChessState, difficulty);
        if (move) {
          commitChessMove(move);
        }
      }, 360);

      return () => {
        if (aiTimerRef.current !== null) {
          window.clearTimeout(aiTimerRef.current);
          aiTimerRef.current = null;
        }
      };
    } else {
      if (
        localCheckersState.activeChain &&
        aiCheckersQueueRef.current &&
        aiCheckersQueueRef.current.length > 0
      ) {
        aiTimerRef.current = window.setTimeout(() => {
          const nextTo = aiCheckersQueueRef.current![0];
          aiCheckersQueueRef.current = aiCheckersQueueRef.current!.slice(1);
          commitCheckersStep(localCheckersState.activeChain!.current, nextTo, false);
        }, 240);
      } else {
        aiTimerRef.current = window.setTimeout(() => {
          const bestMove = chooseCheckersAIMove(localCheckersState, difficulty);
          if (bestMove) {
            const firstFrom = bestMove.path[0];
            const firstTo = bestMove.path[1];
            aiCheckersQueueRef.current = bestMove.path.slice(2);
            commitCheckersStep(firstFrom, firstTo, true);
          }
        }, 360);
      }

      return () => {
        if (aiTimerRef.current !== null) {
          window.clearTimeout(aiTimerRef.current);
          aiTimerRef.current = null;
        }
      };
    }
  }, [
    commitCheckersStep,
    commitChessMove,
    difficulty,
    effectiveGameType,
    isAiTurn,
    localCheckersState,
    localChessState,
    pendingPromotion,
    screenState,
  ]);

  // Attempt move from `from` -> `to`
  const tryExecuteMove = useCallback(
    (from: Coord, to: Coord) => {
      if (inputLocked || finalResult || screenState !== 'PLAYING') return;

      if (effectiveGameType === 'chess') {
        const candidates = legalChessMoves.filter(
          (m) => sameCoord(m.from, from) && sameCoord(m.to, to)
        );
        if (candidates.length === 0) return;

        if (candidates.length > 1 && candidates.some((m) => m.promotion)) {
          setPendingPromotion({ from, to, candidates });
          return;
        }
        commitChessMove(candidates[0]);
      } else {
        const targets = getInteractiveCheckersTargets(checkersState, from);
        if (targets.some((t) => sameCoord(t, to))) {
          commitCheckersStep(from, to, true);
        }
      }
    },
    [
      checkersState,
      commitCheckersStep,
      commitChessMove,
      effectiveGameType,
      finalResult,
      inputLocked,
      legalChessMoves,
      screenState,
    ]
  );

  // Square Click Handler
  const handleSquareClick = (row: number, col: number) => {
    if (inputLocked || finalResult || screenState !== 'PLAYING') return;
    const clicked: Coord = { row, col };

    if (effectiveGameType === 'checkers' && checkersState.activeChain) {
      if (validTargets.some((t) => sameCoord(t, clicked))) {
        wasDraggedRef.current = false;
        tryExecuteMove(checkersState.activeChain.current, clicked);
      }
      return;
    }

    if (selected && validTargets.some((t) => sameCoord(t, clicked))) {
      wasDraggedRef.current = false;
      tryExecuteMove(selected, clicked);
      return;
    }

    const piece =
      effectiveGameType === 'chess'
        ? chessState.board[row][col]
        : checkersState.board[row][col];

    if (piece && piece.color === activeTurn) {
      if (sameCoord(selected, clicked)) {
        setSelected(null);
      } else {
        setSelected(clicked);
      }
    } else {
      setSelected(null);
    }
  };

  // Drag-and-drop handlers
  const handleDragStart = (row: number, col: number) => {
    if (inputLocked || finalResult || screenState !== 'PLAYING') return;
    if (effectiveGameType === 'checkers' && checkersState.activeChain) {
      if (!sameCoord({ row, col }, checkersState.activeChain.current)) return;
    }
    const piece =
      effectiveGameType === 'chess'
        ? chessState.board[row][col]
        : checkersState.board[row][col];
    if (!piece || piece.color !== activeTurn) return;

    const coord = { row, col };
    setDragFrom(coord);
    setSelected(coord);
  };

  const handleDrop = (row: number, col: number) => {
    if (!dragFrom) return;
    wasDraggedRef.current = true;
    tryExecuteMove(dragFrom, { row, col });
    setDragFrom(null);
  };

  // Undo Handler (local modes only)
  const handleUndo = useCallback(() => {
    if (gameMode === 'online' || isAiTurn || finalResult || screenState !== 'PLAYING') return;

    if (effectiveGameType === 'chess') {
      if (chessUndoStack.length === 0) return;
      const stepsBack = gameMode === 'ai' && chessUndoStack.length >= 2 ? 2 : 1;
      const targetIdx = chessUndoStack.length - stepsBack;
      const restored = chessUndoStack[targetIdx];
      setLocalChessState(restored);
      setChessUndoStack(chessUndoStack.slice(0, targetIdx));
      setSelected(null);
      setHintMove(null);
      soundEngine.playMove();
    } else {
      if (localCheckersState.activeChain && checkersUndoStack.length > 0) {
        const restored = checkersUndoStack[checkersUndoStack.length - 1];
        setLocalCheckersState(restored);
        setCheckersUndoStack(checkersUndoStack.slice(0, -1));
        setSelected(null);
        setHintMove(null);
        soundEngine.playMove();
        return;
      }
      if (checkersUndoStack.length === 0) return;
      const stepsBack = gameMode === 'ai' && checkersUndoStack.length >= 2 ? 2 : 1;
      const targetIdx = checkersUndoStack.length - stepsBack;
      const restored = checkersUndoStack[targetIdx];
      setLocalCheckersState(restored);
      setCheckersUndoStack(checkersUndoStack.slice(0, targetIdx));
      setSelected(null);
      setHintMove(null);
      soundEngine.playMove();
    }
  }, [
    checkersUndoStack,
    chessUndoStack,
    effectiveGameType,
    finalResult,
    gameMode,
    isAiTurn,
    localCheckersState.activeChain,
    screenState,
  ]);

  // Hint Handler (local modes only)
  const handleHint = useCallback(() => {
    if (gameMode === 'online' || isAiTurn || finalResult || screenState !== 'PLAYING') return;
    if (effectiveGameType === 'chess') {
      const m = chooseChessAIMove(localChessState, 'hard');
      if (m) setHintMove({ from: m.from, to: m.to });
    } else {
      const m = chooseCheckersAIMove(localCheckersState, 'hard');
      if (m) setHintMove({ from: m.path[0], to: m.path[1] });
    }
  }, [
    effectiveGameType,
    finalResult,
    gameMode,
    isAiTurn,
    localCheckersState,
    localChessState,
    screenState,
  ]);

  const toggleMute = useCallback(() => {
    const next = !muted;
    soundEngine.setMuted(next);
    setMuted(next);
  }, [muted]);

  const cycleTheme = useCallback(() => {
    const order: BoardTheme[] = ['walnut', 'olive', 'slate'];
    const idx = order.indexOf(theme);
    setTheme(order[(idx + 1) % order.length]);
  }, [theme]);

  const handleResign = useCallback(() => {
    if (finalResult || waitingForOpponent) return;
    if (gameMode === 'online') {
      onlineClient.resign();
      return;
    }
    const loser = gameMode === 'ai' ? humanColor : activeTurn;
    const winner: PlayerColor = loser === 'w' ? 'b' : 'w';
    setResignResult({
      winner,
      reason:
        loser === 'w'
          ? "Oqlar taslim bo'ldi — Qoralar g'alaba qozondi"
          : "Qoralar taslim bo'ldi — Oqlar g'alaba qozondi",
    });
  }, [activeTurn, finalResult, gameMode, humanColor, waitingForOpponent]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (pendingPromotion) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === 'Escape') {
        e.preventDefault();
        if (screenState === 'PLAYING' && !waitingForOpponent) setScreenState('PAUSED');
        else if (screenState === 'PAUSED') setScreenState('PLAYING');
        return;
      }

      if (screenState !== 'PLAYING') return;

      const lower = e.key.toLowerCase();
      if (lower === 'z' && gameMode !== 'online') {
        e.preventDefault();
        handleUndo();
      } else if (lower === 'r') {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (lower === 'h' && gameMode !== 'online') {
        e.preventDefault();
        handleHint();
      } else if (lower === 'm') {
        e.preventDefault();
        toggleMute();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    gameMode,
    handleHint,
    handleUndo,
    pendingPromotion,
    screenState,
    setScreenState,
    toggleMute,
    waitingForOpponent,
  ]);

  // Check King position in Chess
  const checkedKingPos: Coord | null = useMemo(() => {
    if (effectiveGameType !== 'chess' || !chessState.inCheck) return null;
    return findKing(chessState.board, chessState.turn);
  }, [chessState.board, chessState.inCheck, chessState.turn, effectiveGameType]);

  // Mandatory capture highlight in Checkers
  const checkersMandatoryOriginKeys = useMemo(() => {
    if (effectiveGameType !== 'checkers' || !checkersMustCapture || inputLocked) {
      return new Set<string>();
    }
    if (checkersState.activeChain) {
      return new Set<string>([
        `${checkersState.activeChain.current.row},${checkersState.activeChain.current.col}`,
      ]);
    }
    const s = new Set<string>();
    for (const m of legalCheckersMoves) {
      if (m.captures.length > 0) {
        s.add(`${m.path[0].row},${m.path[0].col}`);
      }
    }
    return s;
  }, [
    checkersMustCapture,
    checkersState.activeChain,
    effectiveGameType,
    inputLocked,
    legalCheckersMoves,
  ]);

  const topColor: PlayerColor = flipped ? 'w' : 'b';
  const bottomColor: PlayerColor = flipped ? 'b' : 'w';

  const getPlayerLabel = (color: PlayerColor) => {
    const colorName = color === 'w' ? 'Oq' : 'Qora';
    if (gameMode === 'online' && onlineSnapshot) {
      const seat = color === 'w' ? onlineSnapshot.white : onlineSnapshot.black;
      if (!seat) return `Raqib kutilmoqda · ${colorName}`;
      const meTag = color === humanColor ? ' (Siz)' : '';
      return `${seat.name}${meTag} · ${colorName}`;
    }
    if (gameMode === 'pvp') {
      return color === 'w' ? `1-o'yinchi · ${colorName}` : `2-o'yinchi · ${colorName}`;
    }
    if (color === humanColor) {
      return `Siz · ${colorName}`;
    }
    const diffName =
      difficulty === 'easy' ? 'Oson' : difficulty === 'medium' ? "O'rta" : 'Qiyin';
    return `Bot (${diffName}) · ${colorName}`;
  };

  const materialInfo = useMemo(() => {
    if (effectiveGameType === 'chess') {
      return getChessMaterialDiff(chessState);
    }
    return { whiteAdv: checkersState.capturedByWhite - checkersState.capturedByBlack };
  }, [checkersState.capturedByBlack, checkersState.capturedByWhite, chessState, effectiveGameType]);

  const themeCfg = THEME_STYLES[theme];

  const movePairs = useMemo(() => {
    const pairs: { num: number; white?: MoveRecord; black?: MoveRecord }[] = [];
    for (const rec of historyList) {
      const last = pairs[pairs.length - 1];
      if (rec.color === 'w') {
        pairs.push({ num: rec.moveNumber, white: rec });
      } else if (last && !last.black) {
        last.black = rec;
      } else {
        pairs.push({ num: rec.moveNumber, black: rec });
      }
    }
    return pairs;
  }, [historyList]);

  const canUndo =
    gameMode !== 'online' &&
    !isAiTurn &&
    !finalResult &&
    (effectiveGameType === 'chess'
      ? chessUndoStack.length >= (gameMode === 'ai' ? 2 : 1) ||
        (gameMode === 'pvp' && chessUndoStack.length >= 1)
      : checkersUndoStack.length >= 1 &&
        (gameMode === 'pvp' ||
          Boolean(localCheckersState.activeChain) ||
          checkersUndoStack.length >= 2));

  const renderPlayerBar = (color: PlayerColor) => {
    const isTurn = activeTurn === color && !finalResult && !waitingForOpponent;
    const isBot = gameMode === 'ai' && color !== humanColor;
    const onlineSeat =
      gameMode === 'online' && onlineSnapshot
        ? color === 'w'
          ? onlineSnapshot.white
          : onlineSnapshot.black
        : null;
    const isDisconnected = gameMode === 'online' && onlineSeat && !onlineSeat.connected;

    const clockSec = color === 'w' ? whiteTime : blackTime;
    const adv = color === 'w' ? materialInfo.whiteAdv : -materialInfo.whiteAdv;

    const capturedChessList: ChessPieceType[] =
      effectiveGameType === 'chess'
        ? color === 'w'
          ? chessState.capturedByWhite
          : chessState.capturedByBlack
        : [];

    const checkersCapturedCount =
      effectiveGameType === 'checkers'
        ? color === 'w'
          ? checkersState.capturedByWhite
          : checkersState.capturedByBlack
        : 0;

    return (
      <div
        className={`flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2 transition-colors duration-150 ${
          isTurn
            ? 'border-amber-500/45 bg-[#251C16]'
            : 'border-[#F5EFE6]/8 bg-[#1B1410]'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border ${
              color === 'w'
                ? 'border-[#3D3128] bg-[#F5EFE6] text-[#1D1612]'
                : 'border-[#4E4139] bg-[#221B17] text-[#F5EFE6]'
            }`}
          >
            {isBot ? <Bot className="h-4 w-4" /> : <User className="h-4 w-4" />}
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate text-sm font-semibold text-[#F5EFE6]">
                {getPlayerLabel(color)}
              </span>
              {isDisconnected && (
                <span className="text-xs font-medium text-red-400 whitespace-nowrap">
                  · Aloqa uzildi
                </span>
              )}
              {!isDisconnected && isTurn && (
                <span className="text-xs font-medium text-amber-400 whitespace-nowrap">
                  · {isBot ? "O'ylamoqda..." : 'Navbat'}
                </span>
              )}
            </div>

            <div className="flex h-4 items-center gap-0.5 text-xs text-[#A89885]">
              {effectiveGameType === 'chess' ? (
                <>
                  {capturedChessList.slice(-10).map((t, idx) => (
                    <div key={`${t}-${idx}`} className="h-3.5 w-3.5">
                      <ChessPieceSvg type={t} color={color === 'w' ? 'b' : 'w'} />
                    </div>
                  ))}
                  {adv > 0 && (
                    <span className="ml-1 font-mono-tabular text-[11px] font-semibold text-amber-300">
                      +{adv}
                    </span>
                  )}
                </>
              ) : (
                checkersCapturedCount > 0 && (
                  <span className="font-mono-tabular text-[11px] text-[#C7B9A6]">
                    Olingan toshlar: {checkersCapturedCount}
                    {adv > 0 ? ` (+${adv})` : ''}
                  </span>
                )
              )}
            </div>
          </div>
        </div>

        {effectiveTimeControl > 0 && (
          <div
            className={`rounded-md border px-2.5 py-1 font-mono-tabular text-sm font-semibold ${
              isTurn
                ? clockSec <= 20
                  ? 'border-red-500/50 bg-red-950/50 text-red-300'
                  : 'border-amber-500/40 bg-[#140F0C] text-amber-300'
                : 'border-[#F5EFE6]/10 bg-[#140F0C] text-[#A89885]'
            }`}
          >
            {formatClock(clockSec)}
          </div>
        )}
      </div>
    );
  };

  const rows = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const cols = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];

  const lastMove =
    effectiveGameType === 'chess' ? chessState.lastMove : checkersState.lastMove;
  const totalCaptures =
    effectiveGameType === 'chess'
      ? chessState.capturedByWhite.length + chessState.capturedByBlack.length
      : checkersState.capturedByWhite + checkersState.capturedByBlack;

  const incomingDrawOffer =
    gameMode === 'online' &&
    onlineSnapshot?.drawOfferFrom &&
    onlineSnapshot.drawOfferFrom !== humanColor &&
    !finalResult;

  const myDrawOfferPending =
    gameMode === 'online' && onlineSnapshot?.drawOfferFrom === humanColor && !finalResult;

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed) return;
    onlineClient.sendChat(trimmed);
    setChatInput('');
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.22 }}
      className="flex h-dvh w-screen flex-col overflow-hidden bg-[#16110E] text-[#F5EFE6]"
    >
      {/* Compact Game Header Bar */}
      <header className="flex shrink-0 items-center justify-between gap-4 border-b border-[#F5EFE6]/8 bg-[#1A1410] px-4 py-2.5 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <span className="font-display text-base font-bold tracking-tight text-[#FBF7EE] whitespace-nowrap">
            {effectiveGameType === 'chess' ? 'Shaxmat' : 'Shashka'}
          </span>
          <span className="hidden text-xs text-[#9E8E7B] sm:inline whitespace-nowrap">
            ·{' '}
            {gameMode === 'online' && onlineSnapshot
              ? `Online · ${onlineSnapshot.roomId}`
              : gameMode === 'ai'
                ? 'Botga qarshi'
                : "2 O'yinchi"}
          </span>
          {effectiveGameType === 'chess' && chessState.inCheck && !finalResult && (
            <span className="text-xs font-semibold text-red-400 whitespace-nowrap">
              · Shoh!
            </span>
          )}
          {effectiveGameType === 'checkers' &&
            checkersMustCapture &&
            !inputLocked &&
            !finalResult && (
              <span className="text-xs font-semibold text-amber-400 whitespace-nowrap">
                · Urish majburiy
              </span>
            )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={cycleTheme}
            title={`Taxta rangi: ${themeCfg.name}`}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#F5EFE6]/10 bg-[#231B16] px-2.5 py-1.5 text-xs font-medium text-[#D4C7B6] transition-colors hover:border-[#F5EFE6]/25 hover:text-white whitespace-nowrap"
          >
            <Palette className="h-3.5 w-3.5 text-amber-400" />
            <span className="hidden sm:inline">{themeCfg.name}</span>
          </button>

          <button
            type="button"
            onClick={toggleMute}
            title={muted ? 'Ovozni yoqish (M)' : "Ovozni o'chirish (M)"}
            aria-label={muted ? 'Ovozni yoqish' : "Ovozni o'chirish"}
            className="inline-flex items-center justify-center rounded-md border border-[#F5EFE6]/10 bg-[#231B16] p-1.5 text-[#D4C7B6] transition-colors hover:border-[#F5EFE6]/25 hover:text-white"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => setScreenState('PAUSED')}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#F5EFE6]/10 bg-[#231B16] px-2.5 py-1.5 text-xs font-medium text-[#D4C7B6] transition-colors hover:border-[#F5EFE6]/25 hover:text-white whitespace-nowrap"
          >
            <Pause className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Menyu</span>
          </button>
        </div>
      </header>

      {/* Main Playfield + Side Ledger */}
      <main className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-3 py-2.5 lg:flex-row lg:items-stretch lg:justify-center lg:gap-8 lg:px-8 lg:py-5">
        {/* Board Column */}
        <div className="flex flex-col items-center justify-center gap-2">
          <div className="w-[min(calc(100dvh-210px),calc(100vw-24px),640px)] lg:w-[min(calc(100dvh-195px),calc(100vw-400px),680px)]">
            {renderPlayerBar(topColor)}
          </div>

          {/* 8x8 Interactive Board */}
          <div
            className={`relative aspect-square w-[min(calc(100dvh-210px),calc(100vw-24px),640px)] lg:w-[min(calc(100dvh-195px),calc(100vw-400px),680px)] rounded-xl border-[6px] p-0.5 shadow-[0_24px_60px_rgba(0,0,0,0.65)] ${themeCfg.frame}`}
          >
            <div className="grid h-full w-full grid-cols-8 grid-rows-8 overflow-hidden rounded-[6px]">
              {rows.map((r, rIdx) =>
                cols.map((c, cIdx) => {
                  const isDark = (r + c) % 2 === 1;
                  const coord: Coord = { row: r, col: c };
                  const isSelected = sameCoord(selected, coord);
                  const isLastFrom = sameCoord(lastMove?.from, coord);
                  const isLastTo = sameCoord(lastMove?.to, coord);
                  const isHintFrom = sameCoord(hintMove?.from, coord);
                  const isHintTo = sameCoord(hintMove?.to, coord);
                  const isTarget = validTargets.some((t) => sameCoord(t, coord));
                  const isCheckedKing = sameCoord(checkedKingPos, coord);
                  const isMandatoryOrigin = checkersMandatoryOriginKeys.has(`${r},${c}`);

                  const chessPiece =
                    effectiveGameType === 'chess' ? chessState.board[r][c] : null;
                  const checkersPiece =
                    effectiveGameType === 'checkers' ? checkersState.board[r][c] : null;
                  const hasPiece = Boolean(chessPiece || checkersPiece);

                  const isDimmedCapturedInChain =
                    effectiveGameType === 'checkers' &&
                    Boolean(
                      checkersState.activeChain?.capturedSoFar.some((cap) =>
                        sameCoord(cap, coord)
                      )
                    );

                  const canInteractPiece = Boolean(
                    !inputLocked &&
                      !finalResult &&
                      screenState === 'PLAYING' &&
                      ((chessPiece && chessPiece.color === activeTurn) ||
                        (checkersPiece &&
                          checkersPiece.color === activeTurn &&
                          (!checkersState.activeChain ||
                            sameCoord(checkersState.activeChain.current, coord))))
                  );

                  const showRankLabel = cIdx === 0;
                  const showFileLabel = rIdx === 7;

                  // Smooth piece slide offset from previous square to destination
                  const shouldSlide =
                    isLastTo && Boolean(lastMove) && !wasDraggedRef.current;
                  const dx =
                    shouldSlide && lastMove
                      ? (flipped ? -1 : 1) * (lastMove.from.col - lastMove.to.col)
                      : 0;
                  const dy =
                    shouldSlide && lastMove
                      ? (flipped ? -1 : 1) * (lastMove.from.row - lastMove.to.row)
                      : 0;

                  return (
                    <button
                      key={`${r}-${c}`}
                      type="button"
                      onClick={() => handleSquareClick(r, c)}
                      onDragOver={(e) => {
                        if (dragFrom) e.preventDefault();
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        handleDrop(r, c);
                      }}
                      aria-label={`${FILES[c]}${8 - r}`}
                      className={`relative flex items-center justify-center focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-amber-400 ${
                        isDark ? themeCfg.dark : themeCfg.light
                      }`}
                    >
                      {(isLastFrom || isLastTo) && (
                        <div className="pointer-events-none absolute inset-0 bg-amber-400/25" />
                      )}

                      {isSelected && (
                        <div className="pointer-events-none absolute inset-0 bg-amber-500/35 ring-2 ring-inset ring-amber-300" />
                      )}

                      {isMandatoryOrigin && !isSelected && (
                        <div className="pointer-events-none absolute inset-1 rounded-full ring-2 ring-amber-400/75" />
                      )}

                      {(isHintFrom || isHintTo) && (
                        <div className="pointer-events-none absolute inset-0 bg-emerald-400/30 ring-2 ring-inset ring-emerald-300" />
                      )}

                      {isCheckedKing && (
                        <div className="animate-check-ring pointer-events-none absolute inset-0 bg-red-600/45 ring-2 ring-inset ring-red-400" />
                      )}

                      {showRankLabel && (
                        <span
                          className={`pointer-events-none absolute left-1 top-0.5 font-mono-tabular text-[10px] font-semibold leading-none ${
                            isDark ? themeCfg.coordDark : themeCfg.coordLight
                          } opacity-80`}
                        >
                          {8 - r}
                        </span>
                      )}

                      {showFileLabel && (
                        <span
                          className={`pointer-events-none absolute bottom-0.5 right-1 font-mono-tabular text-[10px] font-semibold leading-none ${
                            isDark ? themeCfg.coordDark : themeCfg.coordLight
                          } opacity-80`}
                        >
                          {FILES[c]}
                        </span>
                      )}

                      {chessPiece && (
                        <motion.div
                          key={isLastTo ? `chess-${moveStepIndex}-${r}-${c}` : `chess-${r}-${c}`}
                          initial={
                            shouldSlide
                              ? { x: `${dx * 100}%`, y: `${dy * 100}%`, scale: 1.07 }
                              : false
                          }
                          animate={{ x: '0%', y: '0%', scale: 1 }}
                          transition={{ duration: 0.19, ease: [0.22, 1, 0.36, 1] }}
                          draggable={canInteractPiece}
                          onDragStart={() => handleDragStart(r, c)}
                          className={`relative z-10 h-[84%] w-[84%] transition-transform duration-150 ${
                            canInteractPiece
                              ? 'cursor-grab active:cursor-grabbing hover:scale-[1.04]'
                              : 'cursor-default'
                          }`}
                        >
                          <ChessPieceSvg type={chessPiece.type} color={chessPiece.color} />
                        </motion.div>
                      )}

                      {checkersPiece && (
                        <motion.div
                          key={
                            isLastTo ? `checkers-${moveStepIndex}-${r}-${c}` : `checkers-${r}-${c}`
                          }
                          initial={
                            shouldSlide
                              ? { x: `${dx * 100}%`, y: `${dy * 100}%`, scale: 1.07 }
                              : false
                          }
                          animate={{ x: '0%', y: '0%', scale: 1 }}
                          transition={{ duration: 0.19, ease: [0.22, 1, 0.36, 1] }}
                          draggable={canInteractPiece}
                          onDragStart={() => handleDragStart(r, c)}
                          className={`relative z-10 h-[82%] w-[82%] transition-transform duration-150 ${
                            canInteractPiece
                              ? 'cursor-grab active:cursor-grabbing hover:scale-[1.04]'
                              : 'cursor-default'
                          }`}
                        >
                          <CheckersPieceSvg
                            color={checkersPiece.color}
                            isKing={checkersPiece.isKing}
                            dimmed={isDimmedCapturedInChain}
                          />
                        </motion.div>
                      )}

                      {isTarget && !hasPiece && (
                        <span className="pointer-events-none relative z-20 h-[26%] w-[26%] rounded-full bg-[#16110E]/45 ring-2 ring-amber-300/75" />
                      )}
                      {isTarget && hasPiece && (
                        <span className="pointer-events-none absolute inset-[6%] z-20 rounded-full border-[3.5px] border-amber-400/90" />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className="w-[min(calc(100dvh-210px),calc(100vw-24px),640px)] lg:w-[min(calc(100dvh-195px),calc(100vw-400px),680px)]">
            {renderPlayerBar(bottomColor)}
          </div>
        </div>

        {/* Right Side Control, Move Ledger & Online Chat Panel */}
        <aside className="flex w-full max-w-[640px] shrink-0 flex-col justify-between rounded-xl border border-[#F5EFE6]/10 bg-[#1C1511] p-3 lg:w-76 lg:p-4">
          {/* Incoming Online Draw Offer Banner */}
          {incomingDrawOffer && (
            <div className="mb-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5">
              <p className="mb-2 text-xs font-medium text-amber-200">
                Raqib durang taklif qilmoqda
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onlineClient.respondDraw(true)}
                  className="rounded-md bg-amber-600 px-2 py-1 text-xs font-semibold text-[#16100C] hover:bg-amber-500"
                >
                  Qabul qilish
                </button>
                <button
                  type="button"
                  onClick={() => onlineClient.respondDraw(false)}
                  className="rounded-md border border-[#F5EFE6]/15 bg-[#251D18] px-2 py-1 text-xs font-medium text-[#E5DACB] hover:text-white"
                >
                  Rad etish
                </button>
              </div>
            </div>
          )}

          {/* Desktop Ledger / Online Chat */}
          <div className="hidden min-h-0 flex-1 flex-col lg:flex">
            {gameMode === 'online' ? (
              <div className="mb-2.5 grid grid-cols-2 gap-1 rounded-lg bg-[#140F0C] p-1">
                <button
                  type="button"
                  onClick={() => setSideTab('moves')}
                  className={`rounded-md px-2 py-1 text-xs font-semibold transition-colors ${
                    sideTab === 'moves' ? 'bg-[#332720] text-amber-300' : 'text-[#A89885] hover:text-white'
                  }`}
                >
                  Yurishlar ({historyList.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSideTab('chat')}
                  className={`flex items-center justify-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition-colors ${
                    sideTab === 'chat' ? 'bg-[#332720] text-amber-300' : 'text-[#A89885] hover:text-white'
                  }`}
                >
                  <MessageSquare className="h-3 w-3" />
                  <span>Suhbat ({onlineSnapshot?.chat.length ?? 0})</span>
                </button>
              </div>
            ) : (
              <div className="mb-2.5 flex items-center justify-between border-b border-[#F5EFE6]/10 pb-2">
                <h2 className="text-xs font-semibold text-[#C7B9A6]">Yurishlar tarixi</h2>
                <span className="font-mono-tabular text-xs text-[#8C7B68]">
                  {historyList.length} yurish
                </span>
              </div>
            )}

            {sideTab === 'moves' || gameMode !== 'online' ? (
              <div
                ref={ledgerRef}
                className="ledger-scroll flex-1 overflow-y-auto pr-1 text-xs font-mono-tabular"
              >
                {movePairs.length === 0 ? (
                  <p className="py-6 text-center font-sans text-xs text-[#8C7B68]">
                    O'yinni boshlash uchun birinchi yurishni qiling
                  </p>
                ) : (
                  <div className="space-y-1">
                    {movePairs.map((pair) => (
                      <div
                        key={pair.num}
                        className="grid grid-cols-[2.2rem_1fr_1fr] items-center rounded px-2 py-1 odd:bg-[#221A15]/60"
                      >
                        <span className="text-[#8C7B68]">{pair.num}.</span>
                        <span className="font-medium text-[#F5EFE6]">
                          {pair.white?.notation ?? '—'}
                        </span>
                        <span className="font-medium text-[#C7B9A6]">
                          {pair.black?.notation ?? ''}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex min-h-0 flex-1 flex-col">
                <div
                  ref={chatRef}
                  className="ledger-scroll flex-1 space-y-2 overflow-y-auto pr-1 text-xs"
                >
                  {(onlineSnapshot?.chat ?? []).length === 0 ? (
                    <p className="py-6 text-center text-[#8C7B68]">
                      Raqibga salom yozing
                    </p>
                  ) : (
                    onlineSnapshot?.chat.map((msg) => (
                      <div key={msg.id} className="rounded-lg bg-[#241B16] px-2.5 py-1.5">
                        <span className="font-semibold text-amber-300">{msg.senderName}: </span>
                        <span className="text-[#EDE4D8] break-words">{msg.text}</span>
                      </div>
                    ))
                  )}
                </div>

                <form onSubmit={handleSendChat} className="mt-2 flex gap-1.5">
                  <input
                    type="text"
                    maxLength={140}
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Xabar yozing..."
                    className="min-w-0 flex-1 rounded-lg border border-[#F5EFE6]/12 bg-[#140F0C] px-2.5 py-1.5 text-xs text-[#F5EFE6] placeholder:text-[#786857] focus:border-amber-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    aria-label="Yuborish"
                    className="rounded-lg bg-amber-600 px-2.5 py-1.5 text-[#16100C] hover:bg-amber-500"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </form>
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="lg:mt-4 lg:border-t lg:border-[#F5EFE6]/10 lg:pt-3">
            {gameMode !== 'online' ? (
              <div className="grid grid-cols-4 gap-2 lg:grid-cols-2">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={!canUndo}
                  title="Ortga qaytarish (Z)"
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-[#F5EFE6]/12 bg-[#251D18] px-2.5 py-2 text-xs font-medium text-[#E5DACB] transition-colors hover:border-[#F5EFE6]/25 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
                >
                  <Undo2 className="h-3.5 w-3.5 shrink-0" />
                  <span>Ortga</span>
                </button>

                <button
                  type="button"
                  onClick={handleHint}
                  disabled={isAiTurn || Boolean(finalResult)}
                  title="Maslahat olish (H)"
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-[#F5EFE6]/12 bg-[#251D18] px-2.5 py-2 text-xs font-medium text-[#E5DACB] transition-colors hover:border-amber-500/40 hover:text-amber-200 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
                >
                  <Lightbulb className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                  <span>Maslahat</span>
                </button>

                <button
                  type="button"
                  onClick={() => setFlipped((f) => !f)}
                  title="Taxtani aylantirish (R)"
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-[#F5EFE6]/12 bg-[#251D18] px-2.5 py-2 text-xs font-medium text-[#E5DACB] transition-colors hover:border-[#F5EFE6]/25 hover:text-white whitespace-nowrap"
                >
                  <RefreshCw className="h-3.5 w-3.5 shrink-0" />
                  <span>Aylantirish</span>
                </button>

                <button
                  type="button"
                  onClick={handleResign}
                  disabled={Boolean(finalResult)}
                  title="Taslim bo'lish"
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-[#F5EFE6]/12 bg-[#251D18] px-2.5 py-2 text-xs font-medium text-red-300 transition-colors hover:border-red-500/40 hover:bg-red-950/30 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
                >
                  <Flag className="h-3.5 w-3.5 shrink-0" />
                  <span>Taslim</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => onlineClient.offerDraw()}
                  disabled={waitingForOpponent || Boolean(finalResult) || myDrawOfferPending}
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-[#F5EFE6]/12 bg-[#251D18] px-2.5 py-2 text-xs font-medium text-[#E5DACB] transition-colors hover:border-amber-500/40 hover:text-amber-200 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
                >
                  <Handshake className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                  <span>{myDrawOfferPending ? 'Yuborildi' : 'Durang'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setFlipped((f) => !f)}
                  title="Taxtani aylantirish (R)"
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-[#F5EFE6]/12 bg-[#251D18] px-2.5 py-2 text-xs font-medium text-[#E5DACB] transition-colors hover:border-[#F5EFE6]/25 hover:text-white whitespace-nowrap"
                >
                  <RefreshCw className="h-3.5 w-3.5 shrink-0" />
                  <span>Aylantirish</span>
                </button>

                <button
                  type="button"
                  onClick={handleResign}
                  disabled={waitingForOpponent || Boolean(finalResult)}
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-[#F5EFE6]/12 bg-[#251D18] px-2.5 py-2 text-xs font-medium text-red-300 transition-colors hover:border-red-500/40 hover:bg-red-950/30 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
                >
                  <Flag className="h-3.5 w-3.5 shrink-0" />
                  <span>Taslim</span>
                </button>
              </div>
            )}
          </div>
        </aside>
      </main>

      {/* Waiting Room Overlay (Online Host) */}
      {waitingForOpponent && onlineSnapshot && (
        <WaitingRoomModal
          roomId={onlineSnapshot.roomId}
          gameType={onlineSnapshot.gameType}
          myColor={humanColor}
          onCancel={onBackToMenu}
        />
      )}

      {/* Promotion Modal */}
      {pendingPromotion && (
        <PromotionModal
          color={chessState.turn}
          onSelect={(pieceType) => {
            const chosen = pendingPromotion.candidates.find(
              (m) => m.promotion === pieceType
            );
            setPendingPromotion(null);
            if (chosen) commitChessMove(chosen);
          }}
        />
      )}

      {/* Pause Modal */}
      {screenState === 'PAUSED' && (
        <PauseModal
          gameMode={gameMode}
          onResume={() => setScreenState('PLAYING')}
          onRestart={resetMatch}
          onMainMenu={onBackToMenu}
        />
      )}

      {/* Game Over Modal */}
      {screenState === 'GAME_OVER' && finalResult && (
        <GameOverModal
          gameType={effectiveGameType}
          gameMode={gameMode}
          myColor={humanColor}
          rematchVotes={onlineSnapshot?.rematchVotes}
          result={finalResult}
          movesCount={historyList.length}
          capturesCount={totalCaptures}
          onPlayAgain={() => {
            if (gameMode === 'online') {
              onlineClient.voteRematch();
              return;
            }
            onRestartSession();
            resetMatch();
          }}
          onMainMenu={onBackToMenu}
        />
      )}
    </motion.div>
  );
};
