import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, ChevronRight, SkipForward, Sparkles, UserRound, X } from 'lucide-react';
import { assetLifecycleManager } from '../assets/AssetLifecycleManager';
import { acquireTheaterBackdrop } from '../assets/uiAssets';
import { getTheaterLineVoice } from '../audio/battlefieldAudio';
import { soundManager } from '../audio/SoundManager';
import { resolveEffectiveLineBgmTrack } from '../audio/stageBgm';
import { ENEMY_MAP } from '../data/enemies';
import { resolveOperatorDef } from '../data/modRuntime';
import type {
  CharacterVisualDef,
  TheaterLineDef,
  TheaterScriptDef,
  TheaterSpeakerExpression,
  TheaterSpeakerSide,
} from '../data/types';
import { OperatorPortrait } from './OperatorPortrait';

export interface TheaterDialogPlayerProps {
  isOpen: boolean;
  script: TheaterScriptDef;
  onClose: () => void;
  onComplete?: () => void;
  /** Custom label for completion button (e.g. '开始作战' for pre-battle AVG). */
  primaryFinishLabel?: string;
  /** Optional direct transition to the next stage after story completion. */
  nextStageLabel?: string;
  onContinueNext?: () => void;
}

const EXPRESSION_LABELS: Record<TheaterSpeakerExpression, string> = {
  normal: '平静',
  happy: '开心',
  focus: '专注',
  hurt: '受伤',
  blink: '眨眼',
  surprised: '惊讶',
};

