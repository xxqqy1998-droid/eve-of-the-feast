import { Container, Graphics, Sprite, Text } from 'pixi.js';
import type { BattleStatusIcons } from '../assets/battleStatusAssets';
import {
  BATTLE_STATUS_STYLES,
  getFullBattleStack,
  type BattleStatus,
  type BattleStatusKind,
} from './battleStatuses';

const SIZE = 15;
const GAP = 2;
const MAX_BADGES = 4;
const IVORY = 0xfff9e8;

function drawGlyph(graphics: Graphics, kind: BattleStatusKind, x: number): void {
  const stroke = { width: 1.5, color: IVORY, cap: 'round' as const, join: 'round' as const };
  switch (kind) {
    case 'freeze':
      graphics.moveTo(x, -5).lineTo(x, 5)
        .moveTo(x - 4.3, -2.5).lineTo(x + 4.3, 2.5)
        .moveTo(x - 4.3, 2.5).lineTo(x + 4.3, -2.5).stroke(stroke);
      break;
    case 'chill':
      graphics.moveTo(x - 4, -1.5).lineTo(x, -1.5).quadraticCurveTo(x + 2, -1.5, x + 3, -3.5)
        .moveTo(x - 2.5, 2.5).lineTo(x + 1.5, 2.5).quadraticCurveTo(x + 3, 2.5, x + 4, 1).stroke(stroke);
      break;
    case 'burn':
      graphics.moveTo(x, 5).quadraticCurveTo(x - 7, 2, x - 2, -2)
        .quadraticCurveTo(x - 1, 0, x + 1, -5)
        .quadraticCurveTo(x + 8, 3, x, 5).fill(IVORY);
      break;
    case 'poison':
      graphics.moveTo(x, -5).quadraticCurveTo(x + 8, 4, x, 5)
        .quadraticCurveTo(x - 8, 4, x, -5).fill(IVORY);
      graphics.circle(x + 1.2, 1.8, 1.1).fill(BATTLE_STATUS_STYLES.poison.color);
      break;
    case 'dot':
      graphics.moveTo(x, -5).quadraticCurveTo(x + 8, 4, x, 5)
        .quadraticCurveTo(x - 8, 4, x, -5).stroke(stroke);
      break;
    case 'stun':
      graphics.poly([x + 1, -6, x - 4, 1, x - 0.5, 1, x - 1, 6, x + 5, -1, x + 1, -1]).fill(IVORY);
      break;
    case 'bind':
      graphics.roundRect(x - 4, -1, 8, 6, 1.5).fill(IVORY);
      graphics.moveTo(x - 2.5, -1).lineTo(x - 2.5, -2.5)
        .quadraticCurveTo(x, -7, x + 2.5, -2.5).lineTo(x + 2.5, -1).stroke(stroke);
      break;
    case 'sleep':
      graphics.moveTo(x - 4, -4).lineTo(x + 4, -4).lineTo(x - 4, 4).lineTo(x + 4, 4).stroke(stroke);
      break;
    case 'levitate':
      graphics.moveTo(x - 4, 0).lineTo(x, -5).lineTo(x + 4, 0)
        .moveTo(x, -4).lineTo(x, 5).stroke(stroke);
      break;
    case 'slow':
      graphics.moveTo(x - 3.5, -4.5).lineTo(x + 3.5, -4.5).lineTo(x - 3.5, 4.5)
        .lineTo(x + 3.5, 4.5).closePath().stroke(stroke);
      break;
    case 'fragile':
      graphics.poly([x, -5, x + 5, 0, x, 5, x - 5, 0]).stroke(stroke);
      graphics.moveTo(x + 1, -3).lineTo(x - 1, 0).lineTo(x + 1, 1).lineTo(x - 1, 4).stroke(stroke);
      break;
    case 'down':
    case 'up': {
      const sign = kind === 'up' ? 1 : -1;
      graphics.moveTo(x - 4, -sign).lineTo(x, -5 * sign).lineTo(x + 4, -sign)
        .moveTo(x - 4, 4 * sign).lineTo(x, 0).lineTo(x + 4, 4 * sign).stroke(stroke);
      break;
    }
    case 'shield':
      graphics.moveTo(x - 4.5, -3.5).lineTo(x, -5).lineTo(x + 4.5, -3.5).lineTo(x + 4, 1)
        .quadraticCurveTo(x + 2, 4, x, 5).quadraticCurveTo(x - 3, 4, x - 4, 1)
        .closePath().fill(IVORY);
      break;
    case 'skill':
      graphics.poly([x, -5.5, x + 1.6, -1.5, x + 5, 0, x + 1.6, 1.5,
        x, 5.5, x - 1.6, 1.5, x - 5, 0, x - 1.6, -1.5]).fill(IVORY);
      break;
    case 'heal':
      graphics.moveTo(x - 4, 0).lineTo(x + 4, 0).moveTo(x, -4).lineTo(x, 4).stroke(stroke);
      break;
    case 'conceal':
    case 'reveal':
      graphics.moveTo(x - 5, 0).quadraticCurveTo(x, -7, x + 5, 0)
        .quadraticCurveTo(x, 7, x - 5, 0).stroke(stroke);
      if (kind === 'conceal') graphics.moveTo(x - 4, 4).lineTo(x + 4, -4).stroke(stroke);
      else graphics.circle(x, 0, 1.65).fill(IVORY);
      break;
    case 'stack':
      // Draw the current count instead of a symbol.
      break;
  }
}

