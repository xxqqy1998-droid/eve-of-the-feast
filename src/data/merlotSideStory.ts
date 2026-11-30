import merlotStoryCoverUrl from '../assets/characters/merlot/story_cover.webp';
import type { EnemyRoute, SideStoryDef, StageDef, TheaterScriptDef, TileType } from './types';

export const MERLOT_SIDE_STORY_ID = 'side-story-merlot';

function buildCellarTiles(variant: 'corridor' | 'steam' | 'courtyard'): TileType[][] {
  if (variant === 'corridor') {
    return [
      ['wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall'],
      ['spawn', 'ground', 'ground', 'ground', 'high', 'high', 'ground', 'ground', 'ground', 'goal'],
      ['wall', 'wall', 'high', 'ground', 'ground', 'ground', 'ground', 'high', 'wall', 'wall'],
      ['spawn', 'ground', 'ground', 'ground', 'high', 'high', 'ground', 'ground', 'ground', 'goal'],
      ['wall', 'wall', 'high', 'high', 'ground', 'ground', 'high', 'high', 'wall', 'wall'],
      ['wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall'],
    ];
  }
  if (variant === 'steam') {
    return [
      ['wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall'],
      ['spawn', 'ground', 'ground', 'high', 'high', 'ground', 'ground', 'ground', 'ground', 'goal'],
      ['wall', 'wall', 'ground', 'ground', 'ground', 'ground', 'high', 'high', 'wall', 'wall'],
      ['spawn', 'ground', 'ground', 'high', 'high', 'ground', 'ground', 'ground', 'ground', 'goal'],
      ['wall', 'wall', 'wall', 'ground', 'ground', 'ground', 'high', 'wall', 'wall', 'wall'],
      ['wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall'],
    ];
  }
  return [
    ['wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall'],
    ['spawn', 'ground', 'ground', 'ground', 'high', 'high', 'ground', 'ground', 'ground', 'goal'],
    ['wall', 'high', 'ground', 'ground', 'ground', 'ground', 'ground', 'high', 'ground', 'wall'],
    ['spawn', 'ground', 'ground', 'high', 'ground', 'ground', 'high', 'ground', 'ground', 'goal'],
    ['wall', 'wall', 'high', 'high', 'ground', 'ground', 'high', 'high', 'wall', 'wall'],
    ['wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall'],
  ];
}

function cellarRoutes(variant: 'corridor' | 'steam' | 'courtyard'): EnemyRoute[] {
  if (variant === 'corridor') {
    return [
      {
        id: 'ms-north',
        label: '北侧石阶',
        isAirRoute: false,
        waypoints: [
          { x: 0, y: 1 }, { x: 3, y: 1 }, { x: 3, y: 2 }, { x: 6, y: 2 }, { x: 6, y: 1 }, { x: 9, y: 1 },
        ],
      },
      {
        id: 'ms-south',
        label: '南侧酒窖',
        isAirRoute: false,
        waypoints: [
          { x: 0, y: 3 }, { x: 3, y: 3 }, { x: 3, y: 2 }, { x: 6, y: 2 }, { x: 6, y: 3 }, { x: 9, y: 3 },
        ],
      },
    ];
  }
  if (variant === 'steam') {
    return [
      {
        id: 'ms-north',
        label: '北侧蒸汽道',
        isAirRoute: false,
        waypoints: [
          { x: 0, y: 1 }, { x: 2, y: 1 }, { x: 2, y: 2 }, { x: 5, y: 2 }, { x: 5, y: 1 }, { x: 9, y: 1 },
        ],
      },
      {
        id: 'ms-south',
        label: '南侧铁闸道',
        isAirRoute: false,
        waypoints: [
          { x: 0, y: 3 }, { x: 2, y: 3 }, { x: 2, y: 2 }, { x: 5, y: 2 }, { x: 5, y: 3 }, { x: 9, y: 3 },
        ],
      },
    ];
  }
  return [
    {
      id: 'ms-north',
      label: '北侧小巷',
      isAirRoute: false,
      waypoints: [
        { x: 0, y: 1 }, { x: 3, y: 1 }, { x: 3, y: 2 }, { x: 6, y: 2 }, { x: 6, y: 1 }, { x: 9, y: 1 },
      ],
    },
    {
      id: 'ms-south',
      label: '南侧庭院',
      isAirRoute: false,
      waypoints: [
        { x: 0, y: 3 }, { x: 2, y: 3 }, { x: 2, y: 2 }, { x: 5, y: 2 }, { x: 5, y: 3 }, { x: 9, y: 3 },
      ],
    },
  ];
}

