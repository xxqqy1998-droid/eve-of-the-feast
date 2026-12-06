import { computeRemainingRouteDistance } from '../core/gridUtils';
import {
  computeCheckpointPath,
  gridKey,
  isGroundTilePassable,
  resolveRouteCheckpoints,
} from '../core/Pathfinding';
import { ENEMY_MAP } from './enemies';
import { getMaterial, resolveEnemyDrops } from './materials';
import type { GameSaveData } from './saveStore';
import { createEmptyStageTemplate } from './stageEditor';
import type {
  BattlefieldDeviceDef,
  BattlefieldDeviceType,
  EnemyRoute,
  GridPos,
  SpawnWaveItem,
  StageChallengeModifier,
  StageDef,
  StageValidationIssue,
} from './types';

export const MAX_WORKBENCH_HISTORY = 60;
const COALESCE_WINDOW_MS = 600;

export const WORKBENCH_ROUTE_COLORS = [
  '#E11D48',
  '#2563EB',
  '#059669',
  '#D97706',
  '#7C3AED',
  '#0D9488',
] as const;

export type StageWorkbenchBrushMode = 'base' | 'terrain' | 'device' | 'route';
export type StageWorkbenchInspectorTab = 'basic' | 'routes' | 'spawns' | 'challenge';

export interface StageWorkbenchHistory {
  past: StageDef[];
  present: StageDef;
  future: StageDef[];
  lastCoalesceKey?: string;
  lastCoalesceAt?: number;
}

export interface StageWorkbenchSession {
  history: StageWorkbenchHistory;
  brushMode: StageWorkbenchBrushMode;
  selectedTool: string;
  inspectorTab: StageWorkbenchInspectorTab;
  activeRouteIndex: number;
  showAllRoutes: boolean;
}

export interface WorkbenchDeviceDefaultMeta {
  name: string;
  description: string;
  triggerCost?: number;
  radius?: number;
  power?: number;
  cooldown?: number;
}

export interface WorkbenchRoutePreview {
  controlPoints: GridPos[];
  pathPoints: GridPos[];
  reachable: boolean;
  isAirRoute: boolean;
}

export interface WorkbenchTimelineWaveItem {
  id: string;
  spawnIndex: number;
  isChallengeExtra: boolean;
  enemyId: string;
  enemyName: string;
  isFlying: boolean;
  isBoss: boolean;
  routeId: string;
  routeIndex: number;
  routeLabel: string;
  startTime: number;
  count: number;
  interval: number;
  endTime: number;
  waitSec: number;
}

export interface WorkbenchEnemyCountSummary {
  enemyId: string;
  enemyName: string;
  count: number;
  isFlying: boolean;
  isBoss: boolean;
}

export interface WorkbenchExpectedDropSummary {
  materialId: string;
  materialName: string;
  accentColor: string;
  totalRolls: number;
  expectedCount: number;
  maxChance: number;
  contributingEnemies: string[];
}

export interface StageWaveAndDropPreview {
  totalEnemies: number;
  totalDurationSec: number;
  totalWaitSec: number;
  waves: WorkbenchTimelineWaveItem[];
  enemyCounts: WorkbenchEnemyCountSummary[];
  expectedDrops: WorkbenchExpectedDropSummary[];
}

export interface WorkbenchIssueTarget {
  tab?: StageWorkbenchInspectorTab;
  brushMode?: StageWorkbenchBrushMode;
  suggestedTool?: string;
  routeIndex?: number;
  spawnIndex?: number;
  challengeExtraSpawnIndex?: number;
  deviceIndex?: number;
  fieldKey?: string;
  coords?: GridPos;
  anchorId?: string;
  label: string;
}

