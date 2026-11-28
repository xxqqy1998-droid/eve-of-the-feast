import { useCallback, useEffect, useState } from 'react';
import { ChevronRight, SkipForward, Sparkles, UserRound, X } from 'lucide-react';
import { ENEMY_MAP } from '../data/enemies';
import { OPERATOR_MAP } from '../data/operators';
import type {
  TheaterLineDef,
  TheaterScriptDef,
  TheaterSpeakerExpression,
  TheaterSpeakerSide,
} from '../data/types';
import { OperatorPortrait } from './OperatorPortrait';

interface TheaterDialogPlayerProps {
  isOpen: boolean;
  script: TheaterScriptDef;
  onClose: () => void;
  onComplete?: () => void;
}

const EXPRESSION_LABELS: Record<TheaterSpeakerExpression, string> = {
  normal: '平静',
  happy: '开心',
  focus: '专注',
  hurt: '受伤',
  blink: '眨眼',
  surprised: '惊讶',
};

const FALLBACK_LINE: TheaterLineDef = {
  id: 'theater-empty-line',
  speakerName: '旁白',
  text: '本段剧情暂无台词，点击完成返回。',
};

const TYPEWRITER_INTERVAL_MS = 18;

function resolveSide(line: TheaterLineDef, index: number): TheaterSpeakerSide {
  return line.side ?? (index % 2 === 0 ? 'left' : 'right');
}

function findLatestLineForSide(
  lines: TheaterLineDef[],
  index: number,
  side: Exclude<TheaterSpeakerSide, 'center'>,
): TheaterLineDef | null {
  for (let i = index; i >= 0; i -= 1) {
    if (resolveSide(lines[i], i) === side) return lines[i];
  }
  return null;
}

export function TheaterDialogPlayer({ isOpen, ...rest }: TheaterDialogPlayerProps) {
  if (!isOpen) return null;
  return <TheaterDialogPlayerContent {...rest} />;
}

