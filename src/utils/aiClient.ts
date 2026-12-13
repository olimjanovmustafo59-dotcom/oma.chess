import { chooseChessAIMove } from '../games/chessEngine';
import type { ChessMove, ChessState } from '../games/chessEngine';
import { chooseCheckersAIMove } from '../games/checkersEngine';
import type { CheckersMove, CheckersState } from '../games/checkersEngine';
import type { Difficulty } from '../types/game';

let workerInstance: Worker | null = null;
let nextRequestId = 1;
const pending = new Map<number, (move: unknown) => void>();

function getWorker(): Worker | null {
  if (typeof window === 'undefined' || typeof Worker === 'undefined') return null;
  if (!workerInstance) {
    try {
      workerInstance = new Worker(new URL('../workers/aiWorker.ts', import.meta.url), {
        type: 'module',
      });
      workerInstance.onmessage = (e: MessageEvent<{ id: number; move: unknown }>) => {
        const cb = pending.get(e.data.id);
        if (cb) {
          pending.delete(e.data.id);
          cb(e.data.move);
        }
      };
      workerInstance.onerror = () => {
        // Fallback safely if worker fails
        for (const [, cb] of pending) cb(null);
        pending.clear();
        workerInstance?.terminate();
        workerInstance = null;
      };
    } catch {
      return null;
    }
  }
  return workerInstance;
}

export function computeChessMoveAsync(
  state: ChessState,
  difficulty: Difficulty
): Promise<ChessMove | null> {
  const w = getWorker();
  if (!w) {
    return Promise.resolve(chooseChessAIMove(state, difficulty));
  }
  const id = nextRequestId++;
  return new Promise((resolve) => {
    pending.set(id, (move) => resolve(move as ChessMove | null));
    w.postMessage({ id, game: 'chess', state, difficulty });
  });
}

export function computeCheckersMoveAsync(
  state: CheckersState,
  difficulty: Difficulty
): Promise<CheckersMove | null> {
  const w = getWorker();
  if (!w) {
    return Promise.resolve(chooseCheckersAIMove(state, difficulty));
  }
  const id = nextRequestId++;
  return new Promise((resolve) => {
    pending.set(id, (move) => resolve(move as CheckersMove | null));
    w.postMessage({ id, game: 'checkers', state, difficulty });
  });
}
