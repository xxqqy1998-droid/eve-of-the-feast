import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Backpack,
  Bug,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Crown,
  Gift,
  Heart,
  Lock,
  Mic,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Star,
  Swords,
  Volume2,
  Wrench,
} from 'lucide-react';
import { hasRigLoader } from '../assets/characterAssets';
import {
  UI_ICONS,
  UI_MATERIAL_ICONS,
  UI_ROLE_ICONS,
  UI_TRICKCAL_KIT,
  getRoleBadgeIcon,
} from '../assets/uiAssets';
import { soundManager } from '../audio/SoundManager';
import { ENABLE_DEV_GM } from '../config/devFlags';
import { getSkillRange } from '../core/gridUtils';
import { computeOperatorStats, type StatModifier, type StatTone } from '../core/StatPipeline';
import { BASE_CLASSES, getArchetype, resolveOperatorRange } from '../data/archetypes';
import {
  ROLE_FULL_LABELS,
  ROLE_SHORT_LABELS,
  SP_TYPE_LABELS,
  TRIGGER_LABELS,
} from '../data/labels';
import { resolveSelectedModule } from '../data/operatorModules';
import { OPERATORS } from '../data/operators';
import {
  buildGrowthModifiers,
  canAffordGrowthCost,
  createDefaultOperatorGrowth,
  getLevelCap,
  getMaxSkillSlotsForOperator,
  getOperatorEliteMax,
  getOperatorRarity,
  getPromoteGrowthCost,
  getUnlockedSkillCount,
  getUnlockedSkillSlots,
  isSkillUnlockedForElite,
  MAX_TRUST,
  performEquipSkills,
  resolveOperatorSkill,
} from '../data/progression';
import { loadSaveData, type GameSaveData } from '../data/saveStore';
import { formatSkillDescription } from '../data/skillDescription';
import type {
  OperatorDef,
  OperatorRole,
  PortraitStageKey,
  VoiceLanguage,
  VoiceLineSlot,
} from '../data/types';
import { AttackRangeGrid } from './AttackRangeGrid';
import { GmDebugModal } from './GmDebugModal';
import { OperatorAvatar } from './OperatorAvatar';
import {
  OperatorLevelModal,
  OperatorModuleModal,
  OperatorSkillUpgradeModal,
  OperatorTrustModal,
} from './OperatorGrowthModals';
import { OperatorPortrait } from './OperatorPortrait';
import { RigModelPreview } from './RigModelPreview';
import { getToneCardClass, getToneTextClass } from './statFormatters';
import { StatBreakdownList } from './StatPipelineDisplay';
import {
  TrickcalAwningHeader,
  TrickcalBiscuitButton,
  TrickcalJournalCard,
  TrickcalMacaronButton,
} from './TrickcalUiPrimitives';
import { WarehouseModal } from './WarehouseModal';

const ROLE_ACTIVE_RING: Record<OperatorRole, string> = {
  vanguard: 'bg-gradient-to-b from-[#FEF08A] to-[#F9B872] ring-[#F59E0B]/55',
  medic: 'bg-gradient-to-b from-[#FFE4E6] to-[#F9A8B8] ring-[#FB7185]/55',
  sniper: 'bg-gradient-to-b from-[#FFEDD5] to-[#FDBA74] ring-[#F97316]/55',
  guard: 'bg-gradient-to-b from-[#FCE7F3] to-[#FDE68A] ring-[#EC4899]/55',
  defender: 'bg-gradient-to-b from-[#FDE68A] to-[#E5B887] ring-[#D97706]/55',
  caster: 'bg-gradient-to-b from-[#EDE9FE] to-[#C4B5FD] ring-[#8B5CF6]/55',
  supporter: 'bg-gradient-to-b from-[#E0F2FE] to-[#99F6E4] ring-[#0EA5E9]/55',
  specialist: 'bg-gradient-to-b from-[#FCE7F3] to-[#DDD6FE] ring-[#EC4899]/55',
};

interface OperatorRosterViewProps {
  saveData?: GameSaveData;
  operatorCatalog?: OperatorDef[];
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
  { slot: 'skill3', label: '三技能发动' },
  { slot: 'victory', label: '作战胜利欢呼' },
];

const POTENTIAL_PERKS = [
  'P1 · 部署费用 -1',
  'P2 · 再部署时间 -8%',
  'P3 · 攻击力 +4%',
  'P4 · 物理防御 +4%',
  'P5 · 部署费用再 -1',
];

type PortraitSelection = PortraitStageKey | `skin:${string}`;
type ActiveModal = 'level' | 'trust' | 'module' | 'warehouse' | 'gm' | null;
type OperatorSort = 'default' | 'rarity' | 'growth' | 'cost' | 'class' | 'name';
const SORT_OPTIONS: Record<OperatorSort, string> = {
  default: '默认 · 已招募优先',
  rarity: '稀有度 · 高到低',
  growth: '精英阶段与等级 · 高到低',
  cost: '基础部署费用 · 低到高',
  class: '按职业分组',
  name: '名称 · 拼音顺序',
};
const CLASS_ORDER = new Map(BASE_CLASSES.map((base, index) => [base.id, index]));
const OPERATOR_NAMES = new Intl.Collator('zh-Hans-CN-u-co-pinyin');

function resolvePreviewTone(
  restVal: number,
  previewVal: number,
  polarity: 'higher-better' | 'lower-better',
): StatTone {
  if (Math.abs(previewVal - restVal) < 0.001) return 'neutral';
  if (polarity === 'higher-better') return previewVal > restVal ? 'buff' : 'debuff';
  return previewVal < restVal ? 'buff' : 'debuff';
}

