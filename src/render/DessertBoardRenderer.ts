import { Application, Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import { assetLifecycleManager, type AssetScope } from '../assets/AssetLifecycleManager';
import { loadBattleStatusAssets, type BattleStatusEffects } from '../assets/battleStatusAssets';
import { preloadBattleRigs } from '../assets/characterAssets';
import { loadBattlefieldArt, type BattlefieldArt, type BattlefieldPropKind } from '../assets/battlefieldArt';
import { getEnemyEffects, loadEnemyBattleAssets, SALAMI_ID, type EnemyBattleAssets, type EnemyEffectId } from '../assets/enemyBattleAssets';
import { loadMapTileTextures, type MapTileTextures } from '../assets/mapTileTextures';
import { canUnitCastSkill, getEnemyBlockConsume } from '../core/CombatMechanics';
import { getElementalInjuryRule, getPrimaryElementalGauge } from '../core/ElementalInjury';
import { findTerrainTraitAt, resolveEnemyScaldingTrait, TERRAIN_TRAIT_META } from '../core/TerrainAndDevices';
import { canDeployOnTile, getOperatorAttackTiles, getSkillRange } from '../core/gridUtils';
import type {
  BattleEvent,
  BattlefieldDeviceInstance,
  BattleSnapshot,
  CrateInstance,
  EnemyInstance,
  OperatorInstance,
  ProjectileEntity,
} from '../core/types';
import { resolveOperatorDef } from '../data/modRuntime';
import { getDisplacementForceLabel } from '../data/displacementRules';
import type { Direction, GridPos, StageDef } from '../data/types';
import type { RoutePreviewFrame } from './BattleRoutePreview';
import { BattleStatusEffectView, FrostBurstView } from './BattleStatusEffects';
import { BattlefieldPropView } from './BattlefieldPropView';
import { BattleStatusHud } from './BattleStatusHud';
import { EnemyEffectView, EnemyRigView } from './EnemyRigView';
import { SalamiPressureView } from './SalamiPressureView';
import { collectBattleStatuses, getBattleStatusTint, getFullBattleStack } from './battleStatuses';
import type { LoadedRigBundle } from './rig/rigCutoutLoader';
import { getRigDef } from './rig/rigRegistry';
import type { ProjectileVisualStyle } from './rig/types';
import { DessertRigPlayer } from './rig/DessertRigPlayer';

export const TILE_SIZE = 74;
export const BOARD_PAD_X = 48;
export const BOARD_PAD_Y = 38;

export interface DeployPreviewState {
  operatorId: string;
  hoverTile: GridPos | null;
  lockedTile: GridPos | null;
  direction: Direction;
}

export interface CratePreviewState {
  hoverTile: GridPos | null;
  allowed: boolean;
}

interface FloatingPopup {
  text: Text;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

interface CandyParticle {
  gfx: Graphics;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

/**
 * 敌方主动技能的预警圈：外圈固定在最终作用半径上（告诉玩家「站出去」），
 * 内圈从前摇开始一路涨到满，涨满的一刻正是伤害生效的时刻。
 */
interface TelegraphRing {
  gfx: Graphics;
  life: number;
  maxLife: number;
  fromScale: number;
  toScale: number;
  fromAlpha: number;
  toAlpha: number;
}

function hexToNum(hex: string): number {
  return Number.parseInt(hex.replace('#', ''), 16);
}

export class DessertBoardRenderer {
  private app: Application;
  private stageDef: StageDef;
  private destroyed = false;
  private initialized = false;

  private rootContainer = new Container();
  private mapLayer = new Container();
  private routeLayer = new Container();
  private groundEffectsLayer = new Container();
  private highlightLayer = new Container();
  private entityLayer = new Container();
  private fxLayer = new Container();
  private overlayLayer = new Container();
  private statusHud = new BattleStatusHud();
  private statusEffects: BattleStatusEffects = {};
  private statusEffectTime = 0;
  private readonly frostBursts = new Set<FrostBurstView>();

  private routeGraphics = new Graphics();
  private highlightGraphics = new Graphics();
  private previewGraphics = new Graphics();

  private operatorViews = new Map<string, Container>();
  private operatorRigs = new Map<string, DessertRigPlayer>();
  private pendingSkillMotions = new Map<string, string>();
  private startedSyncedAttacks = new Set<string>();
  private operatorDefIdByInstance = new Map<string, string>();
  private previewRigs = new Map<string, DessertRigPlayer>();
  private prevOpTimers = new Map<
    string,
    { attackState: 'idle' | 'windup'; windupRemaining: number; attack: number; hit: number; healTargetX?: number }
  >();
  private retreatingRigs: { rig: DessertRigPlayer; done: boolean }[] = [];
  private squadIds: string[];
  private assetScope: AssetScope;
  private rigBundles: Record<string, LoadedRigBundle> = {};
  private skillTriggeredThisFrame = new Set<string>();
  private enemyViews = new Map<string, Container>();
  private enemyRigs = new Map<string, EnemyRigView>();
  private defeatedEnemyViews = new Set<string>();
  private enemyAssets: EnemyBattleAssets = { rigs: {}, effects: {} };
  private enemyEffects = new Set<EnemyEffectView>();
  private pressureViews = new Map<string, SalamiPressureView>();
  private burnClearEffects = new Map<Sprite, { time: number; duration: number }>();
  private battlefieldArt: BattlefieldArt = { props: {}, traits: {} };
  private traitAnimations: { sprite: Sprite; frames: Texture[]; frameMs: number }[] = [];
  private crateViews = new Map<string, Container>();
  private deviceViews = new Map<string, Container>();
  private impactFlashTimers = new Map<string, number>();
  private projectileViews = new Map<string, Container>();
  private projectileMuzzleOffsets = new Map<string, { x: number; y: number }>();
  private popups: FloatingPopup[] = [];
  private particles: CandyParticle[] = [];
  private telegraphs: TelegraphRing[] = [];

  private pulseTime = 0;

  constructor(stageDef: StageDef, squadIds: string[] = ['op-croissant']) {
    this.stageDef = stageDef;
    this.squadIds = squadIds;
    this.assetScope = assetLifecycleManager.createScope(`battle:${stageDef.id}`);
    this.app = new Application();
  }

  public getLogicalSize(): { width: number; height: number } {
    return {
      width: this.stageDef.cols * TILE_SIZE + BOARD_PAD_X * 2,
      height: this.stageDef.rows * TILE_SIZE + BOARD_PAD_Y * 2,
    };
  }

  private computeTargetResolution(displayWidth: number): number {
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const { width } = this.getLogicalSize();
    const cssScale = displayWidth > 0 ? Math.max(1, displayWidth / width) : 1;
    return Math.min(4, Math.max(2, dpr * cssScale));
  }

  public syncDisplayResolution(displayCssWidth: number): void {
    if (!this.initialized || this.destroyed) return;
    const { width, height } = this.getLogicalSize();
    const targetRes = this.computeTargetResolution(displayCssWidth);
    if (Math.abs(this.app.renderer.resolution - targetRes) < 0.08) return;
    this.app.renderer.resize(width, height, targetRes);
    const canvas = this.app.canvas;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
  }

  public async mount(containerEl: HTMLElement): Promise<void> {
    const { width, height } = this.getLogicalSize();
    const initialResolution = this.computeTargetResolution(containerEl.clientWidth);
    const [, rigBundles, tileTextures, statusAssets, enemyAssets, battlefieldArt] = await Promise.all([
      this.app.init({
        width,
        height,
        backgroundAlpha: 0,
        antialias: true,
        resolution: initialResolution,
        autoDensity: true,
      }),
      preloadBattleRigs(this.assetScope, this.squadIds).catch((error: unknown) => {
        // Leaving the scene cancels pending asset leases.
        if (!this.destroyed) throw error;
        return {};
      }),
      loadMapTileTextures(this.assetScope),
      loadBattleStatusAssets(this.assetScope),
      loadEnemyBattleAssets(this.assetScope, this.stageDef),
      loadBattlefieldArt(this.assetScope, this.stageDef),
    ]);

    if (this.destroyed) {
      this.assetScope.dispose();
      this.app.destroy(true);
      return;
    }

    this.rigBundles = rigBundles;
    this.enemyAssets = enemyAssets;
    this.battlefieldArt = battlefieldArt;
    this.statusHud.setIcons(statusAssets.icons);
    this.statusEffects = statusAssets.effects;

    for (const [rigId, bundle] of Object.entries(this.rigBundles)) {
      const rigDef = getRigDef(rigId);
      const previewRig = new DessertRigPlayer(rigDef, bundle.parts);
      previewRig.setExpressionHeadTextures(bundle.expressionHeads);
      previewRig.setScale(rigDef.battleScale ?? 0.5);
      previewRig.view.alpha = 0.78;
      previewRig.view.visible = false;
      this.overlayLayer.addChild(previewRig.view);
      this.previewRigs.set(rigId, previewRig);
    }

    const canvas = this.app.canvas;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    containerEl.appendChild(canvas);

    this.rootContainer.addChild(
      this.mapLayer,
      this.routeLayer,
      this.groundEffectsLayer,
      this.highlightLayer,
      this.entityLayer,
      this.fxLayer,
      this.overlayLayer,
      this.statusHud,
    );
    this.app.stage.addChild(this.rootContainer);

    this.routeLayer.addChild(this.routeGraphics);
    this.highlightLayer.addChild(this.highlightGraphics);
    this.overlayLayer.addChild(this.previewGraphics);

    this.drawStaticBoard(tileTextures);
    this.initialized = true;
    this.syncDisplayResolution(containerEl.clientWidth);
  }

  public destroy(): void {
    this.destroyed = true;
    for (const rig of this.operatorRigs.values()) {
      rig.destroy();
    }
    for (const item of this.retreatingRigs) {
      item.rig.destroy();
    }
    for (const previewRig of this.previewRigs.values()) {
      previewRig.destroy();
    }
    this.previewRigs.clear();
    this.operatorRigs.clear();
    this.pendingSkillMotions.clear();
    this.operatorDefIdByInstance.clear();
    this.prevOpTimers.clear();
    this.retreatingRigs = [];
    this.impactFlashTimers.clear();
    for (const gfx of this.projectileViews.values()) {
      gfx.destroy();
    }
    this.projectileViews.clear();
    this.projectileMuzzleOffsets.clear();

    if (this.initialized) {
      this.app.destroy(true, { children: true });
    }
    this.rigBundles = {};
    this.assetScope.dispose();
    this.operatorViews.clear();
    this.enemyViews.clear();
    this.enemyRigs.clear();
    this.defeatedEnemyViews.clear();
    this.enemyEffects.clear();
    this.frostBursts.clear();
    this.pressureViews.clear();
    this.burnClearEffects.clear();
    this.enemyAssets = { rigs: {}, effects: {} };
    this.battlefieldArt = { props: {}, traits: {} };
    this.traitAnimations = [];
    this.crateViews.clear();
    this.deviceViews.clear();
    this.popups = [];
    this.particles = [];
  }

  public resetBattlefieldActors(): void {
    for (const views of [this.enemyViews, this.crateViews, this.deviceViews, this.projectileViews]) {
      for (const view of views.values()) view.destroy({ children: true });
      views.clear();
    }
    for (const effect of this.enemyEffects) effect.destroy();
    this.enemyEffects.clear();
    for (const burst of this.frostBursts) burst.destroy();
    this.frostBursts.clear();
    for (const pressure of this.pressureViews.values()) pressure.destroy();
    this.pressureViews.clear();
    for (const sprite of this.burnClearEffects.keys()) sprite.destroy();
    this.burnClearEffects.clear();
    this.enemyRigs.clear();
    this.defeatedEnemyViews.clear();
    this.projectileMuzzleOffsets.clear();
  }

  public screenToGrid(clientX: number, clientY: number): GridPos | null {
    if (!this.initialized) return null;
    const rect = this.app.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    const { width, height } = this.getLogicalSize();
    const lx = ((clientX - rect.left) / rect.width) * width;
    const ly = ((clientY - rect.top) / rect.height) * height;

    const gx = Math.floor((lx - BOARD_PAD_X) / TILE_SIZE);
    const gy = Math.floor((ly - BOARD_PAD_Y) / TILE_SIZE);
    if (gx < 0 || gx >= this.stageDef.cols || gy < 0 || gy >= this.stageDef.rows) {
      return null;
    }
    return { x: gx, y: gy };
  }

  public setStatusPointer(clientX: number, clientY: number): void {
    if (!this.initialized) return;
    const rect = this.app.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const { width, height } = this.getLogicalSize();
    this.statusHud.setPointer({
      x: (clientX - rect.left) * width / rect.width,
      y: (clientY - rect.top) * height / rect.height,
    });
  }

  public clearStatusPointer(): void {
    this.statusHud.setPointer(null);
  }

  public getTileCenterScreenClient(gridX: number, gridY: number): { x: number; y: number } | null {
    if (!this.initialized) return null;
    const rect = this.app.canvas.getBoundingClientRect();
    const { width, height } = this.getLogicalSize();
    const center = this.tileToPixel(gridX, gridY);
    return {
      x: rect.left + (center.x / width) * rect.width,
      y: rect.top + (center.y / height) * rect.height,
    };
  }

  private tileToPixel(gx: number, gy: number): { x: number; y: number } {
    return {
      x: BOARD_PAD_X + (gx + 0.5) * TILE_SIZE,
      y: BOARD_PAD_Y + (gy + 0.5) * TILE_SIZE,
    };
  }

  private drawStaticBoard(tileTextures: MapTileTextures): void {
    this.mapLayer.removeChildren();
    const g = new Graphics();

    // Soft dessert table mat backing
    const boardW = this.stageDef.cols * TILE_SIZE;
    const boardH = this.stageDef.rows * TILE_SIZE;
    g.roundRect(BOARD_PAD_X - 14, BOARD_PAD_Y - 14, boardW + 28, boardH + 28, 26)
      .fill({ color: 0xfff3e4, alpha: 0.95 })
      .stroke({ width: 4, color: 0xe7cbb0 });

    for (let y = 0; y < this.stageDef.rows; y++) {
      for (let x = 0; x < this.stageDef.cols; x++) {
        const tile = this.stageDef.tiles[y][x];
        const px = BOARD_PAD_X + x * TILE_SIZE + 3;
        const py = BOARD_PAD_Y + y * TILE_SIZE + 3;
        const size = TILE_SIZE - 6;

        if (tile === 'wall') {
          g.roundRect(px, py, size, size, 14)
            .fill({ color: tileTextures.wall === Texture.WHITE ? 0xead7c3 : 0xffffff, texture: tileTextures.wall, textureSpace: 'local' })
            .stroke({ width: 2, color: 0xd6bfa8 });
        } else if (tile === 'ground') {
          // Cream puff road tile
          g.roundRect(px, py + 4, size, size - 2, 14).fill({ color: 0xe3c7a7 });
          g.roundRect(px, py, size, size - 4, 14)
            .fill({ color: tileTextures.ground === Texture.WHITE ? 0xfffaf2 : 0xffffff, texture: tileTextures.ground, textureSpace: 'local' })
            .stroke({ width: 2.5, color: 0xe6cdb2 });
        } else if (tile === 'no_deploy_ground') {
          // Stone wafer path (passable by enemies, non-deployable for operators/crates)
          g.roundRect(px, py + 4, size, size - 2, 14).fill({ color: 0xc5b2c9 });
          g.roundRect(px, py, size, size - 4, 14)
            .fill({ color: tileTextures.no_deploy_ground === Texture.WHITE ? 0xe9dcea : 0xffffff, texture: tileTextures.no_deploy_ground, textureSpace: 'local' })
            .stroke({ width: 2, color: 0xad96b5 });
          g.moveTo(px + 18, py + 16)
            .lineTo(px + size - 18, py + size - 20)
            .moveTo(px + size - 18, py + 16)
            .lineTo(px + 18, py + size - 20)
            .stroke({ width: 2, color: 0x816687, alpha: 0.65 });
        } else if (tile === 'high') {
          // Crispy waffle biscuit high ground (visually elevated)
          g.roundRect(px, py + 3, size, size - 1, 14).fill({ color: 0xc2834f });
          g.roundRect(px, py - 5, size, size - 3, 14)
            .fill({ color: tileTextures.high === Texture.WHITE ? 0xf9dfb8 : 0xffffff, texture: tileTextures.high, textureSpace: 'local' })
            .stroke({ width: 2.5, color: 0xd49661 });
        } else {
          const fallback = tile === 'pit' ? 0x3b2116 : tile === 'spawn' ? 0xffe4ea : 0xe0f2fe;
          const border = tile === 'pit' ? 0xf59e0b : tile === 'spawn' ? 0xfb7185 : 0x38bdf8;
          const texture = tileTextures[tile];
          g.roundRect(px, py, size, size, 15)
            .fill({ color: texture === Texture.WHITE ? fallback : 0xffffff, texture, textureSpace: 'local' })
            .stroke({ width: 2.5, color: border });
        }
      }
    }

    this.mapLayer.addChild(g);

    // Terrain trait overlays (separate from base tile passability - Module A §8)
    if (this.stageDef.terrainTraits && this.stageDef.terrainTraits.length > 0) {
      const traitGfx = new Graphics();
      for (const tt of this.stageDef.terrainTraits) {
        const meta = TERRAIN_TRAIT_META[tt.trait];
        const tileType = this.stageDef.tiles[tt.y]?.[tt.x];
        if (!meta || !tileType) continue;
        const px = BOARD_PAD_X + tt.x * TILE_SIZE + 5;
        const py = BOARD_PAD_Y + tt.y * TILE_SIZE + (tileType === 'high' ? -3 : 2);
        const w = TILE_SIZE - 10;
        const art = this.battlefieldArt.traits[tt.trait];
        if (art) {
          const addLayer = (texture: Texture) => {
            const sprite = new Sprite(texture);
            sprite.position.set(px, py);
            sprite.width = w;
            sprite.height = w - 4;
            this.mapLayer.addChild(sprite);
            return sprite;
          };
          addLayer(art.texture);
          for (const animation of art.animations) {
            const sprite = addLayer(animation.textures[0]);
            this.traitAnimations.push({ sprite, frames: animation.textures, frameMs: animation.frameMs });
          }
        }
        traitGfx
          .roundRect(px, py, w, w - 4, 12)
          .fill({ color: meta.fillColor, alpha: art ? 0 : 0.42 })
          .stroke({ width: 2.2, color: meta.strokeColor, alpha: 0.85 });
      }
      this.mapLayer.addChildAt(traitGfx, this.mapLayer.children.length);
    }

    // Gate labels
    for (let y = 0; y < this.stageDef.rows; y++) {
      for (let x = 0; x < this.stageDef.cols; x++) {
        const tile = this.stageDef.tiles[y][x];
        if (tile === 'spawn' || tile === 'goal') {
          const center = this.tileToPixel(x, y);
          const label = new Text({
            text: tile === 'spawn' ? 'IN' : 'HOME',
            style: {
              fontSize: 10,
              fontWeight: '800',
              fill: tile === 'spawn' ? 0xbe123c : 0x1d4ed8,
            },
          });
          label.anchor.set(0.5);
          label.position.set(center.x, center.y + 24);
          this.mapLayer.addChild(label);
        }
      }
    }
  }

  public update(
    dt: number,
    snapshot: BattleSnapshot,
    events: BattleEvent[],
    selectedOperatorId: string | null,
    deployPreview: DeployPreviewState | null,
    options?: {
      showEnemyRanges?: boolean;
      cratePreview?: CratePreviewState | null;
      selectedCrateId?: string | null;
      selectedDeviceId?: string | null;
      selectedTerrainTile?: GridPos | null;
      previewSkillId?: string;
      routePreview?: RoutePreviewFrame | null;
    },
  ): void {
    if (!this.initialized || this.destroyed) return;
    const simDt = snapshot.isPaused
      ? 0
      : dt * (snapshot.isPreviewSlowMo ? 0.2 : snapshot.timeScale);
    this.pulseTime += dt;
    this.statusEffectTime = snapshot.elapsedTime;
    for (const { sprite, frames, frameMs } of this.traitAnimations) {
      const texture = frames[Math.floor(snapshot.elapsedTime * 1000 / frameMs) % frames.length];
      if (texture !== sprite.texture) sprite.texture = texture;
    }

    const authoredDt = snapshot.isPaused
      ? 0
      : Math.min(dt, 0.05) * (snapshot.isPreviewSlowMo ? 0.1 : snapshot.timeScale);
    this.skillTriggeredThisFrame.clear();
    this.startedSyncedAttacks.clear();
    for (const ev of events) {
      if (ev.type === 'skill_activate') {
        this.skillTriggeredThisFrame.add(ev.operatorInstanceId);
        const rig = this.operatorRigs.get(ev.operatorInstanceId);
        const motion = rig?.getSkillAnimation(ev.skillId);
        if (rig && motion?.activation) {
          const op = snapshot.operators.find((actor) => actor.instanceId === ev.operatorInstanceId);
          const skill = op?.skills.find((state) => state.def.id === ev.skillId)?.def;
          const preserveWindup = op?.attackState === 'windup' && !skill?.resetAttackCooldown;
          if (motion.activationAtHit && !preserveWindup) {
            rig.playImmediateSkill(motion.activation, op?.direction === 'LEFT' ? 'left' : 'right');
          } else {
            this.pendingSkillMotions.set(ev.operatorInstanceId, motion.activation);
          }
        } else if (!motion) {
          const clipId = ev.skillId === 'sk-caramel-charge' ? 'skill_charge' : 'skill';
          rig?.play(clipId, { forceRestart: true });
        }
      }
    }

    this.drawRoutePreview(options?.routePreview);
    this.drawHighlights(
      snapshot,
      selectedOperatorId,
      deployPreview,
      Boolean(options?.showEnemyRanges),
      options?.cratePreview ?? null,
      options?.selectedCrateId ?? null,
      options?.selectedDeviceId ?? null,
      options?.selectedTerrainTile ?? null,
      options?.previewSkillId,
    );
    this.syncCrates(snapshot.crates, events, authoredDt);
    this.syncDevices(snapshot.devices, snapshot.operators, events, authoredDt);
    this.syncOperators(snapshot.operators, snapshot.enemies, selectedOperatorId);
    this.consumeBattleEvents(events);
    this.syncEnemies(snapshot.enemies, events, authoredDt);
    for (const burst of this.frostBursts) {
      if (burst.advance(this.statusEffectTime)) continue;
      burst.destroy();
      this.frostBursts.delete(burst);
    }
    for (const effect of this.enemyEffects) {
      if (!effect.advance(authoredDt)) {
        effect.destroy();
        this.enemyEffects.delete(effect);
      }
    }
    for (const [sprite, effect] of this.burnClearEffects) {
      effect.time += authoredDt;
      const progress = effect.time / effect.duration;
      if (progress >= 1) {
        sprite.destroy();
        this.burnClearEffects.delete(sprite);
        continue;
      }
      sprite.scale.set((0.7 + progress * 0.45) * 52 / sprite.texture.width);
      sprite.alpha = 1 - progress;
    }
    const { width, height } = this.getLogicalSize();
    this.statusHud.finishFrame(width, height);
    this.drawDeployPreview(deployPreview);

    for (const [id, t] of this.impactFlashTimers.entries()) {
      const nt = t - simDt;
      if (nt <= 0) this.impactFlashTimers.delete(id);
      else this.impactFlashTimers.set(id, nt);
    }

    this.updateFx(dt);

    for (const previewRig of this.previewRigs.values()) {
      if (previewRig.view.visible) {
        previewRig.update(dt);
      }
    }
    for (const op of snapshot.operators) {
      const rig = this.operatorRigs.get(op.instanceId);
      if (!rig) continue;
      const elapsed = rig.usesAuthoredCombat() ? authoredDt : simDt;
      rig.update(
        this.startedSyncedAttacks.has(op.instanceId) ? 0 : elapsed,
        op.attackState === 'windup',
      );
    }
    this.syncProjectiles(snapshot.projectiles, authoredDt);
    for (let i = this.retreatingRigs.length - 1; i >= 0; i--) {
      const item = this.retreatingRigs[i];
      item.rig.update(dt);
      if (item.done) {
        this.entityLayer.removeChild(item.rig.view);
        item.rig.destroy();
        this.retreatingRigs.splice(i, 1);
      }
    }
  }

  private drawRoutePreview(frame?: RoutePreviewFrame | null): void {
    const g = this.routeGraphics;
    if (!frame && !g.visible) return;
    g.clear();
    g.visible = Boolean(frame);
    if (!frame) return;

    const color = frame.isAirRoute ? 0x0284c7 : 0xe11d48;
    const lift = frame.isAirRoute ? 10 : 0;
    const points = frame.points.map((point) => this.tileToPixel(point.x, point.y));
    const start = points[0];
    const tip = points[points.length - 1];
    g.moveTo(start.x, start.y - lift);
    for (const point of points.slice(1)) {
      g.lineTo(point.x, point.y - lift);
    }
    g.stroke({ color, width: 4, alpha: frame.alpha * 0.65, cap: 'round', join: 'round' });
    g.circle(start.x, start.y - lift, 6).stroke({ color, width: 2, alpha: frame.alpha });
    g.circle(tip.x, tip.y - lift, 7).fill({ color, alpha: frame.alpha });
    g.circle(tip.x, tip.y - lift, 3).fill({ color: 0xfffbeb, alpha: frame.alpha });
  }

  private drawHighlights(
    snapshot: BattleSnapshot,
    selectedOperatorId: string | null,
    deployPreview: DeployPreviewState | null,
    showEnemyRanges: boolean,
    cratePreview: CratePreviewState | null = null,
    selectedCrateId: string | null = null,
    selectedDeviceId: string | null = null,
    selectedTerrainTile: GridPos | null = null,
    previewSkillId?: string,
  ): void {
    const g = this.highlightGraphics;
    g.clear();

    const pulseAlpha = 0.24 + Math.sin(this.pulseTime * 5) * 0.08;

    // 0. Optional Sandbox Debug: enemy attack range rings
    if (showEnemyRanges) {
      for (const enemy of snapshot.enemies) {
        if (enemy.def.attackRange <= 0) continue;
        const pos = this.tileToPixel(enemy.x, enemy.y);
        const radiusPx = enemy.def.attackRange * TILE_SIZE;
        const ringColor =
          enemy.def.damageType === 'true'
            ? 0xfacc15
            : enemy.def.damageType === 'arts'
              ? 0x8b5cf6
              : 0x0ea5e9;
        g.circle(pos.x, pos.y, radiusPx)
          .fill({ color: ringColor, alpha: 0.07 })
          .stroke({ width: 1.8, color: ringColor, alpha: 0.45 });
      }
    }

    // 1. Highlight deployable tiles when dragging an operator card
    if (deployPreview) {
      const opDef =
        snapshot.cards.find((card) => card.operatorId === deployPreview.operatorId)?.def ??
        resolveOperatorDef(deployPreview.operatorId);
      if (opDef) {
        for (let y = 0; y < this.stageDef.rows; y++) {
          for (let x = 0; x < this.stageDef.cols; x++) {
            const tile = this.stageDef.tiles[y][x];
            const occupied =
              snapshot.operators.some((o) => o.gridX === x && o.gridY === y) ||
              snapshot.crates.some((c) => c.gridX === x && c.gridY === y) ||
              snapshot.devices.some((d) => !d.consumed && d.gridX === x && d.gridY === y);
            if (!occupied && canDeployOnTile(opDef.deployType, tile)) {
              const px = BOARD_PAD_X + x * TILE_SIZE + 5;
              const py = BOARD_PAD_Y + y * TILE_SIZE + (tile === 'high' ? -3 : 2);
              const size = TILE_SIZE - 10;
              g.roundRect(px, py, size, size - 4, 12)
                .fill({ color: 0x6ee7b7, alpha: pulseAlpha })
                .stroke({ width: 2.5, color: 0x10b981, alpha: 0.85 });
            }
          }
        }

        // Highlight attack range preview when hovering or locked on a valid tile
        const anchor = deployPreview.lockedTile ?? deployPreview.hoverTile;
        if (anchor) {
          const tileType = this.stageDef.tiles[anchor.y][anchor.x];
          const occupied =
            snapshot.operators.some((o) => o.gridX === anchor.x && o.gridY === anchor.y) ||
            snapshot.crates.some((c) => c.gridX === anchor.x && c.gridY === anchor.y);
          if (!occupied && canDeployOnTile(opDef.deployType, tileType)) {
            const rangeTiles = getOperatorAttackTiles(
              anchor.x,
              anchor.y,
              opDef.range,
              deployPreview.direction,
              this.stageDef.cols,
              this.stageDef.rows,
            );
            for (const rt of rangeTiles) {
              const tType = this.stageDef.tiles[rt.y][rt.x];
              const px = BOARD_PAD_X + rt.x * TILE_SIZE + 7;
              const py = BOARD_PAD_Y + rt.y * TILE_SIZE + (tType === 'high' ? -1 : 4);
              g.roundRect(px, py, TILE_SIZE - 14, TILE_SIZE - 14, 10).fill({
                color: 0xfde047,
                alpha: 0.36,
              });
            }
          }
        }
      }
    }

    // 2. Highlight selected deployed operator's attack range
    if (selectedOperatorId) {
      const selectedOp = snapshot.operators.find((o) => o.instanceId === selectedOperatorId);
      if (selectedOp) {
        const isRevealer =
          selectedOp.def.revealsStealth || selectedOp.buffs.some((b) => b.effects.reveal);
        const shownSkill = selectedOp.skills.find((skill) => skill.def.id === previewSkillId);
        const skillRange = shownSkill && getSkillRange(shownSkill.def, selectedOp.def.range);
        const rangeTiles = getOperatorAttackTiles(
          selectedOp.gridX,
          selectedOp.gridY,
          skillRange ?? selectedOp.def.range,
          selectedOp.direction,
          this.stageDef.cols,
          this.stageDef.rows,
        );
        for (const rt of rangeTiles) {
          const tType = this.stageDef.tiles[rt.y][rt.x];
          const px = BOARD_PAD_X + rt.x * TILE_SIZE + 6;
          const py = BOARD_PAD_Y + rt.y * TILE_SIZE + (tType === 'high' ? -2 : 3);
          g.roundRect(px, py, TILE_SIZE - 12, TILE_SIZE - 12, 10)
            .fill({ color: skillRange ? 0xc4b5fd : isRevealer ? 0x67e8f9 : 0xfef08a, alpha: skillRange ? 0.43 : 0.3 })
            .stroke({ width: skillRange ? 3 : 2, color: skillRange ? 0x7c3aed : isRevealer ? 0x06b6d4 : 0xf59e0b, alpha: 0.8 });
        }
      }
    }

    // 3. Roadblock Crate placement preview
    if (cratePreview) {
      for (let y = 0; y < this.stageDef.rows; y++) {
        for (let x = 0; x < this.stageDef.cols; x++) {
          if (this.stageDef.tiles[y][x] !== 'ground') continue;
          const busy =
            snapshot.operators.some((o) => o.gridX === x && o.gridY === y) ||
            snapshot.crates.some((c) => c.gridX === x && c.gridY === y);
          if (busy) continue;
          const px = BOARD_PAD_X + x * TILE_SIZE + 8;
          const py = BOARD_PAD_Y + y * TILE_SIZE + 5;
          g.roundRect(px, py, TILE_SIZE - 16, TILE_SIZE - 16, 10).fill({
            color: 0xf59e0b,
            alpha: 0.16,
          });
        }
      }
      if (cratePreview.hoverTile) {
        const hx = cratePreview.hoverTile.x;
        const hy = cratePreview.hoverTile.y;
        const px = BOARD_PAD_X + hx * TILE_SIZE + 5;
        const py = BOARD_PAD_Y + hy * TILE_SIZE + 2;
        const size = TILE_SIZE - 10;
        const color = cratePreview.allowed ? 0x10b981 : 0xf43f5e;
        g.roundRect(px, py, size, size - 4, 12)
          .fill({ color, alpha: 0.34 })
          .stroke({ width: 2.8, color, alpha: 0.9 });
      }
    }

    // 4. Selected terrain, crate or neutral device highlight
    if (selectedTerrainTile) {
      const { x, y } = selectedTerrainTile;
      const trait = findTerrainTraitAt(this.stageDef.terrainTraits, x, y);
      if (trait) {
        const px = BOARD_PAD_X + x * TILE_SIZE + 8;
        const py = BOARD_PAD_Y + y * TILE_SIZE + (this.stageDef.tiles[y]?.[x] === 'high' ? 0 : 5);
        const size = TILE_SIZE - 16;
        g.roundRect(px, py, size, size - 4, 10)
          .stroke({ width: 5, color: 0xfffdf9, alpha: 0.95 })
          .roundRect(px, py, size, size - 4, 10)
          .stroke({ width: 2, color: TERRAIN_TRAIT_META[trait].strokeColor, alpha: 0.95 });
      }
    }
    if (selectedCrateId) {
      const selCrate = snapshot.crates.find((c) => c.id === selectedCrateId);
      if (selCrate) {
        const pos = this.tileToPixel(selCrate.gridX, selCrate.gridY);
        g.roundRect(pos.x - 28, pos.y - 28, 56, 56, 12).stroke({
          width: 3,
          color: 0xf59e0b,
          alpha: 0.92,
        });
      }
    }
    if (selectedDeviceId) {
      const dev = snapshot.devices.find((d) => d.id === selectedDeviceId && !d.consumed);
      if (dev) {
        const pos = this.tileToPixel(dev.gridX, dev.gridY);
        const rPx = (dev.def.radius ?? 1.8) * TILE_SIZE;
        g.circle(pos.x, pos.y, rPx)
          .fill({ color: 0xfb7185, alpha: 0.08 })
          .stroke({ width: 2.2, color: 0xf59e0b, alpha: 0.72 });
        g.circle(pos.x, pos.y, 28).stroke({ width: 3, color: 0xf59e0b, alpha: 0.95 });
      }
    }
  }

  private drawDeployPreview(deployPreview: DeployPreviewState | null): void {
    const g = this.previewGraphics;
    g.clear();
    for (const previewRig of this.previewRigs.values()) {
      previewRig.view.visible = false;
    }
    if (!deployPreview) return;

    const opDef = resolveOperatorDef(deployPreview.operatorId);
    if (!opDef) return;

    const target = deployPreview.lockedTile ?? deployPreview.hoverTile;
    if (!target) return;

    const tileType = this.stageDef.tiles[target.y][target.x];
    if (!canDeployOnTile(opDef.deployType, tileType)) return;

    const center = this.tileToPixel(target.x, target.y);
    const yOffset = tileType === 'high' ? -7 : 0;

    // Show actual skeletal rig ghost preview if available, else fallback ghost circle
    const previewRig = opDef.visual.rigId ? this.previewRigs.get(opDef.visual.rigId) : undefined;
    if (previewRig) {
      previewRig.view.visible = true;
      previewRig.view.position.set(center.x, center.y + yOffset + 21);
      previewRig.setFacing(deployPreview.direction === 'LEFT' ? 'left' : 'right');
    } else {
      g.circle(center.x, center.y + yOffset, 22)
        .fill({ color: hexToNum(opDef.visual.primaryColor), alpha: 0.78 })
        .stroke({ width: 3, color: hexToNum(opDef.visual.outlineColor), alpha: 0.85 });
    }

    // Direction compass ring when locked to choose facing
    if (deployPreview.lockedTile) {
      g.circle(center.x, center.y + yOffset, 44).stroke({
        width: 3,
        color: 0xf59e0b,
        alpha: 0.7,
      });

      const dirVectors: Record<Direction, { dx: number; dy: number }> = {
        UP: { dx: 0, dy: -1 },
        DOWN: { dx: 0, dy: 1 },
        LEFT: { dx: -1, dy: 0 },
        RIGHT: { dx: 1, dy: 0 },
      };

      for (const [dir, vec] of Object.entries(dirVectors) as [
        Direction,
        { dx: number; dy: number },
      ][]) {
        const isCurrent = dir === deployPreview.direction;
        const ax = center.x + vec.dx * 44;
        const ay = center.y + yOffset + vec.dy * 44;
        g.circle(ax, ay, isCurrent ? 11 : 7)
          .fill({ color: isCurrent ? 0xf59e0b : 0xfff8ec, alpha: 0.95 })
          .stroke({ width: 2, color: 0x5c3d2e });
      }
    }
  }

  private syncOperators(
    operators: OperatorInstance[],
    enemies: EnemyInstance[],
    selectedId: string | null,
  ): void {
    const aliveIds = new Set(operators.map((o) => o.instanceId));
    const enemyMap = new Map(enemies.map((e) => [e.instanceId, e]));
    const operatorsById = new Map(operators.map((op) => [op.instanceId, op]));

    for (const [id, view] of this.operatorViews.entries()) {
      if (!aliveIds.has(id)) {
        const rig = this.operatorRigs.get(id);
        if (rig) {
          this.operatorRigs.delete(id);
          // Reparent rig view to entityLayer at world position so retreat animation finishes smoothly
          rig.view.position.set(view.x + rig.view.x, view.y + rig.view.y);
          this.entityLayer.addChild(rig.view);
          const item = { rig, done: false };
          this.retreatingRigs.push(item);
          rig.play('retreat', {
            forceRestart: true,
            onComplete: () => {
              item.done = true;
            },
          });
        }
        this.prevOpTimers.delete(id);
        this.pendingSkillMotions.delete(id);
        this.operatorDefIdByInstance.delete(id);
        this.entityLayer.removeChild(view);
        view.destroy({ children: true });
        this.operatorViews.delete(id);
      }
    }

    for (const op of operators) {
      this.operatorDefIdByInstance.set(op.instanceId, op.def.id);
      let view = this.operatorViews.get(op.instanceId);
      if (!view) {
        view = this.createOperatorView(op);
        this.operatorViews.set(op.instanceId, view);
        this.entityLayer.addChild(view);
      }
      this.updateOperatorView(view, op, enemyMap, operatorsById, op.instanceId === selectedId);
    }
  }

  private createOperatorView(op: OperatorInstance): Container {
    const root = new Container();
    const body = new Container();
    body.label = 'body';

    let battleScale = 0.5;
    const rigBundle = op.def.visual.rigId ? this.rigBundles[op.def.visual.rigId] : undefined;
    if (rigBundle) {
      const rigDef = getRigDef(op.def.visual.rigId);
      battleScale = rigDef.battleScale ?? 0.5;
      const rig = new DessertRigPlayer(rigDef, rigBundle.parts);
      rig.setExpressionHeadTextures(rigBundle.expressionHeads);
      rig.setScale(battleScale);
      rig.view.position.set(0, 21);
      rig.setFacing(op.direction === 'LEFT' ? 'left' : 'right');
      body.addChild(rig.view);
      this.operatorRigs.set(op.instanceId, rig);
      rig.play('deploy', { blendDuration: 0 });
      if (!rig.usesAuthoredCombat()) {
        this.prevOpTimers.set(op.instanceId, {
          attackState: op.attackState,
          windupRemaining: op.windupRemaining,
          attack: op.attackAnimTimer,
          hit: op.hitFlashTimer,
        });
      }
    } else {
      const g = new Graphics();
      const outline = hexToNum(op.def.visual.outlineColor);
      const primary = hexToNum(op.def.visual.primaryColor);
      const secondary = hexToNum(op.def.visual.secondaryColor);
      const cheek = hexToNum(op.def.visual.cheekColor);

      // Shadow
      g.ellipse(0, 19, 20, 7).fill({ color: 0x5c3d2e, alpha: 0.18 });

      // Chibi squishy body
      g.roundRect(-20, -18, 40, 38, 18)
        .fill({ color: primary })
        .stroke({ width: 3, color: outline });

      // Motif hat / accessory
      if (op.def.visual.motif === 'croissant') {
        g.ellipse(-10, -18, 9, 6).fill({ color: secondary }).stroke({ width: 2.5, color: outline });
        g.ellipse(10, -18, 9, 6).fill({ color: secondary }).stroke({ width: 2.5, color: outline });
      } else if (op.def.visual.motif === 'strawberry') {
        g.roundRect(-13, -24, 26, 11, 5)
          .fill({ color: 0xffffff })
          .stroke({ width: 2.5, color: outline });
        g.circle(0, -19, 3.5).fill({ color: secondary });
      } else if (op.def.visual.motif === 'macaron') {
        g.roundRect(-16, -23, 32, 9, 5)
          .fill({ color: secondary })
          .stroke({ width: 2.5, color: outline });
      } else if (op.def.visual.motif === 'pudding') {
        // Caramel pudding cap + mini shield crest
        g.roundRect(-17, -23, 34, 9, 4)
          .fill({ color: secondary })
          .stroke({ width: 2.5, color: outline });
        g.circle(0, -14, 4).fill({ color: 0xfff8ec }).stroke({ width: 1.5, color: outline });
      } else if (op.def.visual.motif === 'blueberry') {
        // Blueberry wizard beret
        g.poly([
          { x: -18, y: -15 },
          { x: 0, y: -27 },
          { x: 18, y: -15 },
        ])
          .fill({ color: secondary })
          .stroke({ width: 2.5, color: outline });
        g.circle(0, -27, 3.5).fill({ color: 0xfef08a }).stroke({ width: 1.5, color: outline });
      } else if (op.def.visual.motif === 'mint') {
        // Mint leaves hair clip
        g.ellipse(-8, -21, 7, 4).fill({ color: secondary }).stroke({ width: 2, color: outline });
        g.ellipse(8, -21, 7, 4).fill({ color: secondary }).stroke({ width: 2, color: outline });
      } else if (op.def.visual.motif === 'sera') {
        g.poly([
          { x: -12, y: -18 },
          { x: -2, y: -27 },
          { x: 8, y: -18 },
        ])
          .fill({ color: 0xbae6fd })
          .stroke({ width: 2, color: outline });
        g.circle(10, -16, 4).fill({ color: 0xfde68a }).stroke({ width: 2, color: outline });
      } else if (op.def.visual.motif === 'cayenne') {
        g.poly([
          { x: -14, y: -14 },
          { x: -18, y: -29 },
          { x: -6, y: -19 },
        ])
          .fill({ color: secondary })
          .stroke({ width: 2, color: outline });
        g.poly([
          { x: 14, y: -14 },
          { x: 18, y: -29 },
          { x: 6, y: -19 },
        ])
          .fill({ color: secondary })
          .stroke({ width: 2, color: outline });
      }

      // Squishy Trickcal-style cheeks & eyes
      g.circle(-11, 3, 4).fill({ color: cheek, alpha: 0.7 });
      g.circle(11, 3, 4).fill({ color: cheek, alpha: 0.7 });
      g.circle(-7, -2, 2.8).fill({ color: outline });
      g.circle(7, -2, 2.8).fill({ color: outline });
      // Tiny cute smile
      g.moveTo(-3, 3).lineTo(0, 5.5).lineTo(3, 3).stroke({ width: 2, color: outline });

      body.addChild(g);
    }

    // Facing indicator arrow
    const dirGfx = new Graphics();
    dirGfx.label = 'dirArrow';
    const arrowOffset = battleScale > 0.55 ? 2 : 0;
    dirGfx.poly([
      { x: 24 + arrowOffset, y: -5 },
      { x: 32 + arrowOffset, y: 0 },
      { x: 24 + arrowOffset, y: 5 },
    ])
      .fill({ color: 0xf59e0b })
      .stroke({ width: 1.8, color: 0x5c3d2e });
    body.addChild(dirGfx);

    // Bars (HP + SP) & selection ring (always rendered above body)
    const hudGfx = new Graphics();
    hudGfx.label = 'hud';

    const skillAura = new Graphics();
    skillAura.label = 'skillAura';

    root.addChild(skillAura, body, new BattleStatusEffectView(this.statusEffects), hudGfx);
    return root;
  }

  private updateOperatorView(
    view: Container,
    op: OperatorInstance,
    enemyMap: Map<string, EnemyInstance>,
    operatorsById: Map<string, OperatorInstance>,
    isSelected: boolean,
  ): void {
    const tileType = this.stageDef.tiles[op.gridY][op.gridX];
    const center = this.tileToPixel(op.gridX, op.gridY);
    const yOffset = tileType === 'high' ? -7 : 0;
    view.position.set(center.x, center.y + yOffset);

    const body = view.getChildByLabel('body') as Container;
    const skillAura = view.getChildByLabel('skillAura') as Graphics | null;
    const dirArrow = body.getChildByLabel('dirArrow') as Graphics;
    const hud = view.getChildByLabel('hud') as Graphics;

    if (skillAura) {
      skillAura.clear();
      const activeSkillId = op.skills.find((s) => s.isActive)?.def.id;
      if (activeSkillId === 'sk-merlot-vintage-flow' || activeSkillId === 'sk-merlot-toast-domain') {
        const t = this.statusEffectTime;
        const isToast = activeSkillId === 'sk-merlot-toast-domain';
        const rx = isToast ? 38 : 30;
        const ry = isToast ? 20 : 15;
        skillAura.position.set(0, 14);
        skillAura.ellipse(0, 0, rx, ry).fill({ color: isToast ? 0x9333ea : 0x7e22ce, alpha: 0.18 });
        skillAura.ellipse(0, 0, rx, ry).stroke({ width: isToast ? 2.6 : 2.0, color: isToast ? 0xf5d0fe : 0xc084fc, alpha: 0.9 });
        skillAura.ellipse(0, 0, rx * 0.68, ry * 0.68).stroke({ width: 1.6, color: isToast ? 0xfde047 : 0xa855f7, alpha: 0.78 });
        const orbCount = isToast ? 8 : 6;
        for (let i = 0; i < orbCount; i++) {
          const a = t * (isToast ? 2.6 : 1.7) + (i / orbCount) * Math.PI * 2;
          const ox = Math.cos(a) * rx;
          const oy = Math.sin(a) * ry - (isToast ? Math.abs(Math.sin(t * 3 + i)) * 8 : Math.sin(t * 2.5 + i) * 3);
          const orbColor = isToast && i % 2 === 0 ? 0xfde047 : 0xe9d5ff;
          skillAura.circle(ox, oy, isToast ? 3.8 : 3.0).fill({ color: orbColor, alpha: 0.92 });
        }
        if (isToast) {
          // 决战技额外的圣窖上升光环与柔光柱
          const pulseR = 26 + Math.sin(t * 4.5) * 4;
          skillAura.circle(0, -16, pulseR).stroke({ width: 1.8, color: 0xfde047, alpha: 0.45 });
        }
      }
    }
    const rig = this.operatorRigs.get(op.instanceId);
    const hasRevealAura = op.def.revealsStealth || op.buffs.some((b) => b.effects.reveal);
    const terrain = findTerrainTraitAt(this.stageDef.terrainTraits, op.gridX, op.gridY);
    const onBoilingOil = terrain === 'boiling_oil';
    const statuses = collectBattleStatuses(op, {
      reveal: op.def.revealsStealth ? '反隐范围' : undefined,
      conceal: op.isCamouflaged && !op.buffs.some((b) => b.effects.camouflage) ? '迷彩' : undefined,
      heal: terrain === 'heal_cream' ? TERRAIN_TRAIT_META.heal_cream.label : undefined,
      burn: onBoilingOil ? TERRAIN_TRAIT_META.boiling_oil.label : undefined,
      up: terrain && terrain !== 'burn_caramel' && terrain !== 'heal_cream' && !onBoilingOil
        ? TERRAIN_TRAIT_META[terrain].label : undefined,
    });
    const statusTint = getBattleStatusTint(statuses);

    const dirAngles: Record<Direction, number> = {
      RIGHT: 0,
      DOWN: Math.PI / 2,
      LEFT: Math.PI,
      UP: -Math.PI / 2,
    };
    dirArrow.rotation = dirAngles[op.direction];

    if (rig) {
      // Auto-turn to face blocked enemy or current attack target when engaged from behind
      let visualFacing: 'left' | 'right' = op.direction === 'LEFT' ? 'left' : 'right';
      const blockedEnemy =
        op.blockedEnemyIds.length > 0 ? enemyMap.get(op.blockedEnemyIds[0]) : undefined;
      const followsAttackTarget = rig.usesAuthoredCombat() &&
        (op.attackState === 'windup' || rig.isPlayingAttack());
      const healTargetX = followsAttackTarget && op.def.damageType === 'heal'
        ? operatorsById.get(op.windupTargetIds[0])?.gridX ??
          this.prevOpTimers.get(op.instanceId)?.healTargetX
        : undefined;
      const engagedX = healTargetX ?? (followsAttackTarget && op.lastTargetX != null
        ? op.lastTargetX
        : blockedEnemy?.x ?? (op.attackAnimTimer > 0 ? op.lastTargetX : null));
      if (engagedX != null) {
        if (engagedX < op.gridX - 0.08) {
          visualFacing = 'left';
        } else if (engagedX > op.gridX + 0.08) {
          visualFacing = 'right';
        }
      }
      rig.setFacing(visualFacing);
      rig.setAspd(op.computedStats.aspd.final);

      const prev = this.prevOpTimers.get(op.instanceId) ?? {
        attackState: 'idle' as const,
        windupRemaining: 0,
        attack: 0,
        hit: 0,
      };
      const currentClip = rig.getCurrentClipId();
      const windupStarted =
        op.attackState === 'windup' &&
        (prev.attackState !== 'windup' || op.windupRemaining > prev.windupRemaining + 0.01);

      if (rig.usesAuthoredCombat()) {
        const attackMotion = op.skills.find((skill) =>
          skill.isActive && rig.getSkillAnimation(skill.def.id)?.attack,
        );
        const clipId = (op.windupSkillId && rig.getSkillAnimation(op.windupSkillId)?.attack)
          || (attackMotion && rig.getSkillAnimation(attackMotion.def.id)?.attack);
        // A cooldown reset can replace a windup within the same simulation frame.
        const restartedBySkill = clipId && this.skillTriggeredThisFrame.has(op.instanceId) &&
          op.attackState === 'windup' && op.windupRemaining === op.windupDuration;
        if (windupStarted || restartedBySkill) {
          rig.play(clipId ?? 'attack', {
            forceRestart: true,
            windupDuration: op.windupDuration,
            blendDuration: Math.min(0.08, op.windupDuration * 0.45),
          });
          this.startedSyncedAttacks.add(op.instanceId);
        } else if (
          prev.attackState === 'windup' &&
          op.attackState === 'idle' &&
          op.attackCooldown === 0 &&
          rig.isPlayingAttack()
        ) {
          rig.play('idle', { blendDuration: 0.1 });
        } else if (op.attackState === 'idle' && !rig.isPlayingAttack()) {
          const pendingSkill = this.pendingSkillMotions.get(op.instanceId);
          if (pendingSkill) {
            rig.play(pendingSkill, { forceRestart: true, blendDuration: 0.07 });
            this.pendingSkillMotions.delete(op.instanceId);
          }
        }
      } else if (
        !this.skillTriggeredThisFrame.has(op.instanceId) &&
        windupStarted &&
        currentClip !== 'skill' &&
        currentClip !== 'skill_charge'
      ) {
        const baseWindup = op.def.attackWindup ?? 0.28;
        rig.play('attack', {
          forceRestart: true,
          durationOverride: Math.max(0.25, baseWindup / 0.48),
        });
      } else if (
        prev.attackState === 'windup' &&
        op.attackState === 'idle' &&
        op.attackCooldown === 0 &&
        currentClip === 'attack'
      ) {
        // Canceled windup before impact -> smoothly drop attack swing back to idle
        rig.play('idle', { blendDuration: 0.1 });
      }
      if (op.hitFlashTimer > prev.hit) {
        rig.triggerHitFlash();
        if (rig.getCurrentClipId() === 'idle') {
          rig.play('hit', { forceRestart: true });
        }
      }
      this.prevOpTimers.set(op.instanceId, {
        attackState: op.attackState,
        windupRemaining: op.windupRemaining,
        attack: op.attackAnimTimer,
        hit: op.hitFlashTimer,
        healTargetX,
      });

      // Spawn jelly bounce on root body only briefly on deploy
      let scaleX = 1;
      let scaleY = 1;
      if (op.spawnAnimTimer > 0) {
        const t = op.spawnAnimTimer / 0.25;
        scaleX = 1 + Math.sin(t * Math.PI) * 0.2;
        scaleY = 1 - Math.sin(t * Math.PI) * 0.16;
      }
      body.scale.set(scaleX, scaleY);
      body.tint = statusTint;
      body.alpha = op.isCamouflaged ? 0.62 : 1;
    } else {
      // Jelly squash & stretch animation for placeholder operators
      let scaleX = 1;
      let scaleY = 1;
      if (op.spawnAnimTimer > 0) {
        const t = op.spawnAnimTimer / 0.25;
        scaleX = 1 + Math.sin(t * Math.PI) * 0.25;
        scaleY = 1 - Math.sin(t * Math.PI) * 0.22;
      } else if (op.attackAnimTimer > 0) {
        const t = op.attackAnimTimer / 0.18;
        scaleX = 1 + t * 0.18;
        scaleY = 1 - t * 0.14;
      }
      body.scale.set(scaleX, scaleY);
      body.tint = op.hitFlashTimer > 0 ? 0xff8fa3 : statusTint;
      body.alpha = op.isCamouflaged ? 0.62 : 1;
    }

    // Draw HP bar, primary SP bar, buff rings, camouflage/reveal/taunt badges, block dots, selection highlight
    const battleScale =
      rig && op.def.visual.rigId ? (getRigDef(op.def.visual.rigId).battleScale ?? 0.5) : 0.5;
    const barYOffset = rig ? -13 - Math.round(Math.max(0, (battleScale - 0.5) * 105)) : 0;
    hud.clear();
    if (isSelected) {
      hud.circle(0, 2, 28).stroke({ width: 3, color: 0xf59e0b, alpha: 0.9 });
    }

    if (op.isCamouflaged) {
      hud.ellipse(0, 18, 22, 8).stroke({
        width: 2.5,
        color: 0xf472b6,
        alpha: 0.75 + Math.sin(this.pulseTime * 6) * 0.2,
      });
    }

    if (hasRevealAura) {
      // Cyan reveal pip to the left of the HP bar
      hud.circle(-26, -36 + barYOffset, 3.6)
        .fill({ color: 0x06b6d4 })
        .stroke({ width: 1.4, color: 0xffffff });
    }

    const opTaunt = op.computedStats.tauntLevel.final;
    if (opTaunt > 0) {
      // Gold taunt diamond to the right of the HP bar
      const tx = 27;
      const ty = -36 + barYOffset;
      hud.poly([
        { x: tx, y: ty - 4.5 },
        { x: tx + 4.5, y: ty },
        { x: tx, y: ty + 4.5 },
        { x: tx - 4.5, y: ty },
      ])
        .fill({ color: 0xf59e0b })
        .stroke({ width: 1.3, color: 0xffffff });
    }

    const statusEffects = view.getChildByLabel('statusEffects') as BattleStatusEffectView;
    const hasFullEffect = statusEffects.draw(statuses, this.statusEffectTime, 19, body.alpha, op.def.id);
    const fullStack = hasFullEffect ? undefined : getFullBattleStack(statuses);
    if (fullStack) {
      const pulse = (1 + Math.sin(this.pulseTime * 4)) / 2;
      const color = fullStack.color ? hexToNum(fullStack.color) : 0xf59e0b;
      hud.ellipse(0, 19, 25 + pulse * 2, 8 + pulse * 2)
        .stroke({ width: 2.3, color, alpha: 0.75 + pulse * 0.2 });
      for (const side of [-1, 1]) {
        const x = side * (21 + pulse * 3);
        const y = 8 - pulse * 12;
        hud.poly([x, y - 4, x + 2.5, y, x, y + 4, x - 2.5, y])
          .fill({ color: 0xffe8a3, alpha: 0.9 }).stroke({ width: 1, color });
      }
    }

    const activeSkill = op.skills.find((s) => s.isActive);
    if (activeSkill) {
      hud.circle(0, 2, 26).stroke({
        width: 2.5,
        color: hexToNum(activeSkill.def.accentColor),
        alpha: 0.75 + Math.sin(this.pulseTime * 8) * 0.25,
      });
    }

    // HP Bar synced directly with authoritative engine HP
    const hpRatio = Math.max(0, Math.min(1, op.hp / op.maxHp));
    hud.roundRect(-21, -39 + barYOffset, 42, 6, 3).fill({ color: 0x4a3728, alpha: 0.88 });
    hud.roundRect(-20, -38 + barYOffset, 40 * hpRatio, 4, 2).fill({ color: 0x34d399 });

    // Independent White Shield Bar overlaid cleanly above HP bar
    if (op.shield > 0 && op.maxShield > 0) {
      const shieldRatio = Math.max(0, Math.min(1, op.shield / op.maxShield));
      hud.roundRect(-21, -44 + barYOffset, 42, 4.5, 2).fill({ color: 0x334155, alpha: 0.85 });
      hud.roundRect(-20, -43.2 + barYOffset, 40 * shieldRatio, 3, 1.5).fill({ color: 0xffffff });
    }
    const opGauge = getPrimaryElementalGauge(op.elementalGauges);
    if (opGauge) {
      const rule = getElementalInjuryRule(opGauge.type);
      const isBurst = opGauge.burstRemaining > 0 && opGauge.burstDuration > 0;
      const ratio = Math.max(
        0,
        Math.min(
          1,
          isBurst
            ? opGauge.burstRemaining / opGauge.burstDuration
            : opGauge.buildup / Math.max(1, opGauge.threshold),
        ),
      );
      const gaugeY = op.shield > 0 ? -49 : -44;
      hud.roundRect(-21, gaugeY + barYOffset, 42, 4, 2).fill({ color: 0x0f172a, alpha: 0.85 });
      hud.roundRect(-20, gaugeY + 0.7 + barYOffset, 40 * ratio, 2.6, 1.5).fill({
        color: isBurst ? 0xbae6fd : opGauge.type === 'frost' ? 0x63dfbc : rule.colorHex,
      });
    }
    this.statusHud.drawRow(
      op.instanceId,
      statuses,
      view.x,
      view.y + (op.shield > 0 ? -54 : -49) - (opGauge ? 5 : 0) + barYOffset,
      this.getLogicalSize().width,
    );

    // Primary SP Bar (first skill slot preview) + Ready Sparkle indicator if any skill is ready
    if (op.skills.length > 0) {
      const sk = op.skills[0];
      const spRatio = sk.isActive
        ? sk.def.isPermanent ? 1 : Math.max(0, sk.activeRemaining / Math.max(1, sk.def.duration))
        : Math.min(1, sk.sp / sk.def.maxSp);
      const spColor = sk.isActive
        ? 0xfb7185
        : sk.sp >= sk.def.maxSp
          ? 0xfacc15
          : 0x60a5fa;
      hud.roundRect(-21, -32 + barYOffset, 42, 4.5, 2).fill({ color: 0x4a3728, alpha: 0.8 });
      hud.roundRect(-20, -31.2 + barYOffset, 40 * spRatio, 3, 1.5).fill({ color: spColor });
    }

    const hasReadySkill = canUnitCastSkill(op.buffs) &&
      op.skills.some((s) => !s.isActive && (s.charges > 0 || s.sp >= s.def.maxSp));
    if (hasReadySkill) {
      const bobY = -25 + barYOffset + Math.sin(this.pulseTime * 7) * 1.5;
      hud.poly([
        { x: 27, y: bobY - 5 },
        { x: 31, y: bobY },
        { x: 27, y: bobY + 5 },
        { x: 23, y: bobY },
      ])
        .fill({ color: 0xfde047 })
        .stroke({ width: 1.8, color: 0xb45309 });
    }

    // Block pips at bottom (driven dynamically by StatPipeline blockCount & enemy blockConsume)
    const blockCap = op.computedStats.blockCount.final;
    if (blockCap > 0) {
      let usedBlocks = 0;
      for (const eid of op.blockedEnemyIds) {
        const be = enemyMap.get(eid);
        usedBlocks += be ? getEnemyBlockConsume(be.def) : 1;
      }
      for (let i = 0; i < blockCap; i++) {
        const occupied = i < usedBlocks;
        const bx = (i - (blockCap - 1) / 2) * 10;
        hud.circle(bx, 26, 3.5)
          .fill({ color: occupied ? 0xfb7185 : 0xfff8ec })
          .stroke({ width: 1.5, color: 0x5c3d2e });
      }
    }
  }

  private createPropArt(kind: BattlefieldPropKind): BattlefieldPropView | undefined {
    const art = this.battlefieldArt.props[kind];
    if (!art) return;
    const view = new BattlefieldPropView(art);
    view.label = 'propArt';
    return view;
  }

  private syncCrates(crates: CrateInstance[], events: BattleEvent[], dt: number): void {
    const aliveIds = new Set(crates.map((c) => c.id));
    for (const crate of crates) {
      let view = this.crateViews.get(crate.id);
      if (!view) {
        const isPreset = crate.source === 'preset';
        view = this.createPropArt(isPreset ? 'preset_crate' : 'player_crate') ?? new Graphics();
        // Cute wafer-cookie sugar crate barricade
        if (view instanceof Graphics) {
          view.roundRect(-24, -22, 48, 46, 10)
            .fill({ color: isPreset ? 0x78350f : 0xb45309 })
            .stroke({ width: 2.5, color: 0x451a03 });
          view.roundRect(-20, -24, 40, 38, 8)
            .fill({ color: isPreset ? 0xd97706 : 0xfde68a })
            .stroke({ width: 2, color: 0x78350f });
          // Diagonal wafer crossbeam
          view.moveTo(-16, -20).lineTo(16, 10).moveTo(16, -20).lineTo(-16, 10).stroke({
            width: 3, color: isPreset ? 0x92400e : 0xd97706, alpha: 0.75,
          });
        } else if (view instanceof BattlefieldPropView) {
          view.setBaseClip('idle');
        }
        this.entityLayer.addChild(view);
        this.crateViews.set(crate.id, view);
      }
      const pos = this.tileToPixel(crate.gridX, crate.gridY);
      view.position.set(pos.x, pos.y);
    }
    for (const event of events) {
      if (event.type !== 'crate_place' && event.type !== 'crate_remove') continue;
      const view = this.crateViews.get(event.crateId);
      if (view instanceof BattlefieldPropView) {
        const recalling = event.type === 'crate_remove';
        view.play(recalling ? 'recall' : 'place', recalling);
      }
    }
    for (const [id, view] of this.crateViews) {
      const alive = aliveIds.has(id);
      if (view instanceof BattlefieldPropView && (alive || view.removing) && view.advance(dt)) continue;
      if (alive) continue;
      view.destroy({ children: true });
      this.crateViews.delete(id);
    }
  }

  private syncDevices(devices: BattlefieldDeviceInstance[], operators: OperatorInstance[], events: BattleEvent[], dt: number): void {
    const aliveIds = new Set(devices.filter((d) => !d.consumed).map((d) => d.id));
    const triggers = events.filter((event) => event.type === 'device_trigger');

    for (const dev of devices) {
      let view = this.deviceViews.get(dev.id);
      if (dev.consumed && !view && !triggers.some((event) => event.deviceId === dev.id)) continue;
      if (!view) {
        view = new Container();
        const body = new Graphics();
        body.label = 'body';
        const hud = new Graphics();
        hud.label = 'hud';

        if (dev.def.type === 'candy_bomb') {
          body.circle(0, 2, 16)
            .fill({ color: 0xfb7185 })
            .stroke({ width: 2.6, color: 0x881337 });
          body.circle(-4, -3, 5).fill({ color: 0xffe4e6, alpha: 0.75 });
          body.moveTo(4, -12).lineTo(10, -21).stroke({ width: 2.5, color: 0x78350f });
          body.circle(11, -22, 4).fill({ color: 0xfacc15 });
        } else if (dev.def.type === 'gramophone') {
          body.roundRect(-16, -6, 32, 22, 6)
            .fill({ color: 0x78350f })
            .stroke({ width: 2.2, color: 0x451a03 });
          body.circle(0, -14, 13)
            .fill({ color: 0xfde047 })
            .stroke({ width: 2.4, color: 0xb45309 });
          body.circle(0, -14, 5).fill({ color: 0xfef9c3 });
        } else if (dev.def.type === 'geothermal_valve') {
          body.roundRect(-18, 4, 36, 13, 4).fill(0x9a5030).stroke({ width: 2, color: 0x592d24 });
          body.roundRect(-4, -6, 8, 13, 2).fill(0xb87342);
          body.circle(0, -10, 12).fill(0xffe3ba).stroke({ width: 3, color: 0xb4432c });
          body.moveTo(-9, -10).lineTo(9, -10).moveTo(0, -19).lineTo(0, -1)
            .stroke({ width: 3, color: 0xb4432c });
          body.circle(0, -10, 3.5).fill(0x8a3224);
        } else {
          // supply_station
          body.roundRect(-17, -14, 34, 30, 10)
            .fill({ color: 0xd1fae5 })
            .stroke({ width: 2.4, color: 0x059669 });
          body.roundRect(-3, -8, 6, 18, 2).fill({ color: 0x059669 });
          body.roundRect(-9, -2, 18, 6, 2).fill({ color: 0x059669 });
        }

        const art = this.createPropArt(dev.def.type);
        if (art) {
          body.destroy();
          view.addChild(art, hud);
        } else {
          view.addChild(body, hud);
        }
        this.entityLayer.addChild(view);
        this.deviceViews.set(dev.id, view);
      }

      const pos = this.tileToPixel(dev.gridX, dev.gridY);
      const tileType = this.stageDef.tiles[dev.gridY]?.[dev.gridX];
      view.position.set(pos.x, pos.y + (tileType === 'high' ? -6 : 0));

      const hud = view.getChildByLabel('hud') as Graphics;
      hud.clear();
      if (dev.consumed) continue;
      const art = view.getChildByLabel('propArt') as BattlefieldPropView | null;
      if (dev.def.type === 'gramophone') {
        const charging = dev.owner === 'neutral' && operators.some((op) =>
          op.hp > 0 && Math.abs(op.gridX - dev.gridX) + Math.abs(op.gridY - dev.gridY) <= 1,
        );
        art?.setBaseClip(dev.owner === 'friendly' ? 'owned' : charging ? 'charging' : 'neutral');
        const ratio = Math.max(0, Math.min(1, dev.charge / 100));
        hud.roundRect(-17, -33, 34, 5, 2.5).fill({ color: 0x1e293b, alpha: 0.85 });
        hud.roundRect(-16, -32.2, 32 * ratio, 3.4, 2).fill({
          color: dev.owner === 'friendly' ? 0x38bdf8 : 0xfacc15,
        });
      } else if (dev.def.type === 'supply_station' || dev.def.type === 'geothermal_valve') {
        art?.setBaseClip(dev.cooldownRemaining > 0 ? 'cooldown' : 'idle');
        if (dev.cooldownRemaining > 0) {
          const cdRatio = Math.max(0, Math.min(1, dev.cooldownRemaining / (dev.def.cooldown ?? (dev.def.type === 'geothermal_valve' ? 12 : 10))));
          hud.roundRect(-16, -28, 32 * cdRatio, 3, 1.5).fill({ color: 0x94a3b8 });
        }
      } else if (dev.def.type === 'candy_bomb') {
        art?.setBaseClip('armed');
      }
    }
    for (const event of triggers) {
      if (event.burnClearedAt?.length) this.showBurnClearEffects(event.burnClearedAt);
      const art = this.deviceViews.get(event.deviceId)?.getChildByLabel('propArt') as BattlefieldPropView | undefined;
      if (!art) continue;
      if (event.deviceType === 'candy_bomb') art.play('trigger', true, true);
      if (event.deviceType === 'gramophone') art.play(event.action === 'fire' ? 'fire' : 'capture', false, true);
      if (event.deviceType === 'supply_station') art.play(event.action === 'periodic' ? 'periodic' : 'manual', false, true);
      if (event.deviceType === 'geothermal_valve') art.play(event.action === 'rupture' ? 'rupture' : 'vent', false, true);
    }
    for (const [id, view] of this.deviceViews) {
      const art = view.getChildByLabel('propArt') as BattlefieldPropView | null;
      const alive = aliveIds.has(id);
      if (art && (alive || art.removing) && art.advance(dt)) continue;
      if (alive) continue;
      view.destroy({ children: true });
      this.deviceViews.delete(id);
    }
  }

  private showBurnClearEffects(targets: readonly GridPos[]): void {
    const art = this.battlefieldArt.props.geothermal_valve;
    const effect = art?.def.sharedUnitEffect;
    const texture = effect && art?.textures[effect.asset];
    if (!effect || !texture) return;
    for (const target of targets) {
      const sprite = new Sprite(texture);
      const pos = this.tileToPixel(target.x, target.y);
      sprite.anchor.set(0.5);
      sprite.position.set(pos.x, pos.y - 7);
      this.fxLayer.addChild(sprite);
      this.burnClearEffects.set(sprite, { time: 0, duration: effect.durationSec });
    }
  }

  private syncEnemies(enemies: EnemyInstance[], events: BattleEvent[], dt: number): void {
    const aliveIds = new Set(enemies.map((e) => e.instanceId));
    for (const [id, pressure] of this.pressureViews) {
      if (aliveIds.has(id)) continue;
      pressure.destroy();
      this.pressureViews.delete(id);
    }
    const releases = new Set<string>();
    const dodges = new Set<string>();
    const defeats = new Set<string>();
    const falls = new Set<string>();
    const shieldBreaks = new Set<string>();
    for (const event of events) {
      if (event.type === 'enemy_attack_release') releases.add(event.enemyInstanceId);
      if (event.type === 'dodge' && event.targetId) dodges.add(event.targetId);
      if (event.type === 'enemy_die' && event.enemyId) defeats.add(event.enemyId);
      if (event.type === 'pit_kill' && event.enemyId) falls.add(event.enemyId);
      if (event.type === 'enemy_cue' && event.cue === 'shield_break') shieldBreaks.add(event.enemyInstanceId);
    }

    for (const [id, view] of this.enemyViews.entries()) {
      if (!aliveIds.has(id)) {
        const rig = this.enemyRigs.get(id);
        if (rig && defeats.has(id) && !falls.has(id) && !this.defeatedEnemyViews.has(id)) {
          this.defeatedEnemyViews.add(id);
          for (const label of ['hud', 'statusEffects']) {
            const layer = view.getChildByLabel(label);
            if (layer) layer.visible = false;
          }
          rig.beginDefeat();
        }
        if (rig && this.defeatedEnemyViews.has(id) && rig.advanceDefeat(dt)) continue;
        this.enemyViews.delete(id);
        this.enemyRigs.delete(id);
        this.defeatedEnemyViews.delete(id);
        this.entityLayer.removeChild(view);
        view.destroy({ children: true });
      }
    }

    for (const enemy of enemies) {
      let view = this.enemyViews.get(enemy.instanceId);
      if (!view) {
        view = this.createEnemyView(enemy);
        this.enemyViews.set(enemy.instanceId, view);
        this.entityLayer.addChild(view);
      }
      this.updateEnemyView(view, enemy);
      const rig = this.enemyRigs.get(enemy.instanceId);
      const drip = rig?.advance(
        enemy, dt, releases.has(enemy.instanceId), dodges.has(enemy.instanceId), this.enemyAssets.effects,
        shieldBreaks.has(enemy.instanceId),
      );
      if (drip) {
        const pos = this.tileToPixel(enemy.x, enemy.y);
        this.addEnemyEffect('hotpot_oil_hit', pos.x + (enemy.facingLeft ? 9 : -9), pos.y + 14, 17, this.groundEffectsLayer);
      }
      const pressureArt = this.enemyAssets.salamiPressure;
      if (pressureArt && enemy.def.id === SALAMI_ID) {
        let pressure = this.pressureViews.get(enemy.instanceId);
        if (!pressure) {
          pressure = new SalamiPressureView(pressureArt, this.groundEffectsLayer, this.fxLayer);
          this.pressureViews.set(enemy.instanceId, pressure);
        }
        pressure.advance(enemy, view.x, view.y, TILE_SIZE, dt, rig?.rig);
      }
    }
    for (const event of events) {
      if (event.type === 'enemy_cue' && event.cue === 'shield_break' && !aliveIds.has(event.enemyInstanceId)) {
        const effect = getEnemyEffects(event.enemyDefId)?.shatter;
        if (effect) {
          const tile = this.tileToPixel(event.x, event.y);
          this.addEnemyEffect(effect, tile.x, tile.y, 76);
        }
      }
    }
  }

  private createEnemyView(enemy: EnemyInstance): Container {
    const root = new Container();
    const body = new Container();
    body.label = 'body';
    const aura = enemy.def.aura;
    if (aura || enemy.def.phaseMechanic) {
      // 领域画在敌人脚下，跟着敌人移动，并随实际状态消失。
      const auraRing = new Graphics();
      auraRing.label = 'aura';
      auraRing.alpha = 0;
      root.addChild(auraRing);
    }
    const authored = this.enemyAssets.rigs[enemy.def.id];
    if (authored) {
      const rigView = new EnemyRigView(authored);
      const hud = new Graphics();
      hud.label = 'hud';
      const shadowPart = authored.bundle.parts.shadow;
      if (shadowPart) {
        const shadow = new Sprite(shadowPart.texture);
        shadow.anchor.set(0.5, 448 / 512);
        shadow.position.y = 17;
        shadow.scale.set(0.171);
        root.addChild(shadow);
      }
      body.addChild(rigView);
      root.addChild(body, new BattleStatusEffectView(this.statusEffects), hud);
      this.enemyRigs.set(enemy.instanceId, rigView);
      return root;
    }

    const g = new Graphics();
    const outline = hexToNum(enemy.def.visual.outlineColor);
    const primary = hexToNum(enemy.def.visual.primaryColor);
    const secondary = hexToNum(enemy.def.visual.secondaryColor);
    const cheek = hexToNum(enemy.def.visual.cheekColor);

    if (enemy.def.isFlying) {
      // Shadow further below for flying unit
      const shadow = new Graphics();
      shadow.ellipse(0, 18, 14, 5).fill({ color: 0x334155, alpha: 0.22 });
      root.addChild(shadow);

      // Wings
      g.ellipse(-19, -4, 9, 5).fill({ color: 0xffffff }).stroke({ width: 2, color: outline });
      g.ellipse(19, -4, 9, 5).fill({ color: 0xffffff }).stroke({ width: 2, color: outline });
      // Marshmallow cloud body
      g.circle(0, 0, 17).fill({ color: primary }).stroke({ width: 2.8, color: outline });
      g.circle(-7, 2, 3.5).fill({ color: cheek, alpha: 0.7 });
      g.circle(7, 2, 3.5).fill({ color: cheek, alpha: 0.7 });
      g.circle(-5, -2, 2.5).fill({ color: outline });
      g.circle(5, -2, 2.5).fill({ color: outline });
      // Propeller crown
      g.roundRect(-8, -21, 16, 4, 2).fill({ color: secondary }).stroke({ width: 1.5, color: outline });
    } else if (enemy.def.visual.motif === 'truffle') {
      g.ellipse(0, 17, 17, 6).fill({ color: 0x2e1065, alpha: 0.2 });
      g.roundRect(-16, -15, 32, 32, 14).fill({ color: primary }).stroke({ width: 2.8, color: outline });
      // Witch hat
      g.poly([
        { x: -16, y: -12 },
        { x: 0, y: -29 },
        { x: 16, y: -12 },
      ])
        .fill({ color: secondary })
        .stroke({ width: 2.5, color: outline });
      g.circle(-6, -2, 2.5).fill({ color: outline });
      g.circle(6, -2, 2.5).fill({ color: outline });
      g.circle(-9, 3, 3).fill({ color: cheek, alpha: 0.7 });
      g.circle(9, 3, 3).fill({ color: cheek, alpha: 0.7 });
    } else if (enemy.def.visual.motif === 'knight') {
      g.ellipse(0, 18, 19, 6.5).fill({ color: 0x431407, alpha: 0.24 });
      g.roundRect(-18, -17, 36, 35, 13).fill({ color: primary }).stroke({ width: 3, color: outline });
      // Caramel helmet visor + plume
      g.roundRect(-16, -22, 32, 10, 4).fill({ color: secondary }).stroke({ width: 2.4, color: outline });
      g.roundRect(-10, -7, 20, 5, 2).fill({ color: outline });
    } else if (enemy.def.visual.motif === 'boss') {
      g.ellipse(0, 21, 24, 8).fill({ color: 0x2a1810, alpha: 0.28 });
      g.roundRect(-22, -21, 44, 42, 18).fill({ color: primary }).stroke({ width: 3.4, color: outline });
      // Royal choco crown
      g.poly([
        { x: -16, y: -19 },
        { x: -10, y: -30 },
        { x: 0, y: -23 },
        { x: 10, y: -30 },
        { x: 16, y: -19 },
      ])
        .fill({ color: 0xfacc15 })
        .stroke({ width: 2.2, color: outline });
      g.circle(-7, -2, 3.2).fill({ color: secondary });
      g.circle(7, -2, 3.2).fill({ color: secondary });
      g.circle(-11, 5, 4).fill({ color: cheek, alpha: 0.7 });
      g.circle(11, 5, 4).fill({ color: cheek, alpha: 0.7 });
    } else if (enemy.def.visual.motif === 'can_biscuit') {
      g.ellipse(0, 17, 16, 6).fill({ color: 0x1e293b, alpha: 0.22 });
      g.roundRect(-15, -14, 30, 30, 7).fill({ color: primary }).stroke({ width: 2.8, color: outline });
      g.ellipse(0, -15, 16, 5).fill({ color: 0xe2e8f0 }).stroke({ width: 2.4, color: outline });
      g.circle(-6, -1, 2.3).fill({ color: outline });
      g.circle(6, -1, 2.3).fill({ color: outline });
      g.roundRect(-8, 6, 16, 4, 2).fill({ color: secondary });
    } else if (enemy.def.visual.motif === 'can_sardine') {
      g.ellipse(0, 18, 20, 6.5).fill({ color: 0x0f172a, alpha: 0.24 });
      g.roundRect(-19, -13, 38, 29, 6).fill({ color: primary }).stroke({ width: 3, color: outline });
      g.roundRect(-17, -19, 34, 7, 3).fill({ color: 0xcbd5e1 }).stroke({ width: 2.2, color: outline });
      g.circle(-9, -2, 2.4).fill({ color: outline });
      g.circle(0, -2, 2.4).fill({ color: outline });
      g.circle(9, -2, 2.4).fill({ color: outline });
      g.roundRect(-11, 5, 22, 5, 2).fill({ color: secondary });
    } else if (enemy.def.visual.motif === 'can_hotpot') {
      g.ellipse(0, 17, 18, 6).fill({ color: 0x431407, alpha: 0.24 });
      g.roundRect(-17, -14, 34, 31, 10).fill({ color: primary }).stroke({ width: 2.8, color: outline });
      g.ellipse(0, -15, 15, 5).fill({ color: 0xf97316 }).stroke({ width: 2.2, color: outline });
      g.roundRect(10, -10, 12, 6, 3).fill({ color: secondary }).stroke({ width: 2, color: outline });
      g.circle(-6, -1, 2.6).fill({ color: 0xfef08a });
      g.circle(6, -1, 2.6).fill({ color: 0xfef08a });
    } else if (enemy.def.visual.motif === 'can_surstromming') {
      g.ellipse(0, 18, 19, 6.5).fill({ color: 0x1a2e05, alpha: 0.25 });
      g.roundRect(-18, -15, 36, 33, 16).fill({ color: primary }).stroke({ width: 2.8, color: outline });
      g.moveTo(-8, -19).quadraticCurveTo(-4, -27, 0, -19).quadraticCurveTo(5, -28, 9, -19).stroke({ width: 2.8, color: 0x84cc16 });
      g.circle(-6, 1, 2.5).fill({ color: secondary });
      g.circle(6, 1, 2.5).fill({ color: secondary });
    } else if (enemy.def.visual.motif === 'boss_ringpull') {
      g.ellipse(0, 21, 23, 7.5).fill({ color: 0x0f172a, alpha: 0.28 });
      g.roundRect(-20, -18, 40, 39, 14).fill({ color: primary }).stroke({ width: 3.2, color: outline });
      g.circle(0, -23, 7).stroke({ width: 3.4, color: 0xf97316 });
      g.circle(-7, 1, 3).fill({ color: 0xfef08a });
      g.circle(7, 1, 3).fill({ color: 0xfef08a });
      g.moveTo(-7, 8).quadraticCurveTo(0, 13, 7, 8).stroke({ width: 2.4, color: 0xfb7185 });
    } else if (enemy.def.visual.motif === 'boss_canele') {
      g.ellipse(0, 22, 25, 8.5).fill({ color: 0x0f172a, alpha: 0.3 });
      g.roundRect(-22, -20, 44, 42, 16).fill({ color: primary }).stroke({ width: 3.4, color: outline });
      g.poly([
        { x: -16, y: -19 },
        { x: -9, y: -31 },
        { x: 0, y: -23 },
        { x: 9, y: -31 },
        { x: 16, y: -19 },
      ])
        .fill({ color: 0xe0f2fe })
        .stroke({ width: 2.2, color: outline });
      g.circle(-8, -1, 3).fill({ color: 0x38bdf8 });
      g.circle(8, -1, 3).fill({ color: 0x38bdf8 });
      g.moveTo(-6, 8).lineTo(6, 8).stroke({ width: 2.2, color: outline });
    } else {
      // Gingerbread soldier
      g.ellipse(0, 17, 16, 6).fill({ color: 0x402218, alpha: 0.2 });
      g.roundRect(-15, -15, 30, 31, 14).fill({ color: primary }).stroke({ width: 2.8, color: outline });
      // Angry cute eyebrows + eyes
      g.moveTo(-9, -7).lineTo(-3, -4).stroke({ width: 2, color: outline });
      g.moveTo(9, -7).lineTo(3, -4).stroke({ width: 2, color: outline });
      g.circle(-6, -1, 2.4).fill({ color: outline });
      g.circle(6, -1, 2.4).fill({ color: outline });
      // Icing button
      g.circle(0, 7, 3).fill({ color: 0xfff8ec });
    }

    body.addChild(g);

    const hud = new Graphics();
    hud.label = 'hud';

    root.addChild(body, new BattleStatusEffectView(this.statusEffects), hud);
    return root;
  }

  private updateEnemyView(view: Container, enemy: EnemyInstance): void {
    const pos = this.tileToPixel(enemy.x, enemy.y);
    view.position.set(pos.x, pos.y);

    const body = view.getChildByLabel('body') as Container;
    const hud = view.getChildByLabel('hud') as Graphics;
    const terrain = findTerrainTraitAt(this.stageDef.terrainTraits, Math.round(enemy.x), Math.round(enemy.y));
    const scalding = resolveEnemyScaldingTrait(this.stageDef.terrainTraits, enemy);
    const statuses = collectBattleStatuses(enemy, {
      burn: scalding ? TERRAIN_TRAIT_META[scalding].label : undefined,
      conceal: enemy.def.isStealth && !enemy.isRevealed ? '隐匿' : undefined,
      reveal: enemy.def.isStealth && enemy.isRevealed ? '已显形' : undefined,
      up: terrain === 'haste_belt' ? TERRAIN_TRAIT_META.haste_belt.label : undefined,
    });

    const airborneLift = enemy.isLevitated ? -22 : 0;
    const rig = this.enemyRigs.get(enemy.instanceId);
    const hoverY = enemy.def.isFlying
      ? (rig?.hasAuthoredHover ? 0 : -18) + Math.sin(this.pulseTime * 5 + enemy.x) * 4
      : airborneLift !== 0
        ? airborneLift + Math.sin(this.pulseTime * 7 + enemy.x) * 3
        : 0;
    body.y = hoverY;

    const dirSign = enemy.facingLeft ? -1 : 1;
    const authored = Boolean(rig);
    let scaleX = dirSign;
    let scaleY = 1;
    if (enemy.attackAnimTimer > 0) {
      const t = enemy.attackAnimTimer / 0.18;
      scaleX = dirSign * (1 + t * 0.18);
      scaleY = 1 - t * 0.15;
    }
    const impactFlash = (this.impactFlashTimers.get(enemy.instanceId) ?? 0) > 0;
    body.scale.set(authored ? 1 : scaleX, authored ? 1 : scaleY);
    body.tint = impactFlash || enemy.hitFlashTimer > 0 ? 0xffc2d1 : getBattleStatusTint(statuses);
    body.alpha = enemy.isSleeping
      ? 0.65
      : enemy.def.isStealth
        ? enemy.isRevealed
          ? 0.94
          : 0.42
        : 1;

    const statusEffects = view.getChildByLabel('statusEffects') as BattleStatusEffectView;
    statusEffects.draw(statuses, this.statusEffectTime, body.y + (enemy.def.isFlying ? 18 : 17), body.alpha);

    const auraRing = view.getChildByLabel('aura') as Graphics | null;
    if (auraRing) {
      const aura = enemy.def.aura;
      const pressure = enemy.def.phaseMechanic;
      const hasAuthoredPressure = enemy.def.id === SALAMI_ID && Boolean(this.enemyAssets.salamiPressure);
      const pressureActive = !hasAuthoredPressure && pressure &&
        enemy.buffs.some(({ id, remaining }) => id === pressure.selfBuff.id && remaining > 0);
      const visibleAura = pressureActive
        ? { color: pressure.selfBuff.color, radius: pressure.auraRadius }
        : enemy.auraActive ? aura : undefined;
      auraRing.clear();
      if (visibleAura) {
        const color = hexToNum(visibleAura.color);
        const radiusPx = visibleAura.radius * TILE_SIZE;
        const pulse = 0.5 + 0.5 * Math.sin(this.pulseTime * 2.1);
        auraRing.circle(0, 0, radiusPx).fill({ color, alpha: 0.05 + pulse * 0.045 });
        auraRing.circle(0, 0, radiusPx).stroke({ width: 2.2, color, alpha: 0.28 + pulse * 0.2 });
        auraRing.circle(0, 0, radiusPx * 0.66).stroke({ width: 1.2, color, alpha: 0.12 });
        auraRing.alpha = 1;
      } else {
        auraRing.alpha = 0;
      }
    }

    hud.clear();
    if (enemy.isLevitated) {
      // Ground shadow & swirling sky-blue cyclone under levitated unit
      hud.ellipse(0, 17, 13, 5).fill({ color: 0x0284c7, alpha: 0.28 });
      hud.ellipse(0, 15, 19, 6.5).stroke({ width: 2, color: 0x38bdf8, alpha: 0.85 });
    } else if (enemy.isBound) {
      // Crisp jade/teal snare circle locking enemy feet
      hud.ellipse(0, 17, 20, 7).stroke({ width: 2.6, color: 0x10b981, alpha: 0.9 });
    } else if (enemy.isSleeping) {
      hud.ellipse(0, 17, 20, 7).stroke({ width: 2.2, color: 0x818cf8, alpha: 0.85 });
    } else if (enemy.def.unblockable) {
      hud.ellipse(0, 17, 19, 6.5).stroke({ width: 2, color: 0xf43f5e, alpha: 0.72 });
    }

    if (enemy.def.isStealth) {
      hud.ellipse(0, enemy.def.isFlying ? 18 : 17, 21, 8).stroke({
        width: 2.4,
        color: enemy.isRevealed ? 0x06b6d4 : 0xa855f7,
        alpha: enemy.isRevealed ? 0.9 : 0.72,
      });
    }
    const hpRatio = Math.max(0, Math.min(1, enemy.hp / enemy.maxHp));
    const barY = hoverY - (authored && enemy.def.id !== 'enemy-can-biscuit' ? 54 : 33);
    hud.roundRect(-17, barY, 34, 5, 2.5).fill({ color: 0x402218, alpha: 0.85 });
    hud.roundRect(-16, barY + 0.8, 32 * hpRatio, 3.4, 2).fill({ color: 0xf43f5e });

    if (enemy.shield > 0 && enemy.maxShield > 0) {
      const sRatio = Math.max(0, Math.min(1, enemy.shield / enemy.maxShield));
      hud.roundRect(-17, barY - 5, 34, 4, 2).fill({ color: 0x334155, alpha: 0.85 });
      hud.roundRect(-16, barY - 4.3, 32 * sRatio, 2.6, 1.5).fill({ color: 0xffffff });
    }
    const enemyGauge = getPrimaryElementalGauge(enemy.elementalGauges);
    if (enemyGauge) {
      const rule = getElementalInjuryRule(enemyGauge.type);
      const isBurst = enemyGauge.burstRemaining > 0 && enemyGauge.burstDuration > 0;
      const ratio = Math.max(
        0,
        Math.min(
          1,
          isBurst
            ? enemyGauge.burstRemaining / enemyGauge.burstDuration
            : enemyGauge.buildup / Math.max(1, enemyGauge.threshold),
        ),
      );
      const gaugeY = enemy.shield > 0 ? barY - 10 : barY - 5;
      hud.roundRect(-17, gaugeY, 34, 4, 2).fill({ color: 0x0f172a, alpha: 0.85 });
      hud.roundRect(-16, gaugeY + 0.7, 32 * ratio, 2.6, 1.5).fill({
        color: isBurst ? 0xbae6fd : enemyGauge.type === 'frost' ? 0x63dfbc : rule.colorHex,
      });
    }
    this.statusHud.drawRow(
      enemy.instanceId,
      statuses,
      pos.x,
      pos.y + barY - (enemy.shield > 0 ? 15 : 10) - (enemyGauge ? 5 : 0),
      this.getLogicalSize().width,
    );

    if (enemy.computedStats.tauntLevel.final > 0) {
      // Amber taunt marker beside the HP bar, leaving space above for statuses
      const markerY = barY + 2.5;
      hud.poly([
        { x: -23, y: markerY - 4 },
        { x: -19, y: markerY },
        { x: -23, y: markerY + 4 },
        { x: -27, y: markerY },
      ])
        .fill({ color: 0xf59e0b })
        .stroke({ width: 1.2, color: 0xffffff });
    }
    if (enemy.def.isStealth && !enemy.isRevealed) {
      hud.circle(21, barY + 2.5, 3).fill({ color: 0xa855f7 }).stroke({ width: 1.2, color: 0xffffff });
    }
  }

  private drawThemedProjectile(
    gfx: Graphics,
    p: ProjectileEntity,
    style?: ProjectileVisualStyle,
  ): void {
    const color = hexToNum(p.color);
    if (p.kind === 'enemy_attack') {
      gfx.circle(0, 0, 7).fill({ color, alpha: 0.25 });
      gfx.poly([
        { x: 7, y: 0 },
        { x: 0, y: 4.5 },
        { x: -7, y: 0 },
        { x: 0, y: -4.5 },
      ])
        .fill({ color })
        .stroke({ width: 1.5, color: 0xfef2f2 });
      return;
    }

    if (p.kind === 'device_attack') {
      // Glowing cyan-gold acoustic resonance bolt fired by captured gramophone
      gfx.moveTo(-15, 0)
        .lineTo(-3, -4.5)
        .lineTo(-3, 4.5)
        .closePath()
        .fill({ color: 0x38bdf8, alpha: 0.45 });
      gfx.circle(0, 0, 9.5).fill({ color: 0x38bdf8, alpha: 0.28 });
      gfx.circle(0, 0, 6.2).fill({ color: 0x0ea5e9 }).stroke({ width: 1.8, color: 0xfef08a });
      gfx.circle(1.5, -1, 2.3).fill({ color: 0xffffff, alpha: 0.9 });
      return;
    }

    if (style === 'fruit_skewer') {
      gfx.moveTo(-12, 0).lineTo(10, 0).stroke({ color: 0xae6234, width: 1.5 });
      for (let bead = 0; bead < 3; bead++) {
        gfx.circle(5 - bead * 4, 0, 2.7).fill({ color: bead === 1 ? 0xffd78c : 0xfb9e87 });
      }
      return;
    }
    if (style === 'vanilla_mist') {
      gfx.ellipse(-3, 0, 10, 6).fill({ color: 0xf2d6fb, alpha: 0.46 });
      gfx.circle(2, 0, 5).fill({ color: 0xecb8f2, alpha: 0.84 });
      gfx.circle(3, -1, 2.5).fill({ color: 0xfff4d6 });
      return;
    }
    if (style === 'maple_drop') {
      gfx.moveTo(-11, 0).quadraticCurveTo(0, -6, 4, -3)
        .quadraticCurveTo(9, 0, 4, 3).quadraticCurveTo(0, 6, -11, 0)
        .fill({ color: 0xc05622, alpha: 0.88 });
      gfx.circle(2, -1, 1.8).fill({ color: 0xffdb82 });
      return;
    }

    if (style === 'cream_puff') {
      // Fluffy strawberry whipped-cream puff
      gfx.circle(0, 0, 8.5).fill({ color: 0xfbcfe8, alpha: 0.35 });
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        gfx.circle(Math.cos(a) * 3.2, Math.sin(a) * 3.2, 3.6).fill({ color: 0xfff1f2 });
      }
      gfx.circle(0, 0, 4.4)
        .fill({ color })
        .stroke({ width: 1.4, color: 0xffffff });
      return;
    }

    if (style === 'citrus_star') {
      // Popping-candy citrus star bolt with speed streak tail
      gfx.moveTo(-12, 0).lineTo(-2, -2.5).lineTo(-2, 2.5).closePath().fill({ color: 0x86efac, alpha: 0.8 });
      gfx.poly([
        { x: 8, y: 0 },
        { x: 2.2, y: 2.2 },
        { x: 0, y: 8 },
        { x: -2.2, y: 2.2 },
        { x: -7, y: 0 },
        { x: -2.2, y: -2.2 },
        { x: 0, y: -8 },
        { x: 2.2, y: -2.2 },
      ])
        .fill({ color })
        .stroke({ width: 1.4, color: 0xffffff });
      return;
    }

    if (style === 'blueberry_meteor') {
      // Glowing blueberry meteor orb with comet flame tail
      const r = p.splashRadius && p.splashRadius > 0 ? 7.2 : 5.8;
      gfx.moveTo(-14, 0)
        .lineTo(-2, -r * 0.75)
        .lineTo(-2, r * 0.75)
        .closePath()
        .fill({ color: 0xa855f7, alpha: 0.55 });
      gfx.circle(0, 0, r + 3.5).fill({ color, alpha: 0.28 });
      gfx.circle(0, 0, r).fill({ color }).stroke({ width: 1.8, color: 0xe0e7ff });
      gfx.circle(1.5, -1.5, r * 0.35).fill({ color: 0xffffff, alpha: 0.85 });
      return;
    }

    if (style === 'mint_snowflake') {
      // 6-arm icy mint frost crystal
      gfx.circle(0, 0, 8.5).fill({ color: 0x99f6e4, alpha: 0.28 });
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI;
        gfx.moveTo(-Math.cos(a) * 7, -Math.sin(a) * 7)
          .lineTo(Math.cos(a) * 7, Math.sin(a) * 7)
          .stroke({ width: 2.2, color: 0xffffff });
      }
      gfx.circle(0, 0, 4.2).fill({ color }).stroke({ width: 1.4, color: 0xecfeff });
      return;
    }

    const radius = p.damageType === 'heal' ? 5.5 : p.splashRadius && p.splashRadius > 0 ? 6.5 : 5;
    gfx.circle(0, 0, radius + 2.5).fill({ color, alpha: 0.25 });
    gfx.circle(0, 0, radius)
      .fill({ color })
      .stroke({ width: 1.6, color: 0xffffff });
  }

  private syncProjectiles(projectiles: ProjectileEntity[], dt: number): void {
    const aliveIds = new Set(projectiles.map((p) => p.id));
    for (const [id, view] of this.projectileViews.entries()) {
      if (!aliveIds.has(id)) {
        this.fxLayer.removeChild(view);
        view.destroy({ children: true });
        this.projectileViews.delete(id);
        this.projectileMuzzleOffsets.delete(id);
      }
    }

    for (const p of projectiles) {
      let view = this.projectileViews.get(p.id);
      const sourceOpId = this.operatorDefIdByInstance.get(p.sourceInstanceId);
      const rigId = sourceOpId ? resolveOperatorDef(sourceOpId)?.visual.rigId : undefined;
      const projStyle = rigId ? getRigDef(rigId).projectileStyle : undefined;
      if (!view) {
        const enemyFx = p.sourceEnemyDefId ? getEnemyEffects(p.sourceEnemyDefId)?.projectile : undefined;
        const texture = enemyFx && this.enemyAssets.effects[enemyFx];
        if (enemyFx && texture) {
          const sprite = new EnemyEffectView(texture, enemyFx, enemyFx === 'ringpull_bomb' ? 25 : 37);
          view = new Container();
          view.addChild(sprite);
        } else if (p.sourceSkillId === 'sk-merlot-bubble-bomb' && this.rigBundles['merlot']?.parts.weapon) {
          const bottleWrap = new Container();
          const aura = new Graphics();
          aura.circle(0, 0, 14).fill({ color: 0xa855f7, alpha: 0.28 });
          aura.circle(0, 0, 11).stroke({ width: 1.8, color: 0xf5d0fe, alpha: 0.88 });
          const bottle = new Sprite(this.rigBundles['merlot'].parts.weapon);
          bottle.anchor.set(0.5);
          bottle.scale.set(0.11);
          bottleWrap.addChild(aura, bottle);
          view = bottleWrap;
        } else {
          const gfx = new Graphics();
          if (p.sourceSkillId === 'sk-merlot-toast-domain') {
            gfx.circle(0, 0, 15).fill({ color: 0xfde047, alpha: 0.26 });
            gfx.circle(0, 0, 11.5).fill({ color: 0xa855f7, alpha: 0.92 }).stroke({ width: 2.2, color: 0xfef08a });
            gfx.circle(0, 0, 5.5).fill({ color: 0xffffff, alpha: 0.92 });
            gfx.moveTo(-18, 0).lineTo(-4, -7).lineTo(-4, 7).closePath().fill({ color: 0xe879f9, alpha: 0.65 });
          } else {
            this.drawThemedProjectile(gfx, p, projStyle);
          }
          view = gfx;
        }
        this.fxLayer.addChild(view);
        this.projectileViews.set(p.id, view);
        const muzzle = (this.operatorRigs.get(p.sourceInstanceId) ??
          this.enemyRigs.get(p.sourceInstanceId)?.rig)?.getProjectileMuzzle()
          ?? (this.deviceViews.get(p.sourceInstanceId)?.getChildByLabel('propArt') as BattlefieldPropView | undefined)?.getEmitter();
        if (muzzle) {
          const point = this.fxLayer.toLocal(muzzle);
          const start = this.tileToPixel(p.startX, p.startY);
          this.projectileMuzzleOffsets.set(p.id, { x: point.x - start.x, y: point.y - (start.y - 6) });
        }
      }
      const pos = this.tileToPixel(p.x, p.y);
      const offset = this.projectileMuzzleOffsets.get(p.id);
      const fade = offset ? Math.max(0, 1 - Math.hypot(p.x - p.startX, p.y - p.startY) / 0.75) : 0;
      view.position.set(pos.x + (offset?.x ?? 0) * fade, pos.y - 6 + (offset?.y ?? 0) * fade);
      const enemyEffect = view.children[0];
      if (enemyEffect instanceof EnemyEffectView) enemyEffect.advance(dt);
      if (p.sourceSkillId === 'sk-merlot-bubble-bomb') {
        view.rotation += dt * 16.8;
      } else if (projStyle === 'mint_snowflake' || projStyle === 'cream_puff') {
        view.rotation += 0.12;
      } else {
        view.rotation = Math.atan2(p.targetY - p.y, p.targetX - p.x);
      }
    }
  }

  private consumeBattleEvents(events: BattleEvent[]): void {
    for (const ev of events) {
      if (ev.type === 'hit') {
        this.resolveVisualHit(ev);
      } else if (ev.type === 'dodge') {
        const pos = this.tileToPixel(ev.x, ev.y);
        const txt = new Text({
          text: '闪避',
          style: {
            fontSize: 12,
            fontWeight: '800',
            fill: 0x38bdf8,
            stroke: { color: 0xffffff, width: 3 },
          },
        });
        txt.anchor.set(0.5);
        txt.position.set(pos.x, pos.y - 28);
        this.fxLayer.addChild(txt);
        this.popups.push({ text: txt, vx: 0, vy: -30, life: 0.65, maxLife: 0.65 });
      } else if (ev.type === 'status_immune') {
        const pos = this.tileToPixel(ev.x, ev.y);
        const txt = new Text({
          text: ev.label,
          style: {
            fontSize: 11,
            fontWeight: '800',
            fill: 0x64748b,
            stroke: { color: 0xffffff, width: 2.8 },
          },
        });
        txt.anchor.set(0.5);
        txt.position.set(pos.x, pos.y - 36);
        this.fxLayer.addChild(txt);
        this.popups.push({ text: txt, vx: 0, vy: -24, life: 0.75, maxLife: 0.75 });
      } else if (ev.type === 'displacement') {
        const pos = this.tileToPixel(ev.x, ev.y);
        const label = ev.distance <= 0.05 ? '重量免疫'
          : `${getDisplacementForceLabel(ev.force)}${ev.kind === 'push' ? '击退' : '牵引'}`;
        const txt = new Text({
          text: label,
          style: {
            fontSize: 12,
            fontWeight: '900',
            fill: ev.distance <= 0.05 ? 0x64748b : ev.kind === 'push' ? 0xea580c : 0x0d9488,
            stroke: { color: 0xffffff, width: 3 },
          },
        });
        txt.anchor.set(0.5);
        txt.position.set(pos.x, pos.y - 34);
        this.fxLayer.addChild(txt);
        this.popups.push({ text: txt, vx: 0, vy: -28, life: 0.65, maxLife: 0.65 });
      } else if (ev.type === 'pit_kill') {
        this.spawnDeathBurst(ev.x, ev.y, '#F59E0B');
        const pos = this.tileToPixel(ev.x, ev.y);
        const txt = new Text({
          text: '深渊击杀!',
          style: {
            fontSize: 14,
            fontWeight: '900',
            fill: 0xf43f5e,
            stroke: { color: 0xfffbeb, width: 3.5 },
          },
        });
        txt.anchor.set(0.5);
        txt.position.set(pos.x, pos.y - 24);
        this.fxLayer.addChild(txt);
        this.popups.push({ text: txt, vx: 0, vy: -34, life: 0.95, maxLife: 0.95 });
      } else if (ev.type === 'device_trigger') {
        if (ev.action === 'periodic' || ev.action === 'fire') continue;
        if (!this.battlefieldArt.props[ev.deviceType]) this.spawnDeathBurst(ev.x, ev.y, '#F43F5E');
        const pos = this.tileToPixel(ev.x, ev.y);
        const txt = new Text({
          text: ev.label,
          style: {
            fontSize: 14,
            fontWeight: '900',
            fill: ev.deviceType === 'candy_bomb' ? 0xf43f5e : 0x059669,
            stroke: { color: 0xfffbeb, width: 3.5 },
          },
        });
        txt.anchor.set(0.5);
        txt.position.set(pos.x, pos.y - 30);
        this.fxLayer.addChild(txt);
        this.popups.push({ text: txt, vx: 0, vy: -32, life: 0.9, maxLife: 0.9 });
      } else if (ev.type === 'crate_place' || ev.type === 'crate_remove') {
        const pos = this.tileToPixel(ev.x, ev.y);
        const placed = ev.type === 'crate_place';
        const txt = new Text({
          text: placed ? '放置路障' : '回收路障',
          style: {
            fontSize: 12,
            fontWeight: '800',
            fill: placed ? 0xd97706 : 0x64748b,
            stroke: { color: 0xffffff, width: 3 },
          },
        });
        txt.anchor.set(0.5);
        txt.position.set(pos.x, pos.y - 24);
        this.fxLayer.addChild(txt);
        this.popups.push({ text: txt, vx: 0, vy: -26, life: 0.65, maxLife: 0.65 });
      } else if (ev.type === 'cost_gain') {
        const pos = this.tileToPixel(ev.x, ev.y);
        const txt = new Text({
          text: `+${ev.amount} 费用`,
          style: {
            fontSize: 14,
            fontWeight: '800',
            fill: 0xd97706,
            stroke: { color: 0xffffff, width: 3 },
          },
        });
        txt.anchor.set(0.5);
        txt.position.set(pos.x, pos.y - 32);
        this.fxLayer.addChild(txt);
        this.popups.push({ text: txt, vx: 0, vy: -32, life: 0.9, maxLife: 0.9 });
      } else if (ev.type === 'skill_activate') {
        const pos = this.tileToPixel(ev.x, ev.y);
        const sourceOpId = this.operatorDefIdByInstance.get(ev.operatorInstanceId);
        const rigId = sourceOpId ? resolveOperatorDef(sourceOpId)?.visual.rigId : undefined;
        const skillFx = rigId ? getRigDef(rigId).skillFx : undefined;
        const pColor = hexToNum(skillFx?.primaryColor ?? ev.color);
        const sColor = hexToNum(skillFx?.secondaryColor ?? '#FFFFFF');
        for (let i = 0; i < 8; i++) {
          const ptGfx = new Graphics();
          ptGfx
            .circle(0, 0, i % 2 === 0 ? 4.2 : 3.0)
            .fill({ color: i % 2 === 0 ? pColor : sColor });
          ptGfx.position.set(pos.x, pos.y - 8);
          this.fxLayer.addChild(ptGfx);
          const angle = (Math.PI * 2 * i) / 8;
          this.particles.push({
            gfx: ptGfx,
            vx: Math.cos(angle) * 58,
            vy: Math.sin(angle) * 38 - 14,
            life: 0.45,
            maxLife: 0.45,
          });
        }
        const txt = new Text({
          text: ev.skillName,
          style: {
            fontSize: 13,
            fontWeight: '800',
            fill: hexToNum(ev.color),
            stroke: { color: 0xffffff, width: 3 },
          },
        });
        txt.anchor.set(0.5);
        txt.position.set(pos.x, pos.y - 42);
        this.fxLayer.addChild(txt);
        this.popups.push({ text: txt, vx: 0, vy: -22, life: 1.0, maxLife: 1.0 });
      } else if (ev.type === 'enemy_skill') {
        const color = hexToNum(ev.color);
        const radiusPx = Math.max(18, ev.radius * TILE_SIZE);
        const points = ev.points.length ? ev.points : [{ x: ev.x, y: ev.y }];
        if (ev.phase === 'windup') {
          // 前摇：外圈定死最终作用范围，内圈涨满即命中。
          for (const pt of points) {
            const p = this.tileToPixel(pt.x, pt.y);
            this.addTelegraphRing(p.x, p.y, radiusPx, color, ev.duration, 1.16, 1, 0.34, 0.72, 'outline');
            this.addTelegraphRing(p.x, p.y, radiusPx, color, ev.duration, 0.06, 1, 0.1, 0.4, 'fill');
          }
          const origin = this.tileToPixel(ev.x, ev.y);
          const txt = new Text({
            text: ev.skillName,
            style: {
              fontSize: 13,
              fontWeight: '900',
              fill: color,
              stroke: { color: 0xfffbeb, width: 3.2 },
            },
          });
          txt.anchor.set(0.5);
          txt.position.set(origin.x, origin.y - 46);
          this.fxLayer.addChild(txt);
          this.popups.push({ text: txt, vx: 0, vy: -8, life: Math.max(0.35, ev.duration), maxLife: Math.max(0.35, ev.duration) });
        } else {
          // 生效：每个落点炸开一圈，再把范围涂成实色闪一下。
          for (const pt of points) {
            const p = this.tileToPixel(pt.x, pt.y);
            this.addTelegraphRing(p.x, p.y, radiusPx, color, 0.24, 1, 1.12, 0.85, 0.1, 'outline');
            for (let i = 0; i < 5; i++) {
              const shard = new Graphics();
              shard.circle(0, 0, 2.6).fill({ color, alpha: 0.9 });
              shard.position.set(p.x, p.y);
              this.fxLayer.addChild(shard);
              const angle = (Math.PI * 2 * i) / 5 + Math.random() * 0.5;
              this.particles.push({
                gfx: shard,
                vx: Math.cos(angle) * 74,
                vy: Math.sin(angle) * 46 - 16,
                life: 0.36,
                maxLife: 0.36,
              });
            }
          }
          if (ev.kind === 'selfBuff') {
            const origin = this.tileToPixel(ev.x, ev.y);
            this.addTelegraphRing(origin.x, origin.y, 34, color, 0.34, 0.3, 1.5, 0.9, 0.05, 'outline');
            const txt = new Text({
              text: ev.skillName,
              style: { fontSize: 12, fontWeight: '900', fill: color, stroke: { color: 0xfffbeb, width: 3 } },
            });
            txt.anchor.set(0.5);
            txt.position.set(origin.x, origin.y - 44);
            this.fxLayer.addChild(txt);
            this.popups.push({ text: txt, vx: 0, vy: -26, life: 0.9, maxLife: 0.9 });
          }
        }
      } else if (ev.type === 'enemy_aura') {
        const color = hexToNum(ev.color);
        const radiusPx = Math.max(24, ev.radius * TILE_SIZE);
        const pos = this.tileToPixel(ev.x, ev.y);
        if (ev.phase === 'collapse') {
          // 护盾被打穿：冷雾向外炸散，明确告诉玩家「窗口来了」。
          this.addTelegraphRing(pos.x, pos.y, radiusPx, color, 0.5, 0.35, 1.25, 0.95, 0.05, 'fill');
          this.addTelegraphRing(pos.x, pos.y, radiusPx, color, 0.5, 1, 1.05, 0.9, 0.05, 'outline');
          const txt = new Text({
            text: `${ev.label} 崩解`,
            style: { fontSize: 14, fontWeight: '900', fill: 0x0ea5e9, stroke: { color: 0xfffbeb, width: 3.6 } },
          });
          txt.anchor.set(0.5);
          txt.position.set(pos.x, pos.y - 52);
          this.fxLayer.addChild(txt);
          this.popups.push({ text: txt, vx: 0, vy: -30, life: 1.1, maxLife: 1.1 });
        } else {
          this.addTelegraphRing(pos.x, pos.y, radiusPx, color, 0.55, 1.3, 1, 0.05, 0.6, 'outline');
        }
      } else if (ev.type === 'elemental_burst') {
        if (!ev.resisted) {
          const pos = this.tileToPixel(ev.x, ev.y);
          const color = hexToNum(ev.color);
          const animation = ev.element === 'frost' ? this.statusEffects['frost-burst'] : undefined;
          if (animation) {
            const operator = this.operatorViews.get(ev.targetId);
            const actor = operator ?? this.enemyViews.get(ev.targetId);
            const footY = actor?.getChildByLabel('statusEffects')?.y ?? 17;
            const burst = new FrostBurstView(animation, this.statusEffectTime);
            burst.position.set(pos.x, (operator?.y ?? pos.y) + footY);
            this.fxLayer.addChild(burst);
            this.frostBursts.add(burst);
          } else {
            this.addTelegraphRing(pos.x, pos.y, 44, color, 0.42, 0.25, 1.35, 0.92, 0.05, 'outline');
            for (let i = 0; i < 6; i++) {
              const shard = new Graphics();
              shard.poly([0, -4, 3, 0, 0, 4, -3, 0]).fill({ color: 0xe0f2fe, alpha: 0.95 }).stroke({ width: 1, color });
              shard.position.set(pos.x, pos.y - 8);
              this.fxLayer.addChild(shard);
              const angle = (Math.PI * 2 * i) / 6 + Math.random() * 0.3;
              this.particles.push({
                gfx: shard,
                vx: Math.cos(angle) * 68,
                vy: Math.sin(angle) * 44 - 18,
                life: 0.42,
                maxLife: 0.42,
              });
            }
          }
          const txt = new Text({
            text: `${ev.label}!`,
            style: { fontSize: 14, fontWeight: '900', fill: color, stroke: { color: 0xffffff, width: 3.4 } },
          });
          txt.anchor.set(0.5);
          txt.position.set(pos.x, pos.y - 46);
          this.fxLayer.addChild(txt);
          this.popups.push({ text: txt, vx: 0, vy: -28, life: 0.95, maxLife: 0.95 });
        }
      } else if (ev.type === 'enemy_die') {
        const effect = ev.enemyDefId && getEnemyEffects(ev.enemyDefId)?.defeat;
        if (effect && this.enemyAssets.effects[effect]) {
          const pos = this.tileToPixel(ev.x, ev.y);
          this.addEnemyEffect(effect, pos.x, pos.y + 9, 82);
        } else {
          this.spawnDeathBurst(ev.x, ev.y, ev.color);
        }
      }
    }
  }

  private resolveVisualHit(ev: Extract<BattleEvent, { type: 'hit' }>): void {
    if (ev.targetId) {
      this.impactFlashTimers.set(ev.targetId, 0.14);
    }

    const pos = this.tileToPixel(ev.x, ev.y);
    const effect = ev.sourceEnemyDefId && getEnemyEffects(ev.sourceEnemyDefId)?.impact;
    if (effect) this.addEnemyEffect(effect, pos.x, pos.y - 7, 52);
    const isHeal = ev.damageType === 'heal';
    const isArts = ev.damageType === 'arts';
    const isTrue = ev.damageType === 'true';
    const fullyShielded = Boolean(ev.shieldAbsorbed && ev.shieldAbsorbed >= ev.amount);
    const impactColor = isHeal
      ? 0xfb7185
      : fullyShielded
        ? 0x38bdf8
        : isTrue
          ? 0xfef08a
          : isArts
            ? 0x8b5cf6
            : 0xf59e0b;
    for (let i = 0; i < 3; i++) {
      const spark = new Graphics();
      spark.circle(0, 0, isArts || isTrue ? 3.4 : 2.5).fill({ color: impactColor, alpha: 0.85 });
      spark.position.set(pos.x, pos.y - 6);
      this.fxLayer.addChild(spark);
      const angle = (Math.PI * 2 * i) / 3 + Math.random() * 0.6;
      this.particles.push({
        gfx: spark,
        vx: Math.cos(angle) * (isHeal ? 22 : 42),
        vy: Math.sin(angle) * (isHeal ? 16 : 30) - (isHeal ? 26 : 10),
        life: 0.28,
        maxLife: 0.28,
      });
    }
    const prefix = isHeal ? '+' : '-';
    const shieldSuffix = fullyShielded ? ' 盾' : '';
    const baseText = `${prefix}${ev.amount}${shieldSuffix}`;
    const labelText = ev.isCrit ? `★${baseText}` : baseText;
    const textFill = isHeal
      ? 0x059669
      : fullyShielded
        ? 0x0284c7
        : isTrue
          ? 0xffffff
          : isArts
            ? 0x7c3aed
            : 0xe11d48;
    const strokeColor = isTrue ? 0x92400e : 0xffffff;
    const txt = new Text({
      text: labelText,
      style: {
        fontSize: ev.isCrit ? 16 : 13,
        fontWeight: '900',
        fill: textFill,
        stroke: { color: strokeColor, width: ev.isCrit ? 3.5 : 3 },
      },
    });
    txt.anchor.set(0.5);
    txt.position.set(pos.x + (Math.random() - 0.5) * 14, pos.y - 26);
    this.fxLayer.addChild(txt);
    this.popups.push({
      text: txt,
      vx: (Math.random() - 0.5) * 18,
      vy: ev.isCrit ? -44 : -36,
      life: ev.isCrit ? 0.78 : 0.65,
      maxLife: ev.isCrit ? 0.78 : 0.65,
    });
  }

  private addTelegraphRing(
    x: number,
    y: number,
    radiusPx: number,
    color: number,
    duration: number,
    fromScale: number,
    toScale: number,
    fromAlpha: number,
    toAlpha: number,
    mode: 'outline' | 'fill',
  ): void {
    const gfx = new Graphics();
    if (mode === 'fill') gfx.circle(0, 0, radiusPx).fill({ color });
    else gfx.circle(0, 0, radiusPx).stroke({ width: 2.6, color });
    gfx.position.set(x, y);
    gfx.scale.set(fromScale);
    gfx.alpha = fromAlpha;
    this.fxLayer.addChild(gfx);
    this.telegraphs.push({
      gfx,
      life: Math.max(0.05, duration),
      maxLife: Math.max(0.05, duration),
      fromScale,
      toScale,
      fromAlpha,
      toAlpha,
    });
  }

  private addEnemyEffect(id: EnemyEffectId, x: number, y: number, width: number, layer = this.fxLayer): void {
    const texture = this.enemyAssets.effects[id];
    if (!texture) return;
    const effect = new EnemyEffectView(texture, id, width);
    effect.position.set(x, y);
    layer.addChild(effect);
    this.enemyEffects.add(effect);
  }

  private spawnDeathBurst(x: number, y: number, colorHex: string): void {
    const pos = this.tileToPixel(x, y);
    const color = hexToNum(colorHex);
    for (let i = 0; i < 6; i++) {
      const g = new Graphics();
      g.circle(0, 0, 3.5).fill({ color });
      g.position.set(pos.x, pos.y);
      this.fxLayer.addChild(g);
      const angle = (Math.PI * 2 * i) / 6 + Math.random() * 0.4;
      const speed = 35 + Math.random() * 45;
      this.particles.push({
        gfx: g,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 15,
        life: 0.4,
        maxLife: 0.4,
      });
    }
  }

  private updateFx(dt: number): void {
    // Popups
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life -= dt;
      if (pop.life <= 0) {
        this.fxLayer.removeChild(pop.text);
        pop.text.destroy();
        this.popups.splice(i, 1);
      } else {
        pop.text.x += pop.vx * dt;
        pop.text.y += pop.vy * dt;
        const progress = 1 - pop.life / pop.maxLife;
        const popScale = progress < 0.25 ? 0.9 + (progress / 0.25) * 0.28 : 1.18 - (progress - 0.25) * 0.24;
        pop.text.scale.set(Math.max(0.85, popScale));
        pop.text.alpha = Math.min(1, pop.life / (pop.maxLife * 0.45));
      }
    }

    // Candy particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.fxLayer.removeChild(pt.gfx);
        pt.gfx.destroy();
        this.particles.splice(i, 1);
      } else {
        pt.gfx.x += pt.vx * dt;
        pt.gfx.y += pt.vy * dt;
        pt.gfx.alpha = pt.life / pt.maxLife;
      }
    }

    // 敌方技能预警圈
    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      const ring = this.telegraphs[i];
      ring.life -= dt;
      if (ring.life <= 0) {
        this.fxLayer.removeChild(ring.gfx);
        ring.gfx.destroy();
        this.telegraphs.splice(i, 1);
      } else {
        const progress = 1 - ring.life / ring.maxLife;
        ring.gfx.scale.set(ring.fromScale + (ring.toScale - ring.fromScale) * progress);
        ring.gfx.alpha = ring.fromAlpha + (ring.toAlpha - ring.fromAlpha) * progress;
      }
    }
  }
}
