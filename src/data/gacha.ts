import { ENEMIES } from './enemies';
import { OPERATORS } from './operators';
import { createDefaultOperatorGrowth } from './progression';
import type { GameSaveData } from './saveStore';
import type { GachaBannerDef, GachaBannerState, GachaPullRecord, GachaPullResult, OperatorDef } from './types';

const STARTER_IDS = ['op-croissant', 'op-strawberry', 'op-macaron', 'op-pudding', 'op-blueberry', 'op-mint'];
const SPECIAL_NAMES = new Map([['op-sera', 'Sera'], ['op-cayenne', 'Cayenne']]);
const ENEMY_IDS = new Set(ENEMIES.map(({ id }) => id));
const HOSTILE_ID = /(?:^|:)(?:enemy|boss|antagonist)[-_:]/i;
const HOSTILE_MOTIFS = new Set([
  'gingerbread', 'truffle', 'marshmallow', 'knight', 'boss', 'can_biscuit',
  'can_sardine', 'can_hotpot', 'can_surstromming', 'boss_ringpull', 'boss_canele',
]);

export const DEFAULT_BANNERS: GachaBannerDef[] = [
  {
    id: 'banner-starter', name: 'Starter Welcome Pool', subtitle: 'Bakery Apprentices',
    description: 'Recruit from the original bakery team at a welcome discount.',
    poolType: 'starter', unlockTicketCost: 0, singlePullCost: 120, tenPullCost: 1000,
    rateUpOperatorIds: [], featuredRarity5Ids: ['op-croissant', 'op-strawberry'], featuredRarity6Ids: [],
    operatorPoolIds: STARTER_IDS, accentColor: '#F59E0B',
  },
  {
    id: 'banner-standard', name: 'Standard Bakery Pool', subtitle: 'Open Recruitment',
    description: 'Recruit bakery operators with a small chance to meet special recruits.',
    poolType: 'standard', unlockTicketCost: 0, singlePullCost: 180, tenPullCost: 1800,
    rateUpOperatorIds: [], featuredRarity5Ids: [], featuredRarity6Ids: [], accentColor: '#60A5FA',
  },
  {
    id: 'banner-sera-up', name: 'Salt-Sea Contract Rate-Up', subtitle: 'Sera',
    description: 'Sera is the featured recruit on this banner.',
    poolType: 'rate_up', unlockTicketCost: 1, singlePullCost: 180, tenPullCost: 1800,
    rateUpOperatorIds: ['op-sera'], featuredRarity5Ids: ['op-sera', 'op-croissant'], featuredRarity6Ids: [],
    accentColor: '#38BDF8',
  },
  {
    id: 'banner-cayenne-up', name: 'Crimson Spice Kitchen Rate-Up', subtitle: 'Cayenne',
    description: 'Cayenne is the featured recruit on this banner.',
    poolType: 'rate_up', unlockTicketCost: 1, singlePullCost: 180, tenPullCost: 1800,
    rateUpOperatorIds: ['op-cayenne'], featuredRarity5Ids: ['op-cayenne', 'op-blueberry'], featuredRarity6Ids: [],
    accentColor: '#F87171',
  },
];

function isPlayableOperator(operator: OperatorDef): boolean {
  return !HOSTILE_ID.test(operator.id) && !ENEMY_IDS.has(operator.id) && !HOSTILE_MOTIFS.has(operator.visual.motif);
}

export function resolveRecruitableOperator(id: string, catalog: OperatorDef[] = OPERATORS): OperatorDef | undefined {
  const operator = catalog.find((entry) => entry.id === id);
  if (operator) return isPlayableOperator(operator) ? operator : undefined;
  const name = SPECIAL_NAMES.get(id);
  if (!name) return undefined;
  // Reuse the two-skill starter template to initialize growth before the chapter catalog is present.
  return { ...OPERATORS[0], id, name, codename: name, title: '', rarity: 5 };
}

function listPlayableOperators(banner: GachaBannerDef, catalog: OperatorDef[]): OperatorDef[] {
  const ids = banner.operatorPoolIds ?? [...catalog.map(({ id }) => id), ...SPECIAL_NAMES.keys()];
  return [...new Set(ids)].flatMap((id) => {
    const operator = resolveRecruitableOperator(id, catalog);
    return operator ? [operator] : [];
  });
}

export class GachaRegistry {
  private banners = new Map<string, GachaBannerDef>();

  registerBanner(banner: GachaBannerDef): boolean {
    if (this.banners.has(banner.id)) return false;
    this.banners.set(banner.id, banner);
    return true;
  }

  getBanner(bannerId: string): GachaBannerDef | undefined {
    return this.banners.get(bannerId);
  }

  listBanners(): GachaBannerDef[] {
    return [...this.banners.values()];
  }

