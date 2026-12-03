import { afterEach, describe, expect, it } from 'vitest';
import {
  ARCHETYPE_MAP,
  ARCHETYPES,
  areRangeTilesEqual,
  pickEliteRange,
  resolveArchetypeRange,
  resolveOperatorRange,
} from '../../data/archetypes';
import { ENEMY_MAP } from '../../data/enemies';
import { OPERATOR_MAP } from '../../data/operators';
import { buildBattleSquadMember, createDefaultOperatorGrowth } from '../../data/progression';
import type { ArchetypeDef, EnemyDef, OffsetPos, OperatorDef, StageDef } from '../../data/types';
import { BattleEngine } from '../BattleEngine';

const RESTORE_OPS = new Set<string>();
const RESTORE_ENEMIES = new Set<string>();
const ADDED_ARCHETYPES: string[] = [];

afterEach(() => {
  for (const id of RESTORE_OPS) delete OPERATOR_MAP[id];
  for (const id of RESTORE_ENEMIES) delete ENEMY_MAP[id];
  RESTORE_OPS.clear();
  RESTORE_ENEMIES.clear();
  while (ADDED_ARCHETYPES.length > 0) {
    const id = ADDED_ARCHETYPES.pop()!;
    ARCHETYPE_MAP.delete(id);
    const idx = ARCHETYPES.findIndex((entry) => entry.id === id);
    if (idx >= 0) ARCHETYPES.splice(idx, 1);
  }
});

const RANGE_E0: OffsetPos[] = [{ dx: 0, dy: 0 }, { dx: 1, dy: 0 }];
const RANGE_E1: OffsetPos[] = [{ dx: 0, dy: 0 }, { dx: 1, dy: 0 }, { dx: 2, dy: 0 }];
const RANGE_E2: OffsetPos[] = [{ dx: 0, dy: 0 }, { dx: 1, dy: 0 }, { dx: 2, dy: 0 }, { dx: 2, dy: -1 }];

function registerTempArchetype(def: ArchetypeDef): void {
  ARCHETYPES.push(def);
  ARCHETYPE_MAP.set(def.id, def);
  ADDED_ARCHETYPES.push(def.id);
}

function makeTestOperator(overrides: Partial<OperatorDef> = {}): OperatorDef {
  return {
    id: 'op-test-elite-range',
    name: '测试射程干员',
    codename: 'RANGE_TEST',
    title: '射程测试员',
    role: 'sniper',
    archetypeId: 'sniper-marksman',
    rarity: 3,
    eliteMax: 2,
    deployType: 'high',
    cost: 10,
    redeployTime: 35,
    blockCount: 0,
    maxHp: 1200,
    atk: 450,
    def: 100,
    res: 0,
    attackInterval: 0.6,
    attackWindup: 0.1,
    projectileSpeed: 20,
    damageType: 'physical',
    canTargetAir: true,
    range: RANGE_E0,
    skills: [],
    visual: {
      primaryColor: '#FDE047',
      secondaryColor: '#F59E0B',
      outlineColor: '#78350F',
      cheekColor: '#FCA5A5',
      motif: 'custom',
    },
    ...overrides,
  };
}

function makeTestEnemy(): EnemyDef {
  return {
    id: 'enemy-test-range-dummy',
    name: '站桩木偶',
    description: '射程测试用敌人',
    isFlying: false,
    maxHp: 50000,
    atk: 0,
    def: 0,
    res: 0,
    moveSpeed: 0,
    attackInterval: 5,
    attackRange: 0,
    damageType: 'physical',
    canAttackHighGround: false,
    lifePointCost: 1,
    weight: 4,
    visual: {
      primaryColor: '#CBD5E1',
      secondaryColor: '#64748B',
      outlineColor: '#1E293B',
      cheekColor: '#F1F5F9',
      motif: 'can_biscuit',
    },
  };
}

function makeStage(enemyId: string): StageDef {
  return {
    id: 'stage-test-elite-range',
    code: 'T-RNG',
    name: '射程测试走廊',
    subtitle: 'Elite range test',
    description: '验证精英化后攻击范围实际生效。',
    cols: 6,
    rows: 3,
    initialCost: 40,
    maxCost: 99,
    initialLife: 5,
    tiles: [
      ['wall', 'wall', 'wall', 'wall', 'wall', 'wall'],
      ['high', 'ground', 'ground', 'spawn', 'ground', 'goal'],
      ['wall', 'wall', 'wall', 'wall', 'wall', 'wall'],
    ],
    routes: [{
      id: 'r-main',
      label: '主线',
      isAirRoute: false,
      waypoints: [{ x: 3, y: 1 }, { x: 5, y: 1 }],
    }],
    spawns: [{ id: 'w1', enemyId, routeId: 'r-main', startTime: 0.1, count: 1, interval: 1 }],
  };
}

