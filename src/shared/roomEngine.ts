import { AranaLienzoEngine } from './games/aranaLienzo.ts';
import { CuadroBoomEngine } from './games/cuadroBoom.ts';
import { FlappyCoopEngine } from './games/flappyCoop.ts';
import { OsosHieloEngine } from './games/ososHielo.ts';
import { PangVaqueroEngine } from './games/pangVaquero.ts';
import { PinballPorteriaEngine } from './games/pinballPorteria.ts';
import {
  ActiveGameState,
  AvatarId,
  BotDifficulty,
  ClientMessage,
  MINIGAME_CATALOG,
  MinigameId,
  PlayerInputState,
  RoomConfig,
  RoomPhase,
  RoomPlayer,
  RoomSnapshot,
  RoundRankingEntry,
  ServerMessage,
} from './protocol.ts';

export interface RoomTransport {
  sendToClient(socketId: string, msg: ServerMessage): void;
  broadcast(msg: ServerMessage): void;
}

interface ServerGameInstance {
  setPlayerInput(playerId: string, input: PlayerInputState): void;
  step(dt: number): boolean;
  getState(): ActiveGameState;
  getRankings(): RoundRankingEntry[];
}

const BOT_NAMES = ['Bot Rex', 'Bot Nube', 'Bot Chispa', 'Bot Turbo'];
const COUNTDOWN_SECONDS = 3;

export class RoomEngine {
  private roomCode: string;
  private transport: RoomTransport;
  private players = new Map<string, RoomPlayer>();
  private socketToPlayer = new Map<string, string>();
  private playerToSocket = new Map<string, string>();
  private tokenToPlayer = new Map<string, string>();

  private hostId: string | null = null;
  private selectedGameId: MinigameId = 'cuadro-boom';
  private phase: RoomPhase = 'LOBBY';
  private countdownRemaining = 0;
  private config: RoomConfig = { durationSeconds: 60 };

  private activeEngine: ServerGameInstance | null = null;
  private summary: RoundRankingEntry[] | null = null;
  private lastTickTime = Date.now();
  private countdownAccumulator = 0;

  constructor(roomCode: string, transport: RoomTransport) {
    this.roomCode = roomCode.toUpperCase();
    this.transport = transport;
  }

  public isEmpty(): boolean {
    for (const p of this.players.values()) {
      if (!p.isBot && p.connected) return false;
    }
    return true;
  }

  public hasAnyHuman(): boolean {
    for (const p of this.players.values()) {
      if (!p.isBot) return true;
    }
    return false;
  }

  public getPlayerCount(): number {
    return this.players.size;
  }

  public handleMessage(socketId: string, raw: ClientMessage): void {
    switch (raw.type) {
      case 'ping':
        this.transport.sendToClient(socketId, {
          type: 'pong',
          clientTime: raw.clientTime,
          serverTime: Date.now(),
        });
        return;

      case 'join':
        this.handleJoin(socketId, raw.name, raw.sessionToken, raw.avatarId);
        return;

      case 'set_avatar':
        this.handleSetAvatar(socketId, raw.avatarId);
        return;

      case 'add_bot':
        this.handleAddBot(socketId, raw.difficulty ?? 'normal');
        return;

      case 'remove_bot':
        this.handleRemoveBot(socketId, raw.slotIndex);
        return;

      case 'select_game':
        this.handleSelectGame(socketId, raw.gameId);
        return;

      case 'update_config':
        this.handleUpdateConfig(socketId, raw.config);
        return;

      case 'set_ready':
        this.handleSetReady(socketId, raw.ready);
        return;

      case 'start_game':
        this.handleStartGame(socketId);
        return;

      case 'play_again':
        this.handlePlayAgain(socketId);
        return;

      case 'back_to_lobby':
        this.handleBackToLobby(socketId);
        return;

      case 'input':
        this.handleInput(socketId, raw.input);
        return;
    }
  }

  public handleDisconnect(socketId: string): void {
    const playerId = this.socketToPlayer.get(socketId);
    if (!playerId) return;

    this.socketToPlayer.delete(socketId);
    if (this.playerToSocket.get(playerId) === socketId) {
      this.playerToSocket.delete(playerId);
    }

    const player = this.players.get(playerId);
    if (!player) return;

    if (this.phase === 'LOBBY') {
      this.players.delete(playerId);
      const tokenEntry = Array.from(this.tokenToPlayer.entries()).find(
        ([, id]) => id === playerId
      );
      if (tokenEntry) {
        this.tokenToPlayer.delete(tokenEntry[0]);
      }
      if (this.hostId === playerId) {
        this.reassignHost();
      }
    } else {
      player.connected = false;
      if (this.hostId === playerId) {
        this.reassignHost();
      }
    }

    this.broadcastSnapshot();
  }