export const WORKBENCH_DEVICE_DEFAULTS: Record<BattlefieldDeviceType, WorkbenchDeviceDefaultMeta> = {
  preset_crate: {
    name: '预设路障箱',
    description: '改道或阻隔敌人行进的障碍物，需保持路线连通。',
  },
  candy_bomb: {
    name: '糖果炸弹',
    description: '消耗费用主动引爆，对半径内敌人造成真实伤害并眩晕。',
    triggerCost: 5,
    radius: 1.9,
    power: 1000,
    cooldown: 3,
  },
  gramophone: {
    name: '留声机',
    description: '相邻干员持续充能接管后，可自动向敌人发射法术音波。',
    radius: 2.6,
    power: 360,
  },
  supply_station: {
    name: '甜点补给站',
    description: '周期性为周围干员回血并回复技能 SP。',
    triggerCost: 4,
    radius: 1.6,
    power: 4,
    cooldown: 10,
  },
  geothermal_valve: {
    name: '地热泄压阀门',
    description: '消耗费用喷出冷冽白汽：范围真实伤害、熄灭灼烧，并强行打断高压领域、将其打入过热虚弱。',
    triggerCost: 3,
    radius: 3.2,
    power: 500,
    cooldown: 12,
  },
};

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function isSameStageSnapshot(a: StageDef, b: StageDef): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** 创建带初始关卡快照的撤销/重做历史栈。 */
export function createWorkbenchHistory(initial: StageDef): StageWorkbenchHistory {
  return {
    past: [],
    present: structuredClone(initial),
    future: [],
  };
}

/**
 * 提交一次关卡草稿变更至历史栈。
 * 连续输入相同 `coalesceKey` 且间隔小于 600ms 时就地合并，避免单字符输入塞满撤销栈。
 */
export function commitWorkbenchChange(
  history: StageWorkbenchHistory,
  nextPresent: StageDef,
  options?: { coalesceKey?: string; now?: number },
): StageWorkbenchHistory {
  if (isSameStageSnapshot(history.present, nextPresent)) {
    return history;
  }
  const clonedNext = structuredClone(nextPresent);
  const now = options?.now ?? Date.now();
  const coalesceKey = options?.coalesceKey;
  if (
    coalesceKey &&
    coalesceKey === history.lastCoalesceKey &&
    history.lastCoalesceAt !== undefined &&
    now - history.lastCoalesceAt < COALESCE_WINDOW_MS
  ) {
    return {
      ...history,
      present: clonedNext,
      future: [],
      lastCoalesceAt: now,
    };
  }
  const nextPast = [...history.past, structuredClone(history.present)].slice(-MAX_WORKBENCH_HISTORY);
  return {
    past: nextPast,
    present: clonedNext,
    future: [],
    lastCoalesceKey: coalesceKey,
    lastCoalesceAt: coalesceKey ? now : undefined,
  };
}

/** 在拖拽连涂或航点拖拽过程中临时更新画布展示，不写入 past 历史栈。 */
export function previewWorkbenchStroke(
  history: StageWorkbenchHistory,
  nextPresent: StageDef,
): StageWorkbenchHistory {
  return {
    ...history,
    present: nextPresent,
  };
}

/** 拖拽操作松手后将「起笔前 -> 落笔后」整笔变化合并压入单条撤销记录。 */
export function commitWorkbenchStroke(
  history: StageWorkbenchHistory,
  beforeStroke: StageDef,
  afterStroke: StageDef,
): StageWorkbenchHistory {
  if (isSameStageSnapshot(beforeStroke, afterStroke)) {
    return isSameStageSnapshot(history.present, beforeStroke)
      ? { ...history, lastCoalesceKey: undefined, lastCoalesceAt: undefined }
      : {
          ...history,
          present: structuredClone(beforeStroke),
          lastCoalesceKey: undefined,
          lastCoalesceAt: undefined,
        };
  }
  const nextPast = [...history.past, structuredClone(beforeStroke)].slice(-MAX_WORKBENCH_HISTORY);
  return {
    past: nextPast,
    present: structuredClone(afterStroke),
    future: [],
    lastCoalesceKey: undefined,
    lastCoalesceAt: undefined,
  };
}

