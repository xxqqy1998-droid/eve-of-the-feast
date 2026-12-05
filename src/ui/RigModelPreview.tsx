import { useEffect, useMemo, useRef, useState } from 'react';
import { Application } from 'pixi.js';
import { assetLifecycleManager } from '../assets/AssetLifecycleManager';
import { acquireRigBundle, hasRigLoader } from '../assets/characterAssets';
import { soundManager } from '../audio/SoundManager';
import type { CharacterVisualDef } from '../data/types';
import { DessertRigPlayer } from '../render/rig/DessertRigPlayer';
import { getRigDef } from '../render/rig/rigRegistry';
import type { ExpressionMood, RigCharacterDef } from '../render/rig/types';
import { OperatorAvatar } from './OperatorAvatar';

interface RigShowcaseClipOption {
  clipId: string;
  label: string;
  loop: boolean;
}

interface RigShowcaseMoodOption {
  mood: ExpressionMood;
  label: string;
}

interface RigShowcaseComboStep {
  clipId: string;
  mood: ExpressionMood;
  hitFlash?: boolean;
}

interface RigShowcasePlan {
  clipCycle: RigShowcaseClipOption[];
  moodCycle: RigShowcaseMoodOption[];
  comboSteps: RigShowcaseComboStep[];
}

const MOOD_CYCLE: RigShowcaseMoodOption[] = [
  { mood: 'normal', label: '默认' },
  { mood: 'happy', label: '开心' },
  { mood: 'focus', label: '认真' },
  { mood: 'hurt', label: '委屈' },
  { mood: 'blink', label: '闭眼' },
];

const PREFERRED_CLIP_ORDER = [
  'idle',
  'move',
  'attack',
  'skill_charge',
  'skill',
  'hit',
] as const;

function stripClipSuffix(name: string): string {
  return name.replace(/\s*\([^)]*\)\s*$/, '').trim() || name;
}

function findFirstAvailableClip(rigDef: RigCharacterDef, candidates: string[]): string {
  for (const id of candidates) {
    if (rigDef.clips[id]) return id;
  }
  return rigDef.defaultClip in rigDef.clips
    ? rigDef.defaultClip
    : Object.keys(rigDef.clips)[0] ?? 'idle';
}

function buildRigShowcasePlan(rigDef?: RigCharacterDef): RigShowcasePlan {
  if (!rigDef) {
    return {
      clipCycle: [{ clipId: 'idle', label: '待机', loop: true }],
      moodCycle: MOOD_CYCLE,
      comboSteps: [{ clipId: 'idle', mood: 'normal' }],
    };
  }

  const skillMotions = Object.values(rigDef.skillAnimations ?? {});
  const skillActivations = skillMotions
    .map((m) => m.activation)
    .filter((id): id is string => Boolean(id));
  const skillAttacks = skillMotions
    .map((m) => m.attack)
    .filter((id): id is string => Boolean(id));

  const orderedIds: string[] = [];
  for (const id of [...PREFERRED_CLIP_ORDER, ...skillActivations, ...skillAttacks]) {
    if (rigDef.clips[id] && !orderedIds.includes(id)) {
      orderedIds.push(id);
    }
  }
  if (orderedIds.length === 0) {
    orderedIds.push(...Object.keys(rigDef.clips));
  }

  const clipCycle: RigShowcaseClipOption[] = orderedIds.map((clipId) => {
    const clip = rigDef.clips[clipId];
    return {
      clipId,
      label: stripClipSuffix(clip?.name ?? clipId),
      loop: Boolean(clip?.loop),
    };
  });

  const idleFallback = findFirstAvailableClip(rigDef, ['idle']);
  const rawSteps: RigShowcaseComboStep[] = [
    {
      clipId: findFirstAvailableClip(rigDef, ['skill_charge', ...skillActivations, 'move', idleFallback]),
      mood: 'happy',
    },
    {
      clipId: findFirstAvailableClip(rigDef, ['attack', idleFallback]),
      mood: 'focus',
    },
    {
      clipId: findFirstAvailableClip(rigDef, ['skill', ...skillAttacks, 'attack', idleFallback]),
      mood: 'focus',
    },
    {
      clipId: findFirstAvailableClip(rigDef, ['move', idleFallback]),
      mood: 'happy',
    },
    {
      clipId: findFirstAvailableClip(rigDef, ['hit', idleFallback]),
      mood: 'hurt',
      hitFlash: Boolean(rigDef.clips.hit),
    },
    { clipId: idleFallback, mood: 'blink' },
    { clipId: idleFallback, mood: 'normal' },
  ];

  const comboSteps: RigShowcaseComboStep[] = [];
  for (const step of rawSteps) {
    const prev = comboSteps[comboSteps.length - 1];
    if (!prev || prev.clipId !== step.clipId || prev.mood !== step.mood) {
      comboSteps.push(step);
    }
  }

  return {
    clipCycle: clipCycle.length > 0 ? clipCycle : [{ clipId: 'idle', label: '待机', loop: true }],
    moodCycle: MOOD_CYCLE,
    comboSteps: comboSteps.length > 0 ? comboSteps : [{ clipId: 'idle', mood: 'normal' }],
  };
}

interface RigModelPreviewProps {
  visual: CharacterVisualDef;
  name: string;
  width?: number;
  height?: number;
  rigScale?: number;
  interactive?: boolean;
  className?: string;
}

