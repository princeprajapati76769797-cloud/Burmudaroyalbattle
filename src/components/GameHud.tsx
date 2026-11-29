import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUp,
  Bomb,
  ChevronDown,
  Coins,
  Crosshair,
  Eye,
  Focus,
  Gamepad2,
  HardHat,
  Heart,
  HeartHandshake,
  Maximize2,
  MessageSquare,
  Minimize2,
  Pause,
  RotateCw,
  Settings,
  Shield,
  ShoppingBag,
  Snowflake,
  Sparkles,
  Volume2,
  VolumeX,
  Wifi,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import { RoomChatMsg } from '../game/multiplayerTypes';
import {
  ATTACHMENTS,
  AttachmentType,
  GameSettings,
  HEROES,
  HudSnapshot,
  InputState,
  ISLAND_RADIUS,
  VENDING_OFFERS,
  VendingItemId,
  WeaponId,
  WEAPONS,
} from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  inputRef: React.MutableRefObject<InputState | null>;
  settings: GameSettings;
  muted: boolean;
  isFullscreen: boolean;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onOpenSettings: () => void;
  onToggleFullscreen: () => void;
  onBuyVending: (itemId: VendingItemId) => void;
  mpPingMs?: number;
  mpChat?: RoomChatMsg[];
  onSendQuickChat?: (text: string) => void;
}

const QUICK_CHATS = ['Enemy Ahead!', 'Need Medkit!', 'Revive Me!', 'Follow Me!', 'BOOYAH!'];

