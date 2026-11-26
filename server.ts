import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import { ClientMessage, ServerMessage } from './src/shared/protocol.ts';
import { RoomEngine } from './src/shared/roomEngine.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const TICK_RATE_MS = 50; // 20 Hz server-authoritative tick
const ROOM_IDLE_CLEANUP_MS = 60_000;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

interface ManagedRoom {
  code: string;
  engine: RoomEngine;
  sockets: Map<string, WebSocket>;
  tickInterval: NodeJS.Timeout;
  emptySince: number | null;
}

const rooms = new Map<string, ManagedRoom>();

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return Math.random().toString(36).slice(2, 6).toUpperCase();
}

function getOrCreateRoom(rawCode: string): ManagedRoom {
  const code = rawCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  const existing = rooms.get(code);
  if (existing) {
    existing.emptySince = null;
    return existing;
  }

  const sockets = new Map<string, WebSocket>();
  const engine = new RoomEngine(code, {
    sendToClient: (socketId: string, msg: ServerMessage) => {
      const ws = sockets.get(socketId);
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(msg));
      }
    },
    broadcast: (msg: ServerMessage) => {
      const payload = JSON.stringify(msg);
      for (const ws of sockets.values()) {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(payload);
        }
      }
    },
  });

  const managed: ManagedRoom = {
    code,
    engine,
    sockets,
    emptySince: null,
    tickInterval: setInterval(() => {
      const now = Date.now();
      engine.tick(now);

      if (sockets.size === 0) {
        if (managed.emptySince === null) {
          managed.emptySince = now;
        } else if (now - managed.emptySince > ROOM_IDLE_CLEANUP_MS) {
          clearInterval(managed.tickInterval);
          rooms.delete(code);
        }
      } else {
        managed.emptySince = null;
      }
    }, TICK_RATE_MS),
  };

  rooms.set(code, managed);
  return managed;
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: rooms.size });
  });

  app.post('/api/rooms', (_req, res) => {
    const code = generateRoomCode();
    getOrCreateRoom(code);
    res.json({ code });
  });

  app.get('/api/rooms/:code', (req, res) => {
    const code = req.params.code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ exists: false, message: 'Sala no encontrada' });
      return;
    }
    res.json({
      exists: true,
      code,
      playerCount: room.engine.getPlayerCount(),
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const urlPath = (request.url || '').split('?')[0];
    const match = urlPath.match(/^\/ws\/room\/([A-Za-z0-9]{3,6})$/);
    if (!match) {
      socket.destroy();
      return;
    }

    const roomCode = match[1].toUpperCase();
    wss.handleUpgrade(request, socket, head, (ws) => {
      const room = getOrCreateRoom(roomCode);
      const socketId = `sock_${Math.random().toString(36).slice(2, 10)}`;
      room.sockets.set(socketId, ws);
      room.emptySince = null;

      ws.on('message', (data) => {
        try {
          const parsed = JSON.parse(data.toString()) as ClientMessage;
          room.engine.handleMessage(socketId, parsed);
        } catch {
          // Ignore malformed JSON packets
        }
      });

      ws.on('close', () => {
        room.sockets.delete(socketId);
        room.engine.handleDisconnect(socketId);
      });

      ws.on('error', () => {
        room.sockets.delete(socketId);
        room.engine.handleDisconnect(socketId);
      });
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`BashBox server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start BashBox server:', err);
  process.exit(1);
});
