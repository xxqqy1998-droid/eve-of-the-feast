import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { soundManager } from '../audio/SoundManager';
import type { DessertModPackage, InstalledModEntry } from '../data/modTypes';
import type { GameSaveData } from '../data/saveStore';
import type { StageWorkbenchSession } from '../data/stageWorkbenchHelpers';
import type { StageDef } from '../data/types';
import { ModManagerPanel } from './ModManagerPanel';
import { OperatorWorkbenchView } from './OperatorWorkbenchView';
import { StageWorkbenchView } from './StageWorkbenchView';

export type WorkshopTab = 'stages' | 'operator' | 'mods';

export interface SweetWorkshopViewProps {
  saveData: GameSaveData;
  onSaveCustomStage: (stage: StageDef) => void;
  onDeleteCustomStage: (stageId: string) => void;
  onPlaytestStage: (stage: StageDef) => void;
  onSaveModPackage: (pkg: DessertModPackage, source: 'workbench' | 'zip' | 'directory') => void;
  onUpdateMods: (nextMods: InstalledModEntry[]) => void;
  onBack: () => void;
  initialTab?: WorkshopTab;
  activeTab?: WorkshopTab;
  onTabChange?: (tab: WorkshopTab) => void;
  stageSession?: StageWorkbenchSession | null;
  onStageSessionChange?: (session: StageWorkbenchSession) => void;
}

const WORKSHOP_TABS: { id: WorkshopTab; label: string; hint: string }[] = [
  { id: 'stages', label: '工作台 1 · 地图波次', hint: '绘制地形、路线与波次' },
  { id: 'operator', label: '工作台 2 · 干员动骨卡池台', hint: '干员、骨骼、积木技能与卡池' },
  { id: 'mods', label: '扩展包 · Mod 管理器', hint: '导入、排序与导出扩展包' },
];

export function SweetWorkshopView({
  saveData,
  onSaveCustomStage,
  onDeleteCustomStage,
  onPlaytestStage,
  onSaveModPackage,
  onUpdateMods,
  onBack,
  initialTab = 'stages',
  activeTab,
  onTabChange,
  stageSession,
  onStageSessionChange,
}: SweetWorkshopViewProps) {
  const [internalTab, setInternalTab] = useState<WorkshopTab>(initialTab);
  const [internalStageSession, setInternalStageSession] = useState<StageWorkbenchSession | null>(null);

  const tab = activeTab ?? internalTab;
  const setTab = (nextTab: WorkshopTab) => {
    setInternalTab(nextTab);
    onTabChange?.(nextTab);
  };

  const effectiveStageSession = stageSession !== undefined ? stageSession : internalStageSession;
  const handleStageSessionChange = onStageSessionChange ?? setInternalStageSession;

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-gradient-to-b from-[#FFF9F0] to-[#F7E3CC] text-[#4A3728]">
      <header className="dessert-topbar flex flex-wrap items-center justify-between gap-3 px-5 py-2.5 backdrop-blur-md">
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
            <h1 className="text-base font-black text-[#4A3728]">甜品工坊 · 甜蜜创作工坊</h1>
            <p className="text-[11px] font-medium text-[#8C6D56]">关卡、干员与扩展包的一站式创作中心</p>
          </div>
        </div>
        <span className="rounded-full bg-[#FFF8EC] px-3 py-1 text-[11px] font-black text-[#9A5B25]">
          当前：{WORKSHOP_TABS.find((entry) => entry.id === tab)?.label}
        </span>
      </header>

      <nav className="dessert-scroll mx-auto flex w-full max-w-[1500px] flex-wrap items-center gap-2 overflow-x-auto px-5 py-2">
        {WORKSHOP_TABS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            aria-current={tab === entry.id ? 'page' : undefined}
            onClick={() => {
              soundManager.playUiClick();
              setTab(entry.id);
            }}
            className={`flex cursor-pointer flex-col items-start rounded-2xl border-2 px-3.5 py-1.5 text-left transition ${
              tab === entry.id
                ? 'border-[#D97706] bg-gradient-to-r from-[#FEF08A] to-[#FAD6A5] shadow-sm'
                : 'border-[#E2C7A8] bg-[#FFF8EC] hover:bg-[#FDEBD2]'
            }`}
          >
            <span className="text-xs font-black text-[#5C3D2E]">{entry.label}</span>
            <span className="text-[10px] font-semibold text-[#8C6D56]">{entry.hint}</span>
          </button>
        ))}
      </nav>

      <div className="min-h-0 flex-1">
        {tab === 'stages' && (
          <StageWorkbenchView
            saveData={saveData}
            session={effectiveStageSession}
            onSessionChange={handleStageSessionChange}
            onSaveCustomStage={onSaveCustomStage}
            onDeleteCustomStage={onDeleteCustomStage}
            onPlaytestStage={onPlaytestStage}
            onBack={onBack}
          />
        )}
        {tab === 'operator' && (
          <OperatorWorkbenchView saveData={saveData} onSaveModPackage={onSaveModPackage} />
        )}
        {tab === 'mods' && <ModManagerPanel saveData={saveData} onUpdateMods={onUpdateMods} />}
      </div>
    </div>
  );
}
