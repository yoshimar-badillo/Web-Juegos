export type MinigameId =
  | 'cuadro-boom'
  | 'osos-hielo'
  | 'pinball-porteria'
  | 'pang-vaquero'
  | 'arana-lienzo'
  | 'flappy-coop';

export type RoomPhase = 'LOBBY' | 'COUNTDOWN' | 'PLAYING' | 'ROUND_SUMMARY';

export type BotDifficulty = 'easy' | 'normal' | 'hard';

export type AvatarId =
  | 'pixel-cat'
  | 'pixel-frog'
  | 'pixel-dino'
  | 'pixel-penguin'
  | 'pixel-knight'
  | 'pixel-ghost'
  | 'pixel-astro';

export interface PlayerPalette {
  slotIndex: number;
  name: string;
  hex: string;
  lightHex: string;
  darkHex: string;
  emblem: 'star' | 'bolt' | 'clover' | 'crown';
  label: string;
}

export const PLAYER_PALETTES: PlayerPalette[] = [
  {
    slotIndex: 0,
    name: 'Rojo Coral',
    hex: '#EF4444',
    lightHex: '#FEE2E2',
    darkHex: '#B91C1C',
    emblem: 'star',
    label: 'Estrella',
  },
  {
    slotIndex: 1,
    name: 'Azul Eléctrico',
    hex: '#3B82F6',
    lightHex: '#DBEAFE',
    darkHex: '#1D4ED8',
    emblem: 'bolt',
    label: 'Rayo',
  },
  {
    slotIndex: 2,
    name: 'Verde Menta',
    hex: '#10B981',
    lightHex: '#D1FAE5',
    darkHex: '#047857',
    emblem: 'clover',
    label: 'Trébol',
  },
  {
    slotIndex: 3,
    name: 'Ámbar Dorado',
    hex: '#F59E0B',
    lightHex: '#FEF3C7',
    darkHex: '#B45309',
    emblem: 'crown',
    label: 'Corona',
  },
];

export interface MinigameCatalogEntry {
  id: MinigameId;
  title: string;
  subtitle: string;
  status: 'playable' | 'upcoming';
  minPlayers: number;
  maxPlayers: number;
  defaultDuration: number;
  genre: string;
  description: string;
  rules: string[];
  controlsDesktop: string;
  controlsMobile: string;
}

