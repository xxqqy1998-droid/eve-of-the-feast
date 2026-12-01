import { describe, expect, it } from 'vitest';
import { BattleEngine } from '../../core/BattleEngine';
import { CHAPTER1_STAGE_MAP } from '../chapter1Stages';
import { formatSkillDescription } from '../skillDescription';
import { OPERATOR_MAP, OPERATORS } from '../operators';
import {
  OPERATOR_MODULES,
  MODULE_MAP,
  applyModuleToSkill,
  collectModuleStatModifiers,
  describeModuleStage,
  formatModuleSkillTweak,
  formatModuleStatDelta,
  getActiveModuleStages,
  getModulesForOperator,
  getOperatorModule,
  hasOperatorModules,
  isSkillModuleEnhanced,
  resolveActiveModule,
  resolveSelectedModule,
} from '../operatorModules';
import {
  buildBattleSquadMember,
  buildGrowthModifiers,
  createDefaultOperatorGrowth,
  equipModule,
  performModuleEquip,
} from '../progression';
import type { GameSaveData } from '../saveStore';
import type { OperatorDef, OperatorGrowthState } from '../types';

const MODULE_OPERATORS = ['op-croissant', 'op-strawberry', 'op-macaron', 'op-pudding', 'op-blueberry', 'op-mint', 'op-sera', 'op-cayenne'] as const;

function op(id: string): OperatorDef {
  const found = OPERATOR_MAP[id];
  if (!found) throw new Error(`missing operator ${id}`);
  return found;
}

function e2Growth(operatorId: string, overrides: Partial<OperatorGrowthState> = {}): OperatorGrowthState {
  return { ...createDefaultOperatorGrowth(op(operatorId)), elite: 2, level: 80, ...overrides };
}

function emptySave(operatorId: string, growth: OperatorGrowthState): GameSaveData {
  return {
    ownedOperators: { [operatorId]: true },
    operatorGrowth: { [operatorId]: growth },
    materialInventory: {},
  } as unknown as GameSaveData;
}

describe('Stage 25 · 干员模组数据完整性', () => {
  it('每个模组都绑定真实干员，且 id 全局唯一', () => {
    const seen = new Set<string>();
    for (const module of OPERATOR_MODULES) {
      expect(seen.has(module.id), `duplicate module id ${module.id}`).toBe(false);
      seen.add(module.id);
      expect(OPERATOR_MAP[module.operatorId], `unknown operator ${module.operatorId}`).toBeTruthy();
      expect(MODULE_MAP[module.id]).toBe(module);
    }
    expect(OPERATOR_MODULES).toHaveLength(18);
  });

  it('模组覆盖 6 名中坚 + 2 名精英，精英各两条分支', () => {
    for (const operatorId of MODULE_OPERATORS) {
      expect(hasOperatorModules(operatorId), operatorId).toBe(true);
    }
    expect(getModulesForOperator('op-sera').map((m) => m.code)).toEqual(['SER-X', 'SER-Y']);
    expect(getModulesForOperator('op-cayenne').map((m) => m.code)).toEqual(['CYN-X', 'CYN-Y']);
    for (const operatorId of ['op-croissant', 'op-strawberry', 'op-macaron', 'op-pudding', 'op-blueberry', 'op-mint']) {
      expect(getModulesForOperator(operatorId), operatorId).toHaveLength(1);
    }
  });

  it('三阶阶梯齐全，且每一阶都带来数值或机制收益', () => {
    for (const module of OPERATOR_MODULES) {
      expect(module.stages.map((stage) => stage.level)).toEqual([1, 2, 3]);
      for (const stage of module.stages) {
        const hasStats =
          !!stage.stats && Object.values(stage.stats).some((value) => typeof value === 'number' && value !== 0);
        const hasEffect = !!stage.talentBoost || (stage.skillTweaks ?? []).length > 0;
        expect(hasStats || hasEffect, `${module.code} Lv${stage.level} 空阶`).toBe(true);
        expect(stage.title.length).toBeGreaterThan(0);
        expect(stage.description.length).toBeGreaterThan(8);
      }
      // 第三阶必须同时提供天赋呼应 + 数值，才能体现「基础数值提升 + 特殊效果」。
      const third = module.stages[2];
      expect(third.stats, `${module.code} 三阶缺数值`).toBeTruthy();
      expect(third.talentBoost, `${module.code} 三阶缺天赋呼应`).toBeTruthy();
    }
  });

  it('天赋呼应指向该干员真实存在的天赋', () => {
    for (const module of OPERATOR_MODULES) {
      const operator = op(module.operatorId);
      for (const stage of module.stages) {
        if (!stage.talentBoost) continue;
        const talent = (operator.talents ?? []).find((entry) => entry.id === stage.talentBoost?.talentId);
        expect(talent, `${module.code} Lv${stage.level} 天赋 id 无效`).toBeTruthy();
        // 模组在精英 2 解锁，天赋呼应不会更晚生效（unlockElite 可能是 0/1/2）
        expect(talent!.unlockElite, `${module.code} 天赋解锁阶段异常`).toBeLessThanOrEqual(2);
      }
    }
  });

  it('技能改写指向该干员真实存在的技能', () => {
    for (const module of OPERATOR_MODULES) {
      const operator = op(module.operatorId);
      const skillIds = new Set(operator.skills.map((skill) => skill.id));
      for (const stage of module.stages) {
        for (const tweak of stage.skillTweaks ?? []) {
          expect(skillIds.has(tweak.skillId), `${module.code} 技能 id 无效: ${tweak.skillId}`).toBe(true);
        }
      }
    }
  });

  it('每个模组至少改写一个技能，保证与技能形成呼应', () => {
    for (const module of OPERATOR_MODULES) {
      const tweakCount = module.stages.flatMap((stage) => stage.skillTweaks ?? []).length;
      expect(tweakCount, `${module.code} 未改写任何技能`).toBeGreaterThan(0);
      expect(module.resonance.length).toBeGreaterThan(0);
      expect(module.branch.length).toBeGreaterThan(0);
    }
  });
});

