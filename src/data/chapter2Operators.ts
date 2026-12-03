import aniseAvatarUrl from '../assets/characters/anise/avatar.webp';
import aniseSkill1Url from '../assets/characters/anise/skill_s1.webp';
import aniseSkill2Url from '../assets/characters/anise/skill_s2.webp';
import aniseSkill3Url from '../assets/characters/anise/skill_s3.webp';
import cassiaAvatarUrl from '../assets/characters/cassia/avatar.webp';
import cassiaSkill1Url from '../assets/characters/cassia/skill_s1.webp';
import cassiaSkill2Url from '../assets/characters/cassia/skill_s2.webp';
import cuminAvatarUrl from '../assets/characters/cumin/avatar.webp';
import cuminSkill1Url from '../assets/characters/cumin/skill_s1.webp';
import cuminSkill2Url from '../assets/characters/cumin/skill_s2.webp';
import gingerAvatarUrl from '../assets/characters/ginger/avatar.webp';
import gingerSkill1Url from '../assets/characters/ginger/skill_s1.webp';
import gingerSkill2Url from '../assets/characters/ginger/skill_s2.webp';
import gingerSkill3Url from '../assets/characters/ginger/skill_s3.webp';
import mishaAvatarUrl from '../assets/characters/misha/avatar.webp';
import mishaSkill1Url from '../assets/characters/misha/skill_s1.webp';
import { getCh2VoiceAudioUrls } from '../assets/ch2VoiceAssets';
import {
  getArchetype,
  getArchetypeRedeployTime,
  RANGE_MEDIC_AOE_E0,
  RANGE_MELEE_2,
  RANGE_SELF_1,
  STANDARD_REDEPLOY_TIME,
} from './archetypes';
import type { OffsetPos, OperatorDef, VoiceLineDef, VoiceLineSlot } from './types';

function withCh2VoiceAudio(
  character: 'anise' | 'ginger' | 'cassia' | 'cumin' | 'misha',
  lines: Partial<Record<VoiceLineSlot, VoiceLineDef>>,
): Partial<Record<VoiceLineSlot, VoiceLineDef>> {
  return Object.fromEntries(
    Object.entries(lines).map(([slot, def]) => [
      slot,
      def ? { ...def, audioUrls: getCh2VoiceAudioUrls(character, slot as VoiceLineSlot) } : def,
    ]),
  );
}

const SURROUNDING_AURA_RANGE: OffsetPos[] = [-1, 0, 1].flatMap((dx) =>
  [-1, 0, 1].map((dy) => ({ dx, dy })),
);

const GINGER_AOE_RANGE: OffsetPos[] = [
  ...(getArchetype('medic-aoe')?.defaultRange ??
    [-1, 0, 1, 2].flatMap((dx) => [-1, 0, 1].map((dy) => ({ dx, dy })))),
];

const GINGER_S3_SANCTUARY_RANGE: OffsetPos[] = [
  ...GINGER_AOE_RANGE,
  { dx: 3, dy: -1 },
  { dx: 3, dy: 0 },
  { dx: 3, dy: 1 },
];

