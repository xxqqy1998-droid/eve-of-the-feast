import { beforeAll, describe, expect, it } from 'vitest';
import { BattleEngine } from '../../core/BattleEngine';
import type { Direction, StageDef, TileType } from '../types';
import { ARCHETYPES } from '../archetypes';
import { CHAPTER1_ENEMIES, CHAPTER1_ENEMY_MAP } from '../chapter1Enemies';
import { CHAPTER1_OPERATORS, CHAPTER1_OPERATOR_MAP } from '../chapter1Operators';
import { CHAPTER1_STAGES, CHAPTER1_STAGE_MAP, CHAPTER1_TRIAL_STAGES } from '../chapter1Stages';
import { ENEMY_MAP } from '../enemies';
import { MATERIAL_MAP } from '../materials';
import { OPERATOR_MAP } from '../operators';
import { buildBattleSquadMember } from '../progression';
import { createDefaultSaveData } from '../saveStore';
import { THEATER_SCRIPT_MAP } from '../theaterScripts';

const WALKABLE_TILES = new Set<TileType>(['ground', 'spawn', 'goal', 'no_deploy_ground']);
const FORBIDDEN_DIALOGUE = /塔防|费用|DP|部署|血条|关卡|CD|机制/;

const ALL_STAGES: StageDef[] = [...CHAPTER1_STAGES, ...CHAPTER1_TRIAL_STAGES];
const ALL_ENEMY_IDS = new Set([...Object.keys(ENEMY_MAP), ...Object.keys(CHAPTER1_ENEMY_MAP)]);

function advance(engine: BattleEngine, seconds: number, stepSize = 0.05): void {
  const steps = Math.round(seconds / stepSize);
  for (let i = 0; i < steps; i += 1) {
    engine.step(stepSize);
  }
}

/** 按地块类型列出可部署格（排除装置占据的格），供冒烟测试按关卡而非写死坐标取位。 */
function deployableTiles(stage: StageDef, deployType: 'ground' | 'high' | 'all') {
  const blocked = new Set((stage.initialDevices ?? []).map((device) => `${device.gridX},${device.gridY}`));
  const tiles: { x: number; y: number }[] = [];
  for (let y = 0; y < stage.rows; y += 1) {
    for (let x = 0; x < stage.cols; x += 1) {
      const tile = stage.tiles[y][x];
      const allowed = deployType === 'all' ? tile === 'ground' || tile === 'high' : tile === deployType;
      if (allowed && !blocked.has(`${x},${y}`)) tiles.push({ x, y });
    }
  }
  return tiles;
}

function deployImmediately(
  engine: BattleEngine,
  operatorId: string,
  gridX: number,
  gridY: number,
  direction: Direction,
) {
  expect(engine.getSnapshot().cost).toBeGreaterThanOrEqual(
    engine.getSnapshot().cards.find((card) => card.operatorId === operatorId)?.effectiveCost ?? 0,
  );
  const instance = engine.deployOperator(operatorId, gridX, gridY, direction);
  expect(instance).not.toBeNull();
  return instance!;
}

function runStageSmoke(stageId: string) {
  const stage = CHAPTER1_STAGE_MAP[stageId];
  expect(stage).toBeDefined();

  const engine = new BattleEngine(
    { ...stage, initialCost: 120, initialLife: Math.max(stage.initialLife, 10) },
    ['op-sera', 'op-cayenne', 'op-blueberry', 'op-pudding'],
    { rng: () => 0.99 },
  );
  engine.setInvincibleLife(true);

  // 关卡尺寸逐关不同，部署格由地块类型决定，不能再写死坐标。
  const used = new Set<string>();
  for (const operatorId of ['op-sera', 'op-cayenne', 'op-blueberry', 'op-pudding']) {
    const deployType = OPERATOR_MAP[operatorId].deployType;
    const tile = deployableTiles(stage, deployType).find((pos) => !used.has(`${pos.x},${pos.y}`));
    expect(tile, `${stage.code} 找不到 ${operatorId} 的合法部署格`).toBeDefined();
    used.add(`${tile!.x},${tile!.y}`);
    deployImmediately(engine, operatorId, tile!.x, tile!.y, 'RIGHT');
  }

  advance(engine, 6);
  const snapshot = engine.getSnapshot();
  expect(snapshot.operators).toHaveLength(4);
  expect(snapshot.operators.every((operator) => operator.hp > 0)).toBe(true);
  return snapshot;
}

