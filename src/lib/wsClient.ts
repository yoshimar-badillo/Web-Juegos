import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActiveGameState,
  AvatarId,
  BotDifficulty,
  ClientMessage,
  MinigameId,
  PlayerInputState,
  RoomConfig,
  RoomSnapshot,
  ServerMessage,
} from '../shared/protocol.ts';

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

export interface RoomSessionState {
  status: ConnectionStatus;
  roomCode: string | null;
  playerId: string | null;
  slotIndex: number | null;
  snapshot: RoomSnapshot | null;
  liveGameState: ActiveGameState | null;
  errorMessage: string | null;
  latencyMs: number | null;
}

function getWsEndpoint(roomCode: string): string {
  const customBase = (import.meta.env.VITE_WS_URL as string | undefined)?.trim();
  if (customBase) {
    let clean = customBase.replace(/\/+$/, '');
    if (clean.startsWith('https://')) clean = clean.replace(/^https:/, 'wss:');
    else if (clean.startsWith('http://')) clean = clean.replace(/^http:/, 'ws:');
    else if (!clean.startsWith('wss://') && !clean.startsWith('ws://')) clean = `wss://${clean}`;
    return `${clean}/ws/room/${roomCode}`;
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws/room/${roomCode}`;
}

export function getApiBase(): string {
  const customWs = (import.meta.env.VITE_WS_URL as string | undefined)?.trim();
  if (customWs) {
    let clean = customWs
      .replace(/^wss:/, 'https:')
      .replace(/^ws:/, 'http:')
      .replace(/\/+$/, '');
    if (!clean.startsWith('https://') && !clean.startsWith('http://')) {
      clean = `https://${clean}`;
    }
    return clean;
  }
  return '';
}

function getOrCreateSessionToken(roomCode: string): string {
  const key = `bashbox_token_${roomCode}`;
  try {
    const existing = sessionStorage.getItem(key);
    if (existing) return existing;
    const created = `tok_${Math.random().toString(36).slice(2, 12)}_${Date.now().toString(36)}`;
    sessionStorage.setItem(key, created);
    return created;
  } catch {
    return `tok_${Math.random().toString(36).slice(2, 12)}`;
  }
}

export function useRoomConnection() {
  const [state, setState] = useState<RoomSessionState>({
    status: 'disconnected',
    roomCode: null,
    playerId: null,
    slotIndex: null,
    snapshot: null,
    liveGameState: null,
    errorMessage: null,
    latencyMs: null,
  });

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const pingIntervalRef = useRef<number | null>(null);
  const activeParamsRef = useRef<{ roomCode: string; playerName: string; avatarId?: AvatarId } | null>(null);
  const manualCloseRef = useRef(false);

  const cleanupSocket = useCallback(() => {
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (pingIntervalRef.current !== null) {
      window.clearInterval(pingIntervalRef.current);
      pingIntervalRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.onopen = null;
      wsRef.current.onmessage = null;
      wsRef.current.onclose = null;
      wsRef.current.onerror = null;
      wsRef.current.close();
      wsRef.current = null;
    }
  }, []);

  const sendMessage = useCallback((msg: ClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }, []);

  const openConnection = useCallback(
    (roomCode: string, playerName: string, avatarId?: AvatarId, isReconnect = false) => {
      cleanupSocket();
      manualCloseRef.current = false;
      const normalizedCode = roomCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      activeParamsRef.current = { roomCode: normalizedCode, playerName, avatarId };

      setState((prev) => ({
        ...prev,
        status: isReconnect ? 'reconnecting' : 'connecting',
        roomCode: normalizedCode,
        errorMessage: null,
      }));

      const ws = new WebSocket(getWsEndpoint(normalizedCode));
      wsRef.current = ws;

      ws.onopen = () => {
        const token = getOrCreateSessionToken(normalizedCode);
        const joinMsg: ClientMessage = {
          type: 'join',
          name: playerName,
          avatarId,
          sessionToken: token,
        };
        ws.send(JSON.stringify(joinMsg));

        pingIntervalRef.current = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping', clientTime: Date.now() }));
          }
        }, 4000);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as ServerMessage;
          if (msg.type === 'welcome') {
            setState((prev) => ({
              ...prev,
              status: 'connected',
              playerId: msg.playerId,
              slotIndex: msg.slotIndex,
              snapshot: msg.snapshot,
              liveGameState: msg.snapshot.gameState,
              errorMessage: null,
            }));
          } else if (msg.type === 'room_snapshot') {
            setState((prev) => ({
              ...prev,
              status: 'connected',
              snapshot: msg.snapshot,
              liveGameState: msg.snapshot.gameState,
            }));
          } else if (msg.type === 'game_tick') {
            setState((prev) => ({
              ...prev,
              liveGameState: msg.gameState,
            }));
          } else if (msg.type === 'pong') {
            setState((prev) => ({
              ...prev,
              latencyMs: Math.max(1, Date.now() - msg.clientTime),
            }));
          } else if (msg.type === 'error') {
            setState((prev) => ({
              ...prev,
              errorMessage: msg.message,
            }));
          }
        } catch {
          // Ignore malformed server payload
        }
      };

      ws.onclose = () => {
        if (pingIntervalRef.current !== null) {
          window.clearInterval(pingIntervalRef.current);
          pingIntervalRef.current = null;
        }
        if (manualCloseRef.current || !activeParamsRef.current) return;
        setState((prev) => ({ ...prev, status: 'reconnecting' }));
        reconnectTimerRef.current = window.setTimeout(() => {
          if (activeParamsRef.current && !manualCloseRef.current) {
            openConnection(
              activeParamsRef.current.roomCode,
              activeParamsRef.current.playerName,
              activeParamsRef.current.avatarId,
              true
            );
          }
        }, 1200);
      };

      ws.onerror = () => {
        // Error handled by onclose reconnect flow
      };
    },
    [cleanupSocket]
  );

  const connectToRoom = useCallback(
    (roomCode: string, playerName: string, avatarId?: AvatarId) => {
      openConnection(roomCode, playerName, avatarId, false);
    },
    [openConnection]
  );

  const leaveRoom = useCallback(() => {
    manualCloseRef.current = true;
    activeParamsRef.current = null;
    cleanupSocket();
    setState({
      status: 'disconnected',
      roomCode: null,
      playerId: null,
      slotIndex: null,
      snapshot: null,
      liveGameState: null,
      errorMessage: null,
      latencyMs: null,
    });
  }, [cleanupSocket]);

  useEffect(() => {
    return () => {
      manualCloseRef.current = true;
      cleanupSocket();
    };
  }, [cleanupSocket]);

  return {
    ...state,
    connectToRoom,
    leaveRoom,
    clearError: () => setState((p) => ({ ...p, errorMessage: null })),
    setAvatar: (avatarId: AvatarId) => sendMessage({ type: 'set_avatar', avatarId }),
    addBot: (difficulty: BotDifficulty = 'normal') =>
      sendMessage({ type: 'add_bot', difficulty }),
    removeBot: (slotIndex: number) => sendMessage({ type: 'remove_bot', slotIndex }),
    selectGame: (gameId: MinigameId) => sendMessage({ type: 'select_game', gameId }),
    updateConfig: (config: Partial<RoomConfig>) =>
      sendMessage({ type: 'update_config', config }),
    startGame: () => sendMessage({ type: 'start_game' }),
    playAgain: () => sendMessage({ type: 'play_again' }),
    backToLobby: () => sendMessage({ type: 'back_to_lobby' }),
    sendInput: (input: PlayerInputState) => sendMessage({ type: 'input', input }),
  };
}
