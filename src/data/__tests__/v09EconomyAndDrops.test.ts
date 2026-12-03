import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BattleEngine } from '../../core/BattleEngine';
import { CHAPTER1_STAGES } from '../chapter1Stages';
import { CHAPTER2_STAGES } from '../chapter2Stages';
import { ENDLESS_STAGES } from '../endlessStages';
import { ENEMIES } from '../enemies';
import { MATERIALS, getMaterial, resolveEnemyDrops } from '../materials';
import { OPERATOR_MAP } from '../operators';
import {
  canAffordGrowthCost,
  createDefaultOperatorGrowth,
  getLevelCap,
  getLevelUpGrowthCost,
  getMasteryGrowthCost,
  getModuleGrowthCost,
  getPromoteGrowthCost,
  getSkillRankGrowthCost,
  performLevelUp,
  performModuleUpgrade,
  performPromote,
  performSkillMastery,
  performSkillRankUp,
} from '../progression';
import {
  CURRENT_SAVE_VERSION,
  applyAnnihilationRewards,
  applyStageRewards,
  loadSaveData,
  migrateSaveData,
  rollEnemyKillDrops,
  writeSaveData,
  type GameSaveData,
} from '../saveStore';
import { SHOP_ITEMS, purchaseShopItem, resolveShopItemQuota } from '../shop';
import { createEmptyStageTemplate } from '../stageEditor';
import type { GrowthCostSpec, StageDef } from '../types';

let storage: Map<string, string>;

beforeEach(() => {
  storage = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function seqRng(values: number[]): () => number {
  let idx = 0;
  return () => {
    const val = values[idx % values.length];
    idx += 1;
    return val;
  };
}

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function countStageEnemies(stage: StageDef): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const spawn of stage.spawns) {
    counts[spawn.enemyId] = (counts[spawn.enemyId] ?? 0) + spawn.count;
  }
  return counts;
}

const TOKEN_SHOP_ID_OVERRIDES: Record<string, string> = {
  'elite-badge-2': 'shop-elite-badge-2-token',
  'module-block-refined': 'shop-module-block-refined-token',
};

function topUpCostViaShop(initialSave: GameSaveData, cost: GrowthCostSpec): GameSaveData {
  let save = initialSave;
  for (const [materialId, needed] of Object.entries(cost.materials)) {
    const owned = save.materialInventory[materialId] ?? 0;
    const missing = needed - owned;
    if (missing <= 0) continue;
    const shopId = TOKEN_SHOP_ID_OVERRIDES[materialId] ?? materialId;
    const result = purchaseShopItem(save, shopId, missing);
    if (!result.ok) {
      throw new Error(`商店兜底补齐 ${materialId} × ${missing}（shopId=${shopId}）失败：${result.reason}`);
    }
    save = result.nextSave;
  }
  return save;
}

