import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { UI_TRICKCAL_KIT } from '../assets/uiAssets';

type BiscuitTone = 'caramel' | 'berry' | 'mint' | 'lavender' | 'cream';
type BiscuitSize = 'xs' | 'sm' | 'md' | 'lg';
type MacaronTone = 'cream' | 'honey' | 'berry' | 'mint' | 'lavender';
type MacaronSize = 'sm' | 'md';
type RibbonTone = 'caramel' | 'berry' | 'lavender';

const BISCUIT_TONE_CLASS: Record<BiscuitTone, string> = {
  caramel: 'trickcal-biscuit-caramel',
  berry: 'trickcal-biscuit-berry',
  mint: 'trickcal-biscuit-mint',
  lavender: 'trickcal-biscuit-lavender',
  cream: 'trickcal-biscuit-cream',
};

const BISCUIT_SIZE_CLASS: Record<BiscuitSize, string> = {
  xs: 'px-2.5 py-1 text-xs font-black gap-1',
  sm: 'px-3.5 py-1.5 text-xs font-black gap-1.5',
  md: 'px-4 py-2 text-sm font-black gap-2',
  lg: 'px-7 py-2.5 text-base font-black gap-2.5',
};

const MACARON_IDLE_TONE: Record<MacaronTone, string> = {
  cream: 'border-[#C8A17B] bg-gradient-to-b from-[#FFFDF9] to-[#FCEBD2] text-[#5C3B28]',
  honey: 'border-[#D6A154] bg-gradient-to-b from-[#FEF9C3] to-[#FDE68A] text-[#78350F]',
  berry: 'border-[#E295A8] bg-gradient-to-b from-[#FFF1F2] to-[#FECDD3] text-[#9F1239]',
  mint: 'border-[#73BFA0] bg-gradient-to-b from-[#ECFDF5] to-[#A7F3D0] text-[#065F46]',
  lavender: 'border-[#AE95D9] bg-gradient-to-b from-[#F5F3FF] to-[#DDD6FE] text-[#5B21B6]',
};

const MACARON_ACTIVE_TONE: Record<MacaronTone, string> = {
  cream: 'border-[#D69D4E] bg-gradient-to-b from-[#FEF08A] to-[#F59E0B] text-[#451A03] ring-2 ring-[#FDE68A]',
  honey: 'border-[#D69D4E] bg-gradient-to-b from-[#FDE047] to-[#F59E0B] text-[#451A03] ring-2 ring-[#FEF08A]',
  berry: 'border-[#E0758E] bg-gradient-to-b from-[#FDA4AF] to-[#FB7185] text-white ring-2 ring-[#FECDD3]',
  mint: 'border-[#48B088] bg-gradient-to-b from-[#6EE7B7] to-[#10B981] text-[#064E3B] ring-2 ring-[#A7F3D0]',
  lavender: 'border-[#9676CC] bg-gradient-to-b from-[#C4B5FD] to-[#8B5CF6] text-white ring-2 ring-[#DDD6FE]',
};

const MACARON_SIZE_CLASS: Record<MacaronSize, string> = {
  sm: 'h-9 w-9 p-1.5 text-xs',
  md: 'h-10 w-10 p-1.5 text-xs',
};

const RIBBON_ACTIVE_TONE: Record<RibbonTone, string> = {
  caramel: 'bg-gradient-to-b from-[#FEF08A] via-[#FDE68A] to-[#F9B872] text-[#4A2A1B]',
  berry: 'bg-gradient-to-b from-[#FFE4E8] via-[#FECDD3] to-[#F9A8B8] text-[#6D1F35]',
  lavender: 'bg-gradient-to-b from-[#F5F3FF] via-[#EDE9FE] to-[#DDD6FE] text-[#4C1D95]',
};

/**
 * Striped cream-and-caramel bakery awning top bar with hanging scalloped fringe
 * and optional corner pink ribbon bows + honey sparkle star.
 */
export function TrickcalAwningHeader({
  left,
  center,
  right,
  compact = false,
  showCornerBows = true,
  showStar = false,
  className = '',
}: {
  left: ReactNode;
  center?: ReactNode;
  right?: ReactNode;
  compact?: boolean;
  showCornerBows?: boolean;
  showStar?: boolean;
  className?: string;
}) {
  const paddingClass = compact
    ? showCornerBows
      ? 'px-4 py-1.5 sm:px-5 xl:px-11'
      : 'px-4 py-1.5 sm:px-5'
    : showCornerBows
      ? 'px-5 py-2.5 sm:px-7 xl:px-12'
      : 'px-5 py-2.5 sm:px-7';

  return (
    <header
      className={`trickcal-awning-bar z-30 flex items-center justify-between gap-3 backdrop-blur-md ${paddingClass} ${className}`}
    >
      {showCornerBows && (
        <>
          <img
            src={UI_TRICKCAL_KIT.awningBow}
            alt=""
            aria-hidden="true"
            draggable={false}
            className="pointer-events-none absolute -bottom-2.5 left-1.5 z-20 hidden h-9 w-auto -rotate-12 select-none drop-shadow-xs xl:block"
          />
          <img
            src={UI_TRICKCAL_KIT.awningBow}
            alt=""
            aria-hidden="true"
            draggable={false}
            className="pointer-events-none absolute -bottom-2.5 right-1.5 z-20 hidden h-9 w-auto scale-x-[-1] rotate-12 select-none drop-shadow-xs xl:block"
          />
        </>
      )}
      {showStar && (
        <img
          src={UI_TRICKCAL_KIT.awningStar}
          alt=""
          aria-hidden="true"
          draggable={false}
          className="pointer-events-none absolute top-0.5 left-[29%] z-10 hidden h-5 w-auto select-none opacity-90 xl:block"
        />
      )}
      <div className="relative z-10 flex min-w-0 items-center gap-2.5 sm:gap-3">{left}</div>
      {center && (
        <div className="relative z-10 flex shrink-0 items-center justify-center">{center}</div>
      )}
      {right && (
        <div className="relative z-10 flex shrink-0 flex-wrap items-center justify-end gap-1.5 sm:gap-2">
          {right}
        </div>
      )}
    </header>
  );
}

