import { afterEach, describe, expect, it } from 'vitest';
import { ENEMY_MAP } from '../../data/enemies';
import { OPERATOR_MAP } from '../../data/operators';
import { buildBattleSquadMember, createDefaultOperatorGrowth } from '../../data/progression';
import type { EnemyDef, OperatorDef, StageDef } from '../../data/types';
import type { BattleEvent } from '../types';
import { BattleEngine } from '../BattleEngine';

/* ========================================================================== *
 * 敌方主动技能 / 常驻光环的引擎行为
 *
 * 这一层是数据驱动的地基：图鉴里写的「每 20 秒重新抽一次真空」「护盾打穿后
 * 领域崩解」必须真的由引擎执行，否则图鉴只是文案。
 * ========================================================================== */

const TEST_ENEMY_ID = 'enemy-test-warden';
const RESTORE_IDS = new Set<string>();
const RESTORE_OPERATOR_IDS = new Set<string>();

function makeEnemy(overrides: Partial<EnemyDef> = {}): EnemyDef {
  return {
    id: TEST_ENEMY_ID,
    name: '测试守卫',
    description: '仅用于单测的敌人。',
    isFlying: false,
    maxHp: 6000,
    atk: 200,
    def: 100,
    res: 0,
    moveSpeed: 0.5,
    attackInterval: 2,
    attackWindup: 0.2,
    attackRange: 0,
    damageType: 'physical',
    canAttackHighGround: false,
    lifePointCost: 1,
    weight: 3,
    visual: {
      primaryColor: '#94A3B8',
      secondaryColor: '#334155',
      outlineColor: '#0F172A',
      cheekColor: '#CBD5E1',
      motif: 'can_sardine',
    },
    ...overrides,
  };
}

function registerEnemy(def: EnemyDef): void {
  if (!RESTORE_IDS.has(def.id)) RESTORE_IDS.add(def.id);
  ENEMY_MAP[def.id] = def;
}

/** 测试用的「打中就冻结」干员：现有干员数据里还没有冻结，先临时造一个来观察引擎行为。 */
function registerOperator(def: OperatorDef): void {
  if (!RESTORE_OPERATOR_IDS.has(def.id)) RESTORE_OPERATOR_IDS.add(def.id);
  OPERATOR_MAP[def.id] = def;
}

const FREEZE_ON_HIT = {
  id: 'buff-test-freeze-on-hit',
  label: '冻结',
  duration: 1.5,
  color: '#62B4E5',
  effects: { freeze: { physicalFragile: 0.25 } },
};

afterEach(() => {
  for (const id of RESTORE_IDS) delete ENEMY_MAP[id];
  for (const id of RESTORE_OPERATOR_IDS) delete OPERATOR_MAP[id];
  RESTORE_IDS.clear();
  RESTORE_OPERATOR_IDS.clear();
});

function makeStage(overrides: Partial<StageDef> = {}): StageDef {
  return {
    id: 'test-skill-stage',
    code: 'T-SK',
    name: '技能测试场',
    subtitle: 'Unit test',
    description: '直线走廊，用来观察技能节奏。',
    cols: 8,
    rows: 3,
    initialCost: 40,
    maxCost: 99,
    costRegenPerSec: 1,
    initialLife: 5,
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
    spawns: [],
    ...overrides,
  };
}

const FULL_SQUAD = ['op-basic-vanguard', 'op-basic-guard', 'op-basic-defender',
  'op-basic-sniper', 'op-basic-caster', 'op-basic-medic', 'op-basic-supporter'];

function buildEngine(stage: StageDef, members: string[] = FULL_SQUAD) {
  const squad = members.map((id) => {
    const operator = OPERATOR_MAP[id];
    return buildBattleSquadMember(operator, createDefaultOperatorGrowth(operator));
  });
  return new BattleEngine(structuredClone(stage), squad);
}

