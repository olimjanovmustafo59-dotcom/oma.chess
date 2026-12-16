import type { Coord, Difficulty, GameResult, MoveRecord, PlayerColor } from '../types/game.ts';

export type ChessPieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

export interface ChessPiece {
  type: ChessPieceType;
  color: PlayerColor;
}

export interface CastlingRights {
  wK: boolean;
  wQ: boolean;
  bK: boolean;
  bQ: boolean;
}

export interface ChessMove {
  from: Coord;
  to: Coord;
  piece: ChessPiece;
  captured?: ChessPiece;
  promotion?: ChessPieceType;
  isEnPassant?: boolean;
  isCastling?: 'K' | 'Q';
}

export interface ChessState {
  board: (ChessPiece | null)[][];
  turn: PlayerColor;
  castling: CastlingRights;
  enPassant: Coord | null;
  halfMoveClock: number;
  fullMoveNumber: number;
  history: MoveRecord[];
  capturedByWhite: ChessPieceType[];
  capturedByBlack: ChessPieceType[];
  positionCounts: Record<string, number>;
  inCheck: boolean;
  result: GameResult | null;
  lastMove: { from: Coord; to: Coord } | null;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

export function coordToAlgebraic(c: Coord): string {
  return `${FILES[c.col]}${8 - c.row}`;
}

export function cloneBoard(board: (ChessPiece | null)[][]): (ChessPiece | null)[][] {
  return board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

function getPositionKey(
  board: (ChessPiece | null)[][],
  turn: PlayerColor,
  castling: CastlingRights,
  enPassant: Coord | null
): string {
  const rows = board
    .map((r) =>
      r.map((p) => (p ? `${p.color}${p.type}` : '.')).join('')
    )
    .join('/');
  const cStr = `${castling.wK ? 'K' : ''}${castling.wQ ? 'Q' : ''}${castling.bK ? 'k' : ''}${castling.bQ ? 'q' : ''}`;
  const epStr = enPassant ? `${enPassant.row},${enPassant.col}` : '-';
  return `${rows}|${turn}|${cStr}|${epStr}`;
}

export function createInitialChessState(): ChessState {
  const backRank: ChessPieceType[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
  const board: (ChessPiece | null)[][] = Array.from({ length: 8 }, () =>
    Array<ChessPiece | null>(8).fill(null)
  );

  for (let c = 0; c < 8; c++) {
    board[0][c] = { type: backRank[c], color: 'b' };
    board[1][c] = { type: 'p', color: 'b' };
    board[6][c] = { type: 'p', color: 'w' };
    board[7][c] = { type: backRank[c], color: 'w' };
  }

  const castling: CastlingRights = { wK: true, wQ: true, bK: true, bQ: true };
  const initialKey = getPositionKey(board, 'w', castling, null);

  return {
    board,
    turn: 'w',
    castling,
    enPassant: null,
    halfMoveClock: 0,
    fullMoveNumber: 1,
    history: [],
    capturedByWhite: [],
    capturedByBlack: [],
    positionCounts: { [initialKey]: 1 },
    inCheck: false,
    result: null,
    lastMove: null,
  };
}

export function findKing(board: (ChessPiece | null)[][], color: PlayerColor): Coord | null {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.color === color && p.type === 'k') {
        return { row: r, col: c };
      }
    }
  }
  return null;
}

