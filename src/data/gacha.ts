import gachaPosterScorchspire from '../assets/ui/gacha/gacha_poster_scorchspire.webp';
import { ENEMIES } from './enemies';
import { OPERATORS } from './operators';
import { createDefaultOperatorGrowth } from './progression';
import type { GameSaveData } from './saveStore';
import type {
  GachaBannerDef,
  GachaBannerState,
  GachaPullResult,
  OperatorDef,
  OperatorRarity,
} from './types';

const STARTER_BANNER_OPERATOR_IDS = ['op-croissant', 'op-strawberry', 'op-macaron', 'op-pudding', 'op-blueberry', 'op-mint'];
const SPECIAL_NAMES = new Map([['op-sera', '汐盐·焦浪'], ['op-cayenne', '绯椒·炙刃'], ['op-merlot', '醉酿·梅洛']]);
const ENEMY_IDS = new Set(ENEMIES.map(({ id }) => id));
const HOSTILE_ID = /(?:^|:)(?:enemy|boss|antagonist)[-_:]/i;
const HOSTILE_MOTIFS = new Set([
  'gingerbread', 'truffle', 'marshmallow', 'knight', 'boss', 'can_biscuit',
  'can_sardine', 'can_hotpot', 'can_surstromming', 'boss_ringpull', 'boss_canele',
]);

