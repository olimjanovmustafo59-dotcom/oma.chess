import { useCallback, useEffect, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { TitleScreen } from './components/TitleScreen';
import { GameBoardScreen } from './components/GameBoardScreen';
import {
  Difficulty,
  GameMode,
  GameResult,
  GameScreenState,
  GameStats,
  GameType,
  PlayerColor,
  PublicRoomSummary,
  SideChoice,
  TimeControlSeconds,
} from './types/game';
import { OnlineRoomSnapshot, OnlineTransport, onlineClient } from './utils/onlineClient';

const STATS_KEY = 'shaxmat_shashka_stats_v1';
const PLAYER_NAME_KEY = 'shaxmat_shashka_player_name_v1';

const DEFAULT_STATS: GameStats = {
  chess: { wins: 0, losses: 0, draws: 0 },
  checkers: { wins: 0, losses: 0, draws: 0 },
};

function loadStats(): GameStats {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return DEFAULT_STATS;
    const parsed = JSON.parse(raw) as Partial<GameStats>;
    return {
      chess: parsed.chess ?? DEFAULT_STATS.chess,
      checkers: parsed.checkers ?? DEFAULT_STATS.checkers,
    };
  } catch {
    return DEFAULT_STATS;
  }
}

function loadPlayerName(): string {
  try {
    return localStorage.getItem(PLAYER_NAME_KEY) || "O'yinchi";
  } catch {
    return "O'yinchi";
  }
}

