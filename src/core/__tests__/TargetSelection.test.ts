import { describe, expect, it } from 'vitest';
import { ENEMY_MAP } from '../../data/enemies';
import { OPERATOR_MAP } from '../../data/operators';
import type { EnemyDef, OperatorDef } from '../../data/types';
import { computeEnemyStats, computeOperatorStats, type StatModifier } from '../StatPipeline';
import {
  computeRevealedEnemyIds,
  selectEnemyTarget,
  selectOperatorTargets,
} from '../TargetSelection';
import type { BuffInstance, EnemyInstance, OperatorInstance } from '../types';

function makeOp(
  id: string,
  overrides: {
    baseId?: string;
    gridX?: number;
    gridY?: number;
    direction?: OperatorInstance['direction'];
    deployOrder?: number;
    blockedEnemyIds?: string[];
    defOverrides?: Partial<OperatorDef>;
    buffs?: BuffInstance[];
    modifiers?: StatModifier[];
  } = {},
): OperatorInstance {
  const baseDef = OPERATOR_MAP[overrides.baseId ?? 'op-croissant'];
  const def: OperatorDef = { ...baseDef, ...overrides.defOverrides };
  const computedStats = computeOperatorStats(def, overrides.modifiers ?? []);
  const opBuffs = overrides.buffs ?? [];
  return {
    instanceId: id,
    def,
    gridX: overrides.gridX ?? 2,
    gridY: overrides.gridY ?? 1,
    direction: overrides.direction ?? 'LEFT',
    deployOrder: overrides.deployOrder ?? 1,
    countsTowardDeployLimit: true,
    hp: computedStats.maxHp.final,
    maxHp: computedStats.maxHp.final,
    baseShield: 0,
    shield: 0,
    maxShield: 0,
    attackCooldown: 0,
    attackState: 'idle',
    windupRemaining: 0,
    windupDuration: 0,
    windupTargetIds: [],
    computedStats,
    skills: [],
    buffs: opBuffs,
    blockedEnemyIds: overrides.blockedEnemyIds ?? [],
    isCamouflaged: opBuffs.some((b) => b.effects.camouflage),
    isStunned: opBuffs.some((b) => b.effects.stun),
    isBound: opBuffs.some((b) => b.effects.bind),
    isSleeping: opBuffs.some((b) => b.effects.sleep),
    isLevitated: opBuffs.some((b) => b.effects.levitate),
    isFrozen: opBuffs.some((b) => b.effects.freeze),
    elementalGauges: {},
    hitFlashTimer: 0,
    attackAnimTimer: 0,
    spawnAnimTimer: 0,
  };
}

function makeEnemy(
  id: string,
  overrides: {
    baseId?: string;
    x?: number;
    y?: number;
    hp?: number;
    remainingDistance?: number;
    blockedByOperatorId?: string | null;
    defOverrides?: Partial<EnemyDef>;
    buffs?: BuffInstance[];
    modifiers?: StatModifier[];
  } = {},
): EnemyInstance {
  const baseDef = ENEMY_MAP[overrides.baseId ?? 'enemy-gingerbread'];
  const def: EnemyDef = { ...baseDef, ...overrides.defOverrides };
  const computedStats = computeEnemyStats(def, overrides.modifiers ?? []);
  const enemyBuffs = overrides.buffs ?? [];
  return {
    instanceId: id,
    def,
    routeId: 'r1',
    waypoints: [
      { x: 0, y: 1 },
      { x: 5, y: 1 },
    ],
    nextWaypointIndex: 1,
    x: overrides.x ?? 1,
    y: overrides.y ?? 1,
    hp: overrides.hp ?? computedStats.maxHp.final,
    maxHp: computedStats.maxHp.final,
    baseShield: def.initialShield ?? 0,
    shield: def.initialShield ?? 0,
    maxShield: def.initialShield ?? 0,
    attackCooldown: 0,
    attackState: 'idle',
    windupRemaining: 0,
    windupDuration: 0,
    windupTargetId: null,
    windupIsRanged: false,
    computedStats,
    blockedByOperatorId: overrides.blockedByOperatorId ?? null,
    isRevealed: !def.isStealth,
    isAttackingRanged: false,
    attackPauseTimer: 0,
    postCastRushRemaining: 0,
    postCastRushSpeedMultiplier: 1,
    facingLeft: false,
    hitFlashTimer: 0,
    attackAnimTimer: 0,
    remainingDistance: overrides.remainingDistance ?? 3,
    isStunned: enemyBuffs.some((b) => b.effects.stun),
    isBound: enemyBuffs.some((b) => b.effects.bind),
    isSleeping: enemyBuffs.some((b) => b.effects.sleep),
    isLevitated: enemyBuffs.some((b) => b.effects.levitate),
    isFrozen: enemyBuffs.some((b) => b.effects.freeze),
    elementalGauges: {},
    displacementVx: 0,
    displacementVy: 0,
    displacementDistanceRemaining: 0,
    displacementRemaining: 0,
    remainingCheckpoints: [],
    remainingCheckpointWaits: [],
    waypointWaitRemaining: 0,
    buffs: overrides.buffs ?? [],
    // 敌方主动技能 / 领域光环的运行态：选敌逻辑不关心它们，但类型要求完整。
    skillStates: (def.activeSkills ?? []).map((skill) => ({
      id: skill.id,
      cooldown: skill.firstCastDelay ?? Number.POSITIVE_INFINITY,
      windupRemaining: 0,
      castCount: 0,
      triggered: [],
      points: [],
    })),
    auraTimer: 0,
    auraActive: false,
  };
}

