import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import type {
  ClientToServerMsg,
  MpGameMode,
  MpHeroId,
  PublicRoomSummary,
  RoomMemberInfo,
  RoomStatePayload,
  RoomStatus,
  ServerToClientMsg,
  TeamMode,
} from './src/game/multiplayerTypes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

interface ServerMember extends RoomMemberInfo {
  ws: WebSocket;
  chronoUntil: number;
  knockedAt: number;
}

interface ServerGloo {
  id: string;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  expiresAt: number;
}

interface ServerRoom {
  code: string;
  status: RoomStatus;
  mode: MpGameMode;
  teamMode: TeamMode;
  fillBots: boolean;
  isPublic: boolean;
  hostId: string;
  members: Map<string, ServerMember>;
  seed: number;
  collectedLoot: Set<number>;
  glooWalls: Map<string, ServerGloo>;
  aliveBotsCount: number;
  createdAt: number;
}

const rooms = new Map<string, ServerRoom>();
const clientRoom = new Map<WebSocket, { roomCode: string; playerId: string }>();

function safeStr(val: unknown, fallback: string, maxLen = 16): string {
  if (typeof val !== 'string') return fallback;
  const cleaned = val.replace(/[\u0000-\u001F\u007F<>]/g, '').trim().slice(0, maxLen);
  return cleaned || fallback;
}

function safeNum(val: unknown, fallback = 0, min = -10000, max = 10000): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

function validHero(val: unknown): MpHeroId {
  if (val === 'alok' || val === 'chrono' || val === 'skyler' || val === 'kelly') return val;
  return 'alok';
}

