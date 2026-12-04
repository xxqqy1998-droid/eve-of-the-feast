import { CHIBI_V2_MOTION, jellyImpactTracks } from './chibiV2Motion';
import type { AnimationClipDef, Keyframe, RigCharacterDef } from './types';

type CombatMotion = Pick<RigCharacterDef, 'clips' | 'skillAnimations' | 'skillFx' | 'projectileStyle' | 'projectileMuzzle'>;

function rotation(...keys: readonly [time: number, rotation: number][]): Keyframe[] {
  return keys.map(([time, rotation]) => ({ time, rotation }));
}

function shift(...keys: readonly [time: number, x: number, y: number][]): Keyframe[] {
  return keys.map(([time, x, y]) => ({ time, x, y }));
}

/* ─────────────────────────────── 炙铜·茴香 (Anise) ─────────────────────────────── */

const aniseIdle: AnimationClipDef = {
  ...CHIBI_V2_MOTION.idle,
  name: '持盾肃立', duration: 2.45,
  tracks: {
    ...CHIBI_V2_MOTION.idle.tracks,
    armFront: rotation([0, 0], [0.5, 3], [1, 0]),
    forearmFront: rotation([0, 0], [0.52, -4], [1, 0]),
    armBack: rotation([0, 0], [0.5, -4], [1, 0]),
    shield: rotation([0, 0], [0.59, 5], [1, 0]),
    hairBack: rotation([0, 0], [0.6, 3], [1, 0]),
  },
};

const aniseMove: AnimationClipDef = {
  ...CHIBI_V2_MOTION.move,
  name: '持盾步进', duration: 0.78,
  tracks: {
    ...CHIBI_V2_MOTION.move.tracks,
    armBack: rotation([0, 0], [0.25, -5], [0.75, 5], [1, 0]),
    forearmFront: rotation([0, 0], [0.25, 6], [0.75, -6], [1, 0]),
    shield: rotation([0, 0], [0.25, 4], [0.75, -4], [1, 0]),
  },
};

const aniseAttack: AnimationClipDef = {
  id: 'attack', name: '铜勺沉砸', loop: false, duration: 0.62, hitPoint: 0.44,
  bladeFlash: { color: 0xf59e0b, arcs: 1, reach: 34, thickness: 4 },
  tracks: {
    ...jellyImpactTracks(0.25, 0.44, [-4, 8, 4], 11),
    armFront: rotation([0, 0], [0.25, 29], [0.44, -53], [0.68, -32], [1, 0]),
    forearmFront: rotation([0, 0], [0.25, -35], [0.44, 38], [0.68, 19], [1, 0]),
    weapon: rotation([0, 0], [0.25, -20], [0.44, 55], [0.68, 43], [1, 0]),
    armBack: rotation([0, 0], [0.25, -10], [0.44, 14], [1, 0]),
    shield: rotation([0, 0], [0.25, 9], [0.44, -8], [1, 0]),
  },
};

const aniseSkill1: AnimationClipDef = {
  id: 'skill_anise_lid_parry', name: '八角护盖反震', loop: false, duration: 0.64, hitPoint: 0.34,
  bladeFlash: { color: 0xfbbf24, arcs: 2, reach: 36, thickness: 5 },
  tracks: {
    ...jellyImpactTracks(0.16, 0.34, [-5, 10, 3], 12),
    armFront: rotation([0, 0], [0.16, 10], [0.34, -12], [1, 0]),
    forearmFront: rotation([0, 0], [0.16, -11], [0.34, 21], [1, 0]),
    weapon: rotation([0, 0], [0.16, -10], [0.34, 17], [1, 0]),
    armBack: rotation([0, 0], [0.16, -9], [0.34, 27], [0.59, 16], [1, 0]),
    shield: rotation([0, 0], [0.16, 10], [0.34, -20], [0.59, -13], [1, 0]),
  },
};

