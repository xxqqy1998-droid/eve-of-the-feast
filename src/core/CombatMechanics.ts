import type { BuffDef, DamageType, EnemyDef } from '../data/types';
import type { BuffInstance } from './types';

export interface UnitImmunityFlags {
  immuneStun?: boolean;
  immuneFreeze?: boolean;
  immuneBind?: boolean;
  immuneSleep?: boolean;
  immuneSlow?: boolean;
  immuneLevitate?: boolean;
}

export interface PenetrationSpec {
  defPenFlat?: number;
  defPenPct?: number;
  resPenFlat?: number;
  resPenPct?: number;
}

export interface DamageCalculationInput {
  atk: number;
  damageType: Exclude<DamageType, 'heal'>;
  targetDef: number;
  targetRes: number;
  penetration?: PenetrationSpec;
  fragile?: number;
  physicalFragile?: number;
  artsFragile?: number;
  damageTakenMultiplier?: number;
}

export interface ShieldAbsorbResult {
  shieldAbsorbed: number;
  hpDamage: number;
  nextBaseShield: number;
  buffDeltas: number[];
}

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function mergePenetration(...specs: (PenetrationSpec | undefined)[]): Required<PenetrationSpec> {
  let defPenFlat = 0;
  let defPenPct = 0;
  let resPenFlat = 0;
  let resPenPct = 0;

  for (const spec of specs) {
    if (!spec) continue;
    defPenFlat += Math.max(0, spec.defPenFlat ?? 0);
    defPenPct += Math.max(0, spec.defPenPct ?? 0);
    resPenFlat += Math.max(0, spec.resPenFlat ?? 0);
    resPenPct += Math.max(0, spec.resPenPct ?? 0);
  }

  return {
    defPenFlat,
    defPenPct: clamp01(defPenPct),
    resPenFlat,
    resPenPct: clamp01(resPenPct),
  };
}

/**
 * Diminishing multiplicative stack for physical / arts dodge chances [0..1].
 * Any single dodge >= 1 reaches full evasion.
 */
export function combineDodgeChances(
  baseChance = 0,
  skillChance = 0,
  buffs: Pick<BuffInstance, 'effects'>[] = [],
  kind: 'physical' | 'arts' = 'physical',
): number {
  let missComplement = (1 - clamp01(baseChance)) * (1 - clamp01(skillChance));
  for (const buff of buffs) {
    const val = kind === 'physical' ? buff.effects.physicalDodge : buff.effects.artsDodge;
    if (val !== undefined && val > 0) {
      missComplement *= 1 - clamp01(val);
    }
  }
  return clamp01(1 - missComplement);
}

/**
 * True damage and healing cannot be dodged.
 */
export function shouldDodgeAttack(
  damageType: DamageType,
  dodgeChance: number,
  rng: () => number = Math.random,
): boolean {
  if (damageType === 'true' || damageType === 'heal') return false;
  const clamped = clamp01(dodgeChance);
  if (clamped <= 0) return false;
  if (clamped >= 1) return true;
  return rng() < clamped;
}

/**
 * Uses the highest active fragile bonus on target buffs (e.g. 0.25 = +25% damage taken).
 */
export function getMaxFragileFromBuffs(buffs: Pick<BuffInstance, 'effects'>[]): number {
  let best = 0;
  for (const b of buffs) {
    const val = b.effects.fragile;
    if (val !== undefined && val > best) {
      best = val;
    }
  }
  return best;
}

/** Uses the strongest physical vulnerability, including the one granted by freeze. */
export function getMaxPhysicalFragileFromBuffs(buffs: Pick<BuffInstance, 'effects'>[]): number {
  let best = 0;
  for (const { effects } of buffs) {
    best = Math.max(best, effects.physicalFragile ?? 0, effects.freeze?.physicalFragile ?? 0);
  }
  return best;
}

/**
 * Uses the highest active arts-only fragile bonus on target buffs (e.g. 0.10 = +10% arts damage taken).
 */
