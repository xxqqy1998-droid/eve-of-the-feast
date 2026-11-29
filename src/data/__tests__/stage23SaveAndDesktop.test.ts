import { renderToString } from 'react-dom/server';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INITIAL_OPERATOR_IDS } from '../basicOperators';
import { DEFAULT_BATTLE_KEYBINDINGS } from '../keybindings';
import type { DessertModPackage, InstalledModEntry } from '../modTypes';
import { buildZipArchive, exportModPackageToZip, readZipEntries } from '../modZip';
import {
  CURRENT_SAVE_VERSION,
  createDefaultSaveData,
  exportSaveJson,
  hydrateDesktopSave,
  importSaveJson,
  loadDesktopLocalMods,
  loadSaveData,
  migrateSaveData,
  writeSaveData,
  type GameSaveData,
} from '../saveStore';
import {
  createFileSystemAdapter,
  createStorageAdapter,
  type LocalModDiskEntry,
  type TauriInvokeFn,
} from '../../platform/desktopBridge';
import { GameSettingsModal } from '../../ui/GameSettingsModal';

const SAVE_KEY = 'dessert_defense_save_v1';

let storage: Map<string, string>;

beforeEach(() => {
  storage = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  });
});

afterEach(() => vi.unstubAllGlobals());

function makeModPackage(id: string, name = '阶段二十三本地扩展'): DessertModPackage {
  return {
    formatVersion: 1,
    manifest: {
      id,
      name,
      version: '1.0.0',
      author: '测试工坊',
      description: '用于 Stage 23 存档与桌面桥接测试的扩展包。',
      entryMode: 'stages_only',
      permissionLevel: 'standard',
      createdAt: 0,
      updatedAt: 0,
    },
    operators: [],
    rigs: [],
    banners: [],
    stages: [],
  };
}

function installedEntry(pkg: DessertModPackage): InstalledModEntry {
  return { pkg, enabled: true, installedAt: 1234, source: 'zip' };
}