describe('Stage 25 · 模组解锁与分支解析', () => {
  it('moduleLevel 为 0 时不激活模组，也不产生任何修正', () => {
    const growth = e2Growth('op-croissant', { moduleLevel: 0 });
    expect(resolveActiveModule('op-croissant', growth)).toBeUndefined();
    expect(collectModuleStatModifiers(op('op-croissant'), growth)).toEqual([]);
    // 面板仍能拿到「已选中」的分支用于展示
    expect(resolveSelectedModule('op-croissant', growth)?.code).toBe('CRS-X');
  });

  it('未指定 moduleId 时默认落到第一条分支', () => {
    expect(getOperatorModule('op-sera')?.code).toBe('SER-X');
    expect(getOperatorModule('op-sera', 'mod-sera-ledger-ruler')?.code).toBe('SER-Y');
    expect(getOperatorModule('op-sera', 'not-a-module')).toBeUndefined();
    expect(getOperatorModule('op-nobody')).toBeUndefined();
  });

  it('getActiveModuleStages 按等级截断并夹紧到 0..3', () => {
    const module = MODULE_MAP['mod-croissant-caramel-base'];
    expect(getActiveModuleStages(module, 0)).toHaveLength(0);
    expect(getActiveModuleStages(module, 1)).toHaveLength(1);
    expect(getActiveModuleStages(module, 2)).toHaveLength(2);
    expect(getActiveModuleStages(module, 3)).toHaveLength(3);
    expect(getActiveModuleStages(module, 9)).toHaveLength(3);
    expect(getActiveModuleStages(module, -4)).toHaveLength(0);
    expect(getActiveModuleStages(module, 1.9)).toHaveLength(1);
  });
});

