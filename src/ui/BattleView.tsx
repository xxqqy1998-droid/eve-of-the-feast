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
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { UI_DECORS, UI_ICONS, UI_MATERIAL_ICONS, UI_TRICKCAL_KIT, getRoleBadgeIcon } from '../assets/uiAssets';
import { playBattlefieldAudio } from '../audio/battlefieldAudio';
import { soundManager, type VoiceTriggerEvent } from '../audio/SoundManager';
import { BattleEngine } from '../core/BattleEngine';
import { canUnitCastSkill, getEnemyBlockConsume } from '../core/CombatMechanics';
import { canDeployOnTile } from '../core/gridUtils';
import { findTerrainTraitAt, TERRAIN_TRAIT_META } from '../core/TerrainAndDevices';
import type { BattleSnapshot, BattleSquadMember, DeployCardState } from '../core/types';
import type { BattleHookListener } from '../core/HookBus';
import { ENEMY_MAP } from '../data/enemies';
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
import type { Direction, GridPos, OperatorDef, StageDef, VoiceLanguage } from '../data/types';
import { getRoutePreviewFrame, prepareRoutePreview } from '../render/BattleRoutePreview';
import {
  BOARD_PAD_X,
  BOARD_PAD_Y,
  DessertBoardRenderer,
  TILE_SIZE,
  type CratePreviewState,
  type DeployPreviewState,
} from '../render/DessertBoardRenderer';
import { BattleOperatorPanel } from './BattleOperatorPanel';
import { GameSettingsModal } from './GameSettingsModal';
import { MaterialIconBadge } from './MaterialIconBadge';
import { OperatorAvatar } from './OperatorAvatar';
import { OperatorPortrait } from './OperatorPortrait';
import {
  TrickcalAwningHeader,
  TrickcalBiscuitButton,
  TrickcalJournalCard,
  TrickcalMacaronButton,
} from './TrickcalUiPrimitives';

export interface StageBattleEndOutcome {
  stageId: string;
  phase: 'victory' | 'defeat';
  stars: number;
  defeatedEnemies: number;
  leakedEnemies: number;
  currentWave: number;
  defeatedByEnemyId?: Record<string, number>;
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
  enemyDropMaterials?: Record<string, number>;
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

const HUD_STICKER_PILL_BASE =
  'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-black backdrop-blur-xs transition duration-200 hover:-translate-y-0.5 active:translate-y-0.5';
const HUD_STICKER_PILL_IDLE =
  'border-[#E5C9A8]/85 bg-[#FFFDF9]/92 text-[#4A3728] shadow-[0_3px_10px_rgba(154,109,72,0.16)] hover:bg-[#FFF8EC] hover:shadow-[0_5px_14px_rgba(154,109,72,0.22)]';
const ROSTER_SCROLL_BTN_CLASS =
  'grid h-8 w-6 shrink-0 cursor-pointer place-items-center rounded-lg border-[1.5px] border-[#D6AE88] bg-[#FFFDF9] text-[#6E4631] shadow-[0_2px_6px_rgba(166,123,91,0.16)] hover:bg-[#FDEBD2] disabled:cursor-default disabled:opacity-35';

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
  const [initialRoutes] = useState(() => prepareRoutePreview(engine.getOpeningRoutes()));
  const [showRoutePreview, setShowRoutePreview] = useState(initialRoutes.length > 0);
  const routePreviewRef = useRef(initialRoutes.length > 0 ? { routes: initialRoutes, elapsed: 0 } : null);
  const [selectedOpId, setSelectedOpId] = useState<string | null>(null);
  const [previewOperatorId, setPreviewOperatorId] = useState<string | null>(null);
  const skillPreviewRef = useRef<{ operatorId: string; skillId: string } | null>(null);
  const rosterStripRef = useRef<HTMLDivElement>(null);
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