function validMode(val: unknown): MpGameMode {
  if (val === 'classic' || val === 'ranked' || val === 'rush') return val;
  return 'classic';
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 30; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

function sendTo(ws: WebSocket, msg: ServerToClientMsg): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcastRoom(room: ServerRoom, msg: ServerToClientMsg, excludeId?: string): void {
  const raw = JSON.stringify(msg);
  for (const m of room.members.values()) {
    if (excludeId && m.id === excludeId) continue;
    if (m.ws.readyState === WebSocket.OPEN) {
      m.ws.send(raw);
    }
  }
}

function serializeMember(m: ServerMember): RoomMemberInfo {
  return {
    id: m.id,
    name: m.name,
    heroId: m.heroId,
    team: m.team,
    ready: m.ready,
    isHost: m.isHost,
    alive: m.alive,
    knocked: m.knocked,
    hp: m.hp,
    maxHp: m.maxHp,
    armor: m.armor,
    helmet: m.helmet,
    kills: m.kills,
    damage: m.damage,
    x: m.x,
    y: m.y,
    z: m.z,
    yaw: m.yaw,
    pitch: m.pitch,
    weapon: m.weapon,
    crouch: m.crouch,
    aim: m.aim,
    dropStage: m.dropStage,
    sprint: m.sprint,
    skillActive: m.skillActive,
  };
}

function emitRoomState(room: ServerRoom): void {
  const members = Array.from(room.members.values()).map(serializeMember);
  for (const m of room.members.values()) {
    const payload: RoomStatePayload = {
      code: room.code,
      status: room.status,
      mode: room.mode,
      teamMode: room.teamMode,
      fillBots: room.fillBots,
      isPublic: room.isPublic,
      hostId: room.hostId,
      myId: m.id,
      members,
    };
    sendTo(m.ws, { type: 'room:state', room: payload });
  }
}

function checkMatchWinner(room: ServerRoom): void {
  if (room.status !== 'playing') return;
  const members = Array.from(room.members.values());
  const aliveHumans = members.filter((m) => m.alive);

  // If bots remain alive and at least 1 human is alive, keep match going
  if (room.fillBots && room.aliveBotsCount > 0 && aliveHumans.length > 0) {
    return;
  }

  let finished = false;
  let winnerTeam = 0;
  let winnerIds: string[] = [];

  if (room.teamMode === 'squad') {
    const aliveTeams = new Set(aliveHumans.map((m) => m.team));
    if (aliveTeams.size <= 1) {
      finished = true;
      winnerTeam = aliveTeams.size === 1 ? Array.from(aliveTeams)[0] : 0;
      winnerIds = members
        .filter((m) => (winnerTeam > 0 ? m.team === winnerTeam : m.alive))
        .map((m) => m.id);
    }
  } else {
    if (aliveHumans.length <= 1) {
      finished = true;
      winnerIds = aliveHumans.map((m) => m.id);
    }
  }

  if (!finished) return;

  room.status = 'ended';
  const winnerNames = members.filter((m) => winnerIds.includes(m.id)).map((m) => m.name);
  const standings = members
    .map((m) => ({
      id: m.id,
      name: m.name,
      team: m.team,
      kills: m.kills,
      damage: m.damage,
      alive: m.alive,
    }))
    .sort((a, b) => Number(b.alive) - Number(a.alive) || b.kills - a.kills || b.damage - a.damage);

  broadcastRoom(room, {
    type: 'match:ended',
    winnerTeam,
    winnerIds,
    winnerNames,
    standings,
  });

  // Reset room back to waiting after short pause so friends can replay immediately
  setTimeout(() => {
    if (!rooms.has(room.code)) return;
    room.status = 'waiting';
    for (const m of room.members.values()) {
      m.alive = true;
      m.knocked = false;
      m.hp = 200;
      m.armor = 40;
      m.helmet = 40;
      m.ready = m.isHost;
    }
    emitRoomState(room);
  }, 1200);
}

function removeFromRoom(ws: WebSocket): void {
  const link = clientRoom.get(ws);
  if (!link) return;
  clientRoom.delete(ws);

  const room = rooms.get(link.roomCode);
  if (!room) return;
  const leaving = room.members.get(link.playerId);
  room.members.delete(link.playerId);

  if (room.members.size === 0) {
    rooms.delete(room.code);
    return;
  }

  if (room.hostId === link.playerId) {
    const nextHost = room.members.values().next().value as ServerMember | undefined;
    if (nextHost) {
      room.hostId = nextHost.id;
      nextHost.isHost = true;
      nextHost.ready = true;
    }
  }

  if (leaving && room.status === 'playing' && leaving.alive) {
    leaving.alive = false;
    checkMatchWinner(room);
  }

  emitRoomState(room);
}

function createMember(ws: WebSocket, id: string, name: string, heroId: MpHeroId, isHost: boolean, team: number): ServerMember {
  return {
    ws,
    id,
    name,
    heroId,
    team,
    ready: isHost,
    isHost,
    alive: true,
    knocked: false,
    hp: 200,
    maxHp: 200,
    armor: 40,
    helmet: 40,
    kills: 0,
    damage: 0,
    x: 0,
    y: 108,
    z: 0,
    yaw: 0,
    pitch: 0,
    weapon: 'ar',
    crouch: false,
    aim: false,
    dropStage: 'plane',
    sprint: false,
    skillActive: false,
    chronoUntil: 0,
    knockedAt: 0,
  };
}

// Bleed-out & Gloo expiration timer loop (1 Hz)
setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    for (const [gid, g] of room.glooWalls) {
      if (now >= g.expiresAt) {
        room.glooWalls.delete(gid);
        broadcastRoom(room, { type: 'gloo:destroyed', glooId: gid });
      }
    }
    if (room.status === 'playing') {
      for (const m of room.members.values()) {
        if (m.alive && m.knocked && now - m.knockedAt > 25000) {
          m.alive = false;
          m.knocked = false;
          m.hp = 0;
          broadcastRoom(room, {
            type: 'combat:elim',
            victimId: m.id,
            victimName: m.name,
            killerId: 'bleedout',
            killerName: 'Bleed Out',
            weapon: 'KNOCK',
            headshot: false,
            x: m.x,
            z: m.z,
            killsByKiller: 0,
          });
          checkMatchWinner(room);
        }
      }
    }
  }
}, 1000);

