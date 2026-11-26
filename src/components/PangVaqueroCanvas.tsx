import {
  ArrowLeft,
  ArrowRight,
  Crosshair,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import { arcadeAudio } from '../lib/audio.ts';
import { getCachedBotCanvas, loadBotSprite, useBotSpriteUrl } from '../lib/botSprite.ts';
import { getAvatarCanvas, getAvatarDataUrl } from '../lib/pixelSprites.ts';
import { drawBrickBorder, drawMtFujiBackdrop } from '../lib/stageArt.ts';
import {
  PLAYER_PALETTES,
  PangVaqueroState,
  PlayerInputState,
  RoomPhase,
} from '../shared/protocol.ts';

interface PangVaqueroCanvasProps {
  gameState: PangVaqueroState;
  phase: RoomPhase;
  countdownRemaining: number;
  localPlayerId: string | null;
  isHost: boolean;
  isMuted: boolean;
  onToggleMute: () => void;
  onSendInput: (input: PlayerInputState) => void;
  onBackToLobby: () => void;
}

interface PopParticle {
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

const BALL_COLORS = ['#EF4444', '#22C55E', '#38BDF8', '#F59E0B'];

export function PangVaqueroCanvas({
  gameState,
  phase,
  countdownRemaining,
  localPlayerId,
  isHost,
  isMuted,
  onToggleMute,
  onSendInput,
  onBackToLobby,
}: PangVaqueroCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const latestStateRef = useRef<PangVaqueroState>(gameState);
  const interpPlayerXRef = useRef<Map<string, number>>(new Map());
  const interpBallRef = useRef<Map<string, { x: number; y: number }>>(new Map());
  const particlesRef = useRef<PopParticle[]>([]);
  const popupsRef = useRef<FloatingPopup[]>([]);
  const seenEventsRef = useRef<Set<string>>(new Set());
  const lastCountdownRef = useRef<number>(countdownRemaining);
  const lastPhaseRef = useRef<RoomPhase>(phase);
  const botSpriteUrl = useBotSpriteUrl();

  const keysRef = useRef<Set<string>>(new Set());
  const touchDirsRef = useRef<{ left: boolean; right: boolean }>({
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
      if (seenEventsRef.current.size > 150) seenEventsRef.current.clear();

      if (ev.kind === 'pop') {
        arcadeAudio.playPaint();
        popupsRef.current.push({
          x: ev.x,
          y: ev.y,
          text: `+${ev.points}`,
          life: 0.85,
          maxLife: 0.85,
        });
        const pal = PLAYER_PALETTES[ev.slotIndex % PLAYER_PALETTES.length];
        for (let i = 0; i < 12; i++) {
          const a = (Math.PI * 2 * i) / 12;
          particlesRef.current.push({
            x: ev.x,
            y: ev.y,
            vx: Math.cos(a) * (1.8 + Math.random() * 2.5),
            vy: Math.sin(a) * (1.8 + Math.random() * 2.5),
            life: 0.45,
            maxLife: 0.45,
            color: pal.hex,
            size: 4 + Math.random() * 3,
          });
        }
      } else if (ev.kind === 'hit') {
        arcadeAudio.playSplash();
        popupsRef.current.push({
          x: ev.x,
          y: ev.y - 0.5,
          text: '¡AUCH!',
          life: 0.9,
          maxLife: 0.9,
        });
      } else if (ev.kind === 'pickup') {
        arcadeAudio.playSquareBurst();
      } else if (ev.kind === 'shoot') {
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
      if ((e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowUp' || e.code === 'KeyW') && !e.repeat) {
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
      if (keys.has('ArrowLeft') || keys.has('KeyA') || touch.left) dx -= 1;
      if (keys.has('ArrowRight') || keys.has('KeyD') || touch.right) dx += 1;

      const actionPressed = pendingActionRef.current;
      pendingActionRef.current = false;
      seqRef.current += 1;
      onSendInput({ dx, dy: 0, actionPressed, seq: seqRef.current });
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
        const targetH = Math.max(160, Math.round(rect.height * dpr));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          drawPang(ctx, targetW, targetH, dt, now / 1000);
        }
      }
      rafId = window.requestAnimationFrame(render);
    };

    const drawPang = (
      ctx: CanvasRenderingContext2D,
      width: number,
      height: number,
      dt: number,
      timeSec: number
    ) => {
      const state = latestStateRef.current;
      const sx = width / state.worldWidth;
      const sy = height / state.worldHeight;
      const unit = Math.min(sx, sy);
      const floorPx = 7.45 * sy;

      // 1. Classic 2D Mt. Fuji Backdrop
      drawMtFujiBackdrop(ctx, width, height, floorPx);

      // Floor base under brick line
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(0, floorPx, width, height - floorPx);

      // Blue brick arcade border around screen + floor strip
      const borderThick = Math.max(8, Math.round(unit * 0.22));
      drawBrickBorder(ctx, width, height, borderThick);

      // Floor brick line across bottom playable boundary
      ctx.fillStyle = '#1D4ED8';
      ctx.fillRect(0, floorPx, width, borderThick);
      ctx.strokeStyle = '#93C5FD';
      ctx.lineWidth = 1.5;
      for (let x = 0; x < width; x += borderThick * 1.6) {
        ctx.strokeRect(x, floorPx, borderThick * 1.6, borderThick);
      }

      // 2. Floating Mid-Air Girder Platforms (matching Pang Mt. Fuji screenshot)
      for (const plat of state.platforms ?? []) {
        const px = plat.x * sx;
        const py = plat.y * sy;
        const pw = plat.w * sx;
        const ph = plat.h * sy;

        ctx.fillStyle = '#F9A8D4';
        ctx.fillRect(px, py, pw, ph);
        ctx.fillStyle = '#F43F5E';
        ctx.fillRect(px, py + ph * 0.65, pw, ph * 0.35);

        // Diagonal glossy highlight bars
        ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.beginPath();
        ctx.moveTo(px + pw * 0.25, py + 2);
        ctx.lineTo(px + pw * 0.42, py + 2);
        ctx.lineTo(px + pw * 0.3, py + ph - 2);
        ctx.lineTo(px + pw * 0.13, py + ph - 2);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = '#881337';
        ctx.lineWidth = 2;
        ctx.strokeRect(px, py, pw, ph);
      }

      // 3. Wavy Spiral Harpoons
      for (const h of state.harpoons) {
        const pal = PLAYER_PALETTES[h.slotIndex % PLAYER_PALETTES.length];
        const hx = h.x * sx;
        const topY = h.tipY * sy;
        const botY = floorPx;

        // Spiral rope wire
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        const segs = 22;
        for (let i = 0; i <= segs; i++) {
          const t = i / segs;
          const wy = botY + (topY - botY) * t;
          const wx = hx + Math.sin((botY - wy) * 0.28 + timeSec * 14) * 5;
          if (i === 0) ctx.moveTo(wx, wy);
          else ctx.lineTo(wx, wy);
        }
        ctx.stroke();

        ctx.strokeStyle = pal.hex;
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Sharp arrowhead tip
        ctx.fillStyle = '#FACC15';
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(hx, topY - 8);
        ctx.lineTo(hx - 7, topY + 7);
        ctx.lineTo(hx + 7, topY + 7);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // 4. Glossy Bouncing Spheres
      for (const ball of state.balls) {
        let interp = interpBallRef.current.get(ball.id);
        if (!interp) {
          interp = { x: ball.x, y: ball.y };
          interpBallRef.current.set(ball.id, interp);
        } else {
          const f = Math.min(1, dt * 22);
          interp.x += (ball.x - interp.x) * f;
          interp.y += (ball.y - interp.y) * f;
        }

        const bx = interp.x * sx;
        const by = interp.y * sy;
        const br = ball.radius * unit;
        const baseColor = BALL_COLORS[ball.colorIndex % BALL_COLORS.length];

        const sphereGrad = ctx.createRadialGradient(
          bx - br * 0.32,
          by - br * 0.32,
          br * 0.1,
          bx,
          by,
          br
        );
        sphereGrad.addColorStop(0, '#FFFFFF');
        sphereGrad.addColorStop(0.28, baseColor);
        sphereGrad.addColorStop(1, '#0F172A');

        ctx.fillStyle = sphereGrad;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#FFFFFF';
        ctx.stroke();

        // Crescent highlight
        ctx.fillStyle = 'rgba(255,255,255,0.68)';
        ctx.beginPath();
        ctx.ellipse(bx - br * 0.32, by - br * 0.32, br * 0.26, br * 0.14, -Math.PI / 4, 0, Math.PI * 2);
        ctx.fill();
      }

      // 5. Pickups
      for (const pk of state.pickups) {
        const px = pk.x * sx;
        const py = pk.y * sy;
        const r = 0.26 * unit;
        ctx.fillStyle = pk.kind === 'double' ? '#A855F7' : '#06B6D4';
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#FFFFFF';
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = `700 ${Math.round(r * 1.1)}px Outfit, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(pk.kind === 'double' ? '×2' : '🛡', px, py + 1);
      }

      // 6. Cowboy Players & CRT Bots
      const botCanvas = getCachedBotCanvas();
      for (const p of state.players) {
        const prevX = interpPlayerXRef.current.get(p.id) ?? p.x;
        const smoothX = prevX + (p.x - prevX) * Math.min(1, dt * 22);
        interpPlayerXRef.current.set(p.id, smoothX);

        const px = smoothX * sx;
        const py = 7.05 * sy;
        const r = 0.34 * unit;
        const pal = PLAYER_PALETTES[p.slotIndex % PLAYER_PALETTES.length];

        if (p.invulnTimer > 0 && Math.floor(timeSec * 12) % 2 === 0) {
          ctx.globalAlpha = 0.5;
        }

        if (p.hasShield) {
          ctx.strokeStyle = '#22D3EE';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(px, py, r + 6, 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.fillStyle = pal.hex;
        ctx.beginPath();
        ctx.arc(px, py, r * 1.05, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = p.id === localPlayerId ? 3 : 2.5;
        ctx.strokeStyle = '#FFFFFF';
        ctx.stroke();

        const sprSize = r * 2.25;
        const avatarCanvas = p.isBot ? botCanvas : getAvatarCanvas(p.avatarId);
        if (avatarCanvas) {
          const prevSmooth = ctx.imageSmoothingEnabled;
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(avatarCanvas, px - sprSize / 2, py - sprSize / 2, sprSize, sprSize);
          ctx.imageSmoothingEnabled = prevSmooth;
        }

        // Explorer / Cowboy Hat
        ctx.fillStyle = '#F59E0B';
        ctx.fillRect(px - r * 1.15, py - r * 0.98, r * 2.3, r * 0.28);
        ctx.fillStyle = '#D97706';
        ctx.fillRect(px - r * 0.65, py - r * 1.48, r * 1.3, r * 0.55);

        ctx.globalAlpha = 1;

        // Nameplate on lower dark strip
        ctx.font = `700 ${Math.max(10, Math.round(unit * 0.2))}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.name, px, floorPx + (height - floorPx) * 0.66);
      }

      // 7. Particles
      for (let i = particlesRef.current.length - 1; i >= 0; i--) {
        const pt = particlesRef.current[i];
        pt.life -= dt;
        if (pt.life <= 0) {
          particlesRef.current.splice(i, 1);
          continue;
        }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        ctx.globalAlpha = pt.life / pt.maxLife;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x * sx, pt.y * sy, pt.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      // 8. Popups
      for (let i = popupsRef.current.length - 1; i >= 0; i--) {
        const pop = popupsRef.current[i];
        pop.life -= dt;
        if (pop.life <= 0) {
          popupsRef.current.splice(i, 1);
          continue;
        }
        pop.y -= dt * 0.8;
        ctx.globalAlpha = Math.min(1, (pop.life / pop.maxLife) * 1.4);
        ctx.font = `800 ${Math.round(unit * 0.42)}px Outfit, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#0F172A';
        ctx.strokeText(pop.text, pop.x * sx, pop.y * sy);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(pop.text, pop.x * sx, pop.y * sy);
        ctx.globalAlpha = 1;
      }
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [localPlayerId]);

  const localPlayer = gameState.players.find((p) => p.id === localPlayerId);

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

      <div className="relative w-full aspect-[3/2] max-h-[62vh] mx-auto rounded-3xl overflow-hidden bg-[#0284C7] border-4 border-[#E6D9C3] shadow-lg">
        <canvas ref={canvasRef} className="w-full h-full block touch-pad" />

        {phase === 'COUNTDOWN' && (
          <div className="absolute inset-0 bg-slate-950/55 backdrop-blur-[2px] flex flex-col items-center justify-center text-white pointer-events-none">
            <p className="text-sm font-bold tracking-wide text-amber-300">
              ¡Divide las esferas con tu arpón y esquiva!
            </p>
            <p className="font-display text-7xl sm:text-8xl font-extrabold tabular-nums mt-2">
              {countdownRemaining > 0 ? countdownRemaining : '¡YA!'}
            </p>
          </div>
        )}
      </div>

      <div className="bg-[#FFFDF7] rounded-2xl border-2 border-[#E6D9C3] p-3 sm:p-4 flex items-center justify-between gap-4 shadow-sm">
        <div className="flex items-center gap-2 touch-pad">
          <button
            type="button"
            aria-label="Mover izquierda"
            onPointerDown={() => {
              touchDirsRef.current.left = true;
            }}
            onPointerUp={() => {
              touchDirsRef.current.left = false;
            }}
            onPointerLeave={() => {
              touchDirsRef.current.left = false;
            }}
            onPointerCancel={() => {
              touchDirsRef.current.left = false;
            }}
            className="min-h-[54px] min-w-[60px] rounded-xl bg-[#F3EAD8] active:bg-[#332924] active:text-white border-b-2 border-[#D6C7B2] text-[#332924] flex items-center justify-center touch-pad cursor-pointer"
          >
            <ArrowLeft size={22} />
          </button>
          <button
            type="button"
            aria-label="Mover derecha"
            onPointerDown={() => {
              touchDirsRef.current.right = true;
            }}
            onPointerUp={() => {
              touchDirsRef.current.right = false;
            }}
            onPointerLeave={() => {
              touchDirsRef.current.right = false;
            }}
            onPointerCancel={() => {
              touchDirsRef.current.right = false;
            }}
            className="min-h-[54px] min-w-[60px] rounded-xl bg-[#F3EAD8] active:bg-[#332924] active:text-white border-b-2 border-[#D6C7B2] text-[#332924] flex items-center justify-center touch-pad cursor-pointer"
          >
            <ArrowRight size={22} />
          </button>
        </div>

        <div className="hidden sm:flex flex-col items-center text-center px-4">
          <p className="text-xs font-bold text-[#332924]">
            Teclado: A / D o Flechas · Espacio para Disparar Arpón
          </p>
          <p className="text-xs font-semibold text-[#78685C] mt-1">
            {localPlayer?.doubleShotTimer && localPlayer.doubleShotTimer > 0
              ? `Arpón Doble activo (${localPlayer.doubleShotTimer.toFixed(1)}s)`
              : localPlayer?.hasShield
                ? 'Escudo protector equipado'
                : 'Arpón listo'}
          </p>
        </div>

        <button
          type="button"
          onPointerDown={() => {
            pendingActionRef.current = true;
          }}
          className="min-h-[60px] min-w-[126px] sm:min-w-[148px] px-5 py-3 rounded-2xl bg-[#38BDF8] hover:bg-[#0EA5E9] border-2 border-[#0284C7] border-b-4 active:translate-y-0.5 active:border-b-2 text-white font-display font-extrabold text-sm sm:text-base flex flex-col items-center justify-center gap-1 transition-all touch-pad cursor-pointer shrink-0"
        >
          <Crosshair size={20} />
          <span>Disparar</span>
        </button>
      </div>
    </div>
  );
}
