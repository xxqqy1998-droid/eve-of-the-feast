import { Container, Graphics, Matrix, Sprite, type Texture } from 'pixi.js';
import type { RigPartAssetEntry } from './croissantPlaceholderTextures';
import { lerpTransform, resolveClipTracks, sampleBoneTransform } from './rigAnimationMath';
import type {
  AnimationClipDef,
  BoneName,
  BoneNodeDef,
  BoneTransform,
  ExpressionMood,
  Keyframe,
  RigCharacterDef,
  RigModParameters,
} from './types';

export interface RigPlayOptions {
  /** Override duration (seconds) — useful to sync attack clip to module A ASPD/windup */
  durationOverride?: number;
  /** Measured simulation windup, already scaled by ASPD. */
  windupDuration?: number;
  startAtHit?: boolean;
  blendDuration?: number;
  forceRestart?: boolean;
  onHitFrame?: () => void;
  onComplete?: () => void;
}

const DEFAULT_PARAMS: RigModParameters = {
  tempoMultiplier: 1.0,
  bounceAmplitude: 1.0,
  swingAmplitude: 1.0,
};

/**
 * Reusable PixiJS v8 hierarchical 2D cutout skeletal animation player.
 * Uses Spine-style decoupled bone transform hierarchy + flat z-ordered draw slots,
 * so child bones (e.g. hairBack under head) follow parent motion while rendering behind torso.
 */
export class DessertRigPlayer {
  readonly view = new Container();
  private readonly facingRoot = new Container();
  private readonly entityContainer = new Container();
  private readonly shadowGfx = new Graphics();
  private readonly whirlwindFxLayer = new Container();
  private readonly whirlwindFxGfx = new Graphics();
  private readonly bladeFlashGfx = new Graphics();
  private bladeFlashOrigin?: { x: number; y: number };
  private readonly impactSkillGfx = new Graphics();
  private impactSkillFx?: {
    flash: NonNullable<AnimationClipDef['bladeFlash']>;
    origin: { x: number; y: number };
    facing: number;
    elapsed: number;
  };
  private readonly chargeFxLayer = new Container();
  private readonly chargeFxGfx = new Graphics();
  private readonly gizmoLayer = new Graphics();
  private readonly expressionLayer = new Container();
  private readonly expressionGfx = new Graphics();

  private readonly boneMap = new Map<BoneName, BoneNodeDef>();
  private readonly boneOrder: BoneNodeDef[] = [];
  private readonly localMatrices = new Map<BoneName, Matrix>();
  private readonly worldMatrices = new Map<BoneName, Matrix>();
  private readonly worldAlphas = new Map<BoneName, number>();
  private readonly partSprites = new Map<BoneName, Sprite>();
  private readonly lastTransforms = new Map<BoneName, BoneTransform>();
  private readonly blendFromTransforms = new Map<BoneName, BoneTransform>();
  private expressionHeadTextures: Partial<Record<ExpressionMood, Texture>> = {};

  private readonly def: RigCharacterDef;
  private assets: Record<string, RigPartAssetEntry>;
  private params: RigModParameters = { ...DEFAULT_PARAMS };
  private clipOverrides: Record<string, Partial<Record<BoneName, Keyframe[]>>> = {};
  private resolvedTracksCache = new Map<string, Partial<Record<BoneName, Keyframe[]>>>();
  private hasSkewTracks = false;
  private poseOffsets: Partial<Record<BoneName, Omit<Keyframe, 'time'>>> = {};

  private currentClipId: string;
  private elapsed = 0;
  private activeDuration = 1.0;
  private blendElapsed = 0;
  private blendDuration = 0.12;
  private isBlending = false;
  private hitFired = false;
  private hitFlashTimer = 0;
  private showBones = false;
  private expressionMood: ExpressionMood = 'normal';
  private blinkTimer = 2.4;
  private isBlinking = false;
  private aspd = 100;

  private activeOptions: RigPlayOptions = {};
  private queuedHitCallbacks: (() => void)[] = [];

