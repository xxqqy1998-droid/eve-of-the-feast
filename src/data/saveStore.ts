import {
  DEFAULT_BATTLE_KEYBINDINGS,
  normalizeKeybindings,
  type BattleKeybindings,
} from './keybindings';
import { OPERATORS } from './operators';
import { createDefaultOperatorGrowth } from './progression';
import type { OperatorGrowthState, VoiceLanguage } from './types';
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
  lastSquadIds: string[];
  assistantOperatorId: string;
  homeWallpaperId: HomeWallpaperId;
  soundMuted: boolean;
  bgmMuted: boolean;
  voiceLanguage: VoiceLanguage;
  battleKeybindings: BattleKeybindings;
}

const SAVE_KEY = 'dessert_defense_save_v1';
export const CURRENT_SAVE_VERSION = 3;

function createDefaultSave(): GameSaveData {
  return {
    saveVersion: CURRENT_SAVE_VERSION,
    stageProgress: {},
    operatorGrowth: Object.fromEntries(OPERATORS.map((op) => [op.id, createDefaultOperatorGrowth(op)])),
    materialInventory: {},
    progressionTokens: 0,
    lastSquadIds: [
      'op-croissant',
      'op-strawberry',
      'op-macaron',
      'op-pudding',
      'op-blueberry',
      'op-mint',
    ],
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
        ...Object.fromEntries(Object.entries(readRecord(parsed.operatorGrowth)).filter((entry): entry is [string, OperatorGrowthState] =>
          isGrowthState(entry[1]),
        )),
      },
      materialInventory: Object.fromEntries(
        Object.entries(readRecord(parsed.materialInventory)).filter((entry): entry is [string, number] =>
          isQuantity(entry[1]),
        ),
      ),
      progressionTokens: isQuantity(parsed.progressionTokens) ? parsed.progressionTokens : 0,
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

export function recordStageClear(stageId: string, stars: number): GameSaveData {
  const current = loadSaveData();
  const prev = current.stageProgress[stageId];
  const updated: GameSaveData = {
    ...current,
    stageProgress: {
      ...current.stageProgress,
      [stageId]: {
        stars: Math.max(prev?.stars ?? 0, stars),
        clears: (prev?.clears ?? 0) + 1,
      },
    },
  };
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
