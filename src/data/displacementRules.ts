export const DISPLACEMENT_FORCE_LABELS = ['小力', '中力', '大力', '超大力', '极大力'] as const;
export const MIN_ENEMY_WEIGHT = 1;
export const MAX_ENEMY_WEIGHT = 4;

export function normalizeEnemyWeight(weight = MIN_ENEMY_WEIGHT): number {
  return Math.max(MIN_ENEMY_WEIGHT, Math.min(MAX_ENEMY_WEIGHT, Math.round(weight)));
}

export function normalizeDisplacementForce(force: number): number {
  return Math.max(1, Math.min(DISPLACEMENT_FORCE_LABELS.length, Math.round(force)));
}

export function getDisplacementForceLabel(force: number): string {
  return DISPLACEMENT_FORCE_LABELS[normalizeDisplacementForce(force) - 1];
}
