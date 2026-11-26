import {
  BotDifficulty,
  CuadroBoomState,
  CuadroBurstEvent,
  CuadroPickup,
  CuadroPlayerState,
  CuadroTile,
  PlayerInputState,
  PowerUpKind,
  RoomPlayer,
  RoundRankingEntry,
} from '../protocol.ts';

export const CUADRO_GRID_SIZE = 9;
const BASE_SPEED = 4.5; // tiles per second
const BOOST_MULTIPLIER = 1.45;
const DASH_SPEED = 11.5;
const DASH_DURATION = 0.16;
const DASH_COOLDOWN = 1.5;
const STUN_DURATION = 1.15;
const PICKUP_INTERVAL = 6.2;
const MAX_PICKUPS = 3;

const SPAWN_COORDS: Array<{ col: number; row: number }> = [
  { col: 1, row: 1 },
  { col: 7, row: 1 },
  { col: 1, row: 7 },
  { col: 7, row: 7 },
];

const POWERUP_KINDS: PowerUpKind[] = ['bomb', 'boots', 'bolt', 'star'];

interface BotMemory {
  targetCol: number;
  targetRow: number;
  retargetTimer: number;
}

export class CuadroBoomEngine {
  private state: CuadroBoomState;
  private inputs = new Map<string, PlayerInputState>();
  private lastActionSeq = new Map<string, number>();
  private botMemory = new Map<string, BotMemory>();
  private botDifficulties = new Map<string, BotDifficulty>();
  private pickupTimer = 3.0;
  private eventCounter = 0;

  constructor(players: RoomPlayer[], durationSeconds: number) {
    const gridSize = CUADRO_GRID_SIZE;
    const tiles: CuadroTile[] = Array.from({ length: gridSize * gridSize }, () => ({
      owner: null,
      flashTimer: 0,
      burstOwner: null,
    }));

    const gamePlayers: CuadroPlayerState[] = players
      .slice()
      .sort((a, b) => a.slotIndex - b.slotIndex)
      .map((p) => {
        const spawn = SPAWN_COORDS[p.slotIndex % SPAWN_COORDS.length];
        const idx = spawn.row * gridSize + spawn.col;
        tiles[idx].owner = p.slotIndex;
        if (p.isBot) {
          this.botDifficulties.set(p.id, p.botDifficulty);
        }
        return {
          id: p.id,
          slotIndex: p.slotIndex,
          name: p.name,
          avatarId: p.avatarId,
          isBot: p.isBot,
          x: spawn.col + 0.5,
          y: spawn.row + 0.5,
          vx: 0,
          vy: 0,
          facingX: spawn.col < 4 ? 1 : -1,
          facingY: 0,
          score: 0,
          squaresDetonated: 0,
          tilesPainted: 1,
          territoryBonus: 0,
          heldPowerUp: null,
          speedBoostTimer: 0,
          doublePointsTimer: 0,
          stunTimer: 0,
          dashCooldown: 0,
          dashTimer: 0,
        };
      });

    this.state = {
      gameId: 'cuadro-boom',
      gridSize,
      durationSeconds,
      timeRemaining: durationSeconds,
      tiles,
      players: gamePlayers,
      pickups: [],
      recentEvents: [],
      tick: 0,
    };
  }

  public setPlayerInput(playerId: string, input: PlayerInputState): void {
    const prevSeq = this.lastActionSeq.get(playerId) ?? -1;
    const clampedDx = Math.max(-1, Math.min(1, Number.isFinite(input.dx) ? input.dx : 0));
    const clampedDy = Math.max(-1, Math.min(1, Number.isFinite(input.dy) ? input.dy : 0));

    const prevInput = this.inputs.get(playerId);
    const triggerAction =
      Boolean(input.actionPressed) &&
      (input.seq > prevSeq || !prevInput?.actionPressed);

    this.lastActionSeq.set(playerId, input.seq);
    this.inputs.set(playerId, {
      dx: clampedDx,
      dy: clampedDy,
      actionPressed: triggerAction || Boolean(prevInput?.actionPressed && !input.actionPressed ? false : triggerAction),
      seq: input.seq,
    });
  }

