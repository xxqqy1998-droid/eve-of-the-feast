import { describe, expect, it } from 'vitest';
import { hasPortraitLoader, hasRigLoader } from '../../assets/characterAssets';
import { getGachaBannerArt, getGachaBannerPoster } from '../../assets/uiAssets';
import { getArchetype } from '../../data/archetypes';
import { CHAPTER2_OPERATOR_MAP, CHAPTER2_OPERATORS } from '../../data/chapter2Operators';
import { DEFAULT_BANNERS, computeBannerOdds, rollGacha } from '../../data/gacha';
import { MODULE_MAP, getModulesForOperator } from '../../data/operatorModules';
import { OPERATOR_MAP, OPERATORS } from '../../data/operators';
import { buildBattleSquadMember, createDefaultOperatorGrowth } from '../../data/progression';
import { createDefaultSaveData } from '../../data/saveStore';
import { formatSkillDescription } from '../../data/skillDescription';
import { DELIVERED_RIG_IDS } from '../../data/starterOperatorProfiles';
import type { StageDef } from '../../data/types';
import { DELIVERED_RIG_DEFS } from '../../render/rig/deliveredRigData';
import { getRigDef } from '../../render/rig/rigRegistry';
import { getBannerThemeMeta } from '../../ui/gachaVisuals';
import { BattleEngine } from '../BattleEngine';
import { getSkillAuraRange, getSkillRangeOverride } from '../gridUtils';

function makeStage(overrides: Partial<StageDef> = {}): StageDef {
  return {
    id: 'test-ch2-ops',
    code: 'T-CH2',
    name: 'Chapter 2 Ops Test',
    subtitle: '',
    description: '',
    cols: 8,
    rows: 3,
    initialCost: 99,
    maxCost: 99,
    costRegenPerSec: 0,
    initialLife: 10,
    tiles: [
      ['ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground'],
      ['spawn', 'ground', 'high', 'ground', 'ground', 'ground', 'ground', 'goal'],
      ['ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground'],
    ],
    routes: [
      { id: 'r1', label: '', isAirRoute: false, waypoints: [{ x: 0, y: 1 }, { x: 7, y: 1 }] },
    ],
    spawns: [
      { id: 'keep-alive', enemyId: 'enemy-can-biscuit', routeId: 'r1', startTime: 300, count: 1, interval: 1 },
    ],
    ...overrides,
  };
}

function advance(engine: BattleEngine, seconds: number, dt = 0.05) {
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) engine.step(dt);
}

function buildMember(opId: string, opts: { elite?: 0 | 1 | 2; skillIndex?: number; moduleId?: string; moduleLevel?: 0 | 1 | 2 | 3 } = {}) {
  const def = OPERATOR_MAP[opId];
  const base = createDefaultOperatorGrowth(def);
  const elite = opts.elite ?? (def.eliteMax ?? 2);
  const growth = {
    ...base,
    elite,
    level: elite === 2 ? 60 : elite === 1 ? 40 : 20,
    equippedSkillIndices: [opts.skillIndex ?? 0],
    moduleId: opts.moduleId,
    moduleLevel: opts.moduleLevel ?? 0,
  };
  return buildBattleSquadMember(def, growth);
}

