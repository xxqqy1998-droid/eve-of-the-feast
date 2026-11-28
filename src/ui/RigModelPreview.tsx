import { useEffect, useRef, useState } from 'react';
import { Application } from 'pixi.js';
import { assetLifecycleManager } from '../assets/AssetLifecycleManager';
import { acquireRigBundle, hasRigLoader } from '../assets/characterAssets';
import type { CharacterVisualDef } from '../data/types';
import { getRigDef } from '../render/rig/rigRegistry';
import { DessertRigPlayer } from '../render/rig/DessertRigPlayer';
import { OperatorAvatar } from './OperatorAvatar';

interface RigModelPreviewProps {
  visual: CharacterVisualDef;
  name: string;
  width?: number;
  height?: number;
  rigScale?: number;
}

const DEFAULT_DEMO_CLIPS = ['attack', 'skill'] as const;
const CHARGE_DEMO_CLIPS = ['attack', 'skill_charge', 'skill'] as const;

/**
 * Compact live PixiJS 2D skeletal rig preview for the Operator Roster info panel.
 * Uses AssetLifecycleManager ref-counted leases and falls back to ChibiAvatar
 * when an operator does not yet have a 10-part skeletal rig.
 */
export function RigModelPreview({
  visual,
  name,
  width = 132,
  height = 132,
  rigScale = 0.72,
}: RigModelPreviewProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<DessertRigPlayer | null>(null);
  const demoIdxRef = useRef(0);

  const rigId = visual.rigId;
  const canUseRig = hasRigLoader(rigId);
  const [rigFailed, setRigFailed] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !rigId || !canUseRig) return;

    let disposed = false;
    let appInitialized = false;
    const app = new Application();
    const scope = assetLifecycleManager.createScope(`ui:rig-preview:${rigId}`);
    let player: DessertRigPlayer | null = null;

    const init = async () => {
      try {
        const [bundle] = await Promise.all([
          acquireRigBundle(scope, rigId),
          app
            .init({
              width,
              height,
              backgroundAlpha: 0,
              antialias: true,
              resolution: Math.min(window.devicePixelRatio || 1, 2),
              autoDensity: true,
            })
            .then(() => {
              appInitialized = true;
            }),
        ]);

        if (disposed) {
          scope.dispose();
          if (appInitialized) app.destroy(true, { children: true });
          return;
        }

        host.innerHTML = '';
        host.appendChild(app.canvas);
        app.canvas.style.width = '100%';
        app.canvas.style.height = '100%';
        app.canvas.style.objectFit = 'contain';

        player = new DessertRigPlayer(getRigDef(rigId), bundle.parts);
        player.setExpressionHeadTextures(bundle.expressionHeads);
        player.setScale(rigScale);
        player.view.position.set(width * 0.5, height * 0.84);
        app.stage.addChild(player.view);
        playerRef.current = player;

        app.ticker.add((ticker) => {
          const dt = Math.min(0.05, ticker.deltaMS / 1000);
          player?.update(dt);
        });
      } catch {
        if (!disposed) {
          setRigFailed(true);
        }
      }
    };

    void init();

    return () => {
      disposed = true;
      playerRef.current = null;
      player?.destroy();
      if (appInitialized) {
        app.destroy(true, { children: true });
      }
      scope.dispose();
    };
  }, [rigId, canUseRig, width, height, rigScale]);

  const handlePlayNextClip = () => {
    const player = playerRef.current;
    if (!player) return;
    const clips = getRigDef(rigId).clips.skill_charge ? CHARGE_DEMO_CLIPS : DEFAULT_DEMO_CLIPS;
    const clip = clips[demoIdxRef.current % clips.length];
    demoIdxRef.current += 1;
    player.play(clip, { forceRestart: true });
  };

  if (!canUseRig || rigFailed) {
    return (
      <div className="flex items-center justify-center" style={{ width, height }}>
        <OperatorAvatar
          visual={visual}
          name={name}
          size={Math.round(Math.min(width, height) * 0.86)}
        />
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={handlePlayNextClip}
      title={`点击预览 ${name} 战斗动骨动作`}
      style={{ width, height }}
      className="group relative flex cursor-pointer items-center justify-center focus:outline-none"
    >
      <div ref={hostRef} className="h-full w-full" />
      <span className="pointer-events-none absolute bottom-1 rounded-full bg-[#FFFDF9]/90 px-2 py-0.5 text-[9px] font-black text-[#9A5B25] opacity-0 shadow-xs transition group-hover:opacity-100">
        点击切动作
      </span>
    </button>
  );
}
