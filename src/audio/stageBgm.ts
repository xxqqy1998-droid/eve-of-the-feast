import type { EnemyDef, StageDef, TheaterLineDef, TheaterScriptDef } from '../data/types';

/**
 * Resolves the active named BGM track for a theater line by scanning backward
 * for the most recent line-level `bgmTrack` override, falling back to script default.
 */
export function resolveEffectiveLineBgmTrack(
  script: TheaterScriptDef,
  lines: TheaterLineDef[],
  lineIndex: number,
): string | null {
  for (let i = Math.min(lineIndex, lines.length - 1); i >= 0; i -= 1) {
    const lineTrack = lines[i]?.bgmTrack;
    if (lineTrack !== undefined) {
      return lineTrack;
    }
  }
  return script.bgmTrack ?? null;
}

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