export function isSquareAttacked(
  board: (ChessPiece | null)[][],
  target: Coord,
  byColor: PlayerColor
): boolean {
  const { row, col } = target;

  // Pawn attacks
  const pawnDir = byColor === 'w' ? 1 : -1;
  for (const dc of [-1, 1]) {
    const pr = row + pawnDir;
    const pc = col + dc;
    if (pr >= 0 && pr < 8 && pc >= 0 && pc < 8) {
      const p = board[pr][pc];
      if (p && p.color === byColor && p.type === 'p') return true;
    }
  }

  // Knight attacks
  const knightOffsets = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2], [1, 2], [2, -1], [2, 1],
  ];
  for (const [dr, dc] of knightOffsets) {
    const nr = row + dr;
    const nc = col + dc;
    if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
      const p = board[nr][nc];
      if (p && p.color === byColor && p.type === 'n') return true;
    }
  }

  // King attacks
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const kr = row + dr;
      const kc = col + dc;
      if (kr >= 0 && kr < 8 && kc >= 0 && kc < 8) {
        const p = board[kr][kc];
        if (p && p.color === byColor && p.type === 'k') return true;
      }
    }
  }

  // Orthogonal rays (Rook / Queen)
  const orthoDirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (const [dr, dc] of orthoDirs) {
    let r = row + dr;
    let c = col + dc;
    while (r >= 0 && r < 8 && c >= 0 && c < 8) {
      const p = board[r][c];
      if (p) {
        if (p.color === byColor && (p.type === 'r' || p.type === 'q')) return true;
        break;
      }
      r += dr;
      c += dc;
    }
  }

  // Diagonal rays (Bishop / Queen)
  const diagDirs = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  for (const [dr, dc] of diagDirs) {
    let r = row + dr;
    let c = col + dc;
    while (r >= 0 && r < 8 && c >= 0 && c < 8) {
      const p = board[r][c];
      if (p) {
        if (p.color === byColor && (p.type === 'b' || p.type === 'q')) return true;
        break;
      }
      r += dr;
      c += dc;
    }
  }

  return false;
}

