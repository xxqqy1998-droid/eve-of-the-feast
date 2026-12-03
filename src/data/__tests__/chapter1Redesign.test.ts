import { describe, expect, it } from 'vitest';
import { BattleEngine } from '../../core/BattleEngine';
import { findGridPath, gridKey, resolveRouteCheckpoints } from '../../core/Pathfinding';
import { INITIAL_OPERATOR_IDS } from '../basicOperators';
import { CHAPTER1_STAGES, CHAPTER1_STAGE_MAP } from '../chapter1Stages';
import { ENEMY_MAP } from '../enemies';
import { OPERATOR_MAP } from '../operators';
import { buildBattleSquadMember, createDefaultOperatorGrowth } from '../progression';
import { validateStageDef } from '../stageEditor';
import type { Direction, GridPos, StageDef } from '../types';

const KNOWN_ENEMY_IDS = new Set(Object.keys(ENEMY_MAP));

function validate(stage: StageDef) {
  return validateStageDef(stage, KNOWN_ENEMY_IDS);
}

/* ========================================================================== *
 * 参考解（正解）——每关一套人工布防顺序，用来在引擎里跑通关验证
 *
 * 设计约定：
 * - 干员使用初始阵容或已经过关领取的首通干员。汐盐从 1-4 可用，绯椒从 1-8 可用。
 * - 布防顺序即真实开局的费用节奏（先上便宜的先锋/铁厨，再补远程与治疗）；
 * - 每套布防都必须做到「零漏怪通关」，Boss 关也不例外。
 * ========================================================================== */

type Placement = { op: string; x: number; y: number; dir: Direction };

const STARTER = {
  vanguard: 'op-basic-vanguard',
  guard: 'op-basic-guard',
  defender: 'op-basic-defender',
  sniper: 'op-basic-sniper',
  caster: 'op-basic-caster',
  medic: 'op-basic-medic',
  supporter: 'op-basic-supporter',
} as const;

