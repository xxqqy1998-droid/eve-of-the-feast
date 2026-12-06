import { afterEach, describe, expect, it } from 'vitest';
import { BattleEngine } from '../../core/BattleEngine';
import { isUnitFrozen } from '../../core/CombatMechanics';
import {
  ARCHETYPES,
  areRangeTilesEqual,
  RANGE_CASTER_10,
  RANGE_LORD_E0,
  RANGE_LORD_E1,
  RANGE_MEDIC_AOE_E0,
  RANGE_MEDIC_AOE_E1,
  RANGE_RANGED_3X3,
  RANGE_RANGED_3X4,
  resolveArchetypeRange,
  resolveOperatorRange,
} from '../archetypes';
import { ENEMY_MAP } from '../enemies';
import { OPERATOR_MAP, OPERATORS } from '../operators';
import { buildBattleSquadMember, createDefaultOperatorGrowth } from '../progression';
import type { EnemyDef, StageDef } from '../types';

const TEMP_ENEMY_IDS: string[] = [];

afterEach(() => {
  while (TEMP_ENEMY_IDS.length > 0) {
    const id = TEMP_ENEMY_IDS.pop()!;
    delete ENEMY_MAP[id];
  }
});

function registerDummyEnemy(overrides: Partial<EnemyDef> = {}): EnemyDef {
  const enemy: EnemyDef = {
    id: 'enemy-test-mint-frost',
    name: '耐冻靶人',
    description: '用于验证薄荷·圣代寒冷累积与冻结的测试敌人。',
    isFlying: false,
    maxHp: 50000,
    atk: 0,
    def: 0,
    res: 0,
    moveSpeed: 0.3,
    attackInterval: 5,
    attackRange: 0,
    damageType: 'physical',
    canAttackHighGround: false,
    lifePointCost: 1,
    weight: 1,
    visual: {
      primaryColor: '#CBD5E1',
      secondaryColor: '#64748B',
      outlineColor: '#1E293B',
      cheekColor: '#F1F5F9',
      motif: 'can_biscuit',
    },
    ...overrides,
  };
  ENEMY_MAP[enemy.id] = enemy;
  TEMP_ENEMY_IDS.push(enemy.id);
  return enemy;
}

function makeTestStage(enemyId: string): StageDef {
  return {
    id: 'stage-test-mint-frost',
    code: 'TEST-FROST',
    name: '寒冷测试场',
    subtitle: 'test',
    description: 'test',
    chapter: 1,
    stageKind: 'main',
    recommendedLevel: 'Lv.1',
    firstClearRewards: { tokens: 0 },
    repeatRewards: { tokens: 0, drops: [] },
    cols: 6,
    rows: 3,
    initialCost: 99,
    maxCost: 99,
    initialLife: 5,
    deploymentLimit: 4,
    tiles: [
      ['wall', 'wall', 'wall', 'wall', 'wall', 'wall'],
      ['high', 'spawn', 'ground', 'ground', 'ground', 'goal'],
      ['wall', 'wall', 'wall', 'wall', 'wall', 'wall'],
    ],
    routes: [
      {
        id: 'route-main',
        label: '主路',
        isAirRoute: false,
        waypoints: [{ x: 1, y: 1 }, { x: 5, y: 1 }],
      },
    ],
    spawns: [
      { id: 'w1', enemyId, routeId: 'route-main', startTime: 0.05, count: 1, interval: 1 },
    ],
  };
}

function stepEngine(engine: BattleEngine, seconds: number): void {
  const dt = 0.05;
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i += 1) {
    engine.step(dt);
  }
}

