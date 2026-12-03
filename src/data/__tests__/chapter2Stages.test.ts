import { describe, expect, it } from 'vitest';
import { BattleEngine } from '../../core/BattleEngine';
import { findGridPath, gridKey, resolveRouteCheckpoints } from '../../core/Pathfinding';
import { CHAPTER2_ENEMY_MAP } from '../chapter2Enemies';
import { CHAPTER2_STAGES, CHAPTER2_STAGE_MAP } from '../chapter2Stages';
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
 * 设计约定与提需单一致：
 * - 第二章十关全部按「卡池干员可用」的假设给参考解。主线关卡一律不送干员，
 *   所以参考解默认玩家已经从中坚池/精英池里抽到了 2~4 名新干员；
 * - 布防顺序即真实开局的费用节奏（先上便宜的先锋/铁厨压住第一波，再补法伤与治疗）；
 * - 每套布防都必须做到「零漏怪 + 满血通关」，Boss 关也不例外；
 * - 干员只上场一次，阵亡不补位——参考解是一份固定脚本，补位会把 DP 漏在重复上场上。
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
  specialist: 'op-basic-specialist',
} as const;

/** 已抽到的中坚/精英干员。第二章参考解按「中坚 + 精英混编」的合理抽卡进度取用。 */
const PULLED = {
  croissant: 'op-croissant',
  sera: 'op-sera',
  cayenne: 'op-cayenne',
  strawberry: 'op-strawberry',
  macaron: 'op-macaron',
  pudding: 'op-pudding',
  blueberry: 'op-blueberry',
  mint: 'op-mint',
} as const;

const REFERENCE_SOLUTIONS: Record<
  string,
  { squad: string[]; plan: Placement[]; devices?: { id: string; atSec: number }[] }
