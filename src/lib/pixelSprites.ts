import { AvatarId } from '../shared/protocol.ts';

export type EnemySpriteKind = 'bat' | 'slime' | 'goblin' | 'skeleton' | 'beetle' | 'skull';

export interface AvatarDefinition {
  id: AvatarId;
  label: string;
  bgHex: string;
}

export const AVATAR_CATALOG: AvatarDefinition[] = [
  { id: 'pixel-cat', label: 'Michi', bgHex: '#FED7AA' },
  { id: 'pixel-frog', label: 'Ranita', bgHex: '#BBF7D0' },
  { id: 'pixel-dino', label: 'Dino', bgHex: '#D9F99D' },
  { id: 'pixel-penguin', label: 'Pingüino', bgHex: '#BAE6FD' },
  { id: 'pixel-knight', label: 'Héroe', bgHex: '#FECACA' },
  { id: 'pixel-ghost', label: 'Espectro', bgHex: '#DDD6FE' },
  { id: 'pixel-astro', label: 'Astro', bgHex: '#E0F2FE' },
];

type PaletteMap = Record<string, string>;

interface SpriteSpec {
  rows: string[];
  palette: PaletteMap;
}

const OUTLINE = '#161015';

// 16-bit shaded RPG pixel art (inspired by classic SNES/Stardew/Fantasy sheets)
const AVATAR_MATRICES: Record<AvatarId, SpriteSpec> = {
  'pixel-cat': {
    palette: {
      K: OUTLINE,
      O: '#F97316', // mid orange fur
      H: '#FDBA74', // highlight orange
      D: '#C2410C', // shadow orange fur
      C: '#FFFBEB', // cream muzzle/belly
      S: '#FDE68A', // warm cream shadow
      P: '#FB7185', // pink inner ear / nose
      W: '#FFFFFF', // eye shine
      E: '#1E293B', // pupil
    },
    rows: [
      '..KKK..........KKK..',
      '.KHHHK........KHHHK.',
      '.KHPK.KKKKKKKK.KPHK.',
      '.KHHKHHHHHHHHHHKHHK.',
      '.KHOHHHHHHHHHHHHOHK.',
      'KHOOHDDHHHHHHDDHOOHK',
      'KHOOOOOOOOOOOOOOOOHK',
      'KOOKEWOOOOOOOOKEWOOK',
      'KOOKEEOOOOOOOOKEEOK.',
      'KOOPOOCCCCCCCCOOPOOK',
      'KOOOOCCCPPPCCCCOOOOK',
      '.KDOOCCCCCCCCCCOODK.',
      '..KKKKKKKKKKKKKKKK..',
      '..KHOCCCSSSSCCCOHK..',
      '.KHOOCCCSSSSCCCOOHK.',
      '.KDOOCCCCCCCCCCOODK.',
      '..KDDKKOOOOOOKKDDK..',
      '..KKKK.KKKKKK.KKKK..',
    ],
  },
  'pixel-frog': {
    palette: {
      K: OUTLINE,
      G: '#22C55E', // mid green
      H: '#86EFAC', // highlight lime
      D: '#15803D', // deep shadow green
      C: '#FEF9C3', // cream belly
      S: '#FDE047', // belly highlight
      W: '#FFFFFF', // eye sclera
      E: '#0F172A', // pupil
      P: '#FB7185', // rosy cheek
    },
    rows: [
      '..KKKK......KKKK....',
      '.KWWWWK....KWWWWK...',
      '.KWEWWK.KK.KWEWWK...',
      '.KWWWGKKKKKKGWWWK...',
      '.KHHHHHHHHHHHHHHK...',
      'KHHGGGGGGGGGGGGHHK..',
      'KGGPPGGGGGGGGPPGGK..',
      'KGGGDDDDDDDDDDGGGK..',
      'KGGGGGGGGGGGGGGGGK..',
      '.KDGGGGCCCCCCGGGDK..',
      '..KKKKKKKKKKKKKKK...',
      '.KHGCCSSSSSSSCCGHK..',
      'KHGCCCCSSSSSSCCCGHK.',
      'KDGCCCCCCCCCCCCCGDK.',
      '.KKDGGGGGGGGGGGDKK..',
      '.KKK..KKKKKK..KKK...',
    ],
  },
  'pixel-dino': {
    palette: {
      K: OUTLINE,
      G: '#65A30D', // mid dino green
      H: '#BEF264', // highlight lime
      D: '#3F6212', // shadow moss green
      O: '#F97316', // dorsal spikes
      A: '#FACC15', // spike highlight
      C: '#FEF08A', // belly scales
      W: '#FFFFFF',
      E: '#0F172A',
    },
    rows: [
      '....KK.KKKKKKK......',
      '...KAOKHHHHHHHK.....',
      '...KKOHGGGGGGGGK....',
      '..KAOHGGGGWEGGGGK...',
      '..KKOGGGGGKEGGGGK...',
      '.KAOHGGGGGGGGGGGGK..',
      '.KKOGGGGGGGGGGGGGK..',
      '..KHGGGGGKKKKKKKK...',
      '..KGGGGGGDDDDDK.....',
      '.KAOOGGGGGGGGK......',
      '.KKOHGGCCCCCCGK.....',
      '.KDOGGCCCCCCCCGK....',
      'KDOOGGCCCCCCCCGK....',
      'KK.KDDGGGGGGGGK.....',
      '...KKDGGKKDDGGK.....',
      '....KKKK..KKKK......',
    ],
  },
  'pixel-penguin': {
    palette: {
      K: OUTLINE,
      N: '#334155', // slate navy coat
      H: '#64748B', // slate highlight
      D: '#1E293B', // deep navy shadow
      W: '#F8FAFC', // snow white face/belly
      S: '#CBD5E1', // subtle feather shadow
      O: '#F97316', // orange beak/feet
      Y: '#FACC15', // beak highlight
      P: '#FDA4AF', // rosy cheeks
      C: '#38BDF8', // cozy cyan scarf
      B: '#0284C7', // scarf shadow
      E: '#0F172A', // eyes
    },
    rows: [
      '.....KKKKKKKKK......',
      '...KKHHHHHHHHHKK....',
      '..KHHNNNNNNNNNHHK...',
      '..KNNNNWWWWWWNNNNK..',
      '.KNNNWWWEWWWEWWWNNK.',
      '.KNNWWPWWYYWWPWWNNK.',
      '.KNNNWWWWOOOWWWNNNK.',
      '..KNNNWWWWWWWWNNNK..',
      '..KKCCCCCCCCCCCCKK..',
      '.KNNCCBBBBBBBBCCNNK.',
      'KHNNWWSSSSSSSSWWNNHK',
      'KNNNWWWWWWWWWWWWNNNK',
      'KDNNWWWWWWWWWWWWNNDK',
      '.KDNWWWWWWWWWWWWNDK.',
      '..KKDDDDWWWWDDDDKK..',
      '...KOOYKK..KKYOOK...',
      '...KKKKK....KKKKK...',
    ],
  },
  'pixel-knight': {
    palette: {
      K: OUTLINE,
      R: '#DC2626', // red hair
      H: '#F87171', // hair highlight
      F: '#FDBA74', // skin
      S: '#E2E8F0', // steel armor/sword
      M: '#94A3B8', // steel mid
      D: '#475569', // steel dark
      B: '#2563EB', // blue tunic
      Y: '#FACC15', // gold hilt/buckle
      L: '#78350F', // leather boots
      E: '#0F172A',
    },
    rows: [
      '...KKKKKK....KKK....',
      '..KHHHHHRK...KSK....',
      '.KHRRRRRRRK..KSMK...',
      '.KRRFFFFFRK..KSMK...',
      '.KRFKEFKEFK..KSMK...',
      '..KFFFFFFK...KSMK...',
      '..KKKKKKKK...KSMK...',
      '.KSMBBBBMSK.KYYYK...',
      'KSMMBBBBMMKK.KYK....',
      'KDDKYYYYKDDKKKYK....',
      '.KKBBBBBBKKKKKK.....',
      '..KBBBBBBK..........',
      '..KBBKKBBK..........',
      '..KLLKKLLK..........',
      '..KKKK.KKKK.........',
    ],
  },
  'pixel-ghost': {
    palette: {
      K: OUTLINE,
      W: '#F5F3FF',
      H: '#FFFFFF',
      S: '#DDD6FE',
      V: '#A78BFA',
      D: '#7C3AED',
      Y: '#FDE047',
      P: '#F472B6',
    },
    rows: [
      '.....KKKKKKKK.......',
      '...KKHHHHHHHHKK.....',
      '..KHHWWWWWWWWHHK....',
      '.KHWWWWWWWWWWWWWK...',
      '.KWWKKWWWWWWKKWWK...',
      '.KWWKYWWWWWWKYWWK...',
      '.KWWKKWWWWWWKKWWK...',
      '.KWPPWWWWWWWWPPWK...',
      '.KWWWWWWWWWWWWWWK...',
      '.KSSWWWWWWWWWWSSK...',
      '.KVVSSSSSSSSSSVVK...',
      '.KVVVVSSSSSSVVVVK...',
      '.KWKVVWKWWKWVVKWK...',
      '..K.KK..KK..KK.K....',
    ],
  },
  'pixel-astro': {
    palette: {
      K: OUTLINE,
      W: '#F8FAFC',
      S: '#CBD5E1',
      D: '#64748B',
      C: '#38BDF8',
      H: '#E0F2FE',
      B: '#0369A1',
      O: '#F97316',
    },
    rows: [
      '.....KKKKKKKK.......',
      '...KKWWWWWWWWKK.....',
      '..KWWWWWWWWWWWWK....',
      '.KWWKKKKKKKKKKWWK...',
      '.KWKHHHCCCCCCCKWK...',
      '.KWKHHCCCCCCCCBWK...',
      '.KWKCCCCCCCCBBKWK...',
      '.KWWKKKKKKKKKKWWK...',
      '..KSSWWWWWWWWSSK....',
      '.KDDWWOOOOOOWWDDK...',
      '.KDDWWSSCCSSWWDDK...',
      '..KKWWWWWWWWWWKK....',
      '..KSSSKK..KKSSSK....',
      '..KKKK......KKKK....',
    ],
  },
};

