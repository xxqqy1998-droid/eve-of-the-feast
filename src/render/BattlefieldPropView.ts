import { Container, Sprite } from 'pixi.js';
import type { PropArt, PropClip, PropKeyframe } from '../assets/battlefieldArt';

const ART_SCALE = 0.35;
const FLOOR_Y = 17;

function sample(track: readonly PropKeyframe[], time: number, field: keyof Omit<PropKeyframe, 't'>, fallback: number): number {
  const index = track.findIndex((frame) => frame.t >= time);
  const to = track[index < 0 ? track.length - 1 : index];
  const from = track[Math.max(0, index < 0 ? track.length - 1 : index - 1)];
  const start = from[field] ?? fallback;
  const end = to[field] ?? fallback;
  const progress = to.t === from.t ? 0 : (time - from.t) / (to.t - from.t);
  return start + (end - start) * progress;
}

/** Draws the delivered canvas at its authored floor anchor. Only the engine selects the state. */
export class BattlefieldPropView extends Container {
  private readonly artRoot = new Container();
  private readonly shadow: Sprite;
  private readonly parts: { id: string; pivotY: number; planar: number; holder: Container; rotor: Container }[] = [];
  private readonly effectSprites = new Map<string, Sprite>();
  private readonly clips: Map<string, PropClip>;
  private readonly art: PropArt;
  private baseClip = '';
  private baseElapsed = 0;
  private action: { clip: PropClip; elapsed: number; removeAfter: boolean } | undefined;

  constructor(art: PropArt) {
    super();
    this.art = art;
    const { def, textures } = art;
    this.clips = new Map(def.animations.map((clip) => [clip.id, clip]));
    const [floorX, floorY] = def.floorAnchor;
    this.artRoot.scale.set(ART_SCALE);
    this.artRoot.y = FLOOR_Y;
    this.shadow = new Sprite(textures[def.shadow]);
    this.shadow.position.set(-floorX, -floorY);
    this.shadow.width = def.canvas[0];
    this.shadow.height = def.canvas[1];
    this.artRoot.addChild(this.shadow);
    for (const part of [...def.parts].sort((a, b) => a.drawOrder - b.drawOrder)) {
      const holder = new Container();
      holder.position.set(part.pivot[0] - floorX, part.pivot[1] - floorY);
      const rotor = new Container();
      const sprite = new Sprite(textures[part.asset]);
      const planar = part.planarScaleY ?? 1;
      sprite.anchor.set(...part.pivotUV);
      sprite.width = part.fittedSize[0];
      sprite.height = part.fittedSize[1] / planar;
      rotor.addChild(sprite);
      holder.addChild(rotor);
      this.artRoot.addChild(holder);
      this.parts.push({ id: part.id, pivotY: holder.y, planar, holder, rotor });
    }
    for (const asset of new Set(def.animations.flatMap((clip) => clip.effects.map((effect) => effect.asset)))) {
      const view = new Sprite(textures[asset]);
      view.anchor.set(0.5);
      view.visible = false;
      this.effectSprites.set(asset, view);
      this.artRoot.addChild(view);
    }
    this.addChild(this.artRoot);
  }

  get removing(): boolean {
    return Boolean(this.action?.removeAfter);
  }

  getEmitter(): { x: number; y: number } | undefined {
    const { def } = this.art;
    if (!def.emitter) return;
    return this.artRoot.toGlobal({ x: def.emitter[0] - def.floorAnchor[0], y: def.emitter[1] - def.floorAnchor[1] });
  }

  setBaseClip(id: string): void {
    if (this.baseClip === id) return;
    this.baseClip = id;
    this.baseElapsed = 0;
  }

  play(id: string, removeAfter = false, syncToTrigger = false): boolean {
    const clip = this.clips.get(id);
    if (!clip || this.removing) return false;
    if (id === 'periodic' && this.action?.clip.id === 'manual') return true;
    const elapsed = syncToTrigger ? (clip.triggerFrame0Based ?? 0) / clip.fps : 0;
    this.action = { clip, elapsed, removeAfter };
    return true;
  }

  /** Returns false when a consumed or recalled prop has finished its effect. */
  advance(dt: number): boolean {
    this.baseElapsed += dt;
    const action = this.action;
    if (action) {
      const duration = Math.max(action.clip.durationSec, ...action.clip.effects.map((effect) => effect.startFrame / action.clip.fps + effect.duration));
      if (action.elapsed < duration) {
        this.draw(action.clip, action.elapsed);
        action.elapsed += dt;
        return true;
      }
      if (action.removeAfter) return false;
      this.action = undefined;
    }
    this.draw(this.clips.get(this.baseClip), this.baseElapsed);
    return true;
  }

  private draw(clip: PropClip | undefined, elapsed: number): void {
    const time = clip ? (clip.loop ? elapsed % clip.durationSec : Math.min(clip.durationSec, elapsed)) : 0;
    const progress = clip ? time / clip.durationSec : 0;
    const exploded = clip?.id === 'trigger';
    this.shadow.visible = !exploded;
    for (const { id, pivotY, planar, holder, rotor } of this.parts) {
      const track = clip?.tracks[id];
      holder.y = pivotY + (track ? sample(track, progress, 'y', 0) : 0);
      const scale = track ? sample(track, progress, 'scale', 1) : 1;
      holder.scale.set(scale, scale * planar * (track ? sample(track, progress, 'scaleY', 1) : 1));
      holder.alpha = exploded ? 0 : track ? sample(track, progress, 'alpha', 1) : 1;
      rotor.angle = track ? sample(track, progress, 'rotation', 0) : 0;
    }
    for (const view of this.effectSprites.values()) view.visible = false;
    if (!clip) return;
    const playhead = clip.loop ? time : elapsed;
    for (const effect of clip.effects) {
      const t = (playhead - effect.startFrame / clip.fps) / effect.duration;
      if (t < 0 || t >= 1) continue;
      const view = this.effectSprites.get(effect.asset)!;
      view.visible = true;
      view.position.set(effect.origin[0] - this.art.def.floorAnchor[0], effect.origin[1] - this.art.def.floorAnchor[1]);
      view.alpha = sample(effect.keys, t, 'alpha', 1);
      view.scale.set(sample(effect.keys, t, 'scale', 1));
    }
  }
}