function generatePseudoMoves(state: ChessState, color: PlayerColor): ChessMove[] {
  const moves: ChessMove[] = [];
  const { board, castling, enPassant } = state;
  const enemy: PlayerColor = color === 'w' ? 'b' : 'w';

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece || piece.color !== color) continue;
      const from = { row: r, col: c };

      if (piece.type === 'p') {
        const dir = color === 'w' ? -1 : 1;
        const startRow = color === 'w' ? 6 : 1;
        const promoRow = color === 'w' ? 0 : 7;

        const oneStep = r + dir;
        if (oneStep >= 0 && oneStep < 8 && !board[oneStep][c]) {
          if (oneStep === promoRow) {
            for (const promo of ['q', 'r', 'b', 'n'] as ChessPieceType[]) {
              moves.push({ from, to: { row: oneStep, col: c }, piece, promotion: promo });
            }
          } else {
            moves.push({ from, to: { row: oneStep, col: c }, piece });
            const twoStep = r + 2 * dir;
            if (r === startRow && !board[twoStep][c]) {
              moves.push({ from, to: { row: twoStep, col: c }, piece });
            }
          }
        }

        // Captures
        for (const dc of [-1, 1]) {
          const nc = c + dc;
          if (nc < 0 || nc >= 8 || oneStep < 0 || oneStep >= 8) continue;
          const target = board[oneStep][nc];
          if (target && target.color === enemy) {
            if (oneStep === promoRow) {
              for (const promo of ['q', 'r', 'b', 'n'] as ChessPieceType[]) {
                moves.push({
                  from,
                  to: { row: oneStep, col: nc },
                  piece,
                  captured: target,
                  promotion: promo,
                });
              }
            } else {
              moves.push({
                from,
                to: { row: oneStep, col: nc },
                piece,
                captured: target,
              });
            }
          } else if (enPassant && enPassant.row === oneStep && enPassant.col === nc) {
            const epPawn = board[r][nc];
            if (epPawn && epPawn.color === enemy && epPawn.type === 'p') {
              moves.push({
                from,
                to: { row: oneStep, col: nc },
                piece,
                captured: epPawn,
                isEnPassant: true,
              });
            }
          }
        }
      } else if (piece.type === 'n') {
        const offsets = [
          [-2, -1], [-2, 1], [-1, -2], [-1, 2],
          [1, -2], [1, 2], [2, -1], [2, 1],
        ];
        for (const [dr, dc] of offsets) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr < 0 || nr >= 8 || nc < 0 || nc >= 8) continue;
          const target = board[nr][nc];
          if (!target || target.color === enemy) {
            moves.push({ from, to: { row: nr, col: nc }, piece, captured: target ?? undefined });
          }
        }
      } else if (piece.type === 'b' || piece.type === 'r' || piece.type === 'q') {
        const dirs: number[][] = [];
        if (piece.type === 'b' || piece.type === 'q') {
          dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
        }
        if (piece.type === 'r' || piece.type === 'q') {
          dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
        }
        for (const [dr, dc] of dirs) {
          let nr = r + dr;
          let nc = c + dc;
          while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
            const target = board[nr][nc];
            if (!target) {
              moves.push({ from, to: { row: nr, col: nc }, piece });
            } else {
              if (target.color === enemy) {
                moves.push({ from, to: { row: nr, col: nc }, piece, captured: target });
              }
              break;
            }
            nr += dr;
            nc += dc;
          }
        }
      } else if (piece.type === 'k') {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (dr === 0 && dc === 0) continue;
            const nr = r + dr;
            const nc = c + dc;
            if (nr < 0 || nr >= 8 || nc < 0 || nc >= 8) continue;
            const target = board[nr][nc];
            if (!target || target.color === enemy) {
              moves.push({ from, to: { row: nr, col: nc }, piece, captured: target ?? undefined });
            }
          }
        }

        // Castling
        const homeRow = color === 'w' ? 7 : 0;
        if (r === homeRow && c === 4 && !isSquareAttacked(board, from, enemy)) {
          const canK = color === 'w' ? castling.wK : castling.bK;
          const canQ = color === 'w' ? castling.wQ : castling.bQ;

          if (
            canK &&
            !board[homeRow][5] &&
            !board[homeRow][6] &&
            board[homeRow][7]?.type === 'r' &&
            board[homeRow][7]?.color === color &&
            !isSquareAttacked(board, { row: homeRow, col: 5 }, enemy) &&
            !isSquareAttacked(board, { row: homeRow, col: 6 }, enemy)
          ) {
            moves.push({
              from,
              to: { row: homeRow, col: 6 },
              piece,
              isCastling: 'K',
            });
          }

          if (
            canQ &&
            !board[homeRow][3] &&
            !board[homeRow][2] &&
            !board[homeRow][1] &&
            board[homeRow][0]?.type === 'r' &&
            board[homeRow][0]?.color === color &&
            !isSquareAttacked(board, { row: homeRow, col: 3 }, enemy) &&
            !isSquareAttacked(board, { row: homeRow, col: 2 }, enemy)
          ) {
            moves.push({
              from,
              to: { row: homeRow, col: 2 },
              piece,
              isCastling: 'Q',
            });
          }
        }
      }
    }
  }

  return moves;
}

function applyMoveToBoard(board: (ChessPiece | null)[][], move: ChessMove): (ChessPiece | null)[][] {
  const next = cloneBoard(board);
  const movedPiece: ChessPiece = move.promotion
    ? { type: move.promotion, color: move.piece.color }
    : { ...move.piece };

  next[move.from.row][move.from.col] = null;
  next[move.to.row][move.to.col] = movedPiece;

  if (move.isEnPassant) {
    next[move.from.row][move.to.col] = null;
  }

  if (move.isCastling === 'K') {
    const r = move.from.row;
    next[r][5] = next[r][7];
    next[r][7] = null;
  } else if (move.isCastling === 'Q') {
    const r = move.from.row;
    next[r][3] = next[r][0];
    next[r][0] = null;
  }

  return next;
}

