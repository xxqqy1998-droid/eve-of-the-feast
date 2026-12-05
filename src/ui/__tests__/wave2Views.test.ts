import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ENEMIES } from '../../data/enemies';
import { DEFAULT_BANNERS } from '../../data/gacha';
import { OPERATORS, OPERATOR_MAP } from '../../data/operators';
import { CHAPTER1_STAGES } from '../../data/chapter1Stages';
import { CHAPTER1_SCRIPTS } from '../../data/chapter1Scripts';
import { loadSaveData, type GameSaveData } from '../../data/saveStore';
import { SHOP_ITEMS } from '../../data/shop';
import { ENDLESS_STAGES, STAGES } from '../../data/stages';
import {
  createEmptyStageTemplate,
  exportStageJson,
  importStageJson,
  validateStageDef,
} from '../../data/stageEditor';
import { GachaRecruitOverlay } from '../GachaRecruitOverlay';
import { GachaStageVfx } from '../GachaStageVfx';
import { RarityStarsBadge } from '../RarityStarsBadge';
import { ShopAndGachaView } from '../ShopAndGachaView';
import { StageWorkbenchView } from '../StageWorkbenchView';
import { HomeView } from '../HomeView';
import { OperatorRosterView } from '../OperatorRosterView';
import { StageSelectView } from '../StageSelectView';
import { TheaterDialogPlayer } from '../TheaterDialogPlayer';
import {
  OperatorLevelModal,
  OperatorSkillUpgradeModal,
} from '../OperatorGrowthModals';
import { WarehouseModal } from '../WarehouseModal';

const SAVE_KEY = 'dessert_defense_save_v1';
const KNOWN_ENEMY_IDS = new Set(ENEMIES.map(({ id }) => id));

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

function fundedSave(): GameSaveData {
  return { ...loadSaveData(), progressionTokens: 5000, sparkTokens: 500, gachaUnlockTickets: 2 };
}

