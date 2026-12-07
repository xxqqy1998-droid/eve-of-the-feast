import type { StatKey, StatModifier } from '../core/StatPipeline';
import type { BattleSquadMember } from '../core/types';
import { getOperatorBaseMaxTargets, resolveOperatorRange } from './archetypes';
import {
  applyModuleToSkill,
  collectModuleStatModifiers,
  getModulesForOperator,
  hasOperatorModules,
  resolveActiveModule,
} from './operatorModules';
import type { GameSaveData } from './saveStore';
import type {
  BuffEffect,
  GrowthCostSpec,
  OperatorDef,
  OperatorGrowthState,
  OperatorRarity,
  OperatorRole,
  SkillDef,
  TalentDef,
} from './types';

export const LEVEL_CAPS_BY_RARITY: Record<
  OperatorRarity,
  readonly [number, number] | readonly [number, number, number]
> = {
  1: [40, 60],
  2: [45, 60, 70],
  3: [50, 80, 90],
};
export const MAX_LEVEL_BY_ELITE = [50, 80, 90] as const;
export const MAX_ELITE_BY_RARITY: Record<OperatorRarity, 1 | 2> = {
  1: 1,
  2: 2,
  3: 2,
};
export const MAX_SKILL_SLOTS_BY_RARITY: Record<OperatorRarity, number> = {
  1: 1,
  2: 2,
  3: 3,
};
export const MAX_TALENTS_BY_RARITY: Record<OperatorRarity, number> = {
  1: 1,
  2: 1,
  3: 2,
};

export const MAX_TRUST = 200;
export const MAX_OPERATOR_SKILL_SLOTS = 3;
const MAX_SKILL_LEVEL = 7;
const MAX_UPGRADE_TIER = 3;

type Elite = OperatorGrowthState['elite'];

export function getOperatorRarity(op: OperatorDef): OperatorRarity {
  return op.rarity ?? 2;
}

export function getOperatorEliteMax(op: OperatorDef): 1 | 2 {
  return op.eliteMax ?? MAX_ELITE_BY_RARITY[getOperatorRarity(op)];
}

export function getMaxSkillSlotsForOperator(op: OperatorDef): number {
  return MAX_SKILL_SLOTS_BY_RARITY[getOperatorRarity(op)];
}

export function getMaxTalentsForOperator(op: OperatorDef): number {
  return MAX_TALENTS_BY_RARITY[getOperatorRarity(op)];
}

export function getLevelCap(op: OperatorDef, elite: Elite): number {
  if (op.growth?.maxLevelByElite?.[elite] !== undefined) {
    return op.growth.maxLevelByElite[elite];
  }
  const caps = LEVEL_CAPS_BY_RARITY[getOperatorRarity(op)];
  return caps[elite] ?? caps[caps.length - 1];
}

/** Max simultaneously equipped active skills in combat (E0/E1 = 1, E2 = 2). */
export function getUnlockedSkillSlots(elite: Elite): number {
  return elite === 2 ? 2 : 1;
}

/** Whether a skill slot index (0=S1, 1=S2, 2=S3) is unlocked at a given elite tier & rarity cap. */
export function isSkillUnlockedForElite(elite: Elite, skillIndex: number, op?: OperatorDef): boolean {
  const maxForOp = op ? getMaxSkillSlotsForOperator(op) : MAX_OPERATOR_SKILL_SLOTS;
  return Number.isInteger(skillIndex) && skillIndex >= 0 && skillIndex < maxForOp && skillIndex <= elite;
}

/** Number of unlocked skill slots (1★=1, 2★=1..2, 3★=1..3). */
export function getUnlockedSkillCount(elite: Elite, maxSlots?: number, op?: OperatorDef): number {
  const opLimit = op ? getMaxSkillSlotsForOperator(op) : MAX_OPERATOR_SKILL_SLOTS;
  const ceiling = Math.min(maxSlots ?? opLimit, opLimit, MAX_OPERATOR_SKILL_SLOTS);
  return Math.max(1, Math.min(ceiling, elite + 1));
}

export function getUnlockedTalents(op: OperatorDef, elite: Elite): TalentDef[] {
  return (op.talents ?? []).filter((talent) => elite >= talent.unlockElite);
}

export function createDefaultOperatorGrowth(op: OperatorDef): OperatorGrowthState {
  return {
    level: 1,
    elite: 0,
    potential: 0,
    trust: 0,
    skillLevels: op.skills.map(() => 1),
    masteries: op.skills.map(() => 0),
    moduleLevel: 0,
    equippedSkillIndices: op.skills.length ? [0] : [],
  };
}

