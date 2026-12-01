import { MAX_ENEMY_WEIGHT, MIN_ENEMY_WEIGHT, normalizeEnemyWeight } from '../data/displacementRules';
import type { DeployTerrain, EnemyDef, OperatorDef, OperatorRole } from '../data/types';

export type StatKey =
  | 'maxHp'
  | 'atk'
  | 'def'
  | 'res'
  | 'aspd'
  | 'moveSpeed'
  | 'blockCount'
  | 'weight'
  | 'tauntLevel'
  | 'cost'
  | 'redeployTime'
  | 'retreatRefundRate';

export type ModifierSourceKind =
  | 'rental'
  | 'talent'
  | 'module'
  | 'aura'
  | 'skill'
  | 'buff'
  | 'terrain'
  | 'stage'
  | 'relic';

export interface StatModifierTargetFilter {
  operatorIds?: string[];
  roles?: OperatorRole[];
  deployTypes?: DeployTerrain[];
}

export interface StatModifier {
  id: string;
  stat: StatKey;
  sourceKind: ModifierSourceKind;
  sourceLabel: string;
  /** Target side: defaults to 'operator' so team talents/relics don't accidentally buff enemies */
  targetSide?: 'operator' | 'enemy' | 'both';
  /** Stage 1: flat additive bonus added directly to base */
  flat?: number;
  /** Stage 2: additive percentage (e.g. 0.25 = +25%, -0.10 = -10%) */
  additivePct?: number;
  /** Stage 3: independent multiplier (e.g. 1.35 = x1.35) */
  multiplier?: number;
  /** Optional filter for team-wide, class-wide, or stage-wide modifiers */
  targetFilter?: StatModifierTargetFilter;
}

export interface StatModifierBreakdown {
  id: string;
  sourceKind: ModifierSourceKind;
  sourceLabel: string;
  flat: number;
  additivePct: number;
  multiplier: number;
}

export type StatTone = 'buff' | 'debuff' | 'neutral';

export interface ComputedStatDetail {
  stat: StatKey;
  base: number;
  final: number;
  flatTotal: number;
  additivePctTotal: number;
  multiplierTotal: number;
  delta: number;
  tone: StatTone;
  sources: StatModifierBreakdown[];
}

export interface OperatorComputedStats {
  maxHp: ComputedStatDetail;
  atk: ComputedStatDetail;
  def: ComputedStatDetail;
  res: ComputedStatDetail;
  aspd: ComputedStatDetail;
  attackInterval: number;
  blockCount: ComputedStatDetail;
  weight: ComputedStatDetail;
  tauntLevel: ComputedStatDetail;
  cost: ComputedStatDetail;
  redeployTime: ComputedStatDetail;
  retreatRefundRate: ComputedStatDetail;
}

export interface EnemyComputedStats {
  maxHp: ComputedStatDetail;
  atk: ComputedStatDetail;
  def: ComputedStatDetail;
  res: ComputedStatDetail;
  aspd: ComputedStatDetail;
  attackInterval: number;
  moveSpeed: ComputedStatDetail;
  weight: ComputedStatDetail;
  tauntLevel: ComputedStatDetail;
}

interface StatRule {
  min: number;
  max?: number;
  roundMode: 'int' | 'decimal1' | 'decimal2' | 'none';
  polarity: 'higher-better' | 'lower-better';
}

const STAT_RULES: Record<StatKey, StatRule> = {
  maxHp: { min: 1, roundMode: 'int', polarity: 'higher-better' },
  atk: { min: 0, roundMode: 'int', polarity: 'higher-better' },
  def: { min: 0, roundMode: 'int', polarity: 'higher-better' },
  res: { min: 0, max: 100, roundMode: 'int', polarity: 'higher-better' },
  aspd: { min: 20, max: 600, roundMode: 'int', polarity: 'higher-better' },
  moveSpeed: { min: 0.05, roundMode: 'decimal2', polarity: 'higher-better' },
  blockCount: { min: 0, roundMode: 'int', polarity: 'higher-better' },
  weight: { min: MIN_ENEMY_WEIGHT, max: MAX_ENEMY_WEIGHT, roundMode: 'int', polarity: 'higher-better' },
  tauntLevel: { min: -10, max: 10, roundMode: 'int', polarity: 'higher-better' },
  cost: { min: 0, roundMode: 'int', polarity: 'lower-better' },
  redeployTime: { min: 1, roundMode: 'decimal1', polarity: 'lower-better' },
  retreatRefundRate: { min: 0, max: 1, roundMode: 'decimal2', polarity: 'higher-better' },
};

function applyRounding(value: number, mode: StatRule['roundMode']): number {
  if (mode === 'int') return Math.round(value);
  if (mode === 'decimal1') return Math.round(value * 10) / 10;
  if (mode === 'decimal2') return Math.round(value * 100) / 100;
  return value;
}

/**
 * Checks whether an operator matches a StatModifier's optional targetFilter.
 */
