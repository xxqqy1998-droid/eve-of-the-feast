import type {
  BattlefieldDeviceDef,
  EnemyRoute,
  StageChallengeModifier,
  StageDef,
  StageDropItem,
  TerrainTraitPlacement,
  TileType,
} from './types';

/**
 * 第一章主线关卡（1-1 ~ 1-10）——重设计版。
 *
 * 设计说明见 `docs/stages/chapter1-redesign.md`：
 * - 每关使用不同尺寸与地形骨架，取代原先 10 关共用 10×6 的做法；
 * - 路线、波次、装置与地形特性围绕该关的「唯一教学点」组织；
 * - 保留已发行的关卡 ID、剧情锚点、主线顺序与奖励，1-5 与 1-10 仍是两个 Boss 关。
 */

const TILE_GLYPHS: Record<string, TileType | undefined> = {
  '#': 'wall',
  G: 'ground',
  H: 'high',
  X: 'no_deploy_ground',
  P: 'pit',
  S: 'spawn',
  B: 'goal',
};

// 一行一个字符，从左上角开始；行长必须与 cols 一致。
function decodeTiles(rows: readonly string[]): TileType[][] {
  return rows.map((row, y) => Array.from(row, (glyph, x) => {
    const tile = TILE_GLYPHS[glyph];
    if (!tile) throw new Error(`Unknown stage tile glyph "${glyph}" at ${x},${y}`);
    return tile;
  }));
}

/* ========================================================================== *
 * 旧试炼关仍在使用的模板工具（主线已全部改为逐关手绘地图）
 * ========================================================================== */

type GridTemplate = 'standard' | 'bend' | 'pit' | 'split';

function buildTiles(template: GridTemplate): TileType[][] {
  switch (template) {
    case 'bend':
      return [
        ['wall', 'high', 'high', 'high', 'high', 'high', 'high', 'high', 'wall', 'wall'],
        ['spawn', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'goal'],
        ['wall', 'high', 'ground', 'high', 'high', 'high', 'high', 'high', 'wall', 'wall'],
        ['wall', 'high', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'goal'],
        ['wall', 'high', 'high', 'high', 'high', 'high', 'high', 'high', 'wall', 'wall'],
        ['wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall'],
      ];
    case 'pit':
      return [
        ['wall', 'high', 'high', 'high', 'high', 'high', 'high', 'high', 'wall', 'wall'],
        ['spawn', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'goal'],
        ['wall', 'high', 'high', 'pit', 'high', 'high', 'pit', 'high', 'wall', 'wall'],
        ['spawn', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'goal'],
        ['wall', 'high', 'pit', 'high', 'high', 'pit', 'high', 'high', 'wall', 'wall'],
        ['wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall'],
      ];
    case 'split':
      return [
        ['wall', 'high', 'high', 'high', 'high', 'high', 'high', 'high', 'wall', 'wall'],
        ['spawn', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'goal'],
        ['wall', 'high', 'high', 'ground', 'high', 'high', 'ground', 'high', 'wall', 'wall'],
        ['spawn', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'goal'],
        ['wall', 'high', 'ground', 'high', 'high', 'high', 'ground', 'high', 'wall', 'wall'],
        ['wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall'],
      ];
    case 'standard':
    default:
      return [
        ['wall', 'high', 'high', 'high', 'high', 'high', 'high', 'high', 'wall', 'wall'],
        ['spawn', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'goal'],
        ['wall', 'high', 'high', 'ground', 'high', 'high', 'high', 'ground', 'wall', 'wall'],
        ['spawn', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'goal'],
        ['wall', 'high', 'ground', 'high', 'high', 'high', 'high', 'high', 'wall', 'wall'],
        ['wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall'],
      ];
  }
}

function standardRoutes(): EnemyRoute[] {
  return [
    {
      id: 'route-north',
      label: '北侧糖霜大道',
      isAirRoute: false,
      waypoints: [
        { x: 0, y: 1 },
        { x: 9, y: 1 },
      ],
    },
    {
      id: 'route-south',
      label: '南侧奶油小巷',
      isAirRoute: false,
      waypoints: [
        { x: 0, y: 3 },
        { x: 9, y: 3 },
      ],
    },
  ];
}

/* ========================================================================== *
 * 奖励表（与旧版保持一致，不改动掉落经济）
 * ========================================================================== */

function drop(materialId: string, chance: number, minCount: number, maxCount: number): StageDropItem {
  return { materialId, chance, minCount, maxCount };
}

const REWARD_DROPS_RANK1: StageDropItem[] = [
  drop('exp-sweet', 0.3, 1, 1),
  drop('trust-gift', 0.25, 1, 1),
];

const REWARD_DROPS_RANK2: StageDropItem[] = [
  drop('exp-sweet-deluxe', 0.2, 1, 1),
  drop('skill-book-advanced', 0.12, 1, 1),
  drop('elite-badge-1', 0.08, 1, 1),
];

const REWARD_DROPS_RANK3: StageDropItem[] = [
  drop('skill-book-mastery', 0.1, 1, 1),
  drop('module-block', 0.06, 1, 1),
  drop('elite-badge-1', 0.08, 1, 1),
];

const FIRST_CLEAR_INTRO: StageDef['firstClearRewards'] = {
  tokens: 160,
  materials: { 'exp-sweet': 4, 'skill-book-basic': 2 },
};

/* ========================================================================== *
 * 装置
 * ========================================================================== */

const GRAMOPHONE_DEVICE: BattlefieldDeviceDef = {
  id: 'dev-ch1-gramophone',
  type: 'gramophone',
  name: '运河旧留声机',
  description: '干员站上相邻格持续充能即可接管；转友军后每 1.8 秒向周围最靠前的敌人发射法术音波。',
  gridX: 8,
  gridY: 1,
  radius: 2.8,
  power: 380,
};

const OPEN_CAN_DEVICE: BattlefieldDeviceDef = {
  id: 'dev-ch1-industrial-opener',
  type: 'candy_bomb',
  name: '工业开罐器',
  description: '消耗 3 点甜点费用引爆，对半径 1.9 内敌人造成 1100 点真实伤害并震晕 3 秒。',
  gridX: 6,
  gridY: 3,
  triggerCost: 3,
  radius: 1.9,
  power: 1100,
  cooldown: 3,
};

const THERMAL_OPENER_DEVICE: BattlefieldDeviceDef = {
  id: 'dev-ch1-thermal-opener',
  type: 'candy_bomb',
  name: '热熔开罐器',
  description: '消耗 4 点甜点费用引爆，对半径 2 格内的敌人造成 1400 点真实伤害。可被眩晕的敌人会停顿 4 秒。',
  gridX: 7,
  gridY: 1,
  triggerCost: 4,
  radius: 2,
  power: 1400,
  cooldown: 4,
};

