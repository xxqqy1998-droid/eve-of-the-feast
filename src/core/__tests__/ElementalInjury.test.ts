import { afterEach, describe, expect, it } from 'vitest';
import { ENEMY_MAP } from '../../data/enemies';
import { OPERATOR_MAP } from '../../data/operators';
import { applyModuleToSkill, type OperatorModuleDef } from '../../data/operatorModules';
import { buildBattleSquadMember, createDefaultOperatorGrowth } from '../../data/progression';
import type { EnemyDef, OperatorDef, SkillDef, StageDef } from '../../data/types';
import { collectBattleStatuses } from '../../render/battleStatuses';
import { BattleEngine } from '../BattleEngine';
import { canUnitAttack, canUnitBlock, canUnitCastSkill } from '../CombatMechanics';
import {
  ELEMENTAL_INJURY_DEFS,
  getPrimaryElementalGauge,
  isElementallyImmune,
  resolveElementalResistance,
  resolveElementalThreshold,
} from '../ElementalInjury';
import type { BattleEvent } from '../types';

const RESTORE_OPS = new Set<string>();
const RESTORE_ENEMIES = new Set<string>();

afterEach(() => {
  for (const id of RESTORE_OPS) delete OPERATOR_MAP[id];
  for (const id of RESTORE_ENEMIES) delete ENEMY_MAP[id];
  RESTORE_OPS.clear();
  RESTORE_ENEMIES.clear();
});

function registerOp(op: OperatorDef): OperatorDef {
  OPERATOR_MAP[op.id] = op;
  RESTORE_OPS.add(op.id);
  return op;
}

function registerEnemy(enemy: EnemyDef): EnemyDef {
  ENEMY_MAP[enemy.id] = enemy;
  RESTORE_ENEMIES.add(enemy.id);
  return enemy;
}

function makeOperator(overrides: Partial<OperatorDef> = {}): OperatorDef {
  return {
    id: 'op-test-elem',
    name: '元素测试干员',
    codename: 'ELEM_OP',
    title: '元素测试',
    role: 'caster',
    rarity: 3,
    eliteMax: 2,
    deployType: 'high',
    cost: 10,
    redeployTime: 35,
    blockCount: 0,
    maxHp: 5000,
    atk: 100,
    def: 100,
    res: 0,
    attackInterval: 1.0,
    attackWindup: 0.1,
    projectileSpeed: 25,
    damageType: 'arts',
    canTargetAir: true,
    range: [{ dx: 0, dy: 0 }, { dx: 1, dy: 0 }, { dx: 2, dy: 0 }],
    skills: [],
    visual: {
      primaryColor: '#38BDF8',
      secondaryColor: '#0284C7',
      outlineColor: '#0C4A6E',
      cheekColor: '#BAE6FD',
      motif: 'mint',
    },
    ...overrides,
  };
}

function makeEnemy(overrides: Partial<EnemyDef> = {}): EnemyDef {
  return {
    id: 'enemy-test-elem',
    name: '元素测试木偶',
    description: '测试用敌人',
    isFlying: false,
    maxHp: 20000,
    atk: 100,
    def: 0,
    res: 0,
    moveSpeed: 0.4,
    attackInterval: 1.0,
    attackWindup: 0.1,
    attackRange: 0,
    damageType: 'physical',
    canAttackHighGround: false,
    lifePointCost: 1,
    weight: 4,
    visual: {
      primaryColor: '#E2E8F0',
      secondaryColor: '#64748B',
      outlineColor: '#0F172A',
      cheekColor: '#CBD5E1',
      motif: 'can_biscuit',
    },
    ...overrides,
  };
}

