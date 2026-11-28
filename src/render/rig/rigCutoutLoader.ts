import { ImageSource, Texture } from 'pixi.js';
import type { RigPartAssetEntry } from './croissantPlaceholderTextures';
import type { ExpressionMood } from './types';

function createCrispTexture(img: HTMLImageElement): Texture {
  return new Texture({
    source: new ImageSource({
      resource: img,
      autoGenerateMipmaps: true,
      scaleMode: 'linear',
    }),
  });
}

export type RigAssetImporter = () => Promise<{ default: string }>;

export interface LoadedRigBundle {
  rigId: string;
  parts: Record<string, RigPartAssetEntry>;
  expressionHeads: Partial<Record<ExpressionMood, Texture>>;
  dispose: () => void;
}

const DEFAULT_PART_LABELS: Record<string, string> = {
  head: '头部五官 (head)',
  hairBack: '后发卷尾 (hairBack)',
  hat: '头部饰件 (hat)',
  torso: '裙装躯干 (torso)',
  armBack: '副手左臂 (armBack)',
  shield: '副手盾饰 (shield)',
  armFront: '主手右臂 (armFront)',
  weapon: '主手武器 (weapon)',
  legBack: '后腿小靴 (legBack)',
  legFront: '前腿小靴 (legFront)',
};

function loadImageElement(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load rig part image: ${url}`));
    img.src = url;
  });
}

/**
 * Shared dynamic loader for 2D cutout skeletal rigs.
 * Imports and decodes each part image and expression head into Pixi Textures,
 * returning a ref-countable disposable bundle for AssetLifecycleManager.
 */
export async function loadCharacterRigBundle(
  rigId: string,
  partUrlMap: Record<string, RigAssetImporter>,
  exprUrlMap: Partial<Record<ExpressionMood, RigAssetImporter>>,
  partLabels?: Partial<Record<string, string>>,
): Promise<LoadedRigBundle> {
  const partSpecs = Object.entries(partUrlMap);
  const exprSpecs = Object.entries(exprUrlMap) as [ExpressionMood, RigAssetImporter][];

  const [partEntries, exprEntries] = await Promise.all([
    Promise.all(
      partSpecs.map(async ([partId, importUrl]) => {
        const mod = await importUrl();
        const img = await loadImageElement(mod.default);
        const texture = createCrispTexture(img);
        return [
          partId,
          {
            partId,
            label: partLabels?.[partId] ?? DEFAULT_PART_LABELS[partId] ?? partId,
            imageUrl: mod.default,
            texture,
          } satisfies RigPartAssetEntry,
        ] as const;
      }),
    ),
    Promise.all(
      exprSpecs.map(async ([mood, importUrl]) => {
        const mod = await importUrl();
        const img = await loadImageElement(mod.default);
        return [mood, createCrispTexture(img)] as const;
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
    rigId,
    parts,
    expressionHeads,
    dispose,
  };
}
