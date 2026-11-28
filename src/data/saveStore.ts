import {
  DEFAULT_BATTLE_KEYBINDINGS,
  normalizeKeybindings,
  type BattleKeybindings,
} from './keybindings';
import type { VoiceLanguage } from './types';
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
  lastSquadIds: string[];
  assistantOperatorId: string;
  homeWallpaperId: HomeWallpaperId;
  soundMuted: boolean;
  bgmMuted: boolean;
  voiceLanguage: VoiceLanguage;
  battleKeybindings: BattleKeybindings;
}

const SAVE_KEY = 'dessert_defense_save_v1';
export const CURRENT_SAVE_VERSION = 2;

const DEFAULT_SAVE: GameSaveData = {
  saveVersion: CURRENT_SAVE_VERSION,
  stageProgress: {},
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

export function loadSaveData(): GameSaveData {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return { ...DEFAULT_SAVE, battleKeybindings: { ...DEFAULT_BATTLE_KEYBINDINGS } };
    const parsed = JSON.parse(raw) as Partial<GameSaveData>;
    return {
      saveVersion: CURRENT_SAVE_VERSION,
      stageProgress: parsed.stageProgress ?? {},
      lastSquadIds:
        Array.isArray(parsed.lastSquadIds) && parsed.lastSquadIds.length > 0
          ? parsed.lastSquadIds
          : [...DEFAULT_SAVE.lastSquadIds],
      assistantOperatorId: parsed.assistantOperatorId ?? DEFAULT_SAVE.assistantOperatorId,
      homeWallpaperId: normalizeHomeWallpaperId(parsed.homeWallpaperId),
      soundMuted: Boolean(parsed.soundMuted),
      bgmMuted: Boolean(parsed.bgmMuted),
      voiceLanguage: parsed.voiceLanguage === 'ja' ? 'ja' : 'zh',
      battleKeybindings: normalizeKeybindings(parsed.battleKeybindings),
    };
  } catch {
    return { ...DEFAULT_SAVE, battleKeybindings: { ...DEFAULT_BATTLE_KEYBINDINGS } };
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
    saveVersion: CURRENT_SAVE_VERSION,
    stageProgress: {},
    lastSquadIds: [...DEFAULT_SAVE.lastSquadIds],
    assistantOperatorId: DEFAULT_SAVE.assistantOperatorId,
    homeWallpaperId: prev.homeWallpaperId,
    soundMuted: prev.soundMuted,
    bgmMuted: prev.bgmMuted,
    voiceLanguage: prev.voiceLanguage,
    battleKeybindings: prev.battleKeybindings,
  };
  writeSaveData(fresh);
  return fresh;
}
