import { computeRemainingRouteDistance } from '../core/gridUtils';
import { computeCheckpointPath, gridKey, isGroundTilePassable, resolveRouteCheckpoints } from '../core/Pathfinding';
import { MATERIAL_MAP } from './materials';
import { getStageCostRegen } from './stageRules';
import type { EnemyRoute, GridPos, OperatorRole, SpawnWaveItem, StageDef, StageValidationIssue, StageValidationResult, TileType } from './types';

const TILE_TYPES = new Set<TileType>(['ground', 'high', 'wall', 'spawn', 'goal', 'pit', 'no_deploy_ground']);
const TERRAIN_TRAITS = new Set(['atk_icing', 'heal_cream', 'burn_caramel', 'haste_belt', 'aa_rune', 'taunt_up', 'taunt_down', 'boiling_oil']);
const DEVICE_TYPES = new Set(['preset_crate', 'candy_bomb', 'gramophone', 'supply_station', 'geothermal_valve']);
const STAGE_KINDS = new Set(['sandbox', 'main', 'challenge', 'trial', 'endless', 'custom']);
const OPERATOR_ROLES = new Set<OperatorRole>(['vanguard', 'medic', 'sniper', 'guard', 'defender', 'caster', 'supporter', 'specialist']);

function mapDimension(value: number, min: number, max: number, fallback: number): number {
  return Number.isInteger(value) && value >= min && value <= max ? value : fallback;
}

