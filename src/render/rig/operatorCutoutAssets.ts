import { loadCharacterRigBundle, type LoadedRigBundle, type RigAssetImporter } from './rigCutoutLoader';
import type { ExpressionMood } from './types';

function makeStandardPartUrls(assetId: string): Record<string, RigAssetImporter> {
  switch (assetId) {
    case 'souffle':
      return {
        head: () => import('../../assets/characters/souffle_rig/head.png'),
        hairBack: () => import('../../assets/characters/souffle_rig/hairBack.png'),
        torso: () => import('../../assets/characters/souffle_rig/torso.png'),
        armBack: () => import('../../assets/characters/souffle_rig/armBack.png'),
        forearmBack: () => import('../../assets/characters/souffle_rig/forearmBack.png'),
        armFront: () => import('../../assets/characters/souffle_rig/armFront.png'),
        weapon: () => import('../../assets/characters/souffle_rig/weapon.png'),
        legBack: () => import('../../assets/characters/souffle_rig/legBack.png'),
        legFront: () => import('../../assets/characters/souffle_rig/legFront.png'),
      };
    case 'macaron':
      return {
        head: () => import('../../assets/characters/macaron_rig/head.png'),
        hairBack: () => import('../../assets/characters/macaron_rig/hairBack.png'),
        torso: () => import('../../assets/characters/macaron_rig/torso.png'),
        armBack: () => import('../../assets/characters/macaron_rig/armBack.png'),
        forearmBack: () => import('../../assets/characters/macaron_rig/forearmBack.png'),
        armFront: () => import('../../assets/characters/macaron_rig/armFront.png'),
        weapon: () => import('../../assets/characters/macaron_rig/weapon.png'),
        legBack: () => import('../../assets/characters/macaron_rig/legBack.png'),
        legFront: () => import('../../assets/characters/macaron_rig/legFront.png'),
      };
    case 'pudding':
      return {
        head: () => import('../../assets/characters/pudding_rig/head.png'),
        hairBack: () => import('../../assets/characters/pudding_rig/hairBack.png'),
        torso: () => import('../../assets/characters/pudding_rig/torso.png'),
        armBack: () => import('../../assets/characters/pudding_rig/armBack.png'),
        shield: () => import('../../assets/characters/pudding_rig/shield.png'),
        armFront: () => import('../../assets/characters/pudding_rig/armFront.png'),
        weapon: () => import('../../assets/characters/pudding_rig/weapon.png'),
        legBack: () => import('../../assets/characters/pudding_rig/legBack.png'),
        legFront: () => import('../../assets/characters/pudding_rig/legFront.png'),
      };
    case 'blueberry':
      return {
        head: () => import('../../assets/characters/blueberry_rig/head.png'),
        hairBack: () => import('../../assets/characters/blueberry_rig/hairBack.png'),
        torso: () => import('../../assets/characters/blueberry_rig/torso.png'),
        armBack: () => import('../../assets/characters/blueberry_rig/armBack.png'),
        forearmBack: () => import('../../assets/characters/blueberry_rig/forearmBack.png'),
        armFront: () => import('../../assets/characters/blueberry_rig/armFront.png'),
        weapon: () => import('../../assets/characters/blueberry_rig/weapon.png'),
        legBack: () => import('../../assets/characters/blueberry_rig/legBack.png'),
        legFront: () => import('../../assets/characters/blueberry_rig/legFront.png'),
      };
    case 'mint':
      return {
        head: () => import('../../assets/characters/mint_rig/head.png'),
        hairBack: () => import('../../assets/characters/mint_rig/hairBack.png'),
        torso: () => import('../../assets/characters/mint_rig/torso.png'),
        armBack: () => import('../../assets/characters/mint_rig/armBack.png'),
        shield: () => import('../../assets/characters/mint_rig/shield.png'),
        armFront: () => import('../../assets/characters/mint_rig/armFront.png'),
        weapon: () => import('../../assets/characters/mint_rig/weapon.png'),
        legBack: () => import('../../assets/characters/mint_rig/legBack.png'),
        legFront: () => import('../../assets/characters/mint_rig/legFront.png'),
      };
    default:
      throw new Error(`Unsupported operator rig assetId: ${assetId}`);
  }
}

