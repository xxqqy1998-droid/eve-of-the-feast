import { afterEach, describe, expect, it, vi } from 'vitest';
import { BattleEngine } from '../../core/BattleEngine';
import { computeOperatorStats } from '../../core/StatPipeline';
import { ARCHETYPES, BASE_CLASSES, getArchetype, getArchetypesByBaseClass, getBaseClass } from '../archetypes';
import { createContentRegistry, defaultContentRegistry } from '../contentRegistry';
import { ROLE_FULL_LABELS, ROLE_SHORT_LABELS } from '../labels';
import { getMaterial, getMaterialsByRank, MATERIALS } from '../materials';
import { OPERATORS, OPERATOR_MAP } from '../operators';
import {
  buildBattleSquadMember,
  buildGrowthModifiers,
  createDefaultOperatorGrowth,
  equipSkills,
  gainTrust,
  getLevelCap,
  getMaxAffordableLevelDelta,
  getMaxSkillSlotsForOperator,
  getOperatorEliteMax,
  getOperatorRarity,
  getUnlockedSkillCount,
  getUnlockedTalents,
  giveTrustGift,
  isSkillUnlockedForElite,
  levelUpOperator,
  performEquipSkills,
  performLevelUp,
  performModuleUpgrade,
  performPromote,
  performSkillMastery,
  performSkillRankUp,
  performTrustGift,
  promoteOperator,
  rankUpSkill,
  scaleSkill,
  upgradeMastery,
  upgradeModule,
} from '../progression';
import { clearSaveData, CURRENT_SAVE_VERSION, type GameSaveData, loadSaveData, writeSaveData } from '../saveStore';
import { SANDBOX_STAGE, STAGES } from '../stages';
import { applyModuleToSkill, type OperatorModuleDef } from '../operatorModules';
import { formatSkillDescription } from '../skillDescription';
import type { OperatorRole, SkillDef } from '../types';

const croissant = OPERATOR_MAP['op-croissant'];

