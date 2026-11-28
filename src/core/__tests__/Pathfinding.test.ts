import { describe, expect, it } from 'vitest';
import {
  buildReroutedWaypoints,
  computeCheckpointPath,
  findGridPath,
  gridKey,
  resolveRouteCheckpoints,
  validateCratePlacement,
} from '../Pathfinding';
import type { StageDef, TileType } from '../../data/types';

function makeTestStage(tiles: TileType[][]): StageDef {
  return {
    id: 'pf-stage',
    code: 'PF-1',
    name: 'Pathfinding Test',
    subtitle: '',
    description: '',
    cols: tiles[0].length,
    rows: tiles.length,
    initialCost: 20,
    maxCost: 99,
    costRegenPerSec: 1,
    initialLife: 5,
    tiles,
    routes: [
      {
        id: 'r-ground',
        label: 'Ground',
        isAirRoute: false,
        waypoints: [
          { x: 0, y: 1 },
          { x: 4, y: 1 },
        ],
        checkpoints: [
          { x: 0, y: 1 },
          { x: 4, y: 1 },
        ],
      },
    ],
    spawns: [],
  };
}

describe('Pathfinding & Anti-Deadlock (Module A-6)', () => {
  it('routes ground enemies around roadblocks through no_deploy_ground corridors via A*', () => {
    const tiles: TileType[][] = [
      ['wall', 'high', 'high', 'high', 'wall'],
      ['spawn', 'ground', 'ground', 'ground', 'goal'],
      ['wall', 'ground', 'no_deploy_ground', 'ground', 'wall'],
    ];

    const direct = computeCheckpointPath(tiles, [{ x: 0, y: 1 }, { x: 4, y: 1 }]);
    expect(direct).toEqual([
      { x: 0, y: 1 },
      { x: 4, y: 1 },
    ]);

    // Block (2, 1) -> must detour south through (2, 2) no_deploy_ground!
    const blocked = new Set([gridKey(2, 1)]);
    const detour = findGridPath(tiles, { x: 0, y: 1 }, { x: 4, y: 1 }, blocked);
    expect(detour).not.toBeNull();
    expect(detour!.some((p) => p.x === 2 && p.y === 2)).toBe(true);

    const compacted = computeCheckpointPath(tiles, [{ x: 0, y: 1 }, { x: 4, y: 1 }], blocked);
    expect(compacted).toEqual([
      { x: 0, y: 1 },
      { x: 1, y: 1 },
      { x: 1, y: 2 },
      { x: 3, y: 2 },
      { x: 3, y: 1 },
      { x: 4, y: 1 },
    ]);
  });

  it('rejects crate placements on no_deploy_ground, enemies, or deadlock choke points', () => {
    const tiles: TileType[][] = [
      ['wall', 'wall', 'wall', 'wall', 'wall'],
      ['spawn', 'ground', 'ground', 'ground', 'goal'],
      ['wall', 'ground', 'no_deploy_ground', 'ground', 'wall'],
    ];
    const stage = makeTestStage(tiles);

    // 1. Cannot place crate on no_deploy_ground
    const onNoDeploy = validateCratePlacement({
      stage,
      gridX: 2,
      gridY: 2,
      blockedKeys: new Set(),
      occupiedByUnitOrDevice: () => false,
      liveGroundEnemies: [],
    });
    expect(onNoDeploy.allowed).toBe(false);

    // 2. Placing first crate at (2, 1) IS allowed (south detour open)
    const blockMid = validateCratePlacement({
      stage,
      gridX: 2,
      gridY: 1,
      blockedKeys: new Set(),
      occupiedByUnitOrDevice: () => false,
      liveGroundEnemies: [],
    });
    expect(blockMid.allowed).toBe(true);

    // 3. With (2, 1) blocked, blocking (1, 1) OR (3, 1) deadlocks all routes -> rejected!
    const blocked = new Set([gridKey(2, 1)]);
    const deadlockCheck = validateCratePlacement({
      stage,
      gridX: 1,
      gridY: 1,
      blockedKeys: blocked,
      occupiedByUnitOrDevice: () => false,
      liveGroundEnemies: [],
    });
    expect(deadlockCheck.allowed).toBe(false);
    expect(deadlockCheck.reason).toContain('防堵死');

    // 4. Rejects sealing an already-walking live enemy between crates
    const liveEnemyTrapped = validateCratePlacement({
      stage: makeTestStage([
        ['wall', 'wall', 'wall', 'wall', 'wall'],
        ['spawn', 'ground', 'ground', 'ground', 'goal'],
        ['wall', 'wall', 'wall', 'wall', 'wall'],
      ]),
      gridX: 3,
      gridY: 1,
      blockedKeys: new Set(),
      occupiedByUnitOrDevice: () => false,
      liveGroundEnemies: [{ x: 1.8, y: 1, remainingCheckpoints: [{ x: 4, y: 1 }] }],
    });
    expect(liveEnemyTrapped.allowed).toBe(false);
  });

  it('reroutes mid-tile enemies cleanly without backtracking when aligned', () => {
    const tiles: TileType[][] = [
      ['wall', 'wall', 'wall', 'wall', 'wall'],
      ['spawn', 'ground', 'ground', 'ground', 'goal'],
      ['wall', 'ground', 'ground', 'ground', 'ground'],
    ];
    const route = resolveRouteCheckpoints(makeTestStage(tiles).routes[0]);
    expect(route).toEqual([
      { x: 0, y: 1 },
      { x: 4, y: 1 },
    ]);

    // Already past (1,1) at (1.4, 1.0) heading RIGHT while crate blocks (3,1): skips (1,1) and continues to (2,1)->(2,2) without backtracking!
    const reroutedForward = buildReroutedWaypoints(
      tiles,
      1.4,
      1.0,
      [{ x: 4, y: 1 }],
      new Set([gridKey(3, 1)]),
    );
    expect(reroutedForward).toEqual([
      { x: 2, y: 1 },
      { x: 2, y: 2 },
      { x: 4, y: 2 },
      { x: 4, y: 1 },
    ]);

    // When immediate turn goes perpendicular ((1,1)->(1,2)), preserves (1,1) center to avoid diagonal corner clipping
    const reroutedCorner = buildReroutedWaypoints(
      tiles,
      1.2,
      1.0,
      [{ x: 4, y: 1 }],
      new Set([gridKey(2, 1)]),
    );
    expect(reroutedCorner?.[0]).toEqual({ x: 1, y: 1 });
  });
});