export function levelUpOperator(
  op: OperatorDef,
  growth: OperatorGrowthState,
  levels = 1,
): OperatorGrowthState | null {
  if (!Number.isSafeInteger(levels) || levels <= 0 || growth.level + levels > getLevelCap(op, growth.elite)) {
    return null;
  }
  return { ...growth, level: growth.level + levels };
}

export function promoteOperator(op: OperatorDef, growth: OperatorGrowthState): OperatorGrowthState | null {
  if (growth.elite >= getOperatorEliteMax(op) || growth.level !== getLevelCap(op, growth.elite)) return null;
  return { ...growth, elite: growth.elite === 0 ? 1 : 2, level: 1 };
}

function hasSkill(op: OperatorDef, index: number): boolean {
  return Number.isInteger(index) && index >= 0 && index < op.skills.length;
}

export function rankUpSkill(op: OperatorDef, growth: OperatorGrowthState, index: number): OperatorGrowthState | null {
  const rank = growth.skillLevels[index] ?? 1;
  if (!hasSkill(op, index) || !isSkillUnlockedForElite(growth.elite, index, op) || rank >= MAX_SKILL_LEVEL) {
    return null;
  }
  const skillLevels = op.skills.map((_, i) => i === index ? rank + 1 : growth.skillLevels[i] ?? 1);
  return { ...growth, skillLevels };
}

export function upgradeMastery(op: OperatorDef, growth: OperatorGrowthState, index: number): OperatorGrowthState | null {
  const tier = growth.masteries[index] ?? 0;
  if (growth.elite !== 2 || !hasSkill(op, index) || !isSkillUnlockedForElite(growth.elite, index, op) || tier >= MAX_UPGRADE_TIER) {
    return null;
  }
  const masteries = op.skills.map((_, i) => i === index ? tier + 1 : growth.masteries[i] ?? 0);
  return { ...growth, masteries };
}

export function upgradeModule(growth: OperatorGrowthState): OperatorGrowthState | null {
  if (growth.elite !== 2 || growth.moduleLevel >= MAX_UPGRADE_TIER) return null;
  return { ...growth, moduleLevel: growth.moduleLevel + 1 };
}

export function gainTrust(growth: OperatorGrowthState, amount: number): OperatorGrowthState | null {
  if (!Number.isSafeInteger(amount) || amount <= 0) return null;
  return { ...growth, trust: Math.min(MAX_TRUST, growth.trust + amount) };
}

const TRUST_GIFT_VALUES = new Map([['trust-gift', 10], ['trust-gift-deluxe', 30]]);

export function giveTrustGift(
  growth: OperatorGrowthState,
  materialId: string,
  quantity = 1,
): OperatorGrowthState | null {
  if (!Number.isSafeInteger(quantity) || quantity <= 0) return null;
  const amount = TRUST_GIFT_VALUES.get(materialId);
  return amount === undefined ? null : gainTrust(growth, amount * quantity);
}

export function equipSkills(
  op: OperatorDef,
  growth: OperatorGrowthState,
  indices: readonly number[],
): OperatorGrowthState | null {
  if (
    indices.length > getUnlockedSkillSlots(growth.elite) ||
    new Set(indices).size !== indices.length ||
    !indices.every((index) => hasSkill(op, index) && isSkillUnlockedForElite(growth.elite, index, op))
  ) {
    return null;
  }
  return { ...growth, equippedSkillIndices: [...indices] };
}

