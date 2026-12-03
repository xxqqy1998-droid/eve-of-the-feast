import { UI_MATERIAL_ICONS } from '../assets/uiAssets';
import type { EnemyDef, EnemyDropSpec, MaterialDef, MaterialRank } from './types';

export const MATERIALS: MaterialDef[] = [
  { id: 'exp-sweet', name: '经验糖粒', rank: 1, category: 'exp', description: '用于提升干员等级。', accentColor: '#84CC16', iconUrl: UI_MATERIAL_ICONS['exp-sweet'] },
  { id: 'exp-sweet-deluxe', name: '浓缩经验糖', rank: 2, category: 'exp', description: '用于快速提升干员等级。', accentColor: '#3B82F6', iconUrl: UI_MATERIAL_ICONS['exp-sweet-deluxe'] },
  { id: 'progression-token', name: '甜点代币', rank: 1, category: 'currency', description: '用于招募与兑换养成素材。', accentColor: '#F59E0B', iconUrl: UI_MATERIAL_ICONS['progression-token'] },
  { id: 'skill-book-basic', name: '基础技能书', rank: 1, category: 'skill', description: '用于提升基础技能等级。', accentColor: '#84CC16', iconUrl: UI_MATERIAL_ICONS['skill-book-basic'] },
  { id: 'skill-book-advanced', name: '进阶技能书', rank: 2, category: 'skill', description: '用于提升进阶技能等级（Lv.4→7 需搭配讨伐掉落与代币）。', accentColor: '#3B82F6', iconUrl: UI_MATERIAL_ICONS['skill-book-advanced'] },
  { id: 'skill-book-mastery', name: '专精技能书', rank: 3, category: 'skill', description: '用于提升技能专精（I→III）。', accentColor: '#8B5CF6', iconUrl: UI_MATERIAL_ICONS['skill-book-mastery'] },
  { id: 'elite-badge-1', name: '精一徽章', rank: 2, category: 'elite', description: '用于精英一晋升。', accentColor: '#3B82F6', iconUrl: UI_MATERIAL_ICONS['elite-badge-1'] },
  { id: 'elite-badge-2', name: '精二徽章', rank: 4, category: 'elite', description: '用于精英二晋升。', accentColor: '#F59E0B', iconUrl: UI_MATERIAL_ICONS['elite-badge-2'] },
  { id: 'module-block', name: '模组方块', rank: 3, category: 'module', description: '用于解锁干员模组。', accentColor: '#8B5CF6', iconUrl: UI_MATERIAL_ICONS['module-block'] },
  { id: 'module-block-refined', name: '精制模组方块', rank: 4, category: 'module', description: '用于升级干员模组。', accentColor: '#F59E0B', iconUrl: UI_MATERIAL_ICONS['module-block-refined'] },
  { id: 'trust-gift', name: '心意点心', rank: 1, category: 'gift', description: '赠送后增加 10 点信赖。', accentColor: '#EC4899', iconUrl: UI_MATERIAL_ICONS['trust-gift'] },
  { id: 'trust-gift-deluxe', name: '精选点心礼盒', rank: 3, category: 'gift', description: '赠送后增加 30 点信赖。', accentColor: '#EC4899', iconUrl: UI_MATERIAL_ICONS['trust-gift-deluxe'] },
  // ─────────── V0.9 M3 稀有怪物掉落素材（5 对初阶/高阶变种 + 首领核心 = 11 种） ───────────
  {
    id: 'drop-sugar-crystal',
    name: '结晶糖霜粉',
    rank: 2,
    category: 'monster_drop',
    dropFamily: 'sugar',
    dropTier: 'base',
    description: '甜点常规敌军身上的细密糖霜结块，常用于中坚干员精一晋升、技能 4→7 阶研习与初阶模组装配。',
    sourceHint: '黑糖姜饼卒 / 轻飘棉花糖兵 / 棉花糖无人机 / 苦巧魔导塔丁 讨伐掉落',
    accentColor: '#F472B6',
    iconUrl: UI_MATERIAL_ICONS['drop-sugar-crystal'],
  },
  {
    id: 'drop-sugar-prism',
    name: '高纯琉璃糖晶',
    rank: 3,
    category: 'monster_drop',
    dropFamily: 'sugar',
    dropTier: 'refined',
    description: '从隐匿与幻影甜点中析出的晶莹糖核，是精二突破与专精研习的高阶甜品触媒。',
    sourceHint: '暗影松露刺客 / 蛋白霜幻影 / 黑森林甜点统领 讨伐掉落',
    accentColor: '#EC4899',
    iconUrl: UI_MATERIAL_ICONS['drop-sugar-prism'],
  },
  {
    id: 'drop-caramel-plate',
    name: '焦糖硬甲片',
    rank: 2,
    category: 'monster_drop',
    dropFamily: 'caramel',
    dropTier: 'base',
    description: '烤至微脆的琥珀色硬甲残片，承载极高结构强度，常用于守卫、特厨分支进阶改造。',
    sourceHint: '焦糖重甲骑士 / 金箔威化巨盾 讨伐掉落',
    accentColor: '#F59E0B',
    iconUrl: UI_MATERIAL_ICONS['drop-caramel-plate'],
  },
  {
    id: 'drop-caramel-bulwark',
    name: '炙炼焦糖重板',
    rank: 3,
    category: 'monster_drop',
    dropFamily: 'caramel',
    dropTier: 'refined',
    description: '历经重岩与千层巨像高压淬炼的超硬糖板，专供精二防线晋升与模组精制强化。',
    sourceHint: '太妃糖重岩卫 / 千层焦糖巨像 讨伐掉落',
    accentColor: '#D97706',
    iconUrl: UI_MATERIAL_ICONS['drop-caramel-bulwark'],
  },
  {
    id: 'drop-tinplate-seal',
    name: '镀锡密封件',
    rank: 2,
    category: 'monster_drop',
    dropFamily: 'tinplate',
    dropTier: 'base',
    description: '罐头军团标准马口铁密封环，耐压防潮，是先锋与近战厨具整备的常用零件。',
    sourceHint: '保鲜饼干罐卒 / 自热辣油炮罐 / 胀气鲱鱼警戒罐 讨伐掉落',
    accentColor: '#94A3B8',
    iconUrl: UI_MATERIAL_ICONS['drop-tinplate-seal'],
  },
  {
    id: 'drop-tinplate-valve',
    name: '真空双层阀芯',
    rank: 3,
    category: 'monster_drop',
    dropFamily: 'tinplate',
    dropTier: 'refined',
    description: '精密双层气密阀组，能够稳固承受爆破与高速冲击，是高阶前排与模组升级关键部件。',
    sourceHint: '沙丁鱼列队罐 / 拉环副官 讨伐掉落',
    accentColor: '#64748B',
    iconUrl: UI_MATERIAL_ICONS['drop-tinplate-valve'],
  },
  {
    id: 'drop-spice-core',
    name: '赤铜香辛核',
    rank: 3,
    category: 'monster_drop',
    dropFamily: 'spice',
    dropTier: 'base',
    description: '蕴含香辛炽邦烈焰余温的赤铜结晶芯块，驱动高热厨具模组释放爆发火候。',
    sourceHint: '爆椒干锅突击罐 / 高压喷汽哨兵 讨伐掉落',
    accentColor: '#F97316',
    iconUrl: UI_MATERIAL_ICONS['drop-spice-core'],
  },
  {
    id: 'drop-spice-ember',
    name: '极燃炽椒结晶',
    rank: 4,
    category: 'monster_drop',
    dropFamily: 'spice',
    dropTier: 'refined',
    description: '高压锅底沉淀下的炽红极限辣素晶体，专供第二章主力精二、高阶专精与精制模组改造。',
    sourceHint: '热封隔热盾兵 / 高压釜统领·萨拉米 讨伐掉落',
    accentColor: '#DC2626',
    iconUrl: UI_MATERIAL_ICONS['drop-spice-ember'],
  },
  {
    id: 'drop-frost-shard',
    name: '冷库霜晶核',
    rank: 3,
    category: 'monster_drop',
    dropFamily: 'frost',
    dropTier: 'base',
    description: '冷库精锐甲胄表层凝结的不融寒晶碎片，能延长霜冻与元素减速阵列的滞留时间。',
    sourceHint: '冰晶皇冠主刀 讨伐掉落',
    accentColor: '#38BDF8',
    iconUrl: UI_MATERIAL_ICONS['drop-frost-shard'],
  },
  {
    id: 'drop-frost-marrow',
    name: '绝对零度冰髓',
    rank: 4,
    category: 'monster_drop',
    dropFamily: 'frost',
    dropTier: 'refined',
    description: '仅在真空冷库最深处析出的高纯霜髓，能支撑术师与调味师突破精二及极致专精。',
    sourceHint: '白锡女爵·卡娜蕾 讨伐掉落（或高波次冰晶统率剿灭）',
    accentColor: '#0284C7',
    iconUrl: UI_MATERIAL_ICONS['drop-frost-marrow'],
  },
  {
    id: 'drop-boss-core',
    name: '首领精密机芯',
    rank: 4,
    category: 'monster_drop',
    dropFamily: 'boss',
    dropTier: 'boss',
    description: '罐头军团与甜品统领独有的特制发条核心，每名干员跨入精英二阶、大师专精或三阶模组时皆不可或缺。',
    sourceHint: '全部章节首领与无尽首领波（甜点统领 / 拉环 / 卡娜蕾 / 萨拉米）高概率掉落',
    accentColor: '#EAB308',
    iconUrl: UI_MATERIAL_ICONS['drop-boss-core'],
  },
];

