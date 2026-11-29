/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { BattleRoyaleEngine } from './game/BattleRoyaleEngine';
import { MultiplayerClient } from './game/MultiplayerClient';
import {
  PublicRoomSummary,
  RoomChatMsg,
  RoomStatePayload,
  TeamMode,
} from './game/multiplayerTypes';
import {
  BOT_COUNT,
  CareerStats,
  DEFAULT_SETTINGS,
  GameMode,
  GameSettings,
  HEROES,
  HeroId,
  HudSnapshot,
  InputState,
  VendingItemId,
  ZONE_HOLD_SECONDS,
  ZONE_RADII,
} from './game/types';
import { TitleOverlay } from './components/TitleOverlay';
import { GameHud } from './components/GameHud';
import { EndModal, MpStandingRow } from './components/EndModal';
import { SettingsModal } from './components/SettingsModal';

const SETTINGS_STORAGE_KEY = 'bermuda_blitz_settings_v1';
const HERO_STORAGE_KEY = 'bermuda_blitz_hero_v1';
const CAREER_STORAGE_KEY = 'bermuda_blitz_career_v1';
const NAME_STORAGE_KEY = 'bermuda_blitz_name_v1';

function loadSavedSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function loadSavedHero(): HeroId {
  try {
    const raw = localStorage.getItem(HERO_STORAGE_KEY) as HeroId | null;
    if (raw && HEROES[raw]) return raw;
  } catch {
    // Ignore storage error
  }
  return 'alok';
}

function loadCareerStats(): CareerStats {
  try {
    const raw = localStorage.getItem(CAREER_STORAGE_KEY);
    if (!raw) return { matches: 0, booyahs: 0, kills: 0, damage: 0, rp: 500 };
    return { matches: 0, booyahs: 0, kills: 0, damage: 0, rp: 500, ...JSON.parse(raw) };
  } catch {
    return { matches: 0, booyahs: 0, kills: 0, damage: 0, rp: 500 };
  }
}

function loadPlayerName(): string {
  try {
    const raw = localStorage.getItem(NAME_STORAGE_KEY);
    if (raw && raw.trim()) return raw.trim().slice(0, 16);
  } catch {
    // Ignore storage error
  }
  return `Player-${Math.floor(100 + Math.random() * 900)}`;
}

function readInviteRoomCode(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room');
    if (code) return code.trim().toUpperCase().slice(0, 8);
  } catch {
    // Ignore URL parse issues
  }
  return '';
}

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  mode: 'classic',
  heroId: 'alok',
  hp: 200,
  maxHp: 200,
  ep: 0,
  maxEp: 200,
  armor: 40,
  maxArmor: 100,
  helmet: 40,
  maxHelmet: 100,
  ffCoins: 200,
  aliveCount: BOT_COUNT + 1,
  totalCount: BOT_COUNT + 1,
  kills: 0,
  damageDealt: 0,
  shotsFired: 0,
  shotsHit: 0,
  headshots: 0,
  survivalTime: 0,
  lastRpDelta: 0,
  activeWeapon: 'ar',
  weapons: {
    ar: { owned: true, mag: 30, reserve: 90, attachments: { scope: false, suppressor: false, ext_mag: false } },
    smg: { owned: false, mag: 32, reserve: 96, attachments: { scope: false, suppressor: false, ext_mag: false } },
    shotgun: { owned: false, mag: 4, reserve: 16, attachments: { scope: false, suppressor: false, ext_mag: false } },
    sniper: { owned: false, mag: 5, reserve: 15, attachments: { scope: false, suppressor: false, ext_mag: false } },
  },
  attachmentBag: { scope: 0, suppressor: 0, ext_mag: 0 },
  canScope: false,
  medkits: 1,
  inhalers: 2,
  glooWalls: 2,
  grenades: 2,
  nearVending: false,
  skillCooldown: 0,
  skillMaxCooldown: HEROES.alok.cooldown,
  skillActiveTimer: 0,
  isReloading: false,
  reloadProgress: 0,
  isHealing: false,
  healProgress: 0,
  isCrouching: false,
  isScoped: false,
  isParachuting: false,
  dropStage: 'plane',
  planeProgress: 0,
  altitude: 108,
  zonePhase: 1,
  zoneShrinking: false,
  zoneTimer: ZONE_HOLD_SECONDS,
  outsideZone: false,
  zoneCenterX: 0,
  zoneCenterZ: 0,
  zoneRadius: ZONE_RADII[0],
  nextZoneCenterX: 0,
  nextZoneCenterZ: 0,
  nextZoneRadius: ZONE_RADII[1],
  redZoneActive: false,
  redZoneX: 0,
  redZoneZ: 0,
  redZoneRadius: 26,
  inRedZone: false,
  playerX: 0,
  playerZ: 0,
  playerYaw: 0,
  compassDeg: 0,
  currentPoi: 'CLOCK TOWER',
  hitMarkerTimer: 0,
  hitMarkerKill: false,
  hitMarkerHeadshot: false,
  damageFlashTimer: 0,
  hitDirAngle: 0,
  hitDirTimer: 0,
  calloutText: null,
  calloutColor: 'gold',
  calloutTimer: 0,
  pickupToast: null,
  pickupToastTimer: 0,
  killFeed: [],
  minimapHouses: [],
  minimapShots: [],
  minimapAirdrops: [],
  minimapVending: [],
  minimapFriends: [],
  damageNumbers: [],
  remoteTags: [],
  eliminatedBy: '',
  placement: 1,
  crosshairSpread: 0.02,
  isMultiplayer: false,
  roomCode: null,
  teamMode: 'solo',
  myTeam: 0,
  isKnocked: false,
  knockBleedTimer: 0,
  reviveTargetName: null,
  reviveProgress: 0,
  spectatingName: null,
};

