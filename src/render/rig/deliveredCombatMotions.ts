import type { AnimationClipDef, Keyframe, RigCharacterDef } from './types';

type CombatMotion = Pick<RigCharacterDef, 'clips' | 'skillAnimations' | 'skillFx'>;

function rotation(...keys: readonly [time: number, rotation: number][]): Keyframe[] {
  return keys.map(([time, rotation]) => ({ time, rotation }));
}

function shift(...keys: readonly [time: number, x: number, y: number][]): Keyframe[] {
  return keys.map(([time, x, y]) => ({ time, x, y }));
}

const oatIdle: AnimationClipDef = {
  id: 'idle', name: '架锅待机', loop: true, duration: 2.4,
  tracks: {
    pelvis: shift([0, 0, 3], [0.48, 0, 1.5], [1, 0, 3]),
    torso: rotation([0, 6], [0.48, 4], [1, 6]),
    head: rotation([0, -5], [0.48, -3], [1, -5]),
    legFront: rotation([0, 13]),
    legBack: rotation([0, -12]),
    armFront: rotation([0, -13], [0.48, -9], [1, -13]),
    armBack: rotation([0, -39], [0.48, -42], [1, -39]),
    shield: rotation([0, 33]),
    weapon: rotation([0, 28]),
    hairBack: rotation([0, 0], [0.58, -3], [1, 0]),
  },
};

const oatAttack: AnimationClipDef = {
  id: 'attack', name: '擀杖短砸', loop: false, duration: 0.65, hitPoint: 0.4,
  tracks: {
    ...oatIdle.tracks,
    // Keep the off-hand in front while the loaded main hand passes above it.
    pelvis: shift([0, 0, 3], [0.27, -5, 5], [0.4, 9, 5], [0.54, 7, 6], [1, 0, 3]),
    torso: rotation([0, 6], [0.27, -13], [0.4, 20], [0.55, 15], [1, 6]),
    head: rotation([0, -5], [0.27, 8], [0.4, -13], [1, -5]),
    armFront: [
      { time: 0, rotation: -13 },
      { time: 0.27, rotation: -113, x: -2, y: -4 },
      { time: 0.4, rotation: -69, x: 14, y: -2, easing: 'easeInQuad' },
      { time: 0.55, rotation: -53, x: 11, y: 1 },
      { time: 1, rotation: -13 },
    ],
    weapon: rotation([0, 28], [0.27, 48], [0.4, 83], [0.55, 91], [1, 28]),
    armBack: rotation([0, -39], [0.27, -43], [0.4, -34], [1, -39]),
    shield: rotation([0, 33], [0.27, 51], [0.4, 17], [1, 33]),
  },
};

const oatBrace: AnimationClipDef = {
  id: 'skill', name: '举盾防御', loop: false, duration: 0.63, hitPoint: 0.29,
  tracks: {
    ...oatIdle.tracks,
    pelvis: shift([0, 0, 3], [0.18, -3, 2], [0.29, 5, 7], [0.72, 3, 6], [1, 0, 3]),
    torso: rotation([0, 6], [0.18, -9], [0.29, 15], [0.72, 12], [1, 6]),
    head: rotation([0, -5], [0.29, -14], [0.72, -12], [1, -5]),
    armBack: [
      { time: 0, rotation: -39 },
      { time: 0.18, rotation: -58, y: -4 },
      { time: 0.29, rotation: -76, x: 5, y: -9 },
      { time: 0.72, rotation: -68, x: 3, y: -7 },
      { time: 1, rotation: -39 },
    ],
    shield: rotation([0, 33], [0.18, 56], [0.29, 69], [0.72, 63], [1, 33]),
    armFront: rotation([0, -13], [0.29, 15], [0.72, 8], [1, -13]),
    weapon: rotation([0, 28], [0.29, 62], [0.72, 56], [1, 28]),
  },
};

const cayenneIdle: AnimationClipDef = {
  id: 'idle', name: '插兜亮刃', loop: true, duration: 2.15,
  tracks: {
    pelvis: shift([0, 4, 1], [0.43, 5, 0], [0.74, 3, 1], [1, 4, 1]),
    torso: rotation([0, -8], [0.43, -10], [0.74, -7], [1, -8]),
    head: rotation([0, 9], [0.43, 8], [0.74, 12], [1, 9]),
    legBack: rotation([0, -17]),
    legFront: rotation([0, 5]),
    armFront: rotation([0, 0], [0.43, 4], [0.74, -2], [1, 0]),
    forearmFront: rotation([0, 0], [0.43, -6], [0.74, 3], [1, 0]),
    weapon: rotation([0, 0], [0.43, 5], [0.74, -4], [1, 0]),
    hairBack: rotation([0, -4], [0.5, 3], [1, -4]),
  },
};

