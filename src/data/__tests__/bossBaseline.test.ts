import { describe, expect, it } from 'vitest';
import { CHAPTER1_STAGE_MAP } from '../chapter1Stages';
import { ENDLESS_STAGES } from '../endlessStages';
import { applyChallengeModifier } from '../stageEditor';
import { OPERATOR_MAP } from '../operators';
import {
  buildBattleSquadMember,
  createDefaultOperatorGrowth,
  getLevelCap,
  getOperatorEliteMax,
} from '../progression';
import type { StageDef } from '../types';
import { BattleEngine } from '../../core/BattleEngine';

/* ========================================================================== *
 * 冻结迁移基线（Baseline lock）
 *
 * 目的：把「公共冻结接口接入前后」的 1-10 普通 / 1-10 突袭 / AN-03 表现钉死。
 * 接入冻结后再跑同一条命令，diff 出来的就是这次改动的净影响。
 *
 * 纪律：
 * - 随机种子、队伍、练度、布防、装置使用方式全部写死，不得临时改动；
 * - 数值变了要【有意】更新，并在注释里写清「从多少变成多少、为什么」；
 * - 1-10 的布防与 `chapter1Redesign.test.ts` 的参考解保持一致，改那边记得同步。
 *
 * 冻结接入（霜环 stun → freeze + 25% 物理易伤）后的复测结论：
 * 普通难度逐位未变，突袭晚 1.5 秒 —— 原因不是冻结没生效，而是 0.6 秒窗口里
 * 几乎没有物理伤害落地（霜环自身是法术伤害，卡娜蕾普攻间隔 2.9 秒），
 * 详见 docs/enemies/ch1-boss-audit-1-5-1-10.md 第 11 节。
 * ========================================================================== */

const SEED = 0x5eed;
const STEP = 0.05;

type Dir = 'LEFT' | 'RIGHT' | 'UP' | 'DOWN';
type Placement = { op: string; x: number; y: number; dir: Dir };

const STARTER = {
  vanguard: 'op-basic-vanguard',
  guard: 'op-basic-guard',
  defender: 'op-basic-defender',
  sniper: 'op-basic-sniper',
  caster: 'op-basic-caster',
  medic: 'op-basic-medic',
  supporter: 'op-basic-supporter',
} as const;

/* ---------------------------------------------------------------- 1-10 --- */

// 与 chapter1Redesign.test.ts 的 1-10 参考解同构：北封锁线 (12,1) 铁厨接卡娜蕾，
// 南封锁线 (12,4) 绯椒处理沙丁鱼与辣油炮罐，(6,8) 猎手压底部航路。
const PLAN_1_10: Placement[] = [
  { op: STARTER.vanguard, x: 5, y: 1, dir: 'LEFT' },
  { op: STARTER.defender, x: 12, y: 1, dir: 'LEFT' },
  { op: STARTER.caster, x: 12, y: 0, dir: 'DOWN' },
  { op: STARTER.sniper, x: 6, y: 8, dir: 'UP' },
  { op: 'op-cayenne', x: 12, y: 4, dir: 'LEFT' },
  { op: STARTER.supporter, x: 13, y: 3, dir: 'DOWN' },
  { op: STARTER.medic, x: 14, y: 2, dir: 'LEFT' },
  { op: STARTER.guard, x: 14, y: 4, dir: 'LEFT' },
];

const SQUAD_1_10 = [
  STARTER.vanguard,
  STARTER.defender,
  STARTER.caster,
  STARTER.sniper,
  'op-cayenne',
  STARTER.supporter,
  STARTER.medic,
  STARTER.guard,
];

// 卡娜蕾 32 秒入场，52 秒正好经过热熔开罐器的引爆圈
const DEVICES_1_10 = [{ id: 'dev-ch1-thermal-opener', atSec: 52 }];

/* ---------------------------------------------------------------- AN-03 --- */

