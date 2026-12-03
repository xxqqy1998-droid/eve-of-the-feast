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
  getLevelCap,
  getMasteryMaterialCost,
  getMaxAffordableLevelDelta,
  getModuleMaterialCost,
  getPromoteMaterialCost,
  getSkillRankMaterialCost,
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
import type { OperatorDef, OperatorGrowthState } from '../data/types';
import { AttackRangeGrid } from './AttackRangeGrid';
import { OperatorAvatar } from './OperatorAvatar';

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
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className={`animate-dessert-pop flex max-h-[90vh] w-full ${maxWidth} flex-col overflow-hidden rounded-3xl border-3 border-[#E59856] bg-gradient-to-b from-[#FFFDF9] via-[#FFF8EE] to-[#FDF1E0] shadow-[0_24px_60px_rgba(74,55,40,0.34)]`}
      >
        {children}
      </div>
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

  const promoCost = getPromoteMaterialCost(growth);
  const promoEntry = promoCost ? Object.entries(promoCost)[0] : null;
  const promoMatId = promoEntry?.[0];
  const promoNeed = promoEntry?.[1] ?? 0;
  const promoHave = promoMatId ? (saveData.materialInventory[promoMatId] ?? 0) : 0;
  const promoMat = promoMatId ? getMaterial(promoMatId) : undefined;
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
      <div className="flex items-center justify-between gap-3 border-b border-[#EEDCC5] bg-gradient-to-r from-[#FFF7EA] via-[#FFEFD6] to-[#FFF7EA] px-5 py-4">
        <div className="flex items-center gap-3">
          <OperatorAvatar visual={operator.visual} name={operator.name} size={48} />
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-black text-[#4A3728]">{operator.name}</h2>
              <span className="rounded-lg bg-[#FEF08A] px-2 py-0.5 text-[10px] font-black text-[#854D0E]">
                精{growth.elite} · Lv.{growth.level}/{levelCap}
              </span>
            </div>
            <p className="text-[11px] font-bold text-[#8C6D56]">
              {canPromotePhase
                ? `已达成当前等级上限，可晋升至精英 ${nextElite} 阶段`
                : atMaxEverything
                  ? '已达当前干员养成极限'
                  : '支持逐级提升、滑块自由拉升及升至资源/上限允许最大值'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            soundManager.playUiClick();
            onClose();
          }}
          className="dessert-chip-pill flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 border-[#E6CDB2] bg-[#FFFDF9] text-[#785A43]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Body */}
      <div className="dessert-scroll-subtle space-y-4 overflow-y-auto p-5">
        {notice && (
          <div className="rounded-2xl border border-[#FCD34D] bg-[#FEF9C3] px-3.5 py-2 text-xs font-black text-[#854D0E]">
            {notice}
          </div>
        )}

        {atMaxEverything ? (
          <div className="flex flex-col items-center gap-2 rounded-3xl border-2 border-[#FCD34D] bg-gradient-to-br from-[#FEF9C3] to-[#FFFBEB] px-6 py-8 text-center">
            <Crown className="h-10 w-10 text-[#D97706]" />
            <div className="text-base font-black text-[#78350F]">
              已达最高精英阶段与等级上限（精{growth.elite} Lv.{growth.level}）
            </div>
            <p className="text-xs font-semibold text-[#92400E]">
              可继续在主档案界面精进技能、专精与专属模组，或赠送信赖点心。
            </p>
          </div>
        ) : canPromotePhase ? (
          /* ── Elite Promotion View ── */
          <div className="space-y-4">
            <div className="rounded-3xl border-2 border-[#F59E0B] bg-gradient-to-br from-[#FFFBEB] to-[#FDEBD2]/60 p-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-black text-[#92400E]">
                  <Crown className="h-4 w-4 text-[#D97706]" />
                  精英化突破预览
                </span>
                <span className="rounded-full bg-[#FEF08A] px-2.5 py-0.5 text-[10px] font-black text-[#854D0E]">
                  精{growth.elite} Lv.{growth.level} → 精{nextElite} Lv.1
                </span>
              </div>

              <div className="space-y-1.5 text-xs font-bold text-[#5C3D2E]">
                <div className="flex items-center gap-2 rounded-xl bg-white/80 px-3 py-1.5">
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#D97706]" />
                  <span>等级上限解锁：Lv.{levelCap} → Lv.{nextEliteCap}</span>
                </div>
                <div className="flex items-center gap-2 rounded-xl bg-white/80 px-3 py-1.5">
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#D97706]" />
                  <span>
                    解锁第 {nextElite + 1} 技能槽：
                    {operator.skills[nextElite]?.name ?? '高阶技能占位槽'}
                  </span>
                </div>
                {nextElite === 2 && (
                  <div className="flex items-center gap-2 rounded-xl bg-white/80 px-3 py-1.5">
                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#7E22CE]" />
                    <span>解锁精二动态立绘、双技能同时装配、技能专精与干员专属模组</span>
                  </div>
                )}
                {(() => {
                  const curRange = resolveOperatorRange(operator, growth.elite);
                  const nextRange = resolveOperatorRange(operator, nextElite);
                  if (areRangeTilesEqual(curRange, nextRange)) return null;
                  return (
                    <div className="rounded-xl bg-white/80 px-3 py-2">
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

            {promoMatId && (
              <div className="flex items-center justify-between rounded-2xl border-2 border-[#E6CDB2] bg-[#FFFDF9] p-3.5">
                <div className="flex items-center gap-3">
                  <img
                    src={UI_MATERIAL_ICONS[promoMatId] ?? promoMat?.iconUrl ?? ''}
                    alt={promoMat?.name ?? promoMatId}
                    className="h-11 w-11 object-contain"
                    draggable={false}
                  />
                  <div>
                    <div className="text-xs font-black text-[#4A3728]">
                      突破所需：{promoMat?.name ?? promoMatId}
                    </div>
                    <div className="text-[11px] font-semibold text-[#8C6D56]">
                      已满当前等级上限，升级入口已自动切换为精英突破
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div
                    className={`tabular-nums text-sm font-black ${
                      promoHave >= promoNeed ? 'text-[#059669]' : 'text-[#E11D48]'
                    }`}
                  >
                    {promoHave} / {promoNeed}
                  </div>
                  <div className="text-[10px] font-bold text-[#8C6D56]">持有 / 消耗</div>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* ── Multi-level Slider & Stepper View ── */
          <div className="space-y-4">
            <div className="rounded-3xl border-2 border-[#E6CDB2] bg-[#FFFDF9] p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-bold text-[#8C6D56]">目标等级预览</div>
                  <div className="flex items-baseline gap-2">
                    <span className="tabular-nums text-2xl font-black text-[#4A3728]">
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

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={effectiveDelta <= 1}
                    onClick={() => {
                      soundManager.playUiClick();
                      setRequestedDelta((d) => Math.max(1, d - 1));
                    }}
                    className="dessert-chip-pill flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border-2 border-[#E6CDB2] bg-[#FFF8EE] text-[#5C3D2E] disabled:cursor-not-allowed disabled:opacity-40"
                    title="减少 1 级"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={effectiveDelta >= affordable.maxDelta}
                    onClick={() => {
                      soundManager.playUiClick();
                      setRequestedDelta((d) => Math.min(affordable.maxDelta, d + 1));
                    }}
                    className="dessert-chip-pill flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border-2 border-[#E6CDB2] bg-[#FFF8EE] text-[#5C3D2E] disabled:cursor-not-allowed disabled:opacity-40"
                    title="增加 1 级"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={affordable.maxDelta <= 0}
                    onClick={() => {
                      soundManager.playUiClick();
                      setRequestedDelta(affordable.maxDelta);
                    }}
                    className="dessert-chip-pill cursor-pointer rounded-xl border-2 border-[#F59E0B] bg-[#FEF3C7] px-2.5 py-1.5 text-[11px] font-black text-[#92400E] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    最大允许 (Lv.{affordable.targetLevel})
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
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
                      ? `受持有经验糖限制，当前最多升至 Lv.${affordable.targetLevel}`
                      : `可升至本阶段上限 Lv.${levelCap}`}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-2xl border-2 border-[#E6CDB2] bg-[#FFFDF9] p-3">
              <div className="flex items-center gap-3">
                <img
                  src={UI_MATERIAL_ICONS[affordable.materialId] ?? expMat?.iconUrl ?? ''}
                  alt={expMat?.name ?? affordable.materialId}
                  className="h-10 w-10 object-contain"
                  draggable={false}
                />
                <div>
                  <div className="text-xs font-black text-[#4A3728]">
                    消耗材料：{expMat?.name ?? affordable.materialId}
                  </div>
                  <div className="text-[10px] font-semibold text-[#8C6D56]">
                    {growth.elite === 0 ? '精0阶段每级消耗 1 颗经验糖粒' : '精1/精2每级消耗 1 份浓缩经验糖'}
                  </div>
                </div>
              </div>
              <div className="text-right">
                <div
                  className={`tabular-nums text-sm font-black ${
                    affordable.owned > 0 ? 'text-[#059669]' : 'text-[#E11D48]'
                  }`}
                >
                  {affordable.owned} / {effectiveDelta}
                </div>
                <div className="text-[10px] font-bold text-[#8C6D56]">持有 / 本次消耗</div>
              </div>
            </div>
          </div>
        )}

        {/* Attribute Delta Preview */}
        {!atMaxEverything && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {statCompareRows.map((row) => {
              const changed = row.next !== row.cur;
              const suf = row.suffix ?? '';
              return (
                <div
                  key={row.label}
                  className={`rounded-2xl border px-3 py-2 ${
                    changed ? 'border-[#6EE7B7] bg-[#ECFDF5]/90' : 'border-[#EEDCC5] bg-[#FFFDF9]'
                  }`}
                >
                  <div className="text-[10px] font-bold text-[#8C6D56]">{row.label}</div>
                  <div className="tabular-nums mt-0.5 flex items-baseline gap-1 text-xs font-black">
                    <span className="text-[#5C3D2E]">{row.cur}{suf}</span>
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
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EEDCC5] bg-[#FFF8EE] px-5 py-3.5">
        {onOpenWarehouse ? (
          <button
            type="button"
            onClick={() => {
              soundManager.playUiClick();
              onClose();
              onOpenWarehouse();
            }}
            className="dessert-chip-pill cursor-pointer rounded-xl border border-[#E6CDB2] bg-[#FFFDF9] px-3 py-1.5 text-[11px] font-black text-[#785A43] hover:border-[#E59856]"
          >
            打开背包仓库
          </button>
        ) : (
          <span />
        )}

        <div className="flex items-center gap-2">
          {!atMaxEverything && !canPromotePhase && (
            <>
              <button
                type="button"
                disabled={affordable.maxDelta < 1}
                onClick={() => handleConfirmLevelUp(1)}
                className="dessert-btn-jelly cursor-pointer rounded-2xl border-2 border-[#84CC16] bg-[#F7FEE7] px-3.5 py-2 text-xs font-black text-[#3F6212] disabled:cursor-not-allowed disabled:opacity-45"
              >
                逐级 +1 级
              </button>
              <button
                type="button"
                disabled={effectiveDelta <= 0 || affordable.owned < effectiveDelta}
                onClick={() => handleConfirmLevelUp(effectiveDelta)}
                className="dessert-btn-jelly cursor-pointer rounded-2xl border-2 border-[#D97706] bg-gradient-to-r from-[#FEF08A] to-[#FAD6A5] px-4 py-2 text-xs font-black text-[#5C3D2E] shadow-xs disabled:cursor-not-allowed disabled:opacity-45"
              >
                <span className="inline-flex items-center gap-1.5">
                  <ArrowUpCircle className="h-4 w-4" />
                  确认升至 Lv.{growth.level + effectiveDelta}
                </span>
              </button>
            </>
          )}

          {canPromotePhase && (
            <button
              type="button"
              disabled={promoHave < promoNeed}
              onClick={handleConfirmPromote}
              className="dessert-btn-jelly cursor-pointer rounded-2xl border-2 border-[#D97706] bg-gradient-to-r from-[#FDE68A] via-[#FCD34D] to-[#FAD6A5] px-5 py-2 text-xs font-black text-[#5C3D2E] shadow-sm disabled:cursor-not-allowed disabled:opacity-45"
            >
              确认晋升精{nextElite}
            </button>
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
      <div className="flex items-center justify-between gap-3 border-b border-[#EEDCC5] bg-gradient-to-r from-[#FFF1F2] via-[#FFF7EA] to-[#FFF1F2] px-5 py-4">
        <div className="flex items-center gap-3">
          <OperatorAvatar visual={operator.visual} name={operator.name} size={46} />
          <div>
            <h2 className="text-base font-black text-[#4A3728]">{operator.name} · 信赖好感</h2>
            <p className="text-[11px] font-bold text-[#9D174D]">
              当前信赖 {growth.trust}/{MAX_TRUST} · 生命与攻击 +{bonusPct}%
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            soundManager.playUiClick();
            onClose();
          }}
          className="dessert-chip-pill flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 border-[#E6CDB2] bg-[#FFFDF9] text-[#785A43]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="space-y-3.5 p-5">
        {notice && (
          <div className="rounded-2xl border border-[#FBCFE8] bg-[#FDF2F8] px-3 py-2 text-xs font-black text-[#9D174D]">
            {notice}
          </div>
        )}

        <div className="rounded-2xl border border-[#FBCFE8] bg-[#FFFDF9] p-3.5">
          <div className="mb-1.5 flex items-center justify-between text-xs font-black text-[#9D174D]">
            <span className="flex items-center gap-1.5">
              <Heart className="h-3.5 w-3.5 fill-[#FB7185] text-[#E11D48]" />
              信赖进度 ({trustPct}%)
            </span>
            <span className="tabular-nums">
              {growth.trust} / {MAX_TRUST}
            </span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-[#FCE7F3]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#FB7185] to-[#EC4899] transition-all duration-300"
              style={{ width: `${trustPct}%` }}
            />
          </div>
          <p className="mt-1.5 text-[10px] font-semibold text-[#8C6D56]">
            满 200 信赖最高可提供 +6.0% 生命上限与攻击力常驻加成。
          </p>
        </div>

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
              className="flex items-center justify-between gap-3 rounded-2xl border-2 border-[#EEDCC5] bg-[#FFFDF9] p-3"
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
                    <span className="text-xs font-black text-[#4A3728]">{gift.label}</span>
                    <span className="rounded bg-[#FCE7F3] px-1.5 py-0.2 text-[9px] font-black text-[#9D174D]">
                      +{gift.gain}
                    </span>
                  </div>
                  <div className="tabular-nums text-[10px] font-bold text-[#8C6D56]">
                    背包持有：{have}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={have < 1 || growth.trust >= MAX_TRUST}
                  onClick={() => sendGift(gift.id, 1)}
                  className="dessert-chip-pill cursor-pointer rounded-xl border border-[#EC4899] bg-[#FDF2F8] px-2.5 py-1 text-[11px] font-black text-[#9D174D] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <span className="inline-flex items-center gap-1">
                    <Gift className="h-3 w-3" />
                    ×1
                  </span>
                </button>
                <button
                  type="button"
                  disabled={neededForCap <= 1 || growth.trust >= MAX_TRUST}
                  onClick={() => sendGift(gift.id, Math.min(5, neededForCap))}
                  className="dessert-chip-pill cursor-pointer rounded-xl border border-[#DB2777] bg-[#FCE7F3] px-2.5 py-1 text-[11px] font-black text-[#831843] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  ×{Math.max(1, Math.min(5, neededForCap))}
                </button>
              </div>
            </div>
          );
        })}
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

  const modCost = getModuleMaterialCost(growth.moduleLevel);
  const [modMatId, modNeed] = Object.entries(modCost)[0];
  const modHave = saveData.materialInventory[modMatId] ?? 0;
  const modMat = getMaterial(modMatId);
  const canUpgrade = isE2 && growth.moduleLevel < 3 && modHave >= modNeed;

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
      <div className="flex items-center justify-between gap-3 border-b border-[#EEDCC5] bg-gradient-to-r from-[#F5F3FF] via-[#FFF7EA] to-[#F5F3FF] px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl border-2 border-[#A78BFA] bg-[#EDE9FE] text-[#5B21B6]">
            <Wrench className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-black text-[#4A3728]">
              {operator.name} · {module ? `模组「${module.name}」` : '专属厨具模组'}
            </h2>
            <p className="text-[11px] font-bold text-[#6D28D9]">
              {module
                ? `${module.code} · ${module.branch} · 强化 Stage ${growth.moduleLevel} / 3`
                : `强化 Stage ${growth.moduleLevel} / 3 · 每阶攻击 +2.5% 与防御 +2.5%`}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            soundManager.playUiClick();
            onClose();
          }}
          className="dessert-chip-pill flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 border-[#E6CDB2] bg-[#FFFDF9] text-[#785A43]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="max-h-[68vh] space-y-4 overflow-y-auto p-5">
        {notice && (
          <div className="rounded-2xl border border-[#C4B5FD] bg-[#F5F3FF] px-3.5 py-2 text-xs font-black text-[#5B21B6]">
            {notice}
          </div>
        )}

        {!isE2 && (
          <div className="flex items-center gap-2 rounded-2xl border border-[#E6CDB2] bg-[#FFFDF9] px-3.5 py-2 text-[11px] font-bold text-[#8C6D56]">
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
                <div className="grid grid-cols-2 gap-2">
                  {branches.map((branch) => {
                    const selected = branch.id === module.id;
                    return (
                      <button
                        key={branch.id}
                        type="button"
                        disabled={!canSwitchBranch || selected}
                        onClick={() => handleSwitch(branch.id)}
                        className={`cursor-pointer rounded-2xl border-2 px-3 py-2 text-left transition ${
                          selected
                            ? 'border-[#8B5CF6] bg-[#F5F3FF]'
                            : 'border-[#EEDCC5] bg-[#FFFDF9] hover:border-[#C4B5FD]'
                        } ${!canSwitchBranch && !selected ? 'cursor-not-allowed opacity-55' : ''}`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-black text-[#6D28D9]">{branch.code}</span>
                          {selected && (
                            <span className="rounded-full bg-[#5B21B6] px-1.5 py-0.2 text-[9px] font-black text-white">
                              已装备
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-xs font-black text-[#4A3728]">{branch.name}</div>
                        <div className="text-[10px] font-semibold text-[#8C6D56]">{branch.branch}</div>
                      </button>
                    );
                  })}
                </div>
                {branches.length > 1 && isE2 && !isActive && (
                  <p className="text-[10px] font-bold text-[#B07B3A]">激活 Stage 1 后即可在两条分支间自由切换。</p>
                )}
              </div>
            )}

            {/* 模组主卡 */}
            <div className="relative flex items-center gap-4 overflow-hidden rounded-3xl border-2 border-[#C4B5FD] bg-gradient-to-br from-[#F5F3FF] via-[#FFFDF9] to-[#FEF3C7]/70 p-4">
              <div className="relative flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#A78BFA] bg-white/90 shadow-inner">
                <img
                  src={isActive ? UI_MATERIAL_ICONS['module-block-refined'] : UI_MATERIAL_ICONS['module-block']}
                  alt="模组展示位"
                  className={`h-14 w-14 object-contain ${!isE2 ? 'opacity-45 grayscale' : ''}`}
                  draggable={false}
                />
                <span className="mt-1 rounded bg-[#EDE9FE] px-1.5 py-0.2 text-[9px] font-black text-[#5B21B6]">
                  {module.code}
                </span>
              </div>

              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-[#5B21B6] px-2.5 py-0.5 text-[10px] font-black text-white">
                    {growth.moduleLevel === 0 ? '未激活' : `STAGE ${growth.moduleLevel}`}
                  </span>
                  <span className="rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-black text-[#92400E]">
                    {module.branch}
                  </span>
                </div>
                <div className="text-sm font-black text-[#4A3728]">{module.name}</div>
                <p className="text-[11px] font-medium leading-relaxed text-[#6B4F3B]">{module.summary}</p>
                <p className="text-[10px] font-bold text-[#6D28D9]">呼应：{module.resonance}</p>
              </div>
            </div>

            {/* 三阶阶梯 */}
            <div className="space-y-2">
              {module.stages.map((stage) => {
                const unlocked = growth.moduleLevel >= stage.level;
                const isNext = growth.moduleLevel + 1 === stage.level;
                const { statLines, effectLines } = describeModuleStage(stage, operator.skills);
                return (
                  <div
                    key={stage.level}
                    className={`rounded-2xl border-2 px-3.5 py-2.5 ${
                      unlocked
                        ? 'border-[#8B5CF6] bg-[#F5F3FF]'
                        : isNext
                          ? 'border-dashed border-[#C4B5FD] bg-[#FFFDF9]'
                          : 'border-[#EEDCC5] bg-[#FFFDF9] opacity-70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                            unlocked ? 'bg-[#5B21B6] text-white' : 'bg-[#E7E2F5] text-[#6D28D9]'
                          }`}
                        >
                          STAGE {stage.level}
                        </span>
                        <span className="text-xs font-black text-[#4A3728]">{stage.title}</span>
                      </div>
                      <span className={`text-[10px] font-bold ${unlocked ? 'text-[#059669]' : 'text-[#A1897A]'}`}>
                        {unlocked ? '已生效' : isNext ? '下一阶' : '未解锁'}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] font-medium leading-relaxed text-[#6B4F3B]">{stage.description}</p>
                    {(statLines.length > 0 || effectLines.length > 0) && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {statLines.map((line) => (
                          <span
                            key={line}
                            className="rounded-lg bg-white/85 px-1.5 py-0.5 text-[10px] font-black text-[#5C3D2E] ring-1 ring-[#EEDCC5]"
                          >
                            {line}
                          </span>
                        ))}
                        {effectLines.map((line) => (
                          <span
                            key={line}
                            className="rounded-lg bg-[#FEF3C7] px-1.5 py-0.5 text-[10px] font-bold text-[#92400E] ring-1 ring-[#F6D98A]"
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
                      className={`rounded-lg px-1.5 py-0.5 text-[10px] font-bold ring-1 ${
                        enhanced
                          ? 'bg-[#EDE9FE] text-[#5B21B6] ring-[#C4B5FD]'
                          : 'bg-[#F4EFE8] text-[#A1897A] ring-[#E7DACB]'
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
              <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                {changedStatRows.map((row) => {
                  const cur = currentStats[row.key].final;
                  const next = nextStats[row.key].final;
                  const delta = Math.round((next - cur) * 10) / 10;
                  return (
                    <div key={row.key} className="rounded-2xl border border-[#C4B5FD] bg-[#FFFDF9] px-3 py-2">
                      <div className="text-[10px] font-bold text-[#8C6D56]">{row.label}</div>
                      <div className="tabular-nums text-xs font-black text-[#5C3D2E]">
                        {cur} → <span className="text-[#059669]">{next}</span>
                      </div>
                      <div className={`text-[10px] font-bold ${delta > 0 ? 'text-[#059669]' : 'text-[#E11D48]'}`}>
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
          <div className="rounded-3xl border-2 border-[#E6CDB2] bg-[#FFFDF9] p-4 text-[11px] font-medium leading-relaxed text-[#6B4F3B]">
            该干员尚未实装专属模组，当前使用通用模组工程：每阶提升攻击与防御各 2.5%。
          </div>
        )}

        {growth.moduleLevel < 3 && (
          <div className="flex items-center justify-between rounded-2xl border-2 border-[#E6CDB2] bg-[#FFFDF9] p-3">
            <div className="flex items-center gap-2.5">
              <img
                src={UI_MATERIAL_ICONS[modMatId] ?? modMat?.iconUrl ?? ''}
                alt={modMat?.name ?? modMatId}
                className="h-10 w-10 object-contain"
                draggable={false}
              />
              <div>
                <div className="text-xs font-black text-[#4A3728]">
                  所需材料：{modMat?.name ?? modMatId}
                </div>
                <div className="text-[10px] font-semibold text-[#8C6D56]">
                  {growth.moduleLevel === 0 ? '用于解锁 Stage 1 模组' : `用于升级至 Stage ${growth.moduleLevel + 1}`}
                </div>
              </div>
            </div>
            <div className="text-right">
              <div
                className={`tabular-nums text-sm font-black ${
                  modHave >= modNeed ? 'text-[#059669]' : 'text-[#E11D48]'
                }`}
              >
                {modHave} / {modNeed}
              </div>
              <div className="text-[10px] font-bold text-[#8C6D56]">持有 / 消耗</div>
            </div>
          </div>
        )}
      </div>

      <div className="flex justify-end gap-2 border-t border-[#EEDCC5] bg-[#FFF8EE] px-5 py-3.5">
        <button
          type="button"
          onClick={() => {
            soundManager.playUiClick();
            onClose();
          }}
          className="dessert-chip-pill cursor-pointer rounded-xl border border-[#E6CDB2] bg-[#FFFDF9] px-3.5 py-2 text-xs font-black text-[#785A43]"
        >
          关闭
        </button>
        {growth.moduleLevel < 3 && (
          <button
            type="button"
            disabled={!canUpgrade}
            onClick={handleUpgrade}
            className="dessert-btn-jelly cursor-pointer rounded-2xl border-2 border-[#8B5CF6] bg-gradient-to-r from-[#EDE9FE] to-[#DDD6FE] px-5 py-2 text-xs font-black text-[#5B21B6] shadow-xs disabled:cursor-not-allowed disabled:opacity-45"
          >
            {!isE2
              ? '需先晋升精二'
              : growth.moduleLevel === 0
                ? '激活专属模组'
                : `升级模组至 Stage ${growth.moduleLevel + 1}`}
          </button>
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

  const [matId, need] = Object.entries(
    isMasteryPhase ? getMasteryMaterialCost() : getSkillRankMaterialCost(rank),
  )[0];
  const have = saveData.materialInventory[matId] ?? 0;
  const mat = getMaterial(matId);
  const canConfirm =
    !isMaxed && have >= need && (!isMasteryPhase || growth.elite >= 2);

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
      <div className="flex items-center justify-between gap-3 border-b border-[#EEDCC5] bg-gradient-to-r from-[#EFF6FF] via-[#FFF7EA] to-[#EDE9FE] px-5 py-4">
        <div className="flex items-center gap-3">
          {skill.iconUrl ? (
            <img
              src={skill.iconUrl}
              alt={skill.name}
              className="h-12 w-12 shrink-0 rounded-2xl object-cover shadow-xs"
              draggable={false}
            />
          ) : (
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-2 bg-white"
              style={{ borderColor: skill.accentColor }}
            >
              <Swords className="h-5 w-5" style={{ color: skill.accentColor }} />
            </div>
          )}
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-black text-[#4A3728]">{skill.name}</h2>
              <span className="rounded-lg bg-[#FEF08A] px-2 py-0.5 text-[10px] font-black text-[#854D0E]">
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
        <button
          type="button"
          onClick={() => {
            soundManager.playUiClick();
            onClose();
          }}
          className="dessert-chip-pill flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 border-[#E6CDB2] bg-[#FFFDF9] text-[#785A43]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="dessert-scroll-subtle space-y-4 overflow-y-auto p-5">
        {notice && (
          <div className="rounded-2xl border border-[#93C5FD] bg-[#EFF6FF] px-3.5 py-2 text-xs font-black text-[#1D4ED8]">
            {notice}
          </div>
        )}

        <p className="rounded-2xl border border-[#EEDCC5] bg-[#FFFDF9] p-3 text-xs font-medium leading-relaxed text-[#5C3D2E]">
          {formatSkillDescription(skill)}
        </p>

        {/* Upgrade Preview Transition Header */}
        <div className="flex items-center justify-between rounded-2xl border-2 border-[#E6CDB2] bg-[#FFF8EE] px-4 py-2.5">
          <span className="text-xs font-black text-[#5C3D2E]">
            {isMaxed ? '当前技能等级' : isMasteryPhase ? '技能专精强化预览' : '技能等级提升预览'}
          </span>
          <div className="tabular-nums flex items-center gap-2 text-sm font-black">
            <span className="text-[#4A3728]">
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
        <div className="grid grid-cols-2 gap-2">
          {diffRows.map((row) => (
            <div
              key={row.label}
              className={`rounded-2xl border px-3 py-2 ${
                !isMaxed && row.changed
                  ? 'border-[#6EE7B7] bg-[#ECFDF5]/90'
                  : 'border-[#EEDCC5] bg-[#FFFDF9]'
              }`}
            >
              <div className="text-[10px] font-bold text-[#8C6D56]">{row.label}</div>
              <div className="tabular-nums mt-0.5 flex items-baseline gap-1.5 text-xs font-black">
                <span className="text-[#5C3D2E]">{row.cur}</span>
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
          <div className="flex items-center justify-between rounded-2xl border-2 border-[#E6CDB2] bg-[#FFFDF9] p-3">
            <div className="flex items-center gap-3">
              <img
                src={UI_MATERIAL_ICONS[matId] ?? mat?.iconUrl ?? ''}
                alt={mat?.name ?? matId}
                className="h-10 w-10 object-contain"
                draggable={false}
              />
              <div>
                <div className="text-xs font-black text-[#4A3728]">
                  消耗材料：{mat?.name ?? matId}
                </div>
                <div className="text-[10px] font-semibold text-[#8C6D56]">
                  {isMasteryPhase && growth.elite < 2
                    ? '技能专精需干员先晋升至精英二阶'
                    : isMasteryPhase
                      ? '专精阶段大幅降低技力消耗并提高倍率'
                      : '升阶技能同步提升数值表现与回转效率'}
                </div>
              </div>
            </div>
            <div className="text-right">
              <div
                className={`tabular-nums text-sm font-black ${
                  have >= need ? 'text-[#059669]' : 'text-[#E11D48]'
                }`}
              >
                {have} / {need}
              </div>
              <div className="text-[10px] font-bold text-[#8C6D56]">持有 / 消耗</div>
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EEDCC5] bg-[#FFF8EE] px-5 py-3.5">
        {onOpenWarehouse ? (
          <button
            type="button"
            onClick={() => {
              soundManager.playUiClick();
              onClose();
              onOpenWarehouse();
            }}
            className="dessert-chip-pill cursor-pointer rounded-xl border border-[#E6CDB2] bg-[#FFFDF9] px-3 py-1.5 text-[11px] font-black text-[#785A43]"
          >
            打开背包仓库
          </button>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              soundManager.playUiClick();
              onClose();
            }}
            className="dessert-chip-pill cursor-pointer rounded-xl border border-[#E6CDB2] bg-[#FFFDF9] px-3.5 py-2 text-xs font-black text-[#785A43]"
          >
            取消
          </button>
          {!isMaxed && (
            <button
              type="button"
              disabled={!canConfirm}
              onClick={handleConfirm}
              className="dessert-btn-jelly cursor-pointer rounded-2xl border-2 border-[#3B82F6] bg-gradient-to-r from-[#DBEAFE] to-[#BFDBFE] px-4 py-2 text-xs font-black text-[#1E3A8A] shadow-xs disabled:cursor-not-allowed disabled:opacity-45"
            >
              {isMasteryPhase
                ? growth.elite < 2
                  ? '专精需精二'
                  : `确认专精 ${nextMastery}`
                : `确认升至 Lv.${nextRank}`}
            </button>
          )}
        </div>
      </div>
    </ModalShell>
  );
}
