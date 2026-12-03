import type {
  ArchetypeDef,
  BaseClassDef,
  BaseClassId,
  EliteRangeMap,
  EliteTier,
  OffsetPos,
  OperatorDef,
} from './types';

export const BASE_CLASSES: BaseClassDef[] = [
  { id: 'vanguard', name: '侍者', englishName: 'Server', description: '前厅跑堂，迎击第一波来客并通过点单与上菜回复部署费用。', defaultDeployType: 'ground', accentColor: '#F59E0B' },
  { id: 'guard', name: '主刀手', englishName: 'Blade', description: '挥舞厨刀在地面近身破阵，提供持续输出。', defaultDeployType: 'ground', accentColor: '#EF4444' },
  { id: 'defender', name: '铁厨', englishName: 'Ironchef', description: '用铸铁锅、烤盘或大托盘阻挡敌人，守住后厨防线。', defaultDeployType: 'ground', accentColor: '#64748B' },
  { id: 'sniper', name: '食猎手', englishName: 'Hunter', description: '为餐桌猎取稀有食材，用果签弓弩或海盐鱼叉提供远程物理输出。', defaultDeployType: 'high', accentColor: '#38BDF8' },
  { id: 'caster', name: '炼味师', englishName: 'Alchemist', description: '提纯甜、辣、酸、寒、咸的风味能量，以法术伤害熔化罐头军团的铁皮壳。', defaultDeployType: 'high', accentColor: '#8B5CF6' },
  { id: 'medic', name: '食疗师', englishName: 'Restorer', description: '为卖相受损或火候散失的队友急救补妆，恢复友方生命。', defaultDeployType: 'high', accentColor: '#22C55E' },
  { id: 'supporter', name: '调味师', englishName: 'Seasoner', description: '为友军增香提效，或为敌人勾芡减速、撒盐施加脆弱。', defaultDeployType: 'high', accentColor: '#14B8A6' },
  { id: 'specialist', name: '游厨', englishName: 'Rogue', description: '靠颠勺推击、捞网钩拉或急送快闪应对特殊战况。', defaultDeployType: 'ground', accentColor: '#EC4899' },
];

export const RANGE_SELF_1: OffsetPos[] = [{ dx: 0, dy: 0 }];
export const RANGE_MELEE_2: OffsetPos[] = [{ dx: 0, dy: 0 }, { dx: 1, dy: 0 }];
export const RANGE_RANGED_3X3: OffsetPos[] = [0, 1, 2].flatMap((dx) => [-1, 0, 1].map((dy) => ({ dx, dy })));
export const RANGE_RANGED_3X4: OffsetPos[] = [0, 1, 2, 3].flatMap((dx) => [-1, 0, 1].map((dy) => ({ dx, dy })));
export const RANGE_CASTER_10: OffsetPos[] = [...RANGE_RANGED_3X3, { dx: 3, dy: 0 }];
export const RANGE_LORD_E0: OffsetPos[] = [
  { dx: 0, dy: 0 },
  { dx: 1, dy: -1 }, { dx: 1, dy: 0 }, { dx: 1, dy: 1 },
  { dx: 2, dy: 0 },
];
export const RANGE_LORD_E1: OffsetPos[] = [
  { dx: 0, dy: 0 },
  ...[1, 2].flatMap((dx) => [-1, 0, 1].map((dy) => ({ dx, dy }))),
  { dx: 3, dy: 0 },
];
export const RANGE_MEDIC_AOE_E0: OffsetPos[] = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => ({ dx, dy })));
export const RANGE_MEDIC_AOE_E1: OffsetPos[] = [-1, 0, 1, 2].flatMap((dx) => [-1, 0, 1].map((dy) => ({ dx, dy })));
export const RANGE_PULLER_3: OffsetPos[] = [{ dx: 1, dy: 0 }, { dx: 2, dy: 0 }, { dx: 3, dy: 0 }];

const meleeRange = RANGE_MELEE_2;
const rangedRange = RANGE_RANGED_3X3;

