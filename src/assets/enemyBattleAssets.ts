import type { Texture } from 'pixi.js';
import type { StageDef } from '../data/types';
import { loadCharacterRigBundle, type LoadedRigBundle, type RigAssetImporter } from '../render/rig/rigCutoutLoader';
import type { BoneName, ExpressionMood, Keyframe, RigCharacterDef } from '../render/rig/types';
import type { AssetScope } from './AssetLifecycleManager';
import effectDefinitions from './enemies/battle/effects/effects.json';

export interface EnemyRigDef extends RigCharacterDef {
  persistentStates?: Record<string, Partial<Record<BoneName, Omit<Keyframe, 'time'>>>>;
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
  'enemy-boss-ringpull': ['ringpull_bomb', 'ringpull_bomb_hit', 'ringpull_smoke'],
  'enemy-boss-canele': ['canele_frost_projectile', 'canele_shield', 'canele_shield_break'],
} as const;
export type EnemyEffectId = (typeof ENEMY_EFFECTS)[keyof typeof ENEMY_EFFECTS][number];

export const ENEMY_EFFECT_TIMELINES = Object.fromEntries(
  effectDefinitions.map((effect) => [effect.id, effect]),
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
    Promise.all(Object.entries(ENEMY_EFFECTS).filter(([id]) => ids.has(id)).map(async ([id, effectIds]) => {
      try {
        const bundle = await scope.acquire(`enemy-fx:${id}`, () => loadCharacterRigBundle(
          id,
          Object.fromEntries(effectIds.map((key) => [key, images[`./enemies/battle/effects/${key}.png`]])),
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
