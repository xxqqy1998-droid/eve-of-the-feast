import type { StatModifier } from '../core/StatPipeline';
import { getDisplacementForceLabel, normalizeDisplacementForce } from './displacementRules';
import type {
  BuffDef,
  OperatorDef,
  OperatorGrowthState,
  SkillDef,
  TalentEffects,
  TalentMechanicSpec,
} from './types';

/**
 * 干员模组系统（Module B-4）
 *
 * 设计原则（对齐《明日方舟》模组思路）：
 * 1. 每名「中坚 / 精英」干员拥有专属模组，中坚干员 1 个分支，精英干员 2 个分支可按战术切换。
 * 2. 每个分支都必须**呼应干员自身机制**：一条数值强化底座 + 一条天赋/技能联动效果，而不是纯数值堆叠。
 * 3. 三阶递进：
 *    - Stage 1 激活：模组本体数值（部署费用、防御、攻击等）+ 分支定位；
 *    - Stage 2 精炼：继续补强主属性，放大分支倾向；
 *    - Stage 3 成型：改写天赋数值或技能参数（护盾量、倍率、目标数、推拉力度…），形成质变。
 * 4. 所有效果都落到真实系统：
 *    - 数值 → StatPipeline 的 `module` 来源（面板可查、可开关）；
 *    - 技能 → 进入战斗的 `equippedSkills`（战斗引擎直接生效）；
 *    - 天赋 → 以额外修正项叠加在该天赋来源之上。
 */

export type ModuleStatKey =
  | 'atk'
  | 'def'
  | 'maxHp'
  | 'res'
  | 'aspd'
  | 'blockCount'
  | 'cost'
  | 'redeployTime'
  | 'retreatRefundRate';

export interface ModuleStatDelta {
  atkFlat?: number;
  atkPct?: number;
  defFlat?: number;
  defPct?: number;
  maxHpFlat?: number;
  maxHpPct?: number;
  resFlat?: number;
  aspdFlat?: number;
  blockCountFlat?: number;
  costFlat?: number;
  redeployTimePct?: number;
  retreatRefundRateFlat?: number;
}

/**
 * 单个技能的参数改写。所有字段都是「相对基础技能数值的增量」，
 * 多次叠加（Stage 1..3）时按 stage 顺序累加。
 */
export interface ModuleSkillTweak {
  skillId: string;
  initSpDelta?: number;
  maxSpDelta?: number;
  maxChargesDelta?: number;
  dotMultiplierDelta?: number;
  /** 持续时间增量。若技能带自身 Buff（如护盾），Buff 持续同步延长。 */
  durationDelta?: number;
  atkMultiplierDelta?: number;
  defMultiplierDelta?: number;
  aspdBonusDelta?: number;
  /** 永久护盾（SkillEffects.instantShield）增量 */
  instantShieldDelta?: number;
  /** 技能自身 Buff 的护盾量增量（护盾型技能走 selfBuff.shieldAmount） */
  selfBuffShieldDelta?: number;
  instantCostGainDelta?: number;
  maxTargetsDelta?: number;
  splashRadiusDelta?: number;
  defPenPctDelta?: number;
  resPenFlatDelta?: number;
  resPenPctDelta?: number;
  /** 推拉力度增量（onHit / activation 位移均生效） */
  displacementForceDelta?: number;
  /** 技能命中附带的元素累积值增量（需技能已有 onHitElemental） */
  onHitElementalAmountDelta?: number;
  /** 技能命中时附加的状态（已有状态则按最强条款合并） */
  onHitBuff?: BuffDef;
}

export interface ModuleTalentBoost {
  talentId: string;
  /**
   * 叠加到该天赋原有数值之上的额外效果。
   *
   * 注意：只支持能被 StatPipeline 表达的字段（maxHpPct / atkPct / defPct /
   * resFlat / aspdBonus / blockCountFlat / costFlat / redeployTimePct）。
   * `defPenPct` / `resPenFlat` 是天赋专属、由 BattleEngine 直接读取的属性，
   * 不经过属性管线，写在这里不会生效——这类强化请改用 skillTweaks 表达。
   */
  effects: TalentEffects;
  /** 叠加/覆写到该天赋条件触发机制上的参数（Stage 3 机制强化） */
  mechanicOverrides?: Partial<TalentMechanicSpec>;
  /** 展示用描述，例：「天赋『酥皮护甲』防御加成 +6%」 */
  description: string;
}

export interface ModuleStageDef {
  level: 1 | 2 | 3;
  title: string;
  description: string;
  stats?: ModuleStatDelta;
  talentBoost?: ModuleTalentBoost;
  skillTweaks?: ModuleSkillTweak[];
}

export interface OperatorModuleDef {
  id: string;
  operatorId: string;
  /** 模组编号，例：`CRS-X` */
  code: string;
  name: string;
  /** 子职业分支定位，例：「先锋 · 回费守卫」 */
  branch: string;
  summary: string;
  /** 呼应对象说明，例：「天赋『酥皮护甲』· 技能『黄油旋风护盾』」 */
  resonance: string;
  stages: ModuleStageDef[];
}

const MODULE_SOURCE_LABEL_FALLBACK = '干员模组';

/* ─────────────────────────────── 模组设计数据 ─────────────────────────────── */