describe('content registry', () => {
  it('uses the culinary class and archetype names', () => {
    expect(BASE_CLASSES.map(({ id, name, englishName }) => [id, name, englishName])).toEqual([
      ['vanguard', '侍者', 'Server'],
      ['guard', '主刀手', 'Blade'],
      ['defender', '铁厨', 'Ironchef'],
      ['sniper', '食猎手', 'Hunter'],
      ['caster', '炼味师', 'Alchemist'],
      ['medic', '食疗师', 'Restorer'],
      ['supporter', '调味师', 'Seasoner'],
      ['specialist', '游厨', 'Rogue'],
    ]);
    for (const { id, name, englishName } of BASE_CLASSES) {
      const role = id as OperatorRole;
      expect(ROLE_SHORT_LABELS[role]).toBe(name);
      expect(ROLE_FULL_LABELS[role]).toBe(`${name} · ${englishName.toUpperCase()}`);
    }
    expect(ARCHETYPES.map(({ id, name }) => [id, name])).toEqual([
      ['vanguard-pioneer', '传菜侍者'],
      ['vanguard-flagbearer', '摇铃侍者'],
      ['vanguard-charger', '催单侍者'],
      ['medic-single', '润色食疗师'],
      ['medic-aoe', '熏香食疗师'],
      ['sniper-marksman', '连签猎手'],
      ['guard-lord', '片切手'],
      ['guard-duelist', '剔骨手'],
      ['defender-protector', '铸锅卫'],
      ['caster-splash', '漫香炼味师'],
      ['supporter-decelerator', '勾芡调味师'],
      ['specialist-pusher', '颠勺游厨'],
      ['specialist-puller', '捞网游厨'],
      ['specialist-executor', '急送外烩'],
    ]);
    expect(getArchetypesByBaseClass('specialist').map(({ id }) => id)).toEqual([
      'specialist-pusher', 'specialist-puller', 'specialist-executor',
    ]);
  });

  it('links built-in operators to archetypes and base classes', () => {
    for (const archetype of ARCHETYPES) {
      expect(getBaseClass(archetype.baseClassId)).toBeDefined();
    }
    for (const operator of OPERATORS) {
      const archetype = getArchetype(operator.archetypeId!);
      expect(archetype?.baseClassId).toBe(operator.role);
      expect(archetype?.deployType).toBe(operator.deployType);
      expect(operator.codename).toBe(operator.codename.toUpperCase());
      expect(operator.title).toMatch(new RegExp(` · ${archetype!.name}$`));
      expect(operator.eliteMax).toBe(operator.rarity === 1 ? 1 : 2);
      expect(operator.growth?.hpPerLevel).toBeGreaterThan(0);
      expect(defaultContentRegistry.getOperator(operator.id)).toBe(operator);
      expect(defaultContentRegistry.getOperatorsByRole(operator.role)).toContain(operator);
      expect(defaultContentRegistry.getOperatorsByArchetype(archetype!.id)).toContain(operator);
    }
    expect(defaultContentRegistry.list('stage')).toEqual(STAGES);
    expect(defaultContentRegistry.list('material')).toEqual(MATERIALS);
    for (const rank of [1, 2, 3, 4] as const) {
      expect(getMaterialsByRank(rank).length).toBeGreaterThan(0);
    }
  });

  it('gives every built-in operator the skills, talents and growth cap for their rarity', () => {
    const oneStars = OPERATORS.filter(({ rarity }) => rarity === 1);
    expect(Array.from(new Set(oneStars.map(({ role }) => role))).sort()).toEqual(BASE_CLASSES.map(({ id }) => id).sort());

    for (const operator of OPERATORS) {
      const rarity = getOperatorRarity(operator);
      const eliteMax = getOperatorEliteMax(operator);
      expect(operator.skills).toHaveLength(rarity);
      expect(operator.talents?.map(({ unlockElite }) => unlockElite)).toEqual(rarity === 3 ? [0, 2] : [1]);
      expect(getLevelCap(operator, eliteMax)).toBe(rarity === 1 ? 60 : rarity === 2 ? 70 : 90);
      expect(getUnlockedSkillCount(0, undefined, operator)).toBe(1);
      expect(getUnlockedSkillCount(1, undefined, operator)).toBe(Math.min(rarity, 2));
      expect(getUnlockedSkillCount(eliteMax, undefined, operator)).toBe(rarity);
      expect(getUnlockedTalents(operator, eliteMax)).toHaveLength(rarity === 3 ? 2 : 1);
    }
  });

  it('registers mod metadata and records conflicts without replacing registrants', () => {
    const registry = createContentRegistry();
    const baseClass = { ...getBaseClass('specialist')!, id: 'test-mod:trickster' };
    const archetype = { ...getArchetype('specialist-pusher')!, id: 'test-mod:push', baseClassId: baseClass.id };
    const operator = { ...croissant, id: 'test-mod:croissant', archetypeId: archetype.id };
    const stage = { ...SANDBOX_STAGE, id: 'test-mod:stage' };
    const material = { ...getMaterial('trust-gift')!, id: 'test-mod:gift' };

    expect(() => registry.registerArchetype(archetype, 'test-mod')).toThrow(/Unknown base class/);
    expect(registry.registerBaseClass(baseClass, 'test-mod')).toBe(true);
    expect(registry.registerArchetype(archetype, 'test-mod')).toBe(true);
    expect(registry.registerOperator(operator, 'test-mod')).toBe(true);
    expect(registry.registerStage(stage, 'test-mod')).toBe(true);
    expect(registry.registerMaterial(material, 'test-mod')).toBe(true);
    expect(registry.getBaseClass(baseClass.id)).toBe(baseClass);
    expect(registry.getArchetype(archetype.id)).toBe(archetype);
    expect(registry.getOperatorsByRole(baseClass.id)).toEqual([operator]);
    expect(registry.getOperatorsByArchetype(archetype.id)).toEqual([operator]);
    expect(registry.getStage(stage.id)).toBe(stage);
    expect(registry.getMaterial(material.id)).toBe(material);
    expect(defaultContentRegistry.getOperator(operator.id)).toBeUndefined();

    expect(registry.registerOperator({ ...operator, id: croissant.id }, 'test-mod')).toBe(false);
    expect(registry.getOperator(croissant.id)).toBe(croissant);
    expect(registry.listConflicts()).toEqual([{
      kind: 'operator', id: croissant.id, registeredSource: 'builtin', attemptedSource: 'test-mod',
    }]);
  });
});

