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
  // Case A: Continuing an active multi-jump chain
  if (state.activeChain) {
    const current = state.activeChain.current;
    const movingPiece = state.board[current.row][current.col];
    if (!movingPiece) {
      return { nextState: state, wasCapture: false, becameKing: false, turnCompleted: false };
    }

    const chains = generateCaptureChainsFrom(
      state.board,
      current,
      movingPiece,
      state.activeChain.capturedSoFar,
      state.activeChain.becameKing
    );
    const matching = chains.filter((ch) => sameCoord(ch.path[1], to));
    if (matching.length === 0) {
      return { nextState: state, wasCapture: false, becameKing: false, turnCompleted: false };
    }

    const nextBoard = cloneCheckersBoard(state.board);
    const dr = Math.sign(to.row - current.row);
    const dc = Math.sign(to.col - current.col);
    let capturedNow: Coord | null = null;
    let r = current.row + dr;
    let c = current.col + dc;
    while (r !== to.row && c !== to.col) {
      if (nextBoard[r][c]) {
        capturedNow = { row: r, col: c };
        break;
      }
      r += dr;
      c += dc;
    }

    const promotesNow = !movingPiece.isKing && isPromoRow(to.row, movingPiece.color);
    const nextPiece: CheckersPiece = {
      color: movingPiece.color,
      isKing: movingPiece.isKing || promotesNow,
    };
    nextBoard[current.row][current.col] = null;
    nextBoard[to.row][to.col] = nextPiece;

    const nextCapturedSoFar = capturedNow
      ? [...state.activeChain.capturedSoFar, capturedNow]
      : [...state.activeChain.capturedSoFar];
    const nextSteps = [...state.activeChain.steps, to];
    const nextBecameKing = state.activeChain.becameKing || promotesNow;

    const furtherChains = generateCaptureChainsFrom(
      nextBoard,
      to,
      nextPiece,
      nextCapturedSoFar,
      nextBecameKing
    );

    if (furtherChains.length > 0) {
      return {
        nextState: {
          ...state,
          board: nextBoard,
          lastMove: { from: current, to },
          activeChain: {
            origin: state.activeChain.origin,
            current: to,
            steps: nextSteps,
            capturedSoFar: nextCapturedSoFar,
            becameKing: nextBecameKing,
          },
        },
        wasCapture: Boolean(capturedNow),
        becameKing: promotesNow,
        turnCompleted: false,
      };
    }

    // Multi-jump chain finished: remove all captured pieces & end turn
    for (const cap of nextCapturedSoFar) {
      nextBoard[cap.row][cap.col] = null;
    }

    const nextTurn: PlayerColor = state.turn === 'w' ? 'b' : 'w';
    const nextFullMove = state.turn === 'b' ? state.fullMoveNumber + 1 : state.fullMoveNumber;
    const capCount = nextCapturedSoFar.length;
    const notation = nextSteps.map(checkersCoordToAlgebraic).join('×');

    const record: MoveRecord = {
      moveNumber: state.fullMoveNumber,
      color: state.turn,
      notation,
      from: state.activeChain.origin,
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
      lastMove: { from: state.activeChain.origin, to },
      result: null,
      activeChain: null,
    };

    const oppLegal = getLegalCheckersMoves(finishedState, nextTurn);
    if (oppLegal.length === 0) {
      finishedState.result = {
        winner: state.turn,
        reason:
          state.turn === 'w'
            ? "Oq shashkalar g'alaba qozondi!"
            : "Qora shashkalar g'alaba qozondi!",
      };
    }

    return {
      nextState: finishedState,
      wasCapture: capCount > 0,
      becameKing: nextBecameKing,
      turnCompleted: true,
    };
  }

  // Case B: Starting a new move or capture chain
  const legalMoves = getLegalCheckersMoves(state, state.turn);
  const matchingMoves = legalMoves.filter(
    (m) => sameCoord(m.path[0], from) && sameCoord(m.path[1], to)
  );

  if (matchingMoves.length === 0) {
    return { nextState: state, wasCapture: false, becameKing: false, turnCompleted: false };
  }

  // Single-step move or single capture
  if (matchingMoves.length === 1 && matchingMoves[0].path.length === 2) {
    const nextState = applyCompleteCheckersMove(state, matchingMoves[0]);
    return {
      nextState,
      wasCapture: matchingMoves[0].captures.length > 0,
      becameKing: matchingMoves[0].becameKing,
      turnCompleted: true,
    };
  }

  // Multi-jump step 1: advance from -> to and start activeChain
  const nextBoard = cloneCheckersBoard(state.board);
  const movingPiece = nextBoard[from.row][from.col];
  if (!movingPiece) {
    return { nextState: state, wasCapture: false, becameKing: false, turnCompleted: false };
  }

  const dr = Math.sign(to.row - from.row);
  const dc = Math.sign(to.col - from.col);
  let capturedNow: Coord | null = null;
  let r = from.row + dr;
  let c = from.col + dc;
  while (r !== to.row && c !== to.col) {
    if (nextBoard[r][c]) {
      capturedNow = { row: r, col: c };
      break;
    }
    r += dr;
    c += dc;
  }

  const promotesNow = !movingPiece.isKing && isPromoRow(to.row, movingPiece.color);
  const nextPiece: CheckersPiece = {
    color: movingPiece.color,
    isKing: movingPiece.isKing || promotesNow,
  };
  nextBoard[from.row][from.col] = null;
  nextBoard[to.row][to.col] = nextPiece;

  const nextCapturedSoFar = capturedNow ? [capturedNow] : [];
  const furtherChains = capturedNow
    ? generateCaptureChainsFrom(nextBoard, to, nextPiece, nextCapturedSoFar, promotesNow)
    : [];

  if (furtherChains.length > 0) {
    return {
      nextState: {
        ...state,
        board: nextBoard,
        lastMove: { from, to },
        activeChain: {
          origin: from,
          current: to,
          steps: [from, to],
          capturedSoFar: nextCapturedSoFar,
          becameKing: promotesNow,
        },
      },
      wasCapture: Boolean(capturedNow),
      becameKing: promotesNow,
      turnCompleted: false,
    };
  }

  // Fallback complete move if no further jumps
  const complete = matchingMoves[0];
  const nextState = applyCompleteCheckersMove(state, complete);
  return {
    nextState,
    wasCapture: complete.captures.length > 0,
    becameKing: complete.becameKing,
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
        const advance = p.color === 'w' ? 7 - r : r;
        val += advance * 6;
      }
      if (r >= 2 && r <= 5 && c >= 2 && c <= 5) {
        val += 12;
      }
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

