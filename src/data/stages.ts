import { CHAPTER1_STAGES, CHAPTER1_TRIAL_STAGES } from './chapter1Stages';
import { CHAPTER2_STAGES } from './chapter2Stages';
import { ENDLESS_STAGES } from './endlessStages';
import { CARAMEL_JUNCTION_STAGE, TRIPLE_LANE_STAGE } from './largeSandboxStages';
import { SIDE_STORY_STAGES, getNextSideStoryStage } from './sideStories';
import type { StageDef } from './types';

export const SANDBOX_STAGE: StageDef = {
  id: 'stage-sandbox-01',
  code: 'SB-01',
  name: '糖霜街口迎战',
  subtitle: '沙盒测试关卡',
  description: '包含红门出怪点、蓝门防线、地面道路与饼干高台的基础沙盒地图，用于测试干员部署、阻挡、索敌与飞行兵拦截。',
  cols: 10,
  rows: 6,
  initialCost: 14,
  maxCost: 99,
  initialLife: 5,
  // 10 cols x 6 rows
  // Row 0: wall/high ground border
  // Row 1: air route corridor (high ground / wall beneath) + central sniper spots
  // Row 2-4: main S-bend ground lane + central high ground island
  tiles: [
    ['wall', 'wall', 'high', 'high', 'high', 'high', 'high', 'wall', 'wall', 'wall'],
    ['spawn', 'high', 'high', 'ground', 'ground', 'ground', 'high', 'high', 'high', 'wall'],
    ['spawn', 'ground', 'ground', 'ground', 'high', 'ground', 'ground', 'ground', 'ground', 'goal'],
    ['wall', 'wall', 'high', 'ground', 'high', 'ground', 'high', 'high', 'wall', 'wall'],
    ['wall', 'wall', 'high', 'ground', 'ground', 'ground', 'high', 'wall', 'wall', 'wall'],
    ['wall', 'wall', 'wall', 'wall', 'high', 'high', 'wall', 'wall', 'wall', 'wall'],
  ],
  routes: [
    {
      id: 'route-ground-main',
      label: '地面主路',
      isAirRoute: false,
      waypoints: [
        { x: 0, y: 2 },
        { x: 3, y: 2 },
        { x: 3, y: 4 },
        { x: 5, y: 4 },
        { x: 5, y: 2 },
        { x: 9, y: 2 },
      ],
    },
    {
      id: 'route-ground-upper',
      label: '地面上路',
      isAirRoute: false,
      waypoints: [
        { x: 0, y: 2 },
        { x: 3, y: 2 },
        { x: 3, y: 1 },
        { x: 5, y: 1 },
        { x: 5, y: 2 },
        { x: 9, y: 2 },
      ],
    },
    {
      id: 'route-air-direct',
      label: '空中直飞线',
      isAirRoute: true,
      waypoints: [
        { x: 0, y: 1 },
        { x: 7, y: 1 },
        { x: 9, y: 2 },
      ],
    },
  ],
  spawns: [
    {
      id: 'wave-1-ginger',
      enemyId: 'enemy-gingerbread',
      routeId: 'route-ground-main',
      startTime: 2.5,
      count: 3,
      interval: 4.0,
    },
    {
      id: 'wave-2-upper',
      enemyId: 'enemy-gingerbread',
      routeId: 'route-ground-upper',
      startTime: 16,
      count: 2,
      interval: 4.5,
    },
    {
      id: 'wave-3-drone',
      enemyId: 'enemy-drone',
      routeId: 'route-air-direct',
      startTime: 24,
      count: 2,
      interval: 5.5,
    },
    {
      id: 'wave-4-caster',
      enemyId: 'enemy-caster',
      routeId: 'route-ground-main',
      startTime: 35,
      count: 2,
      interval: 6.0,
    },
    {
      id: 'wave-5-mixed-ground',
      enemyId: 'enemy-gingerbread',
      routeId: 'route-ground-upper',
      startTime: 46,
      count: 2,
      interval: 4.5,
    },
    {
      id: 'wave-5-mixed-caster',
      enemyId: 'enemy-caster',
      routeId: 'route-ground-main',
      startTime: 51,
      count: 1,
      interval: 5.0,
    },
    {
      id: 'wave-5-mixed-drone',
      enemyId: 'enemy-drone',
      routeId: 'route-air-direct',
      startTime: 53,
      count: 2,
      interval: 5.0,
    },
  ],
};

