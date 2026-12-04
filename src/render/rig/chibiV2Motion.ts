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