export const ANISE_OPERATOR: OperatorDef = {
  id: 'op-anise',
  name: '炙铜·茴香',
  codename: 'ANISE',
  title: '香辛炽邦 · 铸锅卫',
  role: 'defender',
  archetypeId: 'defender-protector',
  rarity: 3,
  eliteMax: 2,
  growth: {
    hpPerLevel: 12.5,
    atkPerLevel: 2.1,
    defPerLevel: 3.4,
    resPerElite: 4,
    costByElite: [18, 20, 20],
    maxLevelByElite: [50, 80, 90],
  },
  talents: [
    {
      id: 'tal-anise-pot-wall',
      name: '铸锅厚壁',
      description:
        '初始解锁。防御力 +6%、法术抗性 +5。受到敌人攻击时获得 1 层「蓄热守御」，每层防御力 +5%、法术抗性 +3，最多 5 层。持续 6 秒，再次受击时刷新持续时间。',
      unlockElite: 0,
      effects: { defPct: 0.06, resFlat: 5 },
      mechanic: {
        kind: 'hit-defense-stack',
        hitStackBuff: {
          id: 'buff-anise-pot-heat',
          label: '蓄热守御',
          duration: 6,
          color: '#D97706',
          effects: {},
        },
        maxStacks: 5,
        defPctPerStack: 0.05,
        resFlatPerStack: 3,
        stackDuration: 6,
      },
    },
    {
      id: 'tal-anise-ember-rebound',
      name: '赤铜反震',
      description:
        '精英二解锁。防御力 +4%。受到敌人攻击时，对攻击者施加 4 秒「滚汤灼烫」，每秒造成 55 点真实伤害。',
      unlockElite: 2,
      effects: { defPct: 0.04 },
      mechanic: {
        kind: 'retaliate-on-hit',
        retaliationBuff: {
          id: 'buff-anise-rebound-burn',
          dotVisual: 'burn',
          label: '滚汤灼烫',
          duration: 4,
          color: '#EA580C',
          effects: { dotPerSec: 55, dotDamageType: 'true' },
        },
      },
    },
  ],
  deployType: 'ground',
  cost: 18,
  redeployTime: STANDARD_REDEPLOY_TIME,
  blockCount: 3,
  maxHp: 2150,
  atk: 420,
  def: 490,
  res: 15,
  attackInterval: 1.25,
  attackWindup: 0.28,
  damageType: 'physical',
  canTargetAir: false,
  tauntLevel: 1,
  range: RANGE_SELF_1,
  rangeByElite: {
    0: RANGE_SELF_1,
    1: RANGE_SELF_1,
    2: RANGE_SELF_1,
  },
  skills: [
    {
      id: 'sk-anise-lid-parry',
      name: '八角护盖',
      description:
        '可充能 {{charges}} 次。下一次普攻造成相当于攻击力 {{atkPercent}}% 的物理伤害，并获得 {{instantShield}} 点护盾。',
      accentColor: '#F59E0B',
      iconUrl: aniseSkill1Url,
      spType: 'auto',
      triggerType: 'auto',
      enhanceNextAttack: true,
      initSp: 3,
      maxSp: 7,
      maxCharges: 2,
      duration: 0,
      range: 'self',
      effects: {
        atkMultiplier: 1.6,
        instantShield: 420,
      },
    },
    {
      id: 'sk-anise-copper-bastion',
      name: '铜锅守阵',
      description:
        '开启时以{{activationForce}}推开周围敌人，获得 {{shield}} 点护盾。持续 {{duration}} 秒，期间防御力 +{{defBonus}}%，每秒回复 50 点生命，周围敌人攻速 -25、移速降低 30%。',
      accentColor: '#EA580C',
      iconUrl: aniseSkill2Url,
      spType: 'auto',
      triggerType: 'manual',
      initSp: 10,
      maxSp: 28,
      duration: 15,
      range: SURROUNDING_AURA_RANGE,
      effects: {
        defMultiplier: 1.65,
        activationDisplacement: { kind: 'push', force: 1 },
        selfBuff: {
          id: 'buff-anise-bastion',
          label: '铜锅守阵',
          duration: 15,
          color: '#F59E0B',
          effects: { shieldAmount: 950, hotPerSec: 50 },
        },
        enemyAura: {
          id: 'aura-anise-steam',
          label: '炙锅热浪',
          duration: 0.5,
          color: '#FB923C',
          effects: { aspdBonus: -25, moveSpeedMultiplier: 0.7 },
        },
      },
    },
    {
      id: 'sk-anise-boiling-pot',
      name: '炙铜沸锅',
      description:
        '开启时获得 {{shield}} 点护盾。持续 {{duration}} 秒，期间阻挡数 +1、攻击力 +{{atkBonus}}%、防御力 +{{defBonus}}%，每秒回复 85 点生命。领域内的敌人每秒受到 120 点法术灼烧伤害，攻速 -30、移速降低 35%。',
      accentColor: '#DC2626',
      iconUrl: aniseSkill3Url,
      spType: 'auto',
      triggerType: 'manual',
      initSp: 18,
      maxSp: 45,
      duration: 20,
      range: 'self',
      auraRange: SURROUNDING_AURA_RANGE,
      resetAttackCooldown: true,
      effects: {
        blockCountBonus: 1,
        atkMultiplier: 1.45,
        defMultiplier: 1.9,
        selfBuff: {
          id: 'buff-anise-boiling-pot',
          label: '炙铜沸锅',
          duration: 20,
          color: '#EF4444',
          effects: { shieldAmount: 1400, hotPerSec: 85 },
        },
        enemyAura: {
          id: 'aura-anise-boiling-domain',
          label: '沸锅滚汤',
          dotVisual: 'burn',
          duration: 0.5,
          color: '#DC2626',
          effects: { dotPerSec: 120, dotDamageType: 'arts', moveSpeedMultiplier: 0.65, aspdBonus: -30 },
        },
      },
    },
  ],
  voiceLines: withCh2VoiceAudio('anise', {
    homeTap: {
      text: '站在店长身边是为了执行贴身监督职责——记录三餐盐分而已，别用那种眼神看过来。',
      textJa: '店長さんの隣にいるのは監視任務の一環です。三食の塩分を記録しているだけですから、そんな目で見ないでください。',
    },
    homeTap2: {
      text: '前襟那层黑网纱？只是为了给胸甲散掉多余灶火热气！谁准你盯着看这么久的……',
      textJa: '胸元の黒いメッシュですか？熱気を逃がすための通気仕様です！……じっと見るのは規則違反ですよ。',
    },
    homeTap3: {
      text: '你昨晚看账本睡太晚了。这是按养生守则熬的骨汤，趁热喝完，剩下的账我帮你核对。',
      textJa: '昨夜は遅くまで起きていたでしょう。規則通りに煮込んだスープです、冷めないうちに飲んでください。',
    },
    deploy: {
      text: '炙铜深锅就位！在铜盖掀开之前，休想跨过这条火线半步！',
      textJa: '銅鍋展開！この蓋を越えて通すつもりはありません！',
    },
    select: {
      text: '口令收到，按《灶台守则》列阵。',
      textJa: '指示を受領。規律通りに配置へ。',
    },
    skill1: {
      text: '八角护盖合拢——弹开！',
      textJa: '八角の銅蓋、受け止めます！',
    },
    skill2: {
      text: '铜锅回温守阵！贴上来的铁皮，统统给老实退开！',
      textJa: '鉄壁の鍋陣！近づくなら火傷を覚悟しなさい！',
    },
    skill3: {
      text: '猛火滚沸，全锅闭锁！这口沸腾的炙铜深汤，谁也别想打破！',
      textJa: '烈火沸騰、全蓋封鎖！この煮えたぎる銅鍋は誰にも破らせません！',
    },
    victory: {
      text: '呼……火候收得还算齐整。袖口扣好，别被溅到热汤了……只是顺手提醒罢了。',
      textJa: 'ふぅ……火加減は合格点です。袖が汚れないよう気をつけて……べ、別に心配しているわけでは。',
    },
  }),
  visual: {
    primaryColor: '#F59E0B',
    secondaryColor: '#991B1B',
    outlineColor: '#5C3D2E',
    cheekColor: '#FDA4AF',
    motif: 'anise',
    avatarUrl: aniseAvatarUrl,
    portraitId: 'anise',
    expressionPortraitIds: {
      normal: 'anise:expr_normal',
      happy: 'anise:expr_happy',
      focus: 'anise:expr_focus',
      surprised: 'anise:expr_surprised',
      blink: 'anise:expr_normal',
      hurt: 'anise:expr_surprised',
    },
    portraitE2Id: 'anise:e2',
    rigId: 'anise',
  },
};

