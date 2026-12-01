import { describe, expect, it } from 'vitest';
import { ENEMY_MAP } from '../../data/enemies';
import { OPERATOR_MAP } from '../../data/operators';
import { computeEnemyStats, computeOperatorStats, computeStatDetail, type StatModifier } from '../StatPipeline';

describe('StatPipeline (3-stage formula & target scoping)', () => {
  it('keeps the effective enemy weight within tiers 1 to 4, including older definitions', () => {
    const enemy = ENEMY_MAP['enemy-toffee-golem'];
    const lighter: StatModifier = { id: 'light', stat: 'weight', sourceKind: 'buff', sourceLabel: '失重', flat: -1, targetSide: 'enemy' };
    expect(computeEnemyStats({ ...enemy, weight: 0 }, [lighter]).weight.final).toBe(1);
    expect(computeEnemyStats({ ...enemy, weight: 7 }, [lighter]).weight.final).toBe(3);
    expect(computeEnemyStats(enemy, [{ ...lighter, flat: 3 }]).weight.final).toBe(4);
  });

  it('computes Final = (Base + Flat) * (1 + AdditivePct) * IndependentMultiplier', () => {
    const mods: StatModifier[] = [
      { id: 'm1', stat: 'atk', sourceKind: 'rental', sourceLabel: '信赖加成', flat: 50 },
      { id: 'm2', stat: 'atk', sourceKind: 'terrain', sourceLabel: '糖霜加攻格', additivePct: 0.2 },
      { id: 'm3', stat: 'atk', sourceKind: 'aura', sourceLabel: '全队鼓舞', additivePct: 0.1 },
      { id: 'm4', stat: 'atk', sourceKind: 'skill', sourceLabel: '焦糖冲锋号', multiplier: 1.25 },
    ];

    // (400 + 50) * (1 + 0.20 + 0.10) * 1.25 = 450 * 1.3 * 1.25 = 731.25 -> 731
    const res = computeStatDetail('atk', 400, mods);
    expect(res.final).toBe(731);
    expect(res.flatTotal).toBe(50);
    expect(res.additivePctTotal).toBeCloseTo(0.3, 5);
    expect(res.multiplierTotal).toBeCloseTo(1.25, 5);
    expect(res.tone).toBe('buff');
    expect(res.sources).toHaveLength(4);
  });

  it('assigns buff/debuff tone inversely for redeployTime and cost', () => {
    const fasterRedeploy = computeStatDetail('redeployTime', 18, [
      { id: 't1', stat: 'redeployTime', sourceKind: 'talent', sourceLabel: '全队减再部署', additivePct: -0.1 },
    ]);
    expect(fasterRedeploy.final).toBe(16.2);
    expect(fasterRedeploy.tone).toBe('buff');

    const slowerRedeploy = computeStatDetail('redeployTime', 18, [
      { id: 's1', stat: 'redeployTime', sourceKind: 'stage', sourceLabel: '突袭再部署延长', additivePct: 0.5 },
    ]);
    expect(slowerRedeploy.final).toBe(27);
    expect(slowerRedeploy.tone).toBe('debuff');

    const cheaperCost = computeStatDetail('cost', 10, [
      { id: 'c1', stat: 'cost', sourceKind: 'relic', sourceLabel: '甜点优惠券', flat: -2 },
    ]);
    expect(cheaperCost.final).toBe(8);
    expect(cheaperCost.tone).toBe('buff');
  });

  it('filters operator modifiers by role/id and prevents operator buffs from leaking to enemies', () => {
    const croissant = OPERATOR_MAP['op-croissant'];
    const macaron = OPERATOR_MAP['op-macaron'];
    const gingerbread = ENEMY_MAP['enemy-gingerbread'];

    const mods: StatModifier[] = [
      {
        id: 'vanguard-atk',
        stat: 'atk',
        sourceKind: 'relic',
        sourceLabel: '先锋旗帜',
        additivePct: 0.2,
        targetFilter: { roles: ['vanguard'] },
      },
      {
        id: 'enemy-speed',
        stat: 'moveSpeed',
        sourceKind: 'stage',
        sourceLabel: '急行军词条',
        targetSide: 'enemy',
        additivePct: 0.5,
      },
    ];

    const cStats = computeOperatorStats(croissant, mods);
    const mStats = computeOperatorStats(macaron, mods);
    const eStats = computeEnemyStats(gingerbread, mods);

    expect(cStats.atk.final).toBe(Math.round(croissant.atk * 1.2));
    expect(cStats.atk.tone).toBe('buff');
    expect(mStats.atk.final).toBe(macaron.atk);
    expect(mStats.atk.tone).toBe('neutral');

    // Operator relic did not apply to enemy; enemy modifier did apply
    expect(eStats.atk.final).toBe(gingerbread.atk);
    expect(eStats.moveSpeed.final).toBeCloseTo(gingerbread.moveSpeed * 1.5, 2);
    expect(eStats.moveSpeed.tone).toBe('buff');
  });
});
