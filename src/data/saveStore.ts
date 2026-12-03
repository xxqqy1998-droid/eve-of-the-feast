import {
  DEFAULT_SAVE_STORAGE_KEY,
  createStorageAdapter,
  fileSystemAdapter,
  storageAdapter,
  type FileSystemAdapter,
  type LocalModDiskEntry,
  type StorageAdapter,
} from '../platform/desktopBridge';
import { INITIAL_OPERATOR_IDS } from './basicOperators';
import { ENEMY_MAP } from './enemies';
import { resolveRecruitableOperator } from './gacha';
import {
  DEFAULT_BATTLE_KEYBINDINGS,
  normalizeKeybindings,
  type BattleKeybindings,
} from './keybindings';
import { resolveEnemyDrops } from './materials';
import { validateModPackage } from './modRuntime';
import type { DessertModPackage, InstalledModEntry } from './modTypes';
import { assembleModPackageFromEntries, importModPackageFromZip } from './modZip';
import { getOperatorModule } from './operatorModules';
import { OPERATOR_MAP, OPERATORS } from './operators';
import { createDefaultOperatorGrowth } from './progression';
import {
  isTheaterArchiveRecord,
  withTheaterArchiveView,
  type TheaterArchiveRecord,
} from './theaterArchive';
import type {
  AnnihilationRewardTier,
  AnnihilationStageRecord,
  AnnihilationStageRule,
  EnemyDef,
  GachaBannerState,
  GachaPullRecord,
  OperatorDef,
  OperatorGrowthState,
  OperatorRarity,
  StageDef,
  VoiceLanguage,
} from './types';
import {
  DEFAULT_HOME_WALLPAPER_ID,
  normalizeHomeWallpaperId,
  type HomeWallpaperId,
} from './wallpapers';

export interface StageProgress {
  stars: number; // 1..3
  clears: number;
}

export interface GameSaveData {
  saveVersion: number;
  stageProgress: Record<string, StageProgress>;
  operatorGrowth: Record<string, OperatorGrowthState>;
  materialInventory: Record<string, number>;
  progressionTokens: number;
  ownedOperators: Record<string, boolean>;
  gachaUnlockTickets: number;
  sparkTokens: number;
  unlockedBannerIds: string[];
  bannerStates: Record<string, GachaBannerState>;
  gachaHistory: GachaPullRecord[];
  shopPurchases: Record<string, number>;
  customStages: StageDef[];
  clearedChallengeIds: Record<string, boolean>;
  annihilationRecords: Record<string, AnnihilationStageRecord>;
  theaterArchive: Record<string, TheaterArchiveRecord>;
  installedMods: InstalledModEntry[];
  lastSquadIds: string[];
  assistantOperatorId: string;
  homeWallpaperId: HomeWallpaperId;
  soundMuted: boolean;
  bgmMuted: boolean;
  voiceLanguage: VoiceLanguage;
  battleKeybindings: BattleKeybindings;
  lastSavedAt?: number;
  saveBackupMeta?: { formatVersion: number; source: 'web' | 'desktop' | 'import' };
}

const SAVE_KEY = DEFAULT_SAVE_STORAGE_KEY;
export const CURRENT_SAVE_VERSION = 8;

const LEGACY_STARTER_IDS = ['op-croissant', 'op-strawberry', 'op-macaron', 'op-pudding', 'op-blueberry', 'op-mint'];

