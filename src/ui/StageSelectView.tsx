import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Flame,
  Lock,
  MapPin,
  Star,
  Users,
  Wrench,
} from 'lucide-react';
import { getEnemyPortraitImage } from '../assets/enemyCodexArt';
import { UI_DECORS, UI_ICONS, UI_MATERIAL_ICONS } from '../assets/uiAssets';
import { soundManager } from '../audio/SoundManager';
import { CAMPAIGN_CHAPTERS } from '../data/campaignChapters';
import { CHAPTER1_STAGES, CHAPTER1_TRIAL_STAGES } from '../data/chapter1Stages';
import { normalizeEnemyWeight } from '../data/displacementRules';
import { ENEMY_MAP } from '../data/enemies';
import { ROLE_SHORT_LABELS } from '../data/labels';
import { getMaterial, resolveEnemyDrops } from '../data/materials';
import { resolveOperatorDef } from '../data/modRuntime';
import { OPERATORS } from '../data/operators';
import type { GameSaveData } from '../data/saveStore';
import { applyChallengeModifier } from '../data/stageEditor';
import { getStageCostRegen } from '../data/stageRules';
import {
  ENDLESS_STAGES,
  MAIN_STAGES,
  SANDBOX_STAGES,
  SIDE_STORY_STAGES,
  STAGES,
  isStoryOnlyStage,
  resolveStoryOnlyScriptId,
} from '../data/stages';
import { SIDE_STORIES, findSideStoryForStage, resolveSideStoryStageUnlock } from '../data/sideStories';
import { THEATER_SCRIPT_MAP } from '../data/theaterScripts';
import type { AnnihilationResourceFocus, EnemyDef, OperatorDef, StageDef, TileType } from '../data/types';
import { ChibiAvatar } from './ChibiAvatar';
import { MaterialIconBadge } from './MaterialIconBadge';
import { OperatorAvatar } from './OperatorAvatar';
import { StageAlbumCard } from './StageAlbumCard';
import { TheaterDialogPlayer } from './TheaterDialogPlayer';

type StageCategoryTab = 'main' | 'side-story' | 'endless' | 'trial' | 'sandbox' | 'custom';

interface StageSelectViewProps {
  saveData: GameSaveData;
  operatorCatalog?: OperatorDef[];
  modStages?: StageDef[];
  onBack: () => void;
  onStartBattle: (stage: StageDef, squadIds: string[]) => void;
  onOpenWorkbench?: () => void;
  initialCategory?: StageCategoryTab;
  initialStageId?: string;
}

const RESOURCE_FOCUS_LABELS: Record<AnnihilationResourceFocus, string> = {
  currency: '甜点代币',
  exp: '经验糖果',
  skill: '技能书',
  module: '模组方块',
};

const TILE_MINI_CLASS: Record<TileType, string> = {
  wall: 'bg-[#E6D1BC]',
  ground: 'bg-[#FFFBF4] border border-[#E6CDB2]',
  high: 'bg-[#F5D3A2] border border-[#C88A55]',
  spawn: 'bg-[#FB7185]',
  goal: 'bg-[#38BDF8]',
  pit: 'bg-[#3B2116] border border-[#F59E0B]',
  no_deploy_ground: 'bg-[#D6C5B3] border border-dashed border-[#8C6D56]',
};

function StageEnemyAvatar({ enemy }: { enemy: EnemyDef }) {
  const image = getEnemyPortraitImage(enemy.id);
  return image
    ? <img src={image} alt="" className="h-[42px] w-[42px] shrink-0 rounded-xl bg-[#F4E5CE] object-contain" />
    : <ChibiAvatar visual={enemy.visual} size={42} />;
}

