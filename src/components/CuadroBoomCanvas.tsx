import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bomb,
  Footprints,
  Sparkles,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import { arcadeAudio } from '../lib/audio.ts';
import { loadBotSprite, useBotSpriteUrl } from '../lib/botSprite.ts';
import {
  getAvatarDataUrl,
  getIsometricAvatarCanvas,
  getIsometricBotCanvas,
} from '../lib/pixelSprites.ts';
import { projectPerspective } from '../lib/stageArt.ts';
import {
  CuadroBoomState,
  PLAYER_PALETTES,
  PlayerInputState,
  PowerUpKind,
  RoomPhase,
} from '../shared/protocol.ts';

interface CuadroBoomCanvasProps {
  gameState: CuadroBoomState;
  phase: RoomPhase;
  countdownRemaining: number;
  localPlayerId: string | null;
  isHost: boolean;
  isMuted: boolean;
  onToggleMute: () => void;
  onSendInput: (input: PlayerInputState) => void;
  onBackToLobby: () => void;
}

interface VisualParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface FloatingPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

const POWERUP_LABELS: Record<PowerUpKind, string> = {
  bomb: 'Bomba 3×3',
  boots: 'Botas Turbo',
  bolt: 'Rayo Shock',
  star: 'Estrella ×2',
};

