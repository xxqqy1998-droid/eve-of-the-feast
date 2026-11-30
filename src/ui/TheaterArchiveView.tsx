import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Clock3,
  Lock,
  Play,
  Search,
  Sparkles,
  Users,
} from 'lucide-react';
import { UI_DECORS, UI_ICONS } from '../assets/uiAssets';
import { soundManager } from '../audio/SoundManager';
import type { GameSaveData } from '../data/saveStore';
import { STAGES } from '../data/stages';
import {
  THEATER_TIMING_LABELS,
  buildTheaterArchiveEntries,
  filterTheaterArchiveEntries,
  groupTheaterArchiveEntries,
  summarizeSideStoryArchive,
  summarizeTheaterArchive,
  withTheaterArchiveView,
  type TheaterArchiveEntry,
  type TheaterArchiveTiming,
} from '../data/theaterArchive';
import { THEATER_SCRIPTS } from '../data/theaterScripts';
import type { StageDef, TheaterScriptDef } from '../data/types';
import { TheaterDialogPlayer } from './TheaterDialogPlayer';

interface TheaterArchiveViewProps {
  saveData: GameSaveData;
  scripts?: TheaterScriptDef[];
  stages?: StageDef[];
  onUpdateSave: (next: GameSaveData) => void;
  onBack: () => void;
}

type TimingFilter = TheaterArchiveTiming | 'all';

const TIMING_FILTERS: Array<{ id: TimingFilter; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'before', label: '战前' },
  { id: 'interlude', label: '间章' },
  { id: 'after', label: '战后' },
];

const TIMING_BADGE_CLASS: Record<TheaterArchiveTiming, string> = {
  before: 'border-[#93C5FD] bg-[#EFF6FF] text-[#1D4ED8]',
  interlude: 'border-[#FCD34D] bg-[#FEF9C3] text-[#92400E]',
  after: 'border-[#F9A8D4] bg-[#FDF2F8] text-[#9D174D]',
};

