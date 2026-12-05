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
  role: 'vanguard' | 'guard',
  idleName: string,
  attack: Action,
  skill: Action,
  skillKind: 'activation' | 'attack',
  presentation?: Pick<CombatMotion, 'skillFx'>,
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
  'basic-sniper': starterMotion(
    'sniper', '端弩找点',
    { pelvis: [0, 1, 0], torso: 2, head: 1, armFront: -57, weapon: 58, armBack: 15, shield: -14, legFront: 6, legBack: -10 },
    { pelvis: [0, 1, -1], armFront: -60, weapon: 62 },
    {
      name: '瞄准放签', duration: 0.37, hit: 0.49,
      load: [0.37, { torso: 8, armFront: -82, weapon: 78, head: -8 }],
      release: { pelvis: [0, -1, 0], torso: -6, armFront: -91, weapon: 99, head: 2 },
      follow: [0.66, { pelvis: [0, -5, 1], torso: -13, armFront: -68, weapon: 92 }],
    },
    {
      name: '快速射击', duration: 0.27, hit: 0.62,
      load: [0.46, { torso: 4, armFront: -82, weapon: 85, head: -4 }],
      release: { pelvis: [0, -2, 0], torso: -5, armFront: -86, weapon: 96, head: 5 },
      follow: [0.75, { pelvis: [0, -4, 0], torso: -10, armFront: -83, weapon: 83 }],
    },
    'attack', { projectileStyle: 'fruit_skewer', projectileMuzzle: [0.91, 0.35] },
  ),
  'basic-caster': starterMotion(
    'caster', '护瓶闻香',
    { pelvis: [0, -1, 0], torso: -7, head: 10, armFront: -24, weapon: 29, armBack: -12, shield: 9, legBack: -5 },
    { pelvis: [0, -1, -2], head: 14, armFront: -34, weapon: 30, hairBack: 7 },
    {
      name: '香雾点喷', duration: 0.47, hit: 0.47,
      load: [0.34, { torso: -13, armFront: -31, weapon: -24, head: 16 }],
      release: { pelvis: [0, 3, -1], torso: 6, armFront: -75, weapon: 92, head: -4 },
      follow: [0.59, { torso: 8, armFront: -67, weapon: 73 }],
    },
    {
      name: '强化法术', duration: 0.56, hit: 0.43,
      load: [0.29, { pelvis: [0, -3, -2], torso: -12, armFront: -119, weapon: 123, armBack: -30, head: 9 }],
      release: { pelvis: [0, 6, 2], torso: 13, armFront: -80, weapon: 97, head: -12 },
      follow: [0.69, { torso: 9, armFront: -69, weapon: 69, hairBack: -13 }],
    },
    'attack', { projectileStyle: 'vanilla_mist', projectileMuzzle: [0.74, 0.19] },
  ),
  'basic-medic': starterMotion(
    'medic', '抱袋待援',
    { pelvis: [0, 0, 1], torso: -5, head: 4, armFront: -25, weapon: 12, armBack: -37, shield: 29, legFront: 4, legBack: -5 },
    { pelvis: [0, 0, -1], torso: -2, head: 8, armBack: -41 },
    {
      name: '送袋挤花', duration: 0.52, hit: 0.42,
      load: [0.25, { torso: -10, armFront: -20, weapon: -36, head: 9 }],
      release: { pelvis: [0, 4, 2], torso: 12, armFront: -54, weapon: -79, head: -7 },
      follow: [0.67, { pelvis: [0, 3, 2], torso: 7, armFront: -49, weapon: -68, armBack: -45 }],
    },
    {
      name: '紧急治疗', duration: 0.59, hit: 0.41,
      load: [0.22, { pelvis: [0, -2, -2], torso: -8, armFront: -56, weapon: -34, armBack: -99, shield: 91 }],
      release: { pelvis: [0, 6, 1], torso: 15, armFront: -69, weapon: -71, armBack: -58, shield: 57, head: -10 },
      follow: [0.65, { pelvis: [0, 5, 1], torso: 10, armFront: -64, weapon: -62, armBack: -49 }],
    },
    'attack', { projectileStyle: 'cream_puff', projectileMuzzle: [0.13, 0.89] },
  ),
  'basic-supporter': starterMotion(
    'supporter', '平托糖勺',
    { pelvis: [0, -1, 1], torso: 3, head: -3, armFront: -39, weapon: 74, armBack: 8, shield: -12, legBack: -8 },
    { pelvis: [0, -1, -1], armFront: -43, weapon: 77, hairBack: -5 },
    {
      name: '倾勺滴糖', duration: 0.56, hit: 0.37,
      load: [0.24, { torso: -7, armFront: -56, weapon: 103, head: 6 }],
      release: { pelvis: [0, 3, 1], torso: 9, armFront: -65, weapon: 135, head: -6 },
      follow: [0.73, { torso: 8, armFront: -64, weapon: 122 }],
    },
    {
      name: '强化减速', duration: 0.69, hit: 0.34,
      load: [0.23, { torso: -11, armFront: -71, weapon: 112, armBack: -46, shield: 28, head: 11 }],
      release: { pelvis: [0, 5, 2], torso: 15, armFront: -67, weapon: 146, armBack: -31, shield: 10, head: -11 },
      follow: [0.78, { pelvis: [0, 4, 2], torso: 12, armFront: -64, weapon: 138 }],
    },
    'attack', { projectileStyle: 'maple_drop', projectileMuzzle: [0.77, 0.4] },
  ),
  'basic-specialist': starterMotion(
    'specialist', '宽铲备料',
    { pelvis: [0, 2, 2], torso: 10, head: -8, armFront: -34, weapon: 63, armBack: 15, shield: -17, legFront: 12, legBack: -14 },
    { pelvis: [0, 1, 0], torso: 6, armFront: -40, weapon: 62 },
    {
      name: '颠勺短挑', duration: 0.49, hit: 0.48,
      load: [0.31, { pelvis: [0, -4, 6], torso: 9, armFront: -8, weapon: 41 }],
      release: { pelvis: [0, 7, -2], torso: 12, armFront: -99, weapon: 103, head: -9 },
      follow: [0.63, { torso: 9, armFront: -115, weapon: 111 }],
    },
    {
      name: '基础推击', duration: 0.57, hit: 0.38,
      load: [0.24, { pelvis: [0, -6, 7], torso: -7, armFront: -23, weapon: 52, legFront: 17 }],
      release: { pelvis: [0, 13, 4], torso: 24, armFront: -125, weapon: 144, legBack: -27, head: -19 },
      follow: [0.63, { pelvis: [0, 9, 5], torso: 21, armFront: -105, weapon: 121 }],
    },
    'instant',
  ),
};
