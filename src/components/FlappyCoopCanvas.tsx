import { Feather, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { arcadeAudio } from '../lib/audio.ts';
import { getCachedBotCanvas, loadBotSprite, useBotSpriteUrl } from '../lib/botSprite.ts';
import { getAvatarCanvas, getAvatarDataUrl } from '../lib/pixelSprites.ts';
import { drawFlappyCityBackdrop } from '../lib/stageArt.ts';
import {
  FlappyCoopState,
  PLAYER_PALETTES,
  PlayerInputState,
  RoomPhase,
} from '../shared/protocol.ts';

interface FlappyCoopCanvasProps {
  gameState: FlappyCoopState;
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
  life: number;
  maxLife: number;
}

export function FlappyCoopCanvas({
  gameState,
  phase,
  countdownRemaining,
  localPlayerId,
  isHost,
  isMuted,
  onToggleMute,
  onSendInput,
  onBackToLobby,
}: FlappyCoopCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const latestStateRef = useRef<FlappyCoopState>(gameState);
  const interpYRef = useRef<Map<string, number>>(new Map());
  const popupsRef = useRef<FloatingPopup[]>([]);
  const seenEventsRef = useRef<Set<string>>(new Set());
  const lastCountdownRef = useRef<number>(countdownRemaining);
  const lastPhaseRef = useRef<RoomPhase>(phase);
  const botSpriteUrl = useBotSpriteUrl();

  const pendingFlapRef = useRef<boolean>(false);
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

      if (ev.kind === 'switch') {
        arcadeAudio.playSquareBurst();
        popupsRef.current.push({
          x: ev.x,
          y: ev.y,
          text: '¡SYNC +30!',
          life: 1.0,
          maxLife: 1.0,
        });
      } else if (ev.kind === 'pipe') {
        arcadeAudio.playPaint();
      } else if (ev.kind === 'crash') {
        arcadeAudio.playSplash();
        popupsRef.current.push({
          x: ev.x,
          y: ev.y,
          text: '¡CHOCÓ!',
          life: 0.9,
          maxLife: 0.9,
        });
      } else if (ev.kind === 'flap') {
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
      if (['Space', 'ArrowUp', 'KeyW'].includes(e.code)) {
        e.preventDefault();
        if (!e.repeat) {
          pendingFlapRef.current = true;
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);

    const timer = window.setInterval(() => {
      if (lastPhaseRef.current !== 'PLAYING') return;
      if (!pendingFlapRef.current) return;
      pendingFlapRef.current = false;
      seqRef.current += 1;
      onSendInput({ dx: 0, dy: 0, actionPressed: true, seq: seqRef.current });
    }, 25);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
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
        const targetW = Math.max(280, Math.round(rect.width * dpr));
        const targetH = Math.max(180, Math.round(rect.height * dpr));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          drawFlappy(ctx, targetW, targetH, dt, now / 1000);
        }
      }
      rafId = window.requestAnimationFrame(render);
    };

    const drawCylindricalPipe = (
      ctx: CanvasRenderingContext2D,
      x: number,
      y: number,
      w: number,
      h: number,
      capAtBottom: boolean
    ) => {
      if (h <= 0) return;
      const grad = ctx.createLinearGradient(x, 0, x + w, 0);
      grad.addColorStop(0, '#15803D');
      grad.addColorStop(0.22, '#86EFAC');
      grad.addColorStop(0.45, '#4ADE80');
      grad.addColorStop(0.85, '#22C55E');
      grad.addColorStop(1, '#14532D');

      ctx.fillStyle = grad;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(x, y, w, h);

      // Flared pipe lip cap
      const capH = Math.min(20, Math.max(14, w * 0.34));
      const capY = capAtBottom ? y + h - capH : y;
      const capGrad = ctx.createLinearGradient(x - 5, 0, x + w + 5, 0);
      capGrad.addColorStop(0, '#15803D');
      capGrad.addColorStop(0.22, '#BBF7D0');
      capGrad.addColorStop(0.5, '#4ADE80');
      capGrad.addColorStop(1, '#14532D');
      ctx.fillStyle = capGrad;
      ctx.fillRect(x - 5, capY, w + 10, capH);
      ctx.strokeRect(x - 5, capY, w + 10, capH);
    };

    const drawFlappy = (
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
      const groundY = (state.worldHeight - 0.55) * sy;

      // 1. Classic Flappy City + Clouds + Bushes Sky Backdrop
      drawFlappyCityBackdrop(ctx, width, height, groundY, timeSec);

      // 2. Glossy Cylindrical Green Pipes & Sync Switch Gates
      const pipeW = 0.88 * sx;
      for (const pipe of state.pipes) {
        const px = pipe.x * sx;
        const gapTop = (pipe.gapY - pipe.gapHeight / 2) * sy;
        const gapBot = (pipe.gapY + pipe.gapHeight / 2) * sy;

        drawCylindricalPipe(ctx, px - pipeW / 2, 0, pipeW, gapTop, true);
        drawCylindricalPipe(ctx, px - pipeW / 2, gapBot, pipeW, groundY - gapBot, false);

        if (pipe.hasGate) {
          const swPal = PLAYER_PALETTES[pipe.switchColorSlot % PLAYER_PALETTES.length];
          if (!pipe.gateOpen) {
            // Laser Barrier Gate
            ctx.strokeStyle = swPal.hex;
            ctx.lineWidth = 7;
            ctx.beginPath();
            ctx.moveTo(px, gapTop);
            ctx.lineTo(px, gapBot);
            ctx.stroke();

            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 2;
            ctx.stroke();

            // Switch Ring Ahead
            const rx = pipe.switchX * sx;
            const ry = pipe.switchY * sy;
            const ringR = 0.44 * unit;
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 6;
            ctx.beginPath();
            ctx.arc(rx, ry, ringR, 0, Math.PI * 2);
            ctx.stroke();
            ctx.strokeStyle = swPal.hex;
            ctx.lineWidth = 3.5;
            ctx.stroke();

            ctx.fillStyle = swPal.hex;
            ctx.font = `800 ${Math.round(ringR * 0.75)}px Outfit, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('★', rx, ry + 1);
          }
        }
      }

      // 3. Classic Diagonal Striped Grass Strip + Tan Ground
      const grassH = Math.max(12, 0.2 * sy);
      ctx.fillStyle = '#E7D59C';
      ctx.fillRect(0, groundY, width, height - groundY);

      ctx.fillStyle = '#84CC16';
      ctx.fillRect(0, groundY, width, grassH);

      // Diagonal scrolling stripes on grass lip
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, groundY, width, grassH);
      ctx.clip();
      ctx.fillStyle = '#65A30D';
      const stripeSpacing = 22;
      const offset = (timeSec * 120) % stripeSpacing;
      for (let x = -stripeSpacing * 2; x < width + stripeSpacing * 2; x += stripeSpacing) {
        ctx.beginPath();
        ctx.moveTo(x - offset, groundY + grassH);
        ctx.lineTo(x - offset + 10, groundY);
        ctx.lineTo(x - offset + 20, groundY);
        ctx.lineTo(x - offset + 10, groundY + grassH);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      ctx.strokeStyle = '#365314';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, groundY);
      ctx.lineTo(width, groundY);
      ctx.moveTo(0, groundY + grassH);
      ctx.lineTo(width, groundY + grassH);
      ctx.stroke();

      // 4. Birds & Winged CRT Bots
      const botCanvas = getCachedBotCanvas();
      for (const bird of state.players) {
        if (!bird.alive) continue;

        const prevY = interpYRef.current.get(bird.id) ?? bird.y;
        const smoothY = prevY + (bird.y - prevY) * Math.min(1, dt * 24);
        interpYRef.current.set(bird.id, smoothY);

        const bx = state.birdX * sx;
        const by = smoothY * sy;
        const r = 0.28 * unit;
        const pal = PLAYER_PALETTES[bird.slotIndex % PLAYER_PALETTES.length];
        const wingOffset = Math.sin(timeSec * 18 + bird.slotIndex) * r * 0.25;

        if (bird.invulnTimer > 0 && Math.floor(timeSec * 12) % 2 === 0) {
          ctx.globalAlpha = 0.55;
        }

        // Wing behind character
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#1E293B';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(bx - r * 0.72, by + wingOffset, r * 0.54, r * 0.32, -0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Colored player slot halo
        ctx.fillStyle = pal.hex;
        ctx.beginPath();
        ctx.arc(bx, by, r * 1.04, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = bird.id === localPlayerId ? 3 : 2.5;
        ctx.strokeStyle = '#FFFFFF';
        ctx.stroke();

        const sprSize = r * 2.25;
        const avatarCanvas = bird.isBot ? botCanvas : getAvatarCanvas(bird.avatarId);
        if (avatarCanvas) {
          const prevSmooth = ctx.imageSmoothingEnabled;
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(avatarCanvas, bx - sprSize / 2, by - sprSize / 2, sprSize, sprSize);
          ctx.imageSmoothingEnabled = prevSmooth;
        }

        ctx.globalAlpha = 1;

        // Nameplate
        ctx.font = `700 ${Math.max(10, Math.round(unit * 0.2))}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
        const tw = ctx.measureText(bird.name).width + 8;
        ctx.fillRect(bx - tw / 2, by - r - 21, tw, 15);
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(bird.name, bx, by - r - 13);
      }

      // 5. Popups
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

  const triggerFlap = () => {
    pendingFlapRef.current = true;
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
          <span className="text-xs font-extrabold text-[#0369A1] tabular-nums hidden sm:inline">
            Sync equipo: {gameState.teamSyncCount}
          </span>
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

      <div
        onPointerDown={triggerFlap}
        className="relative w-full aspect-[14/9] max-h-[62vh] mx-auto rounded-3xl overflow-hidden bg-sky-600 border-4 border-[#E6D9C3] shadow-lg cursor-pointer touch-pad"
      >
        <canvas ref={canvasRef} className="w-full h-full block touch-pad" />

        {phase === 'COUNTDOWN' && (
          <div className="absolute inset-0 bg-slate-950/55 backdrop-blur-[2px] flex flex-col items-center justify-center text-white pointer-events-none">
            <p className="text-sm font-bold tracking-wide text-sky-300">
              ¡Crucen los anillos para abrir las compuertas juntos!
            </p>
            <p className="font-display text-7xl sm:text-8xl font-extrabold tabular-nums mt-2">
              {countdownRemaining > 0 ? countdownRemaining : '¡YA!'}
            </p>
          </div>
        )}
      </div>

      <div className="bg-[#FFFDF7] rounded-2xl border-2 border-[#E6D9C3] p-3 sm:p-4 flex items-center justify-between gap-4 shadow-sm">
        <div className="text-xs sm:text-sm text-[#6B5B50]">
          <p className="font-bold text-[#332924]">
            Controles: Espacio / Flecha Arriba / Clic o toque en pantalla
          </p>
          <p className="text-xs font-semibold text-[#78685C] mt-0.5">
            Si tocas un anillo interruptor, abres el paso láser y todo el equipo suma puntos.
          </p>
        </div>

        <button
          type="button"
          onPointerDown={triggerFlap}
          className="min-h-[60px] min-w-[140px] px-6 py-3 rounded-2xl bg-[#A7F3D0] hover:bg-[#6EE7B7] border-2 border-[#34D399] border-b-4 active:translate-y-0.5 active:border-b-2 text-[#064E3B] font-display font-extrabold text-base flex items-center justify-center gap-2 transition-all touch-pad cursor-pointer shrink-0"
        >
          <Feather size={20} />
          <span>Aletear</span>
        </button>
      </div>
    </div>
  );
}