export const MINIGAME_CATALOG: MinigameCatalogEntry[] = [
  {
    id: 'cuadro-boom',
    title: 'Cuadro Boom',
    subtitle: 'Cuadrilátero de pintar cuadros',
    status: 'playable',
    minPlayers: 2,
    maxPlayers: 4,
    defaultDuration: 60,
    genre: 'Arena · Territorio',
    description:
      'Pinta las baldosas con tu color y forma cuadrados de 2×2 o mayores para detonarlos por puntos multiplicados antes de que tus rivales te roben las esquinas.',
    rules: [
      'Camina sobre las baldosas para pintarlas de tu color.',
      'Completa cualquier rectángulo de 2×2 o más para detonarlo (+15 pts por cuadro).',
      'Usa Acción para hacer un Impulso o activar objetos especiales.',
      'Al terminar el reloj, cada cuadro pintado en el suelo suma +5 pts extra.',
    ],
    controlsDesktop: 'WASD o Flechas para mover · Espacio para Impulso / Objeto',
    controlsMobile: 'Cruceta táctil izquierda · Botón Acción derecho',
  },
  {
    id: 'osos-hielo',
    title: 'Osos en Hielo',
    subtitle: 'Empuje polar en plataforma helada',
    status: 'playable',
    minPlayers: 2,
    maxPlayers: 4,
    defaultDuration: 60,
    genre: 'Física · Knock-Out',
    description:
      'Deslízate sobre un bloque de hielo con inercia realista, carga embestidas para lanzar a los demás osos al agua y mantente a flote mientras el témpano se encoge.',
    rules: [
      'Controla tu oso polar sobre hielo resbaladizo con inercia.',
      'Pulsa Acción para embestir y lanzar lejos a tus rivales (+100 pts por caída).',
      'Recoge potenciadores de Oso Gigante u Onda Ártica sobre el hielo.',
      'La plataforma de hielo se reduce progresivamente cada 15 segundos.',
    ],
    controlsDesktop: 'WASD o Flechas para patinar · Espacio para Embestida',
    controlsMobile: 'Cruceta táctil izquierda · Botón Embestida derecho',
  },
  {
    id: 'pinball-porteria',
    title: 'Pinball Porterías',
    subtitle: 'Defensa de arco con autos en arena',
    status: 'playable',
    minPlayers: 2,
    maxPlayers: 4,
    defaultDuration: 60,
    genre: 'Arcade · Deportes',
    description:
      'Cuatro porterías alrededor de una mesa de pinball frenética donde múltiples esferas rebotan entre bumpers luminosos y debes desviarlas con tu vehículo.',
    rules: [
      'Desliza tu vehículo frente a tu portería para bloquear las esferas.',
      'Pulsa Acción para disparar un Pulso Repulsor y acelerar el tiro.',
      'Anotar en portería rival suma +35 pts; recibir gol resta -15 pts.',
      'Los puestos vacíos (partidas de 2 o 3 jugadores) cierran su arco con muro sólido.',
    ],
    controlsDesktop: 'Flechas / WASD según tu lado · Espacio para Pulso Repulsor',
    controlsMobile: 'Cruceta táctil izquierda · Botón Pulso derecho',
  },
  {
    id: 'pang-vaquero',
    title: 'Pang Dúo',
    subtitle: 'Arpones y esferas que se dividen',
    status: 'playable',
    minPlayers: 2,
    maxPlayers: 4,
    defaultDuration: 60,
    genre: 'Arcade · Reflejos',
    description:
      'Dispara arpones hacia arriba para dividir esferas gigantes que rebotan del cielo en pelotas cada vez más pequeñas mientras esquivas y sumas puntos.',
    rules: [
      'Cada impacto divide la esfera en dos mitades más pequeñas y rápidas.',
      'Destruir esferas pequeñas otorga más puntos (+20 a +60 pts).',
      'Recoge Escudos y Arpones Dobles que caen del cielo.',
      'Si una esfera te golpea sin escudo pierdes -25 pts y obtienes inmunidad breve.',
    ],
    controlsDesktop: 'Izquierda / Derecha (A/D) · Espacio para disparar arpón',
    controlsMobile: 'Botones laterales · Botón Disparar derecho',
  },
  {
    id: 'arana-lienzo',
    title: 'Araña del Lienzo',
    subtitle: 'Conquista el tablero y revela la imagen',
    status: 'playable',
    minPlayers: 2,
    maxPlayers: 4,
    defaultDuration: 60,
    genre: 'Estrategia · Riesgo',
    description:
      'Avanza trazando hilos por el lienzo para cerrar áreas y descubrir la ilustración oculta sin que los orbes ni tus rivales corten tu telaraña.',
    rules: [
      'Eres invulnerable sobre los bordes conquistados, pero vulnerable al trazar.',
      'Cierra un bucle volviendo a zona segura para conquistar y revelar el lienzo (+10 pts/celda).',
      'Corta el hilo de un rival en el aire para sumar +40 pts.',
      'Pulsa Acción para activar Sprint de Seda y cerrar rápido.',
    ],
    controlsDesktop: 'WASD o Flechas para tejer · Espacio para Sprint de Seda',
    controlsMobile: 'Cruceta táctil izquierda · Botón Sprint derecho',
  },
  {
    id: 'flappy-coop',
    title: 'Flappy Enlazado',
    subtitle: 'Vuelo sincronizado entre obstáculos',
    status: 'playable',
    minPlayers: 2,
    maxPlayers: 4,
    defaultDuration: 60,
    genre: 'Cooperativo · Ritmo',
    description:
      'Vuelen al mismo tiempo activando anillos interruptores para abrir compuertas láser de equipo y superar la mayor cantidad de tuberías juntos.',
    rules: [
      'Cada jugador controla su propio pájaro en el mismo cielo sincronizado.',
      'Cruza un Anillo Interruptor para abrir la compuerta láser (+30 pts Sync para el equipo).',
      'Superar cada obstáculo vivo otorga +20 pts individuales.',
      'Si chocas, reapareces en burbuja tras 1.8s (-20 pts) sin quedar fuera.',
    ],
    controlsDesktop: 'Espacio / W / Flecha Arriba o Clic para aletear',
    controlsMobile: 'Botón Aletear o toque directo en la pantalla',
  },
];

export interface RoomPlayer {
  id: string;
  name: string;
  slotIndex: number;
  avatarId?: AvatarId;
  isBot: boolean;
  botDifficulty: BotDifficulty;
  connected: boolean;
  ready: boolean;
  totalScore: number;
}

export interface RoomConfig {
  durationSeconds: number;
}

export interface PlayerInputState {
  dx: number;
  dy: number;
  actionPressed: boolean;
  seq: number;
}

// ---------- Game 1: Cuadro Boom ----------
export type PowerUpKind = 'bomb' | 'boots' | 'bolt' | 'star';

export interface CuadroTile {
  owner: number | null;
  flashTimer: number;
  burstOwner: number | null;
}

export interface CuadroPickup {
  id: string;
  col: number;
  row: number;
  kind: PowerUpKind;
}

