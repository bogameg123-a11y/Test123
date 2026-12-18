import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type { IncomingMessage } from 'http';
import type { Duplex } from 'stream';
import { WebSocketServer, WebSocket } from 'ws';
import { defineConfig, type Plugin } from 'vite';

interface RelayPlayerSlot {
  ws: WebSocket;
  peerId: string;
  ready: boolean;
  profile: Record<string, unknown>;
}

interface RelayRoom {
  code: string;
  host: RelayPlayerSlot | null;
  guest: RelayPlayerSlot | null;
  config: {
    matchMode: 'fair' | 'real';
    fairRealmIndex: number;
    seriesFormat: 'bo1' | 'bo3';
  };
  inMatch: boolean;
  hostWins: number;
  guestWins: number;
}

function getLanIpv4Addresses(): string[] {
  const nets = os.networkInterfaces();
  const candidates: string[] = [];
  for (const list of Object.values(nets)) {
    if (!list) continue;
    for (const net of list) {
      if (net.family === 'IPv4' && !net.internal && net.address) {
        candidates.push(net.address);
      }
    }
  }
  // Prefer typical Wi-Fi / LAN private ranges (192.168.x.x first, then 10.x, 172.x)
  candidates.sort((a, b) => {
    const score = (ip: string) => (ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : ip.startsWith('172.') ? 2 : 3);
    return score(a) - score(b);
  });
  return candidates;
}