export const DUAL_LANE_STAGE: StageDef = {
  id: 'stage-sandbox-02',
  code: 'SB-02',
  name: '焦糖双道试炼',
  subtitle: '进阶双线关卡',
  description: '上下双路夹击与高空无人机并发的甜品街区！考验地面阻挡点选择、高台食疗师覆盖与手动技能爆发时机。',
  cols: 10,
  rows: 6,
  initialCost: 16,
  maxCost: 99,
  initialLife: 5,
  tiles: [
    ['wall', 'wall', 'high', 'high', 'wall', 'high', 'high', 'wall', 'wall', 'wall'],
    ['spawn', 'ground', 'ground', 'ground', 'high', 'ground', 'ground', 'ground', 'ground', 'goal'],
    ['wall', 'high', 'high', 'ground', 'high', 'ground', 'high', 'high', 'ground', 'wall'],
    ['wall', 'high', 'high', 'ground', 'ground', 'ground', 'high', 'high', 'ground', 'wall'],
    ['spawn', 'ground', 'ground', 'ground', 'high', 'ground', 'ground', 'ground', 'ground', 'goal'],
    ['wall', 'wall', 'high', 'high', 'wall', 'high', 'high', 'wall', 'wall', 'wall'],
  ],
  routes: [
    {
      id: 'route-top-lane',
      label: '北侧奶盖道',
      isAirRoute: false,
      waypoints: [
        { x: 0, y: 1 },
        { x: 3, y: 1 },
        { x: 3, y: 3 },
        { x: 5, y: 3 },
        { x: 5, y: 1 },
        { x: 9, y: 1 },
      ],
    },
    {
      id: 'route-bot-lane',
      label: '南侧布丁街',
      isAirRoute: false,
      waypoints: [
        { x: 0, y: 4 },
        { x: 3, y: 4 },
        { x: 3, y: 3 },
        { x: 5, y: 3 },
        { x: 5, y: 4 },
        { x: 9, y: 4 },
      ],
    },
    {
      id: 'route-air-center',
      label: '高空直飞线',
      isAirRoute: true,
      waypoints: [
        { x: 0, y: 1 },
        { x: 5, y: 2 },
        { x: 9, y: 1 },
      ],
    },
  ],
  spawns: [
    {
      id: 'sb2-w1-top',
      enemyId: 'enemy-gingerbread',
      routeId: 'route-top-lane',
      startTime: 2.5,
      count: 3,
      interval: 4.0,
    },
    {
      id: 'sb2-w2-bot',
      enemyId: 'enemy-gingerbread',
      routeId: 'route-bot-lane',
      startTime: 10,
      count: 3,
      interval: 4.0,
    },
    {
      id: 'sb2-w3-air',
      enemyId: 'enemy-drone',
      routeId: 'route-air-center',
      startTime: 20,
      count: 3,
      interval: 4.5,
    },
    {
      id: 'sb2-w4-caster-top',
      enemyId: 'enemy-caster',
      routeId: 'route-top-lane',
      startTime: 32,
      count: 2,
      interval: 5.5,
    },
    {
      id: 'sb2-w5-caster-bot',
      enemyId: 'enemy-caster',
      routeId: 'route-bot-lane',
      startTime: 39,
      count: 2,
      interval: 5.5,
    },
    {
      id: 'sb2-w6-final-air',
      enemyId: 'enemy-drone',
      routeId: 'route-air-center',
      startTime: 46,
      count: 2,
      interval: 4.5,
    },
  ],
};

