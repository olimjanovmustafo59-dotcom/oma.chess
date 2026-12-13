import type { Coord, Difficulty, GameResult, MoveRecord, PlayerColor } from '../types/game.ts';

export interface CheckersPiece {
  color: PlayerColor;
  isKing: boolean;
}

export interface CheckersMove {
  path: Coord[]; // [from, step1, step2, ...]
  captures: Coord[]; // squares of captured opponent pieces in order
  becameKing: boolean;
}

export interface CheckersState {
  board: (CheckersPiece | null)[][];
  turn: PlayerColor;
  fullMoveNumber: number;
  quietKingMoves: number; // draw after 30 consecutive king-only non-capture moves
  history: MoveRecord[];
  capturedByWhite: number;
  capturedByBlack: number;
  lastMove: { from: Coord; to: Coord } | null;
  result: GameResult | null;
  // Interactive multi-jump progress when human clicks step-by-step
  activeChain: {
    origin: Coord;
    current: Coord;
    steps: Coord[];
    capturedSoFar: Coord[];
    becameKing: boolean;
  } | null;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

export function checkersCoordToAlgebraic(c: Coord): string {
  return `${FILES[c.col]}${8 - c.row}`;
}

function cloneCheckersBoard(board: (CheckersPiece | null)[][]): (CheckersPiece | null)[][] {
  return board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

export function createInitialCheckersState(): CheckersState {
  const board: (CheckersPiece | null)[][] = Array.from({ length: 8 }, () =>
    Array<CheckersPiece | null>(8).fill(null)
  );

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if ((r + c) % 2 === 1) {
        if (r < 3) {
          board[r][c] = { color: 'b', isKing: false };
        } else if (r > 4) {
          board[r][c] = { color: 'w', isKing: false };
        }
      }
    }
  }

  return {
    board,
    turn: 'w',
    fullMoveNumber: 1,
    quietKingMoves: 0,
    history: [],
    capturedByWhite: 0,
    capturedByBlack: 0,
    lastMove: null,
    result: null,
    activeChain: null,
  };
}

function sameCoord(a: Coord, b: Coord): boolean {
  return a.row === b.row && a.col === b.col;
}

