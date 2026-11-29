import * as THREE from 'three';

export type GamePhase = 'title' | 'parachuting' | 'playing' | 'paused' | 'victory' | 'gameover';

export type DropStage = 'plane' | 'freefall' | 'chute' | 'ground';

export type GameMode = 'classic' | 'ranked' | 'rush';

export type GraphicsQuality = 'smooth' | 'standard' | 'ultra';
export type ControlScheme = 'auto' | 'touch' | 'keyboard';

export type HeroId = 'alok' | 'chrono' | 'skyler' | 'kelly';

export interface HeroConfig {
  id: HeroId;
  name: string;
  title: string;
  skillName: string;
  skillDesc: string;
  cooldown: number;
  duration: number;
  shirtColor: number;
  helmetColor: number;
  accentHex: string;
}

export const HEROES: Record<HeroId, HeroConfig> = {
  alok: {
    id: 'alok',
    name: 'DJ Alok',
    title: 'Beat Dropper',
    skillName: 'Drop the Beat',
    skillDesc: '5m golden aura: +10 HP/sec & +22% Move Speed for 5s',
    cooldown: 36,
    duration: 5,
    shirtColor: 0x18181b,
    helmetColor: 0xf59e0b,
    accentHex: '#F59E0B',
  },
  chrono: {
    id: 'chrono',
    name: 'Chrono',
    title: 'Bounty Hunter',
    skillName: 'Time Turner',
    skillDesc: '360° force-field dome blocks enemy fire for 5s + 15% Speed',
    cooldown: 40,
    duration: 5,
    shirtColor: 0x0369a1,
    helmetColor: 0x0f172a,
    accentHex: '#38BDF8',
  },
  skyler: {
    id: 'skyler',
    name: 'Skyler',
    title: 'Sonic Breaker',
    skillName: 'Riptide Rhythm',
    skillDesc: 'Sonic wave shatters Gloo Walls ahead & restores +60 HP',
    cooldown: 30,
    duration: 1.5,
    shirtColor: 0xbe123c,
    helmetColor: 0x18181b,
    accentHex: '#FB7185',
  },
  kelly: {
    id: 'kelly',
    name: 'Kelly',
    title: 'The Swift',
    skillName: 'Deadly Velocity',
    skillDesc: '+35% Sprint Speed & +30% Weapon Damage for 6s',
    cooldown: 28,
    duration: 6,
    shirtColor: 0xeab308,
    helmetColor: 0x1e293b,
    accentHex: '#FACC15',
  },
};

export interface GameSettings {
  generalSensitivity: number;
  scopeSensitivity: number;
  aimAssist: boolean;
  autoLoot: boolean;
  invertY: boolean;
  controlScheme: ControlScheme;
  buttonScale: number;
  graphicsQuality: GraphicsQuality;
  shadowsEnabled: boolean;
  masterVolume: number;
}

export const DEFAULT_SETTINGS: GameSettings = {
  generalSensitivity: 1.0,
  scopeSensitivity: 1.0,
  aimAssist: true,
  autoLoot: true,
  invertY: false,
  controlScheme: 'auto',
  buttonScale: 1.0,
  graphicsQuality: 'standard',
  shadowsEnabled: true,
  masterVolume: 0.9,
};

export interface CareerStats {
  matches: number;
  booyahs: number;
  kills: number;
  damage: number;
  rp: number;
}

export function getRankLabel(rp: number): { tier: string; color: string } {
  if (rp >= 3200) return { tier: 'GRANDMASTER', color: '#F43F5E' };
  if (rp >= 2400) return { tier: 'HEROIC', color: '#EF4444' };
  if (rp >= 1800) return { tier: 'DIAMOND', color: '#A855F7' };
  if (rp >= 1300) return { tier: 'PLATINUM', color: '#38BDF8' };
  if (rp >= 900) return { tier: 'GOLD', color: '#FACC15' };
  if (rp >= 500) return { tier: 'SILVER', color: '#CBD5E1' };
  return { tier: 'BRONZE', color: '#D97706' };
}

export type WeaponId = 'ar' | 'smg' | 'shotgun' | 'sniper';

export interface WeaponConfig {
  id: WeaponId;
  name: string;
  shortName: string;
  damage: number;
  headshotMult: number;
  fireRate: number;
  magSize: number;
  reloadTime: number;
  spread: number;
  pellets: number;
  range: number;
  bulletSpeed: number;
  auto: boolean;
  zoomFov: number;
  color: string;
}