// AN-03「极境甜品盛宴」：10×6 要塞，北翼 y1 / 南翼 y3 / 高空 y2 三线，12 人上限。
// 两队各守一条地面线，高台负责覆盖，高空航线交给射手。
const SQUAD_AN03 = [
  'op-croissant',
  STARTER.vanguard,
  'op-pudding',
  STARTER.defender,
  STARTER.guard,
  'op-cayenne',
  STARTER.sniper,
  'op-macaron',
  STARTER.caster,
  'op-blueberry',
  STARTER.medic,
  'op-mint',
];

// 部署顺序按费用从低到高排，避免开局被 19 费的绯椒卡住（这是正常玩家的开局方式，不是刻意最优解）。
const PLAN_AN03: Placement[] = [
  // 北线 y1
  { op: STARTER.vanguard, x: 3, y: 1, dir: 'LEFT' },
  { op: STARTER.sniper, x: 4, y: 0, dir: 'DOWN' },
  { op: 'op-croissant', x: 2, y: 1, dir: 'LEFT' },
  // 食疗师架在 (7,2)，同时够得到两条线的阻挡位
  { op: STARTER.medic, x: 7, y: 2, dir: 'DOWN' },
  { op: STARTER.caster, x: 6, y: 0, dir: 'DOWN' },
  { op: STARTER.guard, x: 6, y: 3, dir: 'LEFT' },
  // 南线 y3
  { op: STARTER.defender, x: 6, y: 1, dir: 'LEFT' },
  { op: 'op-cayenne', x: 3, y: 3, dir: 'LEFT' },
  { op: 'op-macaron', x: 2, y: 2, dir: 'DOWN' },
  { op: 'op-blueberry', x: 5, y: 2, dir: 'DOWN' },
  { op: 'op-mint', x: 4, y: 4, dir: 'UP' },
  { op: 'op-pudding', x: 2, y: 3, dir: 'LEFT' },
];

/** AN-03 推荐等级是精二 Lv20+；1★ 基础干员 eliteMax 只有 1，按精一满级封顶。 */
const AN03_ELITE = 2;

/* ------------------------------------------------------------- 运行器 --- */

function makeGrowth(operatorId: string, elite: number, level: number) {
  const op = OPERATOR_MAP[operatorId];
  const cappedElite = Math.min(elite, getOperatorEliteMax(op)) as 0 | 1 | 2;
  const cappedLevel = Math.min(level, getLevelCap(op, cappedElite));
  return {
    ...createDefaultOperatorGrowth(op),
    elite: cappedElite,
    level: cappedLevel,
  };
}

type Scenario = {
  label: string;
  stage: StageDef;
  squad: string[];
  plan: Placement[];
  devices?: { id: string; atSec: number }[];
  elite: number;
  level: number;
  seconds: number;
  bossIds: string[];
  /** 前排指标盯谁：默认取第一个落位的干员；1-10 要盯接 Boss 的铁厨，必须显式指定 */
  frontline?: string;
};

type Metrics = {
  phase: string;
  elapsed: number;
  life: string;
  kills: number;
  leaks: number;
  wave: number;
  deployed: number;
  bossDown: Record<string, number | 'alive' | 'never'>;
  /** 前排（第一个落位的阻挡位）的最低血量与是否存活到结束 */
  frontlineId: string;
  frontlineMinHp: number;
  frontlineHpAtEnd: number;
};

