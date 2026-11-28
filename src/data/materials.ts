import type { MaterialDef, MaterialRank } from './types';

export const MATERIALS: MaterialDef[] = [
  { id: 'exp-sweet', name: '经验糖粒', rank: 1, category: 'exp', description: '用于提升干员等级。', accentColor: '#84CC16' },
  { id: 'exp-sweet-deluxe', name: '浓缩经验糖', rank: 2, category: 'exp', description: '用于快速提升干员等级。', accentColor: '#3B82F6' },
  { id: 'progression-token', name: '甜点代币', rank: 1, category: 'currency', description: '用于兑换养成素材。', accentColor: '#F59E0B' },
  { id: 'skill-book-basic', name: '基础技能书', rank: 1, category: 'skill', description: '用于提升基础技能等级。', accentColor: '#84CC16' },
  { id: 'skill-book-advanced', name: '进阶技能书', rank: 2, category: 'skill', description: '用于提升进阶技能等级。', accentColor: '#3B82F6' },
  { id: 'skill-book-mastery', name: '专精技能书', rank: 3, category: 'skill', description: '用于提升技能专精。', accentColor: '#8B5CF6' },
  { id: 'elite-badge-1', name: '精一徽章', rank: 2, category: 'elite', description: '用于精英一晋升。', accentColor: '#3B82F6' },
  { id: 'elite-badge-2', name: '精二徽章', rank: 4, category: 'elite', description: '用于精英二晋升。', accentColor: '#F59E0B' },
  { id: 'module-block', name: '模组方块', rank: 3, category: 'module', description: '用于解锁干员模组。', accentColor: '#8B5CF6' },
  { id: 'module-block-refined', name: '精制模组方块', rank: 4, category: 'module', description: '用于升级干员模组。', accentColor: '#F59E0B' },
  { id: 'trust-gift', name: '心意点心', rank: 1, category: 'gift', description: '赠送后增加 10 点信赖。', accentColor: '#EC4899' },
  { id: 'trust-gift-deluxe', name: '精选点心礼盒', rank: 3, category: 'gift', description: '赠送后增加 30 点信赖。', accentColor: '#EC4899' },
];

export const MATERIAL_MAP = new Map(MATERIALS.map((material) => [material.id, material]));

export const getMaterial = (id: string): MaterialDef | undefined => MATERIAL_MAP.get(id);
export const getMaterialsByRank = (rank: MaterialRank): MaterialDef[] =>
  MATERIALS.filter((material) => material.rank === rank);
