import type {
  BattlefieldDeviceDef,
  BattlefieldDeviceType,
  BuffDef,
  DamageType,
  Direction,
  DisplacementKind,
  DisplacementSpec,
  ElementalBuildupSpec,
  ElementalInjuryType,
  EnemyActiveSkillKind,
  EnemyDef,
  EnemyRoute,
  GridPos,
  OffsetPos,
  OperatorDef,
  SkillDef,
  StageDef,
} from '../data/types';
import type { BattleHookListener } from './HookBus';
import type {
  ComputedStatDetail,
  EnemyComputedStats,
  OperatorComputedStats,
  StatModifier,
} from './StatPipeline';

/**
 * Optional runtime override for roguelike recruitment, temporary promotions,
 * or trial stages without mutating player's persistent save data (Module D §2).
 */
export interface OperatorRentalOverride {
  level?: number;
  elite?: 0 | 1 | 2;
  maxHpBonus?: number;
  atkBonus?: number;
  defBonus?: number;
  redeployTimePct?: number;
  /** Optional skill unlock / override count */
  unlockedSkillSlots?: number;
  /** Optional active module tier & branch id forwarded to BattleEngine */
  moduleLevel?: number;
  moduleId?: string;
}

/**
 * Standardized battle squad snapshot consumed by BattleEngine (Module D §2).
 */
export interface BattleSquadMember {
  operatorId: string;
  overrides?: OperatorRentalOverride;
  modifiers?: StatModifier[];
  /** Equipped skill definitions in deployment order, with progression already applied. */
  equippedSkills?: SkillDef[];
  /** Effective attack/heal range resolved for the squad member's elite tier. */
  range?: OffsetPos[];
  /** Progression badges keyed by skill ID, independent of equipped slot order. */
  skillRanks?: Readonly<Record<string, { level: number; mastery: number }>>;
  /** Whether deploying this unit counts toward global deploymentLimit (false reserved for summons) */
  countsTowardDeployLimit?: boolean;
}

export interface BattleEngineOptions {
  /** Global external modifiers (roguelike relics, team talents, challenge affixes) */
  externalModifiers?: StatModifier[];
  /** Optional stage-level modifiers (e.g. redeploy +50% / cost tweaks) */
  stageModifiers?: StatModifier[];
  /** External HookBus listeners (Module A-7 / Module D) */
  externalHooks?: BattleHookListener[];
  /** Optional deployment limit override */
  deploymentLimit?: number;
  /** Optional RNG override for deterministic dodge/random checks in tests */
  rng?: () => number;
}

export interface SkillInstance {
  def: SkillDef;
  sp: number;
  charges: number;
  maxCharges: number;
  chainCooldownRemaining?: number;
  isActive: boolean;
  activeRemaining: number;
  costProgress?: number;
}

export interface ElementalGaugeState {
  type: ElementalInjuryType;
  buildup: number;
  threshold: number;
  decayDelayRemaining: number;
  burstRemaining: number;
  burstDuration: number;
}

export interface BuffInstance extends BuffDef {
  remaining: number;
  tickTimer: number;
  shieldRemaining?: number;
  sourceOperatorId?: string;
  sourceOperatorDefId?: string;
}

export type AttackState = 'idle' | 'windup';

export type ProjectileKind = 'operator_attack' | 'operator_heal' | 'enemy_attack' | 'device_attack';

export interface ProjectileEntity {
  id: string;
  kind: ProjectileKind;
  sourceInstanceId: string;
  targetInstanceId: string;
  /** Current physical coordinates in tile units */
  x: number;
  y: number;
  startX: number;
  startY: number;
  /** Last tracked target coordinates in tile units */
  targetX: number;
  targetY: number;
  /** Physical flight speed in tiles/sec */
  speed: number;
  damage: number;
  damageType: DamageType;
  color: string;
  isCrit?: boolean;
  splashRadius?: number;
  canTargetAir?: boolean;
  sourceSkillId?: string;
  sourceEnemyDefId?: string;
  defPenFlat?: number;
  defPenPct?: number;
  resPenFlat?: number;
  resPenPct?: number;
  onHitBuffs?: BuffDef[];
  onHitElemental?: ElementalBuildupSpec[];
  onHitDisplacements?: DisplacementSpec[];
  isSecondaryTarget?: boolean;
}

