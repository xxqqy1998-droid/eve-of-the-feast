import type { Direction, OperatorRole, SpRecoveryType, SkillTriggerType } from './types';

export const ROLE_SHORT_LABELS: Record<OperatorRole, string> = {
  vanguard: '先锋',
  medic: '医疗',
  sniper: '狙击',
  guard: '近卫',
  defender: '重装',
  caster: '术师',
  supporter: '辅助',
  specialist: '特种',
};

export const ROLE_FULL_LABELS: Record<OperatorRole, string> = {
  vanguard: '先锋 · VANGUARD',
  medic: '医疗 · MEDIC',
  sniper: '狙击 · SNIPER',
  guard: '近卫 · GUARD',
  defender: '重装 · DEFENDER',
  caster: '术师 · CASTER',
  supporter: '辅助 · SUPPORTER',
  specialist: '特种 · SPECIALIST',
};

export const DIRECTION_LABELS: Record<Direction, string> = {
  UP: '朝上',
  DOWN: '朝下',
  LEFT: '朝左',
  RIGHT: '朝右',
};

export const SP_TYPE_LABELS: Record<SpRecoveryType, string> = {
  auto: '自动回复',
  attack: '攻击回复',
  hit: '受击回复',
};

export const TRIGGER_LABELS: Record<SkillTriggerType, string> = {
  manual: '手动触发',
  auto: '自动触发',
  passive: '常驻被动',
};
