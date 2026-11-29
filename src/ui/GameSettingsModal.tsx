import { useEffect, useRef, useState } from 'react';
import {
  Download,
  HardDrive,
  Keyboard,
  LogOut,
  RotateCcw,
  Settings,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { soundManager } from '../audio/SoundManager';
import {
  BATTLE_HOTKEY_META,
  formatKeyCodeLabel,
  isSupportedRebindCode,
  rebindWithSwap,
  type BattleHotkeyAction,
  type BattleKeybindings,
} from '../data/keybindings';
import { CURRENT_SAVE_VERSION } from '../data/saveStore';
import type { VoiceLanguage } from '../data/types';

interface GameSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  keybindings: BattleKeybindings;
  onChangeKeybindings: (next: BattleKeybindings) => void;
  onResetKeybindings: () => void;
  soundMuted: boolean;
  onToggleMute: () => void;
  bgmMuted?: boolean;
  onToggleBgmMute?: () => void;
  voiceLanguage?: VoiceLanguage;
  onToggleVoiceLanguage?: () => void;
  inBattle?: boolean;
  onRestartBattle?: () => void;
  onExitBattle?: () => void;
  onExportSave?: () => void;
  onImportSaveJson?: (jsonText: string) => { ok: boolean; message: string };
  isDesktopRuntime?: boolean;
}

export function GameSettingsModal(props: GameSettingsModalProps) {
  if (!props.isOpen) return null;
  return <GameSettingsModalContent {...props} />;
}

