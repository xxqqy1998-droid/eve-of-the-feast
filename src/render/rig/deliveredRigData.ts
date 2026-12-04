import { CHIBI_V2_MOTION } from './chibiV2Motion';
import { STARTER_OPERATOR_PROFILES } from '../../data/starterOperatorProfiles';
import { DELIVERED_COMBAT_MOTIONS } from './deliveredCombatMotions';
import { buildRigDefFromJson } from './rigConfigLoader';
import type { BoneName, BoneNodeDef, RigCharacterDef } from './types';

type Point = readonly [x: number, y: number];
type Part = 'head' | 'hairBack' | 'hat' | 'torso' | 'armFront' | 'armBack' | 'legFront' | 'legBack' | 'weapon' | 'shield';

interface RigFit {
  sizes: Record<Part, Point>;
  weaponGrip: Point;
  offHandGrip: Point;
  frontArm?: readonly [shoulder: Point, hand: Point];
  backArm?: readonly [shoulder: Point, hand: Point];
  frontArmPos?: Point;
  backArmPos?: Point;
  headPos?: Point;
  shieldPos?: Point;
  hatX?: number;
  hatY?: number;
  hatAnchor?: Point;
  hatRestRot?: number;
}

// Display sizes preserve the proportions of each trimmed source piece. Grip coordinates are normalized.
const RIG_FITS: Record<string, RigFit> = {
  'basic-vanguard': {
    sizes: { head: [63, 66], hairBack: [72, 68], hat: [26, 22], torso: [42, 47], armFront: [23, 32],
      armBack: [22, 31], legFront: [18, 34], legBack: [17, 34], weapon: [36, 37], shield: [35, 24] },
    weaponGrip: [0.63, 0.24], offHandGrip: [0.49, 0.46],
  },
  'basic-guard': {
    sizes: { head: [70, 66], hairBack: [49, 68], hat: [24, 25], torso: [42, 47], armFront: [21, 32],
      armBack: [20, 31], legFront: [17, 34], legBack: [17, 34], weapon: [39, 52], shield: [24, 30] },
    weaponGrip: [0.24, 0.80], offHandGrip: [0.53, 0.22],
  },
  'basic-defender': {
    sizes: { head: [71, 66], hairBack: [52, 68], hat: [24, 22], torso: [43, 47], armFront: [21, 32],
      armBack: [18, 31], legFront: [19, 34], legBack: [18, 34], weapon: [38, 46], shield: [37, 42] },
    weaponGrip: [0.49, 0.55], offHandGrip: [0.53, 0.35],
    frontArm: [[0.74, 0.15], [0.26, 0.84]], backArm: [[0.69, 0.17], [0.27, 0.86]], hatX: -12,
  },
  'basic-sniper': {
    sizes: { head: [64, 66], hairBack: [66, 68], hat: [21, 27], torso: [45, 47], armFront: [20, 32],
      armBack: [20, 31], legFront: [17, 34], legBack: [18, 34], weapon: [45, 39], shield: [21, 34] },
    weaponGrip: [0.28, 0.74], offHandGrip: [0.49, 0.43],
    frontArm: [[0.53, 0.18], [0.77, 0.88]], hatX: -18,
  },
  'basic-caster': {
    sizes: { head: [63, 66], hairBack: [62, 68], hat: [27, 31], torso: [48, 47], armFront: [21, 32],
      armBack: [19, 31], legFront: [17, 34], legBack: [17, 34], weapon: [34, 42], shield: [30, 31] },
    weaponGrip: [0.36, 0.23], offHandGrip: [0.44, 0.22],
    hatX: -17,
  },
  'basic-medic': {
    sizes: { head: [66, 66], hairBack: [78, 68], hat: [29, 25], torso: [44, 47], armFront: [19, 32],
      armBack: [19, 31], legFront: [17, 34], legBack: [16, 34], weapon: [38, 48], shield: [18, 34] },
    weaponGrip: [0.73, 0.31], offHandGrip: [0.63, 0.20],
    hatX: -1,
  },
  'basic-supporter': {
    sizes: { head: [59, 66], hairBack: [73, 68], hat: [23, 25], torso: [46, 47], armFront: [22, 32],
      armBack: [20, 31], legFront: [19, 34], legBack: [17, 34], weapon: [46, 46], shield: [26, 30] },
    weaponGrip: [0.23, 0.76], offHandGrip: [0.54, 0.30],
  },
  'basic-specialist': {
    sizes: { head: [68, 66], hairBack: [79, 68], hat: [32, 20], torso: [43, 47], armFront: [25, 32],
      armBack: [23, 31], legFront: [17, 34], legBack: [16, 34], weapon: [44, 48], shield: [28, 27] },
    weaponGrip: [0.23, 0.80], offHandGrip: [0.47, 0.50],
    frontArm: [[0.72, 0.22], [0.20, 0.85]], backArm: [[0.29, 0.20], [0.81, 0.85]], hatX: -2,
  },
  'sera': {
    sizes: { head: [80, 66], hairBack: [55, 68], hat: [27, 32], torso: [38, 47], armFront: [23, 32],
      armBack: [22, 31], legFront: [15, 34], legBack: [14, 34], weapon: [46, 55], shield: [33, 34] },
    weaponGrip: [0.27, 0.71], offHandGrip: [0.59, 0.46],
    frontArm: [[0.31, 0.63], [0.82, 0.14]], backArm: [[0.73, 0.14], [0.72, 0.65]], hatX: 15,
  },
  'merlot': {
    sizes: { head: [63, 65], hairBack: [70, 86], hat: [70, 76], torso: [46, 56], armFront: [24, 30],
      armBack: [23, 30], legFront: [16, 44], legBack: [16, 44], weapon: [28, 44], shield: [32, 39] },
    weaponGrip: [0.35, 0.72], offHandGrip: [0.48, 0.68],
    hatX: -2, hatY: -54, hatAnchor: [0.50, 0.14],
  },
  'anise': {
    sizes: { head: [61, 65], hairBack: [38, 80], hat: [41, 35], torso: [46, 60], armFront: [16, 20],
      armBack: [18, 36], legFront: [14, 42], legBack: [13, 42], weapon: [25, 54], shield: [44, 50] },
    weaponGrip: [0.40, 0.60], offHandGrip: [0.52, 0.50],
    frontArm: [[0.55, 0.14], [0.42, 0.72]], backArm: [[0.31, 0.17], [0.81, 0.83]],
    frontArmPos: [-5.5, -34.5], backArmPos: [9.5, -28], headPos: [0.5, -32.5],
    hatX: 1.5, hatY: -39, hatAnchor: [0.50, 0.72],
  },
  'ginger': {
    sizes: { head: [60, 65], hairBack: [62, 80], hat: [58, 40], torso: [54, 54], armFront: [21, 36],
      armBack: [19, 36], legFront: [22, 42], legBack: [13, 42], weapon: [18, 48], shield: [26, 36] },
    weaponGrip: [0.38, 0.24], offHandGrip: [0.46, 0.22],
    frontArm: [[0.65, 0.17], [0.26, 0.83]], backArm: [[0.35, 0.17], [0.74, 0.83]],
    frontArmPos: [-0.5, -26.5], backArmPos: [14, -26.5], headPos: [3.5, -31.5],
    hatX: -1, hatY: -40, hatAnchor: [0.50, 0.54],
  },
  'cassia': {
    sizes: { head: [55, 65], hairBack: [60, 75], hat: [54, 49], torso: [48, 54], armFront: [23, 34],
      armBack: [20, 34], legFront: [14, 40], legBack: [16, 40], weapon: [24, 44], shield: [24, 46] },
    weaponGrip: [0.64, 0.66], offHandGrip: [0.34, 0.70],
    frontArm: [[0.74, 0.17], [0.28, 0.83]], backArm: [[0.28, 0.17], [0.78, 0.83]],
    frontArmPos: [-8.5, -29.5], backArmPos: [6, -29.5], headPos: [-2.8, -28.5],
    hatX: 0, hatY: -34, hatAnchor: [0.50, 0.42],
  },
  'cumin': {
    sizes: { head: [64, 63], hairBack: [64, 68], hat: [50, 32], torso: [42, 56], armFront: [18, 35],
      armBack: [17, 35], legFront: [17, 42], legBack: [14, 42], weapon: [25, 46], shield: [29, 46] },
    weaponGrip: [0.68, 0.28], offHandGrip: [0.68, 0.28],
    frontArm: [[0.75, 0.17], [0.23, 0.83]], backArm: [[0.25, 0.17], [0.75, 0.83]],
    frontArmPos: [-9, -23.5], backArmPos: [3.5, -24], headPos: [-1.5, -31],
    hatX: 1, hatY: -41, hatAnchor: [0.50, 0.50], hatRestRot: 4,
  },
  'misha': {
    sizes: { head: [64, 64], hairBack: [68, 68], hat: [18, 20], torso: [48, 54], armFront: [21, 34],
      armBack: [24, 34], legFront: [22, 38], legBack: [18, 38], weapon: [27, 46], shield: [42, 40] },
    weaponGrip: [0.68, 0.76], offHandGrip: [0.50, 0.50],
    frontArm: [[0.77, 0.17], [0.32, 0.83]], backArm: [[0.24, 0.17], [0.69, 0.83]],
    frontArmPos: [-11.5, -27.5], backArmPos: [7.5, -27.5], headPos: [-0.5, -32], shieldPos: [-15, -18],
    hatX: -15, hatY: -36, hatAnchor: [0.50, 0.50], hatRestRot: -14,
  },
};

