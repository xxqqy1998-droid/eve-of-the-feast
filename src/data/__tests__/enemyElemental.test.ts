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

describe('M2 敌方寒冷累积与元素耐性', () => {
  it('卡娜蕾先挂寒冷，爆条冻结且保留阻挡，解冻后立刻恢复可连续第二次冻结', () => {
    const blocker = makeBlocker();
    const member = buildBattleSquadMember(blocker, createDefaultOperatorGrowth(blocker));
    const engine = new BattleEngine(makeStage(), [member]);
    const deployed = engine.deployOperator(blocker.id, 1, 1, 'LEFT');
    expect(deployed).toBeDefined();

    // 第一轮寒冷累积（霜环 450 + 普攻 120）在尚未满 1000 时触发寒冷中间态
    for (let i = 0; i < 300; i += 1) {
      engine.step(0.05);
      engine.consumeEvents();
      const op = engine.getSnapshot().operators[0];
      if ((op.elementalGauges.frost?.buildup ?? 0) > 0) break;
    }
    const chilled = engine.getSnapshot().operators[0];
    expect(chilled.elementalGauges.frost?.buildup).toBeGreaterThanOrEqual(120);
    expect(chilled.elementalGauges.frost?.threshold).toBe(1000);
    expect(chilled.buffs.some((buff) => buff.id === 'buff-elemental-frost-chill')).toBe(true);
    expect(chilled.buffs.some((buff) => buff.id === 'buff-elemental-frost-freeze')).toBe(false);

    // 继续交战，累积推满 1000 后首次爆条冻结 2 秒；冻结期间仍保持阻挡
    for (let i = 0; i < 600; i += 1) {
      engine.step(0.05);
      engine.consumeEvents();
      if ((engine.getSnapshot().operators[0].elementalGauges.frost?.burstRemaining ?? 0) > 0) break;
    }
    const firstBurst = engine.getSnapshot().operators[0];
    const freeze = firstBurst.buffs.find((buff) => buff.id === 'buff-elemental-frost-freeze');
    expect(freeze?.remaining).toBeGreaterThan(0);
    expect(freeze?.effects.freeze).toEqual({ physicalFragile: 0.25 });
    expect(firstBurst.elementalGauges.frost?.burstRemaining).toBeGreaterThan(0);
    expect(engine.getSnapshot().enemies[0].blockedByOperatorId).toBe(firstBurst.instanceId);

    // 等首次 2 秒冻结结束、爆条冷却归零后，立即再次开始累积并能触发第二次连续冻结
    for (let i = 0; i < 120; i += 1) {
      engine.step(0.05);
      engine.consumeEvents();
      if ((engine.getSnapshot().operators[0].elementalGauges.frost?.burstRemaining ?? 0) === 0) break;
    }
    expect(engine.getSnapshot().operators[0].elementalGauges.frost?.burstRemaining ?? 0).toBe(0);

    let secondBurstCount = 0;
    for (let i = 0; i < 800; i += 1) {
      engine.step(0.05);
      for (const ev of engine.consumeEvents()) {
        if (ev.type === 'elemental_burst' && ev.targetId === firstBurst.instanceId && !ev.resisted) secondBurstCount += 1;
      }
      if (secondBurstCount > 0) break;
    }
    expect(secondBurstCount).toBe(1);
    expect(engine.getSnapshot().operators[0].isFrozen).toBe(true);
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
    expect(canele.onHitElemental).toMatchObject({
      type: 'frost',
      amount: 120,
      burstDuration: 2.0,
      burstPhysicalFragile: 0.25,
      decayDelay: 10,
    });
    const ring = canele.activeSkills?.find((skill) => skill.id === 'skill-canele-sterile-ring');
    expect(ring?.cooldown).toBe(16);
    expect(ring?.barrage?.damageRatio).toBe(0.3);
    expect(ring?.barrage?.onHitBuff).toBeUndefined();
    expect(ring?.barrage?.onHitElemental).toMatchObject({
      type: 'frost',
      amount: 450,
      burstDuration: 2.0,
      burstPhysicalFragile: 0.25,
      decayDelay: 18,
    });
    expect(resolveElementalThreshold(canele, 'frost', true)).toBe(2200);
    expect(resolveElementalResistance(canele, 'frost')).toBeCloseTo(0.2);

    const salami = CHAPTER2_ENEMY_MAP['enemy-boss-salami'];
    expect(resolveElementalThreshold(salami, 'frost', true)).toBe(1800);
  });
});
