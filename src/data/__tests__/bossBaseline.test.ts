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
import type { Direction, StageDef } from '../types';
import { BattleEngine } from '../../core/BattleEngine';
import { CHAPTER1_FINALE_REFERENCE } from './chapter1FinaleReference';

const SEED = 0x5eed;
const STEP = 0.05;

type Placement = { op: string; x: number; y: number; dir: Direction };

const STARTER = {
  vanguard: 'op-basic-vanguard',
  defender: 'op-basic-defender',
  sniper: 'op-basic-sniper',
  caster: 'op-basic-caster',
  medic: 'op-basic-medic',
} as const;

/* ---------------------------------------------------------------- AN-03 --- */

// AN-03「极境甜品盛宴」：10×6 要塞，北翼 y1 / 南翼 y3 / 高空 y2 三线，12 人上限。
// 两队各守一条地面线，高台负责覆盖，高空航线交给射手。
const SQUAD_AN03 = [
  'op-croissant',
  STARTER.vanguard,
  'op-pudding',
  STARTER.defender,
  'op-strawberry',
  'op-cayenne',
  STARTER.sniper,
  'op-macaron',
  STARTER.caster,
  'op-blueberry',
  STARTER.medic,
  'op-mint',
];

// 两翼先锋先回费，随后补防空和医疗，主盾在两翼接手 Boss 压力。
const PLAN_AN03: Placement[] = [
  { op: STARTER.vanguard, x: 5, y: 3, dir: 'LEFT' },
  { op: 'op-croissant', x: 5, y: 1, dir: 'LEFT' },
  { op: STARTER.sniper, x: 5, y: 0, dir: 'DOWN' },
  { op: STARTER.medic, x: 7, y: 2, dir: 'LEFT' },
  { op: STARTER.caster, x: 4, y: 2, dir: 'UP' },
  { op: STARTER.defender, x: 4, y: 1, dir: 'LEFT' },
  { op: 'op-pudding', x: 4, y: 3, dir: 'LEFT' },
  { op: 'op-macaron', x: 2, y: 2, dir: 'RIGHT' },
  { op: 'op-strawberry', x: 6, y: 4, dir: 'UP' },
  { op: 'op-blueberry', x: 4, y: 4, dir: 'UP' },
  { op: 'op-cayenne', x: 6, y: 3, dir: 'LEFT' },
  { op: 'op-mint', x: 6, y: 0, dir: 'DOWN' },
];

/** AN-03 推荐精二 Lv20+。无法精二的干员使用自身精英阶段上限，等级同样受各自上限约束。 */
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

type BossMetrics = {
  spawnWave?: number;
  spawnedAt?: number;
  firstKillAt?: number;
  casts: Set<string>;
};

type Metrics = {
  phase: string;
  elapsed: number;
  life: string;
  kills: number;
  leaks: number;
  wave: number;
  deployed: number;
  bosses: Record<string, BossMetrics>;
  frozenHits: { time: number; amount: number; source: string }[];
  /** 跟踪指定前排的最低血量与结束时血量。 */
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
  const bosses = Object.fromEntries(scenario.bossIds.map((id): [string, BossMetrics] => [id, { casts: new Set() }]));
  const frozenHits: Metrics['frozenHits'] = [];
  const frontlineId = scenario.frontline ?? scenario.plan[0].op;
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

    const beforeStep = engine.getSnapshot().operators.find((op) => op.def.id === frontlineId);
    engine.step(STEP);
    const snap = engine.getSnapshot();

    for (const bossId of scenario.bossIds) {
      const boss = bosses[bossId];
      const spawned = snap.enemies.find((enemy) => enemy.def.id === bossId);
      if (spawned && boss.spawnedAt === undefined) {
        boss.spawnWave = spawned.waveIndex ?? 1;
        boss.spawnedAt = Number(snap.elapsedTime.toFixed(1));
      }
      if (snap.defeatedByEnemyId[bossId] > 0 && boss.firstKillAt === undefined) {
        boss.firstKillAt = Number(snap.elapsedTime.toFixed(1));
      }
    }

    const frontliner = snap.operators.find((op) => op.def.id === frontlineId);
    if (frontliner) {
      frontlineMinHp = Math.min(frontlineMinHp, frontliner.hp);
      frontlineHpAtEnd = frontliner.hp;
    } else if (frontlineMinHp !== Number.POSITIVE_INFINITY) {
      // 阵亡：快照里已经没有这张卡，血量按 0 记
      frontlineHpAtEnd = 0;
    }
    for (const event of engine.consumeEvents()) {
      if (event.type === 'enemy_skill' && event.phase === 'cast' && Object.hasOwn(bosses, event.enemyDefId)) {
        bosses[event.enemyDefId].casts.add(event.skillId);
      }
      if (event.type === 'hit' && event.targetId === beforeStep?.instanceId &&
          event.damageType === 'physical' && event.sourceEnemyDefId &&
          beforeStep?.buffs.some(({ effects }) => effects.freeze?.physicalFragile === 0.25) &&
          frontliner?.buffs.some(({ effects }) => effects.freeze?.physicalFragile === 0.25)) {
        frozenHits.push({ time: Number(snap.elapsedTime.toFixed(2)), amount: event.amount, source: event.sourceEnemyDefId });
      }
    }
  }

  const snap = engine.getSnapshot();
  return {
    phase: snap.phase,
    elapsed: Number(snap.elapsedTime.toFixed(1)),
    life: `${snap.life}/${snap.maxLife}`,
    kills: snap.defeatedEnemies,
    leaks: snap.leakedEnemies,
    wave: snap.currentWave,
    deployed: next,
    bosses,
    frontlineId,
    frozenHits,
    frontlineMinHp: Number.isFinite(frontlineMinHp) ? Math.round(frontlineMinHp) : -1,
    frontlineHpAtEnd: Math.round(frontlineHpAtEnd),
  };
}

