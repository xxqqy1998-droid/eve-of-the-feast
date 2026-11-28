import { useMemo, useState } from 'react';
import { ArrowLeft, Check, MapPin, Star, Users } from 'lucide-react';
import { UI_DECORS, UI_ICONS } from '../assets/uiAssets';
import { soundManager } from '../audio/SoundManager';
import { ENEMY_MAP } from '../data/enemies';
import { ROLE_SHORT_LABELS } from '../data/labels';
import { OPERATORS } from '../data/operators';
import type { GameSaveData } from '../data/saveStore';
import { STAGES } from '../data/stages';
import type { StageDef, TileType } from '../data/types';
import { ChibiAvatar } from './ChibiAvatar';
import { OperatorAvatar } from './OperatorAvatar';

interface StageSelectViewProps {
  saveData: GameSaveData;
  onBack: () => void;
  onStartBattle: (stage: StageDef, squadIds: string[]) => void;
}

const TILE_MINI_CLASS: Record<TileType, string> = {
  wall: 'bg-[#E6D1BC]',
  ground: 'bg-[#FFFBF4] border border-[#E6CDB2]',
  high: 'bg-[#F5D3A2] border border-[#C88A55]',
  spawn: 'bg-[#FB7185]',
  goal: 'bg-[#38BDF8]',
  pit: 'bg-[#3B2116] border border-[#F59E0B]',
  no_deploy_ground: 'bg-[#D6C5B3] border border-dashed border-[#8C6D56]',
};