export const FORTRESS_STAGE: StageDef = {
  id: 'stage-sandbox-03',
  code: 'SB-03',
  name: '蜜糖高墙要塞',
  subtitle: '重甲与统领强袭',
  description: '焦糖重甲骑士与黑森林甜点统领联手来袭！利用十字防线布置铁厨、炼味师、调味师与食疗师，稳固防线吧。',
  cols: 10,
  rows: 6,
  initialCost: 20,
  maxCost: 99,
  initialLife: 5,
  tiles: [
    ['wall', 'high', 'high', 'high', 'wall', 'high', 'high', 'high', 'wall', 'wall'],
    ['spawn', 'ground', 'ground', 'high', 'high', 'high', 'ground', 'ground', 'ground', 'goal'],
    ['wall', 'wall', 'ground', 'ground', 'ground', 'ground', 'ground', 'high', 'wall', 'wall'],
    ['wall', 'wall', 'high', 'high', 'ground', 'high', 'ground', 'high', 'wall', 'wall'],
    ['spawn', 'ground', 'ground', 'ground', 'ground', 'high', 'ground', 'ground', 'ground', 'goal'],
    ['wall', 'high', 'high', 'high', 'wall', 'high', 'high', 'wall', 'wall', 'wall'],
  ],
  routes: [
    {
      id: 'sb3-top',
      label: '北翼走廊',
      isAirRoute: false,
      waypoints: [
        { x: 0, y: 1 },
        { x: 2, y: 1 },
        { x: 2, y: 2 },
        { x: 6, y: 2 },
        { x: 6, y: 1 },
        { x: 9, y: 1 },
      ],
    },
    {
      id: 'sb3-bot',
      label: '南翼地道',
      isAirRoute: false,
      waypoints: [
        { x: 0, y: 4 },
        { x: 4, y: 4 },
        { x: 4, y: 2 },
        { x: 6, y: 2 },
        { x: 6, y: 4 },
        { x: 9, y: 4 },
      ],
    },
    {
      id: 'sb3-air',
      label: '高空切入',
      isAirRoute: true,
      waypoints: [
        { x: 0, y: 1 },
        { x: 5, y: 1 },
        { x: 9, y: 1 },
      ],
    },
  ],
  spawns: [
    {
      id: 'sb3-w1',
      enemyId: 'enemy-gingerbread',
      routeId: 'sb3-top',
      startTime: 2.0,
      count: 3,
      interval: 3.5,
    },
    {
      id: 'sb3-w2',
      enemyId: 'enemy-gingerbread',
      routeId: 'sb3-bot',
      startTime: 8.0,
      count: 3,
      interval: 3.5,
    },
    {
      id: 'sb3-w3-air',
      enemyId: 'enemy-drone',
      routeId: 'sb3-air',
      startTime: 16.0,
      count: 3,
      interval: 4.5,
    },
    {
      id: 'sb3-w4-knight',
      enemyId: 'enemy-knight',
      routeId: 'sb3-top',
      startTime: 22.0,
      count: 2,
      interval: 6.5,
    },
    {
      id: 'sb3-w5-caster',
      enemyId: 'enemy-caster',
      routeId: 'sb3-bot',
      startTime: 30.0,
      count: 2,
      interval: 5.0,
    },
    {
      id: 'sb3-w6-boss',
      enemyId: 'enemy-boss',
      routeId: 'sb3-top',
      startTime: 40.0,
      count: 1,
      interval: 1.0,
    },
  ],
};

