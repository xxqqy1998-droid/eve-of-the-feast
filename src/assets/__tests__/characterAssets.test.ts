import { describe, expect, it, vi } from 'vitest';
import { AssetLifecycleManager } from '../AssetLifecycleManager';
import { preloadBattleRigs } from '../characterAssets';
import type { LoadedRigBundle } from '../../render/rig/croissantCutoutAssets';

describe('preloadBattleRigs', () => {
  it('only loads rig bundles for operators present in squadIds and disposes on scope exit', async () => {
    const mgr = new AssetLifecycleManager();
    const disposeCroissant = vi.fn();
    const croissantLoader = vi.fn(
      async (): Promise<LoadedRigBundle> => ({
        rigId: 'croissant',
        parts: {},
        expressionHeads: {},
        dispose: disposeCroissant,
      }),
    );

    // 1. Squad without op-croissant -> zero rig bundles loaded
    const scopeNoCroissant = mgr.createScope('battle-1');
    const bundles1 = await preloadBattleRigs(
      scopeNoCroissant,
      ['op-strawberry', 'op-macaron'],
      { croissant: croissantLoader },
    );
    expect(Object.keys(bundles1)).toEqual([]);
    expect(croissantLoader).not.toHaveBeenCalled();
    expect(mgr.getRefCount('rig:croissant')).toBe(0);
    scopeNoCroissant.dispose();

    // 2. Squad containing op-croissant -> loads rig:croissant once and releases on exit
    const scopeWithCroissant = mgr.createScope('battle-2');
    const bundles2 = await preloadBattleRigs(
      scopeWithCroissant,
      ['op-croissant', 'op-strawberry'],
      { croissant: croissantLoader },
    );
    expect(Object.keys(bundles2)).toEqual(['croissant']);
    expect(croissantLoader).toHaveBeenCalledTimes(1);
    expect(mgr.getRefCount('rig:croissant')).toBe(1);

    scopeWithCroissant.dispose();
    expect(mgr.getRefCount('rig:croissant')).toBe(0);
    expect(disposeCroissant).toHaveBeenCalledTimes(1);
  });
});
