import { CHIBI_V2_MOTION, jellyImpactTracks } from './chibiV2Motion';
import type { AnimationClipDef, Keyframe, RigCharacterDef } from './types';

const rest = { time: 0 };
const settle = { time: 1, easing: 'easeOutElastic' } as const;

function turn(...keys: readonly [time: number, rotation: number][]): Keyframe[] {
  return [rest, ...keys.map(([time, rotation]) => ({ time, rotation })), settle];
}

const idle: AnimationClipDef = {
  ...CHIBI_V2_MOTION.idle,
  name: '夹账倚铲', duration: 2.65,
  tracks: {
    ...CHIBI_V2_MOTION.idle.tracks,
    armBack: turn([0.42, 4]),
    shield: turn([0.51, -6]),
    hairBack: turn([0.64, 3]),
  },
};

const attack: AnimationClipDef = {
  id: 'attack', name: '撑铲截浪', duration: 0.63, hitPoint: 0.44, loop: false,
  tracks: {
    ...jellyImpactTracks(0.27, 0.44, [-5, 9, 2], 8),
    armFront: turn([0.27, -22], [0.44, 34], [0.62, 29]),
    weapon: turn([0.27, -8], [0.44, 13], [0.67, 8]),
    legBack: turn([0.27, 5], [0.44, -6]),
    hairBack: turn([0.33, 7], [0.67, -6]),
  },
};

const tideShovel: AnimationClipDef = {
  id: 'skill', name: '回潮垫铲', duration: 0.48, hitPoint: 0.54, loop: false,
  bladeFlash: { style: 'tide', color: 0x56c7e0, arcs: 1, reach: 28, thickness: 4 },
  tracks: {
    ...jellyImpactTracks(0.34, 0.54, [-4, 7, 4], 10),
    armFront: turn([0.34, 19], [0.54, 38], [0.72, 23]),
    weapon: turn([0.34, 10], [0.54, -14], [0.72, -8]),
    armBack: turn([0.34, -10], [0.54, 5]),
    legBack: turn([0.34, 8], [0.54, -7]),
  },
};

const waveFlip: AnimationClipDef = {
  id: 'attack_wave_flip', name: '破浪掀锅斩', duration: 0.78, hitPoint: 0.39, loop: false,
  bladeFlash: { style: 'tide', color: 0x3d8bec, arcs: 1, reach: 46, thickness: 9 },
  tracks: {
    ...jellyImpactTracks(0.24, 0.39, [-7, 12, -5], -11),
    armFront: turn([0.24, 43], [0.39, -34], [0.61, -21]),
    weapon: turn([0.24, 23], [0.39, -31], [0.61, -19]),
    armBack: turn([0.24, 18], [0.39, -26]),
    shield: turn([0.24, -16], [0.39, 46], [0.65, 23]),
    legBack: turn([0.24, 7], [0.42, -9]),
    hairBack: turn([0.30, -8], [0.62, 8]),
  },
};

const breakwater: AnimationClipDef = {
  id: 'skill_breakwater', name: '黑盐破潮线·推浪', duration: 0.69, hitPoint: 0.36, loop: false,
  bladeFlash: { style: 'tide', color: 0x2278b4, arcs: 3, reach: 64, thickness: 11 },
  tracks: {
    ...jellyImpactTracks(0.23, 0.36, [-3, 13, 4], 12),
    armFront: turn([0.23, -20], [0.36, 32], [0.62, 40]),
    weapon: turn([0.23, -9], [0.36, 12], [0.62, 18]),
    armBack: turn([0.23, 12], [0.36, -34], [0.62, -27]),
    shield: turn([0.23, -23], [0.36, 38], [0.62, 26]),
    legBack: turn([0.23, 5], [0.36, -10]),
  },
};

const breakwaterSweep: AnimationClipDef = {
  id: 'attack_breakwater', name: '黑盐破潮线·横扫', duration: 0.75, hitPoint: 0.43, loop: false,
  bladeFlash: { style: 'tide', color: 0x53cee0, arcs: 2, reach: 53, thickness: 6 },
  tracks: {
    ...jellyImpactTracks(0.28, 0.43, [-9, 10, 3], 14),
    armFront: turn([0.28, -41], [0.43, 36], [0.66, 49]),
    weapon: turn([0.28, -14], [0.43, 17], [0.66, 23]),
    armBack: turn([0.28, 15], [0.43, -13], [0.66, -21]),
    hairBack: turn([0.35, 9], [0.69, -9]),
  },
};

const deploy: AnimationClipDef = {
  id: 'deploy', name: '落脚压舱', duration: 0.42, loop: false,
  tracks: {
    pelvis: [{ time: 0, y: -10 },
      { time: 0.36, y: 4, scaleX: 1.08, scaleY: 0.94, easing: 'easeOutBack' }, settle],
    torso: turn([0.36, 7]),
    armFront: turn([0.24, -24], [0.45, 12]),
    weapon: turn([0.36, 9]),
  },
};

export const SERA_COMBAT_MOTION: Pick<RigCharacterDef, 'clips' | 'skillAnimations'> = {
  clips: {
    idle, attack, skill: tideShovel, deploy,
    [waveFlip.id]: waveFlip,
    [breakwater.id]: breakwater,
    [breakwaterSweep.id]: breakwaterSweep,
  },
  skillAnimations: {
    'sk-sera-tide-shovel': { attack: tideShovel.id },
    'sk-sera-wave-flip': { attack: waveFlip.id },
    'sk-sera-breakwater': { activation: breakwater.id, activationAtHit: true, attack: breakwaterSweep.id },
  },
};