describe('migrateSaveData', () => {
  it('gives new players the eight basic operators and Croissant as the starting squad', () => {
    const save = loadSaveData();
    expect(save.lastSquadIds).toHaveLength(9);
    expect(save.lastSquadIds).toEqual(INITIAL_OPERATOR_IDS);
    expect(Object.keys(save.ownedOperators)).toEqual(INITIAL_OPERATOR_IDS);
    expect(save.lastSquadIds.every((id) => save.operatorGrowth[id].level === 1)).toBe(true);
    expect(migrateSaveData(save)).toEqual(save);
  });

  it('keeps v5 recruits and the selected squad while adding the new operators and skills', () => {
    const growth = {
      level: 25, elite: 2, trust: 42, potential: 1, moduleLevel: 1,
      skillLevels: [7, 5], masteries: [2, 0], equippedSkillIndices: [0, 1],
    };
    const save = migrateSaveData({
      saveVersion: 5,
      ownedOperators: { 'op-sera': true },
      lastSquadIds: ['op-sera', 'op-pudding'],
      operatorGrowth: { 'op-sera': growth },
      stageProgress: { 'stage-1-3': { stars: 3, clears: 1 } },
    });
    expect(save.lastSquadIds).toEqual(['op-sera', 'op-pudding']);
    expect(save.ownedOperators).toMatchObject({ 'op-sera': true, 'op-pudding': true });
    expect(INITIAL_OPERATOR_IDS.every((id) => save.ownedOperators[id])).toBe(true);
    expect(save.stageProgress['stage-1-3']).toEqual({ stars: 3, clears: 1 });
    expect(save.operatorGrowth['op-sera']).toEqual({ ...growth, skillLevels: [7, 5, 1], masteries: [2, 0, 0] });
    expect(migrateSaveData(save)).toEqual(save);
  });

  it('keeps v1 progress and unlocks the starter roster without a saveVersion field', () => {
    const migrated = migrateSaveData({
      stageProgress: { sandbox: { stars: 3, clears: 2 } },
      ownedOperators: { 'op-sera': true },
      voiceLanguage: 'ja',
      soundMuted: true,
    });
    expect(migrated.saveVersion).toBe(CURRENT_SAVE_VERSION);
    expect(migrated.stageProgress.sandbox).toEqual({ stars: 3, clears: 2 });
    expect(migrated.ownedOperators).toMatchObject({
      'op-croissant': true,
      'op-strawberry': true,
      'op-macaron': true,
      'op-pudding': true,
      'op-blueberry': true,
      'op-mint': true,
      'op-sera': true,
    });
    expect(migrated.voiceLanguage).toBe('ja');
    expect(migrated.soundMuted).toBe(true);
    expect(migrated.gachaUnlockTickets).toBe(1);
    expect(migrated.sparkTokens).toBe(0);
    expect(migrated.installedMods).toEqual([]);
  });

  it('keeps v2 gacha economy and v3 progression fields intact', () => {
    const v2 = migrateSaveData({
      saveVersion: 2,
      gachaUnlockTickets: 3,
      sparkTokens: 41,
      bannerStates: { 'banner-starter': { unlocked: true, guaranteedFeaturedNext: false, pullsSinceFiveStar: 1, pullsSinceSixStar: 2, totalPulls: 3 } },
      gachaHistory: [],
      stageProgress: { legacy: { stars: 2, clears: 5 } },
    });
    expect(v2.saveVersion).toBe(CURRENT_SAVE_VERSION);
    expect(v2.gachaUnlockTickets).toBe(3);
    expect(v2.sparkTokens).toBe(41);
    expect(v2.bannerStates['banner-starter']?.totalPulls).toBe(3);

    const v3 = migrateSaveData({
      saveVersion: 3,
      progressionTokens: 180,
      materialInventory: { 'exp-sweet': 8, broken: -1 },
      operatorGrowth: { 'not-an-operator': { level: 1 } },
      customStages: [{ id: 'custom-1' }, { nothing: true }, 7],
      clearedChallengeIds: { 'challenge-a': true, bad: 'yes' },
      shopPurchases: { 'exp-sweet': 2 },
    });
    expect(v3.progressionTokens).toBe(180);
    expect(v3.materialInventory).toEqual({ 'exp-sweet': 8 });
    expect(v3.customStages.map((stage) => stage.id)).toEqual(['custom-1']);
    expect(v3.clearedChallengeIds).toEqual({ 'challenge-a': true });
    expect(v3.shopPurchases).toEqual({ 'exp-sweet': 2 });
    expect(v3.operatorGrowth['not-an-operator']).toBeUndefined();
  });

  it('keeps v4 installed Mods and lastSavedAt while upgrading', () => {
    const pkg = makeModPackage('stage23-v4-mod');
    const v4 = migrateSaveData({
      saveVersion: 4,
      installedMods: [installedEntry(pkg), { broken: true }],
      lastSavedAt: 987654321,
      stageProgress: { 'stage-v4': { stars: 1, clears: 1 } },
    });
    expect(v4.saveVersion).toBe(CURRENT_SAVE_VERSION);
    expect(v4.installedMods).toHaveLength(1);
    expect(v4.installedMods[0].pkg.manifest.id).toBe('stage23-v4-mod');
    expect(v4.lastSavedAt).toBe(987654321);
    expect(v4.stageProgress['stage-v4']).toEqual({ stars: 1, clears: 1 });
  });

  it('returns clean defaults for non-object payloads', () => {
    const defaults = createDefaultSaveData();
    expect(migrateSaveData(null)).toEqual(defaults);
    expect(migrateSaveData('not a save')).toEqual(defaults);
    expect(migrateSaveData([])).toEqual(defaults);
  });
});

