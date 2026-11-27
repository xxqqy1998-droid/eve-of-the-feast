import { ENEMY_MAP } from '../data/enemies';
import { OPERATOR_MAP } from '../data/operators';
import type { BuffDef, Direction, EnemyDef, OperatorDef, StageDef } from '../data/types';
import {
  canDeployOnTile,
  computeRemainingRouteDistance,
  distanceBetween,
  getOperatorAttackTiles,
  isPointInTileSet,
} from './gridUtils';
import {
  computeEnemyStats,
  computeOperatorStats,
  type StatModifier,
} from './StatPipeline';
import {
  computeRevealedEnemyIds,
  isEnemyTargetableByOperator,
  isOperatorCamouflaged,
  isOperatorTargetableByEnemy,
  selectEnemyTarget,
  selectOperatorTargets,
} from './TargetSelection';
import type {
  BattleEngineOptions,
  BattleEvent,
  BattlePhase,
  BattleSnapshot,
  BattleSquadMember,
  BuffInstance,
  DeployCardState,
  EnemyInstance,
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
}

export class BattleEngine {
  private stage: StageDef;
  private squadMembers: BattleSquadMember[];
  private memberMap = new Map<string, BattleSquadMember>();
  private externalModifiers: StatModifier[];
  private stageModifiers: StatModifier[];
  private deploymentLimit: number;
  private phase: BattlePhase = 'playing';
  private elapsedTime = 0;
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
  private projectiles: ProjectileEntity[] = [];
  private revealedEnemyIds = new Set<string>();
  private scheduledSpawns: ScheduledSpawn[] = [];
  private defeatedOrLeakedEnemies = 0;
  private pendingEvents: BattleEvent[] = [];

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
    this.stageModifiers = options.stageModifiers ?? [];
    this.deploymentLimit = options.deploymentLimit ?? stage.deploymentLimit ?? 8;
    this.cost = stage.initialCost;
    this.life = stage.initialLife;
    this.initBattle();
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
      if (buff.effects.defFlat) {
        mods.push({
          id: `buff:${buff.id}:defFlat`,
          stat: 'def',
          sourceKind: 'buff',
          sourceLabel: buff.label,
          flat: buff.effects.defFlat,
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
    const mods: StatModifier[] = [...this.stageModifiers, ...this.externalModifiers];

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

  private initBattle(): void {
    this.phase = 'playing';
    this.elapsedTime = 0;
    this.cost = this.stage.initialCost;
    this.life = this.stage.initialLife;
    this.deployCounter = 0;
    this.instanceSeq = 0;
    this.operators = [];
    this.enemies = [];
    this.projectiles = [];
    this.revealedEnemyIds.clear();
    this.defeatedOrLeakedEnemies = 0;
    this.pendingEvents = [];
    this.memberMap.clear();

    this.cards = [];
    for (const member of this.squadMembers) {
      const def = OPERATOR_MAP[member.operatorId];
      if (!def) continue;
      this.memberMap.set(def.id, member);
      const staticStats = computeOperatorStats(def, this.getMemberStaticModifiers(member));
      this.cards.push({
        operatorId: def.id,
        def,
        isDeployed: false,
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
    for (const wave of this.stage.spawns) {
      for (let i = 0; i < wave.count; i++) {
        this.scheduledSpawns.push({
          enemyId: wave.enemyId,
          routeId: wave.routeId,
          spawnTime: wave.startTime + i * wave.interval,
          spawned: false,
        });
      }
    }
    this.scheduledSpawns.sort((a, b) => a.spawnTime - b.spawnTime);
  }

  public reset(): void {
    this.initBattle();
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
          sk.sp = sk.def.maxSp;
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
    if (card.countsTowardDeployLimit && this.getCurrentDeploymentCount() >= this.deploymentLimit) {
      return false;
    }
    if (this.cost < card.effectiveCost) return false;

    const tileType = this.stage.tiles[gridY][gridX];
    if (!canDeployOnTile(card.def.deployType, tileType)) return false;

    const occupied = this.operators.some((op) => op.gridX === gridX && op.gridY === gridY);
    return !occupied;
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
    const member = this.memberMap.get(operatorId);
    this.cost -= card.effectiveCost;
    card.isDeployed = true;
    card.redeployRemaining = 0;

    const slotLimit = member?.overrides?.unlockedSkillSlots;
    const rawSkills =
      slotLimit !== undefined ? card.def.skills.slice(0, Math.max(1, slotLimit)) : card.def.skills;

    const skills: SkillInstance[] = rawSkills.map((skillDef) => ({
      def: skillDef,
      sp: skillDef.initSp,
      isActive: false,
      activeRemaining: 0,
    }));

    const initialStats = computeOperatorStats(card.def, this.getMemberStaticModifiers(member));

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
      lastTargetX: null,
      hitFlashTimer: 0,
      attackAnimTimer: 0,
      spawnAnimTimer: 0.25,
    };

    this.operators.push(instance);
    this.updateStealthAndCamouflageState();
    this.pendingEvents.push({
      type: 'deploy',
      x: gridX,
      y: gridY,
    });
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
    const refund = Math.floor(refundCostBase * op.computedStats.retreatRefundRate.final);
    this.cost = Math.min(this.stage.maxCost, this.cost + refund);

    if (card) {
      card.isDeployed = false;
      card.redeployRemaining = op.computedStats.redeployTime.final;
      card.effectiveRedeployTime = op.computedStats.redeployTime.final;
    }

    this.updateStealthAndCamouflageState();
    return true;
  }

  public activateSkill(instanceId: string, skillIndex = 0): boolean {
    if (this.phase !== 'playing') return false;
    const op = this.operators.find((o) => o.instanceId === instanceId);
    if (!op) return false;

    const skill = op.skills[skillIndex];
    if (!skill) return false;
    if (skill.isActive || skill.sp < skill.def.maxSp) return false;

    skill.sp = 0;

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

    if (skill.def.effects.selfBuff) {
      this.applyBuffToList(op.buffs, skill.def.effects.selfBuff);
    }

    if (skill.def.duration > 0) {
      skill.isActive = true;
      skill.activeRemaining = skill.def.duration;
    }

    if (skill.def.resetAttackCooldown) {
      op.attackCooldown = 0;
      this.clearOperatorWindup(op);
      op.attackAnimTimer = 0;
    }

    this.refreshOperatorStats(op);
    this.updateStealthAndCamouflageState();

    this.pendingEvents.push({
      type: 'skill_activate',
      operatorInstanceId: op.instanceId,
      skillId: skill.def.id,
      x: op.gridX,
      y: op.gridY,
      skillName: skill.def.name,
      color: skill.def.accentColor,
    });

    return true;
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
    this.cost = Math.min(this.stage.maxCost, this.cost + this.stage.costRegenPerSec * dt);
    for (const card of this.cards) {
      if (!card.isDeployed && card.redeployRemaining > 0) {
        card.redeployRemaining = Math.max(0, card.redeployRemaining - dt);
      }
    }

    // 2. Spawn scheduled enemies
    for (const item of this.scheduledSpawns) {
      if (!item.spawned && this.elapsedTime >= item.spawnTime) {
        item.spawned = true;
        this.spawnEnemy(item.enemyId, item.routeId);
      }
    }

    // 3. Update operator timers, skills, blocking, and stealth/reveal zones
    this.updateOperatorsTimersAndSkills(dt);
    this.resolveBlocking();
    this.updateStealthAndCamouflageState();

    // 4. Update enemy movement & enemy attacks
    this.updateEnemies(dt);

    // 5. Update operator attacks / healing
    this.updateOperatorActions(dt);

    // 6. Advance logical physical projectiles & resolve impacts
    this.updateProjectiles(dt);

    // 7. Clean up dead operators/enemies and evaluate stage outcome
    this.cleanupAndEvaluate();
  }

  private spawnEnemy(enemyId: string, routeId: string): void {
    const def = ENEMY_MAP[enemyId];
    const route = this.stage.routes.find((r) => r.id === routeId);
    if (!def || !route || route.waypoints.length === 0) return;

    const start = route.waypoints[0];
    const nextIdx = route.waypoints.length > 1 ? 1 : 0;
    const initialStats = computeEnemyStats(def, [...this.stageModifiers, ...this.externalModifiers]);

    const enemy: EnemyInstance = {
      instanceId: `en-inst-${++this.instanceSeq}`,
      def,
      routeId,
      waypoints: route.waypoints,
      nextWaypointIndex: nextIdx,
      x: start.x,
      y: start.y,
      hp: initialStats.maxHp.final,
      maxHp: initialStats.maxHp.final,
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
      facingLeft: false,
      hitFlashTimer: 0,
      attackAnimTimer: 0,
      remainingDistance: computeRemainingRouteDistance(
        start.x,
        start.y,
        route.waypoints,
        nextIdx,
      ),
      buffs: [],
    };

    this.enemies.push(enemy);
  }

  private applyBuffToList(list: BuffInstance[], def: BuffDef): void {
    const existing = list.find((b) => b.id === def.id);
    if (existing) {
      existing.duration = def.duration;
      existing.remaining = def.duration;
      existing.effects = def.effects;
      return;
    }
    list.push({
      id: def.id,
      label: def.label,
      color: def.color,
      duration: def.duration,
      remaining: def.duration,
      tickTimer: 0.5,
      effects: def.effects,
    });
  }

  private isUnitStunned(buffs: BuffInstance[]): boolean {
    return buffs.some((b) => b.effects.stun);
  }

  private tickBuffList(
    unit: { hp: number; maxHp: number; buffs: BuffInstance[] },
    pos: { x: number; y: number },
    dt: number,
  ): void {
    for (let i = unit.buffs.length - 1; i >= 0; i--) {
      const buff = unit.buffs[i];
      buff.remaining -= dt;
      buff.tickTimer -= dt;

      while (buff.tickTimer <= 0 && buff.remaining > -0.001) {
        buff.tickTimer += 0.5;
        if (buff.effects.hotPerSec && unit.hp > 0 && unit.hp < unit.maxHp) {
          const heal = Math.max(1, Math.round(buff.effects.hotPerSec * 0.5));
          unit.hp = Math.min(unit.maxHp, unit.hp + heal);
          this.pendingEvents.push({
            type: 'hit',
            x: pos.x,
            y: pos.y,
            amount: heal,
            damageType: 'heal',
          });
        }
        if (buff.effects.dotPerSec && unit.hp > 0) {
          const dot = Math.max(1, Math.round(buff.effects.dotPerSec * 0.5));
          unit.hp = Math.max(0, unit.hp - dot);
          this.pendingEvents.push({
            type: 'hit',
            x: pos.x,
            y: pos.y,
            amount: dot,
            damageType: 'arts',
          });
        }
      }

      if (buff.remaining <= 0) {
        unit.buffs.splice(i, 1);
      }
    }
  }

  private updateOperatorsTimersAndSkills(dt: number): void {
    for (const op of this.operators) {
      op.hitFlashTimer = Math.max(0, op.hitFlashTimer - dt);
      op.attackAnimTimer = Math.max(0, op.attackAnimTimer - dt);
      op.spawnAnimTimer = Math.max(0, op.spawnAnimTimer - dt);
      op.attackCooldown = Math.max(0, op.attackCooldown - dt);
      this.tickBuffList(op, { x: op.gridX, y: op.gridY }, dt);

      for (let i = 0; i < op.skills.length; i++) {
        const skill = op.skills[i];
        if (skill.isActive) {
          skill.activeRemaining -= dt;
          if (skill.activeRemaining <= 0) {
            skill.isActive = false;
            skill.activeRemaining = 0;
          }
        } else if (skill.def.spType === 'auto' && skill.sp < skill.def.maxSp) {
          skill.sp = Math.min(skill.def.maxSp, skill.sp + dt);
          if (skill.def.triggerType === 'auto' && skill.sp >= skill.def.maxSp) {
            this.activateSkill(op.instanceId, i);
          }
        }
      }

      this.refreshOperatorStats(op);
    }
  }

  private resolveBlocking(): void {
    // Clear stale block references if enemy is gone or dead
    const activeEnemyMap = new Map(this.enemies.map((e) => [e.instanceId, e]));
    const activeOpMap = new Map(this.operators.map((o) => [o.instanceId, o]));

    for (const op of this.operators) {
      if (this.isUnitStunned(op.buffs)) {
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
        return Boolean(e && e.hp > 0 && e.blockedByOperatorId === op.instanceId);
      });
    }

    for (const enemy of this.enemies) {
      if (enemy.def.isFlying || enemy.hp <= 0) {
        enemy.blockedByOperatorId = null;
        continue;
      }

      // Keep existing block if blocker still alive, unstunned, and close enough
      if (enemy.blockedByOperatorId) {
        const blocker = activeOpMap.get(enemy.blockedByOperatorId);
        if (
          blocker &&
          blocker.hp > 0 &&
          !this.isUnitStunned(blocker.buffs) &&
          distanceBetween(enemy.x, enemy.y, blocker.gridX, blocker.gridY) <= 0.65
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

      // Try to find an available unstunned ground operator on or very near the enemy's position
      const candidates = this.operators
        .filter(
          (op) =>
            op.hp > 0 &&
            !this.isUnitStunned(op.buffs) &&
            op.computedStats.blockCount.final > op.blockedEnemyIds.length &&
            distanceBetween(enemy.x, enemy.y, op.gridX, op.gridY) <= 0.45,
        )
        .sort((a, b) => b.deployOrder - a.deployOrder);

      if (candidates.length > 0) {
        const blocker = candidates[0];
        enemy.blockedByOperatorId = blocker.instanceId;
        blocker.blockedEnemyIds.push(enemy.instanceId);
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
      enemy.isRevealed = !enemy.def.isStealth || this.revealedEnemyIds.has(enemy.instanceId);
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
      enemy.isAttackingRanged = false;
      this.tickBuffList(enemy, { x: enemy.x, y: enemy.y }, dt);
      this.refreshEnemyStats(enemy);
      if (enemy.hp <= 0 || this.isUnitStunned(enemy.buffs)) {
        this.clearEnemyWindup(enemy);
        continue;
      }

      // Active windup stage (can be canceled if target retreats/dies/gains camouflage or blocker breaks)
      if (enemy.attackState === 'windup') {
        const target = this.operators.find((o) => o.instanceId === enemy.windupTargetId);
        const stillValid =
          target &&
          target.hp > 0 &&
          (!enemy.windupIsRanged
            ? enemy.blockedByOperatorId === target.instanceId &&
              !target.buffs.some((b) => b.effects.invulnerable || b.effects.untargetable)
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

        if (isRanged) {
          enemy.attackPauseTimer = 0.2;
          this.spawnProjectile({
            kind: 'enemy_attack',
            sourceInstanceId: enemy.instanceId,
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
            onHitBuffs: enemy.def.onHitBuff ? [enemy.def.onHitBuff] : undefined,
          });
        } else {
          this.resolveEnemyHit(
            enemy.computedStats.atk.final,
            enemy.def.damageType,
            enemy.def.onHitBuff ? [enemy.def.onHitBuff] : undefined,
            target,
            false,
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
          }
          continue;
        }
      }

      // Case 2: Ranged / flying enemy pauses briefly right after releasing shot, marches between cooldowns
      if (enemy.attackPauseTimer > 0) {
        enemy.isAttackingRanged = true;
        continue;
      }

      if (enemy.def.attackRange > 0 && enemy.attackCooldown <= 0) {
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
          continue;
        }
      }

      // Case 3: Move along route waypoints (respecting slow buffs via StatPipeline)
      if (enemy.nextWaypointIndex < enemy.waypoints.length) {
        const targetWp = enemy.waypoints[enemy.nextWaypointIndex];
        const dx = targetWp.x - enemy.x;
        const dy = targetWp.y - enemy.y;
        const dist = Math.hypot(dx, dy);
        const stepDist = enemy.computedStats.moveSpeed.final * dt;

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

        enemy.remainingDistance = computeRemainingRouteDistance(
          enemy.x,
          enemy.y,
          enemy.waypoints,
          enemy.nextWaypointIndex,
        );
      }
    }
  }

  private resolveEnemyHit(
    rawAtk: number,
    damageType: 'physical' | 'arts',
    onHitBuffs: BuffDef[] | undefined,
    target: OperatorInstance,
    viaProjectile: boolean,
  ): void {
    this.refreshOperatorStats(target);
    const damage = this.calculateDamage(
      rawAtk,
      damageType,
      target.computedStats.def.final,
      target.computedStats.res.final,
    );

    target.hp = Math.max(0, target.hp - damage);
    target.hitFlashTimer = 0.14;

    if (onHitBuffs && onHitBuffs.length > 0) {
      for (const buff of onHitBuffs) {
        this.applyBuffToList(target.buffs, buff);
      }
      this.refreshOperatorStats(target);
    }

    // Charge hit-recovery SP on target operator if any skill uses 'hit'
    for (let i = 0; i < target.skills.length; i++) {
      const sk = target.skills[i];
      if (!sk.isActive && sk.def.spType === 'hit' && sk.sp < sk.def.maxSp) {
        sk.sp = Math.min(sk.def.maxSp, sk.sp + 1);
      }
    }

    this.pendingEvents.push({
      type: 'hit',
      x: target.gridX,
      y: target.gridY,
      amount: damage,
      damageType,
      targetId: target.instanceId,
      viaProjectile,
    });
  }

  private getEffectiveOperatorStats(op: OperatorInstance): {
    atk: number;
    def: number;
    attackInterval: number;
    maxTargets: number;
    splashRadius: number;
    onHitBuffs: BuffDef[];
  } {
    this.refreshOperatorStats(op);
    let maxTargets = 1;
    let splashRadius = op.def.splashRadius ?? 0;
    const onHitBuffs: BuffDef[] = [];
    if (op.def.onHitBuff) {
      onHitBuffs.push(op.def.onHitBuff);
    }

    for (const sk of op.skills) {
      if (!sk.isActive) continue;
      if (sk.def.effects.maxTargets) {
        maxTargets = Math.max(maxTargets, sk.def.effects.maxTargets);
      }
      if (sk.def.effects.aoeSplashRadius) {
        splashRadius = Math.max(splashRadius, sk.def.effects.aoeSplashRadius);
      }
      if (sk.def.effects.onHitBuff) {
        onHitBuffs.push(sk.def.effects.onHitBuff);
      }
    }

    return {
      atk: op.computedStats.atk.final,
      def: op.computedStats.def.final,
      attackInterval: op.computedStats.attackInterval,
      maxTargets,
      splashRadius,
      onHitBuffs,
    };
  }

  private applyOperatorHit(
    sourceInstanceId: string,
    baseAtk: number,
    damageType: 'physical' | 'arts',
    enemy: EnemyInstance,
    atk: number,
    onHitBuffs: BuffDef[],
    isSplash: boolean,
    viaProjectile = false,
    isCritOverride?: boolean,
  ): void {
    this.refreshEnemyStats(enemy);
    const dmg = this.calculateDamage(
      atk,
      damageType,
      enemy.computedStats.def.final,
      enemy.computedStats.res.final,
    );
    enemy.hp = Math.max(0, enemy.hp - dmg);
    enemy.hitFlashTimer = 0.14;
    for (const buff of onHitBuffs) {
      this.applyBuffToList(enemy.buffs, buff);
    }
    if (onHitBuffs.length > 0) {
      this.refreshEnemyStats(enemy);
    }
    this.pendingEvents.push({
      type: 'hit',
      x: enemy.x,
      y: enemy.y,
      amount: dmg,
      damageType,
      isCrit: isCritOverride !== undefined ? !isSplash && isCritOverride : !isSplash && atk > baseAtk * 1.15,
      targetId: enemy.instanceId,
      sourceOperatorId: sourceInstanceId,
      viaProjectile,
    });
  }

  private isOperatorRangedProjectile(def: OperatorDef): boolean {
    return def.role === 'sniper' || def.role === 'caster' || def.role === 'supporter';
  }

  private updateOperatorActions(dt: number): void {
    for (const op of this.operators) {
      if (op.hp <= 0 || this.isUnitStunned(op.buffs)) {
        this.clearOperatorWindup(op);
        continue;
      }

      const attackTiles = getOperatorAttackTiles(
        op.gridX,
        op.gridY,
        op.def.range,
        op.direction,
        this.stage.cols,
        this.stage.rows,
      );
      const stats = this.getEffectiveOperatorStats(op);

      if (op.attackState === 'windup') {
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
            );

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
          this.grantAttackSp(op);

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
          continue;
        }

        // Offensive windup validation (re-checks stealth/range so windup cancels if enemy re-enters stealth)
        const validEnemies = op.windupTargetIds
          .map((id) => this.enemies.find((e) => e.instanceId === id))
          .filter(
            (e): e is EnemyInstance =>
              Boolean(
                e &&
                  isEnemyTargetableByOperator(op, e, attackTiles, this.revealedEnemyIds),
              ),
          );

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
        this.grantAttackSp(op);

        const isRanged = this.isOperatorRangedProjectile(op.def);
        const damageType = op.def.damageType as 'physical' | 'arts';
        if (isRanged) {
          const projSpeed = this.getDefaultOperatorProjectileSpeed(op.def);
          for (const enemy of validEnemies) {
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
              damage: stats.atk,
              damageType,
              color: op.def.visual.secondaryColor,
              isCrit: stats.atk > op.def.atk * 1.15,
              splashRadius: stats.splashRadius,
              canTargetAir: op.def.canTargetAir,
              onHitBuffs: stats.onHitBuffs,
            });
          }
        } else {
          const hitEnemyIds = new Set<string>();
          for (const enemy of validEnemies) {
            hitEnemyIds.add(enemy.instanceId);
            this.applyOperatorHit(
              op.instanceId,
              op.def.atk,
              damageType,
              enemy,
              stats.atk,
              stats.onHitBuffs,
              false,
              false,
            );

            if (stats.splashRadius > 0) {
              for (const nearby of this.enemies) {
                if (nearby.hp <= 0 || hitEnemyIds.has(nearby.instanceId)) continue;
                if (nearby.def.isFlying && !op.def.canTargetAir) continue;
                if (distanceBetween(enemy.x, enemy.y, nearby.x, nearby.y) <= stats.splashRadius) {
                  hitEnemyIds.add(nearby.instanceId);
                  this.applyOperatorHit(
                    op.instanceId,
                    op.def.atk,
                    damageType,
                    nearby,
                    stats.atk,
                    stats.onHitBuffs,
                    true,
                    false,
                  );
                }
              }
            }
          }
        }
        continue;
      }

      // Idle: start windup if cooldown finished
      if (op.attackCooldown > 0) continue;

      if (op.def.damageType === 'heal') {
        const injured = this.operators
          .filter(
            (ally) =>
              ally.hp > 0 &&
              ally.hp < ally.maxHp &&
              isPointInTileSet(ally.gridX, ally.gridY, attackTiles),
          )
          .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)
          .slice(0, stats.maxTargets);

        if (injured.length > 0) {
          const windup = this.computeScaledWindup(
            this.getDefaultOperatorWindup(op.def),
            op.computedStats.aspd.final,
          );
          op.attackState = 'windup';
          op.windupDuration = windup;
          op.windupRemaining = windup;
          op.windupTargetIds = injured.map((ally) => ally.instanceId);
          op.attackAnimTimer = Math.max(0.18, windup);
        }
      } else {
        const targets = selectOperatorTargets(
          op,
          this.enemies,
          attackTiles,
          this.revealedEnemyIds,
          stats.maxTargets,
        );
        if (targets.length > 0) {
          const windup = this.computeScaledWindup(
            this.getDefaultOperatorWindup(op.def),
            op.computedStats.aspd.final,
          );
          op.lastTargetX = targets[0].x;
          op.attackState = 'windup';
          op.windupDuration = windup;
          op.windupRemaining = windup;
          op.windupTargetIds = targets.map((t) => t.instanceId);
          op.attackAnimTimer = Math.max(0.18, windup);
        }
      }
    }
  }

  private updateProjectiles(dt: number): void {
    const enemyMap = new Map(this.enemies.map((e) => [e.instanceId, e]));
    const opMap = new Map(this.operators.map((o) => [o.instanceId, o]));

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];

      // Update homing coordinates while live target remains on field
      if (p.kind === 'operator_attack') {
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
        const sourceDef = this.operators.find((o) => o.instanceId === p.sourceInstanceId)?.def;
        const baseAtk = sourceDef?.atk ?? p.damage;
        const hitIds = new Set<string>();
        const targetEnemy = enemyMap.get(p.targetInstanceId);
        const dmgType = p.damageType as 'physical' | 'arts';
        const buffs = p.onHitBuffs ?? [];

        if (targetEnemy && targetEnemy.hp > 0) {
          hitIds.add(targetEnemy.instanceId);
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
          );
        }

        if (p.splashRadius && p.splashRadius > 0) {
          for (const nearby of this.enemies) {
            if (nearby.hp <= 0 || hitIds.has(nearby.instanceId)) continue;
            if (nearby.def.isFlying && !p.canTargetAir) continue;
            if (distanceBetween(p.x, p.y, nearby.x, nearby.y) <= p.splashRadius) {
              hitIds.add(nearby.instanceId);
              this.applyOperatorHit(
                p.sourceInstanceId,
                baseAtk,
                dmgType,
                nearby,
                p.damage,
                buffs,
                true,
                true,
              );
            }
          }
        }
      } else if (p.kind === 'operator_heal') {
        const ally = opMap.get(p.targetInstanceId);
        if (ally && ally.hp > 0) {
          ally.hp = Math.min(ally.maxHp, ally.hp + p.damage);
          this.pendingEvents.push({
            type: 'hit',
            x: ally.gridX,
            y: ally.gridY,
            amount: p.damage,
            damageType: 'heal',
            isCrit: p.isCrit,
            targetId: ally.instanceId,
            sourceOperatorId: p.sourceInstanceId,
            viaProjectile: true,
          });
        }
      } else if (p.kind === 'enemy_attack') {
        const op = opMap.get(p.targetInstanceId);
        if (op && op.hp > 0) {
          this.resolveEnemyHit(
            p.damage,
            p.damageType as 'physical' | 'arts',
            p.onHitBuffs,
            op,
            true,
          );
        }
      }
    }
  }

  private grantAttackSp(op: OperatorInstance): void {
    for (let i = 0; i < op.skills.length; i++) {
      const sk = op.skills[i];
      if (!sk.isActive && sk.def.spType === 'attack' && sk.sp < sk.def.maxSp) {
        sk.sp = Math.min(sk.def.maxSp, sk.sp + 1);
        if (sk.def.triggerType === 'auto' && sk.sp >= sk.def.maxSp) {
          this.activateSkill(op.instanceId, i);
        }
      }
    }
  }

  private calculateDamage(
    atk: number,
    damageType: 'physical' | 'arts',
    targetDef: number,
    targetRes: number,
  ): number {
    if (damageType === 'physical') {
      return Math.max(Math.round(atk * 0.05), Math.round(atk - targetDef));
    }
    const resFactor = Math.max(0.05, 1 - targetRes / 100);
    return Math.max(Math.round(atk * 0.05), Math.round(atk * resFactor));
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
        card.isDeployed = false;
        card.redeployRemaining = dead.computedStats.redeployTime.final;
        card.effectiveRedeployTime = dead.computedStats.redeployTime.final;
      }
    }
    if (deadOps.length > 0) {
      this.operators = this.operators.filter((op) => op.hp > 0);
    }

    // Enemy deaths and blue-gate leaks
    const survivingEnemies: EnemyInstance[] = [];
    for (const enemy of this.enemies) {
      if (enemy.hp <= 0) {
        this.defeatedOrLeakedEnemies += 1;
        this.pendingEvents.push({
          type: 'enemy_die',
          enemyId: enemy.instanceId,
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
        this.defeatedOrLeakedEnemies += 1;
        this.pendingEvents.push({
          type: 'enemy_leak',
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
      return;
    }

    const allSpawned = this.scheduledSpawns.every((s) => s.spawned);
    if (this.scheduledSpawns.length > 0 && allSpawned && this.enemies.length === 0) {
      this.phase = 'victory';
    }
  }

  public getSnapshot(): BattleSnapshot {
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
      remainingPendingSpawns: this.scheduledSpawns.filter((s) => !s.spawned).length,
      upcomingWaves,
      isPaused: this.isPaused,
      timeScale: this.timeScale,
      isPreviewSlowMo: this.isPreviewSlowMo,
      invincibleLife: this.invincibleLife,
      cards: this.cards.map((c) => ({ ...c })),
      operators: this.operators.map((op) => ({
        ...op,
        skills: op.skills.map((s) => ({ ...s })),
        buffs: op.buffs.map((b) => ({ ...b })),
        blockedEnemyIds: [...op.blockedEnemyIds],
      })),
      enemies: this.enemies.map((e) => ({
        ...e,
        buffs: e.buffs.map((b) => ({ ...b })),
      })),
      projectiles: this.projectiles.map((p) => ({
        ...p,
        onHitBuffs: p.onHitBuffs ? [...p.onHitBuffs] : undefined,
      })),
    };
  }
}