const aniseSkill2: AnimationClipDef = {
  id: 'skill_anise_bastion', name: '铜锅守阵', loop: false, duration: 0.72, hitPoint: 0.42,
  tracks: {
    ...jellyImpactTracks(0.2, 0.42, [-3, 4, 6], 6),
    armFront: rotation([0, 0], [0.2, 9], [0.42, 11], [1, 0]),
    forearmFront: rotation([0, 0], [0.42, -17], [1, 0]),
    weapon: rotation([0, 0], [0.2, -5], [0.42, -9], [1, 0]),
    armBack: rotation([0, 0], [0.2, -8], [0.42, 21], [0.73, 18], [1, 0]),
    shield: [{ time: 0 }, { time: 0.42, rotation: -19, scaleX: 1.1, scaleY: 1.1, easing: 'easeOutBack' },
      { time: 0.73, rotation: -15, scaleX: 1.07, scaleY: 1.07 }, { time: 1, easing: 'easeOutElastic' }],
    legFront: rotation([0, 0], [0.42, 7], [0.73, 5], [1, 0]),
    legBack: rotation([0, 0], [0.42, -7], [0.73, -5], [1, 0]),
  },
};

const aniseSkill3: AnimationClipDef = {
  id: 'skill_anise_boiling', name: '炙铜沸锅震地', loop: false, duration: 0.9, hitPoint: 0.48,
  bladeFlash: { color: 0xf97316, arcs: 3, reach: 47, thickness: 8 },
  tracks: {
    ...jellyImpactTracks(0.25, 0.48, [-6, 11, 8], 15),
    armFront: rotation([0, 0], [0.25, 52], [0.48, -72], [0.72, -28], [1, 0]),
    forearmFront: rotation([0, 0], [0.25, -42], [0.48, 49], [0.72, 17], [1, 0]),
    weapon: rotation([0, 0], [0.25, -37], [0.48, 70], [0.72, 34], [1, 0]),
    armBack: rotation([0, 0], [0.25, -12], [0.48, 21], [0.72, 10], [1, 0]),
    shield: rotation([0, 0], [0.25, 12], [0.48, -18], [0.72, -8], [1, 0]),
    hairBack: rotation([0, 0], [0.28, 11], [0.59, -12], [1, 0]),
    legFront: rotation([0, 0], [0.25, -5], [0.48, 8], [1, 0]),
    legBack: rotation([0, 0], [0.25, 7], [0.48, -8], [1, 0]),
  },
};

/* ─────────────────────────────── 蜜珀·姜花 (Ginger) ─────────────────────────────── */

const gingerIdle: AnimationClipDef = {
  ...CHIBI_V2_MOTION.idle,
  name: '慵懒晃炉', duration: 2.6,
  tracks: {
    ...CHIBI_V2_MOTION.idle.tracks,
    armBack: rotation([0, 0], [0.54, 3], [1, 0]),
    shield: rotation([0, 0], [0.6, -4], [1, 0]),
    hairBack: rotation([0, 0], [0.58, 2], [1, 0]),
  },
};

const gingerAttack: AnimationClipDef = {
  id: 'attack', name: '桂蜜轻挥', loop: false, duration: 0.68, hitPoint: 0.45,
  tracks: {
    ...jellyImpactTracks(0.24, 0.45, [-2, 5, 0], 7),
    armFront: rotation([0, 0], [0.24, -22], [0.45, 16], [0.74, 5], [1, 0]),
    forearmFront: rotation([0, 0], [0.24, -8], [0.45, 7], [1, 0]),
    weapon: rotation([0, 0], [0.24, -12], [0.45, 20], [0.74, 8], [1, 0]),
    armBack: rotation([0, 0], [0.45, 5], [1, 0]),
  },
};

const gingerSkill1: AnimationClipDef = {
  id: 'skill_ginger_iced_dew', name: '倾壶洒甘露', loop: false, duration: 0.72, hitPoint: 0.44,
  bladeFlash: { color: 0xfde047, arcs: 1, reach: 34, thickness: 4 },
  tracks: {
    ...jellyImpactTracks(0.22, 0.44, [-3, 4, -1], 6),
    armBack: rotation([0, 0], [0.22, 24], [0.44, 39], [0.74, 16], [1, 0]),
    forearmBack: rotation([0, 0], [0.22, 10], [0.44, 19], [1, 0]),
    shield: rotation([0, 0], [0.22, -16], [0.44, -55], [0.74, -20], [1, 0]),
    armFront: rotation([0, 0], [0.22, -16], [0.44, 8], [1, 0]),
    weapon: rotation([0, 0], [0.44, 25], [1, 0]),
  },
};

