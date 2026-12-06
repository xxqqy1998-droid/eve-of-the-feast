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
  Store,
  Ticket,
  X,
} from 'lucide-react';
import { getGachaBannerArt, getGachaBannerPoster, getRoleBadgeIcon, UI_MATERIAL_ICONS } from '../assets/uiAssets';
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
import { resolveOperatorDef } from '../data/modRuntime';
import { OPERATORS } from '../data/operators';
import type { GameSaveData } from '../data/saveStore';
import { purchaseShopItem, resolveShopItemQuota, SHOP_ITEMS } from '../data/shop';
import type {
  GachaBannerDef,
  GachaPoolType,
  GachaPullRecord,
  GachaPullResult,
  OperatorDef,
  OperatorRarity,
  ShopItemDef,
} from '../data/types';
import { GachaRecruitOverlay } from './GachaRecruitOverlay';
import { getBannerThemeMeta } from './gachaVisuals';
import { GmDebugModal } from './GmDebugModal';
import { MaterialIconBadge } from './MaterialIconBadge';
import { OperatorAvatar } from './OperatorAvatar';
import { OperatorPortrait } from './OperatorPortrait';
import { RarityStarsBadge } from './RarityStarsBadge';
import {
  TrickcalAwningHeader,
  TrickcalBiscuitButton,
  TrickcalJournalCard,
  TrickcalMacaronButton,
  TrickcalRibbonTab,
} from './TrickcalUiPrimitives';
import { WarehouseModal } from './WarehouseModal';

export interface ShopAndGachaViewProps {
  saveData: GameSaveData;
  operatorCatalog?: OperatorDef[];
  banners?: GachaBannerDef[];
  onUpdateSave: (nextSave: GameSaveData) => void;
  onBack: () => void;
}

type ViewTab = 'recruit' | 'shop';
type ShopFilter = 'all' | 'material' | 'monster_drop' | 'gift' | 'spark';

const POOL_LABELS: Record<GachaPoolType, string> = {
  starter: '新手特惠',
  standard: '常驻池',
  rate_up: '限时 UP',
};

const SHOP_FILTERS: { id: ShopFilter; label: string }[] = [
  { id: 'all', label: '全部商品' },
  { id: 'material', label: '养成素材 (代币)' },
  { id: 'monster_drop', label: '讨伐掉落 (代币)' },
  { id: 'gift', label: '好感礼物' },
  { id: 'spark', label: '晶核直兑 (溢彩晶核)' },
];

function operatorFor(id: string, catalog?: OperatorDef[]): OperatorDef | undefined {
  return resolveOperatorDef(id, catalog);
}

function RarityStars({ rarity }: { rarity: OperatorRarity }) {
  return <RarityStarsBadge rarity={rarity} size="sm" />;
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
  if (filter === 'monster_drop') {
    const mat = item.rewardMaterialId ? getMaterial(item.rewardMaterialId) : undefined;
    return item.currency === 'progressionTokens' && mat?.category === 'monster_drop';
  }
  return item.currency === 'progressionTokens' && (item.category === 'material' || item.category === 'ticket');
}

