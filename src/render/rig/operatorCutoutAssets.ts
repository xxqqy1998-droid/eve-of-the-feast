import { loadCharacterRigBundle, type LoadedRigBundle, type RigAssetImporter } from './rigCutoutLoader';
import type { ExpressionMood } from './types';

function makeStandardPartUrls(assetId: string): Record<string, RigAssetImporter> {
  switch (assetId) {
    case 'souffle':
      return {
        head: () => import('../../assets/characters/souffle_rig/head.png'),
        hairBack: () => import('../../assets/characters/souffle_rig/hairBack.png'),
        hat: () => import('../../assets/characters/souffle_rig/hat.png'),
        torso: () => import('../../assets/characters/souffle_rig/torso.png'),
        armBack: () => import('../../assets/characters/souffle_rig/armBack.png'),
        shield: () => import('../../assets/characters/souffle_rig/shield.png'),
        armFront: () => import('../../assets/characters/souffle_rig/armFront.png'),
        weapon: () => import('../../assets/characters/souffle_rig/weapon.png'),
        legBack: () => import('../../assets/characters/souffle_rig/legBack.png'),
        legFront: () => import('../../assets/characters/souffle_rig/legFront.png'),
      };
    case 'macaron':
      return {
        head: () => import('../../assets/characters/macaron_rig/head.png'),
        hairBack: () => import('../../assets/characters/macaron_rig/hairBack.png'),
        hat: () => import('../../assets/characters/macaron_rig/hat.png'),
        torso: () => import('../../assets/characters/macaron_rig/torso.png'),
        armBack: () => import('../../assets/characters/macaron_rig/armBack.png'),
        shield: () => import('../../assets/characters/macaron_rig/shield.png'),
        armFront: () => import('../../assets/characters/macaron_rig/armFront.png'),
        weapon: () => import('../../assets/characters/macaron_rig/weapon.png'),
        legBack: () => import('../../assets/characters/macaron_rig/legBack.png'),
        legFront: () => import('../../assets/characters/macaron_rig/legFront.png'),
      };
    case 'pudding':
      return {
        head: () => import('../../assets/characters/pudding_rig/head.png'),
        hairBack: () => import('../../assets/characters/pudding_rig/hairBack.png'),
        hat: () => import('../../assets/characters/pudding_rig/hat.png'),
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
        hat: () => import('../../assets/characters/blueberry_rig/hat.png'),
        torso: () => import('../../assets/characters/blueberry_rig/torso.png'),
        armBack: () => import('../../assets/characters/blueberry_rig/armBack.png'),
        shield: () => import('../../assets/characters/blueberry_rig/shield.png'),
        armFront: () => import('../../assets/characters/blueberry_rig/armFront.png'),
        weapon: () => import('../../assets/characters/blueberry_rig/weapon.png'),
        legBack: () => import('../../assets/characters/blueberry_rig/legBack.png'),
        legFront: () => import('../../assets/characters/blueberry_rig/legFront.png'),
      };
    case 'mint':
      return {
        head: () => import('../../assets/characters/mint_rig/head.png'),
        hairBack: () => import('../../assets/characters/mint_rig/hairBack.png'),
        hat: () => import('../../assets/characters/mint_rig/hat.png'),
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
    hat: '舒芙蕾贝雷帽 (hat)',
    shield: '草莓治愈盒盾 (shield)',
    weapon: '草莓裱花魔杖枪 (weapon)',
  },
  macaron: {
    hat: '马卡龙护目镜帽 (hat)',
    shield: '柠檬狙击靶徽 (shield)',
    weapon: '柠檬苏打长铳 (weapon)',
  },
  pudding: {
    hat: '焦糖布丁皇冠 (hat)',
    shield: '千层焦糖塔盾 (shield)',
    weapon: '布丁雕花铜锤 (weapon)',
  },
  blueberry: {
    hat: '黑巧蓝莓魔女帽 (hat)',
    shield: '黑巧魔导法典 (shield)',
    weapon: '蓝莓挞短法杖 (weapon)',
  },
  mint: {
    hat: '薄荷冰圣代发饰 (hat)',
    shield: '薄荷冰晶糖浆皿 (shield)',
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