  public step(dt: number): boolean {
    if (this.state.timeRemaining <= 0) {
      return true;
    }

    this.state.tick += 1;
    this.state.recentEvents = [];
    this.state.timeRemaining = Math.max(0, this.state.timeRemaining - dt);

    // Decay tile flash timers
    for (let i = 0; i < this.state.tiles.length; i++) {
      if (this.state.tiles[i].flashTimer > 0) {
        this.state.tiles[i].flashTimer = Math.max(0, this.state.tiles[i].flashTimer - dt);
        if (this.state.tiles[i].flashTimer === 0) {
          this.state.tiles[i].burstOwner = null;
        }
      }
    }

    // Spawn pickups periodically
    this.pickupTimer -= dt;
    if (this.pickupTimer <= 0) {
      this.pickupTimer = PICKUP_INTERVAL;
      if (this.state.pickups.length < MAX_PICKUPS) {
        this.spawnRandomPickup();
      }
    }

    // Update each player
    for (const player of this.state.players) {
      if (player.speedBoostTimer > 0) {
        player.speedBoostTimer = Math.max(0, player.speedBoostTimer - dt);
      }
      if (player.doublePointsTimer > 0) {
        player.doublePointsTimer = Math.max(0, player.doublePointsTimer - dt);
      }
      if (player.stunTimer > 0) {
        player.stunTimer = Math.max(0, player.stunTimer - dt);
      }
      if (player.dashCooldown > 0) {
        player.dashCooldown = Math.max(0, player.dashCooldown - dt);
      }

      const input = player.isBot
        ? this.computeBotInput(player, dt)
        : this.inputs.get(player.id) ?? { dx: 0, dy: 0, actionPressed: false, seq: 0 };

      // Clear one-shot action after consuming
      if (!player.isBot && input.actionPressed) {
        this.inputs.set(player.id, { ...input, actionPressed: false });
      }

      if (player.stunTimer > 0) {
        player.vx = 0;
        player.vy = 0;
        continue;
      }

      // Handle action trigger (Power-Up or Dash)
      if (input.actionPressed) {
        if (player.heldPowerUp) {
          this.activatePowerUp(player);
        } else if (player.dashCooldown <= 0 && player.dashTimer <= 0) {
          player.dashTimer = DASH_DURATION;
          player.dashCooldown = DASH_COOLDOWN;
          this.pushEvent({
            slotIndex: player.slotIndex,
            x: player.x,
            y: player.y,
            w: 1,
            h: 1,
            points: 0,
            kind: 'dash',
          });
        }
      }

      let moveX = input.dx;
      let moveY = input.dy;
      const mag = Math.hypot(moveX, moveY);
      if (mag > 0.05) {
        moveX /= mag;
        moveY /= mag;
        player.facingX = moveX;
        player.facingY = moveY;
      } else {
        moveX = 0;
        moveY = 0;
      }

      if (player.dashTimer > 0) {
        player.dashTimer = Math.max(0, player.dashTimer - dt);
        player.vx = player.facingX * DASH_SPEED;
        player.vy = player.facingY * DASH_SPEED;
      } else {
        const speed =
          BASE_SPEED * (player.speedBoostTimer > 0 ? BOOST_MULTIPLIER : 1);
        player.vx = moveX * speed;
        player.vy = moveY * speed;
      }

      const margin = 0.42;
      const maxCoord = this.state.gridSize - margin;
      player.x = Math.max(margin, Math.min(maxCoord, player.x + player.vx * dt));
      player.y = Math.max(margin, Math.min(maxCoord, player.y + player.vy * dt));

      // Paint current tile
      const col = Math.max(0, Math.min(this.state.gridSize - 1, Math.floor(player.x)));
      const row = Math.max(0, Math.min(this.state.gridSize - 1, Math.floor(player.y)));
      this.paintTile(player, col, row);

      // Collect pickup if standing on one
      this.checkPickupCollection(player, col, row);
    }

    // Soft player-to-player collision separation & dash bump
    this.resolvePlayerCollisions();

    // If round just finished, compute territory bonus
    if (this.state.timeRemaining <= 0) {
      this.finalizeTerritoryScores();
      return true;
    }

    return false;
  }

  private paintTile(player: CuadroPlayerState, col: number, row: number): void {
    const idx = row * this.state.gridSize + col;
    const tile = this.state.tiles[idx];
    if (!tile || tile.owner === player.slotIndex) {
      return;
    }

    tile.owner = player.slotIndex;
    player.tilesPainted += 1;
    this.checkSquareDetonation(player, col, row);
  }