export function getLegalChessMoves(state: ChessState, color: PlayerColor = state.turn): ChessMove[] {
  const pseudo = generatePseudoMoves(state, color);
  const enemy: PlayerColor = color === 'w' ? 'b' : 'w';
  return pseudo.filter((move) => {
    const nextBoard = applyMoveToBoard(state.board, move);
    const kingPos = findKing(nextBoard, color);
    if (!kingPos) return false;
    return !isSquareAttacked(nextBoard, kingPos, enemy);
  });
}

function hasInsufficientMaterial(board: (ChessPiece | null)[][]): boolean {
  const pieces: { type: ChessPieceType; color: PlayerColor; squareColor: number }[] = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.type !== 'k') {
        pieces.push({ type: p.type, color: p.color, squareColor: (r + c) % 2 });
      }
    }
  }
  if (pieces.length === 0) return true;
  if (pieces.length === 1 && (pieces[0].type === 'b' || pieces[0].type === 'n')) return true;
  if (
    pieces.length === 2 &&
    pieces[0].type === 'b' &&
    pieces[1].type === 'b' &&
    pieces[0].color !== pieces[1].color &&
    pieces[0].squareColor === pieces[1].squareColor
  ) {
    return true;
  }
  return false;
}

function buildSan(
  state: ChessState,
  move: ChessMove,
  allLegalMoves: ChessMove[],
  givesCheck: boolean,
  isCheckmate: boolean
): string {
  if (move.isCastling === 'K') {
    return `O-O${isCheckmate ? '#' : givesCheck ? '+' : ''}`;
  }
  if (move.isCastling === 'Q') {
    return `O-O-O${isCheckmate ? '#' : givesCheck ? '+' : ''}`;
  }

  let san = '';
  if (move.piece.type === 'p') {
    if (move.captured) {
      san += `${FILES[move.from.col]}x`;
    }
  } else {
    san += move.piece.type.toUpperCase();
    const ambiguous = allLegalMoves.filter(
      (m) =>
        m.piece.type === move.piece.type &&
        m.to.row === move.to.row &&
        m.to.col === move.to.col &&
        (m.from.row !== move.from.row || m.from.col !== move.from.col)
    );
    if (ambiguous.length > 0) {
      const sameFile = ambiguous.some((m) => m.from.col === move.from.col);
      const sameRank = ambiguous.some((m) => m.from.row === move.from.row);
      if (!sameFile) {
        san += FILES[move.from.col];
      } else if (!sameRank) {
        san += String(8 - move.from.row);
      } else {
        san += coordToAlgebraic(move.from);
      }
    }
    if (move.captured) san += 'x';
  }

  san += coordToAlgebraic(move.to);
  if (move.promotion) san += `=${move.promotion.toUpperCase()}`;
  if (isCheckmate) san += '#';
  else if (givesCheck) san += '+';

  return san;
}

