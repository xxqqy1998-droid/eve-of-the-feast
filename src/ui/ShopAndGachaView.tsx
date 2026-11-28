import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Backpack,
  Bug,
  Coins,
  Eye,
  Gift,
  Lock,
  Minus,
  Plus,
  ScrollText,
  Sparkles,
  Star,
  Ticket,
  X,
} from 'lucide-react';
import { getGachaBannerArt, getRoleBadgeIcon, UI_MATERIAL_ICONS } from '../assets/uiAssets';
import { soundManager } from '../audio/SoundManager';
import { ENABLE_DEV_GM } from '../config/devFlags';
import { getArchetype } from '../data/archetypes';
import {
  computeBannerOdds,
  DEFAULT_BANNERS,
  rollGacha,
  unlockBanner,
} from '../data/gacha';
import { ROLE_SHORT_LABELS } from '../data/labels';
import { getMaterial } from '../data/materials';
import { OPERATORS } from '../data/operators';
import type { GameSaveData } from '../data/saveStore';
import { purchaseShopItem, SHOP_ITEMS } from '../data/shop';
import type {
  GachaBannerDef,
  GachaPoolType,
  GachaPullRecord,
  GachaPullResult,
  OperatorDef,
  OperatorRarity,
  ShopItemDef,
} from '../data/types';
import { GmDebugModal } from './GmDebugModal';
import { OperatorAvatar } from './OperatorAvatar';
import { OperatorPortrait } from './OperatorPortrait';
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