describe('ShopAndGachaView', () => {
  it('renders the recruit tab, banners, currencies and shop catalogue without throwing', () => {
    const html = renderToStaticMarkup(
      createElement(ShopAndGachaView, { saveData: fundedSave(), onUpdateSave: noop, onBack: noop }),
    );

    expect(html).toContain('返回大厅');
    expect(html).toContain('风味招募与补给商店');
    expect(html).toContain('干员风味招募（抽卡）');
    expect(html).toContain('补给与晶核商店');
    expect(html).toContain('甜点代币');
    expect(html).toContain('卡池解锁券');
    expect(html).toContain('溢彩晶核');

    expect(html).toContain(DEFAULT_BANNERS[0].name);
    expect(html).toContain('新手特惠');
    expect(html).toContain('常驻池');
    expect(html).toContain('限时 UP');
    expect(html).toContain('已垫 ★3');
    expect(html).toContain('卡池详情与概率');
    expect(html).toContain('单抽');
    expect(html).toContain('十连招募');
    expect(html).toContain('需 1 券');
    expect(html).toContain('已开启');
    expect(html).toContain('★2 中坚');
    expect(html).toContain('★3 精英');
    expect(html).toContain('仓库背包');

    expect(html).toContain('全部商品');
    expect(html).toContain('养成素材 (代币)');
    expect(html).toContain('好感礼物');
    expect(html).toContain('晶核直兑 (溢彩晶核)');
    for (const item of SHOP_ITEMS) {
      expect(html).toContain(item.name);
    }
    expect(html).toContain('经验糖粒');
    expect(html).toContain('招募记录');
    expect(html).toContain('SUNLIT PATISSERIE');
  });

  it('renders single and ten-pull food gift box ceremonies with rarity-tiered boxes', () => {
    const singleHtml = renderToStaticMarkup(
      createElement(GachaRecruitOverlay, {
        banner: DEFAULT_BANNERS[2],
        voiceLanguage: 'zh',
        operatorCatalog: OPERATORS,
        onClose: noop,
        result: {
          spentTokens: 180,
          refundedTokens: 0,
          gainedSparkTokens: 0,
          bonusMaterials: {},
          records: [
            {
              id: 'pull-1',
              timestamp: 100,
              bannerId: DEFAULT_BANNERS[2].id,
              operatorId: 'op-sera',
              rarity: 3,
              isNew: true,
              convertedPotential: false,
              refundedTokens: 0,
              overflowSparkTokens: 0,
            },
          ],
        },
      }),
    );
    expect(singleHtml).toContain('单份风味礼盒已送达');
    expect(singleHtml).toContain('皇家金箔尊享甜品匣');
    expect(singleHtml).toContain('直达新伙伴 / ★3 礼盒');

    const tenPullHtml = renderToStaticMarkup(
      createElement(GachaRecruitOverlay, {
        banner: DEFAULT_BANNERS[0],
        voiceLanguage: 'zh',
        operatorCatalog: OPERATORS,
        onClose: noop,
        result: {
          spentTokens: 1000,
          refundedTokens: 45,
          gainedSparkTokens: 0,
          bonusMaterials: {},
          records: [
            {
              id: 'p1',
              timestamp: 1,
              bannerId: DEFAULT_BANNERS[0].id,
              operatorId: 'op-croissant',
              rarity: 1,
              isNew: false,
              convertedPotential: true,
              refundedTokens: 15,
              overflowSparkTokens: 0,
            },
            {
              id: 'p2',
              timestamp: 2,
              bannerId: DEFAULT_BANNERS[0].id,
              operatorId: 'op-strawberry',
              rarity: 2,
              isNew: true,
              convertedPotential: false,
              refundedTokens: 0,
              overflowSparkTokens: 0,
            },
          ],
        },
      }),
    );
    expect(tenPullHtml).toContain('十份风味礼盒已送达');
    expect(tenPullHtml).toContain('牛皮烘焙小食盒');
    expect(tenPullHtml).toContain('草莓奶油缎带礼盒');
    expect(tenPullHtml).not.toContain('h-[68rem]');

    const vfxR3 = renderToStaticMarkup(
      createElement(GachaStageVfx, { rarity: 3, mode: 'reveal', effectKey: 'r3' }),
    );
    expect(vfxR3).toContain('mask-image:radial-gradient');
    expect(vfxR3).toContain('170vmax');
    expect(vfxR3).toContain('<svg');
    expect(vfxR3).toContain('animate-gacha-reveal-flash');

    const vfxBurst = renderToStaticMarkup(
      createElement(GachaStageVfx, { rarity: 3, mode: 'burst', effectKey: 'b3' }),
    );
    expect(vfxBurst).toContain('animate-gacha-burst-ring');

    const star2Html = renderToStaticMarkup(createElement(RarityStarsBadge, { rarity: 2 }));
    const star3Html = renderToStaticMarkup(createElement(RarityStarsBadge, { rarity: 3 }));
    expect(star2Html).toContain('2 星稀有度');
    expect(star2Html).not.toContain('border-[#FACC15]');
    expect(star3Html).toContain('3 星稀有度');
    expect(star3Html).toContain('border-[#FACC15]');
    expect(star3Html).toContain('fill="#FFFDF9"');
  });

  it('keeps the gacha roster playable and priced for every default banner', () => {
    expect(DEFAULT_BANNERS.length).toBeGreaterThanOrEqual(4);
    expect(OPERATORS.length).toBeGreaterThan(0);
    expect(SHOP_ITEMS.length).toBeGreaterThan(0);
    for (const banner of DEFAULT_BANNERS) {
      expect(banner.singlePullCost).toBeGreaterThan(0);
      expect(banner.tenPullCost).toBeGreaterThan(banner.singlePullCost);
    }
  });
});

