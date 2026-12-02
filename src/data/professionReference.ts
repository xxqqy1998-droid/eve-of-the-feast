import { computeOperatorStats } from '../core/StatPipeline';
import { getArchetype } from './archetypes';
import { OPERATORS } from './operators';
import {
  buildGrowthModifiers, createDefaultOperatorGrowth, getLevelCap, getOperatorEliteMax, getOperatorRarity,
  LEVEL_CAPS_BY_RARITY,
} from './progression';
import type { OperatorDef, OperatorGrowthState, OperatorRarity } from './types';

type Elite = OperatorGrowthState['elite'];
type Bounds = readonly [min: number, max: number];

function bounds(values: readonly number[], digits = 0): Bounds {
  const scale = 10 ** digits;
  return [
    Math.floor(Math.min(...values) * scale + 1e-7) / scale,
    Math.ceil(Math.max(...values) * scale - 1e-7) / scale,
  ];
}

function referencePanel(op: OperatorDef, elite: Elite, level: number) {
  const modifiers = buildGrowthModifiers(op, { ...createDefaultOperatorGrowth(op), elite, level })
    .filter((modifier) => modifier.sourceKind === 'rental');
  return computeOperatorStats(op, modifiers);
}

export function getProfessionReference(baseClassId: string, rarity: OperatorRarity, archetypeId?: string) {
  const classOperators = OPERATORS.filter((op) => op.role === baseClassId);
  const branchOperators = classOperators.filter((op) => op.archetypeId === archetypeId);
  const referenceGroup = archetypeId && branchOperators.length ? branchOperators : classOperators;
  if (!referenceGroup.length) return undefined;

  const exact = referenceGroup.filter((op) => getOperatorRarity(op) === rarity);
  const closestRarity = exact.length ? rarity : referenceGroup.map(getOperatorRarity)
    .reduce((best, candidate) => Math.abs(candidate - rarity) < Math.abs(best - rarity) ? candidate : best);
  const samples = exact.length ? exact : referenceGroup.filter((op) => getOperatorRarity(op) === closestRarity);
  const usesBranch = referenceGroup === branchOperators;
  const branch = archetypeId ? getArchetype(archetypeId) : undefined;
  const rarityDelta = rarity - closestRarity;
  const estimated = rarityDelta !== 0;
  const factor = 1.15 ** rarityDelta;
  const caps: readonly number[] = LEVEL_CAPS_BY_RARITY[rarity];
  const statBounds = (values: number[], digits = 0) => {
    const scaled = values.map((value) => value * factor);
    // A single sample informs a useful starting interval without becoming a new character limit.
    return bounds(scaled.map((value) => value * 0.9).concat(scaled.map((value) => value * 1.1)), digits);
  };
  const base = {
    hp: statBounds(samples.map((op) => op.maxHp)),
    atk: statBounds(samples.map((op) => op.atk)),
    def: statBounds(samples.map((op) => op.def)),
  };

  return {
    samples,
    sampleRarity: closestRarity,
    usesBranch,
    estimated,
    growth: {
      hp: statBounds(samples.map((op) => op.growth?.hpPerLevel ?? 0), 2),
      atk: statBounds(samples.map((op) => op.growth?.atkPerLevel ?? 0), 2),
      def: statBounds(samples.map((op) => op.growth?.defPerLevel ?? 0), 2),
    },
    phases: caps.map((cap, index) => {
      const elite = index as Elite;
      const earnedLevels = caps.slice(0, index + 1).reduce((total, levelCap) => total + levelCap - 1, 0);
      const panels = samples.map((op) => {
        const sampleElite = Math.min(elite, getOperatorEliteMax(op)) as Elite;
        if (estimated) {
          return {
            cap,
            hp: op.maxHp + (op.growth?.hpPerLevel ?? 0) * earnedLevels,
            atk: op.atk + (op.growth?.atkPerLevel ?? 0) * earnedLevels,
            def: op.def + (op.growth?.defPerLevel ?? 0) * earnedLevels,
            block: op.blockCount,
            cost: Math.max(1, (op.growth?.costByElite?.[sampleElite] ?? op.cost) + rarityDelta),
          };
        }
        const level = getLevelCap(op, sampleElite);
        const full = referencePanel(op, sampleElite, level);
        return {
          cap: level,
          hp: full.maxHp.final,
          atk: full.atk.final,
          def: full.def.final,
          block: full.blockCount.final,
          cost: full.cost.final,
        };
      });
      return {
        elite,
        cap: bounds(panels.map((panel) => panel.cap)),
        start: elite === 0 ? base : undefined,
        max: {
          hp: statBounds(panels.map((panel) => panel.hp)),
          atk: statBounds(panels.map((panel) => panel.atk)),
          def: statBounds(panels.map((panel) => panel.def)),
        },
        block: branch && !usesBranch ? bounds([branch.defaultBlockCount]) : bounds(panels.map((panel) => panel.block)),
        cost: bounds(panels.map((panel) => panel.cost)),
      };
    }),
  };
}
