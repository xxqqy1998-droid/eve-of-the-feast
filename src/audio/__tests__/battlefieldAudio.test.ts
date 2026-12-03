import { describe, expect, it, vi } from 'vitest';
import recordedVoices from '../../assets/audio/battlefield/voiceLines.json';
import { getEnemyVoice, getTheaterLineVoice, playBattlefieldAudio } from '../battlefieldAudio';
import { registerDefaultBgmPack } from '../defaultBgmPack';
import { SoundManager } from '../SoundManager';

describe('battlefield audio delivery', () => {
  it('resolves the archived theater recordings only when the ID and recorded text both match', () => {
    for (const [id, clips] of Object.entries(recordedVoices.story)) {
      const line = { id, text: clips.zh[1] };
      const voice = getTheaterLineVoice(line);
      expect(voice?.audioUrls?.zh).toMatch(/\.ogg/);
      expect(voice?.audioUrls?.ja).toMatch(/\.ogg/);
      expect(getTheaterLineVoice({ ...line, text: '改稿后的台词' })).toBeUndefined();
    }
  });

  it('resolves the correct boss voice and device sound for battle events', () => {
    const manager = new SoundManager();
    const playVoice = vi.spyOn(manager, 'playEnemyVoice').mockImplementation(() => {});
    const playSfx = vi.spyOn(manager, 'playBattlefieldSfx').mockReturnValue(true);
    playBattlefieldAudio(manager, [
      { type: 'enemy_cue', cue: 'spawn', enemyInstanceId: 'boss1', enemyDefId: 'enemy-boss-canele', x: 0, y: 3 },
      { type: 'device_trigger', action: 'fire', deviceType: 'gramophone', deviceId: 'g1', x: 1, y: 2, label: '音波' },
      { type: 'device_trigger', action: 'periodic', deviceType: 'supply_station', deviceId: 's1', x: 2, y: 2, label: '补给' },
    ], []);
    expect(playVoice).toHaveBeenCalledWith('enemy-boss-canele', getEnemyVoice('enemy-boss-canele', 'intro'), true);
    expect(playSfx.mock.calls.map(([, group]) => group)).toEqual(['canele_shield_on', 'gramophone_wave', 'supply_station_heal']);
  });

  it('plays an effective frost burst and rate-limits same-tick targets independently of other sounds', () => {
    const urls: string[] = [];
    class FakeAudio {
      constructor(url: string) {
        urls.push(url);
      }

      play = async () => {};
    }
    vi.stubGlobal('Audio', FakeAudio);
    const now = vi.spyOn(Date, 'now').mockReturnValue(1000);
    try {
      const manager = new SoundManager();
      const frost = {
        type: 'elemental_burst', element: 'frost', targetId: 'target-a',
        x: 0, y: 3, label: 'Freeze', color: '#bae6fd', duration: 3,
      } as const;
      playBattlefieldAudio(manager, [{ ...frost, resisted: true }], []);
      expect(urls).toHaveLength(0);

      playBattlefieldAudio(manager, [
        frost,
        { ...frost, targetId: 'target-b', x: 1 },
        { type: 'device_trigger', action: 'fire', deviceType: 'gramophone', deviceId: 'g1', x: 1, y: 2, label: 'Wave' },
      ], []);
      expect(urls).toEqual([
        expect.stringContaining('frost_burst.ogg'),
        expect.stringContaining('gramophone_wave.ogg'),
      ]);
      now.mockReturnValue(1120);
      playBattlefieldAudio(manager, [frost], []);
      expect(urls).toHaveLength(3);
      expect(urls[2]).toContain('frost_burst.ogg');
    } finally {
      now.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('loops the boss theme, ducks it under Japanese dialogue, and restores it on scene-line cleanup', () => {
    const clips: FakeAudio[] = [];
    class FakeAudio {
      loop = false;
      volume = 1;
      currentTime = 0;
      paused = true;
      readonly url: string;

      constructor(url: string) {
        this.url = url;
        clips.push(this);
      }

      addEventListener = vi.fn();
      play = async () => { this.paused = false; };
      pause = () => { this.paused = true; };
    }
    vi.stubGlobal('window', { addEventListener: vi.fn() });
    vi.stubGlobal('Audio', FakeAudio);
    try {
      const manager = new SoundManager();
      registerDefaultBgmPack(manager);
      manager.setBgmScene('boss');
      const music = clips[0];
      const normalVolume = music.volume;
      expect(music).toMatchObject({ loop: true, paused: false, url: expect.stringContaining('bgm_boss.ogg') });

      manager.setVoiceLanguage('ja');
      const stop = manager.playTheaterVoice(getEnemyVoice('enemy-boss-canele', 'intro')!);
      expect(clips[1].url).toContain('/ja/battle/intro.ogg');
      expect(clips[1].paused).toBe(false);
      expect(music.volume).toBeCloseTo(normalVolume * 0.55);
      stop();
      expect(clips[1].paused).toBe(true);
      expect(music.volume).toBeCloseTo(normalVolume);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
