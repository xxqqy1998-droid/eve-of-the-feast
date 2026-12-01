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
 * Uses the stage's track first, then the first named boss theme or other named enemy theme.
 */
export function resolveStageBgm(
  stage: StageDef,
  enemyMap: Record<string, EnemyDef>,
): { scene: 'battle' | 'boss'; trackKey: string | null } {
  const waveTemplates = stage.annihilationRule?.waveTemplates ?? [];
  const bossIds = new Set(waveTemplates.flatMap((wave) => wave.bossEnemyId ? [wave.bossEnemyId] : []));
  const enemyIds = Array.from(new Set([
    ...stage.spawns.map((spawn) => spawn.enemyId),
    ...waveTemplates.flatMap((wave) => [
      ...wave.entries.map((entry) => entry.enemyId),
      ...(wave.bossEnemyId ? [wave.bossEnemyId] : []),
    ]),
  ]));
  const isBoss = (id: string) => bossIds.has(id) || id.includes('boss');
  const bossWithTrack = enemyIds.find((id) => isBoss(id) && enemyMap[id]?.exclusiveBgm);
  const enemyWithTrack = bossWithTrack ?? enemyIds.find((id) => enemyMap[id]?.exclusiveBgm);
  return {
    scene: stage.isBossStage || enemyIds.some(isBoss) ? 'boss' : 'battle',
    trackKey: stage.bgmTrack || (enemyWithTrack ? enemyMap[enemyWithTrack]?.exclusiveBgm ?? null : null),
  };
}