export const OPERATOR_MODULES: OperatorModuleDef[] = [
  {
    id: 'mod-croissant-caramel-base',
    operatorId: 'op-croissant',
    code: 'CRS-X',
    name: '焦糖起酥底板',
    branch: '先锋 · 回费守卫',
    summary: '把黄油起酥压成一块能站人的底板，让可颂更早落地、站得更久。',
    resonance: '天赋「酥皮护甲」· 技能「黄油旋风护盾」',
    stages: [
      {
        level: 1,
        title: '起酥底板',
        description: '压实的黄油酥皮降低了入场门槛，也让她的门板更经得起推搡。',
        stats: { costFlat: -1, defFlat: 30, maxHpFlat: 80 },
      },
      {
        level: 2,
        title: '双层夹心',
        description: '底板夹进第二层奶油芯，重量分布更均匀，抗击打与出手更稳。',
        stats: { defFlat: 40, maxHpFlat: 120, aspdFlat: 5 },
      },
      {
        level: 3,
        title: '奶油缓冲层',
        description:
          '冲击被缓冲层吸收后反而垫住了身后的同伴：酥皮护甲更厚，护盾持续时间也更长。',
        stats: { defFlat: 20, blockCountFlat: 1 },
        talentBoost: {
          talentId: 'tal-croissant-pastry-armor',
          effects: { defPct: 0.06 },
          mechanicOverrides: { blockDefPct: 0.28, blockCostMaxPerDeploy: 6 },
          description:
            '天赋「酥皮护甲」基础防御 +6%（5% → 11%）；阻挡时防御加成提升至 28%，单次部署阻挡回费上限提升至 6 次',
        },
        skillTweaks: [
          {
            skillId: 'sk-butter-guard',
            // 护盾型技能走 selfBuff.shieldAmount（420 → 540），持续 7 → 8 秒
            selfBuffShieldDelta: 120,
            durationDelta: 1,
          },
        ],
      },
    ],
  },
  {
    id: 'mod-strawberry-nozzle-valve',
    operatorId: 'op-strawberry',
    code: 'SFL-X',
    name: '裱花稳压阀',
    branch: '医疗 · 单体治疗',
    summary: '稳定奶油喷口的压力，让每一道治疗都更准、更久、更够用。',
    resonance: '天赋「温热糖衣」· 技能「双倍鲜奶油」「浓霜急救」',
    stages: [
      {
        level: 1,
        title: '稳压喷嘴',
        description: '喷口不再断续，奶油以恒定压力送出，治疗量小幅提升。',
        stats: { atkFlat: 25, aspdFlat: 4 },
      },
      {
        level: 2,
        title: '恒温奶油仓',
        description: '恒温仓让奶油始终保持最佳流速，救治节奏更紧凑。',
        stats: { atkFlat: 35, aspdFlat: 6, maxHpFlat: 60 },
      },
      {
        level: 3,
        title: '双路分注',
        description:
          '阀门可以同时接出两支裱花袋：温热糖衣的治疗增益更明显，急救也能一次照顾两位同伴。',
        stats: { atkFlat: 15 },
        talentBoost: {
          talentId: 'tal-souffle-warm-icing',
          effects: { atkPct: 0.04 },
          mechanicOverrides: { healThresholdPct: 0.75, healShieldRatio: 0.3 },
          description:
            '天赋「温热糖衣」基础治疗力 +4%（5% → 9%）；触发血线放宽至 75%，护盾转化率提升至 30%',
        },
        skillTweaks: [
          { skillId: 'sk-double-cream', durationDelta: 2 },
          { skillId: 'sk-souffle-intensive-care', maxTargetsDelta: 1 },
        ],
      },
    ],
  },
  {
    id: 'mod-macaron-sour-lens',
    operatorId: 'op-macaron',
    code: 'MCR-X',
    name: '酸粉校准镜',
    branch: '狙击 · 对单速射',
    summary: '用柠檬酸粉蚀刻的瞄准镜，把连射节奏和双签锁定一并校准。',
    resonance: '天赋「酸爽连携」· 技能「连珠跳跳糖」「双签齐射」',
    stages: [
      {
        level: 1,
        title: '蚀刻准星',
        description: '酸粉蚀刻出的准星让抬手更快，第一发就咬住目标。',
        stats: { atkFlat: 30, aspdFlat: 5 },
      },
      {
        level: 2,
        title: '双折射镜片',
        description: '双层镜片缩短了瞄准-击发的间隔，连射更顺。',
        stats: { atkFlat: 40, aspdFlat: 4 },
      },
      {
        level: 3,
        title: '酸爽连锁',
        description:
          '连携被彻底校准：跳跳糖每一跳更重，双签齐射也能同时钉住第三个目标。',
        stats: { atkFlat: 20 },
        talentBoost: {
          talentId: 'tal-macaron-citrus-snap',
          effects: { aspdBonus: 8 },
          mechanicOverrides: { maxStacks: 6, minRetainedStacks: 2 },
          description:
            '天赋「酸爽连携」基础攻速 +8；连携上限提升至 6 层（最高 +48 攻速），切换目标时至少保留 2 层',
        },
        skillTweaks: [
          { skillId: 'sk-sugar-burst', atkMultiplierDelta: 0.15 },
          { skillId: 'sk-macaron-paired-skewers', maxTargetsDelta: 1 },
        ],
      },
    ],
  },
  {
    id: 'mod-pudding-lamination-press',
    operatorId: 'op-pudding',
    code: 'PDG-X',
    name: '千层压膜架',
    branch: '重装 · 高阻挡',
    summary: '把千层酥皮一层层压实成盾面，挡得住、也扛得久。',
    resonance: '天赋「焦糖厚壁」· 技能「焦糖铁壁」「千层糖衣盾」',
    stages: [
      {
        level: 1,
        title: '压膜底座',
        description: '底座把受力摊平到每一层酥皮上，盾面整体变厚。',
        stats: { defFlat: 45, maxHpFlat: 150, resFlat: 5 },
      },
      {
        level: 2,
        title: '交错层压',
        description: '交错铺层让冲击在层间来回抵消，正面抗压能力显著提升。',
        stats: { defFlat: 70, maxHpFlat: 220 },
      },
      {
        level: 3,
        title: '焦糖封边',
        description:
          '焦糖封边把所有层压成一整块：厚壁更硬、能多挡一人，铁壁与糖衣盾也更耐久。',
        stats: { defFlat: 25, blockCountFlat: 1 },
        talentBoost: {
          talentId: 'tal-pudding-caramel-wall',
          effects: { defPct: 0.06 },
          mechanicOverrides: { hitsPerTrigger: 3, maxStacks: 6, defPctPerStack: 0.05 },
          description:
            '天赋「焦糖厚壁」基础防御 +6%（6% → 12%）；受击触发次数降至 3 次，「焦糖硬壳」上限提升至 6 层（每层物防 +5%）',
        },
        skillTweaks: [
          { skillId: 'sk-caramel-fortress', defMultiplierDelta: 0.15 },
          { skillId: 'sk-pudding-layered-shield', durationDelta: 2 },
        ],
      },
    ],
  },
  {
    id: 'mod-blueberry-cocoa-crucible',
    operatorId: 'op-blueberry',
    code: 'BLB-X',
    name: '可可固形釜',
    branch: '术师 · 群体法术',
    summary: '把黑巧熬成能挂住敌人的浓稠釉面，法术穿透与脆化一并到位。',
    resonance: '天赋「黑巧秘萃」· 技能「爆浆蓝莓雨」「凝缩黑巧」',
    stages: [
      {
        level: 1,
        title: '固形釜体',
        description: '釜体让可可脂更稳定的同时，也护住了施术者本身。',
        stats: { atkFlat: 35, resFlat: 5 },
      },
      {
        level: 2,
        title: '循环熬炼',
        description: '循环熬炼提纯了可可固形物，法术输出更连贯。',
        stats: { atkFlat: 50, aspdFlat: 4 },
      },
      {
        level: 3,
        title: '挂壁脆化',
        description:
          '浓稠釉面挂在敌人身上迅速冷却脆化：黑巧秘萃穿透更狠，蓝莓雨也会让目标变脆。',
        stats: { atkFlat: 20 },
        talentBoost: {
          talentId: 'tal-blueberry-dark-cocoa',
          effects: { atkPct: 0.06 },
          mechanicOverrides: { extraResPenFlat: 18, triggerOnSlowOrBind: true },
          description:
            '天赋「黑巧秘萃」额外获得 6% 攻击加成；无视法抗提升至 18 点，且命中减速/束缚目标时单体也可触发',
        },
        skillTweaks: [
          {
            skillId: 'sk-blueberry-meteor',
            onHitBuff: {
              id: 'buff-module-blueberry-brittle',
              label: '可可脆化',
              duration: 4,
              color: '#7C3AED',
              effects: { fragile: 0.15 },
            },
          },
          { skillId: 'sk-blueberry-dark-cocoa-burst', resPenPctDelta: 0.08 },
        ],
      },
    ],
  },
  {
    id: 'mod-mint-frost-pump',
    operatorId: 'op-mint',
    code: 'MNT-X',
    name: '霜雾循环泵',
    branch: '辅助 · 减速牵引',
    summary: '把薄荷霜雾打成循环冷流，走得越近、被拖得越慢。',
    resonance: '天赋「薄荷霜域」· 技能「极地薄荷冻」「薄荷飓风牵引」',
    stages: [
      {
        level: 1,
        title: '循环泵体',
        description: '轻量泵体让薄荷更早进入战场，霜雾输出更均匀。',
        stats: { atkFlat: 25, aspdFlat: 5, costFlat: -1 },
      },
      {
        level: 2,
        title: '双腔冷凝',
        description: '双腔交替冷凝，霜域覆盖时的出手更快。',
        stats: { atkFlat: 35, aspdFlat: 6 },
      },
      {
        level: 3,
        title: '过冷回流',
        description:
          '过冷霜雾粘在敌人身上：极地薄荷冻附带减速并强化寒冷累积，飓风牵引也能把敌人拖得更远并加深寒冷。',
        stats: { atkFlat: 15 },
        talentBoost: {
          talentId: 'tal-mint-frost-domain',
          effects: { aspdBonus: 8 },
          mechanicOverrides: { auraFragile: 0.18 },
          description:
            '天赋「薄荷霜域」基础攻速 +8；攻击范围内处于寒冷、冻结或减速状态的敌人受到的全伤害增伤光环提升至 18%',
        },
        skillTweaks: [
          {
            skillId: 'sk-polar-mint',
            onHitElementalAmountDelta: 50,
            onHitBuff: {
              id: 'buff-module-mint-frostbite',
              label: '过冷霜雾',
              duration: 2,
              color: '#0EA5E9',
              effects: { moveSpeedMultiplier: 0.7 },
            },
          },
          {
            skillId: 'sk-mint-vortex',
            displacementForceDelta: 1,
            onHitElementalAmountDelta: 100,
          },
        ],
      },
    ],
  },
  {
    id: 'mod-sera-ballast-hammer',
    operatorId: 'op-sera',
    code: 'SER-X',
    name: '盐海配重锤',
    branch: '特种 · 推拉强化',
    summary: '给锅铲加一枚盐海配重锤，一铲下去连人带锅一起掀出去。',
    resonance: '天赋「盐海压舱」· 全部推拉技能',
    stages: [
      {
        level: 1,
        title: '配重锤头',
        description: '锤头让铲击的落点更实，正面碰撞更占便宜。',
        stats: { atkFlat: 35, defFlat: 20 },
      },
      {
        level: 2,
        title: '双头平衡',
        description: '配重与铲刃重新配平，挥击节奏更密。',
        stats: { atkFlat: 50, aspdFlat: 5 },
      },
      {
        level: 3,
        title: '掀锅力学',
        description:
          '整套杠杆被重新算过：压舱更稳，三套推拉技能的力量全部上调一档。',
        stats: { atkFlat: 20 },
        talentBoost: {
          talentId: 'tal-sera-ballast',
          effects: { atkPct: 0.06 },
          mechanicOverrides: { collisionAtkRatio: 0.75 },
          description:
            '天赋「盐海压舱」基础攻击 +6%；推拉撞墙/落坑的额外物理撞击伤害提升至 75% 攻击力',
        },
        skillTweaks: [
          { skillId: 'sk-sera-tide-shovel', displacementForceDelta: 1 },
          { skillId: 'sk-sera-wave-flip', displacementForceDelta: 1 },
          { skillId: 'sk-sera-breakwater', displacementForceDelta: 1 },
        ],
      },
    ],
  },
  {
    id: 'mod-sera-ledger-ruler',
    operatorId: 'op-sera',
    code: 'SER-Y',
    name: '船坞清账尺',
    branch: '特种 · 出勤经济',
    summary: '精算每一次出勤的船款：更早上场、更早回场，账本一页不落。',
    resonance: '天赋「债务重算」· 技能「回潮垫铲」',
    stages: [
      {
        level: 1,
        title: '账尺刻度',
        description: '刻度精准到每一分船款，出勤成本被压到最低。',
        stats: { costFlat: -2, redeployTimePct: -0.08, defFlat: 15 },
      },
      {
        level: 2,
        title: '双份押金',
        description: '押金加倍，她在场上能撑住更久，换回更多结算时间。',
        stats: { maxHpFlat: 180, defFlat: 30 },
      },
      {
        level: 3,
        title: '复利结算',
        description:
          '债务重算被彻底吃透：攻击加成更高，垫铲也能多囤一发、少攒一点 SP。',
        stats: { atkFlat: 15 },
        talentBoost: {
          talentId: 'tal-sera-ledger',
          effects: { atkPct: 0.08 },
          mechanicOverrides: { maxLedgerStacks: 8 },
          description:
            '天赋「债务重算」基础攻击 +8%；「工钱账目」上限提升至 8 层（返费仍封顶于部署费用，溢出层数继续缩短再部署至最高 -40%）',
        },
        skillTweaks: [
          { skillId: 'sk-sera-tide-shovel', maxChargesDelta: 1, maxSpDelta: -1 },
        ],
      },
    ],
  },
  {
    id: 'mod-cayenne-dragon-duct',
    operatorId: 'op-cayenne',
    code: 'CYN-X',
    name: '龙息导流槽',
    branch: '近卫 · 穿透爆发',
    summary: '把龙裔余火导进刃脊，火线所过之处护甲形同虚设。',
    resonance: '天赋「龙裔余火」· 技能「熔芯炙刃」',
    stages: [
      {
        level: 1,
        title: '导流槽脊',
        description: '刃脊开槽引火，第一刀就带着灼热的穿透感。',
        stats: { atkFlat: 40, aspdFlat: 4 },
      },
      {
        level: 2,
        title: '余火回廊',
        description: '回廊让余火在刃内二次燃烧，挥砍更持久。',
        stats: { atkFlat: 55, maxHpFlat: 150 },
      },
      {
        level: 3,
        title: '白炽贯通',
        description:
          '余火被压成一条白炽火线：基础攻击更狠，熔芯炙刃几乎无视护甲。',
        stats: { atkFlat: 25 },
        talentBoost: {
          talentId: 'tal-cayenne-ember',
          effects: { atkPct: 0.04 },
          mechanicOverrides: {
            burnTrueDamage: true,
            meleeDefPenPct: 0.3,
            meleeResPenFlat: 18,
          },
          description:
            '天赋「龙裔余火」基础攻击 +4%（5% → 9%）；近身目标的「余火灼烧」转为真实伤害，近身无视防御提升至 30%、无视法抗提升至 18',
        },
        skillTweaks: [
          { skillId: 'sk-cayenne-molten-edge', defPenPctDelta: 0.15, atkMultiplierDelta: 0.1 },
        ],
      },
    ],
  },
  {
    id: 'mod-cayenne-tasting-chopsticks',
    operatorId: 'op-cayenne',
    code: 'CYN-Y',
    name: '试菜长筷',
    branch: '近卫 · 多目标速攻',
    summary: '一对能同时夹起三道菜的长筷，出手更快、扫得更开。',
    resonance: '天赋「白炽试菜」· 技能「炽焰环切」',
    stages: [
      {
        level: 1,
        title: '加长长筷',
        description: '筷身加长，起手更快，扫过的面也更宽。',
        stats: { aspdFlat: 8, atkFlat: 25 },
      },
      {
        level: 2,
        title: '双筷配重',
        description: '配重让连续挥砍不飘，站场更稳。',
        stats: { aspdFlat: 7, maxHpFlat: 120 },
      },
      {
        level: 3,
        title: '三味同夹',
        description:
          '试菜手感回归：白炽试菜攻速更快，炽焰环切能同时命中四个目标，并多持续两秒。',
        stats: { atkFlat: 15 },
        talentBoost: {
          talentId: 'tal-cayenne-tasting',
          effects: { aspdBonus: 8 },
          mechanicOverrides: {
            initHeatStacks: 4,
            maxStacks: 10,
            aspdPerStack: 4,
            atkPctPerStack: 0.03,
          },
          description:
            '天赋「白炽试菜」基础攻速 +8（6 → 14）；部署自带 4 层「火候」，上限提升至 10 层，且每层火候收益提升至 +4 攻速、+3% 攻击力（满层 +40 攻速、+30% 攻击力）',
        },
        skillTweaks: [
          { skillId: 'sk-cayenne-ring-of-fire', maxTargetsDelta: 1, durationDelta: 2 },
        ],
      },
    ],
  },
  {
    id: 'mod-merlot-amethyst-flask',
    operatorId: 'op-merlot',
    code: 'MLT-X',
    name: '紫晶母菌壶',
    branch: '炼味师 · 酸蚀融壳',
    summary: '把百年母菌封进厚壁紫晶壶，每一次醒发酸蚀都更浓烈持久。',
    resonance: '天赋「醒发酸蚀」· 技能「圣窖祝酒域」',
    stages: [
      {
        level: 1,
        title: '母菌浓缩',
        description: '壶身聚热保温，让发酵酸蚀的基础伤害稳步攀升。',
        stats: { atkFlat: 35, resFlat: 5 },
      },
      {
        level: 2,
        title: '晶壁回响',
        description: '紫晶壁反射醇香波纹，施法站场更耐扛。',
        stats: { atkFlat: 50, maxHpFlat: 120 },
      },
      {
        level: 3,
        title: '百年醇酸',
        description: '母菌彻底苏醒：醒发酸蚀的攻强与跳伤全面放大，祝酒域持续时间更久。',
        stats: { atkFlat: 25 },
        talentBoost: {
          talentId: 'tal-merlot-acid-dot',
          effects: { atkPct: 0.04 },
          mechanicOverrides: { dotAtkRatio: 0.2 },
          description: '天赋「醒发酸蚀」基础攻击 +4%（4% → 8%），醇酿酸蚀每秒法伤由 15% 提升至 20%',
        },
        skillTweaks: [
          { skillId: 'sk-merlot-toast-domain', durationDelta: 2, dotMultiplierDelta: 0.2 },
        ],
      },
    ],
  },
  {
    id: 'mod-merlot-garter-spoon',
    operatorId: 'op-merlot',
    code: 'MLT-Y',
    name: '绑带试酒勺',
    branch: '炼味师 · 速攻回转',
    summary: '随时从腿环抽出的银质试酒勺，加速技力回转并缩短永续暖机。',
    resonance: '天赋「微醺余温」· 技能「醒发气泡弹」「陈酿长流」「圣窖祝酒域」',
    stages: [
      {
        level: 1,
        title: '轻便酒勺',
        description: '减轻上场携带的坛罐重量，下场更快、出手更轻盈。',
        stats: { costFlat: -2, aspdFlat: 6 },
      },
      {
        level: 2,
        title: '顺手试饮',
        description: '顺手小酌一口提神，攻速与法术输出同步提高。',
        stats: { atkFlat: 40, aspdFlat: 6 },
      },
      {
        level: 3,
        title: '回甘加速',
        description: '命中带有醇酿酸蚀的敌人时额外回复自身技力，并加快全技能初始启动与回转。',
        stats: { atkFlat: 20 },
        talentBoost: {
          talentId: 'tal-merlot-afterglow',
          effects: {},
          mechanicOverrides: { dotTargetDamageBonus: 0.18, dotSpGain: 1, dotSpCooldown: 2 },
          description:
            '天赋「微醺余温」对酸蚀目标增伤提升至 18%，且命中带有自身酸蚀的目标时额外回复 1 点技力（每 2 秒最多触发 1 次）',
        },
        skillTweaks: [
          { skillId: 'sk-merlot-bubble-bomb', maxSpDelta: -1 },
          { skillId: 'sk-merlot-vintage-flow', initSpDelta: 10 },
          { skillId: 'sk-merlot-toast-domain', initSpDelta: 10 },
        ],
      },
    ],
  },
  {
    id: 'mod-anise-lid',
    operatorId: 'op-anise',
    code: 'ANS-X',
    name: '铁壁铸盖',
    branch: '铸锅卫 · 厚壁防线',
    summary: '加厚八角铸铜锅盖边缘，强化受击蓄热层数与护盾承受上限。',
    resonance: '天赋「铸锅厚壁」· 技能「八角护盖」「铜锅守阵」',
    stages: [
      {
        level: 1,
        title: '铸铜包边',
        description: '加固锅盖外沿的铜筋，物理防御与生命上限同步稳步提高。',
        stats: { defFlat: 45, maxHpFlat: 180 },
      },
      {
        level: 2,
        title: '沉稳立阵',
        description: '站定门户更不畏法术烘烤，物理防御与法术抗性进一步加固。',
        stats: { defFlat: 60, resFlat: 5 },
      },
      {
        level: 3,
        title: '全盖闭守',
        description: '蓄热守御上限由 5 层增至 6 层，且两项守御护盾厚度显著提升。',
        stats: { defFlat: 35, maxHpFlat: 120 },
        talentBoost: {
          talentId: 'tal-anise-pot-wall',
          effects: { defPct: 0.04, resFlat: 3 },
          mechanicOverrides: { maxStacks: 6 },
          description: '天赋「铸锅厚壁」基础物防额外 +4%、法抗 +3，受击蓄热守御层数上限提升至 6 层',
        },
        skillTweaks: [
          { skillId: 'sk-anise-lid-parry', instantShieldDelta: 140 },
          { skillId: 'sk-anise-copper-bastion', selfBuffShieldDelta: 250 },
        ],
      },
    ],
  },
  {
    id: 'mod-anise-broth',
    operatorId: 'op-anise',
    code: 'ANS-Y',
    name: '余火炖汤',
    branch: '铸锅卫 · 沸锅反震',
    summary: '轻装出巡减少上场消耗，将受击反震的热汤滚烫威力推向极致。',
    resonance: '天赋「赤铜反震」· 技能「炙铜沸锅」',
    stages: [
      {
        level: 1,
        title: '精简巡检袋',
        description: '基础部署费用 -2，最大生命 +120。',
        stats: { costFlat: -2, maxHpFlat: 120 },
      },
      {
        level: 2,
        title: '铜汤导热',
        description: '滚沸铜勺出击更迅猛，攻击与防御能力获得均衡增强。',
        stats: { atkFlat: 45, defFlat: 40 },
      },
      {
        level: 3,
        title: '烈火反扑',
        description: '强化「赤铜反震」，提高二、三技能的初始技力，并延长三技能的持续时间。',
        stats: { atkFlat: 35 },
        talentBoost: {
          talentId: 'tal-anise-ember-rebound',
          effects: { defPct: 0.06, atkPct: 0.05 },
          mechanicOverrides: {
            retaliationBuff: {
              id: 'buff-anise-rebound-burn',
              dotVisual: 'burn',
              label: '滚汤灼烫',
              duration: 5,
              color: '#EA580C',
              effects: { dotPerSec: 80, dotDamageType: 'true' },
            },
          },
          description: '天赋「赤铜反震」防御 +6%、攻击 +5%，反震灼烫延长至 5 秒且每秒灼伤提高至 80 点',
        },
        skillTweaks: [
          { skillId: 'sk-anise-copper-bastion', initSpDelta: 4 },
          { skillId: 'sk-anise-boiling-pot', initSpDelta: 6, durationDelta: 2 },
        ],
      },
    ],
  },
  {
    id: 'mod-ginger-censer',
    operatorId: 'op-ginger',
    code: 'GNG-X',
    name: '冰髓铜炉',
    branch: '熏香食疗师 · 甘露护脉',
    summary: '炉心嵌入耐热冰髓晶核，让每次群疗伴随更深厚的抗烫甘露保护。',
    resonance: '天赋「清凉甘露」· 技能「姜花薄雾」「蜜珀清凉结界」',
    stages: [
      {
        level: 1,
        title: '冰晶温养',
        description: '治疗力 +28，法术抗性 +5。',
        stats: { atkFlat: 28, resFlat: 5 },
      },
      {
        level: 2,
        title: '蜜露浓缩',
        description: '治疗力 +36，最大生命 +110。',
        stats: { atkFlat: 36, maxHpFlat: 110 },
      },
      {
        level: 3,
        title: '彻骨清凉',
        description: '强化「甘露」的持续伤害与法术伤害减免，二、三技能的治疗目标上限各 +1。',
        stats: { atkFlat: 22 },
        talentBoost: {
          talentId: 'tal-ginger-cool-nectar',
          effects: { atkPct: 0.05 },
          mechanicOverrides: {
            onHealBuff: {
              id: 'buff-ginger-nectar',
              label: '甘露',
              duration: 6,
              color: '#34D399',
              effects: {
                resFlat: 12,
                dotDamageTakenMultiplier: 0.6,
                artsDamageTakenMultiplier: 0.74,
              },
            },
          },
          description: '天赋「清凉甘露」额外提供 5% 治疗力。「甘露」持续 6 秒，法术抗性 +12，受到的持续伤害降低 40%、法术伤害降低 26%。',
        },
        skillTweaks: [
          { skillId: 'sk-ginger-herbal-mist', maxTargetsDelta: 1 },
          { skillId: 'sk-ginger-amber-sanctuary', maxTargetsDelta: 1, durationDelta: 2 },
        ],
      },
    ],
  },
  {
    id: 'mod-ginger-veil',
    operatorId: 'op-ginger',
    code: 'GNG-Y',
    name: '漫雾远熏',
    branch: '熏香食疗师 · 轻灵回转',
    summary: '换上轻便透气纱袖，减轻携带沉重药罐的负累并大幅加快调香频率。',
    resonance: '天赋「蜜珀蕴香」· 技能「冰镇桂蜜」「蜜珀清凉结界」',
    stages: [
      {
        level: 1,
        title: '轻装药笼',
        description: '基础部署费用 -2，攻速 +5。',
        stats: { costFlat: -2, aspdFlat: 5 },
      },
      {
        level: 2,
        title: '桂香顺风',
        description: '治疗力 +26，攻速 +7。',
        stats: { atkFlat: 26, aspdFlat: 7 },
      },
      {
        level: 3,
        title: '沁香不绝',
        description: '攻速 +6。一技能所需技力 -1，二、三技能的初始技力分别 +6、+8。',
        stats: { aspdFlat: 6 },
        talentBoost: {
          talentId: 'tal-ginger-honey-aroma',
          effects: { atkPct: 0.06, aspdBonus: 8 },
          description: '天赋「蜜珀蕴香」额外提供 6% 治疗力与 8 点攻速。',
        },
        skillTweaks: [
          { skillId: 'sk-ginger-iced-dew', maxSpDelta: -1 },
          { skillId: 'sk-ginger-herbal-mist', initSpDelta: 6 },
          { skillId: 'sk-ginger-amber-sanctuary', initSpDelta: 8 },
        ],
      },
    ],
  },
  {
    id: 'mod-cassia-bell',
    operatorId: 'op-cassia',
    code: 'CAS-X',
    name: '夜市金铃',
    branch: '摇铃侍者 · 迅捷揽客',
    summary: '抛光后的黄铜金铃清脆响亮，每逢晃动总能先声夺人揽来双倍好材料。',
    resonance: '天赋「夜市熟客」· 技能「催单摇铃」「夜市欢铃」',
    stages: [
      {
        level: 1,
        title: '轻便小推车',
        description: '基础部署费用 -1，最大生命 +100。',
        stats: { costFlat: -1, maxHpFlat: 100 },
      },
      {
        level: 2,
        title: '响铃招财',
        description: '攻速 +8，防御力 +25。',
        stats: { aspdFlat: 8, defFlat: 25 },
      },
      {
        level: 3,
        title: '开张大吉',
        description: '进一步缩短再部署时间，一、二技能开启时立即额外回复 2 点部署费用。',
        stats: { atkFlat: 25 },
        talentBoost: {
          talentId: 'tal-cassia-bells',
          effects: { redeployTimePct: -0.08, costFlat: -1 },
          description: '天赋「夜市熟客」额外降低 1 点基础部署费用与 8% 再部署时间。',
        },
        skillTweaks: [
          { skillId: 'sk-cassia-order-bell', instantCostGainDelta: 2 },
          { skillId: 'sk-cassia-night-rally', instantCostGainDelta: 2 },
        ],
      },
    ],
  },
  {
    id: 'mod-cumin-express-pack',
    operatorId: 'op-cumin',
    code: 'CMN-X',
    name: '急送加急袋',
    branch: '急送外烩 · 闪电返还',
    summary: '贴合跑酷身形的轻量化碳钢粉囊，大幅压低外勤消耗并在撤离时带回更多备料。',
    resonance: '天赋「三分钟必达」· 技能「炙串乱舞」「辣雾截击」',
    stages: [
      {
        level: 1,
        title: '轻量化绑带',
        description: '基础部署费用 -1，攻速 +8。',
        stats: { costFlat: -1, aspdFlat: 8 },
      },
      {
        level: 2,
        title: '干练收摊',
        description: '攻击力 +38，撤退费用返还比例提高 25 个百分点。',
        stats: { atkFlat: 38, retreatRefundRateFlat: 0.25 },
      },
      {
        level: 3,
        title: '极速折返',
        description: '最大化跑酷抄近道效率，令落地爆发压制更加凌厉迅速。',
        stats: { atkFlat: 28 },
        talentBoost: {
          talentId: 'tal-cumin-express',
          effects: { redeployTimePct: -0.1, atkPct: 0.06 },
          description: '天赋「三分钟必达」再部署时间额外缩短 10%，物理攻击力 +6%',
        },
        skillTweaks: [
          { skillId: 'sk-cumin-skewer-flurry', atkMultiplierDelta: 0.15 },
          { skillId: 'sk-cumin-alley-ambush', atkMultiplierDelta: 0.15 },
        ],
      },
    ],
  },
];

