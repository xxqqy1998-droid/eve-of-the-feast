import { describe, expect, it } from 'vitest';
import type { BuffEffect, StageDef } from '../../data/types';
import { BattleEngine } from '../BattleEngine';
import type { BuffInstance, EnemyInstance } from '../types';

function createWaitStage(isAirRoute = false, enemyId = 'enemy-gingerbread'): StageDef {
  return {
    id: 'wait-test',
    code: 'WAIT-01',
    name: 'Waypoint wait test',
    subtitle: '',
    description: '',
    cols: 6,
    rows: 3,
    initialCost: 30,
    maxCost: 99,
    initialLife: 5,
    useDynamicPathfinding: true,
    tiles: [
      ['wall', 'ground', 'ground', 'ground', 'ground', 'wall'],
      ['spawn', 'ground', 'ground', 'ground', 'ground', 'goal'],
      ['wall', 'ground', 'ground', 'ground', 'ground', 'wall'],
    ],
    routes: [{
      id: 'main',
      label: 'Main',
      isAirRoute,
      waypoints: [{ x: 0, y: 1 }, { x: 2, y: 1 }, { x: 4, y: 1 }, { x: 5, y: 1 }],
    }],
    spawns: [{
      id: 'wait-wave',
      enemyId,
      routeId: 'main',
      startTime: 0,
      count: 1,
      interval: 1,
      waypointWaitSec: { 1: 0.5, 2: 0.75 },
    }],
  };
}

function enemiesOf(engine: BattleEngine): EnemyInstance[] {
  return (engine as unknown as { enemies: EnemyInstance[] }).enemies;
}

function controlBuff(effects: BuffEffect): BuffInstance {
  return {
    id: 'test-control',
    label: 'Test control',
    duration: 10,
    color: '#fff',
    effects,
    remaining: 10,
    tickTimer: 0,
  };
}

function advance(engine: BattleEngine, seconds: number): void {
  for (let elapsed = 0; elapsed < seconds; elapsed += 0.05) engine.step(0.05);
}

function spawnWithSpeed(engine: BattleEngine, speed = 2): EnemyInstance {
  engine.step(0.05);
  const enemy = enemiesOf(engine)[0];
  enemy.def = { ...enemy.def, moveSpeed: speed };
  return enemy;
}

function advanceToWait(engine: BattleEngine, enemy: EnemyInstance): void {
  for (let step = 0; step < 60 && enemy.waypointWaitRemaining <= 0; step += 1) engine.step(0.05);
  expect(enemy.waypointWaitRemaining).toBeGreaterThan(0);
}