// 16-bit shaded Mecha Bot matching the RPG avatar aesthetic
const BOT_MATRIX: SpriteSpec = {
  palette: {
    K: OUTLINE,
    Y: '#FACC15', // antenna / gold rivets
    O: '#EA580C', // amber shading
    S: '#E2E8F0', // light steel
    M: '#94A3B8', // mid steel
    D: '#475569', // dark steel
    T: '#0F766E', // CRT screen bg
    C: '#2DD4BF', // CRT screen highlight
    G: '#FEF08A', // glowing LED eyes & smile
  },
  rows: [
    '.......KK...........',
    '......KYYK..........',
    '.......KK...........',
    '...KKKKKKKKKKKK.....',
    '..KSSSSSSSSSSSSK....',
    '.KSMTTTTTTTTTTMSK...',
    '.KSMTCGGGGGGCTMSK...',
    'KYDMTCGGTTGGCTMDYK..',
    'KODMTTGTTTTGTTMDYK..',
    '.KDMTTGGGGGGTTMDK...',
    '.KSDTTTTTTTTTTDSK...',
    '..KKKKKKKKKKKKKK....',
    '..KSSMMDDDDMMSSK....',
    '.KYSMMMSSSSMMMSYK...',
    '.KDDMMMSSSSMMMDDK...',
    '..KKDDDDKKDDDDKK....',
    '...KDDDK..KDDDK.....',
    '...KKKK....KKKK.....',
  ],
};