describe('Elite range foundation (M1)', () => {
  it('compares tile sets order-independently and falls back cleanly across elite tiers', () => {
    expect(areRangeTilesEqual(
      [{ dx: 1, dy: 0 }, { dx: 0, dy: 0 }],
      [{ dx: 0, dy: 0 }, { dx: 1, dy: 0 }, { dx: 1, dy: 0 }],
    )).toBe(true);
    expect(areRangeTilesEqual(RANGE_E0, RANGE_E1)).toBe(false);

    const partialMap = { 0: RANGE_E0, 1: RANGE_E1 };
    expect(pickEliteRange(partialMap, 0)).toEqual(RANGE_E0);
    expect(pickEliteRange(partialMap, 1)).toEqual(RANGE_E1);
    expect(pickEliteRange(partialMap, 2)).toEqual(RANGE_E1);

    const customArch: ArchetypeDef = {
      id: 'test-arch-range',
      baseClassId: 'sniper',
      name: '测试射程分支',
      description: 'desc',
      traitDescription: 'trait',
      deployType: 'high',
      defaultBlockCount: 0,
      defaultRange: RANGE_E0,
      defaultRangeByElite: { 0: RANGE_E0, 1: RANGE_E1, 2: RANGE_E2 },
      defaultDamageType: 'physical',
      defaultCanTargetAir: true,
      defaultAttackInterval: 1,
    };
    expect(resolveArchetypeRange(customArch)).toEqual(RANGE_E0);
    expect(resolveArchetypeRange(customArch, 1)).toEqual(RANGE_E1);
    expect(resolveArchetypeRange(customArch, 2)).toEqual(RANGE_E2);
  });

  it('prioritizes operator.rangeByElite, inherits matching archetype tiers, and preserves custom operator ranges', () => {
    registerTempArchetype({
      id: 'test-arch-inherit',
      baseClassId: 'sniper',
      name: '测试继承分支',
      description: 'desc',
      traitDescription: 'trait',
      deployType: 'high',
      defaultBlockCount: 0,
      defaultRange: RANGE_E0,
      defaultRangeByElite: { 0: RANGE_E0, 1: RANGE_E1, 2: RANGE_E2 },
      defaultDamageType: 'physical',
      defaultCanTargetAir: true,
      defaultAttackInterval: 1,
    });

    const inheritedOp = makeTestOperator({ archetypeId: 'test-arch-inherit', range: RANGE_E0 });
    expect(resolveOperatorRange(inheritedOp)).toEqual(RANGE_E0);
    expect(resolveOperatorRange(inheritedOp, 0)).toEqual(RANGE_E0);
    expect(resolveOperatorRange(inheritedOp, 1)).toEqual(RANGE_E1);
    expect(resolveOperatorRange(inheritedOp, 2)).toEqual(RANGE_E2);

    const customFlatRange: OffsetPos[] = [{ dx: 0, dy: 0 }, { dx: 0, dy: 1 }];
    const customOp = makeTestOperator({ archetypeId: 'test-arch-inherit', range: customFlatRange });
    expect(resolveOperatorRange(customOp, 2)).toEqual(customFlatRange);

    const overrideOp = makeTestOperator({
      archetypeId: 'test-arch-inherit',
      range: customFlatRange,
      rangeByElite: { 0: customFlatRange, 2: RANGE_E2 },
    });
    expect(resolveOperatorRange(overrideOp, 0)).toEqual(customFlatRange);
    expect(resolveOperatorRange(overrideOp, 1)).toEqual(customFlatRange);
    expect(resolveOperatorRange(overrideOp, 2)).toEqual(RANGE_E2);
  });

  it('applies resolved elite range through buildBattleSquadMember and BattleEngine combat targeting', () => {
    const op = makeTestOperator({
      id: 'op-test-elite-combat',
      range: RANGE_E0,
      rangeByElite: { 0: RANGE_E0, 1: [{ dx: 0, dy: 0 }, { dx: 1, dy: 0 }, { dx: 2, dy: 0 }, { dx: 3, dy: 0 }] },
    });
    OPERATOR_MAP[op.id] = op;
    RESTORE_OPS.add(op.id);

    const enemy = makeTestEnemy();
    ENEMY_MAP[enemy.id] = enemy;
    RESTORE_ENEMIES.add(enemy.id);

    const stage = makeStage(enemy.id);

    // E0 cannot reach tile (3, 1) from (0, 1) because max dx is 1
    const e0Growth = createDefaultOperatorGrowth(op);
    const e0Member = buildBattleSquadMember(op, e0Growth);
    expect(e0Member.range).toEqual(RANGE_E0);
    const engineE0 = new BattleEngine(stage, [e0Member]);
    engineE0.deployOperator(op.id, 0, 1, 'RIGHT');
    for (let i = 0; i < 40; i += 1) engineE0.step(0.05);
    const enemyAtE0 = engineE0.getSnapshot().enemies[0];
    expect(enemyAtE0.hp).toBe(enemy.maxHp);

    // E1 expands max dx to 3 and hits the enemy standing at (3, 1)
    const e1Growth = { ...createDefaultOperatorGrowth(op), elite: 1 as const };
    const e1Member = buildBattleSquadMember(op, e1Growth);
    const engineE1 = new BattleEngine(stage, [e1Member]);
    expect(engineE1.getSnapshot().cards[0].def.range).toEqual(e1Member.range);
    engineE1.deployOperator(op.id, 0, 1, 'RIGHT');
    for (let i = 0; i < 40; i += 1) engineE1.step(0.05);
    const enemyAtE1 = engineE1.getSnapshot().enemies[0];
    expect(enemyAtE1.hp).toBeLessThan(enemy.maxHp);

    // Passing bare operator ID string still defaults cleanly to operator.range (backward compatible)
    const legacyEngine = new BattleEngine(stage, [op.id]);
    expect(legacyEngine.getSnapshot().cards[0].def.range).toEqual(RANGE_E0);
  });
});
