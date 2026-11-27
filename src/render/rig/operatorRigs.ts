import { createInheritedRigDef } from './rigTemplateHelper';
import type { RigCharacterDef } from './types';

export const SOUFFLE_RIG_DEF: RigCharacterDef = createInheritedRigDef({
  id: 'rig-souffle',
  name: '莓果·舒芙蕾',
  codename: 'SOUFFLE',
  boneOverrides: {
    head: { width: 78, height: 78, anchorX: 0.52, anchorY: 0.85 },
    hairBack: { restX: -2, restY: -20, width: 66, height: 72, anchorX: 0.5, anchorY: 0.35 },
    hat: { label: '舒芙蕾贝雷帽 (Hat)', restX: 2, restY: -44, restRotation: 4, width: 70, height: 63, anchorX: 0.5, anchorY: 0.72 },
    torso: { width: 56, height: 56, anchorX: 0.5, anchorY: 0.72 },
    armFront: { restX: -12, restY: -24, restRotation: 8, width: 28, height: 31, anchorX: 0.5, anchorY: 0.18 },
    armBack: { restX: 12, restY: -26, restRotation: -32, width: 28, height: 33, anchorX: 0.5, anchorY: 0.18 },
    legFront: { width: 14, height: 41, anchorX: 0.5, anchorY: 0.14 },
    legBack: { width: 17, height: 41, anchorX: 0.5, anchorY: 0.14 },
    weapon: { label: '草莓裱花魔杖枪 (Weapon)', restX: 6, restY: 22, restRotation: 12, width: 64, height: 59, anchorX: 0.24, anchorY: 0.8 },
    shield: { label: '草莓治愈盒盾 (Shield)', restX: -8, restY: 18, restRotation: 32, width: 34, height: 38, anchorX: 0.5, anchorY: 0.5 },
  },
  clipOverrides: {
    attack: {
      name: '奶油治愈喷射 (Attack)',
      overrides: {
        armFront: [
          { time: 0.34, rotation: -32 },
          { time: 0.5, rotation: 18 },
        ],
        weapon: [
          { time: 0.34, rotation: -12, scaleX: 1.04, scaleY: 1.04 },
          { time: 0.5, rotation: 16, scaleX: 1.16, scaleY: 1.16 },
        ],
      },
    },
    skill: {
      name: '双倍鲜奶油 (Skill)',
    },
  },
  defaultVariantLabel: '温柔治愈（舒芙蕾基准）',
  defaultParams: {
    tempoMultiplier: 0.88,
    bounceAmplitude: 1.16,
    swingAmplitude: 0.86,
  },
});

export const MACARON_RIG_DEF: RigCharacterDef = createInheritedRigDef({
  id: 'rig-macaron',
  name: '柠檬·马卡龙',
  codename: 'MACARON',
  boneOverrides: {
    head: { width: 75, height: 78, anchorX: 0.52, anchorY: 0.85 },
    hairBack: { restX: -4, restY: -26, width: 88, height: 81, anchorX: 0.5, anchorY: 0.35 },
    hat: { label: '马卡龙护目镜帽 (Hat)', restX: 4, restY: -44, restRotation: 4, width: 62, height: 46, anchorX: 0.5, anchorY: 0.72 },
    torso: { width: 50, height: 56, anchorX: 0.5, anchorY: 0.72 },
    armFront: { restX: -12, restY: -24, restRotation: 72, width: 32, height: 34, anchorX: 0.24, anchorY: 0.76 },
    armBack: { restX: 12, restY: -26, restRotation: -28, width: 32, height: 30, anchorX: 0.74, anchorY: 0.74 },
    legFront: { width: 16, height: 41, anchorX: 0.5, anchorY: 0.14 },
    legBack: { width: 16, height: 41, anchorX: 0.5, anchorY: 0.14 },
    weapon: { label: '柠檬苏打长铳 (Weapon)', restX: 14, restY: -12, restRotation: -56, width: 74, height: 54, anchorX: 0.22, anchorY: 0.78 },
    shield: { label: '柠檬狙击靶徽 (Shield)', restX: -12, restY: -6, restRotation: 28, width: 36, height: 38, anchorX: 0.5, anchorY: 0.5 },
  },
  clipOverrides: {
    attack: {
      name: '糖果连射 (Attack)',
      duration: 0.48,
      overrides: {
        armFront: [
          { time: 0.34, rotation: -16 },
          { time: 0.5, rotation: 14 },
        ],
        weapon: [
          { time: 0.34, rotation: -8, scaleX: 1.04, scaleY: 1.04 },
          { time: 0.5, rotation: 10, scaleX: 1.15, scaleY: 1.15 },
        ],
      },
    },
    skill: {
      name: '连珠跳跳糖 (Skill)',
    },
  },
  defaultVariantLabel: '俏皮速射（马卡龙基准）',
  defaultParams: {
    tempoMultiplier: 1.14,
    bounceAmplitude: 1.08,
    swingAmplitude: 0.92,
  },
});

