import { Application, Container, Graphics, Text } from 'pixi.js';
import { assetLifecycleManager, type AssetScope } from '../assets/AssetLifecycleManager';
import { preloadBattleRigs } from '../assets/characterAssets';
import { canDeployOnTile, getOperatorAttackTiles } from '../core/gridUtils';
import type { BattleEvent, BattleSnapshot, EnemyInstance, OperatorInstance } from '../core/types';
import { OPERATOR_MAP } from '../data/operators';
import type { DamageType, Direction, GridPos, StageDef } from '../data/types';
import type { LoadedRigBundle } from './rig/croissantCutoutAssets';
import { CROISSANT_RIG_DEF } from './rig/croissantRigData';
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

interface ActiveProjectile {
  gfx: Graphics;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  progress: number;
  duration: number;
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
  private highlightLayer = new Container();
  private entityLayer = new Container();
  private fxLayer = new Container();
  private overlayLayer = new Container();

  private routeGraphics = new Graphics();
  private highlightGraphics = new Graphics();
  private previewGraphics = new Graphics();

  private operatorViews = new Map<string, Container>();
  private operatorRigs = new Map<string, DessertRigPlayer>();
  private previewRig: DessertRigPlayer | null = null;
  private prevOpTimers = new Map<string, { attack: number; hit: number }>();
  private retreatingRigs: { rig: DessertRigPlayer; done: boolean }[] = [];
  private squadIds: string[];
  private assetScope: AssetScope;
  private rigBundles: Record<string, LoadedRigBundle> = {};
  private skillTriggeredThisFrame = new Set<string>();
  private enemyViews = new Map<string, Container>();
  private dyingEnemyViews = new Map<string, { view: Container; maxLife: number }>();
  private visualHpHold = new Map<string, number>();
  private pendingImpactCount = new Map<string, number>();
  private impactFlashTimers = new Map<string, number>();
  private delayedHits: { timer: number; ev: Extract<BattleEvent, { type: 'hit' }> }[] = [];
  private deferredDeaths = new Map<string, { x: number; y: number; color: string }>();
  private onHitImpactCallback: ((damageType: DamageType) => void) | null = null;
  private projectiles: ActiveProjectile[] = [];
  private popups: FloatingPopup[] = [];
  private particles: CandyParticle[] = [];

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

  public async mount(containerEl: HTMLElement): Promise<void> {
    const { width, height } = this.getLogicalSize();
    const [, rigBundles] = await Promise.all([
      this.app.init({
        width,
        height,
        backgroundAlpha: 0,
        antialias: true,
        resolution: Math.min(window.devicePixelRatio || 1, 2),
        autoDensity: true,
      }),
      preloadBattleRigs(this.assetScope, this.squadIds),
    ]);

    if (this.destroyed) {
      this.assetScope.dispose();
      this.app.destroy(true);
      return;
    }

    this.rigBundles = rigBundles;

    if (this.rigBundles.croissant) {
      this.previewRig = new DessertRigPlayer(CROISSANT_RIG_DEF, this.rigBundles.croissant.parts);
      this.previewRig.setExpressionHeadTextures(this.rigBundles.croissant.expressionHeads);
      this.previewRig.setScale(0.5);
      this.previewRig.view.alpha = 0.78;
      this.previewRig.view.visible = false;
      this.overlayLayer.addChild(this.previewRig.view);
    }

    const canvas = this.app.canvas;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    containerEl.appendChild(canvas);

    this.rootContainer.addChild(
      this.mapLayer,
      this.routeLayer,
      this.highlightLayer,
      this.entityLayer,
      this.fxLayer,
      this.overlayLayer,
    );
    this.app.stage.addChild(this.rootContainer);

    this.routeLayer.addChild(this.routeGraphics);
    this.highlightLayer.addChild(this.highlightGraphics);
    this.overlayLayer.addChild(this.previewGraphics);

    this.drawStaticBoard();
    this.initialized = true;
  }