export const MODULE_MAP: Record<string, OperatorModuleDef> = Object.fromEntries(
  OPERATOR_MODULES.map((module) => [module.id, module]),
);

const MODULES_BY_OPERATOR = new Map<string, OperatorModuleDef[]>();
for (const module of OPERATOR_MODULES) {
  const list = MODULES_BY_OPERATOR.get(module.operatorId) ?? [];
  list.push(module);
  MODULES_BY_OPERATOR.set(module.operatorId, list);
}

/* ─────────────────────────────── 查询接口 ─────────────────────────────── */

export function getModulesForOperator(operatorId: string): OperatorModuleDef[] {
  return MODULES_BY_OPERATOR.get(operatorId) ?? [];
}

export function hasOperatorModules(operatorId: string): boolean {
  return getModulesForOperator(operatorId).length > 0;
}

export function getOperatorModule(
  operatorId: string,
  moduleId?: string,
): OperatorModuleDef | undefined {
  const modules = getModulesForOperator(operatorId);
  if (modules.length === 0) return undefined;
  if (!moduleId) return modules[0];
  return modules.find((module) => module.id === moduleId);
}

/** 已装备且已激活（moduleLevel ≥ 1）的模组；未激活时返回 undefined。 */
export function resolveActiveModule(
  operatorId: string,
  growth: Pick<OperatorGrowthState, 'moduleLevel' | 'moduleId'>,
): OperatorModuleDef | undefined {
  if ((growth.moduleLevel ?? 0) < 1) return undefined;
  return getOperatorModule(operatorId, growth.moduleId);
}

