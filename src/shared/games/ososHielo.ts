import {
  BotDifficulty,
  IceBearState,
  IceEvent,
  IcePickup,
  IcePickupKind,
  OsosHieloState,
  PlayerInputState,
  RoomPlayer,
  RoundRankingEntry,
} from '../protocol.ts';

const MAX_ARENA_RADIUS = 4.35;
const MIN_ARENA_RADIUS = 2.35;
const BASE_BEAR_RADIUS = 0.42;
const GIANT_BEAR_RADIUS = 0.56;
const ICE_ACCEL = 14.5;
const ICE_FRICTION = 2.3;
const DASH_IMPULSE = 6.2;
const DASH_DURATION = 0.24;
const DASH_COOLDOWN = 1.35;
const RESPAWN_SECONDS = 2.0;
const INVULN_SECONDS = 1.4;
const PICKUP_INTERVAL = 7.5;

const SPAWN_POSITIONS: Array<{ x: number; y: number }> = [
  { x: -1.8, y: -1.8 },
  { x: 1.8, y: -1.8 },
  { x: -1.8, y: 1.8 },
  { x: 1.8, y: 1.8 },
];

export class OsosHieloEngine {
  private state: OsosHieloState;
  private inputs = new Map<string, PlayerInputState>();
  private lastActionSeq = new Map<string, number>();
  private botDifficulties = new Map<string, BotDifficulty>();
  private lastHitBy = new Map<string, { attackerId: string; timestamp: number }>();
  private survivalAccumulator = new Map<string, number>();
  private pickupTimer = 4.0;
  private eventCounter = 0;
  private shrinkStepsTriggered = 0;

