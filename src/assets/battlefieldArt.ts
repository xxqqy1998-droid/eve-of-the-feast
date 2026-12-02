import type { Texture } from 'pixi.js';
import type { BattlefieldDeviceType, StageDef, TerrainTraitType } from '../data/types';
import { loadCharacterRigBundle, type RigAssetImporter } from '../render/rig/rigCutoutLoader';
import type { AssetScope } from './AssetLifecycleManager';

export type BattlefieldPropKind = BattlefieldDeviceType | 'player_crate';

export interface PropKeyframe {
  t: number;
  rotation?: number;
  y?: number;
  scale?: number;
  scaleY?: number;
  alpha?: number;
}

interface PropEffect {
  asset: string;
  origin: [number, number];
  startFrame: number;
  duration: number;
  keys: PropKeyframe[];
}

export interface PropClip {
  id: string;
  durationSec: number;
  loop: boolean;
  fps: number;
  triggerFrame0Based: number | null;
  tracks: Record<string, PropKeyframe[]>;
  effects: PropEffect[];
}

interface PropDefinition {
  canvas: [number, number];
  floorAnchor: [number, number];
  parts: {
    id: string;
    asset: string;
    pivot: [number, number];
    pivotUV: [number, number];
    fittedSize: [number, number];
    drawOrder: number;
    planarScaleY: number | null;
  }[];
  animations: PropClip[];
  sharedUnitEffect?: { asset: string; durationSec: number };
  emitter?: [number, number];
  shadow: string;
}

export interface PropArt {
  def: PropDefinition;
  textures: Record<string, Texture>;
}

interface TraitDefinition {
  gameTexture: string;
  animations: { frameMs: number; frames: string[] }[];
}

export interface TraitArt {
  texture: Texture;
  animations: { frameMs: number; textures: Texture[] }[];
}

export interface BattlefieldArt {
  props: Partial<Record<BattlefieldPropKind, PropArt>>;
  traits: Partial<Record<TerrainTraitType, TraitArt>>;
}

const images = import.meta.glob<{ default: string }>('./maps/{devices,traits}/**/*.{png,webp}', { query: '?no-inline' });
const deviceDefs = import.meta.glob<PropDefinition>('./maps/devices/*/device.json', { import: 'default' });
const traitDefs = import.meta.glob<TraitDefinition>('./maps/traits/*/layers.json', { import: 'default' });

async function loadTextures(scope: AssetScope, prefix: string, filenames: string[]): Promise<Record<string, Texture>> {
  const parts: Record<string, RigAssetImporter> = {};
  for (const filename of new Set(filenames)) {
    const importer = images[`${prefix}${filename}`];
    if (!importer) throw new Error(`Missing battlefield art ${prefix}${filename}`);
    parts[filename] = importer;
  }
  const bundle = await scope.acquire(prefix, () => loadCharacterRigBundle(prefix, parts, {}),
    { dispose: (asset) => asset.dispose() });
  return Object.fromEntries(Object.entries(bundle.parts).map(([key, part]) => [key, part.texture]));
}

async function loadProp(scope: AssetScope, kind: BattlefieldPropKind): Promise<PropArt | undefined> {
  const prefix = `./maps/devices/${kind}/`;
  try {
    const def = await deviceDefs[`${prefix}device.json`]?.();
    if (!def) return;
    const textures = await loadTextures(scope, prefix, [
      def.shadow, ...def.parts.map((part) => part.asset),
      ...def.animations.flatMap((clip) => clip.effects.map((effect) => effect.asset)),
      ...(def.sharedUnitEffect ? [def.sharedUnitEffect.asset] : []),
    ]);
    return { def, textures };
  } catch {
    // The renderer retains the basic readable silhouette if this kit is unavailable.
    return undefined;
  }
}

async function loadTrait(scope: AssetScope, kind: TerrainTraitType): Promise<TraitArt | undefined> {
  const prefix = `./maps/traits/${kind}/`;
  try {
    const def = await traitDefs[`${prefix}layers.json`]?.();
    if (!def) return;
    const textures = await loadTextures(scope, prefix, [def.gameTexture, ...def.animations.flatMap((animation) => animation.frames)]);
    return {
      texture: textures[def.gameTexture],
      animations: def.animations.map(({ frameMs, frames }) => ({ frameMs, textures: frames.map((frame) => textures[frame]) })),
    };
  } catch {
    return undefined;
  }
}

export async function loadBattlefieldArt(scope: AssetScope, stage: StageDef): Promise<BattlefieldArt> {
  const props = new Set<BattlefieldPropKind>(stage.initialDevices?.map((device) => device.type));
  if ((stage.initialCrateStock ?? 0) > 0) props.add('player_crate');
  const traits = new Set(stage.terrainTraits?.map(({ trait }) => trait));
  const [propEntries, traitEntries] = await Promise.all([
    Promise.all([...props].map(async (kind) => [kind, await loadProp(scope, kind)] as const)),
    Promise.all([...traits].map(async (kind) => [kind, await loadTrait(scope, kind)] as const)),
  ]);
  return { props: Object.fromEntries(propEntries), traits: Object.fromEntries(traitEntries) };
}
