import { ENEMY_MAP } from '../data/enemies';
import { getOperatorBaseMaxTargets, resolveOperatorRange } from '../data/archetypes';
import { defaultContentRegistry } from '../data/contentRegistry';
import { resolveTalentMechanic } from '../data/operatorModules';
import { OPERATOR_MAP } from '../data/operators';
import { getUnlockedSkillSlots } from '../data/progression';
import { getStageCostRegen } from '../data/stageRules';
import type {
  AnnihilationStageRule,
  BuffDef,
  DamageType,
  Direction,
  DisplacementSpec,
  ElementalBuildupSpec,
  ElementalInjuryType,
  EnemyActiveSkill,
  EnemyBarrageSpec,
  EnemyDef,
  EnemyRoute,
  GridPos,
  OperatorDef,
  SkillDef,
  SkillEffects,
  StageDef,
  TalentMechanicKind,
  TalentMechanicSpec,
} from '../data/types';
import {
  buildElementalBurstBuff,
  buildElementalIntermediateBuff,
  cloneElementalGauges,
  getElementalInjuryRule,
  isBossEnemyId,
  isElementallyImmune,
  resolveElementalResistance,
  resolveElementalThreshold,
} from './ElementalInjury';
import {
  advanceDisplacementStep,
  computeDisplacementImpulse,
  resolveDisplacementVector,
} from './DisplacementPhysics';
import { HookBus, type BattleHookListener } from './HookBus';
import { buildChallengeStageModifiers } from './stageEnemyModifiers';
import {
  buildReroutedWaypoints,
  computeCheckpointPath,
  gridKey,
  resolveRouteCheckpoints,
  validateCratePlacement,
  type CratePlaceValidation,
} from './Pathfinding';
import {
  buildEnemyTerrainModifiers,
  buildOperatorTerrainModifiers,
  findTerrainTraitAt,
  resolveEnemyScaldingTrait,
} from './TerrainAndDevices';
import {
  absorbDamageWithShield,
  calculateMitigatedDamage,
  canUnitAttack,
  canUnitBlock,
  canUnitCastSkill,
  canUnitMove,
  combineDodgeChances,
  filterBuffForImmunities,
  getDamageTakenMultiplier,
  getEnemyBlockConsume,
  getMaxArtsFragileFromBuffs,
  getMaxFragileFromBuffs,
  getMaxPhysicalFragileFromBuffs,
  isEnemyBlockable,
  isUnitBound,
  isUnitFrozen,
  isUnitLevitated,
  isUnitSleeping,
  isUnitStunned,
  mergePenetration,
  shouldDodgeAttack,
  type PenetrationSpec,
  type UnitImmunityFlags,
} from './CombatMechanics';
import {
  canDeployOnTile,
  computeRemainingRouteDistance,
  distanceBetween,
  getEnemyHitboxRadius,
  getOperatorAttackTiles,
  getSkillRange,
  getSkillAuraRange,
  getSkillRangeOverride,
  isCircleInTileSet,
  isPointInTileSet,
} from './gridUtils';
import {
  computeEnemyStats,
  computeOperatorStats,
  type StatKey,
  type StatModifier,
} from './StatPipeline';
import {
  computeRevealedEnemyIds,
  isEnemyAirborne,
  isEnemyTargetableByOperator,
  isOperatorCamouflaged,
  isOperatorTargetableByEnemy,
  isOperatorUntargetable,
  selectEnemyTarget,
  selectOperatorTargets,
} from './TargetSelection';
import type {
  BattleEngineOptions,
  BattleEvent,
  BattlefieldDeviceInstance,
  BattlePhase,
  BattleSnapshot,
  BattleSquadMember,
  BuffInstance,
  CrateInstance,
  DeployCardState,
  ElementalGaugeState,
  EnemyInstance,
  EnemySkillRuntime,
  OperatorInstance,
  ProjectileEntity,
  SkillInstance,
  UpcomingWaveSummary,
} from './types';

interface ScheduledSpawn {
  enemyId: string;
  routeId: string;
  spawnTime: number;
  spawned: boolean;
  waveIndex: number;
  waveModifiers?: StatModifier[];
  waypointWaitSec?: Record<number, number>;
}

function movementReachedCheckpoint(previous: GridPos, current: GridPos, checkpoint: GridPos): boolean {
  const dx = current.x - previous.x;
  const dy = current.y - previous.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return Math.hypot(current.x - checkpoint.x, current.y - checkpoint.y) <= 0.16;
  const projection = ((checkpoint.x - previous.x) * dx + (checkpoint.y - previous.y) * dy) / lengthSquared;
  if (projection < 0 || projection > 1) return false;
  const closestX = previous.x + projection * dx;
  const closestY = previous.y + projection * dy;
  return Math.hypot(closestX - checkpoint.x, closestY - checkpoint.y) <= 0.16;
}

interface OperatorTalentRuntime {
  croissantTaxedEnemyIds: Set<string>;
  croissantCostGainedCount: number;
  macaronTargetId?: string;
  macaronStacks: number;
  puddingHitsTaken: number;
  puddingStacks: number;
  puddingStackTimer: number;
  seraLedgerStacks: number;
  seraCollisionSpCooldown: number;
  cayenneHeatStacks: number;
  cayenneHeatDecayDelayTimer: number;
  cayenneHeatDecayTickTimer: number;
  cayenneWhiteHotActive: boolean;
  attackDotSpCooldown: number;
}

const SKILL_AURA_BUFF_PREFIX = 'skill-aura:';

export class BattleEngine {
  private stage: StageDef;
  private squadMembers: BattleSquadMember[];
  private memberMap = new Map<string, BattleSquadMember>();
  private externalModifiers: StatModifier[];
  private stageModifiers: StatModifier[];
  private deploymentLimit: number;
  private readonly rng: () => number;
  private phase: BattlePhase = 'playing';
  private elapsedTime = 0;
  private hasAppliedSkillAuras = false;
  private cost: number;
  private life: number;
  private isPaused = false;
  private timeScale: 1 | 2 = 1;
  private isPreviewSlowMo = false;
  private invincibleLife = false;

  private deployCounter = 0;
  private instanceSeq = 0;

  private cards: DeployCardState[] = [];
  private operators: OperatorInstance[] = [];
  private enemies: EnemyInstance[] = [];
  private crates: CrateInstance[] = [];
  private crateStock = 0;
  private crateCost = 5;
  private devices: BattlefieldDeviceInstance[] = [];
  private dynamicRoutes: EnemyRoute[] = [];
  private hookBus = new HookBus();
  private externalHookListeners: BattleHookListener[] = [];
  private terrainTickTimer = 0;
  /** Chapter 2 pressure-domain boss mechanic: per-instance time of the next domain opening. */
  private pressureDomainNextAt = new Map<string, number>();
  private pressureDomainTickTimer = 0;
  private killAttribution = new Map<
    string,
    { sourceOperatorId?: string; sourceOperatorDefId?: string; cause: 'damage' | 'pit' | 'device' | 'burn' }
  >();
  private projectiles: ProjectileEntity[] = [];
  private revealedEnemyIds = new Set<string>();
  private scheduledSpawns: ScheduledSpawn[] = [];
  private defeatedOrLeakedEnemies = 0;
  private defeatedEnemies = 0;
  private defeatedByEnemyId: Record<string, number> = {};
  private leakedEnemies = 0;
  private currentWave = 1;
  private generatedWaveCount = 1;
  private pendingEvents: BattleEvent[] = [];
  private talentRuntimeMap = new Map<string, OperatorTalentRuntime>();
  private enemyLastDisplacer = new Map<string, { operatorId: string; collisionProcessed: boolean }>();

  constructor(
    stage: StageDef,
    squad: (string | BattleSquadMember)[],
    options: BattleEngineOptions = {},
  ) {
    this.stage = stage;
    this.squadMembers = squad.map((item) =>
      typeof item === 'string' ? { operatorId: item } : item,
    );
    this.externalModifiers = options.externalModifiers ?? [];
    this.stageModifiers = [...buildChallengeStageModifiers(stage), ...(options.stageModifiers ?? [])];
    this.externalHookListeners = options.externalHooks ?? [];
    this.deploymentLimit = options.deploymentLimit ?? stage.deploymentLimit ?? 8;
    this.rng = options.rng ?? Math.random;
    this.cost = stage.initialCost;
    this.life = stage.initialLife;
    this.initBattle();
  }

  public registerHook(listener: BattleHookListener): () => void {
    return this.hookBus.register(listener);
  }

  public unregisterHook(id: string): boolean {
    return this.hookBus.unregister(id);
  }

  private getMemberStaticModifiers(member?: BattleSquadMember): StatModifier[] {
    const mods: StatModifier[] = [];
    if (member?.overrides) {
      const ov = member.overrides;
      if (ov.maxHpBonus) {
        mods.push({
          id: `rental:${member.operatorId}:hp`,
          stat: 'maxHp',
          sourceKind: 'rental',
          sourceLabel: '出击快照生命加成',
          flat: ov.maxHpBonus,
        });
      }
      if (ov.atkBonus) {
        mods.push({
          id: `rental:${member.operatorId}:atk`,
          stat: 'atk',
          sourceKind: 'rental',
          sourceLabel: '出击快照攻击加成',
          flat: ov.atkBonus,
        });
      }
      if (ov.defBonus) {
        mods.push({
          id: `rental:${member.operatorId}:def`,
          stat: 'def',
          sourceKind: 'rental',
          sourceLabel: '出击快照防御加成',
          flat: ov.defBonus,
        });
      }
      if (ov.redeployTimePct) {
        mods.push({
          id: `rental:${member.operatorId}:redeploy`,
          stat: 'redeployTime',
          sourceKind: 'rental',
          sourceLabel: '潜能/快照再部署调整',
          additivePct: ov.redeployTimePct,
        });
      }
    }
    if (member?.modifiers) {
      mods.push(...member.modifiers);
    }
    mods.push(...this.stageModifiers, ...this.externalModifiers);
    return mods;
  }

  private collectOperatorModifiers(op: OperatorInstance): StatModifier[] {
    const member = this.memberMap.get(op.def.id);
    const mods = this.getMemberStaticModifiers(member);

    for (const sk of op.skills) {
      if (!sk.isActive) continue;
      if (sk.def.effects.blockCountBonus) {
        mods.push({ id: `skill:${sk.def.id}:block`, stat: 'blockCount', sourceKind: 'skill', sourceLabel: sk.def.name, flat: sk.def.effects.blockCountBonus });
      }
      if (sk.def.effects.atkMultiplier && sk.def.effects.atkMultiplier !== 1) {
        mods.push({
          id: `skill:${sk.def.id}:atk`,
          stat: 'atk',
          sourceKind: 'skill',
          sourceLabel: sk.def.name,
          multiplier: sk.def.effects.atkMultiplier,
        });
      }
      if (sk.def.effects.defMultiplier && sk.def.effects.defMultiplier !== 1) {
        mods.push({
          id: `skill:${sk.def.id}:def`,
          stat: 'def',
          sourceKind: 'skill',
          sourceLabel: sk.def.name,
          multiplier: sk.def.effects.defMultiplier,
        });
      }
      if (sk.def.effects.aspdBonus) {
        mods.push({
          id: `skill:${sk.def.id}:aspd`,
          stat: 'aspd',
          sourceKind: 'skill',
          sourceLabel: sk.def.name,
          flat: sk.def.effects.aspdBonus,
        });
      }
    }

    for (const buff of op.buffs) {
      if (buff.effects.atkMultiplier && buff.effects.atkMultiplier !== 1) {
        mods.push({
          id: `buff:${buff.id}:atkMult`,
          stat: 'atk',
          sourceKind: 'buff',
          sourceLabel: buff.label,
          multiplier: buff.effects.atkMultiplier,
        });
      }
      if (buff.effects.defMultiplier && buff.effects.defMultiplier !== 1) {
        mods.push({
          id: `buff:${buff.id}:defMult`,
          stat: 'def',
          sourceKind: 'buff',
          sourceLabel: buff.label,
          multiplier: buff.effects.defMultiplier,
        });
      }
      if (buff.effects.aspdBonus) {
        mods.push({
          id: `buff:${buff.id}:aspd`,
          stat: 'aspd',
          sourceKind: 'buff',
          sourceLabel: buff.label,
          flat: buff.effects.aspdBonus,
        });
      }
      if (buff.effects.atkFlat) {
        mods.push({
          id: `buff:${buff.id}:atkFlat`,
          stat: 'atk',
          sourceKind: 'buff',
          sourceLabel: buff.label,
          flat: buff.effects.atkFlat,
        });
      }
      if (buff.effects.atkPct) {
        mods.push({
          id: `buff:${buff.id}:atkPct`,
          stat: 'atk',
          sourceKind: 'buff',
          sourceLabel: buff.label,
          additivePct: buff.effects.atkPct,
        });
      }
      if (buff.effects.defFlat) {
        mods.push({
          id: `buff:${buff.id}:defFlat`,
          stat: 'def',
          sourceKind: 'buff',
          sourceLabel: buff.label,
          flat: buff.effects.defFlat,
        });
      }
      if (buff.effects.defPct) {
        mods.push({
          id: `buff:${buff.id}:defPct`,
          stat: 'def',
          sourceKind: 'buff',
          sourceLabel: buff.label,
          additivePct: buff.effects.defPct,
        });
      }
      if (buff.effects.resFlat) {
        mods.push({
          id: `buff:${buff.id}:resFlat`,
          stat: 'res',
          sourceKind: 'buff',
          sourceLabel: buff.label,
          flat: buff.effects.resFlat,
        });
      }
      if (buff.effects.maxHpFlat) {
        mods.push({
          id: `buff:${buff.id}:hpFlat`,
          stat: 'maxHp',
          sourceKind: 'buff',
          sourceLabel: buff.label,
          flat: buff.effects.maxHpFlat,
        });
      }
      if (buff.effects.blockCountBonus) {
        mods.push({
          id: `buff:${buff.id}:block`,
          stat: 'blockCount',
          sourceKind: 'buff',
          sourceLabel: buff.label,
          flat: buff.effects.blockCountBonus,
        });
      }
      if (buff.effects.tauntLevelFlat) {
        mods.push({
          id: `buff:${buff.id}:tauntLevel`,
          stat: 'tauntLevel',
          sourceKind: 'buff',
          sourceLabel: buff.label,
          flat: buff.effects.tauntLevelFlat,
        });
      }
      if (buff.effects.weightFlat) {
        mods.push({
          id: `buff:${buff.id}:weight`,
          stat: 'weight',
          sourceKind: 'buff',
          sourceLabel: buff.label,
          flat: buff.effects.weightFlat,
        });
      }
    }

    const terrainTrait = findTerrainTraitAt(this.stage.terrainTraits, op.gridX, op.gridY);
    if (terrainTrait) {
      mods.push(...buildOperatorTerrainModifiers(terrainTrait));
    }

    return mods;
  }

  private refreshOperatorStats(op: OperatorInstance): void {
    op.computedStats = computeOperatorStats(op.def, this.collectOperatorModifiers(op));
    op.maxHp = op.computedStats.maxHp.final;
    op.hp = Math.min(op.hp, op.maxHp);
    op.isCamouflaged = isOperatorCamouflaged(op);
  }

  private collectEnemyModifiers(enemy: EnemyInstance): StatModifier[] {
    const mods: StatModifier[] = [
      ...this.stageModifiers,
      ...this.externalModifiers,
      ...(enemy.waveModifiers ?? []),
    ];

    // Strongest slow buff applies (non-stacking Arknights slow rule)
    let strongestSlowBuff: BuffInstance | null = null;
    for (const buff of enemy.buffs) {
      if (buff.effects.moveSpeedMultiplier !== undefined) {
        if (
          !strongestSlowBuff ||
          buff.effects.moveSpeedMultiplier < (strongestSlowBuff.effects.moveSpeedMultiplier ?? 1)
        ) {
          strongestSlowBuff = buff;
        }
      }
      if (buff.effects.atkMultiplier && buff.effects.atkMultiplier !== 1) {
        mods.push({
          id: `buff:${buff.id}:atk`,
          stat: 'atk',
          sourceKind: 'buff',
          sourceLabel: buff.label,
          targetSide: 'enemy',
          multiplier: buff.effects.atkMultiplier,
        });
      }
      if (buff.effects.defMultiplier && buff.effects.defMultiplier !== 1) {
        mods.push({
          id: `buff:${buff.id}:def`,
          stat: 'def',
          sourceKind: 'buff',
          sourceLabel: buff.label,
          targetSide: 'enemy',
          multiplier: buff.effects.defMultiplier,
        });
      }
      if (buff.effects.aspdBonus) {
        mods.push({
          id: `buff:${buff.id}:aspd`,
          stat: 'aspd',
          sourceKind: 'buff',
          sourceLabel: buff.label,
          targetSide: 'enemy',
          flat: buff.effects.aspdBonus,
        });
      }
      if (buff.effects.tauntLevelFlat) {
        mods.push({
          id: `buff:${buff.id}:tauntLevel`,
          stat: 'tauntLevel',
          sourceKind: 'buff',
          sourceLabel: buff.label,
          targetSide: 'enemy',
          flat: buff.effects.tauntLevelFlat,
        });
      }
      if (buff.effects.weightFlat) {
        mods.push({
          id: `buff:${buff.id}:weight`,
          stat: 'weight',
          sourceKind: 'buff',
          sourceLabel: buff.label,
          targetSide: 'enemy',
          flat: buff.effects.weightFlat,
        });
      }
    }

    if (strongestSlowBuff && strongestSlowBuff.effects.moveSpeedMultiplier !== undefined) {
      mods.push({
        id: `buff:${strongestSlowBuff.id}:moveSpeed`,
        stat: 'moveSpeed',
        sourceKind: 'buff',
        sourceLabel: strongestSlowBuff.label,
        targetSide: 'enemy',
        multiplier: strongestSlowBuff.effects.moveSpeedMultiplier,
      });
    }

    const enemyTerrain = findTerrainTraitAt(
      this.stage.terrainTraits,
      Math.round(enemy.x),
      Math.round(enemy.y),
    );
    if (enemyTerrain) {
      mods.push(...buildEnemyTerrainModifiers(enemyTerrain));
    }

    return mods;
  }

  private refreshEnemyStats(enemy: EnemyInstance): void {
    enemy.computedStats = computeEnemyStats(enemy.def, this.collectEnemyModifiers(enemy));
    enemy.maxHp = enemy.computedStats.maxHp.final;
    enemy.hp = Math.min(enemy.hp, enemy.maxHp);
  }

  private getCurrentDeploymentCount(): number {
    let count = 0;
    for (const op of this.operators) {
      if (op.countsTowardDeployLimit) count += 1;
    }
    return count;
  }

  private get isEndlessMode(): boolean {
    const rule = this.stage.annihilationRule;
    return rule ? rule.mode === 'endless' : this.stage.stageKind === 'endless';
  }

  private buildWaveModifiers(waveIndex: number, rule: AnnihilationStageRule): StatModifier[] {
    if (waveIndex <= 1) return [];

    const delta = waveIndex - 1;
    const { hpPctPerWave, atkPctPerWave, defPctPerWave, moveSpeedPctPerWave, maxScale } = rule.escalation;
    const scale = (pct: number): number => Math.min(1 + delta * (pct / 100), maxScale ?? Infinity);
    const pairs: [StatKey, number][] = [
      ['maxHp', scale(hpPctPerWave)],
      ['atk', scale(atkPctPerWave)],
      ['def', scale(defPctPerWave)],
      ['moveSpeed', moveSpeedPctPerWave ? scale(moveSpeedPctPerWave) : 1],
    ];
    const modifiers: StatModifier[] = [];
    for (const [stat, multiplier] of pairs) {
      if (multiplier !== 1) {
        modifiers.push({
          id: `stage:annihilation:${waveIndex}:${stat}`,
          stat,
          sourceKind: 'stage',
          sourceLabel: `第${waveIndex}波强化`,
          targetSide: 'enemy',
          multiplier,
        });
      }
    }
    return modifiers;
  }

  private enqueueAnnihilationWave(waveIndex: number, baseStartTime: number): number {
    const rule = this.stage.annihilationRule;
    if (!rule?.waveTemplates.length) return baseStartTime;

    const tpl = rule.waveTemplates[(waveIndex - 2) % rule.waveTemplates.length];
    const waveModifiers = this.buildWaveModifiers(waveIndex, rule);
    let latestSpawnTime = baseStartTime;
    for (const entry of tpl.entries) {
      for (let i = 0; i < entry.count; i++) {
        const spawnTime = baseStartTime + entry.delaySec + i * entry.interval;
        this.scheduledSpawns.push({
          enemyId: entry.enemyId,
          routeId: entry.routeId,
          spawnTime,
          spawned: false,
          waveIndex,
          waveModifiers,
        });
        latestSpawnTime = Math.max(latestSpawnTime, spawnTime);
      }
    }
    if (tpl.bossEveryNWaves && tpl.bossEnemyId && tpl.bossRouteId && waveIndex % tpl.bossEveryNWaves === 0) {
      const spawnTime = baseStartTime + 4;
      this.scheduledSpawns.push({
        enemyId: tpl.bossEnemyId,
        routeId: tpl.bossRouteId,
        spawnTime,
        spawned: false,
        waveIndex,
        waveModifiers,
      });
      latestSpawnTime = Math.max(latestSpawnTime, spawnTime);
    }
    this.generatedWaveCount = Math.max(this.generatedWaveCount, waveIndex);
    return latestSpawnTime;
  }

  private initBattle(): void {
    this.phase = 'playing';
    this.elapsedTime = 0;
    this.hasAppliedSkillAuras = false;
    this.cost = this.stage.initialCost;
    this.life = this.stage.initialLife;
    this.deployCounter = 0;
    this.instanceSeq = 0;
    this.operators = [];
    this.enemies = [];
    this.crates = [];
    this.devices = [];
    this.crateStock = Math.max(0, this.stage.initialCrateStock ?? 0);
    this.crateCost = Math.max(0, this.stage.crateCost ?? 5);
    this.terrainTickTimer = 0;
    this.pressureDomainNextAt.clear();
    this.pressureDomainTickTimer = 0;
    this.killAttribution.clear();
    this.talentRuntimeMap.clear();
    this.enemyLastDisplacer.clear();
    this.projectiles = [];
    this.revealedEnemyIds.clear();
    this.defeatedOrLeakedEnemies = 0;
    this.defeatedEnemies = 0;
    this.defeatedByEnemyId = {};
    this.leakedEnemies = 0;
    this.currentWave = 1;
    this.generatedWaveCount = 1;
    this.pendingEvents = [];
    this.memberMap.clear();

    this.hookBus.clear();
    this.hookBus.register({
      id: 'builtin:terrain:aa_rune',
      priority: -10,
      onBeforeAttack: (ctx) => {
        const trait = findTerrainTraitAt(
          this.stage.terrainTraits,
          ctx.operator.gridX,
          ctx.operator.gridY,
        );
        if (trait === 'aa_rune' && isEnemyAirborne(ctx.target)) {
          ctx.atk = Math.round(ctx.atk * 1.35);
        }
      },
    });
    for (const ext of this.externalHookListeners) {
      this.hookBus.register(ext);
    }

    for (const devDef of this.stage.initialDevices ?? []) {
      if (devDef.type === 'preset_crate') {
        this.crates.push({
          id: devDef.id,
          gridX: devDef.gridX,
          gridY: devDef.gridY,
          source: 'preset',
        });
      } else {
        this.devices.push({
          id: devDef.id,
          def: devDef,
          gridX: devDef.gridX,
          gridY: devDef.gridY,
          owner: 'neutral',
          charge: 0,
          cooldownRemaining: 0,
          consumed: false,
          tickTimer: devDef.type === 'supply_station' ? 1.0 : 1.8,
        });
      }
    }

    this.rebuildDynamicRoutes();

    this.cards = [];
    for (const member of this.squadMembers) {
      const baseDef = (Object.hasOwn(OPERATOR_MAP, member.operatorId) ? OPERATOR_MAP[member.operatorId] : undefined)
        ?? defaultContentRegistry.getOperator(member.operatorId);
      if (!baseDef) continue;
      const resolvedRange = member.range ?? resolveOperatorRange(baseDef, member.overrides?.elite);
      const def = resolvedRange === baseDef.range ? baseDef : { ...baseDef, range: resolvedRange };
      this.memberMap.set(def.id, member);
      const staticStats = computeOperatorStats(def, this.getMemberStaticModifiers(member));
      const overrides = member.overrides;
      const slotLimit = overrides?.unlockedSkillSlots ??
        (overrides?.elite === undefined ? undefined : getUnlockedSkillSlots(overrides.elite));
      const availableSkills = member.equippedSkills ?? def.skills;
      this.cards.push({
        operatorId: def.id,
        def,
        staticStats,
        equippedSkills: slotLimit === undefined
          ? availableSkills
          : availableSkills.slice(0, Math.max(0, slotLimit)),
        isDeployed: false,
        deploymentCount: 0,
        redeployRemaining: 0,
        countsTowardDeployLimit: member.countsTowardDeployLimit ?? true,
        effectiveCost: staticStats.cost.final,
        effectiveRedeployTime: staticStats.redeployTime.final,
        costDetail: staticStats.cost,
        redeployDetail: staticStats.redeployTime,
        retreatRefundRateDetail: staticStats.retreatRefundRate,
      });
    }

    this.scheduledSpawns = [];
    let latestSpawnTime = 0;
    for (const wave of this.stage.spawns) {
      for (let i = 0; i < wave.count; i++) {
        const spawnTime = wave.startTime + i * wave.interval;
        this.scheduledSpawns.push({
          enemyId: wave.enemyId,
          routeId: wave.routeId,
          spawnTime,
          spawned: false,
          waveIndex: 1,
          waypointWaitSec: wave.waypointWaitSec,
        });
        latestSpawnTime = Math.max(latestSpawnTime, spawnTime);
      }
    }
    const rule = this.stage.annihilationRule;
    if (rule?.mode === 'multi_wave') {
      for (let waveIndex = 2; waveIndex <= (rule.maxWaves ?? 1); waveIndex++) {
        latestSpawnTime = this.enqueueAnnihilationWave(waveIndex, latestSpawnTime + rule.wavePrepIntervalSec);
      }
    } else if (this.isEndlessMode && rule?.waveTemplates.length) {
      this.enqueueAnnihilationWave(2, latestSpawnTime + rule.wavePrepIntervalSec);
    }
    this.scheduledSpawns.sort((a, b) => a.spawnTime - b.spawnTime);
  }

