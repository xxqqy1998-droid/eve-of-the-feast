import { ImageSource, Rectangle, Texture } from 'pixi.js';
import type { BattleStatusKind } from '../render/battleStatuses';
import type { AssetScope } from './AssetLifecycleManager';

export type BattleStatusBadge = BattleStatusKind | 'stack-full';
export type BattleStatusIcons = Partial<Record<BattleStatusBadge, Texture>>;

const FRAME_SIZE = 128;
const FRAME_COUNT = 8;
const COLUMNS = 4;
const FRAME_SECONDS = {
  burn: 0.12,
  poison: 0.15,
  chill: 0.14,
  'frost-burst': 0.04,
  'full-heat': 0.125,
  'full-focus': 0.125,
  'full-shell': 0.14,
} as const;

export type BattleStatusEffect = keyof typeof FRAME_SECONDS;
export interface BattleStatusAnimation {
  frames: readonly Texture[];
  frameSeconds: number;
}
export type BattleStatusEffects = Partial<Record<BattleStatusEffect, BattleStatusAnimation>>;

const iconUrls = import.meta.glob<string>('./ui/battle-status/icons/*.png', {
  eager: true, import: 'default', query: '?no-inline',
});
const effectUrls = import.meta.glob<string>('./ui/battle-status/fx/*.png', {
  eager: true, import: 'default', query: '?no-inline',
});

async function decodeImage(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

async function loadIcon(scope: AssetScope, key: string, url: string): Promise<Texture | undefined> {
  try {
    return await scope.acquire(
      `battle-status:icon:${key}`,
      async () => new Texture({
        source: new ImageSource({
          resource: await decodeImage(url),
          autoGenerateMipmaps: true,
          scaleMode: 'linear',
        }),
      }),
      { dispose: (texture) => texture.destroy(true) },
    );
  } catch {
    return undefined;
  }
}

async function loadEffect(scope: AssetScope, key: BattleStatusEffect): Promise<BattleStatusAnimation | undefined> {
  const url = effectUrls[`./ui/battle-status/fx/${key}.png`];
  if (!url) return undefined;
  try {
    return await scope.acquire(
      `battle-status:fx:${key}`,
      async () => {
        const image = await decodeImage(url);
        if (image.naturalWidth !== FRAME_SIZE * COLUMNS || image.naturalHeight !== FRAME_SIZE * 2) {
          throw new Error(`Unexpected status effect atlas size for ${key}`);
        }
        const source = new ImageSource({ resource: image, scaleMode: 'linear' });
        const frames = Array.from({ length: FRAME_COUNT }, (_, index) => new Texture({
          source,
          frame: new Rectangle(
            (index % COLUMNS) * FRAME_SIZE,
            Math.floor(index / COLUMNS) * FRAME_SIZE,
            FRAME_SIZE,
            FRAME_SIZE,
          ),
        }));
        return { frames, frameSeconds: FRAME_SECONDS[key] };
      },
      {
        dispose: ({ frames }) => {
          const source = frames[0].source;
          for (const frame of frames) frame.destroy();
          source.destroy();
        },
      },
    );
  } catch {
    return undefined;
  }
}

export async function loadBattleStatusAssets(scope: AssetScope): Promise<{
  icons: BattleStatusIcons;
  effects: BattleStatusEffects;
}> {
  const [icons, effects] = await Promise.all([
    Promise.all(Object.entries(iconUrls).map(async ([path, url]) => {
      const key = path.slice(path.lastIndexOf('/') + 1, -4);
      return [key, await loadIcon(scope, key, url)] as const;
    })),
    Promise.all((Object.keys(FRAME_SECONDS) as BattleStatusEffect[]).map(async (key) =>
      [key, await loadEffect(scope, key)] as const,
    )),
  ]);
  return { icons: Object.fromEntries(icons), effects: Object.fromEntries(effects) };
}
