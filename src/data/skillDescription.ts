import { getDisplacementForceLabel } from './displacementRules';
import type { SkillDef } from './types';

function percent(ratio: number): number {
  return Number((ratio * 100).toFixed(2));
}

const values: Record<string, (skill: SkillDef) => string | number | undefined> = {
  duration: (skill) => (skill.isPermanent ? '永续' : skill.duration),
  dotMultiplier: (skill) => skill.effects.dotMultiplier ?? 1,
  elementalAmount: (skill) => skill.effects.onHitElemental?.amount,
  costGain: (skill) => skill.effects.instantCostGain,
  costPerSec: (skill) => skill.effects.costPerSec,
  costOverDuration: (skill) => skill.effects.costPerSec !== undefined && !skill.isPermanent
    ? Math.floor(skill.effects.costPerSec * skill.duration + 1e-8)
    : undefined,
  atkBonus: (skill) => percent((skill.effects.atkMultiplier ?? 1) - 1),
  atkPercent: (skill) => percent(skill.effects.atkMultiplier ?? 1),
  defBonus: (skill) => percent((skill.effects.defMultiplier ?? 1) - 1),
  aspdBonus: (skill) => skill.effects.aspdBonus,
  targets: (skill) => skill.effects.maxTargets ?? 1,
  charges: (skill) => skill.maxCharges ?? 1,
  shield: (skill) => skill.effects.selfBuff?.effects.shieldAmount,
  instantShield: (skill) => skill.effects.instantShield,
  hotPct: (skill) => {
    const ratio =
      skill.effects.selfBuff?.effects.hotPctPerSec ??
      skill.effects.allyAura?.effects.hotPctPerSec;
    return ratio !== undefined ? percent(ratio) : undefined;
  },
  buffDuration: (skill) => skill.effects.selfBuff?.duration,
  activationDuration: (skill) => skill.effects.activationBuff?.duration,
  blockBonus: (skill) => skill.effects.selfBuff?.effects.blockCountBonus,
  activationForce: (skill) => skill.effects.activationDisplacement && getDisplacementForceLabel(skill.effects.activationDisplacement.force),
  onHitForce: (skill) => skill.effects.onHitDisplacement && getDisplacementForceLabel(skill.effects.onHitDisplacement.force),
  defPen: (skill) => percent(skill.effects.defPenPct ?? 0),
  resPen: (skill) => percent(skill.effects.resPenPct ?? 0),
  onHitDuration: (skill) => skill.effects.onHitBuff?.duration,
  slowPercent: (skill) => percent(1 - (skill.effects.onHitBuff?.effects.moveSpeedMultiplier ?? 1)),
  fragileNote: (skill) => {
    const buff = skill.effects.onHitBuff;
    return buff?.effects.fragile ? `命中附加 ${buff.duration} 秒脆弱，目标受到的伤害提高 ${percent(buff.effects.fragile)}%。` : '';
  },
  extraSlowNote: (skill) => {
    const buff = skill.effects.onHitBuff;
    const speed = buff?.effects.moveSpeedMultiplier;
    return buff && speed !== undefined ? `额外附加 ${buff.duration} 秒减速，移速降低 ${percent(1 - speed)}%。同一时间只生效最强的减速。` : '';
  },
};

/** 内置说明使用可替换的数值字段，普通文本可直接显示。 */
export function formatSkillDescription(skill: SkillDef): string {
  return skill.description.replace(/\{\{([a-zA-Z]+)\}\}/g, (token, key: string) =>
    Object.hasOwn(values, key) ? String(values[key](skill) ?? token) : token,
  );
}