function buildDeliveredRig(id: string, name: string, codename: string): RigCharacterDef {
  const fit = RIG_FITS[id];
  const makeBone = (name: BoneName, parent: BoneName | null, [restX, restY]: Point, zIndex: number): BoneNodeDef =>
    ({ name, label: name, parent, restX, restY, restRotation: 0, zIndex });
  const part = (name: Part, parent: BoneName, offset: Point, zIndex: number, anchor: Point): BoneNodeDef => ({
    ...makeBone(name, parent, offset, zIndex),
    partId: name,
    anchorX: anchor[0],
    anchorY: anchor[1],
    width: fit.sizes[name][0],
    height: fit.sizes[name][1],
  });
  const gripOffset = (arm: 'armFront' | 'armBack', shoulder: Point, hand: Point): Point =>
    [(hand[0] - shoulder[0]) * fit.sizes[arm][0], (hand[1] - shoulder[1]) * fit.sizes[arm][1]];

  const [frontShoulder, frontHand] = fit.frontArm ?? [[0.29, 0.18], [0.73, 0.83]];
  const [backShoulder, backHand] = fit.backArm ?? [[0.70, 0.18], [0.27, 0.83]];
  const frontArmPos: Point = fit.frontArmPos ?? [-14, -22];
  const backArmPos: Point = fit.backArmPos ?? [14, -22];
  const armBones: BoneNodeDef[] = id === 'anise' ? [
    part('armBack', 'torso', backArmPos, 30, backShoulder),
    part('shield', 'armBack', gripOffset('armBack', backShoulder, backHand), 65, fit.offHandGrip),
    part('armFront', 'torso', frontArmPos, 76, frontShoulder),
    {
      ...makeBone('forearmFront', 'armFront', gripOffset('armFront', frontShoulder, frontHand), 75),
      partId: 'forearmFront', width: 17, height: 23, anchorX: 0.64, anchorY: 0.18,
    },
    part('weapon', 'forearmFront', [-6.3, 12.6], 74, fit.weaponGrip),
  ] : id === 'misha' ? [
    part('armBack', 'torso', backArmPos, 30, backShoulder),
    part('shield', 'torso', fit.shieldPos ?? [-11, -14], 15, [0.50, 0.50]),
    part('armFront', 'torso', frontArmPos, 73, frontShoulder),
    part('weapon', 'armFront', gripOffset('armFront', frontShoulder, frontHand), 75, fit.weaponGrip),
  ] : [
    part('armBack', 'torso', backArmPos, 30, backShoulder),
    part('shield', 'armBack', gripOffset('armBack', backShoulder, backHand), 65, fit.offHandGrip),
    part('armFront', 'torso', frontArmPos, 73, frontShoulder),
    part('weapon', 'armFront', gripOffset('armFront', frontShoulder, frontHand), 75, fit.weaponGrip),
  ];

  const bones: BoneNodeDef[] = [
    makeBone('root', null, [0, 0], 0),
    makeBone('pelvis', 'root', [0, -29], 5),
    part('legBack', 'pelvis', [8, 0], 20, [0.49, 0.16]),
    part('legFront', 'pelvis', [-7, 1], 40, [0.49, 0.16]),
    part('torso', 'pelvis', [0, 0], 50, [0.50, 0.73]),
    part('hairBack', 'head', [-1, -44], 10, [0.52, 0.24]),
    part('head', 'torso', fit.headPos ?? [0, -31], 60, [0.51, 0.87]),
    {
      ...part('hat', 'head', [fit.hatX ?? -13, fit.hatY ?? -45], 68, fit.hatAnchor ?? [0.50, 0.72]),
      restRotation: fit.hatRestRot ?? 0,
    },
    ...armBones,
  ];

  const base = buildRigDefFromJson({
    id: 'rig-' + id,
    name,
    codename,
    bones,
    defaultVariant: {
      id: 'standard',
      label: '标准动作',
      description: '实验室和战斗共用的动作。',
      params: { tempoMultiplier: 1, bounceAmplitude: 1, swingAmplitude: 1 },
    },
  });
  const motion = DELIVERED_COMBAT_MOTIONS[id];
  if (!motion) return base;

  return { ...base, ...motion, clips: { ...base.clips, ...motion.clips } };
}

