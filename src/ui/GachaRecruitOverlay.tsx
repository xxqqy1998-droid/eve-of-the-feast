import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FastForward,
  Gift,
  RotateCcw,
  SkipForward,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { getGachaGiftBoxArt, getRoleBadgeIcon, UI_MATERIAL_ICONS } from '../assets/uiAssets';
import { soundManager } from '../audio/SoundManager';
import { getArchetype } from '../data/archetypes';
import { ROLE_SHORT_LABELS } from '../data/labels';
import { getMaterial } from '../data/materials';
import type {
  GachaBannerDef,
  GachaPullRecord,
  GachaPullResult,
  OperatorDef,
  OperatorRarity,
  VoiceLanguage,
} from '../data/types';
import {
  pickRecruitVoiceLine,
  RARITY_GIFT_THEMES,
} from './gachaVisuals';
import { GachaStageVfx } from './GachaStageVfx';
import { OperatorPortrait } from './OperatorPortrait';
import { RarityStarsBadge } from './RarityStarsBadge';

export interface GachaRecruitOverlayProps {
  result: GachaPullResult;
  banner: GachaBannerDef;
  voiceLanguage: VoiceLanguage;
  operatorCatalog: OperatorDef[];
  onClose: () => void;
}

type RecruitPhase = 'boxes' | 'reveal' | 'summary';

function recordAcquireBadge(record: GachaPullRecord): { label: string; badgeClass: string } {
  if (record.isNew) {
    return {
      label: 'NEW · 初次相遇',
      badgeClass: 'border-[#6EE7B7] bg-gradient-to-r from-[#10B981] to-[#059669] text-white',
    };
  }
  if (record.convertedPotential) {
    return {
      label: `潜能 +1 · 返还 ${record.refundedTokens} 代币`,
      badgeClass: 'border-[#93C5FD] bg-[#EFF6FF] text-[#1D4ED8]',
    };
  }
  return {
    label: `满潜溢出 · +${record.overflowSparkTokens} 晶核`,
    badgeClass: 'border-[#FDE68A] bg-[#FEF3C7] text-[#92400E]',
  };
}

function isHighlightPull(record: GachaPullRecord): boolean {
  return record.isNew || record.rarity >= 3;
}

/**
 * Full-screen interactive patisserie gift-box gacha ceremony:
 * Phase 1 ('boxes'): Displays 1 or 10 rarity-distinct culinary gift boxes;
 * Phase 2 ('reveal'): Sequentially opens boxes with rarity FX, full standing art & voiced quote
 *   (new or ★3 elite reveals present in full; duplicate ★1/★2 pulls offer manual skip);
 * Phase 3 ('summary'): Commemorative banquet summary with rewards breakdown.
 */
