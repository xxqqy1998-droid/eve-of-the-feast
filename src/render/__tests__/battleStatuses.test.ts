import { describe, expect, it } from 'vitest';
import type { BuffInstance } from '../../core/types';
import { collectBattleStatuses, getBattleStatusTint, getFullBattleStack } from '../battleStatuses';

function buff(effects: BuffInstance['effects'], state: Partial<BuffInstance> = {}): BuffInstance {
  return {
    id: 'test-status', label: '测试状态', color: '#D97706', duration: 4, remaining: 4, tickTimer: 0.5,
    effects, ...state,
  };
}

describe('battlefield status indicators', () => {
  it('groups sources while keeping separate effects from a compound debuff', () => {
    const statuses = collectBattleStatuses({
      shield: 0,
      buffs: [
        buff({ stun: true, moveSpeedMultiplier: 0.8 }),
        buff({ moveSpeedMultiplier: 0.5 }, { label: '薄荷减速', remaining: 2 }),
        buff({ shieldAmount: 100 }, { shieldRemaining: 0 }),
        buff({ artsFragile: 0.1 }, { remaining: 0 }),
      ],
    });
    expect(statuses.map(({ kind }) => kind)).toEqual(['stun', 'slow']);
    expect(statuses[1].sources.map(({ label, remaining }) => [label, remaining]))
      .toEqual([['测试状态', 4], ['薄荷减速', 2]]);
  });

  it('distinguishes tagged poison and burn from other damage, and clears tint on expiry', () => {
    const poison = buff({ dotPerSec: 10 }, { dotVisual: 'poison' });
    const burn = buff({ dotPerSec: 15 }, { dotVisual: 'burn' });
    const dot = buff({ dotPerSec: 5 });
    const statuses = collectBattleStatuses({ shield: 0, buffs: [poison, dot, burn] });
    expect(statuses.map(({ kind }) => kind)).toEqual(['burn', 'poison', 'dot']);
    expect(getBattleStatusTint(statuses)).toBe(getBattleStatusTint(collectBattleStatuses({ shield: 0, buffs: [burn] })));
    expect(getBattleStatusTint(collectBattleStatuses({ shield: 0, buffs: [poison] }))).not.toBe(0xffffff);
    expect(getBattleStatusTint(collectBattleStatuses({
      shield: 0, buffs: [{ ...poison, remaining: 0 }, dot],
    }))).toBe(0xffffff);
  });

  it('displays freeze separately from stun and removes the ice tint on expiry', () => {
    const frozen = buff({ freeze: { physicalFragile: 0.25 } }, { label: '霜封冻结' });
    const statuses = collectBattleStatuses({ shield: 0, buffs: [frozen, buff({ stun: true })] });
    expect(statuses.map(({ kind }) => kind)).toEqual(['freeze', 'stun']);
    expect(getBattleStatusTint(statuses)).not.toBe(0xffffff);
    expect(getBattleStatusTint(collectBattleStatuses({
      shield: 0, buffs: [{ ...frozen, remaining: 0 }],
    }))).toBe(0xffffff);
  });

  it('shows a full stack only at the current cap and keeps independent shield status', () => {
    const stack = buff({ aspdBonus: 10, atkPct: 0.2 }, {
      id: 'buff-talent-cayenne-heat',
      stacks: { count: 8, max: 10 },
    });
    const partial = collectBattleStatuses({ shield: 25, buffs: [stack] });
    expect(partial.map(({ kind }) => kind)).toEqual(['stack', 'shield']);
    expect(getFullBattleStack(partial)).toBeUndefined();
    const full = collectBattleStatuses({ shield: 0, buffs: [{ ...stack, stacks: { count: 10, max: 10 } }] });
    expect(getFullBattleStack(full)?.stacks).toEqual({ count: 10, max: 10 });
    expect(getFullBattleStack(full, 'buff-talent-cayenne-heat')).toBeDefined();
    expect(getFullBattleStack(full, 'buff-talent-macaron-focus')).toBeUndefined();
  });
});
