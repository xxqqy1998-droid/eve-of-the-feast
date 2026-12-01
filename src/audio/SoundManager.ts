import type { DamageType, VoiceLanguage, VoiceLineDef, VoiceLineSlot } from '../data/types';

export type BgmScene = 'home' | 'stages' | 'battle' | 'boss' | 'theater' | 'silent';

export type SfxKey =
  | 'deploy'
  | 'retreat'
  | 'hit_physical'
  | 'hit_arts'
  | 'hit_heal'
  | 'skill'
  | 'cost_gain'
  | 'leak'
  | 'victory'
  | 'defeat'
  | 'ui_click'
  | 'gacha_box_appear'
  | 'gacha_open_r1'
  | 'gacha_open_r2'
  | 'gacha_open_r3'
  | 'gacha_reveal_r3';

export interface VoiceTriggerEvent {
  operatorId: string;
  slot: VoiceLineSlot | 'enemy';
  text: string;
  hasAudio: boolean;
  timestamp: number;
}

export interface AudioTrackVolumes {
  master: number;
  bgm: number;
  sfx: number;
  vo: number;
}

interface BgmPattern {
  stepMs: number;
  notes: (number | null)[];
  bassNotes: (number | null)[];
  wave: OscillatorType;
  peak: number;
}

const PROCEDURAL_BGM_PATTERNS: Record<Exclude<BgmScene, 'silent'>, BgmPattern> = {
  // Cozy warm cream-waltz music box
  home: {
    stepMs: 460,
    notes: [523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 880.0, 659.25],
    bassNotes: [261.63, null, 392.0, null, 293.66, null, 349.23, null],
    wave: 'sine',
    peak: 0.032,
  },
  // Light curious preparation chime
  stages: {
    stepMs: 400,
    notes: [587.33, 659.25, 783.99, 880.0, 783.99, 659.25, 587.33, 523.25],
    bassNotes: [293.66, null, 220.0, null, 246.94, null, 261.63, null],
    wave: 'triangle',
    peak: 0.028,
  },
  // Upbeat playful pastry defense march
  battle: {
    stepMs: 300,
    notes: [523.25, 659.25, 783.99, 783.99, 880.0, 783.99, 659.25, 587.33],
    bassNotes: [261.63, 392.0, 261.63, 392.0, 349.23, 261.63, 293.66, 392.0],
    wave: 'triangle',
    peak: 0.026,
  },
  // Energetic sweet-caramel boss encounter
  boss: {
    stepMs: 250,
    notes: [440.0, 523.25, 659.25, 587.33, 523.25, 659.25, 783.99, 659.25],
    bassNotes: [220.0, 220.0, 261.63, 246.94, 220.0, 196.0, 220.0, 246.94],
    wave: 'triangle',
    peak: 0.03,
  },
  // Gentle storytelling lullaby
  theater: {
    stepMs: 540,
    notes: [659.25, null, 587.33, 523.25, 587.33, null, 783.99, 659.25],
    bassNotes: [261.63, null, null, null, 220.0, null, null, null],
    wave: 'sine',
    peak: 0.024,
  },
};

/**
 * Three-track audio engine (Module F §3):
 * 1. BGM Track: scene-aware with real audio URL overrides + soft procedural WebAudio fallback.
 * 2. SFX Track: procedural WebAudio synthesizer fallback + real audio file overrides.
 * 3. Voice Track (VO Slots): single-channel playback + silent slot reservation + subtitle events.
 */