export function CuadroBoomCanvas({
  gameState,
  phase,
  countdownRemaining,
  localPlayerId,
  isHost,
  isMuted,
  onToggleMute,
  onSendInput,
  onBackToLobby,
}: CuadroBoomCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const latestStateRef = useRef<CuadroBoomState>(gameState);
  const interpPosRef = useRef<Map<string, { x: number; y: number }>>(new Map());
  const particlesRef = useRef<VisualParticle[]>([]);
  const popupsRef = useRef<FloatingPopup[]>([]);
  const seenEventsRef = useRef<Set<string>>(new Set());
  const lastPaintedTotalRef = useRef<number>(0);
  const lastCountdownRef = useRef<number>(countdownRemaining);
  const lastPhaseRef = useRef<RoomPhase>(phase);
  const botSpriteUrl = useBotSpriteUrl();

  const keysRef = useRef<Set<string>>(new Set());
  const touchDirsRef = useRef<{ up: boolean; down: boolean; left: boolean; right: boolean }>({
    up: false,
    down: false,
    left: false,
    right: false,
  });
  const pendingActionRef = useRef<boolean>(false);
  const seqRef = useRef<number>(1);

  useEffect(() => {
    void loadBotSprite();
  }, []);

  useEffect(() => {
    latestStateRef.current = gameState;

    const totalPainted = gameState.players.reduce((acc, p) => acc + p.tilesPainted, 0);
    if (totalPainted > lastPaintedTotalRef.current && lastPaintedTotalRef.current > 0) {
      arcadeAudio.playPaint();
    }
    lastPaintedTotalRef.current = totalPainted;

    const localSlot = (() => {
      const found = gameState.players.find((p) => p.id === localPlayerId);
      return found ? found.slotIndex : -1;
    })();

    for (const ev of gameState.recentEvents) {
      if (seenEventsRef.current.has(ev.id)) continue;
      seenEventsRef.current.add(ev.id);
      if (seenEventsRef.current.size > 150) {
        seenEventsRef.current.clear();
      }

      const palette = PLAYER_PALETTES[ev.slotIndex % PLAYER_PALETTES.length];
      if (ev.kind === 'square') {
        arcadeAudio.playSquareBurst();
        popupsRef.current.push({
          x: ev.x,
          y: ev.y,
          text: `+${ev.points}!`,
          color: palette.hex,
          life: 0.95,
          maxLife: 0.95,
        });
        for (let i = 0; i < 18; i++) {
          const angle = (Math.PI * 2 * i) / 18 + Math.random() * 0.3;
          const speed = 1.8 + Math.random() * 3.5;
          particlesRef.current.push({
            x: ev.x,
            y: ev.y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 0.55,
            maxLife: 0.55,
            color: palette.hex,
            size: 5 + Math.random() * 4,
          });
        }
      } else if (ev.kind === 'bomb') {
        arcadeAudio.playSquareBurst();
        popupsRef.current.push({
          x: ev.x,
          y: ev.y,
          text: 'BOMBA!',
          color: palette.hex,
          life: 0.8,
          maxLife: 0.8,
        });
      } else if (ev.kind === 'bolt') {
        arcadeAudio.playBolt();
        popupsRef.current.push({
          x: ev.x,
          y: ev.y,
          text: 'RAYO!',
          color: '#FACC15',
          life: 0.8,
          maxLife: 0.8,
        });
      } else if (ev.kind === 'dash' && ev.slotIndex === localSlot) {
        arcadeAudio.playDash();
      }
    }
  }, [gameState, localPlayerId]);

  useEffect(() => {
    if (phase === 'COUNTDOWN' && countdownRemaining !== lastCountdownRef.current) {
      arcadeAudio.playCountdown(false);
    } else if (phase === 'PLAYING' && lastPhaseRef.current === 'COUNTDOWN') {
      arcadeAudio.playCountdown(true);
    }
    lastCountdownRef.current = countdownRemaining;
    lastPhaseRef.current = phase;
  }, [phase, countdownRemaining]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault();
      }
      if ((code === 'Space' || code === 'Enter') && !e.repeat) {
        pendingActionRef.current = true;
      }
      keysRef.current.add(code);
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    const inputInterval = window.setInterval(() => {
      if (lastPhaseRef.current !== 'PLAYING') return;
      const keys = keysRef.current;
      const touch = touchDirsRef.current;

      let dx = 0;
      let dy = 0;
      if (keys.has('ArrowLeft') || keys.has('KeyA') || touch.left) dx -= 1;
      if (keys.has('ArrowRight') || keys.has('KeyD') || touch.right) dx += 1;
      if (keys.has('ArrowUp') || keys.has('KeyW') || touch.up) dy -= 1;
      if (keys.has('ArrowDown') || keys.has('KeyS') || touch.down) dy += 1;

      const actionPressed = pendingActionRef.current;
      pendingActionRef.current = false;

      seqRef.current += 1;
      onSendInput({ dx, dy, actionPressed, seq: seqRef.current });
    }, 33);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.clearInterval(inputInterval);
    };
  }, [onSendInput]);

  useEffect(() => {
    let rafId = 0;
    let lastFrame = performance.now();

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastFrame) / 1000);
      lastFrame = now;

      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const rect = canvas.getBoundingClientRect();
        const targetW = Math.max(240, Math.round(rect.width * dpr));
        const targetH = Math.max(180, Math.round(rect.height * dpr));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          drawArena(ctx, targetW, targetH, dt, now / 1000);
        }
      }

      rafId = window.requestAnimationFrame(render);
    };

    const drawArena = (
      ctx: CanvasRenderingContext2D,
      width: number,
      height: number,
      dt: number,
      timeSec: number
    ) => {
      const state = latestStateRef.current;
      const N = state.gridSize;
      const cx = width / 2;
      const topY = height * 0.22;
      const arenaH = height * 0.71;
      const halfBottomW = width * 0.43;
      const topRatio = 0.68;

      const projGrid = (gx: number, gy: number) =>
        projectPerspective((gx / N) * 2 - 1, (gy / N) * 2 - 1, cx, topY, arenaH, halfBottomW, topRatio);

      // 1. Industrial / Construction Yard Sunset Horizon Backdrop (Crash Bash Pogo Painter vibe)
      const skyGrad = ctx.createLinearGradient(0, 0, 0, topY + 24);
      skyGrad.addColorStop(0, '#1E1B4B');
      skyGrad.addColorStop(0.55, '#7C2D12');
      skyGrad.addColorStop(1, '#F59E0B');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, width, height);

      // Distant construction crane silhouette (right)
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.65)';
      ctx.lineWidth = Math.max(2, width * 0.004);
      ctx.beginPath();
      ctx.moveTo(width * 0.84, topY + 6);
      ctx.lineTo(width * 0.84, height * 0.04);
      ctx.lineTo(width * 0.56, height * 0.06);
      ctx.moveTo(width * 0.84, height * 0.04);
      ctx.lineTo(width * 0.94, height * 0.07);
      ctx.stroke();
      // Hanging crane cable + hook
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(width * 0.66, height * 0.055);
      ctx.lineTo(width * 0.66, height * 0.14);
      ctx.stroke();

      // Yellow bulldozer / loader silhouette (top left)
      ctx.fillStyle = '#D97706';
      roundRect(ctx, width * 0.08, topY - height * 0.085, width * 0.11, height * 0.065, 6);
      ctx.fill();
      ctx.fillStyle = '#FBBF24';
      roundRect(ctx, width * 0.12, topY - height * 0.12, width * 0.05, height * 0.045, 4);
      ctx.fill();
      ctx.fillStyle = '#1E293B';
      roundRect(ctx, width * 0.07, topY - height * 0.03, width * 0.13, height * 0.025, 6);
      ctx.fill();

      // Wooden cargo crate on right edge
      ctx.fillStyle = '#92400E';
      ctx.fillRect(width * 0.81, topY - height * 0.07, width * 0.08, height * 0.07);
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 2;
      ctx.strokeRect(width * 0.81, topY - height * 0.07, width * 0.08, height * 0.07);

      // Lower pit beneath platform
      const pitGrad = ctx.createLinearGradient(0, topY, 0, height);
      pitGrad.addColorStop(0, '#0F172A');
      pitGrad.addColorStop(1, '#020617');
      ctx.fillStyle = pitGrad;
      ctx.fillRect(0, topY + 2, width, height - topY);

      // 2. Trapezoidal 3D Arena Deck Slab
      const tl = projGrid(-0.22, -0.22);
      const tr = projGrid(N + 0.22, -0.22);
      const br = projGrid(N + 0.22, N + 0.22);
      const bl = projGrid(-0.22, N + 0.22);
      const deckThick = height * 0.045;

      // Front 3D bevel edge of platform
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.moveTo(bl.x, bl.y);
      ctx.lineTo(br.x, br.y);
      ctx.lineTo(br.x, br.y + deckThick);
      ctx.lineTo(bl.x, bl.y + deckThick);
      ctx.closePath();
      ctx.fill();

      // Side hazard stripes along front rim
      ctx.fillStyle = '#EAB308';
      for (let i = 0; i < 9; i += 2) {
        const x1 = bl.x + ((br.x - bl.x) * i) / 9;
        const x2 = bl.x + ((br.x - bl.x) * (i + 1)) / 9;
        ctx.beginPath();
        ctx.moveTo(x1, bl.y + 3);
        ctx.lineTo(x2, bl.y + 3);
        ctx.lineTo(x2 - 6, bl.y + deckThick - 2);
        ctx.lineTo(x1 - 6, bl.y + deckThick - 2);
        ctx.closePath();
        ctx.fill();
      }

      // Main platform floor surface
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.moveTo(tl.x, tl.y);
      ctx.lineTo(tr.x, tr.y);
      ctx.lineTo(br.x, br.y);
      ctx.lineTo(bl.x, bl.y);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // 3. Draw 9x9 Perspective Tiles + Nodes
      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          const tile = state.tiles[r * N + c];
          const p00 = projGrid(c + 0.05, r + 0.05);
          const p10 = projGrid(c + 0.95, r + 0.05);
          const p11 = projGrid(c + 0.95, r + 0.95);
          const p01 = projGrid(c + 0.05, r + 0.95);
          const center = projGrid(c + 0.5, r + 0.5);

          ctx.beginPath();
          ctx.moveTo(p00.x, p00.y);
          ctx.lineTo(p10.x, p10.y);
          ctx.lineTo(p11.x, p11.y);
          ctx.lineTo(p01.x, p01.y);
          ctx.closePath();

          if (tile.owner !== null) {
            const pal = PLAYER_PALETTES[tile.owner % PLAYER_PALETTES.length];
            ctx.fillStyle = pal.darkHex;
            ctx.fill();
            ctx.strokeStyle = pal.hex;
            ctx.lineWidth = 1.5;
            ctx.stroke();
          } else {
            ctx.fillStyle = '#1E293B';
            ctx.fill();
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
            ctx.lineWidth = 1;
            ctx.stroke();
          }

          // Connecting glowing bridges to adjacent tiles of same owner (Crash Bash Pogo Painter detail)
          if (tile.owner !== null) {
            const pal = PLAYER_PALETTES[tile.owner % PLAYER_PALETTES.length];
            ctx.strokeStyle = pal.lightHex;
            ctx.lineWidth = Math.max(3, 5 * center.scale);
            ctx.lineCap = 'round';
            if (c + 1 < N && state.tiles[r * N + (c + 1)].owner === tile.owner) {
              const rightC = projGrid(c + 1.5, r + 0.5);
              ctx.beginPath();
              ctx.moveTo(center.x, center.y);
              ctx.lineTo(rightC.x, rightC.y);
              ctx.stroke();
            }
            if (r + 1 < N && state.tiles[(r + 1) * N + c].owner === tile.owner) {
              const downC = projGrid(c + 0.5, r + 1.5);
              ctx.beginPath();
              ctx.moveTo(center.x, center.y);
              ctx.lineTo(downC.x, downC.y);
              ctx.stroke();
            }
          }

          // Center circular glowing tile node
          const nodeRx = (halfBottomW * 2 / N) * 0.24 * center.scale;
          const nodeRy = nodeRx * 0.65;
          ctx.fillStyle =
            tile.owner !== null
              ? PLAYER_PALETTES[tile.owner % PLAYER_PALETTES.length].hex
              : '#334155';
          ctx.beginPath();
          ctx.ellipse(center.x, center.y, nodeRx, nodeRy, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = tile.owner !== null ? '#FFFFFF' : '#64748B';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          // Burst flash
          if (tile.flashTimer > 0 && tile.burstOwner !== null) {
            const alpha = Math.min(0.85, tile.flashTimer * 2.4);
            ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
            ctx.beginPath();
            ctx.moveTo(p00.x, p00.y);
            ctx.lineTo(p10.x, p10.y);
            ctx.lineTo(p11.x, p11.y);
            ctx.lineTo(p01.x, p01.y);
            ctx.closePath();
            ctx.fill();
          }
        }
      }

      // 4. Pickups projected in 2.5D
      for (const pk of state.pickups) {
        const ground = projGrid(pk.col + 0.5, pk.row + 0.5);
        const bob = Math.sin(timeSec * 5 + pk.col) * 6 * ground.scale;
        const r = Math.max(10, (width / N) * 0.24 * ground.scale);

        ctx.fillStyle = 'rgba(15, 23, 42, 0.5)';
        ctx.beginPath();
        ctx.ellipse(ground.x, ground.y + r * 0.55, r * 0.85, r * 0.34, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle =
          pk.kind === 'bomb'
            ? '#F97316'
            : pk.kind === 'boots'
              ? '#06B6D4'
              : pk.kind === 'bolt'
                ? '#EAB308'
                : '#A855F7';
        ctx.beginPath();
        ctx.arc(ground.x, ground.y - r * 0.4 + bob, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#FFFFFF';
        ctx.stroke();

        ctx.fillStyle = '#FFFFFF';
        ctx.font = `700 ${Math.round(r * 1.05)}px Outfit, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const glyph =
          pk.kind === 'bomb' ? 'B' : pk.kind === 'boots' ? '»' : pk.kind === 'bolt' ? '⚡' : '★';
        ctx.fillText(glyph, ground.x, ground.y - r * 0.4 + bob + 1);
      }

      // 5. Depth-sorted Isometric Pogo Players & Bots
      const sortedPlayers = [...state.players].sort((a, b) => a.y - b.y);
      const isoBotCanvas = getIsometricBotCanvas();

      for (const player of sortedPlayers) {
        let interp = interpPosRef.current.get(player.id);
        if (!interp) {
          interp = { x: player.x, y: player.y };
          interpPosRef.current.set(player.id, interp);
        } else {
          const factor = Math.min(1, dt * 18);
          interp.x += (player.x - interp.x) * factor;
          interp.y += (player.y - interp.y) * factor;
        }

        const p = projGrid(interp.x, interp.y);
        const radius = Math.max(13, (width / N) * 0.25 * p.scale);
        const pal = PLAYER_PALETTES[player.slotIndex % PLAYER_PALETTES.length];
        const bounce = Math.abs(Math.sin(timeSec * 9.5 + player.slotIndex)) * 12 * p.scale;

        // Ground shadow
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, radius * 0.95, radius * 0.4, 0, 0, Math.PI * 2);
        ctx.fill();

        // Colored isometric floor ring
        ctx.strokeStyle = player.id === localPlayerId ? '#FFFFFF' : pal.hex;
        ctx.lineWidth = player.id === localPlayerId ? 2.5 : 2;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, radius * 1.18, radius * 0.5, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Pogo stick shaft + footrests
        const bodyY = p.y - radius * 1.45 - bounce;
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = Math.max(2.5, 4 * p.scale);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - bounce * 0.85);
        ctx.lineTo(p.x, bodyY + radius * 0.55);
        ctx.stroke();

        ctx.strokeStyle = pal.hex;
        ctx.lineWidth = Math.max(2.5, 3.5 * p.scale);
        ctx.beginPath();
        ctx.moveTo(p.x - radius * 0.42, p.y - radius * 0.45 - bounce);
        ctx.lineTo(p.x + radius * 0.42, p.y - radius * 0.45 - bounce);
        ctx.stroke();

        // Colored isometric aura badge behind 3D voxel sprite
        ctx.fillStyle = `${pal.hex}CC`;
        ctx.beginPath();
        ctx.ellipse(p.x, bodyY + radius * 0.35, radius * 0.92, radius * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#FFFFFF';
        ctx.stroke();

        const sprSize = radius * 2.55;
        const avatarCanvas = player.isBot
          ? isoBotCanvas
          : getIsometricAvatarCanvas(player.avatarId);
        if (avatarCanvas) {
          const prevSmooth = ctx.imageSmoothingEnabled;
          ctx.imageSmoothingEnabled = false;
          ctx.save();
          ctx.translate(p.x, bodyY);
          if (player.facingX < -0.15) {
            ctx.scale(-1, 1);
          }
          ctx.drawImage(avatarCanvas, -sprSize / 2, -sprSize / 2, sprSize, sprSize);
          ctx.restore();
          ctx.imageSmoothingEnabled = prevSmooth;
        }

        // Stun halo
        if (player.stunTimer > 0) {
          ctx.strokeStyle = '#FACC15';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(p.x, bodyY - radius * 1.05, radius * 0.5, timeSec * 8, timeSec * 8 + Math.PI * 1.4);
          ctx.stroke();
        }

        // Nameplate
        ctx.font = `700 ${Math.max(10, Math.round(11 * p.scale))}px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const textW = ctx.measureText(player.name).width + 10;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        roundRect(ctx, p.x - textW / 2, bodyY - radius - 21, textW, 16, 6);
        ctx.fill();
        ctx.fillStyle = '#F8FAFC';
        ctx.fillText(player.name, p.x, bodyY - radius - 13);
      }

      // 6. Projected Particles
      for (let i = particlesRef.current.length - 1; i >= 0; i--) {
        const pt = particlesRef.current[i];
        pt.life -= dt;
        if (pt.life <= 0) {
          particlesRef.current.splice(i, 1);
          continue;
        }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        const p = projGrid(pt.x, pt.y);
        ctx.globalAlpha = pt.life / pt.maxLife;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y - 10 * p.scale, pt.size * p.scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      // 7. Projected Popups
      for (let i = popupsRef.current.length - 1; i >= 0; i--) {
        const pop = popupsRef.current[i];
        pop.life -= dt;
        if (pop.life <= 0) {
          popupsRef.current.splice(i, 1);
          continue;
        }
        pop.y -= dt * 0.9;
        const p = projGrid(pop.x, pop.y);
        ctx.globalAlpha = Math.min(1, (pop.life / pop.maxLife) * 1.4);
        ctx.font = `800 ${Math.round(20 * p.scale)}px Outfit, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#0F172A';
        ctx.strokeText(pop.text, p.x, p.y - 18);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(pop.text, p.x, p.y - 18);
        ctx.globalAlpha = 1;
      }
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [localPlayerId]);

  const localPlayer = gameState.players.find((p) => p.id === localPlayerId);

  const setDir = (dir: keyof typeof touchDirsRef.current, active: boolean) => {
    touchDirsRef.current[dir] = active;
  };

  const triggerTouchAction = () => {
    pendingActionRef.current = true;
  };

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-6 py-3 sm:py-5 flex flex-col gap-3.5">
      {/* Cozy Pastel Console Scoreboard HUD */}
      <div className="bg-[#FFFDF7] rounded-2xl border-2 border-[#E6D9C3] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-3 sm:gap-5">
          {gameState.players.map((p) => {
            const pal = PLAYER_PALETTES[p.slotIndex % PLAYER_PALETTES.length];
            const isMe = p.id === localPlayerId;
            return (
              <div key={p.id} className="flex items-center gap-2">
                <span
                  style={{
                    backgroundColor: p.isBot ? '#FFF9EE' : pal.hex,
                    borderColor: pal.hex,
                  }}
                  className="w-8 h-8 rounded-xl border-2 text-white flex items-center justify-center shrink-0 overflow-hidden p-0.5"
                >
                  {p.isBot ? (
                    <img
                      src={botSpriteUrl}
                      alt="Bot"
                      className="w-full h-full object-contain [image-rendering:pixelated]"
                    />
                  ) : (
                    <img
                      src={getAvatarDataUrl(p.avatarId)}
                      alt={p.name}
                      className="w-full h-full object-contain [image-rendering:pixelated]"
                    />
                  )}
                </span>
                <div className="leading-tight">
                  <p className="text-xs font-bold text-[#6B5B50] truncate max-w-[96px]">
                    {p.name}
                    {isMe ? ' (Tú)' : ''}
                  </p>
                  <p className="font-mono text-sm font-extrabold text-[#332924] tabular-nums">
                    {p.score} pts
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-2.5 ml-auto">
          <div className="px-3.5 py-1.5 rounded-xl bg-[#332924] text-[#FEF3C7] font-mono text-lg font-extrabold tabular-nums">
            {Math.ceil(gameState.timeRemaining)}s
          </div>
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={isMuted ? 'Activar sonido' : 'Silenciar sonido'}
            className="min-h-[40px] min-w-[40px] rounded-xl bg-[#F3EAD8] hover:bg-[#E6D9C3] text-[#332924] flex items-center justify-center cursor-pointer"
          >
            {isMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
          {isHost && (
            <button
              type="button"
              onClick={onBackToLobby}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#FECACA] hover:bg-[#FCA5A5] border border-[#F87171] text-[#7F1D1D] text-xs font-extrabold cursor-pointer whitespace-nowrap"
            >
              Terminar
            </button>
          )}
        </div>
      </div>

      {/* 2.5D Arena Viewport */}
      <div className="relative w-full aspect-[4/3] max-h-[62vh] mx-auto rounded-3xl overflow-hidden bg-[#0F172A] border-4 border-[#E6D9C3] shadow-lg">
        <canvas ref={canvasRef} className="w-full h-full block touch-pad" />

        {phase === 'COUNTDOWN' && (
          <div className="absolute inset-0 bg-slate-950/55 backdrop-blur-[2px] flex flex-col items-center justify-center text-white pointer-events-none">
            <p className="text-sm font-bold tracking-wide text-amber-300">
              ¡Rebota y forma cuadrados de 2×2 para detonar puntos!
            </p>
            <p className="font-display text-7xl sm:text-8xl font-extrabold tabular-nums mt-2">
              {countdownRemaining > 0 ? countdownRemaining : '¡YA!'}
            </p>
          </div>
        )}
      </div>

      {/* Cozy Tactile Controls Bar */}
      <div className="bg-[#FFFDF7] rounded-2xl border-2 border-[#E6D9C3] p-3 sm:p-4 flex items-center justify-between gap-4 shadow-sm">
        <div className="grid grid-cols-3 gap-1.5 w-36 shrink-0 touch-pad">
          <div />
          <button
            type="button"
            aria-label="Arriba"
            onPointerDown={() => setDir('up', true)}
            onPointerUp={() => setDir('up', false)}
            onPointerLeave={() => setDir('up', false)}
            onPointerCancel={() => setDir('up', false)}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-[#F3EAD8] active:bg-[#332924] active:text-white border-b-2 border-[#D6C7B2] text-[#332924] flex items-center justify-center touch-pad cursor-pointer"
          >
            <ArrowUp size={20} />
          </button>
          <div />

          <button
            type="button"
            aria-label="Izquierda"
            onPointerDown={() => setDir('left', true)}
            onPointerUp={() => setDir('left', false)}
            onPointerLeave={() => setDir('left', false)}
            onPointerCancel={() => setDir('left', false)}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-[#F3EAD8] active:bg-[#332924] active:text-white border-b-2 border-[#D6C7B2] text-[#332924] flex items-center justify-center touch-pad cursor-pointer"
          >
            <ArrowLeft size={20} />
          </button>
          <button
            type="button"
            aria-label="Abajo"
            onPointerDown={() => setDir('down', true)}
            onPointerUp={() => setDir('down', false)}
            onPointerLeave={() => setDir('down', false)}
            onPointerCancel={() => setDir('down', false)}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-[#F3EAD8] active:bg-[#332924] active:text-white border-b-2 border-[#D6C7B2] text-[#332924] flex items-center justify-center touch-pad cursor-pointer"
          >
            <ArrowDown size={20} />
          </button>
          <button
            type="button"
            aria-label="Derecha"
            onPointerDown={() => setDir('right', true)}
            onPointerUp={() => setDir('right', false)}
            onPointerLeave={() => setDir('right', false)}
            onPointerCancel={() => setDir('right', false)}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-[#F3EAD8] active:bg-[#332924] active:text-white border-b-2 border-[#D6C7B2] text-[#332924] flex items-center justify-center touch-pad cursor-pointer"
          >
            <ArrowRight size={20} />
          </button>
        </div>

        <div className="hidden sm:flex flex-col items-center text-center px-4">
          <p className="text-xs font-bold text-[#332924]">
            Teclado: WASD / Flechas · Espacio para Impulso u Objeto
          </p>
          <p className="text-xs font-semibold text-[#78685C] mt-1">
            {localPlayer?.heldPowerUp
              ? `Objeto listo: ${POWERUP_LABELS[localPlayer.heldPowerUp]}`
              : localPlayer && localPlayer.dashCooldown > 0
                ? `Recargando impulso (${localPlayer.dashCooldown.toFixed(1)}s)`
                : 'Impulso listo para usar'}
          </p>
        </div>

        <button
          type="button"
          onPointerDown={triggerTouchAction}
          className="min-h-[64px] min-w-[116px] sm:min-w-[140px] px-5 py-3 rounded-2xl bg-[#38BDF8] hover:bg-[#0EA5E9] border-2 border-[#0284C7] border-b-4 active:translate-y-0.5 active:border-b-2 text-white font-display font-extrabold text-sm sm:text-base flex flex-col items-center justify-center gap-1 transition-all touch-pad cursor-pointer shrink-0"
        >
          {localPlayer?.heldPowerUp === 'bomb' ? (
            <Bomb size={22} />
          ) : localPlayer?.heldPowerUp === 'boots' ? (
            <Footprints size={22} />
          ) : localPlayer?.heldPowerUp === 'bolt' ? (
            <Zap size={22} />
          ) : localPlayer?.heldPowerUp === 'star' ? (
            <Sparkles size={22} />
          ) : (
            <Zap size={20} />
          )}
          <span>
            {localPlayer?.heldPowerUp
              ? POWERUP_LABELS[localPlayer.heldPowerUp]
              : 'Impulso'}
          </span>
        </button>
      </div>
    </div>
  );
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}
