import {
  BotDifficulty,
  PinballBallState,
  PinballBumperState,
  PinballCarState,
  PinballEvent,
  PinballPorteriaState,
  PlayerInputState,
  RoomPlayer,
  RoundRankingEntry,
} from '../protocol.ts';

const ARENA_HALF = 5.0;
const GOAL_HALF_WIDTH = 3.15;
const CAR_HALF_LEN = 0.85;
const CAR_THICKNESS = 0.28;
const CAR_WALL_OFFSET = 4.58; // Distance from center along goal axis
const CAR_SPEED = 8.8;
const PULSE_DURATION = 0.2;
const PULSE_COOLDOWN = 1.1;
const BALL_RADIUS = 0.3;
const GOLDEN_BALL_RADIUS = 0.34;
const MIN_BALL_SPEED = 4.6;
const MAX_BALL_SPEED = 9.4;

export class PinballPorteriaEngine {
  private state: PinballPorteriaState;
  private inputs = new Map<string, PlayerInputState>();
  private lastActionSeq = new Map<string, number>();
  private botDifficulties = new Map<string, BotDifficulty>();
  private eventCounter = 0;
  private ballCounter = 0;
  private goldenSpawnTimer = 14.0;

  constructor(players: RoomPlayer[], durationSeconds: number) {
    const activeSlots: number[] = [];
    const cars: PinballCarState[] = players
      .slice()
      .sort((a, b) => a.slotIndex - b.slotIndex)
      .map((p) => {
        activeSlots.push(p.slotIndex);
        if (p.isBot) {
          this.botDifficulties.set(p.id, p.botDifficulty);
        }
        return {
          id: p.id,
          slotIndex: p.slotIndex,
          name: p.name,
          avatarId: p.avatarId,
          isBot: p.isBot,
          pos: 0,
          vel: 0,
          pulseTimer: 0,
          pulseCooldown: 0,
          score: 100, // Starting buffer so scores stay engaging
          goalsScored: 0,
          goalsConceded: 0,
          saves: 0,
        };
      });

    const bumpers: PinballBumperState[] = [
      { id: 'bmp_0', x: -1.7, y: -1.7, radius: 0.48, hitFlash: 0 },
      { id: 'bmp_1', x: 1.7, y: -1.7, radius: 0.48, hitFlash: 0 },
      { id: 'bmp_2', x: 1.7, y: 1.7, radius: 0.48, hitFlash: 0 },
      { id: 'bmp_3', x: -1.7, y: 1.7, radius: 0.48, hitFlash: 0 },
    ];

    this.state = {
      gameId: 'pinball-porteria',
      arenaHalfSize: ARENA_HALF,
      goalHalfWidth: GOAL_HALF_WIDTH,
      durationSeconds,
      timeRemaining: durationSeconds,
      activeSlots,
      players: cars,
      balls: [this.createBall(false), this.createBall(false)],
      bumpers,
      recentEvents: [],
      tick: 0,
    };
  }

  private createBall(isGolden: boolean): PinballBallState {
    this.ballCounter += 1;
    const angle = Math.random() * Math.PI * 2;
    const speed = isGolden ? 6.2 : 5.2;
    return {
      id: `ball_${this.ballCounter}`,
      x: (Math.random() - 0.5) * 0.8,
      y: (Math.random() - 0.5) * 0.8,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: isGolden ? GOLDEN_BALL_RADIUS : BALL_RADIUS,
      isGolden,
      lastTouchSlot: null,
    };
  }

  public setPlayerInput(playerId: string, input: PlayerInputState): void {
    const prevSeq = this.lastActionSeq.get(playerId) ?? -1;
    const clampedDx = Math.max(-1, Math.min(1, Number.isFinite(input.dx) ? input.dx : 0));
    const clampedDy = Math.max(-1, Math.min(1, Number.isFinite(input.dy) ? input.dy : 0));
    const prev = this.inputs.get(playerId);
    const triggerAction =
      Boolean(input.actionPressed) && (input.seq > prevSeq || !prev?.actionPressed);

    this.lastActionSeq.set(playerId, input.seq);
    this.inputs.set(playerId, {
      dx: clampedDx,
      dy: clampedDy,
      actionPressed: triggerAction,
      seq: input.seq,
    });
  }