export const SHADOW_MAZE_STAGE: StageDef = {
  id: 'stage-sandbox-04',
  code: 'SB-04',
  name: '暗影糖霜迷阵',
  subtitle: '嘲讽矩阵与隐匿反隐测试关',
  description:
    'Module A-3 机制验证专关！金箔威化巨盾（嘲讽+1）掩护暗影松露刺客（隐匿），远程法师索敌高嘲讽布丁与迷彩舒芙蕾，配合薄荷·圣代反隐显形验证完整索敌矩阵。',
  cols: 10,
  rows: 6,
  initialCost: 24,
  maxCost: 99,
  initialLife: 5,
  tiles: [
    ['wall', 'high', 'high', 'high', 'high', 'high', 'high', 'high', 'wall', 'wall'],
    ['spawn', 'ground', 'ground', 'ground', 'high', 'ground', 'ground', 'ground', 'ground', 'goal'],
    ['wall', 'high', 'high', 'ground', 'high', 'ground', 'high', 'high', 'ground', 'wall'],
    ['spawn', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'goal'],
    ['wall', 'high', 'high', 'ground', 'high', 'ground', 'high', 'high', 'wall', 'wall'],
    ['wall', 'wall', 'high', 'high', 'high', 'high', 'high', 'wall', 'wall', 'wall'],
  ],
  routes: [
    {
      id: 'sb4-north',
      label: '北路大道（嘲讽掩护）',
      isAirRoute: false,
      waypoints: [
        { x: 0, y: 1 },
        { x: 3, y: 1 },
        { x: 3, y: 3 },
        { x: 5, y: 3 },
        { x: 5, y: 1 },
        { x: 9, y: 1 },
      ],
    },
    {
      id: 'sb4-south',
      label: '南路影道（刺客隐匿）',
      isAirRoute: false,
      waypoints: [
        { x: 0, y: 3 },
        { x: 9, y: 3 },
      ],
    },
    {
      id: 'sb4-air',
      label: '高空切入线',
      isAirRoute: true,
      waypoints: [
        { x: 0, y: 1 },
        { x: 5, y: 2 },
        { x: 9, y: 1 },
      ],
    },
  ],
  spawns: [
    {
      id: 'sb4-w1-front',
      enemyId: 'enemy-gingerbread',
      routeId: 'sb4-north',
      startTime: 2.0,
      count: 2,
      interval: 3.5,
    },
    {
      id: 'sb4-w1-taunt',
      enemyId: 'enemy-wafer-taunt',
      routeId: 'sb4-north',
      startTime: 3.2,
      count: 2,
      interval: 5.5,
    },
    {
      id: 'sb4-w2-stealth',
      enemyId: 'enemy-truffle-assassin',
      routeId: 'sb4-south',
      startTime: 10.5,
      count: 3,
      interval: 4.5,
    },
    {
      id: 'sb4-w3-caster',
      enemyId: 'enemy-caster',
      routeId: 'sb4-north',
      startTime: 18.0,
      count: 2,
      interval: 5.0,
    },
    {
      id: 'sb4-w3-drone',
      enemyId: 'enemy-drone',
      routeId: 'sb4-air',
      startTime: 22.0,
      count: 2,
      interval: 5.0,
    },
    {
      id: 'sb4-w4-combo-taunt',
      enemyId: 'enemy-wafer-taunt',
      routeId: 'sb4-north',
      startTime: 30.0,
      count: 1,
      interval: 1.0,
    },
    {
      id: 'sb4-w4-combo-stealth',
      enemyId: 'enemy-truffle-assassin',
      routeId: 'sb4-south',
      startTime: 31.5,
      count: 2,
      interval: 4.5,
    },
  ],
};

