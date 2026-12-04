import { defaultContentRegistry } from '../data/contentRegistry';
import { OPERATOR_MAP } from '../data/operators';
import { DELIVERED_RIG_IDS } from '../data/starterOperatorProfiles';
import type { LoadedRigBundle } from '../render/rig/rigCutoutLoader';
import type { AssetScope } from './AssetLifecycleManager';

export type PortraitLoader = () => Promise<string>;
export type RigBundleLoader = () => Promise<LoadedRigBundle>;

function makeLazyPortraitLoader(importer: () => Promise<{ default: string }>): PortraitLoader {
  return async () => {
    const mod = await importer();
    const url = mod.default;
    if (typeof Image !== 'undefined') {
      await new Promise<void>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve();
        img.onerror = () => reject(new Error(`Failed to decode portrait: ${url}`));
        img.src = url;
      });
    }
    return url;
  };
}

const starterPortraitImporters = import.meta.glob<{ default: string }>('./characters/basic-*/portrait.webp');

const PORTRAIT_LOADERS: Record<string, PortraitLoader> = {
  ...Object.fromEntries(Object.entries(starterPortraitImporters).map(([path, importer]) => [
    path.split('/')[2], makeLazyPortraitLoader(importer),
  ])),
  croissant: makeLazyPortraitLoader(() => import('./characters/croissant/portrait.webp')),
  'croissant:e2': makeLazyPortraitLoader(() => import('./characters/croissant/portrait_e2.webp')),
  souffle: makeLazyPortraitLoader(() => import('./characters/souffle/portrait.webp')),
  'souffle:e2': makeLazyPortraitLoader(() => import('./characters/souffle/portrait_e2.webp')),
  macaron: makeLazyPortraitLoader(() => import('./characters/macaron/portrait.webp')),
  'macaron:e2': makeLazyPortraitLoader(() => import('./characters/macaron/portrait_e2.webp')),
  pudding: makeLazyPortraitLoader(() => import('./characters/pudding/portrait.webp')),
  'pudding:e2': makeLazyPortraitLoader(() => import('./characters/pudding/portrait_e2.webp')),
  blueberry: makeLazyPortraitLoader(() => import('./characters/blueberry/portrait.webp')),
  'blueberry:e2': makeLazyPortraitLoader(() => import('./characters/blueberry/portrait_e2.webp')),
  mint: makeLazyPortraitLoader(() => import('./characters/mint/portrait.webp')),
  'mint:e2': makeLazyPortraitLoader(() => import('./characters/mint/portrait_e2.webp')),
  sera: makeLazyPortraitLoader(() => import('./characters/sera/portrait.webp')),
  'sera:e2': makeLazyPortraitLoader(() => import('./characters/sera/portrait_e2.webp')),
  cayenne: makeLazyPortraitLoader(() => import('./characters/cayenne/portrait.webp')),
  'cayenne:e2': makeLazyPortraitLoader(() => import('./characters/cayenne/portrait_e2.webp')),
  merlot: makeLazyPortraitLoader(() => import('./characters/merlot/portrait.webp')),
  'merlot:e2': makeLazyPortraitLoader(() => import('./characters/merlot/portrait_e2.webp')),
  anise: makeLazyPortraitLoader(() => import('./characters/anise/portrait.webp')),
  'anise:e2': makeLazyPortraitLoader(() => import('./characters/anise/portrait_e2.webp')),
  ginger: makeLazyPortraitLoader(() => import('./characters/ginger/portrait.webp')),
  'ginger:e2': makeLazyPortraitLoader(() => import('./characters/ginger/portrait_e2.webp')),
  cassia: makeLazyPortraitLoader(() => import('./characters/cassia/portrait.webp')),
  'cassia:e2': makeLazyPortraitLoader(() => import('./characters/cassia/portrait_e2.webp')),
  cumin: makeLazyPortraitLoader(() => import('./characters/cumin/portrait.webp')),
  'cumin:e2': makeLazyPortraitLoader(() => import('./characters/cumin/portrait_e2.webp')),
  misha: makeLazyPortraitLoader(() => import('./characters/misha/portrait.webp')),
  huajiao: makeLazyPortraitLoader(() => import('./characters/huajiao/portrait.webp')),
  'enemy-boss-ringpull': makeLazyPortraitLoader(
    () => import('./enemies/boss_ringpull_portrait.webp'),
  ),
  'enemy-boss-canele': makeLazyPortraitLoader(
    () => import('./enemies/boss_canele_portrait.webp'),
  ),
  'enemy-boss-salami': makeLazyPortraitLoader(
    () => import('./enemies/boss_salami_portrait.webp'),
  ),
  'boss_salami:expr_normal': makeLazyPortraitLoader(() => import('./enemies/boss_salami_expr_normal.webp')),
  'boss_salami:expr_focus': makeLazyPortraitLoader(() => import('./enemies/boss_salami_expr_focus.webp')),
  'boss_salami:expr_hurt': makeLazyPortraitLoader(() => import('./enemies/boss_salami_expr_hurt.webp')),
  'boss_salami:expr_surprised': makeLazyPortraitLoader(() => import('./enemies/boss_salami_expr_surprised.webp')),
  'enemy-can-hotpot': makeLazyPortraitLoader(
    () => import('./enemies/codex/enemy-can-hotpot.webp?no-inline'),
  ),
  'croissant:expr_normal': makeLazyPortraitLoader(() => import('./characters/croissant/expr_normal.webp')),
  'croissant:expr_happy': makeLazyPortraitLoader(() => import('./characters/croissant/expr_happy.webp')),
  'croissant:expr_focus': makeLazyPortraitLoader(() => import('./characters/croissant/expr_focus.webp')),
  'croissant:expr_surprised': makeLazyPortraitLoader(() => import('./characters/croissant/expr_surprised.webp')),
  'sera:expr_normal': makeLazyPortraitLoader(() => import('./characters/sera/expr_normal.webp')),
  'sera:expr_happy': makeLazyPortraitLoader(() => import('./characters/sera/expr_happy.webp')),
  'sera:expr_focus': makeLazyPortraitLoader(() => import('./characters/sera/expr_focus.webp')),
  'sera:expr_surprised': makeLazyPortraitLoader(() => import('./characters/sera/expr_surprised.webp')),
  'cayenne:expr_normal': makeLazyPortraitLoader(() => import('./characters/cayenne/expr_normal.webp')),
  'cayenne:expr_happy': makeLazyPortraitLoader(() => import('./characters/cayenne/expr_happy.webp')),
  'cayenne:expr_focus': makeLazyPortraitLoader(() => import('./characters/cayenne/expr_focus.webp')),
  'cayenne:expr_surprised': makeLazyPortraitLoader(() => import('./characters/cayenne/expr_surprised.webp')),
  'boss_ringpull:expr_normal': makeLazyPortraitLoader(() => import('./enemies/boss_ringpull_expr_normal.webp')),
  'boss_ringpull:expr_happy': makeLazyPortraitLoader(() => import('./enemies/boss_ringpull_expr_happy.webp')),
  'boss_ringpull:expr_focus': makeLazyPortraitLoader(() => import('./enemies/boss_ringpull_expr_focus.webp')),
  'boss_ringpull:expr_surprised': makeLazyPortraitLoader(() => import('./enemies/boss_ringpull_expr_surprised.webp')),
  'souffle:expr_normal': makeLazyPortraitLoader(() => import('./characters/souffle/expr_normal.webp')),
  'souffle:expr_happy': makeLazyPortraitLoader(() => import('./characters/souffle/expr_happy.webp')),
  'souffle:expr_focus': makeLazyPortraitLoader(() => import('./characters/souffle/expr_focus.webp')),
  'souffle:expr_surprised': makeLazyPortraitLoader(() => import('./characters/souffle/expr_surprised.webp')),
  'macaron:expr_normal': makeLazyPortraitLoader(() => import('./characters/macaron/expr_normal.webp')),
  'macaron:expr_happy': makeLazyPortraitLoader(() => import('./characters/macaron/expr_happy.webp')),
  'macaron:expr_focus': makeLazyPortraitLoader(() => import('./characters/macaron/expr_focus.webp')),
  'macaron:expr_surprised': makeLazyPortraitLoader(() => import('./characters/macaron/expr_surprised.webp')),
  'pudding:expr_normal': makeLazyPortraitLoader(() => import('./characters/pudding/expr_normal.webp')),
  'pudding:expr_happy': makeLazyPortraitLoader(() => import('./characters/pudding/expr_happy.webp')),
  'pudding:expr_focus': makeLazyPortraitLoader(() => import('./characters/pudding/expr_focus.webp')),
  'pudding:expr_surprised': makeLazyPortraitLoader(() => import('./characters/pudding/expr_surprised.webp')),
  'blueberry:expr_normal': makeLazyPortraitLoader(() => import('./characters/blueberry/expr_normal.webp')),
  'blueberry:expr_happy': makeLazyPortraitLoader(() => import('./characters/blueberry/expr_happy.webp')),
  'blueberry:expr_focus': makeLazyPortraitLoader(() => import('./characters/blueberry/expr_focus.webp')),
  'blueberry:expr_surprised': makeLazyPortraitLoader(() => import('./characters/blueberry/expr_surprised.webp')),
  'mint:expr_normal': makeLazyPortraitLoader(() => import('./characters/mint/expr_normal.webp')),
  'mint:expr_happy': makeLazyPortraitLoader(() => import('./characters/mint/expr_happy.webp')),
  'mint:expr_focus': makeLazyPortraitLoader(() => import('./characters/mint/expr_focus.webp')),
  'mint:expr_surprised': makeLazyPortraitLoader(() => import('./characters/mint/expr_surprised.webp')),
  'merlot:expr_normal': makeLazyPortraitLoader(() => import('./characters/merlot/expr_normal.webp')),
  'merlot:expr_happy': makeLazyPortraitLoader(() => import('./characters/merlot/expr_happy.webp')),
  'merlot:expr_focus': makeLazyPortraitLoader(() => import('./characters/merlot/expr_focus.webp')),
  'merlot:expr_surprised': makeLazyPortraitLoader(() => import('./characters/merlot/expr_surprised.webp')),
  'anise:expr_normal': makeLazyPortraitLoader(() => import('./characters/anise/expr_normal.webp')),
  'anise:expr_happy': makeLazyPortraitLoader(() => import('./characters/anise/expr_happy.webp')),
  'anise:expr_focus': makeLazyPortraitLoader(() => import('./characters/anise/expr_focus.webp')),
  'anise:expr_surprised': makeLazyPortraitLoader(() => import('./characters/anise/expr_surprised.webp')),
  'ginger:expr_normal': makeLazyPortraitLoader(() => import('./characters/ginger/expr_normal.webp')),
  'ginger:expr_happy': makeLazyPortraitLoader(() => import('./characters/ginger/expr_happy.webp')),
  'ginger:expr_focus': makeLazyPortraitLoader(() => import('./characters/ginger/expr_focus.webp')),
  'ginger:expr_surprised': makeLazyPortraitLoader(() => import('./characters/ginger/expr_surprised.webp')),
  'cassia:expr_normal': makeLazyPortraitLoader(() => import('./characters/cassia/expr_normal.webp')),
  'cassia:expr_happy': makeLazyPortraitLoader(() => import('./characters/cassia/expr_happy.webp')),
  'cassia:expr_focus': makeLazyPortraitLoader(() => import('./characters/cassia/expr_focus.webp')),
  'cassia:expr_surprised': makeLazyPortraitLoader(() => import('./characters/cassia/expr_surprised.webp')),
  'cumin:expr_normal': makeLazyPortraitLoader(() => import('./characters/cumin/expr_normal.webp')),
  'cumin:expr_happy': makeLazyPortraitLoader(() => import('./characters/cumin/expr_happy.webp')),
  'cumin:expr_focus': makeLazyPortraitLoader(() => import('./characters/cumin/expr_focus.webp')),
  'cumin:expr_surprised': makeLazyPortraitLoader(() => import('./characters/cumin/expr_surprised.webp')),
  'misha:expr_normal': makeLazyPortraitLoader(() => import('./characters/misha/expr_normal.webp')),
  'misha:expr_happy': makeLazyPortraitLoader(() => import('./characters/misha/expr_happy.webp')),
  'misha:expr_focus': makeLazyPortraitLoader(() => import('./characters/misha/expr_focus.webp')),
  'misha:expr_surprised': makeLazyPortraitLoader(() => import('./characters/misha/expr_surprised.webp')),
  'boss_canele:expr_normal': makeLazyPortraitLoader(() => import('./enemies/boss_canele_expr_normal.webp')),
  'boss_canele:expr_focus': makeLazyPortraitLoader(() => import('./enemies/boss_canele_expr_focus.webp')),
  'boss_canele:expr_hurt': makeLazyPortraitLoader(() => import('./enemies/boss_canele_expr_hurt.webp')),
  'boss_canele:expr_surprised': makeLazyPortraitLoader(() => import('./enemies/boss_canele_expr_surprised.webp')),
  'can_biscuit:expr_focus': makeLazyPortraitLoader(() => import('./enemies/can_biscuit_expr_focus.webp')),
  'can_biscuit:expr_hurt': makeLazyPortraitLoader(() => import('./enemies/can_biscuit_expr_hurt.webp')),
};