class StatusRow extends Container {
  private readonly textures: BattleStatusIcons;
  private readonly badges = new Graphics();
  private readonly icons = Array.from({ length: MAX_BADGES }, () => new Sprite());
  private readonly counts = new Text({
    style: { fontFamily: 'sans-serif', fontSize: 9, fontWeight: 'bold', fill: IVORY },
  });
  private signature = '';
  halfWidth = 0;
  statuses: readonly BattleStatus[] = [];

  constructor(textures: BattleStatusIcons) {
    super();
    this.textures = textures;
    for (const icon of this.icons) {
      icon.anchor.set(0.5, 0.5);
      icon.visible = false;
    }
    this.counts.anchor.set(0.5, 0.5);
    this.addChild(this.badges, ...this.icons, this.counts);
  }

  draw(statuses: readonly BattleStatus[]): void {
    this.statuses = statuses;
    const visible = statuses.length > MAX_BADGES ? statuses.slice(0, MAX_BADGES - 1) : statuses;
    const hidden = statuses.length - visible.length;
    const full = getFullBattleStack(statuses);
    const stack = full?.stacks ?? visible.find(({ kind }) => kind === 'stack')?.sources[0].stacks;
    const signature = visible.map(({ kind }) => kind).join('|') + `:${hidden}:${stack?.count ?? ''}:${Boolean(full)}`;
    if (signature === this.signature) return;
    this.signature = signature;

    const count = visible.length + Number(hidden > 0);
    this.halfWidth = (count * (SIZE + GAP) - GAP) / 2;
    const firstX = SIZE / 2 - this.halfWidth;
    this.badges.clear();
    this.counts.visible = false;
    for (const icon of this.icons) icon.visible = false;
    for (const [index, status] of visible.entries()) {
      const x = firstX + index * (SIZE + GAP);
      const stacks = status.kind === 'stack' ? stack : undefined;
      const isFull = status.kind === 'stack' && Boolean(full);
      const texture = this.textures[isFull ? 'stack-full' : status.kind];
      if (texture) {
        const icon = this.icons[index];
        icon.texture = texture;
        icon.width = SIZE;
        icon.height = SIZE;
        icon.x = x;
        icon.visible = true;
      } else {
        this.drawBadge(x, BATTLE_STATUS_STYLES[status.kind].color, isFull);
        drawGlyph(this.badges, status.kind, x);
      }
      if (stacks) {
        this.counts.text = String(stacks.count);
        this.counts.position.set(x, 0);
        this.counts.visible = true;
      }
    }
    if (hidden > 0) {
      const x = firstX + visible.length * (SIZE + GAP);
      this.drawBadge(x, 0x524234, false);
      for (const offset of [-3, 0, 3]) this.badges.circle(x + offset, 0, 1).fill(IVORY);
    }
  }