export function createEmptyStageTemplate(
  id = 'custom-dessert-corridor', code = 'CUSTOM-01', cols = 10, rows = 6,
): StageDef {
  cols = mapDimension(cols, 4, 20, 10);
  rows = mapDimension(rows, 3, 14, 6);
  const corridor = Math.floor(rows / 2);
  const tiles = Array.from({ length: rows }, (_, y) => Array.from({ length: cols }, (_, x): TileType => {
    if (y !== corridor) return Math.abs(y - corridor) === 1 ? 'high' : 'wall';
    if (x === 0) return 'spawn';
    if (x === cols - 1) return 'goal';
    return 'ground';
  }));
  return {
    id, code, name: '焦糖工坊通道', subtitle: '自定义测试关卡', description: '在甜品工坊绘制并检验的新防线，可随时编辑地形与波次。',
    stageKind: 'custom', cols, rows, tiles,
    initialCost: 25, maxCost: 99, initialLife: 3, useDynamicPathfinding: true,
    routes: [{
      id: 'corridor', label: '焦糖主路', isAirRoute: false,
      waypoints: [{ x: 0, y: corridor }, { x: cols - 1, y: corridor }],
    }],
    spawns: [{ id: 'corridor-wave', routeId: 'corridor', enemyId: 'enemy-gingerbread', count: 5, interval: 2, startTime: 2 }],
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isNonNegativeNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isPositiveNumber(value: unknown): value is number {
  return isNonNegativeNumber(value) && value > 0;
}

function isQuantity(value: unknown): value is number {
  return isNonNegativeNumber(value) && Number.isSafeInteger(value);
}

export function validateStageDef(stage: StageDef, knownEnemyIds?: ReadonlySet<string>): StageValidationResult {
  const issues: StageValidationIssue[] = [];
  const error = (code: string, message: string, path?: string, coords?: GridPos) => {
    issues.push({ severity: 'error', code, message, path, coords });
  };
  if (!isObject(stage)) {
    error('INVALID_STAGE', 'Stage data must be an object.');
    return { valid: false, issues };
  }
  if (![stage.id, stage.code, stage.name].every(isNonEmptyString) ||
      typeof stage.subtitle !== 'string' || typeof stage.description !== 'string' ||
      (stage.stageKind !== undefined && !STAGE_KINDS.has(stage.stageKind))) {
    error('INVALID_STAGE_METADATA', 'Stage ID, code, name, subtitle and description must be valid text.');
  }

  if (stage.isStoryOnly) {
    const scriptId = stage.storyScriptId ?? stage.beforeScriptId ?? stage.afterScriptId;
    if (!isNonEmptyString(scriptId)) {
      error('MISSING_STORY_SCRIPT', 'Story-only stages must specify a storyScriptId.', 'storyScriptId');
    }
    return { valid: issues.every(({ severity }) => severity !== 'error'), issues };
  }

  const validSize = Number.isInteger(stage.cols) && stage.cols >= 4 && stage.cols <= 20 &&
    Number.isInteger(stage.rows) && stage.rows >= 3 && stage.rows <= 14;
  if (!validSize) error('INVALID_MAP_SIZE', 'Map size must be 4–20 columns by 3–14 rows.', 'tiles');
  const rectangular = Array.isArray(stage.tiles) && stage.tiles.length === stage.rows &&
    [...stage.tiles].every((row) => Array.isArray(row) && row.length === stage.cols);
  if (!rectangular) error('INVALID_TILE_GRID', 'Tile rows must match the stage dimensions.', 'tiles');

  const seenTiles = new Set<TileType>();
  let validTiles = rectangular;
  if (rectangular) {
    for (const [y, row] of stage.tiles.entries()) {
      for (const [x, tile] of row.entries()) {
        if (TILE_TYPES.has(tile)) seenTiles.add(tile);
        else {
          validTiles = false;
          error('INVALID_TILE', 'Unknown tile type.', `tiles[${y}][${x}]`, { x, y });
        }
      }
    }
    if (!seenTiles.has('spawn')) error('MISSING_SPAWN', 'Add at least one spawn tile.', 'tiles');
    if (!seenTiles.has('goal')) error('MISSING_GOAL', 'Add at least one goal tile.', 'tiles');
  }

  if (!isNonNegativeNumber(stage.initialCost)) error('INVALID_INITIAL_COST', 'Initial cost must be zero or higher.', 'initialCost');
  if (!isNonNegativeNumber(stage.maxCost) || stage.maxCost < stage.initialCost) {
    error('INVALID_MAX_COST', 'Maximum cost must be at least the initial cost.', 'maxCost');
  }
  if (!isPositiveNumber(stage.initialLife)) error('INVALID_INITIAL_LIFE', 'Initial life must be positive.', 'initialLife');
  if (stage.costRegenPerSec !== undefined && !isPositiveNumber(stage.costRegenPerSec)) {
    error('INVALID_COST_REGEN', 'Cost regeneration must be positive.', 'costRegenPerSec');
  }
  for (const key of ['deploymentLimit', 'initialCrateStock', 'crateCost'] as const) {
    if (stage[key] !== undefined && !isQuantity(stage[key])) {
      error('INVALID_BATTLE_SETTING', 'Battle setting must be a non-negative integer.', key);
    }
  }
  if (stage.useDynamicPathfinding !== undefined && typeof stage.useDynamicPathfinding !== 'boolean') {
    error('INVALID_BATTLE_SETTING', 'Dynamic pathfinding must be true or false.', 'useDynamicPathfinding');
  }

  const inBounds = (point: unknown): point is GridPos => isObject(point) &&
    isQuantity(point.x) && point.x < stage.cols && isQuantity(point.y) && point.y < stage.rows;
  const tileAt = ({ x, y }: GridPos): TileType | undefined => rectangular ? stage.tiles[y][x] : undefined;
  if (stage.terrainTraits !== undefined && !Array.isArray(stage.terrainTraits)) {
    error('INVALID_TERRAIN_TRAITS', 'Terrain traits must be an array.', 'terrainTraits');
  }
  for (const [index, trait] of (Array.isArray(stage.terrainTraits) ? stage.terrainTraits : []).entries()) {
    const path = `terrainTraits[${index}]`;
    if (!inBounds(trait)) {
      error('TERRAIN_TRAIT_OUT_OF_BOUNDS', 'Terrain trait must be within the map.', path);
      continue;
    }
    if (!TERRAIN_TRAITS.has(trait.trait)) {
      error('INVALID_TERRAIN_TRAIT', 'Unknown terrain trait.', path, { x: trait.x, y: trait.y });
    }
    const tile = tileAt(trait);
    if (tile === 'wall' || tile === 'pit') {
      issues.push({ severity: 'warning', code: 'TERRAIN_TRAIT_ON_OBSTACLE', message: 'Terrain trait is on a wall or pit.',
        path, coords: { x: trait.x, y: trait.y } });
    }
  }

  const deviceCells = new Set<string>();
  const blocked = new Set<string>();
  if (stage.initialDevices !== undefined && !Array.isArray(stage.initialDevices)) {
    error('INVALID_DEVICES', 'Initial devices must be an array.', 'initialDevices');
  }
  for (const [index, device] of (Array.isArray(stage.initialDevices) ? stage.initialDevices : []).entries()) {
    const path = `initialDevices[${index}]`;
    if (!isObject(device) || !DEVICE_TYPES.has(device.type) || !isNonEmptyString(device.id) ||
        typeof device.name !== 'string' || typeof device.description !== 'string') {
      error('INVALID_DEVICE', 'Device must have a valid ID, type, name and description.', path);
      continue;
    }
    const coords = { x: device.gridX, y: device.gridY };
    if (!inBounds(coords)) {
      error('DEVICE_OUT_OF_BOUNDS', 'Device must be within the map.', path);
      continue;
    }
    const key = gridKey(coords.x, coords.y);
    if (deviceCells.has(key)) error('DUPLICATE_DEVICE_COORDS', 'Only one device can occupy a tile.', path, coords);
    deviceCells.add(key);
    const tile = tileAt(coords);
    if (tile === 'spawn' || tile === 'goal' || tile === 'pit') {
      error('DEVICE_ON_INVALID_TILE', 'Devices cannot occupy spawn, goal or pit tiles.', path, coords);
    }
    if (device.type === 'preset_crate') blocked.add(key);
    for (const field of ['triggerCost', 'radius', 'power', 'cooldown'] as const) {
      if (device[field] !== undefined && !isNonNegativeNumber(device[field])) {
        error('INVALID_DEVICE_SETTING', 'Device setting must be a non-negative number.', `${path}.${field}`);
      }
    }
  }

  const routeIds = new Set<string>();
  if (!Array.isArray(stage.routes) || stage.routes.length === 0) {
    error('MISSING_ROUTES', 'Add at least one enemy route.', 'routes');
  }
  for (const [index, route] of (Array.isArray(stage.routes) ? stage.routes : []).entries()) {
    const path = `routes[${index}]`;
    if (!isObject(route) || !isNonEmptyString(route.id) || typeof route.label !== 'string' || typeof route.isAirRoute !== 'boolean') {
      error('INVALID_ROUTE', 'Route must have a valid ID, label and route type.', path);
      continue;
    }
    if (routeIds.has(route.id)) error('DUPLICATE_ROUTE_ID', 'Route IDs must be unique.', `${path}.id`);
    routeIds.add(route.id);
    if (!Array.isArray(route.waypoints) || route.waypoints.length < 2 || ![...route.waypoints].every(inBounds)) {
      error('INVALID_WAYPOINTS', 'Route must contain at least two waypoints within the map.', `${path}.waypoints`);
      continue;
    }
    if (route.checkpoints !== undefined && (!Array.isArray(route.checkpoints) || ![...route.checkpoints].every(inBounds))) {
      error('INVALID_CHECKPOINTS', 'Route checkpoints must be within the map.', `${path}.checkpoints`);
      continue;
    }
    if (route.isAirRoute || !validSize || !validTiles) continue;
    const start = route.waypoints[0];
    const checkpoints = resolveRouteCheckpoints(route);
    const resolved = isGroundTilePassable(stage.tiles, start.x, start.y, blocked)
      ? computeCheckpointPath(stage.tiles, checkpoints, blocked) : null;
    if (!resolved || computeRemainingRouteDistance(resolved[0].x, resolved[0].y, resolved, 1) === 0) {
      error('ROUTE_BLOCKED', 'Ground route has no walkable path through its checkpoints.', path, start);
    }
  }

  const routeMap = new Map<string, EnemyRoute>();
  for (const route of Array.isArray(stage.routes) ? stage.routes : []) {
    if (isObject(route) && isNonEmptyString(route.id) && Array.isArray(route.waypoints) &&
        (route.checkpoints === undefined || Array.isArray(route.checkpoints))) {
      routeMap.set(route.id, route as unknown as EnemyRoute);
    }
  }

  function validateSpawns(value: SpawnWaveItem[], path: string, allowEmpty = false): void {
    if (!Array.isArray(value) || (!allowEmpty && value.length === 0)) {
      error('MISSING_SPAWNS', 'Provide an array of enemy spawns.', path);
      return;
    }
    for (const [index, spawn] of value.entries()) {
      const spawnPath = `${path}[${index}]`;
      if (!isObject(spawn) || !isNonEmptyString(spawn.id) || !isQuantity(spawn.count) || spawn.count < 1 ||
          !isPositiveNumber(spawn.interval) || !isNonNegativeNumber(spawn.startTime)) {
        error('INVALID_SPAWN', 'Spawn must have an ID, positive count and interval, and a non-negative start time.', spawnPath);
        continue;
      }
      if (!routeIds.has(spawn.routeId)) error('UNKNOWN_SPAWN_ROUTE', 'Spawn references an unknown route.', `${spawnPath}.routeId`);
      if (!isNonEmptyString(spawn.enemyId) || (knownEnemyIds && !knownEnemyIds.has(spawn.enemyId))) {
        error('UNKNOWN_SPAWN_ENEMY', 'Spawn references an unknown enemy.', `${spawnPath}.enemyId`);
      }
      if (spawn.waypointWaitSec !== undefined) {
        const waits = spawn.waypointWaitSec;
        const route = routeMap.get(spawn.routeId);
        const interiorCount = route ? Math.max(0, resolveRouteCheckpoints(route).length - 2) : 0;
        if (!isObject(waits)) {
          error('INVALID_SPAWN_WAYPOINT_WAIT', 'Waypoint waits must be an object.', `${spawnPath}.waypointWaitSec`);
        } else {
          for (const [key, waitSec] of Object.entries(waits)) {
            const index = Number(key);
            if (!/^[1-9]\d*$/.test(key) || !Number.isSafeInteger(index) || index > interiorCount || !isNonNegativeNumber(waitSec)) {
              error('INVALID_SPAWN_WAYPOINT_WAIT', 'Waypoint waits need an interior waypoint index and a finite non-negative duration.', `${spawnPath}.waypointWaitSec`);
            }
          }
        }
      }
    }
  }
  validateSpawns(stage.spawns, 'spawns');

  const firstReward = stage.firstClearRewards;
  if (firstReward !== undefined && (!isObject(firstReward) || !isQuantity(firstReward.tokens) ||
      (firstReward.unlockTickets !== undefined && !isQuantity(firstReward.unlockTickets)) ||
      (firstReward.unlocksOperatorId !== undefined && !isNonEmptyString(firstReward.unlocksOperatorId)) ||
      (firstReward.materials !== undefined && (!isObject(firstReward.materials) ||
        !Object.values(firstReward.materials).every(isQuantity))))) {
    error('INVALID_FIRST_CLEAR_REWARD', 'First-clear rewards must contain valid quantities and operator IDs.', 'firstClearRewards');
  }
  const repeatReward = stage.repeatRewards;
  if (repeatReward !== undefined) {
    if (!isObject(repeatReward) || !isQuantity(repeatReward.tokens) || !Array.isArray(repeatReward.drops)) {
      error('INVALID_REPEAT_REWARD', 'Repeat rewards must include a token quantity and a drop list.', 'repeatRewards');
    } else {
      for (const [index, drop] of repeatReward.drops.entries()) {
        if (!isObject(drop) || !isNonEmptyString(drop.materialId) || !isNonNegativeNumber(drop.chance) || drop.chance > 1 ||
            !isQuantity(drop.minCount) || !isQuantity(drop.maxCount) || drop.maxCount < drop.minCount) {
          error('INVALID_MATERIAL_DROP', 'Drop needs a material ID, a chance from 0 to 1 and valid quantities.',
            `repeatRewards.drops[${index}]`);
        }
      }
    }
  }

  const challenge = stage.challengeRule;
  if (challenge !== undefined) {
    if (!isObject(challenge) || !isNonEmptyString(challenge.title) || typeof challenge.description !== 'string') {
      error('INVALID_CHALLENGE', 'Challenge must have a title and description.', 'challengeRule');
    } else {
      for (const key of ['costRegenMultiplier', 'enemyHpMultiplier', 'enemyAtkMultiplier',
        'enemyDefMultiplier', 'enemyMoveSpeedMultiplier', 'enemySkillCooldownMultiplier'] as const) {
        if (challenge[key] !== undefined && !isPositiveNumber(challenge[key])) {
          error('INVALID_CHALLENGE_SETTING', 'Challenge multiplier must be positive.', `challengeRule.${key}`);
        }
      }
      if (challenge.deploymentLimitOverride !== undefined && !isQuantity(challenge.deploymentLimitOverride)) {
        error('INVALID_CHALLENGE_SETTING', 'Deployment limit must be a non-negative integer.', 'challengeRule.deploymentLimitOverride');
      }
      if (challenge.banRoles !== undefined && (!Array.isArray(challenge.banRoles) ||
          !challenge.banRoles.every((role) => typeof role === 'string' && OPERATOR_ROLES.has(role as OperatorRole)))) {
        error('INVALID_CHALLENGE_SETTING', 'Challenge banned roles must be valid operator roles.', 'challengeRule.banRoles');
      }
      if (challenge.extraSpawns !== undefined) validateSpawns(challenge.extraSpawns, 'challengeRule.extraSpawns', true);
    }
  }

  const annihilation = stage.annihilationRule;
  if (stage.stageKind === 'endless' && annihilation === undefined) {
    error('MISSING_ANNIHILATION_RULE', 'Endless stages must define an annihilation rule.', 'annihilationRule');
  }
  if (annihilation !== undefined) {
    if (!isObject(annihilation)) {
      error('INVALID_ANNIHILATION_RULE', 'Annihilation rule must be an object.', 'annihilationRule');
    } else {
      if (annihilation.mode !== 'multi_wave' && annihilation.mode !== 'endless') {
        error('INVALID_ANNIHILATION_RULE', 'Annihilation mode must be multi_wave or endless.', 'annihilationRule.mode');
      }
      if (!isNonNegativeNumber(annihilation.wavePrepIntervalSec)) {
        error('INVALID_ANNIHILATION_RULE', 'Wave prep interval must be non-negative.', 'annihilationRule.wavePrepIntervalSec');
      }
      if (!Array.isArray(annihilation.waveTemplates) || annihilation.waveTemplates.length === 0) {
        error('INVALID_ANNIHILATION_WAVES', 'Annihilation rule needs at least one wave template.', 'annihilationRule.waveTemplates');
      } else {
        for (const [index, template] of annihilation.waveTemplates.entries()) {
          const path = `annihilationRule.waveTemplates[${index}]`;
          if (!isObject(template) || !isNonEmptyString(template.waveLabel) ||
              !Array.isArray(template.entries) || template.entries.length === 0) {
            error('INVALID_ANNIHILATION_WAVE', 'Wave template needs a label and at least one entry.', path);
            continue;
          }
          if (template.bossEnemyId !== undefined &&
              (!isNonEmptyString(template.bossEnemyId) || (knownEnemyIds && !knownEnemyIds.has(template.bossEnemyId)))) {
            error('UNKNOWN_ANNIHILATION_ENEMY', 'Boss wave references an unknown enemy.', `${path}.bossEnemyId`);
          }
          if (template.bossRouteId !== undefined && !routeIds.has(template.bossRouteId)) {
            error('UNKNOWN_ANNIHILATION_ROUTE', 'Boss wave references an unknown route.', `${path}.bossRouteId`);
          }
          for (const [entryIndex, entry] of template.entries.entries()) {
            const entryPath = `${path}.entries[${entryIndex}]`;
            if (!isObject(entry) || !isNonNegativeNumber(entry.delaySec) ||
                !isQuantity(entry.count) || entry.count < 1 || !isPositiveNumber(entry.interval)) {
              error('INVALID_ANNIHILATION_WAVE', 'Wave entry needs a valid delay, count and interval.', entryPath);
              continue;
            }
            if (!isNonEmptyString(entry.enemyId) || (knownEnemyIds && !knownEnemyIds.has(entry.enemyId))) {
              error('UNKNOWN_ANNIHILATION_ENEMY', 'Wave entry references an unknown enemy.', `${entryPath}.enemyId`);
            }
            if (!routeIds.has(entry.routeId)) {
              error('UNKNOWN_ANNIHILATION_ROUTE', 'Wave entry references an unknown route.', `${entryPath}.routeId`);
            }
          }
        }
      }
      if (!Array.isArray(annihilation.killRewardTiers) || annihilation.killRewardTiers.length === 0) {
        error('INVALID_ANNIHILATION_TIERS', 'Annihilation rule needs at least one reward tier.', 'annihilationRule.killRewardTiers');
      } else {
        let previousMinKills = 0;
        for (const [index, tier] of annihilation.killRewardTiers.entries()) {
          const path = `annihilationRule.killRewardTiers[${index}]`;
          if (!isObject(tier) || !isQuantity(tier.minKills) || tier.minKills <= 0 ||
              tier.minKills <= previousMinKills || !isQuantity(tier.tokens) || typeof tier.label !== 'string') {
            error('INVALID_ANNIHILATION_TIER', 'Reward tiers need strictly ascending positive kill counts and token values.', path);
            continue;
          }
          previousMinKills = tier.minKills;
          if (tier.materials !== undefined) {
            if (!isObject(tier.materials)) {
              error('INVALID_ANNIHILATION_TIER', 'Reward tier materials must be an object.', `${path}.materials`);
            } else {
              for (const materialId of Object.keys(tier.materials)) {
                if (!MATERIAL_MAP.has(materialId)) {
                  error('UNKNOWN_ANNIHILATION_MATERIAL', 'Reward tier references an unknown material.', `${path}.materials.${materialId}`);
                }
              }
            }
          }
        }
      }
      if (annihilation.mode === 'multi_wave' && (!isQuantity(annihilation.maxWaves) || (annihilation.maxWaves ?? 0) < 1)) {
        error('INVALID_ANNIHILATION_MAX_WAVES', 'Multi-wave annihilation needs at least one max wave.', 'annihilationRule.maxWaves');
      }
    }
  }
  return { valid: issues.every(({ severity }) => severity !== 'error'), issues };
}

export function normalizeStageWaypointWaits(stage: StageDef): StageDef {
  const normalizeSpawn = (spawn: SpawnWaveItem): SpawnWaveItem => {
    if (!isObject(spawn) || !isObject(spawn.waypointWaitSec)) return spawn;
    const entries = Object.entries(spawn.waypointWaitSec).filter(([, waitSec]) => waitSec > 0);
    if (entries.length === 0) {
      const { waypointWaitSec: _waits, ...rest } = spawn;
      return rest;
    }
    return { ...spawn, waypointWaitSec: Object.fromEntries(entries) };
  };
  if (!isObject(stage) || !Array.isArray(stage.spawns)) return stage;
  const spawns = stage.spawns.map(normalizeSpawn);
  const extraSpawns = Array.isArray(stage.challengeRule?.extraSpawns)
    ? stage.challengeRule.extraSpawns.map(normalizeSpawn)
    : undefined;
  return {
    ...stage,
    spawns,
    ...(stage.challengeRule && extraSpawns
      ? { challengeRule: { ...stage.challengeRule, extraSpawns } }
      : {}),
  };
}

export function exportStageJson(stage: StageDef): string {
  return JSON.stringify(normalizeStageWaypointWaits(stage), null, 2);
}

export function importStageJson(jsonText: string, knownEnemyIds?: ReadonlySet<string>): {
  ok: true; stage: StageDef; validation: StageValidationResult;
} | { ok: false; issues: StageValidationIssue[] } {
  let stage: StageDef;
  try {
    stage = JSON.parse(jsonText);
  } catch {
    return { ok: false, issues: [{ severity: 'error', code: 'INVALID_JSON', message: 'Stage data must be valid JSON.' }] };
  }
  const validation = validateStageDef(stage, knownEnemyIds);
  if (!validation.valid) {
    return { ok: false, issues: validation.issues };
  }
  const normalized = normalizeStageWaypointWaits(stage);
  return { ok: true, stage: normalized, validation };
}

export function applyChallengeModifier(stage: StageDef): StageDef {
  const snapshot = structuredClone(stage);
  const rule = snapshot.challengeRule;
  if (!rule) return snapshot;

  const enemyMultipliers = [
    ['HP', rule.enemyHpMultiplier], ['ATK', rule.enemyAtkMultiplier],
    ['DEF', rule.enemyDefMultiplier], ['movement speed', rule.enemyMoveSpeedMultiplier],
    ['Skill CD', rule.enemySkillCooldownMultiplier],
  ].flatMap(([label, value]) => value === undefined ? [] : [`${label} ×${value}`]);
  const enemyNote = enemyMultipliers.length ? `Enemy stat modifiers: ${enemyMultipliers.join(', ')}.` : '';
  return {
    ...snapshot,
    stageKind: 'challenge',
    code: `${stage.code}-CM`,
    name: `${stage.name} (Challenge)`,
    description: [snapshot.description, rule.description, enemyNote].filter(Boolean).join('\n'),
    costRegenPerSec: getStageCostRegen(snapshot) * (rule.costRegenMultiplier ?? 1),
    deploymentLimit: rule.deploymentLimitOverride ?? snapshot.deploymentLimit,
    spawns: [...snapshot.spawns, ...(rule.extraSpawns ?? [])],
  };
}