const RIG_LOADERS: Record<string, RigBundleLoader> = {
  croissant: async () => {
    const mod = await import('../render/rig/croissantCutoutAssets');
    return mod.loadCroissantRigBundle();
  },
  croissant_v2: async () => {
    const mod = await import('../render/rig/croissantV2CutoutAssets');
    return mod.loadCroissantV2RigBundle();
  },
  souffle: async () => {
    const mod = await import('../render/rig/operatorCutoutAssets');
    return mod.loadOperatorRigBundle('souffle');
  },
  macaron: async () => {
    const mod = await import('../render/rig/operatorCutoutAssets');
    return mod.loadOperatorRigBundle('macaron');
  },
  pudding: async () => {
    const mod = await import('../render/rig/operatorCutoutAssets');
    return mod.loadOperatorRigBundle('pudding');
  },
  blueberry: async () => {
    const mod = await import('../render/rig/operatorCutoutAssets');
    return mod.loadOperatorRigBundle('blueberry');
  },
  mint: async () => {
    const mod = await import('../render/rig/operatorCutoutAssets');
    return mod.loadOperatorRigBundle('mint');
  },
  ...Object.fromEntries(DELIVERED_RIG_IDS.map((rigId) => [rigId, async () => {
    const { loadDeliveredRigBundle } = await import('../render/rig/deliveredRigAssets');
    return loadDeliveredRigBundle(rigId);
  }])),
};