describe('V0.9 M3 · 类 RPG 分阶讨伐掉落与引擎击杀明细', () => {
  it('注册全部 23 种素材（12 基础 + 11 分阶讨伐掉落），并为全部 22 名敌人提供默认掉落', () => {
    expect(MATERIALS).toHaveLength(23);
    const monsterDrops = MATERIALS.filter((m) => m.category === 'monster_drop');
    expect(monsterDrops).toHaveLength(11);
    for (const family of ['sugar', 'caramel', 'tinplate', 'spice', 'frost'] as const) {
      const group = monsterDrops.filter((m) => m.dropFamily === family);
      expect(group.some((m) => m.dropTier === 'base')).toBe(true);
      expect(group.some((m) => m.dropTier === 'refined')).toBe(true);
    }
    expect(getMaterial('drop-boss-core')?.dropTier).toBe('boss');

    expect(ENEMIES).toHaveLength(22);
    for (const enemy of ENEMIES) {
      const drops = resolveEnemyDrops(enemy);
      expect(drops.length, `${enemy.id} 缺少讨伐掉落配置`).toBeGreaterThan(0);
      for (const d of drops) {
        expect(getMaterial(d.materialId)?.category).toBe('monster_drop');
      }
    }
  });

  it('BattleEngine 在 BattleSnapshot.defeatedByEnemyId 中准确记录真实击杀敌种计数', () => {
    const stage: StageDef = {
      ...createEmptyStageTemplate(),
      cols: 6,
      rows: 3,
      initialCost: 99,
      tiles: [
        ['wall', 'high', 'high', 'high', 'high', 'wall'],
        ['spawn', 'ground', 'ground', 'ground', 'ground', 'goal'],
        ['wall', 'high', 'high', 'high', 'high', 'wall'],
      ],
      routes: [{
        id: 'r1',
        label: '主路',
        isAirRoute: false,
        waypoints: [{ x: 0, y: 1 }, { x: 5, y: 1 }],
      }],
      spawns: [
        { id: 's1', enemyId: 'enemy-gingerbread', routeId: 'r1', startTime: 0.1, count: 2, interval: 0.4 },
        { id: 's2', enemyId: 'enemy-can-biscuit', routeId: 'r1', startTime: 0.3, count: 1, interval: 0.5 },
      ],
    };
    const engine = new BattleEngine(stage, ['op-cayenne', 'op-blueberry']);
    engine.deployOperator('op-cayenne', 3, 1, 'LEFT');
    engine.deployOperator('op-blueberry', 2, 0, 'DOWN');
    for (let i = 0; i < 600 && engine.getSnapshot().phase === 'playing'; i += 1) {
      engine.step(0.05);
      engine.consumeEvents();
    }
    const snap = engine.getSnapshot();
    expect(snap.phase).toBe('victory');
    expect(snap.defeatedEnemies).toBe(3);
    expect(snap.defeatedByEnemyId).toEqual({
      'enemy-gingerbread': 2,
      'enemy-can-biscuit': 1,
    });
  });

  it('rollEnemyKillDrops 按每只敌军逐个独立伯努利掷骰（非杀多提高概率），并与结算系统融合', () => {
    // 6 只姜饼卒（每只 30%），前 6 次掷骰里命中 2 次、落空 4 次 -> 恰好掉 2 个；全部落空则 0 个
    const hit2 = rollEnemyKillDrops(
      { 'enemy-gingerbread': 6 },
      seqRng([0.1, 0.85, 0.25, 0.6, 0.99, 0.45]),
    );
    expect(hit2).toEqual({ 'drop-sugar-crystal': 2 });

    const missAll = rollEnemyKillDrops({ 'enemy-gingerbread': 6 }, () => 0.99);
    expect(missAll).toEqual({});

    const stage: StageDef = {
      ...createEmptyStageTemplate(),
      id: 'stage-drop-test',
      firstClearRewards: { tokens: 100, materials: { 'exp-sweet': 2 } },
      repeatRewards: { tokens: 40, drops: [] },
    };
    const clearRes = applyStageRewards(stage, 3, {
      rng: seqRng([0.1, 0.8, 0.2]),
      defeatedByEnemyId: { 'enemy-boss-canele': 1 }, // boss-core (0.9) + frost-marrow (0.75)
    });
    expect(clearRes.enemyDropMaterials).toEqual({ 'drop-boss-core': 1 });
    expect(clearRes.gainedMaterials).toEqual({ 'exp-sweet': 2, 'drop-boss-core': 1 });

    const annihRes = applyAnnihilationRewards(
      {
        ...stage,
        id: 'endless-drop-test',
        stageKind: 'endless',
        annihilationRule: {
          difficultyTier: 1,
          difficultyLabel: 'I',
          resourceFocus: ['currency'],
          mode: 'multi_wave',
          wavePrepIntervalSec: 4,
          waveTemplates: [],
          killRewardTiers: [{ minKills: 1, label: '一档', tokens: 50, materials: { 'skill-book-basic': 1 } }],
          escalation: { hpPctPerWave: 0, atkPctPerWave: 0, defPctPerWave: 0, moveSpeedPctPerWave: 0, maxScale: 1 },
        },
      },
      {
        phase: 'defeat',
        defeatedEnemies: 5,
        leakedEnemies: 1,
        reachedWave: 2,
        defeatedByEnemyId: { 'enemy-can-biscuit': 4 },
      },
      { rng: seqRng([0.1, 0.2, 0.8, 0.1]) },
    );
    expect(annihRes.enemyDropMaterials).toEqual({ 'drop-tinplate-seal': 3 });
    expect(annihRes.gainedMaterials).toEqual({ 'skill-book-basic': 1, 'drop-tinplate-seal': 3 });
  });
});

