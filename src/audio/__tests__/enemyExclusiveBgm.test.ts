import { describe, expect, it } from 'vitest';
import { CHAPTER1_ENEMY_MAP } from '../../data/chapter1Enemies';
import { CHAPTER1_SCRIPTS } from '../../data/chapter1Scripts';
import { CHAPTER1_STAGE_MAP } from '../../data/chapter1Stages';
import { ENEMY_MAP } from '../../data/enemies';
import { SoundManager } from '../SoundManager';
import { registerDefaultBgmPack } from '../defaultBgmPack';
import { resolveEffectiveLineBgmTrack, resolveStageBgm } from '../stageBgm';

describe('Enemy exclusive BGM switching', () => {
  const combinedEnemies = { ...ENEMY_MAP, ...CHAPTER1_ENEMY_MAP };

  it('resolves exclusive BGM track for 1-5 (Ring-Pull) and 1-10 (Canele)', () => {
    const stage15 = resolveStageBgm(CHAPTER1_STAGE_MAP['stage-1-5'], combinedEnemies);
    expect(stage15).toEqual({ scene: 'boss', trackKey: 'bgm_boss_ringpull' });

    const stage110 = resolveStageBgm(CHAPTER1_STAGE_MAP['stage-1-10'], combinedEnemies);
    expect(stage110).toEqual({ scene: 'boss', trackKey: 'bgm_boss_canele' });

    const stage11 = resolveStageBgm(CHAPTER1_STAGE_MAP['stage-1-1'], combinedEnemies);
    expect(stage11).toEqual({ scene: 'battle', trackKey: null });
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

  it('registers all chapter 1 climax BGM tracks in defaultBgmPack', () => {
    const manager = new SoundManager();
    registerDefaultBgmPack(manager);

    expect(manager.resolveBgmUrl('boss', 'bgm_boss_ringpull')).toBeTruthy();
    expect(manager.resolveBgmUrl('boss', 'bgm_boss_canele')).toBeTruthy();
    expect(manager.resolveBgmUrl('theater', 'bgm_theater_tension')).toBeTruthy();
  });

  it('stops boss BGM when transitioning base scene to stages and supports theater BGM overrides', () => {
    const manager = new SoundManager();
    registerDefaultBgmPack(manager);

    // 1-5 Boss battle plays Ring-Pull's exclusive track
    manager.setBgmScene('boss', 'bgm_boss_ringpull');
    expect(manager.getAudioState().currentBgmScene).toBe('boss');
    expect(manager.getAudioState().currentBgmTrackKey).toBe('bgm_boss_ringpull');

    // Clicking "Next Stage" opens 1-6 pre-battle AVG (base moves to 'stages')
    manager.setBgmScene('stages');
    expect(manager.getAudioState().currentBgmScene).toBe('stages');
    expect(manager.getAudioState().currentBgmTrackKey).toBeNull();

    // Climax line triggers theater BGM override, then clearing restores ambient 'stages'
    manager.setBgmOverride('theater', 'bgm_theater_tension');
    expect(manager.getAudioState().currentBgmScene).toBe('theater');
    expect(manager.getAudioState().currentBgmTrackKey).toBe('bgm_theater_tension');

    manager.clearBgmOverride();
    expect(manager.getAudioState().currentBgmScene).toBe('stages');
    expect(manager.getAudioState().currentBgmTrackKey).toBeNull();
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
