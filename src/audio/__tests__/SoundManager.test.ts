import { describe, expect, it, vi } from 'vitest';
import { registerDefaultSfxPack } from '../defaultSfxPack';
import { SoundManager } from '../SoundManager';

describe('SoundManager (3-track audio & VO slots)', () => {
  it('switches BGM scenes and persists BGM mute state independently from master mute', () => {
    const sm = new SoundManager();
    expect(sm.getAudioState().currentBgmScene).toBe('silent');

    sm.setBgmScene('home');
    expect(sm.getAudioState().currentBgmScene).toBe('home');

    sm.setBgmMuted(true);
    expect(sm.isBgmMuted()).toBe(true);
    expect(sm.isMuted()).toBe(false);

    sm.setMuted(true);
    expect(sm.isMuted()).toBe(true);
  });

  it('triggers reserved VO slots silently and notifies UI subtitle listeners', () => {
    const sm = new SoundManager();
    const events: { operatorId: string; slot: string; text: string; hasAudio: boolean }[] = [];
    const unsubscribe = sm.onVoiceTrigger((ev) => {
      events.push({
        operatorId: ev.operatorId,
        slot: ev.slot,
        text: ev.text,
        hasAudio: ev.hasAudio,
      });
    });

    const res = sm.playVoice('op-croissant', 'deploy', {
      text: '黄油骑士团，出发！路口就交给我吧~',
    });

    expect(res).not.toBeNull();
    expect(res?.hasAudio).toBe(false);
    expect(events).toEqual([
      {
        operatorId: 'op-croissant',
        slot: 'deploy',
        text: '黄油骑士团，出发！路口就交给我吧~',
        hasAudio: false,
      },
    ]);

    // Omitted VO slot returns null cleanly without throwing
    expect(sm.playVoice('op-croissant', 'skill1', undefined)).toBeNull();

    unsubscribe();
    sm.playVoice('op-croissant', 'victory', { text: '演习大成功！' });
    expect(events).toHaveLength(1);
  });

  it('clamps track volumes to [0, 1] and invokes SFX/BGM methods safely in Node', async () => {
    const sm = new SoundManager();
    sm.setVolumes({ master: 1.5, bgm: -0.2, sfx: 0.7, vo: 0.9 });
    expect(sm.getAudioState().volumes).toEqual({
      master: 1,
      bgm: 0,
      sfx: 0.7,
      vo: 0.9,
    });

    const spy = vi.fn();
    sm.onVoiceTrigger(spy);
    expect(() => {
      registerDefaultSfxPack(sm);
      sm.setBgmScene('battle');
      sm.playDeploy();
      sm.playHit('physical');
      sm.playSkill();
      sm.playRetreat();
      sm.playVictory();
    }).not.toThrow();
    await expect(sm.preloadRegisteredSfx()).resolves.toBeUndefined();
    expect(spy).not.toHaveBeenCalled();
  });
});
