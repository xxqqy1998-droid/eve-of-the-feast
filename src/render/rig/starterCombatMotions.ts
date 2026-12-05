import { CHIBI_V2_MOTION, jellyImpactTracks } from './chibiV2Motion';
import type { AnimationClipDef, BoneName, Keyframe, RigCharacterDef } from './types';

type CombatMotion = Pick<RigCharacterDef, 'clips' | 'skillAnimations' | 'skillFx' | 'projectileStyle' | 'projectileMuzzle'>;
type Tracks = AnimationClipDef['tracks'];
// Rotation in degrees, followed by optional torso-local position offsets.
type Joint = number | readonly [rotation: number, x: number, y: number];
type Pose = Partial<Record<BoneName, Joint>>;
type PoseKey = readonly [time: number, pose: Pose];

function tracks(...poses: PoseKey[]): Tracks {
  const result: Tracks = {};
  for (const [time, pose] of poses) {
    for (const [bone, value] of Object.entries(pose) as [BoneName, Joint][]) {
      const key: Keyframe = typeof value === 'number'
        ? { time, rotation: value }
        : { time, rotation: value[0], x: value[1], y: value[2] };
      (result[bone] ??= []).push(key);
    }
  }
  return result;
}

interface Action {
  name: string;
  duration: number;
  hit: number;
  load: PoseKey;
  release: Pose;
  follow: PoseKey;
}

function starterMotion(
  role: string,
  idleName: string,
  stance: Pose,
  breath: Pose,
  attack: Action,
  skill: Action,
  skillKind: 'activation' | 'instant' | 'attack',
  presentation: Pick<CombatMotion, 'skillFx' | 'projectileStyle' | 'projectileMuzzle'> = {},
): CombatMotion {
  const makeAction = (id: string, action: Action): AnimationClipDef => ({
    id, name: action.name, duration: action.duration, hitPoint: action.hit, loop: false,
    tracks: tracks(
      [0, stance],
      [action.load[0], { ...stance, ...action.load[1] }],
      [action.hit, { ...stance, ...action.release }],
      [action.follow[0], { ...stance, ...action.follow[1] }],
      [1, stance],
    ),
  });

  return {
    ...presentation,
    clips: {
      idle: {
        id: 'idle', name: idleName, duration: 1.95, loop: true,
        tracks: tracks([0, stance], [0.51, { ...stance, ...breath }], [1, stance]),
      },
      attack: makeAction('attack', attack),
      skill: makeAction('skill', skill),
    },
    skillAnimations: {
      ['sk-basic-' + role]: skillKind === 'attack'
        ? { attack: 'skill' }
        : { activation: 'skill', activationAtHit: skillKind === 'instant' },
    },
  };
}

function starterChibiMotion(
  role: string,
  idleName: string,
  attack: Action,
  skill: Action,
  skillKind: 'activation' | 'instant' | 'attack',
  presentation?: Pick<CombatMotion, 'skillFx' | 'projectileStyle'>,
): CombatMotion {
  const stance = { armFront: 0, forearmFront: 0, weapon: 0, armBack: 0, shield: 0 };
  const motion = starterMotion(role, idleName, stance, {}, attack, skill, skillKind, presentation);
  const { clips } = motion;
  const impact = (clip: AnimationClipDef, action: Action, travel: readonly [number, number, number], lean: number): AnimationClipDef => ({
    ...clip,
    tracks: { ...clip.tracks, ...jellyImpactTracks(action.load[0], action.hit, travel, lean) },
  });
  return {
    ...motion,
    clips: {
      idle: { ...CHIBI_V2_MOTION.idle, name: idleName },
      attack: impact(clips.attack, attack, [3, -5, 1], -6),
      skill: impact(clips.skill, skill, [4, -8, 2], -9),
    },
  };
}