function StageMiniMap({ stage }: { stage: StageDef }) {
  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="inline-flex flex-col gap-1 rounded-2xl border-2 border-[#E6CDB2] bg-[#FFF3E4] p-2.5 shadow-inner">
        {stage.tiles.map((row, y) => (
          <div key={y} className="flex gap-1">
            {row.map((tile, x) => (
              <div
                key={`${x}-${y}`}
                className={`h-4 w-4 rounded-sm ${TILE_MINI_CLASS[tile]}`}
                title={`${x},${y}: ${tile}`}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="flex items-center gap-2.5 text-[10px] font-bold text-[#8C6D56]">
        <span className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-xs bg-[#FB7185]" /> 红门
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-xs bg-[#38BDF8]" /> 蓝门
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-xs border border-[#E6CDB2] bg-[#FFFBF4]" /> 地面
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-xs border border-[#C88A55] bg-[#F5D3A2]" /> 高台
        </span>
      </div>
    </div>
  );
}

export function StageSelectView({ saveData, onBack, onStartBattle }: StageSelectViewProps) {
  const [selectedStageId, setSelectedStageId] = useState<string>(STAGES[0].id);
  const [squadIds, setSquadIds] = useState<string[]>(() =>
    saveData.lastSquadIds.length > 0 ? saveData.lastSquadIds : OPERATORS.map((o) => o.id),
  );

  const selectedStage = STAGES.find((s) => s.id === selectedStageId) ?? STAGES[0];
  const progress = saveData.stageProgress[selectedStage.id];

  const stageEnemies = useMemo(() => {
    const ids = Array.from(new Set(selectedStage.spawns.map((s) => s.enemyId)));
    return ids.map((id) => ENEMY_MAP[id]).filter(Boolean);
  }, [selectedStage]);

  const toggleSquadMember = (opId: string) => {
    setSquadIds((prev) => {
      if (prev.includes(opId)) {
        if (prev.length <= 1) return prev;
        return prev.filter((id) => id !== opId);
      }
      return [...prev, opId];
    });
  };

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-gradient-to-b from-[#FFF9F0] to-[#F7E3CC] text-[#4A3728]">
      {/* Header */}
      <header className="dessert-topbar flex items-center justify-between px-6 py-3.5 backdrop-blur-md">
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
            <h1 className="text-lg font-black text-[#4A3728]">作战关卡选择</h1>
            <p className="text-[11px] font-medium text-[#8C6D56]">
              预览关卡地形、敌方甜点情报与出击小队编成
            </p>
          </div>
        </div>
        <span className="flex items-center gap-1.5 rounded-full border border-[#E2C7A8] bg-[#FFF8EC] px-3 py-1 text-xs font-extrabold text-[#8C6D56] shadow-2xs">
          <img src={UI_ICONS.stars} alt="" className="h-4 w-4 object-contain" draggable={false} />
          共 {STAGES.length} 个战区
        </span>
      </header>

      {/* Content */}
      <main className="mx-auto flex w-full max-w-6xl flex-1 gap-6 overflow-hidden p-6">
        {/* Left Stage Cards */}
        <section className="dessert-scroll flex w-80 shrink-0 flex-col gap-3 overflow-y-auto pr-1.5">
          {STAGES.map((stage) => {
            const active = stage.id === selectedStage.id;
            const stProg = saveData.stageProgress[stage.id];
            const earnedStars = stProg?.stars ?? 0;

            return (
              <button
                key={stage.id}
                type="button"
                onClick={() => {
                  soundManager.playUiClick();
                  setSelectedStageId(stage.id);
                }}
                className={`dessert-btn-jelly flex cursor-pointer flex-col gap-2 rounded-3xl border-3 p-4 text-left ${
                  active
                    ? 'border-[#D97706] bg-[#FFFDF9] shadow-md'
                    : 'border-[#E6CDB2] bg-[#FFFBF5]/85 hover:border-[#E59856] hover:bg-[#FFFDF9]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 rounded-xl border border-[#E59856] bg-[#FAD6A5] px-2.5 py-0.5 text-xs font-black text-[#5C3D2E]">
                    {earnedStars >= 3 && (
                      <img
                        src={UI_ICONS.victoryCrest}
                        alt="三星徽章"
                        className="h-4 w-4 object-contain"
                        draggable={false}
                      />
                    )}
                    {stage.code}
                  </span>
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3].map((i) => (
                      <Star
                        key={i}
                        className={`h-4 w-4 ${
                          i <= earnedStars
                            ? 'fill-[#FACC15] text-[#D97706]'
                            : 'fill-[#EFE2D2] text-[#D6BFA8]'
                        }`}
                      />
                    ))}
                  </div>
                </div>
                <div>
                  <div className="text-base font-black text-[#4A3728]">{stage.name}</div>
                  <div className="text-xs font-semibold text-[#8C6D56]">{stage.subtitle}</div>
                </div>
                <div className="tabular-nums flex items-center gap-2.5 text-[11px] font-bold text-[#9A5B25]">
                  <span>初始费用 {stage.initialCost}</span>
                  <span>·</span>
                  <span>防线 {stage.initialLife}</span>
                  {stProg && (
                    <>
                      <span>·</span>
                      <span>通关 {stProg.clears} 次</span>
                    </>
                  )}
                </div>
              </button>
            );
          })}
        </section>

        {/* Right Stage Briefing & Squad Check */}
        <section className="flex flex-1 flex-col justify-between gap-4 overflow-y-auto rounded-3xl border-3 border-[#E2C7A8] bg-[#FFFDF9]/95 p-6 shadow-lg">
          <div className="space-y-5">
            {/* Title + MiniMap */}
            <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-[#F3E1CC] pb-4">
              <div className="max-w-md">
                <div className="mb-1 flex items-center gap-2">
                  <span className="rounded-xl bg-[#FAD6A5] px-2.5 py-0.5 text-xs font-black text-[#5C3D2E]">
                    {selectedStage.code}
                  </span>
                  <h2 className="text-2xl font-black text-[#4A3728]">{selectedStage.name}</h2>
                </div>
                <p className="text-xs font-medium leading-relaxed text-[#6B4F3B]">
                  {selectedStage.description}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] font-bold">
                  <span className="rounded-lg bg-[#FFF1F2] px-2.5 py-1 text-[#BE123C]">
                    红门出怪 · 蓝门守备 {selectedStage.initialLife}
                  </span>
                  <span className="tabular-nums rounded-lg bg-[#FEFCE8] px-2.5 py-1 text-[#B45309]">
                    初始费用 {selectedStage.initialCost} (+{selectedStage.costRegenPerSec}/s)
                  </span>
                  <span className="tabular-nums rounded-lg bg-[#E0F2FE] px-2.5 py-1 text-[#0369A1]">
                    部署上限 {selectedStage.deploymentLimit ?? 8}
                  </span>
                  {(selectedStage.initialCrateStock ?? 0) > 0 && (
                    <span className="tabular-nums rounded-lg bg-[#FEF3C7] px-2.5 py-1 text-[#92400E]">
                      糖霜路障箱 ×{selectedStage.initialCrateStock}
                    </span>
                  )}
                  {(selectedStage.terrainTraits?.length ?? 0) > 0 && (
                    <span className="tabular-nums rounded-lg bg-[#EDE9FE] px-2.5 py-1 text-[#5B21B6]">
                      特殊地形 ×{selectedStage.terrainTraits!.length}
                    </span>
                  )}
                  {(selectedStage.initialDevices?.length ?? 0) > 0 && (
                    <span className="tabular-nums rounded-lg bg-[#DCFCE7] px-2.5 py-1 text-[#166534]">
                      战场装置 ×{selectedStage.initialDevices!.length}
                    </span>
                  )}
                  {progress && (
                    <span className="rounded-lg bg-[#ECFDF5] px-2.5 py-1 text-[#065F46]">
                      最佳纪录：{progress.stars} 星
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-col items-end gap-1.5">
                <span className="flex items-center gap-1 text-[11px] font-bold text-[#8C6D56]">
                  <MapPin className="h-3.5 w-3.5 text-[#FB7185]" />
                  战场地形预览
                </span>
                <StageMiniMap stage={selectedStage} />
              </div>
            </div>

            {/* Enemy Intel */}
            <div>
              <h3 className="mb-2 text-xs font-black tracking-wide text-[#8C6D56]">
                本关出没敌方甜点（共 {stageEnemies.length} 种）
              </h3>
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
                {stageEnemies.map((enemy) => (
                  <div
                    key={enemy.id}
                    className="flex items-start gap-2.5 rounded-2xl border-2 border-[#F3E1CC] bg-[#FFF8EE] p-3"
                  >
                    <ChibiAvatar visual={enemy.visual} size={42} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-black text-[#4A3728]">
                          {enemy.name}
                        </span>
                        {enemy.isFlying && (
                          <span className="shrink-0 rounded bg-[#E0F2FE] px-1 text-[9px] font-bold text-[#0369A1]">
                            空中
                          </span>
                        )}
                        {enemy.isStealth && (
                          <span className="shrink-0 rounded bg-[#F3E8FF] px-1 text-[9px] font-bold text-[#7E22CE]">
                            隐匿
                          </span>
                        )}
                        {(enemy.tauntLevel ?? 0) > 0 && (
                          <span className="shrink-0 rounded bg-[#FEF3C7] px-1 text-[9px] font-bold text-[#B45309]">
                            嘲讽+{enemy.tauntLevel}
                          </span>
                        )}
                        {(enemy.initialShield ?? 0) > 0 && (
                          <span className="shrink-0 rounded bg-[#F1F5F9] px-1 text-[9px] font-bold text-[#334155]">
                            白盾
                          </span>
                        )}
                        {(enemy.blockConsume ?? 1) > 1 && (
                          <span className="shrink-0 rounded bg-[#FFE4E6] px-1 text-[9px] font-bold text-[#BE123C]">
                            占{enemy.blockConsume}阻挡
                          </span>
                        )}
                        {enemy.unblockable && (
                          <span className="shrink-0 rounded bg-[#FCE7F3] px-1 text-[9px] font-bold text-[#9D174D]">
                            不可阻挡
                          </span>
                        )}
                        {enemy.damageType === 'true' && (
                          <span className="shrink-0 rounded bg-[#FEF9C3] px-1 text-[9px] font-bold text-[#854D0E]">
                            真伤
                          </span>
                        )}
                        {((enemy.physicalDodge ?? 0) > 0 || (enemy.artsDodge ?? 0) > 0) && (
                          <span className="shrink-0 rounded bg-[#E0E7FF] px-1 text-[9px] font-bold text-[#3730A3]">
                            闪避
                          </span>
                        )}
                        {enemy.weight !== undefined && (
                          <span className="shrink-0 rounded bg-[#FEF3C7] px-1 text-[9px] font-bold text-[#78350F]">
                            重{enemy.weight}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-[10px] leading-snug text-[#785A43]">
                        {enemy.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Squad Selector */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-xs font-black tracking-wide text-[#8C6D56]">
                  <Users className="h-4 w-4 text-[#D97706]" />
                  出击编队（点击勾选上场干员，已选 {squadIds.length}/{OPERATORS.length} 人）
                </h3>
                {squadIds.length < OPERATORS.length && (
                  <button
                    type="button"
                    onClick={() => {
                      soundManager.playUiClick();
                      setSquadIds(OPERATORS.map((o) => o.id));
                    }}
                    className="dessert-chip-pill cursor-pointer rounded-full bg-[#FDEBD2] px-2.5 py-0.5 text-[11px] font-extrabold text-[#9A5B25] hover:bg-[#FAD6A5]"
                  >
                    全员上阵
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-2.5">
                {OPERATORS.map((op) => {
                  const selected = squadIds.includes(op.id);
                  return (
                    <button
                      key={op.id}
                      type="button"
                      onClick={() => {
                        soundManager.playUiClick();
                        toggleSquadMember(op.id);
                      }}
                      className={`dessert-chip-pill flex cursor-pointer items-center gap-2 rounded-2xl border-2 px-3 py-2 text-left ${
                        selected
                          ? 'border-[#10B981] bg-[#ECFDF5] shadow-xs'
                          : 'border-[#E6CDB2] bg-[#FFF8EE] opacity-65 hover:opacity-100'
                      }`}
                    >
                      <OperatorAvatar visual={op.visual} name={op.name} size={34} />
                      <div>
                        <div className="flex items-center gap-1">
                          <span className="text-xs font-black text-[#4A3728]">{op.name}</span>
                          <span className="rounded bg-[#FDEBD2] px-1 py-0.2 text-[9px] font-bold text-[#9A5B25]">
                            {ROLE_SHORT_LABELS[op.role]}
                          </span>
                        </div>
                        <div className="tabular-nums text-[10px] font-bold text-[#8C6D56]">
                          费用 {op.cost} ·{' '}
                          {op.deployType === 'ground'
                            ? '地面'
                            : op.deployType === 'all'
                              ? '双栖'
                              : '高台'}
                        </div>
                      </div>
                      <div
                        className={`ml-1 flex h-5 w-5 items-center justify-center rounded-full border ${
                          selected
                            ? 'border-[#059669] bg-[#10B981] text-white'
                            : 'border-[#D6BFA8] bg-white text-transparent'
                        }`}
                      >
                        <Check className="h-3 w-3" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Launch Battle Button */}
          <div className="flex items-center justify-between border-t-2 border-[#F3E1CC] pt-4">
            <img
              src={UI_DECORS.creamDivider}
              alt=""
              className="hidden h-5 w-auto object-contain opacity-80 sm:block"
              draggable={false}
            />
            <button
              type="button"
              onClick={() => {
                soundManager.playUiClick();
                onStartBattle(selectedStage, squadIds);
              }}
              className="dessert-btn-jelly dessert-btn-shine dessert-btn-shine-auto group flex cursor-pointer items-center gap-2.5 rounded-2xl border-3 border-[#D97706] bg-gradient-to-r from-[#FEF08A] via-[#FDE047] to-[#FAD6A5] px-7 py-2.5 text-base font-black text-[#5C3D2E] shadow-md hover:shadow-lg"
            >
              <img
                src={UI_ICONS.battleEmblem}
                alt=""
                className="h-7 w-7 object-contain drop-shadow-2xs transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6"
                draggable={false}
              />
              <span>开始作战 · {selectedStage.code}</span>
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
