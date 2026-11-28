import { useMemo, useState } from 'react';
import { ArrowLeft, Backpack, Coins, Gift, Lock, ScrollText, Sparkles, Star, Ticket } from 'lucide-react';
import { UI_MATERIAL_ICONS } from '../assets/uiAssets';
import { soundManager } from '../audio/SoundManager';
import { DEFAULT_BANNERS, defaultGachaRegistry, rollGacha, unlockBanner } from '../data/gacha';
import { getMaterial } from '../data/materials';
import { OPERATORS } from '../data/operators';
import type { GameSaveData } from '../data/saveStore';
import { SHOP_ITEMS, purchaseShopItem } from '../data/shop';
import type {
  GachaBannerDef,
  GachaPoolType,
  GachaPullRecord,
  GachaPullResult,
  OperatorDef,
  ShopItemDef,
} from '../data/types';
import { OperatorAvatar } from './OperatorAvatar';
import { WarehouseModal } from './WarehouseModal';

export interface ShopAndGachaViewProps {
  saveData: GameSaveData;
  onUpdateSave: (nextSave: GameSaveData) => void;
  onBack: () => void;
}

type ViewTab = 'recruit' | 'shop';
type ShopFilter = 'all' | 'material' | 'gift' | 'spark';

const POOL_LABELS: Record<GachaPoolType, string> = {
  starter: '新手特惠',
  standard: '常驻池',
  rate_up: '限时 UP',
};

const SHOP_FILTERS: { id: ShopFilter; label: string }[] = [
  { id: 'all', label: '全部商品' },
  { id: 'material', label: '养成素材 (代币)' },
  { id: 'gift', label: '好感礼物' },
  { id: 'spark', label: '晶核直兑 (溢彩晶核)' },
];

function operatorFor(id: string): OperatorDef | undefined {
  return OPERATORS.find((operator) => operator.id === id);
}

function RarityStars({ rarity }: { rarity: GachaPullRecord['rarity'] }) {
  return (
    <span className="inline-flex items-center gap-0.5 text-[#D97706]">
      {Array.from({ length: rarity }, (_, index) => (
        <Star key={index} className="h-3 w-3 fill-[#FACC15] text-[#D97706]" />
      ))}
    </span>
  );
}

function recordStatus(record: GachaPullRecord): { label: string; tone: string } {
  if (record.isNew) return { label: 'NEW! 新伙伴', tone: 'bg-[#ECFDF5] text-[#047857]' };
  if (record.convertedPotential) {
    return { label: `潜能 +1 (+${record.refundedTokens} 代币)`, tone: 'bg-[#EFF6FF] text-[#1D4ED8]' };
  }
  return {
    label: `满潜溢出 (+${record.overflowSparkTokens} 晶核 +材料)`,
    tone: 'bg-[#FEF3C7] text-[#92400E]',
  };
}

function matchesShopFilter(item: ShopItemDef, filter: ShopFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'gift') return item.category === 'gift';
  if (filter === 'spark') return item.currency === 'sparkTokens';
  return item.category === 'material' || item.category === 'ticket';
}

