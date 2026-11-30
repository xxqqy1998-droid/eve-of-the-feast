import type { StageDef, TheaterScriptDef } from './types';

/**
 * Module C-3：剧情回放图鉴（Theater Replay Archive）
 *
 * 设计原则：
 * 1. 解锁状态尽量「可推导」——只要关卡已通关，就视为对应剧情已收录，
 *    老存档无需迁移脚本即可立刻获得合理图鉴进度。
 * 2. 持久化只记录「已观看 / 完整观看次数 / 最近观看时间」，
 *    避免把可推导信息写进存档造成版本漂移。
 * 3. 全部逻辑为纯函数，便于单元测试与 UI 复用。
 */

export interface TheaterArchiveRecord {
  /** 首次收录（开始观看或通关对应关卡）时间戳 */
  unlockedAt: number;
  /** 完整观看（含跳过）次数 */
  completedCount: number;
  /** 最近一次观看时间戳 */
  lastViewedAt: number;
}

export type TheaterArchiveTiming = 'before' | 'after' | 'interlude';

export interface TheaterArchiveEntry {
  script: TheaterScriptDef;
  timing: TheaterArchiveTiming;
  isSideStory: boolean;
  sideStoryId?: string;
  stageId?: string;
  stageCode?: string;
  stageName?: string;
  unlocked: boolean;
  viewed: boolean;
  completedCount: number;
  unlockHint: string;
  searchText: string;
}

export interface TheaterArchiveSummary {
  total: number;
  unlocked: number;
  viewed: number;
  completionPct: number;
  chapters: Array<{ chapter: number; total: number; unlocked: number }>;
}

export interface TheaterArchiveChapterGroup {
  groupKey: string;
  isSideStory: boolean;
  chapter: number;
  total: number;
  unlocked: number;
  entries: TheaterArchiveEntry[];
}

export interface TheaterArchiveFilterOptions {
  chapter?: number | 'all' | 'side-story';
  timing?: TheaterArchiveTiming | 'all';
  query?: string;
  onlyUnlocked?: boolean;
}

/** 只依赖存档里的最小结构，避免与 saveStore 形成循环依赖。 */
export interface TheaterArchiveSaveView {
  stageProgress: Record<string, { stars: number; clears: number }>;
  theaterArchive: Record<string, TheaterArchiveRecord>;
}

export type TheaterUnlockRule =
  | { kind: 'stage'; stageId: string; hint: string }
  | { kind: 'side-story'; sideStoryId: string; hint: string }
  | { kind: 'chapter'; chapter: number; hint: string };

const TIMING_ORDER: Record<TheaterArchiveTiming, number> = {
  before: 0,
  interlude: 1,
  after: 2,
};

export const THEATER_TIMING_LABELS: Record<TheaterArchiveTiming, string> = {
  before: '战前',
  interlude: '间章',
  after: '战后',
};

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function isTheaterArchiveRecord(value: unknown): value is TheaterArchiveRecord {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return (
    isNonNegativeInteger(record.unlockedAt) &&
    isNonNegativeInteger(record.completedCount) &&
    isNonNegativeInteger(record.lastViewedAt)
  );
}

export function readTheaterArchiveRecord(
  save: Pick<TheaterArchiveSaveView, 'theaterArchive'> | null | undefined,
  scriptId: string,
): TheaterArchiveRecord | undefined {
  if (!save || !save.theaterArchive) return undefined;
  return Object.hasOwn(save.theaterArchive, scriptId) ? save.theaterArchive[scriptId] : undefined;
}

export function resolveTheaterTiming(script: TheaterScriptDef): TheaterArchiveTiming {
  return script.timing ?? 'interlude';
}

function resolveSideStoryFlag(script: TheaterScriptDef, stages: StageDef[]): { isSideStory: boolean; sideStoryId?: string } {
  if (script.sideStoryId) return { isSideStory: true, sideStoryId: script.sideStoryId };
  if (script.stageId) {
    const stage = stages.find((entry) => entry.id === script.stageId);
    if (stage?.stageKind === 'side-story') {
      return { isSideStory: true, sideStoryId: stage.sideStoryId };
    }
  }
  return { isSideStory: false };
}