/**
 * Interactive live PixiJS 2D skeletal rig showcase for the Operator Roster portrait corner.
 * Uses AssetLifecycleManager ref-counted leases and supports clicking to cycle animation clips
 * and facial expressions cleanly.
 */
export function RigModelPreview({
  visual,
  name,
  width = 208,
  height = 212,
  rigScale = 1.2,
  interactive = true,
  className = '',
}: RigModelPreviewProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<DessertRigPlayer | null>(null);
  const comboIndexRef = useRef(0);

  const rigId = visual.rigId;
  const canUseRig = hasRigLoader(rigId);
  const [rigFailed, setRigFailed] = useState(false);

  const rigDef = useMemo(() => (canUseRig && rigId ? getRigDef(rigId) : undefined), [canUseRig, rigId]);
  const showcasePlan = useMemo(() => buildRigShowcasePlan(rigDef), [rigDef]);
  const defaultClipId = showcasePlan.clipCycle[0]?.clipId ?? 'idle';

  const [activeClipId, setActiveClipId] = useState<string>(defaultClipId);
  const [activeMood, setActiveMood] = useState<ExpressionMood>('normal');

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !rigId || !canUseRig) return;

    comboIndexRef.current = 0;
    setActiveClipId(defaultClipId);
    setActiveMood('normal');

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
        player.view.position.set(width * 0.5, height * 0.87);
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
  }, [rigId, canUseRig, width, height, rigScale, defaultClipId]);

  const playClipWithAutoReset = (clipId: string) => {
    const clipOption = showcasePlan.clipCycle.find((c) => c.clipId === clipId);
    setActiveClipId(clipId);
    playerRef.current?.play(clipId, {
      forceRestart: true,
      onComplete: clipOption?.loop ? undefined : () => setActiveClipId(defaultClipId),
    });
  };

  const handleCycleCombo = () => {
    soundManager.playUiClick();
    const steps = showcasePlan.comboSteps;
    const step = steps[comboIndexRef.current % steps.length];
    comboIndexRef.current += 1;
    if (!step) return;

    setActiveMood(step.mood);
    playerRef.current?.setExpression(step.mood);
    if (step.hitFlash) {
      playerRef.current?.triggerHitFlash();
    }
    playClipWithAutoReset(step.clipId);
  };

  const handleCycleClip = () => {
    soundManager.playUiClick();
    const list = showcasePlan.clipCycle;
    const idx = list.findIndex((c) => c.clipId === activeClipId);
    const next = list[(idx + 1) % list.length];
    if (!next) return;
    if (next.clipId === 'hit') {
      playerRef.current?.triggerHitFlash();
    }
    playClipWithAutoReset(next.clipId);
  };

  const handleCycleMood = () => {
    soundManager.playUiClick();
    const list = showcasePlan.moodCycle;
    const idx = list.findIndex((m) => m.mood === activeMood);
    const next = list[(idx + 1) % list.length];
    if (!next) return;
    setActiveMood(next.mood);
    playerRef.current?.setExpression(next.mood);
  };

  if (!canUseRig || rigFailed) {
    if (interactive) return null;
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

  const currentClipLabel =
    showcasePlan.clipCycle.find((c) => c.clipId === activeClipId)?.label ?? activeClipId;
  const currentMoodLabel =
    showcasePlan.moodCycle.find((m) => m.mood === activeMood)?.label ?? activeMood;

  return (
    <div className={`relative flex flex-col items-center select-none ${className}`}>
      <button
        type="button"
        onClick={handleCycleCombo}
        title={`点击切换 ${name} Q 版动作与表情`}
        aria-label={`互动预览 ${name} Q版小人`}
        style={{ width, height }}
        className="group relative flex cursor-pointer items-center justify-center focus:outline-none"
      >
        <div className="pointer-events-none absolute bottom-4 left-1/2 h-5 w-28 -translate-x-1/2 rounded-full bg-[#D97706]/14 blur-xs" />
        <div
          ref={hostRef}
          className="h-full w-full drop-shadow-[0_6px_12px_rgba(92,61,46,0.14)]"
        />
        <span className="pointer-events-none absolute top-2 rounded-full border border-[#E5C199]/80 bg-[#FFFDF9]/92 px-2.5 py-0.5 text-[10px] font-black text-[#9A5B25] opacity-0 shadow-2xs transition group-hover:opacity-100">
          点击互动切动作 &amp; 表情
        </span>
      </button>

      {interactive && (
        <div className="-mt-2 flex items-center gap-1 rounded-full border border-[#E5C199]/90 bg-[#FFFDF9]/94 px-2 py-0.5 text-[10px] font-extrabold text-[#6B4F3B] shadow-sm backdrop-blur-sm">
          <button
            type="button"
            onClick={handleCycleClip}
            aria-label="切换Q版动作"
            title="点击仅切换动作动画"
            className="cursor-pointer rounded-full px-1.5 py-0.5 text-[#9A5B25] transition hover:bg-[#FEF08A]/70 active:scale-95"
          >
            {currentClipLabel}
          </button>
          <span className="text-[#D6BFA8]">·</span>
          <button
            type="button"
            onClick={handleCycleMood}
            aria-label="切换Q版表情"
            title="点击仅切换面部表情"
            className="cursor-pointer rounded-full px-1.5 py-0.5 text-[#BE123C] transition hover:bg-[#FFE4E6]/80 active:scale-95"
          >
            {currentMoodLabel}
          </button>
        </div>
      )}
    </div>
  );
}
