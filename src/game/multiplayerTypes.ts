export type RoomStatus = 'waiting' | 'playing' | 'ended';
export type TeamMode = 'solo' | 'squad';
export type MpGameMode = 'classic' | 'ranked' | 'rush';
export type MpHeroId = 'alok' | 'chrono' | 'skyler' | 'kelly';
export type MpWeaponId = 'ar' | 'smg' | 'shotgun' | 'sniper';
export type MpDropStage = 'plane' | 'freefall' | 'chute' | 'ground';

export interface RoomMemberInfo {
  id: string;
  name: string;
  heroId: MpHeroId;
  team: number; // 0 = FFA, 1 = Squad Alpha, 2 = Squad Bravo
  ready: boolean;
  isHost: boolean;
  alive: boolean;
  knocked: boolean;
  hp: number;
  maxHp: number;
  armor: number;
  helmet: number;
  kills: number;
  damage: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  weapon: MpWeaponId;
  crouch: boolean;
  aim: boolean;
  dropStage: MpDropStage;
  sprint: boolean;
  skillActive: boolean;
}

export interface RoomStatePayload {
  code: string;
  status: RoomStatus;
  mode: MpGameMode;
  teamMode: TeamMode;
  fillBots: boolean;
  isPublic: boolean;
  hostId: string;
  myId: string;
  members: RoomMemberInfo[];
}

export interface PublicRoomSummary {
  code: string;
  hostName: string;
  mode: MpGameMode;
  teamMode: TeamMode;
  playerCount: number;
  maxPlayers: number;
  status: RoomStatus;
}

export interface RoomChatMsg {
  id: string;
  senderId: string;
  senderName: string;
  team: number;
  text: string;
  ts: number;
}

export interface SyncedBotState {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  armor: number;
  helmet: number;
  alive: boolean;
  weapon: MpWeaponId;
  crouching: boolean;
  firing: boolean;
  outfitIdx: number;
}

export type ClientToServerMsg =
  | {
      type: 'room:create';
      name: string;
      heroId: MpHeroId;
      mode: MpGameMode;
      teamMode: TeamMode;
      fillBots: boolean;
      isPublic: boolean;
    }
  | {
      type: 'room:join';
      code: string;
      name: string;
      heroId: MpHeroId;
    }
  | {
      type: 'room:quickjoin';
      name: string;
      heroId: MpHeroId;
      mode: MpGameMode;
    }
  | {
      type: 'room:leave';
    }
  | {
      type: 'room:update_member';
      name?: string;
      heroId?: MpHeroId;
      team?: number;
      ready?: boolean;
    }
  | {
      type: 'room:update_config';
      mode?: MpGameMode;
      teamMode?: TeamMode;
      fillBots?: boolean;
      isPublic?: boolean;
    }
  | {
      type: 'room:chat';
      text: string;
    }
  | {
      type: 'room:start';
    }
  | {
      type: 'player:state';
      x: number;
      y: number;
      z: number;
      yaw: number;
      pitch: number;
      weapon: MpWeaponId;
      crouch: boolean;
      aim: boolean;
      dropStage: MpDropStage;
      sprint: boolean;
      skillActive: boolean;
    }
  | {
      type: 'player:fire';
      ox: number;
      oy: number;
      oz: number;
      dx: number;
      dy: number;
      dz: number;
      weapon: MpWeaponId;
      suppressed: boolean;
    }
  | {
      type: 'combat:hit';
      targetId: string;
      dmg: number;
      headshot: boolean;
      weapon: string;
      shooterX: number;
      shooterZ: number;
    }
  | {
      type: 'player:heal';
      hpGain: number;
      armorSet?: number;
      helmetSet?: number;
    }
  | {
      type: 'player:zone_dmg';
      dmg: number;
      source: 'Safe Zone' | 'Danger Zone';
    }
  | {
      type: 'player:revive';
      targetId: string;
    }
  | {
      type: 'gloo:deploy';
      x: number;
      z: number;
      yaw: number;
    }
  | {
      type: 'gloo:damage';
      glooId: string;
      dmg: number;
    }
  | {
      type: 'grenade:throw';
      sx: number;
      sy: number;
      sz: number;
      vx: number;
      vy: number;
      vz: number;
    }
  | {
      type: 'skill:use';
      heroId: MpHeroId;
    }
  | {
      type: 'loot:collect';
      lootId: number;
    }
  | {
      type: 'bots:sync';
      bots: SyncedBotState[];
      aliveBotsCount: number;
    }
  | {
      type: 'bots:hit_player';
      targetId: string;
      dmg: number;
      botName: string;
      weapon: string;
      headshot: boolean;
      bx: number;
      bz: number;
    }
  | {
      type: 'bots:kill_feed';
      killer: string;
      victim: string;
      weapon: string;
    }
  | {
      type: 'bot:damage';
      botId: string;
      dmg: number;
      headshot: boolean;
      weapon: string;
    }
  | {
      type: 'ping';
      t: number;
    };

