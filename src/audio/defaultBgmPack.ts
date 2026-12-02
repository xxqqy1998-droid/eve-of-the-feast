import bgmBossUrl from '../assets/audio/bgm/bgm_boss.ogg';
import bgmBossCaneleUrl from '../assets/audio/bgm/bgm_boss_canele.mp3';
import bgmBossRingpullUrl from '../assets/audio/bgm/bgm_boss_ringpull.mp3';
import bgmBossSalamiUrl from '../assets/audio/bgm/bgm_boss_salami.mp3';
import bgmCh2SpiceFestUrl from '../assets/audio/bgm/bgm_ch2_spice_fest.mp3';
import bgmHomeUrl from '../assets/audio/bgm/bgm_home.mp3';
import bgmTheaterTensionUrl from '../assets/audio/bgm/bgm_theater_tension.mp3';
import type { SoundManager } from './SoundManager';

export function registerDefaultBgmPack(manager: SoundManager): void {
  // Share the calm Pastry Shop Waltz across Home, Roster, and Stage Select seamlessly
  manager.registerBgmTrack('home', bgmHomeUrl);
  manager.registerBgmTrack('stages', bgmHomeUrl);
  manager.registerBgmTrack('boss', bgmBossUrl);
  manager.registerBgmTrack('theater', bgmHomeUrl);
  manager.registerNamedBgmTrack('bgm_boss_ringpull', bgmBossRingpullUrl);
  manager.registerNamedBgmTrack('bgm_boss_canele', bgmBossCaneleUrl);
  manager.registerNamedBgmTrack('bgm_boss_salami', bgmBossSalamiUrl);
  manager.registerNamedBgmTrack('bgm_ch2_spice_fest', bgmCh2SpiceFestUrl);
  manager.registerNamedBgmTrack('bgm_theater_tension', bgmTheaterTensionUrl);
}