function RarityStars({ rarity }: { rarity: OperatorRarity }) {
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
  const [showOddsModal, setShowOddsModal] = useState(false);
  const [showGmModal, setShowGmModal] = useState(false);
  const [confirmItem, setConfirmItem] = useState<{ item: ShopItemDef; initialQty: number } | null>(
    null,
  );

  const activeBanner: GachaBannerDef =
    DEFAULT_BANNERS.find((banner) => banner.id === selectedBannerId) ?? DEFAULT_BANNERS[0];
  const bannerState = saveData.bannerStates[activeBanner.id];
  const isLocked =
    activeBanner.unlockTicketCost > 0 && !saveData.unlockedBannerIds.includes(activeBanner.id);

  const bannerOdds = useMemo(
    () => computeBannerOdds(activeBanner, OPERATORS, bannerState),
    [activeBanner, bannerState],
  );

  const showcaseOperators = useMemo(() => {
    const rateUpEntries = bannerOdds.operatorOdds.filter((entry) => entry.isRateUp);
    if (rateUpEntries.length > 0) return rateUpEntries;
    return bannerOdds.operatorOdds.slice(0, 6);
  }, [bannerOdds]);

  const compositePortraits = useMemo(() => {
    if (activeBanner.poolType === 'rate_up') return [];
    if (activeBanner.id === 'banner-starter') {
      return [OPERATORS[0], OPERATORS[1]].filter(Boolean);
    }
    return [OPERATORS[4], OPERATORS[5]].filter(Boolean);
  }, [activeBanner.id, activeBanner.poolType]);

  const visibleShopItems = useMemo(
    () => SHOP_ITEMS.filter((item) => matchesShopFilter(item, shopFilter)),
    [shopFilter],
  );
  const recentHistory = saveData.gachaHistory.slice().reverse().slice(0, 20);
  const threeStarPityCount = bannerState?.pullsSinceThreeStar ?? bannerState?.pullsSinceSixStar ?? 0;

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

  const executeConfirmedPurchase = (item: ShopItemDef, quantity: number) => {
    soundManager.playUiClick();
    const result = purchaseShopItem(saveData, item.id, quantity, OPERATORS);
    if (result.ok) {
      onUpdateSave(result.nextSave);
      setConfirmItem(null);
      setNotice(`已成功兑换「${item.name}」×${quantity}`);
    } else {
      setConfirmItem(null);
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
              招募新甜品伙伴、查看卡池概率明细或使用晶核代币兑换养成补给
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-black text-[#8C6D56]">
          {ENABLE_DEV_GM && (
            <button
              type="button"
              onClick={() => {
                soundManager.playUiClick();
                setShowGmModal(true);
              }}
              className="dessert-chip-pill flex cursor-pointer items-center gap-1 rounded-full border-2 border-[#8B5CF6] bg-[#F5F3FF] px-3 py-1 text-[#5B21B6] shadow-2xs hover:bg-[#EDE9FE]"
              title="开发者 GM 测试工具（正式封包不保留）"
            >
              <Bug className="h-3.5 w-3.5" />
              <span>GM</span>
            </button>
          )}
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
          <div className="mt-3 rounded-2xl border-2 border-[#FCD34D] bg-[#FFFBEB] px-4 py-2 text-xs font-bold text-[#92400E]">
            {notice}
          </div>
        )}
      </div>

      {/* ────────────────── RECRUIT / GACHA TAB ────────────────── */}
      <main
        className={`dessert-scroll mx-auto w-full max-w-6xl flex-1 overflow-y-auto p-6 ${
          tab === 'recruit' ? '' : 'hidden'
        }`}
      >
        <div className="flex flex-col gap-5 lg:flex-row">
          {/* Left Banner Cards with Visual Art Strips */}
          <section className="flex w-full shrink-0 flex-col gap-3 lg:w-76">
            {DEFAULT_BANNERS.map((banner) => {
              const locked =
                banner.unlockTicketCost > 0 && !saveData.unlockedBannerIds.includes(banner.id);
              const active = banner.id === activeBanner.id;
              const bannerArt = getGachaBannerArt(banner.id, banner.bannerPoster);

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
                  className={`dessert-btn-jelly relative flex cursor-pointer flex-col gap-1.5 overflow-hidden rounded-3xl border-3 border-l-8 p-4 text-left transition ${
                    active
                      ? 'border-[#D97706] bg-[#FFFDF9] shadow-md'
                      : 'border-[#E6CDB2] bg-[#FFFBF5]/90 hover:border-[#E59856]'
                  }`}
                >
                  {/* Visual Scenic Thumbnail Strip */}
                  <img
                    src={bannerArt}
                    alt=""
                    className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right opacity-28"
                    draggable={false}
                  />
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(90deg, rgba(255,253,249,0.96) 0%, rgba(255,253,249,0.88) 58%, rgba(255,253,249,0.35) 100%)',
                    }}
                  />

                  <div className="relative z-10 flex items-center justify-between gap-2">
                    <span
                      className={`rounded-xl px-2.5 py-0.5 text-[11px] font-black ${
                        banner.poolType === 'rate_up'
                          ? 'bg-[#FFE4E6] text-[#E11D48]'
                          : 'bg-[#FAD6A5] text-[#5C3D2E]'
                      }`}
                    >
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
                  <div className="relative z-10 text-sm font-black text-[#4A3728]">{banner.name}</div>
                  <div className="relative z-10 text-[11px] font-bold text-[#785A43]">
                    {banner.subtitle}
                  </div>
                </button>
              );
            })}
          </section>

          {/* Right Banner Showcase */}
          <section className="flex min-w-0 flex-1 flex-col gap-4 rounded-3xl border-3 border-[#E2C7A8] bg-[#FFFDF9]/95 p-5 shadow-lg">
            {/* Widescreen Banner Key-Art Poster Stage */}
            <div className="relative min-h-[15.5rem] overflow-hidden rounded-3xl border-2 border-[#E6CDB2] shadow-sm">
              <img
                src={getGachaBannerArt(activeBanner.id, activeBanner.bannerPoster)}
                alt={activeBanner.name}
                className="absolute inset-0 h-full w-full object-cover object-[72%_24%]"
                draggable={false}
              />

              {/* Composited Standing Portraits for Starter & Standard Scenery Backdrops */}
              {compositePortraits.length > 0 && (
                <div className="pointer-events-none absolute inset-y-0 right-2 flex w-[56%] items-end justify-end overflow-hidden">
                  {compositePortraits.map((op, idx) => (
                    <div
                      key={op.id}
                      className={`relative h-[108%] ${
                        idx === 0 ? '-mr-14 z-10 translate-y-2' : 'z-0 translate-y-3 opacity-95'
                      }`}
                    >
                      <OperatorPortrait
                        portraitId={op.visual.portraitId}
                        visual={op.visual}
                        name={op.name}
                        className="h-full w-auto object-contain drop-shadow-[0_10px_22px_rgba(40,25,18,0.45)]"
                        fallbackSize={160}
                      />
                    </div>
                  ))}
                </div>
              )}

              {/* Left Scrim & Poster Overlay Copy */}
              <div
                className="relative z-20 flex h-full min-h-[15.5rem] flex-col justify-between p-5"
                style={{
                  background:
                    'linear-gradient(90deg, rgba(25,16,12,0.82) 0%, rgba(35,22,16,0.68) 44%, rgba(35,22,16,0.12) 74%, rgba(35,22,16,0) 100%)',
                }}
              >
                <div className="max-w-md space-y-2 text-white">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-3 py-0.5 text-[11px] font-black shadow-xs ${
                        activeBanner.poolType === 'rate_up'
                          ? 'bg-[#E11D48] text-white'
                          : 'bg-[#F59E0B] text-white'
                      }`}
                    >
                      {POOL_LABELS[activeBanner.poolType]}
                    </span>
                    {activeBanner.poolType === 'rate_up' && (
                      <span className="rounded-full bg-[#FEF08A] px-2.5 py-0.5 text-[10px] font-black text-[#854D0E]">
                        当期 UP 占对应星级 50% 出率
                      </span>
                    )}
                    {bannerState?.guaranteedFeaturedNext && (
                      <span className="rounded-full bg-[#FB7185] px-2.5 py-0.5 text-[10px] font-black text-white">
                        下个 ★3 必中当期 UP!
                      </span>
                    )}
                  </div>

                  <h2 className="text-2xl font-black tracking-tight drop-shadow-sm">
                    {activeBanner.name}
                  </h2>
                  <p className="text-xs font-semibold leading-relaxed text-[#FDEBD2]">
                    {activeBanner.description}
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-black text-white">
                    <span className="tabular-nums rounded-full bg-black/45 px-3 py-1 backdrop-blur-xs">
                      已垫 ★3：{threeStarPityCount} / 40
                    </span>
                    {bannerOdds.tierSummary
                      .filter((t) => t.inPool)
                      .map((t) => (
                        <span
                          key={t.rarity}
                          className="tabular-nums rounded-full bg-white/18 px-2.5 py-1 backdrop-blur-xs"
                        >
                          ★{t.rarity} {t.ratePct}%
                        </span>
                      ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      soundManager.playUiClick();
                      setShowOddsModal(true);
                    }}
                    className="dessert-chip-pill flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-[#FEF08A] bg-[#FFFDF9]/95 px-3.5 py-1.5 text-xs font-black text-[#5C3D2E] shadow-md hover:bg-[#FEF9C3]"
                  >
                    <Eye className="h-3.5 w-3.5 text-[#E11D48]" />
                    <span>卡池详情与概率</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Concrete Rate-Up & Pool Odds Preview */}
            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs font-black text-[#5C3D2E]">
                <span className="flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-[#D97706]" />
                  {activeBanner.poolType === 'rate_up'
                    ? '当期概率提升（UP）干员与实时单抽占比'
                    : '本池可招募干员与实时单抽概率'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    soundManager.playUiClick();
                    setShowOddsModal(true);
                  }}
                  className="cursor-pointer text-[11px] font-black text-[#E11D48] underline"
                >
                  查看全部 {bannerOdds.operatorOdds.length} 名干员概率 →
                </button>
              </div>
              <div className="flex flex-wrap gap-2.5">
                {showcaseOperators.map((entry) => (
                  <div
                    key={entry.operator.id}
                    className={`flex items-center gap-2 rounded-2xl border-2 px-3 py-2 ${
                      entry.isRateUp
                        ? 'border-[#FB7185] bg-[#FFF1F2] shadow-2xs'
                        : 'border-[#F3E1CC] bg-[#FFF8EE]'
                    }`}
                  >
                    <OperatorAvatar
                      visual={entry.operator.visual}
                      name={entry.operator.name}
                      size={40}
                    />
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`text-xs font-black ${
                            entry.isRateUp ? 'text-[#BE123C]' : 'text-[#4A3728]'
                          }`}
                        >
                          {entry.operator.name}
                        </span>
                        {entry.isRateUp && (
                          <span className="rounded bg-[#E11D48] px-1.5 py-0.2 text-[9px] font-black text-white">
                            UP!
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[10px] font-black">
                        <RarityStars rarity={entry.rarity} />
                        <span
                          className={`tabular-nums ${
                            entry.isRateUp ? 'text-[#E11D48]' : 'text-[#9A5B25]'
                          }`}
                        >
                          {entry.ratePct.toFixed(2)}%
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {isLocked ? (
              <div className="flex flex-col items-center gap-3 rounded-3xl border-2 border-dashed border-[#FCA5A5] bg-[#FFF5F5] px-6 py-7 text-center">
                <Lock className="h-8 w-8 text-[#DC2626]" />
                <p className="text-sm font-black text-[#991B1B]">该限时 UP 卡池尚未解锁</p>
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
                        className={`flex items-center gap-2.5 rounded-2xl border-2 p-2.5 ${
                          record.rarity === 3
                            ? 'border-[#F59E0B] bg-[#FEF3C7]/60'
                            : 'border-[#F3E1CC] bg-[#FFFDF9]'
                        }`}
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
              <div className="dessert-scroll flex max-h-48 flex-col gap-1.5 overflow-y-auto pr-1">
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

      {/* ────────────────── SHOP TAB ────────────────── */}
      <main
        className={`dessert-scroll mx-auto w-full max-w-6xl flex-1 overflow-y-auto p-6 ${
          tab === 'shop' ? '' : 'hidden'
        }`}
      >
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
            const remaining =
              item.maxPurchases === undefined ? Infinity : Math.max(0, item.maxPurchases - purchased);
            const balance = saveData[item.currency];
            const operator = item.rewardOperatorId ? operatorFor(item.rewardOperatorId) : undefined;
            const material = item.rewardMaterialId ? getMaterial(item.rewardMaterialId) : undefined;
            const iconUrl = item.rewardMaterialId
              ? UI_MATERIAL_ICONS[item.rewardMaterialId] ?? material?.iconUrl
              : undefined;
            const owned = item.rewardOperatorId
              ? Boolean(saveData.ownedOperators[item.rewardOperatorId])
              : false;
            const potential = item.rewardOperatorId
              ? saveData.operatorGrowth[item.rewardOperatorId]?.potential ?? 0
              : 0;
            const opRarity: OperatorRarity = operator?.rarity ?? 2;
            const canBuy = (quantity: number) => remaining >= quantity && balance >= item.price * quantity;

            return (
              <div
                key={item.id}
                style={{ borderTopColor: item.accentColor }}
                className="flex flex-col gap-2.5 rounded-3xl border-3 border-t-8 border-[#E6CDB2] bg-[#FFFDF9] p-4 shadow-sm"
              >
                <div className="flex items-start gap-2.5">
                  {item.category === 'operator' && operator ? (
                    <OperatorAvatar visual={operator.visual} name={operator.name} size={46} />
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
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="text-sm font-black text-[#4A3728]">{item.name}</h3>
                        {item.category === 'operator' && operator && (
                          <RarityStars rarity={opRarity} />
                        )}
                      </div>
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
                  <span
                    className={`rounded-lg px-2 py-1 text-[10px] font-black ${
                      opRarity === 3
                        ? 'bg-[#FFE4E6] text-[#9F1239]'
                        : 'bg-[#FEF3C7] text-[#92400E]'
                    }`}
                  >
                    {opRarity === 3 ? '★3 精英 · ' : '★2 中坚 · '}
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
                      onClick={() => {
                        soundManager.playUiClick();
                        setConfirmItem({ item, initialQty: 1 });
                      }}
                      className="dessert-chip-pill cursor-pointer rounded-xl border-2 border-[#E59856] bg-[#FFF8EC] px-2.5 py-1 text-[11px] font-black text-[#5C3D2E] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      兑换 ×1
                    </button>
                    {remaining >= 5 && (
                      <button
                        type="button"
                        disabled={!canBuy(5)}
                        onClick={() => {
                          soundManager.playUiClick();
                          setConfirmItem({ item, initialQty: 5 });
                        }}
                        className="dessert-chip-pill cursor-pointer rounded-xl border-2 border-[#D97706] bg-[#FDEBD2] px-2.5 py-1 text-[11px] font-black text-[#5C3D2E] disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        ×5
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </main>

      {/* Modals */}
      <GachaOddsModal
        isOpen={showOddsModal}
        onClose={() => setShowOddsModal(false)}
        banner={activeBanner}
        odds={bannerOdds}
        ownedOperators={saveData.ownedOperators}
        threeStarPity={threeStarPityCount}
        guaranteedFeatured={Boolean(bannerState?.guaranteedFeaturedNext)}
      />

      {confirmItem && (
        <ShopPurchaseModal
          item={confirmItem.item}
          initialQty={confirmItem.initialQty}
          saveData={saveData}
          onClose={() => setConfirmItem(null)}
          onConfirm={(qty) => executeConfirmedPurchase(confirmItem.item, qty)}
        />
      )}

      <WarehouseModal
        isOpen={showWarehouseModal}
        onClose={() => setShowWarehouseModal(false)}
        saveData={saveData}
      />

      {ENABLE_DEV_GM && (
        <GmDebugModal
          isOpen={showGmModal}
          onClose={() => setShowGmModal(false)}
          saveData={saveData}
          onUpdateSave={onUpdateSave}
        />
      )}
    </div>
  );
}

/* ────────────────── Gacha Odds Breakdown Modal ────────────────── */

function GachaOddsModal({
  isOpen,
  onClose,
  banner,
  odds,
  ownedOperators,
  threeStarPity,
  guaranteedFeatured,
}: {
  isOpen: boolean;
  onClose: () => void;
  banner: GachaBannerDef;
  odds: ReturnType<typeof computeBannerOdds>;
  ownedOperators: Record<string, boolean>;
  threeStarPity: number;
  guaranteedFeatured: boolean;
}) {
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

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#3B261A]/55 p-4 backdrop-blur-xs"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${banner.name} 概率详情`}
        className="animate-dessert-pop flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border-3 border-[#E59856] bg-[#FFFDF9] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#EEDCC5] bg-gradient-to-r from-[#FFF1F2] via-[#FFF8EE] to-[#FEF3C7] px-5 py-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-black text-[#4A3728]">{banner.name} · 招募概率明细</h2>
              <span className="rounded-full bg-[#E11D48] px-2 py-0.5 text-[10px] font-black text-white">
                按星级由高到低排序
              </span>
            </div>
            <p className="mt-0.5 text-[11px] font-semibold text-[#785A43]">
              已垫 ★3：{threeStarPity}/40{guaranteedFeatured ? ' · 下个 ★3 必中当期 UP' : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              soundManager.playUiClick();
              onClose();
            }}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 border-[#E6CDB2] bg-white text-[#785A43]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="dessert-scroll-subtle space-y-4 overflow-y-auto p-5">
          {/* Pity Rules Box */}
          <div className="rounded-2xl border border-[#F3D19C] bg-[#FFF8EE] p-3 text-[11px] font-semibold leading-relaxed text-[#5C3D2E]">
            <div>• 稀有度阶梯概率：★3 基础出率 4.0%，连续 24 抽未出 ★3 后每抽递增加 6.0%，第 40 抽必得 ★3 精英干员。</div>
            <div>• 十连保底与 UP 机制：十连必得至少一位 ★2 中坚或以上干员；限时 UP 池中当期 UP 干员占对应星级总出率 50%（小保底歪出后下个 ★3 100% 必中当期 UP）。</div>
          </div>

          {/* Tier Summary Strip */}
          <div className="grid grid-cols-3 gap-2">
            {odds.tierSummary.map((tier) => (
              <div
                key={tier.rarity}
                className={`rounded-2xl border px-3 py-2 text-center ${
                  tier.inPool
                    ? 'border-[#F59E0B] bg-[#FFFBEB]'
                    : 'border-[#E6CDB2] bg-[#FAF4EC] opacity-55'
                }`}
              >
                <div className="text-[11px] font-black text-[#4A3728]">{tier.label}</div>
                <div className="tabular-nums mt-0.5 text-sm font-black text-[#B45309]">
                  {tier.inPool ? `${tier.ratePct.toFixed(2)}%` : '本池暂无'}
                </div>
              </div>
            ))}
          </div>

          {/* Full Sorted Operator Probability List */}
          <div className="space-y-2">
            <div className="text-xs font-black text-[#5C3D2E]">
              卡池全部可招募干员明细（UP 干员已红字标出）
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {odds.operatorOdds.map((entry) => {
                const { operator, rarity, isRateUp, ratePct } = entry;
                const archetype = operator.archetypeId ? getArchetype(operator.archetypeId) : undefined;
                const isOwned = Boolean(ownedOperators[operator.id]);
                return (
                  <div
                    key={operator.id}
                    className={`flex items-center justify-between gap-2.5 rounded-2xl border-2 px-3 py-2.5 ${
                      isRateUp
                        ? 'border-[#E11D48] bg-[#FFF1F2] shadow-2xs'
                        : 'border-[#EEDCC5] bg-[#FFFDF9]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <OperatorAvatar visual={operator.visual} name={operator.name} size={42} />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`truncate text-xs font-black ${
                              isRateUp ? 'text-[#E11D48]' : 'text-[#4A3728]'
                            }`}
                          >
                            {operator.name}
                          </span>
                          {isRateUp && (
                            <span className="rounded bg-[#E11D48] px-1.5 py-0.2 text-[9px] font-black text-white">
                              UP 概率提升
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[10px] font-bold text-[#8C6D56]">
                          <RarityStars rarity={rarity} />
                          <img
                            src={getRoleBadgeIcon(operator.role)}
                            alt=""
                            className="h-3 w-3 object-contain"
                            draggable={false}
                          />
                          <span className="truncate">
                            {archetype?.name ?? ROLE_SHORT_LABELS[operator.role]}
                          </span>
                          {isOwned && (
                            <span className="rounded bg-[#ECFDF5] px-1 text-[9px] text-[#059669]">
                              已入队
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <div
                        className={`tabular-nums text-sm font-black ${
                          isRateUp ? 'text-[#E11D48]' : 'text-[#5C3D2E]'
                        }`}
                      >
                        {ratePct.toFixed(2)}%
                      </div>
                      <div className="text-[9px] font-bold text-[#8C6D56]">单抽概率</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ────────────────── Shop Purchase Confirmation Modal ────────────────── */

function ShopPurchaseModal({
  item,
  initialQty,
  saveData,
  onClose,
  onConfirm,
}: {
  item: ShopItemDef;
  initialQty: number;
  saveData: GameSaveData;
  onClose: () => void;
  onConfirm: (qty: number) => void;
}) {
  const purchased = saveData.shopPurchases[item.id] ?? 0;
  const stockRemaining =
    item.maxPurchases === undefined ? 99 : Math.max(0, item.maxPurchases - purchased);
  const balance = saveData[item.currency];
  const maxByCurrency = Math.floor(balance / Math.max(1, item.price));
  const maxAllowed = Math.max(1, Math.min(stockRemaining, maxByCurrency));
  const [qty, setQty] = useState(Math.min(Math.max(1, initialQty), maxAllowed));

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

  const operator = item.rewardOperatorId ? operatorFor(item.rewardOperatorId) : undefined;
  const material = item.rewardMaterialId ? getMaterial(item.rewardMaterialId) : undefined;
  const iconUrl = item.rewardMaterialId
    ? UI_MATERIAL_ICONS[item.rewardMaterialId] ?? material?.iconUrl
    : undefined;
  const totalCost = item.price * qty;
  const canAfford = balance >= totalCost && stockRemaining >= qty;
  const currencyLabel = item.currency === 'sparkTokens' ? '溢彩晶核' : '甜点代币';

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
        aria-label={`确认兑换 ${item.name}`}
        className="animate-dessert-pop flex w-full max-w-md flex-col overflow-hidden rounded-3xl border-3 border-[#E59856] bg-[#FFFDF9] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#EEDCC5] bg-[#FFF8EE] px-5 py-3.5">
          <h2 className="text-base font-black text-[#4A3728]">确认商店兑换</h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[#E6CDB2] bg-white text-[#785A43]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="flex items-center gap-3 rounded-2xl border border-[#EEDCC5] bg-[#FFFBF5] p-3">
            {item.category === 'operator' && operator ? (
              <OperatorAvatar visual={operator.visual} name={operator.name} size={48} />
            ) : iconUrl ? (
              <img src={iconUrl} alt={item.name} className="h-12 w-12 object-contain" />
            ) : (
              <Ticket className="h-10 w-10 text-[#0284C7]" />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-black text-[#4A3728]">{item.name}</span>
                {operator?.rarity && <RarityStars rarity={operator.rarity} />}
              </div>
              <p className="mt-0.5 text-[11px] font-medium text-[#785A43]">{item.description}</p>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-[#EEDCC5] bg-[#FFF8EE] px-4 py-2.5">
            <span className="text-xs font-black text-[#5C3D2E]">兑换数量</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={qty <= 1}
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[#E6CDB2] bg-white text-[#5C3D2E] disabled:opacity-40"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="tabular-nums min-w-8 text-center text-base font-black text-[#4A3728]">
                {qty}
              </span>
              <button
                type="button"
                disabled={qty >= maxAllowed}
                onClick={() => setQty((q) => Math.min(maxAllowed, q + 1))}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[#E6CDB2] bg-white text-[#5C3D2E] disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={qty >= maxAllowed}
                onClick={() => setQty(maxAllowed)}
                className="cursor-pointer rounded-lg border border-[#F59E0B] bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-black text-[#92400E] disabled:opacity-40"
              >
                最大 ({maxAllowed})
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-[#F3D19C] bg-[#FFFBEB] px-4 py-2.5 text-xs font-black">
            <div>
              <div className="text-[#92400E]">总计消耗：{totalCost} {currencyLabel}</div>
              <div className="tabular-nums mt-0.5 text-[10px] font-bold text-[#8C6D56]">
                当前持有 {balance} → 兑换后剩余 {Math.max(0, balance - totalCost)}
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-[#EEDCC5] bg-[#FFF8EE] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="dessert-chip-pill cursor-pointer rounded-xl border border-[#E6CDB2] bg-white px-4 py-2 text-xs font-black text-[#785A43]"
          >
            取消
          </button>
          <button
            type="button"
            disabled={!canAfford}
            onClick={() => onConfirm(qty)}
            className="dessert-btn-jelly cursor-pointer rounded-2xl border-2 border-[#D97706] bg-gradient-to-r from-[#FEF08A] to-[#FAD6A5] px-5 py-2 text-xs font-black text-[#5C3D2E] shadow-xs disabled:opacity-45"
          >
            确认兑换
          </button>
        </div>
      </div>
    </div>
  );
}
