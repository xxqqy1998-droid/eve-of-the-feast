import { loadCharacterRigBundle, type RigAssetImporter } from './rigCutoutLoader';
import type { ExpressionMood } from './types';

const cutouts = import.meta.glob<{ default: string }>([
  '../../assets/characters/basic-*_rig/*.png',
  '../../assets/characters/sera_rig/*.png',
  '../../assets/characters/cayenne_rig/*.png',
  '../../assets/characters/merlot_rig/*.png',
  '../../assets/characters/anise_rig/*.png',
  '../../assets/characters/ginger_rig/*.png',
  '../../assets/characters/cassia_rig/*.png',
  '../../assets/characters/cumin_rig/*.png',
  '../../assets/characters/misha_rig/*.png',
]);

const PARTS = ['head', 'hairBack', 'hat', 'torso', 'armFront', 'armBack', 'legFront', 'legBack', 'weapon', 'shield'];
const CAYENNE_PARTS = [
  'head', 'hairBack', 'torso', 'armFront', 'forearmFront', 'pocketArm',
  'legFront', 'legBack', 'weapon', 'dragonTail',
];
const CHIBI_V2_PARTS = [
  'head', 'hairBack', 'torso', 'armFront', 'armBack', 'forearmBack',
  'legFront', 'legBack', 'weapon', 'shield',
];
const CHIBI_V2_CORE_PARTS = CHIBI_V2_PARTS.filter((part) => part !== 'hairBack' && part !== 'forearmBack');
const PARTS_BY_RIG: Partial<Record<string, string[]>> = {
  misha: [...CHIBI_V2_CORE_PARTS, 'forearmFront'],
  'basic-vanguard': [...CHIBI_V2_CORE_PARTS, 'forearmFront', 'forearmBack'],
  'basic-guard': [...CHIBI_V2_PARTS, 'forearmFront'],
  'basic-defender': [...CHIBI_V2_CORE_PARTS, 'forearmFront', 'forearmBack'],
  'basic-sniper': [...CHIBI_V2_PARTS, 'forearmFront'],
  'basic-caster': [...CHIBI_V2_PARTS, 'forearmFront'],
  'basic-medic': [...CHIBI_V2_CORE_PARTS, 'forearmFront', 'forearmBack'],
  'basic-supporter': [...CHIBI_V2_CORE_PARTS, 'forearmFront', 'forearmBack'],
  'basic-specialist': [...CHIBI_V2_CORE_PARTS, 'forearmFront', 'forearmBack'],
  cayenne: CAYENNE_PARTS,
  sera: CHIBI_V2_PARTS,
  merlot: CHIBI_V2_PARTS,
  anise: [...CHIBI_V2_PARTS, 'forearmFront'],
  ginger: [...CHIBI_V2_PARTS, 'forearmFront'],
  cassia: [...CHIBI_V2_PARTS, 'forearmFront'],
  cumin: [...CHIBI_V2_PARTS, 'forearmFront', 'scarf'],
};
const CAYENNE_PART_LABELS = {
  armFront: '持刀侧上臂',
  forearmFront: '持刀侧前臂与握手',
  pocketArm: '叉腰侧手臂',
  dragonTail: '蜡笔龙尾',
};
const MERLOT_PART_LABELS = {
  head: '微醺头部五官',
  hairBack: '银紫果冻后发',
  torso: '紫绒高开叉束胸',
  armFront: '前手袖臂',
  armBack: '后手肩袖',
  forearmBack: '持杯侧前臂与握手',
  legFront: '前白丝吊带腿',
  legBack: '后白丝吊带腿',
  weapon: '紫晶起泡酒瓶',
  shield: '金色高脚圣杯',
};
const CH2_PART_LABELS: Record<string, Record<string, string>> = {
  anise: {
    torso: '黑网纱铜甲裙',
    armFront: '铜花肩甲上臂',
    forearmFront: '铜甲前臂护手',
    weapon: '铸铜汤勺长戟',
    shield: '八角铜火锅盖盾',
  },
  ginger: { head: '琥珀姜糖发簪', torso: '薄荷花瓣短裙', weapon: '铜蜂巢熏香杖', shield: '冰镇桂蜜葫芦壶' },
  cassia: { head: '肉桂双卷发髻', torso: '夜市围裙短裙', weapon: '黄铜手摇铜铃', shield: '漩涡纹木烘铲' },
  cumin: { head: '红片护目镜', torso: '轻装裹胸热裤', weapon: '碳钢主手串叉', shield: '副手串叉', scarf: '红围巾飘带' },
  misha: { head: '焦脆锅巴发卡', torso: '防火围裙工装', weapon: '铸铁平底锅铲', shield: '手摇铁皮鼓风箱' },
  'basic-vanguard': { weapon: '前厅手铃', shield: '双司康托盘' },
  'basic-guard': { weapon: '剔骨主厨刀', shield: '可颂纹砧板' },
  'basic-defender': { weapon: '短柄木擀杖', shield: '麦穗纹铸铁锅盖' },
  'basic-sniper': { weapon: '白桃果签弩', shield: '果签竹筒' },
  'basic-caster': { weapon: '香草喷雾瓶', shield: '随身香料瓶组' },
  'basic-medic': { weapon: '蓝缎裱花袋', shield: '奶油打蛋器' },
  'basic-supporter': { weapon: '铜芯枫糖勺', shield: '枫叶形玻璃糖浆瓶' },
  'basic-specialist': { weapon: '铁板宽翻铲', shield: '绿纹厨房巾' },
};
const EXPRESSIONS = ['happy', 'focus', 'hurt', 'blink'] as const satisfies readonly ExpressionMood[];

export function loadDeliveredRigBundle(rigId: string) {
  const getPart = (fileName: string): RigAssetImporter => {
    const importer = cutouts[`../../assets/characters/${rigId}_rig/${fileName}.png`];
    if (!importer) throw new Error(`Missing rig part: ${rigId}/${fileName}.png`);
    return importer;
  };
  const isCayenne = rigId === 'cayenne';
  const parts = PARTS_BY_RIG[rigId] ?? PARTS;
  const partLabels = isCayenne
    ? CAYENNE_PART_LABELS
    : rigId === 'merlot'
      ? MERLOT_PART_LABELS
      : CH2_PART_LABELS[rigId];
  return loadCharacterRigBundle(
    rigId,
    Object.fromEntries(parts.map((part) => [part, getPart(part)])),
    Object.fromEntries(EXPRESSIONS.map((mood) => [mood, getPart('head_' + mood)])),
    partLabels,
  );
}