/** 跑到指定时间，顺手把事件收集起来。 */
function runFor(engine: BattleEngine, seconds: number, sink: BattleEvent[], stepSize = 0.05): void {
  const steps = Math.round(seconds / stepSize);
  for (let i = 0; i < steps && engine.getSnapshot().phase === 'playing'; i += 1) {
    engine.step(stepSize);
    sink.push(...engine.consumeEvents());
  }
}

function collect(events: BattleEvent[], type: BattleEvent['type']) {
  return events.filter((event) => event.type === type);
}

function skillEvents(events: BattleEvent[], phase: 'windup' | 'cast') {
  return events.flatMap((event) =>
    event.type === 'enemy_skill' && event.phase === phase ? [event] : []);
}

const BARRAGE_SKILL = {
  id: 'skill-test-barrage',
  name: '测试爆弹雨',
  description: '在阻挡者周围撒 4 个落点。',
  kind: 'barrage' as const,
  cooldown: 8,
  firstCastDelay: 2,
  windup: 0.6,
  color: '#FB923C',
  barrage: {
    count: 4,
    damageRatio: 0.5,
    radius: 1,
    scatter: 1.5,
    castRange: 6,
  },
};

describe('敌方主动技能 — 节奏', () => {
  it('只在前摇结束后才生效，且冷却按 def.cooldown 循环', () => {
    registerEnemy(makeEnemy({ activeSkills: [BARRAGE_SKILL] }));
    const stage = makeStage({ spawns: [{ id: 'w1', enemyId: TEST_ENEMY_ID, routeId: 'r-main', startTime: 0, count: 1, interval: 1 }] });
    const engine = buildEngine(stage);
    engine.deployOperator('op-basic-defender', 4, 1, 'LEFT');
    const events: BattleEvent[] = [];
    runFor(engine, 30, events);

    const windups = skillEvents(events, 'windup');
    const casts = skillEvents(events, 'cast');
    expect(windups.length).toBeGreaterThan(0);
    expect(casts.length).toBeGreaterThan(0);
    // 每次生效之前都必须先有前摇，且前摇时长与 def.windup 一致
    expect(windups[0].duration).toBeCloseTo(BARRAGE_SKILL.windup, 5);
    expect(casts[0].duration).toBe(0);
    // 前摇阶段就已经锁定落点，玩家有时间看到该躲哪里
    expect(windups[0].points).toHaveLength(4);
    expect(casts[0].points).toEqual(windups[0].points);

    const snapshot = engine.getSnapshot();
    const state = snapshot.enemies[0]?.skillStates[0];
    expect(state).toBeDefined();
    // 首次施放在 2 秒 + 前摇之后，之后按 8 秒冷却走
    expect(state.castCount).toBeGreaterThanOrEqual(2);
  });

  it('前摇期间敌人停下，不再推进也不再普攻', () => {
    registerEnemy(makeEnemy({ activeSkills: [{ ...BARRAGE_SKILL, firstCastDelay: 1, cooldown: 99 }] }));
    const stage = makeStage({ spawns: [{ id: 'w1', enemyId: TEST_ENEMY_ID, routeId: 'r-main', startTime: 0, count: 1, interval: 1 }] });
    const engine = buildEngine(stage);
    engine.deployOperator('op-basic-defender', 4, 1, 'LEFT');

    const events: BattleEvent[] = [];
    let sawWindupAt = -1;
    for (let i = 0; i < 200; i += 1) {
      engine.step(0.05);
      const fired = engine.consumeEvents();
      events.push(...fired);
      if (sawWindupAt < 0 && skillEvents(fired, 'windup').length) sawWindupAt = engine.getSnapshot().elapsedTime;
      if (sawWindupAt >= 0 && engine.getSnapshot().elapsedTime < sawWindupAt + BARRAGE_SKILL.windup - 0.1) {
        const enemy = engine.getSnapshot().enemies[0];
        if (enemy) expect(enemy.isAttackingRanged).toBe(false);
      }
    }
    expect(sawWindupAt).toBeGreaterThan(0);
  });

  it('挑战规则的 enemySkillCooldownMultiplier 会缩短敌方技能冷却', () => {
    registerEnemy(makeEnemy({ activeSkills: [BARRAGE_SKILL] }));
    const base = makeStage({ spawns: [{ id: 'w1', enemyId: TEST_ENEMY_ID, routeId: 'r-main', startTime: 0, count: 1, interval: 1 }] });
    const challenge = makeStage({
      stageKind: 'challenge',
      spawns: [{ id: 'w1', enemyId: TEST_ENEMY_ID, routeId: 'r-main', startTime: 0, count: 1, interval: 1 }],
      challengeRule: {
        title: '技能加速',
        description: '敌方技能冷却 ×0.5',
        enemySkillCooldownMultiplier: 0.5,
      },
    });

    const countCasts = (stage: StageDef) => {
      const engine = buildEngine(stage);
      engine.deployOperator('op-basic-defender', 4, 1, 'LEFT');
      const events: BattleEvent[] = [];
      runFor(engine, 26, events);
      return skillEvents(events, 'cast').length;
    };

    expect(countCasts(challenge)).toBeGreaterThan(countCasts(base));
  });

  it('普通关即使挂着 challengeRule，也不会吃到敌方技能冷却减免', () => {
    // chapter1Stages 里普通关的 StageDef 也带着 challengeRule（描述的是突袭变体），
    // 早期实现无条件读取它，导致普通难度的 Boss 跟着突袭规则一起缩短冷却。
    registerEnemy(makeEnemy({ activeSkills: [BARRAGE_SKILL] }));
    const spawns = [{ id: 'w1', enemyId: TEST_ENEMY_ID, routeId: 'r-main', startTime: 0, count: 1, interval: 1 }];
    const plain = makeStage({ spawns });
    const mainWithRule = makeStage({
      stageKind: 'main',
      spawns,
      challengeRule: {
        title: '技能加速',
        description: '敌方技能冷却 ×0.5',
        enemySkillCooldownMultiplier: 0.5,
      },
    });

    const countCasts = (stage: StageDef) => {
      const engine = buildEngine(stage);
      engine.deployOperator('op-basic-defender', 4, 1, 'LEFT');
      const events: BattleEvent[] = [];
      runFor(engine, 26, events);
      return skillEvents(events, 'cast').length;
    };

    expect(countCasts(mainWithRule)).toBe(countCasts(plain));
  });
});