export const GINGER_OPERATOR: OperatorDef = {
  id: 'op-ginger',
  name: '蜜珀·姜花',
  codename: 'GINGER',
  title: '香辛炽邦 · 熏香食疗师',
  role: 'medic',
  archetypeId: 'medic-aoe',
  rarity: 3,
  eliteMax: 2,
  growth: {
    hpPerLevel: 5.5,
    atkPerLevel: 1.6,
    defPerLevel: 0.45,
    resPerElite: 4,
    costByElite: [17, 19, 19],
    maxLevelByElite: [50, 80, 90],
  },
  talents: [
    {
      id: 'tal-ginger-cool-nectar',
      name: '清凉甘露',
      description:
        '初始解锁。治疗力 +5%。为友方实际回复生命后，使其获得 5 秒「甘露」：法术抗性 +8，受到的持续伤害降低 30%、法术伤害降低 18%。',
      unlockElite: 0,
      effects: { atkPct: 0.05 },
      mechanic: {
        kind: 'heal-apply-buff',
        onHealBuff: {
          id: 'buff-ginger-nectar',
          label: '甘露',
          duration: 5,
          color: '#34D399',
          effects: {
            resFlat: 8,
            dotDamageTakenMultiplier: 0.7,
            artsDamageTakenMultiplier: 0.82,
          },
        },
      },
    },
    {
      id: 'tal-ginger-honey-aroma',
      name: '蜜珀蕴香',
      description: '精英二解锁。治疗力 +6%、攻速 +6。',
      unlockElite: 2,
      effects: { atkPct: 0.06, aspdBonus: 6 },
    },
  ],
  deployType: 'high',
  cost: 17,
  redeployTime: STANDARD_REDEPLOY_TIME,
  blockCount: 0,
  maxHp: 1420,
  atk: 315,
  def: 115,
  res: 15,
  attackInterval: 2.85,
  attackWindup: 0.24,
  projectileSpeed: 9,
  damageType: 'heal',
  canTargetAir: false,
  range: RANGE_MEDIC_AOE_E0,
  rangeByElite: {
    0: RANGE_MEDIC_AOE_E0,
    1: GINGER_AOE_RANGE,
    2: GINGER_AOE_RANGE,
  },
  skills: [
    {
      id: 'sk-ginger-iced-dew',
      name: '冰镇桂蜜',
      description:
        '下一次治疗以 {{atkPercent}}% 的治疗力，同时治疗至多 {{targets}} 名生命比例最低的友方。',
      accentColor: '#FBBF24',
      iconUrl: gingerSkill1Url,
      spType: 'auto',
      triggerType: 'auto',
      enhanceNextAttack: true,
      initSp: 2,
      maxSp: 5,
      duration: 0,
      range: 'self',
      effects: {
        atkMultiplier: 1.55,
        maxTargets: 4,
      },
    },
    {
      id: 'sk-ginger-herbal-mist',
      name: '姜花薄雾',
      description:
        '持续 {{duration}} 秒，期间攻速 +{{aspdBonus}}、治疗力 +{{atkBonus}}%，每次最多治疗 {{targets}} 名友方。',
      accentColor: '#10B981',
      iconUrl: gingerSkill2Url,
      spType: 'auto',
      triggerType: 'manual',
      initSp: 12,
      maxSp: 30,
      duration: 18,
      resetAttackCooldown: true,
      effects: {
        atkMultiplier: 1.35,
        aspdBonus: 45,
        maxTargets: 4,
      },
    },
    {
      id: 'sk-ginger-amber-sanctuary',
      name: '蜜珀清凉结界',
      description:
        '持续 {{duration}} 秒，期间扩大治疗范围，治疗力 +{{atkBonus}}%、攻速 +{{aspdBonus}}，每次最多治疗 {{targets}} 名友方。结界内的友方每秒回复 65 点生命，法术抗性 +15，受到的持续伤害降低 35%、法术伤害降低 32%。',
      accentColor: '#059669',
      iconUrl: gingerSkill3Url,
      spType: 'auto',
      triggerType: 'manual',
      initSp: 20,
      maxSp: 48,
      duration: 22,
      range: GINGER_S3_SANCTUARY_RANGE,
      auraRange: GINGER_S3_SANCTUARY_RANGE,
      resetAttackCooldown: true,
      effects: {
        atkMultiplier: 1.65,
        aspdBonus: 55,
        maxTargets: 5,
        allyAura: {
          id: 'buff-ginger-sanctuary',
          label: '蜜珀结界',
          duration: 0.5,
          color: '#6EE7B7',
          effects: {
            hotPerSec: 65,
            resFlat: 15,
            dotDamageTakenMultiplier: 0.65,
            artsDamageTakenMultiplier: 0.68,
          },
        },
      },
    },
  ],
  voiceLines: withCh2VoiceAudio('ginger', {
    homeTap: {
      text: '好烫呀，外面的石头都在冒烟呢……店长袖子凉凉的，让我靠在肩头降降温嘛。',
      textJa: 'あついぃ……外の石畳まで焼けていますねぇ。店長さんの涼しい袖に、少し寄りかかってもいいですか？',
    },
    homeTap2: {
      text: '这颗琥珀姜糖刚含化的哟……嘴里还有点桂花甜香，店长要尝一小口吗？',
      textJa: 'ほら、冷たい金木犀と生姜の琥珀飴ですよ。指先に蜜がついちゃいました……舐めてみます？',
    },
    homeTap3: {
      text: '温室玻璃房哪有你的工作台旁边舒服呀？午睡时间到了，我就把枕头放这儿不走啦。',
      textJa: '温室よりも店長さんの隣がいちばん涼しくて落ち着きますね。もうこのまま動きたくないなぁ。',
    },
    deploy: {
      text: '嗯……稍微点起清凉香雾，大家别硬扛热浪呀。',
      textJa: 'はぁい……涼しい薬香を焚きますね。みんな無理はだめですよ。',
    },
    select: {
      text: '慢一点也不急哦，我看着火候呢。',
      textJa: '慌てなくて大丈夫、ちゃんと見ていますから。',
    },
    skill1: {
      text: '冰镇桂蜜露，先给你们润润嗓子~',
      textJa: 'ひんやり甘い甘露のお裾分け、どうぞ♪',
    },
    skill2: {
      text: '姜花薄雾起，把身上的火毒统统吹散吧。',
      textJa: '薄荷と生姜の霧で、熱気を全部やわらげてあげますね。',
    },
    skill3: {
      text: '清冽冰髓满溢——就算滚烫铁炉压过来，有这阵冷香护着也绝对不会烫伤哦。',
      textJa: '清涼たる蜜珀の結界……どんな灼熱も、この涼風には届きませんよ。',
    },
    victory: {
      text: '总算打完啦……店长快过来，指尖还凉不凉？正好替我揉揉太阳穴嘛。',
      textJa: 'ふぅ、おしまいですね……店長さん、まだひんやりしています？ほっぺた、もう少し貸してください♪',
    },
  }),
  visual: {
    primaryColor: '#FDE68A',
    secondaryColor: '#10B981',
    outlineColor: '#5C3D2E',
    cheekColor: '#FDA4AF',
    motif: 'ginger',
    avatarUrl: gingerAvatarUrl,
    portraitId: 'ginger',
    expressionPortraitIds: {
      normal: 'ginger:expr_normal',
      happy: 'ginger:expr_happy',
      focus: 'ginger:expr_focus',
      surprised: 'ginger:expr_surprised',
      blink: 'ginger:expr_normal',
      hurt: 'ginger:expr_surprised',
    },
    portraitE2Id: 'ginger:e2',
    rigId: 'ginger',
  },
};

