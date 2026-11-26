import {
  BotDifficulty,
  PangBallState,
  PangEvent,
  PangHarpoonState,
  PangPickupKind,
  PangPickupState,
  PangPlatform,
  PangPlayerState,
  PangVaqueroState,
  PlayerInputState,
  RoomPlayer,
  RoundRankingEntry,
} from '../protocol.ts';

const WORLD_W = 12;
const WORLD_H = 8;
const FLOOR_Y = 7.45;
const PLAYER_Y = 7.05;
const PLAYER_RADIUS = 0.34;
const PLAYER_SPEED = 5.6;
const GRAVITY = 11.5;
const HARPOON_SPEED = 14.5;
const SHOOT_COOLDOWN = 0.35;

const BALL_SPECS: Record<3 | 2 | 1 | 0, { radius: number; bounceVy: number; points: number }> = {
  3: { radius: 0.72, bounceVy: -9.8, points: 20 },
  2: { radius: 0.5, bounceVy: -8.8, points: 30 },
  1: { radius: 0.34, bounceVy: -7.7, points: 40 },
  0: { radius: 0.22, bounceVy: -6.5, points: 60 },
};

export class PangVaqueroEngine {
  private state: PangVaqueroState;
  private inputs = new Map<string, PlayerInputState>();
  private lastActionSeq = new Map<string, number>();
  private botDifficulties = new Map<string, BotDifficulty>();
  private idCounter = 0;
  private eventCounter = 0;

  constructor(players: RoomPlayer[], durationSeconds: number) {
    const count = players.length;
    const pangPlayers: PangPlayerState[] = players
      .slice()
      .sort((a, b) => a.slotIndex - b.slotIndex)
      .map((p, idx) => {
        if (p.isBot) {
          this.botDifficulties.set(p.id, p.botDifficulty);
        }
        const x = ((idx + 1) / (count + 1)) * WORLD_W;
        return {
          id: p.id,
          slotIndex: p.slotIndex,
          name: p.name,
          avatarId: p.avatarId,
          isBot: p.isBot,
          x,
          facing: x < WORLD_W / 2 ? 1 : -1,
          score: 0,
          ballsPopped: 0,
          hitsTaken: 0,
          invulnTimer: 1.5,
          hasShield: false,
          doubleShotTimer: 0,
          shootCooldown: 0,
        };
      });

    const platforms: PangPlatform[] = [
      { x: 2.2, y: 3.1, w: 1.5, h: 0.28 },
      { x: 5.25, y: 2.4, w: 1.5, h: 0.28 },
      { x: 8.3, y: 3.1, w: 1.5, h: 0.28 },
    ];

    this.state = {
      gameId: 'pang-vaquero',
      worldWidth: WORLD_W,
      worldHeight: WORLD_H,
      durationSeconds,
      timeRemaining: durationSeconds,
      platforms,
      players: pangPlayers,
      harpoons: [],
      balls: [],
      pickups: [],
      recentEvents: [],
      tick: 0,
    };

    this.spawnWave();
  }

  private spawnWave(): void {
    this.state.balls.push(this.createBall(2.6, 2.2, 2.5, -2.0, 3, 0));
    this.state.balls.push(this.createBall(9.4, 2.2, -2.5, -2.0, 3, 1));
  }

  private createBall(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: 3 | 2 | 1 | 0,
    colorIndex: number
  ): PangBallState {
    this.idCounter += 1;
    return {
      id: `pb_${this.idCounter}`,
      x,
      y,
      vx,
      vy,
      size,
      radius: BALL_SPECS[size].radius,
      colorIndex,
    };
  }

  public setPlayerInput(playerId: string, input: PlayerInputState): void {
    const prevSeq = this.lastActionSeq.get(playerId) ?? -1;
    const clampedDx = Math.max(-1, Math.min(1, Number.isFinite(input.dx) ? input.dx : 0));
    const prev = this.inputs.get(playerId);
    const triggerAction =
      Boolean(input.actionPressed) && (input.seq > prevSeq || !prev?.actionPressed);

    this.lastActionSeq.set(playerId, input.seq);
    this.inputs.set(playerId, {
      dx: clampedDx,
      dy: 0,
      actionPressed: triggerAction,
      seq: input.seq,
    });
  }