function run(scenario: Scenario): Metrics {
  const members = scenario.squad.map((id) =>
    buildBattleSquadMember(OPERATOR_MAP[id], makeGrowth(id, scenario.elite, scenario.level)),
  );
  let seed = SEED;
  const engine = new BattleEngine(structuredClone(scenario.stage), members, {
    rng: () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 0x100000000;
    },
  });

  let next = 0;
  let pendingDevices = [...(scenario.devices ?? [])];
  const bossSeen = new Map<string, boolean>();
  const bossDown = new Map<string, number>();
  for (const id of scenario.bossIds) bossSeen.set(id, false);

  let frontlineId = scenario.frontline ?? scenario.plan[0]?.op ?? '';
  let frontlineMinHp = Number.POSITIVE_INFINITY;
  let frontlineHpAtEnd = 0;

  const steps = Math.round(scenario.seconds / STEP);
  for (let i = 0; i < steps && engine.getSnapshot().phase === 'playing'; i += 1) {
    while (next < scenario.plan.length) {
      const step = scenario.plan[next];
      if (engine.getSnapshot().operators.some((op) => op.def.id === step.op)) {
        next += 1;
        continue;
      }
      if (!engine.deployOperator(step.op, step.x, step.y, step.dir)) break;
      next += 1;
    }
    for (const op of engine.getSnapshot().operators) engine.activateSkill(op.instanceId);
    const elapsed = engine.getSnapshot().elapsedTime;
    pendingDevices = pendingDevices.filter((trigger) => {
      if (elapsed < trigger.atSec) return true;
      engine.triggerDevice(trigger.id);
      return false;
    });

    engine.step(STEP);
    const snap = engine.getSnapshot();

    for (const bossId of scenario.bossIds) {
      const alive = snap.enemies.some((enemy) => enemy.def.id === bossId);
      if (alive) bossSeen.set(bossId, true);
      else if (bossSeen.get(bossId) && !bossDown.has(bossId)) bossDown.set(bossId, snap.elapsedTime);
    }

    const frontliner = snap.operators.find((op) => op.def.id === frontlineId);
    if (frontliner) {
      frontlineMinHp = Math.min(frontlineMinHp, frontliner.hp);
      frontlineHpAtEnd = frontliner.hp;
    } else if (frontlineMinHp !== Number.POSITIVE_INFINITY) {
      // 阵亡：快照里已经没有这张卡，血量按 0 记
      frontlineHpAtEnd = 0;
    }
    engine.consumeEvents();
  }

  const snap = engine.getSnapshot();
  const bossRecord: Record<string, number | 'alive' | 'never'> = {};
  for (const bossId of scenario.bossIds) {
    bossRecord[bossId] = bossDown.has(bossId)
      ? Number(bossDown.get(bossId)!.toFixed(1))
      : bossSeen.get(bossId)
        ? 'alive'
        : 'never';
  }

  return {
    phase: snap.phase,
    elapsed: Number(snap.elapsedTime.toFixed(1)),
    life: `${snap.life}/${snap.maxLife}`,
    kills: snap.defeatedEnemies,
    leaks: snap.leakedEnemies,
    wave: snap.currentWave,
    deployed: next,
    bossDown: bossRecord,
    frontlineId,
    frontlineMinHp: Number.isFinite(frontlineMinHp) ? Math.round(frontlineMinHp) : -1,
    frontlineHpAtEnd: Math.round(frontlineHpAtEnd),
  };
}

function report(label: string, m: Metrics, squadSize: number): string {
  const bosses = Object.entries(m.bossDown)
    .map(([id, t]) => `${id.replace('enemy-boss-', '')}=${t}`)
    .join(' ');
  return [
    `${label}`,
    `  种子 0x${SEED.toString(16)} / 步进 ${STEP}s / 结果 ${m.phase}`,
    `  时长 ${m.elapsed}s · 波次 ${m.wave} · 击杀 ${m.kills} · 漏怪 ${m.leaks} · 防线 ${m.life}`,
    `  上场 ${m.deployed}/${squadSize}`,
    `  前排 ${m.frontlineId} 最低 ${m.frontlineMinHp} 结束时 ${m.frontlineHpAtEnd}`,
    `  Boss ${bosses || '-'}`,
  ].join('\n');
}

/* --------------------------------------------------------------- 用例 --- */