// 16-bit shaded fantasy monsters matching the uploaded enemy sprite sheet
const ENEMY_MATRICES: Record<'bat' | 'slime' | 'goblin' | 'skeleton', SpriteSpec[]> = {
  bat: [
    {
      palette: {
        K: OUTLINE,
        P: '#9D4EDD', // wing membrane highlight
        M: '#7E22CE', // wing mid plum
        W: '#581C87', // wing shadow
        B: '#6B5E62', // furry body mid
        H: '#9E8F94', // fur highlight
        D: '#3F3539', // fur shadow
        R: '#EF4444', // glowing red eye
        L: '#FCA5A5', // eye glint
      },
      rows: [
        '.KKK................KKK.',
        'KPPPK...KK....KK...KPPPK',
        'KPMMPK.KHBK..KBHK.KPMMPK',
        'KPMWWPKKHBBKKBBHKKPWWMPK',
        'KMWWWPKKBBBBBBBBKKPWWWMK',
        '.KMWWKKBBRBBBBBRBKKWWMK.',
        '..KKK.KBBBDKKDBBBK.KKK..',
        '......KBBBBBBBBBBK......',
        '......KDBBHHHHBBDK......',
        '.......KDBBBBBBDK.......',
        '.......KKDDDDDDKK.......',
        '........KDK..KDK........',
      ],
    },
    {
      palette: {
        K: OUTLINE,
        P: '#9D4EDD',
        M: '#7E22CE',
        W: '#581C87',
        B: '#6B5E62',
        H: '#9E8F94',
        D: '#3F3539',
        R: '#EF4444',
        L: '#FCA5A5',
      },
      rows: [
        '........KK....KK........',
        '.......KHBK..KBHK.......',
        '......KHBBKKKKBBHK......',
        '....KKKBBBBBBBBBBKKK....',
        '..KKPPKBBRBBBBBRBKPPKK..',
        '.KPMWWKBBBDKKDBBBKWWMPK.',
        'KPMWWWKBBBBBBBBBBKWWWMPK',
        'KMWWKK.KDBBHHBBDK.KKWWMK',
        '.KKK....KDBBBBDK....KKK.',
        '........KKDDDDKK........',
        '.........KK..KK.........',
        '........................',
      ],
    },
  ],
  slime: [
    {
      palette: {
        K: OUTLINE,
        L: '#86EFAC', // bright top highlight
        G: '#22C55E', // mid emerald
        D: '#15803D', // deep bottom shadow
        W: '#FFFFFF', // gloss & eyes
        E: '#0F172A', // pupils & smile
      },
      rows: [
        '.......KK.........',
        '......KLLK........',
        '......KGGK........',
        '....KKLGGKK.......',
        '...KLLGGGGGGK.....',
        '..KLWWGGGGGGGK....',
        '.KLWWGGGGGGGGGK...',
        '.KGGGGKWWKGGKWWK..',
        'KGGGGGGKEKGGGKEKK.',
        'KGGGGGGKKKKKKKKGGK',
        'KGGGKGGGGGGGGKGGDK',
        'KDDDDKKKKKKKKDDDDK',
        '.KDDDDDDDDDDDDDDK.',
        '..KKKKKKKKKKKKKK..',
      ],
    },
    {
      palette: {
        K: OUTLINE,
        L: '#86EFAC',
        G: '#22C55E',
        D: '#15803D',
        W: '#FFFFFF',
        E: '#0F172A',
      },
      rows: [
        '..................',
        '.......KK.........',
        '......KLLK........',
        '....KKLGGKK.......',
        '..KKLLGGGGGGKK....',
        '.KLWWGGGGGGGGGK...',
        'KLWWGGGGGGGGGGGK..',
        'KGGGGKWWKGGKWWKK..',
        'KGGGGKEKGGGKEKGGK.',
        'KGGGGGKKKKKKKKGGDK',
        'KDDDKGGGGGGGGKDDDK',
        '.KDDDKKKKKKKKDDDK.',
        '..KKKKKKKKKKKKKK..',
        '..................',
      ],
    },
  ],
  goblin: [
    {
      palette: {
        K: OUTLINE,
        G: '#65A30D',
        H: '#BEF264',
        D: '#3F6212',
        S: '#E2E8F0',
        M: '#94A3B8',
        Y: '#FACC15',
        L: '#78350F',
        W: '#FFFFFF',
        E: '#0F172A',
      },
      rows: [
        '..K......KKKKKK...',
        '.KSK...KKHHHHHHKK.',
        '.KSMK.KKGGGGGGGGKK',
        '.KSMKKHGGGGGGGGGGK',
        '.KSMK.KGGKEGGKEGGK',
        '.KYYK.KGGGGGGGGGGK',
        '..KYK..KKDDDDDDKK.',
        '..KYK.KMMLLLLLLMMK',
        '..KKKKKKKKYYYYKKKK',
        '....KLLLLLLLLLLK..',
        '....KDDKK..KKDDK..',
        '....KKKK....KKKK..',
      ],
    },
    {
      palette: {
        K: OUTLINE,
        G: '#65A30D',
        H: '#BEF264',
        D: '#3F6212',
        S: '#E2E8F0',
        M: '#94A3B8',
        Y: '#FACC15',
        L: '#78350F',
        W: '#FFFFFF',
        E: '#0F172A',
      },
      rows: [
        '.........KKKKKK...',
        '..K....KKHHHHHHKK.',
        '.KSK..KKGGGGGGGGKK',
        '.KSMKKHGGGGGGGGGGK',
        '.KSMK.KGGKEGGKEGGK',
        '.KYYK.KGGGGGGGGGGK',
        '..KYK..KKDDDDDDKK.',
        '..KYKKMMMLLLLLLMMK',
        '..KKKKKKKKYYYYKKKK',
        '....KLLLLLLLLLLK..',
        '...KDDKK....KKDDK.',
        '...KKKK......KKKK.',
      ],
    },
  ],
  skeleton: [
    {
      palette: {
        K: OUTLINE,
        W: '#FEFCE8', // ivory highlight
        B: '#E7E5E4', // bone mid
        S: '#A8A29E', // bone shadow
      },
      rows: [
        '....KKKKKKK.......',
        '...KWWWWWWWK......',
        '..KWWBBBBBBWK.....',
        '..KWBKKBBKKBWK....',
        '..KWBKKBBKKBWK....',
        '..KWWBBKKBBWWK....',
        '...KKWBKBKWKK.....',
        '....KKKKKKKK......',
        '..KKWWKWWKWWKK....',
        '.KWK.KSSSSK.KWK...',
        '.KWK.KWWWWK.KWK...',
        '.KK...KSSK...KK...',
        '.....KWKKWK.......',
        '....KWK..KWK......',
        '....KKK..KKK......',
      ],
    },
    {
      palette: {
        K: OUTLINE,
        W: '#FEFCE8',
        B: '#E7E5E4',
        S: '#A8A29E',
      },
      rows: [
        '....KKKKKKK.......',
        '...KWWWWWWWK......',
        '..KWWBBBBBBWK.....',
        '..KWBKKBBKKBWK....',
        '..KWBKKBBKKBWK....',
        '..KWWBBKKBBWWK....',
        '...KKWBKBKWKK.....',
        '....KKKKKKKK......',
        '..KKWWKWWKWWKK....',
        '.KWK.KSSSSK.KWK...',
        '..KK.KWWWWK.KWK...',
        '......KSSK...KK...',
        '....KWKKWK........',
        '...KWK..KWK.......',
        '...KKK..KKK.......',
      ],
    },
  ],
};

