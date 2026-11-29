import { useEffect, useState } from 'react';
import { Bug, Coins, Crown, PackagePlus, Sparkles, Ticket, Users, X } from 'lucide-react';
import { UI_MATERIAL_ICONS } from '../assets/uiAssets';
import { soundManager } from '../audio/SoundManager';
import { MATERIALS } from '../data/materials';
import { OPERATORS } from '../data/operators';
import {
  createDefaultOperatorGrowth,
  getLevelCap,
  getOperatorEliteMax,
  MAX_TRUST,
} from '../data/progression';
import type { GameSaveData } from '../data/saveStore';
import type { OperatorDef } from '../data/types';

export interface GmDebugModalProps {
  isOpen: boolean;
  onClose: () => void;
  saveData: GameSaveData;
  onUpdateSave: (nextSave: GameSaveData) => void;
  operatorCatalog?: OperatorDef[];
}

export function GmDebugModal({ isOpen, ...rest }: GmDebugModalProps) {
  if (!isOpen) return null;
  return <GmDebugModalContent {...rest} />;
}

function GmDebugModalContent({
  onClose,
  saveData,
  onUpdateSave,
  operatorCatalog,
}: Omit<GmDebugModalProps, 'isOpen'>) {
  const catalog = operatorCatalog && operatorCatalog.length > 0 ? operatorCatalog : OPERATORS;
  const [targetOpId, setTargetOpId] = useState<string>(catalog[0].id);
  const [log, setLog] = useState<string | null>(null);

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

  const applyPatch = (nextSave: GameSaveData, message: string) => {
    soundManager.playUiClick();
    onUpdateSave(nextSave);
    setLog(message);
  };

  const grantCurrencies = (tokens: number, tickets: number, sparks: number) => {
    applyPatch(
      {
        ...saveData,
        progressionTokens: saveData.progressionTokens + tokens,
        gachaUnlockTickets: saveData.gachaUnlockTickets + tickets,
        sparkTokens: saveData.sparkTokens + sparks,
      },
      `已发放：代币 +${tokens}，解锁券 +${tickets}，溢彩晶核 +${sparks}`,
    );
  };

  const grantAllMaterials = (amount: number) => {
    const nextInv = { ...saveData.materialInventory };
    for (const mat of MATERIALS) {
      if (mat.category === 'currency') continue;
      nextInv[mat.id] = (nextInv[mat.id] ?? 0) + amount;
    }
    applyPatch(
      { ...saveData, materialInventory: nextInv },
      `已向仓库发放全种类养成素材各 +${amount}`,
    );
  };

  const grantSingleMaterial = (materialId: string, amount: number) => {
    const matName = MATERIALS.find((m) => m.id === materialId)?.name ?? materialId;
    applyPatch(
      {
        ...saveData,
        materialInventory: {
          ...saveData.materialInventory,
          [materialId]: (saveData.materialInventory[materialId] ?? 0) + amount,
        },
      },
      `已发放 ${matName} ×${amount}`,
    );
  };

  const unlockAllOperators = () => {
    const ownedOperators = { ...saveData.ownedOperators };
    const operatorGrowth = { ...saveData.operatorGrowth };
    for (const op of catalog) {
      ownedOperators[op.id] = true;
      if (!operatorGrowth[op.id]) {
        operatorGrowth[op.id] = createDefaultOperatorGrowth(op);
      }
    }
    applyPatch(
      { ...saveData, ownedOperators, operatorGrowth },
      `已解锁全部 ${catalog.length} 位干员入队！`,
    );
  };

  const maxTargetOperator = () => {
    const op = catalog.find((o) => o.id === targetOpId) ?? catalog[0];
    const eliteMax = getOperatorEliteMax(op);
    const levelCap = getLevelCap(op, eliteMax);
    const equipped = op.skills.map((_, idx) => idx).slice(0, eliteMax === 2 ? 2 : 1);
    applyPatch(
      {
        ...saveData,
        ownedOperators: { ...saveData.ownedOperators, [op.id]: true },
        operatorGrowth: {
          ...saveData.operatorGrowth,
          [op.id]: {
            level: levelCap,
            elite: eliteMax,
            potential: 5,
            trust: MAX_TRUST,
            skillLevels: op.skills.map(() => 7),
            masteries: op.skills.map(() => (eliteMax === 2 ? 3 : 0)),
            moduleLevel: eliteMax === 2 ? 3 : 0,
            equippedSkillIndices: equipped,
          },
        },
      },
      `${op.name} 已拉满：精${eliteMax} Lv.${levelCap} / P5 / 满信赖 / 满专精与模组`,
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E1B4B]/55 p-4 backdrop-blur-xs"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="开发者 GM 测试控制台"
        className="animate-dessert-pop flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border-3 border-[#8B5CF6] bg-[#FFFDF9] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#DDD6FE] bg-gradient-to-r from-[#EDE9FE] via-[#F5F3FF] to-[#FEF3C7] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#7C3AED] text-white shadow-xs">
              <Bug className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-black text-[#4A3728]">GM 快捷测试面板</h2>
                <span className="rounded-full bg-[#7C3AED] px-2 py-0.5 text-[9px] font-black text-white">
                  DEV ONLY · 正式封包自动剥离
                </span>
              </div>
              <p className="text-[11px] font-semibold text-[#6B4F3B]">
                一键注入货币、全养成素材、卡池解锁券、干员解锁及满练度状态
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[#DDD6FE] bg-white text-[#5B21B6]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="dessert-scroll-subtle space-y-4 overflow-y-auto p-5 text-xs">
          {log && (
            <div className="rounded-2xl border border-[#C4B5FD] bg-[#F5F3FF] px-3.5 py-2 font-black text-[#5B21B6]">
              [GM] {log}
            </div>
          )}

          {/* Currency Grants */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 font-black text-[#5C3D2E]">
              <Coins className="h-4 w-4 text-[#D97706]" />
              <span>货币与抽卡券注入</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => grantCurrencies(5000, 0, 0)}
                className="dessert-chip-pill cursor-pointer rounded-xl border border-[#F59E0B] bg-[#FEF3C7] px-3 py-1.5 font-black text-[#92400E]"
              >
                +5,000 甜点代币
              </button>
              <button
                type="button"
                onClick={() => grantCurrencies(20000, 10, 500)}
                className="dessert-chip-pill cursor-pointer rounded-xl border border-[#7C3AED] bg-[#EDE9FE] px-3 py-1.5 font-black text-[#5B21B6]"
              >
                +20k 代币 · +10 解锁券 · +500 晶核
              </button>
              <button
                type="button"
                onClick={() => grantCurrencies(0, 5, 0)}
                className="dessert-chip-pill flex cursor-pointer items-center gap-1 rounded-xl border border-[#0EA5E9] bg-[#E0F2FE] px-3 py-1.5 font-black text-[#0369A1]"
              >
                <Ticket className="h-3.5 w-3.5" /> +5 卡池解锁券
              </button>
              <button
                type="button"
                onClick={() => grantCurrencies(0, 0, 300)}
                className="dessert-chip-pill flex cursor-pointer items-center gap-1 rounded-xl border border-[#8B5CF6] bg-[#F5F3FF] px-3 py-1.5 font-black text-[#6B21A8]"
              >
                <Sparkles className="h-3.5 w-3.5" /> +300 溢彩晶核
              </button>
            </div>
          </div>

          {/* Materials Grants */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-black text-[#5C3D2E]">
                <PackagePlus className="h-4 w-4 text-[#059669]" />
                <span>养成材料发放</span>
              </span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => grantAllMaterials(20)}
                  className="dessert-chip-pill cursor-pointer rounded-xl border border-[#10B981] bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-black text-[#065F46]"
                >
                  全素材 +20
                </button>
                <button
                  type="button"
                  onClick={() => grantAllMaterials(99)}
                  className="dessert-chip-pill cursor-pointer rounded-xl border border-[#059669] bg-[#D1FAE5] px-2.5 py-1 text-[11px] font-black text-[#064E3B]"
                >
                  全素材 +99
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {MATERIALS.filter((m) => m.category !== 'currency').map((mat) => (
                <button
                  key={mat.id}
                  type="button"
                  onClick={() => grantSingleMaterial(mat.id, 10)}
                  className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-[#E6CDB2] bg-[#FFF8EE] px-2.5 py-1.5 text-left hover:border-[#D97706]"
                >
                  <div className="flex min-w-0 items-center gap-1.5">
                    <img
                      src={UI_MATERIAL_ICONS[mat.id] ?? mat.iconUrl ?? ''}
                      alt={mat.name}
                      className="h-6 w-6 shrink-0 object-contain"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-[11px] font-black text-[#4A3728]">{mat.name}</div>
                      <div className="tabular-nums text-[9px] font-bold text-[#8C6D56]">
                        现有 {saveData.materialInventory[mat.id] ?? 0}
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 rounded bg-[#FEF3C7] px-1.5 py-0.5 text-[9px] font-black text-[#92400E]">
                    +10
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Operators Control */}
          <div className="space-y-2 border-t border-[#F3E1CC] pt-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-black text-[#5C3D2E]">
                <Users className="h-4 w-4 text-[#EC4899]" />
                <span>干员入队与一键毕业</span>
              </span>
              <button
                type="button"
                onClick={unlockAllOperators}
                className="dessert-chip-pill cursor-pointer rounded-xl border border-[#EC4899] bg-[#FDF2F8] px-3 py-1 text-[11px] font-black text-[#9D174D]"
              >
                一键解锁全部干员（含汐盐/绯椒）
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#EEDCC5] bg-[#FFF8EE] p-3">
              <select
                value={targetOpId}
                onChange={(e) => setTargetOpId(e.target.value)}
                className="rounded-xl border border-[#E6CDB2] bg-white px-2.5 py-1.5 font-black text-[#4A3728]"
              >
                {catalog.map((op) => (
                  <option key={op.id} value={op.id}>
                    ★{op.rarity ?? 2} {op.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={maxTargetOperator}
                className="dessert-chip-pill flex cursor-pointer items-center gap-1 rounded-xl border border-[#D97706] bg-gradient-to-r from-[#FEF08A] to-[#FAD6A5] px-3 py-1.5 font-black text-[#5C3D2E]"
              >
                <Crown className="h-3.5 w-3.5 text-[#B45309]" />
                选中干员一键拉满练度
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