> = {
  // 10×5 单线窄路：布丁在 (5,2) 卡住转角，两门远程看同一段路面，先锋在最前面挣费。
  '2-1': {
    squad: [STARTER.vanguard, STARTER.sniper, STARTER.defender, STARTER.caster, STARTER.medic],
    plan: [
      { op: STARTER.vanguard, x: 2, y: 1, dir: 'RIGHT' },
      { op: STARTER.sniper, x: 2, y: 0, dir: 'RIGHT' },
      { op: STARTER.defender, x: 5, y: 2, dir: 'LEFT' },
      { op: STARTER.caster, x: 5, y: 0, dir: 'DOWN' },
      { op: STARTER.medic, x: 3, y: 3, dir: 'UP' },
    ],
  },
  // 11×7 双阶梯反向汇入 (5,0) 门楼：两路各一个地面位，高台集中压在门楼前。
  '2-2': {
    squad: [STARTER.defender, STARTER.vanguard, PULLED.cayenne, STARTER.guard, STARTER.sniper, STARTER.caster, STARTER.medic],
    plan: [
      { op: STARTER.defender, x: 1, y: 2, dir: 'UP' },
      { op: STARTER.vanguard, x: 1, y: 4, dir: 'UP' },
      { op: PULLED.cayenne, x: 4, y: 0, dir: 'RIGHT' },
      { op: STARTER.guard, x: 6, y: 0, dir: 'LEFT' },
      { op: STARTER.sniper, x: 3, y: 2, dir: 'LEFT' },
      { op: STARTER.caster, x: 7, y: 2, dir: 'RIGHT' },
      { op: STARTER.medic, x: 3, y: 4, dir: 'LEFT' },
    ],
  },
  // 12×5 破壳教学：布丁挡住 (6,2)，两门法伤在 (7,3)/(7,0) 覆盖同一个收尾格，
  // 最后一格用阻挡 2 的先锋兜底——热封盾兵吃两格阻挡，近卫（阻挡 1）接不住它。
  '2-3': {
    squad: [PULLED.croissant, STARTER.caster, PULLED.pudding, STARTER.vanguard, PULLED.blueberry, STARTER.sniper, STARTER.medic],
    plan: [
      { op: PULLED.croissant, x: 2, y: 1, dir: 'RIGHT' },
      { op: STARTER.caster, x: 3, y: 0, dir: 'DOWN' },
      { op: PULLED.pudding, x: 6, y: 2, dir: 'LEFT' },
      { op: STARTER.vanguard, x: 8, y: 1, dir: 'LEFT' },
      { op: PULLED.blueberry, x: 7, y: 3, dir: 'UP' },
      { op: STARTER.sniper, x: 7, y: 0, dir: 'DOWN' },
      { op: STARTER.medic, x: 6, y: 3, dir: 'UP' },
    ],
  },
  // 13×5 沸油长廊：整条路面都是沸油，站位本身就是交换——治疗必须跟上。
  '2-4': {
    squad: [STARTER.vanguard, STARTER.sniper, STARTER.medic, STARTER.defender, STARTER.caster, STARTER.supporter],
    plan: [
      { op: STARTER.vanguard, x: 2, y: 1, dir: 'RIGHT' },
      { op: STARTER.sniper, x: 11, y: 0, dir: 'DOWN' },
      { op: STARTER.medic, x: 6, y: 3, dir: 'UP' },
      { op: STARTER.defender, x: 7, y: 1, dir: 'LEFT' },
      { op: STARTER.caster, x: 7, y: 0, dir: 'DOWN' },
      { op: STARTER.supporter, x: 3, y: 3, dir: 'UP' },
    ],
  },
  // 14×8 黑椒铁道：拉环从北轨来并会在爆弹雨后高速穿单盾，
  // 南轨由先锋+铁厨+绯椒接流，北轨转角 (11,2) 由布丁兜底防突破，高台医疗稳住双线血线。
  '2-5': {
    squad: [STARTER.defender, PULLED.cayenne, STARTER.vanguard, PULLED.pudding, STARTER.sniper, PULLED.macaron, STARTER.caster, STARTER.medic],
    plan: [
      { op: STARTER.vanguard, x: 6, y: 4, dir: 'LEFT' },
      { op: STARTER.sniper, x: 9, y: 2, dir: 'RIGHT' },
      { op: STARTER.defender, x: 8, y: 4, dir: 'LEFT' },
      { op: PULLED.macaron, x: 9, y: 3, dir: 'RIGHT' },
      { op: STARTER.medic, x: 8, y: 2, dir: 'DOWN' },
      { op: PULLED.cayenne, x: 10, y: 4, dir: 'LEFT' },
      { op: PULLED.pudding, x: 11, y: 2, dir: 'DOWN' },
      { op: STARTER.caster, x: 8, y: 5, dir: 'UP' },
    ],
  },
  // 13×5 辣雾温室：喷汽哨兵专打高台，治疗得压在中段，别让它把后排点掉。
  '2-6': {
    squad: [STARTER.vanguard, PULLED.pudding, STARTER.defender, STARTER.guard, STARTER.sniper, STARTER.caster, PULLED.blueberry, STARTER.medic],
    plan: [
      { op: STARTER.vanguard, x: 2, y: 1, dir: 'RIGHT' },
      { op: PULLED.pudding, x: 6, y: 1, dir: 'LEFT' },
      { op: STARTER.defender, x: 9, y: 1, dir: 'LEFT' },
      { op: STARTER.sniper, x: 3, y: 0, dir: 'DOWN' },
      { op: STARTER.caster, x: 8, y: 0, dir: 'DOWN' },
      { op: STARTER.medic, x: 7, y: 3, dir: 'UP' },
      { op: PULLED.blueberry, x: 6, y: 3, dir: 'UP' },
      { op: STARTER.guard, x: 11, y: 1, dir: 'LEFT' },
    ],
  },
  // 14×6 熔岩阶梯 Z 形双街：两条街都要有地面位，沸油格上靠治疗换时间。
  '2-7': {
    squad: [STARTER.vanguard, PULLED.pudding, STARTER.defender, STARTER.caster, PULLED.blueberry, STARTER.medic, PULLED.strawberry, PULLED.macaron],
    plan: [
      { op: STARTER.vanguard, x: 2, y: 1, dir: 'RIGHT' },
      { op: PULLED.pudding, x: 10, y: 3, dir: 'LEFT' },
      { op: STARTER.defender, x: 10, y: 1, dir: 'LEFT' },
      { op: STARTER.medic, x: 9, y: 0, dir: 'DOWN' },
      { op: STARTER.caster, x: 8, y: 0, dir: 'DOWN' },
      { op: PULLED.blueberry, x: 9, y: 2, dir: 'DOWN' },
      { op: PULLED.strawberry, x: 9, y: 4, dir: 'UP' },
      { op: PULLED.macaron, x: 3, y: 0, dir: 'DOWN' },
    ],
  },
  // 16×10 失控的万味副炉：三座泄压阀 + 北街/南街/货运竖井三路出怪。
  // 北街交 (10,1)，南街交 (8,4)，货运线借 x5 竖井爬上南街，两门法伤分别压两街。
  '2-8': {
    squad: [PULLED.pudding, STARTER.defender, STARTER.vanguard, STARTER.medic, STARTER.sniper, STARTER.caster, PULLED.blueberry, PULLED.strawberry],
    plan: [
      { op: PULLED.pudding, x: 10, y: 1, dir: 'LEFT' },
      { op: STARTER.defender, x: 8, y: 4, dir: 'LEFT' },
      { op: STARTER.vanguard, x: 10, y: 4, dir: 'LEFT' },
      { op: STARTER.medic, x: 6, y: 0, dir: 'DOWN' },
      { op: STARTER.sniper, x: 9, y: 0, dir: 'DOWN' },
      { op: STARTER.caster, x: 8, y: 2, dir: 'UP' },
      { op: PULLED.blueberry, x: 8, y: 5, dir: 'UP' },
      { op: PULLED.strawberry, x: 8, y: 6, dir: 'UP' },
    ],
    devices: [
      { id: 'dev-ch2-valve-a', atSec: 20 },
      { id: 'dev-ch2-valve-b', atSec: 32 },
      { id: 'dev-ch2-valve-c', atSec: 48 },
    ],
  },
  // 17×9 铁皮压力釜的围城：三个地面入口 + 越墙空袭。
  // 南线在 (8,4) 交汇，那里铺了一格凉茶补给；东端高台 (15,5) 是全场唯一能打 (16,4) 的防空位。
  '2-9': {
    squad: [STARTER.defender, PULLED.pudding, STARTER.vanguard, STARTER.medic, STARTER.sniper, STARTER.caster, PULLED.blueberry, PULLED.strawberry],
    plan: [
      { op: STARTER.defender, x: 8, y: 4, dir: 'LEFT' },
      { op: PULLED.pudding, x: 10, y: 1, dir: 'LEFT' },
      { op: STARTER.vanguard, x: 2, y: 1, dir: 'RIGHT' },
      { op: STARTER.medic, x: 7, y: 0, dir: 'DOWN' },
      { op: STARTER.sniper, x: 15, y: 5, dir: 'UP' },
      { op: STARTER.caster, x: 8, y: 2, dir: 'UP' },
      { op: PULLED.blueberry, x: 8, y: 3, dir: 'DOWN' },
      { op: PULLED.strawberry, x: 8, y: 5, dir: 'UP' },
    ],
  },
  // 18×11 赤焰主炉：萨拉米被布丁钉在祭坛中段 (10,1)——这一格同时落在两座泄压阀的
  // 白汽半径里，也是四块高台的交点。两门法伤打领域外的窗口，两座阀门轮流撕领域。
  '2-10': {
    squad: [PULLED.pudding, STARTER.defender, STARTER.caster, STARTER.medic, PULLED.macaron, STARTER.supporter, PULLED.blueberry, PULLED.strawberry],
    plan: [
      { op: PULLED.pudding, x: 10, y: 1, dir: 'LEFT' },
      { op: STARTER.defender, x: 8, y: 7, dir: 'LEFT' },
      { op: STARTER.caster, x: 9, y: 2, dir: 'UP' },
      { op: STARTER.supporter, x: 8, y: 6, dir: 'DOWN' },
      { op: PULLED.strawberry, x: 9, y: 6, dir: 'DOWN' },
      { op: PULLED.macaron, x: 14, y: 2, dir: 'UP' },
      { op: PULLED.blueberry, x: 8, y: 2, dir: 'RIGHT' },
      { op: STARTER.medic, x: 9, y: 0, dir: 'DOWN' },
    ],
    devices: [
      { id: 'dev-ch2-finale-valve-w', atSec: 60 },
      { id: 'dev-ch2-finale-valve-e', atSec: 84 },
    ],
  },
};

