import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Flag,
  FlipVertical2,
  Handshake,
  Lightbulb,
  MessageSquare,
  Palette,
  Pause,
  RefreshCw,
  Send,
  Trophy,
  Undo2,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  applyChessMove,
  ChessMove,
  ChessPiece,
  ChessPieceType,
  ChessState,
  createInitialChessState,
  findKing,
  getChessMaterialDiff,
  getLegalChessMoves,
} from '../games/chessEngine';
import {
  CheckersPiece,
  CheckersState,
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
import { computeCheckersMoveAsync, computeChessMoveAsync } from '../utils/aiClient';
import { OnlineRoomSnapshot, onlineClient } from '../utils/onlineClient';
import { soundEngine } from '../utils/sound';
import { BoardSquare } from './BoardSquare';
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
    light: 'bg-[#EAD9BC]',
    dark: 'bg-[#8B5738]',
    frame: 'border-[#3E291C] bg-[#211710] ring-1 ring-amber-400/20',
    coordLight: 'text-[#6D4228]',
    coordDark: 'text-[#EFE1C6]',
  },
  olive: {
    name: 'Zaytun',
    light: 'bg-[#EEEFD4]',
    dark: 'bg-[#698950]',
    frame: 'border-[#293722] bg-[#172014] ring-1 ring-amber-400/18',
    coordLight: 'text-[#4F6B3B]',
    coordDark: 'text-[#EEEFD4]',
  },
  slate: {
    name: 'Marmar',
    light: 'bg-[#E1E7ED]',
    dark: 'bg-[#566A7C]',
    frame: 'border-[#242F3B] bg-[#151C23] ring-1 ring-slate-300/18',
    coordLight: 'text-[#435464]',
    coordDark: 'text-[#E1E7ED]',
  },
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const NORMAL_INDICES = [0, 1, 2, 3, 4, 5, 6, 7];
const FLIPPED_INDICES = [7, 6, 5, 4, 3, 2, 1, 0];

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

interface ActiveDragVisual {
  from: Coord;
  size: number;
  initX: number;
  initY: number;
  chessPiece: ChessPiece | null;
  checkersPiece: CheckersPiece | null;
  rotate180: boolean;
}

interface BoardGridProps {
  effectiveGameType: GameType;
  chessBoard: (ChessPiece | null)[][];
  checkersBoard: (CheckersPiece | null)[][];
  flipped: boolean;
  themeCfg: (typeof THEME_STYLES)[BoardTheme];
  selected: Coord | null;
  lastMove: { from: Coord; to: Coord } | null;
  hintMove: { from: Coord; to: Coord } | null;
  validTargetsSet: Set<string>;
  hoverCoord: Coord | null;
  checkedKingPos: Coord | null;
  isCheckmate: boolean;
  checkersMandatoryOriginKeys: Set<string>;
  capturedChainSet: Set<string>;
  activeChainCurrent: Coord | null;
  dragOrigin: Coord | null;
  inputLocked: boolean;
  hasResult: boolean;
  isPlaying: boolean;
  activeTurn: PlayerColor;
  faceToFaceTopColor: PlayerColor | null;
  slideMoveId: number;
  skipSlide: boolean;
  onSquareClick: (row: number, col: number) => void;
  onPiecePointerDown: (e: React.PointerEvent, row: number, col: number) => void;
}