export function buildGrowthModifiers(op: OperatorDef, growth: OperatorGrowthState): StatModifier[] {
  const modifiers: StatModifier[] = [];
  const add = (source: string, sourceLabel: string, stat: StatKey, values: Pick<StatModifier, 'flat' | 'additivePct'>) => {
    if (values.flat || values.additivePct) {
      modifiers.push({ id: `growth:${op.id}:${source}:${stat}`, sourceKind: 'rental', sourceLabel, stat, ...values });
    }
  };

  const curve = op.growth;
  if (curve) {
    // Carry earned levels into the next elite tier so promotion never removes stats.
    let earnedLevels = growth.level - 1;
    for (let elite = 0; elite < growth.elite; elite++) {
      earnedLevels += getLevelCap(op, elite as Elite) - 1;
    }
    add('level', '等级', 'maxHp', { flat: curve.hpPerLevel * earnedLevels });
    add('level', '等级', 'atk', { flat: curve.atkPerLevel * earnedLevels });
    add('level', '等级', 'def', { flat: curve.defPerLevel * earnedLevels });
    add('elite', '精英化', 'res', { flat: (curve.resPerElite ?? 0) * growth.elite });
    add('elite', '精英化', 'cost', { flat: (curve.costByElite?.[growth.elite] ?? op.cost) - op.cost });
  }

  const potential = Math.max(0, Math.min(5, growth.potential));
  add('potential', '潜能', 'cost', { flat: -(potential >= 1 ? 1 : 0) - (potential >= 5 ? 1 : 0) });
  add('potential', '潜能', 'redeployTime', { additivePct: potential >= 2 ? -0.08 : 0 });
  add('potential', '潜能', 'atk', { additivePct: potential >= 3 ? 0.04 : 0 });
  add('potential', '潜能', 'def', { additivePct: potential >= 4 ? 0.04 : 0 });

  const trustBonus = (Math.max(0, Math.min(MAX_TRUST, growth.trust)) / MAX_TRUST) * 0.06;
  add('trust', '信赖', 'maxHp', { additivePct: trustBonus });
  add('trust', '信赖', 'atk', { additivePct: trustBonus });

  if (growth.elite === 2) {
    const tier = Math.max(0, Math.min(MAX_UPGRADE_TIER, growth.moduleLevel));
    if (hasOperatorModules(op.id)) {
      // 有专属模组的干员：由模组数据的「数值阶梯 + 天赋呼应」接管属性修正。
      modifiers.push(...collectModuleStatModifiers(op, growth));
    } else if (tier > 0) {
      // 尚无专属模组的干员保留原有通用加成，避免回归。
      modifiers.push(
        { id: `growth:${op.id}:module:atk`, sourceKind: 'module', sourceLabel: '模组', stat: 'atk', additivePct: tier * 0.025 },
        { id: `growth:${op.id}:module:def`, sourceKind: 'module', sourceLabel: '模组', stat: 'def', additivePct: tier * 0.025 },
      );
    }
  }

  for (const talent of getUnlockedTalents(op, growth.elite)) {
    const fx = talent.effects;
    if (!fx) continue;
    const pushTalent = (stat: StatKey, values: Pick<StatModifier, 'flat' | 'additivePct'>) => {
      if (values.flat || values.additivePct) {
        modifiers.push({
          id: `growth:${op.id}:talent:${talent.id}:${stat}`,
          sourceKind: 'talent',
          sourceLabel: talent.name,
          stat,
          ...values,
        });
      }
    };
    if (fx.maxHpPct) pushTalent('maxHp', { additivePct: fx.maxHpPct });
    if (fx.atkPct) pushTalent('atk', { additivePct: fx.atkPct });
    if (fx.defPct) pushTalent('def', { additivePct: fx.defPct });
    if (fx.resFlat) pushTalent('res', { flat: fx.resFlat });
    if (fx.aspdBonus) pushTalent('aspd', { flat: fx.aspdBonus });
    if (fx.blockCountFlat) pushTalent('blockCount', { flat: fx.blockCountFlat });
    if (fx.costFlat) pushTalent('cost', { flat: fx.costFlat });
    if (fx.redeployTimePct) pushTalent('redeployTime', { additivePct: fx.redeployTimePct });
    if (fx.retreatRefundRateFlat) pushTalent('retreatRefundRate', { flat: fx.retreatRefundRateFlat });
  }

  return modifiers;
}

function round2(value: number): number {
  return Math.round((value + Math.sign(value) * 1e-12) * 100) / 100;
}

function round4(value: number): number {
  return Math.round((value + Math.sign(value) * 1e-12) * 10000) / 10000;
}

function roundSignedInt(value: number): number {
  if (value === 0) return 0;
  return Math.sign(value) * Math.round(Math.abs(value) + 1e-12);
}

function scaleAuraEffects(effects: BuffEffect, powerScale: number): void {
  if (effects.hotPerSec) effects.hotPerSec = roundSignedInt(effects.hotPerSec * powerScale);
  if (effects.hotPctPerSec && effects.hotPctPerSec > 0) {
    effects.hotPctPerSec = Math.min(Math.max(1, effects.hotPctPerSec), round4(effects.hotPctPerSec * powerScale));
  }
  if (effects.dotPerSec) effects.dotPerSec = roundSignedInt(effects.dotPerSec * powerScale);
  if (effects.aspdBonus) effects.aspdBonus = roundSignedInt(effects.aspdBonus * powerScale);
  if (effects.resFlat) effects.resFlat = roundSignedInt(effects.resFlat * powerScale);
  if (effects.atkPct) effects.atkPct = round2(effects.atkPct * powerScale);
  if (effects.defPct) effects.defPct = round2(effects.defPct * powerScale);
  if (effects.fragile) effects.fragile = round2(effects.fragile * powerScale);
  if (effects.physicalFragile) effects.physicalFragile = round2(effects.physicalFragile * powerScale);
  if (effects.artsFragile) effects.artsFragile = round2(effects.artsFragile * powerScale);
}