describe('operator progression', () => {
  it('enforces 1-3 star rarity tiers, level caps, talents, skill unlocks, mastery, module, and trust limits', () => {
    const basicOneStar = { ...croissant, id: 'op-test-1star', rarity: 1 as const, eliteMax: undefined, growth: undefined };
    expect(getOperatorEliteMax(basicOneStar)).toBe(1);
    expect([0, 1].map((e) => getLevelCap(basicOneStar, e as 0 | 1))).toEqual([40, 60]);
    expect(getMaxSkillSlotsForOperator(basicOneStar)).toBe(1);

    const e0 = createDefaultOperatorGrowth(croissant);
    expect([0, 1, 2].map((elite) => getLevelCap(croissant, elite as 0 | 1 | 2))).toEqual([45, 60, 70]);
    expect(getMaxSkillSlotsForOperator(croissant)).toBe(2);
    expect(levelUpOperator(croissant, e0, 45)).toBeNull();
    expect(levelUpOperator(croissant, e0, 1.5)).toBeNull();
    expect(promoteOperator(croissant, e0)).toBeNull();
    expect(upgradeMastery(croissant, e0, 0)).toBeNull();
    expect(upgradeModule(e0)).toBeNull();
    expect(equipSkills(croissant, e0, [0, 1])).toBeNull();
    expect(getUnlockedTalents(croissant, 0)).toHaveLength(0);

    const e1 = promoteOperator(croissant, levelUpOperator(croissant, e0, 44)!)!;
    expect(e1).toMatchObject({ level: 1, elite: 1 });
    expect(getUnlockedTalents(croissant, 1)).toHaveLength(1);
    expect(equipSkills(croissant, e1, [0, 1])).toBeNull();
    const e1Max = levelUpOperator(croissant, e1, 59)!;
    expect(promoteOperator({ ...croissant, eliteMax: 1 }, e1Max)).toBeNull();
    const e2 = promoteOperator(croissant, e1Max)!;
    expect(e2).toMatchObject({ level: 1, elite: 2 });
    expect(levelUpOperator(croissant, e2, 70)).toBeNull();
    expect(isSkillUnlockedForElite(0, 0)).toBe(true);
    expect(isSkillUnlockedForElite(0, 1)).toBe(false);
    expect(isSkillUnlockedForElite(1, 1)).toBe(true);
    expect(isSkillUnlockedForElite(2, 2)).toBe(true);
    expect(getUnlockedSkillCount(0)).toBe(1);
    expect(getUnlockedSkillCount(1)).toBe(2);
    expect(getUnlockedSkillCount(2)).toBe(3);
    expect(equipSkills(croissant, e0, [1])).toBeNull();
    expect(rankUpSkill(croissant, e0, 1)).toBeNull();
    expect(equipSkills(croissant, e2, [1, 0])?.equippedSkillIndices).toEqual([1, 0]);
    expect(equipSkills(croissant, e2, [1, 1])).toBeNull();
    expect(equipSkills(croissant, e2, [2])).toBeNull();
    expect(rankUpSkill(croissant, e2, 1)?.skillLevels).toEqual([1, 2]);
    expect(rankUpSkill(croissant, { ...e2, skillLevels: [1, 7] }, 1)).toBeNull();
    expect(upgradeMastery(croissant, e2, 0)?.masteries).toEqual([1, 0]);
    expect(upgradeMastery(croissant, { ...e2, masteries: [3, 0] }, 0)).toBeNull();
    expect(upgradeModule(e2)?.moduleLevel).toBe(1);
    expect(upgradeModule({ ...e2, moduleLevel: 3 })).toBeNull();
    expect(gainTrust(e0, -1)).toBeNull();
    expect(giveTrustGift(e0, 'skill-book-basic')).toBeNull();
    expect(giveTrustGift(gainTrust(e0, 195)!, 'trust-gift')?.trust).toBe(200);
    expect(e0).toEqual(createDefaultOperatorGrowth(croissant));

    // Elite 3-star operator caps, dual talents, and skill scaling
    const sera = OPERATOR_MAP['op-sera'];
    expect([0, 1, 2].map((e) => getLevelCap(sera, e as 0 | 1 | 2))).toEqual([50, 80, 90]);
    expect(getMaxSkillSlotsForOperator(sera)).toBe(3);
    expect(getUnlockedTalents(sera, 0)).toHaveLength(1);
    expect(getUnlockedTalents(sera, 2)).toHaveLength(2);
    const rankedS1 = scaleSkill(croissant.skills[0], 5, 1);
    expect(rankedS1.maxSp).toBeLessThan(croissant.skills[0].maxSp);
    expect(rankedS1.effects.instantCostGain).toBe(15);
    expect(rankedS1.effects.instantCostGain).toBeGreaterThan(croissant.skills[0].effects.instantCostGain!);
  });

  it('passes scaled stats and the selected skill order through battle deployment', () => {
    const initial = createDefaultOperatorGrowth(croissant);
    expect(buildGrowthModifiers(croissant, initial)).toEqual([]);
    const growth = {
      ...initial,
      elite: 2 as const,
      level: 10,
      potential: 2,
      trust: 100,
      skillLevels: [1, 7],
      masteries: [0, 3],
      moduleLevel: 2,
      equippedSkillIndices: [1, 0],
    };
    const member = buildBattleSquadMember(croissant, growth);
    expect(member.overrides).toMatchObject({ elite: 2, level: 10, unlockedSkillSlots: 2, moduleLevel: 2 });
    expect(member.equippedSkills?.map(({ id }) => id)).toEqual(croissant.skills.map(({ id }) => id).reverse());
    expect(member.equippedSkills?.[0].maxSp).toBeLessThan(croissant.skills[1].maxSp);
    expect(member.equippedSkills?.[1]).toEqual(croissant.skills[0]);
    expect(member.equippedSkills?.[0].effects).not.toBe(croissant.skills[1].effects);
    const stats = computeOperatorStats(croissant, member.modifiers!);
    expect(stats.maxHp.final).toBeGreaterThan(croissant.maxHp);
    // 可颂 CRS-X Stage 2 不加攻击百分比，攻击来源仅剩等级与信赖
    expect(stats.atk.sources.map(({ sourceLabel }) => sourceLabel)).toEqual(['等级', '信赖']);
    // 模组以「数值阶梯」形式注入防御与攻速，并且可以溯源到「模组」来源
    const defSources = stats.def.sources.map(({ sourceLabel }) => sourceLabel);
    expect(defSources).toContain('模组「焦糖起酥底板」');
    expect(stats.aspd.sources.map(({ sourceLabel }) => sourceLabel)).toContain('模组「焦糖起酥底板」');
    // 精二 +2 费、潜能 2 −1 费、CRS-X Stage 1 −1 费，最终回到基础费用
    expect(stats.cost.final).toBe(croissant.cost);
    expect(stats.redeployTime.final).toBeLessThan(croissant.redeployTime);

    const engine = new BattleEngine({ ...SANDBOX_STAGE, initialCost: 50 }, [member]);
    const card = engine.getSnapshot().cards[0];
    expect(card.staticStats.maxHp.final).toBe(stats.maxHp.final);
    expect(card.equippedSkills).toEqual(member.equippedSkills);
    expect(card.equippedSkills.map(({ id }) => member.skillRanks?.[id])).toEqual([
      { level: 7, mastery: 3 },
      { level: 1, mastery: 0 },
    ]);
    const deployed = engine.deployOperator(croissant.id, 2, 2, 'LEFT')!;
    expect(deployed.maxHp).toBe(stats.maxHp.final);
    expect(deployed.skills.map(({ def }) => def)).toEqual(card.equippedSkills);
  });
});