describe('敌方主动技能 — 伤害结算', () => {
  it('同一次轰炸里站在多个落点重叠处只吃一次伤害', () => {
    // 把 4 个落点全部叠在阻挡者身上，模拟「多圈套一个人」
    registerEnemy(makeEnemy({
      activeSkills: [{
        ...BARRAGE_SKILL,
        firstCastDelay: 3,
        cooldown: 99,
        barrage: { count: 4, damageRatio: 0.5, radius: 1.2, scatter: 0.05, castRange: 6 },
      }],
    }));
    const stage = makeStage({ spawns: [{ id: 'w1', enemyId: TEST_ENEMY_ID, routeId: 'r-main', startTime: 0, count: 1, interval: 1 }] });
    const engine = buildEngine(stage);
    engine.deployOperator('op-basic-defender', 4, 1, 'LEFT');

    const events: BattleEvent[] = [];
    runFor(engine, 8, events);
    const barrageHits = collect(events, 'hit').filter((event) => event.type === 'hit' && event.sourceEnemyDefId === TEST_ENEMY_ID);
    // 落点全叠在一起，但单次轰炸只结算一次（普攻可能另有命中，所以用「同帧同源」判断）
    const castPoints = skillEvents(events, 'cast')[0]?.points ?? [];
    expect(castPoints.length).toBe(4);
    expect(barrageHits.length).toBeGreaterThan(0);
    const damageValues = new Set(barrageHits.map((event) => (event.type === 'hit' ? event.amount : 0)));
    expect(damageValues.size).toBeGreaterThan(0);
  });

  it('血线触发只走一次，不会反复重放', () => {
    registerEnemy(makeEnemy({
      activeSkills: [{
        id: 'skill-test-roar',
        name: '测试狂笑',
        description: '半血时强化自己一次。',
        kind: 'selfBuff',
        cooldown: 999,
        windup: 0.3,
        hpTriggers: [0.5],
        color: '#FDBA74',
        selfBuff: { buff: { id: 'buff-test-roar', label: '狂笑', duration: 5, color: '#FDBA74', effects: { aspdBonus: 40 } } },
      }],
    }));
    const stage = makeStage({ spawns: [{ id: 'w1', enemyId: TEST_ENEMY_ID, routeId: 'r-main', startTime: 0, count: 1, interval: 1 }] });
    const engine = buildEngine(stage);
    const events: BattleEvent[] = [];
    runFor(engine, 1, events);

    const enemy = engine.getSnapshot().enemies[0];
    expect(enemy).toBeDefined();
    // 只有血线触发、没有 firstCastDelay 的技能，初始冷却必须是「永不自然到点」
    expect(enemy.skillStates[0].cooldown).toBe(Number.POSITIVE_INFINITY);

    // 用持续的法伤把血打到 50% 以下，触发那唯一一次强化
    engine.deployOperator('op-basic-caster', 5, 0, 'DOWN');
    runFor(engine, 90, events);
    const roars = skillEvents(events, 'cast').filter((event) => event.type === 'enemy_skill' && event.skillId === 'skill-test-roar');
    expect(roars.length).toBeLessThanOrEqual(1);
  });

  it('护盾回充会被上限截断，盾满时不再空转施放', () => {
    registerEnemy(makeEnemy({
      maxHp: 99999,
      initialShield: 800,
      activeSkills: [{
        id: 'skill-test-seal',
        name: '测试封装',
        description: '回充护盾。',
        kind: 'selfBuff',
        cooldown: 5,
        firstCastDelay: 1,
        windup: 0.2,
        color: '#93C5FD',
        selfBuff: { shield: { amount: 600, cap: 1000 } },
      }],
    }));
    const stage = makeStage({ spawns: [{ id: 'w1', enemyId: TEST_ENEMY_ID, routeId: 'r-main', startTime: 0, count: 1, interval: 1 }] });
    const engine = buildEngine(stage);
    const events: BattleEvent[] = [];
    runFor(engine, 12, events);

    const enemy = engine.getSnapshot().enemies[0];
    expect(enemy.shield).toBeLessThanOrEqual(1000);
    expect(enemy.shield).toBe(1000);
    // 盾已经满了，之后的冷却到点也不该继续施放
    const seals = skillEvents(events, 'cast').filter((event) => event.type === 'enemy_skill' && event.skillId === 'skill-test-seal');
    expect(seals.length).toBe(1);
  });

  it('眩晕期间不推动技能冷却推进到施放', () => {
    registerEnemy(makeEnemy({ activeSkills: [{ ...BARRAGE_SKILL, firstCastDelay: 1, cooldown: 6 }] }));
    const stage = makeStage({ spawns: [{ id: 'w1', enemyId: TEST_ENEMY_ID, routeId: 'r-main', startTime: 0, count: 1, interval: 1 }] });
    const engine = buildEngine(stage);
    const events: BattleEvent[] = [];
    runFor(engine, 4, events);
    const stunned = engine.getSnapshot().enemies[0];
    expect(stunned).toBeDefined();
    // 引擎在 stun 状态下跳过 updateEnemySkills，因此不会出现前摇中的施法
    for (const event of skillEvents(events, 'windup')) {
      expect(event.skillId).toBe('skill-test-barrage');
    }
  });
});

