import { Container, Sprite, type Texture } from 'pixi.js';
import { ENEMY_EFFECT_TIMELINES, getEnemyEffects, type EnemyBattleRig, type EnemyEffectId } from '../assets/enemyBattleAssets';
import type { EnemyInstance } from '../core/types';
import { DessertRigPlayer } from './rig/DessertRigPlayer';
import { getPressureState } from './SalamiPressureView';

export class EnemyEffectView extends Sprite {
  private elapsed = 0;
  private readonly timeline;
  private readonly widthAtRest: number;

  constructor(texture: Texture, id: EnemyEffectId, widthAtRest: number) {
    super(texture);
    this.widthAtRest = widthAtRest;
    this.timeline = ENEMY_EFFECT_TIMELINES[id];
    this.anchor.set(this.timeline.uv[0], this.timeline.uv[1]);
    this.advance(0);
  }

  advance(dt: number): boolean {
    this.elapsed += dt;
    const { keys, durationSec, holdWhileShielded } = this.timeline;
    const progress = Math.min(1, this.elapsed / durationSec);
    const next = keys.findIndex((key) => key.time >= progress);
    const index = next < 0 ? keys.length - 1 : next;
    const end = keys[index];
    const start = keys[Math.max(0, index - 1)];
    const mix = end.time > start.time ? (progress - start.time) / (end.time - start.time) : 0;
    this.scale.set((this.widthAtRest / this.texture.width) * (start.scale + (end.scale - start.scale) * mix));
    this.alpha = start.alpha + (end.alpha - start.alpha) * mix;
    return progress < 1 || holdWhileShielded;
  }
}

export class EnemyRigView extends Container {
  readonly rig: DessertRigPlayer;
  private readonly def;
  private previous: { x: number; y: number; shield: number; hitFlash: number; displaced: boolean; revealed: boolean } | undefined;
  private readonly effectIds;
  private wasWindingUp = false;
  private broken = false;
  private brokenPoseApplied = false;
  private shieldBreakPending = false;
  private shieldView?: EnemyEffectView;
  private shieldBreakView?: EnemyEffectView;
  private defeatRemaining = 0;
  private oilDripCooldown = 0;

  get hasAuthoredHover(): boolean {
    return Boolean(this.def.floatingCenter);
  }

  constructor({ def, bundle }: EnemyBattleRig) {
    super();
    this.def = def;
    this.effectIds = getEnemyEffects(def.id);
    this.rig = new DessertRigPlayer(def, bundle.parts);
    this.rig.setExpressionHeadTextures(bundle.expressionHeads);
    this.rig.setScale(def.id === 'enemy-can-biscuit' ? 0.148 : 0.171);
    this.rig.view.y = 17;
    this.addChild(this.rig.view);
  }

