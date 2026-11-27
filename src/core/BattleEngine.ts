import { ENEMY_MAP } from '../data/enemies';
import { OPERATOR_MAP } from '../data/operators';
import type { BuffDef, Direction, StageDef } from '../data/types';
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
    }

    return mods;
  }

  private refreshOperatorStats(op: OperatorInstance): void {
    op.computedStats = computeOperatorStats(op.def, this.collectOperatorModifiers(op));
    op.maxHp = op.computedStats.maxHp.final;
    op.hp = Math.min(op.hp, op.maxHp);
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
      attackCooldown: 0.15,
      computedStats: initialStats,
      skills,
      buffs: [],
      blockedEnemyIds: [],
      lastTargetX: null,
      hitFlashTimer: 0,
      attackAnimTimer: 0,
      spawnAnimTimer: 0.25,
    };

    this.operators.push(instance);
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

    this.refreshOperatorStats(op);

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

    // 3. Update operator timers, skills, and blocking
    this.updateOperatorsTimersAndSkills(dt);
    this.resolveBlocking();

    // 4. Update enemy movement & enemy attacks
    this.updateEnemies(dt);

    // 5. Update operator attacks / healing
    this.updateOperatorActions(dt);

    // 6. Clean up dead operators/enemies and evaluate stage outcome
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
      computedStats: initialStats,
      blockedByOperatorId: null,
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
        continue;
      }

      // Case 1: Blocked by a ground operator -> stop and attack blocker
      if (enemy.blockedByOperatorId) {
        const blocker = this.operators.find((o) => o.instanceId === enemy.blockedByOperatorId);
        if (blocker && blocker.hp > 0) {
          enemy.facingLeft = blocker.gridX < enemy.x;
          if (enemy.attackCooldown <= 0) {
            this.performEnemyAttack(enemy, blocker);
            enemy.attackCooldown = enemy.computedStats.attackInterval;
          }
          continue;
        }
      }

      // Case 2: Ranged / flying enemy pauses briefly ONLY while firing, keeps moving between shots
      if (enemy.attackPauseTimer > 0) {
        enemy.isAttackingRanged = true;
        continue;
      }

      if (enemy.def.attackRange > 0 && enemy.attackCooldown <= 0) {
        const target = this.findEnemyRangedTarget(enemy);
        if (target) {
          enemy.isAttackingRanged = true;
          enemy.facingLeft = target.gridX < enemy.x;
          this.performEnemyAttack(enemy, target);
          enemy.attackCooldown = enemy.computedStats.attackInterval;
          enemy.attackPauseTimer = 0.35;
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

  private findEnemyRangedTarget(enemy: EnemyInstance): OperatorInstance | null {
    let best: OperatorInstance | null = null;
    for (const op of this.operators) {
      if (op.hp <= 0) continue;
      if (!enemy.def.canAttackHighGround && op.def.deployType === 'high') continue;

      const dist = distanceBetween(enemy.x, enemy.y, op.gridX, op.gridY);
      if (dist <= enemy.def.attackRange) {
        // Arknights core rule: enemies prioritize the MOST RECENTLY deployed operator
        if (!best || op.deployOrder > best.deployOrder) {
          best = op;
        }
      }
    }
    return best;
  }

  private performEnemyAttack(enemy: EnemyInstance, target: OperatorInstance): void {
    enemy.attackAnimTimer = 0.18;
    this.refreshEnemyStats(enemy);
    this.refreshOperatorStats(target);
    const damage = this.calculateDamage(
      enemy.computedStats.atk.final,
      enemy.def.damageType,
      target.computedStats.def.final,
      target.computedStats.res.final,
    );

    target.hp = Math.max(0, target.hp - damage);
    target.hitFlashTimer = 0.14;

    if (enemy.def.onHitBuff) {
      this.applyBuffToList(target.buffs, enemy.def.onHitBuff);
      this.refreshOperatorStats(target);
    }

    // Charge hit-recovery SP on target operator if any skill uses 'hit'
    for (let i = 0; i < target.skills.length; i++) {
      const sk = target.skills[i];
      if (!sk.isActive && sk.def.spType === 'hit' && sk.sp < sk.def.maxSp) {
        sk.sp = Math.min(sk.def.maxSp, sk.sp + 1);
      }
    }

    if (enemy.def.attackRange > 0) {
      this.pendingEvents.push({
        type: 'projectile',
        fromX: enemy.x,
        fromY: enemy.y,
        toX: target.gridX,
        toY: target.gridY,
        color: enemy.def.visual.secondaryColor,
        damageType: enemy.def.damageType,
      });
    }

    this.pendingEvents.push({
      type: 'hit',
      x: target.gridX,
      y: target.gridY,
      amount: damage,
      damageType: enemy.def.damageType,
      targetId: target.instanceId,
      viaProjectile: enemy.def.attackRange > 0,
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
    op: OperatorInstance,
    enemy: EnemyInstance,
    atk: number,
    onHitBuffs: BuffDef[],
    isSplash: boolean,
    viaProjectile = false,
  ): void {
    this.refreshEnemyStats(enemy);
    const dmg = this.calculateDamage(
      atk,
      op.def.damageType as 'physical' | 'arts',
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
      damageType: op.def.damageType,
      isCrit: !isSplash && atk > op.def.atk * 1.15,
      targetId: enemy.instanceId,
      sourceOperatorId: op.instanceId,
      viaProjectile,
    });
  }

  private updateOperatorActions(_dt: number): void {
    for (const op of this.operators) {
      if (op.hp <= 0 || op.attackCooldown > 0 || this.isUnitStunned(op.buffs)) continue;

      const attackTiles = getOperatorAttackTiles(
        op.gridX,
        op.gridY,
        op.def.range,
        op.direction,
        this.stage.cols,
        this.stage.rows,
      );
      const stats = this.getEffectiveOperatorStats(op);

      if (op.def.damageType === 'heal') {
        // Medic: heal injured allies in range with lowest HP ratio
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
          op.attackAnimTimer = 0.2;
          op.attackCooldown = stats.attackInterval;
          this.grantAttackSp(op);

          for (const ally of injured) {
            const healAmount = stats.atk;
            ally.hp = Math.min(ally.maxHp, ally.hp + healAmount);

            this.pendingEvents.push({
              type: 'projectile',
              fromX: op.gridX,
              fromY: op.gridY,
              toX: ally.gridX,
              toY: ally.gridY,
              color: '#FB7185',
              damageType: 'heal',
            });
            this.pendingEvents.push({
              type: 'hit',
              x: ally.gridX,
              y: ally.gridY,
              amount: healAmount,
              damageType: 'heal',
              isCrit: stats.atk > op.def.atk * 1.25,
              targetId: ally.instanceId,
              sourceOperatorId: op.instanceId,
              viaProjectile: true,
            });
          }
        }
      } else {
        // Offensive operator
        const targets = this.findOperatorAttackTargets(op, attackTiles, stats.maxTargets);
        if (targets.length > 0) {
          op.lastTargetX = targets[0].x;
          op.attackAnimTimer = 0.18;
          op.attackCooldown = stats.attackInterval;
          this.grantAttackSp(op);

          const isRangedProjectile =
            op.def.role === 'sniper' ||
            op.def.role === 'caster' ||
            op.def.role === 'supporter';

          const hitEnemyIds = new Set<string>();
          for (const enemy of targets) {
            hitEnemyIds.add(enemy.instanceId);
            this.applyOperatorHit(op, enemy, stats.atk, stats.onHitBuffs, false, isRangedProjectile);

            if (isRangedProjectile) {
              this.pendingEvents.push({
                type: 'projectile',
                fromX: op.gridX,
                fromY: op.gridY,
                toX: enemy.x,
                toY: enemy.y,
                color: op.def.visual.secondaryColor,
                damageType: op.def.damageType,
              });
            }

            if (stats.splashRadius > 0) {
              for (const nearby of this.enemies) {
                if (nearby.hp <= 0 || hitEnemyIds.has(nearby.instanceId)) continue;
                if (nearby.def.isFlying && !op.def.canTargetAir) continue;
                if (distanceBetween(enemy.x, enemy.y, nearby.x, nearby.y) <= stats.splashRadius) {
                  hitEnemyIds.add(nearby.instanceId);
                  this.applyOperatorHit(op, nearby, stats.atk, stats.onHitBuffs, true, isRangedProjectile);
                }
              }
            }
          }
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

  private findOperatorAttackTargets(
    op: OperatorInstance,
    attackTiles: { x: number; y: number }[],
    maxTargets: number,
  ): EnemyInstance[] {
    const blockedSet = new Set(op.blockedEnemyIds);

    const candidates = this.enemies.filter((enemy) => {
      if (enemy.hp <= 0) return false;
      if (enemy.def.isFlying && !op.def.canTargetAir) return false;
      // Blocked enemies by this operator are always attackable even if slightly offset
      if (blockedSet.has(enemy.instanceId)) return true;
      return isPointInTileSet(enemy.x, enemy.y, attackTiles);
    });

    candidates.sort((a, b) => {
      const aBlocked = blockedSet.has(a.instanceId) ? 1 : 0;
      const bBlocked = blockedSet.has(b.instanceId) ? 1 : 0;
      if (aBlocked !== bBlocked) return bBlocked - aBlocked;

      if (op.def.prioritizeAir) {
        const aAir = a.def.isFlying ? 1 : 0;
        const bAir = b.def.isFlying ? 1 : 0;
        if (aAir !== bAir) return bAir - aAir;
      }

      return a.remainingDistance - b.remainingDistance;
    });

    return candidates.slice(0, maxTargets);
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
    };
  }
}