export type ServerToClientMsg =
  | { type: 'room:state'; room: RoomStatePayload }
  | { type: 'room:error'; message: string }
  | { type: 'room:left' }
  | { type: 'room:chat_msg'; msg: RoomChatMsg }
  | {
      type: 'match:start';
      seed: number;
      mode: MpGameMode;
      teamMode: TeamMode;
      fillBots: boolean;
      members: RoomMemberInfo[];
    }
  | {
      type: 'player:delta';
      id: string;
      x: number;
      y: number;
      z: number;
      yaw: number;
      pitch: number;
      weapon: MpWeaponId;
      crouch: boolean;
      aim: boolean;
      dropStage: MpDropStage;
      sprint: boolean;
      skillActive: boolean;
    }
  | {
      type: 'fx:shot';
      shooterId: string;
      ox: number;
      oy: number;
      oz: number;
      dx: number;
      dy: number;
      dz: number;
      weapon: MpWeaponId;
      suppressed: boolean;
    }
  | {
      type: 'combat:damaged';
      targetId: string;
      shooterId: string;
      shooterName: string;
      hp: number;
      armor: number;
      helmet: number;
      dmg: number;
      headshot: boolean;
      armorHit: boolean;
      weapon: string;
      shooterX?: number;
      shooterZ?: number;
    }
  | {
      type: 'combat:knocked';
      targetId: string;
      targetName: string;
      attackerId: string;
      attackerName: string;
      weapon: string;
    }
  | {
      type: 'combat:revived';
      targetId: string;
      targetName: string;
      reviverId: string;
      reviverName: string;
      hp: number;
    }
  | {
      type: 'combat:elim';
      victimId: string;
      victimName: string;
      killerId: string;
      killerName: string;
      weapon: string;
      headshot: boolean;
      x: number;
      z: number;
      killsByKiller: number;
    }
  | {
      type: 'gloo:spawned';
      glooId: string;
      x: number;
      z: number;
      yaw: number;
    }
  | {
      type: 'gloo:destroyed';
      glooId: string;
    }
  | {
      type: 'grenade:spawned';
      throwerId: string;
      sx: number;
      sy: number;
      sz: number;
      vx: number;
      vy: number;
      vz: number;
    }
  | {
      type: 'skill:used';
      playerId: string;
      heroId: MpHeroId;
    }
  | {
      type: 'loot:collected';
      lootId: number;
      collectorId: string;
    }
  | {
      type: 'bots:snapshot';
      bots: SyncedBotState[];
      aliveBotsCount: number;
    }
  | {
      type: 'bots:kill_feed';
      killer: string;
      victim: string;
      weapon: string;
    }
  | {
      type: 'bot:damage';
      botId: string;
      dmg: number;
      headshot: boolean;
      weapon: string;
      shooterId: string;
      shooterName: string;
    }
  | {
      type: 'match:ended';
      winnerTeam: number;
      winnerIds: string[];
      winnerNames: string[];
      standings: Array<{
        id: string;
        name: string;
        team: number;
        kills: number;
        damage: number;
        alive: boolean;
      }>;
    }
  | { type: 'pong'; t: number };