async function bootstrap() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    let totalPlayers = 0;
    for (const r of rooms.values()) totalPlayers += r.members.size;
    res.json({ ok: true, rooms: rooms.size, players: totalPlayers });
  });

  app.get('/api/rooms', (_req, res) => {
    const list: PublicRoomSummary[] = [];
    for (const r of rooms.values()) {
      if (!r.isPublic || r.status !== 'waiting' || r.members.size >= 16) continue;
      const host = r.members.get(r.hostId);
      list.push({
        code: r.code,
        hostName: host?.name ?? 'Host',
        mode: r.mode,
        teamMode: r.teamMode,
        playerCount: r.members.size,
        maxPlayers: 16,
        status: r.status,
      });
    }
    res.json({ rooms: list });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws: WebSocket) => {
    const playerId = crypto.randomBytes(6).toString('hex');

    ws.on('message', (rawBuf) => {
      let msg: ClientToServerMsg;
      try {
        msg = JSON.parse(rawBuf.toString('utf8')) as ClientToServerMsg;
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;

      if (msg.type === 'ping') {
        sendTo(ws, { type: 'pong', t: safeNum(msg.t, Date.now(), 0, 9e15) });
        return;
      }

      if (msg.type === 'room:create') {
        removeFromRoom(ws);
        const code = generateRoomCode();
        const teamMode: TeamMode = msg.teamMode === 'squad' ? 'squad' : 'solo';
        const room: ServerRoom = {
          code,
          status: 'waiting',
          mode: validMode(msg.mode),
          teamMode,
          fillBots: Boolean(msg.fillBots),
          isPublic: Boolean(msg.isPublic),
          hostId: playerId,
          members: new Map(),
          seed: Math.floor(Math.random() * 1_000_000),
          collectedLoot: new Set(),
          glooWalls: new Map(),
          aliveBotsCount: 0,
          createdAt: Date.now(),
        };
        const member = createMember(
          ws,
          playerId,
          safeStr(msg.name, 'Survivor', 16),
          validHero(msg.heroId),
          true,
          teamMode === 'squad' ? 1 : 0
        );
        room.members.set(playerId, member);
        rooms.set(code, room);
        clientRoom.set(ws, { roomCode: code, playerId });
        emitRoomState(room);
        return;
      }

      if (msg.type === 'room:join' || msg.type === 'room:quickjoin') {
        removeFromRoom(ws);
        let room: ServerRoom | undefined;

        if (msg.type === 'room:quickjoin') {
          for (const r of rooms.values()) {
            if (r.isPublic && r.status === 'waiting' && r.members.size < 16) {
              room = r;
              break;
            }
          }
          if (!room) {
            const code = generateRoomCode();
            room = {
              code,
              status: 'waiting',
              mode: validMode(msg.mode),
              teamMode: 'solo',
              fillBots: true,
              isPublic: true,
              hostId: playerId,
              members: new Map(),
              seed: Math.floor(Math.random() * 1_000_000),
              collectedLoot: new Set(),
              glooWalls: new Map(),
              aliveBotsCount: 0,
              createdAt: Date.now(),
            };
            rooms.set(code, room);
          }
        } else {
          const code = safeStr(msg.code, '', 10).toUpperCase();
          room = rooms.get(code);
          if (!room) {
            sendTo(ws, { type: 'room:error', message: `Room "${code}" not found.` });
            return;
          }
          if (room.members.size >= 16) {
            sendTo(ws, { type: 'room:error', message: 'Room is full (16/16).' });
            return;
          }
          if (room.status === 'playing') {
            sendTo(ws, { type: 'room:error', message: 'Match already in progress. Wait for next round!' });
            return;
          }
        }

        const isFirst = room.members.size === 0;
        let team = 0;
        if (room.teamMode === 'squad') {
          let t1 = 0;
          let t2 = 0;
          for (const m of room.members.values()) {
            if (m.team === 1) t1++;
            else if (m.team === 2) t2++;
          }
          team = t1 <= t2 ? 1 : 2;
        }
        const member = createMember(
          ws,
          playerId,
          safeStr(msg.name, 'Survivor', 16),
          validHero(msg.heroId),
          isFirst,
          team
        );
        room.members.set(playerId, member);
        clientRoom.set(ws, { roomCode: room.code, playerId });
        emitRoomState(room);
        return;
      }

      if (msg.type === 'room:leave') {
        removeFromRoom(ws);
        sendTo(ws, { type: 'room:left' });
        return;
      }

      const link = clientRoom.get(ws);
      if (!link) return;
      const room = rooms.get(link.roomCode);
      if (!room) return;
      const me = room.members.get(link.playerId);
      if (!me) return;

      switch (msg.type) {
        case 'room:update_member': {
          if (typeof msg.name === 'string') me.name = safeStr(msg.name, me.name, 16);
          if (msg.heroId) me.heroId = validHero(msg.heroId);
          if (typeof msg.ready === 'boolean') me.ready = msg.ready;
          if (typeof msg.team === 'number' && room.teamMode === 'squad') {
            me.team = msg.team === 2 ? 2 : 1;
          }
          emitRoomState(room);
          break;
        }

        case 'room:update_config': {
          if (!me.isHost || room.status === 'playing') break;
          if (msg.mode) room.mode = validMode(msg.mode);
          if (msg.teamMode === 'solo' || msg.teamMode === 'squad') {
            room.teamMode = msg.teamMode;
            let idx = 0;
            for (const m of room.members.values()) {
              m.team = room.teamMode === 'solo' ? 0 : idx % 2 === 0 ? 1 : 2;
              idx++;
            }
          }
          if (typeof msg.fillBots === 'boolean') room.fillBots = msg.fillBots;
          if (typeof msg.isPublic === 'boolean') room.isPublic = msg.isPublic;
          emitRoomState(room);
          break;
        }

        case 'room:chat': {
          const text = safeStr(msg.text, '', 140);
          if (!text) break;
          broadcastRoom(room, {
            type: 'room:chat_msg',
            msg: {
              id: crypto.randomBytes(4).toString('hex'),
              senderId: me.id,
              senderName: me.name,
              team: me.team,
              text,
              ts: Date.now(),
            },
          });
          break;
        }

        case 'room:start': {
          if (!me.isHost) break;
          room.status = 'playing';
          room.seed = Math.floor(Math.random() * 1_000_000);
          room.collectedLoot.clear();
          room.glooWalls.clear();
          const botTotal = room.fillBots ? Math.max(0, 16 - room.members.size) : 0;
          room.aliveBotsCount = botTotal;

          for (const m of room.members.values()) {
            m.alive = true;
            m.knocked = false;
            m.hp = 200;
            m.maxHp = 200;
            m.armor = 40;
            m.helmet = 40;
            m.kills = 0;
            m.damage = 0;
            m.chronoUntil = 0;
            m.dropStage = 'plane';
          }

          broadcastRoom(room, {
            type: 'match:start',
            seed: room.seed,
            mode: room.mode,
            teamMode: room.teamMode,
            fillBots: room.fillBots,
            members: Array.from(room.members.values()).map(serializeMember),
          });
          emitRoomState(room);
          break;
        }

        case 'player:state': {
          if (room.status !== 'playing') break;
          me.x = safeNum(msg.x, me.x, -300, 300);
          me.y = safeNum(msg.y, me.y, -20, 200);
          me.z = safeNum(msg.z, me.z, -300, 300);
          me.yaw = safeNum(msg.yaw, me.yaw, -100, 100);
          me.pitch = safeNum(msg.pitch, me.pitch, -2, 2);
          me.weapon = msg.weapon === 'smg' || msg.weapon === 'shotgun' || msg.weapon === 'sniper' ? msg.weapon : 'ar';
          me.crouch = Boolean(msg.crouch);
          me.aim = Boolean(msg.aim);
          me.dropStage = msg.dropStage === 'plane' || msg.dropStage === 'freefall' || msg.dropStage === 'chute' ? msg.dropStage : 'ground';
          me.sprint = Boolean(msg.sprint);
          me.skillActive = Boolean(msg.skillActive);

          broadcastRoom(
            room,
            {
              type: 'player:delta',
              id: me.id,
              x: me.x,
              y: me.y,
              z: me.z,
              yaw: me.yaw,
              pitch: me.pitch,
              weapon: me.weapon,
              crouch: me.crouch,
              aim: me.aim,
              dropStage: me.dropStage,
              sprint: me.sprint,
              skillActive: me.skillActive,
            },
            me.id
          );
          break;
        }

        case 'player:fire': {
          if (room.status !== 'playing' || !me.alive || me.knocked) break;
          broadcastRoom(
            room,
            {
              type: 'fx:shot',
              shooterId: me.id,
              ox: safeNum(msg.ox, me.x, -300, 300),
              oy: safeNum(msg.oy, me.y + 1.4, -20, 200),
              oz: safeNum(msg.oz, me.z, -300, 300),
              dx: safeNum(msg.dx, 0, -2, 2),
              dy: safeNum(msg.dy, 0, -2, 2),
              dz: safeNum(msg.dz, -1, -2, 2),
              weapon: msg.weapon === 'smg' || msg.weapon === 'shotgun' || msg.weapon === 'sniper' ? msg.weapon : 'ar',
              suppressed: Boolean(msg.suppressed),
            },
            me.id
          );
          break;
        }

        case 'combat:hit': {
          if (room.status !== 'playing' || !me.alive || me.knocked) break;
          const target = room.members.get(msg.targetId);
          if (!target || !target.alive || target.id === me.id) break;
          if (room.teamMode === 'squad' && target.team === me.team) break;
          if (Date.now() < target.chronoUntil) break;

          let dmg = Math.round(safeNum(msg.dmg, 0, 1, 380));
          const headshot = Boolean(msg.headshot);
          let armorHit = false;
          if (headshot && target.helmet > 0) {
            armorHit = true;
            const absorbed = Math.min(target.helmet, Math.round(dmg * 0.42));
            target.helmet -= absorbed;
            dmg -= absorbed;
          } else if (!headshot && target.armor > 0) {
            armorHit = true;
            const absorbed = Math.min(target.armor, Math.round(dmg * 0.45));
            target.armor -= absorbed;
            dmg -= absorbed;
          }

          target.hp = Math.max(0, target.hp - dmg);
          me.damage += dmg;
          const weaponName = safeStr(msg.weapon, 'M4A1', 16);

          broadcastRoom(room, {
            type: 'combat:damaged',
            targetId: target.id,
            shooterId: me.id,
            shooterName: me.name,
            hp: target.hp,
            armor: target.armor,
            helmet: target.helmet,
            dmg,
            headshot,
            armorHit,
            weapon: weaponName,
            shooterX: safeNum(msg.shooterX, me.x, -300, 300),
            shooterZ: safeNum(msg.shooterZ, me.z, -300, 300),
          });

          if (target.hp <= 0) {
            const hasStandingTeammate =
              room.teamMode === 'squad' &&
              !target.knocked &&
              Array.from(room.members.values()).some(
                (m) => m.id !== target.id && m.team === target.team && m.alive && !m.knocked
              );

            if (hasStandingTeammate) {
              target.knocked = true;
              target.knockedAt = Date.now();
              target.hp = 100;
              broadcastRoom(room, {
                type: 'combat:knocked',
                targetId: target.id,
                targetName: target.name,
                attackerId: me.id,
                attackerName: me.name,
                weapon: weaponName,
              });
            } else {
              target.alive = false;
              target.knocked = false;
              me.kills += 1;
              broadcastRoom(room, {
                type: 'combat:elim',
                victimId: target.id,
                victimName: target.name,
                killerId: me.id,
                killerName: me.name,
                weapon: weaponName,
                headshot,
                x: target.x,
                z: target.z,
                killsByKiller: me.kills,
              });
              checkMatchWinner(room);
            }
          }
          break;
        }

        case 'player:heal': {
          if (room.status !== 'playing' || !me.alive || me.knocked) break;
          const gain = Math.round(safeNum(msg.hpGain, 0, 0, 120));
          me.hp = Math.min(me.maxHp, me.hp + gain);
          if (typeof msg.armorSet === 'number') {
            me.armor = Math.min(100, Math.max(me.armor, safeNum(msg.armorSet, me.armor, 0, 100)));
          }
          if (typeof msg.helmetSet === 'number') {
            me.helmet = Math.min(100, Math.max(me.helmet, safeNum(msg.helmetSet, me.helmet, 0, 100)));
          }
          break;
        }

        case 'player:zone_dmg': {
          if (room.status !== 'playing' || !me.alive) break;
          const dmg = Math.round(safeNum(msg.dmg, 0, 1, 80));
          me.hp = Math.max(0, me.hp - dmg);
          const source = msg.source === 'Danger Zone' ? 'Danger Zone' : 'Safe Zone';
          broadcastRoom(room, {
            type: 'combat:damaged',
            targetId: me.id,
            shooterId: 'zone',
            shooterName: source,
            hp: me.hp,
            armor: me.armor,
            helmet: me.helmet,
            dmg,
            headshot: false,
            armorHit: false,
            weapon: source === 'Danger Zone' ? 'BOMB' : 'ZONE',
          });
          if (me.hp <= 0) {
            me.alive = false;
            me.knocked = false;
            broadcastRoom(room, {
              type: 'combat:elim',
              victimId: me.id,
              victimName: me.name,
              killerId: 'zone',
              killerName: source,
              weapon: source === 'Danger Zone' ? 'BOMB' : 'ZONE',
              headshot: false,
              x: me.x,
              z: me.z,
              killsByKiller: 0,
            });
            checkMatchWinner(room);
          }
          break;
        }

        case 'player:revive': {
          if (room.status !== 'playing' || !me.alive || me.knocked) break;
          const mate = room.members.get(msg.targetId);
          if (!mate || !mate.alive || !mate.knocked || mate.team !== me.team) break;
          if (Math.hypot(mate.x - me.x, mate.z - me.z) > 4.5) break;
          mate.knocked = false;
          mate.hp = 60;
          broadcastRoom(room, {
            type: 'combat:revived',
            targetId: mate.id,
            targetName: mate.name,
            reviverId: me.id,
            reviverName: me.name,
            hp: mate.hp,
          });
          break;
        }

        case 'gloo:deploy': {
          if (room.status !== 'playing' || !me.alive || me.knocked) break;
          const glooId = `gloo-${crypto.randomBytes(4).toString('hex')}`;
          const gx = safeNum(msg.x, me.x, -260, 260);
          const gz = safeNum(msg.z, me.z, -260, 260);
          const yaw = safeNum(msg.yaw, me.yaw, -100, 100);
          room.glooWalls.set(glooId, {
            id: glooId,
            x: gx,
            z: gz,
            yaw,
            hp: 340,
            expiresAt: Date.now() + 10_000,
          });
          broadcastRoom(room, { type: 'gloo:spawned', glooId, x: gx, z: gz, yaw });
          break;
        }

        case 'gloo:damage': {
          if (room.status !== 'playing') break;
          const gw = room.glooWalls.get(msg.glooId);
          if (!gw) break;
          gw.hp -= safeNum(msg.dmg, 0, 1, 300);
          if (gw.hp <= 0) {
            room.glooWalls.delete(msg.glooId);
            broadcastRoom(room, { type: 'gloo:destroyed', glooId: msg.glooId });
          }
          break;
        }

        case 'grenade:throw': {
          if (room.status !== 'playing' || !me.alive || me.knocked) break;
          broadcastRoom(
            room,
            {
              type: 'grenade:spawned',
              throwerId: me.id,
              sx: safeNum(msg.sx, me.x, -300, 300),
              sy: safeNum(msg.sy, me.y + 1.5, -20, 200),
              sz: safeNum(msg.sz, me.z, -300, 300),
              vx: safeNum(msg.vx, 0, -60, 60),
              vy: safeNum(msg.vy, 5, -60, 60),
              vz: safeNum(msg.vz, 0, -60, 60),
            },
            me.id
          );
          break;
        }

        case 'skill:use': {
          if (room.status !== 'playing' || !me.alive || me.knocked) break;
          const h = validHero(msg.heroId);
          if (h === 'chrono') {
            me.chronoUntil = Date.now() + 5000;
          } else if (h === 'skyler') {
            me.hp = Math.min(me.maxHp, me.hp + 60);
          }
          broadcastRoom(room, { type: 'skill:used', playerId: me.id, heroId: h }, me.id);
          break;
        }

        case 'loot:collect': {
          if (room.status !== 'playing' || !me.alive) break;
          const lootId = Math.round(safeNum(msg.lootId, -1, 0, 1_000_000));
          if (lootId < 0 || room.collectedLoot.has(lootId)) break;
          room.collectedLoot.add(lootId);
          broadcastRoom(room, { type: 'loot:collected', lootId, collectorId: me.id });
          break;
        }

        case 'bots:sync': {
          if (room.status !== 'playing' || !me.isHost || !room.fillBots) break;
          room.aliveBotsCount = Math.max(0, Math.round(safeNum(msg.aliveBotsCount, 0, 0, 20)));
          broadcastRoom(
            room,
            {
              type: 'bots:snapshot',
              bots: Array.isArray(msg.bots) ? msg.bots.slice(0, 16) : [],
              aliveBotsCount: room.aliveBotsCount,
            },
            me.id
          );
          checkMatchWinner(room);
          break;
        }

        case 'bots:hit_player': {
          if (room.status !== 'playing' || !me.isHost || !room.fillBots) break;
          const target = room.members.get(msg.targetId);
          if (!target || !target.alive) break;
          if (Date.now() < target.chronoUntil) break;
          let dmg = Math.round(safeNum(msg.dmg, 0, 1, 180));
          const headshot = Boolean(msg.headshot);
          let armorHit = false;
          if (headshot && target.helmet > 0) {
            armorHit = true;
            const absorbed = Math.min(target.helmet, Math.round(dmg * 0.42));
            target.helmet -= absorbed;
            dmg -= absorbed;
          } else if (!headshot && target.armor > 0) {
            armorHit = true;
            const absorbed = Math.min(target.armor, Math.round(dmg * 0.45));
            target.armor -= absorbed;
            dmg -= absorbed;
          }
          target.hp = Math.max(0, target.hp - dmg);
          const bName = safeStr(msg.botName, 'Enemy Bot', 20);
          const wName = safeStr(msg.weapon, 'M4A1', 16);
          broadcastRoom(room, {
            type: 'combat:damaged',
            targetId: target.id,
            shooterId: 'bot',
            shooterName: bName,
            hp: target.hp,
            armor: target.armor,
            helmet: target.helmet,
            dmg,
            headshot,
            armorHit,
            weapon: wName,
            shooterX: safeNum(msg.bx, target.x, -300, 300),
            shooterZ: safeNum(msg.bz, target.z, -300, 300),
          });
          if (target.hp <= 0) {
            const hasStandingTeammate =
              room.teamMode === 'squad' &&
              !target.knocked &&
              Array.from(room.members.values()).some(
                (m) => m.id !== target.id && m.team === target.team && m.alive && !m.knocked
              );
            if (hasStandingTeammate) {
              target.knocked = true;
              target.knockedAt = Date.now();
              target.hp = 100;
              broadcastRoom(room, {
                type: 'combat:knocked',
                targetId: target.id,
                targetName: target.name,
                attackerId: 'bot',
                attackerName: bName,
                weapon: wName,
              });
            } else {
              target.alive = false;
              target.knocked = false;
              broadcastRoom(room, {
                type: 'combat:elim',
                victimId: target.id,
                victimName: target.name,
                killerId: 'bot',
                killerName: bName,
                weapon: wName,
                headshot,
                x: target.x,
                z: target.z,
                killsByKiller: 0,
              });
              checkMatchWinner(room);
            }
          }
          break;
        }

        case 'bots:kill_feed': {
          if (room.status !== 'playing' || !me.isHost || !room.fillBots) break;
          broadcastRoom(
            room,
            {
              type: 'bots:kill_feed',
              killer: safeStr(msg.killer, 'Bot', 20),
              victim: safeStr(msg.victim, 'Bot', 20),
              weapon: safeStr(msg.weapon, 'M4A1', 16),
            },
            me.id
          );
          break;
        }

        case 'bot:damage': {
          if (room.status !== 'playing' || !me.alive || me.knocked || !room.fillBots) break;
          const host = room.members.get(room.hostId);
          if (!host) break;
          sendTo(host.ws, {
            type: 'bot:damage',
            botId: safeStr(msg.botId, '', 24),
            dmg: Math.round(safeNum(msg.dmg, 0, 1, 380)),
            headshot: Boolean(msg.headshot),
            weapon: safeStr(msg.weapon, 'M4A1', 16),
            shooterId: me.id,
            shooterName: me.name,
          });
          break;
        }
      }
    });

    ws.on('close', () => {
      removeFromRoom(ws);
    });
  });

  if (!IS_PROD) {
    const vite = await import('vite');
    const viteServer = await vite.createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(viteServer.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Bermuda Blitz Multiplayer server running on http://0.0.0.0:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