function GameSettingsModalContent({
  onClose,
  keybindings,
  onChangeKeybindings,
  onResetKeybindings,
  soundMuted,
  onToggleMute,
  bgmMuted,
  onToggleBgmMute,
  voiceLanguage,
  onToggleVoiceLanguage,
  inBattle = false,
  onRestartBattle,
  onExitBattle,
  onExportSave,
  onImportSaveJson,
  isDesktopRuntime = false,
}: GameSettingsModalProps) {
  const [listeningAction, setListeningAction] = useState<BattleHotkeyAction | null>(null);
  const [swapNotice, setSwapNotice] = useState<string | null>(null);
  const [importNotice, setImportNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!listeningAction) return;

    const handleCaptureKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.code === 'Escape') {
        setListeningAction(null);
        setSwapNotice('已取消当前按键录入');
        return;
      }

      if (!isSupportedRebindCode(e.code)) {
        setSwapNotice('请使用字母、数字、空格或功能键作为快捷键');
        return;
      }

      const { next, swappedWith } = rebindWithSwap(keybindings, listeningAction, e.code);
      onChangeKeybindings(next);
      soundManager.playUiClick();

      const actionMeta = BATTLE_HOTKEY_META.find((m) => m.action === listeningAction);
      if (swappedWith) {
        const otherMeta = BATTLE_HOTKEY_META.find((m) => m.action === swappedWith);
        setSwapNotice(
          `已绑定 ${formatKeyCodeLabel(e.code)} 给「${actionMeta?.label ?? listeningAction}」，并自动与「${otherMeta?.label ?? swappedWith}」互换原键位`,
        );
      } else {
        setSwapNotice(`已将「${actionMeta?.label ?? listeningAction}」绑定为 ${formatKeyCodeLabel(e.code)}`);
      }
      setListeningAction(null);
    };

    window.addEventListener('keydown', handleCaptureKey, { capture: true });
    return () => window.removeEventListener('keydown', handleCaptureKey, { capture: true });
  }, [listeningAction, keybindings, onChangeKeybindings]);

  useEffect(() => {
    if (listeningAction) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc, { capture: true });
    return () => window.removeEventListener('keydown', handleEsc, { capture: true });
  }, [listeningAction, onClose]);

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const result = onImportSaveJson?.(text) ?? { ok: false, message: '当前环境不支持导入存档' };
      setImportNotice(result);
    } catch {
      setImportNotice({ ok: false, message: '读取存档文件失败，请重试' });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#3B261A]/45 p-4 backdrop-blur-xs"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) {
          if (listeningAction) {
            setListeningAction(null);
          } else {
            onClose();
          }
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="游戏设置与快捷键菜单"
        className="animate-dessert-pop w-full max-w-2xl overflow-hidden rounded-3xl border-3 border-[#E59856] bg-gradient-to-b from-[#FFFDF9] via-[#FFF8EE] to-[#FDF1E0] shadow-[0_24px_60px_rgba(74,55,40,0.34)]"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#EEDCC5] bg-gradient-to-r from-[#FFF7EA] via-[#FFEFD6] to-[#FFF7EA] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl border-2 border-[#F59E0B]/70 bg-gradient-to-br from-[#FEF08A] to-[#FAD6A5] text-[#9A5B25] shadow-xs">
              <Settings className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-[#4A3728]">游戏设置 · 操作菜单</h2>
              <p className="text-xs font-semibold text-[#8C6D56]">
                点击任意键位即可改键 · 按键冲突时会自动与原功能互换
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              soundManager.playUiClick();
              onClose();
            }}
            className="dessert-chip-pill flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border-2 border-[#E6CDB2] bg-[#FFFDF9] text-[#785A43] hover:border-[#E59856] hover:text-[#4A3728]"
            title="关闭菜单"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Body */}
        <div className="dessert-scroll-subtle max-h-[78vh] space-y-5 overflow-y-auto px-6 py-5">
          {/* Section 1: PC Battle Hotkeys */}
          <section className="rounded-2xl border-2 border-[#EEDCC5] bg-[#FFFDF9]/90 p-4 shadow-2xs">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Keyboard className="h-4.5 w-4.5 text-[#D97706]" />
                <h3 className="text-sm font-black text-[#4A3728]">PC 战斗快捷键自定义</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundManager.playUiClick();
                  setListeningAction(null);
                  onResetKeybindings();
                  setSwapNotice('已恢复全部默认战斗快捷键');
                }}
                className="dessert-chip-pill flex cursor-pointer items-center gap-1 rounded-xl border border-[#E6CDB2] bg-[#FFF8EE] px-2.5 py-1 text-[11px] font-extrabold text-[#9A5B25] hover:border-[#F59E0B] hover:bg-[#FEF9C3]"
              >
                <RotateCcw className="h-3 w-3" />
                恢复默认键位
              </button>
            </div>

            {swapNotice && (
              <div className="mb-3 rounded-xl border border-[#FCD34D] bg-[#FEF9C3]/85 px-3 py-1.5 text-xs font-bold text-[#92400E]">
                {swapNotice}
              </div>
            )}

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {BATTLE_HOTKEY_META.map((item) => {
                const isListening = listeningAction === item.action;
                const keyLabel = formatKeyCodeLabel(keybindings[item.action]);
                return (
                  <div
                    key={item.action}
                    className={`flex items-center justify-between gap-3 rounded-2xl border-2 px-3.5 py-2.5 transition ${
                      isListening
                        ? 'border-[#F59E0B] bg-[#FEF9C3] shadow-sm'
                        : 'border-[#F1E1CE] bg-[#FFF9F1] hover:border-[#E59856]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-black text-[#4A3728]">{item.label}</div>
                      <div className="truncate text-[10px] font-medium text-[#8C6D56]" title={item.description}>
                        {item.description}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        soundManager.playUiClick();
                        setSwapNotice(null);
                        setListeningAction((prev) => (prev === item.action ? null : item.action));
                      }}
                      className={`dessert-chip-pill min-w-18 shrink-0 cursor-pointer rounded-xl border-2 px-3 py-1.5 text-center text-xs font-black shadow-2xs transition ${
                        isListening
                          ? 'animate-pulse border-[#D97706] bg-[#F59E0B] text-white'
                          : 'border-[#DEC0A1] bg-gradient-to-b from-[#FFFFFF] to-[#FCEBD6] text-[#5C3D2E] hover:border-[#F59E0B]'
                      }`}
                    >
                      {isListening ? '按任意键…' : keyLabel}
                    </button>
                  </div>
                );
              })}
            </div>
            {listeningAction && (
              <p className="mt-2.5 text-[11px] font-bold text-[#B45309]">
                正在等待输入新按键……按 Esc 可取消本次录入。
              </p>
            )}
          </section>

          {/* Section 2: Audio & Voice Settings */}
          <section className="rounded-2xl border-2 border-[#EEDCC5] bg-[#FFFDF9]/90 p-4 shadow-2xs">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-black text-[#4A3728]">
              {soundMuted ? (
                <VolumeX className="h-4.5 w-4.5 text-[#9C826C]" />
              ) : (
                <Volume2 className="h-4.5 w-4.5 text-[#10B981]" />
              )}
              声音与语音设置
            </h3>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => {
                  soundManager.playUiClick();
                  onToggleMute();
                }}
                className={`dessert-chip-pill flex cursor-pointer items-center gap-2 rounded-2xl border-2 px-4 py-2 text-xs font-extrabold ${
                  soundMuted
                    ? 'border-[#E2D5C5] bg-[#F5EFE6] text-[#9C826C]'
                    : 'border-[#34D399] bg-[#ECFDF5] text-[#065F46]'
                }`}
              >
                {soundMuted ? '战斗与点击音效：已关闭' : '战斗与点击音效：已开启'}
              </button>

              {onToggleBgmMute !== undefined && (
                <button
                  type="button"
                  onClick={() => {
                    soundManager.playUiClick();
                    onToggleBgmMute();
                  }}
                  className={`dessert-chip-pill flex cursor-pointer items-center gap-2 rounded-2xl border-2 px-4 py-2 text-xs font-extrabold ${
                    bgmMuted || soundMuted
                      ? 'border-[#E2D5C5] bg-[#F5EFE6] text-[#9C826C]'
                      : 'border-[#F59E0B] bg-[#FEF9C3] text-[#92400E]'
                  }`}
                >
                  {bgmMuted || soundMuted ? '背景音乐 BGM：已关闭' : '背景音乐 BGM：已开启'}
                </button>
              )}

              {onToggleVoiceLanguage && voiceLanguage && (
                <button
                  type="button"
                  onClick={() => {
                    soundManager.playUiClick();
                    onToggleVoiceLanguage();
                  }}
                  className="dessert-chip-pill flex cursor-pointer items-center gap-2 rounded-2xl border-2 border-[#E6CDB2] bg-[#FFF8EE] px-4 py-2 text-xs font-extrabold text-[#5C3D2E] hover:border-[#E59856]"
                >
                  角色语音：{voiceLanguage === 'ja' ? '日本語配音' : '中文配音'}
                </button>
              )}
            </div>
          </section>

          {/* Section 3: Save Backup & Restore */}
          <section className="rounded-2xl border-2 border-[#EEDCC5] bg-[#FFFDF9]/90 p-4 shadow-2xs">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-black text-[#4A3728]">
                <HardDrive className="h-4.5 w-4.5 text-[#0284C7]" />
                {`存档备份与恢复（Save v${CURRENT_SAVE_VERSION}）`}
              </h3>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[10px] font-black ${
                  isDesktopRuntime
                    ? 'border-[#7DD3FC] bg-[#E0F2FE] text-[#0369A1]'
                    : 'border-[#E2D5C5] bg-[#F5EFE6] text-[#8C6D56]'
                }`}
              >
                {isDesktopRuntime ? '桌面原生存储' : '浏览器本地存储'}
              </span>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => {
                  soundManager.playUiClick();
                  onExportSave?.();
                }}
                disabled={!onExportSave}
                className="dessert-chip-pill flex cursor-pointer items-center gap-2 rounded-2xl border-2 border-[#38BDF8] bg-[#E0F2FE] px-4 py-2 text-xs font-extrabold text-[#0369A1] hover:bg-[#BAE6FD] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                导出存档 (.json)
              </button>

              <button
                type="button"
                onClick={() => {
                  soundManager.playUiClick();
                  setImportNotice(null);
                  importInputRef.current?.click();
                }}
                disabled={!onImportSaveJson}
                className="dessert-chip-pill flex cursor-pointer items-center gap-2 rounded-2xl border-2 border-[#34D399] bg-[#ECFDF5] px-4 py-2 text-xs font-extrabold text-[#065F46] hover:bg-[#D1FAE5] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" />
                导入恢复存档
              </button>

              <input
                ref={importInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  void handleImportFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </div>

            {importNotice && (
              <div
                className={`mt-3 rounded-xl border px-3 py-1.5 text-xs font-bold ${
                  importNotice.ok
                    ? 'border-[#6EE7B7] bg-[#ECFDF5] text-[#065F46]'
                    : 'border-[#FDA4AF] bg-[#FFF1F2] text-[#9F1239]'
                }`}
              >
                {importNotice.message}
              </div>
            )}
          </section>

          {/* Section 4: In-Battle Menu Quick Actions */}
          {inBattle && (onRestartBattle || onExitBattle) && (
            <section className="rounded-2xl border-2 border-[#EEDCC5] bg-[#FFFDF9]/90 p-4 shadow-2xs">
              <h3 className="mb-3 text-sm font-black text-[#4A3728]">战局控制</h3>
              <div className="flex flex-wrap gap-2.5">
                {onRestartBattle && (
                  <button
                    type="button"
                    onClick={() => {
                      soundManager.playUiClick();
                      onClose();
                      onRestartBattle();
                    }}
                    className="dessert-chip-pill flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-[#F59E0B] bg-[#FFFBEB] px-4 py-2 text-xs font-black text-[#92400E] hover:bg-[#FEF3C7]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    重新开始本关
                  </button>
                )}
                {onExitBattle && (
                  <button
                    type="button"
                    onClick={() => {
                      soundManager.playUiClick();
                      onClose();
                      onExitBattle();
                    }}
                    className="dessert-chip-pill flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-[#FB7185] bg-[#FFF1F2] px-4 py-2 text-xs font-black text-[#9F1239] hover:bg-[#FFE4E6]"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    撤退并返回备战
                  </button>
                )}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
