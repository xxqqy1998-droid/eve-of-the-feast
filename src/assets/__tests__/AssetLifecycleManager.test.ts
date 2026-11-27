import { describe, expect, it, vi } from 'vitest';
import { AssetLifecycleManager } from '../AssetLifecycleManager';

describe('AssetLifecycleManager', () => {
  it('deduplicates concurrent loads and tracks refCount until released', async () => {
    const mgr = new AssetLifecycleManager({ maxIdleLruEntries: 2 });
    const disposeSpy = vi.fn();
    let resolveLoader!: (val: { id: string }) => void;
    const loader = vi.fn(
      () =>
        new Promise<{ id: string }>((resolve) => {
          resolveLoader = resolve;
        }),
    );

    const p1 = mgr.acquire('rig:croissant', loader, {
      eviction: 'immediate',
      dispose: disposeSpy,
    });
    const p2 = mgr.acquire('rig:croissant', loader, {
      eviction: 'immediate',
      dispose: disposeSpy,
    });

    expect(loader).toHaveBeenCalledTimes(1);
    expect(mgr.getRefCount('rig:croissant')).toBe(2);

    resolveLoader({ id: 'croissant-tex' });
    const [lease1, lease2] = await Promise.all([p1, p2]);

    expect(lease1.resource).toBe(lease2.resource);
    expect(mgr.isLoaded('rig:croissant')).toBe(true);

    lease1.release();
    lease1.release(); // idempotent double release should not over-decrement
    expect(mgr.getRefCount('rig:croissant')).toBe(1);
    expect(disposeSpy).not.toHaveBeenCalled();

    lease2.release();
    expect(mgr.getRefCount('rig:croissant')).toBe(0);
    expect(mgr.isLoaded('rig:croissant')).toBe(false);
    expect(disposeSpy).toHaveBeenCalledTimes(1);
    expect(disposeSpy).toHaveBeenCalledWith({ id: 'croissant-tex' });
  });

  it('keeps idle LRU portraits within capacity and evicts oldest unused entries', async () => {
    const mgr = new AssetLifecycleManager({ maxIdleLruEntries: 2 });
    const disposed: string[] = [];

    const l1 = await mgr.acquire('portrait:a', async () => 'img-a', {
      eviction: 'lru',
      dispose: (v) => disposed.push(v),
    });
    const l2 = await mgr.acquire('portrait:b', async () => 'img-b', {
      eviction: 'lru',
      dispose: (v) => disposed.push(v),
    });
    l1.release();
    l2.release();

    // Touch 'a' again so 'b' becomes oldest idle
    const l1Again = await mgr.acquire('portrait:a', async () => 'img-a-new', {
      eviction: 'lru',
      dispose: (v) => disposed.push(v),
    });
    expect(l1Again.resource).toBe('img-a');
    l1Again.release();

    // Loading 'c' should evict 'b' once 'c' is released
    const l3 = await mgr.acquire('portrait:c', async () => 'img-c', {
      eviction: 'lru',
      dispose: (v) => disposed.push(v),
    });
    l3.release();

    expect(disposed).toEqual(['img-b']);
    expect(mgr.isLoaded('portrait:a')).toBe(true);
    expect(mgr.isLoaded('portrait:b')).toBe(false);
    expect(mgr.isLoaded('portrait:c')).toBe(true);
  });

  it('releases scope resources cleanly even if scope disposes mid-load', async () => {
    const mgr = new AssetLifecycleManager();
    const disposeSpy = vi.fn();
    let resolveLoad!: (v: string) => void;

    const scope = mgr.createScope('battle-1');
    const pending = scope.acquire(
      'rig:boss',
      () =>
        new Promise<string>((resolve) => {
          resolveLoad = resolve;
        }),
      { eviction: 'immediate', dispose: disposeSpy },
    );

    // Unmount / exit battle before async texture load finishes
    scope.dispose();
    resolveLoad('boss-atlas');

    await expect(pending).rejects.toThrow(/disposed/);
    expect(mgr.getRefCount('rig:boss')).toBe(0);
    expect(disposeSpy).toHaveBeenCalledTimes(1);
    expect(disposeSpy).toHaveBeenCalledWith('boss-atlas');
  });
});
