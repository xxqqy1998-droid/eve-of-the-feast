import { CROISSANT_RIG_DEF } from '../render/rig/croissantRigData';
import type { BoneName, BoneNodeDef, RigModParameters } from '../render/rig/types';
import { ARCHETYPE_MAP, BASE_CLASS_MAP, getArchetypeRedeployTime, getArchetypesByBaseClass } from './archetypes';
import { normalizeDisplacementForce } from './displacementRules';
import type {
  MotionTemplateDef,
  SfxPresetDef,
  SkillBlockEffectSpec,
  SkillBlockRule,
  TalentBlockRule,
  VfxPresetDef,
} from './modTypes';
import type {
  BuffEffect,
  DamageType,
  OperatorDef,
  OperatorRarity,
  OperatorRole,
  SkillDef,
  SkillEffects,
  TalentDef,
} from './types';

const MOD_BONE_LABELS: Partial<Record<BoneName, string>> = {
  root: '根节点 (Root)',
  pelvis: '骨盆重心 (Pelvis)',
  torso: '躯干 (Torso)',
  head: '头部 (Head)',
  hairBack: '后发 (Hair Back)',
  hat: '头饰 (Hat)',
  armBack: '副手臂 (Arm Back)',
  shield: '副手盾饰 (Shield)',
  armFront: '主手臂 (Arm Front)',
  weapon: '主手武器 (Weapon)',
  legBack: '后腿 (Leg Back)',
  legFront: '前腿 (Leg Front)',
};

export const DEFAULT_MOD_BONES: BoneNodeDef[] = CROISSANT_RIG_DEF.bones.map((bone) => ({
  ...bone,
  label: MOD_BONE_LABELS[bone.name] ?? bone.label,
}));

const BASE_PARAMS: RigModParameters = {
  tempoMultiplier: 1,
  bounceAmplitude: 1,
  swingAmplitude: 1,
};

export const OFFICIAL_MOTION_TEMPLATES: MotionTemplateDef[] = [
  {
    id: 'motion-vanguard-charge',
    name: '先锋 · 号角冲锋',
    description: '稳健的迎击步伐与号角起手，适合侍者与先锋类干员。',
    baseClassHint: 'vanguard',
    fallbackCutoutId: 'croissant',
    defaultParams: { ...BASE_PARAMS, tempoMultiplier: 1.05, bounceAmplitude: 1.05, swingAmplitude: 0.9 },
    clipOverrides: { attack: { duration: 0.58, hitPoint: 0.46 } },
  },
  {
    id: 'motion-defender-bulwark',
    name: '重装 · 铁锅壁垒',
    description: '沉稳扎实的站桩与盾击节奏，适合铁厨与重装类干员。',
    baseClassHint: 'defender',
    fallbackCutoutId: 'pudding',
    defaultParams: { ...BASE_PARAMS, tempoMultiplier: 0.9, bounceAmplitude: 0.8, swingAmplitude: 1.1 },
    clipOverrides: { attack: { duration: 0.72, hitPoint: 0.52 } },
  },
  {
    id: 'motion-guard-cleaver',
    name: '近卫 · 片切连斩',
    description: '凌厉的连续挥砍与大幅摆臂，适合主刀手与近卫类干员。',
    baseClassHint: 'guard',
    fallbackCutoutId: 'croissant',
    defaultParams: { ...BASE_PARAMS, tempoMultiplier: 1.1, bounceAmplitude: 1, swingAmplitude: 1.15 },
    clipOverrides: { attack: { duration: 0.55, hitPoint: 0.44 } },
  },
  {
    id: 'motion-sniper-aim',
    name: '狙击 · 果签瞄准',
    description: '轻盈后撤拉弓与精准点射，适合食猎手与狙击类干员。',
    baseClassHint: 'sniper',
    fallbackCutoutId: 'macaron',
    defaultParams: { ...BASE_PARAMS, tempoMultiplier: 0.95, bounceAmplitude: 0.7, swingAmplitude: 0.8 },
    clipOverrides: { attack: { duration: 0.6, hitPoint: 0.5 } },
  },
  {
    id: 'motion-caster-incant',
    name: '术师 · 风味咏唱',
    description: '舒缓的提纯咏唱与爆发结印，适合炼味师与术师类干员。',
    baseClassHint: 'caster',
    fallbackCutoutId: 'blueberry',
    defaultParams: { ...BASE_PARAMS, tempoMultiplier: 0.88, bounceAmplitude: 0.85, swingAmplitude: 1.2 },
    clipOverrides: { attack: { duration: 0.8, hitPoint: 0.58 } },
  },
  {
    id: 'motion-medic-compress',
    name: '医疗 · 奶油安抚',
    description: '轻柔的补妆与安抚节奏，适合食疗师与医疗类干员。',
    baseClassHint: 'medic',
    fallbackCutoutId: 'souffle',
    defaultParams: { ...BASE_PARAMS, tempoMultiplier: 0.92, bounceAmplitude: 0.75, swingAmplitude: 0.85 },
    clipOverrides: { attack: { duration: 0.78, hitPoint: 0.55 } },
  },
  {
    id: 'motion-supporter-season',
    name: '辅助 · 撒盐调味',
    description: '轻巧的调味手势与范围引导动作，适合调味师与辅助类干员。',
    baseClassHint: 'supporter',
    fallbackCutoutId: 'mint',
    defaultParams: { ...BASE_PARAMS, tempoMultiplier: 0.96, bounceAmplitude: 0.8, swingAmplitude: 0.9 },
  },
  {
    id: 'motion-specialist-flip',
    name: '特种 · 颠勺游走',
    description: '灵活突进与颠勺推拉动作，适合游厨与特种类干员。',
    baseClassHint: 'specialist',
    fallbackCutoutId: 'mint',
    defaultParams: { ...BASE_PARAMS, tempoMultiplier: 1.15, bounceAmplitude: 1.15, swingAmplitude: 1.2 },
    clipOverrides: { move: { duration: 0.48 }, attack: { duration: 0.5, hitPoint: 0.42 } },
  },
];

