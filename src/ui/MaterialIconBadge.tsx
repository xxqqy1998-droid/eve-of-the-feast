import { Crown, Gem, Package } from 'lucide-react';
import { UI_MATERIAL_ICONS } from '../assets/uiAssets';
import { getMaterial } from '../data/materials';

export interface MaterialIconBadgeProps {
  materialId: string;
  sizeClass?: string;
  alt?: string;
  className?: string;
}

/**
 * 统一渲染素材图标：已有正式 `.webp` 时显示图片，尚未绘制图素的新增怪物掉落
 * 则显示高对比度的糖晶徽章占位，避免出现破损 `<img>`。
 */
export function MaterialIconBadge({
  materialId,
  sizeClass = 'h-10 w-10',
  alt,
  className = '',
}: MaterialIconBadgeProps) {
  const mat = getMaterial(materialId);
  const iconUrl = UI_MATERIAL_ICONS[materialId] ?? mat?.iconUrl;
  if (iconUrl) {
    return (
      <img
        src={iconUrl}
        alt={alt ?? mat?.name ?? materialId}
        className={`${sizeClass} shrink-0 object-contain ${className}`}
        draggable={false}
      />
    );
  }
  const accent = mat?.accentColor ?? '#D97706';
  const Icon = mat?.dropTier === 'boss' ? Crown : mat?.category === 'monster_drop' ? Gem : Package;
  return (
    <span
      role="img"
      aria-label={alt ?? mat?.name ?? materialId}
      style={{ borderColor: accent, backgroundColor: `${accent}1A`, color: accent }}
      className={`${sizeClass} inline-flex shrink-0 items-center justify-center rounded-xl border-2 shadow-2xs ${className}`}
    >
      <Icon className="h-[56%] w-[56%]" />
    </span>
  );
}