describe('Chapter 2 Five Operators Data, Battle & Rig Integration', () => {
  it('registers all 5 Chapter 2 operators, 6 modules, rigs, differentiated skill animations, and diegetic descriptions', () => {
    expect(CHAPTER2_OPERATORS.map((op) => op.id)).toEqual([
      'op-anise',
      'op-ginger',
      'op-cassia',
      'op-cumin',
      'op-misha',
    ]);
    for (const op of CHAPTER2_OPERATORS) {
      expect(OPERATOR_MAP[op.id]).toBe(op);
      expect(op.visual.portraitId).toBeTruthy();
      expect(op.visual.avatarUrl).toBeTruthy();
      expect(op.visual.rigId).toBeTruthy();
      const rigId = op.visual.rigId!;
      expect(DELIVERED_RIG_IDS).toContain(rigId);
      expect(hasPortraitLoader(op.visual.portraitId)).toBe(true);
      expect(hasRigLoader(rigId)).toBe(true);
      expect(Object.hasOwn(DELIVERED_RIG_DEFS, rigId)).toBe(true);
      const rigDef = getRigDef(rigId);
      expect(rigDef).toBeTruthy();

      const skillAnimNames = op.skills.map((skill) => {
        const anim = rigDef.skillAnimations?.[skill.id];
        return anim?.attack ?? anim?.activation;
      });
      for (const animClip of skillAnimNames) {
        expect(animClip, `${op.id} missing distinct skill animation clip`).toBeTruthy();
        expect(rigDef.clips[animClip!]).toBeTruthy();
      }
      expect(new Set(skillAnimNames).size).toBe(op.skills.length);

      for (const skill of op.skills) {
        const text = formatSkillDescription(skill);
        expect(text).not.toMatch(/\{\{.*\}\}/);
        expect(text).not.toMatch(/塔防|DP|Buff|CD|SP|卡池/i);
      }

      const voiceEntries = Object.values(op.voiceLines ?? {}).filter(Boolean);
      expect(voiceEntries.length).toBeGreaterThanOrEqual(7);
      for (const line of voiceEntries) {
        expect(line!.audioUrls?.zh).toBeTruthy();
        expect(line!.audioUrls?.ja).toBeTruthy();
      }
    }

    expect(getModulesForOperator('op-anise').map((m) => m.code)).toEqual(['ANS-X', 'ANS-Y']);
    expect(getModulesForOperator('op-ginger').map((m) => m.code)).toEqual(['GNG-X', 'GNG-Y']);
    expect(getModulesForOperator('op-cassia').map((m) => m.code)).toEqual(['CAS-X']);
    expect(getModulesForOperator('op-cumin').map((m) => m.code)).toEqual(['CMN-X']);
    expect(getModulesForOperator('op-misha')).toHaveLength(0);
    expect(CHAPTER2_OPERATOR_MAP['op-misha'].eliteMax).toBe(1);
    expect(MODULE_MAP['mod-anise-lid']).toBeTruthy();
  });

  it('Anise stacks defense on hit, retaliates with burn, and raises block to 4 on S3', () => {
    const anise = buildMember('op-anise', { elite: 2, skillIndex: 2, moduleId: 'mod-anise-lid', moduleLevel: 3 });
    const engine = new BattleEngine(
      makeStage({
        spawns: [{ id: 's1', enemyId: 'enemy-caster', routeId: 'r1', startTime: 0, count: 1, interval: 1 }],
      }),
      [anise],
    );
    const deployed = engine.deployOperator('op-anise', 3, 1, 'RIGHT')!;
    expect(deployed.computedStats.blockCount.final).toBe(3);

    advance(engine, 2.5);
    const caster = engine.getSnapshot().enemies[0];
    expect(caster.buffs.some((b) => b.id === 'buff-anise-rebound-burn')).toBe(true);
    expect(deployed.buffs.some((b) => b.id === 'buff-anise-pot-heat')).toBe(true);

    deployed.skills[0].sp = deployed.skills[0].def.maxSp;
    expect(engine.activateSkill(deployed.instanceId)).toBe(true);
    expect(deployed.computedStats.blockCount.final).toBe(4);
    expect(deployed.shield).toBeGreaterThanOrEqual(1400);
  });

  it('Anise gains her S1 shield only when the charged strike is launched, with the equipped module bonus', () => {
    const member = buildMember('op-anise', { skillIndex: 0, moduleId: 'mod-anise-lid', moduleLevel: 3 });
    let allowAttack = false;
    const engine = new BattleEngine(makeStage({
      spawns: [{ id: 's1', enemyId: 'enemy-gingerbread', routeId: 'r1', startTime: 0, count: 1, interval: 1 }],
    }), [member], {
      externalHooks: [{
        id: 'test-anise-shield',
        onBeforeAttack: (ctx) => { if (!allowAttack) ctx.cancel = true; },
        onTakeDamage: (ctx) => { if (ctx.side === 'operator') ctx.cancel = true; },
      }],
    });
    const anise = engine.deployOperator('op-anise', 1, 1, 'LEFT')!;
    engine.healAndChargeAllOperators();
    const expectedShield = anise.skills[0].def.effects.instantShield!;
    expect(expectedShield).toBe(560);
    expect(formatSkillDescription(anise.skills[0].def)).toContain('560 点炽铜护盾');
    advance(engine, 3);
    expect(anise.shield).toBe(0);
    allowAttack = true;
    advance(engine, 1.25);
    expect(anise.shield).toBe(expectedShield);
  });

  it('Ginger heals 3 allies natively via medic-aoe and applies Sweet Dew damage reduction + S3 aura', () => {
    const template = getArchetype('medic-aoe')!;
    expect(template.defaultMaxTargets).toBe(3);
    const ginger = buildMember('op-ginger', { elite: 2, skillIndex: 2 });
    const allyA = buildMember('op-anise', { elite: 0 });
    const allyB = buildMember('op-cassia', { elite: 0 });
    const allyC = buildMember('op-cumin', { elite: 0 });
    const engine = new BattleEngine(makeStage(), [ginger, allyA, allyB, allyC]);

    const medic = engine.deployOperator('op-ginger', 2, 1, 'RIGHT')!;
    const a = engine.deployOperator('op-anise', 1, 1, 'RIGHT')!;
    const b = engine.deployOperator('op-cassia', 3, 1, 'RIGHT')!;
    const c = engine.deployOperator('op-cumin', 4, 1, 'RIGHT')!;
    a.hp = 500;
    b.hp = 500;
    c.hp = 500;

    advance(engine, 1.0);
    expect(a.hp).toBeGreaterThan(500);
    expect(b.hp).toBeGreaterThan(500);
    expect(c.hp).toBeGreaterThan(500);
    expect(a.buffs.some((buff) => buff.id === 'buff-ginger-nectar')).toBe(true);

    medic.skills[0].sp = medic.skills[0].def.maxSp;
    expect(engine.activateSkill(medic.instanceId)).toBe(true);
    advance(engine, 0.2);
    expect(a.buffs.some((buff) => buff.id === 'skill-aura:buff-ginger-sanctuary')).toBe(true);
  });

  it('Cassia drops block to 0 and generates 14/18 whole cost + S2 ally aura', () => {
    const cassiaS1 = buildMember('op-cassia', { elite: 2, skillIndex: 0 });
    const e1 = new BattleEngine(makeStage({ initialCost: 20 }), [cassiaS1]);
    const c1 = e1.deployOperator('op-cassia', 1, 1, 'RIGHT')!;
    const costAfterDeploy1 = e1.getSnapshot().cost;
    c1.skills[0].sp = c1.skills[0].def.maxSp;
    expect(e1.activateSkill(c1.instanceId)).toBe(true);
    expect(e1.getSnapshot().operators[0].computedStats.blockCount.final).toBe(0);
    advance(e1, 10.1);
    expect(e1.getSnapshot().cost).toBe(costAfterDeploy1 + 14);
    expect(e1.getSnapshot().operators[0].computedStats.blockCount.final).toBe(1);

    const cassiaS2 = buildMember('op-cassia', { elite: 2, skillIndex: 1 });
    const ally = buildMember('op-misha', { elite: 0 });
    const e2 = new BattleEngine(makeStage({ initialCost: 30 }), [cassiaS2, ally]);
    const c2 = e2.deployOperator('op-cassia', 1, 1, 'RIGHT')!;
    const m = e2.deployOperator('op-misha', 1, 0, 'RIGHT')!;
    expect(getSkillRangeOverride(c2.skills[0].def)).toBeUndefined();
    expect(getSkillAuraRange(c2.skills[0].def)).toHaveLength(8);
    const costAfterDeploy2 = e2.getSnapshot().cost;
    c2.skills[0].sp = c2.skills[0].def.maxSp;
    expect(e2.activateSkill(c2.instanceId)).toBe(true);
    expect(m.computedStats.aspd.final).toBeGreaterThan(100);
    expect(c2.buffs.some((buff) => buff.id === 'skill-aura:buff-cassia-night-rally')).toBe(false);
    advance(e2, 15.1);
    expect(e2.getSnapshot().cost).toBe(costAfterDeploy2 + 18);
  });

  it('Misha earns kill cost and refunds 100% deployment cost on manual retreat', () => {
    const misha = buildMember('op-misha', { elite: 1, skillIndex: 0 });
    const engine = new BattleEngine(
      makeStage({
        initialCost: 20,
        spawns: [{ id: 'g1', enemyId: 'enemy-gingerbread', routeId: 'r1', startTime: 0, count: 1, interval: 1 }],
      }),
      [misha],
    );
    const deployed = engine.deployOperator('op-misha', 1, 1, 'RIGHT')!;
    const afterDeploy = engine.getSnapshot().cost;
    const paidCost = 20 - afterDeploy;
    expect(paidCost).toBeGreaterThan(0);

    advance(engine, 4);
    expect(engine.getSnapshot().defeatedEnemies).toBe(1);
    expect(engine.getSnapshot().cost).toBe(afterDeploy + 1);

    expect(engine.retreatOperator(deployed.instanceId)).toBe(true);
    expect(engine.getSnapshot().cost).toBe(afterDeploy + 1 + paidCost);
  });

  it('Cumin fast-redeploys and triggers S1 dodge flurry & S2 spice push+bind ambush', () => {
    const cumin = buildMember('op-cumin', { elite: 2, skillIndex: 1, moduleId: 'mod-cumin-express-pack', moduleLevel: 3 });
    const engine = new BattleEngine(
      makeStage({
        initialCost: 20,
        spawns: [{ id: 'g1', enemyId: 'enemy-can-biscuit', routeId: 'r1', startTime: 0, count: 1, interval: 1 }],
      }),
      [cumin],
    );
    const deployed = engine.deployOperator('op-cumin', 1, 1, 'RIGHT')!;
    expect(deployed.computedStats.redeployTime.final).toBeLessThan(15);
    expect(deployed.computedStats.retreatRefundRate.final).toBe(0.75);
    advance(engine, 1.8);
    const enemy = engine.getSnapshot().enemies[0];
    expect(enemy).toBeTruthy();
    expect(deployed.skills[0].isActive).toBe(true);
    expect(enemy.buffs.some((b) => b.id === 'buff-cumin-spice-bind')).toBe(true);
    expect(engine.retreatOperator(deployed.instanceId)).toBe(true);
  });

  it('registers banner-scorchspire-up with dual ★3 rate-up, poster art, and 5 featured operators', () => {
    const banner = DEFAULT_BANNERS.find((b) => b.id === 'banner-scorchspire-up')!;
    expect(banner).toBeTruthy();
    expect(banner.featuredRarity3Ids).toEqual(['op-anise', 'op-ginger']);
    expect(banner.featuredRarity2Ids).toEqual(['op-cassia', 'op-cumin']);
    expect(banner.rateUpOperatorIds).toEqual(['op-anise', 'op-ginger', 'op-cassia', 'op-cumin', 'op-misha']);
    expect(getGachaBannerPoster(banner.id, banner.bannerPoster)).toBeTruthy();
    expect(getGachaBannerArt(banner.id, banner.bannerPoster)).toBeTruthy();
    expect(getBannerThemeMeta(banner).artTitle).toBe('炽焰甘露 · 双味契约');

    const save = { ...createDefaultSaveData(), unlockedBannerIds: [...createDefaultSaveData().unlockedBannerIds, banner.id] };
    const odds = computeBannerOdds(banner, OPERATORS, save.bannerStates[banner.id]);
    const upOps = odds.operatorOdds.filter((o) => o.isRateUp).map((o) => o.operator.id);
    expect(upOps).toEqual(expect.arrayContaining(['op-anise', 'op-ginger', 'op-cassia', 'op-cumin', 'op-misha']));

    const res = rollGacha({ banner, save: { ...save, progressionTokens: 5000 }, count: 10, rng: () => 0.5 });
    expect(res.ok).toBe(true);
  });
});