  public destroy(): void {
    this.destroyed = true;
    for (const rig of this.operatorRigs.values()) {
      rig.destroy();
    }
    for (const item of this.retreatingRigs) {
      item.rig.destroy();
    }
    for (const dying of this.dyingEnemyViews.values()) {
      dying.view.destroy({ children: true });
    }
    this.previewRig?.destroy();
    this.previewRig = null;
    this.operatorRigs.clear();
    this.prevOpTimers.clear();
    this.retreatingRigs = [];
    this.dyingEnemyViews.clear();
    this.visualHpHold.clear();
    this.pendingImpactCount.clear();
    this.impactFlashTimers.clear();
    this.delayedHits = [];
    this.deferredDeaths.clear();

    if (this.initialized) {
      this.app.destroy(true, { children: true });
    }
    this.rigBundles = {};
    this.assetScope.dispose();
    this.operatorViews.clear();
    this.enemyViews.clear();
    this.projectiles = [];
    this.popups = [];
    this.particles = [];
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

  private drawStaticBoard(): void {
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
            .fill({ color: 0xead7c3 })
            .stroke({ width: 2, color: 0xd6bfa8 });
          // Tiny cocoa sprinkles
          g.circle(px + 18, py + 18, 3).fill({ color: 0xd5b89e });
          g.circle(px + size - 18, py + size - 18, 3).fill({ color: 0xd5b89e });
        } else if (tile === 'ground') {
          // Cream puff road tile
          g.roundRect(px, py + 4, size, size - 2, 14).fill({ color: 0xe3c7a7 });
          g.roundRect(px, py, size, size - 4, 14)
            .fill({ color: 0xfffaf2 })
            .stroke({ width: 2.5, color: 0xe6cdb2 });
          g.circle(px + size / 2, py + size / 2 - 2, 4).fill({ color: 0xf3e1cc });
        } else if (tile === 'high') {
          // Crispy waffle biscuit high ground (visually elevated)
          g.roundRect(px, py + 3, size, size - 1, 14).fill({ color: 0xc2834f });
          g.roundRect(px, py - 5, size, size - 3, 14)
            .fill({ color: 0xf9dfb8 })
            .stroke({ width: 2.5, color: 0xd49661 });
          // Waffle grid accent
          g.roundRect(px + 10, py + 5, size - 20, size - 24, 8).stroke({
            width: 1.5,
            color: 0xe8bc87,
            alpha: 0.75,
          });
        } else if (tile === 'spawn') {
          // Strawberry jam spawn portal
          g.roundRect(px, py, size, size, 16)
            .fill({ color: 0xffe4ea })
            .stroke({ width: 3, color: 0xfb7185 });
          g.circle(px + size / 2, py + size / 2, 18)
            .fill({ color: 0xfb7185, alpha: 0.28 })
            .stroke({ width: 2.5, color: 0xf43f5e });
          g.circle(px + size / 2, py + size / 2, 8).fill({ color: 0xf43f5e });
        } else if (tile === 'goal') {
          // Blueberry macaron defense gate
          g.roundRect(px, py, size, size, 16)
            .fill({ color: 0xe0f2fe })
            .stroke({ width: 3, color: 0x38bdf8 });
          g.circle(px + size / 2, py + size / 2, 19)
            .fill({ color: 0x60a5fa, alpha: 0.25 })
            .stroke({ width: 2.5, color: 0x2563eb });
          g.circle(px + size / 2, py + size / 2, 9).fill({ color: 0x3b82f6 });
        }
      }
    }

    this.mapLayer.addChild(g);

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
      onHitImpact?: (damageType: DamageType) => void;
    },
  ): void {
    if (!this.initialized || this.destroyed) return;
    if (options?.onHitImpact) {
      this.onHitImpactCallback = options.onHitImpact;
    }
    const simDt = snapshot.isPaused
      ? 0
      : dt * (snapshot.isPreviewSlowMo ? 0.2 : snapshot.timeScale);
    this.pulseTime += dt;

    this.skillTriggeredThisFrame.clear();
    for (const ev of events) {
      if (ev.type === 'skill_activate') {
        this.skillTriggeredThisFrame.add(ev.operatorInstanceId);
        const rig = this.operatorRigs.get(ev.operatorInstanceId);
        const clipId = ev.skillId === 'sk-caramel-charge' ? 'skill_charge' : 'skill';
        rig?.play(clipId, { forceRestart: true });
      }
    }

    this.drawRoutes();
    this.drawHighlights(snapshot, selectedOperatorId, deployPreview, Boolean(options?.showEnemyRanges));
    this.syncOperators(snapshot.operators, snapshot.enemies, selectedOperatorId);
    this.consumeBattleEvents(events);
    this.syncEnemies(snapshot.enemies);
    this.drawDeployPreview(deployPreview);

    // Tick delayed hits & impact flash timers at simulation pace
    for (let i = this.delayedHits.length - 1; i >= 0; i--) {
      const dh = this.delayedHits[i];
      dh.timer -= simDt;
      if (dh.timer <= 0) {
        this.delayedHits.splice(i, 1);
        this.resolveVisualHit(dh.ev, true);
      }
    }
    for (const [id, t] of this.impactFlashTimers.entries()) {
      const nt = t - simDt;
      if (nt <= 0) this.impactFlashTimers.delete(id);
      else this.impactFlashTimers.set(id, nt);
    }
    for (const [id, dying] of this.dyingEnemyViews.entries()) {
      dying.maxLife -= dt;
      if (dying.maxLife <= 0) {
        this.entityLayer.removeChild(dying.view);
        dying.view.destroy({ children: true });
        this.dyingEnemyViews.delete(id);
      }
    }

    this.updateFx(dt, simDt);

    if (this.previewRig?.view.visible) {
      this.previewRig.update(dt);
    }
    for (const rig of this.operatorRigs.values()) {
      rig.update(simDt);
    }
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

  private drawRoutes(): void {
    const g = this.routeGraphics;
    g.clear();

    for (const route of this.stageDef.routes) {
      const color = route.isAirRoute ? 0x38bdf8 : 0xfb7185;
      const alpha = route.isAirRoute ? 0.42 : 0.34;
      const wps = route.waypoints;
      for (let i = 0; i < wps.length - 1; i++) {
        const a = this.tileToPixel(wps[i].x, wps[i].y);
        const b = this.tileToPixel(wps[i + 1].x, wps[i + 1].y);
        const dist = Math.hypot(b.x - a.x, b.y - a.y);
        const step = 18;
        const offset = (this.pulseTime * 28) % step;

        for (let d = offset; d < dist; d += step) {
          const t = d / dist;
          const px = a.x + (b.x - a.x) * t;
          const py = a.y + (b.y - a.y) * t - (route.isAirRoute ? 10 : 0);
          g.circle(px, py, 2.8).fill({ color, alpha });
        }
      }
    }
  }

  private drawHighlights(
    snapshot: BattleSnapshot,
    selectedOperatorId: string | null,
    deployPreview: DeployPreviewState | null,
    showEnemyRanges: boolean,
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
        const ringColor = enemy.def.damageType === 'arts' ? 0x8b5cf6 : 0x0ea5e9;
        g.circle(pos.x, pos.y, radiusPx)
          .fill({ color: ringColor, alpha: 0.07 })
          .stroke({ width: 1.8, color: ringColor, alpha: 0.45 });
      }
    }

    // 1. Highlight deployable tiles when dragging an operator card
    if (deployPreview) {
      const opDef = OPERATOR_MAP[deployPreview.operatorId];
      if (opDef) {
        for (let y = 0; y < this.stageDef.rows; y++) {
          for (let x = 0; x < this.stageDef.cols; x++) {
            const tile = this.stageDef.tiles[y][x];
            const occupied = snapshot.operators.some((o) => o.gridX === x && o.gridY === y);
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
          const occupied = snapshot.operators.some(
            (o) => o.gridX === anchor.x && o.gridY === anchor.y,
          );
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
        const rangeTiles = getOperatorAttackTiles(
          selectedOp.gridX,
          selectedOp.gridY,
          selectedOp.def.range,
          selectedOp.direction,
          this.stageDef.cols,
          this.stageDef.rows,
        );
        for (const rt of rangeTiles) {
          const tType = this.stageDef.tiles[rt.y][rt.x];
          const px = BOARD_PAD_X + rt.x * TILE_SIZE + 6;
          const py = BOARD_PAD_Y + rt.y * TILE_SIZE + (tType === 'high' ? -2 : 3);
          g.roundRect(px, py, TILE_SIZE - 12, TILE_SIZE - 12, 10)
            .fill({ color: 0xfef08a, alpha: 0.32 })
            .stroke({ width: 2, color: 0xf59e0b, alpha: 0.65 });
        }
      }
    }
  }

  private drawDeployPreview(deployPreview: DeployPreviewState | null): void {
    const g = this.previewGraphics;
    g.clear();
    if (this.previewRig) {
      this.previewRig.view.visible = false;
    }
    if (!deployPreview) return;

    const opDef = OPERATOR_MAP[deployPreview.operatorId];
    if (!opDef) return;

    const target = deployPreview.lockedTile ?? deployPreview.hoverTile;
    if (!target) return;

    const tileType = this.stageDef.tiles[target.y][target.x];
    if (!canDeployOnTile(opDef.deployType, tileType)) return;

    const center = this.tileToPixel(target.x, target.y);
    const yOffset = tileType === 'high' ? -7 : 0;

    // Show actual skeletal rig ghost preview if available, else fallback ghost circle
    if (opDef.visual.rigId && this.rigBundles[opDef.visual.rigId] && this.previewRig) {
      this.previewRig.view.visible = true;
      this.previewRig.view.position.set(center.x, center.y + yOffset + 21);
      this.previewRig.setFacing(deployPreview.direction === 'LEFT' ? 'left' : 'right');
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
        this.entityLayer.removeChild(view);
        view.destroy({ children: true });
        this.operatorViews.delete(id);
      }
    }

    for (const op of operators) {
      let view = this.operatorViews.get(op.instanceId);
      if (!view) {
        view = this.createOperatorView(op);
        this.operatorViews.set(op.instanceId, view);
        this.entityLayer.addChild(view);
      }
      this.updateOperatorView(view, op, enemyMap, op.instanceId === selectedId);
    }
  }

  private createOperatorView(op: OperatorInstance): Container {
    const root = new Container();
    const body = new Container();
    body.label = 'body';

    const rigBundle = op.def.visual.rigId ? this.rigBundles[op.def.visual.rigId] : undefined;
    if (rigBundle) {
      const rig = new DessertRigPlayer(CROISSANT_RIG_DEF, rigBundle.parts);
      rig.setExpressionHeadTextures(rigBundle.expressionHeads);
      rig.setScale(0.5);
      rig.view.position.set(0, 21);
      rig.setFacing(op.direction === 'LEFT' ? 'left' : 'right');
      body.addChild(rig.view);
      this.operatorRigs.set(op.instanceId, rig);
      this.prevOpTimers.set(op.instanceId, {
        attack: op.attackAnimTimer,
        hit: op.hitFlashTimer,
      });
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
    dirGfx.poly([
      { x: 24, y: -5 },
      { x: 32, y: 0 },
      { x: 24, y: 5 },
    ])
      .fill({ color: 0xf59e0b })
      .stroke({ width: 1.8, color: 0x5c3d2e });
    body.addChild(dirGfx);

    // Bars (HP + SP) & selection ring (always rendered above body)
    const hudGfx = new Graphics();
    hudGfx.label = 'hud';

    root.addChild(body, hudGfx);
    return root;
  }

  private updateOperatorView(
    view: Container,
    op: OperatorInstance,
    enemyMap: Map<string, EnemyInstance>,
    isSelected: boolean,
  ): void {
    const tileType = this.stageDef.tiles[op.gridY][op.gridX];
    const center = this.tileToPixel(op.gridX, op.gridY);
    const yOffset = tileType === 'high' ? -7 : 0;
    view.position.set(center.x, center.y + yOffset);

    const body = view.getChildByLabel('body') as Container;
    const dirArrow = body.getChildByLabel('dirArrow') as Graphics;
    const hud = view.getChildByLabel('hud') as Graphics;
    const rig = this.operatorRigs.get(op.instanceId);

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
      const engagedX = blockedEnemy
        ? blockedEnemy.x
        : op.attackAnimTimer > 0 && op.lastTargetX != null
          ? op.lastTargetX
          : null;
      if (engagedX !== null) {
        if (engagedX < op.gridX - 0.08) {
          visualFacing = 'left';
        } else if (engagedX > op.gridX + 0.08) {
          visualFacing = 'right';
        }
      }
      rig.setFacing(visualFacing);
      rig.setAspd(op.computedStats.aspd.final);

      const prev = this.prevOpTimers.get(op.instanceId) ?? { attack: 0, hit: 0 };
      const currentClip = rig.getCurrentClipId();

      if (
        !this.skillTriggeredThisFrame.has(op.instanceId) &&
        op.attackAnimTimer > prev.attack &&
        currentClip !== 'skill' &&
        currentClip !== 'skill_charge'
      ) {
        rig.play('attack', { forceRestart: true });
      }
      if (op.hitFlashTimer > prev.hit) {
        rig.triggerHitFlash();
        if (rig.getCurrentClipId() === 'idle') {
          rig.play('hit', { forceRestart: true });
        }
      }
      this.prevOpTimers.set(op.instanceId, {
        attack: op.attackAnimTimer,
        hit: op.hitFlashTimer,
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
      body.tint = 0xffffff;
      body.alpha = 1;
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
      body.tint = op.hitFlashTimer > 0 ? 0xff8fa3 : 0xffffff;
      body.alpha = 1;
    }

    // Draw HP bar, primary SP bar, buff rings, block dots, selection highlight
    const barYOffset = rig ? -13 : 0;
    hud.clear();
    if (isSelected) {
      hud.circle(0, 2, 28).stroke({ width: 3, color: 0xf59e0b, alpha: 0.9 });
    }

    if (op.buffs.length > 0) {
      const topBuff = op.buffs[0];
      hud.ellipse(0, 19, 24, 9).stroke({
        width: 2.5,
        color: hexToNum(topBuff.color),
        alpha: 0.85,
      });
    }

    const activeSkill = op.skills.find((s) => s.isActive);
    if (activeSkill) {
      hud.circle(0, 2, 26).stroke({
        width: 2.5,
        color: hexToNum(activeSkill.def.accentColor),
        alpha: 0.75 + Math.sin(this.pulseTime * 8) * 0.25,
      });
    }

    // HP Bar (respects visualHpHold so bar drops only when delayed sword/projectile hits)
    const heldHp = this.visualHpHold.get(op.instanceId) ?? 0;
    const shownOpHp = Math.max(0, Math.min(op.maxHp, op.hp + heldHp));
    const hpRatio = Math.max(0, shownOpHp / op.maxHp);
    hud.roundRect(-21, -39 + barYOffset, 42, 6, 3).fill({ color: 0x4a3728, alpha: 0.88 });
    hud.roundRect(-20, -38 + barYOffset, 40 * hpRatio, 4, 2).fill({ color: 0x34d399 });

    // Primary SP Bar (first skill slot preview) + Ready Sparkle indicator if any skill is ready
    if (op.skills.length > 0) {
      const sk = op.skills[0];
      const spRatio = sk.isActive
        ? Math.max(0, sk.activeRemaining / Math.max(1, sk.def.duration))
        : Math.min(1, sk.sp / sk.def.maxSp);
      const spColor = sk.isActive
        ? 0xfb7185
        : sk.sp >= sk.def.maxSp
          ? 0xfacc15
          : 0x60a5fa;
      hud.roundRect(-21, -32 + barYOffset, 42, 4.5, 2).fill({ color: 0x4a3728, alpha: 0.8 });
      hud.roundRect(-20, -31.2 + barYOffset, 40 * spRatio, 3, 1.5).fill({ color: spColor });
    }

    const hasReadySkill = op.skills.some((s) => !s.isActive && s.sp >= s.def.maxSp);
    if (hasReadySkill) {
      const bobY = -48 + barYOffset + Math.sin(this.pulseTime * 7) * 2.5;
      hud.poly([
        { x: 0, y: bobY - 6 },
        { x: 5, y: bobY },
        { x: 0, y: bobY + 6 },
        { x: -5, y: bobY },
      ])
        .fill({ color: 0xfde047 })
        .stroke({ width: 1.8, color: 0xb45309 });
    }

    // Block pips at bottom (driven dynamically by StatPipeline blockCount)
    const blockCap = op.computedStats.blockCount.final;
    if (blockCap > 0) {
      for (let i = 0; i < blockCap; i++) {
        const occupied = i < op.blockedEnemyIds.length;
        const bx = (i - (blockCap - 1) / 2) * 10;
        hud.circle(bx, 26, 3.5)
          .fill({ color: occupied ? 0xfb7185 : 0xfff8ec })
          .stroke({ width: 1.5, color: 0x5c3d2e });
      }
    }
  }

  private syncEnemies(enemies: EnemyInstance[]): void {
    const aliveIds = new Set(enemies.map((e) => e.instanceId));

    for (const [id, view] of this.enemyViews.entries()) {
      if (!aliveIds.has(id)) {
        this.enemyViews.delete(id);
        if ((this.pendingImpactCount.get(id) ?? 0) > 0) {
          this.dyingEnemyViews.set(id, { view, maxLife: 0.55 });
        } else {
          this.entityLayer.removeChild(view);
          view.destroy({ children: true });
        }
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
    }
  }

  private createEnemyView(enemy: EnemyInstance): Container {
    const root = new Container();
    const body = new Container();
    body.label = 'body';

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

    root.addChild(body, hud);
    return root;
  }

  private updateEnemyView(view: Container, enemy: EnemyInstance): void {
    const pos = this.tileToPixel(enemy.x, enemy.y);
    view.position.set(pos.x, pos.y);

    const body = view.getChildByLabel('body') as Container;
    const hud = view.getChildByLabel('hud') as Graphics;

    const hoverY = enemy.def.isFlying ? -18 + Math.sin(this.pulseTime * 5 + enemy.x) * 4 : 0;
    body.y = hoverY;

    const dirSign = enemy.facingLeft ? -1 : 1;
    let scaleX = dirSign;
    let scaleY = 1;
    if (enemy.attackAnimTimer > 0) {
      const t = enemy.attackAnimTimer / 0.18;
      scaleX = dirSign * (1 + t * 0.18);
      scaleY = 1 - t * 0.15;
    }
    const hasPendingHit = (this.pendingImpactCount.get(enemy.instanceId) ?? 0) > 0;
    const impactFlash = (this.impactFlashTimers.get(enemy.instanceId) ?? 0) > 0;
    body.scale.set(scaleX, scaleY);
    body.tint = impactFlash || (!hasPendingHit && enemy.hitFlashTimer > 0) ? 0xffc2d1 : 0xffffff;
    body.alpha = 1;

    hud.clear();
    if (enemy.buffs.length > 0) {
      const topBuff = enemy.buffs[0];
      hud.ellipse(0, enemy.def.isFlying ? 18 : 17, 20, 7.5).stroke({
        width: 2.2,
        color: hexToNum(topBuff.color),
        alpha: 0.85,
      });
    }
    const heldHp = this.visualHpHold.get(enemy.instanceId) ?? 0;
    const shownHp = Math.max(0, Math.min(enemy.maxHp, enemy.hp + heldHp));
    const hpRatio = Math.max(0, shownHp / enemy.maxHp);
    const barY = hoverY - 33;
    hud.roundRect(-17, barY, 34, 5, 2.5).fill({ color: 0x402218, alpha: 0.85 });
    hud.roundRect(-16, barY + 0.8, 32 * hpRatio, 3.4, 2).fill({ color: 0xf43f5e });
  }

  private consumeBattleEvents(events: BattleEvent[]): void {
    for (const ev of events) {
      if (ev.type === 'projectile') {
        const from = this.tileToPixel(ev.fromX, ev.fromY);
        const to = this.tileToPixel(ev.toX, ev.toY);
        const gfx = new Graphics();
        gfx.circle(0, 0, ev.damageType === 'heal' ? 5.5 : 5)
          .fill({ color: hexToNum(ev.color) })
          .stroke({ width: 1.5, color: 0xffffff });
        gfx.position.set(from.x, from.y - 6);
        this.fxLayer.addChild(gfx);

        this.projectiles.push({
          gfx,
          fromX: from.x,
          fromY: from.y - 6,
          toX: to.x,
          toY: to.y - 6,
          progress: 0,
          duration: 0.14,
        });
      } else if (ev.type === 'hit') {
        const targetId = ev.targetId;
        const delta = ev.damageType === 'heal' ? -ev.amount : ev.amount;

        if (ev.viaProjectile) {
          if (targetId) {
            this.visualHpHold.set(targetId, (this.visualHpHold.get(targetId) ?? 0) + delta);
            this.pendingImpactCount.set(targetId, (this.pendingImpactCount.get(targetId) ?? 0) + 1);
          }
          this.delayedHits.push({ timer: 0.14, ev });
        } else if (ev.sourceOperatorId && this.operatorRigs.has(ev.sourceOperatorId)) {
          const rig = this.operatorRigs.get(ev.sourceOperatorId)!;
          if (targetId) {
            this.visualHpHold.set(targetId, (this.visualHpHold.get(targetId) ?? 0) + delta);
            this.pendingImpactCount.set(targetId, (this.pendingImpactCount.get(targetId) ?? 0) + 1);
          }
          rig.queueOnHitFrame(() => this.resolveVisualHit(ev, true));
        } else {
          this.resolveVisualHit(ev, false);
        }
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
      } else if (ev.type === 'enemy_die') {
        if (ev.enemyId && (this.pendingImpactCount.get(ev.enemyId) ?? 0) > 0) {
          this.deferredDeaths.set(ev.enemyId, { x: ev.x, y: ev.y, color: ev.color });
        } else {
          this.spawnDeathBurst(ev.x, ev.y, ev.color);
        }
      }
    }
  }

  private resolveVisualHit(
    ev: Extract<BattleEvent, { type: 'hit' }>,
    wasQueued: boolean,
  ): void {
    const targetId = ev.targetId;
    if (wasQueued && targetId) {
      const delta = ev.damageType === 'heal' ? -ev.amount : ev.amount;
      const nextHold = (this.visualHpHold.get(targetId) ?? 0) - delta;
      if (Math.abs(nextHold) < 0.001) {
        this.visualHpHold.delete(targetId);
      } else {
        this.visualHpHold.set(targetId, nextHold);
      }

      const nextCount = Math.max(0, (this.pendingImpactCount.get(targetId) ?? 1) - 1);
      if (nextCount === 0) {
        this.pendingImpactCount.delete(targetId);
      } else {
        this.pendingImpactCount.set(targetId, nextCount);
      }

      this.impactFlashTimers.set(targetId, 0.14);

      if (nextCount === 0) {
        const dying = this.dyingEnemyViews.get(targetId);
        if (dying) {
          this.entityLayer.removeChild(dying.view);
          dying.view.destroy({ children: true });
          this.dyingEnemyViews.delete(targetId);
        }
        const deathFx = this.deferredDeaths.get(targetId);
        if (deathFx) {
          this.deferredDeaths.delete(targetId);
          this.spawnDeathBurst(deathFx.x, deathFx.y, deathFx.color);
        }
      }
    }

    this.onHitImpactCallback?.(ev.damageType);

    const pos = this.tileToPixel(ev.x, ev.y);
    const isHeal = ev.damageType === 'heal';
    const isArts = ev.damageType === 'arts';
    const prefix = isHeal ? '+' : '-';
    const labelText = ev.isCrit ? `★${prefix}${ev.amount}` : `${prefix}${ev.amount}`;
    const txt = new Text({
      text: labelText,
      style: {
        fontSize: ev.isCrit ? 16 : 13,
        fontWeight: '900',
        fill: isHeal ? 0x059669 : isArts ? 0x7c3aed : 0xe11d48,
        stroke: { color: 0xffffff, width: ev.isCrit ? 3.5 : 3 },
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

  private updateFx(dt: number, simDt: number): void {
    // Projectiles advance with simulation pace (so pause / 2x matches delayedHits)
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.progress += simDt / p.duration;
      if (p.progress >= 1) {
        this.fxLayer.removeChild(p.gfx);
        p.gfx.destroy();
        this.projectiles.splice(i, 1);
      } else {
        p.gfx.x = p.fromX + (p.toX - p.fromX) * p.progress;
        p.gfx.y = p.fromY + (p.toY - p.fromY) * p.progress;
      }
    }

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
  }
}