export const WEAPONS: Record<WeaponId, WeaponConfig> = {
  ar: {
    id: 'ar',
    name: 'M4A1-Z',
    shortName: 'M4A1',
    damage: 32,
    headshotMult: 2.2,
    fireRate: 7.5,
    magSize: 30,
    reloadTime: 1.5,
    spread: 0.02,
    pellets: 1,
    range: 130,
    bulletSpeed: 170,
    auto: true,
    zoomFov: 50,
    color: '#F59E0B',
  },
  smg: {
    id: 'smg',
    name: 'MP40 Cobra',
    shortName: 'MP40',
    damage: 24,
    headshotMult: 2.0,
    fireRate: 13.0,
    magSize: 32,
    reloadTime: 1.35,
    spread: 0.034,
    pellets: 1,
    range: 76,
    bulletSpeed: 150,
    auto: true,
    zoomFov: 54,
    color: '#EC4899',
  },
  shotgun: {
    id: 'shotgun',
    name: 'M1887 One-Punch',
    shortName: 'M1887',
    damage: 28,
    headshotMult: 1.65,
    fireRate: 1.55,
    magSize: 4,
    reloadTime: 1.4,
    spread: 0.088,
    pellets: 6,
    range: 36,
    bulletSpeed: 125,
    auto: false,
    zoomFov: 58,
    color: '#EF4444',
  },
  sniper: {
    id: 'sniper',
    name: 'AWM',
    shortName: 'AWM',
    damage: 150,
    headshotMult: 2.5,
    fireRate: 0.85,
    magSize: 5,
    reloadTime: 2.0,
    spread: 0.0018,
    pellets: 1,
    range: 210,
    bulletSpeed: 260,
    auto: false,
    zoomFov: 24,
    color: '#38BDF8',
  },
};

export type AttachmentType = 'scope' | 'suppressor' | 'ext_mag';

export interface AttachmentConfig {
  id: AttachmentType;
  name: string;
  shortName: string;
  benefit: string;
  color: string;
}

export const ATTACHMENTS: Record<AttachmentType, AttachmentConfig> = {
  scope: {
    id: 'scope',
    name: '4x Thermal Scope',
    shortName: 'SCP',
    benefit: 'ADS Zoom & Tighter Spread',
    color: '#818CF8',
  },
  suppressor: {
    id: 'suppressor',
    name: 'Silencer',
    shortName: 'SUP',
    benefit: 'Silent Shots & Hidden Radar',
    color: '#2DD4BF',
  },
  ext_mag: {
    id: 'ext_mag',
    name: 'Extended Mag Lv.3',
    shortName: 'MAG',
    benefit: '+50% Mag & Faster Reload',
    color: '#FBBF24',
  },
};

export type LootType =
  | 'ar'
  | 'smg'
  | 'shotgun'
  | 'sniper'
  | 'medkit'
  | 'inhaler'
  | 'gloo'
  | 'armor'
  | 'helmet'
  | 'coins'
  | 'grenade'
  | 'mushroom'
  | 'airdrop'
  | AttachmentType;

export type VendingItemId = 'awm' | 'vest3' | 'gloo3' | 'inhaler_pack';

export interface VendingOffer {
  id: VendingItemId;
  label: string;
  desc: string;
  cost: number;
}

export const VENDING_OFFERS: VendingOffer[] = [
  { id: 'awm', label: 'AWM + 4x Scope', desc: '150 DMG Sniper + 15 Ammo', cost: 400 },
  { id: 'vest3', label: 'Vest & Helmet Lv.3', desc: 'Full 100 Armor + 100 Helmet', cost: 250 },
  { id: 'gloo3', label: '3× Gloo Walls', desc: 'Instant Tactical Ice Cover', cost: 150 },
  { id: 'inhaler_pack', label: '2× Inhaler + Medkit', desc: 'Instant HP/EP Recovery', cost: 100 },
];

export interface ColliderBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  cx?: number;
  cz?: number;
  halfSpan?: number;
  blocksBullets: boolean;
  blocksMovement: boolean;
  isGloo?: boolean;
  glooId?: string;
}

export interface ColliderCylinder {
  x: number;
  z: number;
  radius: number;
  maxY: number;
  blocksBullets: boolean;
}

export interface KillFeedItem {
  id: number;
  killer: string;
  victim: string;
  weapon: string;
  isPlayerKiller: boolean;
  isPlayerVictim: boolean;
  timestamp: number;
}

export interface MinimapEntity {
  x: number;
  z: number;
  type: 'house' | 'shot' | 'loot' | 'airdrop' | 'vending' | 'jumppad' | 'friend';
  label?: string;
}

