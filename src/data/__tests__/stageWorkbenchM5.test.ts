/// <reference types="node" />
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ENEMIES } from '../enemies';
import { loadSaveData } from '../saveStore';
import {
  applyChallengeModifier,
  createEmptyStageTemplate,
  validateStageDef,
} from '../stageEditor';
import {
  buildStageWaveAndDropPreview,
  commitWorkbenchChange,
  commitWorkbenchStroke,
  createDefaultChallengeRule,
  createDefaultWorkbenchDevice,
  createInitialStageWorkbenchSession,
  createWorkbenchHistory,
  MAX_WORKBENCH_HISTORY,
  redoWorkbenchHistory,
  reorderRoutePoint,
  resetWorkbenchHistory,
  resizeStageDraft,
  resolveValidationIssueTarget,
  resolveWorkbenchRoutePreview,
  snapRouteToSpawnAndGoal,
  undoWorkbenchHistory,
  updateRouteControlPoints,
} from '../stageWorkbenchHelpers';
import type { OperatorRole, StageDef } from '../types';
import { StageWorkbenchView } from '../../ui/StageWorkbenchView';
import { SweetWorkshopView } from '../../ui/SweetWorkshopView';

const KNOWN_ENEMY_IDS = new Set(ENEMIES.map(({ id }) => id));
const noop = () => undefined;

describe('stageEditor challenge validation & modifier', () => {
  it('validates enemySkillCooldownMultiplier and banRoles and preserves them in challenge snapshot', () => {
    const base = createEmptyStageTemplate('custom-cm', 'CM-01');
    const bad = {
      ...base,
      challengeRule: {
        title: 'Bad Rule',
        description: 'Invalid fields',
        enemySkillCooldownMultiplier: 0,
        banRoles: ['vanguard', 'not_a_role'] as unknown as OperatorRole[],
      },
    };
    const badValidation = validateStageDef(bad, KNOWN_ENEMY_IDS);
    expect(badValidation.valid).toBe(false);
    expect(badValidation.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'INVALID_CHALLENGE_SETTING',
          path: 'challengeRule.enemySkillCooldownMultiplier',
        }),
        expect.objectContaining({
          code: 'INVALID_CHALLENGE_SETTING',
          path: 'challengeRule.banRoles',
        }),
      ]),
    );

    const good: StageDef = {
      ...base,
      challengeRule: {
        title: '高频禁止狙击',
        description: '敌人技能更频繁且禁用食猎手。',
        enemyHpMultiplier: 1.25,
        enemySkillCooldownMultiplier: 0.75,
        banRoles: ['sniper', 'caster'],
      },
    };
    expect(validateStageDef(good, KNOWN_ENEMY_IDS)).toEqual({ valid: true, issues: [] });
    const challenge = applyChallengeModifier(good);
    expect(challenge.description).toContain('Skill CD ×0.75');
    expect(challenge.challengeRule?.banRoles).toEqual(['sniper', 'caster']);
  });
});

describe('stageWorkbenchHelpers undo/redo & stroke history', () => {
  it('tracks undo/redo, clears future on branch, coalesces typing, and caps past at 60', () => {
    const s0 = createEmptyStageTemplate('custom-h', 'H-01');
    let h = createWorkbenchHistory(s0);

    // No-op commit leaves identity untouched
    expect(commitWorkbenchChange(h, structuredClone(s0))).toBe(h);

    // Coalesces rapid edits sharing coalesceKey within 600ms
    h = commitWorkbenchChange(h, { ...s0, name: '焦糖1' }, { coalesceKey: 'name', now: 1000 });
    h = commitWorkbenchChange(h, { ...s0, name: '焦糖12' }, { coalesceKey: 'name', now: 1200 });
    expect(h.past).toHaveLength(1);
    expect(h.present.name).toBe('焦糖12');

    // Separate key after 600ms creates a new history step
    h = commitWorkbenchChange(h, { ...s0, name: '焦糖123' }, { coalesceKey: 'name', now: 2000 });
    expect(h.past).toHaveLength(2);

    h = undoWorkbenchHistory(h);
    expect(h.present.name).toBe('焦糖12');
    expect(h.future).toHaveLength(1);

    h = redoWorkbenchHistory(h);
    expect(h.present.name).toBe('焦糖123');
    expect(h.future).toHaveLength(0);

    // New edit after undo clears future
    h = undoWorkbenchHistory(h);
    h = commitWorkbenchChange(h, { ...s0, code: 'H-02' });
    expect(h.future).toHaveLength(0);

    // Drag stroke merges into 1 step and skips empty strokes
    const unchangedStroke = commitWorkbenchStroke(h, h.present, structuredClone(h.present));
    expect(unchangedStroke.past).toHaveLength(h.past.length);
    const painted = { ...h.present, initialCost: 55 };
    const stroked = commitWorkbenchStroke(h, h.present, painted);
    expect(stroked.past).toHaveLength(h.past.length + 1);
    expect(stroked.present.initialCost).toBe(55);

    // Caps past at MAX_WORKBENCH_HISTORY
    let capped = resetWorkbenchHistory(s0);
    for (let i = 1; i <= MAX_WORKBENCH_HISTORY + 10; i += 1) {
      capped = commitWorkbenchChange(capped, { ...s0, initialCost: i });
    }
    expect(capped.past).toHaveLength(MAX_WORKBENCH_HISTORY);
    expect(capped.present.initialCost).toBe(MAX_WORKBENCH_HISTORY + 10);
  });
});