describe('StageWorkbenchView', () => {
  it('renders the studio workspace, brush palette, inspector tabs and validation badge', () => {
    const html = renderToStaticMarkup(
      createElement(StageWorkbenchView, {
        saveData: fundedSave(),
        onSaveCustomStage: noop,
        onDeleteCustomStage: noop,
        onPlaytestStage: noop,
        onBack: noop,
      }),
    );

    expect(html).toContain('甜品工坊 · 关卡设计台');
    expect(html).toContain('校验通过 ✓');
    expect(html).toContain('导入 / 导出 JSON');
    expect(html).toContain('保存到工坊');
    expect(html).toContain('一键实机试玩');
    expect(html).toContain('新建空白模板');

    expect(html).toContain('基础地块');
    expect(html).toContain('地形特性');
    expect(html).toContain('战场装置');
    expect(html).toContain('地面');
    expect(html).toContain('高台');
    expect(html).toContain('墙体');
    expect(html).toContain('红门出怪');
    expect(html).toContain('蓝门终点');
    expect(html).toContain('深坑');
    expect(html).toContain('禁部署地面');
    expect(html).toContain('清除特性');
    expect(html).toContain('移除装置');
    expect(html).toContain('糖霜加攻');
    expect(html).toContain('预设路障箱');

    expect(html).toContain('基本参数');
    expect(html).toContain('路线编辑');
    expect(html).toContain('波次时间轴');
    expect(html).toContain('实时校验问题');
    expect(html).toContain('战场画布');
    expect(html).toContain('地图尺寸调整');
  });
});

describe('workbench helper utilities', () => {
  it('creates a valid empty stage template and round-trips it through JSON', () => {
    const stage = createEmptyStageTemplate('custom-test', 'TEST-01');
    const validation = validateStageDef(stage, KNOWN_ENEMY_IDS);
    expect(validation.valid).toBe(true);
    expect(validation.issues).toEqual([]);

    const json = exportStageJson(stage);
    expect(json).toContain('"code": "TEST-01"');

    const imported = importStageJson(json, KNOWN_ENEMY_IDS);
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.stage.id).toBe('custom-test');
      expect(imported.stage.code).toBe('TEST-01');
      expect(imported.stage.tiles).toHaveLength(stage.rows);
      expect(imported.stage.tiles[0]).toHaveLength(stage.cols);
    }
  });

  it('rejects malformed JSON and stages referencing unknown enemies', () => {
    expect(importStageJson('{ this is not json', KNOWN_ENEMY_IDS)).toMatchObject({ ok: false });

    const stage = createEmptyStageTemplate('custom-bad', 'BAD-01');
    stage.spawns[0].enemyId = 'enemy-does-not-exist';
    const validation = validateStageDef(stage, KNOWN_ENEMY_IDS);
    expect(validation.valid).toBe(false);
    expect(validation.issues.some(({ code }) => code === 'UNKNOWN_SPAWN_ENEMY')).toBe(true);
  });

  it('flags stage metadata and dimension errors predictably', () => {
    const stage = createEmptyStageTemplate('custom-edge', 'EDGE-01');
    stage.cols = 2;
    stage.rows = 2;
    stage.tiles = [['ground', 'ground'], ['ground', 'ground']];
    const validation = validateStageDef(stage, KNOWN_ENEMY_IDS);
    expect(validation.valid).toBe(false);
    const codes = validation.issues.map(({ code }) => code);
    expect(codes).toContain('INVALID_MAP_SIZE');
    expect(codes).toContain('MISSING_SPAWN');
    expect(codes).toContain('MISSING_GOAL');
  });
});

