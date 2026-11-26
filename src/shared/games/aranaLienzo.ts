import {
  AranaEvent,
  AranaLienzoState,
  AranaOrbState,
  AranaPlayerState,
  BotDifficulty,
  PlayerInputState,
  RoomPlayer,
  RoundRankingEntry,
} from '../protocol.ts';

const GRID_COLS = 28;
const GRID_ROWS = 20;
const BASE_SPEED = 6.4;
const SPRINT_SPEED = 10.2;
const SPRINT_DURATION = 1.1;
const SPRINT_COOLDOWN = 2.8;
const BORDER_OWNER = 9; // Safe neutral perimeter

const SPAWN_CELLS: Array<{ col: number; row: number }> = [
  { col: 4, row: 0 },
  { col: GRID_COLS - 5, row: 0 },
  { col: 4, row: GRID_ROWS - 1 },
  { col: GRID_COLS - 5, row: GRID_ROWS - 1 },
];

interface BotGoal {
  waypoints: Array<{ col: number; row: number }>;
  idx: number;
}

export class AranaLienzoEngine {
  private state: AranaLienzoState;
  private inputs = new Map<string, PlayerInputState>();
  private lastActionSeq = new Map<string, number>();
  private botDifficulties = new Map<string, BotDifficulty>();
  private botGoals = new Map<string, BotGoal>();
  private eventCounter = 0;

  constructor(players: RoomPlayer[], durationSeconds: number) {
    const claimedOwners = this.createInitialGrid();
    const spiders: AranaPlayerState[] = players
      .slice()
      .sort((a, b) => a.slotIndex - b.slotIndex)
      .map((p) => {
        const sp = SPAWN_CELLS[p.slotIndex % SPAWN_CELLS.length];
        if (p.isBot) {
          this.botDifficulties.set(p.id, p.botDifficulty);
        }
        return {
          id: p.id,
          slotIndex: p.slotIndex,
          name: p.name,
          avatarId: p.avatarId,
          isBot: p.isBot,
          x: sp.col + 0.5,
          y: sp.row + 0.5,
          vx: 0,
          vy: 0,
          drawing: false,
          trail: [],
          score: 0,
          cellsClaimed: 0,
          cutsMade: 0,
          invulnTimer: 1.0,
          sprintTimer: 0,
          sprintCooldown: 0,
        };
      });

    const orbs: AranaOrbState[] = [
      { id: 'orb_0', kind: 'bat', x: 9.5, y: 7.5, vx: 3.4, vy: 2.8 },
      { id: 'orb_1', kind: 'slime', x: 18.5, y: 12.5, vx: -3.2, vy: 3.1 },
      { id: 'orb_2', kind: 'skeleton', x: 14.0, y: 5.5, vx: 2.9, vy: -3.4 },
    ];

    this.state = {
      gameId: 'arana-lienzo',
      gridCols: GRID_COLS,
      gridRows: GRID_ROWS,
      durationSeconds,
      timeRemaining: durationSeconds,
      claimedOwners,
      revealedPercent: 0,
      players: spiders,
      orbs,
      recentEvents: [],
      tick: 0,
    };
  }

