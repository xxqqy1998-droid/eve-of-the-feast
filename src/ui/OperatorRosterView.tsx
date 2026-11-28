import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpCircle,
  Crosshair,
  Gift,
  Heart,
  Lock,
  Mic,
  Shield,
  Sparkles,
  Swords,
  Volume2,
  Wrench,
} from 'lucide-react';
import { UI_ICONS, UI_MATERIAL_ICONS, UI_ROLE_ICONS, getRoleBadgeIcon } from '../assets/uiAssets';
import { soundManager } from '../audio/SoundManager';
import { computeOperatorStats, type StatModifier } from '../core/StatPipeline';
import {
  ROLE_FULL_LABELS,
  ROLE_SHORT_LABELS,
  SP_TYPE_LABELS,
  TRIGGER_LABELS,
} from '../data/labels';
import { OPERATORS } from '../data/operators';
import {
  buildGrowthModifiers,
  createDefaultOperatorGrowth,
  getLevelCap,
  getLevelUpMaterialCost,
  getMasteryMaterialCost,
  getModuleMaterialCost,
  getPromoteMaterialCost,
  getSkillRankMaterialCost,
  getUnlockedSkillSlots,
  performEquipSkills,
  performLevelUp,
  performModuleUpgrade,
  performPromote,
  performSkillMastery,
  performSkillRankUp,
  performTrustGift,
} from '../data/progression';
import { loadSaveData, type GameSaveData } from '../data/saveStore';
import type {
  OperatorDef,
  OperatorRole,
  PortraitStageKey,
  VoiceLanguage,
  VoiceLineSlot,
} from '../data/types';
import { OperatorAvatar } from './OperatorAvatar';
import { OperatorPortrait } from './OperatorPortrait';
import { RigModelPreview } from './RigModelPreview';
import { getToneCardClass, getToneTextClass } from './statFormatters';
import { StatBreakdownList } from './StatPipelineDisplay';

const ROLE_ACTIVE_RING: Record<OperatorRole, string> = {
  vanguard: 'border-[#D97706] bg-gradient-to-br from-[#FEF08A] to-[#FAD6A5] ring-[#F59E0B]/35',
  medic: 'border-[#F43F5E] bg-gradient-to-br from-[#FFE4E6] to-[#FBCFE8] ring-[#FB7185]/35',
  sniper: 'border-[#EA580C] bg-gradient-to-br from-[#FFEDD5] to-[#FED7AA] ring-[#F97316]/35',
  guard: 'border-[#DB2777] bg-gradient-to-br from-[#FCE7F3] to-[#FDE68A] ring-[#EC4899]/35',
  defender: 'border-[#B45309] bg-gradient-to-br from-[#FDE68A] to-[#EEDCC5] ring-[#D97706]/35',
  caster: 'border-[#8B5CF6] bg-gradient-to-br from-[#EDE9FE] to-[#DDD6FE] ring-[#8B5CF6]/35',
  supporter: 'border-[#0EA5E9] bg-gradient-to-br from-[#E0F2FE] to-[#CCFBF1] ring-[#0EA5E9]/35',
  specialist: 'border-[#EC4899] bg-gradient-to-br from-[#FCE7F3] to-[#EDE9FE] ring-[#EC4899]/35',
};

interface OperatorRosterViewProps {
  saveData?: GameSaveData;
  onUpdateSave?: (nextSave: GameSaveData) => void;
  voiceLanguage: VoiceLanguage;
  onToggleVoiceLanguage: () => void;
  onBack: () => void;
}

const VO_SLOT_META: { slot: VoiceLineSlot; label: string }[] = [
  { slot: 'homeTap', label: '大厅看板问候 · I' },
  { slot: 'homeTap2', label: '大厅看板问候 · II' },
  { slot: 'homeTap3', label: '大厅看板问候 · III' },
  { slot: 'deploy', label: '战场部署登场' },
  { slot: 'select', label: '选中待命回应' },
  { slot: 'skill1', label: '一技能发动' },
  { slot: 'skill2', label: '二技能发动' },
  { slot: 'victory', label: '作战胜利欢呼' },
];

type PortraitSelection = PortraitStageKey | `skin:${string}`;