  advance(enemy: EnemyInstance, dt: number, released: boolean, dodged: boolean,
    effects: Partial<Record<EnemyEffectId, Texture>>, brokeOnThisFrame: boolean): boolean {
    const previous = this.previous;
    const shieldBroke = brokeOnThisFrame || (previous !== undefined && previous.shield > 0 && enemy.shield <= 0);
    const attack = enemy.attackState === 'windup';
    const moved = previous !== undefined && (enemy.x !== previous.x || enemy.y !== previous.y) &&
      enemy.displacementRemaining <= 0 && !enemy.blockedByOperatorId;
    const hit = enemy.hitFlashTimer > (previous?.hitFlash ?? 0);
    const displaced = enemy.displacementRemaining > 0;
    const pushed = displaced && !previous?.displaced;
    const revealed = enemy.def.isStealth && enemy.isRevealed && !previous?.revealed;
    const current = this.rig.getCurrentClipId();
    this.previous = { x: enemy.x, y: enemy.y, shield: enemy.shield, hitFlash: enemy.hitFlashTimer, displaced, revealed: enemy.isRevealed };
    // The delivered textures face left; the shared player flips art authored facing right.
    this.rig.setFacing(enemy.facingLeft ? 'right' : 'left');

    if ((this.def.id === 'enemy-can-biscuit' && enemy.baseShield <= 0) || shieldBroke) this.broken = true;
    if (shieldBroke && this.def.clips.shield_break) this.shieldBreakPending = true;
    if (this.shieldBreakPending && !attack && !released) {
      this.rig.play('shield_break', { forceRestart: true, blendDuration: 0 });
      this.shieldBreakPending = false;
    } else if (released && current !== 'attack') {
      this.rig.play('attack', { forceRestart: true, blendDuration: 0, startAtHit: true });
    } else if (attack && !this.wasWindingUp) {
      this.rig.play('attack', { forceRestart: true, blendDuration: 0, windupDuration: enemy.windupDuration });
    } else if (!attack && !released && dodged && this.def.clips.dodge) {
      this.rig.play('dodge', { forceRestart: true, blendDuration: 0.04 });
    } else if (!attack && !released && pushed && this.def.clips.push) {
      this.rig.play('push', { forceRestart: true, blendDuration: 0.04 });
    } else if (!attack && !released && revealed && this.def.clips.reveal) {
      this.rig.play('reveal', { forceRestart: true, blendDuration: 0.04 });
    } else if (!attack && !released && hit && (current === 'idle' || current === 'move')) {
      this.rig.play('hit', { forceRestart: true, blendDuration: 0.04 });
    } else if (!attack && !released && (current === 'idle' || current === 'move' || this.wasWindingUp)) {
      this.rig.play(moved ? 'move' : 'idle');
    }

    const activeClip = this.rig.getCurrentClipId();
    const openPose = this.def.persistentStates?.shieldBroken;
    if (openPose && this.broken && !this.brokenPoseApplied && !this.shieldBreakPending && activeClip !== 'shield_break') {
      this.rig.setPoseOffsets(openPose);
      this.brokenPoseApplied = true;
    }
    const poses = this.def.persistentStates;
    if (poses?.pressureDomain || poses?.overheated) {
      const pressure = getPressureState(enemy);
      const phasePose = pressure === 'domain' ? poses.pressureDomain
        : pressure === 'overheat' ? poses.overheated : undefined;
      this.rig.setPoseOffsets({ ...(this.brokenPoseApplied ? openPose : undefined), ...phasePose });
    }
    this.rig.setExpression(activeClip === 'attack' ? 'focus' : activeClip === 'hit' || activeClip === 'shield_break'
      ? 'hurt' : 'normal');
    this.rig.update(attack && !this.wasWindingUp ? 0 : dt, attack);
    this.wasWindingUp = attack;

    const shield = this.effectIds?.shield;
    const shatter = this.effectIds?.shatter;
    const shieldTexture = shield && effects[shield];
    const shatterTexture = shatter && effects[shatter];
    if (shield && shieldTexture) {
      if (enemy.shield > 0 && !this.shieldView) {
        this.shieldView = new EnemyEffectView(shieldTexture, shield, 75);
        this.shieldView.y = -17;
        this.addChild(this.shieldView);
      } else if (enemy.shield <= 0 && this.shieldView) {
        this.shieldView.destroy();
        this.shieldView = undefined;
      }
      this.shieldView?.advance(dt);
    }
    if (shieldBroke && shatter && shatterTexture) {
      this.shieldBreakView?.destroy();
      this.shieldBreakView = new EnemyEffectView(shatterTexture, shatter, 76);
      this.shieldBreakView.y = -17;
      this.addChild(this.shieldBreakView);
    }
    if (this.shieldBreakView && !this.shieldBreakView.advance(dt)) {
      this.shieldBreakView.destroy();
      this.shieldBreakView = undefined;
    }
    if (this.def.id !== 'enemy-chili-rusher') return false;
    this.oilDripCooldown = Math.max(0, this.oilDripCooldown - dt);
    if (!moved || dt <= 0 || this.oilDripCooldown > 0) return false;
    this.oilDripCooldown = 0.32;
    return true;
  }

  beginDefeat(): void {
    this.shieldView?.destroy();
    this.shieldView = undefined;
    this.rig.setExpression('hurt');
    this.rig.play('defeat', { forceRestart: true, blendDuration: 0.05 });
    this.defeatRemaining = this.def.clips.defeat.duration;
  }

  advanceDefeat(dt: number): boolean {
    this.rig.update(dt);
    this.defeatRemaining -= dt;
    return this.defeatRemaining > 0;
  }
}