export class SoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private voGain: GainNode | null = null;

  private muted = false;
  private bgmMuted = false;
  private voiceLanguage: VoiceLanguage = 'zh';
  private volumes: AudioTrackVolumes = {
    master: 1.0,
    bgm: 0.55,
    sfx: 0.85,
    vo: 0.9,
  };

  private lastHitTime = 0;
  private baseBgmScene: BgmScene = 'silent';
  private baseBgmTrackKey: string | null = null;
  private overrideBgmScene: Exclude<BgmScene, 'silent'> | null = null;
  private overrideBgmTrackKey: string | null = null;
  private currentBgmScene: BgmScene = 'silent';
  private currentBgmTrackKey: string | null = null;
  private bgmUrlOverrides = new Map<BgmScene, string>();
  private bgmNamedOverrides = new Map<string, string>();
  private sfxUrlOverrides = new Map<SfxKey, string>();
  private sfxBufferCache = new Map<string, AudioBuffer>();
  private sfxBufferLoading = new Map<string, Promise<AudioBuffer | null>>();

  private activeBgmAudio: HTMLAudioElement | null = null;
  private activeBgmUrl: string | null = null;
  private activeVoAudio: HTMLAudioElement | null = null;
  private activeEnemyVoice: HTMLAudioElement | null = null;
  private lastBattlefieldSfx = new Map<string, number>();
  private lastEnemyBark = -Infinity;
  private bgmSchedulerTimer: number | null = null;
  private bgmStepIndex = 0;
  private gestureHookAttached = false;

  private voiceListeners = new Set<(ev: VoiceTriggerEvent) => void>();

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncGainValues();
    if (muted) {
      this.stopBgmPlayback();
      this.stopActiveVoice();
    } else if (this.currentBgmScene !== 'silent') {
      this.startBgmForScene(this.currentBgmScene);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setBgmMuted(bgmMuted: boolean): void {
    this.bgmMuted = bgmMuted;
    this.syncGainValues();
    if (bgmMuted) {
      this.stopBgmPlayback();
    } else if (!this.muted && this.currentBgmScene !== 'silent') {
      this.startBgmForScene(this.currentBgmScene);
    }
  }

  public isBgmMuted(): boolean {
    return this.bgmMuted;
  }

  public setVoiceLanguage(lang: VoiceLanguage): void {
    this.voiceLanguage = lang;
  }

  public getVoiceLanguage(): VoiceLanguage {
    return this.voiceLanguage;
  }

  public setVolumes(partial: Partial<AudioTrackVolumes>): void {
    this.volumes = {
      master: clamp01(partial.master ?? this.volumes.master),
      bgm: clamp01(partial.bgm ?? this.volumes.bgm),
      sfx: clamp01(partial.sfx ?? this.volumes.sfx),
      vo: clamp01(partial.vo ?? this.volumes.vo),
    };
    this.syncGainValues();
  }

  public getAudioState(): {
    muted: boolean;
    bgmMuted: boolean;
    currentBgmScene: BgmScene;
    currentBgmTrackKey: string | null;
    volumes: AudioTrackVolumes;
  } {
    return {
      muted: this.muted,
      bgmMuted: this.bgmMuted,
      currentBgmScene: this.currentBgmScene,
      currentBgmTrackKey: this.currentBgmTrackKey,
      volumes: { ...this.volumes },
    };
  }

  public registerBgmTrack(scene: Exclude<BgmScene, 'silent'>, url: string): void {
    this.bgmUrlOverrides.set(scene, url);
    if (this.currentBgmScene === scene && this.activeBgmUrl !== this.resolveBgmUrl(scene, this.currentBgmTrackKey)) {
      this.startBgmForScene(scene);
    }
  }

  /** Registers a named BGM track (e.g. enemy-exclusive boss theme) */
  public registerNamedBgmTrack(trackKey: string, url: string): void {
    this.bgmNamedOverrides.set(trackKey, url);
    if (
      this.currentBgmTrackKey === trackKey &&
      this.currentBgmScene !== 'silent' &&
      this.activeBgmUrl !== url
    ) {
      this.startBgmForScene(this.currentBgmScene);
    }
  }

  public resolveBgmUrl(scene: Exclude<BgmScene, 'silent'>, trackKey?: string | null): string | undefined {
    if (trackKey) {
      const namedUrl = this.bgmNamedOverrides.get(trackKey);
      if (namedUrl) return namedUrl;
    }
    return this.bgmUrlOverrides.get(scene);
  }

  public registerSfxOverride(key: SfxKey, url: string): void {
    this.sfxUrlOverrides.set(key, url);
    if (this.ctx && this.ctx.state === 'running') {
      void this.decodeSfxUrl(url);
    }
  }

  public async preloadRegisteredSfx(): Promise<void> {
    const urls = Array.from(new Set(this.sfxUrlOverrides.values()));
    await Promise.all(urls.map((url) => this.decodeSfxUrl(url)));
  }

  public setBgmScene(scene: BgmScene, trackKey?: string | null): void {
    this.baseBgmScene = scene;
    this.baseBgmTrackKey = scene === 'silent' ? null : (trackKey ?? null);
    this.applyEffectiveBgm();
  }

  /**
   * Temporarily overrides the active BGM (e.g. a theater script or line climax cue)
   * without clobbering the underlying screen scene tracked by `setBgmScene`.
   */
  public setBgmOverride(scene: Exclude<BgmScene, 'silent'>, trackKey?: string | null): void {
    this.overrideBgmScene = scene;
    this.overrideBgmTrackKey = trackKey ?? null;
    this.applyEffectiveBgm();
  }

  /** Clears any temporary BGM override and restores the underlying base scene BGM. */
  public clearBgmOverride(): void {
    if (this.overrideBgmScene === null) return;
    this.overrideBgmScene = null;
    this.overrideBgmTrackKey = null;
    this.applyEffectiveBgm();
  }

  private applyEffectiveBgm(): void {
    const scene = this.overrideBgmScene ?? this.baseBgmScene;
    const normalizedTrackKey =
      scene === 'silent'
        ? null
        : (this.overrideBgmScene ? this.overrideBgmTrackKey : this.baseBgmTrackKey);
    if (this.currentBgmScene === scene && this.currentBgmTrackKey === normalizedTrackKey) {
      return;
    }
    const nextUrl = scene === 'silent' ? undefined : this.resolveBgmUrl(scene, normalizedTrackKey);
    // Keep playing seamlessly if adjacent menus share the exact same BGM file
    if (
      scene !== 'silent' &&
      !this.muted &&
      !this.bgmMuted &&
      nextUrl &&
      this.activeBgmAudio &&
      this.activeBgmUrl === nextUrl
    ) {
      this.currentBgmScene = scene;
      this.currentBgmTrackKey = normalizedTrackKey;
      return;
    }

    this.currentBgmScene = scene;
    this.currentBgmTrackKey = normalizedTrackKey;
    this.bgmStepIndex = 0;
    this.stopBgmPlayback();

    if (scene === 'silent' || this.muted || this.bgmMuted) {
      return;
    }

    this.ensureGestureUnlockHook();
    this.startBgmForScene(scene);
  }

  public onVoiceTrigger(listener: (ev: VoiceTriggerEvent) => void): () => void {
    this.voiceListeners.add(listener);
    return () => {
      this.voiceListeners.delete(listener);
    };
  }

  /**
   * Triggers a character voice line slot (Module F §3.3).
   * Supports bilingual zh/ja URL maps with silent fallback when audio is absent.
   */
  public playVoice(
    operatorId: string,
    slot: VoiceLineSlot,
    line?: VoiceLineDef,
  ): VoiceTriggerEvent | null {
    if (!line) return null;

    const resolvedUrl = line.audioUrls?.[this.voiceLanguage] ?? line.audioUrl;

    const event: VoiceTriggerEvent = {
      operatorId,
      slot,
      text: line.text,
      hasAudio: Boolean(resolvedUrl),
      timestamp: Date.now(),
    };

    for (const listener of this.voiceListeners) {
      listener(event);
    }

    this.startVoiceClip(resolvedUrl);
    return event;
  }

  public playTheaterVoice(line: VoiceLineDef): () => void {
    const audio = this.startVoiceClip(line.audioUrls?.[this.voiceLanguage] ?? line.audioUrl);
    return () => { if (audio && audio === this.activeVoAudio) this.stopActiveVoice(); };
  }

  public playEnemyVoice(enemyId: string, line: VoiceLineDef, priority: boolean): void {
    const now = Date.now();
    if (!priority && (this.activeVoAudio || now - this.lastEnemyBark < 4200)) return;
    const url = line.audioUrls?.[this.voiceLanguage] ?? line.audioUrl;
    if (!url) return;
    this.lastEnemyBark = now;
    this.activeEnemyVoice = this.startVoiceClip(url) ?? null;
    if (line.text && !line.text.startsWith('（')) {
      const event: VoiceTriggerEvent = { operatorId: enemyId, slot: 'enemy', text: line.text, hasAudio: true, timestamp: now };
      for (const listener of this.voiceListeners) listener(event);
    }
  }

  public isEnemyVoicePlaying(): boolean {
    return this.activeEnemyVoice !== null && this.activeEnemyVoice === this.activeVoAudio;
  }

  private startVoiceClip(url: string | undefined): HTMLAudioElement | undefined {
    if (this.muted || !url || typeof Audio === 'undefined') return;
    this.stopActiveVoice();
    try {
      const audio = new Audio(url);
      audio.volume = this.volumes.master * this.volumes.vo;
      this.activeVoAudio = audio;
      this.syncGainValues();
      audio.addEventListener(
        'ended',
        () => {
          if (this.activeVoAudio === audio) {
            this.activeVoAudio = null;
            if (this.activeEnemyVoice === audio) this.activeEnemyVoice = null;
            this.syncGainValues();
          }
        },
        { once: true },
      );
      void audio.play().catch(() => {
        if (this.activeVoAudio === audio) this.stopActiveVoice();
      });
      return audio;
    } catch {
      // Ignore audio element decode errors in restricted environments
    }

  }

  public stopActiveVoice(): void {
    if (this.activeVoAudio) {
      try {
        this.activeVoAudio.pause();
        this.activeVoAudio.currentTime = 0;
      } catch {
        // Ignore
      }
      this.activeVoAudio = null;
      this.activeEnemyVoice = null;
      this.syncGainValues();
    }
  }

  private ensureGestureUnlockHook(): void {
    if (this.gestureHookAttached || typeof window === 'undefined') return;
    this.gestureHookAttached = true;

    const handleUnlock = () => {
      const ctx = this.ensureContext();
      if (ctx && ctx.state === 'suspended') {
        void ctx.resume().then(() => {
          void this.preloadRegisteredSfx();
          if (!this.muted && !this.bgmMuted && this.currentBgmScene !== 'silent') {
            if (this.activeBgmAudio && this.activeBgmAudio.paused) {
              void this.activeBgmAudio.play().catch(() => {});
            } else if (!this.activeBgmAudio && this.bgmSchedulerTimer === null) {
              this.startBgmForScene(this.currentBgmScene);
            }
          }
        });
      } else {
        if (ctx && ctx.state === 'running') {
          void this.preloadRegisteredSfx();
        }
        if (
          this.activeBgmAudio &&
          this.activeBgmAudio.paused &&
          !this.muted &&
          !this.bgmMuted &&
          this.currentBgmScene !== 'silent'
        ) {
          void this.activeBgmAudio.play().catch(() => {});
        }
      }
    };

    window.addEventListener('pointerdown', handleUnlock, { passive: true });
    window.addEventListener('keydown', handleUnlock, { passive: true });
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.bgmGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.voGain = this.ctx.createGain();

      this.bgmGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.voGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.syncGainValues();
    }

    return this.ctx;
  }

  private getActiveContext(): AudioContext | null {
    if (this.muted) return null;
    const ctx = this.ensureContext();
    if (!ctx) return null;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    return ctx;
  }

  private syncGainValues(): void {
    const master = this.muted ? 0 : this.volumes.master;
    const duckFactor = this.activeVoAudio ? 0.55 : 1.0;
    if (this.ctx && this.masterGain && this.bgmGain && this.sfxGain && this.voGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.setTargetAtTime(master, now, 0.03);
      this.bgmGain.gain.setTargetAtTime(
        this.bgmMuted ? 0 : this.volumes.bgm * duckFactor,
        now,
        0.06,
      );
      this.sfxGain.gain.setTargetAtTime(this.volumes.sfx, now, 0.02);
      this.voGain.gain.setTargetAtTime(this.volumes.vo, now, 0.02);
    }

    if (this.activeBgmAudio) {
      this.activeBgmAudio.volume =
        this.muted || this.bgmMuted ? 0 : master * this.volumes.bgm * duckFactor;
    }
    if (this.activeVoAudio) {
      this.activeVoAudio.volume = this.muted ? 0 : master * this.volumes.vo;
    }
  }

  private startBgmForScene(scene: BgmScene): void {
    if (scene === 'silent' || this.muted || this.bgmMuted || typeof window === 'undefined') {
      return;
    }
    this.stopBgmPlayback();

    const customUrl = this.resolveBgmUrl(scene, this.currentBgmTrackKey);
    if (customUrl && typeof Audio !== 'undefined') {
      try {
        const audio = new Audio(customUrl);
        audio.loop = true;
        audio.volume = this.volumes.master * this.volumes.bgm * (this.activeVoAudio ? 0.55 : 1.0);
        this.activeBgmAudio = audio;
        this.activeBgmUrl = customUrl;
        void audio.play().catch(() => {
          // Will start after user gesture
        });
        return;
      } catch {
        // Fallback to procedural BGM below
      }
    }

    const pattern = PROCEDURAL_BGM_PATTERNS[scene];
    if (!pattern) return;

    const tick = () => {
      if (this.muted || this.bgmMuted || this.currentBgmScene !== scene) return;
      const ctx = this.ensureContext();
      if (!ctx || ctx.state !== 'running' || !this.bgmGain) return;

      const idx = this.bgmStepIndex % pattern.notes.length;
      const melodyFreq = pattern.notes[idx];
      const bassFreq = pattern.bassNotes[idx];
      this.bgmStepIndex += 1;

      if (melodyFreq) {
        this.playNodeTone(
          ctx,
          this.bgmGain,
          melodyFreq,
          melodyFreq,
          (pattern.stepMs / 1000) * 0.9,
          pattern.wave,
          pattern.peak,
          0,
        );
      }
      if (bassFreq) {
        this.playNodeTone(
          ctx,
          this.bgmGain,
          bassFreq,
          bassFreq,
          (pattern.stepMs / 1000) * 1.35,
          'sine',
          pattern.peak * 0.65,
          0,
        );
      }
    };

    tick();
    this.bgmSchedulerTimer = window.setInterval(tick, pattern.stepMs);
  }

  private stopBgmPlayback(): void {
    if (this.bgmSchedulerTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.bgmSchedulerTimer);
      this.bgmSchedulerTimer = null;
    }
    if (this.activeBgmAudio) {
      try {
        this.activeBgmAudio.pause();
        this.activeBgmAudio.currentTime = 0;
      } catch {
        // Ignore
      }
      this.activeBgmAudio = null;
      this.activeBgmUrl = null;
    }
  }

  private async decodeSfxUrl(url: string): Promise<AudioBuffer | null> {
    if (this.sfxBufferCache.has(url)) {
      return this.sfxBufferCache.get(url) ?? null;
    }
    const existing = this.sfxBufferLoading.get(url);
    if (existing) return existing;

    const ctx = this.ensureContext();
    if (!ctx || typeof fetch === 'undefined') return null;

    const task = fetch(url)
      .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((buf) => ctx.decodeAudioData(buf))
      .then((decoded) => {
        this.sfxBufferCache.set(url, decoded);
        this.sfxBufferLoading.delete(url);
        return decoded;
      })
      .catch(() => {
        this.sfxBufferLoading.delete(url);
        return null;
      });

    this.sfxBufferLoading.set(url, task);
    return task;
  }

  private playSfxFileIfRegistered(key: SfxKey): boolean {
    if (this.muted) return true;
    const url = this.sfxUrlOverrides.get(key);
    if (!url) return false;
    return this.playSfxUrl(url);
  }

  public playBattlefieldSfx(url: string, group: string): boolean {
    if (this.muted) return true;
    const now = Date.now();
    if (now - (this.lastBattlefieldSfx.get(group) ?? -Infinity) < 120) return true;
    this.lastBattlefieldSfx.set(group, now);
    return this.playSfxUrl(url, true);
  }

  private playSfxUrl(url: string, playOnColdCache = false): boolean {
    const ctx = this.getActiveContext();
    if (ctx && this.sfxGain) {
      const cached = this.sfxBufferCache.get(url);
      if (cached) {
        const src = ctx.createBufferSource();
        src.buffer = cached;
        src.connect(this.sfxGain);
        src.start();
        return true;
      }
      // Decode lazily in background while letting procedural fallback play on the very first trigger
      void this.decodeSfxUrl(url);
      if (!playOnColdCache) return false;
    }

    if (typeof Audio === 'undefined') return false;
    try {
      const audio = new Audio(url);
      audio.volume = this.volumes.master * this.volumes.sfx;
      void audio.play().catch(() => {});
      return true;
    } catch {
      return false;
    }
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.08,
    delaySec = 0,
  ): void {
    const ctx = this.getActiveContext();
    if (!ctx || !this.sfxGain) return;
    this.playNodeTone(ctx, this.sfxGain, freqStart, freqEnd, durationSec, type, gainPeak, delaySec);
  }

  private playNodeTone(
    ctx: AudioContext,
    dest: AudioNode,
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType,
    gainPeak: number,
    delaySec: number,
  ): void {
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + durationSec);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(dest);

    osc.start(now);
    osc.stop(now + durationSec + 0.025);
  }

  public playUiClick(): void {
    if (this.playSfxFileIfRegistered('ui_click')) return;
    this.playTone(720, 960, 0.05, 'sine', 0.04, 0);
  }

  public playDeploy(): void {
    if (this.playSfxFileIfRegistered('deploy')) return;
    this.playTone(440, 660, 0.12, 'triangle', 0.09, 0);
    this.playTone(660, 880, 0.09, 'sine', 0.06, 0.05);
  }

  public playRetreat(): void {
    if (this.playSfxFileIfRegistered('retreat')) return;
    this.playTone(620, 380, 0.14, 'sine', 0.06, 0);
  }

  public playHit(damageType: DamageType): void {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.lastHitTime < 55) return; // Prevent audio clutter during rapid hits
    this.lastHitTime = nowMs;

    const sfxKey: SfxKey =
      damageType === 'heal' ? 'hit_heal' : damageType === 'arts' ? 'hit_arts' : 'hit_physical';
    if (this.playSfxFileIfRegistered(sfxKey)) return;

    if (damageType === 'heal') {
      this.playTone(680, 920, 0.11, 'sine', 0.045);
    } else if (damageType === 'arts') {
      this.playTone(540, 320, 0.1, 'triangle', 0.055);
    } else if (damageType === 'true') {
      this.playTone(760, 420, 0.09, 'sine', 0.065);
    } else {
      this.playTone(260, 130, 0.075, 'triangle', 0.06);
    }
  }

  public playSkill(): void {
    if (this.playSfxFileIfRegistered('skill')) return;
    this.playTone(587.33, 587.33, 0.12, 'sine', 0.08, 0);
    this.playTone(739.99, 739.99, 0.12, 'sine', 0.08, 0.06);
    this.playTone(880, 987.77, 0.18, 'triangle', 0.09, 0.12);
  }

  public playCostGain(): void {
    if (this.playSfxFileIfRegistered('cost_gain')) return;
    this.playTone(880, 1046.5, 0.09, 'sine', 0.05, 0);
  }

  public playLeak(): void {
    if (this.playSfxFileIfRegistered('leak')) return;
    this.playTone(220, 140, 0.24, 'sawtooth', 0.07, 0);
  }

  public playVictory(): void {
    if (this.playSfxFileIfRegistered('victory')) return;
    this.playTone(523.25, 523.25, 0.14, 'triangle', 0.09, 0);
    this.playTone(659.25, 659.25, 0.14, 'triangle', 0.09, 0.11);
    this.playTone(783.99, 783.99, 0.16, 'triangle', 0.09, 0.22);
    this.playTone(1046.5, 1046.5, 0.32, 'sine', 0.1, 0.34);
  }

  public playDefeat(): void {
    if (this.playSfxFileIfRegistered('defeat')) return;
    this.playTone(392, 349.23, 0.18, 'triangle', 0.08, 0);
    this.playTone(349.23, 293.66, 0.24, 'triangle', 0.08, 0.18);
    this.playTone(261.63, 220, 0.35, 'sine', 0.08, 0.38);
  }

  public playGachaBoxAppear(highestRarity: 1 | 2 | 3): void {
    const playedFile = this.playSfxFileIfRegistered('gacha_box_appear');
    if (playedFile) {
      if (highestRarity === 3) {
        this.playTone(1174.66, 1479.98, 0.28, 'sine', 0.06, 0.14);
      }
      return;
    }
    if (highestRarity === 3) {
      this.playTone(523.25, 523.25, 0.14, 'triangle', 0.07, 0);
      this.playTone(659.25, 659.25, 0.14, 'triangle', 0.07, 0.08);
      this.playTone(783.99, 783.99, 0.16, 'triangle', 0.08, 0.16);
      this.playTone(1046.5, 1174.66, 0.28, 'sine', 0.09, 0.24);
      return;
    }
    if (highestRarity === 2) {
      this.playTone(587.33, 659.25, 0.12, 'sine', 0.06, 0);
      this.playTone(783.99, 880, 0.18, 'sine', 0.07, 0.09);
      return;
    }
    this.playTone(523.25, 659.25, 0.12, 'sine', 0.05, 0);
  }

  public playGachaBoxOpen(rarity: 1 | 2 | 3): void {
    const sfxKey: SfxKey =
      rarity === 3 ? 'gacha_open_r3' : rarity === 2 ? 'gacha_open_r2' : 'gacha_open_r1';
    if (this.playSfxFileIfRegistered(sfxKey)) return;

    if (rarity === 3) {
      // Ornate clasp ring + sub anticipation swell + shimmer arpeggio fallback
      this.playTone(1960, 2960, 0.08, 'triangle', 0.08, 0);
      this.playTone(65, 130, 0.36, 'sine', 0.1, 0.04);
      this.playTone(587.33, 739.99, 0.14, 'triangle', 0.07, 0.08);
      this.playTone(880, 1174.66, 0.18, 'triangle', 0.08, 0.17);
      this.playTone(1479.98, 1760, 0.24, 'sine', 0.08, 0.26);
      return;
    }
    if (rarity === 2) {
      this.playTone(587.33, 659.25, 0.12, 'sine', 0.06, 0);
      this.playTone(880, 987.77, 0.2, 'sine', 0.075, 0.07);
      this.playTone(1318.51, 1567.98, 0.24, 'sine', 0.05, 0.14);
      return;
    }
    this.playTone(523.25, 659.25, 0.11, 'sine', 0.05, 0);
    this.playTone(659.25, 783.99, 0.12, 'sine', 0.05, 0.07);
  }

  /**
   * Independent high-impact entrance drop fanfare reserved exclusively for ★3 Elite Operators.
   */
  public playGachaEliteReveal(): void {
    if (this.playSfxFileIfRegistered('gacha_reveal_r3')) return;
    this.playTone(110, 38, 0.42, 'sine', 0.16, 0);
    this.playTone(146.83, 146.83, 0.65, 'triangle', 0.09, 0.01);
    this.playTone(293.66, 293.66, 0.72, 'triangle', 0.09, 0.02);
    this.playTone(369.99, 369.99, 0.72, 'triangle', 0.08, 0.03);
    this.playTone(659.25, 659.25, 0.75, 'sine', 0.07, 0.04);
    this.playTone(880, 1174.66, 0.28, 'sine', 0.08, 0.06);
    this.playTone(1479.98, 2349.32, 0.48, 'sine', 0.07, 0.13);
  }
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

export const soundManager = new SoundManager();
