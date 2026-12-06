import { type ChangeEvent, type MouseEvent, type PointerEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  Flame,
  FolderOpen,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Trash2,
  Undo2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { soundManager } from '../audio/SoundManager';
import { TERRAIN_TRAIT_META } from '../core/TerrainAndDevices';
import { ENEMIES } from '../data/enemies';
import type { GameSaveData } from '../data/saveStore';
import {
  applyChallengeModifier,
  createEmptyStageTemplate,
  exportStageJson,
  importStageJson,
  normalizeStageWaypointWaits,
  validateStageDef,
} from '../data/stageEditor';
import {
  commitWorkbenchChange,
  commitWorkbenchStroke,
  createDefaultWorkbenchDevice,
  createInitialStageWorkbenchSession,
  getRouteControlPoints,
  previewWorkbenchStroke,
  reconcileStageWaypointWaits,
  redoWorkbenchHistory,
  resetWorkbenchHistory,
  resizeStageDraft,
  resolveValidationIssueTarget,
  resolveWorkbenchRoutePreview,
  snapRouteToSpawnAndGoal,
  syncGroundRouteWaypoints,
  undoWorkbenchHistory,
  updateRouteControlPoints,
  WORKBENCH_DEVICE_DEFAULTS,
  WORKBENCH_ROUTE_COLORS,
  type StageWorkbenchBrushMode,
  type StageWorkbenchInspectorTab,
  type StageWorkbenchSession,
  type WorkbenchIssueTarget,
} from '../data/stageWorkbenchHelpers';
import type {
  BattlefieldDeviceType,
  StageDef,
  StageValidationIssue,
  TerrainTraitType,
  TileType,
} from '../data/types';
import {
  BasicInspectorSection,
  ChallengeInspectorSection,
  RouteEditorSection,
  WaveTimelineSection,
} from './StageWorkbenchInspectorSections';
import groundArt from '../assets/maps/eve/ground.webp?no-inline';
import highArt from '../assets/maps/eve/high.webp?no-inline';
import wallArt from '../assets/maps/eve/wall.webp?no-inline';
import spawnArt from '../assets/maps/eve/spawn.webp?no-inline';
import goalArt from '../assets/maps/eve/goal.webp?no-inline';
import pitArt from '../assets/maps/eve/pit.webp?no-inline';
import noDeployGroundArt from '../assets/maps/eve/no_deploy_ground.webp?no-inline';
import atkIcingArt from '../assets/maps/traits/atk_icing/atk_icing.webp?no-inline';
import healCreamArt from '../assets/maps/traits/heal_cream/heal_cream.webp?no-inline';
import burnCaramelArt from '../assets/maps/traits/burn_caramel/burn_caramel.webp?no-inline';
import hasteBeltArt from '../assets/maps/traits/haste_belt/haste_belt.webp?no-inline';
import aaRuneArt from '../assets/maps/traits/aa_rune/aa_rune.webp?no-inline';
import tauntUpArt from '../assets/maps/traits/taunt_up/taunt_up.webp?no-inline';
import tauntDownArt from '../assets/maps/traits/taunt_down/taunt_down.webp?no-inline';
import boilingOilArt from '../assets/maps/traits/boiling_oil/boiling_oil.webp?no-inline';

export interface StageWorkbenchViewProps {
  saveData: GameSaveData;
  session?: StageWorkbenchSession | null;
  onSessionChange?: (session: StageWorkbenchSession) => void;
  onSaveCustomStage: (stage: StageDef) => void;
  onDeleteCustomStage: (stageId: string) => void;
  onPlaytestStage: (stage: StageDef) => void;
  onBack: () => void;
}

const KNOWN_ENEMY_IDS = new Set(ENEMIES.map(({ id }) => id));

const TILE_ART: Record<TileType, string> = {
  ground: groundArt,
  high: highArt,
  wall: wallArt,
  spawn: spawnArt,
  goal: goalArt,
  pit: pitArt,
  no_deploy_ground: noDeployGroundArt,
};

const TRAIT_ART: Record<TerrainTraitType, string> = {
  atk_icing: atkIcingArt,
  heal_cream: healCreamArt,
  burn_caramel: burnCaramelArt,
  haste_belt: hasteBeltArt,
  aa_rune: aaRuneArt,
  taunt_up: tauntUpArt,
  taunt_down: tauntDownArt,
  boiling_oil: boilingOilArt,
};

interface WorkbenchDevicePart {
  asset: string;
  pivot: [number, number];
  pivotUV: [number, number];
  fittedSize: [number, number];
  drawOrder: number;
  planarScaleY: number | null;
}

interface WorkbenchDeviceArtDef {
  canvas: [number, number];
  floorAnchor: [number, number];
  shadow: string;
  parts: WorkbenchDevicePart[];
}

const DEVICE_ART_DEFS = import.meta.glob<WorkbenchDeviceArtDef>(
  '../assets/maps/devices/*/device.json',
  { eager: true, import: 'default' },
);
const DEVICE_ART_IMAGES = import.meta.glob<{ default: string }>(
  ['../assets/maps/devices/*/shadow.png', '../assets/maps/devices/*/parts/*.png'],
  { eager: true, query: '?no-inline' },
);

function WorkbenchDeviceArt({ type, scale = 0.35 }: { type: BattlefieldDeviceType; scale?: number }) {
  const prefix = `../assets/maps/devices/${type}/`;
  const def = DEVICE_ART_DEFS[`${prefix}device.json`];
  if (!def) return null;
  const imageUrl = (asset: string) => DEVICE_ART_IMAGES[`${prefix}${asset}`]?.default;
  return (
    <span
      aria-hidden="true"
      data-workbench-device-art={type}
      className="pointer-events-none absolute"
      style={{
        width: def.canvas[0] * scale,
        height: def.canvas[1] * scale,
        left: `calc(50% - ${def.floorAnchor[0] * scale}px)`,
        top: `calc(50% + ${scale === 0.35 ? 17 : 4}px - ${def.floorAnchor[1] * scale}px)`,
      }}
    >
      <img
        src={imageUrl(def.shadow)}
        alt=""
        draggable={false}
        className="absolute inset-0 h-full w-full"
      />
      {[...def.parts].sort((a, b) => a.drawOrder - b.drawOrder).map((part) => (
        <img
          key={part.asset}
          src={imageUrl(part.asset)}
          alt=""
          draggable={false}
          className="absolute"
          style={{
            width: part.fittedSize[0] * scale,
            height: part.fittedSize[1] * scale,
            left: (part.pivot[0] - def.floorAnchor[0]) * scale,
            top: (part.pivot[1] - def.floorAnchor[1]) * scale,
            transform: `translate(-${part.pivotUV[0] * 100}%, -${part.pivotUV[1] * 100}%) scaleY(${part.planarScaleY ?? 1})`,
          }}
        />
      ))}
    </span>
  );
}

const BASE_TILES: { type: TileType; label: string; hint: string; className: string }[] = [
  { type: 'ground', label: '地面', hint: '可部署地面干员', className: 'bg-[#FFFBF4] border-[#E6CDB2]' },
  { type: 'high', label: '高台', hint: '可部署远程干员', className: 'bg-[#F5D3A2] border-[#C88A55]' },
  { type: 'wall', label: '墙体', hint: '不可通行地形', className: 'bg-[#E6D1BC] border-[#C9AE92]' },
  { type: 'spawn', label: '红门出怪', hint: '敌方出生点', className: 'bg-[#FB7185] border-[#E11D48]' },
  { type: 'goal', label: '蓝门终点', hint: '需要守备的终点', className: 'bg-[#38BDF8] border-[#0284C7]' },
  { type: 'pit', label: '深坑', hint: '掉落陷阱地形', className: 'bg-[#3B2116] border-[#F59E0B]' },
  { type: 'no_deploy_ground', label: '禁部署地面', hint: '可通行但不可部署', className: 'bg-[#D6C5B3] border-[#8C6D56]' },
];

const TERRAIN_TRAITS: { type: TerrainTraitType | 'clear'; label: string; badge: string }[] = [
  { type: 'atk_icing', label: '糖霜加攻', badge: '攻' },
  { type: 'heal_cream', label: '回复奶油', badge: '奶' },
  { type: 'burn_caramel', label: '灼烧焦糖', badge: '焦' },
  { type: 'haste_belt', label: '糖霜加速带', badge: '速' },
  { type: 'aa_rune', label: '防空符文', badge: '空' },
  { type: 'taunt_up', label: '聚光嘲讽+', badge: '嘲' },
  { type: 'taunt_down', label: '隐匿嘲讽-', badge: '怯' },
  { type: 'boiling_oil', label: '沸油热浪', badge: '沸' },
  { type: 'clear', label: '清除特性', badge: '×' },
];

const DEVICES: { type: BattlefieldDeviceType | 'remove'; label: string; badge: string }[] = [
  { type: 'preset_crate', label: '预设路障箱', badge: '箱' },
  { type: 'candy_bomb', label: '糖果炸弹', badge: '糖' },
  { type: 'gramophone', label: '留声机', badge: '音' },
  { type: 'supply_station', label: '补给站', badge: '补' },
  { type: 'geothermal_valve', label: '地热泄压阀', badge: '阀' },
  { type: 'remove', label: '移除装置', badge: '×' },
];

const TILE_CELL_CLASS: Record<TileType, string> = {
  ground: 'bg-[#FFFBF4] border-[#E6CDB2]',
  high: 'bg-[#F5D3A2] border-[#C88A55]',
  wall: 'bg-[#E6D1BC] border-[#C9AE92]',
  spawn: 'bg-[#FB7185] border-[#E11D48] text-white',
  goal: 'bg-[#38BDF8] border-[#0284C7] text-white',
  pit: 'bg-[#3B2116] border-[#F59E0B] text-[#F59E0B]',
  no_deploy_ground: 'bg-[#D6C5B3] border-dashed border-[#8C6D56]',
};

const TILE_BADGE: Partial<Record<TileType, string>> = {
  spawn: '红',
  goal: '蓝',
  high: '高',
  pit: '坑',
  no_deploy_ground: '禁',
};

const TRAIT_BADGE = Object.fromEntries(
  TERRAIN_TRAITS.filter((entry) => entry.type !== 'clear').map((entry) => [entry.type, entry.badge]),
) as Record<TerrainTraitType, string>;

type CanvasDragState =
  | { kind: 'paint'; beforeStage: StageDef; lastCellKey: string; brushMode: StageWorkbenchBrushMode; tool: string }
  | { kind: 'waypoint'; beforeStage: StageDef; routeIndex: number; pointIndex: number; lastCellKey: string }
  | { kind: 'resize'; beforeStage: StageDef };

interface ResizeGesture {
  axis: 'cols' | 'rows';
  pointerId: number;
  startX: number;
  startY: number;
  cellSize: number;
  initialSize: number;
}

function isEditableElementFocused(target: EventTarget | null): boolean {
  const el = (target instanceof HTMLElement ? target : document.activeElement) as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

function applyPaintToStage(
  stage: StageDef,
  x: number,
  y: number,
  brushMode: StageWorkbenchBrushMode,
  selectedTool: string,
): StageDef {
  if (x < 0 || y < 0 || x >= stage.cols || y >= stage.rows) return stage;
  if (brushMode === 'base') {
    const targetTile = selectedTool as TileType;
    if (stage.tiles[y]?.[x] === targetTile) return stage;
    const tiles = stage.tiles.map((row, rowY) =>
      row.map((tile, colX) => (rowY === y && colX === x ? targetTile : tile)),
    );
    return { ...stage, tiles };
  }
  if (brushMode === 'terrain') {
    const trait = selectedTool as TerrainTraitType | 'clear';
    const existing = stage.terrainTraits?.find((entry) => entry.x === x && entry.y === y);
    if (trait === 'clear' && !existing) return stage;
    if (existing && existing.trait === trait) return stage;
    const others = (stage.terrainTraits ?? []).filter((entry) => !(entry.x === x && entry.y === y));
    return {
      ...stage,
      terrainTraits: trait === 'clear' ? others : [...others, { x, y, trait }],
    };
  }
  if (brushMode === 'device') {
    const device = selectedTool as BattlefieldDeviceType | 'remove';
    const existing = stage.initialDevices?.find((entry) => entry.gridX === x && entry.gridY === y);
    if (device === 'remove' && !existing) return stage;
    if (existing && existing.type === device) return stage;
    const others = (stage.initialDevices ?? []).filter(
      (entry) => !(entry.gridX === x && entry.gridY === y),
    );
    if (device === 'remove') return { ...stage, initialDevices: others };
    return {
      ...stage,
      initialDevices: [...others, createDefaultWorkbenchDevice(device, x, y)],
    };
  }
  return stage;
}

function IssueList({
  issues,
  onSelectIssue,
}: {
  issues: StageValidationIssue[];
  onSelectIssue?: (issue: StageValidationIssue) => void;
}) {
  if (issues.length === 0) {
    return (
      <p className="rounded-xl bg-[#ECFDF5] px-3 py-2 text-[11px] font-black text-[#047857]">
        校验通过 ✓ 当前关卡可以保存并实机试玩
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-1.5">
      {issues.map((issue, index) => {
        const cls = `flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-left text-[11px] font-semibold ${
          issue.severity === 'error'
            ? 'border-[#FCA5A5] bg-[#FEF2F2] text-[#B91C1C]'
            : 'border-[#FCD34D] bg-[#FFFBEB] text-[#B45309]'
        }`;
        const body = (
          <span>
            <span className="mr-1 font-black">[{issue.severity === 'error' ? '错误' : '警告'}]</span>
            <span className="font-black">{issue.code}</span>
            <span className="ml-1">{issue.message}</span>
            {issue.coords && (
              <span className="ml-1 font-bold opacity-80">
                (x:{issue.coords.x}, y:{issue.coords.y})
              </span>
            )}
          </span>
        );
        if (!onSelectIssue) {
          return (
            <div key={`${issue.code}-${index}`} className={cls}>
              {body}
            </div>
          );
        }
        return (
          <button
            key={`${issue.code}-${index}`}
            type="button"
            data-issue-code={issue.code}
            onClick={() => onSelectIssue(issue)}
            className={`${cls} cursor-pointer transition hover:brightness-95`}
          >
            {body}
            <span className="shrink-0 rounded bg-white/80 px-1.5 py-0.5 text-[10px] font-black">
              定位 →
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** 甜品工坊 · 工作台 1：可视化关卡设计台。 */
export function StageWorkbenchView({
  saveData,
  session,
  onSessionChange,
  onSaveCustomStage,
  onDeleteCustomStage,
  onPlaytestStage,
  onBack,
}: StageWorkbenchViewProps) {
  const [internalSession, setInternalSession] = useState<StageWorkbenchSession>(
    () => session ?? createInitialStageWorkbenchSession(saveData),
  );
  const resolvedSession = session ?? internalSession;
  const sessionRef = useRef<StageWorkbenchSession>(resolvedSession);
  useEffect(() => {
    sessionRef.current = resolvedSession;
  }, [resolvedSession]);

  const updateSession = useCallback(
    (updater: (prev: StageWorkbenchSession) => StageWorkbenchSession) => {
      const next = updater(sessionRef.current);
      if (next === sessionRef.current) return;
      sessionRef.current = next;
      if (session === undefined || session === null) {
        setInternalSession(next);
      }
      onSessionChange?.(next);
    },
    [onSessionChange, session],
  );

  const [jsonOpen, setJsonOpen] = useState(false);
  const [jsonText, setJsonText] = useState('');
  const [copiedJson, setCopiedJson] = useState(false);
  const [importIssues, setImportIssues] = useState<StageValidationIssue[] | null>(null);
  const [focusedTarget, setFocusedTarget] = useState<WorkbenchIssueTarget | null>(null);
  const [waitNotice, setWaitNotice] = useState('');

  const dragStateRef = useRef<CanvasDragState | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const [resizeGesture, setResizeGesture] = useState<ResizeGesture | null>(null);

  const { history, brushMode, selectedTool, inspectorTab, activeRouteIndex, showAllRoutes } =
    resolvedSession;
  const draft = history.present;

  const validation = useMemo(() => validateStageDef(draft, KNOWN_ENEMY_IDS), [draft]);
  const errorCount = validation.issues.filter(({ severity }) => severity === 'error').length;

  const savedMatch = saveData.customStages.find(({ id }) => id === draft.id);
  const isSavedStage = Boolean(savedMatch);
  const isDirty = useMemo(() => {
    if (!savedMatch) return true;
    return (
      exportStageJson(syncGroundRouteWaypoints(draft)) !==
      exportStageJson(syncGroundRouteWaypoints(savedMatch))
    );
  }, [draft, savedMatch]);

  const routePreviews = useMemo(
    () => draft.routes.map((route) => resolveWorkbenchRoutePreview(draft, route)),
    [draft],
  );

  const commitDraft = useCallback(
    (nextStage: StageDef, coalesceKey?: string) => {
      const previous = sessionRef.current.history.present;
      const reconciled = reconcileStageWaypointWaits(nextStage, previous);
      if (reconciled.removedWaitCount > 0) {
        setWaitNotice(`已清理 ${reconciled.removedWaitCount} 项失效航点驻留；请重新配置受影响波次。`);
      }
      const normalized = normalizeStageWaypointWaits(reconciled.stage);
      updateSession((prev) => ({
        ...prev,
        history: commitWorkbenchChange(prev.history, normalized, { coalesceKey }),
      }));
    },
    [updateSession],
  );

  const handleUndo = useCallback(() => {
    if (sessionRef.current.history.past.length === 0) return;
    soundManager.playUiClick();
    updateSession((prev) => ({
      ...prev,
      history: undoWorkbenchHistory(prev.history),
    }));
  }, [updateSession]);

  const handleRedo = useCallback(() => {
    if (sessionRef.current.history.future.length === 0) return;
    soundManager.playUiClick();
    updateSession((prev) => ({
      ...prev,
      history: redoWorkbenchHistory(prev.history),
    }));
  }, [updateSession]);

  // 全局 mouseup 结束拖拽连涂 / 航点拖拽，避免指针拖出画布后卡住。
  useEffect(() => {
    const finishDrag = () => {
      const drag = dragStateRef.current;
      if (!drag) return;
      dragStateRef.current = null;
      if (drag.kind === 'resize') setResizeGesture(null);
      const rawAfter = sessionRef.current.history.present;
      const after =
        drag.kind === 'paint' &&
        (drag.brushMode === 'base' ||
          drag.tool === 'preset_crate' ||
          drag.tool === 'remove')
          ? syncGroundRouteWaypoints(rawAfter)
          : rawAfter;
      const reconciled = reconcileStageWaypointWaits(after, drag.beforeStage);
      if (reconciled.removedWaitCount > 0) {
        setWaitNotice(`已清理 ${reconciled.removedWaitCount} 项失效航点驻留；请重新配置受影响波次。`);
      }
      updateSession((prev) => ({
        ...prev,
        history: commitWorkbenchStroke(prev.history, drag.beforeStage, reconciled.stage),
      }));
    };
    window.addEventListener('mouseup', finishDrag);
    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
    return () => {
      window.removeEventListener('mouseup', finishDrag);
      window.removeEventListener('pointerup', finishDrag);
      window.removeEventListener('pointercancel', finishDrag);
    };
  }, [updateSession]);

  useEffect(() => {
    if (!resizeGesture) return;
    const handlePointerMove = (event: globalThis.PointerEvent) => {
      if (event.pointerId !== resizeGesture.pointerId) return;
      const delta = resizeGesture.axis === 'cols'
        ? (event.clientX - resizeGesture.startX) / resizeGesture.cellSize
        : (event.clientY - resizeGesture.startY) / resizeGesture.cellSize;
      const current = sessionRef.current.history.present;
      const nextSize = Math.round(resizeGesture.initialSize + delta);
      const nextStage = resizeGesture.axis === 'cols'
        ? resizeStageDraft(current, nextSize, current.rows)
        : resizeStageDraft(current, current.cols, nextSize);
      updateSession((prev) => ({ ...prev, history: previewWorkbenchStroke(prev.history, nextStage) }));
    };
    const stopResize = () => setResizeGesture(null);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', stopResize);
    window.addEventListener('pointercancel', stopResize);
    window.addEventListener('blur', stopResize);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', stopResize);
      window.removeEventListener('pointercancel', stopResize);
      window.removeEventListener('blur', stopResize);
    };
  }, [resizeGesture, updateSession]);

  // 工作台全局快捷键：Ctrl/Cmd+Z 撤销，Ctrl+Y / Ctrl+Shift+Z 重做。
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (jsonOpen || isEditableElementFocused(event.target)) return;
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === 'z' && !event.shiftKey) {
        event.preventDefault();
        handleUndo();
      } else if (key === 'y' || (key === 'z' && event.shiftKey)) {
        event.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleRedo, handleUndo, jsonOpen]);

  const selectMode = (mode: StageWorkbenchBrushMode) => {
    soundManager.playUiClick();
    const defaultTool =
      mode === 'base'
        ? 'ground'
        : mode === 'terrain'
          ? 'atk_icing'
          : mode === 'device'
            ? 'preset_crate'
            : 'add_waypoint';
    updateSession((prev) => ({
      ...prev,
      brushMode: mode,
      selectedTool: defaultTool,
      inspectorTab: mode === 'route' ? 'routes' : prev.inspectorTab,
    }));
  };

  const setSelectedTool = (tool: string) => {
    updateSession((prev) => ({ ...prev, selectedTool: tool }));
  };

  const setInspectorTab = (tab: StageWorkbenchInspectorTab) => {
    updateSession((prev) => ({ ...prev, inspectorTab: tab }));
  };

  const setActiveRouteIndex = (routeIndex: number) => {
    updateSession((prev) => ({ ...prev, activeRouteIndex: routeIndex }));
  };

  const scrollToAnchor = (anchorId?: string) => {
    if (!anchorId || typeof document === 'undefined') return;
    requestAnimationFrame(() => {
      const target = document.querySelector(`[data-issue-anchor="${anchorId}"]`);
      if (target && typeof target.scrollIntoView === 'function') {
        target.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    });
  };

  const handleFocusTarget = (target: WorkbenchIssueTarget) => {
    soundManager.playUiClick();
    setFocusedTarget(target);
    updateSession((prev) => ({
      ...prev,
      inspectorTab: target.tab ?? prev.inspectorTab,
      activeRouteIndex: target.routeIndex ?? prev.activeRouteIndex,
      brushMode: target.brushMode ?? prev.brushMode,
      selectedTool: target.suggestedTool ?? prev.selectedTool,
    }));
    scrollToAnchor(target.anchorId);
  };

  const handleCellMouseDown = (event: MouseEvent, x: number, y: number) => {
    if (event.button !== 0) return;
    if (brushMode === 'route') {
      const safeRouteIdx = Math.min(activeRouteIndex, Math.max(0, draft.routes.length - 1));
      const route = draft.routes[safeRouteIdx];
      if (!route) return;
      const pts = getRouteControlPoints(route);
      const last = pts[pts.length - 1];
      const nextPts =
        last &&
        pts.length >= 2 &&
        draft.tiles[last.y]?.[last.x] === 'goal' &&
        draft.tiles[y]?.[x] !== 'goal'
          ? [...pts.slice(0, -1), { x, y }, last]
          : [...pts, { x, y }];
      commitDraft(updateRouteControlPoints(draft, safeRouteIdx, nextPts));
      setFocusedTarget(null);
      return;
    }
    const beforeStage = structuredClone(draft);
    const nextStage = applyPaintToStage(beforeStage, x, y, brushMode, selectedTool);
    dragStateRef.current = {
      kind: 'paint',
      beforeStage,
      lastCellKey: `${x},${y}`,
      brushMode,
      tool: selectedTool,
    };
    setFocusedTarget(null);
    updateSession((prev) => ({
      ...prev,
      history: previewWorkbenchStroke(prev.history, nextStage),
    }));
  };

  const handleWaypointMouseDown = (
    event: MouseEvent,
    routeIndex: number,
    pointIndex: number,
    x: number,
    y: number,
  ) => {
    event.stopPropagation();
    event.preventDefault();
    const beforeStage = structuredClone(draft);
    dragStateRef.current = {
      kind: 'waypoint',
      beforeStage,
      routeIndex,
      pointIndex,
      lastCellKey: `${x},${y}`,
    };
    updateSession((prev) => ({
      ...prev,
      activeRouteIndex: routeIndex,
    }));
  };

  const handleCellMouseEnter = (x: number, y: number) => {
    const drag = dragStateRef.current;
    if (!drag || drag.kind === 'resize') return;
    const cellKey = `${x},${y}`;
    if (drag.lastCellKey === cellKey) return;
    drag.lastCellKey = cellKey;
    const current = sessionRef.current.history.present;
    if (drag.kind === 'paint') {
      const nextStage = applyPaintToStage(current, x, y, drag.brushMode, drag.tool);
      updateSession((prev) => ({
        ...prev,
        history: previewWorkbenchStroke(prev.history, nextStage),
      }));
    } else {
      const route = current.routes[drag.routeIndex];
      if (!route) return;
      const pts = getRouteControlPoints(route);
      if (drag.pointIndex < 0 || drag.pointIndex >= pts.length) return;
      const nextPts = pts.map((pt, idx) => (idx === drag.pointIndex ? { x, y } : pt));
      const nextStage = updateRouteControlPoints(current, drag.routeIndex, nextPts);
      updateSession((prev) => ({
        ...prev,
        history: previewWorkbenchStroke(prev.history, nextStage),
      }));
    }
  };

  const startResize = (event: PointerEvent, axis: 'cols' | 'rows') => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const cellSize = gridRef.current?.getBoundingClientRect().width
      ? gridRef.current.getBoundingClientRect().width / draft.cols
      : 40;
    dragStateRef.current = { kind: 'resize', beforeStage: structuredClone(draft) };
    setResizeGesture({
      axis,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      cellSize,
      initialSize: axis === 'cols' ? draft.cols : draft.rows,
    });
    setFocusedTarget(null);
  };

  const loadStage = (stageId: string) => {
    const stage = saveData.customStages.find((entry) => entry.id === stageId);
    if (!stage) return;
    soundManager.playUiClick();
    setFocusedTarget(null);
    setImportIssues(null);
    updateSession((prev) => ({
      ...prev,
      history: resetWorkbenchHistory(structuredClone(stage)),
      activeRouteIndex: 0,
    }));
  };

  const createBlankStage = () => {
    soundManager.playUiClick();
    setFocusedTarget(null);
    setImportIssues(null);
    updateSession((prev) => ({
      ...prev,
      history: resetWorkbenchHistory(
        createEmptyStageTemplate(
          `custom-${Date.now()}`,
          `CUSTOM-${String(saveData.customStages.length + 1).padStart(2, '0')}`,
        ),
      ),
      activeRouteIndex: 0,
    }));
  };

  const duplicateStage = () => {
    soundManager.playUiClick();
    const copy: StageDef = {
      ...syncGroundRouteWaypoints(structuredClone(draft)),
      id: `custom-${Date.now()}`,
      code: `${draft.code}-COPY`,
      name: `${draft.name}（副本）`,
    };
    setFocusedTarget(null);
    updateSession((prev) => ({
      ...prev,
      history: resetWorkbenchHistory(copy),
    }));
  };

  const revertToSaved = () => {
    if (!savedMatch) return;
    soundManager.playUiClick();
    setFocusedTarget(null);
    updateSession((prev) => ({
      ...prev,
      history: resetWorkbenchHistory(structuredClone(savedMatch)),
    }));
  };

  const deleteStage = () => {
    if (!isSavedStage) return;
    soundManager.playUiClick();
    onDeleteCustomStage(draft.id);
    const remaining = saveData.customStages.filter(({ id }) => id !== draft.id);
    setFocusedTarget(null);
    setImportIssues(null);
    updateSession((prev) => ({
      ...prev,
      history: resetWorkbenchHistory(
        remaining[0] ? structuredClone(remaining[0]) : createEmptyStageTemplate(),
      ),
      activeRouteIndex: 0,
    }));
  };

  const saveCurrentStage = () => {
    soundManager.playUiClick();
    const prepared = normalizeStageWaypointWaits(syncGroundRouteWaypoints(draft));
    updateSession((prev) => ({
      ...prev,
      history: { ...prev.history, present: structuredClone(prepared) },
    }));
    onSaveCustomStage(prepared);
  };

  const playtestCurrentStage = (asChallenge: boolean) => {
    soundManager.playUiClick();
    const prepared = normalizeStageWaypointWaits(syncGroundRouteWaypoints(draft));
    onPlaytestStage(asChallenge ? applyChallengeModifier(prepared) : prepared);
  };

  const openJson = () => {
    soundManager.playUiClick();
    setJsonText(exportStageJson(syncGroundRouteWaypoints(draft)));
    setCopiedJson(false);
    setImportIssues(null);
    setJsonOpen(true);
  };

  const applyImport = () => {
    soundManager.playUiClick();
    const result = importStageJson(jsonText, KNOWN_ENEMY_IDS);
    if (result.ok) {
      commitDraft(syncGroundRouteWaypoints(structuredClone(result.stage)));
      setImportIssues(null);
      setJsonOpen(false);
    } else {
      setImportIssues(result.issues);
    }
  };

  const copyJson = () => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    void navigator.clipboard
      .writeText(jsonText)
      .then(() => {
        setCopiedJson(true);
        setTimeout(() => setCopiedJson(false), 1500);
      })
      .catch(() => undefined);
  };

  const downloadJsonFile = () => {
    soundManager.playUiClick();
    try {
      const blob = new Blob([jsonText], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${draft.code || draft.id || 'custom-stage'}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch {
      // Download is best-effort in restricted embedded environments.
    }
  };

  const handleReadJsonFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    void file.text().then((text) => {
      setJsonText(text);
      const result = importStageJson(text, KNOWN_ENEMY_IDS);
      if (result.ok) {
        commitDraft(syncGroundRouteWaypoints(structuredClone(result.stage)));
        setImportIssues(null);
        setJsonOpen(false);
      } else {
        setImportIssues(result.issues);
      }
    });
  };

  const traitAt = (x: number, y: number) =>
    draft.terrainTraits?.find((entry) => entry.x === x && entry.y === y);
  const deviceAt = (x: number, y: number) =>
    draft.initialDevices?.find((entry) => entry.gridX === x && entry.gridY === y);

  const selectedBaseOption = brushMode === 'base' ? BASE_TILES.find((entry) => entry.type === selectedTool) : undefined;
  const selectedTraitMeta =
    brushMode === 'terrain' && selectedTool !== 'clear'
      ? TERRAIN_TRAIT_META[selectedTool as TerrainTraitType]
      : undefined;
  const selectedDeviceMeta =
    brushMode === 'device' && selectedTool !== 'remove'
      ? WORKBENCH_DEVICE_DEFAULTS[selectedTool as BattlefieldDeviceType]
      : undefined;

  const canUndo = history.past.length > 0;
  const canRedo = history.future.length > 0;
  const safeActiveRouteIndex = Math.min(activeRouteIndex, Math.max(0, draft.routes.length - 1));
  const showInteractiveHandles = brushMode === 'route' || inspectorTab === 'routes';

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-gradient-to-b from-[#FFF9F0] to-[#F7E3CC] text-[#4A3728]">
      <header className="dessert-topbar flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              soundManager.playUiClick();
              onBack();
            }}
            className="dessert-chip-pill flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-[#E2C7A8] bg-[#FFF8EC] px-3 py-1.5 text-xs font-extrabold text-[#5C3D2E] hover:bg-[#FDEBD2]"
          >
            <ArrowLeft className="h-4 w-4" />
            返回大厅
          </button>
          <div>
            <h1 className="text-base font-black text-[#4A3728]">甜品工坊 · 关卡设计台</h1>
            <p className="text-[11px] font-medium text-[#8C6D56]">
              绘制地形、编辑路线与波次，一键保存试玩（Ctrl+Z / Ctrl+Y 撤销重做）
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {validation.valid ? (
            <span className="flex items-center gap-1 rounded-full border border-[#86EFAC] bg-[#ECFDF5] px-2.5 py-1 text-xs font-black text-[#047857]">
              <CheckCircle2 className="h-3.5 w-3.5" /> 校验通过 ✓
            </span>
          ) : (
            <span className="flex items-center gap-1 rounded-full border border-[#FCA5A5] bg-[#FEF2F2] px-2.5 py-1 text-xs font-black text-[#B91C1C]">
              <XCircle className="h-3.5 w-3.5" /> 错误 ×{errorCount}
            </span>
          )}

          <button
            type="button"
            data-testid="workbench-undo"
            disabled={!canUndo}
            onClick={handleUndo}
            title="撤销 (Ctrl+Z)"
            className="dessert-chip-pill flex cursor-pointer items-center gap-1 rounded-2xl border-2 border-[#E2C7A8] bg-[#FFF8EC] px-2.5 py-1.5 text-xs font-black text-[#5C3D2E] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Undo2 className="h-3.5 w-3.5" />
            撤销{canUndo ? `(${history.past.length})` : ''}
          </button>
          <button
            type="button"
            data-testid="workbench-redo"
            disabled={!canRedo}
            onClick={handleRedo}
            title="重做 (Ctrl+Y / Ctrl+Shift+Z)"
            className="dessert-chip-pill flex cursor-pointer items-center gap-1 rounded-2xl border-2 border-[#E2C7A8] bg-[#FFF8EC] px-2.5 py-1.5 text-xs font-black text-[#5C3D2E] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Redo2 className="h-3.5 w-3.5" />
            重做{canRedo ? `(${history.future.length})` : ''}
          </button>

          <button
            type="button"
            onClick={openJson}
            className="dessert-chip-pill flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-[#E59856] bg-[#FFF8EC] px-3 py-1.5 text-xs font-black text-[#5C3D2E]"
          >
            <Download className="h-3.5 w-3.5" /> 导入 / 导出 JSON
          </button>
          <button
            type="button"
            disabled={!validation.valid}
            onClick={saveCurrentStage}
            className="dessert-btn-jelly flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-[#D97706] bg-[#FDEBD2] px-3 py-1.5 text-xs font-black text-[#5C3D2E] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Save className="h-3.5 w-3.5" /> 保存到工坊
          </button>
          <button
            type="button"
            disabled={!validation.valid}
            onClick={() => playtestCurrentStage(false)}
            className="dessert-btn-jelly dessert-btn-shine flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-[#D97706] bg-gradient-to-r from-[#FEF08A] to-[#FAD6A5] px-3 py-1.5 text-xs font-black text-[#5C3D2E] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Upload className="h-3.5 w-3.5" /> 一键实机试玩
          </button>
          {draft.challengeRule && (
            <button
              type="button"
              disabled={!validation.valid}
              onClick={() => playtestCurrentStage(true)}
              className="dessert-btn-jelly flex cursor-pointer items-center gap-1 rounded-2xl border-2 border-[#E11D48] bg-[#FFE4E6] px-2.5 py-1.5 text-xs font-black text-[#9F1239] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Flame className="h-3.5 w-3.5" /> 试玩突袭
            </button>
          )}
          {isSavedStage && (
            <button
              type="button"
              onClick={deleteStage}
              className="dessert-chip-pill flex cursor-pointer items-center gap-1 rounded-2xl border-2 border-[#FCA5A5] bg-[#FFF5F5] px-2.5 py-1.5 text-xs font-black text-[#B91C1C]"
            >
              <Trash2 className="h-3.5 w-3.5" /> 删除关卡
            </button>
          )}
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-[1500px] flex-wrap items-center gap-2 px-5 py-2">
        <span className="text-[11px] font-black text-[#8C6D56]">自定义关卡</span>
        <select
          value={draft.id}
          onChange={(event) => loadStage(event.target.value)}
          className="rounded-xl border-2 border-[#E6CDB2] bg-[#FFF8EC] px-2.5 py-1 text-xs font-bold text-[#5C3D2E] outline-none"
        >
          {!isSavedStage && <option value={draft.id}>{draft.name}（未保存）</option>}
          {saveData.customStages.map((stage) => (
            <option key={stage.id} value={stage.id}>
              {stage.code} · {stage.name}
            </option>
          ))}
        </select>
        <span
          data-testid="workbench-dirty-badge"
          className={`rounded-full px-2.5 py-0.5 text-[10px] font-black ${
            isDirty
              ? 'border border-[#FCD34D] bg-[#FEF3C7] text-[#92400E]'
              : 'border border-[#86EFAC] bg-[#ECFDF5] text-[#047857]'
          }`}
        >
          {isDirty ? '未保存草稿' : '已保存'}
        </span>
        <button
          type="button"
          onClick={createBlankStage}
          className="dessert-chip-pill flex cursor-pointer items-center gap-1 rounded-full border-2 border-[#E59856] bg-[#FFF8EC] px-3 py-1 text-[11px] font-black text-[#5C3D2E]"
        >
          <Plus className="h-3 w-3" /> 新建空白模板
        </button>
        <button
          type="button"
          onClick={duplicateStage}
          className="dessert-chip-pill flex cursor-pointer items-center gap-1 rounded-full border-2 border-[#E6CDB2] bg-[#FFF8EC] px-2.5 py-1 text-[11px] font-black text-[#5C3D2E]"
        >
          <Copy className="h-3 w-3" /> 复制为新关
        </button>
        {savedMatch && isDirty && (
          <button
            type="button"
            onClick={revertToSaved}
            className="dessert-chip-pill flex cursor-pointer items-center gap-1 rounded-full border-2 border-[#FCA5A5] bg-[#FFF5F5] px-2.5 py-1 text-[11px] font-black text-[#B91C1C]"
          >
            <RotateCcw className="h-3 w-3" /> 还原已保存
          </button>
        )}
        {waitNotice && (
          <span role="status" className="rounded-full bg-[#FEF3C7] px-3 py-1 text-[10px] font-black text-[#92400E]">
            {waitNotice}
          </span>
        )}
        <span className="ml-auto rounded-full bg-[#FFF8EC] px-3 py-1 text-[11px] font-black text-[#9A5B25]">
          {draft.cols} × {draft.rows} 格 · 路线 {draft.routes.length} · 波次 {draft.spawns.length}
        </span>
      </div>

      <div className="dessert-scroll mx-auto flex w-full max-w-[1500px] flex-1 gap-4 overflow-hidden px-5 pb-5">
        <aside className="dessert-scroll flex w-64 shrink-0 flex-col gap-3 overflow-y-auto rounded-3xl border-3 border-[#E2C7A8] bg-[#FFFDF9]/95 p-4 shadow-sm">
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                { id: 'base', label: '基础地块' },
                { id: 'terrain', label: '地形特性' },
                { id: 'device', label: '战场装置' },
                { id: 'route', label: '路线航点' },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => selectMode(mode.id)}
                className={`dessert-chip-pill cursor-pointer rounded-xl border-2 px-2 py-1.5 text-xs font-black ${
                  brushMode === mode.id
                    ? 'border-[#D97706] bg-[#FDEBD2] text-[#5C3D2E]'
                    : 'border-[#E6CDB2] bg-[#FFF8EE] text-[#8C6D56]'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>

          <div className={brushMode === 'base' ? 'grid grid-cols-2 gap-1.5' : 'hidden'}>
            {BASE_TILES.map((tile) => (
              <button
                key={tile.type}
                type="button"
                title={tile.hint}
                onClick={() => setSelectedTool(tile.type)}
                className={`flex cursor-pointer items-center gap-1.5 rounded-xl border-2 px-2 py-1.5 text-left text-[11px] font-black text-[#4A3728] ${tile.className} ${
                  selectedTool === tile.type ? 'ring-2 ring-[#D97706]' : ''
                }`}
              >
                <img src={TILE_ART[tile.type]} alt="" draggable={false} className="h-6 w-6 shrink-0 rounded-md border border-[#8C6D56]/40 object-cover" />
                {tile.label}
              </button>
            ))}
          </div>

          <div className={brushMode === 'terrain' ? 'flex flex-col gap-1.5' : 'hidden'}>
            {TERRAIN_TRAITS.map((trait) => {
              const meta = trait.type === 'clear' ? undefined : TERRAIN_TRAIT_META[trait.type];
              return (
                <button
                  key={trait.type}
                  type="button"
                  title={meta?.description}
                  onClick={() => setSelectedTool(trait.type)}
                  className={`flex cursor-pointer items-center justify-between rounded-xl border-2 px-2.5 py-1.5 text-left text-[11px] font-black text-[#4A3728] ${
                    selectedTool === trait.type
                      ? 'border-[#7E22CE] bg-[#F3E8FF]'
                      : 'border-[#E6CDB2] bg-[#FFF8EE]'
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    {trait.type !== 'clear' && (
                      <img src={TRAIT_ART[trait.type]} alt="" draggable={false} className="h-6 w-6 rounded-md border border-[#C4B5FD] object-cover" />
                    )}
                    {trait.label}
                  </span>
                  <span
                    className={`rounded border px-1.5 text-[10px] ${
                      meta ? meta.uiBadgeClass : 'border-[#E6CDB2] bg-[#FDEBD2] text-[#9A5B25]'
                    }`}
                  >
                    {trait.badge}
                  </span>
                </button>
              );
            })}
            {selectedTraitMeta && (
              <p className="rounded-xl border border-[#E9D5FF] bg-[#FAF5FF] p-2 text-[10px] font-medium leading-snug text-[#5B21B6]">
                <span className="font-black">{selectedTraitMeta.label}：</span>
                {selectedTraitMeta.description}
              </p>
            )}
          </div>

          <div className={brushMode === 'device' ? 'flex flex-col gap-1.5' : 'hidden'}>
            {DEVICES.map((device) => (
              <button
                key={device.type}
                type="button"
                onClick={() => setSelectedTool(device.type)}
                className={`flex cursor-pointer items-center justify-between rounded-xl border-2 px-2.5 py-1.5 text-left text-[11px] font-black text-[#4A3728] ${
                  selectedTool === device.type
                    ? 'border-[#0F766E] bg-[#CCFBF1]'
                    : 'border-[#E6CDB2] bg-[#FFF8EE]'
                }`}
              >
                <span>{device.label}</span>
                {device.type === 'remove' ? (
                  <span className="rounded bg-[#FDEBD2] px-1.5 text-[10px] text-[#9A5B25]">{device.badge}</span>
                ) : (
                  <span className="relative h-8 w-8 shrink-0 overflow-hidden rounded-lg bg-[#FFF3E4]">
                    <WorkbenchDeviceArt type={device.type} scale={0.14} />
                  </span>
                )}
              </button>
            ))}
            {selectedDeviceMeta && (
              <div className="rounded-xl border border-[#99F6E4] bg-[#F0FDFA] p-2 text-[10px] text-[#115E59]">
                <p className="font-black">{selectedDeviceMeta.name}</p>
                <p className="mt-0.5 leading-snug">{selectedDeviceMeta.description}</p>
                {selectedDeviceMeta.radius !== undefined && (
                  <p className="tabular-nums mt-1 font-bold">
                    默认参数：
                    {selectedDeviceMeta.triggerCost !== undefined ? `${selectedDeviceMeta.triggerCost}费 · ` : ''}
                    半径 {selectedDeviceMeta.radius} · 数值 {selectedDeviceMeta.power}
                    {selectedDeviceMeta.cooldown !== undefined ? ` · 周期 ${selectedDeviceMeta.cooldown}s` : ''}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className={brushMode === 'route' ? 'flex flex-col gap-2' : 'hidden'}>
            <label className="flex flex-col gap-1 text-[10px] font-black text-[#8C6D56]">
              当前编辑路线
              <select
                value={safeActiveRouteIndex}
                onChange={(event) => setActiveRouteIndex(Number(event.target.value))}
                className="rounded-xl border-2 border-[#E6CDB2] bg-[#FFFDF9] px-2 py-1.5 text-xs font-bold text-[#4A3728]"
              >
                {draft.routes.map((route, idx) => (
                  <option key={`${route.id}-${idx}`} value={idx}>
                    路线 {idx + 1} · {route.label || route.id}
                  </option>
                ))}
              </select>
            </label>
            <p className="rounded-xl border border-[#E6CDB2] bg-[#FFF8EE] p-2 text-[10px] font-medium leading-relaxed text-[#6B4F3B]">
              1. 点击画布空格可直接追加路线航点；
              <br />
              2. 按住画布上的「起/点/终」圆标并拖动即可移动航点；
              <br />
              3. 右侧「路线编辑」可对航点上下排序与删改。
            </p>
            <button
              type="button"
              onClick={() => {
                soundManager.playUiClick();
                commitDraft(snapRouteToSpawnAndGoal(draft, safeActiveRouteIndex));
              }}
              className="dessert-chip-pill cursor-pointer rounded-xl border-2 border-[#E59856] bg-[#FFF8EC] px-2.5 py-1.5 text-[11px] font-black text-[#5C3D2E]"
            >
              首尾对齐红蓝门
            </button>
          </div>

          <div className="mt-1 border-t-2 border-[#F3E1CC] pt-2">
            <div className="mb-1.5 text-[11px] font-black text-[#8C6D56]">地图尺寸调整</div>
            <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-[#8C6D56]">
              <label className="flex items-center gap-1">
                列
                <input
                  type="number"
                  min={4}
                  max={20}
                  value={draft.cols}
                  onChange={(event) =>
                    commitDraft(resizeStageDraft(draft, Number(event.target.value), draft.rows), 'resize')
                  }
                  className="tabular-nums w-14 rounded-lg border-2 border-[#E6CDB2] bg-[#FFFDF9] px-1.5 py-1 text-center text-xs font-black text-[#4A3728]"
                />
              </label>
              <label className="flex items-center gap-1">
                行
                <input
                  type="number"
                  min={3}
                  max={14}
                  value={draft.rows}
                  onChange={(event) =>
                    commitDraft(resizeStageDraft(draft, draft.cols, Number(event.target.value)), 'resize')
                  }
                  className="tabular-nums w-14 rounded-lg border-2 border-[#E6CDB2] bg-[#FFFDF9] px-1.5 py-1 text-center text-xs font-black text-[#4A3728]"
                />
              </label>
            </div>
            {selectedBaseOption && (
              <p className="mt-1 text-[10px] font-semibold text-[#9A5B25]">
                当前画笔：{selectedBaseOption.label}
              </p>
            )}
          </div>
        </aside>

        <main className="dessert-scroll flex min-w-0 flex-1 flex-col gap-3 overflow-y-auto rounded-3xl border-3 border-[#E2C7A8] bg-[#FFFDF9]/95 p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-black text-[#4A3728]">战场画布</h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  soundManager.playUiClick();
                  updateSession((prev) => ({ ...prev, showAllRoutes: !prev.showAllRoutes }));
                }}
                className="flex cursor-pointer items-center gap-1 rounded-full border border-[#E6CDB2] bg-[#FFF8EE] px-2.5 py-0.5 text-[10px] font-black text-[#5C3D2E] hover:bg-[#FDEBD2]"
              >
                <Eye className="h-3 w-3" />
                {showAllRoutes ? '显示全部路线' : '仅当前路线'}
              </button>
              <span className="text-[10px] font-bold text-[#9A5B25]">
                {brushMode === 'route'
                  ? '点击加点，拖动圆标调整航点'
                  : '点击或拖动鼠标即可连续绘制'}
              </span>
            </div>
          </div>

          <div className="mx-auto w-full max-w-3xl select-none">
            <div className="relative rounded-2xl border-2 border-[#E6CDB2] bg-[#FFF3E4] p-2 shadow-inner">
              <div className="relative">
                <div
                  ref={gridRef}
                  className="grid gap-0"
                  style={{ gridTemplateColumns: `repeat(${draft.cols}, minmax(0, 1fr))` }}
                >
                  {draft.tiles.map((row, y) =>
                    row.map((tile, x) => {
                      const trait = traitAt(x, y);
                      const device = deviceAt(x, y);
                      const isFocusedCell =
                        focusedTarget?.coords?.x === x && focusedTarget?.coords?.y === y;
                      const handlesHere: {
                        routeIndex: number;
                        pointIndex: number;
                        label: string;
                        color: string;
                        isActiveRoute: boolean;
                      }[] = [];

                      draft.routes.forEach((_route, routeIndex) => {
                        if (!showAllRoutes && routeIndex !== safeActiveRouteIndex) return;
                        const pts = routePreviews[routeIndex]?.controlPoints ?? [];
                        const isActiveRoute = routeIndex === safeActiveRouteIndex;
                        pts.forEach((pt, pointIndex) => {
                          if (pt.x !== x || pt.y !== y) return;
                          const isStart = pointIndex === 0;
                          const isEnd = pointIndex === pts.length - 1;
                          if (!isActiveRoute && !isStart && !isEnd) return;
                          const label = isStart
                            ? `起${routeIndex + 1}`
                            : isEnd
                              ? `终${routeIndex + 1}`
                              : `${pointIndex + 1}`;
                          handlesHere.push({
                            routeIndex,
                            pointIndex,
                            label,
                            color: WORKBENCH_ROUTE_COLORS[routeIndex % WORKBENCH_ROUTE_COLORS.length],
                            isActiveRoute,
                          });
                        });
                      });

                      const traitBadgeClass = trait
                        ? TERRAIN_TRAIT_META[trait.trait].uiBadgeClass
                        : '';

                      return (
                        <div key={`${x}-${y}`} className="p-[2px]">
                          <div
                            role="button"
                            tabIndex={0}
                            data-testid={`grid-cell-${x}-${y}`}
                            data-tile={tile}
                            data-trait={trait?.trait ?? ''}
                            data-device={device?.type ?? ''}
                            title={`(${x}, ${y}) · ${tile}${trait ? ` · ${TERRAIN_TRAIT_META[trait.trait].label}` : ''}${device ? ` · ${device.name}` : ''}`}
                            onMouseDown={(event) => handleCellMouseDown(event, x, y)}
                            onMouseEnter={() => handleCellMouseEnter(x, y)}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault();
                                commitDraft(
                                  syncGroundRouteWaypoints(
                                    applyPaintToStage(draft, x, y, brushMode, selectedTool),
                                  ),
                                );
                              }
                            }}
                            className={`relative flex aspect-square cursor-pointer flex-col items-center justify-center rounded-md border-2 text-[10px] font-black transition-transform hover:scale-[1.03] ${TILE_CELL_CLASS[tile]} ${
                              isFocusedCell ? 'z-20 ring-4 ring-[#E11D48] animate-pulse' : ''
                            }`}
                          >
                            <img src={TILE_ART[tile]} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full rounded-[10px] object-cover" />
                            {TILE_BADGE[tile] && <span className="relative leading-none drop-shadow-[0_1px_1px_white]">{TILE_BADGE[tile]}</span>}
                            {trait && (
                              <>
                                <img src={TRAIT_ART[trait.trait]} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full rounded-[10px] object-cover" />
                                <span
                                  className={`absolute right-0.5 top-0.5 rounded border px-1 text-[8px] font-black ${traitBadgeClass}`}
                                >
                                  {TRAIT_BADGE[trait.trait]}
                                </span>
                              </>
                            )}
                            {handlesHere.map((handle, handleIndex) => {
                              const interactive = showInteractiveHandles || handle.isActiveRoute;
                              const handleCount = handlesHere.length;
                              return (
                                <span
                                  key={`${handle.routeIndex}-${handle.pointIndex}`}
                                  data-testid={`waypoint-handle-${handle.routeIndex}-${handle.pointIndex}`}
                                  style={{
                                    backgroundColor: handle.color,
                                    ...(handleCount > 1
                                      ? { left: `${(handleIndex / handleCount) * 100}%`, width: `${100 / handleCount}%` }
                                      : {}),
                                  }}
                                  title={`拖动调整路线 ${handle.routeIndex + 1} 航点 ${handle.pointIndex + 1}`}
                                  onMouseDown={
                                    interactive
                                      ? (event) =>
                                          handleWaypointMouseDown(
                                            event,
                                            handle.routeIndex,
                                            handle.pointIndex,
                                            x,
                                            y,
                                          )
                                      : undefined
                                  }
                                  className={`absolute ${handleCount === 1 ? 'inset-0' : 'top-0 bottom-0'} z-20 flex items-center justify-center rounded text-[8px] font-black text-white shadow ${
                                    interactive ? 'cursor-grab ring-1 ring-white active:cursor-grabbing' : ''
                                  } ${handleCount > 1 ? 'ring-1 ring-inset ring-white/70' : ''
                                  }`}
                                >
                                  {handle.label}
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      );
                    }),
                  )}
                </div>
                <button
                  type="button"
                  data-testid="workbench-resize-cols"
                  aria-label={`拖拽调整地图列数，当前 ${draft.cols} 列`}
                  title="左右拖拽调整地图宽度"
                  onPointerDown={(event) => startResize(event, 'cols')}
                  className={`absolute -right-3 top-0 bottom-0 z-30 w-4 cursor-col-resize touch-none rounded-r-xl border-2 border-[#E59856] bg-[#FDEBD2] ${resizeGesture?.axis === 'cols' ? 'opacity-100' : 'opacity-60 hover:opacity-100'}`}
                >
                  <span className="mx-auto flex h-full w-1.5 flex-col items-center justify-center gap-0.5 rounded-full bg-[#D97706]">
                    <span className="h-1 w-1 rounded-full bg-white" />
                    <span className="h-1 w-1 rounded-full bg-white" />
                    <span className="h-1 w-1 rounded-full bg-white" />
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="workbench-resize-rows"
                  aria-label={`拖拽调整地图行数，当前 ${draft.rows} 行`}
                  title="上下拖拽调整地图高度"
                  onPointerDown={(event) => startResize(event, 'rows')}
                  className={`absolute -bottom-3 left-0 right-0 z-30 h-4 cursor-row-resize touch-none rounded-b-xl border-2 border-[#E59856] bg-[#FDEBD2] ${resizeGesture?.axis === 'rows' ? 'opacity-100' : 'opacity-60 hover:opacity-100'}`}
                >
                  <span className="my-auto flex h-1.5 w-full flex-row items-center justify-center gap-0.5 rounded-full bg-[#D97706]">
                    <span className="h-1 w-1 rounded-full bg-white" />
                    <span className="h-1 w-1 rounded-full bg-white" />
                    <span className="h-1 w-1 rounded-full bg-white" />
                  </span>
                </button>

                <svg
                  data-testid="workbench-route-overlay"
                  viewBox={`0 0 ${draft.cols} ${draft.rows}`}
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-0 z-10 h-full w-full overflow-visible"
                >
                  <defs>
                    {WORKBENCH_ROUTE_COLORS.map((color, idx) => (
                      <marker
                        key={color}
                        id={`wb-arrow-${idx}`}
                        viewBox="0 0 10 10"
                        refX="6"
                        refY="5"
                        markerWidth="3.2"
                        markerHeight="3.2"
                        orient="auto-start-reverse"
                      >
                        <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill={color} />
                      </marker>
                    ))}
                    <marker
                      id="wb-arrow-blocked"
                      viewBox="0 0 10 10"
                      refX="6"
                      refY="5"
                      markerWidth="3.2"
                      markerHeight="3.2"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#DC2626" />
                    </marker>
                  </defs>
                  {draft.routes.map((route, routeIndex) => {
                    if (!showAllRoutes && routeIndex !== safeActiveRouteIndex) return null;
                    const preview = routePreviews[routeIndex];
                    if (!preview || preview.pathPoints.length < 2) return null;
                    const isActive = routeIndex === safeActiveRouteIndex;
                    const colorIndex = routeIndex % WORKBENCH_ROUTE_COLORS.length;
                    const strokeColor = preview.reachable
                      ? WORKBENCH_ROUTE_COLORS[colorIndex]
                      : '#DC2626';
                    const pointsAttr = preview.pathPoints
                      .map((pt) => `${pt.x + 0.5},${pt.y + 0.5}`)
                      .join(' ');
                    return (
                      <g key={`${route.id}-${routeIndex}`} opacity={isActive ? 0.95 : 0.6}>
                        <polyline
                          points={pointsAttr}
                          fill="none"
                          stroke="#FFFDF9"
                          strokeWidth={isActive ? 0.22 : 0.15}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          opacity={0.75}
                        />
                        <polyline
                          data-route-id={route.id}
                          data-reachable={String(preview.reachable)}
                          points={pointsAttr}
                          fill="none"
                          stroke={strokeColor}
                          strokeWidth={isActive ? 0.13 : 0.08}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeDasharray={
                            !preview.reachable || preview.isAirRoute ? '0.22 0.14' : undefined
                          }
                          markerEnd={
                            preview.reachable
                              ? `url(#wb-arrow-${colorIndex})`
                              : 'url(#wb-arrow-blocked)'
                          }
                        />
                        {preview.controlPoints.map((pt, ptIdx) => (
                          <circle
                            key={`${route.id}-pt-${ptIdx}`}
                            cx={pt.x + 0.5}
                            cy={pt.y + 0.5}
                            r={isActive ? 0.13 : 0.09}
                            fill={strokeColor}
                            stroke="#FFFDF9"
                            strokeWidth={0.04}
                          />
                        ))}
                      </g>
                    );
                  })}
                </svg>
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10">
                  {(draft.initialDevices ?? []).map((device) => (
                    <span
                      key={`${device.id}-${device.gridX}-${device.gridY}`}
                      className="absolute"
                      style={{
                        left: `${((device.gridX + 0.5) / draft.cols) * 100}%`,
                        top: `${((device.gridY + 0.5) / draft.rows) * 100}%`,
                        width: `${100 / draft.cols}%`,
                        height: `${100 / draft.rows}%`,
                        transform: draft.tiles[device.gridY]?.[device.gridX] === 'high' ? 'translateY(-6px)' : undefined,
                      }}
                    >
                      <WorkbenchDeviceArt type={device.type} />
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-1">
            <div className="mb-1.5 flex items-center justify-between">
              <h3 className="text-[11px] font-black text-[#8C6D56]">
                实时校验问题（{validation.issues.length}）
              </h3>
              {focusedTarget && (
                <button
                  type="button"
                  onClick={() => setFocusedTarget(null)}
                  className="flex cursor-pointer items-center gap-1 rounded-full bg-[#FFE4E6] px-2 py-0.5 text-[10px] font-black text-[#9F1239]"
                >
                  已定位：{focusedTarget.label}
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
            <IssueList
              issues={validation.issues}
              onSelectIssue={(issue) => handleFocusTarget(resolveValidationIssueTarget(issue, draft))}
            />
          </div>
        </main>

        <aside className="dessert-scroll flex w-88 shrink-0 flex-col gap-3 overflow-y-auto rounded-3xl border-3 border-[#E2C7A8] bg-[#FFFDF9]/95 p-4 shadow-sm">
          <div className="grid grid-cols-4 gap-1">
            {(
              [
                { id: 'basic', label: '基本参数' },
                { id: 'routes', label: '路线编辑' },
                { id: 'spawns', label: '波次时间轴' },
                { id: 'challenge', label: '突袭词条' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  soundManager.playUiClick();
                  setInspectorTab(tab.id);
                }}
                className={`dessert-chip-pill cursor-pointer rounded-xl border-2 px-1.5 py-1.5 text-[10px] font-black ${
                  inspectorTab === tab.id
                    ? 'border-[#D97706] bg-[#FDEBD2] text-[#5C3D2E]'
                    : 'border-[#E6CDB2] bg-[#FFF8EE] text-[#8C6D56]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className={inspectorTab === 'basic' ? 'block' : 'hidden'}>
            <BasicInspectorSection
              draft={draft}
              focusedTarget={focusedTarget}
              onCommitStage={commitDraft}
              onFocusCoords={(coords, label) => setFocusedTarget({ coords, label })}
            />
          </div>

          <div className={inspectorTab === 'routes' ? 'block' : 'hidden'}>
            <RouteEditorSection
              draft={draft}
              activeRouteIndex={safeActiveRouteIndex}
              focusedTarget={focusedTarget}
              onSelectRoute={setActiveRouteIndex}
              onCommitStage={commitDraft}
            />
          </div>

          <div className={inspectorTab === 'spawns' ? 'block' : 'hidden'}>
            <WaveTimelineSection
              draft={draft}
              focusedTarget={focusedTarget}
              onCommitStage={commitDraft}
              onSelectWaveAnchor={(anchorId) => {
                const isChallenge = anchorId.startsWith('challenge-spawn-');
                handleFocusTarget({
                  tab: isChallenge ? 'challenge' : 'spawns',
                  anchorId,
                  label: anchorId,
                });
              }}
            />
          </div>

          <div className={inspectorTab === 'challenge' ? 'block' : 'hidden'}>
            <ChallengeInspectorSection
              draft={draft}
              focusedTarget={focusedTarget}
              onCommitStage={commitDraft}
            />
          </div>
        </aside>
      </div>

      {jsonOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#3B2116]/50 p-6 backdrop-blur-sm">
          <div className="flex w-full max-w-2xl flex-col gap-3 rounded-3xl border-3 border-[#E2C7A8] bg-[#FFFDF9] p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black text-[#4A3728]">关卡 JSON 导入 / 导出</h2>
              <button
                type="button"
                onClick={() => setJsonOpen(false)}
                className="cursor-pointer rounded-full bg-[#FDEBD2] px-2.5 py-0.5 text-xs font-black text-[#9A5B25]"
              >
                关闭
              </button>
            </div>
            <textarea
              value={jsonText}
              onChange={(event) => setJsonText(event.target.value)}
              rows={15}
              spellCheck={false}
              className="dessert-scroll w-full resize-none rounded-2xl border-2 border-[#E6CDB2] bg-[#FFF8EE] p-3 font-mono text-[11px] text-[#4A3728] outline-none focus:border-[#E59856]"
            />
            {importIssues && <IssueList issues={importIssues} />}
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleReadJsonFile}
              className="hidden"
            />
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="dessert-chip-pill mr-auto flex cursor-pointer items-center gap-1 rounded-xl border-2 border-[#E2C7A8] bg-[#FFF8EC] px-3 py-1.5 text-xs font-black text-[#5C3D2E]"
              >
                <FolderOpen className="h-3.5 w-3.5" /> 读取本地 .json
              </button>
              <button
                type="button"
                onClick={downloadJsonFile}
                className="dessert-chip-pill flex cursor-pointer items-center gap-1 rounded-xl border-2 border-[#E2C7A8] bg-[#FFF8EC] px-3 py-1.5 text-xs font-black text-[#5C3D2E]"
              >
                <Download className="h-3.5 w-3.5" /> 下载 .json
              </button>
              <button
                type="button"
                onClick={copyJson}
                className="dessert-chip-pill cursor-pointer rounded-xl border-2 border-[#E59856] bg-[#FFF8EC] px-3 py-1.5 text-xs font-black text-[#5C3D2E]"
              >
                {copiedJson ? '已复制 ✓' : '复制 JSON'}
              </button>
              <button
                type="button"
                onClick={applyImport}
                className="dessert-btn-jelly cursor-pointer rounded-xl border-2 border-[#D97706] bg-gradient-to-r from-[#FEF08A] to-[#FAD6A5] px-4 py-1.5 text-xs font-black text-[#5C3D2E]"
              >
                校验并导入
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
