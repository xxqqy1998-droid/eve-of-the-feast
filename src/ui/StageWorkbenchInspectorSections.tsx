import { type PointerEvent, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Copy, Crosshair, Flame, GripVertical, Plus, Trash2 } from 'lucide-react';
import { soundManager } from '../audio/SoundManager';
import { ENEMIES } from '../data/enemies';
import { ROLE_SHORT_LABELS } from '../data/labels';
import { DEFAULT_COST_REGEN_PER_SEC } from '../data/stageRules';
import {
  buildStageWaveAndDropPreview,
  createDefaultChallengeRule,
  getRouteControlPoints,
  reorderRoutePoint,
  resolveWorkbenchRoutePreview,
  snapRouteToSpawnAndGoal,
  updateRouteControlPoints,
  WORKBENCH_DEVICE_DEFAULTS,
  WORKBENCH_ROUTE_COLORS,
  type WorkbenchIssueTarget,
  type WorkbenchTimelineWaveItem,
} from '../data/stageWorkbenchHelpers';
import type {
  BattlefieldDeviceDef,
  EnemyRoute,
  OperatorRole,
  SpawnWaveItem,
  StageChallengeModifier,
  StageDef,
} from '../data/types';
import { MaterialIconBadge } from './MaterialIconBadge';

const ROLE_ORDER: OperatorRole[] = [
  'vanguard',
  'guard',
  'defender',
  'sniper',
  'caster',
  'medic',
  'supporter',
  'specialist',
];

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function workbenchFieldClass(): string {
  return 'w-full rounded-xl border-2 border-[#E6CDB2] bg-[#FFFDF9] px-2.5 py-1.5 text-xs font-bold text-[#4A3728] outline-none focus:border-[#E59856]';
}

function updateSpawnWaypointWait(
  spawn: SpawnWaveItem,
  waypointIndex: number,
  value: number | undefined,
): Record<number, number> | undefined {
  const waits = { ...(spawn.waypointWaitSec ?? {}) };
  if (value !== undefined && Number.isFinite(value) && value > 0) waits[waypointIndex] = value;
  else delete waits[waypointIndex];
  return Object.keys(waits).length > 0 ? waits : undefined;
}

function WaypointWaitFields({
  spawn,
  route,
  onUpdate,
}: {
  spawn: SpawnWaveItem;
  route: EnemyRoute | undefined;
  onUpdate: (waits: Record<number, number> | undefined) => void;
}) {
  const points = route ? getRouteControlPoints(route) : [];
  if (points.length < 3) {
    return (
      <p className="rounded-lg bg-[#FEF3C7] px-2 py-1 text-[9px] font-bold text-[#92400E]">
        {spawn.waypointWaitSec ? '当前路线无中间航点，驻留配置已被清理。' : '当前路线无中间航点，无法设置驻留。'}
      </p>
    );
  }
  return (
    <div className="rounded-xl border border-[#E6CDB2] bg-[#FFF8EE] p-1.5">
      <div className="mb-1 text-[9px] font-black text-[#8C6D56]">航点驻留（秒）</div>
      <div className="grid grid-cols-3 gap-1">
        {points.slice(1, -1).map((point, index) => {
          const waypointIndex = index + 1;
          return (
            <label key={waypointIndex} className="flex flex-col gap-0.5 text-[9px] font-bold text-[#8C6D56]">
              航点 {waypointIndex} ({point.x},{point.y})
              <input
                type="number"
                min={0}
                step={0.1}
                aria-label={`航点 ${waypointIndex} 驻留秒数`}
                value={spawn.waypointWaitSec?.[waypointIndex] ?? ''}
                placeholder="0"
                onChange={(event) => onUpdate(updateSpawnWaypointWait(
                  spawn,
                  waypointIndex,
                  event.target.value === '' ? undefined : Number(event.target.value),
                ))}
                className={workbenchFieldClass()}
              />
            </label>
          );
        })}
      </div>
    </div>
  );
}

function enemyOptionLabel(enemyId: string, baseName: string, isFlying: boolean): string {
  const isBoss = enemyId === 'enemy-boss' || enemyId.startsWith('enemy-boss-');
  const tags: string[] = [];
  if (isBoss) tags.push('首领');
  if (isFlying) tags.push('空中');
  return tags.length > 0 ? `${baseName} [${tags.join('·')}]` : baseName;
}

export interface BasicInspectorSectionProps {
  draft: StageDef;
  focusedTarget: WorkbenchIssueTarget | null;
  onCommitStage: (next: StageDef, coalesceKey?: string) => void;
  onFocusCoords: (coords: { x: number; y: number }, label: string) => void;
}

