import type { AnimationClipDef, Keyframe } from './types';

const rest = { time: 0 };
const end = { time: 1 };
const settle = { time: 1, easing: 'easeOutElastic' } as const;

export const CHIBI_V2_MOTION = {
  idle: {
    id: 'idle', name: '果冻呼吸', duration: 2.2, loop: true,
    tracks: {
      pelvis: [rest, { time: 0.34, y: 1.3, scaleX: 1.04, scaleY: 0.96 },
        { time: 0.68, y: -1, scaleX: 0.97, scaleY: 1.03, easing: 'easeOutElastic' }, end],
      torso: [rest, { time: 0.34, skewX: -2 }, { time: 0.68, skewX: 2 }, end],
      head: [rest, { time: 0.38, rotation: 2, scaleX: 1.03, scaleY: 0.97 },
        { time: 0.71, rotation: -2, skewX: -2, easing: 'easeOutElastic' }, end],
      armFront: [rest, { time: 0.46, rotation: 3 }, end],
      weapon: [rest, { time: 0.51, rotation: -3 }, end],
    },
  },
  move: {
    id: 'move', name: '糖靴踏步', duration: 0.6, loop: true,
    tracks: {
      pelvis: [rest, { time: 0.25, y: -3, scaleX: 0.96, scaleY: 1.04, easing: 'easeOutBack' },
        { time: 0.5 }, { time: 0.75, y: -3, scaleX: 0.96, scaleY: 1.04, easing: 'easeOutBack' }, end],
      torso: [rest, { time: 0.25, skewX: 3 }, { time: 0.75, skewX: -3 }, end],
      head: [rest, { time: 0.3, rotation: -3 }, { time: 0.8, rotation: 3 }, settle],
      legFront: [{ time: 0, rotation: -8 }, { time: 0.5, rotation: 8 }, { time: 1, rotation: -8 }],
      legBack: [{ time: 0, rotation: 8 }, { time: 0.5, rotation: -8 }, { time: 1, rotation: 8 }],
      armFront: [rest, { time: 0.25, rotation: -7 }, { time: 0.75, rotation: 7 }, end],
    },
  },
  hit: {
    id: 'hit', name: '软糖后仰', duration: 0.38, loop: false,
    tracks: {
      pelvis: [rest, { time: 0.2, x: -4, y: 2, scaleX: 1.1, scaleY: 0.9, easing: 'easeOutBack' }, settle],
      torso: [rest, { time: 0.2, rotation: -5, skewX: -5 }, settle],
      head: [rest, { time: 0.26, rotation: -7, skewX: -3 }, settle],
      armFront: [rest, { time: 0.25, rotation: 11 }, settle],
    },
  },
  retreat: {
    id: 'retreat', name: '糖靴坐倒', duration: 0.95, loop: false,
    tracks: {
      root: [rest, { time: 0.55, alpha: 1 }, { time: 1, alpha: 0, easing: 'easeInQuad' }],
      pelvis: [rest, { time: 0.57, y: 4, scaleX: 1.15, scaleY: 0.86, easing: 'easeOutBack' },
        { time: 1, y: 4, scaleX: 1.15, scaleY: 0.86 }],
      torso: [rest, { time: 0.61, rotation: 4, skewX: -4 }, { time: 1, rotation: 4, skewX: -4 }],
      head: [rest, { time: 0.62, rotation: 6, skewX: 2, easing: 'easeOutElastic' }, { time: 1, rotation: 6, skewX: 2 }],
      legFront: [rest, { time: 0.57, rotation: 8 }, { time: 1, rotation: 8 }],
      legBack: [rest, { time: 0.57, rotation: -8 }, { time: 1, rotation: -8 }],
    },
  },
} satisfies Record<string, AnimationClipDef>;

function cast(id: 'attack' | 'skill', name: string, duration: number, hitPoint: number,
  windup: number, reach: number, staffTurn: number, lift: number): AnimationClipDef {
  const arm: Keyframe[] = [rest, { time: windup, rotation: -reach * 0.42 },
    { time: hitPoint, rotation: reach, easing: 'easeOutBack' }, settle];
  return {
    id, name, duration, hitPoint, loop: false,
    tracks: {
      pelvis: [rest, { time: windup, y: 3, scaleX: 1.09, scaleY: 0.91 },
        { time: hitPoint, x: 3, y: -lift, scaleX: 0.96, scaleY: 1.05, easing: 'easeOutBack' }, settle],
      torso: [rest, { time: windup, rotation: -4, skewX: -4 },
        { time: hitPoint, rotation: 6, skewX: 4, easing: 'easeOutBack' }, settle],
      head: [rest, { time: windup, rotation: 4, skewX: 2 },
        { time: hitPoint, rotation: -5, skewX: -2, easing: 'easeOutBack' }, settle],
      armFront: arm,
      weapon: [rest, { time: windup, rotation: -staffTurn * 0.5 },
        { time: hitPoint, rotation: staffTurn, scaleX: 1.08, scaleY: 1.08, easing: 'easeOutBack' }, settle],
    },
  };
}