/**
 * 节奏预算（秒）：参考解实测通关时长 ×1.3~1.5。
 * 它同时是一道「僵持」护栏——高 DEF 敌人（热封盾兵 DEF 780 / 沙丁鱼 DEF 460）
 * 一旦被物理阻挡位堵在法伤覆盖之外，就会原地被磨上一两百秒，时长暴涨即触发失败。
 */
const CLEAR_TIME_BUDGET: Record<string, number> = {
  '2-1': 68,
  '2-2': 98,
  '2-3': 92,
  '2-4': 95,
  '2-5': 115,
  '2-6': 104,
  '2-7': 132,
  '2-8': 152,
  '2-9': 176,
  '2-10': 145,
};

function placementProblems(stage: StageDef, plan: Placement[]): string[] {
  const problems: string[] = [];
  const taken = new Map<string, string>();
  for (const device of stage.initialDevices ?? []) {
    taken.set(gridKey(device.gridX, device.gridY), `装置:${device.type}`);
  }
  for (const step of plan) {
    const def = OPERATOR_MAP[step.op];
    expect(def, `未知干员 ${step.op}`).toBeDefined();
    const tile = stage.tiles[step.y]?.[step.x];
    const wanted = def.deployType;
    const tileOk = wanted === 'all' ? tile === 'ground' || tile === 'high' : tile === wanted;
    if (!tileOk) problems.push(`${step.op}(${wanted}) 放在 (${step.x},${step.y}) 的地块 ${tile} 上`);
    const key = gridKey(step.x, step.y);
    if (taken.has(key)) problems.push(`${step.op} 与 ${taken.get(key)} 争抢 (${key})`);
    taken.set(key, step.op);
  }
  if (plan.length > (stage.deploymentLimit ?? 8)) {
    problems.push(`参考解 ${plan.length} 人超出部署上限 ${stage.deploymentLimit}`);
  }
  return problems;
}

