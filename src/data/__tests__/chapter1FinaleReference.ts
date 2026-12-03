import type { Direction } from '../types';

const STARTER = {
  vanguard: 'op-basic-vanguard',
  guard: 'op-basic-guard',
  defender: 'op-basic-defender',
  sniper: 'op-basic-sniper',
  caster: 'op-basic-caster',
  medic: 'op-basic-medic',
  supporter: 'op-basic-supporter',
} as const;

// 北线铁厨接卡娜蕾，调味师补北线法伤；底部猎手拦空巡，绯椒与剑士守南线。
export const CHAPTER1_FINALE_REFERENCE = {
  squad: [STARTER.vanguard, STARTER.defender, STARTER.caster, STARTER.sniper, 'op-cayenne', STARTER.supporter, STARTER.medic, STARTER.guard],
  plan: [
    { op: STARTER.vanguard, x: 13, y: 1, dir: 'LEFT' },
    { op: STARTER.defender, x: 12, y: 1, dir: 'LEFT' },
    { op: STARTER.caster, x: 12, y: 0, dir: 'DOWN' },
    { op: STARTER.sniper, x: 6, y: 8, dir: 'UP' },
    { op: 'op-cayenne', x: 12, y: 4, dir: 'LEFT' },
    { op: STARTER.supporter, x: 13, y: 0, dir: 'DOWN' },
    { op: STARTER.medic, x: 14, y: 2, dir: 'LEFT' },
    { op: STARTER.guard, x: 14, y: 4, dir: 'LEFT' },
  ],
  // 卡娜蕾 32 秒入场、移速 0.36，52 秒正好经过开罐器的引爆圈
  devices: [{ id: 'dev-ch1-thermal-opener', atSec: 52 }],
} satisfies {
  squad: string[];
  plan: { op: string; x: number; y: number; dir: Direction }[];
  devices: { id: string; atSec: number }[];
};
