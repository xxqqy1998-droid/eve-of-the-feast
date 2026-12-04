import { loadCharacterRigBundle, type LoadedRigBundle, type RigAssetImporter } from './rigCutoutLoader';
import type { ExpressionMood } from './types';

const CROISSANT_V2_PART_URLS: Record<string, RigAssetImporter> = {
  head: () => import('../../assets/characters/croissant_v2_rig/head.png'),
  torso: () => import('../../assets/characters/croissant_v2_rig/torso.png'),
  armFront: () => import('../../assets/characters/croissant_v2_rig/armFront.png'),
  weapon: () => import('../../assets/characters/croissant_v2_rig/weapon.png'),
  shield: () => import('../../assets/characters/croissant_v2_rig/shield.png'),
  legFront: () => import('../../assets/characters/croissant_v2_rig/legFront.png'),
  legBack: () => import('../../assets/characters/croissant_v2_rig/legBack.png'),
};

const CROISSANT_V2_PART_LABELS: Record<string, string> = {
  head: '头部与发饰 (head)',
  shield: '草莓饼干盾 (shield)',
  weapon: '黄油华夫剑 (weapon)',
};

const CROISSANT_V2_EXPR_URLS: Partial<Record<ExpressionMood, RigAssetImporter>> = {
  happy: () => import('../../assets/characters/croissant_v2_rig/head_happy.png'),
  focus: () => import('../../assets/characters/croissant_v2_rig/head_focus.png'),
  hurt: () => import('../../assets/characters/croissant_v2_rig/head_hurt.png'),
  blink: () => import('../../assets/characters/croissant_v2_rig/head_blink.png'),
};

export function loadCroissantV2RigBundle(): Promise<LoadedRigBundle> {
  return loadCharacterRigBundle('croissant_v2', CROISSANT_V2_PART_URLS, CROISSANT_V2_EXPR_URLS, CROISSANT_V2_PART_LABELS);
}