/** 装置点火计划：到点后按 id 引爆，用来验证关卡自带的装置确实可用。 */
type DeviceTrigger = { id: string; atSec: number };

type DeviceTriggerEvent = { deviceId: string; label: string; atSec: number };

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
  const deployedIds = new Set<string>();
  let pendingDevices = [...devices];
  const firedDevices: DeviceTriggerEvent[] = [];
  const leaks: string[] = [];
  const steps = Math.round(seconds / 0.05);
  for (let i = 0; i < steps && engine.getSnapshot().phase === 'playing'; i += 1) {
    while (next < plan.length) {
      const step = plan[next];
      if (deployedIds.has(step.op)) {
        next += 1;
        continue;
      }
      // 费用不足时会返回 false，等下一 tick 重试即属正常开局节奏。
      if (!engine.deployOperator(step.op, step.x, step.y, step.dir)) break;
      deployedIds.add(step.op);
      next += 1;
    }
    for (const operator of engine.getSnapshot().operators) {
      engine.activateSkill(operator.instanceId);
    }
    const elapsed = engine.getSnapshot().elapsedTime;
    pendingDevices = pendingDevices.filter((trigger) => {
      if (elapsed < trigger.atSec) return true;
      if (!engine.triggerDevice(trigger.id)) return elapsed < trigger.atSec + 6;
      return false;
    });
    engine.step(0.05);
    for (const event of engine.consumeEvents()) {
      if (event.type === 'device_trigger') {
        firedDevices.push({
          deviceId: event.deviceId,
          label: event.label,
          atSec: engine.getSnapshot().elapsedTime,
        });
      }
      if (event.type === 'enemy_leak') {
        leaks.push(`${event.enemyDefId ?? '?'}@${event.x},${event.y} t=${engine.getSnapshot().elapsedTime.toFixed(1)}`);
      }
    }
  }
  return { snapshot: engine.getSnapshot(), deployed: deployedIds.size, firedDevices, leaks, expectedDevices: devices.length };
}