export const DEFAULT_BANNERS: GachaBannerDef[] = [
  {
    id: 'banner-starter', name: '甜品屋新手迎新池', subtitle: '前厅初始主力特惠招募',
    description: '高性价比新人特惠卡池，等概率集结六位 ★2 中坚守护甜品师，十连必出至少一名中坚及以上干员。',
    poolType: 'starter', unlockTicketCost: 0, singlePullCost: 120, tenPullCost: 1000,
    rateUpOperatorIds: [], featuredRarity2Ids: [], featuredRarity3Ids: [],
    operatorPoolIds: STARTER_BANNER_OPERATOR_IDS, accentColor: '#F59E0B',
  },
  {
    id: 'banner-standard', name: '常驻风味综合池', subtitle: '全陆旅伴常驻招募',
    description: '甜品屋长期开放的常驻招募池，含 ★3 精英干员 4% 基础出率（每 40 抽触发大保底）。',
    poolType: 'standard', unlockTicketCost: 0, singlePullCost: 180, tenPullCost: 1800,
    rateUpOperatorIds: [], featuredRarity2Ids: [], featuredRarity3Ids: [], accentColor: '#60A5FA',
  },
  {
    id: 'banner-sera-up', name: '潮汐与铁铲的债约', subtitle: '汐盐·焦浪 限时概率提升',
    description: '可使用卡池解锁券开启。★3 精英「汐盐·焦浪」占当期 ★3 出率 50%（歪后下个 ★3 必中）。',
    poolType: 'rate_up', unlockTicketCost: 1, singlePullCost: 180, tenPullCost: 1800,
    rateUpOperatorIds: ['op-sera', 'op-croissant'],
    featuredRarity2Ids: ['op-croissant'],
    featuredRarity3Ids: ['op-sera'],
    accentColor: '#38BDF8',
  },
  {
    id: 'banner-cayenne-up', name: '赤焰秘酱 · 炽刃试菜', subtitle: '绯椒·炙刃 限时概率提升',
    description: '可使用卡池解锁券开启。★3 精英「绯椒·炙刃」占当期 ★3 出率 50%（歪后下个 ★3 必中）。',
    poolType: 'rate_up', unlockTicketCost: 1, singlePullCost: 180, tenPullCost: 1800,
    rateUpOperatorIds: ['op-cayenne', 'op-blueberry'],
    featuredRarity2Ids: ['op-blueberry'],
    featuredRarity3Ids: ['op-cayenne'],
    accentColor: '#F87171',
  },
  {
    id: 'banner-merlot-up', name: '圣窖微醺 · 醒发祈祷', subtitle: '醉酿·梅洛 限时概率提升',
    description: '可使用卡池解锁券开启。★3 精英「醉酿·梅洛」占当期 ★3 出率 50%（歪后下个 ★3 必中）。',
    poolType: 'rate_up', unlockTicketCost: 1, singlePullCost: 180, tenPullCost: 1800,
    rateUpOperatorIds: ['op-merlot', 'op-mint'],
    featuredRarity2Ids: ['op-mint'],
    featuredRarity3Ids: ['op-merlot'],
    accentColor: '#A855F7',
  },
  {
    id: 'banner-scorchspire-up', name: '炽焰甘露 · 双味契约', subtitle: '炙铜·茴香 × 蜜珀·姜花 联袂概率提升',
    description: '可使用卡池解锁券开启。双 ★3 精英「炙铜·茴香」「蜜珀·姜花」共同领衔当期 ★3 概率提升，偕同「琥珀·卡西」「炽砂·库敏」「脆釜·米莎」限时集结！',
    poolType: 'rate_up', unlockTicketCost: 1, singlePullCost: 180, tenPullCost: 1800,
    rateUpOperatorIds: ['op-anise', 'op-ginger', 'op-cassia', 'op-cumin', 'op-misha'],
    featuredRarity2Ids: ['op-cassia', 'op-cumin'],
    featuredRarity3Ids: ['op-anise', 'op-ginger'],
    bannerPoster: gachaPosterScorchspire,
    accentColor: '#F59E0B',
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
  return { ...OPERATORS[0], id, name, codename: name, title: '', rarity: 3 };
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
  return {
    unlocked: true,
    pullsSinceTwoStar: 0,
    pullsSinceThreeStar: 0,
    pullsSinceFiveStar: 0,
    pullsSinceSixStar: 0,
    guaranteedFeaturedNext: false,
    totalPulls: 0,
  };
}

type SaveTransaction = { ok: true; nextSave: GameSaveData } | { ok: false; reason: string };

export function unlockBanner(
  bannerOrId: string | GachaBannerDef,
  save: GameSaveData,
  registry = defaultGachaRegistry,
): SaveTransaction {
  const banner = typeof bannerOrId === 'string' ? registry.getBanner(bannerOrId) : bannerOrId;
  const bannerId = banner?.id ?? (typeof bannerOrId === 'string' ? bannerOrId : '');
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

type Rarity = OperatorRarity;
const RARITIES: readonly Rarity[] = [1, 2, 3];
const DUPLICATE_REFUNDS: Record<Rarity, number> = { 1: 15, 2: 45, 3: 150 };
const OVERFLOW_SPARK: Record<Rarity, number> = { 1: 4, 2: 15, 3: 60 };
const BASE_TIER_WEIGHTS: Record<Rarity, number> = {
  3: 0.04,
  2: 0.36,
  1: 0.60,
};

function getRarity(operator: OperatorDef): Rarity {
  const r = operator.rarity ?? 2;
  if (r <= 1) return 1;
  if (r >= 3) return 3;
  return 2;
}

function getBannerFeaturedSet(banner: GachaBannerDef): Set<string> {
  return new Set([
    ...banner.rateUpOperatorIds,
    ...(banner.featuredRarity3Ids ?? []),
    ...(banner.featuredRarity2Ids ?? []),
    ...(banner.featuredRarity6Ids ?? []),
    ...(banner.featuredRarity5Ids ?? []),
  ]);
}

function getTopFeaturedRarity(pool: OperatorDef[], featured: ReadonlySet<string>): Rarity {
  return pool.reduce<Rarity>((top, operator) =>
    featured.has(operator.id) && getRarity(operator) > top ? getRarity(operator) : top, 2);
}

function resolveNearestTier(rolledRarity: Rarity, eligibleRarities: Rarity[]): Rarity {
  return eligibleRarities.reduce((best, tier) =>
    Math.abs(tier - rolledRarity) <= Math.abs(best - rolledRarity) ? tier : best,
  );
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

function getPullTierRates(pullsSinceThreeStar: number, pullsSinceTwoStar: number, guaranteeTwoOrHigher: boolean): Record<Rarity, number> {
  const three = pullsSinceThreeStar >= 39 ? 1 : Math.min(1, BASE_TIER_WEIGHTS[3] + 0.06 * Math.max(0, pullsSinceThreeStar - 24));
  const remaining = 1 - three;
  const two = guaranteeTwoOrHigher || pullsSinceTwoStar >= 9 ? remaining : Math.min(BASE_TIER_WEIGHTS[2], remaining);
  return { 3: three, 2: two, 1: remaining - two };
}

function rollRarity(
  pullsSinceThreeStar: number,
  pullsSinceTwoStar: number,
  guaranteeTwoOrHigher: boolean,
  rng: () => number,
): Rarity {
  if (pullsSinceThreeStar >= 39) return 3;
  const rates = getPullTierRates(pullsSinceThreeStar, pullsSinceTwoStar, guaranteeTwoOrHigher);
  const roll = rng();
  if (roll < rates[3]) return 3;
  if (roll < rates[3] + rates[2] || rates[1] === 0) return 2;
  return 1;
}

function pickOperator(pool: OperatorDef[], rng: () => number): OperatorDef {
  return pool.length === 1 ? pool[0] : pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
}

export interface BannerOperatorOdd {
  operator: OperatorDef;
  rarity: Rarity;
  isRateUp: boolean;
  ratePct: number;
}

export interface BannerTierSummary {
  rarity: Rarity;
  label: string;
  ratePct: number;
  inPool: boolean;
}

export interface BannerOddsSummary {
  tierSummary: BannerTierSummary[];
  operatorOdds: BannerOperatorOdd[];
  threeStarRatePct: number;
  rateUpWithinTierPct: number;
  featuredGuaranteeRarity?: Rarity;
}

const RARITY_TIER_LABELS: Record<Rarity, string> = {
  3: '★3 精英干员',
  2: '★2 中坚干员',
  1: '★1 基础干员',
};

/**
 * Computes next-single-pull odds, including rarity and featured guarantees.
 */
export function computeBannerOdds(
  banner: GachaBannerDef,
  operatorCatalog: OperatorDef[] = OPERATORS,
  state?: GachaBannerState,
): BannerOddsSummary {
  const pool = listPlayableOperators(banner, operatorCatalog);
  const byRarity = new Map<Rarity, OperatorDef[]>([
    [3, pool.filter((op) => getRarity(op) === 3)],
    [2, pool.filter((op) => getRarity(op) === 2)],
    [1, pool.filter((op) => getRarity(op) === 1)],
  ]);
  const available = ([3, 2, 1] as const).filter((r) => (byRarity.get(r)?.length ?? 0) > 0);

  const threeMisses = state ? (state.pullsSinceThreeStar ?? state.pullsSinceSixStar ?? 0) : 0;
  const twoMisses = state ? (state.pullsSinceTwoStar ?? state.pullsSinceFiveStar ?? 0) : 0;
  const rollTierRates = getPullTierRates(threeMisses, twoMisses, false);

  const effectiveTierProbs: Record<Rarity, number> = { 1: 0, 2: 0, 3: 0 };
  if (available.length > 0) {
    for (const rolled of RARITIES) {
      const target = resolveNearestTier(rolled, available);
      effectiveTierProbs[target] += rollTierRates[rolled];
    }
  }

  const featuredSet = getBannerFeaturedSet(banner);
  const topFeaturedRarity = getTopFeaturedRarity(pool, featuredSet);
  let featuredGuaranteeRarity: Rarity | undefined;
  const operatorOdds: BannerOperatorOdd[] = [];

  for (const r of [3, 2, 1] as const) {
    const ops = byRarity.get(r) ?? [];
    if (ops.length === 0) continue;
    const tierProb = effectiveTierProbs[r];
    const featuredOps = ops.filter((op) => featuredSet.has(op.id));
    const regularOps = ops.filter((op) => !featuredSet.has(op.id));
    const applyUpSplit = banner.poolType === 'rate_up' && featuredOps.length > 0 && regularOps.length > 0;
    const guaranteed = applyUpSplit && r === topFeaturedRarity && state?.guaranteedFeaturedNext;
    if (guaranteed) featuredGuaranteeRarity = r;
    const featuredShare = guaranteed ? 1 : 0.5;

    for (const op of ops) {
      const isRateUp = featuredSet.has(op.id);
      let opProb: number;
      if (applyUpSplit) {
        opProb = isRateUp
          ? (tierProb * featuredShare) / featuredOps.length
          : (tierProb * (1 - featuredShare)) / regularOps.length;
      } else {
        opProb = tierProb / ops.length;
      }
      operatorOdds.push({
        operator: op,
        rarity: r,
        isRateUp,
        ratePct: Number((opProb * 100).toFixed(2)),
      });
    }
  }

  operatorOdds.sort((a, b) => {
    if (a.rarity !== b.rarity) return b.rarity - a.rarity;
    if (a.isRateUp !== b.isRateUp) return a.isRateUp ? -1 : 1;
    return b.ratePct - a.ratePct;
  });

  const tierSummary: BannerTierSummary[] = ([3, 2, 1] as const).map((r) => ({
    rarity: r,
    label: RARITY_TIER_LABELS[r],
    ratePct: Number((effectiveTierProbs[r] * 100).toFixed(2)),
    inPool: (byRarity.get(r)?.length ?? 0) > 0,
  }));

  return {
    tierSummary,
    operatorOdds,
    threeStarRatePct: Number((effectiveTierProbs[3] * 100).toFixed(2)),
    rateUpWithinTierPct: banner.poolType === 'rate_up' ? 50 : 0,
    featuredGuaranteeRarity,
  };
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
  const availableRarities = RARITIES.filter((rarity) => byRarity[rarity - 1].length);
  const featuredSet = getBannerFeaturedSet(banner);
  const topFeaturedRarity = getTopFeaturedRarity(pool, featuredSet);

  const rawState = save.bannerStates[banner.id];
  const state: GachaBannerState = {
    ...defaultBannerState(),
    ...rawState,
    pullsSinceTwoStar: rawState?.pullsSinceTwoStar ?? rawState?.pullsSinceFiveStar ?? 0,
    pullsSinceThreeStar: rawState?.pullsSinceThreeStar ?? rawState?.pullsSinceSixStar ?? 0,
    unlocked: true,
  };
  const nextSave = { ...save, progressionTokens: save.progressionTokens - spentTokens };
  const result: GachaPullResult = { records: [], spentTokens, refundedTokens: 0, gainedSparkTokens: 0, bonusMaterials: {} };

  for (let index = 0; index < count; index++) {
    const guaranteeTwo = index === 9 && result.records.every(({ rarity }) => rarity < 2);
    const twoMisses = state.pullsSinceTwoStar ?? state.pullsSinceFiveStar;
    const threeMisses = state.pullsSinceThreeStar ?? state.pullsSinceSixStar;
    const rolledRarity = rollRarity(threeMisses, twoMisses, guaranteeTwo, rng);
    const eligibleRarities = guaranteeTwo && availableRarities.some((tier) => tier >= 2)
      ? availableRarities.filter((tier) => tier >= 2)
      : availableRarities;
    const rarity = resolveNearestTier(rolledRarity, eligibleRarities);

    let candidates = byRarity[rarity - 1];
    if (banner.poolType === 'rate_up') {
      const featured = candidates.filter((op) => featuredSet.has(op.id));
      const offBanner = candidates.filter((op) => !featuredSet.has(op.id));
      if (featured.length > 0 && offBanner.length > 0) {
        if (rarity === topFeaturedRarity) {
          const hitsFeatured = state.guaranteedFeaturedNext || rng() < 0.5;
          candidates = hitsFeatured ? featured : offBanner;
          state.guaranteedFeaturedNext = !hitsFeatured;
        } else {
          candidates = rng() < 0.5 ? featured : offBanner;
        }
      }
    }

    const operator = pickOperator(candidates, rng);
    const copy = grantOperatorCopy(nextSave, operator);
    const overflow = !copy.isNew && !copy.convertedPotential;
    const overflowSparkTokens = overflow ? OVERFLOW_SPARK[rarity] : 0;
    if (overflow && rarity >= 2) {
      const materialId = rarity === 2 ? 'elite-badge-1' : 'module-block';
      result.bonusMaterials[materialId] = (result.bonusMaterials[materialId] ?? 0) + 1;
    }

    state.totalPulls++;
    const nextTwoMisses = rarity >= 2 ? 0 : twoMisses + 1;
    const nextThreeMisses = rarity === 3 || rolledRarity === 3 ? 0 : threeMisses + 1;
    state.pullsSinceTwoStar = nextTwoMisses;
    state.pullsSinceThreeStar = nextThreeMisses;
    state.pullsSinceFiveStar = nextTwoMisses;
    state.pullsSinceSixStar = nextThreeMisses;

    result.refundedTokens += copy.refundedTokens;
    result.gainedSparkTokens += overflowSparkTokens;
    result.records.push({
      id: `${banner.id}:${now}:${state.totalPulls}`,
      timestamp: now,
      bannerId: banner.id,
      operatorId: operator.id,
      rarity,
      ...copy,
      overflowSparkTokens,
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
