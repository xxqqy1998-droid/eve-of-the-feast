import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHAPTER1_SCRIPTS } from '../chapter1Scripts';
import {
  CURRENT_SAVE_VERSION,
  createDefaultSaveData,
  exportSaveJson,
  importSaveJson,
  loadSaveData,
  migrateSaveData,
  recordTheaterArchiveView,
  writeSaveData,
  type GameSaveData,
} from '../saveStore';
import { STAGES } from '../stages';
import {
  buildTheaterArchiveEntries,
  filterTheaterArchiveEntries,
  groupTheaterArchiveEntries,
  isTheaterArchiveRecord,
  resolveTheaterTiming,
  resolveTheaterUnlockRule,
  summarizeTheaterArchive,
  withTheaterArchiveView,
} from '../theaterArchive';
import { THEATER_SCRIPTS, THEATER_SHOWCASE_SCRIPT } from '../theaterScripts';
import type { TheaterScriptDef } from '../types';
import { TheaterArchiveView } from '../../ui/TheaterArchiveView';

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

function saveWithClears(stageIds: string[]): GameSaveData {
  const save = createDefaultSaveData();
  return {
    ...save,
    stageProgress: Object.fromEntries(stageIds.map((id) => [id, { stars: 3, clears: 1 }])),
  };
}

describe('Stage 24 theater replay archive — save migration', () => {
  it('upgrades a v6 save to v7 and starts an empty archive without losing progress', () => {
    const migrated = migrateSaveData({
      saveVersion: 6,
      stageProgress: { 'stage-1-1': { stars: 3, clears: 2 } },
      progressionTokens: 120,
      annihilationRecords: { 'endless-1': { bestKills: 40, bestWave: 3, runs: 2, clears: 1 } },
    });

    expect(migrated.saveVersion).toBe(CURRENT_SAVE_VERSION);
    expect(CURRENT_SAVE_VERSION).toBe(8);
    expect(migrated.theaterArchive).toEqual({});
    expect(migrated.stageProgress['stage-1-1']).toEqual({ stars: 3, clears: 2 });
    expect(migrated.progressionTokens).toBe(120);
    expect(migrated.annihilationRecords['endless-1']?.bestKills).toBe(40);
  });

  it('drops malformed archive records while keeping valid ones', () => {
    const migrated = migrateSaveData({
      saveVersion: 7,
      stageProgress: {},
      theaterArchive: {
        broken: { unlockedAt: 'yesterday', completedCount: 1, lastViewedAt: 2 },
        negative: { unlockedAt: -5, completedCount: 1, lastViewedAt: 2 },
        fractional: { unlockedAt: 1, completedCount: 1.5, lastViewedAt: 2 },
        'ch1-1-1-before': { unlockedAt: 1000, completedCount: 3, lastViewedAt: 2000 },
      },
    });

    expect(Object.keys(migrated.theaterArchive)).toEqual(['ch1-1-1-before']);
    expect(isTheaterArchiveRecord({ unlockedAt: 0, completedCount: 0, lastViewedAt: 0 })).toBe(true);
    expect(isTheaterArchiveRecord(null)).toBe(false);
    expect(isTheaterArchiveRecord({ unlockedAt: 0 })).toBe(false);
  });

  it('keeps the theater archive, module branch and trained levels in the same exported save', () => {
    const base = saveWithClears(['stage-1-1']);
    const trained: GameSaveData = {
      ...base,
      operatorGrowth: {
        ...base.operatorGrowth,
        'op-sera': { ...base.operatorGrowth['op-sera'], elite: 2, level: 60, moduleLevel: 3, moduleId: 'mod-sera-ledger-ruler' },
      },
    };
    const save = withTheaterArchiveView(trained, 'ch1-1-1-after', { now: 1234 });
    const result = importSaveJson(exportSaveJson(save));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.save.stageProgress).toEqual(save.stageProgress);
    expect(result.save.theaterArchive).toEqual(save.theaterArchive);
    expect(result.save.operatorGrowth['op-sera']).toEqual(save.operatorGrowth['op-sera']);
  });
});

