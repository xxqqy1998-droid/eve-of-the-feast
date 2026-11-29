/// <reference types="node" />
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  OFFICIAL_MOTION_TEMPLATES,
  OFFICIAL_SFX_PRESETS,
  OFFICIAL_VFX_PRESETS,
} from '../../data/officialCreationKit';
import type { DessertModPackage, InstalledModEntry } from '../../data/modTypes';
import { loadSaveData } from '../../data/saveStore';
import { ModManagerPanel } from '../ModManagerPanel';
import { OperatorWorkbenchView } from '../OperatorWorkbenchView';
import { SweetWorkshopView } from '../SweetWorkshopView';

const noop = () => undefined;

function makePackage(overrides: Partial<DessertModPackage['manifest']> = {}): DessertModPackage {
  return {
    formatVersion: 1,
    manifest: {
      id: 'mod-test-pack',
      name: '测试风味扩展包',
      version: '1.2.0',
      author: '测试主厨',
      description: '用于 Stage 22 UI 单元测试的扩展包样例。',
      entryMode: 'custom_banner',
      permissionLevel: 'advanced_hooks',
      createdAt: 1,
      updatedAt: 2,
      ...overrides,
    },
    operators: [],
    rigs: [],
    banners: [],
    stages: [],
  };
}

function installedEntry(
  pkg: DessertModPackage,
  source: InstalledModEntry['source'] = 'zip',
  enabled = true,
): InstalledModEntry {
  return { pkg, enabled, installedAt: 1, source };
}

describe('OperatorWorkbenchView', () => {
  it('renders the 4-step wizard navigation and step 1 identity controls', () => {
    const html = renderToStaticMarkup(
      createElement(OperatorWorkbenchView, {
        saveData: loadSaveData(),
        onSaveModPackage: noop,
        initialStep: 1,
      }),
    );

    expect(html).toContain('向导式干员 / 骨骼 / 积木技能 / 卡池制作台');
    expect(html).toContain('1. 身份与职业');
    expect(html).toContain('2. 12骨与官方素材库');
    expect(html).toContain('3. 积木技能与天赋');
    expect(html).toContain('4. 卡池投放与校验导出');

    expect(html).toContain('干员编号（mod-op-...）');
    expect(html).toContain('稀有度');
    expect(html).toContain('职业（BaseClass）');
    expect(html).toContain('分支模板（ArchetypeDef）');
    expect(html).toContain('套用职业模板默认数值');
    expect(html).toContain('立绘上传');
    expect(html).toContain('最大生命 maxHp');
    expect(html).toContain('攻击间隔 attackInterval');
  });

  it('renders step 2 official motion / VFX / SFX presets, bone anchors and upload slots', () => {
    const html = renderToStaticMarkup(
      createElement(OperatorWorkbenchView, {
        saveData: loadSaveData(),
        onSaveModPackage: noop,
        initialStep: 2,
      }),
    );

    expect(html).toContain('12骨与官方素材库');
    for (const motion of OFFICIAL_MOTION_TEMPLATES) expect(html).toContain(motion.name);
    for (const vfx of OFFICIAL_VFX_PRESETS) expect(html).toContain(vfx.name);
    for (const sfx of OFFICIAL_SFX_PRESETS) expect(html).toContain(sfx.name);

    expect(html).toContain('试听音效');
    expect(html).toContain('节奏倍率 tempoMultiplier');
    expect(html).toContain('弹跳幅度 bounceAmplitude');
    expect(html).toContain('摆臂幅度 swingAmplitude');
    expect(html).toContain('骨骼校验通过 ✓');
    expect(html).toContain('武器锚点 X');
    expect(html).toContain('武器锚点 Y');
    expect(html).toContain('兜底切图 Fallback Cutout');
    expect(html).toContain('主手武器');
    expect(html).toContain('2×2 表情');
    expect(html).toContain('开心');
    expect(html).toContain('专注');
    expect(html).toContain('受伤');
    expect(html).toContain('眨眼');
  });

  it('renders step 3 trigger-effect block controls, formula validator feedback and compiled preview', () => {
    const html = renderToStaticMarkup(
      createElement(OperatorWorkbenchView, {
        saveData: loadSaveData(),
        onSaveModPackage: noop,
        initialStep: 3,
      }),
    );

    expect(html).toContain('积木技能编辑器（Trigger-Effect Block）');
    expect(html).toContain('技能触发方式');
    expect(html).toContain('触发类型 triggerType');
    expect(html).toContain('目标范围 target scope');
    expect(html).toContain('技力回复类型 spType');
    expect(html).toContain('最大技力 maxSp');
    expect(html).toContain('攻击倍率');
    expect(html).toContain('范围溅射半径');
    expect(html).toContain('技能期间停止阻挡（stopBlocking）');

    expect(html).toContain('高阶自定义公式');
    expect(html).toContain('可用变量：atk / def / maxHp / res / elite / level / cost');
    expect(html).toContain('公式校验通过 ✓');

    expect(html).toContain('积木天赋编辑器（HookBus Talent Block）');
    expect(html).toContain('精英解锁阶段 unlockElite');
    expect(html).toContain('HookBus 事件触发');
    expect(html).toContain('Hook 费用回复 hookCostGain');
    expect(html).toContain('编译预览');
  });

  it('renders step 4 custom banner placement, live validation and export actions', () => {
    const html = renderToStaticMarkup(
      createElement(OperatorWorkbenchView, {
        saveData: loadSaveData(),
        onSaveModPackage: noop,
        initialStep: 4,
      }),
    );

    expect(html).toContain('卡池投放方式');
    expect(html).toContain('并入常驻风味池');
    expect(html).toContain('创建专属主题 UP 池');
    expect(html).toContain('卡池 ID');
    expect(html).toContain('卡池名称');
    expect(html).toContain('卡池副标题');
    expect(html).toContain('解锁券 unlockTicketCost');
    expect(html).toContain('单抽费用 singlePullCost');
    expect(html).toContain('十连费用 tenPullCost');
    expect(html).toContain('卡池海报上传');
    expect(html).toContain('校验通过 ✓ 扩展包可以保存并启用进游戏');
    expect(html).toContain('保存并启用进游戏');
    expect(html).toContain('导出 .zip 扩展包');
    expect(html).toContain('导出 JSON 包');
  });
});

