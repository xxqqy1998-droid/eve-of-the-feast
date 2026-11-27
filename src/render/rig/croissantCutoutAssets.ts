import { Texture } from 'pixi.js';
import armBackUrl from '../../assets/characters/croissant_rig/armBack.png';
import armFrontUrl from '../../assets/characters/croissant_rig/armFront.png';
import hairBackUrl from '../../assets/characters/croissant_rig/hairBack.png';
import hatUrl from '../../assets/characters/croissant_rig/hat.png';
import headUrl from '../../assets/characters/croissant_rig/head.png';
import headBlinkUrl from '../../assets/characters/croissant_rig/head_blink.png';
import headFocusUrl from '../../assets/characters/croissant_rig/head_focus.png';
import headHappyUrl from '../../assets/characters/croissant_rig/head_happy.png';
import headHurtUrl from '../../assets/characters/croissant_rig/head_hurt.png';
import legBackUrl from '../../assets/characters/croissant_rig/legBack.png';
import legFrontUrl from '../../assets/characters/croissant_rig/legFront.png';
import shieldUrl from '../../assets/characters/croissant_rig/shield.png';
import torsoUrl from '../../assets/characters/croissant_rig/torso.png';
import weaponUrl from '../../assets/characters/croissant_rig/weapon.png';
import type { RigPartAssetEntry } from './croissantPlaceholderTextures';
import type { ExpressionMood } from './types';

const CUTOUT_PART_SPECS: { partId: string; label: string; url: string }[] = [
  { partId: 'head', label: '头部五官 (head)', url: headUrl },
  { partId: 'hairBack', label: '后发卷尾 (hairBack)', url: hairBackUrl },
  { partId: 'hat', label: '可颂发饰 (hat)', url: hatUrl },
  { partId: 'torso', label: '裙装躯干 (torso)', url: torsoUrl },
  { partId: 'armBack', label: '副手左臂 (armBack)', url: armBackUrl },
  { partId: 'shield', label: '草莓饼干盾 (shield)', url: shieldUrl },
  { partId: 'armFront', label: '主手右臂 (armFront)', url: armFrontUrl },
  { partId: 'weapon', label: '黄油华夫剑 (weapon)', url: weaponUrl },
  { partId: 'legBack', label: '后腿小靴 (legBack)', url: legBackUrl },
  { partId: 'legFront', label: '前腿小靴 (legFront)', url: legFrontUrl },
];

const EXPRESSION_HEAD_SPECS: { mood: ExpressionMood; url: string }[] = [
  { mood: 'happy', url: headHappyUrl },
  { mood: 'focus', url: headFocusUrl },
  { mood: 'hurt', url: headHurtUrl },
  { mood: 'blink', url: headBlinkUrl },
];

export const CROISSANT_STATIC_THUMBNAILS: { partId: string; label: string; url: string }[] =
  CUTOUT_PART_SPECS;

function loadImageElement(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load rig part image: ${url}`));
    img.src = url;
  });
}

export async function loadCroissantCutoutAssets(): Promise<Record<string, RigPartAssetEntry>> {
  const entries = await Promise.all(
    CUTOUT_PART_SPECS.map(async (spec) => {
      const img = await loadImageElement(spec.url);
      const texture = Texture.from(img);
      return [
        spec.partId,
        {
          partId: spec.partId,
          label: spec.label,
          imageUrl: spec.url,
          texture,
        } satisfies RigPartAssetEntry,
      ] as const;
    }),
  );

  return Object.fromEntries(entries);
}

export async function loadCroissantExpressionHeads(): Promise<
  Partial<Record<ExpressionMood, Texture>>
> {
  const entries = await Promise.all(
    EXPRESSION_HEAD_SPECS.map(async (spec) => {
      const img = await loadImageElement(spec.url);
      return [spec.mood, Texture.from(img)] as const;
    }),
  );

  return Object.fromEntries(entries);
}