function StageMiniMap({ stage }: { stage: StageDef }) {
  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="inline-flex flex-col gap-1 rounded-2xl border-2 border-[#E6CDB2] bg-[#FFF3E4] p-2.5 shadow-inner">
        {stage.tiles.map((row, y) => (
          <div key={y} className="flex gap-1">
            {row.map((tile, x) => (
              <div
                key={`${x}-${y}`}
                className={`h-4 w-4 rounded-sm ${TILE_MINI_CLASS[tile]}`}
                title={`${x},${y}: ${tile}`}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="flex items-center gap-2.5 text-[10px] font-bold text-[#8C6D56]">
        <span className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-xs bg-[#FB7185]" /> 红门
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-xs bg-[#38BDF8]" /> 蓝门
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-xs border border-[#E6CDB2] bg-[#FFFBF4]" /> 地面
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-xs border border-[#C88A55] bg-[#F5D3A2]" /> 高台
        </span>
      </div>
    </div>
  );
}

export function StageSelectView({
  saveData,
  operatorCatalog,
  modStages,
  onBack,
  onStartBattle,
  onOpenWorkbench,
  initialCategory = 'main',
  initialStageId,
}: StageSelectViewProps) {
  const catalog = operatorCatalog && operatorCatalog.length > 0 ? operatorCatalog : OPERATORS;
  const customStagePool = useMemo(() => {
    const byId = new Map<string, StageDef>();
    for (const st of saveData.customStages) byId.set(st.id, st);
    for (const st of modStages ?? []) {
      if (!byId.has(st.id)) byId.set(st.id, st);
    }
    return Array.from(byId.values());
  }, [modStages, saveData.customStages]);

  const [category, setCategory] = useState<StageCategoryTab>(initialCategory);
  const [chapterNumber, setChapterNumber] = useState(() =>
    CAMPAIGN_CHAPTERS.find((chapter) => chapter.stages.some((stage) => stage.id === initialStageId))?.number,
  );
  const [selectedSideStoryId, setSelectedSideStoryId] = useState<string | null>(null);
  const [selectedStageId, setSelectedStageId] = useState<string>(initialStageId ?? CHAPTER1_STAGES[0]?.id ?? STAGES[0].id);
  const [isChallengeMode, setIsChallengeMode] = useState(false);
  const [activeScriptId, setActiveScriptId] = useState<string | null>(null);
  const [squadIds, setSquadIds] = useState<string[]>(() =>
    saveData.lastSquadIds.length > 0 ? saveData.lastSquadIds : catalog.map((o) => o.id),
  );

  const activeChapter = category === 'main' ? CAMPAIGN_CHAPTERS.find((chapter) => chapter.number === chapterNumber) : undefined;
  const activeSideStory =
    category === 'side-story' && selectedSideStoryId
      ? SIDE_STORIES.find((story) => story.id === selectedSideStoryId)
      : undefined;
  const stageGroups: Record<StageCategoryTab, StageDef[]> = {
    main: activeChapter?.stages ?? MAIN_STAGES,
    'side-story': activeSideStory ? activeSideStory.stages : SIDE_STORY_STAGES,
    endless: ENDLESS_STAGES,
    trial: CHAPTER1_TRIAL_STAGES,
    sandbox: SANDBOX_STAGES,
    custom: customStagePool,
  };
  const visibleStages = stageGroups[category];
  const selectedStage =
    visibleStages.find((s) => s.id === selectedStageId) ?? visibleStages[0] ?? STAGES[0];
  const progress = saveData.stageProgress[selectedStage.id];
  const challengeCleared = Boolean(saveData.clearedChallengeIds[selectedStage.id]);
  const hasChallenge = Boolean(selectedStage.challengeRule) && selectedStage.stageKind !== 'endless';
  const effectiveStage =
    isChallengeMode && hasChallenge ? applyChallengeModifier(selectedStage) : selectedStage;
  const isTrialStage = selectedStage.stageKind === 'trial';
  const isSideStoryStage = selectedStage.stageKind === 'side-story';
  const sideStoryUnlock = isSideStoryStage
    ? resolveSideStoryStageUnlock(selectedStage, saveData.stageProgress, undefined, saveData.ownedOperators)
    : { unlocked: true };
  const beforeScript = sideStoryUnlock.unlocked && selectedStage.beforeScriptId
    ? THEATER_SCRIPT_MAP[selectedStage.beforeScriptId]
    : undefined;
  const afterScript = (!isSideStoryStage || (progress?.clears ?? 0) > 0) && selectedStage.afterScriptId
    ? THEATER_SCRIPT_MAP[selectedStage.afterScriptId]
    : undefined;
  const isStoryNode = isStoryOnlyStage(selectedStage);
  const storyNodeScriptId = resolveStoryOnlyScriptId(selectedStage);

  const selectableOperators = useMemo(
    () =>
      isTrialStage
        ? catalog
        : catalog.filter((op) => Boolean(saveData.ownedOperators[op.id])),
    [catalog, isTrialStage, saveData.ownedOperators],
  );

  const activeSquadIds = useMemo(() => {
    const allowedSet = new Set(selectableOperators.map((op) => op.id));
    const filtered = squadIds.filter((id) => allowedSet.has(id));
    if (filtered.length > 0) return filtered;
    return selectableOperators.slice(0, 6).map((op) => op.id);
  }, [squadIds, selectableOperators]);

  const stageEnemyIds: string[] = [];
  const collectEnemyId = (enemyId: string) => {
    if (!stageEnemyIds.includes(enemyId)) stageEnemyIds.push(enemyId);
  };
  effectiveStage.spawns.forEach((spawn) => collectEnemyId(spawn.enemyId));
  effectiveStage.annihilationRule?.waveTemplates.forEach((template) => {
    template.entries.forEach((entry) => collectEnemyId(entry.enemyId));
    if (template.bossEnemyId) collectEnemyId(template.bossEnemyId);
  });

  const stageEnemies = stageEnemyIds.map((id) => ENEMY_MAP[id]).filter(Boolean);

  const toggleSquadMember = (opId: string) => {
    if (!isTrialStage && !saveData.ownedOperators[opId]) return;
    setSquadIds((prev) => {
      if (prev.includes(opId)) {
        if (prev.length <= 1) return prev;
        return prev.filter((id) => id !== opId);
      }
      return [...prev, opId];
    });
  };

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-gradient-to-b from-[#FFF9F0] to-[#F7E3CC] text-[#4A3728]">
      {/* Header */}
      <header className="dessert-topbar flex items-center justify-between px-6 py-3.5 backdrop-blur-md">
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
            <h1 className="text-lg font-black text-[#4A3728]">作战关卡选择</h1>
            <p className="text-[11px] font-medium text-[#8C6D56]">
              预览关卡地形、敌方甜点情报与出击小队编成
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'main', label: `主线 (${MAIN_STAGES.length})` },
              { id: 'side-story', label: `故事集 (${SIDE_STORIES.length})` },
              { id: 'endless', label: `无尽剿灭 (${ENDLESS_STAGES.length})` },
              { id: 'trial', label: `个人试炼 (${CHAPTER1_TRIAL_STAGES.length})` },
              { id: 'sandbox', label: `机制沙盒 (${SANDBOX_STAGES.length})` },
              { id: 'custom', label: `工坊自制 (${customStagePool.length})` },
            ] as { id: StageCategoryTab; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={category === tab.id}
              onClick={() => {
                soundManager.playUiClick();
                setCategory(tab.id);
                setChapterNumber(undefined);
                setSelectedSideStoryId(null);
                setIsChallengeMode(false);
                const firstStage = stageGroups[tab.id][0];
                if (firstStage) setSelectedStageId(firstStage.id);
              }}
              className={`dessert-chip-pill cursor-pointer rounded-2xl border-2 px-3 py-1 text-xs font-black ${
                category === tab.id
                  ? 'border-[#D97706] bg-gradient-to-b from-[#FEF08A] to-[#FAD6A5] text-[#5C3D2E] shadow-xs'
                  : 'border-[#E2C7A8] bg-[#FFF8EC] text-[#8C6D56] hover:border-[#E59856]'
              }`}
            >
              {tab.label}
            </button>
          ))}
          <span className="flex items-center gap-1.5 rounded-full border border-[#E2C7A8] bg-[#FFF8EC] px-3 py-1 text-xs font-extrabold text-[#8C6D56] shadow-2xs">
            <img src={UI_ICONS.stars} alt="" className="h-4 w-4 object-contain" draggable={false} />
            共 {STAGES.length + customStagePool.length} 关
          </span>
        </div>
      </header>

      {/* Content */}
      {category === 'main' && !activeChapter ? (
        <main className="dessert-scroll mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 overflow-y-auto p-6">
          <h2 className="text-xl font-black text-[#4A3728]">主线章节</h2>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {CAMPAIGN_CHAPTERS.map((chapter) => {
              const cleared = chapter.stages.filter((stage) => (saveData.stageProgress[stage.id]?.clears ?? 0) > 0).length;
              const next = chapter.stages.find((stage) => (saveData.stageProgress[stage.id]?.clears ?? 0) === 0) ?? chapter.stages[0];
              return (
                <StageAlbumCard
                  key={chapter.number}
                  theme="main"
                  title={chapter.title}
                  subtitle={chapter.subtitle}
                  description={chapter.description}
                  coverUrl={chapter.coverUrl}
                  progressLabel={`通关 ${cleared} / ${chapter.stages.length} 关`}
                  actionLabel="进入章节"
                  onOpen={() => {
                    soundManager.playUiClick();
                    setChapterNumber(chapter.number);
                    setIsChallengeMode(false);
                    setSelectedStageId(next.id);
                  }}
                />
              );
            })}
          </div>
        </main>
      ) : category === 'side-story' && !activeSideStory ? (
        <main className="dessert-scroll mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 overflow-y-auto p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-black text-[#4A3728]">角色个人故事集</h2>
              <p className="text-xs font-semibold text-[#8C6D56]">
                独立于主线章节之外的微型篇章合集，点击专辑封面进入对应干员的专属关卡与剧场。
              </p>
            </div>
            <span className="rounded-full border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-1 text-xs font-black text-[#6B21A8]">
              已收录 {SIDE_STORIES.length} 部故事集
            </span>
          </div>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {SIDE_STORIES.map((story) => {
              const clearedCount = story.stages.filter(
                (st) => (saveData.stageProgress[st.id]?.clears ?? 0) > 0,
              ).length;
              const featuredOp = story.operatorId
                ? catalog.find((op) => op.id === story.operatorId)
                : undefined;
              const albumUnlocked = story.stages[0]
                ? resolveSideStoryStageUnlock(
                    story.stages[0],
                    saveData.stageProgress,
                    undefined,
                    saveData.ownedOperators,
                  )
                : { unlocked: true };
              return (
                <StageAlbumCard
                  key={story.id}
                  theme="story"
                  title={story.title}
                  subtitle={story.subtitle}
                  description={story.description}
                  coverUrl={story.coverUrl}
                  progressLabel={albumUnlocked.unlocked ? `关卡进度：${clearedCount} / ${story.stages.length} 关` : (albumUnlocked.hint ?? '尚未解锁')}
                  actionLabel={albumUnlocked.unlocked ? '进入故事集' : '查看详情'}
                  portrait={featuredOp && (
                    <div className="shrink-0 rounded-2xl border-2 border-[#E9D5FF] bg-[#FFFDF9] p-0.5 shadow-md">
                      <OperatorAvatar visual={featuredOp.visual} name={featuredOp.name} size={52} />
                    </div>
                  )}
                  onOpen={() => {
                    soundManager.playUiClick();
                    setSelectedSideStoryId(story.id);
                    if (story.stages[0]) setSelectedStageId(story.stages[0].id);
                  }}
                />
              );
            })}
          </div>
        </main>
      ) : (
      <main className="mx-auto flex w-full max-w-6xl flex-1 gap-6 overflow-hidden p-6">
        {/* Left Stage Cards */}
        <section className="dessert-scroll flex w-80 shrink-0 flex-col gap-3 overflow-y-auto pr-1.5">
          {activeChapter && (
            <div className="flex shrink-0 flex-col gap-2 rounded-2xl border-2 border-[#E6C196] bg-[#FFF5E6] p-3">
              <button
                type="button"
                onClick={() => {
                  soundManager.playUiClick();
                  setChapterNumber(undefined);
                }}
                className="flex w-fit cursor-pointer items-center gap-1 rounded-xl border border-[#E6C196] bg-white px-2.5 py-1 text-[11px] font-black text-[#92400E] hover:bg-[#FDF0D6]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                返回章节列表
              </button>
              <div className="text-sm font-black text-[#743B1F]">{activeChapter.subtitle} · {activeChapter.title}</div>
            </div>
          )}
          {activeSideStory && (
            <div className="flex flex-col gap-2 rounded-2xl border-2 border-[#D8B4FE] bg-[#F5F3FF] p-3">
              <button
                type="button"
                onClick={() => {
                  soundManager.playUiClick();
                  setSelectedSideStoryId(null);
                }}
                className="flex w-fit cursor-pointer items-center gap-1 rounded-xl border border-[#C084FC] bg-white px-2.5 py-1 text-[11px] font-black text-[#6B21A8] hover:bg-[#FAF5FF]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                返回故事集列表
              </button>
              <div className="text-sm font-black text-[#4C1D95]">{activeSideStory.title}</div>
            </div>
          )}
          {visibleStages.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-3xl border-3 border-dashed border-[#E2C7A8] bg-[#FFFBF5]/85 p-6 text-center">
              <Wrench className="h-7 w-7 text-[#D97706]" />
              <div className="text-sm font-black text-[#4A3728]">工坊尚未保存自制关卡</div>
              <p className="text-xs font-medium text-[#8C6D56]">
                可在甜品工坊绘制地形、布置波次与装置后直接保存到此试玩。
              </p>
              {onOpenWorkbench && (
                <button
                  type="button"
                  onClick={() => {
                    soundManager.playUiClick();
                    onOpenWorkbench();
                  }}
                  className="dessert-chip-pill cursor-pointer rounded-2xl border-2 border-[#D97706] bg-[#FEF08A] px-4 py-1.5 text-xs font-black text-[#5C3D2E]"
                >
                  打开甜品工坊
                </button>
              )}
            </div>
          ) : (
            visibleStages.map((stage) => {
            const active = stage.id === selectedStage.id;
            const stProg = saveData.stageProgress[stage.id];
            const earnedStars = stProg?.stars ?? 0;
            const annihilationRecord = saveData.annihilationRecords[stage.id];
            const cardSideStory =
              stage.stageKind === 'side-story' ? findSideStoryForStage(stage) : undefined;
            const cardSideUnlock =
              stage.stageKind === 'side-story'
                ? resolveSideStoryStageUnlock(stage, saveData.stageProgress, undefined, saveData.ownedOperators)
                : { unlocked: true };

            return (
              <button
                key={stage.id}
                type="button"
                onClick={() => {
                  soundManager.playUiClick();
                  setSelectedStageId(stage.id);
                  setIsChallengeMode(false);
                }}
                className={`dessert-btn-jelly flex cursor-pointer flex-col gap-2 rounded-3xl border-3 p-4 text-left ${
                  active
                    ? 'border-[#D97706] bg-[#FFFDF9] shadow-md'
                    : 'border-[#E6CDB2] bg-[#FFFBF5]/85 hover:border-[#E59856] hover:bg-[#FFFDF9]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 rounded-xl border border-[#E59856] bg-[#FAD6A5] px-2.5 py-0.5 text-xs font-black text-[#5C3D2E]">
                    {earnedStars >= 3 && (
                      <img
                        src={UI_ICONS.victoryCrest}
                        alt="三星徽章"
                        className="h-4 w-4 object-contain"
                        draggable={false}
                      />
                    )}
                    {stage.code}
                    {stage.isBossStage && (
                      <span className="rounded bg-[#FFE4E6] px-1 text-[9px] font-black text-[#BE123C]">
                        头目
                      </span>
                    )}
                    {isStoryOnlyStage(stage) && (
                      <span className="rounded bg-[#EDE9FE] px-1 text-[9px] font-black text-[#6B21A8]">
                        AVG 剧情
                      </span>
                    )}
                    {cardSideStory && (
                      <span className="rounded bg-[#F3E8FF] px-1 text-[9px] font-black text-[#7E22CE]">
                        {cardSideStory.title}
                      </span>
                    )}
                    {!cardSideUnlock.unlocked && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-[#E7E5E4] px-1 text-[9px] font-black text-[#78716C]">
                        <Lock className="h-2.5 w-2.5" /> 未解锁
                      </span>
                    )}
                  </span>
                  {stage.annihilationRule ? (
                    <div className="flex flex-wrap items-center justify-end gap-1">
                      <span className="rounded bg-[#EDE9FE] px-1.5 py-0.5 text-[9px] font-black text-[#5B21B6]">
                        {stage.annihilationRule.difficultyLabel}
                      </span>
                      {stage.annihilationRule.resourceFocus.map((focus) => (
                        <span
                          key={focus}
                          className="rounded bg-[#FEF3C7] px-1.5 py-0.5 text-[9px] font-black text-[#92400E]"
                        >
                          {RESOURCE_FOCUS_LABELS[focus]}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3].map((i) => (
                        <Star
                          key={i}
                          className={`h-4 w-4 ${
                            i <= earnedStars
                              ? 'fill-[#FACC15] text-[#D97706]'
                              : 'fill-[#EFE2D2] text-[#D6BFA8]'
                          }`}
                        />
                      ))}
                    </div>
                  )}
                </div>
                <div>
                  <div className="text-base font-black text-[#4A3728]">{stage.name}</div>
                  <div className="text-xs font-semibold text-[#8C6D56]">{stage.subtitle}</div>
                </div>
                <div className="tabular-nums flex items-center gap-2.5 text-[11px] font-bold text-[#9A5B25]">
                  {isStoryOnlyStage(stage) ? (
                    <span className="text-[#7E22CE]">纯剧情剧场 · 无战斗</span>
                  ) : (
                    <>
                      <span>初始费用 {stage.initialCost}</span>
                      <span>·</span>
                      <span>防线 {stage.initialLife}</span>
                    </>
                  )}
                  {saveData.clearedChallengeIds[stage.id] && (
                    <>
                      <span>·</span>
                      <span className="text-[#BE123C]">突袭✓</span>
                    </>
                  )}
                  {stProg && (
                    <>
                      <span>·</span>
                      <span>通关 {stProg.clears} 次</span>
                    </>
                  )}
                </div>
                {stage.annihilationRule && (
                  <div className="tabular-nums flex flex-wrap items-center gap-2 text-[10px] font-black">
                    <span className="rounded bg-[#ECFDF5] px-1.5 py-0.5 text-[#065F46]">
                      {annihilationRecord
                        ? `最高 ${annihilationRecord.bestKills} 杀 · 第 ${annihilationRecord.bestWave} 波`
                        : '尚未出击'}
                    </span>
                    <span className="rounded bg-[#E0F2FE] px-1.5 py-0.5 text-[#0369A1]">
                      部署上限 {stage.deploymentLimit ?? 8}
                    </span>
                  </div>
                )}
              </button>
            );
          })
          )}
        </section>

        {/* Right Stage Briefing & Squad Check */}
        <section className="flex flex-1 flex-col justify-between gap-4 overflow-y-auto rounded-3xl border-3 border-[#E2C7A8] bg-[#FFFDF9]/95 p-6 shadow-lg">
          <div className="space-y-5">
            {/* Title + MiniMap */}
            <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-[#F3E1CC] pb-4">
              <div className="max-w-md">
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <span className="rounded-xl bg-[#FAD6A5] px-2.5 py-0.5 text-xs font-black text-[#5C3D2E]">
                    {effectiveStage.code}
                  </span>
                  <h2 className="text-2xl font-black text-[#4A3728]">{effectiveStage.name}</h2>
                  {selectedStage.recommendedLevel && (
                    <span className="rounded-full bg-[#FEF08A] px-2 py-0.5 text-[10px] font-black text-[#92400E]">
                      推荐 {selectedStage.recommendedLevel}
                    </span>
                  )}
                </div>
                <p className="whitespace-pre-line text-xs font-medium leading-relaxed text-[#6B4F3B]">
                  {effectiveStage.description}
                </p>

                {/* Challenge Mode & Theater Anchors */}
                {(hasChallenge || beforeScript || afterScript) && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    {hasChallenge && (
                      <button
                        type="button"
                        onClick={() => {
                          soundManager.playUiClick();
                          setIsChallengeMode((prev) => !prev);
                        }}
                        className={`dessert-chip-pill flex cursor-pointer items-center gap-1 rounded-xl border-2 px-2.5 py-1 text-[11px] font-black ${
                          isChallengeMode
                            ? 'border-[#E11D48] bg-[#FFE4E6] text-[#9F1239] shadow-xs'
                            : 'border-[#E6CDB2] bg-[#FFF8EE] text-[#785A43] hover:border-[#FB7185]'
                        }`}
                      >
                        <Flame className="h-3.5 w-3.5 text-[#E11D48]" />
                        <span>{isChallengeMode ? '已开启突袭挑战' : '切换突袭挑战'}</span>
                        {challengeCleared && <span className="rounded bg-white/80 px-1 text-[9px] text-[#059669]">已首通</span>}
                      </button>
                    )}
                    {beforeScript && (
                      <button
                        type="button"
                        onClick={() => {
                          soundManager.playUiClick();
                          setActiveScriptId(beforeScript.id);
                        }}
                        className="dessert-chip-pill flex cursor-pointer items-center gap-1 rounded-xl border-2 border-[#C084FC] bg-[#F5F3FF] px-2.5 py-1 text-[11px] font-black text-[#6B21A8]"
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        战前剧场
                      </button>
                    )}
                    {afterScript && (
                      <button
                        type="button"
                        onClick={() => {
                          soundManager.playUiClick();
                          setActiveScriptId(afterScript.id);
                        }}
                        className="dessert-chip-pill flex cursor-pointer items-center gap-1 rounded-xl border-2 border-[#F472B6] bg-[#FDF2F8] px-2.5 py-1 text-[11px] font-black text-[#9D174D]"
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        战后剧场
                      </button>
                    )}
                  </div>
                )}

                {isChallengeMode && selectedStage.challengeRule && (
                  <div className="mt-2 rounded-2xl border-2 border-[#FDA4AF] bg-[#FFF1F2]/90 px-3 py-2 text-[11px] font-semibold text-[#9F1239]">
                    <span className="font-black">突袭词条【{selectedStage.challengeRule.title}】：</span>
                    {selectedStage.challengeRule.description}
                    {selectedStage.challengeRule.banRoles && selectedStage.challengeRule.banRoles.length > 0 && (
                      <span className="ml-1.5 font-black">
                        （禁用职业：{selectedStage.challengeRule.banRoles.map((r) => ROLE_SHORT_LABELS[r]).join('、')}）
                      </span>
                    )}
                  </div>
                )}

                {selectedStage.annihilationRule && (
                  <div className="mt-3 rounded-2xl border-2 border-[#C084FC] bg-[#FAF5FF]/95 p-3.5">
                    <div className="mb-2 flex flex-wrap items-center gap-1.5">
                      <h3 className="mr-1 text-xs font-black text-[#5B21B6]">
                        无尽剿灭规则与击杀赏格阶梯
                      </h3>
                      <span className="rounded-lg bg-[#F3E8FF] px-2 py-0.5 text-[10px] font-black text-[#6B21A8]">
                        {selectedStage.annihilationRule.mode === 'multi_wave'
                          ? `多波次极限 · 共 ${selectedStage.annihilationRule.maxWaves ?? '?'} 波`
                          : '真无尽防线 · 波次持续强化'}
                      </span>
                      <span className="tabular-nums rounded-lg bg-[#E0F2FE] px-2 py-0.5 text-[10px] font-black text-[#0369A1]">
                        部署上限 {selectedStage.deploymentLimit ?? 8} 人
                      </span>
                      {selectedStage.annihilationRule.resourceFocus.map((focus) => (
                        <span
                          key={focus}
                          className="rounded-lg bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-black text-[#92400E]"
                        >
                          {RESOURCE_FOCUS_LABELS[focus]}
                        </span>
                      ))}
                      {saveData.annihilationRecords[selectedStage.id] && (
                        <span className="tabular-nums rounded-lg bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-black text-[#065F46]">
                          最佳纪录：{saveData.annihilationRecords[selectedStage.id].bestKills} 杀 / 第{' '}
                          {saveData.annihilationRecords[selectedStage.id].bestWave} 波
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] font-semibold leading-relaxed text-[#6B4F3B]">
                      蓝门失守或全波次守住后，严格按真实击杀数结算最高达成档位（漏怪不计）。
                    </p>
                    <div className="mt-2 space-y-1.5">
                      {selectedStage.annihilationRule.killRewardTiers.map((tier) => (
                        <div
                          key={tier.minKills}
                          className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#E9D5FF] bg-white/80 px-2 py-1.5 text-[10px] font-bold text-[#6B4F3B]"
                        >
                          <span className="font-black text-[#7E22CE]">≥ {tier.minKills} 杀</span>
                          <span className="rounded bg-[#F3E8FF] px-1.5 py-0.5 text-[#6B21A8]">
                            {tier.label}
                          </span>
                          <span className="flex items-center gap-1 rounded bg-[#FEF9C3] px-1.5 py-0.5 text-[#854D0E]">
                            <img
                              src={UI_MATERIAL_ICONS['progression-token']}
                              alt=""
                              className="h-3.5 w-3.5 object-contain"
                            />
                            +{tier.tokens} 代币
                          </span>
                          {Object.entries(tier.materials ?? {}).map(([matId, cnt]) => (
                            <span
                              key={matId}
                              className="flex items-center gap-1 rounded border border-[#E6CDB2] bg-[#FFFDF9] px-1.5 py-0.5"
                            >
                              <MaterialIconBadge materialId={matId} sizeClass="h-3.5 w-3.5" />
                              {getMaterial(matId)?.name ?? matId} ×{cnt}
                            </span>
                          ))}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {isStoryNode ? (
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] font-bold">
                    <span className="rounded-lg bg-[#EDE9FE] px-2.5 py-1 text-[#5B21B6]">
                      独立剧情节点 · 播映后自动解锁后续关卡
                    </span>
                    {storyNodeScriptId && THEATER_SCRIPT_MAP[storyNodeScriptId] && (
                      <span className="rounded-lg bg-[#FEF3C7] px-2.5 py-1 text-[#92400E]">
                        收录台本：{THEATER_SCRIPT_MAP[storyNodeScriptId].title}
                      </span>
                    )}
                    {progress && (
                      <span className="rounded-lg bg-[#ECFDF5] px-2.5 py-1 text-[#065F46]">
                        已观看 ✓
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] font-bold">
                    <span className="rounded-lg bg-[#FFF1F2] px-2.5 py-1 text-[#BE123C]">
                      红门出怪 · 蓝门守备 {effectiveStage.initialLife}
                    </span>
                    <span className="tabular-nums rounded-lg bg-[#FEFCE8] px-2.5 py-1 text-[#B45309]">
                      初始费用 {effectiveStage.initialCost} (+{getStageCostRegen(effectiveStage)}/s)
                    </span>
                    <span className="tabular-nums rounded-lg bg-[#E0F2FE] px-2.5 py-1 text-[#0369A1]">
                      部署上限 {effectiveStage.deploymentLimit ?? 8}
                    </span>
                    {(effectiveStage.initialCrateStock ?? 0) > 0 && (
                      <span className="tabular-nums rounded-lg bg-[#FEF3C7] px-2.5 py-1 text-[#92400E]">
                        糖霜路障箱 ×{effectiveStage.initialCrateStock}
                      </span>
                    )}
                    {(effectiveStage.terrainTraits?.length ?? 0) > 0 && (
                      <span className="tabular-nums rounded-lg bg-[#EDE9FE] px-2.5 py-1 text-[#5B21B6]">
                        特殊地形 ×{effectiveStage.terrainTraits!.length}
                      </span>
                    )}
                    {(effectiveStage.initialDevices?.length ?? 0) > 0 && (
                      <span className="tabular-nums rounded-lg bg-[#DCFCE7] px-2.5 py-1 text-[#166534]">
                        战场装置 ×{effectiveStage.initialDevices!.length}
                      </span>
                    )}
                    {progress && (
                      <span className="rounded-lg bg-[#ECFDF5] px-2.5 py-1 text-[#065F46]">
                        最佳纪录：{progress.stars} 星
                      </span>
                    )}
                  </div>
                )}

                {selectedStage.firstClearRewards && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[10px] font-extrabold text-[#6B4F3B]">
                    <span className="rounded bg-[#FEF3C7] px-1.5 py-0.5 text-[#92400E]">
                      {((isChallengeMode ? challengeCleared : Boolean(progress)) ? '已领取首通 ✓' : '首通赏格')}
                    </span>
                    <span className="flex items-center gap-1 rounded bg-[#FFF8EE] px-1.5 py-0.5 border border-[#E6CDB2]">
                      <img src={UI_MATERIAL_ICONS['progression-token']} alt="" className="h-3.5 w-3.5" />
                      {selectedStage.firstClearRewards.tokens}
                    </span>
                    {(selectedStage.firstClearRewards.unlockTickets ?? 0) > 0 && (
                      <span className="rounded bg-[#E0F2FE] px-1.5 py-0.5 text-[#0369A1]">
                        解锁券 ×{selectedStage.firstClearRewards.unlockTickets}
                      </span>
                    )}
                    {selectedStage.firstClearRewards.unlocksOperatorId && (
                      <span className="rounded bg-[#DCFCE7] px-1.5 py-0.5 text-[#15803D]">
                        赠予：{resolveOperatorDef(selectedStage.firstClearRewards.unlocksOperatorId, catalog)?.name ?? selectedStage.firstClearRewards.unlocksOperatorId}
                      </span>
                    )}
                    {Object.entries(selectedStage.firstClearRewards.materials ?? {}).map(([matId, cnt]) => (
                      <span
                        key={matId}
                        className="flex items-center gap-1 rounded border border-[#E6CDB2] bg-[#FFFDF9] px-1.5 py-0.5"
                      >
                        <MaterialIconBadge materialId={matId} sizeClass="h-3.5 w-3.5" />
                        {getMaterial(matId)?.name ?? matId} ×{cnt}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {!isStoryNode && (
                <div className="flex flex-col items-end gap-1.5">
                  <span className="flex items-center gap-1 text-[11px] font-bold text-[#8C6D56]">
                    <MapPin className="h-3.5 w-3.5 text-[#FB7185]" />
                    战场地形预览
                  </span>
                  <StageMiniMap stage={effectiveStage} />
                </div>
              )}
            </div>

            {/* Enemy Intel & Squad (Combat stages only) */}
            {!isStoryNode && (
              <>
                <div>
                  <h3 className="mb-2 text-xs font-black tracking-wide text-[#8C6D56]">
                    本关出没敌方甜点（共 {stageEnemies.length} 种）
                  </h3>
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
                {stageEnemies.map((enemy) => (
                  <div
                    key={enemy.id}
                    className="flex items-start gap-2.5 rounded-2xl border-2 border-[#F3E1CC] bg-[#FFF8EE] p-3"
                  >
                    <StageEnemyAvatar enemy={enemy} />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-xs font-black text-[#4A3728]">
                          {enemy.name}
                        </span>
                        <span className="shrink-0 rounded bg-[#EFE3D5] px-1 text-[9px] font-bold text-[#785A43]">
                          重量 {normalizeEnemyWeight(enemy.weight)} 级
                        </span>
                        {enemy.isFlying && (
                          <span className="shrink-0 rounded bg-[#E0F2FE] px-1 text-[9px] font-bold text-[#0369A1]">
                            空中
                          </span>
                        )}
                        {enemy.isStealth && (
                          <span className="shrink-0 rounded bg-[#F3E8FF] px-1 text-[9px] font-bold text-[#7E22CE]">
                            隐匿
                          </span>
                        )}
                        {(enemy.tauntLevel ?? 0) > 0 && (
                          <span className="shrink-0 rounded bg-[#FEF3C7] px-1 text-[9px] font-bold text-[#B45309]">
                            嘲讽+{enemy.tauntLevel}
                          </span>
                        )}
                        {(enemy.initialShield ?? 0) > 0 && (
                          <span className="shrink-0 rounded bg-[#F1F5F9] px-1 text-[9px] font-bold text-[#334155]">
                            白盾
                          </span>
                        )}
                        {(enemy.blockConsume ?? 1) > 1 && (
                          <span className="shrink-0 rounded bg-[#FFE4E6] px-1 text-[9px] font-bold text-[#BE123C]">
                            占{enemy.blockConsume}阻挡
                          </span>
                        )}
                        {enemy.unblockable && (
                          <span className="shrink-0 rounded bg-[#FCE7F3] px-1 text-[9px] font-bold text-[#9D174D]">
                            不可阻挡
                          </span>
                        )}
                        {enemy.damageType === 'true' && (
                          <span className="shrink-0 rounded bg-[#FEF9C3] px-1 text-[9px] font-bold text-[#854D0E]">
                            真伤
                          </span>
                        )}
                        {((enemy.physicalDodge ?? 0) > 0 || (enemy.artsDodge ?? 0) > 0) && (
                          <span className="shrink-0 rounded bg-[#E0E7FF] px-1 text-[9px] font-bold text-[#3730A3]">
                            闪避
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-[10px] leading-snug text-[#785A43]">
                        {enemy.description}
                      </p>
                      {(() => {
                        const enemyDrops = resolveEnemyDrops(enemy);
                        if (enemyDrops.length === 0) return null;
                        return (
                          <div className="mt-1.5 flex flex-wrap items-center gap-1">
                            {enemyDrops.map((drop) => {
                              const mat = getMaterial(drop.materialId);
                              return (
                                <span
                                  key={drop.materialId}
                                  className="inline-flex items-center gap-1 rounded-md border border-[#E6CDB2] bg-[#FFFDF9] px-1.5 py-0.5 text-[9px] font-extrabold text-[#5C3D2E]"
                                  title={`每击杀 1 只独立判定 ${Math.round(drop.chance * 100)}% 掉落`}
                                >
                                  <MaterialIconBadge materialId={drop.materialId} sizeClass="h-3 w-3" />
                                  {mat?.name ?? drop.materialId} {Math.round(drop.chance * 100)}%
                                </span>
                              );
                            })}
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Squad Selector */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-xs font-black tracking-wide text-[#8C6D56]">
                  <Users className="h-4 w-4 text-[#D97706]" />
                  <span>
                    {isTrialStage
                      ? `试炼全员自由体验（已选 ${activeSquadIds.length}/${selectableOperators.length} 人）`
                      : `出击编队（已选 ${activeSquadIds.length}/${selectableOperators.length} 名已招募干员）`}
                  </span>
                </h3>
                {activeSquadIds.length < selectableOperators.length && (
                  <button
                    type="button"
                    onClick={() => {
                      soundManager.playUiClick();
                      setSquadIds(selectableOperators.map((o) => o.id));
                    }}
                    className="dessert-chip-pill cursor-pointer rounded-full bg-[#FDEBD2] px-2.5 py-0.5 text-[11px] font-extrabold text-[#9A5B25] hover:bg-[#FAD6A5]"
                  >
                    全员上阵
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-2.5">
                {catalog.map((op) => {
                  const unlockedForStage = isTrialStage || Boolean(saveData.ownedOperators[op.id]);
                  const selected = unlockedForStage && activeSquadIds.includes(op.id);
                  return (
                    <button
                      key={op.id}
                      type="button"
                      disabled={!unlockedForStage}
                      onClick={() => {
                        soundManager.playUiClick();
                        toggleSquadMember(op.id);
                      }}
                      className={`dessert-chip-pill flex items-center gap-2 rounded-2xl border-2 px-3 py-2 text-left ${
                        !unlockedForStage
                          ? 'cursor-not-allowed border-[#E6CDB2] bg-[#F5ECE0] opacity-50 grayscale-[40%]'
                          : selected
                            ? 'cursor-pointer border-[#10B981] bg-[#ECFDF5] shadow-xs'
                            : 'cursor-pointer border-[#E6CDB2] bg-[#FFF8EE] opacity-70 hover:opacity-100'
                      }`}
                    >
                      <OperatorAvatar visual={op.visual} name={op.name} size={34} />
                      <div>
                        <div className="flex items-center gap-1">
                          <span className="text-xs font-black text-[#4A3728]">{op.name}</span>
                          <span className="rounded bg-[#FDEBD2] px-1 py-0.2 text-[9px] font-bold text-[#9A5B25]">
                            {ROLE_SHORT_LABELS[op.role]}
                          </span>
                        </div>
                        <div className="tabular-nums text-[10px] font-bold text-[#8C6D56]">
                          费用 {op.cost} ·{' '}
                          {op.deployType === 'ground'
                            ? '地面'
                            : op.deployType === 'all'
                              ? '双栖'
                              : '高台'}
                        </div>
                      </div>
                      <div
                        className={`ml-1 flex h-5 w-5 items-center justify-center rounded-full border ${
                          !unlockedForStage
                            ? 'border-[#CBD5E1] bg-[#E2E8F0] text-[#64748B]'
                            : selected
                              ? 'border-[#059669] bg-[#10B981] text-white'
                              : 'border-[#D6BFA8] bg-white text-transparent'
                        }`}
                      >
                        {unlockedForStage ? <Check className="h-3 w-3" /> : <Lock className="h-2.5 w-2.5" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
              </>
            )}
          </div>

          {/* Launch Battle / Theater Button */}
          <div className="flex items-center justify-between border-t-2 border-[#F3E1CC] pt-4">
            <img
              src={UI_DECORS.creamDivider}
              alt=""
              className="hidden h-5 w-auto object-contain opacity-80 sm:block"
              draggable={false}
            />
            <button
              type="button"
              disabled={!sideStoryUnlock.unlocked}
              onClick={() => {
                if (!sideStoryUnlock.unlocked) return;
                soundManager.playUiClick();
                onStartBattle(effectiveStage, activeSquadIds);
              }}
              className={`dessert-btn-jelly group flex items-center gap-2.5 rounded-2xl border-3 px-7 py-2.5 text-base font-black shadow-md ${
                !sideStoryUnlock.unlocked
                  ? 'cursor-not-allowed border-[#D6C5B3] bg-[#F5EFE6] text-[#9C826C] opacity-80'
                  : isStoryNode
                    ? 'dessert-btn-shine dessert-btn-shine-auto cursor-pointer border-[#8B5CF6] bg-gradient-to-r from-[#EDE9FE] via-[#FCE7F3] to-[#FEF3C7] text-[#4C1D95] hover:shadow-lg'
                    : 'dessert-btn-shine dessert-btn-shine-auto cursor-pointer border-[#D97706] bg-gradient-to-r from-[#FEF08A] via-[#FDE047] to-[#FAD6A5] text-[#5C3D2E] hover:shadow-lg'
              }`}
            >
              {!sideStoryUnlock.unlocked ? (
                <Lock className="h-5 w-5 text-[#9C826C]" />
              ) : isStoryNode ? (
                <BookOpen className="h-6 w-6 text-[#7E22CE]" />
              ) : (
                <img
                  src={UI_ICONS.battleEmblem}
                  alt=""
                  className="h-7 w-7 object-contain drop-shadow-2xs transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6"
                  draggable={false}
                />
              )}
              <span>
                {!sideStoryUnlock.unlocked
                  ? sideStoryUnlock.hint ?? '前置关卡尚未通关'
                  : isStoryNode
                    ? `观看剧情剧场 · ${effectiveStage.code}`
                    : selectedStage.stageKind === 'endless'
                      ? `开始剿灭作战 · ${effectiveStage.code}`
                      : `开始作战 · ${effectiveStage.code}`}
              </span>
            </button>
          </div>
        </section>
      </main>
      )}

      {activeScriptId && THEATER_SCRIPT_MAP[activeScriptId] && (
        <TheaterDialogPlayer
          isOpen
          script={THEATER_SCRIPT_MAP[activeScriptId]}
          onClose={() => setActiveScriptId(null)}
        />
      )}
    </div>
  );
}
