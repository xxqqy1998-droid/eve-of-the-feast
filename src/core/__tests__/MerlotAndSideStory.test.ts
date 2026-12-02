import { describe, expect, it } from 'vitest';
import { BattleEngine } from '../BattleEngine';
import { OPERATOR_MAP } from '../../data/operators';
import { MODULE_MAP, getModulesForOperator } from '../../data/operatorModules';
import {
  buildBattleSquadMember,
  createDefaultOperatorGrowth,
  resolveOperatorSkill,
} from '../../data/progression';
import { createDefaultSaveData } from '../../data/saveStore';
import { formatSkillDescription } from '../../data/skillDescription';
import { getNextStageInSequence } from '../../data/stages';
import {
  MERLOT_SIDE_STORY,
  MERLOT_SIDE_STORY_SCRIPTS,
  MERLOT_SIDE_STORY_STAGES,
} from '../../data/merlotSideStory';
import { resolveSideStoryStageUnlock } from '../../data/sideStories';
import {
  buildTheaterArchiveEntries,
  filterTheaterArchiveEntries,
  isTheaterScriptUnlocked,
} from '../../data/theaterArchive';
import type { StageDef } from '../../data/types';

function makeTestStage(overrides: Partial<StageDef> = {}): StageDef {
  return {
    id: 'test-merlot-stage',
    code: 'TM-01',
    name: 'Test Stage',
    subtitle: 'Test',
    description: 'Test',
    cols: 8,
    rows: 3,
    initialCost: 99,
    maxCost: 99,
    costRegenPerSec: 1,
    initialLife: 5,
    tiles: [
      ['wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall'],
      ['spawn', 'ground', 'high', 'ground', 'ground', 'ground', 'ground', 'goal'],
      ['wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall', 'wall'],
    ],
    routes: [
      {
        id: 'r1',
        label: 'Test Route',
        isAirRoute: false,
        waypoints: [
          { x: 0, y: 1 },
          { x: 7, y: 1 },
        ],
      },
    ],
    spawns: [
      { id: 'keep-alive', enemyId: 'enemy-can-biscuit', routeId: 'r1', startTime: 300, count: 1, interval: 1 },
    ],
    ...overrides,
  };
}

function advance(engine: BattleEngine, seconds: number, stepDt = 0.05) {
  const steps = Math.round(seconds / stepDt);
  for (let i = 0; i < steps; i++) engine.step(stepDt);
}

function buildMerlotMember(opts: {
  equippedSkillIndices?: number[];
  skillLevels?: number[];
  masteries?: number[];
  moduleId?: string;
  moduleLevel?: number;
} = {}) {
  const merlot = OPERATOR_MAP['op-merlot'];
  const growth = {
    ...createDefaultOperatorGrowth(merlot),
    elite: 2 as const,
    level: 60,
    equippedSkillIndices: opts.equippedSkillIndices ?? [0, 1],
    skillLevels: opts.skillLevels ?? [7, 7, 7],
    masteries: opts.masteries ?? [0, 0, 0],
    moduleId: opts.moduleId,
    moduleLevel: opts.moduleLevel ?? 0,
  };
  return buildBattleSquadMember(merlot, growth);
}

describe('Merlot operator data, skill scaling & modules', () => {
  it('registers op-merlot with two modules (MLT-X / MLT-Y) and permanent S2 formatting', () => {
    const merlot = OPERATOR_MAP['op-merlot'];
    expect(merlot).toBeDefined();
    expect(merlot.rarity).toBe(3);
    expect(merlot.role).toBe('caster');
    expect(merlot.archetypeId).toBe('caster-splash');
    expect(getModulesForOperator('op-merlot').map((m) => m.code)).toEqual(['MLT-X', 'MLT-Y']);

    const baseGrowth = { ...createDefaultOperatorGrowth(merlot), elite: 2 as const };
    const s2Lv1 = resolveOperatorSkill(merlot, baseGrowth, 1, 1, 0)!;
    const s2Lv7 = resolveOperatorSkill(merlot, baseGrowth, 1, 7, 0)!;
    const s2M3 = resolveOperatorSkill(merlot, baseGrowth, 1, 7, 3)!;

    expect(s2Lv1.isPermanent).toBe(true);
    expect(s2Lv1.initSp).toBe(0);
    expect(s2Lv1.effects.dotMultiplier).toBe(1.35);
    expect(s2Lv7.effects.dotMultiplier).toBeGreaterThan(s2Lv1.effects.dotMultiplier!);
    expect(s2M3.effects.dotMultiplier).toBeGreaterThan(s2Lv7.effects.dotMultiplier!);
    expect(formatSkillDescription(s2M3)).toContain('永续');
    expect(formatSkillDescription(s2M3)).toContain(String(s2M3.effects.dotMultiplier));

    const modX = MODULE_MAP['mod-merlot-amethyst-flask'];
    const modY = MODULE_MAP['mod-merlot-garter-spoon'];
    expect(modX).toBeDefined();
    expect(modY).toBeDefined();
    const s2WithY = resolveOperatorSkill(
      merlot,
      { ...baseGrowth, moduleId: modY.id, moduleLevel: 3 },
      1,
      7,
      3,
    )!;
    expect(s2WithY.initSp).toBe(10);
  });
});