export interface OperatorInstance {
  instanceId: string;
  def: OperatorDef;
  gridX: number;
  gridY: number;
  direction: Direction;
  deployOrder: number;
  countsTowardDeployLimit: boolean;
  hp: number;
  maxHp: number;
  baseShield: number;
  shield: number;
  maxShield: number;
  attackCooldown: number;
  attackState: AttackState;
  windupRemaining: number;
  windupDuration: number;
  windupTargetIds: string[];
  windupSkillId?: string;
  /** Real-time 3-stage StatPipeline output + source breakdown */
  computedStats: OperatorComputedStats;
  /** Multi-skill instances supported natively */
  skills: SkillInstance[];
  buffs: BuffInstance[];
  blockedEnemyIds: string[];
  /** Whether enemy ranged attacks are currently blocked from locking onto this operator */
  isCamouflaged: boolean;
  isStunned: boolean;
  isFrozen: boolean;
  isBound: boolean;
  isSleeping: boolean;
  isLevitated: boolean;
  elementalGauges: Partial<Record<ElementalInjuryType, ElementalGaugeState>>;
  lastTargetX?: number | null;
  hitFlashTimer: number;
  attackAnimTimer: number;
  spawnAnimTimer: number;
}

export interface EnemySkillRuntime {
  /** 对应 EnemyDef.activeSkills[i].id */
  id: string;
  /** 距离下一次施放的剩余冷却（秒） */
  cooldown: number;
  /** 前摇剩余时间（秒）；> 0 表示正在预警，敌人会停下 */
  windupRemaining: number;
  /** 已经施放次数，用于表现与调试 */
  castCount: number;
  /** 已经触发过的血线阈值（避免重复触发） */
  triggered: number[];
  /** 前摇开始时锁定的落点（轰炸用），保证预警圈与爆炸点一致 */
  points: GridPos[];
}

export interface EnemyInstance {
  instanceId: string;
  def: EnemyDef;
  routeId: string;
  waypoints: GridPos[];
  nextWaypointIndex: number;
  /** Continuous tile coordinates (e.g. 2.5, 2.0 means center of tile (2,2)) */
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  baseShield: number;
  shield: number;
  maxShield: number;
  attackCooldown: number;
  attackState: AttackState;
  windupRemaining: number;
  windupDuration: number;
  windupTargetId: string | null;
  windupIsRanged: boolean;
  computedStats: EnemyComputedStats;
  blockedByOperatorId: string | null;
  /** True when enemy is not stealth, is blocked, or is uncovered by a stealth-reveal aura */
  isRevealed: boolean;
  isAttackingRanged: boolean;
  attackPauseTimer: number;
  /** Post-skill forward rush remaining duration (skips ranged pauses and optionally boosts speed). */
  postCastRushRemaining: number;
  postCastRushSpeedMultiplier: number;
  facingLeft: boolean;
  hitFlashTimer: number;
  attackAnimTimer: number;
  remainingDistance: number;
  isStunned: boolean;
  isFrozen: boolean;
  isBound: boolean;
  isSleeping: boolean;
  isLevitated: boolean;
  elementalGauges: Partial<Record<ElementalInjuryType, ElementalGaugeState>>;
  /** Forced push/pull physics velocity & remaining travel budget (tiles/sec, tiles, sec) */
  displacementVx: number;
  displacementVy: number;
  displacementDistanceRemaining: number;
  displacementRemaining: number;
  /** Dynamic remaining checkpoints along ground pathfinding route */
  remainingCheckpoints: GridPos[];
  remainingCheckpointWaits: number[];
  waypointWaitRemaining: number;
  waveIndex?: number;
  waveModifiers?: StatModifier[];
  buffs: BuffInstance[];
  /** 主动技能运行时状态（与 EnemyDef.activeSkills 一一对应） */
  skillStates: EnemySkillRuntime[];
  /** 领域光环的刷新节拍，避免每个 tick 都重刷 buff */
  auraTimer: number;
  /** 该敌人的领域光环此刻是否在生效（由护盾维持的光环会随破盾翻转） */
  auraActive: boolean;
}

export interface CrateInstance {
  id: string;
  gridX: number;
  gridY: number;
  source: 'player' | 'preset';
}

export interface BattlefieldDeviceInstance {
  id: string;
  def: BattlefieldDeviceDef;
  gridX: number;
  gridY: number;
  owner: 'neutral' | 'friendly';
  /** Charge percentage 0..100 (e.g. Gramophone capture progress) */
  charge: number;
  cooldownRemaining: number;
  consumed: boolean;
  tickTimer: number;
}

export interface DeployCardState {
  operatorId: string;
  def: OperatorDef;
  /** Pre-deployment values, including loadout and stage modifiers. */
  staticStats: OperatorComputedStats;
  equippedSkills: readonly SkillDef[];
  isDeployed: boolean;
  /** Number of successful deployments of this card in the current battle. */
  deploymentCount: number;
  redeployRemaining: number;
  countsTowardDeployLimit: boolean;
  /** Price to deploy the card, or the price already paid while it is on the field. */
  effectiveCost: number;
  effectiveRedeployTime: number;
  costDetail: ComputedStatDetail;
  redeployDetail: ComputedStatDetail;
  retreatRefundRateDetail: ComputedStatDetail;
}

export type BattlePhase = 'playing' | 'victory' | 'defeat';

