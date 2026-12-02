import { Sprite, Texture, type Container } from 'pixi.js';
import type { PressureClipArt, SalamiPressureArt } from '../assets/enemyBattleAssets';
import type { EnemyInstance } from '../core/types';
import type { DessertRigPlayer } from './rig/DessertRigPlayer';

const shoulderEmitters = [
  { bone: 'hat', uv: [0.62, 0.11] },
  { bone: 'hairBack', uv: [0.43, 0.11] },
] as const;

export function getPressureState(enemy: Pick<EnemyInstance, 'def' | 'buffs'>) {
  const phase = enemy.def.phaseMechanic;
  if (!phase) return 'normal';
  if (enemy.buffs.some((buff) => buff.id === phase.overheatBuff.id && buff.remaining > 0)) return 'overheat';
  if (enemy.buffs.some((buff) => buff.id === phase.selfBuff.id && buff.remaining > 0)) return 'domain';
  return 'normal';
}

function frameAt(clip: PressureClipArt, time: number): Texture | undefined {
  const index = Math.floor(time / clip.frameMs);
  return clip.frames[clip.loop ? index % clip.frames.length : index];
}

export class SalamiPressureView {
  private readonly art: SalamiPressureArt;
  private readonly steamLayer: Container;
  private readonly ring = new Sprite(Texture.EMPTY);
  private readonly steam = shoulderEmitters.map(() => new Sprite(Texture.EMPTY));
  private state: ReturnType<typeof getPressureState> = 'normal';
  private ringClip: 'open' | 'domain' | 'fade' | 'rupture' | undefined;
  private ringTime = 0;
  private steamTime = 0;

  constructor(
    art: SalamiPressureArt,
    ringLayer: Container,
    steamLayer: Container,
  ) {
    this.art = art;
    this.steamLayer = steamLayer;
    ringLayer.addChild(this.ring);
    for (const sprite of this.steam) {
      sprite.anchor.set(0.5, 0.78);
      steamLayer.addChild(sprite);
    }
  }

  advance(
    enemy: Pick<EnemyInstance, 'def' | 'buffs'>,
    x: number,
    y: number,
    tileSize: number,
    dt: number,
    rig?: Pick<DessertRigPlayer, 'getBonePoint'>,
  ): void {
    const state = getPressureState(enemy);
    if (state !== this.state) {
      const nextClip = state === 'domain' ? 'open' : this.state === 'domain'
        ? (state === 'overheat' ? 'rupture' : 'fade') : undefined;
      if (nextClip) {
        this.ringClip = nextClip;
        this.ringTime = 0;
      }
      this.steamTime = 0;
      this.state = state;
    }

    let frame = this.ringClip ? frameAt(this.art.clips[this.ringClip], this.ringTime) : undefined;
    if (!frame && this.ringClip === 'open') {
      this.ringClip = 'domain';
      this.ringTime = 0;
      frame = this.art.clips.domain.frames[0];
    }
    const phase = enemy.def.phaseMechanic;
    this.ring.visible = Boolean(frame && phase);
    if (frame && phase) {
      this.ring.texture = frame;
      this.ring.anchor.set(this.art.center[0] / frame.width, this.art.center[1] / frame.height);
      this.ring.scale.set(phase.auraRadius * tileSize / this.art.referenceRadius);
      this.ring.position.set(x, y);
    } else {
      this.ringClip = undefined;
    }

    const steamClip = state === 'domain' ? this.art.clips.shoulder_red
      : state === 'overheat' ? this.art.clips.shoulder_overheat : undefined;
    const steamFrame = steamClip ? frameAt(steamClip, this.steamTime) : undefined;
    this.steam.forEach((sprite, index) => {
      const { bone, uv } = shoulderEmitters[index];
      const point = steamFrame && rig?.getBonePoint(bone, uv);
      sprite.visible = Boolean(point);
      if (!point || !steamFrame) return;
      sprite.texture = steamFrame;
      sprite.scale.set(48 / steamFrame.width);
      sprite.position.copyFrom(this.steamLayer.toLocal(point));
    });
    this.ringTime += dt * 1000;
    this.steamTime += dt * 1000;
  }

  destroy(): void {
    this.ring.destroy();
    for (const sprite of this.steam) sprite.destroy();
  }
}
