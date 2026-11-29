import { useId } from 'react';
import type { OperatorRarity } from '../data/types';

export interface RarityStarsBadgeProps {
  rarity: OperatorRarity;
  size?: 'sm' | 'lg';
}

/**
 * Multi-tier SVG star emblem badge with clear material differentiation:
 * - ★1: Matte honey-caramel biscuit star
 * - ★2: Glossy champagne-rose enamel stars with specular facets
 * - ★3: Imperial 24k prism-cut crimson-gold jewel crown crest with flanking flares
 */
export function RarityStarsBadge({ rarity, size = 'sm' }: RarityStarsBadgeProps) {
  const uid = useId();
  const gradId = `${uid}-star-grad-${rarity}`;
  const starW = size === 'lg' ? 24 : 15;
  const gap = 3;
  const totalW = rarity * starW + (rarity - 1) * gap + (rarity === 3 ? 12 : 4);
  const viewH = 26;

  const pillClass =
    rarity >= 3
      ? 'border-[#FACC15] bg-gradient-to-r from-[#3B0A16]/95 via-[#6E182B]/95 to-[#3B0A16]/95 shadow-[0_0_12px_rgba(250,204,21,0.48)]'
      : rarity === 2
        ? 'border-[#F472B6]/80 bg-gradient-to-r from-[#FFF1F2] via-[#FFFDF9] to-[#FEF3C7] shadow-2xs'
        : 'border-[#D9A773]/80 bg-[#FEF6E8]/92';

  const pxClass = size === 'lg' ? 'px-3 py-1' : 'px-2 py-0.5';

  return (
    <span
      className={`inline-flex items-center rounded-full border ${pillClass} ${pxClass}`}
      aria-label={`${rarity} 星稀有度`}
    >
      <svg
        width={totalW}
        height={size === 'lg' ? 24 : 16}
        viewBox={`0 0 ${totalW} ${viewH}`}
        className="overflow-visible"
      >
        <defs>
          {rarity === 1 && (
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FDE68A" />
              <stop offset="55%" stopColor="#D97706" />
              <stop offset="100%" stopColor="#92400E" />
            </linearGradient>
          )}
          {rarity === 2 && (
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFFBEB" />
              <stop offset="38%" stopColor="#FDE047" />
              <stop offset="78%" stopColor="#F472B6" />
              <stop offset="100%" stopColor="#DB2777" />
            </linearGradient>
          )}
          {rarity >= 3 && (
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="28%" stopColor="#FEF08A" />
              <stop offset="65%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#E11D48" />
            </linearGradient>
          )}
        </defs>

        {rarity >= 3 && (
          <>
            <path d="M3 13 L4.5 9.5 L6 13 L4.5 16.5 Z" fill="#FEF08A" opacity="0.95" />
            <path
              d={`M${totalW - 3} 13 L${totalW - 4.5} 9.5 L${totalW - 6} 13 L${totalW - 4.5} 16.5 Z`}
              fill="#FEF08A"
              opacity="0.95"
            />
          </>
        )}

        {Array.from({ length: rarity }, (_, idx) => {
          const offsetX = (rarity === 3 ? 6 : 2) + idx * (starW + gap) + starW / 2;
          const isCenterHero = rarity === 3 && idx === 1;
          const scale = isCenterHero ? 1.18 : rarity === 3 ? 0.96 : 0.92;
          const stroke = rarity >= 3 ? '#78350F' : rarity === 2 ? '#BE185D' : '#78350F';

          return (
            <g
              key={idx}
              transform={`translate(${offsetX}, 13) scale(${scale})`}
              style={
                rarity >= 3
                  ? { filter: 'drop-shadow(0 0 4px rgba(250, 204, 21, 0.85))' }
                  : undefined
              }
            >
              <polygon
                points="0,-9 2.6,-3.2 8.8,-2.6 4.1,1.7 5.5,7.9 0,4.6 -5.5,7.9 -4.1,1.7 -8.8,-2.6 -2.6,-3.2"
                fill={`url(#${gradId})`}
                stroke={stroke}
                strokeWidth="1.05"
                strokeLinejoin="round"
              />
              {rarity >= 2 && (
                <polygon
                  points="0,-8.1 -2.2,-3.0 -7.6,-2.4 -1.4,0.6 0,-0.4"
                  fill="#FFFFFF"
                  opacity={rarity >= 3 ? '0.68' : '0.48'}
                />
              )}
              {rarity >= 3 && (
                <polygon
                  points="0,-4.2 1.2,-1.1 4.2,0 1.2,1.1 0,4.2 -1.2,1.1 -4.2,0 -1.2,-1.1"
                  fill="#FFFDF9"
                />
              )}
            </g>
          );
        })}
      </svg>
    </span>
  );
}