export default function App() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BattleRoyaleEngine | null>(null);
  const mpClientRef = useRef<MultiplayerClient | null>(null);
  const inputRef = useRef<InputState | null>(null);
  const pausedBySettingsRef = useRef(false);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [muted, setMuted] = useState(false);
  const [settings, setSettings] = useState<GameSettings>(() => loadSavedSettings());
  const [heroId, setHeroId] = useState<HeroId>(() => loadSavedHero());
  const [mode, setMode] = useState<GameMode>('classic');
  const [career, setCareer] = useState<CareerStats>(() => loadCareerStats());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [inviteCode] = useState<string>(() => readInviteRoomCode());
  const [lobbyTab, setLobbyTab] = useState<'offline' | 'online'>(() =>
    readInviteRoomCode() ? 'online' : 'offline'
  );
  const [playerName, setPlayerName] = useState<string>(() => loadPlayerName());
  const [mpConnected, setMpConnected] = useState(false);
  const [mpPingMs, setMpPingMs] = useState(0);
  const [mpRoom, setMpRoom] = useState<RoomStatePayload | null>(null);
  const [mpError, setMpError] = useState<string | null>(null);
  const [mpChat, setMpChat] = useState<RoomChatMsg[]>([]);
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [mpStandings, setMpStandings] = useState<MpStandingRow[] | null>(null);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const initialSettings = loadSavedSettings();
    const initialHero = loadSavedHero();

    const engine = new BattleRoyaleEngine(
      mount,
      (snapshot) => {
        setHud(snapshot);
      },
      initialSettings,
      initialHero,
      (won, kills, damage, rpDelta) => {
        setCareer((prev) => {
          const next: CareerStats = {
            matches: prev.matches + 1,
            booyahs: prev.booyahs + (won ? 1 : 0),
            kills: prev.kills + kills,
            damage: prev.damage + damage,
            rp: Math.max(0, prev.rp + rpDelta),
          };
          try {
            localStorage.setItem(CAREER_STORAGE_KEY, JSON.stringify(next));
          } catch {
            // Ignore storage errors
          }
          return next;
        });
      }
    );
    engineRef.current = engine;
    inputRef.current = engine.input;

    const mp = new MultiplayerClient();
    mpClientRef.current = mp;

    mp.onStatusChange = (connected, ping) => {
      setMpConnected(connected);
      setMpPingMs(ping);
    };
    mp.onRoomChange = (room) => {
      setMpRoom(room);
      if (room) setMpError(null);
    };
    mp.onChatUpdate = (msgs) => {
      setMpChat(msgs);
    };
    mp.onError = (err) => {
      setMpError(err);
      setTimeout(() => setMpError(null), 4000);
    };

    const unsubMp = mp.addListener((msg) => {
      if (msg.type === 'match:start') {
        setMpStandings(null);
        engine.startMultiplayerMatch({
          ...msg,
          myId: mp.room?.myId ?? '',
          roomCode: mp.room?.code ?? '',
        });
      }
    });

    engine.attachMultiplayer(mp, (ended) => {
      setMpStandings(ended.standings);
    });
    mp.connect();

    const code = readInviteRoomCode();
    if (code) {
      mp.joinRoom(code, loadPlayerName(), initialHero);
    }

    return () => {
      unsubMp();
      mp.dispose();
      mpClientRef.current = null;
      engine.dispose();
      engineRef.current = null;
      inputRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (lobbyTab === 'online' && !mpRoom) {
      mpClientRef.current?.fetchPublicRooms().then(setPublicRooms);
    }
  }, [lobbyTab, mpRoom]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleSelectHero = useCallback((nextHero: HeroId) => {
    setHeroId(nextHero);
    try {
      localStorage.setItem(HERO_STORAGE_KEY, nextHero);
    } catch {
      // Ignore storage error
    }
    engineRef.current?.setHero(nextHero);
    mpClientRef.current?.send({ type: 'room:update_member', heroId: nextHero });
  }, []);

  const handleSelectMode = useCallback((nextMode: GameMode) => {
    setMode(nextMode);
    engineRef.current?.setMode(nextMode);
    mpClientRef.current?.send({ type: 'room:update_config', mode: nextMode });
  }, []);

  const handleChangePlayerName = useCallback((nextName: string) => {
    const clean = nextName.slice(0, 16);
    setPlayerName(clean);
    try {
      localStorage.setItem(NAME_STORAGE_KEY, clean);
    } catch {
      // Ignore storage error
    }
  }, []);

  const handleRotateHero = useCallback((deltaX: number) => {
    engineRef.current?.rotateLobbyHero(deltaX);
  }, []);

  const handleBuyVending = useCallback((itemId: VendingItemId) => {
    engineRef.current?.buyFromVending(itemId);
  }, []);

  const handleChangeSettings = useCallback((next: GameSettings) => {
    setSettings(next);
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors in private contexts
    }
    engineRef.current?.applySettings(next);
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        const el = rootRef.current ?? document.documentElement;
        await el.requestFullscreen?.();
      } else {
        await document.exitFullscreen?.();
      }
    } catch {
      // Fullscreen may be restricted in certain embedded iframes
    }
  }, []);

  const handleOpenSettings = useCallback(() => {
    const eng = engineRef.current;
    if (eng) {
      const p = eng.getPhase();
      if (p === 'playing' || p === 'parachuting') {
        eng.togglePause();
        pausedBySettingsRef.current = true;
      } else {
        pausedBySettingsRef.current = false;
      }
    }
    setSettingsOpen(true);
  }, []);

  const handleCloseSettings = useCallback(() => {
    setSettingsOpen(false);
    const eng = engineRef.current;
    if (pausedBySettingsRef.current && eng && eng.getPhase() === 'paused') {
      eng.togglePause();
    }
    pausedBySettingsRef.current = false;
  }, []);

  const handleStart = useCallback(() => {
    setMpStandings(null);
    engineRef.current?.startMatch();
  }, []);

  const handleToggleMute = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.sound.unlock();
    const isNowMuted = eng.sound.toggleMute();
    setMuted(isNowMuted);
  }, []);

  const handleTogglePause = useCallback(() => {
    engineRef.current?.togglePause();
  }, []);

  const handleRefreshRooms = useCallback(() => {
    mpClientRef.current?.fetchPublicRooms().then(setPublicRooms);
  }, []);

  const handleCreateRoom = useCallback(
    (teamMode: TeamMode, fillBots: boolean, isPublic: boolean) => {
      mpClientRef.current?.createRoom(playerName || 'Survivor', heroId, mode, teamMode, fillBots, isPublic);
    },
    [playerName, heroId, mode]
  );

  const handleJoinRoom = useCallback(
    (code: string) => {
      mpClientRef.current?.joinRoom(code, playerName || 'Survivor', heroId);
    },
    [playerName, heroId]
  );

  const handleQuickMatch = useCallback(() => {
    mpClientRef.current?.quickJoin(playerName || 'Survivor', heroId, mode);
  }, [playerName, heroId, mode]);

  const handleLeaveRoom = useCallback(() => {
    mpClientRef.current?.leaveRoom();
    setMpStandings(null);
    if (engineRef.current?.getPhase() !== 'title') {
      engineRef.current?.resetToTitle();
    }
  }, []);

  const handleBackToRoom = useCallback(() => {
    setMpStandings(null);
    engineRef.current?.resetToTitle();
    setLobbyTab('online');
  }, []);

  const handleToggleReady = useCallback(() => {
    const me = mpRoom?.members.find((m) => m.id === mpRoom.myId);
    if (!me) return;
    mpClientRef.current?.send({ type: 'room:update_member', ready: !me.ready });
  }, [mpRoom]);

  const handleSwitchTeam = useCallback((team: number) => {
    mpClientRef.current?.send({ type: 'room:update_member', team });
  }, []);

  const handleStartMpMatch = useCallback(() => {
    mpClientRef.current?.send({ type: 'room:start' });
  }, []);

  const handleSendChat = useCallback((text: string) => {
    mpClientRef.current?.send({ type: 'room:chat', text });
  }, []);

  return (
    <div ref={rootRef} className="fixed inset-0 w-full h-full overflow-hidden bg-slate-950">
      {/* Full-Screen Edge-to-Edge 3D WebGL Viewport */}
      <div ref={canvasMountRef} className="w-full h-full" />

      {/* Free Fire 3D Lobby & Character Selection */}
      {hud.phase === 'title' && (
        <TitleOverlay
          heroId={heroId}
          mode={mode}
          career={career}
          onSelectHero={handleSelectHero}
          onSelectMode={handleSelectMode}
          onRotateHero={handleRotateHero}
          onStart={handleStart}
          muted={muted}
          isFullscreen={isFullscreen}
          settingsOpen={settingsOpen}
          onToggleMute={handleToggleMute}
          onOpenSettings={handleOpenSettings}
          onToggleFullscreen={handleToggleFullscreen}
          lobbyTab={lobbyTab}
          onChangeLobbyTab={setLobbyTab}
          playerName={playerName}
          onChangePlayerName={handleChangePlayerName}
          mpConnected={mpConnected}
          mpPingMs={mpPingMs}
          mpRoom={mpRoom}
          mpError={mpError}
          mpChat={mpChat}
          publicRooms={publicRooms}
          initialJoinCode={inviteCode}
          onRefreshPublicRooms={handleRefreshRooms}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onQuickMatch={handleQuickMatch}
          onLeaveRoom={handleLeaveRoom}
          onToggleReady={handleToggleReady}
          onSwitchTeam={handleSwitchTeam}
          onStartMpMatch={handleStartMpMatch}
          onSendChat={handleSendChat}
        />
      )}

      {/* Active In-Game HUD & Touch Controls */}
      <GameHud
        hud={hud}
        inputRef={inputRef}
        settings={settings}
        muted={muted}
        isFullscreen={isFullscreen}
        onToggleMute={handleToggleMute}
        onTogglePause={handleTogglePause}
        onOpenSettings={handleOpenSettings}
        onToggleFullscreen={handleToggleFullscreen}
        onBuyVending={handleBuyVending}
        mpPingMs={mpPingMs}
        mpChat={mpChat}
        onSendQuickChat={handleSendChat}
      />

      {/* Pause / BOOYAH! Victory / Eliminated Modal */}
      {!settingsOpen && (
        <EndModal
          hud={hud}
          career={career}
          onPlayAgain={handleStart}
          onResume={handleTogglePause}
          onOpenSettings={handleOpenSettings}
          mpStandings={mpStandings}
          onBackToRoom={handleBackToRoom}
          onLeaveRoom={handleLeaveRoom}
        />
      )}

      {/* Comprehensive Free Fire-style Settings & All Controls Panel */}
      <SettingsModal
        open={settingsOpen}
        settings={settings}
        muted={muted}
        isFullscreen={isFullscreen}
        onChangeSettings={handleChangeSettings}
        onToggleMute={handleToggleMute}
        onToggleFullscreen={handleToggleFullscreen}
        onClose={handleCloseSettings}
      />
    </div>
  );
}