export const SHIELD_TRIAL_STAGE: StageDef = {
  id: 'stage-sb-05',
  code: 'SB-05',
  name: '白盾穿甲试炼场',
  subtitle: '阶段12机制沙盒 · 真伤/破甲/闪避/白盾/多阻挡与控制免疫验证',
  description:
    '用于集中测试白盾护盾条、2 阻挡巨像、不可阻挡幻影、物理/法术闪避、真实伤害穿透，以及免疫眩晕/浮空后的束缚与脆弱破防联动。',
  cols: 10,
  rows: 6,
  initialCost: 28,
  maxCost: 99,
  initialLife: 5,
  deploymentLimit: 8,
  // prettier-ignore
  tiles: [
    ['wall',  'wall',  'high',   'high',   'high',   'high',   'high',   'wall',  'wall',  'wall'],
    ['spawn', 'ground','ground', 'ground', 'ground', 'ground', 'high',   'ground','ground','goal'],
    ['wall',  'high',  'high',   'ground', 'high',   'ground', 'ground', 'ground','high',  'wall'],
    ['spawn', 'ground','ground', 'ground', 'ground', 'ground', 'high',   'ground','ground','goal'],
    ['wall',  'high',  'ground', 'high',   'high',   'ground', 'high',   'high',  'wall',  'wall'],
    ['wall',  'wall',  'wall',   'wall',   'wall',   'wall',   'wall',   'wall',  'wall',  'wall'],
  ],
  routes: [
    {
      id: 'sb5-north',
      label: '北路重盾战线（巨像/主刀手）',
      isAirRoute: false,
      waypoints: [
        { x: 0, y: 1 },
        { x: 5, y: 1 },
        { x: 5, y: 2 },
        { x: 7, y: 2 },
        { x: 7, y: 1 },
        { x: 9, y: 1 },
      ],
    },
    {
      id: 'sb5-south',
      label: '南路幻影突袭线（不可阻挡/真伤）',
      isAirRoute: false,
      waypoints: [
        { x: 0, y: 3 },
        { x: 5, y: 3 },
        { x: 5, y: 2 },
        { x: 7, y: 2 },
        { x: 7, y: 3 },
        { x: 9, y: 3 },
      ],
    },
  ],
  spawns: [
    {
      id: 'sb5-w1-vanguard-check',
      enemyId: 'enemy-gingerbread',
      routeId: 'sb5-north',
      startTime: 2.0,
      count: 2,
      interval: 3.5,
    },
    {
      id: 'sb5-w1-phantom',
      enemyId: 'enemy-meringue-phantom',
      routeId: 'sb5-south',
      startTime: 10.0,
      count: 2,
      interval: 6.5,
    },
    {
      id: 'sb5-w2-colossus',
      enemyId: 'enemy-colossus-mille',
      routeId: 'sb5-north',
      startTime: 19.0,
      count: 2,
      interval: 7.5,
    },
    {
      id: 'sb5-w3-frost-royal',
      enemyId: 'enemy-frost-royal',
      routeId: 'sb5-north',
      startTime: 30.0,
      count: 2,
      interval: 7.0,
    },
    {
      id: 'sb5-w3-phantom-rush',
      enemyId: 'enemy-meringue-phantom',
      routeId: 'sb5-south',
      startTime: 34.0,
      count: 2,
      interval: 6.0,
    },
  ],
};

export const ABYSS_PUSH_STAGE: StageDef = {
  id: 'stage-sb-06',
  code: 'SB-06',
  name: '焦糖深渊推拉场',
  subtitle: '阶段13机制沙盒 · 物理重量/推拉力度/地形坑洞击杀验证',
  description:
    '道路旁密布深渊焦糖坑洞（Pit）：使用泡芙·可颂 S2 推力将敌人撞入坑洞，或用薄荷·圣代 S2 牵引与失重拉入深渊直接秒杀！',
  cols: 10,
  rows: 6,
  initialCost: 26,
  maxCost: 99,
  initialLife: 5,
  deploymentLimit: 8,
  // prettier-ignore
  tiles: [
    ['wall',  'high',  'high',  'high',  'high',  'high',  'high',  'high',  'wall',  'wall'],
    ['spawn', 'ground','ground','ground','pit',   'ground','ground','ground','ground','goal'],
    ['wall',  'high',  'pit',   'ground','ground','ground','pit',   'high',  'wall',  'wall'],
    ['spawn', 'ground','ground','ground','ground','ground','ground','ground','ground','goal'],
    ['wall',  'high',  'high',  'pit',   'high',  'pit',   'high',  'wall',  'wall',  'wall'],
    ['wall',  'wall',  'wall',  'wall',  'wall',  'wall',  'wall',  'wall',  'wall',  'wall'],
  ],
  routes: [
    {
      id: 'sb6-north',
      label: '北路断崖通道',
      isAirRoute: false,
      waypoints: [
        { x: 0, y: 1 },
        { x: 3, y: 1 },
        { x: 3, y: 2 },
        { x: 5, y: 2 },
        { x: 5, y: 1 },
        { x: 9, y: 1 },
      ],
    },
    {
      id: 'sb6-south',
      label: '南路深坑大道',
      isAirRoute: false,
      waypoints: [
        { x: 0, y: 3 },
        { x: 9, y: 3 },
      ],
    },
    {
      id: 'sb6-air',
      label: '高空无人机线（无视坑洞）',
      isAirRoute: true,
      waypoints: [
        { x: 0, y: 1 },
        { x: 9, y: 1 },
      ],
    },
  ],
  spawns: [
    {
      id: 'sb6-w1-puff',
      enemyId: 'enemy-marshmallow-puff',
      routeId: 'sb6-north',
      startTime: 2.0,
      count: 3,
      interval: 4.0,
    },
    {
      id: 'sb6-w1-puff-south',
      enemyId: 'enemy-marshmallow-puff',
      routeId: 'sb6-south',
      startTime: 4.5,
      count: 3,
      interval: 4.2,
    },
    {
      id: 'sb6-w2-drone',
      enemyId: 'enemy-drone',
      routeId: 'sb6-air',
      startTime: 14.0,
      count: 2,
      interval: 5.0,
    },
    {
      id: 'sb6-w3-toffee',
      enemyId: 'enemy-toffee-golem',
      routeId: 'sb6-north',
      startTime: 20.0,
      count: 2,
      interval: 6.5,
    },
    {
      id: 'sb6-w3-knight',
      enemyId: 'enemy-toffee-golem',
      routeId: 'sb6-south',
      startTime: 24.0,
      count: 2,
      interval: 7.0,
    },
  ],
};

