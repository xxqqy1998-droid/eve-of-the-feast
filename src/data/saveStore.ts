export interface StageProgress {
  stars: number; // 1..3
  clears: number;
}

export interface GameSaveData {
  stageProgress: Record<string, StageProgress>;
  lastSquadIds: string[];
  assistantOperatorId: string;
  soundMuted: boolean;
}

const SAVE_KEY = 'dessert_defense_save_v1';

const DEFAULT_SAVE: GameSaveData = {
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
  soundMuted: false,
};

export function loadSaveData(): GameSaveData {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return { ...DEFAULT_SAVE };
    const parsed = JSON.parse(raw) as Partial<GameSaveData>;
    return {
      stageProgress: parsed.stageProgress ?? {},
      lastSquadIds:
        Array.isArray(parsed.lastSquadIds) && parsed.lastSquadIds.length > 0
          ? parsed.lastSquadIds
          : [...DEFAULT_SAVE.lastSquadIds],
      assistantOperatorId: parsed.assistantOperatorId ?? DEFAULT_SAVE.assistantOperatorId,
      soundMuted: Boolean(parsed.soundMuted),
    };
  } catch {
    return { ...DEFAULT_SAVE };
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
  const fresh: GameSaveData = {
    stageProgress: {},
    lastSquadIds: [...DEFAULT_SAVE.lastSquadIds],
    assistantOperatorId: DEFAULT_SAVE.assistantOperatorId,
    soundMuted: loadSaveData().soundMuted,
  };
  writeSaveData(fresh);
  return fresh;
}
