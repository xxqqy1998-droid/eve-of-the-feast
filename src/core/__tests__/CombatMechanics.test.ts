import { describe, expect, it } from 'vitest';
import {
  absorbDamageWithShield,
  calculateMitigatedDamage,
  canUnitAttack,
  canUnitBlock,
  canUnitCastSkill,
  canUnitMove,
  combineDodgeChances,
  filterBuffForImmunities,
  getEnemyBlockConsume,
  getMaxFragileFromBuffs,
  getMaxPhysicalFragileFromBuffs,
  isEnemyBlockable,
  isUnitTargetableByControlState,
  mergePenetration,
  shouldDodgeAttack,
} from '../CombatMechanics';
import type { BuffDef } from '../../data/types';
import type { BuffInstance } from '../types';

function makeBuff(effects: BuffDef['effects'], id = 'b1'): BuffInstance {
  return {
    id,
    label: id,
    color: '#fff',
    duration: 5,
    remaining: 5,
    tickTimer: 0.5,
    effects,
  };
}

describe('CombatMechanics (Module A-4)', () => {
  it('computes physical/arts penetration, true damage bypass, and fragile multipliers', () => {
    // True damage ignores massive DEF & RES
    expect(
      calculateMitigatedDamage({
        atk: 450,
        damageType: 'true',
        targetDef: 2000,
        targetRes: 95,
      }),
    ).toBe(450);

    // Physical with 40% defPenPct + 100 flat pen on 1000 DEF: effDef = 1000*0.6 - 100 = 500
    expect(
      calculateMitigatedDamage({
        atk: 800,
        damageType: 'physical',
        targetDef: 1000,
        targetRes: 0,
        penetration: { defPenPct: 0.4, defPenFlat: 100 },
      }),
    ).toBe(300);

    // Arts with 50% resPenPct + 10 flat pen on 80 RES: effRes = 80*0.5 - 10 = 30 -> 70% damage
    expect(
      calculateMitigatedDamage({
        atk: 1000,
        damageType: 'arts',
        targetDef: 0,
        targetRes: 80,
        penetration: { resPenPct: 0.5, resPenFlat: 10 },
      }),
    ).toBe(700);

    // Fragile amplifies physical, arts, and true damage uniformly
    const buffs = [makeBuff({ fragile: 0.15 }, 'f1'), makeBuff({ fragile: 0.3 }, 'f2')];
    const maxFragile = getMaxFragileFromBuffs(buffs);
    expect(maxFragile).toBe(0.3);
    expect(
      calculateMitigatedDamage({
        atk: 500,
        damageType: 'true',
        targetDef: 999,
        targetRes: 99,
        fragile: maxFragile,
      }),
    ).toBe(650);

    // Merge penetration clamps percentage sum to 1.0
    expect(
      mergePenetration({ defPenPct: 0.7, defPenFlat: 50 }, { defPenPct: 0.6, resPenFlat: 20 }),
    ).toEqual({
      defPenFlat: 50,
      defPenPct: 1,
      resPenFlat: 20,
      resPenPct: 0,
    });
  });

  it('evaluates deterministic dodge checks and ensures true/heal bypass dodge', () => {
    expect(shouldDodgeAttack('physical', 0.35, () => 0.1)).toBe(true);
    expect(shouldDodgeAttack('physical', 0.35, () => 0.5)).toBe(false);
    expect(shouldDodgeAttack('arts', 0.4, () => 0.39)).toBe(true);
    expect(shouldDodgeAttack('true', 1.0, () => 0.0)).toBe(false);
    expect(shouldDodgeAttack('heal', 1.0, () => 0.0)).toBe(false);

    const stacked = combineDodgeChances(0.5, 0.5, [makeBuff({ physicalDodge: 0.5 })], 'physical');
    expect(stacked).toBeCloseTo(0.875, 5);
  });

  it('absorbs incoming damage through timed buff shields before baseShield and HP', () => {
    const res1 = absorbDamageWithShield(350, 500, [200, 100]);
    expect(res1).toEqual({
      shieldAbsorbed: 350,
      hpDamage: 0,
      nextBaseShield: 450,
      buffDeltas: [0, 0],
    });

    const res2 = absorbDamageWithShield(900, 500, [200]);
    expect(res2).toEqual({
      shieldAbsorbed: 700,
      hpDamage: 200,
      nextBaseShield: 0,
      buffDeltas: [0],
    });
  });

  it('selectively strips immune status flags while preserving vulnerable effects and haste', () => {
    const combinedBuff: BuffDef = {
      id: 'b-combo',
      label: '复合控制',
      duration: 3,
      color: '#38BDF8',
      effects: {
        stun: true,
        bind: true,
        moveSpeedMultiplier: 0.5,
        fragile: 0.25,
      },
    };

    const stripped = filterBuffForImmunities(combinedBuff, {
      immuneStun: true,
      immuneSlow: true,
    });
    expect(stripped.resisted).toEqual(['眩晕', '减速']);
    expect(stripped.filtered?.effects).toEqual({
      bind: true,
      fragile: 0.25,
    });

    const fullyImmune = filterBuffForImmunities(
      {
        id: 'b-stun-only',
        label: '纯眩晕',
        duration: 2,
        color: '#FBBF24',
        effects: { stun: true },
      },
      { immuneStun: true },
    );
    expect(fullyImmune.filtered).toBeNull();
    expect(fullyImmune.resisted).toEqual(['眩晕']);

    // Haste (>1 moveSpeedMultiplier) must not be stripped by immuneSlow
    const haste = filterBuffForImmunities(
      {
        id: 'b-haste',
        label: '加速',
        duration: 2,
        color: '#FACC15',
        effects: { moveSpeedMultiplier: 1.35 },
      },
      { immuneSlow: true },
    );
    expect(haste.resisted).toEqual([]);
    expect(haste.filtered?.effects.moveSpeedMultiplier).toBe(1.35);
  });

  it('enforces control state rules for bind, sleep, levitate, unblockable, and blockConsume', () => {
    const bound = [makeBuff({ bind: true })];
    expect(canUnitMove(bound)).toBe(false);
    expect(canUnitAttack(bound)).toBe(true);
    expect(canUnitBlock(bound)).toBe(true);
    expect(isUnitTargetableByControlState(bound)).toBe(true);
    expect(isEnemyBlockable({ def: { isFlying: false }, buffs: bound })).toBe(true);

    const sleeping = [makeBuff({ sleep: true })];
    expect(canUnitMove(sleeping)).toBe(false);
    expect(canUnitAttack(sleeping)).toBe(false);
    expect(canUnitBlock(sleeping)).toBe(false);
    expect(isUnitTargetableByControlState(sleeping)).toBe(false);
    expect(isEnemyBlockable({ def: { isFlying: false }, buffs: sleeping })).toBe(false);

    const levitated = [makeBuff({ levitate: true })];
    expect(canUnitMove(levitated)).toBe(false);
    expect(canUnitAttack(levitated)).toBe(false);
    expect(canUnitBlock(levitated)).toBe(false);
    expect(isUnitTargetableByControlState(levitated)).toBe(true);
    expect(isEnemyBlockable({ def: { isFlying: false }, buffs: levitated })).toBe(false);

    expect(isEnemyBlockable({ def: { isFlying: false, unblockable: true }, buffs: [] })).toBe(
      false,
    );
    expect(getEnemyBlockConsume({ blockConsume: 2 })).toBe(2);
    expect(getEnemyBlockConsume({})).toBe(1);
  });

  it('keeps blocking under freeze and separates freeze immunity from stun immunity', () => {
    const frozen = makeBuff({ freeze: { physicalFragile: 0.25 } });
    expect(canUnitBlock([frozen])).toBe(true);
    expect(isEnemyBlockable({ def: { isFlying: false }, buffs: [frozen] })).toBe(true);
    expect(canUnitMove([frozen])).toBe(false);
    expect(canUnitAttack([frozen])).toBe(false);
    expect(canUnitCastSkill([frozen])).toBe(false);

    const stunImmune = filterBuffForImmunities(frozen, { immuneStun: true });
    expect(stunImmune.filtered?.effects).toEqual(frozen.effects);
    const freezeImmune = filterBuffForImmunities(frozen, { immuneFreeze: true });
    expect(freezeImmune).toEqual({ filtered: null, resisted: ['冻结'] });
    const compound = makeBuff({ ...frozen.effects, stun: true, physicalFragile: 0.1 });
    expect(filterBuffForImmunities(compound, { immuneFreeze: true }).filtered?.effects)
      .toEqual({ stun: true, physicalFragile: 0.1 });
  });

  it('uses the strongest physical vulnerability and multiplies it by general vulnerability', () => {
    const buffs = [
      makeBuff({ freeze: { physicalFragile: 0.25 }, fragile: 0.2 }),
      makeBuff({ physicalFragile: 0.15 }),
    ];
    const physicalFragile = getMaxPhysicalFragileFromBuffs(buffs);
    expect(physicalFragile).toBe(0.25);
    const input = { atk: 200, targetDef: 100, targetRes: 50, fragile: 0.2, physicalFragile };
    expect(calculateMitigatedDamage({ ...input, damageType: 'physical' })).toBe(150);
    expect(calculateMitigatedDamage({ ...input, damageType: 'arts' })).toBe(120);
    expect(calculateMitigatedDamage({ ...input, damageType: 'true' })).toBe(240);
  });
});