function darkenHex(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
  const b = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
  return `rgb(${r},${g},${b})`;
}

function renderPixelMatrix(rows: string[], palette: PaletteMap, pixelSize = 3): HTMLCanvasElement {
  const h = rows.length;
  const w = Math.max(...rows.map((r) => r.length));
  const canvas = document.createElement('canvas');
  canvas.width = w * pixelSize;
  canvas.height = h * pixelSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.' || !palette[ch]) continue;
      ctx.fillStyle = palette[ch];
      ctx.fillRect(x * pixelSize, y * pixelSize, pixelSize, pixelSize);
    }
  }
  return canvas;
}

/**
 * Generates a crisp 2.5D Isometric voxel-extruded pixel-art sprite from a 16-bit matrix:
 * - Subtle 3/4 isometric height tilt across columns
 * - 2-layer 3D depth extrusion in shaded/outline tones
 * - Crisp integer-grid pixels so imageSmoothingEnabled=false stays razor-sharp
 */
function renderIsometricMatrix(
  rows: string[],
  palette: PaletteMap,
  pixelSize = 3
): HTMLCanvasElement {
  const h = rows.length;
  const w = Math.max(...rows.map((r) => r.length));
  const padX = 4;
  const padY = 5;
  const canvas = document.createElement('canvas');
  canvas.width = (w + padX * 2) * pixelSize;
  canvas.height = (h + padY * 2) * pixelSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const isoTurn = (x: number, y: number) => {
    const nx = x + 2;
    const ny = Math.round(y * 0.92 + (w - 1 - x) * 0.16) + 2;
    return { gx: nx, gy: ny };
  };

  // Pass 1: Back-right 3D voxel extrusion (depth 2)
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.' || !palette[ch]) continue;
      const { gx, gy } = isoTurn(x, y);
      ctx.fillStyle = OUTLINE;
      ctx.fillRect((gx + 2) * pixelSize, (gy - 1) * pixelSize, pixelSize, pixelSize);
    }
  }

  // Pass 2: Mid 3D depth bevel (depth 1)
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.' || !palette[ch]) continue;
      const { gx, gy } = isoTurn(x, y);
      ctx.fillStyle = ch === 'K' ? OUTLINE : darkenHex(palette[ch], 0.58);
      ctx.fillRect((gx + 1) * pixelSize, gy * pixelSize, pixelSize, pixelSize);
    }
  }

  // Pass 3: Front shaded 16-bit sprite face
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.' || !palette[ch]) continue;
      const { gx, gy } = isoTurn(x, y);
      ctx.fillStyle = palette[ch];
      ctx.fillRect(gx * pixelSize, gy * pixelSize, pixelSize, pixelSize);
    }
  }

  return canvas;
}

