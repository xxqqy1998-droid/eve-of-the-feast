import { Sprite, Texture } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { BattleStatusEffectView, FrostBurstView } from '../BattleStatusEffects';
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

  it('loops chill at its foot anchor and removes it when freeze takes over', () => {
    const chill: BattleStatus = { kind: 'chill', sources: [] };
    const freeze: BattleStatus = { kind: 'freeze', sources: [] };
    const view = new BattleStatusEffectView({
      chill: { frames: [Texture.EMPTY, Texture.WHITE], frameSeconds: 0.14 },
    });

    view.draw([chill], 0, -7, 0.7);
    const mist = view.children[0] as Sprite;
    expect(mist.anchor.y).toBe(102 / 128);
    expect(mist.texture).toBe(Texture.EMPTY);
    view.draw([chill], 0.15, -6, 0.7);
    expect(mist.texture).toBe(Texture.WHITE);
    expect(view.y).toBe(-6);
    view.draw([chill], 0.29, -6, 0.7);
    expect(mist.texture).toBe(Texture.EMPTY);
    view.draw([chill, freeze], 0.3, -6, 0.7);
    expect(mist.destroyed).toBe(true);
    expect(view.children).toHaveLength(0);
    view.destroy({ children: true });
  });

  it('samples a frost burst by battle time and ends without looping', () => {
    const burst = new FrostBurstView({ frames: [Texture.EMPTY, Texture.WHITE], frameSeconds: 0.04 }, 1);
    expect(burst.advance(1)).toBe(true);
    expect(burst.texture).toBe(Texture.EMPTY);
    expect(burst.advance(1.05)).toBe(true);
    expect(burst.advance(1.05)).toBe(true);
    expect(burst.texture).toBe(Texture.WHITE);
    expect(burst.advance(1.09)).toBe(false);
    expect(burst.advance(0)).toBe(false);
    burst.destroy();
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