/** 撤销最近一次草稿变更。 */
export function undoWorkbenchHistory(history: StageWorkbenchHistory): StageWorkbenchHistory {
  if (history.past.length === 0) return history;
  const previous = history.past[history.past.length - 1];
  return {
    past: history.past.slice(0, -1),
    present: structuredClone(previous),
    future: [...history.future, structuredClone(history.present)],
  };
}

/** 重做最近一次被撤销的变更。 */
export function redoWorkbenchHistory(history: StageWorkbenchHistory): StageWorkbenchHistory {
  if (history.future.length === 0) return history;
  const next = history.future[history.future.length - 1];
  const nextPast = [...history.past, structuredClone(history.present)].slice(-MAX_WORKBENCH_HISTORY);
  return {
    past: nextPast,
    present: structuredClone(next),
    future: history.future.slice(0, -1),
  };
}

/** 重置历史栈（用于切换关卡、新建模板或覆盖导入）。 */
export function resetWorkbenchHistory(nextPresent: StageDef): StageWorkbenchHistory {
  return createWorkbenchHistory(nextPresent);
}

/** 创建指定类型的战场装置默认定义，并附带第二章泄压阀等默认参数。 */
export function createDefaultWorkbenchDevice(
  type: BattlefieldDeviceType,
  x: number,
  y: number,
): BattlefieldDeviceDef {
  const meta = WORKBENCH_DEVICE_DEFAULTS[type];
  const device: BattlefieldDeviceDef = {
    id: `${type}-${x}-${y}`,
    type,
    name: meta.name,
    description: meta.description,
    gridX: x,
    gridY: y,
  };
  if (meta.triggerCost !== undefined) device.triggerCost = meta.triggerCost;
  if (meta.radius !== undefined) device.radius = meta.radius;
  if (meta.power !== undefined) device.power = meta.power;
  if (meta.cooldown !== undefined) device.cooldown = meta.cooldown;
  return device;
}

/** 读取路线当前用于编辑与预览的控制点列表（地面路线优先使用 checkpoints）。 */
export function getRouteControlPoints(route: EnemyRoute): GridPos[] {
  return resolveRouteCheckpoints(route);
}

/** 收集所有 `preset_crate` 预设路障箱占用的网格键，供实时寻路预览与路线校验复用。 */
export function buildPresetCrateBlockedKeys(
  stage: Pick<StageDef, 'initialDevices'>,
): Set<string> {
  const blocked = new Set<string>();
  for (const device of stage.initialDevices ?? []) {
    if (device.type === 'preset_crate') {
      blocked.add(gridKey(device.gridX, device.gridY));
    }
  }
  return blocked;
}

/**
 * 基于当前地形网格与预设路障箱计算单条路线的实时预览折线及可达性。
 * 可达性判据与 `validateStageDef` 的 `ROUTE_BLOCKED` 严格对齐。
 */
export function resolveWorkbenchRoutePreview(
  stage: Pick<StageDef, 'tiles' | 'initialDevices'>,
  route: EnemyRoute,
): WorkbenchRoutePreview {
  const controlPoints = getRouteControlPoints(route);
  if (route.isAirRoute) {
    return {
      controlPoints,
      pathPoints: controlPoints,
      reachable: controlPoints.length >= 2,
      isAirRoute: true,
    };
  }
  if (controlPoints.length < 2) {
    return {
      controlPoints,
      pathPoints: controlPoints,
      reachable: false,
      isAirRoute: false,
    };
  }
  const blocked = buildPresetCrateBlockedKeys(stage);
  const start = controlPoints[0];
  const resolved = isGroundTilePassable(stage.tiles, start.x, start.y, blocked)
    ? computeCheckpointPath(stage.tiles, controlPoints, blocked)
    : null;
  if (resolved && computeRemainingRouteDistance(resolved[0].x, resolved[0].y, resolved, 1) > 0) {
    return {
      controlPoints,
      pathPoints: resolved,
      reachable: true,
      isAirRoute: false,
    };
  }
  return {
    controlPoints,
    pathPoints: controlPoints,
    reachable: false,
    isAirRoute: false,
  };
}

