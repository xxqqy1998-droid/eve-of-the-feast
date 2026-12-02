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
  id: 'idle', name: '持盾肃立', loop: true, duration: 2.3,
  tracks: {
    pelvis: shift([0, 0, 2], [0.5, 0, 0.5], [1, 0, 2]),
    torso: rotation([0, 2], [0.5, 0], [1, 2]),
    head: rotation([0, -1], [0.5, 1], [1, -1]),
    legFront: rotation([0, 4]),
    legBack: rotation([0, -4]),
    armFront: rotation([0, 38], [0.5, 42], [1, 38]),
    forearmFront: rotation([0, -96], [0.5, -98], [1, -96]),
    armBack: rotation([0, -46], [0.5, -50], [1, -46]),
    weapon: rotation([0, 118], [0.5, 115], [1, 118]),
    shield: rotation([0, 38], [0.5, 42], [1, 38]),
    hairBack: rotation([0, -2], [0.55, 3], [1, -2]),
    hat: rotation([0, 0], [0.5, 1], [1, 0]),
  },
};

const aniseMove: AnimationClipDef = {
  id: 'move', name: '持盾步进', loop: true, duration: 0.78,
  tracks: {
    pelvis: shift([0, 0, 2], [0.25, 0, -2], [0.5, 0, 2], [0.75, 0, -2], [1, 0, 2]),
    torso: rotation([0, 4], [0.5, 1], [1, 4]),
    head: rotation([0, -2], [0.5, 0], [1, -2]),
    legFront: rotation([0, 20], [0.5, -18], [1, 20]),
    legBack: rotation([0, -18], [0.5, 18], [1, -18]),
    armFront: rotation([0, 28], [0.5, 40], [1, 28]),
    forearmFront: rotation([0, -88], [0.5, -94], [1, -88]),
    armBack: rotation([0, -44], [0.5, -52], [1, -44]),
    weapon: rotation([0, 114], [0.5, 108], [1, 114]),
    shield: rotation([0, 36], [0.5, 44], [1, 36]),
    hairBack: rotation([0, -4], [0.5, 5], [1, -4]),
  },
};

const aniseAttack: AnimationClipDef = {
  id: 'attack', name: '铜勺沉砸', loop: false, duration: 0.62, hitPoint: 0.44,
  bladeFlash: { color: 0xf59e0b, arcs: 1, reach: 34, thickness: 4 },
  tracks: {
    ...aniseIdle.tracks,
    pelvis: shift([0, 0, 2], [0.24, -4, 3], [0.44, 8, 4], [0.65, 5, 3], [1, 0, 2]),
    torso: rotation([0, 2], [0.24, -14], [0.44, 18], [0.65, 10], [1, 2]),
    head: rotation([0, -1], [0.24, 10], [0.44, -12], [1, -1]),
    armFront: rotation([0, 38], [0.24, -108], [0.44, -86], [0.68, -28], [1, 38]),
    forearmFront: rotation([0, -96], [0.24, -18], [0.44, 12], [0.68, -56], [1, -96]),
    weapon: rotation([0, 118], [0.24, -14], [0.44, 146], [0.68, 128], [1, 118]),
    armBack: rotation([0, -46], [0.24, -62], [0.44, -36], [1, -46]),
    shield: rotation([0, 38], [0.24, 54], [0.44, 28], [1, 38]),
  },
};

const aniseSkill1: AnimationClipDef = {
  id: 'skill_anise_lid_parry', name: '八角护盖反震', loop: false, duration: 0.64, hitPoint: 0.34,
  bladeFlash: { color: 0xfbbf24, arcs: 2, reach: 36, thickness: 5 },
  tracks: {
    ...aniseIdle.tracks,
    // 身体右倾沉肩，将八角铸铜火锅盖重盾猛烈前顶弹开敌势
    pelvis: shift([0, 0, 2], [0.16, -5, 4], [0.34, 10, 2], [0.64, 4, 2], [1, 0, 2]),
    torso: rotation([0, 2], [0.16, -12], [0.34, 16], [1, 2]),
    head: rotation([0, -1], [0.34, -14], [1, -1]),
    armBack: [
      { time: 0, rotation: -46 },
      { time: 0.16, rotation: -64, x: -3, y: 2 },
      { time: 0.34, rotation: -84, x: 10, y: -6 },
      { time: 0.64, rotation: -60, x: 4, y: -2 },
      { time: 1, rotation: -46 },
    ],
    shield: rotation([0, 38], [0.16, 56], [0.34, 78], [0.64, 52], [1, 38]),
    armFront: rotation([0, 38], [0.34, 44], [1, 38]),
    forearmFront: rotation([0, -96], [0.34, -104], [1, -96]),
    weapon: rotation([0, 118], [0.34, 128], [1, 118]),
  },
};

