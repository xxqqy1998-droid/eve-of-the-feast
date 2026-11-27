export type EvictionPolicy = 'immediate' | 'lru';

export interface AcquireOptions<T> {
  /**
   * 'immediate': dispose resource as soon as refCount hits 0 (used for heavy battle rig textures).
   * 'lru': keep up to maxIdleLruEntries in cache after refCount hits 0 (used for UI portraits).
   */
  eviction?: EvictionPolicy;
  /** Optional custom disposer invoked when entry is evicted/destroyed. */
  dispose?: (resource: T) => void;
}

export interface AssetLease<T> {
  readonly key: string;
  readonly resource: T;
  release: () => void;
}

export interface AssetEntrySnapshot {
  key: string;
  refCount: number;
  eviction: EvictionPolicy;
  status: 'loading' | 'ready';
  lastUsedAt: number;
}

export interface AssetManagerStats {
  activeCount: number;
  idleCount: number;
  loadingCount: number;
  totalLoadedCount: number;
  totalDisposedCount: number;
  entries: AssetEntrySnapshot[];
}

interface CacheEntry<T = unknown> {
  key: string;
  eviction: EvictionPolicy;
  refCount: number;
  lastUsedAt: number;
  resource?: T;
  promise?: Promise<T>;
  dispose?: (resource: T) => void;
}

/**
 * Reference-counted lazy asset lifecycle manager (Module F).
 * Ensures zero heavy texture loading at boot, deduplicates concurrent loads,
 * keeps UI portraits in a bounded LRU cache, and immediately destroys battle
 * textures when their refCount returns to zero.
 */
export class AssetLifecycleManager {
  private entries = new Map<string, CacheEntry<unknown>>();
  private maxIdleLruEntries: number;
  private tickCounter = 0;
  private totalLoadedCount = 0;
  private totalDisposedCount = 0;

  constructor(options: { maxIdleLruEntries?: number } = {}) {
    this.maxIdleLruEntries = Math.max(0, options.maxIdleLruEntries ?? 4);
  }

  public getRefCount(key: string): number {
    return this.entries.get(key)?.refCount ?? 0;
  }

  public isLoaded(key: string): boolean {
    const entry = this.entries.get(key);
    return Boolean(entry && entry.resource !== undefined);
  }

  public getStats(): AssetManagerStats {
    let activeCount = 0;
    let idleCount = 0;
    let loadingCount = 0;
    const entries: AssetEntrySnapshot[] = [];

    for (const entry of this.entries.values()) {
      const status: 'loading' | 'ready' = entry.resource !== undefined ? 'ready' : 'loading';
      if (status === 'loading') loadingCount++;
      if (entry.refCount > 0) activeCount++;
      else if (status === 'ready') idleCount++;

      entries.push({
        key: entry.key,
        refCount: entry.refCount,
        eviction: entry.eviction,
        status,
        lastUsedAt: entry.lastUsedAt,
      });
    }

    return {
      activeCount,
      idleCount,
      loadingCount,
      totalLoadedCount: this.totalLoadedCount,
      totalDisposedCount: this.totalDisposedCount,
      entries,
    };
  }

  public async acquire<T>(
    key: string,
    loader: () => Promise<T>,
    options: AcquireOptions<T> = {},
  ): Promise<AssetLease<T>> {
    const eviction = options.eviction ?? 'immediate';
    let entry = this.entries.get(key) as CacheEntry<T> | undefined;

    if (!entry) {
      entry = {
        key,
        eviction,
        refCount: 0,
        lastUsedAt: ++this.tickCounter,
        dispose: options.dispose,
      };
      this.entries.set(key, entry as CacheEntry<unknown>);
    } else {
      // Upgrade eviction policy to immediate only if existing is immediate; preserve explicit disposer
      if (options.dispose && !entry.dispose) {
        entry.dispose = options.dispose;
      }
      entry.lastUsedAt = ++this.tickCounter;
    }

    entry.refCount += 1;

    let released = false;
    const makeLease = (resource: T): AssetLease<T> => ({
      key,
      resource,
      release: () => {
        if (released) return;
        released = true;
        this.releaseKey(key);
      },
    });

    if (entry.resource !== undefined) {
      return makeLease(entry.resource);
    }

    let pending = entry.promise;
    if (!pending) {
      const targetEntry = entry;
      pending = loader()
        .then((res) => {
          targetEntry.resource = res;
          targetEntry.promise = undefined;
          targetEntry.lastUsedAt = ++this.tickCounter;
          this.totalLoadedCount += 1;
          return res;
        })
        .catch((err) => {
          // Roll back cache entry on failure so subsequent retries can try again
          targetEntry.promise = undefined;
          if (this.entries.get(key) === (targetEntry as CacheEntry<unknown>)) {
            this.entries.delete(key);
          }
          throw err;
        });
      targetEntry.promise = pending;
    }

    try {
      const resource = await pending;
      return makeLease(resource);
    } catch (err) {
      released = true;
      if (entry.refCount > 0) {
        entry.refCount -= 1;
      }
      throw err;
    }
  }