export type BattleEvent =
  | {
      type: 'deploy';
      x: number;
      y: number;
    }
  | {
      type: 'hit';
      x: number;
      y: number;
      amount: number;
      damageType: DamageType;
      isCrit?: boolean;
      shieldAbsorbed?: number;
      targetId?: string;
      sourceOperatorId?: string;
      sourceEnemyDefId?: string;
      viaProjectile?: boolean;
    }
  | {
      type: 'enemy_attack_release';
      enemyInstanceId: string;
      enemyDefId: string;
    }
  | {
      type: 'enemy_cue';
      cue: 'spawn' | 'windup' | 'shield_break' | 'reveal' | 'push';
      enemyInstanceId: string;
      enemyDefId: string;
      x: number;
      y: number;
    }
  | {
      type: 'dodge';
      x: number;
      y: number;
      targetId?: string;
      damageType: DamageType;
    }
  | {
      type: 'enemy_skill';
      /** windup = 预警开始（画圈），cast = 实际生效（爆炸/领域展开/护盾回充） */
      phase: 'windup' | 'cast';
      kind: EnemyActiveSkillKind;
      skillId: string;
      skillName: string;
      enemyInstanceId: string;
      enemyDefId: string;
      x: number;
      y: number;
      color: string;
      /** 落点或领域圆心；selfBuff 时为空数组 */
      points: GridPos[];
      /** 单点作用半径（格），用于表现 */
      radius: number;
      /** windup 阶段为前摇时长（秒），cast 阶段为 0 */
      duration: number;
    }
  | {
      type: 'enemy_aura';
      /** collapse = 光环因护盾被打穿而崩解；restore = 重新封装后重新笼罩 */
      phase: 'collapse' | 'restore';
      enemyInstanceId: string;
      enemyDefId: string;
      label: string;
      x: number;
      y: number;
      color: string;
      radius: number;
    }
  | {
      type: 'status_immune';
      x: number;
      y: number;
      label: string;
    }
  | {
      type: 'elemental_burst';
      element: ElementalInjuryType;
      x: number;
      y: number;
      targetId: string;
      label: string;
      color: string;
      duration: number;
      resisted?: boolean;
    }
  | {
      type: 'displacement';
      x: number;
      y: number;
      kind: DisplacementKind;
      force: number;
      weight: number;
      distance: number;
    }
  | {
      type: 'pit_kill';
      enemyId?: string;
      x: number;
      y: number;
      color: string;
    }
  | {
      type: 'crate_place';
      crateId: string;
      x: number;
      y: number;
    }
  | {
      type: 'crate_remove';
      crateId: string;
      x: number;
      y: number;
    }
  | {
      type: 'device_trigger';
      deviceId: string;
      deviceType: BattlefieldDeviceType;
      action?: 'fire' | 'periodic' | 'vent' | 'rupture';
      burnClearedAt?: GridPos[];
      x: number;
      y: number;
      label: string;
    }
  | {
      type: 'skill_activate';
      operatorInstanceId: string;
      skillId: string;
      x: number;
      y: number;
      skillName: string;
      color: string;
    }
  | {
      type: 'cost_gain';
      x: number;
      y: number;
      amount: number;
    }
  | {
      type: 'enemy_die';
      enemyId?: string;
      enemyDefId?: string;
      x: number;
      y: number;
      color: string;
    }
  | {
      type: 'enemy_leak';
      enemyDefId?: string;
      x: number;
      y: number;
    };

export interface UpcomingWaveSummary {
  enemyId: string;
  enemyName: string;
  routeLabel: string;
  isFlying: boolean;
  nextSpawnInSec: number;
  remainingCount: number;
}

export interface BattleSnapshot {
  stage: StageDef;
  phase: BattlePhase;
  elapsedTime: number;
  cost: number;
  maxCost: number;
  life: number;
  maxLife: number;
  deploymentCount: number;
  deploymentLimit: number;
  totalEnemies: number;
  defeatedOrLeakedEnemies: number;
  /** Strictly true enemy kills (never counts blue-gate leaks or skipped spawns) */
  defeatedEnemies: number;
  /** Strictly true kills grouped by enemy definition ID (`enemy.def.id`) */
  defeatedByEnemyId: Record<string, number>;
  leakedEnemies: number;
  currentWave: number;
  maxWaves: number | null;
  isEndless: boolean;
  remainingPendingSpawns: number;
  upcomingWaves: UpcomingWaveSummary[];
  isPaused: boolean;
  timeScale: 1 | 2;
  isPreviewSlowMo: boolean;
  invincibleLife: boolean;
  crates: CrateInstance[];
  crateStock: number;
  crateCost: number;
  devices: BattlefieldDeviceInstance[];
  dynamicRoutes: EnemyRoute[];
  cards: DeployCardState[];
  operators: OperatorInstance[];
  enemies: EnemyInstance[];
  projectiles: ProjectileEntity[];
}