function pvpLanRelayPlugin(): Plugin {
  return {
    name: 'pvp-lan-websocket-relay',
    configureServer(server) {
      const rooms = new Map<string, RelayRoom>();
      const socketToRoom = new Map<WebSocket, { roomCode: string; role: 'host' | 'guest'; peerId: string }>();
      const wss = new WebSocketServer({ noServer: true });

      const sendJson = (ws: WebSocket | undefined | null, payload: unknown) => {
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify(payload));
        }
      };

      const broadcastRoomState = (room: RelayRoom) => {
        const stateMsg = {
          type: 'ROOM_STATE',
          roomCode: room.code,
          config: room.config,
          inMatch: room.inMatch,
          hostWins: room.hostWins,
          guestWins: room.guestWins,
          host: room.host ? { peerId: room.host.peerId, ready: room.host.ready, profile: room.host.profile } : null,
          guest: room.guest ? { peerId: room.guest.peerId, ready: room.guest.ready, profile: room.guest.profile } : null,
        };
        sendJson(room.host?.ws, stateMsg);
        sendJson(room.guest?.ws, stateMsg);
      };

      const generateRoomCode = (): string => {
        for (let attempt = 0; attempt < 50; attempt++) {
          const code = String(1000 + Math.floor(Math.random() * 9000));
          if (!rooms.has(code)) return code;
        }
        return String(1000 + (Date.now() % 9000));
      };

      const cleanupSocket = (ws: WebSocket) => {
        const meta = socketToRoom.get(ws);
        if (!meta) return;
        socketToRoom.delete(ws);
        const room = rooms.get(meta.roomCode);
        if (!room) return;
        const wasHost = meta.role === 'host';
        if (wasHost) {
          room.host = null;
        } else {
          room.guest = null;
        }
        room.inMatch = false;
        room.hostWins = 0;
        room.guestWins = 0;
        const remaining = wasHost ? room.guest : room.host;
        if (!remaining) {
          rooms.delete(meta.roomCode);
          return;
        }
        if (wasHost && room.guest) {
          // Promote guest to host so room stays clean
          room.host = room.guest;
          room.guest = null;
          room.host.ready = false;
          const remMeta = socketToRoom.get(room.host.ws);
          if (remMeta) remMeta.role = 'host';
        } else if (room.host) {
          room.host.ready = false;
        }
        sendJson(remaining.ws, { type: 'OPPONENT_LEFT', message: 'Đối thủ đã rời khỏi Lôi Đài.' });
        broadcastRoomState(room);
      };

      // 1) Lightweight LAN IP discovery endpoint (/api/lan-info)
      server.middlewares.use('/api/lan-info', (_req, res) => {
        const ips = getLanIpv4Addresses();
        const addr = server.httpServer?.address();
        const port = typeof addr === 'object' && addr ? addr.port : 3000;
        const ip = ips[0] ?? '127.0.0.1';
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ ip, port, url: `http://${ip}:${port}`, ips }));
      });

      // 2) Attach WebSocket upgrade listener specifically for /ws-pvp (never touching Vite HMR)
      server.httpServer?.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
        const urlPath = (req.url || '').split('?')[0];
        if (urlPath !== '/ws-pvp') return;
        wss.handleUpgrade(req, socket, head, (ws) => {
          wss.emit('connection', ws, req);
        });
      });

      wss.on('connection', (ws) => {
        const peerId = `pvp_${Math.random().toString(36).slice(2, 9)}`;

        ws.on('message', (raw) => {
          let msg: Record<string, unknown>;
          try {
            msg = JSON.parse(String(raw)) as Record<string, unknown>;
          } catch {
            return;
          }
          const type = String(msg.type || '');

          if (type === 'PING') {
            sendJson(ws, { type: 'PONG', t: msg.t });
            return;
          }

          if (type === 'CREATE_ROOM') {
            cleanupSocket(ws);
            const code = generateRoomCode();
            const room: RelayRoom = {
              code,
              host: { ws, peerId, ready: false, profile: (msg.profile as Record<string, unknown>) ?? {} },
              guest: null,
              config: { matchMode: 'fair', fairRealmIndex: 6, seriesFormat: 'bo3' },
              inMatch: false,
              hostWins: 0,
              guestWins: 0,
            };
            rooms.set(code, room);
            socketToRoom.set(ws, { roomCode: code, role: 'host', peerId });
            sendJson(ws, { type: 'ROOM_CREATED', roomCode: code, peerId, role: 'host' });
            broadcastRoomState(room);
            return;
          }

          if (type === 'JOIN_ROOM') {
            const code = String(msg.roomCode || '').trim();
            const room = rooms.get(code);
            if (!room) {
              sendJson(ws, { type: 'ERROR', message: `Không tìm thấy phòng mã [${code}]. Hãy kiểm tra lại 4 chữ số!` });
              return;
            }
            if (room.guest && room.guest.ws !== ws) {
              sendJson(ws, { type: 'ERROR', message: `Phòng [${code}] đã đủ 2 đạo hữu!` });
              return;
            }
            cleanupSocket(ws);
            room.guest = { ws, peerId, ready: false, profile: (msg.profile as Record<string, unknown>) ?? {} };
            socketToRoom.set(ws, { roomCode: code, role: 'guest', peerId });
            sendJson(ws, { type: 'ROOM_JOINED', roomCode: code, peerId, role: 'guest' });
            broadcastRoomState(room);
            return;
          }

          if (type === 'LEAVE_ROOM') {
            cleanupSocket(ws);
            return;
          }

          const meta = socketToRoom.get(ws);
          if (!meta) return;
          const room = rooms.get(meta.roomCode);
          if (!room) return;
          const selfSlot = meta.role === 'host' ? room.host : room.guest;
          const oppSlot = meta.role === 'host' ? room.guest : room.host;

          if (type === 'UPDATE_CONFIG' && meta.role === 'host') {
            const c = (msg.config as Record<string, unknown>) ?? {};
            if (c.matchMode === 'fair' || c.matchMode === 'real') room.config.matchMode = c.matchMode;
            if (typeof c.fairRealmIndex === 'number') room.config.fairRealmIndex = c.fairRealmIndex;
            if (c.seriesFormat === 'bo1' || c.seriesFormat === 'bo3') room.config.seriesFormat = c.seriesFormat;
            broadcastRoomState(room);
            return;
          }

          if (type === 'SET_READY' && selfSlot) {
            selfSlot.ready = Boolean(msg.ready);
            if (msg.profile) selfSlot.profile = msg.profile as Record<string, unknown>;
            broadcastRoomState(room);
            return;
          }

          if (type === 'START_MATCH' && meta.role === 'host') {
            if (!room.host || !room.guest) {
              sendJson(ws, { type: 'ERROR', message: 'Cần đủ 2 đạo hữu trong phòng để khai chiến!' });
              return;
            }
            room.inMatch = true;
            room.hostWins = 0;
            room.guestWins = 0;
            const beginMsg = {
              type: 'MATCH_BEGIN',
              round: 1,
              config: room.config,
              host: { peerId: room.host.peerId, profile: room.host.profile },
              guest: { peerId: room.guest.peerId, profile: room.guest.profile },
            };
            sendJson(room.host.ws, beginMsg);
            sendJson(room.guest.ws, beginMsg);
            broadcastRoomState(room);
            return;
          }

          if (type === 'ROUND_KO') {
            // The player whose HP reached 0 reports their own KO so scores stay authoritative & race-free
            if (!room.inMatch) return;
            const winnerRole: 'host' | 'guest' = meta.role === 'host' ? 'guest' : 'host';
            if (winnerRole === 'host') room.hostWins++;
            else room.guestWins++;
            const targetWins = room.config.seriesFormat === 'bo3' ? 2 : 1;
            const matchFinished = room.hostWins >= targetWins || room.guestWins >= targetWins;
            if (matchFinished) {
              room.inMatch = false;
              if (room.host) room.host.ready = false;
              if (room.guest) room.guest.ready = false;
            }
            const koMsg = {
              type: 'ROUND_RESULT',
              winnerRole,
              hostWins: room.hostWins,
              guestWins: room.guestWins,
              matchFinished,
              targetWins,
            };
            sendJson(room.host?.ws, koMsg);
            sendJson(room.guest?.ws, koMsg);
            broadcastRoomState(room);
            return;
          }

          if (type === 'REMATCH_REQ') {
            if (selfSlot) selfSlot.ready = true;
            if (room.host && room.guest && room.host.ready && room.guest.ready) {
              room.inMatch = true;
              room.hostWins = 0;
              room.guestWins = 0;
              const beginMsg = {
                type: 'MATCH_BEGIN',
                round: 1,
                config: room.config,
                host: { peerId: room.host.peerId, profile: room.host.profile },
                guest: { peerId: room.guest.peerId, profile: room.guest.profile },
              };
              sendJson(room.host.ws, beginMsg);
              sendJson(room.guest.ws, beginMsg);
            } else {
              sendJson(oppSlot?.ws, { type: 'REMATCH_REQUESTED' });
            }
            broadcastRoomState(room);
            return;
          }

          // Low-latency direct relay for real-time combat packets: STATE_SYNC, SKILL_CAST, DAMAGE_EVENT
          if (type === 'STATE_SYNC' || type === 'SKILL_CAST' || type === 'DAMAGE_EVENT') {
            sendJson(oppSlot?.ws, { ...msg, fromPeerId: meta.peerId, fromRole: meta.role });
          }
        });

        ws.on('close', () => cleanupSocket(ws));
        ws.on('error', () => cleanupSocket(ws));
      });
    },
  };
}

export default defineConfig(() => {
  return {
    // Relative base & flat assetsDir so uploading files directly to GitHub Pages root works seamlessly
    base: './',
    build: {
      assetsDir: '',
    },
    plugins: [
      react(),
      tailwindcss(),
      pvpLanRelayPlugin(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(distDir, '../src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