export function applyChessMove(state: ChessState, move: ChessMove): ChessState {
  const allLegal = getLegalChessMoves(state, state.turn);
  const nextBoard = applyMoveToBoard(state.board, move);
  const nextTurn: PlayerColor = state.turn === 'w' ? 'b' : 'w';

  const nextCastling: CastlingRights = { ...state.castling };
  if (move.piece.type === 'k') {
    if (move.piece.color === 'w') {
      nextCastling.wK = false;
      nextCastling.wQ = false;
    } else {
      nextCastling.bK = false;
      nextCastling.bQ = false;
    }
  }
  if (move.piece.type === 'r') {
    if (move.from.row === 7 && move.from.col === 7) nextCastling.wK = false;
    if (move.from.row === 7 && move.from.col === 0) nextCastling.wQ = false;
    if (move.from.row === 0 && move.from.col === 7) nextCastling.bK = false;
    if (move.from.row === 0 && move.from.col === 0) nextCastling.bQ = false;
  }
  if (move.captured?.type === 'r') {
    if (move.to.row === 7 && move.to.col === 7) nextCastling.wK = false;
    if (move.to.row === 7 && move.to.col === 0) nextCastling.wQ = false;
    if (move.to.row === 0 && move.to.col === 7) nextCastling.bK = false;
    if (move.to.row === 0 && move.to.col === 0) nextCastling.bQ = false;
  }

  let nextEnPassant: Coord | null = null;
  if (move.piece.type === 'p' && Math.abs(move.to.row - move.from.row) === 2) {
    nextEnPassant = {
      row: (move.from.row + move.to.row) / 2,
      col: move.from.col,
    };
  }

  const nextHalfMoveClock =
    move.piece.type === 'p' || move.captured ? 0 : state.halfMoveClock + 1;
  const nextFullMoveNumber =
    state.turn === 'b' ? state.fullMoveNumber + 1 : state.fullMoveNumber;

  const capturedByWhite = [...state.capturedByWhite];
  const capturedByBlack = [...state.capturedByBlack];
  if (move.captured) {
    if (state.turn === 'w') capturedByWhite.push(move.captured.type);
    else capturedByBlack.push(move.captured.type);
  }

  const posKey = getPositionKey(nextBoard, nextTurn, nextCastling, nextEnPassant);
  const nextCounts = { ...state.positionCounts };
  nextCounts[posKey] = (nextCounts[posKey] ?? 0) + 1;

  const oppKingPos = findKing(nextBoard, nextTurn);
  const oppInCheck = oppKingPos ? isSquareAttacked(nextBoard, oppKingPos, state.turn) : false;

  const tempNextState: ChessState = {
    board: nextBoard,
    turn: nextTurn,
    castling: nextCastling,
    enPassant: nextEnPassant,
    halfMoveClock: nextHalfMoveClock,
    fullMoveNumber: nextFullMoveNumber,
    history: state.history,
    capturedByWhite,
    capturedByBlack,
    positionCounts: nextCounts,
    inCheck: oppInCheck,
    result: null,
    lastMove: { from: move.from, to: move.to },
  };

  const oppLegalMoves = getLegalChessMoves(tempNextState, nextTurn);
  let result: GameResult | null = null;
  let isCheckmate = false;

  if (oppLegalMoves.length === 0) {
    if (oppInCheck) {
      isCheckmate = true;
      result = {
        winner: state.turn,
        reason: state.turn === 'w' ? 'Mot! Oqlar g\'alaba qozondi' : 'Mot! Qoralar g\'alaba qozondi',
      };
    } else {
      result = {
        winner: 'draw',
        reason: 'Pat! Yurish qolmadi — durang',
      };
    }
  } else if (nextCounts[posKey] >= 3) {
    result = {
      winner: 'draw',
      reason: 'Uch marta takrorlanish — durang',
    };
  } else if (nextHalfMoveClock >= 100) {
    result = {
      winner: 'draw',
      reason: '50 yurish qoidasi — durang',
    };
  } else if (hasInsufficientMaterial(nextBoard)) {
    result = {
      winner: 'draw',
      reason: 'Mot qilish uchun dona yetarli emas — durang',
    };
  }

  const san = buildSan(state, move, allLegal, oppInCheck, isCheckmate);
  const record: MoveRecord = {
    moveNumber: state.fullMoveNumber,
    color: state.turn,
    notation: san,
    from: move.from,
    to: move.to,
    isCapture: Boolean(move.captured),
  };

  return {
    ...tempNextState,
    history: [...state.history, record],
    result,
  };
}

// --- Chess AI Evaluation & Search ---

const PIECE_VALUES: Record<ChessPieceType, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

const PAWN_PST = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [50, 50, 50, 50, 50, 50, 50, 50],
  [10, 10, 20, 30, 30, 20, 10, 10],
  [5, 5, 10, 25, 25, 10, 5, 5],
  [0, 0, 0, 22, 22, 0, 0, 0],
  [5, -5, -10, 0, 0, -10, -5, 5],
  [5, 10, 10, -20, -20, 10, 10, 5],
  [0, 0, 0, 0, 0, 0, 0, 0],
];