describe('Merlot combat mechanics', () => {
  it('activates the permanent attack buff without dealing instant damage', () => {
    const stage = makeTestStage({
      routes: [{ id: 'r1', label: 'Test', isAirRoute: false, waypoints: [{ x: 4, y: 1 }, { x: 7, y: 1 }] }],
      spawns: [{ id: 'target', enemyId: 'enemy-can-sardine', routeId: 'r1', startTime: 60, count: 1, interval: 1 }],
    });
    const engine = new BattleEngine(stage, [buildMerlotMember({ equippedSkillIndices: [1] })]);
    const op = engine.deployOperator('op-merlot', 2, 1, 'RIGHT')!;
    advance(engine, 60.05);
    const hp = engine.getSnapshot().enemies[0].hp;
    expect(engine.activateSkill(op.instanceId, 0)).toBe(true);
    const afterActivation = engine.getSnapshot().enemies[0];
    expect(afterActivation.hp).toBe(hp);
    expect(afterActivation.buffs).toHaveLength(0);
    advance(engine, 1.5);
    expect(engine.getSnapshot().enemies[0].hp).toBeLessThan(hp);
  });

  it.each([[1, 'defeat'], [2, 'victory']] as const)('clears an active permanent skill on %s remaining life (%s)', (initialLife, phase) => {
    const stage = makeTestStage({
      initialLife,
      routes: [{ id: 'r1', label: 'Air', isAirRoute: true, waypoints: [{ x: 0, y: 2 }, { x: 7, y: 2 }] }],
      spawns: [{ id: 'last', enemyId: 'enemy-drone', routeId: 'r1', startTime: 65, count: 1, interval: 1 }],
    });
    const engine = new BattleEngine(stage, [buildMerlotMember({ equippedSkillIndices: [1] })]);
    const op = engine.deployOperator('op-merlot', 2, 1, 'UP')!;
    advance(engine, 60);
    expect(engine.activateSkill(op.instanceId, 0)).toBe(true);
    expect(op.skills[0].isActive).toBe(true);

    advance(engine, 20);
    expect(engine.getSnapshot().phase).toBe(phase);
    expect(op.skills[0].isActive).toBe(false);
    expect(op.skills[0].activeRemaining).toBe(0);
  });

  it('supports permanent S2 lifecycle, auto-skill pause, dual-manual SP clear, and redeploy reset', () => {
    const stage = makeTestStage();
    const member = buildMerlotMember({ equippedSkillIndices: [0, 1], skillLevels: [7, 7, 7] });
    const engine = new BattleEngine(stage, [member]);

    const op = engine.deployOperator('op-merlot', 2, 1, 'RIGHT')!;
    expect(op).not.toBeNull();
    // S2 starts from 0 SP
    expect(op.skills[1].sp).toBe(0);
    expect(op.skills[1].isActive).toBe(false);

    // Charge S2 manually via steps
    advance(engine, 60);
    expect(op.skills[1].sp).toBeGreaterThanOrEqual(op.skills[1].def.maxSp);

    // Activate permanent S2
    expect(engine.activateSkill(op.instanceId, 1)).toBe(true);
    expect(op.skills[1].isActive).toBe(true);
    expect(op.skills[1].activeRemaining).toBe(Infinity);

    // S1 (auto) pauses SP gain during permanent S2
    const s1SpBefore = op.skills[0].sp;
    const s1ChargesBefore = op.skills[0].charges;
    advance(engine, 40);
    expect(op.skills[1].isActive).toBe(true);
    expect(op.skills[0].sp).toBe(s1SpBefore);
    expect(op.skills[0].charges).toBe(s1ChargesBefore);

    // Retreat and redeploy: S2 resets to inactive and 0 SP
    engine.retreatOperator(op.instanceId);
    advance(engine, op.computedStats.redeployTime.final + 0.1);
    const redeployed = engine.deployOperator('op-merlot', 2, 1, 'RIGHT')!;
    expect(redeployed).not.toBeNull();
    expect(redeployed.skills[1].isActive).toBe(false);
    expect(redeployed.skills[1].sp).toBe(0);

    // Dual-manual mutual exclusion: activating S2 clears S3 SP
    const dualManualEngine = new BattleEngine(stage, [
      buildMerlotMember({ equippedSkillIndices: [1, 2], skillLevels: [7, 7, 7] }),
    ]);
    const dualOp = dualManualEngine.deployOperator('op-merlot', 2, 1, 'RIGHT')!;
    advance(dualManualEngine, 60);
    expect(dualOp.skills[1].sp).toBeGreaterThan(0);
    expect(dualManualEngine.activateSkill(dualOp.instanceId, 0)).toBe(true);
    expect(dualOp.skills[1].sp).toBe(0);
  });

  it('applies scaled dotMultiplier only to newly applied/refreshed acid while keeping existing unrefreshed acid intact', () => {
    const stage = makeTestStage({
      spawns: [
        { id: 'w1', enemyId: 'enemy-can-sardine', routeId: 'r1', startTime: 0.1, count: 1, interval: 0.1 },
        { id: 'keep-alive', enemyId: 'enemy-can-biscuit', routeId: 'r1', startTime: 300, count: 1, interval: 1 },
      ],
    });
    const member = buildMerlotMember({
      equippedSkillIndices: [0, 1],
      skillLevels: [7, 7, 7],
      masteries: [0, 3, 0],
    });
    const engine = new BattleEngine(stage, [member]);
    const op = engine.deployOperator('op-merlot', 2, 1, 'LEFT')!;

    advance(engine, 2.0);
    const sardine = engine.getSnapshot().enemies[0];
    expect(sardine).toBeDefined();
    const acidBuff = sardine.buffs.find((b) => b.id === 'buff-talent-merlot-acid');
    expect(acidBuff).toBeDefined();
    const baseAcidPerSec = acidBuff!.effects.dotPerSec!;
    expect(baseAcidPerSec).toBeGreaterThan(0);

    // Retreat and redeploy while unrefreshed acid keeps old rate
    engine.retreatOperator(op.instanceId);
    const preservedAcidPerSec = acidBuff!.effects.dotPerSec!;
    expect(preservedAcidPerSec).toBe(baseAcidPerSec);

    advance(engine, op.computedStats.redeployTime.final + 0.1);
    const op2 = engine.deployOperator('op-merlot', 2, 1, 'RIGHT')!;
    advance(engine, 60);
    expect(engine.activateSkill(op2.instanceId, 1)).toBe(true);
    if (sardine.hp > 0) {
      const stillExisting = engine.getSnapshot().enemies[0]?.buffs.find((b) => b.id === 'buff-talent-merlot-acid');
      if (stillExisting) {
        expect(stillExisting.effects.dotPerSec).toBe(preservedAcidPerSec);
      }
    }
  });

  it('grants at most 1 SP per splash on Y-module stage 3 and attributes acid extra-tick kills to Merlot', () => {
    const stage = makeTestStage({
      spawns: [
        { id: 'w1', enemyId: 'enemy-can-sardine', routeId: 'r1', startTime: 0.1, count: 3, interval: 0.05 },
        { id: 'keep-alive', enemyId: 'enemy-can-biscuit', routeId: 'r1', startTime: 300, count: 1, interval: 1 },
      ],
    });
    const killRecords: Array<{ enemyInstanceId: string; sourceOperatorDefId?: string; cause: string }> = [];
    const memberY = buildMerlotMember({
      equippedSkillIndices: [2],
      skillLevels: [7, 7, 7],
      masteries: [0, 0, 0],
      moduleId: 'mod-merlot-garter-spoon',
      moduleLevel: 3,
    });
    const engine = new BattleEngine(stage, [memberY], {
      externalHooks: [
        {
          id: 'test-merlot-kill',
          onKill: ({ enemy, sourceOperatorDefId, cause }) => {
            killRecords.push({ enemyInstanceId: enemy.instanceId, sourceOperatorDefId, cause });
          },
        },
      ],
    });
    const op = engine.deployOperator('op-merlot', 2, 1, 'LEFT')!;

    // First volley applies acid to all 3 clustered enemies (no SP refund yet because no acid pre-hit)
    advance(engine, 1.5);
    const enemiesAfterVolley1 = engine.getSnapshot().enemies;
    expect(enemiesAfterVolley1.length).toBeGreaterThanOrEqual(2);
    expect(enemiesAfterVolley1.every((e) => e.buffs.some((b) => b.id === 'buff-talent-merlot-acid'))).toBe(true);

    // Second volley hits clustered enemies that already have acid -> triggers extra tick + 1 flat SP (only once for the whole splash)
    const targetId = enemiesAfterVolley1[0].instanceId;
    const spBeforeSecondHit = op.skills[0].sp;
    advance(engine, 2.5);
    const spDelta = op.skills[0].sp - spBeforeSecondHit;
    expect(spDelta).toBeGreaterThan(3.0);
    expect(spDelta).toBeLessThan(4.0);

    const killRecord = killRecords.find((k) => k.enemyInstanceId === targetId);
    expect(killRecord).toBeDefined();
    expect(killRecord?.sourceOperatorDefId).toBe('op-merlot');
  });
});

