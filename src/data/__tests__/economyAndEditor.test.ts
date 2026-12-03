import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BattleEngine } from '../../core/BattleEngine';
import { ShopAndGachaView } from '../../ui/ShopAndGachaView';
import { BASIC_OPERATORS } from '../basicOperators';
import { ENEMIES } from '../enemies';
import { createDefaultGachaRegistry, defaultGachaRegistry, rollGacha, unlockBanner, computeBannerOdds } from '../gacha';
import { OPERATORS } from '../operators';
import { createDefaultOperatorGrowth } from '../progression';
import {
  applyAnnihilationRewards, applyStageRewards, clearSaveData, CURRENT_SAVE_VERSION, deleteCustomStageSave,
  loadSaveData, resolveAnnihilationTierSummary, upsertCustomStageSave, writeSaveData,
} from '../saveStore';
import { purchaseShopItem, SHOP_ITEMS } from '../shop';
import { CHAPTER1_STAGES } from '../chapter1Stages';
import { CHAPTER2_STAGES } from '../chapter2Stages';
import { ENDLESS_STAGES } from '../endlessStages';
import { MATERIALS } from '../materials';
import { getNextStageInSequence, isStoryOnlyStage, resolveStoryOnlyScriptId } from '../stages';
import { applyChallengeModifier, createEmptyStageTemplate, exportStageJson, importStageJson, validateStageDef } from '../stageEditor';
import type { GachaBannerDef, GachaBannerState, OperatorDef, StageDef } from '../types';

const SAVE_KEY = 'dessert_defense_save_v1';
const starter = defaultGachaRegistry.getBanner('banner-starter')!;
const standard = defaultGachaRegistry.getBanner('banner-standard')!;
const seraBanner = defaultGachaRegistry.getBanner('banner-sera-up')!;
const [croissant, strawberry] = OPERATORS;
const seraOp = OPERATORS.find((o) => o.id === 'op-sera')!;
const one: OperatorDef = { ...croissant, id: 'mod:one', rarity: 1, eliteMax: 1 };
const three: OperatorDef = { ...seraOp, id: 'mod:three', rarity: 3, eliteMax: 2 };
const modCatalog = [one, strawberry, croissant, three];
const allTiers: GachaBannerDef = {
  ...starter, id: 'mod:all-tiers', featuredRarity2Ids: [croissant.id],
  operatorPoolIds: modCatalog.map(({ id }) => id),
};
const enemyIds = new Set(ENEMIES.map(({ id }) => id));

let storage: Map<string, string>;

beforeEach(() => {
  storage = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  });
});

afterEach(() => vi.unstubAllGlobals());

function success<T extends { ok: boolean }>(value: T): Extract<T, { ok: true }> {
  expect(value).toMatchObject({ ok: true });
  return value as Extract<T, { ok: true }>;
}

function fundedSave() {
  return { ...loadSaveData(), progressionTokens: 10_000, sparkTokens: 1000 };
}

function pity(overrides: Partial<GachaBannerState>): GachaBannerState {
  const pullsSinceTwoStar = overrides.pullsSinceTwoStar ?? overrides.pullsSinceFiveStar ?? 0;
  const pullsSinceThreeStar = overrides.pullsSinceThreeStar ?? overrides.pullsSinceSixStar ?? 0;
  return {
    unlocked: true,
    pullsSinceTwoStar,
    pullsSinceThreeStar,
    pullsSinceFiveStar: pullsSinceTwoStar,
    pullsSinceSixStar: pullsSinceThreeStar,
    guaranteedFeaturedNext: false,
    totalPulls: 0,
    ...overrides,
  };
}

function rolls(...values: number[]): () => number {
  return () => values.shift() ?? 0.99;
}

