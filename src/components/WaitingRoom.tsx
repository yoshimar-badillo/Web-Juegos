import { Check, Copy, Link2, Play, Plus, Trash2, Volume2, VolumeX } from 'lucide-react';
import { useState } from 'react';
import { useBotSpriteUrl } from '../lib/botSprite.ts';
import { AVATAR_CATALOG, getAvatarDataUrl } from '../lib/pixelSprites.ts';
import { ConnectionStatus } from '../lib/wsClient.ts';
import {
  AvatarId,
  BotDifficulty,
  MINIGAME_CATALOG,
  MinigameId,
  PLAYER_PALETTES,
  RoomSnapshot,
} from '../shared/protocol.ts';
import { PlayerEmblem } from './PlayerEmblem.tsx';

interface WaitingRoomProps {
  snapshot: RoomSnapshot;
  localPlayerId: string | null;
  status: ConnectionStatus;
  latencyMs: number | null;
  errorMessage: string | null;
  isMuted: boolean;
  onToggleMute: () => void;
  onSetAvatar: (avatarId: AvatarId) => void;
  onAddBot: (difficulty: BotDifficulty) => void;
  onRemoveBot: (slotIndex: number) => void;
  onSelectGame: (gameId: MinigameId) => void;
  onUpdateDuration: (seconds: number) => void;
  onStartGame: () => void;
}