/** 工作台右侧「基本参数」与已放置战场装置参数检查器。 */
export function BasicInspectorSection({
  draft,
  focusedTarget,
  onCommitStage,
  onFocusCoords,
}: BasicInspectorSectionProps) {
  const patchField = (updates: Partial<StageDef>, coalesceKey?: string) => {
    onCommitStage({ ...draft, ...updates }, coalesceKey);
  };

  const patchDevice = (deviceIndex: number, updates: Partial<BattlefieldDeviceDef>, key: string) => {
    const nextDevices = (draft.initialDevices ?? []).map((device, idx) =>
      idx === deviceIndex ? { ...device, ...updates } : device,
    );
    onCommitStage({ ...draft, initialDevices: nextDevices }, `device-${deviceIndex}-${key}`);
  };

  const removeDevice = (deviceIndex: number) => {
    soundManager.playUiClick();
    onCommitStage({
      ...draft,
      initialDevices: (draft.initialDevices ?? []).filter((_, idx) => idx !== deviceIndex),
    });
  };

  const devices = draft.initialDevices ?? [];

  return (
    <div className="flex flex-col gap-2">
      <label
        data-issue-anchor="basic-field-code"
        className={`flex flex-col gap-0.5 rounded-xl text-[10px] font-black text-[#8C6D56] ${
          focusedTarget?.anchorId === 'basic-field-code' ? 'ring-2 ring-[#E11D48] p-1' : ''
        }`}
      >
        关卡代号 code
        <input
          value={draft.code}
          onChange={(event) => patchField({ code: event.target.value }, 'meta-code')}
          className={workbenchFieldClass()}
        />
      </label>
      <label className="flex flex-col gap-0.5 text-[10px] font-black text-[#8C6D56]">
        关卡名称 name
        <input
          value={draft.name}
          onChange={(event) => patchField({ name: event.target.value }, 'meta-name')}
          className={workbenchFieldClass()}
        />
      </label>
      <label className="flex flex-col gap-0.5 text-[10px] font-black text-[#8C6D56]">
        副标题 subtitle
        <input
          value={draft.subtitle}
          onChange={(event) => patchField({ subtitle: event.target.value }, 'meta-subtitle')}
          className={workbenchFieldClass()}
        />
      </label>
      <label className="flex flex-col gap-0.5 text-[10px] font-black text-[#8C6D56]">
        推荐练度 recommendedLevel
        <input
          value={draft.recommendedLevel ?? ''}
          placeholder="例如：精一 Lv.20"
          onChange={(event) =>
            patchField(
              { recommendedLevel: event.target.value ? event.target.value : undefined },
              'meta-recommendedLevel',
            )
          }
          className={workbenchFieldClass()}
        />
      </label>
      <label className="flex flex-col gap-0.5 text-[10px] font-black text-[#8C6D56]">
        关卡描述 description
        <textarea
          value={draft.description}
          rows={2}
          onChange={(event) => patchField({ description: event.target.value }, 'meta-description')}
          className={workbenchFieldClass()}
        />
      </label>

      <div className="grid grid-cols-2 gap-2">
        {(
          [
            ['initialCost', '初始费用'],
            ['maxCost', '费用上限'],
            ['costRegenPerSec', '每秒回费'],
            ['initialLife', '初始生命'],
            ['deploymentLimit', '部署上限'],
            ['initialCrateStock', '路障箱库存'],
            ['crateCost', '路障箱费用'],
          ] as const
        ).map(([key, label]) => {
          const anchorId = `basic-field-${key}`;
          const isHighlighted = focusedTarget?.anchorId === anchorId;
          const isOptional =
            key === 'costRegenPerSec' ||
            key === 'deploymentLimit' ||
            key === 'initialCrateStock' ||
            key === 'crateCost';
          const placeholder =
            key === 'costRegenPerSec'
              ? String(DEFAULT_COST_REGEN_PER_SEC)
              : key === 'deploymentLimit'
                ? '8'
                : key === 'crateCost'
                  ? '5'
                  : undefined;
          return (
            <label
              key={key}
              data-issue-anchor={anchorId}
              className={`flex flex-col gap-0.5 rounded-xl text-[10px] font-black text-[#8C6D56] ${
                isHighlighted ? 'ring-2 ring-[#E11D48] p-1' : ''
              }`}
            >
              {label}
              <input
                type="number"
                value={draft[key] ?? (isOptional ? '' : 0)}
                placeholder={placeholder}
                step={key === 'costRegenPerSec' ? 'any' : 1}
                onChange={(event) => {
                  const raw = event.target.value;
                  const nextVal = isOptional && raw === '' ? undefined : Number(raw);
                  patchField({ [key]: nextVal }, `num-${key}`);
                }}
                className={workbenchFieldClass()}
              />
            </label>
          );
        })}
        <label
          data-issue-anchor="basic-field-useDynamicPathfinding"
          className="flex cursor-pointer items-center gap-1.5 self-end rounded-xl border-2 border-[#E6CDB2] bg-[#FFF8EE] px-2.5 py-2 text-[10px] font-black text-[#5C3D2E]"
        >
          <input
            type="checkbox"
            checked={Boolean(draft.useDynamicPathfinding)}
            onChange={(event) => patchField({ useDynamicPathfinding: event.target.checked })}
          />
          启用动态 A* 寻路
        </label>
      </div>

      <div className="mt-1 border-t-2 border-[#F3E1CC] pt-2">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-[11px] font-black text-[#8C6D56]">
            已放置战场装置（{devices.length}）
          </span>
          <span className="text-[9px] font-semibold text-[#9A5B25]">用左侧装置画笔点选格子放置</span>
        </div>
        {devices.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#E6CDB2] bg-[#FFF8EE] px-2.5 py-2 text-[10px] font-semibold text-[#8C6D56]">
            当前未放置任何装置（预设路障箱 / 糖果炸弹 / 留声机 / 补给站 / 地热泄压阀）
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            {devices.map((device, index) => {
              const anchorId = `device-${index}`;
              const isHighlighted = focusedTarget?.anchorId === anchorId;
              const isCrate = device.type === 'preset_crate';
              const meta = WORKBENCH_DEVICE_DEFAULTS[device.type];
              return (
                <div
                  key={`${device.id}-${device.gridX}-${device.gridY}-${index}`}
                  data-issue-anchor={anchorId}
                  className={`rounded-2xl border-2 bg-[#FFF8EE] p-2.5 ${
                    isHighlighted ? 'border-[#E11D48] ring-2 ring-[#E11D48]' : 'border-[#F3E1CC]'
                  }`}
                >
                  <div className="mb-1.5 flex items-center gap-1.5">
                    <span className="rounded bg-[#CCFBF1] px-1.5 py-0.5 text-[10px] font-black text-[#0F766E]">
                      {meta.name}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onFocusCoords(
                          { x: device.gridX, y: device.gridY },
                          `${meta.name} (${device.gridX}, ${device.gridY})`,
                        )
                      }
                      className="flex cursor-pointer items-center gap-0.5 rounded bg-[#FFFDF9] px-1.5 py-0.5 text-[9px] font-bold text-[#9A5B25] hover:bg-[#FDEBD2]"
                    >
                      <Crosshair className="h-2.5 w-2.5" />
                      ({device.gridX}, {device.gridY})
                    </button>
                    <button
                      type="button"
                      onClick={() => removeDevice(index)}
                      className="ml-auto cursor-pointer text-[10px] font-black text-[#B91C1C]"
                    >
                      移除
                    </button>
                  </div>

                  {isCrate ? (
                    <p className="text-[10px] font-medium text-[#785A43]">
                      预设路障箱：阻挡地面路径并实时触发下方 A* 改道重算。
                    </p>
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      <input
                        value={device.name}
                        aria-label={`装置 ${index + 1} 名称`}
                        onChange={(event) => patchDevice(index, { name: event.target.value }, 'name')}
                        className={workbenchFieldClass()}
                      />
                      <div className="grid grid-cols-2 gap-1.5">
                        {(
                          [
                            ['triggerCost', '触发费用', 1],
                            ['radius', '作用半径', 0.2],
                            ['power', device.type === 'supply_station' ? 'SP回复' : '威力/伤害', 10],
                            ['cooldown', device.type === 'candy_bomb' ? '眩晕(秒)' : '冷却(秒)', 0.5],
                          ] as const
                        ).map(([field, label, step]) => (
                          <label
                            key={field}
                            className="flex flex-col gap-0.5 text-[9px] font-black text-[#8C6D56]"
                          >
                            {label}
                            <input
                              type="number"
                              min={0}
                              step={step}
                              value={device[field] ?? ''}
                              placeholder={
                                meta[field] !== undefined ? String(meta[field]) : '默认'
                              }
                              onChange={(event) => {
                                const raw = event.target.value;
                                patchDevice(
                                  index,
                                  { [field]: raw === '' ? undefined : Number(raw) },
                                  field,
                                );
                              }}
                              className={workbenchFieldClass()}
                            />
                          </label>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export interface RouteEditorSectionProps {
  draft: StageDef;
  activeRouteIndex: number;
  focusedTarget: WorkbenchIssueTarget | null;
  onSelectRoute: (routeIndex: number) => void;
  onCommitStage: (next: StageDef, coalesceKey?: string) => void;
}

/** 工作台右侧「路线编辑」检查器（支持航点上下排序、拖拽排序、红蓝门对齐与实时连通状态）。 */
export function RouteEditorSection({
  draft,
  activeRouteIndex,
  focusedTarget,
  onSelectRoute,
  onCommitStage,
}: RouteEditorSectionProps) {
  const [draggingPoint, setDraggingPoint] = useState<{ routeIdx: number; pointIdx: number } | null>(
    null,
  );

  const updateRoute = (index: number, updates: Partial<EnemyRoute>, coalesceKey?: string) => {
    const nextRoutes = draft.routes.map((route, routeIdx) =>
      routeIdx === index ? { ...route, ...updates } : route,
    );
    onCommitStage({ ...draft, routes: nextRoutes }, coalesceKey);
  };

  const toggleAirRoute = (index: number, isAirRoute: boolean) => {
    const route = draft.routes[index];
    if (!route) return;
    const pts = getRouteControlPoints(route);
    const updatedRoutes = draft.routes.map((item, idx) =>
      idx === index
        ? isAirRoute
          ? { id: item.id, label: item.label, isAirRoute: true, waypoints: pts }
          : { ...item, isAirRoute: false, checkpoints: pts, waypoints: pts }
        : item,
    );
    const updatedStage = { ...draft, routes: updatedRoutes };
    onCommitStage(updateRouteControlPoints(updatedStage, index, pts));
  };

  const updateWaypoint = (routeIdx: number, pointIdx: number, axis: 'x' | 'y', value: number) => {
    const route = draft.routes[routeIdx];
    if (!route) return;
    const limit = axis === 'x' ? draft.cols - 1 : draft.rows - 1;
    const pts = getRouteControlPoints(route).map((pt, idx) =>
      idx === pointIdx ? { ...pt, [axis]: clampInt(value, 0, limit) } : pt,
    );
    onCommitStage(updateRouteControlPoints(draft, routeIdx, pts), `route-${routeIdx}-pt-${pointIdx}-${axis}`);
  };

  const moveWaypoint = (routeIdx: number, fromIdx: number, toIdx: number) => {
    const route = draft.routes[routeIdx];
    if (!route) return;
    soundManager.playUiClick();
    const pts = getRouteControlPoints(route);
    const nextPts = reorderRoutePoint(pts, fromIdx, toIdx);
    onCommitStage(updateRouteControlPoints(draft, routeIdx, nextPts));
  };

  const addRoute = () => {
    soundManager.playUiClick();
    const index = draft.routes.length + 1;
    const mid = Math.floor(draft.rows / 2);
    const nextStage: StageDef = {
      ...draft,
      routes: [
        ...draft.routes,
        {
          id: `route-${index}`,
          label: `路线 ${index}`,
          isAirRoute: false,
          checkpoints: [
            { x: 0, y: mid },
            { x: Math.max(1, draft.cols - 1), y: mid },
          ],
          waypoints: [
            { x: 0, y: mid },
            { x: Math.max(1, draft.cols - 1), y: mid },
          ],
        },
      ],
    };
    const snapped = snapRouteToSpawnAndGoal(nextStage, draft.routes.length);
    onSelectRoute(draft.routes.length);
    onCommitStage(snapped);
  };

  const removeRoute = (index: number) => {
    soundManager.playUiClick();
    const nextRoutes = draft.routes.filter((_, routeIdx) => routeIdx !== index);
    onSelectRoute(Math.max(0, Math.min(activeRouteIndex, nextRoutes.length - 1)));
    onCommitStage({ ...draft, routes: nextRoutes });
  };

  const addWaypoint = (routeIdx: number) => {
    const route = draft.routes[routeIdx];
    if (!route) return;
    soundManager.playUiClick();
    const pts = getRouteControlPoints(route);
    const last = pts[pts.length - 1] ?? { x: 0, y: 0 };
    const insertPoint = pts.length >= 2 ? { ...pts[pts.length - 2] } : { ...last };
    const nextPts =
      pts.length >= 2 ? [...pts.slice(0, -1), insertPoint, last] : [...pts, { ...last }];
    onCommitStage(updateRouteControlPoints(draft, routeIdx, nextPts));
  };

  const removeWaypoint = (routeIdx: number, pointIdx: number) => {
    const route = draft.routes[routeIdx];
    if (!route) return;
    const pts = getRouteControlPoints(route);
    if (pts.length <= 2) return;
    soundManager.playUiClick();
    onCommitStage(
      updateRouteControlPoints(
        draft,
        routeIdx,
        pts.filter((_, ptIdx) => ptIdx !== pointIdx),
      ),
    );
  };

  return (
    <div data-issue-anchor="routes-panel" className="flex flex-col gap-2">
      <p className="rounded-xl border border-[#F3E1CC] bg-[#FFF8EE] px-2.5 py-1.5 text-[10px] font-semibold text-[#785A43]">
        提示：选中路线后，可在画布直接拖拽航点圆标，或使用左侧「路线航点」画笔点击加点。
      </p>
      {draft.routes.map((route, index) => {
        const preview = resolveWorkbenchRoutePreview(draft, route);
        const color = WORKBENCH_ROUTE_COLORS[index % WORKBENCH_ROUTE_COLORS.length];
        const isActive = index === activeRouteIndex;
        const anchorId = `route-${index}`;
        const isIssueHighlighted = focusedTarget?.anchorId === anchorId;
        return (
          <div
            key={`${route.id}-${index}`}
            data-issue-anchor={anchorId}
            onClick={() => onSelectRoute(index)}
            className={`rounded-2xl border-2 bg-[#FFF8EE] p-2.5 transition ${
              isIssueHighlighted
                ? 'border-[#E11D48] ring-2 ring-[#E11D48]'
                : isActive
                  ? 'border-[#D97706] shadow-xs'
                  : 'border-[#F3E1CC]'
            }`}
          >
            <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
              <span
                style={{ backgroundColor: color }}
                className="rounded px-1.5 py-0.5 text-[10px] font-black text-white"
              >
                路线 {index + 1}
              </span>
              <span
                className={`rounded px-1.5 py-0.5 text-[9px] font-black ${
                  preview.reachable
                    ? 'bg-[#ECFDF5] text-[#047857]'
                    : 'bg-[#FEF2F2] text-[#B91C1C]'
                }`}
              >
                {preview.isAirRoute ? '空中直飞 ✓' : preview.reachable ? 'A* 连通 ✓' : '路径阻断 ×'}
              </span>
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  soundManager.playUiClick();
                  onCommitStage(snapRouteToSpawnAndGoal(draft, index));
                }}
                className="rounded border border-[#E59856] bg-[#FFFDF9] px-1.5 py-0.5 text-[9px] font-black text-[#9A5B25] hover:bg-[#FDEBD2]"
              >
                对齐红蓝门
              </button>
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  removeRoute(index);
                }}
                className="ml-auto cursor-pointer text-[10px] font-black text-[#B91C1C]"
              >
                删除
              </button>
            </div>

            <div className="flex flex-col gap-1.5">
              <input
                value={route.id}
                onChange={(event) => updateRoute(index, { id: event.target.value }, `route-${index}-id`)}
                className={workbenchFieldClass()}
              />
              <input
                value={route.label}
                onChange={(event) => updateRoute(index, { label: event.target.value }, `route-${index}-label`)}
                className={workbenchFieldClass()}
              />
              <label className="flex items-center gap-1.5 text-[10px] font-black text-[#8C6D56]">
                <input
                  type="checkbox"
                  checked={route.isAirRoute}
                  onChange={(event) => toggleAirRoute(index, event.target.checked)}
                />
                空中路线
              </label>

              {preview.controlPoints.map((point, pointIndex) => (
                <div
                  key={pointIndex}
                  draggable
                  onDragStart={() => setDraggingPoint({ routeIdx: index, pointIdx: pointIndex })}
                  onDragOver={(event) => {
                    if (draggingPoint?.routeIdx === index) event.preventDefault();
                  }}
                  onDrop={() => {
                    if (draggingPoint?.routeIdx === index && draggingPoint.pointIdx !== pointIndex) {
                      moveWaypoint(index, draggingPoint.pointIdx, pointIndex);
                    }
                    setDraggingPoint(null);
                  }}
                  onDragEnd={() => setDraggingPoint(null)}
                  className="flex items-center gap-1 rounded-lg bg-[#FFFDF9] px-1 py-0.5"
                >
                  <GripVertical className="h-3 w-3 shrink-0 cursor-grab text-[#B08D70]" />
                  <span className="w-8 text-[10px] font-bold text-[#8C6D56]">
                    {pointIndex === 0
                      ? '起1'
                      : pointIndex === preview.controlPoints.length - 1
                        ? `终${pointIndex + 1}`
                        : `点${pointIndex + 1}`}
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={draft.cols - 1}
                    value={point.x}
                    onChange={(event) => updateWaypoint(index, pointIndex, 'x', Number(event.target.value))}
                    className="tabular-nums w-12 rounded-lg border-2 border-[#E6CDB2] bg-[#FFFDF9] px-1 py-0.5 text-center text-[11px] font-black text-[#4A3728]"
                  />
                  <input
                    type="number"
                    min={0}
                    max={draft.rows - 1}
                    value={point.y}
                    onChange={(event) => updateWaypoint(index, pointIndex, 'y', Number(event.target.value))}
                    className="tabular-nums w-12 rounded-lg border-2 border-[#E6CDB2] bg-[#FFFDF9] px-1 py-0.5 text-center text-[11px] font-black text-[#4A3728]"
                  />
                  <button
                    type="button"
                    title="上移航点"
                    disabled={pointIndex === 0}
                    onClick={() => moveWaypoint(index, pointIndex, pointIndex - 1)}
                    className="cursor-pointer rounded border border-[#E6CDB2] p-0.5 text-[#5C3D2E] hover:bg-[#FDEBD2] disabled:opacity-30"
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    title="下移航点"
                    disabled={pointIndex >= preview.controlPoints.length - 1}
                    onClick={() => moveWaypoint(index, pointIndex, pointIndex + 1)}
                    className="cursor-pointer rounded border border-[#E6CDB2] p-0.5 text-[#5C3D2E] hover:bg-[#FDEBD2] disabled:opacity-30"
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={preview.controlPoints.length <= 2}
                    onClick={() => removeWaypoint(index, pointIndex)}
                    className="ml-auto cursor-pointer text-[10px] font-black text-[#B91C1C] disabled:opacity-40"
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
        );
      })}
      <button
        type="button"
        onClick={addRoute}
        className="dessert-chip-pill flex cursor-pointer items-center justify-center gap-1 rounded-xl border-2 border-dashed border-[#E59856] px-3 py-1.5 text-[11px] font-black text-[#9A5B25]"
      >
        <Plus className="h-3 w-3" /> 添加路线
      </button>
    </div>
  );
}

export interface WaveTimelineSectionProps {
  draft: StageDef;
  focusedTarget: WorkbenchIssueTarget | null;
  onCommitStage: (next: StageDef, coalesceKey?: string) => void;
  onSelectWaveAnchor: (anchorId: string) => void;
}

/** 工作台右侧「波次时间轴 + M3 讨伐掉落预期预览」检查器。 */
export function WaveTimelineSection({
  draft,
  focusedTarget,
  onCommitStage,
  onSelectWaveAnchor,
}: WaveTimelineSectionProps) {
  const [includeChallengeDrops, setIncludeChallengeDrops] = useState(false);
  const dragRef = useRef<{
    wave: WorkbenchTimelineWaveItem;
    pointerId: number;
    startX: number;
    startTime: number;
    span: number;
    trackWidth: number;
  } | null>(null);
  const suppressClickRef = useRef(false);

  const preview = buildStageWaveAndDropPreview(
    draft,
    includeChallengeDrops && Boolean(draft.challengeRule),
  );
  const timelineSpan = Math.max(10, preview.totalDurationSec + 2);

  const updateSpawn = (index: number, updates: Partial<SpawnWaveItem>, coalesceKey?: string) => {
    onCommitStage(
      {
        ...draft,
        spawns: draft.spawns.map((spawn, spawnIdx) =>
          spawnIdx === index ? { ...spawn, ...updates } : spawn,
        ),
      },
      coalesceKey,
    );
  };

  const updateWaveStartTime = (wave: WorkbenchTimelineWaveItem, startTime: number) => {
    const nextStart = Math.max(0, Math.round(startTime * 10) / 10);
    if (wave.isChallengeExtra) {
      const extraSpawns = (draft.challengeRule?.extraSpawns ?? []).map((spawn, index) =>
        index === wave.spawnIndex ? { ...spawn, startTime: nextStart } : spawn,
      );
      onCommitStage({
        ...draft,
        challengeRule: draft.challengeRule ? { ...draft.challengeRule, extraSpawns } : undefined,
      }, `timeline-${wave.id}-start`);
      return;
    }
    updateSpawn(wave.spawnIndex, { startTime: nextStart }, `timeline-${wave.id}-start`);
  };

  const startTimelineDrag = (event: PointerEvent<HTMLDivElement>, wave: WorkbenchTimelineWaveItem) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const track = event.currentTarget.parentElement;
    if (!track) return;
    dragRef.current = {
      wave,
      pointerId: event.pointerId,
      startX: event.clientX,
      startTime: wave.startTime,
      span: timelineSpan,
      trackWidth: Math.max(1, track.getBoundingClientRect().width),
    };
    suppressClickRef.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const moveTimelineDrag = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const delta = ((event.clientX - drag.startX) / drag.trackWidth) * drag.span;
    if (Math.abs(event.clientX - drag.startX) < 2) return;
    suppressClickRef.current = true;
    updateWaveStartTime(drag.wave, drag.startTime + delta);
  };

  const finishTimelineDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const addSpawn = () => {
    soundManager.playUiClick();
    onCommitStage({
      ...draft,
      spawns: [
        ...draft.spawns,
        {
          id: `wave-${draft.spawns.length + 1}`,
          enemyId: ENEMIES[0].id,
          routeId: draft.routes[0]?.id ?? '',
          startTime: 0,
          count: 1,
          interval: 1,
        },
      ],
    });
  };

  const duplicateSpawn = (index: number) => {
    const src = draft.spawns[index];
    if (!src) return;
    soundManager.playUiClick();
    const copy: SpawnWaveItem = {
      ...src,
      id: `${src.id}-copy-${draft.spawns.length + 1}`,
      startTime: Number((src.startTime + 4).toFixed(1)),
    };
    const nextSpawns = [...draft.spawns];
    nextSpawns.splice(index + 1, 0, copy);
    onCommitStage({ ...draft, spawns: nextSpawns });
  };

  const removeSpawn = (index: number) => {
    soundManager.playUiClick();
    onCommitStage({
      ...draft,
      spawns: draft.spawns.filter((_, spawnIdx) => spawnIdx !== index),
    });
  };

  const sortSpawnsByTime = () => {
    soundManager.playUiClick();
    onCommitStage({
      ...draft,
      spawns: [...draft.spawns].sort((a, b) => a.startTime - b.startTime),
    });
  };

  return (
    <div data-issue-anchor="spawns-panel" className="flex flex-col gap-2.5">
      <div data-testid="workbench-wave-overview" className="sticky top-0 z-20 flex flex-col gap-2.5 bg-[#FFFDF9] pb-1">
      <div className="rounded-2xl border-2 border-[#F3E1CC] bg-[#FFF8EE] p-2.5">
        <div className="mb-1.5 flex items-center justify-between gap-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="tabular-nums text-[10px] font-black text-[#5C3D2E]" title="仅统计刷怪时间窗口，不含航点驻留">
              敌军总计 {preview.totalEnemies} · 刷怪窗口 {preview.totalDurationSec}s
            </span>
            {preview.totalWaitSec > 0 && (
              <span className="rounded-full bg-[#FEF3C7] px-1.5 py-0.5 text-[9px] font-black text-[#92400E]">
                航点驻留合计 {preview.totalWaitSec}s
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={sortSpawnsByTime}
            className="cursor-pointer rounded-lg border border-[#E59856] bg-[#FFFDF9] px-1.5 py-0.5 text-[9px] font-black text-[#9A5B25] hover:bg-[#FDEBD2]"
          >
            按时间排序
          </button>
        </div>

        <div className="flex flex-col gap-1">
          {preview.waves.length === 0 ? (
            <p className="text-[10px] font-semibold text-[#8C6D56]">暂无波次时间条</p>
          ) : (
            preview.waves.map((wave) => {
              const leftPct = Math.min(96, (wave.startTime / timelineSpan) * 100);
              const widthPct = Math.max(
                4,
                Math.min(100 - leftPct, (Math.max(0.8, wave.endTime - wave.startTime) / timelineSpan) * 100),
              );
              const color =
                wave.routeIndex >= 0
                  ? WORKBENCH_ROUTE_COLORS[wave.routeIndex % WORKBENCH_ROUTE_COLORS.length]
                  : '#94A3B8';
              const anchorId = wave.isChallengeExtra
                ? `challenge-spawn-${wave.spawnIndex}`
                : `spawn-${wave.spawnIndex}`;
              return (
                <button
                  key={`${anchorId}-${wave.id}`}
                  type="button"
                  onClick={() => {
                    if (suppressClickRef.current) {
                      suppressClickRef.current = false;
                      return;
                    }
                    onSelectWaveAnchor(anchorId);
                  }}
                  className="group flex cursor-pointer items-center gap-1.5 text-left"
                  title={`${wave.enemyName} ×${wave.count} (${wave.startTime}s~${wave.endTime.toFixed(1)}s)`}
                >
                  <span className="w-16 shrink-0 truncate text-[9px] font-bold text-[#5C3D2E]">
                    {wave.enemyName}
                  </span>
                  <div className="relative h-3 flex-1 overflow-hidden rounded-full bg-[#F3E1CC]/70">
                    <div
                      data-testid={`wave-timeline-bar-${anchorId}`}
                      title="左右拖拽调整波次开始时间"
                      onPointerDown={(event) => startTimelineDrag(event, wave)}
                      onPointerMove={moveTimelineDrag}
                      onPointerUp={finishTimelineDrag}
                      onPointerCancel={finishTimelineDrag}
                      style={{
                        left: `${leftPct}%`,
                        width: `${widthPct}%`,
                        backgroundColor: color,
                      }}
                      className={`absolute top-0 bottom-0 cursor-grab touch-none rounded-full active:cursor-grabbing ${
                        wave.isChallengeExtra ? 'opacity-75 ring-1 ring-white' : ''
                      }`}
                    />
                  </div>
                  <span className="tabular-nums w-9 shrink-0 text-right text-[9px] font-bold text-[#8C6D56]">
                    {wave.startTime}s
                  </span>
                  {wave.waitSec > 0 && (
                    <span className="w-14 shrink-0 rounded bg-[#FEF3C7] px-1 text-right text-[8px] font-black text-[#92400E]">
                      驻留 {wave.waitSec}s
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>

      <div className="rounded-2xl border-2 border-[#E6CDB2] bg-[#FFFDF9] p-2.5">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <h4 className="text-[11px] font-black text-[#4A3728]">本关讨伐掉落预览</h4>
          {draft.challengeRule && (draft.challengeRule.extraSpawns?.length ?? 0) > 0 && (
            <label className="flex cursor-pointer items-center gap-1 text-[9px] font-bold text-[#9F1239]">
              <input
                type="checkbox"
                checked={includeChallengeDrops}
                onChange={(event) => setIncludeChallengeDrops(event.target.checked)}
              />
              含突袭增援
            </label>
          )}
        </div>
        {preview.expectedDrops.length === 0 ? (
          <p className="text-[10px] font-semibold text-[#8C6D56]">
            当前出怪表未配置有讨伐掉落的敌军。
          </p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {preview.expectedDrops.map((drop) => (
              <div
                key={drop.materialId}
                title={`来源：${drop.contributingEnemies.join('、')} · 合计判定 ${drop.totalRolls} 次`}
                className="flex items-center gap-1.5 rounded-xl border border-[#E6CDB2] bg-[#FFF8EE] px-2 py-1 text-[10px]"
              >
                <MaterialIconBadge materialId={drop.materialId} sizeClass="h-4 w-4" />
                <div className="leading-tight">
                  <div className="font-black text-[#4A3728]">{drop.materialName}</div>
                  <div className="tabular-nums text-[9px] font-bold text-[#9A5B25]">
                    期望 ~{drop.expectedCount} · 最高 {Math.round(drop.maxChance * 100)}%
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      </div>

      {draft.spawns.map((spawn, index) => {
        const anchorId = `spawn-${index}`;
        const isHighlighted = focusedTarget?.anchorId === anchorId;
        return (
          <div
            key={`${spawn.id}-${index}`}
            data-issue-anchor={anchorId}
            className={`rounded-2xl border-2 bg-[#FFF8EE] p-2.5 ${
              isHighlighted ? 'border-[#E11D48] ring-2 ring-[#E11D48]' : 'border-[#F3E1CC]'
            }`}
          >
            <div className="mb-1.5 flex items-center gap-1.5">
              <span className="rounded bg-[#FAD6A5] px-1.5 text-[10px] font-black text-[#5C3D2E]">
                波次 {index + 1}
              </span>
              <button
                type="button"
                onClick={() => duplicateSpawn(index)}
                className="ml-auto flex cursor-pointer items-center gap-0.5 text-[10px] font-black text-[#9A5B25]"
              >
                <Copy className="h-3 w-3" /> 复制
              </button>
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
                className={workbenchFieldClass()}
              >
                {ENEMIES.map((enemy) => (
                  <option key={enemy.id} value={enemy.id}>
                    {enemyOptionLabel(enemy.id, enemy.name, enemy.isFlying)}
                  </option>
                ))}
              </select>
              <select
                value={spawn.routeId}
                onChange={(event) => updateSpawn(index, { routeId: event.target.value })}
                className={workbenchFieldClass()}
              >
                {draft.routes.map((route) => (
                  <option key={route.id} value={route.id}>
                    {route.label || route.id}
                  </option>
                ))}
              </select>
              <WaypointWaitFields
                spawn={spawn}
                route={draft.routes.find((route) => route.id === spawn.routeId)}
                onUpdate={(waypointWaitSec) => updateSpawn(index, { waypointWaitSec }, `spawn-${index}-waypoint-wait`)}
              />
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['startTime', '起始'],
                    ['count', '数量'],
                    ['interval', '间隔'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="flex flex-col gap-0.5 text-[10px] font-black text-[#8C6D56]">
                    {label}
                    <input
                      type="number"
                      min={key === 'count' ? 1 : key === 'interval' ? 0.1 : 0}
                      step={key === 'interval' ? 0.1 : 1}
                      value={spawn[key]}
                      onChange={(event) =>
                        updateSpawn(
                          index,
                          { [key]: Number(event.target.value) } as Partial<SpawnWaveItem>,
                          `spawn-${index}-${key}`,
                        )
                      }
                      className={workbenchFieldClass()}
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>
        );
      })}
      <button
        type="button"
        onClick={addSpawn}
        className="dessert-chip-pill flex cursor-pointer items-center justify-center gap-1 rounded-xl border-2 border-dashed border-[#E59856] px-3 py-1.5 text-[11px] font-black text-[#9A5B25]"
      >
        <Plus className="h-3 w-3" /> 添加波次
      </button>
    </div>
  );
}

export interface ChallengeInspectorSectionProps {
  draft: StageDef;
  focusedTarget: WorkbenchIssueTarget | null;
  onCommitStage: (next: StageDef, coalesceKey?: string) => void;
}

/** 工作台右侧「突袭词条」检查器（倍率、技能冷却倍率、禁用职业与额外波次）。 */
export function ChallengeInspectorSection({
  draft,
  focusedTarget,
  onCommitStage,
}: ChallengeInspectorSectionProps) {
  const rule = draft.challengeRule;

  if (!rule) {
    return (
      <div
        data-issue-anchor="challenge-panel"
        className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-[#FDA4AF] bg-[#FFF1F2]/70 p-4 text-center"
      >
        <Flame className="h-6 w-6 text-[#E11D48]" />
        <p className="text-[11px] font-semibold leading-relaxed text-[#9F1239]">
          启用突袭词条后，可配置敌方属性/技能冷却倍率、禁用职业及突袭增援波次，并直接一键试玩突袭变体。
        </p>
        <button
          type="button"
          onClick={() => {
            soundManager.playUiClick();
            onCommitStage({ ...draft, challengeRule: createDefaultChallengeRule() });
          }}
          className="dessert-btn-jelly cursor-pointer rounded-xl border-2 border-[#E11D48] bg-[#FFE4E6] px-3.5 py-1.5 text-xs font-black text-[#9F1239]"
        >
          开启突袭词条配置
        </button>
      </div>
    );
  }

  const patchRule = (updates: Partial<StageChallengeModifier>, coalesceKey?: string) => {
    onCommitStage({ ...draft, challengeRule: { ...rule, ...updates } }, coalesceKey);
  };

  const toggleBanRole = (role: OperatorRole) => {
    soundManager.playUiClick();
    const current = new Set(rule.banRoles ?? []);
    if (current.has(role)) current.delete(role);
    else current.add(role);
    const next = ROLE_ORDER.filter((item) => current.has(item));
    patchRule({ banRoles: next.length > 0 ? next : undefined });
  };

  const extraSpawns = rule.extraSpawns ?? [];

  const addExtraSpawn = () => {
    soundManager.playUiClick();
    patchRule({
      extraSpawns: [
        ...extraSpawns,
        {
          id: `cm-wave-${extraSpawns.length + 1}`,
          enemyId: ENEMIES[0].id,
          routeId: draft.routes[0]?.id ?? '',
          startTime: 8,
          count: 2,
          interval: 2,
        },
      ],
    });
  };

  const updateExtraSpawn = (
    index: number,
    updates: Partial<SpawnWaveItem>,
    coalesceKey?: string,
  ) => {
    patchRule(
      {
        extraSpawns: extraSpawns.map((item, idx) =>
          idx === index ? { ...item, ...updates } : item,
        ),
      },
      coalesceKey,
    );
  };

  const removeExtraSpawn = (index: number) => {
    soundManager.playUiClick();
    const next = extraSpawns.filter((_, idx) => idx !== index);
    patchRule({ extraSpawns: next.length > 0 ? next : undefined });
  };

  return (
    <div data-issue-anchor="challenge-panel" className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between rounded-xl border border-[#FDA4AF] bg-[#FFF1F2] px-2.5 py-1.5">
        <span className="flex items-center gap-1 text-[11px] font-black text-[#9F1239]">
          <Flame className="h-3.5 w-3.5" /> 突袭词条已启用
        </span>
        <button
          type="button"
          onClick={() => {
            soundManager.playUiClick();
            onCommitStage({ ...draft, challengeRule: undefined });
          }}
          className="flex cursor-pointer items-center gap-0.5 text-[10px] font-black text-[#B91C1C]"
        >
          <Trash2 className="h-3 w-3" /> 关闭突袭
        </button>
      </div>

      <label className="flex flex-col gap-0.5 text-[10px] font-black text-[#8C6D56]">
        突袭词条标题 title
        <input
          value={rule.title}
          onChange={(event) => patchRule({ title: event.target.value }, 'cm-title')}
          className={workbenchFieldClass()}
        />
      </label>
      <label className="flex flex-col gap-0.5 text-[10px] font-black text-[#8C6D56]">
        词条说明 description
        <textarea
          value={rule.description}
          rows={2}
          onChange={(event) => patchRule({ description: event.target.value }, 'cm-desc')}
          className={workbenchFieldClass()}
        />
      </label>

      <div className="grid grid-cols-2 gap-1.5">
        {(
          [
            ['enemyHpMultiplier', '敌方生命倍率'],
            ['enemyAtkMultiplier', '敌方攻击倍率'],
            ['enemyDefMultiplier', '敌方防御倍率'],
            ['enemyMoveSpeedMultiplier', '敌方移速倍率'],
            ['enemySkillCooldownMultiplier', '敌方技力CD倍率'],
            ['costRegenMultiplier', '回费速率倍率'],
            ['deploymentLimitOverride', '突袭部署上限'],
          ] as const
        ).map(([key, label]) => {
          const isOverride = key === 'deploymentLimitOverride';
          return (
            <label key={key} className="flex flex-col gap-0.5 text-[9px] font-black text-[#8C6D56]">
              {label}
              <input
                type="number"
                min={isOverride ? 0 : 0.1}
                step={isOverride ? 1 : 0.05}
                value={rule[key] ?? ''}
                placeholder={isOverride ? '不覆盖' : '1.0'}
                onChange={(event) => {
                  const raw = event.target.value;
                  patchRule(
                    { [key]: raw === '' ? undefined : Number(raw) } as Partial<StageChallengeModifier>,
                    `cm-${key}`,
                  );
                }}
                className={workbenchFieldClass()}
              />
            </label>
          );
        })}
      </div>

      <div className="rounded-2xl border-2 border-[#F3E1CC] bg-[#FFF8EE] p-2.5">
        <div className="mb-1.5 text-[10px] font-black text-[#8C6D56]">禁用职业（banRoles）</div>
        <div className="grid grid-cols-4 gap-1">
          {ROLE_ORDER.map((role) => {
            const active = Boolean(rule.banRoles?.includes(role));
            return (
              <button
                key={role}
                type="button"
                aria-pressed={active}
                onClick={() => toggleBanRole(role)}
                className={`cursor-pointer rounded-lg border px-1.5 py-1 text-[10px] font-black ${
                  active
                    ? 'border-[#E11D48] bg-[#FFE4E6] text-[#9F1239]'
                    : 'border-[#E6CDB2] bg-[#FFFDF9] text-[#5C3D2E]'
                }`}
              >
                {ROLE_SHORT_LABELS[role]}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="text-[10px] font-black text-[#8C6D56]">
          突袭额外波次 extraSpawns（{extraSpawns.length}）
        </div>
        {extraSpawns.map((spawn, index) => {
          const anchorId = `challenge-spawn-${index}`;
          const isHighlighted = focusedTarget?.anchorId === anchorId;
          return (
            <div
              key={`${spawn.id}-${index}`}
              data-issue-anchor={anchorId}
              className={`rounded-2xl border-2 bg-[#FFF1F2]/60 p-2 ${
                isHighlighted ? 'border-[#E11D48] ring-2 ring-[#E11D48]' : 'border-[#FDA4AF]'
              }`}
            >
              <div className="mb-1 flex items-center justify-between">
                <span className="rounded bg-[#FFE4E6] px-1.5 text-[10px] font-black text-[#9F1239]">
                  增援 #{index + 1}
                </span>
                <button
                  type="button"
                  onClick={() => removeExtraSpawn(index)}
                  className="cursor-pointer text-[10px] font-black text-[#B91C1C]"
                >
                  删除
                </button>
              </div>
              <div className="flex flex-col gap-1">
                <select
                  value={spawn.enemyId}
                  onChange={(event) => updateExtraSpawn(index, { enemyId: event.target.value })}
                  className={workbenchFieldClass()}
                >
                  {ENEMIES.map((enemy) => (
                    <option key={enemy.id} value={enemy.id}>
                      {enemyOptionLabel(enemy.id, enemy.name, enemy.isFlying)}
                    </option>
                  ))}
                </select>
                <select
                  value={spawn.routeId}
                  onChange={(event) => updateExtraSpawn(index, { routeId: event.target.value })}
                  className={workbenchFieldClass()}
                >
                  {draft.routes.map((route) => (
                    <option key={route.id} value={route.id}>
                      {route.label || route.id}
                    </option>
                  ))}
                </select>
                <WaypointWaitFields
                  spawn={spawn}
                  route={draft.routes.find((route) => route.id === spawn.routeId)}
                  onUpdate={(waypointWaitSec) => updateExtraSpawn(index, { waypointWaitSec }, `cm-spawn-${index}-waypoint-wait`)}
                />
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      ['startTime', '起始'],
                      ['count', '数量'],
                      ['interval', '间隔'],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="flex flex-col gap-0.5 text-[9px] font-black text-[#8C6D56]">
                      {label}
                      <input
                        type="number"
                        min={key === 'count' ? 1 : key === 'interval' ? 0.1 : 0}
                        step={key === 'interval' ? 0.1 : 1}
                        value={spawn[key]}
                        onChange={(event) =>
                          updateExtraSpawn(
                            index,
                            { [key]: Number(event.target.value) } as Partial<SpawnWaveItem>,
                            `cm-spawn-${index}-${key}`,
                          )
                        }
                        className={workbenchFieldClass()}
                      />
                    </label>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
        <button
          type="button"
          onClick={addExtraSpawn}
          className="dessert-chip-pill flex cursor-pointer items-center justify-center gap-1 rounded-xl border-2 border-dashed border-[#FB7185] px-3 py-1.5 text-[11px] font-black text-[#9F1239]"
        >
          <Plus className="h-3 w-3" /> 添加突袭额外波次
        </button>
      </div>
    </div>
  );
}
