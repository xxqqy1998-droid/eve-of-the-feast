import type { CharacterVisualDef } from '../data/types';
import { ChibiAvatar } from './ChibiAvatar';

interface OperatorAvatarProps {
  visual: CharacterVisualDef;
  name?: string;
  size?: number;
  className?: string;
  loading?: 'eager' | 'lazy';
}

/**
 * Lightweight operator square thumbnail (128x128 WebP when available,
 * falling back cleanly to the procedural vector ChibiAvatar).
 */
export function OperatorAvatar({ visual, name = '', size = 56, className = '', loading }: OperatorAvatarProps) {
  if (visual.avatarUrl) {
    return (
      <img
        src={visual.avatarUrl}
        alt={name}
        width={size}
        height={size}
        loading={loading}
        style={{ width: size, height: size }}
        className={`shrink-0 select-none object-contain ${className}`}
        draggable={false}
      />
    );
  }

  return <ChibiAvatar visual={visual} size={size} />;
}
