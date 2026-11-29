import type { EnemyRoute, StageDef, TileType } from './types';

const STANDARD_TILES: TileType[][] = [
  ['wall', 'high', 'high', 'high', 'high', 'high', 'high', 'high', 'wall', 'wall'],
  ['spawn', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'goal'],
  ['wall', 'high', 'high', 'ground', 'high', 'high', 'high', 'ground', 'wall', 'wall'],
  ['spawn', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'goal'],
  ['wall', 'high', 'ground', 'high', 'high', 'high', 'high', 'high', 'wall', 'wall'],
  ['wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall'],
];

const BEND_TILES: TileType[][] = [
  ['wall', 'high', 'high', 'high', 'high', 'high', 'high', 'high', 'wall', 'wall'],
  ['spawn', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'goal'],
  ['wall', 'high', 'ground', 'high', 'high', 'high', 'high', 'high', 'wall', 'wall'],
  ['wall', 'high', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'goal'],
  ['wall', 'high', 'high', 'high', 'high', 'high', 'high', 'high', 'wall', 'wall'],
  ['wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall'],
];

const FORTRESS_TILES: TileType[][] = [
  ['wall', 'high', 'high', 'high', 'high', 'high', 'high', 'high', 'wall', 'wall'],
  ['spawn', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'goal'],
  ['wall', 'high', 'high', 'ground', 'high', 'high', 'ground', 'high', 'wall', 'wall'],
  ['spawn', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'goal'],
  ['wall', 'high', 'ground', 'high', 'high', 'ground', 'high', 'high', 'wall', 'wall'],
  ['wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall'],
];

const STANDARD_ROUTES: EnemyRoute[] = [
  {
    id: 'route-north',
    label: '北侧糖霜大道',
    isAirRoute: false,
    waypoints: [{ x: 0, y: 1 }, { x: 9, y: 1 }],
  },
  {
    id: 'route-south',
    label: '南侧奶油小巷',
    isAirRoute: false,
    waypoints: [{ x: 0, y: 3 }, { x: 9, y: 3 }],
  },
];

const BEND_ROUTES: EnemyRoute[] = [
  {
    id: 'route-north',
    label: '北侧直行街',
    isAirRoute: false,
    waypoints: [{ x: 0, y: 1 }, { x: 9, y: 1 }],
  },
  {
    id: 'route-south-bend',
    label: '南侧绕行巷',
    isAirRoute: false,
    waypoints: [{ x: 0, y: 1 }, { x: 2, y: 1 }, { x: 2, y: 2 }, { x: 2, y: 3 }, { x: 9, y: 3 }],
  },
];

const FORTRESS_ROUTES: EnemyRoute[] = [
  {
    id: 'route-fortress-north',
    label: '要塞北翼走廊',
    isAirRoute: false,
    waypoints: [{ x: 0, y: 1 }, { x: 9, y: 1 }],
  },
  {
    id: 'route-fortress-south',
    label: '要塞南翼地道',
    isAirRoute: false,
    waypoints: [{ x: 0, y: 3 }, { x: 9, y: 3 }],
  },
  {
    id: 'route-fortress-air',
    label: '高空甜品航线',
    isAirRoute: true,
    waypoints: [{ x: 0, y: 2 }, { x: 5, y: 2 }, { x: 9, y: 2 }],
  },
];

