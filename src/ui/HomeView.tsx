import { useState } from 'react';
import {
  Bone,
  BookOpen,
  Croissant,
  Music,
  Sparkles,
  Star,
  Swords,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { soundManager } from '../audio/SoundManager';
import { ROLE_SHORT_LABELS } from '../data/labels';
import { HOME_VOICE_SLOTS, OPERATOR_MAP, OPERATORS } from '../data/operators';
import type { GameSaveData } from '../data/saveStore';
import { STAGES } from '../data/stages';
import type { VoiceLineDef, VoiceLineSlot } from '../data/types';
import { OperatorPortrait } from './OperatorPortrait';

interface HomeViewProps {
  saveData: GameSaveData;
  onGoStages: () => void;
  onGoOperators: () => void;
  onGoRigLab: () => void;
  onChangeAssistant: (operatorId: string) => void;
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
  onToggleMute,
  onToggleBgmMute,
  onToggleVoiceLanguage,
  onResetSave,
}: HomeViewProps) {
  const [lineIndex, setLineIndex] = useState(0);
  const [confirmReset, setConfirmReset] = useState(false);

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

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-gradient-to-br from-[#FFF9F0] via-[#FCEFD9] to-[#F7E0C4] text-[#4A3728]">
      {/* Warm Pastel Ambient Glows */}
      <div className="pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full bg-[#FDE68A]/40 blur-3xl" />
      <div className="pointer-events-none absolute -right-16 -bottom-24 h-[28rem] w-[28rem] rounded-full bg-[#FECDD3]/45 blur-3xl" />
      <div className="pointer-events-none absolute top-1/3 right-1/4 h-72 w-72 rounded-full bg-[#FDE68A]/35 blur-3xl" />

      {/* Top Navigation Bar */}
      <header className="relative z-20 flex items-center justify-between border-b-2 border-[#EEDCC5]/80 bg-[#FFFDF9]/80 px-8 py-3.5 backdrop-blur-md">
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl border-2 border-[#D97706] bg-gradient-to-br from-[#FEF08A] to-[#FAD6A5] shadow-sm">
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

        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-2 rounded-2xl border-2 border-[#FDE68A] bg-[#FFFDF9]/90 px-4 py-1.5 shadow-xs">
            <Star className="h-4 w-4 fill-[#FACC15] text-[#D97706]" />
            <span className="text-xs font-bold text-[#8C6D56]">收集星数</span>
            <span className="tabular-nums text-sm font-black text-[#B45309]">
              {totalStarsEarned} / {totalStarsMax}
            </span>
          </div>

          <button
            type="button"
            onClick={onToggleVoiceLanguage}
            className="flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-[#E6CDB2] bg-[#FFFDF9]/90 px-3 py-1.5 text-xs font-bold text-[#5C3D2E] transition hover:bg-[#FFF4E6] active:scale-95"
            title="切换角色配音语言（中文 / 日语）"
          >
            <span>配音</span>
            <span className="rounded-md bg-[#FDEBD2] px-1.5 py-0.2 text-[10px] font-black text-[#9A5B25]">
              {saveData.voiceLanguage === 'ja' ? '日本語' : '中文'}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleBgmMute}
            className={`flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 px-3 py-1.5 text-xs font-bold transition active:scale-95 ${
              saveData.bgmMuted || saveData.soundMuted
                ? 'border-[#E2D5C5] bg-[#F5EFE6] text-[#9C826C]'
                : 'border-[#E6CDB2] bg-[#FFFDF9]/90 text-[#5C3D2E] hover:bg-[#FFF4E6]'
            }`}
            title={saveData.bgmMuted ? '点击开启背景音乐' : '点击关闭背景音乐'}
          >
            <Music className="h-4 w-4" />
            {saveData.bgmMuted ? 'BGM 关' : 'BGM 开'}
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            className={`flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 px-3 py-1.5 text-xs font-bold transition active:scale-95 ${
              saveData.soundMuted
                ? 'border-[#E2D5C5] bg-[#F5EFE6] text-[#9C826C]'
                : 'border-[#E6CDB2] bg-[#FFFDF9]/90 text-[#5C3D2E] hover:bg-[#FFF4E6]'
            }`}
            title={saveData.soundMuted ? '点击开启音效' : '点击静音'}
          >
            {saveData.soundMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            {saveData.soundMuted ? '已静音' : '音效开'}
          </button>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-[#E6CDB2] bg-[#FFFDF9]/85 px-3 py-1.5 text-xs font-bold text-[#8C6D56] transition hover:border-[#FDA4AF] hover:text-[#BE123C]"
              title="清除本地通关存档"
            >
              <Trash2 className="h-3.5 w-3.5" />
              重置存档
            </button>
          ) : (
            <div className="flex items-center gap-1.5 rounded-2xl border-2 border-[#FB7185] bg-[#FFF1F2] px-3 py-1 text-xs font-extrabold">
              <span className="text-[#9F1239]">确认清空？</span>
              <button
                type="button"
                onClick={() => {
                  onResetSave();
                  setConfirmReset(false);
                }}
                className="cursor-pointer rounded-lg bg-[#E11D48] px-2 py-0.5 text-white hover:bg-[#BE123C]"
              >
                确定
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="cursor-pointer rounded-lg bg-white px-2 py-0.5 text-[#5C3D2E]"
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
        <section className="relative z-20 flex max-h-full w-full max-w-md shrink-0 flex-col gap-3 overflow-y-auto pr-1">
          <button
            type="button"
            onClick={onGoStages}
            className="group flex cursor-pointer items-center justify-between rounded-3xl border-4 border-[#D97706] bg-gradient-to-r from-[#FDE68A]/95 via-[#FAD6A5]/95 to-[#FBCFE8]/95 p-5 text-left shadow-lg backdrop-blur-sm transition hover:-translate-y-1 hover:shadow-xl active:scale-[0.99]"
          >
            <div>
              <div className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-white/85 px-2.5 py-0.5 text-[11px] font-extrabold text-[#92400E]">
                <Swords className="h-3.5 w-3.5" />
                OPERATION · 作战入口
              </div>
              <h2 className="text-2xl font-black text-[#4A3728]">选择关卡出击</h2>
              <p className="mt-1 text-xs font-semibold text-[#6B4F3B]">
                已开放 {STAGES.length} 张测试与试炼地图 · 内置沙盒调试盒
              </p>
            </div>
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-2 border-[#5C3D2E] bg-[#FFFDF9] text-lg font-black text-[#D97706] shadow-xs transition group-hover:rotate-6">
              GO
            </div>
          </button>

          <button
            type="button"
            onClick={onGoOperators}
            className="group flex cursor-pointer items-center justify-between rounded-3xl border-3 border-[#E2C7A8] bg-[#FFFDF9]/90 p-5 text-left shadow-md backdrop-blur-sm transition hover:-translate-y-1 hover:border-[#FB7185] hover:shadow-lg active:scale-[0.99]"
          >
            <div>
              <div className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-[#FFF1F2] px-2.5 py-0.5 text-[11px] font-extrabold text-[#BE123C]">
                <BookOpen className="h-3.5 w-3.5" />
                ROSTER · 甜点名册
              </div>
              <h2 className="text-xl font-black text-[#4A3728]">干员档案列表</h2>
              <p className="mt-1 text-xs font-semibold text-[#8C6D56]">
                已收录 {OPERATORS.length} 位甜品师 · 六大基础职业集结
              </p>
            </div>
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-2 border-[#FECDD3] bg-[#FFF1F2] text-[#E11D48] transition group-hover:scale-105">
              <BookOpen className="h-6 w-6" />
            </div>
          </button>

          <button
            type="button"
            onClick={onGoRigLab}
            className="group flex cursor-pointer items-center justify-between rounded-3xl border-3 border-[#BAE6FD] bg-[#FFFDF9]/90 p-4 text-left shadow-md backdrop-blur-sm transition hover:-translate-y-0.5 hover:border-[#0EA5E9] hover:shadow-lg active:scale-[0.99]"
          >
            <div>
              <div className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-[#E0F2FE] px-2.5 py-0.5 text-[11px] font-extrabold text-[#0369A1]">
                <Bone className="h-3.5 w-3.5" />
                RIG LAB · Q 版动骨实验室
              </div>
              <h2 className="text-lg font-black text-[#4A3728]">骨骼动作与拆件预览</h2>
              <p className="mt-0.5 text-xs font-semibold text-[#8C6D56]">
                10 部件分层骨架 · 关键帧差分微调 · 实时引用计数
              </p>
            </div>
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border-2 border-[#BAE6FD] bg-[#E0F2FE] text-[#0284C7] transition group-hover:scale-105">
              <Bone className="h-5 w-5" />
            </div>
          </button>

          {/* Briefing / Progress Card */}
          <div className="rounded-3xl border-2 border-[#E6CDB2] bg-[#FFFDF9]/85 p-4 text-xs shadow-xs backdrop-blur-sm">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-black text-[#5C3D2E]">甜品指挥室简报</span>
              <span className="tabular-nums font-extrabold text-[#B45309]">
                完成度 {starProgressPct}%
              </span>
            </div>
            <div className="mb-2.5 h-2 overflow-hidden rounded-full bg-[#F3E1CC]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#F59E0B] to-[#FB7185] transition-all"
                style={{ width: `${starProgressPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-semibold text-[#8C6D56]">
              <span>干员阵容：{OPERATORS.length} 名全职业</span>
              <span>战区进度：{Object.keys(saveData.stageProgress).length}/{STAGES.length} 关已破</span>
            </div>
          </div>
        </section>

        {/* Right: Open-Stage Assistant Standing Portrait Showcase */}
        <section className="relative flex h-full min-h-0 flex-1 flex-col items-center justify-between pt-2 pb-1">
          {/* Soft stage halo behind assistant */}
          <div className="pointer-events-none absolute right-6 bottom-6 h-80 w-80 rounded-full bg-gradient-to-t from-[#FDE68A]/55 via-[#FFFDF9]/40 to-transparent blur-2xl" />

          {/* Floating Speech Bubble (pinned inside safe area below topbar) */}
          <div className="relative z-20 mb-2 max-w-sm shrink-0 self-start rounded-3xl border-2 border-[#E6CDB2] bg-[#FFFDF9]/94 px-5 py-3 shadow-md backdrop-blur-sm lg:ml-4">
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
                className="cursor-pointer rounded-full border border-[#E59856]/60 bg-[#FFF4E6] px-2.5 py-0.5 text-[#9A5B25] transition hover:bg-[#FAD6A5]"
              >
                换一位看板
              </button>
            </div>
            <div className="absolute -bottom-2 left-1/2 h-3.5 w-3.5 -translate-x-1/2 rotate-45 border-r-2 border-b-2 border-[#E6CDB2] bg-[#FFFDF9]" />
          </div>

          {/* Frameless Interactive Portrait (min-h-0 prevents tall portrait from pushing bubble upward) */}
          <button
            type="button"
            onClick={handleTapAssistant}
            className="group relative z-10 flex min-h-0 w-full flex-1 cursor-pointer items-end justify-center focus:outline-none"
            title="点一点看板立绘互动"
          >
            <div className="animate-dessert-float flex h-full min-h-0 w-full items-end justify-center transition-transform duration-300 group-hover:scale-[1.02]">
              <OperatorPortrait
                visual={assistant.visual}
                name={assistant.name}
                className="max-h-full max-w-full w-auto object-contain"
                fallbackSize={200}
              />
            </div>
          </button>

          {/* Subtle Bottom Caption Bar */}
          <div className="relative z-20 mt-1 flex shrink-0 items-center gap-2 rounded-full border border-[#E6CDB2]/80 bg-[#FFFDF9]/85 px-4 py-1 text-[11px] font-bold text-[#8C6D56] shadow-xs backdrop-blur-xs">
            <Sparkles className="h-3.5 w-3.5 text-[#D97706]" />
            <span>点击立绘互动触发语音台词</span>
            {configuredHomeEntries.length > 0 && (
              <span className="rounded-full bg-[#E0F2FE] px-2 py-0.5 text-[10px] font-black text-[#0369A1]">
                VO 槽位已绑定（{configuredHomeEntries.length}句）
              </span>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