  listPlayableOperatorsForBanner(bannerId: string | GachaBannerDef, operatorCatalog = OPERATORS): OperatorDef[] {
    const banner = typeof bannerId === 'string' ? this.getBanner(bannerId) : bannerId;
    return banner ? listPlayableOperators(banner, operatorCatalog) : [];
  }
}

export function createDefaultGachaRegistry(): GachaRegistry {
  const registry = new GachaRegistry();
  DEFAULT_BANNERS.forEach((banner) => registry.registerBanner(banner));
  return registry;
}

export const defaultGachaRegistry = createDefaultGachaRegistry();

function defaultBannerState(): GachaBannerState {
  return { unlocked: true, pullsSinceFiveStar: 0, pullsSinceSixStar: 0, guaranteedFeaturedNext: false, totalPulls: 0 };
}

type SaveTransaction = { ok: true; nextSave: GameSaveData } | { ok: false; reason: string };

export function unlockBanner(bannerId: string, save: GameSaveData, registry = defaultGachaRegistry): SaveTransaction {
  const banner = registry.getBanner(bannerId);
  if (!banner) return { ok: false, reason: 'Unknown banner.' };
  if (save.unlockedBannerIds.includes(bannerId)) return { ok: false, reason: 'Banner is already unlocked.' };
  if (!Number.isSafeInteger(banner.unlockTicketCost) || banner.unlockTicketCost < 0) {
    return { ok: false, reason: 'Invalid banner ticket cost.' };
  }
  if (save.gachaUnlockTickets < banner.unlockTicketCost) return { ok: false, reason: 'Not enough unlock tickets.' };
  return {
    ok: true,
    nextSave: {
      ...save,
      gachaUnlockTickets: save.gachaUnlockTickets - banner.unlockTicketCost,
      unlockedBannerIds: [...save.unlockedBannerIds, bannerId],
      bannerStates: {
        ...save.bannerStates,
        [bannerId]: { ...defaultBannerState(), ...save.bannerStates[bannerId], unlocked: true },
      },
    },
  };
}

type Rarity = GachaPullRecord['rarity'];
const RARITIES = [3, 4, 5, 6] as const;
const DUPLICATE_REFUNDS = { 3: 20, 4: 40, 5: 80, 6: 150 };
const OVERFLOW_SPARK = { 3: 5, 4: 12, 5: 30, 6: 60 };

function getRarity(operator: OperatorDef): Rarity {
  return operator.rarity ?? 5;
}

/** Apply operator copies to an isolated transaction save shared by the shop and gacha. */
export function grantOperatorCopy(save: GameSaveData, operator: OperatorDef, copies = 1): {
  isNew: boolean; convertedPotential: boolean; refundedTokens: number;
} {
  const id = operator.id;
  const isNew = !Object.hasOwn(save.ownedOperators, id) || !save.ownedOperators[id];
  const growth = (Object.hasOwn(save.operatorGrowth, id) && save.operatorGrowth[id]) || createDefaultOperatorGrowth(operator);
  const duplicates = copies - Number(isNew);
  const potentialGains = Math.min(duplicates, Math.max(0, 5 - growth.potential));
  const overflow = duplicates - potentialGains;
  const refundedTokens = DUPLICATE_REFUNDS[getRarity(operator)] * (potentialGains + 2 * overflow);
  save.ownedOperators = { ...save.ownedOperators, [id]: true };
  save.operatorGrowth = {
    ...save.operatorGrowth,
    [id]: potentialGains ? { ...growth, potential: growth.potential + potentialGains } : growth,
  };
  save.progressionTokens += refundedTokens;
  return { isNew, convertedPotential: potentialGains > 0, refundedTokens };
}

function rollRarity(state: GachaBannerState, guaranteeFour: boolean, rng: () => number): Rarity {
  if (state.pullsSinceSixStar >= 39) return 6;
  const sixStarRate = Math.min(1, 0.04 + 0.06 * Math.max(0, state.pullsSinceSixStar - 24));
  const roll = rng();
  if (roll < sixStarRate) return 6;
  if (state.pullsSinceFiveStar >= 10 || roll < sixStarRate + 0.1) return 5;
  if (guaranteeFour || roll < sixStarRate + 0.46) return 4;
  return 3;
}

function pickOperator(pool: OperatorDef[], rng: () => number): OperatorDef {
  return pool.length === 1 ? pool[0] : pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
}