const CARGO_CRATE_A: BattlefieldDeviceDef = {
  id: 'dev-ch1-cargo-a',
  type: 'preset_crate',
  name: '焦糖重型货箱',
  description: '封站时留下的商队货柜，把北站台切断，逼敌人绕进货场通道。',
  gridX: 4,
  gridY: 1,
};

const CARGO_CRATE_B: BattlefieldDeviceDef = {
  id: 'dev-ch1-cargo-b',
  type: 'preset_crate',
  name: '焦糖重型货箱',
  description: '第二只货柜，与第一只一起把北站台切成三段。',
  gridX: 8,
  gridY: 1,
};

const SUPPLY_STATION_DEVICE: BattlefieldDeviceDef = {
  id: 'dev-ch1-supply',
  type: 'supply_station',
  name: '甜点补给台',
  description: '持续为周围干员回复生命与技力，也可花 4 费手动应急补给。',
  gridX: 7,
  gridY: 4,
  triggerCost: 4,
  radius: 1.6,
  power: 4,
  cooldown: 10,
};

/* ========================================================================== *
 * 地形特性
 * ========================================================================== */

const MARKET_BURN_TRAITS: TerrainTraitPlacement[] = [
  { x: 3, y: 1, trait: 'burn_caramel' },
  { x: 10, y: 1, trait: 'burn_caramel' },
  { x: 4, y: 3, trait: 'burn_caramel' },
  { x: 9, y: 3, trait: 'burn_caramel' },
];

const CARAVAN_HASTE_TRAITS: TerrainTraitPlacement[] = [
  { x: 2, y: 4, trait: 'haste_belt' },
  { x: 3, y: 4, trait: 'haste_belt' },
];

const OUTPOST_TAUNT_TRAITS: TerrainTraitPlacement[] = [
  { x: 2, y: 2, trait: 'taunt_up' },
];

const FINALE_TRAITS: TerrainTraitPlacement[] = [
  { x: 2, y: 3, trait: 'atk_icing' },
  { x: 6, y: 3, trait: 'atk_icing' },
  { x: 11, y: 1, trait: 'burn_caramel' },
  { x: 12, y: 1, trait: 'burn_caramel' },
  { x: 6, y: 8, trait: 'heal_cream' },
  { x: 10, y: 8, trait: 'heal_cream' },
];

/* ========================================================================== *
 * 主线关卡
 * ========================================================================== */

