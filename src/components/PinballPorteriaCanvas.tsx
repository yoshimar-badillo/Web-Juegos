import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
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
  PLAYER_PALETTES,
  PinballPorteriaState,
  PlayerInputState,
  RoomPhase,
} from '../shared/protocol.ts';

interface PinballPorteriaCanvasProps {
  gameState: PinballPorteriaState;
  phase: RoomPhase;
  countdownRemaining: number;
  localPlayerId: string | null;
  isHost: boolean;
  isMuted: boolean;
  onToggleMute: () => void;
  onSendInput: (input: PlayerInputState) => void;
  onBackToLobby: () => void;
}

interface FloatingPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export function PinballPorteriaCanvas({
  gameState,
  phase,
  countdownRemaining,
  localPlayerId,
  isHost,
  isMuted,
  onToggleMute,
  onSendInput,
  onBackToLobby,
}: PinballPorteriaCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const latestStateRef = useRef<PinballPorteriaState>(gameState);
  const interpBallRef = useRef<Map<string, { x: number; y: number }>>(new Map());
  const interpCarRef = useRef<Map<string, number>>(new Map());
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

      const pal = PLAYER_PALETTES[ev.slotIndex % PLAYER_PALETTES.length];
      if (ev.kind === 'goal') {
        arcadeAudio.playGoal();
        popupsRef.current.push({
          x: ev.x,
          y: ev.y,
          text: ev.points > 0 ? `¡GOL +${ev.points}!` : `¡GOL ${ev.points}!`,
          color: pal.hex,
          life: 1.0,
          maxLife: 1.0,
        });
      } else if (ev.kind === 'bumper') {
        arcadeAudio.playBump();
      } else if (ev.kind === 'pulse') {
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
          drawPinball(ctx, targetW, targetH, dt);
        }
      }
      rafId = window.requestAnimationFrame(render);
    };

    const drawPinball = (
      ctx: CanvasRenderingContext2D,
      width: number,
      height: number,
      dt: number
    ) => {
      const state = latestStateRef.current;
      const H = state.arenaHalfSize;
      const cx = width / 2;
      const topY = height * 0.16;
      const arenaH = height * 0.72;
      const halfBottomW = width * 0.42;
      const topRatio = 0.68;

      const proj = (wx: number, wy: number) =>
        projectPerspective(wx / H, wy / H, cx, topY, arenaH, halfBottomW, topRatio);

      // 1. Deep Space Arena Hull Backdrop (Crash Bash Space Bash vibe)
      const bgGrad = ctx.createRadialGradient(cx, height * 0.45, width * 0.1, cx, height * 0.5, width * 0.72);
      bgGrad.addColorStop(0, '#1E293B');
      bgGrad.addColorStop(0.65, '#0F172A');
      bgGrad.addColorStop(1, '#020617');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Outer Space Hull Top Arch
      ctx.strokeStyle = '#64748B';
      ctx.lineWidth = Math.max(10, height * 0.03);
      ctx.beginPath();
      ctx.arc(cx, topY + arenaH * 0.35, width * 0.46, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();

      ctx.strokeStyle = '#22D3EE';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, topY + arenaH * 0.35, width * 0.46, Math.PI * 1.38, Math.PI * 1.62);
      ctx.stroke();

      // 2. Trapezoidal Brushed-Steel Floor
      const tl = proj(-H, -H);
      const tr = proj(H, -H);
      const br = proj(H, H);
      const bl = proj(-H, H);

      const floorGrad = ctx.createLinearGradient(0, tl.y, 0, bl.y);
      floorGrad.addColorStop(0, '#64748B');
      floorGrad.addColorStop(0.45, '#94A3B8');
      floorGrad.addColorStop(1, '#CBD5E1');

      ctx.fillStyle = floorGrad;
      ctx.beginPath();
      ctx.moveTo(tl.x, tl.y);
      ctx.lineTo(tr.x, tr.y);
      ctx.lineTo(br.x, br.y);
      ctx.lineTo(bl.x, bl.y);
      ctx.closePath();
      ctx.fill();

      // Perspective subtle table grid lines
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.12)';
      ctx.lineWidth = 1;
      for (let g = -3; g <= 3; g += 1.5) {
        const v0 = proj(g, -H);
        const v1 = proj(g, H);
        ctx.beginPath();
        ctx.moveTo(v0.x, v0.y);
        ctx.lineTo(v1.x, v1.y);
        ctx.stroke();

        const h0 = proj(-H, g);
        const h1 = proj(H, g);
        ctx.beginPath();
        ctx.moveTo(h0.x, h0.y);
        ctx.lineTo(h1.x, h1.y);
        ctx.stroke();
      }

      // 3. Inward Chevron Launch Pads in 4 corners (Space Bash signature!)
      const drawChevronPad = (wx: number, wy: number, dirX: number, dirY: number) => {
        const p = proj(wx, wy);
        const ang = Math.atan2(dirY, dirX);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(ang);
        ctx.scale(p.scale, p.scale * 0.75);
        ctx.strokeStyle = '#1E293B';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        for (let k = -1; k <= 1; k++) {
          const ox = k * 9;
          ctx.beginPath();
          ctx.moveTo(ox - 6, -9);
          ctx.lineTo(ox + 4, 0);
          ctx.lineTo(ox - 6, 9);
          ctx.stroke();
        }
        ctx.restore();
      };
      drawChevronPad(-H * 0.65, -H * 0.65, 1, 1);
      drawChevronPad(H * 0.65, -H * 0.65, -1, 1);
      drawChevronPad(-H * 0.65, H * 0.65, 1, -1);
      drawChevronPad(H * 0.65, H * 0.65, -1, -1);

      // 4. Segmented Cyan Glowing Side Rails & Goal Barriers
      const activeSet = new Set(state.activeSlots);
      const gw = state.goalHalfWidth;

      const drawRailSegment = (
        x0: number,
        y0: number,
        x1: number,
        y1: number,
        color: string,
        segmented: boolean
      ) => {
        const a = proj(x0, y0);
        const b = proj(x1, y1);
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = Math.max(7, 10 * ((a.scale + b.scale) / 2));
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();

        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(4, 5.5 * ((a.scale + b.scale) / 2));
        if (segmented) ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.setLineDash([]);
      };

      // Top (Slot 0)
      drawRailSegment(-H, -H, -gw, -H, '#22D3EE', true);
      drawRailSegment(gw, -H, H, -H, '#22D3EE', true);
      drawRailSegment(-gw, -H, gw, -H, activeSet.has(0) ? PLAYER_PALETTES[0].hex : '#475569', false);

      // Right (Slot 1)
      drawRailSegment(H, -H, H, -gw, '#22D3EE', true);
      drawRailSegment(H, gw, H, H, '#22D3EE', true);
      drawRailSegment(H, -gw, H, gw, activeSet.has(1) ? PLAYER_PALETTES[1].hex : '#475569', false);

      // Bottom (Slot 2)
      drawRailSegment(-H, H, -gw, H, '#22D3EE', true);
      drawRailSegment(gw, H, H, H, '#22D3EE', true);
      drawRailSegment(-gw, H, gw, H, activeSet.has(2) ? PLAYER_PALETTES[2].hex : '#475569', false);

      // Left (Slot 3)
      drawRailSegment(-H, -H, -H, -gw, '#22D3EE', true);
      drawRailSegment(-H, gw, -H, H, '#22D3EE', true);
      drawRailSegment(-H, -gw, -H, gw, activeSet.has(3) ? PLAYER_PALETTES[3].hex : '#475569', false);

      // 5. Four Corner Turret Pillars
      const drawTurret = (wx: number, wy: number) => {
        const p = proj(wx, wy);
        const r = Math.max(14, (width / 22) * p.scale);
        const h = r * 1.15;
        // Cylinder body
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, r, r * 0.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(p.x - r, p.y - h, r * 2, h);
        // Glowing cyan cap
        ctx.fillStyle = '#1E293B';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y - h, r, r * 0.56, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#22D3EE';
        ctx.lineWidth = 3;
        ctx.stroke();
        // Launcher hole facing center
        ctx.fillStyle = '#020617';
        ctx.beginPath();
        ctx.arc(p.x, p.y - h * 0.45, r * 0.34, 0, Math.PI * 2);
        ctx.fill();
      };
      drawTurret(-H * 1.03, -H * 1.03);
      drawTurret(H * 1.03, -H * 1.03);
      drawTurret(-H * 1.03, H * 1.03);
      drawTurret(H * 1.03, H * 1.03);

      // 6. Center Pinball Bumpers (2.5D Domes)
      for (const bmp of state.bumpers) {
        const p = proj(bmp.x, bmp.y);
        const br = bmp.radius * (width / (H * 2.5)) * p.scale;

        ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y + br * 0.25, br * 1.1, br * 0.65, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = bmp.hitFlash > 0 ? '#FACC15' : '#1E293B';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y - br * 0.2, br, br * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = bmp.hitFlash > 0 ? '#FFFFFF' : '#22D3EE';
        ctx.stroke();

        ctx.fillStyle = bmp.hitFlash > 0 ? '#0F172A' : '#38BDF8';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y - br * 0.26, br * 0.42, br * 0.3, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // 7. Player Crescent Hover-Bumper Cars + 2.5D Isometric Drivers
      const isoBotCanvas = getIsometricBotCanvas();
      for (const car of state.players) {
        const prevPos = interpCarRef.current.get(car.id) ?? car.pos;
        const smoothPos = prevPos + (car.pos - prevPos) * Math.min(1, dt * 22);
        interpCarRef.current.set(car.id, smoothPos);

        const pal = PLAYER_PALETTES[car.slotIndex % PLAYER_PALETTES.length];
        const pulseShift = car.pulseTimer > 0 ? 0.28 : 0;
        const offset = 4.58 - pulseShift;

        const worldX =
          car.slotIndex === 0 || car.slotIndex === 2
            ? smoothPos
            : car.slotIndex === 1
              ? offset
              : -offset;
        const worldY =
          car.slotIndex === 1 || car.slotIndex === 3
            ? smoothPos
            : car.slotIndex === 2
              ? offset
              : -offset;

        const p = proj(worldX, worldY);
        const unit = (width / (H * 2.4)) * p.scale;
        const angle =
          car.slotIndex === 0
            ? Math.PI / 2
            : car.slotIndex === 1
              ? Math.PI
              : car.slotIndex === 2
                ? -Math.PI / 2
                : 0;

        // Shadow
        ctx.fillStyle = 'rgba(15, 23, 42, 0.38)';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y + unit * 0.18, unit * 0.9, unit * 0.48, 0, 0, Math.PI * 2);
        ctx.fill();

        // Pulse wave
        if (car.pulseTimer > 0) {
          ctx.strokeStyle = '#FACC15';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y - unit * 0.1, unit * 1.15, unit * 0.72, 0, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Crescent hover bumper hull (facing inward)
        ctx.save();
        ctx.translate(p.x, p.y - unit * 0.14);
        ctx.rotate(angle);
        ctx.fillStyle = pal.hex;
        ctx.beginPath();
        ctx.ellipse(0, 0, unit * 0.44, unit * 0.85, 0, -Math.PI * 0.72, Math.PI * 0.72);
        ctx.closePath();
        ctx.fill();
        ctx.lineWidth = car.id === localPlayerId ? 3 : 2;
        ctx.strokeStyle = '#FFFFFF';
        ctx.stroke();

        // Yellow glowing bumper studs on front arc
        ctx.fillStyle = '#FACC15';
        for (let a = -0.45; a <= 0.45; a += 0.22) {
          ctx.beginPath();
          ctx.arc(Math.cos(a) * unit * 0.32, Math.sin(a) * unit * 0.64, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // Driver portrait (2.5D Isometric Bot or Pixel Avatar)
        const headR = unit * 0.4;
        const headY = p.y - unit * 0.42;
        const driverCanvas = car.isBot ? isoBotCanvas : getIsometricAvatarCanvas(car.avatarId);
        if (driverCanvas) {
          const prevSmooth = ctx.imageSmoothingEnabled;
          ctx.imageSmoothingEnabled = false;
          ctx.save();
          ctx.translate(p.x, headY);
          if (car.slotIndex === 1) {
            ctx.scale(-1, 1);
          }
          ctx.drawImage(driverCanvas, -headR * 1.2, -headR * 1.2, headR * 2.4, headR * 2.4);
          ctx.restore();
          ctx.imageSmoothingEnabled = prevSmooth;
        }

        if (car.id === localPlayerId) {
          ctx.font = `800 ${Math.max(10, Math.round(11 * p.scale))}px "Plus Jakarta Sans", sans-serif`;
          ctx.fillStyle = '#FFFFFF';
          ctx.strokeStyle = '#0F172A';
          ctx.lineWidth = 3;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.strokeText('TÚ', p.x, headY - headR - 10);
          ctx.fillText('TÚ', p.x, headY - headR - 10);
        }
      }

      // 8. Steel Pinballs with Dotted Motion Trails
      for (const ball of state.balls) {
        let interp = interpBallRef.current.get(ball.id);
        if (!interp) {
          interp = { x: ball.x, y: ball.y };
          interpBallRef.current.set(ball.id, interp);
        } else {
          const distJump = Math.hypot(ball.x - interp.x, ball.y - interp.y);
          if (distJump > 2.5) {
            interp.x = ball.x;
            interp.y = ball.y;
          } else {
            const f = Math.min(1, dt * 24);
            interp.x += (ball.x - interp.x) * f;
            interp.y += (ball.y - interp.y) * f;
          }
        }

        const p = proj(interp.x, interp.y);
        const br = Math.max(7, ball.radius * (width / (H * 2.5)) * p.scale);

        // Dotted velocity trail (Crash Bash Space Bash detail)
        const speed = Math.hypot(ball.vx, ball.vy);
        if (speed > 0.5) {
          const nx = ball.vx / speed;
          const ny = ball.vy / speed;
          for (let t = 1; t <= 5; t++) {
            const tp = proj(interp.x - nx * t * 0.28, interp.y - ny * t * 0.28);
            ctx.fillStyle = ball.isGolden
              ? `rgba(250, 204, 21, ${0.55 - t * 0.09})`
              : `rgba(255, 255, 255, ${0.55 - t * 0.09})`;
            ctx.beginPath();
            ctx.arc(tp.x, tp.y - br * 0.35, Math.max(2, br * (0.35 - t * 0.04)), 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Shadow
        ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y + br * 0.35, br * 0.9, br * 0.4, 0, 0, Math.PI * 2);
        ctx.fill();

        const touchColor =
          ball.lastTouchSlot !== null
            ? PLAYER_PALETTES[ball.lastTouchSlot % PLAYER_PALETTES.length].hex
            : '#E2E8F0';

        // Metallic sphere gradient
        const sphereGrad = ctx.createRadialGradient(
          p.x - br * 0.32,
          p.y - br * 0.65,
          br * 0.15,
          p.x,
          p.y - br * 0.3,
          br
        );
        if (ball.isGolden) {
          sphereGrad.addColorStop(0, '#FEF9C3');
          sphereGrad.addColorStop(0.5, '#FACC15');
          sphereGrad.addColorStop(1, '#B45309');
        } else {
          sphereGrad.addColorStop(0, '#FFFFFF');
          sphereGrad.addColorStop(0.55, '#CBD5E1');
          sphereGrad.addColorStop(1, '#475569');
        }

        ctx.fillStyle = sphereGrad;
        ctx.beginPath();
        ctx.arc(p.x, p.y - br * 0.3, br, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = touchColor;
        ctx.stroke();

        if (ball.isGolden) {
          ctx.fillStyle = '#78350F';
          ctx.font = `700 ${Math.round(br * 1.0)}px Outfit, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('★', p.x, p.y - br * 0.3 + 1);
        }
      }

      // 9. Popups
      for (let i = popupsRef.current.length - 1; i >= 0; i--) {
        const pop = popupsRef.current[i];
        pop.life -= dt;
        if (pop.life <= 0) {
          popupsRef.current.splice(i, 1);
          continue;
        }
        pop.y -= dt * 0.8;
        const p = proj(pop.x, pop.y);
        ctx.globalAlpha = Math.min(1, (pop.life / pop.maxLife) * 1.4);
        ctx.font = `800 ${Math.round(21 * p.scale)}px Outfit, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#0B1220';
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
  const isSideWall = localPlayer && (localPlayer.slotIndex === 1 || localPlayer.slotIndex === 3);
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

      <div className="relative w-full aspect-[4/3] max-h-[62vh] mx-auto rounded-3xl overflow-hidden bg-[#020617] border-4 border-[#E6D9C3] shadow-lg">
        <canvas ref={canvasRef} className="w-full h-full block touch-pad" />

        {phase === 'COUNTDOWN' && (
          <div className="absolute inset-0 bg-slate-950/55 backdrop-blur-[2px] flex flex-col items-center justify-center text-white pointer-events-none">
            <p className="text-sm font-bold tracking-wide text-cyan-300">
              ¡Defiende tu portería y anota en las rivales!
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
            {isSideWall
              ? 'Tu arco está en un lateral: usa Arriba / Abajo (W/S) · Espacio para Pulso'
              : 'Tu arco es horizontal: usa Izquierda / Derecha (A/D) · Espacio para Pulso'}
          </p>
          <p className="text-xs font-semibold text-[#78685C] mt-1">
            {localPlayer && localPlayer.pulseCooldown > 0
              ? `Recargando pulso (${localPlayer.pulseCooldown.toFixed(1)}s)`
              : 'Pulso Repulsor listo'}
          </p>
        </div>

        <button
          type="button"
          onPointerDown={() => {
            pendingActionRef.current = true;
          }}
          className="min-h-[64px] min-w-[116px] sm:min-w-[140px] px-5 py-3 rounded-2xl bg-[#38BDF8] hover:bg-[#0EA5E9] border-2 border-[#0284C7] border-b-4 active:translate-y-0.5 active:border-b-2 text-white font-display font-extrabold text-sm sm:text-base flex flex-col items-center justify-center gap-1 transition-all touch-pad cursor-pointer shrink-0"
        >
          <Zap size={20} />
          <span>Pulso</span>
        </button>
      </div>
    </div>
  );
}