  private drawBadge(x: number, color: number, full: boolean): void {
    this.badges.roundRect(x - SIZE / 2, -SIZE / 2, SIZE, SIZE, 4)
      .fill({ color, alpha: 0.96 })
      .stroke({ color: full ? 0xffdf83 : IVORY, width: full ? 2 : 1 });
  }
}

export class BattleStatusHud extends Container {
  private icons: BattleStatusIcons = {};
  private readonly rows = new Map<string, StatusRow>();
  private readonly activeIds = new Set<string>();
  private readonly tooltip = new Container();
  private readonly tooltipBg = new Graphics();
  private readonly tooltipText = new Text({
    style: {
      fontFamily: 'sans-serif', fontSize: 12, fill: IVORY, lineHeight: 17,
      wordWrap: true, wordWrapWidth: 220, breakWords: true,
    },
  });
  private pointer: { x: number; y: number } | null = null;

  constructor() {
    super();
    this.tooltip.addChild(this.tooltipBg, this.tooltipText);
    this.tooltipText.position.set(9, 6);
    this.tooltip.visible = false;
    this.addChild(this.tooltip);
  }

  setPointer(pointer: { x: number; y: number } | null): void {
    this.pointer = pointer;
  }

  setIcons(icons: BattleStatusIcons): void {
    this.icons = icons;
  }

  drawRow(id: string, statuses: readonly BattleStatus[], x: number, y: number, boardWidth: number): void {
    if (statuses.length === 0) return;
    let row = this.rows.get(id);
    if (!row) {
      row = new StatusRow(this.icons);
      this.rows.set(id, row);
      this.addChildAt(row, this.children.length - 1);
    }
    this.activeIds.add(id);
    row.draw(statuses);
    row.position.set(Math.max(row.halfWidth + 2, Math.min(boardWidth - row.halfWidth - 2, x)), Math.max(9, y));
  }

  finishFrame(boardWidth: number, boardHeight: number): void {
    let hovered: StatusRow | undefined;
    for (const [id, row] of this.rows) {
      if (!this.activeIds.has(id)) {
        row.destroy({ children: true });
        this.rows.delete(id);
      } else if (this.pointer && Math.abs(this.pointer.x - row.x) <= row.halfWidth &&
          Math.abs(this.pointer.y - row.y) <= SIZE / 2) {
        hovered = row;
      }
    }
    this.activeIds.clear();
    this.tooltip.visible = Boolean(hovered);
    if (!hovered) return;

    const label = hovered.statuses.map(({ kind, sources }) => {
      const name = BATTLE_STATUS_STYLES[kind].label;
      const details = sources.map(({ label, remaining, stacks }) =>
        (stacks ? `${label} / ${stacks.max}层` : label) +
        (Number.isFinite(remaining) ? ` ${Math.ceil(remaining)}秒` : ''),
      ).join('、');
      return details === name ? name : `${name} · ${details}`;
    }).join('\n');
    if (label !== this.tooltipText.text) {
      this.tooltipText.text = label;
      this.tooltipBg.clear().roundRect(0, 0, this.tooltipText.width + 18, this.tooltipText.height + 12, 7)
        .fill({ color: 0x36251e, alpha: 0.96 }).stroke({ color: 0xf1d6b2, width: 1 });
    }
    const width = this.tooltipBg.width;
    const height = this.tooltipBg.height;
    this.tooltip.position.set(
      Math.max(2, Math.min(boardWidth - width - 2, hovered.x - width / 2)),
      Math.max(2, hovered.y - height - 12 >= 2
        ? hovered.y - height - 12 : Math.min(boardHeight - height - 2, hovered.y + 12)),
    );
  }
}
