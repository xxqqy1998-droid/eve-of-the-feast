import { grantOperatorCopy, resolveRecruitableOperator } from './gacha';
import { getMaterial } from './materials';
import { OPERATOR_MAP } from './operators';
import type { GameSaveData } from './saveStore';
import type {
  OperatorDef,
  OperatorRarity,
  ShopCurrency,
  ShopItemDef,
  ShopMilestoneQuota,
} from './types';

const OPERATOR_SPARK_PRICES: Record<OperatorRarity, number> = {
  1: 30,
  2: 90,
  3: 180,
};

function materialItem(
  id: string,
  price: number,
  options: {
    idOverride?: string;
    currency?: ShopCurrency;
    maxPurchases?: number;
    milestoneQuotas?: ShopMilestoneQuota[];
  } = {},
): ShopItemDef {
  const material = getMaterial(id)!;
  return {
    id: options.idOverride ?? id,
    name: material.name,
    description: material.description,
    accentColor: material.accentColor,
    category: material.category === 'gift' ? 'gift' : 'material',
    currency: options.currency ?? 'progressionTokens',
    price,
    maxPurchases: options.maxPurchases,
    milestoneQuotas: options.milestoneQuotas,
    rewardMaterialId: id,
    rewardQuantity: 1,
  };
}

function operatorItem(id: string, fallbackName: string): ShopItemDef {
  const op = OPERATOR_MAP[id];
  const rarity: OperatorRarity = op?.rarity ?? 2;
  const tierLabel = rarity === 3 ? '★3 精英干员' : rarity === 2 ? '★2 中坚干员' : '★1 基础干员';
  return {
    id,
    name: op?.name ?? fallbackName,
    description: `使用溢彩晶核直接招募该${tierLabel}或提升其潜能等级。`,
    category: 'operator',
    currency: 'sparkTokens',
    price: OPERATOR_SPARK_PRICES[rarity],
    rewardOperatorId: id,
    accentColor: rarity === 3 ? '#F97316' : rarity === 2 ? '#F59E0B' : '#84CC16',
  };
}

const Q_MID_COMMON: ShopMilestoneQuota[] = [
  { addQuota: 2 },
  { requiredStageId: 'stage-1-5', stageCode: '1-5', addQuota: 3 },
  { requiredStageId: 'stage-1-10', stageCode: '1-10', addQuota: 4 },
  { requiredStageId: 'stage-2-5', stageCode: '2-5', addQuota: 4 },
  { requiredStageId: 'stage-2-10', stageCode: '2-10', addQuota: 5 },
];

const Q_MID_BADGE: ShopMilestoneQuota[] = [
  { addQuota: 1 },
  { requiredStageId: 'stage-1-5', stageCode: '1-5', addQuota: 2 },
  { requiredStageId: 'stage-1-10', stageCode: '1-10', addQuota: 3 },
  { requiredStageId: 'stage-2-5', stageCode: '2-5', addQuota: 4 },
  { requiredStageId: 'stage-2-10', stageCode: '2-10', addQuota: 4 },
];

const Q_HIGH_COMMON: ShopMilestoneQuota[] = [
  { requiredStageId: 'stage-1-10', stageCode: '1-10', addQuota: 2 },
  { requiredStageId: 'stage-2-5', stageCode: '2-5', addQuota: 3 },
  { requiredStageId: 'stage-2-10', stageCode: '2-10', addQuota: 5 },
];

const Q_HIGH_RARE: ShopMilestoneQuota[] = [
  { requiredStageId: 'stage-1-10', stageCode: '1-10', addQuota: 1 },
  { requiredStageId: 'stage-2-5', stageCode: '2-5', addQuota: 2 },
  { requiredStageId: 'stage-2-10', stageCode: '2-10', addQuota: 4 },
];

const Q_TOP_CORE: ShopMilestoneQuota[] = [
  { requiredStageId: 'stage-1-10', stageCode: '1-10', addQuota: 1 },
  { requiredStageId: 'stage-2-5', stageCode: '2-5', addQuota: 2 },
  { requiredStageId: 'stage-2-10', stageCode: '2-10', addQuota: 3 },
];