function makeStandardExprUrls(assetId: string): Partial<Record<ExpressionMood, RigAssetImporter>> {
  switch (assetId) {
    case 'souffle':
      return {
        happy: () => import('../../assets/characters/souffle_rig/head_happy.png'),
        focus: () => import('../../assets/characters/souffle_rig/head_focus.png'),
        hurt: () => import('../../assets/characters/souffle_rig/head_hurt.png'),
        blink: () => import('../../assets/characters/souffle_rig/head_blink.png'),
      };
    case 'macaron':
      return {
        happy: () => import('../../assets/characters/macaron_rig/head_happy.png'),
        focus: () => import('../../assets/characters/macaron_rig/head_focus.png'),
        hurt: () => import('../../assets/characters/macaron_rig/head_hurt.png'),
        blink: () => import('../../assets/characters/macaron_rig/head_blink.png'),
      };
    case 'pudding':
      return {
        happy: () => import('../../assets/characters/pudding_rig/head_happy.png'),
        focus: () => import('../../assets/characters/pudding_rig/head_focus.png'),
        hurt: () => import('../../assets/characters/pudding_rig/head_hurt.png'),
        blink: () => import('../../assets/characters/pudding_rig/head_blink.png'),
      };
    case 'blueberry':
      return {
        happy: () => import('../../assets/characters/blueberry_rig/head_happy.png'),
        focus: () => import('../../assets/characters/blueberry_rig/head_focus.png'),
        hurt: () => import('../../assets/characters/blueberry_rig/head_hurt.png'),
        blink: () => import('../../assets/characters/blueberry_rig/head_blink.png'),
      };
    case 'mint':
      return {
        happy: () => import('../../assets/characters/mint_rig/head_happy.png'),
        focus: () => import('../../assets/characters/mint_rig/head_focus.png'),
        hurt: () => import('../../assets/characters/mint_rig/head_hurt.png'),
        blink: () => import('../../assets/characters/mint_rig/head_blink.png'),
      };
    default:
      throw new Error(`Unsupported operator rig expression assetId: ${assetId}`);
  }
}

const OPERATOR_PART_LABELS: Record<string, Record<string, string>> = {
  souffle: {
    head: '舒芙蕾与草莓贝雷帽 (head)',
    hairBack: '舒芙蕾波浪后发 (hairBack)',
    forearmBack: '副手荷叶袖口与手 (forearmBack)',
    weapon: '草莓裱花魔杖枪 (weapon)',
  },
  macaron: {
    head: '马卡龙与护目镜帽 (head)',
    forearmBack: '副手荷叶袖口与手 (forearmBack)',
    weapon: '柠檬马卡龙弩 (weapon)',
  },
  pudding: {
    head: '布丁与焦糖布丁皇冠 (head)',
    shield: '千层焦糖塔盾 (shield)',
    weapon: '焦糖布丁锤 (weapon)',
  },
  blueberry: {
    head: '蓝莓与黑巧魔女帽 (head)',
    forearmBack: '托腮手与荷叶袖口 (forearmBack)',
    weapon: '蓝莓挞权杖 (weapon)',
  },
  mint: {
    head: '薄荷与冰圣代发饰 (head)',
    shield: '薄荷勺与冰球 (shield)',
    weapon: '圣代冰晶长权杖 (weapon)',
  },
};

export function loadOperatorRigBundle(
  rigId: 'souffle' | 'macaron' | 'pudding' | 'blueberry' | 'mint',
): Promise<LoadedRigBundle> {
  return loadCharacterRigBundle(
    rigId,
    makeStandardPartUrls(rigId),
    makeStandardExprUrls(rigId),
    OPERATOR_PART_LABELS[rigId],
  );
}
