import bgmHomeUrl from '../assets/audio/bgm/bgm_home.mp3';
import type { SoundManager } from './SoundManager';

export function registerDefaultBgmPack(manager: SoundManager): void {
  // Share the calm Pastry Shop Waltz across Home, Roster, and Stage Select seamlessly
  manager.registerBgmTrack('home', bgmHomeUrl);
  manager.registerBgmTrack('stages', bgmHomeUrl);
}
