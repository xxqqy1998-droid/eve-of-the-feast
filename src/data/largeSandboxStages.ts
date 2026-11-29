import type { StageDef, TileType } from './types';

const TILE_GLYPHS: Record<string, TileType | undefined> = {
  '#': 'wall',
  G: 'ground',
  H: 'high',
  X: 'no_deploy_ground',
  P: 'pit',
  S: 'spawn',
  B: 'goal',
};

// One character per tile, ordered from the top-left of the battlefield.
function decodeTiles(rows: readonly string[]): TileType[][] {
  return rows.map((row) => Array.from(row, (glyph) => {
    const tile = TILE_GLYPHS[glyph];
    if (!tile) throw new Error('Unknown stage tile glyph: ' + glyph);
    return tile;
  }));
}

export const CARAMEL_JUNCTION_STAGE: StageDef = {
  id: 'stage-sb-09',
  code: 'SB-09',
  name: '焦糖双路汇口',
  subtitle: '14×8 大地图测试 · 双路合流与路障改道',
  description:
    '北路和南路通向同一个蓝门。试着在北路中段、紫色格右边放一个路障，北路敌人就会从中间竖道借南路绕行。两路交会处和两侧高台都可以布防。',
  stageKind: 'sandbox',
  cols: 14,
  rows: 8,
  initialCost: 58,
  maxCost: 99,
  costRegenPerSec: 2.0,
  initialLife: 5,
  deploymentLimit: 6,
  useDynamicPathfinding: true,
  initialCrateStock: 2,
  crateCost: 5,
  tiles: decodeTiles([
    '##HHH#HHHHH###',
    'SGGGGGGXGGGG##',
    '#HHH#G#HHH#G##',
    '##HHHG#HHH#G##',
    '#PPHHG#HHHHGH#',
    '#HHHHGHHHGGGGB',
    'SGXGGGGGGGHHH#',
    '##HHHH#HHHH###',
  ]),
  routes: [
    {
      id: 'sb9-north',
      label: '北路正线',
      isAirRoute: false,
      waypoints: [{ x: 0, y: 1 }, { x: 13, y: 5 }],
    },
    {
      id: 'sb9-south',
      label: '南路绕道',
      isAirRoute: false,
      waypoints: [{ x: 0, y: 6 }, { x: 13, y: 5 }],
    },
  ],
  spawns: [
    { id: 'sb9-gingerbread', enemyId: 'enemy-gingerbread', routeId: 'sb9-north', startTime: 3, count: 4, interval: 3.5 },
    { id: 'sb9-puffs', enemyId: 'enemy-marshmallow-puff', routeId: 'sb9-south', startTime: 8, count: 4, interval: 3.5 },
    { id: 'sb9-knight', enemyId: 'enemy-knight', routeId: 'sb9-north', startTime: 21, count: 1, interval: 6 },
    { id: 'sb9-casters', enemyId: 'enemy-caster', routeId: 'sb9-south', startTime: 26, count: 2, interval: 5 },
  ],
};

export const TRIPLE_LANE_STAGE: StageDef = {
  id: 'stage-sb-10',
  code: 'SB-10',
  name: '三岔糖霜港',
  subtitle: '16×10 大地图测试 · 三线防守与交叉空袭',
  description:
    '北堤、中仓和南栈道各有一个蓝门，三路会交错来敌。无人机从南边斜飞往北堤，留一个能对空的干员盯住航线，别让它趁乱过关。',
  stageKind: 'sandbox',
  cols: 16,
  rows: 10,
  initialCost: 76,
  maxCost: 99,
  costRegenPerSec: 2.1,
  initialLife: 6,
  deploymentLimit: 7,
  tiles: decodeTiles([
    '##HHHHH#HHHHH###',
    'SGGGGGGGGGG#HHH#',
    '##HHH#HHHHGHHHH#',
    '#HHH##PPP#GGGGGB',
    'SGGGG#HHH#HHHHH#',
    '#HHHGGGXGGGGGGGB',
    '#HHHHPPP#HHHHHH#',
    '#HHH#HHHGGGGGGGB',
    'SGGGXGGGGHHHHH##',
    '##HHHHH#HHHH####',
  ]),
  terrainTraits: [
    { x: 12, y: 2, trait: 'atk_icing' },
    { x: 12, y: 3, trait: 'heal_cream' },
    { x: 11, y: 6, trait: 'atk_icing' },
    { x: 11, y: 7, trait: 'burn_caramel' },
  ],
  routes: [
    {
      id: 'sb10-north',
      label: '北堤',
      isAirRoute: false,
      waypoints: [{ x: 0, y: 1 }, { x: 10, y: 1 }, { x: 10, y: 3 }, { x: 15, y: 3 }],
    },
    {
      id: 'sb10-center',
      label: '中仓',
      isAirRoute: false,
      waypoints: [{ x: 0, y: 4 }, { x: 4, y: 4 }, { x: 4, y: 5 }, { x: 15, y: 5 }],
    },
    {
      id: 'sb10-south',
      label: '南栈道',
      isAirRoute: false,
      waypoints: [{ x: 0, y: 8 }, { x: 8, y: 8 }, { x: 8, y: 7 }, { x: 15, y: 7 }],
    },
    {
      id: 'sb10-air',
      label: '南栈道至北堤航线',
      isAirRoute: true,
      waypoints: [{ x: 0, y: 8 }, { x: 7, y: 5 }, { x: 15, y: 3 }],
    },
  ],
  spawns: [
    { id: 'sb10-north-ginger', enemyId: 'enemy-gingerbread', routeId: 'sb10-north', startTime: 3, count: 3, interval: 5 },
    { id: 'sb10-center-ginger', enemyId: 'enemy-gingerbread', routeId: 'sb10-center', startTime: 5, count: 4, interval: 5 },
    { id: 'sb10-south-puffs', enemyId: 'enemy-marshmallow-puff', routeId: 'sb10-south', startTime: 9, count: 4, interval: 4 },
    { id: 'sb10-drones', enemyId: 'enemy-drone', routeId: 'sb10-air', startTime: 13, count: 3, interval: 5 },
    { id: 'sb10-north-biscuit', enemyId: 'enemy-can-biscuit', routeId: 'sb10-north', startTime: 22, count: 2, interval: 6 },
    { id: 'sb10-center-casters', enemyId: 'enemy-caster', routeId: 'sb10-center', startTime: 25, count: 2, interval: 6 },
    { id: 'sb10-south-knight', enemyId: 'enemy-knight', routeId: 'sb10-south', startTime: 29, count: 1, interval: 6 },
  ],
};
