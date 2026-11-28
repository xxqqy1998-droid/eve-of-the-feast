import { describe, expect, it } from 'vitest';
import { HookBus } from '../HookBus';
import type { OperatorInstance } from '../types';

describe('HookBus (Module A-7)', () => {
  it('invokes registered hooks in priority order and supports deregistration', () => {
    const bus = new HookBus();
    const order: string[] = [];

    bus.register({
      id: 'late',
      priority: 10,
      onTick: () => order.push('late'),
    });
    const unsubEarly = bus.register({
      id: 'early',
      priority: -5,
      onTick: () => order.push('early'),
    });

    bus.emit('onTick', { dt: 0.1, elapsedTime: 1, cost: 10 });
    expect(order).toEqual(['early', 'late']);

    unsubEarly();
    order.length = 0;
    bus.emit('onTick', { dt: 0.1, elapsedTime: 1.1, cost: 10 });
    expect(order).toEqual(['late']);
  });

  it('supports mutable atk transforms and short-circuit cancellation on interceptable hooks', () => {
    const bus = new HookBus();
    const visited: string[] = [];

    bus.register({
      id: 'amp',
      priority: 0,
      onBeforeAttack: (ctx) => {
        visited.push('amp');
        ctx.atk = Math.round(ctx.atk * 1.5);
      },
    });
    bus.register({
      id: 'stopper',
      priority: 1,
      onBeforeAttack: (ctx) => {
        visited.push('stopper');
        ctx.cancel = true;
      },
    });
    bus.register({
      id: 'never-called',
      priority: 2,
      onBeforeAttack: () => {
        visited.push('never-called');
      },
    });

    const ctx = {
      operator: {} as OperatorInstance,
      target: {} as never,
      atk: 200,
      damageType: 'physical' as const,
      cancel: false,
    };
    bus.emit('onBeforeAttack', ctx);
    expect(ctx.atk).toBe(300);
    expect(ctx.cancel).toBe(true);
    expect(visited).toEqual(['amp', 'stopper']);
  });
});
