import type { EnemyRoute, GridPos, StageDef, TileType } from '../data/types';

export interface CratePlaceValidation {
  allowed: boolean;
  reason?: string;
}

const CARDINAL_DIRS: readonly GridPos[] = [
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
  { x: 0, y: -1 },
];

export function gridKey(x: number, y: number): string {
  return `${x},${y}`;
}

export function isGroundTilePassable(
  tiles: TileType[][],
  x: number,
  y: number,
  blockedKeys: ReadonlySet<string>,
): boolean {
  const row = tiles[y];
  if (!row) return false;
  const tile = row[x];
  if (!tile) return false;
  if (tile === 'wall' || tile === 'high' || tile === 'pit') {
    return false;
  }
  return !blockedKeys.has(gridKey(x, y));
}

export function compactCollinearPath(path: readonly GridPos[]): GridPos[] {
  if (path.length <= 2) return path.map((p) => ({ ...p }));
  const result: GridPos[] = [{ ...path[0] }];
  for (let i = 1; i < path.length - 1; i++) {
    const prev = result[result.length - 1];
    const curr = path[i];
    const next = path[i + 1];
    const dx1 = Math.sign(curr.x - prev.x);
    const dy1 = Math.sign(curr.y - prev.y);
    const dx2 = Math.sign(next.x - curr.x);
    const dy2 = Math.sign(next.y - curr.y);
    if (dx1 !== dx2 || dy1 !== dy2) {
      result.push({ ...curr });
    }
  }
  result.push({ ...path[path.length - 1] });
  return result;
}

/**
 * Shortest orthogonal grid path between `start` and `goal` via A*.
 * Returns full cell-by-cell sequence from `start` to `goal` inclusive, or null if unreachable.
 */
export function findGridPath(
  tiles: TileType[][],
  start: GridPos,
  goal: GridPos,
  blockedKeys: ReadonlySet<string> = new Set(),
): GridPos[] | null {
  const rows = tiles.length;
  const cols = rows > 0 ? tiles[0].length : 0;
  if (
    start.x < 0 ||
    start.x >= cols ||
    start.y < 0 ||
    start.y >= rows ||
    goal.x < 0 ||
    goal.x >= cols ||
    goal.y < 0 ||
    goal.y >= rows
  ) {
    return null;
  }
  if (
    !isGroundTilePassable(tiles, start.x, start.y, blockedKeys) ||
    !isGroundTilePassable(tiles, goal.x, goal.y, blockedKeys)
  ) {
    return null;
  }
  if (start.x === goal.x && start.y === goal.y) {
    return [{ x: start.x, y: start.y }];
  }

  const startK = gridKey(start.x, start.y);
  const goalK = gridKey(goal.x, goal.y);

  const openSet = new Set<string>([startK]);
  const posByKey = new Map<string, GridPos>([[startK, { x: start.x, y: start.y }]]);
  const cameFrom = new Map<string, string>();
  const gScore = new Map<string, number>([[startK, 0]]);
  const fScore = new Map<string, number>([
    [startK, Math.abs(goal.x - start.x) + Math.abs(goal.y - start.y)],
  ]);

  while (openSet.size > 0) {
    let currentKey = '';
    let lowestF = Infinity;
    for (const k of openSet) {
      const f = fScore.get(k) ?? Infinity;
      if (f < lowestF) {
        lowestF = f;
        currentKey = k;
      }
    }

    if (currentKey === goalK) {
      const full: GridPos[] = [];
      let trace: string | undefined = currentKey;
      while (trace) {
        full.push(posByKey.get(trace)!);
        trace = cameFrom.get(trace);
      }
      full.reverse();
      return full;
    }

    openSet.delete(currentKey);
    const curr = posByKey.get(currentKey)!;
    const currG = gScore.get(currentKey) ?? Infinity;

    for (const dir of CARDINAL_DIRS) {
      const nx = curr.x + dir.x;
      const ny = curr.y + dir.y;
      if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
      if (!isGroundTilePassable(tiles, nx, ny, blockedKeys)) continue;

      const nk = gridKey(nx, ny);
      const tentativeG = currG + 1;
      if (tentativeG < (gScore.get(nk) ?? Infinity)) {
        posByKey.set(nk, { x: nx, y: ny });
        cameFrom.set(nk, currentKey);
        gScore.set(nk, tentativeG);
        fScore.set(nk, tentativeG + Math.abs(goal.x - nx) + Math.abs(goal.y - ny));
        openSet.add(nk);
      }
    }
  }

  return null;
}

export function resolveRouteCheckpoints(route: EnemyRoute): GridPos[] {
  if (route.checkpoints && route.checkpoints.length >= 2) {
    return route.checkpoints.map((p) => ({ ...p }));
  }
  if (route.waypoints.length >= 2) {
    return route.waypoints.map((p) => ({ ...p }));
  }
  return route.waypoints.map((p) => ({ ...p }));
}

