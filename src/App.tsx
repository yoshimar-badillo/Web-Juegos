import { Smartphone } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { AranaLienzoCanvas } from './components/AranaLienzoCanvas.tsx';
import { CuadroBoomCanvas } from './components/CuadroBoomCanvas.tsx';
import { FlappyCoopCanvas } from './components/FlappyCoopCanvas.tsx';
import { LobbyHome } from './components/LobbyHome.tsx';
import { OsosHieloCanvas } from './components/OsosHieloCanvas.tsx';
import { PangVaqueroCanvas } from './components/PangVaqueroCanvas.tsx';
import { PinballPorteriaCanvas } from './components/PinballPorteriaCanvas.tsx';
import { RoundSummaryModal } from './components/RoundSummaryModal.tsx';
import { TopBar } from './components/TopBar.tsx';
import { WaitingRoom } from './components/WaitingRoom.tsx';
import { arcadeAudio } from './lib/audio.ts';
import { getApiBase, useRoomConnection } from './lib/wsClient.ts';
import { AvatarId, MinigameId } from './shared/protocol.ts';

function getInitialRoomParam(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  } catch {
    return '';
  }
}

function getInitialName(): string {
  try {
    return localStorage.getItem('bashbox_name') || 'Jugador';
  } catch {
    return 'Jugador';
  }
}

