import type { CharacterVisualDef } from '../data/types';

interface ChibiAvatarProps {
  visual: CharacterVisualDef;
  size?: number;
}

export function ChibiAvatar({ visual, size = 56 }: ChibiAvatarProps) {
  const isEnemy =
    visual.motif === 'gingerbread' ||
    visual.motif === 'truffle' ||
    visual.motif === 'marshmallow';

  return (
    <svg
      width={size}
      height={size}
      viewBox="-30 -34 60 62"
      className="select-none shrink-0"
      aria-hidden="true"
    >
      {/* Operator Accessories */}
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

      {/* Enemy Variants */}
      {visual.motif === 'marshmallow' && (
        <g>
          <ellipse
            cx="-19"
            cy="-3"
            rx="8"
            ry="4.5"
            fill="#FFFFFF"
            stroke={visual.outlineColor}
            strokeWidth="2"
          />
          <ellipse
            cx="19"
            cy="-3"
            rx="8"
            ry="4.5"
            fill="#FFFFFF"
            stroke={visual.outlineColor}
            strokeWidth="2"
          />
          <circle
            cx="0"
            cy="0"
            r="17"
            fill={visual.primaryColor}
            stroke={visual.outlineColor}
            strokeWidth="2.8"
          />
          <rect
            x="-8"
            y="-21"
            width="16"
            height="4"
            rx="2"
            fill={visual.secondaryColor}
            stroke={visual.outlineColor}
            strokeWidth="1.5"
          />
          <circle cx="-7" cy="2" r="3.5" fill={visual.cheekColor} opacity="0.75" />
          <circle cx="7" cy="2" r="3.5" fill={visual.cheekColor} opacity="0.75" />
          <circle cx="-5" cy="-2" r="2.5" fill={visual.outlineColor} />
          <circle cx="5" cy="-2" r="2.5" fill={visual.outlineColor} />
        </g>
      )}

      {visual.motif === 'truffle' && (
        <g>
          <rect
            x="-16"
            y="-14"
            width="32"
            height="32"
            rx="14"
            fill={visual.primaryColor}
            stroke={visual.outlineColor}
            strokeWidth="2.8"
          />
          <polygon
            points="-16,-11 0,-29 16,-11"
            fill={visual.secondaryColor}
            stroke={visual.outlineColor}
            strokeWidth="2.5"
          />
          <circle cx="-9" cy="4" r="3" fill={visual.cheekColor} opacity="0.75" />
          <circle cx="9" cy="4" r="3" fill={visual.cheekColor} opacity="0.75" />
          <circle cx="-6" cy="-1" r="2.5" fill={visual.outlineColor} />
          <circle cx="6" cy="-1" r="2.5" fill={visual.outlineColor} />
        </g>
      )}

      {visual.motif === 'gingerbread' && (
        <g>
          <rect
            x="-15"
            y="-14"
            width="30"
            height="31"
            rx="14"
            fill={visual.primaryColor}
            stroke={visual.outlineColor}
            strokeWidth="2.8"
          />
          <line
            x1="-9"
            y1="-6"
            x2="-3"
            y2="-3"
            stroke={visual.outlineColor}
            strokeWidth="2"
            strokeLinecap="round"
          />
          <line
            x1="9"
            y1="-6"
            x2="3"
            y2="-3"
            stroke={visual.outlineColor}
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="-6" cy="0" r="2.4" fill={visual.outlineColor} />
          <circle cx="6" cy="0" r="2.4" fill={visual.outlineColor} />
          <circle cx="0" cy="8" r="3" fill="#FFF8EC" />
        </g>
      )}

      {/* Default Operator Face */}
      {!isEnemy && (
        <g>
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
          <circle cx="-11" cy="4" r="4" fill={visual.cheekColor} opacity="0.75" />
          <circle cx="11" cy="4" r="4" fill={visual.cheekColor} opacity="0.75" />
          <circle cx="-7" cy="-1" r="2.8" fill={visual.outlineColor} />
          <circle cx="7" cy="-1" r="2.8" fill={visual.outlineColor} />
          <path
            d="M -3 4 L 0 6.5 L 3 4"
            fill="none"
            stroke={visual.outlineColor}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )}
    </svg>
  );
}
