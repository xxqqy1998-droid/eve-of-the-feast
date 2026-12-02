import type { Texture } from 'pixi.js';
import type { StageDef } from '../data/types';
import { loadCharacterRigBundle, type LoadedRigBundle, type RigAssetImporter } from '../render/rig/rigCutoutLoader';
import type { BoneName, ExpressionMood, Keyframe, RigCharacterDef } from '../render/rig/types';
import type { AssetScope } from './AssetLifecycleManager';
import effectDefinitions from './enemies/battle/effects/effects.json';
import extraEffectDefinitions from './enemies/battle/effects/extraEffects.json';
import pressureDefinition from './enemies/battle/effects/salami-pressure/effects.json';

export interface EnemyRigDef extends RigCharacterDef {
  persistentStates?: Record<string, Partial<Record<BoneName, Omit<Keyframe, 'time'>>>>;
  floatingCenter?: readonly [number, number] | null;
}

export interface EnemyBattleRig {
  def: EnemyRigDef;
  bundle: LoadedRigBundle;
}

export interface EnemyBattleAssets {
  rigs: Partial<Record<string, EnemyBattleRig>>;
  effects: Partial<Record<EnemyEffectId, Texture>>;
  salamiPressure?: SalamiPressureArt;
}

export const SALAMI_ID = 'enemy-boss-salami';
type PressureClipId = 'open' | 'domain' | 'fade' | 'rupture' | 'shoulder_red' | 'shoulder_overheat';
export interface PressureClipArt {
  frames: Texture[];
  frameMs: number;
  loop: boolean;
}
export interface SalamiPressureArt {
  center: [number, number];
  referenceRadius: number;
  clips: Record<PressureClipId, PressureClipArt>;
}

const ENEMY_EFFECTS = {
  'enemy-boss-ringpull': { projectile: 'ringpull_bomb', impact: 'ringpull_bomb_hit', defeat: 'ringpull_smoke' },
  'enemy-boss-canele': { projectile: 'canele_frost_projectile', shield: 'canele_shield', shatter: 'canele_shield_break' },
  'enemy-caster': { projectile: 'caster_chocolate' },
  'enemy-can-hotpot': { projectile: 'hotpot_oil_projectile', impact: 'hotpot_oil_hit' },
  'enemy-can-surstromming': { impact: 'herring_corrosion_hit' },
  'enemy-gingerbread': { defeat: 'gingerbread_crumbs' },
  'enemy-drone': { projectile: 'drone_sugar_pellet' },
  'enemy-boss': { projectile: 'blackforest_cocoa_projectile' },
  'enemy-meringue-phantom': { projectile: 'meringue_gust_projectile' },
  'enemy-frost-royal': { projectile: 'frost_crystal_projectile', shield: 'frost_royal_shield', shatter: 'frost_royal_shatter' },
  'enemy-colossus-mille': { shield: 'mille_plate_shield', shatter: 'mille_plate_shatter' },
  'enemy-heat-shield': { shatter: 'heat_shield_crack' },
  'enemy-chili-rusher': { impact: 'hotpot_oil_hit' },
  'enemy-steam-sentry': { projectile: 'steam_sentry_projectile', impact: 'steam_sentry_impact' },
  [SALAMI_ID]: { projectile: 'salami_steam_projectile', impact: 'salami_steam_impact', shield: 'salami_start_shield', shatter: 'salami_start_shatter' },
} as const;
type EnemyEffectBindings = typeof ENEMY_EFFECTS;
type EnemyEffectUse = 'projectile' | 'impact' | 'shield' | 'shatter' | 'defeat';
export type EnemyEffectId = {
  [Id in keyof EnemyEffectBindings]: EnemyEffectBindings[Id][keyof EnemyEffectBindings[Id]]
}[keyof EnemyEffectBindings];

export function getEnemyEffects(id: string): Partial<Record<EnemyEffectUse, EnemyEffectId>> | undefined {
  return Object.hasOwn(ENEMY_EFFECTS, id) ? ENEMY_EFFECTS[id as keyof EnemyEffectBindings] : undefined;
}

export const ENEMY_EFFECT_TIMELINES = Object.fromEntries(
  [...effectDefinitions, ...extraEffectDefinitions].map((effect) => [effect.id, effect]),
) as Record<EnemyEffectId, (typeof effectDefinitions)[number]>;