const aniseSkill2: AnimationClipDef = {
  id: 'skill_anise_bastion', name: '铜锅守阵', loop: false, duration: 0.72, hitPoint: 0.42,
  bladeFlash: { color: 0xfb923c, arcs: 2, reach: 42, thickness: 5 },
  tracks: {
    ...aniseIdle.tracks,
    // 双足扎稳降低重心，高举锅盖稳固防御同时横扫汤勺驱退近身敌军
    pelvis: shift([0, 0, 2], [0.22, -2, 6], [0.42, 6, 7], [0.72, 2, 5], [1, 0, 2]),
    torso: rotation([0, 2], [0.22, -8], [0.42, 12], [1, 2]),
    legFront: rotation([0, 4], [0.22, 20], [0.72, 16], [1, 4]),
    legBack: rotation([0, -4], [0.22, -22], [0.72, -18], [1, -4]),
    armBack: rotation([0, -46], [0.24, -74], [0.68, -68], [1, -46]),
    shield: rotation([0, 38], [0.24, 66], [0.68, 60], [1, 38]),
    armFront: rotation([0, 38], [0.2, -78], [0.42, -24], [0.72, 4], [1, 38]),
    forearmFront: rotation([0, -96], [0.2, -18], [0.42, -12], [0.72, -48], [1, -96]),
    weapon: rotation([0, 118], [0.2, -18], [0.42, 74], [0.72, 92], [1, 118]),
  },
};

const aniseSkill3: AnimationClipDef = {
  id: 'skill_anise_boiling', name: '炙铜沸锅震地', loop: false, duration: 0.9, hitPoint: 0.48,
  bladeFlash: { color: 0xef4444, arcs: 3, reach: 50, thickness: 6 },
  tracks: {
    ...aniseIdle.tracks,
    // 跃起高举锅盖与铜勺后重重震地扣合，激起四周滚烫沸锅域
    pelvis: shift([0, 0, 2], [0.24, -3, -9], [0.36, 2, -10], [0.48, 6, 8], [0.76, 3, 4], [1, 0, 2]),
    torso: rotation([0, 2], [0.26, -20], [0.48, 24], [0.76, 8], [1, 2]),
    head: rotation([0, -1], [0.26, 12], [0.48, -16], [1, -1]),
    legFront: rotation([0, 4], [0.26, -18], [0.48, 26], [1, 4]),
    legBack: rotation([0, -4], [0.26, 18], [0.48, -26], [1, -4]),
    armFront: rotation([0, 38], [0.26, -124], [0.48, -68], [0.76, 6], [1, 38]),
    forearmFront: rotation([0, -96], [0.26, -14], [0.48, 8], [0.76, -54], [1, -96]),
    weapon: rotation([0, 118], [0.26, -24], [0.48, 132], [1, 118]),
    armBack: rotation([0, -46], [0.26, -118], [0.48, -56], [0.76, -50], [1, -46]),
    shield: rotation([0, 38], [0.26, 66], [0.48, 42], [1, 38]),
  },
};

/* ─────────────────────────────── 蜜珀·姜花 (Ginger) ─────────────────────────────── */

const gingerIdle: AnimationClipDef = {
  id: 'idle', name: '慵懒晃炉', loop: true, duration: 2.6,
  tracks: {
    pelvis: shift([0, 0, 1], [0.5, 1, 2.5], [1, 0, 1]),
    torso: rotation([0, -2], [0.5, 0], [1, -2]),
    head: rotation([0, 2], [0.5, 4], [1, 2]),
    legFront: rotation([0, 5]),
    legBack: rotation([0, -7]),
    armFront: rotation([0, -16], [0.5, -10], [1, -16]),
    armBack: rotation([0, -20], [0.5, -14], [1, -20]),
    weapon: rotation([0, 18], [0.5, 22], [1, 18]),
    shield: rotation([0, 18], [0.5, 22], [1, 18]),
    hairBack: rotation([0, -3], [0.55, 5], [1, -3]),
    hat: rotation([0, -1], [0.55, 3], [1, -1]),
  },
};

