import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_HOME_WALLPAPER_ID,
  HOME_WALLPAPERS,
  getHomeWallpaperDef,
  isHomeWallpaperId,
  normalizeHomeWallpaperId,
} from '../../data/wallpapers';
import { MERLOT_SIDE_STORY_SCRIPTS } from '../../data/merlotSideStory';
import { loadSaveData, writeSaveData } from '../../data/saveStore';
import { AssetLifecycleManager } from '../AssetLifecycleManager';
import {
  UI_DECORS,
  UI_ICONS,
  UI_MATERIAL_ICONS,
  UI_ROLE_ICONS,
  acquireHomeWallpaper,
  acquireTheaterBackdrop,
  getMaterialIconUrl,
  getRoleBadgeIcon,
  hasWallpaperLoader,
} from '../uiAssets';

describe('UI assets & home wallpapers', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, val: string) => {
        store.set(key, val);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
      clear: () => {
        store.clear();
      },
    });
  });

  it('registers all 4 home wallpaper presets, lazy loaders, and UI sprite bundles', () => {
    expect(HOME_WALLPAPERS).toHaveLength(4);
    for (const wp of HOME_WALLPAPERS) {
      expect(isHomeWallpaperId(wp.id)).toBe(true);
      expect(hasWallpaperLoader(wp.id)).toBe(true);
      expect(getHomeWallpaperDef(wp.id).name).toBe(wp.name);
    }
    expect(normalizeHomeWallpaperId('unknown-bg')).toBe(DEFAULT_HOME_WALLPAPER_ID);
    expect(Object.keys(UI_ICONS)).toHaveLength(17);
    expect(Object.keys(UI_DECORS)).toHaveLength(8);
    expect(Object.keys(UI_ROLE_ICONS)).toHaveLength(9);
    expect(getRoleBadgeIcon('caster')).toBe(UI_ROLE_ICONS.caster);
  });

  it('registers dedicated culinary crests and brand icons', () => {
    expect(getRoleBadgeIcon('guard')).toBe(UI_ROLE_ICONS.guard);
    expect(getRoleBadgeIcon('specialist')).toBe(UI_ROLE_ICONS.specialist);
    expect(UI_ROLE_ICONS.guard).toMatch(/\/role_guard\.webp$/);
    expect(UI_ROLE_ICONS.specialist).toMatch(/\/role_specialist\.webp$/);
    expect(UI_ICONS.gameLogo).toMatch(/\/icon_game_logo\.webp$/);
    expect(UI_ICONS.guideBook).toMatch(/\/icon_guide_book\.webp$/);
    expect(Object.keys(UI_MATERIAL_ICONS)).toHaveLength(23);
    expect(getMaterialIconUrl('elite-badge-2')).toMatch(/\/elite-badge-2\.webp$/);
  });

  it('uses the matching WebP path for each M3 hunt drop', () => {
    const dropIds = [
      'drop-sugar-crystal',
      'drop-sugar-prism',
      'drop-caramel-plate',
      'drop-caramel-bulwark',
      'drop-tinplate-seal',
      'drop-tinplate-valve',
      'drop-spice-core',
      'drop-spice-ember',
      'drop-frost-shard',
      'drop-frost-marrow',
      'drop-boss-core',
    ];
    for (const id of dropIds) {
      expect(getMaterialIconUrl(id)).toMatch(new RegExp(`/ui/materials/${id}[.]webp$`));
    }
  });

  it('loads the new Merlot backgrounds without replacing the final bakery interior', async () => {
    const manager = new AssetLifecycleManager();
    const scope = manager.createScope('merlot-theater-test');
    try {
      const urls = await Promise.all(MERLOT_SIDE_STORY_SCRIPTS.map(({ backdrop }) =>
        acquireTheaterBackdrop(scope, backdrop!)));
      expect(urls.map((url) => url?.split('/').at(-1))).toEqual([
        'bg_merlot_cellar.webp', 'bg_merlot_cellar.webp', 'bg_merlot_cellar.webp',
        'bg_merlot_wetland_escape.webp', 'bg_bakery_courtyard_morning.webp', 'bg_bakery_counter_night.webp',
      ]);
    } finally {
      scope.dispose();
    }
  });

  it('lazy-loads wallpapers on demand via AssetScope LRU cache without loading unused presets', async () => {
    const mgr = new AssetLifecycleManager({ maxIdleLruEntries: 2 });
    const dayLoader = vi.fn(async () => 'url:day');
    const nightLoader = vi.fn(async () => 'url:night');
    const gardenLoader = vi.fn(async () => 'url:garden');
    const loungeLoader = vi.fn(async () => 'url:lounge');

    const overrides = {
      'patisserie-day': dayLoader,
      'patisserie-evening': nightLoader,
      'garden-terrace': gardenLoader,
      'command-lounge': loungeLoader,
    };

    const scope = mgr.createScope('home-view');
    const urlDay = await acquireHomeWallpaper(scope, 'patisserie-day', overrides);
    expect(urlDay).toBe('url:day');
    expect(dayLoader).toHaveBeenCalledTimes(1);
    expect(nightLoader).not.toHaveBeenCalled();
    expect(gardenLoader).not.toHaveBeenCalled();
    expect(loungeLoader).not.toHaveBeenCalled();

    const urlNight = await acquireHomeWallpaper(scope, 'patisserie-evening', overrides);
    expect(urlNight).toBe('url:night');
    expect(nightLoader).toHaveBeenCalledTimes(1);

    // Re-acquiring cached wallpaper hits cache without extra load
    const urlDayAgain = await acquireHomeWallpaper(scope, 'patisserie-day', overrides);
    expect(urlDayAgain).toBe('url:day');
    expect(dayLoader).toHaveBeenCalledTimes(1);

    scope.dispose();
    expect(mgr.getRefCount('wallpaper:patisserie-day')).toBe(0);
    expect(mgr.getRefCount('wallpaper:patisserie-evening')).toBe(0);
  });

  it('persists selected homeWallpaperId in localStorage and falls back safely on invalid values', () => {
    const initial = loadSaveData();
    expect(initial.homeWallpaperId).toBe(DEFAULT_HOME_WALLPAPER_ID);

    writeSaveData({
      ...initial,
      homeWallpaperId: 'patisserie-evening',
    });
    expect(loadSaveData().homeWallpaperId).toBe('patisserie-evening');

    localStorage.setItem(
      'dessert_defense_save_v1',
      JSON.stringify({ homeWallpaperId: 'corrupted-id', soundMuted: true }),
    );
    const recovered = loadSaveData();
    expect(recovered.homeWallpaperId).toBe(DEFAULT_HOME_WALLPAPER_ID);
    expect(recovered.soundMuted).toBe(true);
  });
});
