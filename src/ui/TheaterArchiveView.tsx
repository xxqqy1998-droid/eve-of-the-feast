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
import {
  TrickcalAwningHeader,
  TrickcalBiscuitButton,
  TrickcalJournalCard,
  TrickcalRibbonTab,
} from './TrickcalUiPrimitives';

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
      <TrickcalAwningHeader
        showCornerBows
        showStar
        left={
          <>
            <TrickcalBiscuitButton
              tone="cream"
              size="sm"
              pill
              onClick={() => {
                soundManager.playUiClick();
                onBack();
              }}
            >
              <ArrowLeft className="h-4 w-4" />
              返回大厅
            </TrickcalBiscuitButton>
            <div className="min-w-0">
              <h1 className="flex items-center gap-2 text-lg font-black text-[#4A3728]">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-[1.5px] border-[#C8A07A] bg-gradient-to-br from-[#FEF08A] to-[#FAD6A5] text-[#553328] shadow-[0_2px_8px_rgba(166,123,91,0.16)]">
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
          </>
        }
        right={
          <>
            <div className="hidden w-52 flex-col gap-1 sm:flex">
              <div className="flex items-center justify-between text-[11px] font-black text-[#8C6D56]">
                <span>图鉴完成度</span>
                <span className="tabular-nums text-[#B45309]">{summary.completionPct}%</span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full border-[1.5px] border-[#C8A07A]/80 bg-[#FFFDF9]/95 shadow-inner">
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
            <span className="flex items-center gap-1.5 rounded-full border-[1.5px] border-[#C8A07A] bg-[#FFFDF9] px-3 py-1 text-xs font-black text-[#553328] shadow-[0_2px_8px_rgba(166,123,91,0.14)]">
              <Sparkles className="h-3.5 w-3.5 text-[#D97706]" />
              第 {summary.chapters.length || 1} 章
            </span>
          </>
        }
      />

      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 overflow-hidden px-4 pt-6 pb-4 md:flex-row md:gap-5 md:px-5 md:pt-7 md:pb-5">
        <section className="dessert-scroll flex max-h-[46vh] w-full shrink-0 flex-col gap-3 overflow-y-auto px-0.5 pt-0.5 pr-1 pb-2 md:max-h-none md:w-96">
          <div className="rounded-[24px] border-[1.5px] border-[#D4B08E]/85 bg-[#FFFDF8] p-3 shadow-[0_4px_12px_rgba(166,123,91,0.12)]">
            <label className="flex items-center gap-2 rounded-2xl border-[1.5px] border-[#D4B08E]/80 bg-[#FFFDF9] px-3 py-1.5 focus-within:border-[#C69C78]">
              <Search className="h-4 w-4 shrink-0 text-[#8C6D56]" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜索剧情标题、关卡或出场角色"
                className="w-full bg-transparent text-xs font-bold text-[#4A3728] outline-none placeholder:font-semibold placeholder:text-[#B39C88]"
              />
            </label>

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              <TrickcalRibbonTab
                active={chapterFilter === 'all'}
                tone="caramel"
                onClick={() => setChapterFilter('all')}
              >
                全部章节
              </TrickcalRibbonTab>
              {summary.chapters.map((chapter) => (
                <TrickcalRibbonTab
                  key={chapter.chapter}
                  active={chapterFilter === chapter.chapter}
                  tone="caramel"
                  onClick={() => setChapterFilter(chapter.chapter)}
                >
                  第 {chapter.chapter} 章 {chapter.unlocked}/{chapter.total}
                </TrickcalRibbonTab>
              ))}
              {sideStorySummary.total > 0 && (
                <TrickcalRibbonTab
                  active={chapterFilter === 'side-story'}
                  tone="lavender"
                  onClick={() => setChapterFilter('side-story')}
                >
                  故事集 {sideStorySummary.unlocked}/{sideStorySummary.total}
                </TrickcalRibbonTab>
              )}
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t-2 border-dashed border-[#E6CDB2] pt-2.5">
              {TIMING_FILTERS.map((filter) => (
                <button
                  key={filter.id}
                  type="button"
                  onClick={() => setTimingFilter(filter.id)}
                  className={`cursor-pointer rounded-xl border-[1.5px] px-2.5 py-0.5 text-[11px] font-black transition ${
                    timingFilter === filter.id
                      ? 'border-[#C8A07A] bg-[#FDE68A] text-[#4A2A1B] shadow-[0_2px_8px_rgba(217,119,6,0.18)]'
                      : 'border-[#D4B08E]/75 bg-[#FFFDF9] text-[#7B523F] hover:border-[#C69C78] hover:text-[#4A3728]'
                  }`}
                >
                  {filter.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setOnlyUnlocked((prev) => !prev)}
                className={`ml-auto flex cursor-pointer items-center gap-1 rounded-xl border-[1.5px] px-2.5 py-0.5 text-[11px] font-black transition ${
                  onlyUnlocked
                    ? 'border-[#10B981]/75 bg-[#ECFDF5] text-[#065F46] shadow-[0_2px_8px_rgba(16,185,129,0.18)]'
                    : 'border-[#D4B08E]/75 bg-[#FFFDF9] text-[#7B523F] hover:border-[#C69C78] hover:text-[#4A3728]'
                }`}
              >
                {onlyUnlocked && <Check className="h-3 w-3" />}
                仅看已收录
              </button>
            </div>
          </div>

          {groups.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-[24px] border-2 border-dashed border-[#D4B08E]/75 bg-[#FFFBF5]/90 p-6 text-center">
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
                  <span className="text-[11px] font-black tracking-wide text-[#7B523F]">
                    {group.isSideStory ? '故事集 · 剧场档案' : `第 ${group.chapter} 章 · 剧场档案`}
                  </span>
                  <span className="tabular-nums rounded-full border border-[#D4B08E]/75 bg-[#FEF08A] px-2 py-0.2 text-[10px] font-black text-[#553328]">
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
                      className={`dessert-btn-jelly group relative flex cursor-pointer flex-col gap-1.5 rounded-2xl border-[1.5px] p-3 text-left transition ${
                        isSelected
                          ? 'border-[#C8A07A] border-l-4 border-l-[#E59856] bg-[#FFFDF9] shadow-[0_4px_12px_rgba(166,123,91,0.16)]'
                          : 'border-[#DFC09C]/80 bg-[#FFFBF5]/92 shadow-[0_2px_6px_rgba(166,123,91,0.08)] hover:border-[#C8A07A] hover:bg-[#FFFDF9]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`shrink-0 rounded-full border px-2 py-0.2 text-[10px] font-black ${
                            entry.unlocked
                              ? 'border-[#D4B08E]/75 bg-[#FEF3C7] text-[#78350F]'
                              : 'border-[#D4B08E]/45 bg-[#F5EFE6] text-[#8C6D56]'
                          }`}
                        >
                          {entry.stageCode ?? `第 ${entry.script.chapter} 章`}
                        </span>
                        <span
                          className={`shrink-0 rounded-full border px-2 py-0.2 text-[10px] font-black ${TIMING_BADGE_CLASS[entry.timing]}`}
                        >
                          {THEATER_TIMING_LABELS[entry.timing]}
                        </span>
                        {entry.viewed && (
                          <span className="shrink-0 rounded-full border border-[#16A34A]/40 bg-[#F0FDF4] px-2 py-0.2 text-[10px] font-black text-[#15803D]">
                            已看 {entry.completedCount} 次
                          </span>
                        )}
                        {!entry.unlocked && (
                          <Lock className="ml-auto h-3.5 w-3.5 shrink-0 text-[#8C6D56]" />
                        )}
                      </div>
                      <div
                        className={`line-clamp-1 text-[13px] font-black ${
                          entry.unlocked ? 'text-[#4A3728]' : 'text-[#8C6D56]'
                        }`}
                      >
                        {entry.script.title}
                      </div>
                      <p className="line-clamp-2 text-[11px] font-semibold leading-relaxed text-[#7B523F]">
                        {entry.unlocked ? entry.script.summary : entry.unlockHint}
                      </p>
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </section>

        <TrickcalJournalCard
          as="section"
          washi="both"
          berryCorner
          className="flex min-h-0 min-w-0 flex-1 flex-col p-6"
        >
          <div className="dessert-scroll relative z-10 flex min-h-0 flex-1 flex-col overflow-y-auto pr-1">
            {selectedEntry ? (
              <ArchiveDetail
                entry={selectedEntry}
                speakers={collectSpeakers(selectedEntry)}
                record={saveData.theaterArchive[selectedEntry.script.id]}
                onReplay={() => handleReplay(selectedEntry)}
              />
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-[#E2C7A8] bg-[#FFFBF5]/85 p-8 text-center">
                <img
                  src={UI_ICONS.guideBook}
                  alt=""
                  className="h-14 w-14 object-contain opacity-70"
                  draggable={false}
                />
                <div className="text-sm font-black text-[#4A3728]">剧场档案还是空的</div>
                <p className="max-w-sm text-xs font-medium text-[#8C6D56]">
                  推进主线、在战前或战后观看剧情，或通关关卡后回来查看。
                </p>
              </div>
            )}
          </div>
        </TrickcalJournalCard>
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
    <div className="flex h-full flex-col gap-4">
      <div className="relative overflow-hidden rounded-[22px] border-[1.5px] border-[#D4B08E]/85 bg-gradient-to-br from-[#FEF3C7]/90 via-[#FFFDF8] to-[#FDEBD2]/90 p-5 shadow-[0_4px_12px_rgba(166,123,91,0.12)]">
        <img
          src={UI_DECORS.sparkles}
          alt=""
          className="pointer-events-none absolute top-1.5 right-22 h-10 w-10 object-contain opacity-65"
          draggable={false}
        />
        <div className="relative z-10 flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-[#D4B08E]/75 bg-[#FFFDF9] px-2.5 py-0.5 text-[11px] font-black text-[#553328]">
            第 {entry.script.chapter} 章
          </span>
          <span
            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-black ${TIMING_BADGE_CLASS[entry.timing]}`}
          >
            {THEATER_TIMING_LABELS[entry.timing]}
          </span>
          {entry.stageCode && (
            <span className="rounded-full border border-[#D4B08E]/65 bg-white/90 px-2.5 py-0.5 text-[11px] font-black text-[#553328]">
              {entry.stageCode}
              {entry.stageName ? ` · ${entry.stageName}` : ''}
            </span>
          )}
          <span
            className={`ml-auto rounded-full border px-2.5 py-0.5 text-[11px] font-black ${
              entry.unlocked
                ? 'border-[#16A34A]/45 bg-[#F0FDF4] text-[#15803D]'
                : 'border-[#8D6853]/40 bg-[#F5EFE6] text-[#8C6D56]'
            }`}
          >
            {entry.unlocked ? '已收录' : '未收录'}
          </span>
        </div>

        <h2 className="mt-2.5 border-b-2 border-dashed border-[#E6CDB2] pb-2 text-xl font-black text-[#3F2E22]">
          {entry.script.title}
        </h2>
        <p className="mt-3 rounded-2xl border border-[#E6CDB2] bg-[#FFFDF9]/95 px-4 py-3 text-[13px] font-semibold leading-relaxed text-[#6B4F3B]">
          {entry.unlocked ? entry.script.summary : `该剧情尚未收录，${entry.unlockHint}。`}
        </p>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-[20px] border-[1.5px] border-[#D4B08E]/80 bg-[#FFFDF9]/95 p-4 shadow-[0_3px_10px_rgba(166,123,91,0.1)]">
          <div className="mb-2.5 flex items-center gap-1.5 border-b-2 border-dashed border-[#E6CDB2] pb-1.5 text-[11px] font-black tracking-wide text-[#7B523F]">
            <Users className="h-3.5 w-3.5 text-[#D97706]" />
            出场角色 · {speakers.length} 位
          </div>
          <div className="flex flex-wrap gap-1.5">
            {speakers.length === 0 && (
              <span className="text-[11px] font-semibold text-[#A18066]">旁白叙事</span>
            )}
            {speakers.map((name) => (
              <span
                key={name}
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${
                  entry.unlocked
                    ? 'border-[#D4B08E]/75 bg-[#FFF4E4] text-[#553328]'
                    : 'border-[#E2D5C5] bg-[#F5EFE6] text-[#A18066]'
                }`}
              >
                {name}
              </span>
            ))}
          </div>
          {firstLine && (
            <p className="mt-3 border-l-3 border-[#F59E0B]/70 pl-3 text-[12px] font-semibold leading-relaxed text-[#7A5C46]">
              {entry.unlocked
                ? `“${firstLine.text}”`
                : '“……”（剧情未收录，台词暂不可查看）'}
            </p>
          )}
        </div>

        <div className="rounded-[20px] border-[1.5px] border-[#D4B08E]/80 bg-[#FFFDF9]/95 p-4 shadow-[0_3px_10px_rgba(166,123,91,0.1)]">
          <div className="mb-2.5 flex items-center gap-1.5 border-b-2 border-dashed border-[#E6CDB2] pb-1.5 text-[11px] font-black tracking-wide text-[#7B523F]">
            <Clock3 className="h-3.5 w-3.5 text-[#D97706]" />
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

      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 rounded-[20px] border-[1.5px] border-[#D4B08E]/85 bg-[#FFFBF5] px-4 py-3 shadow-[0_3px_10px_rgba(166,123,91,0.12)]">
        <p className="text-[11px] font-bold text-[#7B523F]">
          {entry.unlocked
            ? '回放不会重复结算奖励，只看剧情。'
            : `解锁条件：${entry.unlockHint}`}
        </p>
        <TrickcalBiscuitButton
          tone="lavender"
          size="md"
          pill
          shine
          disabled={!entry.unlocked}
          onClick={onReplay}
        >
          {entry.unlocked ? <Play className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
          {entry.unlocked ? '回放该剧情' : '尚未解锁'}
        </TrickcalBiscuitButton>
      </div>
    </div>
  );
}