function scaleHitBuffEffects(effects: BuffEffect, powerScale: number): void {
  if (effects.dotPerSec) effects.dotPerSec = roundSignedInt(effects.dotPerSec * powerScale);
  if (effects.fragile) effects.fragile = round2(effects.fragile * powerScale);
  if (effects.physicalFragile) effects.physicalFragile = round2(effects.physicalFragile * powerScale);
  if (effects.artsFragile) effects.artsFragile = round2(effects.artsFragile * powerScale);
}

export function scaleSkill(skill: SkillDef, rank: number, mastery: number): SkillDef {
  const safeRank = Math.max(1, Math.min(MAX_SKILL_LEVEL, Math.floor(rank)));
  const safeMastery = Math.max(0, Math.min(MAX_UPGRADE_TIER, Math.floor(mastery)));
  const spDiscount = (safeRank - 1) * 0.025 + safeMastery * 0.05;
  const maxSp = Math.max(1, skill.maxSp - Math.floor(skill.maxSp * spDiscount));
  const rawInitSpDelta = skill.initSpScaling
    ? (safeRank - 1) * (skill.initSpScaling.perRank ?? 0) + safeMastery * (skill.initSpScaling.perMastery ?? 0)
    : 0;
  const initSpBonus = rawInitSpDelta >= 0
    ? Math.floor(rawInitSpDelta + 1e-9)
    : Math.ceil(rawInitSpDelta - 1e-9);
  const initSp = Math.max(0, Math.min(maxSp, skill.initSp + initSpBonus));
  const cloned = structuredClone(skill);

  if (safeRank > 1 || safeMastery > 0) {
    const powerScale = 1 + (safeRank - 1) * 0.07 + safeMastery * 0.14;
    const instantCostScale = 1 + (safeRank - 1) * 0.04 + safeMastery * 0.08;
    const costPerSecScale = 1 + (safeRank - 1) * 0.03 + safeMastery * 0.06;
    const elementalScale = 1 + (safeRank - 1) * 0.025 + safeMastery * 0.05;
    const fx = cloned.effects;

    if (fx.atkMultiplier && fx.atkMultiplier > 1) {
      fx.atkMultiplier = round2(1 + (fx.atkMultiplier - 1) * powerScale);
    }
    if (fx.defMultiplier && fx.defMultiplier > 1) {
      fx.defMultiplier = round2(1 + (fx.defMultiplier - 1) * powerScale);
    }
    if (fx.aspdBonus) {
      fx.aspdBonus = roundSignedInt(fx.aspdBonus * powerScale);
    }
    if (fx.instantCostGain) {
      fx.instantCostGain = roundSignedInt(fx.instantCostGain * instantCostScale);
    }
    if (fx.costPerSec) {
      fx.costPerSec = round2(fx.costPerSec * costPerSecScale);
    }
    if (fx.instantShield) {
      fx.instantShield = roundSignedInt(fx.instantShield * powerScale);
    }
    if (fx.defPenPct && fx.defPenPct > 0) {
      fx.defPenPct = Math.min(Math.max(0.95, fx.defPenPct), round2(fx.defPenPct * powerScale));
    }
    if (fx.resPenPct && fx.resPenPct > 0) {
      fx.resPenPct = Math.min(Math.max(0.95, fx.resPenPct), round2(fx.resPenPct * powerScale));
    }
    if (fx.selfBuff?.effects) {
      const sbe = fx.selfBuff.effects;
      if (sbe.atkMultiplier && sbe.atkMultiplier > 1) {
        sbe.atkMultiplier = round2(1 + (sbe.atkMultiplier - 1) * powerScale);
      }
      if (sbe.defMultiplier && sbe.defMultiplier > 1) {
        sbe.defMultiplier = round2(1 + (sbe.defMultiplier - 1) * powerScale);
      }
      if (sbe.aspdBonus) sbe.aspdBonus = roundSignedInt(sbe.aspdBonus * powerScale);
      if (sbe.shieldAmount) sbe.shieldAmount = roundSignedInt(sbe.shieldAmount * powerScale);
      if (sbe.hotPerSec) sbe.hotPerSec = roundSignedInt(sbe.hotPerSec * powerScale);
      if (sbe.hotPctPerSec && sbe.hotPctPerSec > 0) {
        sbe.hotPctPerSec = Math.min(Math.max(1, sbe.hotPctPerSec), round4(sbe.hotPctPerSec * powerScale));
      }
    }
    if (fx.allyAura?.effects) {
      scaleAuraEffects(fx.allyAura.effects, powerScale);
    }
    if (fx.enemyAura?.effects) {
      scaleAuraEffects(fx.enemyAura.effects, powerScale);
    }
    if (fx.onHitElemental) {
      fx.onHitElemental.amount = roundSignedInt(fx.onHitElemental.amount * elementalScale);
    }
    if (fx.onHitBuff?.effects) {
      scaleHitBuffEffects(fx.onHitBuff.effects, powerScale);
    }
    if (fx.activationBuff?.effects) {
      scaleHitBuffEffects(fx.activationBuff.effects, powerScale);
    }
    if (fx.dotMultiplier && fx.dotMultiplier > 1) {
      fx.dotMultiplier = round2(1 + (fx.dotMultiplier - 1) * powerScale);
    }
    if (cloned.displacementForceScaling?.length) {
      const forceBonus = cloned.displacementForceScaling.reduce((sum, step) => {
        const minRank = step.minRank ?? 1;
        const minMastery = step.minMastery ?? 0;
        return safeRank >= minRank && safeMastery >= minMastery ? sum + step.bonus : sum;
      }, 0);
      if (forceBonus !== 0) {
        if (fx.onHitDisplacement) {
          const upper = Math.max(4, fx.onHitDisplacement.force);
          fx.onHitDisplacement.force = Math.max(1, Math.min(upper, Math.round(fx.onHitDisplacement.force + forceBonus)));
        }
        if (fx.activationDisplacement) {
          const upper = Math.max(4, fx.activationDisplacement.force);
          fx.activationDisplacement.force = Math.max(1, Math.min(upper, Math.round(fx.activationDisplacement.force + forceBonus)));
        }
      }
    }
  }

  return { ...cloned, maxSp, initSp };
}