export function GachaRecruitOverlay({
  result,
  banner,
  voiceLanguage,
  operatorCatalog,
  onClose,
}: GachaRecruitOverlayProps) {
  const records = result.records;
  const highestRarity = useMemo<OperatorRarity>(
    () =>
      records.reduce<OperatorRarity>(
        (best, item) => (item.rarity > best ? item.rarity : best),
        1,
      ),
    [records],
  );

  const [phase, setPhase] = useState<RecruitPhase>('boxes');
  const [revealIndex, setRevealIndex] = useState<number>(0);
  const [openedSet, setOpenedSet] = useState<Set<number>>(() => new Set());
  const [burstIndex, setBurstIndex] = useState<number | null>(null);
  const burstTimerRef = useRef<number | null>(null);

  const opMap = useMemo(
    () => new Map(operatorCatalog.map((op) => [op.id, op])),
    [operatorCatalog],
  );

  const clearBurstTimer = useCallback(() => {
    if (burstTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(burstTimerRef.current);
      burstTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    void soundManager.preloadRegisteredSfx();
    soundManager.playGachaBoxAppear(highestRarity);
    return () => {
      clearBurstTimer();
      soundManager.stopActiveVoice();
    };
  }, [clearBurstTimer, highestRarity]);

  const activeRecord = records[revealIndex];
  const activeOperator = activeRecord ? opMap.get(activeRecord.operatorId) : undefined;
  const activeVoice = useMemo(
    () =>
      activeRecord
        ? pickRecruitVoiceLine(activeOperator, activeRecord.isNew, voiceLanguage)
        : null,
    [activeOperator, activeRecord, voiceLanguage],
  );

  useEffect(() => {
    if (phase !== 'reveal' || !activeOperator || !activeVoice) return;
    if (typeof window === 'undefined' || !activeRecord || activeRecord.rarity < 3) {
      soundManager.playVoice(activeOperator.id, activeVoice.slot, activeVoice.line);
      return;
    }
    const voiceDelay = window.setTimeout(() => {
      soundManager.playVoice(activeOperator.id, activeVoice.slot, activeVoice.line);
    }, 260);
    return () => window.clearTimeout(voiceDelay);
  }, [phase, revealIndex, activeOperator, activeVoice, activeRecord]);

  const finalizeOpenToIndex = useCallback(
    (idx: number) => {
      clearBurstTimer();
      setBurstIndex(null);
      setOpenedSet((prev) => {
        const next = new Set(prev);
        next.add(idx);
        return next;
      });
      const rec = records[idx];
      if (rec && rec.rarity >= 3) {
        soundManager.playGachaEliteReveal();
      }
      setRevealIndex(idx);
      setPhase('reveal');
    },
    [clearBurstTimer, records],
  );

  const triggerBoxOpen = useCallback(
    (idx: number) => {
      const target = records[idx];
      if (!target) {
        setPhase('summary');
        return;
      }
      if (openedSet.has(idx)) {
        setRevealIndex(idx);
        setPhase('reveal');
        return;
      }
      clearBurstTimer();
      setBurstIndex(idx);
      soundManager.playGachaBoxOpen(target.rarity);
      if (typeof window === 'undefined') {
        finalizeOpenToIndex(idx);
        return;
      }
      const burstMs = target.rarity >= 3 ? 460 : 390;
      burstTimerRef.current = window.setTimeout(() => {
        finalizeOpenToIndex(idx);
      }, burstMs);
    },
    [clearBurstTimer, finalizeOpenToIndex, openedSet, records],
  );

  const findNextUnopenedIndex = useCallback(
    (startAfter: number): number | null => {
      for (let i = startAfter + 1; i < records.length; i++) {
        if (!openedSet.has(i)) return i;
      }
      for (let i = 0; i <= startAfter && i < records.length; i++) {
        if (!openedSet.has(i)) return i;
      }
      return null;
    },
    [openedSet, records.length],
  );

  const handleNextReveal = useCallback(() => {
    soundManager.playUiClick();
    soundManager.stopActiveVoice();
    const nextIdx = findNextUnopenedIndex(revealIndex);
    if (nextIdx === null) {
      setPhase('summary');
      return;
    }
    triggerBoxOpen(nextIdx);
  }, [findNextUnopenedIndex, revealIndex, triggerBoxOpen]);

  /**
   * Skips past non-elite duplicate pulls directly to the next unviewed New / ★3 highlight,
   * or straight to the pull summary if all remaining boxes are duplicate ★1/★2 pulls.
   */
  const handleSkipDuplicateNonElites = useCallback(() => {
    soundManager.playUiClick();
    soundManager.stopActiveVoice();
    const nextOpened = new Set(openedSet);
    nextOpened.add(revealIndex);

    for (let i = 0; i < records.length; i++) {
      if (nextOpened.has(i)) continue;
      if (isHighlightPull(records[i])) {
        setOpenedSet(nextOpened);
        triggerBoxOpen(i);
        return;
      }
      nextOpened.add(i);
    }

    setOpenedSet(nextOpened);
    setPhase('summary');
  }, [openedSet, records, revealIndex, triggerBoxOpen]);

  const handleBoxesFastForward = useCallback(() => {
    soundManager.playUiClick();
    const nextOpened = new Set(openedSet);
    for (let i = 0; i < records.length; i++) {
      if (nextOpened.has(i)) continue;
      if (isHighlightPull(records[i])) {
        setOpenedSet(nextOpened);
        triggerBoxOpen(i);
        return;
      }
      nextOpened.add(i);
    }
    setOpenedSet(nextOpened);
    setPhase('summary');
  }, [openedSet, records, triggerBoxOpen]);

  const handleClose = useCallback(() => {
    clearBurstTimer();
    soundManager.stopActiveVoice();
    soundManager.playUiClick();
    onClose();
  }, [clearBurstTimer, onClose]);

  const canSkipCurrent =
    activeRecord !== undefined && !activeRecord.isNew && activeRecord.rarity < 3;
  const hasActiveReveal = phase === 'reveal';
  const remainingHighlightCount = records.filter(
    (rec, idx) =>
      (!hasActiveReveal || idx !== revealIndex) && !openedSet.has(idx) && isHighlightPull(rec),
  ).length;
  const remainingUnopenedCount = records.filter(
    (_rec, idx) => (!hasActiveReveal || idx !== revealIndex) && !openedSet.has(idx),
  ).length;

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (phase === 'summary') handleClose();
        else if (phase === 'boxes') handleBoxesFastForward();
      }
    };
    window.addEventListener('keydown', handleKey, { capture: true });
    return () => window.removeEventListener('keydown', handleKey, { capture: true });
  }, [handleBoxesFastForward, handleClose, phase]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${banner.name} 礼盒招募演出`}
      className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#1D110C]/94 text-white backdrop-blur-md"
    >
      {/* Atmospheric Backdrop Gradient */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            highestRarity === 3
              ? 'radial-gradient(circle at 50% 42%, rgba(250,204,21,0.22) 0%, rgba(190,18,60,0.18) 38%, rgba(24,14,12,0.92) 78%)'
              : highestRarity === 2
                ? 'radial-gradient(circle at 50% 42%, rgba(244,114,182,0.22) 0%, rgba(245,158,11,0.12) 45%, rgba(28,17,13,0.94) 80%)'
                : 'radial-gradient(circle at 50% 45%, rgba(251,191,36,0.14) 0%, rgba(30,19,14,0.95) 75%)',
        }}
      />

      {/* Top Overlay Controls */}
      <header className="relative z-30 flex items-center justify-between gap-3 px-6 py-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#FDE68A]/50 bg-[#5C3D2E]/60 text-[#FDE047]">
            <Gift className="h-4 w-4" />
          </span>
          <div>
            <div className="text-sm font-black tracking-wide text-[#FFFDF9]">{banner.name}</div>
            <div className="text-[11px] font-bold text-[#FDE68A]/80">
              {phase === 'boxes'
                ? records.length === 1
                  ? '单份风味礼盒已送达 · 点击礼盒开启惊喜'
                  : `十份风味礼盒已送达 · 轻点任意礼盒或顺序拆封（已开 ${openedSet.size}/${records.length}）`
                : phase === 'reveal'
                  ? `逐盒开启中 · 第 ${revealIndex + 1} / ${records.length} 份礼盒`
                  : `招募总览 · 本次共签约 ${records.length} 位甜品伙伴`}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {phase === 'boxes' && (
            <button
              type="button"
              onClick={handleBoxesFastForward}
              className="dessert-chip-pill flex cursor-pointer items-center gap-1.5 rounded-2xl border border-[#FDE68A]/60 bg-[#4A3728]/80 px-3.5 py-1.5 text-xs font-black text-[#FEF08A] hover:bg-[#5C3D2E]"
            >
              <FastForward className="h-3.5 w-3.5" />
              <span>
                {remainingHighlightCount > 0 ? '直达新伙伴 / ★3 礼盒' : '直接查看招募总览'}
              </span>
            </button>
          )}

          {phase === 'summary' && (
            <button
              type="button"
              onClick={handleClose}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#FDE68A]/40 bg-[#4A3728]/80 text-[#FEF3C7] hover:bg-[#5C3D2E]"
              aria-label="关闭招募界面"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </header>

      {/* ──────────────── PHASE 1: GIFT BOXES STAGE ──────────────── */}
      {phase === 'boxes' && (
        <main className="relative z-20 flex flex-1 flex-col items-center justify-center gap-6 px-6 pb-8">
          <div
            className={
              records.length === 1
                ? 'flex items-center justify-center'
                : 'grid w-full max-w-6xl grid-cols-2 gap-4 sm:grid-cols-5 sm:gap-5'
            }
          >
            {records.map((rec, idx) => {
              const theme = RARITY_GIFT_THEMES[rec.rarity];
              const isBursting = burstIndex === idx;
              const isOpened = openedSet.has(idx);
              const boxImg = getGachaGiftBoxArt(rec.rarity);
              const op = opMap.get(rec.operatorId);

              return (
                <button
                  key={rec.id}
                  type="button"
                  disabled={burstIndex !== null && !isBursting}
                  onClick={() => {
                    if (isBursting) {
                      finalizeOpenToIndex(idx);
                    } else {
                      triggerBoxOpen(idx);
                    }
                  }}
                  style={{
                    animationDelay: `${idx * 45}ms`,
                    boxShadow: isOpened
                      ? undefined
                      : `0 10px 30px ${theme.glowRgba}`,
                  }}
                  className={`animate-gacha-box-drop group relative flex cursor-pointer flex-col items-center justify-center overflow-hidden rounded-3xl border-2 bg-gradient-to-b p-4 transition-transform duration-200 hover:-translate-y-1.5 ${
                    records.length === 1 ? 'h-72 w-72 sm:h-80 sm:w-80' : 'h-48 sm:h-54'
                  } ${theme.cardBg} ${theme.borderColor} ${
                    isOpened ? 'opacity-65' : ''
                  }`}
                >
                  {/* Smooth Edge-Free Radial Halo Inside Gift Card */}
                  {!isOpened && (
                    <div
                      className="pointer-events-none absolute inset-1 rounded-2xl opacity-90"
                      style={{ background: theme.coreHaloCss }}
                    />
                  )}

                  {/* Box Illustration */}
                  <div
                    className={`relative z-10 flex flex-1 items-center justify-center ${
                      isBursting ? 'animate-gacha-box-open' : 'group-hover:scale-105 transition-transform'
                    }`}
                  >
                    <img
                      src={boxImg}
                      alt={theme.boxLabel}
                      className={`object-contain drop-shadow-[0_12px_20px_rgba(24,12,8,0.45)] ${
                        records.length === 1 ? 'h-48 w-48 sm:h-56 sm:w-56' : 'h-28 w-28 sm:h-32 sm:w-32'
                      }`}
                      draggable={false}
                    />
                  </div>

                  {/* Box Label Footer */}
                  <div className="relative z-10 mt-1 flex flex-col items-center gap-1">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-black shadow-2xs ${theme.badgeClass}`}
                    >
                      {isOpened ? `已启封 · ${op?.name ?? rec.operatorId}` : theme.boxLabel}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <RarityStarsBadge rarity={rec.rarity} />
                      {rec.isNew && !isOpened && (
                        <span className="rounded bg-[#10B981] px-1.5 py-0.2 text-[9px] font-black text-white">
                          NEW
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Primary Open-Next CTA */}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                const nextIdx = records.findIndex((_, i) => !openedSet.has(i));
                triggerBoxOpen(nextIdx === -1 ? 0 : nextIdx);
              }}
              className="dessert-btn-jelly dessert-btn-shine cursor-pointer rounded-2xl border-3 border-[#FACC15] bg-gradient-to-r from-[#FEF08A] via-[#FDE047] to-[#F59E0B] px-7 py-2.5 text-sm font-black text-[#451A03] shadow-xl"
            >
              {records.length === 1 ? '轻拆礼盒 ✨' : '从头逐盒拆封 ✨'}
            </button>
          </div>

          {/* Full-Viewport Non-Clipped Burst Overlay While Opening a Gift Box */}
          {burstIndex !== null && records[burstIndex] && (
            <GachaStageVfx
              rarity={records[burstIndex].rarity}
              mode="burst"
              effectKey={`burst-${records[burstIndex].id}`}
            />
          )}
        </main>
      )}

      {/* ──────────────── PHASE 2: SEQUENTIAL OPERATOR REVEAL ──────────────── */}
      {phase === 'reveal' && activeRecord && (
        <main className="relative z-20 flex flex-1 flex-col overflow-hidden">
          {/* Seamless Edge-Free Volumetric Stage Lighting & Astrolabe Crest */}
          <GachaStageVfx
            rarity={activeRecord.rarity}
            mode="reveal"
            effectKey={`reveal-${activeRecord.id}`}
          />

          {/* Sequential Progress Dots (Top Center) */}
          {records.length > 1 && (
            <div className="relative z-30 flex items-center justify-center gap-1.5 pt-1">
              {records.map((rec, idx) => {
                const active = idx === revealIndex;
                const opened = openedSet.has(idx);
                return (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => triggerBoxOpen(idx)}
                    title={`第 ${idx + 1} 盒`}
                    className={`cursor-pointer rounded-full transition-all ${
                      active
                        ? 'h-3 w-7 bg-[#FACC15] ring-2 ring-white/80'
                        : opened
                          ? 'h-2.5 w-2.5 bg-white/75'
                          : rec.rarity === 3
                            ? 'h-2.5 w-2.5 bg-[#FB7185]'
                            : rec.rarity === 2
                              ? 'h-2.5 w-2.5 bg-[#F472B6]/80'
                              : 'h-2.5 w-2.5 bg-white/30'
                    }`}
                  />
                );
              })}
            </div>
          )}

          {/* Main Reveal Canvas — Portrait Anchored Symmetrically Dead-Center */}
          <div className="relative z-20 flex flex-1 flex-col justify-end overflow-hidden px-6 pb-6 lg:block">
            {/* True Screen-Centered Codename & Standing Portrait Layer */}
            <div className="pointer-events-none relative flex h-[22rem] w-full items-end justify-center sm:h-[30rem] lg:absolute lg:inset-0 lg:h-full lg:items-end lg:justify-center lg:pb-4">
              <div className="pointer-events-none absolute inset-x-0 top-10 text-center text-7xl font-black tracking-[0.28em] text-white/[0.06] sm:text-9xl">
                {activeOperator?.codename ?? 'DESSERT'}
              </div>

              {activeOperator ? (
                <div
                  key={activeRecord.id}
                  className={`relative z-10 flex h-full max-h-[82vh] items-end justify-center ${
                    activeRecord.rarity >= 3
                      ? 'animate-gacha-portrait-elite'
                      : 'animate-gacha-portrait-reveal'
                  }`}
                >
                  <OperatorPortrait
                    portraitId={activeOperator.visual.portraitId}
                    visual={activeOperator.visual}
                    name={activeOperator.name}
                    className="max-h-full w-auto object-contain drop-shadow-[0_20px_42px_rgba(0,0,0,0.68)]"
                    fallbackSize={240}
                  />
                </div>
              ) : null}
            </div>

            {/* Bottom-Left Operator Identity & Voice Quote Card */}
            <div className="relative z-20 mb-4 flex max-w-md flex-col gap-2.5 lg:absolute lg:bottom-7 lg:left-7 lg:mb-0">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full border px-3 py-0.5 text-xs font-black ${
                    RARITY_GIFT_THEMES[activeRecord.rarity].badgeClass
                  }`}
                >
                  {RARITY_GIFT_THEMES[activeRecord.rarity].tierName}
                </span>
                <span
                  className={`rounded-full border px-3 py-0.5 text-xs font-black ${
                    recordAcquireBadge(activeRecord).badgeClass
                  }`}
                >
                  {recordAcquireBadge(activeRecord).label}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <RarityStarsBadge rarity={activeRecord.rarity} size="lg" />
                {activeRecord.rarity === 3 && (
                  <span className="rounded-full bg-[#E11D48] px-2.5 py-0.5 text-[10px] font-black text-white shadow-sm">
                    ELITE 精英签约
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3">
                {activeOperator && (
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#FDE68A]/50 bg-[#3B261A]/75 p-1.5">
                    <img
                      src={getRoleBadgeIcon(activeOperator.role)}
                      alt={ROLE_SHORT_LABELS[activeOperator.role]}
                      className="h-full w-full object-contain"
                      draggable={false}
                    />
                  </span>
                )}
                <div>
                  <h2 className="text-4xl font-black tracking-tight text-[#FFFDF9] drop-shadow-md">
                    {activeOperator?.name ?? activeRecord.operatorId}
                  </h2>
                  <p className="text-xs font-bold tracking-wider text-[#FDE68A]">
                    {activeOperator?.codename}
                    {activeOperator?.title ? ` · ${activeOperator.title}` : ''}
                    {activeOperator?.archetypeId
                      ? ` · ${getArchetype(activeOperator.archetypeId)?.name ?? ''}`
                      : ''}
                  </p>
                </div>
              </div>

              {/* Signature Voice Line Quote Box */}
              <div className="mt-1 rounded-3xl border border-[#FDE68A]/45 bg-[#26160F]/84 p-4 backdrop-blur-md shadow-xl">
                <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px] font-black text-[#FDE68A]">
                  <span className="flex items-center gap-1.5">
                    <Volume2 className="h-3.5 w-3.5" />
                    招募纪念语音台词
                  </span>
                  {activeOperator && activeVoice && (
                    <button
                      type="button"
                      onClick={() =>
                        soundManager.playVoice(
                          activeOperator.id,
                          activeVoice.slot,
                          activeVoice.line,
                        )
                      }
                      className="flex cursor-pointer items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-black text-[#FFFDF9] hover:bg-white/25"
                    >
                      <RotateCcw className="h-3 w-3" /> 重听台词
                    </button>
                  )}
                </div>
                <p className="text-sm font-bold leading-relaxed text-[#FFFDF9]">
                  “{activeVoice?.displayText ?? '很高兴来到甜品屋与店长并肩作战！'}”
                </p>
              </div>
            </div>

            {/* Bottom-Right Sequential Navigation Controls */}
            <div className="relative z-30 mt-3 flex flex-wrap items-center justify-end gap-2.5 lg:absolute lg:right-7 lg:bottom-7 lg:mt-0">
              {/* Manual skip is offered specifically for repeat non-elite pulls */}
              {canSkipCurrent && remainingUnopenedCount > 0 && (
                <button
                  type="button"
                  onClick={handleSkipDuplicateNonElites}
                  className="dessert-chip-pill flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-white/40 bg-[#3B261A]/85 px-4 py-2.5 text-xs font-black text-[#FDEBD2] hover:bg-[#5C3D2E]"
                >
                  <SkipForward className="h-4 w-4" />
                  <span>
                    {remainingHighlightCount > 0
                      ? '跳过非精英重复 (直达惊喜)'
                      : '跳过重复 · 查看总览'}
                  </span>
                </button>
              )}

              {canSkipCurrent && remainingUnopenedCount === 0 && (
                <button
                  type="button"
                  onClick={handleSkipDuplicateNonElites}
                  className="dessert-chip-pill flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-white/40 bg-[#3B261A]/85 px-4 py-2.5 text-xs font-black text-[#FDEBD2] hover:bg-[#5C3D2E]"
                >
                  <SkipForward className="h-4 w-4" />
                  <span>跳过并查看总览</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleNextReveal}
                className="dessert-btn-jelly dessert-btn-shine cursor-pointer rounded-2xl border-3 border-[#FACC15] bg-gradient-to-r from-[#FEF08A] via-[#FDE047] to-[#F59E0B] px-6 py-2.5 text-sm font-black text-[#451A03] shadow-xl"
              >
                {remainingUnopenedCount > 0 ? '开启下一份礼盒 →' : '查看本次招募总览 ✨'}
              </button>
            </div>
          </div>
        </main>
      )}

      {/* ──────────────── PHASE 3: SUMMARY BANQUET ──────────────── */}
      {phase === 'summary' && (
        <main className="dessert-scroll-subtle relative z-20 mx-auto flex w-full max-w-6xl flex-1 flex-col justify-between gap-4 overflow-y-auto px-6 pb-8 pt-2">
          {/* Aggregate Bonus Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#FDE68A]/40 bg-[#3B261A]/75 px-5 py-3 backdrop-blur-md">
            <div className="flex items-center gap-2 text-sm font-black text-[#FEF08A]">
              <Sparkles className="h-4.5 w-4.5" />
              <span>本次签约收获</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-black">
              <span className="rounded-full bg-[#ECFDF5] px-3 py-1 text-[#047857]">
                代币返还 +{result.refundedTokens}
              </span>
              <span className="rounded-full bg-[#F3E8FF] px-3 py-1 text-[#6B21A8]">
                溢彩晶核 +{result.gainedSparkTokens}
              </span>
              {Object.entries(result.bonusMaterials).map(([matId, qty]) => (
                <span
                  key={matId}
                  className="flex items-center gap-1 rounded-full bg-[#FFF7ED] px-3 py-1 text-[#9A5B25]"
                >
                  <img
                    src={UI_MATERIAL_ICONS[matId] ?? getMaterial(matId)?.iconUrl ?? ''}
                    alt=""
                    className="h-4 w-4 object-contain"
                    draggable={false}
                  />
                  {getMaterial(matId)?.name ?? matId} ×{qty}
                </span>
              ))}
            </div>
          </div>

          {/* Summary Result Cards */}
          <div
            className={
              records.length === 1
                ? 'mx-auto flex w-full max-w-sm flex-1 items-center justify-center'
                : 'grid flex-1 grid-cols-2 gap-3.5 sm:grid-cols-5'
            }
          >
            {records.map((rec, idx) => {
              const op = opMap.get(rec.operatorId);
              const theme = RARITY_GIFT_THEMES[rec.rarity];
              const badge = recordAcquireBadge(rec);
              const voice = pickRecruitVoiceLine(op, rec.isNew, voiceLanguage);
              const isElite = rec.rarity >= 3;

              return (
                <button
                  key={rec.id}
                  type="button"
                  onClick={() => {
                    if (op && voice) {
                      soundManager.playVoice(op.id, voice.slot, voice.line);
                    }
                    setRevealIndex(idx);
                    setPhase('reveal');
                  }}
                  style={{
                    animationDelay: `${idx * 35}ms`,
                    boxShadow: isElite ? '0 10px 28px rgba(250, 204, 21, 0.32)' : undefined,
                  }}
                  className={`animate-dessert-pop group relative flex cursor-pointer flex-col justify-between overflow-hidden rounded-3xl border-2 bg-gradient-to-b text-center transition duration-200 hover:-translate-y-1.5 ${
                    records.length === 1
                      ? 'min-h-[24rem] w-full'
                      : 'min-h-[15.5rem] sm:min-h-[17.5rem]'
                  } ${theme.cardBg} ${theme.borderColor}`}
                >
                  {/* Soft Radial Core Aura Behind Bust Portrait */}
                  <div
                    className="pointer-events-none absolute inset-0 opacity-85"
                    style={{ background: theme.coreHaloCss }}
                  />

                  {/* Large Upper-Body Bust Cropped Portrait Layer */}
                  <div className="pointer-events-none absolute inset-x-0 top-1 bottom-0 flex items-start justify-center overflow-hidden">
                    {op ? (
                      <OperatorPortrait
                        portraitId={op.visual.portraitId}
                        visual={op.visual}
                        name={op.name}
                        className="h-[168%] w-auto max-w-none translate-y-[4%] object-contain transition-transform duration-300 group-hover:scale-[1.04]"
                        fallbackSize={140}
                      />
                    ) : (
                      <div className="mt-16 flex h-20 w-20 items-center justify-center rounded-2xl bg-[#FFF8EE] text-2xl font-black text-[#9A5B25]">
                        ?
                      </div>
                    )}
                  </div>

                  {/* Top Row: Textured Rarity Stars Crest + Class Emblem Badge */}
                  <div className="relative z-20 flex w-full items-start justify-between gap-1.5 p-2.5">
                    <RarityStarsBadge rarity={rec.rarity} />
                    {op && (
                      <span
                        title={ROLE_SHORT_LABELS[op.role]}
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-black shadow-xs backdrop-blur-xs ${
                          isElite
                            ? 'border-[#FACC15]/75 bg-[#2A1019]/85 text-[#FEF08A]'
                            : 'border-[#E2C7A8] bg-[#FFFDF9]/90 text-[#5C3D2E]'
                        }`}
                      >
                        <img
                          src={getRoleBadgeIcon(op.role)}
                          alt={ROLE_SHORT_LABELS[op.role]}
                          className="h-3.5 w-3.5 object-contain"
                          draggable={false}
                        />
                        <span>{ROLE_SHORT_LABELS[op.role]}</span>
                      </span>
                    )}
                  </div>

                  {/* Bottom Scrim & Operator Identity Footer */}
                  <div
                    className={`relative z-20 mt-auto w-full px-2.5 pt-10 pb-2.5 ${
                      isElite
                        ? 'bg-gradient-to-t from-[#200B12]/96 via-[#2E111B]/82 to-transparent'
                        : 'bg-gradient-to-t from-[#FFF8EE]/98 via-[#FFF8EE]/85 to-transparent'
                    }`}
                  >
                    <div
                      className={`truncate text-sm font-black drop-shadow-2xs ${
                        isElite ? 'text-[#FEF08A]' : 'text-[#4A3728]'
                      }`}
                    >
                      {op?.name ?? rec.operatorId}
                    </div>
                    <span
                      className={`mt-1 inline-block rounded-full border px-2 py-0.5 text-[10px] font-black shadow-2xs ${badge.badgeClass}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Close Footer */}
          <div className="flex justify-center pt-1">
            <button
              type="button"
              onClick={handleClose}
              className="dessert-btn-jelly dessert-btn-shine cursor-pointer rounded-2xl border-3 border-[#FACC15] bg-gradient-to-r from-[#FEF08A] via-[#FDE047] to-[#F59E0B] px-10 py-3 text-sm font-black text-[#451A03] shadow-2xl"
            >
              收下伙伴并返回卡池
            </button>
          </div>
        </main>
      )}
    </div>
  );
}