/**
 * Computes compacted waypoint path across an ordered sequence of checkpoints via A*.
 */
export function computeCheckpointPath(
  tiles: TileType[][],
  checkpoints: readonly GridPos[],
  blockedKeys: ReadonlySet<string> = new Set(),
): GridPos[] | null {
  if (checkpoints.length === 0) return null;
  if (checkpoints.length === 1) {
    const p = checkpoints[0];
    return isGroundTilePassable(tiles, p.x, p.y, blockedKeys) ? [{ ...p }] : null;
  }

  const stitched: GridPos[] = [];
  for (let i = 0; i < checkpoints.length - 1; i++) {
    const seg = findGridPath(tiles, checkpoints[i], checkpoints[i + 1], blockedKeys);
    if (!seg) return null;
    for (let j = 0; j < seg.length; j++) {
      if (stitched.length > 0 && j === 0) continue;
      stitched.push(seg[j]);
    }
  }
  return compactCollinearPath(stitched);
}

/**
 * Builds an obstacle-safe path from an enemy's current continuous `(curX, curY)` position
 * through its remaining checkpoints without cutting corners or unnecessary backtracking.
 */
export function buildReroutedWaypoints(
  tiles: TileType[][],
  curX: number,
  curY: number,
  remainingCheckpoints: readonly GridPos[],
  blockedKeys: ReadonlySet<string>,
): GridPos[] | null {
  if (remainingCheckpoints.length === 0) return [];
  const startCell: GridPos = { x: Math.round(curX), y: Math.round(curY) };
  const path = computeCheckpointPath(tiles, [startCell, ...remainingCheckpoints], blockedKeys);
  if (!path) return null;
  if (path.length >= 2) {
    const p0 = path[0];
    const p1 = path[1];
    // Already aligned along segment p0 -> p1 and past center of p0: skip p0 to avoid backtracking
    const segDx = p1.x - p0.x;
    const segDy = p1.y - p0.y;
    const dot = (p1.x - curX) * segDx + (p1.y - curY) * segDy;
    const aligned =
      (segDx === 0 && Math.abs(curX - p0.x) <= 0.14) ||
      (segDy === 0 && Math.abs(curY - p0.y) <= 0.14);
    if (aligned && dot > 0 && dot <= Math.hypot(segDx, segDy) * Math.hypot(segDx, segDy)) {
      return path.slice(1);
    }
  }
  return path;
}

/**
 * Validates roadblock crate placement with real-time anti-deadlock connectivity checking:
 * placement is rejected if any ground route OR live ground enemy would lose all paths to goal.
 */
export function validateCratePlacement(params: {
  stage: StageDef;
  gridX: number;
  gridY: number;
  blockedKeys: ReadonlySet<string>;
  occupiedByUnitOrDevice: (x: number, y: number) => boolean;
  liveGroundEnemies: ReadonlyArray<{ x: number; y: number; remainingCheckpoints: GridPos[] }>;
}): CratePlaceValidation {
  const { stage, gridX, gridY, blockedKeys, occupiedByUnitOrDevice, liveGroundEnemies } = params;
  if (gridX < 0 || gridX >= stage.cols || gridY < 0 || gridY >= stage.rows) {
    return { allowed: false, reason: '超出战场范围' };
  }

  const tile = stage.tiles[gridY]?.[gridX];
  if (tile !== 'ground') {
    return { allowed: false, reason: '仅可放置在普通可部署地面' };
  }

  if (blockedKeys.has(gridKey(gridX, gridY)) || occupiedByUnitOrDevice(gridX, gridY)) {
    return { allowed: false, reason: '该格已有干员或装置' };
  }

  for (const e of liveGroundEnemies) {
    if (Math.round(e.x) === gridX && Math.round(e.y) === gridY) {
      return { allowed: false, reason: '敌方单位正经过此处' };
    }
  }

  const nextBlocked = new Set(blockedKeys);
  nextBlocked.add(gridKey(gridX, gridY));

  for (const route of stage.routes) {
    if (route.isAirRoute) continue;
    const cps = resolveRouteCheckpoints(route);
    if (!computeCheckpointPath(stage.tiles, cps, nextBlocked)) {
      return { allowed: false, reason: '无法封死全部通路（防堵死校验）' };
    }
  }

  for (const enemy of liveGroundEnemies) {
    if (enemy.remainingCheckpoints.length === 0) continue;
    const curCell = { x: Math.round(enemy.x), y: Math.round(enemy.y) };
    if (!computeCheckpointPath(stage.tiles, [curCell, ...enemy.remainingCheckpoints], nextBlocked)) {
      return { allowed: false, reason: '不能困死场上已行进的敌人' };
    }
  }

  return { allowed: true };
}