  public step(dt: number): boolean {
    if (this.state.timeRemaining <= 0) return true;

    this.state.tick += 1;
    this.state.recentEvents = [];
    this.state.timeRemaining = Math.max(0, this.state.timeRemaining - dt);

    // Ensure lively wave presence
    if (this.state.balls.length === 0) {
      this.spawnWave();
    } else if (this.state.balls.length === 1 && this.state.balls[0].size <= 1) {
      const fromLeft = Math.random() < 0.5;
      this.state.balls.push(
        this.createBall(
          fromLeft ? 1.8 : WORLD_W - 1.8,
          2.0,
          fromLeft ? 2.6 : -2.6,
          -1.5,
          2,
          Math.floor(Math.random() * 4)
        )
      );
    }

    // Update players
    for (const player of this.state.players) {
      if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - dt);
      if (player.doubleShotTimer > 0) {
        player.doubleShotTimer = Math.max(0, player.doubleShotTimer - dt);
      }
      if (player.shootCooldown > 0) {
        player.shootCooldown = Math.max(0, player.shootCooldown - dt);
      }

      const input = player.isBot
        ? this.computeBotInput(player)
        : this.inputs.get(player.id) ?? { dx: 0, dy: 0, actionPressed: false, seq: 0 };

      if (!player.isBot && input.actionPressed) {
        this.inputs.set(player.id, { ...input, actionPressed: false });
      }

      if (Math.abs(input.dx) > 0.05) {
        const dir = Math.sign(input.dx);
        player.facing = dir;
        player.x = Math.max(
          PLAYER_RADIUS + 0.1,
          Math.min(WORLD_W - PLAYER_RADIUS - 0.1, player.x + dir * PLAYER_SPEED * dt)
        );
      }

      if (input.actionPressed && player.shootCooldown <= 0) {
        const activeOwn = this.state.harpoons.filter((h) => h.ownerId === player.id).length;
        const maxAllowed = player.doubleShotTimer > 0 ? 2 : 1;
        if (activeOwn < maxAllowed) {
          this.idCounter += 1;
          const harpoon: PangHarpoonState = {
            id: `hp_${this.idCounter}`,
            ownerId: player.id,
            slotIndex: player.slotIndex,
            x: player.x,
            tipY: FLOOR_Y - 0.5,
          };
          this.state.harpoons.push(harpoon);
          player.shootCooldown = SHOOT_COOLDOWN;
          this.pushEvent({
            slotIndex: player.slotIndex,
            x: player.x,
            y: PLAYER_Y,
            points: 0,
            kind: 'shoot',
          });
        }
      }
    }

    // Move harpoons upward
    for (let i = this.state.harpoons.length - 1; i >= 0; i--) {
      const h = this.state.harpoons[i];
      h.tipY -= HARPOON_SPEED * dt;
      if (h.tipY <= 0) {
        this.state.harpoons.splice(i, 1);
      }
    }

    // Move balls & check collisions
    for (let bIdx = this.state.balls.length - 1; bIdx >= 0; bIdx--) {
      const ball = this.state.balls[bIdx];
      ball.vy += GRAVITY * dt;
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;

      if (ball.x - ball.radius < 0) {
        ball.x = ball.radius;
        ball.vx = Math.abs(ball.vx);
      } else if (ball.x + ball.radius > WORLD_W) {
        ball.x = WORLD_W - ball.radius;
        ball.vx = -Math.abs(ball.vx);
      }

      if (ball.y - ball.radius < 0) {
        ball.y = ball.radius;
        ball.vy = Math.abs(ball.vy);
      } else if (ball.y + ball.radius >= FLOOR_Y) {
        ball.y = FLOOR_Y - ball.radius;
        ball.vy = BALL_SPECS[ball.size].bounceVy;
      }

      // Bounce spheres off floating mid-air platforms
      for (const plat of this.state.platforms) {
        const closestX = Math.max(plat.x, Math.min(ball.x, plat.x + plat.w));
        const closestY = Math.max(plat.y, Math.min(ball.y, plat.y + plat.h));
        const dx = ball.x - closestX;
        const dy = ball.y - closestY;
        const distSq = dx * dx + dy * dy;
        if (distSq < ball.radius * ball.radius) {
          const dist = Math.sqrt(distSq) || 0.001;
          const nx = dx / dist;
          const ny = dy / dist;
          ball.x = closestX + nx * ball.radius;
          ball.y = closestY + ny * ball.radius;
          if (Math.abs(ny) >= Math.abs(nx)) {
            ball.vy = ny < 0 ? -Math.max(5.5, Math.abs(ball.vy)) : Math.abs(ball.vy);
          } else {
            ball.vx = nx * Math.abs(ball.vx);
          }
        }
      }

      // Check harpoon hits
      let poppedBy: PangHarpoonState | null = null;
      for (let hIdx = this.state.harpoons.length - 1; hIdx >= 0; hIdx--) {
        const h = this.state.harpoons[hIdx];
        if (
          Math.abs(ball.x - h.x) <= ball.radius + 0.14 &&
          ball.y + ball.radius >= h.tipY &&
          ball.y - ball.radius <= FLOOR_Y
        ) {
          poppedBy = h;
          this.state.harpoons.splice(hIdx, 1);
          break;
        }
      }

      if (poppedBy) {
        this.handleBallPop(bIdx, poppedBy);
        continue;
      }

      // Check player hits
      for (const player of this.state.players) {
        if (player.invulnTimer > 0) continue;
        const dist = Math.hypot(ball.x - player.x, ball.y - PLAYER_Y);
        if (dist <= ball.radius + PLAYER_RADIUS * 0.85) {
          if (player.hasShield) {
            player.hasShield = false;
            player.invulnTimer = 1.6;
          } else {
            player.hitsTaken += 1;
            player.score = Math.max(0, player.score - 25);
            player.invulnTimer = 2.0;
          }
          this.pushEvent({
            slotIndex: player.slotIndex,
            x: player.x,
            y: PLAYER_Y,
            points: -25,
            kind: 'hit',
          });
        }
      }
    }

