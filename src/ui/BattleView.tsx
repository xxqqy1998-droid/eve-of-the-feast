import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  Coins,
  Heart,
  Pause,
  Play,
  Radar,
  RotateCcw,
  Settings,
  Shield,
  ShieldCheck,
  SkipForward,
  Sparkles,
  Star,
  Trophy,
  Undo2,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { UI_DECORS, UI_ICONS, UI_MATERIAL_ICONS, getRoleBadgeIcon } from '../assets/uiAssets';
import { soundManager, type VoiceTriggerEvent } from '../audio/SoundManager';
import { BattleEngine } from '../core/BattleEngine';
import { canDeployOnTile, getSkillRange } from '../core/gridUtils';
import { findTerrainTraitAt, TERRAIN_TRAIT_META } from '../core/TerrainAndDevices';
import type { BattleSnapshot, BattleSquadMember } from '../core/types';
import type { BattleHookListener } from '../core/HookBus';
import {
  DEFAULT_BATTLE_KEYBINDINGS,
  formatKeyCodeLabel,
  matchesKeybinding,
  type BattleKeybindings,
} from '../data/keybindings';
import { DIRECTION_LABELS, ROLE_SHORT_LABELS } from '../data/labels';
import { getMaterial } from '../data/materials';
import { resolveOperatorDef } from '../data/modRuntime';
import { calculateClearStars, resolveAnnihilationTierSummary } from '../data/saveStore';
import { formatSkillDescription } from '../data/skillDescription';
import type { Direction, OperatorDef, StageDef, VoiceLanguage } from '../data/types';
import {
  BOARD_PAD_X,
  BOARD_PAD_Y,
  DessertBoardRenderer,
  TILE_SIZE,
  type CratePreviewState,
  type DeployPreviewState,
} from '../render/DessertBoardRenderer';
import { GameSettingsModal } from './GameSettingsModal';
import { OperatorAvatar } from './OperatorAvatar';
import { OperatorPortrait } from './OperatorPortrait';
import { getToneTextClass } from './statFormatters';
import { StatBreakdownList } from './StatPipelineDisplay';

export interface StageBattleEndOutcome {
  stageId: string;
  phase: 'victory' | 'defeat';
  stars: number;
  defeatedEnemies: number;
  leakedEnemies: number;
  currentWave: number;
}

export interface AnnihilationBattleRewardInfo {
  defeatedEnemies: number;
  leakedEnemies: number;
  reachedWave: number;
  reachedTierLabel?: string;
  nextTierMinKills?: number;
  bestKills: number;
  bestWave: number;
  isNewRecord: boolean;
}

export interface StageVictoryRewardSummary {
  firstClear: boolean;
  gainedTokens: number;
  gainedTickets: number;
  unlockedOperatorId?: string;
  gainedMaterials: Record<string, number>;
  annihilation?: AnnihilationBattleRewardInfo;
}

