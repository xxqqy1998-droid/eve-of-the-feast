import { useEffect, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Croissant,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { assetLifecycleManager } from '../assets/AssetLifecycleManager';
import { UI_DECORS, UI_ICONS, acquireHomeWallpaper } from '../assets/uiAssets';
import { soundManager } from '../audio/SoundManager';
import { ROLE_SHORT_LABELS } from '../data/labels';
import { HOME_VOICE_SLOTS, OPERATOR_MAP, OPERATORS } from '../data/operators';
import type { GameSaveData } from '../data/saveStore';
import { STAGES } from '../data/stages';
import type { VoiceLineDef, VoiceLineSlot } from '../data/types';
import {
  HOME_WALLPAPERS,
  getHomeWallpaperDef,
  type HomeWallpaperId,
} from '../data/wallpapers';
import { OperatorPortrait } from './OperatorPortrait';

interface HomeViewProps {
  saveData: GameSaveData;
  onGoStages: () => void;
  onGoOperators: () => void;
  onGoRigLab: () => void;
  onChangeAssistant: (operatorId: string) => void;
  onChangeWallpaper: (wallpaperId: HomeWallpaperId) => void;
  onToggleMute: () => void;
  onToggleBgmMute: () => void;
  onToggleVoiceLanguage: () => void;
  onResetSave: () => void;
}

const ASSISTANT_LINES: Record<string, string[]> = {
  'op-croissant': [
    '黄油和焦糖今天也香气十足！随时准备去路口守门啦~',
    '只要有我在，黑糖姜饼卒，一只都别想溜进甜品屋啦~',
    '指挥官辛苦啦~要不要先尝一口刚出炉的蜂蜜牛角包再继续作战？',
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
    '遇到厚甲重装骑士也别慌，法术蓝莓雨会帮大家融化外壳的~',
    '扎堆过来的敌方甜品，刚好一发爆浆溅射全部带走！',
    '黑巧魔导书的午后研读时间到了，今天想看哪种甜点秘术呢？',
  ],
  'op-mint': [
    '用冰爽薄荷糖浆把急匆匆的敌人全都黏住减速吧~',
    '慢下来之后，甜品屋的大家就能从容喝着下午茶防守啦。',
    '来一杯加双份薄荷碎冰的圣代吗？能让整个指挥室都清醒过来哦！',
  ],
};

export function HomeView({
  saveData,
  onGoStages,
  onGoOperators,
  onGoRigLab,
  onChangeAssistant,
  onChangeWallpaper,
  onToggleMute,
  onToggleBgmMute,
  onToggleVoiceLanguage,
  onResetSave,
}: HomeViewProps) {
  const [lineIndex, setLineIndex] = useState(0);
  const [confirmReset, setConfirmReset] = useState(false);
  const [showWallpaperMenu, setShowWallpaperMenu] = useState(false);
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

  const assistant = OPERATOR_MAP[saveData.assistantOperatorId] ?? OPERATORS[0];
  const configuredHomeEntries = HOME_VOICE_SLOTS.map((slot) => {
    const line = assistant.voiceLines?.[slot];
    return line ? { slot, line } : null;
  }).filter((entry): entry is { slot: VoiceLineSlot; line: VoiceLineDef } => entry !== null);

  const fallbackLines = ASSISTANT_LINES[assistant.id] ?? ['欢迎回到甜品防线指挥室~'];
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

  const totalStarsEarned = STAGES.reduce(
    (sum, st) => sum + (saveData.stageProgress[st.id]?.stars ?? 0),
    0,
  );
  const totalStarsMax = STAGES.length * 3;
  const starProgressPct = totalStarsMax > 0 ? Math.round((totalStarsEarned / totalStarsMax) * 100) : 0;

  const handleCycleAssistant = () => {
    const idx = OPERATORS.findIndex((o) => o.id === assistant.id);
    const next = OPERATORS[(idx + 1) % OPERATORS.length];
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

      {/* Top Navigation Bar */}
      <header className="relative z-30 flex items-center justify-between border-b-2 border-[#EEDCC5]/90 bg-[#FFFDF9]/88 px-8 py-3 shadow-xs backdrop-blur-md">
        <div className="flex items-center gap-3.5">
          <div className="dessert-btn-jelly flex h-11 w-11 items-center justify-center rounded-2xl border-2 border-[#D97706] bg-gradient-to-br from-[#FEF08A] to-[#FAD6A5] shadow-sm">
            <Croissant className="h-6 w-6 text-[#5C3D2E]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-black tracking-tight text-[#4A3728]">甜点防线</h1>
              <span className="rounded-full border border-[#E59856] bg-[#FFFDF9] px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide text-[#B45309]">
                DESSERT DEFENSE
              </span>
            </div>
            <p className="text-xs font-medium text-[#8C6D56]">
              软糯甜品屋策略塔防 · 单机沙盒指挥室
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Star Count Badge */}
          <div className="flex items-center gap-1.5 rounded-2xl border-2 border-[#FDE68A] bg-[#FFFDF9]/95 px-3 py-1 shadow-xs">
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

          {/* Switchable Wallpaper Trigger + Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                soundManager.playUiClick();
                setShowWallpaperMenu((prev) => !prev);
              }}
              className={`dessert-chip-pill flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 px-3 py-1 text-xs font-bold ${
                showWallpaperMenu
                  ? 'border-[#D97706] bg-[#FEF08A]/95 text-[#78350F] shadow-sm'
                  : 'border-[#E6CDB2] bg-[#FFFDF9]/95 text-[#5C3D2E] hover:border-[#E59856] hover:bg-[#FFF4E6]'
              }`}
              title="切换主界面场景壁纸"
            >
              <img
                src={UI_ICONS.wallpaperSwitch}
                alt="切换壁纸"
                className="h-5 w-5 shrink-0 object-contain"
                draggable={false}
              />
              <span>壁纸</span>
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
                      <div className="text-xs font-black text-[#4A3728]">指挥室场景壁纸</div>
                      <div className="text-[10px] font-semibold text-[#8C6D56]">
                        {HOME_WALLPAPERS.length} 套实景烘焙舞台 · 切换自动记忆
                      </div>
                    </div>
                  </div>
                  <span className="rounded-full bg-[#FEF08A] px-2 py-0.5 text-[10px] font-black text-[#92400E]">
                    按需懒加载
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

                <div className="mt-2.5 flex flex-col items-center gap-1 pt-1">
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
            className="dessert-chip-pill flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-[#E6CDB2] bg-[#FFFDF9]/95 px-3 py-1 text-xs font-bold text-[#5C3D2E] hover:border-[#E59856] hover:bg-[#FFF4E6]"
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
            className={`dessert-chip-pill flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 px-3 py-1 text-xs font-bold ${
              saveData.bgmMuted || saveData.soundMuted
                ? 'border-[#E2D5C5] bg-[#F5EFE6]/95 text-[#9C826C]'
                : 'border-[#E6CDB2] bg-[#FFFDF9]/95 text-[#5C3D2E] hover:border-[#E59856] hover:bg-[#FFF4E6]'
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
            className={`dessert-chip-pill flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 px-3 py-1 text-xs font-bold ${
              saveData.soundMuted
                ? 'border-[#E2D5C5] bg-[#F5EFE6]/95 text-[#9C826C]'
                : 'border-[#E6CDB2] bg-[#FFFDF9]/95 text-[#5C3D2E] hover:border-[#E59856] hover:bg-[#FFF4E6]'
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

          {/* Reset Save */}
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => {
                soundManager.playUiClick();
                setConfirmReset(true);
              }}
              className="dessert-chip-pill flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-[#E6CDB2] bg-[#FFFDF9]/90 px-3 py-1.5 text-xs font-bold text-[#8C6D56] hover:border-[#FDA4AF] hover:text-[#BE123C]"
              title="清除本地通关存档"
            >
              <Trash2 className="h-3.5 w-3.5" />
              重置存档
            </button>
          ) : (
            <div className="animate-dessert-pop flex items-center gap-1.5 rounded-2xl border-2 border-[#FB7185] bg-[#FFF1F2] px-3 py-1 text-xs font-extrabold">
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

      {/* Main Content: Left UI Menu + Right Open-Stage Assistant Portrait */}
      <main className="relative z-10 mx-auto flex min-h-0 w-full max-w-6xl flex-1 items-center justify-between gap-6 overflow-hidden px-8 py-4">
        {/* Left: Navigation Cards & Briefing */}
        <section className="dessert-scroll relative z-20 flex max-h-full w-full max-w-md shrink-0 flex-col gap-3 overflow-y-auto pr-1.5">
          {/* Primary Hero Card: Stage Select */}
          <button
            type="button"
            onClick={() => {
              soundManager.playUiClick();
              onGoStages();
            }}
            className="dessert-btn-jelly dessert-btn-shine dessert-btn-shine-auto group relative flex cursor-pointer items-center justify-between rounded-3xl border-4 border-[#D97706] bg-gradient-to-r from-[#FDE68A]/96 via-[#FAD6A5]/96 to-[#FBCFE8]/96 p-5 text-left shadow-lg backdrop-blur-md hover:shadow-xl"
          >
            {/* Decorative Croissant Corner Ribbon */}
            <img
              src={UI_DECORS.cornerRibbon}
              alt=""
              className="pointer-events-none absolute -top-1.5 -left-1.5 h-12 w-12 -rotate-6 object-contain opacity-90 drop-shadow-xs transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-12"
              draggable={false}
            />

            <div className="relative z-10 pl-2">
              <div className="mb-1 inline-flex items-center gap-1.5 rounded-full border border-[#F59E0B]/40 bg-white/90 px-2.5 py-0.5 text-[11px] font-extrabold text-[#92400E] shadow-2xs">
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
                已开放 {STAGES.length} 张测试与试炼地图 · 内置沙盒调试盒
              </p>
            </div>

            {/* Wax Seal GO Medallion */}
            <div className="relative z-10 flex h-16 w-16 shrink-0 items-center justify-center">
              <img
                src={UI_DECORS.sparkles}
                alt=""
                className="animate-dessert-twinkle pointer-events-none absolute -top-2 -right-2 h-8 w-8 object-contain"
                draggable={false}
              />
              <img
                src={UI_DECORS.waxSeal}
                alt=""
                className="animate-dessert-seal h-16 w-16 object-contain drop-shadow-md transition-transform duration-300 group-hover:scale-110"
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

          {/* Operator Roster Card */}
          <button
            type="button"
            onClick={() => {
              soundManager.playUiClick();
              onGoOperators();
            }}
            className="dessert-btn-jelly dessert-btn-shine group flex cursor-pointer items-center justify-between rounded-3xl border-3 border-[#E2C7A8] bg-[#FFFDF9]/93 p-4.5 text-left shadow-md backdrop-blur-md hover:border-[#FB7185] hover:shadow-lg"
          >
            <div>
              <div className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-[#FFF1F2] px-2.5 py-0.5 text-[11px] font-extrabold text-[#BE123C]">
                ROSTER · 甜点名册
              </div>
              <h2 className="text-xl font-black text-[#4A3728]">干员档案列表</h2>
              <p className="mt-1 text-xs font-semibold text-[#8C6D56]">
                已收录 {OPERATORS.length} 位甜品师 · 六大基础职业集结
              </p>
            </div>
            <div className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-2 border-[#FECDD3]/80 bg-gradient-to-br from-[#FFF1F2] to-[#FCE7F3] shadow-2xs">
              <img
                src={UI_ICONS.operatorsBook}
                alt="干员档案"
                className="h-12 w-12 object-contain drop-shadow-xs transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6"
                draggable={false}
              />
            </div>
          </button>

          {/* Rig Lab Card */}
          <button
            type="button"
            onClick={() => {
              soundManager.playUiClick();
              onGoRigLab();
            }}
            className="dessert-btn-jelly dessert-btn-shine group flex cursor-pointer items-center justify-between rounded-3xl border-3 border-[#BAE6FD] bg-[#FFFDF9]/93 p-4 text-left shadow-md backdrop-blur-md hover:border-[#0EA5E9] hover:shadow-lg"
          >
            <div>
              <div className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-[#E0F2FE] px-2.5 py-0.5 text-[11px] font-extrabold text-[#0369A1]">
                RIG LAB · Q 版动骨实验室
              </div>
              <h2 className="text-lg font-black text-[#4A3728]">骨骼动作与拆件预览</h2>
              <p className="mt-0.5 text-xs font-semibold text-[#8C6D56]">
                10 部件分层骨架 · 关键帧差分微调 · 实时引用计数
              </p>
            </div>
            <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl border-2 border-[#BAE6FD]/90 bg-gradient-to-br from-[#E0F2FE] to-[#EFF6FF] shadow-2xs">
              <img
                src={UI_ICONS.rigLab}
                alt="动骨实验室"
                className="h-11 w-11 object-contain drop-shadow-xs transition-transform duration-300 group-hover:scale-110 group-hover:rotate-6"
                draggable={false}
              />
            </div>
          </button>

          {/* Briefing / Progress Card */}
          <div className="rounded-3xl border-2 border-[#E6CDB2] bg-[#FFFDF9]/90 p-4 text-xs shadow-sm backdrop-blur-md">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-black text-[#5C3D2E]">
                <img
                  src={UI_ICONS.victoryCrest}
                  alt=""
                  className="h-5 w-5 object-contain"
                  draggable={false}
                />
                甜品指挥室简报
              </span>
              <span className="tabular-nums font-extrabold text-[#B45309]">
                完成度 {starProgressPct}%
              </span>
            </div>
            <div className="mb-2.5 h-2.5 overflow-hidden rounded-full border border-[#EEDCC5] bg-[#F3E1CC]/80">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#F59E0B] via-[#FB7185] to-[#F472B6] transition-all duration-500"
                style={{ width: `${starProgressPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-semibold text-[#8C6D56]">
              <span>干员阵容：{OPERATORS.length} 名全职业</span>
              <span>战区进度：{Object.keys(saveData.stageProgress).length}/{STAGES.length} 关已破</span>
            </div>
            <div className="mt-2 flex justify-center">
              <img
                src={UI_DECORS.creamDivider}
                alt=""
                className="h-3.5 w-auto object-contain opacity-85"
                draggable={false}
              />
            </div>
          </div>
        </section>

        {/* Right: Open-Stage Assistant Standing Portrait Showcase */}
        <section className="relative flex h-full min-h-0 flex-1 flex-col items-center justify-between pt-2 pb-1">
          {/* Soft stage halo matched to active wallpaper lighting */}
          <div
            className={`pointer-events-none absolute right-6 bottom-6 h-80 w-80 rounded-full bg-gradient-to-t ${activeWallpaper.assistantHaloClass} blur-2xl transition-colors duration-500`}
          />

          {/* Floating Speech Bubble */}
          <div
            key={`${assistant.id}-${safeLineIndex}`}
            className="animate-dessert-pop relative z-20 mb-2 max-w-sm shrink-0 self-start rounded-3xl border-2 border-[#E6CDB2] bg-[#FFFDF9]/95 px-5 py-3 shadow-lg backdrop-blur-md lg:ml-4"
          >
            <p className="text-sm font-bold leading-relaxed text-[#5C3D2E]">“{currentLine}”</p>
            <div className="mt-2 flex items-center justify-between gap-3 text-[11px] font-bold text-[#A17C5E]">
              <span className="flex items-center gap-1.5">
                <span className="rounded-md bg-[#FDEBD2] px-1.5 py-0.5 text-[10px] font-black text-[#9A5B25]">
                  {ROLE_SHORT_LABELS[assistant.role]}
                </span>
                <span className="font-black text-[#5C3D2E]">{assistant.name}</span>
                <span className="text-[10px] text-[#B45309]">· {assistant.title}</span>
                <span className="tabular-nums rounded bg-[#F5EFE6] px-1 py-0.2 text-[9px] font-extrabold text-[#8C6D56]">
                  {safeLineIndex + 1}/{homeEntries.length}
                </span>
              </span>
              <button
                type="button"
                onClick={handleCycleAssistant}
                className="dessert-chip-pill cursor-pointer rounded-full border border-[#E59856]/60 bg-[#FFF4E6] px-2.5 py-0.5 text-[#9A5B25] hover:bg-[#FAD6A5]"
              >
                换一位看板
              </button>
            </div>
            <div className="absolute -bottom-2 left-1/2 h-3.5 w-3.5 -translate-x-1/2 rotate-45 border-r-2 border-b-2 border-[#E6CDB2] bg-[#FFFDF9]" />
          </div>

          {/* Frameless Interactive Portrait */}
          <button
            type="button"
            onClick={handleTapAssistant}
            className="group relative z-10 flex min-h-0 w-full flex-1 cursor-pointer items-end justify-center focus:outline-none"
            title="点一点看板立绘互动"
          >
            <div className="animate-dessert-float flex h-full min-h-0 w-full items-end justify-center transition-transform duration-300 group-hover:scale-[1.02] group-active:scale-[0.99]">
              <OperatorPortrait
                visual={assistant.visual}
                name={assistant.name}
                className="max-h-full max-w-full w-auto object-contain drop-shadow-[0_14px_24px_rgba(74,55,40,0.22)]"
                fallbackSize={200}
              />
            </div>
          </button>

          {/* Bottom Caption + Quick Wallpaper Stepper Bar */}
          <div className="relative z-20 mt-1 flex max-w-full shrink-0 flex-wrap items-center justify-center gap-2 rounded-full border border-[#E6CDB2]/90 bg-[#FFFDF9]/90 px-3.5 py-1 text-[11px] font-bold text-[#8C6D56] shadow-sm backdrop-blur-md">
            <span className="flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-[#D97706]" />
              <span>点击立绘互动触发语音台词</span>
            </span>
            {configuredHomeEntries.length > 0 && (
              <span className="rounded-full bg-[#E0F2FE] px-2 py-0.5 text-[10px] font-black text-[#0369A1]">
                VO 槽位已绑定（{configuredHomeEntries.length}句）
              </span>
            )}
            <span className="h-3.5 w-px bg-[#E6CDB2]" />
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => handleStepWallpaper(-1)}
                className="dessert-chip-pill flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-[#FFF4E6] text-[#9A5B25] hover:bg-[#FAD6A5]"
                title="上一张大厅壁纸"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  soundManager.playUiClick();
                  setShowWallpaperMenu((prev) => !prev);
                }}
                className="dessert-chip-pill flex cursor-pointer items-center gap-1 rounded-full bg-[#FFF4E6] px-2 py-0.5 text-[10px] font-black text-[#9A5B25] hover:bg-[#FAD6A5]"
                title="选择指挥室场景壁纸"
              >
                <img
                  src={UI_ICONS.wallpaperSwitch}
                  alt=""
                  className="h-3.5 w-3.5 object-contain"
                  draggable={false}
                />
                <span>{activeWallpaper.name}</span>
              </button>
              <button
                type="button"
                onClick={() => handleStepWallpaper(1)}
                className="dessert-chip-pill flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-[#FFF4E6] text-[#9A5B25] hover:bg-[#FAD6A5]"
                title="下一张大厅壁纸"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