  constructor(def: RigCharacterDef, assets: Record<string, RigPartAssetEntry>) {
    this.def = def;
    this.assets = assets;
    this.currentClipId = def.defaultClip;

    this.entityContainer.sortableChildren = true;
    this.shadowGfx.ellipse(0, 2, 34, 11).fill({ color: 0x5c3d2e, alpha: 0.22 });

    this.whirlwindFxLayer.addChild(this.whirlwindFxGfx);
    this.whirlwindFxLayer.visible = false;
    this.drawWhirlwindFxGraphic();

    this.chargeFxLayer.addChild(this.chargeFxGfx);
    this.chargeFxLayer.visible = false;
    this.drawChargeFxGraphic();

    this.facingRoot.addChild(
      this.shadowGfx,
      this.chargeFxLayer,
      this.whirlwindFxLayer,
      this.entityContainer,
      this.bladeFlashGfx,
      this.impactSkillGfx,
    );
    this.view.addChild(this.facingRoot, this.gizmoLayer);

    this.setFacing('right');
    this.buildSkeletonAndSlots();
    this.rebuildTrackCache();
    this.play(def.defaultClip, { blendDuration: 0, forceRestart: true });
    this.update(0);
  }

  private buildSkeletonAndSlots(): void {
    for (const bone of this.def.bones) {
      this.boneMap.set(bone.name, bone);
      this.localMatrices.set(bone.name, new Matrix());
      this.worldMatrices.set(bone.name, new Matrix());
    }

    // Topological order so parents always precede children
    const visited = new Set<BoneName>();
    const visit = (bone: BoneNodeDef) => {
      if (visited.has(bone.name)) return;
      if (bone.parent) {
        const parentDef = this.boneMap.get(bone.parent);
        if (parentDef) visit(parentDef);
      }
      visited.add(bone.name);
      this.boneOrder.push(bone);
    };
    for (const bone of this.def.bones) {
      visit(bone);
    }

    for (const bone of this.def.bones) {
      if (bone.partId && this.assets[bone.partId]) {
        const sprite = new Sprite(this.assets[bone.partId].texture);
        sprite.anchor.set(bone.anchorX ?? 0.5, bone.anchorY ?? 0.5);
        if (bone.width && bone.height) {
          sprite.width = bone.width;
          sprite.height = bone.height;
        }
        sprite.zIndex = bone.zIndex;
        this.entityContainer.addChild(sprite);
        this.partSprites.set(bone.name, sprite);
      }
    }

    // Keep procedural expressions above the head sprite.
    this.expressionLayer.zIndex = Math.max(65, (this.boneMap.get('head')?.zIndex ?? 0) + 1);
    this.expressionLayer.addChild(this.expressionGfx);
    this.entityContainer.addChild(this.expressionLayer);
  }

  private drawWhirlwindFxGraphic(): void {
    const g = this.whirlwindFxGfx;
    g.clear();
    const style = this.def.skillFx?.style ?? 'butter_whirlwind';
    const primary = Number.parseInt((this.def.skillFx?.primaryColor ?? '#FDE047').replace('#', ''), 16);
    const secondary = Number.parseInt((this.def.skillFx?.secondaryColor ?? '#FB923C').replace('#', ''), 16);
    const accent = Number.parseInt((this.def.skillFx?.accentColor ?? '#FB7185').replace('#', ''), 16);

    if (style === 'cream_heal_bloom') {
      // Soft whipped-cream pink swirl & healing crosses
      g.arc(0, 0, 52, 0.1, Math.PI * 0.95).stroke({ width: 6, color: primary, alpha: 0.72 });
      g.arc(0, 0, 52, Math.PI + 0.15, Math.PI * 1.95).stroke({ width: 6, color: secondary, alpha: 0.9 });
      g.arc(0, 0, 36, -0.3, Math.PI * 0.75).stroke({ width: 4, color: 0xffffff, alpha: 0.92 });
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.3;
        const cx = Math.cos(a) * 56;
        const cy = Math.sin(a) * 56;
        g.roundRect(cx - 5, cy - 1.6, 10, 3.2, 1.5).fill({ color: accent, alpha: 0.9 });
        g.roundRect(cx - 1.6, cy - 5, 3.2, 10, 1.5).fill({ color: accent, alpha: 0.9 });
      }
      return;
    }

