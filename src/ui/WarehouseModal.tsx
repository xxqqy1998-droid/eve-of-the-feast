import { useEffect, useMemo, useState } from 'react';
import { Backpack, PackageOpen, Sparkles, Ticket, X } from 'lucide-react';
import { UI_MATERIAL_ICONS } from '../assets/uiAssets';
import { soundManager } from '../audio/SoundManager';
import { MATERIALS } from '../data/materials';
import type { GameSaveData } from '../data/saveStore';
import type { MaterialCategory, MaterialDef, MaterialRank } from '../data/types';
import { MaterialIconBadge } from './MaterialIconBadge';

export interface WarehouseModalProps {
  isOpen: boolean;
  onClose: () => void;
  saveData: GameSaveData;
  onGoShop?: () => void;
  onGoOperators?: () => void;
}

type WarehouseCategoryFilter = 'all' | Exclude<MaterialCategory, 'currency'>;

const CATEGORY_TABS: { id: WarehouseCategoryFilter; label: string }[] = [
  { id: 'all', label: '全部物资' },
  { id: 'monster_drop', label: '讨伐掉落' },
  { id: 'exp', label: '经验糖果' },
  { id: 'skill', label: '技能书卷' },
  { id: 'elite', label: '精英徽章' },
  { id: 'module', label: '模组核心' },
  { id: 'gift', label: '好感点心' },
];

const CATEGORY_LABELS: Record<MaterialCategory, string> = {
  exp: '经验培养',
  currency: '基础货币',
  skill: '技能研习',
  elite: '精英晋升',
  module: '模组工程',
  gift: '信赖赠礼',
  monster_drop: '讨伐掉落',
};

const RANK_LABELS: Record<MaterialRank, { tag: string; border: string; badge: string }> = {
  1: { tag: 'R1 基础', border: 'border-[#BEF264]', badge: 'bg-[#ECFCCB] text-[#3F6212]' },
  2: { tag: 'R2 精良', border: 'border-[#93C5FD]', badge: 'bg-[#DBEAFE] text-[#1D4ED8]' },
  3: { tag: 'R3 稀有', border: 'border-[#C4B5FD]', badge: 'bg-[#EDE9FE] text-[#5B21B6]' },
  4: { tag: 'R4 典藏', border: 'border-[#FCD34D]', badge: 'bg-[#FEF3C7] text-[#92400E]' },
};

const SOURCE_HINTS: Record<MaterialCategory, { usage: string; acquisition: string }> = {
  exp: {
    usage: '用于干员档案界面的【等级提升】，滑块或一键升满当前阶段上限。',
    acquisition: '主线与试炼关卡首通 / 重复刷取 · 风味补给商店兑换',
  },
  skill: {
    usage: '用于提升干员已解锁技能的等级（Lv.1→7）与精二后的技能专精（I→III）。',
    acquisition: '第一章主线掉落 · 风味补给商店限时兑换',
  },
  elite: {
    usage: '干员达到当前精英阶段满级后，用于突破晋升至精一 / 精二阶。',
    acquisition: '首领关卡首通赏格 · 补给商店直兑',
  },
  module: {
    usage: '干员晋升精二后，在档案底部的【专属模组展柜】开启或升级模组。',
    acquisition: '高难突袭首通 · 溢彩晶核 / 补给商店兑换',
  },
  gift: {
    usage: '在干员档案的【信赖好感度槽】内赠礼，提升信赖至 200 并获取常驻攻防加成。',
    acquisition: '风味补给商店 · 关卡战利品随机掉落',
  },
  currency: {
    usage: '用于风味招募抽卡、干员养成与补给商店采购各类后厨物资。',
    acquisition: '关卡通关赏格 · 招募溢潜返还',
  },
  monster_drop: {
    usage: '精英晋升、技能 4→7 阶与专精、专属模组激活及强化的核心讨伐素材。',
    acquisition: '关卡内按对应敌军讨伐数量逐只独立概率掉落 · 主线解锁后于补给商店限购兑换',
  },
};

export function WarehouseModal({ isOpen, ...rest }: WarehouseModalProps) {
  if (!isOpen) return null;
  return <WarehouseModalContent {...rest} />;
}