/** 面板展示用：即使尚未激活，也返回「当前选中/默认」分支。 */
export function resolveSelectedModule(
  operatorId: string,
  growth: Pick<OperatorGrowthState, 'moduleId'>,
): OperatorModuleDef | undefined {
  return getOperatorModule(operatorId, growth.moduleId);
}

export function getModuleStage(
  module: OperatorModuleDef,
  level: number,
): ModuleStageDef | undefined {
  return module.stages.find((stage) => stage.level === level);
}

/** 已生效的模组阶段（按 1..moduleLevel 顺序）。 */
export function getActiveModuleStages(
  module: OperatorModuleDef,
  moduleLevel: number,
): ModuleStageDef[] {
  const capped = Math.max(0, Math.min(3, Math.floor(moduleLevel)));
  return module.stages.filter((stage) => stage.level <= capped);
}

/* ─────────────────────────────── 数值聚合 ─────────────────────────────── */

function pushModifier(
  modifiers: StatModifier[],
  operatorId: string,
  sourceLabel: string,
  stage: number,
  stat: ModuleStatKey,
  values: Pick<StatModifier, 'flat' | 'additivePct'>,
) {
  if (!values.flat && !values.additivePct) return;
  modifiers.push({
    id: `module:${operatorId}:${stat}:${stage}`,
    sourceKind: 'module',
    sourceLabel,
    stat,
    ...values,
  });
}