const BUILTIN_PORTRAIT_IDS = new Set(Object.keys(PORTRAIT_LOADERS));
const BUILTIN_RIG_IDS = new Set(Object.keys(RIG_LOADERS));

export function registerRuntimePortrait(portraitId: string, url: string): void {
  if (!portraitId || !url || BUILTIN_PORTRAIT_IDS.has(portraitId)) return;
  PORTRAIT_LOADERS[portraitId] = async () => url;
}

export function registerRuntimeRigLoader(rigId: string, loader: RigBundleLoader): void {
  if (!rigId || BUILTIN_RIG_IDS.has(rigId)) return;
  RIG_LOADERS[rigId] = loader;
}

export function getBuiltinRigLoader(rigId: string): RigBundleLoader | undefined {
  return BUILTIN_RIG_IDS.has(rigId) ? RIG_LOADERS[rigId] : undefined;
}

export function clearRuntimeAssetLoaders(): void {
  for (const id of Object.keys(PORTRAIT_LOADERS)) {
    if (!BUILTIN_PORTRAIT_IDS.has(id)) delete PORTRAIT_LOADERS[id];
  }
  for (const id of Object.keys(RIG_LOADERS)) {
    if (!BUILTIN_RIG_IDS.has(id)) delete RIG_LOADERS[id];
  }
}