describe('save storage fixture', () => {
  it('loads a default save with the expected economy fields', () => {
    const save = loadSaveData();
    expect(save.unlockedBannerIds).toContain('banner-starter');
    expect(typeof save.progressionTokens).toBe('number');
    expect(typeof save.gachaUnlockTickets).toBe('number');
    expect(typeof save.sparkTokens).toBe('number');
    expect(Array.isArray(save.gachaHistory)).toBe(true);
    expect(Array.isArray(save.customStages)).toBe(true);
    expect(storage.has(SAVE_KEY)).toBe(false);
  });

  it('renders HomeView, StageSelectView, and OperatorRosterView cleanly with Wave 2 save data', () => {
    const saveData = fundedSave();
    const homeHtml = renderToStaticMarkup(
      createElement(HomeView, {
        saveData,
        onGoStages: noop,
        onGoOperators: noop,
        onGoRigLab: noop,
        onGoShop: noop,
        onGoWorkbench: noop,
        onGoTheaterArchive: noop,
        onGoCombatCodex: noop,
        onChangeAssistant: noop,
        onChangeWallpaper: noop,
        onToggleMute: noop,
        onToggleBgmMute: noop,
        onToggleVoiceLanguage: noop,
        onChangeKeybindings: noop,
        onResetKeybindings: noop,
        onResetSave: noop,
      }),
    );
    expect(homeHtml).toContain('招募与商店');
    expect(homeHtml).toContain('甜品工坊');
    expect(homeHtml).toContain('仓库');

    const stagesHtml = renderToStaticMarkup(
      createElement(StageSelectView, {
        saveData,
        onBack: noop,
        onStartBattle: noop,
      }),
    );
    const firstChapterHtml = renderToStaticMarkup(createElement(StageSelectView, {
      saveData, onBack: noop, onStartBattle: noop, initialStageId: 'stage-1-1',
    }));
    const secondChapterHtml = renderToStaticMarkup(createElement(StageSelectView, {
      saveData, onBack: noop, onStartBattle: noop, initialStageId: 'stage-2-1',
    }));
    expect(stagesHtml).toContain('主线 (20)');
    expect(stagesHtml).toContain('赤焰炽邦的甜辣账单');
    expect(stagesHtml).toContain('chapter-01-caramel.webp');
    expect(stagesHtml).toContain('chapter-02-scorchspire.webp');
    expect(stagesHtml).toContain('个人试炼');
    expect(stagesHtml).not.toContain('开始作战');
    expect(firstChapterHtml).toContain('糖霜街口的封条令');
    expect(firstChapterHtml).toContain('enemy-gingerbread.webp');
    expect(firstChapterHtml).not.toContain('焦糖山脚的餐车首航');
    expect(secondChapterHtml).toContain('焦糖山脚的餐车首航');
    expect(secondChapterHtml).not.toContain('糖霜街口的封条令');

    const rosterHtml = renderToStaticMarkup(
      createElement(OperatorRosterView, {
        saveData,
        onUpdateSave: noop,
        voiceLanguage: 'zh',
        onToggleVoiceLanguage: noop,
        onBack: noop,
      }),
    );
    expect(rosterHtml).toContain('作战属性');
    expect(rosterHtml).toContain('战斗技能配置');
    expect(rosterHtml).toContain('干员专属模组');
    expect(rosterHtml).toContain('模组展示图 · 点击');
    expect(rosterHtml).toContain('背包仓库');
    expect(rosterHtml).toContain('CROISSANT · 黄油骑士团 · 传菜侍者');
    expect(rosterHtml).toContain('酥皮护甲');
    expect(rosterHtml).toContain('需精英 1 解锁');
    expect(rosterHtml).toContain('汐盐·焦浪');
    expect(rosterHtml).toContain('绯椒·炙刃');
    expect(rosterHtml).toContain('切换Q版动作');
    expect(rosterHtml).toContain('切换Q版表情');
    expect(rosterHtml).toContain('avatar.webp');

    const croissant = OPERATORS[0];
    const levelModalHtml = renderToStaticMarkup(
      createElement(OperatorLevelModal, {
        isOpen: true,
        onClose: noop,
        operator: croissant,
        growth: saveData.operatorGrowth[croissant.id],
        saveData: { ...saveData, materialInventory: { 'exp-sweet': 5, 'elite-badge-1': 1 } },
        onApplySave: noop,
      }),
    );
    expect(levelModalHtml).toContain('最大允许 (Lv.6)');
    expect(levelModalHtml).toContain('逐级 +1 级');

    const skillModalHtml = renderToStaticMarkup(
      createElement(OperatorSkillUpgradeModal, {
        isOpen: true,
        onClose: noop,
        operator: croissant,
        growth: saveData.operatorGrowth[croissant.id],
        skillIndex: 0,
        saveData: { ...saveData, materialInventory: { 'skill-book-basic': 3 } },
        onApplySave: noop,
      }),
    );
    expect(skillModalHtml).toContain('技能等级提升预览');
    expect(skillModalHtml).toContain('确认升至 Lv.2');

    const promoModalHtml = renderToStaticMarkup(
      createElement(OperatorLevelModal, {
        isOpen: true,
        onClose: noop,
        operator: croissant,
        growth: { ...saveData.operatorGrowth[croissant.id], level: 45, elite: 0 },
        saveData: { ...saveData, materialInventory: { 'elite-badge-1': 1 } },
        onApplySave: noop,
      }),
    );
    expect(promoModalHtml).toContain('精英化突破预览');
    expect(promoModalHtml).toContain('确认晋升精1');

    const warehouseHtml = renderToStaticMarkup(
      createElement(WarehouseModal, {
        isOpen: true,
        onClose: noop,
        saveData: { ...saveData, materialInventory: { 'exp-sweet': 12, 'trust-gift': 3 } },
      }),
    );
    expect(warehouseHtml).toContain('甜品屋仓库 · 物资背包');
    expect(warehouseHtml).toContain('经验糖果');
    expect(warehouseHtml).toContain('×12');
    expect(warehouseHtml).toContain('×3');

    const theaterHtml = renderToStaticMarkup(
      createElement(TheaterDialogPlayer, {
        isOpen: true,
        script: CHAPTER1_SCRIPTS[0],
        nextStageLabel: '1-2',
        onClose: noop,
        onContinueNext: noop,
      }),
    );
    expect(theaterHtml).toContain('max-w-7xl');
    expect(theaterHtml).toContain('h-[min(53vh,32rem)]');
    expect(theaterHtml).toContain('overflow-visible');
    expect(theaterHtml).not.toContain('md:w-[25rem]');
    expect(theaterHtml).toContain(CHAPTER1_SCRIPTS[0].title);

    const legacyTheaterHtml = renderToStaticMarkup(
      createElement(TheaterDialogPlayer, {
        isOpen: true,
        script: {
          ...CHAPTER1_SCRIPTS[0],
          lines: [{ ...CHAPTER1_SCRIPTS[0].lines[0], portraitId: 'croissant' }],
        },
        onClose: noop,
      }),
    );
    expect(legacyTheaterHtml).toContain('md:h-[33rem]');

    const eventCgTheaterHtml = renderToStaticMarkup(
      createElement(TheaterDialogPlayer, {
        isOpen: true,
        script: {
          ...CHAPTER1_SCRIPTS[0],
          lines: [{ ...CHAPTER1_SCRIPTS[0].lines[0], cgBackdropId: 'cg_ch1_ringpull_fireworks' }],
        },
        onClose: noop,
      }),
    );
    expect(eventCgTheaterHtml).toContain('h-[min(53vh,32rem)]');
    expect(eventCgTheaterHtml).not.toContain('data-testid="theater-event-cg"');

    const storyStage = {
      ...CHAPTER1_STAGES[0],
      id: 'stage-story-test',
      code: 'ST-01',
      name: '序幕：风味启程',
      isStoryOnly: true,
      storyScriptId: CHAPTER1_SCRIPTS[0].id,
      spawns: [],
    };
    const storySelectHtml = renderToStaticMarkup(
      createElement(StageSelectView, {
        saveData: { ...saveData, customStages: [storyStage] },
        onBack: noop,
        onStartBattle: noop,
      }),
    );
    expect(storySelectHtml).toContain('作战关卡选择');
  });
});

