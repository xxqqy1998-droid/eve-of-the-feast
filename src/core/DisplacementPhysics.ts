import { normalizeDisplacementForce } from '../data/displacementRules';
import type { DisplacementKind, Direction, TileType } from '../data/types';

export interface DisplacementImpulse {
  delta: number;
  distance: number;
  speed: number;
  duration: number;
}

export interface DisplacementStepInput {
  x: number;
  y: number;
  vx: number;
  vy: number;
  remainingDistance: number;
  remainingTime: number;
  dt: number;
  isFlying: boolean;
  cols: number;
  rows: number;
  isTileBlocked: (gx: number, gy: number) => boolean;
  getTileType: (gx: number, gy: number) => TileType | undefined;
}

export interface DisplacementStepResult {
  x: number;
  y: number;
  remainingDistance: number;
  remainingTime: number;
  hitWall: boolean;
  enteredPit: boolean;
  finished: boolean;
}

/**
 * Translates force vs effective weight delta into distance & velocity (Module A §2).
 * delta <= -2: immune to displacement
 * delta === -1: brief micro-shove tremor (0.25 tiles)
 * delta >= 0: 1.0 + delta * 0.8 tiles, up to 4.2 at tier 5 vs weight 1.
 */
export function computeDisplacementImpulse(
  force: number,
  effectiveWeight: number,
): DisplacementImpulse {
  const delta = normalizeDisplacementForce(force) - effectiveWeight;
  if (delta <= -2) {
    return { delta, distance: 0, speed: 0, duration: 0 };
  }
  if (delta < 0) {
    const distance = 0.25;
    const speed = 2.5;
    return { delta, distance, speed, duration: distance / speed };
  }
  const distance = 1.0 + delta * 0.8;
  const speed = 5.5 + delta * 1.6;
  return {
    delta,
    distance,
    speed,
    duration: distance / speed,
  };
}

export function resolveDisplacementVector(
  kind: DisplacementKind,
  sourceX: number,
  sourceY: number,
  targetX: number,
  targetY: number,
  fallbackDirection: Direction = 'RIGHT',
): { ux: number; uy: number; distToSource: number } {
  const dx = targetX - sourceX;
  const dy = targetY - sourceY;
  const dist = Math.hypot(dx, dy);
  const dirSign = kind === 'push' ? 1 : -1;

  if (dist >= 0.05) {
    return {
      ux: (dx / dist) * dirSign,
      uy: (dy / dist) * dirSign,
      distToSource: dist,
    };
  }

  switch (fallbackDirection) {
    case 'RIGHT':
      return { ux: dirSign, uy: 0, distToSource: dist };
    case 'LEFT':
      return { ux: -dirSign, uy: 0, distToSource: dist };
    case 'DOWN':
      return { ux: 0, uy: dirSign, distToSource: dist };
    case 'UP':
      return { ux: 0, uy: -dirSign, distToSource: dist };
  }
}

/**
 * Advances forced displacement in micro-steps (<=0.18 tiles) so fast shoves
 * cannot tunnel past 1-tile pit hazards or walls.
 */
export function advanceDisplacementStep(input: DisplacementStepInput): DisplacementStepResult {
  const stepTime = Math.min(input.dt, input.remainingTime);
  if (stepTime <= 0 || input.remainingDistance <= 0) {
    return {
      x: input.x,
      y: input.y,
      remainingDistance: 0,
      remainingTime: 0,
      hitWall: false,
      enteredPit: false,
      finished: true,
    };
  }

  const speed = Math.hypot(input.vx, input.vy);
  const moveBudget = Math.min(input.remainingDistance, speed * stepTime);
  const subStepSize = 0.16;
  const steps = Math.max(1, Math.ceil(moveBudget / subStepSize));
  const dxPerStep = speed > 0 ? (input.vx / speed) * (moveBudget / steps) : 0;
  const dyPerStep = speed > 0 ? (input.vy / speed) * (moveBudget / steps) : 0;

  let curX = input.x;
  let curY = input.y;
  let moved = 0;

  for (let i = 0; i < steps; i++) {
    const nextX = curX + dxPerStep;
    const nextY = curY + dyPerStep;
    const gx = Math.round(nextX);
    const gy = Math.round(nextY);

    if (gx < 0 || gx >= input.cols || gy < 0 || gy >= input.rows) {
      return {
        x: curX,
        y: curY,
        remainingDistance: 0,
        remainingTime: 0,
        hitWall: true,
        enteredPit: false,
        finished: true,
      };
    }

    const tile = input.getTileType(gx, gy);
    if (!input.isFlying && tile === 'pit') {
      return {
        x: gx,
        y: gy,
        remainingDistance: 0,
        remainingTime: 0,
        hitWall: false,
        enteredPit: true,
        finished: true,
      };
    }

    if (!input.isFlying && input.isTileBlocked(gx, gy)) {
      return {
        x: curX,
        y: curY,
        remainingDistance: 0,
        remainingTime: 0,
        hitWall: true,
        enteredPit: false,
        finished: true,
      };
    }

    curX = nextX;
    curY = nextY;
    moved += Math.hypot(dxPerStep, dyPerStep);
  }

  const nextRemainingDist = Math.max(0, input.remainingDistance - moved);
  const nextRemainingTime = Math.max(0, input.remainingTime - stepTime);
  const finished = nextRemainingDist <= 0.005 || nextRemainingTime <= 0.001;

  return {
    x: curX,
    y: curY,
    remainingDistance: finished ? 0 : nextRemainingDist,
    remainingTime: finished ? 0 : nextRemainingTime,
    hitWall: false,
    enteredPit: false,
    finished,
  };
}