/**
 * 解锁规则：
 * - 绑定了关卡的剧情（战前 / 战后）→ 通关该关卡后收录。
 * - 故事集间章 → 仅通关所属故事集内关卡后收录，不与主线互通。
 * - 主线/常规间章 → 仅通关所属章节非故事集关卡后收录，不与故事集互通。
 */
export function resolveTheaterUnlockRule(
  script: TheaterScriptDef,
  stages: StageDef[] = [],
): TheaterUnlockRule {
  if (script.stageId) {
    const stage = stages.find((entry) => entry.id === script.stageId);
    const label = stage?.code ?? script.stageId;
    return { kind: 'stage', stageId: script.stageId, hint: `${label} 通关后收录` };
  }
  if (script.sideStoryId) {
    return {
      kind: 'side-story',
      sideStoryId: script.sideStoryId,
      hint: '通关所属故事集任意关卡后收录',
    };
  }
  return {
    kind: 'chapter',
    chapter: script.chapter,
    hint: `通关第 ${script.chapter} 章任意关卡后收录`,
  };
}

export function isTheaterScriptUnlocked(
  script: TheaterScriptDef,
  save: TheaterArchiveSaveView,
  stages: StageDef[] = [],
): boolean {
  if (readTheaterArchiveRecord(save, script.id)) return true;

  const rule = resolveTheaterUnlockRule(script, stages);
  if (rule.kind === 'stage') {
    return (save.stageProgress[rule.stageId]?.clears ?? 0) > 0;
  }
  if (rule.kind === 'side-story') {
    return stages.some(
      (stage) =>
        stage.stageKind === 'side-story' &&
        stage.sideStoryId === rule.sideStoryId &&
        (save.stageProgress[stage.id]?.clears ?? 0) > 0,
    );
  }

  return stages.some(
    (stage) =>
      stage.stageKind !== 'side-story' &&
      stage.chapter === rule.chapter &&
      (save.stageProgress[stage.id]?.clears ?? 0) > 0,
  );
}

function parseStageCodeOrder(code: string | undefined): number {
  if (!code) return Number.MAX_SAFE_INTEGER;
  const match = code.match(/(\d+)\D+(\d+)/);
  if (!match) return Number.MAX_SAFE_INTEGER;
  return Number(match[1]) * 1000 + Number(match[2]);
}

function buildSearchText(script: TheaterScriptDef, stageCode: string | undefined): string {
  const speakers = new Set<string>();
  for (const line of script.lines) {
    if (line.speakerName.trim().length > 0) speakers.add(line.speakerName.trim());
  }
  return [
    script.title,
    script.summary,
    stageCode ?? '',
    `第${script.chapter}章`,
    ...speakers,
  ]
    .join(' ')
    .toLowerCase();
}

export function buildTheaterArchiveEntry(
  script: TheaterScriptDef,
  save: TheaterArchiveSaveView,
  stages: StageDef[] = [],
): TheaterArchiveEntry {
  const record = readTheaterArchiveRecord(save, script.id);
  const stage = script.stageId ? stages.find((entry) => entry.id === script.stageId) : undefined;
  const rule = resolveTheaterUnlockRule(script, stages);
  const { isSideStory, sideStoryId } = resolveSideStoryFlag(script, stages);
  return {
    script,
    timing: resolveTheaterTiming(script),
    isSideStory,
    sideStoryId,
    stageId: script.stageId,
    stageCode: stage?.code,
    stageName: stage?.name,
    unlocked: isTheaterScriptUnlocked(script, save, stages),
    viewed: Boolean(record),
    completedCount: record?.completedCount ?? 0,
    unlockHint: rule.hint,
    searchText: buildSearchText(script, stage?.code),
  };
}

export function compareTheaterArchiveEntries(
  a: TheaterArchiveEntry,
  b: TheaterArchiveEntry,
): number {
  if (a.isSideStory !== b.isSideStory) return a.isSideStory ? 1 : -1;
  if (a.script.chapter !== b.script.chapter) return a.script.chapter - b.script.chapter;
  const stageDelta = parseStageCodeOrder(a.stageCode) - parseStageCodeOrder(b.stageCode);
  if (stageDelta !== 0) return stageDelta;
  const timingDelta = TIMING_ORDER[a.timing] - TIMING_ORDER[b.timing];
  if (timingDelta !== 0) return timingDelta;
  return a.script.id.localeCompare(b.script.id);
}

