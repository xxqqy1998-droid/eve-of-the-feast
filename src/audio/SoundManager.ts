import type { DamageType } from '../data/types';

class SoundManager {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastHitTime = 0;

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
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.08,
    delaySec = 0,
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + durationSec);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  public playDeploy(): void {
    this.playTone(440, 660, 0.12, 'triangle', 0.09, 0);
    this.playTone(660, 880, 0.09, 'sine', 0.06, 0.05);
  }

  public playHit(damageType: DamageType): void {
    const nowMs = performance.now();
    if (nowMs - this.lastHitTime < 55) return; // Prevent audio clutter during rapid hits
    this.lastHitTime = nowMs;

    if (damageType === 'heal') {
      this.playTone(680, 920, 0.11, 'sine', 0.045);
    } else if (damageType === 'arts') {
      this.playTone(540, 320, 0.1, 'triangle', 0.055);
    } else {
      this.playTone(260, 130, 0.075, 'triangle', 0.06);
    }
  }

  public playSkill(): void {
    this.playTone(587.33, 587.33, 0.12, 'sine', 0.08, 0);
    this.playTone(739.99, 739.99, 0.12, 'sine', 0.08, 0.06);
    this.playTone(880, 987.77, 0.18, 'triangle', 0.09, 0.12);
  }

  public playCostGain(): void {
    this.playTone(880, 1046.5, 0.09, 'sine', 0.05, 0);
  }

  public playLeak(): void {
    this.playTone(220, 140, 0.24, 'sawtooth', 0.07, 0);
  }

  public playVictory(): void {
    this.playTone(523.25, 523.25, 0.14, 'triangle', 0.09, 0);
    this.playTone(659.25, 659.25, 0.14, 'triangle', 0.09, 0.11);
    this.playTone(783.99, 783.99, 0.16, 'triangle', 0.09, 0.22);
    this.playTone(1046.5, 1046.5, 0.32, 'sine', 0.1, 0.34);
  }

  public playDefeat(): void {
    this.playTone(392, 349.23, 0.18, 'triangle', 0.08, 0);
    this.playTone(349.23, 293.66, 0.24, 'triangle', 0.08, 0.18);
    this.playTone(261.63, 220, 0.35, 'sine', 0.08, 0.38);
  }
}

export const soundManager = new SoundManager();
