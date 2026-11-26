export type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

export interface GridPos {
  x: number;
  y: number;
}

/** Relative offset when facing RIGHT (dx = forward, dy = down) */
export interface OffsetPos {
  dx: number;
  dy: number;
}

export type OperatorRole = 'vanguard' | 'medic' | 'sniper' | 'guard' | 'defender' | 'caster';

export type DeployTerrain = 'ground' | 'high' | 'all';

export type DamageType = 'physical' | 'arts' | 'heal';

export type SpRecoveryType = 'auto' | 'attack' | 'hit';

export type SkillTriggerType = 'manual' | 'auto' | 'passive';

export interface SkillEffects {
  /** Instant DP gain upon activation */
  instantCostGain?: number;
  /** Attack multiplier while active (e.g., 1.25 = +25% ATK) */
  atkMultiplier?: number;
  /** Attack speed bonus percentage while active (e.g., 80 = +80 ASPD) */
  aspdBonus?: number;
  /** Max simultaneous targets while active (e.g., medic healing 2 allies) */
  maxTargets?: number;
}

export interface SkillDef {
  id: string;
  name: string;
  description: string;
  accentColor: string;
  spType: SpRecoveryType;
  triggerType: SkillTriggerType;
  initSp: number;
  maxSp: number;
  /** Duration in seconds; 0 means instant trigger */
  duration: number;
  effects: SkillEffects;
}

export interface CharacterVisualDef {
  /** Sweet-style theme colors for placeholder vector chibi & UI */
  primaryColor: string;
  secondaryColor: string;
  outlineColor: string;
  cheekColor: string;
  motif: 'croissant' | 'strawberry' | 'macaron' | 'gingerbread' | 'truffle' | 'marshmallow';
  /** Reserved for future AI-generated portrait & spritesheet replacement */
  portraitUrl?: string;
  spriteUrl?: string;
}

export interface OperatorDef {
  id: string;
  name: string;
  codename: string;
  title: string;
  role: OperatorRole;
  deployType: DeployTerrain;
  cost: number;
  redeployTime: number;
  blockCount: number;
  maxHp: number;
  atk: number;
  def: number;
  res: number;
  attackInterval: number;
  damageType: DamageType;
  canTargetAir: boolean;
  prioritizeAir?: boolean;
  range: OffsetPos[];
  /** Multi-skill slot architecture: supports 1..N equipped skills natively */
  skills: SkillDef[];
  visual: CharacterVisualDef;
}

export interface EnemyDef {
  id: string;
  name: string;
  description: string;
  isFlying: boolean;
  maxHp: number;
  atk: number;
  def: number;
  res: number;
  moveSpeed: number; // tiles per second
  attackInterval: number;
  attackRange: number; // 0 = melee (only attacks blocker), >0 = ranged radius in tiles
  damageType: 'physical' | 'arts';
  canAttackHighGround: boolean;
  lifePointCost: number;
  visual: CharacterVisualDef;
}

export type TileType = 'ground' | 'high' | 'wall' | 'spawn' | 'goal';

export interface SpawnWaveItem {
  id: string;
  enemyId: string;
  routeId: string;
  startTime: number; // seconds from wave/stage start
  count: number;
  interval: number; // seconds between spawns
}

export interface EnemyRoute {
  id: string;
  label: string;
  isAirRoute: boolean;
  waypoints: GridPos[];
}

export interface StageDef {
  id: string;
  code: string;
  name: string;
  subtitle: string;
  description: string;
  cols: number;
  rows: number;
  initialCost: number;
  maxCost: number;
  costRegenPerSec: number;
  initialLife: number;
  /** Row-major grid of TileType strings */
  tiles: TileType[][];
  routes: EnemyRoute[];
  spawns: SpawnWaveItem[];
}
