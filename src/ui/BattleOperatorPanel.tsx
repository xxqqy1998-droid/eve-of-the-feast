import { useState } from 'react';
import { Clock, Heart, Shield, Sparkles, Sword, Undo2, X, Zap } from 'lucide-react';
import { getRoleBadgeIcon, UI_MATERIAL_ICONS } from '../assets/uiAssets';
import { getElementalInjuryRule } from '../core/ElementalInjury';
import { getSkillRange } from '../core/gridUtils';
import type { TerrainTraitMeta } from '../core/TerrainAndDevices';
import type { BattleSquadMember, DeployCardState, OperatorInstance, SkillInstance } from '../core/types';
import { DIRECTION_LABELS, ROLE_SHORT_LABELS } from '../data/labels';
import { formatKeyCodeLabel, type BattleKeybindings } from '../data/keybindings';
import { getActiveModuleStages, getModuleSourceLabel, resolveActiveModule } from '../data/operatorModules';
import { getUnlockedTalents } from '../data/progression';
import { formatSkillDescription } from '../data/skillDescription';
import type { OperatorDef, SkillDef } from '../data/types';
import { OperatorPortrait } from './OperatorPortrait';
import { StatBreakdownList } from './StatPipelineDisplay';
import { getToneTextClass } from './statFormatters';

interface BattleOperatorPanelProps {
  card: DeployCardState;
  member?: BattleSquadMember;
  deployed?: OperatorInstance;
  blockedCount: number;
  drawerOnLeft: boolean;
  deploymentStatus: string | null;
  terrain?: TerrainTraitMeta;
  keybindings: BattleKeybindings;
  onClose: () => void;
  onRetreat: () => void;
  onInspectTerrain: () => void;
  onPreviewSkill: (skillId: string, showing: boolean) => void;
}

function SkillCard({
  skill, live, rank, hotkey, rangePreview,
}: {
  skill: SkillDef;
  live?: SkillInstance;
  rank?: { level: number; mastery: number };
  hotkey?: string;
  rangePreview?: (showing: boolean) => void;
}) {
  const isAuto = skill.triggerType === 'auto';
  const isActive = Boolean(live?.isActive);
  const cap = live?.maxCharges ?? 1;
  const stored = live
    ? Math.min(cap, Math.max(live.charges, live.sp >= skill.maxSp ? 1 : 0))
    : 0;
  const ready = Boolean(live && !isActive && stored > 0);
  const charge = live ? `${Math.floor(live.sp)}/${skill.maxSp} SP` : '';
  let status = `初始 ${skill.initSp}/${skill.maxSp} SP`;
  let progress = 0;
  if (live) {
    if (isActive) {
      status = skill.isPermanent ? '永续生效' : `生效 ${live.activeRemaining.toFixed(1)}s`;
      progress = skill.isPermanent ? 100 : (live.activeRemaining / Math.max(1, skill.duration)) * 100;
    } else if (isAuto && stored >= cap) {
      status = `已就绪 · ${skill.enhanceNextAttack ? '待普攻' : '待目标'}`;
      progress = 100;
    } else {
      status = ready && !isAuto ? 'SP 就绪' : charge;
      progress = skill.maxSp > 0 ? (live.sp / skill.maxSp) * 100 : 0;
    }
  }
  return (
    <div className={`rounded-2xl border-2 p-2.5 backdrop-blur-xs ${
      isActive ? 'border-[#FB7185]/80 bg-[#FFF1F2]/92'
        : ready ? 'border-[#D97706]/85 bg-[#FEF9C3]/94' : 'border-[#EEDCC5]/90 bg-[#FFFDF9]/94'
    }`}>
      <div className="flex items-start gap-2">
        {skill.iconUrl ? (
          <img src={skill.iconUrl} alt="" draggable={false} className="size-8 shrink-0 rounded-lg object-cover shadow-sm" />
        ) : (
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#FDEBD2] text-[#B45309]">
            <Sparkles aria-hidden="true" className="size-4" />
          </span>
        )}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1 text-xs font-black text-[#4A3728]">
            <span>{skill.name}</span>
            {hotkey && !isAuto && (
              <kbd className="rounded bg-[#4A3728]/85 px-1 text-[9px] text-[#FEF08A]">{hotkey}</kbd>
            )}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] font-extrabold leading-tight">
            <span className="rounded bg-[#FEF3C7] px-1 text-[#92400E]" title="技能等级">Lv.{rank?.level ?? 1}</span>
            {Boolean(rank?.mastery) && (
              <span className="inline-flex items-center gap-0.5 rounded bg-[#F3E8FF] px-1 text-[#6B21A8]">
                <img src={UI_MATERIAL_ICONS['skill-book-mastery']} alt="" className="size-3 object-contain" />
                专精 {rank?.mastery}
              </span>
            )}
            {live && isAuto && cap > 1 && <span className="text-[#0369A1]">蓄 {stored}/{cap}</span>}
            <span className={isActive ? 'text-[#BE123C]' : 'text-[#785A43]'}>{status}</span>
          </div>
        </div>
      </div>
      <p className="mt-1.5 text-[11px] leading-snug text-[#6B4F3B]">{formatSkillDescription(skill)}</p>
      {rangePreview && (
        <button
          type="button"
          className="mt-1.5 cursor-help rounded-lg border border-[#A78BFA] bg-[#F5F3FF] px-2 py-0.5 text-[10px] font-black text-[#6D28D9] hover:bg-[#7C3AED] hover:text-white focus-visible:bg-[#7C3AED] focus-visible:text-white"
          onPointerEnter={(event) => { if (event.pointerType !== 'touch') rangePreview(true); }}
          onPointerLeave={() => rangePreview(false)}
          onFocus={() => rangePreview(true)}
          onBlur={() => rangePreview(false)}
        >
          查看技能范围
        </button>
      )}
      {live && (
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#E8D5C0]">
          <div
            className={`h-full rounded-full transition-all ${isActive ? 'bg-[#FB7185]' : ready ? 'bg-[#D97706]' : 'bg-[#60A5FA]'}`}
            style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
          />
        </div>
      )}
    </div>
  );
}