export function OperatorRosterView({
  saveData: externalSaveData,
  operatorCatalog,
  onUpdateSave,
  voiceLanguage,
  onToggleVoiceLanguage,
  onBack,
}: OperatorRosterViewProps) {
  const catalog = operatorCatalog && operatorCatalog.length > 0 ? operatorCatalog : OPERATORS;
  const [fallbackSaveData, setFallbackSaveData] = useState<GameSaveData>(() => loadSaveData());
  const saveData = externalSaveData ?? fallbackSaveData;
  const applySaveUpdate = (nextSave: GameSaveData) => {
    if (onUpdateSave) onUpdateSave(nextSave);
    else setFallbackSaveData(nextSave);
  };

  const [growthFeedback, setGrowthFeedback] = useState<string | null>(null);
  const [roleFilter, setRoleFilter] = useState<'all' | OperatorRole>('all');
  const [sort, setSort] = useState<OperatorSort>('default');
  const [selectedId, setSelectedId] = useState('');
  const [portraitMode, setPortraitMode] = useState<PortraitSelection>('e1');
  const [activeVoSlot, setActiveVoSlot] = useState<VoiceLineSlot | null>(null);
  const [previewSkillIndex, setPreviewSkillIndex] = useState<number | null>(null);
  const [upgradeSkillIndex, setUpgradeSkillIndex] = useState<number | null>(null);
  const [showPipelinePanel, setShowPipelinePanel] = useState(false);
  const [showPotentialPopover, setShowPotentialPopover] = useState(false);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [previewPresets, setPreviewPresets] = useState<{
    talentFastRedeploy: boolean;
    terrainSugarAtk: boolean;
    challengeAffix: boolean;
  }>({
    talentFastRedeploy: false,
    terrainSugarAtk: false,
    challengeAffix: false,
  });

  const availableRoles = useMemo(
    () => Array.from(new Set(catalog.map((o) => o.role))),
    [catalog],
  );

  const { ownedOperators, operatorGrowth } = saveData;
  const filteredOperators = useMemo(() => {
    const matching = roleFilter === 'all' ? catalog : catalog.filter((op) => op.role === roleFilter);
    return matching.toSorted((a, b) => {
      const rarity = getOperatorRarity(b) - getOperatorRarity(a);
      const aGrowth = operatorGrowth[a.id];
      const bGrowth = operatorGrowth[b.id];
      const growth = (bGrowth?.elite ?? 0) - (aGrowth?.elite ?? 0)
        || (bGrowth?.level ?? 1) - (aGrowth?.level ?? 1);
      const owned = Number(Boolean(ownedOperators[b.id])) - Number(Boolean(ownedOperators[a.id]));
      const classOrder = (CLASS_ORDER.get(a.role) ?? CLASS_ORDER.size) - (CLASS_ORDER.get(b.role) ?? CLASS_ORDER.size);
      const name = OPERATOR_NAMES.compare(a.name, b.name);
      const primary = {
        default: owned,
        rarity,
        growth,
        cost: a.cost - b.cost,
        class: classOrder,
        name,
      }[sort];
      return primary || owned || rarity || growth || classOrder || name || a.id.localeCompare(b.id);
    });
  }, [catalog, roleFilter, sort, ownedOperators, operatorGrowth]);

  const selected =
    filteredOperators.find((op) => op.id === selectedId) ?? filteredOperators[0] ?? catalog[0];

  const isOwned = Boolean(saveData.ownedOperators[selected.id]);
  const selectedGrowth = useMemo(
    () => saveData.operatorGrowth[selected.id] ?? createDefaultOperatorGrowth(selected),
    [saveData.operatorGrowth, selected],
  );
  const selectedSkills = useMemo(
    () => selected.skills.map((skill, index) =>
      isOwned && isSkillUnlockedForElite(selectedGrowth.elite, index, selected)
        ? resolveOperatorSkill(selected, selectedGrowth, index) ?? skill
        : skill,
    ),
    [selected, selectedGrowth, isOwned],
  );
  const selectedRarity = getOperatorRarity(selected);
  const eliteMax = getOperatorEliteMax(selected);
  const selectedModule = resolveSelectedModule(selected.id, selectedGrowth);
  const levelCap = getLevelCap(selected, selectedGrowth.elite);
  const atLevelCap = selectedGrowth.level >= levelCap;
  const canPromoteNow = isOwned && atLevelCap && selectedGrowth.elite < eliteMax;
  const maxSkillSlotsForOp = getMaxSkillSlotsForOperator(selected);
  const unlockedSkillCount = getUnlockedSkillCount(selectedGrowth.elite, maxSkillSlotsForOp, selected);
  const equippedSkillSlotsCap = getUnlockedSkillSlots(selectedGrowth.elite);
  const canViewE2Portrait = isOwned && eliteMax >= 2 && selectedGrowth.elite >= 2;
  const archetype = selected.archetypeId ? getArchetype(selected.archetypeId) : undefined;
  const selectedRange = resolveOperatorRange(selected, isOwned ? selectedGrowth.elite : 0);

  const promoCost = getPromoteGrowthCost(selectedGrowth, selected);
  const hasPromoBadge = canAffordGrowthCost(saveData, promoCost);
  const ownedGiftTotal =
    (saveData.materialInventory['trust-gift'] ?? 0) +
    (saveData.materialInventory['trust-gift-deluxe'] ?? 0);

  const effectivePortraitMode: PortraitSelection =
    portraitMode === 'e2' && !canViewE2Portrait ? 'e1' : portraitMode;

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
    if (!isOwned || !isSkillUnlockedForElite(selectedGrowth.elite, skillIdx, selected)) return;
    const equipped = selectedGrowth.equippedSkillIndices.filter((idx) =>
      isSkillUnlockedForElite(selectedGrowth.elite, idx, selected),
    );
    let nextIndices: number[];
    if (equipped.includes(skillIdx)) {
      if (equipped.length <= 1) {
        setGrowthFeedback('至少保留 1 个出战技能');
        return;
      }
      nextIndices = equipped.filter((idx) => idx !== skillIdx);
    } else if (equippedSkillSlotsCap === 1) {
      nextIndices = [skillIdx];
    } else if (equipped.length >= equippedSkillSlotsCap) {
      nextIndices = [equipped[equipped.length - 1], skillIdx];
    } else {
      nextIndices = [...equipped, skillIdx];
    }
    runGrowthAction(performEquipSkills(saveData, selected, nextIndices), '已更新出战技能装配');
  };

  const growthModifiers = useMemo(
    () => buildGrowthModifiers(selected, selectedGrowth),
    [selected, selectedGrowth],
  );

  const restingStats = useMemo(
    () => computeOperatorStats(selected, growthModifiers),
    [selected, growthModifiers],
  );

  const simulationModifiers = useMemo<StatModifier[]>(() => {
    const mods: StatModifier[] = [];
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

    if (
      previewSkillIndex !== null &&
      isOwned &&
      isSkillUnlockedForElite(selectedGrowth.elite, previewSkillIndex, selected)
    ) {
      const sk = selectedSkills[previewSkillIndex];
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
  }, [selected, selectedGrowth.elite, selectedSkills, isOwned, previewSkillIndex, previewPresets]);

  const computedStats = useMemo(
    () => computeOperatorStats(selected, [...growthModifiers, ...simulationModifiers]),
    [selected, growthModifiers, simulationModifiers],
  );

  // Resolve active portrait selection (E1 / E2 / Skin) with strict E2 unlock guard
  const resolvedPortrait = useMemo(() => {
    if (effectivePortraitMode === 'e1') {
      return {
        portraitId: selected.visual.portraitId,
        directUrl: selected.visual.portraitUrl,
        missingSlotLabel: undefined,
      };
    }
    if (effectivePortraitMode === 'e2') {
      const hasE2 = Boolean(selected.visual.portraitE2Id);
      return {
        portraitId: selected.visual.portraitE2Id,
        directUrl: undefined,
        missingSlotLabel: hasE2 ? undefined : '精二 (E2) 立绘槽位待导入',
      };
    }
    const skinId = effectivePortraitMode.replace('skin:', '');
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
  }, [selected, effectivePortraitMode]);

  const trustPct = Math.round((selectedGrowth.trust / MAX_TRUST) * 100);
  const trustBonusPct = ((selectedGrowth.trust / MAX_TRUST) * 6).toFixed(1);
  const levelProgressPct = Math.round((selectedGrowth.level / Math.max(1, levelCap)) * 100);
  const hasSimulationActive = simulationModifiers.length > 0;
  const talents = selected.talents ?? [];

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-gradient-to-b from-[#FFF9F0] to-[#F7E3CC] text-[#4A3728]">
      {/* Topbar */}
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
            <img
              src={UI_ICONS.operatorsBook}
              alt=""
              className="h-9 w-9 shrink-0 object-contain drop-shadow-2xs"
              draggable={false}
            />
            <div>
              <h1 className="text-lg font-black text-[#4A3728]">干员档案列表</h1>
              <p className="text-[11px] font-medium text-[#8C6D56]">
                甜品师战斗面板、精英晋升、信赖培养与专属模组管理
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
                  setActiveModal('gm');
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
                setActiveModal('warehouse');
              }}
              title="打开仓库查看所有已持有材料与货币"
            >
              <Backpack className="h-4 w-4" />
              <span>背包仓库</span>
            </TrickcalBiscuitButton>
            <span className="rounded-full border-2 border-[#553328] bg-[#FFFDF9] px-3 py-1 text-xs font-black text-[#6B4F3B] shadow-[0_2px_0_rgba(85,51,40,0.18)]">
              共收录 {catalog.length} 位甜品师
            </span>
          </>
        }
      />

      {/* Main Content */}
      <main className="mx-auto flex w-full max-w-[94rem] flex-1 gap-3.5 overflow-hidden px-4 pt-4 pb-3.5">
        {/* Left Operator Cards List (with Abstract Class Badge + Trickcal Q-Avatar) */}
        <section className="dessert-scroll-subtle flex w-62 shrink-0 flex-col gap-2 overflow-y-auto px-0.5 pt-0.5 pr-1.5 pb-2">
          <label className="sticky top-0 z-10 flex shrink-0 items-center gap-2 rounded-2xl border-2 border-[#553328] bg-[#FFFDF9] px-2.5 py-1.5 text-[11px] font-black text-[#553328] shadow-[0_3px_0_rgba(85,51,40,0.16)]">
            <span className="shrink-0">排序</span>
            <select
              value={sort}
              onChange={(event) => {
                setSelectedId(selected.id);
                setSort(event.target.value as OperatorSort);
              }}
              className="min-w-0 flex-1 cursor-pointer rounded-xl bg-[#FFF3E4] px-1.5 py-1.5 text-[#553328]"
            >
              {Object.entries(SORT_OPTIONS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          {filteredOperators.map((op) => {
            const active = op.id === selected.id;
            const opOwned = Boolean(saveData.ownedOperators[op.id]);
            const opGrowth = saveData.operatorGrowth[op.id];
            const opRarity = getOperatorRarity(op);
            const opArchetype = op.archetypeId ? getArchetype(op.archetypeId) : undefined;
            const opMaxSkills = getMaxSkillSlotsForOperator(op);
            const unlockedSlots =
              opOwned && opGrowth ? getUnlockedSkillCount(opGrowth.elite, opMaxSkills, op) : 1;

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
                  setShowPotentialPopover(false);
                }}
                className={`dessert-btn-jelly group flex cursor-pointer items-center gap-2.5 rounded-2xl border-2 p-2.5 text-left transition ${
                  active
                    ? 'border-[#553328] bg-[#FFFDF9] shadow-[0_4px_0_#D97706]'
                    : 'border-[#8D6853]/70 bg-[#FFFBF5]/90 shadow-[0_2px_0_rgba(85,51,40,0.12)] hover:border-[#553328] hover:bg-[#FFFDF9]'
                } ${!opOwned ? 'opacity-80' : ''}`}
              >
                <div className="relative shrink-0">
                  <OperatorAvatar
                    visual={op.visual}
                    name={op.name}
                    size={58}
                    className={`drop-shadow-[0_4px_8px_rgba(92,61,46,0.16)] transition-transform duration-200 group-hover:scale-105 ${
                      !opOwned ? 'grayscale-[35%]' : ''
                    }`}
                  />
                  {/* Quick Visual Class Emblem on Avatar Bottom-Left */}
                  <span
                    className="absolute -bottom-1 -left-1 flex h-6 w-6 items-center justify-center rounded-lg border-[1.5px] border-[#553328]/75 bg-[#FFFDF9] p-0.5 shadow-2xs"
                    title={ROLE_SHORT_LABELS[op.role]}
                  >
                    <img
                      src={getRoleBadgeIcon(op.role)}
                      alt={ROLE_SHORT_LABELS[op.role]}
                      className="h-full w-full object-contain"
                      draggable={false}
                    />
                  </span>
                  {!opOwned && (
                    <span className="absolute -top-1 -right-1 flex h-4.5 w-4.5 items-center justify-center rounded-full border border-white bg-[#64748B] text-white shadow-2xs">
                      <Lock className="h-2.5 w-2.5" />
                    </span>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="truncate text-[13px] font-black text-[#4A3728]">{op.name}</span>
                    <span className="tabular-nums shrink-0 rounded-full border border-[#553328]/35 bg-[#FEF08A] px-1.5 py-0.2 text-[10px] font-black text-[#553328]">
                      {op.cost}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-1 truncate text-[10px] font-bold text-[#9A5B25]">
                    <img
                      src={getRoleBadgeIcon(op.role)}
                      alt=""
                      className="h-3.5 w-3.5 shrink-0 object-contain"
                      draggable={false}
                    />
                    <span>{ROLE_SHORT_LABELS[op.role]}</span>
                    {opArchetype && (
                      <>
                        <span className="text-[#D6BFA8]">·</span>
                        <span className="truncate">{opArchetype.name}</span>
                      </>
                    )}
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[10px] font-semibold text-[#8C6D56]">
                    <span>
                      {opOwned && opGrowth ? `精${opGrowth.elite} Lv.${opGrowth.level}` : '尚未入队'}
                    </span>
                    <span className="tabular-nums text-[9px] text-[#B45309]">
                      {'★'.repeat(opRarity)} · {opOwned ? `${unlockedSlots}/${opMaxSkills} 技` : '待获取'}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </section>

        {/* Center Showcase: Trickcal 2.0 Stitched Journal Dossier + Standing Art */}
        <TrickcalJournalCard as="section" className="relative flex flex-1 overflow-hidden">
          <img
            src={UI_TRICKCAL_KIT.stickerSparkle}
            alt=""
            aria-hidden="true"
            draggable={false}
            className="pointer-events-none absolute top-3.5 right-76 z-10 h-9 w-auto select-none opacity-85 drop-shadow-2xs"
          />

          {/* Editorial Background Watermark & Standing Portrait Stage */}
          <div className="pointer-events-none absolute inset-y-0 right-0 z-0 flex w-[58%] items-end justify-center overflow-hidden pr-3 pb-1">
            <div className="pointer-events-none absolute top-14 right-8 select-none text-right text-6xl font-black tracking-[0.22em] text-[#5C3D2E]/[0.05] xl:text-7xl">
              {selected.codename}
            </div>
            <div className="absolute right-10 bottom-6 h-88 w-88 rounded-full bg-gradient-to-t from-[#FAD6A5]/50 via-[#FEF08A]/25 to-transparent blur-2xl" />
            <div className="relative flex h-[95%] w-full items-end justify-center">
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

          {/* Portrait Promotion / Skin Switcher (E2 locked until Elite 2!) */}
          <div className="absolute top-4 right-4 z-20 flex items-center gap-1 rounded-full border-2 border-[#553328] bg-[#FFFDF9]/94 p-1 shadow-[0_3px_0_rgba(85,51,40,0.2)] backdrop-blur-md">
            {(
              [
                { key: 'e1', label: '初始立绘', locked: false, hint: '查看干员初始立绘' },
                ...(eliteMax >= 2
                  ? [
                      {
                        key: 'e2' as PortraitSelection,
                        label: '精二 · 晋升',
                        locked: !canViewE2Portrait,
                        hint: canViewE2Portrait
                          ? '切换精英二阶立绘'
                          : '晋升至精英二阶后解锁精二立绘',
                      },
                    ]
                  : []),
                ...(selected.visual.skins?.map((skin) => ({
                  key: `skin:${skin.id}` as PortraitSelection,
                  label: skin.name,
                  locked: false,
                  hint: skin.name,
                })) ?? [
                  {
                    key: 'skin:reserved' as PortraitSelection,
                    label: '时装皮肤',
                    locked: true,
                    hint: '暂无已解锁时装皮肤',
                  },
                ]),
              ] as { key: PortraitSelection; label: string; locked: boolean; hint: string }[]
            ).map((item) => {
              const isSelected = effectivePortraitMode === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  disabled={item.locked}
                  onClick={() => {
                    if (item.locked) return;
                    soundManager.playUiClick();
                    setPortraitMode(item.key);
                  }}
                  title={item.hint}
                  className={`dessert-chip-pill flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-black transition ${
                    item.locked
                      ? 'cursor-not-allowed text-[#B8A18C] opacity-70'
                      : isSelected
                        ? 'cursor-pointer bg-gradient-to-b from-[#FDE047] to-[#F59E0B] text-[#451A03] ring-1 ring-[#553328]/45 shadow-2xs'
                        : 'cursor-pointer text-[#6B4F3B] hover:bg-[#FDEBD2]'
                  }`}
                >
                  {item.locked && <Lock className="h-3 w-3" />}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Interactive Live Q-Chibi Rig in Bottom-Right Corner of Standing Portrait */}
          {hasRigLoader(selected.visual.rigId) && (
            <div className="absolute right-3 bottom-2 z-20 flex flex-col items-center">
              <RigModelPreview
                key={selected.id}
                visual={selected.visual}
                name={selected.name}
                width={216}
                height={216}
                rigScale={1.24}
                interactive
              />
            </div>
          )}

          {/* Left Translucent Editorial Showcase Column */}
          <div
            className="dessert-scroll-subtle relative z-10 flex h-full w-[51%] max-w-[37rem] flex-col gap-3.5 overflow-y-auto pt-6 pr-8 pb-5 pl-6"
            style={{
              background:
                'linear-gradient(90deg, rgba(255, 252, 246, 0.96) 0%, rgba(255, 252, 246, 0.90) 62%, rgba(255, 252, 246, 0.48) 86%, rgba(255, 252, 246, 0) 100%)',
            }}
          >
            <img
              src={UI_TRICKCAL_KIT.washiPink}
              alt=""
              aria-hidden="true"
              draggable={false}
              className="pointer-events-none absolute top-1.5 left-5 z-20 h-6 w-auto -rotate-6 select-none opacity-90 drop-shadow-2xs"
            />
            {/* 1. Identity Header + Contextual Level/Promotion Interactive Entry beside Name */}
            <div className="border-b border-dashed border-[#DFC09C] pb-3.5">
              <div className="flex items-start gap-3">
                {/* Q-Chibi Avatar matching left roster card */}
                <div className="flex h-22 w-22 shrink-0 items-center justify-center rounded-[22px] bg-gradient-to-br from-[#FFF4E4]/95 to-[#FDEBD2]/80 shadow-inner">
                  <OperatorAvatar
                    visual={selected.visual}
                    name={selected.name}
                    size={74}
                    className="drop-shadow-[0_4px_8px_rgba(92,61,46,0.16)]"
                  />
                </div>

                {/* Operator Title & Name */}
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-0.5 text-[#D97706]">
                      {Array.from({ length: selectedRarity }, (_, idx) => (
                        <Star key={idx} className="h-3.5 w-3.5 fill-[#FACC15] text-[#D97706]" />
                      ))}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#FDEBD2] px-2 py-0.2 text-[10px] font-black text-[#9A5B25]">
                      <img
                        src={getRoleBadgeIcon(selected.role)}
                        alt=""
                        className="h-3.5 w-3.5 object-contain"
                        draggable={false}
                      />
                      {ROLE_FULL_LABELS[selected.role]}
                    </span>
                    <span className="rounded-full bg-[#FAF3E8] px-2 py-0.2 text-[10px] font-bold text-[#785A43]">
                      {selected.deployType === 'ground'
                        ? '近战位'
                        : selected.deployType === 'all'
                          ? '全地形'
                          : '远程位'}
                    </span>
                    {selected.damageType === 'arts' && (
                      <span className="rounded-full bg-[#EDE9FE] px-2 py-0.2 text-[10px] font-bold text-[#5B21B6]">
                        法术
                      </span>
                    )}
                    {selected.splashRadius && (
                      <span className="rounded-full bg-[#FCE7F3] px-2 py-0.2 text-[10px] font-bold text-[#9D174D]">
                        群体溅射
                      </span>
                    )}
                    {selected.prioritizeAir && (
                      <span className="rounded-full bg-[#E0F2FE] px-2 py-0.2 text-[10px] font-bold text-[#0369A1]">
                        优先对空
                      </span>
                    )}
                  </div>

                  {/* Name Row + Level / Promote Interactive Badge */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="truncate text-2xl font-black tracking-tight text-[#4A3728]">
                        {selected.name}
                      </h2>
                      <p className="truncate text-[11px] font-extrabold tracking-wider text-[#9A5B25]">
                        {selected.codename} · {selected.title}
                      </p>
                    </div>

                    {/* Interactive Level & Elite Promotion Entry right of Operator Name */}
                    {isOwned ? (
                      <button
                        type="button"
                        onClick={() => {
                          soundManager.playUiClick();
                          setActiveModal('level');
                        }}
                        title={
                          canPromoteNow
                            ? '已达当前阶段上限，点击进行精英突破'
                            : '点击打开干员升级与突破面板'
                        }
                        className={`trickcal-biscuit-btn group shrink-0 cursor-pointer rounded-2xl px-3 py-1.5 text-left ${
                          canPromoteNow ? 'trickcal-biscuit-caramel' : 'trickcal-biscuit-cream'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[10px] font-black text-[#854D0E]">
                          <span className="inline-flex items-center gap-0.5">
                            <Crown className="h-3 w-3 text-[#D97706]" />
                            精{selectedGrowth.elite}
                          </span>
                          <span
                            className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.2 text-[9px] ${
                              canPromoteNow
                                ? hasPromoBadge
                                  ? 'bg-[#B45309] text-white'
                                  : 'bg-[#FFFDF9] text-[#9A5B25]'
                                : 'bg-[#FEF3C7] text-[#92400E]'
                            }`}
                          >
                            {canPromoteNow
                              ? `可突破精${selectedGrowth.elite + 1}`
                              : atLevelCap && selectedGrowth.elite >= eliteMax
                                ? '满级'
                                : '升级'}
                            {!(atLevelCap && selectedGrowth.elite >= eliteMax) && (
                              <ArrowUpRight className="h-2.5 w-2.5" />
                            )}
                          </span>
                        </div>
                        <div className="tabular-nums mt-0.5 flex items-baseline gap-1">
                          <span className="text-[10px] font-black text-[#9A5B25]">LV.</span>
                          <span className="text-xl leading-none font-black text-[#4A3728]">
                            {selectedGrowth.level}
                          </span>
                          <span className="text-[10px] font-bold text-[#8C6D56]">/{levelCap}</span>
                        </div>
                        <div className="mt-1 h-1 w-22 overflow-hidden rounded-full bg-[#F3E1CC]">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#F59E0B] to-[#D97706]"
                            style={{ width: `${levelProgressPct}%` }}
                          />
                        </div>
                      </button>
                    ) : (
                      <div className="flex shrink-0 items-center gap-1 rounded-full bg-[#F3EDE5] px-3 py-1.5 text-[10px] font-bold text-[#6B4F3B]">
                        <Lock className="h-3 w-3" />
                        <span>未入队</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Branch Trait & Compact Range Strip */}
              <div className="mt-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1 rounded-2xl bg-[#FFF6E9]/85 px-3 py-1.5 text-[11px] font-medium text-[#6B4F3B]">
                  <span className="mr-1.5 font-black text-[#9A5B25]">
                    {archetype?.name ?? ROLE_SHORT_LABELS[selected.role]}特性：
                  </span>
                  <span>
                    {archetype?.traitDescription ?? '甜品小队常规作战单位。'}
                    {selected.onHitBuff ? `（普攻附加${selected.onHitBuff.label}）` : ''}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5" title="攻击范围">
                  <Crosshair className="h-3 w-3 text-[#D97706]" />
                  <AttackRangeGrid range={selectedRange} />
                </div>
              </div>

              {/* Talents Display Strip (1 Talent at E1 for 1★/2★, 2 Talents E0+E2 for 3★) */}
              {talents.length > 0 && (
                <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {talents.map((talent, tIdx) => {
                    const unlocked = isOwned && selectedGrowth.elite >= talent.unlockElite;
                    return (
                      <div
                        key={talent.id}
                        className={`rounded-2xl px-3 py-2 text-[10px] transition ${
                          unlocked
                            ? 'bg-[#FEF9C3]/65 text-[#5C3D2E]'
                            : 'bg-[#F7EFE4]/70 text-[#8C6D56]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 font-black">
                          <span className="inline-flex items-center gap-1 text-[#9A5B25]">
                            <Sparkles className="h-3 w-3 text-[#D97706]" />
                            天赋 {tIdx + 1} · {talent.name}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.2 text-[9px] ${
                              unlocked
                                ? 'bg-[#D1FAE5] text-[#065F46]'
                                : 'inline-flex items-center gap-0.5 bg-[#EFE5D8] text-[#785A43]'
                            }`}
                          >
                            {!unlocked && <Lock className="h-2.5 w-2.5" />}
                            {unlocked
                              ? '已激活'
                              : talent.unlockElite === 0
                                ? '入队激活'
                                : `精${talent.unlockElite}解锁`}
                          </span>
                        </div>
                        <p className="mt-0.5 font-medium leading-snug">{talent.description}</p>
                      </div>
                    );
                  })}
                </div>
              )}

              {!isOwned && (
                <div className="mt-2 flex items-center gap-1.5 rounded-2xl bg-[#F3EDE5]/90 px-3 py-1.5 text-[11px] font-bold text-[#6B4F3B]">
                  <Lock className="h-3.5 w-3.5 text-[#8D6853]" />
                  <span>尚未入队：通关第一章主线 1-3 / 1-7 或前往风味招募获取后开启完整养成</span>
                </div>
              )}

              {growthFeedback && (
                <div className="mt-2 flex items-center justify-between rounded-2xl bg-[#FEF3C7]/90 px-3 py-1.5 text-[11px] font-black text-[#854D0E]">
                  <span>{growthFeedback}</span>
                  <button
                    type="button"
                    onClick={() => setGrowthFeedback(null)}
                    className="cursor-pointer text-[10px] underline"
                  >
                    收起
                  </button>
                </div>
              )}
            </div>

            {/* 2. Integrated Trust Gauge Bar (with Gift trigger) & Potential Pips */}
            <div className="flex flex-wrap items-stretch gap-2 border-b border-dashed border-[#DFC09C] pb-3.5">
              <div className="flex min-w-[14rem] flex-1 items-center gap-3 rounded-2xl bg-[#FFF1F2]/65 px-3.5 py-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="flex items-center gap-1 font-black text-[#9D174D]">
                      <Heart className="h-3.5 w-3.5 fill-[#FB7185] text-[#E11D48]" />
                      信赖值
                      <span className="tabular-nums text-[#4A3728]">
                        {selectedGrowth.trust}/{MAX_TRUST}
                      </span>
                    </span>
                    <span className="tabular-nums text-[10px] font-bold text-[#BE185D]">
                      攻防 +{trustBonusPct}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#FCE7F3]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#FB7185] to-[#EC4899] transition-all duration-300"
                      style={{ width: `${trustPct}%` }}
                    />
                  </div>
                </div>

                <TrickcalBiscuitButton
                  tone="berry"
                  size="xs"
                  pill
                  disabled={!isOwned}
                  onClick={() => {
                    soundManager.playUiClick();
                    setActiveModal('trust');
                  }}
                  title={isOwned ? '点击打开信赖赠礼面板' : '干员入队后开放赠礼'}
                  className="shrink-0"
                >
                  <Gift className="h-3.5 w-3.5" />
                  <span>赠礼</span>
                  {isOwned && ownedGiftTotal > 0 && (
                    <span className="tabular-nums rounded-full bg-[#E11D48] px-1.5 py-0.2 text-[9px] text-white">
                      {ownedGiftTotal}
                    </span>
                  )}
                </TrickcalBiscuitButton>
              </div>

              {/* Compact Potential Badge */}
              <div className="relative flex">
                <button
                  type="button"
                  onClick={() => {
                    soundManager.playUiClick();
                    setShowPotentialPopover((prev) => !prev);
                  }}
                  className="dessert-chip-pill flex cursor-pointer flex-col justify-center rounded-2xl bg-[#F5F3FF]/85 px-3.5 py-2 text-left transition hover:bg-[#EDE9FE]"
                  title="点击查看潜能提升明细"
                >
                  <div className="flex items-center gap-1 text-[10px] font-black text-[#5B21B6]">
                    <span>潜能</span>
                    <span className="tabular-nums">P{selectedGrowth.potential}</span>
                  </div>
                  <div className="mt-1 flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((pip) => (
                      <span
                        key={pip}
                        className={`h-2 w-2 rotate-45 rounded-[1px] ${
                          selectedGrowth.potential >= pip ? 'bg-[#7C3AED]' : 'bg-[#DDD6FE]'
                        }`}
                      />
                    ))}
                  </div>
                </button>

                {showPotentialPopover && (
                  <div className="animate-dessert-pop absolute top-full right-0 z-30 mt-1.5 w-48 rounded-2xl border-2 border-[#553328] bg-[#FFFDF9] p-3 text-[10px] shadow-[0_5px_0_rgba(85,51,40,0.2)]">
                    <div className="mb-1.5 font-black text-[#5B21B6]">
                      潜能阶段一览（当前 P{selectedGrowth.potential}）
                    </div>
                    <div className="space-y-1">
                      {POTENTIAL_PERKS.map((perk, idx) => {
                        const unlocked = selectedGrowth.potential >= idx + 1;
                        return (
                          <div
                            key={perk}
                            className={`rounded-md px-1.5 py-0.5 font-bold ${
                              unlocked
                                ? 'bg-[#EDE9FE] text-[#5B21B6]'
                                : 'text-[#8C6D56] opacity-70'
                            }`}
                          >
                            {perk}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* 3. Open Combat Attribute Ledger (Neutral at rest; highlights ONLY during Skill/Scenario simulation preview) */}
            <div className="py-1">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-xs font-black tracking-wide text-[#5C3D2E]">
                  <Shield className="h-3.5 w-3.5 text-[#D97706]" />
                  <span>作战属性</span>
                  {hasSimulationActive && (
                    <span className="rounded-full bg-[#ECFDF5] px-2 py-0.2 text-[9px] font-black text-[#059669]">
                      模拟加成预览中
                    </span>
                  )}
                </h3>

                <button
                  type="button"
                  onClick={() => {
                    soundManager.playUiClick();
                    setShowPipelinePanel((prev) => !prev);
                  }}
                  className={`dessert-chip-pill flex cursor-pointer items-center gap-1 rounded-full border-2 border-[#553328] px-2.5 py-0.5 text-[10px] font-black transition ${
                    showPipelinePanel
                      ? 'bg-gradient-to-b from-[#FEF08A] to-[#FCD34D] text-[#4A2A1B] shadow-[0_2px_0_rgba(85,51,40,0.2)]'
                      : 'bg-[#FFFDF9] text-[#553328] hover:bg-[#FFF3DF]'
                  }`}
                >
                  <SlidersHorizontal className="h-3 w-3" />
                  <span>管线试算 / 明细</span>
                  {showPipelinePanel ? (
                    <ChevronUp className="h-3 w-3" />
                  ) : (
                    <ChevronDown className="h-3 w-3" />
                  )}
                </button>
              </div>

              <div className="trickcal-stat-ledger grid grid-cols-4 overflow-hidden">
                {(
                  [
                    {
                      label: '生命上限',
                      rest: restingStats.maxHp.final,
                      cur: computedStats.maxHp.final,
                      polarity: 'higher-better',
                    },
                    {
                      label: selected.damageType === 'heal' ? '基础治疗' : '攻击力',
                      rest: restingStats.atk.final,
                      cur: computedStats.atk.final,
                      polarity: 'higher-better',
                    },
                    {
                      label: '物理防御',
                      rest: restingStats.def.final,
                      cur: computedStats.def.final,
                      polarity: 'higher-better',
                    },
                    {
                      label: '法术抗性',
                      rest: restingStats.res.final,
                      cur: computedStats.res.final,
                      suffix: '%',
                      polarity: 'higher-better',
                    },
                    {
                      label: '阻挡数',
                      rest: restingStats.blockCount.final,
                      cur: computedStats.blockCount.final,
                      polarity: 'higher-better',
                    },
                    {
                      label: '部署费用',
                      rest: restingStats.cost.final,
                      cur: computedStats.cost.final,
                      polarity: 'lower-better',
                    },
                    {
                      label: '攻击间隔',
                      rest: Number(restingStats.attackInterval.toFixed(2)),
                      cur: Number(computedStats.attackInterval.toFixed(2)),
                      suffix: 's',
                      polarity: 'lower-better',
                    },
                    {
                      label: '再部署时间',
                      rest: restingStats.redeployTime.final,
                      cur: computedStats.redeployTime.final,
                      suffix: 's',
                      polarity: 'lower-better',
                    },
                  ] as {
                    label: string;
                    rest: number;
                    cur: number;
                    suffix?: string;
                    polarity: 'higher-better' | 'lower-better';
                  }[]
                ).map((stat) => {
                  const tone = resolvePreviewTone(stat.rest, stat.cur, stat.polarity);
                  const suf = stat.suffix ?? '';
                  const delta = Number((stat.cur - stat.rest).toFixed(2));
                  return (
                    <div
                      key={stat.label}
                      className={`trickcal-stat-cell transition ${
                        tone === 'neutral' ? '' : `rounded-lg border ${getToneCardClass(tone)}`
                      }`}
                      style={
                        tone === 'neutral'
                          ? undefined
                          : {
                              backgroundColor:
                                tone === 'buff'
                                  ? 'rgba(236, 253, 245, 0.92)'
                                  : 'rgba(255, 241, 242, 0.92)',
                            }
                      }
                    >
                      <div className="text-[10px] font-bold text-[#8C6D56]">{stat.label}</div>
                      <div className="tabular-nums mt-0.5 flex items-baseline gap-1">
                        <span
                          className={`text-sm font-black ${
                            tone === 'neutral' ? 'text-[#4A3728]' : getToneTextClass(tone)
                          }`}
                        >
                          {stat.cur}
                          {suf}
                        </span>
                        {tone !== 'neutral' && delta !== 0 && (
                          <span
                            className={`text-[9px] font-black ${
                              tone === 'buff' ? 'text-[#059669]' : 'text-[#E11D48]'
                            }`}
                          >
                            ({delta > 0 ? `+${delta}` : delta}
                            {suf})
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {showPipelinePanel && (
                <div className="mt-2.5 space-y-2 border-b border-dashed border-[#DFC09C] pt-1 pb-3">
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                    <span className="text-[#8C6D56]">模拟环境：</span>
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewPresets((p) => ({ ...p, terrainSugarAtk: !p.terrainSugarAtk }))
                      }
                      className={`cursor-pointer rounded-full border-[1.5px] px-2.5 py-0.5 transition ${
                        previewPresets.terrainSugarAtk
                          ? 'border-[#059669] bg-[#D1FAE5] text-[#065F46]'
                          : 'border-[#8D6853]/65 bg-[#FFFDF9] text-[#6B4F3B] hover:border-[#553328]'
                      }`}
                    >
                      糖霜格 +20%攻
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewPresets((p) => ({
                          ...p,
                          talentFastRedeploy: !p.talentFastRedeploy,
                        }))
                      }
                      className={`cursor-pointer rounded-full border-[1.5px] px-2.5 py-0.5 transition ${
                        previewPresets.talentFastRedeploy
                          ? 'border-[#059669] bg-[#D1FAE5] text-[#065F46]'
                          : 'border-[#8D6853]/65 bg-[#FFFDF9] text-[#6B4F3B] hover:border-[#553328]'
                      }`}
                    >
                      天赋 -10%再部署
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewPresets((p) => ({ ...p, challengeAffix: !p.challengeAffix }))
                      }
                      className={`cursor-pointer rounded-full border-[1.5px] px-2.5 py-0.5 transition ${
                        previewPresets.challengeAffix
                          ? 'border-[#E11D48] bg-[#FFE4E6] text-[#BE123C]'
                          : 'border-[#8D6853]/65 bg-[#FFFDF9] text-[#6B4F3B] hover:border-[#553328]'
                      }`}
                    >
                      突袭负面词条
                    </button>
                  </div>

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
                    compact
                  />
                </div>
              )}
            </div>

            {/* 4. Rarity-Scoped Skills Section (1★=1, 2★=2, 3★=3) with Preview/Confirm Modal */}
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-xs font-black tracking-wide text-[#5C3D2E]">
                  <Swords className="h-3.5 w-3.5 text-[#D97706]" />
                  <span>战斗技能配置</span>
                </h3>
                <span className="text-[10px] font-bold text-[#8C6D56]">
                  已解锁 {isOwned ? unlockedSkillCount : 0}/{maxSkillSlotsForOp} 槽 · 出战可装配 {equippedSkillSlotsCap} 槽
                </span>
              </div>

              <div className="space-y-2">
                {Array.from({ length: maxSkillSlotsForOp }, (_, idx) => {
                  const skill = selectedSkills[idx];
                  const isSlotUnlocked =
                    isOwned && isSkillUnlockedForElite(selectedGrowth.elite, idx, selected);

                  if (!skill) {
                    const tierReached = isOwned && idx <= selectedGrowth.elite;
                    return (
                      <div
                        key={`placeholder-skill-${idx}`}
                        className="flex items-center justify-between gap-3 rounded-2xl border-2 border-dashed border-[#E2C7A8] bg-[#FFF9F0]/65 px-3.5 py-3 text-[#8C6D56]"
                      >
                        <div className="flex items-center gap-3">
                          <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl border border-[#DEC7AC] bg-[#FFFDF9] text-[10px] font-black text-[#A17C5E]">
                            {!tierReached && <Lock className="mb-0.5 h-3 w-3" />}
                            <span>S{idx + 1}</span>
                          </div>
                          <div>
                            <div className="text-xs font-black text-[#6B4F3B]">
                              技能 {idx + 1} 占位槽（待实装）
                            </div>
                            <div className="mt-0.5 text-[10px] font-semibold text-[#9A5B25]">
                              {tierReached
                                ? '当前精英阶段已解锁此槽位，新风味秘技筹备中'
                                : `需晋升至精英 ${idx} 阶解锁`}
                            </div>
                          </div>
                        </div>
                        <span className="shrink-0 rounded-full bg-[#FDEBD2]/80 px-2.5 py-0.5 text-[9px] font-black text-[#9A5B25]">
                          {idx === 1 ? '精一槽位' : '精二槽位'}
                        </span>
                      </div>
                    );
                  }

                  const isPreviewing = isSlotUnlocked && previewSkillIndex === idx;
                  const isEquipped =
                    isSlotUnlocked && selectedGrowth.equippedSkillIndices.includes(idx);
                  const skillRank = selectedGrowth.skillLevels[idx] ?? 1;
                  const masteryTier = selectedGrowth.masteries[idx] ?? 0;
                  const skillRange = getSkillRange(skill, selectedRange);

                  return (
                    <div
                      key={skill.id}
                      onClick={() => {
                        if (!isSlotUnlocked) return;
                        setPreviewSkillIndex((prev) => (prev === idx ? null : idx));
                      }}
                      className={`flex items-start gap-3 rounded-2xl border-2 p-3 backdrop-blur-[2px] transition ${
                        !isSlotUnlocked
                          ? 'border-dashed border-[#DEC3A4] bg-[#FBF4EB]/75 opacity-80'
                          : isPreviewing
                            ? 'cursor-pointer border-[#059669] bg-[#ECFDF5]/95 shadow-[0_3px_0_rgba(5,150,105,0.22)]'
                            : 'cursor-pointer border-[#8D6853]/55 bg-[#FFFDF9]/92 shadow-[0_2px_0_rgba(85,51,40,0.1)] hover:border-[#553328]'
                      }`}
                    >
                      <div className="relative shrink-0">
                        {skill.iconUrl ? (
                          <div
                            className={`h-15 w-15 overflow-hidden rounded-2xl shadow-sm ${
                              !isSlotUnlocked ? 'grayscale-[45%]' : ''
                            }`}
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
                            className="flex h-15 w-15 flex-col items-center justify-center rounded-2xl border-2 bg-[#FFF8EE] shadow-xs"
                            style={{ borderColor: skill.accentColor }}
                          >
                            <Sparkles className="h-5 w-5" style={{ color: skill.accentColor }} />
                            <span className="mt-0.5 text-[10px] font-black text-[#785A43]">
                              S{idx + 1}
                            </span>
                          </div>
                        )}
                        <span className="absolute -top-1 -left-1 rounded-full bg-[#553328] px-1.5 py-0.2 text-[9px] font-black text-white">
                          S{idx + 1}
                        </span>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="mb-1 flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-black text-[#4A3728]">{skill.name}</span>
                            {isSlotUnlocked ? (
                              <span className="rounded-full bg-[#FEF08A] px-2 py-0.2 text-[9px] font-black text-[#854D0E]">
                                Lv.{skillRank}
                                {masteryTier > 0 ? ` 专${masteryTier}` : ''}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#EFE5D8] px-2 py-0.2 text-[9px] font-black text-[#785A43]">
                                <Lock className="h-2.5 w-2.5" />
                                {!isOwned ? '入队后解锁' : `需精英 ${idx} 解锁`}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1 text-[10px] font-bold">
                            <span className="rounded-full bg-[#E0F2FE] px-2 py-0.2 text-[#0369A1]">
                              {SP_TYPE_LABELS[skill.spType]}
                            </span>
                            <span className="rounded-full bg-[#FCE7F3] px-2 py-0.2 text-[#9D174D]">
                              {skill.enhanceNextAttack ? '强化下次普攻' : TRIGGER_LABELS[skill.triggerType]}
                            </span>
                            <span className="tabular-nums rounded-full bg-[#FEF3C7] px-2 py-0.2 text-[#92400E]">
                              {skill.initSp}/{skill.maxSp} SP
                            </span>
                            {skill.triggerType === 'auto' && (skill.maxCharges ?? 1) > 1 && (
                              <span className="tabular-nums rounded-full bg-[#E0F2FE] px-2 py-0.2 text-[#0369A1]">
                                可充能 ×{skill.maxCharges}
                              </span>
                            )}
                            {(skill.isPermanent || skill.duration > 0) && (
                              <span className="tabular-nums rounded-full bg-[#ECFDF5] px-2 py-0.2 text-[#065F46]">
                                {skill.isPermanent ? '永续' : `${skill.duration}s`}
                              </span>
                            )}
                          </div>
                        </div>

                        <p className="text-[11px] font-medium leading-relaxed text-[#5C3D2E]">
                          {formatSkillDescription(skill)}
                        </p>
                        {skillRange && (
                          <div className="mt-2 flex items-center gap-2 text-[10px] font-bold text-[#6D28D9]">
                            <span>技能范围</span>
                            <AttackRangeGrid range={skillRange} skill />
                          </div>
                        )}

                        {isSlotUnlocked && (
                          <div
                            className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] font-extrabold"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => handleToggleEquipSkill(idx)}
                              className={`dessert-chip-pill cursor-pointer rounded-full border-2 px-3 py-0.5 font-black transition ${
                                isEquipped
                                  ? 'border-[#553328] bg-gradient-to-b from-[#D1FAE5] to-[#6EE7B7] text-[#064E3B] shadow-[0_2px_0_rgba(85,51,40,0.22)]'
                                  : 'border-[#553328]/75 bg-[#FFFDF9] text-[#553328] hover:border-[#553328] hover:bg-[#FFF4E4]'
                              }`}
                            >
                              {isEquipped ? '出战携带中 ✓' : '装配至出战槽'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                soundManager.playUiClick();
                                setUpgradeSkillIndex(idx);
                              }}
                              className={`dessert-chip-pill cursor-pointer rounded-full border-2 border-[#553328] px-3 py-0.5 font-black shadow-[0_2px_0_rgba(85,51,40,0.22)] transition ${
                                skillRank >= 7
                                  ? 'bg-gradient-to-b from-[#F5F3FF] to-[#DDD6FE] text-[#4C1D95] hover:brightness-105'
                                  : 'bg-gradient-to-b from-[#E0F2FE] to-[#BAE6FD] text-[#0C4A6E] hover:brightness-105'
                              }`}
                            >
                              {skillRank >= 7
                                ? masteryTier >= 3
                                  ? '专精已满 · 查看'
                                  : `专精强化 (${masteryTier}/3)`
                                : `技能升级 / 效果预览`}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 5. Character Voice Archive */}
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-xs font-black tracking-wide text-[#5C3D2E]">
                  <Mic className="h-3.5 w-3.5 text-[#FB7185]" />
                  <span>角色语音</span>
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    soundManager.playUiClick();
                    onToggleVoiceLanguage();
                  }}
                  className="dessert-chip-pill flex cursor-pointer items-center gap-1 rounded-full border-2 border-[#553328] bg-[#FFFDF9] px-2.5 py-0.5 text-[10px] font-black text-[#553328] shadow-[0_2px_0_rgba(85,51,40,0.16)] hover:bg-[#FFF3DF]"
                >
                  <img
                    src={UI_ICONS.voiceLang}
                    alt=""
                    className="h-3.5 w-3.5 object-contain"
                    draggable={false}
                  />
                  <span>{voiceLanguage === 'ja' ? '日本語' : '中文'}</span>
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {VO_SLOT_META.filter(({ slot }) =>
                  (slot !== 'skill2' || selected.skills.length >= 2) &&
                  (slot !== 'skill3' || selected.skills.length >= 3),
                ).map(({ slot, label }) => {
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
                      className={`dessert-chip-pill flex items-start justify-between gap-2 rounded-xl border px-2.5 py-2 text-left backdrop-blur-[2px] ${
                        !entry
                          ? 'cursor-not-allowed border-dashed border-[#DFC09C]/75 bg-[#FAF4EC]/50 opacity-55'
                          : isActive
                            ? 'cursor-pointer border-2 border-[#553328] bg-[#FFF1F2] shadow-[0_2px_0_#FB7185]'
                            : 'cursor-pointer border-[#DFC09C]/80 bg-[#FFFDF9]/85 hover:border-[#553328]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1 text-[10px] font-black text-[#5C3D2E]">
                          <span className="truncate">{label}</span>
                          <span
                            className={`shrink-0 rounded-full px-1.5 py-0.2 text-[8px] font-bold ${
                              hasLangAudio
                                ? 'bg-[#D1FAE5] text-[#065F46]'
                                : 'bg-[#FDEBD2]/90 text-[#9A5B25]'
                            }`}
                          >
                            {hasLangAudio ? (voiceLanguage === 'ja' ? '日' : '中') : entry ? '预留' : '空'}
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

            {/* 6. Bottom Operator Module Showcase (for Elite 2 capable operators) */}
            {eliteMax >= 2 && (
              <div className="border-t border-dashed border-[#DFC09C] pt-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 text-xs font-black tracking-wide text-[#5C3D2E]">
                    <Wrench className="h-3.5 w-3.5 text-[#7C3AED]" />
                    <span>干员专属模组</span>
                  </h3>
                  <span className="text-[10px] font-bold text-[#6D28D9]">
                    {selectedGrowth.elite === 2
                      ? `STAGE ${selectedGrowth.moduleLevel} / 3`
                      : '精英二阶后开启'}
                  </span>
                </div>

                <div className="flex items-center gap-3.5 rounded-2xl border-2 border-[#C4B5FD]/80 bg-gradient-to-r from-[#F5F3FF]/90 via-[#FFFDF9]/95 to-[#FEF3C7]/60 p-3">
                  <button
                    type="button"
                    disabled={!isOwned}
                    onClick={() => {
                      soundManager.playUiClick();
                      setActiveModal('module');
                    }}
                    title={isOwned ? '点击打开干员模组激活与升级界面' : '干员入队后开放模组'}
                    className="dessert-btn-jelly group relative flex h-24 w-28 shrink-0 cursor-pointer flex-col items-center justify-center rounded-2xl border-[2.5px] border-dashed border-[#553328] bg-[#FFFDF9] p-2 shadow-[0_3px_0_rgba(85,51,40,0.18)] hover:bg-[#FFF9F0] disabled:cursor-not-allowed disabled:opacity-55"
                  >
                    <img
                      src={
                        selectedGrowth.moduleLevel >= 1
                          ? UI_MATERIAL_ICONS['module-block-refined']
                          : UI_MATERIAL_ICONS['module-block']
                      }
                      alt={`${selected.name}模组展示图`}
                      className={`h-13 w-13 object-contain transition-transform duration-200 group-hover:scale-105 ${
                        selectedGrowth.elite < 2 ? 'opacity-45 grayscale' : ''
                      }`}
                      draggable={false}
                    />
                    <span className="mt-1 rounded-full border border-[#553328]/35 bg-[#EDE9FE] px-2 py-0.2 text-[9px] font-black text-[#4C1D95]">
                      模组展示图 · 点击
                    </span>
                  </button>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-black text-[#4A3728]">
                        {selectedModule?.name ?? `${selected.codename} 特制风味增幅模组`}
                      </span>
                      <span className="rounded-full bg-[#EDE9FE] px-2 py-0.2 text-[9px] font-black text-[#5B21B6]">
                        {selectedGrowth.elite < 2
                          ? '未解锁'
                          : selectedGrowth.moduleLevel === 0
                            ? '待激活'
                            : `Lv.${selectedGrowth.moduleLevel}`}
                      </span>
                    </div>
                    <p className="text-[11px] font-medium leading-relaxed text-[#6B4F3B]">
                      {selectedGrowth.elite < 2
                        ? '晋升精英二阶后可激活专属模组。'
                        : selectedModule
                          ? selectedModule.summary
                          : selectedGrowth.moduleLevel === 0
                            ? '点击左侧激活模组。每级提供攻击 +2.5% 和防御 +2.5%。'
                            : `当前加成：攻击和防御各 +${(selectedGrowth.moduleLevel * 2.5).toFixed(1)}%。`}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </TrickcalJournalCard>

        {/* Far-Right Simplified Abstract Class Filter Rail (Glazed Macaron Medallions) */}
        <aside className="flex w-19 shrink-0 flex-col items-center gap-2 rounded-[28px] border-[2.5px] border-[#553328] bg-gradient-to-b from-[#FFFDF8]/96 to-[#FDEBD2]/94 px-2 py-3 shadow-[0_4px_0_rgba(85,51,40,0.2)] backdrop-blur-md">
          <div className="pb-0.5 text-center text-[10px] font-black tracking-wider text-[#553328]">
            职业
          </div>
          <button
            type="button"
            onClick={() => {
              soundManager.playUiClick();
              setRoleFilter('all');
            }}
            title={`全部职业 (${catalog.length})`}
            aria-label={`全部职业 (${catalog.length})`}
            className={`trickcal-macaron-btn group relative flex h-12 w-12 cursor-pointer items-center justify-center rounded-full p-1.5 ${
              roleFilter === 'all'
                ? 'bg-gradient-to-b from-[#FEF08A] to-[#F59E0B] ring-3 ring-[#FDE047]/65'
                : 'bg-gradient-to-b from-[#FFFDF9] to-[#FCEBD2] hover:to-[#FDE68A]'
            }`}
          >
            <img
              src={UI_ROLE_ICONS.all}
              alt="全部职业"
              className="h-full w-full object-contain drop-shadow-2xs transition-transform duration-200 group-hover:scale-110"
              draggable={false}
            />
            <span className="tabular-nums absolute -top-1 -right-1 flex h-4.5 min-w-4.5 items-center justify-center rounded-full border-[1.5px] border-[#553328] bg-[#F59E0B] px-1 text-[9px] font-black text-[#FFFDF9] shadow-2xs">
              {catalog.length}
            </span>
          </button>

          <div className="h-px w-9 border-b border-dashed border-[#8D6853]/60" />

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
                className={`trickcal-macaron-btn group relative flex h-12 w-12 cursor-pointer items-center justify-center rounded-full p-1.5 ${
                  active
                    ? `${ROLE_ACTIVE_RING[role]} ring-3`
                    : 'bg-gradient-to-b from-[#FFFDF9] to-[#FCEBD2] hover:to-[#FDE68A]'
                }`}
              >
                <img
                  src={getRoleBadgeIcon(role)}
                  alt={ROLE_SHORT_LABELS[role]}
                  className="h-full w-full object-contain drop-shadow-2xs transition-transform duration-200 group-hover:scale-110"
                  draggable={false}
                />
                <span className="sr-only">{ROLE_SHORT_LABELS[role]}</span>
              </button>
            );
          })}
        </aside>
      </main>

      {/* Modals */}
      <OperatorLevelModal
        isOpen={activeModal === 'level'}
        onClose={() => setActiveModal(null)}
        operator={selected}
        growth={selectedGrowth}
        saveData={saveData}
        onApplySave={applySaveUpdate}
        onOpenWarehouse={() => setActiveModal('warehouse')}
      />

      <OperatorTrustModal
        isOpen={activeModal === 'trust'}
        onClose={() => setActiveModal(null)}
        operator={selected}
        growth={selectedGrowth}
        saveData={saveData}
        onApplySave={applySaveUpdate}
      />

      <OperatorModuleModal
        isOpen={activeModal === 'module'}
        onClose={() => setActiveModal(null)}
        operator={selected}
        growth={selectedGrowth}
        saveData={saveData}
        onApplySave={applySaveUpdate}
      />

      {upgradeSkillIndex !== null && (
        <OperatorSkillUpgradeModal
          isOpen
          onClose={() => setUpgradeSkillIndex(null)}
          operator={selected}
          growth={selectedGrowth}
          skillIndex={upgradeSkillIndex}
          saveData={saveData}
          onApplySave={applySaveUpdate}
          onOpenWarehouse={() => {
            setUpgradeSkillIndex(null);
            setActiveModal('warehouse');
          }}
        />
      )}

      <WarehouseModal
        isOpen={activeModal === 'warehouse'}
        onClose={() => setActiveModal(null)}
        saveData={saveData}
      />

      {ENABLE_DEV_GM && (
        <GmDebugModal
          isOpen={activeModal === 'gm'}
          onClose={() => setActiveModal(null)}
          saveData={saveData}
          onUpdateSave={applySaveUpdate}
          operatorCatalog={catalog}
        />
      )}
    </div>
  );
}