describe('Stage 25 · 模组数值聚合', () => {
  it('数值阶梯逐阶累加，来源标记为 module', () => {
    const operator = op('op-pudding');
    const growth = e2Growth('op-pudding', { moduleLevel: 3 });
    const modifiers = collectModuleStatModifiers(operator, growth);
    expect(modifiers.length).toBeGreaterThan(0);
    expect(modifiers.every((entry) => entry.sourceKind === 'module')).toBe(true);
    expect(modifiers.every((entry) => entry.sourceLabel === '模组「千层压膜架」')).toBe(true);

    const defFlat = modifiers.filter((entry) => entry.stat === 'def' && entry.flat).reduce((sum, entry) => sum + (entry.flat ?? 0), 0);
    // Lv1 +45 / Lv2 +70 / Lv3 +25
    expect(defFlat).toBe(140);
    const hpFlat = modifiers.filter((entry) => entry.stat === 'maxHp' && entry.flat).reduce((sum, entry) => sum + (entry.flat ?? 0), 0);
    expect(hpFlat).toBe(150 + 220);
    const blockFlat = modifiers.filter((entry) => entry.stat === 'blockCount').reduce((sum, entry) => sum + (entry.flat ?? 0), 0);
    expect(blockFlat).toBe(1);
  });

  it('天赋呼应只在天赋已解锁后生效', () => {
    const operator = op('op-croissant');
    const third = e2Growth('op-croissant', { moduleLevel: 3 });
    const withTalent = collectModuleStatModifiers(operator, third).filter((entry) => entry.stat === 'def' && entry.additivePct);
    expect(withTalent).toHaveLength(1);
    expect(withTalent[0].additivePct).toBeCloseTo(0.06);

    // 精英 1 阶段：模组本身无法升级，也不应吃到天赋强化
    const e1 = { ...third, elite: 1 as const };
    expect(collectModuleStatModifiers(operator, e1)).toEqual([]);
  });

  it('数值修正真正进入 buildGrowthModifiers（并替换旧的通用 2.5%/阶）', () => {
    const operator = op('op-macaron');
    const growth = e2Growth('op-macaron', { moduleLevel: 1 });
    const modifiers = buildGrowthModifiers(operator, growth);
    const moduleMods = modifiers.filter((entry) => entry.sourceKind === 'module');
    expect(moduleMods.length).toBeGreaterThan(0);
    // Lv1 是 atk+30 / aspd+5，不应再出现旧的 atk/def 各 2.5%
    expect(moduleMods.some((entry) => entry.stat === 'atk' && entry.flat === 30)).toBe(true);
    expect(moduleMods.some((entry) => entry.stat === 'aspd' && entry.flat === 5)).toBe(true);
    expect(moduleMods.every((entry) => entry.additivePct !== 0.025)).toBe(true);
  });

  it('没有专属模组的干员保留通用模组加成，避免回归', () => {
    // 当前 rarity≥2 的干员都已有专属模组，这里用合成干员覆盖「尚无模组」的兜底分支。
    const plain = {
      id: 'op-synthetic-plain',
      name: '合成测试干员',
      codename: 'synthetic',
      title: '测试',
      role: 'vanguard',
      deployType: 'ground',
      cost: 12,
      redeployTime: 18,
      blockCount: 2,
      maxHp: 1200,
      atk: 300,
      def: 200,
      res: 0,
      attackInterval: 1.1,
      attackWindup: 0.3,
      damageType: 'physical',
      canTargetAir: false,
      range: [{ dx: 0, dy: 0 }],
      skills: [],
      rarity: 2,
    } as unknown as OperatorDef;
    expect(hasOperatorModules(plain.id)).toBe(false);

    const growth = { ...createDefaultOperatorGrowth(plain), elite: 2 as const, level: 80, moduleLevel: 2 };
    const moduleMods = buildGrowthModifiers(plain, growth).filter((entry) => entry.sourceKind === 'module');
    expect(moduleMods.some((entry) => entry.stat === 'atk' && entry.additivePct === 0.05)).toBe(true);
    expect(moduleMods.some((entry) => entry.stat === 'def' && entry.additivePct === 0.05)).toBe(true);

    // 有专属模组的干员走模组数据，不再吃通用加成
    const withModule = Object.values(OPERATOR_MAP).find((operator) => hasOperatorModules(operator.id))!;
    const customMods = buildGrowthModifiers(
      withModule,
      { ...createDefaultOperatorGrowth(withModule), elite: 2, level: 80, moduleLevel: 2 },
    ).filter((entry) => entry.sourceKind === 'module');
    expect(customMods.some((entry) => entry.additivePct === 0.05)).toBe(false);
    expect(OPERATORS.length).toBeGreaterThan(OPERATOR_MODULES.length);
  });
});

