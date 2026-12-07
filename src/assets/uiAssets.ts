import type { OperatorRarity, OperatorRole } from '../data/types';
import type { HomeWallpaperId } from '../data/wallpapers';
import type { AssetScope } from './AssetLifecycleManager';

import iconBattleEmblem from './ui/icons/icon_battle_emblem.webp';
import iconBgm from './ui/icons/icon_bgm.webp';
import iconDpCrystal from './ui/icons/icon_dp_crystal.webp';
import iconGameLogo from './ui/icons/icon_game_logo.webp';
import iconGuideBook from './ui/icons/icon_guide_book.webp';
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
import roleGuard from './ui/icons/role_guard.webp';
import roleMedic from './ui/icons/role_medic.webp';
import roleSniper from './ui/icons/role_sniper.webp';
import roleSpecialist from './ui/icons/role_specialist.webp';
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

import trickcalAwningBow from './ui/trickcal/awning_bow.webp';
import trickcalAwningStar from './ui/trickcal/awning_star.webp';
import trickcalCreamBerryCorner from './ui/trickcal/cream_berry_corner.webp';
import trickcalDpPuddingCup from './ui/trickcal/dp_pudding_cup.webp';
import trickcalHudCrownBow from './ui/trickcal/hud_crown_bow.webp';
import trickcalStickerSparkle from './ui/trickcal/sticker_sparkle.webp';
import trickcalWashiMint from './ui/trickcal/washi_mint.webp';
import trickcalWashiPink from './ui/trickcal/washi_pink.webp';
import trickcalHomeCtaCookie from './ui/trickcal/home_cta_cookie.webp';
import trickcalHomeTicketStrawberry from './ui/trickcal/home_ticket_strawberry.webp';
import trickcalHomeCtaCookieV2 from './ui/trickcal/home_cta_cookie_v2.webp';
import trickcalHomeTicketStrawberryV2 from './ui/trickcal/home_ticket_strawberry_v2.webp';
import trickcalDialogueBubble from './ui/trickcal/dialogue_bubble.webp';
import trickcalGiftBoxSticker from './ui/trickcal/gift_box_sticker.webp';
import trickcalLevelCrownSticker from './ui/trickcal/level_crown_sticker.webp';
import trickcalDpLacePlate from './ui/trickcal/dp_lace_plate.webp';
import trickcalStickyPinHeart from './ui/trickcal/sticky_pin_heart.webp';
import trickcalScallopDividerGarland from './ui/trickcal/scallop_divider_garland.webp';
import trickcalCloudBiscuitBadge from './ui/trickcal/cloud_biscuit_badge.webp';

import matDropSugarCrystal from './ui/materials/drop-sugar-crystal.webp';
import matDropSugarPrism from './ui/materials/drop-sugar-prism.webp';
import matDropCaramelPlate from './ui/materials/drop-caramel-plate.webp';
import matDropCaramelBulwark from './ui/materials/drop-caramel-bulwark.webp';
import matDropTinplateSeal from './ui/materials/drop-tinplate-seal.webp';
import matDropTinplateValve from './ui/materials/drop-tinplate-valve.webp';
import matDropSpiceCore from './ui/materials/drop-spice-core.webp';
import matDropSpiceEmber from './ui/materials/drop-spice-ember.webp';
import matDropFrostShard from './ui/materials/drop-frost-shard.webp';
import matDropFrostMarrow from './ui/materials/drop-frost-marrow.webp';
import matDropBossCore from './ui/materials/drop-boss-core.webp';
import matEliteBadge1 from './ui/materials/elite-badge-1.webp';
import matEliteBadge2 from './ui/materials/elite-badge-2.webp';
import matExpSweet from './ui/materials/exp-sweet.webp';
import matExpSweetDeluxe from './ui/materials/exp-sweet-deluxe.webp';
import matModuleBlock from './ui/materials/module-block.webp';
import matModuleBlockRefined from './ui/materials/module-block-refined.webp';
import matProgressionToken from './ui/materials/progression-token.webp';
import matSkillBookAdvanced from './ui/materials/skill-book-advanced.webp';
import matSkillBookBasic from './ui/materials/skill-book-basic.webp';
import matSkillBookMastery from './ui/materials/skill-book-mastery.webp';
import matTrustGift from './ui/materials/trust-gift.webp';
import matTrustGiftDeluxe from './ui/materials/trust-gift-deluxe.webp';
import gachaPosterSera from './ui/gacha/gacha_poster_sera.webp';
import gachaPosterCayenne from './ui/gacha/gacha_poster_cayenne.webp';
import gachaPosterMerlot from './ui/gacha/gacha_poster_merlot.webp';
import gachaPosterScorchspire from './ui/gacha/gacha_poster_scorchspire.webp';
import gachaBgStarter from './ui/gacha/gacha_bg_starter.webp';
import gachaBgStandard from './ui/gacha/gacha_bg_standard.webp';
import gachaBoxR1 from './ui/gacha/box_r1.webp';
import gachaBoxR2 from './ui/gacha/box_r2.webp';
import gachaBoxR3 from './ui/gacha/box_r3.webp';

