import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  Bot,
  Check,
  Copy,
  Crown,
  Flame,
  Globe,
  Lock,
  LogOut,
  Maximize2,
  MessageSquare,
  Minimize2,
  RefreshCw,
  RotateCw,
  Send,
  Settings,
  Shield,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  Wind,
  Zap,
} from 'lucide-react';
import {
  PublicRoomSummary,
  RoomChatMsg,
  RoomStatePayload,
  TeamMode,
} from '../game/multiplayerTypes';
import { CareerStats, GameMode, getRankLabel, HEROES, HeroId } from '../game/types';

interface TitleOverlayProps {
  heroId: HeroId;
  mode: GameMode;
  career: CareerStats;
  onSelectHero: (heroId: HeroId) => void;
  onSelectMode: (mode: GameMode) => void;
  onRotateHero: (deltaX: number) => void;
  onStart: () => void;
  muted: boolean;
  isFullscreen: boolean;
  settingsOpen: boolean;
  onToggleMute: () => void;
  onOpenSettings: () => void;
  onToggleFullscreen: () => void;
  // Online Multiplayer props
  lobbyTab: 'offline' | 'online';
  onChangeLobbyTab: (tab: 'offline' | 'online') => void;
  playerName: string;
  onChangePlayerName: (name: string) => void;
  mpConnected: boolean;
  mpPingMs: number;
  mpRoom: RoomStatePayload | null;
  mpError: string | null;
  mpChat: RoomChatMsg[];
  publicRooms: PublicRoomSummary[];
  initialJoinCode: string;
  onRefreshPublicRooms: () => void;
  onCreateRoom: (teamMode: TeamMode, fillBots: boolean, isPublic: boolean) => void;
  onJoinRoom: (code: string) => void;
  onQuickMatch: () => void;
  onLeaveRoom: () => void;
  onToggleReady: () => void;
  onSwitchTeam: (team: number) => void;
  onStartMpMatch: () => void;
  onSendChat: (text: string) => void;
}

const HERO_LIST = [HEROES.alok, HEROES.chrono, HEROES.skyler, HEROES.kelly];

