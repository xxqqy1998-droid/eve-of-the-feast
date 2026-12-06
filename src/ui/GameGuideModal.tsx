import { useEffect, useMemo, useState } from 'react';
import { BookOpen, Search, Sparkles, X } from 'lucide-react';
import { GUIDE_CATEGORY_META, GUIDE_ENTRIES } from '../data/guideEntries';
import type { GuideCategory, GuideEntryDef } from '../data/types';
import {
  TrickcalJournalCard,
  TrickcalMacaronButton,
  TrickcalRibbonTab,
} from './TrickcalUiPrimitives';

interface GameGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  entries?: GuideEntryDef[];
  initialCategory?: GuideCategory | 'all';
}

type CategoryFilter = GuideCategory | 'all';

const CATEGORY_FILTERS: { id: CategoryFilter; label: string; badge: string }[] = [
  { id: 'all', label: '全部', badge: 'ALL' },
  ...GUIDE_CATEGORY_META,
];

export function GameGuideModal({ isOpen, ...rest }: GameGuideModalProps) {
  if (!isOpen) return null;
  return <GameGuideModalContent {...rest} />;
}

function GameGuideModalContent({
  onClose,
  entries = GUIDE_ENTRIES,
  initialCategory = 'all',
}: Omit<GameGuideModalProps, 'isOpen'>) {
  const [category, setCategory] = useState<CategoryFilter>(initialCategory);
  const [keyword, setKeyword] = useState('');

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc, { capture: true });
    return () => window.removeEventListener('keydown', handleEsc, { capture: true });
  }, [onClose]);

  const filteredEntries = useMemo(() => {
    const query = keyword.trim().toLowerCase();
    return entries.filter((entry) => {
      if (category !== 'all' && entry.category !== category) return false;
      if (!query) return true;
      const haystack = [
        entry.title,
        entry.summary,
        entry.badge,
        ...entry.tips,
        ...(entry.counterTips ?? []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [entries, category, keyword]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#3B261A]/45 p-4 backdrop-blur-xs"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <TrickcalJournalCard
        washi="mint"
        berryCorner
        className="animate-dessert-pop flex max-h-[88vh] w-full max-w-4xl flex-col"
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="游戏指南 · 教学演示百科"
          className="relative z-10 flex min-h-0 flex-1 flex-col"
        >
          <div className="flex items-center justify-between gap-3 rounded-t-[21px] border-b-2 border-dashed border-[#DFC09C] bg-gradient-to-r from-[#FFF7EA]/90 via-[#FFEFD6]/85 to-[#FFF7EA]/90 px-5 py-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border-[1.5px] border-[#C8A07A] bg-gradient-to-br from-[#FEF08A] to-[#FAD6A5] text-[#553328] shadow-[0_2px_8px_rgba(166,123,91,0.16)]">
                <BookOpen className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-lg font-black text-[#4A3728]">游戏指南 · 教学演示百科</h2>
                <p className="truncate text-xs font-semibold text-[#8C6D56]">
                  按分类或关键词快速查阅真实战斗机制，随时按 Esc 关闭
                </p>
              </div>
            </div>
            <TrickcalMacaronButton
              tone="cream"
              size="sm"
              onClick={onClose}
              title="关闭指南"
              aria-label="关闭指南"
            >
              <X className="h-4.5 w-4.5" />
            </TrickcalMacaronButton>
          </div>

          <div className="border-b-2 border-dashed border-[#DFC09C] bg-[#FFF8EE]/75 px-5 py-3 sm:px-6">
            <div className="flex flex-wrap items-center gap-2">
              {CATEGORY_FILTERS.map((filter) => {
                const isActive = category === filter.id;
                return (
                  <TrickcalRibbonTab
                    key={filter.id}
                    active={isActive}
                    tone="caramel"
                    onClick={() => setCategory(filter.id)}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <span>{filter.label}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[9px] font-black tracking-wide ${
                          isActive ? 'bg-[#FFFDF9]/80 text-[#553328]' : 'bg-[#FDEBD2] text-[#8C6D56]'
                        }`}
                      >
                        {filter.badge}
                      </span>
                    </span>
                  </TrickcalRibbonTab>
                );
              })}
            </div>

            <div className="mt-3 flex items-center gap-2 rounded-full border-[1.5px] border-[#D4B08E]/85 bg-[#FFFDF8] px-3.5 py-2 shadow-[0_2px_8px_rgba(166,123,91,0.12)] focus-within:border-[#C69C78]">
              <Search className="h-4 w-4 shrink-0 text-[#8C6D56]" />
              <input
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="搜索机制关键词，例如：推拉、嘲讽、精二、路障……"
                className="w-full bg-transparent text-sm font-semibold text-[#4A3728] outline-none placeholder:text-[#B8A18C]"
              />
              {keyword && (
                <button
                  type="button"
                  onClick={() => setKeyword('')}
                  className="shrink-0 cursor-pointer rounded-full border border-[#D4B08E]/80 bg-[#FFF8EE] px-2.5 py-0.5 text-[10px] font-black text-[#553328] hover:bg-[#FAD6A5]"
                >
                  清空
                </button>
              )}
            </div>

            <p className="mt-2 text-[11px] font-bold text-[#8C6D56]">
              共 {filteredEntries.length} 条机制说明
              {category !== 'all' && ` · 当前分类：${GUIDE_CATEGORY_META.find((m) => m.id === category)?.label ?? ''}`}
            </p>
          </div>

          <div className="dessert-scroll-subtle min-h-0 flex-1 overflow-y-auto rounded-b-[21px] px-5 py-4 pb-7 sm:px-6 sm:py-5">
            {filteredEntries.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 rounded-[22px] border-2 border-dashed border-[#DFC09C] bg-[#FFFDF8]/80 px-6 py-14 text-center">
                <Sparkles className="h-8 w-8 text-[#E59856]" />
                <p className="text-sm font-black text-[#5C3D2E]">没有找到匹配的机制条目</p>
                <p className="text-xs font-semibold text-[#8C6D56]">试试切换分类，或换一个更短的关键词。</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                {filteredEntries.map((entry) => (
                  <article
                    key={entry.id}
                    className="flex flex-col gap-3 rounded-[22px] border-[1.5px] border-[#D4B08E]/85 bg-[#FFFDF8] p-4 shadow-[0_4px_12px_rgba(166,123,91,0.12)]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className="dessert-chip-pill inline-flex shrink-0 items-center rounded-full border-[1.5px] px-2.5 py-0.5 text-[10px] font-black tracking-wide"
                        style={{
                          borderColor: entry.accentColor,
                          color: entry.accentColor,
                          backgroundColor: '#FFF8EE',
                        }}
                      >
                        {entry.badge}
                      </span>
                      <span className="rounded-full border border-[#D4B08E]/75 bg-[#FFF4E2] px-2.5 py-0.5 text-[10px] font-black text-[#553328]">
                        {GUIDE_CATEGORY_META.find((m) => m.id === entry.category)?.label ?? entry.category}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-sm font-black leading-snug text-[#4A3728]">{entry.title}</h3>
                      <p className="mt-1 text-xs font-semibold leading-relaxed text-[#7A5D48]">
                        {entry.summary}
                      </p>
                    </div>

                    <ol className="space-y-1.5">
                      {entry.tips.map((tip, index) => (
                        <li key={`${entry.id}-tip-${index}`} className="flex items-start gap-2">
                          <span className="mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full border border-[#C8A07A]/80 bg-[#FDE68A] text-[10px] font-black text-[#553328]">
                            {index + 1}
                          </span>
                          <span className="text-[11px] font-semibold leading-relaxed text-[#5C4433]">
                            {tip}
                          </span>
                        </li>
                      ))}
                    </ol>

                    {entry.counterTips && entry.counterTips.length > 0 && (
                      <div className="mt-auto border-t-2 border-dashed border-[#DFC09C] pt-2.5">
                        <div className="rounded-xl bg-[#FEF9C3]/70 px-3 py-2">
                          <p className="mb-1 text-[10px] font-black tracking-wide text-[#92400E]">
                            应对 / 破解要点
                          </p>
                          <ul className="space-y-1">
                            {entry.counterTips.map((tip, index) => (
                              <li
                                key={`${entry.id}-counter-${index}`}
                                className="flex items-start gap-1.5 text-[11px] font-semibold leading-relaxed text-[#78500F]"
                              >
                                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#D97706]" />
                                <span>{tip}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      </TrickcalJournalCard>
    </div>
  );
}
