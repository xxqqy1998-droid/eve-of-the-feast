import { Container, Sprite, Texture } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import type { PropArt } from '../../assets/battlefieldArt';
import bomb from '../../assets/maps/devices/candy_bomb/device.json';
import gramophone from '../../assets/maps/devices/gramophone/device.json';
import { BattlefieldPropView } from '../BattlefieldPropView';

function createView(def: unknown) {
  const config = def as PropArt['def'];
  const paths = [config.shadow, ...config.parts.map((part) => part.asset),
    ...config.animations.flatMap((clip) => clip.effects.map((effect) => effect.asset))];
  return new BattlefieldPropView({ def: config, textures: Object.fromEntries(paths.map((path) => [path, Texture.WHITE])) });
}

describe('battlefield prop timelines', () => {
  it('gives the owned gramophone a rotating disc and a horn emitter', () => {
    const view = createView(gramophone);
    const canvas = view.children[0] as Container;
    const disc = canvas.children[2] as Container;
    const rotor = disc.children[0] as Container;
    view.setBaseClip('owned');
    view.advance(0.375);
    expect(rotor.angle).toBeCloseTo(90);
    expect(view.getEmitter()).toMatchObject({ x: expect.closeTo(-10.15), y: expect.closeTo(-19.05) });
    view.destroy({ children: true });
  });

  it('hides a consumed bomb on the trigger frame and finishes its burst before disposal', () => {
    const view = createView(bomb);
    const art = view.children[0] as Container;
    view.setBaseClip('armed');
    view.advance(0);
    expect(view.play('trigger', true, true)).toBe(true);
    expect(view.advance(0.05)).toBe(true);
    expect(art.children.slice(1, 4).every((part) => part.alpha === 0)).toBe(true);
    expect(art.children.slice(4).some((part) => part instanceof Sprite && part.visible)).toBe(true);
    view.advance(2);
    expect(view.advance(0)).toBe(false);
    view.destroy({ children: true });
  });
});