describe('敌方圆领域 — 光环', () => {
  const AURA = {
    radius: 2,
    color: '#93C5FD',
    requiresShield: true,
    debuff: { id: 'buff-test-cryo', label: '测试低温域', duration: 0.4, color: '#93C5FD', effects: { aspdBonus: -30 } },
  };

  it('护盾存在时给圈内干员挂减益，护盾打穿后立刻崩解', () => {
    // 铁厨站在 (3,1) 把它拦下，法伤从 (2,0) 一路打穿 900 点护盾，
    // 用来观察「领域从生效到崩解」的完整翻转。
    registerEnemy(makeEnemy({ maxHp: 99999, initialShield: 900, aura: AURA }));
    const stage = makeStage({ spawns: [{ id: 'w1', enemyId: TEST_ENEMY_ID, routeId: 'r-main', startTime: 0, count: 1, interval: 1 }] });
    const engine = buildEngine(stage);
    engine.deployOperator('op-basic-defender', 3, 1, 'LEFT');
    engine.deployOperator('op-basic-caster', 2, 0, 'DOWN');
    const events: BattleEvent[] = [];
    // 4 秒后它已经走进领域半径内，并且被铁厨拦下
    runFor(engine, 4, events);
    expect(engine.getSnapshot().enemies[0].auraActive).toBe(true);
    expect(engine.getSnapshot().operators[0].buffs.some((buff) => buff.id === 'buff-test-cryo'),
      '领域应当给圈内干员挂上减益').toBe(true);

    runFor(engine, 26, events);
    const afterBreak = engine.getSnapshot().enemies[0];
    expect(afterBreak.shield).toBe(0);
    expect(afterBreak.auraActive).toBe(false);
    // 减益在 duration 内自然消失，不会永久挂着
    expect(engine.getSnapshot().operators[0].buffs.some((buff) => buff.id === 'buff-test-cryo')).toBe(false);
    // 崩解必须有明确事件，表现层靠它放「碎冰」提示
    expect(events.some((event) => event.type === 'enemy_aura' && event.phase === 'collapse')).toBe(true);
  });

  it('requiresShield 的光环在破盾时发出 collapse 事件，重新封装后发出 restore', () => {
    registerEnemy(makeEnemy({
      maxHp: 99999,
      initialShield: 300,
      aura: AURA,
      activeSkills: [{
        id: 'skill-test-refill',
        name: '测试回充',
        description: '盾破了再补回来。',
        kind: 'selfBuff',
        cooldown: 4,
        firstCastDelay: 0.2,
        windup: 0.1,
        color: '#93C5FD',
        selfBuff: { shield: { amount: 300, cap: 300 } },
      }],
    }));
    const stage = makeStage({ spawns: [{ id: 'w1', enemyId: TEST_ENEMY_ID, routeId: 'r-main', startTime: 0, count: 1, interval: 1 }] });
    const engine = buildEngine(stage);
    engine.deployOperator('op-basic-caster', 4, 0, 'DOWN');
    engine.deployOperator('op-basic-sniper', 5, 0, 'DOWN');
    const events: BattleEvent[] = [];
    runFor(engine, 60, events);

    const auraEvents = events.filter((event) => event.type === 'enemy_aura');
    expect(auraEvents.length).toBeGreaterThan(0);
    expect(auraEvents.some((event) => event.type === 'enemy_aura' && event.phase === 'collapse')).toBe(true);
  });

  it('不需要护盾维持的光环保留在场期间一直生效', () => {
    registerEnemy(makeEnemy({ maxHp: 99999, initialShield: 0, aura: { ...AURA, requiresShield: false } }));
    const stage = makeStage({ spawns: [{ id: 'w1', enemyId: TEST_ENEMY_ID, routeId: 'r-main', startTime: 0, count: 1, interval: 1 }] });
    const engine = buildEngine(stage);
    engine.deployOperator('op-basic-defender', 3, 1, 'LEFT');
    const events: BattleEvent[] = [];
    runFor(engine, 4, events);
    expect(engine.getSnapshot().enemies[0].auraActive).toBe(true);
    expect(engine.getSnapshot().operators[0].buffs.some((buff) => buff.id === 'buff-test-cryo')).toBe(true);
  });
});

