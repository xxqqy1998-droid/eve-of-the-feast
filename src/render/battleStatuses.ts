import type { BuffInstance, SkillInstance } from '../core/types';

export const BATTLE_STATUS_STYLES = {
  freeze: { label: '冻结', color: 0x246594, tint: 0xb2deff },
  chill: { label: '寒冷', color: 0x164348, tint: 0xd9f2ff },
  stun: { label: '眩晕', color: 0x914700 },
  bind: { label: '束缚', color: 0x166c59 },
  sleep: { label: '沉睡', color: 0x5055a7 },
  levitate: { label: '浮空', color: 0x086c9a },
  burn: { label: '灼烧', color: 0xb84a17, tint: 0xffbe89 },
  poison: { label: '中毒', color: 0x6c3da3, tint: 0xcbb5ff },
  dot: { label: '持续伤害', color: 0xa22d52 },
  slow: { label: '减速', color: 0x17669a },
  fragile: { label: '易伤', color: 0xa32d57 },
  down: { label: '属性降低', color: 0xa43d4a },
  stack: { label: '叠层', color: 0x8e4b12 },
  shield: { label: '护盾', color: 0x275872 },
  skill: { label: '技能生效', color: 0x6d3e9d },
  heal: { label: '持续恢复', color: 0x27744e },
  conceal: { label: '隐匿 / 保护', color: 0x61509a },
  reveal: { label: '反隐 / 显形', color: 0x117080 },
  up: { label: '增益', color: 0x22674f },
} as const;

export type BattleStatusKind = keyof typeof BATTLE_STATUS_STYLES;

interface StatusSource {
  buffId?: string;
  label: string;
  remaining: number;
  color?: string;
  stacks?: BuffInstance['stacks'];
}

export interface BattleStatus {
  kind: BattleStatusKind;
  sources: StatusSource[];
}

interface StatusUnit {
  buffs: readonly BuffInstance[];
  shield: number;
  skills?: readonly SkillInstance[];
}

const PRIORITY = Object.keys(BATTLE_STATUS_STYLES) as BattleStatusKind[];

export function collectBattleStatuses(
  unit: StatusUnit,
  extra: Partial<Record<BattleStatusKind, string>> = {},
): BattleStatus[] {
  const byKind = new Map<BattleStatusKind, StatusSource[]>();
  const add = (kind: BattleStatusKind, source: StatusSource) => {
    const sources = byKind.get(kind);
    if (sources) sources.push(source);
    else byKind.set(kind, [source]);
  };

  for (const buff of unit.buffs) {
    if (buff.remaining <= 0) continue;
    const fx = buff.effects;
    const source = { buffId: buff.id, label: buff.label, remaining: buff.remaining, color: buff.color, stacks: buff.stacks };
    if (buff.elementalType === 'frost' || buff.id === 'buff-elemental-frost-chill') {
      add('chill', source);
      continue;
    }
    const kinds: BattleStatusKind[] = [];
    if (fx.freeze) kinds.push('freeze');
    if (fx.stun) kinds.push('stun');
    if (fx.bind) kinds.push('bind');
    if (fx.sleep) kinds.push('sleep');
    if (fx.levitate) kinds.push('levitate');
    if ((fx.dotPerSec ?? 0) > 0) {
      kinds.push(buff.dotVisual === 'burn' ? 'burn' : buff.dotVisual === 'poison' ? 'poison' : 'dot');
    }
    if ((fx.moveSpeedMultiplier ?? 1) < 1) kinds.push('slow');
    if ((fx.fragile ?? 0) > 0 || (fx.physicalFragile ?? 0) > 0 || (fx.artsFragile ?? 0) > 0) kinds.push('fragile');
    if ((fx.hotPerSec ?? 0) > 0) kinds.push('heal');
    if (fx.camouflage || fx.invulnerable || fx.untargetable) kinds.push('conceal');
    if (fx.reveal) kinds.push('reveal');
    if ((buff.stacks?.count ?? 0) > 0) kinds.push('stack');
    if ((buff.shieldRemaining ?? 0) > 0) kinds.push('shield');

    const stats = [
      (fx.atkMultiplier ?? 1) - 1, (fx.defMultiplier ?? 1) - 1, fx.aspdBonus ?? 0,
      fx.atkFlat ?? 0, fx.atkPct ?? 0, fx.defFlat ?? 0, fx.defPct ?? 0, fx.resFlat ?? 0,
      fx.maxHpFlat ?? 0, fx.blockCountBonus ?? 0, fx.defPenFlat ?? 0, fx.defPenPct ?? 0,
      fx.resPenFlat ?? 0, fx.resPenPct ?? 0, fx.physicalDodge ?? 0, fx.artsDodge ?? 0,
      fx.tauntLevelFlat ?? 0, fx.weightFlat ?? 0,
    ];
    if (stats.some((value) => value < 0)) kinds.push('down');
    if (!kinds.includes('stack') &&
      (stats.some((value) => value > 0) || (fx.moveSpeedMultiplier ?? 1) > 1)) kinds.push('up');
    if (kinds.length === 0 && !fx.shieldAmount) kinds.push('up');
    for (const kind of kinds) add(kind, source);
  }

  if (unit.shield > 0 && !byKind.has('shield')) add('shield', { label: '护盾', remaining: Infinity });
  for (const skill of unit.skills ?? []) {
    if (skill.isActive && skill.activeRemaining > 0) {
      const label = skill.def.isPermanent ? `${skill.def.name} · 永续` : skill.def.name;
      add('skill', { label, remaining: skill.activeRemaining });
    }
  }
  for (const kind of PRIORITY) {
    const label = extra[kind];
    if (label) add(kind, { label, remaining: Infinity });
  }
  return PRIORITY.flatMap((kind) => {
    const sources = byKind.get(kind);
    return sources ? [{ kind, sources }] : [];
  });
}

export function getBattleStatusTint(statuses: readonly BattleStatus[]): number {
  if (statuses.some(({ kind }) => kind === 'freeze')) return BATTLE_STATUS_STYLES.freeze.tint;
  // When both are active, keep the burn tint. Both icons stay in the row.
  if (statuses.some(({ kind }) => kind === 'burn')) return BATTLE_STATUS_STYLES.burn.tint;
  if (statuses.some(({ kind }) => kind === 'poison')) return BATTLE_STATUS_STYLES.poison.tint;
  if (statuses.some(({ kind }) => kind === 'chill')) return BATTLE_STATUS_STYLES.chill.tint;
  return 0xffffff;
}

export function getFullBattleStack(statuses: readonly BattleStatus[], buffId?: string): StatusSource | undefined {
  return statuses.find(({ kind }) => kind === 'stack')?.sources.find(
    (source) => (buffId === undefined || source.buffId === buffId) &&
      source.stacks && source.stacks.max > 0 && source.stacks.count >= source.stacks.max,
  );
}
