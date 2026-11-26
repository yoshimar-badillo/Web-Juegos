class ArcadeAudio {
  private ctx: AudioContext | null = null;
  private muted = false;

  constructor() {
    try {
      this.muted = localStorage.getItem('bashbox_muted') === '1';
    } catch {
      this.muted = false;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      localStorage.setItem('bashbox_muted', this.muted ? '1' : '0');
    } catch {
      // Ignore storage failures
    }
    return this.muted;
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.08,
    delay = 0
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playPaint(): void {
    this.tone(420 + Math.random() * 90, 0.06, 'triangle', 0.05);
  }

  public playSquareBurst(): void {
    this.tone(523.25, 0.14, 'triangle', 0.09, 0);
    this.tone(659.25, 0.16, 'triangle', 0.09, 0.05);
    this.tone(783.99, 0.22, 'sine', 0.1, 0.1);
  }

  public playDash(): void {
    this.tone(310, 0.09, 'sawtooth', 0.04, 0);
  }

  public playBolt(): void {
    this.tone(880, 0.08, 'square', 0.05, 0);
    this.tone(440, 0.14, 'square', 0.05, 0.06);
  }

  public playBump(): void {
    this.tone(240 + Math.random() * 60, 0.07, 'triangle', 0.07, 0);
  }

  public playSplash(): void {
    this.tone(260, 0.12, 'sine', 0.08, 0);
    this.tone(150, 0.2, 'triangle', 0.08, 0.06);
  }

  public playGoal(): void {
    this.tone(587.33, 0.1, 'square', 0.07, 0);
    this.tone(880, 0.22, 'triangle', 0.09, 0.08);
  }

  public playCountdown(finalGo: boolean): void {
    if (finalGo) {
      this.tone(783.99, 0.25, 'triangle', 0.11, 0);
      this.tone(1046.5, 0.3, 'triangle', 0.11, 0.08);
    } else {
      this.tone(440, 0.12, 'sine', 0.08, 0);
    }
  }

  public playVictory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.tone(n, 0.24, 'triangle', 0.09, idx * 0.09);
    });
  }
}

export const arcadeAudio = new ArcadeAudio();
