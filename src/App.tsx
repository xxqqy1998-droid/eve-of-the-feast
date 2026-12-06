import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { registerDefaultBgmPack } from './audio/defaultBgmPack';
import { registerDefaultSfxPack } from './audio/defaultSfxPack';
import { resolveStageBgm } from './audio/stageBgm';
import { soundManager } from './audio/SoundManager';
import type { BattleSquadMember } from './core/types';
import { ENEMY_MAP } from './data/enemies';

registerDefaultSfxPack(soundManager);
registerDefaultBgmPack(soundManager);
import {
  DEFAULT_BATTLE_KEYBINDINGS,
  type BattleKeybindings,
} from './data/keybindings';
import {
  getEffectiveModStages,
  getEffectiveOperatorCatalog,
  resolveOperatorDef,
  syncInstalledModsToRuntime,
} from './data/modRuntime';
import type { DessertModPackage, InstalledModEntry } from './data/modTypes';
import { buildBattleSquadMember, createDefaultOperatorGrowth, getOperatorEliteMax, getUnlockedSkillSlots } from './data/progression';
import {
  applyAnnihilationRewards,
  applyStageRewards,
  clearSaveData,
  deleteCustomStageSave,
  exportSaveJson,
  hydrateDesktopSave,
  importSaveJson,
  loadDesktopLocalMods,
  loadSaveData,
  recordTheaterArchiveView,
  upsertCustomStageSave,
  writeSaveData,
  type GameSaveData,
} from './data/saveStore';
import { fileSystemAdapter, storageAdapter } from './platform/desktopBridge';
import { SANDBOX_STAGE, getNextStageInSequence, isStoryOnlyStage, resolveStoryOnlyScriptId } from './data/stages';
import { resolveSideStoryStageUnlock } from './data/sideStories';
import type { StageWorkbenchSession } from './data/stageWorkbenchHelpers';
import { THEATER_SCRIPT_MAP } from './data/theaterScripts';
import type { StageDef } from './data/types';
import type { HomeWallpaperId } from './data/wallpapers';
import {
  BattleView,
  type StageBattleEndOutcome,
  type StageVictoryRewardSummary,
} from './ui/BattleView';
import { HomeView } from './ui/HomeView';
import { OperatorRosterView } from './ui/OperatorRosterView';
import { RigLabView } from './ui/RigLabView';
import { ShopAndGachaView } from './ui/ShopAndGachaView';
import { StageSelectView } from './ui/StageSelectView';
import { SweetWorkshopView } from './ui/SweetWorkshopView';
import { TheaterArchiveView } from './ui/TheaterArchiveView';
import { TheaterDialogPlayer } from './ui/TheaterDialogPlayer';

const CombatCodexView = lazy(() => import('./ui/CombatCodexView').then(({ CombatCodexView }) => ({ default: CombatCodexView })));

type Screen = 'home' | 'stages' | 'operators' | 'battle' | 'riglab' | 'shop' | 'workbench' | 'archive' | 'combat-codex';