const REFERENCE_SOLUTIONS: Record<string, { squad: string[]; plan: Placement[]; devices?: { id: string; atSec: number }[] }> = {
  // 9×5 S 形单街：守住 (4,2) 拐角，高台同时看两段路面。
  // 初始费用只有 14，开局的正确第一手是先锋——他一边挡人一边自己把费用挣回来
  '1-1': {
    squad: [STARTER.vanguard, STARTER.defender, STARTER.guard, STARTER.sniper, STARTER.caster, STARTER.medic],
    plan: [
      { op: STARTER.vanguard, x: 3, y: 1, dir: 'RIGHT' },
      { op: STARTER.defender, x: 5, y: 2, dir: 'LEFT' },
      { op: STARTER.guard, x: 4, y: 1, dir: 'RIGHT' },
      { op: STARTER.sniper, x: 4, y: 0, dir: 'DOWN' },
      { op: STARTER.caster, x: 6, y: 1, dir: 'DOWN' },
      { op: STARTER.medic, x: 2, y: 0, dir: 'DOWN' },
    ],
  },
  // 10×7 南北巷在 (7,3) 合流：中间四块高台是唯一能同时照看两路的资源
  '1-2': {
    squad: [STARTER.defender, STARTER.guard, STARTER.vanguard, STARTER.sniper, STARTER.caster, STARTER.medic, STARTER.supporter],
    plan: [
      { op: STARTER.defender, x: 7, y: 3, dir: 'LEFT' },
      { op: STARTER.guard, x: 7, y: 1, dir: 'LEFT' },
      { op: STARTER.vanguard, x: 7, y: 5, dir: 'LEFT' },
      { op: STARTER.caster, x: 6, y: 2, dir: 'RIGHT' },
      { op: STARTER.sniper, x: 5, y: 2, dir: 'RIGHT' },
      { op: STARTER.medic, x: 3, y: 2, dir: 'RIGHT' },
      { op: STARTER.supporter, x: 2, y: 2, dir: 'RIGHT' },
    ],
  },
  // 11×6 一格格闸门：单格竖井 (5,2) 拦下主闸，溢流道汇入同一排 (6,3)
  '1-3': {
    squad: [STARTER.vanguard, STARTER.defender, STARTER.caster, STARTER.supporter, STARTER.sniper, STARTER.medic],
    plan: [
      { op: STARTER.vanguard, x: 5, y: 2, dir: 'UP' },
      { op: STARTER.defender, x: 6, y: 3, dir: 'LEFT' },
      { op: STARTER.caster, x: 8, y: 2, dir: 'LEFT' },
      { op: STARTER.supporter, x: 8, y: 4, dir: 'LEFT' },
      { op: STARTER.sniper, x: 9, y: 2, dir: 'LEFT' },
      { op: STARTER.medic, x: 7, y: 4, dir: 'LEFT' },
    ],
  },
  // 12×7 单车道 + 六个坑洞：汐盐先上高台，等第二只棉花糖兵经过时自动推入坑洞。
  '1-4': {
    squad: [STARTER.vanguard, 'op-sera', STARTER.caster, STARTER.sniper, STARTER.defender, STARTER.medic],
    plan: [
      { op: 'op-sera', x: 3, y: 2, dir: 'DOWN' },
      { op: STARTER.vanguard, x: 7, y: 3, dir: 'LEFT' },
      { op: STARTER.caster, x: 5, y: 2, dir: 'DOWN' },
      { op: STARTER.sniper, x: 8, y: 2, dir: 'LEFT' },
      { op: STARTER.defender, x: 8, y: 3, dir: 'LEFT' },
      { op: STARTER.medic, x: 4, y: 1, dir: 'DOWN' },
    ],
  },
  // 12×8 双站台 + 两只货箱：拉环释放爆弹雨会眩晕并高速冲过单个阻挡者，
  // 需靠汐盐 (5,2) 推回与铁厨 (8,2) 二段接敌形成多段防线，其余火力集中压制北线与南站台
  '1-5': {
    squad: ['op-sera', STARTER.vanguard, STARTER.defender, STARTER.caster, STARTER.sniper, STARTER.supporter, STARTER.medic],
    plan: [
      { op: STARTER.vanguard, x: 6, y: 4, dir: 'LEFT' },
      { op: 'op-sera', x: 5, y: 2, dir: 'LEFT' },
      { op: STARTER.medic, x: 6, y: 5, dir: 'UP' },
      { op: STARTER.caster, x: 6, y: 0, dir: 'DOWN' },
      { op: STARTER.defender, x: 8, y: 2, dir: 'LEFT' },
      { op: STARTER.supporter, x: 5, y: 0, dir: 'DOWN' },
      { op: STARTER.sniper, x: 9, y: 0, dir: 'DOWN' },
    ],
  },
  // 14×5 双长街：焦糖街面帮我们输出，七人分摊两街
  '1-6': {
    squad: [STARTER.vanguard, STARTER.defender, STARTER.guard, STARTER.caster, STARTER.sniper, STARTER.medic, STARTER.supporter],
    plan: [
      { op: STARTER.vanguard, x: 5, y: 1, dir: 'LEFT' },
      { op: STARTER.defender, x: 9, y: 1, dir: 'LEFT' },
      { op: STARTER.guard, x: 9, y: 3, dir: 'LEFT' },
      { op: STARTER.caster, x: 10, y: 2, dir: 'LEFT' },
      { op: STARTER.sniper, x: 6, y: 2, dir: 'LEFT' },
      { op: STARTER.medic, x: 9, y: 2, dir: 'UP' },
      { op: STARTER.supporter, x: 2, y: 2, dir: 'RIGHT' },
    ],
  },
  // 15×7 双商道 + 首次空袭：南道车队借 x4 竖井爬上北街，走一段再从 x12 竖井下来，
  // 于是北街 x4~x12 是两线共用的主战场。所有地面敌人都会经过 (11,1) 与 (13,1)，
  // 先锋落 (13,1) 靠后治疗回费接敌，射手在 (13,2) 朝上拦截无人机，铁厨与剑士协同压住北街。
  '1-7': {
    squad: [STARTER.defender, STARTER.guard, STARTER.caster, STARTER.medic, STARTER.supporter, STARTER.sniper, STARTER.vanguard],
    plan: [
      { op: STARTER.vanguard, x: 13, y: 1, dir: 'LEFT' },
      { op: STARTER.sniper, x: 13, y: 2, dir: 'UP' },
      { op: STARTER.caster, x: 12, y: 0, dir: 'DOWN' },
      { op: STARTER.defender, x: 12, y: 1, dir: 'LEFT' },
      { op: STARTER.medic, x: 11, y: 0, dir: 'DOWN' },
      { op: STARTER.supporter, x: 10, y: 2, dir: 'RIGHT' },
      { op: STARTER.guard, x: 11, y: 1, dir: 'LEFT' },
    ],
  },
  // 16×9 三线夜战：北街、南街、底层货运道各有入口。
  // 货运线借 x5 竖井上到南街，与南线汇合于 (5,4)，所以真正要守的是两条横街。
  // 北街四只沙丁鱼（DEF 460）只能靠法伤与绯椒的余火啃，铁厨堵 (13,1) 提供 block 3；
  // 南街由绯椒在 (10,4) 挡住，射手站在 (9,5) 的高台上同时看住货运与南街两股人流。
  '1-8': {
    squad: ['op-cayenne', STARTER.defender, STARTER.supporter, STARTER.caster, STARTER.sniper, STARTER.medic, STARTER.vanguard],
    plan: [
      { op: 'op-cayenne', x: 10, y: 4, dir: 'LEFT' },
      { op: STARTER.defender, x: 13, y: 1, dir: 'LEFT' },
      { op: STARTER.supporter, x: 13, y: 0, dir: 'DOWN' },
      { op: STARTER.caster, x: 14, y: 2, dir: 'LEFT' },
      { op: STARTER.vanguard, x: 11, y: 4, dir: 'LEFT' },
      { op: STARTER.medic, x: 14, y: 0, dir: 'DOWN' },
      { op: STARTER.sniper, x: 9, y: 5, dir: 'UP' },
    ],
  },
  // 13×8 双哨卡 + 检票横巷：两条线在 x3 竖井处分头下沉/上行，最终都汇进 row3 横巷，
  // 于是 (4,3) 是全图唯一的公共咽喉。铁厨顶住 (4,3)、精 0 绯椒在 (5,3) 补刀并触发余火，
  // 食疗师在 (2,4) 稳住前排血线，炼味师早落 (2,2) 压低高甲目标血线，东侧高台负责收割两线出口。
  '1-9': {
    squad: [STARTER.defender, 'op-cayenne', STARTER.medic, STARTER.caster, STARTER.sniper, STARTER.supporter],
    plan: [
      { op: STARTER.defender, x: 4, y: 3, dir: 'LEFT' },
      { op: 'op-cayenne', x: 5, y: 3, dir: 'LEFT' },
      { op: STARTER.medic, x: 2, y: 4, dir: 'RIGHT' },
      { op: STARTER.caster, x: 2, y: 2, dir: 'RIGHT' },
      { op: STARTER.sniper, x: 9, y: 2, dir: 'LEFT' },
      { op: STARTER.supporter, x: 9, y: 4, dir: 'LEFT' },
    ],
  },
  // 16×10 双封锁线 + 底层空巡：无人机贴着 y7 货运道低空掠过再爬升，
  // 所以防空火力压在 (6,8)。北封锁线先由侍者在 (13,1) 吃治疗回费再交由铁厨 (12,1) 接住卡娜蕾，
  // 南封锁线由绯椒 (12,4) 与剑士 (14,4) 守住。
  '1-10': {
    squad: [STARTER.vanguard, STARTER.defender, STARTER.caster, STARTER.sniper, 'op-cayenne', STARTER.supporter, STARTER.medic, STARTER.guard],
    plan: [
      { op: STARTER.vanguard, x: 13, y: 1, dir: 'LEFT' },
      { op: STARTER.defender, x: 12, y: 1, dir: 'LEFT' },
      { op: STARTER.caster, x: 12, y: 0, dir: 'DOWN' },
      { op: STARTER.sniper, x: 6, y: 8, dir: 'UP' },
      { op: 'op-cayenne', x: 12, y: 4, dir: 'LEFT' },
      { op: STARTER.supporter, x: 13, y: 3, dir: 'DOWN' },
      { op: STARTER.medic, x: 14, y: 2, dir: 'LEFT' },
      { op: STARTER.guard, x: 14, y: 4, dir: 'LEFT' },
    ],
    // 卡娜蕾 32 秒入场、移速 0.36，52 秒正好经过开罐器的引爆圈
    devices: [{ id: 'dev-ch1-thermal-opener', atSec: 52 }],
  },
};

