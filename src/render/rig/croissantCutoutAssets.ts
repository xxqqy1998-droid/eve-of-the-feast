import { Texture } from 'pixi.js';
import type { RigPartAssetEntry } from './croissantPlaceholderTextures';
import type { ExpressionMood } from './types';

export interface LoadedRigBundle {
  rigId: string;
  parts: Record<string, RigPartAssetEntry>;
  expressionHeads: Partial<Record<ExpressionMood, Texture>>;
  dispose: () => void;
}

const CUTOUT_PART_META: {
  partId: string;
  label: string;
  importUrl: () => Promise<{ default: string }>;
}[] = [
  { partId: 'head', label: '头部五官 (head)', importUrl: () => import('../../assets/characters/croissant_rig/head.png') },
  { partId: 'hairBack', label: '后发卷尾 (hairBack)', importUrl: () => import('../../assets/characters/croissant_rig/hairBack.png') },
  { partId: 'hat', label: '可颂发饰 (hat)', importUrl: () => import('../../assets/characters/croissant_rig/hat.png') },
  { partId: 'torso', label: '裙装躯干 (torso)', importUrl: () => import('../../assets/characters/croissant_rig/torso.png') },
  { partId: 'armBack', label: '副手左臂 (armBack)', importUrl: () => import('../../assets/characters/croissant_rig/armBack.png') },
  { partId: 'shield', label: '草莓饼干盾 (shield)', importUrl: () => import('../../assets/characters/croissant_rig/shield.png') },
  { partId: 'armFront', label: '主手右臂 (armFront)', importUrl: () => import('../../assets/characters/croissant_rig/armFront.png') },
  { partId: 'weapon', label: '黄油华夫剑 (weapon)', importUrl: () => import('../../assets/characters/croissant_rig/weapon.png') },
  { partId: 'legBack', label: '后腿小靴 (legBack)', importUrl: () => import('../../assets/characters/croissant_rig/legBack.png') },
  { partId: 'legFront', label: '前腿小靴 (legFront)', importUrl: () => import('../../assets/characters/croissant_rig/legFront.png') },
];

const EXPRESSION_HEAD_META: {
  mood: ExpressionMood;
  importUrl: () => Promise<{ default: string }>;
}[] = [
  { mood: 'happy', importUrl: () => import('../../assets/characters/croissant_rig/head_happy.png') },
  { mood: 'focus', importUrl: () => import('../../assets/characters/croissant_rig/head_focus.png') },
  { mood: 'hurt', importUrl: () => import('../../assets/characters/croissant_rig/head_hurt.png') },
  { mood: 'blink', importUrl: () => import('../../assets/characters/croissant_rig/head_blink.png') },
];

function loadImageElement(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load rig part image: ${url}`));
    img.src = url;
  });
}

/**
 * Dynamically imports and decodes the 10 cutout parts + 4 expression heads for Croissant,
 * returning a disposable bundle for AssetLifecycleManager ref-counted GPU cleanup.
 */
export async function loadCroissantRigBundle(): Promise<LoadedRigBundle> {
  const [partEntries, exprEntries] = await Promise.all([
    Promise.all(
      CUTOUT_PART_META.map(async (spec) => {
        const mod = await spec.importUrl();
        const img = await loadImageElement(mod.default);
        const texture = Texture.from(img);
        return [
          spec.partId,
          {
            partId: spec.partId,
            label: spec.label,
            imageUrl: mod.default,
            texture,
          } satisfies RigPartAssetEntry,
        ] as const;
      }),
    ),
    Promise.all(
      EXPRESSION_HEAD_META.map(async (spec) => {
        const mod = await spec.importUrl();
        const img = await loadImageElement(mod.default);
        return [spec.mood, Texture.from(img)] as const;
      }),
    ),
  ]);

  const parts = Object.fromEntries(partEntries);
  const expressionHeads = Object.fromEntries(exprEntries) as Partial<Record<ExpressionMood, Texture>>;

  const dispose = () => {
    for (const entry of Object.values(parts)) {
      entry.texture.destroy(true);
    }
    for (const tex of Object.values(expressionHeads)) {
      tex?.destroy(true);
    }
  };

  return {
    rigId: 'croissant',
    parts,
    expressionHeads,
    dispose,
  };
}