function getInitialAvatar(): AvatarId {
  try {
    const saved = localStorage.getItem('bashbox_avatar') as AvatarId | null;
    if (
      saved &&
      [
        'pixel-cat',
        'pixel-frog',
        'pixel-dino',
        'pixel-penguin',
        'pixel-knight',
        'pixel-ghost',
        'pixel-astro',
      ].includes(saved)
    ) {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return 'pixel-cat';
}

export default function App() {
  const [playerName, setPlayerName] = useState<string>(getInitialName);
  const [avatarId, setAvatarId] = useState<AvatarId>(getInitialAvatar);
  const [isCreating, setIsCreating] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState<boolean>(() => arcadeAudio.isMuted());
  const [showCatalogModal, setShowCatalogModal] = useState(false);
  const [showHowToModal, setShowHowToModal] = useState(false);
  const [initialRoom] = useState<string>(getInitialRoomParam);
  const pendingGameRef = useRef<MinigameId | null>(null);

  const room = useRoomConnection();

  const handleNameChange = (next: string) => {
    setPlayerName(next);
    try {
      localStorage.setItem('bashbox_name', next);
    } catch {
      // Ignore storage errors
    }
  };

  const handleAvatarChange = (next: AvatarId) => {
    setAvatarId(next);
    try {
      localStorage.setItem('bashbox_avatar', next);
    } catch {
      // Ignore storage errors
    }
  };

  const syncUrlRoom = (code: string | null) => {
    try {
      const url = new URL(window.location.href);
      if (code) {
        url.searchParams.set('room', code);
      } else {
        url.searchParams.delete('room');
      }
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore history errors
    }
  };

  const handleCreateRoom = async (preferredGameId?: MinigameId) => {
    setIsCreating(true);
    setJoinError(null);
    pendingGameRef.current = preferredGameId ?? null;
    try {
      const base = getApiBase();
      const res = await fetch(`${base}/api/rooms`, { method: 'POST' });
      if (!res.ok) {
        throw new Error('No se pudo crear la sala');
      }
      const data = (await res.json()) as { code: string };
      syncUrlRoom(data.code);
      room.connectToRoom(data.code, playerName.trim() || 'Jugador', avatarId);
    } catch {
      pendingGameRef.current = null;
      setJoinError('No se pudo conectar con el servidor de salas. Intenta de nuevo.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleJoinRoom = (code: string) => {
    setJoinError(null);
    pendingGameRef.current = null;
    const cleaned = code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    if (cleaned.length < 3) {
      setJoinError('Ingresa un código de sala válido.');
      return;
    }
    syncUrlRoom(cleaned);
    room.connectToRoom(cleaned, playerName.trim() || 'Jugador', avatarId);
  };

  const handleLeaveRoom = () => {
    pendingGameRef.current = null;
    room.leaveRoom();
    syncUrlRoom(null);
  };

  const handleToggleMute = () => {
    setIsMuted(arcadeAudio.toggleMute());
  };

  // Apply pre-selected game once connected as host
  useEffect(() => {
    if (
      room.status === 'connected' &&
      room.snapshot &&
      room.playerId === room.snapshot.hostId &&
      pendingGameRef.current
    ) {
      const target = pendingGameRef.current;
      pendingGameRef.current = null;
      if (room.snapshot.selectedGameId !== target) {
        room.selectGame(target);
      }
    }
  }, [room.status, room.snapshot, room.playerId, room]);

  // Auto-join if ?room=CODE is present on initial load
  useEffect(() => {
    if (initialRoom && initialRoom.length >= 3 && room.status === 'disconnected') {
      room.connectToRoom(initialRoom, playerName.trim() || 'Jugador', avatarId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const inRoom = room.roomCode !== null && room.status !== 'disconnected';
  const snapshot = room.snapshot;
  const isHost = Boolean(room.playerId && snapshot?.hostId === room.playerId);

  return (
    <div className="min-h-screen flex flex-col bg-[#FFF9EE] text-[#332924]">
      <TopBar
        inRoom={inRoom}
        onOpenCatalog={() => setShowCatalogModal(true)}
        onOpenHowTo={() => setShowHowToModal(true)}
        onCreateRoom={() => handleCreateRoom()}
        onLeaveRoom={handleLeaveRoom}
      />

      {!inRoom || !snapshot ? (
        <LobbyHome
          playerName={playerName}
          onChangeName={handleNameChange}
          avatarId={avatarId}
          onChangeAvatar={handleAvatarChange}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          isCreating={isCreating}
          isMuted={isMuted}
          onToggleMute={handleToggleMute}
          initialJoinCode={initialRoom}
          joinError={joinError || room.errorMessage}
          showCatalogModal={showCatalogModal}
          setShowCatalogModal={setShowCatalogModal}
          showHowToModal={showHowToModal}
          setShowHowToModal={setShowHowToModal}
        />
      ) : snapshot.phase === 'LOBBY' ? (
        <WaitingRoom
          snapshot={snapshot}
          localPlayerId={room.playerId}
          status={room.status}
          latencyMs={room.latencyMs}
          errorMessage={room.errorMessage}
          isMuted={isMuted}
          onToggleMute={handleToggleMute}
          onSetAvatar={(av) => {
            handleAvatarChange(av);
            room.setAvatar(av);
          }}
          onAddBot={(diff) => room.addBot(diff)}
          onRemoveBot={(slot) => room.removeBot(slot)}
          onSelectGame={(gameId) => room.selectGame(gameId)}
          onUpdateDuration={(sec) => room.updateConfig({ durationSeconds: sec })}
          onStartGame={room.startGame}
        />
      ) : (
        <div className="flex-1 bg-gradient-to-b from-[#DFF4FF] via-[#FFF9EE] to-[#FEF3C7]/40">
          {/* Subtle landscape orientation tip only on narrow portrait mobile */}
          <div className="sm:hidden landscape:hidden px-3 pt-2">
            <div className="bg-[#FFFDF7] border border-[#E6D9C3] rounded-xl px-3 py-1.5 flex items-center justify-center gap-2 text-[11px] font-bold text-[#6B5B50]">
              <Smartphone size={14} className="rotate-90 text-[#0F766E] shrink-0" aria-hidden="true" />
              <span>Gira tu teléfono en horizontal para jugar más cómodo</span>
            </div>
          </div>

          {room.liveGameState?.gameId === 'cuadro-boom' && (
            <CuadroBoomCanvas
              gameState={room.liveGameState}
              phase={snapshot.phase}
              countdownRemaining={snapshot.countdownRemaining}
              localPlayerId={room.playerId}
              isHost={isHost}
              isMuted={isMuted}
              onToggleMute={handleToggleMute}
              onSendInput={room.sendInput}
              onBackToLobby={room.backToLobby}
            />
          )}

          {room.liveGameState?.gameId === 'osos-hielo' && (
            <OsosHieloCanvas
              gameState={room.liveGameState}
              phase={snapshot.phase}
              countdownRemaining={snapshot.countdownRemaining}
              localPlayerId={room.playerId}
              isHost={isHost}
              isMuted={isMuted}
              onToggleMute={handleToggleMute}
              onSendInput={room.sendInput}
              onBackToLobby={room.backToLobby}
            />
          )}

          {room.liveGameState?.gameId === 'pinball-porteria' && (
            <PinballPorteriaCanvas
              gameState={room.liveGameState}
              phase={snapshot.phase}
              countdownRemaining={snapshot.countdownRemaining}
              localPlayerId={room.playerId}
              isHost={isHost}
              isMuted={isMuted}
              onToggleMute={handleToggleMute}
              onSendInput={room.sendInput}
              onBackToLobby={room.backToLobby}
            />
          )}

          {room.liveGameState?.gameId === 'pang-vaquero' && (
            <PangVaqueroCanvas
              gameState={room.liveGameState}
              phase={snapshot.phase}
              countdownRemaining={snapshot.countdownRemaining}
              localPlayerId={room.playerId}
              isHost={isHost}
              isMuted={isMuted}
              onToggleMute={handleToggleMute}
              onSendInput={room.sendInput}
              onBackToLobby={room.backToLobby}
            />
          )}

          {room.liveGameState?.gameId === 'arana-lienzo' && (
            <AranaLienzoCanvas
              gameState={room.liveGameState}
              phase={snapshot.phase}
              countdownRemaining={snapshot.countdownRemaining}
              localPlayerId={room.playerId}
              isHost={isHost}
              isMuted={isMuted}
              onToggleMute={handleToggleMute}
              onSendInput={room.sendInput}
              onBackToLobby={room.backToLobby}
            />
          )}

          {room.liveGameState?.gameId === 'flappy-coop' && (
            <FlappyCoopCanvas
              gameState={room.liveGameState}
              phase={snapshot.phase}
              countdownRemaining={snapshot.countdownRemaining}
              localPlayerId={room.playerId}
              isHost={isHost}
              isMuted={isMuted}
              onToggleMute={handleToggleMute}
              onSendInput={room.sendInput}
              onBackToLobby={room.backToLobby}
            />
          )}

          {snapshot.phase === 'ROUND_SUMMARY' && snapshot.summary && (
            <RoundSummaryModal
              rankings={snapshot.summary}
              localPlayerId={room.playerId}
              isHost={isHost}
              onPlayAgain={room.playAgain}
              onBackToLobby={room.backToLobby}
            />
          )}
        </div>
      )}
    </div>
  );
}