describe('gacha', () => {
  it('shows all five Chapter 2 rate-ups and discloses the exact dual-featured guarantee', () => {
    const names = ['炙铜·茴香', '蜜珀·姜花', '琥珀·卡西', '炽砂·库敏', '脆釜·米莎'];
    const lineup = ['op-anise', 'op-ginger', 'op-cassia', 'op-cumin', 'op-misha'].map((id, index): OperatorDef => ({
      ...croissant, id, name: names[index], rarity: index < 2 ? 3 : index < 4 ? 2 : 1,
      visual: { ...croissant.visual, portraitUrl: `/${id}.webp` },
    }));
    const banner: GachaBannerDef = {
      ...seraBanner, id: 'banner-scorchspire-up', name: '炽焰甘露 · 双味契约',
      featuredRarity3Ids: ['op-anise', 'op-ginger'], featuredRarity2Ids: ['op-cassia', 'op-cumin'],
      rateUpOperatorIds: ['op-misha'], operatorPoolIds: [...lineup, ...modCatalog].map(({ id }) => id),
    };
    const catalog = [...lineup, ...modCatalog];
    const base = computeBannerOdds(banner, catalog);
    expect(base.operatorOdds.filter(({ isRateUp }) => isRateUp).map(({ operator }) => operator.name)).toEqual(names);
    expect(base.operatorOdds.filter(({ rarity, isRateUp }) => rarity === 3 && isRateUp).map(({ ratePct }) => ratePct)).toEqual([1, 1]);
    const state = pity({ guaranteedFeaturedNext: true, pullsSinceThreeStar: 39, pullsSinceTwoStar: 9 });
    const guaranteed = computeBannerOdds(banner, catalog, state);
    expect(guaranteed.featuredGuaranteeRarity).toBe(3);
    expect(guaranteed.operatorOdds.filter(({ rarity }) => rarity === 3).map(({ ratePct }) => ratePct)).toEqual([50, 50, 0]);
    const save = { ...fundedSave(), unlockedBannerIds: [banner.id], bannerStates: { [banner.id]: state } };
    for (const [draw, id] of [[0.1, 'op-anise'], [0.9, 'op-ginger']] as const) {
      const result = success(rollGacha({ banner, save, count: 1, operatorCatalog: catalog, rng: rolls(draw) }));
      expect(result.result.records[0].operatorId).toBe(id);
      expect(result.nextSave.bannerStates[banner.id].guaranteedFeaturedNext).toBe(false);
    }
    const html = renderToStaticMarkup(createElement(ShopAndGachaView, {
      saveData: save, operatorCatalog: catalog, banners: [banner], onUpdateSave: () => {}, onBack: () => {},
    }));
    names.forEach((name) => expect(html).toContain(name));
    expect(html).toContain('/op-anise.webp');
    expect(html).toContain('/op-ginger.webp');
    const withPoster = renderToStaticMarkup(createElement(ShopAndGachaView, {
      saveData: save, operatorCatalog: catalog, banners: [{ ...banner, bannerPoster: '/joint-poster.webp' }],
      onUpdateSave: () => {}, onBack: () => {},
    }));
    expect(withPoster).toContain('/joint-poster.webp');
    expect(withPoster).not.toContain('/op-anise.webp');
  });

  it('unlocks paid banners once and leaves the input save untouched on success and failure', () => {
    const save = fundedSave();
    expect(rollGacha({ banner: seraBanner, save, count: 1 })).toMatchObject({ ok: false });
    expect(unlockBanner('no-such-banner', save)).toMatchObject({ ok: false });
    const { nextSave } = success(unlockBanner(seraBanner.id, save));
    expect(nextSave.gachaUnlockTickets).toBe(0);
    expect(nextSave.unlockedBannerIds).toContain(seraBanner.id);
    expect(nextSave.bannerStates[seraBanner.id]).toEqual(pity({}));
    expect(unlockBanner(seraBanner.id, nextSave)).toMatchObject({ ok: false });
    expect(unlockBanner('banner-cayenne-up', nextSave)).toMatchObject({ ok: false });
    expect(save.gachaUnlockTickets).toBe(1);
    expect(save.bannerStates).toEqual({});
    expect(rollGacha({ banner: starter, save: loadSaveData(), count: 1 })).toMatchObject({ ok: false });
  });

  it.each([
    [0, 0.039, 3], [0, 0.04, 2], [0, 0.25, 2], [0, 0.8, 1],
    [24, 0.09, 2], [25, 0.09, 3], [26, 0.15, 3], [39, 0.999, 3],
  ] as const)('rolls the correct 1-3 star tier with %i three-star misses and RNG %f', (misses, roll, rarity) => {
    const save = { ...fundedSave(), bannerStates: { [allTiers.id]: pity({ pullsSinceThreeStar: misses }) } };
    const pull = success(rollGacha({ banner: allTiers, save, count: 1, operatorCatalog: modCatalog, rng: () => roll }));
    expect(pull.result.records[0].rarity).toBe(rarity);
    expect(pull.nextSave.bannerStates[allTiers.id].pullsSinceThreeStar).toBe(rarity === 3 ? 0 : misses + 1);
  });

  it('prioritizes two-star pity and downgrades unavailable three-star hits on ★2-only banners', () => {
    const save = {
      ...fundedSave(),
      bannerStates: { [starter.id]: pity({ pullsSinceThreeStar: 39, pullsSinceTwoStar: 10 }) },
    };
    const downgraded = success(rollGacha({ banner: starter, save, count: 1, rng: () => 0.999 }));
    expect(downgraded.result.records[0].rarity).toBe(2);
    expect(downgraded.nextSave.bannerStates[starter.id]).toMatchObject({ pullsSinceTwoStar: 0, pullsSinceThreeStar: 0 });

    const twoPity = { ...save, bannerStates: { [allTiers.id]: pity({ pullsSinceTwoStar: 10 }) } };
    const pull = success(rollGacha({ banner: allTiers, save: twoPity, count: 1, operatorCatalog: modCatalog, rng: () => 0.999 }));
    expect(pull.result.records[0].rarity).toBe(2);
    expect(pull.nextSave.bannerStates[allTiers.id].pullsSinceTwoStar).toBe(0);
  });

  it.each([
    [0, [...Array(9).fill(1), 2], 0],
    [1, [...Array(8).fill(1), 2, 1], 1],
  ] as const)('applies the rolling ten-pull ★2 pity floor with starting pity %i', (misses, expectedRarities, endingTwoMisses) => {
    const save = { ...fundedSave(), bannerStates: { [allTiers.id]: pity({ pullsSinceTwoStar: misses, pullsSinceFiveStar: misses }) } };
    const pull = success(rollGacha({ banner: allTiers, save, count: 10, operatorCatalog: modCatalog, rng: () => 0.999, now: 42 }));
    expect(pull.result.records.map(({ rarity }) => rarity)).toEqual([...expectedRarities]);
    expect(pull.nextSave.bannerStates[allTiers.id].pullsSinceTwoStar).toBe(endingTwoMisses);
    expect(pull.result.spentTokens).toBe(allTiers.tenPullCost);
    expect(new Set(pull.result.records.map(({ id }) => id)).size).toBe(10);
    expect(pull.nextSave.progressionTokens).toBe(save.progressionTokens - allTiers.tenPullCost + pull.result.refundedTokens);
    expect(pull.nextSave.gachaHistory).toEqual(pull.result.records);
  });

  it('guarantees the featured ★3 operator after an off-banner ★3 hit and computes accurate odds', () => {
    const { nextSave: save } = success(unlockBanner(seraBanner.id, fundedSave()));
    const odds = computeBannerOdds(seraBanner);
    expect(odds.threeStarRatePct).toBe(4);
    expect(odds.operatorOdds[0]).toMatchObject({ rarity: 3, isRateUp: true, ratePct: 2 });
    const miss = success(rollGacha({ banner: seraBanner, save, count: 1, rng: rolls(0.01, 0.9, 0) }));
    expect(miss.result.records[0]).toMatchObject({ operatorId: 'op-cayenne', rarity: 3 });
    expect(miss.nextSave.bannerStates[seraBanner.id].guaranteedFeaturedNext).toBe(true);
    writeSaveData(miss.nextSave);

    const hit = success(rollGacha({ banner: seraBanner, save: loadSaveData(), count: 1, rng: rolls(0.01, 0.9) }));
    expect(hit.result.records[0]).toMatchObject({ operatorId: 'op-sera', isNew: true, rarity: 3 });
    expect(hit.nextSave.ownedOperators['op-sera']).toBe(true);
    expect(hit.nextSave.bannerStates[seraBanner.id].guaranteedFeaturedNext).toBe(false);
    expect(hit.nextSave.bannerStates[standard.id]).toBeUndefined();
  });

  it('holds a rate-up feature guarantee until its top featured rarity hits', () => {
    const offBannerThree = { ...three, id: 'mod:off-banner-three' };
    const banner: GachaBannerDef = {
      ...allTiers, poolType: 'rate_up', rateUpOperatorIds: [croissant.id, three.id],
      featuredRarity3Ids: [three.id], operatorPoolIds: [...allTiers.operatorPoolIds!, offBannerThree.id],
    };
    const operatorCatalog = [...modCatalog, offBannerThree];
    const pull = (save: ReturnType<typeof loadSaveData>, ...values: number[]) =>
      success(rollGacha({ banner, save, count: 1, operatorCatalog, rng: rolls(...values) }));
    const offBanner = pull(fundedSave(), 0, 0.9);
    expect(offBanner.result.records[0].operatorId).toBe(offBannerThree.id);
    const lowerTier = pull(offBanner.nextSave, 0.1, 0.9);
    expect(lowerTier.result.records[0].rarity).toBe(2);
    expect(lowerTier.nextSave.bannerStates[banner.id].guaranteedFeaturedNext).toBe(true);
    const featured = pull(lowerTier.nextSave, 0, 0.9);
    expect(featured.result.records[0].operatorId).toBe(three.id);
    expect(featured.nextSave.bannerStates[banner.id].guaranteedFeaturedNext).toBe(false);
  });

  it('allows recruiting 3-star elite operators in the standard pool at the 4% rate tier', () => {
    const save = fundedSave();
    const hit = success(rollGacha({ banner: standard, save, count: 1, rng: rolls(0.01, 0.99) }));
    expect(hit.result.records[0]).toMatchObject({ operatorId: 'op-ginger', isNew: true, rarity: 3 });
    const regular = success(rollGacha({ banner: standard, save, count: 1, rng: rolls(0.25, 0) }));
    expect(regular.result.records[0]).toMatchObject({ operatorId: croissant.id, rarity: 2 });
    const basic = success(rollGacha({ banner: standard, save, count: 1, rng: rolls(0.5, 0) }));
    expect(basic.result.records[0]).toMatchObject({ operatorId: BASIC_OPERATORS[0].id, rarity: 1, isNew: false });
  });

  it.each([
    [croissant, 45, 15, 'elite-badge-1'],
    [three, 150, 60, 'module-block'],
  ] as const)('converts copies of $id to potential and grants overflow at max potential', (operator, refund, spark, material) => {
    const banner = { ...allTiers, operatorPoolIds: [operator.id] };
    const save = fundedSave();
    save.ownedOperators[operator.id] = true;
    save.operatorGrowth[operator.id] = { ...createDefaultOperatorGrowth(operator), potential: 4 };
    const pull = success(rollGacha({ banner, save, count: 1, operatorCatalog: [operator], rng: () => 0 }));
    expect(pull.result.records[0]).toMatchObject({ isNew: false, convertedPotential: true, refundedTokens: refund, overflowSparkTokens: 0 });
    expect(pull.nextSave.operatorGrowth[operator.id].potential).toBe(5);
    expect(save.operatorGrowth[operator.id].potential).toBe(4);

    const overflow = success(rollGacha({ banner, save: pull.nextSave, count: 1, operatorCatalog: [operator], rng: () => 0 }));
    expect(overflow.nextSave.operatorGrowth[operator.id].potential).toBe(5);
    expect(overflow.result.records[0]).toMatchObject({ convertedPotential: false, refundedTokens: refund * 2, overflowSparkTokens: spark });
    expect(overflow.result.bonusMaterials).toEqual({ [material]: 1 });
    expect(overflow.nextSave.sparkTokens).toBe(save.sparkTokens + spark);
    expect(overflow.nextSave.materialInventory[material]).toBe(1);
  });

  it('registers mod banners and filters hostile IDs and motifs even when explicitly requested', () => {
    const registry = createDefaultGachaRegistry();
    const hostile = [
      { ...three, id: 'enemy-modded' }, { ...three, id: 'mod:boss-antagonist' },
      { ...three, id: 'mod:can', visual: { ...three.visual, motif: 'can_biscuit' as const } },
    ];
    const banner = {
      ...allTiers, id: 'mod:custom', operatorPoolIds: [three.id, ...hostile.map(({ id }) => id)],
      rateUpOperatorIds: [hostile[0].id], source: 'test-mod',
    };
    const catalog = [three, ...hostile];
    expect(registry.registerBanner(banner)).toBe(true);
    expect(registry.registerBanner({ ...banner, name: 'Conflict' })).toBe(false);
    expect(registry.getBanner(banner.id)).toBe(banner);
    expect(registry.listBanners()).toHaveLength(7);
    expect(registry.listPlayableOperatorsForBanner(banner.id, catalog)).toEqual([three]);
    const result = success(rollGacha({ banner, save: fundedSave(), count: 10, operatorCatalog: catalog, rng: () => 0.99 }));
    expect(result.result.records.every(({ operatorId }) => operatorId === three.id)).toBe(true);
    expect(rollGacha({ banner: { ...banner, operatorPoolIds: [hostile[0].id] }, save: fundedSave(), count: 1, operatorCatalog: catalog }))
      .toMatchObject({ ok: false });
    const history = Array.from({ length: 200 }, (_, index) => ({ ...result.result.records[0], id: `past-${index}` }));
    const next = success(rollGacha({
      banner, save: { ...result.nextSave, gachaHistory: history }, count: 1, operatorCatalog: catalog, rng: () => 0, now: 42,
    }));
    expect(next.nextSave.gachaHistory).toHaveLength(200);
    expect(next.nextSave.gachaHistory[0].id).toBe('past-1');
    expect(next.nextSave.gachaHistory.at(-1)).toEqual(next.result.records[0]);
  });
});

