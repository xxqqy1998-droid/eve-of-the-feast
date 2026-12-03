import merlotAvatarUrl from '../assets/characters/merlot/avatar.webp';
import merlotSkill1Url from '../assets/characters/merlot/skill_s1.webp';
import merlotSkill2Url from '../assets/characters/merlot/skill_s2.webp';
import merlotSkill3Url from '../assets/characters/merlot/skill_s3.webp';
import merlotVoJaDeployUrl from '../assets/audio/vo/merlot/ja/deploy.wav';
import merlotVoJaHomeTapUrl from '../assets/audio/vo/merlot/ja/homeTap.wav';
import merlotVoJaHomeTap2Url from '../assets/audio/vo/merlot/ja/homeTap2.wav';
import merlotVoJaHomeTap3Url from '../assets/audio/vo/merlot/ja/homeTap3.wav';
import merlotVoJaSelectUrl from '../assets/audio/vo/merlot/ja/select.wav';
import merlotVoJaSkill1Url from '../assets/audio/vo/merlot/ja/skill1.wav';
import merlotVoJaSkill2Url from '../assets/audio/vo/merlot/ja/skill2.wav';
import merlotVoJaSkill3Url from '../assets/audio/vo/merlot/ja/skill3.wav';
import merlotVoJaVictoryUrl from '../assets/audio/vo/merlot/ja/victory.wav';
import merlotVoZhDeployUrl from '../assets/audio/vo/merlot/zh/deploy.wav';
import merlotVoZhHomeTapUrl from '../assets/audio/vo/merlot/zh/homeTap.wav';
import merlotVoZhHomeTap2Url from '../assets/audio/vo/merlot/zh/homeTap2.wav';
import merlotVoZhHomeTap3Url from '../assets/audio/vo/merlot/zh/homeTap3.wav';
import merlotVoZhSelectUrl from '../assets/audio/vo/merlot/zh/select.wav';
import merlotVoZhSkill1Url from '../assets/audio/vo/merlot/zh/skill1.wav';
import merlotVoZhSkill2Url from '../assets/audio/vo/merlot/zh/skill2.wav';
import merlotVoZhSkill3Url from '../assets/audio/vo/merlot/zh/skill3.wav';
import merlotVoZhVictoryUrl from '../assets/audio/vo/merlot/zh/victory.wav';
import { RANGE_RANGED_3X3, STANDARD_REDEPLOY_TIME } from './archetypes';
import type { OffsetPos, OperatorDef } from './types';

const MERLOT_NORMAL_RANGE: OffsetPos[] = [
  { dx: 0, dy: -1 },
  { dx: 0, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: 1, dy: -1 },
  { dx: 1, dy: 0 },
  { dx: 1, dy: 1 },
  { dx: 2, dy: -1 },
  { dx: 2, dy: 0 },
  { dx: 2, dy: 1 },
  { dx: 3, dy: 0 },
];

/** S2 永续范围：前方 4×3（12 格） */
const MERLOT_VINTAGE_RANGE: OffsetPos[] = [
  { dx: 0, dy: -1 },
  { dx: 0, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: 1, dy: -1 },
  { dx: 1, dy: 0 },
  { dx: 1, dy: 1 },
  { dx: 2, dy: -1 },
  { dx: 2, dy: 0 },
  { dx: 2, dy: 1 },
  { dx: 3, dy: -1 },
  { dx: 3, dy: 0 },
  { dx: 3, dy: 1 },
];

/** S3 决战范围：前方 4×3 + 自身两侧 + 正前第 5 格（15 格酒香域） */
const MERLOT_TOAST_RANGE: OffsetPos[] = [
  { dx: -1, dy: -1 },
  { dx: -1, dy: 1 },
  ...MERLOT_VINTAGE_RANGE,
  { dx: 4, dy: 0 },
];