export const PUDDING_RIG_DEF: RigCharacterDef = createInheritedRigDef({
  id: 'rig-pudding',
  name: '布丁·千层盾',
  codename: 'PUDDING',
  boneOverrides: {
    head: { width: 74, height: 80, anchorX: 0.52, anchorY: 0.85 },
    hairBack: { restX: -4, restY: -24, width: 74, height: 81, anchorX: 0.5, anchorY: 0.35 },
    hat: { label: '焦糖布丁皇冠 (Hat)', restX: 0, restY: -46, restRotation: 2, width: 56, height: 67, anchorX: 0.5, anchorY: 0.76 },
    torso: { width: 56, height: 55, anchorX: 0.5, anchorY: 0.72 },
    armFront: { restX: -12, restY: -24, restRotation: 12, width: 26, height: 36, anchorX: 0.45, anchorY: 0.18 },
    armBack: { restX: 12, restY: -26, restRotation: -36, width: 25, height: 36, anchorX: 0.55, anchorY: 0.18 },
    legFront: { width: 16, height: 42, anchorX: 0.5, anchorY: 0.14 },
    legBack: { width: 16, height: 42, anchorX: 0.5, anchorY: 0.14 },
    weapon: { label: '布丁雕花铜锤 (Weapon)', restX: 6, restY: 22, restRotation: 20, width: 48, height: 56, anchorX: 0.24, anchorY: 0.8 },
    shield: { label: '千层焦糖塔盾 (Shield)', restX: -6, restY: 18, restRotation: 36, width: 38, height: 56, anchorX: 0.5, anchorY: 0.5 },
  },
  clipOverrides: {
    attack: {
      name: '焦糖锤击 (Attack)',
      overrides: {
        torso: [
          { time: 0.34, rotation: -18 },
          { time: 0.5, rotation: 22 },
        ],
        weapon: [
          { time: 0.5, rotation: 66, scaleX: 1.24, scaleY: 1.24 },
        ],
      },
    },
    skill: {
      name: '焦糖铁壁 (Skill)',
    },
  },
  defaultVariantLabel: '厚实沉稳（布丁基准）',
  defaultParams: {
    tempoMultiplier: 0.9,
    bounceAmplitude: 1.22,
    swingAmplitude: 1.18,
  },
});

