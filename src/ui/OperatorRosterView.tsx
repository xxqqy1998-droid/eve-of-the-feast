import { useMemo, useState } from 'react';
import { ArrowLeft, Crosshair, Mic, Shield, Sparkles, Swords, Volume2 } from 'lucide-react';
import { soundManager } from '../audio/SoundManager';
import {
  ROLE_FULL_LABELS,
  ROLE_SHORT_LABELS,
  SP_TYPE_LABELS,
  TRIGGER_LABELS,
} from '../data/labels';
import { OPERATORS } from '../data/operators';
import type { OperatorDef, OperatorRole, VoiceLineSlot } from '../data/types';
import { OperatorAvatar } from './OperatorAvatar';
import { OperatorPortrait } from './OperatorPortrait';

const VO_SLOT_META: { slot: VoiceLineSlot; label: string }[] = [
  { slot: 'homeTap', label: '大厅看板问候' },
  { slot: 'deploy', label: '战场部署登场' },
  { slot: 'select', label: '选中待命回应' },
  { slot: 'skill1', label: '一技能发动' },
  { slot: 'skill2', label: '二技能发动' },
  { slot: 'victory', label: '作战胜利欢呼' },
];

interface OperatorRosterViewProps {
  onBack: () => void;
}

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
    <div className="inline-flex flex-col gap-1 rounded-2xl border-2 border-[#EEDCC5] bg-[#FFF8EE] p-3">
      {rows.map((dy) => (
        <div key={dy} className="flex gap-1">
          {cols.map((dx) => {
            const isSelf = dx === 0 && dy === 0;
            const inRange = rangeSet.has(`${dx},${dy}`);
            return (
              <div
                key={`${dx},${dy}`}
                className={`flex h-6 w-6 items-center justify-center rounded-md border text-[9px] font-black ${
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

export function OperatorRosterView({ onBack }: OperatorRosterViewProps) {
  const [roleFilter, setRoleFilter] = useState<'all' | OperatorRole>('all');
  const [selectedId, setSelectedId] = useState<string>(OPERATORS[0].id);
  const [activeVoSlot, setActiveVoSlot] = useState<VoiceLineSlot | null>(null);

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

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-gradient-to-b from-[#FFF9F0] to-[#F7E3CC] text-[#4A3728]">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#E6CDB2] bg-[#FFFBF5]/90 px-6 py-3.5 shadow-xs">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-[#E2C7A8] bg-[#FFF8EC] px-3.5 py-1.5 text-xs font-extrabold text-[#5C3D2E] transition hover:bg-[#FDEBD2] active:scale-95"
          >
            <ArrowLeft className="h-4 w-4" />
            返回大厅
          </button>
          <div>
            <h1 className="text-lg font-black text-[#4A3728]">干员档案列表</h1>
            <p className="text-[11px] font-medium text-[#8C6D56]">
              查看甜品干员基础属性、射程范围与多技能槽位配置
            </p>
          </div>
        </div>

        {/* Role Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setRoleFilter('all')}
            className={`cursor-pointer rounded-full border-2 px-3 py-1 text-xs font-extrabold transition ${
              roleFilter === 'all'
                ? 'border-[#D97706] bg-[#FEF08A] text-[#78350F]'
                : 'border-[#E6CDB2] bg-[#FFFDF9] text-[#8C6D56] hover:border-[#E59856]'
            }`}
          >
            全部 ({OPERATORS.length})
          </button>
          {availableRoles.map((role) => (
            <button
              key={role}
              type="button"
              onClick={() => setRoleFilter(role)}
              className={`cursor-pointer rounded-full border-2 px-3 py-1 text-xs font-extrabold transition ${
                roleFilter === role
                  ? 'border-[#D97706] bg-[#FEF08A] text-[#78350F]'
                  : 'border-[#E6CDB2] bg-[#FFFDF9] text-[#8C6D56] hover:border-[#E59856]'
              }`}
            >
              {ROLE_SHORT_LABELS[role]}
            </button>
          ))}
        </div>
      </header>

      {/* Main Split View */}
      <main className="mx-auto flex w-full max-w-6xl flex-1 gap-6 overflow-hidden p-6">
        {/* Left Operator Cards List */}
        <section className="flex w-80 shrink-0 flex-col gap-3 overflow-y-auto pr-1">
          {filteredOperators.map((op) => {
            const active = op.id === selected.id;
            return (
              <button
                key={op.id}
                type="button"
                onClick={() => setSelectedId(op.id)}
                className={`flex cursor-pointer items-center gap-3.5 rounded-3xl border-3 p-3.5 text-left transition ${
                  active
                    ? 'border-[#D97706] bg-[#FFFDF9] shadow-md'
                    : 'border-[#E6CDB2] bg-[#FFFBF5]/80 hover:border-[#E59856] hover:bg-[#FFFDF9]'
                }`}
              >
                <div className="rounded-2xl border-2 border-[#EEDCC5] bg-[#FFF4E6] p-1">
                  <OperatorAvatar visual={op.visual} name={op.name} size={56} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-black text-[#4A3728]">{op.name}</span>
                    <span className="tabular-nums rounded-lg bg-[#FEF08A] px-2 py-0.5 text-[10px] font-black text-[#854D0E]">
                      费用 {op.cost}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] font-bold text-[#9A5B25]">
                    {ROLE_FULL_LABELS[op.role]}
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-[10px] font-semibold text-[#8C6D56]">
                    <span>{op.deployType === 'ground' ? '地面部署' : '高台部署'}</span>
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

        {/* Right Operator Detail Sheet */}
        <section className="flex flex-1 flex-col gap-5 overflow-y-auto rounded-3xl border-3 border-[#E2C7A8] bg-[#FFFDF9]/95 p-6 shadow-lg">
          {/* Top Identity Banner with Standing Portrait */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-[#F3E1CC] pb-5">
            <div className="flex items-center gap-5">
              <div className="relative flex h-44 w-36 shrink-0 items-center justify-center rounded-3xl border-3 border-[#E59856] bg-gradient-to-b from-[#FFF9F0] to-[#FDEBD2] p-2 shadow-inner">
                <OperatorPortrait
                  visual={selected.visual}
                  name={selected.name}
                  className="h-40 w-auto object-contain"
                  fallbackSize={106}
                />
                {selected.visual.portraitId && (
                  <span className="absolute -bottom-2 rounded-full border border-[#E59856] bg-[#FFFDF9] px-2 py-0.5 text-[9px] font-black text-[#9A5B25] shadow-xs">
                    正式立绘
                  </span>
                )}
              </div>
              <div>
                <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full bg-[#FDEBD2] px-2.5 py-0.5 text-[11px] font-extrabold text-[#9A5B25]">
                    {ROLE_FULL_LABELS[selected.role]}
                  </span>
                  <span className="rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-extrabold text-[#065F46]">
                    {selected.deployType === 'ground' ? '近战位（地面）' : '远程位（高台）'}
                  </span>
                  {selected.damageType === 'arts' && (
                    <span className="rounded-full bg-[#EDE9FE] px-2.5 py-0.5 text-[11px] font-extrabold text-[#5B21B6]">
                      法术伤害
                    </span>
                  )}
                  {selected.splashRadius && (
                    <span className="rounded-full bg-[#FCE7F3] px-2.5 py-0.5 text-[11px] font-extrabold text-[#9D174D]">
                      群体溅射
                    </span>
                  )}
                  {selected.onHitBuff && (
                    <span className="rounded-full bg-[#CCFBF1] px-2.5 py-0.5 text-[11px] font-extrabold text-[#115E59]">
                      附带{selected.onHitBuff.label}
                    </span>
                  )}
                  {selected.prioritizeAir && (
                    <span className="rounded-full bg-[#E0F2FE] px-2.5 py-0.5 text-[11px] font-extrabold text-[#0369A1]">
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
              <span className="mb-1 flex items-center gap-1 text-[11px] font-bold text-[#8C6D56]">
                <Crosshair className="h-3.5 w-3.5 text-[#D97706]" />
                默认朝右攻击范围
              </span>
              <AttackRangeGrid operator={selected} />
            </div>
          </div>

          {/* Core Stats Grid */}
          <div>
            <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-black tracking-wide text-[#8C6D56]">
              <Shield className="h-4 w-4 text-[#E59856]" />
              基础作战面板
            </h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: '生命上限', value: selected.maxHp },
                {
                  label: selected.damageType === 'heal' ? '基础治疗量' : '基础攻击力',
                  value: selected.atk,
                },
                { label: '物理防御', value: selected.def },
                { label: '法术抗性', value: `${selected.res}%` },
                { label: '阻挡数', value: selected.blockCount },
                { label: '部署费用', value: selected.cost },
                { label: '攻击间隔', value: `${selected.attackInterval}s` },
                { label: '再部署时间', value: `${selected.redeployTime}s` },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-2xl border-2 border-[#F3E1CC] bg-[#FFF8EE] px-3.5 py-2.5"
                >
                  <div className="text-[11px] font-bold text-[#8C6D56]">{stat.label}</div>
                  <div className="tabular-nums mt-0.5 text-base font-black text-[#4A3728]">
                    {stat.value}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Multi-skill Slots Showcase */}
          <div>
            <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-black tracking-wide text-[#8C6D56]">
              <Swords className="h-4 w-4 text-[#D97706]" />
              已装配技能槽位（支持多技能并发充能）
            </h3>
            <div className="space-y-2.5">
              {selected.skills.map((skill, idx) => (
                <div
                  key={skill.id}
                  className="rounded-2xl border-2 border-[#EEDCC5] bg-[#FFF8EE] p-4"
                >
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#FEF08A] text-xs font-black text-[#92400E]">
                        S{idx + 1}
                      </span>
                      <span className="flex items-center gap-1 text-sm font-black text-[#4A3728]">
                        <Sparkles className="h-4 w-4 text-[#F59E0B]" />
                        {skill.name}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                      <span className="rounded-lg bg-[#E0F2FE] px-2 py-0.5 text-[#0369A1]">
                        {SP_TYPE_LABELS[skill.spType]}
                      </span>
                      <span className="rounded-lg bg-[#FCE7F3] px-2 py-0.5 text-[#9D174D]">
                        {TRIGGER_LABELS[skill.triggerType]}
                      </span>
                      <span className="tabular-nums rounded-lg bg-[#FEF3C7] px-2 py-0.5 text-[#92400E]">
                        初动 {skill.initSp} / 消耗 {skill.maxSp}
                      </span>
                      {skill.duration > 0 && (
                        <span className="tabular-nums rounded-lg bg-[#ECFDF5] px-2 py-0.5 text-[#065F46]">
                          持续 {skill.duration}s
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="text-xs font-medium leading-relaxed text-[#6B4F3B]">
                    {skill.description}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Voice Line Slots Showcase (Module F §3.3) */}
          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-xs font-black tracking-wide text-[#8C6D56]">
                <Mic className="h-4 w-4 text-[#FB7185]" />
                角色语音槽位预留（VO Slots · 点击试听/预览台词）
              </h3>
              <span className="rounded-full bg-[#F3E1CC]/70 px-2.5 py-0.5 text-[10px] font-bold text-[#8C6D56]">
                {selected.voiceLines ? '已配置台词槽位' : '待实装语音台词'}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {VO_SLOT_META.map(({ slot, label }) => {
                const entry = selected.voiceLines?.[slot];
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
                    className={`flex items-start justify-between gap-2 rounded-2xl border-2 p-3 text-left transition ${
                      !entry
                        ? 'cursor-not-allowed border-[#EDE0D0] bg-[#FAF4EC]/60 opacity-55'
                        : isActive
                          ? 'cursor-pointer border-[#FB7185] bg-[#FFF1F2] shadow-xs'
                          : 'cursor-pointer border-[#EEDCC5] bg-[#FFF8EE] hover:border-[#F59E0B]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-[11px] font-black text-[#5C3D2E]">
                        <span>{label}</span>
                        <span className="rounded bg-[#FFFDF9] px-1.5 py-0.2 text-[9px] font-bold text-[#9A5B25]">
                          {entry?.audioUrl ? '音频就绪' : entry ? '静默预留' : '未配置'}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-[11px] font-medium text-[#785A43]">
                        {entry ? `“${entry.text}”` : '等待补充角色台词与音频文件'}
                      </p>
                    </div>
                    <Volume2
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        isActive ? 'text-[#E11D48]' : 'text-[#A17C5E]'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
