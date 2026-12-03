import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MATERIALS } from '../../data/materials';
import { OPERATOR_MAP } from '../../data/operators';
import { createDefaultOperatorGrowth } from '../../data/progression';
import { loadSaveData, type GameSaveData } from '../../data/saveStore';
import type { OperatorGrowthState } from '../../data/types';
import { OperatorModuleModal } from '../OperatorGrowthModals';

let storage: Map<string, string>;

beforeEach(() => {
  storage = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  });
});

afterEach(() => vi.unstubAllGlobals());

const noop = () => undefined;

function saveData(operatorId: string, growth: OperatorGrowthState): GameSaveData {
  const base = loadSaveData();
  const fullDrops = Object.fromEntries(
    MATERIALS.filter((m) => m.category === 'monster_drop').map((m) => [m.id, 10]),
  );
  return {
    ...base,
    progressionTokens: 2000,
    ownedOperators: { ...base.ownedOperators, [operatorId]: true },
    operatorGrowth: { ...base.operatorGrowth, [operatorId]: growth },
    materialInventory: {
      ...base.materialInventory,
      ...fullDrops,
      'module-block': 3,
      'module-block-refined': 3,
    },
  };
}

function render(operatorId: string, growth: OperatorGrowthState): string {
  return renderToStaticMarkup(
    createElement(OperatorModuleModal, {
      isOpen: true,
      onClose: noop,
      operator: OPERATOR_MAP[operatorId],
      growth,
      saveData: saveData(operatorId, growth),
      onApplySave: noop,
    }),
  );
}

function e2(operatorId: string, overrides: Partial<OperatorGrowthState> = {}): OperatorGrowthState {
  return { ...createDefaultOperatorGrowth(OPERATOR_MAP[operatorId]), elite: 2, level: 80, ...overrides };
}

describe('Stage 25 · 模组弹窗', () => {
  it('未激活时展示模组名、呼应对象、三阶阶梯与激活按钮', () => {
    const html = render('op-croissant', e2('op-croissant', { moduleLevel: 0 }));
    expect(html).toContain('焦糖起酥底板');
    expect(html).toContain('CRS-X');
    expect(html).toContain('先锋 · 回费守卫');
    expect(html).toContain('黄油旋风护盾');
    expect(html).toContain('酥皮护甲');
    expect(html).toContain('STAGE 1');
    expect(html).toContain('STAGE 3');
    expect(html).toContain('激活专属模组');
    // 三阶都未生效
    expect(html).not.toContain('已生效');
  });

  it('已激活时展示已生效阶与下一阶升级按钮', () => {
    const html = render('op-croissant', e2('op-croissant', { moduleLevel: 2 }));
    expect(html).toContain('已生效');
    expect(html).toContain('下一阶');
    expect(html).toContain('升级模组至 Stage 3');
    // Stage 3 的天赋呼应与护盾改写文案
    expect(html).toContain('黄油旋风护盾');
    // Stage 2 尚未触碰护盾技能，因此不该出现「已强化」
    expect(html).not.toContain('已强化');
  });

  it('Stage 3 时标记被改写的技能为「已强化」', () => {
    const html = render('op-croissant', e2('op-croissant', { moduleLevel: 3 }));
    expect(html).toContain('已强化');
    expect(html).toContain('黄油旋风护盾 · 已强化');
    // 未被动过的技能保持原样
    expect(html).toContain('焦糖冲锋号');
  });

  it('精英干员展示两条分支，并标记当前已装备的那条', () => {
    const x = render('op-sera', e2('op-sera', { moduleLevel: 3 }));
    expect(x).toContain('盐海配重锤');
    expect(x).toContain('船坞清账尺');
    expect(x).toContain('SER-X');
    expect(x).toContain('SER-Y');
    expect(x).toContain('已装备');
    expect(x).toContain('模组分支');

    const y = render('op-sera', e2('op-sera', { moduleLevel: 3, moduleId: 'mod-sera-ledger-ruler' }));
    expect(y).toContain('回潮垫铲');
  });

  it('单分支干员不渲染分支选择器', () => {
    const html = render('op-macaron', e2('op-macaron', { moduleLevel: 1 }));
    expect(html).not.toContain('模组分支');
    expect(html).toContain('酸粉校准镜');
  });

  it('未精英 2 时提示解锁条件并禁用升级', () => {
    const growth = { ...createDefaultOperatorGrowth(OPERATOR_MAP['op-pudding']), elite: 1 as const, level: 55 };
    const html = render('op-pudding', growth);
    expect(html).toContain('精英二阶');
    expect(html).toContain('需先晋升精二');
  });

  it('Stage 3 已满级时不渲染升级按钮', () => {
    const html = render('op-mint', e2('op-mint', { moduleLevel: 3 }));
    expect(html).not.toContain('升级模组至 Stage 4');
    expect(html).not.toContain('激活专属模组');
    expect(html).toContain('霜雾循环泵');
  });
});
