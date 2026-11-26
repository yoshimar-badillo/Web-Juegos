import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Gamepad2,
  Globe,
  KeyRound,
  Play,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { FormEvent, useState } from 'react';
import { useBotSpriteUrl } from '../lib/botSprite.ts';
import { AVATAR_CATALOG, getAvatarDataUrl } from '../lib/pixelSprites.ts';
import {
  AvatarId,
  MINIGAME_CATALOG,
  MinigameCatalogEntry,
  MinigameId,
  PLAYER_PALETTES,
} from '../shared/protocol.ts';
import { PlayerEmblem } from './PlayerEmblem.tsx';

interface LobbyHomeProps {
  playerName: string;
  onChangeName: (name: string) => void;
  avatarId: AvatarId;
  onChangeAvatar: (avatar: AvatarId) => void;
  onCreateRoom: (gameId?: MinigameId) => void;
  onJoinRoom: (code: string) => void;
  isCreating: boolean;
  isMuted: boolean;
  onToggleMute: () => void;
  initialJoinCode?: string;
  joinError?: string | null;
  showCatalogModal: boolean;
  setShowCatalogModal: (v: boolean) => void;
  showHowToModal: boolean;
  setShowHowToModal: (v: boolean) => void;
}

export function LobbyHome({
  playerName,
  onChangeName,
  avatarId,
  onChangeAvatar,
  onCreateRoom,
  onJoinRoom,
  isCreating,
  isMuted,
  onToggleMute,
  initialJoinCode = '',
  joinError = null,
  showCatalogModal,
  setShowCatalogModal,
  showHowToModal,
  setShowHowToModal,
}: LobbyHomeProps) {
  const [menuScreen, setMenuScreen] = useState<'main' | 'online'>('main');
  const [joinCode, setJoinCode] = useState(initialJoinCode);
  const [selectedStartGame, setSelectedStartGame] = useState<MinigameId>('cuadro-boom');
  const [selectedInfoGame, setSelectedInfoGame] = useState<MinigameCatalogEntry | null>(null);
  const botSpriteUrl = useBotSpriteUrl();
  const activeAvatarUrl = getAvatarDataUrl(avatarId);
  const activeAvatarDef = AVATAR_CATALOG.find((a) => a.id === avatarId) ?? AVATAR_CATALOG[0];

  const handleJoinSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleaned.length >= 3) {
      onJoinRoom(cleaned);
    }
  };

  return (
    <main className="relative flex-1 overflow-hidden bg-gradient-to-b from-[#DFF4FF] via-[#FFF9EE] to-[#FEF3C7]/60 flex flex-col items-center justify-center px-4 py-6 sm:py-10">
      {/* Decorative Pastel Sky Clouds & Floating Game Mascots */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute top-10 left-[8%] w-28 h-10 rounded-full bg-white/70 blur-[1px]" />
        <div className="absolute top-20 right-[12%] w-36 h-12 rounded-full bg-white/75 blur-[1px]" />
        <div className="hidden md:flex absolute top-[18%] left-[7%] w-14 h-14 rounded-2xl bg-[#EF4444] text-white items-center justify-center border-2 border-white shadow-md animate-float-slow">
          <PlayerEmblem slotIndex={0} size={26} />
        </div>
        <div className="hidden md:flex absolute bottom-[18%] left-[10%] w-14 h-14 rounded-2xl bg-[#10B981] text-white items-center justify-center border-2 border-white shadow-md animate-float-drift">
          <PlayerEmblem slotIndex={2} size={26} />
        </div>
        <div className="hidden md:flex absolute top-[22%] right-[8%] w-14 h-14 rounded-2xl bg-[#3B82F6] text-white items-center justify-center border-2 border-white shadow-md animate-float-drift">
          <PlayerEmblem slotIndex={1} size={26} />
        </div>
        <div className="hidden md:flex absolute bottom-[16%] right-[10%] w-16 h-16 rounded-2xl bg-[#FFFDF7] border-2 border-[#E6D9C3] items-center justify-center shadow-md animate-float-slow p-1.5">
          <img
            src={botSpriteUrl}
            alt=""
            className="w-full h-full object-contain [image-rendering:pixelated]"
          />
        </div>
      </div>

      {/* SCREEN 1: AMONG US STYLE MAIN MENU + ANIMAL CROSSING PASTEL CONSOLE */}
      {menuScreen === 'main' ? (
        <section className="relative z-10 w-full max-w-2xl bg-[#FFFDF7] rounded-[32px] border-2 border-[#E6D9C3] shadow-xl p-6 sm:p-9">
          {/* Top Player Pill & Sound Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b-2 border-[#F3EAD8]">
            <div className="flex items-center gap-3">
              <div
                style={{ backgroundColor: activeAvatarDef.bgHex }}
                className="w-12 h-12 rounded-2xl border-2 border-[#E6D9C3] flex items-center justify-center p-1 overflow-hidden shrink-0"
              >
                {activeAvatarUrl ? (
                  <img
                    src={activeAvatarUrl}
                    alt={activeAvatarDef.label}
                    className="w-full h-full object-contain [image-rendering:pixelated]"
                  />
                ) : (
                  <PlayerEmblem slotIndex={1} size={22} />
                )}
              </div>
              <div>
                <label
                  htmlFor="main-nickname"
                  className="block text-[11px] font-bold text-[#78685C]"
                >
                  Tu Apodo
                </label>
                <input
                  id="main-nickname"
                  type="text"
                  maxLength={16}
                  value={playerName}
                  onChange={(e) => onChangeName(e.target.value)}
                  placeholder="Jugador"
                  className="w-40 sm:w-48 bg-transparent font-display text-lg font-extrabold text-[#332924] focus:outline-none border-b-2 border-dashed border-[#D6C7B2] focus:border-[#34D399]"
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={isMuted ? 'Activar sonido' : 'Silenciar sonido'}
                className="min-h-[44px] px-3.5 rounded-2xl bg-[#FEF3C7] hover:bg-[#FDE68A] border-2 border-[#F59E0B]/40 border-b-4 active:translate-y-0.5 active:border-b-2 text-[#78350F] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                {isMuted ? <VolumeX size={17} /> : <Volume2 size={17} />}
                <span>{isMuted ? 'Silencio' : 'Audio'}</span>
              </button>
            </div>
          </div>

          {/* Pixel-Art Avatar Selector Strip */}
          <div className="pt-3 pb-1 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#78685C]">Tu Personaje:</span>
            <div className="flex flex-wrap items-center gap-2">
              {AVATAR_CATALOG.map((av) => {
                const selected = av.id === avatarId;
                const url = getAvatarDataUrl(av.id);
                return (
                  <button
                    key={av.id}
                    type="button"
                    onClick={() => onChangeAvatar(av.id)}
                    title={av.label}
                    aria-label={`Elegir personaje ${av.label}`}
                    style={{ backgroundColor: av.bgHex }}
                    className={`w-10 h-10 rounded-xl border-2 p-1 flex items-center justify-center transition-all cursor-pointer ${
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

          {/* Center Title Emblem */}
          <div className="text-center py-6">
            <p className="text-xs font-bold tracking-wide text-[#0F766E]">
              Consola Social · 2 a 4 Jugadores
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-extrabold text-[#332924] tracking-tight mt-1">
              BashBox
            </h1>
            <p className="text-sm text-[#6B5B50] mt-2">
              6 minijuegos multijugador con sala privada, bots IA y controles PC o móvil.
            </p>
          </div>

          {/* 2x2 Classic Game Menu Grid (Among Us Layout + Animal Crossing Tactile Pastel) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => setMenuScreen('online')}
              className="min-h-[82px] px-6 py-4 rounded-3xl bg-[#A7F3D0] hover:bg-[#6EE7B7] border-2 border-[#34D399] border-b-4 active:translate-y-0.5 active:border-b-2 text-[#064E3B] flex items-center justify-between gap-3 transition-all cursor-pointer text-left"
            >
              <div>
                <p className="font-display text-xl font-extrabold">EN LÍNEA</p>
                <p className="text-xs font-semibold opacity-85">Crear sala o usar código</p>
              </div>
              <Globe size={28} aria-hidden="true" />
            </button>

            <button
              type="button"
              disabled={isCreating}
              onClick={() => onCreateRoom(selectedStartGame)}
              className="min-h-[82px] px-6 py-4 rounded-3xl bg-[#FECACA] hover:bg-[#FCA5A5] disabled:opacity-60 border-2 border-[#F87171] border-b-4 active:translate-y-0.5 active:border-b-2 text-[#7F1D1D] flex items-center justify-between gap-3 transition-all cursor-pointer text-left"
            >
              <div>
                <p className="font-display text-xl font-extrabold">
                  {isCreating ? 'CREANDO...' : 'SALA RÁPIDA'}
                </p>
                <p className="text-xs font-semibold opacity-85">Jugar ya vs Amigos o Bots</p>
              </div>
              <Play size={28} fill="currentColor" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setShowCatalogModal(true)}
              className="min-h-[76px] px-6 py-4 rounded-3xl bg-[#BAE6FD] hover:bg-[#7DD3FC] border-2 border-[#38BDF8] border-b-4 active:translate-y-0.5 active:border-b-2 text-[#0C4A6E] flex items-center justify-between gap-3 transition-all cursor-pointer text-left"
            >
              <div>
                <p className="font-display text-lg font-extrabold">MINIJUEGOS (6)</p>
                <p className="text-xs font-semibold opacity-85">Elegir escenario o juego</p>
              </div>
              <Gamepad2 size={26} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setShowHowToModal(true)}
              className="min-h-[76px] px-6 py-4 rounded-3xl bg-[#FDE68A] hover:bg-[#FCD34D] border-2 border-[#FBBF24] border-b-4 active:translate-y-0.5 active:border-b-2 text-[#78350F] flex items-center justify-between gap-3 transition-all cursor-pointer text-left"
            >
              <div>
                <p className="font-display text-lg font-extrabold">CÓMO JUGAR</p>
                <p className="text-xs font-semibold opacity-85">Controles, Bots y Reglas</p>
              </div>
              <BookOpen size={26} aria-hidden="true" />
            </button>
          </div>

          {joinError && (
            <p role="alert" className="mt-4 text-center text-sm font-bold text-red-600">
              {joinError}
            </p>
          )}
        </section>
      ) : (
        /* SCREEN 2: AMONG US HOST / PRIVATE CODE SCREEN */
        <section className="relative z-10 w-full max-w-xl bg-[#FFFDF7] rounded-[32px] border-2 border-[#E6D9C3] shadow-xl p-6 sm:p-8">
          <div className="flex items-center justify-between gap-4 mb-5">
            <button
              type="button"
              onClick={() => setMenuScreen('main')}
              className="min-h-[42px] px-4 py-2 rounded-2xl bg-[#F3EAD8] hover:bg-[#E6D9C3] text-[#332924] font-bold text-sm inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft size={17} />
              <span>Atrás</span>
            </button>

            <div className="flex items-center gap-2 bg-[#FFF9EE] border-2 border-[#E6D9C3] rounded-2xl px-3.5 py-1.5">
              <span className="text-xs font-bold text-[#78685C]">Apodo:</span>
              <input
                type="text"
                maxLength={16}
                value={playerName}
                onChange={(e) => onChangeName(e.target.value)}
                aria-label="Tu apodo"
                className="w-32 bg-transparent font-display font-bold text-sm text-[#332924] focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-5">
            {/* SER ANFITRIÓN */}
            <div className="rounded-3xl bg-[#ECFDF5] border-2 border-[#6EE7B7] p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl font-extrabold text-[#064E3B]">
                    SER ANFITRIÓN
                  </h2>
                  <p className="text-xs font-semibold text-[#047857] mt-0.5">
                    Genera un código de sala para invitar de 2 a 4 personas o agregar bots
                  </p>
                </div>
                <Sparkles size={26} className="text-[#059669] shrink-0" aria-hidden="true" />
              </div>

              <div className="mt-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <select
                  aria-label="Juego inicial"
                  value={selectedStartGame}
                  onChange={(e) => setSelectedStartGame(e.target.value as MinigameId)}
                  className="min-h-[46px] px-3.5 py-2 rounded-2xl bg-white border-2 border-[#A7F3D0] text-sm font-bold text-[#332924] flex-1"
                >
                  {MINIGAME_CATALOG.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.title} — {g.subtitle}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={isCreating}
                  onClick={() => onCreateRoom(selectedStartGame)}
                  className="min-h-[46px] px-6 py-2.5 rounded-2xl bg-[#10B981] hover:bg-[#059669] border-2 border-[#047857] border-b-4 active:translate-y-0.5 active:border-b-2 text-white font-display font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <Play size={16} fill="currentColor" />
                  <span>{isCreating ? 'Creando...' : 'Crear Partida'}</span>
                </button>
              </div>
            </div>

            {/* SALA PRIVADA (INGRESAR CÓDIGO) */}
            <div className="rounded-3xl bg-[#EFF6FF] border-2 border-[#93C5FD] p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl font-extrabold text-[#1E3A8A]">
                    PRIVADA
                  </h2>
                  <p className="text-xs font-semibold text-[#1D4ED8] mt-0.5">
                    Ingresa el código de 4 letras que te compartió el anfitrión
                  </p>
                </div>
                <KeyRound size={26} className="text-[#2563EB] shrink-0" aria-hidden="true" />
              </div>

              <form onSubmit={handleJoinSubmit} className="mt-4 flex items-center gap-3">
                <input
                  type="text"
                  maxLength={6}
                  value={joinCode}
                  onChange={(e) =>
                    setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                  }
                  placeholder="CÓDIGO (EJ. K8P4)"
                  aria-label="Código de sala"
                  className="w-full min-h-[48px] px-4 py-2 rounded-2xl bg-white border-2 border-[#93C5FD] focus:border-[#2563EB] focus:outline-none font-mono text-lg font-bold tracking-[0.2em] text-[#332924] uppercase"
                />
                <button
                  type="submit"
                  disabled={joinCode.trim().length < 3}
                  aria-label="Entrar con código"
                  className="min-h-[48px] px-6 py-2.5 rounded-2xl bg-[#3B82F6] hover:bg-[#2563EB] disabled:bg-slate-300 disabled:border-slate-400 border-2 border-[#1D4ED8] border-b-4 active:translate-y-0.5 active:border-b-2 text-white font-display font-extrabold text-sm inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <span>Entrar</span>
                  <ArrowRight size={18} />
                </button>
              </form>
            </div>

            {joinError && (
              <p role="alert" className="text-center text-sm font-bold text-red-600">
                {joinError}
              </p>
            )}
          </div>
        </section>
      )}

      {/* CATALOG MODAL */}
      {showCatalogModal && (
        <div
          className="fixed inset-0 z-50 bg-[#1E293B]/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowCatalogModal(false)}
        >
          <div
            className="bg-[#FFFDF7] rounded-[32px] max-w-4xl w-full max-h-[88vh] flex flex-col border-2 border-[#E6D9C3] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-5 border-b-2 border-[#F3EAD8] flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl font-extrabold text-[#332924]">
                  Catálogo de Minijuegos (6)
                </h2>
                <p className="text-xs font-semibold text-[#6B5B50]">
                  Elige cualquier cartucho para crear una sala directamente en ese juego
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCatalogModal(false)}
                aria-label="Cerrar catálogo"
                className="min-h-[42px] min-w-[42px] rounded-2xl bg-[#F3EAD8] hover:bg-[#E6D9C3] text-[#332924] flex items-center justify-center cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {MINIGAME_CATALOG.map((game) => (
                <article
                  key={game.id}
                  className="rounded-3xl bg-white border-2 border-[#E6D9C3] p-5 flex flex-col justify-between"
                >
                  <div>
                    <p className="text-[11px] font-bold text-[#0F766E]">{game.genre}</p>
                    <h3 className="font-display text-xl font-extrabold text-[#332924] mt-1">
                      {game.title}
                    </h3>
                    <p className="text-xs font-semibold text-[#78685C]">{game.subtitle}</p>
                    <p className="text-xs text-[#574A42] mt-2.5 leading-relaxed">
                      {game.description}
                    </p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-[#F3EAD8] flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedInfoGame(game)}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#F3EAD8] hover:bg-[#E6D9C3] text-[#332924] text-xs font-bold cursor-pointer"
                    >
                      Reglas
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowCatalogModal(false);
                        onCreateRoom(game.id);
                      }}
                      className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#A7F3D0] hover:bg-[#6EE7B7] border-2 border-[#34D399] border-b-4 text-[#064E3B] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>Jugar</span>
                      <ArrowRight size={14} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* HOW TO PLAY MODAL */}
      {showHowToModal && (
        <div
          className="fixed inset-0 z-50 bg-[#1E293B]/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowHowToModal(false)}
        >
          <div
            className="bg-[#FFFDF7] rounded-[32px] max-w-xl w-full p-6 sm:p-8 border-2 border-[#E6D9C3] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 pb-4 border-b-2 border-[#F3EAD8]">
              <h2 className="font-display text-2xl font-extrabold text-[#332924]">
                Cómo Jugar en BashBox
              </h2>
              <button
                type="button"
                onClick={() => setShowHowToModal(false)}
                aria-label="Cerrar guía"
                className="min-h-[40px] min-w-[40px] rounded-2xl bg-[#F3EAD8] hover:bg-[#E6D9C3] text-[#332924] flex items-center justify-center cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mt-5 space-y-4 text-sm text-[#574A42]">
              <div className="flex items-start gap-3">
                <span className="w-8 h-8 rounded-xl bg-[#A7F3D0] text-[#064E3B] font-display font-extrabold flex items-center justify-center shrink-0">
                  1
                </span>
                <p>
                  <strong className="text-[#332924]">Crea o entra a una sala:</strong> Comparte el
                  código de 4 letras o el enlace directo para que entren de 2 a 4 personas.
                </p>
              </div>

              <div className="flex items-start gap-3">
                <img
                  src={botSpriteUrl}
                  alt="Bot IA"
                  className="w-8 h-8 rounded-xl bg-[#FEF3C7] border border-[#E6D9C3] object-contain p-0.5 shrink-0 [image-rendering:pixelated]"
                />
                <p>
                  <strong className="text-[#332924]">Juega contra Bots IA:</strong> Si juegan 1, 2
                  o 3 amigos, el anfitrión puede rellenar los puestos libres con robots de IA en
                  dificultad Fácil, Normal o Difícil.
                </p>
              </div>

              <div className="flex items-start gap-3">
                <span className="w-8 h-8 rounded-xl bg-[#BAE6FD] text-[#0C4A6E] font-display font-extrabold flex items-center justify-center shrink-0">
                  3
                </span>
                <p>
                  <strong className="text-[#332924]">Controles PC y Móvil (Horizontal):</strong> En
                  computadora usa <strong className="font-mono">WASD / Flechas + Espacio</strong>.
                  En celular gira la pantalla en horizontal para tener la cruceta a la izquierda y
                  el botón de acción a la derecha.
                </p>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-between gap-4 pt-4 border-t-2 border-[#F3EAD8]">
              <div className="flex items-center gap-1.5">
                {PLAYER_PALETTES.map((p) => (
                  <span
                    key={p.slotIndex}
                    style={{ backgroundColor: p.hex }}
                    className="w-7 h-7 rounded-lg text-white flex items-center justify-center"
                  >
                    <PlayerEmblem slotIndex={p.slotIndex} size={14} />
                  </span>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setShowHowToModal(false)}
                className="min-h-[42px] px-5 py-2 rounded-2xl bg-[#332924] text-white text-sm font-bold cursor-pointer"
              >
                ¡Entendido!
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GAME RULES DETAIL MODAL */}
      {selectedInfoGame && (
        <div
          className="fixed inset-0 z-50 bg-[#1E293B]/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedInfoGame(null)}
        >
          <div
            className="bg-[#FFFDF7] rounded-[32px] max-w-lg w-full p-6 sm:p-8 border-2 border-[#E6D9C3] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold text-[#0F766E]">{selectedInfoGame.genre}</p>
                <h3 className="font-display text-2xl font-extrabold text-[#332924] mt-1">
                  {selectedInfoGame.title}
                </h3>
                <p className="text-sm text-[#78685C]">{selectedInfoGame.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedInfoGame(null)}
                aria-label="Cerrar detalle"
                className="min-h-[40px] min-w-[40px] rounded-2xl bg-[#F3EAD8] hover:bg-[#E6D9C3] flex items-center justify-center text-[#332924] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <p className="text-sm text-[#574A42] mt-4 leading-relaxed">
              {selectedInfoGame.description}
            </p>

            <ul className="mt-4 space-y-2">
              {selectedInfoGame.rules.map((rule, idx) => (
                <li key={idx} className="flex items-start gap-2.5 text-sm text-[#332924]">
                  <CheckCircle2
                    size={16}
                    className="text-emerald-600 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>{rule}</span>
                </li>
              ))}
            </ul>

            <div className="mt-5 pt-4 border-t border-[#F3EAD8] text-xs text-[#6B5B50] space-y-1">
              <p>
                <strong className="text-[#332924]">PC:</strong> {selectedInfoGame.controlsDesktop}
              </p>
              <p>
                <strong className="text-[#332924]">Móvil:</strong>{' '}
                {selectedInfoGame.controlsMobile}
              </p>
            </div>

            <div className="mt-6 flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 text-xs text-[#78685C]">
                <Users size={14} aria-hidden="true" />
                <span>
                  {selectedInfoGame.minPlayers}–{selectedInfoGame.maxPlayers} jugadores
                </span>
              </span>
              <button
                type="button"
                onClick={() => {
                  const id = selectedInfoGame.id;
                  setSelectedInfoGame(null);
                  setShowCatalogModal(false);
                  onCreateRoom(id);
                }}
                className="min-h-[42px] px-5 py-2 rounded-2xl bg-[#A7F3D0] hover:bg-[#6EE7B7] border-2 border-[#34D399] border-b-4 text-[#064E3B] text-sm font-extrabold cursor-pointer"
              >
                Crear sala con este juego
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
