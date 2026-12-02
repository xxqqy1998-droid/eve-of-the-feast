import { describe, expect, it, vi } from 'vitest';
import { CHAPTER1_SCRIPTS } from '../../data/chapter1Scripts';
import { CHAPTER1_STAGE_MAP } from '../../data/chapter1Stages';
import { CHAPTER2_SCRIPTS } from '../../data/chapter2Scripts';
import { CHAPTER2_STAGE_MAP } from '../../data/chapter2Stages';
import { ENEMY_MAP } from '../../data/enemies';
import { SoundManager } from '../SoundManager';
import { registerDefaultBgmPack } from '../defaultBgmPack';
import { resolveEffectiveLineBgmTrack, resolveStageBgm } from '../stageBgm';

describe('Enemy exclusive BGM switching', () => {
  it('resolves exclusive BGM track for 1-5 (Ring-Pull) and 1-10 (Canele)', () => {
    const stage15 = resolveStageBgm(CHAPTER1_STAGE_MAP['stage-1-5'], ENEMY_MAP);
    expect(stage15).toEqual({ scene: 'boss', trackKey: 'bgm_boss_ringpull' });

    const stage110 = resolveStageBgm(CHAPTER1_STAGE_MAP['stage-1-10'], ENEMY_MAP);
    expect(stage110).toEqual({ scene: 'boss', trackKey: 'bgm_boss_canele' });

    const stage11 = resolveStageBgm(CHAPTER1_STAGE_MAP['stage-1-1'], ENEMY_MAP);
    expect(stage11).toEqual({ scene: 'battle', trackKey: null });
  });

  it('gives a stage track priority and keeps the default boss track available', () => {
    const stage = { ...CHAPTER1_STAGE_MAP['stage-1-5'], bgmTrack: 'custom-stage' };
    const { scene, trackKey } = resolveStageBgm(stage, ENEMY_MAP);
    expect({ scene, trackKey }).toEqual({ scene: 'boss', trackKey: 'custom-stage' });
    const manager = new SoundManager();
    registerDefaultBgmPack(manager);
    expect(manager.resolveBgmUrl(scene, trackKey)).toContain('bgm_boss.ogg');
  });

  it('switches to registered exclusive track and falls back gracefully when unregistered', () => {
    const manager = new SoundManager();
    manager.registerBgmTrack('boss', '/audio/default_boss.mp3');
    manager.registerNamedBgmTrack('bgm_boss_ringpull', '/audio/ringpull.mp3');

    // Registered exclusive track takes precedence over generic 'boss'
    expect(manager.resolveBgmUrl('boss', 'bgm_boss_ringpull')).toBe('/audio/ringpull.mp3');

    // Unregistered exclusive track falls back to generic 'boss' track
    expect(manager.resolveBgmUrl('boss', 'bgm_boss_canele')).toBe('/audio/default_boss.mp3');

    // State tracks currentBgmTrackKey and clears on silent/non-battle scenes
    manager.setBgmScene('boss', 'bgm_boss_ringpull');
    expect(manager.getAudioState().currentBgmScene).toBe('boss');
    expect(manager.getAudioState().currentBgmTrackKey).toBe('bgm_boss_ringpull');

    manager.setBgmScene('home');
    expect(manager.getAudioState().currentBgmScene).toBe('home');
    expect(manager.getAudioState().currentBgmTrackKey).toBeNull();
  });

  it('registers all chapter 1 & 2 climax/theater BGM tracks in defaultBgmPack and resolves 2-10 Salami theme', () => {
    const manager = new SoundManager();
    registerDefaultBgmPack(manager);

    expect(manager.resolveBgmUrl('boss', 'bgm_boss_ringpull')).toBeTruthy();
    expect(manager.resolveBgmUrl('boss', 'bgm_boss_canele')).toBeTruthy();
    expect(manager.resolveBgmUrl('boss', 'bgm_boss_salami')).toBeTruthy();
    expect(manager.resolveBgmUrl('theater', 'bgm_ch2_spice_fest')).toBeTruthy();
    expect(manager.resolveBgmUrl('theater', 'bgm_theater_tension')).toBeTruthy();

    expect(resolveStageBgm(CHAPTER2_STAGE_MAP['stage-2-5'], ENEMY_MAP)).toEqual({
      scene: 'boss',
      trackKey: 'bgm_boss_ringpull',
    });
    expect(resolveStageBgm(CHAPTER2_STAGE_MAP['stage-2-10'], ENEMY_MAP)).toEqual({
      scene: 'boss',
      trackKey: 'bgm_boss_salami',
    });

    const script210Before = CHAPTER2_SCRIPTS.find((s) => s.id === 'ch2-2-10-before')!;
    expect(resolveEffectiveLineBgmTrack(script210Before, script210Before.lines, 0)).toBe('bgm_boss_salami');
  });

  it('stops boss BGM when transitioning base scene to stages and supports theater BGM overrides', () => {
    const playing = new Set<FakeAudio>();
    class FakeAudio {
      readonly url: string;

      constructor(url: string) {
        this.url = url;
      }

      play = async () => { playing.add(this); };
      pause = () => { playing.delete(this); };
    }
    const playingUrls = () => Array.from(playing, (audio) => audio.url);
    vi.stubGlobal('window', { addEventListener: vi.fn() });
    vi.stubGlobal('Audio', FakeAudio);
    try {
      const manager = new SoundManager();
      registerDefaultBgmPack(manager);

      manager.setBgmScene('boss', 'bgm_boss_ringpull');
      expect(playingUrls()).toEqual([expect.stringContaining('bgm_boss_ringpull.mp3')]);

      manager.setBgmScene('stages');
      expect(playingUrls()).toEqual([expect.stringContaining('bgm_home.mp3')]);

      manager.setBgmOverride('theater', 'bgm_theater_tension');
      expect(playingUrls()).toEqual([expect.stringContaining('bgm_theater_tension.mp3')]);

      manager.clearBgmOverride();
      expect(playingUrls()).toEqual([expect.stringContaining('bgm_home.mp3')]);

      manager.setBgmScene('boss', 'bgm_boss_canele');
      expect(playingUrls()).toEqual([expect.stringContaining('bgm_boss_canele.mp3')]);
      manager.setBgmMuted(true);
      expect(playing.size).toBe(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('resolves per-line BGM cues only starting at the climax line in Chapter 1 scripts', () => {
    const script15Before = CHAPTER1_SCRIPTS.find((s) => s.id === 'ch1-1-5-before')!;
    expect(resolveEffectiveLineBgmTrack(script15Before, script15Before.lines, 0)).toBeNull();
    expect(resolveEffectiveLineBgmTrack(script15Before, script15Before.lines, 1)).toBeNull();
    expect(resolveEffectiveLineBgmTrack(script15Before, script15Before.lines, 2)).toBe(
      'bgm_boss_ringpull',
    );
    expect(resolveEffectiveLineBgmTrack(script15Before, script15Before.lines, 5)).toBe(
      'bgm_boss_ringpull',
    );
  });
});