/**
 * Stitched cream journal sheet container with optional diagonal washi tape strips
 * and corner whipped-cream strawberry ornament.
 */
export function TrickcalJournalCard({
  children,
  washi = 'none',
  berryCorner = false,
  as = 'div',
  className = '',
}: {
  washi?: 'none' | 'pink' | 'mint' | 'both';
  berryCorner?: boolean;
  as?: 'div' | 'section';
  className?: string;
  children?: ReactNode;
}) {
  const Tag = as;
  const showPink = washi === 'pink' || washi === 'both';
  const showMint = washi === 'mint' || washi === 'both';

  return (
    <Tag className={`trickcal-journal-sheet ${className}`}>
      {showPink && (
        <img
          src={UI_TRICKCAL_KIT.washiPink}
          alt=""
          aria-hidden="true"
          draggable={false}
          className="pointer-events-none absolute -top-3 left-5 z-20 h-7 w-auto -rotate-6 select-none opacity-95 drop-shadow-xs"
        />
      )}
      {showMint && (
        <img
          src={UI_TRICKCAL_KIT.washiMint}
          alt=""
          aria-hidden="true"
          draggable={false}
          className="pointer-events-none absolute -top-3 right-5 z-20 h-7 w-auto rotate-6 select-none opacity-95 drop-shadow-xs"
        />
      )}
      {berryCorner && (
        <img
          src={UI_TRICKCAL_KIT.creamBerryCorner}
          alt=""
          aria-hidden="true"
          draggable={false}
          className="pointer-events-none absolute -right-2 -bottom-2 z-20 h-11 w-auto select-none drop-shadow-sm"
        />
      )}
      {children}
    </Tag>
  );
}

/**
 * Plump 3D cocoa-outlined biscuit CTA button in five bakery flavor tones.
 */
export function TrickcalBiscuitButton({
  children,
  tone = 'cream',
  size = 'md',
  pill = false,
  shine = false,
  type = 'button',
  disabled,
  className = '',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: BiscuitTone;
  size?: BiscuitSize;
  pill?: boolean;
  shine?: boolean;
}) {
  return (
    <button
      type={type}
      disabled={disabled}
      className={`trickcal-biscuit-btn inline-flex items-center justify-center ${
        pill ? 'rounded-full' : 'rounded-2xl'
      } ${BISCUIT_TONE_CLASS[tone]} ${BISCUIT_SIZE_CLASS[size]} ${
        shine && !disabled ? 'dessert-btn-shine' : ''
      } ${disabled ? 'cursor-not-allowed opacity-55' : 'cursor-pointer'} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

/**
 * Circular glazed macaron utility button breaking up rectilinear button clusters.
 */
export function TrickcalMacaronButton({
  children,
  tone = 'cream',
  active = false,
  size = 'md',
  type = 'button',
  disabled,
  className = '',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: MacaronTone;
  active?: boolean;
  size?: MacaronSize;
}) {
  return (
    <button
      type={type}
      disabled={disabled}
      className={`trickcal-macaron-btn inline-flex shrink-0 items-center justify-center font-black ${
        MACARON_SIZE_CLASS[size]
      } ${active ? MACARON_ACTIVE_TONE[tone] : MACARON_IDLE_TONE[tone]} ${
        disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'
      } ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

/**
 * Bookmark-shaped candy ribbon navigation tab with pressed state indicator.
 */
export function TrickcalRibbonTab({
  children,
  active = false,
  tone = 'caramel',
  type = 'button',
  disabled,
  className = '',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  active?: boolean;
  tone?: RibbonTone;
}) {
  return (
    <button
      type={type}
      disabled={disabled}
      aria-pressed={active}
      className={`trickcal-ribbon-tab inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-black ${
        active
          ? `trickcal-ribbon-tab-active ${RIBBON_ACTIVE_TONE[tone]}`
          : 'hover:text-[#553328]'
      } ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'} ${className}`}
      {...rest}
    >
      <span
        aria-hidden="true"
        className={`h-2 w-2 shrink-0 rounded-full border border-[#B88B68]/65 ${
          active ? 'bg-[#FFFDF9]' : 'bg-[#FDE68A]'
        }`}
      />
      <span>{children}</span>
    </button>
  );
}