  private checkSquareDetonation(
    player: CuadroPlayerState,
    originCol: number,
    originRow: number
  ): void {
    const N = this.state.gridSize;
    const isOwned = (c: number, r: number) =>
      c >= 0 &&
      c < N &&
      r >= 0 &&
      r < N &&
      this.state.tiles[r * N + c].owner === player.slotIndex;

    // Look for any 2x2 containing (originCol, originRow) and find the largest solid rectangle
    let bestRect: { x: number; y: number; w: number; h: number; area: number } | null = null;

    const offsets = [
      { dc: -1, dr: -1 },
      { dc: 0, dr: -1 },
      { dc: -1, dr: 0 },
      { dc: 0, dr: 0 },
    ];

    for (const off of offsets) {
      const startC = originCol + off.dc;
      const startR = originRow + off.dr;
      if (
        !isOwned(startC, startR) ||
        !isOwned(startC + 1, startR) ||
        !isOwned(startC, startR + 1) ||
        !isOwned(startC + 1, startR + 1)
      ) {
        continue;
      }

      // Expand this 2x2 maximally
      let minC = startC;
      let maxC = startC + 1;
      let minR = startR;
      let maxR = startR + 1;

      while (minC - 1 >= 0 && this.columnRangeOwned(minC - 1, minR, maxR, player.slotIndex)) {
        minC -= 1;
      }
      while (maxC + 1 < N && this.columnRangeOwned(maxC + 1, minR, maxR, player.slotIndex)) {
        maxC += 1;
      }
      while (minR - 1 >= 0 && this.rowRangeOwned(minR - 1, minC, maxC, player.slotIndex)) {
        minR -= 1;
      }
      while (maxR + 1 < N && this.rowRangeOwned(maxR + 1, minC, maxC, player.slotIndex)) {
        maxR += 1;
      }

      const w = maxC - minC + 1;
      const h = maxR - minR + 1;
      const area = w * h;
      if (!bestRect || area > bestRect.area) {
        bestRect = { x: minC, y: minR, w, h, area };
      }
    }

    if (!bestRect) return;

    const multiplier = player.doublePointsTimer > 0 ? 2 : 1;
    const points = bestRect.area * 15 * multiplier;
    player.score += points;
    player.squaresDetonated += 1;
    if (player.doublePointsTimer > 0) {
      player.doublePointsTimer = 0;
    }

    for (let r = bestRect.y; r < bestRect.y + bestRect.h; r++) {
      for (let c = bestRect.x; c < bestRect.x + bestRect.w; c++) {
        const tile = this.state.tiles[r * N + c];
        tile.owner = null;
        tile.flashTimer = 0.36;
        tile.burstOwner = player.slotIndex;
      }
    }

    this.pushEvent({
      slotIndex: player.slotIndex,
      x: bestRect.x + bestRect.w / 2,
      y: bestRect.y + bestRect.h / 2,
      w: bestRect.w,
      h: bestRect.h,
      points,
      kind: 'square',
    });
  }

  private columnRangeOwned(col: number, minR: number, maxR: number, slotIndex: number): boolean {
    for (let r = minR; r <= maxR; r++) {
      if (this.state.tiles[r * this.state.gridSize + col].owner !== slotIndex) {
        return false;
      }
    }
    return true;
  }

  private rowRangeOwned(row: number, minC: number, maxC: number, slotIndex: number): boolean {
    for (let c = minC; c <= maxC; c++) {
      if (this.state.tiles[row * this.state.gridSize + c].owner !== slotIndex) {
        return false;
      }
    }
    return true;
  }

  private spawnRandomPickup(): void {
    const N = this.state.gridSize;
    for (let attempt = 0; attempt < 15; attempt++) {
      const col = 1 + Math.floor(Math.random() * (N - 2));
      const row = 1 + Math.floor(Math.random() * (N - 2));
      const occupiedByPickup = this.state.pickups.some(
        (p) => p.col === col && p.row === row
      );
      const occupiedByPlayer = this.state.players.some(
        (p) => Math.floor(p.x) === col && Math.floor(p.y) === row
      );
      if (!occupiedByPickup && !occupiedByPlayer) {
        const kind = POWERUP_KINDS[Math.floor(Math.random() * POWERUP_KINDS.length)];
        const pickup: CuadroPickup = {
          id: `pk_${this.state.tick}_${Math.random().toString(36).slice(2, 6)}`,
          col,
          row,
          kind,
        };
        this.state.pickups.push(pickup);
        return;
      }
    }
  }

  private checkPickupCollection(player: CuadroPlayerState, col: number, row: number): void {
    const idx = this.state.pickups.findIndex((p) => p.col === col && p.row === row);
    if (idx === -1) return;
    const [pickup] = this.state.pickups.splice(idx, 1);
    player.heldPowerUp = pickup.kind;
  }