const cayenneBase = buildRigDefFromJson({
  id: 'rig-cayenne',
  name: '绯椒·炙刃',
  codename: 'CAYENNE',
  bones: [
    {name: 'root', label: '根节点', parent: null, restX: 0, restY: 0, restRotation: 0, zIndex: 0},
    {name: 'pelvis', label: '骨盆', parent: 'root', restX: 0, restY: -33.6449, restRotation: 0, zIndex: 5},
    {name: 'head', label: '头部与发饰', parent: 'torso', restX: 2.9159, restY: -33.757, restRotation: 0, zIndex: 80,
      partId: 'head', anchorX: 0.48663, anchorY: 0.94606, width: 62.9159, height: 54.0561},
    {name: 'hairBack', label: '波浪后发', parent: 'head', restX: -0.6729, restY: -9.757, restRotation: 0, zIndex: 10,
      partId: 'hairBack', anchorX: 0.52252, anchorY: 0.42878, width: 87.1402, height: 76.3738},
    {name: 'torso', label: '裙装躯干', parent: 'pelvis', restX: 0.0, restY: -1.4579, restRotation: 0, zIndex: 50,
      partId: 'torso', anchorX: 0.48711, anchorY: 0.8843, width: 39.1402, height: 40.7103},
    {name: 'armFront', label: '主手袖臂', parent: 'torso', restX: -11.4393, restY: -26.4673, restRotation: 0, zIndex: 65,
      partId: 'armFront', anchorX: 0.82, anchorY: 0.19, width: 23.5514, height: 40.1495},
    {name: 'forearmFront', label: '持刀侧前臂与握手', parent: 'armFront', restX: -5.4953, restY: 1.6822, restRotation: 26, zIndex: 70,
      partId: 'forearmFront', anchorX: 0.62, anchorY: 0.57, width: 20.2991, height: 17.6075},
    {name: 'pocketArm', label: '叉腰侧袖臂', parent: 'torso', restX: 16.486, restY: -24.0, restRotation: 0, zIndex: 64,
      partId: 'pocketArm', anchorX: 0.37, anchorY: 0.14, width: 23.215, height: 36.0},
    {name: 'weapon', label: '主手道具', parent: 'forearmFront', restX: -8.3226, restY: 0.088, restRotation: -96, zIndex: 68,
      partId: 'weapon', anchorX: 0.70563, anchorY: 0.71831, width: 29.6442, height: 60.3528},
    {name: 'dragonTail', label: '龙尾', parent: 'torso', restX: 14.3551, restY: -0.1121, restRotation: 0, zIndex: 12,
      partId: 'dragonTail', anchorX: 0.23009, anchorY: 0.13455, width: 25.3458, height: 30.8411},
    {name: 'legFront', label: '前腿', parent: 'torso', restX: -7.7383, restY: 1.2336, restRotation: 0, zIndex: 30,
      partId: 'legFront', anchorX: 0.56548, anchorY: 0.1547, width: 18.8411, height: 40.5981},
    {name: 'legBack', label: '后腿', parent: 'torso', restX: 7.9626, restY: 1.2336, restRotation: 0, zIndex: 20,
      partId: 'legBack', anchorX: 0.46541, anchorY: 0.15235, width: 17.8318, height: 40.486},
  ],
  defaultVariant: {
    id: 'standard', label: '标准动作', description: '平举待机，快速扫斩。',
    params: { tempoMultiplier: 1, bounceAmplitude: 1, swingAmplitude: 1 },
  },
});