/** 静态检查布防坐标：地块类型是否匹配部署类型、是否与装置/其他干员重叠。 */
function placementProblems(stage: StageDef, plan: Placement[]): string[] {
  const problems: string[] = [];
  const taken = new Map<string, string>();
  for (const device of stage.initialDevices ?? []) {
    taken.set(gridKey(device.gridX, device.gridY), `device:${device.type}`);
  }
  for (const step of plan) {
    const def = OPERATOR_MAP[step.op];
    if (!def) {
      problems.push(`${step.op} 不存在`);
      continue;
    }
    const tile = stage.tiles[step.y]?.[step.x];
    const wanted = def.deployType;
    const tileOk = wanted === 'all' ? tile === 'ground' || tile === 'high' : tile === wanted;
    if (!tileOk) {
      problems.push(`${step.op}(${wanted}) 放在 (${step.x},${step.y}) 的地块 ${tile} 上`);
    }
    const key = gridKey(step.x, step.y);
    if (taken.has(key)) {
      problems.push(`${step.op} 与 ${taken.get(key)} 争抢 (${key})`);
    }
    taken.set(key, step.op);
  }
  return problems;
}

/** 装置点火计划：到点后按 id 引爆，用来验证关卡自带的装置确实可用。 */
type DeviceTrigger = { id: string; atSec: number };

