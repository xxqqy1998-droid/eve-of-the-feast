import type { GridPos, OperatorTargetPriority } from '../data/types';
import { canUnitAttack, isUnitLevitated, isUnitSleeping } from './CombatMechanics';
import {
  distanceBetween,
  getEnemyHitboxRadius,
  getOperatorAttackTiles,
  isCircleInTileSet,
} from './gridUtils';
import type { EnemyInstance, OperatorInstance } from './types';

export function isEnemyAirborne(enemy: Pick<EnemyInstance, 'def' | 'buffs'>): boolean {
  return Boolean(enemy.def.isFlying || isUnitLevitated(enemy.buffs));
}

export function isOperatorCamouflaged(op: OperatorInstance): boolean {
  return op.buffs.some((b) => b.effects.camouflage);
}

export function isOperatorUntargetable(op: OperatorInstance): boolean {
  return isUnitSleeping(op.buffs) || op.buffs.some((b) => b.effects.invulnerable || b.effects.untargetable);
}

export function isOperatorStealthRevealer(op: OperatorInstance): boolean {
  if (op.hp <= 0 || !canUnitAttack(op.buffs)) return false;
  return Boolean(op.def.revealsStealth || op.buffs.some((b) => b.effects.reveal));
}

export function resolveOperatorTargetPriority(op: OperatorInstance): OperatorTargetPriority {
  if (op.def.targetPriority && op.def.targetPriority !== 'default') {
    return op.def.targetPriority;
  }
  if (op.def.prioritizeAir) {
    return 'air';
  }
  return 'default';
}

/**
 * Computes the set of stealth enemy instanceIds currently uncovered either by
 * being physically blocked or standing inside any active operator's reveal zone.
 */
export function computeRevealedEnemyIds(
  operators: readonly OperatorInstance[],
  enemies: readonly EnemyInstance[],
  stageCols: number,
  stageRows: number,
): Set<string> {
  const revealed = new Set<string>();
  const revealers = operators.filter(isOperatorStealthRevealer);
  const revealerZones = revealers.map((op) => ({
    op,
    tiles: getOperatorAttackTiles(op.gridX, op.gridY, op.def.range, op.direction, stageCols, stageRows),
    blockedSet: new Set(op.blockedEnemyIds),
  }));

  for (const enemy of enemies) {
    if (enemy.hp <= 0) continue;
    if (!enemy.def.isStealth || enemy.blockedByOperatorId !== null) {
      revealed.add(enemy.instanceId);
      continue;
    }
    for (const zone of revealerZones) {
      if (
        zone.blockedSet.has(enemy.instanceId) ||
        isCircleInTileSet(enemy.x, enemy.y, getEnemyHitboxRadius(enemy.def), zone.tiles)
      ) {
        revealed.add(enemy.instanceId);
        break;
      }
    }
  }

  return revealed;
}

/**
 * Checks whether an enemy satisfies filtering rules for a given operator (Module A §3.1):
 * - hp > 0 and !untargetable
 * - air capability check
 * - stealth uncovered (blocked or inside revealedEnemyIds)
 * - inside attackTiles or (when includeBlocked) actively blocked by the operator
 */
export function isEnemyTargetableByOperator(
  op: OperatorInstance,
  enemy: EnemyInstance,
  attackTiles: readonly GridPos[],
  revealedEnemyIds: ReadonlySet<string>,
  includeBlocked = true,
): boolean {
  if (enemy.hp <= 0) return false;
  if (isUnitSleeping(enemy.buffs)) return false;
  if (enemy.def.untargetable || enemy.buffs.some((b) => b.effects.untargetable)) return false;
  if (isEnemyAirborne(enemy) && !op.def.canTargetAir) return false;
  if (
    enemy.def.isStealth &&
    enemy.blockedByOperatorId === null &&
    !revealedEnemyIds.has(enemy.instanceId)
  ) {
    return false;
  }
  if (includeBlocked && op.blockedEnemyIds.includes(enemy.instanceId)) return true;
  return isCircleInTileSet(enemy.x, enemy.y, getEnemyHitboxRadius(enemy.def), attackTiles);
}

/**
 * Checks whether an operator can be targeted by an enemy's ranged/free attack (Module A §3.2):
 * - hp > 0 and !invulnerable/untargetable
 * - !camouflage (immune to enemy ranged lock-on)
 * - high ground permission and Euclidean attack range
 */
export function isOperatorTargetableByEnemy(
  enemy: EnemyInstance,
  op: OperatorInstance,
  rangeMargin = 0,
): boolean {
  if (op.hp <= 0) return false;
  if (isOperatorUntargetable(op)) return false;
  if (isOperatorCamouflaged(op)) return false;
  if (!enemy.def.canAttackHighGround && op.def.deployType === 'high') return false;
  return distanceBetween(enemy.x, enemy.y, op.gridX, op.gridY) <= enemy.def.attackRange + rangeMargin;
}

