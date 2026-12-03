import type {
  BattlefieldDeviceDef,
  StageDef,
  StageDropItem,
  TerrainTraitPlacement,
  TileType,
} from './types';

/**
 * 第二章「赤焰炽邦的甜辣账单」（2-1 ~ 2-10）。
 *
 * 设计说明见 `docs/stages/chapter2-redesign.md`，交付说明见
 * `docs/chapter2-stage-delivery-report.md`。
 *
 * 与第一章的差异：
 * - 主战场是「持续灼烧」（`boiling_oil` 同时烫敌方与我方）与「地热泄压阀门」
 *   （`geothermal_valve`，2-8 / 2-10 的核心交互）；
 * - 新干员一律走卡池，关卡首通奖励**不发** `unlocksOperatorId`，改为代币 /
 *   解锁券 / 材料，让推图收益直接转化成抽卡动力；
 * - 2-5 与 2-10 仍是两个 Boss 关（`enemy-boss-ringpull` / `enemy-boss-salami`）。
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

function decodeTiles(rows: readonly string[]): TileType[][] {
  return rows.map((row, y) => Array.from(row, (glyph, x) => {
    const tile = TILE_GLYPHS[glyph];
    if (!tile) throw new Error(`Unknown stage tile glyph "${glyph}" at ${x},${y}`);
    return tile;
  }));
}

/* ========================================================================== *
 * 奖励：本批不发放干员本体，全部换成代币 / 解锁券 / 材料
 * ========================================================================== */

function drop(materialId: string, chance: number, minCount: number, maxCount: number): StageDropItem {
  return { materialId, chance, minCount, maxCount };
}

const REPEAT_DROPS_BASE: StageDropItem[] = [
  drop('exp-sweet', 0.3, 1, 2),
  drop('skill-book-basic', 0.18, 1, 1),
];

const REPEAT_DROPS_MID: StageDropItem[] = [
  drop('exp-sweet', 0.35, 1, 2),
  drop('skill-book-advanced', 0.14, 1, 1),
  drop('elite-badge-1', 0.08, 1, 1),
];

const REPEAT_DROPS_LATE: StageDropItem[] = [
  drop('exp-sweet-deluxe', 0.22, 1, 1),
  drop('skill-book-mastery', 0.1, 1, 1),
  drop('module-block', 0.08, 1, 1),
  drop('elite-badge-1', 0.1, 1, 1),
];

const FIRST_CLEAR_EARLY: StageDef['firstClearRewards'] = {
  tokens: 180,
  materials: { 'exp-sweet': 4, 'skill-book-basic': 2 },
};

const FIRST_CLEAR_TICKET: StageDef['firstClearRewards'] = {
  tokens: 220,
  unlockTickets: 1,
  materials: { 'exp-sweet': 5, 'skill-book-advanced': 2, 'elite-badge-1': 1 },
};

const FIRST_CLEAR_LATE: StageDef['firstClearRewards'] = {
  tokens: 260,
  materials: { 'exp-sweet-deluxe': 3, 'skill-book-mastery': 1, 'elite-badge-1': 1, 'module-block': 1 },
};

const FIRST_CLEAR_BOSS: StageDef['firstClearRewards'] = {
  tokens: 380,
  unlockTickets: 1,
  materials: { 'exp-sweet-deluxe': 4, 'skill-book-mastery': 2, 'module-block': 2, 'elite-badge-2': 1 },
};

/* ========================================================================== *
 * 装置
 * ========================================================================== */

const VALVE_A: BattlefieldDeviceDef = {
  id: 'dev-ch2-valve-a',
  type: 'geothermal_valve',
  name: '地热泄压阀门',
  description: '消耗 3 点费用喷出冷冽白汽：半径 3.2 内敌人受 500 真实伤害、身上灼烧被浇灭；若命中高压领域，直接中断领域并打入过热虚弱。',
  gridX: 3,
  gridY: 5,
  triggerCost: 3,
  radius: 3.2,
  power: 500,
  cooldown: 12,
};

const VALVE_B: BattlefieldDeviceDef = {
  id: 'dev-ch2-valve-b',
  type: 'geothermal_valve',
  name: '地热泄压阀门',
  description: '副炉东侧的备用手轮。与西侧阀门错开冷却，才能连上两波炉压。',
  gridX: 9,
  gridY: 5,
  triggerCost: 3,
  radius: 3.2,
  power: 500,
  cooldown: 12,
};

const VALVE_C: BattlefieldDeviceDef = {
  id: 'dev-ch2-valve-c',
  type: 'geothermal_valve',
  name: '地热泄压阀门',
  description: '货运竖井旁的总阀，离主炉最近，是压住全图热浪的那一只。',
  gridX: 12,
  gridY: 5,
  triggerCost: 3,
  radius: 3.2,
  power: 500,
  cooldown: 12,
};

const FINALE_VALVE_WEST: BattlefieldDeviceDef = {
  id: 'dev-ch2-finale-valve-w',
  type: 'geothermal_valve',
  name: '祭坛西侧泄压阀',
  description:
    '主炉西侧的手轮。白汽半径 4 格，正好罩住祭坛中段的封锁线——萨拉米被挡在祭坛中段时，拉一下就能撕开他的高压领域。',
  gridX: 8,
  gridY: 4,
  triggerCost: 4,
  radius: 4,
  power: 600,
  cooldown: 16,
};

const FINALE_VALVE_EAST: BattlefieldDeviceDef = {
  id: 'dev-ch2-finale-valve-e',
  type: 'geothermal_valve',
  name: '祭坛东侧泄压阀',
  description:
    '主炉东侧的手轮，与西侧那只隔着祭坛对称。两座阀门交替使用，才接得上萨拉米 22 秒一轮的蓄压节奏。',
  gridX: 12,
  gridY: 4,
  triggerCost: 4,
  radius: 4,
  power: 600,
  cooldown: 16,
};

