import { describe, expect, it, vi } from 'vitest';
import { AssetLifecycleManager } from '../AssetLifecycleManager';
import { hasPortraitLoader, hasRigLoader, preloadBattleRigs } from '../characterAssets';
import type { LoadedRigBundle } from '../../render/rig/rigCutoutLoader';

describe('preloadBattleRigs', () => {
  it('registers E1/E2 portraits and skeletal rigs for all 6 starter operators', () => {
    for (const assetId of ['croissant', 'souffle', 'macaron', 'pudding', 'blueberry', 'mint']) {
      expect(hasPortraitLoader(assetId)).toBe(true);
      expect(hasPortraitLoader(`${assetId}:e2`)).toBe(true);
      expect(hasRigLoader(assetId)).toBe(true);
    }
    for (const ch1Id of ['sera', 'cayenne']) {
      expect(hasPortraitLoader(ch1Id)).toBe(true);
      expect(hasPortraitLoader(`${ch1Id}:e2`)).toBe(true);
    }
    expect(hasPortraitLoader('enemy-boss-ringpull')).toBe(true);
    expect(hasPortraitLoader('enemy-boss-canele')).toBe(true);
  });

  it('only loads rig bundles for operators present in squadIds and disposes on scope exit', async () => {
    const mgr = new AssetLifecycleManager();
    const disposeCroissant = vi.fn();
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

    const croissantLoader = makeMockLoader('croissant', disposeCroissant);
    const souffleLoader = makeMockLoader('souffle', disposeSouffle);
    const macaronLoader = makeMockLoader('macaron', disposeMacaron);
    const overrides = {
      croissant: croissantLoader,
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
    expect(croissantLoader).not.toHaveBeenCalled();
    expect(souffleLoader).toHaveBeenCalledTimes(1);
    expect(macaronLoader).toHaveBeenCalledTimes(1);
    expect(mgr.getRefCount('rig:croissant')).toBe(0);
    expect(mgr.getRefCount('rig:souffle')).toBe(1);
    expect(mgr.getRefCount('rig:macaron')).toBe(1);
    scopeNoCroissant.dispose();
    expect(mgr.getRefCount('rig:souffle')).toBe(0);
    expect(mgr.getRefCount('rig:macaron')).toBe(0);
    expect(disposeSouffle).toHaveBeenCalledTimes(1);
    expect(disposeMacaron).toHaveBeenCalledTimes(1);

    // 2. Squad containing op-croissant -> loads rig:croissant & rig:souffle once and releases on exit
    const scopeWithCroissant = mgr.createScope('battle-2');
    const bundles2 = await preloadBattleRigs(
      scopeWithCroissant,
      ['op-croissant', 'op-strawberry'],
      overrides,
    );
    expect(Object.keys(bundles2).sort()).toEqual(['croissant', 'souffle']);
    expect(croissantLoader).toHaveBeenCalledTimes(1);
    expect(mgr.getRefCount('rig:croissant')).toBe(1);

    scopeWithCroissant.dispose();
    expect(mgr.getRefCount('rig:croissant')).toBe(0);
    expect(disposeCroissant).toHaveBeenCalledTimes(1);
  });
});
