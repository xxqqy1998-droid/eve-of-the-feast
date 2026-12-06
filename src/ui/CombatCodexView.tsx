import { useState, type ReactNode } from 'react';
import { ArrowLeft, BookOpen, Clipboard, Layers, Search, Shield, Swords } from 'lucide-react';
import { getEnemyCodexImage } from '../assets/enemyCodexArt';
import { getEnemyBlockConsume } from '../core/CombatMechanics';
import { getSkillRange } from '../core/gridUtils';
import { computeOperatorStats } from '../core/StatPipeline';
import {
  areRangeTilesEqual,
  BASE_CLASSES,
  getArchetype,
  getArchetypeRedeployTime,
  getArchetypesByBaseClass,
  resolveArchetypeRange,
  resolveOperatorRange,
} from '../data/archetypes';
import {
  COMBAT_CODEX, DAMAGE_LABELS, describeBuffEffects, describeElementalBuildup,
  describeElementalTolerance, getCodexEnemyStats, getCombatImmunities,
  matchesCodexEntry, numberText, percentText, type CombatCodexEntry,
} from '../data/combatCodex';
import { getDisplacementForceLabel } from '../data/displacementRules';
import { ROLE_SHORT_LABELS, SP_TYPE_LABELS, TRIGGER_LABELS } from '../data/labels';
import { getMaterial, resolveEnemyDrops } from '../data/materials';
import { describeModuleStage, getActiveModuleStages, getModulesForOperator, resolveTalentMechanic } from '../data/operatorModules';
import { getProfessionReference } from '../data/professionReference';
import {
  buildGrowthModifiers, createDefaultOperatorGrowth, getLevelCap, getOperatorEliteMax,
  getOperatorRarity, getUnlockedSkillSlots, isSkillUnlockedForElite, MAX_TRUST, resolveOperatorSkill,
} from '../data/progression';
import { formatSkillDescription } from '../data/skillDescription';
import type { ArchetypeDef, BaseClassDef, OperatorDef, OperatorGrowthState, OperatorRarity } from '../data/types';
import { AttackRangeGrid } from './AttackRangeGrid';
import { MaterialIconBadge } from './MaterialIconBadge';
import { OperatorAvatar } from './OperatorAvatar';
import { OperatorPortrait } from './OperatorPortrait';
import {
  TrickcalAwningHeader,
  TrickcalBiscuitButton,
  TrickcalJournalCard,
  TrickcalRibbonTab,
} from './TrickcalUiPrimitives';

type Kind = CombatCodexEntry['kind'] | 'profession';
type Stat = readonly [label: string, value: string | number, base?: string | number];
const control = 'rounded-xl border-[1.5px] border-[#D4B08E]/85 bg-[#FFFDF9] px-2.5 py-1.5 text-sm font-bold text-[#422B20] outline-none focus:border-[#C69C78]';
const card = 'rounded-[22px] border-[1.5px] border-[#C8A07A]/85 bg-[#FFFDF8] p-5 shadow-[0_4px_12px_rgba(166,123,91,0.14)]';
const action = `${control} cursor-pointer transition hover:border-[#C69C78] hover:bg-[#FFF1DA]`;
const deployLabels = { ground: '地面', high: '高台', all: '地面 / 高台' };

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={card}>
      <h3 className="mb-3 border-b-2 border-dashed border-[#E6CDB2] pb-2 text-lg font-black text-[#422B20]">
        {title}
      </h3>
      {children}
    </section>
  );
}

const formatValue = (value: string | number) => typeof value === 'number' ? numberText(value) : value;

function Stats({ rows }: { rows: readonly Stat[] }) {
  return (
    <dl className="trickcal-stat-ledger grid grid-cols-2 overflow-hidden sm:grid-cols-3 lg:grid-cols-4">
      {rows.map(([label, value, base]) => (
        <div key={label} className="trickcal-stat-cell">
          <dt className="text-xs font-bold text-[#6B5140]">{label}</dt>
          <dd className="text-lg font-black tabular-nums text-[#422B20]">{formatValue(value)}</dd>
          {base !== undefined && base !== value && (
            <dd className="text-xs font-semibold text-[#8C6D56]">基础 {formatValue(base)}</dd>
          )}
        </div>
      ))}
    </dl>
  );
}

function ReviewNote({ reference }: { reference: string }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [status, setStatus] = useState('');
  const draft = `${reference}\n修改建议：${note.trim()}`;

  return (
    <div className="mt-4">
      <TrickcalBiscuitButton tone="cream" size="sm" pill aria-expanded={open} onClick={() => setOpen(!open)}>
        <Clipboard size={15} aria-hidden="true" /> 整理修改意见
      </TrickcalBiscuitButton>
      {open && (
        <div className="mt-3 space-y-2 border-t-2 border-dashed border-[#E6CDB2] pt-3">
          <label className="block text-sm font-bold" htmlFor="combat-review-note">想改哪里，为什么？</label>
          <textarea id="combat-review-note" className={`${control} block w-full`} rows={3} value={note} onChange={(event) => { setNote(event.target.value); setStatus(''); }} />
          <label htmlFor="combat-review-draft" className="block text-xs font-semibold text-[#6B5140]">带当前数值的意见稿</label>
          <textarea id="combat-review-draft" className={`${control} block w-full`} rows={4} readOnly value={draft} />
          <TrickcalBiscuitButton tone="caramel" size="sm" pill onClick={async () => {
            try {
              await navigator.clipboard.writeText(draft);
              setStatus('已复制，可以粘贴到聊天里。');
            } catch {
              setStatus('可选中上方意见稿，手动复制。');
            }
          }}>复制意见稿</TrickcalBiscuitButton>
          <p role="status" className="text-sm text-[#6B5140]">{status}</p>
        </div>
      )}
    </div>
  );
}