export function rollGacha({ banner, save, count, operatorCatalog = OPERATORS, rng = Math.random, now = Date.now() }: {
  banner: GachaBannerDef; save: GameSaveData; count: 1 | 10;
  operatorCatalog?: OperatorDef[]; rng?: () => number; now?: number;
}): { ok: true; nextSave: GameSaveData; result: GachaPullResult } | { ok: false; reason: string } {
  if (banner.unlockTicketCost !== 0 && !save.unlockedBannerIds.includes(banner.id)) {
    return { ok: false, reason: 'Banner is locked.' };
  }
  if (count !== 1 && count !== 10) return { ok: false, reason: 'Invalid pull count.' };
  const spentTokens = count === 1 ? banner.singlePullCost : banner.tenPullCost;
  if (!Number.isSafeInteger(spentTokens) || spentTokens < 0) return { ok: false, reason: 'Invalid pull price.' };
  if (save.progressionTokens < spentTokens) return { ok: false, reason: 'Not enough progression tokens.' };
  const pool = listPlayableOperators(banner, operatorCatalog);
  if (pool.length === 0) return { ok: false, reason: 'Banner has no playable operators.' };

  const byRarity = RARITIES.map((rarity) => pool.filter((operator) => getRarity(operator) === rarity));
  const availableRarities = RARITIES.filter((rarity) => byRarity[rarity - 3].length);
  const rateUp = pool.filter(({ id }) => banner.rateUpOperatorIds.includes(id));
  const featuredRarity = rateUp.reduce((top, operator) => Math.max(top, getRarity(operator)), 4);
  const state = { ...defaultBannerState(), ...save.bannerStates[banner.id], unlocked: true };
  const nextSave = { ...save, progressionTokens: save.progressionTokens - spentTokens };
  const result: GachaPullResult = { records: [], spentTokens, refundedTokens: 0, gainedSparkTokens: 0, bonusMaterials: {} };

  for (let index = 0; index < count; index++) {
    const guaranteeFour = index === 9 && result.records.every(({ rarity }) => rarity < 4);
    const rolledRarity = rollRarity(state, guaranteeFour, rng);
    const eligibleRarities = guaranteeFour && availableRarities.some((tier) => tier >= 4)
      ? availableRarities.filter((tier) => tier >= 4) : availableRarities;
    // Use the nearest available tier, preferring the higher tier when distances match.
    const rarity = eligibleRarities.reduce((best, tier) =>
      Math.abs(tier - rolledRarity) <= Math.abs(best - rolledRarity) ? tier : best,
    );
    let candidates = byRarity[rarity - 3];
    if (banner.poolType === 'rate_up' && rarity >= 5 && rarity === featuredRarity) {
      const featured = rateUp.filter((operator) => getRarity(operator) === rarity);
      const offBanner = candidates.filter(({ id }) => !banner.rateUpOperatorIds.includes(id));
      const hitsFeatured = state.guaranteedFeaturedNext || offBanner.length === 0 || rng() < 0.5;
      candidates = hitsFeatured ? featured : offBanner;
      state.guaranteedFeaturedNext = !hitsFeatured;
    } else if (rolledRarity === 6 && rarity === 5) {
      const featured = candidates.filter(({ id }) => banner.featuredRarity5Ids.includes(id));
      if (featured.length) candidates = featured;
    }
    if (banner.poolType === 'standard' && !banner.operatorPoolIds) {
      const regular = candidates.filter(({ id }) => !SPECIAL_NAMES.has(id));
      const special = candidates.filter(({ id }) => SPECIAL_NAMES.has(id));
      if (regular.length && special.length) candidates = rng() < 0.1 ? special : regular;
    }

    const operator = pickOperator(candidates, rng);
    const copy = grantOperatorCopy(nextSave, operator);
    const overflow = !copy.isNew && !copy.convertedPotential;
    const overflowSparkTokens = overflow ? OVERFLOW_SPARK[rarity] : 0;
    if (overflow && rarity >= 5) {
      const materialId = rarity === 5 ? 'elite-badge-1' : 'module-block';
      result.bonusMaterials[materialId] = (result.bonusMaterials[materialId] ?? 0) + 1;
    }
    state.totalPulls++;
    state.pullsSinceFiveStar = rarity >= 5 ? 0 : state.pullsSinceFiveStar + 1;
    state.pullsSinceSixStar = rarity === 6 || rolledRarity === 6 ? 0 : state.pullsSinceSixStar + 1;
    result.refundedTokens += copy.refundedTokens;
    result.gainedSparkTokens += overflowSparkTokens;
    result.records.push({
      id: `${banner.id}:${now}:${state.totalPulls}`, timestamp: now, bannerId: banner.id,
      operatorId: operator.id, rarity, ...copy, overflowSparkTokens,
    });
  }

  nextSave.bannerStates = { ...save.bannerStates, [banner.id]: state };
  nextSave.gachaHistory = [...save.gachaHistory, ...result.records].slice(-200);
  nextSave.sparkTokens += result.gainedSparkTokens;
  nextSave.materialInventory = { ...save.materialInventory };
  for (const [id, quantity] of Object.entries(result.bonusMaterials)) {
    nextSave.materialInventory[id] = (nextSave.materialInventory[id] ?? 0) + quantity;
  }
  return { ok: true, nextSave, result };
}
