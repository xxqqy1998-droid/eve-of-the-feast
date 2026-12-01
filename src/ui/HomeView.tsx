import { useEffect, useMemo, useState } from 'react';
import { Backpack, BookOpen, Bug, Check, Settings, Sparkles, Store, Ticket, Trash2, Wrench } from 'lucide-react';
import { assetLifecycleManager } from '../assets/AssetLifecycleManager';
import { UI_DECORS, UI_ICONS, UI_MATERIAL_ICONS, acquireHomeWallpaper } from '../assets/uiAssets';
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

      {/* Sculpted Dimensional Top Navigation Bar */}
      <header className="dessert-topbar relative z-30 flex items-center justify-between px-8 py-3 backdrop-blur-md">
        <div className="flex items-center gap-3.5">
          <div className="dessert-btn-jelly flex h-11 w-11 items-center justify-center overflow-hidden rounded-2xl border-2 border-[#D97706] bg-gradient-to-br from-[#FEF08A] via-[#FFF8EE] to-[#FAD6A5] p-0.5 shadow-[0_4px_10px_rgba(217,119,6,0.22),inset_0_1px_0_rgba(255,255,255,0.85)]">
            <img
              src={UI_ICONS.gameLogo}
              alt="晚宴前夜徽标"
              className="h-full w-full object-contain drop-shadow-2xs"
              draggable={false}
            />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-black tracking-tight text-[#4A3728] drop-shadow-[0_1px_0_rgba(255,255,255,0.9)]">
                晚宴前夜
              </h1>
              <span className="rounded-full border border-[#E59856]/80 bg-gradient-to-r from-[#FFFDF9] to-[#FEF3C7] px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide text-[#B45309] shadow-2xs">
                EVE OF THE FEAST
              </span>
            </div>
            <p className="text-xs font-semibold text-[#8C6D56]">
              童话美食策略塔防 · 甜品屋小店大本营
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {ENABLE_DEV_GM && onUpdateSave && (
            <button
              type="button"
              onClick={() => {
                soundManager.playUiClick();
                setShowGmModal(true);
              }}
              className="dessert-chip-pill flex cursor-pointer items-center gap-1 rounded-2xl border-2 border-[#8B5CF6] bg-[#F5F3FF] px-3 py-1 text-xs font-black text-[#5B21B6] shadow-[0_3px_8px_rgba(124,58,237,0.12)] hover:bg-[#EDE9FE]"
              title="开发者 GM 测试工具（正式封包不保留）"
            >
              <Bug className="h-3.5 w-3.5" />
              <span>GM</span>
            </button>
          )}
          {/* Warehouse / Inventory Unified Entry + Currency Quick Pills */}
          <button
            type="button"
            onClick={() => {
              soundManager.playUiClick();
              setShowWarehouseModal(true);
            }}
            className="dessert-chip-pill flex cursor-pointer items-center gap-2 rounded-2xl border-2 border-[#E6CDB2] bg-gradient-to-b from-[#FFFDF9] to-[#FFF4E4] px-3 py-1 text-xs font-black text-[#5C3D2E] shadow-[0_3px_8px_rgba(92,61,46,0.08)] hover:border-[#E59856]"
            title="打开甜品屋仓库，统一查看已持有资源与素材"
          >
            <Backpack className="h-4 w-4 shrink-0 text-[#D97706]" />
            <span>仓库</span>
            <span className="hidden items-center gap-1.5 border-l border-[#E2C7A8] pl-2 text-[#78350F] lg:flex">
              <img src={UI_MATERIAL_ICONS['progression-token']} alt="代币" className="h-4 w-4 object-contain" />
              <span className="tabular-nums">{saveData.progressionTokens}</span>
              <span className="text-[#D6BFA8]">|</span>
              <Ticket className="h-3.5 w-3.5 text-[#0284C7]" />
              <span className="tabular-nums text-[#0369A1]">{saveData.gachaUnlockTickets}</span>
            </span>
          </button>
          {/* Star Count Badge */}
          <div className="flex items-center gap-1.5 rounded-2xl border-2 border-[#F59E0B]/60 bg-gradient-to-b from-[#FFFDF9] to-[#FEF3C7]/85 px-3.5 py-1 shadow-[0_3px_8px_rgba(217,119,6,0.12),inset_0_1px_0_rgba(255,255,255,0.9)]">
            <img
              src={UI_ICONS.stars}
              alt="收集星数"
              className="h-5 w-5 shrink-0 object-contain drop-shadow-2xs"
              draggable={false}
            />
            <span className="text-xs font-bold text-[#8C6D56]">收集星数</span>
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
              className={`dessert-chip-pill flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 px-3 py-1 text-xs font-bold shadow-[0_3px_8px_rgba(92,61,46,0.08),inset_0_1px_0_rgba(255,255,255,0.9)] ${
                showWallpaperMenu
                  ? 'border-[#D97706] bg-gradient-to-b from-[#FEF9C3] to-[#FDE68A] text-[#78350F]'
                  : 'border-[#E6CDB2] bg-gradient-to-b from-[#FFFDF9] to-[#FFF4E4] text-[#5C3D2E] hover:border-[#E59856]'
              }`}
              title="展开全部分类场景壁纸（也可使用画面左右箭头切换）"
            >
              <img
                src={UI_ICONS.wallpaperSwitch}
                alt="场景壁纸"
                className="h-5 w-5 shrink-0 object-contain"
                draggable={false}
              />
              <span className="rounded-md bg-[#FDEBD2] px-1.5 py-0.2 text-[10px] font-black text-[#9A5B25]">
                {isWallpaperLoading ? '加载中...' : activeWallpaper.name}
              </span>
            </button>

            {showWallpaperMenu && (
              <div className="animate-dessert-pop absolute top-full right-0 z-40 mt-2.5 w-84 rounded-3xl border-3 border-[#E59856] bg-[#FFFDF9]/97 p-3.5 shadow-2xl backdrop-blur-md">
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
                  <span className="rounded-full bg-[#FEF08A] px-2 py-0.5 text-[10px] font-black text-[#92400E]">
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
                        className={`dessert-btn-jelly flex w-full cursor-pointer items-center gap-2.5 rounded-2xl border-2 p-2.5 text-left ${
                          isSelected
                            ? 'border-[#D97706] bg-gradient-to-r from-[#FEF9C3]/85 to-[#FFF1F2]/80 shadow-sm'
                            : 'border-[#EEDCC5] bg-[#FFF8EE]/90 hover:border-[#E59856] hover:bg-[#FFFDF9]'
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
          <button
            type="button"
            onClick={() => {
              soundManager.playUiClick();
              onToggleVoiceLanguage();
            }}
            className="dessert-chip-pill flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-[#E6CDB2] bg-gradient-to-b from-[#FFFDF9] to-[#FFF4E4] px-3 py-1 text-xs font-bold text-[#5C3D2E] shadow-[0_3px_8px_rgba(92,61,46,0.08),inset_0_1px_0_rgba(255,255,255,0.9)] hover:border-[#E59856]"
            title="切换角色配音语言（中文 / 日语）"
          >
            <img
              src={UI_ICONS.voiceLang}
              alt="配音语言"
              className="h-5 w-5 shrink-0 object-contain"
              draggable={false}
            />
            <span>配音</span>
            <span className="rounded-md bg-[#FDEBD2] px-1.5 py-0.2 text-[10px] font-black text-[#9A5B25]">
              {saveData.voiceLanguage === 'ja' ? '日本語' : '中文'}
            </span>
          </button>

          {/* BGM Toggle */}
          <button
            type="button"
            onClick={() => {
              soundManager.playUiClick();
              onToggleBgmMute();
            }}
            className={`dessert-chip-pill flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 px-3 py-1 text-xs font-bold shadow-[0_3px_8px_rgba(92,61,46,0.08),inset_0_1px_0_rgba(255,255,255,0.9)] ${
              saveData.bgmMuted || saveData.soundMuted
                ? 'border-[#E2D5C5] bg-[#F5EFE6]/95 text-[#9C826C]'
                : 'border-[#E6CDB2] bg-gradient-to-b from-[#FFFDF9] to-[#FFF4E4] text-[#5C3D2E] hover:border-[#E59856]'
            }`}
            title={saveData.bgmMuted ? '点击开启背景音乐' : '点击关闭背景音乐'}
          >
            <img
              src={UI_ICONS.bgm}
              alt="背景音乐"
              className={`h-5 w-5 shrink-0 object-contain transition ${
                saveData.bgmMuted || saveData.soundMuted ? 'opacity-45 grayscale' : ''
              }`}
              draggable={false}
            />
            <span>{saveData.bgmMuted ? 'BGM 关' : 'BGM 开'}</span>
          </button>

          {/* SFX Toggle */}
          <button
            type="button"
            onClick={onToggleMute}
            className={`dessert-chip-pill flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 px-3 py-1 text-xs font-bold shadow-[0_3px_8px_rgba(92,61,46,0.08),inset_0_1px_0_rgba(255,255,255,0.9)] ${
              saveData.soundMuted
                ? 'border-[#E2D5C5] bg-[#F5EFE6]/95 text-[#9C826C]'
                : 'border-[#E6CDB2] bg-gradient-to-b from-[#FFFDF9] to-[#FFF4E4] text-[#5C3D2E] hover:border-[#E59856]'
            }`}
            title={saveData.soundMuted ? '点击开启音效' : '点击静音'}
          >
            <img
              src={UI_ICONS.sfx}
              alt="音效开关"
              className={`h-5 w-5 shrink-0 object-contain transition ${
                saveData.soundMuted ? 'opacity-45 grayscale' : ''
              }`}
              draggable={false}
            />
            <span>{saveData.soundMuted ? '已静音' : '音效开'}</span>
          </button>

          {/* Game Guide / Tutorial Encyclopedia */}
          <button
            type="button"
            onClick={() => {
              soundManager.playUiClick();
              setShowGuideModal(true);
            }}
            className="dessert-chip-pill flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-[#E6CDB2] bg-gradient-to-b from-[#FFFDF9] to-[#FFF4E4] px-3 py-1 text-xs font-bold text-[#5C3D2E] shadow-[0_3px_8px_rgba(92,61,46,0.08),inset_0_1px_0_rgba(255,255,255,0.9)] hover:border-[#E59856]"
            title="打开游戏指南与教学百科"
          >
            <img
              src={UI_ICONS.guideBook}
              alt="指南百科"
              className="h-5 w-5 shrink-0 object-contain"
              draggable={false}
            />
            <span>指南</span>
          </button>

          {/* Game Settings / Hotkeys Menu */}
          <button
            type="button"
            onClick={() => {
              soundManager.playUiClick();
              setShowSettingsModal(true);
            }}
            className="dessert-chip-pill flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-[#E6CDB2] bg-gradient-to-b from-[#FFFDF9] to-[#FFF4E4] px-3 py-1.5 text-xs font-bold text-[#5C3D2E] shadow-[0_3px_8px_rgba(92,61,46,0.08),inset_0_1px_0_rgba(255,255,255,0.9)] hover:border-[#E59856]"
            title="打开游戏菜单与战斗快捷键设置"
          >
            <Settings className="h-3.5 w-3.5 text-[#D97706]" />
            <span>设置</span>
          </button>

          {/* Reset Save */}
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => {
                soundManager.playUiClick();
                setConfirmReset(true);
              }}
              className="dessert-chip-pill flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-[#E6CDB2] bg-gradient-to-b from-[#FFFDF9] to-[#FFF4E4] px-3 py-1.5 text-xs font-bold text-[#8C6D56] shadow-[0_3px_8px_rgba(92,61,46,0.08)] hover:border-[#FDA4AF] hover:text-[#BE123C]"
              title="清除本地通关存档"
            >
              <Trash2 className="h-3.5 w-3.5" />
              重置存档
            </button>
          ) : (
            <div className="animate-dessert-pop flex items-center gap-1.5 rounded-2xl border-2 border-[#FB7185] bg-[#FFF1F2] px-3 py-1 text-xs font-extrabold shadow-sm">
              <span className="text-[#9F1239]">确认清空？</span>
              <button
                type="button"
                onClick={() => {
                  onResetSave();
                  setConfirmReset(false);
                }}
                className="dessert-chip-pill cursor-pointer rounded-lg bg-[#E11D48] px-2 py-0.5 text-white hover:bg-[#BE123C]"
              >
                确定
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="dessert-chip-pill cursor-pointer rounded-lg bg-white px-2 py-0.5 text-[#5C3D2E]"
              >
                取消
              </button>
            </div>
          )}
        </div>
      </header>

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

        <div className="mx-auto flex h-full w-full max-w-[82rem] items-center justify-between gap-4 px-18 xl:px-22">
          {/* Left: Harmonized Rich-Styled Banners & Briefing Stack */}
          <section className="dessert-scroll-subtle relative z-20 flex max-h-full w-full max-w-[25rem] shrink-0 flex-col gap-3 overflow-y-auto py-3 pr-1">
            {/* Primary Hero Card: Stage Select */}
            <button
              type="button"
              onClick={() => {
                soundManager.playUiClick();
                onGoStages();
              }}
              className="dessert-btn-jelly dessert-btn-shine dessert-btn-shine-auto dessert-banner-card group relative flex cursor-pointer items-center justify-between rounded-3xl border-3 border-[#D97706] bg-gradient-to-r from-[#FDE68A]/96 via-[#FAD6A5]/96 to-[#FBCFE8]/96 p-4.5 text-left backdrop-blur-md hover:shadow-xl"
            >
              <img
                src={UI_DECORS.cornerRibbon}
                alt=""
                className="pointer-events-none absolute -top-1.5 -left-1.5 h-11 w-11 -rotate-6 object-contain opacity-95 drop-shadow-xs transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-12"
                draggable={false}
              />

              <div className="relative z-10 pl-2">
                <div className="mb-1 inline-flex items-center gap-1.5 rounded-full border border-[#F59E0B]/45 bg-white/92 px-2.5 py-0.5 text-[11px] font-extrabold text-[#92400E] shadow-2xs">
                  <img
                    src={UI_ICONS.battleEmblem}
                    alt=""
                    className="h-4 w-4 object-contain"
                    draggable={false}
                  />
                  OPERATION · 作战入口
                </div>
                <h2 className="text-2xl font-black text-[#4A3728] drop-shadow-2xs">选择关卡出击</h2>
                <p className="mt-1 text-xs font-semibold text-[#6B4F3B]">
                  已开放 {STAGES.length} 张战役、试炼与剿灭地图 · 内置沙盒调试盒
                </p>
              </div>

              <div className="relative z-10 flex h-15 w-15 shrink-0 items-center justify-center">
                <img
                  src={UI_DECORS.sparkles}
                  alt=""
                  className="animate-dessert-twinkle pointer-events-none absolute -top-2 -right-2 h-8 w-8 object-contain"
                  draggable={false}
                />
                <img
                  src={UI_DECORS.waxSeal}
                  alt=""
                  className="animate-dessert-seal h-15 w-15 object-contain drop-shadow-md transition-transform duration-300 group-hover:scale-110"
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

            {/* Secondary Banner 1: Operator Roster (Harmonized Strawberry Gradient + Corner Clasp) */}
            <button
              type="button"
              onClick={() => {
                soundManager.playUiClick();
                onGoOperators();
              }}
              className="dessert-btn-jelly dessert-btn-shine dessert-banner-card group relative flex cursor-pointer items-center justify-between rounded-3xl border-3 border-[#FB7185]/80 bg-gradient-to-r from-[#FFE4E6]/96 via-[#FFF1F2]/96 to-[#FDEBD2]/95 p-4 text-left backdrop-blur-md hover:border-[#F43F5E]"
            >
              <img
                src={UI_DECORS.rosterRibbon}
                alt=""
                className="pointer-events-none absolute -top-1.5 -left-1.5 h-11 w-11 -rotate-6 object-contain opacity-95 drop-shadow-xs transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-12"
                draggable={false}
              />
              <div className="relative z-10 pl-2">
                <div className="mb-1 inline-flex items-center gap-1.5 rounded-full border border-[#FDA4AF]/60 bg-white/92 px-2.5 py-0.5 text-[11px] font-extrabold text-[#BE123C] shadow-2xs">
                  <Sparkles className="h-3 w-3 text-[#F43F5E]" />
                  ROSTER · 店员名册
                </div>
                <h2 className="text-xl font-black text-[#4A3728] drop-shadow-2xs">干员档案列表</h2>
                <p className="mt-0.5 text-xs font-semibold text-[#785A43]">
                  已收录 {catalog.length} 位店员 · 八大烹饪职业集结
                </p>
              </div>
              <div className="relative z-10 flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-2 border-white/90 bg-gradient-to-br from-[#FFE4E6] via-[#FFF1F2] to-[#FBCFE8] shadow-[0_4px_12px_rgba(244,63,94,0.18)]">
                <img
                  src={UI_ICONS.operatorsBook}
                  alt="干员档案"
                  className="h-12 w-12 object-contain drop-shadow-xs transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6"
                  draggable={false}
                />
              </div>
            </button>

            {/* Secondary Banner 2: Rig Lab (Harmonized Mint-Sky Crystal Gradient + Corner Clasp) */}
            <button
              type="button"
              onClick={() => {
                soundManager.playUiClick();
                onGoRigLab();
              }}
              className="dessert-btn-jelly dessert-btn-shine dessert-banner-card group relative flex cursor-pointer items-center justify-between rounded-3xl border-3 border-[#38BDF8]/80 bg-gradient-to-r from-[#E0F2FE]/96 via-[#F0F9FF]/96 to-[#FEF3C7]/90 p-4 text-left backdrop-blur-md hover:border-[#0EA5E9]"
            >
              <img
                src={UI_DECORS.rigLabCorner}
                alt=""
                className="pointer-events-none absolute -top-1.5 -left-1.5 h-11 w-11 -rotate-6 object-contain opacity-95 drop-shadow-xs transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-12"
                draggable={false}
              />
              <div className="relative z-10 pl-2">
                <div className="mb-1 inline-flex items-center gap-1.5 rounded-full border border-[#7DD3FC]/65 bg-white/92 px-2.5 py-0.5 text-[11px] font-extrabold text-[#0369A1] shadow-2xs">
                  <Sparkles className="h-3 w-3 text-[#0EA5E9]" />
                  RIG LAB · Q 版动骨实验室
                </div>
                <h2 className="text-lg font-black text-[#4A3728] drop-shadow-2xs">骨骼动作与拆件预览</h2>
                <p className="mt-0.5 text-xs font-semibold text-[#64748B]">
                  10 部件分层骨架 · 关键帧差分微调 · 实时引用计数
                </p>
              </div>
              <div className="relative z-10 flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl border-2 border-white/90 bg-gradient-to-br from-[#E0F2FE] via-[#F0F9FF] to-[#DDD6FE] shadow-[0_4px_12px_rgba(14,165,233,0.18)]">
                <img
                  src={UI_ICONS.rigLab}
                  alt="动骨实验室"
                  className="h-11 w-11 object-contain drop-shadow-xs transition-transform duration-300 group-hover:scale-110 group-hover:rotate-6"
                  draggable={false}
                />
              </div>
            </button>

            {/* Quick Duo Row: Shop/Gacha & Map Workbench */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  soundManager.playUiClick();
                  onGoShop();
                }}
                className="dessert-btn-jelly dessert-banner-card group flex cursor-pointer items-center gap-2 rounded-3xl border-3 border-[#F59E0B]/80 bg-gradient-to-br from-[#FEF3C7]/96 via-[#FFFBEB]/96 to-[#FDE68A]/90 p-3 text-left backdrop-blur-md hover:border-[#D97706]"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-white bg-[#FFFDF9] text-[#D97706] shadow-xs">
                  <Store className="h-5 w-5 transition-transform duration-300 group-hover:scale-110" />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-sm font-black text-[#4A3728]">招募与商店</div>
                  <div className="truncate text-[10px] font-bold text-[#9A5B25]">
                    代币 {saveData.progressionTokens} · 券 {saveData.gachaUnlockTickets}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundManager.playUiClick();
                  onGoWorkbench();
                }}
                className="dessert-btn-jelly dessert-banner-card group flex cursor-pointer items-center gap-2 rounded-3xl border-3 border-[#A78BFA]/80 bg-gradient-to-br from-[#F3E8FF]/96 via-[#FAF5FF]/96 to-[#FCE7F3]/90 p-3 text-left backdrop-blur-md hover:border-[#8B5CF6]"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-white bg-[#FFFDF9] text-[#7E22CE] shadow-xs">
                  <Wrench className="h-5 w-5 transition-transform duration-300 group-hover:scale-110" />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-sm font-black text-[#4A3728]">甜品工坊</div>
                  <div className="truncate text-[10px] font-bold text-[#6B21A8]">
                    地图设计 · 自制 {saveData.customStages.length} 关
                  </div>
                </div>
              </button>
            </div>

            {/* Theater Replay Archive Entry (Module C-3) */}
            <button
              type="button"
              onClick={() => {
                soundManager.playUiClick();
                onGoTheaterArchive();
              }}
              className="dessert-btn-jelly dessert-btn-shine dessert-banner-card group relative flex cursor-pointer items-center justify-between gap-3 rounded-3xl border-3 border-[#60A5FA]/80 bg-gradient-to-r from-[#E0F2FE]/96 via-[#F0F9FF]/96 to-[#FDEBD2]/92 p-3.5 text-left backdrop-blur-md hover:border-[#2563EB]"
            >
              <div className="relative z-10 flex min-w-0 items-center gap-2.5 pl-1">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border-2 border-white bg-gradient-to-br from-[#DBEAFE] via-[#EFF6FF] to-[#BFDBFE] text-[#1D4ED8] shadow-xs">
                  <img
                    src={UI_ICONS.guideBook}
                    alt="剧情回放图鉴"
                    className="h-9 w-9 object-contain drop-shadow-xs transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6"
                    draggable={false}
                  />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-sm font-black text-[#4A3728]">剧情回放图鉴</div>
                  <div className="truncate text-[10px] font-bold text-[#0369A1]">
                    已收录 {theaterArchiveSummary.unlocked}/{theaterArchiveSummary.total} 段 · 重看
                    {theaterArchiveSummary.viewed} 段
                  </div>
                </div>
              </div>
              <div className="relative z-10 flex w-20 shrink-0 flex-col items-end gap-1">
                <span className="tabular-nums text-[11px] font-black text-[#1D4ED8]">
                  {theaterArchiveSummary.completionPct}%
                </span>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/80 shadow-inner">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#60A5FA] via-[#38BDF8] to-[#F59E0B] transition-all duration-500"
                    style={{ width: `${theaterArchiveSummary.completionPct}%` }}
                  />
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => { soundManager.playUiClick(); onGoCombatCodex(); }}
              className="dessert-btn-jelly dessert-banner-card flex cursor-pointer items-center gap-2.5 rounded-3xl border-3 border-[#C68F5E] bg-[#FFF4DE] p-3 text-left hover:border-[#9C5E33]"
            >
              <BookOpen className="size-6 shrink-0 text-[#9C5E33]" aria-hidden="true" />
              <span><span className="block text-sm font-black text-[#4A3728]">作战图鉴</span><span className="block text-xs font-bold text-[#805033]">敌人属性 · 干员机制</span></span>
            </button>

            {/* Secondary Banner 3: Briefing / Progress Card (Harmonized Honey-Cream Biscuit Style) */}
            <div className="dessert-banner-card relative overflow-hidden rounded-3xl border-3 border-[#E59856]/85 bg-gradient-to-r from-[#FEF3C7]/94 via-[#FFFBF4]/95 to-[#FDEBD2]/94 p-4 text-xs backdrop-blur-md">
              <div className="mb-2 flex items-center justify-between">
                <span className="flex items-center gap-1.5 rounded-full border border-[#F59E0B]/35 bg-white/88 px-2.5 py-0.5 font-black text-[#5C3D2E] shadow-2xs">
                  <img
                    src={UI_ICONS.victoryCrest}
                    alt=""
                    className="h-4.5 w-4.5 object-contain"
                    draggable={false}
                  />
                  甜品屋经营简报
                </span>
                <span className="tabular-nums rounded-full bg-white/85 px-2.5 py-0.5 text-[11px] font-black text-[#B45309] shadow-2xs">
                  完成度 {starProgressPct}%
                </span>
              </div>
              <div className="mb-2 h-2.5 overflow-hidden rounded-full border border-[#E59856]/55 bg-[#FFFDF9]/90 shadow-inner">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#F59E0B] via-[#FB7185] to-[#F472B6] transition-all duration-500"
                  style={{ width: `${starProgressPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] font-bold text-[#6B4F3B]">
                <span>干员阵容：{catalog.length} 名全职业</span>
                <span>
                  战区进度：{clearedStarStages}/{starStages.length} 关已破
                </span>
              </div>
              <div className="mt-2 flex justify-center">
                <img
                  src={UI_DECORS.creamDivider}
                  alt=""
                  className="h-3.5 w-auto object-contain opacity-90"
                  draggable={false}
                />
              </div>
            </div>
          </section>

          {/* Right: Grand Open-Stage Assistant Standing Portrait Showcase */}
          <section className="relative flex h-full min-h-0 flex-1 items-end justify-center pt-2">
            {/* Soft stage halo matched to active wallpaper lighting */}
            <div
              className={`pointer-events-none absolute right-10 bottom-8 h-96 w-96 rounded-full bg-gradient-to-t ${activeWallpaper.assistantHaloClass} blur-3xl transition-colors duration-500`}
            />

            {/* Floating Compact Speech Bubble (anchored near upper-left without compressing portrait height!) */}
            <div
              key={`${assistant.id}-${safeLineIndex}`}
              className="animate-dessert-pop absolute top-4 left-0 z-20 max-w-xs rounded-3xl border-2 border-[#E6CDB2] bg-[#FFFDF9]/95 px-4 py-2.5 shadow-xl backdrop-blur-md xl:left-4"
            >
              <p className="text-[13px] font-bold leading-relaxed text-[#5C3D2E]">
                “{currentLine}”
              </p>
              <div className="mt-1.5 flex items-center justify-between gap-3 text-[11px] font-bold">
                <span className="font-black text-[#5C3D2E]">{assistant.name}</span>
                <button
                  type="button"
                  onClick={handleCycleAssistant}
                  className="dessert-chip-pill cursor-pointer rounded-full border border-[#E59856]/60 bg-[#FFF4E6] px-2.5 py-0.5 text-[10px] font-black text-[#9A5B25] hover:bg-[#FAD6A5]"
                >
                  换看板
                </button>
              </div>
              <div className="absolute -bottom-2 right-12 h-3.5 w-3.5 rotate-45 border-r-2 border-b-2 border-[#E6CDB2] bg-[#FFFDF9]" />
            </div>

            {/* Frameless Grand Interactive Portrait (~96% container height so details pop cleanly) */}
            <button
              type="button"
              onClick={handleTapAssistant}
              className="group relative z-10 flex h-[96%] w-full cursor-pointer items-end justify-center focus:outline-none"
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
