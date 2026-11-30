import { getArchetype, getBaseClass } from './archetypes';
import { getStarterVoiceLines, STARTER_OPERATOR_PROFILES } from './starterOperatorProfiles';
import type {
  OperatorDef,
  OperatorGrowthSpec,
  OperatorRole,
  SkillDef,
  TalentDef,
} from './types';

type BasicKit = Pick<OperatorDef, 'cost' | 'maxHp' | 'atk' | 'def' | 'res' | 'redeployTime'> & {
  growth: OperatorGrowthSpec;
  skill: Omit<SkillDef, 'id' | 'accentColor' | 'spType' | 'triggerType'>;
  talent: Pick<TalentDef, 'description' | 'effects'>;
  attackDetails?: Pick<OperatorDef, 'attackWindup' | 'projectileSpeed' | 'splashRadius' | 'onHitBuff'>;
};

const starterArt = import.meta.glob<string>([
  '../assets/characters/basic-*/avatar.webp',
  '../assets/characters/basic-*/skill_s1.webp',
], {
  eager: true, query: '?url', import: 'default',
});

function basicOperator(role: OperatorRole, archetypeId: string, kit: BasicKit): OperatorDef {
  const archetype = getArchetype(archetypeId);
  const baseClass = getBaseClass(role);
  if (!archetype || archetype.baseClassId !== role || !baseClass) {
    throw new Error('Invalid basic operator archetype: ' + archetypeId);
  }

  const { growth, skill, talent, attackDetails, cost, ...stats } = kit;
  const { name, codename, title } = STARTER_OPERATOR_PROFILES[role];
  const assetId = 'basic-' + role;
  const avatarUrl = starterArt[`../assets/characters/${assetId}/avatar.webp`];
  const iconUrl = starterArt[`../assets/characters/${assetId}/skill_s1.webp`];
  if (!avatarUrl || !iconUrl) throw new Error(`Incomplete starter art delivery: ${assetId}`);
  return {
    id: 'op-basic-' + role,
    name,
    codename,
    title,
    role,
    archetypeId,
    rarity: 1,
    eliteMax: 1,
    growth: { ...growth, costByElite: [cost, cost + 1, cost + 1] },
    talents: [{ id: 'tal-basic-' + role, name: '基础训练', unlockElite: 1, ...talent }],
    deployType: archetype.deployType,
    blockCount: archetype.defaultBlockCount,
    attackInterval: archetype.defaultAttackInterval,
    damageType: archetype.defaultDamageType,
    canTargetAir: archetype.defaultCanTargetAir,
    targetPriority: archetype.defaultTargetPriority,
    tauntLevel: archetype.defaultTauntLevel,
    range: archetype.defaultRange,
    cost,
    ...stats,
    ...attackDetails,
    skills: [{
      id: 'sk-basic-' + role,
      iconUrl,
      accentColor: baseClass.accentColor,
      spType: 'auto',
      triggerType: 'manual',
      ...skill,
    }],
    voiceLines: getStarterVoiceLines(role),
    visual: {
      motif: 'custom',
      avatarUrl,
      portraitId: assetId,
      rigId: assetId,
      primaryColor: baseClass.accentColor,
      secondaryColor: '#FFF3E4',
      outlineColor: '#5C3D2E',
      cheekColor: '#F4C2AE',
    },
  };
}