function LoadoutBadges({ operator, member }: { operator: OperatorDef; member?: BattleSquadMember }) {
  const { elite = 0, level = 1, moduleLevel = 0, moduleId } = member?.overrides ?? {};
  const module = elite === 2 ? resolveActiveModule(operator.id, { moduleLevel, moduleId }) : undefined;
  const hasModule = elite === 2 && moduleLevel > 0;
  const moduleName = hasModule ? getModuleSourceLabel(module) : '未装配模组';
  const eliteLabel = elite === 0 ? '未精英化' : `精英 ${elite === 1 ? 'Ⅰ' : 'Ⅱ'}`;

  return (
    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] font-extrabold">
      <span className="inline-flex items-center gap-1 rounded-full border border-[#E6CDB2] bg-[#FFFDF9]/92 px-2 py-0.5 text-[#785A43]">
        {elite > 0 && (
          <img src={UI_MATERIAL_ICONS[`elite-badge-${elite}`]} alt="" className="size-4 object-contain" />
        )}
        {eliteLabel}
      </span>
      <span className="rounded-full bg-[#4A3728] px-2 py-0.5 text-[#FEF3C7]" title="干员等级">Lv.{level}</span>
      <span
        className={`inline-flex min-w-0 max-w-full items-center gap-1 rounded-full border px-2 py-0.5 ${
          hasModule ? 'border-[#A5B4FC] bg-[#EEF2FF] text-[#3730A3]' : 'border-[#E6CDB2] bg-[#FFFDF9]/80 text-[#785A43]'
        }`}
        title={module ? `${module.name} · ${module.code} · 阶段 ${moduleLevel}` : moduleName}
      >
        <img src={UI_MATERIAL_ICONS[hasModule ? 'module-block-refined' : 'module-block']} alt="" className="size-4 shrink-0 object-contain" />
        <span className="truncate">{moduleName}</span>
        {hasModule && <span className="shrink-0">{['', 'Ⅰ', 'Ⅱ', 'Ⅲ'][moduleLevel] ?? moduleLevel}</span>}
      </span>
    </div>
  );
}