export const CASSIA_OPERATOR: OperatorDef = {
  id: 'op-cassia',
  name: '琥珀·卡西',
  codename: 'CASSIA',
  title: '香辛炽邦 · 摇铃侍者',
  role: 'vanguard',
  archetypeId: 'vanguard-flagbearer',
  rarity: 2,
  eliteMax: 2,
  growth: {
    hpPerLevel: 5.5,
    atkPerLevel: 1.5,
    defPerLevel: 0.9,
    costByElite: [8, 10, 10],
    maxLevelByElite: [45, 60, 70],
  },
  talents: [
    {
      id: 'tal-cassia-bells',
      name: '夜市熟客',
      description: '精英一解锁。基础部署费用 -1，再部署时间缩短 8%。',
      unlockElite: 1,
      effects: { costFlat: -1, redeployTimePct: -0.08 },
    },
  ],
  deployType: 'ground',
  cost: 8,
  redeployTime: STANDARD_REDEPLOY_TIME,
  blockCount: 1,
  maxHp: 1120,
  atk: 310,
  def: 195,
  res: 0,
  attackInterval: 1.3,
  attackWindup: 0.25,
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
      id: 'sk-cassia-order-bell',
      name: '催单摇铃',
      description:
        '持续 {{duration}} 秒，期间停止阻挡，每秒回复 {{costPerSec}} 点部署费用，完整持续共回复 {{costOverDuration}} 点。',
      accentColor: '#F59E0B',
      iconUrl: cassiaSkill1Url,
      spType: 'auto',
      triggerType: 'manual',
      initSp: 8,
      maxSp: 22,
      duration: 10,
      range: 'self',
      effects: {
        costPerSec: 1.4,
        blockCountBonus: -1,
      },
    },
    {
      id: 'sk-cassia-night-rally',
      name: '夜市欢铃',
      description:
        '持续 {{duration}} 秒，期间停止阻挡，每秒回复 {{costPerSec}} 点部署费用，完整持续共回复 {{costOverDuration}} 点。周围八格的队友攻速 +18，每秒回复 45 点生命。',
      accentColor: '#D97706',
      iconUrl: cassiaSkill2Url,
      spType: 'auto',
      triggerType: 'manual',
      initSp: 6,
      maxSp: 26,
      duration: 15,
      effects: {
        costPerSec: 1.2,
        blockCountBonus: -1,
        allyAura: {
          id: 'buff-cassia-night-rally',
          label: '夜市欢铃',
          duration: 0.5,
          color: '#FBBF24',
          effects: { aspdBonus: 18, hotPerSec: 45 },
        },
      },
    },
  ],
  voiceLines: withCh2VoiceAudio('cassia', {
    homeTap: {
      text: '叮铃铃！店长早安！刚出炉的糖霜肉桂卷香飘三条街，第一块永远留给大掌柜！',
      textJa: 'チリンチリン♪店長さんおはよう！焼きたてのシナモンロール、一番乗りは店長さんの分ですよ！',
    },
    homeTap2: {
      text: '这串黄铜铃可是我的招牌宝贝，摇两下整条黑椒夜市都要回头看咱们的餐车呢！',
      textJa: 'この真鍮ベルを鳴らせば、夜市の隅までお客さんが振り返ってくれますからね！',
    },
    homeTap3: {
      text: '今天营业额要是再翻一番，店长可别忘了给导游小姐加一份黄油蜂蜜津贴哦~',
      textJa: '今日の売り上げが伸びたら、道案内のご褒美にバターと蜂蜜のお小遣い、期待しちゃいますよ♪',
    },
    deploy: {
      text: '借过借过！卡西先抢个招客好摊位！',
      textJa: '通りますよっと！呼び込みの一等席はいただきです！',
    },
    select: {
      text: '喊堂报菜我最拿手，听指挥！',
      textJa: '注文の呼び出しなら任せてください！',
    },
    skill1: {
      text: '叮铃铃——熟客赶单啦！材料原料全速往后厨运过来！',
      textJa: 'チリンチリーン！常連さんが急ぎで仕込み材料を届けてくれますよ！',
    },
    skill2: {
      text: '黑椒夜市开张大吉！听见这阵欢铃声，大伙儿出锅手速都跟着提上来咯！',
      textJa: '夜市の大繁盛タイムです！この鈴の音に合わせて、みんなの手も弾みますよ！',
    },
    victory: {
      text: '收摊盘账啰！今天又攒下满满一匣子好材料，这波合作绝对血赚，店长！',
      textJa: 'お会計ぴったり大黒字！これなら次の仕入れも余裕ですね、店長さん！',
    },
  }),
  visual: {
    primaryColor: '#FBBF24',
    secondaryColor: '#B45309',
    outlineColor: '#5C3D2E',
    cheekColor: '#FCA5A5',
    motif: 'cassia',
    avatarUrl: cassiaAvatarUrl,
    portraitId: 'cassia',
    expressionPortraitIds: {
      normal: 'cassia:expr_normal',
      happy: 'cassia:expr_happy',
      focus: 'cassia:expr_focus',
      surprised: 'cassia:expr_surprised',
      blink: 'cassia:expr_normal',
      hurt: 'cassia:expr_surprised',
    },
    portraitE2Id: 'cassia:e2',
    rigId: 'cassia',
  },
};