export const CRATE_MAZE_STAGE: StageDef = {
  id: 'stage-sb-07',
  code: 'SB-07',
  name: '路障改道迷宫',
  subtitle: '阶段14机制沙盒 · 动态 A* 寻路 / 不可部署地面 / 路障箱与防堵死 / 4人上限',
  description:
    '北路中段为不可部署地面，可使用 3 个糖霜路障箱（5 DP/个，不占 4 人部署上限）改道合流；尝试彻底封死最后通路将被防堵死系统实时拦截！',
  cols: 10,
  rows: 6,
  initialCost: 30,
  maxCost: 99,
  initialLife: 5,
  deploymentLimit: 4,
  useDynamicPathfinding: true,
  initialCrateStock: 3,
  crateCost: 5,
  // prettier-ignore
  tiles: [
    ['wall',  'high',  'high',  'high',  'high',  'high',  'high',  'high',  'wall',  'wall'],
    ['spawn', 'ground','ground','no_deploy_ground','no_deploy_ground','no_deploy_ground','ground','ground','ground','goal'],
    ['wall',  'ground','high',  'high',  'high',  'high',  'high',  'ground','wall',  'wall'],
    ['spawn', 'ground','ground','ground','no_deploy_ground','ground','ground','ground','ground','goal'],
    ['wall',  'high',  'high',  'high',  'high',  'high',  'high',  'high',  'wall',  'wall'],
    ['wall',  'wall',  'wall',  'wall',  'wall',  'wall',  'wall',  'wall',  'wall',  'wall'],
  ],
  routes: [
    {
      id: 'sb7-north',
      label: '北路A*动态寻路',
      isAirRoute: false,
      waypoints: [
        { x: 0, y: 1 },
        { x: 9, y: 1 },
      ],
      checkpoints: [
        { x: 0, y: 1 },
        { x: 9, y: 1 },
      ],
    },
    {
      id: 'sb7-south',
      label: '南路防线走廊',
      isAirRoute: false,
      waypoints: [
        { x: 0, y: 3 },
        { x: 9, y: 3 },
      ],
      checkpoints: [
        { x: 0, y: 3 },
        { x: 9, y: 3 },
      ],
    },
    {
      id: 'sb7-air',
      label: '高空无人机航线（无视路障）',
      isAirRoute: true,
      waypoints: [
        { x: 0, y: 1 },
        { x: 9, y: 1 },
      ],
    },
  ],
  spawns: [
    {
      id: 'sb7-w1-north',
      enemyId: 'enemy-gingerbread',
      routeId: 'sb7-north',
      startTime: 2.5,
      count: 3,
      interval: 3.5,
    },
    {
      id: 'sb7-w1-south',
      enemyId: 'enemy-gingerbread',
      routeId: 'sb7-south',
      startTime: 5.5,
      count: 3,
      interval: 3.8,
    },
    {
      id: 'sb7-w2-air',
      enemyId: 'enemy-drone',
      routeId: 'sb7-air',
      startTime: 14.0,
      count: 2,
      interval: 4.5,
    },
    {
      id: 'sb7-w3-knights',
      enemyId: 'enemy-knight',
      routeId: 'sb7-north',
      startTime: 19.0,
      count: 2,
      interval: 5.5,
    },
    {
      id: 'sb7-w3-casters',
      enemyId: 'enemy-caster',
      routeId: 'sb7-south',
      startTime: 23.0,
      count: 2,
      interval: 5.5,
    },
  ],
};