describe('progression persistence', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('migrates legacy saves, persists growth, and resets progression while retaining settings', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
    });
    store.set('dessert_defense_save_v1', JSON.stringify({
      saveVersion: 2,
      stageProgress: { sandbox: { stars: 3, clears: 2 } },
      voiceLanguage: 'ja',
      soundMuted: true,
    }));
    const migrated = loadSaveData();
    expect(migrated.saveVersion).toBe(CURRENT_SAVE_VERSION);
    expect(migrated.stageProgress.sandbox.stars).toBe(3);
    expect(migrated.operatorGrowth[croissant.id]).toEqual(createDefaultOperatorGrowth(croissant));
    expect(migrated.materialInventory).toEqual({});
    expect(migrated.progressionTokens).toBe(0);
    expect(migrated).toMatchObject({
      saveVersion: CURRENT_SAVE_VERSION,
      ownedOperators: { [croissant.id]: true },
      gachaUnlockTickets: 1,
      sparkTokens: 0,
      unlockedBannerIds: ['banner-starter', 'banner-standard'],
      bannerStates: {},
      gachaHistory: [],
      shopPurchases: {},
      customStages: [],
      clearedChallengeIds: {},
    });

    const updated = {
      ...migrated,
      operatorGrowth: { ...migrated.operatorGrowth, [croissant.id]: { ...migrated.operatorGrowth[croissant.id], level: 12 } },
      materialInventory: { 'trust-gift': 5 },
      progressionTokens: 30,
    };
    writeSaveData(updated);
    expect(loadSaveData()).toMatchObject(updated);
    expect(clearSaveData()).toMatchObject({
      operatorGrowth: { [croissant.id]: createDefaultOperatorGrowth(croissant) },
      materialInventory: {},
      progressionTokens: 0,
      stageProgress: {},
      gachaUnlockTickets: 1,
      sparkTokens: 0,
      customStages: [],
      clearedChallengeIds: {},
      voiceLanguage: 'ja',
      soundMuted: true,
    });
    expect(loadSaveData().progressionTokens).toBe(0);
  });

  it('executes transactional material consumption for roster progression controls', () => {
    const base = loadSaveData();
    expect(performLevelUp(base, croissant).ok).toBe(false);

    let save: GameSaveData = {
      ...base,
      progressionTokens: 100,
      materialInventory: {
        'exp-sweet': 2,
        'skill-book-basic': 1,
        'elite-badge-1': 1,
        'skill-book-mastery': 1,
        'module-block': 1,
        'trust-gift': 1,
      },
    };
    const lvRes = performLevelUp(save, croissant);
    expect(lvRes.ok).toBe(true);
    if (lvRes.ok) {
      save = lvRes.nextSave;
      expect(save.operatorGrowth[croissant.id].level).toBe(2);
      expect(save.materialInventory['exp-sweet']).toBe(1);
      expect(save.progressionTokens).toBe(95);
    }

    const skRes = performSkillRankUp(save, croissant, 0);
    expect(skRes.ok).toBe(true);
    if (skRes.ok) {
      save = skRes.nextSave;
      expect(skRes.nextSave.operatorGrowth[croissant.id].skillLevels[0]).toBe(2);
      expect(save.materialInventory['skill-book-basic']).toBe(0);
      expect(save.progressionTokens).toBe(75);
    }

    const giftRes = performTrustGift(save, croissant, 'trust-gift', 1);
    expect(giftRes.ok).toBe(true);
    if (giftRes.ok) {
      save = giftRes.nextSave;
      expect(save.operatorGrowth[croissant.id].trust).toBe(10);
    }

    // Batch multi-level upgrade capped by stock, tokens, and elite limit
    const bulkSave: GameSaveData = {
      ...save,
      progressionTokens: 200,
      materialInventory: { ...save.materialInventory, 'exp-sweet': 4, 'trust-gift': 2 },
    };
    expect(getMaxAffordableLevelDelta(bulkSave, croissant)).toMatchObject({
      maxDelta: 4,
      targetLevel: 6,
      levelCap: 45,
      owned: 4,
    });
    const bulkLvRes = performLevelUp(bulkSave, croissant, 3);
    expect(bulkLvRes.ok).toBe(true);
    if (bulkLvRes.ok) {
      expect(bulkLvRes.nextSave.operatorGrowth[croissant.id].level).toBe(5);
      expect(bulkLvRes.nextSave.materialInventory['exp-sweet']).toBe(1);
      expect(bulkLvRes.nextSave.progressionTokens).toBe(185);
    }
    const bulkGiftRes = performTrustGift(bulkSave, croissant, 'trust-gift', 2);
    expect(bulkGiftRes.ok).toBe(true);
    if (bulkGiftRes.ok) {
      expect(bulkGiftRes.nextSave.operatorGrowth[croissant.id].trust).toBe(30);
      expect(bulkGiftRes.nextSave.materialInventory['trust-gift']).toBe(0);
    }

    // E2 max promotion unlocks module, mastery, and dual skill slot equip (with ternary costs)
    const readyForPromote = {
      ...save,
      progressionTokens: 1000,
      materialInventory: {
        ...save.materialInventory,
        'elite-badge-2': 1,
        'drop-tinplate-valve': 6,
        'drop-sugar-crystal': 4,
        'drop-boss-core': 2,
      },
      operatorGrowth: {
        ...save.operatorGrowth,
        [croissant.id]: { ...save.operatorGrowth[croissant.id], elite: 1 as const, level: 60 },
      },
    };
    // 缺少怪物掉落时拒绝突破
    expect(
      performPromote(
        { ...readyForPromote, materialInventory: { 'elite-badge-2': 1 } },
        croissant,
      ).ok,
    ).toBe(false);

    const promoRes = performPromote(readyForPromote, croissant);
    expect(promoRes.ok).toBe(true);
    if (promoRes.ok) {
      expect(promoRes.nextSave.materialInventory['drop-tinplate-valve']).toBe(3);
      expect(promoRes.nextSave.materialInventory['drop-boss-core']).toBe(1);
      const modRes = performModuleUpgrade(promoRes.nextSave, croissant);
      const mastRes = performSkillMastery(promoRes.nextSave, croissant, 1);
      const eqRes = performEquipSkills(promoRes.nextSave, croissant, [0, 1]);
      expect(modRes.ok).toBe(true);
      expect(mastRes.ok).toBe(true);
      expect(eqRes.ok).toBe(true);
    }
  });
});

