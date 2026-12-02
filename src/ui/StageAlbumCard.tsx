import type { ReactNode } from 'react';

const themes = {
  main: {
    frame: 'border-[#E6C196] hover:border-[#B85E24]',
    cover: 'bg-[#6F391F]',
    gradient: 'from-[#352014]/95 via-[#352014]/35',
    badge: 'border-[#F9D8A7]/70 bg-[#743B1F]/90 text-[#FFF4DA]',
    footer: 'border-[#F3E1CC] text-[#92400E]',
    button: 'from-[#A65322] to-[#C77C32]',
  },
  story: {
    frame: 'border-[#D8B4FE] hover:border-[#9333EA]',
    cover: 'bg-[#2E1065]',
    gradient: 'from-[#1E0B36]/90 via-[#1E0B36]/30',
    badge: 'border-[#E9D5FF]/60 bg-[#4C1D95]/85 text-[#F3E8FF]',
    footer: 'border-[#F3E8FF] text-[#7E22CE]',
    button: 'from-[#9333EA] to-[#C026D3]',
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
      className={`dessert-btn-jelly group flex cursor-pointer flex-col overflow-hidden rounded-3xl border-3 bg-[#FFFDF9] text-left shadow-md transition hover:shadow-xl ${palette.frame}`}
    >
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
        <div className={`flex flex-wrap items-center justify-between gap-2 border-t pt-3 ${palette.footer}`}>
          <span className="tabular-nums text-xs font-black">{progressLabel}</span>
          <span className={`shrink-0 rounded-xl bg-gradient-to-r px-3.5 py-1 text-xs font-black text-white shadow-xs ${palette.button}`}>{actionLabel} →</span>
        </div>
      </div>
    </button>
  );
}