export function getMaxArtsFragileFromBuffs(buffs: Pick<BuffInstance, 'effects'>[]): number {
  let best = 0;
  for (const b of buffs) {
    const val = b.effects.artsFragile;
    if (val !== undefined && val > best) {
      best = val;
    }
  }
  return best;
}

export function getDamageTakenMultiplier(
  buffs: readonly Pick<BuffInstance, 'effects'>[],
  damageType: DamageType,
  isDot = false,
): number {
  let dotFactor = 1;
  let artsFactor = 1;
  for (const { effects } of buffs) {
    if (isDot && effects.dotDamageTakenMultiplier !== undefined && Number.isFinite(effects.dotDamageTakenMultiplier)) {
      dotFactor = Math.min(dotFactor, clamp01(effects.dotDamageTakenMultiplier));
    }
    if (damageType === 'arts' && effects.artsDamageTakenMultiplier !== undefined && Number.isFinite(effects.artsDamageTakenMultiplier)) {
      artsFactor = Math.min(artsFactor, clamp01(effects.artsDamageTakenMultiplier));
    }
  }
  return dotFactor * artsFactor;
}

/**
 * Calculates final damage after armor/RES penetration, 5% floor, and fragile multiplier.
 * True damage ignores def, res, and 5% floor calculations, but is amplified by fragile.
 */
export function calculateMitigatedDamage(input: DamageCalculationInput): number {
  const atk = Math.max(0, input.atk);
  const takenMultiplier = input.damageTakenMultiplier ?? 1;
  if (atk <= 0 || takenMultiplier <= 0) return 0;

  const fragileMul = 1 + Math.max(0, input.fragile ?? 0);

  if (input.damageType === 'true') {
    return Math.max(1, Math.round(atk * fragileMul * takenMultiplier));
  }

  if (input.damageType === 'physical') {
    const penFlat = Math.max(0, input.penetration?.defPenFlat ?? 0);
    const penPct = clamp01(input.penetration?.defPenPct ?? 0);
    const effDef = Math.max(0, input.targetDef * (1 - penPct) - penFlat);
    const raw = Math.max(atk * 0.05, atk - effDef);
    const physicalFragileMul = 1 + Math.max(0, input.physicalFragile ?? 0);
    return Math.max(1, Math.round(raw * fragileMul * physicalFragileMul * takenMultiplier));
  }

  const penFlat = Math.max(0, input.penetration?.resPenFlat ?? 0);
  const penPct = clamp01(input.penetration?.resPenPct ?? 0);
  const effRes = Math.max(0, input.targetRes * (1 - penPct) - penFlat);
  const resFactor = Math.max(0.05, 1 - effRes / 100);
  const raw = Math.max(atk * 0.05, atk * resFactor);
  const artsFragileMul = 1 + Math.max(0, input.artsFragile ?? 0);
  return Math.max(1, Math.round(raw * fragileMul * artsFragileMul * takenMultiplier));
}

/**
 * Independent white shield absorption: consumes timed buff shields first, then baseShield.
 * Remaining overflow damages unit HP.
 */
export function absorbDamageWithShield(
  damage: number,
  baseShield: number,
  buffShields: number[],
): ShieldAbsorbResult {
  let remaining = Math.max(0, damage);
  let absorbed = 0;
  const buffDeltas = buffShields.slice();

  for (let i = 0; i < buffDeltas.length && remaining > 0; i++) {
    const available = Math.max(0, buffDeltas[i] ?? 0);
    if (available <= 0) continue;
    const take = Math.min(available, remaining);
    buffDeltas[i] = available - take;
    remaining -= take;
    absorbed += take;
  }

  let nextBase = Math.max(0, baseShield);
  if (remaining > 0 && nextBase > 0) {
    const take = Math.min(nextBase, remaining);
    nextBase -= take;
    remaining -= take;
    absorbed += take;
  }

  return {
    shieldAbsorbed: absorbed,
    hpDamage: remaining,
    nextBaseShield: nextBase,
    buffDeltas,
  };
}

