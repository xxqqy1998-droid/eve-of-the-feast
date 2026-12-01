import type { GachaBannerDef, OperatorDef, OperatorRarity, VoiceLanguage, VoiceLineDef, VoiceLineSlot } from '../data/types';

export interface BannerArtThemeMeta {
  englishTagline: string;
  artTitle: string;
  featuredLabel: string;
  titleGradientCss: string;
  outlineShadowCss: string;
  accentBarGradientCss: string;
  pillClass: string;
}

const DEFAULT_THEME: BannerArtThemeMeta = {
  englishTagline: 'DESSERT PATISSERIE RECRUITMENT',
  artTitle: '风味旅伴集结',
  featuredLabel: '甜品屋限定招募',
  titleGradientCss: 'linear-gradient(180deg, #FFFDF5 0%, #FDE68A 48%, #F59E0B 100%)',
  outlineShadowCss: '0 4px 18px rgba(40, 20, 8, 0.88)',
  accentBarGradientCss: 'linear-gradient(90deg, #FDE047 0%, #F59E0B 60%, transparent 100%)',
  pillClass: 'border-[#FDE047]/65 bg-[#78350F]/75 text-[#FEF08A]',
};

const BANNER_THEME_MAP: Record<string, BannerArtThemeMeta> = {
  'banner-sera-up': {
    englishTagline: 'TIDAL DEBT & SALTBLADE PROMISE',
    artTitle: '潮汐与铁铲的债约',
    featuredLabel: '★3 SERA · 汐盐·焦浪 概率UP',
    titleGradientCss:
      'linear-gradient(180deg, #F8FAFC 0%, #BAE6FD 36%, #7DD3FC 68%, #FDE68A 100%)',
    outlineShadowCss: '0 6px 26px rgba(10, 25, 47, 0.94)',
    accentBarGradientCss: 'linear-gradient(90deg, #38BDF8 0%, #FDE68A 58%, transparent 100%)',
    pillClass: 'border-[#7DD3FC]/70 bg-[#0C4A6E]/80 text-[#E0F2FE]',
  },
  'banner-cayenne-up': {
    englishTagline: 'SCARLET EMBERS & DRAGONFIRE FEAST',
    artTitle: '赤焰秘酱 · 炽刃试菜',
    featuredLabel: '★3 CAYENNE · 绯椒·炙刃 概率UP',
    titleGradientCss:
      'linear-gradient(180deg, #FFF7ED 0%, #FDBA74 34%, #FB7185 72%, #FEF08A 100%)',
    outlineShadowCss: '0 6px 26px rgba(58, 12, 14, 0.95)',
    accentBarGradientCss: 'linear-gradient(90deg, #FB7185 0%, #FBBF24 58%, transparent 100%)',
    pillClass: 'border-[#FDA4AF]/75 bg-[#881337]/80 text-[#FFE4E6]',
  },
  'banner-merlot-up': {
    englishTagline: 'AMETHYST CELLAR · TIPSY VINTAGE PRAYER',
    artTitle: '圣窖微醺 · 醒发祈祷',
    featuredLabel: '★3 MERLOT · 醉酿·梅洛 概率UP',
    titleGradientCss:
      'linear-gradient(180deg, #FAF5FF 0%, #E9D5FF 36%, #C084FC 72%, #FDE68A 100%)',
    outlineShadowCss: '0 6px 26px rgba(46, 16, 101, 0.95)',
    accentBarGradientCss: 'linear-gradient(90deg, #C084FC 0%, #FDE68A 58%, transparent 100%)',
    pillClass: 'border-[#E9D5FF]/75 bg-[#4C1D95]/82 text-[#F3E8FF]',
  },
  'banner-scorchspire-up': {
    englishTagline: 'SCORCHSPIRE · AMBER & BRONZE COVENANT',
    artTitle: '炽焰甘露 · 双味契约',
    featuredLabel: '★3 炙铜·茴香 × ★3 蜜珀·姜花 联袂概率UP',
    titleGradientCss:
      'linear-gradient(180deg, #FFFBEB 0%, #FDE68A 34%, #FB923C 68%, #6EE7B7 100%)',
    outlineShadowCss: '0 6px 26px rgba(69, 26, 3, 0.95)',
    accentBarGradientCss: 'linear-gradient(90deg, #FB923C 0%, #FDE047 50%, #34D399 100%)',
    pillClass: 'border-[#FDE68A]/80 bg-[#7C2D12]/82 text-[#FEF3C7]',
  },
  'banner-starter': {
    englishTagline: 'SUNLIT PATISSERIE · WELCOME BANQUET',
    artTitle: '甜品屋新手迎新池',
    featuredLabel: '六位 ★2 中坚甜品师 · 十连保底',
    titleGradientCss:
      'linear-gradient(180deg, #FFFFFF 0%, #FEF3C7 45%, #FDBA74 100%)',
    outlineShadowCss: '0 5px 22px rgba(68, 34, 14, 0.88)',
    accentBarGradientCss: 'linear-gradient(90deg, #F59E0B 0%, #FDBA74 60%, transparent 100%)',
    pillClass: 'border-[#FDE68A]/80 bg-[#78350F]/75 text-[#FEF3C7]',
  },
  'banner-standard': {
    englishTagline: 'STARLIGHT CONSERVATORY · ALL FLAVORS',
    artTitle: '常驻风味综合池',
    featuredLabel: '全旅伴集结 · 40 抽必出 ★3 精英',
    titleGradientCss:
      'linear-gradient(180deg, #F8FAFC 0%, #DDD6FE 46%, #93C5FD 100%)',
    outlineShadowCss: '0 5px 22px rgba(30, 27, 75, 0.92)',
    accentBarGradientCss: 'linear-gradient(90deg, #A78BFA 0%, #60A5FA 60%, transparent 100%)',
    pillClass: 'border-[#C4B5FD]/75 bg-[#312E81]/80 text-[#EDE9FE]',
  },
};

