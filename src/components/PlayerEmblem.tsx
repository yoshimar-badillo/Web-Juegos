import { Clover, Crown, Star, Zap } from 'lucide-react';
import { PLAYER_PALETTES } from '../shared/protocol.ts';

interface PlayerEmblemProps {
  slotIndex: number;
  size?: number;
  className?: string;
}

export function PlayerEmblem({ slotIndex, size = 18, className = '' }: PlayerEmblemProps) {
  const palette = PLAYER_PALETTES[slotIndex % PLAYER_PALETTES.length];
  switch (palette.emblem) {
    case 'star':
      return <Star size={size} className={className} fill="currentColor" aria-hidden="true" />;
    case 'bolt':
      return <Zap size={size} className={className} fill="currentColor" aria-hidden="true" />;
    case 'clover':
      return <Clover size={size} className={className} fill="currentColor" aria-hidden="true" />;
    case 'crown':
      return <Crown size={size} className={className} fill="currentColor" aria-hidden="true" />;
  }
}