export function ShopAndGachaView({ saveData, onUpdateSave, onBack }: ShopAndGachaViewProps) {
  const [tab, setTab] = useState<ViewTab>('recruit');
  const [selectedBannerId, setSelectedBannerId] = useState<string>(DEFAULT_BANNERS[0].id);
  const [shopFilter, setShopFilter] = useState<ShopFilter>('all');
  const [pullResult, setPullResult] = useState<GachaPullResult | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showWarehouseModal, setShowWarehouseModal] = useState(false);

  const activeBanner: GachaBannerDef =
    DEFAULT_BANNERS.find((banner) => banner.id === selectedBannerId) ?? DEFAULT_BANNERS[0];
  const bannerState = saveData.bannerStates[activeBanner.id];
  const isLocked =
    activeBanner.unlockTicketCost > 0 && !saveData.unlockedBannerIds.includes(activeBanner.id);

  const pool = useMemo(
    () => defaultGachaRegistry.listPlayableOperatorsForBanner(activeBanner, OPERATORS),
    [activeBanner],
  );
  const featuredOperators = useMemo(() => {
    const featuredIds = new Set([
      ...activeBanner.rateUpOperatorIds,
      ...activeBanner.featuredRarity6Ids,
      ...activeBanner.featuredRarity5Ids,
    ]);
    const featured = pool.filter((operator) => featuredIds.has(operator.id));
    return featured.length > 0 ? featured : pool.slice(0, 6);
  }, [activeBanner, pool]);

  const visibleShopItems = useMemo(
    () => SHOP_ITEMS.filter((item) => matchesShopFilter(item, shopFilter)),
    [shopFilter],
  );
  const recentHistory = saveData.gachaHistory.slice().reverse().slice(0, 20);

  const handleUnlock = () => {
    soundManager.playUiClick();
    const result = unlockBanner(activeBanner.id, saveData);
    if (result.ok) {
      onUpdateSave(result.nextSave);
      setNotice(null);
    } else {
      setNotice(result.reason);
    }
  };

  const handlePull = (count: 1 | 10) => {
    soundManager.playUiClick();
    const result = rollGacha({ banner: activeBanner, save: saveData, count, operatorCatalog: OPERATORS });
    if (result.ok) {
      onUpdateSave(result.nextSave);
      setPullResult(result.result);
      setNotice(null);
    } else {
      setNotice(result.reason);
    }
  };

  const handlePurchase = (item: ShopItemDef, quantity: number) => {
    soundManager.playUiClick();
    const result = purchaseShopItem(saveData, item.id, quantity, OPERATORS);
    if (result.ok) {
      onUpdateSave(result.nextSave);
      setNotice(null);
    } else {
      setNotice(result.reason);
    }
  };

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-gradient-to-b from-[#FFF9F0] to-[#F7E3CC] text-[#4A3728]">
      <header className="dessert-topbar flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 backdrop-blur-md">
        <div className="flex items-center gap-3">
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
          <div>
            <h1 className="text-lg font-black text-[#4A3728]">风味招募与补给商店</h1>
            <p className="text-[11px] font-medium text-[#8C6D56]">
              招募新的甜品伙伴，或使用代币兑换养成补给
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-black text-[#8C6D56]">
          <button
            type="button"
            onClick={() => {
              soundManager.playUiClick();
              setShowWarehouseModal(true);
            }}
            className="dessert-chip-pill flex cursor-pointer items-center gap-1.5 rounded-full border-2 border-[#E59856] bg-[#FFFDF9] px-3 py-1 text-[#5C3D2E] shadow-2xs hover:bg-[#FDEBD2]"
            title="打开仓库查看所有已持有养成素材"
          >
            <Backpack className="h-3.5 w-3.5 text-[#D97706]" />
            <span>仓库背包</span>
          </button>
          <span className="dessert-chip-pill flex items-center gap-1.5 rounded-full border border-[#E2C7A8] bg-[#FFF8EC] px-3 py-1 shadow-2xs">
            <img
              src={UI_MATERIAL_ICONS['progression-token']}
              alt="甜点代币"
              className="h-4 w-4 object-contain"
              draggable={false}
            />
            甜点代币 <span className="tabular-nums text-[#B45309]">{saveData.progressionTokens}</span>
          </span>
          <span className="dessert-chip-pill flex items-center gap-1.5 rounded-full border border-[#E2C7A8] bg-[#FFF8EC] px-3 py-1 shadow-2xs">
            <Ticket className="h-4 w-4 text-[#0284C7]" />
            卡池解锁券 <span className="tabular-nums text-[#0369A1]">{saveData.gachaUnlockTickets}</span>
          </span>
          <span className="dessert-chip-pill flex items-center gap-1.5 rounded-full border border-[#E2C7A8] bg-[#FFF8EC] px-3 py-1 shadow-2xs">
            <Sparkles className="h-4 w-4 text-[#7E22CE]" />
            溢彩晶核 <span className="tabular-nums text-[#6B21A8]">{saveData.sparkTokens}</span>
          </span>
        </div>
      </header>

      <div className="mx-auto w-full max-w-6xl px-6 pt-4">
        <div className="flex flex-wrap items-center gap-2">
          {([
            { id: 'recruit', label: '干员风味招募（抽卡）' },
            { id: 'shop', label: '补给与晶核商店' },
          ] as const).map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => {
                soundManager.playUiClick();
                setTab(entry.id);
              }}
              className={`dessert-btn-jelly cursor-pointer rounded-2xl border-2 px-4 py-1.5 text-sm font-black ${
                tab === entry.id
                  ? 'border-[#D97706] bg-[#FFFDF9] text-[#5C3D2E] shadow-sm'
                  : 'border-[#E6CDB2] bg-[#FFFBF5]/80 text-[#8C6D56] hover:border-[#E59856]'
              }`}
            >
              {entry.label}
            </button>
          ))}
        </div>
        {notice && (
          <div className="mt-3 rounded-2xl border-2 border-[#FCA5A5] bg-[#FEF2F2] px-4 py-2 text-xs font-bold text-[#B91C1C]">
            {notice}
          </div>
        )}
      </div>

      <main className={`dessert-scroll mx-auto w-full max-w-6xl flex-1 overflow-y-auto p-6 ${tab === 'recruit' ? '' : 'hidden'}`}>
        <div className="flex gap-6">
          <section className="flex w-72 shrink-0 flex-col gap-3">
            {DEFAULT_BANNERS.map((banner) => {
              const locked =
                banner.unlockTicketCost > 0 && !saveData.unlockedBannerIds.includes(banner.id);
              const active = banner.id === activeBanner.id;
              return (
                <button
                  key={banner.id}
                  type="button"
                  onClick={() => {
                    soundManager.playUiClick();
                    setSelectedBannerId(banner.id);
                    setPullResult(null);
                    setNotice(null);
                  }}
                  style={{ borderLeftColor: banner.accentColor }}
                  className={`dessert-btn-jelly flex cursor-pointer flex-col gap-2 rounded-3xl border-3 border-l-8 p-4 text-left ${
                    active
                      ? 'border-[#D97706] bg-[#FFFDF9] shadow-md'
                      : 'border-[#E6CDB2] bg-[#FFFBF5]/85 hover:border-[#E59856]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="rounded-xl bg-[#FAD6A5] px-2.5 py-0.5 text-[11px] font-black text-[#5C3D2E]">
                      {POOL_LABELS[banner.poolType]}
                    </span>
                    {locked ? (
                      <span className="flex items-center gap-1 rounded-full bg-[#FEF2F2] px-2 py-0.5 text-[10px] font-black text-[#B91C1C]">
                        <Lock className="h-3 w-3" /> 需 {banner.unlockTicketCost} 券
                      </span>
                    ) : (
                      <span className="rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-black text-[#047857]">
                        已开启
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-black text-[#4A3728]">{banner.name}</div>
                  <div className="text-[11px] font-semibold text-[#8C6D56]">{banner.subtitle}</div>
                </button>
              );
            })}
          </section>

          <section className="flex min-w-0 flex-1 flex-col gap-4 rounded-3xl border-3 border-[#E2C7A8] bg-[#FFFDF9]/95 p-6 shadow-lg">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-[#F3E1CC] pb-4">
              <div className="max-w-lg">
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <span className="rounded-xl bg-[#FAD6A5] px-2.5 py-0.5 text-xs font-black text-[#5C3D2E]">
                    {POOL_LABELS[activeBanner.poolType]}
                  </span>
                  <h2 className="text-2xl font-black text-[#4A3728]">{activeBanner.name}</h2>
                  <span className="text-xs font-bold text-[#9A5B25]">{activeBanner.subtitle}</span>
                </div>
                <p className="text-xs font-medium leading-relaxed text-[#6B4F3B]">
                  {activeBanner.description}
                </p>
              </div>
              <div className="flex flex-col items-end gap-1 text-[11px] font-bold text-[#8C6D56]">
                <span className="tabular-nums">已垫 6★ {bannerState?.pullsSinceSixStar ?? 0}/40</span>
                <span className="tabular-nums">5★保底 {bannerState?.pullsSinceFiveStar ?? 0}/10</span>
                {bannerState?.guaranteedFeaturedNext && (
                  <span className="rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[10px] font-black text-[#92400E]">
                    下发必中当期UP!
                  </span>
                )}
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-center gap-1.5 text-xs font-black text-[#8C6D56]">
                <Sparkles className="h-4 w-4 text-[#D97706]" />
                本期推荐干员
              </div>
              <div className="flex flex-wrap gap-2.5">
                {featuredOperators.map((operator) => (
                  <div
                    key={operator.id}
                    className="flex items-center gap-2 rounded-2xl border-2 border-[#F3E1CC] bg-[#FFF8EE] px-3 py-2"
                  >
                    <OperatorAvatar visual={operator.visual} name={operator.name} size={38} />
                    <div>
                      <div className="text-xs font-black text-[#4A3728]">{operator.name}</div>
                      <div className="text-[10px] font-bold text-[#9A5B25]">
                        {'★'.repeat(operator.rarity ?? 5)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {isLocked ? (
              <div className="flex flex-col items-center gap-3 rounded-3xl border-2 border-dashed border-[#FCA5A5] bg-[#FFF5F5] px-6 py-8 text-center">
                <Lock className="h-8 w-8 text-[#DC2626]" />
                <p className="text-sm font-black text-[#991B1B]">该限定卡池尚未解锁</p>
                <p className="text-xs font-semibold text-[#B45309]">
                  消耗 {activeBanner.unlockTicketCost} 张卡池解锁券即可开启本期招募
                </p>
                <button
                  type="button"
                  onClick={handleUnlock}
                  className="dessert-btn-jelly dessert-btn-shine cursor-pointer rounded-2xl border-3 border-[#D97706] bg-gradient-to-r from-[#FEF08A] to-[#FAD6A5] px-6 py-2 text-sm font-black text-[#5C3D2E] shadow-md"
                >
                  使用 1 张解锁券开启卡池
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => handlePull(1)}
                  className="dessert-btn-jelly cursor-pointer rounded-2xl border-3 border-[#E59856] bg-[#FFF8EC] px-5 py-2.5 text-sm font-black text-[#5C3D2E] shadow-sm hover:bg-[#FDEBD2]"
                >
                  单抽 · {activeBanner.singlePullCost} 代币
                </button>
                <button
                  type="button"
                  onClick={() => handlePull(10)}
                  className="dessert-btn-jelly dessert-btn-shine cursor-pointer rounded-2xl border-3 border-[#D97706] bg-gradient-to-r from-[#FEF08A] via-[#FDE047] to-[#FAD6A5] px-6 py-2.5 text-sm font-black text-[#5C3D2E] shadow-md"
                >
                  十连招募 · {activeBanner.tenPullCost} 代币
                </button>
                <span className="flex items-center gap-1 text-[11px] font-bold text-[#8C6D56]">
                  <Coins className="h-3.5 w-3.5 text-[#D97706]" />
                  当前持有 {saveData.progressionTokens} 甜点代币
                </span>
              </div>
            )}

            {pullResult && (
              <div className="rounded-3xl border-2 border-[#E59856] bg-[#FFFBEB] p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-1.5 text-sm font-black text-[#5C3D2E]">
                    <Sparkles className="h-4 w-4 text-[#D97706]" />
                    招募结果 · 本次共鸣 {pullResult.records.length} 位
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 text-[10px] font-black">
                    <span className="rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[#047857]">
                      返还代币 +{pullResult.refundedTokens}
                    </span>
                    <span className="rounded-full bg-[#F3E8FF] px-2 py-0.5 text-[#6B21A8]">
                      获得晶核 +{pullResult.gainedSparkTokens}
                    </span>
                    {Object.entries(pullResult.bonusMaterials).map(([materialId, quantity]) => (
                      <span
                        key={materialId}
                        className="flex items-center gap-1 rounded-full bg-[#FFF7ED] px-2 py-0.5 text-[#9A5B25]"
                      >
                        <img
                          src={UI_MATERIAL_ICONS[materialId] ?? getMaterial(materialId)?.iconUrl ?? ''}
                          alt=""
                          className="h-3.5 w-3.5 object-contain"
                          draggable={false}
                        />
                        {getMaterial(materialId)?.name ?? materialId} ×{quantity}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {pullResult.records.map((record) => {
                    const operator = operatorFor(record.operatorId);
                    const status = recordStatus(record);
                    return (
                      <div
                        key={record.id}
                        className="flex items-center gap-2.5 rounded-2xl border-2 border-[#F3E1CC] bg-[#FFFDF9] p-2.5"
                      >
                        {operator ? (
                          <OperatorAvatar visual={operator.visual} name={operator.name} size={44} />
                        ) : (
                          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FDEBD2] text-lg font-black text-[#9A5B25]">
                            ?
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-xs font-black text-[#4A3728]">
                              {operator?.name ?? record.operatorId}
                            </span>
                            <RarityStars rarity={record.rarity} />
                          </div>
                          <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-black ${status.tone}`}>
                            {status.label}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="border-t-2 border-[#F3E1CC] pt-3">
              <h3 className="mb-2 flex items-center gap-1.5 text-xs font-black text-[#8C6D56]">
                <ScrollText className="h-4 w-4 text-[#D97706]" />
                最近招募记录（{recentHistory.length}）
              </h3>
              <div className="dessert-scroll flex max-h-52 flex-col gap-1.5 overflow-y-auto pr-1">
                {recentHistory.length === 0 && (
                  <p className="rounded-xl bg-[#FFF8EE] px-3 py-2 text-[11px] font-semibold text-[#9A5B25]">
                    还没有招募记录，先去抽一发试试手气吧~
                  </p>
                )}
                {recentHistory.map((record) => {
                  const operator = operatorFor(record.operatorId);
                  const status = recordStatus(record);
                  return (
                    <div
                      key={record.id}
                      className="flex items-center justify-between gap-2 rounded-xl bg-[#FFF8EE] px-3 py-1.5"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <RarityStars rarity={record.rarity} />
                        <span className="truncate text-[11px] font-black text-[#4A3728]">
                          {operator?.name ?? record.operatorId}
                        </span>
                      </div>
                      <span className="shrink-0 text-[10px] font-bold text-[#9A5B25]">{status.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </div>
      </main>

      <main className={`dessert-scroll mx-auto w-full max-w-6xl flex-1 overflow-y-auto p-6 ${tab === 'shop' ? '' : 'hidden'}`}>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {SHOP_FILTERS.map((filter) => (
            <button
              key={filter.id}
              type="button"
              onClick={() => {
                soundManager.playUiClick();
                setShopFilter(filter.id);
              }}
              className={`dessert-chip-pill cursor-pointer rounded-full border-2 px-3.5 py-1 text-xs font-black ${
                shopFilter === filter.id
                  ? 'border-[#D97706] bg-[#FFFDF9] text-[#5C3D2E] shadow-sm'
                  : 'border-[#E6CDB2] bg-[#FFFBF5]/80 text-[#8C6D56] hover:border-[#E59856]'
              }`}
            >
              {filter.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visibleShopItems.map((item) => {
            const purchased = saveData.shopPurchases[item.id] ?? 0;
            const remaining = item.maxPurchases === undefined ? Infinity : Math.max(0, item.maxPurchases - purchased);
            const balance = saveData[item.currency];
            const operator = item.rewardOperatorId ? operatorFor(item.rewardOperatorId) : undefined;
            const material = item.rewardMaterialId ? getMaterial(item.rewardMaterialId) : undefined;
            const iconUrl = item.rewardMaterialId
              ? UI_MATERIAL_ICONS[item.rewardMaterialId] ?? material?.iconUrl
              : undefined;
            const owned = item.rewardOperatorId ? Boolean(saveData.ownedOperators[item.rewardOperatorId]) : false;
            const potential = item.rewardOperatorId
              ? saveData.operatorGrowth[item.rewardOperatorId]?.potential ?? 0
              : 0;
            const canBuy = (quantity: number) => remaining >= quantity && balance >= item.price * quantity;

            return (
              <div
                key={item.id}
                style={{ borderTopColor: item.accentColor }}
                className="flex flex-col gap-2.5 rounded-3xl border-3 border-t-8 border-[#E6CDB2] bg-[#FFFDF9] p-4 shadow-sm"
              >
                <div className="flex items-start gap-2.5">
                  {item.category === 'operator' && operator ? (
                    <OperatorAvatar visual={operator.visual} name={operator.name} size={44} />
                  ) : iconUrl ? (
                    <img
                      src={iconUrl}
                      alt={item.name}
                      className="h-11 w-11 shrink-0 object-contain"
                      draggable={false}
                    />
                  ) : item.category === 'ticket' ? (
                    <Ticket className="h-9 w-9 shrink-0 text-[#0284C7]" />
                  ) : (
                    <Gift className="h-9 w-9 shrink-0 text-[#EC4899]" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-1">
                      <h3 className="text-sm font-black text-[#4A3728]">{item.name}</h3>
                      {item.maxPurchases !== undefined && (
                        <span className="shrink-0 rounded-full bg-[#FDEBD2] px-2 py-0.5 text-[10px] font-black text-[#9A5B25]">
                          已购 {purchased} / {item.maxPurchases}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[10px] font-semibold leading-snug text-[#785A43]">
                      {item.description}
                    </p>
                  </div>
                </div>

                {item.category === 'operator' && (
                  <span className="rounded-lg bg-[#FEF3C7] px-2 py-1 text-[10px] font-black text-[#92400E]">
                    {owned ? `已拥有 · 潜能 P${potential}` : '尚未拥有 · 兑换即刻招募'}
                  </span>
                )}

                <div className="mt-auto flex items-center justify-between gap-2 pt-1">
                  <span className="flex items-center gap-1 text-[11px] font-black text-[#9A5B25]">
                    {item.currency === 'sparkTokens' ? (
                      <Sparkles className="h-3.5 w-3.5 text-[#7E22CE]" />
                    ) : (
                      <img
                        src={UI_MATERIAL_ICONS['progression-token']}
                        alt=""
                        className="h-3.5 w-3.5 object-contain"
                        draggable={false}
                      />
                    )}
                    <span className="tabular-nums">{item.price}</span>
                    <span className="text-[10px] font-bold text-[#8C6D56]">
                      {item.currency === 'sparkTokens' ? '晶核' : '代币'}
                    </span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={!canBuy(1)}
                      onClick={() => handlePurchase(item, 1)}
                      className="dessert-chip-pill cursor-pointer rounded-xl border-2 border-[#E59856] bg-[#FFF8EC] px-2.5 py-1 text-[11px] font-black text-[#5C3D2E] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      ×1
                    </button>
                    <button
                      type="button"
                      disabled={!canBuy(5)}
                      onClick={() => handlePurchase(item, 5)}
                      className="dessert-chip-pill cursor-pointer rounded-xl border-2 border-[#D97706] bg-[#FDEBD2] px-2.5 py-1 text-[11px] font-black text-[#5C3D2E] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      ×5
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </main>

      <WarehouseModal
        isOpen={showWarehouseModal}
        onClose={() => setShowWarehouseModal(false)}
        saveData={saveData}
      />
    </div>
  );
}
