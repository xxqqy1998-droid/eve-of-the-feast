import type { EnemyRoute, GridPos } from '../data/types';

const ROUTE_FADE_SEC = 0.25;

interface RouteSegment {
  from: GridPos;
  to: GridPos;
  start: number;
  length: number;
}

interface RoutePreview {
  isAirRoute: boolean;
  segments: RouteSegment[];
  length: number;
  travelSec: number;
}

export interface RoutePreviewFrame {
  isAirRoute: boolean;
  points: GridPos[];
  alpha: number;
}

export function prepareRoutePreview(routes: readonly EnemyRoute[]): RoutePreview[] {
  return routes.flatMap((route) => {
    let length = 0;
    const segments: RouteSegment[] = [];
    for (let index = 1; index < route.waypoints.length; index++) {
      const from = route.waypoints[index - 1];
      const to = route.waypoints[index];
      const distance = Math.hypot(to.x - from.x, to.y - from.y);
      if (distance === 0) continue;
      segments.push({ from, to, start: length, length: distance });
      length += distance;
    }
    const travelSec = Math.max(0.75, Math.min(1.65, length * 0.10));
    return length > 0 ? [{ isAirRoute: route.isAirRoute, segments, length, travelSec }] : [];
  });
}

export function getRoutePreviewFrame(
  preview: ReturnType<typeof prepareRoutePreview>, elapsed: number,
): RoutePreviewFrame | null {
  for (const route of preview) {
    const displaySec = route.travelSec + ROUTE_FADE_SEC;
    if (elapsed >= displaySec) {
      elapsed -= displaySec;
      continue;
    }
    const distance = route.length * Math.min(1, elapsed / route.travelSec);
    const points = [route.segments[0].from];
    for (const segment of route.segments) {
      if (distance >= segment.start + segment.length) {
        points.push(segment.to);
      } else {
        const t = (distance - segment.start) / segment.length;
        points.push({
          x: segment.from.x + (segment.to.x - segment.from.x) * t,
          y: segment.from.y + (segment.to.y - segment.from.y) * t,
        });
        break;
      }
    }
    const alpha = Math.min(1, (displaySec - elapsed) / ROUTE_FADE_SEC);
    return { isAirRoute: route.isAirRoute, points, alpha };
  }
  return null;
}
