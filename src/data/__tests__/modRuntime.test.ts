import { afterEach, describe, expect, it } from 'vitest';
import { BattleEngine } from '../../core/BattleEngine';
import { HookBus, type BeforeAttackHookContext, type KillHookContext } from '../../core/HookBus';
import { RIG_DEF_REGISTRY } from '../../render/rig/rigRegistry';
import { ARCHETYPE_MAP } from '../archetypes';
import { defaultContentRegistry } from '../contentRegistry';
import { rollGacha } from '../gacha';
import { loadSaveData } from '../saveStore';
import type { DessertModPackage, InstalledModEntry, ModRigConfig, SkillBlockRule, TalentBlockRule } from '../modTypes';
import {
  buildModBattleHooks,
  buildModRigBundleLoader,
  getEffectiveBanners,
  getEffectiveModStages,
  getEffectiveOperatorCatalog,
  hydrateModRigDef,
  syncInstalledModsToRuntime,
  validateModPackage,
} from '../modRuntime';
import {
  compileSkillBlockToSkillDef,
  compileTalentBlockToTalentDef,
  createModOperatorScaffold,
  DEFAULT_MOD_BONES,
  OFFICIAL_MOTION_TEMPLATES,
  OFFICIAL_VFX_PRESETS,
} from '../officialCreationKit';
import { createEmptyStageTemplate } from '../stageEditor';
import type { GachaBannerDef, StageDef } from '../types';

const MOD_ID = 'unit-test-mod';
const OPERATOR_ID = 'op-unit-test-hero';
const RIG_ID = 'rig-unit-test';
const STAGE_ID = 'mod-unit-stage';
const BANNER_ID = 'banner-unit-test';

function createTestEntry(overrides: Partial<InstalledModEntry> = {}): InstalledModEntry {
  const operator = createModOperatorScaffold({
    id: OPERATOR_ID,
    name: '测试甜心',
    codename: 'UNIT_HERO',
    role: 'sniper',
    archetypeId: 'sniper-marksman',
    rarity: 2,
  });
  const rig: ModRigConfig = {
    id: RIG_ID,
    name: '测试骨架',
    codename: 'UNIT_HERO',
    motionTemplateId: OFFICIAL_MOTION_TEMPLATES[0].id,
    vfxPresetId: OFFICIAL_VFX_PRESETS[0].id,
    motionParams: { tempoMultiplier: 1.05, bounceAmplitude: 0.95, swingAmplitude: 1.1 },
    fallbackCutoutId: 'croissant',
    partAssets: { head: 'parts/head.png' },
    expressionAssets: { happy: 'expressions/happy.png' },
  };
  operator.visual.rigId = RIG_ID;
  operator.visual.portraitId = 'unit-hero';

  const banner: GachaBannerDef = {
    id: BANNER_ID,
    name: '测试甜心 UP 池',
    subtitle: '测试卡池',
    description: '仅用于单元测试的 Mod 卡池。',
    poolType: 'rate_up',
    unlockTicketCost: 0,
    singlePullCost: 120,
    tenPullCost: 1000,
    rateUpOperatorIds: [OPERATOR_ID],
    featuredRarity2Ids: [OPERATOR_ID],
    accentColor: '#FDE68A',
  };

  const pkg: DessertModPackage = {
    formatVersion: 1,
    manifest: {
      id: MOD_ID,
      name: '单元测试模组',
      version: '1.0.0',
      author: '测试作者',
      description: '覆盖官方创作套件与 Mod 运行时。',
      entryMode: 'standard_pool',
      permissionLevel: 'standard',
      createdAt: 0,
      updatedAt: 0,
    },
    operators: [operator],
    rigs: [rig],
    banners: [banner],
    stages: [createEmptyStageTemplate(STAGE_ID, 'MOD-UNIT')],
    talentBlocks: {
      [OPERATOR_ID]: [
        {
          id: 'tal-unit-kill',
          name: '击杀回费',
          description: '击杀敌人后回复部署费用。',
          unlockElite: 1,
          effects: {},
          hookTrigger: 'onKill',
          hookCostGain: 4,
        },
        {
          id: 'tal-unit-atk',
          name: '攻击强化',
          description: '攻击前提升本次攻击力。',
          unlockElite: 2,
          effects: { atkPct: 0.05 },
          hookTrigger: 'onBeforeAttack',
          hookBonusAtkPct: 50,
        },
      ],
    },
    assetDataUrls: {
      'unit-hero': 'data:image/png;base64,AAAA',
      'parts/head.png': 'data:image/png;base64,BBBB',
      'expressions/happy.png': 'data:image/png;base64,CCCC',
    },
  };

  return { pkg, enabled: true, installedAt: 0, source: 'zip', ...overrides };
}