it('shows mastery and the equipped module consistently in Cayenne’s roster and upgrade preview', () => {
  const cayenne = OPERATOR_MAP['op-cayenne'];
  const base = fundedSave();
  const growth = {
    ...base.operatorGrowth[cayenne.id],
    elite: 2 as const,
    skillLevels: [1, 1, 7],
    masteries: [0, 0, 3],
    moduleLevel: 3,
    moduleId: 'mod-cayenne-tasting-chopsticks',
  };
  const saveData = {
    ...base,
    ownedOperators: { ...base.ownedOperators, [cayenne.id]: true },
    operatorGrowth: { ...base.operatorGrowth, [cayenne.id]: growth },
  };
  const roster = renderToStaticMarkup(createElement(OperatorRosterView, {
    saveData, operatorCatalog: [cayenne], voiceLanguage: 'zh', onToggleVoiceLanguage: noop, onBack: noop,
  }));
  const upgrade = renderToStaticMarkup(createElement(OperatorSkillUpgradeModal, {
    isOpen: true, onClose: noop, operator: cayenne, growth, skillIndex: 2, saveData, onApplySave: noop,
  }));

  for (const panel of [roster, upgrade]) {
    expect(panel).toContain('18 秒内扩大前方攻击范围，攻击力 +102%，每次最多攻击 4 个不同目标');
    expect(panel).not.toContain('攻击力 +75%');
    expect(panel).not.toContain('{{');
  }
  expect(roster).toContain('14/33 SP');
  expect(upgrade).toContain('202%');
});

