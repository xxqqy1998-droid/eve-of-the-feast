import type { EnemyDef, StageDef } from '../data/types';

/**
 * Resolves battle BGM scene and optional enemy-exclusive track key for a stage.
 * Prioritizes exclusive BGM on boss enemies, falling back to any enemy with `exclusiveBgm`.
 */
export function resolveStageBgm(
  stage: StageDef,
  enemyMap: Record<string, EnemyDef>,
): { scene: 'battle' | 'boss'; trackKey: string | null } {
  const hasBoss =
    Boolean(stage.isBossStage) ||
    stage.spawns.some((s) => s.enemyId.includes('boss')) ||
    Boolean(
      stage.annihilationRule?.waveTemplates.some((tpl) =>
        tpl.bossEnemyId?.includes('boss'),
      ),
    );

  const spawnIds = stage.spawns.map((s) => s.enemyId);
  const templateBossIds = (stage.annihilationRule?.waveTemplates ?? [])
    .map((tpl) => tpl.bossEnemyId)
    .filter((id): id is string => Boolean(id));
  const candidateIds = [...spawnIds, ...templateBossIds];

  let exclusiveTrack: string | null = null;
  for (const id of candidateIds) {
    const track = enemyMap[id]?.exclusiveBgm;
    if (!track) continue;
    if (id.includes('boss')) {
      exclusiveTrack = track;
      break;
    }
    if (!exclusiveTrack) {
      exclusiveTrack = track;
    }
  }

  return {
    scene: hasBoss ? 'boss' : 'battle',
    trackKey: exclusiveTrack,
  };
}
