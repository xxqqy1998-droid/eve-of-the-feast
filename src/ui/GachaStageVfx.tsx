import type { CSSProperties } from 'react';
import type { OperatorRarity } from '../data/types';

export interface GachaStageVfxProps {
  rarity: OperatorRarity;
  mode: 'reveal' | 'burst';
  /** Re-triggers entry flash/shockwave when advancing between pulls. */
  effectKey?: string;
}

/**
 * Full-viewport radial dissolve mask ensures rotating volumetric rays fade seamlessly
 * into the ambient stage well before touching viewport or element bounds (zero clipping).
 */
const FULL_STAGE_RADIAL_MASK: CSSProperties = {
  maskImage:
    'radial-gradient(circle at 50% 48%, rgba(0,0,0,1) 0%, rgba(0,0,0,0.88) 26%, rgba(0,0,0,0.36) 50%, rgba(0,0,0,0) 70%)',
  WebkitMaskImage:
    'radial-gradient(circle at 50% 48%, rgba(0,0,0,1) 0%, rgba(0,0,0,0.88) 26%, rgba(0,0,0,0.36) 50%, rgba(0,0,0,0) 70%)',
};

interface ParticleSpec {
  leftPct: number;
  topPct: number;
  sizePx: number;
  durSec: number;
  delaySec: number;
  kind: 'star' | 'orb';
}

const PARTICLES: readonly ParticleSpec[] = [
  { leftPct: 16, topPct: 72, sizePx: 14, durSec: 4.1, delaySec: 0.1, kind: 'star' },
  { leftPct: 24, topPct: 54, sizePx: 8, durSec: 3.6, delaySec: 0.9, kind: 'orb' },
  { leftPct: 29, topPct: 80, sizePx: 12, durSec: 4.8, delaySec: 0.4, kind: 'star' },
  { leftPct: 36, topPct: 62, sizePx: 10, durSec: 3.9, delaySec: 1.5, kind: 'orb' },
  { leftPct: 41, topPct: 75, sizePx: 16, durSec: 4.5, delaySec: 0.7, kind: 'star' },
  { leftPct: 47, topPct: 42, sizePx: 9, durSec: 3.4, delaySec: 1.9, kind: 'orb' },
  { leftPct: 54, topPct: 68, sizePx: 15, durSec: 4.2, delaySec: 0.2, kind: 'star' },
  { leftPct: 59, topPct: 48, sizePx: 8, durSec: 3.8, delaySec: 1.3, kind: 'orb' },
  { leftPct: 65, topPct: 76, sizePx: 13, durSec: 4.6, delaySec: 0.6, kind: 'star' },
  { leftPct: 71, topPct: 56, sizePx: 11, durSec: 4.0, delaySec: 1.7, kind: 'orb' },
  { leftPct: 77, topPct: 72, sizePx: 16, durSec: 4.9, delaySec: 0.3, kind: 'star' },
  { leftPct: 84, topPct: 60, sizePx: 9, durSec: 3.5, delaySec: 1.1, kind: 'orb' },
  { leftPct: 33, topPct: 38, sizePx: 11, durSec: 4.3, delaySec: 2.1, kind: 'star' },
  { leftPct: 68, topPct: 36, sizePx: 12, durSec: 4.4, delaySec: 2.4, kind: 'star' },
  { leftPct: 21, topPct: 34, sizePx: 7, durSec: 3.7, delaySec: 1.8, kind: 'orb' },
  { leftPct: 79, topPct: 38, sizePx: 7, durSec: 3.9, delaySec: 0.8, kind: 'orb' },
];