export function WaitingRoom({
  snapshot,
  localPlayerId,
  status,
  latencyMs,
  errorMessage,
  isMuted,
  onToggleMute,
  onSetAvatar,
  onAddBot,
  onRemoveBot,
  onSelectGame,
  onUpdateDuration,
  onStartGame,
}: WaitingRoomProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>('normal');
  const botSpriteUrl = useBotSpriteUrl();
  const localPlayer = snapshot.players.find((p) => p.id === localPlayerId);

  const isHost = Boolean(localPlayerId && snapshot.hostId === localPlayerId);
  const selectedGame =
    MINIGAME_CATALOG.find((g) => g.id === snapshot.selectedGameId) ?? MINIGAME_CATALOG[0];
  const slots = [0, 1, 2, 3];
  const canStart = snapshot.players.length >= 2;

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(snapshot.roomCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const copyInviteLink = async () => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('room', snapshot.roomCode);
      await navigator.clipboard.writeText(url.toString());
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <main className="flex-1 bg-gradient-to-b from-[#DFF4FF] via-[#FFF9EE] to-[#FEF3C7]/40 px-4 sm:px-6 py-6 sm:py-8">
      <div className="max-w-6xl mx-auto">
        {/* Room Header Card */}
        <section className="bg-[#FFFDF7] rounded-[30px] border-2 border-[#E6D9C3] p-5 sm:p-7 shadow-md">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div>
              <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-[#78685C]">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      status === 'connected'
                        ? 'bg-emerald-500'
                        : status === 'reconnecting'
                          ? 'bg-amber-500 animate-pulse'
                          : 'bg-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                  <span>
                    {status === 'connected'
                      ? 'Conectado en tiempo real'
                      : status === 'reconnecting'
                        ? 'Reconectando...'
                        : 'Conectando...'}
                  </span>
                </span>
                {latencyMs !== null && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{latencyMs} ms</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{snapshot.players.length}/4 en sala</span>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-4">
                <div className="bg-[#FFF9EE] border-2 border-[#E6D9C3] rounded-2xl px-4 py-2">
                  <p className="text-[11px] font-bold text-[#78685C]">Código de Sala</p>
                  <p className="font-mono text-3xl sm:text-4xl font-bold tracking-[0.2em] text-[#332924]">
                    {snapshot.roomCode}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={copyCode}
                    className="min-h-[42px] px-3.5 py-2 rounded-2xl bg-[#BAE6FD] hover:bg-[#7DD3FC] border-2 border-[#38BDF8] border-b-4 active:translate-y-0.5 active:border-b-2 text-[#0C4A6E] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer"
                  >
                    {copiedCode ? <Check size={16} /> : <Copy size={16} />}
                    <span>{copiedCode ? 'Copiado' : 'Copiar código'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={copyInviteLink}
                    className="min-h-[42px] px-3.5 py-2 rounded-2xl bg-[#FDE68A] hover:bg-[#FCD34D] border-2 border-[#FBBF24] border-b-4 active:translate-y-0.5 active:border-b-2 text-[#78350F] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer"
                  >
                    {copiedLink ? <Check size={16} /> : <Link2 size={16} />}
                    <span>{copiedLink ? 'Enlace listo' : 'Compartir enlace'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onToggleMute}
                    aria-label={isMuted ? 'Activar sonido' : 'Silenciar sonido'}
                    className="min-h-[42px] min-w-[42px] rounded-2xl bg-[#F3EAD8] hover:bg-[#E6D9C3] text-[#332924] flex items-center justify-center transition-colors cursor-pointer"
                  >
                    {isMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-col items-stretch sm:items-end gap-3">
              <div className="sm:text-right">
                <p className="text-xs font-bold text-[#78685C]">Juego en Turno</p>
                <p className="font-display text-xl font-extrabold text-[#332924]">
                  {selectedGame.title} · {snapshot.config.durationSeconds}s
                </p>
              </div>

              {isHost ? (
                <button
                  type="button"
                  disabled={!canStart}
                  onClick={onStartGame}
                  className="min-h-[50px] px-7 py-3 rounded-2xl bg-[#A7F3D0] hover:bg-[#6EE7B7] disabled:bg-slate-200 disabled:border-slate-300 disabled:text-slate-500 border-2 border-[#34D399] border-b-4 active:translate-y-0.5 active:border-b-2 text-[#064E3B] font-display font-extrabold text-base inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <Play size={18} fill="currentColor" aria-hidden="true" />
                  <span>¡Iniciar Partida!</span>
                </button>
              ) : (
                <p className="text-sm font-bold text-[#6B5B50]">
                  Esperando al anfitrión...
                </p>
              )}
            </div>
          </div>

          {errorMessage && (
            <p role="alert" className="mt-4 text-sm font-bold text-red-600">
              {errorMessage}
            </p>
          )}

          {!canStart && (
            <p className="mt-4 text-sm text-[#92400E] font-semibold">
              Se necesitan al menos 2 participantes para empezar. Comparte el código{' '}
              <strong className="font-mono">{snapshot.roomCode}</strong> o agrega un Bot IA.
            </p>
          )}
        </section>

        {/* Players & Game Cartridge Selector */}
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h2 className="font-display text-xl font-extrabold text-[#332924]">
                Jugadores en Sala (2–4)
              </h2>
              {isHost && snapshot.players.length < 4 && (
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Dificultad del Bot"
                    value={botDifficulty}
                    onChange={(e) => setBotDifficulty(e.target.value as BotDifficulty)}
                    className="min-h-[40px] px-3 py-1.5 rounded-2xl border-2 border-[#E6D9C3] bg-white text-xs sm:text-sm font-bold text-[#332924]"
                  >
                    <option value="easy">Bot Fácil</option>
                    <option value="normal">Bot Normal</option>
                    <option value="hard">Bot Difícil</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => onAddBot(botDifficulty)}
                    className="min-h-[40px] px-4 py-2 rounded-2xl bg-[#FDE68A] hover:bg-[#FCD34D] border-2 border-[#FBBF24] border-b-4 active:translate-y-0.5 active:border-b-2 text-[#78350F] text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
                  >
                    <Plus size={16} aria-hidden="true" />
                    <span>Agregar Bot</span>
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {slots.map((slotIndex) => {
                const palette = PLAYER_PALETTES[slotIndex];
                const player = snapshot.players.find((p) => p.slotIndex === slotIndex);
                const isMe = Boolean(player && player.id === localPlayerId);
                const isSlotHost = Boolean(player && player.id === snapshot.hostId);

                return (
                  <div
                    key={slotIndex}
                    className={`rounded-3xl border-2 p-4 flex items-center justify-between gap-3 ${
                      player
                        ? 'bg-[#FFFDF7] border-[#E6D9C3] shadow-sm'
                        : 'bg-white/50 border-dashed border-[#D6C7B2]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        style={{
                          backgroundColor: player
                            ? player.isBot
                              ? '#FFF9EE'
                              : palette.hex
                            : '#E2E8F0',
                          borderColor: player ? palette.hex : '#CBD5E1',
                        }}
                        className="w-13 h-13 rounded-2xl border-2 text-white flex items-center justify-center shrink-0 overflow-hidden p-1"
                      >
                        {player?.isBot ? (
                          <img
                            src={botSpriteUrl}
                            alt="Robot Bot"
                            className="w-full h-full object-contain [image-rendering:pixelated]"
                          />
                        ) : player ? (
                          <img
                            src={getAvatarDataUrl(player.avatarId)}
                            alt={player.name}
                            className="w-full h-full object-contain [image-rendering:pixelated]"
                          />
                        ) : (
                          <PlayerEmblem slotIndex={slotIndex} size={22} />
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="font-display font-extrabold text-[#332924] truncate">
                            {player ? player.name : `Puesto ${slotIndex + 1}`}
                          </p>
                          {isMe && (
                            <span className="text-xs font-extrabold text-[#2563EB] shrink-0">
                              (Tú)
                            </span>
                          )}
                        </div>

                        <div className="text-xs font-semibold text-[#78685C] mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span>{palette.name}</span>
                          {player && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>
                                {player.isBot
                                  ? `Bot (${
                                      player.botDifficulty === 'hard'
                                        ? 'Difícil'
                                        : player.botDifficulty === 'easy'
                                          ? 'Fácil'
                                          : 'Normal'
                                    })`
                                  : isSlotHost
                                    ? 'Anfitrión'
                                    : player.connected
                                      ? 'Listo'
                                      : 'Reconectando'}
                              </span>
                              {player.totalScore > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="tabular-nums font-bold text-[#332924]">
                                    {player.totalScore} pts
                                  </span>
                                </>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {isHost && player?.isBot && (
                      <button
                        type="button"
                        onClick={() => onRemoveBot(slotIndex)}
                        aria-label={`Quitar ${player.name}`}
                        className="min-h-[38px] min-w-[38px] rounded-xl bg-[#FECACA]/70 hover:bg-[#FCA5A5] text-[#7F1D1D] flex items-center justify-center transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {localPlayer && (
              <div className="mt-4 bg-[#FFFDF7] rounded-2xl border-2 border-[#E6D9C3] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-extrabold text-[#6B5B50]">
                  Tu Personaje en Partida:
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {AVATAR_CATALOG.map((av) => {
                    const selected = (localPlayer.avatarId ?? 'pixel-cat') === av.id;
                    const url = getAvatarDataUrl(av.id);
                    return (
                      <button
                        key={av.id}
                        type="button"
                        onClick={() => onSetAvatar(av.id)}
                        title={av.label}
                        aria-label={`Cambiar a ${av.label}`}
                        style={{ backgroundColor: av.bgHex }}
                        className={`w-9 h-9 rounded-xl border-2 p-1 flex items-center justify-center transition-all cursor-pointer ${
                          selected
                            ? 'border-[#332924] ring-2 ring-[#34D399] scale-105'
                            : 'border-[#E6D9C3] opacity-80 hover:opacity-100'
                        }`}
                      >
                        {url && (
                          <img
                            src={url}
                            alt={av.label}
                            className="w-full h-full object-contain [image-rendering:pixelated]"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          <aside className="lg:col-span-5 bg-[#FFFDF7] rounded-[30px] border-2 border-[#E6D9C3] p-5 sm:p-6 flex flex-col justify-between shadow-sm">
            <div>
              <p className="text-xs font-bold text-[#78685C] mb-2.5">
                Cambiar Minijuego (6 disponibles)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-5">
                {MINIGAME_CATALOG.filter((g) => g.status === 'playable').map((game) => {
                  const active = game.id === snapshot.selectedGameId;
                  return (
                    <button
                      key={game.id}
                      type="button"
                      disabled={!isHost}
                      onClick={() => onSelectGame(game.id)}
                      className={`text-left px-3 py-2.5 rounded-2xl border-2 transition-all ${
                        active
                          ? 'bg-[#BAE6FD]/60 border-[#38BDF8] text-[#0C4A6E]'
                          : 'bg-white border-[#E6D9C3] text-[#332924] hover:bg-[#FFF9EE]'
                      } ${!isHost ? 'opacity-85 cursor-default' : 'cursor-pointer'}`}
                    >
                      <p className="font-display font-extrabold text-sm">{game.title}</p>
                      <p className="text-[11px] font-semibold opacity-75 truncate">
                        {game.genre}
                      </p>
                    </button>
                  );
                })}
              </div>

              <h3 className="font-display text-base font-extrabold text-[#332924]">
                Reglas: {selectedGame.title}
              </h3>
              <ul className="mt-2 space-y-1.5 text-xs text-[#574A42]">
                {selectedGame.rules.map((rule, idx) => (
                  <li key={idx} className="leading-relaxed">
                    <strong className="text-[#332924] mr-1">{idx + 1}.</strong>
                    {rule}
                  </li>
                ))}
              </ul>

              <div className="mt-5 pt-4 border-t-2 border-[#F3EAD8]">
                <p className="text-xs font-bold text-[#78685C] mb-2">Duración de la ronda</p>
                <div className="grid grid-cols-3 gap-2">
                  {[45, 60, 90].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      disabled={!isHost}
                      onClick={() => onUpdateDuration(sec)}
                      className={`min-h-[38px] rounded-2xl text-xs sm:text-sm font-extrabold tabular-nums border-2 transition-all ${
                        snapshot.config.durationSeconds === sec
                          ? 'bg-[#332924] border-[#332924] text-white'
                          : 'bg-white border-[#E6D9C3] text-[#332924] hover:bg-[#FFF9EE]'
                      } ${!isHost ? 'opacity-70 cursor-default' : 'cursor-pointer'}`}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}