function isInBounds(r: number, c: number): boolean {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

function isPromoRow(row: number, color: PlayerColor): boolean {
  return color === 'w' ? row === 0 : row === 7;
}

/**
 * Generates all complete legal capture chains starting from `pos` for `piece`.
 * Implements Russian Shashka rules:
 * - Men capture diagonally forward OR backward 1 square.
 * - If a Man reaches the promotion row mid-capture, it immediately becomes a Damka (King) and continues capturing as a Damka if possible.
 * - Damka slides any number of empty squares along any diagonal to capture an enemy piece and can land on any empty square beyond it.
 * - Already-captured pieces in the same chain remain blocking obstacles until the turn ends (cannot be jumped twice).
 */
function generateCaptureChainsFrom(
  board: (CheckersPiece | null)[][],
  pos: Coord,
  piece: CheckersPiece,
  capturedSoFar: Coord[],
  becameKing: boolean
): CheckersMove[] {
  const enemy: PlayerColor = piece.color === 'w' ? 'b' : 'w';
  const dirs = [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ];

  const results: CheckersMove[] = [];

  if (!piece.isKing) {
    for (const [dr, dc] of dirs) {
      const mr = pos.row + dr;
      const mc = pos.col + dc;
      const lr = pos.row + 2 * dr;
      const lc = pos.col + 2 * dc;

      if (!isInBounds(lr, lc)) continue;
      const mid = board[mr][mc];
      const land = board[lr][lc];

      const alreadyCaptured = capturedSoFar.some((cap) => cap.row === mr && cap.col === mc);
      if (mid && mid.color === enemy && !alreadyCaptured && !land) {
        const nextPos = { row: lr, col: lc };
        const nextCaptures = [...capturedSoFar, { row: mr, col: mc }];
        const promotesNow = isPromoRow(lr, piece.color);
        const nextPiece: CheckersPiece = promotesNow
          ? { color: piece.color, isKing: true }
          : piece;

        // Temporarily clear starting square so piece doesn't block itself on loop-backs
        const nextBoard = cloneCheckersBoard(board);
        nextBoard[pos.row][pos.col] = null;
        nextBoard[lr][lc] = nextPiece;

        const subChains = generateCaptureChainsFrom(
          nextBoard,
          nextPos,
          nextPiece,
          nextCaptures,
          becameKing || promotesNow
        );

        if (subChains.length > 0) {
          for (const sub of subChains) {
            results.push({
              path: [pos, ...sub.path],
              captures: sub.captures,
              becameKing: sub.becameKing,
            });
          }
        } else {
          results.push({
            path: [pos, nextPos],
            captures: nextCaptures,
            becameKing: becameKing || promotesNow,
          });
        }
      }
    }
  } else {
    // Damka (King) capture
    for (const [dr, dc] of dirs) {
      let r = pos.row + dr;
      let c = pos.col + dc;
      let enemyPos: Coord | null = null;

      while (isInBounds(r, c)) {
        const cell = board[r][c];
        if (cell) {
          const alreadyCaptured = capturedSoFar.some((cap) => cap.row === r && cap.col === c);
          if (cell.color === piece.color || alreadyCaptured) {
            break;
          }
          // Found first uncaptured enemy piece
          enemyPos = { row: r, col: c };
          break;
        }
        r += dr;
        c += dc;
      }

      if (!enemyPos) continue;

      // Collect all empty landing squares beyond enemyPos
      const landingOptions: { pos: Coord; hasContinuation: boolean; chains: CheckersMove[] }[] = [];
      let lr = enemyPos.row + dr;
      let lc = enemyPos.col + dc;

      while (isInBounds(lr, lc)) {
        if (board[lr][lc]) break;
        const nextPos = { row: lr, col: lc };
        const nextCaptures = [...capturedSoFar, enemyPos];

        const nextBoard = cloneCheckersBoard(board);
        nextBoard[pos.row][pos.col] = null;
        nextBoard[lr][lc] = piece;

        const subChains = generateCaptureChainsFrom(
          nextBoard,
          nextPos,
          piece,
          nextCaptures,
          becameKing
        );
        landingOptions.push({
          pos: nextPos,
          hasContinuation: subChains.length > 0,
          chains: subChains,
        });
        lr += dr;
        lc += dc;
      }

      const anyContinues = landingOptions.some((opt) => opt.hasContinuation);
      for (const opt of landingOptions) {
        if (anyContinues && !opt.hasContinuation) {
          // Russian Shashka rule: if a landing square allows continuing the capture, you must continue
          continue;
        }
        if (opt.hasContinuation) {
          for (const sub of opt.chains) {
            results.push({
              path: [pos, ...sub.path],
              captures: sub.captures,
              becameKing: sub.becameKing,
            });
          }
        } else {
          results.push({
            path: [pos, opt.pos],
            captures: [...capturedSoFar, enemyPos],
            becameKing,
          });
        }
      }
    }
  }

  return results;
}

export function getLegalCheckersMoves(
  state: CheckersState,
  color: PlayerColor = state.turn
): CheckersMove[] {
  const { board } = state;
  const captureMoves: CheckersMove[] = [];

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece || piece.color !== color) continue;
      const chains = generateCaptureChainsFrom(board, { row: r, col: c }, piece, [], false);
      captureMoves.push(...chains);
    }
  }

  // Mandatory capture rule
  if (captureMoves.length > 0) {
    return captureMoves;
  }

  // Quiet (non-capture) moves
  const quietMoves: CheckersMove[] = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece || piece.color !== color) continue;
      const from = { row: r, col: c };

      if (!piece.isKing) {
        const forward = color === 'w' ? -1 : 1;
        for (const dc of [-1, 1]) {
          const nr = r + forward;
          const nc = c + dc;
          if (isInBounds(nr, nc) && !board[nr][nc]) {
            quietMoves.push({
              path: [from, { row: nr, col: nc }],
              captures: [],
              becameKing: isPromoRow(nr, color),
            });
          }
        }
      } else {
        const dirs = [
          [-1, -1],
          [-1, 1],
          [1, -1],
          [1, 1],
        ];
        for (const [dr, dc] of dirs) {
          let nr = r + dr;
          let nc = c + dc;
          while (isInBounds(nr, nc) && !board[nr][nc]) {
            quietMoves.push({
              path: [from, { row: nr, col: nc }],
              captures: [],
              becameKing: false,
            });
            nr += dr;
            nc += dc;
          }
        }
      }
    }
  }

  return quietMoves;
}

