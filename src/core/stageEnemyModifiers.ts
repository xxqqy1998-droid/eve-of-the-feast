import type { StageDef } from '../data/types';
import type { StatKey, StatModifier } from './StatPipeline';

export function buildChallengeStageModifiers(stage: StageDef): StatModifier[] {
  if (stage.stageKind !== 'challenge' || !stage.challengeRule) return [];
  const rule = stage.challengeRule;
  const sourceLabel = rule.title;
  const mods: StatModifier[] = [];
  const pairs: readonly [StatKey, number | undefined][] = [
    ['maxHp', rule.enemyHpMultiplier],
    ['atk', rule.enemyAtkMultiplier],
    ['def', rule.enemyDefMultiplier],
    ['moveSpeed', rule.enemyMoveSpeedMultiplier],
  ];
  for (const [stat, multiplier] of pairs) {
    if (multiplier !== undefined && multiplier !== 1) {
      mods.push({
        id: `stage:challenge:${stat}`,
        stat,
        sourceKind: 'stage',
        sourceLabel,
        targetSide: 'enemy',
        multiplier,
      });
    }
  }
  return mods;
}