describe('Stage 25 · 模组技能改写', () => {
  it('改写护盾型技能：护盾量与时长为加法叠加', () => {
    const operator = op('op-croissant');
    const base = operator.skills.find((skill) => skill.id === 'sk-butter-guard');
    expect(base).toBeTruthy();
    const module = MODULE_MAP['mod-croissant-caramel-base'];
    const enhanced = applyModuleToSkill(base!, module, 3);
    expect(enhanced.effects.selfBuff?.effects.shieldAmount).toBe((base!.effects.selfBuff?.effects.shieldAmount ?? 0) + 120);
    expect(enhanced.duration).toBe(base!.duration + 1);
    expect(enhanced.effects.selfBuff?.duration).toBe((base!.effects.selfBuff?.duration ?? 0) + 1);
    // 未到三阶时不改写
    const lv2 = applyModuleToSkill(base!, module, 2);
    expect(lv2.effects.selfBuff?.effects.shieldAmount).toBe(base!.effects.selfBuff?.effects.shieldAmount);
    expect(lv2.duration).toBe(base!.duration);
  });

  it('改写目标数/倍率型技能，并且不污染原始技能对象', () => {
    const operator = op('op-macaron');
    const base = operator.skills.find((skill) => skill.id === 'sk-sugar-burst');
    expect(base).toBeTruthy();
    const snapshot = JSON.stringify(base);
    const enhanced = applyModuleToSkill(base!, MODULE_MAP['mod-macaron-sour-lens'], 3);
    expect(enhanced.effects.atkMultiplier).toBeCloseTo((base!.effects.atkMultiplier ?? 1) + 0.15, 3);
    expect(JSON.stringify(base)).toBe(snapshot);
  });

  it('命中附加类改写会合并成一条 Buff（取最长持续、最低移速）', () => {
    const operator = op('op-blueberry');
    const module = MODULE_MAP['mod-blueberry-cocoa-crucible'];
    const enhanced = operator.skills.map((skill) => applyModuleToSkill(skill, module, 3));
    const buffed = enhanced.filter((skill) => skill.effects.onHitBuff);
    expect(buffed.length).toBeGreaterThan(0);
    for (const skill of buffed) {
      const duration = skill.effects.onHitBuff!.duration;
      expect(duration).toBeGreaterThan(0);
    }
  });

  it('isSkillModuleEnhanced 只标记被改写的技能', () => {
    const module = MODULE_MAP['mod-macaron-sour-lens'];
    expect(isSkillModuleEnhanced(module, 'sk-sugar-burst', 3)).toBe(true);
    expect(isSkillModuleEnhanced(module, 'sk-sugar-burst', 2)).toBe(false);
    expect(isSkillModuleEnhanced(module, 'sk-macaron-paired-skewers', 3)).toBe(true);
    expect(isSkillModuleEnhanced(module, 'sk-does-not-exist', 3)).toBe(false);
  });

  it('buildBattleSquadMember 在专精缩放之后再叠加模组改写', () => {
    const operator = op('op-croissant');
    // 可颂的技能槽 #1 是「黄油旋风护盾」（selfBuff 护盾 420 / 7 秒）
    const growth = e2Growth('op-croissant', {
      moduleLevel: 3,
      equippedSkillIndices: [1],
      skillLevels: [1, 7],
      masteries: [0, 3],
    });
    const withoutModule = e2Growth('op-croissant', {
      moduleLevel: 0,
      equippedSkillIndices: [1],
      skillLevels: [1, 7],
      masteries: [0, 3],
    });
    const withModule = buildBattleSquadMember(operator, growth);
    const baseline = buildBattleSquadMember(operator, withoutModule);
    const enhanced = withModule.equippedSkills![0];
    const base = baseline.equippedSkills![0];
    expect(enhanced.id).toBe('sk-butter-guard');
    expect(enhanced.effects.selfBuff?.effects.shieldAmount).toBe((base.effects.selfBuff?.effects.shieldAmount ?? 0) + 120);
    expect(enhanced.effects.selfBuff?.duration).toBe((base.effects.selfBuff?.duration ?? 0) + 1);
    expect(enhanced.duration).toBe(base.duration + 1);
    // 专精缩放仍然生效（护盾值随专精提升，模组在其之上再追加）
    expect(base.effects.selfBuff?.effects.shieldAmount).toBeGreaterThan(420);
  });

  it('实战部署时使用所选模组分支的三技能效果', () => {
    const operator = op('op-cayenne');
    const growth = e2Growth(operator.id, { moduleLevel: 3, equippedSkillIndices: [2] });
    const stage = { ...CHAPTER1_STAGE_MAP['stage-1-1'], initialCost: 120 };
    const defaultEngine = new BattleEngine(stage, [buildBattleSquadMember(operator, growth)]);
    const alternateEngine = new BattleEngine(stage, [buildBattleSquadMember(operator, {
      ...growth, moduleId: 'mod-cayenne-tasting-chopsticks',
    })]);
    const baseSkill = defaultEngine.deployOperator(operator.id, 4, 1, 'LEFT')?.skills[0]?.def;
    const enhancedSkill = alternateEngine.deployOperator(operator.id, 4, 1, 'LEFT')?.skills[0]?.def;

    expect(baseSkill).toMatchObject({ id: 'sk-cayenne-ring-of-fire', effects: { maxTargets: 3 } });
    expect(enhancedSkill).toMatchObject({
      id: 'sk-cayenne-ring-of-fire', duration: (baseSkill?.duration ?? 0) + 2, effects: { maxTargets: 4 },
    });
  });
});

