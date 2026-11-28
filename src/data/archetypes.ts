import type { ArchetypeDef, BaseClassDef, BaseClassId, OffsetPos } from './types';

export const BASE_CLASSES: BaseClassDef[] = [
  { id: 'vanguard', name: '先锋', englishName: 'Vanguard', description: '负责前期阻挡与费用回复。', defaultDeployType: 'ground', accentColor: '#F59E0B' },
  { id: 'guard', name: '近卫', englishName: 'Guard', description: '在地面提供持续输出。', defaultDeployType: 'ground', accentColor: '#EF4444' },
  { id: 'defender', name: '重装', englishName: 'Defender', description: '阻挡敌人并承受伤害。', defaultDeployType: 'ground', accentColor: '#64748B' },
  { id: 'sniper', name: '狙击', englishName: 'Sniper', description: '提供远程物理输出。', defaultDeployType: 'high', accentColor: '#38BDF8' },
  { id: 'caster', name: '术师', englishName: 'Caster', description: '提供远程法术输出。', defaultDeployType: 'high', accentColor: '#8B5CF6' },
  { id: 'medic', name: '医疗', englishName: 'Medic', description: '恢复友方生命。', defaultDeployType: 'high', accentColor: '#22C55E' },
  { id: 'supporter', name: '辅助', englishName: 'Supporter', description: '用增益或控制支援队伍。', defaultDeployType: 'high', accentColor: '#14B8A6' },
  { id: 'specialist', name: '特种', englishName: 'Specialist', description: '用位移或快速部署应对特殊战况。', defaultDeployType: 'ground', accentColor: '#EC4899' },
];

const meleeRange: OffsetPos[] = [{ dx: 0, dy: 0 }, { dx: 1, dy: 0 }];
const rangedRange: OffsetPos[] = [0, 1, 2].flatMap((dx) => [-1, 0, 1].map((dy) => ({ dx, dy })));

export const ARCHETYPES: ArchetypeDef[] = [
  {
    id: 'vanguard-pioneer', baseClassId: 'vanguard', name: '尖兵',
    description: '兼顾开局阻挡与费用回复。', traitDescription: '可阻挡两名敌人。',
    deployType: 'ground', defaultBlockCount: 2, defaultRange: meleeRange,
    defaultDamageType: 'physical', defaultCanTargetAir: false, defaultAttackInterval: 1.05,
  },
  {
    id: 'vanguard-flagbearer', baseClassId: 'vanguard', name: '执旗手',
    description: '专注于回复部署费用。', traitDescription: '技能期间停止阻挡并回复费用。',
    deployType: 'ground', defaultBlockCount: 1, defaultRange: meleeRange,
    defaultDamageType: 'physical', defaultCanTargetAir: false, defaultAttackInterval: 1.3,
  },
  {
    id: 'medic-single', baseClassId: 'medic', name: '医师',
    description: '治疗范围内的友方。', traitDescription: '普通攻击治疗一名友方。',
    deployType: 'high', defaultBlockCount: 0, defaultRange: rangedRange,
    defaultDamageType: 'heal', defaultCanTargetAir: false, defaultAttackInterval: 2.6,
  },
  {
    id: 'sniper-marksman', baseClassId: 'sniper', name: '速射手',
    description: '擅长拦截空中敌人。', traitDescription: '优先攻击空中敌人。',
    deployType: 'high', defaultBlockCount: 0, defaultRange: rangedRange,
    defaultDamageType: 'physical', defaultCanTargetAir: true, defaultTargetPriority: 'air', defaultAttackInterval: 1,
  },
  {
    id: 'guard-lord', baseClassId: 'guard', name: '领主',
    description: '从地面攻击更远的敌人。', traitDescription: '可以进行伤害衰减的远程攻击。',
    deployType: 'ground', defaultBlockCount: 2, defaultRange: rangedRange,
    defaultDamageType: 'physical', defaultCanTargetAir: true, defaultAttackInterval: 1.3,
  },
  {
    id: 'defender-protector', baseClassId: 'defender', name: '铁卫',
    description: '保护队伍并稳住战线。', traitDescription: '可阻挡三名敌人，更易被敌人选为目标。',
    deployType: 'ground', defaultBlockCount: 3, defaultRange: [{ dx: 0, dy: 0 }],
    defaultDamageType: 'physical', defaultCanTargetAir: false, defaultTauntLevel: 1, defaultAttackInterval: 1.2,
  },
  {
    id: 'caster-splash', baseClassId: 'caster', name: '扩散术师',
    description: '对密集敌群造成法术伤害。', traitDescription: '攻击对目标周围造成溅射伤害。',
    deployType: 'high', defaultBlockCount: 0, defaultRange: rangedRange,
    defaultDamageType: 'arts', defaultCanTargetAir: true, defaultAttackInterval: 2.25,
  },
  {
    id: 'supporter-decelerator', baseClassId: 'supporter', name: '凝滞师',
    description: '拖延敌人推进。', traitDescription: '攻击使命中的敌人减速。',
    deployType: 'high', defaultBlockCount: 0, defaultRange: rangedRange,
    defaultDamageType: 'arts', defaultCanTargetAir: true, defaultAttackInterval: 1.75,
  },
  {
    id: 'specialist-pusher', baseClassId: 'specialist', name: '推击手',
    description: '在地面或高台利用位移控制敌人。', traitDescription: '可攻击所阻挡的敌人，技能可推开敌人。',
    deployType: 'all', defaultBlockCount: 2, defaultRange: meleeRange,
    defaultDamageType: 'physical', defaultCanTargetAir: false, defaultAttackInterval: 1.2,
  },
  {
    id: 'specialist-executor', baseClassId: 'specialist', name: '处决者',
    description: '快速部署以应对突发威胁。', traitDescription: '再部署时间短。',
    deployType: 'ground', defaultBlockCount: 1, defaultRange: [{ dx: 0, dy: 0 }],
    defaultDamageType: 'physical', defaultCanTargetAir: false, defaultAttackInterval: 0.95,
  },
];

export const BASE_CLASS_MAP = new Map(BASE_CLASSES.map((def) => [def.id, def]));
export const ARCHETYPE_MAP = new Map(ARCHETYPES.map((def) => [def.id, def]));

export const getBaseClass = (id: BaseClassId): BaseClassDef | undefined => BASE_CLASS_MAP.get(id);
export const getArchetype = (id: string): ArchetypeDef | undefined => ARCHETYPE_MAP.get(id);
export const getArchetypesByBaseClass = (id: BaseClassId): ArchetypeDef[] =>
  ARCHETYPES.filter((def) => def.baseClassId === id);