export const SHOP_ITEMS: ShopItemDef[] = [
  // 基础消耗素材与信赖礼物：与抽卡共用甜点代币，不设限购
  materialItem('exp-sweet', 25),
  materialItem('exp-sweet-deluxe', 75),
  materialItem('skill-book-basic', 35),
  materialItem('trust-gift', 40),
  materialItem('trust-gift-deluxe', 100),

  // 中阶养成素材：较高代币门槛 + 主线进度追加限购额度
  materialItem('skill-book-advanced', 110, {
    milestoneQuotas: [
      { addQuota: 2 },
      { requiredStageId: 'stage-1-5', stageCode: '1-5', addQuota: 3 },
      { requiredStageId: 'stage-1-10', stageCode: '1-10', addQuota: 4 },
      { requiredStageId: 'stage-2-5', stageCode: '2-5', addQuota: 5 },
      { requiredStageId: 'stage-2-10', stageCode: '2-10', addQuota: 6 },
    ],
  }),
  materialItem('elite-badge-1', 240, { milestoneQuotas: Q_MID_BADGE }),
  materialItem('drop-sugar-crystal', 130, { milestoneQuotas: Q_MID_COMMON }),
  materialItem('drop-caramel-plate', 130, { milestoneQuotas: Q_MID_COMMON }),
  materialItem('drop-tinplate-seal', 130, { milestoneQuotas: Q_MID_COMMON }),
  materialItem('drop-frost-shard', 180, {
    milestoneQuotas: [
      { requiredStageId: 'stage-1-5', stageCode: '1-5', addQuota: 1 },
      { requiredStageId: 'stage-1-10', stageCode: '1-10', addQuota: 3 },
      { requiredStageId: 'stage-2-5', stageCode: '2-5', addQuota: 4 },
      { requiredStageId: 'stage-2-10', stageCode: '2-10', addQuota: 5 },
    ],
  }),
  materialItem('drop-spice-core', 180, {
    milestoneQuotas: [
      { requiredStageId: 'stage-1-10', stageCode: '1-10', addQuota: 2 },
      { requiredStageId: 'stage-2-5', stageCode: '2-5', addQuota: 4 },
      { requiredStageId: 'stage-2-10', stageCode: '2-10', addQuota: 6 },
    ],
  }),

  // 高阶与顶阶养成素材：默认锁定，随 1-10 / 2-5 / 2-10 通关逐段解锁高门槛额度
  materialItem('skill-book-mastery', 320, { milestoneQuotas: Q_HIGH_COMMON }),
  materialItem('module-block', 360, {
    milestoneQuotas: [
      { requiredStageId: 'stage-1-10', stageCode: '1-10', addQuota: 2 },
      { requiredStageId: 'stage-2-5', stageCode: '2-5', addQuota: 3 },
      { requiredStageId: 'stage-2-10', stageCode: '2-10', addQuota: 4 },
    ],
  }),
  materialItem('drop-sugar-prism', 340, { milestoneQuotas: Q_HIGH_COMMON }),
  materialItem('drop-caramel-bulwark', 340, { milestoneQuotas: Q_HIGH_COMMON }),
  materialItem('drop-tinplate-valve', 340, { milestoneQuotas: Q_HIGH_COMMON }),
  materialItem('drop-spice-ember', 450, { milestoneQuotas: Q_HIGH_RARE }),
  materialItem('drop-frost-marrow', 450, { milestoneQuotas: Q_HIGH_RARE }),
  materialItem('elite-badge-2', 580, {
    idOverride: 'shop-elite-badge-2-token',
    milestoneQuotas: Q_TOP_CORE,
  }),
  materialItem('module-block-refined', 650, {
    idOverride: 'shop-module-block-refined-token',
    milestoneQuotas: Q_TOP_CORE,
  }),
  materialItem('drop-boss-core', 750, { milestoneQuotas: Q_TOP_CORE }),

  {
    id: 'shop-unlock-ticket', name: '卡池解锁券', description: '用于解锁心仪的限时主题 UP 卡池，限购 3 张。',
    category: 'ticket', currency: 'progressionTokens', price: 600, maxPurchases: 3,
    rewardQuantity: 1, accentColor: '#38BDF8',
  },

  // 溢彩晶核兑换区
  materialItem('elite-badge-2', 40, { currency: 'sparkTokens' }),
  materialItem('module-block-refined', 50, { currency: 'sparkTokens' }),
  operatorItem('op-pudding', '布丁·千层盾'),
  operatorItem('op-blueberry', '蓝莓·黑巧塔'),
  operatorItem('op-sera', '汐盐·焦浪'),
  operatorItem('op-cayenne', '绯椒·炙刃'),
  operatorItem('op-merlot', '醉酿·梅洛'),
  operatorItem('op-anise', '炙铜·茴香'),
  operatorItem('op-ginger', '蜜珀·姜花'),
  operatorItem('op-cassia', '琥珀·卡西'),
  operatorItem('op-cumin', '炽砂·库敏'),
  operatorItem('op-misha', '脆釜·米莎'),
];