  private activatePowerUp(player: CuadroPlayerState): void {
    const kind = player.heldPowerUp;
    player.heldPowerUp = null;
    if (!kind) return;

    const col = Math.max(0, Math.min(this.state.gridSize - 1, Math.floor(player.x)));
    const row = Math.max(0, Math.min(this.state.gridSize - 1, Math.floor(player.y)));

    if (kind === 'bomb') {
      let paintedCount = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nc = col + dc;
          const nr = row + dr;
          if (nc >= 0 && nc < this.state.gridSize && nr >= 0 && nr < this.state.gridSize) {
            const tile = this.state.tiles[nr * this.state.gridSize + nc];
            if (tile.owner !== player.slotIndex) {
              tile.owner = player.slotIndex;
              paintedCount += 1;
              player.tilesPainted += 1;
            }
          }
        }
      }
      this.pushEvent({
        slotIndex: player.slotIndex,
        x: col + 0.5,
        y: row + 0.5,
        w: 3,
        h: 3,
        points: paintedCount * 5,
        kind: 'bomb',
      });
      player.score += paintedCount * 5;
      this.checkSquareDetonation(player, col, row);
    } else if (kind === 'boots') {
      player.speedBoostTimer = 5.5;
    } else if (kind === 'star') {
      player.doublePointsTimer = 8.0;
    } else if (kind === 'bolt') {
      let hitAny = 0;
      for (const other of this.state.players) {
        if (other.id === player.id) continue;
        const dist = Math.hypot(other.x - player.x, other.y - player.y);
        if (dist <= 2.8) {
          other.stunTimer = STUN_DURATION;
          const nx = dist > 0.01 ? (other.x - player.x) / dist : 1;
          const ny = dist > 0.01 ? (other.y - player.y) / dist : 0;
          other.x = Math.max(0.42, Math.min(this.state.gridSize - 0.42, other.x + nx * 0.7));
          other.y = Math.max(0.42, Math.min(this.state.gridSize - 0.42, other.y + ny * 0.7));
          hitAny += 1;
        }
      }
      this.pushEvent({
        slotIndex: player.slotIndex,
        x: player.x,
        y: player.y,
        w: 3,
        h: 3,
        points: hitAny * 20,
        kind: 'bolt',
      });
      player.score += hitAny * 20;
    }
  }

  private resolvePlayerCollisions(): void {
    const minDist = 0.68;
    for (let i = 0; i < this.state.players.length; i++) {
      for (let j = i + 1; j < this.state.players.length; j++) {
        const a = this.state.players[i];
        const b = this.state.players[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.001 && dist < minDist) {
          const overlap = (minDist - dist) / 2;
          const nx = dx / dist;
          const ny = dy / dist;
          a.x = Math.max(0.42, Math.min(this.state.gridSize - 0.42, a.x - nx * overlap));
          a.y = Math.max(0.42, Math.min(this.state.gridSize - 0.42, a.y - ny * overlap));
          b.x = Math.max(0.42, Math.min(this.state.gridSize - 0.42, b.x + nx * overlap));
          b.y = Math.max(0.42, Math.min(this.state.gridSize - 0.42, b.y + ny * overlap));

          if (a.dashTimer > 0 && b.stunTimer <= 0 && b.dashTimer <= 0) {
            b.stunTimer = 0.55;
          } else if (b.dashTimer > 0 && a.stunTimer <= 0 && a.dashTimer <= 0) {
            a.stunTimer = 0.55;
          }
        }
      }
    }
  }

  private finalizeTerritoryScores(): void {
    const counts = new Map<number, number>();
    for (const tile of this.state.tiles) {
      if (tile.owner !== null) {
        counts.set(tile.owner, (counts.get(tile.owner) ?? 0) + 1);
      }
    }
    for (const p of this.state.players) {
      const owned = counts.get(p.slotIndex) ?? 0;
      p.territoryBonus = owned * 5;
      p.score += p.territoryBonus;
    }
  }

  private computeBotInput(player: CuadroPlayerState, dt: number): PlayerInputState {
    const difficulty = this.botDifficulties.get(player.id) ?? 'normal';
    const N = this.state.gridSize;
    const curCol = Math.max(0, Math.min(N - 1, Math.floor(player.x)));
    const curRow = Math.max(0, Math.min(N - 1, Math.floor(player.y)));

    let mem = this.botMemory.get(player.id);
    if (!mem) {
      mem = { targetCol: curCol, targetRow: curRow, retargetTimer: 0 };
      this.botMemory.set(player.id, mem);
    }

    mem.retargetTimer -= dt;
    const reachedTarget = curCol === mem.targetCol && curRow === mem.targetRow;

    if (reachedTarget || mem.retargetTimer <= 0) {
      mem.retargetTimer = difficulty === 'hard' ? 0.25 : difficulty === 'normal' ? 0.45 : 0.75;
      const target = this.pickBestBotTile(player, curCol, curRow, difficulty);
      mem.targetCol = target.col;
      mem.targetRow = target.row;
    }

    const tx = mem.targetCol + 0.5;
    const ty = mem.targetRow + 0.5;
    const dx = tx - player.x;
    const dy = ty - player.y;

    let actionPressed = false;
    if (player.heldPowerUp) {
      if (player.heldPowerUp === 'bolt') {
        const nearbyRival = this.state.players.some(
          (o) => o.id !== player.id && Math.hypot(o.x - player.x, o.y - player.y) < 2.2
        );
        actionPressed = nearbyRival;
      } else {
        actionPressed = Math.random() < 0.15;
      }
    } else if (difficulty !== 'easy' && player.dashCooldown <= 0 && Math.hypot(dx, dy) > 2.4) {
      actionPressed = Math.random() < 0.06;
    }

    return { dx, dy, actionPressed, seq: this.state.tick };
  }

  private pickBestBotTile(
    player: CuadroPlayerState,
    curCol: number,
    curRow: number,
    difficulty: BotDifficulty
  ): { col: number; row: number } {
    const N = this.state.gridSize;
    let bestScore = -999;
    let bestCol = curCol;
    let bestRow = curRow;

    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const idx = r * N + c;
        const tile = this.state.tiles[idx];
        const dist = Math.abs(c - curCol) + Math.abs(r - curRow);
        if (dist === 0) continue;

        let utility = 0;
        if (tile.owner !== player.slotIndex) {
          utility += tile.owner === null ? 8 : 11; // slight preference for stealing
          // Check if painting (c, r) completes a 2x2
          if (difficulty !== 'easy' && this.wouldCompleteSquare(c, r, player.slotIndex)) {
            utility += 45;
          } else if (this.adjacentOwnedCount(c, r, player.slotIndex) >= 2) {
            utility += 16;
          }
        } else {
          utility -= 10;
        }

        if (this.state.pickups.some((p) => p.col === c && p.row === r)) {
          utility += 22;
        }

        const noise = difficulty === 'easy' ? Math.random() * 18 : Math.random() * 4;
        const score = utility - dist * 2.2 + noise;
        if (score > bestScore) {
          bestScore = score;
          bestCol = c;
          bestRow = r;
        }
      }
    }

    return { col: bestCol, row: bestRow };
  }

  private adjacentOwnedCount(col: number, row: number, slotIndex: number): number {
    const N = this.state.gridSize;
    let count = 0;
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (const [dc, dr] of dirs) {
      const nc = col + dc;
      const nr = row + dr;
      if (nc >= 0 && nc < N && nr >= 0 && nr < N) {
        if (this.state.tiles[nr * N + nc].owner === slotIndex) {
          count += 1;
        }
      }
    }
    return count;
  }

  private wouldCompleteSquare(col: number, row: number, slotIndex: number): boolean {
    const N = this.state.gridSize;
    const ownedOrTarget = (c: number, r: number) =>
      c >= 0 &&
      c < N &&
      r >= 0 &&
      r < N &&
      ((c === col && r === row) || this.state.tiles[r * N + c].owner === slotIndex);

    const offsets = [
      [-1, -1],
      [0, -1],
      [-1, 0],
      [0, 0],
    ];
    return offsets.some(
      ([dc, dr]) =>
        ownedOrTarget(col + dc, row + dr) &&
        ownedOrTarget(col + dc + 1, row + dr) &&
        ownedOrTarget(col + dc, row + dr + 1) &&
        ownedOrTarget(col + dc + 1, row + dr + 1)
    );
  }

  private pushEvent(ev: Omit<CuadroBurstEvent, 'id'>): void {
    this.eventCounter += 1;
    this.state.recentEvents.push({
      id: `ev_${this.state.tick}_${this.eventCounter}`,
      ...ev,
    });
  }

  public getState(): CuadroBoomState {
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
        statPrimary: `${p.squaresDetonated} cuadros detonados`,
        statSecondary: `+${p.territoryBonus} bonus suelo`,
      }));
  }
}