export const STANDARD_REDEPLOY_TIME = 35;

export const ARCHETYPES: ArchetypeDef[] = [
  {
    id: 'vanguard-pioneer', baseClassId: 'vanguard', name: '传菜侍者',
    description: '开局一边拦住敌人，一边传菜回复部署费用。', traitDescription: '可阻挡两名敌人。',
    deployType: 'ground', defaultBlockCount: 2, defaultRange: meleeRange,
    defaultRangeByElite: { 0: RANGE_MELEE_2, 1: RANGE_MELEE_2, 2: RANGE_MELEE_2 },
    defaultDamageType: 'physical', defaultCanTargetAir: false, defaultAttackInterval: 1.05,
  },
  {
    id: 'vanguard-flagbearer', baseClassId: 'vanguard', name: '摇铃侍者',
    description: '摇铃报单，腾出手来集中回复部署费用。', traitDescription: '技能期间停止阻挡并回复费用。',
    deployType: 'ground', defaultBlockCount: 1, defaultRange: meleeRange,
    defaultRangeByElite: { 0: RANGE_MELEE_2, 1: RANGE_MELEE_2, 2: RANGE_MELEE_2 },
    defaultDamageType: 'physical', defaultCanTargetAir: false, defaultAttackInterval: 1.3,
  },
  {
    id: 'vanguard-charger', baseClassId: 'vanguard', name: '催单侍者',
    description: '赶在第一波敌人逼近时出手，击倒敌人赚取部署费用。',
    traitDescription: '阻挡一名敌人，击倒敌人时回复部署费用。',
    deployType: 'ground', defaultBlockCount: 1, defaultRange: meleeRange,
    defaultRangeByElite: { 0: RANGE_MELEE_2, 1: RANGE_MELEE_2, 2: RANGE_MELEE_2 },
    defaultDamageType: 'physical', defaultCanTargetAir: false, defaultAttackInterval: 1,
  },
  {
    id: 'medic-single', baseClassId: 'medic', name: '润色食疗师',
    description: '为范围内卖相受损的友方补妆，逐个恢复生命。', traitDescription: '普通攻击治疗一名友方。',
    deployType: 'high', defaultBlockCount: 0, defaultRange: rangedRange,
    defaultRangeByElite: { 0: RANGE_RANGED_3X3, 1: RANGE_RANGED_3X4, 2: RANGE_RANGED_3X4 },
    defaultDamageType: 'heal', defaultCanTargetAir: false, defaultAttackInterval: 2.6,
  },
  {
    id: 'medic-aoe', baseClassId: 'medic', name: '熏香食疗师',
    description: '同时治疗范围内血量比例最低的多名友方。', traitDescription: '普通攻击同时治疗至多三名友方。',
    deployType: 'high', defaultBlockCount: 0, defaultMaxTargets: 3,
    defaultRange: RANGE_MEDIC_AOE_E1,
    defaultRangeByElite: { 0: RANGE_MEDIC_AOE_E0, 1: RANGE_MEDIC_AOE_E1, 2: RANGE_MEDIC_AOE_E1 },
    defaultDamageType: 'heal', defaultCanTargetAir: false, defaultAttackInterval: 2.85,
  },
  {
    id: 'sniper-marksman', baseClassId: 'sniper', name: '连签猎手',
    description: '连发果签，擅长拦截空中的敌人。', traitDescription: '优先攻击空中敌人。',
    deployType: 'high', defaultBlockCount: 0, defaultRange: rangedRange,
    defaultRangeByElite: { 0: RANGE_RANGED_3X3, 1: RANGE_RANGED_3X4, 2: RANGE_RANGED_3X4 },
    defaultDamageType: 'physical', defaultCanTargetAir: true, defaultTargetPriority: 'air', defaultAttackInterval: 1,
  },
  {
    id: 'guard-lord', baseClassId: 'guard', name: '片切手',
    description: '用片切刀法从地面攻击更远的敌人。', traitDescription: '可以进行伤害衰减的远程攻击。',
    deployType: 'ground', defaultBlockCount: 2, defaultRange: rangedRange,
    defaultRangeByElite: { 0: RANGE_LORD_E0, 1: RANGE_LORD_E1, 2: RANGE_LORD_E1 },
    defaultDamageType: 'physical', defaultCanTargetAir: true, defaultAttackInterval: 1.3,
  },
  {
    id: 'guard-duelist', baseClassId: 'guard', name: '剔骨手',
    description: '用精准的剔骨刀法对付单个地面目标。',
    traitDescription: '阻挡一名敌人并专注于单体近战输出。',
    deployType: 'ground', defaultBlockCount: 1, defaultRange: meleeRange,
    defaultRangeByElite: { 0: RANGE_MELEE_2, 1: RANGE_MELEE_2, 2: RANGE_MELEE_2 },
    defaultDamageType: 'physical', defaultCanTargetAir: false, defaultAttackInterval: 1.5,
  },
  {
    id: 'defender-protector', baseClassId: 'defender', name: '铸锅卫',
    description: '用厚重的铸铁锅拦住敌人，保护身后的队伍。', traitDescription: '可阻挡三名敌人，更易被敌人选为目标。',
    deployType: 'ground', defaultBlockCount: 3, defaultRange: RANGE_SELF_1,
    defaultRangeByElite: { 0: RANGE_SELF_1, 1: RANGE_SELF_1, 2: RANGE_SELF_1 },
    defaultDamageType: 'physical', defaultCanTargetAir: false, defaultTauntLevel: 1, defaultAttackInterval: 1.2,
  },
  {
    id: 'caster-splash', baseClassId: 'caster', name: '漫香炼味师',
    description: '让炼制的风味能量向目标周围扩散，对密集敌群造成法术伤害。', traitDescription: '攻击对目标周围造成溅射伤害。',
    deployType: 'high', defaultBlockCount: 0, defaultRange: rangedRange,
    defaultRangeByElite: { 0: RANGE_RANGED_3X3, 1: RANGE_CASTER_10, 2: RANGE_CASTER_10 },
    defaultDamageType: 'arts', defaultCanTargetAir: true, defaultAttackInterval: 2.25,
  },
  {
    id: 'supporter-decelerator', baseClassId: 'supporter', name: '勾芡调味师',
    description: '用浓稠的芡汁减缓敌人推进。', traitDescription: '攻击使命中的敌人减速。',
    deployType: 'high', defaultBlockCount: 0, defaultRange: rangedRange,
    defaultRangeByElite: { 0: RANGE_RANGED_3X3, 1: RANGE_RANGED_3X4, 2: RANGE_RANGED_3X4 },
    defaultDamageType: 'arts', defaultCanTargetAir: true, defaultAttackInterval: 1.75,
  },
  {
    id: 'specialist-pusher', baseClassId: 'specialist', name: '颠勺游厨',
    description: '在地面或高台用颠勺推开敌人，改变他们的位置。', traitDescription: '可攻击所阻挡的敌人，技能可推开敌人。',
    deployType: 'all', defaultBlockCount: 2, defaultRange: meleeRange,
    defaultRangeByElite: { 0: RANGE_MELEE_2, 1: RANGE_MELEE_2, 2: RANGE_MELEE_2 },
    defaultDamageType: 'physical', defaultCanTargetAir: false, defaultAttackInterval: 1.2,
  },
  {
    id: 'specialist-puller', baseClassId: 'specialist', name: '捞网游厨',
    description: '在地面或高台用捞网把敌人拉向自己。',
    traitDescription: '技能可拉动敌人。',
    deployType: 'all', defaultBlockCount: 2, defaultRange: rangedRange,
    defaultRangeByElite: { 0: RANGE_PULLER_3, 1: RANGE_PULLER_3, 2: RANGE_PULLER_3 },
    defaultDamageType: 'physical', defaultCanTargetAir: false, defaultAttackInterval: 1.8,
  },
  {
    id: 'specialist-executor', baseClassId: 'specialist', name: '急送外烩',
    description: '像赶一份急单一样快速奔赴战场，应对突发威胁。', traitDescription: '再部署时间短。',
    deployType: 'ground', defaultBlockCount: 1, defaultRange: RANGE_SELF_1,
    defaultRangeByElite: { 0: RANGE_SELF_1, 1: RANGE_SELF_1, 2: RANGE_SELF_1 },
    defaultDamageType: 'physical', defaultCanTargetAir: false, defaultAttackInterval: 0.95,
    defaultRedeployTime: 9,
  },
];

