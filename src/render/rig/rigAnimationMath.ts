import type {
  AnimationClipDef,
  BoneName,
  BoneNodeDef,
  BoneTransform,
  EasingType,
  Keyframe,
  RigModParameters,
} from './types';

const DEG_TO_RAD = Math.PI / 180;

export function applyEasing(t: number, easing: EasingType = 'easeInOut'): number {
  const clamped = Math.max(0, Math.min(1, t));
  switch (easing) {
    case 'linear':
      return clamped;
    case 'step':
      return clamped >= 1 ? 1 : 0;
    case 'easeInQuad':
      return clamped * clamped;
    case 'easeOutBack': {
      const c1 = 1.70158;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(clamped - 1, 3) + c1 * Math.pow(clamped - 1, 2);
    }
    case 'easeOutElastic': {
      if (clamped === 0 || clamped === 1) return clamped;
      const damping = 13.4;
      const frequency = 14;
      const phase = clamped * frequency;
      return 1 - Math.exp(-damping * clamped)
        * (Math.cos(phase) + damping / frequency * Math.sin(phase));
    }
    case 'easeInOut':
    default:
      return clamped < 0.5
        ? 2 * clamped * clamped
        : 1 - Math.pow(-2 * clamped + 2, 2) / 2;
  }
}

/**
 * Resolves a clip's final track map by recursively merging `extends` parent tracks
 * with `tracks`, `overrides`, and optional runtime variant overrides.
 */
export function resolveClipTracks(
  clipId: string,
  clips: Record<string, AnimationClipDef>,
  extraOverrides?: Partial<Record<BoneName, Keyframe[]>>,
  visited = new Set<string>(),
): Partial<Record<BoneName, Keyframe[]>> {
  const clip = clips[clipId];
  if (!clip || visited.has(clipId)) {
    return {};
  }
  visited.add(clipId);

  const baseTracks: Partial<Record<BoneName, Keyframe[]>> = clip.extends
    ? resolveClipTracks(clip.extends, clips, undefined, visited)
    : {};

  const merged: Partial<Record<BoneName, Keyframe[]>> = { ...baseTracks };

  for (const [bone, frames] of Object.entries(clip.tracks) as [BoneName, Keyframe[]][]) {
    if (frames) {
      merged[bone] = [...frames].sort((a, b) => a.time - b.time);
    }
  }

  if (clip.overrides) {
    for (const [bone, frames] of Object.entries(clip.overrides) as [BoneName, Keyframe[]][]) {
      if (frames) {
        merged[bone] = mergeTrackKeyframes(merged[bone] ?? [], frames);
      }
    }
  }

  if (extraOverrides) {
    for (const [bone, frames] of Object.entries(extraOverrides) as [BoneName, Keyframe[]][]) {
      if (frames) {
        merged[bone] = mergeTrackKeyframes(merged[bone] ?? [], frames);
      }
    }
  }

  return merged;
}

/**
 * Merges override keyframes into an existing sorted track.
 * Keyframes within 0.015 normalized time replace existing keys; others are inserted.
 */
export function mergeTrackKeyframes(base: Keyframe[], overrides: Keyframe[]): Keyframe[] {
  const result = base.map((k) => ({ ...k }));
  for (const ov of overrides) {
    const idx = result.findIndex((k) => Math.abs(k.time - ov.time) <= 0.015);
    if (idx >= 0) {
      result[idx] = { ...result[idx], ...ov };
    } else {
      result.push({ ...ov });
    }
  }
  return result.sort((a, b) => a.time - b.time);
}

/**
 * Samples a single bone track at normalized time [0..1] and combines with rest pose
 * and personality amplitude modifiers.
 */
export function sampleBoneTransform(
  bone: BoneNodeDef,
  track: Keyframe[] | undefined,
  normTime: number,
  params: RigModParameters,
): BoneTransform {
  const restScaleX = bone.restScaleX ?? 1;
  const restScaleY = bone.restScaleY ?? 1;
  const restAlpha = bone.restAlpha ?? 1;

  if (!track || track.length === 0) {
    return {
      x: bone.restX,
      y: bone.restY,
      rotation: bone.restRotation * DEG_TO_RAD,
      skewX: 0,
      scaleX: restScaleX,
      scaleY: restScaleY,
      alpha: restAlpha,
    };
  }

  const t = Math.max(0, Math.min(1, normTime));
  let prev = track[0];
  let next = track[track.length - 1];

  if (t <= track[0].time) {
    prev = track[0];
    next = track[0];
  } else if (t >= track[track.length - 1].time) {
    prev = track[track.length - 1];
    next = track[track.length - 1];
  } else {
    for (let i = 0; i < track.length - 1; i++) {
      if (t >= track[i].time && t <= track[i + 1].time) {
        prev = track[i];
        next = track[i + 1];
        break;
      }
    }
  }

  const span = next.time - prev.time;
  const rawProgress = span > 0.0001 ? (t - prev.time) / span : 0;
  const eased = applyEasing(rawProgress, next.easing ?? prev.easing ?? 'easeInOut');

  const dx = lerp(prev.x ?? 0, next.x ?? 0, eased);
  const dy = lerp(prev.y ?? 0, next.y ?? 0, eased);
  const dRot = lerp(prev.rotation ?? 0, next.rotation ?? 0, eased);
  const skewX = lerp(prev.skewX ?? 0, next.skewX ?? 0, eased);
  const sx = lerp(prev.scaleX ?? 1, next.scaleX ?? 1, eased);
  const sy = lerp(prev.scaleY ?? 1, next.scaleY ?? 1, eased);
  const alpha = lerp(prev.alpha ?? restAlpha, next.alpha ?? restAlpha, eased);

  // Scale bounce (pelvis/torso Y & squash/stretch) and swing (arm/weapon/head rotation)
  const isBounceBone = bone.name === 'pelvis' || bone.name === 'torso' || bone.name === 'root';
  const isSwingBone =
    bone.name === 'armFront' ||
    bone.name === 'forearmFront' ||
    bone.name === 'armBack' ||
    bone.name === 'weapon' ||
    bone.name === 'shield';

  const posScale = isBounceBone ? params.bounceAmplitude : 1;
  const skewScale = isBounceBone || bone.name === 'head' ? params.bounceAmplitude : 1;
  const rotScale = isSwingBone ? params.swingAmplitude : isBounceBone ? params.bounceAmplitude : 1;

  const finalSx = restScaleX * (1 + (sx - 1) * params.bounceAmplitude);
  const finalSy = restScaleY * (1 + (sy - 1) * params.bounceAmplitude);

  return {
    x: bone.restX + dx * posScale,
    y: bone.restY + dy * posScale,
    rotation: (bone.restRotation + dRot * rotScale) * DEG_TO_RAD,
    skewX: skewX * skewScale * DEG_TO_RAD,
    scaleX: finalSx,
    scaleY: finalSy,
    alpha,
  };
}

export function lerpTransform(a: BoneTransform, b: BoneTransform, t: number): BoneTransform {
  return {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    rotation: lerp(a.rotation, b.rotation, t),
    skewX: lerp(a.skewX ?? 0, b.skewX ?? 0, t),
    scaleX: lerp(a.scaleX, b.scaleX, t),
    scaleY: lerp(a.scaleY, b.scaleY, t),
    alpha: lerp(a.alpha, b.alpha, t),
  };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
