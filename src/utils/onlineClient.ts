import Peer, { DataConnection } from 'peerjs';
import {
  applyChessMove,
  createInitialChessState,
  getLegalChessMoves,
} from '../games/chessEngine';
import type { ChessPieceType, ChessState } from '../games/chessEngine';
import {
  createInitialCheckersState,
  getInteractiveCheckersTargets,
  stepInteractiveCheckers,
} from '../games/checkersEngine';
import type { CheckersState } from '../games/checkersEngine';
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
} from '../types/game';

export interface OnlineRoomSnapshot {
  roomId: string;
  gameType: GameType;
  isPublic: boolean;
  timeControl: TimeControlSeconds;
  white: OnlinePlayerInfo | null;
  black: OnlinePlayerInfo | null;
  chessState: ChessState | null;
  checkersState: CheckersState | null;
  whiteTimeSec: number;
  blackTimeSec: number;
  result: GameResult | null;
  drawOfferFrom: PlayerColor | null;
  rematchVotes: { w: boolean; b: boolean };
  chat: ChatMessage[];
  soundCue: SoundCue;
}

export type OnlineTransport = 'ws' | 'p2p';

type ListenerMap = {
  connection: (connected: boolean) => void;
  transport: (mode: OnlineTransport) => void;
  lobby: (rooms: PublicRoomSummary[]) => void;
  joined: (data: { roomId: string; myColor: PlayerColor }) => void;
  state: (snapshot: OnlineRoomSnapshot) => void;
  error: (message: string) => void;
};

const CLIENT_ID_KEY = 'shaxmat_shashka_client_id';
const PEER_PREFIX = 'omachess-room-';

function getOrCreateClientId(): string {
  try {
    const existing = localStorage.getItem(CLIENT_ID_KEY);
    if (existing) return existing;
    const created = `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
    localStorage.setItem(CLIENT_ID_KEY, created);
    return created;
  } catch {
    return `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
  }
}

function generateRoomId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

interface P2PHostRoom {
  roomId: string;
  gameType: GameType;
  isPublic: boolean;
  timeControl: TimeControlSeconds;
  hostColor: PlayerColor;
  white: { clientId: string; name: string; connected: boolean } | null;
  black: { clientId: string; name: string; connected: boolean } | null;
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

class OnlineClient {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private wsConnectTimeout: number | null = null;
  private everOpenedWs = false;
  private transportMode: OnlineTransport = 'ws';
  private pendingQueue: string[] = [];
  private pendingP2PAction: (() => void) | null = null;
  private activeRoomId: string | null = null;
  private lobbySubscribed = false;
  public readonly clientId: string = getOrCreateClientId();

  // P2P (WebRTC / PeerJS) fallback state for static hosts like Vercel
  private peer: Peer | null = null;
  private guestConn: DataConnection | null = null;
  private hostConn: DataConnection | null = null;
  private hostRoom: P2PHostRoom | null = null;
  private p2pClockTimer: number | null = null;
  private p2pMyColor: PlayerColor = 'w';

  private listeners: { [K in keyof ListenerMap]: Set<ListenerMap[K]> } = {
    connection: new Set(),
    transport: new Set(),
    lobby: new Set(),
    joined: new Set(),
    state: new Set(),
    error: new Set(),
  };

  public getTransport(): OnlineTransport {
    return this.transportMode;
  }

  public isConnected(): boolean {
    if (this.transportMode === 'p2p') return true;
    return this.ws?.readyState === WebSocket.OPEN;
  }