export function resolveOperatorSkill(
  operator: OperatorDef,
  growth: OperatorGrowthState,
  skillIndex: number,
  rank = growth.skillLevels[skillIndex] ?? 1,
  mastery = growth.masteries[skillIndex] ?? 0,
): SkillDef | undefined {
  const skill = operator.skills[skillIndex];
  if (!skill) return undefined;

  const activeModule = growth.elite === 2 ? resolveActiveModule(operator.id, growth) : undefined;
  const scaled = scaleSkill(skill, rank, growth.elite === 2 ? mastery : 0);
  // 模组改写在升阶和专精之后叠加，档案与实战都使用这一结果。
  return applyModuleToSkill(scaled, activeModule, growth.moduleLevel, getOperatorBaseMaxTargets(operator));
}

export function buildBattleSquadMember(op: OperatorDef, growth: OperatorGrowthState): BattleSquadMember {
  const slots = getUnlockedSkillSlots(growth.elite);
  const selection = equipSkills(op, growth, growth.equippedSkillIndices) ?? createDefaultOperatorGrowth(op);
  return {
    operatorId: op.id,
    overrides: {
      level: growth.level,
      elite: growth.elite,
      unlockedSkillSlots: slots,
      moduleLevel: growth.moduleLevel,
      moduleId: growth.moduleId,
    },
    modifiers: buildGrowthModifiers(op, growth),
    range: resolveOperatorRange(op, growth.elite),
    equippedSkills: selection.equippedSkillIndices
      .map((index) => resolveOperatorSkill(op, growth, index))
      .filter((skill) => skill !== undefined),
    skillRanks: Object.fromEntries(op.skills.map((skill, index) => [skill.id, {
      level: Math.max(1, Math.min(MAX_SKILL_LEVEL, Math.floor(growth.skillLevels[index] ?? 1))),
      mastery: growth.elite === 2
        ? Math.max(0, Math.min(MAX_UPGRADE_TIER, Math.floor(growth.masteries[index] ?? 0)))
        : 0,
    }])),
  };
}

const ROLE_DROP_PROFILE: Record<
  OperatorRole,
  { base: string; refined: string; altBase: string; altRefined: string }
