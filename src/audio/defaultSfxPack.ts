import costGainUrl from '../assets/audio/sfx/cost_gain.ogg';
import defeatUrl from '../assets/audio/sfx/defeat.wav';
import deployUrl from '../assets/audio/sfx/deploy.wav';
import hitArtsUrl from '../assets/audio/sfx/hit_arts.ogg';
import hitHealUrl from '../assets/audio/sfx/hit_heal.wav';
import hitPhysicalUrl from '../assets/audio/sfx/hit_physical.ogg';
import leakUrl from '../assets/audio/sfx/leak.wav';
import retreatUrl from '../assets/audio/sfx/retreat.wav';
import skillUrl from '../assets/audio/sfx/skill.wav';
import uiClickUrl from '../assets/audio/sfx/ui_click.wav';
import victoryUrl from '../assets/audio/sfx/victory.ogg';
import type { SfxKey, SoundManager } from './SoundManager';

export const DEFAULT_KENNEY_SFX_PACK: Record<SfxKey, string> = {
  ui_click: uiClickUrl,
  deploy: deployUrl,
  retreat: retreatUrl,
  hit_physical: hitPhysicalUrl,
  hit_arts: hitArtsUrl,
  hit_heal: hitHealUrl,
  skill: skillUrl,
  cost_gain: costGainUrl,
  leak: leakUrl,
  victory: victoryUrl,
  defeat: defeatUrl,
};

export function registerDefaultSfxPack(manager: SoundManager): void {
  for (const [key, url] of Object.entries(DEFAULT_KENNEY_SFX_PACK) as [SfxKey, string][]) {
    manager.registerSfxOverride(key, url);
  }
}