function AttackRangeGrid({ operator }: { operator: OperatorDef }) {
  const minDx = Math.min(0, ...operator.range.map((r) => r.dx));
  const maxDx = Math.max(0, ...operator.range.map((r) => r.dx));
  const minDy = Math.min(0, ...operator.range.map((r) => r.dy));
  const maxDy = Math.max(0, ...operator.range.map((r) => r.dy));

  const cols: number[] = [];
  for (let x = minDx; x <= maxDx; x++) cols.push(x);
  const rows: number[] = [];
  for (let y = minDy; y <= maxDy; y++) rows.push(y);

  const rangeSet = new Set(operator.range.map((r) => `${r.dx},${r.dy}`));

  return (
    <div className="inline-flex flex-col gap-1 rounded-2xl border-2 border-[#EEDCC5] bg-[#FFF8EE]/85 p-2.5">
      {rows.map((dy) => (
        <div key={dy} className="flex gap-1">
          {cols.map((dx) => {
            const isSelf = dx === 0 && dy === 0;
            const inRange = rangeSet.has(`${dx},${dy}`);
            return (
              <div
                key={`${dx},${dy}`}
                className={`flex h-5 w-5 items-center justify-center rounded-md border text-[9px] font-black ${
                  isSelf
                    ? 'border-[#5C3D2E] bg-[#FAD6A5] text-[#5C3D2E]'
                    : inRange
                      ? 'border-[#F59E0B] bg-[#FEF08A] text-[#92400E]'
                      : 'border-[#EDE0D0] bg-[#FFFDF9] text-transparent'
                }`}
                title={isSelf ? '干员站位' : inRange ? '攻击范围' : ''}
              >
                {isSelf ? '我' : inRange ? '·' : ''}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

export function OperatorRosterView({
  saveData: externalSaveData,
  onUpdateSave,
  voiceLanguage,
  onToggleVoiceLanguage,
  onBack,
}: OperatorRosterViewProps) {
  const [fallbackSaveData, setFallbackSaveData] = useState<GameSaveData>(() => loadSaveData());
  const saveData = externalSaveData ?? fallbackSaveData;
  const applySaveUpdate = (nextSave: GameSaveData) => {
    if (onUpdateSave) onUpdateSave(nextSave);
    else setFallbackSaveData(nextSave);
  };
  const [growthFeedback, setGrowthFeedback] = useState<string | null>(null);
  const [roleFilter, setRoleFilter] = useState<'all' | OperatorRole>('all');
  const [selectedId, setSelectedId] = useState<string>(OPERATORS[0].id);
  const [portraitMode, setPortraitMode] = useState<PortraitSelection>('e1');
  const [activeVoSlot, setActiveVoSlot] = useState<VoiceLineSlot | null>(null);
  const [previewSkillIndex, setPreviewSkillIndex] = useState<number | null>(null);
  const [previewPresets, setPreviewPresets] = useState<{
    talentFastRedeploy: boolean;
    terrainSugarAtk: boolean;
    challengeAffix: boolean;
  }>({
    talentFastRedeploy: false,
    terrainSugarAtk: false,
    challengeAffix: false,
  });
  const [showStatBreakdown, setShowStatBreakdown] = useState(false);

  const availableRoles = useMemo(
    () => Array.from(new Set(OPERATORS.map((o) => o.role))),
    [],
  );

  const filteredOperators = useMemo(
    () => (roleFilter === 'all' ? OPERATORS : OPERATORS.filter((o) => o.role === roleFilter)),
    [roleFilter],
  );

  const selected =
    filteredOperators.find((op) => op.id === selectedId) ?? filteredOperators[0] ?? OPERATORS[0];

  const isOwned = Boolean(saveData.ownedOperators[selected.id]);
  const selectedGrowth = useMemo(
    () => saveData.operatorGrowth[selected.id] ?? createDefaultOperatorGrowth(selected),
    [saveData.operatorGrowth, selected],
  );
  const levelCap = getLevelCap(selected, selectedGrowth.elite);
  const unlockedSkillSlots = getUnlockedSkillSlots(selectedGrowth.elite);

  const runGrowthAction = (
    res: { ok: true; nextSave: GameSaveData } | { ok: false; reason: string },
    successHint: string,
  ) => {
    soundManager.playUiClick();
    if (!res.ok) {
      setGrowthFeedback(res.reason);
      return;
    }
    applySaveUpdate(res.nextSave);
    setGrowthFeedback(successHint);
  };

  const handleToggleEquipSkill = (skillIdx: number) => {
    const equipped = selectedGrowth.equippedSkillIndices;
    let nextIndices: number[];
    if (equipped.includes(skillIdx)) {
      if (equipped.length <= 1) {
        setGrowthFeedback('至少保留 1 个出战技能槽');
        return;
      }
      nextIndices = equipped.filter((idx) => idx !== skillIdx);
    } else if (unlockedSkillSlots === 1) {
      nextIndices = [skillIdx];
    } else if (equipped.length >= unlockedSkillSlots) {
      nextIndices = [equipped[equipped.length - 1], skillIdx];
    } else {
      nextIndices = [...equipped, skillIdx];
    }
    runGrowthAction(performEquipSkills(saveData, selected, nextIndices), '已更新出战技能装配');
  };

  const previewModifiers = useMemo<StatModifier[]>(() => {
    const mods: StatModifier[] = [...buildGrowthModifiers(selected, selectedGrowth)];
    if (previewPresets.talentFastRedeploy) {
      mods.push({
        id: 'preview:talent:redeploy',
        stat: 'redeployTime',
        sourceKind: 'talent',
        sourceLabel: '快速支援编队天赋',
        additivePct: -0.1,
      });
    }
    if (previewPresets.terrainSugarAtk) {
      mods.push({
        id: 'preview:terrain:atk',
        stat: 'atk',
        sourceKind: 'terrain',
        sourceLabel: '糖霜加攻地格',
        additivePct: 0.2,
      });
    }
    if (previewPresets.challengeAffix) {
      mods.push(
        {
          id: 'preview:stage:redeploy',
          stat: 'redeployTime',
          sourceKind: 'stage',
          sourceLabel: '突袭再部署延长',
          additivePct: 0.5,
        },
        {
          id: 'preview:stage:cost',
          stat: 'cost',
          sourceKind: 'stage',
          sourceLabel: '突袭费用上涨',
          flat: 2,
        },
        {
          id: 'preview:stage:def',
          stat: 'def',
          sourceKind: 'stage',
          sourceLabel: '焦糖侵蚀降防',
          additivePct: -0.15,
        },
      );
    }

    if (previewSkillIndex !== null) {
      const sk = selected.skills[previewSkillIndex];
      if (sk) {
        if (sk.effects.atkMultiplier && sk.effects.atkMultiplier !== 1) {
          mods.push({
            id: `preview:sk:${sk.id}:atk`,
            stat: 'atk',
            sourceKind: 'skill',
            sourceLabel: sk.name,
            multiplier: sk.effects.atkMultiplier,
          });
        }
        if (sk.effects.defMultiplier && sk.effects.defMultiplier !== 1) {
          mods.push({
            id: `preview:sk:${sk.id}:def`,
            stat: 'def',
            sourceKind: 'skill',
            sourceLabel: sk.name,
            multiplier: sk.effects.defMultiplier,
          });
        }
        if (sk.effects.aspdBonus) {
          mods.push({
            id: `preview:sk:${sk.id}:aspd`,
            stat: 'aspd',
            sourceKind: 'skill',
            sourceLabel: sk.name,
            flat: sk.effects.aspdBonus,
          });
        }
        const sb = sk.effects.selfBuff;
        if (sb) {
          if (sb.effects.atkMultiplier && sb.effects.atkMultiplier !== 1) {
            mods.push({
              id: `preview:sb:${sb.id}:atk`,
              stat: 'atk',
              sourceKind: 'buff',
              sourceLabel: sb.label,
              multiplier: sb.effects.atkMultiplier,
            });
          }
          if (sb.effects.defMultiplier && sb.effects.defMultiplier !== 1) {
            mods.push({
              id: `preview:sb:${sb.id}:def`,
              stat: 'def',
              sourceKind: 'buff',
              sourceLabel: sb.label,
              multiplier: sb.effects.defMultiplier,
            });
          }
          if (sb.effects.aspdBonus) {
            mods.push({
              id: `preview:sb:${sb.id}:aspd`,
              stat: 'aspd',
              sourceKind: 'buff',
              sourceLabel: sb.label,
              flat: sb.effects.aspdBonus,
            });
          }
        }
      }
    }
    return mods;
  }, [selected, selectedGrowth, previewSkillIndex, previewPresets]);

  const computedStats = useMemo(
    () => computeOperatorStats(selected, previewModifiers),
    [selected, previewModifiers],
  );

  // Resolve active portrait selection (E1 / E2 / Skin)
  const resolvedPortrait = useMemo(() => {
    if (portraitMode === 'e1') {
      return {
        portraitId: selected.visual.portraitId,
        directUrl: selected.visual.portraitUrl,
        missingSlotLabel: undefined,
      };
    }
    if (portraitMode === 'e2') {
      const hasE2 = Boolean(selected.visual.portraitE2Id);
      return {
        portraitId: selected.visual.portraitE2Id,
        directUrl: undefined,
        missingSlotLabel: hasE2 ? undefined : '精二 (E2) 立绘槽位待导入',
      };
    }
    const skinId = portraitMode.replace('skin:', '');
    const skin = selected.visual.skins?.find((s) => s.id === skinId);
    if (skin && (skin.portraitId || skin.portraitUrl)) {
      return {
        portraitId: skin.portraitId,
        directUrl: skin.portraitUrl,
        missingSlotLabel: undefined,
      };
    }
    return {
      portraitId: undefined,
      directUrl: undefined,
      missingSlotLabel: '时装皮肤槽位待解锁',
    };
  }, [selected, portraitMode]);

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-gradient-to-b from-[#FFF9F0] to-[#F7E3CC] text-[#4A3728]">
      {/* Sculpted Topbar */}
      <header className="dessert-topbar flex items-center justify-between gap-3 px-6 py-3 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              soundManager.playUiClick();
              onBack();
            }}
            className="dessert-chip-pill flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-[#E2C7A8] bg-gradient-to-b from-[#FFFDF9] to-[#FFF4E4] px-3.5 py-1.5 text-xs font-extrabold text-[#5C3D2E] hover:border-[#E59856]"
          >
            <ArrowLeft className="h-4 w-4" />
            返回大厅
          </button>
          <img
            src={UI_ICONS.operatorsBook}
            alt=""
            className="h-9 w-9 shrink-0 object-contain drop-shadow-2xs"
            draggable={false}
          />
          <div>
            <h1 className="text-lg font-black text-[#4A3728]">干员档案列表</h1>
            <p className="text-[11px] font-medium text-[#8C6D56]">
              查看甜品干员基础属性、战斗建模预览、立绘姿态与多技能配置
            </p>
          </div>
        </div>

        <span className="rounded-full border border-[#E2C7A8] bg-[#FFF8EC] px-3 py-1 text-xs font-extrabold text-[#8C6D56] shadow-2xs">
          共收录 {OPERATORS.length} 位甜品师
        </span>
      </header>

      {/* Main Layout: Left Operator Cards | Main Showcase (Right Standing Portrait + Slim Left Gradient Info) | Right Role Icon Filter */}
      <main className="mx-auto flex w-full max-w-[92rem] flex-1 gap-3.5 overflow-hidden px-4 py-3.5">
        {/* Left Operator Cards List (Frameless Larger Q-Version Avatars) */}
        <section className="dessert-scroll-subtle flex w-60 shrink-0 flex-col gap-2.5 overflow-y-auto pr-1">
          {filteredOperators.map((op) => {
            const active = op.id === selected.id;
            const opOwned = Boolean(saveData.ownedOperators[op.id]);
            const opGrowth = saveData.operatorGrowth[op.id];
            return (
              <button
                key={op.id}
                type="button"
                onClick={() => {
                  soundManager.playUiClick();
                  setSelectedId(op.id);
                  setPortraitMode('e1');
                  setActiveVoSlot(null);
                  setPreviewSkillIndex(null);
                  setGrowthFeedback(null);
                }}
                className={`dessert-btn-jelly group flex cursor-pointer items-center gap-2.5 rounded-3xl border-3 p-2.5 text-left ${
                  active
                    ? 'border-[#D97706] bg-[#FFFDF9] shadow-md'
                    : 'border-[#E6CDB2] bg-[#FFFBF5]/85 hover:border-[#E59856] hover:bg-[#FFFDF9]'
                } ${!opOwned ? 'opacity-80' : ''}`}
              >
                <div className="relative shrink-0">
                  <OperatorAvatar
                    visual={op.visual}
                    name={op.name}
                    size={64}
                    className={`drop-shadow-[0_4px_8px_rgba(92,61,46,0.18)] transition-transform duration-200 group-hover:scale-105 ${
                      !opOwned ? 'grayscale-[35%]' : ''
                    }`}
                  />
                  {!opOwned && (
                    <span className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border border-white bg-[#64748B] text-white shadow-2xs">
                      <Lock className="h-2.5 w-2.5" />
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="truncate text-sm font-black text-[#4A3728]">{op.name}</span>
                    <span className="tabular-nums shrink-0 rounded-lg bg-[#FEF08A] px-1.5 py-0.5 text-[10px] font-black text-[#854D0E]">
                      费用 {op.cost}
                    </span>
                  </div>
                  <div className="mt-0.5 truncate text-[11px] font-bold text-[#9A5B25]">
                    {ROLE_FULL_LABELS[op.role]}
                  </div>
                  <div className="mt-1 flex items-center gap-1 text-[10px] font-semibold text-[#8C6D56]">
                    <span>{opOwned && opGrowth ? `精${opGrowth.elite} Lv.${opGrowth.level}` : '未入队'}</span>
                    <span>·</span>
                    <span>阻挡 {op.blockCount}</span>
                    <span>·</span>
                    <span>{op.skills.length} 技能</span>
                  </div>
                </div>
              </button>
            );
          })}
        </section>

        {/* Main Showcase Panel: Wide Unobstructed Standing Portrait + Slimmer Translucent Info Overlay */}
        <section className="relative flex flex-1 overflow-hidden rounded-3xl border-3 border-[#E2C7A8] bg-gradient-to-br from-[#FFFDF9] via-[#FFF6E9] to-[#FDEBD2] shadow-lg">
          {/* Standing Portrait Stage on Right (Wide Clear Showcase) */}
          <div className="pointer-events-none absolute inset-y-0 right-0 z-0 flex w-[58%] items-end justify-center overflow-hidden pr-3 pb-1">
            {/* Soft warm pedestal glow */}
            <div className="absolute right-10 bottom-6 h-88 w-88 rounded-full bg-gradient-to-t from-[#FAD6A5]/50 via-[#FEF08A]/25 to-transparent blur-2xl" />
            <div className="relative flex h-[96%] w-full items-end justify-center">
              <OperatorPortrait
                portraitId={resolvedPortrait.portraitId}
                directUrl={resolvedPortrait.directUrl}
                missingSlotLabel={resolvedPortrait.missingSlotLabel}
                visual={selected.visual}
                name={selected.name}
                className="max-h-full w-auto object-contain"
                fallbackSize={200}
              />
            </div>
          </div>

          {/* Portrait Promotion / Skin Switcher (Floating Top-Right inside Main Board) */}
          <div className="absolute top-4 right-4 z-20 flex items-center gap-1.5 rounded-2xl border-2 border-[#E6CDB2] bg-[#FFFDF9]/90 p-1 shadow-sm backdrop-blur-md">
            {(
              [
                { key: 'e1', label: '精一 · 初始' },
                { key: 'e2', label: '精二 · 晋升' },
                ...(selected.visual.skins?.map((skin) => ({
                  key: `skin:${skin.id}` as PortraitSelection,
                  label: skin.name,
                })) ?? [{ key: 'skin:reserved' as PortraitSelection, label: '时装皮肤' }]),
              ] as { key: PortraitSelection; label: string }[]
            ).map((item) => {
              const isSelected = portraitMode === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    soundManager.playUiClick();
                    setPortraitMode(item.key);
                  }}
                  className={`dessert-chip-pill cursor-pointer rounded-xl px-2.5 py-1 text-[11px] font-extrabold ${
                    isSelected
                      ? 'bg-[#F59E0B] text-white shadow-xs'
                      : 'text-[#785A43] hover:bg-[#FDEBD2]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {/* Slimmer Translucent Gradient Info Overlay + Non-intrusive Scrollbar */}
          <div
            className="dessert-scroll-subtle relative z-10 flex h-full w-[49%] max-w-[34rem] flex-col gap-3 overflow-y-auto py-4 pr-8 pl-5"
            style={{
              background:
                'linear-gradient(90deg, rgba(255, 252, 246, 0.94) 0%, rgba(255, 252, 246, 0.85) 58%, rgba(255, 252, 246, 0.38) 84%, rgba(255, 252, 246, 0) 100%)',
            }}
          >
            {/* Compact Identity Banner with Chibi Rig Preview */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-b-2 border-[#EEDCC5]/80 pb-3">
              <div className="flex items-center gap-3">
                <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl border-2 border-[#E59856]/80 bg-[#FFF4E6]/88 shadow-inner backdrop-blur-xs">
                  <RigModelPreview
                    key={selected.id}
                    visual={selected.visual}
                    name={selected.name}
                    width={92}
                    height={92}
                    rigScale={0.6}
                  />
                </div>
                <div className="min-w-0">
                  <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-[#FDEBD2] px-2.5 py-0.5 text-[10px] font-extrabold text-[#9A5B25]">
                      {ROLE_FULL_LABELS[selected.role]}
                    </span>
                    <span className="rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-[10px] font-extrabold text-[#065F46]">
                      {selected.deployType === 'ground'
                        ? '近战位（地面）'
                        : selected.deployType === 'all'
                          ? '全地形（地面 / 高台双栖）'
                          : '远程位（高台）'}
                    </span>
                    {selected.damageType === 'arts' && (
                      <span className="rounded-full bg-[#EDE9FE] px-2.5 py-0.5 text-[10px] font-extrabold text-[#5B21B6]">
                        法术伤害
                      </span>
                    )}
                    {selected.splashRadius && (
                      <span className="rounded-full bg-[#FCE7F3] px-2.5 py-0.5 text-[10px] font-extrabold text-[#9D174D]">
                        群体溅射
                      </span>
                    )}
                    {selected.onHitBuff && (
                      <span className="rounded-full bg-[#CCFBF1] px-2.5 py-0.5 text-[10px] font-extrabold text-[#115E59]">
                        附带{selected.onHitBuff.label}
                      </span>
                    )}
                    {selected.prioritizeAir && (
                      <span className="rounded-full bg-[#E0F2FE] px-2.5 py-0.5 text-[10px] font-extrabold text-[#0369A1]">
                        优先对空
                      </span>
                    )}
                  </div>
                  <h2 className="text-2xl font-black text-[#4A3728]">{selected.name}</h2>
                  <p className="text-xs font-bold tracking-wider text-[#A17C5E]">
                    {selected.codename} · {selected.title}
                  </p>
                </div>
              </div>

              <div className="flex flex-col items-end">
                <span className="mb-1 flex items-center gap-1 text-[10px] font-bold text-[#8C6D56]">
                  <Crosshair className="h-3 w-3 text-[#D97706]" />
                  攻击范围
                </span>
                <AttackRangeGrid operator={selected} />
              </div>
            </div>

            {/* Compact Growth & Progression Workbench */}
            <div className="rounded-2xl border-2 border-[#E6CDB2] bg-[#FFF8EE]/90 p-3 backdrop-blur-xs">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-black text-[#5C3D2E]">
                  <ArrowUpCircle className="h-3.5 w-3.5 text-[#D97706]" />
                  <span>后厨养成与信赖</span>
                  {isOwned ? (
                    <>
                      <span className="rounded-md bg-[#FEF08A] px-1.5 py-0.5 text-[10px] text-[#854D0E]">
                        精 {selectedGrowth.elite} · Lv.{selectedGrowth.level}/{levelCap}
                      </span>
                      <span className="rounded-md bg-[#EDE9FE] px-1.5 py-0.5 text-[10px] text-[#5B21B6]">
                        潜能 P{selectedGrowth.potential}
                      </span>
                      <span className="rounded-md bg-[#FCE7F3] px-1.5 py-0.5 text-[10px] text-[#9D174D]">
                        信赖 {selectedGrowth.trust}/200
                      </span>
                      <span className="rounded-md bg-[#E0F2FE] px-1.5 py-0.5 text-[10px] text-[#0369A1]">
                        模组 Lv.{selectedGrowth.moduleLevel}/3
                      </span>
                    </>
                  ) : (
                    <span className="flex items-center gap-1 rounded-md bg-[#F1F5F9] px-2 py-0.5 text-[10px] text-[#475569]">
                      <Lock className="h-3 w-3" />
                      尚未入队（通关主线 1-3 或前往风味招募获取）
                    </span>
                  )}
                </div>
                {growthFeedback && (
                  <span className="rounded-full bg-[#FFFDF9] px-2 py-0.5 text-[10px] font-bold text-[#B45309]">
                    {growthFeedback}
                  </span>
                )}
              </div>

              {isOwned && (
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-extrabold">
                  {(() => {
                    const lvCost = Object.entries(getLevelUpMaterialCost(selectedGrowth))[0];
                    const lvMatId = lvCost[0];
                    const lvNeed = lvCost[1];
                    const lvHave = saveData.materialInventory[lvMatId] ?? 0;
                    const canLv = selectedGrowth.level < levelCap && lvHave >= lvNeed;
                    return (
                      <button
                        type="button"
                        disabled={!canLv}
                        onClick={() =>
                          runGrowthAction(performLevelUp(saveData, selected), `${selected.name} 升至 Lv.${selectedGrowth.level + 1}`)
                        }
                        className="dessert-chip-pill flex cursor-pointer items-center gap-1 rounded-xl border border-[#84CC16] bg-[#F7FEE7] px-2.5 py-1 text-[#3F6212] disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <img src={UI_MATERIAL_ICONS[lvMatId]} alt="" className="h-3.5 w-3.5 object-contain" />
                        <span>升级 +1 ({lvHave}/{lvNeed})</span>
                      </button>
                    );
                  })()}

                  {(() => {
                    const promoCost = getPromoteMaterialCost(selectedGrowth);
                    if (!promoCost) {
                      return (
                        <span className="rounded-xl border border-[#FCD34D] bg-[#FEF9C3] px-2 py-1 text-[#92400E]">
                          已满精英
                        </span>
                      );
                    }
                    const [matId, need] = Object.entries(promoCost)[0];
                    const have = saveData.materialInventory[matId] ?? 0;
                    const atCap = selectedGrowth.level === levelCap;
                    const canPromote = atCap && have >= need;
                    return (
                      <button
                        type="button"
                        disabled={!canPromote}
                        onClick={() =>
                          runGrowthAction(performPromote(saveData, selected), `${selected.name} 晋升至精英 ${selectedGrowth.elite + 1}`)
                        }
                        title={atCap ? '晋升精英阶' : `需先升满当前阶段 Lv.${levelCap}`}
                        className="dessert-chip-pill flex cursor-pointer items-center gap-1 rounded-xl border border-[#F59E0B] bg-[#FEF3C7] px-2.5 py-1 text-[#92400E] disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <img src={UI_MATERIAL_ICONS[matId]} alt="" className="h-3.5 w-3.5 object-contain" />
                        <span>{atCap ? `晋升精${selectedGrowth.elite + 1} (${have}/${need})` : `精${selectedGrowth.elite + 1}需满级`}</span>
                      </button>
                    );
                  })()}

                  {(() => {
                    const modCost = getModuleMaterialCost(selectedGrowth.moduleLevel);
                    const [modMatId, modNeed] = Object.entries(modCost)[0];
                    const modHave = saveData.materialInventory[modMatId] ?? 0;
                    const canMod =
                      selectedGrowth.elite === 2 &&
                      selectedGrowth.moduleLevel < 3 &&
                      modHave >= modNeed;
                    return (
                      <button
                        type="button"
                        disabled={!canMod}
                        onClick={() =>
                          runGrowthAction(performModuleUpgrade(saveData, selected), `${selected.name} 模组升级`)
                        }
                        title="需精二解锁模组槽位"
                        className="dessert-chip-pill flex cursor-pointer items-center gap-1 rounded-xl border border-[#8B5CF6] bg-[#F5F3FF] px-2.5 py-1 text-[#5B21B6] disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <Wrench className="h-3 w-3" />
                        <span>{selectedGrowth.elite < 2 ? '模组需精二' : `模组+1 (${modHave}/${modNeed})`}</span>
                      </button>
                    );
                  })()}

                  {(['trust-gift', 'trust-gift-deluxe'] as const).map((giftId) => {
                    const have = saveData.materialInventory[giftId] ?? 0;
                    return (
                      <button
                        key={giftId}
                        type="button"
                        disabled={have < 1 || selectedGrowth.trust >= 200}
                        onClick={() =>
                          runGrowthAction(performTrustGift(saveData, selected, giftId), `${selected.name} 信赖提升！`)
                        }
                        className="dessert-chip-pill flex cursor-pointer items-center gap-1 rounded-xl border border-[#EC4899] bg-[#FDF2F8] px-2 py-1 text-[#9D174D] disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        {giftId === 'trust-gift' ? <Heart className="h-3 w-3" /> : <Gift className="h-3 w-3" />}
                        <span>{giftId === 'trust-gift' ? '点心+10' : '礼盒+30'} ({have})</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Compact Core Stats Grid with StatPipeline Real-Time Color & Breakdown */}
            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-xs font-black tracking-wide text-[#785A43]">
                  <Shield className="h-3.5 w-3.5 text-[#E59856]" />
                  基础作战面板（支持管线预览）
                </h3>
                <div className="flex flex-wrap items-center gap-1 text-[10px] font-bold">
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewPresets((p) => ({ ...p, terrainSugarAtk: !p.terrainSugarAtk }))
                    }
                    className={`cursor-pointer rounded-full border px-2 py-0.5 transition ${
                      previewPresets.terrainSugarAtk
                        ? 'border-[#10B981] bg-[#D1FAE5] text-[#065F46]'
                        : 'border-[#E6CDB2] bg-[#FFFDF9] text-[#8C6D56] hover:border-[#F59E0B]'
                    }`}
                  >
                    糖霜格 +20%攻
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewPresets((p) => ({ ...p, talentFastRedeploy: !p.talentFastRedeploy }))
                    }
                    className={`cursor-pointer rounded-full border px-2 py-0.5 transition ${
                      previewPresets.talentFastRedeploy
                        ? 'border-[#10B981] bg-[#D1FAE5] text-[#065F46]'
                        : 'border-[#E6CDB2] bg-[#FFFDF9] text-[#8C6D56] hover:border-[#F59E0B]'
                    }`}
                  >
                    天赋 -10%再部署
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewPresets((p) => ({ ...p, challengeAffix: !p.challengeAffix }))
                    }
                    className={`cursor-pointer rounded-full border px-2 py-0.5 transition ${
                      previewPresets.challengeAffix
                        ? 'border-[#FB7185] bg-[#FFE4E6] text-[#BE123C]'
                        : 'border-[#E6CDB2] bg-[#FFFDF9] text-[#8C6D56] hover:border-[#F59E0B]'
                    }`}
                  >
                    突袭负面词条
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowStatBreakdown((prev) => !prev)}
                    className={`cursor-pointer rounded-full border px-2 py-0.5 font-black transition ${
                      showStatBreakdown
                        ? 'border-[#D97706] bg-[#FEF08A] text-[#78350F]'
                        : 'border-[#E6CDB2] bg-[#FFF8EC] text-[#9A5B25] hover:border-[#F59E0B]'
                    }`}
                  >
                    {showStatBreakdown ? '隐藏明细' : '加成明细'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2">
                {[
                  {
                    label: '生命上限',
                    value: computedStats.maxHp.final,
                    tone: computedStats.maxHp.tone,
                  },
                  {
                    label: selected.damageType === 'heal' ? '基础治疗' : '攻击力',
                    value: computedStats.atk.final,
                    tone: computedStats.atk.tone,
                  },
                  {
                    label: '物理防御',
                    value: computedStats.def.final,
                    tone: computedStats.def.tone,
                  },
                  {
                    label: '法术抗性',
                    value: `${computedStats.res.final}%`,
                    tone: computedStats.res.tone,
                  },
                  {
                    label: '阻挡数',
                    value: computedStats.blockCount.final,
                    tone: computedStats.blockCount.tone,
                  },
                  {
                    label: '部署费用',
                    value: computedStats.cost.final,
                    tone: computedStats.cost.tone,
                  },
                  {
                    label: '攻击间隔',
                    value: `${computedStats.attackInterval.toFixed(2)}s`,
                    tone: computedStats.aspd.tone,
                  },
                  {
                    label: '再部署时间',
                    value: `${computedStats.redeployTime.final}s`,
                    tone: computedStats.redeployTime.tone,
                  },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className={`rounded-2xl border-2 px-3 py-2 backdrop-blur-[2px] transition ${getToneCardClass(
                      stat.tone,
                    )}`}
                  >
                    <div className="text-[10px] font-bold text-[#8C6D56]">{stat.label}</div>
                    <div
                      className={`tabular-nums mt-0.5 text-sm font-black ${getToneTextClass(
                        stat.tone,
                      )}`}
                    >
                      {stat.value}
                    </div>
                  </div>
                ))}
              </div>

              {showStatBreakdown && (
                <div className="mt-2">
                  <StatBreakdownList
                    details={[
                      computedStats.maxHp,
                      computedStats.atk,
                      computedStats.def,
                      computedStats.res,
                      computedStats.aspd,
                      computedStats.blockCount,
                      computedStats.cost,
                      computedStats.redeployTime,
                      computedStats.retreatRefundRate,
                    ]}
                  />
                </div>
              )}
            </div>

            {/* Multi-skill Slots with Dedicated Skill Icon Slot, Growth Controls & Click-to-Preview Buff */}
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-xs font-black tracking-wide text-[#785A43]">
                  <Swords className="h-3.5 w-3.5 text-[#D97706]" />
                  <span>已装配技能槽位（可装配 {unlockedSkillSlots} 槽 · 点击卡片预览加成）</span>
                </h3>
              </div>
              <div className="space-y-2">
                {selected.skills.map((skill, idx) => {
                  const isPreviewing = previewSkillIndex === idx;
                  const isEquipped = selectedGrowth.equippedSkillIndices.includes(idx);
                  const skillRank = selectedGrowth.skillLevels[idx] ?? 1;
                  const masteryTier = selectedGrowth.masteries[idx] ?? 0;
                  const [rankMatId, rankNeed] = Object.entries(getSkillRankMaterialCost(skillRank))[0];
                  const rankHave = saveData.materialInventory[rankMatId] ?? 0;
                  const [mastMatId, mastNeed] = Object.entries(getMasteryMaterialCost())[0];
                  const mastHave = saveData.materialInventory[mastMatId] ?? 0;
                  return (
                  <div
                    key={skill.id}
                    onClick={() => setPreviewSkillIndex((prev) => (prev === idx ? null : idx))}
                    className={`flex cursor-pointer items-start gap-3 rounded-2xl border-2 p-3 backdrop-blur-[2px] transition ${
                      isPreviewing
                        ? 'border-[#10B981] bg-[#ECFDF5]/90 shadow-sm'
                        : 'border-[#EEDCC5]/90 bg-[#FFFDF9]/84 hover:border-[#F59E0B]'
                    }`}
                  >
                    {/* Skill Icon Slot (flush 64x64 when icon asset is present, accent placeholder otherwise) */}
                    {skill.iconUrl ? (
                      <div
                        className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl shadow-sm"
                        title={skill.name}
                      >
                        <img
                          src={skill.iconUrl}
                          alt={skill.name}
                          className="h-full w-full object-cover"
                          draggable={false}
                        />
                      </div>
                    ) : (
                      <div
                        className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-2xl border-2 bg-[#FFF8EE] shadow-xs"
                        style={{ borderColor: skill.accentColor }}
                        title={`${skill.name} · 技能图标槽位`}
                      >
                        <Sparkles className="h-5 w-5" style={{ color: skill.accentColor }} />
                        <span className="mt-0.5 text-[10px] font-black text-[#785A43]">
                          S{idx + 1}
                        </span>
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="mb-1 flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-black text-[#4A3728]">{skill.name}</span>
                          <span className="rounded bg-[#FEF08A] px-1.5 py-0.5 text-[9px] font-black text-[#854D0E]">
                            Lv.{skillRank}{masteryTier > 0 ? ` 专${masteryTier}` : ''}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1 text-[10px] font-bold">
                          <span className="rounded-md bg-[#E0F2FE] px-1.5 py-0.5 text-[#0369A1]">
                            {SP_TYPE_LABELS[skill.spType]}
                          </span>
                          <span className="rounded-md bg-[#FCE7F3] px-1.5 py-0.5 text-[#9D174D]">
                            {TRIGGER_LABELS[skill.triggerType]}
                          </span>
                          <span className="tabular-nums rounded-md bg-[#FEF3C7] px-1.5 py-0.5 text-[#92400E]">
                            {skill.initSp}/{skill.maxSp} SP
                          </span>
                          {skill.duration > 0 && (
                            <span className="tabular-nums rounded-md bg-[#ECFDF5] px-1.5 py-0.5 text-[#065F46]">
                              {skill.duration}s
                            </span>
                          )}
                        </div>
                      </div>
                      <p className="text-[11px] font-medium leading-relaxed text-[#5C3D2E]">
                        {skill.description}
                      </p>
                      {isOwned && (
                        <div
                          className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] font-extrabold"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => handleToggleEquipSkill(idx)}
                            className={`cursor-pointer rounded-lg border px-2 py-0.5 ${
                              isEquipped
                                ? 'border-[#10B981] bg-[#D1FAE5] text-[#065F46]'
                                : 'border-[#E6CDB2] bg-[#FFFDF9] text-[#785A43] hover:border-[#F59E0B]'
                            }`}
                          >
                            {isEquipped ? '出战携带中 ✓' : '装配至出战槽'}
                          </button>
                          {skillRank < 7 ? (
                            <button
                              type="button"
                              disabled={rankHave < rankNeed}
                              onClick={() =>
                                runGrowthAction(
                                  performSkillRankUp(saveData, selected, idx),
                                  `${skill.name} 升至 Lv.${skillRank + 1}`,
                                )
                              }
                              className="cursor-pointer rounded-lg border border-[#3B82F6] bg-[#EFF6FF] px-2 py-0.5 text-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-45"
                            >
                              升阶 Lv.{skillRank + 1} ({rankHave}/{rankNeed})
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={selectedGrowth.elite < 2 || masteryTier >= 3 || mastHave < mastNeed}
                              onClick={() =>
                                runGrowthAction(
                                  performSkillMastery(saveData, selected, idx),
                                  `${skill.name} 专精 ${masteryTier + 1}`,
                                )
                              }
                              className="cursor-pointer rounded-lg border border-[#8B5CF6] bg-[#F5F3FF] px-2 py-0.5 text-[#5B21B6] disabled:cursor-not-allowed disabled:opacity-45"
                            >
                              {selectedGrowth.elite < 2
                                ? '专精需精二'
                                : masteryTier >= 3
                                  ? '已满专三'
                                  : `专精 ${masteryTier + 1} (${mastHave}/${mastNeed})`}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                  );
                })}
              </div>
            </div>

            {/* Compact Voice Line Slots */}
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-xs font-black tracking-wide text-[#785A43]">
                  <Mic className="h-3.5 w-3.5 text-[#FB7185]" />
                  角色语音槽位（VO Slots）
                </h3>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      soundManager.playUiClick();
                      onToggleVoiceLanguage();
                    }}
                    className="dessert-chip-pill flex cursor-pointer items-center gap-1 rounded-full border border-[#E6CDB2] bg-[#FFFDF9]/95 px-2.5 py-0.5 text-[10px] font-black text-[#9A5B25] hover:border-[#F59E0B]"
                  >
                    <img
                      src={UI_ICONS.voiceLang}
                      alt=""
                      className="h-3.5 w-3.5 object-contain"
                      draggable={false}
                    />
                    <span>语种：{voiceLanguage === 'ja' ? '日本語' : '中文'}</span>
                  </button>
                  <span className="rounded-full bg-[#FFFDF9]/80 px-2 py-0.5 text-[10px] font-bold text-[#8C6D56]">
                    {selected.voiceLines ? '点击试听配音' : '待实装台词'}
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {VO_SLOT_META.map(({ slot, label }) => {
                  const entry = selected.voiceLines?.[slot];
                  const hasLangAudio = Boolean(entry?.audioUrls?.[voiceLanguage] ?? entry?.audioUrl);
                  const isActive = activeVoSlot === slot;
                  return (
                    <button
                      key={slot}
                      type="button"
                      disabled={!entry}
                      onClick={() => {
                        if (!entry) return;
                        setActiveVoSlot(slot);
                        soundManager.playUiClick();
                        soundManager.playVoice(selected.id, slot, entry);
                      }}
                      className={`dessert-chip-pill flex items-start justify-between gap-2 rounded-2xl border-2 p-2.5 text-left backdrop-blur-[2px] ${
                        !entry
                          ? 'cursor-not-allowed border-[#EDE0D0]/80 bg-[#FAF4EC]/55 opacity-55'
                          : isActive
                            ? 'cursor-pointer border-[#FB7185] bg-[#FFF1F2]/90 shadow-xs'
                            : 'cursor-pointer border-[#EEDCC5]/90 bg-[#FFFDF9]/82 hover:border-[#F59E0B]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1 text-[10px] font-black text-[#5C3D2E]">
                          <span className="truncate">{label}</span>
                          <span
                            className={`shrink-0 rounded px-1 py-0.2 text-[9px] font-bold ${
                              hasLangAudio
                                ? 'bg-[#D1FAE5] text-[#065F46]'
                                : 'bg-[#FDEBD2]/90 text-[#9A5B25]'
                            }`}
                          >
                            {hasLangAudio ? (voiceLanguage === 'ja' ? '日配' : '中配') : entry ? '预留' : '空'}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[10px] font-medium text-[#785A43]">
                          {entry
                            ? `“${voiceLanguage === 'ja' && entry.textJa ? entry.textJa : entry.text}”`
                            : '待补充角色台词'}
                        </p>
                      </div>
                      <Volume2
                        className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                          isActive ? 'text-[#E11D48]' : 'text-[#A17C5E]'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Far-Right Bespoke Fantasy Patisserie Role Emblem Rail */}
        <aside className="dessert-banner-card flex w-19 shrink-0 flex-col items-center gap-2.5 rounded-3xl border-3 border-[#E2C7A8] bg-gradient-to-b from-[#FFFDF9]/96 to-[#FDEBD2]/92 px-2 py-3 backdrop-blur-md">
          <div className="pb-0.5 text-center text-[10px] font-black tracking-wider text-[#9A5B25]">
            职业
          </div>
          <button
            type="button"
            onClick={() => {
              soundManager.playUiClick();
              setRoleFilter('all');
            }}
            title={`全部职业 (${OPERATORS.length})`}
            aria-label={`全部职业 (${OPERATORS.length})`}
            className={`dessert-chip-pill group relative flex h-13 w-13 cursor-pointer items-center justify-center rounded-2xl border-2 p-1 shadow-xs ${
              roleFilter === 'all'
                ? 'border-[#D97706] bg-gradient-to-br from-[#FEF08A] to-[#FAD6A5] ring-2 ring-[#F59E0B]/35'
                : 'border-[#E6CDB2] bg-[#FFFDF9] hover:border-[#E59856]'
            }`}
          >
            <img
              src={UI_ROLE_ICONS.all}
              alt="全部职业"
              className="h-10 w-10 object-contain drop-shadow-2xs transition-transform duration-200 group-hover:scale-110"
              draggable={false}
            />
            <span className="tabular-nums absolute -top-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full border border-white bg-[#D97706] px-1 text-[9px] font-black text-white shadow-2xs">
              {OPERATORS.length}
            </span>
          </button>

          <div className="h-px w-10 bg-[#E6CDB2]/80" />

          {availableRoles.map((role) => {
            const active = roleFilter === role;
            return (
              <button
                key={role}
                type="button"
                onClick={() => {
                  soundManager.playUiClick();
                  setRoleFilter(role);
                }}
                title={ROLE_FULL_LABELS[role]}
                aria-label={ROLE_FULL_LABELS[role]}
                className={`dessert-chip-pill group relative flex h-13 w-13 cursor-pointer items-center justify-center rounded-2xl border-2 p-1 shadow-xs ${
                  active
                    ? `${ROLE_ACTIVE_RING[role]} ring-2`
                    : 'border-[#E6CDB2] bg-[#FFFDF9] hover:border-[#E59856]'
                }`}
              >
                <img
                  src={getRoleBadgeIcon(role)}
                  alt={ROLE_SHORT_LABELS[role]}
                  className="h-10 w-10 object-contain drop-shadow-2xs transition-transform duration-200 group-hover:scale-110"
                  draggable={false}
                />
                <span className="sr-only">{ROLE_SHORT_LABELS[role]}</span>
              </button>
            );
          })}
        </aside>
      </main>
    </div>
  );
}