  constructor(players: RoomPlayer[], durationSeconds: number) {
    const bears: IceBearState[] = players
      .slice()
      .sort((a, b) => a.slotIndex - b.slotIndex)
      .map((p) => {
        const spawn = SPAWN_POSITIONS[p.slotIndex % SPAWN_POSITIONS.length];
        if (p.isBot) {
          this.botDifficulties.set(p.id, p.botDifficulty);
        }
        return {
          id: p.id,
          slotIndex: p.slotIndex,
          name: p.name,
          avatarId: p.avatarId,
          isBot: p.isBot,
          x: spawn.x,
          y: spawn.y,
          vx: 0,
          vy: 0,
          facingX: -Math.sign(spawn.x) || 1,
          facingY: 0,
          radius: BASE_BEAR_RADIUS,
          score: 0,
          knockouts: 0,
          falls: 0,
          alive: true,
          respawnTimer: 0,
          invulnTimer: INVULN_SECONDS,
          dashTimer: 0,
          dashCooldown: 0,
          giantTimer: 0,
          heldPowerUp: null,
        };
      });

    this.state = {
      gameId: 'osos-hielo',
      durationSeconds,
      timeRemaining: durationSeconds,
      arenaRadius: MAX_ARENA_RADIUS,
      maxArenaRadius: MAX_ARENA_RADIUS,
      shrinkWarning: false,
      players: bears,
      pickups: [],
      recentEvents: [],
      tick: 0,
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

    // Progressive shrinking of the iceberg
    const elapsed = this.state.durationSeconds - this.state.timeRemaining;
    const shrinkPhase = Math.floor(elapsed / 14);
    const targetRadius = Math.max(
      MIN_ARENA_RADIUS,
      MAX_ARENA_RADIUS - shrinkPhase * 0.55
    );
    const timeToNextShrink = 14 - (elapsed % 14);
    this.state.shrinkWarning =
      targetRadius > MIN_ARENA_RADIUS && timeToNextShrink <= 3.0;

    if (shrinkPhase > this.shrinkStepsTriggered) {
      this.shrinkStepsTriggered = shrinkPhase;
      this.pushEvent({
        slotIndex: 0,
        x: 0,
        y: 0,
        points: 0,
        kind: 'shrink',
      });
    }
    if (this.state.arenaRadius > targetRadius) {
      this.state.arenaRadius = Math.max(
        targetRadius,
        this.state.arenaRadius - dt * 0.45
      );
    }

    // Spawn pickups
    this.pickupTimer -= dt;
    if (this.pickupTimer <= 0) {
      this.pickupTimer = PICKUP_INTERVAL;
      if (this.state.pickups.length < 2) {
        this.spawnPickup();
      }
    }

    // Update bears
    for (const bear of this.state.players) {
      if (!bear.alive) {
        bear.respawnTimer = Math.max(0, bear.respawnTimer - dt);
        if (bear.respawnTimer <= 0) {
          this.respawnBear(bear);
        }
        continue;
      }

      if (bear.invulnTimer > 0) bear.invulnTimer = Math.max(0, bear.invulnTimer - dt);
      if (bear.dashTimer > 0) bear.dashTimer = Math.max(0, bear.dashTimer - dt);
      if (bear.dashCooldown > 0) bear.dashCooldown = Math.max(0, bear.dashCooldown - dt);
      if (bear.giantTimer > 0) {
        bear.giantTimer = Math.max(0, bear.giantTimer - dt);
        bear.radius = bear.giantTimer > 0 ? GIANT_BEAR_RADIUS : BASE_BEAR_RADIUS;
      }

      // Steady survival points (+4 pts every 1.0s alive on ice)
      const acc = (this.survivalAccumulator.get(bear.id) ?? 0) + dt;
      if (acc >= 1.0) {
        bear.score += 4;
        this.survivalAccumulator.set(bear.id, acc - 1.0);
      } else {
        this.survivalAccumulator.set(bear.id, acc);
      }

      const input = bear.isBot
        ? this.computeBotInput(bear)
        : this.inputs.get(bear.id) ?? { dx: 0, dy: 0, actionPressed: false, seq: 0 };

      if (!bear.isBot && input.actionPressed) {
        this.inputs.set(bear.id, { ...input, actionPressed: false });
      }

      let ix = input.dx;
      let iy = input.dy;
      const mag = Math.hypot(ix, iy);
      if (mag > 0.05) {
        ix /= mag;
        iy /= mag;
        bear.facingX = ix;
        bear.facingY = iy;
      } else {
        ix = 0;
        iy = 0;
      }

      // Action: power-up or ramming dash
      if (input.actionPressed) {
        if (bear.heldPowerUp) {
          this.activatePowerUp(bear);
        } else if (bear.dashCooldown <= 0) {
          bear.dashTimer = DASH_DURATION;
          bear.dashCooldown = DASH_COOLDOWN;
          bear.vx += bear.facingX * DASH_IMPULSE;
          bear.vy += bear.facingY * DASH_IMPULSE;
          this.pushEvent({
            slotIndex: bear.slotIndex,
            x: bear.x,
            y: bear.y,
            points: 0,
            kind: 'dash',
          });
        }
      }

      // Ice acceleration & low-friction damping
      bear.vx += ix * ICE_ACCEL * dt;
      bear.vy += iy * ICE_ACCEL * dt;
      const damping = Math.exp(-ICE_FRICTION * dt);
      bear.vx *= damping;
      bear.vy *= damping;

      // Clamp max speed
      const speed = Math.hypot(bear.vx, bear.vy);
      const maxSpeed = bear.dashTimer > 0 ? 9.5 : 5.8;
      if (speed > maxSpeed) {
        bear.vx = (bear.vx / speed) * maxSpeed;
        bear.vy = (bear.vy / speed) * maxSpeed;
      }

      bear.x += bear.vx * dt;
      bear.y += bear.vy * dt;

      // Pickup check
      for (let i = this.state.pickups.length - 1; i >= 0; i--) {
        const pk = this.state.pickups[i];
        if (Math.hypot(bear.x - pk.x, bear.y - pk.y) <= bear.radius + 0.35) {
          bear.heldPowerUp = pk.kind;
          this.state.pickups.splice(i, 1);
        }
      }

      // Check fall off the iceberg
      const distFromCenter = Math.hypot(bear.x, bear.y);
      if (distFromCenter > this.state.arenaRadius + 0.12) {
        this.handleFall(bear);
      }
    }

    // Bear-to-bear elastic collisions
    this.resolveBearCollisions();

    if (this.state.timeRemaining <= 0) {
      return true;
    }
    return false;
  }

  private resolveBearCollisions(): void {
    const bears = this.state.players;
    for (let i = 0; i < bears.length; i++) {
      for (let j = i + 1; j < bears.length; j++) {
        const a = bears[i];
        const b = bears[j];
        if (!a.alive || !b.alive) continue;

        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const minDist = a.radius + b.radius;

        if (dist > 0.0001 && dist < minDist) {
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = (minDist - dist) / 2;
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;

          // Relative velocity along normal
          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const velAlongNormal = rvx * nx + rvy * ny;

          if (velAlongNormal < 0) {
            const massA = a.giantTimer > 0 ? 1.8 : 1.0;
            const massB = b.giantTimer > 0 ? 1.8 : 1.0;
            const restitution = 1.15;
            const impulseMag =
              (-(1 + restitution) * velAlongNormal) / (1 / massA + 1 / massB);

            const bonusA = (a.dashTimer > 0 ? 3.8 : 0) + (a.giantTimer > 0 ? 1.8 : 0);
            const bonusB = (b.dashTimer > 0 ? 3.8 : 0) + (b.giantTimer > 0 ? 1.8 : 0);

            if (a.invulnTimer <= 0) {
              a.vx -= (impulseMag / massA + bonusB) * nx;
              a.vy -= (impulseMag / massA + bonusB) * ny;
              this.lastHitBy.set(a.id, { attackerId: b.id, timestamp: this.state.tick });
            }
            if (b.invulnTimer <= 0) {
              b.vx += (impulseMag / massB + bonusA) * nx;
              b.vy += (impulseMag / massB + bonusA) * ny;
              this.lastHitBy.set(b.id, { attackerId: a.id, timestamp: this.state.tick });
            }

            this.pushEvent({
              slotIndex: a.dashTimer > 0 ? a.slotIndex : b.slotIndex,
              x: (a.x + b.x) / 2,
              y: (a.y + b.y) / 2,
              points: 0,
              kind: 'hit',
            });
          }
        }
      }
    }
  }

  private activatePowerUp(bear: IceBearState): void {
    const kind = bear.heldPowerUp;
    bear.heldPowerUp = null;
    if (!kind) return;

    if (kind === 'giant') {
      bear.giantTimer = 6.5;
      bear.radius = GIANT_BEAR_RADIUS;
    } else if (kind === 'shock') {
      for (const other of this.state.players) {
        if (other.id === bear.id || !other.alive || other.invulnTimer > 0) continue;
        const dx = other.x - bear.x;
        const dy = other.y - bear.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= 3.0) {
          const nx = dist > 0.01 ? dx / dist : 1;
          const ny = dist > 0.01 ? dy / dist : 0;
          const force = 6.8 * (1 - dist / 3.4);
          other.vx += nx * force;
          other.vy += ny * force;
          this.lastHitBy.set(other.id, { attackerId: bear.id, timestamp: this.state.tick });
        }
      }
      this.pushEvent({
        slotIndex: bear.slotIndex,
        x: bear.x,
        y: bear.y,
        points: 0,
        kind: 'shock',
      });
    }
  }

