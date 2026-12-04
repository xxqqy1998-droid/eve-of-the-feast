import { CHIBI_V2_MOTION } from './chibiV2Motion';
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
  id: 'idle', name: '微醺轻晃', loop: true, duration: 2.6,
  tracks: {
    pelvis: shift([0, 0, 2], [0.5, 0, 0.5], [1, 0, 2]),
    torso: rotation([0, -3], [0.5, 4], [1, -3]),
    head: rotation([0, 6], [0.5, -5], [1, 6]),
    legFront: rotation([0, 6]),
    legBack: rotation([0, -8]),
    armFront: rotation([0, -14], [0.5, -20], [1, -14]),
    armBack: rotation([0, 12], [0.5, 18], [1, 12]),
    weapon: rotation([0, 10], [0.5, 18], [1, 10]),
    shield: rotation([0, -8], [0.5, -14], [1, -8]),
    hairBack: rotation([0, -3], [0.55, 5], [1, -3]),
    hat: rotation([0, -2], [0.5, 3], [1, -2]),
  },
};

const merlotAttack: AnimationClipDef = {
  id: 'attack', name: '醒发气泡抛投', loop: false, duration: 0.72, hitPoint: 0.42,
  tracks: {
    ...merlotIdle.tracks,
    pelvis: shift([0, 0, 2], [0.24, -4, 4], [0.42, 6, 1], [0.72, 2, 2], [1, 0, 2]),
    torso: rotation([0, -3], [0.24, -14], [0.42, 16], [0.72, 4], [1, -3]),
    head: rotation([0, 6], [0.24, 12], [0.42, -10], [1, 6]),
    armFront: rotation([0, -14], [0.24, -76], [0.42, 24], [0.72, -4], [1, -14]),
    weapon: rotation([0, 10], [0.24, -26], [0.42, 34], [1, 10]),
    armBack: rotation([0, 12], [0.24, 28], [0.42, -8], [1, 12]),
    hairBack: rotation([0, -3], [0.3, 14], [0.65, -12], [1, -3]),
  },
};

const merlotSkill1: AnimationClipDef = {
  id: 'attack_merlot_bubble', name: '醒发气泡弹', loop: false, duration: 0.78, hitPoint: 0.5,
  bladeFlash: { color: 0xc084fc, arcs: 1, reach: 34, thickness: 5 },
  tracks: {
    ...merlotIdle.tracks,
    // 先摇晃醒发壶蓄压，再双手前推扔出气泡炸弹
    pelvis: shift([0, 0, 2], [0.16, -3, 3], [0.32, -5, 4], [0.5, 8, -1], [0.76, 3, 2], [1, 0, 2]),
    torso: rotation([0, -3], [0.16, -16], [0.32, -8], [0.5, 22], [0.76, 6], [1, -3]),
    head: rotation([0, 6], [0.18, 16], [0.34, 8], [0.5, -14], [1, 6]),
    armFront: rotation([0, -14], [0.15, -52], [0.28, -18], [0.38, -68], [0.5, 44], [0.78, 8], [1, -14]),
    weapon: rotation([0, 10], [0.15, -35], [0.28, 22], [0.38, -42], [0.5, 48], [1, 10]),
    armBack: rotation([0, 12], [0.32, -26], [0.5, 32], [0.78, 14], [1, 12]),
    shield: rotation([0, -8], [0.32, 16], [0.5, -22], [1, -8]),
    hairBack: rotation([0, -3], [0.32, 22], [0.55, -24], [1, -3]),
    hat: rotation([0, -2], [0.32, 10], [0.55, -12], [1, -2]),
  },
};

const merlotSkill2: AnimationClipDef = {
  id: 'attack_merlot_vintage', name: '陈酿长流', loop: false, duration: 0.74, hitPoint: 0.44,
  bladeFlash: { color: 0x9333ea, arcs: 2, reach: 38, thickness: 4 },
  tracks: {
    ...merlotIdle.tracks,
    // 高举倾倒醒发壶 → 副手圣杯承接挥洒，呈现优雅永续倒酒姿态
    pelvis: shift([0, 0, 2], [0.22, -4, 0], [0.44, 5, 2], [0.74, 2, 1], [1, 0, 2]),
    torso: rotation([0, -3], [0.22, 10], [0.44, -12], [0.74, -5], [1, -3]),
    head: rotation([0, 6], [0.22, -16], [0.44, 14], [1, 6]),
    armFront: rotation([0, -14], [0.22, -112], [0.44, -84], [0.74, -46], [1, -14]),
    weapon: rotation([0, 10], [0.22, -62], [0.44, -86], [0.74, -32], [1, 10]),
    armBack: rotation([0, 12], [0.22, -38], [0.44, 52], [0.74, 24], [1, 12]),
    shield: rotation([0, -8], [0.22, 24], [0.44, -48], [0.74, -18], [1, -8]),
    hairBack: rotation([0, -3], [0.28, -16], [0.56, 18], [1, -3]),
    hat: rotation([0, -2], [0.28, -8], [0.56, 8], [1, -2]),
  },
};

const merlotSkill3: AnimationClipDef = {
  id: 'attack_merlot_toast', name: '圣窖祝酒域', loop: false, duration: 0.92, hitPoint: 0.5,
  bladeFlash: { color: 0xe879f9, arcs: 3, reach: 48, thickness: 6 },
  tracks: {
    ...merlotIdle.tracks,
    // 轻盈跃起双手高举过头顶祝酒，再双臂大张下压展开酒香领域
    pelvis: shift([0, 0, 2], [0.24, -2, -8], [0.36, 0, -10], [0.5, 4, 6], [0.74, 2, 3], [1, 0, 2]),
    torso: rotation([0, -3], [0.28, -22], [0.5, 26], [0.78, 8], [1, -3]),
    head: rotation([0, 6], [0.28, -18], [0.5, 12], [0.78, 4], [1, 6]),
    legFront: rotation([0, 6], [0.28, -22], [0.5, 24], [1, 6]),
    legBack: rotation([0, -8], [0.28, 20], [0.5, -24], [1, -8]),
    armFront: rotation([0, -14], [0.28, -142], [0.5, 42], [0.78, 12], [1, -14]),
    weapon: rotation([0, 10], [0.28, -28], [0.5, 48], [1, 10]),
    armBack: rotation([0, 12], [0.28, -128], [0.5, 38], [0.78, 16], [1, 12]),
    shield: rotation([0, -8], [0.28, 22], [0.5, -36], [1, -8]),
    hairBack: rotation([0, -3], [0.28, 32], [0.54, -34], [1, -3]),
    hat: rotation([0, -2], [0.28, 14], [0.54, -14], [1, -2]),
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
    skillFx: {
      style: 'blueberry_meteor_aura',
      primaryColor: '#C084FC',
      secondaryColor: '#6B21A8',
      accentColor: '#F5D0FE',
    },
  },
};