const gingerAttack: AnimationClipDef = {
  id: 'attack', name: '桂蜜轻挥', loop: false, duration: 0.68, hitPoint: 0.45,
  tracks: {
    ...gingerIdle.tracks,
    pelvis: shift([0, 0, 1], [0.24, -2, 2], [0.45, 5, 0], [1, 0, 1]),
    torso: rotation([0, -4], [0.24, -10], [0.45, 11], [1, -4]),
    head: rotation([0, 6], [0.24, 2], [0.45, 10], [1, 6]),
    armFront: rotation([0, -16], [0.24, -92], [0.45, -72], [0.74, -34], [1, -16]),
    weapon: rotation([0, 18], [0.24, -18], [0.45, 58], [0.74, 34], [1, 18]),
    armBack: rotation([0, -20], [0.45, -10], [1, -20]),
  },
};

const gingerSkill1: AnimationClipDef = {
  id: 'skill_ginger_iced_dew', name: '倾壶洒甘露', loop: false, duration: 0.72, hitPoint: 0.44,
  bladeFlash: { color: 0xfde047, arcs: 1, reach: 34, thickness: 4 },
  tracks: {
    ...gingerIdle.tracks,
    // 副手高抬冰镇琥珀葫芦壶向前倾倒清甜桂蜜甘露，主手香炉同步划弧引流
    pelvis: shift([0, 0, 1], [0.22, -3, 1], [0.44, 4, -1], [1, 0, 1]),
    torso: rotation([0, -4], [0.22, 10], [0.44, -8], [1, -4]),
    armBack: rotation([0, -20], [0.22, -74], [0.44, -56], [0.74, -32], [1, -20]),
    shield: rotation([0, 18], [0.22, -24], [0.44, -56], [0.74, -12], [1, 18]),
    armFront: rotation([0, -16], [0.22, -64], [0.44, -18], [1, -16]),
    weapon: rotation([0, 18], [0.44, 48], [1, 18]),
  },
};

const gingerSkill2: AnimationClipDef = {
  id: 'skill_ginger_herbal_mist', name: '摆炉散薄雾', loop: false, duration: 0.78, hitPoint: 0.46,
  bladeFlash: { color: 0x34d399, arcs: 2, reach: 42, thickness: 4 },
  tracks: {
    ...gingerIdle.tracks,
    // 提着铜蜂巢香炉划出优美倒八字大摆弧，弥散凉意薄雾
    pelvis: shift([0, 0, 1], [0.25, -4, 3], [0.46, 7, 1], [0.74, 3, 2], [1, 0, 1]),
    torso: rotation([0, -4], [0.25, -14], [0.46, 16], [1, -4]),
    armFront: rotation([0, -16], [0.25, -116], [0.46, -42], [0.74, -10], [1, -16]),
    weapon: rotation([0, 18], [0.25, 42], [0.46, 86], [0.74, 32], [1, 18]),
    hairBack: rotation([0, -3], [0.28, 18], [0.54, -22], [1, -3]),
  },
};

const gingerSkill3: AnimationClipDef = {
  id: 'skill_ginger_sanctuary', name: '蜜珀清凉结界', loop: false, duration: 0.92, hitPoint: 0.5,
  bladeFlash: { color: 0x6ee7b7, arcs: 3, reach: 50, thickness: 6 },
  tracks: {
    ...gingerIdle.tracks,
    // 轻飘微浮起张开双臂，将糖蜜葫芦与香炉同举于头顶洒下漫天冰髓甘露结界
    pelvis: shift([0, 0, 1], [0.28, 0, -9], [0.5, 2, -10], [0.78, 1, -4], [1, 0, 1]),
    torso: rotation([0, -4], [0.28, -16], [0.5, 8], [1, -4]),
    head: rotation([0, 6], [0.28, -12], [0.5, 4], [1, 6]),
    legFront: rotation([0, 5], [0.28, -12], [0.5, 14], [1, 5]),
    legBack: rotation([0, -7], [0.28, 14], [0.5, -16], [1, -7]),
    armFront: rotation([0, -16], [0.28, -148], [0.5, -162], [1, -16]),
    weapon: rotation([0, 18], [0.28, 128], [0.5, 148], [1, 18]),
    armBack: rotation([0, -20], [0.28, -138], [0.5, -142], [1, -20]),
    shield: rotation([0, 18], [0.28, 42], [0.5, 28], [1, 18]),
    hairBack: rotation([0, -3], [0.3, 24], [0.58, -28], [1, -3]),
  },
};