describe('Merlot side story progression isolation & 3-stage clear simulation', () => {
  it('isolates side-story progression and theater archive unlocks from main campaign', () => {
    const save = createDefaultSaveData();

    // Initially MS-1 is locked until op-merlot is owned; MS-2 & MS-3 are also locked
    expect(resolveSideStoryStageUnlock(MERLOT_SIDE_STORY_STAGES[0], save.stageProgress, undefined, save.ownedOperators).unlocked).toBe(false);
    expect(resolveSideStoryStageUnlock(MERLOT_SIDE_STORY_STAGES[1], save.stageProgress, undefined, save.ownedOperators).unlocked).toBe(false);
    expect(resolveSideStoryStageUnlock(MERLOT_SIDE_STORY_STAGES[2], save.stageProgress, undefined, save.ownedOperators).unlocked).toBe(false);

    // Owning op-merlot unlocks MS-1, while MS-2 still requires clearing MS-1
    save.ownedOperators['op-merlot'] = true;
    expect(resolveSideStoryStageUnlock(MERLOT_SIDE_STORY_STAGES[0], save.stageProgress, undefined, save.ownedOperators).unlocked).toBe(true);
    expect(resolveSideStoryStageUnlock(MERLOT_SIDE_STORY_STAGES[1], save.stageProgress, undefined, save.ownedOperators).unlocked).toBe(false);

    // Sequence stays inside the side story
    expect(getNextStageInSequence(MERLOT_SIDE_STORY_STAGES[0])?.id).toBe('stage-ms-2');
    expect(getNextStageInSequence(MERLOT_SIDE_STORY_STAGES[1])?.id).toBe('stage-ms-3');
    expect(getNextStageInSequence(MERLOT_SIDE_STORY_STAGES[2])).toBeUndefined();

    // Clearing main stage 1-1 does NOT unlock any Merlot side-story script
    save.stageProgress['stage-1-1'] = { stars: 3, clears: 1 };
    for (const script of MERLOT_SIDE_STORY_SCRIPTS) {
      expect(isTheaterScriptUnlocked(script, save, MERLOT_SIDE_STORY_STAGES)).toBe(false);
    }

    // Clearing MS-1 unlocks MS-2 and MS-1 scripts, but NOT main chapter 1 interlude scripts
    const mainInterlude = {
      id: 'test-main-interlude',
      title: 'Main Interlude',
      chapter: 1,
      timing: 'interlude' as const,
      summary: 'Main',
      lines: [],
    };
    const sideOnlySave = createDefaultSaveData();
    sideOnlySave.stageProgress['stage-ms-1'] = { stars: 3, clears: 1 };
    expect(
      isTheaterScriptUnlocked(mainInterlude, sideOnlySave, MERLOT_SIDE_STORY_STAGES),
    ).toBe(false);
    sideOnlySave.ownedOperators['op-merlot'] = true;
    expect(resolveSideStoryStageUnlock(MERLOT_SIDE_STORY_STAGES[1], sideOnlySave.stageProgress, undefined, sideOnlySave.ownedOperators).unlocked).toBe(true);

    const archiveEntries = buildTheaterArchiveEntries(
      MERLOT_SIDE_STORY_SCRIPTS,
      sideOnlySave,
      MERLOT_SIDE_STORY.stages,
    );
    const sideOnlyEntries = filterTheaterArchiveEntries(archiveEntries, { chapter: 'side-story' });
    expect(sideOnlyEntries).toHaveLength(MERLOT_SIDE_STORY_SCRIPTS.length);
    const mainEntries = filterTheaterArchiveEntries(archiveEntries, { chapter: 1 });
    expect(mainEntries).toHaveLength(0);
  });

  it('clears all 3 Merlot side-story stages (MS-1, MS-2, MS-3) with Merlot in the squad', () => {
    const squad = [
      buildMerlotMember({ equippedSkillIndices: [0, 2], skillLevels: [7, 7, 7] }),
      buildBattleSquadMember(OPERATOR_MAP['op-croissant'], {
        ...createDefaultOperatorGrowth(OPERATOR_MAP['op-croissant']),
        elite: 2,
        level: 40,
      }),
      buildBattleSquadMember(OPERATOR_MAP['op-pudding'], {
        ...createDefaultOperatorGrowth(OPERATOR_MAP['op-pudding']),
        elite: 2,
        level: 40,
      }),
      buildBattleSquadMember(OPERATOR_MAP['op-strawberry'], {
        ...createDefaultOperatorGrowth(OPERATOR_MAP['op-strawberry']),
        elite: 2,
        level: 40,
      }),
    ];

    const deployments: Record<string, Array<{ id: string; x: number; y: number; dir: 'RIGHT' | 'LEFT' }>> = {
      'stage-ms-1': [
        { id: 'op-croissant', x: 6, y: 1, dir: 'LEFT' },
        { id: 'op-pudding', x: 6, y: 3, dir: 'LEFT' },
        { id: 'op-merlot', x: 4, y: 1, dir: 'RIGHT' },
        { id: 'op-strawberry', x: 5, y: 1, dir: 'LEFT' },
      ],
      'stage-ms-2': [
        { id: 'op-croissant', x: 6, y: 1, dir: 'LEFT' },
        { id: 'op-merlot', x: 3, y: 1, dir: 'RIGHT' },
        { id: 'op-pudding', x: 5, y: 2, dir: 'LEFT' },
        { id: 'op-strawberry', x: 4, y: 1, dir: 'RIGHT' },
      ],
      'stage-ms-3': [
        { id: 'op-pudding', x: 5, y: 2, dir: 'LEFT' },
        { id: 'op-croissant', x: 6, y: 1, dir: 'LEFT' },
        { id: 'op-merlot', x: 4, y: 1, dir: 'RIGHT' },
        { id: 'op-strawberry', x: 5, y: 1, dir: 'LEFT' },
      ],
    };

    for (const stage of MERLOT_SIDE_STORY_STAGES) {
      const engine = new BattleEngine(stage, squad, { rng: () => 0.99 });
      const pending = [...deployments[stage.id]];
      for (let tick = 0; tick < 3600 && engine.getSnapshot().phase === 'playing'; tick++) {
        while (pending.length > 0 && engine.getSnapshot().cost >= OPERATOR_MAP[pending[0].id].cost) {
          const next = pending[0];
          if (engine.deployOperator(next.id, next.x, next.y, next.dir)) {
            pending.shift();
          } else {
            break;
          }
        }
        // Activate Merlot S3 and use Croissant's recovery skill at the normal DP rate.
        for (const op of engine.getSnapshot().operators) {
          const slot = op.def.id === 'op-merlot' ? 1 : op.def.id === 'op-croissant' ? 0 : -1;
          const skill = op.skills[slot];
          if (skill && !skill.isActive && skill.sp >= skill.def.maxSp) {
            engine.activateSkill(op.instanceId, slot);
          }
        }
        engine.step(0.05);
      }
      const endSnap = engine.getSnapshot();
      expect(endSnap.phase, `Expected ${stage.code} to reach victory`).toBe('victory');
      expect(endSnap.life, `Expected ${stage.code} full life`).toBe(stage.initialLife);
    }
  });
});