export const BASE_CLASS_MAP = new Map(BASE_CLASSES.map((def) => [def.id, def]));
export const ARCHETYPE_MAP = new Map(ARCHETYPES.map((def) => [def.id, def]));

export const getBaseClass = (id: BaseClassId): BaseClassDef | undefined => BASE_CLASS_MAP.get(id);
export const getArchetype = (id: string): ArchetypeDef | undefined => ARCHETYPE_MAP.get(id);
export function getArchetypeRedeployTime(archetypeId?: string): number {
  return getArchetype(archetypeId ?? '')?.defaultRedeployTime ?? STANDARD_REDEPLOY_TIME;
}
export function getOperatorBaseMaxTargets(operator: Pick<OperatorDef, 'archetypeId' | 'maxTargets'>): number {
  const count = operator.maxTargets ?? getArchetype(operator.archetypeId ?? '')?.defaultMaxTargets ?? 1;
  return Number.isFinite(count) ? Math.max(1, Math.floor(count)) : 1;
}
export const getArchetypesByBaseClass = (id: BaseClassId): ArchetypeDef[] =>
  ARCHETYPES.filter((def) => def.baseClassId === id);

/** Compares two range tile arrays as coordinate sets regardless of tile order. */
export function areRangeTilesEqual(a: readonly OffsetPos[], b: readonly OffsetPos[]): boolean {
  const setA = new Set(a.map((pos) => `${pos.dx},${pos.dy}`));
  const setB = new Set(b.map((pos) => `${pos.dx},${pos.dy}`));
  if (setA.size !== setB.size) return false;
  for (const key of setA) {
    if (!setB.has(key)) return false;
  }
  return true;
}