function runSolution(
  stage: StageDef,
  solution: { squad: string[]; plan: Placement[]; devices?: DeviceTrigger[] },
  seconds = 300,
) {
  const { squad, plan, devices = [] } = solution;
  const members = squad.map((id) => {
    const operator = OPERATOR_MAP[id];
    return buildBattleSquadMember(operator, createDefaultOperatorGrowth(operator));
  });
  let seed = 0x5eed;
  const engine = new BattleEngine(stage, members, {
    rng: () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 0x100000000;
    },
  });
  let next = 0;
  let pendingDevices = [...devices];
  const firedDevices: string[] = [];
  let pitKills = 0;
  const steps = Math.round(seconds / 0.05);
  for (let i = 0; i < steps && engine.getSnapshot().phase === 'playing'; i += 1) {
    while (next < plan.length) {
      const step = plan[next];
      if (engine.getSnapshot().operators.some((op) => op.def.id === step.op)) {
        next += 1;
        continue;
      }
      // 费用不足时会返回 false，等下一 tick 重试即属正常开局节奏。
      if (!engine.deployOperator(step.op, step.x, step.y, step.dir)) break;
      next += 1;
    }
    for (const operator of engine.getSnapshot().operators) {
      engine.activateSkill(operator.instanceId);
    }
    const elapsed = engine.getSnapshot().elapsedTime;
    pendingDevices = pendingDevices.filter((trigger) => {
      if (elapsed < trigger.atSec) return true;
      if (engine.triggerDevice(trigger.id)) firedDevices.push(trigger.id);
      return false;
    });
    engine.step(0.05);
    pitKills += engine.consumeEvents().filter(({ type }) => type === 'pit_kill').length;
  }
  return { snapshot: engine.getSnapshot(), deployed: next, firedDevices, expectedDevices: devices.length, pitKills };
}

/* ========================================================================== *
 * 地图结构检查
 * ========================================================================== */

