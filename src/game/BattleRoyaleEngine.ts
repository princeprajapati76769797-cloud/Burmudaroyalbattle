import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SoundEngine } from './audio';
import {
  CharacterRig,
  createAirdropModel,
  createAirplaneModel,
  createAlokAuraMesh,
  createCharacterModel,
  createChronoDomeMesh,
  createClockTowerModel,
  createCloudClusterModel,
  createCrateModel,
  createDeathBoxModel,
  createGlooWallModel,
  createGrenadeMesh,
  createHouseModel,
  createJumpPadModel,
  createKellyDashMesh,
  createLootBoxModel,
  createMultiStoryBuildingModel,
  createPalmTreeModel,
  createParachuteModel,
  createRockClusterModel,
  createShippingContainerModel,
  createVendingMachineModel,
  createWatchtowerModel,
  freezeStaticGroup,
  WalkableSurface,
} from './models';
import { MultiplayerClient } from './MultiplayerClient';
import {
  MpDropStage,
  MpGameMode,
  MpHeroId,
  RoomMemberInfo,
  ServerToClientMsg,
  SyncedBotState,
  TeamMode,
} from './multiplayerTypes';
import {
  createIslandMesh,
  createSkyDomeMesh,
  createWaterBumpTexture,
  createWaterTexture,
  createZoneTexture,
  groundHeightAt,
  HOUSE_PADS,
} from './terrain';
import {
  ATTACHMENTS,
  AttachmentType,
  BOT_COUNT,
  ColliderBox,
  ColliderCylinder,
  DamageNumberHud,
  DEFAULT_SETTINGS,
  DropStage,
  GameMode,
  GamePhase,
  GameSettings,
  GLOO_DURATION,
  GlooWallInstance,
  HEROES,
  HeroId,
  HudSnapshot,
  InputState,
  ISLAND_RADIUS,
  KillFeedItem,
  LootType,
  MinimapEntity,
  RemoteTagHud,
  VENDING_OFFERS,
  VendingItemId,
  WeaponId,
  WEAPONS,
  WeaponSlotState,
  ZONE_HOLD_SECONDS,
  ZONE_RADII,
  ZONE_SHRINK_SECONDS,
} from './types';