/** Finds the range defined for `elite`, falling back to the nearest lower defined elite tier. */
export function pickEliteRange(map: EliteRangeMap | undefined, elite: EliteTier): OffsetPos[] | undefined {
  if (!map) return undefined;
  for (let tier = elite; tier >= 0; tier -= 1) {
    const entry = map[tier as EliteTier];
    if (entry) return entry;
  }
  return undefined;
}

/** Resolves an archetype's base range for the given elite tier (defaults to `defaultRange`). */
export function resolveArchetypeRange(
  archetype: Pick<ArchetypeDef, 'defaultRange' | 'defaultRangeByElite'>,
  elite?: EliteTier,
): OffsetPos[] {
  if (elite === undefined) return archetype.defaultRange;
  return pickEliteRange(archetype.defaultRangeByElite, elite) ?? archetype.defaultRange;
}

/**
 * Resolves an operator's effective attack/heal range for a given elite tier.
 * When `elite` is omitted, returns `operator.range` directly for backward compatibility.
 */
export function resolveOperatorRange(
  operator: Pick<OperatorDef, 'archetypeId' | 'range' | 'rangeByElite'>,
  elite?: EliteTier,
): OffsetPos[] {
  if (elite === undefined) return operator.range;
  const own = pickEliteRange(operator.rangeByElite, elite);
  if (own) return own;
  const archetype = operator.archetypeId ? getArchetype(operator.archetypeId) : undefined;
  if (archetype?.defaultRangeByElite && areRangeTilesEqual(operator.range, archetype.defaultRange)) {
    const fromArchetype = pickEliteRange(archetype.defaultRangeByElite, elite);
    if (fromArchetype) return fromArchetype;
  }
  return operator.range;
}
