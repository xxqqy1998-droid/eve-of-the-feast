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
  id: 'idle', name: '沉刃待机', loop: true, duration: 1.7,
  tracks: {
    pelvis: shift([0, -3, 0], [0.25, -2, -1], [0.63, -4, 1], [1, -3, 0]),
    torso: rotation([0, -10], [0.25, -8], [0.63, -12], [1, -10]),
    head: rotation([0, 10], [0.25, 8], [0.63, 12], [1, 10]),
    legBack: rotation([0, -13]),
    legFront: rotation([0, 16]),
    armFront: rotation([0, -32], [0.25, -29], [0.63, -34], [1, -32]),
    weapon: rotation([0, 99], [0.25, 97], [0.63, 101], [1, 99]),
    armBack: rotation([0, 25], [0.61, 30], [1, 25]),
    shield: rotation([0, -15]),
    hairBack: rotation([0, -4], [0.35, 3], [0.74, -6], [1, -4]),
  },
};

const cayenneAttack: AnimationClipDef = {
  id: 'attack', name: '挑刃斜切', loop: false, duration: 0.53, hitPoint: 0.49,
  tracks: {
    ...cayenneIdle.tracks,
    pelvis: shift([0, -3, 0], [0.36, -9, 2], [0.49, 12, -2], [0.63, 15, 0], [1, -3, 0]),
    torso: rotation([0, -10], [0.36, -22], [0.49, 16], [0.64, 21], [1, -10]),
    head: rotation([0, 10], [0.36, 18], [0.49, -14], [0.64, -16], [1, 10]),
    armFront: [
      { time: 0, rotation: -32 },
      { time: 0.36, rotation: 26, x: -4, y: 4 },
      { time: 0.49, rotation: -89, x: 10, y: -4, easing: 'easeInQuad' },
      { time: 0.64, rotation: -107, x: 11, y: -8 },
      { time: 1, rotation: -32 },
    ],
    weapon: rotation([0, 99], [0.36, 76], [0.49, 91], [0.64, 98], [1, 99]),
    armBack: rotation([0, 25], [0.36, 41], [0.49, 8], [0.75, 16], [1, 25]),
    hairBack: rotation([0, -4], [0.42, 16], [0.64, -25], [1, -4]),
  },
};

const flashCut: AnimationClipDef = {
  ...cayenneAttack,
  id: 'skill', name: '猛火快切', duration: 0.42, hitPoint: 0.53,
  bladeFlash: { color: 0xffa547, arcs: 2 },
  tracks: {
    ...cayenneAttack.tracks,
    pelvis: shift([0, -3, 0], [0.41, -4, 3], [0.53, 11, 2], [0.68, 8, 1], [1, -3, 0]),
    torso: rotation([0, -10], [0.41, -4], [0.53, 13], [0.68, -5], [1, -10]),
    armFront: [
      { time: 0, rotation: -32 },
      { time: 0.41, rotation: -53, x: -5, y: 3 },
      { time: 0.53, rotation: -84, x: 13, y: 0, easing: 'easeInQuad' },
      { time: 0.68, rotation: -61, x: 7, y: -7 },
      { time: 1, rotation: -32 },
    ],
    weapon: rotation([0, 99], [0.41, 113], [0.53, 105], [0.68, 71], [1, 99]),
  },
};

const moltenEdge: AnimationClipDef = {
  ...cayenneAttack,
  id: 'attack_molten_edge', name: '熔芯炙刃', duration: 0.7, hitPoint: 0.38,
  bladeFlash: { color: 0xff622d, arcs: 1 },
  tracks: {
    ...cayenneAttack.tracks,
    pelvis: shift([0, -3, 0], [0.28, -8, -3], [0.38, 9, 6], [0.64, 11, 6], [1, -3, 0]),
    torso: rotation([0, -10], [0.28, -24], [0.38, 26], [0.64, 19], [1, -10]),
    armFront: [
      { time: 0, rotation: -32 },
      { time: 0.28, rotation: -161, x: -2, y: -9 },
      { time: 0.38, rotation: -69, x: 15, y: 0, easing: 'easeInQuad' },
      { time: 0.64, rotation: -43, x: 11, y: 4 },
      { time: 1, rotation: -32 },
    ],
    weapon: rotation([0, 99], [0.28, 58], [0.38, 114], [0.64, 117], [1, 99]),
  },
};

const ringOfFire: AnimationClipDef = {
  ...cayenneAttack,
  id: 'attack_ring_of_fire', name: '炽焰环切', duration: 0.66, hitPoint: 0.4,
  bladeFlash: { color: 0xff8338, arcs: 3 },
  tracks: {
    ...cayenneAttack.tracks,
    pelvis: shift([0, -3, 0], [0.3, -9, 5], [0.4, 8, 1], [0.66, 10, -4], [1, -3, 0]),
    torso: rotation([0, -10], [0.3, -29], [0.4, 9], [0.66, 24], [1, -10]),
    armFront: [
      { time: 0, rotation: -32 },
      { time: 0.3, rotation: 39, x: -11, y: 5 },
      { time: 0.4, rotation: -83, x: 16, y: -2, easing: 'easeInQuad' },
      { time: 0.66, rotation: -132, x: 10, y: -9 },
      { time: 1, rotation: -32 },
    ],
    weapon: rotation([0, 99], [0.3, 46], [0.4, 104], [0.66, 92], [1, 99]),
    armBack: rotation([0, 25], [0.3, 62], [0.4, -12], [0.66, -28], [1, 25]),
    hairBack: rotation([0, -4], [0.33, 23], [0.56, -31], [1, -4]),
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