describe('shop', () => {
  it('spends the advertised currency on materials and gifts and enforces the ticket limit', () => {
    const save = fundedSave();
    const gift = SHOP_ITEMS.find(({ id }) => id === 'trust-gift')!;
    const giftPurchase = success(purchaseShopItem(save, gift.id, 2)).nextSave;
    expect(giftPurchase.progressionTokens).toBe(save.progressionTokens - gift.price * 2);
    expect(giftPurchase.materialInventory).toEqual({ 'trust-gift': 2 });

    const badge = SHOP_ITEMS.find(({ id }) => id === 'elite-badge-2')!;
    const badgePurchase = success(purchaseShopItem(giftPurchase, badge.id)).nextSave;
    expect(badgePurchase.sparkTokens).toBe(giftPurchase.sparkTokens - badge.price);
    expect(badgePurchase.materialInventory['elite-badge-2']).toBe(1);
    expect(badgePurchase.progressionTokens).toBe(giftPurchase.progressionTokens);

    expect(purchaseShopItem(badgePurchase, 'shop-unlock-ticket', 4)).toMatchObject({ ok: false });
    const tickets = success(purchaseShopItem(badgePurchase, 'shop-unlock-ticket', 3)).nextSave;
    expect(tickets.gachaUnlockTickets).toBe(4);
    expect(tickets.progressionTokens).toBe(badgePurchase.progressionTokens - 1800);
    writeSaveData(tickets);
    expect(loadSaveData().shopPurchases['shop-unlock-ticket']).toBe(3);
    expect(purchaseShopItem(loadSaveData(), 'shop-unlock-ticket')).toMatchObject({ ok: false });
    for (const quantity of [0, -1, 1.5, Infinity, NaN]) {
      expect(purchaseShopItem(save, gift.id, quantity)).toMatchObject({ ok: false });
    }
    expect(purchaseShopItem(loadSaveData(), gift.id, 1000)).toMatchObject({ ok: false });
    expect(save.materialInventory).toEqual({});
  });

  it('prices ★2 vs ★3 operator potential copies distinctly and handles overflow cleanly', () => {
    const puddingItem = SHOP_ITEMS.find(({ id }) => id === 'op-pudding')!;
    const seraItem = SHOP_ITEMS.find(({ id }) => id === 'op-sera')!;
    expect(puddingItem.price).toBe(90);
    expect(seraItem.price).toBe(180);

    const save = { ...fundedSave(), sparkTokens: 2000 };
    const { nextSave } = success(purchaseShopItem(save, seraOp.id, 7, [seraOp]));
    expect(nextSave.ownedOperators[seraOp.id]).toBe(true);
    expect(nextSave.operatorGrowth[seraOp.id]).toEqual({ ...createDefaultOperatorGrowth(seraOp), potential: 5 });
    expect(nextSave.sparkTokens).toBe(save.sparkTokens - 7 * 180);
    expect(nextSave.progressionTokens).toBe(save.progressionTokens + 5 * 150 + 300);
    expect(nextSave.shopPurchases[seraOp.id]).toBe(7);
    expect(nextSave.materialInventory).toEqual({});
    expect(save.ownedOperators[seraOp.id]).toBeUndefined();
  });
});