const MODES: Array<{ id: GameMode; label: string; sub: string }> = [
  { id: 'classic', label: 'BR-CLASSIC', sub: 'Bermuda 16P' },
  { id: 'ranked', label: 'BR-RANKED', sub: '+RP Rank Mode' },
  { id: 'rush', label: 'RUSH HOUR', sub: 'Fast Zone · 2× Loot' },
];

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  heroId,
  mode,
  career,
  onSelectHero,
  onSelectMode,
  onRotateHero,
  onStart,
  muted,
  isFullscreen,
  settingsOpen,
  onToggleMute,
  onOpenSettings,
  onToggleFullscreen,
  lobbyTab,
  onChangeLobbyTab,
  playerName,
  onChangePlayerName,
  mpConnected,
  mpPingMs,
  mpRoom,
  mpError,
  mpChat,
  publicRooms,
  initialJoinCode,
  onRefreshPublicRooms,
  onCreateRoom,
  onJoinRoom,
  onQuickMatch,
  onLeaveRoom,
  onToggleReady,
  onSwitchTeam,
  onStartMpMatch,
  onSendChat,
}) => {
  const draggingRef = useRef(false);
  const lastXRef = useRef(0);
  const [joinCode, setJoinCode] = useState(initialJoinCode);
  const [teamMode, setTeamMode] = useState<TeamMode>('squad');
  const [fillBots, setFillBots] = useState(true);
  const [isPublic, setIsPublic] = useState(true);
  const [copied, setCopied] = useState(false);
  const [chatInput, setChatInput] = useState('');

  useEffect(() => {
    if (initialJoinCode) setJoinCode(initialJoinCode);
  }, [initialJoinCode]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (settingsOpen || lobbyTab === 'online') return;
      const tag = (document.activeElement as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        onStart();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onStart, settingsOpen, lobbyTab]);

  const activeHero = HEROES[heroId];
  const rank = getRankLabel(career.rp);

  const getHeroIcon = (id: HeroId) => {
    if (id === 'alok') return <Sparkles className="w-4 h-4 text-amber-400" />;
    if (id === 'chrono') return <Shield className="w-4 h-4 text-sky-400" />;
    if (id === 'kelly') return <Wind className="w-4 h-4 text-yellow-400" />;
    return <Zap className="w-4 h-4 text-rose-400" />;
  };

  const meInRoom = mpRoom?.members.find((m) => m.id === mpRoom.myId) ?? null;

  const copyInviteLink = async () => {
    if (!mpRoom) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${mpRoom.code}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const submitChat = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = chatInput.trim();
    if (!clean) return;
    onSendChat(clean);
    setChatInput('');
  };

  return (
    <div className="absolute inset-0 z-20 flex flex-col justify-between p-3 sm:p-5 pointer-events-none overflow-hidden">
      {/* Edge vignettes so Clock Tower 3D hero stands out clearly */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-r from-slate-950/85 via-transparent to-slate-950/80 pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-b from-slate-950/75 via-transparent to-slate-950/85 pointer-events-none"
      />

      {/* Interactive 3D Hero Turntable Drag Area (Center) */}
      <div
        onPointerDown={(e) => {
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          draggingRef.current = true;
          lastXRef.current = e.clientX;
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          const dx = e.clientX - lastXRef.current;
          lastXRef.current = e.clientX;
          onRotateHero(dx);
        }}
        onPointerUp={() => {
          draggingRef.current = false;
        }}
        onPointerCancel={() => {
          draggingRef.current = false;
        }}
        className="absolute inset-y-20 left-72 right-80 z-0 pointer-events-auto cursor-grab active:cursor-grabbing hidden lg:flex items-end justify-center pb-4"
        aria-label="Drag to rotate character"
      >
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-950/65 border border-white/10 text-[11px] text-slate-300 pointer-events-none">
          <RotateCw className="w-3 h-3 text-amber-400" />
          <span>Drag to Spin Hero</span>
        </div>
      </div>

      {/* Top Lobby Bar */}
      <div className="relative z-10 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2.5 pointer-events-auto">
          <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-950/85 border border-amber-400/40 shadow-lg">
            <Flame className="w-5 h-5 text-amber-400" />
            <div>
              <div className="font-display text-base sm:text-xl font-bold tracking-wide text-white leading-none">
                BERMUDA BLITZ
              </div>
              <div className="text-[10px] font-semibold tracking-wider text-amber-300 mt-0.5">
                CLOCK TOWER LOBBY · 200 HP ROYALE
              </div>
            </div>
          </div>

          <div className="hidden xl:flex items-center gap-3 px-3.5 py-2 rounded-xl bg-slate-950/85 border border-white/15 text-xs">
            <div className="flex items-center gap-1.5 font-bold" style={{ color: rank.color }}>
              <Award className="w-4 h-4" />
              <span>{rank.tier}</span>
              <span className="font-mono-num text-slate-200">({career.rp} RP)</span>
            </div>
            <span className="text-white/15">|</span>
            <div className="flex items-center gap-1 text-amber-400 font-bold">
              <Trophy className="w-3.5 h-3.5" />
              <span className="font-mono-num">{career.booyahs}</span>
              <span className="text-slate-400 font-semibold">BOOYAH</span>
            </div>
            <span className="text-white/15">|</span>
            <div>
              <span className="font-mono-num font-bold text-white">{career.kills}</span>
              <span className="text-slate-400 ml-1">KILLS</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto">
          {/* Solo Offline vs Friends Online Mode Switch */}
          <div className="flex items-center p-1 rounded-xl bg-slate-950/90 border border-white/15">
            <button
              type="button"
              onClick={() => onChangeLobbyTab('offline')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                lobbyTab === 'offline' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Bot className="w-3.5 h-3.5" />
              <span>Solo Bots</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeLobbyTab('online')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                lobbyTab === 'online' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Friends Online</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleFullscreen}
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-slate-950/85 border border-white/15 text-xs font-semibold text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4 text-sky-400" /> : <Maximize2 className="w-4 h-4 text-sky-400" />}
            <span className="hidden sm:inline">{isFullscreen ? 'Exit Full' : 'Fullscreen'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open Settings"
            className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-slate-950/85 border border-white/15 text-xs font-semibold text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Settings className="w-4 h-4 text-amber-400" />
            <span className="hidden sm:inline">Settings</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-slate-950/85 border border-white/15 text-xs font-semibold text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-amber-400" />}
          </button>
        </div>
      </div>

      {/* Middle Section: Hero Selector (Left) & Friends Online Squad Room (Right) */}
      <div className="relative z-10 flex items-center justify-between gap-3 my-auto overflow-hidden">
        {/* Left: 4 Heroes */}
        <div className="w-60 sm:w-68 flex flex-col gap-1.5 pointer-events-auto max-h-[62vh] overflow-y-auto pr-1">
          <div className="text-[10px] font-bold tracking-wider text-amber-400 uppercase px-1">
            Select Character (4 Heroes)
          </div>

          {HERO_LIST.map((hero) => {
            const selected = hero.id === heroId;
            return (
              <button
                key={hero.id}
                type="button"
                onClick={() => onSelectHero(hero.id)}
                className={`text-left p-2 sm:p-2.5 rounded-xl border transition-all cursor-pointer ${
                  selected
                    ? 'bg-slate-900/95 border-amber-400 shadow-[0_0_18px_rgba(245,158,11,0.22)]'
                    : 'bg-slate-950/85 border-white/10 hover:bg-slate-900/90 hover:border-white/25'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {getHeroIcon(hero.id)}
                    <span className="font-display text-sm font-bold text-white">{hero.name}</span>
                  </div>
                  <span className="font-mono-num text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                    CD {hero.cooldown}s
                  </span>
                </div>
                <div className="text-[11px] font-semibold mt-0.5" style={{ color: hero.accentHex }}>
                  {hero.skillName}
                </div>
                <div className="text-[10px] text-slate-300 leading-snug mt-0.5">{hero.skillDesc}</div>
              </button>
            );
          })}
        </div>

        {/* Right: Either Offline Features Card OR Online Friends Lobby */}
        {lobbyTab === 'offline' ? (
          <div className="hidden md:flex flex-col items-end gap-2 text-right">
            <div className="px-4 py-3 rounded-xl bg-slate-950/85 border border-white/15 max-w-[250px]">
              <div className="text-[10px] font-bold tracking-wider text-sky-400 uppercase">
                BERMUDA FULL ARSENAL
              </div>
              <div className="text-xs text-slate-200 font-semibold mt-1 leading-relaxed">
                4 Heroes (Kelly, Alok, Chrono, Skyler) · Clock Tower · Vending Shops · Jump Pads · Inhalers · 60 FPS Smooth Engine
              </div>
            </div>
          </div>
        ) : (
          <div className="w-76 sm:w-88 rounded-2xl bg-slate-950/92 border border-sky-400/40 p-3.5 shadow-2xl pointer-events-auto flex flex-col gap-2.5 max-h-[65vh] overflow-y-auto">
            {/* Connection & Nickname Header */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-sky-300">
                <Users className="w-4 h-4" />
                <span>ONLINE SQUAD LOBBY</span>
              </div>
              <div className="flex items-center gap-1 text-[11px] font-mono-num">
                {mpConnected ? (
                  <span className="flex items-center gap-1 text-emerald-400">
                    <Wifi className="w-3.5 h-3.5" />
                    {mpPingMs > 0 ? `${mpPingMs}ms` : 'Online'}
                  </span>
                ) : (
                  <span className="flex items-center gap-1 text-amber-400">
                    <WifiOff className="w-3.5 h-3.5" />
                    Connecting...
                  </span>
                )}
              </div>
            </div>

            {mpError && (
              <div className="px-2.5 py-1.5 rounded-lg bg-rose-950/90 border border-rose-400/50 text-[11px] text-rose-200">
                {mpError}
              </div>
            )}

            {!mpRoom ? (
              <>
                {/* Player Nickname */}
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                    Your Survivor Name
                  </label>
                  <input
                    type="text"
                    maxLength={16}
                    value={playerName}
                    onChange={(e) => onChangePlayerName(e.target.value)}
                    placeholder="Enter name..."
                    className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
                  />
                </div>

                {/* Create Room Controls */}
                <div className="rounded-xl bg-slate-900/90 border border-white/10 p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={() => setTeamMode('squad')}
                      className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                        teamMode === 'squad' ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      Squad (2 Teams)
                    </button>
                    <button
                      type="button"
                      onClick={() => setTeamMode('solo')}
                      className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                        teamMode === 'solo' ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      Solo FFA
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-1.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setFillBots((v) => !v)}
                      className={`flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg border cursor-pointer ${
                        fillBots
                          ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                          : 'bg-slate-800 border-white/10 text-slate-400'
                      }`}
                    >
                      <Bot className="w-3.5 h-3.5" />
                      <span>{fillBots ? 'AI Bots: ON' : 'Friends Only'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsPublic((v) => !v)}
                      className={`flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg border cursor-pointer ${
                        isPublic
                          ? 'bg-sky-500/20 border-sky-400/50 text-sky-300'
                          : 'bg-slate-800 border-white/10 text-amber-300'
                      }`}
                    >
                      {isPublic ? <Globe className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                      <span>{isPublic ? 'Public Room' : 'Private Code'}</span>
                    </button>
                  </div>

                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => onCreateRoom(teamMode, fillBots, isPublic)}
                      className="flex-1 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display text-xs font-extrabold tracking-wide cursor-pointer"
                    >
                      CREATE ROOM
                    </button>
                    <button
                      type="button"
                      onClick={onQuickMatch}
                      className="flex-1 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-display text-xs font-extrabold tracking-wide cursor-pointer"
                    >
                      QUICK MATCH
                    </button>
                  </div>
                </div>

                {/* Join by 6-Character Room Code */}
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    maxLength={8}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="ROOM CODE"
                    className="flex-1 px-3 py-1.5 rounded-lg bg-slate-900 border border-white/15 font-mono-num text-xs font-bold tracking-wider text-amber-300 uppercase focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="button"
                    onClick={() => joinCode.trim() && onJoinRoom(joinCode)}
                    className="px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display text-xs font-bold cursor-pointer"
                  >
                    JOIN
                  </button>
                </div>

                {/* Live Public Rooms */}
                <div className="rounded-xl bg-slate-900/80 border border-white/10 p-2 space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase px-1">
                    <span>Live Rooms ({publicRooms.length})</span>
                    <button
                      type="button"
                      onClick={onRefreshPublicRooms}
                      className="flex items-center gap-1 text-sky-400 hover:text-sky-300 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Refresh</span>
                    </button>
                  </div>
                  {publicRooms.length === 0 ? (
                    <div className="text-[11px] text-slate-400 text-center py-2">
                      No open rooms yet — create one and invite friends!
                    </div>
                  ) : (
                    <div className="space-y-1 max-h-24 overflow-y-auto">
                      {publicRooms.map((r) => (
                        <div
                          key={r.code}
                          className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-slate-950/90 border border-white/10 text-[11px]"
                        >
                          <div className="truncate">
                            <span className="font-bold text-white">{r.hostName}</span>
                            <span className="text-slate-400 ml-1.5 font-mono-num">
                              {r.playerCount}/{r.maxPlayers} · {r.teamMode.toUpperCase()}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => onJoinRoom(r.code)}
                            className="px-2.5 py-1 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-[10px] cursor-pointer shrink-0"
                          >
                            JOIN
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : (
              /* Active Room Squad Roster + Invite + Chat */
              <>
                <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-slate-900 border border-amber-400/40">
                  <div>
                    <div className="text-[10px] text-slate-400 uppercase font-bold">
                      Room Code · {mpRoom.teamMode === 'squad' ? 'Squad' : 'FFA'}
                    </div>
                    <div className="font-mono-num text-base font-extrabold text-amber-300 tracking-widest">
                      {mpRoom.code}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={copyInviteLink}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-300 text-[11px] font-bold cursor-pointer"
                    >
                      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copied ? 'Copied!' : 'Invite'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={onLeaveRoom}
                      title="Leave Room"
                      className="p-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/40 text-rose-300 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Squad Members */}
                <div className="space-y-1 max-h-32 overflow-y-auto">
                  {mpRoom.members.map((m) => (
                    <div
                      key={m.id}
                      className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-xs ${
                        m.id === mpRoom.myId
                          ? 'bg-sky-500/15 border-sky-400/45'
                          : 'bg-slate-900/90 border-white/10'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 truncate">
                        {m.isHost && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                        <span className="font-bold text-white truncate">{m.name}</span>
                        <span className="text-[10px] text-slate-400 uppercase">{m.heroId}</span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {mpRoom.teamMode === 'squad' && (
                          <button
                            type="button"
                            disabled={m.id !== mpRoom.myId}
                            onClick={() => m.id === mpRoom.myId && onSwitchTeam(m.team === 1 ? 2 : 1)}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              m.team === 1 ? 'bg-sky-500/25 text-sky-300' : 'bg-rose-500/25 text-rose-300'
                            } ${m.id === mpRoom.myId ? 'cursor-pointer hover:opacity-80' : ''}`}
                          >
                            T{m.team || 1}
                          </button>
                        )}
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            m.ready || m.isHost
                              ? 'bg-emerald-500/25 text-emerald-300'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {m.isHost ? 'HOST' : m.ready ? 'READY' : 'WAIT'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Compact Lobby Chat */}
                <div className="rounded-xl bg-slate-900/90 border border-white/10 p-2 space-y-1.5">
                  <div className="flex items-center gap-1 text-[10px] font-bold text-slate-400 uppercase">
                    <MessageSquare className="w-3 h-3" />
                    <span>Squad Chat</span>
                  </div>
                  <div className="max-h-16 overflow-y-auto space-y-0.5 text-[11px]">
                    {mpChat.length === 0 ? (
                      <div className="text-slate-500">Say hi to your squad...</div>
                    ) : (
                      mpChat.slice(-5).map((c) => (
                        <div key={c.id} className="truncate">
                          <span className="font-bold text-amber-300">{c.senderName}: </span>
                          <span className="text-slate-200">{c.text}</span>
                        </div>
                      ))
                    )}
                  </div>
                  <form onSubmit={submitChat} className="flex gap-1">
                    <input
                      type="text"
                      maxLength={120}
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Message squad..."
                      className="flex-1 px-2 py-1 rounded bg-slate-950 border border-white/10 text-[11px] text-white focus:outline-none focus:border-sky-400"
                    />
                    <button
                      type="submit"
                      aria-label="Send message"
                      className="p-1.5 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 cursor-pointer"
                    >
                      <Send className="w-3 h-3" />
                    </button>
                  </form>
                </div>

                {/* Ready / Start Match Button */}
                {meInRoom?.isHost ? (
                  <button
                    type="button"
                    onClick={onStartMpMatch}
                    className="w-full py-2.5 rounded-xl bg-gradient-to-b from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-display text-base font-extrabold tracking-wider cursor-pointer shadow-lg"
                  >
                    START ONLINE MATCH ({mpRoom.members.length}P{mpRoom.fillBots ? ' + BOTS' : ''})
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onToggleReady}
                    className={`w-full py-2.5 rounded-xl font-display text-sm font-extrabold tracking-wider cursor-pointer ${
                      meInRoom?.ready
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                    }`}
                  >
                    {meInRoom?.ready ? 'READY! WAITING FOR HOST...' : 'CLICK READY'}
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* Bottom Lobby Bar */}
      <div className="relative z-10 flex items-end justify-between gap-4">
        <div className="hidden md:block max-w-xl">
          <div className="text-xs text-slate-300 font-medium">
            Skill: <span className="text-amber-400 font-bold">E</span> · Revive:{' '}
            <span className="text-emerald-400 font-bold">F</span> · Inhaler:{' '}
            <span className="text-emerald-400 font-bold">X</span> · Medkit:{' '}
            <span className="text-emerald-400 font-bold">H</span> · Gloo:{' '}
            <span className="text-sky-400 font-bold">G</span> · Frag:{' '}
            <span className="text-lime-400 font-bold">T</span> · Vending:{' '}
            <span className="text-sky-300 font-bold">B</span> · Weapons:{' '}
            <span className="text-white font-bold">1–4</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 ml-auto pointer-events-auto">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-950/90 border border-white/15">
            {MODES.map((m) => {
              const active = mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSelectMode(m.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-left transition-colors cursor-pointer ${
                    active ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <div className="font-display text-xs font-bold leading-none">{m.label}</div>
                  <div className={`text-[9px] mt-0.5 ${active ? 'text-slate-900 font-semibold' : 'text-slate-400'}`}>
                    {m.sub}
                  </div>
                </button>
              );
            })}
          </div>

          {lobbyTab === 'offline' && (
            <button
              type="button"
              onClick={onStart}
              className="px-9 sm:px-12 py-3.5 sm:py-4 rounded-xl bg-gradient-to-b from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 active:scale-[0.98] text-slate-950 font-display text-2xl sm:text-3xl font-extrabold tracking-wider shadow-[0_8px_30px_rgba(245,158,11,0.45)] border-2 border-amber-200 transition-all cursor-pointer whitespace-nowrap"
            >
              START
            </button>
          )}
          <span className="sr-only">{activeHero.name}</span>
        </div>
      </div>
    </div>
  );
};
