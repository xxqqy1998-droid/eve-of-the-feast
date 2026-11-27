import { CROISSANT_RIG_DEF } from './croissantRigData';
import { resolveClipTracks } from './rigAnimationMath';
import type {
  AnimationClipDef,
  BoneName,
  BoneNodeDef,
  Keyframe,
  RigCharacterDef,
  RigModParameters,
  RigPersonalityVariant,
} from './types';

export interface InheritedRigSpec {
  id: string;
  name: string;
  codename: string;
  /** Per-bone rest pose, anchor, dimension, or label overrides relative to the 12-bone base skeleton */
  boneOverrides?: Partial<Record<BoneName, Partial<Omit<BoneNodeDef, 'name'>>>>;
  /** Per-clip metadata/keyframe overrides inherited via extends + overrides */
  clipOverrides?: Partial<
    Record<
      string,
      {
        name?: string;
        duration?: number;
        hitPoint?: number;
        overrides?: Partial<Record<BoneName, Keyframe[]>>;
      }
    >
  >;
  /** Default personality parameters & optional extra variant overrides */
  defaultVariantLabel?: string;
  defaultVariantDescription?: string;
  defaultParams?: Partial<RigModParameters>;
  defaultClipOverrides?: Record<string, Partial<Record<BoneName, Keyframe[]>>>;
}

/**
 * Builds a character RigCharacterDef by inheriting the standard 12-bone template
 * from CROISSANT_RIG_DEF and applying bone/clip/personality overrides.
 */
export function createInheritedRigDef(spec: InheritedRigSpec): RigCharacterDef {
  const bones: BoneNodeDef[] = CROISSANT_RIG_DEF.bones.map((bone) => {
    const patch = spec.boneOverrides?.[bone.name];
    return patch ? { ...bone, ...patch } : { ...bone };
  });

  const clips: Record<string, AnimationClipDef> = {};
  for (const [clipId, baseClip] of Object.entries(CROISSANT_RIG_DEF.clips)) {
    const patch = spec.clipOverrides?.[clipId];
    if (!patch) {
      clips[clipId] = { ...baseClip, tracks: { ...baseClip.tracks } };
      continue;
    }
    const baseKey = `__base_${clipId}`;
    const inheritedTracks = resolveClipTracks(clipId, {
      [baseKey]: baseClip,
      [clipId]: {
        ...baseClip,
        extends: baseKey,
        tracks: {},
        overrides: patch.overrides,
      },
    });
    clips[clipId] = {
      ...baseClip,
      name: patch.name ?? baseClip.name,
      duration: patch.duration ?? baseClip.duration,
      hitPoint: patch.hitPoint ?? baseClip.hitPoint,
      tracks: inheritedTracks,
    };
  }

  const baseVariant = CROISSANT_RIG_DEF.variants[0];
  const primaryVariant: RigPersonalityVariant = {
    id: 'standard',
    label: spec.defaultVariantLabel ?? `${spec.name} · 专属手感`,
    description:
      spec.defaultVariantDescription ??
      `继承标准 12 骨动作模板，并按 ${spec.name} 的武器朝向与节奏微调参数。`,
    params: {
      ...baseVariant.params,
      ...spec.defaultParams,
    },
    clipOverrides: spec.defaultClipOverrides,
  };

  return {
    id: spec.id,
    name: spec.name,
    codename: spec.codename,
    defaultClip: CROISSANT_RIG_DEF.defaultClip,
    bones,
    clips,
    variants: [primaryVariant, ...CROISSANT_RIG_DEF.variants.slice(1)],
  };
}
