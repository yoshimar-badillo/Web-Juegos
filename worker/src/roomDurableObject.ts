import { ClientMessage, ServerMessage } from '../../src/shared/protocol.ts';
import { RoomEngine } from '../../src/shared/roomEngine.ts';

interface CFWebSocket extends WebSocket {
  accept(): void;
}

interface DOState {
  storage: {
    setAlarm(scheduledTime: number): Promise<void>;
  };
}

export class RoomDurableObject {
  private engine: RoomEngine | null = null;
  private sockets = new Map<string, CFWebSocket>();
  private state: DOState;
  private alarmScheduled = false;

  constructor(state: DOState) {
    this.state = state;
  }

  private ensureEngine(roomCode: string): RoomEngine {
    if (!this.engine) {
      this.engine = new RoomEngine(roomCode, {
        sendToClient: (socketId: string, msg: ServerMessage) => {
          const ws = this.sockets.get(socketId);
          if (ws && ws.readyState === 1) {
            ws.send(JSON.stringify(msg));
          }
        },
        broadcast: (msg: ServerMessage) => {
          const payload = JSON.stringify(msg);
          for (const ws of this.sockets.values()) {
            if (ws.readyState === 1) {
              ws.send(payload);
            }
          }
        },
      });
    }
    return this.engine;
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected WebSocket', { status: 426 });
    }

    const url = new URL(request.url);
    const match = url.pathname.match(/\/ws\/room\/([A-Za-z0-9]{3,6})$/);
    const roomCode = match ? match[1].toUpperCase() : 'ROOM';
    const engine = this.ensureEngine(roomCode);

    const pair = new (globalThis as unknown as { WebSocketPair: new () => [CFWebSocket, CFWebSocket] }).WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    server.accept();

    const socketId = `cf_${Math.random().toString(36).slice(2, 10)}`;
    this.sockets.set(socketId, server);

    if (!this.alarmScheduled) {
      this.alarmScheduled = true;
      await this.state.storage.setAlarm(Date.now() + 50);
    }

    server.addEventListener('message', (event: MessageEvent) => {
      try {
        const parsed = JSON.parse(String(event.data)) as ClientMessage;
        engine.handleMessage(socketId, parsed);
      } catch {
        // Ignore malformed packets
      }
    });

    server.addEventListener('close', () => {
      this.sockets.delete(socketId);
      engine.handleDisconnect(socketId);
    });

    return new Response(null, { status: 101, webSocket: client } as ResponseInit & { webSocket: WebSocket });
  }

  async alarm(): Promise<void> {
    this.engine?.tick(Date.now());
    if (this.sockets.size > 0) {
      await this.state.storage.setAlarm(Date.now() + 50);
    } else {
      this.alarmScheduled = false;
    }
  }
}