describe('save migration', () => {
  it('migrates v3 growth, items, tokens and clears with the six starter operators owned', () => {
    const legacy = {
      saveVersion: 3,
      stageProgress: { legacy: { stars: 3, clears: 2 } },
      progressionTokens: 180,
      materialInventory: { 'exp-sweet': 8 },
      operatorGrowth: { [croissant.id]: { ...createDefaultOperatorGrowth(croissant), level: 5 } },
      voiceLanguage: 'ja',
    };
    storage.set(SAVE_KEY, JSON.stringify(legacy));
    const migrated = loadSaveData();
    expect(migrated).toMatchObject({
      ...legacy, saveVersion: CURRENT_SAVE_VERSION, gachaUnlockTickets: 1, sparkTokens: 0,
      unlockedBannerIds: ['banner-starter', 'banner-standard'], bannerStates: {}, gachaHistory: [],
      customStages: [], clearedChallengeIds: {}, shopPurchases: {},
    });
    expect(migrated.ownedOperators).toEqual({
      ...Object.fromEntries(BASIC_OPERATORS.map(({ id }) => [id, true])),
      'op-croissant': true, 'op-strawberry': true, 'op-macaron': true,
      'op-pudding': true, 'op-blueberry': true, 'op-mint': true,
    });
    writeSaveData(migrated);
    expect(loadSaveData()).toMatchObject(migrated);
    expect(clearSaveData()).toMatchObject({ progressionTokens: 0, stageProgress: {}, voiceLanguage: 'ja' });
  });

  it('grants first-clear rewards once per difficulty and rolls repeat drops deterministically', () => {
    const recruit = { ...croissant, id: 'mod:clear-recruit' };
    const stage: StageDef = {
      ...createEmptyStageTemplate(),
      firstClearRewards: { tokens: 140, unlockTickets: 2, unlocksOperatorId: recruit.id, materials: { 'trust-gift': 2 } },
      repeatRewards: {
        tokens: 40,
        drops: [
          { materialId: 'exp-sweet', chance: 0.5, minCount: 1, maxCount: 3 },
          { materialId: 'exp-sweet', chance: 1, minCount: 1, maxCount: 1 },
          { materialId: 'elite-badge-1', chance: 0.2, minCount: 1, maxCount: 1 },
        ],
      },
    };
    expect(applyStageRewards(stage, 0)).toMatchObject({ firstClear: false, gainedTokens: 0 });
    const first = applyStageRewards(stage, 2, { operatorCatalog: [recruit] });
    expect(first).toMatchObject({
      firstClear: true, gainedTokens: 140, gainedTickets: 2, unlockedOperatorId: recruit.id, gainedMaterials: { 'trust-gift': 2 },
    });
    expect(first.save.operatorGrowth[recruit.id]).toEqual(createDefaultOperatorGrowth(recruit));
    const repeat = applyStageRewards(stage, 3, { rng: rolls(0.2, 0.99, 0.8) });
    expect(repeat).toMatchObject({ firstClear: false, gainedTokens: 40, gainedTickets: 0, gainedMaterials: { 'exp-sweet': 4 } });
    expect(repeat.unlockedOperatorId).toBeUndefined();
    expect(repeat.save.stageProgress[stage.id]).toEqual({ stars: 3, clears: 2 });

    const challenge = applyStageRewards({ ...stage, stageKind: 'challenge' }, 3);
    expect(challenge).toMatchObject({ firstClear: true, gainedTokens: 140, gainedTickets: 2 });
    expect(challenge.unlockedOperatorId).toBeUndefined();
    expect(challenge.save.stageProgress[stage.id]).toEqual({ stars: 3, clears: 2 });
    const challengeRepeat = applyStageRewards(stage, 1, { isChallenge: true, rng: () => 0.99 });
    expect(challengeRepeat).toMatchObject({ firstClear: false, gainedTokens: 40, gainedTickets: 0, gainedMaterials: { 'exp-sweet': 1 } });
    expect(loadSaveData()).toMatchObject({
      progressionTokens: 360, gachaUnlockTickets: 5, clearedChallengeIds: { [stage.id]: true },
      materialInventory: { 'trust-gift': 4, 'exp-sweet': 5 },
    });
  });

  it('grants the base reward on the first clear of a repeat-only stage', () => {
    const stage = { ...createEmptyStageTemplate(), repeatRewards: { tokens: 30, drops: [] } };
    expect(applyStageRewards(stage, 3)).toMatchObject({ firstClear: true, gainedTokens: 30 });
    expect(loadSaveData().progressionTokens).toBe(30);
  });

  it('upserts by ID, preserves other stages and economy state, and deletes persistently', () => {
    writeSaveData(fundedSave());
    const first = createEmptyStageTemplate('custom:first');
    const second = createEmptyStageTemplate('custom:second');
    upsertCustomStageSave(first);
    upsertCustomStageSave(second);
    const revised = { ...first, name: 'Revised Corridor' };
    expect(upsertCustomStageSave(revised).customStages).toEqual([revised, second]);
    expect(loadSaveData().customStages).toEqual([revised, second]);
    expect(deleteCustomStageSave(first.id).customStages).toEqual([second]);
    expect(loadSaveData()).toMatchObject({ customStages: [second], progressionTokens: 10_000 });
  });
});

