import type { OffsetPos } from '../data/types';

export function AttackRangeGrid({ range, skill = false }: { range: readonly OffsetPos[]; skill?: boolean }) {
  const minDx = Math.min(0, ...range.map((r) => r.dx));
  const maxDx = Math.max(0, ...range.map((r) => r.dx));
  const minDy = Math.min(0, ...range.map((r) => r.dy));
  const maxDy = Math.max(0, ...range.map((r) => r.dy));

  const cols: number[] = [];
  for (let x = minDx; x <= maxDx; x++) cols.push(x);
  const rows: number[] = [];
  for (let y = minDy; y <= maxDy; y++) rows.push(y);

  const rangeSet = new Set(range.map((r) => `${r.dx},${r.dy}`));
  const label = skill ? '技能范围' : '攻击范围';

  return (
    <div role="img" aria-label={label} className="inline-flex flex-col gap-0.5 rounded-xl bg-[#FDEBD2]/55 p-1.5">
      {rows.map((dy) => (
        <div key={dy} className="flex gap-0.5">
          {cols.map((dx) => {
            const isSelf = dx === 0 && dy === 0;
            const inRange = rangeSet.has(`${dx},${dy}`);
            return (
              <div
                key={`${dx},${dy}`}
                className={`flex h-4 w-4 items-center justify-center rounded-[4px] text-[8px] font-black ${
                  isSelf
                    ? 'border border-[#5C3D2E] bg-[#FAD6A5] text-[#5C3D2E]'
                    : inRange
                      ? skill ? 'border border-[#8B5CF6] bg-[#DDD6FE] text-[#6D28D9]' : 'border border-[#F59E0B] bg-[#FEF08A] text-[#92400E]'
                      : 'bg-[#FFFDF9]/75 text-transparent'
                }`}
                title={isSelf ? '干员站位' : inRange ? label : ''}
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
