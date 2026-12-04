import { CHIBI_V2_MOTION, jellyImpactTracks } from './chibiV2Motion';
import { CH2_COMBAT_MOTIONS } from './ch2CombatMotions';
import { SERA_COMBAT_MOTION } from './seraCombatMotion';
import { STARTER_COMBAT_MOTIONS } from './starterCombatMotions';
import type { AnimationClipDef, Keyframe, RigCharacterDef } from './types';

type CombatMotion = Pick<RigCharacterDef, 'clips' | 'skillAnimations' | 'skillFx' | 'projectileStyle' | 'projectileMuzzle'>;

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
  ...CHIBI_V2_MOTION.idle,
  name: '叉腰平刃', duration: 2.15,
  tracks: {
    ...CHIBI_V2_MOTION.idle.tracks,
    forearmFront: rotation([0, 0], [0.43, -4], [0.74, 2], [1, 0]),
    weapon: rotation([0, 0], [0.43, 3], [0.74, -1], [1, 0]),
    hairBack: rotation([0, 0], [0.5, 3], [1, 0]),
    dragonTail: rotation([0, 0], [0.55, -5], [1, 0]),
  },
};

const cayenneMove: AnimationClipDef = {
  ...CHIBI_V2_MOTION.move,
  tracks: {
    ...CHIBI_V2_MOTION.move.tracks,
    weapon: rotation([0, 0], [0.25, 5], [0.75, -5], [1, 0]),
  },
};

function cayenneLean(hit: number, windup: number, recoil: number, drive: number): Keyframe[] {
  return [
    { time: 0 },
    { time: windup, rotation: recoil, skewX: -4, scaleX: 1.05, scaleY: 0.96 },
    { time: hit, rotation: drive, skewX: 4, scaleX: 0.96, scaleY: 1.05, easing: 'easeOutBack' },
    { time: 0.73, rotation: drive * 0.45, skewX: 2 },
    { time: 1, easing: 'easeOutElastic' },
  ];
}

// Shorten the blade's projected length as it passes toward the camera,
// then restore it at release. The grip stays at the same point in the hand.
function blade(...keys: readonly [time: number, rotation: number, length?: number][]): Keyframe[] {
  return keys.map(([time, rotation, length = 1]) => ({
    time, rotation, scaleX: length, scaleY: length,
  }));
}

// Combat clips lower the cleaver into guard before and after the sweep.
const cayenneGuardAngle = -11;

const cayenneAttack: AnimationClipDef = {
  id: 'attack', name: '半月划斩', loop: false, duration: 0.56, hitPoint: 0.49,
  bladeFlash: { color: 0xffbc72, arcs: 1, reach: 32, thickness: 4 },
  tracks: {
    ...cayenneIdle.tracks,
    pelvis: shift([0, 0, 0], [0.28, 0, 3], [0.41, 4, 1], [0.49, 9, 0], [0.64, 11, 0], [1, 0, 0]),
    torso: cayenneLean(0.49, 0.28, -8, 11),
    head: rotation([0, 0], [0.28, 16], [0.49, -10], [0.64, -7], [1, 0]),
    armFront: rotation([0, 0], [0.28, 18], [0.41, -80], [0.49, -110], [0.64, -115], [0.8, -76], [1, 0]),
    forearmFront: rotation([0, 0], [0.28, 12], [0.41, -16], [0.49, -15], [0.64, 8], [0.8, -13], [1, 0]),
    weapon: blade([0, cayenneGuardAngle], [0.28, -77], [0.41, 0, 0.43], [0.49, -12], [0.64, -39], [0.8, -28, 0.44], [1, cayenneGuardAngle]),
    hairBack: rotation([0, 0], [0.42, 12], [0.64, -8], [1, 0]),
  },
};

const flashCut: AnimationClipDef = {
  ...cayenneAttack,
  id: 'skill', name: '猛火快切', duration: 0.42, hitPoint: 0.53,
  bladeFlash: { color: 0xffa547, arcs: 2, reach: 30, thickness: 5 },
  tracks: {
    ...cayenneIdle.tracks,
    pelvis: shift([0, 0, 0], [0.33, 2, 2], [0.53, 8, 2], [0.66, 5, 0], [1, 0, 0]),
    torso: cayenneLean(0.53, 0.36, -5, 8),
    head: rotation([0, 0], [0.53, -6], [1, 0]),
    armFront: rotation([0, 0], [0.36, -22], [0.45, -78], [0.53, -102], [0.65, -104], [0.81, -73], [1, 0]),
    forearmFront: rotation([0, 0], [0.36, 8], [0.45, -10], [0.53, -13], [0.65, 4], [0.81, -11], [1, 0]),
    weapon: blade([0, cayenneGuardAngle], [0.36, -37, 0.77], [0.45, 3, 0.45], [0.53, -20], [0.65, -45], [0.81, -31, 0.46], [1, cayenneGuardAngle]),
    hairBack: rotation([0, 0], [0.55, -12], [1, 0]),
  },
};