function EnemyDetails({ entry }: { entry: Extract<CombatCodexEntry, { kind: 'enemy' }> }) {
  const { unit, appearances } = entry;
  const { visual } = unit;
  const hasPortrait = Boolean(visual.portraitId || visual.portraitUrl);
  const [stageCode, setStageCode] = useState(appearances.find(({ stage }) => stage.stageKind === 'main')?.stage.code ?? '');
  const appearance = appearances.find(({ stage }) => stage.code === stageCode);
  const stats = getCodexEnemyStats(unit, appearance?.stage);
  const immunities = getCombatImmunities(unit);
  const buff = unit.onHitBuff;
  const onHit = buff && describeBuffEffects(buff.effects).join('、');
  const evasion = [unit.physicalDodge && `物理闪避 ${percentText(unit.physicalDodge)}`,
    unit.artsDodge && `法术闪避 ${percentText(unit.artsDodge)}`].filter(Boolean).join(' · ');
  const immunity = immunities.length > 0 ? `免疫${immunities.join('、')}` : '';
  const rows: Stat[] = [
    ['生命上限', stats.maxHp.final, unit.maxHp], ['攻击力', stats.atk.final, unit.atk],
    ['物理防御', stats.def.final, unit.def], ['法术抗性', `${stats.res.final}%`],
    ['移动速度', `${numberText(stats.moveSpeed.final)} 格/秒`, `${numberText(unit.moveSpeed)} 格/秒`],
    ['普攻间隔', `${numberText(stats.attackInterval)} 秒`],
    ['攻击距离', unit.attackRange ? `${unit.attackRange} 格半径` : '仅阻挡攻击'], ['重量', `${stats.weight.final} 级`],
    ['初始护盾', unit.initialShield ?? 0], ['漏怪扣防线', unit.lifePointCost],
    ['占用阻挡数', unit.unblockable || unit.isFlying ? '无法地面阻挡' : getEnemyBlockConsume(unit)],
    ['嘲讽等级', stats.tauntLevel.final],
  ];

  return (
    <div className="space-y-4">
      <section className={`${card} grid gap-4 sm:grid-cols-[1fr_9rem]`}>
        <div>
          <p className="text-sm font-bold text-[#8B4B2C]">{unit.isFlying ? '空中单位' : '地面单位'} · {DAMAGE_LABELS[unit.damageType]}攻击</p>
          <h2 className="my-1 text-2xl font-black sm:text-3xl">{unit.name}</h2>
          <p className="text-sm leading-relaxed text-[#6B5140]">{unit.description}</p>
          <ReviewNote reference={[`作战图鉴 · ${unit.name}（${unit.id}）`,
            appearance ? `${stageCode} ${appearance.stage.stageKind === 'challenge' ? '突袭' : '出场'}` : '基础数据',
            rows.map(([key, value]) => `${key} ${formatValue(value)}`).join(' · '),
            [evasion, immunity, buff && `${buff.label} · ${buff.duration} 秒 · ${onHit}`].filter(Boolean).join(' · '),
          ].filter(Boolean).join('\n')} />
        </div>
        <div className="grid h-36 place-items-center overflow-hidden rounded-2xl border-[1.5px] border-[#C8A07A]/80 bg-[#FDEBD2]/65 p-2">
          <OperatorPortrait
            visual={visual}
            directUrl={hasPortrait ? undefined : getEnemyCodexImage(unit.id)}
            name={unit.name}
            fallbackSize={95}
            className="h-full min-h-0 w-full object-contain"
          />
        </div>
      </section>

      <Section title="属性与出场">
        <label className="mb-3 flex flex-wrap items-center gap-2 text-sm font-bold">
          数据场景
          <select className={control} value={stageCode} onChange={(event) => setStageCode(event.target.value)}>
            <option value="">基础属性</option>
            {appearances.map(({ stage }) => (
              <option key={stage.code} value={stage.code}>{stage.code} {stage.stageKind === 'challenge' ? '突袭' : stage.name}</option>
            ))}
          </select>
        </label>
        <Stats rows={rows} />
        {appearance && (
          <div className="mt-3 space-y-1 text-sm text-[#6B5140]">
            {appearance.spawns.map((spawn) => (
              <p key={spawn.id}>第 {spawn.startTime} 秒 · {appearance.stage.routes.find((route) => route.id === spawn.routeId)?.label ?? spawn.routeId} · {spawn.count} 名{spawn.count > 1 && `，间隔 ${spawn.interval} 秒`}</p>
            ))}
            {appearance.inLaterWaves && <p>也会在后续波次出现。这里展示基础数值，剿灭后续波次另有成长。</p>}
          </div>
        )}
        {!appearances.length && <p className="mt-3 text-sm text-[#6B5140]">暂无内置关卡出场记录。</p>}
      </Section>

      <Section title="战斗机制">
        <ul className="space-y-2 text-sm leading-relaxed text-[#553829]">
          <li>{unit.attackRange ? `远程单体普攻，${unit.canAttackHighGround ? '可选中高台干员' : '无法选中高台专属干员'}。${unit.ignoreBlockRangedTarget ? '可越过阻挡者，优先攻击高台。' : '被阻挡时优先攻击阻挡者。'}其余目标先看嘲讽等级，相同时优先攻击后部署的干员。` : '只会普攻阻挡自己的干员。'}</li>
          {unit.attackWindup !== undefined && <li>普攻前摇 {unit.attackWindup} 秒{unit.projectileSpeed !== undefined && `，远程弹道速度 ${unit.projectileSpeed} 格/秒`}。</li>}
          {buff && <li><strong>{buff.label}</strong> · 普攻命中后施加 {buff.duration} 秒{onHit && `，${onHit}`}。</li>}
          {unit.onHitElemental && <li>普攻命中 · {describeElementalBuildup(unit.onHitElemental)}。</li>}
          {describeElementalTolerance(unit.elementalTolerance).map((note) => <li key={note}>{note}。</li>)}
          {Boolean(unit.initialShield) && <li>出场护盾先吸收伤害，护盾耗尽后扣除生命。</li>}
          {evasion && <li>{evasion}。</li>}
          {immunity && <li>{immunity}。</li>}
          {unit.isStealth && <li>隐匿状态下无法被锁定，受到阻挡或进入反隐范围后可被锁定。</li>}
          {unit.untargetable && <li>无法被直接选为攻击目标。</li>}
          {Boolean(unit.defPenFlat || unit.defPenPct || unit.resPenFlat || unit.resPenPct) && <li>普攻穿透 · 无视 {unit.defPenFlat ?? 0} 点及 {percentText(unit.defPenPct ?? 0)} 防御，{unit.resPenFlat ?? 0} 点及 {percentText(unit.resPenPct ?? 0)} 法术抗性。</li>}
        </ul>
      </Section>

      {(unit.aura || unit.phaseMechanic || (unit.activeSkills?.length ?? 0) > 0) && (
        <Section title="主动技能与领域">
          {unit.aura && (
            <div className="mb-3 rounded-2xl border-2 border-[#93C5FD] bg-[#EFF6FF] p-3">
              <p className="text-sm font-black text-[#1D4ED8]">{unit.aura.debuff.label} · 常驻领域</p>
              <p className="mt-1 text-sm leading-relaxed text-[#334155]">
                半径 {numberText(unit.aura.radius)} 格内的我方干员持续承受{describeBuffEffects(unit.aura.debuff.effects).join('、') || '减益'}。
                {unit.aura.requiresShield
                  ? '领域由护盾维持——护盾被打穿时领域当场崩解，减益随即失效，直到它重新封装护盾。'
                  : '离开半径后减益自然消失。'}
              </p>
            </div>
          )}
            {unit.phaseMechanic && (
              <div className="mb-3 rounded-2xl border-2 border-[#FDBA74] bg-[#FFF1E8] p-3">
                <p className="text-sm font-black text-[#9A381C]">{unit.phaseMechanic.selfBuff.label}</p>
                <p className="mt-1 text-sm leading-relaxed text-[#553829]">
                  每 {numberText(unit.phaseMechanic.interval)} 秒开启一次，持续 {numberText(unit.phaseMechanic.duration)} 秒。
                  半径 {numberText(unit.phaseMechanic.auraRadius)} 格内的干员每秒受到 {numberText(unit.phaseMechanic.auraDotPerSec)} 点真实伤害。
                  用泄压阀命中可结束领域，并使首领进入 {numberText(unit.phaseMechanic.overheatBuff.duration)} 秒过热虚弱。
                </p>
              </div>
            )}
          <ul className="space-y-3 text-sm leading-relaxed text-[#553829]">
            {(unit.activeSkills ?? []).map((skill) => {
              const timing = [
                skill.firstCastDelay !== undefined ? `入场 ${numberText(skill.firstCastDelay)} 秒首次施放` : undefined,
                skill.hpTriggers?.length ? `生命降至 ${skill.hpTriggers.map((value) => percentText(value)).join(' / ')} 时各追加一次` : undefined,
                `冷却 ${numberText(skill.cooldown)} 秒`,
              ].filter(Boolean).join(' · ');
              const shape = skill.barrage
                ? `${skill.barrage.count} 个落点，单点半径 ${numberText(skill.barrage.radius)} 格，单点伤害为攻击力的 ${percentText(skill.barrage.damageRatio)}`
                : skill.selfBuff?.shield
                  ? `回充 ${skill.selfBuff.shield.amount} 点护盾（上限 ${skill.selfBuff.shield.cap}）`
                  : '';
              return (
                <li key={skill.id} className="rounded-2xl border-2 border-[#E6CDB2] bg-[#FFFBF5] p-3">
                  <p className="text-sm font-black" style={{ color: skill.color }}>{skill.name}</p>
                  <p className="mt-1">{skill.description}</p>
                  {shape && <p className="mt-1 text-[#6B5140]">数值 · {shape}</p>}
                  {skill.barrage?.onHitElemental && <p className="mt-1 text-[#0369A1]">元素 · {describeElementalBuildup(skill.barrage.onHitElemental)}</p>}
                  <p className="mt-1 text-[#6B5140]">节奏 · {timing} · 前摇 {numberText(skill.windup)} 秒</p>
                </li>
              );
            })}
          </ul>
        </Section>
      )}

      {(() => {
        const drops = resolveEnemyDrops(unit);
        if (drops.length === 0) return null;
        return (
          <Section title="讨伐掉落">
            <p className="mb-3 text-xs text-[#6B5140]">
              关卡结算时，每击杀 1 名该敌军都会独立按下方概率判定掉落对应养成素材（多杀可掉多个，也可能空车）。
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {drops.map((drop) => {
                const mat = getMaterial(drop.materialId);
                return (
                  <div
                    key={drop.materialId}
                    className="flex items-center justify-between gap-2.5 rounded-2xl border-2 border-[#E6CDB2] bg-[#FFFBF5] px-3 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <MaterialIconBadge materialId={drop.materialId} sizeClass="h-8 w-8" alt={mat?.name ?? drop.materialId} />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-black text-[#422B20]">{mat?.name ?? drop.materialId}</div>
                        <div className="truncate text-xs text-[#6B5140]">R{mat?.rank ?? 2} · 讨伐素材</div>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full border border-[#D4B08E]/75 bg-[#FEF3C7] px-2.5 py-0.5 text-xs font-black text-[#92400E]">
                      每次击杀独立判定 {percentText(drop.chance)} 掉落
                    </span>
                  </div>
                );
              })}
            </div>
          </Section>
        );
      })()}
    </div>
  );
}

function OperatorDetails({ operator }: { operator: OperatorDef }) {
  const [growth, setGrowth] = useState(() => createDefaultOperatorGrowth(operator));
  const [skillIndex, setSkillIndex] = useState(0);
  const [rank, setRank] = useState(1);
  const [mastery, setMastery] = useState(0);
  const { elite, level, trust, potential, moduleId, moduleLevel } = growth;
  const levelCap = getLevelCap(operator, elite);
  const archetype = getArchetype(operator.archetypeId ?? '');
  const skill = resolveOperatorSkill(operator, growth, skillIndex, rank, rank === 7 ? mastery : 0);
  const skillAvailable = Boolean(skill && isSkillUnlockedForElite(elite, skillIndex, operator));
  const stats = computeOperatorStats(operator, buildGrowthModifiers(operator, growth));
  const modules = getModulesForOperator(operator.id);
  const selectedModule = modules.find((item) => item.id === moduleId);
  const moduleStages = selectedModule ? getActiveModuleStages(selectedModule, moduleLevel) : [];
  const attackBuff = operator.onHitBuff;
  const operatorRange = resolveOperatorRange(operator, elite);
  const range = skill ? getSkillRange(skill, operatorRange) : undefined;
  const setField = <T extends keyof OperatorGrowthState>(key: T, value: OperatorGrowthState[T]) =>
    setGrowth((prev) => ({ ...prev, [key]: value }));
  const rows: Stat[] = [
    ['生命上限', stats.maxHp.final], ['攻击力', stats.atk.final], ['物理防御', stats.def.final], ['法术抗性', `${stats.res.final}%`],
    ['部署费用', stats.cost.final], ['阻挡数', stats.blockCount.final], ['攻击速度', stats.aspd.final],
    ['普攻间隔', `${numberText(stats.attackInterval)} 秒`], ['再部署', `${stats.redeployTime.final} 秒`], ['嘲讽等级', stats.tauntLevel.final],
  ];

  return (
    <div className="space-y-4">
      <section className={card}>
        <div className="flex items-center gap-3">
          <OperatorAvatar visual={operator.visual} size={64} />
          <div>
            <p className="text-sm font-bold text-[#8B4B2C]">{getOperatorRarity(operator)} 星 · {ROLE_SHORT_LABELS[operator.role]}{archetype && ` · ${archetype.name}`}</p>
            <h2 className="text-2xl font-black sm:text-3xl">{operator.name}</h2>
            <p className="text-sm text-[#6B5140]">{deployLabels[operator.deployType]} · {DAMAGE_LABELS[operator.damageType]} · {operator.canTargetAir ? '可对空' : '无对空普攻'}</p>
          </div>
        </div>
        <ReviewNote reference={`作战图鉴 · ${operator.name}（${operator.id}）\n精英 ${elite} · Lv.${level} · 潜能 ${potential} · 信赖 ${trust} · ${!moduleLevel ? '未装备模组' : `${selectedModule?.name ?? '通用模组'} ${moduleLevel} 阶`}\n${rows.map(([key, value]) => `${key} ${value}`).join(' · ')}${skillAvailable && skill ? `\n${skill.name} · Lv.${rank}${elite === 2 && rank === 7 && mastery ? ` 专精 ${mastery}` : ''} · ${skill.initSp}/${skill.maxSp} SP · ${formatSkillDescription(skill)}` : ''}`} />
      </section>

      <Section title="养成与属性">
        <p className="mb-3 text-sm text-[#6B5140]">预览只在本页生效。数值包含已选养成和常驻天赋，战场上的临时效果另行计算。</p>
        <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm font-bold">
          <label>精英阶段 <select className={control} value={elite} onChange={({ target }) => {
            const next = Number(target.value) as OperatorGrowthState['elite'];
            setGrowth((prev) => ({ ...prev, elite: next, level: Math.min(prev.level, getLevelCap(operator, next)),
              moduleId: next === 2 ? prev.moduleId : undefined, moduleLevel: next === 2 ? prev.moduleLevel : 0 }));
            if (next < 2) setMastery(0);
          }}>{Array.from({ length: getOperatorEliteMax(operator) + 1 }, (_, tier) => <option key={tier} value={tier}>精英 {tier}</option>)}</select></label>
          <label>等级 <select className={control} value={level} onChange={({ target }) => setField('level', Number(target.value))}>{Array.from({ length: levelCap }, (_, i) => <option key={i + 1}>{i + 1}</option>)}</select></label>
          <label>潜能 <select className={control} value={potential} onChange={({ target }) => setField('potential', Number(target.value))}>{[0, 1, 2, 3, 4, 5].map((value) => <option key={value}>{value}</option>)}</select></label>
          <label>信赖 <input className={`${control} w-22`} type="number" min={0} max={MAX_TRUST} value={trust} onChange={({ target }) => setField('trust', Math.max(0, Math.min(MAX_TRUST, Math.floor(+target.value))))} /></label>
        </div>
        <Stats rows={rows} />
        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm font-bold"><span>普攻范围（朝右）</span><AttackRangeGrid range={operatorRange} /></div>
        {attackBuff && <p className="mt-2 text-sm">普攻命中附加 {attackBuff.label}，{describeBuffEffects(attackBuff.effects).join('、')}，持续 {attackBuff.duration} 秒。</p>}
        {operator.onHitElemental && <p className="mt-2 text-sm">普攻{describeElementalBuildup(operator.onHitElemental)}。</p>}
        {(operator.talents ?? []).map((talent) => {
          const talentElemental = resolveTalentMechanic(operator, talent.id, growth)?.onHitElemental;
          return talentElemental ? (
            <p key={`${talent.id}-elem`} className="mt-2 text-sm">
              天赋「{talent.name}」生效中：普攻{describeElementalBuildup(talentElemental)}。
            </p>
          ) : null;
        })}
        {describeElementalTolerance(operator.elementalTolerance).map((note) => <p key={note} className="mt-2 text-sm">{note}。</p>)}
        {operator.onHitDisplacement && <p className="mt-2 text-sm">普攻以{getDisplacementForceLabel(operator.onHitDisplacement.force)}{operator.onHitDisplacement.kind === 'push' ? '推开' : '拉近'}目标。</p>}
        {Boolean(operator.splashRadius) && <p className="mt-2 text-sm">普攻溅射半径 {operator.splashRadius} 格。</p>}
      </Section>

      <Section title="技能">
        <div className="mb-3 flex flex-wrap gap-2">
          {operator.skills.map((entry, index) => (
            <button type="button" key={entry.id} aria-pressed={skillIndex === index} className={`${action} aria-pressed:border-[#C69C78] aria-pressed:bg-[#FDE68A] aria-pressed:shadow-[0_2px_8px_rgba(217,119,6,0.18)]`} onClick={() => setSkillIndex(index)}>{index + 1} · {entry.name}</button>
          ))}
        </div>
        {skill && (skillAvailable ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3 text-sm font-bold">
              <label>技能等级 <select className={control} value={rank} onChange={({ target }) => { setRank(Number(target.value)); setMastery(0); }}>{[1, 2, 3, 4, 5, 6, 7].map((tier) => <option key={tier}>{tier}</option>)}</select></label>
              {elite === 2 && rank === 7 && <label>专精 <select className={control} value={mastery} onChange={({ target }) => setMastery(Number(target.value))}>{[0, 1, 2, 3].map((tier) => <option key={tier}>{tier}</option>)}</select></label>}
              <span>{SP_TYPE_LABELS[skill.spType]} · {TRIGGER_LABELS[skill.triggerType]}</span>
              <span>{skill.initSp}/{skill.maxSp} SP · {skill.isPermanent ? '永续' : skill.duration > 0 ? `${skill.duration} 秒` : '瞬发'}</span>
            </div>
            <p className="text-sm leading-relaxed">{formatSkillDescription(skill)}</p>
            {skill.enhanceNextAttack && <p className="text-sm">充能后强化下一次普攻。</p>}
            {(skill.maxCharges ?? 1) > 1 && <p className="text-sm">最多存储 {skill.maxCharges} 次。</p>}
            {range && <AttackRangeGrid range={range} skill />}
            <p className="text-xs text-[#6B5140]">当前精英阶段可携带 {getUnlockedSkillSlots(elite)} 个技能。</p>
          </div>
        ) : <p className="text-sm">此技能尚未解锁。切到精英 {skillIndex} 查看。</p>)}
      </Section>

      <Section title="天赋与模组">
        {(operator.talents ?? []).map((talent) => {
          const active = elite >= talent.unlockElite;
          const mechanic = resolveTalentMechanic(operator, talent.id, growth);
          return (
            <div key={talent.id} className="mb-3 border-b-2 border-dashed border-[#E6CDB2] pb-3 text-sm">
              <p className="font-black">{talent.name} <span className="font-normal text-[#6B5140]">· {active ? '已生效' : `精英 ${talent.unlockElite} 解锁`}</span></p>
              <p className="mt-1 leading-relaxed">{talent.description}</p>
              {mechanic && <details className="mt-2"><summary className="cursor-pointer text-[#8B4B2C]">查看实战机制参数</summary><pre className="mt-2 overflow-auto rounded bg-[#F7F0E3] p-2 text-xs">{JSON.stringify(mechanic, null, 2)}</pre></details>}
            </div>
          );
        })}
        {elite !== 2 ? <p className="text-sm">{getOperatorEliteMax(operator) === 2 ? '精英 2 后可预览模组。' : '该干员无模组阶段。'}</p> : (
          <div className="space-y-2 text-sm">
            <div className="flex flex-wrap items-center gap-3 font-bold">
              <label>装配模组 <select className={control} value={modules.length ? moduleId ?? '' : moduleLevel > 0 ? 'generic' : ''} onChange={({ target }) => {
                const next = target.value;
                setGrowth((prev) => ({ ...prev, moduleId: next && next !== 'generic' ? next : undefined, moduleLevel: next ? prev.moduleLevel || 1 : 0 }));
              }}><option value="">未装配</option>{modules.length ? modules.map((mod) => <option key={mod.id} value={mod.id}>{mod.code} · {mod.name}</option>) : <option value="generic">通用模组</option>}</select></label>
              {moduleLevel > 0 && <label>模组阶段 <select className={control} value={moduleLevel} onChange={({ target }) => setField('moduleLevel', Number(target.value))}>{[1, 2, 3].map((tier) => <option key={tier}>{tier}</option>)}</select></label>}
            </div>
            {moduleStages.map((stage) => {
              const { statLines, effectLines } = describeModuleStage(stage, operator.skills);
              return <p key={stage.level}><strong>{stage.level} 阶 · {stage.title}</strong> · {[...statLines, ...effectLines].join('，') || stage.description}</p>;
            })}
          </div>
        )}
      </Section>
    </div>
  );
}

