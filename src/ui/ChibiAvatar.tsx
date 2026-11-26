import type { CharacterVisualDef } from '../data/types';

interface ChibiAvatarProps {
  visual: CharacterVisualDef;
  size?: number;
}

export function ChibiAvatar({ visual, size = 56 }: ChibiAvatarProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="-30 -32 60 60"
      className="select-none shrink-0"
      aria-hidden="true"
    >
      {/* Accessory */}
      {visual.motif === 'croissant' && (
        <g>
          <ellipse
            cx="-11"
            cy="-18"
            rx="9"
            ry="6"
            fill={visual.secondaryColor}
            stroke={visual.outlineColor}
            strokeWidth="2.5"
          />
          <ellipse
            cx="11"
            cy="-18"
            rx="9"
            ry="6"
            fill={visual.secondaryColor}
            stroke={visual.outlineColor}
            strokeWidth="2.5"
          />
        </g>
      )}
      {visual.motif === 'strawberry' && (
        <g>
          <rect
            x="-13"
            y="-25"
            width="26"
            height="11"
            rx="5"
            fill="#FFFFFF"
            stroke={visual.outlineColor}
            strokeWidth="2.5"
          />
          <circle cx="0" cy="-19.5" r="3.5" fill={visual.secondaryColor} />
        </g>
      )}
      {visual.motif === 'macaron' && (
        <rect
          x="-16"
          y="-24"
          width="32"
          height="9"
          rx="4.5"
          fill={visual.secondaryColor}
          stroke={visual.outlineColor}
          strokeWidth="2.5"
        />
      )}

      {/* Squishy face */}
      <rect
        x="-20"
        y="-17"
        width="40"
        height="37"
        rx="18"
        fill={visual.primaryColor}
        stroke={visual.outlineColor}
        strokeWidth="3"
      />
      {/* Cheeks */}
      <circle cx="-11" cy="4" r="4" fill={visual.cheekColor} opacity="0.75" />
      <circle cx="11" cy="4" r="4" fill={visual.cheekColor} opacity="0.75" />
      {/* Eyes */}
      <circle cx="-7" cy="-1" r="2.8" fill={visual.outlineColor} />
      <circle cx="7" cy="-1" r="2.8" fill={visual.outlineColor} />
      {/* Smile */}
      <path
        d="M -3 4 L 0 6.5 L 3 4"
        fill="none"
        stroke={visual.outlineColor}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
