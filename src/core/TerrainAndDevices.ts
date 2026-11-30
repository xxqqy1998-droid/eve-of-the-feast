import type { TerrainTraitPlacement, TerrainTraitType } from '../data/types';
import { isUnitSleeping } from './CombatMechanics';
import type { StatModifier } from './StatPipeline';
import type { EnemyInstance } from './types';

export interface TerrainTraitMeta {
  type: TerrainTraitType;
  label: string;
  shortTag: string;
  description: string;
  fillColor: number;
  strokeColor: number;
  uiBadgeClass: string;
}

export const TERRAIN_TRAIT_META: Record<TerrainTraitType, TerrainTraitMeta> = {
  atk_icing: {
    type: 'atk_icing',
    label: '加攻糖霜格',
    shortTag: '+30% 攻',
    description: '部署于此地块的干员攻击力 +30%。',
    fillColor: 0xfef08a,
    strokeColor: 0xd97706,
    uiBadgeClass: 'border-[#F59E0B] bg-[#FEF3C7] text-[#92400E]',
  },
  heal_cream: {
    type: 'heal_cream',
    label: '回复奶油格',
    shortTag: '+70 HP/s',
    description: '部署于此地块的干员每秒恢复 70 点生命。',
    fillColor: 0xd1fae5,
    strokeColor: 0x059669,
    uiBadgeClass: 'border-[#10B981] bg-[#D1FAE5] text-[#065F46]',
  },
  burn_caramel: {
    type: 'burn_caramel',
    label: '灼烧焦糖格',
    shortTag: '灼烧 120/s',
    description: '身体接触此地块的地面敌人每秒受到 120 点真实灼烧伤害。',
    fillColor: 0xfecdd3,
    strokeColor: 0xe11d48,
    uiBadgeClass: 'border-[#F43F5E] bg-[#FFE4E6] text-[#9F1239]',
  },
  haste_belt: {
    type: 'haste_belt',
    label: '糖霜加速带',
    shortTag: '攻速/移速↑',
    description: '干员部署后攻速 +35；敌人经过时移动速度提升 45%。',
    fillColor: 0xe0f2fe,
    strokeColor: 0x0284c7,
    uiBadgeClass: 'border-[#38BDF8] bg-[#E0F2FE] text-[#0369A1]',
  },
  aa_rune: {
    type: 'aa_rune',
    label: '防空符文格',
    shortTag: '对空 +35%',
    description: '干员攻速 +30，且对空中目标伤害额外 +35%（通过 HookBus 拦截增伤）。',
    fillColor: 0xe0e7ff,
    strokeColor: 0x4f46e5,
    uiBadgeClass: 'border-[#6366F1] bg-[#E0E7FF] text-[#3730A3]',
  },
  taunt_up: {
    type: 'taunt_up',
    label: '聚光糖台',
    shortTag: '嘲讽 +1',
    description: '部署干员有效嘲讽等级 +1，优先吸引敌方远程火力。',
    fillColor: 0xfde68a,
    strokeColor: 0xb45309,
    uiBadgeClass: 'border-[#D97706] bg-[#FEF3C7] text-[#78350F]',
  },
  taunt_down: {
    type: 'taunt_down',
    label: '隐匿香草格',
    shortTag: '嘲讽 -1',
    description: '部署干员有效嘲讽等级 -1，降低被敌方远程锁定的优先级。',
    fillColor: 0xf3e8ff,
    strokeColor: 0x7e22ce,
    uiBadgeClass: 'border-[#A855F7] bg-[#F3E8FF] text-[#6B21A8]',
  },
};

export function findTerrainTraitAt(
  traits: readonly TerrainTraitPlacement[] | undefined,
  gx: number,
  gy: number,
): TerrainTraitType | null {
  if (!traits || traits.length === 0) return null;
  const hit = traits.find((t) => t.x === gx && t.y === gy);
  return hit ? hit.trait : null;
}

// Approximate a ground enemy's footprint in tile units, independently of animation.
const GROUND_ENEMY_FOOTPRINT_RADIUS = 0.2;

export function isEnemyTouchingBurningTerrain(
  traits: readonly TerrainTraitPlacement[] | undefined,
  enemy: Pick<EnemyInstance, 'x' | 'y' | 'hp' | 'def' | 'buffs'>,
): boolean {
  if (!traits?.length || enemy.hp <= 0 || enemy.def.isFlying || isUnitSleeping(enemy.buffs)) return false;
  return traits.some(({ x, y, trait }) => {
    if (trait !== 'burn_caramel') return false;
    // Distance to the nearest point of the tile, including corners.
    const dx = Math.max(0, Math.abs(enemy.x - x) - 0.5);
    const dy = Math.max(0, Math.abs(enemy.y - y) - 0.5);
    return dx * dx + dy * dy <= GROUND_ENEMY_FOOTPRINT_RADIUS ** 2;
  });
}

export function buildOperatorTerrainModifiers(
  trait: TerrainTraitType | null,
): StatModifier[] {
  if (!trait) return [];
  const label = `地形·${TERRAIN_TRAIT_META[trait].label}`;
  switch (trait) {
    case 'atk_icing':
      return [
        {
          id: 'terrain:atk_icing:atk',
          stat: 'atk',
          sourceKind: 'terrain',
          sourceLabel: label,
          additivePct: 0.3,
        },
      ];
    case 'haste_belt':
      return [
        {
          id: 'terrain:haste_belt:aspd',
          stat: 'aspd',
          sourceKind: 'terrain',
          sourceLabel: label,
          flat: 35,
        },
      ];
    case 'aa_rune':
      return [
        {
          id: 'terrain:aa_rune:aspd',
          stat: 'aspd',
          sourceKind: 'terrain',
          sourceLabel: label,
          flat: 30,
        },
      ];
    case 'taunt_up':
      return [
        {
          id: 'terrain:taunt_up:tauntLevel',
          stat: 'tauntLevel',
          sourceKind: 'terrain',
          sourceLabel: label,
          flat: 1,
        },
      ];
    case 'taunt_down':
      return [
        {
          id: 'terrain:taunt_down:tauntLevel',
          stat: 'tauntLevel',
          sourceKind: 'terrain',
          sourceLabel: label,
          flat: -1,
        },
      ];
    default:
      return [];
  }
}

export function buildEnemyTerrainModifiers(trait: TerrainTraitType | null): StatModifier[] {
  if (trait === 'haste_belt') {
    return [
      {
        id: 'terrain:haste_belt:moveSpeed',
        stat: 'moveSpeed',
        sourceKind: 'terrain',
        sourceLabel: `地形·${TERRAIN_TRAIT_META.haste_belt.label}`,
        targetSide: 'enemy',
        multiplier: 1.45,
      },
    ];
  }
  return [];
}