    if (style === 'citrus_burst_ring') {
      // Crisp lemon & mint starburst shockwaves
      g.circle(0, 0, 50).stroke({ width: 4.5, color: primary, alpha: 0.85 });
      g.arc(0, 0, 60, 0.25, Math.PI * 0.85).stroke({ width: 5.5, color: secondary, alpha: 0.85 });
      g.arc(0, 0, 60, Math.PI + 0.25, Math.PI * 1.85).stroke({ width: 5.5, color: secondary, alpha: 0.85 });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const sx = Math.cos(a) * 58;
        const sy = Math.sin(a) * 58;
        g.poly([
          { x: sx, y: sy - 5.5 },
          { x: sx + 4, y: sy },
          { x: sx, y: sy + 5.5 },
          { x: sx - 4, y: sy },
        ]).fill({ color: i % 2 === 0 ? primary : accent });
      }
      return;
    }

    if (style === 'caramel_fortress_shield') {
      // Hexagonal amber caramel barrier dome + emerald regen pips
      const pts: { x: number; y: number }[] = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
        pts.push({ x: Math.cos(a) * 54, y: Math.sin(a) * 54 });
      }
      g.poly(pts).fill({ color: secondary, alpha: 0.22 }).stroke({ width: 5.5, color: primary, alpha: 0.9 });
      g.circle(0, 0, 38).stroke({ width: 3.5, color: 0xfef3c7, alpha: 0.85 });
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        g.circle(Math.cos(a) * 60, Math.sin(a) * 60, 4).fill({ color: accent, alpha: 0.9 });
      }
      return;
    }

    if (style === 'blueberry_meteor_aura') {
      // Arcane indigo-purple star circle + orbiting berry orbs
      g.circle(0, 0, 56).stroke({ width: 3.5, color: primary, alpha: 0.88 });
      g.circle(0, 0, 42).stroke({ width: 2.5, color: secondary, alpha: 0.8 });
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const ox = Math.cos(a) * 56;
        const oy = Math.sin(a) * 56;
        g.circle(ox, oy, 6.5).fill({ color: accent, alpha: 0.95 }).stroke({ width: 2, color: 0xffffff });
      }
      return;
    }

    if (style === 'polar_mint_frost') {
      // 6-point icy snowflake mandala + frost ribbons
      g.circle(0, 0, 52).stroke({ width: 4, color: primary, alpha: 0.8 });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        g.moveTo(0, 0)
          .lineTo(Math.cos(a) * 62, Math.sin(a) * 62)
          .stroke({ width: 3.2, color: secondary, alpha: 0.9 });
        g.circle(Math.cos(a) * 58, Math.sin(a) * 58, 3.6).fill({ color: accent, alpha: 0.95 });
      }
      return;
    }

    // Default: Outer butter-gold whirlwind ring arcs (Croissant)
    g.arc(0, 0, 56, 0.2, Math.PI * 0.92).stroke({ width: 7, color: primary, alpha: 0.82 });
    g.arc(0, 0, 56, Math.PI + 0.25, Math.PI * 1.92).stroke({ width: 7, color: secondary, alpha: 0.8 });

    // Inner cream slash ring
    g.arc(0, 0, 42, -0.4, Math.PI * 0.65).stroke({ width: 4.5, color: 0xfffbeb, alpha: 0.92 });
    g.arc(0, 0, 42, Math.PI - 0.3, Math.PI * 1.72).stroke({ width: 4.5, color: accent, alpha: 0.78 });

    // Tiny golden butter stars around the ring
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const sx = Math.cos(a) * 62;
      const sy = Math.sin(a) * 62;
      g.circle(sx, sy, i % 2 === 0 ? 4 : 2.8).fill({ color: i % 2 === 0 ? 0xfacc15 : accent });
    }
  }

  private drawChargeFxGraphic(): void {
    const g = this.chargeFxGfx;
    g.clear();

    // Warm golden rally pillar & radial horn rays behind raised sword
    g.roundRect(-24, -125, 48, 125, 24).fill({ color: 0xfde047, alpha: 0.24 });
    g.roundRect(-12, -135, 24, 135, 12).fill({ color: 0xfef9c3, alpha: 0.4 });
    g.ellipse(0, 0, 48, 16).stroke({ width: 4, color: 0xf59e0b, alpha: 0.85 });

    for (let i = 0; i < 5; i++) {
      const angle = -Math.PI * 0.8 + (i / 4) * Math.PI * 0.6;
      const x1 = Math.cos(angle) * 44;
      const y1 = -62 + Math.sin(angle) * 44;
      const x2 = Math.cos(angle) * 66;
      const y2 = -62 + Math.sin(angle) * 66;
      g.moveTo(x1, y1).lineTo(x2, y2).stroke({ width: 3.5, color: 0xfbbf24, alpha: 0.9 });
    }
  }

  private rebuildTrackCache(): void {
    this.resolvedTracksCache.clear();
    this.hasSkewTracks = false;
    for (const clipId of Object.keys(this.def.clips)) {
      const tracks = resolveClipTracks(clipId, this.def.clips, this.clipOverrides[clipId]);
      this.resolvedTracksCache.set(clipId, tracks);
      this.hasSkewTracks ||= Object.values(tracks).some((frames) => frames?.some((frame) => frame.skewX));
    }
  }

  setVariantConfig(
    params: RigModParameters,
    clipOverrides: Record<string, Partial<Record<BoneName, Keyframe[]>>> = {},
  ): void {
    this.params = { ...params };
    this.clipOverrides = clipOverrides;
    this.rebuildTrackCache();
  }

  setPartAssets(assets: Record<string, RigPartAssetEntry>): void {
    this.assets = assets;
    for (const bone of this.def.bones) {
      if (!bone.partId) continue;
      const sprite = this.partSprites.get(bone.name);
      const entry = assets[bone.partId];
      if (sprite && entry) {
        sprite.texture = entry.texture;
      }
    }
  }

  /**
   * Registers optional full-head expression textures (from a multi-expression sheet)
   * so switching moods swaps the head sprite cleanly without procedural masks.
   */
  setExpressionHeadTextures(textures: Partial<Record<ExpressionMood, Texture>>): void {
    this.expressionHeadTextures = { ...textures };
    this.renderExpressionOverlay();
  }

  setFacing(facing: 'left' | 'right'): void {
    this.facingRoot.scale.x = facing === (this.def.authoredFacing ?? 'right') ? 1 : -1;
    if (this.showBones) {
      this.drawBoneGizmos();
    }
  }

  setScale(scale: number): void {
    this.view.scale.set(scale);
  }

  setPoseOffsets(offsets: Partial<Record<BoneName, Omit<Keyframe, 'time'>>>): void {
    this.poseOffsets = offsets;
  }

  setShowBones(show: boolean): void {
    this.showBones = show;
    if (!show) {
      this.gizmoLayer.clear();
    } else {
      this.drawBoneGizmos();
    }
  }

  setAspd(aspd: number): void {
    this.aspd = Math.max(30, Math.min(300, aspd));
  }

  setExpression(mood: ExpressionMood): void {
    if (this.expressionMood === mood) return;
    this.expressionMood = mood;
    this.renderExpressionOverlay();
  }

  triggerHitFlash(): void {
    this.hitFlashTimer = 0.16;
  }

  getCurrentClipId(): string {
    return this.currentClipId;
  }

  usesAuthoredCombat(): boolean {
    return this.def.skillAnimations !== undefined;
  }

  getSkillAnimation(skillId: string) {
    return this.def.skillAnimations?.[skillId];
  }

  getProjectileMuzzle(): { x: number; y: number } | undefined {
    const muzzle = this.def.projectileMuzzle;
    return muzzle && this.getBonePoint('weapon', muzzle);
  }

  getBonePoint(name: BoneName, uv: readonly [number, number]): { x: number; y: number } | undefined {
    const bone = this.boneMap.get(name);
    const matrix = this.worldMatrices.get(name);
    if (!bone?.width || !bone.height || !matrix) return;
    return this.facingRoot.toGlobal(matrix.apply({
      x: (uv[0] - (bone.anchorX ?? 0.5)) * bone.width,
      y: (uv[1] - (bone.anchorY ?? 0.5)) * bone.height,
    }));
  }

  playImmediateSkill(clipId: string, facing: 'left' | 'right'): void {
    this.setFacing(facing);
    this.play(clipId, { forceRestart: true, blendDuration: 0, startAtHit: true });
    this.update(0);
    const flash = this.def.clips[clipId]?.bladeFlash;
    const grip = this.worldMatrices.get('weapon');
    if (flash && grip) {
      this.impactSkillFx = {
        flash, origin: { x: grip.tx, y: grip.ty },
        facing: this.facingRoot.scale.x, elapsed: 0,
      };
      this.updateImpactSkillFx(0);
    }
  }

  isPlayingAttack(): boolean {
    return this.isAttackClip(this.currentClipId);
  }

  private isAttackClip(clipId: string): boolean {
    return clipId === 'attack' || Object.values(this.def.skillAnimations ?? {})
      .some((motion) => motion.attack === clipId);
  }

  /**
   * Registers a callback for the current clip's hitPoint frame.
   * Fires immediately if the current clip has no hitPoint or has already passed it.
   */
  queueOnHitFrame(cb: () => void): void {
    const clip = this.def.clips[this.currentClipId];
    const normTime = this.activeDuration > 0 ? this.elapsed / this.activeDuration : 1;
    if (!clip || clip.hitPoint === undefined || this.hitFired || normTime >= clip.hitPoint) {
      cb();
      return;
    }
    this.queuedHitCallbacks.push(cb);
  }

  play(clipId: string, options: RigPlayOptions = {}): void {
    const clip = this.def.clips[clipId];
    if (!clip) return;

    if (!options.forceRestart && this.currentClipId === clipId && clip.loop) {
      return;
    }

    // Flush any pending hit callbacks from an interrupted clip so visual hits are never lost
    if (this.queuedHitCallbacks.length > 0) {
      const pending = this.queuedHitCallbacks.splice(0);
      for (const cb of pending) cb();
    }

    const blendDur = options.blendDuration ?? 0.12;
    if (blendDur > 0 && this.lastTransforms.size > 0) {
      for (const [name, tf] of this.lastTransforms.entries()) {
        this.blendFromTransforms.set(name, { ...tf });
      }
      this.blendDuration = blendDur;
      this.blendElapsed = 0;
      this.isBlending = true;
    } else {
      this.isBlending = false;
    }

    this.currentClipId = clipId;
    this.elapsed = 0;
    this.bladeFlashOrigin = undefined;
    this.hitFired = false;
    this.activeOptions = options;

    const aspdScale =
      this.isAttackClip(clipId) || clipId === 'skill' || clipId === 'skill_charge'
        ? 100 / this.aspd
        : 1;
    const baseDuration = options.durationOverride ?? clip.duration;
    this.activeDuration = options.windupDuration !== undefined && clip.hitPoint
      ? options.windupDuration / clip.hitPoint
      : Math.max(0.15, (baseDuration * aspdScale) / Math.max(0.4, this.params.tempoMultiplier));
    if (options.startAtHit) this.elapsed = (clip.hitPoint ?? 0) * this.activeDuration;
    this.renderExpressionOverlay();
  }

  update(dt: number, battleWindup?: boolean): void {
    const clip = this.def.clips[this.currentClipId];
    if (!clip) return;

    this.updateImpactSkillFx(dt);
    this.elapsed += dt;
    if (this.isBlending) {
      this.blendElapsed += dt;
      if (this.blendElapsed >= this.blendDuration) {
        this.isBlending = false;
      }
    }

    // Automatic blink cycle when in normal expression
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      if (this.isBlinking) {
        this.isBlinking = false;
        this.blinkTimer = 2.1 + Math.random() * 2.2;
      } else {
        this.isBlinking = true;
        this.blinkTimer = 0.11;
      }
      this.renderExpressionOverlay();
    }

    // Hit flash decay
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
      const tint = this.hitFlashTimer > 0 ? 0xffb3ba : 0xffffff;
      for (const sp of this.partSprites.values()) {
        sp.tint = tint;
      }
    }

    let normTime = this.activeDuration > 0 ? this.elapsed / this.activeDuration : 0;
    if (battleWindup !== undefined && this.activeOptions.windupDuration !== undefined &&
        clip.hitPoint !== undefined) {
      // The engine owns release. Floating-point rounding can straddle the same
      // marker differently when the engine subtracts and the rig adds frame time.
      if (battleWindup) {
        normTime = Math.min(normTime, clip.hitPoint - 1e-6);
      } else if (normTime < clip.hitPoint) {
        normTime = clip.hitPoint;
        this.elapsed = normTime * this.activeDuration;
      }
    }
    if (clip.loop) {
      normTime = normTime % 1;
    } else {
      if (clip.hitPoint !== undefined && !this.hitFired && normTime >= clip.hitPoint) {
        this.hitFired = true;
        this.activeOptions.onHitFrame?.();
        if (this.queuedHitCallbacks.length > 0) {
          const cbs = this.queuedHitCallbacks.splice(0);
          for (const cb of cbs) cb();
        }
      }
      if (normTime >= 1) {
        normTime = 1;
        this.applyPose(1);
        if (this.queuedHitCallbacks.length > 0) {
          const cbs = this.queuedHitCallbacks.splice(0);
          for (const cb of cbs) cb();
        }
        const onDone = this.activeOptions.onComplete;
        this.activeOptions = {};
        onDone?.();
        if (clip.id !== 'retreat' && clip.id !== this.def.defaultClip) {
          this.play(this.def.defaultClip, { blendDuration: 0.14 });
        }
        return;
      }
    }

    this.applyPose(normTime);
  }

  private applyPose(normTime: number): void {
    const tracks = this.resolvedTracksCache.get(this.currentClipId) ?? {};
    // Keep the legacy rotation/scale approximation for rigs without authored shear.
    const preserveSkew = this.hasSkewTracks
      || Object.values(this.poseOffsets).some((offset) => offset.skewX)
      || (this.isBlending && [...this.blendFromTransforms.values()].some((transform) => transform.skewX));
    const blendT =
      this.isBlending && this.blendDuration > 0 ? Math.min(1, this.blendElapsed / this.blendDuration) : 1;

    for (const bone of this.boneOrder) {
      const targetTf = sampleBoneTransform(bone, tracks[bone.name], normTime, this.params);
      const offset = this.poseOffsets[bone.name];
      if (offset) {
        targetTf.x += offset.x ?? 0;
        targetTf.y += offset.y ?? 0;
        targetTf.rotation += (offset.rotation ?? 0) * Math.PI / 180;
        targetTf.skewX = (targetTf.skewX ?? 0) + (offset.skewX ?? 0) * Math.PI / 180;
        targetTf.alpha = offset.alpha ?? targetTf.alpha;
      }
      const fromTf = this.blendFromTransforms.get(bone.name);
      const finalTf = this.isBlending && fromTf ? lerpTransform(fromTf, targetTf, blendT) : targetTf;

      this.lastTransforms.set(bone.name, finalTf);

      const localMat = this.localMatrices.get(bone.name)!;
      localMat.setTransform(finalTf.x, finalTf.y, 0, 0, finalTf.scaleX, finalTf.scaleY, finalTf.rotation, finalTf.skewX ?? 0, 0);

      const worldMat = this.worldMatrices.get(bone.name)!;
      let worldAlpha = finalTf.alpha;
      if (bone.parent && this.worldMatrices.has(bone.parent)) {
        const parentMat = this.worldMatrices.get(bone.parent)!;
        worldMat.copyFrom(parentMat).append(localMat);
        worldAlpha *= this.worldAlphas.get(bone.parent) ?? 1;
      } else {
        worldMat.copyFrom(localMat);
      }
      this.worldAlphas.set(bone.name, worldAlpha);

      if (bone.name === 'root') {
        this.shadowGfx.alpha = worldAlpha;
      }

      const sprite = this.partSprites.get(bone.name);
      const isHead = bone.name === 'head';
      if (!sprite && !isHead) continue;

      const { a, b, c, d } = worldMat;
      const det = a * d - b * c;
      const flipX = det < 0 ? -1 : 1;
      const worldScaleX = Math.hypot(a, b) * flipX;
      const worldScaleY = Math.hypot(c, d);
      const rot = preserveSkew && worldScaleX === 0 && worldScaleY !== 0
        ? Math.atan2(-c, d)
        : Math.atan2(b * flipX, a * flipX);
      // Pixi's Y basis angle is rotation - skewX + π/2. The dot product and
      // determinant give the signed skew directly, even across the angle wrap.
      const worldSkewX = preserveSkew && worldScaleX !== 0 && worldScaleY !== 0
        ? Math.atan2((a * c + b * d) * flipX, Math.abs(det))
        : 0;

      if (sprite) {
        const baseScaleX =
          bone.width && sprite.texture.width > 0 ? bone.width / sprite.texture.width : 1;
        const baseScaleY =
          bone.height && sprite.texture.height > 0 ? bone.height / sprite.texture.height : 1;

        sprite.position.set(worldMat.tx, worldMat.ty);
        sprite.rotation = rot;
        sprite.scale.set(worldScaleX * baseScaleX, worldScaleY * baseScaleY);
        sprite.skew.set(worldSkewX, 0);
        sprite.alpha = worldAlpha;
      }

      if (isHead) {
        // Eye region center in 3/4 head local space (pivot is at chin/neck bottom)
        const lx = 8;
        const ly = -14;
        const ox = worldMat.tx + lx * worldMat.a + ly * worldMat.c;
        const oy = worldMat.ty + lx * worldMat.b + ly * worldMat.d;
        this.expressionLayer.position.set(ox, oy);
        this.expressionLayer.rotation = rot;
        this.expressionLayer.scale.set(worldScaleX, worldScaleY);
        this.expressionLayer.skew.set(worldSkewX, 0);
        this.expressionLayer.alpha = worldAlpha;
      }
    }

    this.drawBladeFlash(normTime);

    const auraStart = this.usesAuthoredCombat() ? this.def.clips.skill?.hitPoint ?? 0.16 : 0.16;
    if (this.currentClipId === 'skill' && !this.isPlayingAttack() && normTime >= auraStart && normTime <= 0.88) {
      const fxProgress = (normTime - auraStart) / (0.88 - auraStart);
      const fxStyle = this.def.skillFx?.style ?? 'butter_whirlwind';
      this.whirlwindFxLayer.visible = true;
      this.whirlwindFxLayer.position.set(0, fxStyle === 'caramel_fortress_shield' ? -38 : -34);
      this.whirlwindFxLayer.rotation =
        fxStyle === 'caramel_fortress_shield'
          ? Math.sin(fxProgress * Math.PI * 2) * 0.12
          : fxProgress * Math.PI * (fxStyle === 'cream_heal_bloom' ? 2.5 : 4.5);
      const pulse = fxProgress < 0.35 ? 0.55 + (fxProgress / 0.35) * 0.75 : 1.3 - (fxProgress - 0.35) * 0.25;
      const yFlatten = fxStyle === 'caramel_fortress_shield' ? 0.78 : 0.48;
      this.whirlwindFxLayer.scale.set(pulse, pulse * yFlatten);
      this.whirlwindFxLayer.alpha =
        fxProgress < 0.2 ? fxProgress / 0.2 : fxProgress > 0.7 ? (1 - fxProgress) / 0.3 : 0.95;
    } else {
      this.whirlwindFxLayer.visible = false;
    }

    // Update skill_charge golden rally pillar VFX
    if (this.currentClipId === 'skill_charge' && normTime >= 0.18 && normTime <= 0.88) {
      const fxProgress = (normTime - 0.18) / (0.88 - 0.18);
      this.chargeFxLayer.visible = true;
      this.chargeFxLayer.position.set(0, 0);
      const scalePop = fxProgress < 0.3 ? 0.5 + (fxProgress / 0.3) * 0.65 : 1.15 - (fxProgress - 0.3) * 0.15;
      this.chargeFxLayer.scale.set(scalePop, scalePop);
      this.chargeFxLayer.alpha =
        fxProgress < 0.2 ? fxProgress / 0.2 : fxProgress > 0.7 ? (1 - fxProgress) / 0.3 : 0.95;
    } else {
      this.chargeFxLayer.visible = false;
    }

    if (this.showBones) {
      this.drawBoneGizmos();
    }
  }

  private drawBladeFlash(normTime: number): void {
    this.bladeFlashGfx.visible = false;
    const clip = this.def.clips[this.currentClipId];
    if (!clip.bladeFlash || clip.hitPoint === undefined || this.activeOptions.startAtHit) return;
    const progress = (normTime - clip.hitPoint) / (1 - clip.hitPoint);
    const grip = this.worldMatrices.get('weapon');
    if (!grip || progress < 0 || progress > 0.7) return;

    this.bladeFlashOrigin ??= { x: grip.tx, y: grip.ty };
    this.paintBladeFlash(this.bladeFlashGfx, clip.bladeFlash, this.bladeFlashOrigin, progress);
  }

  private updateImpactSkillFx(dt: number): void {
    this.impactSkillGfx.visible = false;
    const impact = this.impactSkillFx;
    if (!impact) return;
    impact.elapsed += dt;
    const progress = impact.elapsed / 0.4;
    if (progress > 0.7) {
      this.impactSkillFx = undefined;
      return;
    }
    // Keep instant directional skills aligned to their deployment direction
    // even when a subsequent attack turns the body toward a target.
    this.impactSkillGfx.scale.x = impact.facing / this.facingRoot.scale.x;
    this.paintBladeFlash(this.impactSkillGfx, impact.flash, impact.origin, progress);
  }

  private paintBladeFlash(
    g: Graphics,
    flash: NonNullable<AnimationClipDef['bladeFlash']>,
    { x, y }: { x: number; y: number },
    progress: number,
  ): void {
    const { color, arcs, reach, thickness } = flash;
    const direction = this.def.authoredFacing === 'left' ? -1 : 1;
    const atX = (offset: number) => x + offset * direction;
    const alpha = 0.86 * (1 - progress / 0.7);

    g.clear();
    g.visible = true;
    if (flash.style === 'tide') {
      for (let crest = 0; crest < arcs; crest++) {
        const front = reach * (0.68 + progress * 0.5) + crest * 6;
        const floor = y + 12 - crest * 5;
        g.moveTo(atX(-9), floor + 3)
          .quadraticCurveTo(atX(front - 23), floor + 12, atX(front), floor - thickness)
          .quadraticCurveTo(atX(front - 3), floor - thickness * 1.9, atX(front - 13), floor - thickness)
          .quadraticCurveTo(atX(front - 23), floor + 4, atX(-9), floor + 3)
          .closePath()
          .fill({ color, alpha: alpha * (1 - crest * 0.19) });
        g.moveTo(atX(front - 17), floor - thickness * 0.7)
          .quadraticCurveTo(atX(front - 5), floor - thickness * 1.85, atX(front), floor - thickness)
          .stroke({ color: 0xdbfaff, width: 1.8, alpha });
      }
      return;
    }
    for (let arc = 0; arc < arcs; arc++) {
      const left = -reach * 0.74 + arc * 8;
      const right = reach + progress * 6 - arc * 3;
      const startY = y - 2 - arc * 6;
      const endY = y - 15 - arc * 6;
      const width = thickness - arc;
      g.moveTo(atX(left), startY)
        .bezierCurveTo(atX(left + 11), startY + 22, atX(right - 5), endY + 31, atX(right), endY)
        .bezierCurveTo(atX(right - 12), endY + 31 - width, atX(left + 16), startY + 22 - width, atX(left), startY)
        .closePath()
        .fill({ color, alpha: alpha * (1 - arc * 0.19) });
    }
  }

  private renderExpressionOverlay(): void {
    this.expressionGfx.clear();
    let effectiveMood: ExpressionMood = this.expressionMood;

    if (this.expressionMood === 'normal') {
      if (this.currentClipId === 'skill_charge') {
        effectiveMood = 'happy';
      } else if (this.isPlayingAttack() || this.currentClipId === 'skill') {
        effectiveMood = 'focus';
      } else if (this.currentClipId === 'hit' || this.currentClipId === 'retreat') {
        effectiveMood = 'hurt';
      } else if (this.isBlinking) {
        effectiveMood = 'blink';
      }
    }

    // If an imported head texture exists for this mood (or fallback normal head), swap cleanly
    const headSprite = this.partSprites.get('head');
    const customMoodTex = this.expressionHeadTextures[effectiveMood];
    const baseHeadTex = this.assets.head?.texture;
    if (headSprite) {
      if (customMoodTex) {
        headSprite.texture = customMoodTex;
        return;
      }
      if (baseHeadTex) {
        headSprite.texture = baseHeadTex;
      }
    }

    // Fallback procedural closed-eye blink curve (only used if no custom blink head PNG is loaded)
    if (effectiveMood === 'blink') {
      this.expressionGfx
        .roundRect(-16, -6, 12, 11, 4)
        .fill({ color: 0xfdd5c3 })
        .roundRect(5, -6, 10, 11, 4)
        .fill({ color: 0xfdd5c3 });
      this.expressionGfx
        .moveTo(-15, 0)
        .quadraticCurveTo(-10, 3, -5, 0)
        .moveTo(6, 0)
        .quadraticCurveTo(10, 3, 14, 0)
        .stroke({ width: 2.3, color: 0x4c1f0e });
    }
  }

  private drawBoneGizmos(): void {
    this.gizmoLayer.clear();
    const flipX = this.facingRoot.scale.x < 0 ? -1 : 1;

    for (const bone of this.boneOrder) {
      const mat = this.worldMatrices.get(bone.name);
      if (!mat) continue;
      const px = mat.tx * flipX;
      const py = mat.ty;

      if (bone.parent) {
        const pMat = this.worldMatrices.get(bone.parent);
        if (pMat) {
          this.gizmoLayer
            .moveTo(pMat.tx * flipX, pMat.ty)
            .lineTo(px, py)
            .stroke({ width: 1.8, color: 0x0ea5e9, alpha: 0.85 });
        }
      }

      this.gizmoLayer
        .circle(px, py, bone.partId ? 3.2 : 4.2)
        .fill({ color: bone.partId ? 0xf59e0b : 0xec4899 })
        .stroke({ width: 1.2, color: 0xffffff });
    }
  }

  destroy(): void {
    this.view.destroy({ children: true });
  }
}