export const CHAPTER1_STAGES: StageDef[] = [
  {
    id: 'stage-1-1',
    code: '1-1',
    name: '糖霜街口的封条令',
    subtitle: '第一章 · 开篇日常炸场',
    description:
      '午餐肉与饼干罐先锋队举着《ISO 圣典》封条堵在甜品屋门口。一条 S 形主街，一处能同时看到两段路面的拐角高台——先把地面站住，再把高台架起来。',
    chapter: 1,
    stageKind: 'main',
    recommendedLevel: 'Lv.1-10',
    beforeScriptId: 'ch1-1-1-before',
    afterScriptId: 'ch1-1-1-after',
    firstClearRewards: FIRST_CLEAR_INTRO,
    repeatRewards: { tokens: 45, drops: REWARD_DROPS_RANK1 },
    challengeRule: {
      title: '封条令加急',
      description: '封条贴得更紧：饼干罐卒的脚步与血量小幅提升，别让它们摸到门牌。',
      enemyHpMultiplier: 1.08,
      enemyMoveSpeedMultiplier: 1.05,
    },
    cols: 9,
    rows: 5,
    initialCost: 14,
    maxCost: 99,
    initialLife: 5,
    deploymentLimit: 8,
    tiles: decodeTiles([
      '#HH#H####',
      'SGGGG#HH#',
      '####GGGGB',
      '###H#####',
      '#########',
    ]),
    routes: [
      {
        id: 'route-main',
        label: '糖霜主街',
        isAirRoute: false,
        waypoints: [{ x: 0, y: 1 }, { x: 4, y: 1 }, { x: 8, y: 2 }],
        // 先在街口绕一步再拐进后巷：让玩家在 (2,1) 与 (4,1) 之间做「早打还是放过来」的选择
        checkpoints: [
          { x: 0, y: 1 },
          { x: 2, y: 1 },
          { x: 4, y: 1 },
          { x: 4, y: 2 },
          { x: 6, y: 2 },
          { x: 8, y: 2 },
        ],
      },
    ],
    spawns: [
      { id: 'ch1-1-1-w1', enemyId: 'enemy-can-biscuit', routeId: 'route-main', startTime: 2, count: 2, interval: 7 },
      { id: 'ch1-1-1-w2', enemyId: 'enemy-gingerbread', routeId: 'route-main', startTime: 16, count: 2, interval: 6 },
      { id: 'ch1-1-1-w3', enemyId: 'enemy-can-biscuit', routeId: 'route-main', startTime: 28, count: 3, interval: 5 },
      { id: 'ch1-1-1-w4', enemyId: 'enemy-gingerbread', routeId: 'route-main', startTime: 40, count: 2, interval: 6 },
    ],
  },
  {
    id: 'stage-1-2',
    code: '1-2',
    name: '奶油巷晨间抢修',
    subtitle: '第一章 · 双路合流',
    description:
      '清晨的奶油巷被堵得水泄不通。南北两条巷子在右侧收束成一点，中间那四块高台能同时照看两条路——但只能站四个干员。',
    chapter: 1,
    stageKind: 'main',
    recommendedLevel: 'Lv.5-15',
    beforeScriptId: 'ch1-1-2-before',
    afterScriptId: 'ch1-1-2-after',
    firstClearRewards: {
      tokens: 170,
      materials: { 'exp-sweet': 5, 'skill-book-basic': 2, 'trust-gift': 1 },
    },
    repeatRewards: { tokens: 50, drops: REWARD_DROPS_RANK1 },
    challengeRule: {
      title: '晨间客流高峰',
      description: '甜点香气引来的客人更多，他们的攻势更加凶猛。',
      enemyAtkMultiplier: 1.1,
    },
    cols: 10,
    rows: 7,
    initialCost: 14,
    maxCost: 99,
    initialLife: 5,
    deploymentLimit: 8,
    tiles: decodeTiles([
      '#HH###HH##',
      'SGGGGGGG##',
      '##HH#HHG##',
      '##GGGGGGB#',
      '##HH#HHG##',
      'SGGGGGGG##',
      '##########',
    ]),
    routes: [
      {
        id: 'route-north-alley',
        label: '北侧奶油巷',
        isAirRoute: false,
        waypoints: [{ x: 0, y: 1 }, { x: 7, y: 1 }, { x: 7, y: 3 }, { x: 8, y: 3 }],
        // 北巷先走到中段高台下方，再折进合流口——给 (5,1)(6,1) 留出拦截窗口
        checkpoints: [
          { x: 0, y: 1 },
          { x: 4, y: 1 },
          { x: 7, y: 1 },
          { x: 7, y: 2 },
          { x: 7, y: 3 },
          { x: 8, y: 3 },
        ],
      },
      {
        id: 'route-south-alley',
        label: '南侧糖霜巷',
        isAirRoute: false,
        waypoints: [{ x: 0, y: 5 }, { x: 7, y: 5 }, { x: 7, y: 3 }, { x: 8, y: 3 }],
        checkpoints: [
          { x: 0, y: 5 },
          { x: 4, y: 5 },
          { x: 7, y: 5 },
          { x: 7, y: 4 },
          { x: 7, y: 3 },
          { x: 8, y: 3 },
        ],
      },
    ],
    spawns: [
      { id: 'ch1-1-2-w1', enemyId: 'enemy-can-biscuit', routeId: 'route-north-alley', startTime: 2, count: 2, interval: 6 },
      { id: 'ch1-1-2-w2', enemyId: 'enemy-gingerbread', routeId: 'route-south-alley', startTime: 10, count: 2, interval: 6 },
      { id: 'ch1-1-2-w3', enemyId: 'enemy-caster', routeId: 'route-north-alley', startTime: 20, count: 1, interval: 1 },
      { id: 'ch1-1-2-w4', enemyId: 'enemy-can-biscuit', routeId: 'route-south-alley', startTime: 28, count: 3, interval: 5 },
      { id: 'ch1-1-2-w5', enemyId: 'enemy-gingerbread', routeId: 'route-north-alley', startTime: 38, count: 2, interval: 6 },
    ],
  },
  {
    id: 'stage-1-3',
    code: '1-3',
    name: '运河闸门初遇',
    subtitle: '第一章 · 汐盐登场',
    description:
      '商盟运河被罐头军团封锁，驳船只能从一格格闸门里挤过去。沙丁鱼列队罐一次占满两格阻挡，而溢流道没有任何高台掩护。',
    chapter: 1,
    stageKind: 'main',
    recommendedLevel: 'Lv.10-20',
    beforeScriptId: 'ch1-1-3-before',
    afterScriptId: 'ch1-1-3-after',
    firstClearRewards: {
      tokens: 190,
      unlocksOperatorId: 'op-sera',
      materials: { 'exp-sweet': 5, 'skill-book-basic': 3, 'elite-badge-1': 1 },
    },
    repeatRewards: { tokens: 55, drops: REWARD_DROPS_RANK1 },
    challengeRule: {
      title: '闸门压力告急',
      description: '沙丁鱼列队罐挤得更快，别让它们把闸门挤垮。',
      enemyMoveSpeedMultiplier: 1.05,
      enemyHpMultiplier: 1.05,
    },
    cols: 11,
    rows: 6,
    initialCost: 15,
    maxCost: 99,
    initialLife: 5,
    deploymentLimit: 7,
    tiles: decodeTiles([
      '#####S#####',
      '#HH##G##HH#',
      '#HH##G##HH#',
      '#HHGGGGGGGB',
      'SGGG###HHH#',
      '###########',
    ]),
    routes: [
      {
        id: 'route-lock',
        label: '运河主闸',
        isAirRoute: false,
        waypoints: [{ x: 5, y: 0 }, { x: 5, y: 3 }, { x: 10, y: 3 }],
        // 竖井中段 (5,1)(5,2) 是唯一能站人的地面卡位，检查点把它们暴露出来
        checkpoints: [
          { x: 5, y: 0 },
          { x: 5, y: 1 },
          { x: 5, y: 3 },
          { x: 8, y: 3 },
          { x: 10, y: 3 },
        ],
      },
      {
        id: 'route-overflow',
        label: '驳船溢流道',
        isAirRoute: false,
        waypoints: [{ x: 0, y: 4 }, { x: 3, y: 4 }, { x: 3, y: 3 }, { x: 10, y: 3 }],
        checkpoints: [
          { x: 0, y: 4 },
          { x: 2, y: 4 },
          { x: 3, y: 4 },
          { x: 3, y: 3 },
          { x: 7, y: 3 },
          { x: 10, y: 3 },
        ],
      },
    ],
    initialDevices: [GRAMOPHONE_DEVICE],
    spawns: [
      { id: 'ch1-1-3-w1', enemyId: 'enemy-can-biscuit', routeId: 'route-lock', startTime: 2, count: 3, interval: 5 },
      { id: 'ch1-1-3-w2', enemyId: 'enemy-can-sardine', routeId: 'route-lock', startTime: 12, count: 1, interval: 1 },
      { id: 'ch1-1-3-w3', enemyId: 'enemy-can-hotpot', routeId: 'route-overflow', startTime: 20, count: 2, interval: 6 },
      { id: 'ch1-1-3-w4', enemyId: 'enemy-caster', routeId: 'route-overflow', startTime: 30, count: 2, interval: 6 },
      { id: 'ch1-1-3-w5', enemyId: 'enemy-can-sardine', routeId: 'route-lock', startTime: 38, count: 2, interval: 7 },
    ],
  },
  {
    id: 'stage-1-4',
    code: '1-4',
    name: '深海黑盐号残骸',
    subtitle: '第一章 · 颠勺与坑洞',
    description:
      '运盐驳船被一炮掀翻，焦糖深渊在车道上撕开六个口子。汐盐能站上高台朝下把人铲进坑里——这一关，坑洞才是主力输出。',
    chapter: 1,
    stageKind: 'main',
    recommendedLevel: 'Lv.15-25',
    beforeScriptId: 'ch1-1-4-before',
    afterScriptId: 'ch1-1-4-after',
    firstClearRewards: {
      tokens: 200,
      materials: { 'exp-sweet': 6, 'skill-book-basic': 2, 'elite-badge-1': 1 },
    },
    repeatRewards: { tokens: 60, drops: REWARD_DROPS_RANK2 },
    challengeRule: {
      title: '残骸下的暗流',
      description: '坑洞边缘湿滑，可同时上阵的干员数量受限。',
      deploymentLimitOverride: 6,
      enemyDefMultiplier: 1.1,
    },
    cols: 12,
    rows: 7,
    initialCost: 16,
    maxCost: 99,
    initialLife: 5,
    deploymentLimit: 7,
    tiles: decodeTiles([
      '#HHH#HHH#HH#',
      '#HH#HH#HH#H#',
      '##HH#HH#HH##',
      'SGGGGGGGGGGB',
      '##PP##PP##PP',
      '#HH#HH#HH#H#',
      '#HH#HH#HH#H#',
    ]),
    routes: [
      {
        id: 'route-wreck',
        label: '残骸车道',
        isAirRoute: false,
        waypoints: [{ x: 0, y: 3 }, { x: 11, y: 3 }],
        // 车道单行，但沿线设四个检查点，让「哪一段留给汐盐铲、哪一段硬接」成为明确选择
        checkpoints: [
          { x: 0, y: 3 },
          { x: 3, y: 3 },
          { x: 6, y: 3 },
          { x: 9, y: 3 },
          { x: 11, y: 3 },
        ],
      },
    ],
    initialDevices: [OPEN_CAN_DEVICE],
    spawns: [
      { id: 'ch1-1-4-w1', enemyId: 'enemy-marshmallow-puff', routeId: 'route-wreck', startTime: 2, count: 4, interval: 3.5 },
      { id: 'ch1-1-4-w2', enemyId: 'enemy-can-biscuit', routeId: 'route-wreck', startTime: 14, count: 3, interval: 4 },
      { id: 'ch1-1-4-w3', enemyId: 'enemy-can-sardine', routeId: 'route-wreck', startTime: 24, count: 2, interval: 7 },
      { id: 'ch1-1-4-w4', enemyId: 'enemy-can-hotpot', routeId: 'route-wreck', startTime: 34, count: 2, interval: 6 },
      { id: 'ch1-1-4-w5', enemyId: 'enemy-marshmallow-puff', routeId: 'route-wreck', startTime: 42, count: 3, interval: 4 },
    ],
  },
  {
    id: 'stage-1-5',
    code: '1-5',
    name: '中转站红线：拉环登场',
    subtitle: '第一章 · 货站拦截战',
    description:
      '混乱爆破副官「拉环」吹着口哨在中转站晃悠。两只货柜把北站台切成三段，敌人被迫绕进货场——而他正等着看你怎么接这一手。',
    chapter: 1,
    stageKind: 'main',
    recommendedLevel: 'Lv.20-35',
    isBossStage: true,
    beforeScriptId: 'ch1-1-5-before',
    afterScriptId: 'ch1-1-5-after',
    firstClearRewards: {
      tokens: 300,
      unlockTickets: 1,
      materials: { 'elite-badge-1': 2, 'skill-book-advanced': 2, 'module-block': 1 },
    },
    repeatRewards: { tokens: 90, drops: REWARD_DROPS_RANK2 },
    challengeRule: {
      title: '红线封锁',
      description: '拉环的爆弹雨来得更勤，罐头军团也更耐打、攻击更强；南站台会多出两名罐头先锋。',
      enemyHpMultiplier: 1.12,
      enemyAtkMultiplier: 1.08,
      enemySkillCooldownMultiplier: 0.75,
      extraSpawns: [
        { id: 'ch1-1-5-w-extra', enemyId: 'enemy-can-biscuit', routeId: 'route-south-platform', startTime: 12, count: 2, interval: 5 },
      ],
    },
    cols: 12,
    rows: 8,
    initialCost: 18,
    maxCost: 99,
    initialLife: 6,
    deploymentLimit: 7,
    useDynamicPathfinding: true,
    // 玩家手里的两块路障是本关的教学重点：可以把货场通道再切一刀，逼敌人多绕一个来回
    initialCrateStock: 2,
    crateCost: 4,
    tiles: decodeTiles([
      '#HH##HH##HH#',
      'SGGGGGGGGGGB',
      '##GGGGGGGG##',
      '##GGGGGGGG##',
      'SGGGGGGGGGGB',
      '#HH##HH##HH#',
      '#HH##HH##HH#',
      '############',
    ]),
    routes: [
      {
        id: 'route-north-platform',
        label: '北站台',
        isAirRoute: false,
        waypoints: [{ x: 0, y: 1 }, { x: 11, y: 1 }],
        // 两只货柜把北站台切成三段，北线只能从 (3,1) 拐进货场通道，再爬回 (10,1) 后的站台末端
        checkpoints: [
          { x: 0, y: 1 },
          { x: 3, y: 1 },
          { x: 6, y: 2 },
          { x: 9, y: 2 },
          { x: 10, y: 1 },
          { x: 11, y: 1 },
        ],
      },
      {
        id: 'route-south-platform',
        label: '南站台',
        isAirRoute: false,
        waypoints: [{ x: 0, y: 4 }, { x: 11, y: 4 }],
        checkpoints: [
          { x: 0, y: 4 },
          { x: 4, y: 4 },
          { x: 8, y: 4 },
          { x: 11, y: 4 },
        ],
      },
    ],
    initialDevices: [CARGO_CRATE_A, CARGO_CRATE_B],
    spawns: [
      { id: 'ch1-1-5-w1', enemyId: 'enemy-can-biscuit', routeId: 'route-north-platform', startTime: 2, count: 2, interval: 5 },
      { id: 'ch1-1-5-w2', enemyId: 'enemy-can-sardine', routeId: 'route-north-platform', startTime: 6, count: 1, interval: 1 },
      { id: 'ch1-1-5-w3', enemyId: 'enemy-caster', routeId: 'route-south-platform', startTime: 14, count: 1, interval: 1 },
      { id: 'ch1-1-5-w4', enemyId: 'enemy-can-surstromming', routeId: 'route-south-platform', startTime: 20, count: 1, interval: 1 },
      { id: 'ch1-1-5-w5', enemyId: 'enemy-can-sardine', routeId: 'route-north-platform', startTime: 26, count: 1, interval: 1 },
      { id: 'ch1-1-5-boss', enemyId: 'enemy-boss-ringpull', routeId: 'route-north-platform', startTime: 30, count: 1, interval: 1 },
      { id: 'ch1-1-5-w6', enemyId: 'enemy-can-biscuit', routeId: 'route-south-platform', startTime: 34, count: 3, interval: 4 },
    ],
  },
  {
    id: 'stage-1-6',
    code: '1-6',
    name: '焦糖界碑集市',
    subtitle: '第一章 · 高速怪群',
    description:
      '界碑集市的两条长街被焦糖烤得滚烫，胀气鲱鱼警戒罐免疫减速，顶着绿雾横冲直撞。利用中段高台照看两街，再把地面防线布在焦糖格旁。',
    chapter: 1,
    stageKind: 'main',
    recommendedLevel: 'Lv.25-40',
    beforeScriptId: 'ch1-1-6-before',
    afterScriptId: 'ch1-1-6-after',
    firstClearRewards: {
      tokens: 215,
      materials: { 'exp-sweet-deluxe': 2, 'skill-book-advanced': 2, 'trust-gift': 1 },
    },
    repeatRewards: { tokens: 65, drops: REWARD_DROPS_RANK2 },
    challengeRule: {
      title: '集市追缉',
      description: '鲱鱼罐们跑得更快，焦糖街面也烤得更加焦灼。',
      enemyMoveSpeedMultiplier: 1.08,
    },
    cols: 14,
    rows: 5,
    initialCost: 16,
    maxCost: 99,
    initialLife: 5,
    deploymentLimit: 7,
    tiles: decodeTiles([
      '##HH####HH####',
      'SGGGGGGGGGGGGB',
      '#HH#GHH#GHH###',
      'SGGGGGGGGGGGGB',
      '###HH####HH###',
    ]),
    routes: [
      {
        id: 'route-market-north',
        label: '集市长街北段',
        isAirRoute: false,
        waypoints: [{ x: 0, y: 1 }, { x: 13, y: 1 }],
        // 北段人流在 x4 下沉、穿半条南街、再从 x8 爬回北段——一条 Z 形长路
        checkpoints: [
          { x: 0, y: 1 },
          { x: 4, y: 1 },
          { x: 4, y: 3 },
          { x: 8, y: 3 },
          { x: 8, y: 1 },
          { x: 13, y: 1 },
        ],
      },
      {
        id: 'route-market-south',
        label: '集市长街南段',
        isAirRoute: false,
        waypoints: [{ x: 0, y: 3 }, { x: 13, y: 3 }],
        checkpoints: [
          { x: 0, y: 3 },
          { x: 3, y: 3 },
          { x: 9, y: 3 },
          { x: 13, y: 3 },
        ],
      },
    ],
    terrainTraits: MARKET_BURN_TRAITS,
    spawns: [
      { id: 'ch1-1-6-w1', enemyId: 'enemy-can-surstromming', routeId: 'route-market-north', startTime: 2, count: 3, interval: 3.5 },
      { id: 'ch1-1-6-w2', enemyId: 'enemy-can-biscuit', routeId: 'route-market-south', startTime: 10, count: 3, interval: 5 },
      { id: 'ch1-1-6-w3', enemyId: 'enemy-can-surstromming', routeId: 'route-market-south', startTime: 18, count: 2, interval: 5 },
      { id: 'ch1-1-6-w4', enemyId: 'enemy-caster', routeId: 'route-market-north', startTime: 26, count: 2, interval: 5 },
      { id: 'ch1-1-6-w5', enemyId: 'enemy-knight', routeId: 'route-market-south', startTime: 34, count: 1, interval: 1 },
      { id: 'ch1-1-6-w6', enemyId: 'enemy-can-surstromming', routeId: 'route-market-north', startTime: 42, count: 2, interval: 5 },
    ],
  },
  {
    id: 'stage-1-7',
    code: '1-7',
    name: '辣蜜与焦糖的交锋',
    subtitle: '第一章 · 商队护卫',
    description:
      '商队护送途中遭遇设伏中队。辣蜜泼在街面上让罐头跑得更快，而头顶第一次出现了棉花糖无人机——地面防线拦不住的东西，得有人抬头。',
    chapter: 1,
    stageKind: 'main',
    recommendedLevel: 'Lv.30-45',
    beforeScriptId: 'ch1-1-7-before',
    afterScriptId: 'ch1-1-7-after',
    firstClearRewards: {
      tokens: 260,
      unlocksOperatorId: 'op-cayenne',
      materials: { 'elite-badge-1': 2, 'skill-book-advanced': 2, 'exp-sweet-deluxe': 2 },
    },
    repeatRewards: { tokens: 75, drops: REWARD_DROPS_RANK2 },
    challengeRule: {
      title: '窄巷伏击',
      description: '设伏中队早已等候多时，敌人的甲壳与攻势都被加固。',
      enemyDefMultiplier: 1.15,
      enemyHpMultiplier: 1.1,
    },
    cols: 15,
    rows: 7,
    initialCost: 18,
    maxCost: 99,
    initialLife: 6,
    deploymentLimit: 8,
    tiles: decodeTiles([
      '#HHH##HHH##HHH#',
      'SGGGGGGGGGGGGGB',
      '#HH#GHH##HH#GH#',
      '##HHG#HH##HHG#H',
      'SGGGGGGGGGGGGGB',
      '#HH##HH##HH##H#',
      '#HHH##HHH##HHH#',
    ]),
    routes: [
      {
        id: 'route-caravan-north',
        label: '商队北道',
        isAirRoute: false,
        waypoints: [{ x: 0, y: 1 }, { x: 14, y: 1 }],
        checkpoints: [
          { x: 0, y: 1 },
          { x: 7, y: 1 },
          { x: 14, y: 1 },
        ],
      },
      {
        id: 'route-caravan-south',
        label: '商队南道',
        isAirRoute: false,
        waypoints: [{ x: 0, y: 4 }, { x: 14, y: 4 }],
        // 南道车队先借 x4 竖井爬上北道，走一段再借 x12 竖井下来——横穿两街的蛇形路线
        checkpoints: [
          { x: 0, y: 4 },
          { x: 4, y: 4 },
          { x: 4, y: 1 },
          { x: 12, y: 1 },
          { x: 12, y: 4 },
          { x: 14, y: 4 },
        ],
      },
      {
        id: 'route-ambush-air',
        label: '设伏中队空中支援',
        isAirRoute: true,
        // 无人机贴着北街低空掠过咽喉，再从 x13 的货梯井俯冲南街尾——
        // 它不吃地面阻挡，所以玩家必须在咽喉上方留一个能抬头的火力点
        waypoints: [{ x: 0, y: 1 }, { x: 13, y: 1 }, { x: 13, y: 4 }, { x: 14, y: 4 }],
      },
    ],
    terrainTraits: CARAVAN_HASTE_TRAITS,
    spawns: [
      { id: 'ch1-1-7-w1', enemyId: 'enemy-can-sardine', routeId: 'route-caravan-north', startTime: 2, count: 2, interval: 6 },
      { id: 'ch1-1-7-w2', enemyId: 'enemy-can-hotpot', routeId: 'route-caravan-south', startTime: 10, count: 2, interval: 6 },
      { id: 'ch1-1-7-w3', enemyId: 'enemy-drone', routeId: 'route-ambush-air', startTime: 18, count: 3, interval: 5 },
      { id: 'ch1-1-7-w4', enemyId: 'enemy-can-surstromming', routeId: 'route-caravan-north', startTime: 26, count: 3, interval: 4 },
      { id: 'ch1-1-7-w5', enemyId: 'enemy-caster', routeId: 'route-caravan-south', startTime: 34, count: 2, interval: 5 },
      { id: 'ch1-1-7-w6', enemyId: 'enemy-knight', routeId: 'route-caravan-south', startTime: 42, count: 1, interval: 1 },
    ],
  },
  {
    id: 'stage-1-8',
    code: '1-8',
    name: '古码罐群夜间围城',
    subtitle: '第一章 · 三路夜战',
    description:
      '夜色里，印着古码的罐群从北街、南街和底下的货运道同时压来。货运道通往南街，摆下路障可以迫使敌人绕行，再选一个好守的位置迎击。',
    chapter: 1,
    stageKind: 'main',
    recommendedLevel: 'Lv.35-50',
    beforeScriptId: 'ch1-1-8-before',
    afterScriptId: 'ch1-1-8-after',
    firstClearRewards: {
      tokens: 240,
      materials: { 'module-block': 1, 'elite-badge-1': 2, 'trust-gift': 1 },
    },
    repeatRewards: { tokens: 80, drops: REWARD_DROPS_RANK2 },
    challengeRule: {
      title: '夜间围城',
      description: '三线同时告急，罐头军团的护甲与生命都被临时加固。',
      enemyDefMultiplier: 1.1,
      enemyHpMultiplier: 1.1,
    },
    cols: 16,
    rows: 9,
    initialCost: 22,
    maxCost: 99,
    initialLife: 6,
    deploymentLimit: 7,
    useDynamicPathfinding: true,
    // 三块路障才能覆盖「北街 / 南街 / 货运竖井」三个改道抉择
    initialCrateStock: 3,
    crateCost: 4,
    tiles: decodeTiles([
      '#HH##HH##HH##HH#',
      'SGGGGGGGGGGGGGGB',
      '##HH#GGGGH#GG#H#',
      '##HH#GG#HH#GG#H#',
      'SGGGGGGGGGGGGGGB',
      '##HH#GG#HH#GG#H#',
      '##HH#G##HH#GG#H#',
      '##SGGGGG#GGGGG##',
      '#######GGGGG####',
    ]),
    routes: [
      {
        id: 'route-night-north',
        label: '北街',
        isAirRoute: false,
        waypoints: [{ x: 0, y: 1 }, { x: 15, y: 1 }],
        checkpoints: [
          { x: 0, y: 1 },
          { x: 6, y: 1 },
          { x: 11, y: 1 },
          { x: 15, y: 1 },
        ],
      },
      {
        id: 'route-night-south',
        label: '南街',
        isAirRoute: false,
        waypoints: [{ x: 0, y: 4 }, { x: 15, y: 4 }],
        checkpoints: [
          { x: 0, y: 4 },
          { x: 6, y: 4 },
          { x: 11, y: 4 },
          { x: 15, y: 4 },
        ],
      },
      {
        id: 'route-night-freight',
        label: '底层货运道',
        isAirRoute: false,
        waypoints: [{ x: 2, y: 7 }, { x: 15, y: 4 }],
        // 西井是捷径。(5,6) 被路障堵住后，经底层绕道前往东井，仍可到达南街蓝门。
        checkpoints: [
          { x: 2, y: 7 },
          { x: 4, y: 7 },
          { x: 11, y: 4 },
          { x: 15, y: 4 },
        ],
      },
    ],
    initialDevices: [SUPPLY_STATION_DEVICE],
    spawns: [
      { id: 'ch1-1-8-w1', enemyId: 'enemy-can-biscuit', routeId: 'route-night-north', startTime: 2, count: 3, interval: 3.5 },
      { id: 'ch1-1-8-w2', enemyId: 'enemy-gingerbread', routeId: 'route-night-south', startTime: 6, count: 3, interval: 4 },
      { id: 'ch1-1-8-w3', enemyId: 'enemy-can-biscuit', routeId: 'route-night-freight', startTime: 10, count: 3, interval: 4 },
      { id: 'ch1-1-8-w4', enemyId: 'enemy-can-sardine', routeId: 'route-night-north', startTime: 14, count: 2, interval: 6 },
      { id: 'ch1-1-8-w5', enemyId: 'enemy-can-hotpot', routeId: 'route-night-south', startTime: 20, count: 2, interval: 6 },
      { id: 'ch1-1-8-w6', enemyId: 'enemy-can-surstromming', routeId: 'route-night-south', startTime: 28, count: 2, interval: 5 },
      { id: 'ch1-1-8-w7', enemyId: 'enemy-can-sardine', routeId: 'route-night-freight', startTime: 32, count: 1, interval: 1 },
      { id: 'ch1-1-8-w8', enemyId: 'enemy-caster', routeId: 'route-night-north', startTime: 36, count: 2, interval: 5 },
      { id: 'ch1-1-8-w9', enemyId: 'enemy-can-biscuit', routeId: 'route-night-freight', startTime: 42, count: 2, interval: 5 },
      { id: 'ch1-1-8-w10', enemyId: 'enemy-can-sardine', routeId: 'route-night-north', startTime: 46, count: 2, interval: 6 },
    ],
  },
  {
    id: 'stage-1-9',
    code: '1-9',
    name: '无菌圣典前沿哨卡',
    subtitle: '第一章 · 精英混编',
    description:
      '焦糖重甲骑士、沙丁鱼列队罐和辣油炮罐轮番过检。两路敌人在横巷汇合，能照看入口的高台很少，要留出法术火力对付重甲。',
    chapter: 1,
    stageKind: 'main',
    recommendedLevel: 'Lv.40-55',
    beforeScriptId: 'ch1-1-9-before',
    afterScriptId: 'ch1-1-9-after',
    firstClearRewards: {
      tokens: 270,
      materials: { 'module-block': 1, 'skill-book-advanced': 2, 'exp-sweet-deluxe': 3, 'elite-badge-1': 1 },
    },
    repeatRewards: { tokens: 85, drops: REWARD_DROPS_RANK3 },
    challengeRule: {
      title: '哨卡精锐',
      description: '精英罐头集体出动，能同时上阵的干员数量受限。',
      enemyHpMultiplier: 1.2,
      deploymentLimitOverride: 6,
    },
    cols: 13,
    rows: 8,
    initialCost: 22,
    maxCost: 99,
    initialLife: 6,
    deploymentLimit: 7,
    tiles: decodeTiles([
      '####HHH######',
      'SGGGGGGGGGGGB',
      '##HG##G##HG##',
      '##GGGGGGGGGG#',
      '##HG##G##HG##',
      'SGGGGGGGGGGGB',
      '######HH#####',
      '#############',
    ]),
    routes: [
      {
        id: 'route-outpost-north',
        label: '北哨卡',
        isAirRoute: false,
        waypoints: [{ x: 0, y: 1 }, { x: 12, y: 1 }],
        // 北线在 x3 下沉进检票横巷，从 x6 爬回北街——中段横巷是唯一能同时被两条线使用的地面
        checkpoints: [
          { x: 0, y: 1 },
          { x: 3, y: 1 },
          { x: 3, y: 3 },
          { x: 6, y: 3 },
          { x: 6, y: 1 },
          { x: 12, y: 1 },
        ],
      },
      {
        id: 'route-outpost-south',
        label: '南哨卡',
        isAirRoute: false,
        waypoints: [{ x: 0, y: 5 }, { x: 12, y: 5 }],
        // 南线反过来：从西侧 x3 竖井上到横巷，横穿到东侧 x10 再下行——与北线交错但绝不走回头路
        checkpoints: [
          { x: 0, y: 5 },
          { x: 3, y: 5 },
          { x: 3, y: 3 },
          { x: 10, y: 3 },
          { x: 10, y: 5 },
          { x: 12, y: 5 },
        ],
      },
    ],
    terrainTraits: OUTPOST_TAUNT_TRAITS,
    spawns: [
      { id: 'ch1-1-9-w1', enemyId: 'enemy-can-sardine', routeId: 'route-outpost-north', startTime: 2, count: 2, interval: 5 },
      { id: 'ch1-1-9-w2', enemyId: 'enemy-can-hotpot', routeId: 'route-outpost-south', startTime: 8, count: 2, interval: 5 },
      { id: 'ch1-1-9-w3', enemyId: 'enemy-can-surstromming', routeId: 'route-outpost-north', startTime: 16, count: 3, interval: 4 },
      { id: 'ch1-1-9-w4', enemyId: 'enemy-knight', routeId: 'route-outpost-south', startTime: 24, count: 2, interval: 6 },
      { id: 'ch1-1-9-w5', enemyId: 'enemy-can-sardine', routeId: 'route-outpost-south', startTime: 32, count: 3, interval: 5 },
      { id: 'ch1-1-9-w6', enemyId: 'enemy-can-hotpot', routeId: 'route-outpost-north', startTime: 40, count: 2, interval: 5 },
    ],
  },
  {
    id: 'stage-1-10',
    code: '1-10',
    name: '晚宴边境：白锡女爵',
    subtitle: '第一章 · 关底 Boss',
    description:
      '糖霜界碑总封锁线的尽头，白锡女爵·卡娜蕾亲自压阵。她用礼貌而冰冷的声音阐述「封罐即永生」，随后整条边境都降温了——热熔开罐器就在你手边。',
    chapter: 1,
    stageKind: 'main',
    recommendedLevel: 'Lv.50-70',
    isBossStage: true,
    beforeScriptId: 'ch1-1-10-before',
    afterScriptId: 'ch1-1-10-after',
    firstClearRewards: {
      tokens: 500,
      unlockTickets: 1,
      materials: { 'elite-badge-2': 1, 'module-block': 2, 'skill-book-mastery': 1, 'exp-sweet-deluxe': 2 },
    },
    repeatRewards: { tokens: 140, drops: REWARD_DROPS_RANK3 },
    challengeRule: {
      title: '无菌圣典总封锁',
      description: '真空封装回充更勤，罐头军团的生命、攻击和防御也有所提升。',
      enemyHpMultiplier: 1.15,
      enemyAtkMultiplier: 1.1,
      enemyDefMultiplier: 1.1,
      enemySkillCooldownMultiplier: 0.8,
    },
    cols: 16,
    rows: 10,
    initialCost: 26,
    maxCost: 99,
    initialLife: 8,
    deploymentLimit: 8,
    tiles: decodeTiles([
      '##HHH##HHH##HHH#',
      'SGGGGGGGGGGGGGGB',
      '#HH##HH##HH##HH#',
      '#HH##HH##HH##HH#',
      'SGGGGGGGGGGGGGGB',
      '#HH##HH##HH##HH#',
      '#HH##HH##HH##HH#',
      '##GGGGGGGGGGGG##',
      '##HH##HH##HH####',
      '################',
    ]),
    routes: [
      {
        id: 'route-border-north',
        label: '北封锁线',
        isAirRoute: false,
        waypoints: [{ x: 0, y: 1 }, { x: 15, y: 1 }],
        checkpoints: [
          { x: 0, y: 1 },
          { x: 5, y: 1 },
          { x: 9, y: 1 },
          { x: 12, y: 1 },
          { x: 15, y: 1 },
        ],
      },
      {
        id: 'route-border-south',
        label: '南封锁线',
        isAirRoute: false,
        waypoints: [{ x: 0, y: 4 }, { x: 15, y: 4 }],
        checkpoints: [
          { x: 0, y: 4 },
          { x: 5, y: 4 },
          { x: 9, y: 4 },
          { x: 13, y: 4 },
          { x: 15, y: 4 },
        ],
      },
      {
        id: 'route-border-air',
        label: '边境空巡航线',
        isAirRoute: true,
        // 无人机贴着 y7 的底层货运道低空巡逻，再从 x12 爬升汇入南封锁线。
        // 底部三段高台是唯一能抬头的防空阵地，两块 heal_cream 让蹲在那儿的干员扛得住扫射。
        waypoints: [
          { x: 0, y: 4 },
          { x: 3, y: 7 },
          { x: 9, y: 7 },
          { x: 12, y: 4 },
          { x: 15, y: 4 },
        ],
      },
    ],
    terrainTraits: FINALE_TRAITS,
    initialDevices: [THERMAL_OPENER_DEVICE],
    spawns: [
      { id: 'ch1-1-10-w1', enemyId: 'enemy-can-sardine', routeId: 'route-border-north', startTime: 2, count: 2, interval: 6 },
      { id: 'ch1-1-10-w2', enemyId: 'enemy-can-hotpot', routeId: 'route-border-south', startTime: 8, count: 2, interval: 6 },
      { id: 'ch1-1-10-w3', enemyId: 'enemy-drone', routeId: 'route-border-air', startTime: 14, count: 2, interval: 6 },
      { id: 'ch1-1-10-w4', enemyId: 'enemy-can-surstromming', routeId: 'route-border-north', startTime: 18, count: 3, interval: 4 },
      { id: 'ch1-1-10-w5', enemyId: 'enemy-caster', routeId: 'route-border-south', startTime: 24, count: 2, interval: 6 },
      { id: 'ch1-1-10-w6', enemyId: 'enemy-drone', routeId: 'route-border-air', startTime: 28, count: 2, interval: 5 },
      { id: 'ch1-1-10-w7', enemyId: 'enemy-knight', routeId: 'route-border-north', startTime: 30, count: 1, interval: 1 },
      { id: 'ch1-1-10-boss', enemyId: 'enemy-boss-canele', routeId: 'route-border-north', startTime: 32, count: 1, interval: 1 },
      { id: 'ch1-1-10-w8', enemyId: 'enemy-can-sardine', routeId: 'route-border-south', startTime: 42, count: 2, interval: 6 },
      // 沙丁鱼先挤占两格阻挡，骑士和快行鲱鱼错时出发，在下一轮霜环附近接敌。
      { id: 'ch1-1-10-w9', enemyId: 'enemy-can-sardine', routeId: 'route-border-north', startTime: 50, count: 1, interval: 1 },
      { id: 'ch1-1-10-w10', enemyId: 'enemy-drone', routeId: 'route-border-air', startTime: 56, count: 1, interval: 6 },
      { id: 'ch1-1-10-escort-heavy', enemyId: 'enemy-knight', routeId: 'route-border-north', startTime: 66, count: 1, interval: 1 },
      { id: 'ch1-1-10-escort', enemyId: 'enemy-can-surstromming', routeId: 'route-border-north', startTime: 69, count: 2, interval: 12 },
    ],
  },
];