function formatTimestamp(timestamp: number | undefined): string {
  if (!timestamp || !Number.isFinite(timestamp) || timestamp <= 0) return '—';
  try {
    return new Date(timestamp).toLocaleString('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

function collectSpeakers(entry: TheaterArchiveEntry): string[] {
  const names: string[] = [];
  for (const line of entry.script.lines) {
    const name = line.speakerName.trim();
    if (name.length > 0 && !names.includes(name)) names.push(name);
  }
  return names;
}

export function TheaterArchiveView({
  saveData,
  scripts = THEATER_SCRIPTS,
  stages = STAGES,
  onUpdateSave,
  onBack,
}: TheaterArchiveViewProps) {
  const [chapterFilter, setChapterFilter] = useState<number | 'all' | 'side-story'>('all');
  const [timingFilter, setTimingFilter] = useState<TimingFilter>('all');
  const [query, setQuery] = useState('');
  const [onlyUnlocked, setOnlyUnlocked] = useState(false);
  const [selectedScriptId, setSelectedScriptId] = useState<string | null>(null);
  const [activeScriptId, setActiveScriptId] = useState<string | null>(null);

  const entries = useMemo(
    () => buildTheaterArchiveEntries(scripts, saveData, stages),
    [scripts, saveData, stages],
  );
  const summary = useMemo(() => summarizeTheaterArchive(entries), [entries]);
  const sideStorySummary = useMemo(() => summarizeSideStoryArchive(entries), [entries]);
  const visibleEntries = useMemo(
    () => filterTheaterArchiveEntries(entries, {
      chapter: chapterFilter,
      timing: timingFilter,
      query,
      onlyUnlocked,
    }),
    [chapterFilter, entries, onlyUnlocked, query, timingFilter],
  );
  const groups = useMemo(() => groupTheaterArchiveEntries(visibleEntries), [visibleEntries]);

  const selectedEntry =
    entries.find((entry) => entry.script.id === selectedScriptId) ??
    visibleEntries[0] ??
    entries[0];
  const activeScript = activeScriptId
    ? scripts.find((script) => script.id === activeScriptId)
    : undefined;

  const handleReplay = (entry: TheaterArchiveEntry) => {
    if (!entry.unlocked) return;
    soundManager.playUiClick();
    setActiveScriptId(entry.script.id);
  };

  const handleReplayComplete = (scriptId: string) => {
    const updated = withTheaterArchiveView(saveData, scriptId, { completed: true });
    onUpdateSave(updated);
  };

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-gradient-to-b from-[#FFF9F0] to-[#F7E3CC] text-[#4A3728]">
      <header className="dessert-topbar flex items-center justify-between gap-4 px-6 py-3.5 backdrop-blur-md">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={() => {
              soundManager.playUiClick();
              onBack();
            }}
            className="dessert-chip-pill flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-[#E2C7A8] bg-[#FFF8EC] px-3.5 py-1.5 text-xs font-extrabold text-[#5C3D2E] hover:bg-[#FDEBD2]"
          >
            <ArrowLeft className="h-4 w-4" />
            返回大厅
          </button>
          <div className="min-w-0">
            <h1 className="flex items-center gap-2 text-lg font-black text-[#4A3728]">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl border-2 border-[#F59E0B]/70 bg-gradient-to-br from-[#FEF08A] to-[#FAD6A5] text-[#9A5B25] shadow-xs">
                <img
                  src={UI_ICONS.guideBook}
                  alt=""
                  className="h-6 w-6 object-contain"
                  draggable={false}
                />
              </span>
              剧情回放图鉴
            </h1>
            <p className="truncate text-[11px] font-medium text-[#8C6D56]">
              已收录 {summary.unlocked} / {summary.total} 段剧场 · 完整观看 {summary.viewed} 段 ·
              通关后自动解锁，可随时重看
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <div className="hidden w-52 flex-col gap-1 sm:flex">
            <div className="flex items-center justify-between text-[11px] font-black text-[#8C6D56]">
              <span>图鉴完成度</span>
              <span className="tabular-nums text-[#B45309]">{summary.completionPct}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full border border-[#E59856]/55 bg-[#FFFDF9]/90 shadow-inner">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#F59E0B] via-[#FB7185] to-[#F472B6] transition-all duration-500"
                style={{ width: `${summary.completionPct}%` }}
              />
            </div>
          </div>
          <img
            src={UI_DECORS.creamDivider}
            alt=""
            className="hidden h-6 w-auto object-contain opacity-80 md:block"
            draggable={false}
          />
          <span className="flex items-center gap-1.5 rounded-full border border-[#E2C7A8] bg-[#FFF8EC] px-3 py-1 text-xs font-extrabold text-[#8C6D56] shadow-2xs">
            <Sparkles className="h-3.5 w-3.5 text-[#D97706]" />
            第 {summary.chapters.length || 1} 章
          </span>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 overflow-hidden p-4 md:flex-row md:gap-5 md:p-5">
        <section className="dessert-scroll flex max-h-[46vh] w-full shrink-0 flex-col gap-3 overflow-y-auto pr-1 md:max-h-none md:w-96">
          <div className="rounded-3xl border-2 border-[#EEDCC5] bg-[#FFFBF5]/95 p-3">
            <label className="flex items-center gap-2 rounded-2xl border-2 border-[#E2C7A8] bg-[#FFFDF9] px-3 py-1.5 focus-within:border-[#E59856]">
              <Search className="h-4 w-4 shrink-0 text-[#A18066]" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜索剧情标题、关卡或出场角色"
                className="w-full bg-transparent text-xs font-bold text-[#4A3728] outline-none placeholder:font-semibold placeholder:text-[#B39C88]"
              />
            </label>

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setChapterFilter('all')}
                className={`dessert-chip-pill cursor-pointer rounded-xl border-2 px-2.5 py-0.5 text-[11px] font-black ${
                  chapterFilter === 'all'
                    ? 'border-[#D97706] bg-gradient-to-b from-[#FEF08A] to-[#FAD6A5] text-[#5C3D2E]'
                    : 'border-[#E2C7A8] bg-[#FFF8EC] text-[#8C6D56] hover:border-[#E59856]'
                }`}
              >
                全部章节
              </button>
              {summary.chapters.map((chapter) => (
                <button
                  key={chapter.chapter}
                  type="button"
                  onClick={() => setChapterFilter(chapter.chapter)}
                  className={`dessert-chip-pill cursor-pointer rounded-xl border-2 px-2.5 py-0.5 text-[11px] font-black ${
                    chapterFilter === chapter.chapter
                      ? 'border-[#D97706] bg-gradient-to-b from-[#FEF08A] to-[#FAD6A5] text-[#5C3D2E]'
                      : 'border-[#E2C7A8] bg-[#FFF8EC] text-[#8C6D56] hover:border-[#E59856]'
                  }`}
                >
                  第 {chapter.chapter} 章 {chapter.unlocked}/{chapter.total}
                </button>
              ))}
              {sideStorySummary.total > 0 && (
                <button
                  type="button"
                  onClick={() => setChapterFilter('side-story')}
                  className={`dessert-chip-pill cursor-pointer rounded-xl border-2 px-2.5 py-0.5 text-[11px] font-black ${
                    chapterFilter === 'side-story'
                      ? 'border-[#9333EA] bg-gradient-to-b from-[#F3E8FF] to-[#FCE7F3] text-[#6B21A8]'
                      : 'border-[#E2C7A8] bg-[#FFF8EC] text-[#8C6D56] hover:border-[#C084FC]'
                  }`}
                >
                  故事集 {sideStorySummary.unlocked}/{sideStorySummary.total}
                </button>
              )}
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {TIMING_FILTERS.map((filter) => (
                <button
                  key={filter.id}
                  type="button"
                  onClick={() => setTimingFilter(filter.id)}
                  className={`cursor-pointer rounded-lg border px-2 py-0.5 text-[11px] font-extrabold ${
                    timingFilter === filter.id
                      ? 'border-[#D97706] bg-[#FDEBD2] text-[#92400E]'
                      : 'border-[#EEDCC5] bg-[#FFFDF9] text-[#9C826C] hover:border-[#E59856]'
                  }`}
                >
                  {filter.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setOnlyUnlocked((prev) => !prev)}
                className={`ml-auto flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-extrabold ${
                  onlyUnlocked
                    ? 'border-[#16A34A]/60 bg-[#F0FDF4] text-[#15803D]'
                    : 'border-[#EEDCC5] bg-[#FFFDF9] text-[#9C826C] hover:border-[#E59856]'
                }`}
              >
                {onlyUnlocked && <Check className="h-3 w-3" />}
                仅看已收录
              </button>
            </div>
          </div>

          {groups.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-3xl border-3 border-dashed border-[#E2C7A8] bg-[#FFFBF5]/85 p-6 text-center">
              <Search className="h-6 w-6 text-[#D97706]" />
              <div className="text-sm font-black text-[#4A3728]">没有匹配的剧场记录</div>
              <p className="text-xs font-medium text-[#8C6D56]">
                试试清空搜索词，或关闭「仅看已收录」以显示未解锁剧情。
              </p>
            </div>
          ) : (
            groups.map((group) => (
              <div key={group.groupKey} className="flex flex-col gap-2">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[11px] font-black tracking-wide text-[#9A5B25]">
                    {group.isSideStory ? '故事集 · 剧场档案' : `第 ${group.chapter} 章 · 剧场档案`}
                  </span>
                  <span className="tabular-nums rounded-full bg-[#FDEBD2] px-2 py-0.2 text-[10px] font-black text-[#9A5B25]">
                    {group.unlocked}/{group.total} 已收录
                  </span>
                </div>

                {group.entries.map((entry) => {
                  const isSelected = selectedEntry?.script.id === entry.script.id;
                  return (
                    <button
                      key={entry.script.id}
                      type="button"
                      onClick={() => {
                        soundManager.playUiClick();
                        setSelectedScriptId(entry.script.id);
                      }}
                      className={`dessert-banner-card group relative flex cursor-pointer flex-col gap-1.5 rounded-2xl border-2 p-3 text-left backdrop-blur-sm transition ${
                        isSelected
                          ? 'border-[#D97706] bg-gradient-to-r from-[#FEF9C3]/95 to-[#FFF1F2]/90 shadow-sm'
                          : 'border-[#EEDCC5] bg-[#FFFDF9]/92 hover:border-[#E59856] hover:bg-[#FFF8EE]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`shrink-0 rounded-md border px-1.5 py-0.2 text-[10px] font-black ${
                            entry.unlocked
                              ? 'border-[#F59E0B]/60 bg-[#FEF3C7] text-[#92400E]'
                              : 'border-[#E2D5C5] bg-[#F5EFE6] text-[#9C826C]'
                          }`}
                        >
                          {entry.stageCode ?? `第 ${entry.script.chapter} 章`}
                        </span>
                        <span
                          className={`shrink-0 rounded-full border px-1.5 py-0.2 text-[10px] font-black ${TIMING_BADGE_CLASS[entry.timing]}`}
                        >
                          {THEATER_TIMING_LABELS[entry.timing]}
                        </span>
                        {entry.viewed && (
                          <span className="shrink-0 rounded-full bg-[#F0FDF4] px-1.5 py-0.2 text-[10px] font-black text-[#15803D]">
                            已看 {entry.completedCount} 次
                          </span>
                        )}
                        {!entry.unlocked && (
                          <Lock className="ml-auto h-3.5 w-3.5 shrink-0 text-[#A18066]" />
                        )}
                      </div>
                      <div
                        className={`line-clamp-1 text-[13px] font-black ${
                          entry.unlocked ? 'text-[#4A3728]' : 'text-[#9C826C]'
                        }`}
                      >
                        {entry.script.title}
                      </div>
                      <p className="line-clamp-2 text-[11px] font-semibold leading-relaxed text-[#8C6D56]">
                        {entry.unlocked ? entry.script.summary : entry.unlockHint}
                      </p>
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </section>

        <section className="dessert-scroll flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto pr-1">
          {selectedEntry ? (
            <ArchiveDetail
              entry={selectedEntry}
              speakers={collectSpeakers(selectedEntry)}
              record={saveData.theaterArchive[selectedEntry.script.id]}
              onReplay={() => handleReplay(selectedEntry)}
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3 rounded-3xl border-3 border-dashed border-[#E2C7A8] bg-[#FFFBF5]/85 p-8 text-center">
              <img
                src={UI_ICONS.guideBook}
                alt=""
                className="h-14 w-14 object-contain opacity-70"
                draggable={false}
              />
              <div className="text-sm font-black text-[#4A3728]">剧场档案还是空的</div>
              <p className="max-w-sm text-xs font-medium text-[#8C6D56]">
                推进第一章主线、在战前或战后观看剧情，或通关任意关卡后回来查看。
              </p>
            </div>
          )}
        </section>
      </main>

      {activeScript && (
        <TheaterDialogPlayer
          isOpen
          script={activeScript}
          primaryFinishLabel="结束回放"
          onComplete={() => handleReplayComplete(activeScript.id)}
          onClose={() => setActiveScriptId(null)}
        />
      )}
    </div>
  );
}

function ArchiveDetail({
  entry,
  speakers,
  record,
  onReplay,
}: {
  entry: TheaterArchiveEntry;
  speakers: string[];
  record: GameSaveData['theaterArchive'][string] | undefined;
  onReplay: () => void;
}) {
  const firstLine = entry.script.lines[0];

  return (
    <div className="flex h-full flex-col gap-3">
      <div className="relative overflow-hidden rounded-3xl border-3 border-[#E59856]/80 bg-gradient-to-br from-[#FEF3C7]/95 via-[#FFFBF4]/95 to-[#FDEBD2]/92 p-5 backdrop-blur-md">
        <img
          src={UI_DECORS.sparkles}
          alt=""
          className="pointer-events-none absolute top-2 right-3 h-12 w-12 object-contain opacity-70"
          draggable={false}
        />
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-[#F59E0B]/60 bg-white/90 px-2.5 py-0.5 text-[11px] font-black text-[#92400E]">
            第 {entry.script.chapter} 章
          </span>
          <span
            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-black ${TIMING_BADGE_CLASS[entry.timing]}`}
          >
            {THEATER_TIMING_LABELS[entry.timing]}
          </span>
          {entry.stageCode && (
            <span className="rounded-full bg-white/85 px-2.5 py-0.5 text-[11px] font-black text-[#5C3D2E]">
              {entry.stageCode}
              {entry.stageName ? ` · ${entry.stageName}` : ''}
            </span>
          )}
          <span
            className={`ml-auto rounded-full px-2.5 py-0.5 text-[11px] font-black ${
              entry.unlocked
                ? 'bg-[#F0FDF4] text-[#15803D]'
                : 'bg-[#F5EFE6] text-[#9C826C]'
            }`}
          >
            {entry.unlocked ? '已收录' : '未收录'}
          </span>
        </div>

        <h2 className="mt-2.5 text-xl font-black text-[#3F2E22]">{entry.script.title}</h2>
        <p className="mt-2 rounded-2xl border border-[#EEDCC5] bg-[#FFFDF9]/92 px-4 py-3 text-[13px] font-semibold leading-relaxed text-[#6B4F3B]">
          {entry.unlocked ? entry.script.summary : `该剧情尚未收录，${entry.unlockHint}。`}
        </p>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-3xl border-2 border-[#EEDCC5] bg-[#FFFDF9]/92 p-4">
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-black tracking-wide text-[#9A5B25]">
            <Users className="h-3.5 w-3.5" />
            出场角色 · {speakers.length} 位
          </div>
          <div className="flex flex-wrap gap-1.5">
            {speakers.length === 0 && (
              <span className="text-[11px] font-semibold text-[#A18066]">旁白叙事</span>
            )}
            {speakers.map((name) => (
              <span
                key={name}
                className={`rounded-full border px-2 py-0.5 text-[11px] font-extrabold ${
                  entry.unlocked
                    ? 'border-[#E6CDB2] bg-[#FFF4E4] text-[#785A43]'
                    : 'border-[#E2D5C5] bg-[#F5EFE6] text-[#A18066]'
                }`}
              >
                {name}
              </span>
            ))}
          </div>
          {firstLine && (
            <p className="mt-3 border-l-3 border-[#F59E0B]/60 pl-3 text-[12px] font-semibold leading-relaxed text-[#7A5C46]">
              {entry.unlocked
                ? `“${firstLine.text}”`
                : '“……”（剧情未收录，台词暂不可查看）'}
            </p>
          )}
        </div>

        <div className="rounded-3xl border-2 border-[#EEDCC5] bg-[#FFFDF9]/92 p-4">
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-black tracking-wide text-[#9A5B25]">
            <Clock3 className="h-3.5 w-3.5" />
            观看档案
          </div>
          <dl className="space-y-1.5 text-[12px] font-bold text-[#6B4F3B]">
            <div className="flex items-center justify-between">
              <dt className="text-[#8C6D56]">台词总数</dt>
              <dd className="tabular-nums text-[#4A3728]">{entry.script.lines.length} 句</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-[#8C6D56]">完整观看次数</dt>
              <dd className="tabular-nums text-[#4A3728]">{entry.completedCount} 次</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-[#8C6D56]">首次收录</dt>
              <dd className="tabular-nums text-[#4A3728]">{formatTimestamp(record?.unlockedAt)}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-[#8C6D56]">最近观看</dt>
              <dd className="tabular-nums text-[#4A3728]">{formatTimestamp(record?.lastViewedAt)}</dd>
            </div>
          </dl>
        </div>
      </div>

      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 rounded-3xl border-2 border-[#EEDCC5] bg-[#FFFBF5]/95 px-4 py-3">
        <p className="text-[11px] font-bold text-[#8C6D56]">
          {entry.unlocked
            ? '回放不会重复结算奖励，只看剧情。'
            : `解锁条件：${entry.unlockHint}`}
        </p>
        <button
          type="button"
          disabled={!entry.unlocked}
          onClick={onReplay}
          className={`flex items-center gap-1.5 rounded-2xl border-2 px-5 py-2 text-xs font-black shadow-sm transition ${
            entry.unlocked
              ? 'dessert-btn-jelly dessert-btn-shine cursor-pointer border-[#D97706] bg-gradient-to-r from-[#FEF08A] via-[#FDE047] to-[#F59E0B] text-[#4A3728]'
              : 'cursor-not-allowed border-[#E2D5C5] bg-[#F5EFE6] text-[#A18066]'
          }`}
        >
          {entry.unlocked ? <Play className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
          {entry.unlocked ? '回放该剧情' : '尚未解锁'}
        </button>
      </div>
    </div>
  );
}