function report(label: string, m: Metrics, squadSize: number): string {
  const bosses = Object.entries(m.bosses)
    .map(([id, boss]) => `${id.replace('enemy-boss-', '')} 第 ${boss.spawnWave} 波 ${boss.spawnedAt}s 入场 / ${boss.firstKillAt}s 击杀 / ${[...boss.casts].join(', ')}`)
    .join(' ');
  return [
    `${label}`,
    `  种子 0x${SEED.toString(16)} / 步进 ${STEP}s / 结果 ${m.phase}`,
    `  时长 ${m.elapsed}s · 波次 ${m.wave} · 击杀 ${m.kills} · 漏怪 ${m.leaks} · 防线 ${m.life}`,
    `  上场 ${m.deployed}/${squadSize}`,
    `  前排 ${m.frontlineId} 最低 ${m.frontlineMinHp} 结束时 ${m.frontlineHpAtEnd}`,
    `  Boss ${bosses || '-'}`,
    `  冻结期间前排物理命中 ${JSON.stringify(m.frozenHits)}`,
  ].join('\n');
}

/* --------------------------------------------------------------- 用例 --- */

const CANELE = 'enemy-boss-canele';
const RINGPULL = 'enemy-boss-ringpull';

describe('Phase B-1 首领实战基线', () => {
  // 旧普通参考解 152.6s 零漏，击杀 21，铁厨最低 93 HP。
  // 旧突袭精0 Lv1 在 149.2s 漏掉卡娜蕾。沿用同一套首通前编成，突袭参考练度提升至精0 Lv35。
  it.each([
    ['普通 · 精0 Lv1', false, 1, { elapsed: 127, frontlineMinHp: 145, frontlineHpAtEnd: 174 }],
    ['突袭 · 精0 Lv35', true, 35, { elapsed: 134.1, frontlineMinHp: 280, frontlineHpAtEnd: 1138 }],
  ] as const)('1-10 %s：复核北线冻结窗口与通关节奏', (label, challenge, level, expected) => {
    const stage = CHAPTER1_STAGE_MAP['stage-1-10'];
    const m = run({
      ...CHAPTER1_FINALE_REFERENCE,
      stage: challenge ? applyChallengeModifier(stage) : stage,
      elite: 0,
      level,
      seconds: 195,
      bossIds: [CANELE],
      frontline: STARTER.defender,
    });
    console.log(report(`1-10 ${label}`, m, CHAPTER1_FINALE_REFERENCE.squad.length));

    expect(m).toMatchObject({ phase: 'victory', life: '8/8', kills: 22, leaks: 0, deployed: 8, ...expected });
    expect(m.bosses[CANELE]).toMatchObject({ spawnWave: 1, spawnedAt: 32, firstKillAt: expected.elapsed });
    expect(m.frozenHits.map(({ source }) => source)).toEqual(expect.arrayContaining([
      'enemy-can-sardine', 'enemy-can-surstromming', 'enemy-knight',
    ]));
  });

  // 旧阵容只部署 9 人。精二 Lv20 在第 5 波 76.0s 崩线（35 杀）。
  // 精二 Lv90 在第 6 波 92.9s 崩线（48 杀），两档都漏 4、两个 Boss 均未登场。
  it.each([
    ['精二 Lv20（推荐等级下限）', 20, { canele: 157.1, ringpull: 111.3 }],
    ['精二 Lv90（编成内各干员按上限封顶）', 90, { canele: 148.9, ringpull: 110.1 }],
  ] as const)('AN-03 无尽 @ %s', (label, level, expected) => {
    const stage = ENDLESS_STAGES.find((entry) => entry.code === 'AN-03');
    if (!stage) throw new Error('缺少 AN-03');
    const m = run({
      stage,
      squad: SQUAD_AN03,
      plan: PLAN_AN03,
      elite: AN03_ELITE,
      level,
      seconds: 300,
      bossIds: [RINGPULL, CANELE],
    });
    console.log(report(`AN-03 @ ${label}`, m, SQUAD_AN03.length));

    expect(m).toMatchObject({ phase: 'playing', elapsed: 300, life: '5/5', wave: 18, kills: 120, leaks: 0, deployed: 12 });
    expect(m.bosses[RINGPULL]).toMatchObject({ spawnWave: 6, spawnedAt: 94.2, firstKillAt: expected.ringpull });
    expect(m.bosses[CANELE]).toMatchObject({ spawnWave: 8, spawnedAt: 129.3, firstKillAt: expected.canele });
    expect(m.bosses[RINGPULL].casts.has('skill-ringpull-bombardment')).toBe(true);
    expect(m.bosses[CANELE].casts.has('skill-canele-sterile-ring')).toBe(true);
  });
});