function makeSeededRng(seed: number): () => number {
  let s = (seed >>> 0) || 1337;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Pre-allocated math scratch objects (Zero-GC in animation loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _v4 = new THREE.Vector3();
const _muzzle = new THREE.Vector3();
const _projVec = new THREE.Vector3();

interface LootItem {
  id: number;
  type: LootType;
  x: number;
  y: number;
  z: number;
  mesh: THREE.Group;
  floatMesh: THREE.Object3D | null;
  collected: boolean;
  respawnTimer: number;
}

interface TracerFX {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  active: boolean;
}

interface ParticleFX {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  active: boolean;
}

interface RemotePlayerActor {
  id: string;
  name: string;
  heroId: HeroId;
  team: number;
  alive: boolean;
  knocked: boolean;
  hp: number;
  maxHp: number;
  armor: number;
  helmet: number;
  rig: CharacterRig;
  parachuteMesh: THREE.Group;
  alokAura: THREE.Mesh;
  chronoDome: THREE.Mesh;
  kellyDash: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  yaw: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetYaw: number;
  weapon: WeaponId;
  crouch: boolean;
  aim: boolean;
  dropStage: MpDropStage;
  sprint: boolean;
  skillActive: boolean;
  walkPhase: number;
  muzzleFlashTimer: number;
}

interface ShotBlip {
  x: number;
  z: number;
  life: number;
}

interface ActiveGrenade {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  fuse: number;
}

interface AirdropCrate {
  group: THREE.Group;
  chute: THREE.Group;
  smoke: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  landed: boolean;
  looted: boolean;
}

interface DamagePopup {
  id: number;
  value: number;
  headshot: boolean;
  armorHit: boolean;
  wx: number;
  wy: number;
  wz: number;
  life: number;
  maxLife: number;
}

type BotState = 'patrol' | 'loot' | 'combat' | 'cover' | 'flee_zone';

interface BotActor {
  id: string;
  name: string;
  rig: CharacterRig;
  x: number;
  y: number;
  z: number;
  vy: number;
  yaw: number;
  hp: number;
  maxHp: number;
  armor: number;
  helmet: number;
  alive: boolean;
  weapon: WeaponId;
  mag: number;
  reloadTimer: number;
  fireCooldown: number;
  medkits: number;
  glooWalls: number;
  glooCooldown: number;
  healTimer: number;
  state: BotState;
  targetId: string | null; // 'player' or bot.id
  goalX: number;
  goalZ: number;
  decisionTimer: number;
  strafeDir: number;
  strafeTimer: number;
  crouching: boolean;
  hitFlashTimer: number;
  muzzleFlashTimer: number;
  walkPhase: number;
  kills: number;
}

const BOT_NAMES = [
  'Alok-99', 'Kelly-X', 'Hayato', 'Moco-7', 'Chrono',
  'Kobra-04', 'Viper-11', 'Wukong', 'Skyler', 'Kla-Fist',
  'Maxim', 'Paloma', 'Rafael', 'Steffie', 'Xayne-Z',
];

const BOT_OUTFITS: Array<[number, number]> = [
  [0xdc2626, 0x1e293b],
  [0x2563eb, 0x0f172a],
  [0x9333ea, 0x1e1b4b],
  [0xea580c, 0x292524],
  [0x059669, 0x064e3b],
  [0xdb2777, 0x31102f],
  [0xca8a04, 0x1c1917],
];

// Ray vs AABB intersection returning distance or -1
function intersectRayBox(
  ox: number, oy: number, oz: number,
  dx: number, dy: number, dz: number,
  box: ColliderBox,
  maxDist: number
): number {
  let tmin = 0;
  let tmax = maxDist;

  if (Math.abs(dx) < 1e-6) {
    if (ox < box.minX || ox > box.maxX) return -1;
  } else {
    const inv = 1 / dx;
    let t1 = (box.minX - ox) * inv;
    let t2 = (box.maxX - ox) * inv;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return -1;
  }

  if (Math.abs(dy) < 1e-6) {
    if (oy < box.minY || oy > box.maxY) return -1;
  } else {
    const inv = 1 / dy;
    let t1 = (box.minY - oy) * inv;
    let t2 = (box.maxY - oy) * inv;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return -1;
  }

  if (Math.abs(dz) < 1e-6) {
    if (oz < box.minZ || oz > box.maxZ) return -1;
  } else {
    const inv = 1 / dz;
    let t1 = (box.minZ - oz) * inv;
    let t2 = (box.maxZ - oz) * inv;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return -1;
  }

  return tmin;
}

// Ray vs finite vertical cylinder returning hit distance or -1
function intersectRayCylinder(
  ox: number, oy: number, oz: number,
  dx: number, dy: number, dz: number,
  cx: number, cz: number, radius: number, maxY: number,
  maxDist: number
): number {
  const rx = ox - cx;
  const rz = oz - cz;
  const a = dx * dx + dz * dz;
  if (a < 1e-6) return -1;
  const b = 2 * (rx * dx + rz * dz);
  const c = rx * rx + rz * rz - radius * radius;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return -1;
  const sqrtD = Math.sqrt(disc);
  const t = (-b - sqrtD) / (2 * a);
  if (t < 0 || t > maxDist) return -1;
  const hitY = oy + dy * t;
  if (hitY < -4 || hitY > maxY) return -1;
  return t;
}

export class BattleRoyaleEngine {
  private container: HTMLElement;
  private onHudUpdate: (hud: HudSnapshot) => void;
  public sound: SoundEngine;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private isSoftwareGl = false;
  private frameId = 0;
  private clock = new THREE.Clock();
  private disposed = false;

  // World geometry & colliders
  private sunLight!: THREE.DirectionalLight;
  private waterMesh!: THREE.Mesh;
  private waterTex!: THREE.CanvasTexture;
  private waterBumpTex!: THREE.CanvasTexture;
  private zoneMesh!: THREE.Mesh;
  private zoneDomeMesh!: THREE.Mesh;
  private zoneRingMesh!: THREE.Mesh;
  private zoneTex!: THREE.CanvasTexture;
  private boxColliders: ColliderBox[] = [];
  private cylColliders: ColliderCylinder[] = [];
  private walkables: WalkableSurface[] = [];
  private coverSpots: Array<{ x: number; z: number }> = [];
  private minimapHouses: MinimapEntity[] = [];
  private vendingSpots: Array<{ x: number; z: number; name: string }> = [];
  private jumpPads: Array<{ x: number; y: number; z: number; yaw: number; cooldown: number }> = [];
  private deathBoxes: THREE.Group[] = [];
  private clouds: THREE.Group[] = [];
  private airplaneGroup!: THREE.Group;
  private airplaneProps: THREE.Group[] = [];
  private planeProgress = 0;
  private resizeObserver?: ResizeObserver;

  // Dynamic entities
  private lootItems: LootItem[] = [];
  private glooWalls: GlooWallInstance[] = [];
  private glooBoxes: ColliderBox[] = [];
  private tracers: TracerFX[] = [];
  private particles: ParticleFX[] = [];
  private shotBlips: ShotBlip[] = [];
  private activeGrenades: ActiveGrenade[] = [];
  private airdrops: AirdropCrate[] = [];
  private airdropTimer = 26;
  private damagePopups: DamagePopup[] = [];
  private damagePopupSeq = 1;

  // Player state
  private phase: GamePhase = 'title';
  private mode: GameMode = 'classic';
  private heroId: HeroId = 'alok';
  private lobbyYawOffset = 0;
  private dropStage: DropStage = 'ground';
  private dropStageTimer = 0;
  private playerRig!: CharacterRig;
  private parachuteMesh!: THREE.Group;
  private alokAuraMesh!: THREE.Mesh;
  private chronoDomeMesh!: THREE.Mesh;
  private kellyDashMesh!: THREE.Mesh;

  // Multiplayer & Squad state
  private mpClient: MultiplayerClient | null = null;
  private mpUnsub?: () => void;
  private isMultiplayer = false;
  private mpIsHost = true;
  private mpMyId = '';
  private mpRoomCode: string | null = null;
  private mpTeamMode: 'solo' | 'squad' = 'solo';
  private mpMyTeam = 0;
  private mpFillBots = true;
  private mpBotCount = BOT_COUNT;
  private matchRng: () => number = Math.random;
  private remotePlayers = new Map<string, RemotePlayerActor>();
  private stateSyncAccum = 0;
  private botSyncAccum = 0;
  private isKnocked = false;
  private knockBleedTimer = 0;
  private reviveTargetId: string | null = null;
  private reviveTargetName: string | null = null;
  private reviveProgress = 0;
  private spectatingId: string | null = null;
  private onMpMatchEnded?: (payload: Extract<ServerToClientMsg, { type: 'match:ended' }>) => void;
  private playerX = 0;
  private playerY = 115;
  private playerZ = 0;
  private playerVy = 0;
  private launchVx = 0;
  private launchVz = 0;
  private playerYaw = 0;
  private cameraPitch = 0.16;
  private currentFov = 62;
  private camPosCurrent = new THREE.Vector3(0, 120, 10);
  private camLookCurrent = new THREE.Vector3(0, 115, 0);
  private cameraShake = 0;
  private recoilPitch = 0;
  private playerMuzzleFlashTimer = 0;

  private hp = 200;
  private maxHp = 200;
  private ep = 0;
  private maxEp = 200;
  private epHealAccum = 0;
  private armor = 40;
  private maxArmor = 100;
  private helmet = 40;
  private maxHelmet = 100;
  private ffCoins = 200;
  private lastRpDelta = 0;
  private kills = 0;
  private damageDealt = 0;
  private shotsFired = 0;
  private shotsHit = 0;
  private headshots = 0;
  private survivalTime = 0;
  private activeWeapon: WeaponId = 'ar';
  private weaponSlots: Record<WeaponId, WeaponSlotState> = {
    ar: { owned: true, mag: 30, reserve: 90, attachments: { scope: false, suppressor: false, ext_mag: false } },
    smg: { owned: false, mag: 32, reserve: 96, attachments: { scope: false, suppressor: false, ext_mag: false } },
    shotgun: { owned: false, mag: 4, reserve: 16, attachments: { scope: false, suppressor: false, ext_mag: false } },
    sniper: { owned: false, mag: 5, reserve: 15, attachments: { scope: false, suppressor: false, ext_mag: false } },
  };
  private attachmentBag: Record<AttachmentType, number> = {
    scope: 0,
    suppressor: 0,
    ext_mag: 0,
  };
  private medkits = 1;
  private inhalers = 2;
  private glooWallsCount = 2;
  private grenades = 2;
  private skillCooldown = 0;
  private skillActiveTimer = 0;
  private fireCooldown = 0;
  private semiAutoLock = false;
  private isReloading = false;
  private reloadTimer = 0;
  private isHealing = false;
  private healTimer = 0;
  private isCrouching = false;
  private isScoped = false;
  private grounded = false;
  private walkPhase = 0;

  // Zone & Red Danger Zone state
  private zonePhase = 0;
  private zoneShrinking = false;
  private zoneTimer = ZONE_HOLD_SECONDS;
  private zoneCenterX = 0;
  private zoneCenterZ = 0;
  private zoneRadius = ZONE_RADII[0];
  private startZoneCenterX = 0;
  private startZoneCenterZ = 0;
  private startZoneRadius = ZONE_RADII[0];
  private nextZoneCenterX = 0;
  private nextZoneCenterZ = 0;
  private nextZoneRadius = ZONE_RADII[1];
  private zoneDamageAccum = 0;
  private redZoneActive = false;
  private redZoneX = 0;
  private redZoneZ = 0;
  private redZoneRadius = 26;
  private redZoneTimer = 24;
  private redZoneBombAccum = 0;
  private redZoneMesh!: THREE.Mesh;

  // Bots
  private bots: BotActor[] = [];
  private killFeed: KillFeedItem[] = [];
  private killFeedSeq = 1;
  private eliminatedBy = '';
  private placement = 1;

  // Feedback timers
  private hitMarkerTimer = 0;
  private hitMarkerKill = false;
  private hitMarkerHeadshot = false;
  private damageFlashTimer = 0;
  private hitDirAngle = 0;
  private hitDirTimer = 0;
  private calloutText: string | null = null;
  private calloutColor: 'gold' | 'red' | 'cyan' = 'gold';
  private calloutTimer = 0;
  private firstBloodDone = false;
  private streakCount = 0;
  private streakTimer = 0;
  private pickupToast: string | null = null;
  private pickupToastTimer = 0;
  private hudEmitAccum = 0;
  private titleOrbitAngle = 0;

  // Input state
  private keys = new Set<string>();
  public input: InputState = {
    moveX: 0,
    moveY: 0,
    sprint: false,
    firing: false,
    jumpPressed: false,
    crouchPressed: false,
    reloadPressed: false,
    medkitPressed: false,
    inhalerPressed: false,
    glooPressed: false,
    grenadePressed: false,
    skillPressed: false,
    scopePressed: false,
    reviveHeld: false,
    switchWeapon: null,
    toggleAttachment: null,
    lookDeltaX: 0,
    lookDeltaY: 0,
  };
  private pointerLocked = false;
  private mouseDragLooking = false;
  private lastMouseX = 0;
  private lastMouseY = 0;

  // Shared FX geometries & materials (pooled)
  private tracerGeo = new THREE.BoxGeometry(0.07, 0.07, 1.8);
  private tracerMatPlayer = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  private tracerMatBot = new THREE.MeshBasicMaterial({ color: 0xf97316 });
  private particleGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
  private particleMats = new Map<number, THREE.MeshBasicMaterial>();
  private settings: GameSettings = { ...DEFAULT_SETTINGS };
  private onMatchComplete?: (won: boolean, kills: number, damage: number, rpDelta: number) => void;

  constructor(
    container: HTMLElement,
    onHudUpdate: (hud: HudSnapshot) => void,
    initialSettings?: GameSettings,
    initialHero?: HeroId,
    onMatchComplete?: (won: boolean, kills: number, damage: number, rpDelta: number) => void
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onMatchComplete = onMatchComplete;
    this.sound = new SoundEngine();
    if (initialSettings) {
      this.settings = { ...initialSettings };
    }
    if (initialHero && HEROES[initialHero]) {
      this.heroId = initialHero;
    }

    this.initRendererAndScene();
    this.buildWorld();
    this.initFxPools();
    this.initPlayerRig();
    this.syncHeroGear(this.heroId);
    this.spawnInitialLoot();
    this.spawnBots();
    this.bindInputListeners();
    this.applySettings(this.settings);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.emitHud();
    this.clock.start();
    this.tick();
  }

  private initFxPools(): void {
    for (let i = 0; i < 48; i++) {
      const mesh = new THREE.Mesh(this.tracerGeo, this.tracerMatPlayer);
      mesh.visible = false;
      this.scene.add(mesh);
      this.tracers.push({ mesh, vel: new THREE.Vector3(), life: 0, active: false });
    }
    const defaultMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });
    this.particleMats.set(0xfde68a, defaultMat);
    for (let i = 0; i < 72; i++) {
      const mesh = new THREE.Mesh(this.particleGeo, defaultMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particles.push({ mesh, vel: new THREE.Vector3(), life: 0, maxLife: 0.35, active: false });
    }
  }

  public attachMultiplayer(
    client: MultiplayerClient | null,
    onMpMatchEnded?: (payload: Extract<ServerToClientMsg, { type: 'match:ended' }>) => void
  ): void {
    this.mpUnsub?.();
    this.mpClient = client;
    this.onMpMatchEnded = onMpMatchEnded;
    if (client) {
      this.mpUnsub = client.addListener((msg) => this.handleServerMessage(msg));
    }
  }

  public resetToTitle(): void {
    this.phase = 'title';
    this.isMultiplayer = false;
    this.mpRoomCode = null;
    this.isKnocked = false;
    this.spectatingId = null;
    this.clearRemotePlayers();
    this.sound.stopAirLoop();
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
    this.emitHud();
  }

  private clearRemotePlayers(): void {
    for (const rp of this.remotePlayers.values()) {
      this.scene.remove(rp.rig.root);
    }
    this.remotePlayers.clear();
  }

  public startMultiplayerMatch(payload: {
    seed: number;
    mode: MpGameMode;
    teamMode: TeamMode;
    fillBots: boolean;
    members: RoomMemberInfo[];
    myId: string;
    roomCode: string;
  }): void {
    this.isMultiplayer = true;
    this.mpRoomCode = payload.roomCode;
    this.mpTeamMode = payload.teamMode;
    this.mpFillBots = payload.fillBots;
    this.mpMyId = payload.myId;
    this.mode = payload.mode;
    const me = payload.members.find((m) => m.id === payload.myId);
    this.mpIsHost = Boolean(me?.isHost);
    this.mpMyTeam = me?.team ?? 0;
    this.mpBotCount = payload.fillBots ? Math.max(0, 16 - payload.members.length) : 0;
    this.matchRng = makeSeededRng(payload.seed);

    this.clearRemotePlayers();
    for (const m of payload.members) {
      if (m.id === payload.myId) {
        this.heroId = HEROES[m.heroId] ? m.heroId : this.heroId;
        this.syncHeroGear(this.heroId);
        continue;
      }
      this.spawnRemotePlayerActor(m);
    }

    this.startMatchCore();
  }

  private spawnRemotePlayerActor(m: RoomMemberInfo): void {
    const hCfg = HEROES[m.heroId] ?? HEROES.alok;
    const rig = createCharacterModel(hCfg.shirtColor, hCfg.helmetColor);
    rig.alokGear.visible = m.heroId === 'alok';
    rig.chronoGear.visible = m.heroId === 'chrono';
    rig.skylerGear.visible = m.heroId === 'skyler';
    rig.kellyGear.visible = m.heroId === 'kelly';
    this.setRigWeapon(rig, m.weapon);

    const parachuteMesh = createParachuteModel();
    parachuteMesh.visible = false;
    rig.root.add(parachuteMesh);

    const alokAura = createAlokAuraMesh();
    rig.root.add(alokAura);
    const chronoDome = createChronoDomeMesh();
    rig.root.add(chronoDome);
    const kellyDash = createKellyDashMesh();
    rig.root.add(kellyDash);

    rig.root.position.set(m.x, m.y, m.z);
    rig.root.visible = false;
    this.scene.add(rig.root);

    this.remotePlayers.set(m.id, {
      id: m.id,
      name: m.name,
      heroId: m.heroId,
      team: m.team,
      alive: m.alive,
      knocked: m.knocked,
      hp: m.hp,
      maxHp: m.maxHp,
      armor: m.armor,
      helmet: m.helmet,
      rig,
      parachuteMesh,
      alokAura,
      chronoDome,
      kellyDash,
      x: m.x,
      y: m.y,
      z: m.z,
      yaw: m.yaw,
      targetX: m.x,
      targetY: m.y,
      targetZ: m.z,
      targetYaw: m.yaw,
      weapon: m.weapon,
      crouch: m.crouch,
      aim: m.aim,
      dropStage: m.dropStage,
      sprint: m.sprint,
      skillActive: m.skillActive,
      walkPhase: 0,
      muzzleFlashTimer: 0,
    });
  }

  private handleServerMessage(msg: ServerToClientMsg): void {
    if (!this.isMultiplayer && msg.type !== 'match:start') return;

    switch (msg.type) {
      case 'player:delta': {
        const rp = this.remotePlayers.get(msg.id);
        if (!rp) break;
        rp.targetX = msg.x;
        rp.targetY = msg.y;
        rp.targetZ = msg.z;
        rp.targetYaw = msg.yaw;
        if (rp.weapon !== msg.weapon) {
          rp.weapon = msg.weapon;
          this.setRigWeapon(rp.rig, msg.weapon);
        }
        rp.crouch = msg.crouch;
        rp.aim = msg.aim;
        rp.dropStage = msg.dropStage;
        rp.sprint = msg.sprint;
        rp.skillActive = msg.skillActive;
        rp.alokAura.visible = msg.skillActive && rp.heroId === 'alok';
        rp.chronoDome.visible = msg.skillActive && rp.heroId === 'chrono';
        rp.kellyDash.visible = msg.skillActive && rp.heroId === 'kelly';
        break;
      }
      case 'fx:shot': {
        const rp = this.remotePlayers.get(msg.shooterId);
        if (rp) rp.muzzleFlashTimer = 0.055;
        const distP = Math.hypot(msg.ox - this.playerX, msg.oz - this.playerZ);
        this.sound.playGunshot(msg.weapon, distP, msg.suppressed);
        if (!msg.suppressed) {
          this.shotBlips.push({ x: msg.ox, z: msg.oz, life: 1.4 });
        }
        _v1.set(msg.ox, msg.oy, msg.oz);
        _v2.set(msg.dx, msg.dy, msg.dz).normalize();
        const hit = this.castShotRay(msg.ox, msg.oy, msg.oz, _v2.x, _v2.y, _v2.z, WEAPONS[msg.weapon].range, msg.shooterId, false);
        this.spawnTracer(_v1, _v2, hit.dist, WEAPONS[msg.weapon].bulletSpeed, false);
        break;
      }
      case 'combat:damaged': {
        if (msg.targetId === this.mpMyId) {
          this.hp = msg.hp;
          this.armor = msg.armor;
          this.helmet = msg.helmet;
          if (msg.shooterId !== 'zone') {
            this.damageFlashTimer = 0.25;
            this.cameraShake = Math.max(this.cameraShake, 0.22);
            this.sound.playPlayerHurt();
            if (msg.shooterX !== undefined && msg.shooterZ !== undefined) {
              const ang = Math.atan2(-(msg.shooterX - this.playerX), -(msg.shooterZ - this.playerZ));
              this.hitDirAngle = this.playerYaw - ang;
              this.hitDirTimer = 0.9;
            }
          }
        } else {
          const rp = this.remotePlayers.get(msg.targetId);
          if (rp) {
            rp.hp = msg.hp;
            rp.armor = msg.armor;
            rp.helmet = msg.helmet;
          }
        }
        if (msg.shooterId === this.mpMyId) {
          this.shotsHit++;
          this.damageDealt += msg.dmg;
          this.hitMarkerTimer = 0.2;
          this.hitMarkerKill = msg.hp <= 0;
          this.hitMarkerHeadshot = msg.headshot;
          if (msg.headshot) this.sound.playHeadshot();
          else this.sound.playHitmarker(msg.hp <= 0);
          const rp = this.remotePlayers.get(msg.targetId);
          if (rp && this.damagePopups.length < 12) {
            this.damagePopups.push({
              id: this.damagePopupSeq++,
              value: msg.dmg,
              headshot: msg.headshot,
              armorHit: msg.armorHit,
              wx: rp.x + (Math.random() - 0.5) * 0.4,
              wy: rp.y + (msg.headshot ? 1.95 : 1.35),
              wz: rp.z + (Math.random() - 0.5) * 0.4,
              life: 0.72,
              maxLife: 0.72,
            });
          }
        }
        break;
      }
      case 'combat:knocked': {
        if (msg.targetId === this.mpMyId) {
          this.isKnocked = true;
          this.knockBleedTimer = 25;
          this.hp = 100;
          this.isReloading = false;
          this.isHealing = false;
          this.isScoped = false;
          this.triggerCallout('KNOCKED DOWN!', 'red');
          this.showToast(`Knocked by ${msg.attackerName}! Wait for revive!`);
        } else {
          const rp = this.remotePlayers.get(msg.targetId);
          if (rp) {
            rp.knocked = true;
            rp.hp = 100;
          }
          if (msg.attackerId === this.mpMyId) {
            this.triggerCallout(`KNOCKED ${msg.targetName}!`, 'gold');
          }
        }
        break;
      }
      case 'combat:revived': {
        if (msg.targetId === this.mpMyId) {
          this.isKnocked = false;
          this.hp = msg.hp;
          this.triggerCallout('REVIVED!', 'cyan');
          this.showToast(`Revived by ${msg.reviverName}!`);
        } else {
          const rp = this.remotePlayers.get(msg.targetId);
          if (rp) {
            rp.knocked = false;
            rp.hp = msg.hp;
          }
        }
        break;
      }
      case 'combat:elim': {
        this.pushKillFeed(
          msg.killerName,
          msg.victimName,
          msg.headshot ? `${msg.weapon} HS` : msg.weapon,
          msg.killerId === this.mpMyId,
          msg.victimId === this.mpMyId
        );
        if (msg.killerId === this.mpMyId) {
          this.kills = msg.killsByKiller || this.kills + 1;
          this.ffCoins += 150;
          if (msg.headshot) this.headshots++;
          this.triggerCallout(msg.headshot ? 'HEADSHOT ELIMINATION!' : 'ELIMINATED!', 'gold');
        }
        const dbY = groundHeightAt(msg.x, msg.z);
        const db = createDeathBoxModel();
        db.position.set(msg.x, dbY, msg.z);
        this.scene.add(db);
        this.deathBoxes.push(db);

        if (msg.victimId === this.mpMyId) {
          this.hp = 0;
          this.isKnocked = false;
          this.eliminatedBy = msg.killerName;
          this.playerRig.root.visible = false;
          const aliveTeammate =
            this.mpTeamMode === 'squad'
              ? Array.from(this.remotePlayers.values()).find((r) => r.alive && r.team === this.mpMyTeam)
              : undefined;
          if (aliveTeammate) {
            this.spectatingId = aliveTeammate.id;
            this.showToast(`Spectating ${aliveTeammate.name}...`);
          } else {
            this.phase = 'gameover';
            this.sound.stopAirLoop();
            if (document.pointerLockElement === this.renderer.domElement) {
              document.exitPointerLock();
            }
          }
        } else {
          const rp = this.remotePlayers.get(msg.victimId);
          if (rp) {
            rp.alive = false;
            rp.knocked = false;
            rp.rig.root.visible = false;
            if (this.spectatingId === rp.id) {
              const nextMate = Array.from(this.remotePlayers.values()).find(
                (r) => r.alive && r.team === this.mpMyTeam
              );
              this.spectatingId = nextMate ? nextMate.id : null;
            }
          }
        }
        break;
      }
      case 'gloo:spawned': {
        this.deployGlooForActor(msg.x, msg.z, msg.yaw, msg.glooId, true);
        break;
      }
      case 'gloo:destroyed': {
        const gw = this.glooWalls.find((g) => g.id === msg.glooId);
        if (gw) gw.hp = 0;
        break;
      }
      case 'grenade:spawned': {
        const mesh = createGrenadeMesh();
        mesh.position.set(msg.sx, msg.sy, msg.sz);
        this.scene.add(mesh);
        this.activeGrenades.push({
          mesh,
          x: msg.sx,
          y: msg.sy,
          z: msg.sz,
          vx: msg.vx,
          vy: msg.vy,
          vz: msg.vz,
          fuse: 1.9,
        });
        break;
      }
      case 'skill:used': {
        const rp = this.remotePlayers.get(msg.playerId);
        if (rp && msg.heroId === 'skyler') {
          this.spawnImpactParticles(rp.x, rp.y + 1.2, rp.z, 0xfb7185, 10);
        }
        break;
      }
      case 'loot:collected': {
        const item = this.lootItems.find((l) => l.id === msg.lootId);
        if (item && !item.collected) {
          item.collected = true;
          item.mesh.visible = false;
        }
        break;
      }
      case 'bots:snapshot': {
        if (!this.mpIsHost) {
          this.applyBotSnapshot(msg.bots);
        }
        break;
      }
      case 'bots:kill_feed': {
        this.pushKillFeed(msg.killer, msg.victim, msg.weapon, false, false);
        break;
      }
      case 'bot:damage': {
        if (this.mpIsHost) {
          const b = this.bots.find((x) => x.id === msg.botId);
          if (b && b.alive) {
            this.applyDamageToBot(b, msg.dmg, msg.shooterName, msg.weapon, false, msg.headshot);
          }
        }
        break;
      }
      case 'match:ended': {
        if (!this.isMultiplayer) break;
        const iWon = msg.winnerIds.includes(this.mpMyId);
        this.phase = iWon ? 'victory' : 'gameover';
        this.placement = iWon ? 1 : 2;
        this.sound.stopAirLoop();
        if (iWon) this.sound.playVictory();
        if (document.pointerLockElement === this.renderer.domElement) {
          document.exitPointerLock();
        }
        this.lastRpDelta = iWon ? 55 + this.kills * 6 : Math.max(-10, this.kills * 5 - 4);
        this.onMatchComplete?.(iWon, this.kills, this.damageDealt, this.lastRpDelta);
        this.onMpMatchEnded?.(msg);
        this.emitHud();
        break;
      }
    }
  }

  private applyBotSnapshot(snapshot: SyncedBotState[]): void {
    const byId = new Map(snapshot.map((s) => [s.id, s]));
    for (const b of this.bots) {
      const s = byId.get(b.id);
      if (!s) continue;
      b.alive = s.alive;
      b.rig.root.visible = s.alive;
      b.hp = s.hp;
      b.armor = s.armor;
      b.helmet = s.helmet;
      b.crouching = s.crouching;
      b.muzzleFlashTimer = s.firing ? 0.06 : 0;
      if (b.weapon !== s.weapon) {
        b.weapon = s.weapon;
        this.setRigWeapon(b.rig, s.weapon);
      }
      const dx = s.x - b.x;
      const dz = s.z - b.z;
      b.x += dx * 0.45;
      b.y += (s.y - b.y) * 0.45;
      b.z += dz * 0.45;
      b.yaw = this.lerpAngle(b.yaw, s.yaw, 0.45);
      if (Math.hypot(dx, dz) > 0.03) {
        b.walkPhase += Math.hypot(dx, dz) * 2.2;
      }
    }
  }

  public setMode(mode: GameMode): void {
    this.mode = mode;
    this.emitHud();
  }

  public rotateLobbyHero(deltaX: number): void {
    this.lobbyYawOffset += deltaX * 0.012;
  }

  private syncHeroGear(heroId: HeroId): void {
    if (!this.playerRig) return;
    const h = HEROES[heroId];
    this.playerRig.shirtMat.color.setHex(h.shirtColor);
    this.playerRig.helmetMat.color.setHex(h.helmetColor);
    this.playerRig.alokGear.visible = heroId === 'alok';
    this.playerRig.chronoGear.visible = heroId === 'chrono';
    this.playerRig.skylerGear.visible = heroId === 'skyler';
    this.playerRig.kellyGear.visible = heroId === 'kelly';
  }

  public setHero(heroId: HeroId): void {
    if (!HEROES[heroId]) return;
    this.heroId = heroId;
    this.syncHeroGear(heroId);
    this.emitHud();
  }

  public buyFromVending(itemId: VendingItemId): boolean {
    if (this.phase !== 'playing' || this.isKnocked) return false;
    const near = this.vendingSpots.some((v) => Math.hypot(this.playerX - v.x, this.playerZ - v.z) < 4.5);
    if (!near) {
      this.showToast('Move closer to an Arsenal Vending Machine');
      return false;
    }
    const offer = VENDING_OFFERS.find((o) => o.id === itemId);
    if (!offer) return false;
    if (this.ffCoins < offer.cost) {
      this.showToast(`Need ${offer.cost} FF Coins!`);
      return false;
    }

    this.ffCoins -= offer.cost;
    this.sound.playPurchase();

    if (itemId === 'awm') {
      const awm = this.weaponSlots.sniper;
      const had = awm.owned;
      awm.owned = true;
      awm.reserve += 15;
      if (!had) awm.mag = WEAPONS.sniper.magSize;
      if (!awm.attachments.scope) this.equipAttachmentOnWeapon('sniper', 'scope');
      this.activeWeapon = 'sniper';
      this.setRigWeapon(this.playerRig, 'sniper');
      this.syncPlayerWeaponAttachments();
    } else if (itemId === 'vest3') {
      this.armor = this.maxArmor;
      this.helmet = this.maxHelmet;
      if (this.isMultiplayer) this.mpClient?.send({ type: 'player:heal', hpGain: 0, armorSet: 100, helmetSet: 100 });
    } else if (itemId === 'gloo3') {
      this.glooWallsCount = Math.min(8, this.glooWallsCount + 3);
    } else if (itemId === 'inhaler_pack') {
      this.inhalers = Math.min(6, this.inhalers + 2);
      this.medkits = Math.min(6, this.medkits + 1);
    }

    this.showToast(`Purchased ${offer.label}!`);
    this.emitHud();
    return true;
  }

  public applySettings(next: GameSettings): void {
    this.settings = { ...next };
    this.sound.setMasterVolume(next.masterVolume);

    if (!this.renderer || !this.sunLight) return;

    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.sunLight.castShadow = false;
    } else {
      const dprCap =
        next.graphicsQuality === 'smooth'
          ? 1
          : next.graphicsQuality === 'standard'
            ? 1.25
            : 2;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
      const wantShadows = next.shadowsEnabled && next.graphicsQuality !== 'smooth';
      this.renderer.shadowMap.enabled = wantShadows;
      this.sunLight.castShadow = wantShadows;
      const mapDim = next.graphicsQuality === 'ultra' ? 1536 : 1024;
      if (this.sunLight.shadow.mapSize.width !== mapDim) {
        this.sunLight.shadow.mapSize.set(mapDim, mapDim);
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
      this.renderer.shadowMap.needsUpdate = true;
    }

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
  }

  public getPhase(): GamePhase {
    return this.phase;
  }

  private initRendererAndScene(): void {
    this.isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(this.container.clientWidth || window.innerWidth, this.container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const skyColor = 0x7dd3fc;
    this.scene.background = new THREE.Color(skyColor);
    this.scene.fog = new THREE.FogExp2(skyColor, 0.0036);

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(62, w / h, 0.2, 560);

    // Studio environment reflections for crisp sunlight sheen on water & metal
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // 3-point outdoor tropical daylight rig
    const hemi = new THREE.HemisphereLight(0xcbeafe, 0x785a3c, 0.85);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 1.65);
    this.sunLight.position.set(85, 130, 65);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    const d = 95;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 15;
    this.sunLight.shadow.camera.far = 310;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const rim = new THREE.DirectionalLight(0x93c5fd, 0.42);
    rim.position.set(-70, 50, -80);
    this.scene.add(rim);
  }

  private buildWorld(): void {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    // Atmospheric Sky Dome with Sun Disc & Horizon Haze
    this.scene.add(createSkyDomeMesh());

    // Detailed 3D Island terrain with Bermuda paved roads & ground detail texture
    const island = createIslandMesh(maxAniso);
    this.scene.add(island);
    freezeStaticGroup(island);

    // Ocean water plane (opaque for zero alpha-overdraw lag)
    this.waterTex = createWaterTexture(maxAniso);
    this.waterBumpTex = createWaterBumpTexture(maxAniso);
    const waterMat = new THREE.MeshStandardMaterial({
      map: this.waterTex,
      bumpMap: this.waterBumpTex,
      bumpScale: 0.2,
      color: 0x0ea5e9,
      roughness: 0.09,
      metalness: 0.44,
      envMapIntensity: 1.5,
      transparent: false,
    });
    this.waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(980, 980), waterMat);
    this.waterMesh.rotation.x = -Math.PI / 2;
    this.waterMesh.position.y = -0.18;
    this.waterMesh.receiveShadow = true;
    this.scene.add(this.waterMesh);
    freezeStaticGroup(this.waterMesh);

    // Clouds & Drop Airplane
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2;
      const rad = 75 + (i % 3) * 48;
      const cloud = createCloudClusterModel();
      cloud.position.set(Math.cos(ang) * rad, 82 + (i % 4) * 5, Math.sin(ang) * rad);
      cloud.rotation.y = ang;
      this.scene.add(cloud);
      this.clouds.push(cloud);
    }

    const plane = createAirplaneModel();
    this.airplaneGroup = plane.group;
    this.airplaneProps = plane.props;
    this.airplaneGroup.position.set(-100, 108, -55);
    this.airplaneGroup.lookAt(100, 108, 55);
    this.scene.add(this.airplaneGroup);

    // Bermuda Clock Tower, Multi-story buildings, watchtowers, shipping container yards, villas & huts
    const containerPalette = [0xdc2626, 0x2563eb, 0xd97706, 0x0f766e];
    HOUSE_PADS.forEach((pad, idx) => {
      const yaw = pad.kind === 'clocktower' ? 0 : (idx % 4) * (Math.PI / 2);
      if (pad.kind === 'clocktower') {
        const { group, colliders, walkables } = createClockTowerModel(pad.x, pad.height, pad.z, yaw);
        this.scene.add(group);
        freezeStaticGroup(group);
        this.boxColliders.push(...colliders);
        this.walkables.push(...walkables);
      } else if (pad.kind === 'multi') {
        const { group, colliders, walkables } = createMultiStoryBuildingModel(pad.x, pad.height, pad.z, yaw);
        this.scene.add(group);
        freezeStaticGroup(group);
        this.boxColliders.push(...colliders);
        this.walkables.push(...walkables);
      } else if (pad.kind === 'watchtower') {
        const { group, colliders, walkables } = createWatchtowerModel(pad.x, pad.height, pad.z, yaw);
        this.scene.add(group);
        freezeStaticGroup(group);
        this.boxColliders.push(...colliders);
        this.walkables.push(...walkables);
      } else if (pad.kind === 'depot') {
        const offsets: Array<[number, number, number]> = [
          [-3.8, -2.5, 0],
          [3.6, 2.2, Math.PI / 2],
          [-2.5, 4.4, 0],
        ];
        offsets.forEach(([ox, oz, cyaw], cIdx) => {
          const { group, collider, walkable } = createShippingContainerModel(
            pad.x + ox,
            pad.height,
            pad.z + oz,
            cyaw,
            containerPalette[cIdx % containerPalette.length]
          );
          this.scene.add(group);
          freezeStaticGroup(group);
          this.boxColliders.push(collider);
          this.walkables.push(walkable);
        });
      } else {
        const { group, colliders } = createHouseModel(pad.x, pad.height, pad.z, yaw, pad.kind);
        this.scene.add(group);
        freezeStaticGroup(group);
        this.boxColliders.push(...colliders);
      }
      this.coverSpots.push({ x: pad.x + 7, z: pad.z }, { x: pad.x - 7, z: pad.z });
      this.minimapHouses.push({ x: pad.x, z: pad.z, type: 'house', label: pad.name });
    });

    // Arsenal Vending Machines at major POIs (Clock Tower, Peak, Factory, Bimasakti)
    const vendingCoords: Array<[number, number, string]> = [
      [8.5, 7.5, 'Clock Tower Shop'],
      [-48, -36, 'Peak Shop'],
      [50, -39, 'Factory Shop'],
      [44, 46, 'Bimasakti Shop'],
    ];
    for (const [vx, vz, vname] of vendingCoords) {
      const vy = groundHeightAt(vx, vz);
      const vm = createVendingMachineModel();
      vm.position.set(vx, vy, vz);
      vm.lookAt(0, vy, 0);
      this.scene.add(vm);
      freezeStaticGroup(vm);
      this.boxColliders.push({
        minX: vx - 0.75,
        maxX: vx + 0.75,
        minY: vy,
        maxY: vy + 2.5,
        minZ: vz - 0.75,
        maxZ: vz + 0.75,
        cx: vx,
        cz: vz,
        halfSpan: 0.75,
        blocksBullets: true,
        blocksMovement: true,
      });
      this.vendingSpots.push({ x: vx, z: vz, name: vname });
    }

    // Blue Launch Jump Pads across Bermuda
    const padCoords: Array<[number, number]> = [
      [-28, -24],
      [30, -24],
      [-32, 28],
      [28, 30],
      [4, -66],
    ];
    for (const [jx, jz] of padCoords) {
      const jy = groundHeightAt(jx, jz);
      const jp = createJumpPadModel();
      jp.position.set(jx, jy, jz);
      this.scene.add(jp);
      freezeStaticGroup(jp);
      const yawToCenter = Math.atan2(jx, jz);
      this.jumpPads.push({ x: jx, y: jy, z: jz, yaw: yawToCenter, cooldown: 0 });
    }

    // Deterministic seeded PRNG for reproducible island layout
    let seed = 42197;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const nearPad = (x: number, z: number, minD: number) =>
      HOUSE_PADS.some((p) => Math.hypot(x - p.x, z - p.z) < p.radius + minD);

    // Standalone Tactical Shipping Containers (~10)
    for (let i = 0; i < 10; i++) {
      const angle = (i / 10) * Math.PI * 2 + 0.35;
      const dist = 32 + (i % 3) * 26;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      if (nearPad(x, z, 4)) continue;
      const y = groundHeightAt(x, z);
      if (y < 0.7) continue;
      const cyaw = (i % 2) * (Math.PI / 2);
      const { group, collider, walkable } = createShippingContainerModel(
        x, y, z, cyaw, containerPalette[i % containerPalette.length]
      );
      this.scene.add(group);
      freezeStaticGroup(group);
      this.boxColliders.push(collider);
      this.walkables.push(walkable);
      this.coverSpots.push({ x: x + 2.5, z });
    }

    // Wooden Crates (~34)
    for (let i = 0; i < 34; i++) {
      const angle = rand() * Math.PI * 2;
      const dist = 14 + rand() * (ISLAND_RADIUS * 0.74);
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      if (nearPad(x, z, 1.8)) continue;
      const y = groundHeightAt(x, z);
      if (y < 0.45) continue;
      const size = 1.45 + rand() * 0.45;
      const { group, collider } = createCrateModel(x, y, z, size, rand() * Math.PI);
      this.scene.add(group);
      freezeStaticGroup(group);
      this.boxColliders.push(collider);
      this.coverSpots.push({ x, z });
    }

    // Rock Clusters (~34)
    for (let i = 0; i < 34; i++) {
      const angle = rand() * Math.PI * 2;
      const dist = 18 + rand() * (ISLAND_RADIUS * 0.8);
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      if (nearPad(x, z, 2.5)) continue;
      const y = groundHeightAt(x, z);
      if (y < 0.1) continue;
      const scale = 0.8 + rand() * 0.85;
      const { group, radius, maxY } = createRockClusterModel(x, y, z, scale);
      this.scene.add(group);
      freezeStaticGroup(group);
      this.cylColliders.push({ x, z, radius, maxY, blocksBullets: true });
      this.coverSpots.push({ x, z });
    }

    // Palm Trees (~64)
    for (let i = 0; i < 64; i++) {
      const angle = rand() * Math.PI * 2;
      const dist = 16 + rand() * (ISLAND_RADIUS * 0.85);
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      if (nearPad(x, z, 2.5)) continue;
      const y = groundHeightAt(x, z);
      if (y < 0.35) continue;
      const scale = 0.85 + rand() * 0.45;
      const { group, trunkRadius } = createPalmTreeModel(x, y, z, scale);
      this.scene.add(group);
      freezeStaticGroup(group);
      this.cylColliders.push({ x, z, radius: trunkRadius, maxY: y + 6.5, blocksBullets: true });
    }

    // Glowing Blue 3D Safe Zone Energy Dome + Perimeter Wall + Ground Ring
    this.zoneTex = createZoneTexture(maxAniso);
    const zoneMat = new THREE.MeshBasicMaterial({
      map: this.zoneTex,
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.46,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.zoneMesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 70, 56, 1, true), zoneMat);
    this.zoneMesh.position.y = 32;
    this.scene.add(this.zoneMesh);

    const domeMat = new THREE.MeshBasicMaterial({
      map: this.zoneTex,
      color: 0x0ea5e9,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.zoneDomeMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 36, 16, 0, Math.PI * 2, 0, Math.PI * 0.5),
      domeMat
    );
    this.zoneDomeMesh.position.y = 0;
    this.scene.add(this.zoneDomeMesh);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
    });
    this.zoneRingMesh = new THREE.Mesh(new THREE.RingGeometry(0.992, 1.0, 64), ringMat);
    this.zoneRingMesh.rotation.x = -Math.PI / 2;
    this.zoneRingMesh.position.y = 1.25;
    this.scene.add(this.zoneRingMesh);

    // Red Danger Zone Artillery Overlay Ring
    this.redZoneMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.15, 1.0, 48),
      new THREE.MeshBasicMaterial({
        color: 0xef4444,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.redZoneMesh.rotation.x = -Math.PI / 2;
    this.redZoneMesh.position.y = 1.65;
    this.redZoneMesh.visible = false;
    this.scene.add(this.redZoneMesh);
  }

  private surfaceHeightAt(x: number, z: number, currentY = 999): number {
    let best = groundHeightAt(x, z);
    for (const w of this.walkables) {
      if (x >= w.minX && x <= w.maxX && z >= w.minZ && z <= w.maxZ) {
        let sy = w.y0;
        if (w.rampAxis === 'x') {
          const span = Math.max(0.01, w.maxX - w.minX);
          const t = THREE.MathUtils.clamp((x - w.minX) / span, 0, 1);
          sy = THREE.MathUtils.lerp(w.y0, w.y1, t);
        } else if (w.rampAxis === 'z') {
          const span = Math.max(0.01, w.maxZ - w.minZ);
          const t = THREE.MathUtils.clamp((z - w.minZ) / span, 0, 1);
          sy = THREE.MathUtils.lerp(w.y0, w.y1, t);
        }
        if (sy <= currentY + 1.25 && sy > best) {
          best = sy;
        }
      }
    }
    return best;
  }

  private initPlayerRig(): void {
    const heroCfg = HEROES[this.heroId];
    this.playerRig = createCharacterModel(heroCfg.shirtColor, heroCfg.helmetColor);
    this.scene.add(this.playerRig.root);

    this.parachuteMesh = createParachuteModel();
    this.parachuteMesh.visible = false;
    this.playerRig.root.add(this.parachuteMesh);

    this.alokAuraMesh = createAlokAuraMesh();
    this.playerRig.root.add(this.alokAuraMesh);

    this.chronoDomeMesh = createChronoDomeMesh();
    this.playerRig.root.add(this.chronoDomeMesh);

    this.kellyDashMesh = createKellyDashMesh();
    this.playerRig.root.add(this.kellyDashMesh);
  }

  private spawnInitialLoot(): void {
    // Clear existing loot
    for (const item of this.lootItems) {
      this.scene.remove(item.mesh);
    }
    this.lootItems = [];

    const types: LootType[] = [
      'ar', 'smg', 'shotgun', 'sniper', 'medkit', 'inhaler', 'gloo', 'armor', 'helmet', 'coins', 'grenade',
      'scope', 'suppressor', 'ext_mag',
      'medkit', 'inhaler', 'gloo', 'smg', 'shotgun', 'sniper', 'ar', 'armor', 'helmet', 'coins', 'grenade',
      'scope', 'suppressor', 'ext_mag',
    ];

    let idSeq = 1;

    // Guaranteed loot at POIs (including Clock Tower, 2nd floor & sniper watchtowers!)
    for (const pad of HOUSE_PADS) {
      for (let k = 0; k < 3; k++) {
        const ang = (k / 3) * Math.PI * 2 + 0.4;
        const r = k === 0 ? 1.2 : 7.4;
        const x = pad.x + Math.cos(ang) * r;
        const z = pad.z + Math.sin(ang) * r;
        const y = k === 0 && (pad.kind === 'multi' || pad.kind === 'watchtower' || pad.kind === 'clocktower')
          ? this.surfaceHeightAt(x, z, 20)
          : groundHeightAt(x, z);
        const type = pad.kind === 'watchtower' && k === 0
          ? 'sniper'
          : types[(idSeq + k) % types.length];
        const mesh = createLootBoxModel(type);
        mesh.position.set(x, y, z);
        this.scene.add(mesh);
        this.lootItems.push({
          id: idSeq++,
          type,
          x,
          y,
          z,
          mesh,
          floatMesh: (mesh.userData.floatMesh as THREE.Object3D) ?? null,
          collected: false,
          respawnTimer: 0,
        });
      }
    }

    // Scattered island loot boxes
    for (let i = 0; i < 38; i++) {
      const ang = (i / 38) * Math.PI * 2 + (i % 3) * 0.27;
      const dist = 22 + ((i * 41) % 98);
      const x = Math.cos(ang) * dist;
      const z = Math.sin(ang) * dist;
      const y = groundHeightAt(x, z);
      if (y < 0.35) continue;
      const type = types[i % types.length];
      const mesh = createLootBoxModel(type);
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
      this.lootItems.push({
        id: idSeq++,
        type,
        x,
        y,
        z,
        mesh,
        floatMesh: (mesh.userData.floatMesh as THREE.Object3D) ?? null,
        collected: false,
        respawnTimer: 0,
      });
    }

    // Signature Free Fire glowing EP Mushrooms scattered across island terrain
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2 + 0.19;
      const dist = 18 + ((i * 37) % 95);
      const x = Math.cos(ang) * dist;
      const z = Math.sin(ang) * dist;
      const y = groundHeightAt(x, z);
      if (y < 0.4) continue;
      const mesh = createLootBoxModel('mushroom');
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
      this.lootItems.push({
        id: idSeq++,
        type: 'mushroom',
        x,
        y,
        z,
        mesh,
        floatMesh: (mesh.userData.floatMesh as THREE.Object3D) ?? null,
        collected: false,
        respawnTimer: 0,
      });
    }
  }

  private spawnBots(): void {
    const count = this.isMultiplayer ? this.mpBotCount : BOT_COUNT;
    const weapons: WeaponId[] = ['ar', 'smg', 'shotgun', 'sniper'];

    if (this.bots.length === count && count > 0) {
      for (let i = 0; i < count; i++) {
        const b = this.bots[i];
        const angle = (i / count) * Math.PI * 2 + (this.matchRng() - 0.5) * 0.25;
        const dist = 26 + this.matchRng() * (ISLAND_RADIUS * 0.65);
        const x = Math.cos(angle) * dist;
        const z = Math.sin(angle) * dist;
        const y = groundHeightAt(x, z);
        const weapon = weapons[i % weapons.length];
        this.setRigWeapon(b.rig, weapon);
        b.rig.root.position.set(x, y, z);
        b.rig.root.visible = true;
        b.x = x;
        b.y = y;
        b.z = z;
        b.vy = 0;
        b.yaw = this.matchRng() * Math.PI * 2;
        b.hp = 200;
        b.maxHp = 200;
        b.armor = 35 + Math.floor(this.matchRng() * 35);
        b.helmet = 30 + Math.floor(this.matchRng() * 35);
        b.alive = true;
        b.weapon = weapon;
        b.mag = WEAPONS[weapon].magSize;
        b.reloadTimer = 0;
        b.fireCooldown = 0.5 + this.matchRng() * 1.2;
        b.medkits = 1;
        b.glooWalls = 1;
        b.glooCooldown = 0;
        b.healTimer = 0;
        b.state = 'patrol';
        b.targetId = null;
        b.goalX = x + (this.matchRng() - 0.5) * 30;
        b.goalZ = z + (this.matchRng() - 0.5) * 30;
        b.decisionTimer = (i / count) * 0.8;
        b.crouching = false;
        b.hitFlashTimer = 0;
        b.muzzleFlashTimer = 0;
        b.kills = 0;
      }
      return;
    }

    for (const b of this.bots) {
      this.scene.remove(b.rig.root);
    }
    this.bots = [];

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (this.matchRng() - 0.5) * 0.25;
      const dist = 26 + this.matchRng() * (ISLAND_RADIUS * 0.65);
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      const y = groundHeightAt(x, z);
      const [shirt, helmetColor] = BOT_OUTFITS[i % BOT_OUTFITS.length];
      const rig = createCharacterModel(shirt, helmetColor);
      rig.root.position.set(x, y, z);
      this.scene.add(rig.root);

      const weapon = weapons[i % weapons.length];
      (Object.keys(rig.weaponMeshes) as WeaponId[]).forEach((w) => {
        rig.weaponMeshes[w].visible = w === weapon;
      });

      this.bots.push({
        id: `bot-${i}`,
        name: BOT_NAMES[i % BOT_NAMES.length],
        rig,
        x,
        y,
        z,
        vy: 0,
        yaw: this.matchRng() * Math.PI * 2,
        hp: 200,
        maxHp: 200,
        armor: 35 + Math.floor(this.matchRng() * 35),
        helmet: 30 + Math.floor(this.matchRng() * 35),
        alive: true,
        weapon,
        mag: WEAPONS[weapon].magSize,
        reloadTimer: 0,
        fireCooldown: 0.5 + this.matchRng() * 1.2,
        medkits: 1,
        glooWalls: 1,
        glooCooldown: 0,
        healTimer: 0,
        state: 'patrol',
        targetId: null,
        goalX: x + (this.matchRng() - 0.5) * 30,
        goalZ: z + (this.matchRng() - 0.5) * 30,
        decisionTimer: (i / count) * 0.8,
        strafeDir: this.matchRng() < 0.5 ? -1 : 1,
        strafeTimer: 1.5,
        crouching: false,
        hitFlashTimer: 0,
        muzzleFlashTimer: 0,
        walkPhase: this.matchRng() * Math.PI * 2,
        kills: 0,
      });
    }
  }

  public startMatch(): void {
    this.isMultiplayer = false;
    this.mpRoomCode = null;
    this.mpBotCount = BOT_COUNT;
    this.matchRng = Math.random;
    this.clearRemotePlayers();
    this.startMatchCore();
  }

  private startMatchCore(): void {
    this.sound.unlock();

    // Clear transient FX, Gloo Walls, Grenades, Airdrops, Deathboxes & Damage Popups
    for (const g of this.glooWalls) this.scene.remove(g.mesh);
    this.glooWalls = [];
    this.glooBoxes = [];
    for (const db of this.deathBoxes) this.scene.remove(db);
    this.deathBoxes = [];
    for (const t of this.tracers) {
      t.active = false;
      t.mesh.visible = false;
    }
    for (const p of this.particles) {
      p.active = false;
      p.mesh.visible = false;
    }
    for (const gr of this.activeGrenades) this.scene.remove(gr.mesh);
    this.activeGrenades = [];
    for (const ad of this.airdrops) this.scene.remove(ad.group);
    this.airdrops = [];
    this.airdropTimer = this.mode === 'rush' ? 16 : 26;
    this.damagePopups = [];
    this.shotBlips = [];
    this.killFeed = [];
    this.isKnocked = false;
    this.knockBleedTimer = 0;
    this.reviveTargetId = null;
    this.reviveTargetName = null;
    this.reviveProgress = 0;
    this.spectatingId = null;
    this.stateSyncAccum = 0;
    this.botSyncAccum = 0;
    this.damagePopups = [];
    this.shotBlips = [];
    this.killFeed = [];

    // Start player aboard the drop airplane flying across the island
    this.planeProgress = 0.06;
    this.dropStage = 'plane';
    this.dropStageTimer = 0;
    this.airplaneGroup.visible = true;
    const pPos = this.getPlanePosition(this.planeProgress);
    this.playerX = pPos.x;
    this.playerY = pPos.y - 1.2;
    this.playerZ = pPos.z;
    this.playerVy = 0;
    this.launchVx = 0;
    this.launchVz = 0;
    this.playerYaw = Math.atan2(-1, -0.55);
    this.cameraPitch = 0.48;
    this.currentFov = 62;
    this.camera.fov = 62;
    this.camera.updateProjectionMatrix();
    this.playerMuzzleFlashTimer = 0;

    this.hp = 200;
    this.maxHp = 200;
    this.ep = 0;
    this.epHealAccum = 0;
    this.armor = 40;
    this.helmet = 40;
    this.ffCoins = this.mode === 'rush' ? 350 : 200;
    this.lastRpDelta = 0;
    this.kills = 0;
    this.damageDealt = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.headshots = 0;
    this.survivalTime = 0;
    this.activeWeapon = 'ar';
    this.weaponSlots = {
      ar: { owned: true, mag: 30, reserve: 90, attachments: { scope: false, suppressor: false, ext_mag: false } },
      smg: { owned: false, mag: 32, reserve: 96, attachments: { scope: false, suppressor: false, ext_mag: false } },
      shotgun: { owned: false, mag: 4, reserve: 16, attachments: { scope: false, suppressor: false, ext_mag: false } },
      sniper: { owned: false, mag: 5, reserve: 15, attachments: { scope: false, suppressor: false, ext_mag: false } },
    };
    this.attachmentBag = { scope: 0, suppressor: 0, ext_mag: 0 };
    this.setRigWeapon(this.playerRig, 'ar');
    this.syncPlayerWeaponAttachments();
    this.medkits = this.mode === 'rush' ? 2 : 1;
    this.inhalers = 2;
    this.glooWallsCount = this.mode === 'rush' ? 3 : 2;
    this.grenades = 2;
    this.skillCooldown = 0;
    this.skillActiveTimer = 0;
    this.alokAuraMesh.visible = false;
    this.chronoDomeMesh.visible = false;
    this.kellyDashMesh.visible = false;
    this.fireCooldown = 0;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.isHealing = false;
    this.healTimer = 0;
    this.isCrouching = false;
    this.isScoped = false;
    this.grounded = false;
    this.eliminatedBy = '';
    this.placement = 1;
    this.hitMarkerTimer = 0;
    this.hitMarkerKill = false;
    this.hitMarkerHeadshot = false;
    this.damageFlashTimer = 0;
    this.hitDirTimer = 0;
    this.calloutText = null;
    this.calloutTimer = 0;
    this.firstBloodDone = false;
    this.streakCount = 0;
    this.streakTimer = 0;

    // Reset safe zone & Red Danger Zone
    this.zonePhase = 0;
    this.zoneShrinking = false;
    this.zoneTimer = this.mode === 'rush' ? 16 : ZONE_HOLD_SECONDS;
    this.zoneCenterX = 0;
    this.zoneCenterZ = 0;
    this.zoneRadius = ZONE_RADII[0];
    this.startZoneCenterX = 0;
    this.startZoneCenterZ = 0;
    this.startZoneRadius = ZONE_RADII[0];
    this.pickNextZoneCenter(ZONE_RADII[1]);
    this.redZoneActive = false;
    this.redZoneTimer = this.mode === 'rush' ? 14 : 24;
    this.redZoneMesh.visible = false;

    this.spawnInitialLoot();
    this.spawnBots();

    this.phase = 'parachuting';
    this.playerRig.root.visible = false;
    this.parachuteMesh.visible = false;
    this.playerRig.root.rotation.y = this.playerYaw + Math.PI;
    this.playerRig.root.position.set(this.playerX, this.playerY, this.playerZ);

    this.emitHud();
  }

  private getPlanePosition(t: number): { x: number; y: number; z: number } {
    return {
      x: THREE.MathUtils.lerp(-130, 130, t),
      y: 108,
      z: THREE.MathUtils.lerp(-65, 65, t),
    };
  }

  public togglePause(): void {
    if (this.phase === 'playing' || this.phase === 'parachuting') {
      this.phase = 'paused';
      this.sound.stopAirLoop();
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock();
      }
      this.emitHud();
    } else if (this.phase === 'paused') {
      this.phase = this.dropStage !== 'ground' ? 'parachuting' : 'playing';
      this.emitHud();
    }
  }

  private pickNextZoneCenter(nextRad: number): void {
    const maxOffset = Math.max(0, (this.zoneRadius - nextRad) * 0.55);
    const a = this.matchRng() * Math.PI * 2;
    const d = this.matchRng() * maxOffset;
    this.nextZoneCenterX = THREE.MathUtils.clamp(this.zoneCenterX + Math.cos(a) * d, -65, 65);
    this.nextZoneCenterZ = THREE.MathUtils.clamp(this.zoneCenterZ + Math.sin(a) * d, -65, 65);
    this.nextZoneRadius = nextRad;
  }

  private setRigWeapon(rig: CharacterRig, w: WeaponId): void {
    (Object.keys(rig.weaponMeshes) as WeaponId[]).forEach((id) => {
      rig.weaponMeshes[id].visible = id === w;
    });
  }

  private bindInputListeners(): void {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'Space') this.input.jumpPressed = true;
      if (e.code === 'KeyC') this.input.crouchPressed = true;
      if (e.code === 'KeyR') this.input.reloadPressed = true;
      if (e.code === 'KeyH') this.input.medkitPressed = true;
      if (e.code === 'KeyX') this.input.inhalerPressed = true;
      if (e.code === 'KeyG' || e.code === 'KeyQ') this.input.glooPressed = true;
      if (e.code === 'KeyT') this.input.grenadePressed = true;
      if (e.code === 'KeyE') this.input.skillPressed = true;
      if (e.code === 'Digit1') this.input.switchWeapon = 'ar';
      if (e.code === 'Digit2') this.input.switchWeapon = 'smg';
      if (e.code === 'Digit3') this.input.switchWeapon = 'shotgun';
      if (e.code === 'Digit4') this.input.switchWeapon = 'sniper';
      if (e.code === 'Digit5') this.input.toggleAttachment = 'scope';
      if (e.code === 'Digit6') this.input.toggleAttachment = 'suppressor';
      if (e.code === 'Digit7') this.input.toggleAttachment = 'ext_mag';
      if (e.code === 'KeyF') {
        if (this.reviveTargetId) this.input.reviveHeld = true;
        else this.input.firing = true;
      }
      if (e.code === 'KeyV') this.input.scopePressed = true;
      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (this.phase === 'playing' || this.phase === 'parachuting' || this.phase === 'paused') {
          this.togglePause();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
      if (e.code === 'KeyF') {
        this.input.firing = false;
        this.input.reviveHeld = false;
      }
    };

    const onBlur = () => {
      this.keys.clear();
      this.input.firing = false;
      this.mouseDragLooking = false;
    };

    const canvas = this.renderer.domElement;

    const onMouseDown = (e: MouseEvent) => {
      if (this.phase !== 'playing' && this.phase !== 'parachuting') return;
      this.sound.unlock();
      if (e.button === 0) {
        if (!this.pointerLocked && canvas.requestPointerLock) {
          try {
            canvas.requestPointerLock();
          } catch {
            // PointerLock may be blocked in sandboxed iframes — drag fallback handles it
          }
        }
        this.input.firing = true;
        this.mouseDragLooking = true;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
      } else if (e.button === 2) {
        if (this.canPlayerScope()) {
          this.input.scopePressed = true;
        } else {
          this.input.glooPressed = true;
        }
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 0) {
        this.input.firing = false;
        this.mouseDragLooking = false;
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      if (this.phase !== 'playing' && this.phase !== 'parachuting') return;
      if (this.pointerLocked) {
        this.input.lookDeltaX += e.movementX;
        this.input.lookDeltaY += e.movementY;
      } else if (this.mouseDragLooking) {
        this.input.lookDeltaX += e.clientX - this.lastMouseX;
        this.input.lookDeltaY += e.clientY - this.lastMouseY;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
      }
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    const onPointerLockChange = () => {
      this.pointerLocked = document.pointerLockElement === canvas;
    };

    const onResize = () => {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('resize', onResize);
    document.addEventListener('fullscreenchange', onResize);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    canvas.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('contextmenu', onContextMenu);
    canvas.addEventListener('webglcontextlost', onContextLost);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(onResize);
      this.resizeObserver.observe(this.container);
    }

    this.cleanupListeners = () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('fullscreenchange', onResize);
      this.resizeObserver?.disconnect();
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      canvas.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
      canvas.removeEventListener('contextmenu', onContextMenu);
      canvas.removeEventListener('webglcontextlost', onContextLost);
    };
  }

  private cleanupListeners: () => void = () => {};

  private readKeyboardMovement(out: { mx: number; my: number; sprint: boolean }): void {
    let mx = this.input.moveX;
    let my = this.input.moveY;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) my += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) my -= 1;
    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }
    out.mx = mx;
    out.my = my;
    out.sprint = this.input.sprint || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
  }

  private tick = (): void => {
    if (this.disposed) return;

    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.05);

    this.updateEnvironmentFX(dt);

    if (this.phase === 'title') {
      this.updateTitleCamera(dt);
    } else if (this.phase === 'parachuting' || this.phase === 'playing') {
      this.survivalTime += dt;
      if (this.hp > 0 && !this.spectatingId) {
        this.updatePlayer(dt);
      } else {
        this.sound.stopAirLoop();
      }
      this.updateRemotePlayers(dt);
      this.updateSafeZone(dt);
      if (!this.isMultiplayer) this.updateRedZone(dt);
      this.updateLoot(dt);
      if (!this.isMultiplayer) this.updateAirdrops(dt);
      this.updateGrenades(dt);
      this.updateGlooWalls(dt);
      if (!this.isMultiplayer || this.mpIsHost) {
        this.updateBots(dt);
      } else {
        this.updateRemoteBotsAnim(dt);
      }
      this.updateFX(dt);
      this.updateCamera(dt);
      if (!this.isMultiplayer) this.checkMatchEnd();

      if (this.isMultiplayer && this.mpClient) {
        this.stateSyncAccum += dt;
        if (this.stateSyncAccum >= 0.05 && this.hp > 0) {
          this.stateSyncAccum = 0;
          this.mpClient.send({
            type: 'player:state',
            x: this.playerX,
            y: this.playerY,
            z: this.playerZ,
            yaw: this.playerYaw,
            pitch: this.cameraPitch,
            weapon: this.activeWeapon,
            crouch: this.isCrouching || this.isKnocked,
            aim: this.isScoped || this.input.firing,
            dropStage: this.dropStage,
            sprint: this.input.sprint || this.keys.has('ShiftLeft'),
            skillActive: this.skillActiveTimer > 0,
          });
        }
        if (this.mpIsHost && this.mpFillBots) {
          this.botSyncAccum += dt;
          if (this.botSyncAccum >= 0.1) {
            this.botSyncAccum = 0;
            const aliveBots = this.bots.filter((b) => b.alive).length;
            this.mpClient.send({
              type: 'bots:sync',
              aliveBotsCount: aliveBots,
              bots: this.bots.map((b, idx) => ({
                id: b.id,
                name: b.name,
                x: Number(b.x.toFixed(2)),
                y: Number(b.y.toFixed(2)),
                z: Number(b.z.toFixed(2)),
                yaw: Number(b.yaw.toFixed(2)),
                hp: Math.round(b.hp),
                armor: Math.round(b.armor),
                helmet: Math.round(b.helmet),
                alive: b.alive,
                weapon: b.weapon,
                crouching: b.crouching,
                firing: b.muzzleFlashTimer > 0,
                outfitIdx: idx % BOT_OUTFITS.length,
              })),
            });
          }
        }
      }
    }

    // Reset edge-triggered inputs
    this.input.jumpPressed = false;
    this.input.crouchPressed = false;
    this.input.reloadPressed = false;
    this.input.medkitPressed = false;
    this.input.inhalerPressed = false;
    this.input.glooPressed = false;
    this.input.grenadePressed = false;
    this.input.skillPressed = false;
    this.input.scopePressed = false;
    this.input.switchWeapon = null;
    this.input.toggleAttachment = null;
    this.input.lookDeltaX = 0;
    this.input.lookDeltaY = 0;

    this.renderer.render(this.scene, this.camera);

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.065) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updateEnvironmentFX(dt: number): void {
    this.waterTex.offset.x = (this.waterTex.offset.x + dt * 0.025) % 1;
    this.waterTex.offset.y = (this.waterTex.offset.y + dt * 0.015) % 1;
    this.waterBumpTex.offset.x = (this.waterBumpTex.offset.x - dt * 0.032) % 1;
    this.waterBumpTex.offset.y = (this.waterBumpTex.offset.y + dt * 0.024) % 1;
    this.zoneTex.offset.x = (this.zoneTex.offset.x + dt * 0.06) % 1;

    // Spin airplane propellers & advance flight
    for (const p of this.airplaneProps) {
      p.rotation.z += dt * 28;
    }
    if (this.phase === 'title') {
      this.planeProgress = (this.planeProgress + dt * 0.035) % 1;
      const pp = this.getPlanePosition(this.planeProgress);
      this.airplaneGroup.visible = true;
      this.airplaneGroup.position.set(pp.x, pp.y, pp.z);
      const next = this.getPlanePosition(this.planeProgress + 0.02);
      this.airplaneGroup.lookAt(next.x, next.y, next.z);
    } else if (this.phase === 'parachuting') {
      this.planeProgress = Math.min(1.15, this.planeProgress + dt * 0.09);
      const pp = this.getPlanePosition(this.planeProgress);
      this.airplaneGroup.visible = this.planeProgress < 1.1;
      this.airplaneGroup.position.set(pp.x, pp.y, pp.z);
      const next = this.getPlanePosition(this.planeProgress + 0.02);
      this.airplaneGroup.lookAt(next.x, next.y, next.z);
    } else {
      this.airplaneGroup.visible = false;
    }

    // Drift sky clouds gently
    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      c.position.x += dt * (0.9 + (i % 3) * 0.4);
      if (c.position.x > 190) c.position.x = -190;
    }

    // Spin loot floating icons using cached reference (zero scene traversal)
    const now = this.clock.elapsedTime;
    for (const item of this.lootItems) {
      if (item.collected) continue;
      const fl = item.floatMesh;
      if (fl) {
        fl.rotation.y += dt * 2.2;
        fl.position.y = 1.02 + Math.sin(now * 3.0 + item.id) * 0.14;
      }
    }
  }

  private updateRemotePlayers(dt: number): void {
    for (const rp of this.remotePlayers.values()) {
      if (!rp.alive) {
        rp.rig.root.visible = false;
        continue;
      }
      const prevX = rp.x;
      const prevZ = rp.z;
      rp.x = THREE.MathUtils.damp(rp.x, rp.targetX, 16, dt);
      rp.y = THREE.MathUtils.damp(rp.y, rp.targetY, 16, dt);
      rp.z = THREE.MathUtils.damp(rp.z, rp.targetZ, 16, dt);
      rp.yaw = this.lerpAngle(rp.yaw, rp.targetYaw, dt * 16);

      const visibleInAir = rp.dropStage !== 'plane';
      rp.rig.root.visible = visibleInAir;
      rp.parachuteMesh.visible = rp.dropStage === 'chute';
      rp.rig.root.position.set(rp.x, rp.y, rp.z);
      rp.rig.root.rotation.y = rp.yaw + Math.PI;
      rp.rig.armorVest.visible = rp.armor > 0;
      rp.rig.helmetMesh.visible = rp.helmet > 0;
      rp.muzzleFlashTimer = Math.max(0, rp.muzzleFlashTimer - dt);
      rp.rig.muzzleFlashMesh.visible = rp.muzzleFlashTimer > 0;

      if (rp.skillActive) {
        if (rp.heroId === 'alok') rp.alokAura.rotation.z += dt * 1.8;
        else if (rp.heroId === 'chrono') rp.chronoDome.rotation.y += dt * 1.4;
        else if (rp.heroId === 'kelly') rp.kellyDash.rotation.z += dt * 3.5;
      }

      const moved = Math.hypot(rp.x - prevX, rp.z - prevZ);
      if (moved > 0.005) rp.walkPhase += moved * 2.5;
      const speedNorm = Math.min(1, moved / (9.8 * Math.max(0.005, dt)));

      this.animateCharacterRig(
        rp.rig,
        speedNorm,
        rp.dropStage === 'ground',
        rp.crouch || rp.knocked,
        rp.aim && !rp.knocked,
        rp.dropStage === 'freefall' || rp.dropStage === 'chute',
        rp.dropStage === 'freefall',
        rp.walkPhase,
        dt,
        rp.knocked
      );
    }
  }

  private updateTitleCamera(dt: number): void {
    this.titleOrbitAngle += dt * 0.14;
    const pad = HOUSE_PADS[0];
    const heroX = pad.x + 1.1;
    const heroY = pad.height + 4.02;
    const heroZ = pad.z + 1.1;

    this.playerRig.root.visible = true;
    this.parachuteMesh.visible = false;
    this.alokAuraMesh.visible = false;
    this.chronoDomeMesh.visible = false;
    this.kellyDashMesh.visible = false;
    this.playerRig.armorVest.visible = true;
    this.playerRig.helmetMesh.visible = true;
    this.playerRig.muzzleFlashMesh.visible = false;
    this.setRigWeapon(this.playerRig, 'ar');
    this.playerRig.root.position.set(heroX, heroY, heroZ);
    this.playerRig.root.rotation.y = 0.35 + this.lobbyYawOffset + Math.sin(this.titleOrbitAngle * 0.5) * 0.12;
    this.animateCharacterRig(this.playerRig, 0, true, false, false, false, false, 0, dt);

    const sway = Math.sin(this.titleOrbitAngle) * 0.35;
    const camX = heroX + 2.3 + sway;
    const camY = heroY + 1.48;
    const camZ = heroZ + 4.4;
    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(heroX - 0.15, heroY + 1.08, heroZ - 0.8);
    if (Math.abs(this.camera.fov - 52) > 0.2) {
      this.camera.fov = 52;
      this.camera.updateProjectionMatrix();
    }
    this.sound.stopAirLoop();
  }

  private updatePlayer(dt: number): void {
    // Look rotation scaled by player settings
    const baseSens = this.isScoped
      ? 0.0014 * this.settings.scopeSensitivity
      : 0.0032 * this.settings.generalSensitivity;
    const ySign = this.settings.invertY ? -1 : 1;
    this.playerYaw -= this.input.lookDeltaX * baseSens;
    this.cameraPitch = THREE.MathUtils.clamp(
      this.cameraPitch + this.input.lookDeltaY * baseSens * ySign,
      -0.55,
      0.85
    );

    // Free Fire-style soft Aim Assist when firing or scoped on ground
    if (this.settings.aimAssist && this.phase === 'playing' && (this.input.firing || this.isScoped)) {
      this.applyAimAssist(dt);
    }

    const move = { mx: 0, my: 0, sprint: false };
    this.readKeyboardMovement(move);

    if (this.phase === 'parachuting') {
      this.dropStageTimer += dt;
      const jumpTrigger = this.input.jumpPressed || this.input.firing || this.keys.has('Space');

      if (this.dropStage === 'plane') {
        const pp = this.getPlanePosition(this.planeProgress);
        this.playerX = pp.x;
        this.playerY = pp.y - 1.2;
        this.playerZ = pp.z;
        this.sound.updateAirLoop(true, 0.32);

        if (jumpTrigger || this.planeProgress >= 0.42) {
          this.dropStage = 'freefall';
          this.dropStageTimer = 0;
          this.playerRig.root.visible = true;
          this.playerVy = -19;
          this.sound.playParachuteOpen();
          this.showToast('Jumped! Press Space to Open Chute');
        }
        this.playerRig.root.position.set(this.playerX, this.playerY, this.playerZ);
        return;
      }

      if (this.dropStage === 'freefall') {
        const dive = this.keys.has('Space') || this.input.firing;
        this.playerY -= (dive ? 26 : 19) * dt;
        const sin = Math.sin(this.playerYaw);
        const cos = Math.cos(this.playerYaw);
        const airSpeed = 14;
        this.playerX = THREE.MathUtils.clamp(
          this.playerX + (-sin * move.my + cos * move.mx) * airSpeed * dt,
          -ISLAND_RADIUS * 0.85,
          ISLAND_RADIUS * 0.85
        );
        this.playerZ = THREE.MathUtils.clamp(
          this.playerZ + (-cos * move.my - sin * move.mx) * airSpeed * dt,
          -ISLAND_RADIUS * 0.85,
          ISLAND_RADIUS * 0.85
        );
        this.sound.updateAirLoop(true, 0.92);

        const alt = this.playerY - this.surfaceHeightAt(this.playerX, this.playerZ, this.playerY);
        if (alt <= 52 || (this.dropStageTimer > 0.45 && this.input.jumpPressed)) {
          this.dropStage = 'chute';
          this.parachuteMesh.visible = true;
          this.sound.playParachuteOpen();
          this.showToast('Parachute Deployed!');
        }
        this.animateCharacterRig(this.playerRig, 0, false, false, false, true, true, 0, dt);
        this.playerRig.root.position.set(this.playerX, this.playerY, this.playerZ);
        this.playerRig.root.rotation.y = this.playerYaw + Math.PI;
        return;
      }

      // Chute glide
      const dive = this.keys.has('Space') || this.input.firing;
      const fallSpeed = dive ? 22 : 12.5;
      this.playerY -= fallSpeed * dt;

      const sin = Math.sin(this.playerYaw);
      const cos = Math.cos(this.playerYaw);
      const airSpeed = 17;
      const vx = (-sin * move.my + cos * move.mx) * airSpeed;
      const vz = (-cos * move.my - sin * move.mx) * airSpeed;
      this.playerX = THREE.MathUtils.clamp(this.playerX + vx * dt, -ISLAND_RADIUS * 0.88, ISLAND_RADIUS * 0.88);
      this.playerZ = THREE.MathUtils.clamp(this.playerZ + vz * dt, -ISLAND_RADIUS * 0.88, ISLAND_RADIUS * 0.88);
      this.sound.updateAirLoop(true, dive ? 0.72 : 0.42);

      const gY = this.surfaceHeightAt(this.playerX, this.playerZ, this.playerY);
      if (this.playerY <= gY) {
        this.playerY = gY;
        this.playerVy = 0;
        this.grounded = true;
        this.dropStage = 'ground';
        this.parachuteMesh.visible = false;
        this.phase = 'playing';
        this.cameraPitch = 0.14;
        this.sound.stopAirLoop();
        this.sound.playFootstep(true);
        this.showToast('Landed! Loot & Eliminate!');
      }

      this.animateCharacterRig(this.playerRig, 0, false, false, false, true, false, 0, dt);
      this.playerRig.root.position.set(this.playerX, this.playerY, this.playerZ);
      this.playerRig.root.rotation.y = this.playerYaw + Math.PI;
      this.playerRig.bodyPivot.rotation.x = move.my * 0.16;
      return;
    }

    this.sound.stopAirLoop();

    if (this.isKnocked) {
      this.knockBleedTimer = Math.max(0, this.knockBleedTimer - dt);
      this.isScoped = false;
      this.isReloading = false;
      this.isHealing = false;
    }

    // Check if near a knocked squadmate to revive
    this.reviveTargetId = null;
    this.reviveTargetName = null;
    if (this.isMultiplayer && this.mpTeamMode === 'squad' && !this.isKnocked && this.phase === 'playing') {
      let bestDist = 3.5;
      for (const rp of this.remotePlayers.values()) {
        if (!rp.alive || !rp.knocked || rp.team !== this.mpMyTeam) continue;
        const d = Math.hypot(rp.x - this.playerX, rp.z - this.playerZ);
        if (d < bestDist) {
          bestDist = d;
          this.reviveTargetId = rp.id;
          this.reviveTargetName = rp.name;
        }
      }
    }
    if (this.reviveTargetId && this.input.reviveHeld) {
      this.reviveProgress += dt / 2.5;
      if (this.reviveProgress >= 1) {
        this.reviveProgress = 0;
        this.input.reviveHeld = false;
        this.mpClient?.send({ type: 'player:revive', targetId: this.reviveTargetId });
        this.sound.playHeal();
        this.showToast(`Revived ${this.reviveTargetName}!`);
      }
    } else {
      this.reviveProgress = 0;
    }

    // Ground combat controls (disabled while knocked)
    if (!this.isKnocked) {
      if (this.input.switchWeapon && this.weaponSlots[this.input.switchWeapon].owned) {
        if (this.activeWeapon !== this.input.switchWeapon) {
          this.activeWeapon = this.input.switchWeapon;
          this.setRigWeapon(this.playerRig, this.activeWeapon);
          this.syncPlayerWeaponAttachments();
          this.isReloading = false;
          this.isScoped = false;
        }
      }

      if (this.input.toggleAttachment) {
        this.togglePlayerAttachment(this.input.toggleAttachment);
      }

      if (this.input.crouchPressed) {
        this.isCrouching = !this.isCrouching;
      }

      if (this.input.scopePressed && this.canPlayerScope()) {
        this.isScoped = !this.isScoped;
      }

      if (this.input.glooPressed) {
        this.tryDeployPlayerGloo();
      }

      if (this.input.grenadePressed) {
        this.throwGrenade();
      }

      if (this.input.skillPressed) {
        this.activateHeroSkill();
      }
    }

    // Active Hero Skill cooldown & buffs (Alok heal+speed, Chrono shield dome, Kelly velocity)
    this.skillCooldown = Math.max(0, this.skillCooldown - dt);
    if (this.skillActiveTimer > 0) {
      this.skillActiveTimer = Math.max(0, this.skillActiveTimer - dt);
      if (this.heroId === 'alok') {
        this.hp = Math.min(this.maxHp, this.hp + 10 * dt);
        this.alokAuraMesh.rotation.z += dt * 1.8;
      } else if (this.heroId === 'chrono') {
        this.chronoDomeMesh.rotation.y += dt * 1.4;
      } else if (this.heroId === 'kelly') {
        this.kellyDashMesh.rotation.z += dt * 3.5;
      }
      if (this.skillActiveTimer <= 0) {
        this.alokAuraMesh.visible = false;
        this.chronoDomeMesh.visible = false;
        this.kellyDashMesh.visible = false;
      }
    }

    // Free Fire EP auto-conversion to HP when injured
    if (this.ep > 0 && this.hp < this.maxHp && this.hp > 0 && !this.isKnocked) {
      const conv = Math.min(this.ep, dt * 6);
      this.ep -= conv;
      this.epHealAccum += conv;
      if (this.epHealAccum >= 1) {
        const whole = Math.floor(this.epHealAccum);
        this.epHealAccum -= whole;
        this.hp = Math.min(this.maxHp, this.hp + whole);
        if (this.isMultiplayer) this.mpClient?.send({ type: 'player:heal', hpGain: whole });
      }
    }

    // Instant Inhaler (usable while running!)
    if (!this.isKnocked && this.input.inhalerPressed && this.inhalers > 0 && (this.hp < this.maxHp || this.ep < this.maxEp)) {
      this.inhalers--;
      this.hp = Math.min(this.maxHp, this.hp + 30);
      this.ep = Math.min(this.maxEp, this.ep + 35);
      if (this.isMultiplayer) this.mpClient?.send({ type: 'player:heal', hpGain: 30 });
      this.sound.playInhaler();
      this.showToast('+30 HP / +35 EP (Inhaler)');
    }

    if (!this.isKnocked && this.input.medkitPressed && !this.isHealing && this.medkits > 0 && this.hp < this.maxHp) {
      this.isHealing = true;
      this.healTimer = 1.6;
      this.isReloading = false;
    }

    if (this.isHealing) {
      this.healTimer -= dt;
      if (this.healTimer <= 0) {
        this.isHealing = false;
        if (this.medkits > 0) {
          this.medkits--;
          this.hp = Math.min(this.maxHp, this.hp + 75);
          if (this.isMultiplayer) this.mpClient?.send({ type: 'player:heal', hpGain: 75 });
          this.sound.playHeal();
          this.showToast('+75 HP Restored');
        }
      }
    }

    // Reloading
    const slot = this.weaponSlots[this.activeWeapon];
    const wCfg = WEAPONS[this.activeWeapon];
    const effectiveMag = this.getEffectiveMagSize(this.activeWeapon);
    const effectiveReload = this.getEffectiveReloadTime(this.activeWeapon);
    if (!this.isKnocked && this.input.reloadPressed && !this.isReloading && slot.mag < effectiveMag && slot.reserve > 0) {
      this.isReloading = true;
      this.reloadTimer = effectiveReload;
      this.isHealing = false;
      this.sound.playReload('start');
    }

    if (this.isReloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.isReloading = false;
        const needed = effectiveMag - slot.mag;
        const take = Math.min(needed, slot.reserve);
        slot.mag += take;
        slot.reserve -= take;
        this.sound.playReload('finish');
      }
    }

    // Horizontal movement (+ Hero Skill Speed Boost + Jump Pad glide impulse)
    const sin = Math.sin(this.playerYaw);
    const cos = Math.cos(this.playerYaw);
    const baseSpeed = this.isKnocked
      ? 2.6
      : this.isCrouching
        ? 4.5
        : this.isHealing
          ? 4.2
          : this.isScoped
            ? 4.8
            : move.sprint
              ? 9.8
              : 7.4;
    const skillMult =
      this.skillActiveTimer > 0 && !this.isKnocked
        ? this.heroId === 'alok'
          ? 1.22
          : this.heroId === 'chrono'
            ? 1.15
            : this.heroId === 'kelly'
              ? 1.35
              : 1
        : 1;
    const speed = baseSpeed * skillMult;
    const vx = (-sin * move.my + cos * move.mx) * speed + this.launchVx;
    const vz = (-cos * move.my - sin * move.mx) * speed + this.launchVz;

    const prevX = this.playerX;
    const prevZ = this.playerZ;
    this.playerX += vx * dt;
    this.playerZ += vz * dt;
    this.launchVx = THREE.MathUtils.damp(this.launchVx, 0, 1.4, dt);
    this.launchVz = THREE.MathUtils.damp(this.launchVz, 0, 1.4, dt);
    this.resolveCharacterCollisions(true);

    // Keep inside ocean perimeter
    const rFromCenter = Math.hypot(this.playerX, this.playerZ);
    if (rFromCenter > ISLAND_RADIUS * 1.02) {
      const k = (ISLAND_RADIUS * 1.02) / rFromCenter;
      this.playerX *= k;
      this.playerZ *= k;
    }

    // Jump Pad Launch Check
    for (const jp of this.jumpPads) {
      jp.cooldown = Math.max(0, jp.cooldown - dt);
      if (
        !this.isKnocked &&
        jp.cooldown <= 0 &&
        Math.hypot(this.playerX - jp.x, this.playerZ - jp.z) < 1.85 &&
        Math.abs(this.playerY - jp.y) < 1.5
      ) {
        jp.cooldown = 1.6;
        this.playerVy = 18.5;
        this.grounded = false;
        this.isCrouching = false;
        this.launchVx = -Math.sin(this.playerYaw) * 22;
        this.launchVz = -Math.cos(this.playerYaw) * 22;
        this.sound.playJumpPad();
        this.showToast('Jump Pad Launched!');
        break;
      }
    }

    // Jump & Gravity + Multi-Story Walkable Surfaces
    if (!this.isKnocked && this.input.jumpPressed && this.grounded) {
      this.playerVy = 8.4;
      this.grounded = false;
      this.isCrouching = false;
    }
    this.playerVy -= 22 * dt;
    this.playerY += this.playerVy * dt;

    const gY = Math.max(-0.2, this.surfaceHeightAt(this.playerX, this.playerZ, this.playerY));
    if (this.playerY <= gY) {
      this.playerY = gY;
      this.playerVy = 0;
      this.launchVx = 0;
      this.launchVz = 0;
      this.grounded = true;
    } else if (this.playerY > gY + 0.35) {
      this.grounded = false;
    }

    const movedDist = Math.hypot(this.playerX - prevX, this.playerZ - prevZ);
    if (movedDist > 0.01 && this.grounded) {
      this.walkPhase += movedDist * 2.5;
      this.sound.playFootstep(move.sprint && !this.isCrouching && !this.isKnocked);
    }

    // Firing
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (!this.input.firing) {
      this.semiAutoLock = false;
    }

    if (!this.isKnocked && this.input.firing && this.fireCooldown <= 0 && !this.isReloading && !this.isHealing) {
      if (wCfg.auto || !this.semiAutoLock) {
        if (slot.mag > 0) {
          this.firePlayerWeapon();
          this.semiAutoLock = true;
        } else if (slot.reserve > 0) {
          this.isReloading = true;
          this.reloadTimer = effectiveReload;
          this.sound.playReload('start');
        }
      }
    }

    // Quantize shadow camera anchor to 4m grid to stop shadow swimming & redundant GPU re-uploads
    const snapX = Math.round(this.playerX / 4) * 4;
    const snapZ = Math.round(this.playerZ / 4) * 4;
    this.sunLight.position.set(snapX + 75, 125, snapZ + 60);
    this.sunLight.target.position.set(snapX, 0, snapZ);

    // Smooth character animation & muzzle flash
    this.playerMuzzleFlashTimer = Math.max(0, this.playerMuzzleFlashTimer - dt);
    this.playerRig.muzzleFlashMesh.visible =
      this.playerMuzzleFlashTimer > 0 && !this.weaponSlots[this.activeWeapon].attachments.suppressor;
    this.playerRig.root.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerRig.root.rotation.y = this.playerYaw + Math.PI;
    this.playerRig.armorVest.visible = this.armor > 0;
    this.playerRig.helmetMesh.visible = this.helmet > 0;
    const speedNorm = Math.min(1, movedDist / (9.8 * Math.max(0.005, dt)));
    this.animateCharacterRig(
      this.playerRig,
      speedNorm,
      this.grounded,
      this.isCrouching || this.isKnocked,
      (this.isScoped || this.input.firing) && !this.isKnocked,
      false,
      false,
      this.walkPhase,
      dt,
      this.isKnocked
    );

    // Feedback timers & Damage popups
    this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);
    this.damageFlashTimer = Math.max(0, this.damageFlashTimer - dt);
    this.hitDirTimer = Math.max(0, this.hitDirTimer - dt);
    this.streakTimer = Math.max(0, this.streakTimer - dt);
    if (this.streakTimer <= 0) this.streakCount = 0;
    this.calloutTimer = Math.max(0, this.calloutTimer - dt);
    if (this.calloutTimer <= 0) this.calloutText = null;
    this.pickupToastTimer = Math.max(0, this.pickupToastTimer - dt);
    if (this.pickupToastTimer <= 0) this.pickupToast = null;

    for (let i = this.damagePopups.length - 1; i >= 0; i--) {
      const dp = this.damagePopups[i];
      dp.life -= dt;
      dp.wy += dt * 1.15;
      if (dp.life <= 0) this.damagePopups.splice(i, 1);
    }

    this.recoilPitch = THREE.MathUtils.damp(this.recoilPitch, 0, 12, dt);
    this.cameraShake = THREE.MathUtils.damp(this.cameraShake, 0, 14, dt);
  }

  private animateCharacterRig(
    rig: CharacterRig,
    speedNorm: number,
    grounded: boolean,
    crouching: boolean,
    aiming: boolean,
    parachuting: boolean,
    freefall: boolean,
    walkPhase: number,
    dt: number,
    knocked = false
  ): void {
    const targetDrop = knocked ? -0.68 : crouching ? -0.34 : 0;
    rig.bodyPivot.position.y = THREE.MathUtils.damp(rig.bodyPivot.position.y, targetDrop, 14, dt);
    rig.bodyPivot.rotation.x = THREE.MathUtils.damp(
      rig.bodyPivot.rotation.x,
      freefall ? 0.55 : parachuting ? 0.14 : knocked ? 0.35 : 0,
      10,
      dt
    );

    if (freefall) {
      rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -Math.PI * 0.55, 10, dt);
      rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, 0.85, 10, dt);
      rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -Math.PI * 0.55, 10, dt);
      rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, -0.75, 10, dt);
      rig.leftLeg.rotation.x = 0.25;
      rig.rightLeg.rotation.x = -0.25;
      rig.torsoGroup.rotation.y = 0;
      rig.torsoGroup.rotation.x = 0;
      return;
    }

    if (parachuting) {
      rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -Math.PI * 0.82, 10, dt);
      rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, 0.35, 10, dt);
      rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -Math.PI * 0.82, 10, dt);
      rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, -0.35, 10, dt);
      rig.leftLeg.rotation.x = 0.22;
      rig.rightLeg.rotation.x = -0.18;
      rig.torsoGroup.rotation.y = 0;
      rig.torsoGroup.rotation.x = 0;
      return;
    }

    const swing = grounded && speedNorm > 0.04 ? Math.sin(walkPhase) * 0.62 * speedNorm : 0;
    const targetLeftLeg = !grounded ? 0.42 : swing;
    const targetRightLeg = !grounded ? -0.32 : -swing;
    rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, targetLeftLeg, 16, dt);
    rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, targetRightLeg, 16, dt);

    const torsoTwist = grounded && speedNorm > 0.05 && !aiming ? Math.sin(walkPhase) * 0.08 * speedNorm : 0;
    const torsoLean = crouching ? 0.16 : grounded && speedNorm > 0.6 ? 0.11 : 0;
    rig.torsoGroup.rotation.y = THREE.MathUtils.damp(rig.torsoGroup.rotation.y, torsoTwist, 14, dt);
    rig.torsoGroup.rotation.x = THREE.MathUtils.damp(rig.torsoGroup.rotation.x, torsoLean, 12, dt);

    const aimLift = aiming ? -Math.PI * 0.52 : -Math.PI * 0.44 + Math.cos(walkPhase) * 0.05 * speedNorm;
    rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, aimLift, 18, dt);
    rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, 0, 14, dt);
    rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, aiming ? -Math.PI * 0.45 : -Math.PI * 0.34, 16, dt);
    rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, 0.24, 14, dt);
  }

  private resolveCharacterCollisions(isPlayer: boolean, bot?: BotActor): void {
    const rad = 0.48;
    let cx = isPlayer ? this.playerX : bot!.x;
    let cz = isPlayer ? this.playerZ : bot!.z;
    const cy = isPlayer ? this.playerY : bot!.y;

    const checkBoxes = (boxes: ColliderBox[]) => {
      for (const b of boxes) {
        if (!b.blocksMovement) continue;
        if (b.cx !== undefined && Math.abs(cx - b.cx) > b.halfSpan! + rad) continue;
        if (b.cz !== undefined && Math.abs(cz - b.cz) > b.halfSpan! + rad) continue;
        if (cy > b.maxY - 0.1 || cy + 1.7 < b.minY) continue;
        const nearX = THREE.MathUtils.clamp(cx, b.minX, b.maxX);
        const nearZ = THREE.MathUtils.clamp(cz, b.minZ, b.maxZ);
        const dx = cx - nearX;
        const dz = cz - nearZ;
        const distSq = dx * dx + dz * dz;
        if (distSq < rad * rad) {
          const dist = Math.sqrt(distSq) || 0.001;
          const push = rad - dist;
          cx += (dx / dist) * push;
          cz += (dz / dist) * push;
        }
      }
    };

    checkBoxes(this.boxColliders);
    checkBoxes(this.glooBoxes);

    for (const c of this.cylColliders) {
      if (cy > c.maxY) continue;
      const dx = cx - c.x;
      if (Math.abs(dx) > c.radius + rad) continue;
      const dz = cz - c.z;
      if (Math.abs(dz) > c.radius + rad) continue;
      const minDist = rad + c.radius;
      const dSq = dx * dx + dz * dz;
      if (dSq < minDist * minDist) {
        const d = Math.sqrt(dSq) || 0.001;
        const push = minDist - d;
        cx += (dx / d) * push;
        cz += (dz / d) * push;
      }
    }

    if (isPlayer) {
      this.playerX = cx;
      this.playerZ = cz;
    } else if (bot) {
      bot.x = cx;
      bot.z = cz;
    }
  }

  private firePlayerWeapon(): void {
    const cfg = WEAPONS[this.activeWeapon];
    const slot = this.weaponSlots[this.activeWeapon];
    const suppressed = slot.attachments.suppressor;
    const hasScope = slot.attachments.scope;
    slot.mag--;
    this.fireCooldown = 1 / cfg.fireRate;
    this.shotsFired++;
    this.playerMuzzleFlashTimer = 0.055;

    this.sound.playGunshot(this.activeWeapon, 0, suppressed);
    const baseRecoil = this.activeWeapon === 'sniper' ? 0.045 : this.activeWeapon === 'shotgun' ? 0.038 : 0.012;
    this.recoilPitch += suppressed ? baseRecoil * 0.72 : baseRecoil;
    this.cameraShake = Math.max(this.cameraShake, this.activeWeapon === 'sniper' ? 0.22 : suppressed ? 0.05 : 0.08);
    if (!suppressed) {
      this.shotBlips.push({ x: this.playerX, z: this.playerZ, life: 1.4 });
    }

    // Calculate center-screen aim ray
    const camDir = _v1.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    const camOrigin = _v2.copy(this.camera.position);

    // Find world target point along crosshair
    const aimHit = this.castShotRay(
      camOrigin.x, camOrigin.y, camOrigin.z,
      camDir.x, camDir.y, camDir.z,
      cfg.range,
      'player',
      false
    );
    const targetDist = aimHit.dist;
    _v3.copy(camOrigin).addScaledVector(camDir, targetDist);

    // Muzzle origin
    this.playerRig.muzzlePoint.getWorldPosition(_muzzle);

    for (let p = 0; p < cfg.pellets; p++) {
      let spreadScale = this.isCrouching ? 0.65 : this.isScoped ? 0.25 : 1.0;
      if (hasScope) spreadScale *= 0.65;
      if (suppressed) spreadScale *= 0.82;
      const sp = cfg.spread * spreadScale;
      _v4.copy(_v3).sub(_muzzle).normalize();
      _v4.x += (Math.random() - 0.5) * sp;
      _v4.y += (Math.random() - 0.5) * sp;
      _v4.z += (Math.random() - 0.5) * sp;
      _v4.normalize();

      const shotRes = this.castShotRay(
        _muzzle.x, _muzzle.y, _muzzle.z,
        _v4.x, _v4.y, _v4.z,
        cfg.range,
        'player',
        true
      );

      this.spawnTracer(_muzzle, _v4, shotRes.dist, cfg.bulletSpeed, true);

      if (p === 0 && this.isMultiplayer && this.mpClient) {
        this.mpClient.send({
          type: 'player:fire',
          ox: _muzzle.x,
          oy: _muzzle.y,
          oz: _muzzle.z,
          dx: _v4.x,
          dy: _v4.y,
          dz: _v4.z,
          weapon: this.activeWeapon,
          suppressed,
        });
      }

      const kellyMult = this.heroId === 'kelly' && this.skillActiveTimer > 0 ? 1.3 : 1.0;

      if (shotRes.hitRemote) {
        const dmg = Math.round(cfg.damage * kellyMult * (shotRes.headshot ? cfg.headshotMult : 1));
        if (this.isMultiplayer && this.mpClient) {
          this.mpClient.send({
            type: 'combat:hit',
            targetId: shotRes.hitRemote.id,
            dmg,
            headshot: shotRes.headshot,
            weapon: cfg.shortName,
            shooterX: this.playerX,
            shooterZ: this.playerZ,
          });
        }
        this.spawnImpactParticles(shotRes.hitX, shotRes.hitY, shotRes.hitZ, shotRes.headshot ? 0xfacc15 : 0xef4444, 5);
      } else if (shotRes.hitBot) {
        const dmg = Math.round(cfg.damage * kellyMult * (shotRes.headshot ? cfg.headshotMult : 1));
        if (this.isMultiplayer && !this.mpIsHost && this.mpClient) {
          this.mpClient.send({
            type: 'bot:damage',
            botId: shotRes.hitBot.id,
            dmg,
            headshot: shotRes.headshot,
            weapon: cfg.shortName,
          });
          this.shotsHit++;
          this.damageDealt += dmg;
          this.hitMarkerTimer = 0.2;
          this.hitMarkerHeadshot = shotRes.headshot;
          if (shotRes.headshot) this.sound.playHeadshot();
          else this.sound.playHitmarker(false);
        } else {
          this.applyDamageToBot(shotRes.hitBot, dmg, 'You', cfg.shortName, true, shotRes.headshot);
        }
        this.spawnImpactParticles(shotRes.hitX, shotRes.hitY, shotRes.hitZ, shotRes.headshot ? 0xfacc15 : 0xef4444, 5);
      } else if (shotRes.hitGloo) {
        shotRes.hitGloo.hp -= cfg.damage;
        if (this.isMultiplayer && this.mpClient) {
          this.mpClient.send({ type: 'gloo:damage', glooId: shotRes.hitGloo.id, dmg: cfg.damage });
        }
        this.spawnImpactParticles(shotRes.hitX, shotRes.hitY, shotRes.hitZ, 0x7dd3fc, 6);
      } else if (shotRes.hitWorld) {
        this.spawnImpactParticles(shotRes.hitX, shotRes.hitY, shotRes.hitZ, 0xfde68a, 3);
      }
    }
  }

  private castShotRay(
    ox: number, oy: number, oz: number,
    dx: number, dy: number, dz: number,
    maxRange: number,
    shooterId: string,
    checkActors: boolean
  ): {
    dist: number;
    hitWorld: boolean;
    hitBot: BotActor | null;
    hitRemote: RemotePlayerActor | null;
    hitPlayer: boolean;
    hitGloo: GlooWallInstance | null;
    headshot: boolean;
    hitX: number;
    hitY: number;
    hitZ: number;
  } {
    let bestDist = maxRange;
    let hitWorld = false;
    let hitBot: BotActor | null = null;
    let hitRemote: RemotePlayerActor | null = null;
    let hitPlayer = false;
    let hitGloo: GlooWallInstance | null = null;
    let headshot = false;

    for (const b of this.boxColliders) {
      if (!b.blocksBullets) continue;
      const t = intersectRayBox(ox, oy, oz, dx, dy, dz, b, bestDist);
      if (t >= 0 && t < bestDist) {
        bestDist = t;
        hitWorld = true;
      }
    }

    for (const g of this.glooWalls) {
      const t = intersectRayBox(ox, oy, oz, dx, dy, dz, g.collider, bestDist);
      if (t >= 0 && t < bestDist) {
        bestDist = t;
        hitWorld = false;
        hitGloo = g;
      }
    }

    for (const c of this.cylColliders) {
      if (!c.blocksBullets) continue;
      const t = intersectRayCylinder(ox, oy, oz, dx, dy, dz, c.x, c.z, c.radius, c.maxY, bestDist);
      if (t >= 0 && t < bestDist) {
        bestDist = t;
        hitWorld = true;
        hitGloo = null;
      }
    }

    // Terrain ground intersection approximation (step check along ray if downward)
    if (dy < -0.05 && oy < 45) {
      const stepCount = 8;
      const stepLen = Math.min(bestDist, 90) / stepCount;
      for (let s = 1; s <= stepCount; s++) {
        const d = s * stepLen;
        const sx = ox + dx * d;
        const sy = oy + dy * d;
        const sz = oz + dz * d;
        if (sy <= groundHeightAt(sx, sz)) {
          bestDist = d;
          hitWorld = true;
          hitGloo = null;
          break;
        }
      }
    }

    if (checkActors) {
      // Check remote multiplayer players (skip squad teammates when shooter is local player)
      for (const rp of this.remotePlayers.values()) {
        if (!rp.alive || rp.id === shooterId) continue;
        if (shooterId === 'player' && this.mpTeamMode === 'squad' && rp.team === this.mpMyTeam) continue;
        const topY = rp.y + (rp.knocked ? 0.95 : rp.crouch ? 1.35 : 1.78);
        const t = intersectRayCylinder(ox, oy, oz, dx, dy, dz, rp.x, rp.z, 0.54, topY, bestDist);
        if (t >= 0 && t < bestDist) {
          const hy = oy + dy * t;
          if (hy >= rp.y) {
            bestDist = t;
            hitRemote = rp;
            hitBot = null;
            hitWorld = false;
            hitGloo = null;
            hitPlayer = false;
            headshot = !rp.knocked && hy > rp.y + (rp.crouch ? 1.05 : 1.42);
          }
        }
      }

      // Check bots
      for (const b of this.bots) {
        if (!b.alive || b.id === shooterId) continue;
        const topY = b.y + (b.crouching ? 1.35 : 1.78);
        const t = intersectRayCylinder(ox, oy, oz, dx, dy, dz, b.x, b.z, 0.52, topY, bestDist);
        if (t >= 0 && t < bestDist) {
          const hy = oy + dy * t;
          if (hy >= b.y) {
            bestDist = t;
            hitBot = b;
            hitRemote = null;
            hitWorld = false;
            hitGloo = null;
            hitPlayer = false;
            headshot = hy > b.y + (b.crouching ? 1.05 : 1.42);
          }
        }
      }

      // Check player
      if (shooterId !== 'player' && this.hp > 0 && (this.phase === 'playing' || this.phase === 'parachuting')) {
        const topY = this.playerY + (this.isCrouching || this.isKnocked ? 1.35 : 1.78);
        const t = intersectRayCylinder(ox, oy, oz, dx, dy, dz, this.playerX, this.playerZ, 0.48, topY, bestDist);
        if (t >= 0 && t < bestDist) {
          const hy = oy + dy * t;
          if (hy >= this.playerY) {
            bestDist = t;
            hitPlayer = true;
            hitBot = null;
            hitRemote = null;
            hitWorld = false;
            hitGloo = null;
            headshot = hy > this.playerY + (this.isCrouching ? 1.05 : 1.42);
          }
        }
      }
    }

    return {
      dist: bestDist,
      hitWorld,
      hitBot,
      hitRemote,
      hitPlayer,
      hitGloo,
      headshot,
      hitX: ox + dx * bestDist,
      hitY: oy + dy * bestDist,
      hitZ: oz + dz * bestDist,
    };
  }

  private applyDamageToBot(
    bot: BotActor,
    rawDmg: number,
    killerName: string,
    weaponShort: string,
    fromPlayer: boolean,
    headshot = false
  ): void {
    if (!bot.alive) return;

    let dmg = rawDmg;
    let armorHit = false;
    if (headshot && bot.helmet > 0) {
      armorHit = true;
      const absorbed = Math.min(bot.helmet, Math.round(dmg * 0.36));
      bot.helmet -= absorbed;
      dmg -= absorbed;
    } else if (bot.armor > 0 && !headshot) {
      armorHit = true;
      const absorbed = Math.min(bot.armor, Math.round(dmg * 0.42));
      bot.armor -= absorbed;
      dmg -= absorbed;
    }
    bot.hp = Math.max(0, bot.hp - dmg);
    bot.hitFlashTimer = 0.14;

    if (fromPlayer) {
      this.shotsHit++;
      this.damageDealt += dmg;
      this.hitMarkerTimer = 0.2;
      this.hitMarkerKill = bot.hp <= 0;
      this.hitMarkerHeadshot = headshot;
      if (headshot) {
        this.sound.playHeadshot();
      } else {
        this.sound.playHitmarker(bot.hp <= 0);
      }

      if (this.damagePopups.length < 12) {
        this.damagePopups.push({
          id: this.damagePopupSeq++,
          value: dmg,
          headshot,
          armorHit,
          wx: bot.x + (Math.random() - 0.5) * 0.5,
          wy: bot.y + (headshot ? 1.95 : 1.35),
          wz: bot.z + (Math.random() - 0.5) * 0.5,
          life: 0.72,
          maxLife: 0.72,
        });
      }
    }

    // Alert bot to fight back or take cover
    if (bot.hp > 0) {
      if (bot.hp < 70 && bot.glooWalls > 0 && bot.glooCooldown <= 0) {
        this.deployGlooForActor(bot.x, bot.z, bot.yaw);
        bot.glooWalls--;
        bot.glooCooldown = 6;
      }
      if (bot.hp < 80) {
        bot.state = 'cover';
        bot.decisionTimer = 0;
      } else if (fromPlayer) {
        bot.targetId = 'player';
        bot.state = 'combat';
      }
    } else {
      bot.alive = false;
      bot.rig.root.visible = false;
      this.spawnImpactParticles(bot.x, bot.y + 1.0, bot.z, headshot ? 0xfacc15 : 0xfef08a, 12);

      // Spawn Free Fire Deathbox with glowing light pillar
      const dbY = groundHeightAt(bot.x, bot.z);
      const db = createDeathBoxModel();
      db.position.set(bot.x, dbY, bot.z);
      this.scene.add(db);
      this.deathBoxes.push(db);

      if (fromPlayer) {
        this.kills++;
        this.ffCoins += 100;
        if (headshot) this.headshots++;
        this.streakCount = this.streakTimer > 0 ? this.streakCount + 1 : 1;
        this.streakTimer = 6.5;
        if (!this.firstBloodDone) {
          this.firstBloodDone = true;
          this.triggerCallout(headshot ? 'FIRST BLOOD · HEADSHOT!' : 'FIRST BLOOD!', 'red');
        } else if (this.streakCount >= 3) {
          this.triggerCallout('TRIPLE KILL!', 'gold');
        } else if (this.streakCount === 2) {
          this.triggerCallout('DOUBLE KILL!', 'gold');
        } else if (headshot) {
          this.triggerCallout('HEADSHOT!', 'gold');
        }
        this.showToast(`Eliminated ${bot.name}! +100 FF Coins`);
      } else if (!this.firstBloodDone) {
        this.firstBloodDone = true;
      }

      this.pushKillFeed(killerName, bot.name, headshot ? `${weaponShort} HS` : weaponShort, fromPlayer, false);
      if (this.isMultiplayer && this.mpIsHost && this.mpClient) {
        const myName = this.mpClient.room?.members.find((m) => m.id === this.mpMyId)?.name ?? 'Host';
        this.mpClient.send({
          type: 'bots:kill_feed',
          killer: fromPlayer ? myName : killerName,
          victim: bot.name,
          weapon: headshot ? `${weaponShort} HS` : weaponShort,
        });
      }

      // Drop a glowing medkit/gloo/inhaler/coins crate where bot died
      const dropRoll = Math.random();
      const dropType: LootType =
        dropRoll < 0.25 ? 'medkit' : dropRoll < 0.5 ? 'gloo' : dropRoll < 0.75 ? 'inhaler' : 'coins';
      const mesh = createLootBoxModel(dropType);
      mesh.position.set(bot.x, dbY, bot.z);
      this.scene.add(mesh);
      this.lootItems.push({
        id: Math.floor(Math.random() * 100000),
        type: dropType,
        x: bot.x,
        y: dbY,
        z: bot.z,
        mesh,
        floatMesh: (mesh.userData.floatMesh as THREE.Object3D) ?? null,
        collected: false,
        respawnTimer: 0,
      });
    }
  }

  private applyDamageToPlayer(
    rawDmg: number,
    attackerName: string,
    weaponShort: string,
    fromZone = false,
    attackerX?: number,
    attackerZ?: number,
    headshot = false
  ): void {
    if (this.phase !== 'playing' && this.phase !== 'parachuting') return;

    // Chrono's Time Turner dome blocks incoming gunfire/explosions
    if (!fromZone && this.heroId === 'chrono' && this.skillActiveTimer > 0) {
      this.spawnImpactParticles(this.playerX, this.playerY + 1.2, this.playerZ, 0x38bdf8, 4);
      return;
    }

    // In multiplayer, damage/zone HP/knock/elim are server-authoritative
    if (this.isMultiplayer && this.mpClient) {
      if (fromZone || attackerName === 'Frag Grenade' || attackerName === 'Danger Zone') {
        this.mpClient.send({
          type: 'player:zone_dmg',
          dmg: Math.max(1, Math.round(rawDmg)),
          source: attackerName === 'Danger Zone' ? 'Danger Zone' : 'Safe Zone',
        });
      }
      return;
    }

    let dmg = rawDmg;
    if (!fromZone) {
      if (headshot && this.helmet > 0) {
        const absorbed = Math.min(this.helmet, Math.round(dmg * 0.42));
        this.helmet -= absorbed;
        dmg -= absorbed;
      } else if (!headshot && this.armor > 0) {
        const absorbed = Math.min(this.armor, Math.round(dmg * 0.45));
        this.armor -= absorbed;
        dmg -= absorbed;
      }
    }
    this.hp = Math.max(0, this.hp - dmg);
    if (!fromZone) {
      this.damageFlashTimer = 0.25;
      this.cameraShake = Math.max(this.cameraShake, 0.22);
      this.sound.playPlayerHurt();
      if (attackerX !== undefined && attackerZ !== undefined) {
        const angleToAttacker = Math.atan2(-(attackerX - this.playerX), -(attackerZ - this.playerZ));
        this.hitDirAngle = this.playerYaw - angleToAttacker;
        this.hitDirTimer = 0.9;
      }
    }

    if (this.hp <= 0) {
      const aliveBots = this.bots.filter((b) => b.alive).length;
      this.placement = aliveBots + 1;
      this.eliminatedBy = fromZone ? 'Safe Zone' : attackerName;
      this.pushKillFeed(attackerName, 'You', weaponShort, false, true);
      this.phase = 'gameover';
      this.sound.stopAirLoop();
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock();
      }
      this.lastRpDelta = Math.max(
        this.mode === 'ranked' ? -18 : -8,
        (16 - this.placement) * 2 + this.kills * 4 - 10
      );
      this.onMatchComplete?.(false, this.kills, this.damageDealt, this.lastRpDelta);
      this.emitHud();
    }
  }

  private tryDeployPlayerGloo(): void {
    if (this.glooWallsCount <= 0) {
      this.showToast('No Gloo Walls left!');
      return;
    }
    this.glooWallsCount--;
    if (this.isMultiplayer && this.mpClient) {
      const gx = this.playerX - Math.sin(this.playerYaw) * 3.1;
      const gz = this.playerZ - Math.cos(this.playerYaw) * 3.1;
      this.mpClient.send({ type: 'gloo:deploy', x: gx, z: gz, yaw: this.playerYaw });
    } else {
      this.deployGlooForActor(this.playerX, this.playerZ, this.playerYaw);
    }
    this.sound.playGlooDeploy();
    this.showToast('Gloo Wall Deployed (10s)');
  }

  private deployGlooForActor(
    ax: number,
    az: number,
    yaw: number,
    explicitId?: string,
    fromNetwork = false
  ): void {
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    const gx = fromNetwork ? ax : ax - sin * 3.1;
    const gz = fromNetwork ? az : az - cos * 3.1;
    const gy = groundHeightAt(gx, gz);

    const mesh = createGlooWallModel();
    mesh.position.set(gx, gy, gz);
    mesh.rotation.y = yaw;
    this.scene.add(mesh);

    const halfX = (Math.abs(4.2 * cos) + Math.abs(0.95 * sin)) * 0.5;
    const halfZ = (Math.abs(4.2 * sin) + Math.abs(0.95 * cos)) * 0.5;
    const id = explicitId ?? `gloo-${Date.now()}-${Math.random()}`;
    const collider: ColliderBox = {
      minX: gx - halfX,
      maxX: gx + halfX,
      minY: gy,
      maxY: gy + 2.4,
      minZ: gz - halfZ,
      maxZ: gz + halfZ,
      cx: gx,
      cz: gz,
      halfSpan: Math.max(halfX, halfZ),
      blocksBullets: true,
      blocksMovement: true,
      isGloo: true,
      glooId: id,
    };

    const inst: GlooWallInstance = {
      id,
      mesh,
      collider,
      x: gx,
      z: gz,
      yaw,
      hp: 340,
      maxHp: 340,
      life: GLOO_DURATION,
      maxLife: GLOO_DURATION,
    };
    this.glooWalls.push(inst);
    this.glooBoxes.push(collider);
  }

  private updateGlooWalls(dt: number): void {
    for (let i = this.glooWalls.length - 1; i >= 0; i--) {
      const g = this.glooWalls[i];
      g.life -= dt;
      if (g.life < 1.5) {
        const s = Math.max(0.05, g.life / 1.5);
        g.mesh.scale.set(1, s, 1);
      }
      if (g.life <= 0 || g.hp <= 0) {
        this.spawnImpactParticles(g.x, g.mesh.position.y + 1.1, g.z, 0x7dd3fc, 10);
        this.scene.remove(g.mesh);
        this.glooWalls.splice(i, 1);
        const bIdx = this.glooBoxes.indexOf(g.collider);
        if (bIdx >= 0) this.glooBoxes.splice(bIdx, 1);
      }
    }
  }

  private updateSafeZone(dt: number): void {
    const holdDur = this.mode === 'rush' ? 16 : ZONE_HOLD_SECONDS;
    const shrinkDur = this.mode === 'rush' ? 8 : ZONE_SHRINK_SECONDS;

    if (this.zonePhase < ZONE_RADII.length - 1) {
      this.zoneTimer -= dt;
      if (!this.zoneShrinking && this.zoneTimer <= 0) {
        this.zoneShrinking = true;
        this.zoneTimer = shrinkDur;
        this.startZoneCenterX = this.zoneCenterX;
        this.startZoneCenterZ = this.zoneCenterZ;
        this.startZoneRadius = this.zoneRadius;
      } else if (this.zoneShrinking) {
        const t = 1 - Math.max(0, this.zoneTimer) / shrinkDur;
        this.zoneCenterX = THREE.MathUtils.lerp(this.startZoneCenterX, this.nextZoneCenterX, t);
        this.zoneCenterZ = THREE.MathUtils.lerp(this.startZoneCenterZ, this.nextZoneCenterZ, t);
        this.zoneRadius = THREE.MathUtils.lerp(this.startZoneRadius, this.nextZoneRadius, t);
        if (this.zoneTimer <= 0) {
          this.zoneShrinking = false;
          this.zonePhase++;
          this.zoneTimer = holdDur;
          const nextR = ZONE_RADII[Math.min(this.zonePhase + 1, ZONE_RADII.length - 1)];
          this.pickNextZoneCenter(nextR);
        }
      }
    }

    // Update 3D zone mesh + glowing 3D energy dome
    this.zoneMesh.position.x = this.zoneCenterX;
    this.zoneMesh.position.z = this.zoneCenterZ;
    this.zoneMesh.scale.set(this.zoneRadius, 1, this.zoneRadius);

    this.zoneDomeMesh.position.x = this.zoneCenterX;
    this.zoneDomeMesh.position.z = this.zoneCenterZ;
    this.zoneDomeMesh.scale.set(
      this.zoneRadius,
      Math.min(82, Math.max(26, this.zoneRadius * 0.68)),
      this.zoneRadius
    );

    this.zoneRingMesh.position.x = this.zoneCenterX;
    this.zoneRingMesh.position.z = this.zoneCenterZ;
    this.zoneRingMesh.scale.set(this.zoneRadius, this.zoneRadius, 1);

    // Damage actors outside safe zone
    const pDist = Math.hypot(this.playerX - this.zoneCenterX, this.playerZ - this.zoneCenterZ);
    if (pDist > this.zoneRadius && this.phase === 'playing') {
      this.zoneDamageAccum += dt * (6 + this.zonePhase * 3);
      if (this.zoneDamageAccum >= 1) {
        const whole = Math.floor(this.zoneDamageAccum);
        this.zoneDamageAccum -= whole;
        this.applyDamageToPlayer(whole, 'Safe Zone', 'ZONE', true);
      }
    } else {
      this.zoneDamageAccum = 0;
    }

    if (!this.isMultiplayer || this.mpIsHost) {
      for (const b of this.bots) {
        if (!b.alive) continue;
        const bd = Math.hypot(b.x - this.zoneCenterX, b.z - this.zoneCenterZ);
        if (bd > this.zoneRadius) {
          b.hp -= dt * (6 + this.zonePhase * 3);
          if (b.hp <= 0) {
            b.alive = false;
            b.rig.root.visible = false;
            this.pushKillFeed('Safe Zone', b.name, 'ZONE', false, false);
            if (this.isMultiplayer && this.mpIsHost && this.mpClient) {
              this.mpClient.send({ type: 'bots:kill_feed', killer: 'Safe Zone', victim: b.name, weapon: 'ZONE' });
            }
          }
        }
      }
    }
  }

  private updateRedZone(dt: number): void {
    if (this.phase !== 'playing') return;
    this.redZoneTimer -= dt;

    if (!this.redZoneActive) {
      if (this.redZoneTimer <= 0 && this.zoneRadius > 36) {
        this.redZoneActive = true;
        this.redZoneTimer = 14;
        this.redZoneBombAccum = 1.8;
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * Math.min(this.zoneRadius * 0.55, 65);
        this.redZoneX = this.zoneCenterX + Math.cos(a) * r;
        this.redZoneZ = this.zoneCenterZ + Math.sin(a) * r;
        this.redZoneRadius = 26;
        this.redZoneMesh.position.set(this.redZoneX, groundHeightAt(this.redZoneX, this.redZoneZ) + 1.8, this.redZoneZ);
        this.redZoneMesh.scale.set(this.redZoneRadius, this.redZoneRadius, 1);
        this.redZoneMesh.visible = true;
        this.sound.playRedZoneWarning();
        this.triggerCallout('RED DANGER ZONE!', 'red');
      }
      return;
    }

    this.redZoneBombAccum -= dt;
    if (this.redZoneBombAccum <= 0) {
      this.redZoneBombAccum = 2.1;
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * this.redZoneRadius * 0.88;
      const bx = this.redZoneX + Math.cos(a) * r;
      const bz = this.redZoneZ + Math.sin(a) * r;
      const by = groundHeightAt(bx, bz);
      const distP = Math.hypot(bx - this.playerX, bz - this.playerZ);
      this.sound.playExplosion(distP);
      this.spawnImpactParticles(bx, by + 0.6, bz, 0xef4444, 16);
      this.spawnImpactParticles(bx, by + 1.0, bz, 0xfef08a, 10);
      if (distP < 22) {
        this.cameraShake = Math.max(this.cameraShake, 0.35 * (1 - distP / 22));
      }
      if (distP < 5.5) {
        this.applyDamageToPlayer(38, 'Danger Zone', 'BOMB', false, bx, bz);
      }
      for (const b of this.bots) {
        if (!b.alive) continue;
        if (Math.hypot(b.x - bx, b.z - bz) < 6.0) {
          this.applyDamageToBot(b, 48, 'Danger Zone', 'BOMB', false, false);
        }
      }
    }

    if (this.redZoneTimer <= 0) {
      this.redZoneActive = false;
      this.redZoneTimer = 28;
      this.redZoneMesh.visible = false;
    }
  }

  private activateHeroSkill(): void {
    if (this.skillCooldown > 0) {
      this.showToast(`Skill ready in ${Math.ceil(this.skillCooldown)}s`);
      return;
    }
    const cfg = HEROES[this.heroId];
    this.skillCooldown = cfg.cooldown;
    this.skillActiveTimer = cfg.duration;
    this.sound.playSkillActivate();

    if (this.isMultiplayer && this.mpClient) {
      this.mpClient.send({ type: 'skill:use', heroId: this.heroId });
    }

    if (this.heroId === 'alok') {
      this.alokAuraMesh.visible = true;
      this.triggerCallout('DROP THE BEAT!', 'gold');
      this.showToast('DJ Alok: +10 HP/s & +22% Speed (5s)');
    } else if (this.heroId === 'chrono') {
      this.chronoDomeMesh.visible = true;
      this.triggerCallout('TIME TURNER!', 'cyan');
      this.showToast('Chrono Shield Active (5s)');
    } else if (this.heroId === 'kelly') {
      this.kellyDashMesh.visible = true;
      this.triggerCallout('DEADLY VELOCITY!', 'gold');
      this.showToast('Kelly: +35% Speed & +30% DMG (6s)');
    } else if (this.heroId === 'skyler') {
      this.hp = Math.min(this.maxHp, this.hp + 60);
      const fwdX = -Math.sin(this.playerYaw);
      const fwdZ = -Math.cos(this.playerYaw);
      let shattered = 0;
      for (const g of this.glooWalls) {
        const dx = g.x - this.playerX;
        const dz = g.z - this.playerZ;
        const d = Math.hypot(dx, dz);
        if (d < 34) {
          const dot = (dx * fwdX + dz * fwdZ) / Math.max(0.01, d);
          if (dot > 0.1 || d < 6) {
            g.hp = 0;
            shattered++;
            if (this.isMultiplayer && this.mpClient) {
              this.mpClient.send({ type: 'gloo:damage', glooId: g.id, dmg: 999 });
            }
          }
        }
      }
      this.spawnImpactParticles(this.playerX + fwdX * 3, this.playerY + 1.2, this.playerZ + fwdZ * 3, 0xfb7185, 14);
      this.triggerCallout('RIPTIDE RHYTHM!', 'red');
      this.showToast(shattered > 0 ? `Skyler: Shattered ${shattered} Gloo +60 HP` : 'Skyler Sonic Wave +60 HP');
    }
  }

  private throwGrenade(): void {
    if (this.grenades <= 0) {
      this.showToast('No Frag Grenades left!');
      return;
    }
    this.grenades--;
    const dir = _v1.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    const mesh = createGrenadeMesh();
    const sx = this.playerX + dir.x * 0.85;
    const sy = this.playerY + 1.55;
    const sz = this.playerZ + dir.z * 0.85;
    const vx = dir.x * 21;
    const vy = dir.y * 21 + 5.8;
    const vz = dir.z * 21;
    mesh.position.set(sx, sy, sz);
    this.scene.add(mesh);

    this.activeGrenades.push({
      mesh,
      x: sx,
      y: sy,
      z: sz,
      vx,
      vy,
      vz,
      fuse: 1.9,
    });
    if (this.isMultiplayer && this.mpClient) {
      this.mpClient.send({ type: 'grenade:throw', sx, sy, sz, vx, vy, vz });
    }
    this.sound.playReload('start');
    this.showToast(`Frag Grenade Thrown (${this.grenades} left)`);
  }

  private updateGrenades(dt: number): void {
    for (let i = this.activeGrenades.length - 1; i >= 0; i--) {
      const g = this.activeGrenades[i];
      g.fuse -= dt;
      g.vy -= 18 * dt;
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      g.z += g.vz * dt;
      g.mesh.rotation.x += dt * 9;
      g.mesh.rotation.y += dt * 7;

      const gy = this.surfaceHeightAt(g.x, g.z, g.y) + 0.18;
      if (g.y < gy) {
        g.y = gy;
        g.vy = Math.abs(g.vy) * 0.42;
        g.vx *= 0.68;
        g.vz *= 0.68;
      }
      g.mesh.position.set(g.x, g.y, g.z);

      if (g.fuse <= 0) {
        this.detonateGrenade(g);
        this.scene.remove(g.mesh);
        this.activeGrenades.splice(i, 1);
      }
    }
  }

  private detonateGrenade(g: ActiveGrenade): void {
    const distToPlayer = Math.hypot(g.x - this.playerX, g.z - this.playerZ);
    this.sound.playExplosion(distToPlayer);
    this.spawnImpactParticles(g.x, g.y + 0.5, g.z, 0xf97316, 18);
    this.spawnImpactParticles(g.x, g.y + 0.8, g.z, 0xfef08a, 12);
    if (distToPlayer < 18) {
      this.cameraShake = Math.max(this.cameraShake, 0.45 * (1 - distToPlayer / 18));
    }

    for (const b of this.bots) {
      if (!b.alive) continue;
      const d = Math.hypot(b.x - g.x, b.z - g.z);
      if (d <= 7.2) {
        const dmg = Math.max(15, Math.round(96 * (1 - d / 7.8)));
        this.applyDamageToBot(b, dmg, 'You', 'FRAG', true, false);
      }
    }

    if (distToPlayer <= 6.5 && this.phase === 'playing') {
      const selfDmg = Math.max(10, Math.round(62 * (1 - distToPlayer / 7.0)));
      this.applyDamageToPlayer(selfDmg, 'Frag Grenade', 'FRAG', false, g.x, g.z);
    }

    for (const gw of this.glooWalls) {
      if (Math.hypot(gw.x - g.x, gw.z - g.z) <= 5.5) {
        gw.hp = 0;
      }
    }
  }

  private updateAirdrops(dt: number): void {
    if (this.phase === 'playing') {
      this.airdropTimer -= dt;
      if (this.airdropTimer <= 0 && this.airdrops.length < 3) {
        this.airdropTimer = 38;
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * Math.min(this.zoneRadius * 0.65, ISLAND_RADIUS * 0.62);
        const ax = this.zoneCenterX + Math.cos(a) * r;
        const az = this.zoneCenterZ + Math.sin(a) * r;
        const { group, chute, smoke } = createAirdropModel();
        group.position.set(ax, 108, az);
        this.scene.add(group);
        this.airdrops.push({ group, chute, smoke, x: ax, y: 108, z: az, landed: false, looted: false });
        this.triggerCallout('AIRDROP INCOMING!', 'cyan');
        this.showToast('Supply Airdrop Dropped!');
      }
    }

    const now = this.clock.elapsedTime;
    for (const ad of this.airdrops) {
      if (ad.looted) continue;
      const gy = groundHeightAt(ad.x, ad.z);
      if (!ad.landed) {
        ad.y -= 13.5 * dt;
        if (ad.y <= gy) {
          ad.y = gy;
          ad.landed = true;
          ad.chute.visible = false;
        }
        ad.group.position.set(ad.x, ad.y, ad.z);
      } else {
        ad.smoke.rotation.y += dt * 1.5;
        const sMat = ad.smoke.material as THREE.MeshBasicMaterial;
        sMat.opacity = 0.24 + Math.sin(now * 3.5) * 0.1;

        if (this.phase === 'playing' && Math.hypot(this.playerX - ad.x, this.playerZ - ad.z) < 2.3) {
          ad.looted = true;
          ad.group.visible = false;
          this.sound.playPickup();

          const awm = this.weaponSlots.sniper;
          const hadAwm = awm.owned;
          awm.owned = true;
          awm.reserve += 15;
          if (!hadAwm) {
            awm.mag = WEAPONS.sniper.magSize;
          }
          if (!awm.attachments.scope) {
            this.equipAttachmentOnWeapon('sniper', 'scope');
          }
          this.armor = this.maxArmor;
          this.helmet = this.maxHelmet;
          this.glooWallsCount = Math.min(8, this.glooWallsCount + 2);
          this.grenades = Math.min(4, this.grenades + 2);
          this.medkits = Math.min(6, this.medkits + 1);
          this.ffCoins += 150;
          this.triggerCallout('AIRDROP LOOTED!', 'gold');
          this.showToast('AWM + Lv3 Armor/Helmet + 150 Coins!');
        }
      }
    }
  }

  private updateLoot(dt: number): void {
    const pickupDist = this.settings.autoLoot ? 2.15 : 1.25;
    for (const item of this.lootItems) {
      if (item.collected) continue;

      // Player pickup check
      if (this.phase === 'playing') {
        const d = Math.hypot(this.playerX - item.x, this.playerZ - item.z);
        if (d < pickupDist && Math.abs(this.playerY - item.y) < 2.2) {
          this.collectLootForPlayer(item);
          continue;
        }
      }

      // Bot pickup check (authoritative on offline / MP host)
      if (!this.isMultiplayer || this.mpIsHost) {
        for (const b of this.bots) {
          if (!b.alive) continue;
          if (Math.hypot(b.x - item.x, b.z - item.z) < 1.7) {
            this.collectLootForBot(b, item);
            break;
          }
        }
      }
    }

    // Decay minimap shot blips
    for (let i = this.shotBlips.length - 1; i >= 0; i--) {
      this.shotBlips[i].life -= dt;
      if (this.shotBlips[i].life <= 0) this.shotBlips.splice(i, 1);
    }
  }

  private collectLootForPlayer(item: LootItem): void {
    item.collected = true;
    item.mesh.visible = false;
    if (this.isMultiplayer && this.mpClient) {
      this.mpClient.send({ type: 'loot:collect', lootId: item.id });
    }
    if (item.type === 'coins') {
      this.sound.playCoin();
    } else {
      this.sound.playPickup();
    }

    switch (item.type) {
      case 'ar':
      case 'smg':
      case 'shotgun':
      case 'sniper': {
        const slot = this.weaponSlots[item.type];
        const cfg = WEAPONS[item.type];
        const wasOwned = slot.owned;
        slot.owned = true;
        slot.reserve += cfg.magSize * 2;
        if (!wasOwned) {
          slot.mag = cfg.magSize;
          if (this.settings.autoLoot) {
            this.activeWeapon = item.type;
            this.setRigWeapon(this.playerRig, item.type);
            this.syncPlayerWeaponAttachments();
          }
          this.showToast(`Picked up ${cfg.name}`);
        } else {
          this.showToast(`+${cfg.magSize * 2} ${cfg.shortName} Ammo`);
        }
        break;
      }
      case 'medkit':
        this.medkits = Math.min(6, this.medkits + 1);
        this.showToast('+1 Medkit');
        break;
      case 'inhaler':
        this.inhalers = Math.min(6, this.inhalers + 1);
        this.showToast('+1 Inhaler (Press X)');
        break;
      case 'coins':
        this.ffCoins += 100;
        this.showToast('+100 FF Coins');
        break;
      case 'gloo':
        this.glooWallsCount = Math.min(8, this.glooWallsCount + 2);
        this.showToast('+2 Gloo Walls');
        break;
      case 'grenade':
        this.grenades = Math.min(4, this.grenades + 1);
        this.showToast('+1 Frag Grenade');
        break;
      case 'mushroom':
        this.ep = Math.min(this.maxEp, this.ep + 60);
        this.showToast('+60 EP Mushroom (Auto-Heals)');
        break;
      case 'armor':
        this.armor = Math.min(this.maxArmor, this.armor + 45);
        this.showToast('+45 Tactical Vest');
        break;
      case 'helmet':
        this.helmet = Math.min(this.maxHelmet, this.helmet + 45);
        this.showToast('+45 Tactical Helmet');
        break;
      case 'scope':
      case 'suppressor':
      case 'ext_mag': {
        const att = item.type;
        const attCfg = ATTACHMENTS[att];
        const activeSlot = this.weaponSlots[this.activeWeapon];
        if (!activeSlot.attachments[att]) {
          this.equipAttachmentOnWeapon(this.activeWeapon, att);
          this.showToast(`Equipped ${attCfg.name} on ${WEAPONS[this.activeWeapon].shortName}`);
        } else {
          this.attachmentBag[att]++;
          this.showToast(`+1 ${attCfg.name} stored in Bag`);
        }
        break;
      }
    }
  }

  private canPlayerScope(): boolean {
    return this.phase === 'playing';
  }

  private getEffectiveMagSize(w: WeaponId): number {
    const base = WEAPONS[w].magSize;
    return this.weaponSlots[w].attachments.ext_mag ? Math.round(base * 1.5) : base;
  }

  private getEffectiveReloadTime(w: WeaponId): number {
    const base = WEAPONS[w].reloadTime;
    return this.weaponSlots[w].attachments.ext_mag ? base * 0.78 : base;
  }

  private equipAttachmentOnWeapon(w: WeaponId, att: AttachmentType): void {
    const slot = this.weaponSlots[w];
    slot.attachments[att] = true;
    if (att === 'ext_mag') {
      const newMax = this.getEffectiveMagSize(w);
      const bonus = newMax - WEAPONS[w].magSize;
      slot.mag = Math.min(newMax, slot.mag + bonus);
    }
    this.syncPlayerWeaponAttachments();
  }

  private togglePlayerAttachment(att: AttachmentType): void {
    const slot = this.weaponSlots[this.activeWeapon];
    const attCfg = ATTACHMENTS[att];
    const wShort = WEAPONS[this.activeWeapon].shortName;

    if (slot.attachments[att]) {
      // Detach back to bag
      slot.attachments[att] = false;
      this.attachmentBag[att]++;
      if (att === 'ext_mag') {
        const baseMax = WEAPONS[this.activeWeapon].magSize;
        if (slot.mag > baseMax) {
          slot.reserve += slot.mag - baseMax;
          slot.mag = baseMax;
        }
      }
      if (att === 'scope' && this.activeWeapon !== 'sniper') {
        this.isScoped = false;
      }
      this.syncPlayerWeaponAttachments();
      this.sound.playReload('start');
      this.showToast(`Removed ${attCfg.shortName} from ${wShort}`);
    } else if (this.attachmentBag[att] > 0) {
      // Equip from bag
      this.attachmentBag[att]--;
      this.equipAttachmentOnWeapon(this.activeWeapon, att);
      this.sound.playPickup();
      this.showToast(`Equipped ${attCfg.name} on ${wShort}`);
    } else {
      this.showToast(`Find a ${attCfg.name} crate first`);
    }
  }

  private syncPlayerWeaponAttachments(): void {
    (Object.keys(this.playerRig.weaponMeshes) as WeaponId[]).forEach((wId) => {
      const group = this.playerRig.weaponMeshes[wId];
      const atts = this.weaponSlots[wId].attachments;
      const scopeObj = group.getObjectByName('att_scope');
      const suppObj = group.getObjectByName('att_suppressor');
      const magObj = group.getObjectByName('att_ext_mag');
      if (scopeObj) scopeObj.visible = atts.scope;
      if (suppObj) suppObj.visible = atts.suppressor;
      if (magObj) magObj.visible = atts.ext_mag;
    });
  }

  private collectLootForBot(bot: BotActor, item: LootItem): void {
    item.collected = true;
    item.mesh.visible = false;

    if (item.type === 'medkit' || item.type === 'inhaler') {
      bot.medkits++;
    } else if (item.type === 'gloo') {
      bot.glooWalls = Math.min(3, bot.glooWalls + 1);
    } else if (item.type === 'mushroom') {
      bot.hp = Math.min(bot.maxHp, bot.hp + 40);
    } else if (item.type === 'armor') {
      bot.armor = Math.min(100, bot.armor + 45);
    } else if (item.type === 'helmet') {
      bot.helmet = Math.min(100, bot.helmet + 45);
    } else if (item.type === 'ar' || item.type === 'smg' || item.type === 'shotgun' || item.type === 'sniper') {
      bot.weapon = item.type;
      bot.mag = WEAPONS[item.type].magSize;
      this.setRigWeapon(bot.rig, item.type);
    } else if (item.type === 'scope' || item.type === 'suppressor' || item.type === 'ext_mag') {
      const attObj = bot.rig.weaponMeshes[bot.weapon].getObjectByName(`att_${item.type}`);
      if (attObj) attObj.visible = true;
    }
  }

  private updateBots(dt: number): void {
    for (const b of this.bots) {
      if (!b.alive) continue;

      b.fireCooldown = Math.max(0, b.fireCooldown - dt);
      b.glooCooldown = Math.max(0, b.glooCooldown - dt);
      b.hitFlashTimer = Math.max(0, b.hitFlashTimer - dt);
      b.muzzleFlashTimer = Math.max(0, b.muzzleFlashTimer - dt);
      b.rig.muzzleFlashMesh.visible = b.muzzleFlashTimer > 0;
      b.decisionTimer -= dt;
      b.strafeTimer -= dt;

      if (b.strafeTimer <= 0) {
        b.strafeDir = Math.random() < 0.5 ? -1 : 1;
        b.strafeTimer = 1.1 + Math.random() * 1.4;
      }

      // Reloading
      if (b.reloadTimer > 0) {
        b.reloadTimer -= dt;
        if (b.reloadTimer <= 0) {
          b.mag = WEAPONS[b.weapon].magSize;
        }
      }

      // Self-healing if safe & injured
      if (b.hp < 105 && b.medkits > 0 && b.state !== 'combat') {
        if (b.healTimer <= 0) {
          b.healTimer = 1.6;
        } else {
          b.healTimer -= dt;
          if (b.healTimer <= 0) {
            b.medkits--;
            b.hp = Math.min(b.maxHp, b.hp + 65);
          }
        }
      }

      // Periodic AI state decision
      if (b.decisionTimer <= 0) {
        b.decisionTimer = 0.45 + Math.random() * 0.35;
        this.decideBotAction(b);
      }

      // Execute movement & aiming
      let moveSpeed = 5.4;
      let moveAngle = b.yaw;
      let shouldMove = true;

      if (b.state === 'combat' && b.targetId) {
        const targetPos = this.getActorPos(b.targetId);
        if (targetPos) {
          const dx = targetPos.x - b.x;
          const dz = targetPos.z - b.z;
          const dist = Math.hypot(dx, dz);
          const aimYaw = Math.atan2(-dx, -dz);
          b.yaw = this.lerpAngle(b.yaw, aimYaw, dt * 7);

          const idealDist = b.weapon === 'shotgun' ? 11 : b.weapon === 'sniper' ? 38 : 22;
          if (dist > idealDist + 5) {
            moveAngle = aimYaw;
          } else if (dist < idealDist - 5) {
            moveAngle = aimYaw + Math.PI;
          } else {
            moveAngle = aimYaw + (Math.PI / 2) * b.strafeDir;
            moveSpeed = 4.2;
          }

          b.crouching = dist > 26 && b.weapon === 'sniper';

          // Fire if clear line of sight and mag > 0
          if (b.fireCooldown <= 0 && b.reloadTimer <= 0) {
            if (b.mag <= 0) {
              b.reloadTimer = WEAPONS[b.weapon].reloadTime + 0.4;
            } else if (this.hasLineOfSight(b.x, b.y + 1.35, b.z, targetPos.x, targetPos.y + 1.25, targetPos.z)) {
              this.fireBotWeapon(b, targetPos);
            }
          }
        } else {
          b.state = 'patrol';
          b.targetId = null;
        }
      } else {
        b.crouching = false;
        const dx = b.goalX - b.x;
        const dz = b.goalZ - b.z;
        const dGoal = Math.hypot(dx, dz);
        if (dGoal < 1.8) {
          shouldMove = false;
          if (b.state === 'cover' && b.hp < 120 && b.medkits > 0) {
            b.crouching = true;
          }
        } else {
          const goalYaw = Math.atan2(-dx, -dz);
          b.yaw = this.lerpAngle(b.yaw, goalYaw, dt * 6);
          moveAngle = goalYaw;
          moveSpeed = b.state === 'flee_zone' ? 6.9 : 5.2;
        }
      }

      if (shouldMove) {
        const px = b.x;
        const pz = b.z;
        b.x -= Math.sin(moveAngle) * moveSpeed * dt;
        b.z -= Math.cos(moveAngle) * moveSpeed * dt;
        this.resolveCharacterCollisions(false, b);

        // Keep inside island
        const r = Math.hypot(b.x, b.z);
        if (r > ISLAND_RADIUS * 0.92) {
          const k = (ISLAND_RADIUS * 0.92) / r;
          b.x *= k;
          b.z *= k;
        }

        const moved = Math.hypot(b.x - px, b.z - pz);
        if (moved < 0.02 && b.state !== 'combat') {
          const a = Math.random() * Math.PI * 2;
          b.goalX = b.x + Math.cos(a) * 18;
          b.goalZ = b.z + Math.sin(a) * 18;
        }
        b.walkPhase += moved * 2.5;
      }

      b.y = Math.max(-0.1, this.surfaceHeightAt(b.x, b.z, b.y));
      b.rig.root.position.set(b.x, b.y, b.z);
      b.rig.root.rotation.y = b.yaw + Math.PI;
      b.rig.armorVest.visible = b.armor > 0;
      b.rig.helmetMesh.visible = b.helmet > 0;
      const botSpeedNorm = shouldMove ? Math.min(1, moveSpeed / 7.4) : 0;
      this.animateCharacterRig(
        b.rig,
        botSpeedNorm,
        true,
        b.crouching,
        b.state === 'combat',
        false,
        false,
        b.walkPhase,
        dt
      );
    }
  }

  private updateRemoteBotsAnim(dt: number): void {
    for (const b of this.bots) {
      if (!b.alive) continue;
      b.muzzleFlashTimer = Math.max(0, b.muzzleFlashTimer - dt);
      b.rig.muzzleFlashMesh.visible = b.muzzleFlashTimer > 0;
      b.rig.root.position.set(b.x, b.y, b.z);
      b.rig.root.rotation.y = b.yaw + Math.PI;
      b.rig.armorVest.visible = b.armor > 0;
      b.rig.helmetMesh.visible = b.helmet > 0;
      this.animateCharacterRig(b.rig, 0.55, true, b.crouching, false, false, false, b.walkPhase, dt);
    }
  }

  private decideBotAction(b: BotActor): void {
    // Priority 1: Stay inside Safe Zone
    const distZone = Math.hypot(b.x - this.zoneCenterX, b.z - this.zoneCenterZ);
    if (distZone > this.zoneRadius * 0.9) {
      b.state = 'flee_zone';
      const toCenterAngle = Math.atan2(this.zoneCenterZ - b.z, this.zoneCenterX - b.x);
      b.goalX = b.x + Math.cos(toCenterAngle) * 28;
      b.goalZ = b.z + Math.sin(toCenterAngle) * 28;
      return;
    }

    // Priority 2: Low HP -> seek nearby cover
    if (b.hp < 35 && b.medkits > 0) {
      let bestSpot = null;
      let bestD = 32;
      for (const s of this.coverSpots) {
        const d = Math.hypot(s.x - b.x, s.z - b.z);
        if (d < bestD) {
          bestD = d;
          bestSpot = s;
        }
      }
      if (bestSpot) {
        b.state = 'cover';
        b.goalX = bestSpot.x + (Math.random() - 0.5) * 2;
        b.goalZ = bestSpot.z + (Math.random() - 0.5) * 2;
        return;
      }
    }

    // Priority 3: Find nearest visible enemy (player, remote MP players, or another bot)
    let bestTarget: string | null = null;
    let bestTargetDist = 66;

    if (this.phase === 'playing' && this.hp > 0 && !this.isKnocked) {
      const dp = Math.hypot(this.playerX - b.x, this.playerZ - b.z);
      if (dp < bestTargetDist && this.hasLineOfSight(b.x, b.y + 1.35, b.z, this.playerX, this.playerY + 1.25, this.playerZ)) {
        bestTarget = 'player';
        bestTargetDist = dp;
      }
    }

    if (this.isMultiplayer && this.mpIsHost) {
      for (const rp of this.remotePlayers.values()) {
        if (!rp.alive || rp.knocked || rp.dropStage !== 'ground') continue;
        const dr = Math.hypot(rp.x - b.x, rp.z - b.z);
        if (dr < bestTargetDist && this.hasLineOfSight(b.x, b.y + 1.35, b.z, rp.x, rp.y + 1.25, rp.z)) {
          bestTarget = rp.id;
          bestTargetDist = dr;
        }
      }
    }

    for (const other of this.bots) {
      if (!other.alive || other.id === b.id) continue;
      const d = Math.hypot(other.x - b.x, other.z - b.z);
      if (d < bestTargetDist && this.hasLineOfSight(b.x, b.y + 1.35, b.z, other.x, other.y + 1.25, other.z)) {
        bestTarget = other.id;
        bestTargetDist = d;
      }
    }

    if (bestTarget) {
      b.state = 'combat';
      b.targetId = bestTarget;
      return;
    }

    // Priority 4: Loot nearby glowing crate if needing health/armor
    if (b.hp < 80 || b.armor < 30) {
      let nearLoot: LootItem | null = null;
      let nearD = 28;
      for (const item of this.lootItems) {
        if (item.collected) continue;
        const d = Math.hypot(item.x - b.x, item.z - b.z);
        if (d < nearD) {
          nearD = d;
          nearLoot = item;
        }
      }
      if (nearLoot) {
        b.state = 'loot';
        b.goalX = nearLoot.x;
        b.goalZ = nearLoot.z;
        return;
      }
    }

    // Priority 5: Patrol inside next safe zone
    if (b.state !== 'patrol' || Math.hypot(b.goalX - b.x, b.goalZ - b.z) < 3) {
      b.state = 'patrol';
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * Math.min(this.zoneRadius * 0.78, ISLAND_RADIUS * 0.75);
      b.goalX = this.zoneCenterX + Math.cos(a) * r;
      b.goalZ = this.zoneCenterZ + Math.sin(a) * r;
    }
  }

  private getActorPos(id: string): { x: number; y: number; z: number } | null {
    if (id === 'player') {
      if (this.phase !== 'playing' || this.hp <= 0) return null;
      return { x: this.playerX, y: this.playerY, z: this.playerZ };
    }
    const rp = this.remotePlayers.get(id);
    if (rp) {
      if (!rp.alive || rp.dropStage !== 'ground') return null;
      return { x: rp.x, y: rp.y, z: rp.z };
    }
    const bot = this.bots.find((x) => x.id === id);
    if (!bot || !bot.alive) return null;
    return { x: bot.x, y: bot.y, z: bot.z };
  }

  private hasLineOfSight(x1: number, y1: number, z1: number, x2: number, y2: number, z2: number): boolean {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dz = z2 - z1;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 0.5) return true;
    const ndx = dx / dist;
    const ndy = dy / dist;
    const ndz = dz / dist;

    for (const b of this.boxColliders) {
      if (!b.blocksBullets) continue;
      const t = intersectRayBox(x1, y1, z1, ndx, ndy, ndz, b, dist);
      if (t >= 0 && t < dist - 0.5) return false;
    }
    for (const g of this.glooWalls) {
      const t = intersectRayBox(x1, y1, z1, ndx, ndy, ndz, g.collider, dist);
      if (t >= 0 && t < dist - 0.5) return false;
    }
    return true;
  }

  private fireBotWeapon(bot: BotActor, targetPos: { x: number; y: number; z: number }): void {
    const cfg = WEAPONS[bot.weapon];
    bot.mag--;
    bot.fireCooldown = (1 / cfg.fireRate) * (bot.weapon === 'ar' ? 1.7 : 1.35);
    bot.muzzleFlashTimer = 0.055;

    const distToPlayer = Math.hypot(bot.x - this.playerX, bot.z - this.playerZ);
    this.sound.playGunshot(bot.weapon, distToPlayer);
    this.shotBlips.push({ x: bot.x, z: bot.z, life: 1.4 });

    bot.rig.muzzlePoint.getWorldPosition(_muzzle);
    _v1.set(targetPos.x - _muzzle.x, targetPos.y + 1.15 - _muzzle.y, targetPos.z - _muzzle.z).normalize();

    // Fair bot accuracy dispersion
    const jitter = bot.weapon === 'sniper' ? 0.045 : 0.085;
    _v1.x += (Math.random() - 0.5) * jitter;
    _v1.y += (Math.random() - 0.5) * jitter * 0.65;
    _v1.z += (Math.random() - 0.5) * jitter;
    _v1.normalize();

    const res = this.castShotRay(
      _muzzle.x, _muzzle.y, _muzzle.z,
      _v1.x, _v1.y, _v1.z,
      cfg.range,
      bot.id,
      true
    );

    this.spawnTracer(_muzzle, _v1, res.dist, cfg.bulletSpeed, false);

    if (res.hitPlayer) {
      const dmg = Math.max(8, Math.round(cfg.damage * (this.mode === 'ranked' ? 0.65 : 0.55)));
      if (this.isMultiplayer && this.mpIsHost && this.mpClient) {
        this.mpClient.send({
          type: 'bots:hit_player',
          targetId: this.mpMyId,
          dmg,
          botName: bot.name,
          weapon: cfg.shortName,
          headshot: res.headshot,
          bx: bot.x,
          bz: bot.z,
        });
      } else {
        this.applyDamageToPlayer(dmg, bot.name, cfg.shortName, false, bot.x, bot.z, res.headshot);
      }
      this.spawnImpactParticles(res.hitX, res.hitY, res.hitZ, 0xef4444, 4);
    } else if (res.hitRemote && this.isMultiplayer && this.mpIsHost && this.mpClient) {
      const dmg = Math.max(8, Math.round(cfg.damage * (this.mode === 'ranked' ? 0.65 : 0.55)));
      this.mpClient.send({
        type: 'bots:hit_player',
        targetId: res.hitRemote.id,
        dmg,
        botName: bot.name,
        weapon: cfg.shortName,
        headshot: res.headshot,
        bx: bot.x,
        bz: bot.z,
      });
      this.spawnImpactParticles(res.hitX, res.hitY, res.hitZ, 0xef4444, 4);
    } else if (res.hitBot) {
      const dmg = Math.round(cfg.damage * 0.72);
      this.applyDamageToBot(res.hitBot, dmg, bot.name, cfg.shortName, false, res.headshot);
      this.spawnImpactParticles(res.hitX, res.hitY, res.hitZ, 0xef4444, 4);
    } else if (res.hitGloo) {
      res.hitGloo.hp -= cfg.damage;
      if (this.isMultiplayer && this.mpClient) {
        this.mpClient.send({ type: 'gloo:damage', glooId: res.hitGloo.id, dmg: cfg.damage });
      }
      this.spawnImpactParticles(res.hitX, res.hitY, res.hitZ, 0x7dd3fc, 5);
    } else if (res.hitWorld) {
      this.spawnImpactParticles(res.hitX, res.hitY, res.hitZ, 0xfde68a, 3);
    }
  }

  private applyAimAssist(dt: number): void {
    let bestYawDiff = 0.14; // ~8 deg cone
    let bestPitchDiff = 0;
    let found = false;
    // Free Fire Drag-Headshot Assist: pulling aim upward while firing targets the head!
    const dragUp = this.input.firing && this.input.lookDeltaY < -1.0;

    const tryCandidate = (tx: number, ty: number, tz: number, crouch: boolean) => {
      const dx = tx - this.playerX;
      const dz = tz - this.playerZ;
      const horiz = Math.hypot(dx, dz);
      if (horiz < 1.2 || horiz > 85) return;

      const targetYaw = Math.atan2(-dx, -dz);
      let diffYaw = ((targetYaw - this.playerYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diffYaw < -Math.PI) diffYaw += Math.PI * 2;

      if (Math.abs(diffYaw) < Math.abs(bestYawDiff)) {
        const aimY = dragUp ? (crouch ? 1.15 : 1.56) : crouch ? 0.95 : 1.32;
        const dy = ty + aimY - (this.playerY + 1.55);
        const targetPitch = -Math.atan2(dy, horiz);
        const diffPitch = targetPitch - this.cameraPitch;
        if (Math.abs(diffPitch) < 0.16 && this.hasLineOfSight(this.playerX, this.playerY + 1.5, this.playerZ, tx, ty + 1.2, tz)) {
          bestYawDiff = diffYaw;
          bestPitchDiff = diffPitch;
          found = true;
        }
      }
    };

    for (const b of this.bots) {
      if (!b.alive) continue;
      tryCandidate(b.x, b.y, b.z, b.crouching);
    }

    if (this.isMultiplayer) {
      for (const rp of this.remotePlayers.values()) {
        if (!rp.alive || rp.dropStage !== 'ground') continue;
        if (this.mpTeamMode === 'squad' && rp.team === this.mpMyTeam) continue;
        tryCandidate(rp.x, rp.y, rp.z, rp.crouch || rp.knocked);
      }
    }

    if (found) {
      const strength = this.isScoped ? 5.2 : 3.4;
      this.playerYaw += bestYawDiff * Math.min(1, dt * strength);
      this.cameraPitch = THREE.MathUtils.clamp(
        this.cameraPitch + bestPitchDiff * Math.min(1, dt * strength),
        -0.55,
        0.85
      );
    }
  }

  private spawnTracer(origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number, speed: number, isPlayer: boolean): void {
    const slot = this.tracers.find((t) => !t.active);
    if (!slot) return;
    slot.active = true;
    slot.mesh.material = isPlayer ? this.tracerMatPlayer : this.tracerMatBot;
    slot.mesh.position.copy(origin);
    _v2.copy(origin).add(dir);
    slot.mesh.lookAt(_v2);
    slot.mesh.visible = true;
    slot.vel.copy(dir).multiplyScalar(speed);
    slot.life = Math.max(0.05, Math.min(0.42, maxDist / speed));
  }

  private spawnImpactParticles(x: number, y: number, z: number, colorHex: number, count: number): void {
    let mat = this.particleMats.get(colorHex);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({ color: colorHex });
      this.particleMats.set(colorHex, mat);
    }
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < count; i++) {
      const p = this.particles[i];
      if (p.active) continue;
      p.active = true;
      p.mesh.material = mat;
      p.mesh.position.set(x, y, z);
      p.mesh.scale.setScalar(1);
      p.mesh.visible = true;
      p.vel.set(
        (Math.random() - 0.5) * 6,
        1.5 + Math.random() * 4.5,
        (Math.random() - 0.5) * 6
      );
      p.life = 0.35;
      p.maxLife = 0.35;
      spawned++;
    }
  }

  private updateFX(dt: number): void {
    for (let i = 0; i < this.tracers.length; i++) {
      const t = this.tracers[i];
      if (!t.active) continue;
      t.mesh.position.addScaledVector(t.vel, dt);
      t.life -= dt;
      if (t.life <= 0) {
        t.active = false;
        t.mesh.visible = false;
      }
    }

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.vel.y -= 12 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.mesh.visible = false;
      } else {
        p.mesh.scale.setScalar(Math.max(0.01, p.life / p.maxLife));
      }
    }
  }

  private updateCamera(dt: number): void {
    const spectateTarget = this.spectatingId ? this.remotePlayers.get(this.spectatingId) : null;
    const followX = spectateTarget && spectateTarget.alive ? spectateTarget.x : this.playerX;
    const followY = spectateTarget && spectateTarget.alive ? spectateTarget.y : this.playerY;
    const followZ = spectateTarget && spectateTarget.alive ? spectateTarget.z : this.playerZ;
    const yawToUse = spectateTarget && spectateTarget.alive ? spectateTarget.yaw : this.playerYaw;

    const pitch = THREE.MathUtils.clamp(this.cameraPitch - this.recoilPitch, -0.55, 0.9);
    const sinYaw = Math.sin(yawToUse);
    const cosYaw = Math.cos(yawToUse);

    let dist = 4.6;
    let heightOffset = this.isCrouching || this.isKnocked ? 1.3 : 1.75;
    let shoulderOffset = 0.72;

    if (this.phase === 'parachuting' && !spectateTarget) {
      if (this.dropStage === 'plane') {
        const pp = this.getPlanePosition(this.planeProgress);
        const camX = pp.x - 16;
        const camY = pp.y + 8.5;
        const camZ = pp.z - 14;
        this.camera.position.set(camX, camY, camZ);
        this.camera.lookAt(pp.x + 12, pp.y - 10, pp.z + 6);
        this.camPosCurrent.copy(this.camera.position);
        this.camLookCurrent.set(pp.x + 12, pp.y - 10, pp.z + 6);
        if (Math.abs(this.currentFov - 74) > 0.1) {
          this.currentFov = THREE.MathUtils.damp(this.currentFov, 74, 10, dt);
          this.camera.fov = this.currentFov;
          this.camera.updateProjectionMatrix();
        }
        return;
      }
      dist = 9.0;
      heightOffset = 3.2;
      shoulderOffset = 0;
    } else if (this.isScoped && !spectateTarget) {
      const hasOptic =
        this.activeWeapon === 'sniper' || this.weaponSlots[this.activeWeapon].attachments.scope;
      dist = hasOptic ? 0.65 : 2.35;
      heightOffset = this.isCrouching ? 1.25 : 1.62;
      shoulderOffset = hasOptic ? 0.32 : 0.62;
    }

    // Desired camera position behind right shoulder
    const forwardX = -sinYaw * Math.cos(pitch);
    const forwardY = -Math.sin(pitch);
    const forwardZ = -cosYaw * Math.cos(pitch);

    const rightX = cosYaw;
    const rightZ = -sinYaw;

    const pivotX = followX + rightX * shoulderOffset;
    const pivotY = followY + heightOffset;
    const pivotZ = followZ + rightZ * shoulderOffset;

    let desiredX = pivotX - forwardX * dist;
    let desiredY = pivotY - forwardY * dist;
    let desiredZ = pivotZ - forwardZ * dist;

    // Prevent camera from dipping below terrain
    const terrainUnderCam = groundHeightAt(desiredX, desiredZ) + 0.45;
    if (desiredY < terrainUnderCam) desiredY = terrainUnderCam;

    // Prevent camera clipping through walls
    if (this.phase === 'playing') {
      const camBackLen = Math.hypot(desiredX - pivotX, desiredY - pivotY, desiredZ - pivotZ);
      if (camBackLen > 0.2) {
        const bx = (desiredX - pivotX) / camBackLen;
        const by = (desiredY - pivotY) / camBackLen;
        const bz = (desiredZ - pivotZ) / camBackLen;
        const hit = this.castShotRay(pivotX, pivotY, pivotZ, bx, by, bz, camBackLen, 'player', false);
        if (hit.hitWorld || hit.hitGloo) {
          const safeD = Math.max(0.5, hit.dist - 0.35);
          desiredX = pivotX + bx * safeD;
          desiredY = pivotY + by * safeD;
          desiredZ = pivotZ + bz * safeD;
        }
      }
    }

    const shakeX = (Math.random() - 0.5) * this.cameraShake;
    const shakeY = (Math.random() - 0.5) * this.cameraShake;

    const dampK = this.isScoped ? 24 : 18;
    this.camPosCurrent.x = THREE.MathUtils.damp(this.camPosCurrent.x, desiredX + shakeX, dampK, dt);
    this.camPosCurrent.y = THREE.MathUtils.damp(this.camPosCurrent.y, desiredY + shakeY, dampK, dt);
    this.camPosCurrent.z = THREE.MathUtils.damp(this.camPosCurrent.z, desiredZ, dampK, dt);

    const lookX = pivotX + forwardX * 18;
    const lookY = pivotY + forwardY * 18;
    const lookZ = pivotZ + forwardZ * 18;

    this.camLookCurrent.x = THREE.MathUtils.damp(this.camLookCurrent.x, lookX, 24, dt);
    this.camLookCurrent.y = THREE.MathUtils.damp(this.camLookCurrent.y, lookY, 24, dt);
    this.camLookCurrent.z = THREE.MathUtils.damp(this.camLookCurrent.z, lookZ, 24, dt);

    this.camera.position.copy(this.camPosCurrent);
    this.camera.lookAt(this.camLookCurrent);

    // Smooth FOV zoom
    const slotAtts = this.weaponSlots[this.activeWeapon].attachments;
    const scopedFov =
      this.activeWeapon === 'sniper'
        ? slotAtts.scope
          ? 20
          : 28
        : slotAtts.scope
          ? 34
          : 46;
    const targetFov = this.isScoped ? scopedFov : this.phase === 'parachuting' ? 70 : 62;
    if (Math.abs(this.currentFov - targetFov) > 0.1) {
      this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 14, dt);
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }
  }

  private checkMatchEnd(): void {
    if (this.phase !== 'playing' && this.phase !== 'parachuting') return;
    const aliveBots = this.bots.filter((b) => b.alive).length;
    if (aliveBots === 0 && this.hp > 0) {
      this.phase = 'victory';
      this.placement = 1;
      this.sound.stopAirLoop();
      this.sound.playVictory();
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock();
      }
      this.lastRpDelta = (this.mode === 'ranked' ? 55 : 35) + this.kills * 5;
      this.onMatchComplete?.(true, this.kills, this.damageDealt, this.lastRpDelta);
      this.emitHud();
    }
  }

  private pushKillFeed(killer: string, victim: string, weapon: string, isPlayerKiller: boolean, isPlayerVictim: boolean): void {
    this.killFeed.unshift({
      id: this.killFeedSeq++,
      killer,
      victim,
      weapon,
      isPlayerKiller,
      isPlayerVictim,
      timestamp: Date.now(),
    });
    if (this.killFeed.length > 4) this.killFeed.pop();
  }

  private triggerCallout(text: string, color: 'gold' | 'red' | 'cyan'): void {
    this.calloutText = text;
    this.calloutColor = color;
    this.calloutTimer = 2.1;
  }

  private showToast(msg: string): void {
    this.pickupToast = msg;
    this.pickupToastTimer = 2.0;
  }

  private lerpAngle(a: number, b: number, t: number): number {
    let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * Math.min(1, t);
  }

  private getCurrentPoi(): string {
    let bestName = 'BERMUDA ISLAND';
    let bestD = 26;
    for (const pad of HOUSE_PADS) {
      const d = Math.hypot(this.playerX - pad.x, this.playerZ - pad.z);
      if (d < bestD) {
        bestD = d;
        bestName = pad.name;
      }
    }
    return bestName;
  }

  private emitHud(): void {
    const aliveBots = this.bots.filter((b) => b.alive).length;
    let aliveRemote = 0;
    for (const rp of this.remotePlayers.values()) {
      if (rp.alive) aliveRemote++;
    }
    const playerAlive = this.hp > 0 && this.phase !== 'gameover' ? 1 : 0;
    const wCfg = WEAPONS[this.activeWeapon];
    const heroCfg = HEROES[this.heroId];
    const effectiveReload = this.getEffectiveReloadTime(this.activeWeapon);
    const now = Date.now();
    const recentFeed = this.killFeed.filter((k) => now - k.timestamp < 5500);

    const projectedDamages: DamageNumberHud[] = [];
    for (const dp of this.damagePopups) {
      _projVec.set(dp.wx, dp.wy, dp.wz).project(this.camera);
      if (_projVec.z > 1) continue;
      const xPct = (_projVec.x * 0.5 + 0.5) * 100;
      const yPct = (-_projVec.y * 0.5 + 0.5) * 100;
      if (xPct < 0 || xPct > 100 || yPct < 0 || yPct > 100) continue;
      projectedDamages.push({
        id: dp.id,
        value: dp.value,
        headshot: dp.headshot,
        armorHit: dp.armorHit,
        xPct,
        yPct,
        opacity: Math.max(0, Math.min(1, dp.life / (dp.maxLife * 0.55))),
      });
    }

    const remoteTags: RemoteTagHud[] = [];
    const minimapFriends: MinimapEntity[] = [];
    if (this.isMultiplayer && (this.phase === 'playing' || this.phase === 'parachuting')) {
      for (const rp of this.remotePlayers.values()) {
        if (!rp.alive || rp.dropStage !== 'ground') continue;
        const isTeammate = this.mpTeamMode === 'squad' && rp.team === this.mpMyTeam;
        if (isTeammate) {
          minimapFriends.push({
            x: rp.x,
            z: rp.z,
            type: 'friend',
            label: rp.knocked ? 'knocked' : rp.name,
          });
        }
        const dist = Math.hypot(rp.x - this.playerX, rp.z - this.playerZ);
        if (!isTeammate && dist > 65) continue;
        _projVec.set(rp.x, rp.y + 2.05, rp.z).project(this.camera);
        if (_projVec.z > 1) continue;
        const xPct = (_projVec.x * 0.5 + 0.5) * 100;
        const yPct = (-_projVec.y * 0.5 + 0.5) * 100;
        if (xPct < 2 || xPct > 98 || yPct < 2 || yPct > 95) continue;
        remoteTags.push({
          id: rp.id,
          name: rp.name,
          hp: Math.round(rp.hp),
          maxHp: rp.maxHp,
          isTeammate,
          knocked: rp.knocked,
          xPct,
          yPct,
          dist: Math.round(dist),
        });
      }
    }

    const rawDeg = ((-this.playerYaw * 180) / Math.PI) % 360;
    const compassDeg = Math.round((rawDeg + 360) % 360);
    const nearVending = this.vendingSpots.some((v) => Math.hypot(this.playerX - v.x, this.playerZ - v.z) < 4.5);
    const inRedZone =
      this.redZoneActive && Math.hypot(this.playerX - this.redZoneX, this.playerZ - this.redZoneZ) <= this.redZoneRadius;
    const specActor = this.spectatingId ? this.remotePlayers.get(this.spectatingId) : null;

    this.onHudUpdate({
      phase: this.phase,
      mode: this.mode,
      heroId: this.heroId,
      hp: Math.ceil(this.hp),
      maxHp: this.maxHp,
      ep: Math.floor(this.ep),
      maxEp: this.maxEp,
      armor: Math.ceil(this.armor),
      maxArmor: this.maxArmor,
      helmet: Math.ceil(this.helmet),
      maxHelmet: this.maxHelmet,
      ffCoins: this.ffCoins,
      aliveCount: aliveBots + playerAlive + aliveRemote,
      totalCount: this.isMultiplayer ? 1 + this.remotePlayers.size + this.mpBotCount : BOT_COUNT + 1,
      kills: this.kills,
      damageDealt: this.damageDealt,
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      headshots: this.headshots,
      survivalTime: this.survivalTime,
      lastRpDelta: this.lastRpDelta,
      activeWeapon: this.activeWeapon,
      weapons: {
        ar: { ...this.weaponSlots.ar, attachments: { ...this.weaponSlots.ar.attachments } },
        smg: { ...this.weaponSlots.smg, attachments: { ...this.weaponSlots.smg.attachments } },
        shotgun: { ...this.weaponSlots.shotgun, attachments: { ...this.weaponSlots.shotgun.attachments } },
        sniper: { ...this.weaponSlots.sniper, attachments: { ...this.weaponSlots.sniper.attachments } },
      },
      attachmentBag: { ...this.attachmentBag },
      canScope: this.canPlayerScope(),
      medkits: this.medkits,
      inhalers: this.inhalers,
      glooWalls: this.glooWallsCount,
      grenades: this.grenades,
      nearVending,
      skillCooldown: Math.ceil(this.skillCooldown),
      skillMaxCooldown: heroCfg.cooldown,
      skillActiveTimer: this.skillActiveTimer,
      isReloading: this.isReloading,
      reloadProgress: this.isReloading ? 1 - Math.max(0, this.reloadTimer) / effectiveReload : 0,
      isHealing: this.isHealing,
      healProgress: this.isHealing ? 1 - Math.max(0, this.healTimer) / 1.6 : 0,
      isCrouching: this.isCrouching,
      isScoped: this.isScoped,
      isParachuting: this.phase === 'parachuting',
      dropStage: this.dropStage,
      planeProgress: this.planeProgress,
      altitude: Math.max(0, Math.round(this.playerY - groundHeightAt(this.playerX, this.playerZ))),
      zonePhase: this.zonePhase + 1,
      zoneShrinking: this.zoneShrinking,
      zoneTimer: Math.max(0, Math.ceil(this.zoneTimer)),
      outsideZone: Math.hypot(this.playerX - this.zoneCenterX, this.playerZ - this.zoneCenterZ) > this.zoneRadius,
      zoneCenterX: this.zoneCenterX,
      zoneCenterZ: this.zoneCenterZ,
      zoneRadius: this.zoneRadius,
      nextZoneCenterX: this.nextZoneCenterX,
      nextZoneCenterZ: this.nextZoneCenterZ,
      nextZoneRadius: this.nextZoneRadius,
      redZoneActive: this.redZoneActive,
      redZoneX: this.redZoneX,
      redZoneZ: this.redZoneZ,
      redZoneRadius: this.redZoneRadius,
      inRedZone,
      playerX: this.playerX,
      playerZ: this.playerZ,
      playerYaw: this.playerYaw,
      compassDeg,
      currentPoi: this.getCurrentPoi(),
      hitMarkerTimer: this.hitMarkerTimer,
      hitMarkerKill: this.hitMarkerKill,
      hitMarkerHeadshot: this.hitMarkerHeadshot,
      damageFlashTimer: this.damageFlashTimer,
      hitDirAngle: this.hitDirAngle,
      hitDirTimer: this.hitDirTimer,
      calloutText: this.calloutText,
      calloutColor: this.calloutColor,
      calloutTimer: this.calloutTimer,
      pickupToast: this.pickupToast,
      pickupToastTimer: this.pickupToastTimer,
      killFeed: recentFeed,
      minimapHouses: this.minimapHouses,
      minimapShots: this.shotBlips.map((s) => ({ x: s.x, z: s.z, type: 'shot' })),
      minimapAirdrops: this.airdrops
        .filter((ad) => !ad.looted)
        .map((ad) => ({ x: ad.x, z: ad.z, type: 'airdrop' })),
      minimapVending: this.vendingSpots.map((v) => ({ x: v.x, z: v.z, type: 'vending', label: v.name })),
      minimapFriends,
      damageNumbers: projectedDamages,
      remoteTags,
      eliminatedBy: this.eliminatedBy,
      placement: this.placement,
      crosshairSpread: wCfg.spread * (this.isCrouching ? 0.65 : this.isScoped ? 0.45 : 1) + this.recoilPitch * 0.8,
      isMultiplayer: this.isMultiplayer,
      roomCode: this.mpRoomCode,
      teamMode: this.mpTeamMode,
      myTeam: this.mpMyTeam,
      isKnocked: this.isKnocked,
      knockBleedTimer: Math.ceil(this.knockBleedTimer),
      reviveTargetName: this.reviveTargetName,
      reviveProgress: this.reviveProgress,
      spectatingName: specActor ? specActor.name : null,
    });
  }

  public dispose(): void {
    this.disposed = true;
    this.sound.stopAirLoop();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.cleanupListeners();

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => mat.dispose());
        } else if (m.material) {
          m.material.dispose();
        }
      }
    });
    this.waterTex?.dispose();
    this.waterBumpTex?.dispose();
    this.zoneTex?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