const gingerSkill2: AnimationClipDef = {
  id: 'skill_ginger_herbal_mist', name: '摆炉散薄雾', loop: false, duration: 0.78, hitPoint: 0.46,
  bladeFlash: { color: 0x34d399, arcs: 2, reach: 42, thickness: 4 },
  tracks: {
    ...jellyImpactTracks(0.25, 0.46, [-4, 7, 1], 9),
    armFront: rotation([0, 0], [0.25, -33], [0.46, 25], [0.74, -9], [1, 0]),
    forearmFront: rotation([0, 0], [0.25, -15], [0.46, 12], [0.74, -5], [1, 0]),
    weapon: rotation([0, 0], [0.25, 23], [0.46, 43], [0.74, -9], [1, 0]),
    hairBack: rotation([0, 0], [0.28, 5], [0.54, -6], [1, 0]),
  },
};

const gingerSkill3: AnimationClipDef = {
  id: 'skill_ginger_sanctuary', name: '蜜珀清凉结界', loop: false, duration: 0.92, hitPoint: 0.5,
  bladeFlash: { color: 0x6ee7b7, arcs: 3, reach: 50, thickness: 6 },
  tracks: {
    ...jellyImpactTracks(0.28, 0.5, [0, 2, -10], 8),
    legFront: rotation([0, 0], [0.28, -5], [0.5, 7], [1, 0]),
    legBack: rotation([0, 0], [0.28, 6], [0.5, -7], [1, 0]),
    armFront: rotation([0, 0], [0.28, -32], [0.5, -47], [1, 0]),
    forearmFront: rotation([0, 0], [0.5, -12], [1, 0]),
    weapon: rotation([0, 0], [0.28, 38], [0.5, 48], [1, 0]),
    armBack: rotation([0, 0], [0.28, 32], [0.5, 49], [1, 0]),
    forearmBack: rotation([0, 0], [0.5, 12], [1, 0]),
    shield: rotation([0, 0], [0.28, -14], [0.5, -35], [1, 0]),
    hairBack: rotation([0, 0], [0.3, 4], [0.58, -5], [1, 0]),
  },
};

/* ─────────────────────────────── 琥珀·卡西 (Cassia) ─────────────────────────────── */

const cassiaIdle: AnimationClipDef = {
  ...CHIBI_V2_MOTION.idle,
  name: '踮脚招客', duration: 1.85,
  tracks: {
    ...CHIBI_V2_MOTION.idle.tracks,
    armFront: rotation([0, 0], [0.3, 4], [0.72, -3], [1, 0]),
    weapon: rotation([0, 0], [0.3, -7], [0.72, 6], [1, 0]),
    forearmBack: rotation([0, 0], [0.56, -4], [1, 0]),
  },
};

const cassiaAttack: AnimationClipDef = {
  id: 'attack', name: '烤铲敲击', loop: false, duration: 0.56, hitPoint: 0.42,
  bladeFlash: { color: 0xfbbf24, arcs: 1, reach: 30, thickness: 4 },
  tracks: {
    ...jellyImpactTracks(0.22, 0.42, [-4, 8, 2], 8),
    armBack: rotation([0, 0], [0.22, -28], [0.42, 25], [1, 0]),
    forearmBack: rotation([0, 0], [0.22, -12], [0.42, 13], [1, 0]),
    shield: rotation([0, 0], [0.22, -16], [0.42, 29], [1, 0]),
    armFront: rotation([0, 0], [0.42, -8], [1, 0]),
    weapon: rotation([0, 0], [0.42, 6], [1, 0]),
  },
};

const cassiaSkill1: AnimationClipDef = {
  id: 'skill_cassia_bell', name: '急促催单摇铃', loop: false, duration: 0.7, hitPoint: 0.35,
  bladeFlash: { color: 0xfde047, arcs: 2, reach: 32, thickness: 3 },
  tracks: {
    ...jellyImpactTracks(0.18, 0.35, [0, 1, -4], 5),
    armFront: rotation([0, 0], [0.18, 31], [0.35, 19], [0.54, 33], [0.72, 17], [1, 0]),
    forearmFront: rotation([0, 0], [0.18, 11], [0.35, -8], [0.54, 13], [0.72, -9], [1, 0]),
    weapon: rotation([0, 0], [0.18, -23], [0.35, 25], [0.54, -27], [0.72, 22], [1, 0]),
  },
};