describe('stage editor', () => {
  it('round-trips a valid template and runs it through BattleEngine', () => {
    const stage = createEmptyStageTemplate();
    expect(stage).toMatchObject({ cols: 10, rows: 6, stageKind: 'custom' });
    expect(validateStageDef(stage, enemyIds)).toEqual({ valid: true, issues: [] });
    const imported = success(importStageJson(exportStageJson(stage), enemyIds));
    expect(imported.stage).toEqual(stage);
    const engine = new BattleEngine(imported.stage, [croissant.id]);
    expect(engine.deployOperator(croissant.id, 2, 3, 'LEFT')).toBeTruthy();
    for (let frame = 0; frame < 44; frame++) engine.step(0.05);
    const snapshot = engine.getSnapshot();
    expect(snapshot.phase).toBe('playing');
    expect(snapshot.enemies[0]?.def.id).toBe(stage.spawns[0].enemyId);
    expect(snapshot.enemies[0]?.x).toBeGreaterThan(0);
  });

  it('reports missing tiles, malformed maps, bad terrain and devices, and blocked ground paths', () => {
    const stage = createEmptyStageTemplate();
    stage.tiles[3][0] = 'ground';
    stage.tiles[3][9] = 'ground';
    stage.terrainTraits = [{ x: -1, y: 0, trait: 'atk_icing' }, { x: 0, y: 0, trait: 'atk_icing' }];
    stage.initialDevices = [
      { id: 'crate', type: 'preset_crate', gridX: 4, gridY: 3, name: 'Crate', description: '' },
      { id: 'bomb', type: 'candy_bomb', gridX: 4, gridY: 3, name: 'Bomb', description: '' },
    ];
    const validation = validateStageDef(stage);
    expect(validation.valid).toBe(false);
    expect(validation.issues.map(({ code }) => code)).toEqual(expect.arrayContaining([
      'MISSING_SPAWN', 'MISSING_GOAL', 'TERRAIN_TRAIT_OUT_OF_BOUNDS',
      'TERRAIN_TRAIT_ON_OBSTACLE', 'DUPLICATE_DEVICE_COORDS', 'ROUTE_BLOCKED',
    ]));
    expect(validation.issues.find(({ code }) => code === 'TERRAIN_TRAIT_ON_OBSTACLE')?.severity).toBe('warning');
    expect(validateStageDef({ ...stage, tiles: stage.tiles.slice(1) }).issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ code: 'INVALID_TILE_GRID' }),
    ]));
    stage.tiles[3][0] = 'wall';
    stage.initialDevices = [];
    expect(validateStageDef(stage).issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ code: 'ROUTE_BLOCKED', coords: { x: 0, y: 3 } }),
    ]));
    stage.routes[0].isAirRoute = true;
    expect(validateStageDef(stage).issues.some(({ code }) => code === 'ROUTE_BLOCKED')).toBe(false);
  });

  it('honors checkpoints, checks spawn references, and rejects malformed JSON and nested values', () => {
    const stage = createEmptyStageTemplate();
    stage.routes[0].checkpoints = [
      { x: 0, y: 3 }, { x: 4, y: 2 }, { x: 9, y: 3 },
    ];
    stage.spawns[0].enemyId = 'enemy-unregistered';
    stage.spawns[0].routeId = 'missing-route';
    expect(validateStageDef(stage, enemyIds).issues.map(({ code }) => code)).toEqual(expect.arrayContaining([
      'ROUTE_BLOCKED', 'UNKNOWN_SPAWN_ENEMY', 'UNKNOWN_SPAWN_ROUTE',
    ]));
    expect(importStageJson('not-json')).toMatchObject({ ok: false, issues: [{ code: 'INVALID_JSON' }] });
    expect(importStageJson('null')).toMatchObject({ ok: false, issues: [{ code: 'INVALID_STAGE' }] });
    expect(importStageJson(JSON.stringify({ ...stage, routes: [null], spawns: [null] }))).toMatchObject({ ok: false });
  });

  it('imports obstacle terrain warnings and rejects malformed battle or reward settings', () => {
    const stage = createEmptyStageTemplate();
    stage.terrainTraits = [{ x: 0, y: 0, trait: 'heal_cream' }];
    const imported = success(importStageJson(exportStageJson(stage)));
    expect(imported.validation).toMatchObject({ valid: true, issues: [{ severity: 'warning' }] });
    const invalid = importStageJson(JSON.stringify({
      ...stage, initialCost: -1, costRegenPerSec: 0,
      repeatRewards: { tokens: 20, drops: [{ materialId: 'exp-sweet', chance: 2, minCount: 1, maxCount: 1 }] },
    }));
    expect(invalid).toMatchObject({
      ok: false,
      issues: expect.arrayContaining([
        expect.objectContaining({ code: 'INVALID_INITIAL_COST' }),
        expect.objectContaining({ code: 'INVALID_COST_REGEN' }),
        expect.objectContaining({ code: 'INVALID_MATERIAL_DROP' }),
      ]),
    });
  });

  it('creates an independent challenge snapshot with battle overrides and the same reward key', () => {
    const stage = createEmptyStageTemplate();
    stage.challengeRule = {
      title: 'Tougher wave', description: 'More enemies approach.', enemyHpMultiplier: 1.5,
      costRegenMultiplier: 0.5, deploymentLimitOverride: 2,
      extraSpawns: [{ ...stage.spawns[0], id: 'extra', count: 1 }],
    };
    const challenge = applyChallengeModifier(stage);
    expect(challenge).toMatchObject({
      id: stage.id, stageKind: 'challenge', code: `${stage.code}-CM`, name: `${stage.name} (Challenge)`,
      costRegenPerSec: 0.5, deploymentLimit: 2,
    });
    expect(challenge.description).toContain('HP ×1.5');
    expect(validateStageDef(challenge, enemyIds).valid).toBe(true);
    const engine = new BattleEngine(challenge, []);
    expect(engine.getSnapshot()).toMatchObject({ deploymentLimit: 2, totalEnemies: 6 });
    challenge.tiles[0][0] = 'ground';
    challenge.spawns[1].count = 2;
    expect(stage.tiles[0][0]).toBe('wall');
    expect(stage.challengeRule.extraSpawns?.[0].count).toBe(1);
    expect(stage.spawns).toHaveLength(1);
  });

  it('validates pure story-only AVG stage nodes and resolves next-stage sequence links cleanly', () => {
    const baseStory: StageDef = {
      ...createEmptyStageTemplate('story-prologue', 'ST-00'),
      isStoryOnly: true,
      storyScriptId: 'ch1-1-1-before',
      routes: [],
      spawns: [],
      tiles: [
        ['wall', 'wall', 'wall', 'wall'],
        ['wall', 'ground', 'ground', 'wall'],
        ['wall', 'wall', 'wall', 'wall'],
      ],
      cols: 4,
      rows: 3,
    };
    expect(isStoryOnlyStage(baseStory)).toBe(true);
    expect(resolveStoryOnlyScriptId(baseStory)).toBe('ch1-1-1-before');
    expect(validateStageDef(baseStory).valid).toBe(true);

    const missingScript = { ...baseStory, storyScriptId: undefined, beforeScriptId: undefined, afterScriptId: undefined };
    expect(validateStageDef(missingScript)).toMatchObject({
      valid: false,
      issues: expect.arrayContaining([expect.objectContaining({ code: 'MISSING_STORY_SCRIPT' })]),
    });

    expect(getNextStageInSequence(CHAPTER1_STAGES[0])?.id).toBe(CHAPTER1_STAGES[1].id);
    // 主线序列已经跨章连起来：1-10 的下一关就是 2-1，第二章末关才是序列终点。
    expect(getNextStageInSequence(CHAPTER1_STAGES[CHAPTER1_STAGES.length - 1])?.id).toBe(CHAPTER2_STAGES[0].id);
    expect(getNextStageInSequence(CHAPTER2_STAGES[0])?.id).toBe(CHAPTER2_STAGES[1].id);
    expect(getNextStageInSequence(CHAPTER2_STAGES[CHAPTER2_STAGES.length - 1])).toBeUndefined();
  });
});