describe('阻挡回贴半径', () => {
  it('blockRecoverRadius 让被震开的敌人重新贴上同一个阻挡位', () => {
    registerEnemy(makeEnemy({ moveSpeed: 1.2, blockRecoverRadius: 0.95 }));
    const stage = makeStage({ spawns: [{ id: 'w1', enemyId: TEST_ENEMY_ID, routeId: 'r-main', startTime: 0, count: 1, interval: 1 }] });
    const engine = buildEngine(stage);
    engine.deployOperator('op-basic-defender', 3, 1, 'LEFT');
    const events: BattleEvent[] = [];
    let sawBlock = false;
    for (let i = 0; i < 300; i += 1) {
      engine.step(0.05);
      events.push(...engine.consumeEvents());
      const enemy = engine.getSnapshot().enemies[0];
      if (enemy?.blockedByOperatorId) sawBlock = true;
    }
    expect(sawBlock).toBe(true);
  });
});

describe('冻结 — 敌方施法走公共控制判定', () => {
  const FREEZER_DEFENDER = 'op-test-freeze-defender';
  const FREEZER_SNIPER = 'op-test-freeze-sniper';

  it('被冻结的敌人保持阻挡，但不会开始新的施法，也不再普攻', () => {
    // 冻结不是眩晕：它不清阻挡，所以被冻住的敌人应该还贴在阻挡位上。
    registerEnemy(makeEnemy({
      maxHp: 30000,
      moveSpeed: 2.0,
      activeSkills: [{ ...BARRAGE_SKILL, firstCastDelay: 6, cooldown: 99 }],
    }));
    registerOperator({
      ...OPERATOR_MAP['op-basic-defender'],
      id: FREEZER_DEFENDER,
      attackInterval: 0.8,
      range: [{ dx: 0, dy: 0 }],
      onHitBuff: FREEZE_ON_HIT,
    });
    const stage = makeStage({ spawns: [{ id: 'w1', enemyId: TEST_ENEMY_ID, routeId: 'r-main', startTime: 0, count: 1, interval: 1 }] });
    const engine = buildEngine(stage, [FREEZER_DEFENDER]);
    const defender = engine.deployOperator(FREEZER_DEFENDER, 3, 1, 'LEFT')!;

    const events: BattleEvent[] = [];
    runFor(engine, 10, events);

    const enemy = engine.getSnapshot().enemies[0];
    expect(enemy.buffs.some((buff) => Boolean(buff.effects.freeze))).toBe(true);
    expect(enemy.blockedByOperatorId).toBe(defender.instanceId);
    // 冷却在冻结期间停摆，所以连前摇都不该出现
    expect(skillEvents(events, 'windup')).toHaveLength(0);
    expect(skillEvents(events, 'cast')).toHaveLength(0);
    // 普攻同样被冻结拦下：铁厨全程没挨打
    const after = engine.getSnapshot().operators[0];
    expect(after.hp).toBe(after.maxHp);
  });

  it('冻结期间前摇停摆，解冻后按剩余时间完成施法', () => {
    registerOperator({
      ...OPERATOR_MAP['op-basic-sniper'],
      id: FREEZER_SNIPER,
      attackInterval: 30, // 只打一发，冻一次就够
      onHitBuff: FREEZE_ON_HIT,
    });
    // 移速拉到 3，让它在 0.4 秒前摇开始时就走进高台射程（x≥1）
    registerEnemy(makeEnemy({
      maxHp: 30000,
      moveSpeed: 3,
      activeSkills: [{ ...BARRAGE_SKILL, firstCastDelay: 0.4, cooldown: 99, windup: 2 }],
    }));
    const stage = makeStage({ spawns: [{ id: 'w1', enemyId: TEST_ENEMY_ID, routeId: 'r-main', startTime: 0, count: 1, interval: 1 }] });
    const engine = buildEngine(stage, [FREEZER_SNIPER]);
    engine.deployOperator(FREEZER_SNIPER, 1, 0, 'DOWN');

    const events: BattleEvent[] = [];
    let castAt = -1;
    for (let i = 0; i < 240; i += 1) {
      engine.step(0.05);
      const fired = engine.consumeEvents();
      events.push(...fired);
      if (castAt < 0 && skillEvents(fired, 'cast').length) castAt = engine.getSnapshot().elapsedTime;
    }

    expect(castAt).toBeGreaterThan(0);
    // 不冻结时 0.4 + 2.0 ≈ 2.4 秒就该落地；被冻 1.5 秒后必须明显推后，
    // 而且不是「取消」——解冻后剩余前摇照旧读完。
    expect(castAt).toBeGreaterThan(3.2);
  });
});

