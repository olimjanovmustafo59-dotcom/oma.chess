export type GameType = 'chess' | 'checkers';
export type GameMode = 'ai' | 'pvp' | 'online';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type PlayerColor = 'w' | 'b';
export type SideChoice = 'w' | 'b' | 'random';
export type BoardTheme = 'walnut' | 'olive' | 'slate';
export type GameScreenState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';
export type TimeControlSeconds = 0 | 180 | 300 | 600 | 900 | 1800;

export interface Coord {
  row: number;
  col: number;
}

export interface MoveRecord {
  moveNumber: number;
  color: PlayerColor;
  notation: string;
  from: Coord;
  to: Coord;
  isCapture: boolean;
}

export interface GameStats {
  chess: { wins: number; losses: number; draws: number };
  checkers: { wins: number; losses: number; draws: number };
}

export interface GameResult {
  winner: PlayerColor | 'draw';
  reason: string;
}

export interface PublicRoomSummary {
  roomId: string;
  gameType: GameType;
  hostName: string;
  hostColor: PlayerColor;
  timeControl: TimeControlSeconds;
  createdAt: number;
}

export interface OnlinePlayerInfo {
  name: string;
  connected: boolean;
}

export interface ChatMessage {
  id: string;
  senderName: string;
  color: PlayerColor;
  text: string;
  timestamp: number;
}

export type SoundCue = 'move' | 'capture' | 'check' | 'promote' | null;