export interface CuadroBurstEvent {
  id: string;
  slotIndex: number;
  x: number;
  y: number;
  w: number;
  h: number;
  points: number;
  kind: 'square' | 'bomb' | 'bolt' | 'dash';
}

export interface CuadroPlayerState {
  id: string;
  slotIndex: number;
  name: string;
  avatarId?: AvatarId;
  isBot: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facingX: number;
  facingY: number;
  score: number;
  squaresDetonated: number;
  tilesPainted: number;
  territoryBonus: number;
  heldPowerUp: PowerUpKind | null;
  speedBoostTimer: number;
  doublePointsTimer: number;
  stunTimer: number;
  dashCooldown: number;
  dashTimer: number;
}

export interface CuadroBoomState {
  gameId: 'cuadro-boom';
  gridSize: number;
  durationSeconds: number;
  timeRemaining: number;
  tiles: CuadroTile[];
  players: CuadroPlayerState[];
  pickups: CuadroPickup[];
  recentEvents: CuadroBurstEvent[];
  tick: number;
}

// ---------- Game 2: Osos en Hielo ----------
export type IcePickupKind = 'giant' | 'shock';

export interface IcePickup {
  id: string;
  x: number;
  y: number;
  kind: IcePickupKind;
}

export interface IceEvent {
  id: string;
  slotIndex: number;
  x: number;
  y: number;
  points: number;
  kind: 'splash' | 'hit' | 'dash' | 'shock' | 'shrink';
}

export interface IceBearState {
  id: string;
  slotIndex: number;
  name: string;
  avatarId?: AvatarId;
  isBot: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facingX: number;
  facingY: number;
  radius: number;
  score: number;
  knockouts: number;
  falls: number;
  alive: boolean;
  respawnTimer: number;
  invulnTimer: number;
  dashTimer: number;
  dashCooldown: number;
  giantTimer: number;
  heldPowerUp: IcePickupKind | null;
}

export interface OsosHieloState {
  gameId: 'osos-hielo';
  durationSeconds: number;
  timeRemaining: number;
  arenaRadius: number;
  maxArenaRadius: number;
  shrinkWarning: boolean;
  players: IceBearState[];
  pickups: IcePickup[];
  recentEvents: IceEvent[];
  tick: number;
}

// ---------- Game 3: Pinball Porterías ----------
export interface PinballCarState {
  id: string;
  slotIndex: number;
  name: string;
  avatarId?: AvatarId;
  isBot: boolean;
  pos: number;
  vel: number;
  pulseTimer: number;
  pulseCooldown: number;
  score: number;
  goalsScored: number;
  goalsConceded: number;
  saves: number;
}

export interface PinballBallState {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  isGolden: boolean;
  lastTouchSlot: number | null;
}

export interface PinballBumperState {
  id: string;
  x: number;
  y: number;
  radius: number;
  hitFlash: number;
}

export interface PinballEvent {
  id: string;
  slotIndex: number;
  x: number;
  y: number;
  points: number;
  kind: 'goal' | 'bumper' | 'save' | 'pulse';
}

export interface PinballPorteriaState {
  gameId: 'pinball-porteria';
  arenaHalfSize: number;
  goalHalfWidth: number;
  durationSeconds: number;
  timeRemaining: number;
  activeSlots: number[];
  players: PinballCarState[];
  balls: PinballBallState[];
  bumpers: PinballBumperState[];
  recentEvents: PinballEvent[];
  tick: number;
}

// ---------- Game 4: Pang Dúo ----------
export type PangPickupKind = 'double' | 'shield';

export interface PangPlayerState {
  id: string;
  slotIndex: number;
  name: string;
  avatarId?: AvatarId;
  isBot: boolean;
  x: number;
  facing: number;
  score: number;
  ballsPopped: number;
  hitsTaken: number;
  invulnTimer: number;
  hasShield: boolean;
  doubleShotTimer: number;
  shootCooldown: number;
}

export interface PangHarpoonState {
  id: string;
  ownerId: string;
  slotIndex: number;
  x: number;
  tipY: number;
}

export interface PangBallState {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: 3 | 2 | 1 | 0;
  radius: number;
  colorIndex: number;
}

export interface PangPickupState {
  id: string;
  x: number;
  y: number;
  kind: PangPickupKind;
}

export interface PangEvent {
  id: string;
  slotIndex: number;
  x: number;
  y: number;
  points: number;
  kind: 'pop' | 'hit' | 'shoot' | 'pickup';
}