describe('冻结迁移基线 — 1-10 与 AN-03', () => {
  it('1-10 普通：参考解零漏通关', () => {
    const m = run({
      label: '1-10 普通',
      stage: CHAPTER1_STAGE_MAP['stage-1-10'],
      squad: SQUAD_1_10,
      plan: PLAN_1_10,
      devices: DEVICES_1_10,
      elite: 0,
      level: 1,
      seconds: 300,
      bossIds: ['enemy-boss-canele'],
      // 前排 = (12,1) 接卡娜蕾的铁厨，不是第一个落位的先锋
      frontline: STARTER.defender,
    });
    console.log(report('1-10 普通', m, SQUAD_1_10.length));

    expect(m.phase).toBe('victory');
    expect(m.leaks).toBe(0);
    expect(m.life).toBe('8/8');
    // M2 霜环改为「500 寒冷累积 → 两发爆条」后，普通难度仍是零漏，
    // 但战斗从 152.6s 变为 156.1s；低温保鲜域从 −30 调整为 −15，
    // 把一部分攻速压制让给寒冷中间态，铁厨最低血由 113 回升到 124。
    expect(m.bossDown['enemy-boss-canele']).toBeTypeOf('number');
    expect(m.bossDown['enemy-boss-canele'] as number).toBeCloseTo(156.1, 1);
    expect(m.frontlineMinHp).toBe(124);
  });

  it('1-10 突袭：参考解通关（已知 1 漏）', () => {
    const m = run({
      label: '1-10 突袭',
      stage: applyChallengeModifier(CHAPTER1_STAGE_MAP['stage-1-10']),
      squad: SQUAD_1_10,
      plan: PLAN_1_10,
      devices: DEVICES_1_10,
      elite: 0,
      level: 1,
      seconds: 300,
      bossIds: ['enemy-boss-canele'],
      frontline: STARTER.defender,
    });
    console.log(report('1-10 突袭', m, SQUAD_1_10.length));

    // M2 后突袭仍是「1 漏 / 5/8 防线」，通关时间保持 126.0s；
    // 寒冷中间态与 2 秒爆条冻结的组合比原来的连续 1.5 秒冻结更宽松，
    // 铁厨最低血从 161 回升到 200，属于机制迁移后的预期变化。
    expect(m.phase).toBe('victory');
    expect(m.leaks).toBe(1);
    expect(m.life).toBe('5/8');
    expect(m.bossDown['enemy-boss-canele'] as number).toBeCloseTo(126, 1);
    expect(m.frontlineMinHp).toBe(200);
  });

  // AN-03 是无尽模式，永远不会 victory —— 只有防线归零才结束。
  // 所以这里锁的是「跑到崩为止的波次 / 击杀 / 漏怪」，不是通关时间。
  // 基线锁定（不是目标值）：这是当前实现的实测结果，改动后若数字变化应当在 PR 里显式说明。
  // 注：M2 敌我双端寒冷→冻结接入后，Lv20 由 3波/19杀 提升至 5波/35杀（76s），Lv90 由 5波/30杀 提升至 9波/62杀（126.6s）。
  it.each([
    ['精二 Lv20（推荐等级下限）', 20, { wave: 5, kills: 35, leaks: 4, deployed: 9 }],
    ['精二 Lv90（当前练度上限）', 90, { wave: 9, kills: 62, leaks: 3, deployed: 9 }],
  ])('AN-03 无尽 @ %s', (label, level, expected) => {
    const stage = ENDLESS_STAGES.find((entry) => entry.code === 'AN-03');
    if (!stage) throw new Error('缺少 AN-03');
    const m = run({
      label: `AN-03 @ ${label}`,
      stage,
      squad: SQUAD_AN03,
      plan: PLAN_AN03,
      elite: AN03_ELITE,
      level,
      seconds: 300,
      bossIds: ['enemy-boss-canele', 'enemy-boss-ringpull'],
    });
    console.log(report(`AN-03 @ ${label}`, m, SQUAD_AN03.length));

    // 当前结论：两档练度仍在第 5~9 波崩线，卡娜蕾（第 12 波）与拉环一次都没出现。
    // 所以 AN-03 目前【不能】用来验证冻结改动，回归以 1-10 为准（AN-03 正式波次校准留给 Phase B M4）。
    expect(m.phase).toBe('defeat');
    expect(m.wave).toBe(expected.wave);
    expect(m.kills).toBe(expected.kills);
    expect(m.leaks).toBe(expected.leaks);
    expect(m.deployed).toBe(expected.deployed);
    expect(m.bossDown['enemy-boss-canele']).toBe('never');
    expect(m.bossDown['enemy-boss-ringpull']).toBe('never');
  });
});