  useEffect(() => {
    const strip = rosterStripRef.current;
    const viewport = rosterScrollRef.current;
    if (!strip || !viewport) return;

    let frame: number | undefined;
    let direction = 0;
    let lastTime = 0;
    const stop = () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = undefined;
      direction = 0;
    };
    const scrollFrame = (now: number) => {
      const elapsed = lastTime ? Math.min(now - lastTime, 32) : 16;
      lastTime = now;
      viewport.scrollLeft += direction * elapsed * 0.42;
      const end = viewport.scrollWidth - viewport.clientWidth;
      if (direction < 0 ? viewport.scrollLeft > 1 : viewport.scrollLeft < end - 1) {
        frame = requestAnimationFrame(scrollFrame);
      } else {
        stop();
      }
    };
    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || event.buttons) {
        stop();
        return;
      }
      const { left, right, width } = viewport.getBoundingClientRect();
      const edge = Math.min(width / 4, 36);
      const canScrollLeft = viewport.scrollLeft > 1;
      const canScrollRight = viewport.scrollLeft + viewport.clientWidth < viewport.scrollWidth - 1;
      const nextDirection = event.clientX < left + edge && canScrollLeft ? -1
        : event.clientX > right - edge && canScrollRight ? 1 : 0;
      if (!nextDirection) stop();
      else if (frame === undefined || direction !== nextDirection) {
        stop();
        direction = nextDirection;
        lastTime = 0;
        frame = requestAnimationFrame(scrollFrame);
      }
    };
    strip.addEventListener('pointerenter', onPointerMove);
    strip.addEventListener('pointermove', onPointerMove);
    strip.addEventListener('pointerleave', stop);
    strip.addEventListener('pointerdown', stop);
    strip.addEventListener('pointercancel', stop);
    window.addEventListener('blur', stop);
    return () => {
      stop();
      strip.removeEventListener('pointerenter', onPointerMove);
      strip.removeEventListener('pointermove', onPointerMove);
      strip.removeEventListener('pointerleave', stop);
      strip.removeEventListener('pointerdown', stop);
      strip.removeEventListener('pointercancel', stop);
      window.removeEventListener('blur', stop);
    };
  }, []);

  const scrollRoster = (direction: -1 | 1) => {
    const viewport = rosterScrollRef.current;
    viewport?.scrollBy({ left: direction * viewport.clientWidth * 0.8, behavior: 'smooth' });
  };

  const setSkillRangePreview = (operatorId: string, skillId: string, showing: boolean) => {
    if (showing) {
      skillPreviewRef.current = { operatorId, skillId };
    } else if (skillPreviewRef.current?.operatorId === operatorId && skillPreviewRef.current.skillId === skillId) {
      skillPreviewRef.current = null;
    }
  };
  const previewSkillOnHover = (operatorId: string, skillId: string) => ({
    onPointerEnter: (event: React.PointerEvent) => {
      if (event.pointerType === 'mouse' || event.pointerType === 'pen') {
        setSkillRangePreview(operatorId, skillId, true);
      }
    },
    onPointerLeave: () => setSkillRangePreview(operatorId, skillId, false),
  });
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
  const [selectedTerrainTile, setSelectedTerrainTile] = useState<GridPos | null>(null);

  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const deployPreviewRef = useRef<DeployPreviewState | null>(null);
  const selectedOpIdRef = useRef<string | null>(null);
  const showEnemyRangesRef = useRef<boolean>(false);
  const cratePreviewRef = useRef<CratePreviewState | null>(null);
  const selectedCrateIdRef = useRef<string | null>(null);
  const selectedDeviceIdRef = useRef<string | null>(null);
  const selectedTerrainTileRef = useRef<GridPos | null>(null);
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
    selectedTerrainTileRef.current = selectedTerrainTile;
  }, [selectedTerrainTile]);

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
        setPreviewOperatorId(null);
        setSelectedTerrainTile(null);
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
    let uiAcc = 0;

    void renderer.mount(container).then(() => {
      if (cancelled) return;
      let lastTime = performance.now();

      const loop = (now: number) => {
        if (cancelled) return;
        const dt = (now - lastTime) / 1000;
        lastTime = now;

        const engine = engineRef.current!;
        const preview = routePreviewRef.current;
        const routeFrame = preview ? getRoutePreviewFrame(preview.routes, preview.elapsed) : null;
        if (!routeFrame) {
          if (preview) {
            routePreviewRef.current = null;
            setShowRoutePreview(false);
          }
          engine.step(dt);
        }
        const events = engine.consumeEvents();
        const snap = engine.getSnapshot();
        if (preview && routeFrame && !snap.isPaused && !showSettingsModalRef.current) {
          preview.elapsed += Math.min(dt, 0.05);
        }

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

        playBattlefieldAudio(soundManager, events, snap.enemies);
        renderer.update(
          dt,
          snap,
          events,
          selectedOpIdRef.current,
          deployPreviewRef.current,
          {
            showEnemyRanges: showEnemyRangesRef.current,
            cratePreview: cratePreviewRef.current,
            selectedCrateId: selectedCrateIdRef.current,
            selectedDeviceId: selectedDeviceIdRef.current,
            selectedTerrainTile: selectedTerrainTileRef.current,
            previewSkillId: skillPreviewRef.current?.operatorId === selectedOpIdRef.current
              ? skillPreviewRef.current?.skillId : undefined,
            routePreview: routeFrame,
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
      soundManager.stopActiveVoice();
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
            setPreviewOperatorId(null);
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

    const handlePointerCancel = () => {
      setIsDraggingDirection(false);
      setDraggingCardId(null);
      setPointerPos(null);
      setDeployPreview(null);
    };
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
    };
  }, [draggingCardId, isDraggingDirection, operatorCatalog]);

  const selectedOperator = useMemo(
    () => snapshot.operators.find((op) => op.instanceId === selectedOpId) ?? null,
    [snapshot.operators, selectedOpId],
  );

  const inspectedCard = snapshot.cards.find((card) =>
    card.operatorId === (selectedOperator?.def.id ?? previewOperatorId),
  );
  const drawerOnLeft = (selectedOperator?.gridX ?? 0) >= stage.cols / 2;
  const operatorTerrain = selectedOperator
    ? findTerrainTraitAt(stage.terrainTraits, selectedOperator.gridX, selectedOperator.gridY)
    : null;
  const inspectedTerrain = selectedTerrainTile
    ? findTerrainTraitAt(stage.terrainTraits, selectedTerrainTile.x, selectedTerrainTile.y)
    : null;
  const blockedCount = selectedOperator?.blockedEnemyIds.reduce((sum, id) => {
    const enemy = snapshot.enemies.find((candidate) => candidate.instanceId === id);
    return sum + (enemy ? getEnemyBlockConsume(enemy.def) : 1);
  }, 0) ?? 0;

  const getDeploymentBlockReason = (card: DeployCardState) => {
    if (card.isDeployed) return '已部署';
    if (stage.stageKind === 'challenge' && stage.challengeRule?.banRoles?.includes(card.def.role)) return '突袭禁用';
    if (card.redeployRemaining > 0) return `再部署 ${card.redeployRemaining.toFixed(1)}s`;
    if (card.countsTowardDeployLimit && snapshot.deploymentCount >= snapshot.deploymentLimit) return '部署名额已满';
    if (snapshot.cost < card.effectiveCost) return '费用不足';
    return null;
  };

  const handleSelectCard = (card: DeployCardState, e?: React.PointerEvent<HTMLButtonElement>) => {
    if (e && e.button !== 0) return;
    e?.preventDefault();
    const operatorId = card.operatorId;
    const deployed = snapshot.operators.find((op) => op.def.id === operatorId);
    setSelectedOpId(deployed?.instanceId ?? null);
    setSelectedCrateId(null);
    setSelectedDeviceId(null);
    setSelectedTerrainTile(null);
    setCrateArmed(false);
    setCrateHover(null);

    // Clicking the inspected card again clears the placement preview.
    if (deployPreview && !deployPreview.lockedTile && deployPreview.operatorId === operatorId) {
      if (!previewOperatorId) {
        setPreviewOperatorId(operatorId);
        return;
      }
      cancelDeploy();
      setPreviewOperatorId(null);
      return;
    }
    cancelDeploy();
    setPreviewOperatorId(deployed ? null : operatorId);
    if (getDeploymentBlockReason(card) || snapshot.phase !== 'playing') {
      return;
    }

    if (e) {
      dragStartRef.current = { x: e.clientX, y: e.clientY };
      setDraggingCardId(operatorId);
      setPointerPos({ x: e.clientX, y: e.clientY });
    }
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
      setPreviewOperatorId(null);
      setSelectedTerrainTile(null);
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
        return;
      }
      setDeployPreview(null);
    }

    setPreviewOperatorId(null);
    setSelectedTerrainTile(findTerrainTraitAt(stage.terrainTraits, gridPos.x, gridPos.y) ? gridPos : null);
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
    setPreviewOperatorId(null);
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
    const engine = engineRef.current;
    engine.reset();
    rendererRef.current?.resetBattlefieldActors();
    soundManager.stopActiveVoice();
    setVoiceSubtitle(null);
    routePreviewRef.current = initialRoutes.length > 0 ? { routes: initialRoutes, elapsed: 0 } : null;
    setShowRoutePreview(initialRoutes.length > 0);
    setSelectedOpId(null);
    setPreviewOperatorId(null);
    setSelectedTerrainTile(null);
    setSelectedCrateId(null);
    setSelectedDeviceId(null);
    setCrateArmed(false);
    setCrateHover(null);
    cancelDeploy();
    setSnapshot(engine.getSnapshot());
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
      if (victorySpeaker?.voiceLines?.victory && !soundManager.isEnemyVoicePlaying()) {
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
        defeatedByEnemyId: snapshot.defeatedByEnemyId,
      });
    }
  }, [
    snapshot.phase,
    snapshot.life,
    snapshot.maxLife,
    snapshot.defeatedEnemies,
    snapshot.defeatedByEnemyId,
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
        else if (crateArmed) {
          setCrateArmed(false);
          setCrateHover(null);
        }
        setSelectedOpId(null);
        setPreviewOperatorId(null);
        setSelectedCrateId(null);
        setSelectedDeviceId(null);
        setSelectedTerrainTile(null);
      }}
    >
      {/* Trickcal 2.0 Bakery Awning Top HUD */}
      <TrickcalAwningHeader
        compact
        showCornerBows={false}
        showStar={false}
        className="pt-2 pb-1.5"
        left={
          <>
            {onExit && (
              <TrickcalBiscuitButton
                tone="cream"
                size="xs"
                pill
                onClick={(e) => {
                  e.currentTarget.blur();
                  onExit();
                }}
                title="撤出并回到关卡选择"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                撤退返回
              </TrickcalBiscuitButton>
            )}
            <span className="rounded-full border-[1.5px] border-[#C99B6B] bg-gradient-to-b from-[#FEF08A] to-[#F9B872] px-3 py-0.5 text-xs font-black tracking-wide text-[#4A2A1B] shadow-[0_2px_6px_rgba(166,123,91,0.18)]">
              {stage.code}
            </span>
            {stage.stageKind === 'challenge' && (
              <span className="rounded-full border-[1.5px] border-[#E59EB0] bg-[#FFE4E6] px-2 py-0.5 text-[10px] font-black text-[#BE123C] shadow-[0_2px_6px_rgba(190,18,60,0.12)]">
                突袭
              </span>
            )}
            <div className="min-w-0">
              <h1 className="truncate text-base font-black leading-tight text-[#4A2A1B]">{stage.name}</h1>
              <p className="truncate text-[11px] font-semibold text-[#7B523F]">{stage.subtitle}</p>
            </div>
          </>
        }
        center={
          <div className="trickcal-hud-plaque relative mt-1 flex items-center divide-x divide-[#DFC09C]">
            <img
              src={UI_TRICKCAL_KIT.hudCrownBow}
              alt=""
              aria-hidden="true"
              draggable={false}
              className="pointer-events-none absolute -top-3 left-1/2 z-20 h-5 w-auto -translate-x-1/2 select-none drop-shadow-2xs"
            />
            <div
              className={`flex items-center gap-2 rounded-l-full px-3.5 py-1 transition ${
                leakFlash ? 'bg-[#FFE4E6] ring-2 ring-[#FB7185]/60' : ''
              }`}
            >
              <img
                src={UI_ICONS.hudLifeCrest}
                alt="防线生命"
                className="h-7 w-7 shrink-0 object-contain drop-shadow-2xs"
                draggable={false}
              />
              <span className="text-xs font-bold text-[#7B523F]">防线</span>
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
                  <span className="text-xs font-bold text-[#7B523F]">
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
                  <span className="text-xs font-bold text-[#7B523F]">敌方波次</span>
                  <span className="tabular-nums text-sm font-black text-[#78350F]">
                    {snapshot.defeatedOrLeakedEnemies} / {snapshot.totalEnemies}
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2 rounded-r-full px-3.5 py-1">
              <img
                src={UI_ICONS.hudDeployCrest}
                alt="可部署人数"
                className="h-7 w-7 shrink-0 object-contain drop-shadow-2xs"
                draggable={false}
              />
              <span className="text-xs font-bold text-[#7B523F]">可部署</span>
              <span
                className={`tabular-nums text-sm font-black ${
                  snapshot.deploymentCount >= snapshot.deploymentLimit
                    ? 'text-[#BE123C]'
                    : 'text-[#4A2A1B]'
                }`}
              >
                {snapshot.deploymentLimit - snapshot.deploymentCount} / {snapshot.deploymentLimit}
              </span>
            </div>
          </div>
        }
        right={
          <>
            {onToggleMute && (
              <TrickcalMacaronButton
                tone="cream"
                size="sm"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMute();
                }}
                aria-label={soundMuted ? '开启音效' : '静音音效'}
                title={soundMuted ? '开启音效' : '静音音效'}
                className={soundMuted ? 'opacity-80' : ''}
              >
                <img
                  src={UI_ICONS.sfx}
                  alt=""
                  aria-hidden="true"
                  className={`h-4.5 w-4.5 object-contain transition ${
                    soundMuted ? 'opacity-45 grayscale' : ''
                  }`}
                  draggable={false}
                />
              </TrickcalMacaronButton>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                setShowDebugPanel((prev) => !prev);
              }}
              title="展开或收起沙盒调试工具条"
              className={`${HUD_STICKER_PILL_BASE} ${
                showDebugPanel
                  ? 'border-[#C4B5FD] bg-gradient-to-b from-[#F5F3FF] to-[#EDE9FE] text-[#5B21B6] shadow-[0_4px_12px_rgba(139,92,246,0.22)] ring-2 ring-[#DDD6FE]/85'
                  : HUD_STICKER_PILL_IDLE
              }`}
            >
              <img
                src={UI_ICONS.hudDebugCrest}
                alt=""
                className="h-4.5 w-4.5 shrink-0 object-contain drop-shadow-2xs"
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
              title={`切换倍速 (${formatKeyCodeLabel(activeKeybindings.toggleSpeed)})`}
              className={`${HUD_STICKER_PILL_BASE} ${
                snapshot.timeScale === 2
                  ? 'border-[#FCD34D] bg-gradient-to-b from-[#FEF9C3] to-[#FDE68A] text-[#78350F] shadow-[0_4px_12px_rgba(245,158,11,0.24)] ring-2 ring-[#FEF08A]/85'
                  : HUD_STICKER_PILL_IDLE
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
              {snapshot.timeScale}x ({formatKeyCodeLabel(activeKeybindings.toggleSpeed)})
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                handleTogglePause();
              }}
              title={`快捷暂停 / 继续 (${formatKeyCodeLabel(activeKeybindings.togglePause)})`}
              className={`${HUD_STICKER_PILL_BASE} ${
                snapshot.isPaused
                  ? 'border-[#FDA4AF] bg-gradient-to-b from-[#FFF1F2] to-[#FECDD3] text-[#9F1239] shadow-[0_4px_12px_rgba(244,63,94,0.22)] ring-2 ring-[#FECDD3]/85'
                  : HUD_STICKER_PILL_IDLE
              }`}
            >
              {snapshot.isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              {snapshot.isPaused
                ? `继续 (${formatKeyCodeLabel(activeKeybindings.togglePause)})`
                : `暂停 (${formatKeyCodeLabel(activeKeybindings.togglePause)})`}
            </button>

            <TrickcalMacaronButton
              tone="cream"
              size="sm"
              onClick={(e) => {
                e.currentTarget.blur();
                handleRestart();
              }}
              aria-label="重开"
              title="重置本关"
            >
              <RotateCcw className="h-4 w-4" />
            </TrickcalMacaronButton>

            <TrickcalMacaronButton
              tone="honey"
              size="sm"
              onClick={(e) => {
                e.currentTarget.blur();
                soundManager.playUiClick();
                setShowSettingsModal(true);
              }}
              aria-label="菜单"
              title="打开游戏菜单与自定义快捷键"
            >
              <Settings className="h-4 w-4" />
            </TrickcalMacaronButton>
          </>
        }
      />

      {/* Main Board Stage (Maximized to fill viewport cleanly) */}
      <main
        ref={boardMainRef}
        className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-2"
      >
        {showRoutePreview && (
          <button
            type="button"
            onClick={() => {
              routePreviewRef.current = null;
              setShowRoutePreview(false);
            }}
            className="absolute top-3 left-1/2 z-40 inline-flex -translate-x-1/2 cursor-pointer items-center gap-1.5 rounded-full border border-[#E6CDB2] bg-[#FFFDF9]/95 px-3 py-1.5 text-xs font-black text-[#785A43] shadow-md hover:bg-[#FEF3C7]"
          >
            <SkipForward className="size-3.5" aria-hidden="true" /> 跳过路线预演
          </button>
        )}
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
                  const canCast = canUnitCastSkill(selectedOperator.buffs);
                  const canManualClick = !isAutoSkill && ready && !manualSkillActive && canCast;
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
                          : ready && !canCast
                            ? `${skill.def.name} 已充能 · 受控期间无法发动`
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
        {inspectedCard && !draggingCardId && !deployPreview?.lockedTile && (
          <BattleOperatorPanel
            key={selectedOperator?.instanceId ?? inspectedCard.operatorId}
            card={inspectedCard}
            member={squadMembers?.find((member) => member.operatorId === inspectedCard.operatorId)}
            deployed={selectedOperator ?? undefined}
            blockedCount={blockedCount}
            drawerOnLeft={drawerOnLeft}
            deploymentStatus={getDeploymentBlockReason(inspectedCard)}
            terrain={operatorTerrain ? TERRAIN_TRAIT_META[operatorTerrain] : undefined}
            keybindings={activeKeybindings}
            onClose={() => {
              setPreviewOperatorId(null);
              setSelectedOpId(null);
            }}
            onRetreat={() => { if (selectedOperator) handleRetreat(selectedOperator.instanceId); }}
            onInspectTerrain={() => {
              if (selectedOperator) setSelectedTerrainTile({ x: selectedOperator.gridX, y: selectedOperator.gridY });
            }}
            onPreviewSkill={(skillId, showing) => {
              if (selectedOperator) setSkillRangePreview(selectedOperator.instanceId, skillId, showing);
            }}
          />
        )}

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
            (dev.def.type === 'candy_bomb' ||
              dev.def.type === 'supply_station' ||
              dev.def.type === 'geothermal_valve') &&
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
              {(dev.def.type === 'candy_bomb' ||
                dev.def.type === 'supply_station' ||
                dev.def.type === 'geothermal_valve') && (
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
                    : `${dev.def.type === 'candy_bomb' ? '引爆' : dev.def.type === 'geothermal_valve' ? '泄压' : '补给'} (${dev.def.triggerCost ?? 0} DP)`}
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
        {inspectedTerrain && snapshot.phase === 'playing' && (
          <div
            role="dialog"
            aria-labelledby="battle-terrain-title"
            className={`absolute z-36 w-72 max-w-[calc(100%_-_1.5rem)] rounded-2xl border-2 p-3 shadow-lg ${
              TERRAIN_TRAIT_META[inspectedTerrain].uiBadgeClass
            } ${selectedOperator
              ? `top-3 sm:max-w-[43%] ${drawerOnLeft ? 'right-3' : 'left-3'}`
              : `left-1/2 -translate-x-1/2 ${selectedCrateId || selectedDeviceId ? 'bottom-3' : 'top-14'}`
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <h2 id="battle-terrain-title" className="text-sm font-black">
                {TERRAIN_TRAIT_META[inspectedTerrain].label}
              </h2>
              <button
                type="button"
                aria-label="关闭地块详情"
                onClick={() => setSelectedTerrainTile(null)}
                className="-mt-1 -mr-1 cursor-pointer rounded-full p-1 hover:bg-white/60"
              >
                <X className="size-4" />
              </button>
            </div>
            <p className="mt-1 text-xs font-semibold leading-relaxed">
              {TERRAIN_TRAIT_META[inspectedTerrain].description}
            </p>
          </div>
        )}
        {snapshot.isPaused && snapshot.phase === 'playing' && !crateArmed && (
          <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 rounded-full border-2 border-[#FB7185] bg-[#FFF1F2]/95 px-4 py-1 text-xs font-extrabold text-[#BE123C] shadow-sm">
            已暂停 · 仍可查看干员或调整部署
          </div>
        )}

        {/* VO Subtitle Pill */}
        {voiceSubtitle && (
          <div className="pointer-events-none absolute bottom-3 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full border-2 border-[#E59856] bg-[#FFFDF9]/95 px-4 py-1.5 text-xs font-extrabold text-[#5C3D2E] shadow-lg backdrop-blur-xs">
            <span className="rounded-full bg-[#FEF08A] px-2 py-0.5 text-[10px] font-black text-[#854D0E]">
              {(voiceSubtitle.slot === 'enemy' ? ENEMY_MAP[voiceSubtitle.operatorId]?.name
                : resolveOperatorDef(voiceSubtitle.operatorId, operatorCatalog)?.name) ?? voiceSubtitle.operatorId}
            </span>
            <span>“{voiceSubtitle.text}”</span>
          </div>
        )}

        {/* Dragging Ghost Badge following cursor (hidden once board tile rig preview takes over) */}
        {draggingOpDef && pointerPos && !isHoveringDeployableTile && (
          <div
            className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#C69C78] bg-[#FFF8EC]/90 p-1.5 shadow-xl"
            style={{ left: pointerPos.x, top: pointerPos.y }}
          >
            <OperatorAvatar visual={draggingOpDef.visual} name={draggingOpDef.name} size={48} />
          </div>
        )}

        {/* Victory / Defeat Modal */}
        {snapshot.phase !== 'playing' && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#4A3728]/40 backdrop-blur-xs">
            <TrickcalJournalCard washi="both" berryCorner className="animate-dessert-pop w-96 p-6 text-center">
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
                    <h2 className="mb-1 text-2xl font-black text-[#4A2A1B]">{titleText}</h2>
                    <p className="mb-3 text-xs font-medium text-[#7B523F]">{subtitleText}</p>
                    {showRewardBox && victoryRewards && (
                      <div className="mb-3 rounded-2xl border border-dashed border-[#D6B084] bg-[#FFF8EE]/85 p-3 text-left">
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
                              const dropCount = victoryRewards.enemyDropMaterials?.[matId] ?? 0;
                              return (
                                <span
                                  key={matId}
                                  className="flex items-center gap-1 rounded-xl border border-[#E6CDB2] bg-[#FFFDF9] px-2 py-0.5 text-[#5C3D2E]"
                                >
                                  <MaterialIconBadge materialId={matId} sizeClass="h-4 w-4" alt={mat?.name ?? matId} />
                                  <span>{mat?.name ?? matId} ×{count}</span>
                                  {dropCount > 0 && (
                                    <span className="rounded bg-[#FEF3C7] px-1 text-[9px] font-black text-[#9A5B25]">
                                      讨伐{dropCount}
                                    </span>
                                  )}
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
                  <TrickcalBiscuitButton
                    tone="cream"
                    size="md"
                    pill
                    onClick={onExit}
                    className="min-w-28 flex-1"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    返回选关
                  </TrickcalBiscuitButton>
                )}
                {snapshot.phase === 'victory' && hasAfterScript && onWatchAfterScript && (
                  <TrickcalBiscuitButton
                    tone="lavender"
                    size="md"
                    pill
                    onClick={onWatchAfterScript}
                    className="min-w-28 flex-1"
                  >
                    <Sparkles className="h-4 w-4" />
                    观看战后剧场
                  </TrickcalBiscuitButton>
                )}
                <TrickcalBiscuitButton
                  tone="cream"
                  size="md"
                  pill
                  onClick={handleRestart}
                  className="min-w-28 flex-1"
                >
                  <RotateCcw className="h-4 w-4" />
                  再玩一局
                </TrickcalBiscuitButton>
                {snapshot.phase === 'victory' && onNextStage && nextStageCode && (
                  <TrickcalBiscuitButton
                    tone="caramel"
                    size="md"
                    pill
                    shine
                    onClick={onNextStage}
                    title={nextStageName ? `前往 ${nextStageCode} · ${nextStageName}` : `继续下一关 ${nextStageCode}`}
                    className="w-full py-2.5"
                  >
                    <span>继续下一关作战 · {nextStageCode}</span>
                    <ArrowRight className="h-4 w-4" />
                  </TrickcalBiscuitButton>
                )}
              </div>
            </TrickcalJournalCard>
          </div>
        )}
      </main>

      {/* Enlarged Bottom Squad Dock with Half-Body Portraits & Frameless Lace-Plate DP Tray */}
      <footer className="z-20 flex shrink-0 items-center gap-2 border-t-2 border-[#DCB996] bg-gradient-to-b from-[#FFF9F0]/97 to-[#F9E8D2]/97 px-2 py-1 shadow-[0_-6px_22px_rgba(166,123,91,0.12)] sm:gap-3 sm:px-5">
        {/* Frameless Lace Doily Pudding Tray DP / Cost Vignette */}
        <div className="relative flex h-24 w-36 shrink-0 items-center justify-end pr-4 sm:h-28 sm:w-58 sm:pr-6 2xl:w-62">
          <img
            src={UI_TRICKCAL_KIT.dpLacePlate}
            alt=""
            aria-hidden="true"
            draggable={false}
            className="pointer-events-none absolute inset-x-0 bottom-1 z-0 mx-auto h-20 w-full object-fill opacity-95 select-none sm:h-25"
          />
          <img
            src={UI_TRICKCAL_KIT.dpPuddingCup}
            alt=""
            aria-hidden="true"
            draggable={false}
            className="pointer-events-none relative z-10 -mr-1 hidden h-15 w-auto shrink-0 select-none drop-shadow-sm sm:ml-2.5 sm:block sm:h-18"
          />
          <div className="relative z-10 flex flex-1 flex-col justify-center gap-0.5 pt-1.5 pb-1 pl-1">
            <div className="flex items-center justify-between gap-1">
              <span className="flex items-center gap-1 text-[10px] font-black tracking-wide text-[#7B523F] [text-shadow:0_1px_0_rgba(255,255,255,0.9)] sm:text-[10.5px]">
                <img
                  src={UI_ICONS.dpCrystal}
                  alt=""
                  className="h-4 w-4 shrink-0 object-contain drop-shadow-2xs sm:hidden"
                  draggable={false}
                />
                备餐费用
              </span>
              <span className="hidden rounded-md bg-[#F59E0B]/20 px-1.5 py-0.2 text-[9.5px] font-black text-[#92400E] sm:inline">
                DP
              </span>
            </div>

            <div className="flex items-baseline gap-1">
              <span className="tabular-nums text-3xl font-black leading-none tracking-tight text-[#4A2A1B] [text-shadow:0_1px_0_rgba(255,255,255,0.9)] sm:text-[32px]">
                {Math.floor(snapshot.cost)}
              </span>
              <span className="text-[10px] font-extrabold text-[#92400E] [text-shadow:0_1px_0_rgba(255,255,255,0.9)]">
                / {snapshot.maxCost}
              </span>
            </div>

            <div className="h-1.5 w-[92%] overflow-hidden rounded-full bg-[#EFE0C8]/90">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#F59E0B] to-[#FBBF24] transition-all duration-100"
                style={{ width: `${costProgress}%` }}
              />
            </div>
          </div>
        </div>

        {/* Half-Body Closeup Operator Cards + Roadblock Crate Card */}
        <div ref={rosterStripRef} className="flex min-w-0 flex-1 items-center gap-1">
          {(rosterScroll.left || rosterScroll.right) && (
            <button
              type="button"
              aria-label="向左滚动干员列表"
              disabled={!rosterScroll.left}
              onClick={() => scrollRoster(-1)}
              className={ROSTER_SCROLL_BTN_CLASS}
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
                    setPreviewOperatorId(null);
                    setSelectedCrateId(null);
                    setSelectedDeviceId(null);
                    setSelectedTerrainTile(null);
                    setCrateHover(null);
                    setCrateArmed((prev) => !prev);
                  }}
                  className={`trickcal-polaroid-card relative flex h-24 w-24 shrink-0 flex-col items-center justify-between overflow-hidden rounded-2xl p-1.5 select-none sm:h-28 sm:p-2 ${
                    snapshot.crateStock <= 0 || snapshot.cost < snapshot.crateCost
                      ? 'cursor-not-allowed bg-[#EFE5D8] opacity-60'
                      : crateArmed
                        ? '-translate-y-1.5 cursor-pointer bg-[#ECFDF5] ring-2! ring-[#10B981] shadow-[0_6px_14px_rgba(16,185,129,0.28)]'
                        : 'cursor-pointer bg-gradient-to-b from-[#FFFBEB] to-[#FDE68A] hover:-translate-y-1'
                  }`}
                  title="放置不占部署上限的糖霜路障箱（带防堵死校验）"
                >
                  <div className="flex w-full items-center justify-between text-[10px] font-black">
                    <span className="rounded border border-[#E2C7A8]/80 bg-[#FFFDF9]/94 px-1 text-[#78350F]">路障箱</span>
                    <span className="rounded-md border border-white/95 bg-[#6E4631]/92 px-1.5 text-[#FEF08A] shadow-2xs">
                      {snapshot.crateCost}
                    </span>
                  </div>
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl border-[1.5px] border-[#C98A4B] bg-gradient-to-b from-[#F59E0B] to-[#D97706] text-base font-black text-[#FFFBEB] shadow-inner">
                    ×{snapshot.crateStock}
                  </div>
                  <div className="text-[10px] font-black text-[#78350F]">
                    {crateArmed ? '点击放置中' : '改道障碍'}
                  </div>
                </button>
              )}
              {snapshot.cards.map((card) => {
                const blockReason = getDeploymentBlockReason(card);
                const isInspected = inspectedCard?.operatorId === card.operatorId;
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
                  <button
                    key={card.operatorId}
                    type="button"
                    aria-label={card.def.name}
                    aria-pressed={isInspected}
                    onPointerDown={(e) => handleSelectCard(card, e)}
                    onClick={(e) => { if (e.detail === 0) handleSelectCard(card); }}
                    className={`trickcal-polaroid-card group relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl select-none sm:h-28 sm:w-28 ${
                      isArmed
                        ? '-translate-y-1.5 cursor-pointer bg-[#ECFDF5] ring-2! ring-[#10B981] shadow-[0_8px_18px_rgba(16,185,129,0.28)]'
                        : isInspected
                          ? '-translate-y-1 cursor-pointer bg-[#FFF8EE] ring-2! ring-[#F59E0B] shadow-[0_6px_14px_rgba(245,158,11,0.24)]'
                          : blockReason
                            ? 'cursor-pointer bg-[#EFE5D8] opacity-70 grayscale-[35%]'
                            : 'cursor-grab bg-gradient-to-b from-[#FFF8EE] via-[#FFFDF9] to-[#FDEBD2] hover:-translate-y-1 active:cursor-grabbing'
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
                      <span className="flex items-center gap-1 rounded-md border border-[#E2C7A8]/80 bg-[#FFFDF9]/94 px-1 py-0.2 text-[9px] font-black text-[#4A3728] shadow-2xs backdrop-blur-[2px]">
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
                      className={`pointer-events-none absolute top-1 right-1 z-10 rounded-lg border border-white/95 px-1.5 py-0.2 text-[11px] font-black shadow-xs ${
                        card.effectiveCost > card.staticStats.cost.final
                          ? 'bg-[#F43F5E] text-white'
                          : card.costDetail.tone === 'buff'
                          ? 'bg-[#10B981] text-white'
                          : card.costDetail.tone === 'debuff'
                            ? 'bg-[#F43F5E] text-white'
                            : 'bg-[#6E4631]/92 text-[#FEF08A]'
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

                    {blockReason && (
                      <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#3B261A]/65 text-xs font-black text-white backdrop-blur-[1.5px]">
                        <span>
                          {blockReason}
                        </span>
                      </div>
                    )}
                  </button>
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
              className={ROSTER_SCROLL_BTN_CLASS}
            >
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Compact Quick Control Hint */}
        <div className="hidden max-w-44 shrink-0 text-right text-[10px] font-semibold leading-relaxed text-[#8C6D56] xl:block">
          <div>点击查看 · 点击地块或拖拽出战</div>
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