const MATERIAL_TOKEN_VALUE: Record<string, number> = {
  'exp-sweet': 20,
  'exp-sweet-deluxe': 60,
  'skill-book-basic': 30,
  'skill-book-advanced': 75,
  'skill-book-mastery': 150,
  'module-block': 180,
  'elite-badge-1': 200,
  'elite-badge-2': 300,
  'trust-gift': 40,
};

function materialsValue(materials: Record<string, number> = {}): number {
  return Object.entries(materials).reduce(
    (sum, [id, count]) => sum + (MATERIAL_TOKEN_VALUE[id] ?? 0) * count,
    0,
  );
}

function chapterStage(code: string): StageDef {
  const stage = [...CHAPTER1_STAGES, ...CHAPTER2_STAGES].find((entry) => entry.code === code);
  if (!stage) throw new Error(`Missing chapter stage ${code}`);
  return stage;
}

function repeatRewardValue(stage: StageDef): number {
  const repeat = stage.repeatRewards;
  if (!repeat) return 0;
  const drops = repeat.drops.reduce(
    (sum, drop) => sum + drop.chance * ((drop.minCount + drop.maxCount) / 2) * (MATERIAL_TOKEN_VALUE[drop.materialId] ?? 0),
    0,
  );
  return repeat.tokens + drops;
}