export const WORKSHOP_FINALE_STAGE: StageDef = {
  id: 'stage-sb-08',
  code: 'SB-08',
  name: '糖霜工坊终极试炼',
  subtitle: '阶段15机制沙盒 · 地形特性贴片 / 中立装置 / HookBus / 综合防线验证',
  description:
    '集成加攻糖霜、回复奶油、灼烧焦糖、加速带、防空符文、聚光/隐匿格，与地图预设路障、可引爆糖霜炸弹、可占领留声机及补给台的全特性测试关！',
  cols: 10,
  rows: 6,
  initialCost: 30,
  maxCost: 99,
  initialLife: 5,
  deploymentLimit: 7,
  useDynamicPathfinding: true,
  initialCrateStock: 2,
  crateCost: 5,
  // prettier-ignore
  tiles: [
    ['wall',  'high',  'high',  'high',  'high',  'high',  'high',  'high',  'wall',  'wall'],
    ['spawn', 'ground','ground','ground','ground','ground','ground','ground','ground','goal'],
    ['wall',  'ground','high',  'high',  'high',  'high',  'high',  'ground','wall',  'wall'],
    ['spawn', 'ground','ground','no_deploy_ground','ground','ground','ground','ground','ground','goal'],
    ['wall',  'high',  'high',  'high',  'high',  'high',  'pit',   'high',  'wall',  'wall'],
    ['wall',  'wall',  'wall',  'wall',  'wall',  'wall',  'wall',  'wall',  'wall',  'wall'],
  ],
  terrainTraits: [
    { x: 5, y: 2, trait: 'atk_icing' },
    { x: 6, y: 3, trait: 'heal_cream' },
    { x: 5, y: 3, trait: 'burn_caramel' },
    { x: 4, y: 3, trait: 'haste_belt' },
    { x: 3, y: 2, trait: 'aa_rune' },
    { x: 5, y: 4, trait: 'taunt_up' },
    { x: 4, y: 4, trait: 'taunt_down' },
  ],
  initialDevices: [
    {
      id: 'dev-preset-crate-1',
      type: 'preset_crate',
      name: '焦糖重型路障',
      description: '地图自带不可移除障碍箱，阻挡北路直接通行并迫使敌人绕行合流。',
      gridX: 3,
      gridY: 1,
    },
    {
      id: 'dev-candy-bomb-1',
      type: 'candy_bomb',
      name: '糖霜爆破炸弹',
      description: '点击消耗 3 DP 引爆，对周围 1.9 格敌方造成 1100 点真实伤害并眩晕 3 秒。',
      gridX: 2,
      gridY: 3,
      triggerCost: 3,
      radius: 1.9,
      power: 1100,
      cooldown: 3.0,
    },
    {
      id: 'dev-gramophone-1',
      type: 'gramophone',
      name: '留声机装置',
      description: '友方干员部署于相邻格即可持续充能占领，转友军后自动向周围敌人发射法术音波炮！',
      gridX: 4,
      gridY: 2,
      radius: 2.8,
      power: 380,
    },
    {
      id: 'dev-supply-1',
      type: 'supply_station',
      name: '甜点补给台',
      description: '持续为周围干员回复生命与技力，也可手动花 4 DP 立即应急充能 +4 SP 与生命！',
      gridX: 6,
      gridY: 2,
      triggerCost: 4,
      radius: 1.6,
      power: 4,
      cooldown: 10,
    },
  ],
  routes: [
    {
      id: 'sb8-north',
      label: '北路障碍绕行线',
      isAirRoute: false,
      waypoints: [
        { x: 0, y: 1 },
        { x: 9, y: 1 },
      ],
      checkpoints: [
        { x: 0, y: 1 },
        { x: 9, y: 1 },
      ],
    },
    {
      id: 'sb8-south',
      label: '南路加速灼烧道',
      isAirRoute: false,
      waypoints: [
        { x: 0, y: 3 },
        { x: 9, y: 3 },
      ],
      checkpoints: [
        { x: 0, y: 3 },
        { x: 9, y: 3 },
      ],
    },
    {
      id: 'sb8-air',
      label: '防空符文空域线',
      isAirRoute: true,
      waypoints: [
        { x: 0, y: 2 },
        { x: 9, y: 2 },
      ],
    },
  ],
  spawns: [
    {
      id: 'sb8-w1-gb',
      enemyId: 'enemy-gingerbread',
      routeId: 'sb8-north',
      startTime: 2.0,
      count: 3,
      interval: 3.5,
    },
    {
      id: 'sb8-w1-puff',
      enemyId: 'enemy-marshmallow-puff',
      routeId: 'sb8-south',
      startTime: 6.0,
      count: 3,
      interval: 4.0,
    },
    {
      id: 'sb8-w2-drones',
      enemyId: 'enemy-drone',
      routeId: 'sb8-air',
      startTime: 13.0,
      count: 3,
      interval: 4.0,
    },
    {
      id: 'sb8-w3-colossus',
      enemyId: 'enemy-colossus-mille',
      routeId: 'sb8-north',
      startTime: 20.0,
      count: 1,
      interval: 5.0,
    },
    {
      id: 'sb8-w3-royal',
      enemyId: 'enemy-frost-royal',
      routeId: 'sb8-south',
      startTime: 25.0,
      count: 2,
      interval: 6.0,
    },
  ],
};

