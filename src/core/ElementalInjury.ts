import type {
  BuffDef,
  BuffEffect,
  DamageType,
  ElementalBuildupSpec,
  ElementalInjuryType,
  ElementalToleranceConfig,
} from '../data/types';
import type { ElementalGaugeState } from './types';

export interface ElementalInjuryRule {
  type: ElementalInjuryType;
  label: string;
  burstLabel: string;
  color: string;
  colorHex: number;
  defaultThreshold: number;
  bossDefaultThreshold: number;
  defaultDecayDelay: number;
  decayPerSec: number;
  intermediateBuffId: string;
  intermediateLabel: string;
  intermediateEffects: BuffEffect;
  burstBuffId: string;
  defaultBurstDuration: number;
  buildBurstEffects: (spec: ElementalBuildupSpec) => BuffEffect;
  /** Optional instant burst damage for future elemental families (e.g. scorch / necrosis). */
  burstInstantDamage?: number;
  burstDamageType?: Exclude<DamageType, 'heal'>;
}

/**
 * Registry of elemental injury families.
 * New element families can be registered here without modifying core buildup/decay/burst flow.
 */
export const ELEMENTAL_INJURY_DEFS: Readonly<Record<ElementalInjuryType, ElementalInjuryRule>> = {
  frost: {
    type: 'frost',
    label: '寒冷',
    burstLabel: '冻结',
    color: '#38BDF8',
    colorHex: 0x38bdf8,
    defaultThreshold: 1000,
    bossDefaultThreshold: 2000,
    defaultDecayDelay: 5,
    decayPerSec: 150,
    intermediateBuffId: 'buff-elemental-frost-chill',
    intermediateLabel: '寒冷',
    intermediateEffects: {
      aspdBonus: -30,
      moveSpeedMultiplier: 0.75,
    },
    burstBuffId: 'buff-elemental-frost-freeze',
    defaultBurstDuration: 3.0,
    buildBurstEffects: (spec) => ({
      freeze: {
        physicalFragile: spec.burstPhysicalFragile ?? 0.25,
      },
    }),
  },
};

export function getElementalInjuryRule(type: ElementalInjuryType): ElementalInjuryRule {
  return ELEMENTAL_INJURY_DEFS[type];
}

export function isBossEnemyId(enemyId: string): boolean {
  return enemyId === 'enemy-boss' || enemyId.startsWith('enemy-boss-');
}

export function resolveElementalThreshold(
  config: { elementalTolerance?: ElementalToleranceConfig },
  type: ElementalInjuryType,
  isBoss = false,
): number {
  const rule = getElementalInjuryRule(type);
  const tolerance = config.elementalTolerance;
  const raw =
    tolerance?.thresholdByType?.[type] ??
    tolerance?.threshold ??
    (isBoss ? rule.bossDefaultThreshold : rule.defaultThreshold);
  return Math.max(1, Number.isFinite(raw) ? raw : rule.defaultThreshold);
}

export function resolveElementalResistance(
  config: { elementalTolerance?: ElementalToleranceConfig },
  type: ElementalInjuryType,
): number {
  const tolerance = config.elementalTolerance;
  const raw = tolerance?.resistanceByType?.[type] ?? tolerance?.resistance ?? 0;
  if (!Number.isFinite(raw)) return 0;
  return Math.max(0, Math.min(1, raw));
}

export function isElementallyImmune(
  config: { elementalTolerance?: ElementalToleranceConfig },
  type: ElementalInjuryType,
): boolean {
  return Boolean(config.elementalTolerance?.immuneTypes?.includes(type));
}

export function buildElementalIntermediateBuff(rule: ElementalInjuryRule): BuffDef {
  return {
    id: rule.intermediateBuffId,
    label: rule.intermediateLabel,
    duration: Number.POSITIVE_INFINITY,
    color: rule.color,
    elementalType: rule.type,
    effects: { ...rule.intermediateEffects },
  };
}

export function buildElementalBurstBuff(
  rule: ElementalInjuryRule,
  spec: ElementalBuildupSpec,
): BuffDef {
  return {
    id: rule.burstBuffId,
    label: rule.burstLabel,
    duration: Math.max(0.1, spec.burstDuration ?? rule.defaultBurstDuration),
    color: rule.color,
    effects: rule.buildBurstEffects(spec),
  };
}

export function cloneElementalGauges(
  gauges: Partial<Record<ElementalInjuryType, ElementalGaugeState>> | undefined,
): Partial<Record<ElementalInjuryType, ElementalGaugeState>> {
  if (!gauges) return {};
  const result: Partial<Record<ElementalInjuryType, ElementalGaugeState>> = {};
  for (const [key, state] of Object.entries(gauges) as [ElementalInjuryType, ElementalGaugeState | undefined][]) {
    if (state) {
      result[key] = { ...state };
    }
  }
  return result;
}

export function getPrimaryElementalGauge(
  gauges: Partial<Record<ElementalInjuryType, ElementalGaugeState>> | undefined,
): ElementalGaugeState | undefined {
  if (!gauges) return undefined;
  let best: ElementalGaugeState | undefined;
  let bestRatio = 0;
  for (const state of Object.values(gauges)) {
    if (!state) continue;
    const isBursting = state.burstRemaining > 0 && state.burstDuration > 0;
    const ratio = isBursting
      ? 1 + state.burstRemaining / state.burstDuration
      : state.threshold > 0
        ? state.buildup / state.threshold
        : 0;
    if (ratio > bestRatio && (isBursting || state.buildup > 0)) {
      bestRatio = ratio;
      best = state;
    }
  }
  return best;
}