function expandRoute(stage: StageDef, routeId: string): GridPos[] {
  const route = stage.routes.find((entry) => entry.id === routeId);
  if (!route) return [];
  const blocked = new Set(
    (stage.initialDevices ?? []).filter((device) => device.type === 'preset_crate').map((device) => gridKey(device.gridX, device.gridY)),
  );
  const checkpoints = resolveRouteCheckpoints(route);
  const full: GridPos[] = [];
  for (let i = 1; i < checkpoints.length; i += 1) {
    const segment = findGridPath(stage.tiles, checkpoints[i - 1], checkpoints[i], blocked);
    if (!segment) return [];
    full.push(...(i === 1 ? segment : segment.slice(1)));
  }
  return full;
}

describe('Chapter 1 redesign — stage data', () => {
  it('passes validateStageDef for all ten campaign stages', () => {
    for (const stage of CHAPTER1_STAGES) {
      const result = validate(stage);
      const errors = result.issues.filter((issue) => issue.severity === 'error');
      expect(errors, `${stage.code}: ${JSON.stringify(errors)}`).toHaveLength(0);
    }
  });

  it('varies map sizes instead of reusing a single template', () => {
    const sizes = new Set(CHAPTER1_STAGES.map((stage) => `${stage.cols}x${stage.rows}`));
    expect(sizes.size).toBe(CHAPTER1_STAGES.length);
    for (const stage of CHAPTER1_STAGES) {
      expect(stage.cols).toBeGreaterThanOrEqual(4);
      expect(stage.cols).toBeLessThanOrEqual(20);
      expect(stage.rows).toBeGreaterThanOrEqual(3);
      expect(stage.rows).toBeLessThanOrEqual(14);
      // 地图尺寸必须与 tiles 实际形状一致，避免字符地图写漏一行/一格。
      expect(stage.tiles).toHaveLength(stage.rows);
      for (const row of stage.tiles) {
        expect(row).toHaveLength(stage.cols);
      }
    }
  });

  it('keeps both boss encounters on their original stage ids', () => {
    expect(CHAPTER1_STAGE_MAP['stage-1-5'].isBossStage).toBe(true);
    expect(CHAPTER1_STAGE_MAP['stage-1-10'].isBossStage).toBe(true);
    expect(CHAPTER1_STAGE_MAP['stage-1-5'].spawns.some((spawn) => spawn.enemyId === 'enemy-boss-ringpull')).toBe(true);
    expect(CHAPTER1_STAGE_MAP['stage-1-10'].spawns.some((spawn) => spawn.enemyId === 'enemy-boss-canele')).toBe(true);
  });

  it('keeps the story anchors and rewards intact', () => {
    const anchors = CHAPTER1_STAGES.flatMap((stage) => [stage.beforeScriptId, stage.afterScriptId]).filter(Boolean);
    expect(anchors.length).toBeGreaterThanOrEqual(8);
    for (const stage of CHAPTER1_STAGES) {
      expect(stage.firstClearRewards?.tokens).toBeGreaterThan(0);
      expect(stage.repeatRewards?.tokens).toBeGreaterThan(0);
      expect(stage.challengeRule?.title).toBeTruthy();
    }
  });

  it('uses the chapter mechanics the redesign introduces', () => {
    const all = CHAPTER1_STAGES;
    const airStages = all.filter((stage) => stage.routes.some((route) => route.isAirRoute));
    expect(airStages.map((stage) => stage.code)).toEqual(expect.arrayContaining(['1-7', '1-10']));
    for (const stage of airStages) {
      for (const route of stage.routes.filter(({ isAirRoute }) => isAirRoute)) {
        expect(stage.spawns.some(({ routeId, enemyId }) => routeId === route.id && ENEMY_MAP[enemyId]?.isFlying)).toBe(true);
      }
    }

    const caravan = CHAPTER1_STAGE_MAP['stage-1-7'];
    const southPath = expandRoute(caravan, 'route-caravan-south');
    const hasteTiles = caravan.terrainTraits?.filter(({ trait }) => trait === 'haste_belt');
    expect(hasteTiles).toHaveLength(2);
    for (const { x, y } of hasteTiles ?? []) expect(southPath).toContainEqual({ x, y });

    const traitTypes = new Set(all.flatMap((stage) => (stage.terrainTraits ?? []).map((trait) => trait.trait)));
    expect([...traitTypes]).toEqual(
      expect.arrayContaining(['atk_icing', 'burn_caramel', 'haste_belt', 'heal_cream', 'taunt_up']),
    );

    const deviceTypes = new Set(all.flatMap((stage) => (stage.initialDevices ?? []).map((device) => device.type)));
    expect([...deviceTypes]).toEqual(
      expect.arrayContaining(['candy_bomb', 'gramophone', 'preset_crate', 'supply_station']),
    );

    // 路障改道是本轮新增的战术层，必须在有货箱的关卡里真正启用动态寻路。
    for (const stage of all) {
      if ((stage.initialDevices ?? []).some((device) => device.type === 'preset_crate')) {
        expect(stage.useDynamicPathfinding, `${stage.code} 有货箱却没有开启动态寻路`).toBe(true);
      }
    }
  });

  it('keeps every ground route physically connected after preset crates', () => {
    for (const stage of CHAPTER1_STAGES) {
      for (const route of stage.routes) {
        if (route.isAirRoute) continue;
        const path = expandRoute(stage, route.id);
        expect(path.length, `${stage.code}/${route.id} has no walkable path`).toBeGreaterThan(1);
        const end = path[path.length - 1];
        expect(stage.tiles[end.y][end.x], `${stage.code}/${route.id} 终点不在终点格上`).toBe('goal');
      }
    }
  });

  it('never places a device or terrain trait on an illegal tile', () => {
    for (const stage of CHAPTER1_STAGES) {
      for (const device of stage.initialDevices ?? []) {
        const tile = stage.tiles[device.gridY][device.gridX];
        expect(['spawn', 'goal', 'pit']).not.toContain(tile);
      }
      for (const trait of stage.terrainTraits ?? []) {
        expect(['wall', 'pit']).not.toContain(stage.tiles[trait.y][trait.x]);
      }
    }
  });

  it('lets both cargo station roadblocks be placed while preserving every route', () => {
    const engine = new BattleEngine(CHAPTER1_STAGE_MAP['stage-1-5'], []);
    const before = engine.getSnapshot();
    expect(engine.placeCrate(4, 2)).toBeTruthy();
    expect(engine.placeCrate(7, 2)).toBeTruthy();
    const after = engine.getSnapshot();
    expect(after.crateStock).toBe(0);
    expect(after.cost).toBe(before.cost - 8);
    expect(after.dynamicRoutes).not.toEqual(before.dynamicRoutes);
    expect(after.dynamicRoutes.map(({ id, waypoints }) => [id, waypoints.at(-1)])).toEqual(
      before.dynamicRoutes.map(({ id, waypoints }) => [id, waypoints.at(-1)]),
    );
  });

  it('diverts the 1-8 freight route to the eastern shaft as soon as the west shaft is blocked', () => {
    const engine = new BattleEngine(CHAPTER1_STAGE_MAP['stage-1-8'], []);
    const getFreightWaypoints = () => engine.getSnapshot().dynamicRoutes.find(({ id }) => id === 'route-night-freight')?.waypoints;
    expect(getFreightWaypoints()).toContainEqual({ x: 5, y: 7 });
    expect(engine.placeCrate(5, 6)).toBeTruthy();
    const diverted = getFreightWaypoints();
    expect(diverted?.some(({ y }) => y === 8)).toBe(true);
    expect(diverted?.at(-1)).toEqual({ x: 15, y: 4 });
    expect(engine.placeCrate(7, 1)).toBeTruthy();
    expect(engine.placeCrate(8, 4)).toBeTruthy();
    expect(engine.getSnapshot().crateStock).toBe(0);
  });

  it('puts the finale healing spots on deployable anti-air platforms', () => {
    const stage = CHAPTER1_STAGE_MAP['stage-1-10'];
    const healingTiles = stage.terrainTraits?.filter(({ trait }) => trait === 'heal_cream');
    expect(healingTiles).toHaveLength(2);
    expect(healingTiles?.every(({ x, y }) => stage.tiles[y][x] === 'high')).toBe(true);
  });
});