export const CUMIN_OPERATOR: OperatorDef = {
  id: 'op-cumin',
  name: '炽砂·库敏',
  codename: 'CUMIN',
  title: '香辛炽邦 · 急送外烩',
  role: 'specialist',
  archetypeId: 'specialist-executor',
  rarity: 2,
  eliteMax: 2,
  growth: {
    hpPerLevel: 7.5,
    atkPerLevel: 2.3,
    defPerLevel: 1.0,
    costByElite: [7, 8, 8],
    maxLevelByElite: [45, 60, 70],
  },
  talents: [
    {
      id: 'tal-cumin-express',
      name: '三分钟必达',
      description: '精英一解锁。再部署时间缩短 12%，攻速 +12、攻击力 +6%。',
      unlockElite: 1,
      effects: { redeployTimePct: -0.12, aspdBonus: 12, atkPct: 0.06 },
    },
  ],
  deployType: 'ground',
  cost: 7,
  redeployTime: getArchetypeRedeployTime('specialist-executor'),
  blockCount: 1,
  maxHp: 1320,
  atk: 465,
  def: 210,
  res: 0,
  attackInterval: 0.93,
  attackWindup: 0.2,
  damageType: 'physical',
  canTargetAir: false,
  tauntLevel: 0,
  range: RANGE_MELEE_2,
  rangeByElite: {
    0: RANGE_MELEE_2,
    1: RANGE_MELEE_2,
    2: RANGE_MELEE_2,
  },
  skills: [
    {
      id: 'sk-cumin-skewer-flurry',
      name: '炙串乱舞',
      description:
        '部署后遇到有效目标时自动发动。持续 {{duration}} 秒，期间攻击力 +{{atkBonus}}%、攻速 +{{aspdBonus}}，获得 55% 物理闪避。',
      accentColor: '#EA580C',
      iconUrl: cuminSkill1Url,
      spType: 'auto',
      triggerType: 'auto',
      requiresTarget: true,
      initSp: 18,
      maxSp: 18,
      duration: 10,
      resetAttackCooldown: true,
      effects: {
        atkMultiplier: 1.45,
        aspdBonus: 45,
        physicalDodge: 0.55,
      },
    },
    {
      id: 'sk-cumin-alley-ambush',
      name: '辣雾截击',
      description:
        '发动时以{{activationForce}}推开范围内的敌人。持续 {{duration}} 秒，期间攻击力 +{{atkBonus}}%。发动和普攻命中时施加 2.5 秒束缚与持续法术伤害，每秒 65 点。',
      accentColor: '#DC2626',
      iconUrl: cuminSkill2Url,
      spType: 'auto',
      triggerType: 'auto',
      requiresTarget: true,
      initSp: 22,
      maxSp: 22,
      duration: 12,
      resetAttackCooldown: true,
      effects: {
        atkMultiplier: 1.5,
        activationDisplacement: { kind: 'push', force: 1 },
        onHitBuff: {
          id: 'buff-cumin-spice-bind',
          label: '辣雾呛目',
          duration: 2.5,
          color: '#EA580C',
          effects: { bind: true, dotPerSec: 65, dotDamageType: 'arts' },
        },
      },
    },
  ],
  voiceLines: withCh2VoiceAudio('cumin', {
    homeTap: {
      text: '工钱结清了？行，哪条暗道近道没人敢钻，直接指给我看。',
      textJa: '報酬はきっちり貰うよ。誰も通りたがらない裏路地の近道なら、あたしに任せな。',
    },
    homeTap2: {
      text: '腿上这俩罐子？辣椒面和烤孜然——撒出去比风沙还呛，专伺候那些躲在角落装乖的家伙。',
      textJa: '太もものボトル？唐辛子とクミンさ。目潰しに撒けば、どんな奴でもむせて動けなくなるよ。',
    },
    homeTap3: {
      text: '你这店长跟街面那些抠门老板不一样，卡点准、不乱卖人。这单跟着你跑，值。',
      textJa: 'あんたはケチな元締め連中と違って、引き際をわかってる。この仕事、悪くないね。',
    },
    deploy: {
      text: '三分钟必达——目标在哪，直接砸！',
      textJa: '三分以内にお届けだ――標的はそいつか！',
    },
    select: {
      text: '抄近道五秒到位，说。',
      textJa: '近道なら五秒で着く。指示しな。',
    },
    skill1: {
      text: '串叉连刺，糊一脸焦香烟灰吧你！',
      textJa: '串打ち連撃！スパイスの煙で視界ごと潰してやるよ！',
    },
    skill2: {
      text: '暗巷抢点截胡——敢架冷箭？先吃我一记滚烫辣雾！',
      textJa: '裏道から強襲！――狙撃の構えなんてさせないよ！',
    },
    victory: {
      text: '收工，超时算我的——正好卡点。回餐车顺两块卡西的肉桂边角料吃去了。',
      textJa: '配達完了、遅刻なし。さて、カシアのシナモンの切れ端でもつまみに行こうかな。',
    },
  }),
  visual: {
    primaryColor: '#EA580C',
    secondaryColor: '#991B1B',
    outlineColor: '#451A03',
    cheekColor: '#FB923C',
    motif: 'cumin',
    avatarUrl: cuminAvatarUrl,
    portraitId: 'cumin',
    expressionPortraitIds: {
      normal: 'cumin:expr_normal',
      happy: 'cumin:expr_happy',
      focus: 'cumin:expr_focus',
      surprised: 'cumin:expr_surprised',
      blink: 'cumin:expr_normal',
      hurt: 'cumin:expr_surprised',
    },
    portraitE2Id: 'cumin:e2',
    rigId: 'cumin',
  },
};