describe('TargetSelection dual-end taunt, priority, stealth/camouflage & reveal matrix', () => {
  it('filters dead, untargetable, out-of-range, flying (!canTargetAir), and unrevealed stealth enemies', () => {
    const meleeOp = makeOp('op-1', {
      baseId: 'op-croissant',
      gridX: 2,
      gridY: 1,
      blockedEnemyIds: ['en-blocked-stealth'],
    });
    const attackTiles = [
      { x: 1, y: 1 },
      { x: 2, y: 1 },
    ];

    const enemies = [
      makeEnemy('en-dead', { x: 1, y: 1, hp: 0 }),
      makeEnemy('en-untargetable', { x: 1, y: 1, defOverrides: { untargetable: true } }),
      makeEnemy('en-flying', { baseId: 'enemy-drone', x: 1, y: 1 }),
      makeEnemy('en-stealth-hidden', { baseId: 'enemy-truffle-assassin', x: 1, y: 1 }),
      makeEnemy('en-out-of-range', { x: 4, y: 1 }),
      makeEnemy('en-blocked-stealth', {
        baseId: 'enemy-truffle-assassin',
        x: 2,
        y: 1,
        blockedByOperatorId: 'op-1',
        remainingDistance: 2,
      }),
      makeEnemy('en-normal', { x: 1, y: 1, remainingDistance: 3 }),
    ];

    const revealed = computeRevealedEnemyIds([meleeOp], enemies, 6, 3);
    expect(revealed.has('en-stealth-hidden')).toBe(false);
    expect(revealed.has('en-blocked-stealth')).toBe(true);

    const picked = selectOperatorTargets(meleeOp, enemies, attackTiles, revealed, 4);
    expect(picked.map((e) => e.instanceId)).toEqual(['en-blocked-stealth', 'en-normal']);
  });

  it('uncovers stealth enemies inside a revealer operator range even when unblocked', () => {
    const sniper = makeOp('op-sniper', { baseId: 'op-macaron', gridX: 3, gridY: 0 });
    const mintRevealer = makeOp('op-mint', {
      baseId: 'op-mint',
      gridX: 1,
      gridY: 0,
      direction: 'RIGHT',
      defOverrides: {
        revealsStealth: true,
        range: [{ dx: 0, dy: 1 }], // facing RIGHT -> (1, 0) + (0, 1) = (1, 1)
      },
    });

    const assassin = makeEnemy('en-stealth', {
      baseId: 'enemy-truffle-assassin',
      x: 1,
      y: 1,
    });

    // Without Mint's reveal zone: sniper cannot target stealth assassin
    const beforeReveal = computeRevealedEnemyIds([sniper], [assassin], 6, 3);
    expect(selectOperatorTargets(sniper, [assassin], [{ x: 1, y: 1 }], beforeReveal, 1)).toEqual([]);

    // With Mint active: stealth enemy inside Mint's range is revealed for the whole team
    const withMint = computeRevealedEnemyIds([sniper, mintRevealer], [assassin], 6, 3);
    expect(withMint.has('en-stealth')).toBe(true);
    expect(selectOperatorTargets(sniper, [assassin], [{ x: 1, y: 1 }], withMint, 1).map((e) => e.instanceId)).toEqual([
      'en-stealth',
    ]);

    // If Mint gets stunned, her reveal aura suspends immediately
    const stunnedMint = makeOp('op-mint', {
      baseId: 'op-mint',
      gridX: 1,
      gridY: 0,
      direction: 'RIGHT',
      defOverrides: { revealsStealth: true, range: [{ dx: 0, dy: 1 }] },
      buffs: [
        {
          id: 'stun',
          label: 'Stun',
          color: '#FACC15',
          duration: 1,
          remaining: 1,
          tickTimer: 0.5,
          effects: { stun: true },
        },
      ],
    });
    const whileStunned = computeRevealedEnemyIds([sniper, stunnedMint], [assassin], 6, 3);
    expect(whileStunned.has('en-stealth')).toBe(false);
  });

  it('orders operator targets strictly by tauntLevel > targetPriority > blockedBySelf > remainingDistance', () => {
    const tiles = [
      { x: 1, y: 1 },
      { x: 2, y: 1 },
    ];
    const baseOp = (priority: OperatorDef['targetPriority'], blockedIds: string[] = []) =>
      makeOp('op-dps', {
        baseId: 'op-macaron',
        gridX: 3,
        gridY: 1,
        blockedEnemyIds: blockedIds,
        defOverrides: { targetPriority: priority, prioritizeAir: false },
      });

    const nearNormal = makeEnemy('en-near', { x: 2, y: 1, remainingDistance: 1.0, defOverrides: { def: 300, weight: 1 } });
    const farTaunt = makeEnemy('en-taunt', { baseId: 'enemy-wafer-taunt', x: 1, y: 1, remainingDistance: 4.0 });
    const lowDefUnit = makeEnemy('en-squishy', { x: 1, y: 1, remainingDistance: 3.0, defOverrides: { def: 30, weight: 1 } });
    const heavyUnit = makeEnemy('en-heavy', { x: 1, y: 1, remainingDistance: 3.5, defOverrides: { def: 400, weight: 5 } });
    const drone = makeEnemy('en-air', { baseId: 'enemy-drone', x: 1, y: 1, remainingDistance: 3.8 });
    const blockedUnit = makeEnemy('en-blocked', { x: 2, y: 1, remainingDistance: 2.5, blockedByOperatorId: 'op-dps', defOverrides: { def: 200, weight: 1 } });

    const allRevealed = new Set(['en-near', 'en-taunt', 'en-squishy', 'en-heavy', 'en-air', 'en-blocked']);

    // 1. Taunt +1 always beats every other non-taunt target regardless of priority tag
    expect(
      selectOperatorTargets(
        baseOp('air'),
        [nearNormal, drone, farTaunt],
        tiles,
        allRevealed,
        1,
      )[0].instanceId,
    ).toBe('en-taunt');

    // 2. Without taunt override: targetPriority preferences govern order
    expect(
      selectOperatorTargets(baseOp('air'), [nearNormal, drone], tiles, allRevealed, 1)[0].instanceId,
    ).toBe('en-air');

    expect(
      selectOperatorTargets(baseOp('lowestDef'), [nearNormal, lowDefUnit, heavyUnit], tiles, allRevealed, 1)[0]
        .instanceId,
    ).toBe('en-squishy');

    expect(
      selectOperatorTargets(baseOp('highestWeight'), [nearNormal, lowDefUnit, heavyUnit], tiles, allRevealed, 1)[0]
        .instanceId,
    ).toBe('en-heavy');

    expect(
      selectOperatorTargets(baseOp('unblocked', ['op-dps']), [blockedUnit, nearNormal], tiles, allRevealed, 1)[0]
        .instanceId,
    ).toBe('en-near');

    // 3. With default priority: blocked by self > closest remainingDistance to blue gate
    expect(
      selectOperatorTargets(baseOp('default', ['en-blocked']), [nearNormal, blockedUnit], tiles, allRevealed, 1)[0]
        .instanceId,
    ).toBe('en-blocked');
  });

  it('orders enemy targets by blocked melee > tauntLevel > deployOrder while respecting camouflage, invulnerable & ignoreBlock', () => {
    const earlyVanguard = makeOp('op-vanguard', {
      baseId: 'op-croissant',
      gridX: 2,
      gridY: 1,
      deployOrder: 1,
    });
    const midDefender = makeOp('op-defender', {
      baseId: 'op-pudding',
      gridX: 2,
      gridY: 1,
      deployOrder: 2, // tauntLevel +1
    });
    const lateSniper = makeOp('op-sniper', {
      baseId: 'op-macaron',
      gridX: 2,
      gridY: 0,
      deployOrder: 3, // tauntLevel 0, higher deployOrder than defender
    });
    const lateCamoMedic = makeOp('op-medic', {
      baseId: 'op-strawberry',
      gridX: 1,
      gridY: 0,
      deployOrder: 4,
      buffs: [
        {
          id: 'camo',
          label: 'Camouflage',
          color: '#F472B6',
          duration: 10,
          remaining: 10,
          tickTimer: 0.5,
          effects: { camouflage: true },
        },
      ],
    });
    const lateInvuln = makeOp('op-invuln', {
      baseId: 'op-mint',
      gridX: 2,
      gridY: 0,
      deployOrder: 5,
      buffs: [
        {
          id: 'invuln',
          label: 'Invulnerable',
          color: '#FFFFFF',
          duration: 5,
          remaining: 5,
          tickTimer: 0.5,
          effects: { invulnerable: true },
        },
      ],
    });

    const casterEnemy = makeEnemy('en-caster', {
      baseId: 'enemy-caster',
      x: 1,
      y: 1,
    });

    // 1. Defender (taunt +1, deployOrder 2) beats later sniper (taunt 0, deployOrder 3), camo medic (4), & invuln (5)
    expect(
      selectEnemyTarget(casterEnemy, [earlyVanguard, midDefender, lateSniper, lateCamoMedic, lateInvuln])
        ?.instanceId,
    ).toBe('op-defender');

    // 2. Equal taunt: later deployOrder wins; camouflaged medic (deployOrder 4) is skipped in favor of sniper (deployOrder 3)
    expect(
      selectEnemyTarget(casterEnemy, [earlyVanguard, lateSniper, lateCamoMedic])?.instanceId,
    ).toBe('op-sniper');

    // 3. Blocked melee always targets blocker unless ignoreBlockRangedTarget is true
    const blockedCaster = makeEnemy('en-caster-blocked', {
      baseId: 'enemy-caster',
      x: 2,
      y: 1,
      blockedByOperatorId: 'op-vanguard',
    });
    expect(selectEnemyTarget(blockedCaster, [earlyVanguard, lateSniper])?.instanceId).toBe('op-vanguard');

    // 4. With ignoreBlockRangedTarget: blocked enemy still shoots high-ground sniper first!
    const ignoringCaster = makeEnemy('en-ignore', {
      baseId: 'enemy-caster',
      x: 2,
      y: 1,
      blockedByOperatorId: 'op-vanguard',
      defOverrides: { ignoreBlockRangedTarget: true },
    });
    expect(selectEnemyTarget(ignoringCaster, [earlyVanguard, lateSniper])?.instanceId).toBe('op-sniper');

    // 5. No high-ground permitted (canAttackHighGround: false) skips high-ground ops
    const lowRanged = makeEnemy('en-low', {
      baseId: 'enemy-caster',
      x: 1,
      y: 1,
      defOverrides: { canAttackHighGround: false },
    });
    expect(selectEnemyTarget(lowRanged, [earlyVanguard, lateSniper])?.instanceId).toBe('op-vanguard');
  });

  it('uses circle-vs-tile-square hitbox overlap across adjacent tiles and larger boss radius', () => {
    const leftOp = makeOp('op-left', { baseId: 'op-macaron', gridX: 4, gridY: 0, direction: 'DOWN' });
    const rightOp = makeOp('op-right', { baseId: 'op-macaron', gridX: 5, gridY: 0, direction: 'DOWN' });
    const farOp = makeOp('op-far', { baseId: 'op-macaron', gridX: 3, gridY: 0, direction: 'DOWN' });

    // Normal enemy radius is 0.22: at x = 4.55 its tile overlap spans [4.33, 4.77], intersecting both (4,1) [3.5..4.5] and (5,1) [4.5..5.5]
    const boundaryMob = makeEnemy('en-boundary', { x: 4.55, y: 1 });
    const revealedMob = computeRevealedEnemyIds([leftOp, rightOp, farOp], [boundaryMob], 8, 3);
    expect(selectOperatorTargets(leftOp, [boundaryMob], [{ x: 4, y: 1 }], revealedMob, 1).map((e) => e.instanceId)).toEqual(['en-boundary']);
    expect(selectOperatorTargets(rightOp, [boundaryMob], [{ x: 5, y: 1 }], revealedMob, 1).map((e) => e.instanceId)).toEqual(['en-boundary']);
    expect(selectOperatorTargets(farOp, [boundaryMob], [{ x: 3, y: 1 }], revealedMob, 1)).toEqual([]);

    // At x = 4.75: normal enemy [4.53, 4.97] misses (4,1) [3.5..4.5], while boss radius 0.28 [4.47, 5.03] overlaps (4,1)
    const normalEdge = makeEnemy('en-normal-edge', { x: 4.75, y: 1 });
    const bossEdge = makeEnemy('en-boss-edge', { baseId: 'enemy-boss-ringpull', x: 4.75, y: 1 });
    const revealedEdge = computeRevealedEnemyIds([leftOp], [normalEdge, bossEdge], 8, 3);
    expect(selectOperatorTargets(leftOp, [normalEdge, bossEdge], [{ x: 4, y: 1 }], revealedEdge, 4).map((e) => e.instanceId)).toEqual([
      'en-boss-edge',
    ]);
  });
});
