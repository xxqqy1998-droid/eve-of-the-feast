import { Sprite, Texture } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { BattleStatusEffectView } from '../BattleStatusEffects';
import type { BattleStatus } from '../battleStatuses';

describe('battle status effects', () => {
  it('plays a matching full-stack loop and removes it immediately when the stack drops', () => {
    const loop = { frames: [Texture.EMPTY, Texture.WHITE], frameSeconds: 0.125 };
    const view = new BattleStatusEffectView({ 'full-heat': loop });
    const heat = (count: number): BattleStatus => ({
      kind: 'stack',
      sources: [
        { buffId: 'different-stack', label: '另一个叠层', remaining: Infinity, stacks: { count: 1, max: 1 } },
        { buffId: 'buff-talent-cayenne-heat', label: '火候', remaining: Infinity, stacks: { count, max: 10 } },
      ],
    });

    expect(view.draw([heat(9)], 1, 19, 1, 'op-cayenne')).toBe(false);
    expect(view.children).toHaveLength(0);
    expect(view.draw([heat(10)], 2, 19, 1, 'op-cayenne')).toBe(true);
    const effect = view.children[0] as Sprite;
    expect(effect.texture).toBe(Texture.EMPTY);
    view.draw([heat(10)], 2.125, 19, 1, 'op-cayenne');
    expect(effect.texture).toBe(Texture.WHITE);
    expect(view.draw([heat(9)], 2.15, 19, 1, 'op-cayenne')).toBe(false);
    expect(view.children).toHaveLength(0);
    view.destroy({ children: true });
  });

  it('keeps poison with a moving unit and removes it without affecting burn', () => {
    const loop = { frames: [Texture.EMPTY, Texture.WHITE], frameSeconds: 0.125 };
    const view = new BattleStatusEffectView({ poison: loop, burn: loop });
    const burn: BattleStatus = { kind: 'burn', sources: [] };
    const poison: BattleStatus = { kind: 'poison', sources: [] };
    view.draw([burn, poison], 1, -7, 0.65);
    const [burnSprite, poisonSprite] = view.children;
    expect(view.y).toBe(-7);
    expect(view.alpha).toBe(0.65);
    expect(view.children).toHaveLength(2);
    view.draw([burn], 1.125, -9, 0.65);
    expect(view.children).toEqual([burnSprite]);
    expect(poisonSprite.destroyed).toBe(true);
    expect(view.y).toBe(-9);
    view.destroy({ children: true });
  });
});
