import cayenneAvatarUrl from '../assets/characters/cayenne/avatar.webp';
import cayenneSkill1Url from '../assets/characters/cayenne/skill_s1.webp';
import cayenneSkill2Url from '../assets/characters/cayenne/skill_s2.webp';
import cayenneSkill3Url from '../assets/characters/cayenne/skill_s3.webp';
import seraAvatarUrl from '../assets/characters/sera/avatar.webp';
import seraSkill1Url from '../assets/characters/sera/skill_s1.webp';
import seraSkill2Url from '../assets/characters/sera/skill_s2.webp';
import seraSkill3Url from '../assets/characters/sera/skill_s3.webp';
import {
  RANGE_LORD_E0,
  RANGE_LORD_E1,
  RANGE_MELEE_2,
  STANDARD_REDEPLOY_TIME,
} from './archetypes';
import { getEliteVoiceLines } from './starterOperatorProfiles';
import type { OffsetPos, OperatorDef } from './types';

const BREAKWATER_RANGE: readonly OffsetPos[] = [
  { dx: 0, dy: 0 },
  ...[1, 2].flatMap((dx) => [-1, 0, 1].map((dy) => ({ dx, dy }))),
];
const RING_OF_FIRE_RANGE: readonly OffsetPos[] = [
  ...BREAKWATER_RANGE,
  ...[-1, 0, 1].map((dy) => ({ dx: 3, dy })),
  { dx: 4, dy: 0 },
];