export function applyCompleteCheckersMove(state: CheckersState, move: CheckersMove): CheckersState {
  const nextBoard = cloneCheckersBoard(state.board);
  const start = move.path[0];
  const end = move.path[move.path.length - 1];
  const movingPiece = nextBoard[start.row][start.col];

  if (!movingPiece) return state;

  nextBoard[start.row][start.col] = null;
  for (const cap of move.captures) {
    nextBoard[cap.row][cap.col] = null;
  }

  const finalIsKing = movingPiece.isKing || move.becameKing || isPromoRow(end.row, movingPiece.color);
  nextBoard[end.row][end.col] = {
    color: movingPiece.color,
    isKing: finalIsKing,
  };

  const nextTurn: PlayerColor = state.turn === 'w' ? 'b' : 'w';
  const nextFullMove = state.turn === 'b' ? state.fullMoveNumber + 1 : state.fullMoveNumber;
  const capturedCount = move.captures.length;

  const isQuietKingOnly = movingPiece.isKing && capturedCount === 0 && !move.becameKing;
  const nextQuietKingMoves = isQuietKingOnly ? state.quietKingMoves + 1 : 0;

  const separator = capturedCount > 0 ? '×' : '–';
  const notation = move.path.map(checkersCoordToAlgebraic).join(separator);

  const record: MoveRecord = {
    moveNumber: state.fullMoveNumber,
    color: state.turn,
    notation,
    from: start,
    to: end,
    isCapture: capturedCount > 0,
  };

  const nextState: CheckersState = {
    board: nextBoard,
    turn: nextTurn,
    fullMoveNumber: nextFullMove,
    quietKingMoves: nextQuietKingMoves,
    history: [...state.history, record],
    capturedByWhite: state.capturedByWhite + (state.turn === 'w' ? capturedCount : 0),
    capturedByBlack: state.capturedByBlack + (state.turn === 'b' ? capturedCount : 0),
    lastMove: { from: start, to: end },
    result: null,
    activeChain: null,
  };

  const oppLegal = getLegalCheckersMoves(nextState, nextTurn);
  if (oppLegal.length === 0) {
    nextState.result = {
      winner: state.turn,
      reason:
        state.turn === 'w'
          ? 'Oq shashkalar g\'alaba qozondi!'
          : 'Qora shashkalar g\'alaba qozondi!',
    };
  } else if (nextQuietKingMoves >= 30) {
    nextState.result = {
      winner: 'draw',
      reason: '30 yurish qoidasi (damkalar) — durang',
    };
  }

  return nextState;
}

/**
 * Helper for interactive step-by-step UI in Checkers.
 * Returns the list of valid next destination squares from `selected` given current `activeChain` or start of turn.
 */
export function getNextStepTargets(state: CheckersState, selected: Coord): Coord[] {
  const legalMoves = getLegalCheckersMoves(state, state.turn);
  const targets: Coord[] = [];

  if (!state.activeChain) {
    for (const m of legalMoves) {
      if (sameCoord(m.path[0], selected)) {
        const nextSq = m.path[1];
        if (!targets.some((t) => sameCoord(t, nextSq))) {
          targets.push(nextSq);
        }
      }
    }
    return targets;
  }

  // In the middle of a multi-jump chain: find legal moves matching the prefix `activeChain.steps`
  const prefix = state.activeChain.steps;
  for (const m of legalMoves) {
    if (m.path.length <= prefix.length) continue;
    let matches = true;
    for (let i = 0; i < prefix.length; i++) {
      if (!sameCoord(m.path[i], prefix[i])) {
        matches = false;
        break;
      }
    }
    if (matches) {
      const nextSq = m.path[prefix.length];
      if (!targets.some((t) => sameCoord(t, nextSq))) {
        targets.push(nextSq);
      }
    }
  }

  return targets;
}

