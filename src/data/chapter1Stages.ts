import type {
  BattlefieldDeviceDef,
  EnemyRoute,
  StageChallengeModifier,
  StageDef,
  StageDropItem,
  TerrainTraitPlacement,
  TileType,
} from './types';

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

function bendRoutes(): EnemyRoute[] {
  return [
    {
      id: 'route-north',
      label: '北侧直行街',
      isAirRoute: false,
      waypoints: [
        { x: 0, y: 1 },
        { x: 9, y: 1 },
      ],
    },
    {
      id: 'route-south-bend',
      label: '南侧绕行巷',
      isAirRoute: false,
      waypoints: [
        { x: 0, y: 1 },
        { x: 2, y: 1 },
        { x: 2, y: 2 },
        { x: 2, y: 3 },
        { x: 9, y: 3 },
      ],
    },
  ];
}

function splitRoutes(): EnemyRoute[] {
  return [
    {
      id: 'route-north',
      label: '北侧商队大道',
      isAirRoute: false,
      waypoints: [
        { x: 0, y: 1 },
        { x: 9, y: 1 },
      ],
    },
    {
      id: 'route-south',
      label: '南侧仓库窄道',
      isAirRoute: false,
      waypoints: [
        { x: 0, y: 3 },
        { x: 9, y: 3 },
      ],
    },
  ];
}

function drop(materialId: string, chance: number, minCount: number, maxCount: number): StageDropItem {
  return { materialId, chance, minCount, maxCount };
}

const REWARD_DROPS_RANK1: StageDropItem[] = [
  drop('exp-sweet', 0.85, 1, 3),
  drop('trust-gift', 0.25, 1, 1),
];

const REWARD_DROPS_RANK2: StageDropItem[] = [
  drop('exp-sweet-deluxe', 0.7, 1, 2),
  drop('skill-book-advanced', 0.4, 1, 1),
  drop('elite-badge-1', 0.2, 1, 1),
];

const REWARD_DROPS_RANK3: StageDropItem[] = [
  drop('skill-book-mastery', 0.45, 1, 1),
  drop('module-block', 0.35, 1, 1),
  drop('elite-badge-1', 0.5, 1, 2),
];

const GRAMOPHONE_DEVICE: BattlefieldDeviceDef = {
  id: 'dev-ch1-gramophone',
  type: 'gramophone',
  name: '运河旧留声机',
  description: '干员站上相邻格即可逐步接管，转友军后自动向周围敌人发射法术音波。',
  gridX: 4,
  gridY: 2,
  radius: 2.8,
  power: 380,
};

const OPEN_CAN_DEVICE: BattlefieldDeviceDef = {
  id: 'dev-ch1-industrial-opener',
  type: 'candy_bomb',
  name: '工业开罐器',
  description: '消耗 3 点甜点费用引爆，对周围敌人造成大量真实伤害，并能把轻量罐头掀进坑洞。',
  gridX: 3,
  gridY: 1,
  triggerCost: 3,
  radius: 1.9,
  power: 1100,
  cooldown: 3,
};

const THERMAL_OPENER_DEVICE: BattlefieldDeviceDef = {
  id: 'dev-ch1-thermal-opener',
  type: 'candy_bomb',
  name: '热熔开罐器',
  description: '消耗 4 点甜点费用引爆，喷出高温焦糖射流，对周围敌人造成巨额真实伤害。',
  gridX: 4,
  gridY: 1,
  triggerCost: 4,
  radius: 2,
  power: 1400,
  cooldown: 4,
};

const CARAMEL_TRAITS: TerrainTraitPlacement[] = [
  { x: 3, y: 1, trait: 'burn_caramel' },
  { x: 6, y: 3, trait: 'burn_caramel' },
];

const FINALE_TRAITS: TerrainTraitPlacement[] = [
  { x: 2, y: 0, trait: 'atk_icing' },
  { x: 6, y: 0, trait: 'atk_icing' },
  { x: 5, y: 3, trait: 'burn_caramel' },
];

const FIRST_CLEAR_INTRO: StageDef['firstClearRewards'] = {
  tokens: 160,
  materials: { 'exp-sweet': 4, 'skill-book-basic': 2 },
};

