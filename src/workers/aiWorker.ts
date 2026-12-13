import { chooseChessAIMove } from '../games/chessEngine.ts';
import type { ChessMove, ChessState } from '../games/chessEngine.ts';
import { chooseCheckersAIMove } from '../games/checkersEngine.ts';
import type { CheckersMove, CheckersState } from '../games/checkersEngine.ts';
import type { Difficulty } from '../types/game.ts';

type WorkerRequest =
  | {
      id: number;
      game: 'chess';
      state: ChessState;
      difficulty: Difficulty;
    }
  | {
      id: number;
      game: 'checkers';
      state: CheckersState;
      difficulty: Difficulty;
    };

type WorkerResponse =
  | {
      id: number;
      game: 'chess';
      move: ChessMove | null;
    }
  | {
      id: number;
      game: 'checkers';
      move: CheckersMove | null;
    };

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const req = event.data;
  if (req.game === 'chess') {
    const move = chooseChessAIMove(req.state, req.difficulty);
    const res: WorkerResponse = { id: req.id, game: 'chess', move };
    self.postMessage(res);
  } else {
    const move = chooseCheckersAIMove(req.state, req.difficulty);
    const res: WorkerResponse = { id: req.id, game: 'checkers', move };
    self.postMessage(res);
  }
};