/**
 * Advances one interactive step in Checkers.
 * If it completes a move or chain, commits the full turn.
 * If more jumps remain in the chain, returns intermediate visual state with `activeChain` set.
 */
export function stepInteractiveCheckers(
  state: CheckersState,
  from: Coord,
  to: Coord
): { nextState: CheckersState; wasCapture: boolean; becameKing: boolean; turnCompleted: boolean } {
  const legalMoves = getLegalCheckersMoves(state, state.turn);
  const prefix = state.activeChain ? state.activeChain.steps : [from];
  const nextPrefix = [...prefix, to];

  const matchingMoves = legalMoves.filter((m) => {
    if (m.path.length < nextPrefix.length) return false;
    for (let i = 0; i < nextPrefix.length; i++) {
      if (!sameCoord(m.path[i], nextPrefix[i])) return false;
    }
    return true;
  });

  if (matchingMoves.length === 0) {
    return { nextState: state, wasCapture: false, becameKing: false, turnCompleted: false };
  }

  // Exact match of length means the chain (or single move) is complete!
  const exactMatch = matchingMoves.find((m) => m.path.length === nextPrefix.length);
  if (exactMatch && matchingMoves.length === 1) {
    const nextState = applyCompleteCheckersMove(state, exactMatch);
    return {
      nextState,
      wasCapture: exactMatch.captures.length > 0,
      becameKing: exactMatch.becameKing,
      turnCompleted: true,
    };
  }

  // Multi-jump continues! Move piece visually on board & record captured piece so far
  // Note: We keep the captured piece visually removed or ghosted? In standard digital checkers,
  // removing the jumped piece immediately feels crisp, while `legalMoves` on original state isn't needed if we store `capturedSoFar`?
  // Wait: if we mutate `state.board` mid-chain, `getLegalCheckersMoves` would re-evaluate on the mutated board.
  // To ensure `getNextStepTargets` always stays 100% consistent with Russian checkers rules (where jumped pieces stay on board as blockers until chain end),
  // we can instead store the visual board intact with jumped pieces dimmed OR update board & track `activeChain`!
  // Let's keep jumped pieces on the board until the end of the chain (dimmed visually via `activeChain.capturedSoFar`!) and move the jumping piece step-by-step?
  // Wait: if we move the jumping piece on `board` mid-chain, `getLegalCheckersMoves(state)` on next step would see `board` changed!
  // Solution: store `originBoard` or simply evaluate `matchingMoves` from `activeChain` using `generateCaptureChainsFrom` on the current board, OR keep `board` at start-of-chain? No, keeping `board` visually at `current` is easy if we keep `activeChain` knowing the remaining valid continuations!
  // Even cleaner: compute `activeChain` by moving the jumping piece on `nextBoard`, NOT removing captured pieces yet (just marking them in `capturedSoFar` so UI dims them!), AND `getNextStepTargets` checks `activeChain`!
  // Wait — if `getLegalCheckersMoves` is called on a mid-chain board where the piece moved, it would see ALL pieces' captures, not just the active chain!
  // So let's update `getNextStepTargets` to use `generateCaptureChainsFrom(state.board, activeChain.current, piece, activeChain.capturedSoFar, activeChain.becameKing)` when `activeChain` is active! That is super clean, 100% accurate, and self-contained!

  const nextBoard = cloneCheckersBoard(state.board);
  const currentPos = prefix[prefix.length - 1];
  const movingPiece = nextBoard[currentPos.row][currentPos.col]!;

  // Find which enemy square (if any) lies between `currentPos` and `to`
  const dr = Math.sign(to.row - currentPos.row);
  const dc = Math.sign(to.col - currentPos.col);
  let capturedNow: Coord | null = null;
  let r = currentPos.row + dr;
  let c = currentPos.col + dc;
  while (r !== to.row && c !== to.col) {
    if (nextBoard[r][c]) {
      capturedNow = { row: r, col: c };
      break;
    }
    r += dr;
    c += dc;
  }

  const promotesNow = !movingPiece.isKing && isPromoRow(to.row, movingPiece.color);
  nextBoard[currentPos.row][currentPos.col] = null;
  nextBoard[to.row][to.col] = {
    color: movingPiece.color,
    isKing: movingPiece.isKing || promotesNow,
  };

  const nextCapturedSoFar = capturedNow
    ? [...(state.activeChain?.capturedSoFar ?? []), capturedNow]
    : state.activeChain?.capturedSoFar ?? [];

  const nextBecameKing = (state.activeChain?.becameKing ?? false) || promotesNow;

  // Check if more captures exist from `to`
  const furtherChains = capturedNow
    ? generateCaptureChainsFrom(
        nextBoard,
        to,
        nextBoard[to.row][to.col]!,
        nextCapturedSoFar,
        nextBecameKing
      )
    : [];

  if (furtherChains.length > 0) {
    return {
      nextState: {
        ...state,
        board: nextBoard,
        lastMove: { from: currentPos, to },
        activeChain: {
          origin: state.activeChain?.origin ?? from,
          current: to,
          steps: nextPrefix,
          capturedSoFar: nextCapturedSoFar,
          becameKing: nextBecameKing,
        },
      },
      wasCapture: Boolean(capturedNow),
      becameKing: promotesNow,
      turnCompleted: false,
    };
  }

  // Chain finished! Remove all captured pieces and advance turn
  for (const cap of nextCapturedSoFar) {
    nextBoard[cap.row][cap.col] = null;
  }

  const nextTurn: PlayerColor = state.turn === 'w' ? 'b' : 'w';
  const nextFullMove = state.turn === 'b' ? state.fullMoveNumber + 1 : state.fullMoveNumber;
  const capCount = nextCapturedSoFar.length;
  const separator = capCount > 0 ? '×' : '–';
  const notation = nextPrefix.map(checkersCoordToAlgebraic).join(separator);

  const record: MoveRecord = {
    moveNumber: state.fullMoveNumber,
    color: state.turn,
    notation,
    from: state.activeChain?.origin ?? from,
    to,
    isCapture: capCount > 0,
  };

  const finishedState: CheckersState = {
    board: nextBoard,
    turn: nextTurn,
    fullMoveNumber: nextFullMove,
    quietKingMoves: 0,
    history: [...state.history, record],
    capturedByWhite: state.capturedByWhite + (state.turn === 'w' ? capCount : 0),
    capturedByBlack: state.capturedByBlack + (state.turn === 'b' ? capCount : 0),
    lastMove: { from: state.activeChain?.origin ?? from, to },
    result: null,
    activeChain: null,
  };

  const oppLegal = getLegalCheckersMoves(finishedState, nextTurn);
  if (oppLegal.length === 0) {
    finishedState.result = {
      winner: state.turn,
      reason:
        state.turn === 'w'
          ? 'Oq shashkalar g\'alaba qozondi!'
          : 'Qora shashkalar g\'alaba qozondi!',
    };
  }

  return {
    nextState: finishedState,
    wasCapture: capCount > 0,
    becameKing: nextBecameKing,
    turnCompleted: true,
  };
}

