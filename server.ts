import http from 'http';
import path from 'path';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import {
  applyChessMove,
  createInitialChessState,
  getLegalChessMoves,
} from './src/games/chessEngine.ts';
import type { ChessPieceType, ChessState } from './src/games/chessEngine.ts';
import {
  createInitialCheckersState,
  getInteractiveCheckersTargets,
  stepInteractiveCheckers,
} from './src/games/checkersEngine.ts';
import type { CheckersState } from './src/games/checkersEngine.ts';
import type {
  ChatMessage,
  Coord,
  GameResult,
  GameType,
  OnlinePlayerInfo,
  PlayerColor,
  PublicRoomSummary,
  SideChoice,
  SoundCue,
  TimeControlSeconds,
} from './src/types/game.ts';

interface PlayerSeat {
  clientId: string;
  name: string;
  ws: WebSocket | null;
  connected: boolean;
  disconnectedAt: number | null;
}

interface Room {
  roomId: string;
  gameType: GameType;
  isPublic: boolean;
  timeControl: TimeControlSeconds;
  createdAt: number;
  white: PlayerSeat | null;
  black: PlayerSeat | null;
  chessState: ChessState | null;
  checkersState: CheckersState | null;
  whiteTimeMs: number;
  blackTimeMs: number;
  lastClockTickAt: number | null;
  result: GameResult | null;
  drawOfferFrom: PlayerColor | null;
  rematchVotes: { w: boolean; b: boolean };
  chat: ChatMessage[];
}

interface ClientMeta {
  clientId: string;
  roomId: string | null;
  inLobby: boolean;
}

const PORT = Number(process.env.PORT) || 3000;
const rooms = new Map<string, Room>();
const clientMetaMap = new Map<WebSocket, ClientMeta>();

function generateRoomId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  if (rooms.has(code)) return generateRoomId();
  return code;
}

function sendJson(ws: WebSocket | null, payload: unknown) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify(payload));
}

function getPublicLobbyList(): PublicRoomSummary[] {
  const list: PublicRoomSummary[] = [];
  for (const room of rooms.values()) {
    if (!room.isPublic || room.result) continue;
    if (room.white && room.black) continue;
    const host = room.white ?? room.black;
    if (!host || !host.connected) continue;
    const hostColor: PlayerColor = room.white ? 'w' : 'b';
    list.push({
      roomId: room.roomId,
      gameType: room.gameType,
      hostName: host.name,
      hostColor,
      timeControl: room.timeControl,
      createdAt: room.createdAt,
    });
  }
  return list.sort((a, b) => b.createdAt - a.createdAt);
}

function broadcastLobby() {
  const summary = getPublicLobbyList();
  for (const [ws, meta] of clientMetaMap.entries()) {
    if (meta.inLobby) {
      sendJson(ws, { type: 'lobby:update', rooms: summary });
    }
  }
}

function getActiveTurn(room: Room): PlayerColor {
  if (room.gameType === 'chess' && room.chessState) {
    return room.chessState.turn;
  }
  if (room.gameType === 'checkers' && room.checkersState) {
    return room.checkersState.turn;
  }
  return 'w';
}

function syncRoomClock(room: Room) {
  if (room.timeControl === 0 || room.result || !room.white || !room.black) {
    room.lastClockTickAt = null;
    return;
  }
  const now = Date.now();
  if (room.lastClockTickAt === null) {
    room.lastClockTickAt = now;
    return;
  }
  const elapsed = now - room.lastClockTickAt;
  room.lastClockTickAt = now;
  const turn = getActiveTurn(room);
  if (turn === 'w') {
    room.whiteTimeMs = Math.max(0, room.whiteTimeMs - elapsed);
    if (room.whiteTimeMs <= 0) {
      room.result = {
        winner: 'b',
        reason: "Oqlarning vaqti tugadi — Qoralar g'alaba qozondi",
      };
    }
  } else {
    room.blackTimeMs = Math.max(0, room.blackTimeMs - elapsed);
    if (room.blackTimeMs <= 0) {
      room.result = {
        winner: 'w',
        reason: "Qoralarning vaqti tugadi — Oqlar g'alaba qozondi",
      };
    }
  }
}

function buildRoomStatePayload(room: Room, soundCue: SoundCue = null) {
  const whiteInfo: OnlinePlayerInfo | null = room.white
    ? { name: room.white.name, connected: room.white.connected }
    : null;
  const blackInfo: OnlinePlayerInfo | null = room.black
    ? { name: room.black.name, connected: room.black.connected }
    : null;

  return {
    type: 'room:state',
    roomId: room.roomId,
    gameType: room.gameType,
    isPublic: room.isPublic,
    timeControl: room.timeControl,
    white: whiteInfo,
    black: blackInfo,
    chessState: room.chessState,
    checkersState: room.checkersState,
    whiteTimeSec: Math.ceil(room.whiteTimeMs / 1000),
    blackTimeSec: Math.ceil(room.blackTimeMs / 1000),
    result: room.result,
    drawOfferFrom: room.drawOfferFrom,
    rematchVotes: room.rematchVotes,
    chat: room.chat,
    soundCue,
  };
}

