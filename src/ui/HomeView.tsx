import { useEffect, useMemo, useState } from 'react';
import { Backpack, BookOpen, Bug, Check, Settings, Sparkles, Store, Ticket, Trash2, Wrench } from 'lucide-react';
import { assetLifecycleManager } from '../assets/AssetLifecycleManager';
import { UI_DECORS, UI_ICONS, UI_MATERIAL_ICONS, UI_TRICKCAL_KIT, acquireHomeWallpaper } from '../assets/uiAssets';
import { soundManager } from '../audio/SoundManager';
import { ENABLE_DEV_GM } from '../config/devFlags';
import type { BattleKeybindings } from '../data/keybindings';
import { resolveOperatorDef } from '../data/modRuntime';
import { HOME_VOICE_SLOTS, OPERATORS } from '../data/operators';
import type { GameSaveData } from '../data/saveStore';
import { STAGES } from '../data/stages';
import { buildTheaterArchiveEntries, summarizeTheaterArchive } from '../data/theaterArchive';
import { THEATER_SCRIPTS } from '../data/theaterScripts';
import type { OperatorDef, VoiceLineDef, VoiceLineSlot } from '../data/types';
import {
  HOME_WALLPAPERS,
  getHomeWallpaperDef,
  type HomeWallpaperId,
} from '../data/wallpapers';
import { GameGuideModal } from './GameGuideModal';
import { GameSettingsModal } from './GameSettingsModal';
import { GmDebugModal } from './GmDebugModal';
import { OperatorPortrait } from './OperatorPortrait';
import { TrickcalAwningHeader, TrickcalJournalCard, TrickcalMacaronButton } from './TrickcalUiPrimitives';
import { WarehouseModal } from './WarehouseModal';

interface HomeViewProps {
  saveData: GameSaveData;
  operatorCatalog?: OperatorDef[];
  onUpdateSave?: (nextSave: GameSaveData) => void;
  onGoStages: () => void;
  onGoOperators: () => void;
  onGoRigLab: () => void;
  onGoShop: () => void;
  onGoWorkbench: () => void;
  onGoTheaterArchive: () => void;
  onGoCombatCodex: () => void;
  onChangeAssistant: (operatorId: string) => void;
  onChangeWallpaper: (wallpaperId: HomeWallpaperId) => void;
  onToggleMute: () => void;
  onToggleBgmMute: () => void;
  onToggleVoiceLanguage: () => void;
  onChangeKeybindings: (next: BattleKeybindings) => void;
  onResetKeybindings: () => void;
  onResetSave: () => void;
  onExportSave?: () => void;
  onImportSaveJson?: (jsonText: string) => { ok: boolean; message: string };
  isDesktopRuntime?: boolean;
}

const ASSISTANT_LINES: Record<string, string[]> = {
  'op-croissant': [
    '黄油和焦糖今天也香气十足！随时准备去路口守门啦~',
    '只要有我在，黑糖姜饼卒，一只都别想溜进甜品屋啦~',
    '店长辛苦啦~要不要先尝一口刚出炉的蜂蜜牛角包再继续守店？',
  ],
  'op-strawberry': [
    '鲜奶油备好两倍份量了，大家受伤了就尽管交给我吧~',
    '高台视野真好呀，能一眼看到所有辛苦战斗的小伙伴。',
    '刚烤好的舒芙蕾还冒着暖呼呼的甜香，趁热休息一会儿吧？',
  ],
  'op-macaron': [
    '天上的棉花糖无人机？正好拿来当跳跳糖的靶子！',
    '只要角度摆得对，一条线上的甜点小怪统统拦下来~',
    '酸酸甜甜的柠檬马卡龙可不止外表精致，连发起来也很有力道呢！',
  ],
  'op-pudding': [
    '焦糖盾牌已经刷好亮晶晶的糖衣了，三只小怪一起上也没问题！',
    '站在防线最前面让人特别安心呢，要不要尝一口布丁？',
    '千层酥皮和蛋奶可是一层一层叠起来的，绝对不会轻易晃动哦~',
  ],
  'op-blueberry': [
    '遇到铁皮厚甲骑士也别慌，法术蓝莓雨会帮大家融化外壳的~',
    '扎堆过来的敌方甜品，刚好一发爆浆溅射全部带走！',
    '黑巧魔导书的午后研读时间到了，今天想看哪种甜点秘术呢？',
  ],
  'op-mint': [
    '用冰爽薄荷糖浆把急匆匆的敌人全都黏住减速吧~',
    '慢下来之后，甜品屋的大家就能从容喝着下午茶防守啦。',
    '来一杯加双份薄荷碎冰的圣代吗？能让整个甜品屋茶室都清醒过来哦！',
  ],
  'op-sera': [
    '别碰我账本，店长。少记半枚银盐币的工时我可要算清的。',
    '外头那些铁皮罐要是敢靠近小店门口，我这口铁锅铲自会把它们掀翻。',
  ],
  'op-cayenne': [
    '店长你的脉搏烫得好听……打烊后先试我的新辣酱，还是先尝尝我的温度？',
    '这世上大概也只有你这家小店敢收留我的辣甜“异端手艺”了呢~',
  ],
  'op-merlot': [
    '呜……店长身上的麦香味好暖呀，再让我多蹭一会儿嘛，就一小口……',
    '头纱？是为了遮住太阳别晒坏酵母菌啦~ 至于肩带滑掉……大概是酒窖太闷热了吧。',
    '打烊之后陪我下地窖试喝新酿吧？我会把你藏进最深的那排酒桶里哦。',
  ],
};