const cassiaSkill2: AnimationClipDef = {
  id: 'skill_cassia_rally', name: '夜市欢铃招客', loop: false, duration: 0.82, hitPoint: 0.44,
  bladeFlash: { color: 0xf59e0b, arcs: 3, reach: 44, thickness: 5 },
  tracks: {
    ...jellyImpactTracks(0.24, 0.44, [0, 0, -12], 6),
    legFront: rotation([0, 0], [0.24, -6], [0.44, 8], [1, 0]),
    legBack: rotation([0, 0], [0.24, 6], [0.44, -8], [1, 0]),
    armFront: rotation([0, 0], [0.24, 24], [0.44, 38], [0.68, 21], [1, 0]),
    weapon: rotation([0, 0], [0.24, -14], [0.44, -31], [0.68, -16], [1, 0]),
    armBack: rotation([0, 0], [0.24, -29], [0.44, -51], [0.68, -20], [1, 0]),
    forearmBack: rotation([0, 0], [0.44, -12], [1, 0]),
    shield: rotation([0, 0], [0.24, 25], [0.44, 42], [0.68, 16], [1, 0]),
  },
};

/* ─────────────────────────────── 炽砂·库敏 (Cumin) ─────────────────────────────── */

const cuminIdle: AnimationClipDef = {
  ...CHIBI_V2_MOTION.idle,
  name: '低伏蓄势', duration: 1.75,
  tracks: {
    ...CHIBI_V2_MOTION.idle.tracks,
    armFront: rotation([0, 0], [0.45, -4], [1, 0]),
    forearmFront: rotation([0, 0], [0.46, 3], [1, 0]),
    armBack: rotation([0, 0], [0.45, 5], [1, 0]),
    shield: rotation([0, 0], [0.45, -4], [1, 0]),
    scarf: rotation([0, 0], [0.52, 3], [1, 0]),
  },
};

const cuminAttack: AnimationClipDef = {
  id: 'attack', name: '串叉快刺', loop: false, duration: 0.44, hitPoint: 0.4,
  bladeFlash: { color: 0xf97316, arcs: 1, reach: 30, thickness: 3 },
  tracks: {
    ...jellyImpactTracks(0.18, 0.4, [3, -11, 3], -9),
    armFront: rotation([0, 0], [0.18, 26], [0.4, -10], [0.7, -5], [1, 0]),
    forearmFront: rotation([0, 0], [0.18, 19], [0.4, 3], [1, 0]),
    weapon: rotation([0, 0], [0.18, -8], [0.4, 7], [1, 0]),
    scarf: rotation([0, 0], [0.4, -7], [0.7, 4], [1, 0]),
  },
};

const cuminSkill1: AnimationClipDef = {
  id: 'skill_cumin_flurry', name: '双串连斩', loop: false, duration: 0.48, hitPoint: 0.36,
  bladeFlash: { color: 0xef4444, arcs: 2, reach: 38, thickness: 4 },
  tracks: {
    ...jellyImpactTracks(0.16, 0.36, [4, -14, 2], -12),
    armFront: rotation([0, 0], [0.16, -24], [0.36, -4], [0.68, 19], [1, 0]),
    forearmFront: rotation([0, 0], [0.16, 18], [0.36, 2], [0.68, 14], [1, 0]),
    weapon: rotation([0, 0], [0.16, 14], [0.36, -5], [1, 0]),
    armBack: rotation([0, 0], [0.16, -18], [0.36, 37], [0.68, 62], [1, 0]),
    forearmBack: rotation([0, 0], [0.36, 13], [0.68, 17], [1, 0]),
    shield: rotation([0, 0], [0.36, 23], [0.68, 18], [1, 0]),
    scarf: rotation([0, 0], [0.36, -8], [0.68, 4], [1, 0]),
  },
};

