import type { ReactNode } from 'react';
import { UI_TRICKCAL_KIT } from '../assets/uiAssets';

const themes = {
  main: {
    cover: 'bg-[#6F391F]',
    gradient: 'from-[#352014]/95 via-[#352014]/35',
    badge: 'border-[#F9D8A7]/70 bg-[#743B1F]/90 text-[#FFF4DA]',
    footer: 'border-[#E6CDB2]/80 text-[#7B523F]',
    button: 'from-[#FEF08A] via-[#FCD34D] to-[#F9B872] text-[#4A2A1B]',
    washi: UI_TRICKCAL_KIT.washiPink,
  },
  story: {
    cover: 'bg-[#2E1065]',
    gradient: 'from-[#1E0B36]/90 via-[#1E0B36]/30',
    badge: 'border-[#E9D5FF]/60 bg-[#4C1D95]/85 text-[#F3E8FF]',
    footer: 'border-[#E9D5FF]/80 text-[#6B21A8]',
    button: 'from-[#F5F3FF] via-[#EDE9FE] to-[#DDD6FE] text-[#4C1D95]',
    washi: UI_TRICKCAL_KIT.washiMint,
  },
};

export function StageAlbumCard({
  theme, coverUrl, title, subtitle, description, progressLabel, actionLabel, portrait, onOpen,
}: {
  theme: keyof typeof themes;
  coverUrl?: string;
  title: string;
  subtitle: string;
  description?: string;
  progressLabel: string;
  actionLabel: string;
  portrait?: ReactNode;
  onOpen: () => void;
}) {
  const palette = themes[theme];
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group relative flex cursor-pointer flex-col overflow-hidden rounded-[26px] border-[1.5px] border-[#C8A07A] bg-[#FFFDF8] text-left shadow-[0_4px_14px_rgba(166,123,91,0.16)] transition hover:-translate-y-1 hover:border-[#C69C78] hover:shadow-[0_8px_20px_rgba(166,123,91,0.22)]"
    >
      <img
        src={palette.washi}
        alt=""
        aria-hidden="true"
        draggable={false}
        className="pointer-events-none absolute top-2 right-3 z-20 h-6 w-auto rotate-12 select-none opacity-90 drop-shadow-xs"
      />
      <div className={`relative aspect-video w-full overflow-hidden ${palette.cover}`}>
        {coverUrl && (
          <img src={coverUrl} alt="" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100" draggable={false} />
        )}
        <div className={`absolute inset-0 bg-gradient-to-t to-transparent ${palette.gradient}`} />
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-5">
          <div className="min-w-0">
            <span className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-black ${palette.badge}`}>{subtitle}</span>
            <h3 className="mt-1.5 text-2xl font-black text-white drop-shadow">{title}</h3>
          </div>
          {portrait}
        </div>
      </div>
      <div className="flex w-full flex-1 flex-col justify-between gap-3 p-5">
        {description && <p className="text-xs leading-relaxed font-medium text-[#5C3D2E]">{description}</p>}
        <div className={`flex flex-wrap items-center justify-between gap-2 border-t border-dashed pt-3 ${palette.footer}`}>
          <span className="tabular-nums text-xs font-black">{progressLabel}</span>
          <span className={`shrink-0 rounded-full border-[1.5px] border-[#C8A07A] bg-gradient-to-b px-3.5 py-1 text-xs font-black shadow-[0_2px_8px_rgba(166,123,91,0.18)] ${palette.button}`}>{actionLabel} →</span>
        </div>
      </div>
    </button>
  );
}