describe('stageWorkbenchHelpers devices, routing, resize, drops & issue targets', () => {
  it('creates geothermal_valve and preset_crate defaults and computes A* detours cleanly', () => {
    const valve = createDefaultWorkbenchDevice('geothermal_valve', 4, 2);
    expect(valve).toMatchObject({
      type: 'geothermal_valve',
      gridX: 4,
      gridY: 2,
      triggerCost: 3,
      radius: 3.2,
      power: 500,
      cooldown: 12,
    });

    const stage = createEmptyStageTemplate('custom-route', 'RT-01', 6, 5);
    // Open row 1 and row 3 as two corridors, place a crate blocking corridor y=2 at x=3
    stage.tiles[1][1] = 'ground';
    stage.tiles[1][2] = 'ground';
    stage.tiles[1][3] = 'ground';
    stage.tiles[1][4] = 'ground';
    stage.tiles[2][1] = 'ground';
    stage.tiles[2][2] = 'ground';
    stage.tiles[2][3] = 'ground';
    stage.tiles[2][4] = 'ground';
    const crate = createDefaultWorkbenchDevice('preset_crate', 3, 2);
    const withCrate: StageDef = { ...stage, initialDevices: [crate] };

    const detourPreview = resolveWorkbenchRoutePreview(withCrate, withCrate.routes[0]);
    expect(detourPreview.reachable).toBe(true);
    expect(detourPreview.pathPoints.some((pt) => pt.y === 1)).toBe(true);
    expect(detourPreview.pathPoints.some((pt) => pt.x === 3 && pt.y === 2)).toBe(false);

    // Block detour too -> unreachable
    const blockedTiles = withCrate.tiles.map((row) => [...row]);
    blockedTiles[1][3] = 'wall';
    const sealed = { ...withCrate, tiles: blockedTiles };
    expect(resolveWorkbenchRoutePreview(sealed, sealed.routes[0]).reachable).toBe(false);

    // Air route ignores ground walls & crates
    const airRoute = { ...sealed.routes[0], isAirRoute: true };
    expect(resolveWorkbenchRoutePreview(sealed, airRoute).reachable).toBe(true);
  });

  it('reorders points, snaps spawn/goal, and trims entities when resizing', () => {
    const pts = [
      { x: 0, y: 1 },
      { x: 2, y: 1 },
      { x: 5, y: 1 },
    ];
    expect(reorderRoutePoint(pts, 1, 0)).toEqual([
      { x: 2, y: 1 },
      { x: 0, y: 1 },
      { x: 5, y: 1 },
    ]);

    const base = createEmptyStageTemplate('custom-resize', 'RS-01', 10, 6);
    const modded: StageDef = {
      ...base,
      terrainTraits: [
        { x: 2, y: 3, trait: 'boiling_oil' },
        { x: 9, y: 5, trait: 'atk_icing' },
      ],
      initialDevices: [
        createDefaultWorkbenchDevice('geothermal_valve', 4, 3),
        createDefaultWorkbenchDevice('candy_bomb', 9, 4),
      ],
    };
    const updatedRoute = updateRouteControlPoints(modded, 0, [
      { x: 1, y: 3 },
      { x: 5, y: 3 },
      { x: 8, y: 3 },
    ]);
    const snapped = snapRouteToSpawnAndGoal(updatedRoute, 0);
    expect(snapped.routes[0].checkpoints?.[0]).toEqual({ x: 0, y: 3 });
    expect(snapped.routes[0].checkpoints?.at(-1)).toEqual({ x: 9, y: 3 });

    const shrunk = resizeStageDraft(snapped, 7, 5);
    expect(shrunk.cols).toBe(7);
    expect(shrunk.rows).toBe(5);
    expect(shrunk.terrainTraits).toEqual([{ x: 2, y: 3, trait: 'boiling_oil' }]);
    expect(shrunk.initialDevices).toHaveLength(1);
    expect(shrunk.routes[0].checkpoints?.every((pt) => pt.x < 7 && pt.y < 5)).toBe(true);
  });

  it('aggregates wave timeline and M3 monster drop expectations including challenge extra spawns', () => {
    const stage = createEmptyStageTemplate('custom-drops', 'DR-01');
    stage.spawns = [
      {
        id: 'w1',
        enemyId: 'enemy-chili-rusher',
        routeId: stage.routes[0].id,
        startTime: 2,
        count: 5,
        interval: 2,
      },
    ];
    stage.challengeRule = {
      ...createDefaultChallengeRule(),
      extraSpawns: [
        {
          id: 'cm1',
          enemyId: 'enemy-heat-shield',
          routeId: stage.routes[0].id,
          startTime: 10,
          count: 2,
          interval: 3,
        },
      ],
    };

    const normalPreview = buildStageWaveAndDropPreview(stage, false);
    expect(normalPreview.totalEnemies).toBe(5);
    expect(normalPreview.totalDurationSec).toBe(10);
    expect(normalPreview.expectedDrops.some((d) => d.materialId === 'drop-spice-core')).toBe(true);
    expect(normalPreview.expectedDrops.some((d) => d.materialId === 'drop-spice-ember')).toBe(false);

    const challengePreview = buildStageWaveAndDropPreview(stage, true);
    expect(challengePreview.totalEnemies).toBe(7);
    expect(challengePreview.totalDurationSec).toBe(13);
    expect(challengePreview.expectedDrops.some((d) => d.materialId === 'drop-spice-ember')).toBe(true);
  });

  it('resolves validation issues to the proper tab, coords, brush mode and anchor', () => {
    const stage = createEmptyStageTemplate('custom-loc', 'LOC-01');
    stage.initialDevices = [createDefaultWorkbenchDevice('geothermal_valve', 3, 3)];

    expect(
      resolveValidationIssueTarget(
        { severity: 'error', code: 'UNKNOWN_SPAWN_ENEMY', message: 'bad', path: 'spawns[0].enemyId' },
        stage,
      ),
    ).toMatchObject({ tab: 'spawns', spawnIndex: 0, anchorId: 'spawn-0' });

    expect(
      resolveValidationIssueTarget(
        {
          severity: 'error',
          code: 'INVALID_SPAWN',
          message: 'bad',
          path: 'challengeRule.extraSpawns[1].interval',
        },
        stage,
      ),
    ).toMatchObject({ tab: 'challenge', challengeExtraSpawnIndex: 1, anchorId: 'challenge-spawn-1' });

    expect(
      resolveValidationIssueTarget(
        {
          severity: 'error',
          code: 'ROUTE_BLOCKED',
          message: 'blocked',
          path: 'routes[0]',
          coords: { x: 0, y: 3 },
        },
        stage,
      ),
    ).toMatchObject({ tab: 'routes', routeIndex: 0, coords: { x: 0, y: 3 }, anchorId: 'route-0' });

    expect(
      resolveValidationIssueTarget(
        {
          severity: 'error',
          code: 'DEVICE_ON_INVALID_TILE',
          message: 'bad tile',
          path: 'initialDevices[0]',
          coords: { x: 3, y: 3 },
        },
        stage,
      ),
    ).toMatchObject({ tab: 'basic', deviceIndex: 0, coords: { x: 3, y: 3 }, anchorId: 'device-0' });

    expect(
      resolveValidationIssueTarget(
        { severity: 'error', code: 'MISSING_GOAL', message: 'no goal', path: 'tiles' },
        stage,
      ),
    ).toMatchObject({ brushMode: 'base', suggestedTool: 'goal' });
  });
});

