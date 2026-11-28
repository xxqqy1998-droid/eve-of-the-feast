import type { OperatorRole } from '../data/types';
import type { HomeWallpaperId } from '../data/wallpapers';
import type { AssetScope } from './AssetLifecycleManager';

import iconBattleEmblem from './ui/icons/icon_battle_emblem.webp';
import iconBgm from './ui/icons/icon_bgm.webp';
import iconDpCrystal from './ui/icons/icon_dp_crystal.webp';
import iconOperatorsBook from './ui/icons/icon_operators_book.webp';
import iconRigLab from './ui/icons/icon_rig_lab.webp';
import iconSfx from './ui/icons/icon_sfx.webp';
import iconSpeed2x from './ui/icons/icon_speed_2x.webp';
import iconStars from './ui/icons/icon_stars.webp';
import iconVictoryCrest from './ui/icons/icon_victory_crest.webp';
import iconVoiceLang from './ui/icons/icon_voice_lang.webp';
import iconWallpaperSwitch from './ui/icons/icon_wallpaper_switch.webp';

import hudDebugCrest from './ui/icons/hud_debug_crest.webp';
import hudDeployCrest from './ui/icons/hud_deploy_crest.webp';
import hudLifeCrest from './ui/icons/hud_life_crest.webp';
import hudWaveCrest from './ui/icons/hud_wave_crest.webp';

import roleAll from './ui/icons/role_all.webp';
import roleCaster from './ui/icons/role_caster.webp';
import roleDefender from './ui/icons/role_defender.webp';
import roleMedic from './ui/icons/role_medic.webp';
import roleSniper from './ui/icons/role_sniper.webp';
import roleSupporter from './ui/icons/role_supporter.webp';
import roleVanguard from './ui/icons/role_vanguard.webp';

import arrowWallpaperLeft from './ui/decors/arrow_wallpaper_left.webp';
import arrowWallpaperRight from './ui/decors/arrow_wallpaper_right.webp';
import decorCornerRibbon from './ui/decors/decor_corner_ribbon.webp';
import decorCreamDivider from './ui/decors/decor_cream_divider.webp';
import decorRigLabCorner from './ui/decors/decor_riglab_corner.webp';
import decorRosterRibbon from './ui/decors/decor_roster_ribbon.webp';
import decorSparkles from './ui/decors/decor_sparkles.webp';
import decorWaxSeal from './ui/decors/decor_wax_seal.webp';

export const UI_ICONS = {
  battleEmblem: iconBattleEmblem,
  operatorsBook: iconOperatorsBook,
  rigLab: iconRigLab,
  wallpaperSwitch: iconWallpaperSwitch,
  stars: iconStars,
  bgm: iconBgm,
  voiceLang: iconVoiceLang,
  sfx: iconSfx,
  victoryCrest: iconVictoryCrest,
  speed2x: iconSpeed2x,
  dpCrystal: iconDpCrystal,
  hudLifeCrest,
  hudWaveCrest,
  hudDeployCrest,
  hudDebugCrest,
} as const;

export const UI_ROLE_ICONS = {
  all: roleAll,
  vanguard: roleVanguard,
  medic: roleMedic,
  sniper: roleSniper,
  defender: roleDefender,
  caster: roleCaster,
  supporter: roleSupporter,
} as const;

export function getRoleBadgeIcon(role: OperatorRole): string {
  switch (role) {
    case 'vanguard':
      return UI_ROLE_ICONS.vanguard;
    case 'medic':
      return UI_ROLE_ICONS.medic;
    case 'sniper':
      return UI_ROLE_ICONS.sniper;
    case 'defender':
      return UI_ROLE_ICONS.defender;
    case 'caster':
      return UI_ROLE_ICONS.caster;
    case 'supporter':
      return UI_ROLE_ICONS.supporter;
    case 'guard':
      return UI_ROLE_ICONS.vanguard;
    case 'specialist':
      return UI_ROLE_ICONS.supporter;
  }
}

export const UI_DECORS = {
  waxSeal: decorWaxSeal,
  cornerRibbon: decorCornerRibbon,
  sparkles: decorSparkles,
  creamDivider: decorCreamDivider,
  arrowWallpaperLeft,
  arrowWallpaperRight,
  rosterRibbon: decorRosterRibbon,
  rigLabCorner: decorRigLabCorner,
} as const;

export type WallpaperLoader = () => Promise<string>;

function makeLazyImageLoader(importer: () => Promise<{ default: string }>): WallpaperLoader {
  return async () => {
    const mod = await importer();
    const url = mod.default;
    if (typeof Image !== 'undefined') {
      await new Promise<void>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve();
        img.onerror = () => reject(new Error(`Failed to decode wallpaper: ${url}`));
        img.src = url;
      });
    }
    return url;
  };
}

const WALLPAPER_LOADERS: Record<HomeWallpaperId, WallpaperLoader> = {
  'patisserie-day': makeLazyImageLoader(() => import('./ui/wallpapers/bg_patisserie_day.webp')),
  'patisserie-evening': makeLazyImageLoader(
    () => import('./ui/wallpapers/bg_patisserie_evening.webp'),
  ),
  'garden-terrace': makeLazyImageLoader(() => import('./ui/wallpapers/bg_garden_terrace.webp')),
  'command-lounge': makeLazyImageLoader(() => import('./ui/wallpapers/bg_command_lounge.webp')),
};

export function hasWallpaperLoader(wallpaperId?: string): wallpaperId is HomeWallpaperId {
  return Boolean(wallpaperId && wallpaperId in WALLPAPER_LOADERS);
}

/**
 * Acquires and pre-decodes a widescreen lobby wallpaper through the scoped
 * LRU cache so only inspected/active wallpapers occupy memory.
 */
export async function acquireHomeWallpaper(
  scope: AssetScope,
  wallpaperId: HomeWallpaperId,
  customLoaders?: Partial<Record<HomeWallpaperId, WallpaperLoader>>,
): Promise<string> {
  const loader = customLoaders?.[wallpaperId] ?? WALLPAPER_LOADERS[wallpaperId];
  if (!loader) {
    throw new Error(`No wallpaper loader registered for "${wallpaperId}"`);
  }
  return scope.acquire(`wallpaper:${wallpaperId}`, loader, {
    eviction: 'lru',
  });
}