/**
 * 节奏预算（秒）：参考解实测通关时长 ×1.3~1.4。
 * 它同时是一道「僵持」护栏——高 DEF 敌人（沙丁鱼 DEF 460）一旦被物理阻挡位
 * 堵在法伤覆盖之外，就会原地被磨上一两百秒，时长暴涨即触发失败。
 */
const CLEAR_TIME_BUDGET: Record<string, number> = {
  '1-1': 70,
  '1-2': 77,
  '1-3': 78,
  '1-4': 72,
  '1-5': 85,
  '1-6': 78,
  '1-7': 103,
  '1-8': 112,
  '1-9': 78,
  // 1-10 的卡娜蕾补上「真空封装 / 无菌霜环 / 低温保鲜域」后，参考解实测 152.3s
  // （Boss 在 152.3s 倒下，那一刻铁厨还剩 408/2210，全程最低探到 113/2210）。
  // 这条线本来就没有安全余量：北封锁线唯一的输出位够不到 x11 之前的她，
  // 整场全靠 (12,1) 铁厨顶住 90 秒——5% 的残血不是手感问题，是关卡编成问题，
  // 已在 docs/enemies/ch1-boss-audit-1-5-1-10.md 里作为待办上报给关卡设计师。
  '1-10': 195,
};

describe('Chapter 1 redesign — reference solutions', () => {
  const availableOperators = new Set(INITIAL_OPERATOR_IDS);
  for (const stage of CHAPTER1_STAGES) {
    const solution = REFERENCE_SOLUTIONS[stage.code];
    const unavailableOperators = solution?.squad.filter((id) => !availableOperators.has(id));
    const rewardId = stage.firstClearRewards?.unlocksOperatorId;
    if (rewardId) availableOperators.add(rewardId);
    it(`${stage.code} is cleared by its reference deployment without a single leak`, () => {
      expect(solution, `${stage.code} 缺少参考解`).toBeDefined();
      expect(unavailableOperators, `${stage.code} 参考解用了首通前未持有的干员`).toEqual([]);

      const problems = placementProblems(stage, solution.plan);
      expect(problems, `${stage.code} 参考解落位非法：\n${problems.join('\n')}`).toHaveLength(0);

      const { snapshot, deployed, firedDevices, expectedDevices, pitKills } = runSolution(stage, solution);
      if (stage.code === '1-4') expect(pitKills).toBeGreaterThan(0);
      if (stage.code === '1-3') expect(snapshot.devices.find(({ def }) => def.type === 'gramophone')?.owner).toBe('friendly');
      expect(deployed, `${stage.code} 参考解有未能上场的干员`).toBe(solution.plan.length);
      expect(firedDevices, `${stage.code} 有计划内的装置没能引爆`).toHaveLength(expectedDevices);
      expect(snapshot.leakedEnemies, `${stage.code} 出现漏怪`).toBe(0);
      expect(snapshot.phase, `${stage.code} 未在 300 秒内通关`).toBe('victory');
      expect(snapshot.life).toBe(snapshot.maxLife);

      // 节奏预算：取实测通关时长 ×1.3~1.4 的余量。它同时是一道「僵持」护栏——
      // 高 DEF 敌人（如沙丁鱼 DEF 460）一旦被物理阻挡位堵在法伤覆盖之外，
      // 就会原地被磨上一两百秒，时长暴涨即触发失败。
      const budget = CLEAR_TIME_BUDGET[stage.code];
      expect(budget, `${stage.code} 缺少节奏预算`).toBeGreaterThan(0);
      expect(
        snapshot.elapsedTime,
        `${stage.code} 通关耗时 ${snapshot.elapsedTime.toFixed(1)}s 超出 ${budget}s 预算，疑似有敌人被卡住不打`,
      ).toBeLessThan(budget);
    });
  }
});
