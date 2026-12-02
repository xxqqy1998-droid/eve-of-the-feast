import { Container, Sprite, Texture } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import type { SalamiPressureArt } from '../../assets/enemyBattleAssets';
import type { EnemyInstance } from '../../core/types';
import { CHAPTER2_ENEMY_MAP } from '../../data/chapter2Enemies';
import { SalamiPressureView } from '../SalamiPressureView';

describe('Salami pressure artwork', () => {
  it('uses distinct effects for a natural fade and a valve rupture', () => {
    const makeClip = (loop = false) => ({
      frames: [new Texture({ source: Texture.WHITE.source })],
      loop,
      frameMs: 90,
    });
    const clips = {
      open: makeClip(), domain: makeClip(true), fade: makeClip(), rupture: makeClip(),
      shoulder_red: makeClip(true), shoulder_overheat: makeClip(true),
    };
    const art: SalamiPressureArt = { center: [256, 256], referenceRadius: 222, clips };
    const ground = new Container();
    const air = new Container();
    const view = new SalamiPressureView(art, ground, air);
    const enemy: Pick<EnemyInstance, 'def' | 'buffs'> = {
      def: CHAPTER2_ENEMY_MAP['enemy-boss-salami'], buffs: [],
    };
    const phase = enemy.def.phaseMechanic!;
    const point = { x: 20, y: 30 };
    const advance = (dt = 0) => view.advance(enemy, 100, 120, 74, dt, { getBonePoint: () => point });
    const ring = ground.children[0] as Sprite;
    const steam = air.children[0] as Sprite;

    enemy.buffs = [{ ...phase.selfBuff, remaining: 8, tickTimer: 0 }];
    advance(0.1);
    expect(ring.texture).toBe(clips.open.frames[0]);
    expect(ring.scale.x).toBeCloseTo(3.4 * 74 / 222);
    advance();
    expect(ring.texture).toBe(clips.domain.frames[0]);
    expect(steam.texture).toBe(clips.shoulder_red.frames[0]);
    expect(steam.position.x).toBe(point.x);

    enemy.buffs = [];
    advance(0.1);
    expect(ring.texture).toBe(clips.fade.frames[0]);
    expect(steam.visible).toBe(false);
    advance();
    expect(ring.visible).toBe(false);

    enemy.buffs = [{ ...phase.selfBuff, remaining: 8, tickTimer: 0 }];
    advance();
    enemy.buffs = [{ ...phase.overheatBuff, remaining: 9, tickTimer: 0 }];
    advance();
    expect(ring.texture).toBe(clips.rupture.frames[0]);
    expect(steam.texture).toBe(clips.shoulder_overheat.frames[0]);

    view.destroy();
    expect(ground.children).toHaveLength(0);
    expect(air.children).toHaveLength(0);
  });
});