export const CHAPTER1_STAGES: StageDef[] = [
  {
    id: 'stage-1-1',
    code: '1-1',
    name: '糖霜街口的封条令',
    subtitle: '第一章 · 开篇日常炸场',
    description:
      '午餐肉与饼干罐先锋队举着《ISO 圣典》封条堵在甜品屋门口，可颂带着众人把他们连同封条一起轰回去。',
    chapter: 1,
    stageKind: 'main',
    recommendedLevel: 'Lv.1-10',
    beforeScriptId: 'ch1-1-1-before',
    afterScriptId: 'ch1-1-1-after',
    firstClearRewards: FIRST_CLEAR_INTRO,
    repeatRewards: { tokens: 45, drops: REWARD_DROPS_RANK1 },
    challengeRule: {
      title: '封条令加急',
      description: '饼干罐卒的生命与脚步略有提升，别让它们摸到甜品屋门牌。',
      enemyHpMultiplier: 1.08,
      enemyMoveSpeedMultiplier: 1.05,
    },
    cols: 10,
    rows: 6,
    initialCost: 25,
    maxCost: 99,
    costRegenPerSec: 1,
    initialLife: 5,
    tiles: buildTiles('standard'),
    routes: standardRoutes(),
    spawns: [
      { id: 'ch1-1-1-w1', enemyId: 'enemy-can-biscuit', routeId: 'route-north', startTime: 2, count: 3, interval: 4 },
      { id: 'ch1-1-1-w2', enemyId: 'enemy-gingerbread', routeId: 'route-south', startTime: 9, count: 2, interval: 5 },
      { id: 'ch1-1-1-w3', enemyId: 'enemy-can-biscuit', routeId: 'route-south', startTime: 18, count: 2, interval: 5 },
      { id: 'ch1-1-1-w4', enemyId: 'enemy-gingerbread', routeId: 'route-north', startTime: 26, count: 3, interval: 4.5 },
    ],
  },
  {
    id: 'stage-1-2',
    code: '1-2',
    name: '奶油巷晨间抢修',
    subtitle: '第一章 · 混合推进',
    description:
      '清晨的奶油巷被罐头军团堵得水泄不通，前排饼干罐卒顶着铁盖，后排苦巧魔导塔丁从巷口探头施法。',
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
      description: '甜点香气引来了更多敌人，他们的攻势更加凶猛。',
      enemyAtkMultiplier: 1.1,
    },
    cols: 10,
    rows: 6,
    initialCost: 26,
    maxCost: 99,
    costRegenPerSec: 1.05,
    initialLife: 5,
    tiles: buildTiles('bend'),
    routes: bendRoutes(),
    spawns: [
      { id: 'ch1-1-2-w1', enemyId: 'enemy-can-biscuit', routeId: 'route-north', startTime: 2, count: 2, interval: 4 },
      { id: 'ch1-1-2-w2', enemyId: 'enemy-caster', routeId: 'route-south-bend', startTime: 10, count: 2, interval: 5 },
      { id: 'ch1-1-2-w3', enemyId: 'enemy-gingerbread', routeId: 'route-north', startTime: 18, count: 3, interval: 4 },
      { id: 'ch1-1-2-w4', enemyId: 'enemy-can-biscuit', routeId: 'route-south-bend', startTime: 27, count: 2, interval: 5 },
    ],
  },
  {
    id: 'stage-1-3',
    code: '1-3',
    name: '运河闸门初遇',
    subtitle: '第一章 · 汐盐登场',
    description:
      '商盟运河遭罐头军团封锁，扁铁盒里的沙丁鱼列队挤过闸口，自热辣油炮罐在岸边架起了汤勺火炮。',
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
    cols: 10,
    rows: 6,
    initialCost: 28,
    maxCost: 99,
    costRegenPerSec: 1.1,
    initialLife: 5,
    tiles: buildTiles('standard'),
    routes: standardRoutes(),
    initialDevices: [GRAMOPHONE_DEVICE],
    spawns: [
      { id: 'ch1-1-3-w1', enemyId: 'enemy-can-biscuit', routeId: 'route-north', startTime: 2, count: 3, interval: 3.5 },
      { id: 'ch1-1-3-w2', enemyId: 'enemy-can-sardine', routeId: 'route-north', startTime: 10, count: 2, interval: 6 },
      { id: 'ch1-1-3-w3', enemyId: 'enemy-can-hotpot', routeId: 'route-south', startTime: 16, count: 2, interval: 6 },
      { id: 'ch1-1-3-w4', enemyId: 'enemy-caster', routeId: 'route-north', startTime: 26, count: 2, interval: 5 },
    ],
  },
  {
    id: 'stage-1-4',
    code: '1-4',
    name: '深海黑盐号残骸',
    subtitle: '第一章 · 颠勺与坑洞',
    description:
      '运盐驳船被一炮掀翻在运河边，焦糖深渊坑洞散布在残骸之间，正是把轻量罐头一铲送下去的好地方。',
    chapter: 1,
    stageKind: 'main',
    recommendedLevel: 'Lv.15-25',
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
    cols: 10,
    rows: 6,
    initialCost: 30,
    maxCost: 99,
    costRegenPerSec: 1.15,
    initialLife: 5,
    tiles: buildTiles('pit'),
    routes: standardRoutes(),
    initialDevices: [OPEN_CAN_DEVICE],
    spawns: [
      { id: 'ch1-1-4-w1', enemyId: 'enemy-marshmallow-puff', routeId: 'route-north', startTime: 2, count: 3, interval: 4 },
      { id: 'ch1-1-4-w2', enemyId: 'enemy-can-sardine', routeId: 'route-north', startTime: 11, count: 2, interval: 6 },
      { id: 'ch1-1-4-w3', enemyId: 'enemy-can-biscuit', routeId: 'route-south', startTime: 17, count: 3, interval: 4 },
      { id: 'ch1-1-4-w4', enemyId: 'enemy-can-hotpot', routeId: 'route-south', startTime: 26, count: 2, interval: 6 },
    ],
  },
  {
    id: 'stage-1-5',
    code: '1-5',
    name: '中转站红线：拉环登场',
    subtitle: '第一章 · 货站拦截战',
    description:
      '混乱爆破副官「拉环」吹着口哨在中转站来回晃悠，一边乱丢调味爆弹，一边试探甜品屋到底有几斤几两。',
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
      description: '拉环的爆弹雨更加密集，罐头先锋的生命也略有提升。',
      enemyHpMultiplier: 1.1,
      enemyAtkMultiplier: 1.05,
      extraSpawns: [
        { id: 'ch1-1-5-w-extra', enemyId: 'enemy-can-biscuit', routeId: 'route-south', startTime: 12, count: 2, interval: 5 },
      ],
    },
    cols: 10,
    rows: 6,
    initialCost: 34,
    maxCost: 99,
    costRegenPerSec: 1.2,
    initialLife: 6,
    tiles: buildTiles('standard'),
    routes: standardRoutes(),
    spawns: [
      { id: 'ch1-1-5-w1', enemyId: 'enemy-can-biscuit', routeId: 'route-north', startTime: 2, count: 2, interval: 4 },
      { id: 'ch1-1-5-w2', enemyId: 'enemy-can-sardine', routeId: 'route-north', startTime: 4, count: 1, interval: 1 },
      { id: 'ch1-1-5-w3', enemyId: 'enemy-caster', routeId: 'route-south', startTime: 14, count: 2, interval: 5 },
      { id: 'ch1-1-5-w4', enemyId: 'enemy-can-sardine', routeId: 'route-south', startTime: 20, count: 2, interval: 6 },
      { id: 'ch1-1-5-boss', enemyId: 'enemy-boss-ringpull', routeId: 'route-north', startTime: 30, count: 1, interval: 1 },
    ],
  },
  {
    id: 'stage-1-6',
    code: '1-6',
    name: '焦糖界碑集市',
    subtitle: '第一章 · 高速怪群',
    description:
      '糖霜界碑集市的地砖被焦糖烤得滚烫，胀气鲱鱼警戒罐顶着绿色雾气横冲直撞，稍不留神就会冲破前排队列。',
    chapter: 1,
    stageKind: 'main',
    recommendedLevel: 'Lv.25-40',
    firstClearRewards: {
      tokens: 215,
      materials: { 'exp-sweet-deluxe': 2, 'skill-book-advanced': 2, 'trust-gift': 1 },
    },
    repeatRewards: { tokens: 65, drops: REWARD_DROPS_RANK2 },
    challengeRule: {
      title: '集市追缉',
      description: '鲱鱼罐们跑得更快，焦糖地砖也烤得更加焦灼。',
      enemyMoveSpeedMultiplier: 1.08,
    },
    cols: 10,
    rows: 6,
    initialCost: 30,
    maxCost: 99,
    costRegenPerSec: 1.15,
    initialLife: 5,
    tiles: buildTiles('bend'),
    routes: bendRoutes(),
    terrainTraits: CARAMEL_TRAITS,
    spawns: [
      { id: 'ch1-1-6-w1', enemyId: 'enemy-can-surstromming', routeId: 'route-north', startTime: 2, count: 3, interval: 3.5 },
      { id: 'ch1-1-6-w2', enemyId: 'enemy-can-biscuit', routeId: 'route-south-bend', startTime: 8, count: 3, interval: 4 },
      { id: 'ch1-1-6-w3', enemyId: 'enemy-caster', routeId: 'route-north', startTime: 18, count: 2, interval: 5 },
      { id: 'ch1-1-6-w4', enemyId: 'enemy-knight', routeId: 'route-south-bend', startTime: 24, count: 1, interval: 1 },
      { id: 'ch1-1-6-w5', enemyId: 'enemy-can-surstromming', routeId: 'route-south-bend', startTime: 32, count: 2, interval: 5 },
    ],
  },
  {
    id: 'stage-1-7',
    code: '1-7',
    name: '辣蜜与焦糖的交锋',
    subtitle: '第一章 · 商队护卫',
    description:
      '商队护送途中遭遇设伏中队，辣蜜与焦糖的气味在窄巷里炸开，绯椒·炙刃就在这时提着宽刃片切刀闯了进来。',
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
    cols: 10,
    rows: 6,
    initialCost: 32,
    maxCost: 99,
    costRegenPerSec: 1.2,
    initialLife: 6,
    tiles: buildTiles('split'),
    routes: splitRoutes(),
    spawns: [
      { id: 'ch1-1-7-w1', enemyId: 'enemy-can-sardine', routeId: 'route-north', startTime: 2, count: 2, interval: 6 },
      { id: 'ch1-1-7-w2', enemyId: 'enemy-can-hotpot', routeId: 'route-south', startTime: 9, count: 2, interval: 6 },
      { id: 'ch1-1-7-w3', enemyId: 'enemy-can-surstromming', routeId: 'route-north', startTime: 17, count: 3, interval: 4 },
      { id: 'ch1-1-7-w4', enemyId: 'enemy-caster', routeId: 'route-south', startTime: 24, count: 2, interval: 5 },
      { id: 'ch1-1-7-w5', enemyId: 'enemy-knight', routeId: 'route-south', startTime: 32, count: 2, interval: 6 },
    ],
  },
  {
    id: 'stage-1-8',
    code: '1-8',
    name: '古码罐群夜间围城',
    subtitle: '第一章 · 双线夜战',
    description:
      '夜色里，印着古码的罐群从南北两条街同时压来。预设路障与甜点补给台是稳住双线防区仅有的依仗。',
    chapter: 1,
    stageKind: 'main',
    recommendedLevel: 'Lv.35-50',
    afterScriptId: 'ch1-1-8-after',
    firstClearRewards: {
      tokens: 240,
      materials: { 'module-block': 1, 'elite-badge-1': 2, 'trust-gift': 1 },
    },
    repeatRewards: { tokens: 80, drops: REWARD_DROPS_RANK2 },
    challengeRule: {
      title: '夜间围城',
      description: '双线同时告急，罐头军团的护甲与生命都被临时加固。',
      enemyDefMultiplier: 1.1,
      enemyHpMultiplier: 1.1,
    },
    cols: 10,
    rows: 6,
    initialCost: 34,
    maxCost: 99,
    costRegenPerSec: 1.25,
    initialLife: 6,
    deploymentLimit: 7,
    tiles: buildTiles('split'),
    routes: splitRoutes(),
    initialDevices: [
      {
        id: 'dev-ch1-preset-crate',
        type: 'preset_crate',
        name: '焦糖重型路障',
        description: '地图自带的不可移除货箱，把中央通道挤成只能绕行的窄口。',
        gridX: 3,
        gridY: 2,
      },
      {
        id: 'dev-ch1-supply',
        type: 'supply_station',
        name: '甜点补给台',
        description: '持续为周围干员回复生命与技力，也可手动应急充能。',
        gridX: 6,
        gridY: 2,
        triggerCost: 4,
        radius: 1.6,
        power: 4,
        cooldown: 10,
      },
    ],
    spawns: [
      { id: 'ch1-1-8-w1', enemyId: 'enemy-can-biscuit', routeId: 'route-north', startTime: 2, count: 3, interval: 3.5 },
      { id: 'ch1-1-8-w2', enemyId: 'enemy-gingerbread', routeId: 'route-south', startTime: 4, count: 3, interval: 4 },
      { id: 'ch1-1-8-w3', enemyId: 'enemy-can-sardine', routeId: 'route-north', startTime: 12, count: 2, interval: 6 },
      { id: 'ch1-1-8-w4', enemyId: 'enemy-can-hotpot', routeId: 'route-south', startTime: 18, count: 2, interval: 6 },
      { id: 'ch1-1-8-w5', enemyId: 'enemy-can-surstromming', routeId: 'route-south', startTime: 26, count: 3, interval: 4 },
      { id: 'ch1-1-8-w6', enemyId: 'enemy-caster', routeId: 'route-north', startTime: 34, count: 2, interval: 5 },
    ],
  },
  {
    id: 'stage-1-9',
    code: '1-9',
    name: '无菌圣典前沿哨卡',
    subtitle: '第一章 · 精英混编',
    description:
      '无菌圣典前沿哨卡的铁皮下士们排成整齐队列，沙丁鱼罐、辣油炮罐与鲱鱼警戒罐轮番冲锋，阵线压力陡增。',
    chapter: 1,
    stageKind: 'main',
    recommendedLevel: 'Lv.40-55',
    firstClearRewards: {
      tokens: 270,
      materials: { 'module-block': 1, 'skill-book-advanced': 2, 'exp-sweet-deluxe': 3 },
    },
    repeatRewards: { tokens: 85, drops: REWARD_DROPS_RANK3 },
    challengeRule: {
      title: '哨卡精锐',
      description: '精英罐头集体出动，能同时上阵的干员数量受限。',
      enemyHpMultiplier: 1.2,
      deploymentLimitOverride: 6,
    },
    cols: 10,
    rows: 6,
    initialCost: 36,
    maxCost: 99,
    costRegenPerSec: 1.3,
    initialLife: 6,
    tiles: buildTiles('standard'),
    routes: standardRoutes(),
    spawns: [
      { id: 'ch1-1-9-w1', enemyId: 'enemy-can-sardine', routeId: 'route-north', startTime: 2, count: 2, interval: 5 },
      { id: 'ch1-1-9-w2', enemyId: 'enemy-can-hotpot', routeId: 'route-south', startTime: 6, count: 2, interval: 5 },
      { id: 'ch1-1-9-w3', enemyId: 'enemy-can-surstromming', routeId: 'route-north', startTime: 13, count: 3, interval: 4 },
      { id: 'ch1-1-9-w4', enemyId: 'enemy-knight', routeId: 'route-south', startTime: 20, count: 2, interval: 6 },
      { id: 'ch1-1-9-w5', enemyId: 'enemy-can-sardine', routeId: 'route-south', startTime: 28, count: 3, interval: 5 },
      { id: 'ch1-1-9-w6', enemyId: 'enemy-can-hotpot', routeId: 'route-north', startTime: 36, count: 2, interval: 5 },
    ],
  },
  {
    id: 'stage-1-10',
    code: '1-10',
    name: '晚宴边境：白锡女爵',
    subtitle: '第一章 · 关底 Boss',
    description:
      '糖霜界碑总封锁线尽头，白锡女爵·卡娜蕾亲自压阵。她用礼貌而冰冷的声音阐述“封罐即永生”，随后整条边境都降温了。',
    chapter: 1,
    stageKind: 'main',
    recommendedLevel: 'Lv.50-70',
    isBossStage: true,
    beforeScriptId: 'ch1-1-10-before',
    afterScriptId: 'ch1-1-10-after',
    firstClearRewards: {
      tokens: 500,
      unlockTickets: 1,
      materials: { 'elite-badge-2': 1, 'module-block': 2, 'skill-book-mastery': 1 },
    },
    repeatRewards: { tokens: 140, drops: REWARD_DROPS_RANK3 },
    challengeRule: {
      title: '无菌圣典总封锁',
      description: '低温保鲜域笼罩全场，罐头军团的攻防都被推到极限。',
      enemyHpMultiplier: 1.15,
      enemyAtkMultiplier: 1.1,
      enemyDefMultiplier: 1.1,
    },
    cols: 10,
    rows: 6,
    initialCost: 40,
    maxCost: 99,
    costRegenPerSec: 1.4,
    initialLife: 8,
    tiles: buildTiles('pit'),
    routes: standardRoutes(),
    terrainTraits: FINALE_TRAITS,
    initialDevices: [THERMAL_OPENER_DEVICE],
    spawns: [
      { id: 'ch1-1-10-w1', enemyId: 'enemy-can-sardine', routeId: 'route-north', startTime: 2, count: 2, interval: 6 },
      { id: 'ch1-1-10-w2', enemyId: 'enemy-can-hotpot', routeId: 'route-south', startTime: 8, count: 2, interval: 6 },
      { id: 'ch1-1-10-w3', enemyId: 'enemy-can-surstromming', routeId: 'route-north', startTime: 16, count: 3, interval: 4 },
      { id: 'ch1-1-10-w4', enemyId: 'enemy-caster', routeId: 'route-south', startTime: 22, count: 2, interval: 6 },
      { id: 'ch1-1-10-w5', enemyId: 'enemy-can-biscuit', routeId: 'route-north', startTime: 28, count: 2, interval: 4 },
      { id: 'ch1-1-10-boss', enemyId: 'enemy-boss-canele', routeId: 'route-north', startTime: 36, count: 1, interval: 1 },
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
    costRegenPerSec: 1.4,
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
    costRegenPerSec: 1.45,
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