function clampPointsToStage(points: readonly GridPos[], cols: number, rows: number): GridPos[] {
  const maxX = Math.max(0, cols - 1);
  const maxY = Math.max(0, rows - 1);
  return points.map((pt) => ({
    x: clampInt(pt.x, 0, maxX),
    y: clampInt(pt.y, 0, maxY),
  }));
}

export function reconcileStageWaypointWaits(
  stage: StageDef,
  previousStage: StageDef,
): { stage: StageDef; removedWaitCount: number } {
  let removedWaitCount = 0;
  const previousRoutes = new Map(previousStage.routes.map((route) => [route.id, route]));
  const currentRoutes = new Map(stage.routes.map((route) => [route.id, route]));
  const reconcileSpawn = (spawn: SpawnWaveItem, previousSpawn?: SpawnWaveItem): SpawnWaveItem => {
    if (!spawn.waypointWaitSec) return spawn;
    const route = currentRoutes.get(spawn.routeId);
    const points = route ? getRouteControlPoints(route) : [];
    const previousRoute = previousRoutes.get(spawn.routeId);
    const previousPoints = previousRoute ? getRouteControlPoints(previousRoute) : [];
    const used = new Set<number>();
    const waits: Record<number, number> = {};
    for (const [key, waitSec] of Object.entries(spawn.waypointWaitSec)) {
      const oldIndex = Number(key);
      let nextIndex = -1;
      if (previousSpawn && previousSpawn.routeId !== spawn.routeId) {
        nextIndex = -1;
      } else if (previousPoints[oldIndex]) {
        const previousPoint = previousPoints[oldIndex];
        const matches = (point: GridPos, index: number) =>
          index >= 1 && index <= points.length - 2 && !used.has(index) &&
          point.x === previousPoint.x && point.y === previousPoint.y;
        nextIndex = oldIndex >= 1 && oldIndex <= points.length - 2 && matches(points[oldIndex], oldIndex)
          ? oldIndex
          : points.findIndex(matches);
      } else {
        nextIndex = oldIndex >= 1 && oldIndex <= points.length - 2 ? oldIndex : -1;
      }
      if (nextIndex >= 1 && nextIndex <= points.length - 2 && waitSec > 0) {
        waits[nextIndex] = waitSec;
        used.add(nextIndex);
      } else {
        removedWaitCount += 1;
      }
    }
    const { waypointWaitSec: _waits, ...rest } = spawn;
    return Object.keys(waits).length > 0 ? { ...rest, waypointWaitSec: waits } : rest;
  };
  const spawns = stage.spawns.map((spawn, index) => reconcileSpawn(spawn, previousStage.spawns[index]));
  const extraSpawns = stage.challengeRule?.extraSpawns?.map((spawn, index) =>
    reconcileSpawn(spawn, previousStage.challengeRule?.extraSpawns?.[index]),
  );
  return {
    removedWaitCount,
    stage: {
      ...stage,
      spawns,
      ...(stage.challengeRule && extraSpawns
        ? { challengeRule: { ...stage.challengeRule, extraSpawns } }
        : {}),
    },
  };
}