export interface ShopQuotaStatus {
  hasLimit: boolean;
  maxQuota: number;
  purchased: number;
  remaining: number;
  isLocked: boolean;
  nextMilestone?: { requiredStageId: string; stageCode: string; addQuota: number };
}

export function resolveShopItemQuota(item: ShopItemDef, save: GameSaveData): ShopQuotaStatus {
  const purchased = save.shopPurchases[item.id] ?? 0;
  if (item.milestoneQuotas && item.milestoneQuotas.length > 0) {
    let maxQuota = 0;
    let nextMilestone: ShopQuotaStatus['nextMilestone'];
    for (const entry of item.milestoneQuotas) {
      const unlocked =
        !entry.requiredStageId || (save.stageProgress[entry.requiredStageId]?.clears ?? 0) > 0;
      if (unlocked) {
        maxQuota += entry.addQuota;
      } else if (!nextMilestone) {
        nextMilestone = {
          requiredStageId: entry.requiredStageId!,
          stageCode: entry.stageCode ?? entry.requiredStageId!.replace(/^stage-/, ''),
          addQuota: entry.addQuota,
        };
      }
    }
    return {
      hasLimit: true,
      maxQuota,
      purchased,
      remaining: Math.max(0, maxQuota - purchased),
      isLocked: maxQuota <= 0,
      nextMilestone,
    };
  }
  if (item.maxPurchases !== undefined) {
    return {
      hasLimit: true,
      maxQuota: item.maxPurchases,
      purchased,
      remaining: Math.max(0, item.maxPurchases - purchased),
      isLocked: false,
    };
  }
  return {
    hasLimit: false,
    maxQuota: Number.POSITIVE_INFINITY,
    purchased,
    remaining: Number.POSITIVE_INFINITY,
    isLocked: false,
  };
}

export function purchaseShopItem(save: GameSaveData, itemId: string, quantity = 1, operatorCatalog?: OperatorDef[]): {
  ok: true; nextSave: GameSaveData;
} | { ok: false; reason: string } {
  const item = SHOP_ITEMS.find(({ id }) => id === itemId);
  if (!item) return { ok: false, reason: 'Unknown shop item.' };
  if (!Number.isSafeInteger(quantity) || quantity < 1) return { ok: false, reason: 'Invalid purchase quantity.' };

  const quota = resolveShopItemQuota(item, save);
  if (quota.isLocked) {
    return { ok: false, reason: '需先推进主线关卡解锁购买额度' };
  }
  if (quota.hasLimit && quota.remaining < quantity) {
    return {
      ok: false,
      reason: item.milestoneQuotas ? '当前主线进度限购额度已用完' : 'Purchase limit exceeded.',
    };
  }
  const purchased = quota.purchased + quantity;
  const cost = item.price * quantity;
  if (!Number.isSafeInteger(cost) || save[item.currency] < cost) {
    return { ok: false, reason: 'Not enough currency.' };
  }

  const nextSave: GameSaveData = {
    ...save,
    [item.currency]: save[item.currency] - cost,
    shopPurchases: { ...save.shopPurchases, [itemId]: purchased },
  };
  const rewards = (item.rewardQuantity ?? 1) * quantity;
  if (item.category === 'ticket') {
    nextSave.gachaUnlockTickets += rewards;
  } else if (item.category === 'operator') {
    const operator = item.rewardOperatorId && resolveRecruitableOperator(item.rewardOperatorId, operatorCatalog);
    if (!operator) return { ok: false, reason: 'Operator is unavailable.' };
    grantOperatorCopy(nextSave, operator, rewards);
  } else if (item.rewardMaterialId) {
    nextSave.materialInventory = {
      ...save.materialInventory,
      [item.rewardMaterialId]: (save.materialInventory[item.rewardMaterialId] ?? 0) + rewards,
    };
  }
  return { ok: true, nextSave };
}