function firstClearRewardValue(stage: StageDef): number {
  const first = stage.firstClearRewards;
  if (!first) return 0;
  return first.tokens + materialsValue(first.materials);
}

function endlessByCode(code: string): StageDef {
  const stage = ENDLESS_STAGES.find((entry) => entry.code === code);
  if (!stage) throw new Error(`Missing endless stage ${code}`);
  return stage;
}

describe('endless annihilation stages', () => {
  it('validates all endless stages, references and reward yields between repeat and first-clear value', () => {
    expect(ENDLESS_STAGES).toHaveLength(3);
    const materialIds = new Set(MATERIALS.map(({ id }) => id));
    for (const stage of ENDLESS_STAGES) {
      const validation = validateStageDef(stage, enemyIds);
      expect(validation.valid).toBe(true);
      expect(validation.issues).toEqual([]);
      expect(stage.stageKind).toBe('endless');
      expect(stage.deploymentLimit ?? 0).toBeGreaterThan(8);
      const rule = stage.annihilationRule;
      expect(rule).toBeDefined();
      if (!rule) continue;
      expect(rule.waveTemplates.length).toBeGreaterThan(0);
      expect(rule.killRewardTiers.length).toBeGreaterThan(0);
      const routeIds = new Set(stage.routes.map(({ id }) => id));
      for (const template of rule.waveTemplates) {
        if (template.bossEnemyId) expect(enemyIds.has(template.bossEnemyId)).toBe(true);
        if (template.bossRouteId) expect(routeIds.has(template.bossRouteId)).toBe(true);
        for (const entry of template.entries) {
          expect(enemyIds.has(entry.enemyId)).toBe(true);
          expect(routeIds.has(entry.routeId)).toBe(true);
        }
      }
      let previousMinKills = 0;
      for (const tier of rule.killRewardTiers) {
        expect(tier.minKills).toBeGreaterThan(previousMinKills);
        previousMinKills = tier.minKills;
        for (const materialId of Object.keys(tier.materials ?? {})) {
          expect(materialIds.has(materialId)).toBe(true);
        }
      }
      if (rule.mode === 'multi_wave' && rule.maxWaves) {
        let total = stage.spawns.reduce((sum, s) => sum + s.count, 0);
        for (let w = 2; w <= rule.maxWaves; w++) {
          const tpl = rule.waveTemplates[(w - 2) % rule.waveTemplates.length];
          total += tpl.entries.reduce((sum, e) => sum + e.count, 0);
          if (tpl.bossEveryNWaves && tpl.bossEnemyId && w % tpl.bossEveryNWaves === 0) total += 1;
        }
        expect(total).toBeGreaterThanOrEqual(rule.killRewardTiers.at(-1)!.minKills);
      }
    }

    const assertYieldBetween = (code: string, mainStages: string[]) => {
      const rule = endlessByCode(code).annihilationRule!;
      const stages = mainStages.map(chapterStage);
      const maxRepeat = Math.max(...stages.map(repeatRewardValue));
      const minFirstClear = Math.min(...stages.map(firstClearRewardValue));
      for (const tier of rule.killRewardTiers) {
        const rewardValue = tier.tokens + materialsValue(tier.materials);
        expect(rewardValue, `${code} @ ${tier.minKills}`).toBeGreaterThan(maxRepeat);
        expect(rewardValue, `${code} @ ${tier.minKills}`).toBeLessThan(minFirstClear);
      }
    };

    assertYieldBetween('AN-01', ['1-1', '1-2', '1-3', '2-1', '2-2', '2-3']);
    assertYieldBetween('AN-02', ['1-4', '1-5', '1-6', '1-7', '1-8', '2-4', '2-7']);
    assertYieldBetween('AN-03', ['1-9', '1-10', '2-5', '2-6', '2-8', '2-9', '2-10']);

    for (const stage of [...CHAPTER1_STAGES, ...CHAPTER2_STAGES]) {
      for (const drop of stage.repeatRewards?.drops ?? []) {
        expect(drop.chance, stage.code).toBeLessThanOrEqual(0.35);
        expect(MATERIALS.find(({ id }) => id === drop.materialId)?.category, stage.code).not.toBe('monster_drop');
      }
    }
  });

  it('settles defeat rewards strictly from defeated enemies and persists annihilation records', () => {
    const stage = endlessByCode('AN-02');
    const rule = stage.annihilationRule!;
    const empty = resolveAnnihilationTierSummary(rule, 0);
    expect(empty).toEqual({ reachedTier: undefined, nextTier: rule.killRewardTiers[0], tokens: 0, materials: {} });

    const defeat = applyAnnihilationRewards(stage, {
      phase: 'defeat',
      defeatedEnemies: 95,
      leakedEnemies: 999,
      reachedWave: 9,
    });
    expect(defeat).toMatchObject({
      gainedTokens: 125,
      gainedMaterials: { 'skill-book-basic': 1, 'skill-book-advanced': 2 },
      isNewRecord: true,
      bestKills: 95,
      bestWave: 9,
    });
    expect(defeat.reachedTier?.minKills).toBe(90);
    expect(defeat.nextTier?.minKills).toBe(130);
    expect(defeat.save.progressionTokens).toBe(125);
    expect(defeat.save.annihilationRecords[stage.id]).toEqual({ bestKills: 95, bestWave: 9, runs: 1, clears: 0 });
    expect(loadSaveData().annihilationRecords[stage.id]).toEqual({ bestKills: 95, bestWave: 9, runs: 1, clears: 0 });

    const victory = applyAnnihilationRewards(stage, {
      phase: 'victory',
      defeatedEnemies: 60,
      leakedEnemies: 999,
      reachedWave: 6,
    });
    expect(victory).toMatchObject({
      gainedTokens: 95,
      gainedMaterials: { 'skill-book-basic': 2, 'skill-book-advanced': 1 },
      isNewRecord: false,
      bestKills: 95,
      bestWave: 9,
    });
    expect(victory.save.annihilationRecords[stage.id]).toEqual({ bestKills: 95, bestWave: 9, runs: 2, clears: 1 });
    expect(loadSaveData()).toMatchObject({
      progressionTokens: 220,
      materialInventory: { 'skill-book-basic': 3, 'skill-book-advanced': 3 },
      annihilationRecords: { [stage.id]: { bestKills: 95, bestWave: 9, runs: 2, clears: 1 } },
    });
  });
});
