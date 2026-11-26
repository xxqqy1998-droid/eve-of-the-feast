import type { CharacterVisualDef } from '../data/types';

interface ChibiAvatarProps {
  visual: CharacterVisualDef;
  size?: number;
}

export function ChibiAvatar({ visual, size = 56 }: ChibiAvatarProps) {
  const isEnemy =
    visual.motif === 'gingerbread' ||
    visual.motif === 'truffle' ||
    visual.motif === 'marshmallow' ||
    visual.motif === 'knight' ||
    visual.motif === 'boss';

  return (
    <svg
      width={size}
      height={size}
      viewBox="-32 -34 64 64"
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
      {visual.motif === 'pudding' && (
        <g>
          <rect
            x="-17"
            y="-23"
            width="34"
            height="9"
            rx="4"
            fill={visual.secondaryColor}
            stroke={visual.outlineColor}
            strokeWidth="2.5"
          />
          <circle
            cx="0"
            cy="-14"
            r="4"
            fill="#FFF8EC"
            stroke={visual.outlineColor}
            strokeWidth="1.5"
          />
        </g>
      )}
      {visual.motif === 'blueberry' && (
        <g>
          <polygon
            points="-18,-14 0,-27 18,-14"
            fill={visual.secondaryColor}
            stroke={visual.outlineColor}
            strokeWidth="2.5"
          />
          <circle
            cx="0"
            cy="-27"
            r="3.5"
            fill="#FEF08A"
            stroke={visual.outlineColor}
            strokeWidth="1.5"
          />
        </g>
      )}
      {visual.motif === 'mint' && (
        <g>
          <ellipse
            cx="-8"
            cy="-20"
            rx="7"
            ry="4"
            fill={visual.secondaryColor}
            stroke={visual.outlineColor}
            strokeWidth="2"
          />
          <ellipse
            cx="8"
            cy="-20"
            rx="7"
            ry="4"
            fill={visual.secondaryColor}
            stroke={visual.outlineColor}
            strokeWidth="2"
          />
        </g>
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

      {visual.motif === 'knight' && (
        <g>
          <rect
            x="-18"
            y="-16"
            width="36"
            height="34"
            rx="13"
            fill={visual.primaryColor}
            stroke={visual.outlineColor}
            strokeWidth="3"
          />
          <rect
            x="-16"
            y="-22"
            width="32"
            height="10"
            rx="4"
            fill={visual.secondaryColor}
            stroke={visual.outlineColor}
            strokeWidth="2.4"
          />
          <rect x="-10" y="-6" width="20" height="5" rx="2" fill={visual.outlineColor} />
        </g>
      )}

      {visual.motif === 'boss' && (
        <g>
          <rect
            x="-21"
            y="-18"
            width="42"
            height="40"
            rx="17"
            fill={visual.primaryColor}
            stroke={visual.outlineColor}
            strokeWidth="3.2"
          />
          <polygon
            points="-15,-17 -9,-29 0,-22 9,-29 15,-17"
            fill="#FACC15"
            stroke={visual.outlineColor}
            strokeWidth="2.2"
          />
          <circle cx="-7" cy="-1" r="3.2" fill={visual.secondaryColor} />
          <circle cx="7" cy="-1" r="3.2" fill={visual.secondaryColor} />
          <circle cx="-11" cy="6" r="3.8" fill={visual.cheekColor} opacity="0.75" />
          <circle cx="11" cy="6" r="3.8" fill={visual.cheekColor} opacity="0.75" />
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
