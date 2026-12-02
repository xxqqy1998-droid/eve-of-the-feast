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
    visual.motif === 'boss' ||
    visual.motif === 'can_biscuit' ||
    visual.motif === 'can_sardine' ||
    visual.motif === 'can_hotpot' ||
    visual.motif === 'can_surstromming' ||
    visual.motif === 'can_heat_shield' ||
    visual.motif === 'can_chili_rusher' ||
    visual.motif === 'can_steam_sentry' ||
    visual.motif === 'boss_ringpull' ||
    visual.motif === 'boss_canele' ||
    visual.motif === 'boss_salami';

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
      {visual.motif === 'sera' && (
        <g>
          <polygon
            points="-12,-20 -2,-28 8,-19"
            fill="#BAE6FD"
            stroke={visual.outlineColor}
            strokeWidth="2"
          />
          <circle cx="10" cy="-16" r="4" fill="#FDE68A" stroke={visual.outlineColor} strokeWidth="2" />
        </g>
      )}
      {visual.motif === 'cayenne' && (
        <g>
          <polygon
            points="-14,-15 -18,-30 -6,-21"
            fill={visual.secondaryColor}
            stroke={visual.outlineColor}
            strokeWidth="2"
          />
          <polygon
            points="14,-15 18,-30 6,-21"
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

      {visual.motif === 'can_biscuit' && (
        <g>
          <rect x="-15" y="-13" width="30" height="29" rx="7" fill={visual.primaryColor} stroke={visual.outlineColor} strokeWidth="2.8" />
          <ellipse cx="0" cy="-14" rx="16" ry="5" fill="#E2E8F0" stroke={visual.outlineColor} strokeWidth="2.4" />
          <circle cx="-6" cy="-1" r="2.3" fill={visual.outlineColor} />
          <circle cx="6" cy="-1" r="2.3" fill={visual.outlineColor} />
          <rect x="-8" y="6" width="16" height="4" rx="2" fill={visual.secondaryColor} />
        </g>
      )}

      {visual.motif === 'can_sardine' && (
        <g>
          <rect x="-19" y="-12" width="38" height="28" rx="6" fill={visual.primaryColor} stroke={visual.outlineColor} strokeWidth="3" />
          <rect x="-17" y="-18" width="34" height="7" rx="3" fill="#CBD5E1" stroke={visual.outlineColor} strokeWidth="2.2" />
          <circle cx="-9" cy="-2" r="2.4" fill={visual.outlineColor} />
          <circle cx="0" cy="-2" r="2.4" fill={visual.outlineColor} />
          <circle cx="9" cy="-2" r="2.4" fill={visual.outlineColor} />
          <rect x="-11" y="5" width="22" height="5" rx="2" fill={visual.secondaryColor} />
        </g>
      )}

      {visual.motif === 'can_hotpot' && (
        <g>
          <rect x="-17" y="-13" width="34" height="30" rx="10" fill={visual.primaryColor} stroke={visual.outlineColor} strokeWidth="2.8" />
          <ellipse cx="0" cy="-15" rx="15" ry="5" fill="#F97316" stroke={visual.outlineColor} strokeWidth="2.2" />
          <rect x="10" y="-10" width="12" height="6" rx="3" fill={visual.secondaryColor} stroke={visual.outlineColor} strokeWidth="2" />
          <circle cx="-6" cy="-1" r="2.6" fill="#FEF08A" />
          <circle cx="6" cy="-1" r="2.6" fill="#FEF08A" />
        </g>
      )}

      {visual.motif === 'can_surstromming' && (
        <g>
          <rect x="-18" y="-14" width="36" height="32" rx="16" fill={visual.primaryColor} stroke={visual.outlineColor} strokeWidth="2.8" />
          <path d="M -8 -18 Q -4 -26 0 -18 Q 5 -27 9 -18" fill="none" stroke="#84CC16" strokeWidth="2.8" strokeLinecap="round" />
          <line x1="-10" y1="-5" x2="-3" y2="-2" stroke={visual.outlineColor} strokeWidth="2.2" />
          <line x1="10" y1="-5" x2="3" y2="-2" stroke={visual.outlineColor} strokeWidth="2.2" />
          <circle cx="-6" cy="1" r="2.5" fill={visual.secondaryColor} />
          <circle cx="6" cy="1" r="2.5" fill={visual.secondaryColor} />
        </g>
      )}

      {visual.motif === 'boss_ringpull' && (
        <g>
          <rect x="-20" y="-17" width="40" height="38" rx="14" fill={visual.primaryColor} stroke={visual.outlineColor} strokeWidth="3.2" />
          <circle cx="0" cy="-22" r="7" fill="none" stroke="#F97316" strokeWidth="3.4" />
          <line x1="-11" y1="-6" x2="-2" y2="-1" stroke="#F43F5E" strokeWidth="2.8" />
          <line x1="11" y1="-6" x2="2" y2="-1" stroke="#F43F5E" strokeWidth="2.8" />
          <circle cx="-7" cy="1" r="3" fill="#FEF08A" />
          <circle cx="7" cy="1" r="3" fill="#FEF08A" />
          <path d="M -7 8 Q 0 13 7 8" fill="none" stroke="#FB7185" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      )}

      {visual.motif === 'boss_canele' && (
        <g>
          <rect x="-22" y="-18" width="44" height="40" rx="16" fill={visual.primaryColor} stroke={visual.outlineColor} strokeWidth="3.2" />
          <polygon points="-16,-18 -9,-30 0,-22 9,-30 16,-18" fill="#E0F2FE" stroke={visual.outlineColor} strokeWidth="2.2" />
          <circle cx="-8" cy="-1" r="3" fill="#38BDF8" />
          <circle cx="8" cy="-1" r="3" fill="#38BDF8" />
          <line x1="-6" y1="8" x2="6" y2="8" stroke={visual.outlineColor} strokeWidth="2" strokeLinecap="round" />
        </g>
      )}

      {visual.motif === 'can_heat_shield' && (
        <g>
          <rect x="-19" y="-15" width="38" height="34" rx="7" fill={visual.primaryColor} stroke={visual.outlineColor} strokeWidth="3" />
          <rect x="-15" y="-11" width="30" height="26" rx="4" fill="none" stroke={visual.secondaryColor} strokeWidth="2.4" />
          <rect x="-9" y="-3" width="18" height="4" rx="2" fill="#EF4444" />
        </g>
      )}

      {visual.motif === 'can_chili_rusher' && (
        <g>
          <rect x="-17" y="-12" width="34" height="28" rx="11" fill={visual.primaryColor} stroke={visual.outlineColor} strokeWidth="2.8" />
          <path d="M -8 -12 Q 0 -24 9 -14" fill="none" stroke="#F59E0B" strokeWidth="3" strokeLinecap="round" />
          <line x1="-10" y1="-4" x2="-3" y2="-1" stroke="#FEF08A" strokeWidth="2.4" />
          <line x1="10" y1="-4" x2="3" y2="-1" stroke="#FEF08A" strokeWidth="2.4" />
          <rect x="-8" y="5" width="16" height="4" rx="2" fill={visual.secondaryColor} />
        </g>
      )}

      {visual.motif === 'can_steam_sentry' && (
        <g>
          <rect x="-15" y="-15" width="30" height="32" rx="9" fill={visual.primaryColor} stroke={visual.outlineColor} strokeWidth="2.8" />
          <rect x="11" y="-9" width="11" height="5" rx="2" fill={visual.secondaryColor} stroke={visual.outlineColor} strokeWidth="2" />
          <circle cx="-5" cy="-2" r="2.6" fill="#0EA5E9" />
          <circle cx="5" cy="-2" r="2.6" fill="#0EA5E9" />
          <path d="M -7 -19 Q -3 -26 2 -19 Q 6 -26 10 -19" fill="none" stroke="#E0F2FE" strokeWidth="2.6" strokeLinecap="round" />
        </g>
      )}

      {visual.motif === 'boss_salami' && (
        <g>
          <rect x="-22" y="-17" width="44" height="40" rx="12" fill={visual.primaryColor} stroke={visual.outlineColor} strokeWidth="3.2" />
          <rect x="-17" y="-28" width="7" height="12" rx="2" fill="#94A3B8" stroke={visual.outlineColor} strokeWidth="2.2" />
          <rect x="10" y="-28" width="7" height="12" rx="2" fill="#94A3B8" stroke={visual.outlineColor} strokeWidth="2.2" />
          <circle cx="0" cy="6" r="8" fill="#FEE2E2" stroke={visual.secondaryColor} strokeWidth="2.4" />
          <line x1="0" y1="6" x2="5" y2="2" stroke="#DC2626" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="-8" cy="-5" r="2.8" fill="#EF4444" />
          <circle cx="8" cy="-5" r="2.8" fill="#EF4444" />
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