const RARITIES = [1, 2, 3] as const;
const formatBounds = ([min, max]: readonly [number, number]) =>
  min === max ? numberText(min) : `${numberText(min)}–${numberText(max)}`;

function ProfessionDetails({ base, branches }: { base: BaseClassDef; branches: ArchetypeDef[] }) {
  const [branchId, setBranchId] = useState('');
  const [rarity, setRarity] = useState<OperatorRarity>(1);
  const branch = branches.find(({ id }) => id === branchId);
  const reference = getProfessionReference(base.id, rarity, branch?.id);

  return (
    <article className="min-w-0 space-y-4">
      <Section title={base.name}>
        <p className="text-sm leading-relaxed text-[#6B5140]">{base.description}</p>
        <div className="mt-4 flex flex-wrap gap-2" aria-label="职业分支">
          <button type="button" className={`${action} aria-pressed:border-[#C69C78] aria-pressed:bg-[#FDE68A] aria-pressed:shadow-[0_2px_8px_rgba(217,119,6,0.18)]`} aria-pressed={!branch} onClick={() => setBranchId('')}>职业总览</button>
          {branches.map(({ id, name }) => (
            <button type="button" key={id} className={`${action} aria-pressed:border-[#C69C78] aria-pressed:bg-[#FDE68A] aria-pressed:shadow-[0_2px_8px_rgba(217,119,6,0.18)]`} aria-pressed={branchId === id} onClick={() => setBranchId(id)}>{name}</button>
          ))}
        </div>
      </Section>
      {branch ? (
        <Section title={branch.name}>
          <p className="mb-3 text-sm font-bold">{branch.traitDescription}</p>
          <Stats rows={[
            ['可部署地形', deployLabels[branch.deployType]],
            ['基础阻挡', branch.defaultBlockCount],
            ['普攻类型', DAMAGE_LABELS[branch.defaultDamageType]],
            ['可攻击空中', branch.defaultCanTargetAir ? '可以' : '不可以'],
            ['普攻目标上限', branch.defaultMaxTargets ?? 1],
            ['基础攻击间隔', `${branch.defaultAttackInterval} 秒`],
            ['基础再部署', `${getArchetypeRedeployTime(branch.id)} 秒`],
          ]} />
        </Section>
      ) : (
        <Section title="分支特性">
          <ul className="grid gap-2 sm:grid-cols-2">
            {branches.map((entry) => (
              <li key={entry.id}>
                <button type="button" className={`${action} h-full w-full text-left`} onClick={() => setBranchId(entry.id)}>
                  <span className="block font-black">{entry.name}</span>
                  <span className="block text-xs font-medium leading-relaxed text-[#6B5140]">{entry.traitDescription}</span>
                </button>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {reference && (
        <Section title="设计参考 · 面板与成长">
          <div className="flex flex-wrap items-center gap-2" aria-label="参考稀有度">
            {RARITIES.map((star) => (
              <button type="button" key={star} className={`${action} aria-pressed:border-[#C69C78] aria-pressed:bg-[#FDE68A] aria-pressed:shadow-[0_2px_8px_rgba(217,119,6,0.18)]`} aria-pressed={rarity === star} onClick={() => setRarity(star)}>{star} 星</button>
            ))}
          </div>
          <p className="my-3 text-xs leading-relaxed text-[#6B5140]">
            区间供设计新干员时参考，人物可以超出区间。以下只计等级和精英化。
            取自{reference.usesBranch ? '同分支' : '同职业'} {reference.sampleRarity} 星干员（{reference.samples.map((op) => op.name).join('、')}），
            {reference.estimated ? '依据目标星级的等级上限粗略推算。' : '在现有数值周围留出设计空间。'}
          </p>
          <Stats rows={[
            ['生命 / 每级', formatBounds(reference.growth.hp)],
            [base.id === 'medic' ? '治疗力 / 每级' : '攻击 / 每级', formatBounds(reference.growth.atk)],
            ['防御 / 每级', formatBounds(reference.growth.def)],
          ]} />
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[30rem] border-collapse text-left text-sm tabular-nums">
              <thead className="bg-[#FFF3DF]">
                <tr>
                  {['阶段', '生命', base.id === 'medic' ? '治疗力' : '攻击', '防御', '阻挡数', '基础部署费用'].map((label) => (
                    <th key={label} scope="col" className="px-2 py-2 text-xs font-bold">{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {reference.phases.map(({ elite, cap, start, max, block, cost }) => (
                  <tr key={elite} className="border-b border-dashed border-[#E6CDB2]">
                    <th scope="row" className="px-2 py-2 text-xs">
                      精英 {elite}<span className="block text-[#6B5140]">{start ? `1 → ${formatBounds(cap)} 级` : `满级 · ${formatBounds(cap)}`}</span>
                    </th>
                    {(['hp', 'atk', 'def'] as const).map((stat) => (
                      <td key={stat} className="px-2 py-2">
                        {start && <span className="block text-xs text-[#6B5140]">{formatBounds(start[stat])} →</span>}
                        {formatBounds(max[stat])}
                      </td>
                    ))}
                    <td className="px-2 py-2">{formatBounds(block)}</td>
                    <td className="px-2 py-2">{formatBounds(cost)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      )}
      {branch && reference && (
        <Section title={branch.defaultDamageType === 'heal' ? '各精英阶段的基础治疗范围' : '各精英阶段的基础攻击范围'}>
          {(() => {
            const phaseRanges = reference.phases.map(({ elite }) => ({
              elite,
              range: resolveArchetypeRange(branch, elite),
            }));
            const variesByElite = phaseRanges.some(
              (entry, idx) => idx > 0 && !areRangeTilesEqual(entry.range, phaseRanges[0].range),
            );
            return (
              <>
                <div className="flex flex-wrap gap-5">
                  {phaseRanges.map(({ elite, range }) => (
                    <div key={elite}>
                      <p className="mb-1 text-xs font-bold">精英 {elite}</p>
                      <AttackRangeGrid range={range} />
                    </div>
                  ))}
                </div>
                <p className="mt-3 text-xs leading-relaxed text-[#6B5140]">
                  {variesByElite
                    ? '该分支的基础范围会随精英晋升扩展。「我」是干员站位，朝向右侧。个别干员和技能的实际范围可在干员条目查看。'
                    : '目前分支的默认范围在各精英阶段相同。「我」是干员站位，朝向右侧。个别干员和技能的实际范围可在干员条目查看。'}
                </p>
              </>
            );
          })()}
        </Section>
      )}
    </article>
  );
}

export function CombatCodexView({ onBack }: { onBack: () => void }) {
  const [kind, setKind] = useState<Kind>('enemy');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const entries = COMBAT_CODEX.filter((entry) => entry.kind === kind && matchesCodexEntry(entry, query));
  const selected = entries.find(({ unit }) => unit.id === selectedId) ?? entries[0];
  const professions = kind === 'profession' ? BASE_CLASSES.filter((base) =>
    [base.name, base.englishName, ...getArchetypesByBaseClass(base.id).map((entry) => entry.name)]
      .some((label) => label.toLowerCase().includes(query.trim().toLowerCase()))) : [];
  const selectedProfession = professions.find(({ id }) => id === selectedId) ?? professions[0];

  return (
    <div className="flex h-full flex-col overflow-hidden bg-gradient-to-b from-[#FFF9F0] to-[#F7E3CC] text-[#422B20]">
      <TrickcalAwningHeader
        showCornerBows
        showStar
        left={
          <>
            <TrickcalBiscuitButton tone="cream" size="sm" pill onClick={onBack}>
              <ArrowLeft size={16} />
              返回大厅
            </TrickcalBiscuitButton>
            <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-full border-[1.5px] border-[#C8A07A] bg-gradient-to-br from-[#FEF08A] to-[#FAD6A5] text-[#553328] shadow-[0_2px_8px_rgba(166,123,91,0.16)] sm:flex">
              <BookOpen size={20} aria-hidden="true" />
            </span>
            <h1 className="text-xl font-black text-[#422B20] sm:text-2xl">作战图鉴</h1>
          </>
        }
        right={
          <span className="rounded-full border-[1.5px] border-[#C8A07A] bg-[#FFFDF9] px-3 py-1 text-xs font-black text-[#6B5140] shadow-[0_2px_8px_rgba(166,123,91,0.14)]">
            游戏内置资料
          </span>
        }
      />
      <main className="dessert-scroll min-h-0 flex-1 overflow-y-auto" aria-label="作战图鉴内容" tabIndex={0}>
        <div className="mx-auto grid max-w-7xl items-start gap-5 px-4 pt-7 pb-6 md:grid-cols-[18rem_minmax(0,1fr)] sm:px-6">
          <aside className="md:sticky md:top-5" aria-label="检索">
            <TrickcalJournalCard washi="pink" className="p-4">
              <div className="relative z-10">
                <div className="mb-3 flex gap-1.5">
                  {(['enemy', 'operator', 'profession'] as const).map((tab) => (
                    <TrickcalRibbonTab
                      key={tab}
                      active={kind === tab}
                      tone={tab === 'enemy' ? 'berry' : tab === 'profession' ? 'lavender' : 'caramel'}
                      aria-pressed={kind === tab}
                      tabIndex={0}
                      className="flex-1 justify-center gap-1! px-1.5! py-1! text-[11px]! whitespace-nowrap"
                      onClick={() => { setKind(tab); setQuery(''); setSelectedId(''); }}
                    >
                      <span className="inline-flex items-center gap-1 whitespace-nowrap">
                        {tab === 'enemy' && <Swords size={12} aria-hidden="true" />}
                        {tab === 'operator' && <Shield size={12} aria-hidden="true" />}
                        {tab === 'profession' && <Layers size={12} aria-hidden="true" />}
                        {{ enemy: '敌人', operator: '干员', profession: '职业' }[tab]}
                      </span>
                    </TrickcalRibbonTab>
                  ))}
                </div>
                <label className="relative block">
                  <Search size={16} className="pointer-events-none absolute top-2.5 left-2.5 text-[#8C6D56]" aria-hidden="true" />
                  <input
                    type="search"
                    aria-label={kind === 'profession' ? '搜索职业或分支' : '搜索单位'}
                    placeholder={{ enemy: '名称 / 关卡，如 1-10', operator: '名称 / 职业 / 技能', profession: '职业 / 分支，如游厨' }[kind]}
                    className={`${control} w-full pl-8 placeholder:font-semibold placeholder:text-[#A18066]`}
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                  />
                </label>
                <div className="dessert-scroll mt-3 max-h-52 space-y-1.5 overflow-auto pr-1 md:max-h-[64vh]" aria-label="搜索结果">
                  {entries.map(({ unit, kind: unitKind }) => {
                    const avatarUrl = unitKind === 'enemy' ? getEnemyCodexImage(unit.id) : undefined;
                    const visual = avatarUrl ? { ...unit.visual, avatarUrl } : unit.visual;
                    return (
                      <button
                        type="button"
                        key={unit.id}
                        aria-pressed={unit.id === selected?.unit.id}
                        className="flex w-full cursor-pointer items-center gap-2 rounded-xl border-[1.5px] border-transparent px-2.5 py-2 text-left text-sm font-bold text-[#553328] transition hover:border-[#D4B08E]/70 hover:bg-[#FFF4E2] aria-pressed:border-[#C69C78] aria-pressed:bg-[#FDE68A] aria-pressed:shadow-[0_2px_8px_rgba(166,123,91,0.16)]"
                        onClick={() => setSelectedId(unit.id)}
                      >
                        <OperatorAvatar visual={visual} size={unitKind === 'enemy' ? 32 : 26} loading={unitKind === 'enemy' ? 'lazy' : undefined} /> {unit.name}
                      </button>
                    );
                  })}
                  {professions.map((base) => (
                    <button
                      type="button"
                      key={base.id}
                      aria-pressed={base.id === selectedProfession?.id}
                      className="block w-full cursor-pointer rounded-xl border-[1.5px] border-transparent px-2.5 py-2 text-left text-sm font-bold text-[#553328] transition hover:border-[#D4B08E]/70 hover:bg-[#FFF4E2] aria-pressed:border-[#C69C78] aria-pressed:bg-[#FDE68A] aria-pressed:shadow-[0_2px_8px_rgba(166,123,91,0.16)]"
                      onClick={() => setSelectedId(base.id)}
                    >
                      {base.name}
                    </button>
                  ))}
                  {!entries.length && !professions.length && <p className="p-2 text-sm text-[#6B5140]">{kind === 'profession' ? '没有找到对应职业。' : '没有找到对应单位。'}</p>}
                </div>
              </div>
            </TrickcalJournalCard>
          </aside>
          {selected?.kind === 'enemy' && <EnemyDetails key={selected.unit.id} entry={selected} />}
          {selected?.kind === 'operator' && <OperatorDetails key={selected.unit.id} operator={selected.unit} />}
          {selectedProfession && <ProfessionDetails key={selectedProfession.id} base={selectedProfession} branches={getArchetypesByBaseClass(selectedProfession.id)} />}
        </div>
      </main>
    </div>
  );
}