const cuminSkill2: AnimationClipDef = {
  id: 'skill_cumin_ambush', name: '暗巷突袭抢点', loop: false, duration: 0.62, hitPoint: 0.42,
  bladeFlash: { color: 0xfb923c, arcs: 3, reach: 44, thickness: 5 },
  tracks: {
    ...jellyImpactTracks(0.2, 0.42, [-2, -14, 5], -13),
    legFront: rotation([0, 0], [0.2, 8], [0.42, -8], [1, 0]),
    legBack: rotation([0, 0], [0.2, -8], [0.42, 8], [1, 0]),
    armFront: rotation([0, 0], [0.2, 38], [0.42, -16], [1, 0]),
    forearmFront: rotation([0, 0], [0.2, 22], [0.42, 9], [1, 0]),
    weapon: rotation([0, 0], [0.2, -21], [0.42, 9], [1, 0]),
    armBack: rotation([0, 0], [0.2, -34], [0.42, 48], [1, 0]),
    forearmBack: rotation([0, 0], [0.42, 15], [1, 0]),
    shield: rotation([0, 0], [0.2, -24], [0.42, 22], [1, 0]),
    scarf: rotation([0, 0], [0.2, 5], [0.42, -9], [0.74, 4], [1, 0]),
  },
};

/* ─────────────────────────────── 脆釜·米莎 (Misha) ─────────────────────────────── */

const mishaIdle: AnimationClipDef = {
  id: 'idle', name: '风箱鼓劲', loop: true, duration: 1.9,
  tracks: {
    pelvis: shift([0, 0, 2], [0.35, 0, 0], [0.7, 0, 2.5], [1, 0, 2]),
    torso: rotation([0, 2], [0.5, 0], [1, 2]),
    head: rotation([0, -1], [0.5, 1], [1, -1]),
    legFront: rotation([0, 6]),
    legBack: rotation([0, -6]),
    armFront: rotation([0, -26], [0.5, -18], [1, -26]),
    armBack: rotation([0, -8], [0.5, -20], [1, -8]),
    weapon: rotation([0, -108], [0.5, -114], [1, -108]),
    shield: rotation([0, 0], [0.5, -4], [1, 0]),
    hairBack: rotation([0, -2], [0.5, 4], [1, -2]),
  },
};

const mishaMove: AnimationClipDef = {
  id: 'move', name: '小跑赶火', loop: true, duration: 0.72,
  tracks: {
    pelvis: shift([0, 0, 2], [0.25, 0, -2], [0.5, 0, 2], [0.75, 0, -2], [1, 0, 2]),
    torso: rotation([0, 6], [0.5, 2], [1, 6]),
    head: rotation([0, -4], [0.5, 0], [1, -4]),
    legFront: rotation([0, 22], [0.5, -18], [1, 22]),
    legBack: rotation([0, -20], [0.5, 20], [1, -20]),
    armFront: rotation([0, -34], [0.5, -14], [1, -34]),
    armBack: rotation([0, -22], [0.5, 4], [1, -22]),
    weapon: rotation([0, -104], [0.5, -94], [1, -104]),
    hairBack: rotation([0, -4], [0.5, 6], [1, -4]),
  },
};

const mishaAttack: AnimationClipDef = {
  id: 'attack', name: '小铲平拍', loop: false, duration: 0.56, hitPoint: 0.44,
  bladeFlash: { color: 0xfbbf24, arcs: 1, reach: 30, thickness: 4 },
  tracks: {
    ...mishaIdle.tracks,
    pelvis: shift([0, 0, 2], [0.22, -4, 3], [0.44, 8, 4], [1, 0, 2]),
    torso: rotation([0, 5], [0.22, -16], [0.44, 20], [1, 5]),
    armFront: rotation([0, -26], [0.22, -112], [0.44, -84], [1, -26]),
    weapon: rotation([0, -108], [0.22, -48], [0.44, -44], [1, -108]),
  },
};

const mishaSkill1: AnimationClipDef = {
  id: 'skill_misha_bellows_slam', name: '鼓风急火重铲', loop: false, duration: 0.7, hitPoint: 0.45,
  bladeFlash: { color: 0xf97316, arcs: 2, reach: 38, thickness: 5 },
  tracks: {
    ...mishaIdle.tracks,
    // 后手用力拉转小鼓风箱鼓风，随后跳起将大号平底铸铁饼铲全力下砸！
    pelvis: shift([0, 0, 2], [0.22, -5, -6], [0.45, 9, 5], [0.75, 4, 3], [1, 0, 2]),
    torso: rotation([0, 5], [0.22, -24], [0.45, 28], [1, 5]),
    head: rotation([0, -4], [0.22, 12], [0.45, -14], [1, -4]),
    legFront: rotation([0, 12], [0.22, -18], [0.45, 24], [1, 12]),
    legBack: rotation([0, -12], [0.22, 16], [0.45, -24], [1, -12]),
    armBack: rotation([0, -8], [0.18, -56], [0.36, 18], [0.56, -42], [1, -8]),
    armFront: rotation([0, -26], [0.24, -144], [0.45, -52], [1, -26]),
    weapon: rotation([0, -108], [0.24, -42], [0.45, -72], [1, -108]),
  },
};

