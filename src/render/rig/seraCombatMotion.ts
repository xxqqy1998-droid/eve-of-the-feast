import type { AnimationClipDef, Keyframe, RigCharacterDef } from './types';

function turn(...keys: readonly [time: number, angle: number][]): Keyframe[] {
  return keys.map(([time, rotation]) => ({ time, rotation }));
}

function weight(...keys: readonly [time: number, x: number, y: number][]): Keyframe[] {
  return keys.map(([time, x, y]) => ({ time, x, y }));
}

const idle: AnimationClipDef = {
  id: 'idle', name: '夹账倚铲', duration: 2.65, loop: true,
  tracks: {
    pelvis: weight([0, -2, 0], [0.52, -3, -1.5], [1, -2, 0]),
    torso: turn([0, -9], [0.52, -12], [1, -9]),
    head: turn([0, 12], [0.52, 14], [1, 12]),
    armFront: turn([0, -39], [0.52, -43], [1, -39]),
    weapon: turn([0, -34], [0.52, -31], [1, -34]),
    armBack: turn([0, 33]),
    shield: turn([0, -19]),
    legFront: turn([0, 7]),
    legBack: turn([0, -12]),
    hairBack: turn([0, -9], [0.66, -3], [1, -9]),
  },
};

const attack: AnimationClipDef = {
  id: 'attack', name: '撑铲截浪', duration: 0.63, hitPoint: 0.44, loop: false,
  tracks: {
    ...idle.tracks,
    // Plant the back heel, then let the hip drive the long handle across the body.
    pelvis: weight([0, -2, 0], [0.29, -9, 4], [0.44, 9, 2], [0.63, 12, 3], [1, -2, 0]),
    torso: turn([0, -9], [0.29, -23], [0.44, 14], [0.63, 19], [1, -9]),
    head: turn([0, 12], [0.29, 22], [0.44, -13], [0.63, -15], [1, 12]),
    armFront: turn([0, -39], [0.29, 88], [0.44, 52], [0.63, 40], [1, -39]),
    weapon: turn([0, -34], [0.29, -39], [0.44, -10], [0.63, 4], [1, -34]),
    armBack: turn([0, 33], [0.29, 41], [0.44, 21], [1, 33]),
    legFront: turn([0, 7], [0.29, 17], [0.44, -3], [1, 7]),
    hairBack: turn([0, -9], [0.34, 14], [0.64, -27], [1, -9]),
  },
};

const tideShovel: AnimationClipDef = {
  id: 'skill', name: '回潮垫铲', duration: 0.48, hitPoint: 0.54, loop: false,
  bladeFlash: { style: 'tide', color: 0x56c7e0, arcs: 1, reach: 28, thickness: 4 },
  tracks: {
    ...idle.tracks,
    pelvis: weight([0, -2, 0], [0.37, -5, 6], [0.54, 6, 6], [0.71, 8, 3], [1, -2, 0]),
    torso: turn([0, -9], [0.37, -13], [0.54, 9], [0.71, 13], [1, -9]),
    head: turn([0, 12], [0.54, -5], [1, 12]),
    armFront: turn([0, -39], [0.37, 116], [0.54, 81], [0.71, 67], [1, -39]),
    weapon: turn([0, -34], [0.37, -76], [0.54, -39], [0.71, -31], [1, -34]),
    legBack: turn([0, -12], [0.37, -23], [0.72, -19], [1, -12]),
  },
};

const waveFlip: AnimationClipDef = {
  id: 'attack_wave_flip', name: '破浪掀锅斩', duration: 0.78, hitPoint: 0.39, loop: false,
  bladeFlash: { style: 'tide', color: 0x3d8bec, arcs: 1, reach: 46, thickness: 9 },
  tracks: {
    ...idle.tracks,
    pelvis: weight([0, -2, 0], [0.25, -10, 7], [0.39, 13, 1], [0.61, 11, -5], [1, -2, 0]),
    torso: turn([0, -9], [0.25, 16], [0.39, -13], [0.61, -22], [1, -9]),
    head: turn([0, 12], [0.25, -14], [0.39, 15], [0.61, 23], [1, 12]),
    armFront: turn([0, -39], [0.25, 140], [0.39, 39], [0.61, -12], [1, -39]),
    weapon: turn([0, -34], [0.25, -76], [0.39, -13], [0.61, -26], [1, -34]),
    armBack: turn([0, 33], [0.25, 55], [0.39, 15], [0.61, 5], [1, 33]),
    legFront: turn([0, 7], [0.25, 26], [0.39, -9], [0.61, -16], [1, 7]),
    hairBack: turn([0, -9], [0.30, 24], [0.61, -29], [1, -9]),
  },
};