  public reset(): void {
    this.initBattle();
  }

  /** One preview per used route, in order of its first scheduled spawn. */
  public getOpeningRoutes(): EnemyRoute[] {
    const routeIds = new Set(this.scheduledSpawns.map((spawn) => spawn.routeId));
    const rule = this.stage.annihilationRule;
    if (rule?.mode === 'endless' && routeIds.size < this.dynamicRoutes.length) {
      const upcoming: { routeId: string; wave: number; delay: number }[] = [];
      const cycleLength = rule.waveTemplates.length;
      for (const [index, template] of rule.waveTemplates.entries()) {
        const firstWave = index + 2;
        for (const entry of template.entries) {
          if (entry.count > 0) upcoming.push({ routeId: entry.routeId, wave: firstWave, delay: entry.delaySec });
        }
        const { bossEveryNWaves, bossRouteId, bossEnemyId } = template;
        if (!bossEveryNWaves || !bossRouteId || !bossEnemyId) continue;
        const firstMultiple = Math.ceil(firstWave / bossEveryNWaves) * bossEveryNWaves;
        // The pattern of eligible boss waves repeats after at most one cycle of multiples.
        for (let offset = 0; offset < cycleLength; offset++) {
          const wave = firstMultiple + offset * bossEveryNWaves;
          if ((wave - firstWave) % cycleLength !== 0) continue;
          upcoming.push({ routeId: bossRouteId, wave, delay: 4 });
          break;
        }
      }
      upcoming.sort((a, b) => a.wave - b.wave || a.delay - b.delay);
      for (const spawn of upcoming) routeIds.add(spawn.routeId);
    }
    const routes = new Map(this.dynamicRoutes.map((route) => [route.id, route]));
    return [...routeIds].flatMap((id) => {
      const route = routes.get(id);
      return route ? [route] : [];
    });
  }

  public setPaused(paused: boolean): void {
    this.isPaused = paused;
  }

  public togglePaused(): boolean {
    this.isPaused = !this.isPaused;
    return this.isPaused;
  }

  public setTimeScale(scale: 1 | 2): void {
    this.timeScale = scale;
  }

  public setPreviewSlowMo(active: boolean): void {
    this.isPreviewSlowMo = active;
  }

  public addDebugCost(amount: number): void {
    this.cost = Math.min(this.stage.maxCost, this.cost + amount);
  }

  public healAndChargeAllOperators(): void {
    for (const op of this.operators) {
      op.hp = op.maxHp;
      for (const sk of op.skills) {
        if (!sk.isActive) {
          sk.charges = sk.maxCharges;
          sk.sp = sk.def.maxSp;
          sk.chainCooldownRemaining = 0;
        }
      }
    }
  }

  public restoreLife(amount: number): void {
    this.life = Math.min(this.stage.initialLife, this.life + amount);
  }

  public setInvincibleLife(enabled: boolean): void {
    this.invincibleLife = enabled;
  }

  public triggerNextWaveNow(): boolean {
    // Endless waves are queued ahead, so the same shift applies to either mode.
    const nextPending = this.scheduledSpawns.find((s) => !s.spawned);
    if (!nextPending) return false;
    const shift = Math.max(0, nextPending.spawnTime - this.elapsedTime);
    if (shift > 0) {
      for (const s of this.scheduledSpawns) {
        if (!s.spawned) {
          s.spawnTime = Math.max(this.elapsedTime, s.spawnTime - shift);
        }
      }
    }
    return true;
  }

  public clearAllActiveEnemies(): void {
    for (const enemy of this.enemies) {
      enemy.hp = 0;
    }
    this.cleanupAndEvaluate();
  }

  public forceVictoryTest(): void {
    for (const s of this.scheduledSpawns) {
      if (!s.spawned) {
        s.spawned = true;
        this.defeatedOrLeakedEnemies += 1;
      }
    }
    for (const enemy of this.enemies) {
      enemy.hp = 0;
    }
    this.cleanupAndEvaluate();
  }

  public canDeployAt(operatorId: string, gridX: number, gridY: number): boolean {
    if (this.phase !== 'playing') return false;
    if (gridX < 0 || gridX >= this.stage.cols || gridY < 0 || gridY >= this.stage.rows) {
      return false;
    }

    const card = this.cards.find((c) => c.operatorId === operatorId);
    if (!card || card.isDeployed || card.redeployRemaining > 0) return false;
    if (
      this.stage.stageKind === 'challenge' &&
      this.stage.challengeRule?.banRoles?.includes(card.def.role)
    ) {
      return false;
    }
    if (card.countsTowardDeployLimit && this.getCurrentDeploymentCount() >= this.deploymentLimit) {
      return false;
    }
    if (this.cost < card.effectiveCost) return false;

    const tileType = this.stage.tiles[gridY][gridX];
    if (!canDeployOnTile(card.def.deployType, tileType)) return false;

    if (this.crates.some((c) => c.gridX === gridX && c.gridY === gridY)) {
      return false;
    }

    if (this.devices.some((d) => !d.consumed && d.gridX === gridX && d.gridY === gridY)) {
      return false;
    }

    const occupied = this.operators.some((op) => op.gridX === gridX && op.gridY === gridY);
    return !occupied;
  }

  public checkCratePlacement(gridX: number, gridY: number): CratePlaceValidation {
    if (this.phase !== 'playing') {
      return { allowed: false, reason: '战斗尚未进行中' };
    }
    if (this.crateStock <= 0) {
      return { allowed: false, reason: '路障库存已用尽' };
    }
    if (this.cost < this.crateCost) {
      return { allowed: false, reason: `需要 ${this.crateCost} 点费用` };
    }

    return validateCratePlacement({
      stage: this.stage,
      gridX,
      gridY,
      blockedKeys: this.getBlockedGridKeys(),
      occupiedByUnitOrDevice: (x, y) =>
        this.operators.some((o) => o.gridX === x && o.gridY === y) ||
        this.devices.some((d) => !d.consumed && d.gridX === x && d.gridY === y),
      liveGroundEnemies: this.enemies
        .filter((e) => e.hp > 0 && !e.def.isFlying)
        .map((e) => ({
          x: e.x,
          y: e.y,
          remainingCheckpoints: e.remainingCheckpoints,
        })),
    });
  }

  public placeCrate(gridX: number, gridY: number): CrateInstance | null {
    const check = this.checkCratePlacement(gridX, gridY);
    if (!check.allowed) return null;

    this.cost -= this.crateCost;
    this.crateStock -= 1;
    const crate: CrateInstance = {
      id: `crate-${++this.instanceSeq}`,
      gridX,
      gridY,
      source: 'player',
    };
    this.crates.push(crate);
    this.rebuildDynamicRoutes();
    this.rerouteGroundEnemies();
    this.pendingEvents.push({ type: 'crate_place', crateId: crate.id, x: gridX, y: gridY });
    return crate;
  }

  public removeCrate(crateId: string): boolean {
    const idx = this.crates.findIndex((c) => c.id === crateId);
    if (idx === -1) return false;
    const crate = this.crates[idx];
    if (crate.source !== 'player') return false;

    this.crates.splice(idx, 1);
    this.crateStock += 1;
    this.cost = Math.min(this.stage.maxCost, this.cost + Math.floor(this.crateCost * 0.5));
    this.rebuildDynamicRoutes();
    this.rerouteGroundEnemies();
    this.pendingEvents.push({ type: 'crate_remove', crateId: crate.id, x: crate.gridX, y: crate.gridY });
    return true;
  }

  private getBlockedGridKeys(): Set<string> {
    const blocked = new Set<string>();
    for (const c of this.crates) {
      blocked.add(gridKey(c.gridX, c.gridY));
    }
    return blocked;
  }

  private rebuildDynamicRoutes(): void {
    const useDynamic = Boolean(
      this.stage.useDynamicPathfinding ||
        (this.stage.initialCrateStock ?? 0) > 0 ||
        this.crates.length > 0,
    );
    const blocked = this.getBlockedGridKeys();
    this.dynamicRoutes = this.stage.routes.map((route) => {
      if (route.isAirRoute || (!useDynamic && !route.checkpoints)) {
        return route;
      }
      const cps = resolveRouteCheckpoints(route);
      const computed = computeCheckpointPath(this.stage.tiles, cps, blocked);
      return computed ? { ...route, waypoints: computed } : route;
    });
  }

  private rerouteGroundEnemies(): void {
    const blocked = this.getBlockedGridKeys();
    for (const enemy of this.enemies) {
      if (enemy.def.isFlying || enemy.hp <= 0) continue;
      if (enemy.remainingCheckpoints.length === 0) continue;
      const rerouted = buildReroutedWaypoints(
        this.stage.tiles,
        enemy.x,
        enemy.y,
        enemy.remainingCheckpoints,
        blocked,
      );
      if (rerouted && rerouted.length > 0) {
        enemy.waypoints = rerouted;
        enemy.nextWaypointIndex = 0;
        enemy.remainingDistance = computeRemainingRouteDistance(
          enemy.x,
          enemy.y,
          enemy.waypoints,
          enemy.nextWaypointIndex,
        );
      }
    }
  }

  public deployOperator(
    operatorId: string,
    gridX: number,
    gridY: number,
    direction: Direction,
  ): OperatorInstance | null {
    if (!this.canDeployAt(operatorId, gridX, gridY)) {
      return null;
    }

    const card = this.cards.find((c) => c.operatorId === operatorId)!;
    this.cost -= card.effectiveCost;
    card.isDeployed = true;
    card.deploymentCount += 1;
    card.redeployRemaining = 0;

    const skills: SkillInstance[] = card.equippedSkills.map((skillDef) => {
      const maxCharges = Math.max(1, skillDef.maxCharges ?? 1);
      let sp = skillDef.initSp;
      let charges = 0;
      if (skillDef.triggerType === 'auto' && skillDef.maxSp > 0) {
        while (sp >= skillDef.maxSp && charges < maxCharges) {
          sp -= skillDef.maxSp;
          charges += 1;
        }
        if (charges >= maxCharges) {
          sp = skillDef.maxSp;
        }
      }
      return {
        def: skillDef,
        sp,
        charges,
        maxCharges,
        chainCooldownRemaining: 0,
        isActive: false,
        activeRemaining: 0,
      };
    });

    const initialStats = card.staticStats;
    const initShield = Math.max(0, card.def.initialShield ?? 0);

    const instance: OperatorInstance = {
      instanceId: `op-inst-${++this.instanceSeq}`,
      def: card.def,
      gridX,
      gridY,
      direction,
      deployOrder: ++this.deployCounter,
      countsTowardDeployLimit: card.countsTowardDeployLimit,
      hp: initialStats.maxHp.final,
      maxHp: initialStats.maxHp.final,
      baseShield: initShield,
      shield: initShield,
      maxShield: initShield,
      attackCooldown: 0.05,
      attackState: 'idle',
      windupRemaining: 0,
      windupDuration: 0,
      windupTargetIds: [],
      computedStats: initialStats,
      skills,
      buffs: [],
      blockedEnemyIds: [],
      isCamouflaged: false,
      isStunned: false,
      isFrozen: false,
      isBound: false,
      isSleeping: false,
      isLevitated: false,
      elementalGauges: {},
      lastTargetX: null,
      hitFlashTimer: 0,
      attackAnimTimer: 0,
      spawnAnimTimer: 0.25,
    };

    this.operators.push(instance);
    const talentRt = this.getOrCreateTalentRuntime(instance.instanceId);
    const seraTerrainMech = this.getTalentMechanic(instance, 'sera-terrain-collision');
    if (seraTerrainMech) {
      const tile = this.stage.tiles[gridY]?.[gridX];
      const isHigh = tile === 'high';
      this.setOrRemoveOperatorTalentBuff(
        instance,
        {
          id: 'buff-talent-sera-terrain',
          label: isHigh ? '盐海压舱(高台)' : '盐海压舱(地面)',
          duration: Infinity,
          color: '#0EA5E9',
          effects: isHigh
            ? { atkPct: seraTerrainMech.highTileAtkPct ?? 0.12 }
            : { defPct: seraTerrainMech.groundTileDefPct ?? 0.18 },
        },
        'buff-talent-sera-terrain',
      );
    }
    const cayenneHeatMech = this.getTalentMechanic(instance, 'cayenne-heat-stacks');
    if (cayenneHeatMech && (cayenneHeatMech.initHeatStacks ?? 0) > 0) {
      talentRt.cayenneHeatStacks = Math.min(
        cayenneHeatMech.maxStacks ?? 8,
        cayenneHeatMech.initHeatStacks ?? 0,
      );
      talentRt.cayenneHeatDecayDelayTimer = cayenneHeatMech.decayDelay ?? 6;
      this.setOrRemoveOperatorTalentBuff(
        instance,
        {
          id: 'buff-talent-cayenne-heat',
          label: `火候×${talentRt.cayenneHeatStacks}`,
          stacks: { count: talentRt.cayenneHeatStacks, max: cayenneHeatMech.maxStacks ?? 8 },
          duration: Infinity,
          color: '#F97316',
          effects: {
            aspdBonus: talentRt.cayenneHeatStacks * (cayenneHeatMech.aspdPerStack ?? 3),
            atkPct: talentRt.cayenneHeatStacks * (cayenneHeatMech.atkPctPerStack ?? 0.02),
          },
        },
        'buff-talent-cayenne-heat',
      );
    }
    this.refreshOperatorStats(instance);
    instance.hp = instance.maxHp;
    this.updateStealthAndCamouflageState();
    const deployCtx: { operator: OperatorInstance; costGain?: number } = { operator: instance };
    this.hookBus.emit('onDeploy', deployCtx);
    if (deployCtx.costGain && deployCtx.costGain > 0) {
      this.cost = Math.min(this.stage.maxCost, this.cost + deployCtx.costGain);
      this.pendingEvents.push({ type: 'cost_gain', x: gridX, y: gridY, amount: deployCtx.costGain });
    }
    this.pendingEvents.push({
      type: 'deploy',
      x: gridX,
      y: gridY,
    });
    this.syncSkillAuras();
    return instance;
  }

  public retreatOperator(instanceId: string): boolean {
    const idx = this.operators.findIndex((op) => op.instanceId === instanceId);
    if (idx === -1) return false;

    const op = this.operators[idx];
    this.refreshOperatorStats(op);
    this.operators.splice(idx, 1);

    // Release blocked enemies
    for (const enemy of this.enemies) {
      if (enemy.blockedByOperatorId === op.instanceId) {
        enemy.blockedByOperatorId = null;
      }
    }

    const card = this.cards.find((c) => c.operatorId === op.def.id);
    const refundCostBase = card ? card.effectiveCost : op.computedStats.cost.final;
    const baseRefund = Math.floor(refundCostBase * op.computedStats.retreatRefundRate.final);
    let refund = baseRefund;
    let redeployFactor = 1;
    const seraLedgerMech = this.getTalentMechanic(op, 'sera-ledger-retreat');
    const rt = this.talentRuntimeMap.get(op.instanceId);
    if (seraLedgerMech && rt && rt.seraLedgerStacks > 0) {
      const extraRefund = rt.seraLedgerStacks * (seraLedgerMech.costRefundPerStack ?? 1);
      refund = Math.min(refundCostBase, baseRefund + extraRefund);
      redeployFactor = Math.max(
        0.1,
        1 - rt.seraLedgerStacks * (seraLedgerMech.redeployPctPerStack ?? 0.05),
      );
    }
    this.talentRuntimeMap.delete(op.instanceId);
    this.cost = Math.min(this.stage.maxCost, this.cost + refund);

    if (card) {
      const finalRedeploy = Number((op.computedStats.redeployTime.final * redeployFactor).toFixed(2));
      this.prepareOperatorRedeploy(card, finalRedeploy);
    }

    this.syncSkillAuras();
    this.updateStealthAndCamouflageState();
    this.hookBus.emit('onRetreat', { operator: op, refundCost: refund });
    return true;
  }

  private prepareOperatorRedeploy(card: DeployCardState, seconds: number): void {
    card.isDeployed = false;
    card.redeployRemaining = seconds;
    card.effectiveRedeployTime = seconds;
    const multiplier = 1 + Math.min(card.deploymentCount, 2) * 0.5;
    card.effectiveCost = Math.floor(card.staticStats.cost.final * multiplier);
  }

  public activateSkill(instanceId: string, skillIndex = 0): boolean {
    if (this.phase !== 'playing') return false;
    const op = this.operators.find((o) => o.instanceId === instanceId);
    if (!op || !canUnitCastSkill(op.buffs)) return false;

    const skill = op.skills[skillIndex];
    if (!skill || skill.def.enhanceNextAttack) return false;
    const isAutoSkill = skill.def.triggerType === 'auto';
    const isInstantSkill = !skill.def.isPermanent && skill.def.duration === 0;
    const hasReadyCharge = isAutoSkill
      ? skill.charges > 0 || skill.sp >= skill.def.maxSp
      : skill.sp >= skill.def.maxSp;
    if (skill.isActive || !hasReadyCharge) return false;
    if (this.hasActiveNonAutoSkill(op)) return false;

    if (isAutoSkill) {
      this.consumeAutoSkillCharge(skill);
      if (isInstantSkill) {
        skill.chainCooldownRemaining = 0.22;
      }
    } else {
      skill.sp = 0;
      skill.charges = 0;
      for (const other of op.skills) {
        if (other !== skill && other.def.triggerType !== 'auto') {
          other.sp = 0;
          other.charges = 0;
        }
      }
    }

    if (skill.def.effects.instantCostGain) {
      const gain = skill.def.effects.instantCostGain;
      this.cost = Math.min(this.stage.maxCost, this.cost + gain);
      this.pendingEvents.push({
        type: 'cost_gain',
        x: op.gridX,
        y: op.gridY,
        amount: gain,
      });
    }

    this.grantInstantSkillShield(op, skill.def.effects.instantShield);

    if (skill.def.effects.selfBuff) {
      this.applyBuffToUnit(op, skill.def.effects.selfBuff, op.def, {
        x: op.gridX,
        y: op.gridY,
      });
    }

    if (skill.def.isPermanent) {
      skill.isActive = true;
      skill.activeRemaining = Infinity;
    } else if (skill.def.duration > 0) {
      skill.isActive = true;
      skill.activeRemaining = skill.def.duration;
    }
    skill.costProgress = 0;

    if (skill.def.resetAttackCooldown) {
      op.attackCooldown = 0;
      this.clearOperatorWindup(op);
      op.attackAnimTimer = 0;
    }

    this.refreshOperatorStats(op);
    if (skill.isActive && (skill.def.effects.allyAura || skill.def.effects.enemyAura)) this.syncSkillAuras();
    this.updateStealthAndCamouflageState();

    const activationBuff = skill.def.effects.activationBuff;
    const instantBuffs = [
      ...(skill.def.effects.onHitBuff ? [skill.def.effects.onHitBuff] : []),
      ...(activationBuff ? [activationBuff] : []),
    ];

    if (skill.def.effects.activationDisplacement) {
      const tiles = getOperatorAttackTiles(
        op.gridX,
        op.gridY,
        getSkillRangeOverride(skill.def) ?? op.def.range,
        op.direction,
        this.stage.cols,
        this.stage.rows,
      );
      const dispSpec = skill.def.effects.activationDisplacement;
      let struckAny = false;
      for (const enemy of this.enemies) {
        // Strict attack-range check (do not push blocked enemies standing behind/outside attackTiles)
        if (!isEnemyTargetableByOperator(op, enemy, tiles, this.revealedEnemyIds, false)) continue;
        if (!isEnemyAirborne(enemy)) {
          struckAny = true;
          const payload = isInstantSkill
            ? this.resolveInstantSkillTargetPayload(skill.def.effects, enemy)
            : { atkMult: 0, onHitElemental: undefined };
          if (payload.atkMult > 0) {
            const dmgType =
              skill.def.effects.damageTypeOverride ??
              (op.def.damageType === 'heal' ? 'physical' : op.def.damageType);
            this.applyOperatorHit(
              op.instanceId,
              op.def.atk,
              dmgType,
              enemy,
              op.computedStats.atk.final * payload.atkMult,
              instantBuffs,
              false,
              false,
              true,
              mergePenetration(op.def, skill.def.effects),
              [dispSpec],
              false,
              payload.onHitElemental,
            );
          } else {
            this.applyBuffsToEnemy(op, enemy, instantBuffs);
            if (payload.onHitElemental) {
              for (const spec of payload.onHitElemental) {
                this.applyElementalBuildup(
                  enemy,
                  spec,
                  { x: enemy.x, y: enemy.y },
                  op.instanceId,
                  op.def.id,
                );
              }
            }
            this.applyEnemyDisplacement(
              enemy,
              dispSpec,
              op.gridX,
              op.gridY,
              op.direction,
              op.instanceId,
            );
          }
        } else if (activationBuff) {
          struckAny = true;
          this.applyBuffsToEnemy(op, enemy, [activationBuff]);
        }
      }
      if (struckAny) {
        op.attackAnimTimer = Math.max(op.attackAnimTimer, 0.28);
      }
    } else if (
      isInstantSkill &&
      skill.def.effects.atkMultiplier &&
      skill.def.effects.atkMultiplier > 0
    ) {
      const tiles = getOperatorAttackTiles(
        op.gridX,
        op.gridY,
        getSkillRangeOverride(skill.def) ?? op.def.range,
        op.direction,
        this.stage.cols,
        this.stage.rows,
      );
      const mult = skill.def.effects.atkMultiplier;
      const instantTargets =
        skill.def.effects.maxTargets ?? this.getEffectiveOperatorStats(op).maxTargets;
      if (op.def.damageType === 'heal') {
        const injured = this.operators
          .filter(
            (ally) =>
              ally.hp > 0 &&
              ally.hp < ally.maxHp &&
              isPointInTileSet(ally.gridX, ally.gridY, tiles),
          )
          .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)
          .slice(0, instantTargets);
        for (const ally of injured) {
          const healAmount = Math.max(1, Math.round(op.computedStats.atk.final * mult));
          this.applyOperatorHeal(op, ally, healAmount, false, true);
        }
        if (injured.length > 0) {
          op.attackAnimTimer = Math.max(op.attackAnimTimer, 0.28);
        }
      } else {
        const enemies = selectOperatorTargets(
          op,
          this.enemies,
          tiles,
          this.revealedEnemyIds,
          instantTargets,
          getSkillRangeOverride(skill.def) === undefined,
        );
        const dmgType = skill.def.effects.damageTypeOverride ?? op.def.damageType;
        const pen = mergePenetration(op.def, skill.def.effects);
        for (const enemy of enemies) {
          const payload = this.resolveInstantSkillTargetPayload(skill.def.effects, enemy);
          this.applyOperatorHit(
            op.instanceId,
            op.def.atk,
            dmgType,
            enemy,
            op.computedStats.atk.final * payload.atkMult,
            instantBuffs,
            false,
            false,
            true,
            pen,
            skill.def.effects.onHitDisplacement ? [skill.def.effects.onHitDisplacement] : undefined,
            false,
            payload.onHitElemental,
          );
        }
        if (enemies.length > 0) {
          op.lastTargetX = enemies[0].x;
          op.attackAnimTimer = Math.max(op.attackAnimTimer, 0.28);
        }
      }
    } else if (isInstantSkill && skill.def.effects.onHitElemental && op.def.damageType !== 'heal') {
      const tiles = getOperatorAttackTiles(
        op.gridX,
        op.gridY,
        getSkillRangeOverride(skill.def) ?? op.def.range,
        op.direction,
        this.stage.cols,
        this.stage.rows,
      );
      const instantTargets =
        skill.def.effects.maxTargets ?? this.getEffectiveOperatorStats(op).maxTargets;
      const enemies = selectOperatorTargets(
        op,
        this.enemies,
        tiles,
        this.revealedEnemyIds,
        instantTargets,
        getSkillRangeOverride(skill.def) === undefined,
      );
      for (const enemy of enemies) {
        this.applyBuffsToEnemy(op, enemy, instantBuffs);
        const payload = this.resolveInstantSkillTargetPayload(skill.def.effects, enemy);
        for (const spec of payload.onHitElemental ?? []) {
          this.applyElementalBuildup(
            enemy,
            spec,
            { x: enemy.x, y: enemy.y },
            op.instanceId,
            op.def.id,
          );
        }
      }
      if (enemies.length > 0) {
        op.lastTargetX = enemies[0].x;
        op.attackAnimTimer = Math.max(op.attackAnimTimer, 0.28);
      }
    } else if (activationBuff && op.def.damageType !== 'heal') {
      const tiles = getOperatorAttackTiles(
        op.gridX,
        op.gridY,
        getSkillRangeOverride(skill.def) ?? op.def.range,
        op.direction,
        this.stage.cols,
        this.stage.rows,
      );
      let struckAny = false;
      for (const enemy of this.enemies) {
        if (isEnemyTargetableByOperator(op, enemy, tiles, this.revealedEnemyIds, false)) {
          struckAny = true;
          this.applyBuffsToEnemy(op, enemy, [activationBuff]);
        }
      }
      if (struckAny) {
        op.attackAnimTimer = Math.max(op.attackAnimTimer, 0.28);
      }
    }