  private handleFall(bear: IceBearState): void {
    bear.alive = false;
    bear.respawnTimer = RESPAWN_SECONDS;
    bear.falls += 1;
    bear.score = Math.max(0, bear.score - 20);
    bear.vx = 0;
    bear.vy = 0;
    bear.giantTimer = 0;
    bear.radius = BASE_BEAR_RADIUS;
    bear.heldPowerUp = null;

    let killerSlot = bear.slotIndex;
    const hit = this.lastHitBy.get(bear.id);
    if (hit && this.state.tick - hit.timestamp <= 80) {
      const attacker = this.state.players.find((p) => p.id === hit.attackerId);
      if (attacker) {
        attacker.score += 100;
        attacker.knockouts += 1;
        killerSlot = attacker.slotIndex;
      }
    }
    this.lastHitBy.delete(bear.id);

    this.pushEvent({
      slotIndex: killerSlot,
      x: bear.x,
      y: bear.y,
      points: killerSlot !== bear.slotIndex ? 100 : -20,
      kind: 'splash',
    });
  }

  private respawnBear(bear: IceBearState): void {
    const angle = Math.random() * Math.PI * 2;
    const dist = Math.min(1.0, this.state.arenaRadius * 0.35);
    bear.x = Math.cos(angle) * dist;
    bear.y = Math.sin(angle) * dist;
    bear.vx = 0;
    bear.vy = 0;
    bear.alive = true;
    bear.invulnTimer = INVULN_SECONDS;
  }