const cayenneMotion = DELIVERED_COMBAT_MOTIONS.cayenne!;
const CAYENNE_V2_RIG_DEF: RigCharacterDef = {
  ...cayenneBase,
  ...cayenneMotion,
  battleScale: 0.62,
  clips: { ...CHIBI_V2_MOTION, ...cayenneMotion.clips },
};

export const DELIVERED_RIG_DEFS = {
  ...Object.fromEntries(Object.entries(STARTER_OPERATOR_PROFILES).map(([role, { name, codename }]) => {
    const id = 'basic-' + role;
    return [id, buildDeliveredRig(id, name, codename)];
  })),
  sera: buildDeliveredRig('sera', '汐盐·焦浪', 'SERA'),
  cayenne: CAYENNE_V2_RIG_DEF,
  merlot: buildDeliveredRig('merlot', '醉酿·梅洛', 'MERLOT'),
  anise: buildDeliveredRig('anise', '炙铜·茴香', 'ANISE'),
  ginger: buildDeliveredRig('ginger', '蜜珀·姜花', 'GINGER'),
  cassia: buildDeliveredRig('cassia', '琥珀·卡西', 'CASSIA'),
  cumin: buildDeliveredRig('cumin', '炽砂·库敏', 'CUMIN'),
  misha: buildDeliveredRig('misha', '脆釜·米莎', 'MISHA'),
};
