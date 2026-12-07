import { describe, expect, it } from 'vitest';
import { getEnemyCodexImage } from '../../assets/enemyCodexArt';
import { BattleEngine } from '../../core/BattleEngine';
import { COMBAT_CODEX, describeBuffEffects, getCodexEnemyStats, matchesCodexEntry } from '../combatCodex';
import { ARCHETYPES, BASE_CLASSES } from '../archetypes';
import { getProfessionReference } from '../professionReference';

describe('combat codex', () => {
  it('has design ranges for every official profession, branch and rarity without imposing them on operators', () => {
    for (const base of BASE_CLASSES) {
      for (const branch of [undefined, ...ARCHETYPES.filter((entry) => entry.baseClassId === base.id)]) {
        for (const rarity of [1, 2, 3] as const) {
          const reference = getProfessionReference(base.id, rarity, branch?.id)!;
          expect(reference.phases).toHaveLength(rarity === 1 ? 2 : 3);
          expect(reference.phases[0].max.hp[0]).toBeGreaterThan(0);
          expect(reference.samples.every((op) => op.role === base.id)).toBe(true);
        }
      }
    }
    const misha = getProfessionReference('vanguard', 1, 'vanguard-charger')!;
    expect(misha.estimated).toBe(false);
    expect(misha.phases[0].cap).toEqual([30, 30]);
    expect(misha.phases[1].cost).toEqual([7, 7]);
    const ginger = getProfessionReference('medic', 2, 'medic-aoe')!;
    expect(ginger.estimated).toBe(true);
    expect(ginger.sampleRarity).toBe(3);
    expect(ginger.phases[2].cap).toEqual([70, 70]);
  });
  it('provides a standalone image for every built-in enemy', () => {
    for (const entry of COMBAT_CODEX) {
      if (entry.kind === 'enemy') {
        expect(getEnemyCodexImage(entry.unit.id)?.split('?')[0]).toMatch(
          new RegExp(`/${entry.unit.id}\\.webp$`),
        );
      }
    }
  });

  it('finds built-in units by name, skill, and stage and records later annihilation appearances', () => {
    const canele = COMBAT_CODEX.find((entry) => entry.unit.id === 'enemy-boss-canele');
    expect(canele?.kind).toBe('enemy');
    if (canele?.kind !== 'enemy') throw new Error('Missing Canele');
    expect(matchesCodexEntry(canele, '卡娜蕾 １-１０')).toBe(true);
    expect(matchesCodexEntry(canele, '低温保鲜域')).toBe(true);
    expect(matchesCodexEntry(canele, '可颂')).toBe(false);
    expect(canele.appearances.some(({ inLaterWaves }) => inLaterWaves)).toBe(true);
    // 普攻命中改为「脆化冻伤」（减益是攻速的活已经交给常驻领域了）
    expect(describeBuffEffects(canele.unit.onHitBuff!.effects)).toEqual(['受到伤害 +8%']);

    const cayenne = COMBAT_CODEX.find((entry) => entry.unit.id === 'op-cayenne');
    expect(cayenne?.kind).toBe('operator');
    if (cayenne?.kind !== 'operator') throw new Error('Missing Cayenne');
    expect(matchesCodexEntry(cayenne, `主刀手 ${cayenne.unit.skills[2].name}`)).toBe(true);
    expect(describeBuffEffects({ hotPctPerSec: 0.03 })).toEqual(['每秒恢复 3% 最大生命']);
    expect(describeBuffEffects({ hotPctPerSec: 0.0426 })).toEqual(['每秒恢复 4.26% 最大生命']);
  });

  it.each([
    // 突袭数值 = 基础值 × 关卡 challengeRule 的乘区（见 chapter1Enemies.ts）
    ['enemy-boss-ringpull', '1-5-CM', { hp: 11872, atk: 562, def: 240 }],
    ['enemy-boss-canele', '1-10-CM', { hp: 17250, atk: 495, def: 660 }],
  ])('matches the actual deployed boss stats for %s in %s', (id, stageCode, expected) => {
    const entry = COMBAT_CODEX.find((item) => item.unit.id === id);
    if (entry?.kind !== 'enemy') throw new Error(`Missing enemy ${id}`);
    const appearance = entry.appearances.find(({ stage }) => stage.code === stageCode);
    if (!appearance) throw new Error(`Missing stage ${stageCode}`);
    const stage = appearance.stage;
    const codex = getCodexEnemyStats(entry.unit, stage);
    expect({ hp: codex.maxHp.final, atk: codex.atk.final, def: codex.def.final }).toEqual(expected);
    const battle = new BattleEngine(stage, []);
    battle.setInvincibleLife(true);
    for (let step = 0; step < 740; step++) battle.step(0.05);
    const boss = battle.getSnapshot().enemies.find((enemy) => enemy.def.id === id);
    expect(boss?.computedStats).toEqual(codex);
    expect(boss?.shield).toEqual(entry.unit.initialShield ?? 0);
  });
});