export function moduleStatDeltaToModifiers(
  delta: ModuleStatDelta,
  operatorId: string,
  sourceLabel: string,
  stage: number,
): StatModifier[] {
  const modifiers: StatModifier[] = [];
  pushModifier(modifiers, operatorId, sourceLabel, stage, 'atk', { flat: delta.atkFlat, additivePct: delta.atkPct });
  pushModifier(modifiers, operatorId, sourceLabel, stage, 'def', { flat: delta.defFlat, additivePct: delta.defPct });
  pushModifier(modifiers, operatorId, sourceLabel, stage, 'maxHp', { flat: delta.maxHpFlat, additivePct: delta.maxHpPct });
  pushModifier(modifiers, operatorId, sourceLabel, stage, 'res', { flat: delta.resFlat });
  pushModifier(modifiers, operatorId, sourceLabel, stage, 'aspd', { flat: delta.aspdFlat });
  pushModifier(modifiers, operatorId, sourceLabel, stage, 'blockCount', { flat: delta.blockCountFlat });
  pushModifier(modifiers, operatorId, sourceLabel, stage, 'cost', { flat: delta.costFlat });
  pushModifier(modifiers, operatorId, sourceLabel, stage, 'redeployTime', { additivePct: delta.redeployTimePct });
  pushModifier(modifiers, operatorId, sourceLabel, stage, 'retreatRefundRate', { flat: delta.retreatRefundRateFlat });
  return modifiers;
}