describe('ModManagerPanel', () => {
  it('renders import actions, installed mods, permission badge and validation error pills', () => {
    const advanced = makePackage();
    const invalid = makePackage({ id: 'Bad ID', name: '冲突扩展包', permissionLevel: 'standard' });
    const saveData = {
      ...loadSaveData(),
      installedMods: [installedEntry(advanced, 'zip'), installedEntry(invalid, 'directory', false)],
    };

    const html = renderToStaticMarkup(
      createElement(ModManagerPanel, { saveData, onUpdateMods: noop }),
    );

    expect(html).toContain('游戏内扩展包管理器（Mod Manager）');
    expect(html).toContain('导入 .zip 扩展包');
    expect(html).toContain('导入 Mod 目录');
    expect(html).toContain('导入 JSON 扩展包');

    expect(html).toContain('测试风味扩展包');
    expect(html).toContain('冲突扩展包');
    expect(html).toContain('v1.2.0');
    expect(html).toContain('测试主厨');
    expect(html).toContain('ZIP 扩展包');
    expect(html).toContain('目录扩展包');
    expect(html).toContain('专属 UP 池');
    expect(html).toContain('高阶脚本/公式钩子');
    expect(html).toContain('干员 ×0 · 骨骼 ×0 · 卡池 ×0 · 关卡 ×0');

    expect(html).toContain('INVALID_MANIFEST_ID');
    expect(html).toContain('[错误]');
    expect(html).toContain('ADVANCED_HOOKS_PERMISSION_NOTICE');

    expect(html).toContain('启用');
    expect(html).toContain('禁用');
    expect(html).toContain('上移');
    expect(html).toContain('下移');
    expect(html).toContain('导出 .zip');
    expect(html).toContain('删除');
  });

  it('renders the empty-state structure guide when no mods are installed', () => {
    const html = renderToStaticMarkup(
      createElement(ModManagerPanel, { saveData: loadSaveData(), onUpdateMods: noop }),
    );

    expect(html).toContain('还没有安装任何扩展包');
    expect(html).toContain('manifest.json');
    expect(html).toContain('operators/*.json');
    expect(html).toContain('rigs/*.rig.json');
    expect(html).toContain('banners/*.json');
    expect(html).toContain('stages/*.json');
    expect(html).toContain('assets/*');
  });
});

describe('SweetWorkshopView', () => {
  const renderWorkshop = (initialTab?: 'stages' | 'operator' | 'mods') =>
    renderToStaticMarkup(
      createElement(SweetWorkshopView, {
        saveData: loadSaveData(),
        onSaveCustomStage: noop,
        onDeleteCustomStage: noop,
        onPlaytestStage: noop,
        onSaveModPackage: noop,
        onUpdateMods: noop,
        onBack: noop,
        initialTab,
      }),
    );

  it('renders the shared workshop bar and all 3 tab labels in stages mode', () => {
    const html = renderWorkshop('stages');

    expect(html).toContain('返回大厅');
    expect(html).toContain('工作台 1 · 地图波次');
    expect(html).toContain('工作台 2 · 干员动骨卡池台');
    expect(html).toContain('扩展包 · Mod 管理器');
    expect(html).toContain('甜品工坊 · 关卡设计台');
  });

  it('renders the operator workbench inside the operator tab', () => {
    const html = renderWorkshop('operator');

    expect(html).toContain('工作台 1 · 地图波次');
    expect(html).toContain('工作台 2 · 干员动骨卡池台');
    expect(html).toContain('扩展包 · Mod 管理器');
    expect(html).toContain('向导式干员 / 骨骼 / 积木技能 / 卡池制作台');
    expect(html).toContain('套用职业模板默认数值');
  });

  it('renders the mod manager inside the mods tab', () => {
    const html = renderWorkshop('mods');

    expect(html).toContain('工作台 1 · 地图波次');
    expect(html).toContain('工作台 2 · 干员动骨卡池台');
    expect(html).toContain('扩展包 · Mod 管理器');
    expect(html).toContain('游戏内扩展包管理器（Mod Manager）');
    expect(html).toContain('导入 .zip 扩展包');
  });
});