const VOLUMETRIC_PRIMARY_BEAMS: Record<OperatorRarity, string> = {
  1: 'conic-gradient(from 0deg, transparent 0deg, rgba(251,191,36,0.18) 28deg, transparent 58deg, transparent 120deg, rgba(253,230,138,0.15) 148deg, transparent 178deg, transparent 240deg, rgba(251,191,36,0.18) 268deg, transparent 300deg, transparent 360deg)',
  2: 'conic-gradient(from 0deg, transparent 0deg, rgba(244,114,182,0.28) 22deg, transparent 48deg, rgba(251,191,36,0.20) 76deg, transparent 102deg, transparent 132deg, rgba(244,114,182,0.28) 156deg, transparent 184deg, rgba(251,191,36,0.20) 212deg, transparent 240deg, transparent 268deg, rgba(244,114,182,0.26) 294deg, transparent 322deg, transparent 360deg)',
  3: 'conic-gradient(from 0deg, transparent 0deg, rgba(250,204,21,0.42) 18deg, rgba(251,113,133,0.18) 28deg, transparent 44deg, transparent 72deg, rgba(253,224,71,0.36) 90deg, rgba(249,115,22,0.20) 100deg, transparent 118deg, transparent 144deg, rgba(250,204,21,0.42) 162deg, rgba(251,113,133,0.18) 172deg, transparent 190deg, transparent 216deg, rgba(253,224,71,0.36) 234deg, rgba(249,115,22,0.20) 244deg, transparent 262deg, transparent 288deg, rgba(250,204,21,0.42) 306deg, rgba(251,113,133,0.18) 316deg, transparent 334deg, transparent 360deg)',
};

const VOLUMETRIC_SECONDARY_BEAMS: Record<OperatorRarity, string> = {
  1: 'radial-gradient(circle at center, rgba(253,230,138,0.26) 0%, rgba(245,158,11,0.08) 38%, transparent 64%)',
  2: 'conic-gradient(from 30deg, transparent 0deg, rgba(253,230,138,0.22) 16deg, transparent 40deg, transparent 110deg, rgba(251,113,133,0.20) 128deg, transparent 152deg, transparent 225deg, rgba(253,230,138,0.22) 244deg, transparent 270deg, transparent 360deg)',
  3: 'conic-gradient(from 18deg, transparent 0deg, rgba(254,240,138,0.32) 14deg, transparent 32deg, transparent 90deg, rgba(244,63,94,0.26) 106deg, transparent 126deg, transparent 180deg, rgba(254,240,138,0.32) 194deg, transparent 214deg, transparent 270deg, rgba(244,63,94,0.26) 286deg, transparent 306deg, transparent 360deg)',
};

/** SVG ornamental astrolabe & patisserie crown seal centered seamlessly behind portraits. */
function RarityAstrolabeSvg({ rarity }: { rarity: OperatorRarity }) {
  const isElite = rarity >= 3;
  const strokeMain = isElite ? '#FDE047' : '#F472B6';
  const strokeAccent = isElite ? '#FB7185' : '#FDE68A';
  const sizeClass = isElite
    ? 'h-[36rem] w-[36rem] sm:h-[46rem] sm:w-[46rem]'
    : 'h-[28rem] w-[28rem] sm:h-[36rem] sm:w-[36rem]';

  return (
    <div className="pointer-events-none fixed inset-0 flex items-center justify-center overflow-hidden">
      <div
        className={`relative flex items-center justify-center ${sizeClass}`}
        style={{
          maskImage: 'radial-gradient(circle at center, #000 0%, #000 54%, transparent 74%)',
          WebkitMaskImage: 'radial-gradient(circle at center, #000 0%, #000 54%, transparent 74%)',
        }}
      >
        {/* Outer Clockwork Crest Ring */}
        <svg
          viewBox="0 0 400 400"
          className={`animate-gacha-rays-spin absolute inset-0 h-full w-full ${
            isElite ? 'opacity-55' : 'opacity-35'
          }`}
          fill="none"
        >
          <circle
            cx="200"
            cy="200"
            r="174"
            stroke={strokeMain}
            strokeWidth="1.2"
            strokeDasharray="6 6"
          />
          <circle cx="200" cy="200" r="158" stroke={strokeAccent} strokeWidth="0.9" />
          {Array.from({ length: isElite ? 24 : 12 }, (_, idx) => {
            const angle = (idx * 360) / (isElite ? 24 : 12);
            const major = idx % 3 === 0;
            return (
              <g key={idx} transform={`rotate(${angle} 200 200)`}>
                <line
                  x1="200"
                  y1={major ? '18' : '24'}
                  x2="200"
                  y2={major ? '36' : '32'}
                  stroke={major ? strokeMain : strokeAccent}
                  strokeWidth={major ? '1.8' : '1'}
                />
                {major && isElite && (
                  <polygon
                    points="200,8 204,16 200,24 196,16"
                    fill={strokeMain}
                    opacity="0.9"
                  />
                )}
              </g>
            );
          })}
        </svg>

        {/* Inner Counter-Rotating Filigree Seal */}
        {rarity >= 2 && (
          <svg
            viewBox="0 0 400 400"
            className={`animate-gacha-rays-counter absolute inset-0 h-full w-full ${
              isElite ? 'opacity-65' : 'opacity-40'
            }`}
            fill="none"
          >
            <circle cx="200" cy="200" r="126" stroke={strokeMain} strokeWidth="1.3" />
            <circle
              cx="200"
              cy="200"
              r="112"
              stroke={strokeAccent}
              strokeWidth="0.8"
              strokeDasharray="3 5"
            />
            {isElite && (
              <>
                <rect
                  x="110"
                  y="110"
                  width="180"
                  height="180"
                  stroke={strokeMain}
                  strokeWidth="0.9"
                  opacity="0.6"
                />
                <rect
                  x="110"
                  y="110"
                  width="180"
                  height="180"
                  transform="rotate(45 200 200)"
                  stroke={strokeAccent}
                  strokeWidth="0.9"
                  opacity="0.6"
                />
              </>
            )}
          </svg>
        )}
      </div>
    </div>
  );
}

