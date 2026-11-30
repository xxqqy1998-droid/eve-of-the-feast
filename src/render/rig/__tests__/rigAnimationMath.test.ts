import { describe, expect, it } from 'vitest';
import { CROISSANT_RIG_DEF } from '../croissantRigData';
import { getRegisteredRigIds, getRigDef } from '../rigRegistry';
import {
  mergeTrackKeyframes,
  resolveClipTracks,
  sampleBoneTransform,
} from '../rigAnimationMath';
import type { AnimationClipDef, BoneNodeDef } from '../types';

describe('rigAnimationMath', () => {
  it('merges override keyframes by replacing close timestamps and inserting new ones', () => {
    const base = [
      { time: 0, rotation: 0 },
      { time: 0.5, rotation: 10 },
      { time: 1, rotation: 0 },
    ];
    const merged = mergeTrackKeyframes(base, [
      { time: 0.5, rotation: 24 },
      { time: 0.25, rotation: -8 },
    ]);

    expect(merged.map((k) => k.time)).toEqual([0, 0.25, 0.5, 1]);
    expect(merged[1].rotation).toBe(-8);
    expect(merged[2].rotation).toBe(24);
  });

  it('resolves inherited tracks via extends and applies variant clipOverrides', () => {
    const clips: Record<string, AnimationClipDef> = {
      base_slash: {
        id: 'base_slash',
        name: 'Base Slash',
        duration: 0.6,
        loop: false,
        tracks: {
          torso: [
            { time: 0, rotation: 0 },
            { time: 0.5, rotation: 14 },
            { time: 1, rotation: 0 },
          ],
          armFront: [
            { time: 0, rotation: 0 },
            { time: 0.5, rotation: 60 },
            { time: 1, rotation: 0 },
          ],
        },
      },
      heavy_slash: {
        id: 'heavy_slash',
        name: 'Heavy Slash',
        duration: 0.7,
        loop: false,
        extends: 'base_slash',
        tracks: {},
        overrides: {
          armFront: [{ time: 0.5, rotation: 95 }],
        },
      },
    };

    const resolved = resolveClipTracks('heavy_slash', clips, {
      torso: [{ time: 0.5, rotation: 24 }],
    });

    expect(resolved.torso?.find((k) => k.time === 0.5)?.rotation).toBe(24);
    expect(resolved.armFront?.find((k) => k.time === 0.5)?.rotation).toBe(95);
  });

  it('scales swing and bounce amplitudes when sampling bone transforms', () => {
    const armBone = CROISSANT_RIG_DEF.bones.find((b) => b.name === 'armFront') as BoneNodeDef;
    const pelvisBone = CROISSANT_RIG_DEF.bones.find((b) => b.name === 'pelvis') as BoneNodeDef;
    const idleTracks = resolveClipTracks('idle', CROISSANT_RIG_DEF.clips);

    const standardArm = sampleBoneTransform(armBone, idleTracks.armFront, 0.5, {
      tempoMultiplier: 1,
      bounceAmplitude: 1,
      swingAmplitude: 1,
    });
    const wideArm = sampleBoneTransform(armBone, idleTracks.armFront, 0.5, {
      tempoMultiplier: 1,
      bounceAmplitude: 1,
      swingAmplitude: 1.5,
    });
    expect(wideArm.rotation).toBeGreaterThan(standardArm.rotation);

    const softPelvis = sampleBoneTransform(pelvisBone, idleTracks.pelvis, 0.5, {
      tempoMultiplier: 1,
      bounceAmplitude: 1.4,
      swingAmplitude: 1,
    });
    const flatPelvis = sampleBoneTransform(pelvisBone, idleTracks.pelvis, 0.5, {
      tempoMultiplier: 1,
      bounceAmplitude: 0.5,
      swingAmplitude: 1,
    });
    expect(softPelvis.y - pelvisBone.restY).toBeGreaterThan(flatPelvis.y - pelvisBone.restY);
  });

  it('retreat clip kneels without squashing and fades root alpha to zero', () => {
    const rootBone = CROISSANT_RIG_DEF.bones.find((b) => b.name === 'root') as BoneNodeDef;
    const pelvisBone = CROISSANT_RIG_DEF.bones.find((b) => b.name === 'pelvis') as BoneNodeDef;
    const retreatTracks = resolveClipTracks('retreat', CROISSANT_RIG_DEF.clips);
    const defaultParams = { tempoMultiplier: 1, bounceAmplitude: 1, swingAmplitude: 1 };

    const midRoot = sampleBoneTransform(rootBone, retreatTracks.root, 0.5, defaultParams);
    const endRoot = sampleBoneTransform(rootBone, retreatTracks.root, 1.0, defaultParams);
    const endPelvis = sampleBoneTransform(pelvisBone, retreatTracks.pelvis, 1.0, defaultParams);

    expect(midRoot.alpha).toBe(1);
    expect(endRoot.alpha).toBe(0);
    expect(endPelvis.y).toBeGreaterThan(pelvisBone.restY);
    expect(endPelvis.scaleX).toBeGreaterThan(0.95);
  });

  it('keeps Cayenne’s shoulders, elbow and grip registered throughout every clip', () => {
    const def = getRigDef('cayenne');
    const armChain = [
      ['pocketArm', 'torso'],
      ['armFront', 'torso'],
      ['forearmFront', 'armFront'],
      ['weapon', 'forearmFront'],
    ] as const;

    for (const [name, parent] of armChain) {
      const bone = def.bones.find((item) => item.name === name)!;
      expect(bone.parent).toBe(parent);

      for (const clipId of Object.keys(def.clips)) {
        for (const variant of def.variants) {
          const tracks = resolveClipTracks(clipId, def.clips, variant.clipOverrides?.[clipId]);
          for (let step = 0; step <= 40; step++) {
            const pose = sampleBoneTransform(bone, tracks[name], step / 40, variant.params);
            // Equal endpoint translations also stay fixed during pose blending.
            expect([pose.x, pose.y], `${name} in ${clipId}, ${variant.id}`).toEqual([bone.restX, bone.restY]);
          }
        }
      }
    }
  });

  it('resolves all built-in rigs and preserves bone parents and inherited animations', () => {
    const rigIds = getRegisteredRigIds();
    const original = ['croissant', 'souffle', 'macaron', 'pudding', 'blueberry', 'mint'];
    expect(rigIds).toEqual([
      ...original,
      'basic-vanguard', 'basic-guard', 'basic-defender', 'basic-sniper', 'basic-caster',
      'basic-medic', 'basic-supporter', 'basic-specialist', 'sera', 'cayenne',
    ]);

    const skillFxStyles = new Set<string>();
    const projectileStyles = new Set<string>();

    for (const rigId of rigIds) {
      const def = getRigDef(rigId);
      const boneNames = new Set(def.bones.map((b) => b.name));
      for (const bone of def.bones) {
        if (bone.parent) {
          expect(boneNames.has(bone.parent)).toBe(true);
        }
      }
      const attackTracks = resolveClipTracks('attack', def.clips);
      const skillTracks = resolveClipTracks('skill', def.clips);
      expect(attackTracks.armFront?.length).toBeGreaterThan(0);
      expect(attackTracks.weapon?.length).toBeGreaterThan(0);
      expect(skillTracks.pelvis?.length).toBeGreaterThan(0);

      expect(def.bones).toHaveLength(12);
      expect(def.bones.filter((bone) => bone.partId)).toHaveLength(10);
      if (original.includes(rigId)) {
        expect(def.skillFx?.style).toBeTruthy();
        expect(def.projectileStyle).toBeTruthy();
        skillFxStyles.add(def.skillFx!.style);
        projectileStyles.add(def.projectileStyle!);
      }
    }

    expect(skillFxStyles.size).toBe(6);
    expect(projectileStyles.size).toBe(6);
  });
});
