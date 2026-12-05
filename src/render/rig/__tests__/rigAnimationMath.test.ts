import { Sprite, Texture } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { hasRigLoader } from '../../../assets/characterAssets';
import { DessertRigPlayer } from '../DessertRigPlayer';
import { CROISSANT_RIG_DEF } from '../croissantRigData';
import { CROISSANT_V2_RIG_DEF } from '../croissantV2RigData';
import { getRegisteredRigIds, getRigDef } from '../rigRegistry';
import {
  applyEasing,
  lerpTransform,
  mergeTrackKeyframes,
  resolveClipTracks,
  sampleBoneTransform,
} from '../rigAnimationMath';
import type { AnimationClipDef, BoneNodeDef } from '../types';

describe('rigAnimationMath', () => {
  it('eases out with a soft elastic overshoot and exact endpoints', () => {
    expect(applyEasing(0, 'easeOutElastic')).toBe(0);
    expect(applyEasing(1, 'easeOutElastic')).toBe(1);
    const peak = applyEasing(Math.PI / 14, 'easeOutElastic');
    expect(peak).toBeGreaterThan(1.04);
    expect(peak).toBeLessThan(1.06);
    expect(applyEasing(0.45, 'easeOutElastic')).toBeLessThan(1);
  });

  it('samples skew in radians and scales shear for bounce bones and the head', () => {
    const params = { tempoMultiplier: 1, bounceAmplitude: 1.5, swingAmplitude: 2 };
    const track = [{ time: 0 }, { time: 1, skewX: 8, easing: 'linear' as const }];
    const bones = new Map(CROISSANT_V2_RIG_DEF.bones.map((bone) => [bone.name, bone]));
    for (const name of ['root', 'pelvis', 'torso', 'head', 'armFront'] as const) {
      const bone = bones.get(name)!;
      const adjustedDegrees = name === 'armFront' ? 4 : 6;
      expect(sampleBoneTransform(bone, track, 0.5, params).skewX).toBeCloseTo(adjustedDegrees * Math.PI / 180);
      expect(sampleBoneTransform(bone, undefined, 0.5, params).skewX).toBe(0);
    }
    const unskewed = { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, alpha: 1 };
    const skewed = sampleBoneTransform(bones.get('head')!, track, 1, params);
    expect(lerpTransform(unskewed, skewed, 0.25).skewX).toBeCloseTo(3 * Math.PI / 180);
    expect(lerpTransform(skewed, unskewed, 0.25).skewX).toBeCloseTo(9 * Math.PI / 180);
  });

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

  it('registers all V2 parts, attachments and clip markers with seamless loops', () => {
    const def = getRigDef('croissant_v2');
    expect(def).toBe(CROISSANT_V2_RIG_DEF);
    expect(def.battleScale).toBeCloseTo(0.62);
    expect(hasRigLoader('croissant_v2')).toBe(true);
    expect(Object.fromEntries(def.bones.map((bone) => [bone.name, bone.parent]))).toEqual({
      root: null, pelvis: 'root', legBack: 'pelvis', legFront: 'pelvis', torso: 'pelvis',
      shield: 'torso', armFront: 'torso', weapon: 'armFront', head: 'torso',
    });
    expect(def.bones.flatMap((bone) => bone.partId ? [bone.partId] : []).sort())
      .toEqual(['armFront', 'head', 'legBack', 'legFront', 'shield', 'torso', 'weapon']);
    expect(Object.keys(def.clips)).toEqual(['idle', 'move', 'attack', 'skill_charge', 'skill', 'hit', 'retreat']);
    expect(def.clips.attack.hitPoint).toBe(0.45);
    expect(def.clips.skill.hitPoint).toBe(0.28);
    expect(def.clips.retreat.tracks.root?.at(-1)?.alpha).toBe(0.28);

    for (const clipId of ['idle', 'move']) {
      expect(def.clips[clipId].loop).toBe(true);
      const tracks = resolveClipTracks(clipId, def.clips);
      for (const { params } of def.variants) {
        for (const bone of def.bones) {
          const track = tracks[bone.name];
          expect(sampleBoneTransform(bone, track, 0, params)).toEqual(sampleBoneTransform(bone, track, 1, params));
          if (clipId === 'move' && (bone.name === 'legFront' || bone.name === 'legBack')) {
            for (let step = 0; step <= 40; step++) {
              const { rotation } = sampleBoneTransform(bone, track, step / 40, params);
              expect(Math.abs(rotation)).toBeLessThanOrEqual(12 * (Math.PI / 180));
            }
          }
        }
      }
    }
  });

  it('renders the inherited V2 weapon shear at the bone point and keeps V1 sprite skew at zero', () => {
    const texture = Texture.WHITE;
    for (const def of [CROISSANT_RIG_DEF, CROISSANT_V2_RIG_DEF]) {
      const rig = new DessertRigPlayer(def, {
        weapon: { partId: 'weapon', label: 'Sword', imageUrl: '', texture },
      });
      try {
        rig.play('attack', { blendDuration: 0 });
        rig.update(def.clips.attack.duration * def.clips.attack.hitPoint!);
        const sprite = rig.view.children[0].children
          .flatMap((child) => child.children)
          .find((child) => child instanceof Sprite)!;
        if (def === CROISSANT_RIG_DEF) {
          expect(sprite.skew.x).toBe(0);
        } else {
          expect(Math.abs(sprite.skew.x)).toBeGreaterThan(0.01);
          for (const uv of [[0, 0], [1, 0], [0, 1]] as const) {
            const position = sprite.toGlobal({
              x: (uv[0] - sprite.anchor.x) * texture.width,
              y: (uv[1] - sprite.anchor.y) * texture.height,
            });
            const bonePoint = rig.getBonePoint('weapon', uv)!;
            expect(position.x).toBeCloseTo(bonePoint.x);
            expect(position.y).toBeCloseTo(bonePoint.y);
          }
        }
      } finally {
        rig.destroy();
      }
    }
  });

  it('uses hurt during retreat in auto mode and respects a forced expression', () => {
    const rig = new DessertRigPlayer(CROISSANT_V2_RIG_DEF, {
      head: { partId: 'head', label: 'Head', imageUrl: '', texture: Texture.WHITE },
    });
    const hurt = new Texture({ source: Texture.WHITE.source });
    try {
      rig.setExpressionHeadTextures({ hurt, happy: Texture.EMPTY });
      rig.play('retreat', { blendDuration: 0 });
      const head = rig.view.children[0].children
        .flatMap((child) => child.children)
        .find((child) => child instanceof Sprite)!;
      expect(head.texture).toBe(hurt);
      rig.setExpression('happy');
      expect(head.texture).toBe(Texture.EMPTY);
    } finally {
      rig.destroy();
      hurt.destroy();
    }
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

  it('holds Cayenne’s cutting edge down at idle and sweeps the blade below her head', () => {
    const def = getRigDef('cayenne');
    const rig = new DessertRigPlayer(def, {});
    const bladeTip = [[0.528, 0.008], [0.0135, 0.243]] as const;
    const cuttingEdge = [bladeTip[1], [0.332, 0.595]] as const;
    const weapon = def.bones.find((bone) => bone.name === 'weapon')!;
    try {
      for (const variant of def.variants) {
        rig.setVariantConfig(variant.params, variant.clipOverrides);
        for (const clipId of ['idle', 'move', 'attack', 'skill', 'attack_molten_edge', 'attack_ring_of_fire']) {
          const clip = def.clips[clipId];
          rig.play(clipId, { blendDuration: 0 });
          for (let step = 0; step <= 60; step++) {
            rig.update(step ? clip.duration / (60 * variant.params.tempoMultiplier) : 0);
            const chin = rig.getBonePoint('head', [0.49, 0.93])!;
            const grip = rig.getBonePoint('weapon', [weapon.anchorX!, weapon.anchorY!])!;
            const hand = rig.getBonePoint('forearmFront', [0.21, 0.575])!;
            expect(grip.x).toBeCloseTo(hand.x);
            expect(grip.y).toBeCloseTo(hand.y);
            if (clipId === 'idle' || clipId === 'move') {
              const [tip, heel] = cuttingEdge.map((point) => rig.getBonePoint('weapon', point)!);
              expect(tip.y).toBeGreaterThan(grip.y);
              expect(heel.y).toBeGreaterThan(grip.y);
              expect(tip.x).toBeLessThan(heel.x);
              expect(Math.abs(tip.y - heel.y)).toBeLessThan((heel.x - tip.x) * 0.3);
            } else {
              for (const corner of bladeTip) {
                const point = rig.getBonePoint('weapon', corner)!;
                expect(point.y, clipId + ' / ' + variant.id).toBeGreaterThan(chin.y);
              }
            }
          }
        }
      }
    } finally {
      rig.destroy();
    }
  });

  it('keeps the Batch 1 release markers, seamless loops and fixed prop pivots', () => {
    expect(getRigDef('cayenne').skillAnimations).toEqual({
      'sk-cayenne-flash-cut': { attack: 'skill' },
      'sk-cayenne-molten-edge': { attack: 'attack_molten_edge' },
      'sk-cayenne-ring-of-fire': { attack: 'attack_ring_of_fire' },
    });
    for (const [id, hitPoints] of [
      ['souffle', { attack: 0.45, skill: 0.42 }],
      ['mint', { attack: 0.45, skill: 0.48 }],
      ['cayenne', { attack: 0.49, skill: 0.53, attack_molten_edge: 0.38, attack_ring_of_fire: 0.4 }],
    ] as const) {
      const def = getRigDef(id);
      expect(def.battleScale).toBe(0.62);
      expect(hasRigLoader(id)).toBe(true);
      for (const [clipId, marker] of Object.entries(hitPoints)) {
        expect(def.clips[clipId].hitPoint).toBe(marker);
      }
      for (const clip of Object.values(def.clips)) {
        for (const variant of def.variants) {
          const tracks = resolveClipTracks(clip.id, def.clips, variant.clipOverrides?.[clip.id]);
          for (const bone of def.bones) {
            const sample = (phase: number) => sampleBoneTransform(bone, tracks[bone.name], phase, variant.params);
            if (clip.loop) expect(sample(0)).toEqual(sample(1));
            if (bone.name === 'weapon' || bone.name === 'shield') {
              for (let step = 0; step <= 20; step++) {
                expect(sample(step / 20)).toMatchObject({ x: bone.restX, y: bone.restY });
              }
            }
          }
        }
      }
    }
  });


  it('keeps Batch 2 gear registered and V2 joints fixed throughout each personality variant', () => {
    const rigs = [
      { id: 'macaron', style: 'citrus_star', fx: 'citrus_burst_ring', release: [0.38, 0.25] },
      { id: 'pudding', style: 'caramel_bolt', fx: 'caramel_fortress_shield', release: [0.5, 0.38] },
      { id: 'blueberry', style: 'blueberry_meteor', fx: 'blueberry_meteor_aura', release: [0.46, 0.52] },
    ] as const;
    for (const { id, style, fx, release } of rigs) {
      const def = getRigDef(id);
      const bones = new Map(def.bones.map((bone) => [bone.name, bone]));
      const torso = bones.get('torso')!;
      expect(hasRigLoader(id)).toBe(true);
      expect(def.battleScale).toBe(0.62);
      expect(def.projectileStyle).toBe(style);
      expect(def.skillFx?.style).toBe(fx);
      expect([def.clips.attack.hitPoint, def.clips.skill.hitPoint]).toEqual(release);
      expect(Object.keys(def.clips)).toEqual(['idle', 'move', 'hit', 'retreat', 'attack', 'skill']);
      expect(bones.has('hat')).toBe(false);
      expect(bones.get('hairBack')).toMatchObject({ parent: 'head', zIndex: 10 });
      expect(bones.get('armBack')).toMatchObject({ parent: 'torso', zIndex: 42 });
      expect(bones.get('weapon')?.parent).toBe('armFront');
      if (id === 'pudding') {
        expect(bones.get('shield')?.parent).toBe('armBack');
        expect(def.projectileMuzzle).toBeUndefined();
      } else {
        expect(bones.has('shield')).toBe(false);
        expect(bones.get('forearmBack')?.parent).toBe('armBack');
        expect(bones.get('forearmBack')!.zIndex).toBeGreaterThan(torso.zIndex);
        const [u, v] = def.projectileMuzzle!;
        expect(u).toBeGreaterThan(0);
        expect(u).toBeLessThan(id === 'macaron' ? 0.03 : 0.4);
        expect(v).toBeGreaterThan(id === 'macaron' ? 0.35 : 0.15);
        expect(v).toBeLessThan(id === 'macaron' ? 0.45 : 0.3);
      }

      for (const clip of Object.values(def.clips)) {
        for (const variant of def.variants) {
          const tracks = resolveClipTracks(clip.id, def.clips, variant.clipOverrides?.[clip.id]);
          for (const bone of def.bones) {
            const sample = (phase: number) => sampleBoneTransform(bone, tracks[bone.name], phase, variant.params);
            if (clip.loop) expect(sample(0)).toEqual(sample(1));
            if (bone.partId && bone.name !== 'head') {
              for (let step = 0; step <= 20; step++) {
                expect(sample(step / 20)).toMatchObject({ x: bone.restX, y: bone.restY });
              }
            }
          }
        }
      }
    }
  });

  it('mirrors authored projectile muzzles to match battlefield facing', () => {
    for (const id of ['macaron', 'blueberry', 'ginger', 'cumin', 'basic-sniper', 'basic-caster', 'basic-medic', 'basic-supporter']) {
      const def = getRigDef(id);
      const weapon = def.bones.find((bone) => bone.name === 'weapon')!;
      const rig = new DessertRigPlayer(def, {});
      try {
        const grip = [weapon.anchorX!, weapon.anchorY!] as const;
        rig.setFacing('left');
        const left = rig.getProjectileMuzzle()!;
        expect(left.x).toBeLessThan(rig.getBonePoint('weapon', grip)!.x);
        rig.setFacing('right');
        const right = rig.getProjectileMuzzle()!;
        expect(right.x).toBeGreaterThan(rig.getBonePoint('weapon', grip)!.x);
        expect(right.x).toBeCloseTo(-left.x);
        expect(right.y).toBeCloseTo(left.y);
      } finally {
        rig.destroy();
      }
    }
  });

  it('waits for the battle windup to end when elapsed rig time crosses the release marker', () => {
    const rig = new DessertRigPlayer(getRigDef('basic-supporter'), {});
    let releaseCount = 0;
    try {
      rig.play('skill', { windupDuration: 0.2, onHitFrame: () => { releaseCount += 1; } });
      rig.update(0.21, true);
      expect(releaseCount).toBe(0);
      rig.update(0, false);
      expect(releaseCount).toBe(1);
      rig.update(0.02, false);
      expect(releaseCount).toBe(1);
    } finally {
      rig.destroy();
    }
  });

  it('gives each delivered rig a registered normal attack and a motion for every skill', () => {
    const authoredIds = getRegisteredRigIds().filter((id) => id.startsWith('basic-') || id === 'sera' || id === 'cayenne');
    expect(authoredIds).toHaveLength(10);
    for (const id of authoredIds) {
      const rig = getRigDef(id);
      const motions = Object.values(rig.skillAnimations ?? {});
      const isElite = id === 'sera' || id === 'cayenne';
      expect(motions).toHaveLength(isElite ? 3 : 1);
      const clipIds = motions.flatMap(({ attack, activation }) =>
        [activation, attack].filter((clipId): clipId is string => clipId !== undefined),
      );
      expect(new Set(clipIds).size).toBe(clipIds.length);
      for (const clipId of ['attack', ...clipIds]) {
        const clip = rig.clips[clipId];
        expect(clip.hitPoint, clip.name).toBeGreaterThan(0);
        expect(clip.hitPoint, clip.name).toBeLessThan(1);
        expect(clip.tracks.armFront, clip.name).toBeDefined();
      }
    }
  });

  it('keeps the Batch 3 release clips and V2 gear attached through every variant', () => {
    for (const id of ['sera', 'merlot', 'anise']) {
      const def = getRigDef(id);
      const bones = new Map(def.bones.map((bone) => [bone.name, bone]));
      expect(def.battleScale).toBe(0.62);
      expect(hasRigLoader(id)).toBe(true);
      expect(bones.get('hairBack')).toMatchObject({ parent: 'head', zIndex: 10 });
      expect(bones.get('armBack')).toMatchObject({ parent: 'torso', zIndex: 42 });
      expect(bones.get('forearmBack')?.parent).toBe('armBack');
      expect(bones.get('shield')?.parent).toBe('forearmBack');
      expect(bones.get('weapon')?.parent).toBe(id === 'anise' ? 'forearmFront' : 'armFront');
      expect(bones.has('hat')).toBe(false);

      const skills = Object.values(def.skillAnimations ?? {});
      expect(skills).toHaveLength(3);
      const ids = skills.flatMap(({ attack, activation }) =>
        [attack, activation].filter((clipId): clipId is string => clipId !== undefined),
      );
      expect(new Set(ids).size).toBe(ids.length);
      for (const clipId of ids) {
        const clip = def.clips[clipId];
        expect(clip.hitPoint).toBeGreaterThan(0);
        expect(clip.hitPoint).toBeLessThan(1);
        expect(clip.tracks.armFront?.length).toBeGreaterThan(0);
        expect(clip.tracks.torso?.some((key) => key.skewX)).toBe(true);
      }

      for (const clip of Object.values(def.clips)) {
        for (const variant of def.variants) {
          const tracks = resolveClipTracks(clip.id, def.clips, variant.clipOverrides?.[clip.id]);
          for (const bone of def.bones) {
            const sample = (phase: number) => sampleBoneTransform(bone, tracks[bone.name], phase, variant.params);
            if (clip.loop) expect(sample(0)).toEqual(sample(1));
            if (bone.partId && bone.name !== 'head') {
              for (let step = 0; step <= 20; step++) {
                expect(sample(step / 20)).toMatchObject({ x: bone.restX, y: bone.restY });
              }
            }
          }
        }
      }
    }
  });

  it('resolves all built-in rigs and preserves bone parents and inherited animations', () => {
    const rigIds = getRegisteredRigIds();
    const original = ['croissant', 'croissant_v2', 'souffle', 'macaron', 'pudding', 'blueberry', 'mint'];
    expect(rigIds).toEqual([
      ...original,
      'basic-vanguard', 'basic-guard', 'basic-defender', 'basic-sniper', 'basic-caster',
      'basic-medic', 'basic-supporter', 'basic-specialist', 'sera', 'cayenne', 'merlot',
      'anise', 'ginger', 'cassia', 'cumin', 'misha',
    ]);

    const skillFxStyles = new Set<string>();
    const projectileStyles = new Set<string>();

    const compactCounts: Record<string, readonly [number, number]> = {
      croissant_v2: [9, 7], souffle: [11, 9], mint: [11, 9], cayenne: [12, 10],
      sera: [12, 10], merlot: [12, 10], anise: [13, 11],
      ginger: [13, 11], cassia: [13, 11], cumin: [14, 12],
      misha: [11, 9], 'basic-vanguard': [12, 10], 'basic-guard': [13, 11],
      'basic-defender': [12, 10], 'basic-sniper': [13, 11], 'basic-caster': [13, 11],
      'basic-medic': [12, 10], 'basic-supporter': [12, 10], 'basic-specialist': [12, 10],
      macaron: [11, 9], pudding: [11, 9], blueberry: [11, 9],
    };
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

      const [expectedBones, expectedParts] = compactCounts[rigId] ?? [12, 10];
      expect(def.bones).toHaveLength(expectedBones);
      expect(def.bones.filter((bone) => bone.partId)).toHaveLength(expectedParts);
      if (rigId === 'souffle') {
        const torso = def.bones.find((bone) => bone.name === 'torso')!;
        expect(def.bones).toContainEqual(expect.objectContaining({ name: 'forearmBack', parent: 'armBack', partId: 'forearmBack' }));
        expect(def.bones.find((bone) => bone.name === 'armBack')!.zIndex).toBeLessThan(torso.zIndex);
        expect(def.bones.find((bone) => bone.name === 'forearmBack')!.zIndex).toBeGreaterThan(torso.zIndex);
      }
      if (rigId === 'anise') {
        expect(def.bones).toContainEqual(expect.objectContaining({ name: 'forearmFront', parent: 'armFront', partId: 'forearmFront' }));
        expect(def.bones).toContainEqual(expect.objectContaining({ name: 'weapon', parent: 'forearmFront' }));
        expect(attackTracks.forearmFront?.length).toBeGreaterThan(0);
      }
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
