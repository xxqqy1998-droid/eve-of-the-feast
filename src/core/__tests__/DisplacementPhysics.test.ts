import { describe, expect, it } from 'vitest';
import {
  advanceDisplacementStep,
  computeDisplacementImpulse,
  resolveDisplacementVector,
} from '../DisplacementPhysics';
import type { TileType } from '../../data/types';

describe('DisplacementPhysics (Module A-5)', () => {
  it('scales displacement distance & speed with force - weight delta', () => {
    expect(computeDisplacementImpulse(0, 2).distance).toBe(0);
    expect(computeDisplacementImpulse(1, 2).distance).toBe(0.25);
    expect(computeDisplacementImpulse(1, 1).distance).toBeCloseTo(1.0, 5);
    expect(computeDisplacementImpulse(2, 1).distance).toBeCloseTo(1.8, 5);
    expect(computeDisplacementImpulse(3, 0).distance).toBeCloseTo(3.4, 5);
  });

  it('computes push/pull directional vectors with facing fallback', () => {
    const pushRight = resolveDisplacementVector('push', 2, 1, 3, 1);
    expect(pushRight.ux).toBeCloseTo(1, 5);
    expect(pushRight.uy).toBeCloseTo(0, 5);

    const pullLeft = resolveDisplacementVector('pull', 2, 1, 4, 1);
    expect(pullLeft.ux).toBeCloseTo(-1, 5);
    expect(pullLeft.uy).toBeCloseTo(0, 5);

    const fallback = resolveDisplacementVector('push', 2, 1, 2, 1, 'UP');
    expect(fallback.ux).toBe(0);
    expect(fallback.uy).toBe(-1);
  });

  it('stops on walls/high ground and triggers pit_kill without tunneling over 1-tile pits', () => {
    const grid: TileType[][] = [
      ['wall', 'wall', 'wall', 'wall', 'wall'],
      ['spawn', 'ground', 'pit', 'ground', 'wall'],
      ['wall', 'high', 'ground', 'ground', 'goal'],
    ];

    // Push right across 1-tile pit -> lands inside pit even at high velocity
    const pitHit = advanceDisplacementStep({
      x: 1,
      y: 1,
      vx: 10,
      vy: 0,
      remainingDistance: 2.5,
      remainingTime: 0.25,
      dt: 0.2,
      isFlying: false,
      cols: 5,
      rows: 3,
      isTileBlocked: (gx, gy) => {
        const t = grid[gy]?.[gx];
        return !t || t === 'wall' || t === 'high';
      },
      getTileType: (gx, gy) => grid[gy]?.[gx],
    });
    expect(pitHit.enteredPit).toBe(true);
    expect(pitHit.x).toBe(2);
    expect(pitHit.y).toBe(1);

    // Flying units ignore ground pits cleanly
    const droneCross = advanceDisplacementStep({
      x: 1,
      y: 1,
      vx: 10,
      vy: 0,
      remainingDistance: 2.5,
      remainingTime: 0.25,
      dt: 0.2,
      isFlying: true,
      cols: 5,
      rows: 3,
      isTileBlocked: () => false,
      getTileType: (gx, gy) => grid[gy]?.[gx],
    });
    expect(droneCross.enteredPit).toBe(false);
    expect(droneCross.x).toBeGreaterThan(2.5);

    // Ground push into wall stops safely before crossing wall tile
    const wallStop = advanceDisplacementStep({
      x: 3.1,
      y: 1,
      vx: 8,
      vy: 0,
      remainingDistance: 2.0,
      remainingTime: 0.25,
      dt: 0.2,
      isFlying: false,
      cols: 5,
      rows: 3,
      isTileBlocked: (gx, gy) => {
        const t = grid[gy]?.[gx];
        return !t || t === 'wall' || t === 'high';
      },
      getTileType: (gx, gy) => grid[gy]?.[gx],
    });
    expect(wallStop.hitWall).toBe(true);
    expect(Math.round(wallStop.x)).toBeLessThan(4);
  });
});