export const CHAPTER1_OPERATORS: OperatorDef[] = [
  {
    id: 'op-sera',
    name: '汐盐·焦浪',
    codename: 'SERA',
    title: '盐海商盟 · 颠勺游厨',
    role: 'specialist',
    archetypeId: 'specialist-pusher',
    rarity: 3,
    eliteMax: 2,
    growth: {
      hpPerLevel: 10,
      atkPerLevel: 3,
      defPerLevel: 2,
      costByElite: [17, 19, 19],
      maxLevelByElite: [50, 80, 90],
    },
    talents: [
      {
        id: 'tal-sera-ballast',
        name: '盐海压舱',
        description:
          '精0初始解锁：物理防御 +6%；部署在高台时攻击力 +12%，部署在地面时物理防御 +18%；推拉使敌人撞墙/落坑时造成 45% 攻击力的物理撞击伤害并回复 1 点技力（回技力冷却 1.5 秒）。',
        unlockElite: 0,
        effects: { defPct: 0.06 },
        mechanic: {
          kind: 'sera-terrain-collision',
          highTileAtkPct: 0.12,
          groundTileDefPct: 0.18,
          collisionAtkRatio: 0.45,
          collisionSpGain: 1,
          collisionSpCooldown: 1.5,
        },
      },
      {
        id: 'tal-sera-ledger',
        name: '债务重算',
        description:
          '精2解锁：再部署时间 -5%；每击败 1 名敌人或成功推拉敌人累计 1 层「工钱账目」（最多 6 层）；主动撤退时每层额外返还 1 点费用（总返费不超过部署费用）并使本次再部署时间缩短 5%。',
        unlockElite: 2,
        effects: { redeployTimePct: -0.05 },
        mechanic: {
          kind: 'sera-ledger-retreat',
          maxLedgerStacks: 6,
          costRefundPerStack: 1,
          redeployPctPerStack: 0.05,
        },
      },
    ],
    deployType: 'all',
    cost: 17,
    redeployTime: STANDARD_REDEPLOY_TIME,
    blockCount: 2,
    maxHp: 2180,
    atk: 595,
    def: 310,
    res: 0,
    attackInterval: 1.2,
    attackWindup: 0.24,
    damageType: 'physical',
    canTargetAir: false,
    range: RANGE_MELEE_2,
    rangeByElite: {
      0: RANGE_MELEE_2,
      1: RANGE_MELEE_2,
      2: RANGE_MELEE_2,
    },
    skills: [
      {
        id: 'sk-sera-tide-shovel',
        name: '回潮垫铲',
        description: '可储存 {{charges}} 次。充能后，下一次普攻造成 {{atkPercent}}% 攻击力的物理伤害，并以{{onHitForce}}推开目标。',
        accentColor: '#0EA5E9',
        iconUrl: seraSkill1Url,
        spType: 'auto',
        triggerType: 'auto',
        initSp: 0,
        maxSp: 6,
        maxCharges: 2,
        duration: 0,
        enhanceNextAttack: true,
        effects: {
          atkMultiplier: 1.45,
          onHitDisplacement: { kind: 'push', force: 1 },
        },
      },
      {
        id: 'sk-sera-wave-flip',
        name: '破浪掀锅斩',
        description: '{{duration}} 秒内攻击力提高 {{atkBonus}}%，每次挥铲以{{onHitForce}}推开命中的敌人。',
        accentColor: '#1D4ED8',
        iconUrl: seraSkill2Url,
        spType: 'auto',
        triggerType: 'manual',
        initSp: 8,
        maxSp: 22,
        duration: 12,
        resetAttackCooldown: true,
        effects: {
          atkMultiplier: 1.3,
          onHitDisplacement: { kind: 'push', force: 2 },
        },
      },
      {
        id: 'sk-sera-breakwater',
        name: '黑盐破潮线',
        description: '立即以{{activationForce}}推开技能范围内的地面敌人。随后 {{duration}} 秒保持扩大范围，攻击力 +{{atkBonus}}%，每次最多攻击 {{targets}} 个目标。',
        accentColor: '#0369A1',
        iconUrl: seraSkill3Url,
        spType: 'auto',
        triggerType: 'manual',
        initSp: 15,
        maxSp: 45,
        duration: 14,
        range: BREAKWATER_RANGE,
        resetAttackCooldown: true,
        effects: {
          activationDisplacement: { kind: 'push', force: 3 },
          atkMultiplier: 1.65,
          maxTargets: 2,
        },
      },
    ],
    voiceLines: getEliteVoiceLines('sera', {
      homeTap: {
        text: '别碰我账本，店长。这页油渍还没干——说吧，今晚又欠我多少工钱？',
        textJa: '帳簿に触らないで、店長。このページの油染みはまだ乾いてないの。それで、今夜はいくら私に借りがあるつもり？',
      },
      homeTap2: {
        text: '汤面……还行吧。只是盐放少了一点点，别以为这样就能抵掉今天的工钱。',
        textJa: '湯麺……まあ、悪くないわ。ただ塩がほんの少し足りないだけ。これで今日の給金が帳消しになると思わないで。',
      },
      homeTap3: {
        text: '外头那些铁皮要是再靠近，我自然会挡在你前面。别误会，工钱还没结清而已。',
        textJa: '外の鉄皮どもがまた近づいたら、私が前に立つわ。勘違いしないで、給金がまだ残ってるからよ。',
      },
      deploy: {
        text: '让开点，别碍着锅铲。船款可不会自己还清。',
        textJa: 'どいて、お玉の邪魔よ。船の借金は勝手に返済してくれないんだから。',
      },
      select: {
        text: '叫我了？先说好，我只负责抵债的活儿。',
        textJa: '呼んだ？先に言っておくわ、私は借金返済の仕事しかしないからね。',
      },
      skill1: {
        text: '回潮垫铲——站稳，别摔进水里。',
        textJa: '引き潮パドル・スイング——足元を固めて、水に落ちないでよ。',
      },
      skill2: {
        text: '破浪掀锅斩！连锅带浪，一起掀翻。',
        textJa: '破浪・鍋返し斬り！鍋ごと波ごと、まとめてひっくり返すわ！',
      },
      victory: {
        text: '账本上又添一笔……今天也算没白干。',
        textJa: '帳簿にもう一ページ……今日も無駄働きじゃなかったわね。',
      },
    }),
    visual: {
      primaryColor: '#1E3A8A',
      secondaryColor: '#38BDF8',
      outlineColor: '#0F172A',
      cheekColor: '#FDE68A',
      motif: 'sera',
      avatarUrl: seraAvatarUrl,
      portraitId: 'sera',
      rigId: 'sera',
      expressionPortraitIds: {
        normal: 'sera:expr_normal',
        happy: 'sera:expr_happy',
        focus: 'sera:expr_focus',
        surprised: 'sera:expr_surprised',
        blink: 'sera:expr_normal',
        hurt: 'sera:expr_surprised',
      },
      portraitE2Id: 'sera:e2',
    },
  },
  {
    id: 'op-cayenne',
    name: '绯椒·炙刃',
    codename: 'CAYENNE',
    title: '香辛炽邦 · 片切手',
    role: 'guard',
    archetypeId: 'guard-lord',
    rarity: 3,
    eliteMax: 2,
    growth: {
      hpPerLevel: 11,
      atkPerLevel: 3.5,
      defPerLevel: 2,
      costByElite: [19, 21, 21],
      maxLevelByElite: [50, 80, 90],
    },
    talents: [
      {
        id: 'tal-cayenne-ember',
        name: '龙裔余火',
        description:
          '精0初始解锁：攻击力 +5%，无视 10% 物防；攻击附加 3 秒「余火灼烧」（每秒 15% 攻击法伤）；对近身（曼哈顿距离 ≤ 1 或阻挡中）目标灼烧伤害翻倍，并无视 20% 物防与 10 法抗。',
        unlockElite: 0,
        effects: { atkPct: 0.05, defPenPct: 0.1 },
        mechanic: {
          kind: 'cayenne-melee-burn',
          burnAtkRatio: 0.15,
          burnDuration: 3,
          meleeBurnMultiplier: 2,
          meleeDefPenPct: 0.2,
          meleeResPenFlat: 10,
        },
      },
      {
        id: 'tal-cayenne-tasting',
        name: '白炽试菜',
        description:
          '精2解锁：攻击速度 +6；每次攻击获得 1 层「火候」（每层攻速 +3、攻击 +2%，最多 8 层，脱战 6 秒后衰减）；火候 ≥ 5 层时开启主动技能进入「白炽」：重置普攻且技能期间不衰减。',
        unlockElite: 2,
        effects: { aspdBonus: 6 },
        mechanic: {
          kind: 'cayenne-heat-stacks',
          aspdPerStack: 3,
          atkPctPerStack: 0.02,
          maxStacks: 8,
          decayDelay: 6,
          decayInterval: 2,
          whiteHotThreshold: 5,
        },
      },
    ],
    deployType: 'ground',
    cost: 19,
    redeployTime: STANDARD_REDEPLOY_TIME,
    blockCount: 2,
    maxHp: 2350,
    atk: 640,
    def: 345,
    res: 10,
    attackInterval: 1.3,
    attackWindup: 0.26,
    projectileSpeed: 9.5,
    damageType: 'physical',
    canTargetAir: true,
    range: RANGE_LORD_E0,
    rangeByElite: {
      0: RANGE_LORD_E0,
      1: RANGE_LORD_E1,
      2: RANGE_LORD_E1,
    },
    skills: [
      {
        id: 'sk-cayenne-flash-cut',
        name: '猛火快切',
        description: '{{duration}} 秒内攻速 +{{aspdBonus}}，普攻仍能命中空中与地面敌人。',
        accentColor: '#F97316',
        iconUrl: cayenneSkill1Url,
        spType: 'attack',
        triggerType: 'manual',
        initSp: 5,
        maxSp: 16,
        duration: 12,
        range: 'self',
        resetAttackCooldown: true,
        effects: {
          aspdBonus: 55,
        },
      },
      {
        id: 'sk-cayenne-molten-edge',
        name: '熔芯炙刃',
        description: '{{duration}} 秒内攻击力提高 {{atkBonus}}%，普攻无视目标 {{defPen}}% 防御。',
        accentColor: '#DC2626',
        iconUrl: cayenneSkill2Url,
        spType: 'auto',
        triggerType: 'manual',
        initSp: 10,
        maxSp: 28,
        duration: 14,
        resetAttackCooldown: true,
        effects: {
          atkMultiplier: 1.35,
          defPenPct: 0.45,
        },
      },
      {
        id: 'sk-cayenne-ring-of-fire',
        name: '炽焰环切',
        description: '{{duration}} 秒内扩大前方攻击范围，攻击力 +{{atkBonus}}%，每次最多攻击 {{targets}} 个不同目标，造成法术伤害。',
        accentColor: '#F97316',
        iconUrl: cayenneSkill3Url,
        spType: 'auto',
        triggerType: 'manual',
        initSp: 14,
        maxSp: 46,
        duration: 16,
        range: RING_OF_FIRE_RANGE,
        resetAttackCooldown: true,
        effects: { atkMultiplier: 1.75, maxTargets: 3, damageTypeOverride: 'arts' },
      },
    ],
    voiceLines: getEliteVoiceLines('cayenne', {
      homeTap: {
        text: '店长，张嘴——啊。新调的辣蜜，甜味在后头，别急着吞。',
        textJa: '店長、口を開けて——はい。新作の辛蜜、甘さは後から来るから、慌てて飲み込まないで。',
      },
      homeTap2: {
        text: '你脉搏跳得这么快，是辣椒的缘故，还是因为我靠得太近？',
        textJa: '脈がこんなに速いの、唐辛子のせい？それとも、私が近すぎるから？',
      },
      homeTap3: {
        text: '今晚打烊后留下来试菜吧。只留你一个人，别让旁人坏了味道。',
        textJa: '今夜は閉店後、試食に残って。あなただけよ。ほかの人に味を邪魔されたくないの。',
      },
      deploy: {
        text: '灶火已经旺了，食材也齐了——让我看看你今晚能端出什么。',
        textJa: '竈の火は十分、食材も揃ってる——今夜あなたが何を出せるか、見せてちょうだい。',
      },
      select: {
        text: '嗯？在等我切点什么，还是等我靠近一点？',
        textJa: 'ん？何か切ってほしいの、それとももっと近くに来てほしいの？',
      },
      skill1: {
        text: '猛火快切——趁热，别眨眼。',
        textJa: '猛火・快速切り——熱いうちに、まばたきしないで。',
      },
      skill2: {
        text: '熔芯炙刃，白炽的刀锋会记住你的味道。',
        textJa: '溶芯・炙り刃、白熱の刃はあなたの味を覚えるわ。',
      },
      victory: {
        text: '火候刚好，这一盘……合你胃口吗？',
        textJa: '火加減はちょうどいい。この一皿……あなたの口に合った？',
      },
    }),
    visual: {
      primaryColor: '#991B1B',
      secondaryColor: '#F97316',
      outlineColor: '#270909',
      cheekColor: '#FDA4AF',
      motif: 'cayenne',
      avatarUrl: cayenneAvatarUrl,
      portraitId: 'cayenne',
      rigId: 'cayenne',
      expressionPortraitIds: {
        normal: 'cayenne:expr_normal',
        happy: 'cayenne:expr_happy',
        focus: 'cayenne:expr_focus',
        surprised: 'cayenne:expr_surprised',
        blink: 'cayenne:expr_normal',
        hurt: 'cayenne:expr_surprised',
      },
      portraitE2Id: 'cayenne:e2',
    },
  },
];

export const CHAPTER1_OPERATOR_MAP: Record<string, OperatorDef> = Object.fromEntries(
  CHAPTER1_OPERATORS.map((operator) => [operator.id, operator]),
);