const KNIGHT_PST = [
  [-50, -40, -30, -30, -30, -30, -40, -50],
  [-40, -20, 0, 0, 0, 0, -20, -40],
  [-30, 0, 10, 15, 15, 10, 0, -30],
  [-30, 5, 15, 20, 20, 15, 5, -30],
  [-30, 0, 15, 20, 20, 15, 0, -30],
  [-30, 5, 10, 15, 15, 10, 5, -30],
  [-40, -20, 0, 5, 5, 0, -20, -40],
  [-50, -40, -30, -30, -30, -30, -40, -50],
];

const BISHOP_PST = [
  [-20, -10, -10, -10, -10, -10, -10, -20],
  [-10, 0, 0, 0, 0, 0, 0, -10],
  [-10, 0, 5, 10, 10, 5, 0, -10],
  [-10, 5, 5, 10, 10, 5, 5, -10],
  [-10, 0, 10, 10, 10, 10, 0, -10],
  [-10, 10, 10, 10, 10, 10, 10, -10],
  [-10, 5, 0, 0, 0, 0, 5, -10],
  [-20, -10, -10, -10, -10, -10, -10, -20],
];

const ROOK_PST = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [5, 10, 10, 10, 10, 10, 10, 5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [0, 0, 0, 5, 5, 0, 0, 0],
];

const QUEEN_PST = [
  [-20, -10, -10, -5, -5, -10, -10, -20],
  [-10, 0, 0, 0, 0, 0, 0, -10],
  [-10, 0, 5, 5, 5, 5, 0, -10],
  [-5, 0, 5, 5, 5, 5, 0, -5],
  [0, 0, 5, 5, 5, 5, 0, -5],
  [-10, 5, 5, 5, 5, 5, 0, -10],
  [-10, 0, 5, 0, 0, 0, 0, -10],
  [-20, -10, -10, -5, -5, -10, -10, -20],
];

const KING_PST = [
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-20, -30, -30, -40, -40, -30, -30, -20],
  [-10, -20, -20, -20, -20, -20, -20, -10],
  [20, 20, 0, 0, 0, 0, 20, 20],
  [20, 30, 10, 0, 0, 10, 30, 20],
];

function getPstValue(type: ChessPieceType, r: number, c: number, color: PlayerColor): number {
  const row = color === 'w' ? r : 7 - r;
  switch (type) {
    case 'p':
      return PAWN_PST[row][c];
    case 'n':
      return KNIGHT_PST[row][c];
    case 'b':
      return BISHOP_PST[row][c];
    case 'r':
      return ROOK_PST[row][c];
    case 'q':
      return QUEEN_PST[row][c];
    case 'k':
      return KING_PST[row][c];
  }
}

function evaluateBoard(board: (ChessPiece | null)[][], perspective: PlayerColor): number {
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      const val = PIECE_VALUES[p.type] + getPstValue(p.type, r, c, p.color);
      score += p.color === perspective ? val : -val;
    }
  }
  return score;
}

function scoreMoveHeuristic(m: ChessMove): number {
  let s = 0;
  if (m.captured) {
    s += 10 * PIECE_VALUES[m.captured.type] - PIECE_VALUES[m.piece.type];
  }
  if (m.promotion) {
    s += PIECE_VALUES[m.promotion];
  }
  if (m.isCastling) s += 60;
  return s;
}