/**
 * Strips status clauses the target is immune to. Returns `filtered: null` if no effect survives.
 */
export function filterBuffForImmunities(
  def: BuffDef,
  immunities: UnitImmunityFlags,
): { filtered: BuffDef | null; resisted: string[] } {
  const nextEffects = { ...def.effects };
  const resisted: string[] = [];

  if (immunities.immuneStun && nextEffects.stun) {
    delete nextEffects.stun;
    resisted.push('眩晕');
  }
  if (immunities.immuneFreeze && nextEffects.freeze) {
    delete nextEffects.freeze;
    resisted.push('冻结');
  }
  if (immunities.immuneBind && nextEffects.bind) {
    delete nextEffects.bind;
    resisted.push('束缚');
  }
  if (immunities.immuneSleep && nextEffects.sleep) {
    delete nextEffects.sleep;
    resisted.push('沉睡');
  }
  if (
    immunities.immuneSlow &&
    nextEffects.moveSpeedMultiplier !== undefined &&
    nextEffects.moveSpeedMultiplier < 1
  ) {
    delete nextEffects.moveSpeedMultiplier;
    resisted.push('减速');
  }
  if (immunities.immuneLevitate && nextEffects.levitate) {
    delete nextEffects.levitate;
    resisted.push('浮空');
  }

  const hasRemaining = Object.values(nextEffects).some((v) => v !== undefined && v !== false);
  if (!hasRemaining) {
    return { filtered: null, resisted };
  }

  return {
    filtered: {
      ...def,
      effects: nextEffects,
    },
    resisted,
  };
}

export function isUnitStunned(buffs: Pick<BuffInstance, 'effects'>[]): boolean {
  return buffs.some((b) => Boolean(b.effects.stun));
}

export function isUnitFrozen(buffs: Pick<BuffInstance, 'effects'>[]): boolean {
  return buffs.some((b) => Boolean(b.effects.freeze));
}

export function isUnitBound(buffs: Pick<BuffInstance, 'effects'>[]): boolean {
  return buffs.some((b) => Boolean(b.effects.bind));
}

export function isUnitSleeping(buffs: Pick<BuffInstance, 'effects'>[]): boolean {
  return buffs.some((b) => Boolean(b.effects.sleep));
}

export function isUnitLevitated(buffs: Pick<BuffInstance, 'effects'>[]): boolean {
  return buffs.some((b) => Boolean(b.effects.levitate));
}

export function canUnitMove(buffs: Pick<BuffInstance, 'effects'>[]): boolean {
  return canUnitAttack(buffs) && !isUnitBound(buffs);
}

export function canUnitAttack(buffs: Pick<BuffInstance, 'effects'>[]): boolean {
  return !isUnitStunned(buffs) && !isUnitSleeping(buffs) && !isUnitLevitated(buffs) && !isUnitFrozen(buffs);
}

export function canUnitCastSkill(buffs: Pick<BuffInstance, 'effects'>[]): boolean {
  return canUnitAttack(buffs);
}

export function canUnitBlock(buffs: Pick<BuffInstance, 'effects'>[]): boolean {
  return !isUnitStunned(buffs) && !isUnitSleeping(buffs) && !isUnitLevitated(buffs);
}

export function isUnitTargetableByControlState(buffs: Pick<BuffInstance, 'effects'>[]): boolean {
  return !isUnitSleeping(buffs);
}

export function isEnemyBlockable(enemy: {
  def: Pick<EnemyDef, 'isFlying' | 'unblockable'>;
  buffs: Pick<BuffInstance, 'effects'>[];
}): boolean {
  return (
    !enemy.def.isFlying &&
    !enemy.def.unblockable &&
    !isUnitSleeping(enemy.buffs) &&
    !isUnitLevitated(enemy.buffs)
  );
}

export function getEnemyBlockConsume(def: Pick<EnemyDef, 'blockConsume'>): number {
  return Math.max(1, Math.floor(def.blockConsume ?? 1));
}