describe('V0.9 M1 — 全职业分支与 22 名干员精英化射程校验', () => {
  it('全部 14 个子职业分支均定义 defaultRangeByElite，且成长分支在精 1 扩张射程', () => {
    expect(ARCHETYPES).toHaveLength(14);
    for (const arch of ARCHETYPES) {
      expect(arch.defaultRangeByElite).toBeDefined();
      const r0 = resolveArchetypeRange(arch, 0);
      const r1 = resolveArchetypeRange(arch, 1);
      const r2 = resolveArchetypeRange(arch, 2);
      expect(r0.length).toBeGreaterThan(0);
      expect(r1.length).toBeGreaterThanOrEqual(r0.length);
      expect(r2.length).toBeGreaterThanOrEqual(r1.length);
    }

    expect(areRangeTilesEqual(resolveArchetypeRange(ARCHETYPES.find((a) => a.id === 'medic-single')!, 0), RANGE_RANGED_3X3)).toBe(true);
    expect(areRangeTilesEqual(resolveArchetypeRange(ARCHETYPES.find((a) => a.id === 'medic-single')!, 1), RANGE_RANGED_3X4)).toBe(true);
    expect(areRangeTilesEqual(resolveArchetypeRange(ARCHETYPES.find((a) => a.id === 'caster-splash')!, 1), RANGE_CASTER_10)).toBe(true);
    expect(areRangeTilesEqual(resolveArchetypeRange(ARCHETYPES.find((a) => a.id === 'medic-aoe')!, 0), RANGE_MEDIC_AOE_E0)).toBe(true);
    expect(areRangeTilesEqual(resolveArchetypeRange(ARCHETYPES.find((a) => a.id === 'medic-aoe')!, 1), RANGE_MEDIC_AOE_E1)).toBe(true);
  });

  it('全部 22 名内置干员均配置有效 rangeByElite 且不传 elite 时保持 op.range 兼容', () => {
    expect(OPERATORS).toHaveLength(22);
    for (const op of OPERATORS) {
      expect(resolveOperatorRange(op)).toBe(op.range);
      expect(op.rangeByElite).toBeDefined();
      const r0 = resolveOperatorRange(op, 0);
      const r1 = resolveOperatorRange(op, 1);
      expect(r0.length).toBeGreaterThan(0);
      expect(r1.length).toBeGreaterThanOrEqual(r0.length);
      if ((op.eliteMax ?? 2) >= 2) {
        const r2 = resolveOperatorRange(op, 2);
        expect(r2.length).toBeGreaterThanOrEqual(r1.length);
      }
    }

    for (const id of ['op-strawberry', 'op-macaron', 'op-mint', 'op-basic-sniper', 'op-basic-medic', 'op-basic-supporter']) {
      const op = OPERATOR_MAP[id];
      expect(areRangeTilesEqual(resolveOperatorRange(op, 0), RANGE_RANGED_3X3)).toBe(true);
      expect(areRangeTilesEqual(resolveOperatorRange(op, 1), RANGE_RANGED_3X4)).toBe(true);
    }
    for (const id of ['op-blueberry', 'op-merlot', 'op-basic-caster']) {
      const op = OPERATOR_MAP[id];
      expect(areRangeTilesEqual(resolveOperatorRange(op, 0), RANGE_RANGED_3X3)).toBe(true);
      expect(areRangeTilesEqual(resolveOperatorRange(op, 1), RANGE_CASTER_10)).toBe(true);
    }
    const cayenne = OPERATOR_MAP['op-cayenne'];
    expect(areRangeTilesEqual(resolveOperatorRange(cayenne, 0), RANGE_LORD_E0)).toBe(true);
    expect(areRangeTilesEqual(resolveOperatorRange(cayenne, 1), RANGE_LORD_E1)).toBe(true);
    expect(areRangeTilesEqual(resolveOperatorRange(cayenne, 2), RANGE_LORD_E1)).toBe(true);
    const ginger = OPERATOR_MAP['op-ginger'];
    expect(areRangeTilesEqual(resolveOperatorRange(ginger, 0), RANGE_MEDIC_AOE_E0)).toBe(true);
    expect(areRangeTilesEqual(resolveOperatorRange(ginger, 1), RANGE_MEDIC_AOE_E1)).toBe(true);
  });
});