const avatarCanvasCache = new Map<AvatarId, HTMLCanvasElement>();
const isoAvatarCanvasCache = new Map<AvatarId, HTMLCanvasElement>();
const avatarUrlCache = new Map<AvatarId, string>();
const enemyCanvasCache = new Map<string, HTMLCanvasElement>();
let botCanvasCache: HTMLCanvasElement | null = null;
let isoBotCanvasCache: HTMLCanvasElement | null = null;
let botUrlCache: string | null = null;

function resolveAvatarKey(avatarId?: AvatarId): AvatarId {
  return avatarId && AVATAR_MATRICES[avatarId] ? avatarId : 'pixel-cat';
}

export function getAvatarCanvas(avatarId?: AvatarId): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const key = resolveAvatarKey(avatarId);
  let c = avatarCanvasCache.get(key);
  if (!c) {
    const spec = AVATAR_MATRICES[key];
    c = renderPixelMatrix(spec.rows, spec.palette, 3);
    avatarCanvasCache.set(key, c);
  }
  return c;
}

export function getIsometricAvatarCanvas(avatarId?: AvatarId): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const key = resolveAvatarKey(avatarId);
  let c = isoAvatarCanvasCache.get(key);
  if (!c) {
    const spec = AVATAR_MATRICES[key];
    c = renderIsometricMatrix(spec.rows, spec.palette, 3);
    isoAvatarCanvasCache.set(key, c);
  }
  return c;
}

