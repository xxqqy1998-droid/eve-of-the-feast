import { MERLOT_SIDE_STORY } from './merlotSideStory';
import type { StageDef, SideStoryDef } from './types';

/**
 * Built-in side-story collections (each holds an arbitrary number of stages).
 * Individual operator stories are registered here in data order.
 */
export const SIDE_STORIES: SideStoryDef[] = [MERLOT_SIDE_STORY];

export const SIDE_STORY_MAP: Record<string, SideStoryDef> = Object.fromEntries(
  SIDE_STORIES.map((story) => [story.id, story]),
);

export const SIDE_STORY_STAGES: StageDef[] = SIDE_STORIES.flatMap((story) => story.stages);

export interface SideStoryUnlockStatus {
  unlocked: boolean;
  hint?: string;
}

export function findSideStoryForStage(
  stage: Pick<StageDef, 'id' | 'sideStoryId'>,
  stories: SideStoryDef[] = SIDE_STORIES,
): SideStoryDef | undefined {
  if (stage.sideStoryId) {
    const byId = stories.find((story) => story.id === stage.sideStoryId);
    if (byId) return byId;
  }
  return stories.find((story) => story.stages.some((entry) => entry.id === stage.id));
}

/**
 * Resolves whether a side-story stage is currently unlocked:
 * - First stage obeys the parent SideStoryDef.unlockCondition.
 * - Subsequent stages require the immediately preceding stage in the same side story to be cleared.
 */
export function resolveSideStoryStageUnlock(
  stage: StageDef,
  stageProgress: Record<string, { clears?: number } | undefined>,
  stories: SideStoryDef[] = SIDE_STORIES,
  ownedOperators: Record<string, boolean | undefined> = {},
): SideStoryUnlockStatus {
  const story = findSideStoryForStage(stage, stories);
  if (!story) return { unlocked: true };

  const idx = story.stages.findIndex((entry) => entry.id === stage.id);
  if (idx < 0) return { unlocked: true };

  if (idx === 0) {
    if (story.unlockCondition.kind === 'always') return { unlocked: true };
    if (story.unlockCondition.kind === 'operator-owned') {
      const owned = Boolean(ownedOperators[story.unlockCondition.operatorId]);
      return {
        unlocked: owned,
        hint: owned ? undefined : (story.unlockCondition.hint ?? `需先获得干员 ${story.unlockCondition.operatorId}`),
      };
    }
    const cleared = (stageProgress[story.unlockCondition.stageId]?.clears ?? 0) > 0;
    return {
      unlocked: cleared,
      hint: cleared ? undefined : (story.unlockCondition.hint ?? `需先通关 ${story.unlockCondition.stageId}`),
    };
  }

  const prev = story.stages[idx - 1];
  const prevCleared = (stageProgress[prev.id]?.clears ?? 0) > 0;
  return {
    unlocked: prevCleared,
    hint: prevCleared ? undefined : `需先通关 ${prev.code}「${prev.name}」`,
  };
}

/**
 * Returns the next stage strictly within the same side-story collection, or undefined at the end.
 */
export function getNextSideStoryStage(
  currentStage: StageDef,
  stories: SideStoryDef[] = SIDE_STORIES,
): StageDef | undefined {
  const story = findSideStoryForStage(currentStage, stories);
  if (!story) return undefined;
  const idx = story.stages.findIndex((entry) => entry.id === currentStage.id);
  if (idx >= 0 && idx + 1 < story.stages.length) {
    return story.stages[idx + 1];
  }
  return undefined;
}