describe('Stage 24 theater replay archive — view recording', () => {
  it('accumulates completed viewings while preserving the first unlock timestamp', () => {
    const base = createDefaultSaveData();
    const first = withTheaterArchiveView(base, 'ch1-1-1-before', { now: 1000 });
    const second = withTheaterArchiveView(first, 'ch1-1-1-before', { now: 5000 });

    expect(first.theaterArchive['ch1-1-1-before']).toEqual({
      unlockedAt: 1000,
      completedCount: 1,
      lastViewedAt: 1000,
    });
    expect(second.theaterArchive['ch1-1-1-before']?.unlockedAt).toBe(1000);
    expect(second.theaterArchive['ch1-1-1-before']?.completedCount).toBe(2);
    expect(second.theaterArchive['ch1-1-1-before']?.lastViewedAt).toBe(5000);

    const opened = withTheaterArchiveView(second, 'ch1-1-1-before', { completed: false, now: 9000 });
    expect(opened.theaterArchive['ch1-1-1-before']?.completedCount).toBe(2);
    expect(opened.theaterArchive['ch1-1-1-before']?.lastViewedAt).toBe(9000);
  });

  it('ignores empty script ids and persists recordings through the save store', () => {
    const base = createDefaultSaveData();
    expect(withTheaterArchiveView(base, '  ', { now: 1 })).toBe(base);

    writeSaveData(base);
    recordTheaterArchiveView('ch1-1-1-after', { completed: true, now: 777 });
    recordTheaterArchiveView('ch1-1-1-after', { completed: true, now: 888 });

    const reloaded = loadSaveData();
    expect(reloaded.theaterArchive['ch1-1-1-after']).toEqual({
      unlockedAt: 777,
      completedCount: 2,
      lastViewedAt: 888,
    });
    // Persisted payload stays version-tagged so imports keep migrating forward.
    expect(JSON.parse(storage.get(SAVE_KEY) ?? '{}').saveVersion).toBe(CURRENT_SAVE_VERSION);
  });
});

describe('Stage 24 theater replay archive — unlock rules', () => {
  it('derives per-stage unlocks from stage progress', () => {
    const beforeScript = THEATER_SCRIPTS.find((script) => script.id === 'ch1-1-1-before');
    expect(beforeScript).toBeDefined();

    const lockedSave = createDefaultSaveData();
    const clearedSave = saveWithClears(['stage-1-1']);

    const lockedEntry = buildTheaterArchiveEntries([beforeScript!], lockedSave, STAGES)[0];
    const unlockedEntry = buildTheaterArchiveEntries([beforeScript!], clearedSave, STAGES)[0];

    expect(lockedEntry.unlocked).toBe(false);
    expect(lockedEntry.viewed).toBe(false);
    expect(lockedEntry.stageCode).toBe('1-1');
    expect(lockedEntry.unlockHint).toBe('1-1 通关后收录');
    expect(unlockedEntry.unlocked).toBe(true);
    expect(unlockedEntry.viewed).toBe(false);
    expect(unlockedEntry.completedCount).toBe(0);
  });

  it('unlocks interlude scripts once any stage of that chapter is cleared', () => {
    const rule = resolveTheaterUnlockRule(THEATER_SHOWCASE_SCRIPT, STAGES);
    expect(rule).toEqual({
      kind: 'chapter',
      chapter: 1,
      hint: '通关第 1 章任意关卡后收录',
    });
    expect(resolveTheaterTiming(THEATER_SHOWCASE_SCRIPT)).toBe('interlude');

    const locked = buildTheaterArchiveEntries([THEATER_SHOWCASE_SCRIPT], createDefaultSaveData(), STAGES);
    expect(locked[0]?.unlocked).toBe(false);

    const unlocked = buildTheaterArchiveEntries(
      [THEATER_SHOWCASE_SCRIPT],
      saveWithClears(['stage-1-7']),
      STAGES,
    );
    expect(unlocked[0]?.unlocked).toBe(true);

    const futureChapter = { ...THEATER_SHOWCASE_SCRIPT, chapter: 2 };
    expect(buildTheaterArchiveEntries([futureChapter], saveWithClears(['stage-1-7']), STAGES)[0]?.unlocked).toBe(false);
  });

  it('treats any recorded viewing as unlocked even without stage clears', () => {
    const script = CHAPTER1_SCRIPTS.find((entry) => entry.id === 'ch1-1-10-after');
    expect(script).toBeDefined();

    const saved = withTheaterArchiveView(createDefaultSaveData(), script!.id, { now: 42 });
    const entry = buildTheaterArchiveEntries([script!], saved, STAGES)[0];

    expect(entry.unlocked).toBe(true);
    expect(entry.viewed).toBe(true);
    expect(entry.completedCount).toBe(1);
  });
});

