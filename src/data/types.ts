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

export type OperatorRole =
  | 'vanguard'
  | 'medic'
  | 'sniper'
  | 'guard'
  | 'defender'
  | 'caster'
  | 'supporter';

export type DeployTerrain = 'ground' | 'high' | 'all';

export type DamageType = 'physical' | 'arts' | 'heal';

export type SpRecoveryType = 'auto' | 'attack' | 'hit';

export type SkillTriggerType = 'manual' | 'auto' | 'passive';

export type OperatorTargetPriority =
  | 'default'
  | 'air'
  | 'lowestDef'
  | 'highestWeight'
  | 'unblocked';

export interface BuffEffect {
  /** Multiplier on movement speed (e.g. 0.55 = 45% slow) */
  moveSpeedMultiplier?: number;
  /** Stun disables movement, attacks, and blocking */
  stun?: boolean;
  /** Camouflage makes deployed operator immune to enemy ranged lock-on (splash still hits) */
  camouflage?: boolean;
  /** Untargetable units cannot be acquired as primary target */
  untargetable?: boolean;
  /** Invulnerable operators cannot be targeted or damaged by enemy attacks */
  invulnerable?: boolean;
  /** Grants stealth reveal across attack range while active */
  reveal?: boolean;
  /** Additive taunt level shift fed into StatPipeline */
  tauntLevelFlat?: number;
  atkMultiplier?: number;
  defMultiplier?: number;
  aspdBonus?: number;
  /** Optional flat or percentage stat bonuses forwarded to StatPipeline */
  atkFlat?: number;
  defFlat?: number;
  maxHpFlat?: number;
  blockCountBonus?: number;
  /** Damage over time per second (applied every 0.5s) */
  dotPerSec?: number;
  /** Heal over time per second (applied every 0.5s) */
  hotPerSec?: number;
}

export interface BuffDef {
  id: string;
  label: string;
  duration: number;
  color: string;
  effects: BuffEffect;
}

export interface SkillEffects {
  /** Instant DP gain upon activation */
  instantCostGain?: number;
  /** Attack multiplier while active (e.g., 1.25 = +25% ATK) */
  atkMultiplier?: number;
  /** Defense multiplier while active */
  defMultiplier?: number;
  /** Attack speed bonus percentage while active (e.g., 80 = +80 ASPD) */
  aspdBonus?: number;
  /** Max simultaneous targets while active (e.g., medic healing 2 allies) */
  maxTargets?: number;
  /** Splash damage radius in tiles */
  aoeSplashRadius?: number;
  /** Buff applied to targets hit while skill is active */
  onHitBuff?: BuffDef;
  /** Buff applied to self upon activation */
  selfBuff?: BuffDef;
}

export interface SkillDef {
  id: string;
  name: string;
  description: string;
  accentColor: string;
  /** Lazy-load identifier or URL for 1:1 square skill icon */
  iconId?: string;
  iconUrl?: string;
  spType: SpRecoveryType;
  triggerType: SkillTriggerType;
  initSp: number;
  maxSp: number;
  /** Duration in seconds; 0 means instant trigger */
  duration: number;
  /** Immediately resets basic attack windup/cooldown upon skill activation (Module A §1) */
  resetAttackCooldown?: boolean;
  effects: SkillEffects;
}

export type PortraitStageKey = 'e1' | 'e2';

export interface OperatorSkinDef {
  id: string;
  name: string;
  /** Lazy-load portrait ID or direct URL for this skin */
  portraitId?: string;
  portraitUrl?: string;
  /** Optional rig skin override ID */
  rigId?: string;
}

export type VoiceLanguage = 'zh' | 'ja';

export interface VoiceLineDef {
  text: string;
  textJa?: string;
  /** Optional audio file URL; when omitted, slot stays reserved silently */
  audioUrl?: string;
  /** Optional bilingual audio URL map (zh / ja) */
  audioUrls?: Partial<Record<VoiceLanguage, string>>;
}

export interface CharacterVisualDef {
  /** Sweet-style theme colors for placeholder vector chibi & UI */
  primaryColor: string;
  secondaryColor: string;
  outlineColor: string;
  cheekColor: string;
  motif:
    | 'croissant'
    | 'strawberry'
    | 'macaron'
    | 'pudding'
    | 'blueberry'
    | 'mint'
    | 'gingerbread'
    | 'truffle'
    | 'marshmallow'
    | 'knight'
    | 'boss';
  /** Lightweight square avatar thumbnail (<=128x128) including hair/headgear */
  avatarUrl?: string;
  /** Lazy-load identifier for default/E1 standing portrait */
  portraitId?: string;
  /** Optional E2 promotion standing portrait identifier */
  portraitE2Id?: string;
  /** Optional alternative skins */
  skins?: OperatorSkinDef[];
  /** Lazy-load identifier for 2D skeletal rig bundle (resolved via AssetLifecycleManager) */
  rigId?: string;
  /** Reserved for future external URL override */
  portraitUrl?: string;
  spriteUrl?: string;
}

export type VoiceLineSlot =
  | 'deploy'
  | 'select'
  | 'skill1'
  | 'skill2'
  | 'victory'
  | 'homeTap'
  | 'homeTap2'
  | 'homeTap3';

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
  /** Base attack windup duration in seconds at 100 ASPD (Module A §1) */
  attackWindup?: number;
  /** Projectile speed in tiles/sec for ranged/heal operators (Module A §1) */
  projectileSpeed?: number;
  damageType: DamageType;
  canTargetAir: boolean;
  prioritizeAir?: boolean;
  /** Configurable operator target selection preference (Module A §3) */
  targetPriority?: OperatorTargetPriority;
  /** Base taunt level (0 default, +1 defenders, -1 low-aggro units) */
  tauntLevel?: number;
  /** Passively reveals isStealth enemies within this operator's attack tiles */
  revealsStealth?: boolean;
  /** Optional base splash radius for AOE casters/snipers */
  splashRadius?: number;
  /** Optional base buff applied on every hit */
  onHitBuff?: BuffDef;
  range: OffsetPos[];
  /** Multi-skill slot architecture: supports 1..N equipped skills natively */
  skills: SkillDef[];
  /** Reserved VO slots for deploy / select / skills / victory / homeTap (Module F) */
  voiceLines?: Partial<Record<VoiceLineSlot, VoiceLineDef>>;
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
  /** Base attack windup duration in seconds at 100 ASPD */
  attackWindup?: number;
  attackRange: number; // 0 = melee (only attacks blocker), >0 = ranged radius in tiles
  /** Projectile flight speed in tiles/sec when attackRange > 0 */
  projectileSpeed?: number;
  damageType: 'physical' | 'arts';
  canAttackHighGround: boolean;
  lifePointCost: number;
  /** Optional physical weight (0..7) & taunt level (Module A) */
  weight?: number;
  tauntLevel?: number;
  /** Stealth enemies cannot be locked onto unless blocked or inside a reveal zone */
  isStealth?: boolean;
  /** Enemies with this flag ignore blockers and prioritize high-ground targets when ranged */
  ignoreBlockRangedTarget?: boolean;
  untargetable?: boolean;
  /** Optional buff applied to attacked operators (e.g. stun) */
  onHitBuff?: BuffDef;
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
  /** Optional max simultaneous deployed units counting toward limit (defaults to 8) */
  deploymentLimit?: number;
  /** Row-major grid of TileType strings */
  tiles: TileType[][];
  routes: EnemyRoute[];
  spawns: SpawnWaveItem[];
}