export function getInteractiveCheckersTargets(state: CheckersState, selected: Coord): Coord[] {
  if (state.activeChain) {
    if (!sameCoord(selected, state.activeChain.current)) return [];
    const piece = state.board[selected.row][selected.col];
    if (!piece) return [];
    const chains = generateCaptureChainsFrom(
      state.board,
      selected,
      piece,
      state.activeChain.capturedSoFar,
      state.activeChain.becameKing
    );
    const targets: Coord[] = [];
    for (const ch of chains) {
      const nextSq = ch.path[1];
      if (!targets.some((t) => sameCoord(t, nextSq))) {
        targets.push(nextSq);
      }
    }
    return targets;
  }

  return getNextStepTargets(state, selected);
}

// --- Checkers AI ---

function evaluateCheckersBoard(state: CheckersState, perspective: PlayerColor): number {
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = state.board[r][c];
      if (!p) continue;
      let val = p.isKing ? 340 : 100;
      if (!p.isKing) {
        // Advancement bonus
        const advance = p.color === 'w' ? 7 - r : r;
        val += advance * 6;
      }
      // Center control bonus
      if (r >= 2 && r <= 5 && c >= 2 && c <= 5) {
        val += 12;
      }
      // Back row defense bonus for non-kings
      if (!p.isKing && ((p.color === 'w' && r === 7) || (p.color === 'b' && r === 0))) {
        val += 10;
      }
      score += p.color === perspective ? val : -val;
    }
  }
  return score;
}

