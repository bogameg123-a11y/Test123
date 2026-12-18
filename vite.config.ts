import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import os from 'os';
import path from 'path';
import type { IncomingMessage } from 'http';
import type { Duplex } from 'stream';
import { defineConfig, type Plugin, type ViteDevServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import {
  isValidRoomCode,
  sanitizeConfig,
  sanitizeProfile,
  sanitizeText,
  SlidingWindowRateLimiter,
  stripDangerousKeys,
  validateDamageEvent,
  validateSkillCast,
  validateStateSync,
  type SanitizedPvpConfig,
  type SanitizedPvpProfile,
} from './src/engine/pvpRelayValidator';

interface OpenWorldPeerSlot {
  ws: WebSocket;
  peerId: string;
  daoName: string;
  realmLabel: string;
  realmIndex: number;
  isImmortal: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  isFlying: boolean;
  pkEnabled: boolean;
  swordHex: number;
  updatedAt: number;
}

interface PvpSlot {
  ws: WebSocket;
  peerId: string;
  role: 'host' | 'guest';
  profile: SanitizedPvpProfile;
  ready: boolean;
  lastState: { x: number; y: number; z: number; ts: number } | null;
  lastBlinkMs: number;
  lastSkillAt: Map<string, number>;
}

interface PvpRoomRecord {
  code: string;
  config: SanitizedPvpConfig;
  host: PvpSlot | null;
  guest: PvpSlot | null;
  inMatch: boolean;
  roundNumber: number;
  hostWins: number;
  guestWins: number;
  lastActivityAt: number;
}

const MAX_PAYLOAD_BYTES = 16 * 1024;
const MAX_ROOMS = 50;
const MAX_CONNECTIONS = 120;
const ROOM_IDLE_TTL_MS = 15 * 60 * 1000;
const HEARTBEAT_INTERVAL_MS = 20_000;

function getLanIpv4List(): string[] {
  const nets = os.networkInterfaces();
  const ips: string[] = [];
  for (const iface of Object.values(nets)) {
    if (!iface) continue;
    for (const addr of iface) {
      if (addr.family === 'IPv4' && !addr.internal) {
        ips.push(addr.address);
      }
    }
  }
  ips.sort((a, b) => {
    const score = (ip: string) =>
      ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : ip.startsWith('172.') ? 2 : 3;
    return score(a) - score(b);
  });
  return ips;
}

function sendJson(ws: WebSocket | null | undefined, payload: Record<string, unknown>): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(JSON.stringify(payload));
  } catch {
    // ignore closed socket race
  }
}