function fastApplyMove(state: ChessState, move: ChessMove): ChessState {
  const nextBoard = applyMoveToBoard(state.board, move);
  const nextTurn: PlayerColor = state.turn === 'w' ? 'b' : 'w';
  const nextCastling: CastlingRights = { ...state.castling };
  if (move.piece.type === 'k') {
    if (move.piece.color === 'w') {
      nextCastling.wK = false;
      nextCastling.wQ = false;
    } else {
      nextCastling.bK = false;
      nextCastling.bQ = false;
    }
  }
  if (move.piece.type === 'r') {
    if (move.from.row === 7 && move.from.col === 7) nextCastling.wK = false;
    if (move.from.row === 7 && move.from.col === 0) nextCastling.wQ = false;
    if (move.from.row === 0 && move.from.col === 7) nextCastling.bK = false;
    if (move.from.row === 0 && move.from.col === 0) nextCastling.bQ = false;
  }
  if (move.captured?.type === 'r') {
    if (move.to.row === 7 && move.to.col === 7) nextCastling.wK = false;
    if (move.to.row === 7 && move.to.col === 0) nextCastling.wQ = false;
    if (move.to.row === 0 && move.to.col === 7) nextCastling.bK = false;
    if (move.to.row === 0 && move.to.col === 0) nextCastling.bQ = false;
  }
  let nextEnPassant: Coord | null = null;
  if (move.piece.type === 'p' && Math.abs(move.to.row - move.from.row) === 2) {
    nextEnPassant = { row: (move.from.row + move.to.row) / 2, col: move.from.col };
  }
  return {
    ...state,
    board: nextBoard,
    turn: nextTurn,
    castling: nextCastling,
    enPassant: nextEnPassant,
  };
}

interface ChessSearchContext {
  deadline: number;
  nodes: number;
  aborted: boolean;
}

function quiesce(
  state: ChessState,
  alpha: number,
  beta: number,
  perspective: PlayerColor,
  qDepth: number,
  ctx: ChessSearchContext
): number {
  ctx.nodes += 1;
  if ((ctx.nodes & 63) === 0 && Date.now() > ctx.deadline) {
    ctx.aborted = true;
    return evaluateBoard(state.board, perspective);
  }

  const standPat = evaluateBoard(state.board, perspective);
  const maximizing = state.turn === perspective;

  if (qDepth <= 0) return standPat;

  if (maximizing) {
    if (standPat >= beta) return beta;
    let a = Math.max(alpha, standPat);
    const captures = getLegalChessMoves(state, state.turn)
      .filter((m) => m.captured || m.promotion)
      .sort((x, y) => scoreMoveHeuristic(y) - scoreMoveHeuristic(x));
    for (const move of captures) {
      const next = fastApplyMove(state, move);
      const score = quiesce(next, a, beta, perspective, qDepth - 1, ctx);
      if (score >= beta) return beta;
      if (score > a) a = score;
      if (ctx.aborted) break;
    }
    return a;
  } else {
    if (standPat <= alpha) return alpha;
    let b = Math.min(beta, standPat);
    const captures = getLegalChessMoves(state, state.turn)
      .filter((m) => m.captured || m.promotion)
      .sort((x, y) => scoreMoveHeuristic(y) - scoreMoveHeuristic(x));
    for (const move of captures) {
      const next = fastApplyMove(state, move);
      const score = quiesce(next, alpha, b, perspective, qDepth - 1, ctx);
      if (score <= alpha) return alpha;
      if (score < b) b = score;
      if (ctx.aborted) break;
    }
    return b;
  }
}