    const heatMech = this.getTalentMechanic(op, 'cayenne-heat-stacks');
    if (heatMech) {
      const rt = this.getOrCreateTalentRuntime(op.instanceId);
      if (rt.cayenneHeatStacks >= (heatMech.whiteHotThreshold ?? 5)) {
        this.clearOperatorWindup(op);
        op.attackCooldown = 0;
        if (skill.isActive) {
          rt.cayenneWhiteHotActive = true;
        }
      }
    }

    this.emitSkillActivation(op, skill, skillIndex);
    return true;
  }

  private consumeAutoSkillCharge(skill: SkillInstance): void {
    if (skill.charges === 0 || skill.charges >= skill.maxCharges) skill.sp = 0;
    skill.charges = Math.max(0, skill.charges - 1);
  }

  private applyBuffsToEnemy(
    op: OperatorInstance,
    enemy: EnemyInstance,
    buffs: readonly BuffDef[],
  ): void {
    if (buffs.length === 0) return;
    for (const buff of buffs) {
      this.applyBuffToUnit(
        enemy,
        buff,
        enemy.def,
        { x: enemy.x, y: enemy.y },
        op.instanceId,
        op.def.id,
      );
    }
    this.refreshEnemyStats(enemy);
  }

  private emitSkillActivation(op: OperatorInstance, skill: SkillInstance, skillIndex: number): void {
    this.pendingEvents.push({
      type: 'skill_activate',
      operatorInstanceId: op.instanceId,
      skillId: skill.def.id,
      x: op.gridX,
      y: op.gridY,
      skillName: skill.def.name,
      color: skill.def.accentColor,
    });
    this.hookBus.emit('onSkillStart', { operator: op, skill: skill.def, skillIndex });
  }

  public consumeEvents(): BattleEvent[] {
    if (this.pendingEvents.length === 0) return [];
    const copy = this.pendingEvents;
    this.pendingEvents = [];
    return copy;
  }

  public step(rawDt: number): void {
    if (this.phase !== 'playing' || this.isPaused) {
      return;
    }

    const clampedDt = Math.min(rawDt, 0.05);
    const speedFactor = this.isPreviewSlowMo ? 0.1 : this.timeScale;
    const dt = clampedDt * speedFactor;
    if (dt <= 0) return;

    this.elapsedTime += dt;

    // 1. DP regeneration & redeploy timers
    this.cost = Math.min(this.stage.maxCost, this.cost + getStageCostRegen(this.stage) * dt);
    for (const card of this.cards) {
      if (!card.isDeployed && card.redeployRemaining > 0) {
        card.redeployRemaining = Math.max(0, card.redeployRemaining - dt);
      }
    }

    // 2. Spawn scheduled enemies
    for (const item of this.scheduledSpawns) {
      if (!item.spawned && this.elapsedTime >= item.spawnTime) {
        item.spawned = true;
        this.currentWave = Math.max(this.currentWave, item.waveIndex);
        this.spawnEnemy(item.enemyId, item.routeId, item.waveIndex, item.waveModifiers, item.waypointWaitSec);
      }
    }
    const rule = this.stage.annihilationRule;
    if (this.isEndlessMode && rule?.waveTemplates.length && this.scheduledSpawns.every((s) => s.spawned)) {
      this.enqueueAnnihilationWave(this.generatedWaveCount + 1, this.elapsedTime + (rule.wavePrepIntervalSec ?? 6));
      this.scheduledSpawns.sort((a, b) => a.spawnTime - b.spawnTime);
    }

    // 3. Update operator timers, skills, blocking, terrain traits, devices & stealth zones
    this.updateOperatorsTimersAndSkills(dt);
    this.syncSkillAuras();
    this.updateTerrainTraits(dt);
    this.updatePressureDomains(dt);
    this.updateDevices(dt);
    this.resolveBlocking();
    this.updateStealthAndCamouflageState();

    // 4. Update enemy movement & enemy attacks
    this.updateEnemies(dt);
    this.syncSkillAuras();

    // 5. Update operator attacks / healing
    this.updateOperatorActions(dt);

    // 6. Advance logical physical projectiles & resolve impacts
    this.updateProjectiles(dt);

    // 7. Dispatch frame tick hook, clean up units, and evaluate stage outcome
    this.hookBus.emit('onTick', { dt, elapsedTime: this.elapsedTime, cost: this.cost });
    this.cleanupAndEvaluate();
    this.syncSkillAuras();
  }

  public triggerDevice(deviceId: string): boolean {
    if (this.phase !== 'playing') return false;
    const dev = this.devices.find((d) => d.id === deviceId);
    if (!dev || dev.consumed || dev.cooldownRemaining > 0) return false;
    const cost = dev.def.triggerCost ?? 0;
    if (this.cost < cost) return false;

    if (dev.def.type === 'candy_bomb') {
      this.cost -= cost;
      dev.consumed = true;
      const radius = dev.def.radius ?? 1.9;
      const dmg = dev.def.power ?? 1000;
      const stunDur = dev.def.cooldown ?? 3.0;

      for (const enemy of this.enemies) {
        if (enemy.hp <= 0 || isUnitSleeping(enemy.buffs)) continue;
        if (distanceBetween(dev.gridX, dev.gridY, enemy.x, enemy.y) <= radius) {
          const prevHp = enemy.hp;
          const dmgCtx = {
            side: 'enemy' as const,
            targetEnemy: enemy,
            amount: dmg,
            damageType: 'true' as const,
            cancel: false,
          };
          this.hookBus.emit('onTakeDamage', dmgCtx);
          if (!dmgCtx.cancel && dmgCtx.amount > 0) {
            const { shieldAbsorbed } = this.applyShieldAndHpDamage(enemy, dmgCtx.amount);
            if (prevHp > 0 && enemy.hp <= 0) {
              this.markEnemyKill(enemy.instanceId, undefined, 'device');
            }
            this.pendingEvents.push({
              type: 'hit',
              x: enemy.x,
              y: enemy.y,
              amount: dmgCtx.amount,
              damageType: 'true',
              isCrit: true,
              shieldAbsorbed: shieldAbsorbed > 0 ? shieldAbsorbed : undefined,
              targetId: enemy.instanceId,
            });
          }
          if (enemy.hp > 0 && stunDur > 0) {
            this.applyBuffToUnit(
              enemy,
              {
                id: `dev-bomb-stun-${dev.id}`,
                label: '糖霜震晕',
                duration: stunDur,
                color: '#FB7185',
                effects: { stun: true },
              },
              enemy.def,
              { x: enemy.x, y: enemy.y },
            );
          }
        }
      }

      this.pendingEvents.push({
        type: 'device_trigger',
        deviceId: dev.id,
        deviceType: 'candy_bomb',
        x: dev.gridX,
        y: dev.gridY,
        label: '糖霜爆破!',
      });
      return true;
    }

    if (dev.def.type === 'supply_station') {
      this.cost -= cost;
      dev.cooldownRemaining = dev.def.cooldown ?? 10;
      const radius = dev.def.radius ?? 1.6;
      const spGain = dev.def.power ?? 4;

      for (const op of this.operators) {
        if (op.hp <= 0) continue;
        if (distanceBetween(dev.gridX, dev.gridY, op.gridX, op.gridY) <= radius) {
          op.hp = Math.min(op.maxHp, op.hp + 400);
          for (const sk of op.skills) {
            if (this.canRechargeSkill(op, sk) && sk.sp < sk.def.maxSp) {
              sk.sp = Math.min(sk.def.maxSp, sk.sp + spGain);
            }
          }
        }
      }

      this.pendingEvents.push({
        type: 'device_trigger',
        deviceId: dev.id,
        deviceType: 'supply_station',
        x: dev.gridX,
        y: dev.gridY,
        label: '紧急补给!',
      });
      return true;
    }

    if (dev.def.type === 'geothermal_valve') {
      this.cost -= cost;
      dev.cooldownRemaining = dev.def.cooldown ?? 12;
      const radius = dev.def.radius ?? 3.2;
      const dmg = dev.def.power ?? 500;
      let ventedDomain = false;
      const burnClearedAt: GridPos[] = [];

      for (const enemy of this.enemies) {
        if (enemy.hp <= 0 || isUnitSleeping(enemy.buffs)) continue;
        if (distanceBetween(dev.gridX, dev.gridY, enemy.x, enemy.y) > radius) continue;

        const prevHp = enemy.hp;
        const dmgCtx = {
          side: 'enemy' as const,
          targetEnemy: enemy,
          amount: dmg,
          damageType: 'true' as const,
          cancel: false,
        };
        this.hookBus.emit('onTakeDamage', dmgCtx);
        if (!dmgCtx.cancel && dmgCtx.amount > 0) {
          const { shieldAbsorbed } = this.applyShieldAndHpDamage(enemy, dmgCtx.amount);
          if (prevHp > 0 && enemy.hp <= 0) {
            this.markEnemyKill(enemy.instanceId, undefined, 'device');
          }
          this.pendingEvents.push({
            type: 'hit',
            x: enemy.x,
            y: enemy.y,
            amount: dmgCtx.amount,
            damageType: 'true',
            isCrit: true,
            shieldAbsorbed: shieldAbsorbed > 0 ? shieldAbsorbed : undefined,
            targetId: enemy.instanceId,
          });
        }
        if (enemy.hp <= 0) continue;

        // 白汽压平热浪：剥掉身上的灼烧，再判断是否为高压领域。
        if (enemy.buffs.some((buff) => buff.dotVisual === 'burn' && buff.remaining > 0)) {
          burnClearedAt.push({ x: enemy.x, y: enemy.y });
        }
        enemy.buffs = enemy.buffs.filter((b) => b.dotVisual !== 'burn');
        const mechanic = enemy.def.phaseMechanic;
        if (mechanic?.type === 'pressure_domain') {
          const hadDomain = enemy.buffs.some((b) => b.id === mechanic.selfBuff.id);
          if (hadDomain) {
            enemy.buffs = enemy.buffs.filter((b) => b.id !== mechanic.selfBuff.id);
            this.applyBuffToUnit(enemy, mechanic.overheatBuff, enemy.def, { x: enemy.x, y: enemy.y });
            ventedDomain = true;
          }
        }
        this.syncUnitShieldAndStatus(enemy);
        this.refreshEnemyStats(enemy);
      }

      this.pendingEvents.push({
        type: 'device_trigger',
        deviceId: dev.id,
        deviceType: 'geothermal_valve',
        action: ventedDomain ? 'rupture' : 'vent',
        burnClearedAt,
        x: dev.gridX,
        y: dev.gridY,
        label: ventedDomain ? '泄压破防!' : '冷汽泄压',
      });
      return true;
    }

    return false;
  }

  private markEnemyKill(
    enemyId: string,
    sourceOperatorId: string | undefined,
    cause: 'damage' | 'pit' | 'device' | 'burn',
    sourceOperatorDefId?: string,
  ): void {
    if (!this.killAttribution.has(enemyId)) {
      this.killAttribution.set(enemyId, { sourceOperatorId, sourceOperatorDefId, cause });
    }
  }

  /**
   * Chapter 2 boss mechanic: periodically open an overpressure domain that
   * greatly boosts the boss's own DEF/RES and scalds nearby operators. A
   * `geothermal_valve` device can strip the domain (see `triggerDevice`) and
   * replace it with the overheat debuff, which is the intended damage window.
   */
  private updatePressureDomains(dt: number): void {
    this.pressureDomainTickTimer += dt;
    const doTick = this.pressureDomainTickTimer >= 0.5;
    if (doTick) this.pressureDomainTickTimer -= 0.5;

    for (const enemy of this.enemies) {
      const mechanic = enemy.def.phaseMechanic;
      if (!mechanic || mechanic.type !== 'pressure_domain' || enemy.hp <= 0) continue;

      const domainOpen = enemy.buffs.some((b) => b.id === mechanic.selfBuff.id);
      if (!domainOpen) {
        // 首次见到这名敌人时把「下一次蓄压」钉死，之后只在下一次蓄压落地时推进。
        // 不能写成 `?? this.elapsedTime + interval`：那样每帧都重算基准，
        // 条件恒为假，领域永远不会开启。
        let nextAt = this.pressureDomainNextAt.get(enemy.instanceId);
        if (nextAt === undefined) {
          nextAt = this.elapsedTime + mechanic.interval;
          this.pressureDomainNextAt.set(enemy.instanceId, nextAt);
        }
        if (this.elapsedTime >= nextAt) {
          this.applyBuffToUnit(enemy, { ...mechanic.selfBuff, duration: mechanic.duration }, enemy.def, enemy);
          this.pressureDomainNextAt.set(enemy.instanceId, this.elapsedTime + mechanic.interval);
        }
        continue;
      }

      if (!doTick) continue;
      for (const op of this.operators) {
        if (distanceBetween(enemy.x, enemy.y, op.gridX, op.gridY) > mechanic.auraRadius) continue;
        this.applyOperatorEnvironmentalDot(op, mechanic.auraDotPerSec * 0.5);
      }
    }
  }

  private applyOperatorEnvironmentalDot(op: OperatorInstance, damage: number): void {
    if (op.hp <= 0 || isUnitSleeping(op.buffs) || op.buffs.some(({ effects }) => effects.invulnerable)) return;
    const context = {
      side: 'operator' as const,
      targetOperator: op,
      amount: damage * getDamageTakenMultiplier(op.buffs, 'true', true),
      damageType: 'true' as const,
      cancel: false,
    };
    this.hookBus.emit('onTakeDamage', context);
    if (context.cancel || context.amount <= 0) return;
    const { shieldAbsorbed } = this.applyShieldAndHpDamage(op, context.amount);
    this.pendingEvents.push({
      type: 'hit',
      x: op.gridX,
      y: op.gridY,
      amount: context.amount,
      damageType: 'true',
      shieldAbsorbed: shieldAbsorbed || undefined,
      targetId: op.instanceId,
    });
  }

  private updateTerrainTraits(dt: number): void {
    if (!this.stage.terrainTraits || this.stage.terrainTraits.length === 0) return;
    this.terrainTickTimer += dt;
    while (this.terrainTickTimer >= 0.5) {
      this.terrainTickTimer -= 0.5;

      for (const op of this.operators) {
        if (op.hp <= 0) continue;
        const trait = findTerrainTraitAt(this.stage.terrainTraits, op.gridX, op.gridY);
        if (trait === 'boiling_oil') {
          // 沸油不挑人：站在上面的人也要被烫，满血时不会免疫。
          // 20/跳（=40/秒）刻意低于单个单体治疗的抬血速度，让「站油位」变成
          // 需要治疗的交换，而不是直接判死。
          this.applyOperatorEnvironmentalDot(op, 20);
          continue;
        }
        if (op.hp >= op.maxHp) continue;
        if (trait === 'heal_cream') {
          const heal = 35;
          op.hp = Math.min(op.maxHp, op.hp + heal);
          this.pendingEvents.push({
            type: 'hit',
            x: op.gridX,
            y: op.gridY,
            amount: heal,
            damageType: 'heal',
            targetId: op.instanceId,
          });
        }
      }

      for (const enemy of this.enemies) {
        const scalding = resolveEnemyScaldingTrait(this.stage.terrainTraits, enemy);
        if (scalding) {
          const prevHp = enemy.hp;
          const dmgCtx = {
            side: 'enemy' as const,
            targetEnemy: enemy,
            amount: Math.round((scalding === 'boiling_oil' ? 90 : 60) * getDamageTakenMultiplier(enemy.buffs, 'true', true)),
            damageType: 'true' as const,
            cancel: false,
          };
          this.hookBus.emit('onTakeDamage', dmgCtx);
          if (!dmgCtx.cancel && dmgCtx.amount > 0) {
            const { shieldAbsorbed } = this.applyShieldAndHpDamage(enemy, dmgCtx.amount);
            if (prevHp > 0 && enemy.hp <= 0) {
              this.markEnemyKill(enemy.instanceId, undefined, 'burn');
            }
            this.pendingEvents.push({
              type: 'hit',
              x: enemy.x,
              y: enemy.y,
              amount: dmgCtx.amount,
              damageType: 'true',
              shieldAbsorbed: shieldAbsorbed > 0 ? shieldAbsorbed : undefined,
              targetId: enemy.instanceId,
            });
          }
        }
      }
    }
  }

  private updateDevices(dt: number): void {
    for (const dev of this.devices) {
      if (dev.consumed) continue;
      dev.cooldownRemaining = Math.max(0, dev.cooldownRemaining - dt);

      if (dev.def.type === 'gramophone') {
        if (dev.owner === 'neutral') {
          const chargingOps = this.operators.filter(
            (o) =>
              o.hp > 0 &&
              Math.abs(o.gridX - dev.gridX) + Math.abs(o.gridY - dev.gridY) <= 1,
          );
          if (chargingOps.length > 0) {
            dev.charge = Math.min(100, dev.charge + chargingOps.length * 25 * dt);
            if (dev.charge >= 100) {
              dev.owner = 'friendly';
              dev.tickTimer = 0.25;
              this.pendingEvents.push({
                type: 'device_trigger',
                deviceId: dev.id,
                deviceType: 'gramophone',
                x: dev.gridX,
                y: dev.gridY,
                label: '留声机激活!',
              });
            }
          }
        } else {
          dev.tickTimer -= dt;
          if (dev.tickTimer <= 0) {
            dev.tickTimer = 1.8;
            const radius = dev.def.radius ?? 2.6;
            const target = this.enemies
              .filter(
                (e) =>
                  e.hp > 0 &&
                  !isUnitSleeping(e.buffs) &&
                  distanceBetween(dev.gridX, dev.gridY, e.x, e.y) <= radius,
              )
              .sort((a, b) => a.remainingDistance - b.remainingDistance)[0];

            if (target) {
              const raw = dev.def.power ?? 360;
              this.pendingEvents.push({
                type: 'device_trigger', action: 'fire', deviceId: dev.id, deviceType: 'gramophone',
                x: dev.gridX, y: dev.gridY, label: '留声机音波',
              });
              this.spawnProjectile({
                kind: 'device_attack',
                sourceInstanceId: dev.id,
                targetInstanceId: target.instanceId,
                x: dev.gridX,
                y: dev.gridY,
                startX: dev.gridX,
                startY: dev.gridY,
                targetX: target.x,
                targetY: target.y,
                speed: 8.5,
                damage: raw,
                damageType: 'arts',
                color: '#38BDF8',
              });
            }
          }
        }
      } else if (dev.def.type === 'supply_station') {
        dev.tickTimer -= dt;
        if (dev.tickTimer <= 0) {
          dev.tickTimer = 1.0;
          const radius = dev.def.radius ?? 1.6;
          let supplied = false;
          for (const op of this.operators) {
            if (op.hp <= 0) continue;
            if (distanceBetween(dev.gridX, dev.gridY, op.gridX, op.gridY) <= radius) {
              if (op.hp < op.maxHp) {
                op.hp = Math.min(op.maxHp, op.hp + 40);
                supplied = true;
              }
              for (const sk of op.skills) {
                if (this.canRechargeSkill(op, sk) && sk.sp < sk.def.maxSp) {
                  sk.sp = Math.min(sk.def.maxSp, sk.sp + 0.5);
                  supplied = true;
                }
              }
            }
          }
          if (supplied) {
            this.pendingEvents.push({
              type: 'device_trigger', action: 'periodic', deviceId: dev.id, deviceType: 'supply_station',
              x: dev.gridX, y: dev.gridY, label: '周期补给',
            });
          }
        }
      }
    }
  }

  private spawnEnemy(enemyId: string, routeId: string, waveIndex = 1, waveModifiers?: StatModifier[], waypointWaitSec?: Record<number, number>): void {
    const def = ENEMY_MAP[enemyId];
    const baseRoute = this.stage.routes.find((r) => r.id === routeId);
    const activeRoute = this.dynamicRoutes.find((r) => r.id === routeId) ?? baseRoute;
    if (!def || !activeRoute || activeRoute.waypoints.length === 0) return;

    const checkpoints = baseRoute ? resolveRouteCheckpoints(baseRoute) : activeRoute.waypoints;
    const start = activeRoute.waypoints[0];
    const nextIdx = activeRoute.waypoints.length > 1 ? 1 : 0;
    const initialStats = computeEnemyStats(def, [
      ...this.stageModifiers,
      ...this.externalModifiers,
      ...(waveModifiers ?? []),
    ]);
    const initShield = Math.max(0, def.initialShield ?? 0);
    // 突袭可以把敌方主动技能的施放节奏整体加快（见 StageChallengeModifier）
    const skillCooldownScale = this.enemySkillCooldownScale();

    const enemy: EnemyInstance = {
      instanceId: `en-inst-${++this.instanceSeq}`,
      def,
      routeId,
      waveIndex,
      waveModifiers,
      waypoints: activeRoute.waypoints,
      nextWaypointIndex: nextIdx,
      remainingCheckpoints: checkpoints.slice(1).map((p) => ({ ...p })),
      remainingCheckpointWaits: checkpoints.slice(1).map((_, index) =>
        index === checkpoints.length - 2 ? 0 : Math.max(0, waypointWaitSec?.[index + 1] ?? 0),
      ),
      waypointWaitRemaining: 0,
      x: start.x,
      y: start.y,
      hp: initialStats.maxHp.final,
      maxHp: initialStats.maxHp.final,
      baseShield: initShield,
      shield: initShield,
      maxShield: initShield,
      attackCooldown: 0.4,
      attackState: 'idle',
      windupRemaining: 0,
      windupDuration: 0,
      windupTargetId: null,
      windupIsRanged: false,
      computedStats: initialStats,
      blockedByOperatorId: null,
      isRevealed: !def.isStealth,
      isAttackingRanged: false,
      attackPauseTimer: 0,
      postCastRushRemaining: 0,
      postCastRushSpeedMultiplier: 1,
      facingLeft: false,
      hitFlashTimer: 0,
      attackAnimTimer: 0,
      remainingDistance: computeRemainingRouteDistance(
        start.x,
        start.y,
        activeRoute.waypoints,
        nextIdx,
      ),
      isStunned: false,
      isFrozen: false,
      isBound: false,
      isSleeping: false,
      isLevitated: false,
      elementalGauges: {},
      displacementVx: 0,
      displacementVy: 0,
      displacementDistanceRemaining: 0,
      displacementRemaining: 0,
      buffs: [],
      skillStates: (def.activeSkills ?? []).map((skill) => ({
        id: skill.id,
        cooldown:
          skill.firstCastDelay === undefined
            ? Number.POSITIVE_INFINITY
            : skill.firstCastDelay * skillCooldownScale,
        windupRemaining: 0,
        castCount: 0,
        triggered: [],
        points: [],
      })),
      auraTimer: 0,
      auraActive: false,
    };

    this.enemies.push(enemy);
    this.emitEnemyCue(enemy, 'spawn');
  }

  private emitEnemyCue(enemy: EnemyInstance, cue: Extract<BattleEvent, { type: 'enemy_cue' }>['cue']): void {
    this.pendingEvents.push({
      type: 'enemy_cue', cue, enemyInstanceId: enemy.instanceId, enemyDefId: enemy.def.id, x: enemy.x, y: enemy.y,
    });
  }

  private syncUnitShieldAndStatus(unit: {
    baseShield: number;
    shield: number;
    maxShield: number;
    buffs: BuffInstance[];
    isStunned: boolean;
    isFrozen: boolean;
    isBound: boolean;
    isSleeping: boolean;
    isLevitated: boolean;
  }): void {
    let buffShield = 0;
    for (const b of unit.buffs) {
      if (b.shieldRemaining && b.shieldRemaining > 0) {
        buffShield += b.shieldRemaining;
      }
    }
    const total = Math.max(0, unit.baseShield) + buffShield;
    unit.shield = total;
    if (total <= 0) {
      unit.maxShield = 0;
    } else if (total > unit.maxShield) {
      unit.maxShield = total;
    }
    unit.isStunned = isUnitStunned(unit.buffs);
    unit.isFrozen = isUnitFrozen(unit.buffs);
    unit.isBound = isUnitBound(unit.buffs);
    unit.isSleeping = isUnitSleeping(unit.buffs);
    unit.isLevitated = isUnitLevitated(unit.buffs);
  }

  private grantInstantSkillShield(op: OperatorInstance, amount = 0): void {
    if (amount > 0) {
      op.baseShield += amount;
      this.syncUnitShieldAndStatus(op);
    }
  }

  private applyShieldAndHpDamage(
    unit: OperatorInstance | EnemyInstance,
    damage: number,
  ): { shieldAbsorbed: number; hpDamage: number } {
    const previousShield = unit.shield;
    const shieldedBuffIndices: number[] = [];
    const buffShields: number[] = [];
    for (let i = 0; i < unit.buffs.length; i++) {
      const rem = unit.buffs[i].shieldRemaining ?? 0;
      if (rem > 0) {
        shieldedBuffIndices.push(i);
      }
    }
    shieldedBuffIndices.sort((a, b) => unit.buffs[a].remaining - unit.buffs[b].remaining);
    for (const idx of shieldedBuffIndices) {
      buffShields.push(unit.buffs[idx].shieldRemaining ?? 0);
    }

    const res = absorbDamageWithShield(damage, unit.baseShield, buffShields);
    unit.baseShield = res.nextBaseShield;
    for (let i = 0; i < shieldedBuffIndices.length; i++) {
      unit.buffs[shieldedBuffIndices[i]].shieldRemaining = res.buffDeltas[i];
    }
    if (res.hpDamage > 0) {
      unit.hp = Math.max(0, unit.hp - res.hpDamage);
    }
    this.syncUnitShieldAndStatus(unit);
    if (previousShield > 0 && unit.shield <= 0 && 'waypoints' in unit) {
      this.emitEnemyCue(unit, 'shield_break');
    }
    return {
      shieldAbsorbed: res.shieldAbsorbed,
      hpDamage: res.hpDamage,
    };
  }

  private applyBuffToUnit(
    unit: OperatorInstance | EnemyInstance,
    def: BuffDef,
    immunities: UnitImmunityFlags,
    pos: { x: number; y: number },
    sourceOperatorId?: string,
    sourceOperatorDefId?: string,
    matchSource = false,
  ): void {
    let effectiveDef = def;
    if (def.effects.elementalBuildup) {
      const { elementalBuildup, ...restEffects } = def.effects;
      if (Number.isFinite(def.duration)) {
        this.applyElementalBuildup(unit, elementalBuildup, pos, sourceOperatorId, sourceOperatorDefId);
      }
      if (!Object.values(restEffects).some((v) => v !== undefined && v !== false)) {
        return;
      }
      effectiveDef = { ...def, effects: restEffects };
    }

    const { filtered, resisted } = filterBuffForImmunities(effectiveDef, immunities);
    if (resisted.length > 0) {
      this.pendingEvents.push({
        type: 'status_immune',
        x: pos.x,
        y: pos.y,
        label: `${resisted.join('/')}免疫`,
      });
    }
    if (!filtered) {
      return;
    }

    const grantShield =
      filtered.effects.shieldAmount !== undefined ? Math.max(0, filtered.effects.shieldAmount) : undefined;
    const existing = unit.buffs.find(
      (b) => b.id === filtered.id && (!matchSource || b.sourceOperatorId === sourceOperatorId),
    );
    if (existing) {
      existing.label = filtered.label;
      existing.color = filtered.color;
      existing.duration = filtered.duration;
      existing.remaining = filtered.duration;
      existing.effects = filtered.effects;
      existing.dotVisual = filtered.dotVisual;
      existing.elementalType = filtered.elementalType;
      existing.stacks = filtered.stacks;
      if (sourceOperatorId !== undefined) {
        existing.sourceOperatorId = sourceOperatorId;
        existing.sourceOperatorDefId = sourceOperatorDefId;
      }
      if (grantShield !== undefined) {
        existing.shieldRemaining = Math.max(existing.shieldRemaining ?? 0, grantShield);
      }
      this.syncUnitShieldAndStatus(unit);
      return;
    }

    unit.buffs.push({
      ...filtered,
      remaining: filtered.duration,
      tickTimer: 0.5,
      shieldRemaining: grantShield,
      sourceOperatorId,
      sourceOperatorDefId,
    });
    this.syncUnitShieldAndStatus(unit);
  }

  private applyElementalBuildup(
    unit: OperatorInstance | EnemyInstance,
    spec: ElementalBuildupSpec,
    pos: { x: number; y: number },
    sourceOperatorId?: string,
    sourceOperatorDefId?: string,
  ): void {
    if (unit.hp <= 0 || spec.amount <= 0 || !Number.isFinite(spec.amount)) return;
    const rule = getElementalInjuryRule(spec.type);
    if (isElementallyImmune(unit.def, spec.type)) {
      this.pendingEvents.push({
        type: 'status_immune',
        x: pos.x,
        y: pos.y,
        label: `${rule.label}免疫`,
      });
      return;
    }
    const resistance = resolveElementalResistance(unit.def, spec.type);
    const effectiveAmount = spec.amount * (1 - resistance);
    if (effectiveAmount <= 0) return;

    const existing = unit.elementalGauges[spec.type];
    if (existing && existing.burstRemaining > 0) return;

    const isEnemy = 'waypoints' in unit;
    const threshold = resolveElementalThreshold(
      unit.def,
      spec.type,
      isEnemy && isBossEnemyId(unit.def.id),
    );
    const gauge: ElementalGaugeState = existing
      ? { ...existing, threshold }
      : {
          type: spec.type,
          buildup: 0,
          threshold,
          decayDelayRemaining: 0,
          burstRemaining: 0,
          burstDuration: 0,
        };
    gauge.buildup = Math.min(threshold, gauge.buildup + effectiveAmount);
    gauge.decayDelayRemaining = Math.max(0, spec.decayDelay ?? rule.defaultDecayDelay);
    unit.elementalGauges[spec.type] = gauge;

    if (gauge.buildup >= gauge.threshold) {
      gauge.buildup = 0;
      gauge.decayDelayRemaining = 0;
      unit.buffs = unit.buffs.filter((b) => b.id !== rule.intermediateBuffId);

      const burstDuration = Math.max(0.1, spec.burstDuration ?? rule.defaultBurstDuration);
      gauge.burstRemaining = burstDuration;
      gauge.burstDuration = burstDuration;

      const burstBuff = buildElementalBurstBuff(rule, spec);
      const { filtered, resisted } = filterBuffForImmunities(burstBuff, unit.def);
      if (resisted.length > 0) {
        this.pendingEvents.push({
          type: 'status_immune',
          x: pos.x,
          y: pos.y,
          label: `${resisted.join('/')}免疫`,
        });
      }
      if (filtered) {
        this.applyBuffToUnit(unit, filtered, unit.def, pos, sourceOperatorId, sourceOperatorDefId);
      }

      let dealtInstant = false;
      if (rule.burstInstantDamage && rule.burstInstantDamage > 0 && unit.hp > 0) {
        const dmgType = rule.burstDamageType ?? 'true';
        const dmg = calculateMitigatedDamage({
          atk: rule.burstInstantDamage,
          damageType: dmgType,
          targetDef: dmgType === 'physical' ? unit.computedStats.def.final : 0,
          targetRes: dmgType === 'arts' ? unit.computedStats.res.final : 0,
          damageTakenMultiplier: getDamageTakenMultiplier(unit.buffs, dmgType),
        });
        if (dmg > 0) {
          dealtInstant = true;
          const prevHp = unit.hp;
          const { shieldAbsorbed } = this.applyShieldAndHpDamage(unit, dmg);
          if (isEnemy && prevHp > 0 && unit.hp <= 0) {
            this.markEnemyKill(unit.instanceId, sourceOperatorId, 'damage', sourceOperatorDefId);
          }
          this.pendingEvents.push({
            type: 'hit',
            x: pos.x,
            y: pos.y,
            amount: dmg,
            damageType: dmgType,
            isCrit: true,
            shieldAbsorbed: shieldAbsorbed > 0 ? shieldAbsorbed : undefined,
            targetId: unit.instanceId,
            sourceOperatorId,
          });
        }
      }

      this.pendingEvents.push({
        type: 'elemental_burst',
        element: spec.type,
        x: pos.x,
        y: pos.y,
        targetId: unit.instanceId,
        label: rule.burstLabel,
        color: rule.color,
        duration: burstDuration,
        resisted: !filtered && !dealtInstant ? true : undefined,
      });
    } else if (gauge.buildup > 0 && !unit.buffs.some((b) => b.id === rule.intermediateBuffId)) {
      this.applyBuffToUnit(unit, buildElementalIntermediateBuff(rule), unit.def, pos, sourceOperatorId, sourceOperatorDefId);
    }

    this.syncUnitShieldAndStatus(unit);
    if (isEnemy) {
      this.refreshEnemyStats(unit);
    } else {
      this.refreshOperatorStats(unit);
    }
  }

  private tickElementalGauges(unit: OperatorInstance | EnemyInstance, dt: number): void {
    const entries = Object.entries(unit.elementalGauges) as [ElementalInjuryType, ElementalGaugeState | undefined][];
    if (entries.length === 0) return;

    let buffRemoved = false;
    for (const [type, gauge] of entries) {
      if (!gauge) continue;
      const rule = getElementalInjuryRule(type);
      if (gauge.burstRemaining > 0) {
        gauge.burstRemaining = Math.max(0, gauge.burstRemaining - dt);
      } else if (gauge.buildup > 0) {
        if (gauge.decayDelayRemaining > 0) {
          gauge.decayDelayRemaining = Math.max(0, gauge.decayDelayRemaining - dt);
        } else {
          gauge.buildup = Math.max(0, gauge.buildup - rule.decayPerSec * dt);
        }
      }

      if (gauge.buildup <= 0 && gauge.burstRemaining <= 0) {
        const before = unit.buffs.length;
        unit.buffs = unit.buffs.filter((b) => b.id !== rule.intermediateBuffId);
        if (unit.buffs.length !== before) buffRemoved = true;
        delete unit.elementalGauges[type];
      }
    }

    if (buffRemoved) {
      this.syncUnitShieldAndStatus(unit);
      if ('waypoints' in unit) {
        this.refreshEnemyStats(unit);
      } else {
        this.refreshOperatorStats(unit);
      }
    }
  }

  private applySingleDotTick(
    unit: OperatorInstance | EnemyInstance,
    buff: BuffInstance,
    unitRes: number,
    pos: { x: number; y: number },
    enemyInstanceId?: string,
  ): void {
    if (!buff.effects.dotPerSec || unit.hp <= 0 || isUnitSleeping(unit.buffs)) return;
    const rawDot = Math.max(1, Math.round(buff.effects.dotPerSec * 0.5));
    const dotType = buff.effects.dotDamageType;
    const damageType = dotType === 'true' ? 'true' : 'arts';
    const dot = calculateMitigatedDamage({
      atk: rawDot,
      damageType,
      targetDef: 0,
      targetRes: dotType === 'arts' ? unitRes : 0,
      damageTakenMultiplier: getDamageTakenMultiplier(unit.buffs, damageType, true),
    });
    if (dot <= 0) return;
    const prevHp = unit.hp;
    const { shieldAbsorbed } = this.applyShieldAndHpDamage(unit, dot);
    if (enemyInstanceId && prevHp > 0 && unit.hp <= 0) {
      this.markEnemyKill(enemyInstanceId, buff.sourceOperatorId, 'burn', buff.sourceOperatorDefId);
    }
    this.pendingEvents.push({
      type: 'hit',
      x: pos.x,
      y: pos.y,
      amount: dot,
      damageType,
      shieldAbsorbed: shieldAbsorbed > 0 ? shieldAbsorbed : undefined,
      targetId: unit.instanceId,
    });
  }

  private syncSkillAuras(): void {
    const sources = this.phase === 'playing' ? this.operators.filter((op) =>
      op.hp > 0 && op.skills.some((skill) => skill.isActive && (skill.def.effects.allyAura || skill.def.effects.enemyAura)),
    ) : [];
    if (!sources.length && !this.hasAppliedSkillAuras) return;
    this.hasAppliedSkillAuras = sources.length > 0;

    const desired = new Map<OperatorInstance | EnemyInstance, Map<string, { buff: BuffDef; source: OperatorInstance }>>();
    for (const source of sources) {
      for (const skill of source.skills) {
        const range = skill.isActive && getSkillAuraRange(skill.def);
        if (!range) continue;
        const tiles = getOperatorAttackTiles(source.gridX, source.gridY, range, source.direction, this.stage.cols, this.stage.rows);
        const { allyAura, enemyAura } = skill.def.effects;
        const addAura = (unit: OperatorInstance | EnemyInstance, x: number, y: number, buff: BuffDef) => {
          const hit = 'waypoints' in unit
            ? isCircleInTileSet(x, y, getEnemyHitboxRadius(unit.def), tiles)
            : isPointInTileSet(x, y, tiles);
          if (unit.hp <= 0 || !hit) return;
          const key = `${SKILL_AURA_BUFF_PREFIX}${buff.id}`;
          const buffs = desired.get(unit) ?? new Map();
          if (!buffs.has(key)) buffs.set(key, { buff, source });
          desired.set(unit, buffs);
        };
        if (allyAura) for (const ally of this.operators) addAura(ally, ally.gridX, ally.gridY, allyAura);
        if (enemyAura) for (const enemy of this.enemies) addAura(enemy, enemy.x, enemy.y, enemyAura);
      }
    }

    for (const unit of [...this.operators, ...this.enemies]) {
      const auras = desired.get(unit);
      const previousCount = unit.buffs.length;
      for (let i = previousCount - 1; i >= 0; i--) {
        const { id } = unit.buffs[i];
        if (id.startsWith(SKILL_AURA_BUFF_PREFIX) && !auras?.has(id)) unit.buffs.splice(i, 1);
      }
      let changed = unit.buffs.length !== previousCount;
      const isEnemy = 'waypoints' in unit;
      const position = isEnemy ? { x: unit.x, y: unit.y } : { x: unit.gridX, y: unit.gridY };
      for (const [id, { buff, source }] of auras ?? []) {
        const applied = unit.buffs.find((item) => item.id === id);
        if (applied?.sourceOperatorId === source.instanceId) continue;
        const { filtered } = filterBuffForImmunities({ ...buff, id, duration: Infinity }, unit.def);
        if (!filtered) continue;
        this.applyBuffToUnit(unit, filtered, unit.def, position, source.instanceId, source.def.id);
        changed = true;
      }
      if (changed) {
        this.syncUnitShieldAndStatus(unit);
        if (isEnemy) this.refreshEnemyStats(unit);
        else this.refreshOperatorStats(unit);
      }
    }
  }

  private tickBuffList(
    unit: OperatorInstance | EnemyInstance,
    pos: { x: number; y: number },
    dt: number,
    unitRes = 0,
    enemyInstanceId?: string,
  ): void {
    for (let i = unit.buffs.length - 1; i >= 0; i--) {
      const buff = unit.buffs[i];
      buff.remaining -= dt;
      buff.tickTimer -= dt;

      while (buff.tickTimer <= 0 && buff.remaining > -0.001) {
        buff.tickTimer += 0.5;
        const hasFlatHot = Boolean(buff.effects.hotPerSec && buff.effects.hotPerSec > 0);
        const hasPctHot = Boolean(buff.effects.hotPctPerSec && buff.effects.hotPctPerSec > 0);
        if ((hasFlatHot || hasPctHot) && unit.hp > 0 && unit.hp < unit.maxHp) {
          const flatHeal = hasFlatHot ? Math.round(buff.effects.hotPerSec! * 0.5) : 0;
          const pctHeal = hasPctHot ? Math.round(unit.maxHp * buff.effects.hotPctPerSec! * 0.5) : 0;
          const heal = Math.max(1, flatHeal + pctHeal);
          unit.hp = Math.min(unit.maxHp, unit.hp + heal);
          this.pendingEvents.push({
            type: 'hit',
            x: pos.x,
            y: pos.y,
            amount: heal,
            damageType: 'heal',
          });
        }
        if (buff.effects.dotPerSec && unit.hp > 0 && !isUnitSleeping(unit.buffs)) {
          this.applySingleDotTick(unit, buff, unitRes, pos, enemyInstanceId);
        }
      }

      if (buff.remaining <= 0) {
        unit.buffs.splice(i, 1);
      }
    }
    this.syncUnitShieldAndStatus(unit);
  }

  private updateOperatorsTimersAndSkills(dt: number): void {
    for (const op of this.operators) {
      op.hitFlashTimer = Math.max(0, op.hitFlashTimer - dt);
      op.attackAnimTimer = Math.max(0, op.attackAnimTimer - dt);
      op.spawnAnimTimer = Math.max(0, op.spawnAnimTimer - dt);
      op.attackCooldown = Math.max(0, op.attackCooldown - dt);
      this.tickBuffList(op, { x: op.gridX, y: op.gridY }, dt, op.computedStats.res.final);
      this.tickElementalGauges(op, dt);

      const autoPaused = this.hasActiveNonAutoSkill(op);
      for (let i = 0; i < op.skills.length; i++) {
        const skill = op.skills[i];
        if (skill.chainCooldownRemaining && skill.chainCooldownRemaining > 0) {
          skill.chainCooldownRemaining = Math.max(0, skill.chainCooldownRemaining - dt);
        }
        if (skill.isActive) {
          const rate = skill.def.effects.costPerSec;
          if (op.hp > 0 && rate && rate > 0 && Number.isFinite(rate)) {
            const earned = (skill.costProgress ?? 0) + rate * Math.min(dt, skill.activeRemaining);
            const points = Math.floor(earned + 1e-8);
            skill.costProgress = Math.max(0, earned - points);
            if (points > 0) {
              const granted = Math.min(points, this.stage.maxCost - this.cost);
              if (granted > 0) {
                this.cost += granted;
                this.pendingEvents.push({ type: 'cost_gain', x: op.gridX, y: op.gridY, amount: granted });
              }
            }
          }
          if (skill.def.isPermanent) continue;
          skill.activeRemaining -= dt;
          if (skill.activeRemaining <= 0) {
            skill.isActive = false;
            skill.activeRemaining = 0;
          }
          continue;
        }
        if (skill.def.triggerType === 'auto' && autoPaused) continue;
        if (skill.def.spType === 'auto') {
          this.advanceSkillSpAmount(skill, dt);
        }
        if (skill.def.triggerType === 'auto') {
          this.tryTriggerReadyAutoSkill(op, i);
        }
      }

      const rt = this.getOrCreateTalentRuntime(op.instanceId);
      if (rt.seraCollisionSpCooldown > 0) {
        rt.seraCollisionSpCooldown = Math.max(0, rt.seraCollisionSpCooldown - dt);
      }
      if (rt.attackDotSpCooldown > 0) {
        rt.attackDotSpCooldown = Math.max(0, rt.attackDotSpCooldown - dt);
      }
      if (rt.puddingStacks > 0) {
        rt.puddingStackTimer = Math.max(0, rt.puddingStackTimer - dt);
        if (rt.puddingStackTimer <= 0) {
          rt.puddingStacks = 0;
        }
      }
      const heatMech = this.getTalentMechanic(op, 'cayenne-heat-stacks');
      if (heatMech) {
        const hasActiveSkill = op.skills.some((sk) => sk.isActive);
        if (rt.cayenneWhiteHotActive && hasActiveSkill) {
          // 白炽状态期间火候不衰减
        } else {
          if (!hasActiveSkill) {
            rt.cayenneWhiteHotActive = false;
          }
          if (rt.cayenneHeatStacks > 0) {
            if (rt.cayenneHeatDecayDelayTimer > 0) {
              rt.cayenneHeatDecayDelayTimer = Math.max(0, rt.cayenneHeatDecayDelayTimer - dt);
              if (rt.cayenneHeatDecayDelayTimer <= 0) {
                rt.cayenneHeatDecayTickTimer = heatMech.decayInterval ?? 2;
              }
            } else {
              rt.cayenneHeatDecayTickTimer -= dt;
              if (rt.cayenneHeatDecayTickTimer <= 0) {
                rt.cayenneHeatDecayTickTimer += heatMech.decayInterval ?? 2;
                rt.cayenneHeatStacks = Math.max(0, rt.cayenneHeatStacks - 1);
                this.setOrRemoveOperatorTalentBuff(
                  op,
                  rt.cayenneHeatStacks > 0
                    ? {
                        id: 'buff-talent-cayenne-heat',
                        label: `火候×${rt.cayenneHeatStacks}`,
                        stacks: { count: rt.cayenneHeatStacks, max: heatMech.maxStacks ?? 8 },
                        duration: Infinity,
                        color: '#F97316',
                        effects: {
                          aspdBonus: rt.cayenneHeatStacks * (heatMech.aspdPerStack ?? 3),
                          atkPct: rt.cayenneHeatStacks * (heatMech.atkPctPerStack ?? 0.02),
                        },
                      }
                    : null,
                  'buff-talent-cayenne-heat',
                );
              }
            }
          }
        }
      }

      this.refreshOperatorStats(op);
    }
  }

  private getOperatorUsedBlockCount(
    op: OperatorInstance,
    enemyMap: Map<string, EnemyInstance>,
  ): number {
    let used = 0;
    for (const eid of op.blockedEnemyIds) {
      const e = enemyMap.get(eid);
      if (e && e.hp > 0) {
        used += getEnemyBlockConsume(e.def);
      }
    }
    return used;
  }

  private resolveBlocking(): void {
    // Clear stale block references if enemy is gone, dead, unblockable, or operator cannot block
    const activeEnemyMap = new Map(this.enemies.map((e) => [e.instanceId, e]));
    const activeOpMap = new Map(this.operators.map((o) => [o.instanceId, o]));

    for (const op of this.operators) {
      if (!canUnitBlock(op.buffs) || op.computedStats.blockCount.final <= 0) {
        for (const eid of op.blockedEnemyIds) {
          const enemy = activeEnemyMap.get(eid);
          if (enemy && enemy.blockedByOperatorId === op.instanceId) {
            enemy.blockedByOperatorId = null;
          }
        }
        op.blockedEnemyIds = [];
        continue;
      }

      op.blockedEnemyIds = op.blockedEnemyIds.filter((eid) => {
        const e = activeEnemyMap.get(eid);
        const keep = Boolean(
          e && e.hp > 0 && e.blockedByOperatorId === op.instanceId && isEnemyBlockable(e),
        );
        if (e && !keep && e.blockedByOperatorId === op.instanceId) {
          e.blockedByOperatorId = null;
        }
        return keep;
      });

      // Dynamically shed trailing enemies if operator blockCount dropped below consumed slots
      let used = this.getOperatorUsedBlockCount(op, activeEnemyMap);
      const cap = op.computedStats.blockCount.final;
      while (used > cap && op.blockedEnemyIds.length > 0) {
        const droppedId = op.blockedEnemyIds.pop()!;
        const dropped = activeEnemyMap.get(droppedId);
        if (dropped) {
          if (dropped.blockedByOperatorId === op.instanceId) {
            dropped.blockedByOperatorId = null;
          }
          used -= getEnemyBlockConsume(dropped.def);
        }
      }
    }

    for (const enemy of this.enemies) {
      if (enemy.hp <= 0 || !isEnemyBlockable(enemy)) {
        if (enemy.blockedByOperatorId) {
          const prevBlocker = activeOpMap.get(enemy.blockedByOperatorId);
          if (prevBlocker) {
            prevBlocker.blockedEnemyIds = prevBlocker.blockedEnemyIds.filter(
              (id) => id !== enemy.instanceId,
            );
          }
          enemy.blockedByOperatorId = null;
        }
        continue;
      }

      // Keep existing block if blocker still alive, able to block, and close enough
      if (enemy.blockedByOperatorId) {
        const blocker = activeOpMap.get(enemy.blockedByOperatorId);
        if (
          blocker &&
          blocker.hp > 0 &&
          canUnitBlock(blocker.buffs) &&
          blocker.blockedEnemyIds.includes(enemy.instanceId) &&
          distanceBetween(enemy.x, enemy.y, blocker.gridX, blocker.gridY) <=
            Math.max(0.65, enemy.def.blockRecoverRadius ?? 0)
        ) {
          continue;
        }
        if (blocker) {
          blocker.blockedEnemyIds = blocker.blockedEnemyIds.filter(
            (id) => id !== enemy.instanceId,
          );
        }
        enemy.blockedByOperatorId = null;
      }

      // Try to find an available ground operator with enough free block slots (respecting blockConsume)
      const neededBlock = getEnemyBlockConsume(enemy.def);
      const recoverRadius = enemy.def.blockRecoverRadius ?? 0.45;
      const candidates = this.operators
        .filter((op) => {
          if (op.hp <= 0 || !canUnitBlock(op.buffs)) return false;
          const freeBlock =
            op.computedStats.blockCount.final -
            this.getOperatorUsedBlockCount(op, activeEnemyMap);
          return (
            freeBlock >= neededBlock &&
            distanceBetween(enemy.x, enemy.y, op.gridX, op.gridY) <= recoverRadius
          );
        })
        .sort((a, b) => b.deployOrder - a.deployOrder);

      if (candidates.length > 0) {
        const blocker = candidates[0];
        enemy.blockedByOperatorId = blocker.instanceId;
        blocker.blockedEnemyIds.push(enemy.instanceId);
      }
    }

    for (const op of this.operators) {
      const guardMech = this.getTalentMechanic(op, 'croissant-guard-cost');
      if (!guardMech) continue;
      const rt = this.getOrCreateTalentRuntime(op.instanceId);
      const isBlocking = op.blockedEnemyIds.length > 0;
      this.setOrRemoveOperatorTalentBuff(
        op,
        isBlocking
          ? {
              id: 'buff-talent-croissant-guard',
              label: '传菜守门',
              duration: Infinity,
              color: '#F59E0B',
              effects: {
                defPct: guardMech.blockDefPct ?? 0.18,
                aspdBonus: guardMech.blockAspdBonus ?? 15,
              },
            }
          : null,
        'buff-talent-croissant-guard',
      );
      const maxPerDeploy = guardMech.blockCostMaxPerDeploy ?? 4;
      for (const eid of op.blockedEnemyIds) {
        if (rt.croissantCostGainedCount >= maxPerDeploy) break;
        if (rt.croissantTaxedEnemyIds.has(eid)) continue;
        rt.croissantTaxedEnemyIds.add(eid);
        rt.croissantCostGainedCount += 1;
        const gain = guardMech.blockCostGain ?? 1;
        this.cost = Math.min(this.stage.maxCost, this.cost + gain);
        this.pendingEvents.push({
          type: 'cost_gain',
          x: op.gridX,
          y: op.gridY,
          amount: gain,
        });
      }
    }
  }

  private computeScaledWindup(baseWindup: number, aspd: number): number {
    return (baseWindup * 100) / Math.max(20, aspd);
  }

  private getDefaultOperatorWindup(def: OperatorDef): number {
    if (def.attackWindup !== undefined) return def.attackWindup;
    return def.role === 'vanguard' || def.role === 'defender' || def.role === 'guard' ? 0.25 : 0.2;
  }

  private getDefaultOperatorProjectileSpeed(def: OperatorDef): number {
    if (def.projectileSpeed !== undefined) return def.projectileSpeed;
    if (def.role === 'sniper') return 9.5;
    if (def.damageType === 'heal') return 8.5;
    return 7.5;
  }

  private getDefaultEnemyWindup(def: EnemyDef): number {
    if (def.attackWindup !== undefined) return def.attackWindup;
    return def.attackRange > 0 ? 0.2 : 0.22;
  }

  private clearOperatorWindup(op: OperatorInstance): void {
    op.attackState = 'idle';
    op.windupRemaining = 0;
    op.windupDuration = 0;
    op.windupTargetIds = [];
    op.windupSkillId = undefined;
  }

  private clearEnemyWindup(enemy: EnemyInstance): void {
    enemy.attackState = 'idle';
    enemy.windupRemaining = 0;
    enemy.windupDuration = 0;
    enemy.windupTargetId = null;
    enemy.windupIsRanged = false;
  }

  private spawnProjectile(spec: Omit<ProjectileEntity, 'id'>): void {
    this.projectiles.push({
      id: `proj-${++this.instanceSeq}`,
      ...spec,
    });
  }

  private updateStealthAndCamouflageState(): void {
    this.revealedEnemyIds = computeRevealedEnemyIds(
      this.operators,
      this.enemies,
      this.stage.cols,
      this.stage.rows,
    );
    for (const enemy of this.enemies) {
      const previouslyRevealed = enemy.isRevealed;
      enemy.isRevealed = !enemy.def.isStealth || this.revealedEnemyIds.has(enemy.instanceId);
      if (!enemy.def.isStealth || !enemy.isRevealed || enemy.hp <= 0) continue;
      if (!previouslyRevealed) this.emitEnemyCue(enemy, 'reveal');
    }
    for (const op of this.operators) {
      op.isCamouflaged = isOperatorCamouflaged(op);
    }
  }

  private updateEnemies(dt: number): void {
    for (const enemy of this.enemies) {
      if (enemy.hp <= 0) continue;

      enemy.hitFlashTimer = Math.max(0, enemy.hitFlashTimer - dt);
      enemy.attackAnimTimer = Math.max(0, enemy.attackAnimTimer - dt);
      enemy.attackCooldown = Math.max(0, enemy.attackCooldown - dt);
      enemy.attackPauseTimer = Math.max(0, enemy.attackPauseTimer - dt);
      enemy.postCastRushRemaining = Math.max(0, enemy.postCastRushRemaining - dt);
      if (enemy.postCastRushRemaining <= 0) {
        enemy.postCastRushSpeedMultiplier = 1;
      }
      enemy.isAttackingRanged = false;
      this.tickBuffList(
        enemy,
        { x: enemy.x, y: enemy.y },
        dt,
        enemy.computedStats.res.final,
        enemy.instanceId,
      );
      this.tickElementalGauges(enemy, dt);
      this.refreshEnemyStats(enemy);
      this.updateEnemyAura(enemy, dt);
      const castingSkill = this.updateEnemySkills(enemy, dt);
      if (enemy.hp <= 0) continue;
      if (enemy.hp > 0 && enemy.displacementRemaining > 0) {
        this.clearEnemyWindup(enemy);
        const stepRes = advanceDisplacementStep({
          x: enemy.x,
          y: enemy.y,
          vx: enemy.displacementVx,
          vy: enemy.displacementVy,
          remainingDistance: enemy.displacementDistanceRemaining,
          remainingTime: enemy.displacementRemaining,
          dt,
          isFlying: enemy.def.isFlying,
          cols: this.stage.cols,
          rows: this.stage.rows,
          isTileBlocked: (gx, gy) => this.isGroundMovementBlocked(gx, gy),
          getTileType: (gx, gy) => this.stage.tiles[gy]?.[gx],
        });
        enemy.x = stepRes.x;
        enemy.y = stepRes.y;
        enemy.displacementDistanceRemaining = stepRes.remainingDistance;
        enemy.displacementRemaining = stepRes.remainingTime;
        if (stepRes.finished) {
          enemy.displacementVx = 0;
          enemy.displacementVy = 0;
        }
        if (stepRes.hitWall || stepRes.enteredPit) {
          const displacer = this.enemyLastDisplacer.get(enemy.instanceId);
          if (displacer && !displacer.collisionProcessed) {
            displacer.collisionProcessed = true;
            const seraOp = this.operators.find((o) => o.instanceId === displacer.operatorId);
            const seraMech = seraOp
              ? this.getTalentMechanic(seraOp, 'sera-terrain-collision')
              : undefined;
            if (seraOp && seraMech) {
              if (stepRes.hitWall && enemy.hp > 0) {
                const collisionAtk = Math.round(
                  seraOp.computedStats.atk.final * (seraMech.collisionAtkRatio ?? 0.45),
                );
                const colDmg = calculateMitigatedDamage({
                  atk: collisionAtk,
                  damageType: 'physical',
                  targetDef: enemy.computedStats.def.final,
                  targetRes: enemy.computedStats.res.final,
                  fragile: Math.max(getMaxFragileFromBuffs(enemy.buffs), this.getMintAuraFragileForEnemy(enemy)),
                  physicalFragile: getMaxPhysicalFragileFromBuffs(enemy.buffs),
                });
                const prevHp = enemy.hp;
                const { shieldAbsorbed } = this.applyShieldAndHpDamage(enemy, colDmg);
                if (prevHp > 0 && enemy.hp <= 0) {
                  this.markEnemyKill(enemy.instanceId, seraOp.instanceId, 'damage');
                }
                this.pendingEvents.push({
                  type: 'hit',
                  x: enemy.x,
                  y: enemy.y,
                  amount: colDmg,
                  damageType: 'physical',
                  isCrit: true,
                  shieldAbsorbed: shieldAbsorbed > 0 ? shieldAbsorbed : undefined,
                  targetId: enemy.instanceId,
                  sourceOperatorId: seraOp.instanceId,
                });
              }
              const seraRt = this.getOrCreateTalentRuntime(seraOp.instanceId);
              if (seraRt.seraCollisionSpCooldown <= 0) {
                this.grantFlatSkillSp(seraOp, seraMech.collisionSpGain ?? 1);
                seraRt.seraCollisionSpCooldown = seraMech.collisionSpCooldown ?? 1.5;
              }
            }
          }
        }
        if (stepRes.enteredPit) {
          enemy.hp = 0;
          enemy.shield = 0;
          enemy.baseShield = 0;
          const pitDisplacer = this.enemyLastDisplacer.get(enemy.instanceId);
          this.markEnemyKill(enemy.instanceId, pitDisplacer?.operatorId, 'pit');
          this.pendingEvents.push({
            type: 'pit_kill',
            enemyId: enemy.instanceId,
            x: enemy.x,
            y: enemy.y,
            color: enemy.def.visual.primaryColor,
          });
          continue;
        }
        enemy.remainingDistance = computeRemainingRouteDistance(
          enemy.x,
          enemy.y,
          enemy.waypoints,
          enemy.nextWaypointIndex,
        );
        continue;
      }
      if (enemy.hp <= 0 || !canUnitAttack(enemy.buffs)) {
        this.clearEnemyWindup(enemy);
        continue;
      }

      if (enemy.waypointWaitRemaining > 0 && canUnitMove(enemy.buffs)) {
        enemy.waypointWaitRemaining = Math.max(0, enemy.waypointWaitRemaining - dt);
      }

      // 正在预警/施放主动技能：站定不动，普攻与移动全部让位给技能
      if (castingSkill) {
        this.clearEnemyWindup(enemy);
        enemy.isAttackingRanged = false;
        continue;
      }

      // Active windup stage (can be canceled if target retreats/dies/gains camouflage or blocker breaks)
      if (enemy.attackState === 'windup') {
        const target = this.operators.find((o) => o.instanceId === enemy.windupTargetId);
        const stillValid =
          target &&
          target.hp > 0 &&
          (!enemy.windupIsRanged
            ? enemy.blockedByOperatorId === target.instanceId && !isOperatorUntargetable(target)
            : isOperatorTargetableByEnemy(enemy, target, 0.2));

        if (!stillValid || !target) {
          this.clearEnemyWindup(enemy);
          enemy.attackAnimTimer = 0;
          enemy.attackPauseTimer = 0;
          continue;
        }

        enemy.facingLeft = target.gridX < enemy.x;
        if (enemy.windupIsRanged) {
          enemy.isAttackingRanged = true;
        }
        enemy.windupRemaining -= dt;
        if (enemy.windupRemaining > 0) {
          continue;
        }

        const overshoot = Math.max(-dt, enemy.windupRemaining);
        const windupDur = enemy.windupDuration;
        const isRanged = enemy.windupIsRanged;
        this.clearEnemyWindup(enemy);
        enemy.attackCooldown = Math.max(
          0.02,
          enemy.computedStats.attackInterval - windupDur + overshoot,
        );
        this.pendingEvents.push({ type: 'enemy_attack_release', enemyInstanceId: enemy.instanceId, enemyDefId: enemy.def.id });

        const enemyPen = this.getEnemyPenetration(enemy);
        if (isRanged) {
          enemy.attackPauseTimer = 0.2;
          this.spawnProjectile({
            kind: 'enemy_attack',
            sourceInstanceId: enemy.instanceId,
            sourceEnemyDefId: enemy.def.id,
            targetInstanceId: target.instanceId,
            x: enemy.x,
            y: enemy.y,
            startX: enemy.x,
            startY: enemy.y,
            targetX: target.gridX,
            targetY: target.gridY,
            speed: enemy.def.projectileSpeed ?? 6.5,
            damage: enemy.computedStats.atk.final,
            damageType: enemy.def.damageType,
            color: enemy.def.visual.secondaryColor,
            defPenFlat: enemyPen.defPenFlat,
            defPenPct: enemyPen.defPenPct,
            resPenFlat: enemyPen.resPenFlat,
            resPenPct: enemyPen.resPenPct,
            onHitBuffs: enemy.def.onHitBuff ? [enemy.def.onHitBuff] : undefined,
            onHitElemental: enemy.def.onHitElemental ? [enemy.def.onHitElemental] : undefined,
          });
        } else {
          this.resolveEnemyHit(
            enemy.computedStats.atk.final,
            enemy.def.damageType,
            enemy.def.onHitBuff ? [enemy.def.onHitBuff] : undefined,
            target,
            false,
            enemyPen,
            enemy.def.id,
            enemy,
            enemy.def.onHitElemental ? [enemy.def.onHitElemental] : undefined,
          );
        }
        continue;
      }

      // Case 1: Blocked by a ground operator -> use TargetSelection matrix (supports ignoreBlockRangedTarget)
      if (enemy.blockedByOperatorId) {
        const blocker = this.operators.find((o) => o.instanceId === enemy.blockedByOperatorId);
        if (blocker && blocker.hp > 0) {
          const chosen = selectEnemyTarget(enemy, this.operators);
          enemy.facingLeft = (chosen ?? blocker).gridX < enemy.x;
          if (chosen && enemy.attackCooldown <= 0) {
            const isRangedShot =
              enemy.def.attackRange > 0 && chosen.instanceId !== enemy.blockedByOperatorId;
            const windup = this.computeScaledWindup(
              this.getDefaultEnemyWindup(enemy.def),
              enemy.computedStats.aspd.final,
            );
            enemy.attackState = 'windup';
            enemy.windupDuration = windup;
            enemy.windupRemaining = windup;
            enemy.windupTargetId = chosen.instanceId;
            enemy.windupIsRanged = isRangedShot;
            enemy.isAttackingRanged = isRangedShot;
            enemy.attackAnimTimer = Math.max(0.18, windup);
            this.emitEnemyCue(enemy, 'windup');
          }
          continue;
        }
      }

      // Case 2: Ranged / flying enemy pauses briefly right after releasing shot, marches between cooldowns
      // (During postCastRush, skip ranged shots & pauses so stunned-blocker breakthroughs move smoothly forward)
      if (enemy.postCastRushRemaining <= 0 && enemy.attackPauseTimer > 0) {
        enemy.isAttackingRanged = true;
        continue;
      }

      if (enemy.postCastRushRemaining <= 0 && enemy.def.attackRange > 0 && enemy.attackCooldown <= 0) {
        const target = selectEnemyTarget(enemy, this.operators);
        if (target) {
          const windup = this.computeScaledWindup(
            this.getDefaultEnemyWindup(enemy.def),
            enemy.computedStats.aspd.final,
          );
          enemy.attackState = 'windup';
          enemy.windupDuration = windup;
          enemy.windupRemaining = windup;
          enemy.windupTargetId = target.instanceId;
          enemy.windupIsRanged = true;
          enemy.isAttackingRanged = true;
          enemy.facingLeft = target.gridX < enemy.x;
          enemy.attackAnimTimer = Math.max(0.18, windup);
          this.emitEnemyCue(enemy, 'windup');
          continue;
        }
      }

      // Case 3: Move along route waypoints (respecting slow & bind/control states)
      if (canUnitMove(enemy.buffs) && enemy.waypointWaitRemaining <= 0 && enemy.nextWaypointIndex < enemy.waypoints.length) {
        const previous = { x: enemy.x, y: enemy.y };
        const targetWp = enemy.waypoints[enemy.nextWaypointIndex];
        const dx = targetWp.x - enemy.x;
        const dy = targetWp.y - enemy.y;
        const dist = Math.hypot(dx, dy);
        const rushMult = enemy.postCastRushRemaining > 0 ? enemy.postCastRushSpeedMultiplier : 1;
        const stepDist = enemy.computedStats.moveSpeed.final * rushMult * dt;

        if (Math.abs(dx) > 0.01) {
          enemy.facingLeft = dx < 0;
        }

        if (dist <= stepDist) {
          enemy.x = targetWp.x;
          enemy.y = targetWp.y;
          enemy.nextWaypointIndex += 1;
        } else if (dist > 0) {
          enemy.x += (dx / dist) * stepDist;
          enemy.y += (dy / dist) * stepDist;
        }

        while (
          enemy.remainingCheckpoints.length > 0 &&
          movementReachedCheckpoint(previous, enemy, enemy.remainingCheckpoints[0])
        ) {
          const checkpoint = enemy.remainingCheckpoints.shift()!;
          const waitSec = enemy.remainingCheckpointWaits.shift() ?? 0;
          if (waitSec > 0) {
            enemy.x = checkpoint.x;
            enemy.y = checkpoint.y;
            enemy.waypointWaitRemaining = waitSec;
            break;
          }
        }

        enemy.remainingDistance = computeRemainingRouteDistance(
          enemy.x,
          enemy.y,
          enemy.waypoints,
          enemy.nextWaypointIndex,
        );
      }
    }
  }

  /* ======================================================================== *
   * 敌方主动技能与常驻光环
   *
   * 设计约定：
   * - 主动技能由数据（EnemyDef.activeSkills）驱动，引擎只负责冷却、前摇、
   *   结算与事件；新增首领不需要再改战斗循环。
   * - 每次施放都先发 windup 事件（画预警圈），落地时再发 cast 事件，
   *   保证「玩家看得见」而不是背后偷偷掉血。
   * - 前摇期间敌人站定不普攻、不移动，这就是玩家读条与反打的窗口。
   * ======================================================================== */

  /** 常驻光环：按 0.25 秒节拍给圈内干员挂减益，离开后自动失效。 */
  private updateEnemyAura(enemy: EnemyInstance, dt: number): void {
    const aura = enemy.def.aura;
    if (!aura) return;
    // 由护盾维持的光环：盾一破立刻崩解，把「打穿护盾」变成玩家的输出窗口。
    if (aura.requiresShield && enemy.shield <= 0) {
      if (enemy.auraActive) {
        enemy.auraActive = false;
        this.emitEnemyAuraEvent(enemy, 'collapse');
      }
      return;
    }
    if (!enemy.auraActive) {
      enemy.auraActive = true;
      if (aura.requiresShield) this.emitEnemyAuraEvent(enemy, 'restore');
    }
    enemy.auraTimer = Math.max(0, enemy.auraTimer - dt);
    if (enemy.auraTimer > 0) return;
    enemy.auraTimer = 0.25;
    const buff: BuffDef = { ...aura.debuff, duration: Math.max(aura.debuff.duration, 0.45) };
    for (const op of this.operators) {
      if (op.hp <= 0 || isOperatorUntargetable(op)) continue;
      if (distanceBetween(enemy.x, enemy.y, op.gridX, op.gridY) > aura.radius) continue;
      this.applyBuffToUnit(op, buff, op.def, { x: op.gridX, y: op.gridY });
      this.refreshOperatorStats(op);
    }
  }

  private emitEnemyAuraEvent(enemy: EnemyInstance, phase: 'collapse' | 'restore'): void {
    const aura = enemy.def.aura;
    if (!aura) return;
    this.pendingEvents.push({
      type: 'enemy_aura',
      phase,
      enemyInstanceId: enemy.instanceId,
      enemyDefId: enemy.def.id,
      label: aura.debuff.label,
      x: enemy.x,
      y: enemy.y,
      color: aura.color,
      radius: aura.radius,
    });
  }

  /** 推进主动技能的冷却与前摇；返回 true 表示本 tick 敌人被技能占用。 */
  private updateEnemySkills(enemy: EnemyInstance, dt: number): boolean {
    const skills = enemy.def.activeSkills;
    if (!skills || skills.length === 0) return false;
    // 统一走公共判定：眩晕 / 睡眠 / 浮空 / 冻结都算「无法发动技能」。
    // 冻结不清空阻挡、也不清空已激活技能的计时，所以这里只是提前返回，
    // 冷却与已开始的前摇都保持原样，解冻后接着走。
    if (!canUnitCastSkill(enemy.buffs)) return false;

    let casting = false;
    for (let i = 0; i < skills.length; i += 1) {
      const def = skills[i];
      const state = enemy.skillStates[i];
      if (!state) continue;

      if (state.windupRemaining > 0) {
        casting = true;
        state.windupRemaining -= dt;
        if (state.windupRemaining <= 0) {
          state.windupRemaining = 0;
          this.resolveEnemySkill(enemy, def, state);
        }
        continue;
      }

      // 阶段切换：血量跌破阈值时立刻把冷却清零（每档只触发一次）
      if (def.hpTriggers?.length) {
        const ratio = enemy.maxHp > 0 ? enemy.hp / enemy.maxHp : 0;
        for (const threshold of def.hpTriggers) {
          if (ratio > threshold || state.triggered.includes(threshold)) continue;
          state.triggered.push(threshold);
          state.cooldown = 0;
        }
      }

      if (!Number.isFinite(state.cooldown)) continue;
      state.cooldown = Math.max(0, state.cooldown - dt);
      if (state.cooldown > 0) continue;

      if (this.beginEnemySkill(enemy, def, state)) {
        casting = true;
      } else {
        // 条件不满足（圈内没有干员 / 护盾已满）：保持待发，下一 tick 继续判定
        state.cooldown = 0;
      }
    }
    return casting;
  }

  private beginEnemySkill(
    enemy: EnemyInstance,
    def: EnemyActiveSkill,
    state: EnemySkillRuntime,
  ): boolean {
    if (def.kind === 'barrage') {
      const spec = def.barrage;
      if (!spec) return false;
      const points = this.pickBarragePoints(enemy, spec);
      if (!points) return false;
      state.points = points;
      state.windupRemaining = Math.max(0.05, def.windup);
      this.emitEnemySkillEvent(enemy, def, 'windup', points, spec.radius, def.windup);
      return true;
    }
    if (def.kind === 'selfBuff') {
      const spec = def.selfBuff;
      if (!spec) return false;
      const shieldFull = spec.shield ? enemy.shield >= spec.shield.cap - 0.5 : true;
      if (shieldFull && !spec.buff) return false;
      state.points = [];
      state.windupRemaining = Math.max(0.05, def.windup);
      this.emitEnemySkillEvent(enemy, def, 'windup', [], 0, def.windup);
      return true;
    }
    return false;
  }

  /** 计算落点：以自身为圆心时是冲击环，否则围绕索敌目标撒点。 */
  private pickBarragePoints(enemy: EnemyInstance, spec: EnemyBarrageSpec): GridPos[] | null {
    const targetable = (op: OperatorInstance): boolean => {
      if (op.hp <= 0 || isOperatorUntargetable(op) || isOperatorCamouflaged(op)) return false;
      if (spec.canHitHighGround === false && this.stage.tiles[op.gridY]?.[op.gridX] === 'high') return false;
      return true;
    };

    if (spec.selfCentered) {
      const reach = Math.max(spec.radius, spec.scatter + spec.radius * 0.65);
      const inRing = this.operators.some(
        (op) => targetable(op) && distanceBetween(enemy.x, enemy.y, op.gridX, op.gridY) <= reach,
      );
      if (!inRing) return null;
      const blocker = this.operators.find(
        (op) => op.instanceId === enemy.blockedByOperatorId && targetable(op),
      );
      const points: GridPos[] = [
        blocker ? { x: blocker.gridX, y: blocker.gridY } : { x: enemy.x, y: enemy.y },
      ];
      const ringCount = Math.max(0, spec.count - 1);
      for (let i = 0; i < ringCount; i += 1) {
        const angle = (Math.PI * 2 * i) / ringCount + this.rng() * 0.25;
        const dist = spec.scatter * (0.65 + this.rng() * 0.30);
        points.push({ x: enemy.x + Math.cos(angle) * dist, y: enemy.y + Math.sin(angle) * dist });
      }
      return points;
    }

    const reach = Math.max(spec.castRange, 1);
    const distOf = (op: OperatorInstance) => distanceBetween(enemy.x, enemy.y, op.gridX, op.gridY);
    const blocker = this.operators.find(
      (op) => op.instanceId === enemy.blockedByOperatorId && targetable(op),
    );
    const anchor =
      blocker ??
      this.operators
        .filter((op) => targetable(op) && distOf(op) <= reach)
        .sort((a, b) => distOf(a) - distOf(b))[0];
    if (!anchor) return null;

    const points: GridPos[] = [];
    for (let i = 0; i < spec.count; i += 1) {
      if (i === 0 || spec.scatter <= 0) {
        points.push({ x: anchor.gridX, y: anchor.gridY });
        continue;
      }
      const angle = this.rng() * Math.PI * 2;
      const dist = Math.sqrt(this.rng()) * spec.scatter;
      points.push({ x: anchor.gridX + Math.cos(angle) * dist, y: anchor.gridY + Math.sin(angle) * dist });
    }
    return points;
  }

  private resolveEnemySkill(enemy: EnemyInstance, def: EnemyActiveSkill, state: EnemySkillRuntime): void {
    state.castCount += 1;

    if (def.kind === 'barrage' && def.barrage) {
      const spec = def.barrage;
      const points = state.points.length > 0 ? state.points : [{ x: enemy.x, y: enemy.y }];
      const rawAtk = Math.max(1, Math.round(enemy.computedStats.atk.final * spec.damageRatio));
      const penetration = this.getEnemyPenetration(enemy);
      const hitBuffs = spec.onHitBuff ? [spec.onHitBuff] : undefined;
      const hitElemental = spec.onHitElemental ? [spec.onHitElemental] : undefined;
      // 一次轰炸对同一个干员只结算一次，避免多圈重叠时伤害成倍翻车
      for (const op of this.operators) {
        if (op.hp <= 0 || isOperatorUntargetable(op)) continue;
        if (spec.canHitHighGround === false && this.stage.tiles[op.gridY]?.[op.gridX] === 'high') continue;
        const inside = points.some(
          (point) => distanceBetween(point.x, point.y, op.gridX, op.gridY) <= spec.radius,
        );
        if (!inside) continue;
        this.resolveEnemyHit(
          rawAtk,
          enemy.def.damageType,
          hitBuffs,
          op,
          false,
          penetration,
          enemy.def.id,
          enemy,
          hitElemental,
        );
      }
      this.emitEnemySkillEvent(enemy, def, 'cast', points, spec.radius, 0);
    } else if (def.kind === 'selfBuff' && def.selfBuff) {
      const spec = def.selfBuff;
      if (spec.buff) {
        this.applyBuffToUnit(enemy, spec.buff, enemy.def, { x: enemy.x, y: enemy.y });
        this.refreshEnemyStats(enemy);
      }
      if (spec.shield) {
        const cap = Math.max(0, spec.shield.cap);
        enemy.baseShield = Math.min(cap, enemy.baseShield + Math.max(0, spec.shield.amount));
        this.syncUnitShieldAndStatus(enemy);
      }
      this.emitEnemySkillEvent(enemy, def, 'cast', [], 0, 0);
    }

    if (def.postCastRush && def.postCastRush.duration > 0) {
      enemy.postCastRushRemaining = def.postCastRush.duration;
      enemy.postCastRushSpeedMultiplier = Math.max(0.1, def.postCastRush.speedMultiplier ?? 1);
      enemy.attackPauseTimer = 0;
    }

    state.points = [];
    state.cooldown = Math.max(0.5, def.cooldown * this.enemySkillCooldownScale());
  }

  /**
   * 突袭等挑战规则可以整体压缩敌方技能冷却（enemySkillCooldownMultiplier）。
   *
   * 注意：普通关的 StageDef 上也带着 challengeRule（它描述的是「突袭变体」的规则），
   * 所以这里必须和 buildChallengeStageModifiers 一样，只在 stageKind === 'challenge'
   * 时才读取，否则普通难度的 Boss 会跟着突袭规则一起缩短冷却。
   */
  private enemySkillCooldownScale(): number {
    if (this.stage.stageKind !== 'challenge') return 1;
    return Math.max(0.25, this.stage.challengeRule?.enemySkillCooldownMultiplier ?? 1);
  }

  private emitEnemySkillEvent(
    enemy: EnemyInstance,
    def: EnemyActiveSkill,
    phase: 'windup' | 'cast',
    points: GridPos[],
    radius: number,
    duration: number,
  ): void {
    this.pendingEvents.push({
      type: 'enemy_skill',
      phase,
      kind: def.kind,
      skillId: def.id,
      skillName: def.name,
      enemyInstanceId: enemy.instanceId,
      enemyDefId: enemy.def.id,
      x: enemy.x,
      y: enemy.y,
      color: def.color,
      points: points.map((p) => ({ ...p })),
      radius,
      duration,
    });
  }

  private getOperatorPenetration(op: OperatorInstance, nextAttack?: SkillDef): Required<PenetrationSpec> {
    const member = this.memberMap.get(op.def.id);
    const effectiveElite = member?.overrides?.elite ?? 2;
    const talentSpecs = (op.def.talents ?? [])
      .filter((t) => effectiveElite >= t.unlockElite && t.effects)
      .map((t) => ({
        defPenPct: t.effects?.defPenPct,
        resPenFlat: t.effects?.resPenFlat,
      }));
    const activeSkillSpecs = op.skills
      .filter((sk) => sk.isActive)
      .map((sk) => sk.def.effects);
    const buffSpecs = op.buffs.map((b) => b.effects);
    return mergePenetration(op.def, ...talentSpecs, ...activeSkillSpecs, ...buffSpecs, nextAttack?.effects ?? {});
  }

  private getOperatorDodgeChance(op: OperatorInstance, kind: 'physical' | 'arts'): number {
    const base = kind === 'physical' ? op.def.physicalDodge ?? 0 : op.def.artsDodge ?? 0;
    let skillBest = 0;
    for (const sk of op.skills) {
      if (!sk.isActive) continue;
      const val = kind === 'physical' ? sk.def.effects.physicalDodge : sk.def.effects.artsDodge;
      if (val && val > skillBest) skillBest = val;
    }
    return combineDodgeChances(base, skillBest, op.buffs, kind);
  }

  private getEnemyPenetration(enemy: EnemyInstance): Required<PenetrationSpec> {
    return mergePenetration(enemy.def, ...enemy.buffs.map((b) => b.effects));
  }

  private getEnemyDodgeChance(enemy: EnemyInstance, kind: 'physical' | 'arts'): number {
    const base = kind === 'physical' ? enemy.def.physicalDodge ?? 0 : enemy.def.artsDodge ?? 0;
    return combineDodgeChances(base, 0, enemy.buffs, kind);
  }

  private resolveEnemyHit(
    rawAtk: number,
    damageType: 'physical' | 'arts' | 'true',
    onHitBuffs: BuffDef[] | undefined,
    target: OperatorInstance,
    viaProjectile: boolean,
    penetration?: PenetrationSpec,
    sourceEnemyDefId?: string,
    attacker?: EnemyInstance,
    onHitElemental?: ElementalBuildupSpec[],
  ): void {
    if (isOperatorUntargetable(target)) return;
    this.refreshOperatorStats(target);

    const dodgeChance =
      damageType === 'true' ? 0 : this.getOperatorDodgeChance(target, damageType);
    if (shouldDodgeAttack(damageType, dodgeChance, this.rng)) {
      this.pendingEvents.push({
        type: 'dodge',
        x: target.gridX,
        y: target.gridY,
        targetId: target.instanceId,
        damageType,
      });
      return;
    }

    const fragile = getMaxFragileFromBuffs(target.buffs);
    const baseDamage = calculateMitigatedDamage({
      atk: rawAtk,
      damageType,
      targetDef: target.computedStats.def.final,
      targetRes: target.computedStats.res.final,
      penetration,
      fragile,
      physicalFragile: getMaxPhysicalFragileFromBuffs(target.buffs),
      artsFragile: getMaxArtsFragileFromBuffs(target.buffs),
      damageTakenMultiplier: getDamageTakenMultiplier(target.buffs, damageType),
    });
    const dmgCtx = {
      side: 'operator' as const,
      targetOperator: target,
      amount: baseDamage,
      damageType,
      cancel: false,
    };
    this.hookBus.emit('onTakeDamage', dmgCtx);
    if (dmgCtx.cancel || dmgCtx.amount <= 0) return;

    const damage = dmgCtx.amount;
    const hadShield = target.shield > 0;
    const { shieldAbsorbed } = this.applyShieldAndHpDamage(target, damage);
    target.hitFlashTimer = 0.14;

    if (onHitBuffs && onHitBuffs.length > 0) {
      for (const buff of onHitBuffs) {
        this.applyBuffToUnit(target, buff, target.def, {
          x: target.gridX,
          y: target.gridY,
        });
      }
      this.refreshOperatorStats(target);
    }

    if (target.hp > 0 && onHitElemental && onHitElemental.length > 0) {
      for (const spec of onHitElemental) {
        this.applyElementalBuildup(target, spec, {
          x: target.gridX,
          y: target.gridY,
        });
      }
    }

    this.grantSkillSp(target, 'hit');

    if (target.hp > 0) this.applyHitRetaliation(target, attacker, hadShield);

    const puddingMech = this.getTalentMechanic(target, 'pudding-hit-shell');
    if (puddingMech) {
      const rt = this.getOrCreateTalentRuntime(target.instanceId);
      rt.puddingHitsTaken += 1;
      const needed = puddingMech.hitsPerTrigger ?? 4;
      if (rt.puddingHitsTaken >= needed) {
        rt.puddingHitsTaken -= needed;
        this.grantFlatSkillSp(target, puddingMech.spGainPerTrigger ?? 1);
        const maxStacks = puddingMech.maxStacks ?? 5;
        rt.puddingStacks = Math.min(maxStacks, rt.puddingStacks + 1);
        rt.puddingStackTimer = puddingMech.stackDuration ?? 8;
        this.setOrRemoveOperatorTalentBuff(
          target,
          {
            id: 'buff-talent-pudding-shell',
            label: `焦糖硬壳×${rt.puddingStacks}`,
            stacks: { count: rt.puddingStacks, max: maxStacks },
            duration: puddingMech.stackDuration ?? 8,
            color: '#D97706',
            effects: {
              defPct: rt.puddingStacks * (puddingMech.defPctPerStack ?? 0.04),
              resFlat: rt.puddingStacks * (puddingMech.resFlatPerStack ?? 2),
            },
          },
          'buff-talent-pudding-shell',
        );
      }
    }

    this.pendingEvents.push({
      type: 'hit',
      x: target.gridX,
      y: target.gridY,
      amount: damage,
      damageType,
      shieldAbsorbed: shieldAbsorbed > 0 ? shieldAbsorbed : undefined,
      targetId: target.instanceId,
      sourceEnemyDefId,
      viaProjectile,
    });
  }

  private applyHitRetaliation(target: OperatorInstance, attacker: EnemyInstance | undefined, hadShield: boolean): void {
    const retaliation = this.getTalentMechanic(target, 'retaliate-on-hit');
    const stacking = this.getTalentMechanic(target, 'hit-defense-stack') ?? retaliation;
    const stackBuff = stacking?.hitStackBuff;
    if (stacking && stackBuff) {
      const oldStacks = target.buffs.find((buff) => buff.id === stackBuff.id)?.stacks?.count ?? 0;
      const max = Math.max(1, stacking.maxStacks ?? 5);
      const count = Math.min(max, oldStacks + 1);
      this.applyBuffToUnit(target, {
        ...stackBuff,
        stacks: { count, max },
        duration: stacking.stackDuration ?? stackBuff.duration,
        effects: {
          ...stackBuff.effects,
          defPct: (stackBuff.effects.defPct ?? 0) + (stacking.defPctPerStack ?? 0) * count,
          resFlat: (stackBuff.effects.resFlat ?? 0) + (stacking.resFlatPerStack ?? 0) * count,
        },
      }, target.def, { x: target.gridX, y: target.gridY });
      this.refreshOperatorStats(target);
    }

    if (!retaliation?.retaliationBuff || !attacker || attacker.hp <= 0) return;
    if (retaliation.retaliationRequiresBlock && attacker.blockedByOperatorId !== target.instanceId) return;
    if (retaliation.retaliationRequiresShieldOrSkill && !hadShield && !target.skills.some((skill) => skill.isActive)) return;
    this.applyBuffToUnit(attacker, retaliation.retaliationBuff, attacker.def, attacker, target.instanceId, target.def.id, true);
    this.refreshEnemyStats(attacker);
  }

  private isGroundMovementBlocked(gx: number, gy: number): boolean {
    const tile = this.stage.tiles[gy]?.[gx];
    if (!tile || tile === 'wall' || tile === 'high') return true;
    return this.crates.some((c) => c.gridX === gx && c.gridY === gy);
  }

  private applyEnemyDisplacement(
    enemy: EnemyInstance,
    spec: DisplacementSpec,
    sourceX: number,
    sourceY: number,
    fallbackDirection: Direction = 'RIGHT',
    sourceOperatorId?: string,
  ): void {
    if (enemy.hp <= 0 || isUnitSleeping(enemy.buffs)) return;
    this.refreshEnemyStats(enemy);
    const weight = enemy.computedStats.weight.final;
    const impulse = computeDisplacementImpulse(spec.force, weight);
    const force = impulse.delta + weight;

    if (impulse.distance <= 0) {
      this.pendingEvents.push({
        type: 'displacement',
        x: enemy.x,
        y: enemy.y,
        kind: spec.kind,
        force,
        weight,
        distance: 0,
      });
      return;
    }

    if (sourceOperatorId) {
      this.enemyLastDisplacer.set(enemy.instanceId, {
        operatorId: sourceOperatorId,
        collisionProcessed: false,
      });
      const sourceOp = this.operators.find((o) => o.instanceId === sourceOperatorId);
      const ledgerMech = sourceOp ? this.getTalentMechanic(sourceOp, 'sera-ledger-retreat') : undefined;
      if (sourceOp && ledgerMech) {
        const rt = this.getOrCreateTalentRuntime(sourceOp.instanceId);
        rt.seraLedgerStacks = Math.min(ledgerMech.maxLedgerStacks ?? 6, rt.seraLedgerStacks + 1);
      }
    }

    const { ux, uy, distToSource } = resolveDisplacementVector(
      spec.kind,
      sourceX,
      sourceY,
      enemy.x,
      enemy.y,
      fallbackDirection,
    );

    const cappedDist =
      spec.kind === 'pull'
        ? Math.min(impulse.distance, Math.max(0.25, distToSource - 0.12))
        : impulse.distance;
    const duration = cappedDist / impulse.speed;

    enemy.displacementVx = ux * impulse.speed;
    enemy.displacementVy = uy * impulse.speed;
    enemy.displacementDistanceRemaining = cappedDist;
    enemy.displacementRemaining = duration;
    this.emitEnemyCue(enemy, 'push');
    this.clearEnemyWindup(enemy);

    if (enemy.blockedByOperatorId) {
      const blocker = this.operators.find((o) => o.instanceId === enemy.blockedByOperatorId);
      if (blocker) {
        blocker.blockedEnemyIds = blocker.blockedEnemyIds.filter((id) => id !== enemy.instanceId);
      }
      enemy.blockedByOperatorId = null;
    }

    this.pendingEvents.push({
      type: 'displacement',
      x: enemy.x,
      y: enemy.y,
      kind: spec.kind,
      force,
      weight,
      distance: cappedDist,
    });
  }

  private getEffectiveOperatorStats(op: OperatorInstance, nextAttack?: SkillDef): {
    atk: number;
    def: number;
    attackInterval: number;
    maxTargets: number;
    splashRadius: number;
    damageType: DamageType;
    penetration: Required<PenetrationSpec>;
    onHitBuffs: BuffDef[];
    onHitElemental: ElementalBuildupSpec[];
    onHitDisplacements: DisplacementSpec[];
  } {
    this.refreshOperatorStats(op);
    let activeMaxTargets: number | undefined;
    let splashRadius = op.def.splashRadius ?? 0;
    let damageType: DamageType = op.def.damageType;
    const onHitBuffs: BuffDef[] = [];
    const elementalByType = new Map<ElementalInjuryType, ElementalBuildupSpec>();
    const onHitDisplacements: DisplacementSpec[] = [];
    if (op.def.onHitBuff) {
      onHitBuffs.push(op.def.onHitBuff);
    }
    if (op.def.onHitElemental) {
      elementalByType.set(op.def.onHitElemental.type, op.def.onHitElemental);
    }
    for (const talentMech of this.getUnlockedTalentMechanics(op)) {
      if (talentMech.onHitElemental) {
        elementalByType.set(talentMech.onHitElemental.type, talentMech.onHitElemental);
      }
    }
    if (op.def.onHitDisplacement) {
      onHitDisplacements.push(op.def.onHitDisplacement);
    }

    const activeEffects = op.skills.filter((skill) => skill.isActive).map((skill) => skill.def.effects);
    if (nextAttack) activeEffects.push(nextAttack.effects);
    for (const fx of activeEffects) {
      if (fx.maxTargets) {
        activeMaxTargets = Math.max(activeMaxTargets ?? 1, fx.maxTargets);
      }
      if (fx.aoeSplashRadius) {
        splashRadius = Math.max(splashRadius, fx.aoeSplashRadius);
      }
      if (fx.damageTypeOverride) {
        damageType = fx.damageTypeOverride;
      }
      if (fx.onHitBuff) {
        onHitBuffs.push(fx.onHitBuff);
      }
      if (fx.onHitElemental) {
        elementalByType.set(fx.onHitElemental.type, fx.onHitElemental);
      }
      if (fx.onHitDisplacement) {
        onHitDisplacements.push(fx.onHitDisplacement);
      }
    }
    const onHitElemental = [...elementalByType.values()];

    return {
      atk: op.computedStats.atk.final * (nextAttack?.effects.atkMultiplier ?? 1),
      def: op.computedStats.def.final,
      attackInterval: op.computedStats.attackInterval,
      maxTargets: Math.max(1, Math.floor(nextAttack?.effects.maxTargets ?? activeMaxTargets ?? getOperatorBaseMaxTargets(op.def))),
      splashRadius,
      damageType,
      penetration: this.getOperatorPenetration(op, nextAttack),
      onHitBuffs,
      onHitElemental,
      onHitDisplacements,
    };
  }

  private applyOperatorHit(
    sourceInstanceId: string,
    baseAtk: number,
    damageType: 'physical' | 'arts' | 'true',
    enemy: EnemyInstance,
    atk: number,
    onHitBuffs: BuffDef[],
    isSplash: boolean,
    viaProjectile = false,
    isCritOverride?: boolean,
    penetration?: PenetrationSpec,
    onHitDisplacements?: DisplacementSpec[],
    isSecondaryTarget = false,
    onHitElemental?: ElementalBuildupSpec[],
  ): void {
    if (isUnitSleeping(enemy.buffs)) return;
    this.refreshEnemyStats(enemy);

    const dodgeChance =
      damageType === 'true' ? 0 : this.getEnemyDodgeChance(enemy, damageType);
    if (shouldDodgeAttack(damageType, dodgeChance, this.rng)) {
      this.pendingEvents.push({
        type: 'dodge',
        x: enemy.x,
        y: enemy.y,
        targetId: enemy.instanceId,
        damageType,
      });
      return;
    }

    const sourceOp = this.operators.find((o) => o.instanceId === sourceInstanceId);
    const attackDotMechanic = sourceOp ? this.getTalentMechanic(sourceOp, 'attack-dot') : undefined;
    const dotFollowup = sourceOp
      ? this.getTalentMechanic(sourceOp, 'attack-dot-followup')
      : undefined;
    const priorAttackDot =
      sourceOp && dotFollowup?.requiredAttackDotId
        ? enemy.buffs.find(
            (b) => b.id === dotFollowup.requiredAttackDotId && b.sourceOperatorId === sourceOp.instanceId,
          )
        : undefined;
    const effectiveAtk =
      priorAttackDot && dotFollowup?.dotTargetDamageBonus
        ? atk * (1 + dotFollowup.dotTargetDamageBonus)
        : atk;

    const fragile = Math.max(
      getMaxFragileFromBuffs(enemy.buffs),
      this.getMintAuraFragileForEnemy(enemy),
    );
    const artsFragile = getMaxArtsFragileFromBuffs(enemy.buffs);

    let effectivePenetration = penetration ? { ...penetration } : undefined;
    if (sourceOp) {
      const cayenneBurnMech = this.getTalentMechanic(sourceOp, 'cayenne-melee-burn');
      if (cayenneBurnMech && this.isCayenneMeleeTarget(sourceOp, enemy)) {
        const basePen = effectivePenetration ?? {};
        effectivePenetration = {
          ...basePen,
          defPenPct: Math.max(basePen.defPenPct ?? 0, cayenneBurnMech.meleeDefPenPct ?? 0.2),
          resPenFlat: (basePen.resPenFlat ?? 0) + (cayenneBurnMech.meleeResPenFlat ?? 10),
        };
      }
    }

    const rawDmg = calculateMitigatedDamage({
      atk: effectiveAtk,
      damageType,
      targetDef: enemy.computedStats.def.final,
      targetRes: enemy.computedStats.res.final,
      penetration: effectivePenetration,
      fragile,
      physicalFragile: getMaxPhysicalFragileFromBuffs(enemy.buffs),
      artsFragile,
      damageTakenMultiplier: getDamageTakenMultiplier(enemy.buffs, damageType),
    });
    const takeCtx = {
      side: 'enemy' as const,
      targetEnemy: enemy,
      amount: rawDmg,
      damageType,
      cancel: false,
    };
    this.hookBus.emit('onTakeDamage', takeCtx);
    if (takeCtx.cancel || takeCtx.amount <= 0) return;

    const mintMech = sourceOp ? this.getTalentMechanic(sourceOp, 'mint-control-aura') : undefined;
    const triggersMintTalent = Boolean(sourceOp && mintMech && this.isMintTalentTarget(sourceOp, enemy));
    const dmg = takeCtx.amount;
    const prevHp = enemy.hp;
    const { shieldAbsorbed } = this.applyShieldAndHpDamage(enemy, dmg);
    if (prevHp > 0 && enemy.hp <= 0) {
      this.markEnemyKill(enemy.instanceId, sourceInstanceId, 'damage');
    }
    enemy.hitFlashTimer = 0.14;
    for (const buff of onHitBuffs) {
      this.applyBuffToUnit(enemy, buff, enemy.def, { x: enemy.x, y: enemy.y }, sourceInstanceId, sourceOp?.def.id);
    }
    if (onHitBuffs.length > 0) {
      this.refreshEnemyStats(enemy);
    }
    if (enemy.hp > 0 && onHitElemental && onHitElemental.length > 0) {
      for (const spec of onHitElemental) {
        this.applyElementalBuildup(
          enemy,
          spec,
          { x: enemy.x, y: enemy.y },
          sourceInstanceId,
          sourceOp?.def.id,
        );
      }
    }
    if (onHitDisplacements && onHitDisplacements.length > 0 && enemy.hp > 0) {
      const sx = sourceOp ? sourceOp.gridX : enemy.x;
      const sy = sourceOp ? sourceOp.gridY : enemy.y;
      for (const spec of onHitDisplacements) {
        this.applyEnemyDisplacement(
          enemy,
          spec,
          sx,
          sy,
          sourceOp?.direction ?? 'RIGHT',
          sourceOp?.instanceId,
        );
      }
    }
    if (sourceOp) {
      // 薄荷：命中原本已受控或已显形的敌人时才获得自身攻速提升
      if (mintMech && triggersMintTalent) {
        this.applyBuffToUnit(
          sourceOp,
          {
            id: 'buff-talent-mint-self-aspd',
            label: '薄荷霜域',
            duration: 3,
            color: '#14B8A6',
            effects: { aspdBonus: mintMech.selfAspdBonus ?? 15 },
          },
          sourceOp.def,
          { x: sourceOp.gridX, y: sourceOp.gridY },
        );
        this.refreshOperatorStats(sourceOp);
      }

      // 马卡龙：连续命中同一目标叠加攻速（空中双倍，切目标减半保底）
      const macaronMech = this.getTalentMechanic(sourceOp, 'macaron-focus-stacks');
      if (macaronMech && !isSplash && !isSecondaryTarget) {
        const rt = this.getOrCreateTalentRuntime(sourceOp.instanceId);
        const maxStacks = macaronMech.maxStacks ?? 4;
        if (rt.macaronTargetId && rt.macaronTargetId !== enemy.instanceId) {
          rt.macaronStacks = Math.max(
            macaronMech.minRetainedStacks ?? 0,
            Math.floor(rt.macaronStacks / 2),
          );
        }
        rt.macaronTargetId = enemy.instanceId;
        const gain = isEnemyAirborne(enemy) ? (macaronMech.airStackGain ?? 2) : 1;
        rt.macaronStacks = Math.min(maxStacks, rt.macaronStacks + gain);
        this.setOrRemoveOperatorTalentBuff(
          sourceOp,
          rt.macaronStacks > 0
            ? {
                id: 'buff-talent-macaron-focus',
                label: `酸爽连携×${rt.macaronStacks}`,
                stacks: { count: rt.macaronStacks, max: maxStacks },
                duration: Infinity,
                color: '#FACC15',
                effects: { aspdBonus: rt.macaronStacks * (macaronMech.aspdPerStack ?? 8) },
              }
            : null,
          'buff-talent-macaron-focus',
        );
      }

      // 绯椒：余火灼烧（近身翻倍、模组真伤，保留施加者 ID 以便灼烧击杀归因）
      const cayenneBurnMech = this.getTalentMechanic(sourceOp, 'cayenne-melee-burn');
      if (cayenneBurnMech && enemy.hp > 0) {
        const isMelee = this.isCayenneMeleeTarget(sourceOp, enemy);
        const burnRatio =
          (cayenneBurnMech.burnAtkRatio ?? 0.15) *
          (isMelee ? (cayenneBurnMech.meleeBurnMultiplier ?? 2) : 1);
        const burnPerSec = Math.max(1, Math.round(sourceOp.computedStats.atk.final * burnRatio));
        const dotType = isMelee && cayenneBurnMech.burnTrueDamage ? 'true' : 'arts';
        this.applyBuffToUnit(
          enemy,
          {
            id: 'buff-talent-cayenne-burn',
            dotVisual: 'burn',
            label: '余火灼烧',
            duration: cayenneBurnMech.burnDuration ?? 3,
            color: '#EA580C',
            effects: {
              dotPerSec: burnPerSec,
              dotDamageType: dotType,
            },
          },
          enemy.def,
          { x: enemy.x, y: enemy.y },
          sourceOp.instanceId,
          sourceOp.def.id,
        );
      }

      // Bonus ticks use the pre-hit effect and leave its normal tick schedule in place.
      if (priorAttackDot && dotFollowup) {
        if (dotFollowup.dotExtraTick && enemy.hp > 0) {
          this.applySingleDotTick(
            enemy,
            priorAttackDot,
            enemy.computedStats.res.final,
            { x: enemy.x, y: enemy.y },
            enemy.instanceId,
          );
        }
        if (dotFollowup.dotSpGain && dotFollowup.dotSpGain > 0) {
          const rt = this.getOrCreateTalentRuntime(sourceOp.instanceId);
          if (rt.attackDotSpCooldown <= 0) {
            rt.attackDotSpCooldown = dotFollowup.dotSpCooldown ?? 2;
            this.grantFlatSkillSp(sourceOp, dotFollowup.dotSpGain);
          }
        }
      }

      const attackDot = attackDotMechanic?.attackDot;
      if (attackDot && attackDotMechanic.dotAtkRatio && enemy.hp > 0) {
        let dotMul = 1;
        for (const sk of sourceOp.skills) {
          if (
            sk.isActive &&
            sk.def.effects.dotMultiplier &&
            sk.def.effects.dotMultiplierTag === attackDot.tag
          ) {
            dotMul = Math.max(dotMul, sk.def.effects.dotMultiplier);
          }
        }
        const dotPerSec = Math.max(
          1,
          Math.round(sourceOp.computedStats.atk.final * attackDotMechanic.dotAtkRatio * dotMul),
        );
        this.applyBuffToUnit(
          enemy,
          {
            ...attackDot.buff,
            effects: { ...attackDot.buff.effects, dotPerSec },
          },
          enemy.def,
          { x: enemy.x, y: enemy.y },
          sourceOp.instanceId,
          sourceOp.def.id,
          true,
        );
      }
    }
    const hitCtx: {
      sourceOperator?: OperatorInstance;
      targetEnemy: EnemyInstance;
      damage: number;
      damageType: 'physical' | 'arts' | 'true';
      isSplash: boolean;
      costGain?: number;
    } = {
      sourceOperator: sourceOp,
      targetEnemy: enemy,
      damage: dmg,
      damageType,
      isSplash,
    };
    this.hookBus.emit('onHit', hitCtx);
    if (hitCtx.costGain && hitCtx.costGain > 0) {
      this.cost = Math.min(this.stage.maxCost, this.cost + hitCtx.costGain);
      this.pendingEvents.push({
        type: 'cost_gain',
        x: sourceOp?.gridX ?? enemy.x,
        y: sourceOp?.gridY ?? enemy.y,
        amount: hitCtx.costGain,
      });
    }
    this.pendingEvents.push({
      type: 'hit',
      x: enemy.x,
      y: enemy.y,
      amount: dmg,
      damageType,
      isCrit: isCritOverride !== undefined ? !isSplash && isCritOverride : !isSplash && atk > baseAtk * 1.15,
      shieldAbsorbed: shieldAbsorbed > 0 ? shieldAbsorbed : undefined,
      targetId: enemy.instanceId,
      sourceOperatorId: sourceInstanceId,
      viaProjectile,
    });
  }

  private isOperatorRangedProjectile(def: OperatorDef): boolean {
    return def.role === 'sniper' || def.role === 'caster' || def.role === 'supporter';
  }

  private getReadyAttackEnhancement(op: OperatorInstance): SkillInstance | undefined {
    if (this.hasActiveNonAutoSkill(op)) return undefined;
    return op.skills.find((skill) => skill.def.enhanceNextAttack &&
      skill.def.triggerType === 'auto' && skill.def.duration === 0 &&
      (skill.charges > 0 || skill.sp >= skill.def.maxSp));
  }

  private finishEnhancedAttack(op: OperatorInstance, skill: SkillInstance, attackLaunched: boolean): void {
    if (attackLaunched) {
      this.consumeAutoSkillCharge(skill);
      this.grantInstantSkillShield(op, skill.def.effects.instantShield);
      this.emitSkillActivation(op, skill, op.skills.indexOf(skill));
    }
    this.grantSkillSp(op, 'attack', skill);
  }

  private selectOperatorActionTargets(
    op: OperatorInstance,
    tiles: readonly GridPos[],
    maxTargets: number,
    includeBlocked: boolean,
  ): (EnemyInstance | OperatorInstance)[] {
    if (op.def.damageType === 'heal') {
      return this.operators
        .filter((ally) => ally.hp > 0 && ally.hp < ally.maxHp && isPointInTileSet(ally.gridX, ally.gridY, tiles))
        .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)
        .slice(0, maxTargets);
    }
    return selectOperatorTargets(op, this.enemies, tiles, this.revealedEnemyIds, maxTargets, includeBlocked);
  }

  private updateOperatorActions(dt: number): void {
    for (const op of this.operators) {
      if (op.hp <= 0 || !canUnitAttack(op.buffs)) {
        this.clearOperatorWindup(op);
        continue;
      }

      const enhancement = this.getReadyAttackEnhancement(op);
      const inWindup = op.attackState === 'windup';
      if (inWindup && op.windupSkillId && op.windupSkillId !== enhancement?.def.id) {
        this.clearOperatorWindup(op);
        op.attackAnimTimer = 0;
        continue;
      }
      const nextAttack = inWindup && !op.windupSkillId ? undefined : enhancement;
      const activeRangeSkill = op.skills.find((skill) => skill.isActive &&
        skill.def.triggerType !== 'auto' && getSkillRangeOverride(skill.def)) ??
        op.skills.find((skill) => skill.isActive && getSkillRangeOverride(skill.def));
      const sustainedRange = getSkillRangeOverride(activeRangeSkill?.def);
      const enhancedRange = getSkillRangeOverride(nextAttack?.def);
      const rangeOverride = enhancedRange ?? sustainedRange;
      const includeBlocked = rangeOverride === undefined;
      const attackTiles = getOperatorAttackTiles(
        op.gridX,
        op.gridY,
        rangeOverride ?? op.def.range,
        op.direction,
        this.stage.cols,
        this.stage.rows,
      );
      const stats = this.getEffectiveOperatorStats(op, nextAttack?.def);

      if (inWindup) {
        const primaryId = op.windupTargetIds[0];
        if (!primaryId) {
          this.clearOperatorWindup(op);
          op.attackAnimTimer = 0;
          continue;
        }

        if (op.def.damageType === 'heal') {
          const validAllies = op.windupTargetIds
            .map((id) => this.operators.find((ally) => ally.instanceId === id))
            .filter(
              (ally): ally is OperatorInstance =>
                Boolean(
                  ally &&
                    ally.hp > 0 &&
                    ally.hp < ally.maxHp &&
                    isPointInTileSet(ally.gridX, ally.gridY, attackTiles),
                ),
            )
            .slice(0, stats.maxTargets);

          if (!validAllies.some((a) => a.instanceId === primaryId)) {
            this.clearOperatorWindup(op);
            op.attackAnimTimer = 0;
            continue;
          }

          op.windupRemaining -= dt;
          if (op.windupRemaining > 0) continue;

          const overshoot = Math.max(-dt, op.windupRemaining);
          const windupDur = op.windupDuration;
          this.clearOperatorWindup(op);
          op.attackCooldown = Math.max(0.02, stats.attackInterval - windupDur + overshoot);
          if (!nextAttack) this.grantSkillSp(op, 'attack');

          const projSpeed = this.getDefaultOperatorProjectileSpeed(op.def);
          for (const ally of validAllies) {
            this.spawnProjectile({
              kind: 'operator_heal',
              sourceInstanceId: op.instanceId,
              targetInstanceId: ally.instanceId,
              x: op.gridX,
              y: op.gridY,
              startX: op.gridX,
              startY: op.gridY,
              targetX: ally.gridX,
              targetY: ally.gridY,
              speed: projSpeed,
              damage: stats.atk,
              damageType: 'heal',
              color: '#FB7185',
              isCrit: stats.atk > op.def.atk * 1.25,
            });
          }
          if (nextAttack) this.finishEnhancedAttack(op, nextAttack, true);
          continue;
        }

        // Offensive windup validation (re-checks stealth/range so windup cancels if enemy re-enters stealth)
        const validEnemies = op.windupTargetIds
          .map((id) => this.enemies.find((e) => e.instanceId === id))
          .filter(
            (e): e is EnemyInstance =>
              Boolean(
                e &&
                  isEnemyTargetableByOperator(op, e, attackTiles, this.revealedEnemyIds, includeBlocked),
              ),
          )
          .slice(0, stats.maxTargets);

        if (!validEnemies.some((e) => e.instanceId === primaryId)) {
          this.clearOperatorWindup(op);
          op.attackAnimTimer = 0;
          continue;
        }

        op.lastTargetX = validEnemies[0].x;
        op.windupRemaining -= dt;
        if (op.windupRemaining > 0) continue;

        const overshoot = Math.max(-dt, op.windupRemaining);
        const windupDur = op.windupDuration;
        this.clearOperatorWindup(op);
        op.attackCooldown = Math.max(0.02, stats.attackInterval - windupDur + overshoot);
        if (!nextAttack) this.grantSkillSp(op, 'attack');

        const isRanged = this.isOperatorRangedProjectile(op.def);
        const damageType = stats.damageType as 'physical' | 'arts' | 'true';
        let attackLaunched = false;
        if (isRanged) {
          const projSpeed = this.getDefaultOperatorProjectileSpeed(op.def);
          for (let targetIdx = 0; targetIdx < validEnemies.length; targetIdx++) {
            const enemy = validEnemies[targetIdx];
            const beforeCtx = {
              operator: op,
              target: enemy,
              atk: stats.atk,
              damageType,
              cancel: false,
            };
            this.hookBus.emit('onBeforeAttack', beforeCtx);
            if (beforeCtx.cancel) continue;
            attackLaunched = true;

            this.spawnProjectile({
              kind: 'operator_attack',
              sourceInstanceId: op.instanceId,
              targetInstanceId: enemy.instanceId,
              x: op.gridX,
              y: op.gridY,
              startX: op.gridX,
              startY: op.gridY,
              targetX: enemy.x,
              targetY: enemy.y,
              speed: projSpeed,
              damage: beforeCtx.atk,
              damageType: beforeCtx.damageType,
              color: op.def.visual.secondaryColor,
              isCrit: beforeCtx.atk > op.def.atk * 1.15,
              splashRadius: stats.splashRadius,
              canTargetAir: op.def.canTargetAir,
              sourceSkillId: nextAttack?.def.id ?? op.skills.find((s) => s.isActive)?.def.id,
              defPenFlat: stats.penetration.defPenFlat,
              defPenPct: stats.penetration.defPenPct,
              resPenFlat: stats.penetration.resPenFlat,
              resPenPct: stats.penetration.resPenPct,
              onHitBuffs: stats.onHitBuffs,
              onHitElemental: stats.onHitElemental,
              onHitDisplacements: stats.onHitDisplacements,
              isSecondaryTarget: targetIdx > 0,
            });
          }
        } else {
          const hitEnemyIds = new Set<string>();
          for (const enemy of validEnemies) {
            const beforeCtx = {
              operator: op,
              target: enemy,
              atk: stats.atk,
              damageType,
              cancel: false,
            };
            this.hookBus.emit('onBeforeAttack', beforeCtx);
            if (beforeCtx.cancel) continue;
            attackLaunched = true;

            hitEnemyIds.add(enemy.instanceId);
            this.applyOperatorHit(
              op.instanceId,
              op.def.atk,
              beforeCtx.damageType,
              enemy,
              beforeCtx.atk,
              stats.onHitBuffs,
              false,
              false,
              undefined,
              stats.penetration,
              stats.onHitDisplacements,
              false,
              stats.onHitElemental,
            );

            if (stats.splashRadius > 0) {
              for (const nearby of this.enemies) {
                if (nearby.hp <= 0 || hitEnemyIds.has(nearby.instanceId)) continue;
                if (isUnitSleeping(nearby.buffs)) continue;
                if (isEnemyAirborne(nearby) && !op.def.canTargetAir) continue;
                if (distanceBetween(enemy.x, enemy.y, nearby.x, nearby.y) <= stats.splashRadius) {
                  hitEnemyIds.add(nearby.instanceId);
                  this.applyOperatorHit(
                    op.instanceId,
                    op.def.atk,
                    beforeCtx.damageType,
                    nearby,
                    beforeCtx.atk,
                    stats.onHitBuffs,
                    true,
                    false,
                    undefined,
                    stats.penetration,
                    stats.onHitDisplacements,
                    false,
                    stats.onHitElemental,
                  );
                }
              }
            }
          }
        }
        if (attackLaunched) {
          this.gainCayenneHeatStack(op);
        }
        if (nextAttack) this.finishEnhancedAttack(op, nextAttack, attackLaunched);
        continue;
      }

      // Idle: start windup if cooldown finished
      if (op.attackCooldown > 0) continue;

      let targets = this.selectOperatorActionTargets(op, attackTiles, stats.maxTargets, includeBlocked);
      let windupSkill = nextAttack;
      if (targets.length === 0 && enhancedRange) {
        const regularTiles = getOperatorAttackTiles(op.gridX, op.gridY, sustainedRange ?? op.def.range,
          op.direction, this.stage.cols, this.stage.rows);
        const regularStats = this.getEffectiveOperatorStats(op);
        targets = this.selectOperatorActionTargets(op, regularTiles, regularStats.maxTargets, sustainedRange === undefined);
        windupSkill = undefined;
      }
      const primary = targets[0];
      if (!primary) continue;

      const windup = this.computeScaledWindup(this.getDefaultOperatorWindup(op.def), op.computedStats.aspd.final);
      if ('x' in primary) op.lastTargetX = primary.x;
      op.attackState = 'windup';
      op.windupDuration = windup;
      op.windupRemaining = windup;
      op.windupTargetIds = targets.map((target) => target.instanceId);
      op.windupSkillId = windupSkill?.def.id;
      op.attackAnimTimer = Math.max(0.18, windup);
    }
  }

  private updateProjectiles(dt: number): void {
    const enemyMap = new Map(this.enemies.map((e) => [e.instanceId, e]));
    const opMap = new Map(this.operators.map((o) => [o.instanceId, o]));

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];

      // Update homing coordinates while live target remains on field
      if (p.kind === 'operator_attack' || p.kind === 'device_attack') {
        const targetEnemy = enemyMap.get(p.targetInstanceId);
        if (targetEnemy && targetEnemy.hp > 0) {
          p.targetX = targetEnemy.x;
          p.targetY = targetEnemy.y;
        }
      } else {
        const targetOp = opMap.get(p.targetInstanceId);
        if (targetOp && targetOp.hp > 0) {
          p.targetX = targetOp.gridX;
          p.targetY = targetOp.gridY;
        }
      }

      const dx = p.targetX - p.x;
      const dy = p.targetY - p.y;
      const dist = Math.hypot(dx, dy);
      const stepDist = p.speed * dt;

      if (dist > stepDist && dist > 0.0001) {
        p.x += (dx / dist) * stepDist;
        p.y += (dy / dist) * stepDist;
        continue;
      }

      // Projectile reached destination / target
      p.x = p.targetX;
      p.y = p.targetY;
      this.projectiles.splice(i, 1);

      if (p.kind === 'operator_attack') {
        const sourceOp = this.operators.find((o) => o.instanceId === p.sourceInstanceId);
        const sourceDef = sourceOp?.def;
        const baseAtk = sourceDef?.atk ?? p.damage;
        const hitIds = new Set<string>();
        const targetEnemy = enemyMap.get(p.targetInstanceId);
        const dmgType = p.damageType as 'physical' | 'arts' | 'true';
        const buffs = [...(p.onHitBuffs ?? [])];
        const projPen: PenetrationSpec = {
          defPenFlat: p.defPenFlat,
          defPenPct: p.defPenPct,
          resPenFlat: p.resPenFlat,
          resPenPct: p.resPenPct,
        };

        const splashTargets: EnemyInstance[] = [];
        if (targetEnemy && targetEnemy.hp > 0) {
          hitIds.add(targetEnemy.instanceId);
        }
        if (p.splashRadius && p.splashRadius > 0) {
          for (const nearby of this.enemies) {
            if (nearby.hp <= 0 || hitIds.has(nearby.instanceId)) continue;
            if (isUnitSleeping(nearby.buffs)) continue;
            if (isEnemyAirborne(nearby) && !p.canTargetAir) continue;
            if (distanceBetween(p.x, p.y, nearby.x, nearby.y) <= p.splashRadius) {
              hitIds.add(nearby.instanceId);
              splashTargets.push(nearby);
            }
          }
        }

        const allHitTargets = [
          ...(targetEnemy && targetEnemy.hp > 0 ? [targetEnemy] : []),
          ...splashTargets,
        ];
        if (sourceOp && allHitTargets.length > 0) {
          const blueberryMech = this.getTalentMechanic(sourceOp, 'blueberry-splash-pen');
          if (blueberryMech) {
            const multiHit = allHitTargets.length >= (blueberryMech.minTargets ?? 2);
            const controlledHit =
              Boolean(blueberryMech.triggerOnSlowOrBind) &&
              allHitTargets.some(
                (e) =>
                  isUnitBound(e.buffs) ||
                  e.buffs.some(
                    (b) => b.effects.moveSpeedMultiplier !== undefined && b.effects.moveSpeedMultiplier < 1,
                  ),
              );
            if (multiHit || controlledHit) {
              projPen.resPenFlat = (projPen.resPenFlat ?? 0) + (blueberryMech.extraResPenFlat ?? 12);
              buffs.push({
                id: 'buff-talent-blueberry-aftertaste',
                label: '可可余韵',
                duration: blueberryMech.artsFragileDuration ?? 3,
                color: '#6366F1',
                effects: { artsFragile: blueberryMech.artsFragile ?? 0.1 },
              });
            }
          }
        }

        if (targetEnemy && targetEnemy.hp > 0) {
          this.applyOperatorHit(
            p.sourceInstanceId,
            baseAtk,
            dmgType,
            targetEnemy,
            p.damage,
            buffs,
            false,
            true,
            p.isCrit,
            projPen,
            p.onHitDisplacements,
            p.isSecondaryTarget,
            p.onHitElemental,
          );
        }

        for (const nearby of splashTargets) {
          this.applyOperatorHit(
            p.sourceInstanceId,
            baseAtk,
            dmgType,
            nearby,
            p.damage,
            buffs,
            true,
            true,
            undefined,
            projPen,
            p.onHitDisplacements,
            false,
            p.onHitElemental,
          );
        }
      } else if (p.kind === 'operator_heal') {
        const ally = opMap.get(p.targetInstanceId);
        if (ally && ally.hp > 0) {
          this.applyOperatorHeal(
            opMap.get(p.sourceInstanceId),
            ally,
            p.damage,
            true,
            p.isCrit,
          );
        }
      } else if (p.kind === 'enemy_attack') {
        const op = opMap.get(p.targetInstanceId);
        if (op && op.hp > 0) {
          this.resolveEnemyHit(
            p.damage,
            p.damageType as 'physical' | 'arts' | 'true',
            p.onHitBuffs,
            op,
            true,
            {
              defPenFlat: p.defPenFlat,
              defPenPct: p.defPenPct,
              resPenFlat: p.resPenFlat,
              resPenPct: p.resPenPct,
            },
            p.sourceEnemyDefId,
            enemyMap.get(p.sourceInstanceId),
            p.onHitElemental,
          );
        }
      } else if (p.kind === 'device_attack') {
        const targetEnemy = enemyMap.get(p.targetInstanceId);
        if (targetEnemy && targetEnemy.hp > 0 && !isUnitSleeping(targetEnemy.buffs)) {
          this.refreshEnemyStats(targetEnemy);
          const dmgType: 'physical' | 'arts' | 'true' =
            p.damageType === 'physical' || p.damageType === 'true' ? p.damageType : 'arts';
          const fragile = getMaxFragileFromBuffs(targetEnemy.buffs);
          const rawDmg = calculateMitigatedDamage({
            atk: p.damage,
            damageType: dmgType,
            targetDef: targetEnemy.computedStats.def.final,
            targetRes: targetEnemy.computedStats.res.final,
            fragile,
            physicalFragile: getMaxPhysicalFragileFromBuffs(targetEnemy.buffs),
            artsFragile: getMaxArtsFragileFromBuffs(targetEnemy.buffs),
            damageTakenMultiplier: getDamageTakenMultiplier(targetEnemy.buffs, dmgType),
          });
          const takeCtx = {
            side: 'enemy' as const,
            targetEnemy,
            amount: rawDmg,
            damageType: dmgType,
            cancel: false,
          };
          this.hookBus.emit('onTakeDamage', takeCtx);
          if (!takeCtx.cancel && takeCtx.amount > 0) {
            const finalDmg = takeCtx.amount;
            const prevHp = targetEnemy.hp;
            const { shieldAbsorbed } = this.applyShieldAndHpDamage(targetEnemy, finalDmg);
            if (prevHp > 0 && targetEnemy.hp <= 0) {
              this.markEnemyKill(targetEnemy.instanceId, undefined, 'device');
            }
            targetEnemy.hitFlashTimer = 0.14;
            this.pendingEvents.push({
              type: 'hit',
              x: targetEnemy.x,
              y: targetEnemy.y,
              amount: finalDmg,
              damageType: dmgType,
              shieldAbsorbed: shieldAbsorbed > 0 ? shieldAbsorbed : undefined,
              targetId: targetEnemy.instanceId,
              viaProjectile: true,
            });
          }
        }
      }
    }
  }

  private hasActiveNonAutoSkill(op: OperatorInstance): boolean {
    return op.skills.some((skill) => skill.isActive && skill.def.triggerType !== 'auto');
  }

  private canRechargeSkill(op: OperatorInstance, skill: SkillInstance): boolean {
    return !skill.isActive && (skill.def.triggerType !== 'auto' || !this.hasActiveNonAutoSkill(op));
  }

  private hasAutoSkillValidTarget(op: OperatorInstance, skill: SkillInstance): boolean {
    const aura = getSkillAuraRange(skill.def);
    if (!(skill.def.requiresTarget ?? (!aura && Boolean(getSkillRange(skill.def, op.def.range))))) return true;
    const attackTiles = getOperatorAttackTiles(
      op.gridX,
      op.gridY,
      aura ?? getSkillRangeOverride(skill.def) ?? op.def.range,
      op.direction,
      this.stage.cols,
      this.stage.rows,
    );
    if (op.def.damageType === 'heal') {
      return this.operators.some(
        (ally) =>
          ally.hp > 0 &&
          ally.hp < ally.maxHp &&
          isPointInTileSet(ally.gridX, ally.gridY, attackTiles),
      );
    }
    if (skill.def.effects.activationDisplacement) {
      return this.enemies.some((enemy) => !isEnemyAirborne(enemy) &&
        isEnemyTargetableByOperator(op, enemy, attackTiles, this.revealedEnemyIds, false));
    }
    return selectOperatorTargets(op, this.enemies, attackTiles, this.revealedEnemyIds, 1,
      getSkillRangeOverride(skill.def) === undefined).length > 0;
  }

  private advanceSkillSpAmount(skill: SkillInstance, deltaSp: number): void {
    if (skill.def.triggerType !== 'auto') {
      skill.sp = Math.min(skill.def.maxSp, skill.sp + deltaSp);
      return;
    }
    if (skill.def.maxSp <= 0) return;
    if (skill.charges >= skill.maxCharges) {
      skill.sp = skill.def.maxSp;
      return;
    }
    skill.sp += deltaSp;
    while (skill.sp >= skill.def.maxSp && skill.charges < skill.maxCharges) {
      skill.sp -= skill.def.maxSp;
      skill.charges += 1;
    }
    if (skill.charges >= skill.maxCharges) {
      skill.sp = skill.def.maxSp;
    }
  }

  private tryTriggerReadyAutoSkill(op: OperatorInstance, skillIndex: number): void {
    const skill = op.skills[skillIndex];
    if (!skill || skill.def.triggerType !== 'auto' || skill.def.enhanceNextAttack || skill.isActive) return;
    if (!canUnitCastSkill(op.buffs)) return;
    if (this.hasActiveNonAutoSkill(op)) return;
    if (skill.chainCooldownRemaining && skill.chainCooldownRemaining > 0) return;
    if (skill.charges <= 0 && skill.sp < skill.def.maxSp) return;
    if (!this.hasAutoSkillValidTarget(op, skill)) return;
    this.activateSkill(op.instanceId, skillIndex);
  }

  private grantFlatSkillSp(op: OperatorInstance, amount: number): void {
    if (amount <= 0) return;
    for (let i = 0; i < op.skills.length; i++) {
      const skill = op.skills[i];
      if (!this.canRechargeSkill(op, skill)) continue;
      this.advanceSkillSpAmount(skill, amount);
      if (skill.def.triggerType === 'auto') {
        this.tryTriggerReadyAutoSkill(op, i);
      }
    }
  }

  private getUnlockedTalentMechanics(op: OperatorInstance): TalentMechanicSpec[] {
    const member = this.memberMap.get(op.def.id);
    const growth = {
      elite: member?.overrides?.elite ?? 2,
      moduleLevel: member?.overrides?.moduleLevel ?? 0,
      moduleId: member?.overrides?.moduleId,
    };
    const mechanics: TalentMechanicSpec[] = [];
    for (const talent of op.def.talents ?? []) {
      const resolved = resolveTalentMechanic(op.def, talent.id, growth);
      if (resolved) mechanics.push(resolved);
    }
    return mechanics;
  }

  private getTalentMechanic(
    op: OperatorInstance,
    kind: TalentMechanicKind,
  ): TalentMechanicSpec | undefined {
    return this.getUnlockedTalentMechanics(op).find((spec) => spec.kind === kind);
  }

  private isEnemyInElementalState(enemy: EnemyInstance, element: ElementalInjuryType): boolean {
    if (element === 'frost' && (enemy.isFrozen || isUnitFrozen(enemy.buffs))) return true;
    const gauge = enemy.elementalGauges[element];
    if (gauge && (gauge.buildup > 0 || gauge.burstRemaining > 0)) return true;
    const rule = getElementalInjuryRule(element);
    return enemy.buffs.some(
      (b) => b.elementalType === element || b.id === rule.intermediateBuffId || b.id === rule.burstBuffId,
    );
  }

  private resolveInstantSkillTargetPayload(
    effects: SkillEffects,
    enemy: EnemyInstance,
  ): { atkMult: number; onHitElemental: ElementalBuildupSpec[] | undefined } {
    let atkMult = effects.atkMultiplier ?? 0;
    let elemental = effects.onHitElemental ? { ...effects.onHitElemental } : undefined;
    const bonus = effects.bonusVsElemental;
    if (bonus && this.isEnemyInElementalState(enemy, bonus.element)) {
      if (bonus.atkMultiplierBonus) atkMult += bonus.atkMultiplierBonus;
      if (bonus.extraElementalAmount && bonus.extraElementalAmount > 0) {
        elemental = elemental
          ? { ...elemental, amount: elemental.amount + bonus.extraElementalAmount }
          : { type: bonus.element, amount: bonus.extraElementalAmount };
      }
    }
    return {
      atkMult,
      onHitElemental: elemental ? [elemental] : undefined,
    };
  }

  private getOrCreateTalentRuntime(instanceId: string): OperatorTalentRuntime {
    let rt = this.talentRuntimeMap.get(instanceId);
    if (!rt) {
      rt = {
        croissantTaxedEnemyIds: new Set<string>(),
        croissantCostGainedCount: 0,
        macaronStacks: 0,
        puddingHitsTaken: 0,
        puddingStacks: 0,
        puddingStackTimer: 0,
        seraLedgerStacks: 0,
        seraCollisionSpCooldown: 0,
        cayenneHeatStacks: 0,
        cayenneHeatDecayDelayTimer: 0,
        cayenneHeatDecayTickTimer: 0,
        cayenneWhiteHotActive: false,
        attackDotSpCooldown: 0,
      };
      this.talentRuntimeMap.set(instanceId, rt);
    }
    return rt;
  }

  private setOrRemoveOperatorTalentBuff(
    op: OperatorInstance,
    buffDef: BuffDef | null,
    buffId: string,
  ): void {
    const idx = op.buffs.findIndex((b) => b.id === buffId);
    if (!buffDef) {
      if (idx !== -1) {
        op.buffs.splice(idx, 1);
        this.syncUnitShieldAndStatus(op);
        this.refreshOperatorStats(op);
      }
      return;
    }
    this.applyBuffToUnit(op, buffDef, op.def, { x: op.gridX, y: op.gridY });
    this.refreshOperatorStats(op);
  }

  private isMintTalentTarget(_op: OperatorInstance, enemy: EnemyInstance): boolean {
    if (this.isEnemyInElementalState(enemy, 'frost')) return true;
    return enemy.buffs.some(
      (b) => b.effects.moveSpeedMultiplier !== undefined && b.effects.moveSpeedMultiplier < 1,
    );
  }

  private getMintAuraFragileForEnemy(enemy: EnemyInstance): number {
    let bestAura = 0;
    for (const op of this.operators) {
      if (op.hp <= 0) continue;
      const mech = this.getTalentMechanic(op, 'mint-control-aura');
      if (!mech?.auraFragile || !this.isMintTalentTarget(op, enemy)) continue;
      const tiles = getOperatorAttackTiles(
        op.gridX,
        op.gridY,
        op.def.range,
        op.direction,
        this.stage.cols,
        this.stage.rows,
      );
      if (isCircleInTileSet(enemy.x, enemy.y, getEnemyHitboxRadius(enemy.def), tiles)) {
        bestAura = Math.max(bestAura, mech.auraFragile);
      }
    }
    return bestAura;
  }

  private isCayenneMeleeTarget(op: OperatorInstance, enemy: EnemyInstance): boolean {
    if (enemy.blockedByOperatorId === op.instanceId) return true;
    const manhattan = Math.abs(op.gridX - Math.round(enemy.x)) + Math.abs(op.gridY - Math.round(enemy.y));
    return manhattan <= 1;
  }

  private gainCayenneHeatStack(op: OperatorInstance): void {
    const heatMech = this.getTalentMechanic(op, 'cayenne-heat-stacks');
    if (!heatMech) return;
    const rt = this.getOrCreateTalentRuntime(op.instanceId);
    const maxStacks = heatMech.maxStacks ?? 8;
    rt.cayenneHeatStacks = Math.min(maxStacks, rt.cayenneHeatStacks + 1);
    rt.cayenneHeatDecayDelayTimer = heatMech.decayDelay ?? 6;
    this.setOrRemoveOperatorTalentBuff(
      op,
      {
        id: 'buff-talent-cayenne-heat',
        label: `火候×${rt.cayenneHeatStacks}`,
        stacks: { count: rt.cayenneHeatStacks, max: maxStacks },
        duration: Infinity,
        color: '#F97316',
        effects: {
          aspdBonus: rt.cayenneHeatStacks * (heatMech.aspdPerStack ?? 3),
          atkPct: rt.cayenneHeatStacks * (heatMech.atkPctPerStack ?? 0.02),
        },
      },
      'buff-talent-cayenne-heat',
    );
  }

  private applyOperatorHeal(
    sourceOp: OperatorInstance | undefined,
    ally: OperatorInstance,
    rawHeal: number,
    viaProjectile: boolean,
    isCrit = false,
  ): void {
    if (ally.hp <= 0) return;
    const canReceiveHeal = ally.hp < ally.maxHp;
    let finalHeal = Math.max(1, Math.round(rawHeal));
    let critFlag = isCrit;

    if (sourceOp) {
      const mech = this.getTalentMechanic(sourceOp, 'strawberry-low-hp-shield');
      if (mech && ally.hp / Math.max(1, ally.maxHp) < (mech.healThresholdPct ?? 0.6)) {
        finalHeal = Math.max(1, Math.round(finalHeal * (1 + (mech.healBonusPct ?? 0.25))));
        critFlag = true;
        const shieldAmt = Math.max(1, Math.round(finalHeal * (mech.healShieldRatio ?? 0.2)));
        this.applyBuffToUnit(
          ally,
          {
            id: 'buff-talent-strawberry-icing',
            label: '温热糖衣',
            duration: mech.healShieldDuration ?? 4,
            color: '#F472B6',
            effects: { shieldAmount: shieldAmt },
          },
          ally.def,
          { x: ally.gridX, y: ally.gridY },
        );
        this.refreshOperatorStats(ally);
      }
    }

    ally.hp = Math.min(ally.maxHp, ally.hp + finalHeal);
    const onHealBuff = sourceOp && canReceiveHeal ? this.getTalentMechanic(sourceOp, 'heal-apply-buff')?.onHealBuff : undefined;
    if (sourceOp && onHealBuff) {
      this.applyBuffToUnit(ally, onHealBuff, ally.def, { x: ally.gridX, y: ally.gridY }, sourceOp.instanceId, sourceOp.def.id);
      this.refreshOperatorStats(ally);
    }
    this.pendingEvents.push({
      type: 'hit',
      x: ally.gridX,
      y: ally.gridY,
      amount: finalHeal,
      damageType: 'heal',
      isCrit: critFlag,
      targetId: ally.instanceId,
      sourceOperatorId: sourceOp?.instanceId,
      viaProjectile,
    });
  }

  private grantSkillSp(op: OperatorInstance, recovery: 'attack' | 'hit', excluded?: SkillInstance): void {
    for (let i = 0; i < op.skills.length; i++) {
      const skill = op.skills[i];
      if (skill === excluded || skill.def.spType !== recovery || !this.canRechargeSkill(op, skill)) continue;
      this.advanceSkillSpAmount(skill, 1);
      if (skill.def.triggerType === 'auto') {
        this.tryTriggerReadyAutoSkill(op, i);
      }
    }
  }

  private cleanupAndEvaluate(): void {
    // Operator deaths
    const deadOps = this.operators.filter((op) => op.hp <= 0);
    for (const dead of deadOps) {
      for (const enemy of this.enemies) {
        if (enemy.blockedByOperatorId === dead.instanceId) {
          enemy.blockedByOperatorId = null;
        }
      }
      const card = this.cards.find((c) => c.operatorId === dead.def.id);
      if (card) {
        this.prepareOperatorRedeploy(card, dead.computedStats.redeployTime.final);
      }
      this.talentRuntimeMap.delete(dead.instanceId);
    }
    if (deadOps.length > 0) {
      this.operators = this.operators.filter((op) => op.hp > 0);
    }

    // Enemy deaths and blue-gate leaks
    const survivingEnemies: EnemyInstance[] = [];
    for (const enemy of this.enemies) {
      if (enemy.hp <= 0) {
        this.defeatedEnemies += 1;
        this.defeatedByEnemyId[enemy.def.id] = (this.defeatedByEnemyId[enemy.def.id] ?? 0) + 1;
        this.defeatedOrLeakedEnemies += 1;
        this.pressureDomainNextAt.delete(enemy.instanceId);
        const attr = this.killAttribution.get(enemy.instanceId);
        this.killAttribution.delete(enemy.instanceId);
        this.enemyLastDisplacer.delete(enemy.instanceId);
        const killerOp = attr?.sourceOperatorId
          ? this.operators.find((o) => o.instanceId === attr.sourceOperatorId)
          : undefined;
        if (killerOp) {
          const ledgerMech = this.getTalentMechanic(killerOp, 'sera-ledger-retreat');
          if (ledgerMech) {
            const rt = this.getOrCreateTalentRuntime(killerOp.instanceId);
            rt.seraLedgerStacks = Math.min(ledgerMech.maxLedgerStacks ?? 6, rt.seraLedgerStacks + 1);
          }
        }
        const killerDefId = killerOp?.def.id ?? attr?.sourceOperatorDefId;
        const killCtx: {
          enemy: EnemyInstance;
          sourceOperatorId?: string;
          sourceOperatorDefId?: string;
          cause: 'damage' | 'pit' | 'device' | 'burn';
          costGain?: number;
        } = {
          enemy,
          sourceOperatorId: attr?.sourceOperatorId,
          sourceOperatorDefId: killerDefId,
          cause: attr?.cause ?? 'damage',
          costGain: killerOp ? this.getTalentMechanic(killerOp, 'kill-cost')?.killCostGain : undefined,
        };
        this.hookBus.emit('onKill', killCtx);
        if (killCtx.costGain && killCtx.costGain > 0) {
          this.cost = Math.min(this.stage.maxCost, this.cost + killCtx.costGain);
          this.pendingEvents.push({
            type: 'cost_gain',
            x: enemy.x,
            y: enemy.y,
            amount: killCtx.costGain,
          });
        }
        this.pendingEvents.push({
          type: 'enemy_die',
          enemyId: enemy.instanceId,
          enemyDefId: enemy.def.id,
          x: enemy.x,
          y: enemy.y,
          color: enemy.def.visual.primaryColor,
        });
        continue;
      }

      if (enemy.nextWaypointIndex >= enemy.waypoints.length) {
        if (!this.invincibleLife) {
          this.life = Math.max(0, this.life - enemy.def.lifePointCost);
        }
        this.leakedEnemies += 1;
        this.defeatedOrLeakedEnemies += 1;
        this.pressureDomainNextAt.delete(enemy.instanceId);
        this.enemyLastDisplacer.delete(enemy.instanceId);
        this.pendingEvents.push({
          type: 'enemy_leak',
          enemyDefId: enemy.def.id,
          x: enemy.x,
          y: enemy.y,
        });
        continue;
      }

      survivingEnemies.push(enemy);
    }
    this.enemies = survivingEnemies;

    if (this.life <= 0) {
      this.phase = 'defeat';
      this.clearPermanentSkills();
      return;
    }

    if (
      !this.isEndlessMode &&
      this.enemies.length === 0 &&
      this.scheduledSpawns.length > 0 &&
      this.scheduledSpawns.every((s) => s.spawned)
    ) {
      this.phase = 'victory';
      this.clearPermanentSkills();
    }
  }

  private clearPermanentSkills(): void {
    for (const op of this.operators) {
      const skill = op.skills.find((entry) => entry.isActive && entry.def.isPermanent);
      if (!skill) continue;
      skill.isActive = false;
      skill.activeRemaining = 0;
      this.refreshOperatorStats(op);
    }
  }

  public getSnapshot(): BattleSnapshot {
    const rule = this.stage.annihilationRule;
    const pendingByGroup = new Map<string, UpcomingWaveSummary>();
    for (const s of this.scheduledSpawns) {
      if (s.spawned) continue;
      const key = `${s.enemyId}::${s.routeId}`;
      const existing = pendingByGroup.get(key);
      const waitSec = Math.max(0, s.spawnTime - this.elapsedTime);
      if (existing) {
        existing.remainingCount += 1;
        existing.nextSpawnInSec = Math.min(existing.nextSpawnInSec, waitSec);
      } else {
        const enemyDef = ENEMY_MAP[s.enemyId];
        const route = this.stage.routes.find((r) => r.id === s.routeId);
        pendingByGroup.set(key, {
          enemyId: s.enemyId,
          enemyName: enemyDef?.name ?? s.enemyId,
          routeLabel: route?.label ?? s.routeId,
          isFlying: Boolean(enemyDef?.isFlying),
          nextSpawnInSec: waitSec,
          remainingCount: 1,
        });
      }
    }
    const upcomingWaves = Array.from(pendingByGroup.values())
      .sort((a, b) => a.nextSpawnInSec - b.nextSpawnInSec)
      .slice(0, 3);

    return {
      stage: this.stage,
      phase: this.phase,
      elapsedTime: this.elapsedTime,
      cost: this.cost,
      maxCost: this.stage.maxCost,
      life: this.life,
      maxLife: this.stage.initialLife,
      deploymentCount: this.getCurrentDeploymentCount(),
      deploymentLimit: this.deploymentLimit,
      totalEnemies: this.scheduledSpawns.length,
      defeatedOrLeakedEnemies: this.defeatedOrLeakedEnemies,
      defeatedEnemies: this.defeatedEnemies,
      defeatedByEnemyId: { ...this.defeatedByEnemyId },
      leakedEnemies: this.leakedEnemies,
      currentWave: this.currentWave,
      maxWaves: rule?.mode === 'multi_wave' ? (rule.maxWaves ?? this.generatedWaveCount) : null,
      isEndless: this.isEndlessMode,
      remainingPendingSpawns: this.scheduledSpawns.filter((s) => !s.spawned).length,
      upcomingWaves,
      isPaused: this.isPaused,
      timeScale: this.timeScale,
      isPreviewSlowMo: this.isPreviewSlowMo,
      invincibleLife: this.invincibleLife,
      crates: this.crates.map((c) => ({ ...c })),
      crateStock: this.crateStock,
      crateCost: this.crateCost,
      devices: this.devices.map((d) => ({ ...d })),
      dynamicRoutes: this.dynamicRoutes,
      cards: this.cards.map((c) => ({ ...c })),
      operators: this.operators.map((op) => ({
        ...op,
        skills: op.skills.map((s) => ({ ...s })),
        buffs: op.buffs.map((b) => ({ ...b })),
        blockedEnemyIds: [...op.blockedEnemyIds],
        elementalGauges: cloneElementalGauges(op.elementalGauges),
      })),
      enemies: this.enemies.map((e) => ({
        ...e,
        buffs: e.buffs.map((b) => ({ ...b })),
        skillStates: e.skillStates.map((s) => ({ ...s, triggered: [...s.triggered], points: s.points.map((p) => ({ ...p })) })),
        elementalGauges: cloneElementalGauges(e.elementalGauges),
      })),
      projectiles: this.projectiles.map((p) => ({
        ...p,
        onHitBuffs: p.onHitBuffs ? [...p.onHitBuffs] : undefined,
        onHitElemental: p.onHitElemental ? p.onHitElemental.map((spec) => ({ ...spec })) : undefined,
      })),
    };
  }
}