describe('BattleEngine waypoint dwell time', () => {
  it.each([false, true])('dwells at every interior waypoint and resumes (air=%s)', (isAirRoute) => {
    const engine = new BattleEngine(createWaitStage(isAirRoute), []);
    const enemy = spawnWithSpeed(engine);
    advanceToWait(engine, enemy);
    expect(enemy.x).toBe(2);
    expect(enemy.waypointWaitRemaining).toBeCloseTo(0.5, 5);
    expect(enemy.remainingCheckpointWaits[0]).toBe(0.75);
    for (let step = 0; step < 8; step += 1) engine.step(0.05);
    expect(enemy.x).toBe(2);
    expect(enemy.waypointWaitRemaining).toBeCloseTo(0.1, 5);
    advance(engine, 0.2);
    expect(enemy.x).toBeGreaterThan(2);
    advanceToWait(engine, enemy);
    expect(enemy.x).toBe(4);
    expect(enemy.waypointWaitRemaining).toBeCloseTo(0.75, 5);
    advance(engine, 0.8);
    expect(enemy.x).toBeGreaterThan(4);
    expect(enemy.remainingCheckpointWaits).toEqual([0]);
  });

  it('does not skip collinear checkpoints at high speed', () => {
    const engine = new BattleEngine(createWaitStage(), []);
    const enemy = spawnWithSpeed(engine, 30);
    advance(engine, 0.1);
    expect(enemy.x).toBe(2);
    expect(enemy.waypointWaitRemaining).toBeGreaterThan(0);
    expect(enemy.remainingCheckpoints[0]).toEqual({ x: 4, y: 1 });
    advance(engine, 0.55);
    expect(enemy.x).toBe(4);
    expect(enemy.remainingCheckpoints[0]).toEqual({ x: 5, y: 1 });
  });

  it.each<BuffEffect>([
    { stun: true },
    { freeze: { physicalFragile: 0.2 } },
    { bind: true },
    { sleep: true },
    { levitate: true },
  ])('pauses dwell while movement is disabled: %j', (effects) => {
    const engine = new BattleEngine(createWaitStage(), []);
    const enemy = spawnWithSpeed(engine);
    advanceToWait(engine, enemy);
    const before = enemy.waypointWaitRemaining;
    enemy.buffs.push(controlBuff(effects));
    advance(engine, 0.4);
    expect(enemy.waypointWaitRemaining).toBeCloseTo(before, 5);
    enemy.buffs = [];
    advance(engine, 0.2);
    expect(enemy.waypointWaitRemaining).toBeCloseTo(before - 0.2, 5);
  });

  it('keeps dwell ticking during blocked combat', () => {
    const stage = createWaitStage();
    stage.spawns[0].waypointWaitSec = { 1: 1 };
    const engine = new BattleEngine(stage, ['op-croissant'], {
      externalHooks: [{ id: 'no-damage', onBeforeAttack: (event) => { event.cancel = true; } }],
    });
    const blocker = engine.deployOperator('op-croissant', 2, 1, 'LEFT')!;
    const enemy = spawnWithSpeed(engine);
    enemy.x = 2;
    enemy.y = 1;
    enemy.waypointWaitRemaining = 1;
    engine.step(0.05);
    expect(enemy.blockedByOperatorId).toBe(blocker.instanceId);
    const before = enemy.waypointWaitRemaining;
    advance(engine, 0.3);
    expect(enemy.waypointWaitRemaining).toBeCloseTo(before - 0.3, 5);
  });

  it('keeps dwell ticking during ranged attacks', () => {
    const stage = createWaitStage(false, 'enemy-caster');
    stage.spawns[0].waypointWaitSec = { 1: 2 };
    const engine = new BattleEngine(stage, ['op-croissant'], {
      externalHooks: [{ id: 'no-damage', onBeforeAttack: (event) => { event.cancel = true; } }],
    });
    engine.deployOperator('op-croissant', 4, 1, 'LEFT');
    const enemy = spawnWithSpeed(engine);
    enemy.x = 2;
    enemy.y = 1;
    enemy.waypointWaitRemaining = 2;
    engine.step(0.05);
    const before = enemy.waypointWaitRemaining;
    advance(engine, 0.5);
    expect(enemy.waypointWaitRemaining).toBeLessThan(before - 0.4);
    expect(enemy.waypointWaitRemaining).toBeGreaterThan(before - 0.6);
    expect(enemy.attackState === 'windup' || enemy.attackPauseTimer > 0 || enemy.attackCooldown > 0).toBe(true);
  });

  it('keeps remaining waits aligned after a crate dynamically reroutes the path', () => {
    const stage = createWaitStage();
    stage.initialCrateStock = 3;
    stage.spawns[0].waypointWaitSec = { 1: 0.5, 2: 0.75 };
    const engine = new BattleEngine(stage, []);
    const enemy = spawnWithSpeed(engine);
    expect(enemy.remainingCheckpointWaits).toEqual([0.5, 0.75, 0]);
    expect(engine.placeCrate(3, 1)).not.toBeNull();
    expect(enemy.remainingCheckpointWaits).toEqual([0.5, 0.75, 0]);
    expect(enemy.waypoints.some((point) => point.y === 0 || point.y === 2)).toBe(true);
    for (let step = 0; step < 60 && enemy.waypointWaitRemaining <= 0; step += 1) engine.step(0.05);
    expect(enemy.x).toBe(2);
    expect(enemy.y).toBe(1);
    expect(enemy.waypointWaitRemaining).toBeGreaterThan(0);
    expect(enemy.remainingCheckpointWaits).toEqual([0.75, 0]);
  });
});
