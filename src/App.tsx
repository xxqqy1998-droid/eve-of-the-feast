import { useCallback, useEffect, useState } from 'react';
import { registerDefaultBgmPack } from './audio/defaultBgmPack';
import { registerDefaultSfxPack } from './audio/defaultSfxPack';
import { soundManager } from './audio/SoundManager';

registerDefaultSfxPack(soundManager);
registerDefaultBgmPack(soundManager);
import {
  DEFAULT_BATTLE_KEYBINDINGS,
  type BattleKeybindings,
} from './data/keybindings';
import {
  clearSaveData,
  loadSaveData,
  recordStageClear,
  writeSaveData,
  type GameSaveData,
} from './data/saveStore';
import { SANDBOX_STAGE } from './data/stages';
import type { StageDef } from './data/types';
import type { HomeWallpaperId } from './data/wallpapers';
import { BattleView } from './ui/BattleView';
import { HomeView } from './ui/HomeView';
import { OperatorRosterView } from './ui/OperatorRosterView';
import { RigLabView } from './ui/RigLabView';
import { StageSelectView } from './ui/StageSelectView';

type Screen = 'home' | 'stages' | 'operators' | 'battle' | 'riglab';

export function App() {
  const [screen, setScreen] = useState<Screen>('home');
  const [saveData, setSaveData] = useState<GameSaveData>(() => loadSaveData());
  const [activeStage, setActiveStage] = useState<StageDef>(SANDBOX_STAGE);
  const [activeSquadIds, setActiveSquadIds] = useState<string[]>(() => loadSaveData().lastSquadIds);

  useEffect(() => {
    soundManager.setMuted(saveData.soundMuted);
  }, [saveData.soundMuted]);

  useEffect(() => {
    soundManager.setBgmMuted(saveData.bgmMuted);
  }, [saveData.bgmMuted]);

  useEffect(() => {
    soundManager.setVoiceLanguage(saveData.voiceLanguage);
  }, [saveData.voiceLanguage]);

  useEffect(() => {
    if (screen === 'home') {
      soundManager.setBgmScene('home');
    } else if (screen === 'battle') {
      const hasBoss = activeStage.spawns.some((s) => s.enemyId.includes('boss'));
      soundManager.setBgmScene(hasBoss ? 'boss' : 'battle');
    } else {
      soundManager.setBgmScene('stages');
    }
  }, [screen, activeStage]);

  const handleToggleMute = useCallback(() => {
    setSaveData((prev) => {
      const updated = { ...prev, soundMuted: !prev.soundMuted };
      writeSaveData(updated);
      return updated;
    });
  }, []);

  const handleToggleBgmMute = useCallback(() => {
    setSaveData((prev) => {
      const updated = { ...prev, bgmMuted: !prev.bgmMuted };
      writeSaveData(updated);
      return updated;
    });
  }, []);

  const handleToggleVoiceLanguage = useCallback(() => {
    setSaveData((prev) => {
      const updated = {
        ...prev,
        voiceLanguage: prev.voiceLanguage === 'zh' ? ('ja' as const) : ('zh' as const),
      };
      writeSaveData(updated);
      return updated;
    });
  }, []);

  const handleStartBattle = useCallback((stage: StageDef, squadIds: string[]) => {
    setSaveData((prev) => {
      const updated = { ...prev, lastSquadIds: squadIds };
      writeSaveData(updated);
      return updated;
    });
    setActiveStage(stage);
    setActiveSquadIds(squadIds);
    setScreen('battle');
  }, []);

  const handleVictory = useCallback((stageId: string, stars: number) => {
    setSaveData(recordStageClear(stageId, stars));
  }, []);

  const handleChangeAssistant = useCallback((operatorId: string) => {
    setSaveData((prev) => {
      const updated = { ...prev, assistantOperatorId: operatorId };
      writeSaveData(updated);
      return updated;
    });
  }, []);

  const handleChangeWallpaper = useCallback((homeWallpaperId: HomeWallpaperId) => {
    setSaveData((prev) => {
      const updated = { ...prev, homeWallpaperId };
      writeSaveData(updated);
      return updated;
    });
  }, []);

  const handleResetSave = useCallback(() => {
    const fresh = clearSaveData();
    setSaveData(fresh);
    setActiveSquadIds(fresh.lastSquadIds);
  }, []);

  const handleChangeKeybindings = useCallback((next: BattleKeybindings) => {
    setSaveData((prev) => {
      const updated: GameSaveData = { ...prev, battleKeybindings: next };
      writeSaveData(updated);
      return updated;
    });
  }, []);

  const handleResetKeybindings = useCallback(() => {
    handleChangeKeybindings({ ...DEFAULT_BATTLE_KEYBINDINGS });
  }, [handleChangeKeybindings]);

  if (screen === 'battle') {
    return (
      <BattleView
        key={activeStage.id}
        stage={activeStage}
        squadIds={activeSquadIds}
        soundMuted={saveData.soundMuted}
        onToggleMute={handleToggleMute}
        bgmMuted={saveData.bgmMuted}
        onToggleBgmMute={handleToggleBgmMute}
        voiceLanguage={saveData.voiceLanguage}
        onToggleVoiceLanguage={handleToggleVoiceLanguage}
        keybindings={saveData.battleKeybindings}
        onChangeKeybindings={handleChangeKeybindings}
        onResetKeybindings={handleResetKeybindings}
        onExit={() => setScreen('stages')}
        onVictory={handleVictory}
      />
    );
  }

  if (screen === 'stages') {
    return (
      <StageSelectView
        saveData={saveData}
        onBack={() => setScreen('home')}
        onStartBattle={handleStartBattle}
      />
    );
  }

  if (screen === 'operators') {
    return (
      <OperatorRosterView
        voiceLanguage={saveData.voiceLanguage}
        onToggleVoiceLanguage={handleToggleVoiceLanguage}
        onBack={() => setScreen('home')}
      />
    );
  }

  if (screen === 'riglab') {
    return <RigLabView onBack={() => setScreen('home')} />;
  }

  return (
    <HomeView
      saveData={saveData}
      onGoStages={() => setScreen('stages')}
      onGoOperators={() => setScreen('operators')}
      onGoRigLab={() => setScreen('riglab')}
      onChangeAssistant={handleChangeAssistant}
      onChangeWallpaper={handleChangeWallpaper}
      onToggleMute={handleToggleMute}
      onToggleBgmMute={handleToggleBgmMute}
      onToggleVoiceLanguage={handleToggleVoiceLanguage}
      onChangeKeybindings={handleChangeKeybindings}
      onResetKeybindings={handleResetKeybindings}
      onResetSave={handleResetSave}
    />
  );
}

export default App;
