const enemyImages = import.meta.glob<string>('./enemies/codex/*.webp', {
  query: '?url&no-inline',
  import: 'default',
  eager: true,
});

/**
 * 第二章四名敌人的图鉴立绘尚未产出，先按「同一族罐头」借位，保证图鉴页不留空框。
 * 等 `docs/chapter2-art-brief.md` 里的立绘需求交付后，删掉这张表即可——
 * 届时 `./enemies/codex/enemy-*.webp` 里已经有了同名文件，glob 会优先命中真图。
 */
const PLACEHOLDER_BY_FAMILY: Record<string, string> = {
  // 热封隔热盾兵：一扇焊死的白铜炉门，与第一章的威化嘲讽盾同族
  'enemy-heat-shield': 'enemy-wafer-taunt',
  // 爆椒干锅突击罐：矮胖、跑得飞快，与棉花糖冲锋兵同族
  'enemy-chili-rusher': 'enemy-marshmallow-puff',
  // 高压喷汽哨兵：端着喷嘴的远程罐头，与第一章的术师罐同族
  'enemy-steam-sentry': 'enemy-caster',
  // 「高压釜统领」萨拉米：第二章关底 Boss，暂借第一章关底坎内勒的 Boss 位
  'enemy-boss-salami': 'enemy-boss-canele',
};

/** Standalone images keyed by enemy ID so the codex can render without loading battle rigs. */
export function getEnemyPortraitImage(enemyId: string): string | undefined {
  return enemyImages[`./enemies/codex/${enemyId}.webp`];
}

export function getEnemyCodexImage(enemyId: string): string | undefined {
  const direct = getEnemyPortraitImage(enemyId);
  if (direct) return direct;
  const placeholderId = PLACEHOLDER_BY_FAMILY[enemyId];
  return placeholderId ? getEnemyPortraitImage(placeholderId) : undefined;
}