export const UI_ICONS = {
  battleEmblem: iconBattleEmblem,
  gameLogo: iconGameLogo,
  guideBook: iconGuideBook,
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
  guard: roleGuard,
  caster: roleCaster,
  supporter: roleSupporter,
  specialist: roleSpecialist,
} as const;

export function getRoleBadgeIcon(role: OperatorRole): string {
  return UI_ROLE_ICONS[role];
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

export const UI_TRICKCAL_KIT = {
  awningBow: trickcalAwningBow,
  awningStar: trickcalAwningStar,
  washiPink: trickcalWashiPink,
  washiMint: trickcalWashiMint,
  creamBerryCorner: trickcalCreamBerryCorner,
  hudCrownBow: trickcalHudCrownBow,
  dpPuddingCup: trickcalDpPuddingCup,
  stickerSparkle: trickcalStickerSparkle,
  homeCtaCookie: trickcalHomeCtaCookie,
  homeTicketStrawberry: trickcalHomeTicketStrawberry,
  homeCtaCookieV2: trickcalHomeCtaCookieV2,
  homeTicketStrawberryV2: trickcalHomeTicketStrawberryV2,
  dialogueBubble: trickcalDialogueBubble,
  giftBoxSticker: trickcalGiftBoxSticker,
  levelCrownSticker: trickcalLevelCrownSticker,
  dpLacePlate: trickcalDpLacePlate,
  stickyPinHeart: trickcalStickyPinHeart,
  scallopDividerGarland: trickcalScallopDividerGarland,
  cloudBiscuitBadge: trickcalCloudBiscuitBadge,
} as const;

export const UI_MATERIAL_ICONS: Record<string, string> = {
  'exp-sweet': matExpSweet,
  'exp-sweet-deluxe': matExpSweetDeluxe,
  'progression-token': matProgressionToken,
  'skill-book-basic': matSkillBookBasic,
  'skill-book-advanced': matSkillBookAdvanced,
  'skill-book-mastery': matSkillBookMastery,
  'elite-badge-1': matEliteBadge1,
  'elite-badge-2': matEliteBadge2,
  'module-block': matModuleBlock,
  'module-block-refined': matModuleBlockRefined,
  'trust-gift': matTrustGift,
  'trust-gift-deluxe': matTrustGiftDeluxe,
  'drop-sugar-crystal': matDropSugarCrystal,
  'drop-sugar-prism': matDropSugarPrism,
  'drop-caramel-plate': matDropCaramelPlate,
  'drop-caramel-bulwark': matDropCaramelBulwark,
  'drop-tinplate-seal': matDropTinplateSeal,
  'drop-tinplate-valve': matDropTinplateValve,
  'drop-spice-core': matDropSpiceCore,
  'drop-spice-ember': matDropSpiceEmber,
  'drop-frost-shard': matDropFrostShard,
  'drop-frost-marrow': matDropFrostMarrow,
  'drop-boss-core': matDropBossCore,
};

export function getMaterialIconUrl(materialId: string): string | undefined {
  return UI_MATERIAL_ICONS[materialId];
}

export const UI_GACHA_ART = {
  posterSera: gachaPosterSera,
  posterCayenne: gachaPosterCayenne,
  posterMerlot: gachaPosterMerlot,
  posterScorchspire: gachaPosterScorchspire,
  bgStarter: gachaBgStarter,
  bgStandard: gachaBgStandard,
  boxR1: gachaBoxR1,
  boxR2: gachaBoxR2,
  boxR3: gachaBoxR3,
} as const;

export function getGachaBannerPoster(bannerId: string, customPoster?: string): string | undefined {
  if (customPoster) return customPoster;
  if (bannerId === 'banner-sera-up') return UI_GACHA_ART.posterSera;
  if (bannerId === 'banner-cayenne-up') return UI_GACHA_ART.posterCayenne;
  if (bannerId === 'banner-merlot-up') return UI_GACHA_ART.posterMerlot;
  return undefined;
}

export function getGachaBannerArt(bannerId: string, customPoster?: string): string {
  const poster = getGachaBannerPoster(bannerId, customPoster);
  if (poster) return poster;
  if (bannerId === 'banner-starter') return UI_GACHA_ART.bgStarter;
  return UI_GACHA_ART.bgStandard;
}

export function getGachaGiftBoxArt(rarity: OperatorRarity): string {
  if (rarity >= 3) return UI_GACHA_ART.boxR3;
  if (rarity === 2) return UI_GACHA_ART.boxR2;
  return UI_GACHA_ART.boxR1;
}

export type WallpaperLoader = () => Promise<string>;

function makeLazyImageLoader(importer: () => Promise<{ default: string }>): WallpaperLoader {
  return async () => {
    const mod = await importer();
    const url = mod.default;
    if (typeof Image !== 'undefined') {
      await new Promise<void>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve();
        img.onerror = () => reject(new Error(`Failed to decode background: ${url}`));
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

const THEATER_BACKDROP_LOADERS: Record<string, WallpaperLoader> = {
  'bakery-kitchen-warm': makeLazyImageLoader(() => import('./ui/backdrops/bg_bakery_kitchen_warm.webp')),
  'bakery-counter-dusk': makeLazyImageLoader(() => import('./ui/backdrops/bg_bakery_counter_dusk.webp')),
  'bakery-counter-night': makeLazyImageLoader(() => import('./ui/backdrops/bg_bakery_counter_night.webp')),
  'bakery-courtyard-morning': makeLazyImageLoader(() => import('./ui/backdrops/bg_bakery_courtyard_morning.webp')),
  'merlot-cellar': makeLazyImageLoader(() => import('./ui/backdrops/bg_merlot_cellar.webp')),
  'merlot-wetland-escape': makeLazyImageLoader(() => import('./ui/backdrops/bg_merlot_wetland_escape.webp')),
  'bakery-street-morning': makeLazyImageLoader(() => import('./ui/backdrops/bg_bakery_street_morning.webp')),
  'border-outpost-night': makeLazyImageLoader(() => import('./ui/backdrops/bg_border_outpost_night.webp')),
  'cream-alley-morning': makeLazyImageLoader(() => import('./ui/backdrops/bg_cream_alley_morning.webp')),
  'freight-yard-dusk': makeLazyImageLoader(() => import('./ui/backdrops/bg_freight_yard_dusk.webp')),
  'frost-border-gate': makeLazyImageLoader(() => import('./ui/backdrops/bg_frost_border_gate.webp')),
  'frost-border-gate-dawn': makeLazyImageLoader(() => import('./ui/backdrops/bg_frost_border_gate_dawn.webp')),
  'salt-canal-lock': makeLazyImageLoader(() => import('./ui/backdrops/bg_salt_canal_lock.webp')),
  'spice-market-border': makeLazyImageLoader(() => import('./ui/backdrops/bg_spice_market_border.webp')),
  'cg_ch1_ringpull_fireworks': makeLazyImageLoader(() => import('./ui/backdrops/cg_ch1_ringpull_fireworks.webp')),
  'cg_ch1_cayenne_tasting': makeLazyImageLoader(() => import('./ui/backdrops/cg_ch1_cayenne_tasting.webp')),
  'cg_ch1_canele_border': makeLazyImageLoader(() => import('./ui/backdrops/cg_ch1_canele_border.webp')),
  'spice-foothill-station': makeLazyImageLoader(() => import('./ui/backdrops/bg_spice_foothill_station.webp')),
  'spice-charcoal-alley': makeLazyImageLoader(() => import('./ui/backdrops/bg_spice_charcoal_alley.webp')),
  'spice-viaduct-rail': makeLazyImageLoader(() => import('./ui/backdrops/bg_spice_viaduct_rail.webp')),
  'spice-herb-greenhouse': makeLazyImageLoader(() => import('./ui/backdrops/bg_spice_herb_greenhouse.webp')),
  'spice-sub-furnace': makeLazyImageLoader(() => import('./ui/backdrops/bg_spice_sub_furnace.webp')),
  'spice-main-furnace': makeLazyImageLoader(() => import('./ui/backdrops/bg_spice_main_furnace.webp')),
  'cg_ch2_anise_midnight': makeLazyImageLoader(() => import('./ui/backdrops/cg_ch2_anise_midnight.webp')),
  'cg_ch2_ginger_cooldown': makeLazyImageLoader(() => import('./ui/backdrops/cg_ch2_ginger_cooldown.webp')),
  'cg_ch2_ancient_resonance': makeLazyImageLoader(() => import('./ui/backdrops/cg_ch2_ancient_resonance.webp')),
  'cg_ch2_salami_autoclave': makeLazyImageLoader(() => import('./ui/backdrops/cg_ch2_salami_autoclave.webp')),
};

export async function acquireTheaterBackdrop(scope: AssetScope, backdropId: string): Promise<string | null> {
  if (!Object.hasOwn(THEATER_BACKDROP_LOADERS, backdropId)) return null;
  return scope.acquire('theater-backdrop:' + backdropId, THEATER_BACKDROP_LOADERS[backdropId], {
    eviction: 'lru',
  });
}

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
