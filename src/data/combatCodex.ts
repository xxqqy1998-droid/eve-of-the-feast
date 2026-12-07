import { computeEnemyStats } from '../core/StatPipeline';
import { getElementalInjuryRule } from '../core/ElementalInjury';
import { buildChallengeStageModifiers } from '../core/stageEnemyModifiers';
import { ENEMIES } from './enemies';
import { ROLE_SHORT_LABELS } from './labels';
import { OPERATORS } from './operators';
import { applyChallengeModifier } from './stageEditor';
import { STAGES } from './stages';
import { getArchetype } from './archetypes';
import type {
  BuffEffect,
  DamageType,
  ElementalBuildupSpec,
  ElementalInjuryType,
  ElementalToleranceConfig,
  EnemyDef,
  OperatorDef,
  SpawnWaveItem,
  StageDef,
} from './types';

export const DAMAGE_LABELS: Record<DamageType, string> = { physical: '物理', arts: '法术', true: '真实', heal: '治疗' };

const stageVariants = STAGES.flatMap((stage) => stage.challengeRule ? [stage, applyChallengeModifier(stage)] : [stage]);

export interface EnemyAppearance {
  stage: StageDef;
  spawns: SpawnWaveItem[];
  inLaterWaves: boolean;
}

function getEnemyAppearances(enemy: EnemyDef): EnemyAppearance[] {
  return stageVariants.flatMap((stage) => {
    const spawns = stage.spawns.filter((spawn) => spawn.enemyId === enemy.id);
    const inLaterWaves = stage.annihilationRule?.waveTemplates.some((wave) =>
      wave.bossEnemyId === enemy.id || wave.entries.some((entry) => entry.enemyId === enemy.id),
    ) ?? false;
    return spawns.length || inLaterWaves ? [{ stage, spawns, inLaterWaves }] : [];
  });
}

export function getCodexEnemyStats(enemy: EnemyDef, stage?: StageDef) {
  return computeEnemyStats(enemy, stage ? buildChallengeStageModifiers(stage) : []);
}

const enemyEntries = ENEMIES.map((enemy) => ({ enemy, appearances: getEnemyAppearances(enemy) }));

export type CombatCodexEntry = {
  kind: 'enemy';
  unit: EnemyDef;
  appearances: EnemyAppearance[];
  searchText: string;
} | {
  kind: 'operator';
  unit: OperatorDef;
  searchText: string;
};

export const COMBAT_CODEX: readonly CombatCodexEntry[] = [
  ...enemyEntries.sort((a, b) => Number(b.enemy.id.startsWith('enemy-boss-')) - Number(a.enemy.id.startsWith('enemy-boss-')))
    .map(({ enemy, appearances }) => ({
      kind: 'enemy' as const,
      unit: enemy,
      appearances,
      searchText: [enemy.name, enemy.id, enemy.onHitBuff?.label,
        ...(enemy.activeSkills ?? []).map((skill) => `${skill.name} ${skill.description}`),
        enemy.aura?.debuff.label,
        enemy.phaseMechanic?.selfBuff.label, enemy.phaseMechanic?.overheatBuff.label,
        ...appearances.flatMap(({ stage }) => [stage.code, stage.name])].join(' '),
    })),
  ...OPERATORS.map((unit) => ({
    kind: 'operator' as const,
    unit,
    searchText: [unit.name, unit.id, unit.codename, unit.title, ROLE_SHORT_LABELS[unit.role],
      getArchetype(unit.archetypeId ?? '')?.name, ...unit.skills.map((skill) => skill.name),
      ...(unit.talents ?? []).map((talent) => talent.name)].join(' '),
  })),
];

function normalizeSearch(text: string): string {
  return text.normalize('NFKC').toLowerCase().replace(/[·「」・]/g, '').trim();
}

export function matchesCodexEntry(entry: CombatCodexEntry, query: string): boolean {
  const haystack = normalizeSearch(entry.searchText);
  return normalizeSearch(query).split(/\s+/).every((term) => haystack.includes(term));
}