afterEach(() => {
  syncInstalledModsToRuntime([]);
});

describe('official creation kit', () => {
  it('ships a full 12-bone default rig and role-aligned presets', () => {
    expect(DEFAULT_MOD_BONES).toHaveLength(12);
    expect(OFFICIAL_MOTION_TEMPLATES.length).toBeGreaterThanOrEqual(6);
    expect(OFFICIAL_VFX_PRESETS.length).toBeGreaterThanOrEqual(5);
  });

  it('compiles a SkillBlockRule into a valid SkillDef', () => {
    const block: SkillBlockRule = {
      id: 'sk-test-burst',
      name: '测试爆裂',
      description: '范围伤害并减速敌人。',
      accentColor: '#F97316',
      trigger: 'manualSkill',
      triggerType: 'manual',
      target: 'aoeEnemies',
      spType: 'auto',
      initSp: 0,
      maxSp: 24,
      duration: 6,
      maxCharges: 2,
      effects: {
        atkMultiplier: 1.8,
        aoeSplashRadius: 1.5,
        slowMultiplier: 0.5,
        slowDuration: 3,
        stunDuration: 1,
        pushForce: 1,
        instantShield: 120,
        defPenFlat: 50,
        maxTargets: 3,
        damageTypeOverride: 'arts',
        resetAttackCooldown: true,
      },
    };

    const skill = compileSkillBlockToSkillDef(block);
    expect(skill.id).toBe(block.id);
    expect(skill.name).toBe(block.name);
    expect(skill.maxCharges).toBe(2);
    expect(skill.resetAttackCooldown).toBe(true);
    expect(skill.effects.atkMultiplier).toBe(1.8);
    expect(skill.effects.aoeSplashRadius).toBe(1.5);
    expect(skill.effects.instantShield).toBe(120);
    expect(skill.effects.defPenFlat).toBe(50);
    expect(skill.effects.maxTargets).toBe(3);
    expect(skill.effects.damageTypeOverride).toBe('arts');
    expect(skill.effects.activationDisplacement).toEqual({ kind: 'push', force: 1 });
    expect(skill.effects.onHitBuff?.effects.moveSpeedMultiplier).toBe(0.5);
    expect(skill.effects.onHitBuff?.effects.stun).toBe(true);
  });

  it('compiles a TalentBlockRule into a valid TalentDef', () => {
    const block: TalentBlockRule = {
      id: 'tal-test',
      name: '测试天赋',
      description: '提升攻击力。',
      unlockElite: 1,
      effects: { atkPct: 0.1, defPct: 0.05 },
    };
    const talent = compileTalentBlockToTalentDef(block);
    expect(talent).toEqual({
      id: 'tal-test',
      name: '测试天赋',
      description: '提升攻击力。',
      unlockElite: 1,
      effects: { atkPct: 0.1, defPct: 0.05 },
    });
  });

  it('creates a scaffold that inherits archetype defaults', () => {
    const operator = createModOperatorScaffold({
      id: 'op-scaffold',
      name: '模板干员',
      codename: 'SCAFFOLD',
      role: 'sniper',
      archetypeId: 'sniper-marksman',
    });
    const archetype = ARCHETYPE_MAP.get('sniper-marksman')!;
    expect(operator.deployType).toBe(archetype.deployType);
    expect(operator.blockCount).toBe(archetype.defaultBlockCount);
    expect(operator.range).toEqual(archetype.defaultRange);
    expect(operator.attackInterval).toBe(archetype.defaultAttackInterval);
    expect(operator.damageType).toBe(archetype.defaultDamageType);
    expect(operator.canTargetAir).toBe(archetype.defaultCanTargetAir);
    expect(operator.skills.length).toBeGreaterThanOrEqual(2);
    expect(operator.rarity).toBe(2);
    expect(operator.visual.motif).toBe('custom');
  });

  it('hydrates a mod rig with default bones and official VFX', () => {
    const rig = createTestEntry().pkg.rigs[0];
    const hydrated = hydrateModRigDef(rig);
    expect(hydrated.id).toBe(RIG_ID);
    expect(hydrated.bones).toHaveLength(12);
    expect(hydrated.projectileStyle).toBe(OFFICIAL_VFX_PRESETS[0].projectileStyle);
    expect(Object.keys(hydrated.clips).length).toBeGreaterThan(0);
    expect(hydrated.variants[0].params).toEqual(rig.motionParams);
    expect(typeof buildModRigBundleLoader(rig, { 'parts/head.png': 'data:image/png;base64,DDDD' })).toBe('function');
  });
});