function makeStage(enemyId: string, spawnTime = 0.05): StageDef {
  return {
    id: 'stage-test-elem',
    code: 'T-ELM',
    name: '元素测试走廊',
    subtitle: 'Elemental injury test',
    description: '元素损伤测试关。',
    cols: 6,
    rows: 3,
    initialCost: 50,
    maxCost: 99,
    initialLife: 10,
    tiles: [
      ['wall', 'high', 'high', 'wall', 'wall', 'wall'],
      ['high', 'ground', 'spawn', 'ground', 'ground', 'goal'],
      ['wall', 'wall', 'wall', 'wall', 'wall', 'wall'],
    ],
    routes: [{
      id: 'r-main',
      label: '主路',
      isAirRoute: false,
      waypoints: [{ x: 2, y: 1 }, { x: 4, y: 1 }],
    }],
    spawns: [{ id: 'w1', enemyId, routeId: 'r-main', startTime: spawnTime, count: 1, interval: 1 }],
  };
}

describe('Elemental injury & frost-to-freeze foundation (M2)', () => {
  it('resolves elemental rules, thresholds, resistances, and immunities cleanly', () => {
    expect(ELEMENTAL_INJURY_DEFS.frost.label).toBe('寒冷');
    expect(resolveElementalThreshold({}, 'frost', false)).toBe(1000);
    expect(resolveElementalThreshold({}, 'frost', true)).toBe(2000);
    expect(resolveElementalThreshold({ elementalTolerance: { threshold: 1500, thresholdByType: { frost: 1200 } } }, 'frost', true)).toBe(1200);
    expect(resolveElementalResistance({ elementalTolerance: { resistance: 0.25, resistanceByType: { frost: 0.5 } } }, 'frost')).toBe(0.5);
    expect(isElementallyImmune({ elementalTolerance: { immuneTypes: ['frost'] } }, 'frost')).toBe(true);
  });

  it('builds up frost on an enemy, applies chill ASPD/move penalties, bursts into freeze with physicalFragile, and enforces burst cooldown', () => {
    const frostCaster = registerOp(makeOperator({
      id: 'op-test-frost-caster',
      onHitElemental: { type: 'frost', amount: 400, burstDuration: 1.5, burstPhysicalFragile: 0.3 },
      range: [{ dx: 0, dy: 0 }, { dx: 1, dy: 0 }, { dx: 2, dy: 0 }, { dx: 3, dy: 0 }, { dx: 4, dy: 0 }],
    }));
    const physHitman = registerOp(makeOperator({
      id: 'op-test-phys-hitman',
      role: 'guard',
      deployType: 'ground',
      blockCount: 3,
      atk: 200,
      damageType: 'physical',
      attackInterval: 1.0,
      projectileSpeed: undefined,
      range: [{ dx: 0, dy: 0 }, { dx: 1, dy: 0 }],
    }));
    const dummy = registerEnemy(makeEnemy({ id: 'enemy-test-frost-target', atk: 100 }));
    const stage = makeStage(dummy.id);
    const engine = new BattleEngine(stage, [frostCaster.id]);

    engine.deployOperator(frostCaster.id, 0, 1, 'RIGHT');
    for (let i = 0; i < 4; i += 1) engine.step(0.05); // spawn at 0.05, first hit shortly after

    // Run until 1 hit lands (400 < 1000 -> chilled)
    for (let i = 0; i < 15; i += 1) engine.step(0.05);
    let enemy = engine.getSnapshot().enemies[0];
    expect(enemy.elementalGauges.frost?.buildup).toBe(400);
    expect(enemy.isFrozen).toBe(false);
    expect(enemy.computedStats.aspd.final).toBe(70); // 100 - 30 chill penalty
    expect(enemy.computedStats.moveSpeed.final).toBeCloseTo(0.4 * 0.75, 4);
    expect(getPrimaryElementalGauge(enemy.elementalGauges)?.type).toBe('frost');

    // Chill maps to a single 'chill' status badge rather than stacking chill + slow + down
    const statuses = collectBattleStatuses(enemy);
    expect(statuses.map((s) => s.kind)).toEqual(['chill']);

    // Run through 2nd and 3rd hits (800 -> 1200 >= 1000 -> bursts into freeze!)
    let burstEvents: Extract<BattleEvent, { type: 'elemental_burst' }>[] = [];
    for (let i = 0; i < 55; i += 1) {
      engine.step(0.05);
      burstEvents.push(
        ...engine.consumeEvents().filter((ev): ev is Extract<BattleEvent, { type: 'elemental_burst' }> => ev.type === 'elemental_burst'),
      );
      if (burstEvents.length > 0) break;
    }
    expect(burstEvents).toHaveLength(1);
    expect(burstEvents[0]).toMatchObject({ element: 'frost', label: '冻结', duration: 1.5 });

    enemy = engine.getSnapshot().enemies[0];
    expect(enemy.isFrozen).toBe(true);
    expect(enemy.elementalGauges.frost?.buildup).toBe(0);
    expect(enemy.elementalGauges.frost?.burstRemaining).toBeGreaterThan(0);
    expect(enemy.buffs.some((b) => b.id === 'buff-elemental-frost-chill')).toBe(false);
    expect(canUnitAttack(enemy.buffs)).toBe(false);
    expect(canUnitCastSkill(enemy.buffs)).toBe(false);

    // Extra hits during active freeze must NOT accumulate frost until burst cooldown finishes
    for (let i = 0; i < 20; i += 1) engine.step(0.05);
    enemy = engine.getSnapshot().enemies[0];
    expect(enemy.isFrozen).toBe(true);
    expect(enemy.elementalGauges.frost?.buildup).toBe(0);

    // Wait for freeze burst to expire, then verify physicalFragile applied during freeze vs after, and re-buildup starts
    for (let i = 0; i < 20; i += 1) engine.step(0.05);
    enemy = engine.getSnapshot().enemies[0];
    expect(enemy.isFrozen).toBe(false);
    expect(enemy.elementalGauges.frost?.buildup ?? 0).toBeGreaterThan(0);

    // Verify physical fragile 0.3 boosts physical hit when frozen in isolated engine
    const instantOp = registerOp(makeOperator({
      id: 'op-test-instant-frost',
      onHitElemental: { type: 'frost', amount: 1000, burstDuration: 3, burstPhysicalFragile: 0.3 },
      atk: 10,
      damageType: 'arts',
      attackInterval: 99,
      projectileSpeed: undefined,
    }));
    const isolated = new BattleEngine(makeStage(dummy.id), [instantOp.id, physHitman.id]);
    isolated.deployOperator(instantOp.id, 0, 1, 'RIGHT');
    for (let i = 0; i < 10; i += 1) isolated.step(0.05);
    expect(isolated.getSnapshot().enemies[0].isFrozen).toBe(true);
    const hpBeforePhys = isolated.getSnapshot().enemies[0].hp;
    isolated.deployOperator(physHitman.id, 3, 1, 'LEFT');
    for (let i = 0; i < 8; i += 1) isolated.step(0.05);
    const hpAfterPhys = isolated.getSnapshot().enemies[0].hp;
    // 200 * (1 + 0.3) = 260
    expect(hpBeforePhys - hpAfterPhys).toBe(260);
  });

  it('decays buildup after delay and removes chill buff cleanly at zero', () => {
    const slowCaster = registerOp(makeOperator({
      id: 'op-test-single-chill',
      attackInterval: 99,
      onHitElemental: { type: 'frost', amount: 300, decayDelay: 1.0 },
    }));
    const dummy = registerEnemy(makeEnemy({ id: 'enemy-test-decay-dummy', moveSpeed: 0 }));
    const engine = new BattleEngine(makeStage(dummy.id), [slowCaster.id]);
    engine.deployOperator(slowCaster.id, 0, 1, 'RIGHT');

    for (let i = 0; i < 8; i += 1) engine.step(0.05);
    let enemy = engine.getSnapshot().enemies[0];
    expect(enemy.elementalGauges.frost?.buildup).toBe(300);
    expect(enemy.computedStats.aspd.final).toBe(70);

    // Still inside 1.0s decay delay -> no decay yet
    engine.step(0.5);
    enemy = engine.getSnapshot().enemies[0];
    expect(enemy.elementalGauges.frost?.buildup).toBe(300);

    // Advance past 1.0s delay + 2.5s decay (300 / 150 = 2.0s) -> reaches 0 and cleans up chill
    for (let i = 0; i < 65; i += 1) engine.step(0.05);
    enemy = engine.getSnapshot().enemies[0];
    expect(enemy.elementalGauges.frost).toBeUndefined();
    expect(enemy.buffs.some((b) => b.id === 'buff-elemental-frost-chill')).toBe(false);
    expect(enemy.computedStats.aspd.final).toBe(100);
  });

  it('applies frost buildup bidirectionally from enemy attacks & barrage skills onto operators while preserving block', () => {
    const iceBarrageEnemy = registerEnemy(makeEnemy({
      id: 'enemy-test-frost-boss',
      moveSpeed: 2.0,
      attackInterval: 1.0,
      onHitElemental: { type: 'frost', amount: 400, burstDuration: 2.0 },
      activeSkills: [{
        id: 'sk-test-frost-ring',
        name: '寒霜试爆',
        description: '测试冻结爆条',
        kind: 'barrage',
        cooldown: 10,
        firstCastDelay: 1.2,
        windup: 0.2,
        color: '#38BDF8',
        barrage: {
          count: 1,
          damageRatio: 0.5,
          radius: 1.5,
          scatter: 0,
          selfCentered: true,
          castRange: 2,
          onHitElemental: { type: 'frost', amount: 700, burstDuration: 2.0 },
        },
      }],
    }));
    const blocker = registerOp(makeOperator({
      id: 'op-test-frost-blocker',
      role: 'defender',
      deployType: 'ground',
      blockCount: 3,
      maxHp: 8000,
      atk: 50,
      damageType: 'physical',
      projectileSpeed: undefined,
      range: [{ dx: 0, dy: 0 }],
      skills: [{
        id: 'sk-test-manual',
        name: '手动技',
        description: '测试禁用',
        accentColor: '#38BDF8',
        spType: 'auto',
        triggerType: 'manual',
        initSp: 10,
        maxSp: 10,
        duration: 5,
        effects: { atkMultiplier: 1.5 },
      } satisfies SkillDef],
    }));

    const engine = new BattleEngine(makeStage(iceBarrageEnemy.id), [blocker.id]);
    engine.deployOperator(blocker.id, 3, 1, 'LEFT');

    // First melee hit gives 400 frost buildup (chill)
    for (let i = 0; i < 20; i += 1) engine.step(0.05);
    let op = engine.getSnapshot().operators[0];
    expect(op.elementalGauges.frost?.buildup).toBe(400);
    expect(op.isFrozen).toBe(false);
    expect(op.computedStats.aspd.final).toBe(70);

    // Next melee hit or barrage reaches >= 1000 -> operator freezes!
    for (let i = 0; i < 30; i += 1) engine.step(0.05);
    op = engine.getSnapshot().operators[0];
    expect(op.isFrozen).toBe(true);
    expect(canUnitBlock(op.buffs)).toBe(true);
    expect(op.blockedEnemyIds).toHaveLength(1);
    expect(canUnitAttack(op.buffs)).toBe(false);
    expect(canUnitCastSkill(op.buffs)).toBe(false);
    expect(engine.activateSkill(op.instanceId, 0)).toBe(false);
  });

  it('respects boss default threshold (2000), buildup resistance, elemental immunity, freeze immunity, and slow immunity', () => {
    const frostHitter = registerOp(makeOperator({
      id: 'op-test-frost-500',
      attackInterval: 0.4,
      onHitElemental: { type: 'frost', amount: 500 },
    }));

    // 1. Boss defaults to 2000 threshold, and 50% frost resistance halves 500 -> 250
    const bossEnemy = registerEnemy(makeEnemy({
      id: 'enemy-boss-test-elem',
      moveSpeed: 0,
      elementalTolerance: { resistanceByType: { frost: 0.5 } },
    }));
    const bossEngine = new BattleEngine(makeStage(bossEnemy.id), [frostHitter.id]);
    bossEngine.deployOperator(frostHitter.id, 0, 1, 'RIGHT');
    for (let i = 0; i < 8; i += 1) bossEngine.step(0.05);
    const bossSnap = bossEngine.getSnapshot().enemies[0];
    expect(bossSnap.elementalGauges.frost?.threshold).toBe(2000);
    expect(bossSnap.elementalGauges.frost?.buildup).toBe(250);

    // 2. Elemental immunity blocks buildup and emits status_immune
    const immuneEnemy = registerEnemy(makeEnemy({
      id: 'enemy-test-elem-immune',
      moveSpeed: 0,
      elementalTolerance: { immuneTypes: ['frost'] },
    }));
    const immEngine = new BattleEngine(makeStage(immuneEnemy.id), [frostHitter.id]);
    immEngine.deployOperator(frostHitter.id, 0, 1, 'RIGHT');
    for (let i = 0; i < 8; i += 1) immEngine.step(0.05);
    expect(immEngine.getSnapshot().enemies[0].elementalGauges.frost).toBeUndefined();
    expect(immEngine.consumeEvents().some((ev) => ev.type === 'status_immune' && ev.label === '寒冷免疫')).toBe(true);

    // 3. immuneFreeze allows chill buildup, but resists freeze burst at threshold
    const freezeResEnemy = registerEnemy(makeEnemy({
      id: 'enemy-test-freeze-res',
      moveSpeed: 0,
      immuneFreeze: true,
    }));
    const instantHitter = registerOp(makeOperator({
      id: 'op-test-frost-1000',
      attackInterval: 99,
      onHitElemental: { type: 'frost', amount: 1000 },
    }));
    const resEngine = new BattleEngine(makeStage(freezeResEnemy.id), [instantHitter.id]);
    resEngine.deployOperator(instantHitter.id, 0, 1, 'RIGHT');
    for (let i = 0; i < 8; i += 1) resEngine.step(0.05);
    const resEvents = resEngine.consumeEvents();
    expect(resEngine.getSnapshot().enemies[0].isFrozen).toBe(false);
    expect(resEvents.some((ev) => ev.type === 'elemental_burst' && ev.resisted === true)).toBe(true);
    expect(resEvents.some((ev) => ev.type === 'status_immune' && ev.label === '冻结免疫')).toBe(true);

    // 4. immuneSlow strips moveSpeedMultiplier from chill while keeping aspd penalty
    const slowImmEnemy = registerEnemy(makeEnemy({
      id: 'enemy-test-slow-imm',
      moveSpeed: 0.4,
      immuneSlow: true,
    }));
    const chillHitter = registerOp(makeOperator({
      id: 'op-test-frost-400-slowimm',
      attackInterval: 99,
      onHitElemental: { type: 'frost', amount: 400 },
    }));
    const slowImmEngine = new BattleEngine(makeStage(slowImmEnemy.id), [chillHitter.id]);
    slowImmEngine.deployOperator(chillHitter.id, 0, 1, 'RIGHT');
    for (let i = 0; i < 8; i += 1) slowImmEngine.step(0.05);
    const slowImmSnap = slowImmEngine.getSnapshot().enemies[0];
    expect(slowImmSnap.computedStats.moveSpeed.final).toBeCloseTo(0.4, 4);
    expect(slowImmSnap.computedStats.aspd.final).toBe(70);
  });

  it('supports module elemental tweaks, instant elemental skills, aura Infinity guard, and Mint freeze talent synergy', () => {
    const instantSkill: SkillDef = {
      id: 'sk-test-frost-pulse',
      name: '冰雾脉冲',
      description: '施加 {{elementalAmount}} 点寒冷累积。',
      accentColor: '#38BDF8',
      spType: 'auto',
      triggerType: 'manual',
      initSp: 10,
      maxSp: 10,
      duration: 0,
      effects: {
        onHitElemental: { type: 'frost', amount: 600, burstDuration: 2.5 },
      },
    };
    const testModule: OperatorModuleDef = {
      id: 'mod-test-frost',
      operatorId: 'op-test-frost-pulse',
      code: 'TST-X',
      name: '测试冰晶模组',
      branch: '测试',
      summary: '强化元素累积',
      resonance: '冰雾脉冲',
      stages: [{
        level: 1,
        title: '增幅',
        description: '强化',
        skillTweaks: [{ skillId: 'sk-test-frost-pulse', onHitElementalAmountDelta: 400 }],
      }],
    };
    const boosted = applyModuleToSkill(instantSkill, testModule, 1);
    expect(boosted.effects.onHitElemental?.amount).toBe(1000);

    // Pure instant elemental skill (duration: 0, no atkMultiplier) triggers buildup -> freeze
    const pulseOp = registerOp(makeOperator({
      id: 'op-test-pulse-op',
      attackInterval: 99,
      skills: [boosted],
    }));
    const dummy = registerEnemy(makeEnemy({ id: 'enemy-test-pulse-target', moveSpeed: 0 }));
    const mint = OPERATOR_MAP['op-mint'];
    const mintMember = buildBattleSquadMember(mint, { ...createDefaultOperatorGrowth(mint), elite: 1 });
    const engine = new BattleEngine(makeStage(dummy.id), [pulseOp.id, mintMember]);

    engine.deployOperator(pulseOp.id, 0, 1, 'RIGHT');
    for (let i = 0; i < 6; i += 1) engine.step(0.05);

    const pulseInstance = engine.getSnapshot().operators.find((o) => o.def.id === pulseOp.id)!;
    expect(engine.activateSkill(pulseInstance.instanceId, 0)).toBe(true);
    expect(engine.getSnapshot().enemies[0].isFrozen).toBe(true);

    // Deploy Mint only after enemy is frozen so self-aspd can only come from isUnitFrozen
    expect(engine.deployOperator('op-mint', 2, 0, 'DOWN')).toBeTruthy();
    for (let i = 0; i < 20; i += 1) engine.step(0.05);
    const mintInstance = engine.getSnapshot().operators.find((o) => o.def.id === 'op-mint')!;
    expect(mintInstance.buffs.some((b) => b.id === 'buff-talent-mint-self-aspd')).toBe(true);

    // Skill aura with duration: Infinity carrying elementalBuildup must NOT trigger elemental buildup
    const auraOp = registerOp(makeOperator({
      id: 'op-test-aura-guard',
      attackInterval: 99,
      skills: [{
        id: 'sk-test-aura-elem',
        name: '寒气光环',
        description: '光环不应通过无限持续 Buff 帧刷爆条',
        accentColor: '#38BDF8',
        spType: 'auto',
        triggerType: 'manual',
        initSp: 10,
        maxSp: 10,
        duration: 4,
        effects: {
          enemyAura: {
            id: 'aura-test-elem',
            label: '光环测试',
            duration: 1,
            color: '#38BDF8',
            effects: { elementalBuildup: { type: 'frost', amount: 1000 }, aspdBonus: -5 },
          },
        },
      }],
    }));
    const auraEngine = new BattleEngine(makeStage(dummy.id), [auraOp.id]);
    auraEngine.deployOperator(auraOp.id, 0, 1, 'RIGHT');
    for (let i = 0; i < 6; i += 1) auraEngine.step(0.05);
    const auraInst = auraEngine.getSnapshot().operators[0];
    auraEngine.activateSkill(auraInst.instanceId, 0);
    for (let i = 0; i < 5; i += 1) auraEngine.step(0.05);
    expect(auraEngine.getSnapshot().enemies[0].elementalGauges.frost).toBeUndefined();
  });
});