describe('V0.9 M3 · 三元养成消耗、主线里程碑高门槛商店与 v7→v8 无损迁移', () => {
  it('校验普通升阶、技能 4→7、专精、模组的三元配方（代币 + 基础素材 + 分阶讨伐掉落）', () => {
    const caster = OPERATOR_MAP['op-blueberry']; // 2★ 炼味师
    const e0Cost = getPromoteGrowthCost({ ...createDefaultOperatorGrowth(caster), elite: 0 }, caster)!;
    const e1Cost = getPromoteGrowthCost({ ...createDefaultOperatorGrowth(caster), elite: 1 }, caster)!;
    expect(e0Cost).toEqual({ tokens: 100, materials: { 'elite-badge-1': 1, 'drop-sugar-crystal': 3 } });
    expect(e1Cost).toEqual({
      tokens: 240,
      materials: { 'elite-badge-2': 1, 'drop-sugar-prism': 3, 'drop-boss-core': 1 },
    });

    expect(getLevelUpGrowthCost({ ...createDefaultOperatorGrowth(caster), elite: 0 }, 2)).toEqual({
      tokens: 10,
      materials: { 'exp-sweet': 2 },
    });
    expect(getSkillRankGrowthCost(4, caster)).toEqual({
      tokens: 45,
      materials: { 'skill-book-advanced': 1, 'drop-sugar-crystal': 1 },
    });
    expect(getMasteryGrowthCost(1, caster)).toEqual({
      tokens: 180,
      materials: { 'skill-book-mastery': 2, 'drop-sugar-prism': 3, 'drop-boss-core': 1 },
    });
    expect(getModuleGrowthCost(0, caster)).toEqual({
      tokens: 120,
      materials: { 'module-block': 1, 'drop-frost-shard': 3 },
    });

    // 缺少代币或缺少怪物掉落均必须失败，不能错误扣费
    const base = loadSaveData();
    const ownSave = {
      ...base,
      ownedOperators: { ...base.ownedOperators, [caster.id]: true },
      operatorGrowth: {
        ...base.operatorGrowth,
        [caster.id]: { ...createDefaultOperatorGrowth(caster), elite: 0 as const, level: 45 },
      },
    };
    const noTokens = {
      ...ownSave,
      progressionTokens: 20,
      materialInventory: { 'elite-badge-1': 1, 'drop-sugar-crystal': 3 },
    };
    expect(performPromote(noTokens, caster)).toEqual({ ok: false, reason: '甜点代币不足' });

    const funded = {
      ...noTokens,
      progressionTokens: 500,
      materialInventory: {
        'elite-badge-1': 2,
        'drop-sugar-crystal': 5,
        'skill-book-basic': 3,
        'skill-book-advanced': 1,
        'exp-sweet': 5,
        'module-block': 1,
        'drop-frost-shard': 3,
        'skill-book-mastery': 2,
        'drop-sugar-prism': 4,
        'drop-boss-core': 2,
        'elite-badge-2': 1,
      },
    };
    expect(canAffordGrowthCost(funded, e0Cost)).toBe(true);
    const p1 = performPromote(funded, caster);
    expect(p1.ok).toBe(true);
    if (p1.ok) {
      expect(p1.nextSave.progressionTokens).toBe(400);
      expect(p1.nextSave.materialInventory['drop-sugar-crystal']).toBe(2);
      const r1 = performSkillRankUp(p1.nextSave, caster, 0);
      expect(r1.ok).toBe(true);
    }

    // 验证级升级与模组/专精扣费路径
    const lvOk = performLevelUp({ ...funded, operatorGrowth: { ...funded.operatorGrowth, [caster.id]: createDefaultOperatorGrowth(caster) } }, caster, 2);
    expect(lvOk.ok).toBe(true);
    const e2Ready = {
      ...funded,
      operatorGrowth: {
        ...funded.operatorGrowth,
        [caster.id]: { ...createDefaultOperatorGrowth(caster), elite: 2 as const, level: 70, skillLevels: [7, 7], masteries: [1, 0], moduleLevel: 0 },
      },
    };
    expect(performModuleUpgrade(e2Ready, caster).ok).toBe(true);
    expect(performSkillMastery(e2Ready, caster, 0).ok).toBe(true);
  });

  it('商店基础消耗不设限购，高阶/讨伐素材默认锁定并随主线通关解锁扩容，且补齐第二章干员', () => {
    const freshSave = { ...loadSaveData(), progressionTokens: 50_000, sparkTokens: 5000 };

    // 基础素材与好感礼盒无限购
    for (const id of ['exp-sweet', 'exp-sweet-deluxe', 'skill-book-basic', 'trust-gift', 'trust-gift-deluxe']) {
      const item = SHOP_ITEMS.find((entry) => entry.id === id)!;
      expect(resolveShopItemQuota(item, freshSave).hasLimit).toBe(false);
    }
    const bulkBasic = purchaseShopItem(freshSave, 'exp-sweet', 30);
    expect(bulkBasic.ok).toBe(true);

    // 高阶素材与顶阶核心在开局时锁定（必须先打通 1-10）
    const bossCoreItem = SHOP_ITEMS.find((entry) => entry.id === 'drop-boss-core')!;
    const e2TokenItem = SHOP_ITEMS.find((entry) => entry.id === 'shop-elite-badge-2-token')!;
    expect(bossCoreItem.price).toBeGreaterThanOrEqual(700);
    expect(e2TokenItem.price).toBeGreaterThanOrEqual(500);
    expect(resolveShopItemQuota(bossCoreItem, freshSave)).toMatchObject({ isLocked: true, remaining: 0 });
    expect(purchaseShopItem(freshSave, 'drop-boss-core', 1).ok).toBe(false);

    // 通关 1-10 后解锁第 1 档额度（1 个），买完后不能超买；通关 2-5 后再扩容 +2
    const after110 = {
      ...freshSave,
      stageProgress: { 'stage-1-10': { stars: 3, clears: 1 } },
    };
    expect(resolveShopItemQuota(bossCoreItem, after110)).toMatchObject({ isLocked: false, maxQuota: 1, remaining: 1 });
    const boughtOne = purchaseShopItem(after110, 'drop-boss-core', 1);
    expect(boughtOne.ok).toBe(true);
    if (boughtOne.ok) {
      expect(purchaseShopItem(boughtOne.nextSave, 'drop-boss-core', 1).ok).toBe(false);
      const after25 = {
        ...boughtOne.nextSave,
        stageProgress: { ...boughtOne.nextSave.stageProgress, 'stage-2-5': { stars: 3, clears: 1 } },
      };
      expect(resolveShopItemQuota(bossCoreItem, after25)).toMatchObject({ isLocked: false, maxQuota: 3, remaining: 2 });
    }

    // 第二章 5 名干员均已在晶核区上架
    for (const opId of ['op-anise', 'op-ginger', 'op-cassia', 'op-cumin', 'op-misha']) {
      expect(SHOP_ITEMS.some((entry) => entry.id === opId && entry.currency === 'sparkTokens')).toBe(true);
    }
  });

  it('将 v7 老存档无损迁移至 v8，完整保留旧版养成、代币、库存与剧情档案', () => {
    const legacyV7 = {
      saveVersion: 7,
      progressionTokens: 880,
      sparkTokens: 45,
      materialInventory: { 'exp-sweet': 12, 'elite-badge-1': 3 },
      stageProgress: { 'stage-1-5': { stars: 3, clears: 4 } },
      theaterArchive: { 'ch1-1-1-before': { unlockedAt: 100, completedCount: 2, lastViewedAt: 200 } },
      shopPurchases: { 'shop-unlock-ticket': 1 },
    };
    const migrated = migrateSaveData(legacyV7);
    expect(migrated.saveVersion).toBe(CURRENT_SAVE_VERSION);
    expect(CURRENT_SAVE_VERSION).toBe(8);
    expect(migrated.progressionTokens).toBe(880);
    expect(migrated.materialInventory).toEqual({ 'exp-sweet': 12, 'elite-badge-1': 3 });
    expect(migrated.stageProgress['stage-1-5']).toEqual({ stars: 3, clears: 4 });
    expect(migrated.theaterArchive['ch1-1-1-before'].completedCount).toBe(2);
    expect(migrated.shopPurchases['shop-unlock-ticket']).toBe(1);
  });

  it('全 11 种讨伐掉落接入正式 WebP 图标，且从零开荒第 1–2 章与剿灭可无卡死完成精一→精二→模组养成闭环', () => {
    const monsterDrops = MATERIALS.filter((m) => m.category === 'monster_drop');
    expect(monsterDrops).toHaveLength(11);
    for (const mat of monsterDrops) {
      expect(mat.iconUrl, `${mat.id} 缺少 iconUrl`).toMatch(/\/ui\/materials\/drop-.*\.webp$/);
    }

    const croissant = OPERATOR_MAP['op-croissant'];
    const rng = createSeededRng(0x20260909);
    const an01 = ENDLESS_STAGES.find((stage) => stage.code === 'AN-01')!;
    const an02 = ENDLESS_STAGES.find((stage) => stage.code === 'AN-02')!;
    const an03 = ENDLESS_STAGES.find((stage) => stage.code === 'AN-03')!;

    // 1. 零存档开局：通关第 1 章 1-1 ~ 1-10，并各打 2 轮 AN-01（85 杀）与 AN-02（90 杀）
    writeSaveData(loadSaveData());
    for (const stage of CHAPTER1_STAGES) {
      applyStageRewards(stage, 3, { rng, defeatedByEnemyId: countStageEnemies(stage) });
    }
    for (let i = 0; i < 2; i += 1) {
      applyAnnihilationRewards(
        an01,
        {
          phase: 'victory',
          defeatedEnemies: 85,
          leakedEnemies: 0,
          reachedWave: 6,
          defeatedByEnemyId: { 'enemy-gingerbread': 35, 'enemy-marshmallow-puff': 25, 'enemy-can-hotpot': 25 },
        },
        { rng },
      );
      applyAnnihilationRewards(
        an02,
        {
          phase: 'defeat',
          defeatedEnemies: 90,
          leakedEnemies: 5,
          reachedWave: 8,
          defeatedByEnemyId: {
            'enemy-knight': 18,
            'enemy-can-surstromming': 36,
            'enemy-can-biscuit': 35,
            'enemy-boss-ringpull': 1,
          },
        },
        { rng },
      );
    }

    let save = loadSaveData();
    const e0Cap = getLevelCap(croissant, 0);
    const e0LvCost = getLevelUpGrowthCost(save.operatorGrowth[croissant.id], e0Cap - 1);
    save = topUpCostViaShop(save, e0LvCost);
    const lvE0Res = performLevelUp(save, croissant, e0Cap - 1);
    expect(lvE0Res.ok).toBe(true);
    if (!lvE0Res.ok) return;
    save = lvE0Res.nextSave;

    const p1Cost = getPromoteGrowthCost(save.operatorGrowth[croissant.id], croissant)!;
    save = topUpCostViaShop(save, p1Cost);
    const p1Res = performPromote(save, croissant);
    expect(p1Res.ok).toBe(true);
    if (!p1Res.ok) return;
    save = p1Res.nextSave;

    for (let rank = 1; rank < 5; rank += 1) {
      const rankCost = getSkillRankGrowthCost(rank, croissant);
      save = topUpCostViaShop(save, rankCost);
      const rRes = performSkillRankUp(save, croissant, 0);
      expect(rRes.ok).toBe(true);
      if (!rRes.ok) return;
      save = rRes.nextSave;
    }

    expect(save.operatorGrowth[croissant.id].elite).toBe(1);
    expect(save.operatorGrowth[croissant.id].skillLevels[0]).toBe(5);
    expect(save.progressionTokens).toBeGreaterThanOrEqual(0);
    writeSaveData(save);

    // 2. 推进第 2 章 2-1 ~ 2-10，并完成 2 轮 AN-03（120 杀，双首领各击杀 1 次）
    for (const stage of CHAPTER2_STAGES) {
      applyStageRewards(stage, 3, { rng, defeatedByEnemyId: countStageEnemies(stage) });
    }
    for (let i = 0; i < 2; i += 1) {
      applyAnnihilationRewards(
        an03,
        {
          phase: 'defeat',
          defeatedEnemies: 120,
          leakedEnemies: 5,
          reachedWave: 18,
          defeatedByEnemyId: {
            'enemy-can-biscuit': 24,
            'enemy-gingerbread': 24,
            'enemy-drone': 26,
            'enemy-can-hotpot': 12,
            'enemy-can-surstromming': 18,
            'enemy-colossus-mille': 7,
            'enemy-frost-royal': 7,
            'enemy-boss-ringpull': 1,
            'enemy-boss-canele': 1,
          },
        },
        { rng },
      );
    }

    save = loadSaveData();
    const bossCoreItem = SHOP_ITEMS.find((item) => item.id === 'drop-boss-core')!;
    expect(resolveShopItemQuota(bossCoreItem, save).maxQuota).toBe(6);

    const e1Cap = getLevelCap(croissant, 1);
    const e1LvCost = getLevelUpGrowthCost(save.operatorGrowth[croissant.id], e1Cap - 1);
    save = topUpCostViaShop(save, e1LvCost);
    const lvE1Res = performLevelUp(save, croissant, e1Cap - 1);
    expect(lvE1Res.ok).toBe(true);
    if (!lvE1Res.ok) return;
    save = lvE1Res.nextSave;

    const p2Cost = getPromoteGrowthCost(save.operatorGrowth[croissant.id], croissant)!;
    save = topUpCostViaShop(save, p2Cost);
    const p2Res = performPromote(save, croissant);
    expect(p2Res.ok).toBe(true);
    if (!p2Res.ok) return;
    save = p2Res.nextSave;

    const modCost = getModuleGrowthCost(save.operatorGrowth[croissant.id].moduleLevel, croissant);
    save = topUpCostViaShop(save, modCost);
    const modRes = performModuleUpgrade(save, croissant);
    expect(modRes.ok).toBe(true);
    if (!modRes.ok) return;
    save = modRes.nextSave;

    expect(save.operatorGrowth[croissant.id].elite).toBe(2);
    expect(save.operatorGrowth[croissant.id].moduleLevel).toBe(1);
    expect(save.progressionTokens).toBeGreaterThanOrEqual(0);
  });
});