function createPvpLanRelayPlugin(): Plugin {
  const rooms = new Map<string, PvpRoomRecord>();
  const socketToMeta = new Map<WebSocket, { roomCode: string; role: 'host' | 'guest'; peerId: string }>();
  const worldPeers = new Map<WebSocket, OpenWorldPeerSlot>();
  const worldPeerById = new Map<string, OpenWorldPeerSlot>();
  const aliveSockets = new WeakMap<WebSocket, boolean>();
  const socketRateLimiter = new SlidingWindowRateLimiter(75, 1000, 5);
  const ipRateLimiter = new SlidingWindowRateLimiter(150, 1000, 8);

  const broadcastWorld = (senderWs: WebSocket | null, payload: Record<string, unknown>): void => {
    for (const [peerWs] of worldPeers.entries()) {
      if (peerWs === senderWs) continue;
      sendJson(peerWs, payload);
    }
  };

  const detachWorldPeer = (ws: WebSocket): void => {
    const slot = worldPeers.get(ws);
    if (!slot) return;
    worldPeers.delete(ws);
    worldPeerById.delete(slot.peerId);
    broadcastWorld(ws, { type: 'WORLD_PEER_LEFT', peerId: slot.peerId });
  };

  const generateRoomCode = (): string | null => {
    for (let i = 0; i < 60; i++) {
      const code = String(1000 + Math.floor(Math.random() * 9000));
      if (!rooms.has(code)) return code;
    }
    return null;
  };

  const broadcastRoomState = (room: PvpRoomRecord): void => {
    room.lastActivityAt = Date.now();
    const payload = {
      type: 'ROOM_STATE',
      roomCode: room.code,
      config: room.config,
      inMatch: room.inMatch,
      roundNumber: room.roundNumber,
      hostWins: room.hostWins,
      guestWins: room.guestWins,
      host: room.host
        ? { peerId: room.host.peerId, profile: room.host.profile, ready: room.host.ready }
        : null,
      guest: room.guest
        ? { peerId: room.guest.peerId, profile: room.guest.profile, ready: room.guest.ready }
        : null,
    };
    sendJson(room.host?.ws, payload);
    sendJson(room.guest?.ws, payload);
  };

  const detachSocket = (ws: WebSocket): void => {
    const meta = socketToMeta.get(ws);
    if (!meta) return;
    socketToMeta.delete(ws);
    socketRateLimiter.delete(meta.peerId);
    const room = rooms.get(meta.roomCode);
    if (!room) return;

    const wasInMatch = room.inMatch;
    if (meta.role === 'host' && room.host?.ws === ws) {
      room.host = null;
      if (room.guest) {
        room.host = room.guest;
        room.host.role = 'host';
        room.host.ready = false;
        room.guest = null;
        room.inMatch = false;
        const guestMeta = socketToMeta.get(room.host.ws);
        if (guestMeta) guestMeta.role = 'host';
        sendJson(room.host.ws, {
          type: 'OPPONENT_LEFT',
          wasInMatch,
          promotedToHost: true,
          message: 'Đối thủ đã rời phòng — ngươi trở thành Chủ Phòng.',
        });
        broadcastRoomState(room);
      } else {
        rooms.delete(room.code);
      }
    } else if (meta.role === 'guest' && room.guest?.ws === ws) {
      room.guest = null;
      room.inMatch = false;
      if (room.host) {
        room.host.ready = false;
        sendJson(room.host.ws, {
          type: 'OPPONENT_LEFT',
          wasInMatch,
          promotedToHost: false,
          message: 'Đối thủ đã rời khỏi Lôi Đài.',
        });
        broadcastRoomState(room);
      } else {
        rooms.delete(room.code);
      }
    }
  };

  const getMatchEffectiveMajor = (room: PvpRoomRecord, slot: PvpSlot): number => {
    if (room.config.mode === 'fair') return room.config.fairRealmIndex;
    return slot.profile.isImmortal ? 10 : slot.profile.realmIndex;
  };

  const attachRelay = (server: ViteDevServer): void => {
    // 1) Minimal LAN IP discovery endpoint (no hostname/OS/env disclosure)
    server.middlewares.use('/api/lan-info', (req, res) => {
      const ips = getLanIpv4List();
      const addr = server.httpServer?.address();
      const port = typeof addr === 'object' && addr && 'port' in addr ? addr.port : 3000;
      const primaryIp = ips[0] ?? 'localhost';
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'no-store');
      res.end(
        JSON.stringify({
          ip: primaryIp,
          ips,
          port,
          url: `http://${primaryIp}:${port}`,
        }),
      );
    });

    // 2) Hardened WebSocket PvP relay on /ws-pvp
    const wss = new WebSocketServer({
      noServer: true,
      maxPayload: MAX_PAYLOAD_BYTES,
    });

    const handleUpgrade = (req: IncomingMessage, socket: Duplex, head: Buffer) => {
      const urlPath = (req.url ?? '').split('?')[0];
      if (urlPath !== '/ws-pvp') return;
      if (wss.clients.size >= MAX_CONNECTIONS) {
        socket.write('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    };

    server.httpServer?.on('upgrade', handleUpgrade);

    // Heartbeat ping/pong + idle room eviction + rate limiter cleanup
    const maintenanceTimer = setInterval(() => {
      const now = Date.now();
      for (const ws of wss.clients) {
        if (aliveSockets.get(ws) === false) {
          detachSocket(ws);
          ws.terminate();
          continue;
        }
        aliveSockets.set(ws, false);
        try {
          ws.ping();
        } catch {
          detachSocket(ws);
          ws.terminate();
        }
      }
      for (const [code, room] of rooms.entries()) {
        if ((!room.host && !room.guest) || now - room.lastActivityAt > ROOM_IDLE_TTL_MS) {
          if (room.host) sendJson(room.host.ws, { type: 'ERROR', message: 'Phòng hết thời gian chờ.' });
          if (room.guest) sendJson(room.guest.ws, { type: 'ERROR', message: 'Phòng hết thời gian chờ.' });
          rooms.delete(code);
        }
      }
      socketRateLimiter.prune(now);
      ipRateLimiter.prune(now);
    }, HEARTBEAT_INTERVAL_MS);

    server.httpServer?.on('close', () => {
      clearInterval(maintenanceTimer);
      wss.close();
    });

    wss.on('connection', (ws: WebSocket, req: IncomingMessage) => {
      const clientIp = req.socket?.remoteAddress ?? 'unknown';
      const peerId = `p_${Math.random().toString(36).slice(2, 10)}`;
      aliveSockets.set(ws, true);

      ws.on('pong', () => {
        aliveSockets.set(ws, true);
      });

      sendJson(ws, { type: 'WELCOME', peerId });

      ws.on('message', (raw) => {
        const nowMs = Date.now();
        const sockCheck = socketRateLimiter.check(peerId, nowMs);
        const ipCheck = ipRateLimiter.check(clientIp, nowMs);
        if (!sockCheck.allowed || !ipCheck.allowed) {
          if (sockCheck.shouldDisconnect || ipCheck.shouldDisconnect) {
            sendJson(ws, { type: 'ERROR', message: 'Ngắt kết nối do gửi gói tin quá tốc độ cho phép.' });
            ws.close(1008, 'Rate limit exceeded');
          }
          return;
        }

        const rawStr = typeof raw === 'string' ? raw : raw.toString('utf8');
        if (rawStr.length > MAX_PAYLOAD_BYTES) {
          ws.close(1009, 'Payload too large');
          return;
        }

        let parsedRaw: unknown;
        try {
          parsedRaw = JSON.parse(rawStr);
        } catch {
          return;
        }
        if (!parsedRaw || typeof parsedRaw !== 'object' || Array.isArray(parsedRaw)) return;

        const msg = stripDangerousKeys(parsedRaw as Record<string, unknown>);
        const type = typeof msg.type === 'string' ? msg.type : '';

        if (type === 'PING') {
          const clientT = Number.isFinite(Number(msg.t)) ? Number(msg.t) : nowMs;
          sendJson(ws, { type: 'PONG', t: clientT, serverTs: nowMs });
          return;
        }

        // === OPEN-WORLD LAN SYNC & SERVER-AUTHORITATIVE PK PROTECTION ===
        if (type === 'WORLD_SYNC') {
          const s = (msg.state && typeof msg.state === 'object' ? msg.state : {}) as Record<string, unknown>;
          const x = Number(s.x);
          const y = Number(s.y);
          const z = Number(s.z);
          const yaw = Number(s.yaw);
          if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z) || !Number.isFinite(yaw)) return;
          const isNew = !worldPeers.has(ws);
          const slot: OpenWorldPeerSlot = {
            ws,
            peerId,
            daoName: sanitizeText(s.daoName, 24, 'Đạo Hữu LAN'),
            realmLabel: sanitizeText(s.realmLabel, 32, 'Luyện Khí Sơ Kỳ'),
            realmIndex: Math.max(0, Math.min(10, Math.floor(Number(s.realmIndex) || 0))),
            isImmortal: Boolean(s.isImmortal),
            x: Math.max(-1300, Math.min(1300, x)),
            y: Math.max(-30, Math.min(450, y)),
            z: Math.max(-1300, Math.min(1300, z)),
            yaw,
            hp: Math.max(0, Math.round(Number(s.hp) || 100)),
            maxHp: Math.max(1, Math.round(Number(s.maxHp) || 100)),
            isFlying: Boolean(s.isFlying),
            pkEnabled: Boolean(s.pkEnabled),
            swordHex: Math.max(0, Math.min(0xffffff, Math.floor(Number(s.swordHex) || 0x38bdf8))),
            updatedAt: nowMs,
          };
          worldPeers.set(ws, slot);
          worldPeerById.set(peerId, slot);
          if (isNew) {
            // Send existing peers immediately to newcomer
            for (const other of worldPeers.values()) {
              if (other.ws === ws) continue;
              sendJson(ws, {
                type: 'WORLD_PEER_UPDATE',
                peer: {
                  peerId: other.peerId,
                  daoName: other.daoName,
                  realmLabel: other.realmLabel,
                  realmIndex: other.realmIndex,
                  isImmortal: other.isImmortal,
                  x: other.x,
                  y: other.y,
                  z: other.z,
                  yaw: other.yaw,
                  hp: other.hp,
                  maxHp: other.maxHp,
                  isFlying: other.isFlying,
                  pkEnabled: other.pkEnabled,
                  swordHex: other.swordHex,
                },
              });
            }
          }
          broadcastWorld(ws, {
            type: 'WORLD_PEER_UPDATE',
            peer: {
              peerId: slot.peerId,
              daoName: slot.daoName,
              realmLabel: slot.realmLabel,
              realmIndex: slot.realmIndex,
              isImmortal: slot.isImmortal,
              x: slot.x,
              y: slot.y,
              z: slot.z,
              yaw: slot.yaw,
              hp: slot.hp,
              maxHp: slot.maxHp,
              isFlying: slot.isFlying,
              pkEnabled: slot.pkEnabled,
              swordHex: slot.swordHex,
            },
          });
          return;
        }

        if (type === 'WORLD_PK_DAMAGE') {
          const attacker = worldPeers.get(ws);
          const targetId = typeof msg.targetPeerId === 'string' ? msg.targetPeerId : '';
          const target = worldPeerById.get(targetId);
          if (!attacker || !target || attacker.ws === target.ws) return;
          // STRICT SERVER-SIDE PEACE PROTECTION LAW:
          if (!attacker.pkEnabled || !target.pkEnabled) {
            sendJson(ws, {
              type: 'WORLD_PK_BLOCKED',
              targetPeerId: target.peerId,
              x: target.x,
              y: target.y,
              z: target.z,
              reason: 'Hòa Bình Bảo Hộ',
            });
            return;
          }
          const validated = validateDamageEvent(msg.damage, attacker.realmIndex, attacker.isImmortal, 0);
          if (!validated.ok) return;
          sendJson(target.ws, {
            type: 'WORLD_PK_DAMAGE',
            fromPeerId: attacker.peerId,
            fromName: attacker.daoName,
            damage: validated.damage,
          });
          return;
        }

        if (type === 'WORLD_SKILL_CAST') {
          const sender = worldPeers.get(ws);
          if (!sender || !msg.skill || typeof msg.skill !== 'object') return;
          const sk = msg.skill as Record<string, unknown>;
          const ox = Number(sk.ox);
          const oy = Number(sk.oy);
          const oz = Number(sk.oz);
          const tx = Number(sk.tx);
          const ty = Number(sk.ty);
          const tz = Number(sk.tz);
          if (![ox, oy, oz, tx, ty, tz].every(Number.isFinite)) return;
          broadcastWorld(ws, {
            type: 'WORLD_SKILL_CAST',
            fromPeerId: sender.peerId,
            skill: {
              skillKind: sanitizeText(sk.skillKind, 24, 'basic'),
              skillId: sanitizeText(sk.skillId, 32, ''),
              ox,
              oy,
              oz,
              tx,
              ty,
              tz,
              dx: Number.isFinite(Number(sk.dx)) ? Number(sk.dx) : 0,
              dy: Number.isFinite(Number(sk.dy)) ? Number(sk.dy) : 0,
              dz: Number.isFinite(Number(sk.dz)) ? Number(sk.dz) : -1,
              yaw: Number.isFinite(Number(sk.yaw)) ? Number(sk.yaw) : 0,
              major: sender.realmIndex,
              colorHex: sender.swordHex,
            },
          });
          return;
        }

        if (type === 'CREATE_ROOM') {
          detachSocket(ws);
          if (rooms.size >= MAX_ROOMS) {
            sendJson(ws, { type: 'ERROR', message: 'Máy chủ LAN đã đạt giới hạn tối đa 50 phòng.' });
            return;
          }
          const code = generateRoomCode();
          if (!code) {
            sendJson(ws, { type: 'ERROR', message: 'Không thể khởi tạo mã phòng mới.' });
            return;
          }
          const config = sanitizeConfig(msg.config);
          const profile = sanitizeProfile(msg.profile, peerId);
          const slot: PvpSlot = {
            ws,
            peerId,
            role: 'host',
            profile,
            ready: false,
            lastState: null,
            lastBlinkMs: 0,
            lastSkillAt: new Map(),
          };
          const room: PvpRoomRecord = {
            code,
            config,
            host: slot,
            guest: null,
            inMatch: false,
            roundNumber: 1,
            hostWins: 0,
            guestWins: 0,
            lastActivityAt: nowMs,
          };
          rooms.set(code, room);
          socketToMeta.set(ws, { roomCode: code, role: 'host', peerId });
          sendJson(ws, { type: 'ROOM_CREATED', roomCode: code, role: 'host', peerId });
          broadcastRoomState(room);
          return;
        }

        if (type === 'JOIN_ROOM') {
          const codeRaw = typeof msg.roomCode === 'string' ? msg.roomCode.trim() : '';
          if (!isValidRoomCode(codeRaw)) {
            sendJson(ws, { type: 'ERROR', message: 'Mã phòng phải gồm đúng 4 chữ số.' });
            return;
          }
          const room = rooms.get(codeRaw);
          if (!room) {
            sendJson(ws, { type: 'ERROR', message: `Không tìm thấy phòng mã ${codeRaw}!` });
            return;
          }
          if (room.guest && room.guest.ws !== ws) {
            sendJson(ws, { type: 'ERROR', message: `Phòng ${codeRaw} đã đủ 2 cao thủ!` });
            return;
          }
          if (room.inMatch) {
            sendJson(ws, { type: 'ERROR', message: `Phòng ${codeRaw} đang tỷ thí, vui lòng chờ ván sau!` });
            return;
          }
          detachSocket(ws);
          const profile = sanitizeProfile(msg.profile, peerId);
          const slot: PvpSlot = {
            ws,
            peerId,
            role: 'guest',
            profile,
            ready: false,
            lastState: null,
            lastBlinkMs: 0,
            lastSkillAt: new Map(),
          };
          room.guest = slot;
          socketToMeta.set(ws, { roomCode: codeRaw, role: 'guest', peerId });
          sendJson(ws, { type: 'ROOM_JOINED', roomCode: codeRaw, role: 'guest', peerId });
          broadcastRoomState(room);
          return;
        }

        if (type === 'LEAVE_ROOM') {
          detachSocket(ws);
          return;
        }

        const meta = socketToMeta.get(ws);
        if (!meta) return;
        const room = rooms.get(meta.roomCode);
        if (!room) return;
        room.lastActivityAt = nowMs;

        const selfSlot = meta.role === 'host' ? room.host : room.guest;
        const oppSlot = meta.role === 'host' ? room.guest : room.host;
        if (!selfSlot) return;

        if (type === 'UPDATE_CONFIG' && meta.role === 'host' && !room.inMatch) {
          room.config = sanitizeConfig(msg.config);
          if (room.host) room.host.ready = false;
          if (room.guest) room.guest.ready = false;
          broadcastRoomState(room);
          return;
        }

        if (type === 'UPDATE_PROFILE') {
          selfSlot.profile = sanitizeProfile(msg.profile, selfSlot.peerId);
          broadcastRoomState(room);
          return;
        }

        if (type === 'SET_READY') {
          selfSlot.ready = Boolean(msg.ready);
          broadcastRoomState(room);
          return;
        }

        if (type === 'START_MATCH' && meta.role === 'host') {
          if (!room.host || !room.guest) {
            sendJson(ws, { type: 'ERROR', message: 'Cần đủ 2 người chơi mới có thể khai chiến!' });
            return;
          }
          room.inMatch = true;
          room.roundNumber = 1;
          room.hostWins = 0;
          room.guestWins = 0;
          room.host.lastState = null;
          room.guest.lastState = null;
          room.host.lastSkillAt.clear();
          room.guest.lastSkillAt.clear();
          const startPayload = {
            type: 'MATCH_BEGIN',
            roomCode: room.code,
            config: room.config,
            roundNumber: room.roundNumber,
            hostWins: room.hostWins,
            guestWins: room.guestWins,
            host: { peerId: room.host.peerId, profile: room.host.profile },
            guest: { peerId: room.guest.peerId, profile: room.guest.profile },
          };
          sendJson(room.host.ws, startPayload);
          sendJson(room.guest.ws, startPayload);
          return;
        }

        if (type === 'REMATCH_REQUEST' || type === 'REMATCH_REQ') {
          selfSlot.ready = true;
          if (room.host?.ready && room.guest?.ready) {
            room.inMatch = true;
            room.roundNumber = 1;
            room.hostWins = 0;
            room.guestWins = 0;
            room.host.ready = false;
            room.guest.ready = false;
            room.host.lastState = null;
            room.guest.lastState = null;
            room.host.lastSkillAt.clear();
            room.guest.lastSkillAt.clear();
            const startPayload = {
              type: 'MATCH_BEGIN',
              roomCode: room.code,
              config: room.config,
              roundNumber: room.roundNumber,
              hostWins: 0,
              guestWins: 0,
              host: { peerId: room.host.peerId, profile: room.host.profile },
              guest: { peerId: room.guest.peerId, profile: room.guest.profile },
            };
            sendJson(room.host.ws, startPayload);
            sendJson(room.guest.ws, startPayload);
          } else {
            broadcastRoomState(room);
          }
          return;
        }

        if (type === 'ROUND_KO' && room.inMatch) {
          const winnerRole: 'host' | 'guest' = meta.role === 'host' ? 'guest' : 'host';
          if (winnerRole === 'host') room.hostWins += 1;
          else room.guestWins += 1;
          const targetWins = room.config.format === 'bo3' ? 2 : 1;
          const matchFinished = room.hostWins >= targetWins || room.guestWins >= targetWins;
          if (matchFinished) {
            room.inMatch = false;
            if (room.host) room.host.ready = false;
            if (room.guest) room.guest.ready = false;
          } else {
            room.roundNumber += 1;
            if (room.host) room.host.lastState = null;
            if (room.guest) room.guest.lastState = null;
          }
          const koPayload = {
            type: 'ROUND_RESULT',
            winnerRole,
            hostWins: room.hostWins,
            guestWins: room.guestWins,
            roundNumber: room.roundNumber,
            matchFinished,
            targetWins,
          };
          sendJson(room.host?.ws, koPayload);
          sendJson(room.guest?.ws, koPayload);
          return;
        }

        // Validated real-time combat relay — never forward raw untrusted client fields!
        if (!room.inMatch || !oppSlot) return;

        if (type === 'STATE_SYNC') {
          const res = validateStateSync(msg.state, selfSlot.lastState, nowMs, selfSlot.lastBlinkMs);
          if (!res.ok) return;
          selfSlot.lastState = { x: res.state.x, y: res.state.y, z: res.state.z, ts: nowMs };
          sendJson(oppSlot.ws, {
            type: 'STATE_SYNC',
            state: res.state,
            fromPeerId: selfSlot.peerId,
            fromRole: meta.role,
          });
          return;
        }

        if (type === 'SKILL_CAST') {
          const matchMajor = getMatchEffectiveMajor(room, selfSlot);
          const res = validateSkillCast(msg.skill, selfSlot.lastSkillAt, nowMs, matchMajor);
          if (!res.ok) return;
          if (res.skill.skillKind === 'rift' || res.skill.skillKind === 'skill3' || res.skill.skillKind === 'xuanthu') {
            selfSlot.lastBlinkMs = nowMs;
          }
          sendJson(oppSlot.ws, {
            type: 'SKILL_CAST',
            skill: res.skill,
            fromPeerId: selfSlot.peerId,
            fromRole: meta.role,
          });
          return;
        }

        if (type === 'DAMAGE_EVENT') {
          const matchMajor = getMatchEffectiveMajor(room, selfSlot);
          const isImmortal = room.config.mode === 'real' && selfSlot.profile.isImmortal;
          const ascCount = room.config.mode === 'real' ? selfSlot.profile.ascensionCount : 0;
          const res = validateDamageEvent(msg.damage, matchMajor, isImmortal, ascCount);
          if (!res.ok) return;
          sendJson(oppSlot.ws, {
            type: 'DAMAGE_EVENT',
            damage: res.damage,
            fromPeerId: selfSlot.peerId,
            fromRole: meta.role,
          });
        }
      });

      ws.on('close', () => {
        detachSocket(ws);
        detachWorldPeer(ws);
      });
      ws.on('error', () => {
        detachSocket(ws);
        detachWorldPeer(ws);
      });
    });
  };

  return {
    name: 'pvp-lan-relay',
    configureServer(server) {
      attachRelay(server);
    },
    configurePreviewServer(server) {
      attachRelay(server as unknown as ViteDevServer);
    },
  };
}

export default defineConfig(() => {
  return {
    // Use relative asset paths so the game deploys cleanly to GitHub Pages, Vercel, or any subpath
    base: './',
    plugins: [react(), tailwindcss(), createPvpLanRelayPlugin()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      // Output JS/CSS alongside index.html so GitHub web UI uploads work with zero subfolders
      assetsDir: '',
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      hmr: process.env.DISABLE_HMR !== 'true',
    },
  };
});