/* ─────────────────────────────── 琥珀·卡西 (Cassia) ─────────────────────────────── */

const cassiaIdle: AnimationClipDef = {
  id: 'idle', name: '踮脚招客', loop: true, duration: 1.85,
  tracks: {
    pelvis: shift([0, 0, 2], [0.25, 0, -1], [0.5, 0, 2], [0.75, 0, -1], [1, 0, 2]),
    torso: rotation([0, 2], [0.5, -1], [1, 2]),
    head: rotation([0, -1], [0.5, 2], [1, -1]),
    legFront: rotation([0, 5], [0.5, 2], [1, 5]),
    legBack: rotation([0, -5], [0.5, -2], [1, -5]),
    armFront: rotation([0, -28], [0.5, -36], [1, -28]),
    armBack: rotation([0, -10], [0.5, -2], [1, -10]),
    weapon: rotation([0, 26], [0.5, 8], [1, 26]),
    shield: rotation([0, 14], [0.5, 20], [1, 14]),
    hairBack: rotation([0, 0], [0.5, -6], [1, 0]),
    hat: rotation([0, 0], [0.5, 4], [1, 0]),
  },
};

const cassiaAttack: AnimationClipDef = {
  id: 'attack', name: '烤铲敲击', loop: false, duration: 0.56, hitPoint: 0.42,
  bladeFlash: { color: 0xfbbf24, arcs: 1, reach: 30, thickness: 4 },
  tracks: {
    ...cassiaIdle.tracks,
    // 挥动副手肉桂木烘铲/正手轻叩铃柄敲击面前敌人
    pelvis: shift([0, 0, 2], [0.22, -4, 3], [0.42, 8, 2], [1, 0, 2]),
    torso: rotation([0, 4], [0.22, -12], [0.42, 18], [1, 4]),
    armBack: rotation([0, -10], [0.22, -68], [0.42, -32], [1, -10]),
    shield: rotation([0, 14], [0.22, -16], [0.42, 48], [1, 14]),
    armFront: rotation([0, -28], [0.42, 6], [1, -28]),
  },
};

const cassiaSkill1: AnimationClipDef = {
  id: 'skill_cassia_bell', name: '急促催单摇铃', loop: false, duration: 0.7, hitPoint: 0.35,
  bladeFlash: { color: 0xfde047, arcs: 2, reach: 32, thickness: 3 },
  tracks: {
    ...cassiaIdle.tracks,
    // 高举右手黄铜摇铃在头顶快速左右摇晃催客产费
    pelvis: shift([0, 0, 2], [0.2, 0, -4], [0.4, 0, 1], [0.6, 0, -3], [1, 0, 2]),
    head: rotation([0, -4], [0.25, -14], [0.55, 12], [1, -4]),
    armFront: rotation([0, -28], [0.18, -142], [0.36, -124], [0.54, -146], [0.72, -122], [1, -28]),
    weapon: rotation([0, 26], [0.18, 118], [0.36, 162], [0.54, 112], [0.72, 158], [1, 26]),
    hat: rotation([0, 0], [0.25, -8], [0.55, 8], [1, 0]),
  },
};

const cassiaSkill2: AnimationClipDef = {
  id: 'skill_cassia_rally', name: '夜市欢铃招客', loop: false, duration: 0.82, hitPoint: 0.44,
  bladeFlash: { color: 0xf59e0b, arcs: 3, reach: 44, thickness: 5 },
  tracks: {
    ...cassiaIdle.tracks,
    // 雀跃高跳双手同时高举摇铃与肉桂烘铲向全夜市大声吆喝增益
    pelvis: shift([0, 0, 2], [0.24, 0, -10], [0.44, 0, -12], [0.7, 0, 3], [1, 0, 2]),
    legFront: rotation([0, 10], [0.24, -24], [0.44, 24], [1, 10]),
    legBack: rotation([0, -10], [0.24, 24], [0.44, -24], [1, -10]),
    armFront: rotation([0, -28], [0.24, -146], [0.48, -126], [0.68, -142], [1, -28]),
    weapon: rotation([0, 26], [0.24, 128], [0.48, 164], [0.68, 124], [1, 26]),
    armBack: rotation([0, -10], [0.24, -134], [0.48, -112], [0.68, -130], [1, -10]),
    shield: rotation([0, 14], [0.24, 108], [0.48, 138], [0.68, 104], [1, 14]),
  },
};

/* ─────────────────────────────── 炽砂·库敏 (Cumin) ─────────────────────────────── */

