import { resolveRecruitableOperator } from './gacha';
import {
  DEFAULT_BATTLE_KEYBINDINGS,
  normalizeKeybindings,
  type BattleKeybindings,
} from './keybindings';
import { OPERATOR_MAP, OPERATORS } from './operators';
import { createDefaultOperatorGrowth } from './progression';
import type { InstalledModEntry } from './modTypes';
import type {
  AnnihilationRewardTier,
  AnnihilationStageRecord,
  AnnihilationStageRule,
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
  installedMods: InstalledModEntry[];
  lastSquadIds: string[];
  assistantOperatorId: string;
  homeWallpaperId: HomeWallpaperId;
  soundMuted: boolean;
  bgmMuted: boolean;
  voiceLanguage: VoiceLanguage;
  battleKeybindings: BattleKeybindings;
}

const SAVE_KEY = 'dessert_defense_save_v1';
export const CURRENT_SAVE_VERSION = 4;

const STARTER_IDS = ['op-croissant', 'op-strawberry', 'op-macaron', 'op-pudding', 'op-blueberry', 'op-mint'];

function createDefaultSave(): GameSaveData {
  return {
    saveVersion: CURRENT_SAVE_VERSION,
    stageProgress: {},
    operatorGrowth: Object.fromEntries(OPERATORS.map((op) => [op.id, createDefaultOperatorGrowth(op)])),
    materialInventory: {},
    progressionTokens: 0,
    ownedOperators: Object.fromEntries(STARTER_IDS.map((id) => [id, true])),
    gachaUnlockTickets: 1,
    sparkTokens: 0,
    unlockedBannerIds: ['banner-starter', 'banner-standard'],
    bannerStates: {},
    gachaHistory: [],
    shopPurchases: {},
    customStages: [],
    clearedChallengeIds: {},
    annihilationRecords: {},
    installedMods: [],
    lastSquadIds: [...STARTER_IDS],
    assistantOperatorId: 'op-croissant',
    homeWallpaperId: DEFAULT_HOME_WALLPAPER_ID,
    soundMuted: false,
    bgmMuted: false,
    voiceLanguage: 'zh',
    battleKeybindings: { ...DEFAULT_BATTLE_KEYBINDINGS },
  };
}

function readRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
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

function isGrowthState(value: unknown): value is OperatorGrowthState {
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

export function loadSaveData(): GameSaveData {
  const defaults = createDefaultSave();
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<GameSaveData>;
    return {
      saveVersion: CURRENT_SAVE_VERSION,
      stageProgress: parsed.stageProgress ?? {},
      operatorGrowth: {
        ...defaults.operatorGrowth,
        ...readTypedRecord(parsed.operatorGrowth, isGrowthState),
      },
      materialInventory: readTypedRecord(parsed.materialInventory, isQuantity),
      progressionTokens: isQuantity(parsed.progressionTokens) ? parsed.progressionTokens : defaults.progressionTokens,
      ownedOperators: { ...defaults.ownedOperators, ...readTypedRecord(parsed.ownedOperators, isBoolean) },
      gachaUnlockTickets: isQuantity(parsed.gachaUnlockTickets) ? parsed.gachaUnlockTickets : defaults.gachaUnlockTickets,
      sparkTokens: isQuantity(parsed.sparkTokens) ? parsed.sparkTokens : defaults.sparkTokens,
      unlockedBannerIds: Array.isArray(parsed.unlockedBannerIds)
        ? parsed.unlockedBannerIds.filter((id) => typeof id === 'string') : defaults.unlockedBannerIds,
      bannerStates: readTypedRecord(parsed.bannerStates, isBannerState),
      gachaHistory: Array.isArray(parsed.gachaHistory)
        ? parsed.gachaHistory.filter(isPullRecord).map(normalizePullRecord).slice(-200) : [],
      shopPurchases: readTypedRecord(parsed.shopPurchases, isQuantity),
      customStages: Array.isArray(parsed.customStages)
        ? parsed.customStages.filter((stage) => typeof readRecord(stage).id === 'string') : [],
      clearedChallengeIds: readTypedRecord(parsed.clearedChallengeIds, isBoolean),
      annihilationRecords: readTypedRecord(parsed.annihilationRecords, isAnnihilationRecord),
      installedMods: Array.isArray(parsed.installedMods)
        ? parsed.installedMods.filter(isInstalledModEntry)
        : [],
      lastSquadIds:
        Array.isArray(parsed.lastSquadIds) && parsed.lastSquadIds.length > 0
          ? parsed.lastSquadIds
          : defaults.lastSquadIds,
      assistantOperatorId: parsed.assistantOperatorId ?? defaults.assistantOperatorId,
      homeWallpaperId: normalizeHomeWallpaperId(parsed.homeWallpaperId),
      soundMuted: Boolean(parsed.soundMuted),
      bgmMuted: Boolean(parsed.bgmMuted),
      voiceLanguage: parsed.voiceLanguage === 'ja' ? 'ja' : 'zh',
      battleKeybindings: normalizeKeybindings(parsed.battleKeybindings),
    };
  } catch {
    return defaults;
  }
}

export function writeSaveData(data: GameSaveData): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota or storage restriction errors
  }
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
    ...createDefaultSave(),
    homeWallpaperId: prev.homeWallpaperId,
    soundMuted: prev.soundMuted,
    bgmMuted: prev.bgmMuted,
    voiceLanguage: prev.voiceLanguage,
    battleKeybindings: prev.battleKeybindings,
  };
  writeSaveData(fresh);
  return fresh;
}

export function applyStageRewards(stage: StageDef, stars: number, {
  isChallenge = stage.stageKind === 'challenge',
  rng = Math.random,
  operatorCatalog = OPERATORS,
}: { isChallenge?: boolean; rng?: () => number; operatorCatalog?: OperatorDef[] } = {}): {
  save: GameSaveData;
  firstClear: boolean;
  gainedTokens: number;
  gainedTickets: number;
  unlockedOperatorId?: string;
  gainedMaterials: Record<string, number>;
} {
  const current = loadSaveData();
  if (!Number.isInteger(stars) || stars < 1 || stars > 3) {
    return { save: current, firstClear: false, gainedTokens: 0, gainedTickets: 0, gainedMaterials: {} };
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
  return { save, firstClear, gainedTokens, gainedTickets, unlockedOperatorId, gainedMaterials: Object.fromEntries(gainedMaterials) };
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
}

export function applyAnnihilationRewards(stage: StageDef, outcome: AnnihilationRewardOutcome): {
  save: GameSaveData;
  gainedTokens: number;
  gainedMaterials: Record<string, number>;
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
  const gainedMaterials = { ...summary.materials };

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