> = {
  vanguard: {
    base: 'drop-tinplate-seal',
    refined: 'drop-tinplate-valve',
    altBase: 'drop-sugar-crystal',
    altRefined: 'drop-sugar-prism',
  },
  defender: {
    base: 'drop-caramel-plate',
    refined: 'drop-caramel-bulwark',
    altBase: 'drop-tinplate-seal',
    altRefined: 'drop-tinplate-valve',
  },
  guard: {
    base: 'drop-tinplate-seal',
    refined: 'drop-tinplate-valve',
    altBase: 'drop-spice-core',
    altRefined: 'drop-spice-ember',
  },
  sniper: {
    base: 'drop-sugar-crystal',
    refined: 'drop-sugar-prism',
    altBase: 'drop-spice-core',
    altRefined: 'drop-spice-ember',
  },
  caster: {
    base: 'drop-sugar-crystal',
    refined: 'drop-sugar-prism',
    altBase: 'drop-frost-shard',
    altRefined: 'drop-frost-marrow',
  },
  medic: {
    base: 'drop-sugar-crystal',
    refined: 'drop-sugar-prism',
    altBase: 'drop-caramel-plate',
    altRefined: 'drop-caramel-bulwark',
  },
  supporter: {
    base: 'drop-frost-shard',
    refined: 'drop-frost-marrow',
    altBase: 'drop-sugar-crystal',
    altRefined: 'drop-sugar-prism',
  },
  specialist: {
    base: 'drop-caramel-plate',
    refined: 'drop-caramel-bulwark',
    altBase: 'drop-spice-core',
    altRefined: 'drop-spice-ember',
  },
};

function getRoleDropProfile(op?: Pick<OperatorDef, 'role'>) {
  return ROLE_DROP_PROFILE[op?.role ?? 'vanguard'];
}

export function getLevelUpTokenPerLevel(elite: OperatorGrowthState['elite']): number {
  return elite === 0 ? 5 : elite === 1 ? 10 : 15;
}

export function getLevelUpGrowthCost(growth: OperatorGrowthState, levels = 1): GrowthCostSpec {
  const count = Math.max(1, Math.floor(levels));
  const matId = growth.elite === 0 ? 'exp-sweet' : 'exp-sweet-deluxe';
  return {
    tokens: getLevelUpTokenPerLevel(growth.elite) * count,
    materials: { [matId]: count },
  };
}

export function getLevelUpMaterialCost(growth: OperatorGrowthState, levels = 1): Record<string, number> {
  return getLevelUpGrowthCost(growth, levels).materials;
}

export function getMaxAffordableLevelDelta(
  save: GameSaveData,
  op: OperatorDef,
  growthOverride?: OperatorGrowthState,
): {
  maxDelta: number;
  targetLevel: number;
  levelCap: number;
  materialId: string;
  owned: number;
  tokenPerLevel: number;
  ownedTokens: number;
  maxByTokens: number;
} {
  const growth = growthOverride ?? save.operatorGrowth[op.id] ?? createDefaultOperatorGrowth(op);
  const levelCap = getLevelCap(op, growth.elite);
  const remaining = Math.max(0, levelCap - growth.level);
  const materialId = growth.elite === 0 ? 'exp-sweet' : 'exp-sweet-deluxe';
  const owned = save.materialInventory[materialId] ?? 0;
  const tokenPerLevel = getLevelUpTokenPerLevel(growth.elite);
  const ownedTokens = save.progressionTokens ?? 0;
  const maxByTokens = Math.floor(ownedTokens / tokenPerLevel);
  const maxDelta = Math.min(remaining, owned, maxByTokens);
  return {
    maxDelta,
    targetLevel: growth.level + maxDelta,
    levelCap,
    materialId,
    owned,
    tokenPerLevel,
    ownedTokens,
    maxByTokens,
  };
}

export function getPromoteGrowthCost(
  growth: OperatorGrowthState,
  op?: Pick<OperatorDef, 'role' | 'rarity'>,
): GrowthCostSpec | null {
  const rarity: OperatorRarity = op?.rarity ?? 2;
  const profile = getRoleDropProfile(op);
  if (growth.elite === 0) {
    if (rarity === 1) {
      return { tokens: 60, materials: { 'elite-badge-1': 1, [profile.base]: 2 } };
    }
    if (rarity === 3) {
      return { tokens: 140, materials: { 'elite-badge-1': 2, [profile.base]: 4 } };
    }
    return { tokens: 100, materials: { 'elite-badge-1': 1, [profile.base]: 3 } };
  }
  if (growth.elite === 1) {
    if (rarity === 3) {
      return {
        tokens: 320,
        materials: { 'elite-badge-2': 2, [profile.refined]: 4, 'drop-boss-core': 2 },
      };
    }
    return {
      tokens: 240,
      materials: { 'elite-badge-2': 1, [profile.refined]: 3, 'drop-boss-core': 1 },
    };
  }
  return null;
}

export function getPromoteMaterialCost(
  growth: OperatorGrowthState,
  op?: Pick<OperatorDef, 'role' | 'rarity'>,
): Record<string, number> | null {
  return getPromoteGrowthCost(growth, op)?.materials ?? null;
}

