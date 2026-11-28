import type { Direction, OperatorRole, SpRecoveryType, SkillTriggerType } from './types';

export const ROLE_SHORT_LABELS: Record<OperatorRole, string> = {
  vanguard: '侍者',
  medic: '食疗师',
  sniper: '食猎手',
  guard: '主刀手',
  defender: '铁厨',
  caster: '炼味师',
  supporter: '调味师',
  specialist: '游厨',
};

export const ROLE_FULL_LABELS: Record<OperatorRole, string> = {
  vanguard: '侍者 · SERVER',
  medic: '食疗师 · RESTORER',
  sniper: '食猎手 · HUNTER',
  guard: '主刀手 · BLADE',
  defender: '铁厨 · IRONCHEF',
  caster: '炼味师 · ALCHEMIST',
  supporter: '调味师 · SEASONER',
  specialist: '游厨 · ROGUE',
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
