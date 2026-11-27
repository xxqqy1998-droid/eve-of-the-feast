import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  Coins,
  Heart,
  Pause,
  Play,
  Radar,
  RotateCcw,
  Shield,
  ShieldCheck,
  SkipForward,
  Sparkles,
  Star,
  Swords,
  Trophy,
  Undo2,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { UI_DECORS, UI_ICONS } from '../assets/uiAssets';
import { soundManager, type VoiceTriggerEvent } from '../audio/SoundManager';
import { BattleEngine } from '../core/BattleEngine';
import { canDeployOnTile } from '../core/gridUtils';
import type { BattleSnapshot } from '../core/types';
import { DIRECTION_LABELS, ROLE_SHORT_LABELS } from '../data/labels';
import { OPERATOR_MAP } from '../data/operators';
import { calculateClearStars } from '../data/saveStore';
import type { Direction, StageDef } from '../data/types';
import {
  BOARD_PAD_X,
  BOARD_PAD_Y,
  DessertBoardRenderer,
  TILE_SIZE,
  type DeployPreviewState,
} from '../render/DessertBoardRenderer';
import { OperatorAvatar } from './OperatorAvatar';
import { getToneTextClass } from './statFormatters';
import { StatBreakdownList } from './StatPipelineDisplay';

interface BattleViewProps {
  stage: StageDef;
  squadIds: string[];
  soundMuted?: boolean;
  onToggleMute?: () => void;
  onExit?: () => void;
  onVictory?: (stageId: string, stars: number) => void;
}

function computeDirectionFromDelta(dx: number, dy: number): Direction {
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0 ? 'RIGHT' : 'LEFT';
  }
  return dy >= 0 ? 'DOWN' : 'UP';
}

function getTileAnchoredStyle(
  gridX: number,
  gridY: number,
  stage: StageDef,
): React.CSSProperties {
  const logicalW = stage.cols * TILE_SIZE + BOARD_PAD_X * 2;
  const logicalH = stage.rows * TILE_SIZE + BOARD_PAD_Y * 2;
  const cxPct = ((BOARD_PAD_X + (gridX + 0.5) * TILE_SIZE) / logicalW) * 100;
  const cyPct = ((BOARD_PAD_Y + (gridY + 0.5) * TILE_SIZE) / logicalH) * 100;

  const placeAbove = gridY >= Math.floor(stage.rows / 2);
  let translateX = '-50%';
  if (gridX <= 1) translateX = '-18%';
  else if (gridX >= stage.cols - 2) translateX = '-82%';

  const translateY = placeAbove ? '-100%' : '0%';
  const topOffsetPct = placeAbove ? cyPct - 8.5 : cyPct + 8.5;

  return {
    left: `${cxPct}%`,
    top: `${topOffsetPct}%`,
    transform: `translate(${translateX}, ${translateY})`,
  };
}

