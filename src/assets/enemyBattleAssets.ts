import type { Texture } from 'pixi.js';
import type { StageDef } from '../data/types';
import { loadCharacterRigBundle, type LoadedRigBundle, type RigAssetImporter } from '../render/rig/rigCutoutLoader';
import type { BoneName, ExpressionMood, Keyframe, RigCharacterDef } from '../render/rig/types';
import type { AssetScope } from './AssetLifecycleManager';
import effectDefinitions from './enemies/battle/effects/effects.json';
import extraEffectDefinitions from './enemies/battle/effects/extraEffects.json';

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
const moods = ['happy', 'focus', 'hurt', 'blink'] as const;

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

  const [rigs, effects] = await Promise.all([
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
  ]);
  return { rigs: Object.fromEntries(rigs), effects: Object.fromEntries(effects.flat()) };
}
