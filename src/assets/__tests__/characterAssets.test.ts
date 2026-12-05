import { describe, expect, it, vi } from 'vitest';
import { AssetLifecycleManager } from '../AssetLifecycleManager';
import { hasPortraitLoader, hasRigLoader, preloadBattleRigs } from '../characterAssets';
import { loadDeliveredRigBundle } from '../../render/rig/deliveredRigAssets';
import { loadOperatorRigBundle } from '../../render/rig/operatorCutoutAssets';
import { getRigDef } from '../../render/rig/rigRegistry';
import type { LoadedRigBundle } from '../../render/rig/rigCutoutLoader';

describe('preloadBattleRigs', () => {
  it('registers E1/E2 portraits and skeletal rigs for all 6 starter operators', () => {
    for (const assetId of ['croissant', 'souffle', 'macaron', 'pudding', 'blueberry', 'mint']) {
      expect(hasPortraitLoader(assetId)).toBe(true);
      expect(hasPortraitLoader(`${assetId}:e2`)).toBe(true);
      expect(hasRigLoader(assetId)).toBe(true);
    }
    expect(hasRigLoader('croissant_v2')).toBe(true);
    for (const ch1Id of ['sera', 'cayenne']) {
      expect(hasPortraitLoader(ch1Id)).toBe(true);
      expect(hasPortraitLoader(`${ch1Id}:e2`)).toBe(true);
    }
    expect(hasPortraitLoader('enemy-boss-ringpull')).toBe(true);
    expect(hasPortraitLoader('enemy-boss-canele')).toBe(true);
  });

  it('loads every Batch 1 cutout and expression through the existing rig bundles', async () => {
    // Supply image decoding in the Node test environment; Vite still resolves the real PNG imports.
    vi.stubGlobal('Image', class {
      width = 8;
      height = 8;
      onload?: () => void;
      set src(url: string) {
        expect(url).toMatch(/\.png$/);
        queueMicrotask(() => this.onload?.());
      }
    });
    try {
      for (const id of ['souffle', 'mint', 'cayenne'] as const) {
        const bundle = await (id === 'cayenne' ? loadDeliveredRigBundle(id) : loadOperatorRigBundle(id));
        try {
          expect(bundle.rigId).toBe(id);
          expect(Object.keys(bundle.parts).sort()).toEqual(
            getRigDef(id).bones.flatMap((bone) => bone.partId ? [bone.partId] : []).sort(),
          );
          expect(Object.keys(bundle.expressionHeads).sort()).toEqual(['blink', 'focus', 'happy', 'hurt']);
        } finally {
          bundle.dispose();
        }
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('only loads rig bundles for operators present in squadIds and disposes on scope exit', async () => {
    const mgr = new AssetLifecycleManager();
    const disposeCroissantV2 = vi.fn();
    const disposeSouffle = vi.fn();
    const disposeMacaron = vi.fn();
    const makeMockLoader = (rigId: string, disposeSpy: () => void) =>
      vi.fn(
        async (): Promise<LoadedRigBundle> => ({
          rigId,
          parts: {},
          expressionHeads: {},
          dispose: disposeSpy,
        }),
      );

    const croissantV2Loader = makeMockLoader('croissant_v2', disposeCroissantV2);
    const souffleLoader = makeMockLoader('souffle', disposeSouffle);
    const macaronLoader = makeMockLoader('macaron', disposeMacaron);
    const overrides = {
      croissant_v2: croissantV2Loader,
      souffle: souffleLoader,
      macaron: macaronLoader,
    };

    // 1. Squad without op-croissant -> loads only op-strawberry & op-macaron rigs
    const scopeNoCroissant = mgr.createScope('battle-1');
    const bundles1 = await preloadBattleRigs(
      scopeNoCroissant,
      ['op-strawberry', 'op-macaron'],
      overrides,
    );
    expect(Object.keys(bundles1).sort()).toEqual(['macaron', 'souffle']);
    expect(croissantV2Loader).not.toHaveBeenCalled();
    expect(souffleLoader).toHaveBeenCalledTimes(1);
    expect(macaronLoader).toHaveBeenCalledTimes(1);
    expect(mgr.getRefCount('rig:croissant_v2')).toBe(0);
    expect(mgr.getRefCount('rig:souffle')).toBe(1);
    expect(mgr.getRefCount('rig:macaron')).toBe(1);
    scopeNoCroissant.dispose();
    expect(mgr.getRefCount('rig:souffle')).toBe(0);
    expect(mgr.getRefCount('rig:macaron')).toBe(0);
    expect(disposeSouffle).toHaveBeenCalledTimes(1);
    expect(disposeMacaron).toHaveBeenCalledTimes(1);

    // 2. Squad containing op-croissant -> loads rig:croissant_v2 & rig:souffle once and releases on exit
    const scopeWithCroissant = mgr.createScope('battle-2');
    const bundles2 = await preloadBattleRigs(
      scopeWithCroissant,
      ['op-croissant', 'op-strawberry'],
      overrides,
    );
    expect(Object.keys(bundles2).sort()).toEqual(['croissant_v2', 'souffle']);
    expect(croissantV2Loader).toHaveBeenCalledTimes(1);
    expect(mgr.getRefCount('rig:croissant_v2')).toBe(1);

    scopeWithCroissant.dispose();
    expect(mgr.getRefCount('rig:croissant_v2')).toBe(0);
    expect(disposeCroissantV2).toHaveBeenCalledTimes(1);
  });
});