const configs = import.meta.glob<EnemyRigDef>('./enemies/battle/*/rig.json', { import: 'default' });
const images = import.meta.glob<{ default: string }>('./enemies/battle/*/*.png', { query: '?no-inline' });
const pressureImages = import.meta.glob<{ default: string }>('./enemies/battle/effects/salami-pressure/*/*.png', { query: '?no-inline' });
const moods = ['happy', 'focus', 'hurt', 'blink'] as const;

async function loadSalamiPressure(scope: AssetScope): Promise<SalamiPressureArt | undefined> {
  const prefix = './enemies/battle/effects/salami-pressure/';
  try {
    const makePaths = (id: string, count: number) => Array.from({ length: count }, (_, frame) =>
      `${prefix}${id}/${String(frame).padStart(2, '0')}.png`);
    const entries = pressureDefinition.clips.map((clip) => ({ ...clip, paths: makePaths(clip.id, clip.frames) }));
    const bundle = await scope.acquire('enemy-fx:salami-pressure', () => loadCharacterRigBundle(
      SALAMI_ID,
      Object.fromEntries(entries.flatMap(({ paths }) => paths.map((path) => [path, pressureImages[path]]))),
      {},
    ), { dispose: (loaded) => loaded.dispose() });
    const [x, y] = pressureDefinition.center;
    return {
      center: [x, y],
      referenceRadius: pressureDefinition.referenceRadiusPixels,
      clips: Object.fromEntries(entries.map(({ id, frameMs, loop, paths }) => [id, {
        frameMs, loop, frames: paths.map((path) => bundle.parts[path].texture),
      }])) as SalamiPressureArt['clips'],
    };
  } catch {
    // Keep the procedural area ring when the authored frames are unavailable.
    return undefined;
  }
}

async function loadEnemyRig(scope: AssetScope, id: string): Promise<EnemyBattleRig | undefined> {
  const prefix = `./enemies/battle/${id}/`;
  const config = configs[`${prefix}rig.json`];
  if (!config) return undefined;

  try {
    return await scope.acquire(`enemy-rig:${id}`, async () => {
      const def = await config();
      const parts: Record<string, RigAssetImporter> = {};
      const expressions: Partial<Record<ExpressionMood, RigAssetImporter>> = {};
      for (const { partId } of def.bones) {
        if (!partId) continue;
        const importer = images[`${prefix}${partId}.png`];
        if (!importer) throw new Error(`Missing enemy rig part ${partId} for ${id}`);
        parts[partId] = importer;
      }
      for (const mood of moods) {
        const importer = images[`${prefix}head_${mood}.png`];
        if (importer) expressions[mood] = importer;
      }
      const shadow = images[`${prefix}shadow.png`];
      if (shadow) parts.shadow = shadow;
      return { def, bundle: await loadCharacterRigBundle(id, parts, expressions) };
    }, { dispose: ({ bundle }) => bundle.dispose() });
  } catch {
    // Keep the procedural enemy visible if the supplied rig fails to load.
    return undefined;
  }
}

export async function loadEnemyBattleAssets(scope: AssetScope, stage: StageDef): Promise<EnemyBattleAssets> {
  const ids = new Set(stage.spawns.map((spawn) => spawn.enemyId));
  for (const template of stage.annihilationRule?.waveTemplates ?? []) {
    for (const entry of template.entries) ids.add(entry.enemyId);
    if (template.bossEnemyId) ids.add(template.bossEnemyId);
  }

  const [rigs, effects, salamiPressure] = await Promise.all([
    Promise.all([...ids].map(async (id) => [id, await loadEnemyRig(scope, id)] as const)),
    Promise.all(Object.entries(ENEMY_EFFECTS).filter(([id]) => ids.has(id)).map(async ([id, bindings]) => {
      try {
        const bundle = await scope.acquire(`enemy-fx:${id}`, () => loadCharacterRigBundle(
          id,
          Object.fromEntries(Object.values(bindings).map((key) => [key, images[`./enemies/battle/effects/${key}.png`]])),
          {},
        ), { dispose: (loaded) => loaded.dispose() });
        return Object.entries(bundle.parts).map(([key, part]) => [key, part.texture] as const);
      } catch {
        return [];
      }
    })),
    ids.has(SALAMI_ID) ? loadSalamiPressure(scope) : undefined,
  ]);
  return { rigs: Object.fromEntries(rigs), effects: Object.fromEntries(effects.flat()), salamiPressure };
}
