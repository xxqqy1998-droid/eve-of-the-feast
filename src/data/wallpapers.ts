export type HomeWallpaperId =
  | 'patisserie-day'
  | 'patisserie-evening'
  | 'garden-terrace'
  | 'command-lounge';

export interface HomeWallpaperDef {
  id: HomeWallpaperId;
  name: string;
  englishTag: string;
  badge: string;
  description: string;
  swatchGradient: [string, string];
  accentBorder: string;
  scrimStyle: string;
  bottomVignetteClass: string;
  assistantHaloClass: string;
  isDarkLeftScrim: boolean;
}

export const DEFAULT_HOME_WALLPAPER_ID: HomeWallpaperId = 'patisserie-day';

export const HOME_WALLPAPERS: HomeWallpaperDef[] = [
  {
    id: 'patisserie-day',
    name: '晨光烘焙坊',
    englishTag: 'SUNLIT PATISSERIE',
    badge: '默认茶厅',
    description: '温暖日光透进拱形落地窗，奶油香草气息在甜点橱窗前轻轻飘散。',
    swatchGradient: ['#FDE68A', '#F9A8D4'],
    accentBorder: '#E59856',
    scrimStyle:
      'linear-gradient(90deg, rgba(255, 248, 238, 0.72) 0%, rgba(255, 248, 238, 0.42) 38%, rgba(255, 248, 238, 0.08) 65%, rgba(255, 248, 238, 0) 100%)',
    bottomVignetteClass: 'from-[#4A3728]/15 via-transparent to-transparent',
    assistantHaloClass: 'from-[#FDE68A]/55 via-[#FFFDF9]/35 to-transparent',
    isDarkLeftScrim: false,
  },
  {
    id: 'patisserie-evening',
    name: '星夜壁炉茶室',
    englishTag: 'STARLIT LOUNGE',
    badge: '夜间温馨',
    description: '彩绘穹顶外繁星流转，壁炉暖火映着黄油曲奇与热可可的微醺香气。',
    swatchGradient: ['#4F46E5', '#F59E0B'],
    accentBorder: '#A855F7',
    scrimStyle:
      'linear-gradient(90deg, rgba(44, 28, 20, 0.56) 0%, rgba(44, 28, 20, 0.30) 40%, rgba(44, 28, 20, 0.06) 66%, rgba(44, 28, 20, 0) 100%)',
    bottomVignetteClass: 'from-[#2A1810]/35 via-transparent to-transparent',
    assistantHaloClass: 'from-[#FDBA74]/45 via-[#FBCFE8]/25 to-transparent',
    isDarkLeftScrim: true,
  },
  {
    id: 'garden-terrace',
    name: '晴空甜点露台',
    englishTag: 'GARDEN TERRACE',
    badge: '露天午茶',
    description: '蕾丝阳伞、蔷薇花架与远处的甜点王城相伴，微风吹起粉奶油旗帜。',
    swatchGradient: ['#60A5FA', '#FBCFE8'],
    accentBorder: '#38BDF8',
    scrimStyle:
      'linear-gradient(90deg, rgba(255, 250, 245, 0.68) 0%, rgba(255, 250, 245, 0.36) 38%, rgba(255, 250, 245, 0.05) 64%, rgba(255, 250, 245, 0) 100%)',
    bottomVignetteClass: 'from-[#7C5A46]/12 via-transparent to-transparent',
    assistantHaloClass: 'from-[#FFFDF9]/55 via-[#FBCFE8]/35 to-transparent',
    isDarkLeftScrim: false,
  },
  {
    id: 'command-lounge',
    name: '焦糖战术沙龙',
    englishTag: 'TACTICAL SALON',
    badge: '战略沙盘',
    description: '明亮玻璃天幕下陈列着全息甜品王城战术台与现磨咖啡吧台。',
    swatchGradient: ['#FCD34D', '#67E8F9'],
    accentBorder: '#D97706',
    scrimStyle:
      'linear-gradient(90deg, rgba(255, 251, 244, 0.72) 0%, rgba(255, 251, 244, 0.40) 38%, rgba(255, 251, 244, 0.06) 66%, rgba(255, 251, 244, 0) 100%)',
    bottomVignetteClass: 'from-[#4A3728]/14 via-transparent to-transparent',
    assistantHaloClass: 'from-[#BAE6FD]/45 via-[#FEF08A]/35 to-transparent',
    isDarkLeftScrim: false,
  },
];

export const HOME_WALLPAPER_MAP: Record<HomeWallpaperId, HomeWallpaperDef> = Object.fromEntries(
  HOME_WALLPAPERS.map((wp) => [wp.id, wp]),
) as Record<HomeWallpaperId, HomeWallpaperDef>;

export function isHomeWallpaperId(id: unknown): id is HomeWallpaperId {
  return typeof id === 'string' && id in HOME_WALLPAPER_MAP;
}

export function normalizeHomeWallpaperId(id: unknown): HomeWallpaperId {
  return isHomeWallpaperId(id) ? id : DEFAULT_HOME_WALLPAPER_ID;
}

export function getHomeWallpaperDef(id?: string): HomeWallpaperDef {
  return HOME_WALLPAPER_MAP[normalizeHomeWallpaperId(id)];
}