export function getSkillRankGrowthCost(
  currentRank: number,
  op?: Pick<OperatorDef, 'role'>,
): GrowthCostSpec {
  if (currentRank < 4) {
    return { tokens: 20, materials: { 'skill-book-basic': 1 } };
  }
  const profile = getRoleDropProfile(op);
  const dropCount = Math.max(1, currentRank - 3);
  return {
    tokens: 45 + (currentRank - 4) * 15,
    materials: { 'skill-book-advanced': 1, [profile.base]: dropCount },
  };
}

export function getSkillRankMaterialCost(
  currentRank: number,
  op?: Pick<OperatorDef, 'role'>,
): Record<string, number> {
  return getSkillRankGrowthCost(currentRank, op).materials;
}

export function getMasteryGrowthCost(
  currentMastery = 0,
  op?: Pick<OperatorDef, 'role'>,
): GrowthCostSpec {
  const profile = getRoleDropProfile(op);
  if (currentMastery <= 0) {
    return { tokens: 120, materials: { 'skill-book-mastery': 1, [profile.refined]: 2 } };
  }
  if (currentMastery === 1) {
    return {
      tokens: 180,
      materials: { 'skill-book-mastery': 2, [profile.refined]: 3, 'drop-boss-core': 1 },
    };
  }
  return {
    tokens: 260,
    materials: { 'skill-book-mastery': 3, [profile.refined]: 4, 'drop-boss-core': 2 },
  };
}

export function getMasteryMaterialCost(
  currentMastery = 0,
  op?: Pick<OperatorDef, 'role'>,
): Record<string, number> {
  return getMasteryGrowthCost(currentMastery, op).materials;
}

export function getModuleGrowthCost(
  currentModuleLevel: number,
  op?: Pick<OperatorDef, 'role'>,
): GrowthCostSpec {
  const profile = getRoleDropProfile(op);
  if (currentModuleLevel <= 0) {
    return { tokens: 120, materials: { 'module-block': 1, [profile.altBase]: 3 } };
  }
  if (currentModuleLevel === 1) {
    return {
      tokens: 200,
      materials: { 'module-block-refined': 1, [profile.altRefined]: 2, 'drop-boss-core': 1 },
    };
  }
  return {
    tokens: 300,
    materials: { 'module-block-refined': 2, [profile.altRefined]: 3, 'drop-boss-core': 2 },
  };
}

export function getModuleMaterialCost(
  currentModuleLevel: number,
  op?: Pick<OperatorDef, 'role'>,
): Record<string, number> {
  return getModuleGrowthCost(currentModuleLevel, op).materials;
}

export function canAffordGrowthCost(save: GameSaveData, cost: GrowthCostSpec | null): boolean {
  if (!cost) return false;
  if ((save.progressionTokens ?? 0) < (cost.tokens ?? 0)) return false;
  return Object.entries(cost.materials).every(
    ([materialId, amount]) => (save.materialInventory[materialId] ?? 0) >= amount,
  );
}

export type GrowthTransactionResult =
  | { ok: true; nextSave: GameSaveData }
  | { ok: false; reason: string };

function executeGrowthTransaction(
  save: GameSaveData,
  op: OperatorDef,
  cost: GrowthCostSpec,
  transform: (growth: OperatorGrowthState) => OperatorGrowthState | null,
): GrowthTransactionResult {
  if (!save.ownedOperators[op.id]) {
    return { ok: false, reason: '尚未招募该干员' };
  }
  const currentGrowth = save.operatorGrowth[op.id] ?? createDefaultOperatorGrowth(op);
  const nextGrowth = transform(currentGrowth);
  if (!nextGrowth) {
    return { ok: false, reason: '已达当前阶段上限或条件未满足' };
  }
  const tokenCost = Math.max(0, cost.tokens ?? 0);
  if ((save.progressionTokens ?? 0) < tokenCost) {
    return { ok: false, reason: '甜点代币不足' };
  }
  for (const [materialId, amount] of Object.entries(cost.materials)) {
    if ((save.materialInventory[materialId] ?? 0) < amount) {
      return { ok: false, reason: '养成材料数量不足' };
    }
  }
  const nextInventory = { ...save.materialInventory };
  for (const [materialId, amount] of Object.entries(cost.materials)) {
    nextInventory[materialId] = Math.max(0, (nextInventory[materialId] ?? 0) - amount);
  }
  return {
    ok: true,
    nextSave: {
      ...save,
      progressionTokens: save.progressionTokens - tokenCost,
      materialInventory: nextInventory,
      operatorGrowth: {
        ...save.operatorGrowth,
        [op.id]: nextGrowth,
      },
    },
  };
}