describe('V0.9 M2 — op-mint 薄荷·圣代寒冷累积与冻结实局验证', () => {
  it('薄荷移除反隐并将普攻寒冷归入精一解锁天赋（150），S1/S2 与模组可强化寒冷累积', () => {
    const mint = OPERATOR_MAP['op-mint'];
    expect(mint.revealsStealth).toBeUndefined();
    expect(mint.onHitElemental).toBeUndefined();
    const frostTalent = mint.talents?.find((talent) => talent.id === 'tal-mint-frost-domain');
    expect(frostTalent?.unlockElite).toBe(1);
    expect(frostTalent?.mechanic?.onHitElemental).toEqual({ type: 'frost', amount: 150 });

    const e0Member = buildBattleSquadMember(mint, { ...createDefaultOperatorGrowth(mint), elite: 0, level: 1 });
    const e0Enemy = registerDummyEnemy({ id: 'enemy-test-mint-frost-e0' });
    const e0Engine = new BattleEngine(makeTestStage(e0Enemy.id), [e0Member], { rng: () => 0.5 });
    e0Engine.deployOperator(mint.id, 0, 1, 'RIGHT');
    stepEngine(e0Engine, 2.5);
    expect(e0Engine.getSnapshot().enemies[0].elementalGauges?.frost?.buildup ?? 0).toBe(0);

    const growth = {
      ...createDefaultOperatorGrowth(mint),
      elite: 2 as const,
      level: 70,
      skillLevels: [7, 7],
      equippedSkillIndices: [0, 1],
      moduleId: 'mod-mint-frost-pump',
      moduleLevel: 3,
    };
    const member = buildBattleSquadMember(mint, growth);
    expect(member.equippedSkills?.[0].effects.onHitElemental?.amount).toBe(338);
    expect(member.equippedSkills?.[1].effects.onHitElemental?.amount).toBe(560);
    expect(member.equippedSkills?.[1].effects.bonusVsElemental).toEqual({
      element: 'frost',
      atkMultiplierBonus: 0.6,
      extraElementalAmount: 200,
    });

    const enemy = registerDummyEnemy();
    const engine = new BattleEngine(
      makeTestStage(enemy.id),
      [member],
      { rng: () => 0.5 },
    );
    const deployed = engine.deployOperator(mint.id, 0, 1, 'RIGHT');
    expect(deployed).not.toBeNull();

    // 推进至第一次普攻命中（约 2s 内）-> 挂上 150 寒冷中间态
    stepEngine(engine, 2.2);
    let snap = engine.getSnapshot();
    const target = snap.enemies[0];
    expect(target).toBeDefined();
    expect(target.elementalGauges?.frost?.buildup).toBeGreaterThanOrEqual(150);
    expect(isUnitFrozen(target.buffs)).toBe(false);

    // 2 次普攻（300）后开启 S2「薄荷飓风牵引」（500 + 已寒冷追加 200 = 700），合计 1000 直接爆条冻结
    stepEngine(engine, 2.5);
    snap = engine.getSnapshot();
    expect(snap.enemies[0].elementalGauges?.frost?.buildup).toBeGreaterThanOrEqual(300);
    expect(isUnitFrozen(snap.enemies[0].buffs)).toBe(false);

    engine.healAndChargeAllOperators();
    expect(engine.activateSkill(deployed!.instanceId, 1)).toBe(true);
    snap = engine.getSnapshot();
    expect(isUnitFrozen(snap.enemies[0].buffs)).toBe(true);
  });

  it('薄荷先普攻铺垫后释放 S2「薄荷飓风牵引」借助对寒增伤与追加累积直接引爆冻结', () => {
    const mint = OPERATOR_MAP['op-mint'];
    const growth = {
      ...createDefaultOperatorGrowth(mint),
      elite: 2 as const,
      level: 70,
      skillLevels: [7, 7],
      equippedSkillIndices: [0, 1],
      moduleId: 'mod-mint-frost-pump',
      moduleLevel: 3,
    };
    const member = buildBattleSquadMember(mint, growth);

    const enemy = registerDummyEnemy({ moveSpeed: 0.3 });
    const engine = new BattleEngine(
      makeTestStage(enemy.id),
      [member],
      { rng: () => 0.5 },
    );
    const deployed = engine.deployOperator(mint.id, 0, 1, 'RIGHT')!;
    // 推进 4.5 秒，完成 2 次普攻（150×2 = 300 寒冷）
    stepEngine(engine, 4.5);
    let snap = engine.getSnapshot();
    expect(snap.enemies[0].elementalGauges?.frost?.buildup).toBeGreaterThanOrEqual(300);
    expect(isUnitFrozen(snap.enemies[0].buffs)).toBe(false);

    // 充能并开启 S2（slot 1，模组 3 阶 500 + 对寒冷目标额外 200 = 700），跨越 1000 阈值触发冻结
    engine.healAndChargeAllOperators();
    expect(engine.activateSkill(deployed.instanceId, 1)).toBe(true);
    snap = engine.getSnapshot();
    expect(isUnitFrozen(snap.enemies[0].buffs)).toBe(true);
  });
});
