import { useEffect, useState } from 'react';
import { assetLifecycleManager } from '../assets/AssetLifecycleManager';
import { acquireOperatorPortrait, hasPortraitLoader } from '../assets/characterAssets';
import type { CharacterVisualDef } from '../data/types';
import { ChibiAvatar } from './ChibiAvatar';

interface OperatorPortraitProps {
  visual: CharacterVisualDef;
  name: string;
  /** Tailwind height/width or style class for the standing portrait image */
  className?: string;
  fallbackSize?: number;
}

interface AsyncPortraitState {
  portraitId: string;
  url: string | null;
}

/**
 * Lazy-loaded standing portrait view backed by AssetLifecycleManager (LRU cache).
 * Displays a gentle cream shimmer while decoding and falls back to ChibiAvatar
 * for operators whose formal standing art has not been authored yet.
 */
export function OperatorPortrait({
  visual,
  name,
  className = 'h-56 w-auto object-contain',
  fallbackSize = 148,
}: OperatorPortraitProps) {
  const portraitId = visual.portraitId;
  const directUrl = visual.portraitUrl;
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
        className={`select-none drop-shadow-[0_10px_18px_rgba(92,61,46,0.18)] transition-opacity duration-300 ${className}`}
        draggable={false}
      />
    );
  }

  if (isLoading) {
    return (
      <div
        className="flex animate-pulse items-center justify-center rounded-3xl bg-[#FDEBD2]/60"
        style={{ width: fallbackSize, height: fallbackSize }}
      >
        <span className="text-[11px] font-extrabold text-[#9A5B25]">立绘加载中...</span>
      </div>
    );
  }

  return <ChibiAvatar visual={visual} size={fallbackSize} />;
}