export const STARTER_COMBAT_MOTIONS: Record<string, CombatMotion> = {
  'basic-vanguard': starterChibiMotion(
    'vanguard', '托盘轻摆',
    {
      name: '侧铃轻敲', duration: 0.46, hit: 0.52,
      load: [0.33, { armFront: 9, forearmFront: -6, weapon: 8, armBack: 3 }],
      release: { armFront: -19, forearmFront: -7, weapon: -14, armBack: -3, shield: 2 },
      follow: [0.68, { armFront: -9, forearmFront: 3, weapon: 11 }],
    },
    {
      name: '快速回费', duration: 0.57, hit: 0.36,
      load: [0.22, { armFront: -8, forearmFront: 14, weapon: 12 }],
      release: { armFront: 20, forearmFront: -10, weapon: -15, armBack: -5, shield: 5 },
      follow: [0.62, { armFront: 11, forearmFront: 6, weapon: 13 }],
    },
    'activation',
    { skillFx: { style: 'citrus_burst_ring', primaryColor: '#FBBF24', secondaryColor: '#FDE68A' } },
  ),
  'basic-guard': starterChibiMotion(
    'guard', '抱板候刀',
    {
      name: '翻刃短切', duration: 0.58, hit: 0.5,
      load: [0.35, { armFront: 43, forearmFront: 8, weapon: 8, armBack: -5 }],
      release: { armFront: -20, forearmFront: -14, weapon: -6, armBack: 4, shield: -4 },
      follow: [0.68, { armFront: -12, forearmFront: -7, weapon: -2 }],
    },
    {
      name: '集中斩击', duration: 0.67, hit: 0.43,
      load: [0.29, { armFront: 55, forearmFront: 12, weapon: 7, armBack: -6 }],
      release: { armFront: -26, forearmFront: -12, weapon: -9, armBack: 5, shield: -5 },
      follow: [0.65, { armFront: -18, forearmFront: -8, weapon: -3 }],
    },
    'attack',
  ),
  'basic-sniper': starterChibiMotion(
    'sniper', '端弩找点',
    {
      name: '瞄准放签', duration: 0.37, hit: 0.49,
      load: [0.37, { armFront: 1, forearmFront: 2, weapon: -2, armBack: 1 }],
      release: { armFront: -8, forearmFront: 4, weapon: -4, armBack: -3, shield: 5 },
      follow: [0.66, { armFront: -4, forearmFront: 2, weapon: 2, shield: -3 }],
    },
    {
      name: '快速射击', duration: 0.27, hit: 0.62,
      load: [0.46, { armFront: -3, forearmFront: 3, weapon: 1, armBack: -1 }],
      release: { armFront: -10, forearmFront: 5, weapon: -5, armBack: -4, shield: 6 },
      follow: [0.75, { armFront: -4, forearmFront: 4, weapon: 1, shield: -2 }],
    },
    'attack', { projectileStyle: 'fruit_skewer' },
  ),
  'basic-caster': starterChibiMotion(
    'caster', '护瓶闻香',
    {
      name: '香雾点喷', duration: 0.47, hit: 0.47,
      load: [0.34, { armFront: 8, forearmFront: -3, weapon: 5 }],
      release: { armFront: -13, forearmFront: -7, weapon: -9, armBack: 4, shield: 3 },
      follow: [0.59, { armFront: -7, forearmFront: -2, weapon: -3 }],
    },
    {
      name: '强化法术', duration: 0.56, hit: 0.43,
      load: [0.29, { armFront: 9, forearmFront: 5, weapon: -3 }],
      release: { armFront: -17, forearmFront: -8, weapon: -10, armBack: -5, shield: 6 },
      follow: [0.69, { armFront: -8, forearmFront: -3, weapon: -2, shield: -3 }],
    },
    'attack', { projectileStyle: 'vanilla_mist' },
  ),
  'basic-medic': starterChibiMotion(
    'medic', '抱袋待援',
    {
      name: '送袋挤花', duration: 0.52, hit: 0.42,
      load: [0.25, { armFront: 5, forearmFront: 2, weapon: -5 }],
      release: { armFront: -11, forearmFront: -9, weapon: 6, armBack: -4, shield: -4 },
      follow: [0.67, { armFront: -7, forearmFront: -4, weapon: 4 }],
    },
    {
      name: '紧急治疗', duration: 0.59, hit: 0.41,
      load: [0.22, { armFront: 7, forearmFront: 5, weapon: -6, armBack: 6 }],
      release: { armFront: -13, forearmFront: -10, weapon: 9, armBack: -7, shield: 3 },
      follow: [0.65, { armFront: -8, forearmFront: -6, weapon: 3, armBack: -3 }],
    },
    'attack', { projectileStyle: 'cream_puff' },
  ),
  'basic-supporter': starterChibiMotion(
    'supporter', '平托糖勺',
    {
      name: '倾勺滴糖', duration: 0.56, hit: 0.37,
      load: [0.24, { armFront: 9, forearmFront: -8, weapon: 5 }],
      release: { armFront: -12, forearmFront: 5, weapon: -11, armBack: -4, shield: 3 },
      follow: [0.73, { armFront: -7, forearmFront: 2, weapon: -5 }],
    },
    {
      name: '强化减速', duration: 0.69, hit: 0.34,
      load: [0.23, { armFront: 11, forearmFront: -7, weapon: 5, armBack: 7 }],
      release: { armFront: -14, forearmFront: 4, weapon: -17, armBack: -5, shield: 4 },
      follow: [0.78, { armFront: -8, forearmFront: 2, weapon: -6 }],
    },
    'attack', { projectileStyle: 'maple_drop' },
  ),
  'basic-specialist': starterChibiMotion(
    'specialist', '宽铲备料',
    {
      name: '颠勺短挑', duration: 0.49, hit: 0.48,
      load: [0.31, { armFront: -8, forearmFront: 3, weapon: -16 }],
      release: { armFront: -23, forearmFront: 7, weapon: 123 },
      follow: [0.63, { armFront: -15, forearmFront: 5, weapon: 118 }],
    },
    {
      name: '基础推击', duration: 0.57, hit: 0.38,
      load: [0.24, { armFront: -10, forearmFront: 3, weapon: -20, armBack: -4 }],
      release: { armFront: -27, forearmFront: 7, weapon: 142, armBack: 4 },
      follow: [0.63, { armFront: -19, forearmFront: 6, weapon: 131 }],
    },
    'instant',
  ),
};