interface BattleViewProps {
  stage: StageDef;
  squadIds: string[];
  squadMembers?: BattleSquadMember[];
  operatorCatalog?: OperatorDef[];
  modHooks?: BattleHookListener[];
  victoryRewards?: StageVictoryRewardSummary | null;
  hasAfterScript?: boolean;
  onWatchAfterScript?: () => void;
  nextStageCode?: string;
  nextStageName?: string;
  onNextStage?: () => void;
  soundMuted?: boolean;
  onToggleMute?: () => void;
  bgmMuted?: boolean;
  onToggleBgmMute?: () => void;
  voiceLanguage?: VoiceLanguage;
  onToggleVoiceLanguage?: () => void;
  keybindings?: BattleKeybindings;
  onChangeKeybindings?: (next: BattleKeybindings) => void;
  onResetKeybindings?: () => void;
  onExit?: () => void;
  onVictory?: (stageId: string, stars: number) => void;
  onBattleEnd?: (outcome: StageBattleEndOutcome) => void;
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

function getSkillButtonsAnchorStyle(
  gridX: number,
  gridY: number,
  stage: StageDef,
): React.CSSProperties {
  const logicalW = stage.cols * TILE_SIZE + BOARD_PAD_X * 2;
  const logicalH = stage.rows * TILE_SIZE + BOARD_PAD_Y * 2;
  const drawerOnLeft = gridX >= stage.cols / 2;
  // Place floating skill icons toward the uncluttered half (only flip left on the rightmost edge column)
  const placeLeft = drawerOnLeft ? gridX >= stage.cols - 1 : false;
  const anchorCol = placeLeft ? gridX + 0.06 : gridX + 0.94;
  const leftPct = ((BOARD_PAD_X + anchorCol * TILE_SIZE) / logicalW) * 100;
  const cyPct = ((BOARD_PAD_Y + (gridY + 0.56) * TILE_SIZE) / logicalH) * 100;

  return {
    left: `${leftPct}%`,
    top: `${cyPct}%`,
    transform: placeLeft ? 'translate(-100%, -50%)' : 'translate(0, -50%)',
  };
}

export function BattleView({
  stage,
  squadIds,
  squadMembers,
  operatorCatalog,
  modHooks,
  victoryRewards,
  hasAfterScript = false,
  onWatchAfterScript,
  nextStageCode,
  nextStageName,
  onNextStage,
  soundMuted = false,
  onToggleMute,
  bgmMuted,
  onToggleBgmMute,
  voiceLanguage,
  onToggleVoiceLanguage,
  keybindings = DEFAULT_BATTLE_KEYBINDINGS,
  onChangeKeybindings,
  onResetKeybindings,
  onExit,
  onVictory,
  onBattleEnd,
}: BattleViewProps) {
  const [engine] = useState(
    () =>
      new BattleEngine(
        stage,
        squadMembers && squadMembers.length > 0 ? squadMembers : squadIds,
        modHooks && modHooks.length > 0 ? { externalHooks: modHooks } : undefined,
      ),
  );
  const engineRef = useRef<BattleEngine>(engine);
  const victoryReportedRef = useRef(false);
  const battleEndReportedRef = useRef(false);
  const defeatSoundPlayedRef = useRef(false);
  const [leakFlash, setLeakFlash] = useState(false);
  const leakTimeoutRef = useRef<number | null>(null);
  const [voiceSubtitle, setVoiceSubtitle] = useState<VoiceTriggerEvent | null>(null);
  const voiceTimeoutRef = useRef<number | null>(null);

  const boardMainRef = useRef<HTMLElement | null>(null);
  const boardContainerRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<DessertBoardRenderer | null>(null);
  const [boardBoxSize, setBoardBoxSize] = useState<{ w: number; h: number } | null>(null);
  const logicalW = stage.cols * TILE_SIZE + BOARD_PAD_X * 2;
  const logicalH = stage.rows * TILE_SIZE + BOARD_PAD_Y * 2;

  useEffect(() => {
    const el = boardMainRef.current;
    if (!el) return;
    const updateSize = () => {
      const availW = Math.max(360, el.clientWidth - 20);
      const availH = Math.max(240, el.clientHeight - 16);
      const scale = Math.min(availW / logicalW, availH / logicalH);
      const nextW = Math.round(logicalW * scale);
      setBoardBoxSize({
        w: nextW,
        h: Math.round(logicalH * scale),
      });
      rendererRef.current?.syncDisplayResolution(nextW);
    };
    updateSize();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [logicalW, logicalH]);

  const [snapshot, setSnapshot] = useState<BattleSnapshot>(() => engine.getSnapshot());
  const [selectedOpId, setSelectedOpId] = useState<string | null>(null);
  const skillPreviewRef = useRef<{ operatorId: string; skillId: string } | null>(null);
  const rosterScrollRef = useRef<HTMLDivElement>(null);
  const rosterCardsRef = useRef<HTMLDivElement>(null);
  const [rosterScroll, setRosterScroll] = useState({ left: false, right: false });

  useEffect(() => {
    const viewport = rosterScrollRef.current;
    const cards = rosterCardsRef.current;
    if (!viewport || !cards) return;
    const update = () => {
      const left = viewport.scrollLeft > 1;
      const right = viewport.scrollLeft + viewport.clientWidth < viewport.scrollWidth - 1;
      setRosterScroll((current) => current.left === left && current.right === right
        ? current : { left, right });
    };
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(update);
    observer?.observe(viewport);
    observer?.observe(cards);
    viewport.addEventListener('scroll', update, { passive: true });
    update();
    return () => {
      observer?.disconnect();
      viewport.removeEventListener('scroll', update);
    };
  }, []);

  const scrollRoster = (direction: -1 | 1) => {
    const viewport = rosterScrollRef.current;
    viewport?.scrollBy({ left: direction * viewport.clientWidth * 0.8, behavior: 'smooth' });
  };

  const previewSkillOnHover = (operatorId: string, skillId: string) => ({
    onPointerEnter: (event: React.PointerEvent) => {
      if (event.pointerType === 'mouse' || event.pointerType === 'pen') {
        skillPreviewRef.current = { operatorId, skillId };
      }
    },
    onPointerLeave: () => {
      const preview = skillPreviewRef.current;
      if (preview?.operatorId === operatorId && preview.skillId === skillId) {
        skillPreviewRef.current = null;
      }
    },
  });
  const [showStatBreakdown, setShowStatBreakdown] = useState(false);
  const [showDebugPanel, setShowDebugPanel] = useState(false);
  const [showEnemyRanges, setShowEnemyRanges] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [localKeybindings, setLocalKeybindings] = useState<BattleKeybindings>(keybindings);

  const activeKeybindings = onChangeKeybindings ? keybindings : localKeybindings;
  const handleUpdateKeybindings = (next: BattleKeybindings) => {
    setLocalKeybindings(next);
    onChangeKeybindings?.(next);
  };
  const handleResetAllKeybindings = () => {
    setLocalKeybindings({ ...DEFAULT_BATTLE_KEYBINDINGS });
    onResetKeybindings?.();
  };

  const [draggingCardId, setDraggingCardId] = useState<string | null>(null);
  const [isDraggingDirection, setIsDraggingDirection] = useState(false);
  const [pointerPos, setPointerPos] = useState<{ x: number; y: number } | null>(null);
  const [deployPreview, setDeployPreview] = useState<DeployPreviewState | null>(null);
  const [crateArmed, setCrateArmed] = useState(false);
  const [crateHover, setCrateHover] = useState<{
    tile: { x: number; y: number };
    allowed: boolean;
    reason?: string;
  } | null>(null);
  const [selectedCrateId, setSelectedCrateId] = useState<string | null>(null);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);

  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const deployPreviewRef = useRef<DeployPreviewState | null>(null);
  const selectedOpIdRef = useRef<string | null>(null);
  const showEnemyRangesRef = useRef<boolean>(false);
  const cratePreviewRef = useRef<CratePreviewState | null>(null);
  const selectedCrateIdRef = useRef<string | null>(null);
  const selectedDeviceIdRef = useRef<string | null>(null);
  const showSettingsModalRef = useRef<boolean>(false);
  const keybindingsRef = useRef<BattleKeybindings>(activeKeybindings);
  const activateSkillRef = useRef<(instanceId: string, skillIndex: number) => void>(() => {});
  const retreatRef = useRef<(instanceId: string) => void>(() => {});

  useEffect(() => {
    deployPreviewRef.current = deployPreview;
  }, [deployPreview]);

  useEffect(() => {
    selectedOpIdRef.current = selectedOpId;
    if (skillPreviewRef.current?.operatorId !== selectedOpId) skillPreviewRef.current = null;
  }, [selectedOpId]);

  useEffect(() => {
    if (showSettingsModal || snapshot.phase !== 'playing' ||
        !snapshot.operators.some((op) => op.instanceId === selectedOpId)) {
      skillPreviewRef.current = null;
    }
  }, [selectedOpId, showSettingsModal, snapshot.phase, snapshot.operators]);

  useEffect(() => {
    showEnemyRangesRef.current = showEnemyRanges;
  }, [showEnemyRanges]);

  useEffect(() => {
    cratePreviewRef.current = crateArmed
      ? {
          hoverTile: crateHover?.tile ?? null,
          allowed: Boolean(crateHover?.allowed),
        }
      : null;
  }, [crateArmed, crateHover]);

  useEffect(() => {
    selectedCrateIdRef.current = selectedCrateId;
  }, [selectedCrateId]);

  useEffect(() => {
    selectedDeviceIdRef.current = selectedDeviceId;
  }, [selectedDeviceId]);

  useEffect(() => {
    showSettingsModalRef.current = showSettingsModal;
  }, [showSettingsModal]);

  useEffect(() => {
    keybindingsRef.current = activeKeybindings;
  }, [activeKeybindings]);

  useEffect(() => {
    engineRef.current?.setPreviewSlowMo(Boolean(deployPreview));
  }, [deployPreview]);

  // Global keyboard shortcuts (capture phase prevents focused buttons from hijacking Space)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (showSettingsModalRef.current) {
        return;
      }

      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }

      if (e.repeat) return;

      const kb = keybindingsRef.current;

      if (matchesKeybinding(e, kb.cancel)) {
        if (deployPreviewRef.current) {
          setDeployPreview(null);
          setDraggingCardId(null);
          setIsDraggingDirection(false);
          setPointerPos(null);
        } else if (cratePreviewRef.current) {
          setCrateArmed(false);
          setCrateHover(null);
        } else if (selectedOpIdRef.current || selectedCrateIdRef.current || selectedDeviceIdRef.current) {
          setSelectedOpId(null);
          setSelectedCrateId(null);
          setSelectedDeviceId(null);
        }
        return;
      }

      if (matchesKeybinding(e, kb.togglePause)) {
        e.preventDefault();
        e.stopPropagation();
        const eng = engineRef.current;
        if (!eng) return;
        eng.togglePaused();
        setSnapshot(eng.getSnapshot());
        return;
      }

      if (matchesKeybinding(e, kb.toggleSpeed)) {
        e.preventDefault();
        e.stopPropagation();
        const eng = engineRef.current;
        if (!eng) return;
        const curScale = eng.getSnapshot().timeScale;
        eng.setTimeScale(curScale === 1 ? 2 : 1);
        soundManager.playUiClick();
        setSnapshot(eng.getSnapshot());
        return;
      }

      const activeOpId = selectedOpIdRef.current;
      const hasSelectedDeployedOp = Boolean(activeOpId && !deployPreviewRef.current?.lockedTile);

      if (hasSelectedDeployedOp && activeOpId && matchesKeybinding(e, kb.skill1)) {
        e.preventDefault();
        e.stopPropagation();
        activateSkillRef.current(activeOpId, 0);
        return;
      }

      if (hasSelectedDeployedOp && activeOpId && matchesKeybinding(e, kb.skill2)) {
        e.preventDefault();
        e.stopPropagation();
        activateSkillRef.current(activeOpId, 1);
        return;
      }

      if (hasSelectedDeployedOp && activeOpId && matchesKeybinding(e, kb.retreat)) {
        e.preventDefault();
        e.stopPropagation();
        retreatRef.current(activeOpId);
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
          else if (ev.type === 'skill_activate') {
            soundManager.playSkill();
            const op = snap.operators.find((operator) => operator.instanceId === ev.operatorInstanceId);
            const definitionIndex = op?.def.skills.findIndex((skill) => skill.id === ev.skillId);
            const skillVoiceSlots = ['skill1', 'skill2', 'skill3'] as const;
            const slot = definitionIndex === undefined ? undefined : skillVoiceSlots[definitionIndex];
            const line = slot && op?.def.voiceLines?.[slot];
            if (slot && line && op) soundManager.playVoice(op.def.id, slot, line);
          }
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
            cratePreview: cratePreviewRef.current,
            selectedCrateId: selectedCrateIdRef.current,
            selectedDeviceId: selectedDeviceIdRef.current,
            previewSkillId: skillPreviewRef.current?.operatorId === selectedOpIdRef.current
              ? skillPreviewRef.current?.skillId : undefined,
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
              const opDef = resolveOperatorDef(current.operatorId, operatorCatalog);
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
  }, [draggingCardId, isDraggingDirection, operatorCatalog]);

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
    setSelectedCrateId(null);
    setSelectedDeviceId(null);
    setCrateArmed(false);
    setCrateHover(null);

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
      setSelectedCrateId(null);
      setSelectedDeviceId(null);
      setCrateArmed(false);
      setCrateHover(null);
      return;
    }

    if (crateArmed) {
      const placed = engine.placeCrate(gridPos.x, gridPos.y);
      if (placed) {
        soundManager.playDeploy();
        const nextSnap = engine.getSnapshot();
        setSnapshot(nextSnap);
        setCrateHover(null);
        if (nextSnap.crateStock <= 0) {
          setCrateArmed(false);
        }
      } else {
        const res = engine.checkCratePlacement(gridPos.x, gridPos.y);
        setCrateHover({ tile: gridPos, allowed: res.allowed, reason: res.reason });
      }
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
    if (clickedOp) {
      setSelectedCrateId(null);
      setSelectedDeviceId(null);
      setSelectedOpId(clickedOp.instanceId);
      return;
    }

    const clickedDevice = snapshot.devices.find(
      (d) => !d.consumed && d.gridX === gridPos.x && d.gridY === gridPos.y,
    );
    if (clickedDevice) {
      setSelectedOpId(null);
      setSelectedCrateId(null);
      setSelectedDeviceId(clickedDevice.id);
      return;
    }

    const clickedCrate = snapshot.crates.find(
      (c) => c.gridX === gridPos.x && c.gridY === gridPos.y,
    );
    setSelectedOpId(null);
    setSelectedDeviceId(null);
    setSelectedCrateId(clickedCrate ? clickedCrate.id : null);
  };

  const handleBoardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const renderer = rendererRef.current;
    const engine = engineRef.current;
    if (!renderer) return;
    if (e.pointerType === 'mouse' && !deployPreview && !crateArmed) {
      renderer.setStatusPointer(e.clientX, e.clientY);
    } else {
      renderer.clearStatusPointer();
    }

    if (crateArmed && engine) {
      const gridPos = renderer.screenToGrid(e.clientX, e.clientY);
      if (!gridPos) {
        setCrateHover(null);
        return;
      }
      const res = engine.checkCratePlacement(gridPos.x, gridPos.y);
      setCrateHover({ tile: gridPos, allowed: res.allowed, reason: res.reason });
      return;
    }

    if (!deployPreview || deployPreview.lockedTile || draggingCardId) return;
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
      const opDef = resolveOperatorDef(deployPreview.operatorId, operatorCatalog);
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
    battleEndReportedRef.current = false;
    defeatSoundPlayedRef.current = false;
    setLeakFlash(false);
    engineRef.current?.reset();
    setSelectedOpId(null);
    setSelectedCrateId(null);
    setSelectedDeviceId(null);
    setCrateArmed(false);
    setCrateHover(null);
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
    const engine = engineRef.current;
    if (!engine) return;
    const op = engine.getSnapshot().operators.find((o) => o.instanceId === instanceId);
    const skill = op?.skills[skillIndex];
    if (skill?.def.triggerType === 'manual') engine.activateSkill(instanceId, skillIndex);
    setSnapshot(engine.getSnapshot());
  };

  useEffect(() => {
    activateSkillRef.current = handleActivateSkill;
    retreatRef.current = handleRetreat;
  });

  useEffect(() => {
    if (snapshot.phase === 'playing') return;
    const stars =
      snapshot.phase === 'victory' ? calculateClearStars(snapshot.life, snapshot.maxLife) : 0;

    if (snapshot.phase === 'victory' && !victoryReportedRef.current) {
      victoryReportedRef.current = true;
      soundManager.playVictory();
      const victorySpeaker = squadIds
        .map((id) => resolveOperatorDef(id, operatorCatalog))
        .find((op) => Boolean(op?.voiceLines?.victory));
      if (victorySpeaker?.voiceLines?.victory) {
        soundManager.playVoice(
          victorySpeaker.id,
          'victory',
          victorySpeaker.voiceLines.victory,
        );
      }
      onVictory?.(stage.id, stars);
    } else if (snapshot.phase === 'defeat' && !defeatSoundPlayedRef.current) {
      defeatSoundPlayedRef.current = true;
      soundManager.playDefeat();
    }

    if (!battleEndReportedRef.current) {
      battleEndReportedRef.current = true;
      onBattleEnd?.({
        stageId: stage.id,
        phase: snapshot.phase,
        stars,
        defeatedEnemies: snapshot.defeatedEnemies,
        leakedEnemies: snapshot.leakedEnemies,
        currentWave: snapshot.currentWave,
      });
    }
  }, [
    snapshot.phase,
    snapshot.life,
    snapshot.maxLife,
    snapshot.defeatedEnemies,
    snapshot.leakedEnemies,
    snapshot.currentWave,
    stage.id,
    squadIds,
    operatorCatalog,
    onVictory,
    onBattleEnd,
  ]);

  const lockedOpDef = deployPreview?.lockedTile
    ? resolveOperatorDef(deployPreview.operatorId, operatorCatalog)
    : null;
  const draggingOpDef = draggingCardId ? resolveOperatorDef(draggingCardId, operatorCatalog) : null;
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
      {/* Sculpted Top Dessert HUD */}
      <header className="dessert-topbar z-20 flex items-center justify-between px-5 py-2 backdrop-blur-md">
        <div className="flex items-center gap-3">
          {onExit && (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onExit();
              }}
              className="dessert-chip-pill flex cursor-pointer items-center gap-1 rounded-2xl border-2 border-[#E2C7A8] bg-gradient-to-b from-[#FFFDF9] to-[#FFF4E4] px-2.5 py-1.5 text-xs font-extrabold text-[#5C3D2E] hover:border-[#E59856]"
              title="撤出并回到关卡选择"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              撤退返回
            </button>
          )}
          <span className="rounded-xl border-2 border-[#E59856] bg-gradient-to-b from-[#FEF08A] to-[#FAD6A5] px-3 py-1 text-xs font-black tracking-wide text-[#5C3D2E] shadow-2xs">
            {stage.code}
          </span>
          {stage.stageKind === 'challenge' && (
            <span className="rounded-xl border border-[#FB7185] bg-[#FFE4E6] px-2 py-0.5 text-[10px] font-black text-[#BE123C]">
              突袭
            </span>
          )}
          <div>
            <h1 className="text-base font-extrabold leading-tight text-[#4A3728]">{stage.name}</h1>
            <p className="text-[11px] font-medium text-[#8C6D56]">{stage.subtitle}</p>
          </div>
        </div>

        {/* Unified Carved Cream Status Plaque */}
        <div className="flex items-center divide-x divide-[#E6CDB2]/90 rounded-2xl border-2 border-[#D4A373]/80 bg-gradient-to-b from-[#FFFDF9]/96 to-[#FDEBD2]/88 shadow-[0_4px_12px_rgba(92,61,46,0.10),inset_0_1px_0_rgba(255,255,255,0.95)]">
          <div
            className={`flex items-center gap-2 rounded-l-xl px-3.5 py-1 transition ${
              leakFlash ? 'bg-[#FFE4E6] ring-2 ring-[#FB7185]/60' : ''
            }`}
          >
            <img
              src={UI_ICONS.hudLifeCrest}
              alt="防线生命"
              className="h-7 w-7 shrink-0 object-contain drop-shadow-2xs"
              draggable={false}
            />
            <span className="text-xs font-bold text-[#785A43]">防线</span>
            <span className="tabular-nums text-sm font-black text-[#9F1239]">
              {snapshot.life} / {snapshot.maxLife}
            </span>
          </div>

          <div className="flex items-center gap-2 px-3.5 py-1">
            <img
              src={UI_ICONS.hudWaveCrest}
              alt={stage.stageKind === 'endless' ? '剿灭进度' : '敌方波次'}
              className="h-7 w-7 shrink-0 object-contain drop-shadow-2xs"
              draggable={false}
            />
            {stage.stageKind === 'endless' ? (
              <>
                <span className="text-xs font-bold text-[#785A43]">
                  第 {snapshot.currentWave}
                  {snapshot.maxWaves ? `/${snapshot.maxWaves}` : ''} 波
                </span>
                <span className="tabular-nums text-sm font-black text-[#78350F]">
                  剿灭 {snapshot.defeatedEnemies}
                </span>
                {stage.annihilationRule && (() => {
                  const summary = resolveAnnihilationTierSummary(
                    stage.annihilationRule,
                    snapshot.defeatedEnemies,
                  );
                  return (
                    <span className="hidden rounded-full border border-[#F59E0B]/45 bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-black text-[#92400E] sm:inline">
                      {summary.nextTier
                        ? `距 ${summary.nextTier.minKills} 杀差 ${summary.nextTier.minKills - snapshot.defeatedEnemies}`
                        : '已达满档赏格'}
                    </span>
                  );
                })()}
              </>
            ) : (
              <>
                <span className="text-xs font-bold text-[#785A43]">敌方波次</span>
                <span className="tabular-nums text-sm font-black text-[#78350F]">
                  {snapshot.defeatedOrLeakedEnemies} / {snapshot.totalEnemies}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 rounded-r-xl px-3.5 py-1">
            <img
              src={UI_ICONS.hudDeployCrest}
              alt="可部署人数"
              className="h-7 w-7 shrink-0 object-contain drop-shadow-2xs"
              draggable={false}
            />
            <span className="text-xs font-bold text-[#785A43]">可部署</span>
            <span
              className={`tabular-nums text-sm font-black ${
                snapshot.deploymentCount >= snapshot.deploymentLimit
                  ? 'text-[#BE123C]'
                  : 'text-[#4A3728]'
              }`}
            >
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
            className={`dessert-chip-pill flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 px-3 py-1 text-xs font-extrabold ${
              showDebugPanel
                ? 'border-[#8B5CF6] bg-[#EDE9FE] text-[#5B21B6]'
                : 'border-[#E2C7A8] bg-[#FFF8EC] text-[#5C3D2E] hover:bg-[#FDEBD2]'
            }`}
            title="展开或收起沙盒调试工具条"
          >
            <img
              src={UI_ICONS.hudDebugCrest}
              alt=""
              className="h-5 w-5 shrink-0 object-contain drop-shadow-2xs"
              draggable={false}
            />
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
            title={`切换倍速 (${formatKeyCodeLabel(activeKeybindings.toggleSpeed)})`}
          >
            <img
              src={UI_ICONS.speed2x}
              alt="倍速"
              className={`h-4.5 w-4.5 object-contain transition ${
                snapshot.timeScale === 2 ? 'scale-110' : 'opacity-80'
              }`}
              draggable={false}
            />
            {snapshot.timeScale}x ({formatKeyCodeLabel(activeKeybindings.toggleSpeed)})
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
            title={`快捷暂停 / 继续 (${formatKeyCodeLabel(activeKeybindings.togglePause)})`}
          >
            {snapshot.isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            {snapshot.isPaused
              ? `继续 (${formatKeyCodeLabel(activeKeybindings.togglePause)})`
              : `暂停 (${formatKeyCodeLabel(activeKeybindings.togglePause)})`}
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

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              soundManager.playUiClick();
              setShowSettingsModal(true);
            }}
            className="dessert-chip-pill flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-[#E2C7A8] bg-[#FFF8EC] px-3 py-1.5 text-xs font-extrabold text-[#5C3D2E] hover:bg-[#FDEBD2]"
            title="打开游戏菜单与自定义快捷键"
          >
            <Settings className="h-3.5 w-3.5 text-[#D97706]" />
            菜单
          </button>
        </div>
      </header>

      {/* Main Board Stage (Maximized to fill viewport cleanly) */}
      <main
        ref={boardMainRef}
        className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-2"
      >
        {leakFlash && (
          <div className="pointer-events-none absolute inset-0 z-10 border-8 border-[#F43F5E]/55 bg-[#F43F5E]/10 transition-opacity" />
        )}
        <div
          className="relative"
          style={
            boardBoxSize
              ? { width: boardBoxSize.w, height: boardBoxSize.h }
              : {
                  aspectRatio: `${logicalW} / ${logicalH}`,
                  width: 'min(96vw, 1260px)',
                  maxHeight: '100%',
                }
          }
        >
          <div
            ref={boardContainerRef}
            onPointerDown={handleBoardPointerDown}
            onPointerMove={handleBoardPointerMove}
            onPointerLeave={() => rendererRef.current?.clearStatusPointer()}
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

            {/* Quick Floating Skill Icon Buttons Next to Selected Operator Sprite */}
            {selectedOperator && !deployPreview?.lockedTile && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                style={getSkillButtonsAnchorStyle(
                  selectedOperator.gridX,
                  selectedOperator.gridY,
                  stage,
                )}
                className="animate-dessert-pop pointer-events-auto absolute flex flex-col gap-2"
              >
                {selectedOperator.skills.map((skill, index) => {
                  const isAutoSkill = skill.def.triggerType === 'auto';
                  const hasChargeReady = skill.charges > 0 || skill.sp >= skill.def.maxSp;
                  const ready = !skill.isActive && hasChargeReady;
                  const manualSkillActive = selectedOperator.skills.some((other) =>
                    other.isActive && other.def.triggerType === 'manual');
                  const canManualClick = !isAutoSkill && ready && !manualSkillActive;
                  const chargeCap = Math.max(1, skill.maxCharges);
                  const storedCount = isAutoSkill
                    ? Math.min(chargeCap, Math.max(skill.charges, skill.sp >= skill.def.maxSp ? 1 : 0))
                    : ready
                      ? 1
                      : 0;
                  const hotkeyCode =
                    index === 0 ? activeKeybindings.skill1 : index === 1 ? activeKeybindings.skill2 : null;
                  const hotkeyLabel = hotkeyCode ? formatKeyCodeLabel(hotkeyCode) : null;
                  const progressPct = skill.isActive
                    ? skill.def.isPermanent
                      ? 100
                      : (skill.activeRemaining / Math.max(1, skill.def.duration)) * 100
                    : isAutoSkill && storedCount >= chargeCap
                      ? 100
                      : (skill.sp / skill.def.maxSp) * 100;
                  return (
                    <button
                      key={skill.def.id}
                      type="button"
                      aria-disabled={!canManualClick}
                      {...previewSkillOnHover(selectedOperator.instanceId, skill.def.id)}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        if (canManualClick) handleActivateSkill(selectedOperator.instanceId, index);
                      }}
                      title={
                        skill.isActive
                          ? `${skill.def.name} 生效中 (${skill.def.isPermanent ? '永续' : `${skill.activeRemaining.toFixed(1)}s`})`
                          : isAutoSkill
                            ? storedCount > 0
                              ? `${skill.def.name} 已蓄能 (${storedCount}/${chargeCap}) · ${skill.def.enhanceNextAttack ? '强化下一次普攻' : '遇有效目标自动释放'}`
                              : `${skill.def.name} 自动充能中 (${Math.floor(skill.sp)}/${skill.def.maxSp} · 充能 ${storedCount}/${chargeCap})`
                            : ready && manualSkillActive
                              ? `${skill.def.name} 就绪 · 等待生效中的技能结束`
                            : ready
                              ? `释放技能：${skill.def.name}${hotkeyLabel ? ` [${hotkeyLabel}]` : ''}`
                              : `${skill.def.name} 充能中 (${Math.floor(skill.sp)}/${skill.def.maxSp})${hotkeyLabel ? ` [${hotkeyLabel}]` : ''}`
                      }
                      className={`group relative flex h-13 w-13 flex-col items-center justify-center overflow-hidden rounded-2xl border-3 p-1 shadow-[0_8px_18px_rgba(74,55,40,0.28)] backdrop-blur-xs transition ${
                        canManualClick
                          ? 'dessert-btn-jelly dessert-btn-shine dessert-skill-ready cursor-pointer border-[#D97706] bg-gradient-to-br from-[#FEF08A] via-[#FDE047] to-[#FAD6A5]'
                          : isAutoSkill && storedCount > 0
                            ? 'cursor-default border-[#0EA5E9] bg-gradient-to-br from-[#E0F2FE] to-[#FEF3C7]'
                            : skill.isActive
                              ? 'cursor-default border-[#FB7185] bg-[#FFF1F2]/94'
                              : 'cursor-not-allowed border-[#E6CDB2]/95 bg-[#FFFDF9]/88'
                      }`}
                    >
                      {skill.def.iconUrl ? (
                        <img
                          src={skill.def.iconUrl}
                          alt={skill.def.name}
                          className={`h-full w-full rounded-xl object-cover ${
                            !ready && !skill.isActive ? 'opacity-75 grayscale-[20%]' : ''
                          }`}
                          draggable={false}
                        />
                      ) : (
                        <Sparkles
                          className={`h-6 w-6 ${ready ? 'text-[#D97706]' : 'text-[#A17C5E]'}`}
                        />
                      )}

                      {hotkeyLabel && !isAutoSkill && (
                        <span className="pointer-events-none absolute top-0 left-0 rounded-br-lg bg-[#4A3728]/88 px-1 py-0.2 text-[8px] font-black text-[#FEF08A] shadow-2xs">
                          {hotkeyLabel}
                        </span>
                      )}

                      {/* Status Pill / Bottom Progress Micro-Gauge */}
                      {canManualClick ? (
                        <span className="pointer-events-none absolute -top-0.5 right-0.5 rounded-full bg-[#D97706] px-1 py-0.2 text-[8px] font-black text-white shadow-2xs">
                          就绪
                        </span>
                      ) : isAutoSkill && storedCount > 0 ? (
                        <span className="pointer-events-none absolute -top-0.5 right-0.5 rounded-full bg-[#0284C7] px-1 py-0.2 text-[8px] font-black text-white shadow-2xs">
                          {chargeCap > 1 ? `${storedCount}/${chargeCap}` : '蓄满'}
                        </span>
                      ) : skill.isActive ? (
                        <span className="pointer-events-none absolute inset-x-0.5 bottom-0.5 rounded-md bg-[#E11D48]/90 px-0.5 text-center text-[9px] font-black text-white">
                          {skill.def.isPermanent ? '永续' : `${skill.activeRemaining.toFixed(1)}s`}
                        </span>
                      ) : (
                        <div className="pointer-events-none absolute inset-x-1 bottom-1 h-1.5 overflow-hidden rounded-full bg-[#4A3728]/35">
                          <div
                            className="h-full rounded-full bg-[#38BDF8] transition-all"
                            style={{ width: `${Math.min(100, Math.max(0, progressPct))}%` }}
                          />
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Arknights-Style Side Large Operator Showcase Drawer (Automatically Mirrors Left/Right by Operator Board Half) */}
        {selectedOperator && !deployPreview?.lockedTile && (() => {
          const drawerOnLeft = selectedOperator.gridX >= stage.cols / 2;
          const opCard = snapshot.cards.find((c) => c.operatorId === selectedOperator.def.id);
          const baseCost = opCard?.effectiveCost ?? selectedOperator.computedStats.cost.final;
          const refundAmount = Math.floor(
            baseCost * selectedOperator.computedStats.retreatRefundRate.final,
          );
          const cs = selectedOperator.computedStats;
          const hpPct =
            selectedOperator.maxHp > 0
              ? Math.min(100, Math.max(0, (selectedOperator.hp / selectedOperator.maxHp) * 100))
              : 0;
          return (
            <aside
              key={selectedOperator.instanceId}
              onPointerDown={(e) => e.stopPropagation()}
              style={{
                background: drawerOnLeft
                  ? 'linear-gradient(225deg, rgba(255, 250, 244, 0.54) 0%, rgba(252, 232, 204, 0.44) 55%, rgba(246, 208, 162, 0.34) 100%)'
                  : 'linear-gradient(135deg, rgba(255, 250, 244, 0.54) 0%, rgba(252, 232, 204, 0.44) 55%, rgba(246, 208, 162, 0.34) 100%)',
              }}
              className={`animate-dessert-pop pointer-events-auto absolute inset-y-3 z-35 flex w-[31rem] max-w-[46vw] flex-col overflow-hidden rounded-3xl border-3 border-[#E59856]/85 shadow-[0_18px_48px_rgba(74,55,40,0.25)] backdrop-blur-[6px] ${
                drawerOnLeft ? 'left-3' : 'right-3'
              }`}
            >
              {/* Soft Ambient Corner Glow */}
              <div
                className={`pointer-events-none absolute -top-12 h-52 w-52 rounded-full bg-[#FEF08A]/35 blur-3xl ${
                  drawerOnLeft ? '-left-12' : '-right-12'
                }`}
              />

              {/* Large Standing Portrait Layer (Symmetrically avoids card column) */}
              <div
                className={`pointer-events-none absolute bottom-0 z-0 flex h-[80%] w-[78%] items-end justify-center overflow-hidden ${
                  drawerOnLeft ? 'left-[-2%]' : 'right-[-2%]'
                }`}
              >
                <div
                  className={`absolute bottom-6 h-72 w-72 rounded-full bg-gradient-to-t from-[#FAD6A5]/45 via-[#FEF08A]/25 to-transparent blur-2xl ${
                    drawerOnLeft ? 'left-6' : 'right-6'
                  }`}
                />
                <OperatorPortrait
                  visual={selectedOperator.def.visual}
                  name={selectedOperator.def.name}
                  className="max-h-full w-auto origin-bottom object-contain drop-shadow-[0_14px_26px_rgba(74,55,40,0.24)]"
                  fallbackSize={220}
                />
              </div>

              {/* Main Foreground Stack over Translucent Panel */}
              <div className="dessert-scroll-subtle relative z-10 flex h-full flex-col gap-2.5 overflow-y-auto p-4">
                {/* Top Full-Width Header Bar */}
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="mb-1 flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#E6CDB2]/90 bg-[#FFFDF9]/82 px-2 py-0.5 text-[10px] font-black text-[#9A5B25] backdrop-blur-xs">
                        <img
                          src={getRoleBadgeIcon(selectedOperator.def.role)}
                          alt=""
                          className="h-3.5 w-3.5 object-contain"
                          draggable={false}
                        />
                        {ROLE_SHORT_LABELS[selectedOperator.def.role]}
                      </span>
                      <span className="rounded-full border border-[#E6CDB2]/80 bg-[#FFFDF9]/78 px-2 py-0.5 text-[10px] font-extrabold text-[#785A43]">
                        朝向 {DIRECTION_LABELS[selectedOperator.direction]}
                      </span>
                      <span className="rounded-full border border-[#E6CDB2]/70 bg-[#FFFDF9]/75 px-1.5 py-0.5 text-[9px] font-bold text-[#8C6D56]">
                        部署 #{selectedOperator.deployOrder}
                      </span>
                    </div>
                    <h2 className="text-xl font-black text-[#4A3728] drop-shadow-[0_1px_0_rgba(255,255,255,0.85)]">
                      {selectedOperator.def.name}
                    </h2>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        handleRetreat(selectedOperator.instanceId);
                      }}
                      title={`撤退干员（返还 ${refundAmount} 费用 · 再部署 ${cs.redeployTime.final}s · 快捷键 ${formatKeyCodeLabel(activeKeybindings.retreat)}）`}
                      className="dessert-chip-pill flex cursor-pointer items-center gap-1 rounded-xl border-2 border-[#FDA4AF] bg-[#FFF1F2]/92 px-2.5 py-1 text-[11px] font-black text-[#BE123C] shadow-2xs hover:bg-[#FFE4E6]"
                    >
                      <Undo2 className="h-3.5 w-3.5" />
                      撤退 +{refundAmount} ({formatKeyCodeLabel(activeKeybindings.retreat)})
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        setSelectedOpId(null);
                      }}
                      className="dessert-chip-pill flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 border-[#E6CDB2] bg-[#FFFDF9]/88 text-[#785A43] shadow-2xs hover:border-[#E59856] hover:text-[#4A3728]"
                      title={`关闭信息看板 (${formatKeyCodeLabel(activeKeybindings.cancel)})`}
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Top Full-Width Spacious Status & Stats Cards (Separated ASPD & Redeploy, No Cramping) */}
                <div className="rounded-2xl border border-[#EEDCC5]/90 bg-[#FFFDF9]/76 px-3.5 py-2.5 shadow-2xs backdrop-blur-xs">
                  {/* HP & Block Row */}
                  <div className="mb-2">
                    <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-[#6B4F3B]">
                      <span>
                        生命{' '}
                        <strong className={getToneTextClass(cs.maxHp.tone)}>
                          {selectedOperator.hp}
                        </strong>
                        /{selectedOperator.maxHp}
                        {selectedOperator.shield > 0 && (
                          <span className="ml-1.5 rounded bg-[#F1F5F9] px-1.5 py-0.5 text-[10px] font-black text-[#475569]">
                            盾 {selectedOperator.shield}
                          </span>
                        )}
                      </span>
                      <span>
                        阻挡{' '}
                        <strong className={getToneTextClass(cs.blockCount.tone)}>
                          {selectedOperator.blockedEnemyIds.reduce((sum, eid) => {
                            const blocked = snapshot.enemies.find((e) => e.instanceId === eid);
                            return sum + Math.max(1, Math.floor(blocked?.def.blockConsume ?? 1));
                          }, 0)}
                          /{cs.blockCount.final}
                        </strong>
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#F3E1CC]/85">
                      <div
                        className={`h-full rounded-full transition-all duration-150 ${
                          hpPct <= 35
                            ? 'bg-gradient-to-r from-[#FB7185] to-[#E11D48]'
                            : 'bg-gradient-to-r from-[#34D399] to-[#10B981]'
                        }`}
                        style={{ width: `${hpPct}%` }}
                      />
                    </div>
                  </div>

                  {/* Clean 3-Col x 2-Row Matrix (Attack / Def / Res / ASPD / Redeploy / Breakdown) */}
                  <div className="tabular-nums grid grid-cols-3 gap-1.5 text-[11px] font-bold text-[#6B4F3B]">
                    <div className="flex items-center justify-between whitespace-nowrap rounded-xl bg-[#FFF6EA]/88 px-2.5 py-1">
                      <span>攻击力</span>
                      <strong className={getToneTextClass(cs.atk.tone)}>{cs.atk.final}</strong>
                    </div>
                    <div className="flex items-center justify-between whitespace-nowrap rounded-xl bg-[#FFF6EA]/88 px-2.5 py-1">
                      <span>物理防御</span>
                      <strong className={getToneTextClass(cs.def.tone)}>{cs.def.final}</strong>
                    </div>
                    <div className="flex items-center justify-between whitespace-nowrap rounded-xl bg-[#FFF6EA]/88 px-2.5 py-1">
                      <span>法术抗性</span>
                      <strong className={getToneTextClass(cs.res.tone)}>{cs.res.final}%</strong>
                    </div>
                    <div className="flex items-center justify-between whitespace-nowrap rounded-xl bg-[#FFF6EA]/88 px-2.5 py-1">
                      <span>攻击速度</span>
                      <strong className={getToneTextClass(cs.aspd.tone)}>{cs.aspd.final}</strong>
                    </div>
                    <div className="flex items-center justify-between whitespace-nowrap rounded-xl bg-[#FFF6EA]/88 px-2.5 py-1">
                      <span>再部署</span>
                      <strong className={getToneTextClass(cs.redeployTime.tone)}>
                        {cs.redeployTime.final}s
                      </strong>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        setShowStatBreakdown((prev) => !prev);
                      }}
                      className={`dessert-chip-pill cursor-pointer whitespace-nowrap rounded-xl border px-2 py-1 text-center text-[10px] font-black ${
                        showStatBreakdown
                          ? 'border-[#D97706] bg-[#FEF08A] text-[#78350F]'
                          : 'border-[#E6CDB2] bg-[#FFFDF9]/90 text-[#9A5B25] hover:border-[#F59E0B]'
                      }`}
                    >
                      {showStatBreakdown ? '收起明细' : '加成明细'}
                    </button>
                  </div>
                </div>

                {showStatBreakdown && (
                  <div
                    className={`dessert-scroll-subtle max-h-32 w-[54%] overflow-y-auto rounded-2xl border border-[#EEDCC5]/90 bg-[#FFFDF9]/82 p-1.5 backdrop-blur-xs ${
                      drawerOnLeft ? 'ml-auto' : ''
                    }`}
                  >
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

                {/* Terrain Trait Badge + Active Buff Badges */}
                {(() => {
                  const tTrait = findTerrainTraitAt(
                    stage.terrainTraits,
                    selectedOperator.gridX,
                    selectedOperator.gridY,
                  );
                  const meta = tTrait ? TERRAIN_TRAIT_META[tTrait] : null;
                  if (!meta && selectedOperator.buffs.length === 0) return null;
                  return (
                    <div
                      className={`flex w-[54%] flex-wrap gap-1 ${
                        drawerOnLeft ? 'ml-auto justify-end' : ''
                      }`}
                    >
                      {meta && (
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-black backdrop-blur-xs ${meta.uiBadgeClass}`}
                          title={meta.description}
                        >
                          地形 · {meta.label}
                        </span>
                      )}
                      {selectedOperator.buffs.map((buff) => (
                        <span
                          key={buff.id}
                          className="tabular-nums inline-flex items-center gap-1 rounded-full border bg-[#FFFDF9]/78 px-2 py-0.5 text-[10px] font-extrabold text-[#4A3728] backdrop-blur-xs"
                          style={{ borderColor: buff.color }}
                        >
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ backgroundColor: buff.color }}
                          />
                          {buff.label}{Number.isFinite(buff.remaining) ? ` ${buff.remaining.toFixed(1)}s` : ''}
                        </span>
                      ))}
                    </div>
                  );
                })()}

                {/* Bottom Skill Detail Cards (Opposite Side of Standing Portrait!) */}
                <div className={`mt-auto w-[49%] space-y-2 pt-1 ${drawerOnLeft ? 'ml-auto' : ''}`}>
                  {selectedOperator.skills.map((skill, index) => {
                    const isAutoSkill = skill.def.triggerType === 'auto';
                    const hasSkillRange = Boolean(getSkillRange(skill.def, selectedOperator.def.range));
                    const hasChargeReady = skill.charges > 0 || skill.sp >= skill.def.maxSp;
                    const ready = !skill.isActive && hasChargeReady;
                    const chargeCap = Math.max(1, skill.maxCharges);
                    const storedCount = isAutoSkill
                      ? Math.min(chargeCap, Math.max(skill.charges, skill.sp >= skill.def.maxSp ? 1 : 0))
                      : ready
                        ? 1
                        : 0;
                    const hotkeyCode =
                      index === 0 ? activeKeybindings.skill1 : index === 1 ? activeKeybindings.skill2 : null;
                    const hotkeyLabel = hotkeyCode ? formatKeyCodeLabel(hotkeyCode) : null;
                    const progressPct = skill.isActive
                      ? skill.def.isPermanent
                        ? 100
                        : (skill.activeRemaining / Math.max(1, skill.def.duration)) * 100
                      : isAutoSkill && storedCount >= chargeCap
                        ? 100
                        : (skill.sp / skill.def.maxSp) * 100;
                    return (
                      <div
                        key={skill.def.id}
                        className={`rounded-2xl border-2 p-2.5 text-left backdrop-blur-xs ${
                          ready
                            ? 'border-[#D97706]/85 bg-[#FEF9C3]/82 shadow-sm'
                            : skill.isActive
                              ? 'border-[#FB7185]/80 bg-[#FFF1F2]/80'
                              : 'border-[#EEDCC5]/85 bg-[#FFFDF9]/74'
                        }`}
                      >
                        <div className="mb-1 flex items-center justify-between gap-1.5">
                          <span className="flex min-w-0 items-center gap-1.5 text-xs font-black text-[#4A3728]">
                            {skill.def.iconUrl ? (
                              <img
                                src={skill.def.iconUrl}
                                alt={skill.def.name}
                                className="h-5.5 w-5.5 shrink-0 rounded-lg object-cover shadow-2xs"
                                draggable={false}
                              />
                            ) : (
                              <Sparkles
                                className={`h-3.5 w-3.5 shrink-0 ${ready ? 'text-[#D97706]' : 'text-[#F59E0B]'}`}
                              />
                            )}
                            <span className="truncate">{skill.def.name}</span>
                            {isAutoSkill && chargeCap > 1 && (
                              <span className="shrink-0 rounded bg-[#E0F2FE] px-1 py-0.2 text-[9px] font-black text-[#0369A1]">
                                蓄 {storedCount}/{chargeCap}
                              </span>
                            )}
                            {hotkeyLabel && !isAutoSkill && (
                              <span className="shrink-0 rounded bg-[#4A3728]/85 px-1 py-0.2 text-[9px] font-black text-[#FEF08A]">
                                {hotkeyLabel}
                              </span>
                            )}
                          </span>
                          <span
                            className={`shrink-0 text-[10px] font-black ${
                              ready
                                ? 'text-[#B45309]'
                                : skill.isActive
                                  ? 'text-[#E11D48]'
                                  : 'text-[#8C6D56]'
                            }`}
                          >
                            {skill.isActive
                              ? skill.def.isPermanent
                                ? '永续生效'
                                : `生效 ${skill.activeRemaining.toFixed(1)}s`
                              : isAutoSkill
                                ? storedCount >= chargeCap
                                  ? `蓄满 ${storedCount}/${chargeCap} · ${skill.def.enhanceNextAttack ? '待普攻' : '待目标'}`
                                  : storedCount > 0
                                    ? `存 ${storedCount}/${chargeCap} · ${Math.floor(skill.sp)}/${skill.def.maxSp}`
                                    : `${Math.floor(skill.sp)}/${skill.def.maxSp}`
                                : ready
                                  ? 'SP 就绪'
                                  : `${Math.floor(skill.sp)}/${skill.def.maxSp}`}
                          </span>
                        </div>
                        <p className="mb-1.5 text-[10px] leading-snug text-[#6B4F3B]">
                          {formatSkillDescription(skill.def)}
                        </p>
                        {hasSkillRange && (
                          <span
                            className="mb-1.5 inline-block cursor-help rounded-lg border border-[#A78BFA] bg-[#F5F3FF] px-2 py-0.5 text-[10px] font-black text-[#6D28D9] hover:bg-[#7C3AED] hover:text-white"
                            {...previewSkillOnHover(selectedOperator.instanceId, skill.def.id)}
                          >
                            悬停查看技能范围
                          </span>
                        )}
                        <div className="h-1.5 overflow-hidden rounded-full bg-[#E8D5C0]/85">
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
                      </div>
                    );
                  })}
                </div>
              </div>
            </aside>
          );
        })()}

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

        {/* Paused Banner & Crate Placement Feedback */}
        {crateArmed && (
          <div
            className={`pointer-events-none absolute top-4 left-1/2 z-30 -translate-x-1/2 rounded-full border-2 px-4 py-1 text-xs font-extrabold shadow-sm ${
              crateHover && !crateHover.allowed
                ? 'border-[#F43F5E] bg-[#FFF1F2]/95 text-[#BE123C]'
                : 'border-[#10B981] bg-[#ECFDF5]/95 text-[#065F46]'
            }`}
          >
            {crateHover
              ? crateHover.allowed
                ? `点击 (${crateHover.tile.x}, ${crateHover.tile.y}) 放置糖霜路障（消耗 ${snapshot.crateCost} 费用）`
                : `不可放置：${crateHover.reason}`
              : `路障放置模式 · 剩余库存 ${snapshot.crateStock} 个（Esc 取消）`}
          </div>
        )}
        {selectedCrateId && (() => {
          const crate = snapshot.crates.find((c) => c.id === selectedCrateId);
          if (!crate) return null;
          return (
            <div className="absolute top-14 left-1/2 z-30 flex -translate-x-1/2 items-center gap-3 rounded-2xl border-2 border-[#D97706] bg-[#FFFDF9]/95 px-4 py-2 text-xs font-extrabold text-[#4A3728] shadow-lg backdrop-blur-xs">
              <span>
                {crate.source === 'preset' ? '预设糖霜障碍箱' : '糖霜路障箱'} ({crate.gridX}, {crate.gridY})
              </span>
              {crate.source === 'player' && (
                <button
                  type="button"
                  onClick={() => {
                    engineRef.current?.removeCrate(crate.id);
                    soundManager.playRetreat();
                    setSelectedCrateId(null);
                    setSnapshot(engineRef.current!.getSnapshot());
                  }}
                  className="cursor-pointer rounded-xl border border-[#FB7185] bg-[#FFE4E6] px-2.5 py-1 text-[11px] font-black text-[#BE123C] hover:bg-[#FECDD3]"
                >
                  拆除回收 (+1库存)
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedCrateId(null)}
                className="cursor-pointer rounded-full p-1 text-[#8C6D56] hover:bg-[#F3E1CC]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })()}
        {selectedDeviceId && (() => {
          const dev = snapshot.devices.find((d) => d.id === selectedDeviceId && !d.consumed);
          if (!dev) return null;
          const canTrigger =
            (dev.def.type === 'candy_bomb' || dev.def.type === 'supply_station') &&
            dev.cooldownRemaining <= 0 &&
            snapshot.cost >= (dev.def.triggerCost ?? 0);
          return (
            <div className="absolute top-14 left-1/2 z-30 flex max-w-md -translate-x-1/2 items-center gap-3 rounded-2xl border-2 border-[#059669] bg-[#FFFDF9]/95 px-4 py-2 text-xs font-extrabold text-[#4A3728] shadow-lg backdrop-blur-xs">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span>{dev.def.name}</span>
                  {dev.def.type === 'gramophone' && (
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-black ${
                        dev.owner === 'friendly'
                          ? 'bg-[#E0F2FE] text-[#0369A1]'
                          : 'bg-[#FEF3C7] text-[#92400E]'
                      }`}
                    >
                      {dev.owner === 'friendly'
                        ? '已占领 · 友军'
                        : `充能 ${Math.floor(dev.charge)}%`}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[10px] font-medium text-[#6B4F3B]">
                  {dev.def.description}
                </p>
              </div>
              {(dev.def.type === 'candy_bomb' || dev.def.type === 'supply_station') && (
                <button
                  type="button"
                  disabled={!canTrigger}
                  onClick={() => {
                    if (engineRef.current?.triggerDevice(dev.id)) {
                      soundManager.playSkill();
                      if (dev.def.type === 'candy_bomb') setSelectedDeviceId(null);
                      setSnapshot(engineRef.current.getSnapshot());
                    }
                  }}
                  className="shrink-0 cursor-pointer rounded-xl border border-[#F59E0B] bg-[#FEF08A] px-2.5 py-1.5 text-[11px] font-black text-[#78350F] hover:bg-[#FDE047] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {dev.cooldownRemaining > 0
                    ? `冷却 ${dev.cooldownRemaining.toFixed(1)}s`
                    : `${dev.def.type === 'candy_bomb' ? '引爆' : '补给'} (${dev.def.triggerCost ?? 0} DP)`}
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedDeviceId(null)}
                className="shrink-0 cursor-pointer rounded-full p-1 text-[#8C6D56] hover:bg-[#F3E1CC]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })()}
        {snapshot.isPaused && snapshot.phase === 'playing' && !crateArmed && (
          <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 rounded-full border-2 border-[#FB7185] bg-[#FFF1F2]/95 px-4 py-1 text-xs font-extrabold text-[#BE123C] shadow-sm">
            已暂停 · 仍可查看干员或调整部署
          </div>
        )}

        {/* VO Subtitle Pill */}
        {voiceSubtitle && (
          <div className="pointer-events-none absolute bottom-3 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full border-2 border-[#E59856] bg-[#FFFDF9]/95 px-4 py-1.5 text-xs font-extrabold text-[#5C3D2E] shadow-lg backdrop-blur-xs">
            <span className="rounded-full bg-[#FEF08A] px-2 py-0.5 text-[10px] font-black text-[#854D0E]">
              {resolveOperatorDef(voiceSubtitle.operatorId, operatorCatalog)?.name ?? voiceSubtitle.operatorId}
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
              {(() => {
                const isEndlessStage = stage.stageKind === 'endless';
                const annihInfo = victoryRewards?.annihilation;
                const badgeText = isEndlessStage
                  ? snapshot.phase === 'victory'
                    ? '剿灭极限通关'
                    : '剿灭作战结算'
                  : snapshot.phase === 'victory'
                    ? '守店大成功'
                    : '甜品屋失守了';
                const titleText = isEndlessStage
                  ? snapshot.phase === 'victory'
                    ? '极限波次守住了！'
                    : '防线终幕 · 战果已结算'
                  : snapshot.phase === 'victory'
                    ? '甜品屋守住啦！'
                    : '差一点点喵...';
                const subtitleText = isEndlessStage
                  ? `坚持至第 ${annihInfo?.reachedWave ?? snapshot.currentWave} 波 · 真实剿灭 ${
                      annihInfo?.defeatedEnemies ?? snapshot.defeatedEnemies
                    } 敌 · 漏怪 ${annihInfo?.leakedEnemies ?? snapshot.leakedEnemies} 只（不计入赏格）`
                  : snapshot.phase === 'victory'
                    ? `剩余防线生命 ${snapshot.life}/${snapshot.maxLife} · 击退全部敌人`
                    : '重新调整一下高台与前厅侍者站位试试看吧~';
                const showRewardBox = Boolean(
                  victoryRewards && (snapshot.phase === 'victory' || isEndlessStage),
                );
                const hasRewardItems =
                  Boolean(victoryRewards) &&
                  ((victoryRewards?.gainedTokens ?? 0) > 0 ||
                    (victoryRewards?.gainedTickets ?? 0) > 0 ||
                    Object.keys(victoryRewards?.gainedMaterials ?? {}).length > 0);
                return (
                  <>
                    <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-[#FEF08A] px-3 py-1 text-xs font-extrabold text-[#92400E]">
                      <Shield className="h-3.5 w-3.5" />
                      {badgeText}
                    </div>
                    {snapshot.phase === 'victory' && !isEndlessStage && (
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
                    <h2 className="mb-1 text-2xl font-black text-[#4A3728]">{titleText}</h2>
                    <p className="mb-3 text-xs font-medium text-[#8C6D56]">{subtitleText}</p>
                    {showRewardBox && victoryRewards && (
                      <div className="mb-3 rounded-2xl border-2 border-[#E6CDB2] bg-[#FFF8EE]/90 p-3 text-left">
                        <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px] font-black text-[#9A5B25]">
                          <span>
                            {isEndlessStage
                              ? `赏格档位：${annihInfo?.reachedTierLabel ?? '未达首档赏格'}`
                              : victoryRewards.firstClear
                                ? '首次通关奖赏'
                                : '重复作战掉落'}
                          </span>
                          {isEndlessStage && annihInfo?.isNewRecord && (
                            <span className="rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[10px] text-[#15803D]">
                              新纪录 · 最佳 {annihInfo.bestKills} 杀
                            </span>
                          )}
                          {victoryRewards.unlockedOperatorId && (
                            <span className="rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[10px] text-[#15803D]">
                              新伙伴入队：{resolveOperatorDef(victoryRewards.unlockedOperatorId, operatorCatalog)?.name ?? victoryRewards.unlockedOperatorId}
                            </span>
                          )}
                        </div>
                        {hasRewardItems ? (
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-extrabold text-[#4A3728]">
                            {victoryRewards.gainedTokens > 0 && (
                              <span className="flex items-center gap-1 rounded-xl border border-[#F59E0B]/60 bg-[#FEF3C7] px-2 py-0.5 text-[#92400E]">
                                <img src={UI_MATERIAL_ICONS['progression-token']} alt="" className="h-4 w-4 object-contain" />
                                +{victoryRewards.gainedTokens} 代币
                              </span>
                            )}
                            {victoryRewards.gainedTickets > 0 && (
                              <span className="rounded-xl border border-[#38BDF8] bg-[#E0F2FE] px-2 py-0.5 text-[#0369A1]">
                                +{victoryRewards.gainedTickets} 卡池解锁券
                              </span>
                            )}
                            {Object.entries(victoryRewards.gainedMaterials).map(([matId, count]) => {
                              const mat = getMaterial(matId);
                              return (
                                <span
                                  key={matId}
                                  className="flex items-center gap-1 rounded-xl border border-[#E6CDB2] bg-[#FFFDF9] px-2 py-0.5 text-[#5C3D2E]"
                                >
                                  {UI_MATERIAL_ICONS[matId] && (
                                    <img src={UI_MATERIAL_ICONS[matId]} alt="" className="h-4 w-4 object-contain" />
                                  )}
                                  <span>{mat?.name ?? matId} ×{count}</span>
                                </span>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="text-[11px] font-semibold text-[#8C6D56]">
                            本次击杀数未达到最低赏格门槛，再调整防线多坚持几波试试看喵~
                          </div>
                        )}
                      </div>
                    )}
                  </>
                );
              })()}
              <div className="mb-4 flex justify-center">
                <img
                  src={UI_DECORS.creamDivider}
                  alt=""
                  className="h-4 w-auto object-contain opacity-85"
                  draggable={false}
                />
              </div>
              <div className="flex flex-wrap gap-2.5">
                {onExit && (
                  <button
                    type="button"
                    onClick={onExit}
                    className="dessert-chip-pill flex min-w-28 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-2xl border-2 border-[#E2C7A8] bg-[#FFF8EC] py-2.5 text-sm font-extrabold text-[#5C3D2E] shadow-xs hover:bg-[#FDEBD2]"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    返回选关
                  </button>
                )}
                {snapshot.phase === 'victory' && hasAfterScript && onWatchAfterScript && (
                  <button
                    type="button"
                    onClick={onWatchAfterScript}
                    className="dessert-btn-jelly flex min-w-28 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-2xl border-2 border-[#8B5CF6] bg-gradient-to-r from-[#EDE9FE] to-[#FBCFE8] py-2.5 text-sm font-black text-[#5B21B6] shadow-sm"
                  >
                    <Sparkles className="h-4 w-4" />
                    观看战后剧场
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleRestart}
                  className="dessert-btn-jelly flex min-w-28 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-2xl border-2 border-[#E59856] bg-[#FFF8EC] py-2.5 text-sm font-extrabold text-[#5C3D2E] shadow-xs hover:bg-[#FDEBD2]"
                >
                  <RotateCcw className="h-4 w-4" />
                  再玩一局
                </button>
                {snapshot.phase === 'victory' && onNextStage && nextStageCode && (
                  <button
                    type="button"
                    onClick={onNextStage}
                    title={nextStageName ? `前往 ${nextStageCode} · ${nextStageName}` : `继续下一关 ${nextStageCode}`}
                    className="dessert-btn-jelly dessert-btn-shine flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border-3 border-[#D97706] bg-gradient-to-r from-[#FEF08A] via-[#FDE047] to-[#F59E0B] py-3 text-sm font-black text-[#451A03] shadow-md"
                  >
                    <span>继续下一关作战 · {nextStageCode}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Enlarged Bottom Squad Dock with Half-Body Portraits & Hero DP Gauge */}
      <footer className="z-20 flex shrink-0 items-center gap-2 border-t-3 border-[#D99B66]/65 bg-gradient-to-b from-[#FFF9F0]/96 to-[#F9E8D2]/96 px-2 py-1 shadow-[0_-6px_22px_rgba(92,61,46,0.10)] sm:gap-3 sm:px-5">
        {/* Bold Hero DP / Cost Card */}
        <div className="flex h-24 w-23 shrink-0 flex-col justify-between rounded-3xl border-3 border-[#D97706]/85 bg-gradient-to-br from-[#FFFBEB] via-[#FEF3C7] to-[#FDE68A] px-2 py-2.5 shadow-[0_6px_16px_rgba(217,119,6,0.18),inset_0_1px_0_rgba(255,255,255,0.92)] sm:h-28 sm:w-36 sm:px-4 2xl:w-44">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1 text-[11px] font-black tracking-wide text-[#92400E]">
              <img
                src={UI_ICONS.dpCrystal}
                alt=""
                className="h-5 w-5 shrink-0 object-contain drop-shadow-2xs"
                draggable={false}
              />
              备餐费用
            </span>
            <span className="hidden rounded-md bg-[#F59E0B]/20 px-1.5 py-0.2 text-[10px] font-black text-[#B45309] sm:inline">
              DP
            </span>
          </div>

          <div className="flex items-baseline gap-1.5">
            <span className="tabular-nums text-4xl font-black leading-none tracking-tight text-[#78350F] drop-shadow-[0_1px_0_rgba(255,255,255,0.8)]">
              {Math.floor(snapshot.cost)}
            </span>
            <span className="text-[10px] font-extrabold text-[#B45309]">/ {snapshot.maxCost}</span>
          </div>

          <div className="space-y-1">
            <div className="h-2.5 w-full overflow-hidden rounded-full border border-[#D97706]/40 bg-[#FFFDF9]/90 shadow-inner">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#F59E0B] to-[#FBBF24] transition-all duration-100"
                style={{ width: `${costProgress}%` }}
              />
            </div>
          </div>
        </div>

        {/* Half-Body Closeup Operator Cards + Roadblock Crate Card */}
        <div className="flex min-w-0 flex-1 items-center gap-1">
          {(rosterScroll.left || rosterScroll.right) && (
            <button
              type="button"
              aria-label="向左滚动干员列表"
              disabled={!rosterScroll.left}
              onClick={() => scrollRoster(-1)}
              className="grid h-8 w-6 shrink-0 cursor-pointer place-items-center rounded-lg border border-[#D49661] bg-[#FFF8EC] text-[#92400E] hover:bg-[#FDEBD2] disabled:cursor-default disabled:opacity-35"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
            </button>
          )}
          <div ref={rosterScrollRef} className="dessert-scroll-subtle min-w-0 flex-1 overflow-x-auto overflow-y-hidden">
            <div ref={rosterCardsRef} className="flex w-max min-w-full items-center justify-center gap-2.5 px-2 pt-2 pb-1.5">
              {(snapshot.crateStock > 0 || snapshot.crates.length > 0) && (
                <button
                  type="button"
                  disabled={snapshot.crateStock <= 0 || snapshot.cost < snapshot.crateCost}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    cancelDeploy();
                    setSelectedOpId(null);
                    setSelectedCrateId(null);
                    setCrateHover(null);
                    setCrateArmed((prev) => !prev);
                  }}
                  className={`relative flex h-24 w-24 shrink-0 flex-col items-center justify-between overflow-hidden rounded-2xl border-3 p-1.5 transition select-none sm:h-28 sm:p-2 ${
                    snapshot.crateStock <= 0 || snapshot.cost < snapshot.crateCost
                      ? 'cursor-not-allowed border-[#D6C3AF] bg-[#EFE5D8] opacity-60'
                      : crateArmed
                        ? '-translate-y-1.5 cursor-pointer border-[#10B981] bg-gradient-to-b from-[#ECFDF5] to-[#D1FAE5] shadow-md'
                        : 'cursor-pointer border-[#B45309] bg-gradient-to-b from-[#FFFBEB] to-[#FDE68A] shadow-md hover:-translate-y-1'
                  }`}
                  title="放置不占部署上限的糖霜路障箱（带防堵死校验）"
                >
                  <div className="flex w-full items-center justify-between text-[10px] font-black">
                    <span className="rounded bg-[#FFFDF9]/90 px-1 text-[#78350F]">路障箱</span>
                    <span className="rounded bg-[#4A3728]/90 px-1.5 text-[#FEF08A]">
                      {snapshot.crateCost}
                    </span>
                  </div>
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl border-2 border-[#78350F] bg-[#D97706] text-base font-black text-[#FFFBEB] shadow-inner">
                    ×{snapshot.crateStock}
                  </div>
                  <div className="text-[10px] font-black text-[#78350F]">
                    {crateArmed ? '点击放置中' : '改道障碍'}
                  </div>
                </button>
              )}
              {snapshot.cards.map((card) => {
                const roleBanned =
                  stage.stageKind === 'challenge' &&
                  Boolean(stage.challengeRule?.banRoles?.includes(card.def.role));
                const limitReached =
                  card.countsTowardDeployLimit &&
                  snapshot.deploymentCount >= snapshot.deploymentLimit;
                const affordable = snapshot.cost >= card.effectiveCost;
                const onCooldown = card.redeployRemaining > 0;
                const disabled = card.isDeployed || onCooldown || !affordable || limitReached || roleBanned;
                const isArmed =
                  deployPreview &&
                  !deployPreview.lockedTile &&
                  deployPreview.operatorId === card.operatorId;
                const deployLabel =
                  card.def.deployType === 'ground'
                    ? '地面'
                    : card.def.deployType === 'all'
                      ? '双栖'
                      : '高台';

                return (
                  <div
                    key={card.operatorId}
                    onPointerDown={(e) => handleStartCardDrag(card.operatorId, e)}
                    className={`group relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl border-3 transition select-none sm:h-28 sm:w-28 ${
                      disabled
                        ? 'cursor-not-allowed border-[#D6C3AF] bg-[#EFE5D8] opacity-60 grayscale-[35%]'
                        : isArmed
                          ? '-translate-y-1.5 cursor-pointer border-[#10B981] bg-gradient-to-b from-[#ECFDF5] to-[#D1FAE5] shadow-[0_8px_18px_rgba(16,185,129,0.28)]'
                          : 'cursor-grab border-[#D49661] bg-gradient-to-b from-[#FFF8EE] via-[#FFFDF9] to-[#FDEBD2] shadow-md hover:-translate-y-1 hover:border-[#F59E0B] hover:shadow-lg active:cursor-grabbing'
                    }`}
                  >
                    {/* Upper Half-Body Standing Portrait Closeup */}
                    <div className="absolute inset-0 flex items-start justify-center overflow-hidden">
                      <OperatorPortrait
                        visual={card.def.visual}
                        name={card.def.name}
                        className="h-full w-full origin-[50%_6%] scale-[1.28] object-cover object-top transition-transform duration-300 group-hover:scale-[1.35]"
                        fallbackSize={58}
                      />
                    </div>

                    {/* Top-Left Role Emblem & Ground/High Tag */}
                    <div className="pointer-events-none absolute top-1 left-1 z-10 flex flex-col items-start gap-0.5">
                      <span className="flex items-center gap-1 rounded-md border border-[#E6CDB2]/90 bg-[#FFFDF9]/92 px-1 py-0.2 text-[9px] font-black text-[#785A43] shadow-2xs backdrop-blur-[2px]">
                        <img
                          src={getRoleBadgeIcon(card.def.role)}
                          alt={ROLE_SHORT_LABELS[card.def.role]}
                          className="h-3.5 w-3.5 shrink-0 object-contain"
                          draggable={false}
                        />
                        <span>{deployLabel}</span>
                      </span>
                    </div>

                    {/* Top-Right Prominent DP Cost Badge */}
                    <div
                      className={`pointer-events-none absolute top-1 right-1 z-10 rounded-lg border px-1.5 py-0.2 text-[11px] font-black shadow-xs ${
                        card.costDetail.tone === 'buff'
                          ? 'border-white/90 bg-[#10B981] text-white'
                          : card.costDetail.tone === 'debuff'
                            ? 'border-white/90 bg-[#F43F5E] text-white'
                            : 'border-white/85 bg-[#4A3728]/90 text-[#FEF08A]'
                      }`}
                    >
                      {card.effectiveCost}
                    </div>

                    {/* Bottom Name Overlay Strip */}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-[#3B261A]/90 via-[#3B261A]/65 to-transparent px-1.5 pt-4 pb-1 text-center">
                      <div className="truncate text-[11px] font-black text-white drop-shadow-2xs">
                        {card.def.name}
                      </div>
                    </div>

                    {(card.isDeployed || onCooldown || roleBanned) && (
                      <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#3B261A]/65 text-xs font-black text-white backdrop-blur-[1.5px]">
                        <span>
                          {roleBanned ? '突袭禁用' : card.isDeployed ? '部署中' : `${card.redeployRemaining.toFixed(1)}s`}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          {(rosterScroll.left || rosterScroll.right) && (
            <button
              type="button"
              aria-label="向右滚动干员列表"
              disabled={!rosterScroll.right}
              onClick={() => scrollRoster(1)}
              className="grid h-8 w-6 shrink-0 cursor-pointer place-items-center rounded-lg border border-[#D49661] bg-[#FFF8EC] text-[#92400E] hover:bg-[#FDEBD2] disabled:cursor-default disabled:opacity-35"
            >
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Compact Quick Control Hint */}
        <div className="hidden max-w-44 shrink-0 text-right text-[10px] font-semibold leading-relaxed text-[#8C6D56] xl:block">
          <div>点击或拖拽出战 · 右键取消</div>
          <div>
            {formatKeyCodeLabel(activeKeybindings.skill1)}/{formatKeyCodeLabel(activeKeybindings.skill2)} 技能 ·{' '}
            {formatKeyCodeLabel(activeKeybindings.retreat)} 撤退 · {formatKeyCodeLabel(activeKeybindings.toggleSpeed)}{' '}
            倍速
          </div>
        </div>
      </footer>

      <GameSettingsModal
        isOpen={showSettingsModal}
        onClose={() => setShowSettingsModal(false)}
        keybindings={activeKeybindings}
        onChangeKeybindings={handleUpdateKeybindings}
        onResetKeybindings={handleResetAllKeybindings}
        soundMuted={soundMuted}
        onToggleMute={onToggleMute ?? (() => {})}
        bgmMuted={bgmMuted}
        onToggleBgmMute={onToggleBgmMute}
        voiceLanguage={voiceLanguage}
        onToggleVoiceLanguage={onToggleVoiceLanguage}
        inBattle
        onRestartBattle={handleRestart}
        onExitBattle={onExit}
      />
    </div>
  );
}