export function getAvatarDataUrl(avatarId?: AvatarId): string {
  if (typeof document === 'undefined') return '';
  const key = resolveAvatarKey(avatarId);
  let url = avatarUrlCache.get(key);
  if (!url) {
    const canvas = getAvatarCanvas(key);
    url = canvas ? canvas.toDataURL('image/png') : '';
    avatarUrlCache.set(key, url);
  }
  return url;
}

export function getBotPixelCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (!botCanvasCache) {
    botCanvasCache = renderPixelMatrix(BOT_MATRIX.rows, BOT_MATRIX.palette, 3);
  }
  return botCanvasCache;
}

export function getIsometricBotCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (!isoBotCanvasCache) {
    isoBotCanvasCache = renderIsometricMatrix(BOT_MATRIX.rows, BOT_MATRIX.palette, 3);
  }
  return isoBotCanvasCache;
}

export function getBotPixelDataUrl(): string {
  if (typeof document === 'undefined') return '';
  if (!botUrlCache) {
    const c = getBotPixelCanvas();
    botUrlCache = c ? c.toDataURL('image/png') : '';
  }
  return botUrlCache;
}

export function getEnemySpriteCanvas(kind: EnemySpriteKind, frame: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const normalizedKind: 'bat' | 'slime' | 'goblin' | 'skeleton' =
    kind === 'beetle'
      ? 'slime'
      : kind === 'skull'
        ? 'skeleton'
        : kind;
  const frames = ENEMY_MATRICES[normalizedKind] ?? ENEMY_MATRICES.bat;
  const fIdx = Math.abs(frame) % frames.length;
  const key = `${normalizedKind}_${fIdx}`;
  let c = enemyCanvasCache.get(key);
  if (!c) {
    const spec = frames[fIdx];
    c = renderPixelMatrix(spec.rows, spec.palette, 3);
    enemyCanvasCache.set(key, c);
  }
  return c;
}