// The shoulder stays on the torso and the grip stays on the forearm.
// Turn the torso and hips for reach; drive the cut with shoulder, elbow and wrist rotation.
const cayenneAttack: AnimationClipDef = {
  id: 'attack', name: '反腕上撩', loop: false, duration: 0.56, hitPoint: 0.49,
  tracks: {
    ...cayenneIdle.tracks,
    pelvis: shift([0, 4, 1], [0.32, -4, 4], [0.49, 9, 0], [0.64, 12, 0], [1, 4, 1]),
    torso: rotation([0, -8], [0.32, -19], [0.49, 14], [0.64, 19], [1, -8]),
    head: rotation([0, 9], [0.32, 16], [0.49, -13], [0.64, -9], [1, 9]),
    armFront: rotation([0, 0], [0.32, 21], [0.49, -111], [0.64, -156], [1, 0]),
    forearmFront: rotation([0, 0], [0.32, 11], [0.49, -15], [0.64, 17], [1, 0]),
    weapon: rotation([0, 0], [0.32, 3], [0.46, -53], [0.49, -60], [0.64, -91], [1, 0]),
    hairBack: rotation([0, -4], [0.44, 12], [0.64, -20], [1, -4]),
  },
};

const flashCut: AnimationClipDef = {
  ...cayenneAttack,
  id: 'skill', name: '猛火快切', duration: 0.42, hitPoint: 0.53,
  bladeFlash: { color: 0xffa547, arcs: 2 },
  tracks: {
    ...cayenneIdle.tracks,
    pelvis: shift([0, 4, 1], [0.41, 2, 2], [0.53, 8, 2], [0.67, 5, 0], [1, 4, 1]),
    torso: rotation([0, -8], [0.41, -4], [0.53, 10], [0.67, -3], [1, -8]),
    head: rotation([0, 9], [0.53, -6], [1, 9]),
    armFront: rotation([0, 0], [0.41, -42], [0.53, -106], [0.67, -91], [1, 0]),
    forearmFront: rotation([0, 0], [0.41, 27], [0.53, -17], [0.67, 11], [1, 0]),
    weapon: rotation([0, 0], [0.41, -42], [0.53, -35], [0.67, -71], [1, 0]),
    hairBack: rotation([0, -4], [0.55, -12], [1, -4]),
  },
};

const moltenEdge: AnimationClipDef = {
  ...cayenneAttack,
  id: 'attack_molten_edge', name: '熔芯炙刃', duration: 0.73, hitPoint: 0.38,
  bladeFlash: { color: 0xff622d, arcs: 1 },
  tracks: {
    ...cayenneIdle.tracks,
    pelvis: shift([0, 4, 1], [0.26, -5, -3], [0.38, 11, 5], [0.56, 12, 6], [1, 4, 1]),
    torso: rotation([0, -8], [0.26, -20], [0.38, 25], [0.56, 22], [1, -8]),
    head: rotation([0, 9], [0.26, 7], [0.38, -17], [0.56, -12], [1, 9]),
    armFront: rotation([0, 0], [0.13, -121], [0.26, -203], [0.38, -106], [0.56, -79], [1, 0]),
    forearmFront: rotation([0, 0], [0.26, 48], [0.38, -17], [0.56, -36], [1, 0]),
    weapon: rotation([0, 0], [0.13, -27], [0.26, -86], [0.38, -23], [0.56, -17], [1, 0]),
    hairBack: rotation([0, -4], [0.27, 13], [0.52, -22], [1, -4]),
  },
};

const ringOfFire: AnimationClipDef = {
  ...cayenneAttack,
  id: 'attack_ring_of_fire', name: '炽焰环切', duration: 0.69, hitPoint: 0.4,
  bladeFlash: { color: 0xff8338, arcs: 3 },
  tracks: {
    ...cayenneIdle.tracks,
    pelvis: shift([0, 4, 1], [0.29, -7, 5], [0.4, 7, 0], [0.61, 11, -2], [1, 4, 1]),
    torso: rotation([0, -8], [0.29, -32], [0.4, 13], [0.61, 26], [1, -8]),
    head: rotation([0, 9], [0.29, 24], [0.4, -10], [0.61, -16], [1, 9]),
    armFront: rotation([0, 0], [0.29, 37], [0.4, -125], [0.61, -164], [1, 0]),
    forearmFront: rotation([0, 0], [0.29, 17], [0.4, 4], [0.61, 34], [1, 0]),
    weapon: rotation([0, 0], [0.29, -14], [0.4, -46], [0.61, -93], [1, 0]),
    hairBack: rotation([0, -4], [0.31, 24], [0.56, -30], [1, -4]),
  },
};

export const DELIVERED_COMBAT_MOTIONS: Partial<Record<string, CombatMotion>> = {
  'basic-defender': {
    clips: { idle: oatIdle, attack: oatAttack, skill: oatBrace },
    skillAnimations: { 'sk-basic-defender': { activation: 'skill' } },
    skillFx: {
      style: 'caramel_fortress_shield',
      primaryColor: '#DFC49E',
      secondaryColor: '#856044',
      accentColor: '#FFF0CF',
    },
  },
  cayenne: {
    clips: {
      idle: cayenneIdle, attack: cayenneAttack,
      [flashCut.id]: flashCut,
      [moltenEdge.id]: moltenEdge,
      [ringOfFire.id]: ringOfFire,
    },
    skillAnimations: {
      'sk-cayenne-flash-cut': { attack: flashCut.id },
      'sk-cayenne-molten-edge': { attack: moltenEdge.id },
      'sk-cayenne-ring-of-fire': { attack: ringOfFire.id },
    },
  },
};