const RAIL_CRATE_A: BattlefieldDeviceDef = {
  id: 'dev-ch2-rail-crate-a',
  type: 'preset_crate',
  name: '运煤车皮',
  description: '被拉环掀翻在铁道上的煤车，把北轨切成两段。',
  gridX: 6,
  gridY: 1,
};

const RAIL_CRATE_B: BattlefieldDeviceDef = {
  id: 'dev-ch2-rail-crate-b',
  type: 'preset_crate',
  name: '运煤车皮',
  description: '第二截车皮，与第一截一起把北轨封成死路。',
  gridX: 10,
  gridY: 1,
};

const FINALE_SUPPLY: BattlefieldDeviceDef = {
  id: 'dev-ch2-finale-supply',
  type: 'supply_station',
  name: '祭坛边的凉茶摊',
  description: '长老会留在祭坛下的凉茶摊，可花 4 费给周围干员回血回技力。',
  gridX: 4,
  gridY: 4,
  triggerCost: 4,
  radius: 1.8,
  power: 4,
  cooldown: 10,
};

/* ========================================================================== *
 * 地形特性
 * ========================================================================== */

/** 2-1：山道边被炭火烤过的石阶。 */
const FOOTHILL_BURN: TerrainTraitPlacement[] = [
  { x: 2, y: 1, trait: 'burn_caramel' },
  { x: 7, y: 1, trait: 'burn_caramel' },
];

/** 2-3：炭炉街残火，加攻位置留在炉口旁。 */
const FORGE_ATK: TerrainTraitPlacement[] = [
  { x: 2, y: 1, trait: 'atk_icing' },
  { x: 9, y: 1, trait: 'atk_icing' },
];

/** 2-4：沸油长廊。高台上也铺了油，站谁都得带治疗。 */
const CORRIDOR_OIL: TerrainTraitPlacement[] = [
  { x: 2, y: 0, trait: 'boiling_oil' },
  { x: 6, y: 0, trait: 'boiling_oil' },
  { x: 10, y: 0, trait: 'boiling_oil' },
  { x: 2, y: 3, trait: 'boiling_oil' },
  { x: 6, y: 3, trait: 'heal_cream' },
  { x: 10, y: 3, trait: 'boiling_oil' },
  { x: 4, y: 2, trait: 'boiling_oil' },
  { x: 5, y: 2, trait: 'boiling_oil' },
  { x: 7, y: 2, trait: 'boiling_oil' },
  { x: 8, y: 2, trait: 'boiling_oil' },
];

/** 2-6：温室高台被雾罩着，站上去更容易被哨兵点名。 */
const GREENHOUSE_TAUNT: TerrainTraitPlacement[] = [
  { x: 2, y: 0, trait: 'taunt_up' },
  { x: 7, y: 0, trait: 'taunt_up' },
  { x: 3, y: 3, trait: 'heal_cream' },
];

/** 2-7：熔岩长阶。整段陡坡都在冒泡，群奶必须一直在场。 */
const LAVA_STEPS: TerrainTraitPlacement[] = [
  { x: 3, y: 1, trait: 'boiling_oil' },
  { x: 7, y: 1, trait: 'boiling_oil' },
  { x: 11, y: 1, trait: 'boiling_oil' },
  { x: 5, y: 3, trait: 'boiling_oil' },
  { x: 9, y: 3, trait: 'boiling_oil' },
  { x: 12, y: 3, trait: 'boiling_oil' },
  { x: 5, y: 2, trait: 'boiling_oil' },
  { x: 6, y: 2, trait: 'boiling_oil' },
  { x: 9, y: 4, trait: 'boiling_oil' },
];

/** 2-8：副炉房间，炉压在地面上留下的热斑。 */
const FURNACE_ROOM: TerrainTraitPlacement[] = [
  { x: 3, y: 1, trait: 'boiling_oil' },
  { x: 12, y: 1, trait: 'boiling_oil' },
  { x: 3, y: 4, trait: 'boiling_oil' },
  { x: 12, y: 4, trait: 'boiling_oil' },
  { x: 8, y: 6, trait: 'heal_cream' },
  { x: 9, y: 6, trait: 'heal_cream' },
  { x: 5, y: 7, trait: 'boiling_oil' },
  { x: 11, y: 7, trait: 'boiling_oil' },
];

/** 2-9：广场被炮火掀开的地面。 */
const PLAZA_SCORCH: TerrainTraitPlacement[] = [
  { x: 4, y: 1, trait: 'burn_caramel' },
  { x: 12, y: 4, trait: 'burn_caramel' },
  { x: 6, y: 7, trait: 'burn_caramel' },
  { x: 8, y: 3, trait: 'atk_icing' },
  { x: 8, y: 5, trait: 'atk_icing' },
  // 广场正中的凉茶补给点：南线三条路都汇到 (8,4)，守这格的干员能靠它续命。
  { x: 8, y: 4, trait: 'heal_cream' },
];

/** 2-10：祭坛环道。Boss 必经的灼烧带，加两处给玩家反打的加攻格。 */
const FINALE_SCORCH: TerrainTraitPlacement[] = [
  { x: 6, y: 1, trait: 'burn_caramel' },
  { x: 12, y: 1, trait: 'burn_caramel' },
  { x: 6, y: 7, trait: 'boiling_oil' },
  { x: 12, y: 7, trait: 'boiling_oil' },
  { x: 4, y: 4, trait: 'boiling_oil' },
  { x: 13, y: 4, trait: 'boiling_oil' },
  { x: 9, y: 4, trait: 'heal_cream' },
];

/* ========================================================================== *
 * 主线关卡
 * ========================================================================== */

