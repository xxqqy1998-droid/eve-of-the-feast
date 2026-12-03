import { afterEach, describe, expect, it } from 'vitest';
import { ENEMY_MAP } from '../enemies';
import { CHAPTER1_ENEMY_MAP } from '../chapter1Enemies';
import { CHAPTER2_ENEMY_MAP } from '../chapter2Enemies';
import { OPERATOR_MAP } from '../operators';
import { buildBattleSquadMember, createDefaultOperatorGrowth } from '../progression';
import type { OperatorDef, StageDef } from '../types';
import { BattleEngine } from '../../core/BattleEngine';
import { resolveElementalResistance, resolveElementalThreshold } from '../../core/ElementalInjury';

const RESTORE_OPERATORS = new Set<string>();

afterEach(() => {
  for (const id of RESTORE_OPERATORS) delete OPERATOR_MAP[id];
  RESTORE_OPERATORS.clear();
});

function registerOperator(def: OperatorDef): OperatorDef {
  OPERATOR_MAP[def.id] = def;
  RESTORE_OPERATORS.add(def.id);
  return def;
}

function makeBlocker(): OperatorDef {
  return registerOperator({
    id: 'op-test-m2-blocker',
    name: 'M2 测试铁厨',
    codename: 'M2_BLOCKER',
    title: '元素测试',
    role: 'defender',
    rarity: 3,
    eliteMax: 2,
    deployType: 'ground',
    cost: 8,
    redeployTime: 35,
    blockCount: 3,
    maxHp: 50000,
    atk: 50,
    def: 800,
    res: 20,
    attackInterval: 2.0,
    attackWindup: 0.2,
    damageType: 'physical',
    canTargetAir: false,
    range: [{ dx: 0, dy: 0 }],
    skills: [],
    visual: {
      primaryColor: '#CBD5E1',
      secondaryColor: '#475569',
      outlineColor: '#0F172A',
      cheekColor: '#E2E8F0',
      motif: 'knight',
    },
  });
}

function makeStage(): StageDef {
  return {
    id: 'stage-test-m2-canele',
    code: 'T-M2',
    name: 'M2 霜环测试',
    subtitle: 'Unit test',
    description: '直线走廊，让卡娜蕾在近距离连续施放霜环。',
    cols: 8,
    rows: 3,
    initialCost: 99,
    maxCost: 99,
    costRegenPerSec: 1,
    initialLife: 10,
    deploymentLimit: 4,
    tiles: [
      ['wall', 'high', 'high', 'high', 'high', 'high', 'high', 'wall'],
      ['spawn', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'goal'],
      ['wall', 'high', 'high', 'high', 'high', 'high', 'high', 'wall'],
    ],
    routes: [{
      id: 'r-main',
      label: '主路',
      isAirRoute: false,
      waypoints: [{ x: 0, y: 1 }, { x: 7, y: 1 }],
    }],
    spawns: [{ id: 'w1', enemyId: 'enemy-boss-canele', routeId: 'r-main', startTime: 0, count: 1, interval: 1 }],
  };
}

function advance(engine: BattleEngine, seconds: number): void {
  const steps = Math.round(seconds / 0.05);
  for (let i = 0; i < steps && engine.getSnapshot().phase === 'playing'; i += 1) {
    engine.step(0.05);
    engine.consumeEvents();
  }
}

describe('M2 敌方寒冷累积与元素耐性', () => {
  it('卡娜蕾霜环先挂寒冷，第二发才爆条冻结并保留阻挡', () => {
    const blocker = makeBlocker();
    const member = buildBattleSquadMember(blocker, createDefaultOperatorGrowth(blocker));
    const engine = new BattleEngine(makeStage(), [member]);
    const deployed = engine.deployOperator(blocker.id, 1, 1, 'LEFT');
    expect(deployed).toBeDefined();

    // 第一发在入场 5 秒后；这里先看第一发之后的中间态。
    advance(engine, 10);
    const afterFirst = engine.getSnapshot().operators[0];
    expect(afterFirst.elementalGauges.frost?.buildup).toBe(500);
    expect(afterFirst.elementalGauges.frost?.threshold).toBe(1000);
    expect(afterFirst.buffs.some((buff) => buff.id === 'buff-elemental-frost-chill')).toBe(true);
    expect(afterFirst.buffs.some((buff) => buff.id === 'buff-elemental-frost-freeze')).toBe(false);

    // 第二发把累积推到 1000，爆条冻结 2 秒；冻结期间仍保持阻挡。
    for (let i = 0; i < 400; i += 1) {
      engine.step(0.05);
      engine.consumeEvents();
      if ((engine.getSnapshot().operators[0].elementalGauges.frost?.burstRemaining ?? 0) > 0) break;
    }
    const afterSecond = engine.getSnapshot().operators[0];
    const freeze = afterSecond.buffs.find((buff) => buff.id === 'buff-elemental-frost-freeze');
    expect(freeze?.remaining).toBeGreaterThan(0);
    expect(freeze?.effects.freeze).toEqual({ physicalFragile: 0.25 });
    expect(afterSecond.elementalGauges.frost?.burstRemaining).toBeGreaterThan(0);
    expect(engine.getSnapshot().enemies[0].blockedByOperatorId).toBe(afterSecond.instanceId);
  }, 20000);

  it('冰晶皇冠与首领的寒冷阈值/抗性按数据生效', () => {
    const frostRoyal = ENEMY_MAP['enemy-frost-royal'];
    expect(frostRoyal.onHitElemental).toMatchObject({
      type: 'frost',
      amount: 200,
      burstDuration: 1.5,
      decayDelay: 5,
    });
    expect(resolveElementalThreshold(frostRoyal, 'frost', false)).toBe(1600);
    expect(resolveElementalResistance(frostRoyal, 'frost')).toBeCloseTo(0.2);

    const canele = CHAPTER1_ENEMY_MAP['enemy-boss-canele'];
    const ring = canele.activeSkills?.find((skill) => skill.id === 'skill-canele-sterile-ring');
    expect(ring?.barrage?.onHitBuff).toBeUndefined();
    expect(ring?.barrage?.onHitElemental).toMatchObject({
      type: 'frost',
      amount: 500,
      burstDuration: 2.0,
      burstPhysicalFragile: 0.25,
      decayDelay: 24,
    });
    expect(resolveElementalThreshold(canele, 'frost', true)).toBe(2200);
    expect(resolveElementalResistance(canele, 'frost')).toBeCloseTo(0.2);

    const salami = CHAPTER2_ENEMY_MAP['enemy-boss-salami'];
    expect(resolveElementalThreshold(salami, 'frost', true)).toBe(1800);
  });
});