export function getBannerThemeMeta(banner: GachaBannerDef): BannerArtThemeMeta {
  return (
    BANNER_THEME_MAP[banner.id] ?? {
      ...DEFAULT_THEME,
      artTitle: banner.name,
      featuredLabel: banner.subtitle,
    }
  );
}

export interface RecruitVoicePick {
  slot: VoiceLineSlot;
  line: VoiceLineDef;
  displayText: string;
}

const NEW_VOICE_SLOTS: readonly VoiceLineSlot[] = ['homeTap', 'deploy', 'homeTap3', 'select'];
const REPEAT_VOICE_SLOTS: readonly VoiceLineSlot[] = ['deploy', 'homeTap2', 'select', 'homeTap'];

/**
 * Selects a signature greeting/battle line matching first-time acquisition or repeat summon.
 */
export function pickRecruitVoiceLine(
  operator: OperatorDef | undefined,
  isNew: boolean,
  language: VoiceLanguage,
): RecruitVoicePick | null {
  if (!operator?.voiceLines) return null;
  const order = isNew ? NEW_VOICE_SLOTS : REPEAT_VOICE_SLOTS;
  for (const slot of order) {
    const line = operator.voiceLines[slot];
    if (line) {
      return {
        slot,
        line,
        displayText: language === 'ja' && line.textJa ? line.textJa : line.text,
      };
    }
  }
  return null;
}

export interface RarityGiftTheme {
  boxLabel: string;
  tierName: string;
  cardBg: string;
  borderColor: string;
  glowRgba: string;
  coreHaloCss: string;
  badgeClass: string;
  ringColor: string;
}

export const RARITY_GIFT_THEMES: Record<OperatorRarity, RarityGiftTheme> = {
  1: {
    boxLabel: '牛皮烘焙小食盒',
    tierName: '★1 基础甜品师',
    cardBg: 'from-[#FFFDF8] via-[#FEF5E7] to-[#F7E3C6]',
    borderColor: 'border-[#D9A773]',
    glowRgba: 'rgba(217, 155, 86, 0.36)',
    coreHaloCss:
      'radial-gradient(circle at 50% 45%, rgba(251,191,36,0.28) 0%, rgba(253,230,138,0.12) 44%, transparent 72%)',
    badgeClass: 'bg-[#FDEBD2] text-[#785A43] border-[#D9A773]',
    ringColor: '#F59E0B',
  },
  2: {
    boxLabel: '草莓奶油缎带礼盒',
    tierName: '★2 中坚甜品师',
    cardBg: 'from-[#FFF7FA] via-[#FFE9F0] to-[#FDE68A]/55',
    borderColor: 'border-[#EC4899]',
    glowRgba: 'rgba(236, 72, 153, 0.45)',
    coreHaloCss:
      'radial-gradient(circle at 50% 44%, rgba(244,114,182,0.42) 0%, rgba(253,224,71,0.22) 38%, transparent 72%)',
    badgeClass: 'bg-[#FCE7F3] text-[#9D174D] border-[#F472B6]',
    ringColor: '#EC4899',
  },
  3: {
    boxLabel: '皇家金箔尊享甜品匣',
    tierName: '★3 精英甜品师',
    cardBg: 'from-[#2A1019] via-[#581C2C] to-[#92400E]',
    borderColor: 'border-[#FACC15]',
    glowRgba: 'rgba(250, 204, 21, 0.72)',
    coreHaloCss:
      'radial-gradient(circle at 50% 44%, rgba(254,240,138,0.62) 0%, rgba(251,113,133,0.34) 36%, rgba(153,27,27,0.12) 58%, transparent 76%)',
    badgeClass: 'bg-gradient-to-r from-[#FACC15] to-[#F97316] text-[#451A03] border-[#FEF08A]',
    ringColor: '#FACC15',
  },
};
