const enemyImages = import.meta.glob<string>('./enemies/codex/*.webp', {
  query: '?url&no-inline',
  import: 'default',
  eager: true,
});

/** Standalone images keyed by enemy ID so the codex can render without loading battle rigs. */
export function getEnemyPortraitImage(enemyId: string): string | undefined {
  return enemyImages[`./enemies/codex/${enemyId}.webp`];
}

export const getEnemyCodexImage = getEnemyPortraitImage;