describe('Stage 24 theater replay archive — entries, filters and summary', () => {
  const entries = buildTheaterArchiveEntries(THEATER_SCRIPTS, saveWithClears(['stage-1-1', 'stage-1-3']), STAGES);

  it('sorts entries by chapter, stage code, then before/interlude/after order', () => {
    const ids = entries.map((entry) => entry.script.id);
    expect(ids.slice(0, 3)).toEqual(['ch1-1-1-before', 'ch1-1-1-after', 'ch1-1-2-before']);
    // The showcase interlude has no stage binding, so it sorts after bound stages.
    const showcaseIndex = ids.indexOf(THEATER_SHOWCASE_SCRIPT.id);
    expect(showcaseIndex).toBeGreaterThan(ids.indexOf('ch1-1-2-before'));
  });

  it('filters by chapter, timing, keyword and unlock state', () => {
    const ch1Entries = entries.filter((entry) => !entry.isSideStory && entry.script.chapter === 1);
    const ch2Entries = entries.filter((entry) => !entry.isSideStory && entry.script.chapter === 2);
    expect(filterTheaterArchiveEntries(entries, { chapter: 1 })).toHaveLength(ch1Entries.length);
    expect(filterTheaterArchiveEntries(entries, { chapter: 2 })).toHaveLength(ch2Entries.length);
    expect(ch2Entries.length).toBe(20);
    expect(filterTheaterArchiveEntries(entries, { chapter: 'side-story' })).toHaveLength(
      entries.length - ch1Entries.length - ch2Entries.length,
    );
    expect(filterTheaterArchiveEntries(entries, { chapter: 3 })).toHaveLength(0);

    const beforeOnly = filterTheaterArchiveEntries(entries, { timing: 'before' });
    expect(beforeOnly.length).toBeGreaterThan(0);
    expect(beforeOnly.every((entry) => entry.timing === 'before')).toBe(true);

    const searched = filterTheaterArchiveEntries(entries, { query: '舒芙蕾' });
    expect(searched.length).toBeGreaterThan(0);
    expect(searched.every((entry) => entry.searchText.includes('舒芙蕾'))).toBe(true);

    const unlockedOnly = filterTheaterArchiveEntries(entries, { onlyUnlocked: true });
    expect(unlockedOnly.every((entry) => entry.unlocked)).toBe(true);
    expect(unlockedOnly.map((entry) => entry.script.id)).toEqual(
      expect.arrayContaining(['ch1-1-1-before', 'ch1-1-1-after', 'ch1-1-3-before']),
    );
    expect(unlockedOnly.map((entry) => entry.script.id)).not.toContain('ch1-1-10-before');
  });

  it('groups and summarizes archive progress per chapter', () => {
    const groups = groupTheaterArchiveEntries(entries);
    expect(groups).toHaveLength(3);
    expect(groups[0].isSideStory).toBe(false);
    expect(groups[0].chapter).toBe(1);
    expect(groups[1].isSideStory).toBe(false);
    expect(groups[1].chapter).toBe(2);
    expect(groups[2].isSideStory).toBe(true);

    const summary = summarizeTheaterArchive(entries);
    expect(summary.total).toBe(THEATER_SCRIPTS.length);
    expect(summary.unlocked).toBe(groups[0].unlocked + groups[1].unlocked + groups[2].unlocked);
    expect(summary.unlocked).toBeLessThan(summary.total);
    expect(summary.completionPct).toBe(Math.round((summary.unlocked / summary.total) * 100));
    expect(summary.chapters[0]).toEqual({
      chapter: 1,
      total: groups[0].total,
      unlocked: groups[0].unlocked,
    });
    expect(summary.chapters[1]).toEqual({
      chapter: 2,
      total: groups[1].total,
      unlocked: groups[1].unlocked,
    });
  });

  it('reports zero progress safely for an empty catalog', () => {
    const summary = summarizeTheaterArchive([]);
    expect(summary).toEqual({ total: 0, unlocked: 0, viewed: 0, completionPct: 0, chapters: [] });
  });
});

describe('Stage 24 theater replay archive — view rendering', () => {
  const noop = () => undefined;

  it('renders locked entries with their unlock hint', () => {
    const html = renderToStaticMarkup(
      createElement(TheaterArchiveView, {
        saveData: createDefaultSaveData(),
        onUpdateSave: noop,
        onBack: noop,
      }),
    );

    expect(html).toContain('剧情回放图鉴');
    expect(html).toContain('尚未解锁');
    expect(html).toContain('1-1 通关后收录');
    expect(html).toContain('清晨门前的铁皮敲门声');
  });

  it('renders replay affordances for unlocked entries', () => {
    const html = renderToStaticMarkup(
      createElement(TheaterArchiveView, {
        saveData: saveWithClears(['stage-1-1']),
        onUpdateSave: noop,
        onBack: noop,
      }),
    );

    expect(html).toContain('回放该剧情');
    expect(html).toContain('回放不会重复结算奖励');
    expect(html).not.toContain('尚未解锁');
  });

  it('renders an empty state when filters exclude every script', () => {
    const scripts: TheaterScriptDef[] = [];
    const html = renderToStaticMarkup(
      createElement(TheaterArchiveView, {
        saveData: createDefaultSaveData(),
        scripts,
        onUpdateSave: noop,
        onBack: noop,
      }),
    );

    expect(html).toContain('剧场档案还是空的');
  });
});
