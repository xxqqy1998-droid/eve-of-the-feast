import { describe, expect, it } from 'vitest';
import { ENEMY_MAP } from '../../data/enemies';
import { OPERATOR_MAP } from '../../data/operators';
import { buildBattleSquadMember, createDefaultOperatorGrowth } from '../../data/progression';
import { validateStageDef } from '../../data/stageEditor';
import {
  ABYSS_PUSH_STAGE,
  CRATE_MAZE_STAGE,
  DUAL_LANE_STAGE,
  FORTRESS_STAGE,
  SANDBOX_STAGE,
  SANDBOX_STAGES,
  SHADOW_MAZE_STAGE,
  SHIELD_TRIAL_STAGE,
  WORKSHOP_FINALE_STAGE,
} from '../../data/stages';
import type { AnnihilationStageRule, Direction, SkillDef, StageDef } from '../../data/types';
import type { BattleSquadMember } from '../types';
import { BattleEngine } from '../BattleEngine';
import { getOperatorAttackTiles, getSkillRange } from '../gridUtils';

function createCustomStage(overrides: Partial<StageDef> = {}): StageDef {
  return {
    id: 'test-stage',
    code: 'T-01',
    name: 'Test Stage',
    subtitle: 'Unit test',
    description: 'Unit test stage',
    cols: 6,
    rows: 3,
    initialCost: 20,
    maxCost: 99,
    costRegenPerSec: 1.0,
    initialLife: 5,
    tiles: [
      ['wall', 'high', 'high', 'high', 'high', 'wall'],
      ['spawn', 'ground', 'ground', 'ground', 'ground', 'goal'],
      ['wall', 'high', 'high', 'high', 'high', 'wall'],
    ],
    routes: [
      {
        id: 'r-main',
        label: 'Main',
        isAirRoute: false,
        waypoints: [
          { x: 0, y: 1 },
          { x: 5, y: 1 },
        ],
      },
    ],
    spawns: [],
    ...overrides,
  };
}

function createAnnihilationStage(rule: Partial<AnnihilationStageRule> = {}): StageDef {
  return createCustomStage({
    spawns: [
      { id: 'wave-one', enemyId: 'enemy-gingerbread', routeId: 'r-main', startTime: 0, count: 1, interval: 0 },
    ],
    annihilationRule: {
      difficultyTier: 3,
      difficultyLabel: 'Extreme',
      resourceFocus: ['currency'],
      mode: 'multi_wave',
      maxWaves: 3,
      wavePrepIntervalSec: 1,
      escalation: {
        hpPctPerWave: 50,
        atkPctPerWave: 25,
        defPctPerWave: 25,
        moveSpeedPctPerWave: 20,
        maxScale: 1.75,
      },
      waveTemplates: [{
        waveLabel: 'Reinforcements',
        entries: [{ enemyId: 'enemy-gingerbread', routeId: 'r-main', delaySec: 0, count: 1, interval: 0 }],
      }],
      killRewardTiers: [],
      ...rule,
    },
  });
}

function advanceEngine(engine: BattleEngine, seconds: number, stepSize = 0.05): void {
  const steps = Math.round(seconds / stepSize);
  for (let i = 0; i < steps; i++) {
    engine.step(stepSize);
  }
}

