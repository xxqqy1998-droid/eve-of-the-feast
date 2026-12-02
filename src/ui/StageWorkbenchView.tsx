import { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Plus,
  Save,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { soundManager } from '../audio/SoundManager';
import { ENEMIES } from '../data/enemies';
import type { GameSaveData } from '../data/saveStore';
import {
  createEmptyStageTemplate,
  exportStageJson,
  importStageJson,
  validateStageDef,
} from '../data/stageEditor';
import { DEFAULT_COST_REGEN_PER_SEC } from '../data/stageRules';
import type {
  BattlefieldDeviceType,
  EnemyRoute,
  GridPos,
  SpawnWaveItem,
  StageDef,
  StageValidationIssue,
  TerrainTraitType,
  TileType,
} from '../data/types';

export interface StageWorkbenchViewProps {
  saveData: GameSaveData;
  onSaveCustomStage: (stage: StageDef) => void;
  onDeleteCustomStage: (stageId: string) => void;
  onPlaytestStage: (stage: StageDef) => void;
  onBack: () => void;
}

type BrushMode = 'base' | 'terrain' | 'device';
type InspectorTab = 'basic' | 'routes' | 'spawns';

const KNOWN_ENEMY_IDS = new Set(ENEMIES.map(({ id }) => id));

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

const DEVICE_DEFS: Record<BattlefieldDeviceType, { name: string; description: string }> = {
  preset_crate: { name: '预设路障箱', description: '改道或阻隔敌人行进的障碍物，需保持路线连通。' },
  candy_bomb: { name: '糖果炸弹', description: '消耗费用主动引爆，对半径内敌人造成真实伤害并眩晕。' },
  gramophone: { name: '留声机', description: '相邻干员持续充能接管后，可自动向敌人发射法术音波。' },
  supply_station: { name: '甜点补给站', description: '周期性为周围干员回血并回复技能 SP。' },
  geothermal_valve: { name: '地热泄压阀门', description: '消耗费用喷出冷冽白汽：范围真实伤害、熄灭灼烧，并强行打断高压领域、将其打入过热虚弱。' },
};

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

const DEVICE_BADGE = Object.fromEntries(
  DEVICES.filter((entry) => entry.type !== 'remove').map((entry) => [entry.type, entry.badge]),
) as Record<BattlefieldDeviceType, string>;

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function fieldClass(): string {
  return 'w-full rounded-xl border-2 border-[#E6CDB2] bg-[#FFFDF9] px-2.5 py-1.5 text-xs font-bold text-[#4A3728] outline-none focus:border-[#E59856]';
}

function IssueList({ issues }: { issues: StageValidationIssue[] }) {
  if (issues.length === 0) {
    return (
      <p className="rounded-xl bg-[#ECFDF5] px-3 py-2 text-[11px] font-black text-[#047857]">
        校验通过 ✓ 当前关卡可以保存并实机试玩
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-1.5">
      {issues.map((issue, index) => (
        <div
          key={`${issue.code}-${index}`}
          className={`rounded-xl border px-3 py-1.5 text-[11px] font-semibold ${
            issue.severity === 'error'
              ? 'border-[#FCA5A5] bg-[#FEF2F2] text-[#B91C1C]'
              : 'border-[#FCD34D] bg-[#FFFBEB] text-[#B45309]'
          }`}
        >
          <span className="mr-1 font-black">[{issue.severity === 'error' ? '错误' : '警告'}]</span>
          <span className="font-black">{issue.code}</span>
          <span className="ml-1">{issue.message}</span>
          {issue.coords && (
            <span className="ml-1 font-bold opacity-80">
              (x:{issue.coords.x}, y:{issue.coords.y})
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

export function StageWorkbenchView({
  saveData,
  onSaveCustomStage,
  onDeleteCustomStage,
  onPlaytestStage,
  onBack,
}: StageWorkbenchViewProps) {
  const [draft, setDraft] = useState<StageDef>(() => {
    const existing = saveData.customStages[0];
    return existing ? structuredClone(existing) : createEmptyStageTemplate();
  });
  const [brushMode, setBrushMode] = useState<BrushMode>('base');
  const [selectedTool, setSelectedTool] = useState<string>('ground');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('basic');
  const [jsonOpen, setJsonOpen] = useState(false);
  const [jsonText, setJsonText] = useState('');
  const [importIssues, setImportIssues] = useState<StageValidationIssue[] | null>(null);
  const paintingRef = useRef(false);

  const validation = useMemo(() => validateStageDef(draft, KNOWN_ENEMY_IDS), [draft]);
  const errorCount = validation.issues.filter(({ severity }) => severity === 'error').length;

  const patchDraft = (updates: Partial<StageDef>) => setDraft((prev) => ({ ...prev, ...updates }));
  const patchNumber = (
    key: 'initialCost' | 'maxCost' | 'costRegenPerSec' | 'initialLife' | 'deploymentLimit' | 'initialCrateStock',
    value: number | undefined,
  ) => setDraft((prev) => ({ ...prev, [key]: value }));

  const selectMode = (mode: BrushMode) => {
    soundManager.playUiClick();
    setBrushMode(mode);
    setSelectedTool(mode === 'base' ? 'ground' : mode === 'terrain' ? 'atk_icing' : 'preset_crate');
  };

  const resizeDraft = (cols: number, rows: number) => {
    const nextCols = clamp(cols, 4, 16);
    const nextRows = clamp(rows, 3, 10);
    setDraft((prev) => {
      const tiles = Array.from({ length: nextRows }, (_, y) =>
        Array.from({ length: nextCols }, (_, x) => prev.tiles[y]?.[x] ?? 'ground'),
      );
      return {
        ...prev,
        cols: nextCols,
        rows: nextRows,
        tiles,
        terrainTraits: prev.terrainTraits?.filter((trait) => trait.x < nextCols && trait.y < nextRows),
        initialDevices: prev.initialDevices?.filter(
          (device) => device.gridX < nextCols && device.gridY < nextRows,
        ),
      };
    });
  };

  const paintCell = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= draft.cols || y >= draft.rows) return;
    setDraft((prev) => {
      if (brushMode === 'base') {
        const tiles = prev.tiles.map((row, rowY) =>
          row.map((tile, colX) => (rowY === y && colX === x ? (selectedTool as TileType) : tile)),
        );
        return { ...prev, tiles };
      }
      if (brushMode === 'terrain') {
        const trait = selectedTool as TerrainTraitType | 'clear';
        const others = (prev.terrainTraits ?? []).filter((entry) => !(entry.x === x && entry.y === y));
        return {
          ...prev,
          terrainTraits: trait === 'clear' ? others : [...others, { x, y, trait }],
        };
      }
      const device = selectedTool as BattlefieldDeviceType | 'remove';
      const others = (prev.initialDevices ?? []).filter(
        (entry) => !(entry.gridX === x && entry.gridY === y),
      );
      if (device === 'remove') return { ...prev, initialDevices: others };
      const meta = DEVICE_DEFS[device];
      return {
        ...prev,
        initialDevices: [
          ...others,
          {
            id: `${device}-${x}-${y}`,
            type: device,
            name: meta.name,
            description: meta.description,
            gridX: x,
            gridY: y,
          },
        ],
      };
    });
  };

  const startPaint = (x: number, y: number) => {
    paintingRef.current = true;
    paintCell(x, y);
  };

  const continuePaint = (x: number, y: number) => {
    if (paintingRef.current) paintCell(x, y);
  };

  const stopPaint = () => {
    paintingRef.current = false;
  };

  const loadStage = (stageId: string) => {
    const stage = saveData.customStages.find((entry) => entry.id === stageId);
    if (!stage) return;
    soundManager.playUiClick();
    setDraft(structuredClone(stage));
    setImportIssues(null);
  };

  const createBlankStage = () => {
    soundManager.playUiClick();
    setDraft(
      createEmptyStageTemplate(
        `custom-${Date.now()}`,
        `CUSTOM-${String(saveData.customStages.length + 1).padStart(2, '0')}`,
      ),
    );
    setImportIssues(null);
  };

  const isSavedStage = saveData.customStages.some(({ id }) => id === draft.id);

  const deleteStage = () => {
    if (!isSavedStage) return;
    soundManager.playUiClick();
    onDeleteCustomStage(draft.id);
    const remaining = saveData.customStages.filter(({ id }) => id !== draft.id);
    setDraft(remaining[0] ? structuredClone(remaining[0]) : createEmptyStageTemplate());
    setImportIssues(null);
  };

  const openJson = () => {
    soundManager.playUiClick();
    setJsonText(exportStageJson(draft));
    setImportIssues(null);
    setJsonOpen(true);
  };

  const applyImport = () => {
    soundManager.playUiClick();
    const result = importStageJson(jsonText, KNOWN_ENEMY_IDS);
    if (result.ok) {
      setDraft(structuredClone(result.stage));
      setImportIssues(null);
      setJsonOpen(false);
    } else {
      setImportIssues(result.issues);
    }
  };

  const copyJson = () => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    void navigator.clipboard.writeText(jsonText).catch(() => undefined);
  };

  const updateRoute = (index: number, updates: Partial<EnemyRoute>) => {
    setDraft((prev) => ({
      ...prev,
      routes: prev.routes.map((route, routeIdx) => (routeIdx === index ? { ...route, ...updates } : route)),
    }));
  };

  const updateWaypoint = (routeIdx: number, pointIdx: number, axis: 'x' | 'y', value: number) => {
    setDraft((prev) => ({
      ...prev,
      routes: prev.routes.map((route, index) => {
        if (index !== routeIdx) return route;
        const limit = axis === 'x' ? prev.cols - 1 : prev.rows - 1;
        return {
          ...route,
          waypoints: route.waypoints.map((point, pointIndex) =>
            pointIndex === pointIdx ? ({ ...point, [axis]: clamp(value, 0, limit) } as GridPos) : point,
          ),
        };
      }),
    }));
  };

  const addRoute = () => {
    setDraft((prev) => {
      const index = prev.routes.length + 1;
      const mid = Math.floor(prev.rows / 2);
      return {
        ...prev,
        routes: [
          ...prev.routes,
          {
            id: `route-${index}`,
            label: `路线 ${index}`,
            isAirRoute: false,
            waypoints: [
              { x: 0, y: mid },
              { x: Math.max(1, prev.cols - 1), y: mid },
            ],
          },
        ],
      };
    });
  };

  const removeRoute = (index: number) => {
    setDraft((prev) => ({ ...prev, routes: prev.routes.filter((_, routeIdx) => routeIdx !== index) }));
  };

  const addWaypoint = (routeIdx: number) => {
    setDraft((prev) => ({
      ...prev,
      routes: prev.routes.map((route, index) => {
        if (index !== routeIdx) return route;
        const last = route.waypoints[route.waypoints.length - 1] ?? { x: 0, y: 0 };
        return { ...route, waypoints: [...route.waypoints, { ...last }] };
      }),
    }));
  };

  const removeWaypoint = (routeIdx: number, pointIdx: number) => {
    setDraft((prev) => ({
      ...prev,
      routes: prev.routes.map((route, index) => {
        if (index !== routeIdx || route.waypoints.length <= 2) return route;
        return { ...route, waypoints: route.waypoints.filter((_, ptIdx) => ptIdx !== pointIdx) };
      }),
    }));
  };

  const updateSpawn = (index: number, updates: Partial<SpawnWaveItem>) => {
    setDraft((prev) => ({
      ...prev,
      spawns: prev.spawns.map((spawn, spawnIdx) => (spawnIdx === index ? { ...spawn, ...updates } : spawn)),
    }));
  };

  const addSpawn = () => {
    setDraft((prev) => ({
      ...prev,
      spawns: [
        ...prev.spawns,
        {
          id: `wave-${prev.spawns.length + 1}`,
          enemyId: ENEMIES[0].id,
          routeId: prev.routes[0]?.id ?? '',
          startTime: 0,
          count: 1,
          interval: 1,
        },
      ],
    }));
  };

  const removeSpawn = (index: number) => {
    setDraft((prev) => ({ ...prev, spawns: prev.spawns.filter((_, spawnIdx) => spawnIdx !== index) }));
  };

  const traitAt = (x: number, y: number) =>
    draft.terrainTraits?.find((entry) => entry.x === x && entry.y === y);
  const deviceAt = (x: number, y: number) =>
    draft.initialDevices?.find((entry) => entry.gridX === x && entry.gridY === y);

  const routeMarkers = (x: number, y: number) => {
    const markers: { key: string; label: string; className: string }[] = [];
    draft.routes.forEach((route, index) => {
      const first = route.waypoints[0];
      const last = route.waypoints[route.waypoints.length - 1];
      if (first && first.x === x && first.y === y) {
        markers.push({ key: `s-${route.id}`, label: `起${index + 1}`, className: 'bg-[#FB7185] text-white' });
      }
      if (last && last.x === x && last.y === y) {
        markers.push({ key: `e-${route.id}`, label: `终${index + 1}`, className: 'bg-[#38BDF8] text-white' });
      }
    });
    return markers;
  };

  const selectedOption = BASE_TILES.find((entry) => entry.type === selectedTool);

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-gradient-to-b from-[#FFF9F0] to-[#F7E3CC] text-[#4A3728]">
      <header className="dessert-topbar flex flex-wrap items-center justify-between gap-3 px-5 py-3 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              soundManager.playUiClick();
              onBack();
            }}
            className="dessert-chip-pill flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-[#E2C7A8] bg-[#FFF8EC] px-3.5 py-1.5 text-xs font-extrabold text-[#5C3D2E] hover:bg-[#FDEBD2]"
          >
            <ArrowLeft className="h-4 w-4" />
            返回大厅
          </button>
          <div>
            <h1 className="text-lg font-black text-[#4A3728]">甜品工坊 · 关卡设计台</h1>
            <p className="text-[11px] font-medium text-[#8C6D56]">绘制地形、编辑路线与波次，一键保存试玩</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {validation.valid ? (
            <span className="flex items-center gap-1 rounded-full border border-[#86EFAC] bg-[#ECFDF5] px-3 py-1 text-xs font-black text-[#047857]">
              <CheckCircle2 className="h-3.5 w-3.5" /> 校验通过 ✓
            </span>
          ) : (
            <span className="flex items-center gap-1 rounded-full border border-[#FCA5A5] bg-[#FEF2F2] px-3 py-1 text-xs font-black text-[#B91C1C]">
              <XCircle className="h-3.5 w-3.5" /> 错误 ×{errorCount}
            </span>
          )}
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
            onClick={() => {
              soundManager.playUiClick();
              onSaveCustomStage(draft);
            }}
            className="dessert-btn-jelly flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-[#D97706] bg-[#FDEBD2] px-3 py-1.5 text-xs font-black text-[#5C3D2E] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Save className="h-3.5 w-3.5" /> 保存到工坊
          </button>
          <button
            type="button"
            disabled={!validation.valid}
            onClick={() => {
              soundManager.playUiClick();
              onPlaytestStage(draft);
            }}
            className="dessert-btn-jelly dessert-btn-shine flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-[#D97706] bg-gradient-to-r from-[#FEF08A] to-[#FAD6A5] px-3 py-1.5 text-xs font-black text-[#5C3D2E] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Upload className="h-3.5 w-3.5" /> 一键实机试玩
          </button>
          {isSavedStage && (
            <button
              type="button"
              onClick={deleteStage}
              className="dessert-chip-pill flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-[#FCA5A5] bg-[#FFF5F5] px-3 py-1.5 text-xs font-black text-[#B91C1C]"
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
        <button
          type="button"
          onClick={createBlankStage}
          className="dessert-chip-pill flex cursor-pointer items-center gap-1 rounded-full border-2 border-[#E59856] bg-[#FFF8EC] px-3 py-1 text-[11px] font-black text-[#5C3D2E]"
        >
          <Plus className="h-3 w-3" /> 新建空白模板
        </button>
        <span className="ml-auto rounded-full bg-[#FFF8EC] px-3 py-1 text-[11px] font-black text-[#9A5B25]">
          {draft.cols} × {draft.rows} 格 · 路线 {draft.routes.length} · 波次 {draft.spawns.length}
        </span>
      </div>

      <div className="dessert-scroll mx-auto flex w-full max-w-[1500px] flex-1 gap-4 overflow-hidden px-5 pb-5">
        <aside className="dessert-scroll flex w-64 shrink-0 flex-col gap-3 overflow-y-auto rounded-3xl border-3 border-[#E2C7A8] bg-[#FFFDF9]/95 p-4 shadow-sm">
          <div className="flex flex-col gap-1.5">
            {([
              { id: 'base', label: '基础地块' },
              { id: 'terrain', label: '地形特性' },
              { id: 'device', label: '战场装置' },
            ] as const).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => selectMode(mode.id)}
                className={`dessert-chip-pill cursor-pointer rounded-xl border-2 px-3 py-1.5 text-xs font-black ${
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
                <span className="h-3 w-3 shrink-0 rounded-sm border border-[#8C6D56]/40" />
                {tile.label}
              </button>
            ))}
          </div>

          <div className={brushMode === 'terrain' ? 'flex flex-col gap-1.5' : 'hidden'}>
            {TERRAIN_TRAITS.map((trait) => (
              <button
                key={trait.type}
                type="button"
                onClick={() => setSelectedTool(trait.type)}
                className={`flex cursor-pointer items-center justify-between rounded-xl border-2 px-2.5 py-1.5 text-left text-[11px] font-black text-[#4A3728] ${
                  selectedTool === trait.type
                    ? 'border-[#7E22CE] bg-[#F3E8FF]'
                    : 'border-[#E6CDB2] bg-[#FFF8EE]'
                }`}
              >
                <span>{trait.label}</span>
                <span className="rounded bg-[#FDEBD2] px-1.5 text-[10px] text-[#9A5B25]">{trait.badge}</span>
              </button>
            ))}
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
                <span className="rounded bg-[#FDEBD2] px-1.5 text-[10px] text-[#9A5B25]">{device.badge}</span>
              </button>
            ))}
          </div>

          <div className="mt-1 border-t-2 border-[#F3E1CC] pt-2">
            <div className="mb-1.5 text-[11px] font-black text-[#8C6D56]">地图尺寸调整</div>
            <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-[#8C6D56]">
              <label className="flex items-center gap-1">
                列
                <input
                  type="number"
                  min={4}
                  max={16}
                  value={draft.cols}
                  onChange={(event) => resizeDraft(Number(event.target.value), draft.rows)}
                  className="tabular-nums w-14 rounded-lg border-2 border-[#E6CDB2] bg-[#FFFDF9] px-1.5 py-1 text-center text-xs font-black text-[#4A3728]"
                />
              </label>
              <label className="flex items-center gap-1">
                行
                <input
                  type="number"
                  min={3}
                  max={10}
                  value={draft.rows}
                  onChange={(event) => resizeDraft(draft.cols, Number(event.target.value))}
                  className="tabular-nums w-14 rounded-lg border-2 border-[#E6CDB2] bg-[#FFFDF9] px-1.5 py-1 text-center text-xs font-black text-[#4A3728]"
                />
              </label>
            </div>
            {selectedOption && (
              <p className="mt-1 text-[10px] font-semibold text-[#9A5B25]">当前画笔：{selectedOption.label}</p>
            )}
          </div>
        </aside>

        <main className="dessert-scroll flex min-w-0 flex-1 flex-col gap-3 overflow-y-auto rounded-3xl border-3 border-[#E2C7A8] bg-[#FFFDF9]/95 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black text-[#4A3728]">战场画布</h2>
            <span className="text-[10px] font-bold text-[#9A5B25]">点击或拖动鼠标即可绘制</span>
          </div>
          <div
            className="mx-auto w-full max-w-3xl select-none"
            onMouseUp={stopPaint}
            onMouseLeave={stopPaint}
          >
            <div
              className="grid gap-1 rounded-2xl border-2 border-[#E6CDB2] bg-[#FFF3E4] p-2 shadow-inner"
              style={{ gridTemplateColumns: `repeat(${draft.cols}, minmax(0, 1fr))` }}
            >
              {draft.tiles.map((row, y) =>
                row.map((tile, x) => {
                  const trait = traitAt(x, y);
                  const device = deviceAt(x, y);
                  const markers = routeMarkers(x, y);
                  return (
                    <div
                      key={`${x}-${y}`}
                      role="button"
                      tabIndex={0}
                      title={`(${x}, ${y}) · ${tile}`}
                      onMouseDown={() => startPaint(x, y)}
                      onMouseEnter={() => continuePaint(x, y)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') paintCell(x, y);
                      }}
                      className={`relative flex aspect-square cursor-pointer flex-col items-center justify-center rounded-md border-2 text-[10px] font-black transition-transform hover:scale-[1.03] ${TILE_CELL_CLASS[tile]}`}
                    >
                      {TILE_BADGE[tile] && <span className="leading-none">{TILE_BADGE[tile]}</span>}
                      {trait && (
                        <span className="absolute right-0.5 top-0.5 rounded bg-[#F3E8FF] px-1 text-[8px] font-black text-[#6B21A8]">
                          {TRAIT_BADGE[trait.trait]}
                        </span>
                      )}
                      {device && (
                        <span className="absolute bottom-0.5 right-0.5 rounded bg-[#CCFBF1] px-1 text-[8px] font-black text-[#0F766E]">
                          {DEVICE_BADGE[device.type]}
                        </span>
                      )}
                      {markers.map((marker) => (
                        <span
                          key={marker.key}
                          className={`absolute left-0.5 top-0.5 rounded px-0.5 text-[7px] font-black ${marker.className}`}
                        >
                          {marker.label}
                        </span>
                      ))}
                    </div>
                  );
                }),
              )}
            </div>
          </div>

          <div className="mt-1">
            <h3 className="mb-1.5 text-[11px] font-black text-[#8C6D56]">
              实时校验问题（{validation.issues.length}）
            </h3>
            <IssueList issues={validation.issues} />
          </div>
        </main>

        <aside className="dessert-scroll flex w-88 shrink-0 flex-col gap-3 overflow-y-auto rounded-3xl border-3 border-[#E2C7A8] bg-[#FFFDF9]/95 p-4 shadow-sm">
          <div className="flex gap-1.5">
            {([
              { id: 'basic', label: '基本参数' },
              { id: 'routes', label: '路线编辑' },
              { id: 'spawns', label: '波次时间轴' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  soundManager.playUiClick();
                  setInspectorTab(tab.id);
                }}
                className={`dessert-chip-pill flex-1 cursor-pointer rounded-xl border-2 px-2 py-1.5 text-[11px] font-black ${
                  inspectorTab === tab.id
                    ? 'border-[#D97706] bg-[#FDEBD2] text-[#5C3D2E]'
                    : 'border-[#E6CDB2] bg-[#FFF8EE] text-[#8C6D56]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className={inspectorTab === 'basic' ? 'flex flex-col gap-2' : 'hidden'}>
            <label className="flex flex-col gap-0.5 text-[10px] font-black text-[#8C6D56]">
              关卡代号 code
              <input value={draft.code} onChange={(event) => patchDraft({ code: event.target.value })} className={fieldClass()} />
            </label>
            <label className="flex flex-col gap-0.5 text-[10px] font-black text-[#8C6D56]">
              关卡名称 name
              <input value={draft.name} onChange={(event) => patchDraft({ name: event.target.value })} className={fieldClass()} />
            </label>
            <label className="flex flex-col gap-0.5 text-[10px] font-black text-[#8C6D56]">
              副标题 subtitle
              <input value={draft.subtitle} onChange={(event) => patchDraft({ subtitle: event.target.value })} className={fieldClass()} />
            </label>
            <label className="flex flex-col gap-0.5 text-[10px] font-black text-[#8C6D56]">
              关卡描述 description
              <textarea
                value={draft.description}
                rows={2}
                onChange={(event) => patchDraft({ description: event.target.value })}
                className={fieldClass()}
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              {([
                ['initialCost', '初始费用'],
                ['maxCost', '费用上限'],
                ['costRegenPerSec', '每秒回费'],
                ['initialLife', '初始生命'],
                ['deploymentLimit', '部署上限'],
                ['initialCrateStock', '路障箱库存'],
              ] as const).map(([key, label]) => (
                <label key={key} className="flex flex-col gap-0.5 text-[10px] font-black text-[#8C6D56]">
                  {label}
                  <input
                    type="number"
                    value={draft[key] ?? (key === 'costRegenPerSec' ? '' : 0)}
                    placeholder={key === 'costRegenPerSec' ? String(DEFAULT_COST_REGEN_PER_SEC) : undefined}
                    step={key === 'costRegenPerSec' ? 'any' : 1}
                    onChange={(event) => patchNumber(key, key === 'costRegenPerSec' && !event.target.value
                      ? undefined : Number(event.target.value))}
                    className={fieldClass()}
                  />
                </label>
              ))}
            </div>
          </div>

          <div className={inspectorTab === 'routes' ? 'flex flex-col gap-2' : 'hidden'}>
            {draft.routes.map((route, index) => (
              <div key={`${route.id}-${index}`} className="rounded-2xl border-2 border-[#F3E1CC] bg-[#FFF8EE] p-2.5">
                <div className="mb-1.5 flex items-center gap-2">
                  <span className="rounded bg-[#FAD6A5] px-1.5 text-[10px] font-black text-[#5C3D2E]">
                    路线 {index + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeRoute(index)}
                    className="ml-auto cursor-pointer text-[10px] font-black text-[#B91C1C]"
                  >
                    删除
                  </button>
                </div>
                <div className="flex flex-col gap-1.5">
                  <input
                    value={route.id}
                    onChange={(event) => updateRoute(index, { id: event.target.value })}
                    className={fieldClass()}
                  />
                  <input
                    value={route.label}
                    onChange={(event) => updateRoute(index, { label: event.target.value })}
                    className={fieldClass()}
                  />
                  <label className="flex items-center gap-1.5 text-[10px] font-black text-[#8C6D56]">
                    <input
                      type="checkbox"
                      checked={route.isAirRoute}
                      onChange={(event) => updateRoute(index, { isAirRoute: event.target.checked })}
                    />
                    空中路线
                  </label>
                  {route.waypoints.map((point, pointIndex) => (
                    <div key={pointIndex} className="flex items-center gap-1.5">
                      <span className="w-8 text-[10px] font-bold text-[#8C6D56]">点{pointIndex + 1}</span>
                      <input
                        type="number"
                        min={0}
                        max={draft.cols - 1}
                        value={point.x}
                        onChange={(event) => updateWaypoint(index, pointIndex, 'x', Number(event.target.value))}
                        className="tabular-nums w-14 rounded-lg border-2 border-[#E6CDB2] bg-[#FFFDF9] px-1 py-0.5 text-center text-[11px] font-black text-[#4A3728]"
                      />
                      <input
                        type="number"
                        min={0}
                        max={draft.rows - 1}
                        value={point.y}
                        onChange={(event) => updateWaypoint(index, pointIndex, 'y', Number(event.target.value))}
                        className="tabular-nums w-14 rounded-lg border-2 border-[#E6CDB2] bg-[#FFFDF9] px-1 py-0.5 text-center text-[11px] font-black text-[#4A3728]"
                      />
                      <button
                        type="button"
                        disabled={route.waypoints.length <= 2}
                        onClick={() => removeWaypoint(index, pointIndex)}
                        className="cursor-pointer text-[10px] font-black text-[#B91C1C] disabled:opacity-40"
                      >
                        移除
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => addWaypoint(index)}
                    className="dessert-chip-pill self-start cursor-pointer rounded-lg border-2 border-[#E59856] bg-[#FFFDF9] px-2 py-0.5 text-[10px] font-black text-[#5C3D2E]"
                  >
                    + 航点
                  </button>
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={addRoute}
              className="dessert-chip-pill flex cursor-pointer items-center justify-center gap-1 rounded-xl border-2 border-dashed border-[#E59856] px-3 py-1.5 text-[11px] font-black text-[#9A5B25]"
            >
              <Plus className="h-3 w-3" /> 添加路线
            </button>
          </div>

          <div className={inspectorTab === 'spawns' ? 'flex flex-col gap-2' : 'hidden'}>
            {draft.spawns.map((spawn, index) => (
              <div key={`${spawn.id}-${index}`} className="rounded-2xl border-2 border-[#F3E1CC] bg-[#FFF8EE] p-2.5">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="rounded bg-[#FAD6A5] px-1.5 text-[10px] font-black text-[#5C3D2E]">
                    波次 {index + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeSpawn(index)}
                    className="cursor-pointer text-[10px] font-black text-[#B91C1C]"
                  >
                    删除
                  </button>
                </div>
                <div className="flex flex-col gap-1.5">
                  <select
                    value={spawn.enemyId}
                    onChange={(event) => updateSpawn(index, { enemyId: event.target.value })}
                    className={fieldClass()}
                  >
                    {ENEMIES.map((enemy) => (
                      <option key={enemy.id} value={enemy.id}>
                        {enemy.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={spawn.routeId}
                    onChange={(event) => updateSpawn(index, { routeId: event.target.value })}
                    className={fieldClass()}
                  >
                    {draft.routes.map((route) => (
                      <option key={route.id} value={route.id}>
                        {route.label || route.id}
                      </option>
                    ))}
                  </select>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([
                      ['startTime', '起始'],
                      ['count', '数量'],
                      ['interval', '间隔'],
                    ] as const).map(([key, label]) => (
                      <label key={key} className="flex flex-col gap-0.5 text-[10px] font-black text-[#8C6D56]">
                        {label}
                        <input
                          type="number"
                          min={key === 'count' ? 1 : 0}
                          step={key === 'interval' ? 0.1 : 1}
                          value={spawn[key]}
                          onChange={(event) =>
                            updateSpawn(index, { [key]: Number(event.target.value) } as Partial<SpawnWaveItem>)
                          }
                          className={fieldClass()}
                        />
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={addSpawn}
              className="dessert-chip-pill flex cursor-pointer items-center justify-center gap-1 rounded-xl border-2 border-dashed border-[#E59856] px-3 py-1.5 text-[11px] font-black text-[#9A5B25]"
            >
              <Plus className="h-3 w-3" /> 添加波次
            </button>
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
              rows={16}
              spellCheck={false}
              className="dessert-scroll w-full resize-none rounded-2xl border-2 border-[#E6CDB2] bg-[#FFF8EE] p-3 font-mono text-[11px] text-[#4A3728] outline-none focus:border-[#E59856]"
            />
            {importIssues && <IssueList issues={importIssues} />}
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={copyJson}
                className="dessert-chip-pill cursor-pointer rounded-xl border-2 border-[#E59856] bg-[#FFF8EC] px-3 py-1.5 text-xs font-black text-[#5C3D2E]"
              >
                复制 JSON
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
