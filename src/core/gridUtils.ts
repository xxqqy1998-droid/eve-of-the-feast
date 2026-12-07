import type { DeployTerrain, Direction, EnemyDef, GridPos, OffsetPos, SkillDef, TileType } from '../data/types';

export const DEFAULT_ENEMY_HITBOX_RADIUS = 0.22;
export const BOSS_ENEMY_HITBOX_RADIUS = 0.28;

export function getEnemyHitboxRadius(def: Pick<EnemyDef, 'id' | 'hitboxRadius'>): number {
  if (typeof def.hitboxRadius === 'number' && Number.isFinite(def.hitboxRadius) && def.hitboxRadius > 0) {
    return def.hitboxRadius;
  }
  const isBoss = def.id === 'enemy-boss' || def.id.startsWith('enemy-boss-');
  return isBoss ? BOSS_ENEMY_HITBOX_RADIUS : DEFAULT_ENEMY_HITBOX_RADIUS;
}

export function getSkillRangeOverride(skill?: SkillDef): readonly OffsetPos[] | undefined {
  return skill?.range === 'self' ? undefined : skill?.range;
}

const SURROUNDING_TILES: readonly OffsetPos[] = [-1, 0, 1].flatMap((dx) =>
  [-1, 0, 1].filter((dy) => dx !== 0 || dy !== 0).map((dy) => ({ dx, dy })),
);

export function getSkillAuraRange(skill: SkillDef): readonly OffsetPos[] | undefined {
  if (!skill.effects.allyAura && !skill.effects.enemyAura) return undefined;
  return skill.auraRange ?? (skill.range === 'self' ? [{ dx: 0, dy: 0 }] : skill.range) ?? SURROUNDING_TILES;
}

export function getSkillRange(skill: SkillDef, attackRange: readonly OffsetPos[]): readonly OffsetPos[] | undefined {
  const auraRange = getSkillAuraRange(skill);
  if (auraRange && (skill.range !== 'self' || skill.auraRange)) return auraRange;
  if (skill.range !== undefined) return getSkillRangeOverride(skill);
  const fx = skill.effects;
  const targetsUnits = fx.atkMultiplier !== undefined || fx.aspdBonus !== undefined ||
    fx.maxTargets !== undefined || fx.aoeSplashRadius !== undefined || fx.onHitBuff !== undefined ||
    fx.activationBuff !== undefined ||
    fx.damageTypeOverride !== undefined || fx.activationDisplacement !== undefined ||
    fx.onHitDisplacement !== undefined || fx.defPenFlat !== undefined || fx.defPenPct !== undefined ||
    fx.resPenFlat !== undefined || fx.resPenPct !== undefined;
  return targetsUnits ? attackRange : undefined;
}

export function rotateOffset(offset: OffsetPos, direction: Direction): OffsetPos {
  switch (direction) {
    case 'RIGHT':
      return { dx: offset.dx, dy: offset.dy };
    case 'LEFT':
      return { dx: -offset.dx, dy: -offset.dy };
    case 'DOWN':
      return { dx: -offset.dy, dy: offset.dx };
    case 'UP':
      return { dx: offset.dy, dy: -offset.dx };
  }
}

export function getOperatorAttackTiles(
  gridX: number,
  gridY: number,
  range: readonly OffsetPos[],
  direction: Direction,
  cols: number,
  rows: number,
): GridPos[] {
  const result: GridPos[] = [];
  for (const offset of range) {
    const rotated = rotateOffset(offset, direction);
    const tx = gridX + rotated.dx;
    const ty = gridY + rotated.dy;
    if (tx >= 0 && tx < cols && ty >= 0 && ty < rows) {
      result.push({ x: tx, y: ty });
    }
  }
  return result;
}

export function isPointInTileSet(x: number, y: number, tiles: readonly GridPos[]): boolean {
  for (const t of tiles) {
    if (Math.abs(x - t.x) <= 0.52 && Math.abs(y - t.y) <= 0.52) {
      return true;
    }
  }
  return false;
}

/**
 * Checks whether an enemy circle centered at `(x, y)` with `radius` intersects any `[t.x ± 0.5, t.y ± 0.5]` tile square.
 * Allows operators covering either side of a two-tile boundary to target units sitting between tiles cleanly.
 */
export function isCircleInTileSet(
  x: number,
  y: number,
  radius: number,
  tiles: readonly GridPos[],
): boolean {
  const safeRadius = Math.max(0, radius);
  const rSq = safeRadius * safeRadius;
  for (const t of tiles) {
    const dx = Math.max(0, Math.abs(x - t.x) - 0.5);
    const dy = Math.max(0, Math.abs(y - t.y) - 0.5);
    if (dx * dx + dy * dy <= rSq) {
      return true;
    }
  }
  return false;
}

export function canDeployOnTile(deployType: DeployTerrain, tileType: TileType): boolean {
  if (
    tileType === 'wall' ||
    tileType === 'spawn' ||
    tileType === 'goal' ||
    tileType === 'pit' ||
    tileType === 'no_deploy_ground'
  ) {
    return false;
  }
  if (deployType === 'all') {
    return tileType === 'ground' || tileType === 'high';
  }
  return deployType === tileType;
}

export function distanceBetween(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.hypot(dx, dy);
}

export function computeRemainingRouteDistance(
  x: number,
  y: number,
  waypoints: GridPos[],
  nextWaypointIndex: number,
): number {
  if (nextWaypointIndex >= waypoints.length) {
    return 0;
  }
  let dist = distanceBetween(x, y, waypoints[nextWaypointIndex].x, waypoints[nextWaypointIndex].y);
  for (let i = nextWaypointIndex; i < waypoints.length - 1; i++) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    dist += distanceBetween(a.x, a.y, b.x, b.y);
  }
  return dist;
}
