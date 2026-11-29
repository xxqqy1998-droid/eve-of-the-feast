import { useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Download,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { soundManager } from '../audio/SoundManager';
import { validateModPackage } from '../data/modRuntime';
import {
  assembleModPackageFromEntries,
  exportModPackageToZip,
  importModPackageFromZip,
} from '../data/modZip';
import type { DessertModPackage, InstalledModEntry, ModEntryMode } from '../data/modTypes';
import type { GameSaveData } from '../data/saveStore';

export interface ModManagerPanelProps {
  saveData: GameSaveData;
  onUpdateMods: (nextMods: InstalledModEntry[]) => void;
}

type ImportSource = 'zip' | 'directory';

interface ImportFeedback {
  kind: 'success' | 'error';
  message: string;
}

const SOURCE_LABELS: Record<InstalledModEntry['source'], string> = {
  workbench: '工坊创作',
  zip: 'ZIP 扩展包',
  directory: '目录扩展包',
};

const ENTRY_MODE_LABELS: Record<ModEntryMode, string> = {
  standard_pool: '常驻合流',
  custom_banner: '专属 UP 池',
  stages_only: '关卡包',
};

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function isDessertModPackage(value: unknown): value is DessertModPackage {
  if (!value || typeof value !== 'object') return false;
  const pkg = value as Partial<DessertModPackage>;
  return pkg.formatVersion === 1 && !!pkg.manifest && typeof pkg.manifest === 'object';
}

function emptyStateHint(): string[] {
  return [
    'manifest.json',
    'operators/*.json',
    'rigs/*.rig.json',
    'banners/*.json',
    'stages/*.json',
    'skillBlocks.json / talentBlocks.json（可选）',
    'assets/*',
  ];
}

export function ModManagerPanel({ saveData, onUpdateMods }: ModManagerPanelProps) {
  const zipInputRef = useRef<HTMLInputElement | null>(null);
  const directoryInputRef = useRef<HTMLInputElement | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const [feedback, setFeedback] = useState<ImportFeedback | null>(null);
  const [importing, setImporting] = useState(false);

  const installedMods = saveData.installedMods;

  const appendPackage = (pkg: DessertModPackage, source: InstalledModEntry['source']) => {
    const entry: InstalledModEntry = {
      pkg,
      enabled: true,
      installedAt: Date.now(),
      source,
    };
    onUpdateMods([...installedMods, entry]);
  };

  const runImport = async (source: ImportSource, task: () => Promise<DessertModPackage>) => {
    setImporting(true);
    setFeedback(null);
    try {
      const pkg = await task();
      appendPackage(pkg, source);
      setFeedback({
        kind: 'success',
        message: `已导入扩展包「${pkg.manifest.name}」 · ${ENTRY_MODE_LABELS[pkg.manifest.entryMode] ?? '扩展内容'}`,
      });
    } catch (error) {
      setFeedback({
        kind: 'error',
        message: `导入失败：${error instanceof Error ? error.message : String(error)}`,
      });
    } finally {
      setImporting(false);
    }
  };

  const handleZipChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    void runImport('zip', async () => importModPackageFromZip(await file.arrayBuffer()));
  };

  const handleDirectoryChange = (event: ChangeEvent<HTMLInputElement>) => {
    const picked = event.target.files;
    event.target.value = '';
    if (!picked || picked.length === 0) return;
    void runImport('directory', async () => {
      const entries = await Promise.all(
        Array.from(picked)
          .filter((file) => file.size > 0)
          .map(async (file) => ({
            path: (file.webkitRelativePath || file.name).replace(/^[^/]+\//, ''),
            bytes: new Uint8Array(await file.arrayBuffer()),
          })),
      );
      if (entries.length === 0) throw new Error('所选目录中没有可读取的文件');
      return assembleModPackageFromEntries(entries);
    });
  };

  const handleJsonChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    void runImport('zip', async () => {
      const parsed = JSON.parse(await file.text()) as unknown;
      if (!isDessertModPackage(parsed)) {
        throw new Error('JSON 不是有效的 formatVersion 1 扩展包');
      }
      const bytes = new TextEncoder().encode(JSON.stringify(parsed));
      return assembleModPackageFromEntries([{ path: 'mod.json', bytes }]);
    });
  };

  const toggleMod = (entry: InstalledModEntry) => {
    soundManager.playUiClick();
    onUpdateMods(
      installedMods.map((candidate) =>
        candidate === entry ? { ...candidate, enabled: !candidate.enabled } : candidate,
      ),
    );
  };

  const moveMod = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= installedMods.length) return;
    soundManager.playUiClick();
    const next = [...installedMods];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    onUpdateMods(next);
  };

  const removeMod = (entry: InstalledModEntry) => {
    soundManager.playUiClick();
    onUpdateMods(installedMods.filter((candidate) => candidate !== entry));
    setFeedback({ kind: 'success', message: `已删除扩展包「${entry.pkg.manifest.name}」` });
  };

  const exportZip = (entry: InstalledModEntry) => {
    soundManager.playUiClick();
    void exportModPackageToZip(entry.pkg)
      .then((bytes) => {
        const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
        triggerDownload(
          new Blob([buffer], { type: 'application/zip' }),
          `${entry.pkg.manifest.id}.zip`,
        );
        setFeedback({ kind: 'success', message: `已导出「${entry.pkg.manifest.name}」.zip` });
      })
      .catch((error: unknown) => {
        setFeedback({
          kind: 'error',
          message: `导出失败：${error instanceof Error ? error.message : String(error)}`,
        });
      });
  };

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-gradient-to-b from-[#FFF9F0] to-[#F7E3CC] text-[#4A3728]">
      <header className="dessert-topbar flex flex-wrap items-center justify-between gap-3 px-5 py-3 backdrop-blur-md">
        <div>
          <h1 className="text-lg font-black text-[#4A3728]">游戏内扩展包管理器（Mod Manager）</h1>
          <p className="text-[11px] font-medium text-[#8C6D56]">
            导入、排序、启用与导出工坊扩展包，冲突与权限风险一目了然
          </p>
        </div>
        <span className="rounded-full bg-[#FFF8EC] px-3 py-1 text-[11px] font-black text-[#9A5B25]">
          已安装 {installedMods.length} · 启用 {installedMods.filter((entry) => entry.enabled).length}
        </span>
      </header>

      <div className="mx-auto flex w-full max-w-[1500px] flex-wrap items-center gap-2 px-5 py-2">
        <input
          ref={zipInputRef}
          type="file"
          accept=".zip,application/zip"
          onChange={handleZipChange}
          className="hidden"
        />
        <input
          ref={directoryInputRef}
          type="file"
          multiple
          {...({ webkitdirectory: '' } as Record<string, string>)}
          onChange={handleDirectoryChange}
          className="hidden"
        />
        <input
          ref={jsonInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleJsonChange}
          className="hidden"
        />
        <button
          type="button"
          disabled={importing}
          onClick={() => {
            soundManager.playUiClick();
            zipInputRef.current?.click();
          }}
          className="dessert-chip-pill flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-[#E59856] bg-[#FFF8EC] px-3.5 py-1.5 text-xs font-black text-[#5C3D2E] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Upload className="h-3.5 w-3.5" /> 导入 .zip 扩展包
        </button>
        <button
          type="button"
          disabled={importing}
          onClick={() => {
            soundManager.playUiClick();
            directoryInputRef.current?.click();
          }}
          className="dessert-chip-pill flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-[#E59856] bg-[#FFF8EC] px-3.5 py-1.5 text-xs font-black text-[#5C3D2E] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Upload className="h-3.5 w-3.5" /> 导入 Mod 目录
        </button>
        <button
          type="button"
          disabled={importing}
          onClick={() => {
            soundManager.playUiClick();
            jsonInputRef.current?.click();
          }}
          className="dessert-chip-pill flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-[#E59856] bg-[#FFF8EC] px-3.5 py-1.5 text-xs font-black text-[#5C3D2E] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Upload className="h-3.5 w-3.5" /> 导入 JSON 扩展包
        </button>
        {importing && <span className="text-[11px] font-black text-[#9A5B25]">正在解析扩展包…</span>}
      </div>

      {feedback && (
        <div className="mx-auto w-full max-w-[1500px] px-5 pb-2">
          <p
            role="status"
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-[11px] font-black ${
              feedback.kind === 'success'
                ? 'border-[#86EFAC] bg-[#ECFDF5] text-[#047857]'
                : 'border-[#FCA5A5] bg-[#FEF2F2] text-[#B91C1C]'
            }`}
          >
            {feedback.kind === 'success' ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <XCircle className="h-3.5 w-3.5" />
            )}
            {feedback.message}
          </p>
        </div>
      )}

      <div className="dessert-scroll mx-auto flex w-full max-w-[1500px] flex-1 flex-col gap-3 overflow-y-auto px-5 pb-5">
        {installedMods.length === 0 && (
          <section className="rounded-3xl border-3 border-dashed border-[#E2C7A8] bg-[#FFFDF9]/95 p-5 shadow-sm">
            <h2 className="text-sm font-black text-[#4A3728]">还没有安装任何扩展包</h2>
            <p className="mt-1 text-[11px] font-semibold text-[#8C6D56]">
              支持导入 .zip 压缩包、Mod 目录或 JSON 扩展包。标准目录结构如下：
            </p>
            <div className="mt-3 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
              {emptyStateHint().map((item) => (
                <span
                  key={item}
                  className="rounded-xl border-2 border-[#E2C7A8] bg-[#FFF8EC] px-2.5 py-1.5 font-mono text-[11px] font-bold text-[#5C3D2E]"
                >
                  {item}
                </span>
              ))}
            </div>
            <p className="mt-3 rounded-xl bg-[#FFFBEB] px-3 py-2 text-[11px] font-semibold text-[#B45309]">
              提示：manifest.json 必须声明 formatVersion 1、id、name、version、author 与 entryMode。素材放在
              assets/ 下时会被自动转换为 base64 data URL。
            </p>
          </section>
        )}

        {installedMods.map((entry, index) => {
          const otherPackages = installedMods
            .filter((candidate) => candidate !== entry && candidate.enabled)
            .map((candidate) => candidate.pkg);
          const validation = validateModPackage(entry.pkg, otherPackages);
          const errorCount = validation.issues.filter((issue) => issue.severity === 'error').length;
          const warningCount = validation.issues.length - errorCount;
          const advancedHooks = entry.pkg.manifest.permissionLevel === 'advanced_hooks';
          const operatorCount = entry.pkg.operators.length;
          const rigCount = entry.pkg.rigs.length;
          const bannerCount = entry.pkg.banners.length;
          const stageCount = entry.pkg.stages.length;

          return (
            <section
              key={`${entry.pkg.manifest.id}-${entry.installedAt}-${index}`}
              className={`rounded-3xl border-3 bg-[#FFFDF9]/95 p-4 shadow-sm ${
                entry.enabled ? 'border-[#E2C7A8]' : 'border-[#D6C5B3] opacity-80'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h2 className="text-sm font-black text-[#4A3728]">{entry.pkg.manifest.name}</h2>
                    <span className="rounded-full bg-[#FFF8EC] px-2 py-0.5 text-[10px] font-black text-[#9A5B25]">
                      v{entry.pkg.manifest.version}
                    </span>
                    <span className="rounded-full border border-[#E2C7A8] px-2 py-0.5 text-[10px] font-black text-[#8C6D56]">
                      {SOURCE_LABELS[entry.source]}
                    </span>
                    <span className="rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 text-[10px] font-black text-[#1D4ED8]">
                      {ENTRY_MODE_LABELS[entry.pkg.manifest.entryMode] ?? entry.pkg.manifest.entryMode}
                    </span>
                    {advancedHooks && (
                      <span className="rounded-full border border-[#FCD34D] bg-[#FFFBEB] px-2 py-0.5 text-[10px] font-black text-[#B45309]">
                        高阶脚本/公式钩子
                      </span>
                    )}
                    {entry.enabled ? (
                      <span className="rounded-full border border-[#86EFAC] bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-black text-[#047857]">
                        已启用
                      </span>
                    ) : (
                      <span className="rounded-full border border-[#D6C5B3] bg-[#F5F0E8] px-2 py-0.5 text-[10px] font-black text-[#8C6D56]">
                        已禁用
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] font-semibold text-[#8C6D56]">
                    {entry.pkg.manifest.author} · {entry.pkg.manifest.description}
                  </p>
                  <p className="mt-1 text-[11px] font-black text-[#5C3D2E]">
                    干员 ×{operatorCount} · 骨骼 ×{rigCount} · 卡池 ×{bannerCount} · 关卡 ×{stageCount}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => toggleMod(entry)}
                    className="dessert-chip-pill cursor-pointer rounded-full border-2 border-[#E2C7A8] bg-[#FFF8EC] px-2.5 py-1 text-[11px] font-black text-[#5C3D2E]"
                  >
                    {entry.enabled ? '禁用' : '启用'}
                  </button>
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => moveMod(index, -1)}
                    className="dessert-chip-pill flex cursor-pointer items-center gap-0.5 rounded-full border-2 border-[#E2C7A8] bg-[#FFF8EC] px-2.5 py-1 text-[11px] font-black text-[#5C3D2E] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <ArrowUp className="h-3 w-3" /> 上移
                  </button>
                  <button
                    type="button"
                    disabled={index === installedMods.length - 1}
                    onClick={() => moveMod(index, 1)}
                    className="dessert-chip-pill flex cursor-pointer items-center gap-0.5 rounded-full border-2 border-[#E2C7A8] bg-[#FFF8EC] px-2.5 py-1 text-[11px] font-black text-[#5C3D2E] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <ArrowDown className="h-3 w-3" /> 下移
                  </button>
                  <button
                    type="button"
                    onClick={() => exportZip(entry)}
                    className="dessert-chip-pill flex cursor-pointer items-center gap-0.5 rounded-full border-2 border-[#E59856] bg-[#FFF8EC] px-2.5 py-1 text-[11px] font-black text-[#5C3D2E]"
                  >
                    <Download className="h-3 w-3" /> 导出 .zip
                  </button>
                  <button
                    type="button"
                    onClick={() => removeMod(entry)}
                    className="flex cursor-pointer items-center gap-0.5 rounded-full border-2 border-[#FCA5A5] bg-[#FFF5F5] px-2.5 py-1 text-[11px] font-black text-[#B91C1C]"
                  >
                    <Trash2 className="h-3 w-3" /> 删除
                  </button>
                </div>
              </div>

              <div className="mt-3 flex flex-col gap-1.5">
                {validation.issues.length === 0 ? (
                  <p className="rounded-xl bg-[#ECFDF5] px-3 py-1.5 text-[11px] font-black text-[#047857]">
                    校验通过 ✓ 未发现冲突
                  </p>
                ) : (
                  <>
                    {validation.issues.map((issue, issueIndex) => (
                      <div
                        key={`${issue.code}-${issueIndex}`}
                        className={`rounded-xl border px-3 py-1.5 text-[11px] font-semibold ${
                          issue.severity === 'error'
                            ? 'border-[#FCA5A5] bg-[#FEF2F2] text-[#B91C1C]'
                            : 'border-[#FCD34D] bg-[#FFFBEB] text-[#B45309]'
                        }`}
                      >
                        <span className="mr-1 font-black">
                          [{issue.severity === 'error' ? '错误' : '警告'}]
                        </span>
                        <span className="font-black">{issue.code}</span>
                        <span className="ml-1">{issue.message}</span>
                        {issue.path && <span className="ml-1 opacity-80">({issue.path})</span>}
                      </div>
                    ))}
                    <p className="text-[10px] font-black text-[#8C6D56]">
                      错误 {errorCount} · 警告 {warningCount}
                    </p>
                  </>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
