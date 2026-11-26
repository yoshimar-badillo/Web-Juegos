import {
  BotDifficulty,
  FlappyCoopState,
  FlappyEvent,
  FlappyPipeState,
  FlappyPlayerState,
  PlayerInputState,
  RoomPlayer,
  RoundRankingEntry,
} from '../protocol.ts';

const WORLD_W = 14;
const WORLD_H = 9;
const BIRD_X = 3.2;
const BIRD_RADIUS = 0.28;
const SCROLL_SPEED = 3.7;
const GRAVITY = 17.5;
const FLAP_VY = -6.1;
const PIPE_SPACING = 5.0;
const PIPE_WIDTH = 0.85;
const GAP_HEIGHT = 2.75;
const RESPAWN_SECONDS = 1.6;

export class FlappyCoopEngine {
  private state: FlappyCoopState;
  private inputs = new Map<string, PlayerInputState>();
  private lastActionSeq = new Map<string, number>();
  private prevUpHeld = new Map<string, boolean>();
  private botDifficulties = new Map<string, BotDifficulty>();
  private pipeCounter = 0;
  private eventCounter = 0;

  constructor(players: RoomPlayer[], durationSeconds: number) {
    const birds: FlappyPlayerState[] = players
      .slice()
      .sort((a, b) => a.slotIndex - b.slotIndex)
      .map((p, idx) => {
        if (p.isBot) {
          this.botDifficulties.set(p.id, p.botDifficulty);
        }
        return {
          id: p.id,
          slotIndex: p.slotIndex,
          name: p.name,
          avatarId: p.avatarId,
          isBot: p.isBot,
          y: 3.4 + idx * 0.65,
          vy: 0,
          alive: true,
          respawnTimer: 0,
          invulnTimer: 1.5,
          score: 0,
          pipesCleared: 0,
          switchesHit: 0,
        };
      });

    this.state = {
      gameId: 'flappy-coop',
      worldWidth: WORLD_W,
      worldHeight: WORLD_H,
      birdX: BIRD_X,
      durationSeconds,
      timeRemaining: durationSeconds,
      teamSyncCount: 0,
      players: birds,
      pipes: [],
      recentEvents: [],
      tick: 0,
    };

    // Pre-seed 3 pipes ahead
    this.spawnPipe(WORLD_W - 1.5);
    this.spawnPipe(WORLD_W - 1.5 + PIPE_SPACING);
    this.spawnPipe(WORLD_W - 1.5 + PIPE_SPACING * 2);
  }

  private spawnPipe(x: number): void {
    this.pipeCounter += 1;
    const gapY = 2.4 + Math.random() * (WORLD_H - 4.8);
    const hasGate = this.pipeCounter % 2 === 0;
    const switchY = Math.max(1.6, Math.min(WORLD_H - 1.6, gapY + (Math.random() - 0.5) * 2.4));
    const slotChoices = this.state.players.map((p) => p.slotIndex);
    const switchColorSlot =
      slotChoices.length > 0
        ? slotChoices[this.pipeCounter % slotChoices.length]
        : 0;

    const pipe: FlappyPipeState = {
      id: `fp_${this.pipeCounter}`,
      x,
      gapY,
      gapHeight: GAP_HEIGHT,
      hasGate,
      gateOpen: !hasGate,
      switchX: x - 1.75,
      switchY,
      switchColorSlot,
      passedBy: [],
    };
    this.state.pipes.push(pipe);
  }

  public setPlayerInput(playerId: string, input: PlayerInputState): void {
    const prevSeq = this.lastActionSeq.get(playerId) ?? -1;
    const upHeld = input.dy < -0.5;
    const wasUpHeld = this.prevUpHeld.get(playerId) ?? false;
    this.prevUpHeld.set(playerId, upHeld);

    const prev = this.inputs.get(playerId);
    const triggerFlap =
      (Boolean(input.actionPressed) && (input.seq > prevSeq || !prev?.actionPressed)) ||
      (upHeld && !wasUpHeld);

    this.lastActionSeq.set(playerId, input.seq);
    this.inputs.set(playerId, {
      dx: 0,
      dy: input.dy,
      actionPressed: triggerFlap,
      seq: input.seq,
    });
  }