beforeAll(() => {
  Object.assign(ENEMY_MAP, CHAPTER1_ENEMY_MAP);
  Object.assign(OPERATOR_MAP, CHAPTER1_OPERATOR_MAP);
});

describe('Chapter 1 campaign manifest', () => {
  it('contains exactly 10 campaign stages plus 2 trial stages with the specified bosses', () => {
    expect(CHAPTER1_STAGES).toHaveLength(10);
    expect(CHAPTER1_STAGES.map((stage) => stage.code)).toEqual([
      '1-1',
      '1-2',
      '1-3',
      '1-4',
      '1-5',
      '1-6',
      '1-7',
      '1-8',
      '1-9',
      '1-10',
    ]);
    expect(CHAPTER1_STAGES.every((stage) => stage.chapter === 1)).toBe(true);
    expect(CHAPTER1_STAGES.every((stage) => stage.stageKind === 'main')).toBe(true);

    const stage15 = CHAPTER1_STAGE_MAP['stage-1-5'];
    const stage110 = CHAPTER1_STAGE_MAP['stage-1-10'];
    expect(stage15.isBossStage).toBe(true);
    expect(stage110.isBossStage).toBe(true);
    expect(stage15.spawns.some((spawn) => spawn.enemyId === 'enemy-boss-ringpull')).toBe(true);
    expect(stage110.spawns.some((spawn) => spawn.enemyId === 'enemy-boss-canele')).toBe(true);

    expect(CHAPTER1_TRIAL_STAGES).toHaveLength(2);
    expect(CHAPTER1_TRIAL_STAGES.every((stage) => stage.stageKind === 'trial')).toBe(true);
    expect(CHAPTER1_TRIAL_STAGES.map((stage) => stage.trialOperatorId)).toEqual([
      'op-croissant',
      'op-sera',
    ]);
    expect(Object.keys(CHAPTER1_STAGE_MAP)).toHaveLength(12);
  });

  it('keeps every stage rectangular, routed, referenced, and rewarded', () => {
    for (const stage of ALL_STAGES) {
      expect(stage.cols).toBeGreaterThan(0);
      expect(stage.rows).toBeGreaterThan(0);
      expect(stage.tiles).toHaveLength(stage.rows);
      for (const row of stage.tiles) {
        expect(row).toHaveLength(stage.cols);
        for (const tile of row) {
          expect(typeof tile).toBe('string');
        }
      }

      const flatTiles = stage.tiles.flat();
      expect(flatTiles.filter((tile) => tile === 'spawn').length).toBeGreaterThanOrEqual(1);
      expect(flatTiles.filter((tile) => tile === 'goal').length).toBeGreaterThanOrEqual(1);

      expect(stage.spawns.length).toBeGreaterThan(0);
      const routeIds = new Set(stage.routes.map((route) => route.id));
      expect(routeIds.size).toBe(stage.routes.length);

      for (const spawn of stage.spawns) {
        expect(routeIds.has(spawn.routeId)).toBe(true);
        expect(ALL_ENEMY_IDS.has(spawn.enemyId)).toBe(true);
        expect(spawn.count).toBeGreaterThan(0);
      }

      for (const route of stage.routes) {
        expect(route.waypoints.length).toBeGreaterThanOrEqual(2);
        const pathPoints = [...route.waypoints, ...(route.checkpoints ?? [])];
        for (const point of pathPoints) {
          expect(point.x).toBeGreaterThanOrEqual(0);
          expect(point.x).toBeLessThan(stage.cols);
          expect(point.y).toBeGreaterThanOrEqual(0);
          expect(point.y).toBeLessThan(stage.rows);
          if (!route.isAirRoute) {
            expect(WALKABLE_TILES.has(stage.tiles[point.y][point.x])).toBe(true);
          }
        }
        if (!route.isAirRoute) {
          const start = route.waypoints[0];
          const end = route.waypoints[route.waypoints.length - 1];
          expect(stage.tiles[start.y][start.x]).toBe('spawn');
          expect(stage.tiles[end.y][end.x]).toBe('goal');
        }
      }

      expect(stage.firstClearRewards).toBeDefined();
      expect(stage.firstClearRewards!.tokens).toBeGreaterThan(0);
      for (const materialId of Object.keys(stage.firstClearRewards!.materials ?? {})) {
        expect(MATERIAL_MAP.has(materialId)).toBe(true);
      }

      expect(stage.repeatRewards).toBeDefined();
      expect(stage.repeatRewards!.tokens).toBeGreaterThan(0);
      expect(stage.repeatRewards!.drops.length).toBeGreaterThan(0);
      for (const drop of stage.repeatRewards!.drops) {
        expect(MATERIAL_MAP.has(drop.materialId)).toBe(true);
        expect(drop.chance).toBeGreaterThanOrEqual(0);
        expect(drop.chance).toBeLessThanOrEqual(1);
        expect(drop.minCount).toBeLessThanOrEqual(drop.maxCount);
      }

      expect(stage.challengeRule).toBeDefined();
      expect(stage.challengeRule!.title.length).toBeGreaterThan(0);
      expect(stage.challengeRule!.description.length).toBeGreaterThan(0);
      for (const extra of stage.challengeRule!.extraSpawns ?? []) {
        expect(routeIds.has(extra.routeId)).toBe(true);
        expect(ALL_ENEMY_IDS.has(extra.enemyId)).toBe(true);
      }

      for (const device of stage.initialDevices ?? []) {
        expect(device.gridX).toBeGreaterThanOrEqual(0);
        expect(device.gridX).toBeLessThan(stage.cols);
        expect(device.gridY).toBeGreaterThanOrEqual(0);
        expect(device.gridY).toBeLessThan(stage.rows);
      }

      for (const trait of stage.terrainTraits ?? []) {
        expect(stage.tiles[trait.y][trait.x]).not.toBe('wall');
      }
    }
  });
});