const heal = cast('skill', '双倍鲜奶油', 1.15, 0.42, 0.18, 22, -14, 6);
const frost = cast('skill', '极地薄荷冻', 1.15, 0.48, 0.22, 29, 12, 9);

export const SOUFFLE_V2_CLIPS = {
  ...CHIBI_V2_MOTION,
  attack: cast('attack', '鲜奶油治愈喷射', 0.68, 0.45, 0.25, 15, -8, 3),
  skill: {
    ...heal,
    tracks: {
      ...heal.tracks,
      armBack: [rest, { time: 0.42, rotation: -21, easing: 'easeOutBack' }, settle],
    },
  },
} satisfies Record<string, AnimationClipDef>;

export const MINT_V2_CLIPS = {
  ...CHIBI_V2_MOTION,
  idle: {
    ...CHIBI_V2_MOTION.idle, duration: 2.6,
    tracks: {
      ...CHIBI_V2_MOTION.idle.tracks,
      hairBack: [rest, { time: 0.57, rotation: 3 }, end],
      shield: [rest, { time: 0.53, rotation: 4 }, end],
    },
  },
  attack: cast('attack', '冰霜糖浆挥杖', 0.6, 0.45, 0.23, 19, 9, 4),
  skill: {
    ...frost,
    tracks: {
      ...frost.tracks,
      armBack: [rest, { time: 0.48, rotation: -16, easing: 'easeOutBack' }, settle],
      shield: [rest, { time: 0.48, rotation: 12, scaleX: 1.17, scaleY: 1.17, easing: 'easeOutBack' }, settle],
      hairBack: [rest, { time: 0.58, rotation: 7 }, settle],
    },
  },
} satisfies Record<string, AnimationClipDef>;

const citrusRecoil: AnimationClipDef = {
  id: 'attack', name: '跳跳糖狙击点射', duration: 0.46, hitPoint: 0.38, loop: false,
  tracks: {
    pelvis: [rest, { time: 0.26, y: 2, scaleX: 1.05, scaleY: 0.95 },
      { time: 0.38, x: 3, y: -2, scaleX: 0.96, scaleY: 1.04, easing: 'easeOutBack' }, settle],
    torso: [rest, { time: 0.26, skewX: 2 },
      { time: 0.38, skewX: -5, easing: 'easeOutBack' }, settle],
    armFront: [rest, { time: 0.26, rotation: -3 },
      { time: 0.38, rotation: 9, easing: 'easeOutBack' }, settle],
    weapon: [rest, { time: 0.26, rotation: 2 },
      { time: 0.38, rotation: 4, scaleX: 1.04, scaleY: 1.04, easing: 'easeOutBack' }, settle],
  },
};

export const MACARON_V2_CLIPS = {
  ...CHIBI_V2_MOTION,
  attack: citrusRecoil,
  skill: {
    id: 'skill', name: '连珠跳跳糖', duration: 1.05, hitPoint: 0.25, loop: false,
    tracks: {
      pelvis: [rest, { time: 0.14, y: 4, scaleX: 1.1, scaleY: 0.9 },
        { time: 0.25, x: 2, y: -11, scaleX: 0.96, scaleY: 1.05, easing: 'easeOutBack' },
        { time: 0.45, x: 4, y: -13 }, { time: 0.65, x: 6, y: -9 },
        { time: 0.86, y: 3, scaleX: 1.06, scaleY: 0.94 }, settle],
      torso: [rest, { time: 0.14, skewX: 3 }, { time: 0.25, skewX: -5, easing: 'easeOutBack' },
        { time: 0.65, skewX: -3 }, settle],
      armFront: [rest, { time: 0.14, rotation: -4 }, { time: 0.25, rotation: 10, easing: 'easeOutBack' },
        { time: 0.35, rotation: -3 }, { time: 0.45, rotation: 9, easing: 'easeOutBack' },
        { time: 0.55, rotation: -3 }, { time: 0.65, rotation: 11, easing: 'easeOutBack' }, settle],
      weapon: [rest, { time: 0.25, rotation: 3 }, { time: 0.35, rotation: 0 },
        { time: 0.45, rotation: 4 }, { time: 0.55, rotation: 0 }, { time: 0.65, rotation: 5 }, settle],
      armBack: [rest, { time: 0.3, rotation: 8 }, { time: 0.68, rotation: 5 }, settle],
      legBack: [rest, { time: 0.35, rotation: 8 }, { time: 0.65, rotation: 6 }, settle],
      legFront: [rest, { time: 0.35, rotation: -8 }, { time: 0.65, rotation: -6 }, settle],
    },
  },
} satisfies Record<string, AnimationClipDef>;