function compassLabel(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return dirs[idx];
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  inputRef,
  settings,
  muted,
  isFullscreen,
  onToggleMute,
  onTogglePause,
  onOpenSettings,
  onToggleFullscreen,
  onBuyVending,
  mpPingMs = 0,
  mpChat = [],
  onSendQuickChat,
}) => {
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const minimapBgRef = useRef<HTMLCanvasElement | null>(null);
  const [shopOpen, setShopOpen] = useState(false);
  const [quickChatOpen, setQuickChatOpen] = useState(false);

  const [autoTouch, setAutoTouch] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 860;
  });

  const touchMode =
    settings.controlScheme === 'touch'
      ? true
      : settings.controlScheme === 'keyboard'
        ? false
        : autoTouch;

  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyPointerId = useRef<number | null>(null);
  const [joyOffset, setJoyOffset] = useState({ x: 0, y: 0, active: false });

  const lookPointerId = useRef<number | null>(null);
  const lookLastPos = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const onFirstTouch = () => {
      setAutoTouch(true);
    };
    window.addEventListener('touchstart', onFirstTouch, { once: true, passive: true });
    return () => window.removeEventListener('touchstart', onFirstTouch);
  }, []);

  useEffect(() => {
    if (!hud.nearVending && shopOpen) {
      setShopOpen(false);
    }
  }, [hud.nearVending, shopOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyB' && hud.phase === 'playing' && hud.nearVending) {
        if (document.pointerLockElement) {
          document.exitPointerLock?.();
        }
        setShopOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hud.phase, hud.nearVending]);

  // Cache static island + houses + vending layer once per map load
  useEffect(() => {
    const size = 116;
    const half = size / 2;
    const scale = (size * 0.44) / ISLAND_RADIUS;
    const toMap = (wx: number, wz: number) => ({
      x: half + wx * scale,
      y: half + wz * scale,
    });

    if (!minimapBgRef.current) {
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      minimapBgRef.current = c;
    }
    const bgCtx = minimapBgRef.current.getContext('2d');
    if (!bgCtx) return;

    bgCtx.fillStyle = '#0c4a6e';
    bgCtx.fillRect(0, 0, size, size);

    bgCtx.beginPath();
    bgCtx.arc(half, half, ISLAND_RADIUS * 0.94 * scale, 0, Math.PI * 2);
    bgCtx.fillStyle = '#d9b978';
    bgCtx.fill();

    bgCtx.beginPath();
    bgCtx.arc(half, half, ISLAND_RADIUS * 0.8 * scale, 0, Math.PI * 2);
    bgCtx.fillStyle = '#3f7d38';
    bgCtx.fill();

    bgCtx.fillStyle = '#cbd5e1';
    for (const h of hud.minimapHouses) {
      const p = toMap(h.x, h.z);
      bgCtx.fillRect(p.x - 2.5, p.y - 2.5, 5, 5);
    }

    bgCtx.fillStyle = '#22d3ee';
    for (const v of hud.minimapVending) {
      const p = toMap(v.x, v.z);
      bgCtx.fillRect(p.x - 2, p.y - 2, 4, 4);
    }
  }, [hud.minimapHouses, hud.minimapVending]);

  // Draw dynamic live 2D Mini-Map overlays
  useEffect(() => {
    const canvas = minimapRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = canvas.width;
    const half = size / 2;
    const scale = (size * 0.44) / ISLAND_RADIUS;
    const toMap = (wx: number, wz: number) => ({
      x: half + wx * scale,
      y: half + wz * scale,
    });

    if (minimapBgRef.current) {
      ctx.drawImage(minimapBgRef.current, 0, 0);
    } else {
      ctx.fillStyle = '#0c4a6e';
      ctx.fillRect(0, 0, size, size);
    }

    // Airplane flight path during drop phase
    if (hud.isParachuting) {
      const pStart = toMap(-ISLAND_RADIUS * 0.95, -ISLAND_RADIUS * 0.25);
      const pEnd = toMap(ISLAND_RADIUS * 0.95, ISLAND_RADIUS * 0.25);
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(pStart.x, pStart.y);
      ctx.lineTo(pEnd.x, pEnd.y);
      ctx.stroke();
      ctx.restore();
    }

    // Red Danger Zone Circle
    if (hud.redZoneActive) {
      const rz = toMap(hud.redZoneX, hud.redZoneZ);
      ctx.beginPath();
      ctx.arc(rz.x, rz.y, hud.redZoneRadius * scale, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(239, 68, 68, 0.32)';
      ctx.fill();
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // Supply Airdrops (Red diamonds)
    for (const ad of hud.minimapAirdrops) {
      const p = toMap(ad.x, ad.z);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1;
      ctx.fillRect(-3.5, -3.5, 7, 7);
      ctx.strokeRect(-3.5, -3.5, 7, 7);
      ctx.restore();
    }

    // Gunfire blips
    ctx.fillStyle = '#fb923c';
    for (const s of hud.minimapShots) {
      const p = toMap(s.x, s.z);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Squad teammates
    for (const f of hud.minimapFriends) {
      const p = toMap(f.x, f.z);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = f.label === 'knocked' ? '#ef4444' : '#34d399';
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Next Safe Zone (dashed white)
    const nz = toMap(hud.nextZoneCenterX, hud.nextZoneCenterZ);
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(nz.x, nz.y, hud.nextZoneRadius * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Current Blue Safe Zone
    const cz = toMap(hud.zoneCenterX, hud.zoneCenterZ);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cz.x, cz.y, hud.zoneRadius * scale, 0, Math.PI * 2);
    ctx.stroke();

    // Player directional arrow
    const pl = toMap(hud.playerX, hud.playerZ);
    ctx.save();
    ctx.translate(pl.x, pl.y);
    ctx.rotate(-hud.playerYaw);
    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(4.5, 5);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-4.5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }, [hud]);

  if (hud.phase !== 'playing' && hud.phase !== 'parachuting') {
    return null;
  }

  const activeSlot = hud.weapons[hud.activeWeapon];
  const activeCfg = WEAPONS[hud.activeWeapon];
  const heroCfg = HEROES[hud.heroId];

  const handleJoyPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    joyPointerId.current = e.pointerId;
    updateJoystick(e.clientX, e.clientY);
  };

  const handleJoyPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    updateJoystick(e.clientX, e.clientY);
  };

  const handleJoyPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    joyPointerId.current = null;
    setJoyOffset({ x: 0, y: 0, active: false });
    if (inputRef.current) {
      inputRef.current.moveX = 0;
      inputRef.current.moveY = 0;
      inputRef.current.sprint = false;
    }
  };

  const updateJoystick = (clientX: number, clientY: number) => {
    const el = joyBaseRef.current;
    if (!el || !inputRef.current) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.42;

    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }

    setJoyOffset({ x: dx, y: dy, active: true });
    inputRef.current.moveX = dx / maxR;
    inputRef.current.moveY = -dy / maxR;
    inputRef.current.sprint = dist > maxR * 0.82;
  };

  const handleLookPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== null) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    lookPointerId.current = e.pointerId;
    lookLastPos.current = { x: e.clientX, y: e.clientY };
  };

  const handleLookPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId || !inputRef.current) return;
    const dx = e.clientX - lookLastPos.current.x;
    const dy = e.clientY - lookLastPos.current.y;
    lookLastPos.current = { x: e.clientX, y: e.clientY };
    inputRef.current.lookDeltaX += dx * 1.45;
    inputRef.current.lookDeltaY += dy * 1.25;
  };

  const handleLookPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    lookPointerId.current = null;
  };

  const triggerAction = (fn: (inp: InputState) => void) => {
    if (inputRef.current) fn(inputRef.current);
  };

  const crosshairGap = Math.min(28, 7 + hud.crosshairSpread * 160);
  const showOpticalReticle =
    hud.isScoped && (hud.activeWeapon === 'sniper' || activeSlot.attachments.scope);

  const dropTitle =
    hud.dropStage === 'plane'
      ? 'IN DROP AIRPLANE · PRESS SPACE / JUMP TO DROP'
      : hud.dropStage === 'freefall'
        ? 'FREEFALLING · PRESS SPACE / JUMP FOR CHUTE'
        : 'PARACHUTING · STEER TO LAND';
  const dropHint =
    hud.dropStage === 'plane'
      ? 'Auto-jump engages over island center'
      : hud.dropStage === 'freefall'
        ? 'Parachute auto-deploys at 52m altitude'
        : 'Hold Space / Fire to Dive Faster';

  const renderHeroSkillIcon = () => {
    if (hud.heroId === 'alok') return <Sparkles className="w-4 h-4 sm:w-5 sm:h-5" />;
    if (hud.heroId === 'chrono') return <Shield className="w-4 h-4 sm:w-5 sm:h-5" />;
    if (hud.heroId === 'kelly') return <Wind className="w-4 h-4 sm:w-5 sm:h-5" />;
    return <Zap className="w-4 h-4 sm:w-5 sm:h-5" />;
  };

  const skillReady = hud.skillCooldown <= 0;
  const skillActive = hud.skillActiveTimer > 0;

  return (
    <div className="absolute inset-0 z-10 pointer-events-none select-none overflow-hidden">
      {/* Damage & Outside-Safe-Zone Edge Vignettes */}
      {hud.damageFlashTimer > 0 && (
        <div
          aria-hidden="true"
          className="absolute inset-0 border-[12px] border-rose-500/65 pointer-events-none"
        />
      )}
      {hud.outsideZone && (
        <div
          aria-hidden="true"
          className="absolute inset-0 border-[8px] border-sky-400/70 pointer-events-none"
        />
      )}

      {/* Floating 3D-Projected Damage Numbers */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        {hud.damageNumbers.map((dn) => (
          <div
            key={dn.id}
            style={{
              left: `${dn.xPct}%`,
              top: `${dn.yPct}%`,
              opacity: dn.opacity,
              transform: 'translate(-50%, -100%)',
            }}
            className={`absolute font-mono-num font-extrabold leading-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)] ${
              dn.headshot
                ? 'text-xl sm:text-2xl text-red-500'
                : dn.armorHit
                  ? 'text-sm sm:text-base text-amber-300'
                  : 'text-sm sm:text-base text-white'
            }`}
          >
            {dn.headshot ? `${dn.value}!` : dn.value}
          </div>
        ))}
      </div>

      {/* Projected Online Remote Player Nameplates & HP Bars */}
      {hud.remoteTags.length > 0 && (
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          {hud.remoteTags.map((tag) => (
            <div
              key={tag.id}
              style={{
                left: `${tag.xPct}%`,
                top: `${tag.yPct}%`,
                transform: 'translate(-50%, -100%)',
              }}
              className="absolute flex flex-col items-center gap-0.5"
            >
              <div
                className={`px-1.5 py-0.5 rounded text-[10px] font-bold whitespace-nowrap shadow ${
                  tag.knocked
                    ? 'bg-rose-600/90 text-white'
                    : tag.isTeammate
                      ? 'bg-emerald-950/90 border border-emerald-400/60 text-emerald-300'
                      : 'bg-slate-950/85 border border-rose-400/40 text-rose-200'
                }`}
              >
                {tag.name} {tag.knocked ? '· DOWN!' : `(${tag.dist}m)`}
              </div>
              <div className="w-12 h-1 rounded-full bg-slate-950/90 overflow-hidden border border-white/15">
                <div
                  className={`h-full ${tag.isTeammate ? 'bg-emerald-400' : 'bg-rose-500'}`}
                  style={{ width: `${Math.max(0, Math.min(100, Math.round((tag.hp / Math.max(1, tag.maxHp)) * 100)))}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Optical Scope Overlay */}
      {showOpticalReticle && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="w-[260px] h-[260px] sm:w-[360px] sm:h-[360px] md:w-[420px] md:h-[420px] rounded-full border-2 border-slate-900/90 shadow-[0_0_0_9999px_rgba(2,6,23,0.72)] relative">
            <div className="absolute inset-x-0 top-1/2 h-px bg-sky-300/70" />
            <div className="absolute inset-y-0 left-1/2 w-px bg-sky-300/70" />
          </div>
        </div>
      )}

      {/* Top Row: Mini-Map (Left), Compass + POI + Red Zone (Center), Alive/Kills/Coins (Right) */}
      <div className="flex items-start justify-between p-3 sm:p-4 gap-3">
        {/* Top-Left Mini-Map + Quick Chat */}
        <div className="flex flex-col items-start gap-1.5">
          <div className="rounded-xl overflow-hidden border-2 border-white/20 bg-slate-950/85 shadow-lg">
            <canvas ref={minimapRef} width={116} height={116} className="block w-[100px] h-[100px] sm:w-[120px] sm:h-[120px]" />
          </div>
          <div
            className={`px-2.5 py-1 rounded-md text-[11px] sm:text-xs font-mono-num font-bold border ${
              hud.outsideZone
                ? 'bg-sky-950/90 border-sky-400 text-sky-200'
                : 'bg-slate-950/80 border-white/15 text-slate-200'
            }`}
          >
            {hud.zoneShrinking
              ? `ZONE ${hud.zonePhase} CLOSING · ${hud.zoneTimer}s`
              : `ZONE ${hud.zonePhase} · ${hud.zoneTimer}s`}
          </div>

          {hud.isMultiplayer && onSendQuickChat && (
            <div className="pointer-events-auto flex flex-col items-start gap-1">
              <button
                type="button"
                onClick={() => setQuickChatOpen((v) => !v)}
                className="flex items-center gap-1 px-2 py-1 rounded-md bg-slate-950/85 border border-sky-400/40 text-[11px] font-bold text-sky-300 hover:bg-slate-800 cursor-pointer"
              >
                <MessageSquare className="w-3 h-3" />
                <span>Quick Chat</span>
              </button>
              {quickChatOpen && (
                <div className="flex flex-col gap-1 p-1.5 rounded-lg bg-slate-950/95 border border-white/15 shadow-xl">
                  {QUICK_CHATS.map((msg) => (
                    <button
                      key={msg}
                      type="button"
                      onClick={() => {
                        onSendQuickChat(msg);
                        setQuickChatOpen(false);
                      }}
                      className="text-left px-2 py-1 rounded text-[11px] font-semibold text-slate-200 hover:bg-sky-500 hover:text-slate-950 cursor-pointer whitespace-nowrap"
                    >
                      {msg}
                    </button>
                  ))}
                </div>
              )}
              {mpChat.length > 0 && (
                <div className="max-w-[180px] space-y-0.5 pointer-events-none">
                  {mpChat.slice(-3).map((c) => (
                    <div
                      key={c.id}
                      className="px-2 py-0.5 rounded bg-slate-950/80 border border-white/10 text-[10px] truncate"
                    >
                      <span className="font-bold text-amber-300">{c.senderName}: </span>
                      <span className="text-slate-200">{c.text}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Top-Center Compass, Named POI & Red Zone Alert */}
        <div className="hidden md:flex flex-col items-center gap-1 pt-0.5">
          <div className="flex items-center gap-2.5 px-3.5 py-1 rounded-lg bg-slate-950/80 border border-white/15 text-xs font-mono-num">
            <span className="text-slate-400">{(hud.compassDeg + 315) % 360}°</span>
            <span className="text-amber-400 font-bold text-sm">
              {compassLabel(hud.compassDeg)} · {hud.compassDeg}°
            </span>
            <span className="text-slate-400">{(hud.compassDeg + 45) % 360}°</span>
          </div>
          <div className="px-2.5 py-0.5 rounded bg-slate-950/75 border border-amber-400/30 text-[10px] font-bold tracking-wider text-amber-300">
            {hud.currentPoi}
          </div>
          {hud.redZoneActive && (
            <div
              className={`flex items-center gap-1.5 px-3 py-0.5 rounded text-[11px] font-bold border ${
                hud.inRedZone
                  ? 'bg-rose-950/95 border-rose-400 text-rose-200'
                  : 'bg-rose-950/75 border-rose-500/40 text-rose-300'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
              <span>{hud.inRedZone ? 'IN RED DANGER ZONE — TAKE COVER!' : 'RED DANGER ZONE ACTIVE'}</span>
            </div>
          )}
        </div>

        {/* Top-Right Status & Kill Feed */}
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto">
            <div className="flex items-center gap-2.5 sm:gap-3 px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-lg bg-slate-950/85 border border-white/15">
              {hud.isMultiplayer && (
                <>
                  <div className="flex items-center gap-1 text-[11px] font-mono-num text-emerald-400">
                    <Wifi className="w-3 h-3" />
                    <span>{mpPingMs > 0 ? `${mpPingMs}ms` : 'LIVE'}</span>
                  </div>
                  <span className="text-white/20">|</span>
                </>
              )}
              <div className="text-right">
                <span className="text-[10px] sm:text-[11px] font-semibold text-slate-400 mr-1">ALIVE</span>
                <span className="font-mono-num text-base sm:text-lg font-bold text-amber-400">{hud.aliveCount}</span>
              </div>
              <span className="text-white/20">|</span>
              <div className="text-right">
                <span className="text-[10px] sm:text-[11px] font-semibold text-slate-400 mr-1">KILLS</span>
                <span className="font-mono-num text-base sm:text-lg font-bold text-white">{hud.kills}</span>
              </div>
              <span className="text-white/20">|</span>
              <div className="flex items-center gap-1 text-amber-300">
                <Coins className="w-3.5 h-3.5 text-amber-400" />
                <span className="font-mono-num text-sm sm:text-base font-bold">{hud.ffCoins}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setAutoTouch((v) => !v)}
              title="Toggle Touch Controls"
              aria-label="Toggle Touch Controls"
              className={`p-2 sm:p-2.5 rounded-lg border transition-colors cursor-pointer ${
                touchMode
                  ? 'bg-amber-500 border-amber-400 text-slate-950'
                  : 'bg-slate-950/85 border-white/15 text-slate-200 hover:bg-slate-800'
              }`}
            >
              <Gamepad2 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onToggleFullscreen}
              title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
              aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
              className="p-2 sm:p-2.5 rounded-lg bg-slate-950/85 border border-white/15 text-sky-400 hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              title="Settings & Controls"
              aria-label="Settings & Controls"
              className="p-2 sm:p-2.5 rounded-lg bg-slate-950/85 border border-white/15 text-amber-400 hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Settings className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              title={muted ? 'Unmute' : 'Mute'}
              aria-label={muted ? 'Unmute' : 'Mute'}
              className="p-2 sm:p-2.5 rounded-lg bg-slate-950/85 border border-white/15 text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-amber-400" />}
            </button>

            <button
              type="button"
              onClick={onTogglePause}
              title="Pause"
              aria-label="Pause"
              className="p-2 sm:p-2.5 rounded-lg bg-slate-950/85 border border-white/15 text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>

          {/* Kill Feed */}
          <div className="flex flex-col items-end gap-1 mt-1">
            {hud.killFeed.map((k) => (
              <div
                key={k.id}
                className="px-2.5 py-1 rounded bg-slate-950/80 border border-white/10 text-xs font-medium text-slate-200"
              >
                <span className={k.isPlayerKiller ? 'text-amber-400 font-bold' : 'text-slate-100'}>
                  {k.killer}
                </span>
                <span className="mx-1.5 text-slate-400">[{k.weapon}]</span>
                <span className={k.isPlayerVictim ? 'text-rose-400 font-bold' : 'text-slate-300'}>
                  {k.victim}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Kill-Streak / Headshot / Red Zone Callout Banner */}
      {hud.calloutText && hud.calloutTimer > 0 && (
        <div className="absolute top-24 left-1/2 -translate-x-1/2 pointer-events-none">
          <div
            className={`px-5 py-1.5 rounded-lg border font-display text-lg sm:text-xl font-extrabold tracking-wider shadow-xl ${
              hud.calloutColor === 'red'
                ? 'bg-rose-950/90 border-rose-400 text-rose-300'
                : hud.calloutColor === 'cyan'
                  ? 'bg-sky-950/90 border-sky-400 text-sky-300'
                  : 'bg-amber-950/90 border-amber-400 text-amber-300'
            }`}
          >
            {hud.calloutText}
          </div>
        </div>
      )}

      {/* Center Crosshair, Directional Hit Arc, Hitmarker & Airplane/Parachute Drop */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        {hud.isParachuting ? (
          <div className="flex flex-col items-center gap-1 px-4 py-2 rounded-lg bg-slate-950/85 border border-amber-400/40">
            <span className="font-display text-xs sm:text-sm font-bold text-amber-400 tracking-wide">
              {dropTitle}
            </span>
            <span className="font-mono-num text-lg sm:text-xl font-bold text-white">{hud.altitude}m ALT</span>
            <span className="text-[11px] text-slate-300">{dropHint}</span>
          </div>
        ) : (
          <div className="relative flex items-center justify-center">
            {hud.hitDirTimer > 0 && (
              <svg
                width="130"
                height="130"
                viewBox="0 0 130 130"
                className="absolute pointer-events-none"
                style={{ transform: `rotate(${hud.hitDirAngle}rad)` }}
                aria-hidden="true"
              >
                <path
                  d="M 40 16 A 54 54 0 0 1 90 16"
                  fill="none"
                  stroke="#EF4444"
                  strokeWidth="5"
                  strokeLinecap="round"
                />
              </svg>
            )}

            {!showOpticalReticle && (
              <>
                <div className="absolute w-1 h-1 rounded-full bg-white shadow" />
                <div
                  className="absolute w-2.5 h-0.5 bg-white/90 shadow"
                  style={{ transform: `translateX(-${crosshairGap}px)` }}
                />
                <div
                  className="absolute w-2.5 h-0.5 bg-white/90 shadow"
                  style={{ transform: `translateX(${crosshairGap}px)` }}
                />
                <div
                  className="absolute h-2.5 w-0.5 bg-white/90 shadow"
                  style={{ transform: `translateY(-${crosshairGap}px)` }}
                />
                <div
                  className="absolute h-2.5 w-0.5 bg-white/90 shadow"
                  style={{ transform: `translateY(${crosshairGap}px)` }}
                />
              </>
            )}

            {hud.hitMarkerTimer > 0 && (
              <svg width="32" height="32" viewBox="0 0 28 28" className="absolute" aria-hidden="true">
                <path
                  d="M5 5L11 11M23 5L17 11M5 23L11 17M23 23L17 17"
                  stroke={hud.hitMarkerKill || hud.hitMarkerHeadshot ? '#EF4444' : '#FACC15'}
                  strokeWidth={hud.hitMarkerHeadshot ? '3' : '2.4'}
                  strokeLinecap="round"
                />
              </svg>
            )}
          </div>
        )}
      </div>

      {/* Vending Machine Prompt + Interactive Arsenal Shop Drawer */}
      {hud.nearVending && hud.phase === 'playing' && (
        <div className="absolute left-1/2 -translate-x-1/2 bottom-40 sm:bottom-44 flex flex-col items-center gap-2 pointer-events-auto z-20">
          {!shopOpen ? (
            <button
              type="button"
              onClick={() => setShopOpen(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-display text-sm font-bold shadow-xl border border-sky-200 cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>OPEN VENDING SHOP (B)</span>
            </button>
          ) : (
            <div className="w-80 sm:w-96 rounded-xl bg-slate-950/95 border border-sky-400/60 p-3 shadow-2xl">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1.5 text-sky-300 font-display text-sm font-bold">
                  <ShoppingBag className="w-4 h-4" />
                  <span>ARSENAL VENDING MACHINE</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="flex items-center gap-1 text-xs font-mono-num font-bold text-amber-300">
                    <Coins className="w-3.5 h-3.5 text-amber-400" />
                    {hud.ffCoins}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShopOpen(false)}
                    className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                    aria-label="Close Vending Shop"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {VENDING_OFFERS.map((offer) => {
                  const canAfford = hud.ffCoins >= offer.cost;
                  return (
                    <button
                      key={offer.id}
                      type="button"
                      disabled={!canAfford}
                      onClick={() => onBuyVending(offer.id)}
                      className={`flex items-center justify-between px-3 py-2 rounded-lg border text-left transition-colors ${
                        canAfford
                          ? 'bg-slate-900 hover:bg-slate-800 border-white/15 cursor-pointer'
                          : 'bg-slate-900/50 border-white/5 opacity-55 cursor-not-allowed'
                      }`}
                    >
                      <div>
                        <div className="text-xs font-bold text-white">{offer.label}</div>
                        <div className="text-[10px] text-slate-400">{offer.desc}</div>
                      </div>
                      <span className="flex items-center gap-1 px-2 py-1 rounded bg-amber-500/20 border border-amber-400/40 font-mono-num text-xs font-bold text-amber-300">
                        {offer.cost}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Knocked Down / Revive Teammate / Spectate Banners */}
      {hud.spectatingName && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 flex items-center gap-2 px-4 py-1.5 rounded-lg bg-slate-950/90 border border-sky-400/50 text-xs font-bold text-sky-300 pointer-events-none">
          <Eye className="w-4 h-4" />
          <span>SPECTATING TEAMMATE: {hud.spectatingName}</span>
        </div>
      )}

      {hud.isKnocked && (
        <div className="absolute top-28 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 px-5 py-2 rounded-xl bg-rose-950/90 border border-rose-400/70 text-rose-200 pointer-events-none shadow-xl">
          <div className="font-display text-base font-extrabold tracking-wide">
            KNOCKED DOWN · {hud.knockBleedTimer}s
          </div>
          <div className="text-[11px] text-rose-300">
            Crawl to cover — a teammate can hold F to revive you!
          </div>
        </div>
      )}

      {hud.reviveTargetName && !hud.isKnocked && (
        <div className="absolute left-1/2 -translate-x-1/2 bottom-44 flex flex-col items-center gap-1.5 pointer-events-auto z-20">
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              triggerAction((inp) => (inp.reviveHeld = true));
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              triggerAction((inp) => (inp.reviveHeld = false));
            }}
            onPointerLeave={() => triggerAction((inp) => (inp.reviveHeld = false))}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display text-sm font-extrabold shadow-xl border border-emerald-200 cursor-pointer"
          >
            <HeartHandshake className="w-4 h-4" />
            <span>
              {hud.reviveProgress > 0
                ? `REVIVING ${hud.reviveTargetName} (${Math.round(hud.reviveProgress * 100)}%)`
                : `HOLD [F] REVIVE ${hud.reviveTargetName}`}
            </span>
          </button>
          {hud.reviveProgress > 0 && (
            <div className="w-44 h-2 rounded-full bg-slate-950/90 border border-white/20 overflow-hidden">
              <div
                className="h-full bg-emerald-400"
                style={{ width: `${Math.min(100, hud.reviveProgress * 100)}%` }}
              />
            </div>
          )}
        </div>
      )}

      {/* Transient Reload / Heal Progress & Pickup Toast */}
      <div className="absolute left-1/2 -translate-x-1/2 bottom-32 sm:bottom-34 flex flex-col items-center gap-2 pointer-events-none">
        {hud.pickupToast && (
          <div className="px-3.5 py-1.5 rounded-md bg-slate-950/90 border border-amber-400/50 text-xs font-semibold text-amber-300 shadow">
            {hud.pickupToast}
          </div>
        )}
        {(hud.isReloading || hud.isHealing) && (
          <div className="w-48 rounded-lg bg-slate-950/90 border border-white/15 p-2">
            <div className="flex justify-between text-[11px] font-semibold text-slate-200 mb-1">
              <span>{hud.isHealing ? 'USING MEDKIT' : 'RELOADING'}</span>
              <span className="font-mono-num">
                {Math.round((hud.isHealing ? hud.healProgress : hud.reloadProgress) * 100)}%
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className={`h-full ${hud.isHealing ? 'bg-emerald-400' : 'bg-amber-400'}`}
                style={{
                  width: `${Math.min(100, (hud.isHealing ? hud.healProgress : hud.reloadProgress) * 100)}%`,
                }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Mobile Touch-Look Surface */}
      {touchMode && (
        <div
          onPointerDown={handleLookPointerDown}
          onPointerMove={handleLookPointerMove}
          onPointerUp={handleLookPointerUp}
          onPointerCancel={handleLookPointerUp}
          className="absolute top-16 right-0 w-1/2 bottom-44 pointer-events-auto"
          aria-label="Touch aim area"
        />
      )}

      {/* Mobile Virtual Joystick (Bottom-Left) */}
      {touchMode && (
        <div
          ref={joyBaseRef}
          onPointerDown={handleJoyPointerDown}
          onPointerMove={handleJoyPointerMove}
          onPointerUp={handleJoyPointerUp}
          onPointerCancel={handleJoyPointerUp}
          style={{ transform: `scale(${settings.buttonScale})`, transformOrigin: 'bottom left' }}
          className="absolute left-4 bottom-4 w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-slate-950/60 border-2 border-white/25 flex items-center justify-center pointer-events-auto touch-none"
          aria-label="Movement joystick"
        >
          <div
            className={`w-11 h-11 sm:w-13 sm:h-13 rounded-full border-2 transition-colors ${
              joyOffset.active ? 'bg-amber-400/90 border-amber-200' : 'bg-white/35 border-white/60'
            }`}
            style={{
              transform: `translate(${joyOffset.x}px, ${joyOffset.y}px)`,
            }}
          />
        </div>
      )}

      {/* Mobile Action Buttons Cluster (Bottom-Right) */}
      {touchMode && (
        <div
          style={{ transform: `scale(${settings.buttonScale})`, transformOrigin: 'bottom right' }}
          className="absolute right-3.5 bottom-4 flex items-end gap-2 sm:gap-2.5 pointer-events-auto"
        >
          {/* Skill + Inhaler + Grenade + Medkit column */}
          <div className="flex flex-col gap-1.5 items-center">
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                triggerAction((inp) => (inp.skillPressed = true));
              }}
              className={`relative w-10 h-10 sm:w-11 sm:h-11 rounded-full border-2 flex items-center justify-center active:scale-95 ${
                skillActive
                  ? 'bg-amber-400 border-white text-slate-950'
                  : skillReady
                    ? 'bg-slate-950/90 border-amber-400 text-amber-400'
                    : 'bg-slate-950/80 border-white/15 text-slate-400'
              }`}
              aria-label={`Activate ${heroCfg.skillName}`}
            >
              {renderHeroSkillIcon()}
              {!skillReady && (
                <span className="absolute inset-0 flex items-center justify-center rounded-full bg-slate-950/75 font-mono-num text-xs font-bold text-white">
                  {hud.skillCooldown}
                </span>
              )}
            </button>

            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                triggerAction((inp) => (inp.inhalerPressed = true));
              }}
              className="relative w-10 h-10 rounded-full bg-slate-950/85 border border-teal-400/60 text-teal-300 flex items-center justify-center active:scale-95"
              aria-label="Use Inhaler"
            >
              <Wind className="w-4 h-4" />
              <span className="absolute -top-1 -right-1 px-1.5 rounded-full bg-teal-400 text-slate-950 font-mono-num text-[10px] font-bold">
                {hud.inhalers}
              </span>
            </button>

            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                triggerAction((inp) => (inp.grenadePressed = true));
              }}
              className="relative w-10 h-10 rounded-full bg-slate-950/85 border border-lime-400/60 text-lime-400 flex items-center justify-center active:scale-95"
              aria-label="Throw Frag Grenade"
            >
              <Bomb className="w-4 h-4" />
              <span className="absolute -top-1 -right-1 px-1.5 rounded-full bg-lime-500 text-slate-950 font-mono-num text-[10px] font-bold">
                {hud.grenades}
              </span>
            </button>

            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                triggerAction((inp) => (inp.medkitPressed = true));
              }}
              className="relative w-10 h-10 rounded-full bg-slate-950/85 border border-emerald-400/60 text-emerald-400 flex items-center justify-center active:scale-95"
              aria-label="Use Medkit"
            >
              <Heart className="w-4 h-4" />
              <span className="absolute -top-1 -right-1 px-1.5 rounded-full bg-emerald-500 text-slate-950 font-mono-num text-[10px] font-bold">
                {hud.medkits}
              </span>
            </button>
          </div>

          {/* Scope + Reload + Gloo column */}
          <div className="flex flex-col gap-2 items-center">
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                triggerAction((inp) => (inp.scopePressed = true));
              }}
              className={`w-11 h-11 rounded-full border flex items-center justify-center active:scale-95 ${
                hud.isScoped
                  ? 'bg-sky-500 border-sky-200 text-slate-950'
                  : 'bg-slate-950/85 border-white/25 text-sky-300'
              }`}
              aria-label="Aim / Scope"
            >
              <Focus className="w-5 h-5" />
            </button>

            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                triggerAction((inp) => (inp.reloadPressed = true));
              }}
              className="w-11 h-11 rounded-full bg-slate-950/85 border border-white/25 text-white flex items-center justify-center active:scale-95"
              aria-label="Reload"
            >
              <RotateCw className="w-4 h-4" />
            </button>

            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                triggerAction((inp) => (inp.glooPressed = true));
              }}
              className="relative w-12 h-12 rounded-full bg-sky-500/90 border-2 border-sky-200 text-slate-950 flex items-center justify-center active:scale-95 shadow-lg"
              aria-label="Deploy Gloo Wall"
            >
              <Snowflake className="w-5 h-5" />
              <span className="absolute -top-1 -right-1 px-1.5 rounded-full bg-white text-slate-950 font-mono-num text-[10px] font-bold">
                {hud.glooWalls}
              </span>
            </button>
          </div>

          {/* Jump + Crouch + Fire column */}
          <div className="flex flex-col gap-2 items-center">
            <div className="flex gap-2">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  triggerAction((inp) => (inp.jumpPressed = true));
                }}
                className="w-11 h-11 rounded-full bg-slate-950/85 border border-white/25 text-white flex items-center justify-center active:scale-95"
                aria-label="Jump"
              >
                <ArrowUp className="w-4 h-4" />
              </button>

              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  triggerAction((inp) => (inp.crouchPressed = true));
                }}
                className={`w-11 h-11 rounded-full border flex items-center justify-center active:scale-95 ${
                  hud.isCrouching
                    ? 'bg-amber-500 border-amber-300 text-slate-950'
                    : 'bg-slate-950/85 border-white/25 text-white'
                }`}
                aria-label="Crouch"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                triggerAction((inp) => (inp.firing = true));
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                triggerAction((inp) => (inp.firing = false));
              }}
              onPointerCancel={() => triggerAction((inp) => (inp.firing = false))}
              className="w-20 h-20 rounded-full bg-rose-600/95 active:bg-rose-500 border-4 border-amber-300 text-white flex flex-col items-center justify-center shadow-[0_6px_24px_rgba(225,29,72,0.55)] active:scale-95 touch-none"
              aria-label="Fire Weapon"
            >
              <Crosshair className="w-8 h-8" />
              <span className="font-display text-[10px] font-bold tracking-wider mt-0.5">FIRE</span>
            </button>
          </div>
        </div>
      )}

      {/* Bottom-Center EP / Vest & Helmet / 200 HP Bars, 4 Weapons & Tactical Quick Strip */}
      <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 pointer-events-auto max-w-[94%]">
        {/* 4-Weapon Slot Switcher + Active Attachment Slots */}
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          {(['ar', 'smg', 'shotgun', 'sniper'] as WeaponId[]).map((wId, idx) => {
            const slot = hud.weapons[wId];
            const cfg = WEAPONS[wId];
            const active = hud.activeWeapon === wId;
            if (!slot.owned) return null;
            return (
              <button
                key={wId}
                type="button"
                onClick={() => triggerAction((inp) => (inp.switchWeapon = wId))}
                className={`px-2.5 py-1 rounded-md border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-amber-500 border-amber-300 text-slate-950'
                    : 'bg-slate-950/85 border-white/15 text-slate-200 hover:bg-slate-800'
                }`}
              >
                <span className="font-mono-num mr-1 opacity-75">{idx + 1}</span>
                <span>{cfg.shortName}</span>
                <span className="font-mono-num ml-1.5 opacity-90">
                  {slot.mag}/{slot.reserve}
                </span>
              </button>
            );
          })}

          <div className="h-5 w-px bg-white/15 mx-0.5 hidden sm:block" />

          {(['scope', 'suppressor', 'ext_mag'] as AttachmentType[]).map((attId, idx) => {
            const equipped = activeSlot.attachments[attId];
            const bagCount = hud.attachmentBag[attId];
            const cfg = ATTACHMENTS[attId];
            const available = equipped || bagCount > 0;
            return (
              <button
                key={attId}
                type="button"
                onClick={() => triggerAction((inp) => (inp.toggleAttachment = attId))}
                title={`${cfg.name}: ${cfg.benefit} (${equipped ? 'Click to Detach' : bagCount > 0 ? 'Click to Equip' : 'Loot to Unlock'}) · Key ${idx + 5}`}
                className={`px-2 py-1 rounded-md border text-[11px] font-mono-num font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  equipped
                    ? 'bg-indigo-500/90 border-indigo-300 text-white'
                    : available
                      ? 'bg-slate-900/90 border-amber-400/60 text-amber-300 hover:bg-slate-800'
                      : 'bg-slate-950/70 border-white/10 text-slate-500'
                }`}
              >
                <span>{cfg.shortName}</span>
                {!equipped && bagCount > 0 && (
                  <span className="ml-1 text-[10px] text-amber-200">×{bagCount}</span>
                )}
              </button>
            );
          })}
        </div>

        {/* EP, Vest/Helmet, 200 HP, Ammo & Desktop Shortcuts */}
        <div className="flex items-center gap-3 px-3.5 py-2 rounded-xl bg-slate-950/88 border border-white/15 shadow-xl">
          <div className="flex flex-col gap-1 w-40 sm:w-52">
            {/* Free Fire EP Bar */}
            <div className="flex items-center gap-2">
              <span className="text-[9px] font-mono-num font-bold text-amber-400 w-3.5 text-center shrink-0">
                EP
              </span>
              <div className="flex-1 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-amber-400 transition-all duration-150"
                  style={{ width: `${(hud.ep / hud.maxEp) * 100}%` }}
                />
              </div>
              <span className="font-mono-num text-[10px] font-bold text-amber-300 w-7 text-right">
                {hud.ep}
              </span>
            </div>

            {/* Vest & Helmet Row */}
            <div className="flex items-center gap-2">
              <Shield className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <div className="flex-1 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-sky-400 transition-all duration-150"
                  style={{ width: `${(hud.armor / hud.maxArmor) * 100}%` }}
                />
              </div>
              <span className="font-mono-num text-[10px] font-bold text-sky-300 w-6 text-right">
                {hud.armor}
              </span>
              <HardHat className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              <div className="flex-1 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-indigo-400 transition-all duration-150"
                  style={{ width: `${(hud.helmet / hud.maxHelmet) * 100}%` }}
                />
              </div>
              <span className="font-mono-num text-[10px] font-bold text-indigo-300 w-6 text-right">
                {hud.helmet}
              </span>
            </div>

            {/* 200 HP Health Bar */}
            <div className="flex items-center gap-2">
              <Heart className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <div className="flex-1 h-2.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all duration-150 ${
                    hud.hp > 60 ? 'bg-emerald-400' : 'bg-rose-500'
                  }`}
                  style={{ width: `${(hud.hp / hud.maxHp) * 100}%` }}
                />
              </div>
              <span className="font-mono-num text-xs font-bold text-white w-8 text-right">
                {hud.hp}
              </span>
            </div>
          </div>

          <div className="h-9 w-px bg-white/15" />

          {/* Ammo Readout */}
          <div className="text-center min-w-[64px]">
            <div className="text-[10px] font-semibold text-slate-400">{activeCfg.shortName} AMMO</div>
            <div className="font-mono-num text-lg font-bold text-white leading-tight">
              {activeSlot.mag}
              <span className="text-xs text-slate-400 font-normal">/{activeSlot.reserve}</span>
            </div>
          </div>

          {/* Desktop clickable Skill, Inhaler, Medkit, Gloo & Frag Grenade shortcuts */}
          {!touchMode && (
            <>
              <div className="h-9 w-px bg-white/15" />
              <button
                type="button"
                onClick={() => triggerAction((inp) => (inp.skillPressed = true))}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                  skillActive
                    ? 'bg-amber-400 border-amber-200 text-slate-950'
                    : skillReady
                      ? 'bg-slate-900 hover:bg-slate-800 border-amber-400/60 text-amber-300'
                      : 'bg-slate-900 border-white/10 text-slate-400'
                }`}
                title={`${heroCfg.name}: ${heroCfg.skillName} (E)`}
              >
                {renderHeroSkillIcon()}
                <span className="font-mono-num">
                  {skillActive ? 'ON' : skillReady ? 'E' : `${hud.skillCooldown}s`}
                </span>
              </button>

              <button
                type="button"
                onClick={() => triggerAction((inp) => (inp.inhalerPressed = true))}
                className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-teal-400/40 text-xs font-semibold text-teal-300 cursor-pointer"
                title="Use Inhaler while moving (X)"
              >
                <Wind className="w-3.5 h-3.5" />
                <span className="font-mono-num">{hud.inhalers}</span>
              </button>

              <button
                type="button"
                onClick={() => triggerAction((inp) => (inp.medkitPressed = true))}
                className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-emerald-500/35 text-xs font-semibold text-emerald-300 cursor-pointer"
                title="Use Medkit +75 HP (H)"
              >
                <Heart className="w-3.5 h-3.5" />
                <span className="font-mono-num">{hud.medkits}</span>
              </button>

              <button
                type="button"
                onClick={() => triggerAction((inp) => (inp.glooPressed = true))}
                className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-sky-400/40 text-xs font-semibold text-sky-300 cursor-pointer"
                title="Deploy Gloo Wall (G)"
              >
                <Snowflake className="w-3.5 h-3.5" />
                <span className="font-mono-num">{hud.glooWalls}</span>
              </button>

              <button
                type="button"
                onClick={() => triggerAction((inp) => (inp.grenadePressed = true))}
                className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-lime-400/40 text-xs font-semibold text-lime-300 cursor-pointer"
                title="Throw Frag Grenade (T)"
              >
                <Bomb className="w-3.5 h-3.5" />
                <span className="font-mono-num">{hud.grenades}</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