const moltenEdge: AnimationClipDef = {
  ...cayenneAttack,
  id: 'attack_molten_edge', name: '熔芯炙刃', duration: 0.73, hitPoint: 0.38,
  bladeFlash: { color: 0xff622d, arcs: 1, reach: 44, thickness: 8 },
  tracks: {
    ...cayenneIdle.tracks,
    pelvis: shift([0, 0, 0], [0.25, -5, 4], [0.33, 4, 1], [0.38, 12, 3], [0.57, 13, 4], [1, 0, 0]),
    torso: cayenneLean(0.38, 0.25, -10, 13),
    head: rotation([0, 0], [0.25, 20], [0.38, -14], [0.57, -12], [1, 0]),
    armFront: rotation([0, 0], [0.25, 26], [0.33, -81], [0.38, -117], [0.57, -113], [0.78, -77], [1, 0]),
    forearmFront: rotation([0, 0], [0.25, 6], [0.33, -13], [0.38, -17], [0.57, 4], [0.78, -15], [1, 0]),
    weapon: blade([0, cayenneGuardAngle], [0.25, -77], [0.33, 3, 0.42], [0.38, -13], [0.57, -40], [0.78, -24, 0.43], [1, cayenneGuardAngle]),
    hairBack: rotation([0, 0], [0.25, 14], [0.52, -12], [1, 0]),
  },
};

const ringOfFire: AnimationClipDef = {
  ...cayenneAttack,
  id: 'attack_ring_of_fire', name: '炽焰环切', duration: 0.69, hitPoint: 0.4,
  bladeFlash: { color: 0xff8338, arcs: 3, reach: 45, thickness: 6 },
  tracks: {
    ...cayenneIdle.tracks,
    pelvis: shift([0, 0, 0], [0.27, -7, 5], [0.34, 2, 0], [0.4, 9, 0], [0.59, 12, -1], [1, 0, 0]),
    torso: cayenneLean(0.4, 0.27, -12, 12),
    head: rotation([0, 0], [0.27, 24], [0.4, -10], [0.59, -16], [1, 0]),
    armFront: rotation([0, 0], [0.27, 32], [0.34, -81], [0.4, -117], [0.59, -124], [0.78, -83], [1, 0]),
    forearmFront: rotation([0, 0], [0.27, 8], [0.34, -17], [0.4, -17], [0.59, 12], [0.78, -10], [1, 0]),
    weapon: blade([0, cayenneGuardAngle], [0.27, -85], [0.34, 1, 0.42], [0.4, -12], [0.59, -32], [0.78, -30, 0.43], [1, cayenneGuardAngle]),
    hairBack: rotation([0, 0], [0.31, 10], [0.56, -12], [1, 0]),
  },
};

const merlotIdle: AnimationClipDef = {
  ...CHIBI_V2_MOTION.idle,
  name: '微醺轻晃', duration: 2.85,
  tracks: {
    ...CHIBI_V2_MOTION.idle.tracks,
    pelvis: [{ time: 0 }, { time: 0.26, x: -2, y: 1 }, { time: 0.7, x: 2, y: -0.7 },
      { time: 1, easing: 'easeOutElastic' }],
    torso: [{ time: 0 }, { time: 0.3, rotation: -3, skewX: -3 },
      { time: 0.72, rotation: 4, skewX: 3 }, { time: 1, easing: 'easeOutElastic' }],
    head: rotation([0, 0], [0.3, 4], [0.72, -4], [1, 0]),
    armFront: rotation([0, 0], [0.38, -7], [0.78, 3], [1, 0]),
    weapon: rotation([0, 0], [0.4, 7], [0.8, -5], [1, 0]),
    armBack: rotation([0, 0], [0.42, 5], [0.8, -5], [1, 0]),
    shield: rotation([0, 0], [0.46, -6], [0.82, 5], [1, 0]),
    hairBack: rotation([0, 0], [0.52, -4], [0.84, 4], [1, 0]),
  },
};

const merlotAttack: AnimationClipDef = {
  id: 'attack', name: '醒发气泡抛投', loop: false, duration: 0.72, hitPoint: 0.42,
  tracks: {
    ...jellyImpactTracks(0.24, 0.42, [-4, 6, -1], 7),
    armFront: rotation([0, 0], [0.24, 19], [0.42, -24], [0.67, -12], [1, 0]),
    weapon: rotation([0, 0], [0.24, -15], [0.42, 14], [1, 0]),
    armBack: rotation([0, 0], [0.24, -9], [0.42, 14], [1, 0]),
    hairBack: rotation([0, 0], [0.30, 6], [0.67, -7], [1, 0]),
  },
};