  public connect() {
    if (typeof window === 'undefined') return;
    if (this.transportMode === 'p2p') {
      this.emit('connection', true);
      return;
    }
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws`;
    let socket: WebSocket;
    try {
      socket = new WebSocket(url);
    } catch {
      this.switchToP2P();
      return;
    }
    this.ws = socket;

    if (this.wsConnectTimeout !== null) window.clearTimeout(this.wsConnectTimeout);
    this.wsConnectTimeout = window.setTimeout(() => {
      if (!this.everOpenedWs && socket.readyState !== WebSocket.OPEN) {
        try {
          socket.close();
        } catch {
          // ignore
        }
        this.switchToP2P();
      }
    }, 1800);

    socket.onopen = () => {
      if (this.wsConnectTimeout !== null) {
        window.clearTimeout(this.wsConnectTimeout);
        this.wsConnectTimeout = null;
      }
      this.everOpenedWs = true;
      this.pendingP2PAction = null;
      this.transportMode = 'ws';
      this.emit('transport', 'ws');
      this.emit('connection', true);
      socket.send(JSON.stringify({ type: 'client:hello', clientId: this.clientId }));

      if (this.lobbySubscribed) {
        socket.send(JSON.stringify({ type: 'lobby:subscribe' }));
      }
      if (this.activeRoomId) {
        socket.send(
          JSON.stringify({
            type: 'room:join',
            roomId: this.activeRoomId,
            clientId: this.clientId,
          })
        );
      }

      while (this.pendingQueue.length > 0) {
        const msg = this.pendingQueue.shift();
        if (msg) socket.send(msg);
      }
    };

    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data as string) as Record<string, unknown>;
        if (data.type === 'lobby:update') {
          this.emit('lobby', (data.rooms as PublicRoomSummary[]) ?? []);
        } else if (data.type === 'room:joined') {
          this.activeRoomId = data.roomId as string;
          this.emit('joined', {
            roomId: data.roomId as string,
            myColor: data.myColor as PlayerColor,
          });
        } else if (data.type === 'room:state') {
          this.emit('state', data as unknown as OnlineRoomSnapshot);
        } else if (data.type === 'room:error') {
          this.emit('error', (data.message as string) ?? 'Xatolik yuz berdi');
        }
      } catch {
        // ignore malformed packets
      }
    };

    socket.onclose = () => {
      if (this.wsConnectTimeout !== null) {
        window.clearTimeout(this.wsConnectTimeout);
        this.wsConnectTimeout = null;
      }
      this.ws = null;

      // If WS has never connected on this host (e.g. static Vercel deployment), switch to WebRTC P2P
      if (!this.everOpenedWs) {
        this.switchToP2P();
        return;
      }

      this.emit('connection', false);
      if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = window.setTimeout(() => {
        this.connect();
      }, 1500);
    };
  }

  private switchToP2P() {
    this.transportMode = 'p2p';
    this.pendingQueue = [];
    this.emit('transport', 'p2p');
    this.emit('connection', true);
    this.emit('lobby', []);
    if (this.pendingP2PAction) {
      const action = this.pendingP2PAction;
      this.pendingP2PAction = null;
      action();
    }
  }

  private sendWs(payload: unknown) {
    this.connect();
    const raw = JSON.stringify(payload);
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(raw);
    } else {
      this.pendingQueue.push(raw);
    }
  }

  public on<K extends keyof ListenerMap>(event: K, fn: ListenerMap[K]): () => void {
    this.listeners[event].add(fn);
    return () => {
      this.listeners[event].delete(fn);
    };
  }

  private emit<K extends keyof ListenerMap>(
    event: K,
    ...args: Parameters<ListenerMap[K]>
  ) {
    for (const fn of this.listeners[event]) {
      (fn as (...a: Parameters<ListenerMap[K]>) => void)(...args);
    }
  }

  public subscribeLobby() {
    this.lobbySubscribed = true;
    if (this.transportMode === 'p2p') {
      this.emit('lobby', []);
      return;
    }
    this.sendWs({ type: 'lobby:subscribe' });
  }

  public unsubscribeLobby() {
    this.lobbySubscribed = false;
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'lobby:unsubscribe' }));
    }
  }

  // --- P2P WebRTC Helpers ---

  private cleanupP2P() {
    if (this.p2pClockTimer !== null) {
      window.clearInterval(this.p2pClockTimer);
      this.p2pClockTimer = null;
    }
    const gConn = this.guestConn;
    const hConn = this.hostConn;
    const p = this.peer;
    this.guestConn = null;
    this.hostConn = null;
    this.peer = null;
    this.hostRoom = null;
    try {
      gConn?.close();
      hConn?.close();
      p?.destroy();
    } catch {
      // ignore
    }
  }

  private getP2PActiveTurn(room: P2PHostRoom): PlayerColor {
    if (room.gameType === 'chess' && room.chessState) return room.chessState.turn;
    if (room.gameType === 'checkers' && room.checkersState) return room.checkersState.turn;
    return 'w';
  }

  private syncP2PHostClock(room: P2PHostRoom) {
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
    const turn = this.getP2PActiveTurn(room);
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

  private buildP2PSnapshot(room: P2PHostRoom, soundCue: SoundCue = null): OnlineRoomSnapshot {
    return {
      roomId: room.roomId,
      gameType: room.gameType,
      isPublic: room.isPublic,
      timeControl: room.timeControl,
      white: room.white ? { name: room.white.name, connected: room.white.connected } : null,
      black: room.black ? { name: room.black.name, connected: room.black.connected } : null,
      chessState: room.chessState,
      checkersState: room.checkersState,
      whiteTimeSec: Math.ceil(room.whiteTimeMs / 1000),
      blackTimeSec: Math.ceil(room.blackTimeMs / 1000),
      result: room.result,
      drawOfferFrom: room.drawOfferFrom,
      rematchVotes: { ...room.rematchVotes },
      chat: room.chat,
      soundCue,
    };
  }

  private broadcastP2PHostState(soundCue: SoundCue = null) {
    if (!this.hostRoom) return;
    const snap = this.buildP2PSnapshot(this.hostRoom, soundCue);
    this.emit('state', snap);
    if (this.guestConn && this.guestConn.open) {
      this.guestConn.send({ type: 'room:state', ...snap });
    }
  }

  private handleP2PAction(senderColor: PlayerColor, msg: Record<string, unknown>) {
    const room = this.hostRoom;
    if (!room) return;
    const type = msg.type;

    if (type === 'game:move') {
      if (!room.white || !room.black || room.result) return;
      this.syncP2PHostClock(room);
      if (room.result) {
        this.broadcastP2PHostState();
        return;
      }

      if (this.getP2PActiveTurn(room) !== senderColor) return;
      const from = msg.from as Coord | undefined;
      const to = msg.to as Coord | undefined;
      if (!from || !to) return;

      if (room.gameType === 'chess' && room.chessState) {
        const promotion = msg.promotion as ChessPieceType | undefined;
        const legal = getLegalChessMoves(room.chessState, senderColor);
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
        this.broadcastP2PHostState(cue);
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
        if (!targets.some((t) => t.row === to.row && t.col === to.col)) return;
        const { nextState, wasCapture, becameKing, turnCompleted } = stepInteractiveCheckers(
          room.checkersState,
          from,
          to
        );
        room.checkersState = nextState;
        if (turnCompleted) room.drawOfferFrom = null;
        if (nextState.result) {
          room.result = nextState.result;
          room.lastClockTickAt = null;
        }
        let cue: SoundCue = 'move';
        if (becameKing) cue = 'promote';
        else if (wasCapture) cue = 'capture';
        this.broadcastP2PHostState(cue);
        return;
      }
    }

    if (type === 'game:resign') {
      if (room.result || !room.white || !room.black) return;
      const winner: PlayerColor = senderColor === 'w' ? 'b' : 'w';
      room.result = {
        winner,
        reason:
          senderColor === 'w'
            ? "Oqlar taslim bo'ldi — Qoralar g'alaba qozondi"
            : "Qoralar taslim bo'ldi — Oqlar g'alaba qozondi",
      };
      room.lastClockTickAt = null;
      this.broadcastP2PHostState();
      return;
    }

    if (type === 'game:draw_offer') {
      if (room.result || !room.white || !room.black) return;
      room.drawOfferFrom = senderColor;
      this.broadcastP2PHostState();
      return;
    }

    if (type === 'game:draw_respond') {
      if (room.result || !room.drawOfferFrom || room.drawOfferFrom === senderColor) return;
      if (msg.accept) {
        room.result = { winner: 'draw', reason: "O'zaro kelishuv — durang" };
        room.lastClockTickAt = null;
      }
      room.drawOfferFrom = null;
      this.broadcastP2PHostState();
      return;
    }

    if (type === 'game:rematch') {
      if (!room.result || !room.white || !room.black) return;
      room.rematchVotes[senderColor] = true;
      if (room.rematchVotes.w && room.rematchVotes.b) {
        const oldW = room.white;
        const oldB = room.black;
        room.white = oldB;
        room.black = oldW;
        room.chessState = room.gameType === 'chess' ? createInitialChessState() : null;
        room.checkersState = room.gameType === 'checkers' ? createInitialCheckersState() : null;
        room.whiteTimeMs = room.timeControl * 1000;
        room.blackTimeMs = room.timeControl * 1000;
        room.lastClockTickAt = room.timeControl > 0 ? Date.now() : null;
        room.result = null;
        room.drawOfferFrom = null;
        room.rematchVotes = { w: false, b: false };

        const newHostColor: PlayerColor = room.hostColor === 'w' ? 'b' : 'w';
        room.hostColor = newHostColor;
        this.p2pMyColor = newHostColor;
        this.emit('joined', { roomId: room.roomId, myColor: newHostColor });
        if (this.guestConn && this.guestConn.open) {
          this.guestConn.send({
            type: 'room:joined',
            roomId: room.roomId,
            myColor: newHostColor === 'w' ? 'b' : 'w',
          });
        }
      }
      this.broadcastP2PHostState();
      return;
    }

    if (type === 'chat:send') {
      const rawText = typeof msg.text === 'string' ? msg.text.trim().slice(0, 140) : '';
      if (!rawText) return;
      const seat = senderColor === 'w' ? room.white : room.black;
      if (!seat) return;
      const chatMsg: ChatMessage = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        senderName: seat.name,
        color: senderColor,
        text: rawText,
        timestamp: Date.now(),
      };
      room.chat = [...room.chat.slice(-49), chatMsg];
      this.broadcastP2PHostState();
    }
  }

  private createP2PRoom(params: {
    playerName: string;
    gameType: GameType;
    isPublic: boolean;
    timeControl: TimeControlSeconds;
    sideChoice: SideChoice;
  }) {
    this.cleanupP2P();
    const roomId = generateRoomId();
    const assignedColor: PlayerColor =
      params.sideChoice === 'random'
        ? Math.random() < 0.5
          ? 'w'
          : 'b'
        : params.sideChoice;

    const peer = new Peer(`${PEER_PREFIX}${roomId}`, {
      config: {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
        ],
      },
    });
    this.peer = peer;
    this.p2pMyColor = assignedColor;

    peer.on('open', () => {
      const seat = {
        clientId: this.clientId,
        name: params.playerName.trim().slice(0, 20) || "O'yinchi",
        connected: true,
      };
      const room: P2PHostRoom = {
        roomId,
        gameType: params.gameType,
        isPublic: params.isPublic,
        timeControl: params.timeControl,
        hostColor: assignedColor,
        white: assignedColor === 'w' ? seat : null,
        black: assignedColor === 'b' ? seat : null,
        chessState: params.gameType === 'chess' ? createInitialChessState() : null,
        checkersState: params.gameType === 'checkers' ? createInitialCheckersState() : null,
        whiteTimeMs: params.timeControl * 1000,
        blackTimeMs: params.timeControl * 1000,
        lastClockTickAt: null,
        result: null,
        drawOfferFrom: null,
        rematchVotes: { w: false, b: false },
        chat: [],
      };
      this.hostRoom = room;
      this.activeRoomId = roomId;

      if (params.timeControl > 0) {
        this.p2pClockTimer = window.setInterval(() => {
          if (!this.hostRoom || this.hostRoom.result) return;
          if (!this.hostRoom.white || !this.hostRoom.black) return;
          const hadResult = Boolean(this.hostRoom.result);
          this.syncP2PHostClock(this.hostRoom);
          if (!hadResult && this.hostRoom.result) {
            this.broadcastP2PHostState();
          }
        }, 500);
      }

      this.emit('joined', { roomId, myColor: assignedColor });
      this.broadcastP2PHostState();
    });

    peer.on('connection', (conn) => {
      conn.on('data', (raw) => {
        const msg = raw as Record<string, unknown>;
        const room = this.hostRoom;
        if (!room) return;

        if (msg.type === 'p2p:join') {
          const guestClientId = String(msg.clientId ?? '');
          const guestName =
            typeof msg.playerName === 'string' && msg.playerName.trim()
              ? msg.playerName.trim().slice(0, 20)
              : "O'yinchi";
          const guestColor: PlayerColor = room.hostColor === 'w' ? 'b' : 'w';

          const existingGuest = guestColor === 'w' ? room.white : room.black;
          if (existingGuest && existingGuest.clientId !== guestClientId && existingGuest.connected) {
            conn.send({ type: 'room:error', message: "Xona allaqachon to'lgan" });
            return;
          }

          this.guestConn = conn;
          const guestSeat = { clientId: guestClientId, name: guestName, connected: true };
          if (guestColor === 'w') room.white = guestSeat;
          else room.black = guestSeat;

          if (room.timeControl > 0 && !room.lastClockTickAt) {
            room.lastClockTickAt = Date.now();
          }

          conn.send({ type: 'room:joined', roomId: room.roomId, myColor: guestColor });
          this.broadcastP2PHostState();
          return;
        }

        if (this.guestConn === conn) {
          const guestColor: PlayerColor = room.hostColor === 'w' ? 'b' : 'w';
          this.handleP2PAction(guestColor, msg);
        }
      });

      conn.on('close', () => {
        if (this.guestConn === conn && this.hostRoom) {
          const guestColor: PlayerColor = this.hostRoom.hostColor === 'w' ? 'b' : 'w';
          const seat = guestColor === 'w' ? this.hostRoom.white : this.hostRoom.black;
          if (seat) seat.connected = false;
          this.broadcastP2PHostState();
        }
      });
    });

    peer.on('error', () => {
      this.emit('error', "Online xona yaratishda xatolik — qayta urinib ko'ring");
    });
  }

  private joinP2PRoom(roomId: string, playerName: string) {
    const cleanId = roomId.trim().toUpperCase();
    if (!cleanId) {
      this.emit('error', 'Xona kodini kiriting');
      return;
    }

    this.cleanupP2P();
    const peer = new Peer({
      config: {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
        ],
      },
    });
    this.peer = peer;

    const timeout = window.setTimeout(() => {
      if (!this.hostConn || !this.hostConn.open) {
        this.cleanupP2P();
        this.emit('error', 'Xona topilmadi yoki raqib aloqada emas');
      }
    }, 8000);

    peer.on('open', () => {
      const conn = peer.connect(`${PEER_PREFIX}${cleanId}`, { reliable: true });
      this.hostConn = conn;

      conn.on('open', () => {
        window.clearTimeout(timeout);
        conn.send({
          type: 'p2p:join',
          clientId: this.clientId,
          playerName: playerName.trim() || "O'yinchi",
        });
      });

      conn.on('data', (raw) => {
        const data = raw as Record<string, unknown>;
        if (data.type === 'room:joined') {
          this.activeRoomId = data.roomId as string;
          this.p2pMyColor = data.myColor as PlayerColor;
          this.emit('joined', {
            roomId: data.roomId as string,
            myColor: data.myColor as PlayerColor,
          });
        } else if (data.type === 'room:state') {
          this.emit('state', data as unknown as OnlineRoomSnapshot);
        } else if (data.type === 'room:error') {
          this.emit('error', (data.message as string) ?? 'Xatolik yuz berdi');
        }
      });

      conn.on('close', () => {
        window.clearTimeout(timeout);
        if (this.hostConn === conn) {
          this.hostConn = null;
          this.emit('error', 'Xona mezboni aloqani uzdi');
        }
      });
    });

    peer.on('error', () => {
      window.clearTimeout(timeout);
      if (this.peer === peer) {
        this.emit('error', "Bunday xona topilmadi yoki ulanib bo'lmadi");
      }
    });
  }

  // --- Public API (Unified WS & P2P) ---

  public createRoom(params: {
    playerName: string;
    gameType: GameType;
    isPublic: boolean;
    timeControl: TimeControlSeconds;
    sideChoice: SideChoice;
  }) {
    if (this.transportMode === 'p2p') {
      this.createP2PRoom(params);
      return;
    }
    if (!this.everOpenedWs && this.ws?.readyState !== WebSocket.OPEN) {
      this.pendingP2PAction = () => this.createP2PRoom(params);
    }
    this.sendWs({
      type: 'room:create',
      clientId: this.clientId,
      ...params,
    });
  }

  public joinRoom(roomId: string, playerName: string) {
    if (this.transportMode === 'p2p') {
      this.joinP2PRoom(roomId, playerName);
      return;
    }
    if (!this.everOpenedWs && this.ws?.readyState !== WebSocket.OPEN) {
      this.pendingP2PAction = () => this.joinP2PRoom(roomId, playerName);
    }
    this.sendWs({
      type: 'room:join',
      clientId: this.clientId,
      roomId: roomId.trim().toUpperCase(),
      playerName,
    });
  }

  public leaveRoom() {
    this.activeRoomId = null;
    this.pendingP2PAction = null;
    if (this.transportMode === 'p2p') {
      if (this.hostRoom && !this.hostRoom.result && this.hostRoom.white && this.hostRoom.black) {
        this.handleP2PAction(this.p2pMyColor, { type: 'game:resign' });
      }
      this.cleanupP2P();
      return;
    }
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'room:leave' }));
    }
  }

  private dispatchRoomAction(payload: Record<string, unknown>) {
    if (this.transportMode === 'p2p') {
      if (this.hostRoom) {
        this.handleP2PAction(this.p2pMyColor, payload);
      } else if (this.hostConn && this.hostConn.open) {
        this.hostConn.send(payload);
      }
      return;
    }
    this.sendWs(payload);
  }

  public sendMove(from: Coord, to: Coord, promotion?: ChessPieceType) {
    this.dispatchRoomAction({ type: 'game:move', from, to, promotion });
  }

  public resign() {
    this.dispatchRoomAction({ type: 'game:resign' });
  }

  public offerDraw() {
    this.dispatchRoomAction({ type: 'game:draw_offer' });
  }

  public respondDraw(accept: boolean) {
    this.dispatchRoomAction({ type: 'game:draw_respond', accept });
  }

  public voteRematch() {
    this.dispatchRoomAction({ type: 'game:rematch' });
  }

  public sendChat(text: string) {
    this.dispatchRoomAction({ type: 'chat:send', text });
  }
}

export const onlineClient = new OnlineClient();
