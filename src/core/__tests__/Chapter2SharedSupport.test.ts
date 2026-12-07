import { afterEach, describe, expect, it } from 'vitest';
import { getArchetype } from '../../data/archetypes';
import { defaultContentRegistry } from '../../data/contentRegistry';
import { OPERATOR_MAP } from '../../data/operators';
import { buildBattleSquadMember, createDefaultOperatorGrowth } from '../../data/progression';
import type { BuffDef, OperatorDef, SkillDef, StageDef } from '../../data/types';
import { BattleEngine } from '../BattleEngine';
import { calculateMitigatedDamage, getDamageTakenMultiplier } from '../CombatMechanics';

const source = 'chapter-2-shared-support-test';
const stage: StageDef = {
  id: 'test-ch2-support', code: 'T-02', name: 'Test stage', subtitle: '', description: '',
  cols: 7, rows: 3, initialCost: 30, maxCost: 99, costRegenPerSec: 0, initialLife: 10,
  tiles: [
    ['ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground'],
    ['ground', 'ground', 'high', 'ground', 'ground', 'ground', 'ground'],
    ['spawn', 'ground', 'ground', 'ground', 'ground', 'ground', 'goal'],
  ],
  routes: [{ id: 'route', label: '', isAirRoute: false, waypoints: [{ x: 0, y: 2 }, { x: 6, y: 2 }] }],
  spawns: [{ id: 'late', enemyId: 'enemy-gingerbread', routeId: 'route', startTime: 250, count: 1, interval: 1 }],
};

const skill = (effects: SkillDef['effects'], duration = 10): SkillDef => ({
  id: 'test-skill', name: 'Test skill', description: '', accentColor: '#000',
  spType: 'auto', triggerType: 'manual', initSp: 1, maxSp: 1, duration, effects,
});

function operator(id: string, overrides: Partial<OperatorDef> = {}): OperatorDef {
  const def: OperatorDef = {
    ...OPERATOR_MAP['op-croissant'], id, cost: 0, maxHp: 1000, atk: 0, def: 0, res: 0,
    growth: undefined, talents: [], skills: [], range: [], archetypeId: undefined, ...overrides,
  };
  expect(defaultContentRegistry.registerOperator(def, source)).toBe(true);
  return def;
}

function advance(engine: BattleEngine, seconds: number) {
  for (let step = 0; step < Math.round(seconds / 0.05); step++) engine.step(0.05);
}

afterEach(() => defaultContentRegistry.unregisterBySource(source));