function talentEffectsToModifiers(
  effects: TalentEffects,
  operatorId: string,
  sourceLabel: string,
  talentId: string,
): StatModifier[] {
  const modifiers: StatModifier[] = [];
  const push = (stat: ModuleStatKey, values: Pick<StatModifier, 'flat' | 'additivePct'>) => {
    if (!values.flat && !values.additivePct) return;
    modifiers.push({
      id: `module:${operatorId}:talent-boost:${talentId}:${stat}`,
      sourceKind: 'module',
      sourceLabel,
      stat,
      ...values,
    });
  };
  push('maxHp', { additivePct: effects.maxHpPct });
  push('atk', { additivePct: effects.atkPct });
  push('def', { additivePct: effects.defPct });
  push('res', { flat: effects.resFlat });
  push('aspd', { flat: effects.aspdBonus });
  push('blockCount', { flat: effects.blockCountFlat });
  push('cost', { flat: effects.costFlat });
  push('redeployTime', { additivePct: effects.redeployTimePct });
  push('retreatRefundRate', { flat: effects.retreatRefundRateFlat });
  return modifiers;
}

/**
 * 汇总已激活模组带来的全部属性修正（数值 + 天赋强化）。
 * 天赋强化只在对应天赋已由精英化解锁时生效。
 */
export function collectModuleStatModifiers(
  operator: OperatorDef,
  growth: Pick<OperatorGrowthState, 'moduleLevel' | 'moduleId' | 'elite'>,
): StatModifier[] {
  if (growth.elite !== 2) return [];
  const module = resolveActiveModule(operator.id, growth);
  if (!module) return [];

  const modifiers: StatModifier[] = [];
  // 面板溯源标签带上模组名，避免与天赋 / 等级来源混淆。
  const sourceLabel = `模组「${module.name}」`;
  for (const stage of getActiveModuleStages(module, growth.moduleLevel)) {
    if (stage.stats) {
      modifiers.push(...moduleStatDeltaToModifiers(stage.stats, operator.id, sourceLabel, stage.level));
    }
    if (stage.talentBoost) {
      const talent = (operator.talents ?? []).find((entry) => entry.id === stage.talentBoost?.talentId);
      if (talent && growth.elite >= talent.unlockElite) {
        modifiers.push(
          ...talentEffectsToModifiers(stage.talentBoost.effects, operator.id, sourceLabel, talent.id),
        );
      }
    }
  }
  return modifiers;
}