interface SearchContext {
  deadline: number;
  nodes: number;
  aborted: boolean;
}

function checkersAlphaBeta(
  state: CheckersState,
  depth: number,
  alpha: number,
  beta: number,
  perspective: PlayerColor,
  ctx: SearchContext
): number {
  ctx.nodes += 1;
  if ((ctx.nodes & 63) === 0 && Date.now() > ctx.deadline) {
    ctx.aborted = true;
    return evaluateCheckersBoard(state, perspective);
  }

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
      const val = checkersAlphaBeta(next, depth - 1, a, beta, perspective, ctx);
      if (val > best) best = val;
      if (val > a) a = val;
      if (beta <= a || ctx.aborted) break;
    }
    return best;
  } else {
    let best = Infinity;
    let b = beta;
    for (const move of legal) {
      const next = fastApplyCheckersMove(state, move);
      const val = checkersAlphaBeta(next, depth - 1, alpha, b, perspective, ctx);
      if (val < best) best = val;
      if (val < b) b = val;
      if (b <= alpha || ctx.aborted) break;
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
  if (legal.length === 1) return legal[0];

  const perspective = state.turn;
  const depth = difficulty === 'easy' ? 2 : difficulty === 'medium' ? 4 : 5;
  const budgetMs = difficulty === 'easy' ? 120 : difficulty === 'medium' ? 220 : 380;
  const ctx: SearchContext = {
    deadline: Date.now() + budgetMs,
    nodes: 0,
    aborted: false,
  };

  legal.sort((a, b) => b.captures.length - a.captures.length);

  const scored = legal.map((move) => {
    if (ctx.aborted) {
      return { move, score: evaluateCheckersBoard(fastApplyCheckersMove(state, move), perspective) };
    }
    const next = fastApplyCheckersMove(state, move);
    const score = checkersAlphaBeta(next, depth - 1, -Infinity, Infinity, perspective, ctx);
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