function fastApplyCheckersMove(state: CheckersState, move: CheckersMove): CheckersState {
  const nextBoard = cloneCheckersBoard(state.board);
  const start = move.path[0];
  const end = move.path[move.path.length - 1];
  const piece = nextBoard[start.row][start.col]!;
  nextBoard[start.row][start.col] = null;
  for (const cap of move.captures) {
    nextBoard[cap.row][cap.col] = null;
  }
  nextBoard[end.row][end.col] = {
    color: piece.color,
    isKing: piece.isKing || move.becameKing || isPromoRow(end.row, piece.color),
  };
  return {
    ...state,
    board: nextBoard,
    turn: state.turn === 'w' ? 'b' : 'w',
  };
}

function checkersAlphaBeta(
  state: CheckersState,
  depth: number,
  alpha: number,
  beta: number,
  perspective: PlayerColor
): number {
  const legal = getLegalCheckersMoves(state, state.turn);
  const maximizing = state.turn === perspective;

  if (legal.length === 0) {
    return maximizing ? -100000 - depth : 100000 + depth;
  }

  if (depth === 0) {
    return evaluateCheckersBoard(state, perspective);
  }

  legal.sort((a, b) => b.captures.length - a.captures.length);

  if (maximizing) {
    let best = -Infinity;
    let a = alpha;
    for (const move of legal) {
      const next = fastApplyCheckersMove(state, move);
      const val = checkersAlphaBeta(next, depth - 1, a, beta, perspective);
      if (val > best) best = val;
      if (val > a) a = val;
      if (beta <= a) break;
    }
    return best;
  } else {
    let best = Infinity;
    let b = beta;
    for (const move of legal) {
      const next = fastApplyCheckersMove(state, move);
      const val = checkersAlphaBeta(next, depth - 1, alpha, b, perspective);
      if (val < best) best = val;
      if (val < b) b = val;
      if (b <= alpha) break;
    }
    return best;
  }
}

export function chooseCheckersAIMove(
  state: CheckersState,
  difficulty: Difficulty
): CheckersMove | null {
  const legal = getLegalCheckersMoves(state, state.turn);
  if (legal.length === 0) return null;

  const perspective = state.turn;
  const depth = difficulty === 'easy' ? 2 : difficulty === 'medium' ? 4 : 5;

  const scored = legal.map((move) => {
    const next = fastApplyCheckersMove(state, move);
    const score = checkersAlphaBeta(next, depth - 1, -Infinity, Infinity, perspective);
    return { move, score };
  });

  scored.sort((a, b) => b.score - a.score);

  if (difficulty === 'easy') {
    const topK = scored.slice(0, Math.min(3, scored.length));
    return topK[Math.floor(Math.random() * topK.length)].move;
  }

  if (difficulty === 'medium') {
    const best = scored[0].score;
    const nearBest = scored.filter((item) => item.score >= best - 12);
    return nearBest[Math.floor(Math.random() * nearBest.length)].move;
  }

  const best = scored[0].score;
  const tied = scored.filter((item) => item.score === best);
  return tied[Math.floor(Math.random() * tied.length)].move;
}