export function BattleView({
  stage,
  squadIds,
  soundMuted = false,
  onToggleMute,
  onExit,
  onVictory,
}: BattleViewProps) {
  const [engine] = useState(() => new BattleEngine(stage, squadIds));
  const engineRef = useRef<BattleEngine>(engine);
  const victoryReportedRef = useRef(false);
  const defeatSoundPlayedRef = useRef(false);
  const [leakFlash, setLeakFlash] = useState(false);
  const leakTimeoutRef = useRef<number | null>(null);
  const [voiceSubtitle, setVoiceSubtitle] = useState<VoiceTriggerEvent | null>(null);
  const voiceTimeoutRef = useRef<number | null>(null);

  const boardContainerRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<DessertBoardRenderer | null>(null);

  const [snapshot, setSnapshot] = useState<BattleSnapshot>(() => engine.getSnapshot());
  const [selectedOpId, setSelectedOpId] = useState<string | null>(null);
  const [showStatBreakdown, setShowStatBreakdown] = useState(false);
  const [showDebugPanel, setShowDebugPanel] = useState(false);
  const [showEnemyRanges, setShowEnemyRanges] = useState(false);

  const [draggingCardId, setDraggingCardId] = useState<string | null>(null);
  const [isDraggingDirection, setIsDraggingDirection] = useState(false);
  const [pointerPos, setPointerPos] = useState<{ x: number; y: number } | null>(null);
  const [deployPreview, setDeployPreview] = useState<DeployPreviewState | null>(null);

  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const deployPreviewRef = useRef<DeployPreviewState | null>(null);
  const selectedOpIdRef = useRef<string | null>(null);
  const showEnemyRangesRef = useRef<boolean>(false);

  useEffect(() => {
    deployPreviewRef.current = deployPreview;
  }, [deployPreview]);

  useEffect(() => {
    selectedOpIdRef.current = selectedOpId;
  }, [selectedOpId]);

  useEffect(() => {
    showEnemyRangesRef.current = showEnemyRanges;
  }, [showEnemyRanges]);

  useEffect(() => {
    engineRef.current?.setPreviewSlowMo(Boolean(deployPreview));
  }, [deployPreview]);

  // Global keyboard shortcuts (capture phase prevents focused buttons from hijacking Space)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        e.stopPropagation();
        const eng = engineRef.current;
        if (!eng) return;
        eng.togglePaused();
        setSnapshot(eng.getSnapshot());
        return;
      }

      if (e.code === 'Escape') {
        if (deployPreviewRef.current) {
          setDeployPreview(null);
          setDraggingCardId(null);
          setIsDraggingDirection(false);
          setPointerPos(null);
        } else if (selectedOpIdRef.current) {
          setSelectedOpId(null);
        }
        return;
      }

      if (e.key === '1' || e.key === '2') {
        const eng = engineRef.current;
        if (!eng) return;
        eng.setTimeScale(e.key === '2' ? 2 : 1);
        setSnapshot(eng.getSnapshot());
      }
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, []);

  // Mount PixiJS renderer & 60fps simulation loop
  useEffect(() => {
    const container = boardContainerRef.current;
    if (!container) return;

    const renderer = new DessertBoardRenderer(stage, squadIds);
    rendererRef.current = renderer;
    let rafId = 0;
    let cancelled = false;
    let lastTime = performance.now();
    let uiAcc = 0;

    void renderer.mount(container).then(() => {
      if (cancelled) return;

      const loop = (now: number) => {
        if (cancelled) return;
        const dt = (now - lastTime) / 1000;
        lastTime = now;

        const engine = engineRef.current!;
        engine.step(dt);
        const events = engine.consumeEvents();
        const snap = engine.getSnapshot();

        for (const ev of events) {
          if (ev.type === 'deploy') soundManager.playDeploy();
          else if (ev.type === 'skill_activate') soundManager.playSkill();
          else if (ev.type === 'cost_gain') soundManager.playCostGain();
          else if (ev.type === 'enemy_leak') {
            soundManager.playLeak();
            setLeakFlash(true);
            if (leakTimeoutRef.current) window.clearTimeout(leakTimeoutRef.current);
            leakTimeoutRef.current = window.setTimeout(() => setLeakFlash(false), 450);
          }
        }

        renderer.update(
          dt,
          snap,
          events,
          selectedOpIdRef.current,
          deployPreviewRef.current,
          {
            showEnemyRanges: showEnemyRangesRef.current,
            onHitImpact: (damageType) => soundManager.playHit(damageType),
          },
        );

        uiAcc += dt;
        if (uiAcc >= 0.05) {
          uiAcc = 0;
          setSnapshot(snap);
        }

        rafId = requestAnimationFrame(loop);
      };

      rafId = requestAnimationFrame(loop);
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      if (leakTimeoutRef.current) window.clearTimeout(leakTimeoutRef.current);
      renderer.destroy();
      rendererRef.current = null;
    };
  }, [stage, squadIds]);

  useEffect(() => {
    const unsub = soundManager.onVoiceTrigger((ev) => {
      setVoiceSubtitle(ev);
      if (voiceTimeoutRef.current) window.clearTimeout(voiceTimeoutRef.current);
      voiceTimeoutRef.current = window.setTimeout(() => setVoiceSubtitle(null), 2600);
    });
    return () => {
      unsub();
      if (voiceTimeoutRef.current) window.clearTimeout(voiceTimeoutRef.current);
    };
  }, []);

  // Global pointer tracking for card drag & board direction swipe
  useEffect(() => {
    if (!draggingCardId && !isDraggingDirection) return;

    const handlePointerMove = (e: PointerEvent) => {
      setPointerPos({ x: e.clientX, y: e.clientY });

      const renderer = rendererRef.current;
      if (!renderer) return;

      setDeployPreview((prev) => {
        if (!prev) return prev;
        if (prev.lockedTile && isDraggingDirection) {
          const center = renderer.getTileCenterScreenClient(prev.lockedTile.x, prev.lockedTile.y);
          if (!center) return prev;
          const dx = e.clientX - center.x;
          const dy = e.clientY - center.y;
          if (Math.hypot(dx, dy) < 16) return prev;
          return {
            ...prev,
            direction: computeDirectionFromDelta(dx, dy),
          };
        }

        const gridPos = renderer.screenToGrid(e.clientX, e.clientY);
        return {
          ...prev,
          hoverTile: gridPos,
        };
      });
    };

    const handlePointerUp = (e: PointerEvent) => {
      const current = deployPreviewRef.current;
      const engine = engineRef.current;
      const renderer = rendererRef.current;

      if (isDraggingDirection && current?.lockedTile && renderer && engine) {
        const center = renderer.getTileCenterScreenClient(
          current.lockedTile.x,
          current.lockedTile.y,
        );
        setIsDraggingDirection(false);
        if (center) {
          const dx = e.clientX - center.x;
          const dy = e.clientY - center.y;
          if (Math.hypot(dx, dy) >= 24) {
            const finalDir = computeDirectionFromDelta(dx, dy);
            const deployed = engine.deployOperator(
              current.operatorId,
              current.lockedTile.x,
              current.lockedTile.y,
              finalDir,
            );
            setDeployPreview(null);
            if (deployed) {
              const opDef = OPERATOR_MAP[current.operatorId];
              if (opDef?.voiceLines?.deploy) {
                soundManager.playVoice(opDef.id, 'deploy', opDef.voiceLines.deploy);
              }
              setSelectedOpId(null);
              setSnapshot(engine.getSnapshot());
            }
          }
        }
        return;
      }

      if (draggingCardId && current && !current.lockedTile && renderer && engine) {
        const gridPos = renderer.screenToGrid(e.clientX, e.clientY);
        const start = dragStartRef.current;
        const movedDist = start ? Math.hypot(e.clientX - start.x, e.clientY - start.y) : 0;

        setDraggingCardId(null);
        setPointerPos(null);

        if (gridPos && engine.canDeployAt(current.operatorId, gridPos.x, gridPos.y)) {
          setDeployPreview({
            operatorId: current.operatorId,
            hoverTile: gridPos,
            lockedTile: gridPos,
            direction: 'RIGHT',
          });
          return;
        }

        // If user merely clicked the card without dragging far, keep card armed for click-to-place
        if (movedDist < 10) {
          setDeployPreview({
            operatorId: current.operatorId,
            hoverTile: null,
            lockedTile: null,
            direction: 'RIGHT',
          });
          return;
        }

        setDeployPreview(null);
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [draggingCardId, isDraggingDirection]);

  const selectedOperator = useMemo(
    () => snapshot.operators.find((op) => op.instanceId === selectedOpId) ?? null,
    [snapshot.operators, selectedOpId],
  );

  const handleStartCardDrag = (operatorId: string, e: React.PointerEvent) => {
    const card = snapshot.cards.find((c) => c.operatorId === operatorId);
    if (
      !card ||
      card.isDeployed ||
      card.redeployRemaining > 0 ||
      snapshot.cost < card.effectiveCost ||
      (card.countsTowardDeployLimit && snapshot.deploymentCount >= snapshot.deploymentLimit)
    ) {
      return;
    }
    e.preventDefault();
    setSelectedOpId(null);

    // Clicking the already-armed card toggles it off
    if (deployPreview && !deployPreview.lockedTile && deployPreview.operatorId === operatorId) {
      setDeployPreview(null);
      return;
    }

    dragStartRef.current = { x: e.clientX, y: e.clientY };
    setDraggingCardId(operatorId);
    setPointerPos({ x: e.clientX, y: e.clientY });
    setDeployPreview({
      operatorId,
      hoverTile: null,
      lockedTile: null,
      direction: 'RIGHT',
    });
  };

  const handleBoardPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const renderer = rendererRef.current;
    const engine = engineRef.current;
    if (!renderer || !engine) return;

    if (deployPreview?.lockedTile) {
      setIsDraggingDirection(true);
      return;
    }

    const gridPos = renderer.screenToGrid(e.clientX, e.clientY);
    if (!gridPos) {
      setDeployPreview(null);
      setSelectedOpId(null);
      return;
    }

    // If a card is armed (clicked from dock), clicking a valid tile locks it for direction selection
    if (deployPreview && !deployPreview.lockedTile) {
      if (engine.canDeployAt(deployPreview.operatorId, gridPos.x, gridPos.y)) {
        setDeployPreview({
          operatorId: deployPreview.operatorId,
          hoverTile: gridPos,
          lockedTile: gridPos,
          direction: 'RIGHT',
        });
      } else {
        setDeployPreview(null);
      }
      return;
    }

    const clickedOp = snapshot.operators.find(
      (op) => op.gridX === gridPos.x && op.gridY === gridPos.y,
    );
    if (clickedOp?.def.voiceLines?.select) {
      soundManager.playVoice(clickedOp.def.id, 'select', clickedOp.def.voiceLines.select);
    }
    setSelectedOpId(clickedOp ? clickedOp.instanceId : null);
  };

  const handleBoardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!deployPreview || deployPreview.lockedTile || draggingCardId) return;
    const renderer = rendererRef.current;
    if (!renderer) return;
    const gridPos = renderer.screenToGrid(e.clientX, e.clientY);
    setDeployPreview((prev) => (prev ? { ...prev, hoverTile: gridPos } : prev));
  };

  const confirmDeployDirection = (dir: Direction) => {
    if (!deployPreview?.lockedTile || !engineRef.current) return;
    const { x, y } = deployPreview.lockedTile;
    const deployed = engineRef.current.deployOperator(deployPreview.operatorId, x, y, dir);
    setDeployPreview(null);
    setDraggingCardId(null);
    setPointerPos(null);
    if (deployed) {
      const opDef = OPERATOR_MAP[deployPreview.operatorId];
      if (opDef?.voiceLines?.deploy) {
        soundManager.playVoice(opDef.id, 'deploy', opDef.voiceLines.deploy);
      }
      setSelectedOpId(null);
      setSnapshot(engineRef.current.getSnapshot());
    }
  };

  const cancelDeploy = () => {
    setDeployPreview(null);
    setDraggingCardId(null);
    setIsDraggingDirection(false);
    setPointerPos(null);
  };

  const handleTogglePause = () => {
    engineRef.current?.togglePaused();
    setSnapshot(engineRef.current!.getSnapshot());
  };

  const handleToggleSpeed = () => {
    const next = snapshot.timeScale === 1 ? 2 : 1;
    engineRef.current?.setTimeScale(next);
    setSnapshot(engineRef.current!.getSnapshot());
  };

  const handleRestart = () => {
    victoryReportedRef.current = false;
    defeatSoundPlayedRef.current = false;
    setLeakFlash(false);
    engineRef.current?.reset();
    setSelectedOpId(null);
    cancelDeploy();
    setSnapshot(engineRef.current!.getSnapshot());
  };

  const handleRetreat = (instanceId: string) => {
    engineRef.current?.retreatOperator(instanceId);
    soundManager.playRetreat();
    setSelectedOpId(null);
    setSnapshot(engineRef.current!.getSnapshot());
  };

  const handleActivateSkill = (instanceId: string, skillIndex: number) => {
    const op = engineRef.current
      ?.getSnapshot()
      .operators.find((o) => o.instanceId === instanceId);
    const activated = engineRef.current?.activateSkill(instanceId, skillIndex);
    if (activated && op) {
      const slot = skillIndex === 1 ? 'skill2' : 'skill1';
      const line = op.def.voiceLines?.[slot];
      if (line) {
        soundManager.playVoice(op.def.id, slot, line);
      }
    }
    setSnapshot(engineRef.current!.getSnapshot());
  };

  useEffect(() => {
    if (snapshot.phase === 'victory' && !victoryReportedRef.current) {
      victoryReportedRef.current = true;
      soundManager.playVictory();
      const victorySpeaker = squadIds
        .map((id) => OPERATOR_MAP[id])
        .find((op) => Boolean(op?.voiceLines?.victory));
      if (victorySpeaker?.voiceLines?.victory) {
        soundManager.playVoice(
          victorySpeaker.id,
          'victory',
          victorySpeaker.voiceLines.victory,
        );
      }
      const stars = calculateClearStars(snapshot.life, snapshot.maxLife);
      onVictory?.(stage.id, stars);
    } else if (snapshot.phase === 'defeat' && !defeatSoundPlayedRef.current) {
      defeatSoundPlayedRef.current = true;
      soundManager.playDefeat();
    }
  }, [snapshot.phase, snapshot.life, snapshot.maxLife, stage.id, squadIds, onVictory]);

  const lockedOpDef = deployPreview?.lockedTile
    ? OPERATOR_MAP[deployPreview.operatorId]
    : null;
  const draggingOpDef = draggingCardId ? OPERATOR_MAP[draggingCardId] : null;
  const isHoveringDeployableTile = Boolean(
    draggingOpDef &&
      deployPreview?.hoverTile &&
      stage.tiles[deployPreview.hoverTile.y]?.[deployPreview.hoverTile.x] &&
      canDeployOnTile(
        draggingOpDef.deployType,
        stage.tiles[deployPreview.hoverTile.y][deployPreview.hoverTile.x],
      ) &&
      !snapshot.operators.some(
        (op) =>
          op.gridX === deployPreview.hoverTile!.x && op.gridY === deployPreview.hoverTile!.y,
      ),
  );
  const costProgress = Math.floor((snapshot.cost % 1) * 100);

  return (
    <div
      className="relative flex h-full w-full flex-col overflow-hidden bg-gradient-to-b from-[#FFF8EE] via-[#FDF0E0] to-[#F7E3CC] text-[#4A3728]"
      onContextMenu={(e) => {
        e.preventDefault();
        if (deployPreview) cancelDeploy();
        else setSelectedOpId(null);
      }}
    >
      {/* Top Dessert HUD */}
      <header className="z-20 flex items-center justify-between border-b-2 border-[#E6CDB2] bg-[#FFFBF5]/90 px-5 py-2.5 shadow-sm backdrop-blur-sm">
        <div className="flex items-center gap-3">
          {onExit && (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onExit();
              }}
              className="dessert-chip-pill flex cursor-pointer items-center gap-1 rounded-2xl border-2 border-[#E2C7A8] bg-[#FFF8EC] px-2.5 py-1.5 text-xs font-extrabold text-[#5C3D2E] hover:bg-[#FDEBD2]"
              title="撤出并回到关卡选择"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              撤退返回
            </button>
          )}
          <span className="rounded-xl border-2 border-[#E59856] bg-[#FAD6A5] px-3 py-1 text-xs font-extrabold tracking-wide text-[#5C3D2E] shadow-xs">
            {stage.code}
          </span>
          <div>
            <h1 className="text-base font-extrabold leading-tight text-[#4A3728]">{stage.name}</h1>
            <p className="text-[11px] font-medium text-[#8C6D56]">{stage.subtitle}</p>
          </div>
        </div>

        {/* Center Status Pills */}
        <div className="flex items-center gap-4">
          <div
            className={`flex items-center gap-2 rounded-2xl border-2 px-3.5 py-1.5 shadow-xs transition ${
              leakFlash
                ? 'scale-105 border-[#E11D48] bg-[#FFE4E6] ring-4 ring-[#FB7185]/40'
                : 'border-[#FECDD3] bg-[#FFF1F2]'
            }`}
          >
            <Heart className="h-4 w-4 fill-[#FB7185] text-[#E11D48]" />
            <span className="text-xs font-bold text-[#9F1239]">防线</span>
            <span className="text-sm font-black text-[#BE123C]">
              {snapshot.life} / {snapshot.maxLife}
            </span>
          </div>

          <div className="flex items-center gap-2 rounded-2xl border-2 border-[#FDE68A] bg-[#FEFCE8] px-3.5 py-1.5 shadow-xs">
            <Swords className="h-4 w-4 text-[#D97706]" />
            <span className="text-xs font-bold text-[#92400E]">敌方波次</span>
            <span className="text-sm font-black text-[#B45309]">
              {snapshot.defeatedOrLeakedEnemies} / {snapshot.totalEnemies}
            </span>
          </div>

          <div
            className={`flex items-center gap-2 rounded-2xl border-2 px-3 py-1.5 shadow-xs ${
              snapshot.deploymentCount >= snapshot.deploymentLimit
                ? 'border-[#FB7185] bg-[#FFF1F2] text-[#BE123C]'
                : 'border-[#BAE6FD] bg-[#F0F9FF] text-[#0369A1]'
            }`}
          >
            <span className="text-xs font-bold">可部署</span>
            <span className="tabular-nums text-sm font-black">
              {snapshot.deploymentLimit - snapshot.deploymentCount} / {snapshot.deploymentLimit}
            </span>
          </div>
        </div>

        {/* Playback Controls */}
        <div className="flex items-center gap-2">
          {onToggleMute && (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className={`dessert-chip-pill flex cursor-pointer items-center justify-center rounded-2xl border-2 p-1.5 ${
                soundMuted
                  ? 'border-[#E2D5C5] bg-[#F5EFE6] text-[#9C826C]'
                  : 'border-[#E2C7A8] bg-[#FFF8EC] text-[#5C3D2E] hover:bg-[#FDEBD2]'
              }`}
              title={soundMuted ? '开启音效' : '静音音效'}
            >
              <img
                src={UI_ICONS.sfx}
                alt={soundMuted ? '已静音' : '音效开启'}
                className={`h-4.5 w-4.5 object-contain transition ${
                  soundMuted ? 'opacity-45 grayscale' : ''
                }`}
                draggable={false}
              />
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              setShowDebugPanel((prev) => !prev);
            }}
            className={`dessert-chip-pill flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 px-3.5 py-1.5 text-xs font-extrabold ${
              showDebugPanel
                ? 'border-[#8B5CF6] bg-[#EDE9FE] text-[#5B21B6]'
                : 'border-[#E2C7A8] bg-[#FFF8EC] text-[#5C3D2E] hover:bg-[#FDEBD2]'
            }`}
            title="展开或收起沙盒调试工具条"
          >
            <Wrench className="h-3.5 w-3.5" />
            沙盒调试
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              handleToggleSpeed();
            }}
            className={`dessert-chip-pill flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 px-3 py-1 text-xs font-extrabold ${
              snapshot.timeScale === 2
                ? 'border-[#F59E0B] bg-[#FEF08A] text-[#78350F] shadow-xs'
                : 'border-[#E2C7A8] bg-[#FFF8EC] text-[#5C3D2E] hover:bg-[#FDEBD2]'
            }`}
          >
            <img
              src={UI_ICONS.speed2x}
              alt="倍速"
              className={`h-4.5 w-4.5 object-contain transition ${
                snapshot.timeScale === 2 ? 'scale-110' : 'opacity-80'
              }`}
              draggable={false}
            />
            {snapshot.timeScale}x
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              handleTogglePause();
            }}
            className={`dessert-chip-pill flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 px-3.5 py-1.5 text-xs font-extrabold ${
              snapshot.isPaused
                ? 'border-[#FB7185] bg-[#FFE4E6] text-[#9F1239]'
                : 'border-[#E2C7A8] bg-[#FFF8EC] text-[#5C3D2E] hover:bg-[#FDEBD2]'
            }`}
            title="空格键 (Space) 快速暂停/继续"
          >
            {snapshot.isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            {snapshot.isPaused ? '继续 (Space)' : '暂停 (Space)'}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              handleRestart();
            }}
            className="dessert-chip-pill flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-[#E2C7A8] bg-[#FFF8EC] px-3 py-1.5 text-xs font-extrabold text-[#5C3D2E] hover:bg-[#FDEBD2]"
            title="重置本关"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            重开
          </button>
        </div>
      </header>

      {/* Main Board Stage */}
      <main className="relative flex flex-1 items-center justify-center overflow-hidden p-3">
        {leakFlash && (
          <div className="pointer-events-none absolute inset-0 z-10 border-8 border-[#F43F5E]/55 bg-[#F43F5E]/10 transition-opacity" />
        )}
        <div
          className="relative aspect-[836/520] max-h-full max-w-full"
          style={{ width: 'min(92vw, 940px)' }}
        >
          <div
            ref={boardContainerRef}
            onPointerDown={handleBoardPointerDown}
            onPointerMove={handleBoardPointerMove}
            className="h-full w-full cursor-pointer"
          />

          {/* Board-anchored overlays (follow exact unit tile position) */}
          <div className="pointer-events-none absolute inset-0 z-30">
            {/* Direction Selection Floating Pad anchored near locked tile */}
            {deployPreview?.lockedTile && lockedOpDef && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                style={getTileAnchoredStyle(
                  deployPreview.lockedTile.x,
                  deployPreview.lockedTile.y,
                  stage,
                )}
                className="pointer-events-auto absolute w-56 rounded-3xl border-2 border-[#E59856]/90 bg-[#FFFDF9]/82 p-3 shadow-xl backdrop-blur-md"
              >
                <div className="mb-2 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <OperatorAvatar visual={lockedOpDef.visual} name={lockedOpDef.name} size={30} />
                    <div>
                      <div className="text-xs font-extrabold text-[#4A3728]">{lockedOpDef.name}</div>
                      <div className="text-[10px] font-bold text-[#B45309]">
                        朝向：{DIRECTION_LABELS[deployPreview.direction]}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      cancelDeploy();
                    }}
                    className="cursor-pointer rounded-full p-1 text-[#8C6D56] hover:bg-[#F7E3CC]"
                    title="取消部署 (Esc)"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1 text-[11px] font-extrabold">
                  <div />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      confirmDeployDirection('UP');
                    }}
                    className="cursor-pointer rounded-xl border border-[#E2C7A8] bg-[#FFF8EC]/90 py-1 hover:border-[#F59E0B] hover:bg-[#FEF08A]"
                  >
                    上
                  </button>
                  <div />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      confirmDeployDirection('LEFT');
                    }}
                    className="cursor-pointer rounded-xl border border-[#E2C7A8] bg-[#FFF8EC]/90 py-1 hover:border-[#F59E0B] hover:bg-[#FEF08A]"
                  >
                    左
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      confirmDeployDirection(deployPreview.direction);
                    }}
                    className="cursor-pointer rounded-xl border border-[#10B981] bg-[#A7F3D0]/95 py-1 text-[#065F46] hover:bg-[#6EE7B7]"
                  >
                    确定
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      confirmDeployDirection('RIGHT');
                    }}
                    className="cursor-pointer rounded-xl border border-[#E2C7A8] bg-[#FFF8EC]/90 py-1 hover:border-[#F59E0B] hover:bg-[#FEF08A]"
                  >
                    右
                  </button>
                  <div />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      confirmDeployDirection('DOWN');
                    }}
                    className="cursor-pointer rounded-xl border border-[#E2C7A8] bg-[#FFF8EC]/90 py-1 hover:border-[#F59E0B] hover:bg-[#FEF08A]"
                  >
                    下
                  </button>
                  <div />
                </div>
              </div>
            )}

            {/* Selected Operator Arknights-style Translucent Floating Action Panel */}
            {selectedOperator && !deployPreview?.lockedTile && (() => {
              const opCard = snapshot.cards.find((c) => c.operatorId === selectedOperator.def.id);
              const baseCost = opCard?.effectiveCost ?? selectedOperator.computedStats.cost.final;
              const refundAmount = Math.floor(
                baseCost * selectedOperator.computedStats.retreatRefundRate.final,
              );
              const cs = selectedOperator.computedStats;
              return (
              <aside
                onPointerDown={(e) => e.stopPropagation()}
                style={getTileAnchoredStyle(
                  selectedOperator.gridX,
                  selectedOperator.gridY,
                  stage,
                )}
                className="pointer-events-auto absolute w-72 rounded-3xl border-2 border-[#E2C7A8]/90 bg-[#FFFDF9]/85 p-3 shadow-xl backdrop-blur-md"
              >
                {/* Compact Header with Retreat Button */}
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <div className="rounded-xl border border-[#EEDCC5] bg-[#FFF4E6]/90 p-0.5">
                      <OperatorAvatar
                        visual={selectedOperator.def.visual}
                        name={selectedOperator.def.name}
                        size={34}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <span className="truncate text-xs font-extrabold text-[#4A3728]">
                          {selectedOperator.def.name}
                        </span>
                        <span className="shrink-0 rounded-md bg-[#FDEBD2]/90 px-1 py-0.5 text-[9px] font-bold text-[#9A5B25]">
                          {ROLE_SHORT_LABELS[selectedOperator.def.role]}
                        </span>
                      </div>
                      <div className="text-[10px] font-semibold text-[#785A43]">
                        HP <span className={getToneTextClass(cs.maxHp.tone)}>{selectedOperator.hp}/{selectedOperator.maxHp}</span> · 阻挡{' '}
                        <span className={getToneTextClass(cs.blockCount.tone)}>
                          {selectedOperator.blockedEnemyIds.length}/{cs.blockCount.final}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        handleRetreat(selectedOperator.instanceId);
                      }}
                      title={`撤退干员（返还 ${refundAmount} 费用 · 再部署 ${cs.redeployTime.final}s）`}
                      className="flex cursor-pointer items-center gap-1 rounded-xl border border-[#FDA4AF] bg-[#FFF1F2]/90 px-2 py-1 text-[10px] font-extrabold text-[#BE123C] transition hover:bg-[#FFE4E6] active:scale-95"
                    >
                      <Undo2 className="h-3 w-3" />
                      撤退 +{refundAmount}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        setSelectedOpId(null);
                      }}
                      className="cursor-pointer rounded-full p-1 text-[#8C6D56] hover:bg-[#F7E3CC]/80"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Real-Time StatPipeline Strip (Green = Buff, Red = Debuff) */}
                <div className="tabular-nums mb-2 rounded-xl bg-[#FFF6EA]/90 px-2.5 py-1.5 text-[10px] font-bold text-[#6B4F3B]">
                  <div className="flex items-center justify-between gap-1">
                    <span>
                      攻 <strong className={getToneTextClass(cs.atk.tone)}>{cs.atk.final}</strong>
                    </span>
                    <span>
                      防 <strong className={getToneTextClass(cs.def.tone)}>{cs.def.final}</strong>
                    </span>
                    <span>
                      抗 <strong className={getToneTextClass(cs.res.tone)}>{cs.res.final}</strong>
                    </span>
                    <span>
                      速 <strong className={getToneTextClass(cs.aspd.tone)}>{cs.aspd.final}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        setShowStatBreakdown((prev) => !prev);
                      }}
                      className={`cursor-pointer rounded-md border px-1.5 py-0.5 text-[9px] font-black transition ${
                        showStatBreakdown
                          ? 'border-[#D97706] bg-[#FEF08A] text-[#78350F]'
                          : 'border-[#E6CDB2] bg-[#FFFDF9] text-[#9A5B25] hover:border-[#F59E0B]'
                      }`}
                    >
                      {showStatBreakdown ? '收起明细' : '属性明细'}
                    </button>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[9px] font-semibold text-[#8C6D56]">
                    <span>
                      再部署 <strong className={getToneTextClass(cs.redeployTime.tone)}>{cs.redeployTime.final}s</strong>
                    </span>
                    <span>{DIRECTION_LABELS[selectedOperator.direction]}</span>
                    <span>部署顺位 #{selectedOperator.deployOrder}</span>
                  </div>
                </div>

                {showStatBreakdown && (
                  <div className="mb-2 max-h-36 overflow-y-auto pr-0.5">
                    <StatBreakdownList
                      compact
                      details={[
                        cs.maxHp,
                        cs.atk,
                        cs.def,
                        cs.res,
                        cs.aspd,
                        cs.blockCount,
                        cs.redeployTime,
                        cs.retreatRefundRate,
                      ]}
                    />
                  </div>
                )}

                {/* Active Buff Badges */}
                {selectedOperator.buffs.length > 0 && (
                  <div className="mb-2 flex flex-wrap gap-1">
                    {selectedOperator.buffs.map((buff) => (
                      <span
                        key={buff.id}
                        className="tabular-nums inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-extrabold text-[#4A3728]"
                        style={{
                          borderColor: buff.color,
                          backgroundColor: `${buff.color}22`,
                        }}
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: buff.color }}
                        />
                        {buff.label} {buff.remaining.toFixed(1)}s
                      </span>
                    ))}
                  </div>
                )}

                {/* Multi-skill Action Buttons */}
                <div className="space-y-1.5">
                  {selectedOperator.skills.map((skill, index) => {
                    const ready = !skill.isActive && skill.sp >= skill.def.maxSp;
                    const progressPct = skill.isActive
                      ? (skill.activeRemaining / Math.max(1, skill.def.duration)) * 100
                      : (skill.sp / skill.def.maxSp) * 100;
                    return (
                      <button
                        key={skill.def.id}
                        type="button"
                        disabled={!ready}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          handleActivateSkill(selectedOperator.instanceId, index);
                        }}
                        className={`w-full rounded-2xl border-2 p-2 text-left transition ${
                          ready
                            ? 'dessert-btn-jelly dessert-btn-shine dessert-skill-ready cursor-pointer border-[#D97706] bg-[#FEF08A]/95 hover:bg-[#FDE047]'
                            : skill.isActive
                              ? 'cursor-default border-[#FB7185]/80 bg-[#FFF1F2]/90'
                              : 'cursor-not-allowed border-[#EEDCC5]/85 bg-[#FFF8EE]/85'
                        }`}
                      >
                        <div className="mb-1 flex items-center justify-between gap-1.5">
                          <span className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#4A3728]">
                            {skill.def.iconUrl ? (
                              <img
                                src={skill.def.iconUrl}
                                alt={skill.def.name}
                                className="h-6 w-6 rounded-lg object-cover shadow-2xs"
                                draggable={false}
                              />
                            ) : (
                              <Sparkles
                                className={`h-3.5 w-3.5 ${ready ? 'text-[#D97706]' : 'text-[#F59E0B]'}`}
                              />
                            )}
                            {skill.def.name}
                          </span>
                          <span
                            className={`text-[10px] font-extrabold ${
                              ready
                                ? 'text-[#B45309]'
                                : skill.isActive
                                  ? 'text-[#E11D48]'
                                  : 'text-[#8C6D56]'
                            }`}
                          >
                            {skill.isActive
                              ? `生效中 ${skill.activeRemaining.toFixed(1)}s`
                              : ready
                                ? '点击释放！'
                                : `${Math.floor(skill.sp)}/${skill.def.maxSp}`}
                          </span>
                        </div>
                        <p className="mb-1.5 text-[10px] leading-tight text-[#785A43]">
                          {skill.def.description}
                        </p>
                        <div className="h-1.5 overflow-hidden rounded-full bg-[#E8D5C0]/80">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${Math.min(100, Math.max(0, progressPct))}%`,
                              backgroundColor: skill.isActive
                                ? '#FB7185'
                                : ready
                                  ? '#D97706'
                                  : '#60A5FA',
                            }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </aside>
              );
            })()}
          </div>
        </div>

        {/* Sandbox Debug Panel (left side drawer) */}
        {showDebugPanel && (
          <aside className="absolute top-4 left-5 z-30 w-64 rounded-3xl border-2 border-[#C4B5FD] bg-[#FFFDF9]/95 p-3.5 shadow-lg backdrop-blur-sm">
            <div className="mb-2.5 flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#5B21B6]">
                <Wrench className="h-3.5 w-3.5" />
                甜品沙盒调试盒
              </div>
              <button
                type="button"
                onClick={() => setShowDebugPanel(false)}
                className="cursor-pointer rounded-full p-1 text-[#8C6D56] hover:bg-[#EDE9FE]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 text-[11px] font-extrabold">
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  engineRef.current.addDebugCost(50);
                  setSnapshot(engineRef.current.getSnapshot());
                }}
                className="flex cursor-pointer items-center justify-center gap-1 rounded-xl border-2 border-[#FDE68A] bg-[#FEFCE8] py-1.5 text-[#92400E] hover:bg-[#FEF08A] active:scale-95"
              >
                <Coins className="h-3.5 w-3.5" />
                +50 费用
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  engineRef.current.healAndChargeAllOperators();
                  setSnapshot(engineRef.current.getSnapshot());
                }}
                className="flex cursor-pointer items-center justify-center gap-1 rounded-xl border-2 border-[#A7F3D0] bg-[#ECFDF5] py-1.5 text-[#065F46] hover:bg-[#D1FAE5] active:scale-95"
              >
                <Zap className="h-3.5 w-3.5" />
                满血满SP
              </button>

              <button
                type="button"
                disabled={snapshot.remainingPendingSpawns === 0}
                onClick={(e) => {
                  e.currentTarget.blur();
                  engineRef.current.triggerNextWaveNow();
                  setSnapshot(engineRef.current.getSnapshot());
                }}
                className="flex cursor-pointer items-center justify-center gap-1 rounded-xl border-2 border-[#FDBA74] bg-[#FFF7ED] py-1.5 text-[#9A3412] hover:bg-[#FFEDD5] disabled:cursor-not-allowed disabled:opacity-50 active:scale-95"
              >
                <SkipForward className="h-3.5 w-3.5" />
                立刻下一波
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  engineRef.current.restoreLife(snapshot.maxLife);
                  setSnapshot(engineRef.current.getSnapshot());
                }}
                className="flex cursor-pointer items-center justify-center gap-1 rounded-xl border-2 border-[#FECDD3] bg-[#FFF1F2] py-1.5 text-[#9F1239] hover:bg-[#FFE4E6] active:scale-95"
              >
                <Heart className="h-3.5 w-3.5" />
                防线回满
              </button>
            </div>

            <div className="mt-2 space-y-1.5 text-[11px] font-extrabold">
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  engineRef.current.setInvincibleLife(!snapshot.invincibleLife);
                  setSnapshot(engineRef.current.getSnapshot());
                }}
                className={`flex w-full cursor-pointer items-center justify-between rounded-xl border-2 px-2.5 py-1.5 transition ${
                  snapshot.invincibleLife
                    ? 'border-[#10B981] bg-[#D1FAE5] text-[#065F46]'
                    : 'border-[#E2C7A8] bg-[#FFF8EC] text-[#5C3D2E]'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  无敌防线（不扣血）
                </span>
                <span>{snapshot.invincibleLife ? '开' : '关'}</span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setShowEnemyRanges((prev) => !prev);
                }}
                className={`flex w-full cursor-pointer items-center justify-between rounded-xl border-2 px-2.5 py-1.5 transition ${
                  showEnemyRanges
                    ? 'border-[#8B5CF6] bg-[#EDE9FE] text-[#5B21B6]'
                    : 'border-[#E2C7A8] bg-[#FFF8EC] text-[#5C3D2E]'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <Radar className="h-3.5 w-3.5" />
                  显示敌人射程圈
                </span>
                <span>{showEnemyRanges ? '开' : '关'}</span>
              </button>

              <div className="grid grid-cols-2 gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    engineRef.current.clearAllActiveEnemies();
                    setSnapshot(engineRef.current.getSnapshot());
                  }}
                  className="cursor-pointer rounded-xl border-2 border-[#E2C7A8] bg-[#FFF8EC] py-1.5 text-[#5C3D2E] hover:bg-[#FDEBD2] active:scale-95"
                >
                  清场敌人
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    engineRef.current.forceVictoryTest();
                    setSnapshot(engineRef.current.getSnapshot());
                  }}
                  className="flex cursor-pointer items-center justify-center gap-1 rounded-xl border-2 border-[#F59E0B] bg-[#FEF08A] py-1.5 text-[#78350F] hover:bg-[#FDE047] active:scale-95"
                >
                  <Trophy className="h-3.5 w-3.5" />
                  测试胜利
                </button>
              </div>
            </div>

            {/* Sandbox Wave Timeline Preview */}
            <div className="mt-3 border-t border-[#E6CDB2] pt-2.5">
              <div className="mb-1.5 flex items-center justify-between text-[10px] font-extrabold text-[#5B21B6]">
                <span className="flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  即将来袭波次预告
                </span>
                <span className="tabular-nums text-[#8C6D56]">
                  已用时 {snapshot.elapsedTime.toFixed(0)}s
                </span>
              </div>
              {snapshot.upcomingWaves.length === 0 ? (
                <div className="rounded-xl bg-[#FFF8EC] px-2.5 py-1.5 text-[10px] font-bold text-[#8C6D56]">
                  所有预设敌人已全部出动
                </div>
              ) : (
                <div className="space-y-1">
                  {snapshot.upcomingWaves.map((w) => (
                    <div
                      key={`${w.enemyId}-${w.routeLabel}`}
                      className="flex items-center justify-between rounded-xl border border-[#EDE9FE] bg-[#FAF5FF] px-2 py-1 text-[10px] font-bold"
                    >
                      <div className="min-w-0 truncate">
                        <span className="text-[#4A3728]">{w.enemyName}</span>
                        <span className="ml-1 text-[#8C6D56]">×{w.remainingCount}</span>
                        <span
                          className={`ml-1 rounded px-1 text-[9px] ${
                            w.isFlying
                              ? 'bg-[#E0F2FE] text-[#0369A1]'
                              : 'bg-[#FDEBD2] text-[#9A5B25]'
                          }`}
                        >
                          {w.routeLabel}
                        </span>
                      </div>
                      <span className="tabular-nums shrink-0 text-[#6D28D9]">
                        {w.nextSpawnInSec.toFixed(1)}s
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        )}

        {/* Paused Banner */}
        {snapshot.isPaused && snapshot.phase === 'playing' && (
          <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 rounded-full border-2 border-[#FB7185] bg-[#FFF1F2]/95 px-4 py-1 text-xs font-extrabold text-[#BE123C] shadow-sm">
            已暂停 · 仍可查看干员或调整部署
          </div>
        )}

        {/* VO Subtitle Pill */}
        {voiceSubtitle && (
          <div className="pointer-events-none absolute bottom-3 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full border-2 border-[#E59856] bg-[#FFFDF9]/95 px-4 py-1.5 text-xs font-extrabold text-[#5C3D2E] shadow-lg backdrop-blur-xs">
            <span className="rounded-full bg-[#FEF08A] px-2 py-0.5 text-[10px] font-black text-[#854D0E]">
              {OPERATOR_MAP[voiceSubtitle.operatorId]?.name ?? voiceSubtitle.operatorId}
            </span>
            <span>“{voiceSubtitle.text}”</span>
          </div>
        )}

        {/* Dragging Ghost Badge following cursor (hidden once board tile rig preview takes over) */}
        {draggingOpDef && pointerPos && !isHoveringDeployableTile && (
          <div
            className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#5C3D2E] bg-[#FFF8EC]/90 p-1.5 shadow-xl"
            style={{ left: pointerPos.x, top: pointerPos.y }}
          >
            <OperatorAvatar visual={draggingOpDef.visual} name={draggingOpDef.name} size={48} />
          </div>
        )}

        {/* Victory / Defeat Modal */}
        {snapshot.phase !== 'playing' && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#4A3728]/40 backdrop-blur-xs">
            <div className="animate-dessert-pop w-92 rounded-3xl border-4 border-[#E59856] bg-[#FFFBF5] p-6 text-center shadow-2xl">
              {snapshot.phase === 'victory' && (
                <div className="relative mx-auto mb-1 flex h-16 w-16 items-center justify-center">
                  <img
                    src={UI_DECORS.sparkles}
                    alt=""
                    className="animate-dessert-twinkle pointer-events-none absolute -top-2 -right-3 h-8 w-8 object-contain"
                    draggable={false}
                  />
                  <img
                    src={UI_ICONS.victoryCrest}
                    alt="胜利徽章"
                    className="animate-dessert-float h-16 w-16 object-contain drop-shadow-md"
                    draggable={false}
                  />
                </div>
              )}
              <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-[#FEF08A] px-3 py-1 text-xs font-extrabold text-[#92400E]">
                <Shield className="h-3.5 w-3.5" />
                {snapshot.phase === 'victory' ? '演习大成功' : '甜点防线失守'}
              </div>
              {snapshot.phase === 'victory' && (
                <div className="my-2 flex items-center justify-center gap-2">
                  {[1, 2, 3].map((idx) => {
                    const earned = idx <= calculateClearStars(snapshot.life, snapshot.maxLife);
                    return (
                      <Star
                        key={idx}
                        className={`h-8 w-8 transition-transform ${
                          earned
                            ? 'scale-105 fill-[#FACC15] text-[#D97706] drop-shadow-xs'
                            : 'fill-[#EFE2D2] text-[#D6BFA8]'
                        }`}
                      />
                    );
                  })}
                </div>
              )}
              <h2 className="mb-1 text-2xl font-black text-[#4A3728]">
                {snapshot.phase === 'victory' ? '甜品屋守住啦！' : '差一点点喵...'}
              </h2>
              <p className="mb-3 text-xs font-medium text-[#8C6D56]">
                {snapshot.phase === 'victory'
                  ? `剩余防线生命 ${snapshot.life}/${snapshot.maxLife} · 击退全部敌人`
                  : '重新调整一下高台与先锋站位试试看吧~'}
              </p>
              <div className="mb-4 flex justify-center">
                <img
                  src={UI_DECORS.creamDivider}
                  alt=""
                  className="h-4 w-auto object-contain opacity-85"
                  draggable={false}
                />
              </div>
              <div className="flex gap-2.5">
                {onExit && (
                  <button
                    type="button"
                    onClick={onExit}
                    className="dessert-chip-pill flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-2xl border-2 border-[#E2C7A8] bg-[#FFF8EC] py-2.5 text-sm font-extrabold text-[#5C3D2E] shadow-xs hover:bg-[#FDEBD2]"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    返回选关
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleRestart}
                  className="dessert-btn-jelly dessert-btn-shine flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-2xl border-2 border-[#D97706] bg-gradient-to-r from-[#FAD6A5] to-[#FEF08A] py-2.5 text-sm font-extrabold text-[#5C3D2E] shadow-sm"
                >
                  <RotateCcw className="h-4 w-4" />
                  再玩一局
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Bottom Squad Dock + DP Counter */}
      <footer className="z-20 flex items-center justify-between border-t-2 border-[#E6CDB2] bg-[#FFFBF5]/95 px-5 py-2.5 shadow-inner">
        {/* DP / Cost Badge */}
        <div className="flex shrink-0 items-center gap-3 rounded-2xl border-2 border-[#F59E0B] bg-[#FEFCE8] px-4 py-2 shadow-xs">
          <div>
            <div className="text-[10px] font-extrabold tracking-wider text-[#B45309]">
              甜点费用 · DP
            </div>
            <div className="tabular-nums text-2xl font-black leading-none text-[#78350F]">
              {Math.floor(snapshot.cost)}
            </div>
          </div>
          <div className="h-9 w-2 overflow-hidden rounded-full bg-[#FDE68A]">
            <div
              className="w-full rounded-full bg-[#F59E0B] transition-all"
              style={{ height: `${costProgress}%`, marginTop: `${100 - costProgress}%` }}
            />
          </div>
        </div>

        {/* Operator Cards */}
        <div className="flex flex-1 items-center justify-center gap-2.5 overflow-x-auto px-3 py-1">
          {snapshot.cards.map((card) => {
            const limitReached =
              card.countsTowardDeployLimit &&
              snapshot.deploymentCount >= snapshot.deploymentLimit;
            const affordable = snapshot.cost >= card.effectiveCost;
            const onCooldown = card.redeployRemaining > 0;
            const disabled = card.isDeployed || onCooldown || !affordable || limitReached;
            const isArmed =
              deployPreview &&
              !deployPreview.lockedTile &&
              deployPreview.operatorId === card.operatorId;
            const deployLabel = card.def.deployType === 'ground' ? '地面' : '高台';

            return (
              <div
                key={card.operatorId}
                onPointerDown={(e) => handleStartCardDrag(card.operatorId, e)}
                className={`relative flex w-32 shrink-0 items-center gap-2 rounded-2xl border-2 p-2 transition select-none lg:w-36 ${
                  disabled
                    ? 'cursor-not-allowed border-[#E2D5C5] bg-[#F5EFE6] opacity-65'
                    : isArmed
                      ? '-translate-y-1 cursor-pointer border-[#10B981] bg-[#ECFDF5] shadow-md'
                      : 'cursor-grab border-[#D49661] bg-[#FFFDF9] shadow-sm hover:-translate-y-0.5 hover:border-[#F59E0B] active:cursor-grabbing'
                }`}
              >
                <div className="rounded-xl border border-[#EEDCC5] bg-[#FFF4E6] p-0.5">
                  <OperatorAvatar visual={card.def.visual} name={card.def.name} size={42} />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-extrabold text-[#4A3728]">
                    {card.def.name}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1 text-[10px] font-bold text-[#8C6D56]">
                    <span>{ROLE_SHORT_LABELS[card.def.role]}</span>
                    <span>·</span>
                    <span>{deployLabel}</span>
                  </div>
                  <div
                    className={`mt-1 inline-flex items-center rounded-lg px-1.5 py-0.5 text-[10px] font-black ${
                      card.costDetail.tone === 'buff'
                        ? 'bg-[#D1FAE5] text-[#059669]'
                        : card.costDetail.tone === 'debuff'
                          ? 'bg-[#FFE4E6] text-[#E11D48]'
                          : 'bg-[#FEF08A] text-[#854D0E]'
                    }`}
                  >
                    费用 {card.effectiveCost}
                  </div>
                </div>

                {(card.isDeployed || onCooldown) && (
                  <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-[#4A3728]/55 text-xs font-extrabold text-white backdrop-blur-[1px]">
                    {card.isDeployed ? '已部署' : `${card.redeployRemaining.toFixed(1)}s`}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Quick Hint */}
        <div className="hidden text-right text-[11px] font-medium text-[#8C6D56] lg:block">
          <div>拖拽或点击卡片，再选择高亮格子</div>
          <div>拖动选朝向，右键可随时取消</div>
        </div>
      </footer>
    </div>
  );
}