export const MERLOT_SIDE_STORY_STAGES: StageDef[] = [
  {
    id: 'stage-ms-1',
    code: 'MS-1',
    name: '潮湿石阶与偷喝的修女',
    subtitle: '梅洛故事集 · 第一幕',
    description:
      '发酵湿地圣酵母老修道院的石阶地窖。偷喝新酿果酒而晕乎乎的梅洛，正懒洋洋地替睡着的老酒桶驱赶趁夜钻进来的野生小怪。',
    chapter: 1,
    stageKind: 'side-story',
    sideStoryId: MERLOT_SIDE_STORY_ID,
    trialOperatorId: 'op-merlot',
    recommendedLevel: 'Lv.15-25',
    beforeScriptId: 'ms-1-before',
    afterScriptId: 'ms-1-after',
    firstClearRewards: {
      tokens: 200,
      materials: { 'exp-sweet-deluxe': 2, 'skill-book-advanced': 2, 'trust-gift': 2 },
    },
    repeatRewards: { tokens: 55, drops: [] },
    cols: 10,
    rows: 6,
    initialCost: 30,
    maxCost: 99,
    costRegenPerSec: 1.15,
    initialLife: 5,
    tiles: buildCellarTiles('corridor'),
    routes: cellarRoutes('corridor'),
    terrainTraits: [
      { x: 4, y: 1, trait: 'atk_icing' },
      { x: 4, y: 3, trait: 'atk_icing' },
    ],
    spawns: [
      { id: 'ms1-w1', enemyId: 'enemy-marshmallow-puff', routeId: 'ms-north', startTime: 2, count: 4, interval: 2.8 },
      { id: 'ms1-w2', enemyId: 'enemy-marshmallow-puff', routeId: 'ms-south', startTime: 6, count: 4, interval: 2.8 },
      { id: 'ms1-w3', enemyId: 'enemy-gingerbread', routeId: 'ms-north', startTime: 16, count: 3, interval: 3.5 },
      { id: 'ms1-w4', enemyId: 'enemy-can-biscuit', routeId: 'ms-south', startTime: 22, count: 3, interval: 3.5 },
    ],
  },
  {
    id: 'stage-ms-2',
    code: 'MS-2',
    name: '高温灭菌的铁皮风',
    subtitle: '梅洛故事集 · 第二幕',
    description:
      '罐头军团带着蒸汽锅炉闯入修道院地窖，试图把百年母菌全部灭菌封罐。沙丁鱼列队罐顶着厚重铁壳撞开石门，梅洛抱紧醒发壶迎了上去。',
    chapter: 1,
    stageKind: 'side-story',
    sideStoryId: MERLOT_SIDE_STORY_ID,
    trialOperatorId: 'op-merlot',
    recommendedLevel: 'Lv.25-35',
    beforeScriptId: 'ms-2-before',
    afterScriptId: 'ms-2-after',
    firstClearRewards: {
      tokens: 240,
      materials: { 'exp-sweet-deluxe': 3, 'skill-book-advanced': 3, 'module-block': 2 },
    },
    repeatRewards: { tokens: 65, drops: [] },
    cols: 10,
    rows: 6,
    initialCost: 32,
    maxCost: 99,
    costRegenPerSec: 1.2,
    initialLife: 5,
    tiles: buildCellarTiles('steam'),
    routes: cellarRoutes('steam'),
    terrainTraits: [
      { x: 3, y: 1, trait: 'atk_icing' },
      { x: 4, y: 1, trait: 'atk_icing' },
      { x: 3, y: 2, trait: 'burn_caramel' },
      { x: 4, y: 2, trait: 'burn_caramel' },
    ],
    spawns: [
      { id: 'ms2-w1', enemyId: 'enemy-can-biscuit', routeId: 'ms-north', startTime: 2, count: 3, interval: 3 },
      { id: 'ms2-w2', enemyId: 'enemy-can-sardine', routeId: 'ms-north', startTime: 9, count: 2, interval: 5.5 },
      { id: 'ms2-w3', enemyId: 'enemy-can-sardine', routeId: 'ms-south', startTime: 16, count: 2, interval: 5.5 },
      { id: 'ms2-w4', enemyId: 'enemy-can-hotpot', routeId: 'ms-south', startTime: 24, count: 2, interval: 5 },
    ],
  },
  {
    id: 'stage-ms-3',
    code: 'MS-3',
    name: '装进瓶里的余温',
    subtitle: '梅洛故事集 · 终幕',
    description:
      '抱着最后一罐母菌壶南逃的梅洛，循着麦香跌进糖霜边境的老字号甜品屋。次日罐头追兵堵住后门庭院，店长与甜品小队站到了她的身旁。',
    chapter: 1,
    stageKind: 'side-story',
    sideStoryId: MERLOT_SIDE_STORY_ID,
    trialOperatorId: 'op-merlot',
    recommendedLevel: 'Lv.30-45',
    isBossStage: true,
    beforeScriptId: 'ms-3-before',
    afterScriptId: 'ms-3-after',
    firstClearRewards: {
      tokens: 300,
      materials: { 'skill-book-mastery': 2, 'module-block-refined': 1, 'trust-gift-deluxe': 1 },
    },
    repeatRewards: { tokens: 80, drops: [] },
    cols: 10,
    rows: 6,
    initialCost: 34,
    maxCost: 99,
    costRegenPerSec: 1.25,
    initialLife: 5,
    tiles: buildCellarTiles('courtyard'),
    routes: cellarRoutes('courtyard'),
    terrainTraits: [
      { x: 4, y: 1, trait: 'atk_icing' },
      { x: 5, y: 1, trait: 'atk_icing' },
    ],
    spawns: [
      { id: 'ms3-w1', enemyId: 'enemy-can-biscuit', routeId: 'ms-north', startTime: 2, count: 4, interval: 2.5 },
      { id: 'ms3-w2', enemyId: 'enemy-can-surstromming', routeId: 'ms-south', startTime: 8, count: 3, interval: 4 },
      { id: 'ms3-w3', enemyId: 'enemy-can-sardine', routeId: 'ms-north', startTime: 16, count: 3, interval: 4.5 },
      { id: 'ms3-w4', enemyId: 'enemy-can-hotpot', routeId: 'ms-south', startTime: 22, count: 2, interval: 5 },
      { id: 'ms3-w5', enemyId: 'enemy-knight', routeId: 'ms-north', startTime: 30, count: 2, interval: 6 },
    ],
  },
];