describe('Chapter 2 shared battle capabilities', () => {
  it.each([
    [undefined, undefined, 3],
    [2, undefined, 2],
    [undefined, 4, 4],
    [undefined, 2, 2],
  ])('heals the lowest HP ratios with operator cap %s and active skill cap %s', (baseCap, skillCap, expected) => {
    const template = getArchetype('medic-aoe')!;
    expect(template.defaultRange).toHaveLength(12);
    const medic = operator('test-medic', {
      role: 'medic', archetypeId: template.id, range: template.defaultRange, deployType: 'high',
      damageType: 'heal', atk: 100, attackInterval: template.defaultAttackInterval,
      maxTargets: baseCap, skills: skillCap === undefined ? [] : [skill({ maxTargets: skillCap })],
    });
    const group = [0, 1, 2, 3, 4].map((index) => operator(`test-ally-${index}`));
    const engine = new BattleEngine(stage, [medic.id, ...group.map(({ id }) => id)]);
    const deployed = engine.deployOperator(medic.id, 2, 1, 'RIGHT')!;
    const positions = [[1, 1], [2, 0], [3, 1], [4, 2], [0, 1]];
    const allies = group.map(({ id }, index) => {
      const ally = engine.deployOperator(id, positions[index][0], positions[index][1], 'RIGHT')!;
      ally.hp = index === 4 ? 20 : 100 + index * 100;
      return ally;
    });
    if (skillCap !== undefined) expect(engine.activateSkill(deployed.instanceId)).toBe(true);
    advance(engine, 1);
    const healed = engine.consumeEvents().flatMap((event) =>
      event.type === 'hit' && event.damageType === 'heal' && event.targetId ? [event.targetId] : [],
    );
    expect(healed.sort()).toEqual(allies.slice(0, expected).map(({ instanceId }) => instanceId).sort());
  });

  it.each([[10, 1.4, 14], [15, 1.2, 18]])('earns whole DP over %s simulated seconds at %s DP/s', (duration, rate, total) => {
    const flag = operator('test-flag', { skills: [skill({ costPerSec: rate, blockCountBonus: -1 }, duration)] });
    const engine = new BattleEngine(stage, [flag.id]);
    const deployed = engine.deployOperator(flag.id, 2, 2, 'RIGHT')!;
    expect(engine.activateSkill(deployed.instanceId)).toBe(true);
    expect(engine.getSnapshot().operators[0].computedStats.blockCount.final).toBe(1);
    engine.setPaused(true);
    advance(engine, 3);
    expect(engine.getSnapshot().cost).toBe(30);
    engine.setPaused(false);
    engine.setTimeScale(2);
    advance(engine, (duration - 2) / 2);
    expect(engine.getSnapshot().cost).toBe(30 + Math.floor((duration - 2) * rate));
    advance(engine, 2);
    expect(engine.getSnapshot().cost).toBe(30 + total);
    expect(engine.getSnapshot().operators[0].computedStats.blockCount.final).toBe(2);
  });

  it('applies an aura by facing, ticks healing, and removes it immediately on retreat', () => {
    const rally = skill({ allyAura: { id: 'rally', label: 'Rally', color: '#fff', duration: 0.25, effects: { aspdBonus: 20, hotPerSec: 40 } } });
    rally.auraRange = [{ dx: 1, dy: 0 }];
    const flag = operator('test-flag', { skills: [rally] });
    const ally = operator('test-ally');
    const outsider = operator('test-outside');
    const engine = new BattleEngine(stage, [flag.id, ally.id, outsider.id]);
    const flagOnField = engine.deployOperator(flag.id, 3, 2, 'LEFT')!;
    const allyOnField = engine.deployOperator(ally.id, 2, 2, 'RIGHT')!;
    engine.deployOperator(outsider.id, 4, 2, 'RIGHT');
    allyOnField.hp = 700;
    expect(engine.activateSkill(flagOnField.instanceId)).toBe(true);
    expect(allyOnField.computedStats.aspd.final).toBe(120);
    expect(engine.getSnapshot().operators.find((op) => op.def.id === outsider.id)?.buffs).toHaveLength(0);
    for (let step = 0; step < 16; step++) engine.step(0.03125);
    expect(allyOnField.hp).toBe(720);
    expect(engine.retreatOperator(flagOnField.instanceId)).toBe(true);
    expect(allyOnField.computedStats.aspd.final).toBe(100);
    advance(engine, 0.5);
    expect(allyOnField.hp).toBe(720);
  });

  it('combines typed reductions with RES and fragile and only keeps the strongest in each category', () => {
    const buffs = [
      { effects: { dotDamageTakenMultiplier: 0.65, artsDamageTakenMultiplier: 0.75 } },
      { effects: { dotDamageTakenMultiplier: 0.9, artsDamageTakenMultiplier: 0.85 } },
    ];
    expect(getDamageTakenMultiplier(buffs, 'physical')).toBe(1);
    expect(getDamageTakenMultiplier(buffs, 'true', true)).toBe(0.65);
    expect(getDamageTakenMultiplier(buffs, 'arts')).toBe(0.75);
    expect(calculateMitigatedDamage({
      atk: 100, damageType: 'arts', targetDef: 0, targetRes: 20, fragile: 0.25, artsFragile: 0.2,
      damageTakenMultiplier: getDamageTakenMultiplier(buffs, 'arts', true),
    })).toBe(59);
  });

  it('applies a healing talent and reduces both real arts projectiles and periodic damage', () => {
    const medic = operator('test-nectar', {
      role: 'medic', deployType: 'high', damageType: 'heal', atk: 100, range: [{ dx: -1, dy: 1 }],
      attackInterval: 10,
      talents: [{ id: 'nectar', name: 'Nectar', description: '', unlockElite: 0, mechanic: {
        kind: 'heal-apply-buff', onHealBuff: { id: 'nectar', label: 'Nectar', color: '#fff', duration: 10,
          effects: { artsDamageTakenMultiplier: 0.75, dotDamageTakenMultiplier: 0.65, resFlat: 20 } },
      } }],
    });
    const ally = operator('test-tank');
    const engine = new BattleEngine({ ...stage, spawns: [...stage.spawns,
      { id: 'caster', enemyId: 'enemy-caster', routeId: 'route', startTime: 2.5, count: 1, interval: 1 },
    ] }, [medic.id, ally.id]);
    engine.deployOperator(medic.id, 2, 1, 'RIGHT');
    const target = engine.deployOperator(ally.id, 1, 2, 'RIGHT')!;
    target.hp = 700;
    advance(engine, 1);
    expect(target.hp).toBe(800);
    expect(target.buffs[0]?.id).toBe('nectar');
    target.buffs.push({ id: 'acid', label: 'Acid', color: '#fff', duration: 0.5, remaining: 0.5,
      tickTimer: 0.5, effects: { dotPerSec: 100, dotDamageType: 'arts' } });
    for (let step = 0; step < 16; step++) engine.step(0.03125);
    expect(target.hp).toBe(780);
    advance(engine, 2.5);
    expect(target.hp).toBe(648);
  });

  it('credits a kill once and refunds the full deployment cost on manual retreat', () => {
    const charger = operator('test-charger', {
      cost: 6, atk: 9000, range: [{ dx: -1, dy: 0 }],
      talents: [{ id: 'charger', name: 'Charger', description: '', unlockElite: 0,
        effects: { retreatRefundRateFlat: 0.5 }, mechanic: { kind: 'kill-cost', killCostGain: 1 } }],
    });
    const engine = new BattleEngine({ ...stage, spawns: [...stage.spawns,
      { id: 'early', enemyId: 'enemy-gingerbread', routeId: 'route', startTime: 0, count: 1, interval: 1 },
    ] }, [buildBattleSquadMember(charger, createDefaultOperatorGrowth(charger))]);
    const deployed = engine.deployOperator(charger.id, 1, 2, 'RIGHT')!;
    expect(engine.getSnapshot().cost).toBe(24);
    advance(engine, 3);
    expect(engine.getSnapshot().defeatedEnemies).toBe(1);
    expect(engine.getSnapshot().cost).toBe(25);
    expect(engine.retreatOperator(deployed.instanceId)).toBe(true);
    expect(engine.getSnapshot().cost).toBe(31);
  });

  it('retaliates against the actual projectile attacker and expires the enemy aura and defense stacks', () => {
    const buff = (id: string, effects: BuffDef['effects']): BuffDef => ({ id, label: id, duration: 1, color: '#fff', effects });
    const tank = operator('test-tank', {
      skills: [skill({ blockCountBonus: 1, enemyAura: buff('slow', { aspdBonus: -30, moveSpeedMultiplier: 0.6 }) }, 1.5)],
      talents: [
        { id: 'stack', name: 'Stack', description: '', unlockElite: 0, mechanic: {
          kind: 'hit-defense-stack', hitStackBuff: buff('shell', {}), maxStacks: 2, defPctPerStack: 0.1, resFlatPerStack: 5,
        } },
        { id: 'retaliate', name: 'Retaliate', description: '', unlockElite: 1, mechanic: {
          kind: 'retaliate-on-hit', retaliationBuff: { ...buff('burn', { dotPerSec: 60, dotDamageType: 'true' }), dotVisual: 'burn' },
        } },
      ],
      def: 100,
    });
    const engine = new BattleEngine({ ...stage, spawns: [...stage.spawns,
      { id: 'early', enemyId: 'enemy-caster', routeId: 'route', startTime: 0, count: 1, interval: 1 },
    ] }, [tank.id]);
    const deployed = engine.deployOperator(tank.id, 1, 2, 'RIGHT')!;
    expect(engine.activateSkill(deployed.instanceId)).toBe(true);
    advance(engine, 1);
    const caster = engine.getSnapshot().enemies[0];
    expect(caster.buffs.map(({ id }) => id)).toEqual(expect.arrayContaining(['skill-aura:slow', 'burn']));
    expect(caster.computedStats.aspd.final).toBe(70);
    expect(deployed.computedStats.blockCount.final).toBe(3);
    expect(deployed.computedStats.def.final).toBe(110);
    expect(deployed.computedStats.res.final).toBe(5);
    advance(engine, 1);
    expect(engine.getSnapshot().enemies[0].buffs).toHaveLength(0);
    expect(deployed.computedStats.blockCount.final).toBe(2);
    expect(deployed.buffs).toHaveLength(0);
  });

  it('applies SkillEffects.activationBuff once on activation alongside activationDisplacement without re-triggering on attacks', () => {
    const ambush = operator('test-cumin-ambush', {
      atk: 40,
      attackInterval: 0.5,
      range: [{ dx: 1, dy: 0 }, { dx: 2, dy: 0 }, { dx: 3, dy: 0 }],
      skills: [
        skill(
          {
            activationDisplacement: { kind: 'push', force: 1 },
            activationBuff: {
              id: 'buff-activation-bind',
              label: '伏击束缚',
              duration: 1.2,
              color: '#EA580C',
              effects: { bind: true },
            },
            damageTypeOverride: 'arts',
            onHitBuff: {
              id: 'buff-followup-burn',
              label: '余烬灼烧',
              duration: 2.0,
              color: '#DC2626',
              effects: { dotPerSec: 20, dotDamageType: 'arts' },
            },
          },
          6,
        ),
      ],
    });
    const customStage: StageDef = {
      ...stage,
      routes: [{ id: 'route', label: '', isAirRoute: false, waypoints: [{ x: 2, y: 2 }, { x: 6, y: 2 }] }],
      spawns: [{ id: 'target', enemyId: 'enemy-knight', routeId: 'route', startTime: 0, count: 1, interval: 1 }],
    };
    const engine = new BattleEngine(customStage, [ambush.id]);
    const deployed = engine.deployOperator(ambush.id, 1, 2, 'RIGHT')!;
    engine.step(0.05);
    engine.consumeEvents();

    expect(engine.activateSkill(deployed.instanceId)).toBe(true);
    const onActivateEvents = engine.consumeEvents();
    expect(onActivateEvents.some((event) => event.type === 'displacement')).toBe(true);
    expect(engine.getSnapshot().enemies[0].buffs.some((buff) => buff.id === 'buff-activation-bind')).toBe(true);

    // Advance past activationBuff's 1.2s duration while the 6s skill stays active; subsequent normal hits
    // continue dealing arts damage and refreshing hit-dot, without re-applying activationBuff.
    advance(engine, 1.5);
    const enemyAfter = engine.getSnapshot().enemies[0];
    const followEvents = engine.consumeEvents();
    expect(followEvents.some((event) => event.type === 'hit' && event.damageType === 'arts')).toBe(true);
    expect(enemyAfter.buffs.some((buff) => buff.id === 'buff-activation-bind')).toBe(false);
    expect(enemyAfter.buffs.some((buff) => buff.id === 'buff-followup-burn')).toBe(true);
  });

  it('applies standalone SkillEffects.activationBuff without displacement and only triggers on activation', () => {
    const controller = operator('test-activation-buff-only', {
      atk: 20,
      attackInterval: 0.6,
      range: [{ dx: 1, dy: 0 }, { dx: 2, dy: 0 }],
      skills: [
        skill(
          {
            activationBuff: {
              id: 'buff-pulse-fragile',
              label: '震荡易伤',
              duration: 1.0,
              color: '#F59E0B',
              effects: { fragile: 0.25 },
            },
          },
          5,
        ),
      ],
    });
    const customStage: StageDef = {
      ...stage,
      routes: [{ id: 'route', label: '', isAirRoute: false, waypoints: [{ x: 2, y: 2 }, { x: 6, y: 2 }] }],
      spawns: [{ id: 'target', enemyId: 'enemy-knight', routeId: 'route', startTime: 0, count: 1, interval: 1 }],
    };
    const engine = new BattleEngine(customStage, [controller.id]);
    const deployed = engine.deployOperator(controller.id, 1, 2, 'RIGHT')!;
    engine.step(0.05);

    expect(engine.activateSkill(deployed.instanceId)).toBe(true);
    expect(engine.getSnapshot().enemies[0].buffs.some((buff) => buff.id === 'buff-pulse-fragile')).toBe(true);

    advance(engine, 1.4);
    expect(engine.getSnapshot().enemies[0].buffs.some((buff) => buff.id === 'buff-pulse-fragile')).toBe(false);
  });

  it('settles BuffEffect.hotPctPerSec every 0.5s alone and combined with hotPerSec, clamped to maxHp', () => {
    const selfHeal = operator('test-hot-pct', {
      maxHp: 2000,
      skills: [
        skill(
          {
            selfBuff: {
              id: 'buff-pct-hot',
              label: '百分比再生',
              duration: 3,
              color: '#10B981',
              effects: { hotPctPerSec: 0.03 },
            },
          },
          3,
        ),
        skill(
          {
            selfBuff: {
              id: 'buff-combined-hot',
              label: '复合再生',
              duration: 3,
              color: '#10B981',
              effects: { hotPerSec: 40, hotPctPerSec: 0.03 },
            },
          },
          3,
        ),
      ],
    });

    const member1 = buildBattleSquadMember(selfHeal, {
      ...createDefaultOperatorGrowth(selfHeal),
      equippedSkillIndices: [0],
    });
    const engine1 = new BattleEngine(stage, [member1]);
    const op1 = engine1.deployOperator(selfHeal.id, 1, 2, 'RIGHT')!;
    op1.hp = 1000;
    expect(engine1.activateSkill(op1.instanceId, 0)).toBe(true);
    engine1.consumeEvents();
    for (let step = 0; step < 32; step++) engine1.step(0.03125);
    const heals1 = engine1.consumeEvents().flatMap((e) =>
      e.type === 'hit' && e.damageType === 'heal' ? [e.amount] : [],
    );
    expect(heals1).toEqual([30, 30]);
    expect(op1.hp).toBe(1060);

    // Clamps to maxHp and stops emitting heal ticks at full HP
    op1.hp = 1990;
    for (let step = 0; step < 32; step++) engine1.step(0.03125);
    expect(op1.hp).toBe(2000);
    const clampedHeals = engine1.consumeEvents().filter((e) => e.type === 'hit' && e.damageType === 'heal');
    expect(clampedHeals).toHaveLength(1);

    // Combines flat hotPerSec + hotPctPerSec into a single 0.5s heal tick (20 + 30 = 50)
    const member2 = buildBattleSquadMember(selfHeal, {
      ...createDefaultOperatorGrowth(selfHeal),
      elite: 1,
      equippedSkillIndices: [1],
    });
    const engine2 = new BattleEngine(stage, [member2]);
    const op2 = engine2.deployOperator(selfHeal.id, 1, 2, 'RIGHT')!;
    op2.hp = 1000;
    expect(engine2.activateSkill(op2.instanceId, 0)).toBe(true);
    engine2.consumeEvents();
    for (let step = 0; step < 16; step++) engine2.step(0.03125);
    const heals2 = engine2.consumeEvents().flatMap((e) =>
      e.type === 'hit' && e.damageType === 'heal' ? [e.amount] : [],
    );
    expect(heals2).toEqual([50]);
    expect(op2.hp).toBe(1050);
  });
});
