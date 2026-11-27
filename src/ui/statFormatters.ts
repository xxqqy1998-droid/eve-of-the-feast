import type { StatModifierBreakdown, StatTone } from '../core/StatPipeline';

export const STAT_DISPLAY_NAMES: Record<string, string> = {
  maxHp: '生命上限',
  atk: '攻击力',
  def: '物理防御',
  res: '法术抗性',
  aspd: '攻击速度',
  moveSpeed: '移动速度',
  blockCount: '阻挡数',
  weight: '重量',
  tauntLevel: '嘲讽等级',
  cost: '部署费用',
  redeployTime: '再部署时间',
  retreatRefundRate: '撤退返费率',
};

export function getToneTextClass(tone: StatTone): string {
  if (tone === 'buff') return 'text-[#059669]';
  if (tone === 'debuff') return 'text-[#E11D48]';
  return 'text-[#4A3728]';
}

export function getToneCardClass(tone: StatTone): string {
  if (tone === 'buff') return 'border-[#34D399]/80 bg-[#ECFDF5]/88';
  if (tone === 'debuff') return 'border-[#FDA4AF]/90 bg-[#FFF1F2]/88';
  return 'border-[#EEDCC5]/90 bg-[#FFFDF9]/82';
}

export function formatSourceContribution(src: StatModifierBreakdown, isPercentStat = false): string {
  const parts: string[] = [];
  if (src.flat !== 0) {
    const sign = src.flat > 0 ? '+' : '';
    parts.push(isPercentStat ? `${sign}${Math.round(src.flat * 100)}%` : `${sign}${src.flat}`);
  }
  if (src.additivePct !== 0) {
    const pct = Math.round(src.additivePct * 100);
    parts.push(`${pct > 0 ? '+' : ''}${pct}%`);
  }
  if (src.multiplier !== 1) {
    parts.push(`×${Number(src.multiplier.toFixed(2))}`);
  }
  return parts.join(' · ');
}
