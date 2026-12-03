import { Container, Sprite } from 'pixi.js';
import type { BattleStatusAnimation, BattleStatusEffect, BattleStatusEffects } from '../assets/battleStatusAssets';
import { getFullBattleStack, type BattleStatus } from './battleStatuses';

const FULL_STACK_EFFECTS: Readonly<Record<string, { buffId: string; effect: BattleStatusEffect }>> = {
  'op-cayenne': { buffId: 'buff-talent-cayenne-heat', effect: 'full-heat' },
  'op-macaron': { buffId: 'buff-talent-macaron-focus', effect: 'full-focus' },
  'op-pudding': { buffId: 'buff-talent-pudding-shell', effect: 'full-shell' },
};

const STATUS_ANCHOR_Y = 102 / 128;

export class FrostBurstView extends Sprite {
  private readonly animation: BattleStatusAnimation;
  private readonly startTime: number;

  constructor(animation: BattleStatusAnimation, startTime: number) {
    super(animation.frames[0]);
    this.animation = animation;
    this.startTime = startTime;
    this.anchor.set(0.5, STATUS_ANCHOR_Y);
    this.setSize(84);
  }

  advance(battleTime: number): boolean {
    const elapsed = battleTime - this.startTime;
    const frame = Math.floor(elapsed / this.animation.frameSeconds);
    if (frame < 0 || frame >= this.animation.frames.length) return false;
    this.texture = this.animation.frames[frame];
    return true;
  }
}

export class BattleStatusEffectView extends Container {
  private readonly textures: BattleStatusEffects;
  private readonly playing = new Map<BattleStatusEffect, { sprite: Sprite; startTime: number }>();

  constructor(textures: BattleStatusEffects) {
    super();
    this.textures = textures;
    this.label = 'statusEffects';
  }

  draw(statuses: readonly BattleStatus[], battleTime: number, footY: number, alpha: number, operatorId?: string): boolean {
    this.y = footY;
    this.alpha = alpha;
    const keys: BattleStatusEffect[] = [];
    if (statuses.some(({ kind }) => kind === 'burn')) keys.push('burn');
    if (statuses.some(({ kind }) => kind === 'poison')) keys.push('poison');
    if (statuses.some(({ kind }) => kind === 'chill') && !statuses.some(({ kind }) => kind === 'freeze')) {
      keys.push('chill');
    }
    const full = operatorId ? FULL_STACK_EFFECTS[operatorId] : undefined;
    const fullEffect = full && this.textures[full.effect] && getFullBattleStack(statuses, full.buffId)
      ? full.effect : undefined;
    if (fullEffect) keys.push(fullEffect);

    for (const [key, { sprite }] of this.playing) {
      if (keys.includes(key)) continue;
      sprite.destroy();
      this.playing.delete(key);
    }
    for (const key of keys) {
      const loop = this.textures[key];
      if (!loop) continue;
      let state = this.playing.get(key);
      if (state && state.startTime > battleTime) state.startTime = battleTime;
      if (!state) {
        const sprite = new Sprite(loop.frames[0]);
        sprite.anchor.set(0.5, STATUS_ANCHOR_Y);
        sprite.width = 84;
        sprite.height = 84;
        this.addChild(sprite);
        state = { sprite, startTime: battleTime };
        this.playing.set(key, state);
      }
      const frame = Math.floor((battleTime - state.startTime) / loop.frameSeconds) % loop.frames.length;
      state.sprite.texture = loop.frames[frame];
    }
    return fullEffect !== undefined;
  }
}
