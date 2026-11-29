export type TauriInvokeFn = <T = unknown>(
  cmd: string,
  args?: Record<string, unknown>,
) => Promise<T>;

export interface LocalModFileBytes {
  path: string;
  bytes: number[];
}

export type LocalModDiskEntry =
  | { kind: 'zip'; name: string; bytes: number[] }
  | { kind: 'directory'; name: string; files: LocalModFileBytes[] };

export interface StorageAdapter {
  isDesktop: boolean;
  readSavePayload(): string | null;
  readSavePayloadAsync(): Promise<string | null>;
  writeSavePayload(payload: string): void;
  clearSavePayload(): void;
}

export interface FileSystemAdapter {
  isDesktop: boolean;
  scanLocalMods(): Promise<LocalModDiskEntry[]>;
}

export const DEFAULT_SAVE_STORAGE_KEY = 'dessert_defense_save_v1';

function getLocalStorage(): Storage | null {
  try {
    return (globalThis as { localStorage?: Storage }).localStorage ?? null;
  } catch {
    return null;
  }
}

function readLocalStorage(storageKey: string): string | null {
  const storage = getLocalStorage();
  if (!storage) return null;
  try {
    return storage.getItem(storageKey);
  } catch {
    return null;
  }
}

function writeLocalStorage(storageKey: string, payload: string): void {
  const storage = getLocalStorage();
  if (!storage) return;
  try {
    storage.setItem(storageKey, payload);
  } catch {
    // Ignore quota or storage restriction errors.
  }
}

function clearLocalStorage(storageKey: string): void {
  const storage = getLocalStorage();
  if (!storage) return;
  try {
    storage.removeItem(storageKey);
  } catch {
    // Ignore storage restriction errors.
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isNumberArray(value: unknown): value is number[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === 'number');
}

function isLocalModDiskEntry(value: unknown): value is LocalModDiskEntry {
  if (!isRecord(value) || typeof value.name !== 'string') return false;
  if (value.kind === 'zip') return isNumberArray(value.bytes);
  if (value.kind === 'directory') {
    return Array.isArray(value.files) && value.files.every((file) =>
      isRecord(file) && typeof file.path === 'string' && isNumberArray(file.bytes));
  }
  return false;
}

export function getTauriInvoke(): TauriInvokeFn | null {
  const internals = (globalThis as {
    __TAURI_INTERNALS__?: { invoke?: unknown };
  }).__TAURI_INTERNALS__;
  const invoke = internals?.invoke;
  return typeof invoke === 'function' ? (invoke as TauriInvokeFn) : null;
}

function resolveInvoke(invokeOverride?: TauriInvokeFn | null): TauriInvokeFn | null {
  return invokeOverride === undefined ? getTauriInvoke() : invokeOverride;
}

function settleQuietly(result: unknown): void {
  if (result && typeof (result as Promise<unknown>).catch === 'function') {
    (result as Promise<unknown>).catch(() => {
      // Desktop writes are best-effort; localStorage already holds the payload.
    });
  }
}

export function createStorageAdapter(
  storageKey: string = DEFAULT_SAVE_STORAGE_KEY,
  invokeOverride?: TauriInvokeFn | null,
): StorageAdapter {
  const invoke = resolveInvoke(invokeOverride);
  const isDesktop = invoke !== null;

  const readLocal = () => readLocalStorage(storageKey);

  return {
    isDesktop,
    readSavePayload: readLocal,
    async readSavePayloadAsync() {
      if (!invoke) return readLocal();
      try {
        const payload = await invoke<string | null>('read_save_with_backup');
        if (typeof payload === 'string' && payload.length > 0) return payload;
      } catch {
        // Fall back to the browser copy when the desktop read fails.
      }
      return readLocal();
    },
    writeSavePayload(payload: string) {
      writeLocalStorage(storageKey, payload);
      if (!invoke) return;
      try {
        settleQuietly(invoke('write_save_atomic', { payload }));
      } catch {
        // Never surface unhandled desktop write failures to the game loop.
      }
    },
    clearSavePayload() {
      clearLocalStorage(storageKey);
    },
  };
}

export function createFileSystemAdapter(invokeOverride?: TauriInvokeFn | null): FileSystemAdapter {
  const invoke = resolveInvoke(invokeOverride);
  return {
    isDesktop: invoke !== null,
    async scanLocalMods() {
      if (!invoke) return [];
      try {
        const entries = await invoke<LocalModDiskEntry[]>('scan_local_mods_dir');
        return Array.isArray(entries) ? entries.filter(isLocalModDiskEntry) : [];
      } catch {
        return [];
      }
    },
  };
}

export const storageAdapter: StorageAdapter = createStorageAdapter();
export const fileSystemAdapter: FileSystemAdapter = createFileSystemAdapter();