export const MATERIAL_MAP = new Map(MATERIALS.map((material) => [material.id, material]));

export const getMaterial = (id: string): MaterialDef | undefined => MATERIAL_MAP.get(id);
export const getMaterialsByRank = (rank: MaterialRank): MaterialDef[] =>
  MATERIALS.filter((material) => material.rank === rank);

/**
 * 22 种内置敌军的默认逐只独立掉落表（每次击杀独立按 chance 判定）。
 * 若 EnemyDef 上显式配置了 `drops`（Phase B-1 敌人专项填表后），优先使用 `enemy.drops`。
 */
export const DEFAULT_ENEMY_DROPS: Record<string, EnemyDropSpec[]> = {
  // 甜点糖霜系（初阶 / 高阶）
  'enemy-gingerbread': [{ materialId: 'drop-sugar-crystal', chance: 0.3 }],
  'enemy-marshmallow-puff': [{ materialId: 'drop-sugar-crystal', chance: 0.3 }],
  'enemy-drone': [{ materialId: 'drop-sugar-crystal', chance: 0.3 }],
  'enemy-caster': [{ materialId: 'drop-sugar-crystal', chance: 0.3 }],
  'enemy-truffle-assassin': [{ materialId: 'drop-sugar-prism', chance: 0.42 }],
  'enemy-meringue-phantom': [{ materialId: 'drop-sugar-prism', chance: 0.42 }],
  // 焦糖硬壳系（初阶 / 高阶）
  'enemy-knight': [{ materialId: 'drop-caramel-plate', chance: 0.38 }],
  'enemy-wafer-taunt': [{ materialId: 'drop-caramel-plate', chance: 0.38 }],
  'enemy-toffee-golem': [{ materialId: 'drop-caramel-bulwark', chance: 0.48 }],
  'enemy-colossus-mille': [{ materialId: 'drop-caramel-bulwark', chance: 0.48 }],
  // 第一章罐头铁皮系（初阶 / 高阶）
  'enemy-can-biscuit': [{ materialId: 'drop-tinplate-seal', chance: 0.3 }],
  'enemy-can-hotpot': [{ materialId: 'drop-tinplate-seal', chance: 0.35 }],
  'enemy-can-surstromming': [{ materialId: 'drop-tinplate-seal', chance: 0.35 }],
  'enemy-can-sardine': [{ materialId: 'drop-tinplate-valve', chance: 0.42 }],
  // 第二章炽邦香辛系（初阶 / 高阶）
  'enemy-chili-rusher': [{ materialId: 'drop-spice-core', chance: 0.38 }],
  'enemy-steam-sentry': [{ materialId: 'drop-spice-core', chance: 0.38 }],
  'enemy-heat-shield': [{ materialId: 'drop-spice-ember', chance: 0.48 }],
  // 霜晶寒核系（初阶）
  'enemy-frost-royal': [{ materialId: 'drop-frost-shard', chance: 0.45 }],
  // 首领系（同时独立判定首领核心与所属生态高阶变种）
  'enemy-boss': [
    { materialId: 'drop-boss-core', chance: 0.75 },
    { materialId: 'drop-sugar-prism', chance: 0.55 },
  ],
  'enemy-boss-ringpull': [
    { materialId: 'drop-boss-core', chance: 0.85 },
    { materialId: 'drop-tinplate-valve', chance: 0.65 },
  ],
  'enemy-boss-canele': [
    { materialId: 'drop-boss-core', chance: 0.9 },
    { materialId: 'drop-frost-marrow', chance: 0.75 },
  ],
  'enemy-boss-salami': [
    { materialId: 'drop-boss-core', chance: 0.95 },
    { materialId: 'drop-spice-ember', chance: 0.8 },
  ],
};

/** 解析指定敌军实际生效的逐只讨伐掉落列表（显式字段优先，未填时回落内置生态默认表）。 */
export function resolveEnemyDrops(enemy?: Pick<EnemyDef, 'id' | 'drops'> | null): EnemyDropSpec[] {
  if (!enemy) return [];
  if (Array.isArray(enemy.drops)) return enemy.drops;
  return DEFAULT_ENEMY_DROPS[enemy.id] ?? [];
}
