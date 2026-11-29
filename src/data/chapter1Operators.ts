import cayenneAvatarUrl from '../assets/characters/cayenne/avatar.webp';
import cayenneSkill1Url from '../assets/characters/cayenne/skill_s1.webp';
import cayenneSkill2Url from '../assets/characters/cayenne/skill_s2.webp';
import seraAvatarUrl from '../assets/characters/sera/avatar.webp';
import seraSkill1Url from '../assets/characters/sera/skill_s1.webp';
import seraSkill2Url from '../assets/characters/sera/skill_s2.webp';
import type { OperatorDef } from './types';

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
        description: '精0初始解锁：适应甲板与货栈双栖作战，攻击力 +6%，物理防御 +10%。',
        unlockElite: 0,
        effects: { atkPct: 0.06, defPct: 0.1 },
      },
      {
        id: 'tal-sera-ledger',
        name: '债务重算',
        description: '精2解锁：精打细算每一分出勤回报，攻击力再 +10%，再部署时间 -15%。',
        unlockElite: 2,
        effects: { atkPct: 0.1, redeployTimePct: -0.15 },
      },
    ],
    deployType: 'all',
    cost: 17,
    redeployTime: 16,
    blockCount: 2,
    maxHp: 2180,
    atk: 595,
    def: 310,
    res: 0,
    attackInterval: 1.2,
    attackWindup: 0.24,
    damageType: 'physical',
    canTargetAir: false,
    range: [
      { dx: 0, dy: 0 },
      { dx: 1, dy: 0 },
    ],
    skills: [
      {
        id: 'sk-sera-tide-shovel',
        name: '回潮垫铲',
        description: '可充能 2 次。有可攻击目标进入范围时自动挥出大铲，造成 170% 攻击力的物理伤害，并以力度 1 将命中的敌人推向前方。',
        accentColor: '#0EA5E9',
        iconUrl: seraSkill1Url,
        spType: 'auto',
        triggerType: 'auto',
        initSp: 0,
        maxSp: 6,
        maxCharges: 2,
        duration: 0,
        effects: {
          atkMultiplier: 1.7,
          activationDisplacement: { kind: 'push', force: 1 },
          onHitDisplacement: { kind: 'push', force: 1 },
        },
      },
      {
        id: 'sk-sera-wave-flip',
        name: '破浪掀锅斩',
        description:
          '持续 14 秒，攻击力提升 85%、攻速 +45，每次挥铲以力度 2 推开范围内所有敌人，并附加海盐潮涌减速。',
        accentColor: '#1D4ED8',
        iconUrl: seraSkill2Url,
        spType: 'auto',
        triggerType: 'manual',
        initSp: 8,
        maxSp: 22,
        duration: 14,
        resetAttackCooldown: true,
        effects: {
          atkMultiplier: 1.85,
          aspdBonus: 45,
          onHitDisplacement: { kind: 'push', force: 2 },
          onHitBuff: {
            id: 'buff-sera-brine-slow',
            label: '海盐潮涌减速',
            duration: 2.0,
            color: '#0284C7',
            effects: { moveSpeedMultiplier: 0.65 },
          },
        },
      },
    ],
    voiceLines: {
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
    },
    visual: {
      primaryColor: '#1E3A8A',
      secondaryColor: '#38BDF8',
      outlineColor: '#0F172A',
      cheekColor: '#FDE68A',
      motif: 'sera',
      avatarUrl: seraAvatarUrl,
      portraitId: 'sera',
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
        description: '精0初始解锁：燃着炽椒龙炎的挥刃更具侵略性，攻击力 +8%，攻击无视目标部分物理护甲。',
        unlockElite: 0,
        effects: { atkPct: 0.08, defPenPct: 0.15 },
      },
      {
        id: 'tal-cayenne-tasting',
        name: '白炽试菜',
        description: '精2解锁：火候彻底催旺后攻势愈烈，攻击力再 +12%，攻速 +12。',
        unlockElite: 2,
        effects: { atkPct: 0.12, aspdBonus: 12 },
      },
    ],
    deployType: 'ground',
    cost: 19,
    redeployTime: 16,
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
    range: [
      { dx: 0, dy: 0 },
      { dx: 1, dy: -1 },
      { dx: 1, dy: 0 },
      { dx: 1, dy: 1 },
      { dx: 2, dy: -1 },
      { dx: 2, dy: 0 },
      { dx: 2, dy: 1 },
      { dx: 3, dy: 0 },
    ],
    skills: [
      {
        id: 'sk-cayenne-flash-cut',
        name: '猛火快切',
        description: '持续 12 秒，攻击力提升 75%、攻速 +60，连续劈出炙热飞刃收割空中与地面先头部队。',
        accentColor: '#F97316',
        iconUrl: cayenneSkill1Url,
        spType: 'attack',
        triggerType: 'manual',
        initSp: 5,
        maxSp: 16,
        duration: 12,
        resetAttackCooldown: true,
        effects: {
          atkMultiplier: 1.75,
          aspdBonus: 60,
        },
      },
      {
        id: 'sk-cayenne-molten-edge',
        name: '熔芯炙刃',
        description:
          '持续 15 秒，攻击力提升 95%、无视目标 50% 防御，命中附加焦椒灼烧，每秒造成 160 点真实伤害、持续 3 秒。',
        accentColor: '#DC2626',
        iconUrl: cayenneSkill2Url,
        spType: 'auto',
        triggerType: 'manual',
        initSp: 10,
        maxSp: 28,
        duration: 15,
        resetAttackCooldown: true,
        effects: {
          atkMultiplier: 1.95,
          defPenPct: 0.5,
          onHitBuff: {
            id: 'buff-cayenne-scorch',
            label: '焦椒灼烧',
            duration: 3.0,
            color: '#EF4444',
            effects: { dotPerSec: 160 },
          },
        },
      },
    ],
    voiceLines: {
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
    },
    visual: {
      primaryColor: '#991B1B',
      secondaryColor: '#F97316',
      outlineColor: '#270909',
      cheekColor: '#FDA4AF',
      motif: 'cayenne',
      avatarUrl: cayenneAvatarUrl,
      portraitId: 'cayenne',
      portraitE2Id: 'cayenne:e2',
    },
  },
];

export const CHAPTER1_OPERATOR_MAP: Record<string, OperatorDef> = Object.fromEntries(
  CHAPTER1_OPERATORS.map((operator) => [operator.id, operator]),
);
