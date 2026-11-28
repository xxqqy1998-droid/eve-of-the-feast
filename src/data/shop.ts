import { grantOperatorCopy, resolveRecruitableOperator } from './gacha';
import { getMaterial } from './materials';
import type { GameSaveData } from './saveStore';
import type { OperatorDef, ShopCurrency, ShopItemDef } from './types';

function materialItem(id: string, price: number, currency: ShopCurrency = 'progressionTokens'): ShopItemDef {
  const material = getMaterial(id)!;
  return {
    id, name: material.name, description: material.description, accentColor: material.accentColor,
    category: material.category === 'gift' ? 'gift' : 'material',
    currency, price, rewardMaterialId: id, rewardQuantity: 1,
  };
}

function operatorItem(id: string, name: string): ShopItemDef {
  return {
    id, name, description: '使用满潜溢出的星辉溢彩晶核直接兑换该干员或提升其潜能。', category: 'operator',
    currency: 'sparkTokens', price: 120, rewardOperatorId: id, accentColor: '#F59E0B',
  };
}

export const SHOP_ITEMS: ShopItemDef[] = [
  materialItem('exp-sweet', 20),
  materialItem('exp-sweet-deluxe', 60),
  materialItem('skill-book-basic', 30),
  materialItem('skill-book-advanced', 75),
  materialItem('skill-book-mastery', 150),
  materialItem('elite-badge-1', 200),
  materialItem('trust-gift', 40),
  materialItem('trust-gift-deluxe', 100),
  {
    id: 'shop-unlock-ticket', name: '卡池解锁券', description: '用于解锁心仪的限时主题 UP 卡池，限购 3 张。',
    category: 'ticket', currency: 'progressionTokens', price: 600, maxPurchases: 3,
    rewardQuantity: 1, accentColor: '#38BDF8',
  },
  materialItem('elite-badge-2', 40, 'sparkTokens'),
  materialItem('module-block-refined', 50, 'sparkTokens'),
  operatorItem('op-pudding', '焦糖·布丁'),
  operatorItem('op-blueberry', '蓝莓·黑巧塔'),
  operatorItem('op-sera', '汐盐·焦浪'),
  operatorItem('op-cayenne', '绯椒·炙刃'),
];

export function purchaseShopItem(save: GameSaveData, itemId: string, quantity = 1, operatorCatalog?: OperatorDef[]): {
  ok: true; nextSave: GameSaveData;
} | { ok: false; reason: string } {
  const item = SHOP_ITEMS.find(({ id }) => id === itemId);
  if (!item) return { ok: false, reason: 'Unknown shop item.' };
  if (!Number.isSafeInteger(quantity) || quantity < 1) return { ok: false, reason: 'Invalid purchase quantity.' };

  const purchased = (save.shopPurchases[itemId] ?? 0) + quantity;
  if (item.maxPurchases !== undefined && purchased > item.maxPurchases) {
    return { ok: false, reason: 'Purchase limit exceeded.' };
  }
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