export function createDefaultSaveData(): GameSaveData {
  return {
    saveVersion: CURRENT_SAVE_VERSION,
    stageProgress: {},
    operatorGrowth: Object.fromEntries(OPERATORS.map((op) => [op.id, createDefaultOperatorGrowth(op)])),
    materialInventory: {},
    progressionTokens: 0,
    ownedOperators: Object.fromEntries(INITIAL_OPERATOR_IDS.map((id) => [id, true])),
    gachaUnlockTickets: 1,
    sparkTokens: 0,
    unlockedBannerIds: ['banner-starter', 'banner-standard'],
    bannerStates: {},
    gachaHistory: [],
    shopPurchases: {},
    customStages: [],
    clearedChallengeIds: {},
    annihilationRecords: {},
    theaterArchive: {},
    installedMods: [],
    lastSquadIds: [...INITIAL_OPERATOR_IDS],
    assistantOperatorId: 'op-croissant',
    homeWallpaperId: DEFAULT_HOME_WALLPAPER_ID,
    soundMuted: false,
    bgmMuted: false,
    voiceLanguage: 'zh',
    battleKeybindings: { ...DEFAULT_BATTLE_KEYBINDINGS },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function readRecord(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

function isQuantity(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function readTypedRecord<T>(value: unknown, isEntry: (entry: unknown) => entry is T): Record<string, T> {
  return Object.fromEntries(Object.entries(readRecord(value))
    .filter((entry): entry is [string, T] => isEntry(entry[1])));
}

function isBoolean(value: unknown): value is boolean {
  return typeof value === 'boolean';
}

function isBannerState(value: unknown): value is GachaBannerState {
  const state = readRecord(value);
  return isBoolean(state.unlocked) && isBoolean(state.guaranteedFeaturedNext) &&
    isQuantity(state.pullsSinceFiveStar) && isQuantity(state.pullsSinceSixStar) && isQuantity(state.totalPulls);
}

function normalizePullRarity(rawRarity: unknown, operatorId: string): OperatorRarity {
  if (rawRarity === 1 || rawRarity === 2 || rawRarity === 3) return rawRarity;
  const known = OPERATOR_MAP[operatorId]?.rarity;
  if (known === 1 || known === 2 || known === 3) return known;
  if (rawRarity === 6) return 3;
  if (rawRarity === 4 || rawRarity === 5) return 2;
  return 1;
}

function isPullRecord(value: unknown): value is GachaPullRecord {
  const record = readRecord(value);
  return typeof record.id === 'string' && typeof record.bannerId === 'string' && typeof record.operatorId === 'string' &&
    typeof record.timestamp === 'number' && Number.isFinite(record.timestamp) &&
    (record.rarity === 1 || record.rarity === 2 || record.rarity === 3 ||
      record.rarity === 4 || record.rarity === 5 || record.rarity === 6) &&
    isBoolean(record.isNew) && isBoolean(record.convertedPotential) &&
    isQuantity(record.refundedTokens) && isQuantity(record.overflowSparkTokens);
}

function normalizePullRecord(record: GachaPullRecord): GachaPullRecord {
  return {
    ...record,
    rarity: normalizePullRarity(record.rarity, record.operatorId),
  };
}

type SavedOperatorGrowth = Omit<OperatorGrowthState, 'moduleId'> & { moduleId?: unknown };

function isGrowthState(value: unknown): value is SavedOperatorGrowth {
  const growth = readRecord(value);
  return (
    isQuantity(growth.level) && growth.level > 0 &&
    (growth.elite === 0 || growth.elite === 1 || growth.elite === 2) &&
    isQuantity(growth.potential) &&
    isQuantity(growth.trust) && growth.trust <= 200 &&
    isQuantity(growth.moduleLevel) && growth.moduleLevel <= 3 &&
    Array.isArray(growth.skillLevels) && growth.skillLevels.every((rank) => isQuantity(rank) && rank >= 1 && rank <= 7) &&
    Array.isArray(growth.masteries) && growth.masteries.every((tier) => isQuantity(tier) && tier <= 3) &&
    Array.isArray(growth.equippedSkillIndices) && growth.equippedSkillIndices.every(isQuantity) &&
    (growth.activeSkinId === undefined || typeof growth.activeSkinId === 'string')
  );
}

function isAnnihilationRecord(value: unknown): value is AnnihilationStageRecord {
  const record = readRecord(value);
  return isQuantity(record.bestKills) && isQuantity(record.bestWave) &&
    isQuantity(record.runs) && isQuantity(record.clears);
}

function isInstalledModEntry(value: unknown): value is InstalledModEntry {
  const entry = readRecord(value);
  const pkg = readRecord(entry.pkg);
  const manifest = readRecord(pkg.manifest);
  return (
    typeof entry.enabled === 'boolean' &&
    typeof entry.installedAt === 'number' &&
    pkg.formatVersion === 1 &&
    typeof manifest.id === 'string' &&
    typeof manifest.name === 'string' &&
    Array.isArray(pkg.operators) &&
    Array.isArray(pkg.rigs) &&
    Array.isArray(pkg.banners) &&
    Array.isArray(pkg.stages)
  );
}

function isStageProgress(value: unknown): value is StageProgress {
  const record = readRecord(value);
  return typeof record.stars === 'number' && Number.isFinite(record.stars) &&
    record.stars >= 0 && record.stars <= 3 && isQuantity(record.clears);
}

function readSaveSourceVersion(record: Record<string, unknown>): number {
  const version = record.saveVersion;
  return typeof version === 'number' && Number.isFinite(version) && version > 0
    ? Math.floor(version)
    : 1;
}

function readBackupMeta(value: unknown): GameSaveData['saveBackupMeta'] {
  const meta = readRecord(value);
  const source = meta.source;
  if (typeof meta.formatVersion !== 'number' || !Number.isFinite(meta.formatVersion)) return undefined;
  if (source !== 'web' && source !== 'desktop' && source !== 'import') return undefined;
  return { formatVersion: meta.formatVersion, source };
}

/**
 * Explicit v1 -> v2 -> ... -> v8 upgrade path. Every step only fills in
 * structures that the older format did not know about; unknown fields are left
 * untouched and sanitized by the normalizer below.
 */
export function migrateSaveData(rawInput: unknown): GameSaveData {
  const defaults = createDefaultSaveData();
  if (!isRecord(rawInput)) return defaults;

  const sourceVersion = readSaveSourceVersion(rawInput);
  let working: Record<string, unknown> = { ...rawInput };

  if (sourceVersion < 2) {
    // v1 -> v2: gacha economy fields were introduced alongside banners.
    working = {
      ...working,
      gachaUnlockTickets: isQuantity(working.gachaUnlockTickets) ? working.gachaUnlockTickets : defaults.gachaUnlockTickets,
      sparkTokens: isQuantity(working.sparkTokens) ? working.sparkTokens : defaults.sparkTokens,
      bannerStates: readRecord(working.bannerStates),
      gachaHistory: Array.isArray(working.gachaHistory) ? working.gachaHistory : [],
    };
  }
  if (sourceVersion < 3) {
    // v2 -> v3: operator ownership and progression tokens became persisted state.
    working = {
      ...working,
      ownedOperators: readRecord(working.ownedOperators),
      progressionTokens: isQuantity(working.progressionTokens) ? working.progressionTokens : defaults.progressionTokens,
      materialInventory: readRecord(working.materialInventory),
    };
  }
  if (sourceVersion < 4) {
    // v3 -> v4: custom stages, challenge clears and annihilation records were added.
    working = {
      ...working,
      customStages: Array.isArray(working.customStages) ? working.customStages : [],
      clearedChallengeIds: readRecord(working.clearedChallengeIds),
      annihilationRecords: readRecord(working.annihilationRecords),
      shopPurchases: readRecord(working.shopPurchases),
    };
  }
  if (sourceVersion < 5) {
    // v4 -> v5: installed Mods and desktop backup metadata join the save payload.
    working = {
      ...working,
      installedMods: Array.isArray(working.installedMods) ? working.installedMods : [],
      lastSavedAt: typeof working.lastSavedAt === 'number' && Number.isFinite(working.lastSavedAt)
        ? working.lastSavedAt
        : undefined,
    };
  }

  const ownedOperators = readTypedRecord(working.ownedOperators, isBoolean);
  // Validate optional module ids separately so older or damaged choices never erase trained progress.
  const operatorGrowth: Record<string, OperatorGrowthState> = Object.fromEntries(
    Object.entries(readTypedRecord(working.operatorGrowth, isGrowthState)).map(([operatorId, { moduleId, ...growth }]) => {
      const selectedModule = typeof moduleId === 'string' && moduleId.length > 0
        ? getOperatorModule(operatorId, moduleId)
        : undefined;
      return [operatorId, selectedModule ? { ...growth, moduleId: selectedModule.id } : growth];
    }),
  );

  if (sourceVersion < 6) {
    // Older saves could rely on implicit ownership of the original starter team.
    for (const id of LEGACY_STARTER_IDS) {
      ownedOperators[id] ??= true;
    }

    // Keep trained ranks and equipped skills when the built-in skill pool grows.
    for (const op of OPERATORS) {
      const growth = operatorGrowth[op.id];
      if (!growth) continue;

      const missingRanks = op.skills.length - growth.skillLevels.length;
      const missingMasteries = op.skills.length - growth.masteries.length;
      if (missingRanks > 0 || missingMasteries > 0) {
        operatorGrowth[op.id] = {
          ...growth,
          skillLevels: [...growth.skillLevels, ...Array<number>(Math.max(0, missingRanks)).fill(1)],
          masteries: [...growth.masteries, ...Array<number>(Math.max(0, missingMasteries)).fill(0)],
        };
      }
    }
  }

  if (sourceVersion < 7) {
    // v6 -> v7: the theater replay archive starts recording viewed scripts.
    // Unlock state itself is derived from stageProgress, so nothing else to backfill.
    working = {
      ...working,
      theaterArchive: readRecord(working.theaterArchive),
    };
  }

  if (sourceVersion < 8) {
    // v7 -> v8: V0.9 M3 expands materials with 11 tiered monster drops (`drop-*`) and
    // milestone shop quotas derived from `stageProgress`, preserving all v7 inventory & growth.
    working = {
      ...working,
      materialInventory: readRecord(working.materialInventory),
      shopPurchases: readRecord(working.shopPurchases),
    };
  }

  const lastSavedAt = typeof working.lastSavedAt === 'number' && Number.isFinite(working.lastSavedAt)
    ? working.lastSavedAt
    : undefined;
  const backupMeta = readBackupMeta(working.saveBackupMeta);

  return {
    saveVersion: CURRENT_SAVE_VERSION,
    stageProgress: readTypedRecord(working.stageProgress, isStageProgress),
    operatorGrowth: {
      ...defaults.operatorGrowth,
      ...operatorGrowth,
    },
    materialInventory: readTypedRecord(working.materialInventory, isQuantity),
    progressionTokens: isQuantity(working.progressionTokens) ? working.progressionTokens : defaults.progressionTokens,
    ownedOperators: { ...defaults.ownedOperators, ...ownedOperators },
    gachaUnlockTickets: isQuantity(working.gachaUnlockTickets) ? working.gachaUnlockTickets : defaults.gachaUnlockTickets,
    sparkTokens: isQuantity(working.sparkTokens) ? working.sparkTokens : defaults.sparkTokens,
    unlockedBannerIds: Array.isArray(working.unlockedBannerIds)
      ? working.unlockedBannerIds.filter((id) => typeof id === 'string') : defaults.unlockedBannerIds,
    bannerStates: readTypedRecord(working.bannerStates, isBannerState),
    gachaHistory: Array.isArray(working.gachaHistory)
      ? working.gachaHistory.filter(isPullRecord).map(normalizePullRecord).slice(-200) : [],
    shopPurchases: readTypedRecord(working.shopPurchases, isQuantity),
    customStages: Array.isArray(working.customStages)
      ? working.customStages.filter((stage) => typeof readRecord(stage).id === 'string') : [],
    clearedChallengeIds: readTypedRecord(working.clearedChallengeIds, isBoolean),
    annihilationRecords: readTypedRecord(working.annihilationRecords, isAnnihilationRecord),
    theaterArchive: readTypedRecord(working.theaterArchive, isTheaterArchiveRecord),
    installedMods: Array.isArray(working.installedMods)
      ? working.installedMods.filter(isInstalledModEntry)
      : [],
    lastSquadIds:
      Array.isArray(working.lastSquadIds) && working.lastSquadIds.length > 0
        ? working.lastSquadIds.filter((id): id is string => typeof id === 'string')
        : sourceVersion < 6 ? [...LEGACY_STARTER_IDS] : defaults.lastSquadIds,
    assistantOperatorId: typeof working.assistantOperatorId === 'string'
      ? working.assistantOperatorId
      : defaults.assistantOperatorId,
    homeWallpaperId: normalizeHomeWallpaperId(working.homeWallpaperId),
    soundMuted: Boolean(working.soundMuted),
    bgmMuted: Boolean(working.bgmMuted),
    voiceLanguage: working.voiceLanguage === 'ja' ? 'ja' : 'zh',
    battleKeybindings: normalizeKeybindings(readRecord(working.battleKeybindings)),
    ...(lastSavedAt !== undefined ? { lastSavedAt } : {}),
    ...(backupMeta ? { saveBackupMeta: backupMeta } : {}),
  };
}

export function loadSaveData(): GameSaveData {
  try {
    const raw = storageAdapter.readSavePayload();
    if (!raw) return createDefaultSaveData();
    return migrateSaveData(JSON.parse(raw) as unknown);
  } catch {
    return createDefaultSaveData();
  }
}

export function writeSaveData(data: GameSaveData): void {
  const payload: GameSaveData = {
    ...data,
    saveVersion: CURRENT_SAVE_VERSION,
    lastSavedAt: Date.now(),
  };
  try {
    storageAdapter.writeSavePayload(JSON.stringify(payload));
  } catch {
    // Ignore quota or storage restriction errors
  }
}

export function exportSaveJson(save?: GameSaveData): string {
  const data: GameSaveData = {
    ...(save ?? loadSaveData()),
    saveVersion: CURRENT_SAVE_VERSION,
  };
  return JSON.stringify({
    format: 'eve-of-the-feast-save',
    saveVersion: CURRENT_SAVE_VERSION,
    exportedAt: new Date().toISOString(),
    data,
  }, null, 2);
}

function hasSaveSignature(record: Record<string, unknown>): boolean {
  const version = record.saveVersion;
  if (typeof version === 'number' && Number.isFinite(version) && version > 0) return true;
  return ['stageProgress', 'operatorGrowth', 'ownedOperators', 'progressionTokens']
    .some((key) => Object.hasOwn(record, key));
}

export function importSaveJson(jsonText: string): {
  ok: true;
  save: GameSaveData;
  sourceVersion: number;
} | { ok: false; reason: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText) as unknown;
  } catch {
    return { ok: false, reason: '存档文件不是有效的 JSON 文本' };
  }
  if (!isRecord(parsed)) {
    return { ok: false, reason: '存档文件必须是一个 JSON 对象' };
  }

  let candidate: Record<string, unknown> = parsed;
  if (isRecord(parsed.data) && (hasSaveSignature(parsed.data) || !hasSaveSignature(parsed))) {
    candidate = parsed.data;
  }
  if (!hasSaveSignature(candidate)) {
    return { ok: false, reason: '存档缺少 saveVersion 或可识别的游戏进度字段' };
  }

  const sourceVersion = readSaveSourceVersion(candidate);
  const migrated = migrateSaveData(candidate);
  const save: GameSaveData = {
    ...migrated,
    saveBackupMeta: { formatVersion: CURRENT_SAVE_VERSION, source: 'import' },
  };
  writeSaveData(save);
  return { ok: true, save, sourceVersion };
}

const localOnlySaveAdapter = createStorageAdapter(SAVE_KEY, null);

export async function hydrateDesktopSave(
  adapter: StorageAdapter = storageAdapter,
): Promise<GameSaveData | null> {
  if (!adapter.isDesktop) return null;
  let raw: string | null = null;
  try {
    raw = await adapter.readSavePayloadAsync();
  } catch {
    return null;
  }
  if (!raw) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
  if (!isRecord(parsed)) return null;

  const save: GameSaveData = {
    ...migrateSaveData(parsed),
    saveBackupMeta: { formatVersion: CURRENT_SAVE_VERSION, source: 'desktop' },
  };

  let localSavedAt = 0;
  try {
    const localRaw = localOnlySaveAdapter.readSavePayload();
    const localParsed = localRaw ? JSON.parse(localRaw) as unknown : null;
    if (isRecord(localParsed) && typeof localParsed.lastSavedAt === 'number') {
      localSavedAt = localParsed.lastSavedAt;
    }
  } catch {
    localSavedAt = 0;
  }

  if ((save.lastSavedAt ?? 0) >= localSavedAt) {
    try {
      localOnlySaveAdapter.writeSavePayload(JSON.stringify(save));
    } catch {
      // Keep going even when localStorage is unavailable.
    }
  }
  return save;
}

export async function loadDesktopLocalMods(
  fsAdapter: FileSystemAdapter = fileSystemAdapter,
): Promise<DessertModPackage[]> {
  let entries: LocalModDiskEntry[] = [];
  try {
    entries = await fsAdapter.scanLocalMods();
  } catch {
    return [];
  }

  const packages: DessertModPackage[] = [];
  for (const entry of entries) {
    try {
      const pkg = entry.kind === 'zip'
        ? await importModPackageFromZip(Uint8Array.from(entry.bytes))
        : assembleModPackageFromEntries(
            entry.files.map((file) => ({ path: file.path, bytes: Uint8Array.from(file.bytes) })),
          );
      if (validateModPackage(pkg, packages).valid) packages.push(pkg);
    } catch {
      // Skip unreadable or invalid local Mod bundles.
    }
  }
  return packages;
}

export function calculateClearStars(life: number, maxLife: number): number {
  if (life >= maxLife) return 3;
  if (life >= Math.ceil(maxLife * 0.5)) return 2;
  return 1;
}

function withStageClear(current: GameSaveData, stageId: string, stars: number): GameSaveData {
  const prev = Object.hasOwn(current.stageProgress, stageId) ? current.stageProgress[stageId] : undefined;
  return {
    ...current,
    stageProgress: {
      ...current.stageProgress,
      [stageId]: {
        stars: Math.max(prev?.stars ?? 0, stars),
        clears: (prev?.clears ?? 0) + 1,
      },
    },
  };
}

export function recordStageClear(stageId: string, stars: number): GameSaveData {
  const updated = withStageClear(loadSaveData(), stageId, stars);
  writeSaveData(updated);
  return updated;
}

export function clearSaveData(): GameSaveData {
  const prev = loadSaveData();
  const fresh: GameSaveData = {
    ...createDefaultSaveData(),
    homeWallpaperId: prev.homeWallpaperId,
    soundMuted: prev.soundMuted,
    bgmMuted: prev.bgmMuted,
    voiceLanguage: prev.voiceLanguage,
    battleKeybindings: prev.battleKeybindings,
  };
  writeSaveData(fresh);
  return fresh;
}

/**
 * 按本局实际击杀的敌军种类与数量执行【逐只独立伯努利掷骰】掉落结算。
 * 例如某敌军掉落率 30%、击杀 6 只，则独立判定 6 次，可能掉落 0 个或复数个。
 */
export function rollEnemyKillDrops(
  defeatedByEnemyId?: Record<string, number>,
  rng: () => number = Math.random,
  enemyMap: Record<string, EnemyDef> = ENEMY_MAP,
): Record<string, number> {
  if (!defeatedByEnemyId) return {};
  const rolled: Record<string, number> = {};
  for (const [enemyId, rawCount] of Object.entries(defeatedByEnemyId)) {
    const kills = Number.isFinite(rawCount) ? Math.max(0, Math.floor(rawCount)) : 0;
    if (kills <= 0) continue;
    const drops = resolveEnemyDrops(enemyMap[enemyId] ?? { id: enemyId });
    if (drops.length === 0) continue;
    for (const spec of drops) {
      if (spec.chance <= 0) continue;
      const qty = Math.max(1, Math.floor(spec.quantity ?? 1));
      for (let i = 0; i < kills; i += 1) {
        if (spec.chance >= 1 || rng() < spec.chance) {
          rolled[spec.materialId] = (rolled[spec.materialId] ?? 0) + qty;
        }
      }
    }
  }
  return rolled;
}

export function applyStageRewards(stage: StageDef, stars: number, {
  isChallenge = stage.stageKind === 'challenge',
  rng = Math.random,
  operatorCatalog = OPERATORS,
  defeatedByEnemyId,
  enemyMap = ENEMY_MAP,
}: {
  isChallenge?: boolean;
  rng?: () => number;
  operatorCatalog?: OperatorDef[];
  defeatedByEnemyId?: Record<string, number>;
  enemyMap?: Record<string, EnemyDef>;
} = {}): {
  save: GameSaveData;
  firstClear: boolean;
  gainedTokens: number;
  gainedTickets: number;
  unlockedOperatorId?: string;
  gainedMaterials: Record<string, number>;
  enemyDropMaterials: Record<string, number>;
} {
  const current = loadSaveData();
  if (!Number.isInteger(stars) || stars < 1 || stars > 3) {
    return {
      save: current,
      firstClear: false,
      gainedTokens: 0,
      gainedTickets: 0,
      gainedMaterials: {},
      enemyDropMaterials: {},
    };
  }

  const firstClear = isChallenge
    ? !Object.hasOwn(current.clearedChallengeIds, stage.id) || !current.clearedChallengeIds[stage.id]
    : !Object.hasOwn(current.stageProgress, stage.id) || current.stageProgress[stage.id].clears === 0;
  const save = isChallenge
    ? { ...current, clearedChallengeIds: { ...current.clearedChallengeIds, [stage.id]: true } }
    : withStageClear(current, stage.id, stars);
  const firstReward = firstClear ? stage.firstClearRewards : undefined;
  const repeatReward = firstReward ? undefined : stage.repeatRewards;
  const gainedTokens = firstReward?.tokens ?? repeatReward?.tokens ?? 0;
  const gainedTickets = firstReward?.unlockTickets ?? 0;
  const gainedMaterials = new Map(Object.entries(firstReward?.materials ?? {}));
  for (const drop of repeatReward?.drops ?? []) {
    if (drop.chance <= 0 || (drop.chance < 1 && rng() >= drop.chance)) continue;
    const count = drop.minCount === drop.maxCount
      ? drop.minCount
      : Math.min(drop.maxCount, drop.minCount + Math.floor(rng() * (drop.maxCount - drop.minCount + 1)));
    if (count > 0) gainedMaterials.set(drop.materialId, (gainedMaterials.get(drop.materialId) ?? 0) + count);
  }
  const enemyDropMaterials = rollEnemyKillDrops(defeatedByEnemyId, rng, enemyMap);
  for (const [materialId, count] of Object.entries(enemyDropMaterials)) {
    if (count > 0) {
      gainedMaterials.set(materialId, (gainedMaterials.get(materialId) ?? 0) + count);
    }
  }

  let unlockedOperatorId: string | undefined;
  const rewardId = firstReward?.unlocksOperatorId;
  if (rewardId && (!Object.hasOwn(save.ownedOperators, rewardId) || !save.ownedOperators[rewardId])) {
    const operator = resolveRecruitableOperator(rewardId, operatorCatalog);
    if (operator) {
      unlockedOperatorId = rewardId;
      save.ownedOperators = { ...save.ownedOperators, [rewardId]: true };
      if (!Object.hasOwn(save.operatorGrowth, rewardId)) {
        save.operatorGrowth = { ...save.operatorGrowth, [rewardId]: createDefaultOperatorGrowth(operator) };
      }
    }
  }

  save.progressionTokens += gainedTokens;
  save.gachaUnlockTickets += gainedTickets;
  save.materialInventory = {
    ...save.materialInventory,
    ...Object.fromEntries([...gainedMaterials].map(([id, count]) => [
      id, count + (Object.hasOwn(save.materialInventory, id) ? save.materialInventory[id] : 0),
    ])),
  };
  writeSaveData(save);
  return {
    save,
    firstClear,
    gainedTokens,
    gainedTickets,
    unlockedOperatorId,
    gainedMaterials: Object.fromEntries(gainedMaterials),
    enemyDropMaterials,
  };
}

export interface AnnihilationTierSummary {
  reachedTier?: AnnihilationRewardTier;
  nextTier?: AnnihilationRewardTier;
  tokens: number;
  materials: Record<string, number>;
}

export function resolveAnnihilationTierSummary(
  rule: AnnihilationStageRule,
  defeatedEnemies: number,
): AnnihilationTierSummary {
  const tiers = rule.killRewardTiers;
  const defeated = Number.isFinite(defeatedEnemies) ? Math.max(0, Math.floor(defeatedEnemies)) : 0;
  const reachedTier = [...tiers].reverse().find((tier) => tier.minKills <= defeated);
  const nextTier = tiers.find((tier) => tier.minKills > defeated);
  return {
    reachedTier,
    nextTier,
    tokens: reachedTier?.tokens ?? 0,
    materials: { ...(reachedTier?.materials ?? {}) },
  };
}

export interface AnnihilationRewardOutcome {
  phase: 'victory' | 'defeat';
  defeatedEnemies: number;
  leakedEnemies: number;
  reachedWave: number;
  defeatedByEnemyId?: Record<string, number>;
}

export function applyAnnihilationRewards(
  stage: StageDef,
  outcome: AnnihilationRewardOutcome,
  {
    rng = Math.random,
    enemyMap = ENEMY_MAP,
  }: {
    rng?: () => number;
    enemyMap?: Record<string, EnemyDef>;
  } = {},
): {
  save: GameSaveData;
  gainedTokens: number;
  gainedMaterials: Record<string, number>;
  enemyDropMaterials: Record<string, number>;
  reachedTier?: AnnihilationRewardTier;
  nextTier?: AnnihilationRewardTier;
  isNewRecord: boolean;
  bestKills: number;
  bestWave: number;
} {
  const current = loadSaveData();
  const rule = stage.annihilationRule;
  const defeated = Number.isFinite(outcome.defeatedEnemies) ? Math.max(0, Math.floor(outcome.defeatedEnemies)) : 0;
  const wave = Number.isFinite(outcome.reachedWave) ? Math.max(1, Math.floor(outcome.reachedWave)) : 1;
  const summary = rule
    ? resolveAnnihilationTierSummary(rule, defeated)
    : { reachedTier: undefined, nextTier: undefined, tokens: 0, materials: {} };
  const gainedTokens = summary.tokens;
  const gainedMaterials: Record<string, number> = { ...summary.materials };
  const enemyDropMaterials = rollEnemyKillDrops(outcome.defeatedByEnemyId, rng, enemyMap);
  for (const [materialId, count] of Object.entries(enemyDropMaterials)) {
    if (count > 0) {
      gainedMaterials[materialId] = (gainedMaterials[materialId] ?? 0) + count;
    }
  }

  const previous = current.annihilationRecords[stage.id];
  const previousBestKills = previous?.bestKills ?? 0;
  const previousBestWave = previous?.bestWave ?? 0;
  const bestKills = Math.max(previousBestKills, defeated);
  const bestWave = Math.max(previousBestWave, wave);
  const isNewRecord = bestKills > previousBestKills || bestWave > previousBestWave;

  const save: GameSaveData = {
    ...current,
    progressionTokens: current.progressionTokens + gainedTokens,
    materialInventory: {
      ...current.materialInventory,
      ...Object.fromEntries(Object.entries(gainedMaterials).map(([id, count]) => [
        id, count + (Object.hasOwn(current.materialInventory, id) ? current.materialInventory[id] : 0),
      ])),
    },
    annihilationRecords: {
      ...current.annihilationRecords,
      [stage.id]: {
        bestKills,
        bestWave,
        runs: (previous?.runs ?? 0) + 1,
        clears: (previous?.clears ?? 0) + (outcome.phase === 'victory' ? 1 : 0),
      },
    },
  };
  writeSaveData(save);
  return {
    save,
    gainedTokens,
    gainedMaterials,
    enemyDropMaterials,
    reachedTier: summary.reachedTier,
    nextTier: summary.nextTier,
    isNewRecord,
    bestKills,
    bestWave,
  };
}

export function upsertCustomStageSave(stage: StageDef): GameSaveData {
  const current = loadSaveData();
  const customStages = [...current.customStages];
  const index = customStages.findIndex(({ id }) => id === stage.id);
  if (index < 0) customStages.push(stage);
  else customStages[index] = stage;
  const save = { ...current, customStages };
  writeSaveData(save);
  return save;
}

export function deleteCustomStageSave(stageId: string): GameSaveData {
  const current = loadSaveData();
  const save = { ...current, customStages: current.customStages.filter(({ id }) => id !== stageId) };
  writeSaveData(save);
  return save;
}

/**
 * Records one theater script viewing (Module C-3 剧情回放图鉴).
 * The pure helper withTheaterArchiveView does the merge, this wrapper persists it.
 */
export function recordTheaterArchiveView(
  scriptId: string,
  options: { completed?: boolean; now?: number } = {},
): GameSaveData {
  const save = withTheaterArchiveView(loadSaveData(), scriptId, options);
  writeSaveData(save);
  return save;
}