const merlotSkill1: AnimationClipDef = {
  id: 'attack_merlot_bubble', name: '醒发气泡弹', loop: false, duration: 0.78, hitPoint: 0.5,
  bladeFlash: { color: 0xc084fc, arcs: 1, reach: 34, thickness: 5 },
  tracks: {
    ...jellyImpactTracks(0.32, 0.5, [-5, 8, -2], 10),
    armFront: rotation([0, 0], [0.16, 19], [0.28, -8], [0.38, 25], [0.5, -28], [0.72, -12], [1, 0]),
    weapon: rotation([0, 0], [0.16, -18], [0.28, 16], [0.38, -26], [0.5, 20], [1, 0]),
    armBack: rotation([0, 0], [0.32, -11], [0.5, 23], [1, 0]),
    shield: rotation([0, 0], [0.32, 13], [0.5, -19], [1, 0]),
    hairBack: rotation([0, 0], [0.36, 8], [0.63, -9], [1, 0]),
  },
};

const merlotSkill2: AnimationClipDef = {
  id: 'attack_merlot_vintage', name: '陈酿长流', loop: false, duration: 0.74, hitPoint: 0.44,
  bladeFlash: { color: 0x9333ea, arcs: 2, reach: 38, thickness: 4 },
  tracks: {
    ...jellyImpactTracks(0.22, 0.44, [-2, 4, 2], -7),
    armFront: rotation([0, 0], [0.22, -32], [0.44, -62], [0.68, -35], [1, 0]),
    weapon: rotation([0, 0], [0.22, 5], [0.44, -30], [0.68, -10], [1, 0]),
    armBack: rotation([0, 0], [0.22, 20], [0.44, -34], [0.69, -13], [1, 0]),
    shield: rotation([0, 0], [0.22, -12], [0.44, 45], [0.69, 18], [1, 0]),
    hairBack: rotation([0, 0], [0.30, -5], [0.57, 7], [1, 0]),
  },
};

const merlotSkill3: AnimationClipDef = {
  id: 'attack_merlot_toast', name: '圣窖祝酒域', loop: false, duration: 0.92, hitPoint: 0.5,
  bladeFlash: { color: 0xe879f9, arcs: 3, reach: 48, thickness: 6 },
  tracks: {
    ...jellyImpactTracks(0.26, 0.5, [-4, 7, 4], 9),
    armFront: rotation([0, 0], [0.26, -54], [0.5, -14], [0.74, 13], [1, 0]),
    armBack: rotation([0, 0], [0.26, 46], [0.5, 12], [0.74, -16], [1, 0]),
    weapon: rotation([0, 0], [0.26, 29], [0.5, -10], [1, 0]),
    shield: rotation([0, 0], [0.26, -28], [0.5, 20], [1, 0]),
    legFront: rotation([0, 0], [0.26, -6], [0.5, 6], [1, 0]),
    legBack: rotation([0, 0], [0.26, 6], [0.5, -6], [1, 0]),
    hairBack: rotation([0, 0], [0.3, 7], [0.57, -10], [1, 0]),
  },
};

export const DELIVERED_COMBAT_MOTIONS: Partial<Record<string, CombatMotion>> = {
  ...STARTER_COMBAT_MOTIONS,
  ...CH2_COMBAT_MOTIONS,
  sera: SERA_COMBAT_MOTION,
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
      idle: cayenneIdle, move: cayenneMove, attack: cayenneAttack,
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
  merlot: {
    clips: {
      idle: merlotIdle,
      attack: merlotAttack,
      skill: { ...merlotSkill1, id: 'skill' },
      [merlotSkill1.id]: merlotSkill1,
      [merlotSkill2.id]: merlotSkill2,
      [merlotSkill3.id]: merlotSkill3,
    },
    skillAnimations: {
      'sk-merlot-bubble-bomb': { attack: merlotSkill1.id },
      'sk-merlot-vintage-flow': { attack: merlotSkill2.id },
      'sk-merlot-toast-domain': { attack: merlotSkill3.id },
    },
    projectileStyle: 'blueberry_meteor',
    projectileMuzzle: [0.515, 0.045],
    skillFx: {
      style: 'blueberry_meteor_aura',
      primaryColor: '#C084FC',
      secondaryColor: '#6B21A8',
      accentColor: '#F5D0FE',
    },
  },
};