export const SANDBOX_STAGES: StageDef[] = [
  SANDBOX_STAGE,
  DUAL_LANE_STAGE,
  FORTRESS_STAGE,
  SHADOW_MAZE_STAGE,
  SHIELD_TRIAL_STAGE,
  ABYSS_PUSH_STAGE,
  CRATE_MAZE_STAGE,
  WORKSHOP_FINALE_STAGE,
  CARAMEL_JUNCTION_STAGE,
  TRIPLE_LANE_STAGE,
];

/** 主线推进序列：第一章十关接第二章十关，`getNextStageInSequence` 靠它跨章衔接。 */
export const MAIN_STAGES: StageDef[] = [...CHAPTER1_STAGES, ...CHAPTER2_STAGES];

export const STAGES: StageDef[] = [
  ...SANDBOX_STAGES,
  ...MAIN_STAGES,
  ...CHAPTER1_TRIAL_STAGES,
  ...SIDE_STORY_STAGES,
  ...ENDLESS_STAGES,
];

export { CHAPTER1_STAGES, CHAPTER2_STAGES, ENDLESS_STAGES, SIDE_STORY_STAGES };

export function isStoryOnlyStage(stage: StageDef): boolean {
  return Boolean(stage.isStoryOnly);
}

export function resolveStoryOnlyScriptId(stage: StageDef): string | undefined {
  return stage.storyScriptId ?? stage.beforeScriptId ?? stage.afterScriptId;
}

/**
 * Finds the next stage within the matching campaign/trial/sandbox/custom track.
 */
export function getNextStageInSequence(
  currentStage: StageDef,
  customStages: StageDef[] = [],
): StageDef | undefined {
  if (currentStage.stageKind === 'side-story') {
    return getNextSideStoryStage(currentStage);
  }
  const tracks: StageDef[][] = [
    MAIN_STAGES,
    CHAPTER1_TRIAL_STAGES,
    SANDBOX_STAGES,
    ENDLESS_STAGES,
    customStages,
  ];
  for (const track of tracks) {
    const idx = track.findIndex((entry) => entry.id === currentStage.id);
    if (idx >= 0 && idx + 1 < track.length) {
      return track[idx + 1];
    }
  }
  return undefined;
}