export const BLUEBERRY_RIG_DEF: RigCharacterDef = createInheritedRigDef({
  id: 'rig-blueberry',
  name: '蓝莓·黑巧塔',
  codename: 'BLUEBERRY',
  boneOverrides: {
    head: { width: 78, height: 77, anchorX: 0.52, anchorY: 0.85 },
    hairBack: { restX: -4, restY: -18, width: 76, height: 88, anchorX: 0.5, anchorY: 0.32 },
    hat: { label: '黑巧蓝莓魔女帽 (Hat)', restX: 0, restY: -42, restRotation: 3, width: 78, height: 68, anchorX: 0.5, anchorY: 0.74 },
    torso: { width: 50, height: 59, anchorX: 0.5, anchorY: 0.72 },
    armFront: { restX: -12, restY: -24, restRotation: 10, width: 26, height: 35, anchorX: 0.45, anchorY: 0.18 },
    armBack: { restX: 12, restY: -26, restRotation: -32, width: 30, height: 33, anchorX: 0.55, anchorY: 0.18 },
    legFront: { width: 18, height: 42, anchorX: 0.5, anchorY: 0.14 },
    legBack: { width: 18, height: 42, anchorX: 0.5, anchorY: 0.14 },
    weapon: { label: '蓝莓挞短法杖 (Weapon)', restX: 6, restY: 22, restRotation: 14, width: 46, height: 70, anchorX: 0.24, anchorY: 0.84 },
    shield: { label: '黑巧魔导法典 (Shield)', restX: -6, restY: 18, restRotation: 32, width: 48, height: 29, anchorX: 0.5, anchorY: 0.5 },
  },
  clipOverrides: {
    attack: {
      name: '星夜蓝莓咏唱 (Attack)',
      overrides: {
        armFront: [
          { time: 0.34, rotation: -48 },
          { time: 0.5, rotation: 24 },
        ],
        weapon: [
          { time: 0.34, rotation: -18, scaleX: 1.06, scaleY: 1.06 },
          { time: 0.5, rotation: 24, scaleX: 1.2, scaleY: 1.2 },
        ],
      },
    },
    skill: {
      name: '爆浆蓝莓雨 (Skill)',
    },
  },
  defaultVariantLabel: '星夜魔导（黑巧塔基准）',
  defaultParams: {
    tempoMultiplier: 0.96,
    bounceAmplitude: 1.04,
    swingAmplitude: 1.05,
  },
});

export const MINT_RIG_DEF: RigCharacterDef = createInheritedRigDef({
  id: 'rig-mint',
  name: '薄荷·圣代',
  codename: 'MINT',
  boneOverrides: {
    head: { width: 74, height: 82, anchorX: 0.52, anchorY: 0.85 },
    hairBack: { restX: -4, restY: -22, width: 76, height: 87, anchorX: 0.5, anchorY: 0.34 },
    hat: { label: '薄荷冰圣代发饰 (Hat)', restX: -20, restY: -44, restRotation: -16, width: 38, height: 68, anchorX: 0.5, anchorY: 0.78 },
    torso: { width: 56, height: 53, anchorX: 0.5, anchorY: 0.72 },
    armFront: { restX: -12, restY: -24, restRotation: 58, width: 28, height: 36, anchorX: 0.28, anchorY: 0.76 },
    armBack: { restX: 12, restY: -26, restRotation: 24, width: 28, height: 35, anchorX: 0.28, anchorY: 0.76 },
    legFront: { width: 18, height: 38, anchorX: 0.5, anchorY: 0.14 },
    legBack: { width: 18, height: 38, anchorX: 0.5, anchorY: 0.14 },
    weapon: { label: '圣代冰晶长权杖 (Weapon)', restX: 12, restY: -14, restRotation: -44, width: 46, height: 70, anchorX: 0.22, anchorY: 0.84 },
    shield: { label: '薄荷冰晶糖浆皿 (Shield)', restX: 10, restY: -10, restRotation: -24, width: 42, height: 29, anchorX: 0.5, anchorY: 0.5 },
  },
  clipOverrides: {
    attack: {
      name: '薄荷冰晶挥杖 (Attack)',
      overrides: {
        armFront: [
          { time: 0.34, rotation: -38 },
          { time: 0.5, rotation: 26 },
        ],
        weapon: [
          { time: 0.34, rotation: -14, scaleX: 1.05, scaleY: 1.05 },
          { time: 0.5, rotation: 22, scaleX: 1.18, scaleY: 1.18 },
        ],
      },
    },
    skill: {
      name: '极地薄荷冻 (Skill)',
    },
  },
  defaultVariantLabel: '清凉轻快（圣代基准）',
  defaultParams: {
    tempoMultiplier: 1.04,
    bounceAmplitude: 1.06,
    swingAmplitude: 0.94,
  },
});