function WarehouseModalContent({
  onClose,
  saveData,
  onGoShop,
  onGoOperators,
}: Omit<WarehouseModalProps, 'isOpen'>) {
  const [category, setCategory] = useState<WarehouseCategoryFilter>('all');
  const [ownedOnly, setOwnedOnly] = useState(false);
  const [selectedId, setSelectedId] = useState<string>(() => {
    const firstOwned = MATERIALS.find(
      (m) => m.category !== 'currency' && (saveData.materialInventory[m.id] ?? 0) > 0,
    );
    return firstOwned?.id ?? MATERIALS[0].id;
  });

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

  const inventoryItems = useMemo(() => {
    const nonCurrency = MATERIALS.filter((m) => m.category !== 'currency');
    return nonCurrency
      .filter((m) => (category === 'all' ? true : m.category === category))
      .filter((m) => (!ownedOnly ? true : (saveData.materialInventory[m.id] ?? 0) > 0))
      .sort((a, b) => {
        const countA = saveData.materialInventory[a.id] ?? 0;
        const countB = saveData.materialInventory[b.id] ?? 0;
        if ((countA > 0) !== (countB > 0)) return countA > 0 ? -1 : 1;
        return b.rank - a.rank;
      });
  }, [category, ownedOnly, saveData.materialInventory]);

  const totalOwnedKinds = useMemo(
    () =>
      MATERIALS.filter(
        (m) => m.category !== 'currency' && (saveData.materialInventory[m.id] ?? 0) > 0,
      ).length,
    [saveData.materialInventory],
  );

  const selectedMaterial: MaterialDef =
    inventoryItems.find((m) => m.id === selectedId) ??
    inventoryItems[0] ??
    MATERIALS.find((m) => m.id === selectedId) ??
    MATERIALS[0];
  const selectedCount =
    selectedMaterial.id === 'progression-token'
      ? saveData.progressionTokens
      : (saveData.materialInventory[selectedMaterial.id] ?? 0);
  const selectedRankMeta = RANK_LABELS[selectedMaterial.rank];
  const selectedHint = SOURCE_HINTS[selectedMaterial.category];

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
        aria-label="甜品屋后厨仓库"
        className="animate-dessert-pop flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border-3 border-[#E59856] bg-gradient-to-b from-[#FFFDF9] via-[#FFF8EE] to-[#FDF1E0] shadow-[0_24px_60px_rgba(74,55,40,0.34)]"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EEDCC5] bg-gradient-to-r from-[#FFF7EA] via-[#FFEFD6] to-[#FFF7EA] px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border-2 border-[#F59E0B]/70 bg-gradient-to-br from-[#FEF08A] to-[#FAD6A5] text-[#9A5B25] shadow-xs">
              <Backpack className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-black text-[#4A3728]">甜品屋仓库 · 物资背包</h2>
                <span className="rounded-full bg-[#FEF08A] px-2 py-0.5 text-[10px] font-black text-[#854D0E]">
                  已收集 {totalOwnedKinds}/{MATERIALS.length - 1} 种素材
                </span>
              </div>
              <p className="text-xs font-semibold text-[#8C6D56]">
                统一查看持有货币、抽卡券、突破徽章、技能书、模组核心与好感点心
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              soundManager.playUiClick();
              onClose();
            }}
            className="dessert-chip-pill flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 border-[#E6CDB2] bg-[#FFFDF9] text-[#785A43] hover:border-[#E59856] hover:text-[#4A3728]"
            title="关闭仓库"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Unified Currencies Strip */}
        <div className="grid grid-cols-1 gap-2 border-b border-[#F1E1CE] bg-[#FFF9F0] px-5 py-3 sm:grid-cols-3 sm:px-6">
          <div className="flex items-center justify-between rounded-2xl border border-[#F3D19C] bg-[#FFFDF9] px-3.5 py-2 shadow-2xs">
            <div className="flex items-center gap-2">
              <img
                src={UI_MATERIAL_ICONS['progression-token']}
                alt="甜点代币"
                className="h-7 w-7 object-contain"
                draggable={false}
              />
              <div>
                <div className="text-[11px] font-black text-[#5C3D2E]">甜点代币</div>
                <div className="text-[10px] font-semibold text-[#9A5B25]">抽卡与补给货币</div>
              </div>
            </div>
            <span className="tabular-nums text-lg font-black text-[#B45309]">
              {saveData.progressionTokens}
            </span>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-[#BAE6FD] bg-[#FFFDF9] px-3.5 py-2 shadow-2xs">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#E0F2FE] text-[#0284C7]">
                <Ticket className="h-4.5 w-4.5" />
              </div>
              <div>
                <div className="text-[11px] font-black text-[#5C3D2E]">卡池解锁券</div>
                <div className="text-[10px] font-semibold text-[#0369A1]">开启限定风味招募</div>
              </div>
            </div>
            <span className="tabular-nums text-lg font-black text-[#0369A1]">
              {saveData.gachaUnlockTickets}
            </span>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-[#DDD6FE] bg-[#FFFDF9] px-3.5 py-2 shadow-2xs">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#F3E8FF] text-[#7E22CE]">
                <Sparkles className="h-4.5 w-4.5" />
              </div>
              <div>
                <div className="text-[11px] font-black text-[#5C3D2E]">溢彩晶核</div>
                <div className="text-[10px] font-semibold text-[#6B21A8]">晶核商店直兑凭证</div>
              </div>
            </div>
            <span className="tabular-nums text-lg font-black text-[#6B21A8]">
              {saveData.sparkTokens}
            </span>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F1E1CE] bg-[#FFF8EE]/80 px-5 py-2.5 sm:px-6">
          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORY_TABS.map((tab) => {
              const active = category === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    soundManager.playUiClick();
                    setCategory(tab.id);
                  }}
                  className={`dessert-chip-pill cursor-pointer rounded-xl border-2 px-2.5 py-1 text-xs font-extrabold transition ${
                    active
                      ? 'border-[#D97706] bg-gradient-to-b from-[#FEF08A] to-[#FAD6A5] text-[#4A3728] shadow-xs'
                      : 'border-[#E6CDB2] bg-[#FFFDF9] text-[#785A43] hover:border-[#E59856]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              soundManager.playUiClick();
              setOwnedOnly((prev) => !prev);
            }}
            className={`dessert-chip-pill cursor-pointer rounded-xl border-2 px-3 py-1 text-[11px] font-black transition ${
              ownedOnly
                ? 'border-[#10B981] bg-[#ECFDF5] text-[#065F46]'
                : 'border-[#E6CDB2] bg-[#FFFDF9] text-[#8C6D56] hover:border-[#E59856]'
            }`}
          >
            {ownedOnly ? '仅显示已持有 ✓' : '显示全部图鉴'}
          </button>
        </div>

        {/* Body: Item Grid + Selected Inspector */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
          <div className="dessert-scroll-subtle flex-1 overflow-y-auto p-5">
            {inventoryItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2.5 rounded-3xl border-2 border-dashed border-[#E2C7A8] bg-[#FFFDF9]/80 px-6 py-12 text-center">
                <PackageOpen className="h-9 w-9 text-[#D97706]" />
                <div className="text-sm font-black text-[#5C3D2E]">当前分类暂无持有物资</div>
                <p className="text-xs font-semibold text-[#8C6D56]">
                  可切换“显示全部图鉴”查看获取途径，或通关关卡与前往商店兑换。
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                {inventoryItems.map((mat) => {
                  const count = saveData.materialInventory[mat.id] ?? 0;
                  const rankMeta = RANK_LABELS[mat.rank];
                  const isSelected = selectedMaterial.id === mat.id;
                  return (
                    <button
                      key={mat.id}
                      type="button"
                      onClick={() => {
                        soundManager.playUiClick();
                        setSelectedId(mat.id);
                      }}
                      className={`dessert-btn-jelly relative flex cursor-pointer flex-col items-center gap-1.5 rounded-2xl border-2 p-2.5 text-center transition ${
                        isSelected
                          ? 'border-[#D97706] bg-[#FFFDF9] ring-2 ring-[#F59E0B]/30 shadow-md'
                          : `${rankMeta.border} bg-[#FFFDF9]/88 hover:border-[#E59856]`
                      } ${count === 0 ? 'opacity-55 grayscale-[30%]' : ''}`}
                    >
                      <span
                        className={`self-start rounded-md px-1.5 py-0.2 text-[9px] font-black ${rankMeta.badge}`}
                      >
                        {rankMeta.tag}
                      </span>
                      <MaterialIconBadge
                        materialId={mat.id}
                        sizeClass="h-14 w-14"
                        alt={mat.name}
                        className="drop-shadow-2xs"
                      />
                      <span className="line-clamp-1 text-[11px] font-black text-[#4A3728]">
                        {mat.name}
                      </span>
                      <span
                        className={`tabular-nums rounded-full px-2 py-0.2 text-[10px] font-black ${
                          count > 0
                            ? 'bg-[#FEF3C7] text-[#92400E]'
                            : 'bg-[#F1F5F9] text-[#64748B]'
                        }`}
                      >
                        ×{count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Inspector */}
          <aside className="flex w-full shrink-0 flex-col justify-between gap-3 border-t border-[#EEDCC5] bg-[#FFFBF4]/95 p-5 md:w-72 md:border-t-0 md:border-l">
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <div
                  className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-2 bg-white shadow-xs"
                  style={{ borderColor: selectedMaterial.accentColor }}
                >
                  <MaterialIconBadge
                    materialId={selectedMaterial.id}
                    sizeClass="h-13 w-13"
                    alt={selectedMaterial.name}
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1">
                    <span className={`rounded-md px-1.5 py-0.5 text-[9px] font-black ${selectedRankMeta.badge}`}>
                      {selectedRankMeta.tag}
                    </span>
                    <span className="rounded-md bg-[#FDEBD2] px-1.5 py-0.5 text-[9px] font-black text-[#9A5B25]">
                      {CATEGORY_LABELS[selectedMaterial.category]}
                    </span>
                  </div>
                  <h3 className="mt-1 truncate text-base font-black text-[#4A3728]">
                    {selectedMaterial.name}
                  </h3>
                  <div className="tabular-nums text-xs font-extrabold text-[#B45309]">
                    当前持有：{selectedCount}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-[#EEDCC5] bg-[#FFFDF9] p-3 text-xs font-semibold leading-relaxed text-[#5C3D2E]">
                {selectedMaterial.description}
              </div>

              <div className="space-y-2 text-[11px]">
                <div className="rounded-xl border border-[#EEDCC5] bg-[#FFF8EE] p-2.5">
                  <div className="font-black text-[#9A5B25]">用途说明</div>
                  <div className="mt-0.5 font-medium leading-relaxed text-[#5C3D2E]">
                    {selectedHint.usage}
                  </div>
                </div>
                <div className="rounded-xl border border-[#EEDCC5] bg-[#FFF8EE] p-2.5">
                  <div className="font-black text-[#9A5B25]">获取途径</div>
                  <div className="mt-0.5 font-medium leading-relaxed text-[#5C3D2E]">
                    {selectedMaterial.sourceHint ?? selectedHint.acquisition}
                  </div>
                </div>
              </div>
            </div>

            {(onGoShop || onGoOperators) && (
              <div className="flex flex-col gap-2 pt-2">
                {onGoOperators && (
                  <button
                    type="button"
                    onClick={() => {
                      soundManager.playUiClick();
                      onClose();
                      onGoOperators();
                    }}
                    className="dessert-btn-jelly w-full cursor-pointer rounded-xl border-2 border-[#E59856] bg-[#FFFDF9] py-2 text-xs font-black text-[#5C3D2E] hover:bg-[#FDEBD2]"
                  >
                    前往干员档案养成
                  </button>
                )}
                {onGoShop && (
                  <button
                    type="button"
                    onClick={() => {
                      soundManager.playUiClick();
                      onClose();
                      onGoShop();
                    }}
                    className="dessert-btn-jelly w-full cursor-pointer rounded-xl border-2 border-[#D97706] bg-gradient-to-r from-[#FEF08A] to-[#FAD6A5] py-2 text-xs font-black text-[#5C3D2E] shadow-xs"
                  >
                    前往补给商店兑换
                  </button>
                )}
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
