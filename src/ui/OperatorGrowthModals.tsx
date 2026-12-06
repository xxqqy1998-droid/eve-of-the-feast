import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpCircle,
  Crown,
  Gift,
  Heart,
  Lock,
  Minus,
  Plus,
  Sparkles,
  Swords,
  Wrench,
  X,
} from 'lucide-react';
import { UI_MATERIAL_ICONS } from '../assets/uiAssets';
import { soundManager } from '../audio/SoundManager';
import { computeOperatorStats } from '../core/StatPipeline';
import { areRangeTilesEqual, resolveOperatorRange } from '../data/archetypes';
import { SP_TYPE_LABELS, TRIGGER_LABELS } from '../data/labels';
import { getMaterial } from '../data/materials';
import {
  describeModuleStage,
  getModulesForOperator,
  isSkillModuleEnhanced,
  resolveSelectedModule,
} from '../data/operatorModules';
import {
  buildGrowthModifiers,
  canAffordGrowthCost,
  getLevelCap,
  getLevelUpGrowthCost,
  getMasteryGrowthCost,
  getMaxAffordableLevelDelta,
  getModuleGrowthCost,
  getPromoteGrowthCost,
  getSkillRankGrowthCost,
  levelUpOperator,
  MAX_TRUST,
  performLevelUp,
  performModuleEquip,
  performModuleUpgrade,
  performPromote,
  performSkillMastery,
  performSkillRankUp,
  performTrustGift,
  promoteOperator,
  resolveOperatorSkill,
} from '../data/progression';
import type { GameSaveData } from '../data/saveStore';
import { formatSkillDescription } from '../data/skillDescription';
import type { GrowthCostSpec, OperatorDef, OperatorGrowthState } from '../data/types';
import { AttackRangeGrid } from './AttackRangeGrid';
import { MaterialIconBadge } from './MaterialIconBadge';
import { OperatorAvatar } from './OperatorAvatar';
import {
  TrickcalBiscuitButton,
  TrickcalJournalCard,
  TrickcalMacaronButton,
  TrickcalRibbonTab,
} from './TrickcalUiPrimitives';

interface BaseGrowthModalProps {
  isOpen: boolean;
  onClose: () => void;
  operator: OperatorDef;
  growth: OperatorGrowthState;
  saveData: GameSaveData;
  onApplySave: (nextSave: GameSaveData) => void;
  onOpenWarehouse?: () => void;
}

function useModalEscape(isOpen: boolean, onClose: () => void) {
  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc, { capture: true });
    return () => window.removeEventListener('keydown', handleEsc, { capture: true });
  }, [isOpen, onClose]);
}

