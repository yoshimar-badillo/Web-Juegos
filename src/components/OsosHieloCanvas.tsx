import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Snowflake,
  Volume2,
  VolumeX,
  Wind,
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
  IcePickupKind,
  OsosHieloState,
  PLAYER_PALETTES,
  PlayerInputState,
  RoomPhase,
} from '../shared/protocol.ts';

interface OsosHieloCanvasProps {
  gameState: OsosHieloState;
  phase: RoomPhase;
  countdownRemaining: number;
  localPlayerId: string | null;
  isHost: boolean;
  isMuted: boolean;
  onToggleMute: () => void;
  onSendInput: (input: PlayerInputState) => void;
  onBackToLobby: () => void;
}

interface WaterParticle {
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
  life: number;
  maxLife: number;
}

const ICE_PICKUP_LABELS: Record<IcePickupKind, string> = {
  giant: 'Oso Gigante',
  shock: 'Onda Ártica',
};

export function OsosHieloCanvas({
  gameState,
  phase,
  countdownRemaining,
  localPlayerId,
  isHost,
  isMuted,
  onToggleMute,
  onSendInput,
  onBackToLobby,
}: OsosHieloCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const latestStateRef = useRef<OsosHieloState>(gameState);
  const interpPosRef = useRef<Map<string, { x: number; y: number }>>(new Map());
  const particlesRef = useRef<WaterParticle[]>([]);
  const popupsRef = useRef<FloatingPopup[]>([]);
  const seenEventsRef = useRef<Set<string>>(new Set());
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

    for (const ev of gameState.recentEvents) {
      if (seenEventsRef.current.has(ev.id)) continue;
      seenEventsRef.current.add(ev.id);
      if (seenEventsRef.current.size > 120) seenEventsRef.current.clear();

      if (ev.kind === 'splash') {
        arcadeAudio.playSplash();
        popupsRef.current.push({
          x: ev.x,
          y: ev.y,
          text: ev.points > 0 ? `+${ev.points}!` : '¡Al agua!',
          life: 1.0,
          maxLife: 1.0,
        });
        for (let i = 0; i < 16; i++) {
          const a = (Math.PI * 2 * i) / 16 + Math.random() * 0.25;
          const spd = 1.5 + Math.random() * 2.8;
          particlesRef.current.push({
            x: ev.x,
            y: ev.y,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd,
            life: 0.6,
            maxLife: 0.6,
            color: '#BAE6FD',
            size: 5 + Math.random() * 4,
          });
        }
      } else if (ev.kind === 'hit') {
        arcadeAudio.playBump();
      } else if (ev.kind === 'shock') {
        arcadeAudio.playBolt();
        popupsRef.current.push({
          x: ev.x,
          y: ev.y,
          text: '¡ONDA!',
          life: 0.8,
          maxLife: 0.8,
        });
      } else if (ev.kind === 'dash') {
        const local = latestStateRef.current.players.find((p) => p.id === localPlayerId);
        if (local && local.slotIndex === ev.slotIndex) {
          arcadeAudio.playDash();
        }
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
    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) {
        pendingActionRef.current = true;
      }
      keysRef.current.add(e.code);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const timer = window.setInterval(() => {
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
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.clearInterval(timer);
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
          drawIceArena(ctx, targetW, targetH, dt, now / 1000);
        }
      }
      rafId = window.requestAnimationFrame(render);
    };

    const drawIceArena = (
      ctx: CanvasRenderingContext2D,
      width: number,
      height: number,
      dt: number,
      timeSec: number
    ) => {
      const state = latestStateRef.current;
      const worldHalf = Math.max(4.8, state.maxArenaRadius + 0.6);
      const cx = width / 2;
      const topY = height * 0.2;
      const arenaH = height * 0.72;
      const halfBottomW = width * 0.43;

      const projIce = (wx: number, wy: number) =>
        projectPerspective(wx / worldHalf, wy / worldHalf, cx, topY, arenaH, halfBottomW, 0.72);

      // 1. Arctic Horizon Sky & Ocean Backdrop
      const sky = ctx.createLinearGradient(0, 0, 0, topY + 20);
      sky.addColorStop(0, '#0C4A6E');
      sky.addColorStop(1, '#38BDF8');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, topY + 12);

      // Distant floating arctic icebergs in background
      ctx.fillStyle = '#E0F2FE';
      const drawBgBerg = (bx: number, by: number, bw: number, bh: number) => {
        ctx.beginPath();
        ctx.moveTo(bx - bw * 0.5, by);
        ctx.lineTo(bx - bw * 0.25, by - bh);
        ctx.lineTo(bx + bw * 0.1, by - bh * 0.75);
        ctx.lineTo(bx + bw * 0.5, by);
        ctx.closePath();
        ctx.fill();
      };
      drawBgBerg(width * 0.16, topY + 4, width * 0.18, height * 0.11);
      drawBgBerg(width * 0.52, topY + 2, width * 0.13, height * 0.08);
      drawBgBerg(width * 0.85, topY + 4, width * 0.2, height * 0.12);

      // Deep ocean floor
      const sea = ctx.createLinearGradient(0, topY, 0, height);
      sea.addColorStop(0, '#0369A1');
      sea.addColorStop(1, '#082F49');
      ctx.fillStyle = sea;
      ctx.fillRect(0, topY, width, height - topY);

      // 2. Crash Bash Polar Push Style: Faceted 3D Crystalline Glacier Block
      const facets = 12;
      const icePts: Array<{ x: number; y: number; angle: number }> = [];
      for (let i = 0; i < facets; i++) {
        const a = (i / facets) * Math.PI * 2 + Math.PI / facets;
        const cornerScale = i % 2 === 0 ? 1.03 : 0.99;
        const pt = projIce(
          Math.cos(a) * state.arenaRadius * cornerScale,
          Math.sin(a) * state.arenaRadius * cornerScale
        );
        icePts.push({ ...pt, angle: a });
      }

      // Drifting miniature icebergs / floes in surrounding arctic sea
      const floes = [
        { wx: -worldHalf * 0.96, wy: -worldHalf * 0.45, sz: 0.55 },
        { wx: worldHalf * 0.94, wy: -worldHalf * 0.3, sz: 0.48 },
        { wx: -worldHalf * 0.88, wy: worldHalf * 0.72, sz: 0.62 },
        { wx: worldHalf * 0.92, wy: worldHalf * 0.65, sz: 0.52 },
      ];
      for (const fl of floes) {
        const bob = Math.sin(timeSec * 1.8 + fl.wx) * 2.5;
        const fp = projIce(fl.wx, fl.wy);
        const fw = fl.sz * (width / 11) * fp.scale;
        const fh = fw * 0.45;
        ctx.fillStyle = '#0284C7';
        ctx.beginPath();
        ctx.moveTo(fp.x - fw, fp.y + bob);
        ctx.lineTo(fp.x + fw, fp.y + bob);
        ctx.lineTo(fp.x + fw * 0.8, fp.y + fh * 1.4 + bob);
        ctx.lineTo(fp.x - fw * 0.8, fp.y + fh * 1.4 + bob);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#E0F2FE';
        ctx.beginPath();
        ctx.moveTo(fp.x - fw, fp.y + bob);
        ctx.lineTo(fp.x - fw * 0.3, fp.y - fh + bob);
        ctx.lineTo(fp.x + fw * 0.7, fp.y - fh * 0.8 + bob);
        ctx.lineTo(fp.x + fw, fp.y + bob);
        ctx.closePath();
        ctx.fill();
      }

      // Animated icy water ripples hugging the glacier
      for (let r = 0; r < 2; r++) {
        const pulse = (timeSec * 0.35 + r * 0.5) % 1;
        const waveRad = state.arenaRadius + 0.15 + pulse * 0.95;
        ctx.strokeStyle = `rgba(186, 230, 253, ${(1 - pulse) * 0.32})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i <= facets; i++) {
          const idx = i % facets;
          const a = (idx / facets) * Math.PI * 2 + Math.PI / facets;
          const pt = projIce(Math.cos(a) * waveRad, Math.sin(a) * waveRad);
          if (i === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();
      }

      // Extruded faceted crystalline ice cliff faces on front hemisphere
      const cliffH = height * 0.088;
      const cliffShades = ['#075985', '#0369A1', '#0284C7', '#0EA5E9', '#38BDF8'];
      for (let i = 0; i < facets; i++) {
        const curr = icePts[i];
        const next = icePts[(i + 1) % facets];
        const midAngle = curr.angle + Math.PI / facets;
        if (Math.sin(midAngle) <= -0.18) continue;

        ctx.fillStyle = cliffShades[i % cliffShades.length];
        ctx.beginPath();
        ctx.moveTo(curr.x, curr.y);
        ctx.lineTo(next.x, next.y);
        ctx.lineTo(next.x, next.y + cliffH);
        ctx.lineTo(curr.x, curr.y + cliffH);
        ctx.closePath();
        ctx.fill();

        // Facet highlight bevel
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Hanging icicle teeth along front rim
        const midX = (curr.x + next.x) / 2;
        const midY = (curr.y + next.y) / 2;
        ctx.fillStyle = '#7DD3FC';
        ctx.beginPath();
        ctx.moveTo(midX - 7, midY + cliffH * 0.45);
        ctx.lineTo(midX, midY + cliffH * 0.95);
        ctx.lineTo(midX + 7, midY + cliffH * 0.45);
        ctx.closePath();
        ctx.fill();
      }

      // 3. Glacial Ice Block Top Surface (Translucent Polar Blue + Snow Rim)
      const iceGrad = ctx.createLinearGradient(0, topY, 0, topY + arenaH);
      iceGrad.addColorStop(0, '#F0F9FF');
      iceGrad.addColorStop(0.5, '#BAE6FD');
      iceGrad.addColorStop(1, '#7DD3FC');
      ctx.fillStyle = iceGrad;
      ctx.beginPath();
      icePts.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.closePath();
      ctx.fill();

      // Inner faceted ice slab glaze
      ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
      ctx.beginPath();
      for (let i = 0; i < facets; i++) {
        const a = (i / facets) * Math.PI * 2 + Math.PI / facets;
        const pt = projIce(
          Math.cos(a) * state.arenaRadius * 0.84,
          Math.sin(a) * state.arenaRadius * 0.84
        );
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.closePath();
      ctx.fill();

      // Subtle glacial floor crack lines & crystal shine
      ctx.strokeStyle = 'rgba(14, 165, 233, 0.28)';
      ctx.lineWidth = 2;
      for (let i = 0; i < facets; i += 2) {
        const pt = icePts[i];
        const inner = projIce(Math.cos(pt.angle) * 0.65, Math.sin(pt.angle) * 0.65);
        ctx.beginPath();
        ctx.moveTo(inner.x, inner.y);
        ctx.lineTo(pt.x, pt.y);
        ctx.stroke();
      }

      // Center polar ring emblem
      ctx.strokeStyle = 'rgba(2, 132, 199, 0.35)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = 0; i <= 16; i++) {
        const a = ((i % 16) / 16) * Math.PI * 2;
        const pt = projIce(Math.cos(a) * 1.15, Math.sin(a) * 1.15);
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();

      // Raised snow-packed rim border (pulses crimson-amber before shrinking)
      ctx.strokeStyle = state.shrinkWarning
        ? `rgba(239, 68, 68, ${0.65 + 0.35 * Math.sin(timeSec * 14)})`
        : '#FFFFFF';
      ctx.lineWidth = state.shrinkWarning ? 6 : 4.5;
      ctx.beginPath();
      icePts.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.closePath();
      ctx.stroke();

      // 4. Pickups projected onto 2.5D ice
      for (const pk of state.pickups) {
        const p = projIce(pk.x, pk.y);
        const bob = Math.sin(timeSec * 5) * 4 * p.scale;
        const r = Math.max(10, (width / 18) * p.scale);
        ctx.fillStyle = 'rgba(12, 74, 110, 0.25)';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y + r * 0.55, r * 0.85, r * 0.34, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = pk.kind === 'giant' ? '#7C3AED' : '#0EA5E9';
        ctx.beginPath();
        ctx.arc(p.x, p.y - r * 0.35 + bob, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#FFFFFF';
        ctx.stroke();

        ctx.fillStyle = '#FFFFFF';
        ctx.font = `700 ${Math.round(r * 1.05)}px Outfit, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(pk.kind === 'giant' ? 'G' : '❄', p.x, p.y - r * 0.35 + bob + 1);
      }

      // 5. Depth-sorted Isometric Polar Bear Mounts + Isometric Pixel Riders
      const sortedBears = [...state.players].filter((b) => b.alive).sort((a, b) => a.y - b.y);
      const isoBotCanvas = getIsometricBotCanvas();

      for (const bear of sortedBears) {
        let interp = interpPosRef.current.get(bear.id);
        if (!interp) {
          interp = { x: bear.x, y: bear.y };
          interpPosRef.current.set(bear.id, interp);
        } else {
          const f = Math.min(1, dt * 18);
          interp.x += (bear.x - interp.x) * f;
          interp.y += (bear.y - interp.y) * f;
        }

        const p = projIce(interp.x, interp.y);
        const unitScale = (width / (worldHalf * 2.3)) * p.scale;
        const r = bear.radius * unitScale;
        const pal = PLAYER_PALETTES[bear.slotIndex % PLAYER_PALETTES.length];
        const bodyY = p.y - r * 0.34;

        if (bear.invulnTimer > 0 && Math.floor(timeSec * 12) % 2 === 0) {
          ctx.globalAlpha = 0.55;
        }

        // Shadow on ice
        ctx.fillStyle = 'rgba(12, 74, 110, 0.32)';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y + r * 0.24, r * 1.05, r * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();

        // Dash aura
        if (bear.dashTimer > 0) {
          ctx.strokeStyle = pal.hex;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y + r * 0.15, r * 1.35, r * 0.65, 0, 0, Math.PI * 2);
          ctx.stroke();
        }

        if (bear.id === localPlayerId) {
          ctx.strokeStyle = 'rgba(15, 23, 42, 0.65)';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y + r * 0.24, r * 1.25, r * 0.5, 0, 0, Math.PI * 2);
          ctx.stroke();
        }

        // 2.5D Isometric Polar Bear Mount
        const dirX = bear.facingX || 0;
        const dirY = bear.facingY || 1;
        // Bear body ellipse
        ctx.fillStyle = '#E2E8F0';
        ctx.beginPath();
        ctx.ellipse(p.x, bodyY + r * 0.18, r * 0.96, r * 0.62, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.ellipse(p.x, bodyY + r * 0.08, r * 0.92, r * 0.56, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#64748B';
        ctx.stroke();

        // Bear head facing movement vector
        const headX = p.x + dirX * r * 0.68;
        const headY = bodyY + dirY * r * 0.34 - r * 0.06;
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#64748B';
        ctx.lineWidth = 2;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(headX + side * r * 0.24, headY - r * 0.26, r * 0.15, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(headX, headY, r * 0.38, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Snout
        ctx.fillStyle = '#0F172A';
        ctx.beginPath();
        ctx.arc(headX + dirX * r * 0.24, headY + dirY * r * 0.12, r * 0.11, 0, Math.PI * 2);
        ctx.fill();

        // Colored Team Saddle on Bear Back
        ctx.fillStyle = pal.hex;
        ctx.beginPath();
        ctx.ellipse(p.x, bodyY - r * 0.06, r * 0.64, r * 0.34, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#FFFFFF';
        ctx.stroke();

        // 2.5D Isometric Pixel Avatar or Isometric Mecha Bot riding on top
        const riderY = bodyY - r * 0.62;
        const sprSize = r * 1.85;
        const riderCanvas = bear.isBot ? isoBotCanvas : getIsometricAvatarCanvas(bear.avatarId);
        if (riderCanvas) {
          const prevSmooth = ctx.imageSmoothingEnabled;
          ctx.imageSmoothingEnabled = false;
          ctx.save();
          ctx.translate(p.x, riderY);
          if (dirX < -0.15) {
            ctx.scale(-1, 1);
          }
          ctx.drawImage(riderCanvas, -sprSize / 2, -sprSize / 2, sprSize, sprSize);
          ctx.restore();
          ctx.imageSmoothingEnabled = prevSmooth;
        }

        ctx.globalAlpha = 1;

        // Nameplate
        ctx.font = `700 ${Math.max(10, Math.round(11 * p.scale))}px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const tw = ctx.measureText(bear.name).width + 10;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        roundRect(ctx, p.x - tw / 2, bodyY - r - 21, tw, 16, 6);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(bear.name, p.x, bodyY - r - 13);
      }

      // 6. Splash particles
      for (let i = particlesRef.current.length - 1; i >= 0; i--) {
        const pt = particlesRef.current[i];
        pt.life -= dt;
        if (pt.life <= 0) {
          particlesRef.current.splice(i, 1);
          continue;
        }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        const p = projIce(pt.x, pt.y);
        ctx.globalAlpha = pt.life / pt.maxLife;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, pt.size * p.scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      // 7. Popups
      for (let i = popupsRef.current.length - 1; i >= 0; i--) {
        const pop = popupsRef.current[i];
        pop.life -= dt;
        if (pop.life <= 0) {
          popupsRef.current.splice(i, 1);
          continue;
        }
        pop.y -= dt * 0.9;
        const p = projIce(pop.x, pop.y);
        ctx.globalAlpha = Math.min(1, (pop.life / pop.maxLife) * 1.4);
        ctx.font = `800 ${Math.round(21 * p.scale)}px Outfit, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#082F49';
        ctx.strokeText(pop.text, p.x, p.y - 16);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(pop.text, p.x, p.y - 16);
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

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-6 py-3 sm:py-5 flex flex-col gap-3.5">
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

      <div className="relative w-full aspect-[4/3] max-h-[62vh] mx-auto rounded-3xl overflow-hidden bg-[#082F49] border-4 border-[#E6D9C3] shadow-lg">
        <canvas ref={canvasRef} className="w-full h-full block touch-pad" />

        {phase === 'COUNTDOWN' && (
          <div className="absolute inset-0 bg-slate-950/55 backdrop-blur-[2px] flex flex-col items-center justify-center text-white pointer-events-none">
            <p className="text-sm font-bold tracking-wide text-sky-300">
              ¡Empuja a los demás osos fuera del hielo!
            </p>
            <p className="font-display text-7xl sm:text-8xl font-extrabold tabular-nums mt-2">
              {countdownRemaining > 0 ? countdownRemaining : '¡YA!'}
            </p>
          </div>
        )}
      </div>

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
            Teclado: WASD / Flechas · Espacio para Embestida
          </p>
          <p className="text-xs font-semibold text-[#78685C] mt-1">
            {localPlayer?.heldPowerUp
              ? `Objeto listo: ${ICE_PICKUP_LABELS[localPlayer.heldPowerUp]}`
              : localPlayer && localPlayer.dashCooldown > 0
                ? `Recargando embestida (${localPlayer.dashCooldown.toFixed(1)}s)`
                : 'Embestida lista'}
          </p>
        </div>

        <button
          type="button"
          onPointerDown={() => {
            pendingActionRef.current = true;
          }}
          className="min-h-[64px] min-w-[116px] sm:min-w-[140px] px-5 py-3 rounded-2xl bg-[#38BDF8] hover:bg-[#0EA5E9] border-2 border-[#0284C7] border-b-4 active:translate-y-0.5 active:border-b-2 text-white font-display font-extrabold text-sm sm:text-base flex flex-col items-center justify-center gap-1 transition-all touch-pad cursor-pointer shrink-0"
        >
          {localPlayer?.heldPowerUp === 'giant' ? (
            <Zap size={22} />
          ) : localPlayer?.heldPowerUp === 'shock' ? (
            <Snowflake size={22} />
          ) : (
            <Wind size={20} />
          )}
          <span>
            {localPlayer?.heldPowerUp
              ? ICE_PICKUP_LABELS[localPlayer.heldPowerUp]
              : 'Embestir'}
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