describe('Stage 21 endless annihilation UI', () => {
  it('renders the endless tab, AN stage options, resource focus labels and reward tier preview', () => {
    const saveData: GameSaveData = {
      ...fundedSave(),
      annihilationRecords: {
        [ENDLESS_STAGES[0].id]: { bestKills: 42, bestWave: 3, runs: 5, clears: 0 },
      },
    };

    const html = renderToStaticMarkup(
      createElement(StageSelectView, {
        saveData,
        onBack: noop,
        onStartBattle: noop,
        initialCategory: 'endless',
      }),
    );

    expect(html).toContain(`无尽剿灭 (${ENDLESS_STAGES.length})`);
    for (const stage of ENDLESS_STAGES) {
      expect(html).toContain(stage.code);
      expect(html).toContain(stage.name);
    }

    expect(html).toContain('甜点代币');
    expect(html).toContain('经验糖果');
    expect(html).toContain('技能书');
    expect(html).toContain('模组方块');

    expect(html).toContain('无尽剿灭规则与击杀赏格阶梯');
    expect(html).toContain('多波次极限 · 共 6 波');
    expect(html).toContain('蓝门失守或全波次守住后，严格按真实击杀数结算最高达成档位（漏怪不计）');
    expect(html).toContain('最高 42 杀 · 第 3 波');
    expect(html).toContain('最佳纪录：42 杀 / 第 3 波');
    expect(html).toContain('部署上限 10');

    const firstTier = ENDLESS_STAGES[0].annihilationRule!.killRewardTiers[0];
    expect(html).toContain(`≥ ${firstTier.minKills} 杀`);
    expect(html).toContain(firstTier.label);
    expect(html).toContain(`+${firstTier.tokens} 代币`);
    expect(html).toContain(`开始剿灭作战 · ${ENDLESS_STAGES[0].code}`);
  });

  it('renders HomeView with annihilation records and excludes endless stages from the campaign star cap', () => {
    const starStages = STAGES.filter((stage) => stage.stageKind !== 'endless');
    const stageProgress = Object.fromEntries(
      STAGES.map((stage) => [stage.id, { stars: 3, clears: 1 }]),
    );
    const annihilationRecords = Object.fromEntries(
      ENDLESS_STAGES.map((stage) => [
        stage.id,
        { bestKills: 50, bestWave: 5, runs: 2, clears: 0 },
      ]),
    );
    const saveData: GameSaveData = {
      ...fundedSave(),
      stageProgress,
      annihilationRecords,
    };

    const html = renderToStaticMarkup(
      createElement(HomeView, {
        saveData,
        onGoStages: noop,
        onGoOperators: noop,
        onGoRigLab: noop,
        onGoShop: noop,
        onGoWorkbench: noop,
        onGoTheaterArchive: noop,
        onGoCombatCodex: noop,
        onChangeAssistant: noop,
        onChangeWallpaper: noop,
        onToggleMute: noop,
        onToggleBgmMute: noop,
        onToggleVoiceLanguage: noop,
        onChangeKeybindings: noop,
        onResetKeybindings: noop,
        onResetSave: noop,
      }),
    );

    expect(html).toContain('战区进度：');
    expect(html).toContain(
      `战区进度：${starStages.length}/${starStages.length} 关已破`,
    );
    expect(html).toContain('完成度 100%');
    expect(html).toContain(
      `已开放 ${STAGES.length} 张战役、试炼与剿灭地图 · 内置沙盒调试盒`,
    );
    expect(starStages.length * 3).toBe((STAGES.length - ENDLESS_STAGES.length) * 3);
  });
});
