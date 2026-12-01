import { describe, expect, it } from 'vitest';
import { getRoutePreviewFrame, prepareRoutePreview } from '../BattleRoutePreview';

describe('opening route preview', () => {
  it('traces each corner to the endpoint, fades out, then starts the next route', () => {
    const waypoints = [{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 3 }];
    const preview = prepareRoutePreview([
      { id: 'ground', label: 'Ground', isAirRoute: false, waypoints },
      { id: 'air', label: 'Air', isAirRoute: true, waypoints: [...waypoints].reverse() },
    ]);
    expect(getRoutePreviewFrame(preview, 0.5)?.points)
      .toEqual([{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 1 }]);
    const finishing = getRoutePreviewFrame(preview, 0.875);
    expect(finishing?.points).toEqual(waypoints);
    expect(finishing?.alpha).toBeCloseTo(0.5);
    expect(getRoutePreviewFrame(preview, 1)).toMatchObject({ isAirRoute: true, points: [waypoints[2], waypoints[2]] });
    expect(getRoutePreviewFrame(preview, 2.01)).toBeNull();
  });
});