describe('Stage 25 · 分支切换事务', () => {
  it('精英干员可在两条分支间切换，且模组等级保留', () => {
    const growth = e2Growth('op-sera', { moduleLevel: 2 });
    const switched = equipModule(op('op-sera'), growth, 'mod-sera-ledger-ruler');
    expect(switched?.moduleId).toBe('mod-sera-ledger-ruler');
    expect(switched?.moduleLevel).toBe(2);
    expect(resolveActiveModule('op-sera', switched!)?.code).toBe('SER-Y');
  });

  it('切到同一条分支返回 null（无变化）', () => {
    const growth = e2Growth('op-sera', { moduleLevel: 2 });
    expect(equipModule(op('op-sera'), growth, 'mod-sera-ballast-hammer')).toBeNull();
    expect(equipModule(op('op-sera'), growth, undefined)).toBeNull();
  });

  it('未解锁模组 / 未精英 2 / 单分支 / 未知干员 都不能切换', () => {
    expect(equipModule(op('op-sera'), e2Growth('op-sera', { moduleLevel: 0 }), 'mod-sera-ledger-ruler')).toBeNull();
    expect(equipModule(op('op-sera'), { ...e2Growth('op-sera', { moduleLevel: 3 }), elite: 1 }, 'mod-sera-ledger-ruler')).toBeNull();
    expect(equipModule(op('op-croissant'), e2Growth('op-croissant', { moduleLevel: 3 }), 'whatever')).toBeNull();
  });

  it('performModuleEquip 会写回存档并拒绝非法请求', () => {
    const growth = e2Growth('op-cayenne', { moduleLevel: 3 });
    const result = performModuleEquip(emptySave('op-cayenne', growth), op('op-cayenne'), 'mod-cayenne-tasting-chopsticks');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.nextSave.operatorGrowth['op-cayenne'].moduleId).toBe('mod-cayenne-tasting-chopsticks');
    }
    expect(performModuleEquip(emptySave('op-cayenne', growth), op('op-croissant'), 'x').ok).toBe(false);
    expect(performModuleEquip({ ...emptySave('op-cayenne', growth), ownedOperators: {} } as GameSaveData, op('op-cayenne'), 'x').ok).toBe(false);
  });

  it('切换分支会改变实际生效的修正与技能改写', () => {
    const operator = op('op-cayenne');
    const growth = e2Growth('op-cayenne', { moduleLevel: 3, moduleId: 'mod-cayenne-dragon-duct' });
    const xMods = collectModuleStatModifiers(operator, growth);
    const yGrowth = { ...growth, moduleId: 'mod-cayenne-tasting-chopsticks' };
    const yMods = collectModuleStatModifiers(operator, yGrowth);
    expect(xMods).not.toEqual(yMods);
    expect(xMods.some((entry) => entry.stat === 'atk' && entry.flat === 40)).toBe(true);
    expect(yMods.some((entry) => entry.stat === 'aspd' && entry.flat === 8)).toBe(true);
  });
});