/** 更新指定路线的控制点，并同步地面路线的 `checkpoints` 与 A* 展开 `waypoints`。 */
export function updateRouteControlPoints(
  stage: StageDef,
  routeIndex: number,
  nextPoints: readonly GridPos[],
): StageDef {
  if (routeIndex < 0 || routeIndex >= stage.routes.length) return stage;
  const clamped = clampPointsToStage(nextPoints, stage.cols, stage.rows);
  const blocked = buildPresetCrateBlockedKeys(stage);
  const nextStage: StageDef = {
    ...stage,
    routes: stage.routes.map((route, index) => {
      if (index !== routeIndex) return route;
      if (route.isAirRoute) {
        const nextRoute: EnemyRoute = {
          id: route.id,
          label: route.label,
          isAirRoute: true,
          waypoints: clamped,
        };
        return nextRoute;
      }
      const start = clamped[0];
      const resolved =
        clamped.length >= 2 && start && isGroundTilePassable(stage.tiles, start.x, start.y, blocked)
          ? computeCheckpointPath(stage.tiles, clamped, blocked)
          : null;
      return {
        ...route,
        checkpoints: clamped,
        waypoints:
          resolved && computeRemainingRouteDistance(resolved[0].x, resolved[0].y, resolved, 1) > 0
            ? resolved
            : clamped,
      };
    }),
  };
  return reconcileStageWaypointWaits(nextStage, stage).stage;
}

/** 依据当前最新地形与路障箱重算全部地面路线的 `waypoints`，在保存、导出与试玩前调用。 */
export function syncGroundRouteWaypoints(stage: StageDef): StageDef {
  const blocked = buildPresetCrateBlockedKeys(stage);
  return {
    ...stage,
    routes: stage.routes.map((route) => {
      if (route.isAirRoute) return route;
      const checkpoints = resolveRouteCheckpoints(route);
      if (checkpoints.length < 2) return route;
      const start = checkpoints[0];
      const resolved = isGroundTilePassable(stage.tiles, start.x, start.y, blocked)
        ? computeCheckpointPath(stage.tiles, checkpoints, blocked)
        : null;
      if (resolved && computeRemainingRouteDistance(resolved[0].x, resolved[0].y, resolved, 1) > 0) {
        return { ...route, waypoints: resolved };
      }
      return route;
    }),
  };
}

/** 调整单个航点在序列中的顺序。 */
export function reorderRoutePoint(
  points: readonly GridPos[],
  fromIndex: number,
  toIndex: number,
): GridPos[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= points.length ||
    toIndex >= points.length ||
    fromIndex === toIndex
  ) {
    return points.map((pt) => ({ ...pt }));
  }
  const next = points.map((pt) => ({ ...pt }));
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

/** 将指定路线的起点与终点自动对齐到地图上的红门（spawn）与蓝门（goal）。 */
export function snapRouteToSpawnAndGoal(stage: StageDef, routeIndex: number): StageDef {
  if (routeIndex < 0 || routeIndex >= stage.routes.length) return stage;
  const spawns: GridPos[] = [];
  const goals: GridPos[] = [];
  for (let y = 0; y < stage.rows; y += 1) {
    for (let x = 0; x < stage.cols; x += 1) {
      const tile = stage.tiles[y]?.[x];
      if (tile === 'spawn') spawns.push({ x, y });
      else if (tile === 'goal') goals.push({ x, y });
    }
  }
  if (spawns.length === 0 || goals.length === 0) return stage;
  const spawnPos = spawns[routeIndex % spawns.length];
  const goalPos = goals[routeIndex % goals.length];
  const current = getRouteControlPoints(stage.routes[routeIndex]);
  const interior = current.length > 2 ? current.slice(1, -1) : [];
  return updateRouteControlPoints(stage, routeIndex, [spawnPos, ...interior, goalPos]);
}

