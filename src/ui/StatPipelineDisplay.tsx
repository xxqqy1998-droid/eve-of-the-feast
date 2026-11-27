import { SOURCE_KIND_LABELS, type ComputedStatDetail } from '../core/StatPipeline';
import {
  formatSourceContribution,
  getToneTextClass,
  STAT_DISPLAY_NAMES,
} from './statFormatters';

export function StatBreakdownList({
  details,
  compact = false,
}: {
  details: ComputedStatDetail[];
  compact?: boolean;
}) {
  const modified = details.filter((d) => d.sources.length > 0);
  if (modified.length === 0) {
    return (
      <div className="rounded-xl border border-[#EEDCC5] bg-[#FFF8EE]/80 px-2.5 py-2 text-[10px] font-semibold text-[#8C6D56]">
        当前全部属性均处于基础值，暂无激活增益或减益修饰器。
      </div>
    );
  }

  return (
    <div className={`space-y-1.5 ${compact ? 'text-[10px]' : 'text-[11px]'}`}>
      {modified.map((detail) => {
        const isRate = detail.stat === 'retreatRefundRate';
        const suffix = detail.stat === 'redeployTime' ? 's' : detail.stat === 'res' || isRate ? '%' : '';
        const baseShown = isRate ? Math.round(detail.base * 100) : detail.base;
        const finalShown = isRate ? Math.round(detail.final * 100) : detail.final;

        return (
          <div
            key={detail.stat}
            className="rounded-xl border border-[#EEDCC5] bg-[#FFFDF9]/90 px-2.5 py-1.5"
          >
            <div className="flex items-center justify-between gap-2 font-black">
              <span className="text-[#5C3D2E]">{STAT_DISPLAY_NAMES[detail.stat] ?? detail.stat}</span>
              <span className="tabular-nums">
                <span className="text-[#9C826C]">
                  {baseShown}
                  {suffix}
                </span>
                <span className="mx-1 text-[#B45309]">→</span>
                <span className={getToneTextClass(detail.tone)}>
                  {finalShown}
                  {suffix}
                </span>
              </span>
            </div>
            <div className="mt-1 flex flex-wrap gap-1">
              {detail.sources.map((src) => (
                <span
                  key={src.id}
                  className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-bold ${
                    detail.tone === 'debuff'
                      ? 'bg-[#FFE4E6] text-[#9F1239]'
                      : 'bg-[#D1FAE5] text-[#065F46]'
                  }`}
                >
                  <span className="opacity-75">[{SOURCE_KIND_LABELS[src.sourceKind]}]</span>
                  <span>{src.sourceLabel}</span>
                  <span className="tabular-nums font-black">
                    {formatSourceContribution(src, isRate)}
                  </span>
                </span>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
