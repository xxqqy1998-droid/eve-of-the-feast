import { describe, expect, it } from 'vitest';
import { getEnemyCodexImage } from '../../assets/enemyCodexArt';
import { BattleEngine } from '../../core/BattleEngine';
import { COMBAT_CODEX, describeBuffEffects, getCodexEnemyStats, matchesCodexEntry } from '../combatCodex';

describe('combat codex', () => {
  it('provides a standalone image for every built-in enemy', () => {
    for (const entry of COMBAT_CODEX) {
      if (entry.kind === 'enemy') {
        expect(getEnemyCodexImage(entry.unit.id)?.split('?')[0]).toMatch(/\.webp$/);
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
    expect(describeBuffEffects(canele.unit.onHitBuff!.effects)).toEqual(['攻速 -25']);

    const cayenne = COMBAT_CODEX.find((entry) => entry.unit.id === 'op-cayenne');
    expect(cayenne?.kind).toBe('operator');
    if (cayenne?.kind !== 'operator') throw new Error('Missing Cayenne');
    expect(matchesCodexEntry(cayenne, `主刀手 ${cayenne.unit.skills[2].name}`)).toBe(true);
  });

  it.each([
    ['enemy-boss-ringpull', '1-5-CM', { hp: 8580, atk: 326, def: 190 }],
    ['enemy-boss-canele', '1-10-CM', { hp: 15525, atk: 462, def: 572 }],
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