export const BASIC_OPERATORS: OperatorDef[] = [
  basicOperator('vanguard', 'vanguard-pioneer', {
    cost: 8, maxHp: 1180, atk: 300, def: 200, res: 0, redeployTime: 20,
    growth: { hpPerLevel: 4, atkPerLevel: 1.05, defPerLevel: 0.65 },
    attackDetails: { attackWindup: 0.25 },
    skill: {
      name: '快速回费', description: '立即获得 {{costGain}} 点部署费用。',
      initSp: 10, maxSp: 20, duration: 0, effects: { instantCostGain: 7 },
    },
    talent: { description: '生命上限 +6%。', effects: { maxHpPct: 0.06 } },
  }),
  basicOperator('guard', 'guard-duelist', {
    cost: 13, maxHp: 1780, atk: 470, def: 260, res: 0, redeployTime: 20,
    growth: { hpPerLevel: 7, atkPerLevel: 1.6, defPerLevel: 1.1 },
    attackDetails: { attackWindup: 0.3 },
    skill: {
      name: '集中斩击', description: '{{duration}} 秒内攻击力 +{{atkBonus}}%。',
      initSp: 8, maxSp: 20, duration: 12, range: 'self', effects: { atkMultiplier: 1.4 },
    },
    talent: { description: '攻击力 +6%。', effects: { atkPct: 0.06 } },
  }),
  basicOperator('defender', 'defender-protector', {
    cost: 15, maxHp: 2210, atk: 255, def: 435, res: 5, redeployTime: 24,
    growth: { hpPerLevel: 7.5, atkPerLevel: 0.8, defPerLevel: 1.45 },
    attackDetails: { attackWindup: 0.26 },
    skill: {
      name: '举盾防御', description: '{{duration}} 秒内防御力 +{{defBonus}}%。',
      initSp: 10, maxSp: 22, duration: 12, effects: { defMultiplier: 1.45 },
    },
    talent: { description: '防御力 +7%。', effects: { defPct: 0.07 } },
  }),
  basicOperator('sniper', 'sniper-marksman', {
    cost: 9, maxHp: 865, atk: 344, def: 96, res: 0, redeployTime: 20,
    growth: { hpPerLevel: 2.5, atkPerLevel: 1.1, defPerLevel: 0.3 },
    attackDetails: { attackWindup: 0.18, projectileSpeed: 9 },
    skill: {
      name: '快速射击', description: '{{duration}} 秒内攻速 +{{aspdBonus}}。',
      initSp: 8, maxSp: 18, duration: 12, range: 'self', effects: { aspdBonus: 35 },
    },
    talent: { description: '攻击力 +6%。', effects: { atkPct: 0.06 } },
  }),
  basicOperator('caster', 'caster-splash', {
    cost: 15, maxHp: 970, atk: 420, def: 90, res: 10, redeployTime: 22,
    growth: { hpPerLevel: 3, atkPerLevel: 1.45, defPerLevel: 0.25 },
    attackDetails: { attackWindup: 0.22, projectileSpeed: 6.5, splashRadius: 0.7 },
    skill: {
      name: '强化法术', description: '{{duration}} 秒内攻击力 +{{atkBonus}}%。',
      initSp: 10, maxSp: 20, duration: 12, range: 'self', effects: { atkMultiplier: 1.4 },
    },
    talent: { description: '攻击力 +6%。', effects: { atkPct: 0.06 } },
  }),
  basicOperator('medic', 'medic-single', {
    cost: 12, maxHp: 920, atk: 295, def: 92, res: 0, redeployTime: 20,
    growth: { hpPerLevel: 2.8, atkPerLevel: 1.1, defPerLevel: 0.25 },
    attackDetails: { attackWindup: 0.22, projectileSpeed: 8 },
    skill: {
      name: '紧急治疗', description: '{{duration}} 秒内治疗量 +{{atkBonus}}%。',
      initSp: 8, maxSp: 18, duration: 14, range: 'self', effects: { atkMultiplier: 1.45 },
    },
    talent: { description: '攻击力 +5%，提高治疗量。', effects: { atkPct: 0.05 } },
  }),
  basicOperator('supporter', 'supporter-decelerator', {
    cost: 10, maxHp: 875, atk: 280, def: 82, res: 15, redeployTime: 20,
    growth: { hpPerLevel: 2.8, atkPerLevel: 0.9, defPerLevel: 0.25 },
    attackDetails: {
      attackWindup: 0.2,
      projectileSpeed: 7.5,
      onHitBuff: {
        id: 'buff-basic-supporter-slow', label: '减速', color: '#14B8A6',
        duration: 1.2, effects: { moveSpeedMultiplier: 0.75 },
      },
    },
    skill: {
      name: '强化减速', description: '{{duration}} 秒内，攻击使命中的敌人移速降低 {{slowPercent}}%，每次持续 {{onHitDuration}} 秒。',
      initSp: 12, maxSp: 24, duration: 12,
      effects: {
        onHitBuff: {
          id: 'buff-basic-supporter-slow', label: '强化减速', color: '#14B8A6',
          duration: 1.5, effects: { moveSpeedMultiplier: 0.6 },
        },
      },
    },
    talent: { description: '攻击力 +5%。', effects: { atkPct: 0.05 } },
  }),
  basicOperator('specialist', 'specialist-pusher', {
    cost: 12, maxHp: 1635, atk: 445, def: 230, res: 0, redeployTime: 20,
    growth: { hpPerLevel: 6, atkPerLevel: 1.3, defPerLevel: 0.85 },
    attackDetails: { attackWindup: 0.24 },
    skill: {
      name: '基础推击', description: '立即以力度 {{activationForce}} 推开攻击范围内的地面敌人，距离取决于敌人重量。',
      initSp: 10, maxSp: 20, duration: 0, effects: { activationDisplacement: { kind: 'push', force: 1 } },
    },
    talent: { description: '生命上限 +6%。', effects: { maxHpPct: 0.06 } },
  }),
];

export const INITIAL_OPERATOR_IDS = ['op-croissant', ...BASIC_OPERATORS.map(({ id }) => id)];