export const OFFICIAL_VFX_PRESETS: VfxPresetDef[] = [
  {
    id: 'vfx-caramel-slash',
    name: '焦糖斩击',
    description: '金棕色焦糖刀光与直线弹道，命中时炸开琥珀色碎屑。',
    projectileStyle: 'caramel_bolt',
    skillFx: { style: 'caramel_fortress_shield', primaryColor: '#F59E0B', secondaryColor: '#FB923C', accentColor: '#FDE68A' },
  },
  {
    id: 'vfx-strawberry-heal',
    name: '草莓治疗光球',
    description: '粉红奶油光球缓缓飘向友军，落点绽开柔和治疗光环。',
    projectileStyle: 'cream_puff',
    skillFx: { style: 'cream_heal_bloom', primaryColor: '#FB7185', secondaryColor: '#FBCFE8', accentColor: '#F9A8D4' },
  },
  {
    id: 'vfx-blueberry-starburst',
    name: '蓝莓星芒爆裂',
    description: '深蓝莓色星芒弹道，命中后向四周迸射法术碎星。',
    projectileStyle: 'blueberry_meteor',
    skillFx: { style: 'blueberry_meteor_aura', primaryColor: '#6366F1', secondaryColor: '#818CF8', accentColor: '#C7D2FE' },
  },
  {
    id: 'vfx-mint-frost',
    name: '薄荷冰晶',
    description: '清透薄荷冰晶弹道，命中时散开寒气与霜花。',
    projectileStyle: 'mint_snowflake',
    skillFx: { style: 'polar_mint_frost', primaryColor: '#67E8F9', secondaryColor: '#A7F3D0', accentColor: '#ECFEFF' },
  },
  {
    id: 'vfx-chili-flame',
    name: '绯椒烈焰',
    description: '橙红火焰爆裂弹道，命中后掀起炽热冲击环。',
    projectileStyle: 'citrus_star',
    skillFx: { style: 'citrus_burst_ring', primaryColor: '#EF4444', secondaryColor: '#F97316', accentColor: '#FDE047' },
  },
  {
    id: 'vfx-butter-spark',
    name: '黄油星火',
    description: '温暖黄油色小星火弹道，适合甜品工坊的轻快风格。',
    projectileStyle: 'butter_spark',
    skillFx: { style: 'butter_whirlwind', primaryColor: '#FDE047', secondaryColor: '#FB923C', accentColor: '#FB7185' },
  },
];

export const OFFICIAL_SFX_PRESETS: SfxPresetDef[] = [
  { id: 'sfx-deploy-official', name: '官方部署音', sfxKey: 'deploy', description: '干员落位与入场时的清脆提示音。' },
  { id: 'sfx-skill-official', name: '官方技能音', sfxKey: 'skill', description: '技能激活瞬间的高亮提示音。' },
  { id: 'sfx-hit-physical-official', name: '官方物理命中', sfxKey: 'hit_physical', description: '物理攻击命中的扎实打击声。' },
  { id: 'sfx-hit-arts-official', name: '官方法术命中', sfxKey: 'hit_arts', description: '法术攻击命中的能量迸发声。' },
  { id: 'sfx-hit-heal-official', name: '官方治疗命中', sfxKey: 'hit_heal', description: '治疗生效时的柔和补妆声。' },
  { id: 'sfx-cost-gain-official', name: '官方费用回复', sfxKey: 'cost_gain', description: '部署费用回复时的甜点铃音。' },
];