/** 调整地图尺寸（4–20 × 3–14），裁切越界地形特性与装置并将路线坐标限幅入界。 */
export function resizeStageDraft(stage: StageDef, cols: number, rows: number): StageDef {
  const nextCols = clampInt(cols, 4, 20);
  const nextRows = clampInt(rows, 3, 14);
  const tiles = Array.from({ length: nextRows }, (_, y) =>
    Array.from({ length: nextCols }, (_, x) => stage.tiles[y]?.[x] ?? 'ground'),
  );
  const terrainTraits = stage.terrainTraits?.filter(
    (trait) => trait.x >= 0 && trait.y >= 0 && trait.x < nextCols && trait.y < nextRows,
  );
  const initialDevices = stage.initialDevices?.filter(
    (device) =>
      device.gridX >= 0 && device.gridY >= 0 && device.gridX < nextCols && device.gridY < nextRows,
  );
  const routes = stage.routes.map((route) => ({
    ...route,
    waypoints: clampPointsToStage(route.waypoints, nextCols, nextRows),
    checkpoints: route.checkpoints ? clampPointsToStage(route.checkpoints, nextCols, nextRows) : undefined,
  }));
  return syncGroundRouteWaypoints({
    ...stage,
    cols: nextCols,
    rows: nextRows,
    tiles,
    terrainTraits,
    initialDevices,
    routes,
  });
}

function isBossEnemyId(enemyId: string): boolean {
  return enemyId === 'enemy-boss' || enemyId.startsWith('enemy-boss-');
}

/** 生成波次时间轴条目与 M3 讨伐材料掉落预期汇总。 */
export function buildStageWaveAndDropPreview(
  stage: StageDef,
  includeChallengeExtra = false,
): StageWaveAndDropPreview {
  const routeLookup = new Map(
    stage.routes.map((route, index) => [route.id, {
      index,
      label: route.label || route.id,
      controlPoints: getRouteControlPoints(route),
    }]),
  );

  const combinedSpawns: Array<{ spawn: SpawnWaveItem; spawnIndex: number; isChallengeExtra: boolean }> =
    stage.spawns.map((spawn, spawnIndex) => ({
      spawn,
      spawnIndex,
      isChallengeExtra: false,
    }));

  if (includeChallengeExtra && stage.challengeRule?.extraSpawns?.length) {
    stage.challengeRule.extraSpawns.forEach((spawn, extraIndex) => {
      combinedSpawns.push({
        spawn,
        spawnIndex: extraIndex,
        isChallengeExtra: true,
      });
    });
  }

  let totalEnemies = 0;
  let totalDurationSec = 0;
  let totalWaitSec = 0;
  const enemyCountsMap = new Map<string, WorkbenchEnemyCountSummary>();
  const dropAgg = new Map<
    string,
    {
      materialId: string;
      materialName: string;
      accentColor: string;
      totalRolls: number;
      expectedCount: number;
      maxChance: number;
      enemies: Set<string>;
    }
  >();

  const waves: WorkbenchTimelineWaveItem[] = combinedSpawns.map(
    ({ spawn, spawnIndex, isChallengeExtra }) => {
      const enemy = ENEMY_MAP[spawn.enemyId];
      const enemyName = enemy?.name ?? spawn.enemyId;
      const isFlying = Boolean(enemy?.isFlying);
      const isBoss = isBossEnemyId(spawn.enemyId);
      const count = Math.max(0, Math.floor(spawn.count));
      const startTime = Math.max(0, spawn.startTime);
      const interval = Math.max(0.1, spawn.interval);
      const endTime = count > 0 ? startTime + Math.max(0, count - 1) * interval : startTime;
      const routeMeta = routeLookup.get(spawn.routeId);
      const waitPerEnemy = Object.entries(spawn.waypointWaitSec ?? {}).reduce((sum, [key, value]) => {
        const index = Number(key);
        return sum + (index >= 1 && index <= (routeMeta?.controlPoints.length ?? 0) - 2 && value > 0 ? value : 0);
      }, 0);
      const waitSec = count * waitPerEnemy;

      totalEnemies += count;
      totalDurationSec = Math.max(totalDurationSec, endTime);
      totalWaitSec += waitSec;

      const prevCount = enemyCountsMap.get(spawn.enemyId);
      if (prevCount) {
        prevCount.count += count;
      } else {
        enemyCountsMap.set(spawn.enemyId, {
          enemyId: spawn.enemyId,
          enemyName,
          count,
          isFlying,
          isBoss,
        });
      }

      if (enemy && count > 0) {
        for (const drop of resolveEnemyDrops(enemy)) {
          const mat = getMaterial(drop.materialId);
          const existing = dropAgg.get(drop.materialId);
          const addedExpected = count * drop.chance;
          if (existing) {
            existing.totalRolls += count;
            existing.expectedCount += addedExpected;
            existing.maxChance = Math.max(existing.maxChance, drop.chance);
            existing.enemies.add(enemyName);
          } else {
            dropAgg.set(drop.materialId, {
              materialId: drop.materialId,
              materialName: mat?.name ?? drop.materialId,
              accentColor: mat?.accentColor ?? '#D97706',
              totalRolls: count,
              expectedCount: addedExpected,
              maxChance: drop.chance,
              enemies: new Set([enemyName]),
            });
          }
        }
      }

      return {
        id: spawn.id,
        spawnIndex,
        isChallengeExtra,
        enemyId: spawn.enemyId,
        enemyName,
        isFlying,
        isBoss,
        routeId: spawn.routeId,
        routeIndex: routeMeta?.index ?? -1,
        routeLabel: routeMeta?.label ?? (spawn.routeId || '未指定路线'),
        startTime,
        count,
        interval,
        endTime,
        waitSec,
      };
    },
  );

  waves.sort((a, b) => a.startTime - b.startTime || a.spawnIndex - b.spawnIndex);

  const enemyCounts = Array.from(enemyCountsMap.values()).sort(
    (a, b) => b.count - a.count || a.enemyName.localeCompare(b.enemyName),
  );

  const expectedDrops: WorkbenchExpectedDropSummary[] = Array.from(dropAgg.values())
    .map((item) => ({
      materialId: item.materialId,
      materialName: item.materialName,
      accentColor: item.accentColor,
      totalRolls: item.totalRolls,
      expectedCount: Number(item.expectedCount.toFixed(2)),
      maxChance: item.maxChance,
      contributingEnemies: Array.from(item.enemies),
    }))
    .sort((a, b) => b.expectedCount - a.expectedCount || b.maxChance - a.maxChance);

  return {
    totalEnemies,
    totalDurationSec: Number(totalDurationSec.toFixed(1)),
    totalWaitSec: Number(totalWaitSec.toFixed(1)),
    waves,
    enemyCounts,
    expectedDrops,
  };
}

