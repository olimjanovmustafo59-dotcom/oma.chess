import type { ChessPieceType, ChessState } from '../games/chessEngine';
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

type ListenerMap = {
  connection: (connected: boolean) => void;
  lobby: (rooms: PublicRoomSummary[]) => void;
  joined: (data: { roomId: string; myColor: PlayerColor }) => void;
  state: (snapshot: OnlineRoomSnapshot) => void;
  error: (message: string) => void;
};

const CLIENT_ID_KEY = 'shaxmat_shashka_client_id';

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

class OnlineClient {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private pendingQueue: string[] = [];
  private activeRoomId: string | null = null;
  private lobbySubscribed = false;
  public readonly clientId: string = getOrCreateClientId();

  private listeners: { [K in keyof ListenerMap]: Set<ListenerMap[K]> } = {
    connection: new Set(),
    lobby: new Set(),
    joined: new Set(),
    state: new Set(),
    error: new Set(),
  };

  public connect() {
    if (typeof window === 'undefined') return;
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws`;
    const socket = new WebSocket(url);
    this.ws = socket;

    socket.onopen = () => {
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
      this.ws = null;
      this.emit('connection', false);
      if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = window.setTimeout(() => {
        this.connect();
      }, 1500);
    };
  }

  public isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  private send(payload: unknown) {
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
    this.send({ type: 'lobby:subscribe' });
  }

  public unsubscribeLobby() {
    this.lobbySubscribed = false;
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'lobby:unsubscribe' }));
    }
  }

  public createRoom(params: {
    playerName: string;
    gameType: GameType;
    isPublic: boolean;
    timeControl: TimeControlSeconds;
    sideChoice: SideChoice;
  }) {
    this.send({
      type: 'room:create',
      clientId: this.clientId,
      ...params,
    });
  }

  public joinRoom(roomId: string, playerName: string) {
    this.send({
      type: 'room:join',
      clientId: this.clientId,
      roomId: roomId.trim().toUpperCase(),
      playerName,
    });
  }

  public leaveRoom() {
    this.activeRoomId = null;
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'room:leave' }));
    }
  }

  public sendMove(from: Coord, to: Coord, promotion?: ChessPieceType) {
    this.send({ type: 'game:move', from, to, promotion });
  }

  public resign() {
    this.send({ type: 'game:resign' });
  }

  public offerDraw() {
    this.send({ type: 'game:draw_offer' });
  }

  public respondDraw(accept: boolean) {
    this.send({ type: 'game:draw_respond', accept });
  }

  public voteRematch() {
    this.send({ type: 'game:rematch' });
  }

  public sendChat(text: string) {
    this.send({ type: 'chat:send', text });
  }
}

export const onlineClient = new OnlineClient();