describe('validateModPackage', () => {
  it('accepts a valid multi-asset Mod package', () => {
    const result = validateModPackage(createTestEntry().pkg);
    expect(result.issues).toEqual([]);
    expect(result.valid).toBe(true);
  });

  it('catches builtin and cross-mod ID conflicts', () => {
    const builtinConflict = createTestEntry().pkg;
    builtinConflict.operators[0].id = 'op-croissant';
    const builtinResult = validateModPackage(builtinConflict);
    expect(builtinResult.valid).toBe(false);
    expect(builtinResult.issues.some(({ code }) => code === 'BUILTIN_OPERATOR_ID_CONFLICT')).toBe(true);

    const existing = createTestEntry();
    existing.pkg.manifest.id = 'other-test-mod';
    const crossModResult = validateModPackage(createTestEntry().pkg, [existing.pkg]);
    expect(crossModResult.valid).toBe(false);
    expect(crossModResult.issues.some(({ code }) => code === 'CROSS_MOD_OPERATOR_ID_CONFLICT')).toBe(true);
  });

  it('bubbles invalid stage validation with prefixed paths', () => {
    const pkg = createTestEntry().pkg;
    pkg.stages[0].initialCost = -5;
    const result = validateModPackage(pkg);
    expect(result.valid).toBe(false);
    const stageIssue = result.issues.find(({ path }) => path?.startsWith('stages[0].'));
    expect(stageIssue).toBeTruthy();
    expect(stageIssue?.severity).toBe('error');
  });

  it('warns for advanced hooks and missing rig references', () => {
    const pkg = createTestEntry().pkg;
    pkg.manifest.permissionLevel = 'advanced_hooks';
    pkg.operators[0].visual.rigId = 'missing-rig';
    pkg.rigs = [];
    const result = validateModPackage(pkg);
    expect(result.valid).toBe(true);
    expect(result.issues).toContainEqual(expect.objectContaining({
      severity: 'warning',
      code: 'ADVANCED_HOOKS_PERMISSION_NOTICE',
    }));
    expect(result.issues).toContainEqual(expect.objectContaining({
      severity: 'warning',
      code: 'MISSING_OPERATOR_RIG',
    }));
  });
});