    // Update falling pickups
    for (let i = this.state.pickups.length - 1; i >= 0; i--) {
      const pk = this.state.pickups[i];
      if (pk.y < FLOOR_Y - 0.3) {
        pk.y = Math.min(FLOOR_Y - 0.3, pk.y + 3.2 * dt);
      }
      for (const player of this.state.players) {
        if (Math.hypot(pk.x - player.x, pk.y - PLAYER_Y) <= 0.65) {
          if (pk.kind === 'double') {
            player.doubleShotTimer = 7.5;
          } else {
            player.hasShield = true;
          }
          this.state.pickups.splice(i, 1);
          this.pushEvent({
            slotIndex: player.slotIndex,
            x: player.x,
            y: PLAYER_Y,
            points: 0,
            kind: 'pickup',
          });
          break;
        }
      }
    }

    return this.state.timeRemaining <= 0;
  }

  private handleBallPop(ballIdx: number, harpoon: PangHarpoonState): void {
    const [ball] = this.state.balls.splice(ballIdx, 1);
    const spec = BALL_SPECS[ball.size];
    const owner = this.state.players.find((p) => p.id === harpoon.ownerId);
    if (owner) {
      owner.score += spec.points;
      owner.ballsPopped += 1;
    }

    this.pushEvent({
      slotIndex: harpoon.slotIndex,
      x: ball.x,
      y: ball.y,
      points: spec.points,
      kind: 'pop',
    });

    if (ball.size > 0) {
      const nextSize = (ball.size - 1) as 2 | 1 | 0;
      const splitSpeed = 2.4 + (3 - nextSize) * 0.4;
      const bounceUp = -5.4;
      this.state.balls.push(
        this.createBall(ball.x - 0.25, ball.y, -splitSpeed, bounceUp, nextSize, ball.colorIndex)
      );
      this.state.balls.push(
        this.createBall(ball.x + 0.25, ball.y, splitSpeed, bounceUp, nextSize, ball.colorIndex)
      );
    }

    // Chance to drop pickup
    if (this.state.pickups.length < 2 && Math.random() < 0.22) {
      this.idCounter += 1;
      const kind: PangPickupKind = Math.random() < 0.55 ? 'double' : 'shield';
      const pk: PangPickupState = {
        id: `pkp_${this.idCounter}`,
        x: ball.x,
        y: ball.y,
        kind,
      };
      this.state.pickups.push(pk);
    }
  }

  private computeBotInput(player: PangPlayerState): PlayerInputState {
    const difficulty = this.botDifficulties.get(player.id) ?? 'normal';
    let dx = 0;
    let actionPressed = false;

    // 1. Dodge imminent ball threat
    let threatBall: PangBallState | null = null;
    let minThreatDist = 99;
    for (const b of this.state.balls) {
      if (b.y > 4.6 && Math.abs(b.x - player.x) < b.radius + 1.1) {
        const d = Math.abs(b.x - player.x);
        if (d < minThreatDist) {
          minThreatDist = d;
          threatBall = b;
        }
      }
    }

    if (threatBall && player.invulnTimer <= 0) {
      dx = player.x >= threatBall.x ? 1 : -1;
      if (player.x < 1.0) dx = 1;
      if (player.x > WORLD_W - 1.0) dx = -1;
    } else if (this.state.pickups.length > 0 && !player.hasShield) {
      const pk = this.state.pickups[0];
      dx = Math.sign(pk.x - player.x);
    } else if (this.state.balls.length > 0) {
      // Position under nearest ball
      let bestBall = this.state.balls[0];
      let bestDist = 99;
      for (const b of this.state.balls) {
        const d = Math.abs(b.x - player.x);
        if (d < bestDist) {
          bestDist = d;
          bestBall = b;
        }
      }
      const diff = bestBall.x - player.x;
      if (Math.abs(diff) > 0.35) {
        dx = Math.sign(diff);
      }
      if (Math.abs(diff) < (difficulty === 'hard' ? 0.55 : 0.85)) {
        actionPressed = player.shootCooldown <= 0;
      }
    }

    return { dx, dy: 0, actionPressed, seq: this.state.tick };
  }

  private pushEvent(ev: Omit<PangEvent, 'id'>): void {
    this.eventCounter += 1;
    this.state.recentEvents.push({
      id: `pnev_${this.state.tick}_${this.eventCounter}`,
      ...ev,
    });
  }

  public getState(): PangVaqueroState {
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
        statPrimary: `${p.ballsPopped} esferas divididas`,
        statSecondary: `${p.hitsTaken} impactos recibidos`,
      }));
  }
}