export function hasPortraitLoader(portraitId?: string): boolean {
  return Boolean(portraitId && PORTRAIT_LOADERS[portraitId]);
}

export function hasRigLoader(rigId?: string): boolean {
  return Boolean(rigId && RIG_LOADERS[rigId]);
}

export async function acquireOperatorPortrait(
  scope: AssetScope,
  portraitId: string,
): Promise<string> {
  const loader = PORTRAIT_LOADERS[portraitId];
  if (!loader) {
    throw new Error(`No portrait loader registered for "${portraitId}"`);
  }
  return scope.acquire(`portrait:${portraitId}`, loader, {
    eviction: 'lru',
  });
}

export async function acquireRigBundle(
  scope: AssetScope,
  rigId: string,
  customLoader?: RigBundleLoader,
): Promise<LoadedRigBundle> {
  const loader = customLoader ?? RIG_LOADERS[rigId];
  if (!loader) {
    throw new Error(`No rig loader registered for "${rigId}"`);
  }
  return scope.acquire(`rig:${rigId}`, loader, {
    eviction: 'immediate',
    dispose: (bundle) => bundle.dispose(),
  });
}

/**
 * Preloads only the 2D skeletal rig bundles required by the active squad,
 * ensuring unused operators/mods never consume texture memory during battle.
 */
export async function preloadBattleRigs(
  scope: AssetScope,
  squadIds: string[],
  loaderOverrides?: Record<string, RigBundleLoader>,
): Promise<Record<string, LoadedRigBundle>> {
  const neededRigIds = Array.from(
    new Set(
      squadIds
        .map((opId) => {
          const def = Object.hasOwn(OPERATOR_MAP, opId)
            ? OPERATOR_MAP[opId]
            : defaultContentRegistry.getOperator(opId);
          return def?.visual.rigId;
        })
        .filter((rigId): rigId is string => Boolean(rigId && (loaderOverrides?.[rigId] ?? RIG_LOADERS[rigId]))),
    ),
  );

  const entries = await Promise.all(
    neededRigIds.map(async (rigId) => {
      const bundle = await acquireRigBundle(scope, rigId, loaderOverrides?.[rigId]);
      return [rigId, bundle] as const;
    }),
  );

  return Object.fromEntries(entries);
}