describe('Chapter 1 operators', () => {
  it('contains Sera and Cayenne with no enemy ids, matching archetypes, and diegetic dialogue', () => {
    expect(CHAPTER1_OPERATORS).toHaveLength(2);
    expect(Object.keys(CHAPTER1_OPERATOR_MAP).sort()).toEqual(['op-cayenne', 'op-sera']);

    const archetypeIds = new Set(ARCHETYPES.map((archetype) => archetype.id));

    for (const operator of CHAPTER1_OPERATORS) {
      expect(operator.id).not.toMatch(/^enemy-/);
      expect(Object.hasOwn(ENEMY_MAP, operator.id)).toBe(false);
      expect(operator.archetypeId).toBeDefined();
      expect(archetypeIds.has(operator.archetypeId!)).toBe(true);
      const archetype = ARCHETYPES.find((entry) => entry.id === operator.archetypeId)!;
      expect(archetype.baseClassId).toBe(operator.role);

      const slots = ['homeTap', 'homeTap2', 'homeTap3', 'deploy', 'select', 'skill1', 'skill2', 'victory'] as const;
      for (const slot of slots) {
        const line = operator.voiceLines?.[slot];
        expect(line).toBeDefined();
        expect(line!.text.length).toBeGreaterThan(0);
        expect(line!.textJa && line!.textJa.length > 0).toBe(true);
        expect(FORBIDDEN_DIALOGUE.test(line!.text)).toBe(false);
        expect(FORBIDDEN_DIALOGUE.test(line!.textJa ?? '')).toBe(false);
      }
    }
  });

  it('ships the exact Chapter 1 enemy roster and motifs', () => {
    expect(CHAPTER1_ENEMIES.map((enemy) => enemy.id)).toEqual([
      'enemy-can-biscuit',
      'enemy-can-sardine',
      'enemy-can-hotpot',
      'enemy-can-surstromming',
      'enemy-boss-ringpull',
      'enemy-boss-canele',
    ]);
    expect(CHAPTER1_ENEMY_MAP['enemy-can-sardine'].def).toBe(460);
    expect(CHAPTER1_ENEMY_MAP['enemy-can-sardine'].blockConsume).toBe(2);
    expect(CHAPTER1_ENEMY_MAP['enemy-can-surstromming'].immuneSlow).toBe(true);
    // 平衡重调后的首领关键数值（见 docs/enemies/ch1-boss-audit-1-5-1-10.md 的复测记录）
    expect(CHAPTER1_ENEMY_MAP['enemy-boss-ringpull'].physicalDodge).toBe(0.3);
    expect(CHAPTER1_ENEMY_MAP['enemy-boss-canele'].initialShield).toBe(2200);
    expect(CHAPTER1_ENEMY_MAP['enemy-boss-canele'].immuneStun).toBe(true);
  });
});