function alphaBeta(
  state: ChessState,
  depth: number,
  alpha: number,
  beta: number,
  perspective: PlayerColor,
  useQuiescence: boolean,
  ctx: ChessSearchContext
): number {
  ctx.nodes += 1;
  if ((ctx.nodes & 63) === 0 && Date.now() > ctx.deadline) {
    ctx.aborted = true;
    return evaluateBoard(state.board, perspective);
  }

  const legalMoves = getLegalChessMoves(state, state.turn);
  const maximizing = state.turn === perspective;

  if (legalMoves.length === 0) {
    const kingPos = findKing(state.board, state.turn);
    const enemy: PlayerColor = state.turn === 'w' ? 'b' : 'w';
    const inCheck = kingPos ? isSquareAttacked(state.board, kingPos, enemy) : false;
    if (inCheck) {
      return maximizing ? -100000 - depth : 100000 + depth;
    }
    return 0;
  }

  if (depth === 0) {
    return useQuiescence
      ? quiesce(state, alpha, beta, perspective, 2, ctx)
      : evaluateBoard(state.board, perspective);
  }

  legalMoves.sort((a, b) => scoreMoveHeuristic(b) - scoreMoveHeuristic(a));

  if (maximizing) {
    let maxEval = -Infinity;
    let a = alpha;
    for (const move of legalMoves) {
      const next = fastApplyMove(state, move);
      const val = alphaBeta(next, depth - 1, a, beta, perspective, useQuiescence, ctx);
      if (val > maxEval) maxEval = val;
      if (val > a) a = val;
      if (beta <= a || ctx.aborted) break;
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    let b = beta;
    for (const move of legalMoves) {
      const next = fastApplyMove(state, move);
      const val = alphaBeta(next, depth - 1, alpha, b, perspective, useQuiescence, ctx);
      if (val < minEval) minEval = val;
      if (val < b) b = val;
      if (b <= alpha || ctx.aborted) break;
    }
    return minEval;
  }
}

export function chooseChessAIMove(state: ChessState, difficulty: Difficulty): ChessMove | null {
  const legalMoves = getLegalChessMoves(state, state.turn);
  if (legalMoves.length === 0) return null;
  if (legalMoves.length === 1) return legalMoves[0];

  const perspective = state.turn;
  const depth = difficulty === 'easy' ? 1 : difficulty === 'medium' ? 2 : 3;
  const useQuiescence = difficulty === 'hard';
  const budgetMs = difficulty === 'easy' ? 100 : difficulty === 'medium' ? 220 : 420;
  const ctx: ChessSearchContext = {
    deadline: Date.now() + budgetMs,
    nodes: 0,
    aborted: false,
  };

  legalMoves.sort((a, b) => scoreMoveHeuristic(b) - scoreMoveHeuristic(a));

  const scored: { move: ChessMove; score: number }[] = [];
  let rootAlpha = -Infinity;

  for (const move of legalMoves) {
    const next = fastApplyMove(state, move);
    if (ctx.aborted) {
      scored.push({ move, score: evaluateBoard(next.board, perspective) });
      continue;
    }
    // In easy/medium we keep full window on root so near-best randomization has accurate scores;
    // in hard mode we propagate rootAlpha - 1 for fast pruning while keeping ties.
    const alphaWindow = difficulty === 'hard' && rootAlpha > -Infinity ? rootAlpha - 1 : -Infinity;
    const score = alphaBeta(
      next,
      depth - 1,
      alphaWindow,
      Infinity,
      perspective,
      useQuiescence,
      ctx
    );
    if (score > rootAlpha) rootAlpha = score;
    scored.push({ move, score });
  }

  scored.sort((a, b) => b.score - a.score);

  if (difficulty === 'easy') {
    const topK = scored.slice(0, Math.min(3, scored.length));
    return topK[Math.floor(Math.random() * topK.length)].move;
  }

  if (difficulty === 'medium') {
    const bestScore = scored[0].score;
    const nearBest = scored.filter((item) => item.score >= bestScore - 18);
    return nearBest[Math.floor(Math.random() * nearBest.length)].move;
  }

  const bestScore = scored[0].score;
  const tied = scored.filter((item) => item.score === bestScore);
  return tied[Math.floor(Math.random() * tied.length)].move;
}

export function getChessMaterialDiff(state: ChessState): { whiteAdv: number } {
  const valMap: Record<ChessPieceType, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  let w = 0;
  let b = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = state.board[r][c];
      if (!p) continue;
      if (p.color === 'w') w += valMap[p.type];
      else b += valMap[p.type];
    }
  }
  return { whiteAdv: w - b };
}