describe('exportSaveJson / importSaveJson round trip', () => {
  it('wraps exported saves with metadata and restores them through import', () => {
    const base: GameSaveData = {
      ...createDefaultSaveData(),
      progressionTokens: 77,
      stageProgress: { sandbox: { stars: 3, clears: 4 } },
    };
    writeSaveData(base);

    const exported = exportSaveJson(base);
    const wrapper = JSON.parse(exported) as {
      format: string;
      saveVersion: number;
      exportedAt: string;
      data: GameSaveData;
    };
    expect(wrapper.format).toBe('eve-of-the-feast-save');
    expect(wrapper.saveVersion).toBe(CURRENT_SAVE_VERSION);
    expect(Number.isNaN(Date.parse(wrapper.exportedAt))).toBe(false);
    expect(wrapper.data.stageProgress.sandbox.stars).toBe(3);

    const imported = importSaveJson(exported);
    expect(imported.ok).toBe(true);
    if (!imported.ok) return;
    expect(imported.sourceVersion).toBe(CURRENT_SAVE_VERSION);
    expect(imported.save.progressionTokens).toBe(77);
    expect(imported.save.stageProgress.sandbox).toEqual({ stars: 3, clears: 4 });
    expect(imported.save.saveBackupMeta).toEqual({ formatVersion: CURRENT_SAVE_VERSION, source: 'import' });
    expect(loadSaveData().progressionTokens).toBe(77);
  });

  it('accepts bare GameSaveData JSON as well as a { data } wrapper', () => {
    const save = { ...createDefaultSaveData(), progressionTokens: 12 };
    const bare = importSaveJson(JSON.stringify(save));
    expect(bare.ok).toBe(true);
    if (bare.ok) expect(bare.save.progressionTokens).toBe(12);

    const wrapped = importSaveJson(JSON.stringify({ data: save }));
    expect(wrapped.ok).toBe(true);
    if (wrapped.ok) expect(wrapped.save.progressionTokens).toBe(12);
  });

  it('rejects malformed JSON, arrays and unrelated objects', () => {
    expect(importSaveJson('{ not json')).toMatchObject({ ok: false });
    expect(importSaveJson('[]')).toMatchObject({ ok: false });
    expect(importSaveJson('null')).toMatchObject({ ok: false });
    expect(importSaveJson(JSON.stringify({ hello: 'world' }))).toMatchObject({ ok: false });
    expect(importSaveJson(JSON.stringify({ saveVersion: 0, note: 'bad' }))).toMatchObject({ ok: false });
  });
});