export const PUDDING_V2_CLIPS = {
  ...CHIBI_V2_MOTION,
  idle: {
    ...CHIBI_V2_MOTION.idle, duration: 2.6,
    tracks: {
      ...CHIBI_V2_MOTION.idle.tracks,
      pelvis: [rest, { time: 0.5, y: 0.8, scaleX: 1.025, scaleY: 0.98 }, settle],
      weapon: [rest, { time: 0.48, rotation: -1.5 }, end],
    },
  },
  attack: {
    id: 'attack', name: '焦糖重锤敲击', duration: 0.68, hitPoint: 0.5, loop: false,
    tracks: {
      pelvis: [rest, { time: 0.32, x: 2, y: -2, scaleX: 0.98, scaleY: 1.03 },
        { time: 0.5, x: -4, y: 3, scaleX: 1.08, scaleY: 0.92, easing: 'easeOutBack' }, settle],
      torso: [rest, { time: 0.32, skewX: 4 },
        { time: 0.5, skewX: -4, easing: 'easeOutBack' }, settle],
      armFront: [rest, { time: 0.32, rotation: 22 },
        { time: 0.5, rotation: -27, easing: 'easeOutBack' }, settle],
      weapon: [rest, { time: 0.32, rotation: 8 },
        { time: 0.5, rotation: -9, scaleX: 1.08, scaleY: 1.08, easing: 'easeOutBack' }, settle],
      armBack: [rest, { time: 0.5, rotation: -3 }, settle],
    },
  },
  skill: {
    id: 'skill', name: '焦糖铁壁', duration: 1.2, hitPoint: 0.38, loop: false,
    tracks: {
      pelvis: [rest, { time: 0.2, x: -2, y: -3, scaleX: 0.98, scaleY: 1.04 },
        { time: 0.38, x: 4, y: 5, scaleX: 1.1, scaleY: 0.9, easing: 'easeOutBack' },
        { time: 0.7, x: 2, y: 3, scaleX: 1.04, scaleY: 0.96 }, settle],
      torso: [rest, { time: 0.2, skewX: -3 },
        { time: 0.38, skewX: 5, easing: 'easeOutBack' }, { time: 0.7, skewX: 2 }, settle],
      armBack: [rest, { time: 0.2, rotation: -10 },
        { time: 0.38, rotation: 11, easing: 'easeOutBack' }, { time: 0.7, rotation: 7 }, settle],
      shield: [rest, { time: 0.2, rotation: 4 },
        { time: 0.38, rotation: -8, scaleX: 1.08, scaleY: 1.08, easing: 'easeOutBack' }, settle],
      armFront: [rest, { time: 0.2, rotation: 12 }, { time: 0.38, rotation: -8 }, settle],
    },
  },
} satisfies Record<string, AnimationClipDef>;

const tartCast = cast('skill', '蓝莓流星暴雨', 1.25, 0.52, 0.26, -14, -8, 8);

export const BLUEBERRY_V2_CLIPS = {
  ...CHIBI_V2_MOTION,
  idle: {
    ...CHIBI_V2_MOTION.idle, duration: 2.8,
    tracks: {
      ...CHIBI_V2_MOTION.idle.tracks,
      pelvis: [rest, { time: 0.47, y: -2, scaleX: 0.98, scaleY: 1.025, easing: 'easeOutElastic' }, settle],
      hairBack: [rest, { time: 0.35, rotation: -1.5 }, { time: 0.68, rotation: 2.5 }, settle],
    },
  },
  attack: cast('attack', '蓝莓挞权杖挥扫', 0.68, 0.46, 0.24, -11, -6, 3),
  skill: {
    ...tartCast,
    tracks: {
      ...tartCast.tracks,
      head: [rest, { time: 0.2, rotation: 2 }, { time: 0.52, rotation: -3, skewX: -2 }, settle],
      armBack: [rest, { time: 0.2, rotation: -4 }, { time: 0.52, rotation: 5, easing: 'easeOutBack' }, settle],
      hairBack: [rest, { time: 0.62, rotation: 5 }, settle],
      legBack: [rest, { time: 0.54, rotation: 5 }, settle],
      legFront: [rest, { time: 0.54, rotation: -4 }, settle],
    },
  },
} satisfies Record<string, AnimationClipDef>;

export function jellyImpactTracks(
  windup: number,
  hit: number,
  travel: readonly [back: number, forward: number, down: number],
  lean: number,
): Pick<AnimationClipDef['tracks'], 'pelvis' | 'torso' | 'head'> {
  const [back, forward, down] = travel;
  return {
    pelvis: [rest, { time: windup, x: back, y: 2, scaleX: 1.06, scaleY: 0.94 },
      { time: hit, x: forward, y: down, scaleX: 0.95, scaleY: 1.05, easing: 'easeOutBack' }, settle],
    torso: [rest, { time: windup, rotation: -lean * 0.55, skewX: -3 },
      { time: hit, rotation: lean, skewX: 4, easing: 'easeOutBack' }, settle],
    head: [rest, { time: windup, rotation: lean * 0.5 },
      { time: hit, rotation: -lean * 0.65, skewX: -2 }, settle],
  };
}