/* ========================================================================== *
 * 地图结构检查
 * ========================================================================== */

function expandRoute(stage: StageDef, routeId: string): GridPos[] {
  const route = stage.routes.find((entry) => entry.id === routeId);
  if (!route) return [];
  const blocked = new Set(
    (stage.initialDevices ?? [])
      .filter((device) => device.type === 'preset_crate')
      .map((device) => gridKey(device.gridX, device.gridY)),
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

describe('Chapter 2 — stage data', () => {
  it('passes validateStageDef for all ten campaign stages', () => {
    for (const stage of CHAPTER2_STAGES) {
      const errors = validate(stage).issues.filter((issue) => issue.severity === 'error');
      expect(errors, `${stage.code}: ${JSON.stringify(errors)}`).toHaveLength(0);
    }
  });

  it('varies map sizes instead of reusing a single template', () => {
    // 十关里允许一对同尺寸（2-4 / 2-6 都是 13×5 的窄长廊），但绝不允许复用同一套模板。
    const sizes = new Set(CHAPTER2_STAGES.map((stage) => `${stage.cols}x${stage.rows}`));
    expect(sizes.size).toBeGreaterThanOrEqual(CHAPTER2_STAGES.length - 1);
    expect(new Set(CHAPTER2_STAGES.map((stage) => stage.cols)).size).toBeGreaterThanOrEqual(6);
    expect(new Set(CHAPTER2_STAGES.map((stage) => stage.rows)).size).toBeGreaterThanOrEqual(4);
    for (const stage of CHAPTER2_STAGES) {
      expect(stage.cols).toBeGreaterThanOrEqual(5);
      expect(stage.cols).toBeLessThanOrEqual(20);
      expect(stage.rows).toBeGreaterThanOrEqual(3);
      expect(stage.rows).toBeLessThanOrEqual(14);
      expect(stage.tiles).toHaveLength(stage.rows);
      for (const row of stage.tiles) expect(row).toHaveLength(stage.cols);
    }
  });

  it('never hands a new operator out through a main-stage first clear', () => {
    // 提需单硬约束：第二章 5 名新干员全部走卡池，主线关卡不得白送。
    for (const stage of CHAPTER2_STAGES) {
      expect(stage.firstClearRewards?.unlocksOperatorId, `${stage.code} 仍在首通送干员`).toBeUndefined();
      expect(stage.stageKind).toBe('main');
    }
  });

  it('keeps the economy and unlock-ticket curve the brief asks for', () => {
    for (const stage of CHAPTER2_STAGES) {
      expect(stage.firstClearRewards?.tokens, `${stage.code} 缺少首通代币`).toBeGreaterThan(0);
      expect(stage.repeatRewards?.tokens, `${stage.code} 缺少重复代币`).toBeGreaterThan(0);
      expect(stage.challengeRule?.title, `${stage.code} 缺少突袭词条`).toBeTruthy();
      expect(stage.challengeRule?.description).toBeTruthy();
      expect(stage.beforeScriptId).toBe(`ch2-${stage.code}-before`);
      expect(stage.afterScriptId).toBe(`ch2-${stage.code}-after`);
      expect(stage.maxCost).toBe(99);
    }
    // 提需单要求 2-4 / 2-7 首通必送解锁券，作为「推图即可攒到一次保底」的节拍点。
    expect(CHAPTER2_STAGE_MAP['stage-2-4'].firstClearRewards?.unlockTickets).toBeGreaterThanOrEqual(1);
    expect(CHAPTER2_STAGE_MAP['stage-2-7'].firstClearRewards?.unlockTickets).toBeGreaterThanOrEqual(1);
  });

  it('keeps both boss encounters flagged and on their own battle track', () => {
    const bossCodes = CHAPTER2_STAGES.filter((stage) => stage.isBossStage).map((stage) => stage.code);
    expect(bossCodes).toEqual(['2-5', '2-10']);
    expect(CHAPTER2_STAGE_MAP['stage-2-5'].spawns.some(({ enemyId }) => enemyId === 'enemy-boss-ringpull')).toBe(true);
    expect(CHAPTER2_STAGE_MAP['stage-2-10'].spawns.some(({ enemyId }) => enemyId === 'enemy-boss-salami')).toBe(true);
    expect(CHAPTER2_ENEMY_MAP['enemy-boss-salami'].exclusiveBgm).toBe('bgm_boss_salami');
  });

  it('uses the two chapter-2 mechanics: boiling oil terrain and geothermal valves', () => {
    const traitTypes = new Set(CHAPTER2_STAGES.flatMap((stage) => (stage.terrainTraits ?? []).map((trait) => trait.trait)));
    expect([...traitTypes]).toEqual(expect.arrayContaining(['boiling_oil', 'burn_caramel', 'heal_cream', 'atk_icing']));

    const oilStages = CHAPTER2_STAGES.filter((stage) =>
      (stage.terrainTraits ?? []).some(({ trait }) => trait === 'boiling_oil'),
    ).map((stage) => stage.code);
    expect(oilStages).toEqual(expect.arrayContaining(['2-4', '2-7', '2-10']));

    const valveStages = CHAPTER2_STAGES.filter((stage) =>
      (stage.initialDevices ?? []).some(({ type }) => type === 'geothermal_valve'),
    ).map((stage) => stage.code);
    expect(valveStages).toEqual(['2-8', '2-10']);

    // 2-8 三座阀、2-10 两座阀——阀门数量是这两关的核心交互量。
    const countValves = (code: string) =>
      (CHAPTER2_STAGE_MAP[`stage-${code}`].initialDevices ?? []).filter(({ type }) => type === 'geothermal_valve').length;
    expect(countValves('2-8')).toBe(3);
    expect(countValves('2-10')).toBe(2);
  });

  it('keeps every geothermal valve able to reach the boss arena it is built for', () => {
    // 2-10 的萨拉米会被钉在祭坛中段；阀门半径必须真的够得到那条封锁线，
    // 否则「泄压破防」只是块装饰（曾经就踩过这个坑）。
    const finale = CHAPTER2_STAGE_MAP['stage-2-10'];
    const northPath = expandRoute(finale, 'route-finale-north');
    const valves = (finale.initialDevices ?? []).filter(({ type }) => type === 'geothermal_valve');
    for (const valve of valves) {
      const radius = valve.radius ?? 0;
      const reaches = northPath.some(
        ({ x, y }) => Math.hypot(x - valve.gridX, y - valve.gridY) <= radius,
      );
      expect(reaches, `${valve.id} 半径 ${radius} 够不到北祭道`).toBe(true);
    }
    // 两座阀门必须各自至少罩住 3 格北祭道，才能覆盖萨拉米被拦下的那段窗口。
    for (const valve of valves) {
      const covered = northPath.filter(
        ({ x, y }) => Math.hypot(x - valve.gridX, y - valve.gridY) <= (valve.radius ?? 0),
      );
      expect(covered.length, `${valve.id} 只罩住 ${covered.length} 格北祭道`).toBeGreaterThanOrEqual(3);
    }
  });

  it('keeps every ground route physically connected and ending on the goal', () => {
    for (const stage of CHAPTER2_STAGES) {
      for (const route of stage.routes) {
        if (route.isAirRoute) continue;
        const path = expandRoute(stage, route.id);
        expect(path.length, `${stage.code}/${route.id} 走不通`).toBeGreaterThan(1);
        const end = path[path.length - 1];
        expect(stage.tiles[end.y][end.x], `${stage.code}/${route.id} 终点不在终点格上`).toBe('goal');
      }
    }
  });

  it('never places a device or terrain trait on an illegal tile', () => {
    for (const stage of CHAPTER2_STAGES) {
      for (const device of stage.initialDevices ?? []) {
        const tile = stage.tiles[device.gridY][device.gridX];
        expect(['spawn', 'goal', 'pit']).not.toContain(tile);
      }
      for (const trait of stage.terrainTraits ?? []) {
        expect(['wall', 'pit']).not.toContain(stage.tiles[trait.y][trait.x]);
      }
    }
  });

  it('marks every air route with actual flying enemies', () => {
    for (const stage of CHAPTER2_STAGES) {
      for (const route of stage.routes.filter(({ isAirRoute }) => isAirRoute)) {
        const usesFlying = stage.spawns.some(
          ({ routeId, enemyId }) => routeId === route.id && ENEMY_MAP[enemyId]?.isFlying,
        );
        expect(usesFlying, `${stage.code}/${route.id} 是空中路线却没有飞行单位`).toBe(true);
      }
    }
  });
});

/* ========================================================================== *
 * 萨拉米高压领域 ↔ 泄压阀门
 * ========================================================================== */

describe('Chapter 2 — salami pressure domain', () => {
  const DOMAIN_ID = 'buff-salami-pressure-domain';
  const OVERHEAT_ID = 'buff-salami-overheat';

  function runUntilBossEntersArena(stage: StageDef, atSec: number) {
    const members = [PULLED.pudding, STARTER.caster, STARTER.medic].map((id) => {
      const operator = OPERATOR_MAP[id];
      return buildBattleSquadMember(operator, createDefaultOperatorGrowth(operator));
    });
    const engine = new BattleEngine(stage, members);
    engine.deployOperator(PULLED.pudding, 10, 1, 'LEFT');
    let valveTriggered = false;
    const steps = Math.round(atSec / 0.05);
    for (let i = 0; i < steps && engine.getSnapshot().phase === 'playing'; i += 1) {
      // 第 62 秒拉西侧阀门：此时萨拉米刚被钉在 (10,1)，领域已开。
      if (!valveTriggered && engine.getSnapshot().elapsedTime >= 62) {
        valveTriggered = engine.triggerDevice('dev-ch2-finale-valve-w');
      }
      engine.step(0.05);
    }
    return engine;
  }

  it('opens the overpressure domain on schedule, not never', () => {
    // 回归用：`pressureDomainNextAt` 曾经每帧被重算，条件恒假，领域一次都没开过。
    const stage = CHAPTER2_STAGE_MAP['stage-2-10'];
    const members = [PULLED.pudding, STARTER.caster].map((id) => {
      const operator = OPERATOR_MAP[id];
      return buildBattleSquadMember(operator, createDefaultOperatorGrowth(operator));
    });
    const engine = new BattleEngine(stage, members);
    engine.deployOperator(PULLED.pudding, 10, 1, 'LEFT');
    let sawDomain = false;
    const steps = Math.round(70 / 0.05);
    for (let i = 0; i < steps && engine.getSnapshot().phase === 'playing'; i += 1) {
      engine.step(0.05);
      const boss = engine.getSnapshot().enemies.find(({ def }) => def.id === 'enemy-boss-salami');
      if (boss?.buffs.some(({ id }) => id === DOMAIN_ID)) sawDomain = true;
    }
    expect(sawDomain, '萨拉米的高压领域一次都没有开启').toBe(true);
  });

  it('lets the west altar valve strip the domain and apply overheat', () => {
    const stage = CHAPTER2_STAGE_MAP['stage-2-10'];
    const engine = runUntilBossEntersArena(stage, 66);
    const boss = engine.getSnapshot().enemies.find(({ def }) => def.id === 'enemy-boss-salami');
    expect(boss, '萨拉米不在场').toBeDefined();
    expect(boss?.buffs.some(({ id }) => id === OVERHEAT_ID), '泄压阀没能把领域换成过热虚弱').toBe(true);
    expect(boss?.buffs.some(({ id }) => id === DOMAIN_ID), '领域没有被拔掉').toBe(false);
  });

  it('emits cleansing steam only for enemies whose burn the valve removed', () => {
    const engine = runUntilBossEntersArena(CHAPTER2_STAGE_MAP['stage-2-10'], 61);
    const boss = engine['enemies'].find(({ def }) => def.id === 'enemy-boss-salami')!;
    boss.buffs.push({
      id: 'test-visual-burn', label: '灼烧', duration: 3, remaining: 3, tickTimer: 0,
      color: '#FF0000', dotVisual: 'burn', effects: { dotPerSec: 1 },
    });
    expect(engine.triggerDevice('dev-ch2-finale-valve-w')).toBe(true);
    expect(boss.buffs.some(({ id }) => id === 'test-visual-burn')).toBe(false);
    expect(engine.consumeEvents()).toContainEqual(expect.objectContaining({
      type: 'device_trigger',
      action: 'rupture',
      burnClearedAt: [{ x: boss.x, y: boss.y }],
    }));
  });
});

it('lets DoT protection and shields reduce the real oil damage on a high tile in 2-4', () => {
  const stage = CHAPTER2_STAGE_MAP['stage-2-4'];
  const engine = new BattleEngine(stage, [STARTER.sniper]);
  const sniper = engine.deployOperator(STARTER.sniper, 2, 0, 'DOWN')!;
  sniper.baseShield = 10;
  sniper.buffs.push({
    id: 'test-oil-protection', label: '减伤', duration: 2, remaining: 2,
    tickTimer: 0.5, color: '#fff', effects: { dotDamageTakenMultiplier: 0.5 },
  });
  for (let tick = 0; tick < 22; tick += 1) engine.step(0.05);
  expect(sniper.baseShield).toBe(0);
  expect(sniper.hp).toBe(sniper.maxHp - 10);
  expect(engine.consumeEvents()).toContainEqual(expect.objectContaining({
    type: 'hit', targetId: sniper.instanceId, amount: 10, shieldAbsorbed: 10,
  }));
});

/* ========================================================================== *
 * 参考解通关验证
 * ========================================================================== */

describe('Chapter 2 — reference solutions', () => {
  for (const stage of CHAPTER2_STAGES) {
    const solution = REFERENCE_SOLUTIONS[stage.code];
    it(`${stage.code} is cleared by its reference deployment without a single leak`, () => {
      expect(solution, `${stage.code} 缺少参考解`).toBeDefined();

      const problems = placementProblems(stage, solution.plan);
      expect(problems, `${stage.code} 参考解落位非法：\n${problems.join('\n')}`).toHaveLength(0);

      const { snapshot, deployed, firedDevices, leaks, expectedDevices } = runSolution(stage, solution);
      expect(deployed, `${stage.code} 参考解有未能上场的干员`).toBe(solution.plan.length);
      expect(firedDevices, `${stage.code} 有计划内的装置没能引爆`).toHaveLength(expectedDevices);
      expect(leaks, `${stage.code} 出现漏怪`).toEqual([]);
      expect(snapshot.leakedEnemies, `${stage.code} 出现漏怪`).toBe(0);
      expect(snapshot.phase, `${stage.code} 未在 300 秒内通关`).toBe('victory');
      expect(snapshot.life).toBe(snapshot.maxLife);

      const budget = CLEAR_TIME_BUDGET[stage.code];
      expect(budget, `${stage.code} 缺少节奏预算`).toBeGreaterThan(0);
      expect(
        snapshot.elapsedTime,
        `${stage.code} 通关耗时 ${snapshot.elapsedTime.toFixed(1)}s 超出 ${budget}s 预算，疑似有敌人被卡住不打`,
      ).toBeLessThan(budget);
    });
  }

  it('records both finale valve pulls as real domain vents', () => {
    const stage = CHAPTER2_STAGE_MAP['stage-2-10'];
    const solution = REFERENCE_SOLUTIONS['2-10'];
    const { firedDevices } = runSolution(stage, solution);
    const vents = firedDevices.filter(({ label }) => label === '泄压破防!');
    expect(vents, `两座阀门只打出 ${vents.length} 次破防`).toHaveLength(2);
    // 两座阀门必须错开冷却，才能接上萨拉米 22 秒一轮的蓄压节奏。
    const [first, second] = vents;
    expect(second.atSec - first.atSec).toBeGreaterThan(stage.initialDevices?.[0]?.cooldown ?? 0);
  });
});
