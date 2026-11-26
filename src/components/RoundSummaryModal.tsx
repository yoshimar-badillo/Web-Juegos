import { RotateCcw, Trophy } from 'lucide-react';
import { useEffect } from 'react';
import { arcadeAudio } from '../lib/audio.ts';
import { useBotSpriteUrl } from '../lib/botSprite.ts';
import { getAvatarDataUrl } from '../lib/pixelSprites.ts';
import { PLAYER_PALETTES, RoundRankingEntry } from '../shared/protocol.ts';

interface RoundSummaryModalProps {
  rankings: RoundRankingEntry[];
  localPlayerId: string | null;
  isHost: boolean;
  onPlayAgain: () => void;
  onBackToLobby: () => void;
}

export function RoundSummaryModal({
  rankings,
  localPlayerId,
  isHost,
  onPlayAgain,
  onBackToLobby,
}: RoundSummaryModalProps) {
  const botSpriteUrl = useBotSpriteUrl();

  useEffect(() => {
    arcadeAudio.playVictory();
  }, []);

  const winner = rankings[0];

  return (
    <div className="fixed inset-0 z-50 bg-[#1E293B]/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#FFFDF7] rounded-[32px] max-w-xl w-full p-6 sm:p-8 border-2 border-[#E6D9C3] shadow-2xl">
        <div className="text-center">
          <div className="w-14 h-14 rounded-2xl bg-[#FDE68A] border-2 border-[#FBBF24] text-[#92400E] flex items-center justify-center mx-auto mb-3">
            <Trophy size={28} aria-hidden="true" />
          </div>
          <p className="text-xs font-bold text-[#0F766E]">Fin de la Ronda</p>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#332924] mt-1">
            {winner ? `Victoria para ${winner.name}` : 'Resultados de Ronda'}
          </h2>
        </div>

        <div className="mt-6 space-y-2.5">
          {rankings.map((entry, idx) => {
            const pal = PLAYER_PALETTES[entry.slotIndex % PLAYER_PALETTES.length];
            const isMe = entry.playerId === localPlayerId;
            return (
              <div
                key={entry.playerId}
                className={`rounded-2xl border-2 p-3.5 flex items-center justify-between gap-3 ${
                  idx === 0
                    ? 'bg-[#FEF3C7] border-[#FBBF24]'
                    : 'bg-white border-[#E6D9C3]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono text-sm font-extrabold text-[#78685C] w-6 tabular-nums">
                    #{idx + 1}
                  </span>
                  <span
                    style={{
                      backgroundColor: entry.isBot ? '#FFF9EE' : pal.hex,
                      borderColor: pal.hex,
                    }}
                    className="w-10 h-10 rounded-xl border-2 text-white flex items-center justify-center shrink-0 overflow-hidden p-0.5"
                  >
                    {entry.isBot ? (
                      <img
                        src={botSpriteUrl}
                        alt="Bot"
                        className="w-full h-full object-contain [image-rendering:pixelated]"
                      />
                    ) : (
                      <img
                        src={getAvatarDataUrl(entry.avatarId)}
                        alt={entry.name}
                        className="w-full h-full object-contain [image-rendering:pixelated]"
                      />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="font-display font-extrabold text-[#332924] truncate">
                      {entry.name}
                      {isMe ? ' (Tú)' : ''}
                    </p>
                    <p className="text-xs font-semibold text-[#78685C] tabular-nums">
                      {entry.statPrimary} · {entry.statSecondary}
                    </p>
                  </div>
                </div>

                <p className="font-mono text-lg font-extrabold text-[#332924] tabular-nums shrink-0">
                  {entry.score} pts
                </p>
              </div>
            );
          })}
        </div>

        <div className="mt-7 flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3">
          {isHost ? (
            <>
              <button
                type="button"
                onClick={onBackToLobby}
                className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#F3EAD8] hover:bg-[#E6D9C3] text-[#332924] text-sm font-extrabold cursor-pointer"
              >
                Volver a la sala
              </button>
              <button
                type="button"
                onClick={onPlayAgain}
                className="min-h-[44px] px-6 py-2.5 rounded-2xl bg-[#A7F3D0] hover:bg-[#6EE7B7] border-2 border-[#34D399] border-b-4 text-[#064E3B] text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw size={16} aria-hidden="true" />
                <span>Jugar de nuevo</span>
              </button>
            </>
          ) : (
            <p className="text-sm font-semibold text-[#6B5B50] text-center w-full">
              Esperando a que el anfitrión decida la siguiente ronda...
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
