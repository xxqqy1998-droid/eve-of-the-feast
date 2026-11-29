import type { DamageType, SkillDef } from '../data/types';
import type { EnemyInstance, OperatorInstance } from './types';

export interface DeployHookContext {
  operator: OperatorInstance;
  costGain?: number;
}

export interface RetreatHookContext {
  operator: OperatorInstance;
  refundCost: number;
}

export interface KillHookContext {
  enemy: EnemyInstance;
  sourceOperatorId?: string;
  sourceOperatorDefId?: string;
  cause: 'damage' | 'pit' | 'device' | 'burn';
  costGain?: number;
}

export interface BeforeAttackHookContext {
  operator: OperatorInstance;
  target: EnemyInstance;
  atk: number;
  damageType: Exclude<DamageType, 'heal'>;
  cancel?: boolean;
}

export interface HitHookContext {
  sourceOperator?: OperatorInstance;
  targetEnemy: EnemyInstance;
  damage: number;
  damageType: Exclude<DamageType, 'heal'>;
  isSplash: boolean;
  costGain?: number;
}

export interface TakeDamageHookContext {
  side: 'operator' | 'enemy';
  targetOperator?: OperatorInstance;
  targetEnemy?: EnemyInstance;
  amount: number;
  damageType: Exclude<DamageType, 'heal'>;
  cancel?: boolean;
}

export interface SkillStartHookContext {
  operator: OperatorInstance;
  skill: SkillDef;
  skillIndex: number;
}

export interface TickHookContext {
  dt: number;
  elapsedTime: number;
  cost: number;
}

export interface BattleHookEventMap {
  onDeploy: DeployHookContext;
  onRetreat: RetreatHookContext;
  onKill: KillHookContext;
  onBeforeAttack: BeforeAttackHookContext;
  onHit: HitHookContext;
  onTakeDamage: TakeDamageHookContext;
  onSkillStart: SkillStartHookContext;
  onTick: TickHookContext;
}

export type BattleHookName = keyof BattleHookEventMap;

export interface BattleHookListener {
  id: string;
  /** Lower priority executes earlier (default 0) */
  priority?: number;
  onDeploy?: (ctx: DeployHookContext) => void;
  onRetreat?: (ctx: RetreatHookContext) => void;
  onKill?: (ctx: KillHookContext) => void;
  onBeforeAttack?: (ctx: BeforeAttackHookContext) => void;
  onHit?: (ctx: HitHookContext) => void;
  onTakeDamage?: (ctx: TakeDamageHookContext) => void;
  onSkillStart?: (ctx: SkillStartHookContext) => void;
  onTick?: (ctx: TickHookContext) => void;
}

/**
 * Global Combat Event Hook Bus (Module A §8):
 * Dispatches battle lifecycle events in priority order with optional cancellation/mutation
 * for talents, roguelike relics, terrain traits, and future Mod extensions.
 */
export class HookBus {
  private listeners: BattleHookListener[] = [];

  public register(listener: BattleHookListener): () => void {
    const existingIdx = this.listeners.findIndex((l) => l.id === listener.id);
    if (existingIdx !== -1) {
      this.listeners[existingIdx] = listener;
    } else {
      this.listeners.push(listener);
    }
    this.listeners.sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0));
    return () => {
      this.unregister(listener.id);
    };
  }

  public unregister(id: string): boolean {
    const idx = this.listeners.findIndex((l) => l.id === id);
    if (idx === -1) return false;
    this.listeners.splice(idx, 1);
    return true;
  }

  public clear(): void {
    this.listeners = [];
  }

  public getListenerIds(): string[] {
    return this.listeners.map((l) => l.id);
  }

  public emit<K extends BattleHookName>(name: K, ctx: BattleHookEventMap[K]): void {
    for (const listener of this.listeners) {
      const handler = listener[name] as ((payload: BattleHookEventMap[K]) => void) | undefined;
      if (!handler) continue;
      handler(ctx);
      if ('cancel' in ctx && (ctx as { cancel?: boolean }).cancel) {
        return;
      }
    }
  }
}