describe('M5 StageWorkbenchView & SweetWorkshopView session rendering', () => {
  it('renders M5 controls, Ch2 mechanisms, drop preview, SVG overlay and preserves passed unsaved session', () => {
    const saveData = loadSaveData();
    const session = createInitialStageWorkbenchSession(saveData);
    session.history = commitWorkbenchChange(session.history, {
      ...session.history.present,
      code: 'UNSAVED-01',
      name: '草稿保持关',
      terrainTraits: [{ x: 3, y: 3, trait: 'boiling_oil' }],
      initialDevices: [createDefaultWorkbenchDevice('geothermal_valve', 4, 3)],
      spawns: [
        {
          id: 'w-chili',
          enemyId: 'enemy-chili-rusher',
          routeId: session.history.present.routes[0].id,
          startTime: 1,
          count: 4,
          interval: 2,
        },
      ],
      challengeRule: createDefaultChallengeRule(),
    });

    const html = renderToStaticMarkup(
      createElement(StageWorkbenchView, {
        saveData,
        session,
        onSessionChange: noop,
        onSaveCustomStage: noop,
        onDeleteCustomStage: noop,
        onPlaytestStage: noop,
        onBack: noop,
      }),
    );

    expect(html).toContain('UNSAVED-01');
    expect(html).toContain('草稿保持关');
    expect(html).toContain('未保存草稿');
    expect(html).toContain('撤销(1)');
    expect(html).toContain('路线航点');
    expect(html).toContain('沸油热浪');
    expect(html).toContain('地热泄压阀');
    expect(html).toContain('突袭词条');
    expect(html).toContain('试玩突袭');
    expect(html).toContain('本关讨伐掉落预览');
    expect(html).toContain('赤铜香辛核');
    expect(html).toContain('data-testid="workbench-route-overlay"');

    const workshopHtml = renderToStaticMarkup(
      createElement(SweetWorkshopView, {
        saveData,
        activeTab: 'stages',
        stageSession: session,
        onStageSessionChange: noop,
        onSaveCustomStage: noop,
        onDeleteCustomStage: noop,
        onPlaytestStage: noop,
        onSaveModPackage: noop,
        onUpdateMods: noop,
        onBack: noop,
      }),
    );
    expect(workshopHtml).toContain('UNSAVED-01');
    expect(workshopHtml).toContain('甜品工坊 · 关卡设计台');
  });
});