export function performLevelUp(save: GameSaveData, op: OperatorDef, levels = 1): GrowthTransactionResult {
  if (!Number.isSafeInteger(levels) || levels <= 0) {
    return { ok: false, reason: '升级幅度无效' };
  }
  const growth = save.operatorGrowth[op.id] ?? createDefaultOperatorGrowth(op);
  return executeGrowthTransaction(save, op, getLevelUpGrowthCost(growth, levels), (g) =>
    levelUpOperator(op, g, levels),
  );
}

export function performPromote(save: GameSaveData, op: OperatorDef): GrowthTransactionResult {
  const growth = save.operatorGrowth[op.id] ?? createDefaultOperatorGrowth(op);
  const cost = getPromoteGrowthCost(growth, op);
  if (!cost) return { ok: false, reason: '已达最高精英阶段' };
  return executeGrowthTransaction(save, op, cost, (g) => promoteOperator(op, g));
}

export function performSkillRankUp(
  save: GameSaveData,
  op: OperatorDef,
  skillIndex: number,
): GrowthTransactionResult {
  const growth = save.operatorGrowth[op.id] ?? createDefaultOperatorGrowth(op);
  const rank = growth.skillLevels[skillIndex] ?? 1;
  return executeGrowthTransaction(save, op, getSkillRankGrowthCost(rank, op), (g) =>
    rankUpSkill(op, g, skillIndex),
  );
}

export function performSkillMastery(
  save: GameSaveData,
  op: OperatorDef,
  skillIndex: number,
): GrowthTransactionResult {
  const growth = save.operatorGrowth[op.id] ?? createDefaultOperatorGrowth(op);
  const mastery = growth.masteries[skillIndex] ?? 0;
  return executeGrowthTransaction(save, op, getMasteryGrowthCost(mastery, op), (g) =>
    upgradeMastery(op, g, skillIndex),
  );
}

export function performModuleUpgrade(save: GameSaveData, op: OperatorDef): GrowthTransactionResult {
  const growth = save.operatorGrowth[op.id] ?? createDefaultOperatorGrowth(op);
  return executeGrowthTransaction(save, op, getModuleGrowthCost(growth.moduleLevel, op), (g) =>
    upgradeModule(g),
  );
}

/**
 * 切换模组分支（仅精英干员的「双分支」模组可切）。
 * 模组等级（moduleLevel）在分支间共享：等级是投资，分支是流派选择，
 * 这样切换分支不会让已投入的材料作废。
 */
export function equipModule(
  op: OperatorDef,
  growth: OperatorGrowthState,
  moduleId: string | undefined,
): OperatorGrowthState | null {
  const modules = getModulesForOperator(op.id);
  if (modules.length === 0) return null;
  if (growth.elite !== 2) return null;
  // 需先用材料解锁过模组才有「切换」的概念。
  if (growth.moduleLevel < 1) return null;
  const target = moduleId ? modules.find((entry) => entry.id === moduleId) : modules[0];
  if (!target) return null;
  if ((growth.moduleId ?? modules[0].id) === target.id) return null;
  return { ...growth, moduleId: target.id };
}

export function performModuleEquip(
  save: GameSaveData,
  op: OperatorDef,
  moduleId: string | undefined,
): GrowthTransactionResult {
  if (!save.ownedOperators[op.id]) {
    return { ok: false, reason: '尚未招募该干员' };
  }
  if (getModulesForOperator(op.id).length === 0) {
    return { ok: false, reason: '该干员尚无模组' };
  }
  if (getModulesForOperator(op.id).length < 2) {
    return { ok: false, reason: '该干员只有一条模组分支' };
  }
  return executeGrowthTransaction(save, op, { materials: {} }, (g) => equipModule(op, g, moduleId));
}

export function performTrustGift(
  save: GameSaveData,
  op: OperatorDef,
  materialId: string,
  quantity = 1,
): GrowthTransactionResult {
  if (!Number.isSafeInteger(quantity) || quantity <= 0) {
    return { ok: false, reason: '赠礼数量无效' };
  }
  const growth = save.operatorGrowth[op.id] ?? createDefaultOperatorGrowth(op);
  if (growth.trust >= MAX_TRUST) {
    return { ok: false, reason: '信赖值已达上限' };
  }
  return executeGrowthTransaction(save, op, { materials: { [materialId]: quantity } }, (g) =>
    giveTrustGift(g, materialId, quantity),
  );
}

export function performEquipSkills(
  save: GameSaveData,
  op: OperatorDef,
  indices: readonly number[],
): GrowthTransactionResult {
  return executeGrowthTransaction(save, op, { materials: {} }, (g) => equipSkills(op, g, indices));
}