  private releaseKey(key: string): void {
    const entry = this.entries.get(key);
    if (!entry) return;

    entry.refCount = Math.max(0, entry.refCount - 1);
    entry.lastUsedAt = ++this.tickCounter;

    if (entry.refCount > 0 || entry.promise) {
      return;
    }

    if (entry.eviction === 'immediate') {
      this.disposeEntry(entry);
    } else {
      this.enforceLruBudget();
    }
  }

  private enforceLruBudget(): void {
    const idleLruEntries = Array.from(this.entries.values())
      .filter((e) => e.refCount === 0 && e.eviction === 'lru' && e.resource !== undefined)
      .sort((a, b) => a.lastUsedAt - b.lastUsedAt);

    while (idleLruEntries.length > this.maxIdleLruEntries) {
      const victim = idleLruEntries.shift();
      if (victim) {
        this.disposeEntry(victim);
      }
    }
  }

  private disposeEntry(entry: CacheEntry<unknown>): void {
    this.entries.delete(entry.key);
    if (entry.resource !== undefined) {
      try {
        entry.dispose?.(entry.resource);
      } finally {
        this.totalDisposedCount += 1;
      }
    }
  }

  /**
   * Creates a scoped lease container (e.g. per BattleView or React component).
   * Calling scope.dispose() releases all held leases and safely cancels any
   * in-flight acquisitions that resolve after disposal.
   */
  public createScope(scopeId: string): AssetScope {
    return new AssetScope(this, scopeId);
  }

  /** Flushes all unreferenced idle LRU entries immediately. */
  public flushIdle(): number {
    let flushed = 0;
    for (const entry of Array.from(this.entries.values())) {
      if (entry.refCount === 0 && entry.resource !== undefined) {
        this.disposeEntry(entry);
        flushed += 1;
      }
    }
    return flushed;
  }

  /** Resets manager state (primarily for tests). */
  public reset(): void {
    for (const entry of Array.from(this.entries.values())) {
      if (entry.resource !== undefined) {
        this.disposeEntry(entry);
      } else {
        this.entries.delete(entry.key);
      }
    }
    this.tickCounter = 0;
    this.totalLoadedCount = 0;
    this.totalDisposedCount = 0;
  }
}

export class AssetScope {
  private readonly manager: AssetLifecycleManager;
  public readonly scopeId: string;
  private leases: AssetLease<unknown>[] = [];
  private disposed = false;

  constructor(manager: AssetLifecycleManager, scopeId: string) {
    this.manager = manager;
    this.scopeId = scopeId;
  }

  public isDisposed(): boolean {
    return this.disposed;
  }

  public async acquire<T>(
    key: string,
    loader: () => Promise<T>,
    options: AcquireOptions<T> = {},
  ): Promise<T> {
    const lease = await this.manager.acquire(key, loader, options);
    if (this.disposed) {
      lease.release();
      throw new Error(`AssetScope "${this.scopeId}" disposed while acquiring "${key}"`);
    }
    this.leases.push(lease as AssetLease<unknown>);
    return lease.resource;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    const toRelease = this.leases.splice(0);
    for (const lease of toRelease) {
      lease.release();
    }
  }
}

export const assetLifecycleManager = new AssetLifecycleManager({
  maxIdleLruEntries: 4,
});