export interface PangPlatform {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PangVaqueroState {
  gameId: 'pang-vaquero';
  worldWidth: number;
  worldHeight: number;
  durationSeconds: number;
  timeRemaining: number;
  platforms: PangPlatform[];
  players: PangPlayerState[];
  harpoons: PangHarpoonState[];
  balls: PangBallState[];
  pickups: PangPickupState[];
  recentEvents: PangEvent[];
  tick: number;
}

// ---------- Game 5: Araña del Lienzo ----------
export interface AranaPlayerState {
  id: string;
  slotIndex: number;
  name: string;
  avatarId?: AvatarId;
  isBot: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  drawing: boolean;
  trail: Array<{ col: number; row: number }>;
  score: number;
  cellsClaimed: number;
  cutsMade: number;
  invulnTimer: number;
  sprintTimer: number;
  sprintCooldown: number;
}

export interface AranaOrbState {
  id: string;
  kind?: 'bat' | 'slime' | 'goblin' | 'skeleton' | 'beetle' | 'skull';
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface AranaEvent {
  id: string;
  slotIndex: number;
  x: number;
  y: number;
  points: number;
  kind: 'claim' | 'cut' | 'sprint';
}

export interface AranaLienzoState {
  gameId: 'arana-lienzo';
  gridCols: number;
  gridRows: number;
  durationSeconds: number;
  timeRemaining: number;
  claimedOwners: number[]; // -1 = unclaimed, 0..3 = player slotIndex
  revealedPercent: number;
  players: AranaPlayerState[];
  orbs: AranaOrbState[];
  recentEvents: AranaEvent[];
  tick: number;
}

// ---------- Game 6: Flappy Enlazado ----------
export interface FlappyPlayerState {
  id: string;
  slotIndex: number;
  name: string;
  avatarId?: AvatarId;
  isBot: boolean;
  y: number;
  vy: number;
  alive: boolean;
  respawnTimer: number;
  invulnTimer: number;
  score: number;
  pipesCleared: number;
  switchesHit: number;
}

export interface FlappyPipeState {
  id: string;
  x: number;
  gapY: number;
  gapHeight: number;
  hasGate: boolean;
  gateOpen: boolean;
  switchX: number;
  switchY: number;
  switchColorSlot: number;
  passedBy: string[];
}

export interface FlappyEvent {
  id: string;
  slotIndex: number;
  x: number;
  y: number;
  points: number;
  kind: 'flap' | 'switch' | 'crash' | 'pipe';
}

export interface FlappyCoopState {
  gameId: 'flappy-coop';
  worldWidth: number;
  worldHeight: number;
  birdX: number;
  durationSeconds: number;
  timeRemaining: number;
  teamSyncCount: number;
  players: FlappyPlayerState[];
  pipes: FlappyPipeState[];
  recentEvents: FlappyEvent[];
  tick: number;
}

export type ActiveGameState =
  | CuadroBoomState
  | OsosHieloState
  | PinballPorteriaState
  | PangVaqueroState
  | AranaLienzoState
  | FlappyCoopState;

export interface RoundRankingEntry {
  playerId: string;
  slotIndex: number;
  name: string;
  avatarId?: AvatarId;
  isBot: boolean;
  score: number;
  statPrimary: string;
  statSecondary: string;
}

export interface RoomSnapshot {
  roomCode: string;
  hostId: string | null;
  selectedGameId: MinigameId;
  phase: RoomPhase;
  countdownRemaining: number;
  config: RoomConfig;
  players: RoomPlayer[];
  gameState: ActiveGameState | null;
  summary: RoundRankingEntry[] | null;
  serverTime: number;
}

export type ClientMessage =
  | {
      type: 'join';
      name: string;
      avatarId?: AvatarId;
      sessionToken: string;
      preferredSlot?: number;
    }
  | {
      type: 'set_avatar';
      avatarId: AvatarId;
    }
  | {
      type: 'add_bot';
      difficulty?: BotDifficulty;
    }
  | {
      type: 'remove_bot';
      slotIndex: number;
    }
  | {
      type: 'select_game';
      gameId: MinigameId;
    }
  | {
      type: 'update_config';
      config: Partial<RoomConfig>;
    }
  | {
      type: 'set_ready';
      ready: boolean;
    }
  | {
      type: 'start_game';
    }
  | {
      type: 'play_again';
    }
  | {
      type: 'back_to_lobby';
    }
  | {
      type: 'input';
      input: PlayerInputState;
    }
  | {
      type: 'ping';
      clientTime: number;
    };

export type ServerMessage =
  | {
      type: 'welcome';
      playerId: string;
      slotIndex: number;
      sessionToken: string;
      snapshot: RoomSnapshot;
    }
  | {
      type: 'room_snapshot';
      snapshot: RoomSnapshot;
    }
  | {
      type: 'game_tick';
      gameState: ActiveGameState;
      serverTime: number;
    }
  | {
      type: 'error';
      code: string;
      message: string;
    }
  | {
      type: 'pong';
      clientTime: number;
      serverTime: number;
    };