export const MISHA_OPERATOR: OperatorDef = {
  id: 'op-misha',
  name: '脆釜·米莎',
  codename: 'MISHA',
  title: '香辛炽邦 · 催单侍者',
  role: 'vanguard',
  archetypeId: 'vanguard-charger',
  rarity: 1,
  eliteMax: 1,
  growth: {
    hpPerLevel: 6.5,
    atkPerLevel: 2.2,
    defPerLevel: 1.1,
    costByElite: [6, 7, 7],
    maxLevelByElite: [30, 60, 60],
  },
  talents: [
    {
      id: 'tal-misha-crispy-charge',
      name: '脆响余温',
      description:
        '精英一解锁。在场击倒敌人时回复 1 点部署费用。主动撤退时全额返还本次实际支付的部署费用。',
      unlockElite: 1,
      effects: { retreatRefundRateFlat: 0.5 },
      mechanic: { kind: 'kill-cost', killCostGain: 1 },
    },
  ],
  deployType: 'ground',
  cost: 6,
  redeployTime: STANDARD_REDEPLOY_TIME,
  blockCount: 1,
  maxHp: 1180,
  atk: 430,
  def: 190,
  res: 0,
  attackInterval: 1.0,
  attackWindup: 0.24,
  damageType: 'physical',
  canTargetAir: false,
  range: RANGE_MELEE_2,
  rangeByElite: {
    0: RANGE_MELEE_2,
    1: RANGE_MELEE_2,
  },
  skills: [
    {
      id: 'sk-misha-bellows-slam',
      name: '鼓风急火',
      description:
        '可充能 {{charges}} 次。下一次普攻造成相当于攻击力 {{atkPercent}}% 的物理伤害。',
      accentColor: '#F59E0B',
      iconUrl: mishaSkill1Url,
      spType: 'auto',
      triggerType: 'auto',
      enhanceNextAttack: true,
      initSp: 1,
      maxSp: 5,
      maxCharges: 2,
      duration: 0,
      range: 'self',
      effects: {
        atkMultiplier: 1.75,
      },
    },
  ],
  voiceLines: withCh2VoiceAudio('misha', {
    homeTap: {
      text: '店长早！灶底炭火已经挑得旺旺的，今天哪口最难铲的锅底交给我来掀！',
      textJa: '店長さんおはようございます！炭火はもうばっちりですから、一番手強いお焦げも任せてください！',
    },
    homeTap2: {
      text: '呜哇！刚刚把树枝当成绯椒姐的双刃乱挥，差点把面团切碎……呃，才、才没有偷懒呢！',
      textJa: 'ひゃっ！カイエン姉さんの二刀流を真似してたらパン生地を刻んじゃって……ち、違います、サボってません！',
    },
    homeTap3: {
      text: '只要能天天吃到可颂姐烤的酥皮香面包，我就算天天在灶前多拉两百下风箱也不累！',
      textJa: 'クロワッサン姉さんのサクサクパンが食べられるなら、ふいごを二百回引いたってへっちゃらです！',
    },
    deploy: {
      text: '米莎报到！鼓风箱转起来，这一单头阵我先顶上！',
      textJa: 'ミシャ参上！ふいご全開で、先陣はあたしが切り開きます！',
    },
    select: {
      text: '火候正好！要敲哪一口锅？',
      textJa: '火加減バッチリ！どこをひっくり返しますか！',
    },
    skill1: {
      text: '喀嚓一声揭锅底——焦香脆巴，给这些铁皮来一记狠铲！',
      textJa: 'パリッと一閃！こんがりお焦げの鉄ヘラ一撃、受け取れーっ！',
    },
    victory: {
      text: '呼哈……我、我没拖后腿吧店长？咦，真的全铲下来了！耶！',
      textJa: 'ふぅ……あ、あたし、足手まといになりませんでしたよね！？えへへ、やったぁ！',
    },
  }),
  visual: {
    primaryColor: '#F59E0B',
    secondaryColor: '#92400E',
    outlineColor: '#5C3D2E',
    cheekColor: '#FDA4AF',
    motif: 'misha',
    avatarUrl: mishaAvatarUrl,
    portraitId: 'misha',
    expressionPortraitIds: {
      normal: 'misha:expr_normal',
      happy: 'misha:expr_happy',
      focus: 'misha:expr_focus',
      surprised: 'misha:expr_surprised',
      blink: 'misha:expr_normal',
      hurt: 'misha:expr_surprised',
    },
    rigId: 'misha',
  },
};

export const CHAPTER2_OPERATORS: OperatorDef[] = [
  ANISE_OPERATOR,
  GINGER_OPERATOR,
  CASSIA_OPERATOR,
  CUMIN_OPERATOR,
  MISHA_OPERATOR,
];

export const CHAPTER2_OPERATOR_MAP: Record<string, OperatorDef> = Object.fromEntries(
  CHAPTER2_OPERATORS.map((operator) => [operator.id, operator]),
);