/* ─────────────────────────────── 技能改写 ─────────────────────────────── */

function mergeOnHitBuff(base: BuffDef | undefined, extra: BuffDef): BuffDef {
  if (!base) return structuredClone(extra);
  const baseEffects = base.effects;
  const extraEffects = extra.effects;
  const minSpeed = [baseEffects.moveSpeedMultiplier, extraEffects.moveSpeedMultiplier]
    .filter((value): value is number => typeof value === 'number');
  const fragileValues = [baseEffects.fragile, extraEffects.fragile]
    .filter((value): value is number => typeof value === 'number');
  return {
    ...base,
    duration: Math.max(base.duration, extra.duration),
    effects: {
      ...baseEffects,
      ...extraEffects,
      moveSpeedMultiplier: minSpeed.length > 0 ? Math.min(...minSpeed) : undefined,
      fragile: fragileValues.length > 0 ? Math.max(...fragileValues) : undefined,
      bind: Boolean(baseEffects.bind || extraEffects.bind) || undefined,
      stun: Boolean(baseEffects.stun || extraEffects.stun) || undefined,
      sleep: Boolean(baseEffects.sleep || extraEffects.sleep) || undefined,
      levitate: Boolean(baseEffects.levitate || extraEffects.levitate) || undefined,
    },
  };
}

function applyTweakToSkill(skill: SkillDef, tweak: ModuleSkillTweak, baseMaxTargets: number): SkillDef {
  const fx = skill.effects;
  let initSp = skill.initSp;
  let maxSp = skill.maxSp;
  let maxCharges = skill.maxCharges;
  let duration = skill.duration;

  if (tweak.maxSpDelta) maxSp = Math.max(1, maxSp + tweak.maxSpDelta);
  if (tweak.initSpDelta) initSp = Math.max(0, initSp + tweak.initSpDelta);
  if (tweak.dotMultiplierDelta) {
    fx.dotMultiplier = Number(((fx.dotMultiplier ?? 1) + tweak.dotMultiplierDelta).toFixed(2));
  }
  if (tweak.maxChargesDelta) maxCharges = Math.max(1, (maxCharges ?? 1) + tweak.maxChargesDelta);
  if (tweak.durationDelta) {
    duration = Math.max(0, duration + tweak.durationDelta);
    // 护盾 / 强化类技能的实效长度由自身 Buff 的 duration 决定，必须同步延长，
    // 否则「持续 +1 秒」只延长了技能激活态，护盾仍会提前消失。
    if (fx.selfBuff) {
      fx.selfBuff = { ...fx.selfBuff, duration: Math.max(0, fx.selfBuff.duration + tweak.durationDelta) };
    }
  }

  if (tweak.atkMultiplierDelta) {
    fx.atkMultiplier = Number(((fx.atkMultiplier ?? 1) + tweak.atkMultiplierDelta).toFixed(3));
  }
  if (tweak.defMultiplierDelta) {
    fx.defMultiplier = Number(((fx.defMultiplier ?? 1) + tweak.defMultiplierDelta).toFixed(3));
  }
  if (tweak.aspdBonusDelta) fx.aspdBonus = (fx.aspdBonus ?? 0) + tweak.aspdBonusDelta;
  if (tweak.instantShieldDelta) fx.instantShield = (fx.instantShield ?? 0) + tweak.instantShieldDelta;
  if (tweak.selfBuffShieldDelta && fx.selfBuff?.effects) {
    const shieldAmount = (fx.selfBuff.effects.shieldAmount ?? 0) + tweak.selfBuffShieldDelta;
    fx.selfBuff = {
      ...fx.selfBuff,
      effects: { ...fx.selfBuff.effects, shieldAmount: Math.max(0, shieldAmount) },
    };
  }
  if (tweak.instantCostGainDelta) {
    fx.instantCostGain = Math.max(0, (fx.instantCostGain ?? 0) + tweak.instantCostGainDelta);
  }
  if (tweak.maxTargetsDelta) fx.maxTargets = Math.max(1, (fx.maxTargets ?? baseMaxTargets) + tweak.maxTargetsDelta);
  if (tweak.splashRadiusDelta) {
    fx.aoeSplashRadius = Math.max(0, (fx.aoeSplashRadius ?? 0) + tweak.splashRadiusDelta);
  }
  if (tweak.defPenPctDelta) fx.defPenPct = Math.min(1, (fx.defPenPct ?? 0) + tweak.defPenPctDelta);
  if (tweak.resPenFlatDelta) fx.resPenFlat = (fx.resPenFlat ?? 0) + tweak.resPenFlatDelta;
  if (tweak.resPenPctDelta) fx.resPenPct = Math.min(1, (fx.resPenPct ?? 0) + tweak.resPenPctDelta);
  if (tweak.displacementForceDelta) {
    if (fx.onHitDisplacement) {
      fx.onHitDisplacement = {
        ...fx.onHitDisplacement,
        force: normalizeDisplacementForce(fx.onHitDisplacement.force + tweak.displacementForceDelta),
      };
    }
    if (fx.activationDisplacement) {
      fx.activationDisplacement = {
        ...fx.activationDisplacement,
        force: normalizeDisplacementForce(fx.activationDisplacement.force + tweak.displacementForceDelta),
      };
    }
  }
  if (tweak.onHitElementalAmountDelta && fx.onHitElemental) {
    fx.onHitElemental = {
      ...fx.onHitElemental,
      amount: Math.max(0, fx.onHitElemental.amount + tweak.onHitElementalAmountDelta),
    };
  }
  if (tweak.onHitBuff) {
    fx.onHitBuff = mergeOnHitBuff(fx.onHitBuff, tweak.onHitBuff);
  }

  return {
    ...skill,
    maxSp,
    ...(maxCharges !== undefined ? { maxCharges } : {}),
    duration,
    initSp: Math.min(initSp, maxSp),
  };
}

/** 对单个技能套用当前等级下所有命中该技能的模组改写。 */
export function applyModuleToSkill(
  skill: SkillDef,
  module: OperatorModuleDef | undefined,
  moduleLevel: number,
  baseMaxTargets = 1,
): SkillDef {
  if (!module) return skill;
  const tweaks = getActiveModuleStages(module, moduleLevel)
    .flatMap((stage) => stage.skillTweaks ?? [])
    .filter((tweak) => tweak.skillId === skill.id);
  if (tweaks.length === 0) return skill;

  let next = structuredClone(skill);
  for (const tweak of tweaks) next = applyTweakToSkill(next, tweak, baseMaxTargets);
  return next;
}

/** 判断某个技能在给定模组等级下是否被改写（UI 用来标记「模组强化」）。 */
export function isSkillModuleEnhanced(
  module: OperatorModuleDef | undefined,
  skillId: string,
  moduleLevel: number,
): boolean {
  if (!module) return false;
  return getActiveModuleStages(module, moduleLevel).some((stage) =>
    (stage.skillTweaks ?? []).some((tweak) => tweak.skillId === skillId),
  );
}