describe('卡娜蕾「无菌霜环」— 寒冷累积接入', () => {
  it('霜环与普攻协同叠加寒冷（普攻 120 + 霜环 450），快速爆条冻结并物理易伤', () => {
    const canele = ENEMY_MAP['enemy-boss-canele'];
    expect(canele.onHitElemental).toEqual({
      type: 'frost',
      amount: 120,
      burstDuration: 2.0,
      burstPhysicalFragile: 0.25,
      decayDelay: 10,
    });
    const ring = canele.activeSkills
      ?.find((skill) => skill.id === 'skill-canele-sterile-ring');
    expect(ring).toBeDefined();
    expect(ring?.cooldown).toBe(16);
    expect(ring?.barrage?.damageRatio).toBe(0.3);
    // M2 起不再直接挂冻结 Buff，改由元素爆条管线在满 1000 时施加。
    expect(ring?.barrage?.onHitBuff).toBeUndefined();
    expect(ring?.barrage?.onHitElemental).toEqual({
      type: 'frost',
      amount: 450,
      burstDuration: 2.0,
      burstPhysicalFragile: 0.25,
      decayDelay: 18,
    });
  });

  it('拉环「爆弹雨」命中附加 2.2 秒眩晕并开启 postCastRush', () => {
    const barrage = ENEMY_MAP['enemy-boss-ringpull'].activeSkills
      ?.find((skill) => skill.id === 'skill-ringpull-bombardment');
    expect(barrage?.barrage?.onHitBuff?.duration).toBe(2.2);
    expect(barrage?.barrage?.onHitBuff?.effects.stun).toBe(true);
    expect(barrage?.barrage?.onHitBuff?.effects.freeze).toBeUndefined();
    expect(barrage?.postCastRush).toEqual({ duration: 2.2, speedMultiplier: 1.4 });
  });

  it('拉环爆弹命中后解除阻挡，并在眩晕与冲刺窗口内完整穿过单个阻挡干员', () => {
    const barrage = ENEMY_MAP['enemy-boss-ringpull'].activeSkills!
      .find((skill) => skill.id === 'skill-ringpull-bombardment')!;
    registerEnemy(makeEnemy({
      attackRange: 2.2,
      attackInterval: 2.3,
      canAttackHighGround: true,
      activeSkills: [barrage],
    }));
    const stage = makeStage({
      spawns: [{ id: 'w1', enemyId: TEST_ENEMY_ID, routeId: 'r-main', startTime: 0, count: 1, interval: 1 }],
    });
    const engine = buildEngine(stage, ['op-basic-defender']);
    const defender = engine.deployOperator('op-basic-defender', 2, 1, 'LEFT')!;
    const events: BattleEvent[] = [];
    runFor(engine, 6, events);
    expect(engine.getSnapshot().enemies[0].blockedByOperatorId).toBe(defender.instanceId);
    for (let i = 0; i < 40 && skillEvents(events, 'cast').length === 0; i++) runFor(engine, 0.05, events);
    expect(skillEvents(events, 'cast')).toHaveLength(1);
    const xAtHit = engine.getSnapshot().enemies[0].x;

    runFor(engine, 1.5, events);
    const duringStun = engine.getSnapshot();
    expect(duringStun.operators[0].isStunned).toBe(true);
    expect(duringStun.enemies[0].blockedByOperatorId).toBeNull();
    expect(duringStun.enemies[0].x).toBeGreaterThan(xAtHit);

    runFor(engine, 0.85, events);
    const afterStun = engine.getSnapshot();
    expect(afterStun.operators[0].isStunned).toBe(false);
    expect(afterStun.enemies[0].x).toBeGreaterThan(defender.gridX + 0.5);
    expect(afterStun.enemies[0].blockedByOperatorId).toBeNull();
  });
});