export function buildTheaterArchiveEntries(
  scripts: TheaterScriptDef[],
  save: TheaterArchiveSaveView,
  stages: StageDef[] = [],
): TheaterArchiveEntry[] {
  return scripts
    .map((script) => buildTheaterArchiveEntry(script, save, stages))
    .sort(compareTheaterArchiveEntries);
}

export function filterTheaterArchiveEntries(
  entries: TheaterArchiveEntry[],
  options: TheaterArchiveFilterOptions = {},
): TheaterArchiveEntry[] {
  const { chapter = 'all', timing = 'all', query = '', onlyUnlocked = false } = options;
  const keyword = query.trim().toLowerCase();
  return entries.filter((entry) => {
    if (onlyUnlocked && !entry.unlocked) return false;
    if (chapter === 'side-story') {
      if (!entry.isSideStory) return false;
    } else if (chapter !== 'all') {
      if (entry.isSideStory || entry.script.chapter !== chapter) return false;
    }
    if (timing !== 'all' && entry.timing !== timing) return false;
    if (keyword.length > 0 && !entry.searchText.includes(keyword)) return false;
    return true;
  });
}

export function groupTheaterArchiveEntries(
  entries: TheaterArchiveEntry[],
): TheaterArchiveChapterGroup[] {
  const groups = new Map<string, TheaterArchiveChapterGroup>();
  for (const entry of entries) {
    const groupKey = entry.isSideStory ? 'side-story' : `chapter-${entry.script.chapter}`;
    const group = groups.get(groupKey) ?? {
      groupKey,
      isSideStory: entry.isSideStory,
      chapter: entry.script.chapter,
      total: 0,
      unlocked: 0,
      entries: [],
    };
    group.entries.push(entry);
    group.total += 1;
    if (entry.unlocked) group.unlocked += 1;
    groups.set(groupKey, group);
  }
  return [...groups.values()].sort((a, b) => {
    if (a.isSideStory !== b.isSideStory) return a.isSideStory ? 1 : -1;
    return a.chapter - b.chapter;
  });
}

export function summarizeTheaterArchive(entries: TheaterArchiveEntry[]): TheaterArchiveSummary {
  const chapters = new Map<number, { chapter: number; total: number; unlocked: number }>();
  let unlocked = 0;
  let viewed = 0;
  for (const entry of entries) {
    if (entry.unlocked) unlocked += 1;
    if (entry.viewed) viewed += 1;
    if (entry.isSideStory) continue;
    const chapter = entry.script.chapter;
    const bucket = chapters.get(chapter) ?? { chapter, total: 0, unlocked: 0 };
    bucket.total += 1;
    if (entry.unlocked) bucket.unlocked += 1;
    chapters.set(chapter, bucket);
  }
  const total = entries.length;
  return {
    total,
    unlocked,
    viewed,
    completionPct: total > 0 ? Math.round((unlocked / total) * 100) : 0,
    chapters: [...chapters.values()].sort((a, b) => a.chapter - b.chapter),
  };
}

export function summarizeSideStoryArchive(entries: TheaterArchiveEntry[]): { total: number; unlocked: number } {
  let total = 0;
  let unlocked = 0;
  for (const entry of entries) {
    if (!entry.isSideStory) continue;
    total += 1;
    if (entry.unlocked) unlocked += 1;
  }
  return { total, unlocked };
}

/**
 * 记录一次观看（纯函数）。已收录的剧情保留首次收录时间，仅累加观看次数。
 */
export function withTheaterArchiveView<T extends { theaterArchive: Record<string, TheaterArchiveRecord> }>(
  save: T,
  scriptId: string,
  options: { completed?: boolean; now?: number } = {},
): T {
  if (scriptId.trim().length === 0) return save;
  const now = options.now ?? Date.now();
  const completed = options.completed ?? true;
  const previous = readTheaterArchiveRecord(save, scriptId);
  const next: TheaterArchiveRecord = {
    unlockedAt: previous?.unlockedAt ?? now,
    completedCount: Math.min(Number.MAX_SAFE_INTEGER, (previous?.completedCount ?? 0) + (completed ? 1 : 0)),
    lastViewedAt: now,
  };
  return {
    ...save,
    theaterArchive: { ...save.theaterArchive, [scriptId]: next },
  };
}
