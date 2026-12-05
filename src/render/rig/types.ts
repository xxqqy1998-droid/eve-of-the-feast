export type BoneName =
  | 'root'
  | 'pelvis'
  | 'torso'
  | 'head'
  | 'hairBack'
  | 'hat'
  | 'armBack'
  | 'forearmBack'
  | 'shield'
  | 'armFront'
  | 'forearmFront'
  | 'pocketArm'
  | 'dragonTail'
  | 'scarf'
  | 'weapon'
  | 'legBack'
  | 'legFront'
  | 'body'
  | 'lid'
  | 'cookie'
  | 'footBack'
  | 'footFront';

export type EasingType = 'linear' | 'easeInOut' | 'easeOutBack' | 'easeOutElastic' | 'easeInQuad' | 'step';

export type ExpressionMood = 'normal' | 'blink' | 'focus' | 'happy' | 'hurt';

export interface BoneTransform {
  x: number;
  y: number;
  rotation: number; // radians
  skewX?: number; // radians, default 0
  scaleX: number;
  scaleY: number;
  alpha: number;
}

export interface BoneNodeDef {
  name: BoneName;
  label: string;
  parent: BoneName | null;
  restX: number;
  restY: number;
  restRotation: number; // degrees in config for human readability
  restScaleX?: number;
  restScaleY?: number;
  restAlpha?: number;
  zIndex: number;
  partId?: string;
  /** Pivot inside the part texture (0..1) */
  anchorX?: number;
  anchorY?: number;
  /** Render size in base rig units (approx 1 unit = 1px at 1.0 studio scale, battle scales ~0.48) */
  width?: number;
  height?: number;
}

export interface Keyframe {
  /** Normalized 0..1 when relative=true (default), or seconds if clip uses normalized time */
  time: number;
  x?: number;
  y?: number;
  /** Delta rotation in degrees relative to restRotation */
  rotation?: number;
  /** Horizontal shear angle in degrees relative to 0 */
  skewX?: number;
  /** Multiplier relative to restScale (default 1) */
  scaleX?: number;
  scaleY?: number;
  alpha?: number;
  easing?: EasingType;
}

export interface AnimationClipDef {
  id: string;
  name: string;
  duration: number; // seconds at 100 ASPD / 1.0x tempo
  loop: boolean;
  /** Optional parent clip id to inherit tracks from */
  extends?: string;
  /** Normalized time (0..1) where the hit/release frame occurs (scaled with ASPD windup) */
  hitPoint?: number;
  bladeFlash?: { style?: 'tide'; color: number; arcs: number; reach: number; thickness: number };
  tracks: Partial<Record<BoneName, Keyframe[]>>;
  /** Partial keyframe overrides applied on top of inherited tracks */
  overrides?: Partial<Record<BoneName, Keyframe[]>>;
}

export interface RigModParameters {
  tempoMultiplier: number;
  bounceAmplitude: number;
  swingAmplitude: number;
}

export interface RigPersonalityVariant {
  id: string;
  label: string;
  description: string;
  params: RigModParameters;
  /** Optional clip-level keyframe overrides keyed by clipId -> boneName */
  clipOverrides?: Record<string, Partial<Record<BoneName, Keyframe[]>>>;
}

export type SkillFxStyle =
  | 'butter_whirlwind'
  | 'cream_heal_bloom'
  | 'citrus_burst_ring'
  | 'caramel_fortress_shield'
  | 'blueberry_meteor_aura'
  | 'polar_mint_frost';

export type ProjectileVisualStyle =
  | 'butter_spark'
  | 'cream_puff'
  | 'citrus_star'
  | 'caramel_bolt'
  | 'blueberry_meteor'
  | 'mint_snowflake'
  | 'fruit_skewer'
  | 'vanilla_mist'
  | 'maple_drop';

export interface RigSkillFxConfig {
  style: SkillFxStyle;
  primaryColor: string;
  secondaryColor: string;
  accentColor?: string;
}

export interface RigSkillAnimation {
  activation?: string;
  activationAtHit?: boolean;
  attack?: string;
}

export interface RigCharacterDef {
  id: string;
  name: string;
  codename: string;
  bones: BoneNodeDef[];
  defaultClip: string;
  clips: Record<string, AnimationClipDef>;
  variants: RigPersonalityVariant[];
  skillFx?: RigSkillFxConfig;
  skillAnimations?: Record<string, RigSkillAnimation>;
  projectileStyle?: ProjectileVisualStyle;
  /** Normalized point on the drawn weapon texture where the projectile leaves. */
  projectileMuzzle?: readonly [x: number, y: number];
  /** Direction of the unmirrored cutouts. Defaults to right. */
  authoredFacing?: 'left' | 'right';
  /** Battlefield render scale multiplier (defaults to 0.5 when omitted). */
  battleScale?: number;
}