export const CH2_COMBAT_MOTIONS: Record<string, CombatMotion> = {
  anise: {
    clips: {
      idle: aniseIdle,
      move: aniseMove,
      attack: aniseAttack,
      skill: { ...aniseSkill2, id: 'skill' },
      [aniseSkill1.id]: aniseSkill1,
      [aniseSkill2.id]: aniseSkill2,
      [aniseSkill3.id]: aniseSkill3,
    },
    skillAnimations: {
      'sk-anise-lid-parry': { attack: aniseSkill1.id },
      'sk-anise-copper-bastion': { activation: aniseSkill2.id },
      'sk-anise-boiling-pot': { activation: aniseSkill3.id },
    },
    skillFx: {
      style: 'caramel_fortress_shield',
      primaryColor: '#F59E0B',
      secondaryColor: '#991B1B',
      accentColor: '#FDE68A',
    },
  },
  ginger: {
    clips: {
      idle: gingerIdle,
      attack: gingerAttack,
      skill: { ...gingerSkill1, id: 'skill' },
      [gingerSkill1.id]: gingerSkill1,
      [gingerSkill2.id]: gingerSkill2,
      [gingerSkill3.id]: gingerSkill3,
    },
    skillAnimations: {
      'sk-ginger-iced-dew': { attack: gingerSkill1.id },
      'sk-ginger-herbal-mist': { attack: gingerSkill2.id },
      'sk-ginger-amber-sanctuary': { activation: gingerSkill3.id, attack: gingerSkill3.id },
    },
    projectileStyle: 'maple_drop',
    projectileMuzzle: [0.763889, 0.316703],
    skillFx: {
      style: 'cream_heal_bloom',
      primaryColor: '#6EE7B7',
      secondaryColor: '#F59E0B',
      accentColor: '#FEF3C7',
    },
  },
  cassia: {
    clips: {
      idle: cassiaIdle,
      attack: cassiaAttack,
      skill: { ...cassiaSkill1, id: 'skill' },
      [cassiaSkill1.id]: cassiaSkill1,
      [cassiaSkill2.id]: cassiaSkill2,
    },
    skillAnimations: {
      'sk-cassia-order-bell': { activation: cassiaSkill1.id },
      'sk-cassia-night-rally': { activation: cassiaSkill2.id },
    },
    skillFx: {
      style: 'butter_whirlwind',
      primaryColor: '#FBBF24',
      secondaryColor: '#B45309',
      accentColor: '#FEF3C7',
    },
  },
  cumin: {
    clips: {
      idle: cuminIdle,
      attack: cuminAttack,
      skill: { ...cuminSkill2, id: 'skill' },
      [cuminSkill1.id]: cuminSkill1,
      [cuminSkill2.id]: cuminSkill2,
    },
    skillAnimations: {
      'sk-cumin-skewer-flurry': { attack: cuminSkill1.id },
      'sk-cumin-alley-ambush': { activation: cuminSkill2.id, attack: cuminSkill2.id },
    },
    projectileStyle: 'fruit_skewer',
    projectileMuzzle: [0.00627, 0.300813],
    skillFx: {
      style: 'citrus_burst_ring',
      primaryColor: '#FB7185',
      secondaryColor: '#EA580C',
      accentColor: '#FED7AA',
    },
  },
  misha: {
    clips: {
      idle: mishaIdle,
      move: mishaMove,
      attack: mishaAttack,
      [mishaSkill1.id]: mishaSkill1,
    },
    skillAnimations: {
      'sk-misha-bellows-slam': { attack: mishaSkill1.id },
    },
    skillFx: {
      style: 'butter_whirlwind',
      primaryColor: '#F59E0B',
      secondaryColor: '#78350F',
      accentColor: '#FDE68A',
    },
  },
};