export const CHAPTER2_STAGES: StageDef[] = [
  {
    id: 'stage-2-1',
    code: '2-1',
    name: '焦糖山脚的餐车首航',
    subtitle: '第二章 · 入邦序章',
    description:
      '流动餐车刚拐进炽邦山道，就撞上举着封条的辣油炮。窄路只能过一辆车，先把手推车横过来挡住，再让高台上的伙计把炮口压下去。',
    chapter: 2,
    stageKind: 'main',
    recommendedLevel: 'Lv.10-25',
    beforeScriptId: 'ch2-2-1-before',
    afterScriptId: 'ch2-2-1-after',
    firstClearRewards: FIRST_CLEAR_EARLY,
    repeatRewards: { tokens: 50, drops: REPEAT_DROPS_BASE },
    challengeRule: {
      title: '山道加急',
      description: '运货时限被压短，罐卒的脚步更快，别让它们摸到餐车。',
      enemyMoveSpeedMultiplier: 1.08,
    },
    cols: 10,
    rows: 5,
    initialCost: 16,
    maxCost: 99,
    costRegenPerSec: 1,
    initialLife: 5,
    deploymentLimit: 8,
    terrainTraits: FOOTHILL_BURN,
    tiles: decodeTiles([
      '##HH#HH###',
      'SGGG#GGGGB',
      '##GGGGGGG#',
      '##HH#HH###',
      '##########',
    ]),
    routes: [
      {
        id: 'route-foothill',
        label: '山道',
        isAirRoute: false,
        waypoints: [{ x: 0, y: 1 }, { x: 5, y: 1 }, { x: 5, y: 2 }, { x: 9, y: 1 }],
        checkpoints: [
          { x: 0, y: 1 }, { x: 3, y: 1 }, { x: 3, y: 2 },
          { x: 5, y: 2 }, { x: 5, y: 1 }, { x: 9, y: 1 },
        ],
      },
    ],
    spawns: [
      { id: 'ch2-2-1-w1', enemyId: 'enemy-can-biscuit', routeId: 'route-foothill', startTime: 2, count: 2, interval: 6 },
      { id: 'ch2-2-1-w2', enemyId: 'enemy-can-hotpot', routeId: 'route-foothill', startTime: 14, count: 1, interval: 1 },
      { id: 'ch2-2-1-w3', enemyId: 'enemy-can-biscuit', routeId: 'route-foothill', startTime: 24, count: 3, interval: 5 },
      { id: 'ch2-2-1-w4', enemyId: 'enemy-gingerbread', routeId: 'route-foothill', startTime: 36, count: 2, interval: 5 },
    ],
  },
  {
    id: 'stage-2-2',
    code: '2-2',
    name: '黑椒石阶的古训牌坊',
    subtitle: '第二章 · 双阶梯拦截',
    description:
      '守城女官茴香把牌坊堵成两道石阶：南北各一条冲锋道，最后并在同一座门楼下。高台够得着台阶中段，却覆盖不到门楼——视野要早早分好。',
    chapter: 2,
    stageKind: 'main',
    recommendedLevel: 'Lv.15-30',
    beforeScriptId: 'ch2-2-2-before',
    afterScriptId: 'ch2-2-2-after',
    firstClearRewards: FIRST_CLEAR_EARLY,
    repeatRewards: { tokens: 52, drops: REPEAT_DROPS_BASE },
    challengeRule: {
      title: '古训加码',
      description: '牌坊守军披上重甲：焦糖骑士的护甲更厚，硬啃要多花一倍时间。',
      enemyDefMultiplier: 1.25,
    },
    cols: 11,
    rows: 7,
    initialCost: 20,
    maxCost: 99,
    costRegenPerSec: 1.1,
    initialLife: 5,
    deploymentLimit: 8,
    tiles: decodeTiles([
      '#GGGGBGGGG#',
      '#GGHGGGHGG#',
      '#GGHGGGHGG#',
      '#GGHGGGHGG#',
      '#GGHGGGHGG#',
      '#GGHGGGHGG#',
      'SGGGGGGGGGS',
    ]),
    routes: [
      {
        id: 'route-terrace-west',
        label: '西阶',
        isAirRoute: false,
        waypoints: [{ x: 0, y: 6 }, { x: 1, y: 6 }, { x: 1, y: 0 }, { x: 5, y: 0 }],
        checkpoints: [{ x: 0, y: 6 }, { x: 1, y: 6 }, { x: 1, y: 0 }, { x: 5, y: 0 }],
      },
      {
        id: 'route-terrace-east',
        label: '东阶',
        isAirRoute: false,
        waypoints: [{ x: 10, y: 6 }, { x: 9, y: 6 }, { x: 9, y: 0 }, { x: 5, y: 0 }],
        checkpoints: [{ x: 10, y: 6 }, { x: 9, y: 6 }, { x: 9, y: 0 }, { x: 5, y: 0 }],
      },
    ],
    spawns: [
      { id: 'ch2-2-2-w1', enemyId: 'enemy-can-biscuit', routeId: 'route-terrace-west', startTime: 2, count: 2, interval: 6 },
      { id: 'ch2-2-2-w2', enemyId: 'enemy-gingerbread', routeId: 'route-terrace-east', startTime: 6, count: 2, interval: 6 },
      { id: 'ch2-2-2-w3', enemyId: 'enemy-knight', routeId: 'route-terrace-west', startTime: 18, count: 1, interval: 1 },
      { id: 'ch2-2-2-w4', enemyId: 'enemy-can-biscuit', routeId: 'route-terrace-east', startTime: 24, count: 3, interval: 5 },
      { id: 'ch2-2-2-w5', enemyId: 'enemy-can-hotpot', routeId: 'route-terrace-west', startTime: 34, count: 2, interval: 6 },
    ],
  },
  {
    id: 'stage-2-3',
    code: '2-3',
    name: '哑火的赤铜炭炉街',
    subtitle: '第二章 · 破壳教学',
    description:
      '热封隔热盾兵把炉门焊死在窄街上。刀劈上去只有闷响——这一关要教的是：真空腔怕火候，法伤与真伤才是开壳的钥匙。',
    chapter: 2,
    stageKind: 'main',
    recommendedLevel: 'Lv.20-35',
    beforeScriptId: 'ch2-2-3-before',
    afterScriptId: 'ch2-2-3-after',
    firstClearRewards: FIRST_CLEAR_EARLY,
    repeatRewards: { tokens: 55, drops: REPEAT_DROPS_MID },
    challengeRule: {
      title: '炉口失温',
      description: '炉温骤降，隔热盾兵的外壳更硬，纯物理几乎打不动。',
      enemyDefMultiplier: 1.3,
    },
    cols: 12,
    rows: 5,
    initialCost: 22,
    maxCost: 99,
    costRegenPerSec: 1.1,
    initialLife: 5,
    deploymentLimit: 8,
    terrainTraits: FORGE_ATK,
    tiles: decodeTiles([
      '##HH##HH####',
      'SGGGGG#GGGGB',
      '#####GGGG###',
      '##HH##HH####',
      '############',
    ]),
    routes: [
      {
        id: 'route-forge-street',
        label: '炭炉街',
        isAirRoute: false,
        waypoints: [{ x: 0, y: 1 }, { x: 8, y: 1 }, { x: 11, y: 1 }],
        checkpoints: [
          { x: 0, y: 1 }, { x: 3, y: 1 }, { x: 5, y: 1 },
          { x: 5, y: 2 }, { x: 8, y: 2 }, { x: 8, y: 1 }, { x: 11, y: 1 },
        ],
      },
    ],
    spawns: [
      { id: 'ch2-2-3-w1', enemyId: 'enemy-heat-shield', routeId: 'route-forge-street', startTime: 3, count: 1, interval: 1 },
      { id: 'ch2-2-3-w2', enemyId: 'enemy-can-biscuit', routeId: 'route-forge-street', startTime: 12, count: 3, interval: 5 },
      { id: 'ch2-2-3-w3', enemyId: 'enemy-heat-shield', routeId: 'route-forge-street', startTime: 26, count: 2, interval: 8 },
      { id: 'ch2-2-3-w4', enemyId: 'enemy-can-sardine', routeId: 'route-forge-street', startTime: 40, count: 1, interval: 1 },
      { id: 'ch2-2-3-w5', enemyId: 'enemy-heat-shield', routeId: 'route-forge-street', startTime: 50, count: 1, interval: 1 },
    ],
  },
  {
    id: 'stage-2-4',
    code: '2-4',
    name: '沸油长廊的联防试炼',
    subtitle: '第二章 · 窄桥灼烧',
    description:
      '转运长廊的地面被连锅泼翻的辣油封住，连高台上都溅着滚油。爆椒突击罐会一路撞过来，撞上谁谁就一起辣——治疗必须一直挂着。',
    chapter: 2,
    stageKind: 'main',
    recommendedLevel: 'Lv.25-40',
    beforeScriptId: 'ch2-2-4-before',
    afterScriptId: 'ch2-2-4-after',
    firstClearRewards: FIRST_CLEAR_TICKET,
    repeatRewards: { tokens: 58, drops: REPEAT_DROPS_MID },
    challengeRule: {
      title: '泼油加量',
      description: '突击罐的脚程再快一截，留给治疗抬血的窗口更短。',
      enemyMoveSpeedMultiplier: 1.12,
    },
    cols: 13,
    rows: 5,
    initialCost: 18,
    maxCost: 99,
    costRegenPerSec: 1,
    initialLife: 5,
    deploymentLimit: 8,
    terrainTraits: CORRIDOR_OIL,
    tiles: decodeTiles([
      '##HH##HH##HH#',
      'SGGGG#GGGGGGB',
      '##GGGGGGGGG##',
      '##HH##HH##HH#',
      '#############',
    ]),
    routes: [
      {
        id: 'route-corridor',
        label: '沸油长廊',
        isAirRoute: false,
        waypoints: [{ x: 0, y: 1 }, { x: 6, y: 1 }, { x: 12, y: 1 }],
        checkpoints: [
          { x: 0, y: 1 }, { x: 4, y: 1 }, { x: 4, y: 2 },
          { x: 6, y: 2 }, { x: 6, y: 1 }, { x: 12, y: 1 },
        ],
      },
    ],
    spawns: [
      { id: 'ch2-2-4-w1', enemyId: 'enemy-can-biscuit', routeId: 'route-corridor', startTime: 2, count: 3, interval: 5 },
      { id: 'ch2-2-4-w2', enemyId: 'enemy-chili-rusher', routeId: 'route-corridor', startTime: 14, count: 2, interval: 6 },
      { id: 'ch2-2-4-w3', enemyId: 'enemy-can-hotpot', routeId: 'route-corridor', startTime: 24, count: 2, interval: 6 },
      { id: 'ch2-2-4-w4', enemyId: 'enemy-heat-shield', routeId: 'route-corridor', startTime: 38, count: 1, interval: 1 },
      { id: 'ch2-2-4-w5', enemyId: 'enemy-chili-rusher', routeId: 'route-corridor', startTime: 48, count: 3, interval: 5 },
    ],
  },
  {
    id: 'stage-2-5',
    code: '2-5',
    name: '黑椒铁道：拉环的正式请柬',
    subtitle: '第二章 · 小头目',
    description:
      '拉环如约带着耐热爆弹回来，把运煤高架的两截车皮掀翻在北轨上。双轨只剩南轨能走，头顶还有无人机贴着车厢俯冲——路障和抬头，这一关都要用上。',
    chapter: 2,
    stageKind: 'main',
    recommendedLevel: 'Lv.30-45',
    isBossStage: true,
    beforeScriptId: 'ch2-2-5-before',
    afterScriptId: 'ch2-2-5-after',
    firstClearRewards: FIRST_CLEAR_LATE,
    repeatRewards: { tokens: 66, drops: REPEAT_DROPS_MID },
    challengeRule: {
      title: '双轨同时封锁',
      description: '双轨封锁加剧，最多只能同时部署 6 名干员。',
      deploymentLimitOverride: 6,
    },
    cols: 14,
    rows: 8,
    initialCost: 22,
    maxCost: 99,
    costRegenPerSec: 1.1,
    initialLife: 6,
    deploymentLimit: 8,
    useDynamicPathfinding: true,
    initialCrateStock: 2,
    crateCost: 4,
    initialDevices: [RAIL_CRATE_A, RAIL_CRATE_B],
    tiles: decodeTiles([
      '#HH##HH##HH###',
      'SGGGGGGGGGGGGB',
      '##HH#GG#HH#G##',
      '##HH#GG#HH#G##',
      'SGGGGGGGGGGGGB',
      '##HH#GG#HH#G##',
      '##HH#GG#HH#G##',
      '##############',
    ]),
    routes: [
      {
        id: 'route-rail-north',
        label: '北轨',
        isAirRoute: false,
        waypoints: [{ x: 0, y: 1 }, { x: 13, y: 1 }],
        // 两截车皮把北轨切死，北线必须从 x5 竖井落到南轨，再从 x11 竖井爬回
        checkpoints: [
          { x: 0, y: 1 }, { x: 5, y: 1 }, { x: 5, y: 4 },
          { x: 11, y: 4 }, { x: 11, y: 1 }, { x: 13, y: 1 },
        ],
      },
      {
        id: 'route-rail-south',
        label: '南轨',
        isAirRoute: false,
        waypoints: [{ x: 0, y: 4 }, { x: 13, y: 4 }],
        checkpoints: [{ x: 0, y: 4 }, { x: 6, y: 4 }, { x: 13, y: 4 }],
      },
      {
        id: 'route-rail-air',
        label: '高架空袭',
        isAirRoute: true,
        // 无人机贴着北轨低空掠过咽喉，再从 x11 竖井俯冲南轨
        waypoints: [{ x: 0, y: 1 }, { x: 11, y: 1 }, { x: 11, y: 4 }, { x: 13, y: 4 }],
      },
    ],
    spawns: [
      { id: 'ch2-2-5-w1', enemyId: 'enemy-can-biscuit', routeId: 'route-rail-south', startTime: 2, count: 3, interval: 5 },
      { id: 'ch2-2-5-w2', enemyId: 'enemy-chili-rusher', routeId: 'route-rail-north', startTime: 12, count: 2, interval: 6 },
      { id: 'ch2-2-5-w3', enemyId: 'enemy-drone', routeId: 'route-rail-air', startTime: 20, count: 2, interval: 6 },
      { id: 'ch2-2-5-w4', enemyId: 'enemy-can-hotpot', routeId: 'route-rail-south', startTime: 28, count: 2, interval: 6 },
      { id: 'ch2-2-5-w5', enemyId: 'enemy-boss-ringpull', routeId: 'route-rail-north', startTime: 36, count: 1, interval: 1 },
      { id: 'ch2-2-5-w6', enemyId: 'enemy-chili-rusher', routeId: 'route-rail-south', startTime: 46, count: 2, interval: 5 },
      { id: 'ch2-2-5-w7', enemyId: 'enemy-drone', routeId: 'route-rail-air', startTime: 54, count: 1, interval: 1 },
    ],
  },
  {
    id: 'stage-2-6',
    code: '2-6',
    name: '辣雾温室的偷闲茶歇',
    subtitle: '第二章 · 护点与切后排',
    description:
      '温室里本该是最凉快的地方，却被高压喷汽哨兵围了。它不急着走近，只隔着半条街把白雾喷向高台——灶台一闷，火力就哑。得有人绕过去把它摘掉。',
    chapter: 2,
    stageKind: 'main',
    recommendedLevel: 'Lv.35-50',
    beforeScriptId: 'ch2-2-6-before',
    afterScriptId: 'ch2-2-6-after',
    firstClearRewards: FIRST_CLEAR_LATE,
    repeatRewards: { tokens: 62, drops: REPEAT_DROPS_MID },
    challengeRule: {
      title: '雾锁温室',
      description: '白雾更浓，被喷中的灶台要闷更久才能缓过来。',
      enemyAtkMultiplier: 1.15,
    },
    cols: 13,
    rows: 5,
    initialCost: 22,
    maxCost: 99,
    costRegenPerSec: 1.1,
    initialLife: 6,
    deploymentLimit: 8,
    terrainTraits: GREENHOUSE_TAUNT,
    tiles: decodeTiles([
      '##HH###HH####',
      'SGGG#GGGGGGGB',
      '##GGGGG#GGG##',
      '##HH##HH#####',
      '#############',
    ]),
    routes: [
      {
        id: 'route-greenhouse',
        label: '温室回廊',
        isAirRoute: false,
        waypoints: [{ x: 0, y: 1 }, { x: 5, y: 1 }, { x: 12, y: 1 }],
        checkpoints: [
          { x: 0, y: 1 }, { x: 3, y: 1 }, { x: 3, y: 2 },
          { x: 5, y: 2 }, { x: 5, y: 1 }, { x: 12, y: 1 },
        ],
      },
    ],
    spawns: [
      { id: 'ch2-2-6-w1', enemyId: 'enemy-can-biscuit', routeId: 'route-greenhouse', startTime: 2, count: 3, interval: 5 },
      { id: 'ch2-2-6-w2', enemyId: 'enemy-steam-sentry', routeId: 'route-greenhouse', startTime: 12, count: 1, interval: 1 },
      { id: 'ch2-2-6-w3', enemyId: 'enemy-drone', routeId: 'route-greenhouse', startTime: 22, count: 2, interval: 6 },
      { id: 'ch2-2-6-w4', enemyId: 'enemy-steam-sentry', routeId: 'route-greenhouse', startTime: 32, count: 2, interval: 7 },
      { id: 'ch2-2-6-w5', enemyId: 'enemy-can-hotpot', routeId: 'route-greenhouse', startTime: 44, count: 2, interval: 6 },
      { id: 'ch2-2-6-w6', enemyId: 'enemy-steam-sentry', routeId: 'route-greenhouse', startTime: 54, count: 1, interval: 1 },
    ],
  },
  {
    id: 'stage-2-7',
    code: '2-7',
    name: '熔岩阶梯与甜辣新方',
    subtitle: '第二章 · 灼热承压',
    description:
      '上大炉堂只剩一条熔岩长阶，石缝里到处在冒泡。护送药膳车往上走，等于把整支队伍泡在滚汤里——这一关拼的不是输出，是谁能把血线一直抬住。',
    chapter: 2,
    stageKind: 'main',
    recommendedLevel: 'Lv.40-55',
    beforeScriptId: 'ch2-2-7-before',
    afterScriptId: 'ch2-2-7-after',
    firstClearRewards: FIRST_CLEAR_TICKET,
    repeatRewards: { tokens: 68, drops: REPEAT_DROPS_LATE },
    challengeRule: {
      title: '炉压爬升',
      description: '阶梯温度再抬一档，烫伤更狠，治疗必须提前铺开。',
      enemyHpMultiplier: 1.12,
    },
    cols: 14,
    rows: 6,
    initialCost: 24,
    maxCost: 99,
    costRegenPerSec: 1.2,
    initialLife: 6,
    deploymentLimit: 8,
    terrainTraits: LAVA_STEPS,
    tiles: decodeTiles([
      '##HH####HH####',
      'SGGGGGGGGGGGGB',
      '#HH#GHH#GHH###',
      'SGGGGGGGGGGGGB',
      '###HH####HH###',
      '##############',
    ]),
    routes: [
      {
        id: 'route-lava-north',
        label: '北段长阶',
        isAirRoute: false,
        waypoints: [{ x: 0, y: 1 }, { x: 8, y: 1 }, { x: 13, y: 1 }],
        // 北段在 x4 下沉、穿半条南阶、再从 x8 爬回——一条 Z 形长路
        checkpoints: [
          { x: 0, y: 1 }, { x: 4, y: 1 }, { x: 4, y: 3 },
          { x: 8, y: 3 }, { x: 8, y: 1 }, { x: 13, y: 1 },
        ],
      },
      {
        id: 'route-lava-south',
        label: '南段长阶',
        isAirRoute: false,
        waypoints: [{ x: 0, y: 3 }, { x: 13, y: 3 }],
        checkpoints: [{ x: 0, y: 3 }, { x: 3, y: 3 }, { x: 12, y: 3 }, { x: 13, y: 3 }],
      },
    ],
    spawns: [
      { id: 'ch2-2-7-w1', enemyId: 'enemy-can-biscuit', routeId: 'route-lava-north', startTime: 2, count: 3, interval: 5 },
      { id: 'ch2-2-7-w2', enemyId: 'enemy-chili-rusher', routeId: 'route-lava-south', startTime: 12, count: 2, interval: 6 },
      { id: 'ch2-2-7-w3', enemyId: 'enemy-heat-shield', routeId: 'route-lava-north', startTime: 22, count: 1, interval: 1 },
      { id: 'ch2-2-7-w4', enemyId: 'enemy-steam-sentry', routeId: 'route-lava-south', startTime: 32, count: 2, interval: 7 },
      { id: 'ch2-2-7-w5', enemyId: 'enemy-chili-rusher', routeId: 'route-lava-north', startTime: 42, count: 2, interval: 5 },
      { id: 'ch2-2-7-w6', enemyId: 'enemy-heat-shield', routeId: 'route-lava-south', startTime: 54, count: 2, interval: 8 },
      { id: 'ch2-2-7-w7', enemyId: 'enemy-can-sardine', routeId: 'route-lava-north', startTime: 66, count: 2, interval: 6 },
    ],
  },
  {
    id: 'stage-2-8',
    code: '2-8',
    name: '失控的万味副炉',
    subtitle: '第二章 · 泄压装置教学',
    description:
      '罐头工兵把古代管道接错了，副炉的压力顺着地面往上涨。房间里三只手轮是唯一的出口：白汽能压住热浪，也能把敌人的甲壳冲开一道口子。',
    chapter: 2,
    stageKind: 'main',
    recommendedLevel: 'Lv.45-60',
    beforeScriptId: 'ch2-2-8-before',
    afterScriptId: 'ch2-2-8-after',
    firstClearRewards: FIRST_CLEAR_LATE,
    repeatRewards: { tokens: 74, drops: REPEAT_DROPS_LATE },
    challengeRule: {
      title: '阀门迟滞',
      description: '手轮被锈住，冷却时间翻倍——同一只手轮撑不住两波炉压。',
      enemyHpMultiplier: 1.1,
      deploymentLimitOverride: 7,
    },
    cols: 16,
    rows: 10,
    initialCost: 30,
    maxCost: 99,
    costRegenPerSec: 1.3,
    initialLife: 7,
    deploymentLimit: 8,
    useDynamicPathfinding: true,
    initialCrateStock: 2,
    crateCost: 4,
    terrainTraits: FURNACE_ROOM,
    initialDevices: [VALVE_A, VALVE_B, VALVE_C],
    tiles: decodeTiles([
      '#HH##HH##HH##HH#',
      'SGGGGGGGGGGGGGGB',
      '##HH#GG#HH#GG#H#',
      '##HH#GG#HH#GG#H#',
      'SGGGGGGGGGGGGGGB',
      '##HH#GG#HH#GG#H#',
      '##HH#GG#HH#GG#H#',
      '##SGGGGGGGGGGG##',
      '################',
      '################',
    ]),
    routes: [
      {
        id: 'route-furnace-north',
        label: '北街',
        isAirRoute: false,
        waypoints: [{ x: 0, y: 1 }, { x: 15, y: 1 }],
        checkpoints: [{ x: 0, y: 1 }, { x: 6, y: 1 }, { x: 11, y: 1 }, { x: 15, y: 1 }],
      },
      {
        id: 'route-furnace-south',
        label: '南街',
        isAirRoute: false,
        waypoints: [{ x: 0, y: 4 }, { x: 15, y: 4 }],
        checkpoints: [{ x: 0, y: 4 }, { x: 6, y: 4 }, { x: 11, y: 4 }, { x: 15, y: 4 }],
      },
      {
        id: 'route-furnace-freight',
        label: '货运竖井',
        isAirRoute: false,
        waypoints: [{ x: 2, y: 7 }, { x: 15, y: 4 }],
        // 货运线自己到不了蓝门，必须借 x5/x6 或 x11/x12 竖井上到南街
        checkpoints: [
          { x: 2, y: 7 }, { x: 5, y: 7 }, { x: 5, y: 4 },
          { x: 11, y: 4 }, { x: 15, y: 4 },
        ],
      },
    ],
    spawns: [
      { id: 'ch2-2-8-w1', enemyId: 'enemy-can-biscuit', routeId: 'route-furnace-north', startTime: 2, count: 3, interval: 5 },
      { id: 'ch2-2-8-w2', enemyId: 'enemy-heat-shield', routeId: 'route-furnace-south', startTime: 10, count: 1, interval: 1 },
      { id: 'ch2-2-8-w3', enemyId: 'enemy-can-biscuit', routeId: 'route-furnace-freight', startTime: 18, count: 3, interval: 5 },
      { id: 'ch2-2-8-w4', enemyId: 'enemy-can-sardine', routeId: 'route-furnace-north', startTime: 26, count: 2, interval: 6 },
      { id: 'ch2-2-8-w5', enemyId: 'enemy-steam-sentry', routeId: 'route-furnace-south', startTime: 34, count: 2, interval: 7 },
      { id: 'ch2-2-8-w6', enemyId: 'enemy-chili-rusher', routeId: 'route-furnace-freight', startTime: 42, count: 2, interval: 5 },
      { id: 'ch2-2-8-w7', enemyId: 'enemy-heat-shield', routeId: 'route-furnace-north', startTime: 52, count: 1, interval: 8 },
      { id: 'ch2-2-8-w8', enemyId: 'enemy-can-sardine', routeId: 'route-furnace-south', startTime: 62, count: 2, interval: 6 },
      { id: 'ch2-2-8-w9', enemyId: 'enemy-steam-sentry', routeId: 'route-furnace-north', startTime: 72, count: 2, interval: 7 },
    ],
  },
  {
    id: 'stage-2-9',
    code: '2-9',
    name: '铁皮压力釜的围城',
    subtitle: '第二章 · 决战前哨',
    description:
      '赤焰广场东南北三个入口同时压进来，头顶还有无人机越墙渗透。常规阵容到这一关必须成型：多线布防、重装换防、清场，一个都不能少。',
    chapter: 2,
    stageKind: 'main',
    recommendedLevel: 'Lv.50-65',
    beforeScriptId: 'ch2-2-9-before',
    afterScriptId: 'ch2-2-9-after',
    firstClearRewards: FIRST_CLEAR_LATE,
    repeatRewards: { tokens: 80, drops: REPEAT_DROPS_LATE },
    challengeRule: {
      title: '三面合围',
      description: '围城部队提前展开，第一波就压上来，没有慢慢热身的余地。',
      enemyMoveSpeedMultiplier: 1.08,
      deploymentLimitOverride: 7,
    },
    cols: 17,
    rows: 9,
    initialCost: 32,
    maxCost: 99,
    costRegenPerSec: 1.3,
    initialLife: 8,
    deploymentLimit: 8,
    useDynamicPathfinding: true,
    initialCrateStock: 2,
    crateCost: 4,
    terrainTraits: PLAZA_SCORCH,
    tiles: decodeTiles([
      '##HH###HH###HH###',
      'SGGGGGGGGGGGGGGGB',
      '##HH#GG#HH#GG#HH#',
      '##HH#GG#HH#GG#HH#',
      'SGGGGGGGGGGGGGGGB',
      '##HH#GG#HH#GG#HH#',
      '##HH#GG#HH#GG#HH#',
      '###SGGGGGGGGGG###',
      '#################',
    ]),
    routes: [
      {
        id: 'route-plaza-north',
        label: '北入口',
        isAirRoute: false,
        waypoints: [{ x: 0, y: 1 }, { x: 16, y: 1 }],
        checkpoints: [{ x: 0, y: 1 }, { x: 5, y: 1 }, { x: 10, y: 1 }, { x: 16, y: 1 }],
      },
      {
        id: 'route-plaza-south',
        label: '南入口',
        isAirRoute: false,
        waypoints: [{ x: 0, y: 4 }, { x: 16, y: 4 }],
        checkpoints: [{ x: 0, y: 4 }, { x: 8, y: 4 }, { x: 16, y: 4 }],
      },
      {
        id: 'route-plaza-underground',
        label: '地下车道',
        isAirRoute: false,
        waypoints: [{ x: 3, y: 7 }, { x: 16, y: 4 }],
        checkpoints: [{ x: 3, y: 7 }, { x: 8, y: 7 }, { x: 8, y: 4 }, { x: 16, y: 4 }],
      },
      {
        id: 'route-plaza-air',
        label: '越墙空袭',
        isAirRoute: true,
        waypoints: [{ x: 0, y: 1 }, { x: 12, y: 1 }, { x: 12, y: 4 }, { x: 16, y: 4 }],
      },
    ],
    spawns: [
      { id: 'ch2-2-9-w1', enemyId: 'enemy-can-biscuit', routeId: 'route-plaza-north', startTime: 2, count: 3, interval: 4 },
      { id: 'ch2-2-9-w2', enemyId: 'enemy-chili-rusher', routeId: 'route-plaza-south', startTime: 6, count: 2, interval: 5 },
      { id: 'ch2-2-9-w3', enemyId: 'enemy-can-biscuit', routeId: 'route-plaza-underground', startTime: 12, count: 2, interval: 5 },
      { id: 'ch2-2-9-w4', enemyId: 'enemy-drone', routeId: 'route-plaza-air', startTime: 18, count: 2, interval: 6 },
      { id: 'ch2-2-9-w5', enemyId: 'enemy-heat-shield', routeId: 'route-plaza-north', startTime: 24, count: 1, interval: 8 },
      { id: 'ch2-2-9-w6', enemyId: 'enemy-steam-sentry', routeId: 'route-plaza-south', startTime: 32, count: 2, interval: 7 },
      { id: 'ch2-2-9-w7', enemyId: 'enemy-knight', routeId: 'route-plaza-underground', startTime: 40, count: 1, interval: 1 },
      { id: 'ch2-2-9-w8', enemyId: 'enemy-chili-rusher', routeId: 'route-plaza-north', startTime: 48, count: 2, interval: 5 },
      { id: 'ch2-2-9-w9', enemyId: 'enemy-drone', routeId: 'route-plaza-air', startTime: 56, count: 2, interval: 6 },
      { id: 'ch2-2-9-w10', enemyId: 'enemy-heat-shield', routeId: 'route-plaza-south', startTime: 64, count: 2, interval: 20 },
    ],
  },
  {
    id: 'stage-2-10',
    code: '2-10',
    name: '赤焰主炉：高压釜的终末菜单',
    subtitle: '第二章 · 关底 Boss',
    description:
      '祭坛中央，萨拉米把 121℃ 的压力表拧到红区。双肩烟囱一响，全场开始蒸——两座泄压阀门是唯一能刺穿那层领域的办法，而破防窗口只有几秒。',
    chapter: 2,
    stageKind: 'main',
    recommendedLevel: 'Lv.55-70',
    isBossStage: true,
    beforeScriptId: 'ch2-2-10-before',
    afterScriptId: 'ch2-2-10-after',
    firstClearRewards: FIRST_CLEAR_BOSS,
    repeatRewards: { tokens: 95, drops: REPEAT_DROPS_LATE },
    challengeRule: {
      title: '压力表锁死',
      description: '领域蓄压更快、破防窗口更短，抢阀门的手要更紧。',
      enemyHpMultiplier: 1.15,
      enemyAtkMultiplier: 1.1,
    },
    cols: 18,
    rows: 11,
    initialCost: 40,
    maxCost: 99,
    costRegenPerSec: 1.35,
    initialLife: 8,
    deploymentLimit: 8,
    useDynamicPathfinding: true,
    initialCrateStock: 2,
    crateCost: 4,
    terrainTraits: FINALE_SCORCH,
    initialDevices: [FINALE_VALVE_WEST, FINALE_VALVE_EAST, FINALE_SUPPLY],
    tiles: decodeTiles([
      '###HH####HH####HH#',
      'SGGGGGGGGGGGGGGGGB',
      '##HH#GG#HH#GG#HH##',
      '##HH#GG#HH#GG#HH##',
      '##GGGGGGGGGGGGGG##',
      '##HH#GG#HH#GG#HH##',
      '##HH#GG#HH#GG#HH##',
      'SGGGGGGGGGGGGGGGGB',
      '##HH#GG#HH#GG#HH##',
      '##################',
      '##################',
    ]),
    routes: [
      {
        id: 'route-finale-north',
        label: '北祭道',
        isAirRoute: false,
        waypoints: [{ x: 0, y: 1 }, { x: 17, y: 1 }],
        checkpoints: [{ x: 0, y: 1 }, { x: 6, y: 1 }, { x: 12, y: 1 }, { x: 17, y: 1 }],
      },
      {
        id: 'route-finale-south',
        label: '南祭道',
        isAirRoute: false,
        waypoints: [{ x: 0, y: 7 }, { x: 17, y: 7 }],
        checkpoints: [{ x: 0, y: 7 }, { x: 6, y: 7 }, { x: 12, y: 7 }, { x: 17, y: 7 }],
      },
      {
        id: 'route-finale-choir',
        label: '环道空巡',
        isAirRoute: true,
        // 无人机从南祭道起飞，沿中央环道压进祭坛中段，再顺着北祭道末段扫出去——
        // 整条航线的最后 4 格正好落在东侧高台的防空火网里。
        waypoints: [
          { x: 0, y: 7 }, { x: 6, y: 7 }, { x: 6, y: 4 },
          { x: 10, y: 4 }, { x: 10, y: 1 }, { x: 17, y: 1 },
        ],
      },
    ],
    spawns: [
      { id: 'ch2-2-10-w1', enemyId: 'enemy-can-sardine', routeId: 'route-finale-north', startTime: 2, count: 1, interval: 6 },
      { id: 'ch2-2-10-w2', enemyId: 'enemy-chili-rusher', routeId: 'route-finale-south', startTime: 8, count: 2, interval: 5 },
      { id: 'ch2-2-10-w3', enemyId: 'enemy-drone', routeId: 'route-finale-choir', startTime: 16, count: 2, interval: 6 },
      { id: 'ch2-2-10-w4', enemyId: 'enemy-heat-shield', routeId: 'route-finale-north', startTime: 22, count: 1, interval: 8 },
      { id: 'ch2-2-10-w5', enemyId: 'enemy-steam-sentry', routeId: 'route-finale-south', startTime: 30, count: 2, interval: 7 },
      { id: 'ch2-2-10-boss', enemyId: 'enemy-boss-salami', routeId: 'route-finale-north', startTime: 36, count: 1, interval: 1 },
      { id: 'ch2-2-10-w6', enemyId: 'enemy-chili-rusher', routeId: 'route-finale-south', startTime: 46, count: 2, interval: 5 },
      { id: 'ch2-2-10-w7', enemyId: 'enemy-heat-shield', routeId: 'route-finale-north', startTime: 56, count: 1, interval: 8 },
      { id: 'ch2-2-10-w8', enemyId: 'enemy-drone', routeId: 'route-finale-choir', startTime: 64, count: 2, interval: 6 },
      { id: 'ch2-2-10-w9', enemyId: 'enemy-can-sardine', routeId: 'route-finale-north', startTime: 72, count: 2, interval: 6 },
    ],
  },
];

export const CHAPTER2_STAGE_MAP: Record<string, StageDef> = Object.fromEntries(
  CHAPTER2_STAGES.map((stage) => [stage.id, stage]),
);