  public step(dt: number): boolean {
    if (this.state.timeRemaining <= 0) return true;

    this.state.tick += 1;
    this.state.recentEvents = [];
    this.state.timeRemaining = Math.max(0, this.state.timeRemaining - dt);

    // Decay bumper flashes
    for (const b of this.state.bumpers) {
      if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt);
    }

    // Periodically ensure a 3rd golden ball joins during middle/late game
    this.goldenSpawnTimer -= dt;
    if (this.goldenSpawnTimer <= 0) {
      this.goldenSpawnTimer = 18.0;
      if (this.state.balls.length < 3) {
        this.state.balls.push(this.createBall(true));
      }
    }

    // Update cars
    const maxPos = GOAL_HALF_WIDTH - CAR_HALF_LEN;
    for (const car of this.state.players) {
      if (car.pulseTimer > 0) car.pulseTimer = Math.max(0, car.pulseTimer - dt);
      if (car.pulseCooldown > 0) car.pulseCooldown = Math.max(0, car.pulseCooldown - dt);

      const input = car.isBot
        ? this.computeBotInput(car)
        : this.inputs.get(car.id) ?? { dx: 0, dy: 0, actionPressed: false, seq: 0 };

      if (!car.isBot && input.actionPressed) {
        this.inputs.set(car.id, { ...input, actionPressed: false });
      }

      // Slot 0 (Top) & 2 (Bottom) move horizontally (dx)
      // Slot 1 (Right) & 3 (Left) move vertically (dy)
      const isHorizontalWall = car.slotIndex === 0 || car.slotIndex === 2;
      const moveAxis = isHorizontalWall ? input.dx : input.dy;
      car.vel = moveAxis * CAR_SPEED;
      car.pos = Math.max(-maxPos, Math.min(maxPos, car.pos + car.vel * dt));

      if (input.actionPressed && car.pulseCooldown <= 0) {
        car.pulseTimer = PULSE_DURATION;
        car.pulseCooldown = PULSE_COOLDOWN;
        this.pushEvent({
          slotIndex: car.slotIndex,
          x: this.getCarWorldPos(car).x,
          y: this.getCarWorldPos(car).y,
          points: 0,
          kind: 'pulse',
        });
      }
    }

    // Sub-step ball physics for crisp collision stability
    const subSteps = 2;
    const subDt = dt / subSteps;
    for (let s = 0; s < subSteps; s++) {
      this.stepBalls(subDt);
    }