export interface RemoteTagHud {
  id: string;
  name: string;
  hp: number;
  maxHp: number;
  isTeammate: boolean;
  knocked: boolean;
  xPct: number;
  yPct: number;
  dist: number;
}

export interface DamageNumberHud {
  id: number;
  value: number;
  headshot: boolean;
  armorHit: boolean;
  xPct: number;
  yPct: number;
  opacity: number;
}

export interface WeaponSlotState {
  owned: boolean;
  mag: number;
  reserve: number;
  attachments: Record<AttachmentType, boolean>;
}

export interface HudSnapshot {
  phase: GamePhase;
  mode: GameMode;
  heroId: HeroId;
  isMultiplayer: boolean;
  roomCode: string | null;
  teamMode: 'solo' | 'squad';
  myTeam: number;
  isKnocked: boolean;
  knockBleedTimer: number;
  reviveTargetName: string | null;
  reviveProgress: number;
  spectatingName: string | null;
  hp: number;
  maxHp: number;
  ep: number;
  maxEp: number;
  armor: number;
  maxArmor: number;
  helmet: number;
  maxHelmet: number;
  ffCoins: number;
  aliveCount: number;
  totalCount: number;
  kills: number;
  damageDealt: number;
  shotsFired: number;
  shotsHit: number;
  headshots: number;
  survivalTime: number;
  lastRpDelta: number;
  activeWeapon: WeaponId;
  weapons: Record<WeaponId, WeaponSlotState>;
  attachmentBag: Record<AttachmentType, number>;
  canScope: boolean;
  medkits: number;
  inhalers: number;
  glooWalls: number;
  grenades: number;
  nearVending: boolean;
  skillCooldown: number;
  skillMaxCooldown: number;
  skillActiveTimer: number;
  isReloading: boolean;
  reloadProgress: number;
  isHealing: boolean;
  healProgress: number;
  isCrouching: boolean;
  isScoped: boolean;
  isParachuting: boolean;
  dropStage: DropStage;
  planeProgress: number;
  altitude: number;
  zonePhase: number;
  zoneShrinking: boolean;
  zoneTimer: number;
  outsideZone: boolean;
  zoneCenterX: number;
  zoneCenterZ: number;
  zoneRadius: number;
  nextZoneCenterX: number;
  nextZoneCenterZ: number;
  nextZoneRadius: number;
  redZoneActive: boolean;
  redZoneX: number;
  redZoneZ: number;
  redZoneRadius: number;
  inRedZone: boolean;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  compassDeg: number;
  currentPoi: string;
  hitMarkerTimer: number;
  hitMarkerKill: boolean;
  hitMarkerHeadshot: boolean;
  damageFlashTimer: number;
  hitDirAngle: number;
  hitDirTimer: number;
  calloutText: string | null;
  calloutColor: 'gold' | 'red' | 'cyan';
  calloutTimer: number;
  pickupToast: string | null;
  pickupToastTimer: number;
  killFeed: KillFeedItem[];
  minimapHouses: MinimapEntity[];
  minimapShots: MinimapEntity[];
  minimapAirdrops: MinimapEntity[];
  minimapVending: MinimapEntity[];
  minimapFriends: MinimapEntity[];
  remoteTags: RemoteTagHud[];
  damageNumbers: DamageNumberHud[];
  eliminatedBy: string;
  placement: number;
  crosshairSpread: number;
}

export const ISLAND_RADIUS = 155;
export const BOT_COUNT = 15;
export const GLOO_DURATION = 10;

export const ZONE_RADII = [150, 108, 70, 38, 16, 4];
export const ZONE_HOLD_SECONDS = 30;
export const ZONE_SHRINK_SECONDS = 12;

export interface InputState {
  moveX: number;
  moveY: number;
  sprint: boolean;
  firing: boolean;
  jumpPressed: boolean;
  crouchPressed: boolean;
  reloadPressed: boolean;
  medkitPressed: boolean;
  inhalerPressed: boolean;
  glooPressed: boolean;
  grenadePressed: boolean;
  skillPressed: boolean;
  scopePressed: boolean;
  reviveHeld: boolean;
  switchWeapon: WeaponId | null;
  toggleAttachment: AttachmentType | null;
  lookDeltaX: number;
  lookDeltaY: number;
}

export interface GlooWallInstance {
  id: string;
  mesh: THREE.Group;
  collider: ColliderBox;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  life: number;
  maxLife: number;
}
