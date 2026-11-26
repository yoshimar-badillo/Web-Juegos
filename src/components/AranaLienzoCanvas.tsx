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
import { getCachedBotCanvas, loadBotSprite, useBotSpriteUrl } from '../lib/botSprite.ts';
import {
  getAvatarCanvas,
  getAvatarDataUrl,
  getEnemySpriteCanvas,
} from '../lib/pixelSprites.ts';
import { getReadyRevealImage, preloadRevealImages } from '../lib/stageArt.ts';
import {
  AranaLienzoState,
  PLAYER_PALETTES,
  PlayerInputState,
  RoomPhase,
} from '../shared/protocol.ts';

interface AranaLienzoCanvasProps {
  gameState: AranaLienzoState;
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

function getFallbackArtworkColor(col: number, row: number, cols: number, rows: number): string {
  const nx = col / cols - 0.5;
  const ny = row / rows - 0.5;
  const dist = Math.hypot(nx, ny);
  const angle = Math.atan2(ny, nx);
  const hue = Math.round(((angle / (Math.PI * 2) + 0.5) * 360 + dist * 240) % 360);
  const light = Math.round(52 + Math.sin(dist * 18) * 12);
  return `hsl(${hue}, 78%, ${light}%)`;
}

export function AranaLienzoCanvas({
  gameState,
  phase,
  countdownRemaining,
  localPlayerId,
  isHost,
  isMuted,
  onToggleMute,
  onSendInput,
  onBackToLobby,
}: AranaLienzoCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const latestStateRef = useRef<AranaLienzoState>(gameState);
  const interpPosRef = useRef<Map<string, { x: number; y: number }>>(new Map());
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
    preloadRevealImages();
  }, []);

  useEffect(() => {
    latestStateRef.current = gameState;

    for (const ev of gameState.recentEvents) {
      if (seenEventsRef.current.has(ev.id)) continue;
      seenEventsRef.current.add(ev.id);
      if (seenEventsRef.current.size > 150) seenEventsRef.current.clear();

      if (ev.kind === 'claim') {
        arcadeAudio.playSquareBurst();
        popupsRef.current.push({
          x: ev.x,
          y: ev.y,
          text: `+${ev.points}!`,
          life: 1.0,
          maxLife: 1.0,
        });
      } else if (ev.kind === 'cut') {
        arcadeAudio.playBolt();
        popupsRef.current.push({
          x: ev.x,
          y: ev.y,
          text: ev.points > 0 ? `¡CORTE +${ev.points}!` : '¡Hilo roto!',
          life: 0.9,
          maxLife: 0.9,
        });
      } else if (ev.kind === 'sprint') {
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
        const targetW = Math.max(280, Math.round(rect.width * dpr));
        const targetH = Math.max(200, Math.round(rect.height * dpr));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          drawSpiderCanvas(ctx, targetW, targetH, dt, now / 1000);
        }
      }
      rafId = window.requestAnimationFrame(render);
    };

    const drawSpiderCanvas = (
      ctx: CanvasRenderingContext2D,
      width: number,
      height: number,
      dt: number,
      timeSec: number
    ) => {
      const state = latestStateRef.current;
      const cellW = width / state.gridCols;
      const cellH = height / state.gridRows;

      // 1. Draw Underlying Illustration Artwork across full canvas
      const revealImg = getReadyRevealImage(0);
      if (revealImg) {
        ctx.drawImage(revealImg, 0, 0, width, height);
      } else {
        for (let r = 0; r < state.gridRows; r++) {
          for (let c = 0; c < state.gridCols; c++) {
            ctx.fillStyle = getFallbackArtworkColor(c, r, state.gridCols, state.gridRows);
            ctx.fillRect(c * cellW, r * cellH, cellW + 0.6, cellH + 0.6);
          }
        }
      }

      // 2. Mask unclaimed cells with Gals Panic purple/slate veil & frame perimeter
      for (let r = 0; r < state.gridRows; r++) {
        for (let c = 0; c < state.gridCols; c++) {
          const owner = state.claimedOwners[r * state.gridCols + c];
          const x = c * cellW;
          const y = r * cellH;

          if (owner === -1) {
            ctx.fillStyle = (c + r) % 2 === 0 ? '#4C1D95' : '#3B0764';
            ctx.fillRect(x, y, cellW + 0.7, cellH + 0.7);
          } else if (owner === 9) {
            ctx.fillStyle = '#1E293B';
            ctx.fillRect(x, y, cellW + 0.7, cellH + 0.7);
          } else {
            const pal = PLAYER_PALETTES[owner % PLAYER_PALETTES.length];
            ctx.fillStyle = `${pal.hex}2A`;
            ctx.fillRect(x, y, cellW + 0.5, cellH + 0.5);
          }
        }
      }

      // 3. Draw crisp white silk edges along revealed boundaries
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let r = 0; r < state.gridRows; r++) {
        for (let c = 0; c < state.gridCols; c++) {
          const owner = state.claimedOwners[r * state.gridCols + c];
          if (owner === -1) continue;
          const x = c * cellW;
          const y = r * cellH;
          if (c + 1 < state.gridCols && state.claimedOwners[r * state.gridCols + (c + 1)] === -1) {
            ctx.moveTo(x + cellW, y);
            ctx.lineTo(x + cellW, y + cellH);
          }
          if (c - 1 >= 0 && state.claimedOwners[r * state.gridCols + (c - 1)] === -1) {
            ctx.moveTo(x, y);
            ctx.lineTo(x, y + cellH);
          }
          if (r + 1 < state.gridRows && state.claimedOwners[(r + 1) * state.gridCols + c] === -1) {
            ctx.moveTo(x, y + cellH);
            ctx.lineTo(x + cellW, y + cellH);
          }
          if (r - 1 >= 0 && state.claimedOwners[(r - 1) * state.gridCols + c] === -1) {
            ctx.moveTo(x, y);
            ctx.lineTo(x + cellW, y);
          }
        }
      }
      ctx.stroke();

      // Decorative corner cobweb accent (top-left)
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 1.2;
      for (let ring = 1; ring <= 3; ring++) {
        ctx.beginPath();
        ctx.arc(0, 0, ring * cellW * 2.2, 0, Math.PI / 2);
        ctx.stroke();
      }
      for (let ray = 1; ray <= 3; ray++) {
        const ang = (ray * Math.PI) / 8;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(ang) * cellW * 6.8, Math.sin(ang) * cellW * 6.8);
        ctx.stroke();
      }

      // 4. Active silk trails
      for (const p of state.players) {
        if (!p.drawing || p.trail.length === 0) continue;
        const pal = PLAYER_PALETTES[p.slotIndex % PLAYER_PALETTES.length];
        ctx.strokeStyle = pal.hex;
        ctx.lineWidth = Math.max(4, Math.min(cellW, cellH) * 0.44);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        p.trail.forEach((cell, idx) => {
          const tx = (cell.col + 0.5) * cellW;
          const ty = (cell.row + 0.5) * cellH;
          if (idx === 0) ctx.moveTo(tx, ty);
          else ctx.lineTo(tx, ty);
        });
        ctx.stroke();

        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      // 5. Patrolling Pixel-Art Enemies (Bat / Beetle / Skull)
      for (const orb of state.orbs) {
        const ox = orb.x * cellW;
        const oy = orb.y * cellH;
        const r = Math.min(cellW, cellH) * 0.58;
        const frame = Math.floor(timeSec * 8);
        const enemyKind = orb.kind ?? 'bat';
        const enemySprite = getEnemySpriteCanvas(enemyKind, frame);
        const bob = Math.sin(timeSec * 7 + ox * 0.05) * 2.5;

        // Subtle danger aura
        ctx.fillStyle =
          enemyKind === 'bat'
            ? 'rgba(168, 85, 247, 0.28)'
            : enemyKind === 'slime' || enemyKind === 'goblin' || enemyKind === 'beetle'
              ? 'rgba(34, 197, 94, 0.28)'
              : 'rgba(248, 250, 252, 0.24)';
        ctx.beginPath();
        ctx.arc(ox, oy + bob, r * 1.18, 0, Math.PI * 2);
        ctx.fill();

        if (enemySprite) {
          const prevSmooth = ctx.imageSmoothingEnabled;
          ctx.imageSmoothingEnabled = false;
          const aspect = enemySprite.width / enemySprite.height;
          const sprH = enemyKind === 'bat' ? r * 2.1 : r * 2.35;
          const sprW = sprH * aspect;
          ctx.drawImage(enemySprite, ox - sprW / 2, oy - sprH / 2 + bob, sprW, sprH);
          ctx.imageSmoothingEnabled = prevSmooth;
        } else {
          ctx.fillStyle = '#EF4444';
          ctx.beginPath();
          ctx.arc(ox, oy, r * 0.72, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 6. Spiders with Selectable Pixel Avatars & CRT Bots
      const botCanvas = getCachedBotCanvas();
      for (const p of state.players) {
        let interp = interpPosRef.current.get(p.id);
        if (!interp) {
          interp = { x: p.x, y: p.y };
          interpPosRef.current.set(p.id, interp);
        } else {
          const f = Math.min(1, dt * 20);
          interp.x += (p.x - interp.x) * f;
          interp.y += (p.y - interp.y) * f;
        }

        const px = interp.x * cellW;
        const py = interp.y * cellH;
        const r = Math.min(cellW, cellH) * 0.56;
        const pal = PLAYER_PALETTES[p.slotIndex % PLAYER_PALETTES.length];

        if (p.invulnTimer > 0 && Math.floor(timeSec * 12) % 2 === 0) {
          ctx.globalAlpha = 0.55;
        }

        // 8 Spider legs
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        for (const side of [-1, 1]) {
          for (let l = -1.5; l <= 1.5; l += 1) {
            const wig = Math.sin(timeSec * 16 + l) * 2;
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.lineTo(px + side * r * 1.45, py + l * r * 0.45 + wig);
            ctx.stroke();
          }
        }

        // Colored player slot ring
        ctx.fillStyle = pal.hex;
        ctx.beginPath();
        ctx.arc(px, py, r * 1.06, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = p.id === localPlayerId ? 3 : 2;
        ctx.strokeStyle = '#FFFFFF';
        ctx.stroke();

        const sprSize = r * 2.2;
        const avatarCanvas = p.isBot ? botCanvas : getAvatarCanvas(p.avatarId);
        if (avatarCanvas) {
          const prevSmooth = ctx.imageSmoothingEnabled;
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(avatarCanvas, px - sprSize / 2, py - sprSize / 2, sprSize, sprSize);
          ctx.imageSmoothingEnabled = prevSmooth;
        }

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
        pop.y -= dt * 1.4;
        ctx.globalAlpha = Math.min(1, (pop.life / pop.maxLife) * 1.4);
        ctx.font = `800 ${Math.round(Math.min(cellW, cellH) * 0.9)}px Outfit, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#0F172A';
        ctx.strokeText(pop.text, pop.x * cellW, pop.y * cellH);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(pop.text, pop.x * cellW, pop.y * cellH);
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

  const revealPct = Math.min(100, Math.max(0, gameState.revealedPercent));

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

        <div className="flex items-center gap-3 ml-auto">
          {/* Gals Panic style % Reveal Meter */}
          <div className="hidden sm:flex flex-col gap-0.5 min-w-[130px]">
            <div className="flex items-center justify-between text-[11px] font-extrabold text-[#332924] tabular-nums">
              <span>REVELADO</span>
              <span>{revealPct}% / 88%</span>
            </div>
            <div className="h-2.5 rounded-full bg-[#E6D9C3] overflow-hidden border border-[#C7B69C]">
              <div
                style={{ width: `${Math.min(100, (revealPct / 88) * 100)}%` }}
                className="h-full bg-[#FACC15] transition-all"
              />
            </div>
          </div>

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

      <div className="relative w-full aspect-[7/5] max-h-[62vh] mx-auto rounded-3xl overflow-hidden bg-[#3B0764] border-4 border-[#E6D9C3] shadow-lg">
        <canvas ref={canvasRef} className="w-full h-full block touch-pad" />

        {phase === 'COUNTDOWN' && (
          <div className="absolute inset-0 bg-slate-950/55 backdrop-blur-[2px] flex flex-col items-center justify-center text-white pointer-events-none">
            <p className="text-sm font-bold tracking-wide text-emerald-300">
              ¡Teje áreas cerradas para revelar la ilustración!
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
            Teclado: WASD / Flechas · Espacio para Sprint de Seda
          </p>
          <p className="text-xs font-semibold text-[#78685C] mt-1">
            {localPlayer && localPlayer.sprintCooldown > 0
              ? `Recargando sprint (${localPlayer.sprintCooldown.toFixed(1)}s)`
              : 'Sprint de Seda listo'}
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
          <span>Sprint</span>
        </button>
      </div>
    </div>
  );
}