export function HomeView({
  saveData,
  operatorCatalog,
  onUpdateSave,
  onGoStages,
  onGoOperators,
  onGoRigLab,
  onGoShop,
  onGoWorkbench,
  onGoTheaterArchive,
  onGoCombatCodex,
  onChangeAssistant,
  onChangeWallpaper,
  onToggleMute,
  onToggleBgmMute,
  onToggleVoiceLanguage,
  onChangeKeybindings,
  onResetKeybindings,
  onResetSave,
  onExportSave,
  onImportSaveJson,
  isDesktopRuntime = false,
}: HomeViewProps) {
  const [lineIndex, setLineIndex] = useState(0);
  const [confirmReset, setConfirmReset] = useState(false);
  const [showWallpaperMenu, setShowWallpaperMenu] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [showWarehouseModal, setShowWarehouseModal] = useState(false);
  const [showGmModal, setShowGmModal] = useState(false);
  const [loadedWallpaper, setLoadedWallpaper] = useState<{
    id: HomeWallpaperId;
    url: string;
  } | null>(null);
  const [prevWallpaperUrl, setPrevWallpaperUrl] = useState<string | null>(null);
  const [failedWallpaperId, setFailedWallpaperId] = useState<HomeWallpaperId | null>(null);

  const activeWallpaper = getHomeWallpaperDef(saveData.homeWallpaperId);
  const isWallpaperLoading =
    loadedWallpaper?.id !== activeWallpaper.id && failedWallpaperId !== activeWallpaper.id;

  useEffect(() => {
    let cancelled = false;
    const scope = assetLifecycleManager.createScope(`home-wallpaper:${activeWallpaper.id}`);

    acquireHomeWallpaper(scope, activeWallpaper.id)
      .then((url) => {
        if (cancelled) return;
        setFailedWallpaperId(null);
        setLoadedWallpaper((prev) => {
          if (prev && prev.url !== url) {
            setPrevWallpaperUrl(prev.url);
          }
          return { id: activeWallpaper.id, url };
        });
      })
      .catch(() => {
        if (!cancelled) {
          setFailedWallpaperId(activeWallpaper.id);
        }
      });

    return () => {
      cancelled = true;
      scope.dispose();
    };
  }, [activeWallpaper.id]);

  const catalog = operatorCatalog && operatorCatalog.length > 0 ? operatorCatalog : OPERATORS;
  const assistant = resolveOperatorDef(saveData.assistantOperatorId, catalog) ?? catalog[0];
  const configuredHomeEntries = HOME_VOICE_SLOTS.map((slot) => {
    const line = assistant.voiceLines?.[slot];
    return line ? { slot, line } : null;
  }).filter((entry): entry is { slot: VoiceLineSlot; line: VoiceLineDef } => entry !== null);

  const fallbackLines = ASSISTANT_LINES[assistant.id] ?? ['欢迎回到晚宴前夜甜品屋大本营~'];
  const homeEntries: { slot: VoiceLineSlot; line: VoiceLineDef }[] =
    configuredHomeEntries.length > 0
      ? configuredHomeEntries
      : fallbackLines.map((text, idx) => ({
          slot: HOME_VOICE_SLOTS[idx] ?? 'homeTap',
          line: { text },
        }));

  const safeLineIndex = lineIndex % homeEntries.length;
  const activeHomeEntry = homeEntries[safeLineIndex];
  const currentLine = activeHomeEntry.line.text;

  const starStages = STAGES.filter((st) => st.stageKind !== 'endless');
  const totalStarsEarned = starStages.reduce(
    (sum, st) => sum + (saveData.stageProgress[st.id]?.stars ?? 0),
    0,
  );
  const totalStarsMax = starStages.length * 3;
  const starProgressPct = totalStarsMax > 0 ? Math.round((totalStarsEarned / totalStarsMax) * 100) : 0;
  const clearedStarStages = starStages.filter((st) => Boolean(saveData.stageProgress[st.id])).length;

  const theaterArchiveSummary = useMemo(
    () => summarizeTheaterArchive(buildTheaterArchiveEntries(THEATER_SCRIPTS, saveData, STAGES)),
    [saveData],
  );

  const handleCycleAssistant = () => {
    const ownedPool = catalog.filter((o) => saveData.ownedOperators[o.id]);
    const pool = ownedPool.length > 0 ? ownedPool : catalog;
    const idx = pool.findIndex((o) => o.id === assistant.id);
    const next = pool[(idx + 1) % pool.length];
    soundManager.playUiClick();
    onChangeAssistant(next.id);
    setLineIndex(0);
  };

  const handleTapAssistant = () => {
    const nextIdx = (safeLineIndex + 1) % homeEntries.length;
    const nextEntry = homeEntries[nextIdx];
    setLineIndex(nextIdx);
    soundManager.playUiClick();
    soundManager.playVoice(assistant.id, nextEntry.slot, nextEntry.line);
  };

  const handleSelectWallpaper = (wallpaperId: HomeWallpaperId) => {
    soundManager.playUiClick();
    onChangeWallpaper(wallpaperId);
    setShowWallpaperMenu(false);
  };

  const handleStepWallpaper = (delta: -1 | 1) => {
    const currentIdx = HOME_WALLPAPERS.findIndex((wp) => wp.id === activeWallpaper.id);
    const baseIdx = currentIdx >= 0 ? currentIdx : 0;
    const next = HOME_WALLPAPERS[(baseIdx + delta + HOME_WALLPAPERS.length) % HOME_WALLPAPERS.length];
    soundManager.playUiClick();
    onChangeWallpaper(next.id);
  };

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-gradient-to-br from-[#FFF9F0] via-[#FCEFD9] to-[#F7E0C4] text-[#4A3728]">
      {/* Lazy Switchable Lobby Wallpaper Stage */}
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
        {prevWallpaperUrl && prevWallpaperUrl !== loadedWallpaper?.url && (
          <img
            src={prevWallpaperUrl}
            alt=""
            className="absolute inset-0 h-full w-full object-cover object-[65%_center]"
            draggable={false}
          />
        )}
        {loadedWallpaper && (
          <img
            key={loadedWallpaper.id}
            src={loadedWallpaper.url}
            alt={activeWallpaper.name}
            className="animate-dessert-wallpaper absolute inset-0 h-full w-full object-cover object-[65%_center]"
            draggable={false}
          />
        )}

        {/* Adaptive Left-Card Contrast Scrim & Soft Atmospheric Glow */}
        <div
          className="absolute inset-0 transition-all duration-500"
          style={{ background: activeWallpaper.scrimStyle }}
        />
        <div
          className={`absolute inset-0 bg-gradient-to-t ${activeWallpaper.bottomVignetteClass} transition-colors duration-500`}
        />
        <div className="absolute -top-24 -left-24 h-80 w-80 rounded-full bg-[#FDE68A]/25 blur-3xl" />
        <div className="absolute -right-16 -bottom-24 h-[28rem] w-[28rem] rounded-full bg-[#FECDD3]/25 blur-3xl" />
      </div>

      {/* Click-outside Backdrop for Wallpaper Switcher Popover */}
      {showWallpaperMenu && (
        <button
          type="button"
          aria-label="关闭壁纸选择器"
          onClick={() => setShowWallpaperMenu(false)}
          className="fixed inset-0 z-25 cursor-default bg-transparent"
        />
      )}

      {/* Trickcal Crayon-Sticker Bakery Awning Top Bar */}
      <TrickcalAwningHeader
        showCornerBows
        showStar
        left={
          <>
            <div className="dessert-btn-jelly flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#C8A07A] bg-gradient-to-br from-[#FEF08A] via-[#FFF8EE] to-[#FAD6A5] p-1 shadow-[0_2px_8px_rgba(166,123,91,0.2)]">
              <img
                src={UI_ICONS.gameLogo}
                alt="晚宴前夜徽标"
                className="h-full w-full object-contain drop-shadow-2xs"
                draggable={false}
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-black tracking-tight text-[#4A3728] drop-shadow-[0_1px_0_rgba(255,255,255,0.9)]">
                  晚宴前夜
                </h1>
                <span className="rounded-full border-[1.5px] border-[#D4B08E] bg-gradient-to-r from-[#FFFDF9] to-[#FEF3C7] px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide text-[#B45309] shadow-2xs">
                  EVE OF THE FEAST
                </span>
              </div>
              <p className="truncate text-xs font-semibold text-[#8C6D56]">
                童话美食策略塔防 · 甜品屋小店大本营
              </p>
            </div>
          </>
        }
        right={
          <>
            {ENABLE_DEV_GM && onUpdateSave && (
              <TrickcalMacaronButton
                tone="lavender"
                size="sm"
                onClick={() => {
                  soundManager.playUiClick();
                  setShowGmModal(true);
                }}
                title="开发者 GM 测试工具（正式封包不保留）"
                aria-label="开发者 GM 测试工具"
              >
                <Bug className="h-3.5 w-3.5" />
              </TrickcalMacaronButton>
            )}

            {/* Warehouse / Inventory Unified Entry + Currency Quick Pills */}
            <button
              type="button"
              onClick={() => {
                soundManager.playUiClick();
                setShowWarehouseModal(true);
              }}
              className="dessert-chip-pill flex cursor-pointer items-center gap-2 rounded-full border-[1.5px] border-[#C8A07A] bg-gradient-to-b from-[#FFFDF9] to-[#FFF2DB] px-3.5 py-1.5 text-xs font-black text-[#4A3728] shadow-[0_2px_8px_rgba(166,123,91,0.16)]"
              title="打开甜品屋仓库，统一查看已持有资源与素材"
            >
              <Backpack className="h-4 w-4 shrink-0 text-[#D97706]" />
              <span>仓库</span>
              <span className="hidden items-center gap-1.5 border-l border-[#D8B48A] pl-2 text-[#78350F] lg:flex">
                <img src={UI_MATERIAL_ICONS['progression-token']} alt="代币" className="h-4 w-4 object-contain" />
                <span className="tabular-nums">{saveData.progressionTokens}</span>
                <span className="text-[#C8A682]">|</span>
                <Ticket className="h-3.5 w-3.5 text-[#0284C7]" />
                <span className="tabular-nums text-[#0369A1]">{saveData.gachaUnlockTickets}</span>
              </span>
            </button>

            {/* Star Count Badge */}
            <div className="flex items-center gap-1.5 rounded-full border-[1.5px] border-[#C8A07A] bg-gradient-to-b from-[#FFFDF9] to-[#FFF2DB] px-3.5 py-1.5 shadow-[0_2px_8px_rgba(166,123,91,0.16)]">
              <img
                src={UI_ICONS.stars}
                alt="收集星数"
                className="h-4.5 w-4.5 shrink-0 object-contain drop-shadow-2xs"
                draggable={false}
              />
              <span className="text-xs font-bold text-[#7B523F]">收集星数</span>
              <span className="tabular-nums text-sm font-black text-[#B45309]">
                {totalStarsEarned} / {totalStarsMax}
              </span>
            </div>

            {/* Wallpaper Scene Indicator & Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  soundManager.playUiClick();
                  setShowWallpaperMenu((prev) => !prev);
                }}
                className={`dessert-chip-pill flex cursor-pointer items-center gap-1.5 rounded-full border-[1.5px] border-[#C8A07A] px-3 py-1.5 text-xs font-bold text-[#4A3728] shadow-[0_2px_8px_rgba(166,123,91,0.16)] ${
                  showWallpaperMenu
                    ? 'bg-gradient-to-b from-[#FEF9C3] to-[#FDE68A]'
                    : 'bg-gradient-to-b from-[#FFFDF9] to-[#FFF2DB]'
                }`}
                title="展开全部分类场景壁纸（也可使用画面左右箭头切换）"
              >
                <img
                  src={UI_ICONS.wallpaperSwitch}
                  alt="场景壁纸"
                  className="h-4.5 w-4.5 shrink-0 object-contain"
                  draggable={false}
                />
                <span className="rounded-full bg-[#FDEBD2] px-2 py-0.5 text-[10px] font-black text-[#8B4B19]">
                  {isWallpaperLoading ? '加载中...' : activeWallpaper.name}
                </span>
              </button>

              {showWallpaperMenu && (
                <div className="animate-dessert-pop absolute top-full right-0 z-40 mt-3 w-84 rounded-3xl border-[1.5px] border-[#C8A07A] bg-[#FFFDF9]/98 p-3.5 shadow-[0_2px_8px_rgba(166,123,91,0.16),0_14px_30px_rgba(166,123,91,0.18)] backdrop-blur-md">
                  <div className="mb-2.5 flex items-center justify-between px-1">
                    <div className="flex items-center gap-2">
                      <img
                        src={UI_ICONS.wallpaperSwitch}
                        alt=""
                        className="h-6 w-6 object-contain"
                        draggable={false}
                      />
                      <div>
                        <div className="text-xs font-black text-[#4A3728]">大本营场景壁纸</div>
                        <div className="text-[10px] font-semibold text-[#8C6D56]">
                          也可直接点击左右两侧糖霜箭头切换
                        </div>
                      </div>
                    </div>
                    <span className="rounded-full border border-[#C8A07A]/80 bg-[#FEF08A] px-2 py-0.5 text-[10px] font-black text-[#5C3D2E]">
                      {HOME_WALLPAPERS.length} 场景
                    </span>
                  </div>

                  <div className="space-y-2">
                    {HOME_WALLPAPERS.map((wp) => {
                      const isSelected = wp.id === activeWallpaper.id;
                      return (
                        <button
                          key={wp.id}
                          type="button"
                          onClick={() => handleSelectWallpaper(wp.id)}
                          className={`dessert-btn-jelly flex w-full cursor-pointer items-center gap-2.5 rounded-2xl border-[1.5px] p-2.5 text-left ${
                            isSelected
                              ? 'border-[#C69C78] bg-gradient-to-r from-[#FEF9C3]/88 to-[#FFF1F2]/85 shadow-[0_2px_8px_rgba(166,123,91,0.2)]'
                              : 'border-[#D4B08E]/75 bg-[#FFF8EE]/90 hover:border-[#C69C78] hover:bg-[#FFFDF9]'
                          }`}
                        >
                          <div
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-white shadow-xs"
                            style={{
                              background: `linear-gradient(135deg, ${wp.swatchGradient[0]}, ${wp.swatchGradient[1]})`,
                            }}
                          >
                            {isSelected && <Check className="h-5 w-5 text-white drop-shadow-xs" />}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-xs font-black text-[#4A3728]">
                                {wp.name}
                              </span>
                              <span
                                className={`shrink-0 rounded-full px-1.5 py-0.2 text-[9px] font-extrabold ${
                                  isSelected
                                    ? 'bg-[#D97706] text-white'
                                    : 'bg-[#FDEBD2] text-[#9A5B25]'
                                }`}
                              >
                                {wp.badge}
                              </span>
                            </div>
                            <p className="mt-0.5 line-clamp-1 text-[10px] font-medium text-[#785A43]">
                              {wp.description}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-2.5 flex justify-center pt-1">
                    <img
                      src={UI_DECORS.creamDivider}
                      alt=""
                      className="h-3.5 w-auto object-contain opacity-80"
                      draggable={false}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Voice Language Toggle */}
            <TrickcalMacaronButton
              tone="cream"
              size="md"
              onClick={() => {
                soundManager.playUiClick();
                onToggleVoiceLanguage();
              }}
              title="切换角色配音语言（中文 / 日语）"
              aria-label={`切换角色配音语言（当前：${saveData.voiceLanguage === 'ja' ? '日本語' : '中文'}）`}
              className="relative"
            >
              <img
                src={UI_ICONS.voiceLang}
                alt="配音语言"
                className="h-4.5 w-4.5 object-contain"
                draggable={false}
              />
              <span className="pointer-events-none absolute -right-1 -bottom-1 rounded-full border border-[#C8A07A] bg-[#FEF08A] px-1 text-[9px] leading-tight font-black text-[#5C3D2E]">
                {saveData.voiceLanguage === 'ja' ? '日' : '中'}
              </span>
            </TrickcalMacaronButton>

            {/* BGM Toggle */}
            <TrickcalMacaronButton
              tone={saveData.bgmMuted || saveData.soundMuted ? 'cream' : 'honey'}
              active={!saveData.bgmMuted && !saveData.soundMuted}
              size="md"
              onClick={() => {
                soundManager.playUiClick();
                onToggleBgmMute();
              }}
              title={saveData.bgmMuted ? '点击开启背景音乐' : '点击关闭背景音乐'}
              aria-label={saveData.bgmMuted ? '点击开启背景音乐' : '点击关闭背景音乐'}
            >
              <img
                src={UI_ICONS.bgm}
                alt="背景音乐"
                className={`h-5 w-5 object-contain transition ${
                  saveData.bgmMuted || saveData.soundMuted ? 'opacity-45 grayscale' : ''
                }`}
                draggable={false}
              />
            </TrickcalMacaronButton>

            {/* SFX Toggle */}
            <TrickcalMacaronButton
              tone={saveData.soundMuted ? 'cream' : 'mint'}
              active={!saveData.soundMuted}
              size="md"
              onClick={onToggleMute}
              title={saveData.soundMuted ? '点击开启音效' : '点击静音'}
              aria-label={saveData.soundMuted ? '点击开启音效' : '点击静音'}
            >
              <img
                src={UI_ICONS.sfx}
                alt="音效开关"
                className={`h-5 w-5 object-contain transition ${
                  saveData.soundMuted ? 'opacity-45 grayscale' : ''
                }`}
                draggable={false}
              />
            </TrickcalMacaronButton>

            {/* Game Guide / Tutorial Encyclopedia */}
            <TrickcalMacaronButton
              tone="cream"
              size="md"
              onClick={() => {
                soundManager.playUiClick();
                setShowGuideModal(true);
              }}
              title="打开游戏指南与教学百科"
              aria-label="打开游戏指南与教学百科"
            >
              <img
                src={UI_ICONS.guideBook}
                alt="指南百科"
                className="h-5 w-5 object-contain"
                draggable={false}
              />
            </TrickcalMacaronButton>

            {/* Game Settings / Hotkeys Menu */}
            <TrickcalMacaronButton
              tone="cream"
              size="md"
              onClick={() => {
                soundManager.playUiClick();
                setShowSettingsModal(true);
              }}
              title="打开游戏菜单与战斗快捷键设置"
              aria-label="打开游戏菜单与战斗快捷键设置"
            >
              <Settings className="h-4.5 w-4.5 text-[#D97706]" />
            </TrickcalMacaronButton>

            {/* Reset Save */}
            {!confirmReset ? (
              <TrickcalMacaronButton
                tone="berry"
                size="md"
                onClick={() => {
                  soundManager.playUiClick();
                  setConfirmReset(true);
                }}
                title="清除本地通关存档"
                aria-label="清除本地通关存档"
              >
                <Trash2 className="h-4.5 w-4.5" />
              </TrickcalMacaronButton>
            ) : (
              <div className="animate-dessert-pop flex items-center gap-1.5 rounded-full border-[1.5px] border-[#C8A07A] bg-[#FFF1F2] px-3 py-1 text-xs font-extrabold shadow-[0_2px_8px_rgba(166,123,91,0.16)]">
                <span className="text-[#9F1239]">确认清空？</span>
                <button
                  type="button"
                  onClick={() => {
                    onResetSave();
                    setConfirmReset(false);
                  }}
                  className="dessert-chip-pill cursor-pointer rounded-full border border-[#C8A07A] bg-[#E11D48] px-2.5 py-0.5 text-white hover:bg-[#BE123C]"
                >
                  确定
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="dessert-chip-pill cursor-pointer rounded-full border border-[#C8A07A] bg-white px-2.5 py-0.5 text-[#5C3D2E]"
                >
                  取消
                </button>
              </div>
            )}
          </>
        }
      />

      {/* Main Content: Left Edge Arrow | Left Banner Stack + Right Grand Portrait Showcase | Right Edge Arrow */}
      <main className="relative z-10 flex min-h-0 w-full flex-1 items-center justify-center overflow-hidden">
        {/* Game-Themed Left Wallpaper Switcher Medallion */}
        <button
          type="button"
          onClick={() => handleStepWallpaper(-1)}
          title={`上一张场景壁纸（当前：${activeWallpaper.name}）`}
          aria-label="上一张大厅壁纸"
          className="dessert-btn-jelly group absolute top-1/2 left-2 z-30 flex -translate-y-1/2 cursor-pointer flex-col items-center gap-1 rounded-full bg-transparent p-1 focus:outline-none xl:left-4"
        >
          <img
            src={UI_DECORS.arrowWallpaperLeft}
            alt="上一张壁纸"
            className="h-16 w-16 object-contain drop-shadow-[0_10px_20px_rgba(92,61,46,0.28)] transition-transform duration-200 group-hover:scale-110 group-hover:-translate-x-1 xl:h-18 xl:w-18"
            draggable={false}
          />
          <span className="rounded-full border border-[#E59856]/70 bg-[#FFFDF9]/92 px-2 py-0.5 text-[9px] font-black text-[#9A5B25] opacity-0 shadow-xs backdrop-blur-xs transition-opacity duration-200 group-hover:opacity-100">
            上一幕
          </span>
        </button>

        {/* Game-Themed Right Wallpaper Switcher Medallion */}
        <button
          type="button"
          onClick={() => handleStepWallpaper(1)}
          title={`下一张场景壁纸（当前：${activeWallpaper.name}）`}
          aria-label="下一张大厅壁纸"
          className="dessert-btn-jelly group absolute top-1/2 right-2 z-30 flex -translate-y-1/2 cursor-pointer flex-col items-center gap-1 rounded-full bg-transparent p-1 focus:outline-none xl:right-4"
        >
          <img
            src={UI_DECORS.arrowWallpaperRight}
            alt="下一张壁纸"
            className="h-16 w-16 object-contain drop-shadow-[0_10px_20px_rgba(92,61,46,0.28)] transition-transform duration-200 group-hover:scale-110 group-hover:translate-x-1 xl:h-18 xl:w-18"
            draggable={false}
          />
          <span className="rounded-full border border-[#E59856]/70 bg-[#FFFDF9]/92 px-2 py-0.5 text-[9px] font-black text-[#9A5B25] opacity-0 shadow-xs backdrop-blur-xs transition-opacity duration-200 group-hover:opacity-100">
            下一幕
          </span>
        </button>

        <div className="mx-auto flex h-full w-full max-w-[104rem] items-center justify-between gap-5 px-16 xl:px-20">
          {/* Left: Irregular Die-Cut Stickers & Sticky-Note Lobby Navigation */}
          <section className="dessert-scroll-subtle relative z-20 flex max-h-full w-[38%] min-w-[30rem] max-w-[36rem] shrink-0 flex-col gap-3.5 overflow-y-auto px-2 pt-3 pb-3 max-xl:min-w-[27rem] max-xl:w-[41%]">
            {/* Row 1: Irregular Butter-Cookie Hero Plaque */}
            <button
              type="button"
              onClick={() => {
                soundManager.playUiClick();
                onGoStages();
              }}
              className="trickcal-sticker-btn group relative flex min-h-[12rem] w-full cursor-pointer items-center justify-center -rotate-[0.6deg] px-[16%] pt-[13%] pb-[17%] text-center hover:rotate-0"
            >
              <img
                src={UI_TRICKCAL_KIT.homeCtaCookieV2}
                alt=""
                aria-hidden="true"
                draggable={false}
                className="pointer-events-none absolute inset-0 h-full w-full object-fill saturate-[0.88] brightness-[1.02] select-none"
              />

              <div className="relative z-10 min-w-0">
                <div className="mb-1.5 inline-flex items-center gap-1.5 rounded-full border border-[#E5A3B3]/80 bg-[#FFF1F4]/95 px-2.5 py-0.5 text-[10px] font-extrabold tracking-[0.14em] text-[#BE123C] shadow-2xs">
                  <img
                    src={UI_ICONS.battleEmblem}
                    alt=""
                    className="h-3.5 w-3.5 object-contain"
                    draggable={false}
                  />
                  OPERATION
                </div>
                <h2 className="trickcal-display-font text-[32px] leading-tight tracking-[0.03em] text-[#7C2840]">选择关卡出击</h2>
                <p className="mt-1 text-[12.5px] leading-tight font-bold whitespace-nowrap text-[#A14A62]">
                  战役 · 试炼 · 沙盒
                </p>
                <span className="sr-only">
                  已开放 {STAGES.length} 张战役、试炼与剿灭地图 · 内置沙盒调试盒
                </span>
              </div>

              <div className="absolute top-1/2 right-[9%] z-10 flex h-18 w-18 -translate-y-1/2 items-center justify-center">
                <img
                  src={UI_TRICKCAL_KIT.stickerSparkle}
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  className="animate-dessert-twinkle pointer-events-none absolute -top-2.5 -right-2.5 h-8 w-8 object-contain"
                />
                <img
                  src={UI_DECORS.waxSeal}
                  alt=""
                  className="animate-dessert-seal h-18 w-18 object-contain drop-shadow-md transition-transform duration-300 group-hover:scale-110"
                  draggable={false}
                />
                <span
                  className="pointer-events-none absolute text-base font-black tracking-wider text-white"
                  style={{ textShadow: '0 2px 4px rgba(124, 45, 18, 0.85)' }}
                >
                  GO
                </span>
              </div>
            </button>

            {/* Row 2: Staggered Asymmetric Pair (Strawberry Wafer Ticket + Pinned Sticky Note) */}
            <div className="grid grid-cols-12 items-stretch gap-2.5">
              {/* Left (col-span-7): Strawberry Milk Wafer Ticket (Operator Roster) */}
              <button
                type="button"
                onClick={() => {
                  soundManager.playUiClick();
                  onGoOperators();
                }}
                className="trickcal-sticker-btn group relative col-span-7 flex min-h-[8.5rem] cursor-pointer items-center justify-between gap-2 rotate-[0.7deg] px-[16%] py-[14%] text-left hover:rotate-0"
              >
                <img
                  src={UI_TRICKCAL_KIT.homeTicketStrawberryV2}
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  className="pointer-events-none absolute inset-0 h-full w-full object-fill select-none"
                />
                <div className="relative z-10 min-w-0">
                  <div className="mb-1.5 inline-flex items-center gap-1 rounded-full border border-[#E5A3B3]/65 bg-white/88 px-2 py-0.5 text-[9.5px] font-extrabold tracking-[0.14em] text-[#BE123C] shadow-2xs">
                    <Sparkles className="h-2.5 w-2.5 shrink-0 text-[#F43F5E]" />
                    <span>ROSTER</span>
                  </div>
                  <h2 className="trickcal-display-font truncate text-[22px] leading-tight text-[#4A3728]">
                    干员名册
                  </h2>
                  <p className="mt-1 truncate text-[11.5px] font-semibold text-[#785A43]">
                    {catalog.length} 名店员已收录
                  </p>
                </div>
                <div className="relative z-10 mr-[1%] flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-[1.5px] border-[#D4A782] bg-gradient-to-br from-[#FFF8FA] via-[#FFF1F2] to-[#FCE7F3] shadow-[0_2px_8px_rgba(166,123,91,0.18)]">
                  <img
                    src={UI_ICONS.operatorsBook}
                    alt="干员档案"
                    className="h-8 w-8 object-contain drop-shadow-xs transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6"
                    draggable={false}
                  />
                </div>
              </button>

              {/* Right (col-span-5): Crooked Creamy Sticky Note (Shop & Recruit) */}
              <button
                type="button"
                onClick={() => {
                  soundManager.playUiClick();
                  onGoShop();
                }}
                className="trickcal-sticky-note -rotate-[1.3deg] hover:rotate-0 group relative col-span-5 flex cursor-pointer flex-col items-center justify-center gap-1.5 px-3 py-3.5 text-center"
              >
                <img
                  src={UI_TRICKCAL_KIT.stickyPinHeart}
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  className="pointer-events-none absolute -top-3 left-1/2 -translate-x-1/2 z-20 h-7 w-auto select-none drop-shadow-xs"
                />
                <div className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-[1.5px] border-[#D8B084] bg-gradient-to-br from-[#FFFDF9] via-[#FEF9C3] to-[#FDE68A]/75 text-[#D97706] shadow-[0_2px_8px_rgba(196,136,54,0.2)] transition-transform duration-300 group-hover:scale-110">
                  <Store className="h-4.5 w-4.5" />
                </div>
                <div className="w-full truncate text-sm font-black text-[#4A3728]">招募与商店</div>
                <div className="w-full truncate text-[10px] font-bold text-[#9A5B25]">
                  代币 {saveData.progressionTokens} · 券 {saveData.gachaUnlockTickets}
                </div>
              </button>
            </div>

            {/* Row 3: 4 Frameless Floating Cloud-Cookie Medallions */}
            <div className="grid grid-cols-4 gap-1.5 px-1">
              <button
                type="button"
                onClick={() => {
                  soundManager.playUiClick();
                  onGoRigLab();
                }}
                title="骨骼动作与拆件预览"
                className="trickcal-sticker-btn group flex cursor-pointer flex-col items-center gap-1 pt-1 text-center"
              >
                <div className="relative flex h-16 w-16 items-center justify-center">
                  <img
                    src={UI_TRICKCAL_KIT.cloudBiscuitBadge}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="pointer-events-none absolute inset-0 h-full w-full object-contain select-none"
                  />
                  <img
                    src={UI_ICONS.rigLab}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="relative z-10 h-7 w-7 object-contain drop-shadow-xs transition-transform duration-300 group-hover:scale-110 group-hover:rotate-6"
                  />
                </div>
                <span className="trickcal-display-font text-[15px] leading-tight text-[#4A3728] drop-shadow-[0_1px_0_rgba(255,255,255,0.9)]">
                  动骨实验室
                </span>
                <span className="sr-only">骨骼动作与拆件预览</span>
                <span className="rounded-full border border-[#C6DDF0] bg-white/88 px-2 py-0.5 text-[10px] font-bold text-[#0369A1] shadow-2xs">
                  10 部件
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundManager.playUiClick();
                  onGoWorkbench();
                }}
                title="甜品工坊"
                className="trickcal-sticker-btn group flex cursor-pointer flex-col items-center gap-1 pt-1 text-center"
              >
                <div className="relative flex h-16 w-16 items-center justify-center">
                  <img
                    src={UI_TRICKCAL_KIT.cloudBiscuitBadge}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="pointer-events-none absolute inset-0 h-full w-full object-contain select-none"
                  />
                  <Wrench
                    className="relative z-10 h-6 w-6 text-[#7E22CE] drop-shadow-2xs transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6"
                    aria-hidden="true"
                  />
                </div>
                <span className="trickcal-display-font text-[15px] leading-tight text-[#4A3728] drop-shadow-[0_1px_0_rgba(255,255,255,0.9)]">
                  甜品工坊
                </span>
                <span className="rounded-full border border-[#D8C5F0] bg-white/88 px-2 py-0.5 text-[10px] font-bold text-[#6B21A8] shadow-2xs">
                  自制 {saveData.customStages.length} 关
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundManager.playUiClick();
                  onGoTheaterArchive();
                }}
                title={`剧情回放图鉴 · 已收录 ${theaterArchiveSummary.unlocked}/${theaterArchiveSummary.total} 段`}
                className="trickcal-sticker-btn group flex cursor-pointer flex-col items-center gap-1 pt-1 text-center"
              >
                <div className="relative flex h-16 w-16 items-center justify-center">
                  <img
                    src={UI_TRICKCAL_KIT.cloudBiscuitBadge}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="pointer-events-none absolute inset-0 h-full w-full object-contain select-none"
                  />
                  <img
                    src={UI_ICONS.guideBook}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="relative z-10 h-7 w-7 object-contain drop-shadow-xs transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6"
                  />
                </div>
                <span className="trickcal-display-font text-[15px] leading-tight text-[#4A3728] drop-shadow-[0_1px_0_rgba(255,255,255,0.9)]">
                  剧情图鉴
                </span>
                <span className="sr-only">剧情回放图鉴</span>
                <span className="rounded-full border border-[#BFDBFE] bg-white/88 px-2 py-0.5 text-[10px] font-bold tabular-nums text-[#1D4ED8] shadow-2xs">
                  {theaterArchiveSummary.completionPct}%
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundManager.playUiClick();
                  onGoCombatCodex();
                }}
                title="作战图鉴 · 敌人属性与干员机制"
                className="trickcal-sticker-btn group flex cursor-pointer flex-col items-center gap-1 pt-1 text-center"
              >
                <div className="relative flex h-16 w-16 items-center justify-center">
                  <img
                    src={UI_TRICKCAL_KIT.cloudBiscuitBadge}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="pointer-events-none absolute inset-0 h-full w-full object-contain select-none"
                  />
                  <BookOpen
                    className="relative z-10 h-6 w-6 text-[#9C5E33] drop-shadow-2xs transition-transform duration-300 group-hover:scale-110"
                    aria-hidden="true"
                  />
                </div>
                <span className="trickcal-display-font text-[15px] leading-tight text-[#4A3728] drop-shadow-[0_1px_0_rgba(255,255,255,0.9)]">
                  作战图鉴
                </span>
                <span className="rounded-full border border-[#DEC0A1] bg-white/88 px-2 py-0.5 text-[10px] font-bold text-[#805033] shadow-2xs">
                  敌人·机制
                </span>
              </button>
            </div>

            {/* Row 4: Frameless Pinned Sticky Note Briefing */}
            <div className="trickcal-sticky-note -rotate-[0.4deg] px-4 py-3 text-xs">
              <img
                src={UI_TRICKCAL_KIT.washiMint}
                alt=""
                aria-hidden="true"
                draggable={false}
                className="pointer-events-none absolute -top-2.5 right-4 z-20 h-6 w-auto rotate-6 select-none opacity-95 drop-shadow-xs"
              />
              <div className="relative z-10 mb-2 flex items-center justify-between">
                <span className="flex items-center gap-1.5 rounded-full bg-white/88 px-2.5 py-0.5 font-black text-[#4A3728] shadow-2xs">
                  <img
                    src={UI_ICONS.victoryCrest}
                    alt=""
                    className="h-4.5 w-4.5 object-contain"
                    draggable={false}
                  />
                  甜品屋经营简报
                </span>
                <span className="tabular-nums rounded-full bg-white/88 px-2.5 py-0.5 text-[11px] font-black text-[#B45309] shadow-2xs">
                  完成度 {starProgressPct}%
                </span>
              </div>
              <div className="relative z-10 mb-2 h-2.5 overflow-hidden rounded-full bg-white/90 shadow-inner">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#F59E0B] via-[#FB7185] to-[#F472B6] transition-all duration-500"
                  style={{ width: `${starProgressPct}%` }}
                />
              </div>
              <div className="relative z-10 flex items-center justify-between text-[11px] font-bold text-[#6B4F3B]">
                <span>战区 {clearedStarStages}/{starStages.length}</span>
                <span>店员 {catalog.length}</span>
                <span>剧情 {theaterArchiveSummary.completionPct}%</span>
                <span className="sr-only">
                  战区进度：{clearedStarStages}/{starStages.length} 关已破
                </span>
              </div>
            </div>
          </section>

          {/* Right: Grand Open-Stage Assistant Standing Portrait Showcase */}
          <section className="relative flex h-full min-h-0 flex-1 items-end justify-center pt-2">
            {/* Soft stage halo matched to active wallpaper lighting */}
            <div
              className={`pointer-events-none absolute right-10 bottom-8 h-96 w-96 rounded-full bg-gradient-to-t ${activeWallpaper.assistantHaloClass} blur-3xl transition-colors duration-500`}
            />

            <div
              key={`${assistant.id}-${safeLineIndex}`}
              className="animate-dessert-pop absolute top-[6%] right-[2%] z-20 w-[40%] min-w-[18rem] max-w-[24rem]"
            >
              <div className="relative px-[10%] pt-[12%] pb-[16%]">
                <img
                  src={UI_TRICKCAL_KIT.dialogueBubble}
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  className="pointer-events-none absolute inset-0 h-full w-full object-fill select-none drop-shadow-[0_10px_20px_rgba(154,109,72,0.16)]"
                />
                <div className="relative z-10">
                  <p className="text-[13px] font-bold leading-relaxed text-[#4A3728]">
                    “{currentLine}”
                  </p>
                  <div className="mt-2 flex items-center justify-between gap-3 text-[11px] font-bold">
                    <span className="font-black text-[#5C3D2E]">{assistant.name}</span>
                    <button
                      type="button"
                      onClick={handleCycleAssistant}
                      className="dessert-chip-pill cursor-pointer rounded-full border-[1.5px] border-[#D6A66D] bg-[#FFF2DB] px-2.5 py-0.5 text-[10px] font-black text-[#5C3D2E] hover:bg-[#FAD6A5]"
                    >
                      换看板
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="absolute top-[42%] right-[2%] z-[5] w-[15rem] max-w-[30%] -rotate-1">
              <TrickcalJournalCard as="section" washi="mint" className="p-4">
                <div className="relative z-10">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <h2 className="trickcal-display-font text-[20px] text-[#4A2A1B]">今日营业手账</h2>
                    <img
                      src={UI_ICONS.victoryCrest}
                      alt=""
                      aria-hidden="true"
                      className="h-7 w-7 object-contain drop-shadow-xs"
                      draggable={false}
                    />
                  </div>
                  <dl className="trickcal-stat-ledger px-2 py-1 text-[11px]">
                    <div className="trickcal-stat-cell flex items-center justify-between gap-3 py-2">
                      <dt className="font-bold text-[#8C6D56]">当前看板</dt>
                      <dd className="font-black text-[#4A2A1B]">{assistant.name}</dd>
                    </div>
                    <div className="trickcal-stat-cell flex items-center justify-between gap-3 py-2">
                      <dt className="font-bold text-[#8C6D56]">战役进度</dt>
                      <dd className="font-black tabular-nums text-[#4A2A1B]">{clearedStarStages}/{starStages.length}</dd>
                    </div>
                    <div className="trickcal-stat-cell flex items-center justify-between gap-3 py-2">
                      <dt className="font-bold text-[#8C6D56]">店员档案</dt>
                      <dd className="font-black tabular-nums text-[#4A2A1B]">{catalog.length}</dd>
                    </div>
                    <div className="trickcal-stat-cell flex items-center justify-between gap-3 border-b-0 py-2">
                      <dt className="font-bold text-[#8C6D56]">剧情收录</dt>
                      <dd className="font-black tabular-nums text-[#4A2A1B]">{theaterArchiveSummary.unlocked}/{theaterArchiveSummary.total}</dd>
                    </div>
                  </dl>
                  <div className="mt-3 flex items-center justify-between rounded-2xl bg-[#FFF4DC]/85 px-3 py-2 text-[11px] font-black text-[#7B523F]">
                    <span>代币 {saveData.progressionTokens}</span>
                    <span>招募券 {saveData.gachaUnlockTickets}</span>
                  </div>
                </div>
              </TrickcalJournalCard>
            </div>

            {/* Frameless Grand Interactive Portrait (~96% container height so details pop cleanly) */}
            <button
              type="button"
              onClick={handleTapAssistant}
              className="group relative z-10 mr-auto flex h-[96%] w-[72%] cursor-pointer items-end justify-center focus:outline-none"
              title="点击立绘触发互动台词"
            >
              <div className="animate-dessert-float flex h-full w-full items-end justify-center transition-transform duration-300 group-hover:scale-[1.02] group-active:scale-[0.99]">
                <OperatorPortrait
                  visual={assistant.visual}
                  name={assistant.name}
                  className="max-h-full max-w-full w-auto origin-bottom object-contain drop-shadow-[0_18px_28px_rgba(74,55,40,0.24)]"
                  fallbackSize={240}
                />
              </div>
            </button>
          </section>
        </div>
      </main>

      <GameGuideModal isOpen={showGuideModal} onClose={() => setShowGuideModal(false)} />

      <WarehouseModal
        isOpen={showWarehouseModal}
        onClose={() => setShowWarehouseModal(false)}
        saveData={saveData}
        onGoShop={onGoShop}
        onGoOperators={onGoOperators}
      />

      {ENABLE_DEV_GM && onUpdateSave && (
        <GmDebugModal
          isOpen={showGmModal}
          onClose={() => setShowGmModal(false)}
          saveData={saveData}
          onUpdateSave={onUpdateSave}
          operatorCatalog={catalog}
        />
      )}

      <GameSettingsModal
        isOpen={showSettingsModal}
        onClose={() => setShowSettingsModal(false)}
        keybindings={saveData.battleKeybindings}
        onChangeKeybindings={onChangeKeybindings}
        onResetKeybindings={onResetKeybindings}
        soundMuted={saveData.soundMuted}
        onToggleMute={onToggleMute}
        bgmMuted={saveData.bgmMuted}
        onToggleBgmMute={onToggleBgmMute}
        voiceLanguage={saveData.voiceLanguage}
        onToggleVoiceLanguage={onToggleVoiceLanguage}
        onExportSave={onExportSave}
        onImportSaveJson={onImportSaveJson}
        isDesktopRuntime={isDesktopRuntime}
      />
    </div>
  );
}