  private createInitialGrid(): number[] {
    const arr = new Array<number>(GRID_COLS * GRID_ROWS).fill(-1);
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        if (r === 0 || r === GRID_ROWS - 1 || c === 0 || c === GRID_COLS - 1) {
          arr[r * GRID_COLS + c] = BORDER_OWNER;
        }
      }
    }
    return arr;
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

    // Move spark orbs inside unclaimed territory
    for (const orb of this.state.orbs) {
      const nextX = orb.x + orb.vx * dt;
      const nextY = orb.y + orb.vy * dt;

      const cX = Math.max(0, Math.min(GRID_COLS - 1, Math.floor(nextX)));
      const cYNow = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor(orb.y)));
      if (this.state.claimedOwners[cYNow * GRID_COLS + cX] !== -1) {
        orb.vx = -orb.vx;
      } else {
        orb.x = nextX;
      }

      const cXNow = Math.max(0, Math.min(GRID_COLS - 1, Math.floor(orb.x)));
      const cY = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor(nextY)));
      if (this.state.claimedOwners[cY * GRID_COLS + cXNow] !== -1) {
        orb.vy = -orb.vy;
      } else {
        orb.y = nextY;
      }

      // Clamp safety if enclosed
      orb.x = Math.max(1.2, Math.min(GRID_COLS - 1.2, orb.x));
      orb.y = Math.max(1.2, Math.min(GRID_ROWS - 1.2, orb.y));
    }

    // Update players
    for (const player of this.state.players) {
      if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - dt);
      if (player.sprintTimer > 0) player.sprintTimer = Math.max(0, player.sprintTimer - dt);
      if (player.sprintCooldown > 0) {
        player.sprintCooldown = Math.max(0, player.sprintCooldown - dt);
      }

      const input = player.isBot
        ? this.computeBotInput(player)
        : this.inputs.get(player.id) ?? { dx: 0, dy: 0, actionPressed: false, seq: 0 };

      if (!player.isBot && input.actionPressed) {
        this.inputs.set(player.id, { ...input, actionPressed: false });
      }

      if (input.actionPressed && player.sprintCooldown <= 0) {
        player.sprintTimer = SPRINT_DURATION;
        player.sprintCooldown = SPRINT_COOLDOWN;
        this.pushEvent({
          slotIndex: player.slotIndex,
          x: player.x,
          y: player.y,
          points: 0,
          kind: 'sprint',
        });
      }

      // 4-way cardinal movement for crisp web drawing
      let mx = 0;
      let my = 0;
      if (Math.abs(input.dx) >= Math.abs(input.dy) && Math.abs(input.dx) > 0.1) {
        mx = Math.sign(input.dx);
      } else if (Math.abs(input.dy) > 0.1) {
        my = Math.sign(input.dy);
      }

      const speed = player.sprintTimer > 0 ? SPRINT_SPEED : BASE_SPEED;
      player.vx = mx * speed;
      player.vy = my * speed;

      player.x = Math.max(0.5, Math.min(GRID_COLS - 0.5, player.x + player.vx * dt));
      player.y = Math.max(0.5, Math.min(GRID_ROWS - 0.5, player.y + player.vy * dt));

      const col = Math.max(0, Math.min(GRID_COLS - 1, Math.floor(player.x)));
      const row = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor(player.y)));
      const cellOwner = this.state.claimedOwners[row * GRID_COLS + col];

      if (cellOwner === -1) {
        player.drawing = true;
        const last = player.trail[player.trail.length - 1];
        if (!last || last.col !== col || last.row !== row) {
          // Fill intermediate step if fast sprint skipped 1 cell
          if (last) {
            const dc = col - last.col;
            const dr = row - last.row;
            if (Math.abs(dc) + Math.abs(dr) > 1) {
              player.trail.push({
                col: last.col + Math.sign(dc),
                row: last.row + Math.sign(dr),
              });
            }
          }
          player.trail.push({ col, row });
        }
      } else if (player.drawing && player.trail.length > 0) {
        this.completeTrailClaim(player);
      } else {
        player.drawing = false;
      }
    }

    // Check orb hits and rival trail cuts
    this.checkTrailHazards();

    // Update revealed percentage & reset interior if > 88% claimed
    this.updateRevealedProgress();

    return this.state.timeRemaining <= 0;
  }

  private completeTrailClaim(player: AranaPlayerState): void {
    let newlyClaimed = 0;
    for (const cell of player.trail) {
      const idx = cell.row * GRID_COLS + cell.col;
      if (this.state.claimedOwners[idx] === -1) {
        this.state.claimedOwners[idx] = player.slotIndex;
        newlyClaimed += 1;
      }
    }
    player.trail = [];
    player.drawing = false;

    // BFS from all Spark Orbs to find cells still reachable by hazards
    const total = GRID_COLS * GRID_ROWS;
    const reachable = new Uint8Array(total);
    const queue: number[] = [];

    for (const orb of this.state.orbs) {
      const oc = Math.max(0, Math.min(GRID_COLS - 1, Math.floor(orb.x)));
      const or = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor(orb.y)));
      const idx = or * GRID_COLS + oc;
      if (this.state.claimedOwners[idx] === -1 && !reachable[idx]) {
        reachable[idx] = 1;
        queue.push(idx);
      }
    }

    let head = 0;
    while (head < queue.length) {
      const curr = queue[head++];
      const r = Math.floor(curr / GRID_COLS);
      const c = curr % GRID_COLS;
      const neighbors = [
        [c + 1, r],
        [c - 1, r],
        [c, r + 1],
        [c, r - 1],
      ];
      for (const [nc, nr] of neighbors) {
        if (nc >= 0 && nc < GRID_COLS && nr >= 0 && nr < GRID_ROWS) {
          const nIdx = nr * GRID_COLS + nc;
          if (!reachable[nIdx] && this.state.claimedOwners[nIdx] === -1) {
            reachable[nIdx] = 1;
            queue.push(nIdx);
          }
        }
      }
    }

    // Any unclaimed cell NOT reachable by any orb is conquered!
    for (let i = 0; i < total; i++) {
      if (this.state.claimedOwners[i] === -1 && !reachable[i]) {
        this.state.claimedOwners[i] = player.slotIndex;
        newlyClaimed += 1;
      }
    }

    if (newlyClaimed > 0) {
      const pts = newlyClaimed * 10;
      player.score += pts;
      player.cellsClaimed += newlyClaimed;
      this.pushEvent({
        slotIndex: player.slotIndex,
        x: player.x,
        y: player.y,
        points: pts,
        kind: 'claim',
      });
    }
  }

  private checkTrailHazards(): void {
    for (const victim of this.state.players) {
      if (!victim.drawing || victim.invulnTimer > 0) continue;

      let hitByOrb = false;
      for (const orb of this.state.orbs) {
        if (Math.hypot(orb.x - victim.x, orb.y - victim.y) < 0.72) {
          hitByOrb = true;
          break;
        }
        const oc = Math.floor(orb.x);
        const or = Math.floor(orb.y);
        if (victim.trail.some((t) => Math.abs(t.col - oc) + Math.abs(t.row - or) === 0)) {
          hitByOrb = true;
          break;
        }
      }

      let cutter: AranaPlayerState | null = null;
      if (!hitByOrb) {
        for (const other of this.state.players) {
          if (other.id === victim.id) continue;
          const oc = Math.floor(other.x);
          const or = Math.floor(other.y);
          if (victim.trail.some((t) => t.col === oc && t.row === or)) {
            cutter = other;
            break;
          }
        }
      }

      if (hitByOrb || cutter) {
        victim.trail = [];
        victim.drawing = false;
        victim.invulnTimer = 1.4;
        victim.score = Math.max(0, victim.score - 15);
        const sp = SPAWN_CELLS[victim.slotIndex % SPAWN_CELLS.length];
        victim.x = sp.col + 0.5;
        victim.y = sp.row + 0.5;
        this.botGoals.delete(victim.id);

        if (cutter) {
          cutter.score += 40;
          cutter.cutsMade += 1;
          this.pushEvent({
            slotIndex: cutter.slotIndex,
            x: cutter.x,
            y: cutter.y,
            points: 40,
            kind: 'cut',
          });
        } else {
          this.pushEvent({
            slotIndex: victim.slotIndex,
            x: victim.x,
            y: victim.y,
            points: -15,
            kind: 'cut',
          });
        }
      }
    }
  }

  private updateRevealedProgress(): void {
    const interiorTotal = (GRID_COLS - 2) * (GRID_ROWS - 2);
    let claimed = 0;
    for (let r = 1; r < GRID_ROWS - 1; r++) {
      for (let c = 1; c < GRID_COLS - 1; c++) {
        if (this.state.claimedOwners[r * GRID_COLS + c] !== -1) {
          claimed += 1;
        }
      }
    }
    this.state.revealedPercent = Math.round((claimed / interiorTotal) * 100);

    if (this.state.revealedPercent >= 88) {
      // Clear interior for another round of conquering!
      this.state.claimedOwners = this.createInitialGrid();
      for (const p of this.state.players) {
        p.trail = [];
        p.drawing = false;
        const sp = SPAWN_CELLS[p.slotIndex % SPAWN_CELLS.length];
        p.x = sp.col + 0.5;
        p.y = sp.row + 0.5;
      }
      this.state.orbs[0].x = 9.5;
      this.state.orbs[0].y = 7.5;
      this.state.orbs[1].x = 18.5;
      this.state.orbs[1].y = 12.5;
      this.state.orbs[2].x = 14.0;
      this.state.orbs[2].y = 5.5;
    }
  }

  private computeBotInput(player: AranaPlayerState): PlayerInputState {
    const difficulty = this.botDifficulties.get(player.id) ?? 'normal';
    const curCol = Math.floor(player.x);
    const curRow = Math.floor(player.y);

    let goal = this.botGoals.get(player.id);
    if (!goal || goal.idx >= goal.waypoints.length) {
      // Plan a small rectangular loop into unclaimed space and back to border
      const startC = Math.max(2, Math.min(GRID_COLS - 6, curCol));
      const startR = curRow < GRID_ROWS / 2 ? 0 : GRID_ROWS - 1;
      const depth = difficulty === 'hard' ? 5 : 4;
      const width = difficulty === 'hard' ? 5 : 3;
      const targetR = startR === 0 ? depth : GRID_ROWS - 1 - depth;
      const targetC = Math.min(GRID_COLS - 2, startC + width);

      goal = {
        waypoints: [
          { col: startC, row: startR },
          { col: startC, row: targetR },
          { col: targetC, row: targetR },
          { col: targetC, row: startR },
        ],
        idx: 0,
      };
      this.botGoals.set(player.id, goal);
    }

    const wp = goal.waypoints[goal.idx];
    const tx = wp.col + 0.5;
    const ty = wp.row + 0.5;
    const dx = tx - player.x;
    const dy = ty - player.y;

    if (Math.hypot(dx, dy) < 0.3) {
      goal.idx += 1;
    }

    // Sprint if drawing and an orb gets close
    let sprint = false;
    if (player.drawing && player.sprintCooldown <= 0) {
      const orbNear = this.state.orbs.some(
        (o) => Math.hypot(o.x - player.x, o.y - player.y) < 3.0
      );
      if (orbNear) sprint = true;
    }

    return { dx, dy, actionPressed: sprint, seq: this.state.tick };
  }

  private pushEvent(ev: Omit<AranaEvent, 'id'>): void {
    this.eventCounter += 1;
    this.state.recentEvents.push({
      id: `arev_${this.state.tick}_${this.eventCounter}`,
      ...ev,
    });
  }

  public getState(): AranaLienzoState {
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
        statPrimary: `${p.cellsClaimed} celdas conquistadas`,
        statSecondary: `${p.cutsMade} cortes de hilo`,
      }));
  }
}
