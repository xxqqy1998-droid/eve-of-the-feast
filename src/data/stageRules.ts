import type { StageDef } from './types';

export const DEFAULT_COST_REGEN_PER_SEC = 1;

export function getStageCostRegen(stage: Pick<StageDef, 'costRegenPerSec'>): number {
  return stage.costRegenPerSec ?? DEFAULT_COST_REGEN_PER_SEC;
}