function optionalNumber(value: number | undefined): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function buildSkillEffects(effects: SkillBlockEffectSpec, block: SkillBlockRule): SkillEffects {
  const result: SkillEffects = {};
  const atkMultiplier = optionalNumber(effects.atkMultiplier);
  const defMultiplier = optionalNumber(effects.defMultiplier);
  const aspdBonus = optionalNumber(effects.aspdBonus);
  const instantCostGain = optionalNumber(effects.instantCostGain);
  const instantShield = optionalNumber(effects.instantShield);
  const aoeSplashRadius = optionalNumber(effects.aoeSplashRadius);
  const defPenFlat = optionalNumber(effects.defPenFlat);
  const resPenFlat = optionalNumber(effects.resPenFlat);
  const maxTargets = optionalNumber(effects.maxTargets);

  if (atkMultiplier !== undefined) result.atkMultiplier = atkMultiplier;
  if (defMultiplier !== undefined) result.defMultiplier = defMultiplier;
  if (aspdBonus !== undefined) result.aspdBonus = aspdBonus;
  if (instantCostGain !== undefined) result.instantCostGain = instantCostGain;
  if (instantShield !== undefined) result.instantShield = instantShield;
  if (aoeSplashRadius !== undefined) result.aoeSplashRadius = aoeSplashRadius;
  if (defPenFlat !== undefined) result.defPenFlat = defPenFlat;
  if (resPenFlat !== undefined) result.resPenFlat = resPenFlat;
  if (maxTargets !== undefined) result.maxTargets = maxTargets;
  if (effects.damageTypeOverride && effects.damageTypeOverride !== 'heal') {
    result.damageTypeOverride = effects.damageTypeOverride;
  }

  const hitEffects: BuffEffect = {};
  const slowMultiplier = optionalNumber(effects.slowMultiplier);
  const slowDuration = optionalNumber(effects.slowDuration);
  const stunDuration = optionalNumber(effects.stunDuration);
  if (slowMultiplier !== undefined) hitEffects.moveSpeedMultiplier = slowMultiplier;
  if (stunDuration !== undefined && stunDuration > 0) hitEffects.stun = true;
  if (Object.keys(hitEffects).length > 0) {
    result.onHitBuff = {
      id: `${block.id}-on-hit`,
      label: block.name,
      duration: Math.max(slowDuration ?? 0, stunDuration ?? 0, block.duration),
      color: block.accentColor,
      effects: hitEffects,
    };
  }

  const pushForce = optionalNumber(effects.pushForce);
  const pullForce = optionalNumber(effects.pullForce);
  if (pushForce !== undefined && pushForce > 0) {
    result.activationDisplacement = { kind: 'push', force: normalizeDisplacementForce(pushForce) };
  } else if (pullForce !== undefined && pullForce > 0) {
    result.activationDisplacement = { kind: 'pull', force: normalizeDisplacementForce(pullForce) };
  }

  if (effects.stopBlocking) {
    result.selfBuff = {
      id: `${block.id}-stop-blocking`,
      label: block.name,
      duration: block.duration,
      color: block.accentColor,
      effects: { blockCountBonus: -99 },
    };
  }

  return result;
}

export function compileSkillBlockToSkillDef(block: SkillBlockRule): SkillDef {
  const maxCharges = optionalNumber(block.maxCharges);
  const skill: SkillDef = {
    id: block.id,
    name: block.name,
    description: block.description,
    accentColor: block.accentColor,
    spType: block.spType,
    triggerType: block.triggerType,
    initSp: block.initSp,
    maxSp: block.maxSp,
    duration: block.duration,
    resetAttackCooldown: block.effects.resetAttackCooldown ?? false,
    effects: buildSkillEffects(block.effects, block),
  };
  if (maxCharges !== undefined) skill.maxCharges = maxCharges;
  return skill;
}

export function compileTalentBlockToTalentDef(block: TalentBlockRule): TalentDef {
  return {
    id: block.id,
    name: block.name,
    description: block.description,
    unlockElite: block.unlockElite,
    effects: { ...block.effects },
  };
}

export interface ModOperatorScaffoldInput {
  id: string;
  name: string;
  codename: string;
  role: OperatorRole;
  archetypeId?: string;
  rarity?: OperatorRarity;
}

const DEFAULT_COSTS: Record<OperatorRole, number> = {
  vanguard: 10,
  guard: 18,
  defender: 16,
  sniper: 14,
  caster: 18,
  medic: 16,
  supporter: 14,
  specialist: 15,
};