function ActiveTalents({ operator, member }: { operator: OperatorDef; member?: BattleSquadMember }) {
  const { elite = 2, moduleLevel = 0, moduleId } = member?.overrides ?? {};
  const talents = getUnlockedTalents(operator, elite);
  if (!talents.length) return null;

  const module = elite === 2 ? resolveActiveModule(operator.id, { moduleLevel, moduleId }) : undefined;
  const boosts = module ? getActiveModuleStages(module, moduleLevel).flatMap((stage) =>
    stage.talentBoost ? [stage.talentBoost] : [],
  ) : [];

  return (
    <section aria-label="已激活天赋" className="rounded-2xl border border-[#EEDCC5] bg-[#FFFDF9]/90 px-2.5 py-1.5">
      <div className="flex items-center gap-1 text-[10px] font-black text-[#785A43]">
        <Sparkles aria-hidden="true" className="size-3 text-[#D97706]" /> 已激活天赋
      </div>
      {talents.map((talent) => (
        <details key={talent.id} className="mt-1 rounded-lg bg-[#FEF3C7]/80 px-2 py-1 text-[11px] text-[#785A43]">
          <summary className="cursor-pointer font-black text-[#92400E]">{talent.name}</summary>
          <p className="mt-1 leading-snug">{talent.description}</p>
          {boosts.filter((boost) => boost.talentId === talent.id).map((boost) => (
            <p key={boost.description} className="mt-1 leading-snug text-[#4338CA]">模组强化 · {boost.description}</p>
          ))}
        </details>
      ))}
    </section>
  );
}