    if (this.state.timeRemaining <= 0) {
      return true;
    }
    return false;
  }

  private getCarWorldPos(car: PinballCarState): {
    x: number;
    y: number;
    w: number;
    h: number;
  } {
    const pulseShift = car.pulseTimer > 0 ? 0.25 : 0;
    switch (car.slotIndex) {
      case 0: // Top
        return { x: car.pos, y: -CAR_WALL_OFFSET + pulseShift, w: CAR_HALF_LEN * 2, h: CAR_THICKNESS * 2 };
      case 1: // Right
        return { x: CAR_WALL_OFFSET - pulseShift, y: car.pos, w: CAR_THICKNESS * 2, h: CAR_HALF_LEN * 2 };
      case 2: // Bottom
        return { x: car.pos, y: CAR_WALL_OFFSET - pulseShift, w: CAR_HALF_LEN * 2, h: CAR_THICKNESS * 2 };
      default: // 3: Left
        return { x: -CAR_WALL_OFFSET + pulseShift, y: car.pos, w: CAR_THICKNESS * 2, h: CAR_HALF_LEN * 2 };
    }
  }

  private stepBalls(dt: number): void {
    for (let bIdx = this.state.balls.length - 1; bIdx >= 0; bIdx--) {
      const ball = this.state.balls[bIdx];
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;

      // Keep speed within lively bounds
      const speed = Math.hypot(ball.vx, ball.vy);
      if (speed > 0.001) {
        const clamped = Math.max(MIN_BALL_SPEED, Math.min(MAX_BALL_SPEED, speed));
        ball.vx = (ball.vx / speed) * clamped;
        ball.vy = (ball.vy / speed) * clamped;
      }

      // Collide with center bumpers
      for (const bmp of this.state.bumpers) {
        const dx = ball.x - bmp.x;
        const dy = ball.y - bmp.y;
        const dist = Math.hypot(dx, dy);
        const minDist = ball.radius + bmp.radius;
        if (dist > 0.001 && dist < minDist) {
          const nx = dx / dist;
          const ny = dy / dist;
          ball.x = bmp.x + nx * minDist;
          ball.y = bmp.y + ny * minDist;
          const dot = ball.vx * nx + ball.vy * ny;
          if (dot < 0) {
            ball.vx -= 2 * dot * nx;
            ball.vy -= 2 * dot * ny;
            ball.vx *= 1.14;
            ball.vy *= 1.14;
          }
          bmp.hitFlash = 0.25;
          this.pushEvent({
            slotIndex: ball.lastTouchSlot ?? 0,
            x: bmp.x,
            y: bmp.y,
            points: 0,
            kind: 'bumper',
          });
        }
      }

      // Collide with player cars
      for (const car of this.state.players) {
        const rect = this.getCarWorldPos(car);
        const halfW = rect.w / 2;
        const halfH = rect.h / 2;
        const closestX = Math.max(rect.x - halfW, Math.min(ball.x, rect.x + halfW));
        const closestY = Math.max(rect.y - halfH, Math.min(ball.y, rect.y + halfH));
        const dx = ball.x - closestX;
        const dy = ball.y - closestY;
        const distSq = dx * dx + dy * dy;

        if (distSq < ball.radius * ball.radius) {
          const dist = Math.sqrt(distSq) || 0.001;
          const nx = dx / dist;
          const ny = dy / dist;
          ball.x = closestX + nx * ball.radius;
          ball.y = closestY + ny * ball.radius;

          const dot = ball.vx * nx + ball.vy * ny;
          if (dot < 0) {
            ball.vx -= 2 * dot * nx;
            ball.vy -= 2 * dot * ny;
          }

          // Impart car english/velocity + pulse boost
          if (car.slotIndex === 0 || car.slotIndex === 2) {
            ball.vx += car.vel * 0.28;
          } else {
            ball.vy += car.vel * 0.28;
          }

          if (car.pulseTimer > 0) {
            const inwardX = car.slotIndex === 1 ? -1 : car.slotIndex === 3 ? 1 : 0;
            const inwardY = car.slotIndex === 0 ? 1 : car.slotIndex === 2 ? -1 : 0;
            ball.vx += inwardX * 3.8;
            ball.vy += inwardY * 3.8;
          }

          if (ball.lastTouchSlot !== car.slotIndex) {
            car.saves += 1;
            car.score += 5;
          }
          ball.lastTouchSlot = car.slotIndex;
        }
      }

      // Check outer walls and goals:
      // Top (slot 0), Right (slot 1), Bottom (slot 2), Left (slot 3)
      const limit = ARENA_HALF - ball.radius;
      let scoredSlot: number | null = null;

      if (ball.y < -limit) {
        if (Math.abs(ball.x) < GOAL_HALF_WIDTH && this.state.activeSlots.includes(0)) {
          if (ball.y < -ARENA_HALF - ball.radius) scoredSlot = 0;
        } else {
          ball.y = -limit;
          ball.vy = Math.abs(ball.vy);
        }
      } else if (ball.y > limit) {
        if (Math.abs(ball.x) < GOAL_HALF_WIDTH && this.state.activeSlots.includes(2)) {
          if (ball.y > ARENA_HALF + ball.radius) scoredSlot = 2;
        } else {
          ball.y = limit;
          ball.vy = -Math.abs(ball.vy);
        }
      }

      if (ball.x > limit) {
        if (Math.abs(ball.y) < GOAL_HALF_WIDTH && this.state.activeSlots.includes(1)) {
          if (ball.x > ARENA_HALF + ball.radius) scoredSlot = 1;
        } else {
          ball.x = limit;
          ball.vx = -Math.abs(ball.vx);
        }
      } else if (ball.x < -limit) {
        if (Math.abs(ball.y) < GOAL_HALF_WIDTH && this.state.activeSlots.includes(3)) {
          if (ball.x < -ARENA_HALF - ball.radius) scoredSlot = 3;
        } else {
          ball.x = -limit;
          ball.vx = Math.abs(ball.vx);
        }
      }

      if (scoredSlot !== null) {
        this.handleGoal(scoredSlot, ball);
        // Respawn ball at center
        const replacement = this.createBall(ball.isGolden);
        this.state.balls[bIdx] = replacement;
      }
    }
  }

  private handleGoal(victimSlot: number, ball: PinballBallState): void {
    const mult = ball.isGolden ? 2 : 1;
    const victim = this.state.players.find((p) => p.slotIndex === victimSlot);
    if (victim) {
      victim.goalsConceded += 1;
      victim.score = Math.max(0, victim.score - 15 * mult);
    }

    let scorerSlot = victimSlot;
    if (ball.lastTouchSlot !== null && ball.lastTouchSlot !== victimSlot) {
      const attacker = this.state.players.find((p) => p.slotIndex === ball.lastTouchSlot);
      if (attacker) {
        attacker.goalsScored += 1;
        attacker.score += 35 * mult;
        scorerSlot = attacker.slotIndex;
      }
    }

    this.pushEvent({
      slotIndex: scorerSlot,
      x: Math.max(-3.5, Math.min(3.5, ball.x)),
      y: Math.max(-3.5, Math.min(3.5, ball.y)),
      points: scorerSlot !== victimSlot ? 35 * mult : -15 * mult,
      kind: 'goal',
    });
  }

  private computeBotInput(car: PinballCarState): PlayerInputState {
    const difficulty = this.botDifficulties.get(car.id) ?? 'normal';
    const isHorizontal = car.slotIndex === 0 || car.slotIndex === 2;

    // Pick most dangerous ball heading toward this car's wall
    let targetCoord = 0;
    let bestThreat = -1;
    let closestBallDist = 99;

    for (const ball of this.state.balls) {
      const distToWall =
        car.slotIndex === 0
          ? ball.y + CAR_WALL_OFFSET
          : car.slotIndex === 2
            ? CAR_WALL_OFFSET - ball.y
            : car.slotIndex === 1
              ? CAR_WALL_OFFSET - ball.x
              : ball.x + CAR_WALL_OFFSET;

      const movingToward =
        (car.slotIndex === 0 && ball.vy < 0) ||
        (car.slotIndex === 2 && ball.vy > 0) ||
        (car.slotIndex === 1 && ball.vx > 0) ||
        (car.slotIndex === 3 && ball.vx < 0);

      const threat = (movingToward ? 10 : 2) / Math.max(0.4, distToWall);
      if (threat > bestThreat) {
        bestThreat = threat;
        // Slight lead prediction for normal/hard bots
        const leadFactor = difficulty === 'hard' ? 0.14 : difficulty === 'normal' ? 0.07 : 0;
        targetCoord = isHorizontal
          ? ball.x + ball.vx * leadFactor
          : ball.y + ball.vy * leadFactor;
      }

      const rect = this.getCarWorldPos(car);
      const d = Math.hypot(ball.x - rect.x, ball.y - rect.y);
      if (d < closestBallDist) closestBallDist = d;
    }

    const diff = targetCoord - car.pos;
    const deadzone = difficulty === 'easy' ? 0.35 : 0.12;
    const axisDir = Math.abs(diff) > deadzone ? Math.sign(diff) : 0;

    const shouldPulse =
      difficulty !== 'easy' && car.pulseCooldown <= 0 && closestBallDist < 1.25;

    return {
      dx: isHorizontal ? axisDir : 0,
      dy: isHorizontal ? 0 : axisDir,
      actionPressed: shouldPulse,
      seq: this.state.tick,
    };
  }

  private pushEvent(ev: Omit<PinballEvent, 'id'>): void {
    this.eventCounter += 1;
    this.state.recentEvents.push({
      id: `pev_${this.state.tick}_${this.eventCounter}`,
      ...ev,
    });
  }

  public getState(): PinballPorteriaState {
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
        statPrimary: `${p.goalsScored} goles anotados`,
        statSecondary: `${p.saves} bloqueos · ${p.goalsConceded} recibidos`,
      }));
  }
}