/**
 * Compares two valid enemy targets using the configurable multi-tier priority matrix (Module A §3.1):
 * 1. enemy effectiveTauntLevel (descending)
 * 2. operator targetPriority preference ('air' / 'lowestDef' / 'highestWeight' / 'unblocked')
 * 3. actively blocked by this operator (descending)
 * 4. remainingDistance to Blue Gate (ascending)
 */
export function compareOperatorTargetCandidates(
  a: EnemyInstance,
  b: EnemyInstance,
  priority: OperatorTargetPriority,
  blockedSet: ReadonlySet<string>,
): number {
  const tauntDiff = b.computedStats.tauntLevel.final - a.computedStats.tauntLevel.final;
  if (tauntDiff !== 0) return tauntDiff;

  if (priority === 'air') {
    const airDiff = (isEnemyAirborne(b) ? 1 : 0) - (isEnemyAirborne(a) ? 1 : 0);
    if (airDiff !== 0) return airDiff;
  } else if (priority === 'lowestDef') {
    const defDiff = a.computedStats.def.final - b.computedStats.def.final;
    if (defDiff !== 0) return defDiff;
  } else if (priority === 'highestWeight') {
    const weightDiff = b.computedStats.weight.final - a.computedStats.weight.final;
    if (weightDiff !== 0) return weightDiff;
  } else if (priority === 'unblocked') {
    const unblockedDiff =
      (b.blockedByOperatorId === null ? 1 : 0) - (a.blockedByOperatorId === null ? 1 : 0);
    if (unblockedDiff !== 0) return unblockedDiff;
  }

  const aBlocked = blockedSet.has(a.instanceId) ? 1 : 0;
  const bBlocked = blockedSet.has(b.instanceId) ? 1 : 0;
  if (aBlocked !== bBlocked) return bBlocked - aBlocked;

  return a.remainingDistance - b.remainingDistance;
}

/**
 * Selects up to `maxTargets` enemy targets for an operator using Module A §3.1.
 */
export function selectOperatorTargets(
  op: OperatorInstance,
  enemies: readonly EnemyInstance[],
  attackTiles: readonly GridPos[],
  revealedEnemyIds: ReadonlySet<string>,
  maxTargets: number,
  includeBlocked = true,
): EnemyInstance[] {
  const blockedSet = new Set(op.blockedEnemyIds);
  const priority = resolveOperatorTargetPriority(op);

  const candidates = enemies.filter((enemy) =>
    isEnemyTargetableByOperator(op, enemy, attackTiles, revealedEnemyIds, includeBlocked),
  );

  candidates.sort((a, b) => compareOperatorTargetCandidates(a, b, priority, blockedSet));
  return candidates.slice(0, maxTargets);
}

/**
 * Selects the primary operator target for an enemy's ranged/free attack using Module A §3.2:
 * - If blocked and enemy doesn't ignore blockers, attacks its live blocker.
 * - Otherwise sorts valid ranged targets by:
 *   1. (optional ignoreBlockRangedTarget) high-ground targets preferred over ground targets
 *   2. operator effectiveTauntLevel (descending)
 *   3. operator deployOrder (descending: most recently deployed operator targeted first)
 */
export function selectEnemyTarget(
  enemy: EnemyInstance,
  operators: readonly OperatorInstance[],
): OperatorInstance | null {
  const blocker =
    enemy.blockedByOperatorId !== null
      ? operators.find(
          (op) =>
            op.instanceId === enemy.blockedByOperatorId &&
            op.hp > 0 &&
            !isOperatorUntargetable(op),
        ) ?? null
      : null;

  if (blocker && !enemy.def.ignoreBlockRangedTarget) {
    return blocker;
  }

  if (enemy.def.attackRange <= 0) {
    return blocker;
  }

  const rangedCandidates = operators.filter((op) => isOperatorTargetableByEnemy(enemy, op));
  if (rangedCandidates.length === 0) {
    return blocker;
  }

  rangedCandidates.sort((a, b) => {
    if (enemy.def.ignoreBlockRangedTarget) {
      const highDiff =
        (b.def.deployType === 'high' ? 1 : 0) - (a.def.deployType === 'high' ? 1 : 0);
      if (highDiff !== 0) return highDiff;
    }

    const tauntDiff = b.computedStats.tauntLevel.final - a.computedStats.tauntLevel.final;
    if (tauntDiff !== 0) return tauntDiff;

    return b.deployOrder - a.deployOrder;
  });

  return rangedCandidates[0];
}