describe('Chapter 1 BattleEngine smoke simulations', () => {
  // 开篇三关的尺寸各不相同，落位必须逐关给出；这份布防同时也是「Lv.1 初始阵容可通关」的证据。
  const STARTER_CLEAR_PLANS: Record<string, [string, number, number, Direction][]> = {
    '1-1': [
      ['op-basic-defender', 5, 2, 'LEFT'],
      ['op-basic-guard', 4, 1, 'RIGHT'],
      ['op-basic-sniper', 4, 0, 'DOWN'],
      ['op-basic-caster', 6, 1, 'DOWN'],
      ['op-basic-vanguard', 3, 1, 'RIGHT'],
      ['op-basic-medic', 2, 0, 'DOWN'],
    ],
    '1-2': [
      ['op-basic-defender', 7, 3, 'LEFT'],
      ['op-basic-guard', 7, 1, 'LEFT'],
      ['op-basic-vanguard', 7, 5, 'LEFT'],
      ['op-basic-caster', 6, 2, 'RIGHT'],
      ['op-basic-sniper', 5, 2, 'RIGHT'],
      ['op-basic-medic', 3, 2, 'RIGHT'],
      ['op-basic-supporter', 2, 2, 'RIGHT'],
    ],
    '1-3': [
      ['op-basic-vanguard', 5, 2, 'UP'],
      ['op-basic-defender', 6, 3, 'LEFT'],
      ['op-basic-caster', 8, 2, 'LEFT'],
      ['op-basic-supporter', 8, 4, 'LEFT'],
      ['op-basic-sniper', 9, 2, 'LEFT'],
      ['op-basic-medic', 7, 4, 'LEFT'],
    ],
  };

  it.each(CHAPTER1_STAGES.slice(0, 3))('clears $code using only level 1 starter recruits', (stage) => {
    const save = createDefaultSaveData();
    const squad = save.lastSquadIds.map((id) => buildBattleSquadMember(OPERATOR_MAP[id], save.operatorGrowth[id]));
    const engine = new BattleEngine(stage, squad, { rng: () => 0.99 });

    const plan = STARTER_CLEAR_PLANS[stage.code];
    expect(plan, `${stage.code} 缺少初始阵容的布防表`).toBeDefined();
    let next = 0;
    for (let tick = 0; tick < 6000 && engine.getSnapshot().phase === 'playing'; tick++) {
      while (next < plan.length) {
        const [operatorId, gridX, gridY, direction] = plan[next];
        if (engine.getSnapshot().operators.some((operator) => operator.def.id === operatorId)) {
          next += 1;
          continue;
        }
        if (!engine.deployOperator(operatorId, gridX, gridY, direction)) break;
        next += 1;
      }
      for (const operator of engine.getSnapshot().operators) {
        engine.activateSkill(operator.instanceId);
      }
      engine.step(0.05);
    }

    expect(engine.getSnapshot()).toMatchObject({ phase: 'victory', leakedEnemies: 0 });
  });

  it('lets the level 1 starter marksman shoot down a flying enemy', () => {
    const stage = CHAPTER1_STAGE_MAP['stage-1-1'];
    const sniper = OPERATOR_MAP['op-basic-sniper'];
    const save = createDefaultSaveData();
    const engine = new BattleEngine({
      ...stage,
      routes: [{ ...stage.routes[0], isAirRoute: true }],
      spawns: [{ ...stage.spawns[0], enemyId: 'enemy-drone', count: 1 }],
    }, [buildBattleSquadMember(sniper, save.operatorGrowth[sniper.id])]);

    deployImmediately(engine, sniper.id, 4, 0, 'DOWN');
    advance(engine, 20);
    expect(engine.getSnapshot()).toMatchObject({ phase: 'victory', defeatedEnemies: 1, leakedEnemies: 0 });
  });

  it('deploys the full trial squad on 1-1, 1-5, 1-10, and the Sera trial', () => {
    for (const stageId of ['stage-1-1', 'stage-1-5', 'stage-1-10', 'stage-trial-sera']) {
      const snapshot = runStageSmoke(stageId);
      expect(snapshot.stage.id).toBe(stageId);
      expect(snapshot.operators.map((operator) => operator.def.id).sort()).toEqual([
        'op-blueberry',
        'op-cayenne',
        'op-pudding',
        'op-sera',
      ]);
    }
  });

  it('lets Sera push a blocked can back along the lane', () => {
    const stage = CHAPTER1_STAGE_MAP['stage-1-5'];
    const engine = new BattleEngine(
      {
        ...stage,
        initialCost: 99,
        initialLife: 20,
        // 只留一只沙丁鱼：验证的是「被阻挡的敌人可被推回」，不牵扯其它波次。
        spawns: [
          { id: 'test-sera-push', enemyId: 'enemy-can-sardine', routeId: 'route-north-platform', startTime: 1, count: 1, interval: 1 },
        ],
      },
      ['op-sera'],
      { rng: () => 0.99 },
    );
    engine.setInvincibleLife(true);

    const sera = deployImmediately(engine, 'op-sera', 3, 1, 'LEFT');
    advance(engine, 8);

    const before = engine.getSnapshot().enemies.find((enemy) => enemy.def.id === 'enemy-can-sardine');
    expect(before).toBeDefined();

    engine.healAndChargeAllOperators();
    engine.consumeEvents();
    expect(engine.activateSkill(sera.instanceId, 1)).toBe(true);
    advance(engine, 0.6);

    const events = engine.consumeEvents();
    expect(events.some((event) => event.type === 'displacement' && event.kind === 'push')).toBe(true);
    const after = engine
      .getSnapshot()
      .enemies.find((enemy) => enemy.instanceId === before!.instanceId);
    expect(after).toBeDefined();
    expect(after!.x).toBeLessThan(before!.x);
  });

  it('makes Cayenne S2 a physical armor-piercing option against a sardine can', () => {
    const stage = CHAPTER1_STAGE_MAP['stage-1-5'];
    const cayenneDef = OPERATOR_MAP['op-cayenne'];
    const skill = cayenneDef.skills[1];
    const engine = new BattleEngine(
      { ...stage, initialCost: 99, initialLife: 20 },
      [{ operatorId: cayenneDef.id, equippedSkills: [{ ...skill, effects: { ...skill.effects } }], overrides: { elite: 1 } }],
      { rng: () => 0.99 },
    );
    const control = new BattleEngine(
      { ...stage, initialCost: 99, initialLife: 20 },
      [{ operatorId: cayenneDef.id, equippedSkills: [{ ...skill, effects: { ...skill.effects, defPenPct: 0 } }], overrides: { elite: 1 } }],
      { rng: () => 0.99 },
    );
    engine.setInvincibleLife(true);
    control.setInvincibleLife(true);

    const sardineHealth = [engine, control].map((battle) => {
      const cayenne = deployImmediately(battle, cayenneDef.id, 5, 1, 'LEFT');
      advance(battle, 9);
      battle.healAndChargeAllOperators();
      expect(battle.activateSkill(cayenne.instanceId)).toBe(true);
      advance(battle, 0.7);
      const sardine = battle.getSnapshot().enemies.find((enemy) => enemy.def.id === 'enemy-can-sardine')!;
      expect(sardine.buffs.every((b) => b.id === 'buff-talent-cayenne-burn')).toBe(true);
      return sardine.hp;
    });
    expect(sardineHealth[0]).toBeLessThan(sardineHealth[1]);
  });

  it('spawns the ring-pull and canelé bosses from their real stage data', () => {
    for (const [stageId, bossId] of [
      ['stage-1-5', 'enemy-boss-ringpull'],
      ['stage-1-10', 'enemy-boss-canele'],
    ] as const) {
      const stage = CHAPTER1_STAGE_MAP[stageId];
      const engine = new BattleEngine(
        { ...stage, initialCost: 120, initialLife: 20 },
        ['op-sera', 'op-cayenne'],
        { rng: () => 0.99 },
      );
      engine.setInvincibleLife(true);
      deployImmediately(engine, 'op-sera', 1, 1, 'RIGHT');
      deployImmediately(engine, 'op-cayenne', 1, 4, 'RIGHT');

      advance(engine, 38);
      expect(engine.getSnapshot().enemies.some((enemy) => enemy.def.id === bossId)).toBe(true);
    }
  });

  it('links every stage theater script anchor and preserves diegetic dialogue rules', () => {
    for (const stage of CHAPTER1_STAGES) {
      for (const [timing, scriptId] of [['before', stage.beforeScriptId], ['after', stage.afterScriptId]] as const) {
        const script = scriptId ? THEATER_SCRIPT_MAP[scriptId] : undefined;
        expect(script).toMatchObject({ stageId: stage.id, timing });
        expect(script!.lines.length).toBeGreaterThanOrEqual(2);
        for (const line of script!.lines) {
          expect(line.text).not.toMatch(FORBIDDEN_DIALOGUE);
        }
      }
    }
  });
});