export const CHAPTER1_TRIAL_STAGES: StageDef[] = [
  {
    id: 'stage-trial-croissant',
    code: 'TR-01',
    name: '可颂的推锅练习',
    subtitle: '干员试用 · 无限编队',
    description:
      '为泡芙·可颂量身定制的推锅练习场。坑洞与轻量甜点已经摆好，试着用黄油旋风把敌人一股脑送进焦糖深渊。',
    chapter: 1,
    stageKind: 'trial',
    trialOperatorId: 'op-croissant',
    recommendedLevel: '不限',
    firstClearRewards: {
      tokens: 220,
      materials: { 'module-block': 2, 'skill-book-mastery': 1, 'elite-badge-1': 1 },
    },
    repeatRewards: {
      tokens: 70,
      drops: [drop('module-block', 0.4, 1, 1), drop('elite-badge-1', 0.5, 1, 2), drop('trust-gift-deluxe', 0.2, 1, 1)],
    },
    challengeRule: {
      title: '推锅练习',
      description: '轻量甜点数量翻倍，试着把它们全部推进坑洞。',
      enemyMoveSpeedMultiplier: 1.05,
    },
    cols: 10,
    rows: 6,
    initialCost: 30,
    maxCost: 99,
    initialLife: 5,
    deploymentLimit: 10,
    tiles: buildTiles('pit'),
    routes: standardRoutes(),
    spawns: [
      { id: 'ch1-trial-cr-w1', enemyId: 'enemy-marshmallow-puff', routeId: 'route-north', startTime: 2, count: 4, interval: 3 },
      { id: 'ch1-trial-cr-w2', enemyId: 'enemy-marshmallow-puff', routeId: 'route-south', startTime: 6, count: 4, interval: 3 },
      { id: 'ch1-trial-cr-w3', enemyId: 'enemy-gingerbread', routeId: 'route-north', startTime: 18, count: 3, interval: 4 },
      { id: 'ch1-trial-cr-w4', enemyId: 'enemy-can-sardine', routeId: 'route-south', startTime: 26, count: 2, interval: 5 },
    ],
  },
  {
    id: 'stage-trial-sera',
    code: 'TR-02',
    name: '汐盐的抵债特训',
    subtitle: '干员试用 · 无限编队',
    description:
      '盐海商盟的临时训练场。胀气鲱鱼警戒罐免疫减速又跑得飞快，唯有把颠勺力度算得刚刚好，才能把它们掀进两侧的坑洞。',
    chapter: 1,
    stageKind: 'trial',
    trialOperatorId: 'op-sera',
    recommendedLevel: '不限',
    firstClearRewards: {
      tokens: 240,
      materials: { 'elite-badge-2': 1, 'module-block-refined': 1, 'module-block': 1 },
    },
    repeatRewards: {
      tokens: 80,
      drops: [drop('module-block', 0.45, 1, 1), drop('elite-badge-1', 0.5, 1, 2), drop('trust-gift-deluxe', 0.2, 1, 1)],
    },
    challengeRule: {
      title: '抵债特训',
      description: '鲱鱼罐冲得更急，别让它们绕过勺锋。',
      enemyMoveSpeedMultiplier: 1.05,
      enemyHpMultiplier: 1.05,
    },
    cols: 10,
    rows: 6,
    initialCost: 32,
    maxCost: 99,
    initialLife: 5,
    deploymentLimit: 10,
    tiles: buildTiles('pit'),
    routes: standardRoutes(),
    spawns: [
      { id: 'ch1-trial-sera-w1', enemyId: 'enemy-can-surstromming', routeId: 'route-north', startTime: 2, count: 3, interval: 3.5 },
      { id: 'ch1-trial-sera-w2', enemyId: 'enemy-can-surstromming', routeId: 'route-south', startTime: 7, count: 3, interval: 3.5 },
      { id: 'ch1-trial-sera-w3', enemyId: 'enemy-can-sardine', routeId: 'route-north', startTime: 18, count: 2, interval: 5 },
      { id: 'ch1-trial-sera-w4', enemyId: 'enemy-can-hotpot', routeId: 'route-south', startTime: 24, count: 2, interval: 5 },
    ],
  },
];

export const CHAPTER1_STAGE_MAP: Record<string, StageDef> = Object.fromEntries(
  [...CHAPTER1_STAGES, ...CHAPTER1_TRIAL_STAGES].map((stage) => [stage.id, stage]),
);

export type Chapter1ChallengeRule = StageChallengeModifier;