export const MERLOT_SIDE_STORY: SideStoryDef = {
  id: MERLOT_SIDE_STORY_ID,
  title: '地窖里的微醺祈祷',
  subtitle: '醉酿·梅洛 个人故事集',
  description:
    '从发酵湿地圣酵母老修道院的潮湿石阶，到糖霜边境飘着麦香的甜品屋后门——跟随微醺修女梅洛的三幕回忆，见证她怀里那壶百年母菌如何保住最后一点手工温度。',
  operatorId: 'op-merlot',
  coverUrl: merlotStoryCoverUrl,
  accentColor: '#9333EA',
  unlockCondition: {
    kind: 'operator-owned',
    operatorId: 'op-merlot',
    hint: '需先获得「醉酿·梅洛」（常驻池低概率招募，或用通用解锁券开启专属 UP 池获得）',
  },
  stages: MERLOT_SIDE_STORY_STAGES,
};

export const MERLOT_SIDE_STORY_SCRIPTS: TheaterScriptDef[] = [
  {
    id: 'ms-1-before',
    title: 'MS-1 战前 · 偷喝果酒的守窖人',
    chapter: 1,
    sideStoryId: MERLOT_SIDE_STORY_ID,
    stageId: 'stage-ms-1',
    timing: 'before',
    backdrop: 'frost-border-gate',
    summary: '发酵湿地老修道院地窖内，梅洛因为贪嘴偷喝果酒而体温升高，迷糊间滑落了一侧肩带，却还认真替老酒桶驱赶偷吃酵母的小怪。',
    lines: [
      {
        id: 'ms1-b-1',
        speakerId: 'op-merlot',
        speakerName: '醉酿·梅洛',
        side: 'left',
        expression: 'normal',
        text: '唔……才偷喝了半勺还没封桶的蓝纹果酒，怎么地窖里又这么闷热了呀……',
        highlightTag: '发酵湿地 · 圣酵母地窖',
      },
      {
        id: 'ms1-b-2',
        speakerId: 'op-merlot',
        speakerName: '醉酿·梅洛',
        side: 'left',
        expression: 'surprised',
        text: '啊，肩带又滑下来了……算了，反正地窖里只有老酒桶和这些偷嘴的棉花糖小贼，懒得重新系啦。',
      },
      {
        id: 'ms1-b-3',
        speakerId: 'op-merlot',
        speakerName: '醉酿·梅洛',
        side: 'left',
        expression: 'focus',
        text: '听好哦，这排百年母菌可是要留到明年圣夜开封的——想靠近一步，就先尝尝我壶里的酸蚀气泡吧。',
      },
    ],
  },
  {
    id: 'ms-1-after',
    title: 'MS-1 战后 · 藏进头纱下的微醺',
    chapter: 1,
    sideStoryId: MERLOT_SIDE_STORY_ID,
    stageId: 'stage-ms-1',
    timing: 'after',
    backdrop: 'frost-border-gate',
    summary: '赶走偷嘴小怪后，梅洛打着哈欠把长头纱拉下来遮住日光，抱着微微发热的醒发壶靠在酒桶边打盹。',
    lines: [
      {
        id: 'ms1-a-1',
        speakerId: 'op-merlot',
        speakerName: '醉酿·梅洛',
        side: 'left',
        expression: 'happy',
        text: '呼……搞定啦。长头纱盖好，太阳照不到酵母菌，我也能顺便眯一小会儿……',
      },
      {
        id: 'ms1-a-2',
        speakerId: 'op-merlot',
        speakerName: '醉酿·梅洛',
        side: 'left',
        expression: 'normal',
        text: '不过……刚才石阶尽头好像有奇怪的蒸汽声和铁皮味飘过来。大概只是风吧……呼唔~',
      },
    ],
  },
  {
    id: 'ms-2-before',
    title: 'MS-2 战前 · 高温灭菌令',
    chapter: 1,
    sideStoryId: MERLOT_SIDE_STORY_ID,
    stageId: 'stage-ms-2',
    timing: 'before',
    backdrop: 'border-outpost-night',
    summary: '罐头军团带着蒸汽灭菌炉闯入老修道院，宣称天然发酵属于“腐败隐患”。梅洛清醒了几分，死死抱住最后一罐母菌壶。',
    lines: [
      {
        id: 'ms2-b-1',
        speakerId: 'enemy-can-sardine',
        speakerName: '罐头灭菌小队',
        side: 'right',
        expression: 'focus',
        text: '检测到高活性野生菌群！立刻启动高温巴氏灭菌程序，把整座地窖封装进铁罐！',
        highlightTag: '灭菌危机',
      },
      {
        id: 'ms2-b-2',
        speakerId: 'op-merlot',
        speakerName: '醉酿·梅洛',
        side: 'left',
        expression: 'surprised',
        text: '诶……等一下！你们要把几十年才养出来的母菌全蒸熟吗？！那会失去所有风味和温度的啊！',
        shake: true,
      },
      {
        id: 'ms2-b-3',
        speakerId: 'op-merlot',
        speakerName: '醉酿·梅洛',
        side: 'left',
        expression: 'focus',
        text: '就算只剩我一个人……这壶老酿，也绝对不会让你们的铁皮盖子盖上去。',
      },
    ],
  },
  {
    id: 'ms-2-after',
    title: 'MS-2 战后 · 孤身南逃',
    chapter: 1,
    sideStoryId: MERLOT_SIDE_STORY_ID,
    stageId: 'stage-ms-2',
    timing: 'after',
    backdrop: 'border-outpost-night',
    summary: '梅洛虽用酸蚀酒液融穿了先锋铁皮罐，但更多灭菌锅炉正从沼泽另一头逼近。她决定带着最后一壶母菌向南逃往糖霜边境。',
    lines: [
      {
        id: 'ms2-a-1',
        speakerId: 'op-merlot',
        speakerName: '醉酿·梅洛',
        side: 'left',
        expression: 'focus',
        text: '呼、呼……外面的蒸汽太烫了，再待下去醒发壶会炸开的……',
      },
      {
        id: 'ms2-a-2',
        speakerId: 'op-merlot',
        speakerName: '醉酿·梅洛',
        side: 'left',
        expression: 'normal',
        text: '得带着母菌去南方……听说糖霜边境那边，还有一家不肯被装进罐头的老字号甜品屋，烤炉里全是活着的酵母香呢。',
      },
    ],
  },
  {
    id: 'ms-3-before',
    title: 'MS-3 战前 · 甜品屋的麦香与追兵',
    chapter: 1,
    sideStoryId: MERLOT_SIDE_STORY_ID,
    stageId: 'stage-ms-3',
    timing: 'before',
    backdrop: 'bakery-counter-night',
    summary: '梅洛循着烤面包香跌进甜品屋门口，次日罐头追兵堵住后门庭院。可颂与店长二话不说站了出来护住这位醉醺醺的修女。',
    lines: [
      {
        id: 'ms3-b-1',
        speakerId: 'op-croissant',
        speakerName: '泡芙·可颂',
        side: 'right',
        expression: 'surprised',
        text: '店长！昨天半夜晕倒在门口的修女小姐刚醒，追着她来的罐头大队已经把后院堵住了！',
        highlightTag: '糖霜边境 · 甜品屋后院',
      },
      {
        id: 'ms3-b-2',
        speakerId: 'op-merlot',
        speakerName: '醉酿·梅洛',
        side: 'left',
        expression: 'normal',
        text: '唔……店长身上的味道，和刚出炉的天然酵种面包一样暖呼呼的……放心吧，我不会连累你们的。',
      },
      {
        id: 'ms3-b-3',
        speakerId: 'op-merlot',
        speakerName: '醉酿·梅洛',
        side: 'left',
        expression: 'focus',
        text: '只要店长站在我前面，我这壶百年陈酿，就能替大家把整条巷子的铁皮全融干净。',
      },
    ],
  },
  {
    id: 'ms-3-after',
    title: 'MS-3 战后 · 借你的肩膀当枕头',
    chapter: 1,
    sideStoryId: MERLOT_SIDE_STORY_ID,
    stageId: 'stage-ms-3',
    timing: 'after',
    backdrop: 'bakery-counter-night',
    summary: '击退追兵后，酒劲彻底涌上来的梅洛软绵绵地赖进店长怀里，决定把百年母菌壶正式安家在甜品屋后厨。',
    lines: [
      {
        id: 'ms3-a-1',
        speakerId: 'op-merlot',
        speakerName: '醉酿·梅洛',
        side: 'left',
        expression: 'happy',
        text: '呼……好热呀，腿软软的站不住了……店长，接住我嘛~',
      },
      {
        id: 'ms3-a-2',
        speakerId: 'op-croissant',
        speakerName: '泡芙·可颂',
        side: 'right',
        expression: 'surprised',
        text: '喂喂喂！这位修女小姐怎么打完仗就直接往店长怀里挂上去啊？！',
        shake: true,
      },
      {
        id: 'ms3-a-3',
        speakerId: 'op-merlot',
        speakerName: '醉酿·梅洛',
        side: 'left',
        expression: 'happy',
        text: '因为店长说只要我乖乖帮忙守店，就把地窖最暖和的角落分给我嘛……今晚可以借你的肩膀当枕头吗？就一小会儿……呼唔~',
        highlightTag: '醉酿·梅洛 故事集完结',
      },
    ],
  },
];