const BoardGrid = React.memo<BoardGridProps>(
  ({
    effectiveGameType,
    chessBoard,
    checkersBoard,
    flipped,
    themeCfg,
    selected,
    lastMove,
    hintMove,
    validTargetsSet,
    hoverCoord,
    checkedKingPos,
    isCheckmate,
    checkersMandatoryOriginKeys,
    capturedChainSet,
    activeChainCurrent,
    dragOrigin,
    inputLocked,
    hasResult,
    isPlaying,
    activeTurn,
    faceToFaceTopColor,
    slideMoveId,
    skipSlide,
    onSquareClick,
    onPiecePointerDown,
  }) => {
    const rows = flipped ? FLIPPED_INDICES : NORMAL_INDICES;
    const cols = flipped ? FLIPPED_INDICES : NORMAL_INDICES;

    return (
      <div className="grid h-full w-full grid-cols-8 grid-rows-8 overflow-hidden rounded-[6px] ring-1 ring-black/45">
        {rows.map((r, rIdx) =>
          cols.map((c, cIdx) => {
            const key = `${r},${c}`;
            const isDark = (r + c) % 2 === 1;
            const coord: Coord = { row: r, col: c };
            const isSelected = sameCoord(selected, coord);
            const isLastFrom = sameCoord(lastMove?.from, coord);
            const isLastTo = sameCoord(lastMove?.to, coord);
            const isHintFrom = sameCoord(hintMove?.from, coord);
            const isHintTo = sameCoord(hintMove?.to, coord);
            const isTarget = validTargetsSet.has(key);
            const isHoverTarget = sameCoord(hoverCoord, coord);
            const isCheckedKing = sameCoord(checkedKingPos, coord);
            const isCheckmatedKing = isCheckmate && isCheckedKing;
            const isMandatoryOrigin = checkersMandatoryOriginKeys.has(key);
            const isDimmedCaptured = capturedChainSet.has(key);
            const isDragOrigin = sameCoord(dragOrigin, coord);

            const chessPiece = effectiveGameType === 'chess' ? chessBoard[r][c] : null;
            const checkersPiece = effectiveGameType === 'checkers' ? checkersBoard[r][c] : null;
            const pieceColor = chessPiece?.color ?? checkersPiece?.color ?? null;

            const canInteract = Boolean(
              !inputLocked &&
                !hasResult &&
                isPlaying &&
                ((chessPiece && chessPiece.color === activeTurn) ||
                  (checkersPiece &&
                    checkersPiece.color === activeTurn &&
                    (!activeChainCurrent || sameCoord(activeChainCurrent, coord))))
            );

            const rotatePiece180 = Boolean(
              faceToFaceTopColor && pieceColor && pieceColor === faceToFaceTopColor
            );

            let slideTrigger: string | null = null;
            if (isLastTo && lastMove && !skipSlide && slideMoveId > 0) {
              const dx = (flipped ? -1 : 1) * (lastMove.from.col - lastMove.to.col);
              const dy = (flipped ? -1 : 1) * (lastMove.from.row - lastMove.to.row);
              slideTrigger = `${slideMoveId}:${dx}:${dy}`;
            }

            return (
              <BoardSquare
                key={`${r}-${c}`}
                row={r}
                col={c}
                isDark={isDark}
                lightClass={themeCfg.light}
                darkClass={themeCfg.dark}
                coordLightClass={themeCfg.coordLight}
                coordDarkClass={themeCfg.coordDark}
                rankLabel={cIdx === 0 ? String(8 - r) : null}
                fileLabel={rIdx === 7 ? FILES[c] : null}
                isSelected={isSelected}
                isLastFrom={isLastFrom}
                isLastTo={isLastTo}
                isHintFrom={isHintFrom}
                isHintTo={isHintTo}
                isTarget={isTarget}
                isHoverTarget={isHoverTarget}
                isCheckedKing={isCheckedKing}
                isCheckmatedKing={isCheckmatedKing}
                isMandatoryOrigin={isMandatoryOrigin}
                isDimmedCaptured={isDimmedCaptured}
                isDragOrigin={isDragOrigin}
                canInteract={canInteract}
                rotatePiece180={rotatePiece180}
                chessPiece={chessPiece}
                checkersPiece={checkersPiece}
                slideTrigger={slideTrigger}
                onSquareClick={onSquareClick}
                onPiecePointerDown={onPiecePointerDown}
              />
            );
          })
        )}
      </div>
    );
  }
);

