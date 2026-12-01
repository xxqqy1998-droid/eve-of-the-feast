import { describe, expect, it, vi } from 'vitest';
import { HOME_VOICE_SLOTS, OPERATOR_MAP, OPERATORS } from '../../data/operators';
import { registerDefaultBgmPack } from '../defaultBgmPack';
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
      sm.playGachaBoxAppear(3);
      sm.playGachaBoxOpen(1);
      sm.playGachaBoxOpen(2);
      sm.playGachaBoxOpen(3);
      sm.playGachaEliteReveal();
    }).not.toThrow();
    await expect(sm.preloadRegisteredSfx()).resolves.toBeUndefined();
    expect(spy).not.toHaveBeenCalled();
  });

  it('switches bilingual voiceLanguage (zh / ja) while preserving Chinese battle subtitles', () => {
    const sm = new SoundManager();
    expect(sm.getVoiceLanguage()).toBe('zh');

    const line = {
      text: '焦糖冲锋号——全员开胃上阵！',
      textJa: 'キャラメル・ファンファーレ！みんな、突撃ですよー！',
      audioUrls: {
        zh: '/vo/croissant/zh/skill1.wav',
        ja: '/vo/croissant/ja/skill1.wav',
      },
    };

    const zhRes = sm.playVoice('op-croissant', 'skill1', line);
    expect(zhRes).not.toBeNull();
    expect(zhRes?.hasAudio).toBe(true);
    expect(zhRes?.text).toBe(line.text);

    sm.setVoiceLanguage('ja');
    expect(sm.getVoiceLanguage()).toBe('ja');

    const jaRes = sm.playVoice('op-croissant', 'skill1', line);
    expect(jaRes).not.toBeNull();
    expect(jaRes?.hasAudio).toBe(true);
    // Battle subtitles stay readable in Chinese even when Japanese dub is active
    expect(jaRes?.text).toBe(line.text);

    // If a language clip is omitted for the active language, slot degrades gracefully without throwing
    const zhOnlyRes = sm.playVoice('op-croissant', 'select', {
      text: '仅中文台词',
      audioUrls: { zh: '/vo/croissant/zh/select.wav' },
    });
    expect(zhOnlyRes?.hasAudio).toBe(false);
  });

  it('registers default BGM pack and transitions seamlessly between home and stages in Node', () => {
    const sm = new SoundManager();
    registerDefaultBgmPack(sm);

    sm.setBgmScene('home');
    expect(sm.getAudioState().currentBgmScene).toBe('home');

    sm.setBgmScene('stages');
    expect(sm.getAudioState().currentBgmScene).toBe('stages');

    sm.setBgmScene('battle');
    expect(sm.getAudioState().currentBgmScene).toBe('battle');

    sm.setBgmScene('silent');
    expect(sm.getAudioState().currentBgmScene).toBe('silent');
  });

  it('plays bilingual voices for the starter, core and elite operators', () => {
    expect(OPERATORS.length).toBeGreaterThanOrEqual(8);
    const voicedOperatorIds = new Set([
      'op-croissant',
      'op-strawberry',
      'op-macaron',
      'op-pudding',
      'op-blueberry',
      'op-mint',
      'op-sera',
      'op-cayenne',
      'op-merlot',
      'op-anise',
      'op-ginger',
      'op-cassia',
      'op-cumin',
      'op-misha',
    ]);
    const allSlots = [
      'homeTap',
      'homeTap2',
      'homeTap3',
      'deploy',
      'select',
      'skill1',
      'skill2',
      'victory',
    ] as const;

    const sm = new SoundManager();
    for (const op of OPERATORS) {
      const hasRecordedAudio = voicedOperatorIds.has(op.id) || op.id.startsWith('op-basic-');
      const zhTexts = HOME_VOICE_SLOTS.map((slot) => {
        const entry = op.voiceLines?.[slot];
        expect(entry).toBeDefined();
        expect(entry?.textJa).toBeTruthy();
        if (hasRecordedAudio) {
          expect(entry?.audioUrls?.zh).toBeTruthy();
          expect(entry?.audioUrls?.ja).toBeTruthy();
        }

        const ev = sm.playVoice(op.id, slot, entry);
        expect(ev?.hasAudio).toBe(hasRecordedAudio);
        expect(ev?.slot).toBe(slot);
        return ev?.text;
      });
      // All 3 home tap slots must carry distinct texts so the speech bubble and voice stay 1:1 synchronized
      expect(new Set(zhTexts).size).toBe(3);

      sm.setVoiceLanguage('ja');
      const slots = allSlots.filter((slot) => slot !== 'skill2' || op.skills.length >= 2);
      for (const slot of slots) {
        const entry = op.voiceLines?.[slot];
        expect(entry?.text).toBeTruthy();
        expect(entry?.textJa).toBeTruthy();
        if (hasRecordedAudio) {
          expect(entry?.audioUrls?.zh).toBeTruthy();
          expect(entry?.audioUrls?.ja).toBeTruthy();
        }
        const ev = sm.playVoice(op.id, slot, entry);
        expect(ev?.hasAudio).toBe(hasRecordedAudio);
      }
      if (op.skills.length === 3) {
        const third = op.voiceLines?.skill3;
        expect(third?.text).toBeTruthy();
        expect(third?.textJa).toBeTruthy();
        if (hasRecordedAudio) {
          expect(third?.audioUrls?.zh).toBeTruthy();
          expect(third?.audioUrls?.ja).toBeTruthy();
        }
        expect(sm.playVoice(op.id, 'skill3', third)).toMatchObject({
          slot: 'skill3',
          hasAudio: hasRecordedAudio,
        });
      }
      sm.setVoiceLanguage('zh');
    }

    const croissant = OPERATOR_MAP['op-croissant'];
    expect(croissant.voiceLines?.homeTap?.text).toBeTruthy();
  });
});