  public tick(now: number): void {
    const dt = Math.min(0.1, Math.max(0.001, (now - this.lastTickTime) / 1000));
    this.lastTickTime = now;

    if (this.phase === 'COUNTDOWN') {
      this.countdownAccumulator += dt;
      if (this.countdownAccumulator >= 1) {
        this.countdownAccumulator -= 1;
        this.countdownRemaining -= 1;
        if (this.countdownRemaining <= 0) {
          this.phase = 'PLAYING';
          this.countdownRemaining = 0;
          this.broadcastSnapshot();
        } else {
          this.broadcastSnapshot();
        }
      }
      return;
    }

    if (this.phase === 'PLAYING' && this.activeEngine) {
      const finished = this.activeEngine.step(dt);
      const state = this.activeEngine.getState();

      if (finished) {
        const rankings = this.activeEngine.getRankings();
        this.summary = rankings;
        this.phase = 'ROUND_SUMMARY';

        for (const entry of rankings) {
          const roomPlayer = this.players.get(entry.playerId);
          if (roomPlayer) {
            roomPlayer.totalScore += entry.score;
          }
        }
        this.broadcastSnapshot();
      } else {
        this.transport.broadcast({
          type: 'game_tick',
          gameState: state,
          serverTime: now,
        });
      }
    }
  }

  private handleJoin(
    socketId: string,
    rawName: string,
    sessionToken: string,
    avatarId?: AvatarId
  ): void {
    const cleanName = (rawName || 'Jugador').trim().slice(0, 16) || 'Jugador';
    const validAvatars: AvatarId[] = [
      'pixel-cat',
      'pixel-frog',
      'pixel-dino',
      'pixel-penguin',
      'pixel-knight',
      'pixel-ghost',
      'pixel-astro',
    ];
    const cleanAvatar: AvatarId =
      avatarId && validAvatars.includes(avatarId) ? avatarId : 'pixel-cat';
    const existingId = sessionToken ? this.tokenToPlayer.get(sessionToken) : undefined;

    if (existingId && this.players.has(existingId)) {
      const existing = this.players.get(existingId)!;
      existing.connected = true;
      existing.name = cleanName;
      if (avatarId && validAvatars.includes(avatarId)) {
        existing.avatarId = cleanAvatar;
      }
      this.socketToPlayer.set(socketId, existingId);
      this.playerToSocket.set(existingId, socketId);
      if (!this.hostId) {
        this.hostId = existingId;
      }

      this.transport.sendToClient(socketId, {
        type: 'welcome',
        playerId: existingId,
        slotIndex: existing.slotIndex,
        sessionToken,
        snapshot: this.buildSnapshot(),
      });
      this.broadcastSnapshot();
      return;
    }

    const freeSlot = this.findFreeSlot();
    if (freeSlot === -1) {
      this.transport.sendToClient(socketId, {
        type: 'error',
        code: 'ROOM_FULL',
        message: 'La sala está llena (máximo 4 jugadores).',
      });
      return;
    }

    const playerId = `p_${Math.random().toString(36).slice(2, 9)}`;
    const token = sessionToken || `tok_${Math.random().toString(36).slice(2, 12)}`;
    const player: RoomPlayer = {
      id: playerId,
      name: cleanName,
      slotIndex: freeSlot,
      avatarId: cleanAvatar,
      isBot: false,
      botDifficulty: 'normal',
      connected: true,
      ready: true,
      totalScore: 0,
    };

    this.players.set(playerId, player);
    this.socketToPlayer.set(socketId, playerId);
    this.playerToSocket.set(playerId, socketId);
    this.tokenToPlayer.set(token, playerId);

    if (!this.hostId) {
      this.hostId = playerId;
    }

    this.transport.sendToClient(socketId, {
      type: 'welcome',
      playerId,
      slotIndex: freeSlot,
      sessionToken: token,
      snapshot: this.buildSnapshot(),
    });
    this.broadcastSnapshot();
  }

  private handleSetAvatar(socketId: string, avatarId: AvatarId): void {
    if (this.phase !== 'LOBBY') return;
    const playerId = this.socketToPlayer.get(socketId);
    if (!playerId) return;
    const player = this.players.get(playerId);
    if (!player || player.isBot) return;
    player.avatarId = avatarId;
    this.broadcastSnapshot();
  }

  private handleAddBot(socketId: string, difficulty: BotDifficulty): void {
    if (!this.isHost(socketId) || this.phase !== 'LOBBY') return;
    const freeSlot = this.findFreeSlot();
    if (freeSlot === -1) return;

    const botId = `bot_${freeSlot}_${Math.random().toString(36).slice(2, 6)}`;
    const bot: RoomPlayer = {
      id: botId,
      name: BOT_NAMES[freeSlot % BOT_NAMES.length],
      slotIndex: freeSlot,
      isBot: true,
      botDifficulty: difficulty,
      connected: true,
      ready: true,
      totalScore: 0,
    };
    this.players.set(botId, bot);
    this.broadcastSnapshot();
  }

  private handleRemoveBot(socketId: string, slotIndex: number): void {
    if (!this.isHost(socketId) || this.phase !== 'LOBBY') return;
    for (const [id, p] of this.players.entries()) {
      if (p.isBot && p.slotIndex === slotIndex) {
        this.players.delete(id);
        this.broadcastSnapshot();
        return;
      }
    }
  }