export function BattleOperatorPanel({
  card, member, deployed, blockedCount, drawerOnLeft, deploymentStatus, terrain,
  keybindings, onClose, onRetreat, onInspectTerrain, onPreviewSkill,
}: BattleOperatorPanelProps) {
  const [showStats, setShowStats] = useState(false);
  const { def } = card;
  const cs = deployed?.computedStats ?? card.staticStats;
  const maxHp = deployed?.maxHp ?? cs.maxHp.final;
  const hp = deployed?.hp ?? maxHp;
  const shield = deployed?.shield ?? def.initialShield ?? 0;
  const hpPct = maxHp > 0 ? Math.min(100, Math.max(0, (hp / maxHp) * 100)) : 0;
  const refund = Math.floor(card.effectiveCost * cs.retreatRefundRate.final);
  const retreatKey = formatKeyCodeLabel(keybindings.retreat);
  const facts = [
    { icon: Sword, label: '攻击', detail: cs.atk },
    { icon: Shield, label: '防御', detail: cs.def },
    { icon: Sparkles, label: '法抗', detail: cs.res, unit: '%' },
    { icon: Zap, label: '攻速', detail: cs.aspd },
    { icon: Clock, label: '再部署', detail: cs.redeployTime, unit: 's' },
  ];

  return (
    <aside
      aria-label={`${def.name}战斗信息`}
      className={`animate-dessert-pop pointer-events-auto absolute inset-y-2 z-35 w-[31rem] max-w-[min(calc(100%_-_1rem),23rem)] overflow-hidden rounded-3xl border-3 border-[#E59856]/85 bg-gradient-to-br from-[#FFFAF4]/80 via-[#FCE8CC]/66 to-[#F6D0A2]/58 shadow-[0_18px_48px_rgba(74,55,40,0.25)] backdrop-blur-[6px] sm:inset-y-3 sm:max-w-[46vw] ${drawerOnLeft ? 'left-2 sm:left-3' : 'right-2 sm:right-3'}`}
    >
      <div className={`pointer-events-none absolute top-40 bottom-0 flex w-[82%] items-end justify-center overflow-hidden ${drawerOnLeft ? '-left-2' : '-right-2'}`}>
        <div className="absolute bottom-0 h-3/4 w-3/4 rounded-full bg-[#FAD6A5]/55 blur-2xl" />
        <OperatorPortrait
          visual={def.visual}
          name={def.name}
          className="relative max-h-full max-w-full object-contain object-bottom drop-shadow-[0_14px_26px_rgba(74,55,40,0.24)]"
          fallbackSize={154}
        />
      </div>

      <div className="dessert-scroll-subtle relative flex h-full flex-col gap-2.5 overflow-y-auto px-3 py-3 sm:px-4">
        <header className="relative pr-9">
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭干员信息"
            title={deployed || deploymentStatus
              ? `关闭信息看板 (${formatKeyCodeLabel(keybindings.cancel)})`
              : '收起信息，继续选择部署地块'}
            className="absolute top-0 right-0 grid size-8 cursor-pointer place-items-center rounded-full border-2 border-[#E6CDB2] bg-[#FFFDF9]/94 text-[#785A43] hover:border-[#E59856]"
          >
            <X className="size-4" />
          </button>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] font-extrabold text-[#785A43]">
            <span className="inline-flex items-center gap-1 rounded-full border border-[#E6CDB2] bg-[#FFFDF9]/88 px-2 py-0.5">
              <img src={getRoleBadgeIcon(def.role)} alt="" className="size-3.5 object-contain" />
              {ROLE_SHORT_LABELS[def.role]}
            </span>
            {deployed ? (
              <span>朝向 {DIRECTION_LABELS[deployed.direction]} · 部署 #{deployed.deployOrder}</span>
            ) : (
              <span className={deploymentStatus ? 'text-[#9F1239]' : 'text-[#065F46]'}>
                {deploymentStatus ?? '点击地块部署'} · {card.effectiveCost} 费用
              </span>
            )}
          </div>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-1.5">
            <h2 className="text-xl font-black leading-tight text-[#4A3728]">{def.name}</h2>
            {deployed && (
              <button
                type="button"
                onClick={onRetreat}
                title={`撤退返还 ${refund} 费用 · 再部署 ${cs.redeployTime.final}s`}
                className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#FDA4AF] bg-[#FFF1F2]/92 px-2 py-1 text-[10px] font-black text-[#BE123C] hover:bg-[#FFE4E6]"
              >
                <Undo2 className="size-3.5" />
                撤退 +{refund} ({retreatKey})
              </button>
            )}
          </div>
          <LoadoutBadges operator={def} member={member} />
        </header>

        <div className="rounded-2xl border border-[#EEDCC5] bg-[#FFFDF9]/88 px-3 py-2 shadow-2xs">
          <div className="mb-1 flex items-center justify-between gap-1 text-[11px] font-bold text-[#6B4F3B]">
            <span className="inline-flex flex-wrap items-center gap-1">
              <Heart aria-hidden="true" className="size-3.5 text-[#059669]" />
              <span>生命 <strong className={getToneTextClass(cs.maxHp.tone)}>{hp}</strong>{deployed && `/${maxHp}`}</span>
              {shield > 0 && <span className="rounded bg-[#F1F5F9] px-1 text-[#475569]">盾 {shield}</span>}
            </span>
            <span>阻挡 <strong className={getToneTextClass(cs.blockCount.tone)}>{deployed && `${blockedCount}/`}{cs.blockCount.final}</strong></span>
          </div>
          <div className="mb-1.5 h-1.5 overflow-hidden rounded-full bg-[#F3E1CC]">
            <div className={`h-full rounded-full transition-all ${hpPct <= 35 ? 'bg-[#E11D48]' : 'bg-[#10B981]'}`} style={{ width: `${hpPct}%` }} />
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] font-bold text-[#6B4F3B]">
            {facts.map(({ icon: Icon, label, detail, unit }) => (
              <span key={label} className="inline-flex items-center gap-0.5 whitespace-nowrap">
                <Icon aria-hidden="true" className="size-3 text-[#9A5B25]" />
                {label} <strong className={getToneTextClass(detail.tone)}>{detail.final}{unit}</strong>
              </span>
            ))}
            <button
              type="button"
              aria-expanded={showStats}
              onClick={() => setShowStats(!showStats)}
              className="ml-auto cursor-pointer rounded-md border border-[#E6CDB2] px-1.5 py-0.5 font-black text-[#9A5B25] hover:border-[#F59E0B] hover:bg-[#FEF3C7]"
            >
              {showStats ? '收起明细' : '加成明细'}
            </button>
          </div>
        </div>

        <ActiveTalents operator={def} member={member} />

        {showStats && (
          <div className={`dessert-scroll-subtle max-h-32 min-h-16 w-[65%] shrink-0 overflow-y-auto rounded-2xl border border-[#EEDCC5] bg-[#FFFDF9]/94 p-1.5 ${drawerOnLeft ? 'ml-auto' : ''}`}>
            <StatBreakdownList compact details={[cs.maxHp, cs.atk, cs.def, cs.res, cs.aspd, cs.blockCount, cs.redeployTime, cs.retreatRefundRate]} />
          </div>
        )}

        {(() => {
          const elementalGauges = deployed
            ? Object.values(deployed.elementalGauges).filter((g) => Boolean(g && (g.buildup > 0 || g.burstRemaining > 0)))
            : [];
          if (!terrain && !deployed?.buffs.length && elementalGauges.length === 0) return null;
          return (
            <div className={`flex w-[70%] flex-wrap gap-1 ${drawerOnLeft ? 'ml-auto justify-end' : ''}`}>
              {terrain && (
                <button
                  type="button"
                  className={`cursor-pointer rounded-full border px-2 py-0.5 text-[10px] font-black hover:brightness-95 ${terrain.uiBadgeClass}`}
                  onClick={onInspectTerrain}
                >
                  地形 · {terrain.label}
                </button>
              )}
              {elementalGauges.map((gauge) => {
                if (!gauge) return null;
                const rule = getElementalInjuryRule(gauge.type);
                const isBurst = gauge.burstRemaining > 0;
                return (
                  <span
                    key={`elem-${gauge.type}`}
                    className="inline-flex items-center gap-1 rounded-full border bg-[#F0F9FF]/95 px-2 py-0.5 text-[10px] font-extrabold text-[#0369A1]"
                    style={{ borderColor: rule.color }}
                  >
                    <span className="size-1.5 rounded-full" style={{ backgroundColor: rule.color }} />
                    {isBurst
                      ? `${rule.burstLabel} ${gauge.burstRemaining.toFixed(1)}s`
                      : `${rule.label} ${Math.round(gauge.buildup)}/${gauge.threshold}`}
                  </span>
                );
              })}
              {deployed?.buffs.map((buff) => (
                <span key={buff.id} className="inline-flex items-center gap-1 rounded-full border bg-[#FFFDF9]/92 px-2 py-0.5 text-[10px] font-extrabold" style={{ borderColor: buff.color }}>
                  <span className="size-1.5 rounded-full" style={{ backgroundColor: buff.color }} />
                  {buff.label}{Number.isFinite(buff.remaining) ? ` ${buff.remaining.toFixed(1)}s` : ''}
                </span>
              ))}
            </div>
          );
        })()}

        <div className={`mt-auto w-2/3 min-w-[min(100%,11.5rem)] space-y-1.5 pt-1 ${drawerOnLeft ? 'ml-auto' : ''}`}>
          {card.equippedSkills.map((skill, index) => {
            const live = deployed?.skills[index];
            const hotkeyCode = index === 0 ? keybindings.skill1 : index === 1 ? keybindings.skill2 : null;
            return (
              <SkillCard
                key={skill.id}
                skill={live?.def ?? skill}
                live={live}
                rank={member?.skillRanks?.[skill.id]}
                hotkey={live && hotkeyCode ? formatKeyCodeLabel(hotkeyCode) : undefined}
                rangePreview={live && getSkillRange(live.def, def.range) ? (showing) => onPreviewSkill(skill.id, showing) : undefined}
              />
            );
          })}
        </div>
      </div>
    </aside>
  );
}
