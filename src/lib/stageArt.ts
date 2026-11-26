// Cached offscreen stage backdrops and reveal illustrations for 2D/2.5D arenas
import revealArenaImg from '../assets/images/cuadro_boom_arena_1795137507876.jpg';
import revealCollectionImg from '../assets/images/party_arcade_collection_1795137507641.jpg';

const REVEAL_IMAGES = [revealArenaImg, revealCollectionImg];

let loadedRevealImages: HTMLImageElement[] = [];
let revealInitStarted = false;

export function preloadRevealImages(): void {
  if (revealInitStarted || typeof window === 'undefined') return;
  revealInitStarted = true;
  loadedRevealImages = REVEAL_IMAGES.map((src) => {
    const img = new Image();
    img.src = src;
    return img;
  });
}

export function getReadyRevealImage(seed = 0): HTMLImageElement | null {
  preloadRevealImages();
  if (loadedRevealImages.length === 0) return null;
  const candidate = loadedRevealImages[seed % loadedRevealImages.length];
  if (candidate && candidate.complete && candidate.naturalWidth > 0) {
    return candidate;
  }
  return loadedRevealImages.find((img) => img.complete && img.naturalWidth > 0) ?? null;
}

export function drawMtFujiBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  floorY: number
): void {
  // Crisp arcade blue sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, floorY);
  sky.addColorStop(0, '#0284C7');
  sky.addColorStop(0.65, '#38BDF8');
  sky.addColorStop(1, '#BAE6FD');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, floorY);

  // Soft wispy clouds
  ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
  ctx.beginPath();
  ctx.ellipse(w * 0.34, h * 0.35, w * 0.11, h * 0.016, 0, 0, Math.PI * 2);
  ctx.ellipse(w * 0.2, h * 0.22, w * 0.08, h * 0.02, 0, 0, Math.PI * 2);
  ctx.fill();

  // Distant Mt. Fuji cone
  const peakX = w * 0.63;
  const peakY = h * 0.22;
  ctx.fillStyle = '#64748B';
  ctx.beginPath();
  ctx.moveTo(w * 0.12, floorY * 0.85);
  ctx.lineTo(peakX - w * 0.04, peakY);
  ctx.lineTo(peakX + w * 0.03, peakY);
  ctx.lineTo(w * 1.05, floorY * 0.86);
  ctx.closePath();
  ctx.fill();

  // Snow cap on Mt. Fuji
  ctx.fillStyle = '#F8FAFC';
  ctx.beginPath();
  ctx.moveTo(peakX - w * 0.04, peakY);
  ctx.lineTo(peakX + w * 0.03, peakY);
  ctx.lineTo(peakX + w * 0.16, h * 0.42);
  ctx.lineTo(peakX + w * 0.08, h * 0.38);
  ctx.lineTo(peakX + w * 0.02, h * 0.45);
  ctx.lineTo(peakX - w * 0.05, h * 0.39);
  ctx.lineTo(peakX - w * 0.14, h * 0.43);
  ctx.closePath();
  ctx.fill();

  // Rolling green foothills
  ctx.fillStyle = '#4D7C0F';
  ctx.beginPath();
  ctx.moveTo(0, floorY);
  ctx.lineTo(0, h * 0.65);
  ctx.quadraticCurveTo(w * 0.28, h * 0.52, w * 0.56, h * 0.68);
  ctx.quadraticCurveTo(w * 0.8, h * 0.78, w, h * 0.62);
  ctx.lineTo(w, floorY);
  ctx.closePath();
  ctx.fill();

  // Lush foreground meadow grass
  ctx.fillStyle = '#65A30D';
  ctx.fillRect(0, h * 0.75, w, floorY - h * 0.75);
  ctx.fillStyle = '#84CC16';
  for (let x = 0; x < w; x += 14) {
    ctx.fillRect(x, h * 0.75, 6, floorY - h * 0.75);
  }
}

export function drawBrickBorder(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  borderThickness: number
): void {
  ctx.fillStyle = '#1D4ED8';
  // Top, Left, Right, Bottom frame
  ctx.fillRect(0, 0, w, borderThickness);
  ctx.fillRect(0, h - borderThickness, w, borderThickness);
  ctx.fillRect(0, 0, borderThickness, h);
  ctx.fillRect(w - borderThickness, 0, borderThickness, h);

  // Brick seams
  ctx.strokeStyle = '#93C5FD';
  ctx.lineWidth = 1.5;
  const step = borderThickness * 1.6;
  for (let x = 0; x < w; x += step) {
    ctx.strokeRect(x, 0, step, borderThickness);
    ctx.strokeRect(x, h - borderThickness, step, borderThickness);
  }
  for (let y = 0; y < h; y += step) {
    ctx.strokeRect(0, y, borderThickness, step);
    ctx.strokeRect(w - borderThickness, y, borderThickness, step);
  }
}

export function drawFlappyCityBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  groundY: number,
  timeSec: number
): void {
  // Classic bright Flappy sky
  const sky = ctx.createLinearGradient(0, 0, 0, groundY);
  sky.addColorStop(0, '#38BDF8');
  sky.addColorStop(0.7, '#7DD3FC');
  sky.addColorStop(1, '#BAE6FD');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, groundY);

  // Soft pastel cloud bank
  ctx.fillStyle = '#F0F9FF';
  for (let i = -1; i < 8; i++) {
    const cx = ((i * w * 0.18 - timeSec * 12) % (w * 1.2) + w * 1.2) % (w * 1.2) - w * 0.1;
    ctx.beginPath();
    ctx.arc(cx, groundY - h * 0.17, h * 0.09, 0, Math.PI * 2);
    ctx.arc(cx + h * 0.08, groundY - h * 0.14, h * 0.075, 0, Math.PI * 2);
    ctx.fill();
  }

  // City skyline silhouette (soft mint-teal)
  ctx.fillStyle = '#A7F3D0';
  const bWidth = w / 14;
  const heights = [0.22, 0.3, 0.18, 0.34, 0.25, 0.28, 0.2, 0.32, 0.24, 0.29, 0.19, 0.31, 0.22, 0.27];
  for (let i = 0; i < 14; i++) {
    const bh = h * heights[i % heights.length];
    ctx.fillRect(i * bWidth + 2, groundY - bh, bWidth - 4, bh);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    for (let wy = groundY - bh + 8; wy < groundY - 30; wy += 14) {
      ctx.fillRect(i * bWidth + 6, wy, 5, 7);
      if (bWidth > 22) ctx.fillRect(i * bWidth + bWidth - 13, wy, 5, 7);
    }
    ctx.fillStyle = '#A7F3D0';
  }

  // Rolling foreground bushes
  ctx.fillStyle = '#4ADE80';
  for (let i = 0; i < 12; i++) {
    ctx.beginPath();
    ctx.arc(i * (w / 10), groundY, h * 0.08, Math.PI, 0);
    ctx.fill();
  }
}

export function projectPerspective(
  nx: number,
  ny: number,
  cx: number,
  topY: number,
  arenaH: number,
  halfBottomW: number,
  topRatio = 0.72
): { x: number; y: number; scale: number } {
  const t = Math.max(0, Math.min(1, (ny + 1) / 2));
  const persp = topRatio + (1 - topRatio) * t;
  const foreshortenedT = Math.pow(t, 1.07);
  return {
    x: cx + nx * halfBottomW * persp,
    y: topY + foreshortenedT * arenaH,
    scale: persp,
  };
}