export function ShopAndGachaView({
  saveData,
  operatorCatalog,
  banners,
  onUpdateSave,
  onBack,
}: ShopAndGachaViewProps) {
  const catalog = operatorCatalog && operatorCatalog.length > 0 ? operatorCatalog : OPERATORS;
  const bannerPool = banners && banners.length > 0 ? banners : DEFAULT_BANNERS;
  const [tab, setTab] = useState<ViewTab>('recruit');
  const [selectedBannerId, setSelectedBannerId] = useState<string>(bannerPool[0].id);
  const [shopFilter, setShopFilter] = useState<ShopFilter>('all');
  const [pullResult, setPullResult] = useState<GachaPullResult | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showWarehouseModal, setShowWarehouseModal] = useState(false);
  const [showOddsModal, setShowOddsModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showGmModal, setShowGmModal] = useState(false);
  const [confirmItem, setConfirmItem] = useState<{ item: ShopItemDef; initialQty: number } | null>(
    null,
  );

  const activeBanner: GachaBannerDef =
    bannerPool.find((banner) => banner.id === selectedBannerId) ?? bannerPool[0];
  const bannerState = saveData.bannerStates[activeBanner.id];
  const isLocked =
    activeBanner.unlockTicketCost > 0 && !saveData.unlockedBannerIds.includes(activeBanner.id);

  const bannerOdds = useMemo(
    () => computeBannerOdds(activeBanner, catalog, bannerState),
    [activeBanner, bannerState, catalog],
  );
  const themeMeta = useMemo(() => getBannerThemeMeta(activeBanner), [activeBanner]);
  const featuredOperators = useMemo(() => bannerOdds.operatorOdds.filter(({ isRateUp }) => isRateUp), [bannerOdds]);
  const featuredGuarantee = bannerOdds.featuredGuaranteeRarity;

  const compositePortraits = useMemo(() => {
    if (activeBanner.id === 'banner-starter') {
      return [catalog[0], catalog[1]].filter(Boolean);
    }
    if (activeBanner.id === 'banner-standard') {
      return [catalog[4], catalog[5]].filter(Boolean);
    }
    if (activeBanner.poolType === 'rate_up') {
      if (getGachaBannerPoster(activeBanner.id, activeBanner.bannerPoster)) return [];
      return featuredOperators.slice(0, 2).map(({ operator }) => operator);
    }
    return [catalog[4], catalog[5]].filter(Boolean);
  }, [activeBanner.id, activeBanner.poolType, activeBanner.bannerPoster, featuredOperators, catalog]);

  const visibleShopItems = useMemo(
    () => SHOP_ITEMS.filter((item) => matchesShopFilter(item, shopFilter)),
    [shopFilter],
  );
  const recentHistory = saveData.gachaHistory.slice().reverse().slice(0, 20);
  const threeStarPityCount = bannerState?.pullsSinceThreeStar ?? bannerState?.pullsSinceSixStar ?? 0;

  useEffect(() => {
    if (tab === 'recruit') {
      void soundManager.preloadRegisteredSfx();
    }
  }, [tab]);

  const handleUnlock = () => {
    soundManager.playUiClick();
    const result = unlockBanner(activeBanner, saveData);
    if (result.ok) {
      onUpdateSave(result.nextSave);
      setNotice(null);
    } else {
      setNotice(result.reason);
    }
  };

  const handlePull = (count: 1 | 10) => {
    soundManager.playUiClick();
    const result = rollGacha({ banner: activeBanner, save: saveData, count, operatorCatalog: catalog });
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
    const result = purchaseShopItem(saveData, item.id, quantity, catalog);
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
      <TrickcalAwningHeader
        showCornerBows
        showStar
        left={
          <>
            <TrickcalBiscuitButton
              tone="cream"
              size="sm"
              pill
              onClick={() => {
                soundManager.playUiClick();
                onBack();
              }}
            >
              <ArrowLeft className="h-4 w-4" />
              返回大厅
            </TrickcalBiscuitButton>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-[1.5px] border-[#C8A07A] bg-gradient-to-br from-[#FEF08A] via-[#FFF8EE] to-[#FAD6A5] text-[#B45309] shadow-[0_2px_8px_rgba(166,123,91,0.16)]">
              <Store className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-black text-[#4A3728]">风味招募与补给商店</h1>
              <p className="text-[11px] font-medium text-[#8C6D56]">
                招募新甜品伙伴、查看卡池概率明细或使用晶核代币兑换养成补给
              </p>
            </div>
          </>
        }
        right={
          <>
            {ENABLE_DEV_GM && (
              <TrickcalMacaronButton
                tone="lavender"
                size="sm"
                onClick={() => {
                  soundManager.playUiClick();
                  setShowGmModal(true);
                }}
                aria-label="GM"
                title="开发者 GM 测试工具（正式封包不保留）"
              >
                <Bug className="h-3.5 w-3.5" />
              </TrickcalMacaronButton>
            )}
            <TrickcalBiscuitButton
              tone="caramel"
              size="sm"
              pill
              onClick={() => {
                soundManager.playUiClick();
                setShowWarehouseModal(true);
              }}
              title="打开仓库查看所有已持有养成素材"
            >
              <Backpack className="h-3.5 w-3.5" />
              <span>仓库背包</span>
            </TrickcalBiscuitButton>
            <span className="flex items-center gap-1.5 rounded-full border-[1.5px] border-[#C8A07A] bg-[#FFFDF9] px-3 py-1 text-xs font-black text-[#553328] shadow-[0_2px_8px_rgba(166,123,91,0.14)]">
              <img
                src={UI_MATERIAL_ICONS['progression-token']}
                alt="甜点代币"
                className="h-4 w-4 object-contain"
                draggable={false}
              />
              甜点代币 <span className="tabular-nums text-[#B45309]">{saveData.progressionTokens}</span>
            </span>
            <span className="flex items-center gap-1.5 rounded-full border-[1.5px] border-[#C8A07A] bg-[#FFFDF9] px-3 py-1 text-xs font-black text-[#553328] shadow-[0_2px_8px_rgba(166,123,91,0.14)]">
              <Ticket className="h-4 w-4 text-[#0284C7]" />
              卡池解锁券 <span className="tabular-nums text-[#0369A1]">{saveData.gachaUnlockTickets}</span>
            </span>
            <span className="flex items-center gap-1.5 rounded-full border-[1.5px] border-[#C8A07A] bg-[#FFFDF9] px-3 py-1 text-xs font-black text-[#553328] shadow-[0_2px_8px_rgba(166,123,91,0.14)]">
              <Sparkles className="h-4 w-4 text-[#7E22CE]" />
              溢彩晶核 <span className="tabular-nums text-[#6B21A8]">{saveData.sparkTokens}</span>
            </span>
          </>
        }
      />

      <div className="mx-auto flex w-full max-w-[94rem] flex-wrap items-center justify-between gap-2 px-5 pt-4.5 pb-1">
        <div className="flex flex-wrap items-center gap-2">
          {([
            { id: 'recruit', label: '干员风味招募（抽卡）' },
            { id: 'shop', label: '补给与晶核商店' },
          ] as const).map((entry) => (
            <TrickcalRibbonTab
              key={entry.id}
              active={tab === entry.id}
              tone={entry.id === 'recruit' ? 'caramel' : 'berry'}
              onClick={() => {
                soundManager.playUiClick();
                setTab(entry.id);
              }}
              className="px-4 py-1.5 text-sm"
            >
              {entry.label}
            </TrickcalRibbonTab>
          ))}
        </div>
        {notice && (
          <div className="rounded-full border-[1.5px] border-[#C8A07A] bg-[#FFFBEB] px-3.5 py-1 text-xs font-black text-[#92400E] shadow-[0_2px_8px_rgba(166,123,91,0.14)]">
            {notice}
          </div>
        )}
      </div>

      {/* ────────────────── RECRUIT / GACHA TAB (Full Widescreen Hero Layout) ────────────────── */}
      <main
        className={`mx-auto flex w-full max-w-[94rem] flex-1 flex-col gap-3.5 overflow-hidden px-5 pb-4 pt-2 lg:flex-row ${
          tab === 'recruit' ? '' : 'hidden'
        }`}
      >
        {/* Left Banner Cards List (Pinned Flush Left) */}
        <section className="dessert-scroll-subtle flex w-full shrink-0 flex-row gap-2.5 overflow-x-auto px-0.5 pt-1 pb-2 lg:w-64 lg:flex-col lg:overflow-y-auto lg:overflow-x-visible lg:pb-1 lg:pr-1 xl:w-68">
          {bannerPool.map((banner) => {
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
                className={`dessert-btn-jelly relative flex min-w-52 shrink-0 cursor-pointer flex-col gap-1 overflow-hidden rounded-2xl border-l-8 p-3.5 text-left transition lg:min-w-0 ${
                  active
                    ? 'border-2 border-[#C8A07A] bg-[#FFFDF9] shadow-[0_4px_12px_rgba(166,123,91,0.2)]'
                    : 'border-[1.5px] border-[#D4B08E]/80 bg-[#FFFBF5]/90 hover:border-[#C69C78] hover:bg-[#FFFDF9]'
                }`}
              >
                <img
                  src={bannerArt}
                  alt=""
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right opacity-30"
                  draggable={false}
                />
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(90deg, rgba(255,253,249,0.96) 0%, rgba(255,253,249,0.88) 58%, rgba(255,253,249,0.3) 100%)',
                  }}
                />

                <div className="relative z-10 flex items-center justify-between gap-2">
                  <span
                    className={`rounded-xl px-2 py-0.5 text-[10px] font-black ${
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
                <div className="relative z-10 truncate text-[13px] font-black text-[#4A3728]">
                  {banner.name}
                </div>
                <div className="relative z-10 truncate text-[10px] font-bold text-[#785A43]">
                  {banner.subtitle}
                </div>
              </button>
            );
          })}
        </section>

        {/* Right Giant Full-Bleed Key-Art Poster Stage */}
        <section className="relative flex min-h-[26rem] flex-1 overflow-hidden rounded-[26px] border-2 border-[#C8A07A] bg-[#241610] shadow-[0_6px_18px_rgba(166,123,91,0.22)]">
          {/* Full-Bleed Poster Illustration */}
          <img
            src={getGachaBannerArt(activeBanner.id, activeBanner.bannerPoster)}
            alt={activeBanner.name}
            className={`animate-gacha-poster-float pointer-events-none absolute inset-0 h-full w-full object-cover ${
              activeBanner.poolType === 'rate_up' ? 'object-[64%_16%]' : 'object-center'
            }`}
            draggable={false}
          />

          {/* Large Standing Portraits for Starter & Standard Scenic Pools */}
          {compositePortraits.length > 0 && (
            <div className="pointer-events-none absolute inset-y-0 right-4 flex w-[60%] items-end justify-end overflow-hidden pr-2">
              {compositePortraits.map((op, idx) => (
                <div
                  key={op.id}
                  className={`relative flex h-[92%] items-end ${
                    idx === 0 ? '-mr-20 z-10 translate-y-2' : 'z-0 translate-y-4 opacity-95'
                  }`}
                >
                  <OperatorPortrait
                    portraitId={op.visual.portraitId}
                    visual={op.visual}
                    name={op.name}
                    className="h-full w-auto object-contain drop-shadow-[0_16px_32px_rgba(30,18,12,0.55)]"
                    fallbackSize={220}
                  />
                </div>
              ))}
            </div>
          )}

          {/* Directional Vignette (Preserves Center Character Clarity, Protects Edges) */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(22,12,8,0.48) 0%, rgba(22,12,8,0) 26%, rgba(22,12,8,0.06) 56%, rgba(16,9,6,0.88) 100%)',
            }}
          />

          {/* Top-Left Pool Status & Brief Rule Pills */}
          <div className="pointer-events-none absolute top-5 left-6 z-20 flex max-w-xl flex-col gap-2 text-white">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full px-3 py-0.5 text-[11px] font-black shadow-sm ${
                  activeBanner.poolType === 'rate_up'
                    ? 'bg-[#E11D48] text-white'
                    : 'bg-[#F59E0B] text-white'
                }`}
              >
                {POOL_LABELS[activeBanner.poolType]}
              </span>
              {activeBanner.poolType === 'rate_up' && (
                <span className="rounded-full bg-[#FEF08A] px-2.5 py-0.5 text-[10px] font-black text-[#854D0E] shadow-sm">
                  常规 UP 占对应星级 50% 出率
                </span>
              )}
              {featuredGuarantee && (
                <span className="rounded-full bg-[#FB7185] px-2.5 py-0.5 text-[10px] font-black text-white shadow-sm">
                  下个 ★{featuredGuarantee} 必中当期 UP
                </span>
              )}
            </div>
            <p className="inline-block max-w-md rounded-2xl bg-[#1C100B]/55 px-3 py-1.5 text-[11px] font-semibold leading-relaxed text-[#FDEBD2] backdrop-blur-xs">
              {activeBanner.description}
            </p>
          </div>

          {/* Lower-Left Horizontal Artistic Theme Title Typography */}
          <div className="pointer-events-none absolute bottom-5 left-6 z-20 max-w-[50%]">
            <div className="text-[10px] font-black tracking-[0.26em] text-[#FDE68A]/90 uppercase drop-shadow-sm">
              {themeMeta.englishTagline}
            </div>
            <div
              className="my-1.5 h-[2px] w-56 rounded-full"
              style={{ backgroundImage: themeMeta.accentBarGradientCss }}
            />
            <h2
              className="bg-clip-text font-serif text-3xl font-black tracking-wide text-transparent sm:text-4xl xl:text-5xl"
              style={{
                backgroundImage: themeMeta.titleGradientCss,
                filter: `drop-shadow(${themeMeta.outlineShadowCss})`,
              }}
            >
              {themeMeta.artTitle}
            </h2>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full border px-3 py-0.5 text-[11px] font-black backdrop-blur-xs ${themeMeta.pillClass}`}
              >
                {themeMeta.featuredLabel}
              </span>
            </div>
            {activeBanner.poolType === 'rate_up' && featuredOperators.length > 0 && (
              <ul aria-label="当期 UP 干员" className="mt-2 flex flex-wrap gap-1 text-[10px] font-bold text-[#FFF4D7]">
                {featuredOperators.map(({ operator, rarity }) => (
                  <li key={operator.id} className="rounded-md border border-white/20 bg-[#25140E]/85 px-1.5 py-0.5">★{rarity} {operator.name}</li>
                ))}
              </ul>
            )}
          </div>

          {/* Bottom-Right Consolidated Action Dock (Buttons, Odds & History) */}
          <div className="absolute right-5 bottom-5 z-30 flex max-w-md flex-col items-end gap-2.5 rounded-[24px] border-[1.5px] border-[#C8A07A]/85 bg-[#23140E]/85 p-3.5 text-white shadow-[0_8px_24px_rgba(166,123,91,0.28),0_12px_28px_rgba(0,0,0,0.35)] ring-1 ring-[#FEF08A]/35 backdrop-blur-md">
            {/* Compact Pity, Odds & History Trigger Strip */}
            <div className="flex flex-wrap items-center justify-end gap-1.5 text-[11px] font-black">
              <span className="tabular-nums rounded-full border border-white/15 bg-black/40 px-2.5 py-1 text-[#FEF08A]">
                已垫 ★3：{threeStarPityCount} / 40
              </span>
              {bannerOdds.tierSummary
                .filter((t) => t.inPool)
                .map((t) => (
                  <span
                    key={t.rarity}
                    className="tabular-nums rounded-full bg-white/15 px-2.5 py-1 text-[#FFFDF9]"
                  >
                    ★{t.rarity} {t.ratePct}%
                  </span>
                ))}
              <button
                type="button"
                onClick={() => {
                  soundManager.playUiClick();
                  setShowOddsModal(true);
                }}
                className="dessert-chip-pill flex cursor-pointer items-center gap-1 rounded-full border-[1.5px] border-[#C8A07A] bg-[#FFFDF9]/92 px-3 py-1 text-[#553328] shadow-[0_2px_8px_rgba(166,123,91,0.16)] hover:bg-[#FEF9C3]"
              >
                <Eye className="h-3.5 w-3.5 text-[#E11D48]" />
                <span>卡池详情与概率</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  soundManager.playUiClick();
                  setShowHistoryModal(true);
                }}
                className="dessert-chip-pill flex cursor-pointer items-center gap-1 rounded-full border-[1.5px] border-[#C8A07A] bg-[#FFFDF9]/92 px-3 py-1 text-[#553328] shadow-[0_2px_8px_rgba(166,123,91,0.16)] hover:bg-[#FDEBD2]"
              >
                <ScrollText className="h-3.5 w-3.5 text-[#D97706]" />
                <span>招募记录 ({recentHistory.length})</span>
              </button>
            </div>

            {/* Draw / Unlock Action Row */}
            {isLocked ? (
              <div className="flex w-full flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FCA5A5]/45 bg-[#450A0A]/65 px-3.5 py-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-[#FECACA]">
                  <Lock className="h-4 w-4 shrink-0 text-[#F87171]" />
                  <span>需消耗 {activeBanner.unlockTicketCost} 张解锁券开启本期卡池</span>
                </div>
                <TrickcalBiscuitButton
                  tone="berry"
                  size="sm"
                  pill
                  shine
                  onClick={handleUnlock}
                >
                  使用 1 张解锁券开启
                </TrickcalBiscuitButton>
              </div>
            ) : (
              <div className="flex w-full flex-wrap items-center justify-end gap-2.5">
                <span className="mr-auto flex items-center gap-1 rounded-full border border-[#FEF08A]/35 bg-black/40 px-3 py-1 text-[11px] font-bold text-[#FDE68A]">
                  <Coins className="h-3.5 w-3.5 text-[#FBBF24]" />
                  <span className="tabular-nums">{saveData.progressionTokens}</span> 代币
                </span>
                <TrickcalBiscuitButton
                  tone="cream"
                  size="sm"
                  pill
                  shine
                  onClick={() => handlePull(1)}
                  className="px-4 py-2"
                >
                  单抽 · {activeBanner.singlePullCost}
                </TrickcalBiscuitButton>
                <TrickcalBiscuitButton
                  tone="caramel"
                  size="sm"
                  pill
                  shine
                  onClick={() => handlePull(10)}
                  className="px-5 py-2"
                >
                  十连招募 · {activeBanner.tenPullCost}
                </TrickcalBiscuitButton>
              </div>
            )}
          </div>
        </section>
      </main>

      {/* ────────────────── SHOP TAB ────────────────── */}
      <main
        className={`dessert-scroll mx-auto w-full max-w-[94rem] flex-1 overflow-y-auto px-5 pb-6 pt-3 ${
          tab === 'shop' ? '' : 'hidden'
        }`}
      >
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {SHOP_FILTERS.map((filter) => (
            <TrickcalRibbonTab
              key={filter.id}
              active={shopFilter === filter.id}
              tone={
                filter.id === 'gift'
                  ? 'berry'
                  : filter.id === 'spark'
                    ? 'lavender'
                    : 'caramel'
              }
              onClick={() => {
                soundManager.playUiClick();
                setShopFilter(filter.id);
              }}
            >
              {filter.label}
            </TrickcalRibbonTab>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visibleShopItems.map((item) => {
            const quota = resolveShopItemQuota(item, saveData);
            const { remaining, maxQuota, isLocked, hasLimit, nextMilestone } = quota;
            const balance = saveData[item.currency];
            const operator = item.rewardOperatorId
              ? operatorFor(item.rewardOperatorId, catalog)
              : undefined;
            const owned = item.rewardOperatorId
              ? Boolean(saveData.ownedOperators[item.rewardOperatorId])
              : false;
            const potential = item.rewardOperatorId
              ? saveData.operatorGrowth[item.rewardOperatorId]?.potential ?? 0
              : 0;
            const opRarity: OperatorRarity = operator?.rarity ?? 2;
            const canBuy = (quantity: number) =>
              !isLocked && remaining >= quantity && balance >= item.price * quantity;

            return (
              <div
                key={item.id}
                style={{ borderTopColor: item.accentColor }}
                className={`flex flex-col gap-2.5 rounded-[22px] border-[1.5px] border-t-8 border-[#D4B08E]/85 bg-[#FFFDF8] p-4 shadow-[0_4px_12px_rgba(166,123,91,0.14)] ${
                  isLocked ? 'opacity-80' : ''
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {item.category === 'operator' && operator ? (
                    <OperatorAvatar visual={operator.visual} name={operator.name} size={46} />
                  ) : item.rewardMaterialId ? (
                    <MaterialIconBadge materialId={item.rewardMaterialId} sizeClass="h-11 w-11" alt={item.name} />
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
                      {isLocked ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-black text-[#475569]">
                          <Lock className="h-3 w-3" />
                          通关 {nextMilestone?.stageCode ?? '主线'} 解锁
                        </span>
                      ) : hasLimit ? (
                        <span className="shrink-0 rounded-full bg-[#FDEBD2] px-2 py-0.5 text-[10px] font-black text-[#9A5B25]">
                          剩余 {remaining} / {maxQuota}
                        </span>
                      ) : (
                        <span className="shrink-0 rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-black text-[#047857]">
                          不限购
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[10px] font-semibold leading-snug text-[#785A43]">
                      {item.description}
                    </p>
                  </div>
                </div>

                {nextMilestone && !isLocked && (
                  <div className="rounded-lg bg-[#FFF8EE] px-2 py-1 text-[10px] font-bold text-[#8C6D56]">
                    通关 {nextMilestone.stageCode} 后限购额度追加 +{nextMilestone.addQuota}
                  </div>
                )}

                {item.category === 'operator' && (
                  <span
                    className={`rounded-lg px-2 py-1 text-[10px] font-black ${
                      opRarity === 3
                        ? 'bg-[#FFE4E6] text-[#9F1239]'
                        : opRarity === 2
                          ? 'bg-[#FEF3C7] text-[#92400E]'
                          : 'bg-[#ECFCCB] text-[#3F6212]'
                    }`}
                  >
                    {opRarity === 3 ? '★3 精英 · ' : opRarity === 2 ? '★2 中坚 · ' : '★1 基础 · '}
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
                    <TrickcalBiscuitButton
                      tone="cream"
                      size="sm"
                      pill
                      disabled={!canBuy(1)}
                      onClick={() => {
                        soundManager.playUiClick();
                        setConfirmItem({ item, initialQty: 1 });
                      }}
                    >
                      兑换 ×1
                    </TrickcalBiscuitButton>
                    {remaining >= 5 && (
                      <TrickcalBiscuitButton
                        tone={item.currency === 'sparkTokens' ? 'lavender' : 'caramel'}
                        size="sm"
                        pill
                        disabled={!canBuy(5)}
                        onClick={() => {
                          soundManager.playUiClick();
                          setConfirmItem({ item, initialQty: 5 });
                        }}
                      >
                        ×5
                      </TrickcalBiscuitButton>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </main>

      {/* Modals & Gacha Ceremony */}
      {pullResult && (
        <GachaRecruitOverlay
          result={pullResult}
          banner={activeBanner}
          voiceLanguage={saveData.voiceLanguage}
          operatorCatalog={catalog}
          onClose={() => setPullResult(null)}
        />
      )}

      <GachaHistoryModal
        isOpen={showHistoryModal}
        onClose={() => setShowHistoryModal(false)}
        records={recentHistory}
      />

      <GachaOddsModal
        isOpen={showOddsModal}
        onClose={() => setShowOddsModal(false)}
        banner={activeBanner}
        odds={bannerOdds}
        ownedOperators={saveData.ownedOperators}
        threeStarPity={threeStarPityCount}
          featuredGuarantee={featuredGuarantee}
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
          operatorCatalog={catalog}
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
  featuredGuarantee,
}: {
  isOpen: boolean;
  onClose: () => void;
  banner: GachaBannerDef;
  odds: ReturnType<typeof computeBannerOdds>;
  ownedOperators: Record<string, boolean>;
  threeStarPity: number;
  featuredGuarantee?: OperatorRarity;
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
      <TrickcalJournalCard
        washi="both"
        berryCorner
        className="animate-dessert-pop flex max-h-[85vh] w-full max-w-2xl flex-col shadow-2xl"
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${banner.name} 概率详情`}
          className="relative z-10 flex min-h-0 flex-1 flex-col"
        >
          <div className="flex shrink-0 items-center justify-between gap-3 rounded-t-[21px] border-b-2 border-dashed border-[#DFC09C] bg-gradient-to-r from-[#FFF1F2]/90 via-[#FFF8EE]/85 to-[#FEF3C7]/90 px-5 py-4">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-black text-[#4A3728]">{banner.name} · 招募概率明细</h2>
                <span className="rounded-full border border-[#D4B08E]/50 bg-[#E11D48] px-2 py-0.5 text-[10px] font-black text-white">
                  按星级由高到低排序
                </span>
              </div>
              <p className="mt-0.5 text-[11px] font-semibold text-[#785A43]">
                已垫 ★3：{threeStarPity}/40{featuredGuarantee ? ` · 下个 ★${featuredGuarantee} 必中当期 UP` : ''}
              </p>
            </div>
            <TrickcalMacaronButton
              tone="cream"
              size="sm"
              aria-label="关闭概率详情"
              onClick={() => {
                soundManager.playUiClick();
                onClose();
              }}
            >
              <X className="h-4 w-4" />
            </TrickcalMacaronButton>
          </div>

          <div className="dessert-scroll-subtle min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
            {/* Pity Rules Box */}
            <div className="rounded-2xl border-[1.5px] border-[#D4B08E]/65 bg-[#FFF8EE] p-3 text-[11px] font-semibold leading-relaxed text-[#5C3D2E]">
              <div>• 稀有度阶梯概率：★3 基础出率 4.0%，连续 24 抽未出 ★3 后每抽递增加 6.0%，第 40 抽必得 ★3 精英干员。</div>
              <div>• 十连至少一位 ★2 或以上干员。若某星级同时有 UP 和常规干员，通常各分一半概率；同组内均分。</div>
              <div>• 下方是按当前保底状态计算的下一次单抽概率。</div>
            </div>

            {/* Tier Summary Strip */}
            <div className="grid grid-cols-3 gap-2">
              {odds.tierSummary.map((tier) => (
                <div
                  key={tier.rarity}
                  className={`rounded-2xl border-[1.5px] px-3 py-2 text-center ${
                    tier.inPool
                      ? 'border-[#C8A07A] bg-[#FFFBEB] shadow-[0_2px_8px_rgba(166,123,91,0.14)]'
                      : 'border-[#DFC09C] bg-[#FAF4EC] opacity-55'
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
                      className={`flex items-center justify-between gap-2.5 rounded-2xl border-[1.5px] px-3 py-2.5 ${
                        isRateUp
                          ? 'border-[#E11D48] bg-[#FFF1F2] shadow-[0_2px_0_rgba(225,29,72,0.2)]'
                          : 'border-[#D4B08E]/70 bg-[#FFFDF9]'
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
      </TrickcalJournalCard>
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
  const quota = resolveShopItemQuota(item, saveData);
  const stockRemaining = quota.hasLimit ? quota.remaining : 99;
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
  const totalCost = item.price * qty;
  const canAfford = !quota.isLocked && balance >= totalCost && stockRemaining >= qty;
  const currencyLabel = item.currency === 'sparkTokens' ? '溢彩晶核' : '甜点代币';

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
        className="animate-dessert-pop flex max-h-[85vh] w-full max-w-md flex-col shadow-2xl"
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`确认兑换 ${item.name}`}
          className="relative z-10 flex min-h-0 flex-1 flex-col"
        >
          <div className="flex shrink-0 items-center justify-between rounded-t-[21px] border-b-2 border-dashed border-[#DFC09C] bg-[#FFF8EE]/85 px-5 py-3.5">
            <h2 className="text-base font-black text-[#4A3728]">确认商店兑换</h2>
            <TrickcalMacaronButton
              tone="cream"
              size="sm"
              aria-label="关闭兑换确认"
              onClick={() => {
                soundManager.playUiClick();
                onClose();
              }}
            >
              <X className="h-4 w-4" />
            </TrickcalMacaronButton>
          </div>

          <div className="dessert-scroll-subtle min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
            <div className="flex items-center gap-3 rounded-2xl border-[1.5px] border-[#D4B08E]/70 bg-[#FFFBF5] p-3">
              {item.category === 'operator' && operator ? (
                <OperatorAvatar visual={operator.visual} name={operator.name} size={48} />
              ) : item.rewardMaterialId ? (
                <MaterialIconBadge materialId={item.rewardMaterialId} sizeClass="h-12 w-12" alt={item.name} />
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

            <div className="flex items-center justify-between rounded-2xl border-[1.5px] border-[#D4B08E]/70 bg-[#FFF8EE] px-4 py-2.5">
              <span className="text-xs font-black text-[#5C3D2E]">兑换数量</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={qty <= 1}
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border-[1.5px] border-[#C8A07A]/80 bg-white text-[#553328] disabled:opacity-40"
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
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border-[1.5px] border-[#C8A07A]/80 bg-white text-[#553328] disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={qty >= maxAllowed}
                  onClick={() => setQty(maxAllowed)}
                  className="cursor-pointer rounded-lg border-[1.5px] border-[#C8A07A] bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-black text-[#553328] disabled:opacity-40"
                >
                  最大 ({maxAllowed})
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-2xl border-[1.5px] border-[#D4B08E]/70 bg-[#FFFBEB] px-4 py-2.5 text-xs font-black">
              <div>
                <div className="text-[#92400E]">总计消耗：{totalCost} {currencyLabel}</div>
                <div className="tabular-nums mt-0.5 text-[10px] font-bold text-[#8C6D56]">
                  当前持有 {balance} → 兑换后剩余 {Math.max(0, balance - totalCost)}
                </div>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 justify-end gap-2 rounded-b-[21px] border-t-2 border-dashed border-[#DFC09C] bg-[#FFF8EE]/85 py-3.5 pr-9 pl-5">
            <TrickcalBiscuitButton
              tone="cream"
              size="sm"
              pill
              onClick={onClose}
            >
              取消
            </TrickcalBiscuitButton>
            <TrickcalBiscuitButton
              tone="caramel"
              size="sm"
              pill
              shine
              disabled={!canAfford}
              onClick={() => onConfirm(qty)}
            >
              确认兑换
            </TrickcalBiscuitButton>
          </div>
        </div>
      </TrickcalJournalCard>
    </div>
  );
}

/* ────────────────── Gacha History Drawer Modal ────────────────── */

function GachaHistoryModal({
  isOpen,
  onClose,
  records,
}: {
  isOpen: boolean;
  onClose: () => void;
  records: GachaPullRecord[];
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
      <TrickcalJournalCard
        washi="both"
        berryCorner
        className="animate-dessert-pop flex max-h-[85vh] w-full max-w-lg flex-col shadow-2xl"
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="最近招募记录"
          className="relative z-10 flex min-h-0 flex-1 flex-col"
        >
          <div className="flex shrink-0 items-center justify-between rounded-t-[21px] border-b-2 border-dashed border-[#DFC09C] bg-[#FFF8EE]/85 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <ScrollText className="h-4.5 w-4.5 text-[#D97706]" />
              <h2 className="text-base font-black text-[#4A3728]">
                最近招募记录（{records.length}）
              </h2>
            </div>
            <TrickcalMacaronButton
              tone="cream"
              size="sm"
              aria-label="关闭招募记录"
              onClick={() => {
                soundManager.playUiClick();
                onClose();
              }}
            >
              <X className="h-4 w-4" />
            </TrickcalMacaronButton>
          </div>

          <div className="dessert-scroll-subtle flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-5">
            {records.length === 0 ? (
              <p className="rounded-2xl border-2 border-dashed border-[#DFC09C] bg-[#FFF8EE] px-4 py-3 text-xs font-semibold text-[#9A5B25]">
                还没有招募记录，先在右下角抽一发试试手气吧~
              </p>
            ) : (
              records.map((record) => {
                const operator = operatorFor(record.operatorId);
                const status = recordStatus(record);
                return (
                  <div
                    key={record.id}
                    className={`flex items-center justify-between gap-2.5 rounded-2xl border-[1.5px] px-3.5 py-2 ${
                      record.rarity === 3
                        ? 'border-[#C8A07A] bg-[#FEF3C7]/75 shadow-[0_2px_8px_rgba(166,123,91,0.14)]'
                        : 'border-[#D4B08E]/65 bg-[#FFF8EE]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <RarityStars rarity={record.rarity} />
                      <span className="truncate text-xs font-black text-[#4A3728]">
                        {operator?.name ?? record.operatorId}
                      </span>
                    </div>
                    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-black ${status.tone}`}>
                      {status.label}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </TrickcalJournalCard>
    </div>
  );
}
