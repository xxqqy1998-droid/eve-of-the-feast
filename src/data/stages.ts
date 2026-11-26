import type { StageDef } from './types';

export const SANDBOX_STAGE: StageDef = {
  id: 'stage-sandbox-01',
  code: 'SB-01',
  name: '糖霜演习场',
  subtitle: '沙盒测试关卡',
  description: '包含红门出怪点、蓝门防线、地面道路与饼干高台的基础沙盒地图，用于测试干员部署、阻挡、索敌与飞行兵拦截。',
  cols: 10,
  rows: 6,
  initialCost: 14,
  maxCost: 99,
  costRegenPerSec: 1.0,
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
      count: 4,
      interval: 3.2,
    },
    {
      id: 'wave-2-upper',
      enemyId: 'enemy-gingerbread',
      routeId: 'route-ground-upper',
      startTime: 16,
      count: 3,
      interval: 3.5,
    },
    {
      id: 'wave-3-drone',
      enemyId: 'enemy-drone',
      routeId: 'route-air-direct',
      startTime: 23,
      count: 3,
      interval: 4.0,
    },
    {
      id: 'wave-4-caster',
      enemyId: 'enemy-caster',
      routeId: 'route-ground-main',
      startTime: 34,
      count: 2,
      interval: 5.0,
    },
    {
      id: 'wave-5-mixed-ground',
      enemyId: 'enemy-gingerbread',
      routeId: 'route-ground-upper',
      startTime: 44,
      count: 4,
      interval: 2.5,
    },
    {
      id: 'wave-5-mixed-caster',
      enemyId: 'enemy-caster',
      routeId: 'route-ground-main',
      startTime: 47,
      count: 2,
      interval: 4.5,
    },
    {
      id: 'wave-5-mixed-drone',
      enemyId: 'enemy-drone',
      routeId: 'route-air-direct',
      startTime: 49,
      count: 3,
      interval: 3.5,
    },
  ],
};

export const STAGES: StageDef[] = [SANDBOX_STAGE];