/* ─────────────────────────────── 展示文案 ─────────────────────────────── */

export function formatModuleStatDelta(delta: ModuleStatDelta | undefined): string[] {
  if (!delta) return [];
  const lines: string[] = [];
  const pct = (value: number) => `${Math.round(value * 1000) / 10}%`;
  if (delta.maxHpFlat) lines.push(`生命上限 +${delta.maxHpFlat}`);
  if (delta.maxHpPct) lines.push(`生命上限 ${pct(delta.maxHpPct)}`);
  if (delta.atkFlat) lines.push(`攻击力 +${delta.atkFlat}`);
  if (delta.atkPct) lines.push(`攻击力 ${pct(delta.atkPct)}`);
  if (delta.defFlat) lines.push(`防御力 +${delta.defFlat}`);
  if (delta.defPct) lines.push(`防御力 ${pct(delta.defPct)}`);
  if (delta.resFlat) lines.push(`法术抗性 +${delta.resFlat}`);
  if (delta.aspdFlat) lines.push(`攻击速度 +${delta.aspdFlat}`);
  if (delta.blockCountFlat) lines.push(`阻挡数 +${delta.blockCountFlat}`);
  if (delta.costFlat) lines.push(`部署费用 ${delta.costFlat > 0 ? '+' : ''}${delta.costFlat}`);
  if (delta.redeployTimePct) lines.push(`再部署时间 ${pct(delta.redeployTimePct)}`);
  if (delta.retreatRefundRateFlat) lines.push(`撤退返费率 +${pct(delta.retreatRefundRateFlat)}`);
  return lines;
}

const SKILL_TWEAK_LABELS: Array<[keyof Omit<ModuleSkillTweak, 'skillId' | 'onHitBuff'>, string]> = [
  ['initSpDelta', '初始技力'],
  ['maxSpDelta', 'SP 需求'],
  ['maxChargesDelta', '存储次数'],
  ['durationDelta', '持续时间'],
  ['dotMultiplierDelta', '酸蚀倍率'],
  ['atkMultiplierDelta', '攻击倍率'],
  ['defMultiplierDelta', '防御倍率'],
  ['aspdBonusDelta', '攻击速度'],
  ['instantShieldDelta', '护盾值'],
  ['selfBuffShieldDelta', '护盾值'],
  ['instantCostGainDelta', '回费量'],
  ['maxTargetsDelta', '同时目标'],
  ['splashRadiusDelta', '溅射范围'],
  ['defPenPctDelta', '无视防御'],
  ['resPenFlatDelta', '法术穿透'],
  ['resPenPctDelta', '无视法抗'],
  ['onHitElementalAmountDelta', '元素累积值'],
];

/** 把技能改写翻译成玩家可读的短句，例：「攻击倍率 +0.15」 */
export function formatModuleSkillTweak(tweak: ModuleSkillTweak, skillName?: string, effects?: SkillDef['effects']): string {
  const parts: string[] = [];
  for (const [key, label] of SKILL_TWEAK_LABELS) {
    const value = tweak[key];
    if (typeof value !== 'number' || value === 0) continue;
    const isPctStat = key === 'defPenPctDelta' || key === 'resPenPctDelta';
    const rendered = isPctStat
      ? `${value > 0 ? '+' : ''}${Math.round(value * 1000) / 10}%`
      : key === 'maxSpDelta' || key === 'durationDelta' || key === 'aspdBonusDelta'
        ? `${value > 0 ? '+' : ''}${value}${key === 'durationDelta' ? ' 秒' : ''}`
        : `${value > 0 ? '+' : ''}${value}`;
    parts.push(`${label} ${rendered}`);
  }
  const forceDelta = tweak.displacementForceDelta;
  if (forceDelta) {
    const labels = new Set([effects?.onHitDisplacement, effects?.activationDisplacement]
      .flatMap((spec) => spec ? [getDisplacementForceLabel(spec.force + forceDelta)] : []));
    parts.push(labels.size ? `推拉力度调整为${[...labels].join('、')}` : `推拉力度${forceDelta > 0 ? '提高' : '降低'}`);
  }
  if (tweak.onHitBuff) {
    const fx = tweak.onHitBuff.effects;
    const buffBits: string[] = [];
    if (typeof fx.moveSpeedMultiplier === 'number' && fx.moveSpeedMultiplier < 1) {
      buffBits.push(`减速 ${Math.round((1 - fx.moveSpeedMultiplier) * 100)}%`);
    }
    if (fx.fragile) buffBits.push(`脆弱 +${Math.round(fx.fragile * 100)}%`);
    if (fx.bind) buffBits.push('束缚');
    if (fx.stun) buffBits.push('眩晕');
    if (fx.dotPerSec) buffBits.push(`每秒 ${fx.dotPerSec} 持续伤害`);
    if (buffBits.length > 0) {
      parts.push(`命中附加「${tweak.onHitBuff.label}」（${buffBits.join('、')}，${tweak.onHitBuff.duration} 秒）`);
    }
  }
  if (parts.length === 0) return skillName ? `${skillName}：无参数改写` : '无参数改写';
  return skillName ? `${skillName}：${parts.join('，')}` : parts.join('，');
}

export function describeModuleStage(
  stage: ModuleStageDef,
  skills?: readonly SkillDef[],
): { statLines: string[]; effectLines: string[] } {
  const statLines = formatModuleStatDelta(stage.stats);
  const effectLines: string[] = [];
  if (stage.talentBoost) effectLines.push(stage.talentBoost.description);
  for (const tweak of stage.skillTweaks ?? []) {
    const skill = skills?.find((skill) => skill.id === tweak.skillId);
    effectLines.push(formatModuleSkillTweak(tweak, skill?.name, skill?.effects));
  }
  return { statLines, effectLines };
}

export function getModuleSourceLabel(module: OperatorModuleDef | undefined): string {
  return module?.name ?? MODULE_SOURCE_LABEL_FALLBACK;
}

/**
 * 解析指定天赋在当前精英度与已激活模组下的最终机制参数（基础机制 + 模组覆盖）。
 */
export function resolveTalentMechanic(
  operator: OperatorDef,
  talentId: string,
  growth: Pick<OperatorGrowthState, 'elite' | 'moduleLevel' | 'moduleId'>,
): TalentMechanicSpec | undefined {
  const talent = (operator.talents ?? []).find((t) => t.id === talentId);
  if (!talent || growth.elite < talent.unlockElite || !talent.mechanic) {
    return undefined;
  }
  const merged: TalentMechanicSpec = { ...talent.mechanic };
  if (growth.elite !== 2) return merged;
  const module = resolveActiveModule(operator.id, growth);
  if (!module) return merged;

  for (const stage of getActiveModuleStages(module, growth.moduleLevel)) {
    const boost = stage.talentBoost;
    if (boost && boost.talentId === talentId && boost.mechanicOverrides) {
      Object.assign(merged, boost.mechanicOverrides);
    }
  }
  return merged;
}