/**
 * Renders full-bleed, clipping-free volumetric spotlights, starbursts, celestial astrolabe
 * seals, and floating embers tailored distinctly across ★1 / ★2 / ★3 rarities.
 */
export function GachaStageVfx({ rarity, mode, effectKey }: GachaStageVfxProps) {
  const particleCount = rarity === 3 ? PARTICLES.length : rarity === 2 ? 11 : 7;
  const visibleParticles = PARTICLES.slice(0, particleCount);

  const emberColor =
    rarity === 3 ? '#FDE047' : rarity === 2 ? '#F9A8D4' : '#FCD34D';
  const auraCoreGradient =
    rarity === 3
      ? 'radial-gradient(circle at 50% 46%, rgba(254,240,138,0.48) 0%, rgba(244,63,94,0.24) 30%, rgba(120,24,42,0.12) 52%, transparent 74%)'
      : rarity === 2
        ? 'radial-gradient(circle at 50% 48%, rgba(251,207,232,0.34) 0%, rgba(251,191,36,0.16) 36%, transparent 70%)'
        : 'radial-gradient(circle at 50% 50%, rgba(253,230,138,0.22) 0%, rgba(217,155,86,0.08) 40%, transparent 70%)';

  if (mode === 'burst') {
    const ringPrimary =
      rarity === 3 ? '#FACC15' : rarity === 2 ? '#F472B6' : '#F59E0B';
    const ringSecondary =
      rarity === 3 ? '#FB7185' : rarity === 2 ? '#FDE68A' : '#FEF3C7';

    return (
      <div
        key={effectKey}
        className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center overflow-hidden"
      >
        {/* Full-screen radial light flash */}
        <div
          className="animate-gacha-reveal-flash absolute inset-0"
          style={{
            background:
              rarity === 3
                ? 'radial-gradient(circle at center, rgba(255,251,235,0.88) 0%, rgba(250,204,21,0.45) 34%, rgba(225,29,72,0.14) 65%, transparent 88%)'
                : rarity === 2
                  ? 'radial-gradient(circle at center, rgba(255,245,250,0.68) 0%, rgba(244,114,182,0.3) 38%, transparent 76%)'
                  : 'radial-gradient(circle at center, rgba(255,251,235,0.42) 0%, rgba(245,158,11,0.16) 35%, transparent 68%)',
          }}
        />
        {/* Primary Expanding Shockwave Ring */}
        <span
          className="animate-gacha-burst-ring absolute h-72 w-72 rounded-full border-4 sm:h-96 sm:w-96"
          style={{
            borderColor: ringPrimary,
            boxShadow: `0 0 36px ${ringPrimary}`,
          }}
        />
        {/* Secondary Staggered Elite/Deluxe Ring */}
        {rarity >= 2 && (
          <span
            className="animate-gacha-burst-ring absolute h-52 w-52 rounded-full border-2 sm:h-72 sm:w-72"
            style={{
              borderColor: ringSecondary,
              animationDelay: '75ms',
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div
      key={effectKey}
      className="pointer-events-none fixed inset-0 overflow-hidden"
    >
      {/* Smooth Feathered Ambient Core Glow (edge-free) */}
      <div
        className="animate-gacha-aura-pulse absolute inset-0"
        style={{ background: auraCoreGradient }}
      />

      {/* Masked Volumetric Light Beams (170vmax oversized rotating container => 0 clipped corners) */}
      <div
        className="absolute inset-0 flex items-center justify-center overflow-hidden"
        style={FULL_STAGE_RADIAL_MASK}
      >
        <div
          className="animate-gacha-rays-spin h-[170vmax] w-[170vmax] shrink-0 blur-2xl"
          style={{ backgroundImage: VOLUMETRIC_PRIMARY_BEAMS[rarity] }}
        />
        <div
          className="animate-gacha-rays-counter absolute h-[155vmax] w-[155vmax] shrink-0 blur-3xl"
          style={{ backgroundImage: VOLUMETRIC_SECONDARY_BEAMS[rarity] }}
        />
      </div>

      {/* Crisp Vector Celestial / Patisserie Astrolabe Crest (★2 & ★3) */}
      {rarity >= 2 && <RarityAstrolabeSvg rarity={rarity} />}

      {/* ★1 Warm Single Caramel Halo Frame */}
      {rarity === 1 && (
        <div className="fixed inset-0 flex items-center justify-center">
          <div className="h-[26rem] w-[26rem] rounded-full border border-[#FDE68A]/25 shadow-[0_0_60px_rgba(251,191,36,0.18)]" />
        </div>
      )}

      {/* Drifting Luminous Starlight / Petal Particles */}
      <div className="absolute inset-0 overflow-hidden">
        {visibleParticles.map((p, idx) => (
          <span
            key={idx}
            className="animate-gacha-ember-rise absolute"
            style={
              {
                left: `${p.leftPct}%`,
                top: `${p.topPct}%`,
                width: `${p.sizePx}px`,
                height: `${p.sizePx}px`,
                '--ember-dur': `${p.durSec}s`,
                '--ember-delay': `${p.delaySec}s`,
              } as CSSProperties
            }
          >
            {p.kind === 'star' ? (
              <svg viewBox="0 0 24 24" className="h-full w-full drop-shadow-[0_0_8px_rgba(254,240,138,0.85)]">
                <path
                  d="M12 1 L14.5 9.5 L23 12 L14.5 14.5 L12 23 L9.5 14.5 L1 12 L9.5 9.5 Z"
                  fill={emberColor}
                />
              </svg>
            ) : (
              <span
                className="block h-full w-full rounded-full blur-[1px]"
                style={{
                  backgroundColor: emberColor,
                  boxShadow: `0 0 12px ${emberColor}`,
                }}
              />
            )}
          </span>
        ))}
      </div>

      {/* Initial Reveal Flash Overlay (plays cleanly once per operator drop) */}
      {rarity >= 2 && (
        <div
          className="animate-gacha-reveal-flash absolute inset-0"
          style={{
            background:
              rarity === 3
                ? 'radial-gradient(circle at 50% 48%, rgba(255,251,235,0.72) 0%, rgba(250,204,21,0.34) 36%, transparent 72%)'
                : 'radial-gradient(circle at 50% 48%, rgba(255,245,250,0.42) 0%, rgba(244,114,182,0.18) 34%, transparent 66%)',
          }}
        />
      )}
    </div>
  );
}
