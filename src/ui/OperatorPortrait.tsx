import { useEffect, useState, type CSSProperties } from 'react';
import { assetLifecycleManager } from '../assets/AssetLifecycleManager';
import { acquireOperatorPortrait, hasPortraitLoader } from '../assets/characterAssets';
import type { CharacterVisualDef } from '../data/types';
import { ChibiAvatar } from './ChibiAvatar';

interface OperatorPortraitProps {
  portraitId?: string;
  directUrl?: string;
  visual: CharacterVisualDef;
  name: string;
  /** Tailwind height/width or style class for the standing portrait image */
  className?: string;
  /** Optional inline styles applied only when rendering the standing portrait image */
  imgStyle?: CSSProperties;
  fallbackSize?: number;
  /** Label shown when an explicit E2/skin slot has not been imported yet */
  missingSlotLabel?: string;
}

interface AsyncPortraitState {
  portraitId: string;
  url: string | null;
}

/**
 * Lazy-loaded standing portrait view backed by AssetLifecycleManager (LRU cache).
 * Displays a gentle cream shimmer while decoding and falls back cleanly to a
 * slot placeholder or ChibiAvatar when art has not been authored yet.
 */
export function OperatorPortrait({
  portraitId: overridePortraitId,
  directUrl: overrideDirectUrl,
  visual,
  name,
  className = 'h-56 w-auto object-contain',
  imgStyle,
  fallbackSize = 148,
  missingSlotLabel,
}: OperatorPortraitProps) {
  const portraitId = overridePortraitId ?? (missingSlotLabel ? undefined : visual.portraitId);
  const directUrl = overrideDirectUrl ?? (missingSlotLabel ? undefined : visual.portraitUrl);
  const canLazyLoad = !directUrl && hasPortraitLoader(portraitId);

  const [asyncState, setAsyncState] = useState<AsyncPortraitState | null>(null);

  useEffect(() => {
    if (!portraitId || !canLazyLoad) return;

    let cancelled = false;
    const scope = assetLifecycleManager.createScope(`ui:portrait:${portraitId}`);

    void acquireOperatorPortrait(scope, portraitId)
      .then((url) => {
        if (!cancelled) {
          setAsyncState({ portraitId, url });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAsyncState({ portraitId, url: null });
        }
      });

    return () => {
      cancelled = true;
      scope.dispose();
    };
  }, [portraitId, canLazyLoad]);

  const resolvedUrl =
    directUrl ?? (portraitId && asyncState?.portraitId === portraitId ? asyncState.url : null);
  const isLoading = Boolean(portraitId && canLazyLoad && asyncState?.portraitId !== portraitId);

  if (resolvedUrl) {
    return (
      <img
        src={resolvedUrl}
        alt={name}
        style={imgStyle}
        className={`select-none drop-shadow-[0_12px_24px_rgba(92,61,46,0.18)] transition-opacity duration-300 ${className}`}
        draggable={false}
      />
    );
  }

  if (isLoading) {
    return (
      <div
        className="flex animate-pulse items-center justify-center rounded-3xl bg-[#FDEBD2]/60 px-6 py-4"
        style={{ minWidth: fallbackSize, minHeight: fallbackSize }}
      >
        <span className="text-[11px] font-extrabold text-[#9A5B25]">立绘加载中...</span>
      </div>
    );
  }

  if (missingSlotLabel) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-3xl border-2 border-dashed border-[#E5C199] bg-[#FFFDF9]/55 px-6 py-8 text-center">
        <ChibiAvatar visual={visual} size={Math.round(fallbackSize * 0.7)} />
        <span className="rounded-full bg-[#FEF08A] px-3 py-0.5 text-[11px] font-black text-[#854D0E]">
          {missingSlotLabel}
        </span>
        <span className="max-w-52 text-[10px] font-semibold text-[#8C6D56]">
          放入对应立绘文件后即可在此直接预览与切换
        </span>
      </div>
    );
  }

  return <ChibiAvatar visual={visual} size={fallbackSize} />;
}
