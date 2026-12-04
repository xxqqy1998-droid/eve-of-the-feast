import baseTemplateJson from './configs/baseTemplate.json';
import { resolveClipTracks } from './rigAnimationMath';
import type {
  AnimationClipDef,
  BoneName,
  BoneNodeDef,
  Keyframe,
  ProjectileVisualStyle,
  RigCharacterDef,
  RigPersonalityVariant,
  RigSkillFxConfig,
} from './types';

export interface CharacterRigJsonConfig {
  id: string;
  name: string;
  codename: string;
  projectileStyle?: ProjectileVisualStyle;
  projectileMuzzle?: readonly [x: number, y: number];
  battleScale?: number;
  authoredFacing?: RigCharacterDef['authoredFacing'];
  skillFx?: RigSkillFxConfig;
  bones: BoneNodeDef[];
  clipOverrides?: Record<
    string,
    {
      name?: string;
      duration?: number;
      hitPoint?: number;
      overrides?: Partial<Record<BoneName, Keyframe[]>>;
    }
  >;
  defaultVariant: RigPersonalityVariant;
}

interface BaseTemplateJson {
  defaultClip: string;
  clips: Record<string, AnimationClipDef>;
  extraVariants: RigPersonalityVariant[];
}

const BASE_TEMPLATE = baseTemplateJson as unknown as BaseTemplateJson;

/**
 * Hydrates a standalone character `.rig.json` configuration by merging
 * shared base template animations with per-character bone geometry and clip diffs.
 */
export function buildRigDefFromJson(config: CharacterRigJsonConfig): RigCharacterDef {
  const clips: Record<string, AnimationClipDef> = {};

  for (const [clipId, baseClip] of Object.entries(BASE_TEMPLATE.clips)) {
    const patch = config.clipOverrides?.[clipId];
    if (!patch) {
      clips[clipId] = { ...baseClip, tracks: { ...baseClip.tracks } };
      continue;
    }

    const baseKey = `__base_${clipId}`;
    const resolvedTracks = resolveClipTracks(clipId, {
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
      tracks: resolvedTracks,
    };
  }

  return {
    id: config.id,
    name: config.name,
    codename: config.codename,
    defaultClip: BASE_TEMPLATE.defaultClip,
    bones: config.bones,
    clips,
    variants: [config.defaultVariant, ...BASE_TEMPLATE.extraVariants],
    skillFx: config.skillFx,
    projectileStyle: config.projectileStyle,
    projectileMuzzle: config.projectileMuzzle,
    battleScale: config.battleScale,
    authoredFacing: config.authoredFacing,
  };
}
