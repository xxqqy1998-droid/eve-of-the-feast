import type {
  BuffEffect,
  DamageType,
  Direction,
  EnemyDef,
  GridPos,
  OperatorDef,
  SkillDef,
  StageDef,
} from '../data/types';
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
}

/**
 * Standardized battle squad snapshot consumed by BattleEngine (Module D §2).
 */
export interface BattleSquadMember {
  operatorId: string;
  overrides?: OperatorRentalOverride;
  modifiers?: StatModifier[];
  /** Whether deploying this unit counts toward global deploymentLimit (false reserved for summons) */
  countsTowardDeployLimit?: boolean;
}

export interface BattleEngineOptions {
  /** Global external modifiers (roguelike relics, team talents, challenge affixes) */
  externalModifiers?: StatModifier[];
  /** Optional stage-level modifiers (e.g. redeploy +50% / cost tweaks) */
  stageModifiers?: StatModifier[];
  /** Reserved external HookBus listeners (Module A-7 / Module D) */
  externalHooks?: unknown[];
  /** Optional deployment limit override */
  deploymentLimit?: number;
}

export interface SkillInstance {
  def: SkillDef;
  sp: number;
  isActive: boolean;
  activeRemaining: number;
}

export interface BuffInstance {
  id: string;
  label: string;
  color: string;
  duration: number;
  remaining: number;
  tickTimer: number;
  effects: BuffEffect;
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
  attackCooldown: number;
  /** Real-time 3-stage StatPipeline output + source breakdown */
  computedStats: OperatorComputedStats;
  /** Multi-skill instances supported natively */
  skills: SkillInstance[];
  buffs: BuffInstance[];
  blockedEnemyIds: string[];
  lastTargetX?: number | null;
  hitFlashTimer: number;
  attackAnimTimer: number;
  spawnAnimTimer: number;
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
  attackCooldown: number;
  computedStats: EnemyComputedStats;
  blockedByOperatorId: string | null;
  isAttackingRanged: boolean;
  attackPauseTimer: number;
  facingLeft: boolean;
  hitFlashTimer: number;
  attackAnimTimer: number;
  remainingDistance: number;
  buffs: BuffInstance[];
}

export interface DeployCardState {
  operatorId: string;
  def: OperatorDef;
  isDeployed: boolean;
  redeployRemaining: number;
  countsTowardDeployLimit: boolean;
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
      type: 'projectile';
      fromX: number;
      fromY: number;
      toX: number;
      toY: number;
      color: string;
      damageType: DamageType;
    }
  | {
      type: 'hit';
      x: number;
      y: number;
      amount: number;
      damageType: DamageType;
      isCrit?: boolean;
      targetId?: string;
      sourceOperatorId?: string;
      viaProjectile?: boolean;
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
      x: number;
      y: number;
      color: string;
    }
  | {
      type: 'enemy_leak';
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
  remainingPendingSpawns: number;
  upcomingWaves: UpcomingWaveSummary[];
  isPaused: boolean;
  timeScale: 1 | 2;
  isPreviewSlowMo: boolean;
  invincibleLife: boolean;
  cards: DeployCardState[];
  operators: OperatorInstance[];
  enemies: EnemyInstance[];
}