describe('desktopBridge adapters', () => {
  it('degrades to localStorage-only on the web', async () => {
    const adapter = createStorageAdapter(SAVE_KEY, null);
    expect(adapter.isDesktop).toBe(false);
    expect(adapter.readSavePayload()).toBeNull();
    adapter.writeSavePayload('{"web":true}');
    expect(adapter.readSavePayload()).toBe('{"web":true}');
    expect(await adapter.readSavePayloadAsync()).toBe('{"web":true}');
    adapter.clearSavePayload();
    expect(adapter.readSavePayload()).toBeNull();

    const fs = createFileSystemAdapter(null);
    expect(fs.isDesktop).toBe(false);
    expect(await fs.scanLocalMods()).toEqual([]);
  });

  it('writes atomically, reads the backup after corruption, and survives invoke failures', async () => {
    const calls: { cmd: string; args?: Record<string, unknown> }[] = [];
    const backup = JSON.stringify({ saveVersion: 4, progressionTokens: 55, stageProgress: {} });
    const invoke = (async (cmd: string, args?: Record<string, unknown>) => {
      calls.push({ cmd, args });
      if (cmd === 'read_save_with_backup') return backup;
      if (cmd === 'write_save_atomic') return undefined;
      throw new Error('unexpected command ' + cmd);
    }) as TauriInvokeFn;

    const adapter = createStorageAdapter(SAVE_KEY, invoke);
    expect(adapter.isDesktop).toBe(true);
    adapter.writeSavePayload('{"saveVersion":5}');
    expect(adapter.readSavePayload()).toBe('{"saveVersion":5}');
    expect(calls[0]).toEqual({ cmd: 'write_save_atomic', args: { payload: '{"saveVersion":5}' } });
    expect(await adapter.readSavePayloadAsync()).toBe(backup);
    expect(calls[1].cmd).toBe('read_save_with_backup');

    const hydrated = await hydrateDesktopSave(adapter);
    expect(hydrated).not.toBeNull();
    expect(hydrated?.saveVersion).toBe(CURRENT_SAVE_VERSION);
    expect(hydrated?.progressionTokens).toBe(55);
    expect(hydrated?.saveBackupMeta?.source).toBe('desktop');
    expect(JSON.parse(storage.get(SAVE_KEY) ?? '{}')).toMatchObject({ saveVersion: CURRENT_SAVE_VERSION, progressionTokens: 55 });

    const failing = createStorageAdapter(SAVE_KEY, (async () => {
      throw new Error('ipc down');
    }) as TauriInvokeFn);
    failing.writeSavePayload('{"fallback":true}');
    expect(await failing.readSavePayloadAsync()).toBe('{"fallback":true}');
  });

  it('scans zip and directory Mods, then validates them through loadDesktopLocalMods', async () => {
    const zipPkg = makeModPackage('stage23-zip-mod', 'ZIP 扩展');
    const zipBytes = Array.from(await exportModPackageToZip(zipPkg));
    const encoder = new TextEncoder();
    const dirPkg = makeModPackage('stage23-dir-mod', '目录扩展');
    const dirEntries = await readZipEntries(await buildZipArchive([
      { path: 'manifest.json', bytes: encoder.encode(JSON.stringify({ ...dirPkg.manifest, formatVersion: 1 })) },
    ]));
    const invalidPkg = makeModPackage('stage23-invalid-mod');
    const invalidFiles = await readZipEntries(await buildZipArchive([
      { path: 'manifest.json', bytes: encoder.encode(JSON.stringify({ ...invalidPkg.manifest, id: 'Bad ID With Spaces' })) },
    ]));

    const entries: LocalModDiskEntry[] = [
      { kind: 'zip', name: 'stage23-zip-mod.zip', bytes: zipBytes },
      {
        kind: 'directory',
        name: 'stage23-dir-mod',
        files: dirEntries.map((entry) => ({ path: entry.path, bytes: Array.from(entry.bytes) })),
      },
      {
        kind: 'directory',
        name: 'invalid',
        files: invalidFiles.map((entry) => ({ path: entry.path, bytes: Array.from(entry.bytes) })),
      },
      { kind: 'zip', name: 'broken.zip', bytes: [1, 2, 3] },
    ];

    const invoke = (async (cmd: string) => {
      if (cmd === 'scan_local_mods_dir') return entries;
      throw new Error('unexpected command ' + cmd);
    }) as TauriInvokeFn;

    const packages = await loadDesktopLocalMods(createFileSystemAdapter(invoke));
    expect(packages.map((pkg) => pkg.manifest.id)).toEqual(['stage23-zip-mod', 'stage23-dir-mod']);
  });
});

describe('GameSettingsModal save recovery UI', () => {
  it('renders export/import controls and the desktop runtime badge', () => {
    const html = renderToString(createElement(GameSettingsModal, {
      isOpen: true,
      onClose: () => {},
      keybindings: DEFAULT_BATTLE_KEYBINDINGS,
      onChangeKeybindings: () => {},
      onResetKeybindings: () => {},
      soundMuted: false,
      onToggleMute: () => {},
      onExportSave: () => {},
      onImportSaveJson: () => ({ ok: true, message: 'ok' }),
      isDesktopRuntime: true,
    }));

    expect(html).toContain(`存档备份与恢复（Save v${CURRENT_SAVE_VERSION}）`);
    expect(html).toContain('导出存档 (.json)');
    expect(html).toContain('导入恢复存档');
    expect(html).toContain('桌面原生存储');
    expect(html).toContain('accept=".json,application/json"');
  });
});