export const ENDLESS_STAGES: StageDef[] = [
  {
    id: 'endless-bakery-rush',
    code: 'AN-01',
    name: '烘焙坊日常配给',
    subtitle: '多波次资源剿灭 · 难度 I',
    description:
      '甜品屋后厨的日常配给线。罐头先锋与糖霜小兵一波接一波涌向蓝门，铺开 10 人阵型，尽可能多地剿灭敌人来兑换代币与经验糖。',
    stageKind: 'endless',
    recommendedLevel: '精0 Lv.25+',
    cols: 10,
    rows: 6,
    initialCost: 28,
    maxCost: 99,
    costRegenPerSec: 1.2,
    initialLife: 3,
    deploymentLimit: 10,
    tiles: STANDARD_TILES,
    routes: STANDARD_ROUTES,
    spawns: [
      { id: 'an1-w1-north', enemyId: 'enemy-can-biscuit', routeId: 'route-north', startTime: 2, count: 6, interval: 2.2 },
      { id: 'an1-w1-south', enemyId: 'enemy-gingerbread', routeId: 'route-south', startTime: 5, count: 4, interval: 2.4 },
    ],
    annihilationRule: {
      difficultyTier: 1,
      difficultyLabel: '难度 I · 日常配给',
      resourceFocus: ['currency', 'exp'],
      mode: 'multi_wave',
      maxWaves: 6,
      wavePrepIntervalSec: 4,
      escalation: {
        hpPctPerWave: 6,
        atkPctPerWave: 4,
        defPctPerWave: 3,
        moveSpeedPctPerWave: 1,
        maxScale: 2,
      },
      waveTemplates: [
        {
          waveLabel: '第 1 波 · 罐头先锋',
          entries: [
            { enemyId: 'enemy-can-biscuit', routeId: 'route-north', delaySec: 0, count: 9, interval: 1.5 },
            { enemyId: 'enemy-gingerbread', routeId: 'route-south', delaySec: 1, count: 7, interval: 1.7 },
          ],
        },
        {
          waveLabel: '第 2 波 · 糖霜混编',
          entries: [
            { enemyId: 'enemy-can-sardine', routeId: 'route-south', delaySec: 0, count: 9, interval: 1.6 },
            { enemyId: 'enemy-caster', routeId: 'route-north', delaySec: 2, count: 7, interval: 1.8 },
          ],
        },
        {
          waveLabel: '第 3 波 · 甜点蜂拥',
          entries: [
            { enemyId: 'enemy-can-hotpot', routeId: 'route-north', delaySec: 0, count: 8, interval: 1.6 },
            { enemyId: 'enemy-marshmallow-puff', routeId: 'route-south', delaySec: 1.5, count: 8, interval: 1.6 },
          ],
        },
      ],
      killRewardTiers: [
        { minKills: 15, label: '基础配给', tokens: 55, materials: { 'exp-sweet': 1 } },
        { minKills: 35, label: '进阶配给', tokens: 85, materials: { 'exp-sweet': 2 } },
        {
          minKills: 60,
          label: '豪华配给',
          tokens: 110,
          materials: { 'exp-sweet': 2, 'exp-sweet-deluxe': 1 },
        },
        {
          minKills: 85,
          label: '极致配给',
          tokens: 135,
          materials: { 'exp-sweet': 3, 'exp-sweet-deluxe': 1 },
        },
      ],
      killCap: 90,
    },
  },
  {
    id: 'endless-skill-kitchen',
    code: 'AN-02',
    name: '秘方技能厨房',
    subtitle: '无尽剿灭 · 难度 II',
    description:
      '秘方厨房进入无尽运转状态，敌人属性随波次持续攀升，精英与拉环副官会周期性压阵。用 11 人豪华阵型守住蓝门，换取技能书与代币。',
    stageKind: 'endless',
    recommendedLevel: '精1 Lv.30+',
    cols: 10,
    rows: 6,
    initialCost: 30,
    maxCost: 99,
    costRegenPerSec: 1.4,
    initialLife: 4,
    deploymentLimit: 11,
    tiles: BEND_TILES,
    routes: BEND_ROUTES,
    spawns: [
      { id: 'an2-w1-north', enemyId: 'enemy-can-biscuit', routeId: 'route-north', startTime: 2, count: 3, interval: 3.5 },
      { id: 'an2-w1-south', enemyId: 'enemy-can-sardine', routeId: 'route-south-bend', startTime: 8, count: 2, interval: 4.5 },
    ],
    annihilationRule: {
      difficultyTier: 2,
      difficultyLabel: '难度 II · 秘方无尽',
      resourceFocus: ['skill', 'currency'],
      mode: 'endless',
      wavePrepIntervalSec: 5,
      escalation: {
        hpPctPerWave: 9,
        atkPctPerWave: 6,
        defPctPerWave: 5,
        moveSpeedPctPerWave: 1.5,
        maxScale: 3.5,
      },
      waveTemplates: [
        {
          waveLabel: '秘方波次 · 基础学徒',
          entries: [
            { enemyId: 'enemy-can-biscuit', routeId: 'route-north', delaySec: 0, count: 4, interval: 2.5 },
            { enemyId: 'enemy-caster', routeId: 'route-south-bend', delaySec: 2, count: 2, interval: 4 },
          ],
        },
        {
          waveLabel: '秘方波次 · 精英突入',
          entries: [
            { enemyId: 'enemy-knight', routeId: 'route-north', delaySec: 0, count: 2, interval: 5 },
            { enemyId: 'enemy-can-surstromming', routeId: 'route-south-bend', delaySec: 1.5, count: 3, interval: 3.5 },
          ],
          bossEveryNWaves: 3,
          bossEnemyId: 'enemy-boss-ringpull',
          bossRouteId: 'route-north',
        },
        {
          waveLabel: '秘方波次 · 高压混编',
          entries: [
            { enemyId: 'enemy-can-hotpot', routeId: 'route-north', delaySec: 0, count: 3, interval: 3 },
            { enemyId: 'enemy-wafer-taunt', routeId: 'route-south-bend', delaySec: 2, count: 2, interval: 4.5 },
          ],
        },
      ],
      killRewardTiers: [
        { minKills: 20, label: '学徒秘方', tokens: 65, materials: { 'skill-book-basic': 1 } },
        {
          minKills: 50,
          label: '进阶秘方',
          tokens: 95,
          materials: { 'skill-book-basic': 2, 'skill-book-advanced': 1 },
        },
        {
          minKills: 90,
          label: '大师秘方',
          tokens: 125,
          materials: { 'skill-book-basic': 1, 'skill-book-advanced': 2 },
        },
        {
          minKills: 130,
          label: '传说秘方',
          tokens: 145,
          materials: { 'skill-book-advanced': 2, 'skill-book-mastery': 1 },
        },
      ],
      killCap: 140,
    },
  },
  {
    id: 'endless-grand-banquet',
    code: 'AN-03',
    name: '极境甜品盛宴',
    subtitle: '多路无尽狂潮 · 难度 III',
    description:
      '甜品要塞化为极境宴会场，北翼、南翼与高空三线同时告急。糖霜加攻、回复奶油与加速带环绕防线，卡娜蕾与拉环将轮番压阵，用 12 人阵型迎战狂潮。',
    stageKind: 'endless',
    recommendedLevel: '精2 Lv.20+',
    cols: 10,
    rows: 6,
    initialCost: 36,
    maxCost: 99,
    costRegenPerSec: 1.6,
    initialLife: 5,
    deploymentLimit: 12,
    terrainTraits: [
      { x: 2, y: 2, trait: 'atk_icing' },
      { x: 6, y: 2, trait: 'heal_cream' },
      { x: 4, y: 4, trait: 'haste_belt' },
    ],
    initialDevices: [
      {
        id: 'dev-an3-candy-bomb',
        type: 'candy_bomb',
        name: '盛宴爆破炸弹',
        description: '消耗 3 DP 引爆，对周围 1.9 格敌人造成 1100 点真实伤害并眩晕 3 秒。',
        gridX: 3,
        gridY: 2,
        triggerCost: 3,
        radius: 1.9,
        power: 1100,
        cooldown: 3,
      },
      {
        id: 'dev-an3-supply',
        type: 'supply_station',
        name: '盛宴补给台',
        description: '持续为周围干员回复生命与技力，也可手动花 4 DP 应急充能。',
        gridX: 5,
        gridY: 2,
        triggerCost: 4,
        radius: 1.6,
        power: 4,
        cooldown: 10,
      },
    ],
    tiles: FORTRESS_TILES,
    routes: FORTRESS_ROUTES,
    spawns: [
      { id: 'an3-w1-north', enemyId: 'enemy-can-biscuit', routeId: 'route-fortress-north', startTime: 2, count: 3, interval: 3.5 },
      { id: 'an3-w1-south', enemyId: 'enemy-gingerbread', routeId: 'route-fortress-south', startTime: 5, count: 3, interval: 4 },
      { id: 'an3-w1-air', enemyId: 'enemy-drone', routeId: 'route-fortress-air', startTime: 11, count: 2, interval: 5 },
    ],
    annihilationRule: {
      difficultyTier: 3,
      difficultyLabel: '难度 III · 极境狂潮',
      resourceFocus: ['module', 'exp', 'skill'],
      mode: 'endless',
      wavePrepIntervalSec: 5,
      escalation: {
        hpPctPerWave: 12,
        atkPctPerWave: 8,
        defPctPerWave: 6,
        moveSpeedPctPerWave: 2,
        maxScale: 5,
      },
      waveTemplates: [
        {
          waveLabel: '狂潮 · 双路压境',
          entries: [
            { enemyId: 'enemy-can-hotpot', routeId: 'route-fortress-north', delaySec: 0, count: 4, interval: 2.5 },
            { enemyId: 'enemy-gingerbread', routeId: 'route-fortress-south', delaySec: 1, count: 4, interval: 2.5 },
            { enemyId: 'enemy-drone', routeId: 'route-fortress-air', delaySec: 3, count: 2, interval: 4 },
          ],
        },
        {
          waveLabel: '狂潮 · 精英统率',
          entries: [
            { enemyId: 'enemy-knight', routeId: 'route-fortress-north', delaySec: 0, count: 2, interval: 5 },
            { enemyId: 'enemy-can-surstromming', routeId: 'route-fortress-south', delaySec: 1.5, count: 4, interval: 3 },
            { enemyId: 'enemy-drone', routeId: 'route-fortress-air', delaySec: 3, count: 3, interval: 3.5 },
          ],
          bossEveryNWaves: 4,
          bossEnemyId: 'enemy-boss-canele',
          bossRouteId: 'route-fortress-south',
        },
        {
          waveLabel: '狂潮 · 终末协奏',
          entries: [
            { enemyId: 'enemy-colossus-mille', routeId: 'route-fortress-north', delaySec: 0, count: 2, interval: 6 },
            { enemyId: 'enemy-frost-royal', routeId: 'route-fortress-south', delaySec: 1, count: 2, interval: 5 },
            { enemyId: 'enemy-drone', routeId: 'route-fortress-air', delaySec: 2, count: 4, interval: 3 },
          ],
          bossEveryNWaves: 3,
          bossEnemyId: 'enemy-boss-ringpull',
          bossRouteId: 'route-fortress-north',
        },
      ],
      killRewardTiers: [
        {
          minKills: 25,
          label: '盛宴入场',
          tokens: 80,
          materials: { 'exp-sweet-deluxe': 1 },
        },
        {
          minKills: 65,
          label: '盛宴主菜',
          tokens: 120,
          materials: { 'exp-sweet-deluxe': 2, 'skill-book-mastery': 1 },
        },
        {
          minKills: 120,
          label: '盛宴华章',
          tokens: 155,
          materials: { 'exp-sweet-deluxe': 2, 'skill-book-mastery': 1, 'module-block': 1 },
        },
        {
          minKills: 180,
          label: '盛宴终章',
          tokens: 185,
          materials: { 'exp-sweet-deluxe': 2, 'skill-book-mastery': 1, 'module-block': 2 },
        },
      ],
      killCap: 200,
    },
  },
];