const EXPRESSION_MOOD_CLASS: Record<TheaterSpeakerExpression, string> = {
  normal: 'border-[#E6CDB2] bg-[#FDF1E0] text-[#9A5B25]',
  happy: 'border-[#FBBF24] bg-[#FEF3C7] text-[#B45309]',
  focus: 'border-[#60A5FA] bg-[#EFF6FF] text-[#1D4ED8]',
  hurt: 'border-[#FB7185] bg-[#FFE4E6] text-[#BE123C]',
  blink: 'border-[#C084FC] bg-[#F5F3FF] text-[#6B21A8]',
  surprised: 'border-[#F97316] bg-[#FFEDD5] text-[#C2410C]',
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

function useLoadedTheaterImage(imageId?: string): string | undefined {
  const [loaded, setLoaded] = useState<{ id: string; url: string } | null>(null);

  useEffect(() => {
    if (!imageId) return;

    const scope = assetLifecycleManager.createScope('theater-backdrop:' + imageId);
    void acquireTheaterBackdrop(scope, imageId)
      .then((url) => {
        if (url && !scope.isDisposed()) setLoaded({ id: imageId, url });
      })
      .catch(() => {
        // The basic stage background remains visible if art is missing.
      });
    return () => scope.dispose();
  }, [imageId]);

  return loaded && loaded.id === imageId ? loaded.url : undefined;
}

export function TheaterDialogPlayer({ isOpen, ...rest }: TheaterDialogPlayerProps) {
  if (!isOpen) return null;
  return <TheaterDialogPlayerContent key={rest.script.id} {...rest} />;
}

function TheaterDialogPlayerContent({
  script,
  onClose,
  onComplete,
  primaryFinishLabel = '完成并返回',
  nextStageLabel,
  onContinueNext,
}: Omit<TheaterDialogPlayerProps, 'isOpen'>) {
  const lines = script.lines.length > 0 ? script.lines : [FALLBACK_LINE];
  const [lineIndex, setLineIndex] = useState(0);
  const [revealedCount, setRevealedCount] = useState(0);
  const [showSummary, setShowSummary] = useState(false);

  const line = lines[lineIndex] ?? FALLBACK_LINE;
  const eventCgUrl = useLoadedTheaterImage(showSummary ? undefined : line.cgBackdropId);
  const effectiveBgmTrack = showSummary ? null : resolveEffectiveLineBgmTrack(script, lines, lineIndex);
  const currentSide = resolveSide(line, lineIndex);
  const leftLine = eventCgUrl ? null : findLatestLineForSide(lines, lineIndex, 'left');
  const rightLine = eventCgUrl ? null : findLatestLineForSide(lines, lineIndex, 'right');
  const centerLine = !eventCgUrl && currentSide === 'center' ? line : null;
  const isRevealed = revealedCount >= line.text.length;
  const isLastLine = lineIndex >= lines.length - 1;

  useEffect(() => {
    if (showSummary) return;
    const voice = getTheaterLineVoice(line);
    if (voice) return soundManager.playTheaterVoice(voice);
  }, [line, showSummary]);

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

  const handleFinish = useCallback(() => {
    onComplete?.();
    onClose();
  }, [onClose, onComplete]);

  const handleNext = useCallback(() => {
    if (onContinueNext) {
      onContinueNext();
    } else {
      handleFinish();
    }
  }, [handleFinish, onContinueNext]);

  useEffect(() => {
    if (effectiveBgmTrack) {
      soundManager.setBgmOverride('theater', effectiveBgmTrack);
    } else {
      soundManager.clearBgmOverride();
    }
  }, [effectiveBgmTrack]);

  useEffect(() => {
    return () => {
      soundManager.clearBgmOverride();
    };
  }, []);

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
        if (showSummary) {
          handleFinish();
        } else {
          handleAdvance();
        }
      }
    };
    window.addEventListener('keydown', handleKey, { capture: true });
    return () => window.removeEventListener('keydown', handleKey, { capture: true });
  }, [handleAdvance, handleFinish, onClose, showSummary]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#24140D]/72 p-2.5 backdrop-blur-sm sm:p-5">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`剧场剧情：${script.title}`}
        className="animate-dessert-pop relative flex h-[88vh] max-h-[92vh] w-full max-w-7xl flex-col overflow-hidden rounded-3xl border-3 border-[#E59856] bg-gradient-to-b from-[#FFFDF9] via-[#FFF8EE] to-[#FDF1E0] shadow-[0_30px_80px_rgba(32,18,10,0.52)]"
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

        {/* Top Theater Header */}
        <div
          className={`relative z-30 flex items-center justify-between gap-3 border-b px-5 py-3 sm:px-7 sm:py-3.5 ${
            eventCgUrl
              ? 'border-white/25 bg-[#FFF7EA]/82 backdrop-blur-md'
              : 'border-[#EEDCC5] bg-gradient-to-r from-[#FFF7EA] via-[#FFEFD6] to-[#FFF7EA]'
          }`}
        >
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border-2 border-[#F59E0B]/70 bg-gradient-to-br from-[#FEF08A] to-[#FAD6A5] text-[#9A5B25] shadow-xs">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-base font-black text-[#4A3728] sm:text-xl">
                  {script.title}
                </h2>
                <span className="shrink-0 rounded-full bg-[#FDF1E0] px-2.5 py-0.5 text-[11px] font-black text-[#9A5B25]">
                  第 {script.chapter} 章
                </span>
                {script.timing && (
                  <span className="hidden shrink-0 rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-black text-[#92400E] sm:inline">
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
              className="dessert-chip-pill flex cursor-pointer items-center gap-1 rounded-xl border-2 border-[#E6CDB2] bg-[#FFFDF9] px-3 py-1.5 text-xs font-extrabold text-[#785A43] hover:border-[#E59856] hover:text-[#4A3728]"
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

        {/* Enlarged Half-Body Character Bust Stage (hidden while a full-frame event CG is active) */}
        <div className={`relative z-10 flex-1 overflow-hidden ${eventCgUrl ? 'min-h-0' : 'min-h-[21rem] sm:min-h-[26rem]'}`}>
          {eventCgUrl ? <TheaterEventCg url={eventCgUrl} /> : (
            <>
              <TheaterBackdrop backdropId={script.backdrop} />
              <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_130px_rgba(74,55,40,0.20)]" />
              <div className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-[#FFFDF9]/80 to-transparent" />
            </>
          )}

          {leftLine && (
            <div
              className={`pointer-events-none absolute -bottom-6 left-[24%] -translate-x-1/2 ${
                currentSide === 'left' ? 'z-20' : 'z-10'
              }`}
            >
              <SpeakerStage line={leftLine} active={currentSide === 'left'} />
            </div>
          )}
          {rightLine && (
            <div
              className={`pointer-events-none absolute -bottom-6 left-[76%] -translate-x-1/2 ${
                currentSide === 'right' ? 'z-20' : 'z-10'
              }`}
            >
              <SpeakerStage line={rightLine} active={currentSide === 'right'} />
            </div>
          )}
          {centerLine && (
            <div className="pointer-events-none absolute -bottom-6 left-1/2 z-20 -translate-x-1/2">
              <SpeakerStage line={centerLine} active />
            </div>
          )}

          {/* Soft Ground Mist Gradient Connecting Upper-Body Portraits to Dialogue Box */}
          {!eventCgUrl && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-25 h-16 bg-gradient-to-t from-[#FFF8EE] via-[#FFF8EE]/65 to-transparent" />
          )}
        </div>

        {/* Larger Cinema Dialogue Console */}
        <div
          className={`relative z-30 border-t px-4 pb-4 pt-3 sm:px-7 sm:pb-6 sm:pt-3.5 ${
            eventCgUrl
              ? 'shrink-0 border-white/30 bg-[#FFFDF9]/85 backdrop-blur-md'
              : 'border-[#EEDCC5] bg-gradient-to-b from-[#FFFDF9]/98 via-[#FFF8EE] to-[#FDF1E0]'
          }`}
        >
          <div className="mb-2.5 h-1.5 overflow-hidden rounded-full bg-[#F1E1CE]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#F59E0B] via-[#E59856] to-[#FB923C] transition-all duration-300"
              style={{ width: `${((lineIndex + 1) / lines.length) * 100}%` }}
            />
          </div>

          <button
            type="button"
            onClick={handleAdvance}
            className="w-full cursor-pointer rounded-2xl border-2 border-[#EEDCC5] bg-[#FFFDF9] px-5 py-4 text-left shadow-xs transition hover:border-[#E59856] sm:px-6 sm:py-5"
          >
            <div className="mb-2.5 flex flex-wrap items-center gap-2">
              <span className="text-base font-black text-[#4A3728] sm:text-lg">
                {line.speakerName}
              </span>
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-black ${
                  EXPRESSION_MOOD_CLASS[line.expression ?? 'normal']
                }`}
              >
                {EXPRESSION_LABELS[line.expression ?? 'normal']}
              </span>
              {line.highlightTag && (
                <span className="inline-flex items-center rounded-full border border-[#FCD34D] bg-[#FEF9C3] px-2.5 py-0.5 text-[11px] font-black text-[#92400E]">
                  {line.highlightTag}
                </span>
              )}
            </div>

            <p
              key={line.id}
              className={`min-h-14 text-[15px] font-semibold leading-relaxed text-[#5C4433] sm:min-h-16 sm:text-base ${
                line.shake ? 'theater-line-shake' : ''
              }`}
            >
              {line.text.slice(0, revealedCount)}
              {!isRevealed && <span className="ml-0.5 animate-pulse text-[#E59856]">▌</span>}
            </p>

            <div className="mt-2.5 flex items-center justify-end gap-1 text-[11px] font-extrabold text-[#A18066]">
              {isRevealed ? (
                <>
                  <span>{isLastLine ? '点击或按 Space 结束剧情' : '点击或按 Space 继续'}</span>
                  <ChevronRight className="h-4 w-4" />
                </>
              ) : (
                <span>点击立即显示全部文字</span>
              )}
            </div>
          </button>
        </div>

        {/* Completion Summary & Direct Stage Transition */}
        {showSummary && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#3B261A]/50 p-4 backdrop-blur-xs">
            <div className="animate-dessert-pop w-full max-w-lg rounded-3xl border-3 border-[#E59856] bg-gradient-to-b from-[#FFFDF9] via-[#FFF8EE] to-[#FDF1E0] p-6 shadow-[0_24px_60px_rgba(74,55,40,0.38)] sm:p-7">
              <div className="mb-3 flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl border-2 border-[#F59E0B]/70 bg-gradient-to-br from-[#FEF08A] to-[#FAD6A5] text-[#9A5B25]">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-[11px] font-black tracking-wide text-[#9A5B25]">
                    剧情摘要 · 第 {script.chapter} 章
                  </p>
                  <h3 className="text-base font-black text-[#4A3728]">{script.title}</h3>
                </div>
              </div>

              <p className="rounded-2xl border border-[#EEDCC5] bg-[#FFFDF9]/90 px-4 py-3.5 text-sm font-semibold leading-relaxed text-[#6B4F3B]">
                {script.summary}
              </p>

              <p className="mt-2.5 text-xs font-bold text-[#8C6D56]">
                共 {lines.length} 句台词 · 完成本段后，可在大厅的「剧情回放图鉴」重看
              </p>

              <div className="mt-5 flex flex-wrap justify-end gap-2.5">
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
                  className="dessert-chip-pill cursor-pointer rounded-2xl border-2 border-[#D97706] bg-[#FFF8EC] px-4 py-2 text-xs font-black text-[#5C3D2E] hover:bg-[#FDEBD2]"
                >
                  {primaryFinishLabel}
                </button>
                {onContinueNext && nextStageLabel && (
                  <button
                    type="button"
                    onClick={handleNext}
                    className="dessert-btn-jelly dessert-btn-shine flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-[#D97706] bg-gradient-to-r from-[#FEF08A] via-[#FDE047] to-[#F59E0B] px-5 py-2 text-xs font-black text-[#4A3728] shadow-sm"
                  >
                    <span>下一关作战 · {nextStageLabel}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function TheaterBackdrop({ backdropId }: { backdropId?: string }) {
  const url = useLoadedTheaterImage(backdropId);

  return (
    <div
      className="pointer-events-none absolute inset-0"
      style={{
        background:
          'radial-gradient(circle at 50% 24%, #FFFDF9 0%, #FFF4E4 48%, #EED0AB 100%)',
      }}
    >
      {url && <img src={url} alt="" className="h-full w-full object-cover" draggable={false} />}
    </div>
  );
}

/**
 * Fits the full event CG between the header and the dialogue console.
 */
function TheaterEventCg({ url }: { url: string }) {
  return (
    <div
      data-testid="theater-event-cg"
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden bg-[#1E140E]"
    >
      <img
        src={url}
        alt=""
        className="absolute inset-0 h-full w-full scale-105 object-cover opacity-45 blur-xl select-none"
        draggable={false}
      />
      <img
        src={url}
        alt=""
        className="relative h-full w-full object-contain select-none"
        draggable={false}
      />
    </div>
  );
}

const NPC_FALLBACK_VISUAL: CharacterVisualDef = {
  primaryColor: '#DC2626',
  secondaryColor: '#9A3412',
  outlineColor: '#450A0A',
  cheekColor: '#FDBA74',
  motif: 'custom',
};

/**
 * Renders a zoomed upper-body / facial-focus half-body character portrait with optional
 * expression portrait overrides and facial mood badge.
 */
function SpeakerStage({ line, active }: { line: TheaterLineDef; active: boolean }) {
  const character = line.speakerId
    ? (resolveOperatorDef(line.speakerId) ?? ENEMY_MAP[line.speakerId])
    : undefined;
  const visual = character?.visual;
  const expression = line.expression ?? 'normal';
  const expressionPortraitId = visual?.expressionPortraitIds?.[expression];
  const expressionPortraitUrl = visual?.expressionPortraitUrls?.[expression];
  const resolvedPortraitId = line.portraitId ?? expressionPortraitId ?? visual?.portraitId;
  const resolvedDirectUrl = line.portraitUrl ?? expressionPortraitUrl ?? visual?.portraitUrl;
  const isExpressionPortrait = !line.portraitId && !line.portraitUrl &&
    Boolean(resolvedDirectUrl ? expressionPortraitUrl : expressionPortraitId);
  const canRenderPortrait = Boolean(visual || resolvedPortraitId || resolvedDirectUrl);

  return (
    <div
      className={`relative flex flex-col items-center overflow-visible transition-all duration-300 ${
        active
          ? 'scale-[1.03] opacity-100'
          : 'scale-95 brightness-[0.68] saturate-75'
      }`}
    >
      {/* Half-body / bust closeup viewport with unclipped horizontal span & soft edge feathering */}
      <div
        className={`relative flex justify-center overflow-visible ${
          isExpressionPortrait
            ? 'h-[min(53vh,32rem)] w-[min(58vw,32rem)] items-end sm:w-[min(47vw,32rem)]'
            : 'h-[22rem] w-auto items-start sm:h-[29rem] md:h-[33rem]'
        } ${
          line.shake && active ? 'theater-line-shake' : ''
        }`}
      >
        {canRenderPortrait ? (
          <OperatorPortrait
            portraitId={resolvedPortraitId}
            directUrl={resolvedDirectUrl}
            visual={visual ?? NPC_FALLBACK_VISUAL}
            name={line.speakerName}
            className={isExpressionPortrait
              ? 'h-full w-full select-none object-contain object-bottom'
              : 'h-[158%] w-auto max-w-none translate-y-[3%] select-none object-contain drop-shadow-none'}
            imgStyle={isExpressionPortrait ? undefined : {
              maskImage:
                'radial-gradient(ellipse 50% 49% at 50% 47%, #000 72%, rgba(0,0,0,0.78) 85%, transparent 98%)',
              WebkitMaskImage:
                'radial-gradient(ellipse 50% 49% at 50% 47%, #000 72%, rgba(0,0,0,0.78) 85%, transparent 98%)',
            }}
            fallbackSize={200}
          />
        ) : (
          <div className="mt-10">
            <SpeakerEmblem name={line.speakerName} />
          </div>
        )}
      </div>
    </div>
  );
}

function SpeakerEmblem({ name }: { name: string }) {
  return (
    <div className="flex h-60 w-40 flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed border-[#D9B48C] bg-[#FFF8EE]/90 px-4 text-center shadow-sm sm:h-72 sm:w-48">
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-[#FDE68A] to-[#E59856] text-[#6B4423] shadow-inner">
        <UserRound className="h-8 w-8" />
      </div>
      <span className="text-sm font-black text-[#6B4423]">{name}</span>
    </div>
  );
}