describe('mod runtime sync', () => {
  it('registers and cleanly removes operators, rigs, stages, and banners', () => {
    const entry = createTestEntry();
    const synced = syncInstalledModsToRuntime([entry]);

    expect(defaultContentRegistry.getOperator(OPERATOR_ID)).toBeTruthy();
    expect(RIG_DEF_REGISTRY[RIG_ID]).toBeTruthy();
    expect(synced.operators.some(({ id }) => id === OPERATOR_ID)).toBe(true);
    expect(synced.stages.some(({ id }) => id === STAGE_ID)).toBe(true);
    expect(synced.banners.some(({ id }) => id === BANNER_ID)).toBe(true);

    const standard = synced.banners.find(({ poolType }) => poolType === 'standard');
    expect(standard?.operatorPoolIds).toContain(OPERATOR_ID);

    expect(getEffectiveOperatorCatalog([entry]).some(({ id }) => id === OPERATOR_ID)).toBe(true);
    expect(getEffectiveModStages([entry]).some(({ id }) => id === STAGE_ID)).toBe(true);

    syncInstalledModsToRuntime([{ ...entry, enabled: false }]);
    expect(defaultContentRegistry.getOperator(OPERATOR_ID)).toBeUndefined();
    expect(RIG_DEF_REGISTRY[RIG_ID]).toBeUndefined();
    expect(getEffectiveBanners([{ ...entry, enabled: false }]).some(({ id }) => id === BANNER_ID)).toBe(false);
    expect(getEffectiveOperatorCatalog([{ ...entry, enabled: false }]).some(({ id }) => id === OPERATOR_ID)).toBe(false);
  });

  it('does not mutate the builtin banner catalogs', () => {
    syncInstalledModsToRuntime([createTestEntry()]);
    const standard = getEffectiveBanners([]).find(({ poolType }) => poolType === 'standard');
    expect(standard?.operatorPoolIds).toBeUndefined();
  });

  it('compiles talentBlocks into working HookBus listeners', () => {
    const entry = createTestEntry();
    const listeners = buildModBattleHooks([entry]);
    expect(listeners).toHaveLength(2);

    const bus = new HookBus();
    for (const listener of listeners) bus.register(listener);

    const killContext = {
      enemy: {},
      sourceOperatorId: OPERATOR_ID,
      cause: 'damage',
    } as unknown as KillHookContext & { costGain?: number };
    bus.emit('onKill', killContext);
    expect(killContext.costGain).toBe(4);

    const attackContext = {
      operator: { def: { id: OPERATOR_ID } },
      target: {},
      atk: 100,
      damageType: 'physical',
    } as unknown as BeforeAttackHookContext;
    bus.emit('onBeforeAttack', attackContext);
    expect(attackContext.atk).toBe(150);
  });

  it('deploys a synced mod operator in BattleEngine for onKill DP gain and rolls it in its custom banner', () => {
    const entry = createTestEntry();
    const synced = syncInstalledModsToRuntime([entry]);
    const modOp = getEffectiveOperatorCatalog([entry]).find(({ id }) => id === OPERATOR_ID);
    expect(modOp).toBeDefined();

    const save = {
      ...loadSaveData(),
      progressionTokens: 2000,
      gachaUnlockTickets: 1,
    };
    const customBanner = synced.banners.find(({ id }) => id === BANNER_ID);
    expect(customBanner).toBeDefined();
    const pull = rollGacha({
      banner: customBanner!,
      save,
      count: 1,
      operatorCatalog: getEffectiveOperatorCatalog([entry]),
      rng: () => 0.2,
    });
    expect(pull.ok).toBe(true);
    if (pull.ok) {
      expect(pull.result.records[0]?.operatorId).toBe(OPERATOR_ID);
    }

    const stage: StageDef = {
      ...createEmptyStageTemplate('mod-live-dp-stage'),
      initialCost: modOp!.cost,
      maxCost: 99,
      costRegenPerSec: 0,
      spawns: [
        {
          id: 'single-ginger',
          enemyId: 'enemy-gingerbread',
          routeId: 'corridor',
          startTime: 0,
          count: 1,
          interval: 5,
        },
      ],
    };

    const engine = new BattleEngine(
      stage,
      [{ operatorId: OPERATOR_ID, overrides: { atkBonus: 3000 } }],
      { externalHooks: synced.hookListeners },
    );
    expect(engine.deployOperator(OPERATOR_ID, 2, 2, 'DOWN')).not.toBeNull();
    expect(engine.getSnapshot().cost).toBe(0);

    for (let i = 0; i < 80; i++) {
      engine.step(0.05);
      if (engine.getSnapshot().defeatedEnemies > 0) break;
    }

    expect(engine.getSnapshot().defeatedEnemies).toBe(1);
    expect(engine.getSnapshot().cost).toBe(4);
  });
});