/** 将校验报错解析为编辑器目标面板、格子高亮坐标与自动滚动锚点。 */
export function resolveValidationIssueTarget(
  issue: StageValidationIssue,
  stage: StageDef,
): WorkbenchIssueTarget {
  const path = issue.path ?? '';

  const extraSpawnMatch = /^challengeRule\.extraSpawns\[(\d+)\]/.exec(path);
  if (extraSpawnMatch) {
    const index = Number(extraSpawnMatch[1]);
    return {
      tab: 'challenge',
      challengeExtraSpawnIndex: index,
      anchorId: `challenge-spawn-${index}`,
      label: `突袭额外波次 #${index + 1}`,
    };
  }

  if (path === 'challengeRule' || path.startsWith('challengeRule.')) {
    const fieldKey = path.slice('challengeRule.'.length) || undefined;
    return {
      tab: 'challenge',
      fieldKey,
      anchorId: 'challenge-panel',
      label: '突袭词条面板',
    };
  }

  const spawnMatch = /^spawns\[(\d+)\]/.exec(path);
  if (spawnMatch) {
    const index = Number(spawnMatch[1]);
    return {
      tab: 'spawns',
      spawnIndex: index,
      anchorId: `spawn-${index}`,
      label: `波次 #${index + 1}`,
    };
  }
  if (path === 'spawns') {
    return {
      tab: 'spawns',
      anchorId: 'spawns-panel',
      label: '波次时间轴',
    };
  }

  const routeMatch = /^routes\[(\d+)\]/.exec(path);
  if (routeMatch) {
    const index = Number(routeMatch[1]);
    const route = stage.routes[index];
    const fallbackStart = route ? getRouteControlPoints(route)[0] : undefined;
    const coords = issue.coords ?? fallbackStart;
    return {
      tab: 'routes',
      routeIndex: index,
      coords,
      anchorId: `route-${index}`,
      label: coords ? `路线 ${index + 1} (${coords.x}, ${coords.y})` : `路线 ${index + 1}`,
    };
  }
  if (path === 'routes') {
    return {
      tab: 'routes',
      anchorId: 'routes-panel',
      label: '路线编辑',
    };
  }

  const deviceMatch = /^initialDevices\[(\d+)\]/.exec(path);
  if (deviceMatch) {
    const index = Number(deviceMatch[1]);
    const device = stage.initialDevices?.[index];
    const coords =
      issue.coords ?? (device ? { x: device.gridX, y: device.gridY } : undefined);
    return {
      tab: 'basic',
      deviceIndex: index,
      coords,
      anchorId: `device-${index}`,
      label: coords ? `装置 #${index + 1} (${coords.x}, ${coords.y})` : `装置 #${index + 1}`,
    };
  }

  const traitMatch = /^terrainTraits\[(\d+)\]/.exec(path);
  if (traitMatch) {
    const index = Number(traitMatch[1]);
    const trait = stage.terrainTraits?.[index];
    const coords = issue.coords ?? (trait ? { x: trait.x, y: trait.y } : undefined);
    return {
      coords,
      label: coords ? `地形特性 (${coords.x}, ${coords.y})` : `地形特性 #${index + 1}`,
    };
  }

  if (issue.code === 'MISSING_SPAWN') {
    return {
      brushMode: 'base',
      suggestedTool: 'spawn',
      label: '请绘制「红门出怪」地块',
    };
  }
  if (issue.code === 'MISSING_GOAL') {
    return {
      brushMode: 'base',
      suggestedTool: 'goal',
      label: '请绘制「蓝门终点」地块',
    };
  }

  const basicFields = new Set([
    'initialCost',
    'maxCost',
    'costRegenPerSec',
    'initialLife',
    'deploymentLimit',
    'initialCrateStock',
    'crateCost',
    'useDynamicPathfinding',
  ]);
  if (basicFields.has(path) || issue.code === 'INVALID_STAGE_METADATA') {
    const fieldKey = basicFields.has(path) ? path : 'code';
    return {
      tab: 'basic',
      fieldKey,
      coords: issue.coords,
      anchorId: `basic-field-${fieldKey}`,
      label: `基本参数 · ${fieldKey}`,
    };
  }

  if (issue.coords) {
    return {
      coords: issue.coords,
      label: `战场格 (${issue.coords.x}, ${issue.coords.y})`,
    };
  }

  return {
    tab: 'basic',
    label: issue.code,
  };
}

/** 创建默认突袭词条模板。 */
export function createDefaultChallengeRule(): StageChallengeModifier {
  return {
    title: '高热急袭',
    description: '突袭模式下敌方生命与攻击力小幅上调。',
    enemyHpMultiplier: 1.2,
    enemyAtkMultiplier: 1.15,
  };
}

/** 创建关卡设计台初始工作会话。 */
export function createInitialStageWorkbenchSession(
  saveData: Pick<GameSaveData, 'customStages'>,
): StageWorkbenchSession {
  const existing = saveData.customStages[0];
  const initialStage = existing ? structuredClone(existing) : createEmptyStageTemplate();
  return {
    history: createWorkbenchHistory(initialStage),
    brushMode: 'base',
    selectedTool: 'ground',
    inspectorTab: 'basic',
    activeRouteIndex: 0,
    showAllRoutes: true,
  };
}