export const MERLOT_OPERATOR: OperatorDef = {
  id: 'op-merlot',
  name: '醉酿·梅洛',
  codename: 'MERLOT',
  title: '发酵湿地 · 漫香炼味师',
  role: 'caster',
  archetypeId: 'caster-splash',
  rarity: 3,
  eliteMax: 2,
  growth: {
    hpPerLevel: 5.5,
    atkPerLevel: 2.6,
    defPerLevel: 0.45,
    resPerElite: 3,
    costByElite: [24, 26, 28],
    maxLevelByElite: [50, 80, 90],
  },
  talents: [
    {
      id: 'tal-merlot-acid-dot',
      name: '醒发酸蚀',
      description:
        '精0初始解锁：攻击力 +4%；攻击命中敌人时，为其附加 4 秒「醇酿酸蚀」（每秒造成相当于梅洛攻击力 15% 的法术持续伤害，重复命中刷新持续时间）。',
      unlockElite: 0,
      effects: { atkPct: 0.04 },
      mechanic: {
        kind: 'attack-dot',
        dotAtkRatio: 0.15,
        attackDot: {
          tag: 'merlot-acid',
          buff: {
            id: 'buff-talent-merlot-acid',
            dotVisual: 'poison',
            label: '醇酿酸蚀',
            duration: 4,
            color: '#9333EA',
            effects: { dotDamageType: 'arts' },
          },
        },
      },
    },
    {
      id: 'tal-merlot-afterglow',
      name: '微醺余温',
      description:
        '精2解锁：攻击命中前已带有自身「醇酿酸蚀」的敌人时，本次直接伤害提高 12%，并对仍存活的目标额外结算 1 次酸蚀跳伤（不刷新持续时间与下一跳计时）。',
      unlockElite: 2,
      mechanic: {
        kind: 'attack-dot-followup',
        requiredAttackDotId: 'buff-talent-merlot-acid',
        dotTargetDamageBonus: 0.12,
        dotExtraTick: true,
        dotSpGain: 0,
        dotSpCooldown: 2,
      },
    },
  ],
  deployType: 'high',
  cost: 24,
  redeployTime: STANDARD_REDEPLOY_TIME,
  blockCount: 0,
  maxHp: 1380,
  atk: 610,
  def: 120,
  res: 22,
  attackInterval: 2.35,
  attackWindup: 0.25,
  projectileSpeed: 7.5,
  damageType: 'arts',
  canTargetAir: true,
  splashRadius: 1.35,
  range: RANGE_RANGED_3X3,
  rangeByElite: {
    0: RANGE_RANGED_3X3,
    1: MERLOT_NORMAL_RANGE,
    2: MERLOT_NORMAL_RANGE,
  },
  skills: [
    {
      id: 'sk-merlot-bubble-bomb',
      name: '醒发气泡弹',
      description:
        '下一次攻击改为投掷大号醒发气泡弹，造成 {{atkPercent}}% 攻击力的法术伤害，溅射半径扩大至 1.6 格。',
      accentColor: '#A855F7',
      iconUrl: merlotSkill1Url,
      spType: 'auto',
      triggerType: 'auto',
      enhanceNextAttack: true,
      initSp: 0,
      maxSp: 6,
      duration: 0,
      range: 'self',
      effects: {
        atkMultiplier: 1.55,
        aoeSplashRadius: 1.6,
      },
    },
    {
      id: 'sk-merlot-vintage-flow',
      name: '陈酿长流',
      description:
        '开启后{{duration}}生效（持续至撤退或战斗结束）：攻击范围小幅扩大至前方 4×3，攻击力 +{{atkBonus}}%，攻速 +{{aspdBonus}}，溅射半径扩大至 1.55 格，技能期间新施加或刷新的「醇酿酸蚀」每秒持续伤害提高至 {{dotMultiplier}} 倍。',
      accentColor: '#7E22CE',
      iconUrl: merlotSkill2Url,
      spType: 'auto',
      triggerType: 'manual',
      initSp: 0,
      maxSp: 58,
      duration: 0,
      isPermanent: true,
      range: MERLOT_VINTAGE_RANGE,
      resetAttackCooldown: true,
      effects: {
        atkMultiplier: 1.32,
        aspdBonus: 15,
        aoeSplashRadius: 1.55,
        dotMultiplier: 1.35,
        dotMultiplierTag: 'merlot-acid',
      },
    },
    {
      id: 'sk-merlot-toast-domain',
      name: '圣窖祝酒域',
      description:
        '{{duration}} 秒内展开广域祝酒阵（前方 4×3 含自身两侧与正前远端），攻击力 +{{atkBonus}}%，溅射半径扩大至 1.85 格，技能期间新施加或刷新的「醇酿酸蚀」每秒持续伤害提高至 {{dotMultiplier}} 倍。',
      accentColor: '#C026D3',
      iconUrl: merlotSkill3Url,
      spType: 'auto',
      triggerType: 'manual',
      initSp: 15,
      maxSp: 48,
      duration: 18,
      range: MERLOT_TOAST_RANGE,
      resetAttackCooldown: true,
      effects: {
        atkMultiplier: 1.85,
        aoeSplashRadius: 1.85,
        dotMultiplier: 2.0,
        dotMultiplierTag: 'merlot-acid',
      },
    },
  ],
  voiceLines: {
    homeTap: {
      text: '呜……店长身上的麦香味好暖呀，再让我多蹭一会儿嘛，就一小口……',
      textJa: 'んぅ……店長さんのパンの香り、とっても温かいですね。もう少しだけ、そばにいていいですか……？',
      audioUrls: { zh: merlotVoZhHomeTapUrl, ja: merlotVoJaHomeTapUrl },
    },
    homeTap2: {
      text: '头纱？是为了遮住太阳别晒坏酵母菌啦~ 至于肩带滑掉……大概是酒窖里太闷热了吧，呼唔。',
      textJa: 'ベールですか？酵母ちゃんたちが日差しで弱らないようにですよ。肩紐が落ちてるのは……たぶん、お酒でぽかぽかしてるせいですねぇ。',
      audioUrls: { zh: merlotVoZhHomeTap2Url, ja: merlotVoJaHomeTap2Url },
    },
    homeTap3: {
      text: '打烊之后，店长要不要陪我下地窖试喝今年新酿？不许跑哦，我会把你藏进最深的那排酒桶里。',
      textJa: '閉店のあと、地下室で今年の新酒を試飲しませんか？逃げちゃダメですよ、一番奥の樽のそばに隠してしまいますから。',
      audioUrls: { zh: merlotVoZhHomeTap3Url, ja: merlotVoJaHomeTap3Url },
    },
    deploy: {
      text: '呼唔……醒发壶已经冒泡了，就让这些铁皮罐头尝尝陈酿的滋味吧。',
      textJa: 'ふぁ……発酵壺がぷくぷく言ってますね。このブリキの缶詰さんたちにも、熟成の味を教えてあげましょう。',
      audioUrls: { zh: merlotVoZhDeployUrl, ja: merlotVoJaDeployUrl },
    },
    select: {
      text: '嗯？店长叫我吗……还是想借我的手暖暖？',
      textJa: 'ん……店長さん、呼びましたか？それとも、おててを温めたいんですか？',
      audioUrls: { zh: merlotVoZhSelectUrl, ja: merlotVoJaSelectUrl },
    },
    skill1: {
      text: '噗通~ 满溢的酸蚀气泡，要炸开咯！',
      textJa: 'ぽちゃん♪ あふれた発酵バブル、はじけちゃいますよっ！',
      audioUrls: { zh: merlotVoZhSkill1Url, ja: merlotVoJaSkill1Url },
    },
    skill2: {
      text: '这壶老酿啊……一旦倒出来，可就不会轻易停下咯，店长。',
      textJa: 'この古酒はですね……一度注ぎ始めたら、もう簡単には止まりませんよ、店長さん。',
      audioUrls: { zh: merlotVoZhSkill2Url, ja: merlotVoJaSkill2Url },
    },
    skill3: {
      text: '以百年圣窖之名敬各位一杯——连同铁壳一起，慢慢融化在微醺里吧！',
      textJa: '百年聖窖の名のもとに、乾杯です——硬い殻ごと、ほろ酔いの中にゆっくり溶けてしまいましょう♪',
      audioUrls: { zh: merlotVoZhSkill3Url, ja: merlotVoJaSkill3Url },
    },
    victory: {
      text: '呼……好热呀，肩带又滑下来了……店长，过来扶我一下嘛，我的脚软软的~',
      textJa: 'ふぅ……ぽかぽかして、また紐がずり落ちちゃいました……店長さん、支えてくださいな。足がふらふらですぅ。',
      audioUrls: { zh: merlotVoZhVictoryUrl, ja: merlotVoJaVictoryUrl },
    },
  },
  visual: {
    primaryColor: '#DDD6FE',
    secondaryColor: '#9333EA',
    outlineColor: '#4C1D95',
    cheekColor: '#FDA4AF',
    motif: 'merlot',
    avatarUrl: merlotAvatarUrl,
    portraitId: 'merlot',
    expressionPortraitIds: {
      normal: 'merlot:expr_normal',
      happy: 'merlot:expr_happy',
      focus: 'merlot:expr_focus',
      surprised: 'merlot:expr_surprised',
      blink: 'merlot:expr_normal',
      hurt: 'merlot:expr_surprised',
    },
    portraitE2Id: 'merlot:e2',
    rigId: 'merlot',
  },
};