describe('BattleEngine core rules & regression simulations', () => {
  it('registers and validates both extended sandbox maps', () => {
    const expectedSizes = [['SB-09', 14, 8], ['SB-10', 16, 10]] as const;
    for (const [code, cols, rows] of expectedSizes) {
      const stage = SANDBOX_STAGES.find((entry) => entry.code === code)!;
      expect(stage).toMatchObject({ cols, rows });
      expect(validateStageDef(stage, new Set(Object.keys(ENEMY_MAP)))).toEqual({
        valid: true,
        issues: [],
      });
    }
  });

  it('reroutes SB-09 through the south lane and protects the last path to the goal', () => {
    const stage = SANDBOX_STAGES.find((entry) => entry.code === 'SB-09')!;
    const engine = new BattleEngine(stage, []);
    const northPath = () => engine.getSnapshot().dynamicRoutes.find((route) => route.id === 'sb9-north')!.waypoints;

    expect(northPath()).toContainEqual({ x: 11, y: 1 });
    expect(engine.placeCrate(8, 1)).not.toBeNull();
    expect(northPath()).toContainEqual({ x: 5, y: 6 });
    expect(engine.placeCrate(12, 5)).toBeNull();
  });

  const largeSandboxPlans: [string, [string, number, number, Direction][]][] = [
    ['SB-09', [
      ['op-pudding', 12, 5, 'LEFT'],
      ['op-croissant', 10, 5, 'LEFT'],
      ['op-blueberry', 11, 6, 'UP'],
      ['op-strawberry', 12, 6, 'UP'],
      ['op-macaron', 10, 6, 'UP'],
      ['op-mint', 10, 4, 'DOWN'],
    ]],
    ['SB-10', [
      ['op-croissant', 12, 3, 'LEFT'],
      ['op-pudding', 12, 5, 'LEFT'],
      ['op-macaron', 12, 2, 'DOWN'],
      ['op-blueberry', 11, 6, 'DOWN'],
      ['op-mint', 13, 6, 'DOWN'],
      ['op-strawberry', 12, 4, 'DOWN'],
    ]],
  ];

  it.each(largeSandboxPlans)('clears %s with the starter squad', (code, plan) => {
    const stage = SANDBOX_STAGES.find((entry) => entry.code === code)!;
    const engine = new BattleEngine(stage, plan.map(([id]) => id), { rng: () => 0.99 });
    const pending = [...plan];

    for (let tick = 0; tick < 2400; tick++) {
      engine.step(0.05);
      const snapshot = engine.getSnapshot();
      if (snapshot.phase !== 'playing') break;

      for (const [index, [id, x, y, direction]] of [...pending.entries()].reverse()) {
        if (engine.deployOperator(id, x, y, direction)) pending.splice(index, 1);
      }
      for (const operator of snapshot.operators) {
        for (const [index, skill] of operator.skills.entries()) {
          if (!skill.isActive && skill.sp >= skill.def.maxSp) engine.activateSkill(operator.instanceId, index);
        }
      }
    }

    expect(pending).toEqual([]);
    expect(engine.getSnapshot()).toMatchObject({ phase: 'victory', leakedEnemies: 0 });
  });

  it('counts kills and leaks separately and excludes skipped spawns from kills', () => {
    const stage = createCustomStage({
      spawns: [
        { id: 'three-enemies', enemyId: 'enemy-gingerbread', routeId: 'r-main', startTime: 0, count: 3, interval: 12 },
      ],
    });
    const engine = new BattleEngine(stage, [{
      operatorId: 'op-sera',
      overrides: { elite: 2, level: 90, atkBonus: 3000 },
    }]);

    advanceEngine(engine, 9);
    expect(engine.getSnapshot()).toMatchObject({
      life: 4, defeatedEnemies: 0, leakedEnemies: 1, defeatedOrLeakedEnemies: 1,
    });

    expect(engine.deployOperator('op-sera', 1, 1, 'LEFT')).not.toBeNull();
    advanceEngine(engine, 7);
    expect(engine.getSnapshot()).toMatchObject({
      defeatedEnemies: 1, leakedEnemies: 1, defeatedOrLeakedEnemies: 2, remainingPendingSpawns: 1,
    });

    engine.forceVictoryTest();
    expect(engine.getSnapshot()).toMatchObject({
      phase: 'victory', defeatedEnemies: 1, leakedEnemies: 1, defeatedOrLeakedEnemies: 3,
    });

    engine.reset();
    expect(engine.getSnapshot()).toMatchObject({
      phase: 'playing', defeatedEnemies: 0, leakedEnemies: 0, defeatedOrLeakedEnemies: 0,
    });
  });

  it('keeps capped wave modifiers on wave two and three enemies through stat refreshes', () => {
    const engine = new BattleEngine(createAnnihilationStage(), []);
    const base = ENEMY_MAP['enemy-gingerbread'];
    const expectedStats = [
      [1, base.maxHp, base.atk, base.def, base.moveSpeed],
      [2, Math.round(base.maxHp * 1.5), Math.round(base.atk * 1.25), Math.round(base.def * 1.25), 0.78],
      [3, Math.round(base.maxHp * 1.75), Math.round(base.atk * 1.5), Math.round(base.def * 1.5), 0.91],
    ];

    advanceEngine(engine, 2.05);
    for (let i = 0; i < 2; i++) {
      const stats = engine.getSnapshot().enemies.map((enemy) => [
        enemy.waveIndex,
        enemy.maxHp,
        enemy.computedStats.atk.final,
        enemy.computedStats.def.final,
        enemy.computedStats.moveSpeed.final,
      ]);
      expect(stats).toEqual(expectedStats);
      advanceEngine(engine, 0.5);
    }
  });

  it('schedules every finite wave and wins only after clearing the final wave', () => {
    const stage = createAnnihilationStage({
      waveTemplates: [
        {
          waveLabel: 'Boss wave',
          entries: [{ enemyId: 'enemy-gingerbread', routeId: 'r-main', delaySec: 0, count: 2, interval: 1 }],
          bossEveryNWaves: 2,
          bossEnemyId: 'enemy-boss',
          bossRouteId: 'r-main',
        },
        {
          waveLabel: 'Final wave',
          entries: [{ enemyId: 'enemy-knight', routeId: 'r-main', delaySec: 0.5, count: 1, interval: 0 }],
        },
      ],
    });
    const engine = new BattleEngine(stage, []);

    expect(engine.getSnapshot()).toMatchObject({
      currentWave: 1, maxWaves: 3, isEndless: false, totalEnemies: 5, remainingPendingSpawns: 5,
    });
    advanceEngine(engine, 0.5);
    engine.clearAllActiveEnemies();
    expect(engine.getSnapshot().phase).toBe('playing');

    advanceEngine(engine, 5);
    expect(engine.getSnapshot().enemies.map((enemy) => [enemy.def.id, enemy.waveIndex])).toEqual([
      ['enemy-gingerbread', 2],
      ['enemy-gingerbread', 2],
      ['enemy-boss', 2],
    ]);
    engine.clearAllActiveEnemies();
    expect(engine.getSnapshot()).toMatchObject({ phase: 'playing', currentWave: 2, remainingPendingSpawns: 1 });

    advanceEngine(engine, 1.1);
    expect(engine.getSnapshot().enemies.map((enemy) => [enemy.def.id, enemy.waveIndex])).toEqual([
      ['enemy-knight', 3],
    ]);
    engine.clearAllActiveEnemies();
    expect(engine.getSnapshot()).toMatchObject({
      phase: 'victory', currentWave: 3, maxWaves: 3, defeatedEnemies: 5, remainingPendingSpawns: 0,
    });
  });

  it('queues and accelerates escalating endless waves until the Blue Gate falls', () => {
    const stage = createAnnihilationStage({ mode: 'endless' });
    const engine = new BattleEngine({ ...stage, initialLife: 1 }, []);
    expect(engine.getSnapshot()).toMatchObject({
      phase: 'playing', currentWave: 1, maxWaves: null, isEndless: true, remainingPendingSpawns: 2,
    });

    engine.step(0.05);
    engine.clearAllActiveEnemies();
    expect(engine.getSnapshot()).toMatchObject({ phase: 'playing', currentWave: 1, defeatedEnemies: 1 });
    expect(engine.getSnapshot().upcomingWaves[0].nextSpawnInSec).toBeCloseTo(0.95);

    expect(engine.triggerNextWaveNow()).toBe(true);
    engine.step(0.05);
    const waveTwo = engine.getSnapshot();
    expect(waveTwo).toMatchObject({ phase: 'playing', currentWave: 2, remainingPendingSpawns: 1 });
    expect(waveTwo.upcomingWaves[0].nextSpawnInSec).toBeCloseTo(1);
    engine.clearAllActiveEnemies();
    expect(engine.getSnapshot().phase).toBe('playing');

    expect(engine.triggerNextWaveNow()).toBe(true);
    engine.step(0.05);
    const waveThree = engine.getSnapshot();
    expect(waveThree).toMatchObject({ phase: 'playing', currentWave: 3, remainingPendingSpawns: 1 });
    expect(waveThree.enemies[0].maxHp).toBeGreaterThan(waveTwo.enemies[0].maxHp);
    expect(waveThree.enemies[0].computedStats.atk.final).toBeGreaterThan(waveTwo.enemies[0].computedStats.atk.final);
    expect(waveThree.upcomingWaves[0].nextSpawnInSec).toBeCloseTo(1);

    advanceEngine(engine, 10);
    expect(engine.getSnapshot()).toMatchObject({ phase: 'defeat', life: 0, defeatedEnemies: 2, leakedEnemies: 1 });

    engine.reset();
    expect(engine.getSnapshot()).toMatchObject({
      phase: 'playing', currentWave: 1, totalEnemies: 2, defeatedEnemies: 0, leakedEnemies: 0,
    });
  });

  it('uses the default 1 DP per second for a stage without a custom rate', () => {
    const engine = new BattleEngine(createCustomStage({ costRegenPerSec: undefined }), []);
    advanceEngine(engine, 3);
    expect(engine.getSnapshot().cost).toBeCloseTo(23);
  });

  it('previews each used route once in spawn order, including later endless waves and checkpoints', () => {
    const stage = createCustomStage({
      spawns: [
        { id: 'repeat', enemyId: 'enemy-drone', routeId: 'air', startTime: 5, count: 1, interval: 1 },
        { id: 'north', enemyId: 'enemy-gingerbread', routeId: 'r-main', startTime: 2, count: 2, interval: 3 },
        { id: 'air', enemyId: 'enemy-drone', routeId: 'air', startTime: 1, count: 1, interval: 1 },
      ],
    });
    stage.tiles[0][3] = 'ground';
    stage.routes[0].checkpoints = [{ x: 0, y: 1 }, { x: 3, y: 0 }, { x: 5, y: 1 }];
    for (const id of ['air', 'late', 'unused']) {
      stage.routes.push({ ...stage.routes[0], id, isAirRoute: true });
    }
    const makeTemplate = (routeId: string) => ({
      waveLabel: routeId,
      entries: [{ routeId, enemyId: 'enemy-drone', count: 1, interval: 1, delaySec: 0 }],
    });
    stage.annihilationRule = createAnnihilationStage({
      mode: 'endless', waveTemplates: [makeTemplate('air'), makeTemplate('late')],
    }).annihilationRule;
    const engine = new BattleEngine(stage, []);
    expect(engine.getOpeningRoutes().map(({ id }) => id)).toEqual(['air', 'r-main', 'late']);
    expect(engine.getOpeningRoutes()[1].waypoints).toContainEqual({ x: 3, y: 0 });
  });

  it('applies the two highest forces to a weight-4 boss through a deployed skill', () => {
    const stage = createCustomStage({
      initialCost: 99,
      spawns: [{ id: 'boss', enemyId: 'enemy-boss', routeId: 'r-main', startTime: 0, count: 1, interval: 1 }],
    });
    const base = OPERATOR_MAP['op-croissant'].skills[1];
    for (const [force, distance] of [[4, 1], [5, 1.8]]) {
      const skill = { ...base, effects: { ...base.effects, activationDisplacement: { kind: 'push' as const, force } } };
      const engine = new BattleEngine(stage, [{ operatorId: 'op-croissant', equippedSkills: [skill] }]);
      const operator = engine.deployOperator('op-croissant', 2, 1, 'LEFT')!;
      advanceEngine(engine, 4);
      for (let i = 0; i < 20 && operator.isStunned; i++) engine.step(0.05);
      engine.healAndChargeAllOperators();
      expect(engine.activateSkill(operator.instanceId, 0)).toBe(true);
      const event = engine.consumeEvents().find((entry) => entry.type === 'displacement');
      expect(event).toMatchObject({ force, weight: 4, distance });
    }
  });

  it('regenerates DP up to maxCost, refunds 50% on retreat, and enforces redeploy cooldown', () => {
    const stage = createCustomStage({ initialCost: 15, maxCost: 30, costRegenPerSec: 2 });
    const engine = new BattleEngine(stage, ['op-croissant']);

    advanceEngine(engine, 3.0);
    expect(Math.floor(engine.getSnapshot().cost)).toBe(21);

    const deployed = engine.deployOperator('op-croissant', 2, 1, 'LEFT');
    expect(deployed).not.toBeNull();
    expect(Math.floor(engine.getSnapshot().cost)).toBe(11); // 21 - 10

    const retreated = engine.retreatOperator(deployed!.instanceId);
    expect(retreated).toBe(true);
    expect(Math.floor(engine.getSnapshot().cost)).toBe(16); // 11 + floor(10*0.5)
    expect(engine.canDeployAt('op-croissant', 2, 1)).toBe(false);

    // Advance past the standard redeployment time.
    advanceEngine(engine, 35.1);
    expect(engine.getSnapshot().cost).toBe(30); // capped at maxCost
    expect(engine.canDeployAt('op-croissant', 2, 1)).toBe(true);
  });

  it('raises the price after retreat or defeat, caps it at double, and resets it with the battle', () => {
    const operatorId = 'op-basic-sniper';
    const stage = createCustomStage({
      initialCost: 99,
      costRegenPerSec: 0,
      spawns: [{ id: 'late', enemyId: 'enemy-gingerbread', routeId: 'r-main', startTime: 300, count: 1, interval: 0 }],
    });
    const engine = new BattleEngine(stage, [operatorId]);
    expect(engine.deployOperator(operatorId, 1, 1, 'RIGHT')).toBeNull();
    expect(engine.getSnapshot().cards[0]).toMatchObject({ deploymentCount: 0, effectiveCost: 9 });

    const first = engine.deployOperator(operatorId, 1, 0, 'RIGHT')!;
    expect(engine.getSnapshot().cost).toBe(90);
    expect(engine.retreatOperator(first.instanceId)).toBe(true);
    expect(engine.getSnapshot().cards[0]).toMatchObject({ deploymentCount: 1, effectiveCost: 13 });
    expect(engine.getSnapshot().cost).toBe(94);
    expect(engine.deployOperator(operatorId, 1, 0, 'RIGHT')).toBeNull();
    advanceEngine(engine, 35.1);

    const second = engine.deployOperator(operatorId, 1, 0, 'RIGHT')!;
    expect(engine.getSnapshot().cost).toBe(81);
    second.hp = 0;
    engine.step(0.05);
    expect(engine.getSnapshot().cards[0]).toMatchObject({ deploymentCount: 2, effectiveCost: 18 });
    expect(engine.getSnapshot().cost).toBe(81);
    advanceEngine(engine, 35.1);

    const third = engine.deployOperator(operatorId, 1, 0, 'RIGHT')!;
    expect(engine.getSnapshot().cost).toBe(63);
    expect(engine.retreatOperator(third.instanceId)).toBe(true);
    expect(engine.getSnapshot().cost).toBe(72);
    expect(engine.getSnapshot().cards[0]).toMatchObject({ deploymentCount: 3, effectiveCost: 18 });
    engine.reset();
    expect(engine.getSnapshot().cards[0]).toMatchObject({ deploymentCount: 0, effectiveCost: 9 });
  });

  it('blocks ground enemies up to blockCount while letting flying drones pass overhead', () => {
    const stage = createCustomStage({
      initialCost: 50,
      spawns: [
        { id: 's1', enemyId: 'enemy-gingerbread', routeId: 'r-main', startTime: 0.1, count: 3, interval: 0.2 },
        { id: 's2', enemyId: 'enemy-drone', routeId: 'r-main', startTime: 0.2, count: 1, interval: 1 },
      ],
    });
    const engine = new BattleEngine(stage, ['op-croissant']);
    const op = engine.deployOperator('op-croissant', 3, 1, 'LEFT')!;
    expect(op.def.blockCount).toBe(2);

    advanceEngine(engine, 7.0);
    const snap = engine.getSnapshot();
    const blockedCount = snap.enemies.filter((e) => e.blockedByOperatorId === op.instanceId).length;
    expect(blockedCount).toBeLessThanOrEqual(2);
    const drone = snap.enemies.find((e) => e.def.id === 'enemy-drone');
    if (drone) {
      expect(drone.blockedByOperatorId).toBeNull();
    }
  });

  it('makes ranged enemies move between shots and prioritize the most recently deployed operator', () => {
    const stage = createCustomStage({
      initialCost: 50,
      spawns: [
        { id: 's-caster', enemyId: 'enemy-caster', routeId: 'r-main', startTime: 0.1, count: 1, interval: 1 },
      ],
    });
    const engine = new BattleEngine(stage, ['op-croissant', 'op-macaron']);
    // Ground operator cannot be deployed on high ground
    expect(engine.deployOperator('op-croissant', 2, 0, 'DOWN')).toBeNull();

    const groundOp = engine.deployOperator('op-croissant', 3, 1, 'LEFT')!;
    // Deploy sniper facing UP so she does not kill the caster during the test window
    const highOp = engine.deployOperator('op-macaron', 2, 0, 'UP')!;
    expect(highOp.deployOrder).toBeGreaterThan(groundOp.deployOrder);

    advanceEngine(engine, 2.5);
    const currentSnap = engine.getSnapshot();
    const caster = currentSnap.enemies[0];
    expect(caster).toBeDefined();
    // Caster entered range, fired, and continued advancing along the route
    expect(caster.x).toBeGreaterThan(0.5);
    const updatedHighOp = currentSnap.operators.find((o) => o.instanceId === highOp.instanceId)!;
    const updatedGroundOp = currentSnap.operators.find((o) => o.instanceId === groundOp.instanceId)!;
    // Higher deployOrder operator took the ranged hits first
    expect(updatedHighOp.hp).toBeLessThan(updatedHighOp.maxHp);
    expect(updatedGroundOp.hp).toBe(updatedGroundOp.maxHp);
  });

  it('supports multiple independent skills on the same operator with separate SP types and self-buffs', () => {
    const stage = createCustomStage({
      initialCost: 50,
      spawns: [
        { id: 's1', enemyId: 'enemy-gingerbread', routeId: 'r-main', startTime: 0.1, count: 6, interval: 1.8 },
      ],
    });
    const engine = new BattleEngine(stage, ['op-croissant']);
    const op = engine.deployOperator('op-croissant', 2, 1, 'LEFT')!;
    expect(op.skills.length).toBe(2);
    expect(op.skills[0].def.spType).toBe('auto');
    expect(op.skills[1].def.spType).toBe('attack');

    // Advance 6 seconds: S1 charges via time; S2 charges via attacks
    advanceEngine(engine, 6.0);
    const midSnap = engine.getSnapshot();
    const midOp = midSnap.operators[0];
    expect(midOp.skills[0].sp).toBeGreaterThan(OPERATOR_MAP['op-croissant'].skills[0].initSp);
    expect(midOp.skills[1].sp).toBeGreaterThanOrEqual(OPERATOR_MAP['op-croissant'].skills[1].maxSp);

    // Activate S2 (Butter Whirlwind Shield) -> deployment cost, shield, and displacement.
    const costBeforeS2 = midSnap.cost;
    const hpBeforeS2 = midOp.hp;
    expect(hpBeforeS2).toBeLessThan(midOp.maxHp);
    expect(engine.activateSkill(midOp.instanceId, 1)).toBe(true);
    const afterS2 = engine.getSnapshot();
    expect(afterS2.cost).toBeCloseTo(costBeforeS2 + 6);
    const activeOp = afterS2.operators[0];
    expect(activeOp.skills[1].isActive).toBe(true);
    expect(activeOp.skills[0].isActive).toBe(false);
    expect(activeOp.skills[0].sp).toBe(0);
    expect(activeOp.buffs.some((b) => b.id === 'buff-butter-guard')).toBe(true);
    expect(activeOp.shield).toBe(420);

    engine.clearAllActiveEnemies();
    const hpAfterClear = engine.getSnapshot().operators[0].hp;
    advanceEngine(engine, 2.0);
    expect(engine.getSnapshot().operators[0].hp).toBe(hpAfterClear);

    // The alternate active skill still recharges after the wipe.
    advanceEngine(engine, 6.0);
    const lateOp = engine.getSnapshot().operators[0];
    expect(lateOp.skills[0].sp).toBeGreaterThan(0);
    expect(lateOp.skills[1].isActive).toBe(false);
    engine.healAndChargeAllOperators();
    expect(engine.activateSkill(lateOp.instanceId, 0)).toBe(true);
  });

  it.each([
    [{ elite: 0 }, 1],
    [{ elite: 1 }, 1],
    [{ elite: 2 }, 2],
    [{ elite: 2, unlockedSkillSlots: 1 }, 1],
    [{ unlockedSkillSlots: 2 }, 2],
    [{ unlockedSkillSlots: 0 }, 0],
    [{ level: 1 }, 2],
  ] satisfies [BattleSquadMember['overrides'], number][])(
    'deploys the unlocked skill slots for %j',
    (overrides, slots) => {
      const engine = new BattleEngine(createCustomStage(), [{ operatorId: 'op-croissant', overrides }]);
      const deployed = engine.deployOperator('op-croissant', 2, 1, 'LEFT')!;
      expect(deployed.skills).toHaveLength(slots);
    },
  );

  it('rejects a second manual activation during the first and wipes SP only on success', () => {
    const engine = new BattleEngine(createCustomStage({ initialCost: 50 }), ['op-croissant', 'op-pudding']);
    const croissant = engine.deployOperator('op-croissant', 2, 1, 'LEFT')!;
    const pudding = engine.deployOperator('op-pudding', 3, 1, 'LEFT')!;
    engine.healAndChargeAllOperators();
    expect(engine.activateSkill(croissant.instanceId, 1)).toBe(true);
    expect(croissant.skills[0].sp).toBe(0);
    expect(pudding.skills[0].sp).toBe(pudding.skills[0].def.maxSp);
    expect(engine.activateSkill(pudding.instanceId, 0)).toBe(true);

    engine.healAndChargeAllOperators();
    expect(croissant.skills[0].sp).toBe(croissant.skills[0].def.maxSp);
    expect(engine.activateSkill(croissant.instanceId, 0)).toBe(false);
    expect(croissant.skills[0].sp).toBe(croissant.skills[0].def.maxSp);
    advanceEngine(engine, 8.1);
    expect(engine.activateSkill(croissant.instanceId, 0)).toBe(true);
    expect(croissant.skills[1].sp).toBe(0);
  });

  it.each(['auto', 'attack', 'hit'] as const)(
    'pauses %s SP recovery for an automatic skill and resumes without wiping its SP',
    (spType) => {
      const [first, second] = OPERATOR_MAP['op-croissant'].skills;
      const manual: SkillDef = { ...first, initSp: first.maxSp, duration: 5, effects: {} };
      const automatic: SkillDef = {
        ...second, spType, triggerType: 'auto', initSp: 2, maxSp: 40, duration: 0, effects: {},
      };
      const stage = createCustomStage({
        spawns: [
          { id: 's1', enemyId: 'enemy-gingerbread', routeId: 'r-main', startTime: 0.1, count: 5, interval: 6 },
        ],
      });
      const engine = new BattleEngine(stage, [{
        operatorId: 'op-croissant',
        overrides: { elite: 2, atkBonus: -385 },
        equippedSkills: [automatic, manual],
      }]);
      const op = engine.deployOperator('op-croissant', 1, 1, 'LEFT')!;
      expect(engine.activateSkill(op.instanceId, 1)).toBe(true);
      expect(op.skills[0].sp).toBe(2);
      advanceEngine(engine, 4.9);
      expect(op.hp).toBeLessThan(op.maxHp);
      expect(op.skills[0].sp).toBe(2);
      advanceEngine(engine, 3);
      expect(op.skills[1].isActive).toBe(false);
      expect(op.skills[0].sp).toBeGreaterThan(2);
    },
  );

  it('suppresses a ready automatic skill until the manual duration ends', () => {
    const [first, second] = OPERATOR_MAP['op-croissant'].skills;
    const manual: SkillDef = { ...first, initSp: first.maxSp, duration: 1, effects: {} };
    const automatic: SkillDef = {
      ...second, triggerType: 'auto', initSp: second.maxSp, duration: 2, effects: {},
    };
    const engine = new BattleEngine(createCustomStage(), [{
      operatorId: 'op-croissant',
      overrides: { elite: 2 },
      equippedSkills: [automatic, manual],
    }]);
    const op = engine.deployOperator('op-croissant', 2, 1, 'LEFT')!;
    expect(engine.activateSkill(op.instanceId, 1)).toBe(true);
    advanceEngine(engine, 0.5);
    expect(op.skills[0].sp).toBe(automatic.maxSp);
    expect(op.skills[0].isActive).toBe(false);
    advanceEngine(engine, 0.65);
    expect(op.skills[1].isActive).toBe(false);
    expect(op.skills[0].isActive).toBe(true);
    expect(op.skills[0].sp).toBe(0);
    expect(op.skills[1].sp).toBeGreaterThan(0);
  });

  it('banks auto-trigger charges up to maxCharges without targets and unleashes consecutively on arrival', () => {
    const [croissantSkill] = OPERATOR_MAP['op-croissant'].skills;
    const chargedStrike: SkillDef = {
      ...croissantSkill,
      id: 'sk-test-charged-strike',
      name: '糖霜蓄能斩',
      spType: 'auto',
      triggerType: 'auto',
      initSp: 0,
      maxSp: 4,
      maxCharges: 3,
      duration: 0,
      range: undefined,
      effects: { atkMultiplier: 1.5 },
    };
    const stage = createCustomStage({
      initialCost: 99,
      spawns: [
        { id: 'late-wave', enemyId: 'enemy-knight', routeId: 'r-main', startTime: 13.0, count: 1, interval: 1 },
      ],
    });
    const engine = new BattleEngine(stage, [{
      operatorId: 'op-croissant',
      overrides: { elite: 2, atkBonus: 0 },
      equippedSkills: [chargedStrike],
    }]);
    const op = engine.deployOperator('op-croissant', 2, 1, 'LEFT')!;
    expect(op.skills[0].charges).toBe(0);

    // Advance 12.2s with zero enemies on stage -> charges bank 0 -> 1 -> 2 -> 3 without firing
    advanceEngine(engine, 12.2);
    expect(op.skills[0].charges).toBe(3);
    expect(op.skills[0].sp).toBe(4);
    expect(engine.consumeEvents().filter((e) => e.type === 'skill_activate')).toHaveLength(0);

    // Advance until enemy walks onto (2,1) / (1,1) into LEFT attackTiles -> consecutive auto casts fire
    advanceEngine(engine, 6.0);
    const skillEvents = engine
      .consumeEvents()
      .filter((e) => e.type === 'skill_activate' && e.skillId === 'sk-test-charged-strike');
    expect(skillEvents.length).toBeGreaterThanOrEqual(2);
    expect(op.skills[0].charges).toBeLessThan(3);
  });

  it('keeps unused stored auto-charges intact if the first strike kills the only enemy in range', () => {
    const sera = OPERATOR_MAP['op-sera'];
    const stage = createCustomStage({
      initialCost: 99,
      spawns: [
        { id: 'single-fragile', enemyId: 'enemy-gingerbread', routeId: 'r-main', startTime: 12.5, count: 1, interval: 1 },
      ],
    });
    const engine = new BattleEngine(stage, [{
      operatorId: sera.id,
      overrides: { elite: 2, level: 90, atkBonus: 1200 },
      equippedSkills: [sera.skills[0]],
    }]);
    const op = engine.deployOperator(sera.id, 1, 1, 'LEFT')!;

    // Charge to maxCharges = 2 before enemy arrives
    advanceEngine(engine, 12.2);
    expect(op.skills[0].charges).toBe(2);

    // The first enhanced attack defeats the only enemy and preserves the second charge.
    advanceEngine(engine, 2.0);
    expect(engine.getSnapshot().defeatedOrLeakedEnemies).toBe(1);
    expect(engine.getSnapshot().phase).toBe('victory');
    expect(op.skills[0].charges).toBe(1);
  });

  it('lets Macaron build SP with basic shots and replaces only the next shot after charging', () => {
    const macaron = OPERATOR_MAP['op-macaron'];
    const stage = createCustomStage({
      initialCost: 99,
      spawns: [{ id: 'late-tank', enemyId: 'enemy-toffee-golem', routeId: 'r-main', startTime: 6, count: 1, interval: 0 }],
    });
    const shots: number[] = [];
    const engine = new BattleEngine(stage, [{ operatorId: macaron.id, equippedSkills: [macaron.skills[0]] }], {
      externalHooks: [{ id: 'record-macaron-shots', onBeforeAttack: (event) => { shots.push(event.atk); } }],
    });
    const op = engine.deployOperator(macaron.id, 2, 0, 'DOWN')!;
    advanceEngine(engine, 5);
    expect(op.skills[0]).toMatchObject({ charges: 0, sp: 1 });

    for (let tick = 0; tick < 360 && shots.length < 5; tick++) engine.step(0.05);
    expect(shots).toHaveLength(5);
    expect(shots.slice(0, 3)).toEqual([shots[0], shots[0], shots[0]]);
    expect(shots[3]).toBeCloseTo(shots[0] * 1.75);
    expect(shots[4]).toBe(shots[0]);
    expect(op.skills[0]).toMatchObject({ charges: 0, sp: 1 });
    expect(engine.consumeEvents().filter((event) => event.type === 'skill_activate')).toHaveLength(1);
  });

  it('retains a charged next attack if its windup is interrupted', () => {
    const macaron = OPERATOR_MAP['op-macaron'];
    const skill = macaron.skills[0];
    const stage = createCustomStage({
      initialCost: 99,
      spawns: [{ id: 'stealth', enemyId: 'enemy-truffle-assassin', routeId: 'r-main', startTime: 0, count: 1, interval: 0 }],
    });
    const revealerId = 'op-test-stealth-revealer-windup';
    OPERATOR_MAP[revealerId] = { ...OPERATOR_MAP['op-mint'], id: revealerId, revealsStealth: true };
    try {
      const engine = new BattleEngine(stage, [{
        operatorId: macaron.id,
        equippedSkills: [{ ...skill, initSp: skill.maxSp }],
      }, revealerId]);
      const op = engine.deployOperator(macaron.id, 2, 0, 'LEFT')!;
      expect(engine.activateSkill(op.instanceId)).toBe(false);
      const revealer = engine.deployOperator(revealerId, 1, 0, 'DOWN')!;
      advanceEngine(engine, 0.05);
      expect(op.windupSkillId).toBe(skill.id);
      engine.retreatOperator(revealer.instanceId);
      advanceEngine(engine, 0.05);
      expect(op.attackState).toBe('idle');
      expect(op.skills[0].charges).toBe(1);
      expect(engine.consumeEvents().some((event) => event.type === 'skill_activate')).toBe(false);
    } finally {
      delete OPERATOR_MAP[revealerId];
    }
  });

  it('keeps ordinary attacks available when an enhanced attack has no target in its own range', () => {
    const macaron = OPERATOR_MAP['op-macaron'];
    const skill = macaron.skills[0];
    const stage = createCustomStage({
      initialCost: 99,
      spawns: [{ id: 'tank', enemyId: 'enemy-toffee-golem', routeId: 'r-main', startTime: 0, count: 1, interval: 0 }],
    });
    const engine = new BattleEngine(stage, [{
      operatorId: macaron.id,
      equippedSkills: [{ ...skill, initSp: skill.maxSp, range: [{ dx: 1, dy: 0 }] }],
    }]);
    const op = engine.deployOperator(macaron.id, 2, 0, 'LEFT')!;
    advanceEngine(engine, 0.8);
    expect(engine.getSnapshot().enemies[0].hp).toBeLessThan(engine.getSnapshot().enemies[0].maxHp);
    expect(op.skills[0].charges).toBe(1);
    expect(engine.consumeEvents().some((event) => event.type === 'skill_activate')).toBe(false);
  });

  it('uses Soufflé’s instant heal range to rescue only the most injured eligible ally', () => {
    const souffle = OPERATOR_MAP['op-strawberry'];
    const skill = souffle.skills[1];
    const stage = createCustomStage({
      initialCost: 99,
      cols: 7,
      tiles: [
        ['wall', 'high', 'high', 'high', 'high', 'high', 'wall'],
        ['spawn', 'ground', 'ground', 'ground', 'ground', 'ground', 'goal'],
        ['wall', 'high', 'high', 'high', 'high', 'high', 'wall'],
      ],
    });
    const engine = new BattleEngine(stage, [{
      operatorId: souffle.id,
      equippedSkills: [{ ...skill, initSp: skill.maxSp }],
    }, 'op-macaron', 'op-pudding', 'op-croissant']);
    const medic = engine.deployOperator(souffle.id, 1, 0, 'RIGHT')!;
    const far = engine.deployOperator('op-macaron', 5, 0, 'LEFT')!;
    const near = engine.deployOperator('op-pudding', 4, 1, 'LEFT')!;
    const outside = engine.deployOperator('op-croissant', 5, 1, 'LEFT')!;
    far.hp = 100;
    near.hp = 1000;
    outside.hp = 1;
    expect(engine.activateSkill(medic.instanceId)).toBe(true);
    expect(far.hp).toBeGreaterThan(100);
    expect(near.hp).toBe(1000);
    expect(outside.hp).toBe(1);
  });

  it.each([
    { rank: 1, mastery: 0, moduleLevel: 0, multiplier: 1.3, force: 2 },
    { rank: 7, mastery: 3, moduleLevel: 3, multiplier: 1.55, force: 3 },
  ])('applies damage, slow and pull to Mint’s ground lane at rank $rank and mastery $mastery', ({
    rank, mastery, moduleLevel, multiplier, force,
  }) => {
    const mint = OPERATOR_MAP['op-mint'];
    const ground = { id: 'ground', label: 'Ground', isAirRoute: false, waypoints: [{ x: 0, y: 1 }, { x: 5, y: 1 }] };
    const stage = createCustomStage({
      initialCost: 99,
      tiles: [
        ['wall', 'high', 'high', 'high', 'high', 'wall'],
        ['spawn', 'ground', 'ground', 'ground', 'high', 'goal'],
        ['wall', 'wall', 'spawn', 'ground', 'ground', 'goal'],
      ],
      routes: [ground,
        { ...ground, id: 'lateral', waypoints: [{ x: 2, y: 2 }, { x: 5, y: 2 }] },
        { ...ground, id: 'air', isAirRoute: true },
      ],
      spawns: [
        { id: 'center', enemyId: 'enemy-gingerbread', routeId: 'ground', startTime: 0, count: 1, interval: 0 },
        { id: 'side', enemyId: 'enemy-gingerbread', routeId: 'lateral', startTime: 0, count: 1, interval: 0 },
        { id: 'flyer', enemyId: 'enemy-drone', routeId: 'air', startTime: 0, count: 1, interval: 0 },
      ],
    });
    const member = buildBattleSquadMember(mint, {
      ...createDefaultOperatorGrowth(mint),
      elite: 2,
      moduleLevel,
      equippedSkillIndices: [1],
      skillLevels: [1, rank],
      masteries: [0, mastery],
    });
    const engine = new BattleEngine(stage, [member], { rng: () => 0.99 });
    const op = engine.deployOperator(mint.id, 4, 1, 'LEFT')!;
    engine.healAndChargeAllOperators();
    engine.step(0.05);
    const before = engine.getSnapshot();
    expect(before.enemies).toHaveLength(3);
    expect(getOperatorAttackTiles(4, 1, getSkillRange(op.skills[0].def, mint.range)!, 'LEFT', 6, 3)).toEqual([
      { x: 3, y: 1 }, { x: 2, y: 1 }, { x: 1, y: 1 }, { x: 0, y: 1 },
    ]);
    engine.consumeEvents();
    expect(engine.activateSkill(op.instanceId)).toBe(true);
    const after = engine.getSnapshot();
    const events = engine.consumeEvents();
    const center = after.enemies.find((enemy) => enemy.routeId === 'ground')!;
    const damage = Math.round(op.computedStats.atk.final * multiplier);
    expect(events.filter((event) => event.type === 'hit')).toEqual([expect.objectContaining({
      damageType: 'arts', amount: damage, targetId: center.instanceId,
    })]);
    expect(center.hp).toBe(center.maxHp - damage);
    expect(center.buffs).toContainEqual(expect.objectContaining({
      id: 'buff-mint-vortex-chill', remaining: 3, effects: { moveSpeedMultiplier: 0.55 },
    }));
    expect(center.computedStats.moveSpeed.final).toBeLessThan(center.def.moveSpeed);
    expect(events.filter((event) => event.type === 'displacement')).toEqual([
      expect.objectContaining({ kind: 'pull', force, y: 1, x: expect.closeTo(0, 0) }),
    ]);
    expect(center.displacementRemaining).toBeGreaterThan(0);
    for (const routeId of ['lateral', 'air']) {
      const enemy = after.enemies.find((entry) => entry.routeId === routeId)!;
      expect(enemy.hp).toBe(enemy.maxHp);
      expect(enemy.buffs).toEqual([]);
      expect(enemy.displacementRemaining).toBe(0);
    }
    expect(after.cost).toBe(before.cost);
    expect(events.some((event) => event.type === 'cost_gain')).toBe(false);
  });

  it('uses Cayenne’s extended arts attack range only while the third skill is active', () => {
    const cayenne = OPERATOR_MAP['op-cayenne'];
    const skill = cayenne.skills[2];
    const stage = createCustomStage({
      initialCost: 99,
      spawns: [
        { id: 'before-expiry', enemyId: 'enemy-toffee-golem', routeId: 'r-main', startTime: 2, count: 1, interval: 0 },
        { id: 'after-expiry', enemyId: 'enemy-toffee-golem', routeId: 'r-main', startTime: 19, count: 1, interval: 0 },
      ],
    });
    const engine = new BattleEngine(stage, [{ operatorId: cayenne.id, equippedSkills: [{ ...skill, initSp: skill.maxSp }] }]);
    const op = engine.deployOperator(cayenne.id, 4, 1, 'LEFT')!;
    advanceEngine(engine, 1);
    expect(engine.activateSkill(op.instanceId)).toBe(true);
    advanceEngine(engine, 1.4);
    const hits = engine.consumeEvents().filter((event) => event.type === 'hit' && event.sourceOperatorId === op.instanceId);
    expect(hits).toEqual([expect.objectContaining({ damageType: 'arts', x: expect.closeTo(0, 0) })]);

    advanceEngine(engine, 16.7);
    const secondEnemy = engine.getSnapshot().enemies.at(-1)!;
    expect(secondEnemy.x).toBeLessThan(0.48);
    expect(op.skills[0].isActive).toBe(false);
    expect(op.windupTargetIds).not.toContain(secondEnemy.instanceId);
    expect(secondEnemy.hp).toBe(secondEnemy.maxHp);
  });

  it('uses the trained skill and equipped module when Cayenne activates her third skill', () => {
    const cayenne = OPERATOR_MAP['op-cayenne'];
    const growth = {
      ...createDefaultOperatorGrowth(cayenne),
      elite: 2 as const,
      moduleLevel: 3,
      moduleId: 'mod-cayenne-tasting-chopsticks',
      equippedSkillIndices: [2],
    };
    const stage = createCustomStage({ initialCost: 60 });
    const deploy = (rank: number, mastery: number) => {
      const engine = new BattleEngine(stage, [buildBattleSquadMember(cayenne, {
        ...growth, skillLevels: [1, 1, rank], masteries: [0, 0, mastery],
      })]);
      return { engine, operator: engine.deployOperator(cayenne.id, 4, 1, 'LEFT')! };
    };

    const base = deploy(1, 0);
    const trained = deploy(7, 3);
    expect(base.operator.skills[0].def.maxSp).toBe(46);
    expect(trained.operator.skills[0].def).toMatchObject({
      maxSp: 33, duration: 18, effects: { atkMultiplier: 2.38, maxTargets: 4 },
    });

    for (const { engine, operator } of [base, trained]) {
      engine.healAndChargeAllOperators();
      expect(engine.activateSkill(operator.instanceId)).toBe(true);
    }
    expect(trained.operator.computedStats.atk.final).toBeGreaterThan(base.operator.computedStats.atk.final);
  });

  it('grants Croissant’s second skill’s displayed deployment cost on activation', () => {
    const def = OPERATOR_MAP['op-croissant'];
    const stage = createCustomStage({ initialCost: 60 });
    for (const [rank, mastery, expectedGain] of [[1, 0, 6], [7, 3, 9]]) {
      const member = buildBattleSquadMember(def, {
        ...createDefaultOperatorGrowth(def),
        elite: 2,
        equippedSkillIndices: [1],
        skillLevels: [1, rank],
        masteries: [0, mastery],
      });
      const engine = new BattleEngine(stage, [member]);
      const operator = engine.deployOperator(def.id, 3, 1, 'LEFT')!;
      const before = engine.getSnapshot().cost;

      engine.healAndChargeAllOperators();
      expect(engine.activateSkill(operator.instanceId)).toBe(true);
      expect(engine.getSnapshot().cost - before).toBe(expectedGain);
      expect(engine.consumeEvents()).toContainEqual(expect.objectContaining({ type: 'cost_gain', amount: expectedGain }));
    }
  });

  it('applies slow, splash AOE, and boss stun buffs accurately', () => {
    // 1. Supporter (op-mint) slows enemies cleanly
    const baseStage = createCustomStage({
      initialCost: 50,
      spawns: [
        { id: 's1', enemyId: 'enemy-knight', routeId: 'r-main', startTime: 0.1, count: 1, interval: 1 },
      ],
    });
    const baseEngine = new BattleEngine(baseStage, []);
    advanceEngine(baseEngine, 3.0);
    const unSlowedX = baseEngine.getSnapshot().enemies[0].x;

    const slowEngine = new BattleEngine(baseStage, ['op-mint']);
    slowEngine.deployOperator('op-mint', 1, 0, 'DOWN');
    advanceEngine(slowEngine, 3.0);
    const slowedEnemy = slowEngine.getSnapshot().enemies[0];
    expect(slowedEnemy.buffs.some((b) => b.id === 'buff-syrup-slow')).toBe(true);
    expect(slowedEnemy.x).toBeLessThan(unSlowedX);

    // 2. Caster (op-blueberry) deals splash AOE damage to clustered knights
    const splashStage = createCustomStage({
      initialCost: 50,
      spawns: [
        { id: 's1', enemyId: 'enemy-knight', routeId: 'r-main', startTime: 0.1, count: 2, interval: 0.15 },
      ],
    });
    const splashEngine = new BattleEngine(splashStage, ['op-blueberry']);
    advanceEngine(splashEngine, 0.5); // Let both knights spawn and cluster first
    splashEngine.deployOperator('op-blueberry', 1, 0, 'DOWN');
    advanceEngine(splashEngine, 0.5);
    const splashSnap = splashEngine.getSnapshot();
    expect(splashSnap.enemies.length).toBe(2);
    expect(splashSnap.enemies[0].hp).toBeLessThan(ENEMY_MAP['enemy-knight'].maxHp);
    expect(splashSnap.enemies[1].hp).toBeLessThan(ENEMY_MAP['enemy-knight'].maxHp);

    // 3. Boss (enemy-boss) winds up, fires physical projectile, and stuns on projectile impact
    const bossStage = createCustomStage({
      initialCost: 50,
      spawns: [
        { id: 's-boss', enemyId: 'enemy-boss', routeId: 'r-main', startTime: 0.1, count: 1, interval: 1 },
      ],
    });
    const [manual] = OPERATOR_MAP['op-pudding'].skills;
    const automatic: SkillDef = {
      ...manual, id: 'test-no-target-auto', triggerType: 'auto', initSp: 0,
      requiresTarget: false, duration: 2, effects: {},
    };
    const bossEngine = new BattleEngine(bossStage, [{
      operatorId: 'op-pudding',
      equippedSkills: [manual, automatic],
    }]);
    const deployed = bossEngine.deployOperator('op-pudding', 1, 1, 'LEFT')!;
    advanceEngine(bossEngine, 0.75);
    const midBossSnap = bossEngine.getSnapshot();
    expect(midBossSnap.projectiles.length).toBeGreaterThan(0);
    expect(midBossSnap.operators[0].hp).toBe(midBossSnap.operators[0].maxHp);

    advanceEngine(bossEngine, 0.25);
    const bossSnap = bossEngine.getSnapshot();
    const defender = bossSnap.operators[0];
    expect(defender.hp).toBeLessThan(defender.maxHp);
    expect(defender.buffs.some((b) => b.effects.stun)).toBe(true);
    expect(defender.blockedEnemyIds.length).toBe(0);

    bossEngine.healAndChargeAllOperators();
    const chargedSkills = deployed.skills.map(({ sp, charges }) => ({ sp, charges }));
    expect(bossEngine.activateSkill(deployed.instanceId)).toBe(false);
    bossEngine.step(0.05);
    const stunned = bossEngine.getSnapshot().operators[0];
    expect(stunned.skills.every((skill) => !skill.isActive)).toBe(true);
    expect(stunned.skills.map(({ sp, charges }) => ({ sp, charges }))).toEqual(chargedSkills);
  });

  it('keeps and acquires blocks under freeze while deferring attacks and new skill activations', () => {
    const freezerId = 'test-melee-freezer';
    ENEMY_MAP[freezerId] = {
      ...ENEMY_MAP['enemy-gingerbread'],
      id: freezerId,
      moveSpeed: 1.6,
      attackWindup: 0.1,
      attackInterval: 4,
      onHitBuff: {
        id: 'test-freeze', label: '冻结', color: '#62B4E5', duration: 2,
        effects: { freeze: { physicalFragile: 0.25 } },
      },
    };
    try {
      const stage = createCustomStage({
        initialCost: 50,
        spawns: [
          { id: 'freezer', enemyId: freezerId, routeId: 'r-main', startTime: 0, count: 1, interval: 0 },
          { id: 'follower', enemyId: 'enemy-gingerbread', routeId: 'r-main', startTime: 0.9, count: 1, interval: 0 },
        ],
      });
      const [manual] = OPERATOR_MAP['op-pudding'].skills;
      const automatic: SkillDef = {
        ...manual, id: 'test-freeze-auto', triggerType: 'auto', initSp: 0,
        requiresTarget: false, duration: 2, effects: {},
      };
      const engine = new BattleEngine(stage, [{
        operatorId: 'op-pudding', equippedSkills: [manual, automatic],
      }], { rng: () => 0.99 });
      const deployed = engine.deployOperator('op-pudding', 1, 1, 'LEFT')!;
      advanceEngine(engine, 0.8);
      const before = engine.getSnapshot();
      expect(before.operators[0].buffs.some(({ effects }) => effects.freeze)).toBe(true);
      expect(before.enemies[0].blockedByOperatorId).toBe(deployed.instanceId);
      engine.healAndChargeAllOperators();
      expect(engine.activateSkill(deployed.instanceId)).toBe(false);
      expect(engine.activateSkill(deployed.instanceId, 1)).toBe(false);
      advanceEngine(engine, 1.2);

      const frozen = engine.getSnapshot();
      expect(frozen.operators[0].blockedEnemyIds).toEqual(frozen.enemies.map((enemy) => enemy.instanceId));
      expect(frozen.enemies).toHaveLength(2);
      expect(frozen.enemies[0].hp).toBe(before.enemies[0].hp);
      expect(frozen.operators[0].skills.every((skill) => !skill.isActive && skill.sp === skill.def.maxSp)).toBe(true);
      advanceEngine(engine, 1);
      const thawed = engine.getSnapshot().operators[0];
      expect(thawed.buffs.some(({ effects }) => effects.freeze)).toBe(false);
      expect(thawed.skills[1].isActive).toBe(true);
    } finally {
      delete ENEMY_MAP[freezerId];
    }
  });

  it('allows forced push during freeze and resumes voluntary movement after thawing', () => {
    const stage = createCustomStage({
      initialCost: 50,
      spawns: [{ id: 'soldier', enemyId: 'enemy-gingerbread', routeId: 'r-main', startTime: 0, count: 1, interval: 0 }],
    });
    const skill: SkillDef = {
      ...OPERATOR_MAP['op-croissant'].skills[1],
      triggerType: 'manual',
      duration: 0,
      effects: {
        activationDisplacement: { kind: 'push', force: 2 },
        onHitBuff: { id: 'test-freeze', label: '冻结', color: '#62B4E5', duration: 2, effects: { freeze: {} } },
      },
    };
    const engine = new BattleEngine(stage, [{ operatorId: 'op-croissant', equippedSkills: [skill] }]);
    const op = engine.deployOperator('op-croissant', 2, 1, 'LEFT')!;
    advanceEngine(engine, 1.6);
    const beforeX = engine.getSnapshot().enemies[0].x;
    engine.healAndChargeAllOperators();
    expect(engine.activateSkill(op.instanceId)).toBe(true);
    advanceEngine(engine, 0.5);
    const pushed = engine.getSnapshot().enemies[0];
    expect(pushed.buffs.some(({ effects }) => effects.freeze)).toBe(true);
    expect(pushed.x).toBeLessThan(beforeX);
    expect(pushed.displacementRemaining).toBe(0);

    advanceEngine(engine, 0.5);
    expect(engine.getSnapshot().enemies[0].x).toBe(pushed.x);
    advanceEngine(engine, 1.25);
    expect(engine.getSnapshot().enemies[0].x).toBeGreaterThan(pushed.x);
  });

  it('clears SB-03 (蜜糖高墙要塞) to victory with 6-operator combined arms squad', () => {
    const squad = [
      'op-croissant',
      'op-pudding',
      'op-strawberry',
      'op-macaron',
      'op-blueberry',
      'op-mint',
    ];
    const engine = new BattleEngine(FORTRESS_STAGE, squad);

    const plan: Array<{ id: string; x: number; y: number; dir: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT'; done: boolean }> = [
      { id: 'op-croissant', x: 4, y: 2, dir: 'LEFT', done: false },
      { id: 'op-macaron', x: 5, y: 1, dir: 'LEFT', done: false },
      { id: 'op-pudding', x: 6, y: 2, dir: 'LEFT', done: false },
      { id: 'op-strawberry', x: 5, y: 3, dir: 'RIGHT', done: false },
      { id: 'op-blueberry', x: 7, y: 2, dir: 'LEFT', done: false },
      { id: 'op-mint', x: 4, y: 1, dir: 'RIGHT', done: false },
    ];

    const initialSnap = engine.getSnapshot();
    expect(initialSnap.upcomingWaves.length).toBeGreaterThan(0);
    expect(initialSnap.upcomingWaves[0].nextSpawnInSec).toBeGreaterThan(0);

    for (let t = 0; t < 150; t += 0.05) {
      engine.step(0.05);
      const snap = engine.getSnapshot();

      for (const step of plan) {
        if (!step.done && snap.cost >= OPERATOR_MAP[step.id].cost) {
          if (engine.deployOperator(step.id, step.x, step.y, step.dir)) {
            step.done = true;
          }
        }
      }

      for (const op of snap.operators) {
        for (let i = 0; i < op.skills.length; i++) {
          const sk = op.skills[i];
          if (!sk.isActive && sk.sp >= sk.def.maxSp) {
            engine.activateSkill(op.instanceId, i);
          }
        }
      }

      if (snap.phase !== 'playing') {
        break;
      }
    }

    const finalSnap = engine.getSnapshot();
    expect(finalSnap.phase).toBe('victory');
    expect(finalSnap.life).toBeGreaterThan(0);
  });

  it('clears SB-01 (糖霜演习场) to victory with standard 3-operator strategy', () => {
    const engine = new BattleEngine(SANDBOX_STAGE, [
      'op-croissant',
      'op-strawberry',
      'op-macaron',
    ]);

    let placedVanguard = false;
    let placedSniper = false;
    let placedMedic = false;

    for (let t = 0; t < 120; t += 0.05) {
      engine.step(0.05);
      const snap = engine.getSnapshot();

      if (!placedVanguard && snap.cost >= OPERATOR_MAP['op-croissant'].cost) {
        if (engine.deployOperator('op-croissant', 5, 2, 'LEFT')) {
          placedVanguard = true;
        }
      }
      if (!placedSniper && snap.cost >= OPERATOR_MAP['op-macaron'].cost) {
        if (engine.deployOperator('op-macaron', 4, 2, 'LEFT')) {
          placedSniper = true;
        }
      }
      if (!placedMedic && snap.cost >= OPERATOR_MAP['op-strawberry'].cost) {
        if (engine.deployOperator('op-strawberry', 4, 3, 'RIGHT')) {
          placedMedic = true;
        }
      }

      for (const op of snap.operators) {
        for (let i = 0; i < op.skills.length; i++) {
          const sk = op.skills[i];
          if (!sk.isActive && sk.sp >= sk.def.maxSp) {
            engine.activateSkill(op.instanceId, i);
          }
        }
      }

      if (snap.phase !== 'playing') {
        break;
      }
    }

    const finalSnap = engine.getSnapshot();
    expect(finalSnap.phase).toBe('victory');
    expect(finalSnap.life).toBeGreaterThan(0);
  });

  it('clears SB-02 (焦糖双道试炼) to victory with 3-operator central choke strategy', () => {
    const engine = new BattleEngine(DUAL_LANE_STAGE, [
      'op-croissant',
      'op-strawberry',
      'op-macaron',
    ]);

    let placedVanguard = false;
    let placedSniper = false;
    let placedMedic = false;

    for (let t = 0; t < 120; t += 0.05) {
      engine.step(0.05);
      const snap = engine.getSnapshot();

      if (!placedVanguard && snap.cost >= OPERATOR_MAP['op-croissant'].cost) {
        if (engine.deployOperator('op-croissant', 4, 3, 'LEFT')) {
          placedVanguard = true;
        }
      }
      if (!placedSniper && snap.cost >= OPERATOR_MAP['op-macaron'].cost) {
        if (engine.deployOperator('op-macaron', 4, 1, 'LEFT')) {
          placedSniper = true;
        }
      }
      if (!placedMedic && snap.cost >= OPERATOR_MAP['op-strawberry'].cost) {
        if (engine.deployOperator('op-strawberry', 4, 2, 'DOWN')) {
          placedMedic = true;
        }
      }

      for (const op of snap.operators) {
        for (let i = 0; i < op.skills.length; i++) {
          const sk = op.skills[i];
          if (!sk.isActive && sk.sp >= sk.def.maxSp) {
            engine.activateSkill(op.instanceId, i);
          }
        }
      }

      if (snap.phase !== 'playing') {
        break;
      }
    }

    const finalSnap = engine.getSnapshot();
    expect(finalSnap.phase).toBe('victory');
    expect(finalSnap.life).toBeGreaterThan(0);
  });

  it('applies BattleSquadMember overrides, externalModifiers, redeploy pipeline, and deploymentLimit', () => {
    const stage = createCustomStage({
      initialCost: 40,
      maxCost: 99,
      deploymentLimit: 1,
    });

    const engine = new BattleEngine(
      stage,
      [
        {
          operatorId: 'op-croissant',
          overrides: {
            maxHpBonus: 200,
            atkBonus: 50,
            redeployTimePct: -0.1,
            unlockedSkillSlots: 1,
          },
        },
        {
          operatorId: 'op-macaron',
          countsTowardDeployLimit: false, // Summon-like slot exemption
        },
      ],
      {
        externalModifiers: [
          {
            id: 'relic-refund',
            stat: 'retreatRefundRate',
            sourceKind: 'relic',
            sourceLabel: '焦糖回收契约',
            flat: 0.25, // 0.50 -> 0.75 refund rate
          },
          {
            id: 'relic-cost',
            stat: 'cost',
            sourceKind: 'relic',
            sourceLabel: '先锋免税印章',
            flat: -2, // 10 -> 8 cost
            targetFilter: { roles: ['vanguard'] },
          },
        ],
        stageModifiers: [
          {
            id: 'stage-redeploy-up',
            stat: 'redeployTime',
            sourceKind: 'stage',
            sourceLabel: '极寒延迟',
            additivePct: 0.5, // Combined with -0.10 = +40% -> 35 * 1.4 = 49s
          },
        ],
      },
    );

    const initSnap = engine.getSnapshot();
    expect(initSnap.deploymentLimit).toBe(1);
    const croissantCard = initSnap.cards.find((c) => c.operatorId === 'op-croissant')!;
    expect(croissantCard.effectiveCost).toBe(8);
    expect(croissantCard.costDetail.tone).toBe('buff');
    expect(croissantCard.effectiveRedeployTime).toBe(49);
    expect(croissantCard.redeployDetail.tone).toBe('debuff');

    // Deploy op-croissant (consumes 1 deploymentLimit slot, costs 8 DP)
    const deployed = engine.deployOperator('op-croissant', 2, 1, 'LEFT')!;
    expect(deployed).not.toBeNull();
    expect(deployed.skills.length).toBe(1); // unlockedSkillSlots override
    expect(deployed.maxHp).toBe(OPERATOR_MAP['op-croissant'].maxHp + 200);
    expect(deployed.computedStats.atk.final).toBe(OPERATOR_MAP['op-croissant'].atk + 50);
    expect(deployed.computedStats.atk.tone).toBe('buff');
    expect(engine.getSnapshot().cost).toBe(32); // 40 - 8
    expect(engine.getSnapshot().deploymentCount).toBe(1);

    // op-macaron has countsTowardDeployLimit: false, so she can still deploy at limit=1!
    expect(engine.canDeployAt('op-macaron', 2, 0)).toBe(true);
    const macaron = engine.deployOperator('op-macaron', 2, 0, 'DOWN')!;
    expect(macaron).not.toBeNull();
    expect(engine.getSnapshot().deploymentCount).toBe(1);

    // Retreat op-croissant -> refunds floor(8 * 0.75) = 6 DP and applies 49s redeploy cooldown
    expect(engine.retreatOperator(deployed.instanceId)).toBe(true);
    const afterRetreat = engine.getSnapshot();
    expect(afterRetreat.cost).toBe(32 - 12 + 6); // 40 - 8 - 12(macaron) + 6
    expect(afterRetreat.deploymentCount).toBe(0);
    const updatedCard = afterRetreat.cards.find((c) => c.operatorId === 'op-croissant')!;
    expect(updatedCard.redeployRemaining).toBeCloseTo(49, 2);
    expect(updatedCard.effectiveCost).toBe(12);
  });

  it('enforces 3-phase attack windup/cooldown scaled by ASPD and cancels windup when target dies or retreats', () => {
    const stage = createCustomStage({
      initialCost: 50,
      spawns: [
        { id: 's1', enemyId: 'enemy-knight', routeId: 'r-main', startTime: 0.05, count: 2, interval: 5 },
      ],
    });

    // Place knight at spawn (0,1); deploy Croissant at (1,1) facing LEFT so knight is immediately in range
    const engine = new BattleEngine(stage, ['op-croissant']);
    engine.deployOperator('op-croissant', 1, 1, 'LEFT');

    // Step 0.15s -> deploy cooldown (0.05s) passed, Croissant is inside her 0.28s melee windup (zero dmg yet)
    advanceEngine(engine, 0.15);
    let snap = engine.getSnapshot();
    expect(snap.operators[0].attackState).toBe('windup');
    expect(snap.operators[0].windupRemaining).toBeGreaterThan(0);
    expect(snap.enemies[0].hp).toBe(snap.enemies[0].maxHp);

    // Clear enemy #1 mid-windup (enemy #2 spawns later so stage stays playing) -> windup cancels cleanly
    engine.clearAllActiveEnemies();
    engine.step(0.05);
    snap = engine.getSnapshot();
    expect(snap.operators[0].attackState).toBe('idle');
    expect(snap.operators[0].attackCooldown).toBe(0);

    // Verify ASPD scaling (+100 ASPD halves windup time and attack interval)
    const fastEngine = new BattleEngine(
      stage,
      ['op-croissant'],
      {
        externalModifiers: [
          {
            id: 'aspd-boost',
            stat: 'aspd',
            sourceKind: 'relic',
            sourceLabel: '双倍攻速糖浆',
            flat: 100, // effectiveAspd = 200 -> 0.28 * 0.5 = 0.14s windup
          },
        ],
      },
    );
    fastEngine.deployOperator('op-croissant', 1, 1, 'LEFT');
    advanceEngine(fastEngine, 0.1);
    const fastOp = fastEngine.getSnapshot().operators[0];
    expect(fastOp.attackState).toBe('windup');
    expect(fastOp.windupDuration).toBeCloseTo(0.14, 2);

    // By 0.25s, doubled-ASPD melee hit has already landed (0.05 + 0.14 = 0.19s)
    advanceEngine(fastEngine, 0.15);
    expect(fastEngine.getSnapshot().enemies[0].hp).toBeLessThan(ENEMY_MAP['enemy-knight'].maxHp);
  });

  it('spawns physical ProjectileEntity for ranged attacks/heals, deals impact on arrival, and supports retreat dodge', () => {
    const stage = createCustomStage({
      initialCost: 50,
      spawns: [
        { id: 's-caster', enemyId: 'enemy-caster', routeId: 'r-main', startTime: 0.05, count: 1, interval: 1 },
      ],
    });
    const engine = new BattleEngine(stage, ['op-croissant', 'op-macaron']);
    const bait = engine.deployOperator('op-croissant', 2, 1, 'RIGHT')!; // Facing away so caster stays alive
    expect(bait).not.toBeNull();

    // Advance until enemy-caster finishes cooldown (0.4s) + windup (0.20s) and fires a ProjectileEntity
    advanceEngine(engine, 0.70);
    let snap = engine.getSnapshot();
    expect(snap.projectiles.length).toBe(1);
    expect(snap.projectiles[0].kind).toBe('enemy_attack');
    // Operator has NOT taken projectile damage while projectile is still mid-flight!
    expect(snap.operators[0].hp).toBe(snap.operators[0].maxHp);
    engine.consumeEvents();

    // Retreat bait operator while projectile is still flying -> "撤退躲刀" results in zero hit events!
    expect(engine.retreatOperator(bait.instanceId)).toBe(true);
    advanceEngine(engine, 0.50);
    snap = engine.getSnapshot();
    expect(snap.projectiles.length).toBe(0);
    const hitEvents = engine.consumeEvents().filter((e) => e.type === 'hit');
    expect(hitEvents.length).toBe(0);

    // Verify ranged operator (op-macaron @ E1) + medic (op-strawberry @ E1) spawn physical projectiles on windup release over 3 tiles
    const combatStage = createCustomStage({
      initialCost: 50,
      spawns: [
        { id: 's-boss', enemyId: 'enemy-knight', routeId: 'r-main', startTime: 0.05, count: 1, interval: 1 },
      ],
    });
    const duelEngine = new BattleEngine(combatStage, [
      'op-pudding',
      { operatorId: 'op-strawberry', overrides: { elite: 1 } },
      { operatorId: 'op-macaron', overrides: { elite: 1 } },
    ]);
    const tank = duelEngine.deployOperator('op-pudding', 1, 1, 'LEFT')!;
    duelEngine.deployOperator('op-strawberry', 4, 0, 'LEFT');
    duelEngine.deployOperator('op-macaron', 3, 0, 'LEFT');

    // Advance just past macaron's windup (0.05 + 0.18 = 0.23s) -> projectile spawned in mid-air over ~3 tiles!
    advanceEngine(duelEngine, 0.30);
    snap = duelEngine.getSnapshot();
    expect(snap.projectiles.some((p) => p.kind === 'operator_attack')).toBe(true);
    expect(snap.enemies[0].hp).toBe(snap.enemies[0].maxHp);

    // Wait for sniper arrow to fly ~3 tiles (speed 9.5 -> ~0.32s)
    advanceEngine(duelEngine, 0.50);
    snap = duelEngine.getSnapshot();
    expect(snap.enemies[0].hp).toBeLessThan(snap.enemies[0].maxHp);

    // Advance until knight hits tank and medic fires & lands a healing projectile
    advanceEngine(duelEngine, 2.5);
    const healHits = duelEngine
      .consumeEvents()
      .filter((e) => e.type === 'hit' && e.damageType === 'heal' && e.targetId === tank.instanceId);
    expect(healHits.length).toBeGreaterThan(0);
  });

  it('resets basic attack cooldown when activating skills with resetAttackCooldown (A-skill-A)', () => {
    const stage = createCustomStage({
      initialCost: 50,
      spawns: [
        { id: 's1', enemyId: 'enemy-knight', routeId: 'r-main', startTime: 0.05, count: 1, interval: 1 },
      ],
    });
    const [baseSkill] = OPERATOR_MAP['op-croissant'].skills;
    const engine = new BattleEngine(stage, [{
      operatorId: 'op-croissant',
      equippedSkills: [{ ...baseSkill, resetAttackCooldown: true, effects: {} }],
    }]);
    const op = engine.deployOperator('op-croissant', 1, 1, 'LEFT')!;

    advanceEngine(engine, 0.40);
    const snapAfterHit = engine.getSnapshot();
    const afterFirstHitHp = snapAfterHit.enemies[0].hp;
    expect(afterFirstHitHp).toBeLessThan(ENEMY_MAP['enemy-knight'].maxHp);
    // Croissant is in deep post-swing cooldown (>0.6s remaining on 1.05s cycle)
    expect(snapAfterHit.operators[0].attackCooldown).toBeGreaterThan(0.5);

    // Activating the charged skill resets the attack cooldown immediately.
    engine.healAndChargeAllOperators();
    expect(engine.activateSkill(op.instanceId, 0)).toBe(true);
    expect(engine.getSnapshot().operators[0].attackCooldown).toBe(0);

    // The next basic attack lands well before the original cooldown would have ended.
    advanceEngine(engine, 0.35);
    expect(engine.getSnapshot().enemies[0].hp).toBeLessThan(afterFirstHitHp);
  });

  it('integrates stealth/reveal, camouflage windup cancellation, and dual-end taunt matrix in live combat', () => {
    // 1. Stealth enemy stays untargetable until revealed by a stealth revealer, and loses targetability again if the revealer retreats mid-windup
    const stealthStage = createCustomStage({
      initialCost: 60,
      spawns: [
        { id: 's-stealth', enemyId: 'enemy-truffle-assassin', routeId: 'r-main', startTime: 0.05, count: 1, interval: 1 },
      ],
    });
    const revealerId = 'op-test-stealth-revealer';
    OPERATOR_MAP[revealerId] = { ...OPERATOR_MAP['op-mint'], id: revealerId, revealsStealth: true };
    try {
      const stealthEngine = new BattleEngine(stealthStage, ['op-macaron', revealerId]);
      stealthEngine.deployOperator('op-macaron', 2, 0, 'LEFT');
      advanceEngine(stealthEngine, 0.6);
      expect(stealthEngine.getSnapshot().enemies[0].isRevealed).toBe(false);
      expect(stealthEngine.getSnapshot().operators[0].attackState).toBe('idle');

      // Deploy stealth revealer at (1,0) facing DOWN -> covers (1,1), revealing stealth assassin
      const revealer = stealthEngine.deployOperator(revealerId, 1, 0, 'DOWN')!;
      advanceEngine(stealthEngine, 0.15);
      let sSnap = stealthEngine.getSnapshot();
      expect(sSnap.enemies[0].isRevealed).toBe(true);
      const macaronInstance = sSnap.operators.find((o) => o.def.id === 'op-macaron')!;
      expect(macaronInstance.attackState).toBe('windup');

      // Retreat revealer mid-macaron windup -> assassin drops back into stealth & macaron's windup cancels cleanly
      expect(stealthEngine.retreatOperator(revealer.instanceId)).toBe(true);
      stealthEngine.step(0.05);
      sSnap = stealthEngine.getSnapshot();
      expect(sSnap.enemies[0].isRevealed).toBe(false);
      expect(sSnap.operators[0].attackState).toBe('idle');
    } finally {
      delete OPERATOR_MAP[revealerId];
    }

    // 2. Dual-end taunt: Defender (+1 taunt) overrides later-deployed Medic inside caster range
    const camoStage = createCustomStage({
      initialCost: 60,
      spawns: [
        { id: 's-caster', enemyId: 'enemy-caster', routeId: 'r-main', startTime: 0.05, count: 1, interval: 1 },
      ],
    });
    const camoEngine = new BattleEngine(camoStage, ['op-pudding', 'op-strawberry']);
    const defender = camoEngine.deployOperator('op-pudding', 2, 1, 'LEFT')!;
    const medic = camoEngine.deployOperator('op-strawberry', 2, 0, 'DOWN')!;
    // Both (2,1) and (2,0) are inside enemy-caster range -> caster locks onto defender (+1 taunt beats deployOrder 2)
    advanceEngine(camoEngine, 0.55);
    expect(camoEngine.getSnapshot().enemies[0].windupTargetId).toBe(defender.instanceId);

    // 3. Medic Camouflage skill cancels an incoming enemy-caster ranged windup immediately
    const medicSkill = OPERATOR_MAP['op-strawberry'].skills[0];
    const soloCamoEngine = new BattleEngine(camoStage, [{
      operatorId: 'op-strawberry',
      equippedSkills: [{
        ...medicSkill,
        effects: {
          selfBuff: { id: 'test-camouflage', label: 'Camouflage', duration: 10, color: '#F472B6', effects: { camouflage: true } },
        },
      }],
    }]);
    const soloMedic = soloCamoEngine.deployOperator('op-strawberry', 2, 0, 'DOWN')!;
    advanceEngine(soloCamoEngine, 0.55);
    expect(soloCamoEngine.getSnapshot().enemies[0].attackState).toBe('windup');
    expect(soloCamoEngine.getSnapshot().enemies[0].windupTargetId).toBe(soloMedic.instanceId);

    soloCamoEngine.healAndChargeAllOperators();
    expect(soloCamoEngine.activateSkill(soloMedic.instanceId, 0)).toBe(true);
    expect(soloCamoEngine.getSnapshot().operators[0].isCamouflaged).toBe(true);
    soloCamoEngine.step(0.05);
    expect(soloCamoEngine.getSnapshot().enemies[0].attackState).toBe('idle');
    expect(soloCamoEngine.getSnapshot().projectiles.length).toBe(0);
    // Keeping earlier medic ref used cleanly
    expect(medic.def.id).toBe('op-strawberry');
  });

  it('clears SB-04 (暗影糖霜迷阵) to victory with stealth reveal & taunt line', () => {
    const squad = [
      'op-croissant',
      'op-pudding',
      'op-mint',
      'op-macaron',
      'op-blueberry',
      'op-strawberry',
    ];
    const engine = new BattleEngine(SHADOW_MAZE_STAGE, squad);

    const plan: Array<{ id: string; x: number; y: number; dir: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT'; done: boolean }> = [
      { id: 'op-croissant', x: 5, y: 1, dir: 'LEFT', done: false },
      { id: 'op-pudding', x: 5, y: 3, dir: 'LEFT', done: false },
      { id: 'op-mint', x: 4, y: 2, dir: 'DOWN', done: false },
      { id: 'op-macaron', x: 6, y: 2, dir: 'LEFT', done: false },
      { id: 'op-blueberry', x: 4, y: 4, dir: 'UP', done: false },
      { id: 'op-strawberry', x: 6, y: 4, dir: 'UP', done: false },
    ];

    for (let t = 0; t < 150; t += 0.05) {
      engine.step(0.05);
      const snap = engine.getSnapshot();

      for (const step of plan) {
        if (!step.done && snap.cost >= OPERATOR_MAP[step.id].cost) {
          if (engine.deployOperator(step.id, step.x, step.y, step.dir)) {
            step.done = true;
          }
        }
      }

      for (const op of snap.operators) {
        for (let i = 0; i < op.skills.length; i++) {
          const sk = op.skills[i];
          if (!sk.isActive && sk.sp >= sk.def.maxSp) {
            engine.activateSkill(op.instanceId, i);
          }
        }
      }

      if (snap.phase !== 'playing') {
        break;
      }
    }

    const finalSnap = engine.getSnapshot();
    expect(finalSnap.phase).toBe('victory');
    expect(finalSnap.life).toBeGreaterThan(0);
  });

  it('integrates Stage 12 shields, multi-block, unblockable phantoms, bind/levitate/sleep, immunities, and SB-05 victory', () => {
    // 1. Multi-block consumption (blockConsume: 2) + white shield depletion
    const blockStage = createCustomStage({
      initialCost: 60,
      spawns: [
        { id: 's-col', enemyId: 'enemy-colossus-mille', routeId: 'r-main', startTime: 0.05, count: 1, interval: 1 },
        { id: 's-gb', enemyId: 'enemy-gingerbread', routeId: 'r-main', startTime: 6.5, count: 1, interval: 1 },
      ],
    });
    const blockEngine = new BattleEngine(blockStage, ['op-croissant']);
    const vanguard = blockEngine.deployOperator('op-croissant', 3, 1, 'LEFT')!;
    // Advance until colossus reaches Croissant at x=3 (~6.1s) and absorbs Croissant's strikes
    advanceEngine(blockEngine, 8.2);
    let bSnap = blockEngine.getSnapshot();
    const colossus = bSnap.enemies.find((e) => e.def.id === 'enemy-colossus-mille');
    expect(colossus).toBeDefined();
    expect(colossus!.shield).toBeLessThan(900);
    expect(colossus!.blockedByOperatorId).toBe(vanguard.instanceId);
    // Advance further until gingerbread arrives (~10.4s): because Colossus consumes 2/2 block, gingerbread slips past!
    advanceEngine(blockEngine, 4.0);
    bSnap = blockEngine.getSnapshot();
    const gingerbread = bSnap.enemies.find((e) => e.def.id === 'enemy-gingerbread');
    expect(gingerbread).toBeDefined();
    expect(gingerbread!.blockedByOperatorId).toBeNull();
    expect(bSnap.operators[0].blockedEnemyIds).toEqual([colossus!.instanceId]);

    // Activating Croissant S2 grants 420 white shield in addition to HoT
    blockEngine.healAndChargeAllOperators();
    expect(blockEngine.activateSkill(vanguard.instanceId, 1)).toBe(true);
    bSnap = blockEngine.getSnapshot();
    expect(bSnap.operators[0].shield).toBeGreaterThan(0);
    expect(bSnap.operators[0].shield).toBeLessThanOrEqual(420);

    // 2. Dodge RNG + True damage bypass + Unblockable phantom + Immune status event
    const dodgeStage = createCustomStage({
      initialCost: 60,
      spawns: [
        { id: 's-phantom', enemyId: 'enemy-meringue-phantom', routeId: 'r-main', startTime: 0.05, count: 1, interval: 1 },
      ],
    });
    const luckyDodgeEngine = new BattleEngine(dodgeStage, ['op-pudding'], {
      rng: () => 0.1, // Below phantom's 35% physicalDodge -> Pudding's physical hits get dodged!
    });
    const blocker = luckyDodgeEngine.deployOperator('op-pudding', 3, 1, 'LEFT')!;
    luckyDodgeEngine.deployOperator('op-pudding', 1, 1, 'RIGHT');
    // Unblockable phantom never gets blocked even on the exact same tile, and Pudding attacks are dodged
    advanceEngine(luckyDodgeEngine, 5.0);
    const dodgeSnap = luckyDodgeEngine.getSnapshot();
    const dodgeEvents = luckyDodgeEngine.consumeEvents();
    expect(dodgeEvents.some((e) => e.type === 'dodge')).toBe(true);
    // Unblockable phantom passes right through and is never captured into blockedEnemyIds
    expect(dodgeSnap.operators[0].blockedEnemyIds.length).toBe(0);
    // True damage hits Pudding ignoring high DEF!
    expect(blocker.hp).toBeLessThan(blocker.maxHp);

    // 3. Stun-immune & Levitate-immune Frost Royal emits status_immune instead of being controlled
    try {
      OPERATOR_MAP['test-stun-caster'] = {
        ...OPERATOR_MAP['op-pudding'],
        id: 'test-stun-caster',
        atk: 120,
        damageType: 'physical',
        onHitBuff: {
          id: 'buff-test-stun',
          label: '震荡眩晕',
          duration: 2.5,
          color: '#F59E0B',
          effects: { stun: true },
        },
        skills: [],
      };
      const immuneStage = createCustomStage({
        initialCost: 60,
        spawns: [
          { id: 's-royal', enemyId: 'enemy-frost-royal', routeId: 'r-main', startTime: 0.05, count: 1, interval: 1 },
        ],
      });
      const immuneEngine = new BattleEngine(immuneStage, ['test-stun-caster'], { rng: () => 0.99 });
      immuneEngine.deployOperator('test-stun-caster', 2, 1, 'LEFT');
      advanceEngine(immuneEngine, 5.0);
      const imEvents = immuneEngine.consumeEvents();
      const imSnap = immuneEngine.getSnapshot();
      expect(imEvents.some((e) => e.type === 'status_immune' && e.label.includes('眩晕免疫'))).toBe(true);
      if (imSnap.enemies[0]) {
        expect(imSnap.enemies[0].isStunned).toBe(false);
      }
    } finally {
      delete OPERATOR_MAP['test-stun-caster'];
    }

    // 4. Levitate lifts enemy airborne (breaks block + ground melee stops hitting) & Sleep makes invulnerable/untargetable
    try {
      OPERATOR_MAP['test-levitate-caster'] = {
        ...OPERATOR_MAP['op-mint'],
        id: 'test-levitate-caster',
        atk: 50,
        damageType: 'arts',
        canTargetAir: true,
        onHitBuff: {
          id: 'buff-test-levitate',
          label: '浮空测试',
          duration: 3.0,
          color: '#38BDF8',
          effects: { levitate: true },
        },
        skills: [],
      };
      OPERATOR_MAP['test-sleep-supporter'] = {
        ...OPERATOR_MAP['op-mint'],
        id: 'test-sleep-supporter',
        atk: 40,
        damageType: 'arts',
        onHitBuff: {
          id: 'buff-test-sleep',
          label: '沉睡测试',
          duration: 5.0,
          color: '#818CF8',
          effects: { sleep: true },
        },
        skills: [],
      };

      const ctrlStage = createCustomStage({
        initialCost: 90,
        spawns: [
          { id: 's-gb', enemyId: 'enemy-knight', routeId: 'r-main', startTime: 0.05, count: 1, interval: 1 },
        ],
      });
      const levEngine = new BattleEngine(ctrlStage, ['op-croissant', 'test-levitate-caster']);
      levEngine.deployOperator('op-croissant', 2, 1, 'LEFT');
      advanceEngine(levEngine, 4.8);
      expect(levEngine.getSnapshot().operators[0].blockedEnemyIds.length).toBe(1);
      // Deploy levitate caster -> levitates blocked knight, breaking ground block & halting melee Croissant
      levEngine.deployOperator('test-levitate-caster', 2, 0, 'DOWN');
      advanceEngine(levEngine, 0.8);
      const levSnap = levEngine.getSnapshot();
      expect(levSnap.enemies[0].isLevitated).toBe(true);
      expect(levSnap.operators[0].blockedEnemyIds.length).toBe(0);

      const sleepEngine = new BattleEngine(ctrlStage, ['op-macaron', 'test-sleep-supporter']);
      const sleeper = sleepEngine.deployOperator('test-sleep-supporter', 2, 0, 'DOWN')!;
      advanceEngine(sleepEngine, 2.2);
      expect(sleepEngine.getSnapshot().enemies[0].isSleeping).toBe(true);
      sleepEngine.retreatOperator(sleeper.instanceId);
      const hpAtSleep = sleepEngine.getSnapshot().enemies[0].hp;
      sleepEngine.deployOperator('op-macaron', 3, 0, 'LEFT');
      advanceEngine(sleepEngine, 1.0);
      // Sleeping enemy remains untargetable and invulnerable while Macaron stands by
      expect(sleepEngine.getSnapshot().operators[0].attackState).toBe('idle');
      expect(sleepEngine.getSnapshot().enemies[0].hp).toBe(hpAtSleep);
    } finally {
      delete OPERATOR_MAP['test-levitate-caster'];
      delete OPERATOR_MAP['test-sleep-supporter'];
    }

    // 5. Full SB-05 (白盾穿甲试炼场) sandbox victory simulation
    const sb5Engine = new BattleEngine(SHIELD_TRIAL_STAGE, [
      'op-croissant',
      'op-pudding',
      'op-mint',
      'op-macaron',
      'op-blueberry',
      'op-strawberry',
    ], { rng: () => 0.99 }); // The dodge behavior itself is covered by the fixed low roll above.
    const sb5Plan: Array<{ id: string; x: number; y: number; dir: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT'; done: boolean }> = [
      { id: 'op-croissant', x: 5, y: 2, dir: 'LEFT', done: false },
      { id: 'op-macaron', x: 6, y: 1, dir: 'DOWN', done: false },
      { id: 'op-mint', x: 4, y: 2, dir: 'RIGHT', done: false },
      { id: 'op-blueberry', x: 6, y: 3, dir: 'UP', done: false },
      { id: 'op-strawberry', x: 8, y: 2, dir: 'LEFT', done: false },
      { id: 'op-pudding', x: 7, y: 2, dir: 'LEFT', done: false },
    ];

    for (let t = 0; t < 160; t += 0.05) {
      sb5Engine.step(0.05);
      const snap = sb5Engine.getSnapshot();
      for (const step of sb5Plan) {
        if (!step.done && snap.cost >= OPERATOR_MAP[step.id].cost) {
          if (sb5Engine.deployOperator(step.id, step.x, step.y, step.dir)) {
            step.done = true;
          }
        }
      }
      for (const op of snap.operators) {
        for (let i = 0; i < op.skills.length; i++) {
          const sk = op.skills[i];
          if (!sk.isActive && sk.sp >= sk.def.maxSp) {
            sb5Engine.activateSkill(op.instanceId, i);
          }
        }
      }
      if (snap.phase !== 'playing') break;
    }

    const sb5Final = sb5Engine.getSnapshot();
    expect(sb5Final.phase).toBe('victory');
    expect(sb5Final.life).toBeGreaterThan(0);
  });

  it('integrates Stage 13 weight/force push-pull physics, pit terrain kills, and SB-06 victory', () => {
    // 1. Direct pit kill via Croissant S2 push on a weight-0 puff
    const rightPitStage = createCustomStage({
      initialCost: 60,
      cols: 6,
      rows: 4,
      tiles: [
        ['wall', 'high', 'high', 'pit', 'high', 'wall'],
        ['wall', 'ground', 'ground', 'pit', 'ground', 'wall'],
        ['spawn', 'ground', 'ground', 'ground', 'ground', 'goal'],
        ['wall', 'high', 'high', 'ground', 'high', 'wall'],
      ],
      routes: [
        {
          id: 'r-main',
          label: 'Test Route',
          isAirRoute: false,
          waypoints: [
            { x: 0, y: 2 },
            { x: 5, y: 2 },
          ],
        },
      ],
      spawns: [
        { id: 's-puff', enemyId: 'enemy-marshmallow-puff', routeId: 'r-main', startTime: 0.05, count: 1, interval: 1 },
      ],
    });

    const pushEngine = new BattleEngine(rightPitStage, ['op-croissant']);
    const pusher = pushEngine.deployOperator('op-croissant', 3, 3, 'UP')!;
    // Advance until marshmallow puff crosses (3, 2) directly in front of Croissant (t ~ 3.9s)
    advanceEngine(pushEngine, 3.9);
    expect(pushEngine.getSnapshot().enemies.length).toBe(1);
    pushEngine.healAndChargeAllOperators();
    expect(pushEngine.activateSkill(pusher.instanceId, 1)).toBe(true);
    advanceEngine(pushEngine, 0.5);
    const pushEvents = pushEngine.consumeEvents();
    expect(pushEvents.some((e) => e.type === 'displacement' && e.kind === 'push')).toBe(true);
    expect(pushEvents.some((e) => e.type === 'pit_kill')).toBe(true);
    expect(pushEngine.getSnapshot().phase).toBe('victory');

    // 2. A weight debuff lets a force-2 pull move a normally resistant golem.
    const pullStage = createCustomStage({
      initialCost: 90,
      spawns: [
        { id: 's-golem', enemyId: 'enemy-toffee-golem', routeId: 'r-main', startTime: 0.05, count: 1, interval: 1 },
      ],
    });
    const mintSkill = OPERATOR_MAP['op-mint'].skills[1];
    const pullEngine = new BattleEngine(pullStage, ['op-croissant', {
      operatorId: 'op-mint',
      equippedSkills: [{
        ...mintSkill,
        range: undefined,
        effects: {
          ...mintSkill.effects,
          onHitBuff: { id: 'test-weightless', label: 'Weightless', duration: 4, color: '#38BDF8', effects: { weightFlat: -1 } },
        },
      }],
    }]);
    expect(pullEngine.deployOperator('op-mint', 3, 1, 'LEFT')).toBeNull(); // High-only cannot go on ground
    const weightChecker = pullEngine.deployOperator('op-croissant', 3, 1, 'LEFT')!;
    const mintHigh = pullEngine.deployOperator('op-mint', 3, 0, 'DOWN')!;
    advanceEngine(pullEngine, 6.2); // Golem reaches (2.55, 1)
    pullEngine.healAndChargeAllOperators();
    pullEngine.consumeEvents();
    expect(pullEngine.activateSkill(weightChecker.instanceId, 1)).toBe(true);
    const heavyPush = pullEngine.consumeEvents().find((e) => e.type === 'displacement');
    expect(heavyPush && heavyPush.type === 'displacement' ? heavyPush.distance : 9).toBeLessThan(0.5);

    advanceEngine(pullEngine, 0.3);
    expect(pullEngine.activateSkill(mintHigh.instanceId, 0)).toBe(true);
    const debuffedPull = pullEngine.consumeEvents().find((e) => e.type === 'displacement');
    expect(debuffedPull && debuffedPull.type === 'displacement' ? debuffedPull.distance : 0).toBeGreaterThanOrEqual(0.85);
    expect(pullEngine.getSnapshot().enemies[0].computedStats.weight.final).toBe(2);

    // 3. Full SB-06 (焦糖深渊推拉场) sandbox victory simulation
    const sb6Engine = new BattleEngine(ABYSS_PUSH_STAGE, [
      'op-croissant',
      'op-macaron',
      'op-mint',
      'op-pudding',
      'op-blueberry',
      'op-strawberry',
    ]);
    const sb6Plan: Array<{ id: string; x: number; y: number; dir: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT'; done: boolean }> = [
      { id: 'op-croissant', x: 5, y: 2, dir: 'LEFT', done: false },
      { id: 'op-macaron', x: 6, y: 0, dir: 'DOWN', done: false },
      { id: 'op-mint', x: 4, y: 0, dir: 'DOWN', done: false },
      { id: 'op-pudding', x: 5, y: 3, dir: 'LEFT', done: false },
      { id: 'op-blueberry', x: 6, y: 4, dir: 'UP', done: false },
      { id: 'op-strawberry', x: 7, y: 2, dir: 'LEFT', done: false },
    ];

    for (let t = 0; t < 160; t += 0.05) {
      sb6Engine.step(0.05);
      const snap = sb6Engine.getSnapshot();
      for (const step of sb6Plan) {
        if (!step.done && snap.cost >= OPERATOR_MAP[step.id].cost) {
          if (sb6Engine.deployOperator(step.id, step.x, step.y, step.dir)) {
            step.done = true;
          }
        }
      }
      for (const op of snap.operators) {
        for (let i = 0; i < op.skills.length; i++) {
          const sk = op.skills[i];
          if (!sk.isActive && sk.sp >= sk.def.maxSp) {
            sb6Engine.activateSkill(op.instanceId, i);
          }
        }
      }
      if (snap.phase !== 'playing') break;
    }

    const sb6Final = sb6Engine.getSnapshot();
    expect(sb6Final.phase).toBe('victory');
    expect(sb6Final.life).toBeGreaterThan(0);
  });

  it('integrates Stage 14 A* dynamic rerouting, no_deploy_ground, anti-deadlock crates, deployment limit, and SB-07 victory', () => {
    const engine = new BattleEngine(CRATE_MAZE_STAGE, [
      'op-croissant',
      'op-macaron',
      'op-blueberry',
      'op-strawberry',
      'op-pudding',
    ]);

    // 1. no_deploy_ground prevents deploying operators AND placing crates
    expect(engine.canDeployAt('op-croissant', 3, 1)).toBe(false);
    expect(engine.deployOperator('op-croissant', 3, 1, 'LEFT')).toBeNull();
    expect(engine.checkCratePlacement(3, 1).allowed).toBe(false);

    // 2. Placing 1st crate at (2, 1) succeeds (5 DP, 0 deploy slots used!) & reroutes north route through south!
    const initSnap = engine.getSnapshot();
    expect(initSnap.crateStock).toBe(3);
    const crate1 = engine.placeCrate(2, 1);
    expect(crate1).not.toBeNull();
    const afterCrateSnap = engine.getSnapshot();
    expect(afterCrateSnap.crateStock).toBe(2);
    expect(afterCrateSnap.deploymentCount).toBe(0); // Crates do not count toward 4-operator limit!
    const northRoute = afterCrateSnap.dynamicRoutes.find((r) => r.id === 'sb7-north')!;
    expect(northRoute.waypoints.some((p) => p.y === 3)).toBe(true);

    // 3. Anti-deadlock prevents placing 2nd crate that seals (1, 2) or (7, 3) completely!
    const sealCheck = engine.checkCratePlacement(1, 2);
    expect(sealCheck.allowed).toBe(false);
    expect(sealCheck.reason).toContain('防堵死');
    expect(engine.placeCrate(1, 2)).toBeNull();

    // Also verifies live ground enemies reroute dynamically when a crate is removed and placed
    expect(engine.removeCrate(crate1!.id)).toBe(true);
    expect(engine.getSnapshot().crateStock).toBe(3);
    expect(engine.placeCrate(2, 1)).not.toBeNull();

    // 4. Enforce global deploymentLimit: 4 on SB-07 while defending both merged waves to victory!
    const sb7Plan: Array<{ id: string; x: number; y: number; dir: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT'; done: boolean }> = [
      { id: 'op-croissant', x: 6, y: 3, dir: 'LEFT', done: false },
      { id: 'op-macaron', x: 4, y: 2, dir: 'UP', done: false },
      { id: 'op-blueberry', x: 5, y: 2, dir: 'DOWN', done: false },
      { id: 'op-strawberry', x: 6, y: 2, dir: 'DOWN', done: false },
    ];

    for (let t = 0; t < 160; t += 0.05) {
      engine.step(0.05);
      const snap = engine.getSnapshot();

      for (const step of sb7Plan) {
        if (!step.done && snap.cost >= OPERATOR_MAP[step.id].cost) {
          if (engine.deployOperator(step.id, step.x, step.y, step.dir)) {
            step.done = true;
          }
        }
      }

      // Verify 5th operator is blocked by global deploymentLimit (4)
      if (snap.deploymentCount >= 4) {
        expect(engine.canDeployAt('op-pudding', 5, 3)).toBe(false);
      }

      for (const op of snap.operators) {
        for (let i = 0; i < op.skills.length; i++) {
          const sk = op.skills[i];
          if (!sk.isActive && sk.sp >= sk.def.maxSp) {
            engine.activateSkill(op.instanceId, i);
          }
        }
      }

      if (snap.phase !== 'playing') break;
    }

    const finalSnap = engine.getSnapshot();
    expect(finalSnap.phase).toBe('victory');
    expect(finalSnap.life).toBeGreaterThan(0);
  });

  it('burns a blocked enemy whose body still overlaps the neighboring caramel tile', () => {
    const stage = createCustomStage({
      terrainTraits: [{ x: 2, y: 1, trait: 'burn_caramel' }],
      spawns: [
        { id: 'burn-test', enemyId: 'enemy-gingerbread', routeId: 'r-main', startTime: 0.05, count: 1, interval: 0 },
      ],
    });
    const engine = new BattleEngine(stage, ['op-croissant'], {
      externalHooks: [{ id: 'prevent-operator-damage', onBeforeAttack: (event) => { event.cancel = true; } }],
    });
    const blocker = engine.deployOperator('op-croissant', 3, 1, 'LEFT')!;
    advanceEngine(engine, 4.2);
    const blocked = engine.getSnapshot().enemies[0];
    expect(blocked.blockedByOperatorId).toBe(blocker.instanceId);
    expect(Math.round(blocked.x)).toBe(3);
    expect(blocked.x).toBeLessThan(2.7);

    engine.consumeEvents();
    advanceEngine(engine, 1.1);
    expect(engine.getSnapshot().enemies[0].hp).toBe(blocked.hp - 120);
    expect(engine.consumeEvents().filter(
      (event) => event.type === 'hit' && event.targetId === blocked.instanceId && event.damageType === 'true',
    )).toHaveLength(2);

    expect(engine.retreatOperator(blocker.instanceId)).toBe(true);
    advanceEngine(engine, 0.4);
    const escaped = engine.getSnapshot().enemies[0];
    expect(escaped.x).toBeGreaterThan(2.7);
    advanceEngine(engine, 0.6);
    expect(engine.getSnapshot().enemies[0].hp).toBe(escaped.hp);
  });

  it('integrates Stage 15 terrain traits, neutral devices (bomb/gramophone/supply), all 8 HookBus events, and SB-08 victory', () => {
    // 1. HookBus captures all 8 lifecycle events + cancellation/mutation + terrain traits + devices
    const seenHooks = new Set<string>();
    const killCauses: string[] = [];

    const stage = createCustomStage({
      cols: 6,
      rows: 4,
      initialCost: 90,
      tiles: [
        ['wall', 'high', 'high', 'high', 'high', 'wall'],
        ['spawn', 'ground', 'ground', 'ground', 'ground', 'goal'],
        ['wall', 'high', 'high', 'high', 'high', 'wall'],
        ['wall', 'wall', 'wall', 'wall', 'wall', 'wall'],
      ],
      routes: [
        {
          id: 'r-g',
          label: 'Ground',
          isAirRoute: false,
          waypoints: [
            { x: 0, y: 1 },
            { x: 5, y: 1 },
          ],
        },
        {
          id: 'r-air',
          label: 'Air',
          isAirRoute: true,
          waypoints: [
            { x: 0, y: 1 },
            { x: 5, y: 1 },
          ],
        },
      ],
      terrainTraits: [
        { x: 2, y: 0, trait: 'atk_icing' },
        { x: 3, y: 0, trait: 'aa_rune' },
        { x: 3, y: 1, trait: 'heal_cream' },
        { x: 1, y: 1, trait: 'burn_caramel' },
      ],
      initialDevices: [
        {
          id: 'd-bomb',
          type: 'candy_bomb',
          name: 'Bomb',
          description: '',
          gridX: 2,
          gridY: 1,
          triggerCost: 3,
          radius: 1.9,
          power: 1000,
          cooldown: 2.0,
        },
        {
          id: 'd-gram',
          type: 'gramophone',
          name: 'Gramophone',
          description: '',
          gridX: 4,
          gridY: 0,
          radius: 3.0,
          power: 400,
        },
        {
          id: 'd-supply',
          type: 'supply_station',
          name: 'Supply',
          description: '',
          gridX: 2,
          gridY: 2,
          triggerCost: 4,
          radius: 1.8,
          power: 5,
          cooldown: 8,
        },
      ],
      spawns: [
        { id: 's-g1', enemyId: 'enemy-gingerbread', routeId: 'r-g', startTime: 0.05, count: 1, interval: 1 },
        { id: 's-air1', enemyId: 'enemy-drone', routeId: 'r-air', startTime: 0.1, count: 1, interval: 1 },
        { id: 's-late', enemyId: 'enemy-knight', routeId: 'r-g', startTime: 4.8, count: 1, interval: 1 },
      ],
    });

    const engine = new BattleEngine(stage, ['op-blueberry', 'op-macaron', 'op-croissant'], {
      externalHooks: [
        {
          id: 'test-audit-hook',
          onDeploy: () => seenHooks.add('onDeploy'),
          onRetreat: () => seenHooks.add('onRetreat'),
          onKill: (ctx) => {
            seenHooks.add('onKill');
            killCauses.push(ctx.cause);
          },
          onBeforeAttack: () => seenHooks.add('onBeforeAttack'),
          onHit: () => seenHooks.add('onHit'),
          onTakeDamage: () => seenHooks.add('onTakeDamage'),
          onSkillStart: () => seenHooks.add('onSkillStart'),
          onTick: () => seenHooks.add('onTick'),
        },
      ],
    });

    // Cannot deploy on non-consumed device tile (2, 1)
    expect(engine.canDeployAt('op-croissant', 2, 1)).toBe(false);

    // Deploy Blueberry on atk_icing (2, 0): ATK boosted +30% via terrain StatModifier!
    const blueberry = engine.deployOperator('op-blueberry', 2, 0, 'DOWN')!;
    expect(blueberry.computedStats.atk.final).toBe(Math.round(OPERATOR_MAP['op-blueberry'].atk * 1.3));
    expect(blueberry.computedStats.atk.sources.some((s) => s.sourceKind === 'terrain')).toBe(true);

    // Deploy Macaron on aa_rune (3, 0) adjacent to gramophone (4, 0): charges gramophone & hits air +35%!
    const macaron = engine.deployOperator('op-macaron', 3, 0, 'DOWN')!;
    const tank = engine.deployOperator('op-croissant', 3, 1, 'LEFT')!; // On heal_cream & inside supply_station radius!
    tank.hp = 1000;

    // Step 0.6s: gingerbread enters burn_caramel (1,1) and takes burn damage + aa_rune macaron hits drone
    advanceEngine(engine, 1.5);
    expect(seenHooks.has('onDeploy')).toBe(true);
    expect(seenHooks.has('onTick')).toBe(true);
    expect(seenHooks.has('onBeforeAttack')).toBe(true);
    expect(seenHooks.has('onHit')).toBe(true);
    expect(seenHooks.has('onTakeDamage')).toBe(true);
    // Tank on heal_cream + supply station healed up
    expect(engine.getSnapshot().operators.find((o) => o.instanceId === tank.instanceId)!.hp).toBeGreaterThan(1000);

    // Trigger bomb & supply station & skill, then advance to occupy gramophone (phase remains 'playing' until s-late arrives at 4.8s!)
    engine.healAndChargeAllOperators();
    expect(engine.activateSkill(blueberry.instanceId, 0)).toBe(true);
    expect(seenHooks.has('onSkillStart')).toBe(true);
    expect(engine.triggerDevice('d-supply')).toBe(true);
    expect(engine.triggerDevice('d-bomb')).toBe(true);
    expect(engine.getSnapshot().devices.find((d) => d.id === 'd-bomb')!.consumed).toBe(true);

    // Advance 3s so gramophone at (4,0) next to Macaron (3,0) reaches 100% -> friendly!
    advanceEngine(engine, 3.0);
    expect(engine.getSnapshot().devices.find((d) => d.id === 'd-gram')!.owner).toBe('friendly');

    expect(engine.retreatOperator(macaron.instanceId)).toBe(true);
    expect(seenHooks.has('onRetreat')).toBe(true);
    advanceEngine(engine, 12.0);
    expect(seenHooks.has('onKill')).toBe(true);
    expect(killCauses.length).toBeGreaterThan(0);

    // Test HookBus onBeforeAttack cancellation blocks damage completely
    const cancelEngine = new BattleEngine(
      createCustomStage({
        initialCost: 60,
        spawns: [{ id: 's1', enemyId: 'enemy-knight', routeId: 'r-main', startTime: 0.05, count: 1, interval: 1 }],
      }),
      ['op-croissant'],
      {
        externalHooks: [
          {
            id: 'pacifist',
            onBeforeAttack: (ctx) => {
              ctx.cancel = true;
            },
          },
        ],
      },
    );
    cancelEngine.deployOperator('op-croissant', 2, 1, 'LEFT');
    advanceEngine(cancelEngine, 5.5);
    expect(cancelEngine.getSnapshot().enemies[0].hp).toBe(ENEMY_MAP['enemy-knight'].maxHp);

    // 2. Full SB-08 (糖霜工坊终极试炼) sandbox victory simulation
    const sb8Engine = new BattleEngine(WORKSHOP_FINALE_STAGE, [
      'op-croissant',
      'op-macaron',
      'op-blueberry',
      'op-mint',
      'op-pudding',
      'op-strawberry',
    ]);
    // Also test preset_crate is unremovable while player crate works normally
    expect(sb8Engine.removeCrate('dev-preset-crate-1')).toBe(false);
    const sb8Plan: Array<{ id: string; x: number; y: number; dir: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT'; done: boolean }> = [
      { id: 'op-croissant', x: 6, y: 3, dir: 'LEFT', done: false }, // heal_cream + next to pit (6,4)
      { id: 'op-macaron', x: 3, y: 2, dir: 'UP', done: false }, // aa_rune!
      { id: 'op-blueberry', x: 5, y: 2, dir: 'DOWN', done: false }, // atk_icing + next to gramophone (4,2) & supply (6,2)!
      { id: 'op-mint', x: 4, y: 4, dir: 'UP', done: false }, // taunt_down overlooking (4..6, 2..4)!
      { id: 'op-pudding', x: 7, y: 1, dir: 'LEFT', done: false },
      { id: 'op-strawberry', x: 5, y: 4, dir: 'UP', done: false }, // heals frontline (5..6, 3..4)!
    ];
    let bombTriggered = false;

    for (let t = 0; t < 160; t += 0.05) {
      sb8Engine.step(0.05);
      const snap = sb8Engine.getSnapshot();
      for (const step of sb8Plan) {
        if (!step.done && snap.cost >= OPERATOR_MAP[step.id].cost) {
          if (sb8Engine.deployOperator(step.id, step.x, step.y, step.dir)) {
            step.done = true;
          }
        }
      }
      if (!bombTriggered && snap.elapsedTime >= 15 && snap.cost >= 3) {
        if (sb8Engine.triggerDevice('dev-candy-bomb-1')) {
          bombTriggered = true;
        }
      }
      for (const op of snap.operators) {
        for (let i = 0; i < op.skills.length; i++) {
          const sk = op.skills[i];
          if (!sk.isActive && sk.sp >= sk.def.maxSp) {
            sb8Engine.activateSkill(op.instanceId, i);
          }
        }
      }
      if (snap.phase !== 'playing') break;
    }

    const sb8Final = sb8Engine.getSnapshot();
    expect(sb8Final.phase).toBe('victory');
    expect(sb8Final.life).toBeGreaterThan(0);
  });

  it('pushes only enemies strictly inside Croissant S2 attack range tiles', () => {
    const pushRangeStage = createCustomStage({
      initialCost: 60,
      routes: [
        {
          id: 'r-behind',
          label: 'Behind',
          isAirRoute: false,
          waypoints: [
            { x: 0, y: 1 },
            { x: 5, y: 1 },
          ],
        },
        {
          id: 'r-front',
          label: 'Front',
          isAirRoute: false,
          waypoints: [
            { x: 5, y: 1 },
            { x: 0, y: 1 },
          ],
        },
      ],
      spawns: [
        // Delayed spawn from left edge: remains at tile 1 (behind Croissant at (2,1)) when front enemy reaches tile 3
        { id: 's-behind', enemyId: 'enemy-knight', routeId: 'r-behind', startTime: 0.5, count: 1, interval: 1 },
        // Walks from right edge into front attack tile (3,1) unblocked
        { id: 's-front', enemyId: 'enemy-marshmallow-puff', routeId: 'r-front', startTime: 0.05, count: 1, interval: 1 },
      ],
    });

    const engine = new BattleEngine(pushRangeStage, ['op-croissant']);
    const croissant = engine.deployOperator('op-croissant', 2, 1, 'RIGHT')!;
    // Advance until marshmallow puff enters front tile (3, 1) unblocked
    for (let i = 0; i < 60; i++) {
      engine.step(0.05);
      const puff = engine.getSnapshot().enemies.find((e) => e.def.id === 'enemy-marshmallow-puff');
      if (puff && Math.round(puff.x) === 3) break;
    }
    engine.healAndChargeAllOperators();
    engine.consumeEvents();

    const beforeSnap = engine.getSnapshot();
    const behindBefore = beforeSnap.enemies.find((e) => e.def.id === 'enemy-knight')!;
    const frontBefore = beforeSnap.enemies.find((e) => e.def.id === 'enemy-marshmallow-puff')!;
    expect(Math.round(behindBefore.x)).toBeLessThan(2);
    expect(Math.round(frontBefore.x)).toBe(3);

    expect(engine.activateSkill(croissant.instanceId, 1)).toBe(true);
    const dispEvents = engine.consumeEvents().filter((e) => e.type === 'displacement');
    expect(dispEvents.length).toBe(1);
    expect(Math.abs(dispEvents[0].x - frontBefore.x)).toBeLessThan(0.01);

    advanceEngine(engine, 0.25);
    const afterSnap = engine.getSnapshot();
    const behindAfter = afterSnap.enemies.find((e) => e.def.id === 'enemy-knight')!;
    const frontAfter = afterSnap.enemies.find((e) => e.def.id === 'enemy-marshmallow-puff')!;
    // Out-of-range enemy continued walking forward right instead of getting pushed left
    expect(behindAfter.x).toBeGreaterThan(behindBefore.x);
    // In-range enemy in front tile got pushed rightward back toward x=5
    expect(frontAfter.x).toBeGreaterThan(frontBefore.x + 0.35);
  });

  it('spawns visible homing device_attack projectile from captured gramophone before dealing arts damage', () => {
    const gramStage = createCustomStage({
      initialCost: 60,
      tiles: [
        ['wall', 'high', 'high', 'high', 'high', 'wall'],
        ['spawn', 'ground', 'ground', 'ground', 'ground', 'goal'],
        ['wall', 'high', 'high', 'high', 'high', 'wall'],
      ],
      initialDevices: [
        {
          id: 'dev-gram-proj',
          type: 'gramophone',
          name: 'Acoustic Gramophone',
          description: '',
          gridX: 2,
          gridY: 0,
          radius: 3.2,
          power: 450,
        },
      ],
      spawns: [
        { id: 's-target', enemyId: 'enemy-knight', routeId: 'r-main', startTime: 4.15, count: 1, interval: 1 },
      ],
    });

    const engine = new BattleEngine(gramStage, ['op-macaron']);
    // Deploy Macaron adjacent on high ground facing UP so only the gramophone attacks the bottom lane
    expect(engine.deployOperator('op-macaron', 1, 0, 'UP')).not.toBeNull();
    advanceEngine(engine, 4.1);
    expect(engine.getSnapshot().devices[0].owner).toBe('friendly');
    const captureEvents = engine.consumeEvents();
    expect(captureEvents).toContainEqual(expect.objectContaining({ type: 'device_trigger', deviceType: 'gramophone' }));
    expect(captureEvents).not.toContainEqual(expect.objectContaining({ type: 'device_trigger', action: 'fire' }));

    let sawInFlightProjectile = false;
    let enemyHpWhileInFlight = -1;
    let sawProjectileHit = false;

    for (let i = 0; i < 60; i++) {
      engine.step(0.05);
      const snap = engine.getSnapshot();
      const events = engine.consumeEvents();
      const proj = snap.projectiles.find((p) => p.kind === 'device_attack');
      const target = snap.enemies[0];
      if (proj && target && !sawInFlightProjectile) {
        expect(events).toContainEqual(expect.objectContaining({ type: 'device_trigger', action: 'fire', deviceId: proj.sourceInstanceId }));
        sawInFlightProjectile = true;
        enemyHpWhileInFlight = target.hp;
      }
      if (
        events.some(
          (e) => e.type === 'hit' && e.viaProjectile && e.damageType === 'arts' && e.amount > 0,
        )
      ) {
        sawProjectileHit = true;
        break;
      }
    }

    expect(sawInFlightProjectile).toBe(true);
    // Damage does not occur instantaneously on the launch frame while bolt is still traveling
    expect(enemyHpWhileInFlight).toBe(ENEMY_MAP['enemy-knight'].maxHp);
    expect(sawProjectileHit).toBe(true);
    expect(engine.getSnapshot().enemies[0].hp).toBeLessThan(ENEMY_MAP['enemy-knight'].maxHp);
  });

  it('applies challengeRule enemy stat multipliers and role bans inside BattleEngine', () => {
    const challengeStage = createCustomStage({
      initialCost: 60,
      stageKind: 'challenge',
      challengeRule: {
        title: '钢铁突袭',
        description: '敌人血量攻击提升且禁用铁厨。',
        enemyHpMultiplier: 1.5,
        enemyAtkMultiplier: 1.2,
        enemyDefMultiplier: 1.1,
        enemyMoveSpeedMultiplier: 1.25,
        banRoles: ['defender'],
      },
      spawns: [
        { id: 's-1', enemyId: 'enemy-knight', routeId: 'r-main', startTime: 0.1, count: 1, interval: 1 },
      ],
    });

    const engine = new BattleEngine(challengeStage, ['op-pudding', 'op-croissant']);
    expect(engine.canDeployAt('op-pudding', 2, 1)).toBe(false);
    expect(engine.canDeployAt('op-croissant', 2, 1)).toBe(true);

    advanceEngine(engine, 0.25);
    const enemy = engine.getSnapshot().enemies[0];
    expect(enemy).toBeDefined();
    expect(enemy.maxHp).toBe(Math.round(ENEMY_MAP['enemy-knight'].maxHp * 1.5));
    expect(enemy.computedStats.atk.final).toBe(Math.round(ENEMY_MAP['enemy-knight'].atk * 1.2));
  });
});