export function doesModifierApplyToOperator(mod: StatModifier, def: OperatorDef): boolean {
  if (mod.targetSide === 'enemy') return false;
  const f = mod.targetFilter;
  if (!f) return true;
  if (f.operatorIds && f.operatorIds.length > 0 && !f.operatorIds.includes(def.id)) {
    return false;
  }
  if (f.roles && f.roles.length > 0 && !f.roles.includes(def.role)) {
    return false;
  }
  if (f.deployTypes && f.deployTypes.length > 0 && !f.deployTypes.includes(def.deployType)) {
    return false;
  }
  return true;
}

export function doesModifierApplyToEnemy(mod: StatModifier): boolean {
  return mod.targetSide === 'enemy' || mod.targetSide === 'both';
}

/**
 * Three-stage real-time stat computation pipeline (Module A §4):
 * Final = (Base + FlatSum) * (1 + AdditivePctSum) * IndependentMultiplierProduct
 */
export function computeStatDetail(
  stat: StatKey,
  base: number,
  modifiers: StatModifier[],
): ComputedStatDetail {
  const rule = STAT_RULES[stat];
  let flatTotal = 0;
  let additivePctTotal = 0;
  let multiplierTotal = 1;
  const sources: StatModifierBreakdown[] = [];

  for (const mod of modifiers) {
    if (mod.stat !== stat) continue;
    const flat = mod.flat ?? 0;
    const additivePct = mod.additivePct ?? 0;
    const multiplier = mod.multiplier ?? 1;

    if (flat === 0 && additivePct === 0 && multiplier === 1) continue;

    flatTotal += flat;
    additivePctTotal += additivePct;
    multiplierTotal *= multiplier;

    sources.push({
      id: mod.id,
      sourceKind: mod.sourceKind,
      sourceLabel: mod.sourceLabel,
      flat,
      additivePct,
      multiplier,
    });
  }

  const raw = (base + flatTotal) * Math.max(0, 1 + additivePctTotal) * Math.max(0, multiplierTotal);
  const clamped = rule.max !== undefined ? Math.min(rule.max, Math.max(rule.min, raw)) : Math.max(rule.min, raw);
  const final = applyRounding(clamped, rule.roundMode);
  const delta = applyRounding(final - base, rule.roundMode);

  let tone: StatTone = 'neutral';
  if (Math.abs(delta) > 0.0001) {
    const isPositive =
      rule.polarity === 'higher-better' ? final > base : final < base;
    tone = isPositive ? 'buff' : 'debuff';
  }

  return {
    stat,
    base,
    final,
    flatTotal,
    additivePctTotal,
    multiplierTotal,
    delta,
    tone,
    sources,
  };
}

export function computeOperatorStats(
  def: OperatorDef,
  modifiers: StatModifier[],
): OperatorComputedStats {
  const applicable = modifiers.filter((m) => doesModifierApplyToOperator(m, def));
  const aspd = computeStatDetail('aspd', 100, applicable);

  return {
    maxHp: computeStatDetail('maxHp', def.maxHp, applicable),
    atk: computeStatDetail('atk', def.atk, applicable),
    def: computeStatDetail('def', def.def, applicable),
    res: computeStatDetail('res', def.res, applicable),
    aspd,
    attackInterval: def.attackInterval * (100 / Math.max(20, aspd.final)),
    blockCount: computeStatDetail('blockCount', def.blockCount, applicable),
    weight: computeStatDetail('weight', 1, applicable),
    tauntLevel: computeStatDetail('tauntLevel', def.tauntLevel ?? 0, applicable),
    cost: computeStatDetail('cost', def.cost, applicable),
    redeployTime: computeStatDetail('redeployTime', def.redeployTime, applicable),
    retreatRefundRate: computeStatDetail('retreatRefundRate', 0.5, applicable),
  };
}

export function computeEnemyStats(
  def: EnemyDef,
  modifiers: StatModifier[],
): EnemyComputedStats {
  const applicable = modifiers.filter(doesModifierApplyToEnemy);
  const aspd = computeStatDetail('aspd', 100, applicable);

  return {
    maxHp: computeStatDetail('maxHp', def.maxHp, applicable),
    atk: computeStatDetail('atk', def.atk, applicable),
    def: computeStatDetail('def', def.def, applicable),
    res: computeStatDetail('res', def.res, applicable),
    aspd,
    attackInterval: def.attackInterval * (100 / Math.max(20, aspd.final)),
    moveSpeed: computeStatDetail('moveSpeed', def.moveSpeed, applicable),
    weight: computeStatDetail('weight', normalizeEnemyWeight(def.weight), applicable),
    tauntLevel: computeStatDetail('tauntLevel', def.tauntLevel ?? 0, applicable),
  };
}

export const SOURCE_KIND_LABELS: Record<ModifierSourceKind, string> = {
  rental: '出击覆写',
  talent: '干员天赋',
  module: '干员模组',
  aura: '编队光环',
  skill: '技能激活',
  buff: '状态效果',
  terrain: '地形特性',
  stage: '环境词条',
  relic: '肉鸽藏品',
};