function makeTestSkill(
  overrides: Partial<SkillDef> & { effects?: Partial<SkillDef['effects']> } = {},
): SkillDef {
  const { effects, ...rest } = overrides;
  return {
    id: 'sk-test-fixture',
    name: '测试技能',
    description: '',
    accentColor: '#F59E0B',
    spType: 'auto',
    triggerType: 'manual',
    initSp: 5,
    maxSp: 20,
    duration: 10,
    ...rest,
    effects: {
      ...(effects ?? {}),
    },
  };
}

describe('scaleSkill v2 curves & extended fields', () => {
  it('applies 0.07/rank + 0.14/mastery powerScale while preserving Lv.1 identity', () => {
    const atk140 = makeTestSkill({ effects: { atkMultiplier: 1.4 } });
    expect(scaleSkill(atk140, 1, 0)).toEqual(atk140);
    expect(scaleSkill(atk140, 7, 0).effects.atkMultiplier).toBe(1.57);
    expect(scaleSkill(atk140, 7, 3).effects.atkMultiplier).toBe(1.74);

    const strike175 = makeTestSkill({ effects: { atkMultiplier: 1.75 } });
    expect(scaleSkill(strike175, 7, 0).effects.atkMultiplier).toBe(2.07);
    expect(scaleSkill(strike175, 7, 3).effects.atkMultiplier).toBe(2.38);
  });

  it('scales instantCostGain, costPerSec, and updates costOverDuration formatting', () => {
    const skill = makeTestSkill({
      duration: 10,
      description: '共 {{costOverDuration}} 费 ({{costPerSec}}/s)',
      effects: {
        instantCostGain: 12,
        costPerSec: 1.4,
      },
    });
    const lv1 = scaleSkill(skill, 1, 0);
    const lv7 = scaleSkill(skill, 7, 0);
    const m3 = scaleSkill(skill, 7, 3);

    expect(lv1.effects).toMatchObject({ instantCostGain: 12, costPerSec: 1.4 });
    expect(lv7.effects).toMatchObject({ instantCostGain: 15, costPerSec: 1.65 });
    expect(m3.effects).toMatchObject({ instantCostGain: 18, costPerSec: 1.9 });

    expect(formatSkillDescription(lv1)).toBe('共 14 费 (1.4/s)');
    expect(formatSkillDescription(lv7)).toBe('共 16 费 (1.65/s)');
    expect(formatSkillDescription(m3)).toBe('共 19 费 (1.9/s)');
  });

  it('scales defPenPct / resPenPct and clamps high values at 0.95', () => {
    const midPen = makeTestSkill({ effects: { defPenPct: 0.4, resPenPct: 0.4 } });
    expect(scaleSkill(midPen, 7, 0).effects).toMatchObject({ defPenPct: 0.57, resPenPct: 0.57 });
    expect(scaleSkill(midPen, 7, 3).effects).toMatchObject({ defPenPct: 0.74, resPenPct: 0.74 });

    const highPen = makeTestSkill({ effects: { defPenPct: 0.6, resPenPct: 0.65 } });
    expect(scaleSkill(highPen, 7, 3).effects).toMatchObject({ defPenPct: 0.95, resPenPct: 0.95 });
  });

  it('scales allyAura, enemyAura, onHitElemental, and onHitBuff fields cleanly', () => {
    const rich = makeTestSkill({
      effects: {
        allyAura: {
          id: 'ally',
          label: '友方光环',
          duration: 0.5,
          color: '#10B981',
          effects: { hotPerSec: 50, aspdBonus: 20, resFlat: 10, atkPct: 0.1, defPct: 0.15 },
        },
        enemyAura: {
          id: 'enemy',
          label: '敌方光环',
          duration: 0.5,
          color: '#EF4444',
          effects: { dotPerSec: 100, aspdBonus: -20, fragile: 0.2 },
        },
        onHitElemental: { type: 'frost', amount: 350 },
        onHitBuff: {
          id: 'hit',
          label: '命中减益',
          duration: 3,
          color: '#F97316',
          effects: { dotPerSec: 40, fragile: 0.2, physicalFragile: 0.15, artsFragile: 0.25 },
        },
      },
    });

    const lv7 = scaleSkill(rich, 7, 0);
    const m3 = scaleSkill(rich, 7, 3);

    expect(lv7.effects.onHitElemental?.amount).toBe(403);
    expect(m3.effects.onHitElemental?.amount).toBe(455);

    expect(m3.effects.allyAura?.effects).toMatchObject({
      hotPerSec: 92,
      aspdBonus: 37,
      resFlat: 18,
      atkPct: 0.18,
      defPct: 0.28,
    });
    expect(m3.effects.enemyAura?.effects).toMatchObject({
      dotPerSec: 184,
      aspdBonus: -37,
      fragile: 0.37,
    });
    expect(m3.effects.onHitBuff?.effects).toMatchObject({
      dotPerSec: 74,
      fragile: 0.37,
      physicalFragile: 0.28,
      artsFragile: 0.46,
    });
  });

  it('scales initSp via initSpScaling without overflowing scaledMaxSp', () => {
    const flagSkill = makeTestSkill({
      initSp: 6,
      maxSp: 26,
      initSpScaling: { perRank: 1, perMastery: 2 },
    });
    expect(scaleSkill(flagSkill, 1, 0)).toMatchObject({ initSp: 6, maxSp: 26 });
    // Lv.7: initSp = 6 + 6*1 = 12, maxSp = 26 - floor(26*0.15) = 23
    expect(scaleSkill(flagSkill, 7, 0)).toMatchObject({ initSp: 12, maxSp: 23 });
    // M3: initSp = 6 + 6*1 + 3*2 = 18, maxSp = 26 - floor(26*0.30) = 19
    expect(scaleSkill(flagSkill, 7, 3)).toMatchObject({ initSp: 18, maxSp: 19 });

    // Clamped to [0, scaledMaxSp] even for drop-ignition (initSp === maxSp)
    const dropIgnition = makeTestSkill({
      initSp: 20,
      maxSp: 20,
      initSpScaling: { perRank: 1, perMastery: 2 },
    });
    const dropM3 = scaleSkill(dropIgnition, 7, 3);
    expect(dropM3).toMatchObject({ initSp: 14, maxSp: 14 });
  });

  it('applies displacementForceScaling steps up to tier 4 before module stacking', () => {
    const pushSkill = makeTestSkill({
      effects: {
        onHitDisplacement: { kind: 'push', force: 1 },
        activationDisplacement: { kind: 'push', force: 2 },
      },
      displacementForceScaling: [
        { minRank: 7, bonus: 1 },
        { minRank: 7, minMastery: 3, bonus: 2 },
      ],
    });

    expect(scaleSkill(pushSkill, 1, 0).effects).toMatchObject({
      onHitDisplacement: { force: 1 },
      activationDisplacement: { force: 2 },
    });
    expect(scaleSkill(pushSkill, 7, 0).effects).toMatchObject({
      onHitDisplacement: { force: 2 },
      activationDisplacement: { force: 3 },
    });
    // Base 1 + 1 + 2 = 4 (at cap); Base 2 + 1 + 2 = 5 -> capped at 4 inside scaleSkill
    const scaledM3 = scaleSkill(pushSkill, 7, 3);
    expect(scaledM3.effects).toMatchObject({
      onHitDisplacement: { force: 4 },
      activationDisplacement: { force: 4 },
    });

    const forceMod: OperatorModuleDef = {
      id: 'mod-test-force',
      operatorId: 'op-test',
      code: 'TST-X',
      name: '推力测试模组',
      branch: '测试',
      summary: '测试推力叠加上限 5',
      resonance: '测试技能',
      stages: [
        {
          level: 1,
          title: '加力',
          description: '推力 +1',
          skillTweaks: [{ skillId: pushSkill.id, displacementForceDelta: 1 }],
        },
      ],
    };
    const withModule = applyModuleToSkill(scaledM3, forceMod, 1);
    expect(withModule.effects).toMatchObject({
      onHitDisplacement: { force: 5 },
      activationDisplacement: { force: 5 },
    });
  });

  it('scales hotPctPerSec on selfBuff/allyAura, scales activationBuff, and renders {{hotPct}} / {{activationDuration}}', () => {
    const pctSkill = makeTestSkill({
      description: '控 {{activationDuration}} 秒，每秒回 {{hotPct}}% 生命',
      effects: {
        selfBuff: {
          id: 'self-hot-pct',
          label: '自回',
          duration: 10,
          color: '#10B981',
          effects: { hotPctPerSec: 0.03 },
        },
        allyAura: {
          id: 'aura-hot-pct',
          label: '光环回血',
          duration: 0.5,
          color: '#10B981',
          effects: { hotPctPerSec: 0.025 },
        },
        activationBuff: {
          id: 'act-fragile',
          label: '开局震慑',
          duration: 2,
          color: '#EA580C',
          effects: { dotPerSec: 50, fragile: 0.2 },
        },
      },
    });

    const lv1 = scaleSkill(pctSkill, 1, 0);
    const lv7 = scaleSkill(pctSkill, 7, 0);
    const m3 = scaleSkill(pctSkill, 7, 3);

    expect(lv1.effects.selfBuff?.effects.hotPctPerSec).toBe(0.03);
    expect(lv7.effects.selfBuff?.effects.hotPctPerSec).toBe(0.0426);
    expect(m3.effects.selfBuff?.effects.hotPctPerSec).toBe(0.0552);

    expect(lv7.effects.allyAura?.effects.hotPctPerSec).toBe(0.0355);
    expect(m3.effects.allyAura?.effects.hotPctPerSec).toBe(0.046);

    expect(m3.effects.activationBuff?.effects).toMatchObject({
      dotPerSec: 92,
      fragile: 0.37,
    });

    expect(formatSkillDescription(lv1)).toBe('控 2 秒，每秒回 3% 生命');
    expect(formatSkillDescription(lv7)).toBe('控 2 秒，每秒回 4.26% 生命');
    expect(formatSkillDescription(m3)).toBe('控 2 秒，每秒回 5.52% 生命');
  });
});