  private spawnPickup(): void {
    const angle = Math.random() * Math.PI * 2;
    const dist = Math.random() * (this.state.arenaRadius * 0.55);
    const kind: IcePickupKind = Math.random() < 0.5 ? 'giant' : 'shock';
    const pk: IcePickup = {
      id: `icepk_${this.state.tick}_${Math.random().toString(36).slice(2, 5)}`,
      x: Math.cos(angle) * dist,
      y: Math.sin(angle) * dist,
      kind,
    };
    this.state.pickups.push(pk);
  }

  private computeBotInput(bear: IceBearState): PlayerInputState {
    const difficulty = this.botDifficulties.get(bear.id) ?? 'normal';
    const distCenter = Math.hypot(bear.x, bear.y);
    const safeLimit = this.state.arenaRadius * 0.68;

    // 1. Urgent safety: steer back toward center if near edge or sliding outward
    const outwardSpeed =
      distCenter > 0.1
        ? (bear.vx * bear.x + bear.vy * bear.y) / distCenter
        : 0;
    if (distCenter > safeLimit || (distCenter > safeLimit * 0.7 && outwardSpeed > 1.5)) {
      return {
        dx: -bear.x,
        dy: -bear.y,
        actionPressed: false,
        seq: this.state.tick,
      };
    }

    // 2. Use shock powerup if rival nearby
    if (bear.heldPowerUp === 'shock') {
      const rivalClose = this.state.players.some(
        (o) =>
          o.id !== bear.id &&
          o.alive &&
          Math.hypot(o.x - bear.x, o.y - bear.y) < 2.2
      );
      if (rivalClose) {
        return { dx: 0, dy: 0, actionPressed: true, seq: this.state.tick };
      }
    } else if (bear.heldPowerUp === 'giant') {
      return { dx: 0, dy: 0, actionPressed: true, seq: this.state.tick };
    }

    // 3. Chase pickup if nearby
    if (this.state.pickups.length > 0 && !bear.heldPowerUp) {
      const pk = this.state.pickups[0];
      if (Math.hypot(pk.x - bear.x, pk.y - bear.y) < 2.6) {
        return {
          dx: pk.x - bear.x,
          dy: pk.y - bear.y,
          actionPressed: false,
          seq: this.state.tick,
        };
      }
    }

    // 4. Target nearest alive rival, preferring ones closer to the edge
    let target: IceBearState | null = null;
    let bestScore = -999;
    for (const other of this.state.players) {
      if (other.id === bear.id || !other.alive || other.invulnTimer > 0) continue;
      const d = Math.hypot(other.x - bear.x, other.y - bear.y);
      const edgeDanger = Math.hypot(other.x, other.y);
      const s = edgeDanger * 1.4 - d;
      if (s > bestScore) {
        bestScore = s;
        target = other;
      }
    }

    if (!target) {
      return { dx: -bear.x, dy: -bear.y, actionPressed: false, seq: this.state.tick };
    }

    const dx = target.x - bear.x;
    const dy = target.y - bear.y;
    const dist = Math.hypot(dx, dy);

    let shouldDash = false;
    if (
      difficulty !== 'easy' &&
      bear.dashCooldown <= 0 &&
      dist < 2.2 &&
      distCenter < this.state.arenaRadius * 0.65
    ) {
      shouldDash = Math.random() < (difficulty === 'hard' ? 0.3 : 0.14);
    }

    return {
      dx,
      dy,
      actionPressed: shouldDash,
      seq: this.state.tick,
    };
  }

  private pushEvent(ev: Omit<IceEvent, 'id'>): void {
    this.eventCounter += 1;
    this.state.recentEvents.push({
      id: `iev_${this.state.tick}_${this.eventCounter}`,
      ...ev,
    });
  }

  public getState(): OsosHieloState {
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
        statPrimary: `${p.knockouts} expulsiones`,
        statSecondary: `${p.falls} caídas al agua`,
      }));
  }
}