const DEFAULT_STATS: Record<OperatorRole, { maxHp: number; atk: number; def: number; res: number }> = {
  vanguard: { maxHp: 1480, atk: 380, def: 250, res: 0 },
  guard: { maxHp: 1650, atk: 520, def: 260, res: 0 },
  defender: { maxHp: 2350, atk: 300, def: 420, res: 10 },
  sniper: { maxHp: 1100, atk: 460, def: 140, res: 0 },
  caster: { maxHp: 1150, atk: 540, def: 130, res: 15 },
  medic: { maxHp: 1200, atk: 320, def: 150, res: 10 },
  supporter: { maxHp: 1180, atk: 360, def: 140, res: 15 },
  specialist: { maxHp: 1350, atk: 420, def: 220, res: 0 },
};

function buildStarterSkill(
  operatorId: string,
  role: OperatorRole,
  accentColor: string,
  variant: 'signature' | 'burst',
): SkillDef {
  const isHealer = role === 'medic';
  const isDefender = role === 'defender';
  const isCaster = role === 'caster' || role === 'supporter';
  const signatureEffects: SkillBlockEffectSpec = isHealer
    ? { maxTargets: 2, instantShield: 180, aspdBonus: 20 }
    : isDefender
      ? { defMultiplier: 1.5, instantShield: 300, stunDuration: 1 }
      : { atkMultiplier: 1.35, aspdBonus: 20 };
  const burstEffects: SkillBlockEffectSpec = {
    instantCostGain: 6,
    aoeSplashRadius: 1,
    maxTargets: 3,
    damageTypeOverride: isCaster ? 'arts' : undefined,
  };
  return compileSkillBlockToSkillDef({
    id: `sk-${operatorId}-${variant}`,
    name: variant === 'signature' ? '招牌料理' : '工坊加餐',
    description:
      variant === 'signature'
        ? '自动回复技力，激活后短时间内强化本职表现。'
        : '立即回复部署费用，并对周围目标施加一次范围冲击。',
    accentColor,
    trigger: 'manualSkill',
    triggerType: 'manual',
    target: variant === 'signature' && isHealer ? 'injuredAlly' : 'singleEnemy',
    spType: 'auto',
    initSp: 0,
    maxSp: variant === 'signature' ? 20 : 30,
    duration: 8,
    effects: variant === 'signature' ? signatureEffects : burstEffects,
  });
}

export function createModOperatorScaffold(partial: ModOperatorScaffoldInput): OperatorDef {
  const baseClass = BASE_CLASS_MAP.get(partial.role);
  const archetype = (partial.archetypeId ? ARCHETYPE_MAP.get(partial.archetypeId) : undefined)
    ?? getArchetypesByBaseClass(partial.role)[0];
  const rarity = partial.rarity ?? 2;
  const accentColor = baseClass?.accentColor ?? '#F59E0B';
  const stats = DEFAULT_STATS[partial.role];
  const deployType = archetype?.deployType ?? baseClass?.defaultDeployType ?? 'ground';
  const damageType: DamageType = archetype?.defaultDamageType
    ?? (partial.role === 'medic' ? 'heal' : partial.role === 'caster' || partial.role === 'supporter' ? 'arts' : 'physical');
  const range = archetype ? archetype.defaultRange.map((pos) => ({ ...pos })) : [{ dx: 0, dy: 0 }];
  const attackInterval = archetype?.defaultAttackInterval ?? 1.2;
  const rangedDeploy = deployType === 'high';

  return {
    id: partial.id,
    name: partial.name,
    codename: partial.codename,
    title: `${baseClass?.name ?? '甜品工坊'} · 自制干员`,
    role: partial.role,
    archetypeId: archetype?.id ?? partial.archetypeId,
    rarity,
    eliteMax: rarity === 1 ? 1 : 2,
    deployType,
    cost: DEFAULT_COSTS[partial.role],
    redeployTime: getArchetypeRedeployTime(archetype?.id),
    blockCount: archetype?.defaultBlockCount ?? 1,
    maxHp: stats.maxHp,
    atk: stats.atk,
    def: stats.def,
    res: stats.res,
    attackInterval,
    attackWindup: rangedDeploy ? 0.24 : 0.28,
    projectileSpeed: rangedDeploy ? 14 : undefined,
    damageType,
    canTargetAir: archetype?.defaultCanTargetAir ?? partial.role === 'sniper',
    targetPriority: archetype?.defaultTargetPriority,
    tauntLevel: archetype?.defaultTauntLevel,
    splashRadius: archetype?.id === 'caster-splash' ? 1 : undefined,
    range,
    skills: [
      buildStarterSkill(partial.id, partial.role, accentColor, 'signature'),
      buildStarterSkill(partial.id, partial.role, accentColor, 'burst'),
    ],
    visual: {
      primaryColor: '#FFF4D6',
      secondaryColor: accentColor,
      outlineColor: '#5C3D2E',
      cheekColor: '#FFA6A6',
      motif: 'custom',
    },
  };
}
