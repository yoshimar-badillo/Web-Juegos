import { useEffect, useState } from 'react';
import { getBotPixelCanvas, getBotPixelDataUrl } from './pixelSprites.ts';

export function loadBotSprite(): Promise<{
  canvas: HTMLCanvasElement;
  dataUrl: string;
} | null> {
  if (typeof window === 'undefined') {
    return Promise.resolve(null);
  }
  const canvas = getBotPixelCanvas();
  const dataUrl = getBotPixelDataUrl();
  if (!canvas || !dataUrl) return Promise.resolve(null);
  return Promise.resolve({ canvas, dataUrl });
}

export function getCachedBotCanvas(): HTMLCanvasElement | null {
  return getBotPixelCanvas();
}

export function useBotSpriteUrl(): string {
  const [url, setUrl] = useState<string>(() => getBotPixelDataUrl());

  useEffect(() => {
    const next = getBotPixelDataUrl();
    if (next) setUrl(next);
  }, []);

  return url;
}
