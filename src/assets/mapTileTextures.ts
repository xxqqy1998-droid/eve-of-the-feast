import { ImageSource, Texture } from 'pixi.js';
import type { AssetScope } from './AssetLifecycleManager';
import ground from './maps/eve/ground.webp?no-inline';
import high from './maps/eve/high.webp?no-inline';
import wall from './maps/eve/wall.webp?no-inline';
import noDeployGround from './maps/eve/no_deploy_ground.webp?no-inline';
import pit from './maps/eve/pit.webp?no-inline';
import spawn from './maps/eve/spawn.webp?no-inline';
import goal from './maps/eve/goal.webp?no-inline';

const TILE_TEXTURE_URLS = {
  ground,
  high,
  wall,
  no_deploy_ground: noDeployGround,
  pit,
  spawn,
  goal,
};

type TexturedTile = keyof typeof TILE_TEXTURE_URLS;

export type MapTileTextures = Record<TexturedTile, Texture>;

async function loadTileTexture(scope: AssetScope, tile: TexturedTile): Promise<Texture> {
  try {
    return await scope.acquire(
      `map-tile:${tile}`,
      async () => {
        const image = new Image();
        image.src = TILE_TEXTURE_URLS[tile];
        await image.decode();
        return new Texture({
          source: new ImageSource({
            resource: image,
            autoGenerateMipmaps: true,
            scaleMode: 'linear',
          }),
        });
      },
      { dispose: (texture) => texture.destroy(true) },
    );
  } catch {
    // A missing texture falls back to the same tile's solid color.
    return Texture.WHITE;
  }
}

export async function loadMapTileTextures(scope: AssetScope): Promise<MapTileTextures> {
  const entries = await Promise.all((Object.keys(TILE_TEXTURE_URLS) as TexturedTile[]).map(async (tile) =>
    [tile, await loadTileTexture(scope, tile)] as const,
  ));
  return Object.fromEntries(entries) as MapTileTextures;
}