function GrowthCostGrid({
  title,
  subtitle,
  cost,
  saveData,
}: {
  title: string;
  subtitle?: string;
  cost: GrowthCostSpec;
  saveData: GameSaveData;
}) {
  const entries: { id: string; need: number; have: number }[] = [];
  if ((cost.tokens ?? 0) > 0) {
    entries.push({
      id: 'progression-token',
      need: cost.tokens ?? 0,
      have: saveData.progressionTokens ?? 0,
    });
  }
  for (const [matId, need] of Object.entries(cost.materials)) {
    entries.push({
      id: matId,
      need,
      have: saveData.materialInventory[matId] ?? 0,
    });
  }
  if (entries.length === 0) return null;

  return (
    <div className="trickcal-stat-ledger space-y-2 overflow-hidden p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-[#E2C7A8] pb-1.5">
        <span className="text-xs font-black text-[#553328]">{title}</span>
        {subtitle && <span className="text-[10px] font-bold text-[#8C6D56]">{subtitle}</span>}
      </div>
      <div className="grid grid-cols-1 gap-x-2 sm:grid-cols-2">
        {entries.map((entry) => {
          const mat = getMaterial(entry.id);
          const ok = entry.have >= entry.need;
          return (
            <div
              key={entry.id}
              className="trickcal-stat-cell flex items-center justify-between gap-2 rounded-lg transition"
              style={!ok ? { backgroundColor: 'rgba(255, 241, 242, 0.9)' } : undefined}
            >
              <div className="flex min-w-0 items-center gap-2">
                <MaterialIconBadge materialId={entry.id} sizeClass="h-8 w-8" />
                <div className="min-w-0">
                  <div className="truncate text-[11px] font-black text-[#553328]">
                    {mat?.name ?? entry.id}
                  </div>
                  {mat?.category === 'monster_drop' && (
                    <div className="text-[9px] font-bold text-[#9A5B25]">讨伐掉落素材</div>
                  )}
                </div>
              </div>
              <div className="shrink-0 text-right">
                <div
                  className={`tabular-nums text-xs font-black ${
                    ok ? 'text-[#059669]' : 'text-[#E11D48]'
                  }`}
                >
                  {entry.have} / {entry.need}
                </div>
                <div className="text-[9px] font-bold text-[#8C6D56]">持有 / 消耗</div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ModalShell({
  label,
  onClose,
  maxWidth = 'max-w-lg',
  children,
}: {
  label: string;
  onClose: () => void;
  maxWidth?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#3B261A]/50 p-4 backdrop-blur-xs"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <TrickcalJournalCard
        washi="both"
        berryCorner
        className={`animate-dessert-pop flex max-h-[88vh] w-full ${maxWidth} flex-col`}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label={label}
          className="relative z-10 flex min-h-0 flex-1 flex-col"
        >
          {children}
        </div>
      </TrickcalJournalCard>
    </div>
  );
}

/* ─────────────────────────── Level & Elite Promotion Modal ─────────────────────────── */

export function OperatorLevelModal(props: BaseGrowthModalProps) {
  if (!props.isOpen) return null;
  return <OperatorLevelModalContent {...props} />;
}

function OperatorLevelModalContent({
  onClose,
  operator,
  growth,
  saveData,
  onApplySave,
  onOpenWarehouse,
}: Omit<BaseGrowthModalProps, 'isOpen'>) {
  useModalEscape(true, onClose);
  const [notice, setNotice] = useState<string | null>(null);

  const eliteMax = operator.eliteMax ?? 2;
  const levelCap = getLevelCap(operator, growth.elite);
  const atLevelCap = growth.level >= levelCap;
  const canPromotePhase = atLevelCap && growth.elite < eliteMax;
  const atMaxEverything = atLevelCap && growth.elite >= eliteMax;

  const affordable = useMemo(
    () => getMaxAffordableLevelDelta(saveData, operator, growth),
    [saveData, operator, growth],
  );
  const [requestedDelta, setRequestedDelta] = useState(1);

  const effectiveDelta =
    affordable.maxDelta === 0 ? 0 : Math.min(Math.max(1, requestedDelta), affordable.maxDelta);

  const previewTargetGrowth = useMemo(() => {
    if (canPromotePhase) {
      return promoteOperator(operator, growth) ?? growth;
    }
    if (effectiveDelta > 0) {
      return levelUpOperator(operator, growth, effectiveDelta) ?? growth;
    }
    return growth;
  }, [canPromotePhase, effectiveDelta, operator, growth]);

  const currentStats = useMemo(
    () => computeOperatorStats(operator, buildGrowthModifiers(operator, growth)),
    [operator, growth],
  );
  const targetStats = useMemo(
    () => computeOperatorStats(operator, buildGrowthModifiers(operator, previewTargetGrowth)),
    [operator, previewTargetGrowth],
  );

  const promoCost = getPromoteGrowthCost(growth, operator);
  const canPromoAfford = canAffordGrowthCost(saveData, promoCost);
  const levelCost = getLevelUpGrowthCost(growth, Math.max(1, effectiveDelta));
  const expMat = getMaterial(affordable.materialId);

  const nextElite = (growth.elite + 1) as 1 | 2;
  const nextEliteCap =
    nextElite <= eliteMax ? getLevelCap(operator, nextElite) : levelCap;

  const statCompareRows = [
    { label: '生命上限', cur: currentStats.maxHp.final, next: targetStats.maxHp.final },
    {
      label: operator.damageType === 'heal' ? '基础治疗' : '攻击力',
      cur: currentStats.atk.final,
      next: targetStats.atk.final,
    },
    { label: '物理防御', cur: currentStats.def.final, next: targetStats.def.final },
    { label: '法术抗性', cur: currentStats.res.final, next: targetStats.res.final, suffix: '%' },
  ];

  const handleConfirmLevelUp = (delta: number) => {
    soundManager.playUiClick();
    const res = performLevelUp(saveData, operator, delta);
    if (!res.ok) {
      setNotice(res.reason);
      return;
    }
    onApplySave(res.nextSave);
    setNotice(`${operator.name} 已提升至 Lv.${growth.level + delta}！`);
    setRequestedDelta(1);
  };

  const handleConfirmPromote = () => {
    soundManager.playUiClick();
    const res = performPromote(saveData, operator);
    if (!res.ok) {
      setNotice(res.reason);
      return;
    }
    onApplySave(res.nextSave);
    setNotice(`${operator.name} 正式晋升至精英 ${growth.elite + 1}！`);
    setRequestedDelta(1);
  };

  return (
    <ModalShell label={`${operator.name} 等级与精英晋升`} onClose={onClose}>
      {/* Header */}
      <div className="mx-3 mt-3 flex items-center justify-between gap-3 rounded-t-[15px] border-b-2 border-dashed border-[#D8B48A]/80 bg-gradient-to-r from-[#FFF7EA]/90 via-[#FFEFD6]/90 to-[#FFF7EA]/90 px-3.5 py-3">
        <div className="flex items-center gap-3">
          <OperatorAvatar visual={operator.visual} name={operator.name} size={48} />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-black text-[#553328]">{operator.name}</h2>
              <span className="rounded-full border border-[#D4B08E]/80 bg-[#FEF08A] px-2.5 py-0.5 text-[10px] font-black text-[#553328]">
                精{growth.elite} · Lv.{growth.level}/{levelCap}
              </span>
            </div>
            <p className="text-[11px] font-bold text-[#7B523F]">
              {canPromotePhase
                ? `已达成当前等级上限，可晋升至精英 ${nextElite} 阶段`
                : atMaxEverything
                  ? '已达当前干员养成极限'
                  : '支持逐级提升、滑块自由拉升及升至资源/上限允许最大值'}
            </p>
          </div>
        </div>
        <TrickcalMacaronButton
          tone="cream"
          size="sm"
          aria-label="关闭"
          onClick={() => {
            soundManager.playUiClick();
            onClose();
          }}
        >
          <X className="h-4 w-4" />
        </TrickcalMacaronButton>
      </div>

      {/* Body */}
      <div className="dessert-scroll-subtle min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
        {notice && (
          <div className="rounded-2xl border-[1.5px] border-[#D4B08E] bg-[#FEF9C3] px-3.5 py-2 text-xs font-black text-[#553328]">
            {notice}
          </div>
        )}

        {atMaxEverything ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl border-[1.5px] border-[#C8A07A] bg-gradient-to-br from-[#FEF9C3] to-[#FFFBEB] px-6 py-8 text-center shadow-[0_4px_12px_rgba(166,123,91,0.14)]">
            <Crown className="h-10 w-10 text-[#D97706]" />
            <div className="text-base font-black text-[#553328]">
              已达最高精英阶段与等级上限（精{growth.elite} Lv.{growth.level}）
            </div>
            <p className="text-xs font-semibold text-[#7B523F]">
              可继续在主档案界面精进技能、专精与专属模组，或赠送信赖点心。
            </p>
          </div>
        ) : canPromotePhase ? (
          /* ── Elite Promotion View ── */
          <div className="space-y-4">
            <div className="rounded-2xl border-2 border-dashed border-[#E59856] bg-gradient-to-br from-[#FFFBEB]/90 to-[#FDEBD2]/55 p-3.5">
              <div className="mb-2 flex items-center justify-between border-b border-dashed border-[#E6CDB2] pb-2">
                <span className="flex items-center gap-1.5 text-xs font-black text-[#92400E]">
                  <Crown className="h-4 w-4 text-[#D97706]" />
                  精英化突破预览
                </span>
                <span className="rounded-full border border-[#D4B08E]/80 bg-[#FEF08A] px-2.5 py-0.5 text-[10px] font-black text-[#553328]">
                  精{growth.elite} Lv.{growth.level} → 精{nextElite} Lv.1
                </span>
              </div>

              <div className="divide-y divide-dashed divide-[#E2C7A8]/80 text-xs font-bold text-[#553328]">
                <div className="flex items-center gap-2 py-1.5">
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#D97706]" />
                  <span>等级上限解锁：Lv.{levelCap} → Lv.{nextEliteCap}</span>
                </div>
                <div className="flex items-center gap-2 py-1.5">
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#D97706]" />
                  <span>
                    解锁第 {nextElite + 1} 技能槽：
                    {operator.skills[nextElite]?.name ?? '高阶技能占位槽'}
                  </span>
                </div>
                {nextElite === 2 && (
                  <div className="flex items-center gap-2 py-1.5">
                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#7E22CE]" />
                    <span>解锁精二动态立绘、双技能同时装配、技能专精与干员专属模组</span>
                  </div>
                )}
                {(() => {
                  const curRange = resolveOperatorRange(operator, growth.elite);
                  const nextRange = resolveOperatorRange(operator, nextElite);
                  if (areRangeTilesEqual(curRange, nextRange)) return null;
                  return (
                    <div className="py-2">
                      <div className="mb-1.5 flex items-center gap-2">
                        <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#D97706]" />
                        <span>{operator.damageType === 'heal' ? '治疗范围扩大' : '攻击范围扩大'}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <AttackRangeGrid range={curRange} />
                        <ArrowRight className="h-4 w-4 text-[#D97706]" />
                        <AttackRangeGrid range={nextRange} />
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>

            {promoCost && (
              <GrowthCostGrid
                title={`精英 ${nextElite} 突破所需（三元配方）`}
                subtitle="精英徽章 + 怪物讨伐掉落 + 甜点代币"
                cost={promoCost}
                saveData={saveData}
              />
            )}
          </div>
        ) : (
          /* ── Multi-level Slider & Stepper View ── */
          <div className="space-y-4">
            <div className="rounded-2xl border-[1.5px] border-[#D4B08E]/85 bg-[#FFFDF9]/95 p-4 shadow-[0_3px_10px_rgba(166,123,91,0.12)]">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-bold text-[#8C6D56]">目标等级预览</div>
                  <div className="flex items-baseline gap-2">
                    <span className="tabular-nums text-2xl font-black text-[#553328]">
                      Lv.{growth.level}
                    </span>
                    <ArrowRight className="h-4 w-4 text-[#D97706]" />
                    <span className="tabular-nums text-2xl font-black text-[#059669]">
                      Lv.{growth.level + effectiveDelta}
                    </span>
                    <span className="tabular-nums text-xs font-bold text-[#8C6D56]">
                      / {levelCap}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <TrickcalMacaronButton
                    tone="cream"
                    size="sm"
                    disabled={effectiveDelta <= 1}
                    onClick={() => {
                      soundManager.playUiClick();
                      setRequestedDelta((d) => Math.max(1, d - 1));
                    }}
                    title="减少 1 级"
                    aria-label="减少 1 级"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </TrickcalMacaronButton>
                  <TrickcalMacaronButton
                    tone="cream"
                    size="sm"
                    disabled={effectiveDelta >= affordable.maxDelta}
                    onClick={() => {
                      soundManager.playUiClick();
                      setRequestedDelta((d) => Math.min(affordable.maxDelta, d + 1));
                    }}
                    title="增加 1 级"
                    aria-label="增加 1 级"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </TrickcalMacaronButton>
                  <TrickcalRibbonTab
                    tone="caramel"
                    active={affordable.maxDelta > 0 && effectiveDelta === affordable.maxDelta}
                    disabled={affordable.maxDelta <= 0}
                    onClick={() => {
                      soundManager.playUiClick();
                      setRequestedDelta(affordable.maxDelta);
                    }}
                  >
                    最大允许 (Lv.{affordable.targetLevel})
                  </TrickcalRibbonTab>
                </div>
              </div>

              <div className="space-y-1.5 border-t border-dashed border-[#E6CDB2] pt-2.5">
                <input
                  type="range"
                  aria-label="升级等级滑块"
                  min={affordable.maxDelta > 0 ? 1 : 0}
                  max={Math.max(1, affordable.maxDelta)}
                  disabled={affordable.maxDelta <= 0}
                  value={effectiveDelta}
                  onChange={(e) => setRequestedDelta(Number(e.target.value))}
                  className="w-full cursor-pointer accent-[#D97706] disabled:cursor-not-allowed"
                />
                <div className="flex items-center justify-between text-[10px] font-bold text-[#8C6D56]">
                  <span>本次提升：+{effectiveDelta} 级</span>
                  <span>
                    {affordable.maxDelta < levelCap - growth.level
                      ? affordable.maxByTokens < affordable.owned && affordable.maxByTokens < levelCap - growth.level
                        ? `受持有甜点代币限制，当前最多升至 Lv.${affordable.targetLevel}`
                        : `受持有${expMat?.name ?? '经验糖'}限制，当前最多升至 Lv.${affordable.targetLevel}`
                      : `可升至本阶段上限 Lv.${levelCap}`}
                  </span>
                </div>
              </div>
            </div>

            <GrowthCostGrid
              title="本次升级消耗"
              subtitle={`每级 ${affordable.tokenPerLevel} 甜点代币 + 1 ${expMat?.name ?? '经验糖'}`}
              cost={levelCost}
              saveData={saveData}
            />
          </div>
        )}

        {/* Attribute Delta Preview */}
        {!atMaxEverything && (
          <div className="trickcal-stat-ledger grid grid-cols-2 overflow-hidden sm:grid-cols-4">
            {statCompareRows.map((row) => {
              const changed = row.next !== row.cur;
              const suf = row.suffix ?? '';
              return (
                <div
                  key={row.label}
                  className="trickcal-stat-cell"
                  style={changed ? { backgroundColor: 'rgba(236, 253, 245, 0.78)' } : undefined}
                >
                  <div className="text-[10px] font-bold text-[#8C6D56]">{row.label}</div>
                  <div className="tabular-nums mt-0.5 flex items-baseline gap-1 text-xs font-black">
                    <span className="text-[#553328]">{row.cur}{suf}</span>
                    {changed && (
                      <>
                        <span className="text-[#059669]">→</span>
                        <span className="text-sm text-[#059669]">{row.next}{suf}</span>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-dashed border-[#D8B48A]/80 px-5 pt-3 pb-4 pr-9">
        {onOpenWarehouse ? (
          <TrickcalBiscuitButton
            tone="cream"
            size="sm"
            pill
            onClick={() => {
              soundManager.playUiClick();
              onClose();
              onOpenWarehouse();
            }}
          >
            打开背包仓库
          </TrickcalBiscuitButton>
        ) : (
          <span />
        )}

        <div className="flex flex-wrap items-center gap-2">
          {!atMaxEverything && !canPromotePhase && (
            <>
              <TrickcalBiscuitButton
                tone="mint"
                size="sm"
                pill
                disabled={affordable.maxDelta < 1}
                onClick={() => handleConfirmLevelUp(1)}
              >
                逐级 +1 级
              </TrickcalBiscuitButton>
              <TrickcalBiscuitButton
                tone="caramel"
                size="md"
                pill
                shine
                disabled={effectiveDelta <= 0 || affordable.maxDelta < effectiveDelta}
                onClick={() => handleConfirmLevelUp(effectiveDelta)}
              >
                <ArrowUpCircle className="h-4 w-4" />
                <span>确认升至 Lv.{growth.level + effectiveDelta}</span>
              </TrickcalBiscuitButton>
            </>
          )}

          {canPromotePhase && (
            <TrickcalBiscuitButton
              tone="caramel"
              size="md"
              pill
              shine
              disabled={!canPromoAfford}
              onClick={handleConfirmPromote}
            >
              确认晋升精{nextElite}
            </TrickcalBiscuitButton>
          )}
        </div>
      </div>
    </ModalShell>
  );
}

/* ─────────────────────────── Trust Gift Modal ─────────────────────────── */

export function OperatorTrustModal(props: BaseGrowthModalProps) {
  if (!props.isOpen) return null;
  return <OperatorTrustModalContent {...props} />;
}

function OperatorTrustModalContent({
  onClose,
  operator,
  growth,
  saveData,
  onApplySave,
}: Omit<BaseGrowthModalProps, 'isOpen' | 'onOpenWarehouse'>) {
  useModalEscape(true, onClose);
  const [notice, setNotice] = useState<string | null>(null);

  const trustPct = Math.round((growth.trust / MAX_TRUST) * 100);
  const bonusPct = ((growth.trust / MAX_TRUST) * 6).toFixed(1);

  const sendGift = (materialId: string, qty: number) => {
    soundManager.playUiClick();
    const res = performTrustGift(saveData, operator, materialId, qty);
    if (!res.ok) {
      setNotice(res.reason);
      return;
    }
    onApplySave(res.nextSave);
    const nextTrust = res.nextSave.operatorGrowth[operator.id]?.trust ?? growth.trust;
    setNotice(`${operator.name} 信赖提升至 ${nextTrust}/${MAX_TRUST}！`);
  };

  return (
    <ModalShell label={`${operator.name} 信赖赠礼`} onClose={onClose} maxWidth="max-w-md">
      <div className="mx-3 mt-3 flex items-center justify-between gap-3 rounded-t-[15px] border-b-2 border-dashed border-[#D8B48A]/80 bg-gradient-to-r from-[#FFF1F2]/90 via-[#FFF7EA]/90 to-[#FFF1F2]/90 px-3.5 py-3">
        <div className="flex items-center gap-3">
          <OperatorAvatar visual={operator.visual} name={operator.name} size={46} />
          <div>
            <h2 className="text-base font-black text-[#553328]">{operator.name} · 信赖好感</h2>
            <p className="text-[11px] font-bold text-[#9D174D]">
              当前信赖 {growth.trust}/{MAX_TRUST} · 生命与攻击 +{bonusPct}%
            </p>
          </div>
        </div>
        <TrickcalMacaronButton
          tone="cream"
          size="sm"
          aria-label="关闭"
          onClick={() => {
            soundManager.playUiClick();
            onClose();
          }}
        >
          <X className="h-4 w-4" />
        </TrickcalMacaronButton>
      </div>

      <div className="dessert-scroll-subtle min-h-0 flex-1 space-y-3.5 overflow-y-auto px-5 pt-4 pb-9">
        {notice && (
          <div className="rounded-2xl border-[1.5px] border-[#E295A8]/80 bg-[#FDF2F8] px-3 py-2 text-xs font-black text-[#9D174D]">
            {notice}
          </div>
        )}

        <div className="rounded-2xl border-2 border-dashed border-[#F9A8B8] bg-[#FFFDF9]/90 p-3.5">
          <div className="mb-1.5 flex items-center justify-between text-xs font-black text-[#9D174D]">
            <span className="flex items-center gap-1.5">
              <Heart className="h-3.5 w-3.5 fill-[#FB7185] text-[#E11D48]" />
              信赖进度 ({trustPct}%)
            </span>
            <span className="tabular-nums">
              {growth.trust} / {MAX_TRUST}
            </span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full border border-[#E295A8]/75 bg-[#FCE7F3]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#FB7185] to-[#EC4899] transition-all duration-300"
              style={{ width: `${trustPct}%` }}
            />
          </div>
          <p className="mt-1.5 text-[10px] font-semibold text-[#8C6D56]">
            满 200 信赖最高可提供 +6.0% 生命上限与攻击力常驻加成。
          </p>
        </div>

        <div className="trickcal-stat-ledger overflow-hidden">
          {(
            [
              { id: 'trust-gift', label: '心意点心', gain: 10 },
              { id: 'trust-gift-deluxe', label: '精选点心礼盒', gain: 30 },
            ] as const
          ).map((gift) => {
            const mat = getMaterial(gift.id);
            const have = saveData.materialInventory[gift.id] ?? 0;
            const remainingTrust = Math.max(0, MAX_TRUST - growth.trust);
            const neededForCap = Math.min(have, Math.ceil(remainingTrust / gift.gain));
            return (
              <div
                key={gift.id}
                className="trickcal-stat-cell flex items-center justify-between gap-3 p-3"
              >
                <div className="flex items-center gap-2.5">
                  <img
                    src={UI_MATERIAL_ICONS[gift.id] ?? mat?.iconUrl ?? ''}
                    alt={gift.label}
                    className="h-11 w-11 object-contain"
                    draggable={false}
                  />
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-black text-[#553328]">{gift.label}</span>
                      <span className="rounded-full border border-[#E295A8]/70 bg-[#FCE7F3] px-1.5 py-0.5 text-[9px] font-black text-[#9D174D]">
                        +{gift.gain}
                      </span>
                    </div>
                    <div className="tabular-nums text-[10px] font-bold text-[#8C6D56]">
                      背包持有：{have}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <TrickcalBiscuitButton
                    tone="berry"
                    size="xs"
                    pill
                    shine
                    disabled={have < 1 || growth.trust >= MAX_TRUST}
                    onClick={() => sendGift(gift.id, 1)}
                  >
                    <Gift className="h-3 w-3" />
                    <span>×1</span>
                  </TrickcalBiscuitButton>
                  <TrickcalBiscuitButton
                    tone="berry"
                    size="xs"
                    pill
                    shine
                    disabled={neededForCap <= 1 || growth.trust >= MAX_TRUST}
                    onClick={() => sendGift(gift.id, Math.min(5, neededForCap))}
                  >
                    ×{Math.max(1, Math.min(5, neededForCap))}
                  </TrickcalBiscuitButton>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ModalShell>
  );
}

/* ─────────────────────────── Module Showcase Modal ─────────────────────────── */

export function OperatorModuleModal(props: BaseGrowthModalProps) {
  if (!props.isOpen) return null;
  return <OperatorModuleModalContent {...props} />;
}

const MODULE_STAT_ROWS = [
  { key: 'atk', label: '攻击力' },
  { key: 'def', label: '防御力' },
  { key: 'maxHp', label: '生命上限' },
  { key: 'aspd', label: '攻击速度' },
  { key: 'blockCount', label: '阻挡数' },
  { key: 'cost', label: '部署费用' },
] as const;

function OperatorModuleModalContent({
  onClose,
  operator,
  growth,
  saveData,
  onApplySave,
}: Omit<BaseGrowthModalProps, 'isOpen' | 'onOpenWarehouse'>) {
  useModalEscape(true, onClose);
  const [notice, setNotice] = useState<string | null>(null);

  const isE2 = growth.elite === 2;
  const branches = useMemo(() => getModulesForOperator(operator.id), [operator.id]);
  const module = useMemo(() => resolveSelectedModule(operator.id, growth), [operator.id, growth]);
  const isActive = growth.moduleLevel >= 1;
  const canSwitchBranch = branches.length > 1 && isActive && isE2;

  const modCost = getModuleGrowthCost(growth.moduleLevel, operator);
  const canUpgrade = isE2 && growth.moduleLevel < 3 && canAffordGrowthCost(saveData, modCost);

  const currentStats = useMemo(
    () => computeOperatorStats(operator, buildGrowthModifiers(operator, growth)),
    [operator, growth],
  );
  const previewGrowth = useMemo<OperatorGrowthState | null>(
    () =>
      growth.moduleLevel >= 3
        ? null
        : { ...growth, moduleLevel: growth.moduleLevel + 1, moduleId: module?.id ?? growth.moduleId },
    [growth, module],
  );
  const nextStats = useMemo(
    () =>
      previewGrowth ? computeOperatorStats(operator, buildGrowthModifiers(operator, previewGrowth)) : null,
    [operator, previewGrowth],
  );
  const changedStatRows = useMemo(
    () =>
      nextStats
        ? MODULE_STAT_ROWS.filter((row) => currentStats[row.key].final !== nextStats[row.key].final)
        : [],
    [currentStats, nextStats],
  );

  const handleUpgrade = () => {
    soundManager.playUiClick();
    const res = performModuleUpgrade(saveData, operator);
    if (!res.ok) {
      setNotice(res.reason);
      return;
    }
    onApplySave(res.nextSave);
    const nextLv = res.nextSave.operatorGrowth[operator.id]?.moduleLevel ?? growth.moduleLevel;
    setNotice(nextLv === 1 ? `${operator.name} 专属模组已成功激活！` : `模组已强化至 Stage ${nextLv}！`);
  };

  const handleSwitch = (moduleId: string) => {
    soundManager.playUiClick();
    const res = performModuleEquip(saveData, operator, moduleId);
    if (!res.ok) {
      setNotice(res.reason);
      return;
    }
    onApplySave(res.nextSave);
    const nextName = branches.find((entry) => entry.id === moduleId)?.name ?? moduleId;
    setNotice(`已切换模组分支：${nextName}（强化 Stage ${growth.moduleLevel} 保留）`);
  };

  return (
    <ModalShell label={`${operator.name} 专属模组`} onClose={onClose} maxWidth="max-w-2xl">
      <div className="mx-3 mt-3 flex items-center justify-between gap-3 rounded-t-[15px] border-b-2 border-dashed border-[#D8B48A]/80 bg-gradient-to-r from-[#F5F3FF]/90 via-[#FFF7EA]/90 to-[#F5F3FF]/90 px-3.5 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl border-[1.5px] border-[#C8A07A] bg-[#EDE9FE] text-[#5B21B6] shadow-[0_2px_8px_rgba(166,123,91,0.14)]">
            <Wrench className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-black text-[#553328]">
              {operator.name} · {module ? `模组「${module.name}」` : '专属厨具模组'}
            </h2>
            <p className="text-[11px] font-bold text-[#6D28D9]">
              {module
                ? `${module.code} · ${module.branch} · 强化 Stage ${growth.moduleLevel} / 3`
                : `强化 Stage ${growth.moduleLevel} / 3 · 每阶攻击 +2.5% 与防御 +2.5%`}
            </p>
          </div>
        </div>
        <TrickcalMacaronButton
          tone="cream"
          size="sm"
          aria-label="关闭"
          onClick={() => {
            soundManager.playUiClick();
            onClose();
          }}
        >
          <X className="h-4 w-4" />
        </TrickcalMacaronButton>
      </div>

      <div className="dessert-scroll-subtle min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
        {notice && (
          <div className="rounded-2xl border-[1.5px] border-[#AE95D9]/80 bg-[#F5F3FF] px-3.5 py-2 text-xs font-black text-[#5B21B6]">
            {notice}
          </div>
        )}

        {!isE2 && (
          <div className="flex items-center gap-2 rounded-2xl border-[1.5px] border-dashed border-[#D09A66] bg-[#FFF8EE]/90 px-3.5 py-2 text-[11px] font-bold text-[#7B523F]">
            <Lock className="h-3.5 w-3.5" />
            需先将干员晋升至精英二阶，才能开启专属模组工程。
          </div>
        )}

        {module && (
          <>
            {/* 分支选择：精英干员的双模组可自由切换（等级保留） */}
            {branches.length > 1 && (
              <div className="space-y-1.5">
                <div className="text-[10px] font-black tracking-wide text-[#8C6D56]">模组分支</div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {branches.map((branch) => {
                    const selected = branch.id === module.id;
                    return (
                      <TrickcalRibbonTab
                        key={branch.id}
                        tone="lavender"
                        active={selected}
                        disabled={!canSwitchBranch && !selected}
                        onClick={() => {
                          if (!selected && canSwitchBranch) handleSwitch(branch.id);
                        }}
                        className="w-full items-start rounded-2xl px-3 py-2 text-left [&>span:last-child]:min-w-0 [&>span:last-child]:flex-1"
                      >
                        <span className="flex items-center justify-between gap-1.5">
                          <span className="text-[10px] font-black text-[#6D28D9]">{branch.code}</span>
                          {selected && (
                            <span className="rounded-full bg-[#5B21B6] px-1.5 py-0.5 text-[9px] font-black text-white">
                              已装备
                            </span>
                          )}
                        </span>
                        <span className="mt-0.5 block text-xs font-black text-[#553328]">{branch.name}</span>
                        <span className="block text-[10px] font-semibold text-[#7B523F]">{branch.branch}</span>
                      </TrickcalRibbonTab>
                    );
                  })}
                </div>
                {branches.length > 1 && isE2 && !isActive && (
                  <p className="text-[10px] font-bold text-[#B07B3A]">激活 Stage 1 后即可在两条分支间自由切换。</p>
                )}
              </div>
            )}

            {/* 模组主卡 */}
            <div className="relative flex items-center gap-4 overflow-hidden rounded-2xl border-[1.5px] border-[#C8A07A] bg-gradient-to-br from-[#F5F3FF] via-[#FFFDF9] to-[#FEF3C7]/80 p-3.5 shadow-[0_4px_12px_rgba(166,123,91,0.14)]">
              <div className="relative flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#A78BFA] bg-white/95 shadow-inner">
                <img
                  src={isActive ? UI_MATERIAL_ICONS['module-block-refined'] : UI_MATERIAL_ICONS['module-block']}
                  alt="模组展示位"
                  className={`h-14 w-14 object-contain ${!isE2 ? 'opacity-45 grayscale' : ''}`}
                  draggable={false}
                />
                <span className="mt-1 rounded-full border border-[#AE95D9]/75 bg-[#EDE9FE] px-1.5 py-0.2 text-[9px] font-black text-[#5B21B6]">
                  {module.code}
                </span>
              </div>

              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-[#8B5CF6]/80 bg-[#5B21B6] px-2.5 py-0.5 text-[10px] font-black text-white">
                    {growth.moduleLevel === 0 ? '未激活' : `STAGE ${growth.moduleLevel}`}
                  </span>
                  <span className="rounded-full border border-[#D4B08E]/75 bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-black text-[#92400E]">
                    {module.branch}
                  </span>
                </div>
                <div className="text-sm font-black text-[#553328]">{module.name}</div>
                <p className="text-[11px] font-medium leading-relaxed text-[#6B4F3B]">{module.summary}</p>
                <p className="text-[10px] font-bold text-[#6D28D9]">呼应：{module.resonance}</p>
              </div>
            </div>

            {/* 三阶阶梯 */}
            <div className="trickcal-stat-ledger divide-y divide-dashed divide-[#D09A66]/65 overflow-hidden">
              {module.stages.map((stage) => {
                const unlocked = growth.moduleLevel >= stage.level;
                const isNext = growth.moduleLevel + 1 === stage.level;
                const { statLines, effectLines } = describeModuleStage(stage, operator.skills);
                return (
                  <div
                    key={stage.level}
                    className={`px-3.5 py-2.5 ${
                      unlocked
                        ? 'bg-[#F5F3FF]/85'
                        : isNext
                          ? 'bg-[#FFFDF9]/95'
                          : 'bg-[#FFFDF8]/50 opacity-70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                            unlocked
                              ? 'border border-[#8B5CF6]/70 bg-[#5B21B6] text-white'
                              : 'border border-[#C4B5FD] bg-[#EDE9FE] text-[#6D28D9]'
                          }`}
                        >
                          STAGE {stage.level}
                        </span>
                        <span className="text-xs font-black text-[#553328]">{stage.title}</span>
                      </div>
                      <span className={`text-[10px] font-black ${unlocked ? 'text-[#059669]' : isNext ? 'text-[#D97706]' : 'text-[#A1897A]'}`}>
                        {unlocked ? '已生效' : isNext ? '下一阶' : '未解锁'}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] font-medium leading-relaxed text-[#6B4F3B]">{stage.description}</p>
                    {(statLines.length > 0 || effectLines.length > 0) && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {statLines.map((line) => (
                          <span
                            key={line}
                            className="rounded-full border border-[#D4B08E]/70 bg-white/90 px-2 py-0.5 text-[10px] font-black text-[#553328]"
                          >
                            {line}
                          </span>
                        ))}
                        {effectLines.map((line) => (
                          <span
                            key={line}
                            className="rounded-full border border-[#D97706]/45 bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-bold text-[#92400E]"
                          >
                            {line}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* 被模组强化的技能 */}
            {isActive && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-black text-[#8C6D56]">技能改写：</span>
                {operator.skills.map((skill) => {
                  const enhanced = isSkillModuleEnhanced(module, skill.id, growth.moduleLevel);
                  return (
                    <span
                      key={skill.id}
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-black ${
                        enhanced
                          ? 'border-[#AE95D9]/80 bg-[#EDE9FE] text-[#5B21B6]'
                          : 'border-[#E2C7A8] bg-[#FFF8EE] font-bold text-[#8C6D56]'
                      }`}
                    >
                      {skill.name}
                      {enhanced ? ' · 已强化' : ''}
                    </span>
                  );
                })}
              </div>
            )}

            {/* 属性变化：只展示下一阶真正会变的属性，避免一片「—」 */}
            {nextStats && changedStatRows.length > 0 && (
              <div className="trickcal-stat-ledger grid grid-cols-2 overflow-hidden md:grid-cols-4">
                {changedStatRows.map((row) => {
                  const cur = currentStats[row.key].final;
                  const next = nextStats[row.key].final;
                  const delta = Math.round((next - cur) * 10) / 10;
                  return (
                    <div
                      key={row.key}
                      className="trickcal-stat-cell"
                      style={
                        delta > 0
                          ? { backgroundColor: 'rgba(236, 253, 245, 0.72)' }
                          : { backgroundColor: 'rgba(254, 243, 199, 0.65)' }
                      }
                    >
                      <div className="text-[10px] font-bold text-[#8C6D56]">{row.label}</div>
                      <div className="tabular-nums text-xs font-black text-[#553328]">
                        {cur} → <span className="text-[#059669]">{next}</span>
                      </div>
                      <div className={`text-[10px] font-black ${delta > 0 ? 'text-[#059669]' : 'text-[#D97706]'}`}>
                        {delta > 0 ? `+${delta}` : delta}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {!module && (
          <div className="trickcal-stat-ledger p-4 text-[11px] font-bold leading-relaxed text-[#6B4F3B]">
            该干员尚未实装专属模组，当前使用通用模组工程：每阶提升攻击与防御各 2.5%。
          </div>
        )}

        {growth.moduleLevel < 3 && (
          <GrowthCostGrid
            title={growth.moduleLevel === 0 ? '激活 Stage 1 模组所需' : `升级 Stage ${growth.moduleLevel + 1} 模组所需`}
            subtitle="模组方块 + 讨伐掉落 + 甜点代币"
            cost={modCost}
            saveData={saveData}
          />
        )}
      </div>

      <div className="flex flex-wrap justify-end gap-2 border-t-2 border-dashed border-[#D8B48A]/80 px-5 pt-3 pb-4 pr-9">
        <TrickcalBiscuitButton
          tone="cream"
          size="sm"
          pill
          onClick={() => {
            soundManager.playUiClick();
            onClose();
          }}
        >
          关闭
        </TrickcalBiscuitButton>
        {growth.moduleLevel < 3 && (
          <TrickcalBiscuitButton
            tone="lavender"
            size="md"
            pill
            shine
            disabled={!canUpgrade}
            onClick={handleUpgrade}
          >
            {!isE2
              ? '需先晋升精二'
              : growth.moduleLevel === 0
                ? '激活专属模组'
                : `升级模组至 Stage ${growth.moduleLevel + 1}`}
          </TrickcalBiscuitButton>
        )}
      </div>
    </ModalShell>
  );
}


/* ─────────────────────────── Skill Upgrade & Mastery Preview Modal ─────────────────────────── */

export interface OperatorSkillUpgradeModalProps extends BaseGrowthModalProps {
  skillIndex: number;
}

export function OperatorSkillUpgradeModal({ isOpen, ...rest }: OperatorSkillUpgradeModalProps) {
  if (!isOpen) return null;
  return <OperatorSkillUpgradeModalContent {...rest} />;
}

interface SkillDiffRow {
  label: string;
  cur: string;
  next: string;
  changed: boolean;
}

function OperatorSkillUpgradeModalContent({
  onClose,
  operator,
  growth,
  skillIndex,
  saveData,
  onApplySave,
  onOpenWarehouse,
}: Omit<OperatorSkillUpgradeModalProps, 'isOpen'>) {
  useModalEscape(true, onClose);
  const [notice, setNotice] = useState<string | null>(null);

  const skill = resolveOperatorSkill(operator, growth, skillIndex);
  if (!skill) return null;

  const rank = growth.skillLevels[skillIndex] ?? 1;
  const mastery = growth.masteries[skillIndex] ?? 0;
  const isMasteryPhase = rank >= 7;
  const isMaxed = isMasteryPhase && mastery >= 3;

  const curScaled = skill;
  const nextRank = isMasteryPhase ? rank : Math.min(7, rank + 1);
  const nextMastery = isMasteryPhase ? Math.min(3, mastery + 1) : mastery;
  const nextScaled = isMaxed
    ? curScaled
    : resolveOperatorSkill(operator, growth, skillIndex, nextRank, nextMastery) ?? curScaled;

  const skillCost = isMasteryPhase
    ? getMasteryGrowthCost(mastery, operator)
    : getSkillRankGrowthCost(rank, operator);
  const canConfirm =
    !isMaxed && canAffordGrowthCost(saveData, skillCost) && (!isMasteryPhase || growth.elite >= 2);

  const diffRows: SkillDiffRow[] = [
    {
      label: '技力消耗 (Max SP)',
      cur: `${curScaled.maxSp}`,
      next: `${nextScaled.maxSp}`,
      changed: curScaled.maxSp !== nextScaled.maxSp,
    },
    {
      label: '初始技力 (Init SP)',
      cur: `${curScaled.initSp}`,
      next: `${nextScaled.initSp}`,
      changed: curScaled.initSp !== nextScaled.initSp,
    },
  ];

  const atkCur = curScaled.effects.atkMultiplier ?? curScaled.effects.selfBuff?.effects.atkMultiplier;
  const atkNext = nextScaled.effects.atkMultiplier ?? nextScaled.effects.selfBuff?.effects.atkMultiplier;
  if (atkCur && atkCur > 1 && atkNext) {
    diffRows.push({
      label: operator.damageType === 'heal' ? '治疗倍率' : '攻击力倍率',
      cur: `${Math.round(atkCur * 100)}%`,
      next: `${Math.round(atkNext * 100)}%`,
      changed: atkCur !== atkNext,
    });
  }

  const defCur = curScaled.effects.defMultiplier ?? curScaled.effects.selfBuff?.effects.defMultiplier;
  const defNext = nextScaled.effects.defMultiplier ?? nextScaled.effects.selfBuff?.effects.defMultiplier;
  if (defCur && defCur > 1 && defNext) {
    diffRows.push({
      label: '防御加成倍率',
      cur: `${Math.round(defCur * 100)}%`,
      next: `${Math.round(defNext * 100)}%`,
      changed: defCur !== defNext,
    });
  }

  const aspdCur = curScaled.effects.aspdBonus ?? curScaled.effects.selfBuff?.effects.aspdBonus;
  const aspdNext = nextScaled.effects.aspdBonus ?? nextScaled.effects.selfBuff?.effects.aspdBonus;
  if (aspdCur && aspdNext) {
    diffRows.push({
      label: '攻速提升',
      cur: `+${aspdCur}`,
      next: `+${aspdNext}`,
      changed: aspdCur !== aspdNext,
    });
  }

  const dpCur = curScaled.effects.instantCostGain;
  const dpNext = nextScaled.effects.instantCostGain;
  if (dpCur && dpNext) {
    diffRows.push({
      label: '回复部署费用',
      cur: `+${dpCur}`,
      next: `+${dpNext}`,
      changed: dpCur !== dpNext,
    });
  }

  const shieldCur = curScaled.effects.instantShield ?? curScaled.effects.selfBuff?.effects.shieldAmount;
  const shieldNext = nextScaled.effects.instantShield ?? nextScaled.effects.selfBuff?.effects.shieldAmount;
  if (shieldCur && shieldNext) {
    diffRows.push({
      label: '白盾吸收量',
      cur: `${shieldCur}`,
      next: `${shieldNext}`,
      changed: shieldCur !== shieldNext,
    });
  }

  const hotCur = curScaled.effects.selfBuff?.effects.hotPerSec;
  const hotNext = nextScaled.effects.selfBuff?.effects.hotPerSec;
  if (hotCur && hotNext) {
    diffRows.push({
      label: '持续每秒回复',
      cur: `${hotCur}/s`,
      next: `${hotNext}/s`,
      changed: hotCur !== hotNext,
    });
  }

  const dotCur = curScaled.effects.onHitBuff?.effects.dotPerSec;
  const dotNext = nextScaled.effects.onHitBuff?.effects.dotPerSec;
  if (dotCur && dotNext) {
    diffRows.push({
      label: '持续灼烧真伤',
      cur: `${dotCur}/s`,
      next: `${dotNext}/s`,
      changed: dotCur !== dotNext,
    });
  }

  const handleConfirm = () => {
    soundManager.playUiClick();
    const res = isMasteryPhase
      ? performSkillMastery(saveData, operator, skillIndex)
      : performSkillRankUp(saveData, operator, skillIndex);
    if (!res.ok) {
      setNotice(res.reason);
      return;
    }
    onApplySave(res.nextSave);
    setNotice(
      isMasteryPhase
        ? `${skill.name} 已专精至 Mastery ${mastery + 1}！`
        : `${skill.name} 已升级至 Lv.${rank + 1}！`,
    );
  };

  return (
    <ModalShell label={`${skill.name} 升级预览`} onClose={onClose} maxWidth="max-w-lg">
      <div className="mx-3 mt-3 flex items-center justify-between gap-3 rounded-t-[15px] border-b-2 border-dashed border-[#D8B48A]/80 bg-gradient-to-r from-[#EFF6FF]/90 via-[#FFF7EA]/90 to-[#EDE9FE]/90 px-3.5 py-3">
        <div className="flex items-center gap-3">
          {skill.iconUrl ? (
            <img
              src={skill.iconUrl}
              alt={skill.name}
              className="h-12 w-12 shrink-0 rounded-2xl border-[1.5px] border-[#C8A07A] object-cover shadow-[0_2px_8px_rgba(166,123,91,0.16)]"
              draggable={false}
            />
          ) : (
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-[1.5px] bg-white shadow-[0_2px_8px_rgba(166,123,91,0.14)]"
              style={{ borderColor: skill.accentColor }}
            >
              <Swords className="h-5 w-5" style={{ color: skill.accentColor }} />
            </div>
          )}
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-black text-[#553328]">{skill.name}</h2>
              <span className="rounded-full border border-[#D4B08E]/80 bg-[#FEF08A] px-2.5 py-0.5 text-[10px] font-black text-[#553328]">
                S{skillIndex + 1} · Lv.{rank}
                {mastery > 0 ? ` 专精 ${mastery}` : ''}
              </span>
            </div>
            <p className="text-[11px] font-bold text-[#6B4F3B]">
              {SP_TYPE_LABELS[skill.spType]} · {TRIGGER_LABELS[skill.triggerType]}
              {skill.isPermanent ? ' · 永续' : skill.duration > 0 ? ` · 持续 ${skill.duration}s` : ''}
            </p>
          </div>
        </div>
        <TrickcalMacaronButton
          tone="cream"
          size="sm"
          aria-label="关闭"
          onClick={() => {
            soundManager.playUiClick();
            onClose();
          }}
        >
          <X className="h-4 w-4" />
        </TrickcalMacaronButton>
      </div>

      <div className="dessert-scroll-subtle min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
        {notice && (
          <div className="rounded-2xl border-[1.5px] border-[#93C5FD] bg-[#EFF6FF] px-3.5 py-2 text-xs font-black text-[#1D4ED8]">
            {notice}
          </div>
        )}

        <p className="rounded-2xl border-[1.5px] border-dashed border-[#D8B48A] bg-[#FFFDF9]/85 p-3 text-xs font-medium leading-relaxed text-[#553328]">
          {formatSkillDescription(skill)}
        </p>

        {/* Upgrade Preview Transition Header */}
        <div className="flex items-center justify-between rounded-2xl border-[1.5px] border-dashed border-[#D8B48A] bg-[#FFF8EE]/90 px-4 py-2.5">
          <span className="text-xs font-black text-[#553328]">
            {isMaxed ? '当前技能等级' : isMasteryPhase ? '技能专精强化预览' : '技能等级提升预览'}
          </span>
          <div className="tabular-nums flex items-center gap-2 text-sm font-black">
            <span className="text-[#553328]">
              {isMasteryPhase ? `Lv.7 专${mastery}` : `Lv.${rank}`}
            </span>
            {!isMaxed && (
              <>
                <ArrowRight className="h-4 w-4 text-[#D97706]" />
                <span className="text-[#059669]">
                  {isMasteryPhase ? `Lv.7 专${nextMastery}` : `Lv.${nextRank}`}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Numeric Preview Diff Grid */}
        <div className="trickcal-stat-ledger grid grid-cols-2 overflow-hidden">
          {diffRows.map((row) => (
            <div
              key={row.label}
              className="trickcal-stat-cell"
              style={
                !isMaxed && row.changed
                  ? { backgroundColor: 'rgba(236, 253, 245, 0.78)' }
                  : undefined
              }
            >
              <div className="text-[10px] font-bold text-[#8C6D56]">{row.label}</div>
              <div className="tabular-nums mt-0.5 flex items-baseline gap-1.5 text-xs font-black">
                <span className="text-[#553328]">{row.cur}</span>
                {!isMaxed && row.changed && (
                  <>
                    <span className="text-[#059669]">→</span>
                    <span className="text-sm text-[#059669]">{row.next}</span>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Consumed Material */}
        {!isMaxed && (
          <GrowthCostGrid
            title={isMasteryPhase ? `专精 ${nextMastery} 消耗` : `技能 Lv.${nextRank} 消耗`}
            subtitle={
              isMasteryPhase && growth.elite < 2
                ? '需干员先晋升至精英二阶'
                : rank >= 4
                  ? '技能书 + 讨伐掉落 + 甜点代币'
                  : '技能书 + 甜点代币'
            }
            cost={skillCost}
            saveData={saveData}
          />
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-dashed border-[#D8B48A]/80 px-5 pt-3 pb-4 pr-9">
        {onOpenWarehouse ? (
          <TrickcalBiscuitButton
            tone="cream"
            size="sm"
            pill
            onClick={() => {
              soundManager.playUiClick();
              onClose();
              onOpenWarehouse();
            }}
          >
            打开背包仓库
          </TrickcalBiscuitButton>
        ) : (
          <span />
        )}
        <div className="flex flex-wrap items-center gap-2">
          <TrickcalBiscuitButton
            tone="cream"
            size="sm"
            pill
            onClick={() => {
              soundManager.playUiClick();
              onClose();
            }}
          >
            取消
          </TrickcalBiscuitButton>
          {!isMaxed && (
            <TrickcalBiscuitButton
              tone={isMasteryPhase ? 'lavender' : 'caramel'}
              size="md"
              pill
              shine
              disabled={!canConfirm}
              onClick={handleConfirm}
            >
              {isMasteryPhase
                ? growth.elite < 2
                  ? '专精需精二'
                  : `确认专精 ${nextMastery}`
                : `确认升至 Lv.${nextRank}`}
            </TrickcalBiscuitButton>
          )}
        </div>
      </div>
    </ModalShell>
  );
}