export function App() {
  const [screen, setScreen] = useState<Screen>('home');
  const [saveData, setSaveData] = useState<GameSaveData>(() => loadSaveData());
  const [activeStage, setActiveStage] = useState<StageDef>(SANDBOX_STAGE);
  const [resumeStageId, setResumeStageId] = useState<string>();
  const [activeSquadIds, setActiveSquadIds] = useState<string[]>(() => loadSaveData().lastSquadIds);
  const [activeSquadMembers, setActiveSquadMembers] = useState<BattleSquadMember[]>([]);
  const [battleRewards, setBattleRewards] = useState<StageVictoryRewardSummary | null>(null);
  const [battleReturnScreen, setBattleReturnScreen] = useState<'stages' | 'workbench'>('stages');
  const [workshopTab, setWorkshopTab] = useState<'stages' | 'operator' | 'mods'>('stages');
  const [stageWorkbenchSession, setStageWorkbenchSession] = useState<StageWorkbenchSession | null>(null);
  const [activePostScriptId, setActivePostScriptId] = useState<string | null>(null);
  const [pendingPreBattle, setPendingPreBattle] = useState<{
    stage: StageDef;
    squadIds: string[];
    returnTo: 'stages' | 'workbench';
  } | null>(null);
  const [activeStoryNode, setActiveStoryNode] = useState<{
    stage: StageDef;
    squadIds: string[];
  } | null>(null);

  const modRuntime = useMemo(
    () => syncInstalledModsToRuntime(saveData.installedMods),
    [saveData.installedMods],
  );
  const effectiveOperators = useMemo(
    () => getEffectiveOperatorCatalog(saveData.installedMods),
    [saveData.installedMods],
  );
  const effectiveModStages = useMemo(
    () => getEffectiveModStages(saveData.installedMods),
    [saveData.installedMods],
  );
  const allCustomStages = useMemo(() => {
    const byId = new Map<string, StageDef>();
    for (const s of saveData.customStages) byId.set(s.id, s);
    for (const s of effectiveModStages) {
      if (!byId.has(s.id)) byId.set(s.id, s);
    }
    return Array.from(byId.values());
  }, [effectiveModStages, saveData.customStages]);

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
    let cancelled = false;
    hydrateDesktopSave()
      .then((restored) => {
        if (cancelled || !restored) return;
        setSaveData((prev) => {
          const previousTime = prev.lastSavedAt ?? 0;
          const restoredTime = restored.lastSavedAt ?? 0;
          return restoredTime >= previousTime ? restored : prev;
        });
      })
      .catch(() => {
        // Desktop hydration is best-effort; localStorage remains usable.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!fileSystemAdapter.isDesktop) return;
    let cancelled = false;
    loadDesktopLocalMods()
      .then((packages) => {
        if (cancelled || packages.length === 0) return;
        setSaveData((prev) => {
          const installedMods = [...prev.installedMods];
          let changed = false;
          for (const pkg of packages) {
            const index = installedMods.findIndex((mod) => mod.pkg.manifest.id === pkg.manifest.id);
            if (index >= 0) {
              const existing = installedMods[index];
              installedMods[index] = {
                ...existing,
                pkg,
                source: 'directory',
              };
            } else {
              installedMods.push({
                pkg,
                source: 'directory',
                enabled: true,
                installedAt: Date.now(),
              });
            }
            changed = true;
          }
          if (!changed) return prev;
          const updated = { ...prev, installedMods };
          writeSaveData(updated);
          return updated;
        });
      })
      .catch(() => {
        // Ignore unreadable local mods directories.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const isStoryOverlayActive = Boolean(
    pendingPreBattle || activePostScriptId || activeStoryNode,
  );

  useEffect(() => {
    if (screen === 'home') {
      soundManager.setBgmScene('home');
    } else if (screen === 'battle') {
      if (isStoryOverlayActive) {
        // Post-battle AVG or next-stage pre-battle AVG after victory must leave combat/boss BGM
        soundManager.setBgmScene('stages');
      } else {
        const { scene, trackKey } = resolveStageBgm(activeStage, ENEMY_MAP);
        soundManager.setBgmScene(scene, trackKey);
      }
    } else {
      soundManager.setBgmScene('stages');
    }
  }, [screen, activeStage, isStoryOverlayActive]);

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

  const handleUpdateSave = useCallback((nextSave: GameSaveData) => {
    writeSaveData(nextSave);
    setSaveData(nextSave);
  }, []);

  /** Module C-3：把已观看的剧场脚本写入回放图鉴，并立即持久化。 */
  const handleRecordTheaterView = useCallback((scriptId: string | undefined) => {
    if (scriptId) setSaveData(recordTheaterArchiveView(scriptId));
  }, []);

  const launchStageBattle = useCallback(
    (stage: StageDef, squadIds: string[], returnTo: 'stages' | 'workbench' = 'stages') => {
      const members: BattleSquadMember[] = squadIds
        .map((opId) => {
          const op = resolveOperatorDef(opId, effectiveOperators);
          if (!op) return null;
          const isOwned = Boolean(saveData.ownedOperators[opId]);
          const trialElite = getOperatorEliteMax(op);
          const growth = isOwned
            ? (saveData.operatorGrowth[opId] ?? createDefaultOperatorGrowth(op))
            : stage.stageKind === 'trial'
              ? {
                  ...createDefaultOperatorGrowth(op),
                  level: 40,
                  elite: trialElite,
                  trust: 100,
                  skillLevels: op.skills.map(() => 7),
                  moduleLevel: trialElite === 2 ? 1 : 0,
                  equippedSkillIndices: op.skills.map((_, i) => i).slice(0, getUnlockedSkillSlots(trialElite)),
                }
              : createDefaultOperatorGrowth(op);
          return buildBattleSquadMember(op, growth);
        })
        .filter((member): member is BattleSquadMember => member !== null);

      setBattleRewards(null);
      setActivePostScriptId(null);
      setBattleReturnScreen(returnTo);
      setActiveStage(stage);
      if (returnTo === 'stages') setResumeStageId(stage.id);
      setActiveSquadIds(squadIds);
      setActiveSquadMembers(members);
      setScreen('battle');
    },
    [effectiveOperators, saveData.operatorGrowth, saveData.ownedOperators],
  );

  const handleStartBattle = useCallback(
    (stage: StageDef, squadIds: string[]) => {
      if (stage.stageKind === 'side-story') {
        const { stageProgress, ownedOperators } = loadSaveData();
        if (!resolveSideStoryStageUnlock(stage, stageProgress, undefined, ownedOperators).unlocked) return;
      }
      if (stage.stageKind !== 'trial' && stage.stageKind !== 'custom') {
        setSaveData((prev) => {
          const updated = { ...prev, lastSquadIds: squadIds };
          writeSaveData(updated);
          return updated;
        });
      }

      if (isStoryOnlyStage(stage)) {
        const storyId = resolveStoryOnlyScriptId(stage);
        if (storyId && THEATER_SCRIPT_MAP[storyId]) {
          setActiveStoryNode({ stage, squadIds });
          return;
        }
      }

      const preId = stage.beforeScriptId;
      if (preId && THEATER_SCRIPT_MAP[preId]) {
        setPendingPreBattle({ stage, squadIds, returnTo: 'stages' });
        return;
      }

      launchStageBattle(stage, squadIds, 'stages');
    },
    [launchStageBattle],
  );

  const completeStoryOnlyStage = useCallback(
    (storyStage: StageDef) => {
      const res = applyStageRewards(storyStage, 3, {
        isChallenge: false,
        operatorCatalog: effectiveOperators,
      });
      setSaveData(res.save);
    },
    [effectiveOperators],
  );

  const handlePlaytestCustomStage = useCallback(
    (stage: StageDef) => {
      const owned = effectiveOperators
        .filter((op) => saveData.ownedOperators[op.id])
        .map((op) => op.id);
      const squad =
        owned.length > 0 ? owned : effectiveOperators.slice(0, 6).map((op) => op.id);
      launchStageBattle(stage, squad, 'workbench');
    },
    [effectiveOperators, launchStageBattle, saveData.ownedOperators],
  );

  const handleVictory = useCallback(
    (_stageId: string, stars: number, defeatedByEnemyId?: Record<string, number>) => {
      const res = applyStageRewards(activeStage, stars, {
        isChallenge: activeStage.stageKind === 'challenge',
        operatorCatalog: effectiveOperators,
        defeatedByEnemyId,
      });
      setSaveData(res.save);
      setBattleRewards({
        firstClear: res.firstClear,
        gainedTokens: res.gainedTokens,
        gainedTickets: res.gainedTickets,
        unlockedOperatorId: res.unlockedOperatorId,
        gainedMaterials: res.gainedMaterials,
        enemyDropMaterials: res.enemyDropMaterials,
      });
    },
    [activeStage, effectiveOperators],
  );

  const handleBattleEnd = useCallback(
    (outcome: StageBattleEndOutcome) => {
      if (activeStage.stageKind === 'endless') {
        const res = applyAnnihilationRewards(activeStage, {
          phase: outcome.phase,
          defeatedEnemies: outcome.defeatedEnemies,
          leakedEnemies: outcome.leakedEnemies,
          reachedWave: outcome.currentWave,
          defeatedByEnemyId: outcome.defeatedByEnemyId,
        });
        setSaveData(res.save);
        setBattleRewards({
          firstClear: false,
          gainedTokens: res.gainedTokens,
          gainedTickets: 0,
          gainedMaterials: res.gainedMaterials,
          enemyDropMaterials: res.enemyDropMaterials,
          annihilation: {
            defeatedEnemies: outcome.defeatedEnemies,
            leakedEnemies: outcome.leakedEnemies,
            reachedWave: outcome.currentWave,
            reachedTierLabel: res.reachedTier?.label,
            nextTierMinKills: res.nextTier?.minKills,
            bestKills: res.bestKills,
            bestWave: res.bestWave,
            isNewRecord: res.isNewRecord,
          },
        });
        return;
      }
      if (outcome.phase === 'victory') {
        handleVictory(outcome.stageId, outcome.stars, outcome.defeatedByEnemyId);
      }
    },
    [activeStage, handleVictory],
  );

  const handleSaveCustomStage = useCallback((stage: StageDef) => {
    setSaveData(upsertCustomStageSave(stage));
  }, []);

  const handleDeleteCustomStage = useCallback((stageId: string) => {
    setSaveData(deleteCustomStageSave(stageId));
  }, []);

  const handleSaveModPackage = useCallback(
    (pkg: DessertModPackage, source: 'workbench' | 'zip' | 'directory') => {
      setSaveData((prev) => {
        const modId = pkg.manifest.id;
        const existingIndex = prev.installedMods.findIndex((m) => m.pkg.manifest.id === modId);
        const now = Date.now();
        const nextEntry: InstalledModEntry =
          existingIndex >= 0
            ? { ...prev.installedMods[existingIndex], pkg, source, enabled: true }
            : { pkg, source, enabled: true, installedAt: now };
        const installedMods =
          existingIndex >= 0
            ? prev.installedMods.map((entry, idx) => (idx === existingIndex ? nextEntry : entry))
            : [...prev.installedMods, nextEntry];
        const updated = { ...prev, installedMods };
        writeSaveData(updated);
        return updated;
      });
    },
    [],
  );

  const handleUpdateMods = useCallback((installedMods: InstalledModEntry[]) => {
    setSaveData((prev) => {
      const updated = { ...prev, installedMods };
      writeSaveData(updated);
      return updated;
    });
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
    setStageWorkbenchSession(null);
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

  const handleExportSave = useCallback(() => {
    try {
      const blob = new Blob([exportSaveJson(saveData)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'eve-of-the-feast-save-v5.json';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch {
      // Download can fail in restricted embeds; the save itself is untouched.
    }
  }, [saveData]);

  const handleImportSaveJson = useCallback((jsonText: string) => {
    const result = importSaveJson(jsonText);
    if (!result.ok) {
      return { ok: false, message: result.reason };
    }
    setSaveData(result.save);
    setActiveSquadIds(result.save.lastSquadIds);
    return {
      ok: true,
      message: `存档已恢复：v${result.sourceVersion} → v${result.save.saveVersion}，共 ${Object.keys(result.save.stageProgress).length} 关进度。`,
    };
  }, []);

  const renderStoryModals = () => (
    <>
      {pendingPreBattle &&
        pendingPreBattle.stage.beforeScriptId &&
        THEATER_SCRIPT_MAP[pendingPreBattle.stage.beforeScriptId] && (
          <TheaterDialogPlayer
            isOpen
            script={THEATER_SCRIPT_MAP[pendingPreBattle.stage.beforeScriptId]}
            primaryFinishLabel="立即进入作战"
            onClose={() => setPendingPreBattle(null)}
            onComplete={() => {
              const pending = pendingPreBattle;
              setPendingPreBattle(null);
              if (pending) {
                handleRecordTheaterView(pending.stage.beforeScriptId);
                launchStageBattle(pending.stage, pending.squadIds, pending.returnTo);
              }
            }}
          />
        )}
      {activeStoryNode && (() => {
        const storyId = resolveStoryOnlyScriptId(activeStoryNode.stage);
        const script = storyId ? THEATER_SCRIPT_MAP[storyId] : undefined;
        if (!script) return null;
        const nextStage = getNextStageInSequence(activeStoryNode.stage, allCustomStages);
        return (
          <TheaterDialogPlayer
            isOpen
            script={script}
            primaryFinishLabel="完成剧情"
            nextStageLabel={nextStage?.code}
            onClose={() => setActiveStoryNode(null)}
            onComplete={() => {
              completeStoryOnlyStage(activeStoryNode.stage);
              handleRecordTheaterView(script.id);
              setActiveStoryNode(null);
            }}
            onContinueNext={
              nextStage
                ? () => {
                    const { stage, squadIds } = activeStoryNode;
                    completeStoryOnlyStage(stage);
                    handleRecordTheaterView(script.id);
                    setActiveStoryNode(null);
                    handleStartBattle(nextStage, squadIds);
                  }
                : undefined
            }
          />
        );
      })()}
    </>
  );

  if (screen === 'battle') {
    const postScript = activeStage.afterScriptId
      ? THEATER_SCRIPT_MAP[activeStage.afterScriptId]
      : undefined;
    const nextStage = getNextStageInSequence(activeStage, allCustomStages);
    return (
      <>
        <BattleView
          key={`${activeStage.id}:${activeStage.stageKind ?? 'std'}`}
          stage={activeStage}
          squadIds={activeSquadIds}
          squadMembers={activeSquadMembers}
          operatorCatalog={effectiveOperators}
          modHooks={modRuntime.hookListeners}
          victoryRewards={battleRewards}
          hasAfterScript={Boolean(postScript)}
          onWatchAfterScript={() => {
            if (postScript) setActivePostScriptId(postScript.id);
          }}
          nextStageCode={nextStage?.code}
          nextStageName={nextStage?.name}
          onNextStage={
            nextStage
              ? () => {
                  setActivePostScriptId(null);
                  handleStartBattle(nextStage, activeSquadIds);
                }
              : undefined
          }
          soundMuted={saveData.soundMuted}
          onToggleMute={handleToggleMute}
          bgmMuted={saveData.bgmMuted}
          onToggleBgmMute={handleToggleBgmMute}
          voiceLanguage={saveData.voiceLanguage}
          onToggleVoiceLanguage={handleToggleVoiceLanguage}
          keybindings={saveData.battleKeybindings}
          onChangeKeybindings={handleChangeKeybindings}
          onResetKeybindings={handleResetKeybindings}
          onExit={() => setScreen(battleReturnScreen)}
          onBattleEnd={handleBattleEnd}
        />
        {activePostScriptId && THEATER_SCRIPT_MAP[activePostScriptId] && (
          <TheaterDialogPlayer
            isOpen
            script={THEATER_SCRIPT_MAP[activePostScriptId]}
            nextStageLabel={nextStage?.code}
            onClose={() => setActivePostScriptId(null)}
            onComplete={() => {
              handleRecordTheaterView(activePostScriptId);
              setActivePostScriptId(null);
              setScreen(battleReturnScreen);
            }}
            onContinueNext={
              nextStage
                ? () => {
                    handleRecordTheaterView(activePostScriptId);
                    setActivePostScriptId(null);
                    handleStartBattle(nextStage, activeSquadIds);
                  }
                : undefined
            }
          />
        )}
        {renderStoryModals()}
      </>
    );
  }

  if (screen === 'stages') {
    return (
      <>
        <StageSelectView
          saveData={saveData}
          initialStageId={resumeStageId}
          operatorCatalog={effectiveOperators}
          modStages={effectiveModStages}
          onBack={() => setScreen('home')}
          onStartBattle={handleStartBattle}
          onOpenWorkbench={() => setScreen('workbench')}
        />
        {renderStoryModals()}
      </>
    );
  }

  if (screen === 'operators') {
    return (
      <OperatorRosterView
        saveData={saveData}
        operatorCatalog={effectiveOperators}
        onUpdateSave={handleUpdateSave}
        voiceLanguage={saveData.voiceLanguage}
        onToggleVoiceLanguage={handleToggleVoiceLanguage}
        onBack={() => setScreen('home')}
      />
    );
  }

  if (screen === 'archive') {
    return (
      <TheaterArchiveView
        saveData={saveData}
        onUpdateSave={handleUpdateSave}
        onBack={() => setScreen('home')}
      />
    );
  }

  if (screen === 'combat-codex') {
    return <Suspense fallback={<p role="status" className="p-6">正在加载作战图鉴…</p>}><CombatCodexView onBack={() => setScreen('home')} /></Suspense>;
  }

  if (screen === 'riglab') {
    return <RigLabView onBack={() => setScreen('home')} />;
  }

  if (screen === 'shop') {
    return (
      <ShopAndGachaView
        saveData={saveData}
        operatorCatalog={effectiveOperators}
        banners={modRuntime.banners}
        onUpdateSave={handleUpdateSave}
        onBack={() => setScreen('home')}
      />
    );
  }

  if (screen === 'workbench') {
    return (
      <SweetWorkshopView
        saveData={saveData}
        activeTab={workshopTab}
        onTabChange={setWorkshopTab}
        stageSession={stageWorkbenchSession}
        onStageSessionChange={setStageWorkbenchSession}
        onSaveCustomStage={handleSaveCustomStage}
        onDeleteCustomStage={handleDeleteCustomStage}
        onPlaytestStage={handlePlaytestCustomStage}
        onSaveModPackage={handleSaveModPackage}
        onUpdateMods={handleUpdateMods}
        onBack={() => setScreen('home')}
      />
    );
  }

  return (
    <HomeView
      saveData={saveData}
      operatorCatalog={effectiveOperators}
      onUpdateSave={handleUpdateSave}
      onGoStages={() => {
        setResumeStageId(undefined);
        setScreen('stages');
      }}
      onGoOperators={() => setScreen('operators')}
      onGoRigLab={() => setScreen('riglab')}
      onGoShop={() => setScreen('shop')}
      onGoWorkbench={() => setScreen('workbench')}
      onGoTheaterArchive={() => setScreen('archive')}
      onGoCombatCodex={() => setScreen('combat-codex')}
      onChangeAssistant={handleChangeAssistant}
      onChangeWallpaper={handleChangeWallpaper}
      onToggleMute={handleToggleMute}
      onToggleBgmMute={handleToggleBgmMute}
      onToggleVoiceLanguage={handleToggleVoiceLanguage}
      onChangeKeybindings={handleChangeKeybindings}
      onResetKeybindings={handleResetKeybindings}
      onResetSave={handleResetSave}
      onExportSave={handleExportSave}
      onImportSaveJson={handleImportSaveJson}
      isDesktopRuntime={storageAdapter.isDesktop}
    />
  );
}

export default App;