function broadcastRoomState(room: Room, soundCue: SoundCue = null) {
  const payload = buildRoomStatePayload(room, soundCue);
  sendJson(room.white?.ws ?? null, payload);
  sendJson(room.black?.ws ?? null, payload);
}

function findSeatByClientId(room: Room, clientId: string): PlayerColor | null {
  if (room.white?.clientId === clientId) return 'w';
  if (room.black?.clientId === clientId) return 'b';
  return null;
}

function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') return "O'yinchi";
  const trimmed = raw.trim().slice(0, 20);
  return trimmed || "O'yinchi";
}

function createFreshRoomState(room: Room) {
  room.chessState = room.gameType === 'chess' ? createInitialChessState() : null;
  room.checkersState = room.gameType === 'checkers' ? createInitialCheckersState() : null;
  room.whiteTimeMs = room.timeControl * 1000;
  room.blackTimeMs = room.timeControl * 1000;
  room.lastClockTickAt = room.white && room.black && room.timeControl > 0 ? Date.now() : null;
  room.result = null;
  room.drawOfferFrom = null;
  room.rematchVotes = { w: false, b: false };
}

async function startServer() {
  const app = express();
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws: WebSocket) => {
    const meta: ClientMeta = {
      clientId: '',
      roomId: null,
      inLobby: false,
    };
    clientMetaMap.set(ws, meta);

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = msg.type;

      if (type === 'client:hello') {
        if (typeof msg.clientId === 'string' && msg.clientId.length > 0) {
          meta.clientId = msg.clientId;
        }
        return;
      }

      if (type === 'lobby:subscribe') {
        meta.inLobby = true;
        sendJson(ws, { type: 'lobby:update', rooms: getPublicLobbyList() });
        return;
      }

      if (type === 'lobby:unsubscribe') {
        meta.inLobby = false;
        return;
      }

      if (type === 'room:create') {
        const clientId = typeof msg.clientId === 'string' ? msg.clientId : meta.clientId;
        if (!clientId) return;
        meta.clientId = clientId;

        const gameType: GameType = msg.gameType === 'checkers' ? 'checkers' : 'chess';
        const isPublic = Boolean(msg.isPublic);
        const allowedTimes: TimeControlSeconds[] = [0, 180, 300, 600, 900, 1800];
        const rawTime = Number(msg.timeControl);
        const timeControl: TimeControlSeconds = allowedTimes.includes(rawTime as TimeControlSeconds)
          ? (rawTime as TimeControlSeconds)
          : 600;
        const sideChoice: SideChoice =
          msg.sideChoice === 'w' || msg.sideChoice === 'b' ? msg.sideChoice : 'random';
        const assignedColor: PlayerColor =
          sideChoice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : sideChoice;

        const seat: PlayerSeat = {
          clientId,
          name: sanitizeName(msg.playerName),
          ws,
          connected: true,
          disconnectedAt: null,
        };

        const roomId = generateRoomId();
        const room: Room = {
          roomId,
          gameType,
          isPublic,
          timeControl,
          createdAt: Date.now(),
          white: assignedColor === 'w' ? seat : null,
          black: assignedColor === 'b' ? seat : null,
          chessState: null,
          checkersState: null,
          whiteTimeMs: timeControl * 1000,
          blackTimeMs: timeControl * 1000,
          lastClockTickAt: null,
          result: null,
          drawOfferFrom: null,
          rematchVotes: { w: false, b: false },
          chat: [],
        };
        createFreshRoomState(room);
        rooms.set(roomId, room);
        meta.roomId = roomId;
        meta.inLobby = false;

        sendJson(ws, {
          type: 'room:joined',
          roomId,
          myColor: assignedColor,
        });
        broadcastRoomState(room);
        if (isPublic) broadcastLobby();
        return;
      }

      if (type === 'room:join') {
        const clientId = typeof msg.clientId === 'string' ? msg.clientId : meta.clientId;
        const rawRoomId = typeof msg.roomId === 'string' ? msg.roomId.trim().toUpperCase() : '';
        if (!clientId || !rawRoomId) {
          sendJson(ws, { type: 'room:error', message: 'Xona kodini kiriting' });
          return;
        }
        meta.clientId = clientId;

        const room = rooms.get(rawRoomId);
        if (!room) {
          sendJson(ws, { type: 'room:error', message: 'Bunday xona topilmadi' });
          return;
        }

        // Check if rejoining own seat
        const existingSeat = findSeatByClientId(room, clientId);
        if (existingSeat) {
          const seat = existingSeat === 'w' ? room.white! : room.black!;
          seat.ws = ws;
          seat.connected = true;
          seat.disconnectedAt = null;
          meta.roomId = room.roomId;
          meta.inLobby = false;
          sendJson(ws, {
            type: 'room:joined',
            roomId: room.roomId,
            myColor: existingSeat,
          });
          broadcastRoomState(room);
          return;
        }

        if (room.white && room.black) {
          sendJson(ws, { type: 'room:error', message: "Xona allaqachon to'lgan" });
          return;
        }

        const openColor: PlayerColor = room.white ? 'b' : 'w';
        const seat: PlayerSeat = {
          clientId,
          name: sanitizeName(msg.playerName),
          ws,
          connected: true,
          disconnectedAt: null,
        };

        if (openColor === 'w') room.white = seat;
        else room.black = seat;

        if (room.timeControl > 0) {
          room.lastClockTickAt = Date.now();
        }

        meta.roomId = room.roomId;
        meta.inLobby = false;

        sendJson(ws, {
          type: 'room:joined',
          roomId: room.roomId,
          myColor: openColor,
        });
        broadcastRoomState(room);
        broadcastLobby();
        return;
      }

      if (type === 'room:leave') {
        const roomId = meta.roomId;
        if (!roomId) return;
        const room = rooms.get(roomId);
        meta.roomId = null;
        if (!room) return;

        const seatColor = findSeatByClientId(room, meta.clientId);
        if (!seatColor) return;

        // If waiting for second player, simply close room
        if (!room.white || !room.black) {
          rooms.delete(roomId);
          broadcastLobby();
          return;
        }

        // Both players existed: if game active, leaving forfeits
        if (!room.result) {
          const winner: PlayerColor = seatColor === 'w' ? 'b' : 'w';
          room.result = {
            winner,
            reason:
              seatColor === 'w'
                ? "Oqlar o'yinni tark etdi — Qoralar g'alaba qozondi"
                : "Qoralar o'yinni tark etdi — Oqlar g'alaba qozondi",
          };
          room.lastClockTickAt = null;
        }

        const seat = seatColor === 'w' ? room.white : room.black;
        if (seat) {
          seat.ws = null;
          seat.connected = false;
          seat.disconnectedAt = Date.now();
        }
        broadcastRoomState(room);
        return;
      }

      // All following actions require being seated in an active room
      if (!meta.roomId) return;
      const room = rooms.get(meta.roomId);
      if (!room) return;
      const myColor = findSeatByClientId(room, meta.clientId);
      if (!myColor) return;

      if (type === 'game:move') {
        if (!room.white || !room.black || room.result) return;
        syncRoomClock(room);
        if (room.result) {
          broadcastRoomState(room);
          return;
        }

        const turn = getActiveTurn(room);
        if (turn !== myColor) return;

        const from = msg.from as Coord | undefined;
        const to = msg.to as Coord | undefined;
        if (
          !from ||
          !to ||
          typeof from.row !== 'number' ||
          typeof from.col !== 'number' ||
          typeof to.row !== 'number' ||
          typeof to.col !== 'number'
        ) {
          return;
        }

        if (room.gameType === 'chess' && room.chessState) {
          const promotion = msg.promotion as ChessPieceType | undefined;
          const legal = getLegalChessMoves(room.chessState, myColor);
          const matched = legal.find(
            (m) =>
              m.from.row === from.row &&
              m.from.col === from.col &&
              m.to.row === to.row &&
              m.to.col === to.col &&
              (!m.promotion || m.promotion === (promotion ?? 'q'))
          );
          if (!matched) return;

          const nextState = applyChessMove(room.chessState, matched);
          room.chessState = nextState;
          room.drawOfferFrom = null;
          if (nextState.result) {
            room.result = nextState.result;
            room.lastClockTickAt = null;
          }

          let cue: SoundCue = 'move';
          if (nextState.inCheck) cue = 'check';
          else if (matched.promotion) cue = 'promote';
          else if (matched.captured) cue = 'capture';

          broadcastRoomState(room, cue);
          return;
        }

        if (room.gameType === 'checkers' && room.checkersState) {
          if (
            room.checkersState.activeChain &&
            (room.checkersState.activeChain.current.row !== from.row ||
              room.checkersState.activeChain.current.col !== from.col)
          ) {
            return;
          }
          const targets = getInteractiveCheckersTargets(room.checkersState, from);
          const valid = targets.some((t) => t.row === to.row && t.col === to.col);
          if (!valid) return;

          const { nextState, wasCapture, becameKing, turnCompleted } = stepInteractiveCheckers(
            room.checkersState,
            from,
            to
          );
          room.checkersState = nextState;
          if (turnCompleted) {
            room.drawOfferFrom = null;
          }
          if (nextState.result) {
            room.result = nextState.result;
            room.lastClockTickAt = null;
          }

          let cue: SoundCue = 'move';
          if (becameKing) cue = 'promote';
          else if (wasCapture) cue = 'capture';

          broadcastRoomState(room, cue);
          return;
        }
      }

      if (type === 'game:resign') {
        if (room.result || !room.white || !room.black) return;
        const winner: PlayerColor = myColor === 'w' ? 'b' : 'w';
        room.result = {
          winner,
          reason:
            myColor === 'w'
              ? "Oqlar taslim bo'ldi — Qoralar g'alaba qozondi"
              : "Qoralar taslim bo'ldi — Oqlar g'alaba qozondi",
        };
        room.lastClockTickAt = null;
        broadcastRoomState(room);
        return;
      }

      if (type === 'game:draw_offer') {
        if (room.result || !room.white || !room.black) return;
        room.drawOfferFrom = myColor;
        broadcastRoomState(room);
        return;
      }

      if (type === 'game:draw_respond') {
        if (room.result || !room.drawOfferFrom || room.drawOfferFrom === myColor) return;
        if (msg.accept) {
          room.result = {
            winner: 'draw',
            reason: "O'zaro kelishuv — durang",
          };
          room.lastClockTickAt = null;
        }
        room.drawOfferFrom = null;
        broadcastRoomState(room);
        return;
      }

      if (type === 'game:rematch') {
        if (!room.result || !room.white || !room.black) return;
        room.rematchVotes[myColor] = true;
        if (room.rematchVotes.w && room.rematchVotes.b) {
          // Swap sides for fairness on rematch
          const oldW = room.white;
          const oldB = room.black;
          room.white = oldB;
          room.black = oldW;
          createFreshRoomState(room);
          sendJson(room.white.ws, {
            type: 'room:joined',
            roomId: room.roomId,
            myColor: 'w',
          });
          sendJson(room.black.ws, {
            type: 'room:joined',
            roomId: room.roomId,
            myColor: 'b',
          });
        }
        broadcastRoomState(room);
        return;
      }

      if (type === 'chat:send') {
        const rawText = typeof msg.text === 'string' ? msg.text.trim().slice(0, 140) : '';
        if (!rawText) return;
        const seat = myColor === 'w' ? room.white : room.black;
        if (!seat) return;
        const chatMsg: ChatMessage = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          senderName: seat.name,
          color: myColor,
          text: rawText,
          timestamp: Date.now(),
        };
        room.chat = [...room.chat.slice(-49), chatMsg];
        broadcastRoomState(room);
      }
    });

    ws.on('close', () => {
      const m = clientMetaMap.get(ws);
      clientMetaMap.delete(ws);
      if (!m || !m.roomId) return;
      const room = rooms.get(m.roomId);
      if (!room) return;

      const seatColor = findSeatByClientId(room, m.clientId);
      if (!seatColor) return;
      const seat = seatColor === 'w' ? room.white : room.black;
      if (seat && seat.ws === ws) {
        seat.ws = null;
        seat.connected = false;
        seat.disconnectedAt = Date.now();
      }
      broadcastRoomState(room);
      if (room.isPublic && (!room.white || !room.black)) {
        broadcastLobby();
      }
    });
  });

  // Authoritative clock tick & stale room cleanup (500ms)
  setInterval(() => {
    const now = Date.now();
    let lobbyChanged = false;

    for (const [roomId, room] of rooms.entries()) {
      // Clock tick
      if (room.timeControl > 0 && !room.result && room.white && room.black) {
        const hadResult = Boolean(room.result);
        syncRoomClock(room);
        if (!hadResult && room.result) {
          broadcastRoomState(room);
        }
      }

      // Cleanup stale rooms
      const wConnected = Boolean(room.white?.connected);
      const bConnected = Boolean(room.black?.connected);
      if (!wConnected && !bConnected) {
        const lastDisc = Math.max(
          room.white?.disconnectedAt ?? room.createdAt,
          room.black?.disconnectedAt ?? room.createdAt
        );
        const ttl = room.white && room.black ? 10 * 60 * 1000 : 2 * 60 * 1000;
        if (now - lastDisc > ttl) {
          rooms.delete(roomId);
          if (room.isPublic) lobbyChanged = true;
        }
      }
    }

    if (lobbyChanged) broadcastLobby();
  }, 500);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve('dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