const breakwater: AnimationClipDef = {
  id: 'skill_breakwater', name: '黑盐破潮线·推浪', duration: 0.69, hitPoint: 0.36, loop: false,
  bladeFlash: { style: 'tide', color: 0x2278b4, arcs: 3, reach: 64, thickness: 11 },
  tracks: {
    ...idle.tracks,
    pelvis: weight([0, -2, 0], [0.24, -3, -5], [0.36, 16, 7], [0.62, 11, 8], [1, -2, 0]),
    torso: turn([0, -9], [0.24, -24], [0.36, 26], [0.62, 24], [1, -9]),
    armFront: turn([0, -39], [0.24, -9], [0.36, 70], [0.62, 84], [1, -39]),
    weapon: turn([0, -34], [0.24, -53], [0.36, -24], [0.62, -45], [1, -34]),
    armBack: turn([0, 33], [0.24, 23], [0.36, 68], [0.62, 57], [1, 33]),
    head: turn([0, 12], [0.24, 23], [0.36, -20], [0.62, -16], [1, 12]),
    legBack: turn([0, -12], [0.36, -27], [0.62, -22], [1, -12]),
  },
};

const breakwaterSweep: AnimationClipDef = {
  id: 'attack_breakwater', name: '黑盐破潮线·横扫', duration: 0.75, hitPoint: 0.43, loop: false,
  bladeFlash: { style: 'tide', color: 0x53cee0, arcs: 2, reach: 53, thickness: 6 },
  tracks: {
    ...idle.tracks,
    pelvis: weight([0, -2, 0], [0.28, -11, 2], [0.43, 10, 4], [0.66, 12, 6], [1, -2, 0]),
    torso: turn([0, -9], [0.28, -32], [0.43, 16], [0.66, 34], [1, -9]),
    head: turn([0, 12], [0.28, 25], [0.43, -12], [0.66, -23], [1, 12]),
    armFront: turn([0, -39], [0.28, -18], [0.43, 75], [0.66, 113], [1, -39]),
    weapon: turn([0, -34], [0.28, -20], [0.43, -39], [0.66, -59], [1, -34]),
    armBack: turn([0, 33], [0.28, 55], [0.43, 33], [0.66, 67], [1, 33]),
    hairBack: turn([0, -9], [0.34, 26], [0.67, -35], [1, -9]),
  },
};

const deploy: AnimationClipDef = {
  id: 'deploy', name: '落脚压舱', duration: 0.42, loop: false,
  tracks: {
    ...idle.tracks,
    pelvis: weight([0, -2, -10], [0.32, -2, 5], [0.72, -3, 0], [1, -2, 0]),
    torso: turn([0, 13], [0.34, 20], [1, -9]),
    armFront: turn([0, 94], [0.36, 78], [1, -39]),
    weapon: turn([0, -34], [0.36, -19], [1, -34]),
  },
};

const hit: AnimationClipDef = {
  id: 'hit', name: '护账卸力', duration: 0.37, loop: false,
  tracks: {
    ...idle.tracks,
    pelvis: weight([0, -2, 0], [0.19, -8, 3], [1, -2, 0]),
    torso: turn([0, -9], [0.20, -25], [1, -9]),
    armBack: turn([0, 33], [0.24, -22], [1, 33]),
    shield: turn([0, -19], [0.24, 35], [1, -19]),
  },
};

export const SERA_COMBAT_MOTION: Pick<RigCharacterDef, 'clips' | 'skillAnimations'> = {
  clips: Object.fromEntries(
    [idle, attack, tideShovel, waveFlip, breakwater, breakwaterSweep, deploy, hit].map((clip) => [clip.id, clip]),
  ),
  skillAnimations: {
    'sk-sera-tide-shovel': { attack: tideShovel.id },
    'sk-sera-wave-flip': { attack: waveFlip.id },
    'sk-sera-breakwater': { activation: breakwater.id, activationAtHit: true, attack: breakwaterSweep.id },
  },
};
