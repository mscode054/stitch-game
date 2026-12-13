/**
 * Zero-dependency procedural Web Audio API sound engine for STITCH.
 * Lazily initializes on first user gesture and safely no-ops in SSR/test environments.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }

    return this.ctx;
  }

  private playTone(params: {
    freq: number;
    endFreq?: number;
    type?: OscillatorType;
    duration: number;
    gain: number;
    delay?: number;
  }): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + (params.delay ?? 0);
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();

    osc.type = params.type ?? 'sine';
    osc.frequency.setValueAtTime(params.freq, now);
    if (params.endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, params.endFreq),
        now + params.duration
      );
    }

    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(params.gain, now + 0.004);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + params.duration);

    osc.connect(amp);
    amp.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + params.duration + 0.01);
  }

  private playFilteredClick(gainValue: number, cutoffHz: number): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const duration = 0.014;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(cutoffHz, ctx.currentTime);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gainValue, ctx.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);

    noise.connect(filter);
    filter.connect(amp);
    amp.connect(ctx.destination);

    noise.start();
  }

  public playKeyTap(): void {
    this.playFilteredClick(0.035, 2200);
    this.playTone({
      freq: 750,
      endFreq: 520,
      type: 'sine',
      duration: 0.014,
      gain: 0.05,
    });
  }

  public playBackspace(): void {
    this.playTone({
      freq: 420,
      endFreq: 280,
      type: 'sine',
      duration: 0.014,
      gain: 0.045,
    });
  }

  public playOverlapTick(width: number): void {
    // Pentatonic marimba-like ping ascending with overlap width (2, 3, 4, 5+)
    const pentatonic = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const index = Math.min(Math.max(0, width - 2), pentatonic.length - 1);
    const freq = pentatonic[index];
    this.playTone({
      freq,
      type: 'triangle',
      duration: 0.11,
      gain: 0.075,
    });
    this.playTone({
      freq: freq * 2,
      type: 'sine',
      duration: 0.07,
      gain: 0.025,
    });
  }

  public playStitchCommit(width: number): void {
    // Tactile snap click
    this.playFilteredClick(0.055, 1800);

    if (width <= 2) {
      this.playTone({ freq: 523.25, type: 'triangle', duration: 0.15, gain: 0.09 });
      return;
    }

    if (width === 3) {
      this.playTone({ freq: 523.25, type: 'triangle', duration: 0.16, gain: 0.085 });
      this.playTone({
        freq: 659.25,
        type: 'triangle',
        duration: 0.2,
        gain: 0.09,
        delay: 0.045,
      });
      return;
    }

    if (width === 4) {
      const notes = [523.25, 659.25, 783.99];
      notes.forEach((freq, i) => {
        this.playTone({
          freq,
          type: 'triangle',
          duration: 0.22,
          gain: 0.09,
          delay: i * 0.035,
        });
      });
      return;
    }

    // 5+ letter stitch: sparkling C major-7th arpeggio
    const notes = [523.25, 659.25, 783.99, 987.77, 1046.5];
    notes.forEach((freq, i) => {
      this.playTone({
        freq,
        type: i >= 3 ? 'sine' : 'triangle',
        duration: 0.28,
        gain: 0.085,
        delay: i * 0.035,
      });
    });
  }

  public playLoopClosed(): void {
    // Joyful rising 5-note harp/chime chord progression
    const notes = [523.25, 659.25, 783.99, 987.77, 1318.51];
    notes.forEach((freq, i) => {
      this.playTone({
        freq,
        type: 'sine',
        duration: 0.42,
        gain: 0.095,
        delay: 0.08 + i * 0.055,
      });
      this.playTone({
        freq: freq * 0.5,
        type: 'triangle',
        duration: 0.35,
        gain: 0.04,
        delay: 0.08 + i * 0.055,
      });
    });
  }

  public playUndo(): void {
    this.playTone({
      freq: 329.63, // E4
      type: 'sine',
      duration: 0.09,
      gain: 0.07,
    });
    this.playTone({
      freq: 261.63, // C4
      type: 'sine',
      duration: 0.12,
      gain: 0.07,
      delay: 0.055,
    });
  }

  public playError(): void {
    this.playTone({
      freq: 170,
      endFreq: 120,
      type: 'triangle',
      duration: 0.095,
      gain: 0.11,
    });
  }

  public playUiClick(): void {
    this.playTone({
      freq: 900,
      endFreq: 680,
      type: 'sine',
      duration: 0.012,
      gain: 0.04,
    });
  }
}

export const soundEngine = new SoundEngine();