function TheaterDialogPlayerContent({
  script,
  onClose,
  onComplete,
}: Omit<TheaterDialogPlayerProps, 'isOpen'>) {
  const lines = script.lines.length > 0 ? script.lines : [FALLBACK_LINE];
  const [lineIndex, setLineIndex] = useState(0);
  const [revealedCount, setRevealedCount] = useState(0);
  const [showSummary, setShowSummary] = useState(false);

  const line = lines[lineIndex] ?? FALLBACK_LINE;
  const currentSide = resolveSide(line, lineIndex);
  const leftLine = findLatestLineForSide(lines, lineIndex, 'left');
  const rightLine = findLatestLineForSide(lines, lineIndex, 'right');
  const centerLine = currentSide === 'center' ? line : null;
  const isRevealed = revealedCount >= line.text.length;
  const isLastLine = lineIndex >= lines.length - 1;

  useEffect(() => {
    if (showSummary) return;
    const fullLength = line.text.length;
    const timer = window.setInterval(() => {
      setRevealedCount((prev) => {
        if (prev >= fullLength) {
          window.clearInterval(timer);
          return prev;
        }
        return prev + 1;
      });
    }, TYPEWRITER_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [line.text, lineIndex, showSummary]);

  const handleAdvance = useCallback(() => {
    if (showSummary) return;
    if (!isRevealed) {
      setRevealedCount(line.text.length);
      return;
    }
    if (!isLastLine) {
      setLineIndex((prev) => prev + 1);
      setRevealedCount(0);
      return;
    }
    setShowSummary(true);
  }, [showSummary, isRevealed, line.text.length, isLastLine]);

  const handleFinish = () => {
    onComplete?.();
    onClose();
  };

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') {
        e.preventDefault();
        handleAdvance();
      }
    };
    window.addEventListener('keydown', handleKey, { capture: true });
    return () => window.removeEventListener('keydown', handleKey, { capture: true });
  }, [handleAdvance, onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#2E1C12]/60 p-3 backdrop-blur-xs sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`剧场剧情：${script.title}`}
        className="animate-dessert-pop relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border-3 border-[#E59856] bg-gradient-to-b from-[#FFFDF9] via-[#FFF8EE] to-[#FDF1E0] shadow-[0_28px_70px_rgba(46,28,18,0.42)]"
      >
        <style>{`
          @keyframes theater-line-shake {
            0%, 100% { transform: translateX(0); }
            20% { transform: translateX(-5px); }
            40% { transform: translateX(4px); }
            60% { transform: translateX(-3px); }
            80% { transform: translateX(2px); }
          }
          .theater-line-shake {
            animation: theater-line-shake 0.32s ease-in-out;
          }
        `}</style>

        <div className="flex items-center justify-between gap-3 border-b border-[#EEDCC5] bg-gradient-to-r from-[#FFF7EA] via-[#FFEFD6] to-[#FFF7EA] px-4 py-3 sm:px-6 sm:py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border-2 border-[#F59E0B]/70 bg-gradient-to-br from-[#FEF08A] to-[#FAD6A5] text-[#9A5B25] shadow-xs">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-base font-black text-[#4A3728] sm:text-lg">{script.title}</h2>
                <span className="shrink-0 rounded-full bg-[#FDF1E0] px-2 py-0.5 text-[10px] font-black text-[#9A5B25]">
                  第 {script.chapter} 章
                </span>
                {script.timing && (
                  <span className="hidden shrink-0 rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-black text-[#92400E] sm:inline">
                    {script.timing === 'before' ? '战前' : script.timing === 'after' ? '战后' : '间章'}
                  </span>
                )}
              </div>
              <p className="truncate text-[11px] font-semibold text-[#8C6D56]">
                台词进度 {lineIndex + 1} / {lines.length} · Space / Enter 继续 · Esc 关闭
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setShowSummary(true)}
              className="dessert-chip-pill flex cursor-pointer items-center gap-1 rounded-xl border-2 border-[#E6CDB2] bg-[#FFFDF9] px-2.5 py-1.5 text-[11px] font-extrabold text-[#785A43] hover:border-[#E59856] hover:text-[#4A3728]"
            >
              <SkipForward className="h-3.5 w-3.5" />
              跳过剧情
            </button>
            <button
              type="button"
              onClick={onClose}
              className="dessert-chip-pill flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 border-[#E6CDB2] bg-[#FFFDF9] text-[#785A43] hover:border-[#E59856] hover:text-[#4A3728]"
              title="关闭剧情"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="relative min-h-[230px] flex-1 overflow-hidden sm:min-h-[300px]">
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 24%, #FFFDF9 0%, #FFF4E4 44%, #EFD3B0 100%)',
            }}
          />
          <div className="absolute inset-0 shadow-[inset_0_0_120px_rgba(74,55,40,0.22)]" />
          <div className="absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-[#FFFDF9]/80 to-transparent" />

          {leftLine && (
            <div className="absolute bottom-0 left-1 sm:left-4">
              <SpeakerStage line={leftLine} active={currentSide === 'left'} />
            </div>
          )}
          {rightLine && (
            <div className="absolute bottom-0 right-1 sm:right-4">
              <SpeakerStage line={rightLine} active={currentSide === 'right'} />
            </div>
          )}
          {centerLine && (
            <div className="absolute bottom-0 left-1/2 -translate-x-1/2">
              <SpeakerStage line={centerLine} active />
            </div>
          )}
        </div>

        <div className="relative z-10 border-t border-[#EEDCC5] bg-gradient-to-b from-[#FFFDF9]/95 via-[#FFF8EE] to-[#FDF1E0] px-3 pb-3 pt-2.5 sm:px-5 sm:pb-5 sm:pt-3">
          <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-[#F1E1CE]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#F59E0B] via-[#E59856] to-[#FB923C] transition-all duration-300"
              style={{ width: `${((lineIndex + 1) / lines.length) * 100}%` }}
            />
          </div>

          <button
            type="button"
            onClick={handleAdvance}
            className="w-full cursor-pointer rounded-2xl border-2 border-[#EEDCC5] bg-[#FFFDF9] px-4 py-3 text-left shadow-xs transition hover:border-[#E59856] sm:px-5 sm:py-4"
          >
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="text-sm font-black text-[#4A3728]">{line.speakerName}</span>
              <span className="inline-flex items-center rounded-full border border-[#E6CDB2] bg-[#FDF1E0] px-2 py-0.5 text-[10px] font-black text-[#9A5B25]">
                {EXPRESSION_LABELS[line.expression ?? 'normal']}
              </span>
              {line.highlightTag && (
                <span className="inline-flex items-center rounded-full border border-[#FCD34D] bg-[#FEF9C3] px-2 py-0.5 text-[10px] font-black text-[#92400E]">
                  {line.highlightTag}
                </span>
              )}
            </div>

            <p
              key={line.id}
              className={`min-h-11 text-sm font-semibold leading-relaxed text-[#5C4433] sm:min-h-12 sm:text-[15px] ${
                line.shake ? 'theater-line-shake' : ''
              }`}
            >
              {line.text.slice(0, revealedCount)}
              {!isRevealed && <span className="ml-0.5 animate-pulse text-[#E59856]">▌</span>}
            </p>

            <div className="mt-2 flex items-center justify-end gap-1 text-[10px] font-extrabold text-[#A18066]">
              {isRevealed ? (
                <>
                  <span>{isLastLine ? '点击或按 Space 结束剧情' : '点击或按 Space 继续'}</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </>
              ) : (
                <span>点击立即显示全部文字</span>
              )}
            </div>
          </button>
        </div>

        {showSummary && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#3B261A]/45 p-4 backdrop-blur-xs">
            <div className="animate-dessert-pop w-full max-w-md rounded-3xl border-3 border-[#E59856] bg-gradient-to-b from-[#FFFDF9] via-[#FFF8EE] to-[#FDF1E0] p-5 shadow-[0_24px_60px_rgba(74,55,40,0.34)] sm:p-6">
              <div className="mb-3 flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-2xl border-2 border-[#F59E0B]/70 bg-gradient-to-br from-[#FEF08A] to-[#FAD6A5] text-[#9A5B25]">
                  <Sparkles className="h-4.5 w-4.5" />
                </div>
                <div>
                  <p className="text-[10px] font-black tracking-wide text-[#9A5B25]">剧情摘要 · 第 {script.chapter} 章</p>
                  <h3 className="text-sm font-black text-[#4A3728]">{script.title}</h3>
                </div>
              </div>

              <p className="rounded-2xl border border-[#EEDCC5] bg-[#FFFDF9]/90 px-3.5 py-3 text-xs font-semibold leading-relaxed text-[#6B4F3B]">
                {script.summary}
              </p>

              <p className="mt-2 text-[11px] font-bold text-[#8C6D56]">
                共 {lines.length} 句台词 · 完整剧情会收录进剧情回放图鉴
              </p>

              <div className="mt-4 flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowSummary(false)}
                  className="dessert-chip-pill cursor-pointer rounded-2xl border-2 border-[#E6CDB2] bg-[#FFFDF9] px-4 py-2 text-xs font-extrabold text-[#785A43] hover:border-[#E59856] hover:text-[#4A3728]"
                >
                  继续观看
                </button>
                <button
                  type="button"
                  onClick={handleFinish}
                  className="dessert-chip-pill cursor-pointer rounded-2xl border-2 border-[#D97706] bg-gradient-to-b from-[#FDE68A] to-[#F59E0B] px-4 py-2 text-xs font-black text-[#4A3728] shadow-sm hover:from-[#FEF08A] hover:to-[#F59E0B]"
                >
                  完成并返回
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function SpeakerStage({ line, active }: { line: TheaterLineDef; active: boolean }) {
  const character = line.speakerId
    ? (OPERATOR_MAP[line.speakerId] ?? ENEMY_MAP[line.speakerId])
    : undefined;
  const visual = character?.visual;
  const expression = line.expression ?? 'normal';

  return (
    <div
      className={`flex flex-col items-center gap-1.5 transition-all duration-300 ${
        active ? 'scale-100 opacity-100' : 'scale-95 opacity-45 saturate-50'
      }`}
    >
      <div className={line.shake && active ? 'theater-line-shake' : ''}>
        {visual ? (
          <OperatorPortrait
            portraitId={visual.portraitId}
            directUrl={line.portraitUrl ?? visual.portraitUrl}
            visual={visual}
            name={line.speakerName}
            className="h-44 w-auto select-none object-contain sm:h-64 md:h-72"
            fallbackSize={148}
          />
        ) : (
          <SpeakerEmblem name={line.speakerName} />
        )}
      </div>

      {active && (
        <span className="rounded-full border border-[#E6CDB2] bg-[#FFFDF9]/90 px-2.5 py-0.5 text-[10px] font-black text-[#9A5B25] shadow-2xs">
          {EXPRESSION_LABELS[expression]}
        </span>
      )}
    </div>
  );
}

function SpeakerEmblem({ name }: { name: string }) {
  return (
    <div className="flex h-44 w-28 flex-col items-center justify-center gap-2 rounded-3xl border-2 border-dashed border-[#D9B48C] bg-[#FFF8EE]/85 px-3 text-center sm:h-64 sm:w-36">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[#FDE68A] to-[#E59856] text-[#6B4423] shadow-inner">
        <UserRound className="h-7 w-7" />
      </div>
      <span className="text-xs font-black text-[#6B4423]">{name}</span>
    </div>
  );
}
