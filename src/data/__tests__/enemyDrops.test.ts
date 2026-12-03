import { describe, expect, it } from 'vitest';
import { ENEMIES, ENEMY_MAP } from '../enemies';
import { getMaterial } from '../materials';
import { rollEnemyKillDrops } from '../saveStore';

const LOCKED_DROP_IDS = new Set([
  'drop-sugar-crystal',
  'drop-sugar-prism',
  'drop-caramel-plate',
  'drop-caramel-bulwark',
  'drop-tinplate-seal',
  'drop-tinplate-valve',
  'drop-spice-core',
  'drop-spice-ember',
  'drop-frost-shard',
  'drop-frost-marrow',
  'drop-boss-core',
]);

function seqRng(values: number[]): () => number {
  let index = 0;
  return () => {
    const value = values[index % values.length];
    index += 1;
    return value;
  };
}

describe('V0.9 M4 · 22 敌正式讨伐掉落与物理攻击顺平', () => {
  it('为全部 22 名内置敌人显式挂载锁定的 11 种 drop-* 掉落', () => {
    expect(ENEMIES).toHaveLength(22);
    for (const enemy of ENEMIES) {
      expect(enemy.drops, `${enemy.id} 缺少显式 drops`).toBeDefined();
      expect(enemy.drops!.length, `${enemy.id} drops 为空`).toBeGreaterThan(0);
      for (const drop of enemy.drops!) {
        expect(LOCKED_DROP_IDS.has(drop.materialId), `${enemy.id} 使用了锁定外的素材 ${drop.materialId}`).toBe(true);
        expect(getMaterial(drop.materialId)?.category).toBe('monster_drop');
        expect(drop.chance).toBeGreaterThan(0);
        expect(drop.chance).toBeLessThanOrEqual(1);
        if (drop.quantity !== undefined) expect(drop.quantity).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('按每只独立伯努利掷骰读取敌人显式掉落表', () => {
    // 卡娜蕾：首领机芯 0.9 + 绝对零度冰髓 0.75；击杀 2 只，共 4 次独立判定。
    // 判定顺序为「先逐条掉落、再逐只击杀」：机芯 .1/.8 两次命中 -> 2 个；
    // 冰髓 .95 落空、.1 命中 -> 1 个。
    const rolled = rollEnemyKillDrops(
      { 'enemy-boss-canele': 2 },
      seqRng([0.1, 0.8, 0.95, 0.1]),
    );
    expect(rolled).toEqual({ 'drop-boss-core': 2, 'drop-frost-marrow': 1 });
  });

  it('第 2 章物理攻击不再低于第 1 章同定位敌军', () => {
    expect(ENEMY_MAP['enemy-chili-rusher'].atk).toBeGreaterThan(ENEMY_MAP['enemy-can-surstromming'].atk);
    expect(ENEMY_MAP['enemy-heat-shield'].atk).toBeGreaterThan(ENEMY_MAP['enemy-can-sardine'].atk);
    expect(ENEMY_MAP['enemy-boss-salami'].atk).toBeGreaterThan(ENEMY_MAP['enemy-boss-ringpull'].atk);
  });

  it('暗影松露刺客不再引用已取消的薄荷反隐', () => {
    expect(ENEMY_MAP['enemy-truffle-assassin'].description).not.toContain('薄荷');
  });
});
