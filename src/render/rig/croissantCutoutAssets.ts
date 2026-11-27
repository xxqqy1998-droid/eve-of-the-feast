import { loadCharacterRigBundle, type LoadedRigBundle, type RigAssetImporter } from './rigCutoutLoader';
import type { ExpressionMood } from './types';

export type { LoadedRigBundle };

const CROISSANT_PART_URLS: Record<string, RigAssetImporter> = {
  head: () => import('../../assets/characters/croissant_rig/head.png'),
  hairBack: () => import('../../assets/characters/croissant_rig/hairBack.png'),
  hat: () => import('../../assets/characters/croissant_rig/hat.png'),
  torso: () => import('../../assets/characters/croissant_rig/torso.png'),
  armBack: () => import('../../assets/characters/croissant_rig/armBack.png'),
  shield: () => import('../../assets/characters/croissant_rig/shield.png'),
  armFront: () => import('../../assets/characters/croissant_rig/armFront.png'),
  weapon: () => import('../../assets/characters/croissant_rig/weapon.png'),
  legBack: () => import('../../assets/characters/croissant_rig/legBack.png'),
  legFront: () => import('../../assets/characters/croissant_rig/legFront.png'),
};

const CROISSANT_PART_LABELS: Record<string, string> = {
  hat: '可颂发饰 (hat)',
  shield: '草莓饼干盾 (shield)',
  weapon: '黄油华夫剑 (weapon)',
};

const CROISSANT_EXPR_URLS: Partial<Record<ExpressionMood, RigAssetImporter>> = {
  happy: () => import('../../assets/characters/croissant_rig/head_happy.png'),
  focus: () => import('../../assets/characters/croissant_rig/head_focus.png'),
  hurt: () => import('../../assets/characters/croissant_rig/head_hurt.png'),
  blink: () => import('../../assets/characters/croissant_rig/head_blink.png'),
};

/**
 * Dynamically imports and decodes the 10 cutout parts + 4 expression heads for Croissant,
 * returning a disposable bundle for AssetLifecycleManager ref-counted GPU cleanup.
 */
export function loadCroissantRigBundle(): Promise<LoadedRigBundle> {
  return loadCharacterRigBundle('croissant', CROISSANT_PART_URLS, CROISSANT_EXPR_URLS, CROISSANT_PART_LABELS);
}