  public step(dt: number): boolean {
    if (this.state.timeRemaining <= 0) return true;

    this.state.tick += 1;
    this.state.recentEvents = [];
    this.state.timeRemaining = Math.max(0, this.state.timeRemaining - dt);

    // Scroll pipes
    for (const pipe of this.state.pipes) {
      pipe.x -= SCROLL_SPEED * dt;
      pipe.switchX -= SCROLL_SPEED * dt;
    }

    // Recycle off-screen pipes
    while (this.state.pipes.length > 0 && this.state.pipes[0].x < -PIPE_WIDTH) {
      this.state.pipes.shift();
      const lastX = this.state.pipes[this.state.pipes.length - 1]?.x ?? WORLD_W;
      this.spawnPipe(Math.max(WORLD_W + 1, lastX + PIPE_SPACING));
    }

    // Update birds
    for (const bird of this.state.players) {
      if (!bird.alive) {
        bird.respawnTimer = Math.max(0, bird.respawnTimer - dt);
        if (bird.respawnTimer <= 0) {
          this.respawnBird(bird);
        }
        continue;
      }

      if (bird.invulnTimer > 0) bird.invulnTimer = Math.max(0, bird.invulnTimer - dt);

      const input = bird.isBot
        ? this.computeBotInput(bird)
        : this.inputs.get(bird.id) ?? { dx: 0, dy: 0, actionPressed: false, seq: 0 };

      if (!bird.isBot && input.actionPressed) {
        this.inputs.set(bird.id, { ...input, actionPressed: false });
      }

      if (input.actionPressed) {
        bird.vy = FLAP_VY;
        this.pushEvent({
          slotIndex: bird.slotIndex,
          x: BIRD_X,
          y: bird.y,
          points: 0,
          kind: 'flap',
        });
      }

      bird.vy += GRAVITY * dt;
      bird.y += bird.vy * dt;

      // Check floor / ceiling
      if (bird.y - BIRD_RADIUS < 0.1 || bird.y + BIRD_RADIUS > WORLD_H - 0.35) {
        this.crashBird(bird);
        continue;
      }

      // Check switch rings and pipe collisions
      for (const pipe of this.state.pipes) {
        // Switch Ring activation
        if (pipe.hasGate && !pipe.gateOpen) {
          if (Math.hypot(BIRD_X - pipe.switchX, bird.y - pipe.switchY) <= 0.68) {
            pipe.gateOpen = true;
            this.state.teamSyncCount += 1;
            bird.switchesHit += 1;
            bird.score += 30;
            for (const mate of this.state.players) {
              if (mate.id !== bird.id && mate.alive) {
                mate.score += 15;
              }
            }
            this.pushEvent({
              slotIndex: bird.slotIndex,
              x: pipe.switchX,
              y: pipe.switchY,
              points: 30,
              kind: 'switch',
            });
          }
        }

        // Pipe horizontal overlap
        const pipeLeft = pipe.x - PIPE_WIDTH / 2;
        const pipeRight = pipe.x + PIPE_WIDTH / 2;
        if (BIRD_X + BIRD_RADIUS > pipeLeft && BIRD_X - BIRD_RADIUS < pipeRight) {
          const gapTop = pipe.gapY - pipe.gapHeight / 2;
          const gapBottom = pipe.gapY + pipe.gapHeight / 2;
          const hitsTube = bird.y - BIRD_RADIUS < gapTop || bird.y + BIRD_RADIUS > gapBottom;
          const hitsClosedGate = pipe.hasGate && !pipe.gateOpen;

          if ((hitsTube || hitsClosedGate) && bird.invulnTimer <= 0) {
            this.crashBird(bird);
            break;
          }
        }

        // Scoring when clearing pipe
        if (pipe.x + PIPE_WIDTH / 2 < BIRD_X - BIRD_RADIUS && !pipe.passedBy.includes(bird.id)) {
          pipe.passedBy.push(bird.id);
          bird.pipesCleared += 1;
          bird.score += 20;
          this.pushEvent({
            slotIndex: bird.slotIndex,
            x: BIRD_X,
            y: bird.y,
            points: 20,
            kind: 'pipe',
          });
        }
      }
    }

    return this.state.timeRemaining <= 0;
  }

  private crashBird(bird: FlappyPlayerState): void {
    bird.alive = false;
    bird.respawnTimer = RESPAWN_SECONDS;
    bird.score = Math.max(0, bird.score - 20);
    bird.vy = 0;
    this.pushEvent({
      slotIndex: bird.slotIndex,
      x: BIRD_X,
      y: bird.y,
      points: -20,
      kind: 'crash',
    });
  }

  private respawnBird(bird: FlappyPlayerState): void {
    const nextPipe = this.state.pipes.find((p) => p.x + PIPE_WIDTH / 2 >= BIRD_X);
    bird.y = nextPipe ? nextPipe.gapY : WORLD_H / 2;
    bird.vy = -1.5;
    bird.alive = true;
    bird.invulnTimer = 1.6;
  }

  private computeBotInput(bird: FlappyPlayerState): PlayerInputState {
    const difficulty = this.botDifficulties.get(bird.id) ?? 'normal';
    const nextPipe = this.state.pipes.find((p) => p.x + PIPE_WIDTH / 2 >= BIRD_X - 0.2);
    let targetY = WORLD_H / 2;

    if (nextPipe) {
      if (nextPipe.hasGate && !nextPipe.gateOpen && nextPipe.switchX > BIRD_X - 0.2) {
        targetY = nextPipe.switchY;
      } else {
        targetY = nextPipe.gapY;
      }
    }

    const tolerance = difficulty === 'hard' ? 0.12 : difficulty === 'normal' ? 0.24 : 0.4;
    const shouldFlap = bird.y > targetY + tolerance && bird.vy > -1.0;

    return { dx: 0, dy: 0, actionPressed: shouldFlap, seq: this.state.tick };
  }

  private pushEvent(ev: Omit<FlappyEvent, 'id'>): void {
    this.eventCounter += 1;
    this.state.recentEvents.push({
      id: `flev_${this.state.tick}_${this.eventCounter}`,
      ...ev,
    });
  }

  public getState(): FlappyCoopState {
    return this.state;
  }

  public getRankings(): RoundRankingEntry[] {
    return this.state.players
      .slice()
      .sort((a, b) => b.score - a.score)
      .map((p) => ({
        playerId: p.id,
        slotIndex: p.slotIndex,
        name: p.name,
        avatarId: p.avatarId,
        isBot: p.isBot,
        score: p.score,
        statPrimary: `${p.pipesCleared} tuberías superadas`,
        statSecondary: `${p.switchesHit} anillos Sync activados`,
      }));
  }
}
