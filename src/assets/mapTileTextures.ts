import { ImageSource, Texture } from 'pixi.js';
import type { AssetScope } from './AssetLifecycleManager';
import highGroundTextureUrl from './maps/fabric.webp?no-inline';
import groundTextureUrl from './maps/marble.webp?no-inline';
import wallTextureUrl from './maps/plaster_wall.webp?no-inline';
import noDeployTextureUrl from './maps/stone_patio.webp?no-inline';

const TILE_TEXTURE_URLS = {
  ground: groundTextureUrl,
  high: highGroundTextureUrl,
  wall: wallTextureUrl,
  no_deploy_ground: noDeployTextureUrl,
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
  const [ground, high, wall, noDeployGround] = await Promise.all([
    loadTileTexture(scope, 'ground'),
    loadTileTexture(scope, 'high'),
    loadTileTexture(scope, 'wall'),
    loadTileTexture(scope, 'no_deploy_ground'),
  ]);
  return { ground, high, wall, no_deploy_ground: noDeployGround };
}