const cuminIdle: AnimationClipDef = {
  id: 'idle', name: '低伏蓄势', loop: true, duration: 1.75,
  tracks: {
    pelvis: shift([0, 2, 4], [0.45, 3, 2], [1, 2, 4]),
    torso: rotation([0, 6], [0.45, 4], [1, 6]),
    head: rotation([0, -4], [0.45, -2], [1, -4]),
    legFront: rotation([0, 12]),
    legBack: rotation([0, -12]),
    armFront: rotation([0, -10], [0.45, -2], [1, -10]),
    armBack: rotation([0, -28], [0.45, -36], [1, -28]),
    weapon: rotation([0, 38], [0.45, 32], [1, 38]),
    shield: rotation([0, -10], [0.45, -16], [1, -10]),
    hairBack: rotation([0, -3], [0.45, 4], [1, -3]),
  },
};

const cuminAttack: AnimationClipDef = {
  id: 'attack', name: '串叉快刺', loop: false, duration: 0.44, hitPoint: 0.4,
  bladeFlash: { color: 0xf97316, arcs: 1, reach: 30, thickness: 3 },
  tracks: {
    ...cuminIdle.tracks,
    pelvis: shift([0, 2, 4], [0.18, -3, 5], [0.4, 11, 4], [1, 2, 4]),
    torso: rotation([0, 12], [0.18, -6], [0.4, 24], [1, 12]),
    armFront: rotation([0, -10], [0.18, 22], [0.4, -98], [1, -10]),
    weapon: rotation([0, 38], [0.18, 52], [0.4, -32], [1, 38]),
  },
};

const cuminSkill1: AnimationClipDef = {
  id: 'skill_cumin_flurry', name: '双串连斩', loop: false, duration: 0.48, hitPoint: 0.36,
  bladeFlash: { color: 0xef4444, arcs: 2, reach: 38, thickness: 4 },
  tracks: {
    ...cuminIdle.tracks,
    // 左右双手碳钢串叉高频交叉连刺，伴随低身敏捷闪避步
    pelvis: shift([0, 2, 4], [0.16, 8, 6], [0.36, 14, 2], [0.68, 6, 4], [1, 2, 4]),
    torso: rotation([0, 12], [0.16, 26], [0.36, -12], [0.68, 18], [1, 12]),
    armFront: rotation([0, -10], [0.16, -96], [0.36, -92], [0.68, -68], [1, -10]),
    weapon: rotation([0, 38], [0.16, -24], [0.36, -18], [1, 38]),
    armBack: rotation([0, -28], [0.16, 18], [0.36, -86], [0.68, -12], [1, -28]),
    shield: rotation([0, -10], [0.36, -64], [0.68, -28], [1, -10]),
  },
};

const cuminSkill2: AnimationClipDef = {
  id: 'skill_cumin_ambush', name: '暗巷突袭抢点', loop: false, duration: 0.62, hitPoint: 0.42,
  bladeFlash: { color: 0xfb923c, arcs: 3, reach: 44, thickness: 5 },
  tracks: {
    ...cuminIdle.tracks,
    // 飞身纵跃双匕齐下截击撒辣烟束缚目标
    pelvis: shift([0, 2, 4], [0.2, 2, -10], [0.42, 14, 5], [0.74, 6, 4], [1, 2, 4]),
    torso: rotation([0, 12], [0.2, -24], [0.42, 32], [1, 12]),
    legFront: rotation([0, 20], [0.2, -32], [0.42, 34], [1, 20]),
    legBack: rotation([0, -22], [0.2, 30], [0.42, -36], [1, -22]),
    armFront: rotation([0, -10], [0.2, -134], [0.42, -96], [1, -10]),
    weapon: rotation([0, 38], [0.2, -34], [0.42, -26], [1, 38]),
    armBack: rotation([0, -28], [0.2, -126], [0.42, -84], [1, -28]),
    shield: rotation([0, -10], [0.2, -36], [0.42, -52], [1, -10]),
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
    projectileMuzzle: [0.48, 0.25],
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
      [cuminSkill1.id]: cuminSkill1,
      [cuminSkill2.id]: cuminSkill2,
    },
    skillAnimations: {
      'sk-cumin-skewer-flurry': { attack: cuminSkill1.id },
      'sk-cumin-alley-ambush': { activation: cuminSkill2.id, attack: cuminSkill2.id },
    },
    projectileStyle: 'fruit_skewer',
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