describe('Stage 25 · 模组文案', () => {
  it('formatModuleStatDelta 正负号与百分比都正确', () => {
    expect(formatModuleStatDelta(undefined)).toEqual([]);
    const lines = formatModuleStatDelta({ costFlat: -1, defFlat: 30, maxHpPct: 0.06, aspdFlat: 5, blockCountFlat: 1 });
    expect(lines).toContain('部署费用 -1');
    expect(lines).toContain('防御力 +30');
    expect(lines).toContain('生命上限 6%');
    expect(lines).toContain('攻击速度 +5');
    expect(lines).toContain('阻挡数 +1');
  });

  it('formatModuleSkillTweak 覆盖数值与时长的可读化', () => {
    const text = formatModuleSkillTweak({ skillId: 'sk-butter-guard', instantShieldDelta: 120, durationDelta: 1 }, '黄油旋风护盾');
    expect(text).toContain('黄油旋风护盾');
    expect(text).toContain('+120');
    expect(text).toContain('1 秒');
    expect(formatModuleSkillTweak({ skillId: 'x' })).toBe('无参数改写');
  });

  it('shows the effective named force after equipping a displacement module', () => {
    const sera = op('op-sera');
    const skill = sera.skills[2];
    const module = MODULE_MAP['mod-sera-ballast-hammer'];
    expect(formatSkillDescription(skill)).toContain('以大力推开');
    expect(formatSkillDescription(applyModuleToSkill(skill, module, 3))).toContain('以超大力推开');
    expect(describeModuleStage(module.stages[2], sera.skills).effectLines.join(' ')).toContain('推拉力度调整为超大力');
  });

  it('describeModuleStage 同时给出数值行与机制行', () => {
    const module = MODULE_MAP['mod-croissant-caramel-base'];
    const result = describeModuleStage(module.stages[2], op('op-croissant').skills);
    expect(result.statLines.length).toBeGreaterThan(0);
    expect(result.effectLines.length).toBeGreaterThanOrEqual(2);
    expect(result.effectLines.some((line) => line.includes('酥皮护甲'))).toBe(true);
    expect(result.effectLines.some((line) => line.includes('黄油旋风护盾'))).toBe(true);
  });
});

describe('Stage 25 · 存档迁移（v6 → v7）', () => {
  it('旧存档缺省 moduleId 时按默认分支解析，非法 id 会被清除', async () => {
    const { migrateSaveData, CURRENT_SAVE_VERSION } = await import('../saveStore');
    const raw = {
      saveVersion: 6,
      operatorGrowth: {
        'op-sera': { ...createDefaultOperatorGrowth(op('op-sera')), elite: 2, level: 60, moduleLevel: 2, moduleId: 'mod-does-not-exist' },
        'op-croissant': { ...createDefaultOperatorGrowth(op('op-croissant')), elite: 2, level: 60, moduleLevel: 1 },
        'op-cayenne': { ...createDefaultOperatorGrowth(op('op-cayenne')), elite: 2, level: 55, moduleLevel: 2, moduleId: 7 },
      },
    };
    const migrated = migrateSaveData(raw);
    expect(migrated.saveVersion).toBe(CURRENT_SAVE_VERSION);
    expect(migrated.operatorGrowth['op-sera'].moduleId).toBeUndefined();
    expect(resolveSelectedModule('op-sera', migrated.operatorGrowth['op-sera'])?.code).toBe('SER-X');
    expect(migrated.operatorGrowth['op-croissant'].moduleId).toBeUndefined();
    expect(migrated.operatorGrowth['op-croissant'].moduleLevel).toBe(1);
    expect(migrated.operatorGrowth['op-cayenne']).toMatchObject({ elite: 2, level: 55, moduleLevel: 2 });
    expect(migrated.operatorGrowth['op-cayenne'].moduleId).toBeUndefined();
  });

  it('合法的 moduleId 在迁移后保留', async () => {
    const { migrateSaveData } = await import('../saveStore');
    const raw = {
      saveVersion: 6,
      operatorGrowth: {
        'op-sera': { ...createDefaultOperatorGrowth(op('op-sera')), elite: 2, level: 60, moduleLevel: 3, moduleId: 'mod-sera-ledger-ruler' },
      },
    };
    const migrated = migrateSaveData(raw);
    expect(migrated.operatorGrowth['op-sera'].moduleId).toBe('mod-sera-ledger-ruler');
    expect(resolveActiveModule('op-sera', migrated.operatorGrowth['op-sera'])?.code).toBe('SER-Y');
  });
});