BoardGrid.displayName = 'BoardGrid';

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
  // In 2-player local mode, pieces face each other across the board by default!
  const [faceToFace, setFaceToFace] = useState<boolean>(gameMode === 'pvp');
  const [theme, setTheme] = useState<BoardTheme>('walnut');
  const [muted, setMuted] = useState<boolean>(() => soundEngine.isMuted());
  const [selected, setSelected] = useState<Coord | null>(null);
  const [hoverCoord, setHoverCoord] = useState<Coord | null>(null);
  const [dragVisual, setDragVisual] = useState<ActiveDragVisual | null>(null);
  const [hintMove, setHintMove] = useState<{ from: Coord; to: Coord } | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: Coord;
    to: Coord;
    candidates: ChessMove[];
  } | null>(null);

  // Online side panel tab & chat input
  const [sideTab, setSideTab] = useState<'moves' | 'chat'>('moves');
  const [chatInput, setChatInput] = useState('');

  const boardContainerRef = useRef<HTMLDivElement | null>(null);
  const dragOverlayRef = useRef<HTMLDivElement | null>(null);
  const ledgerRef = useRef<HTMLDivElement | null>(null);
  const chatRef = useRef<HTMLDivElement | null>(null);
  const recordedGameOverRef = useRef<boolean>(false);
  const gameOverRevealTimerRef = useRef<number | null>(null);
  const aiTimerRef = useRef<number | null>(null);
  const aiCheckersQueueRef = useRef<Coord[] | null>(null);
  const wasDraggedRef = useRef<boolean>(false);
  const suppressNextClickRef = useRef<boolean>(false);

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
    gameMode === 'online' && (!onlineSnapshot?.white || !onlineSnapshot?.black);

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

    if (onlineSnapshot.soundCue === 'check' && !onlineSnapshot.result) {
      soundEngine.playCheck();
    } else if (onlineSnapshot.soundCue === 'promote') {
      soundEngine.playPromote();
    } else if (onlineSnapshot.soundCue === 'capture') {
      soundEngine.playCapture();
    } else if (onlineSnapshot.soundCue === 'move') {
      soundEngine.playMove();
    }
  }, [gameMode, onlineSnapshot]);

  // Reset helper (local modes)
  const resetMatch = useCallback(() => {
    if (aiTimerRef.current !== null) {
      window.clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    if (gameOverRevealTimerRef.current !== null) {
      window.clearTimeout(gameOverRevealTimerRef.current);
      gameOverRevealTimerRef.current = null;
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
    setDragVisual(null);
    setHoverCoord(null);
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

  const historyList: MoveRecord[] =
    effectiveGameType === 'chess' ? chessState.history : checkersState.history;
  const moveStepIndex =
    effectiveGameType === 'chess'
      ? historyList.length
      : historyList.length + (checkersState.activeChain?.steps.length ?? 0);

  useEffect(() => {
    const id = window.setTimeout(() => {
      wasDraggedRef.current = false;
    }, 40);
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

  useEffect(() => {
    return () => {
      if (gameOverRevealTimerRef.current !== null) {
        window.clearTimeout(gameOverRevealTimerRef.current);
        gameOverRevealTimerRef.current = null;
      }
    };
  }, []);

  // Handle Game Over stats, sound, and smooth 520ms board-reveal delay on checkmate/finish
  useEffect(() => {
    if (finalResult && !recordedGameOverRef.current) {
      recordedGameOverRef.current = true;
      const isWinForHuman =
        gameMode === 'pvp'
          ? finalResult.winner !== 'draw'
          : finalResult.winner === humanColor;
      const isCheckmateResult = finalResult.reason.startsWith('Mot!');
      if (isCheckmateResult) {
        soundEngine.playCheckmate(isWinForHuman);
      } else {
        soundEngine.playVictory(isWinForHuman);
      }
      onRecordResult(effectiveGameType, finalResult, humanColor, gameMode);

      if (gameOverRevealTimerRef.current !== null) {
        window.clearTimeout(gameOverRevealTimerRef.current);
      }
      const revealMs = isCheckmateResult || effectiveGameType === 'checkers' ? 520 : 120;
      gameOverRevealTimerRef.current = window.setTimeout(() => {
        gameOverRevealTimerRef.current = null;
        setScreenState('GAME_OVER');
      }, revealMs);
    } else if (!finalResult) {
      if (gameOverRevealTimerRef.current !== null) {
        window.clearTimeout(gameOverRevealTimerRef.current);
        gameOverRevealTimerRef.current = null;
      }
      if (screenState === 'GAME_OVER') {
        setScreenState('PLAYING');
      }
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

  // Clock countdown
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
  const validTargetsSet: Set<string> = useMemo(() => {
    const out = new Set<string>();
    if (!selected || finalResult || inputLocked) return out;
    if (effectiveGameType === 'chess') {
      for (const m of legalChessMoves) {
        if (sameCoord(m.from, selected)) {
          out.add(`${m.to.row},${m.to.col}`);
        }
      }
    } else {
      const targets = getInteractiveCheckersTargets(checkersState, selected);
      for (const t of targets) {
        out.add(`${t.row},${t.col}`);
      }
    }
    return out;
  }, [checkersState, effectiveGameType, finalResult, inputLocked, legalChessMoves, selected]);

  // Commit a Chess move (local vs online)
  const commitChessMove = useCallback(
    (move: ChessMove) => {
      setSelected(null);
      setHintMove(null);

      if (gameMode === 'online') {
        onlineClient.sendMove(move.from, move.to, move.promotion);
        return;
      }

      setChessUndoStack((prev) => [...prev, localChessState]);
      const next = applyChessMove(localChessState, move);
      setLocalChessState(next);

      if (next.inCheck && !next.result) {
        soundEngine.playCheck();
      } else if (move.promotion && !next.result) {
        soundEngine.playPromote();
      } else if (move.captured && !next.result) {
        soundEngine.playCapture();
      } else if (!next.result) {
        soundEngine.playMove();
      }
    },
    [gameMode, localChessState]
  );

  // Commit interactive Checkers step (local vs online)
  const commitCheckersStep = useCallback(
    (from: Coord, to: Coord, recordUndoIfStart: boolean) => {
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

  // AI Turn Execution in Web Worker (zero UI lag!)
  useEffect(() => {
    if (!isAiTurn || screenState !== 'PLAYING' || pendingPromotion) return;

    let cancelled = false;

    if (effectiveGameType === 'chess') {
      aiTimerRef.current = window.setTimeout(() => {
        computeChessMoveAsync(localChessState, difficulty).then((move) => {
          if (!cancelled && move) {
            wasDraggedRef.current = false;
            commitChessMove(move);
          }
        });
      }, 240);

      return () => {
        cancelled = true;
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
          if (cancelled) return;
          const nextTo = aiCheckersQueueRef.current![0];
          aiCheckersQueueRef.current = aiCheckersQueueRef.current!.slice(1);
          wasDraggedRef.current = false;
          commitCheckersStep(localCheckersState.activeChain!.current, nextTo, false);
        }, 230);
      } else {
        aiTimerRef.current = window.setTimeout(() => {
          computeCheckersMoveAsync(localCheckersState, difficulty).then((bestMove) => {
            if (!cancelled && bestMove) {
              const firstFrom = bestMove.path[0];
              const firstTo = bestMove.path[1];
              aiCheckersQueueRef.current = bestMove.path.slice(2);
              wasDraggedRef.current = false;
              commitCheckersStep(firstFrom, firstTo, true);
            }
          });
        }, 240);
      }

      return () => {
        cancelled = true;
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
    (from: Coord, to: Coord): boolean => {
      if (inputLocked || finalResult || screenState !== 'PLAYING') return false;

      if (effectiveGameType === 'chess') {
        const candidates = legalChessMoves.filter(
          (m) => sameCoord(m.from, from) && sameCoord(m.to, to)
        );
        if (candidates.length === 0) return false;

        if (candidates.length > 1 && candidates.some((m) => m.promotion)) {
          setPendingPromotion({ from, to, candidates });
          return true;
        }
        commitChessMove(candidates[0]);
        return true;
      } else {
        const targets = getInteractiveCheckersTargets(checkersState, from);
        if (targets.some((t) => sameCoord(t, to))) {
          commitCheckersStep(from, to, true);
          return true;
        }
        return false;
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
  const handleSquareClick = useCallback(
    (row: number, col: number) => {
      if (suppressNextClickRef.current) {
        suppressNextClickRef.current = false;
        return;
      }
      if (inputLocked || finalResult || screenState !== 'PLAYING') return;
      const clicked: Coord = { row, col };

      if (effectiveGameType === 'checkers' && checkersState.activeChain) {
        if (validTargetsSet.has(`${row},${col}`)) {
          wasDraggedRef.current = false;
          tryExecuteMove(checkersState.activeChain.current, clicked);
        }
        return;
      }

      if (selected && validTargetsSet.has(`${row},${col}`)) {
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
    },
    [
      activeTurn,
      checkersState.activeChain,
      checkersState.board,
      chessState.board,
      effectiveGameType,
      finalResult,
      inputLocked,
      screenState,
      selected,
      tryExecuteMove,
      validTargetsSet,
    ]
  );

  const topColor: PlayerColor = flipped ? 'w' : 'b';
  const bottomColor: PlayerColor = flipped ? 'b' : 'w';
  const faceToFaceTopColor: PlayerColor | null =
    gameMode === 'pvp' && faceToFace ? topColor : null;

  // 60fps Pointer Drag Handler (zero HTML5 drag ghost lag)
  const handlePiecePointerDown = useCallback(
    (e: React.PointerEvent, row: number, col: number) => {
      if (e.button !== 0 || inputLocked || finalResult || screenState !== 'PLAYING') return;
      if (effectiveGameType === 'checkers' && checkersState.activeChain) {
        if (!sameCoord({ row, col }, checkersState.activeChain.current)) return;
      }

      const chessPiece = effectiveGameType === 'chess' ? chessState.board[row][col] : null;
      const checkersPiece =
        effectiveGameType === 'checkers' ? checkersState.board[row][col] : null;
      const piece = chessPiece ?? checkersPiece;
      if (!piece || piece.color !== activeTurn) return;

      const startX = e.clientX;
      const startY = e.clientY;
      const origin: Coord = { row, col };
      const rotate180 = Boolean(faceToFaceTopColor && piece.color === faceToFaceTopColor);
      let dragging = false;
      let lastHoverKey = '';

      const getCoordFromPoint = (clientX: number, clientY: number): Coord | null => {
        const gridEl = boardContainerRef.current;
        if (!gridEl) return null;
        const rect = gridEl.getBoundingClientRect();
        if (
          clientX < rect.left ||
          clientX > rect.right ||
          clientY < rect.top ||
          clientY > rect.bottom
        ) {
          return null;
        }
        const cIdx = Math.min(7, Math.max(0, Math.floor(((clientX - rect.left) / rect.width) * 8)));
        const rIdx = Math.min(7, Math.max(0, Math.floor(((clientY - rect.top) / rect.height) * 8)));
        return {
          row: flipped ? 7 - rIdx : rIdx,
          col: flipped ? 7 - cIdx : cIdx,
        };
      };

      const onPointerMove = (moveEvt: PointerEvent) => {
        const dx = moveEvt.clientX - startX;
        const dy = moveEvt.clientY - startY;
        if (!dragging && dx * dx + dy * dy > 36) {
          dragging = true;
          const rect = boardContainerRef.current?.getBoundingClientRect();
          const squareSize = rect ? rect.width / 8 : 64;
          setSelected(origin);
          setDragVisual({
            from: origin,
            size: squareSize,
            initX: moveEvt.clientX,
            initY: moveEvt.clientY,
            chessPiece,
            checkersPiece,
            rotate180,
          });
        }

        if (dragging) {
          const rect = boardContainerRef.current?.getBoundingClientRect();
          const half = rect ? rect.width / 16 : 32;
          if (dragOverlayRef.current) {
            dragOverlayRef.current.style.transform = `translate3d(${moveEvt.clientX - half}px, ${moveEvt.clientY - half}px, 0)`;
          }
          const hc = getCoordFromPoint(moveEvt.clientX, moveEvt.clientY);
          const hk = hc ? `${hc.row},${hc.col}` : '';
          if (hk !== lastHoverKey) {
            lastHoverKey = hk;
            setHoverCoord(hc);
          }
        }
      };

      const onPointerUp = (upEvt: PointerEvent) => {
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerUp);

        if (dragging) {
          suppressNextClickRef.current = true;
          const dropCoord = getCoordFromPoint(upEvt.clientX, upEvt.clientY);
          setDragVisual(null);
          setHoverCoord(null);
          if (dropCoord && !sameCoord(dropCoord, origin)) {
            wasDraggedRef.current = true;
            tryExecuteMove(origin, dropCoord);
          }
        }
      };

      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerUp);
    },
    [
      activeTurn,
      checkersState.activeChain,
      checkersState.board,
      chessState.board,
      effectiveGameType,
      faceToFaceTopColor,
      finalResult,
      flipped,
      inputLocked,
      screenState,
      tryExecuteMove,
    ]
  );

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

  // Hint Handler (async in Web Worker)
  const handleHint = useCallback(() => {
    if (gameMode === 'online' || isAiTurn || finalResult || screenState !== 'PLAYING') return;
    if (effectiveGameType === 'chess') {
      computeChessMoveAsync(localChessState, 'hard').then((m) => {
        if (m) setHintMove({ from: m.from, to: m.to });
      });
    } else {
      computeCheckersMoveAsync(localCheckersState, 'hard').then((m) => {
        if (m) setHintMove({ from: m.path[0], to: m.path[1] });
      });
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

  const capturedChainSet = useMemo(() => {
    const s = new Set<string>();
    if (effectiveGameType === 'checkers' && checkersState.activeChain) {
      for (const cap of checkersState.activeChain.capturedSoFar) {
        s.add(`${cap.row},${cap.col}`);
      }
    }
    return s;
  }, [checkersState.activeChain, effectiveGameType]);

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
          {finalResult && (
            <span className="text-xs font-semibold text-amber-300 whitespace-nowrap">
              · {finalResult.reason.startsWith('Mot!') ? 'Shoh va Mot!' : finalResult.reason}
            </span>
          )}
          {effectiveGameType === 'checkers' &&
            checkersMustCapture &&
            !inputLocked &&
            !finalResult && (
              <span className="text-xs font-semibold text-amber-400 whitespace-nowrap">
                · {checkersState.activeChain ? 'Urishni davom ettiring' : 'Urish majburiy'}
              </span>
            )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {gameMode === 'pvp' && (
            <button
              type="button"
              onClick={() => setFaceToFace((v) => !v)}
              title="Donalarni yuzma-yuz qo'yish"
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                faceToFace
                  ? 'border-amber-500/50 bg-amber-500/15 text-amber-200'
                  : 'border-[#F5EFE6]/10 bg-[#231B16] text-[#D4C7B6] hover:border-[#F5EFE6]/25 hover:text-white'
              }`}
            >
              <FlipVertical2 className="h-3.5 w-3.5 text-amber-400" />
              <span className="hidden sm:inline">Yuzma-yuz</span>
            </button>
          )}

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
            ref={boardContainerRef}
            className={`relative aspect-square w-[min(calc(100dvh-210px),calc(100vw-24px),640px)] lg:w-[min(calc(100dvh-195px),calc(100vw-400px),680px)] rounded-xl border-[7px] p-1 shadow-[0_26px_65px_rgba(0,0,0,0.72)] ${themeCfg.frame}`}
          >
            <BoardGrid
              effectiveGameType={effectiveGameType}
              chessBoard={chessState.board}
              checkersBoard={checkersState.board}
              flipped={flipped}
              themeCfg={themeCfg}
              selected={selected}
              lastMove={lastMove}
              hintMove={hintMove}
              validTargetsSet={validTargetsSet}
              hoverCoord={hoverCoord}
              checkedKingPos={checkedKingPos}
              isCheckmate={Boolean(finalResult?.reason.startsWith('Mot!'))}
              checkersMandatoryOriginKeys={checkersMandatoryOriginKeys}
              capturedChainSet={capturedChainSet}
              activeChainCurrent={checkersState.activeChain?.current ?? null}
              dragOrigin={dragVisual?.from ?? null}
              inputLocked={inputLocked}
              hasResult={Boolean(finalResult)}
              isPlaying={screenState === 'PLAYING'}
              activeTurn={activeTurn}
              faceToFaceTopColor={faceToFaceTopColor}
              slideMoveId={moveStepIndex}
              skipSlide={wasDraggedRef.current}
              onSquareClick={handleSquareClick}
              onPiecePointerDown={handlePiecePointerDown}
            />
          </div>

          <div className="w-[min(calc(100dvh-210px),calc(100vw-24px),640px)] lg:w-[min(calc(100dvh-195px),calc(100vw-400px),680px)]">
            {renderPlayerBar(bottomColor)}
          </div>
        </div>

        {/* Right Side Control, Move Ledger & Online Chat Panel */}
        <aside className="flex w-full max-w-[640px] shrink-0 flex-col justify-between rounded-xl border border-[#F5EFE6]/10 bg-[#1C1511] p-3 lg:w-76 lg:p-4">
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
                        <span className="break-words text-[#EDE4D8]">{msg.text}</span>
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
            {finalResult && screenState === 'PLAYING' && (
              <button
                type="button"
                onClick={() => setScreenState('GAME_OVER')}
                className="mb-2 flex w-full items-center justify-center gap-2 rounded-lg bg-amber-600 px-3 py-2 text-xs font-semibold text-[#16100C] hover:bg-amber-500 whitespace-nowrap"
              >
                <Trophy className="h-3.5 w-3.5" />
                <span>Natijani ko'rish</span>
              </button>
            )}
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

      {/* 60fps Floating Drag Piece Overlay */}
      {dragVisual && (
        <div
          ref={dragOverlayRef}
          style={{
            width: dragVisual.size,
            height: dragVisual.size,
            transform: `translate3d(${dragVisual.initX - dragVisual.size / 2}px, ${dragVisual.initY - dragVisual.size / 2}px, 0)`,
          }}
          className="pointer-events-none fixed left-0 top-0 z-50 flex items-center justify-center will-change-transform"
        >
          <div
            style={{
              transform: dragVisual.rotate180 ? 'rotate(180deg) scale(1.12)' : 'scale(1.12)',
            }}
            className="h-[88%] w-[88%] drop-shadow-[0_12px_20px_rgba(0,0,0,0.65)]"
          >
            {dragVisual.chessPiece ? (
              <ChessPieceSvg
                type={dragVisual.chessPiece.type}
                color={dragVisual.chessPiece.color}
              />
            ) : dragVisual.checkersPiece ? (
              <CheckersPieceSvg
                color={dragVisual.checkersPiece.color}
                isKing={dragVisual.checkersPiece.isKing}
              />
            ) : null}
          </div>
        </div>
      )}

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
          onInspectBoard={() => setScreenState('PLAYING')}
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