export const numberText = (value: number) => Number(value.toFixed(2)).toLocaleString('zh-CN');
const signed = (value: number) => `${value > 0 ? '+' : ''}${numberText(value)}`;
export const percentText = (ratio: number) => `${numberText(ratio * 100)}%`;

export function describeBuffEffects(effects: BuffEffect): string[] {
  const lines: string[] = [];
  if (effects.stun) lines.push('眩晕，期间无法攻击或发动技能，并解除阻挡');
  if (effects.freeze) {
    lines.push('冻结，期间无法移动、攻击或发动技能，仍可阻挡');
    if (effects.freeze.physicalFragile) {
      lines.push(`冻结期间受到物理伤害 +${percentText(effects.freeze.physicalFragile)}`);
    }
  }
  if (effects.bind) lines.push('束缚');
  if (effects.sleep) lines.push('沉睡');
  if (effects.levitate) lines.push('浮空');
  if (effects.aspdBonus) lines.push(`攻速 ${signed(effects.aspdBonus)}`);
  if (effects.moveSpeedMultiplier !== undefined) lines.push(`移速 ×${numberText(effects.moveSpeedMultiplier)}`);
  if (effects.fragile) lines.push(`受到伤害 +${percentText(effects.fragile)}`);
  if (effects.physicalFragile) lines.push(`受到物理伤害 +${percentText(effects.physicalFragile)}`);
  if (effects.artsFragile) lines.push(`受到法术伤害 +${percentText(effects.artsFragile)}`);
  if (effects.dotPerSec) lines.push(`每秒 ${numberText(effects.dotPerSec)} 点${DAMAGE_LABELS[effects.dotDamageType ?? 'arts']}持续伤害`);
  if (effects.hotPerSec) lines.push(`每秒恢复 ${numberText(effects.hotPerSec)} 生命`);
  if (effects.hotPctPerSec) lines.push(`每秒恢复 ${percentText(effects.hotPctPerSec)} 最大生命`);
  if (effects.shieldAmount) lines.push(`护盾 ${numberText(effects.shieldAmount)}`);
  if (effects.elementalBuildup) lines.push(describeElementalBuildup(effects.elementalBuildup));
  return lines;
}

export function describeElementalBuildup(spec: ElementalBuildupSpec): string {
  const rule = getElementalInjuryRule(spec.type);
  const duration = spec.burstDuration ?? rule.defaultBurstDuration;
  return `附加 ${numberText(spec.amount)} 点${rule.label}累积，满条后触发 ${numberText(duration)} 秒${rule.burstLabel}`;
}

export function describeElementalTolerance(tolerance?: ElementalToleranceConfig): string[] {
  if (!tolerance) return [];
  const notes: string[] = [];
  if (tolerance.threshold !== undefined) {
    notes.push(`元素爆条阈值 ${numberText(tolerance.threshold)}`);
  }
  for (const [type, value] of Object.entries(tolerance.thresholdByType ?? {}) as [ElementalInjuryType, number | undefined][]) {
    if (value !== undefined) {
      notes.push(`${getElementalInjuryRule(type).label}爆条阈值 ${numberText(value)}`);
    }
  }
  if (tolerance.resistance) {
    notes.push(`元素累积抗性 ${percentText(tolerance.resistance)}`);
  }
  for (const [type, value] of Object.entries(tolerance.resistanceByType ?? {}) as [ElementalInjuryType, number | undefined][]) {
    if (value) {
      notes.push(`${getElementalInjuryRule(type).label}累积抗性 ${percentText(value)}`);
    }
  }
  if (tolerance.immuneTypes?.length) {
    notes.push(`免疫${tolerance.immuneTypes.map((type) => getElementalInjuryRule(type).label).join('、')}累积`);
  }
  return notes;
}

export function getCombatImmunities(unit: EnemyDef | OperatorDef): string[] {
  return [unit.immuneStun && '眩晕', unit.immuneFreeze && '冻结', unit.immuneBind && '束缚', unit.immuneSleep && '沉睡',
    unit.immuneSlow && '减速', unit.immuneLevitate && '浮空',
    ...(unit.elementalTolerance?.immuneTypes ?? []).map((type) => `${getElementalInjuryRule(type).label}累积`),
  ].filter((name): name is string => Boolean(name));
}