export default function App() {
  const [screenState, setScreenState] = useState<GameScreenState>('TITLE_MENU');
  const [gameType, setGameType] = useState<GameType>('chess');
  const [gameMode, setGameMode] = useState<GameMode>('ai');
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [sideChoice, setSideChoice] = useState<SideChoice>('w');
  const [timeControl, setTimeControl] = useState<TimeControlSeconds>(600);
  const [resolvedHumanColor, setResolvedHumanColor] = useState<PlayerColor>('w');
  const [sessionId, setSessionId] = useState<number>(1);
  const [stats, setStats] = useState<GameStats>(loadStats);

  // Online multiplayer state
  const [playerName, setPlayerName] = useState<string>(loadPlayerName);
  const [joinCode, setJoinCode] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') ?? '').trim().toUpperCase();
  });
  const [isPublicRoom, setIsPublicRoom] = useState<boolean>(true);
  const [wsConnected, setWsConnected] = useState<boolean>(false);
  const [onlineTransport, setOnlineTransport] = useState<OnlineTransport>(() =>
    onlineClient.getTransport()
  );
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [onlineSnapshot, setOnlineSnapshot] = useState<OnlineRoomSnapshot | null>(null);
  const [onlineError, setOnlineError] = useState<string | null>(null);

  // Persist player name
  const updatePlayerName = useCallback((name: string) => {
    setPlayerName(name);
    try {
      localStorage.setItem(PLAYER_NAME_KEY, name);
    } catch {
      // ignore
    }
  }, []);

  // Auto-select Online mode when URL contains ?room=...
  useEffect(() => {
    if (joinCode.length >= 4) {
      setGameMode('online');
    }
  }, [joinCode]);

  // Connect WebSocket & wire listeners
  useEffect(() => {
    onlineClient.connect();
    setWsConnected(onlineClient.isConnected());

    const offConn = onlineClient.on('connection', (connected) => {
      setWsConnected(connected);
    });
    const offTransport = onlineClient.on('transport', (mode) => {
      setOnlineTransport(mode);
    });
    const offLobby = onlineClient.on('lobby', (rooms) => {
      setPublicRooms(rooms);
    });
    const offJoined = onlineClient.on('joined', ({ myColor }) => {
      setOnlineError(null);
      setGameMode('online');
      setResolvedHumanColor(myColor);
      setScreenState('PLAYING');
    });
    const offState = onlineClient.on('state', (snapshot) => {
      setOnlineSnapshot(snapshot);
      setGameType(snapshot.gameType);
    });
    const offError = onlineClient.on('error', (msg) => {
      setOnlineError(msg);
    });

    return () => {
      offConn();
      offTransport();
      offLobby();
      offJoined();
      offState();
      offError();
    };
  }, []);

  // Subscribe/unsubscribe lobby while on TitleScreen in Online mode
  useEffect(() => {
    if (screenState === 'TITLE_MENU' && gameMode === 'online') {
      onlineClient.subscribeLobby();
    } else {
      onlineClient.unsubscribeLobby();
    }
  }, [gameMode, screenState]);

  const resolveSide = useCallback((choice: SideChoice): PlayerColor => {
    if (choice === 'random') {
      return Math.random() < 0.5 ? 'w' : 'b';
    }
    return choice;
  }, []);

  const handleStartLocal = useCallback(() => {
    setOnlineSnapshot(null);
    setResolvedHumanColor(gameMode === 'ai' ? resolveSide(sideChoice) : 'w');
    setSessionId((id) => id + 1);
    setScreenState('PLAYING');
  }, [gameMode, resolveSide, sideChoice]);

  const handleCreateOnlineRoom = useCallback(() => {
    setOnlineError(null);
    onlineClient.createRoom({
      playerName: playerName.trim() || "O'yinchi",
      gameType,
      isPublic: isPublicRoom,
      timeControl,
      sideChoice,
    });
    setSessionId((id) => id + 1);
  }, [gameType, isPublicRoom, playerName, sideChoice, timeControl]);

  const handleJoinOnlineRoom = useCallback(
    (code: string) => {
      setOnlineError(null);
      onlineClient.joinRoom(code, playerName.trim() || "O'yinchi");
      setSessionId((id) => id + 1);
    },
    [playerName]
  );

  const handleRestartSession = useCallback(() => {
    if (gameMode === 'ai' && sideChoice === 'random') {
      setResolvedHumanColor(resolveSide('random'));
    }
    setSessionId((id) => id + 1);
    setScreenState('PLAYING');
  }, [gameMode, resolveSide, sideChoice]);

  const handleBackToMenu = useCallback(() => {
    if (gameMode === 'online') {
      onlineClient.leaveRoom();
      setOnlineSnapshot(null);
      if (window.location.search.includes('room=')) {
        window.history.replaceState({}, '', window.location.pathname);
      }
    }
    setScreenState('TITLE_MENU');
  }, [gameMode]);

  const handleRecordResult = useCallback(
    (
      type: GameType,
      result: GameResult,
      humanColor: PlayerColor,
      mode: GameMode
    ) => {
      if (mode === 'pvp') return;
      setStats((prev) => {
        const current = prev[type];
        const updatedBucket = { ...current };
        if (result.winner === 'draw') {
          updatedBucket.draws += 1;
        } else if (result.winner === humanColor) {
          updatedBucket.wins += 1;
        } else {
          updatedBucket.losses += 1;
        }
        const next: GameStats = {
          ...prev,
          [type]: updatedBucket,
        };
        try {
          localStorage.setItem(STATS_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    },
    []
  );

  return (
    <MotionConfig reducedMotion="user">
      {screenState === 'TITLE_MENU' ? (
        <TitleScreen
          gameType={gameType}
          setGameType={setGameType}
          gameMode={gameMode}
          setGameMode={setGameMode}
          difficulty={difficulty}
          setDifficulty={setDifficulty}
          sideChoice={sideChoice}
          setSideChoice={setSideChoice}
          timeControl={timeControl}
          setTimeControl={setTimeControl}
          playerName={playerName}
          setPlayerName={updatePlayerName}
          joinCode={joinCode}
          setJoinCode={setJoinCode}
          isPublicRoom={isPublicRoom}
          setIsPublicRoom={setIsPublicRoom}
          publicRooms={publicRooms}
          wsConnected={wsConnected}
          onlineTransport={onlineTransport}
          onlineError={onlineError}
          clearOnlineError={() => setOnlineError(null)}
          stats={stats}
          onStartLocal={handleStartLocal}
          onCreateOnlineRoom={handleCreateOnlineRoom}
          onJoinOnlineRoom={handleJoinOnlineRoom}
        />
      ) : (
        <GameBoardScreen
          key={`${gameMode}-${gameType}-${sessionId}`}
          gameType={gameType}
          gameMode={gameMode}
          difficulty={difficulty}
          humanColor={resolvedHumanColor}
          timeControl={timeControl}
          screenState={screenState}
          setScreenState={setScreenState}
          onlineSnapshot={onlineSnapshot}
          onRecordResult={handleRecordResult}
          onBackToMenu={handleBackToMenu}
          onRestartSession={handleRestartSession}
        />
      )}
    </MotionConfig>
  );
}