  private handleSelectGame(socketId: string, gameId: MinigameId): void {
    if (!this.isHost(socketId) || this.phase !== 'LOBBY') return;
    const entry = MINIGAME_CATALOG.find((g) => g.id === gameId);
    if (!entry || entry.status !== 'playable') {
      this.transport.sendToClient(socketId, {
        type: 'error',
        code: 'GAME_UNAVAILABLE',
        message: 'Este minijuego estará disponible en las siguientes fases.',
      });
      return;
    }
    this.selectedGameId = gameId;
    this.broadcastSnapshot();
  }

  private handleUpdateConfig(socketId: string, partial: Partial<RoomConfig>): void {
    if (!this.isHost(socketId) || this.phase !== 'LOBBY') return;
    if (typeof partial.durationSeconds === 'number') {
      const clamped = [45, 60, 90].includes(partial.durationSeconds)
        ? partial.durationSeconds
        : 60;
      this.config.durationSeconds = clamped;
    }
    this.broadcastSnapshot();
  }

  private handleSetReady(socketId: string, ready: boolean): void {
    const playerId = this.socketToPlayer.get(socketId);
    if (!playerId) return;
    const player = this.players.get(playerId);
    if (!player) return;
    player.ready = ready;
    this.broadcastSnapshot();
  }

  private handleStartGame(socketId: string): void {
    if (!this.isHost(socketId)) return;
    if (this.players.size < 2) {
      this.transport.sendToClient(socketId, {
        type: 'error',
        code: 'NOT_ENOUGH_PLAYERS',
        message: 'Necesitas al menos 2 participantes (humanos o bots IA) para iniciar.',
      });
      return;
    }
    this.startRound();
  }

  private handlePlayAgain(socketId: string): void {
    if (!this.isHost(socketId)) return;
    if (this.players.size < 2) return;
    this.startRound();
  }

  private handleBackToLobby(socketId: string): void {
    if (!this.isHost(socketId)) return;
    this.phase = 'LOBBY';
    this.activeEngine = null;
    this.summary = null;
    for (const [id, p] of this.players.entries()) {
      if (!p.isBot && !p.connected) {
        this.players.delete(id);
      }
    }
    if (!this.hostId || !this.players.has(this.hostId)) {
      this.reassignHost();
    }
    this.broadcastSnapshot();
  }

  private handleInput(socketId: string, input: PlayerInputState): void {
    if (this.phase !== 'PLAYING' || !this.activeEngine) return;
    const playerId = this.socketToPlayer.get(socketId);
    if (!playerId) return;
    this.activeEngine.setPlayerInput(playerId, input);
  }

  private createActiveEngine(list: RoomPlayer[]): ServerGameInstance {
    switch (this.selectedGameId) {
      case 'osos-hielo':
        return new OsosHieloEngine(list, this.config.durationSeconds);
      case 'pinball-porteria':
        return new PinballPorteriaEngine(list, this.config.durationSeconds);
      case 'pang-vaquero':
        return new PangVaqueroEngine(list, this.config.durationSeconds);
      case 'arana-lienzo':
        return new AranaLienzoEngine(list, this.config.durationSeconds);
      case 'flappy-coop':
        return new FlappyCoopEngine(list, this.config.durationSeconds);
      case 'cuadro-boom':
      default:
        return new CuadroBoomEngine(list, this.config.durationSeconds);
    }
  }

  private startRound(): void {
    const list = Array.from(this.players.values());
    this.activeEngine = this.createActiveEngine(list);
    this.summary = null;
    this.phase = 'COUNTDOWN';
    this.countdownRemaining = COUNTDOWN_SECONDS;
    this.countdownAccumulator = 0;
    this.lastTickTime = Date.now();
    this.broadcastSnapshot();
  }

  private isHost(socketId: string): boolean {
    const playerId = this.socketToPlayer.get(socketId);
    return Boolean(playerId && playerId === this.hostId);
  }

  private findFreeSlot(): number {
    const used = new Set(Array.from(this.players.values()).map((p) => p.slotIndex));
    for (let i = 0; i < 4; i++) {
      if (!used.has(i)) return i;
    }
    return -1;
  }

  private reassignHost(): void {
    for (const p of this.players.values()) {
      if (!p.isBot && p.connected) {
        this.hostId = p.id;
        return;
      }
    }
    this.hostId = null;
  }

  private buildSnapshot(): RoomSnapshot {
    return {
      roomCode: this.roomCode,
      hostId: this.hostId,
      selectedGameId: this.selectedGameId,
      phase: this.phase,
      countdownRemaining: this.countdownRemaining,
      config: { ...this.config },
      players: Array.from(this.players.values()).sort((a, b) => a.slotIndex - b.slotIndex),
      gameState: this.activeEngine ? this.activeEngine.getState() : null,
      summary: this.summary,
      serverTime: Date.now(),
    };
  }

  private broadcastSnapshot(): void {
    this.transport.broadcast({
      type: 'room_snapshot',
      snapshot: this.buildSnapshot(),
    });
  }
}
