import type { BattleHookListener } from '../core/HookBus';
import { buildRigDefFromJson } from '../render/rig/rigConfigLoader';
import type { LoadedRigBundle, RigAssetImporter } from '../render/rig/rigCutoutLoader';
import type { ExpressionMood, RigCharacterDef } from '../render/rig/types';
import { clearRuntimeRigDefs, registerRuntimeRigDef, RIG_DEF_REGISTRY } from '../render/rig/rigRegistry';
import {
  clearRuntimeAssetLoaders,
  getBuiltinRigLoader,
  registerRuntimePortrait,
  registerRuntimeRigLoader,
  type RigBundleLoader,
} from '../assets/characterAssets';
import { ARCHETYPE_MAP, BASE_CLASS_MAP } from './archetypes';
import { defaultContentRegistry, type ContentConflict } from './contentRegistry';
import { ENEMIES } from './enemies';
import { DEFAULT_BANNERS } from './gacha';
import type {
  DessertModPackage,
  InstalledModEntry,
  ModRigConfig,
  ModValidationIssue,
  ModValidationResult,
  TalentBlockRule,
} from './modTypes';
import { DEFAULT_MOD_BONES, OFFICIAL_MOTION_TEMPLATES, OFFICIAL_VFX_PRESETS } from './officialCreationKit';
import { OPERATOR_MAP, OPERATORS } from './operators';
import { validateStageDef } from './stageEditor';
import { STAGES } from './stages';
import type { GachaBannerDef, OperatorDef, StageDef } from './types';

const MOD_ID_PATTERN = /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/i;
const DIRECT_ASSET_PATTERN = /^(?:data:|blob:|https?:)/i;
const KNOWN_ENEMY_IDS: ReadonlySet<string> = new Set(ENEMIES.map((enemy) => enemy.id));
const BUILTIN_BANNER_IDS = new Set(DEFAULT_BANNERS.map((banner) => banner.id));
const BUILTIN_STAGE_IDS = new Set(STAGES.map((stage) => stage.id));

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function collectDuplicateIds(ids: string[]): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) duplicates.add(id);
    else seen.add(id);
  }
  return [...duplicates];
}

function findAssetByLogicalId(
  logicalId: string,
  assetDataUrls?: Record<string, string>,
): string | undefined {
  if (!assetDataUrls) return undefined;
  const direct = assetDataUrls[logicalId];
  if (direct) return direct;
  const normalized = logicalId.replace(/\\/g, '/').toLowerCase();
  const base = normalized.split('/').pop() ?? normalized;
  const stem = base.replace(/\.[^.]+$/, '');
  for (const [key, url] of Object.entries(assetDataUrls)) {
    const keyNormalized = key.replace(/\\/g, '/').toLowerCase();
    if (keyNormalized === normalized || keyNormalized === base) return url;
    const keyBase = keyNormalized.split('/').pop() ?? keyNormalized;
    const keyStem = keyBase.replace(/\.[^.]+$/, '');
    if (keyStem === stem || keyStem === normalized) return url;
  }
  return undefined;
}

function resolveAssetUrl(path: string | undefined, assetDataUrls?: Record<string, string>): string | undefined {
  if (!path) return undefined;
  if (DIRECT_ASSET_PATTERN.test(path)) return path;
  return assetDataUrls?.[path] ?? findAssetByLogicalId(path, assetDataUrls);
}

function issue(
  issues: ModValidationIssue[],
  severity: 'error' | 'warning',
  code: string,
  message: string,
  path?: string,
): void {
  if (path) issues.push({ severity, code, message, path });
  else issues.push({ severity, code, message });
}

export function validateModPackage(
  pkg: DessertModPackage,
  existingPackages: DessertModPackage[] = [],
): ModValidationResult {
  const issues: ModValidationIssue[] = [];
  const error = (code: string, message: string, path?: string) =>
    issue(issues, 'error', code, message, path);
  const warning = (code: string, message: string, path?: string) =>
    issue(issues, 'warning', code, message, path);

  if (pkg.formatVersion !== 1) {
    error('INVALID_FORMAT_VERSION', 'Mod packages must declare formatVersion 1.', 'formatVersion');
  }

  const manifest = pkg.manifest;
  if (!manifest || typeof manifest !== 'object') {
    error('INVALID_MANIFEST', 'Mod package requires a manifest object.', 'manifest');
    return { valid: false, issues };
  }
  if (!isNonEmptyString(manifest.id) || !MOD_ID_PATTERN.test(manifest.id)) {
    error('INVALID_MANIFEST_ID', 'Manifest ID must be a non-empty kebab-case or alphanumeric identifier.', 'manifest.id');
  }
  if (!isNonEmptyString(manifest.name)) error('INVALID_MANIFEST_NAME', 'Manifest name is required.', 'manifest.name');
  if (!isNonEmptyString(manifest.version)) error('INVALID_MANIFEST_VERSION', 'Manifest version is required.', 'manifest.version');
  if (!isNonEmptyString(manifest.author)) error('INVALID_MANIFEST_AUTHOR', 'Manifest author is required.', 'manifest.author');

  const operators = Array.isArray(pkg.operators) ? pkg.operators : [];
  const rigs = Array.isArray(pkg.rigs) ? pkg.rigs : [];
  const banners = Array.isArray(pkg.banners) ? pkg.banners : [];
  const stages = Array.isArray(pkg.stages) ? pkg.stages : [];

  const existingOperators = existingPackages.flatMap((entry) => entry.operators ?? []);
  const existingRigs = existingPackages.flatMap((entry) => entry.rigs ?? []);
  const existingBanners = existingPackages.flatMap((entry) => entry.banners ?? []);
  const existingStages = existingPackages.flatMap((entry) => entry.stages ?? []);
  const existingOperatorIds = new Set(existingOperators.map((operator) => operator.id));
  const existingRigIds = new Set(existingRigs.map((rig) => rig.id));
  const existingBannerIds = new Set(existingBanners.map((banner) => banner.id));
  const existingStageIds = new Set(existingStages.map((stage) => stage.id));

  const operatorIds = operators.map((operator) => operator.id).filter(isNonEmptyString);
  const rigIds = rigs.map((rig) => rig.id).filter(isNonEmptyString);
  const bannerIds = banners.map((banner) => banner.id).filter(isNonEmptyString);
  const stageIds = stages.map((stage) => stage.id).filter(isNonEmptyString);
  const packageOperatorIds = new Set(operatorIds);
  const packageRigIds = new Set(rigIds);

  for (const id of collectDuplicateIds(operatorIds)) error('DUPLICATE_OPERATOR_ID', `Operator ID "${id}" is duplicated inside this package.`, 'operators');
  for (const id of collectDuplicateIds(rigIds)) error('DUPLICATE_RIG_ID', `Rig ID "${id}" is duplicated inside this package.`, 'rigs');
  for (const id of collectDuplicateIds(bannerIds)) error('DUPLICATE_BANNER_ID', `Banner ID "${id}" is duplicated inside this package.`, 'banners');
  for (const id of collectDuplicateIds(stageIds)) error('DUPLICATE_STAGE_ID', `Stage ID "${id}" is duplicated inside this package.`, 'stages');

  for (const id of operatorIds) {
    if (OPERATOR_MAP[id]) error('BUILTIN_OPERATOR_ID_CONFLICT', `Operator ID "${id}" conflicts with a built-in operator.`, 'operators');
    if (existingOperatorIds.has(id)) error('CROSS_MOD_OPERATOR_ID_CONFLICT', `Operator ID "${id}" conflicts with another installed Mod.`, 'operators');
  }
  for (const id of rigIds) {
    if (RIG_DEF_REGISTRY[id]) error('BUILTIN_RIG_ID_CONFLICT', `Rig ID "${id}" conflicts with an existing rig definition.`, 'rigs');
    if (existingRigIds.has(id)) error('CROSS_MOD_RIG_ID_CONFLICT', `Rig ID "${id}" conflicts with another installed Mod.`, 'rigs');
  }
  for (const id of bannerIds) {
    if (BUILTIN_BANNER_IDS.has(id)) error('BUILTIN_BANNER_ID_CONFLICT', `Banner ID "${id}" conflicts with a built-in banner.`, 'banners');
    if (existingBannerIds.has(id)) error('CROSS_MOD_BANNER_ID_CONFLICT', `Banner ID "${id}" conflicts with another installed Mod.`, 'banners');
  }
  for (const id of stageIds) {
    if (BUILTIN_STAGE_IDS.has(id)) error('BUILTIN_STAGE_ID_CONFLICT', `Stage ID "${id}" conflicts with a built-in stage.`, 'stages');
    if (existingStageIds.has(id)) error('CROSS_MOD_STAGE_ID_CONFLICT', `Stage ID "${id}" conflicts with another installed Mod.`, 'stages');
  }

  for (const [index, operator] of operators.entries()) {
    const path = `operators[${index}]`;
    if (!isNonEmptyString(operator.id)) error('INVALID_OPERATOR_ID', 'Operator ID is required.', `${path}.id`);
    if (!isNonEmptyString(operator.name)) error('INVALID_OPERATOR_NAME', 'Operator name is required.', `${path}.name`);
    if (!BASE_CLASS_MAP.has(operator.role)) error('INVALID_OPERATOR_ROLE', `Unknown operator role "${String(operator.role)}".`, `${path}.role`);
    if (operator.archetypeId && !ARCHETYPE_MAP.has(operator.archetypeId)) {
      error('UNKNOWN_OPERATOR_ARCHETYPE', `Unknown archetype "${operator.archetypeId}".`, `${path}.archetypeId`);
    }
    if (!Array.isArray(operator.skills) || operator.skills.length === 0) {
      error('MISSING_OPERATOR_SKILLS', 'Operators must define at least one skill.', `${path}.skills`);
    }
    if (!(typeof operator.maxHp === 'number' && Number.isFinite(operator.maxHp) && operator.maxHp > 0)) {
      error('INVALID_OPERATOR_STATS', 'Operator maxHp must be greater than zero.', `${path}.maxHp`);
    }
    if (!(typeof operator.cost === 'number' && Number.isFinite(operator.cost) && operator.cost >= 0)) {
      error('INVALID_OPERATOR_COST', 'Operator cost must be zero or higher.', `${path}.cost`);
    }
    const rigId = operator.visual?.rigId;
    if (rigId && !packageRigIds.has(rigId) && !RIG_DEF_REGISTRY[rigId]) {
      warning('MISSING_OPERATOR_RIG', `Operator references rig "${rigId}", but it is neither packaged nor built in; the fallback rig will be used.`, `${path}.visual.rigId`);
    }
  }

  for (const [index, banner] of banners.entries()) {
    const path = `banners[${index}]`;
    if (!isNonEmptyString(banner.id)) error('INVALID_BANNER_ID', 'Banner ID is required.', `${path}.id`);
    if (!isNonEmptyString(banner.name)) error('INVALID_BANNER_NAME', 'Banner name is required.', `${path}.name`);
    if (!(typeof banner.singlePullCost === 'number' && banner.singlePullCost > 0)) {
      error('INVALID_BANNER_SINGLE_COST', 'Single pull cost must be positive.', `${path}.singlePullCost`);
    }
    if (!(typeof banner.tenPullCost === 'number' && banner.tenPullCost > 0)) {
      error('INVALID_BANNER_TEN_COST', 'Ten pull cost must be positive.', `${path}.tenPullCost`);
    }
    const rateUpIds = Array.isArray(banner.rateUpOperatorIds) ? banner.rateUpOperatorIds : [];
    for (const operatorId of rateUpIds) {
      if (!OPERATOR_MAP[operatorId] && !packageOperatorIds.has(operatorId)) {
        error('UNKNOWN_BANNER_RATE_UP', `Banner rate-up operator "${operatorId}" is not built in or packaged.`, `${path}.rateUpOperatorIds`);
      }
    }
  }

  for (const [index, stage] of stages.entries()) {
    const result = validateStageDef(stage, KNOWN_ENEMY_IDS);
    for (const stageIssue of result.issues) {
      const path = stageIssue.path ? `stages[${index}].${stageIssue.path}` : `stages[${index}]`;
      issue(issues, stageIssue.severity, `STAGE_${stageIssue.code}`, `stages[${index}]: ${stageIssue.message}`, path);
    }
  }

  if (manifest.permissionLevel === 'advanced_hooks') {
    warning(
      'ADVANCED_HOOKS_PERMISSION_NOTICE',
      'This Mod requests advanced custom formula/script hooks. Review gameplay balance and permission risks before enabling it.',
      'manifest.permissionLevel',
    );
  }

  return { valid: issues.every((entry) => entry.severity !== 'error'), issues };
}

export function hydrateModRigDef(modRig: ModRigConfig): RigCharacterDef {
  const preset = OFFICIAL_VFX_PRESETS.find((entry) => entry.id === modRig.vfxPresetId)
    ?? OFFICIAL_VFX_PRESETS[0];
  const motion = OFFICIAL_MOTION_TEMPLATES.find((entry) => entry.id === modRig.motionTemplateId);
  const bones = (modRig.bones && modRig.bones.length > 0 ? modRig.bones : DEFAULT_MOD_BONES)
    .map((bone) => ({ ...bone }));
  return buildRigDefFromJson({
    id: modRig.id,
    name: modRig.name,
    codename: modRig.codename,
    projectileStyle: preset.projectileStyle,
    skillFx: { ...preset.skillFx },
    bones,
    clipOverrides: motion?.clipOverrides,
    defaultVariant: {
      id: `${modRig.id}-default`,
      label: '工坊默认动作',
      description: '由动作模组参数派生的自定义骨骼动作变体。',
      params: { ...modRig.motionParams },
    },
  });
}

async function cloneLoadedRigBundle(rigId: string, bundle: LoadedRigBundle): Promise<LoadedRigBundle> {
  const { Texture } = await import('pixi.js');
  const cloned: Array<{ destroy: (destroySource?: boolean) => void }> = [];
  const parts: LoadedRigBundle['parts'] = {};
  for (const [partId, entry] of Object.entries(bundle.parts)) {
    const texture = new Texture({ source: entry.texture.source });
    cloned.push(texture);
    parts[partId] = { ...entry, texture };
  }
  const expressionHeads: LoadedRigBundle['expressionHeads'] = {};
  for (const [mood, texture] of Object.entries(bundle.expressionHeads)) {
    if (!texture) continue;
    const clone = new Texture({ source: texture.source });
    cloned.push(clone);
    expressionHeads[mood as ExpressionMood] = clone;
  }
  return {
    rigId,
    parts,
    expressionHeads,
    dispose: () => {
      for (const texture of cloned) texture.destroy(false);
    },
  };
}

export function buildModRigBundleLoader(
  modRig: ModRigConfig,
  assetDataUrls?: Record<string, string>,
): RigBundleLoader {
  return async () => {
    const partImporters: Record<string, RigAssetImporter> = {};
    for (const [partId, path] of Object.entries(modRig.partAssets ?? {})) {
      const url = resolveAssetUrl(path, assetDataUrls);
      if (url) partImporters[partId] = async () => ({ default: url });
    }
    const expressionImporters: Partial<Record<ExpressionMood, RigAssetImporter>> = {};
    for (const [mood, path] of Object.entries(modRig.expressionAssets ?? {}) as [ExpressionMood, string][]) {
      const url = resolveAssetUrl(path, assetDataUrls);
      if (url) expressionImporters[mood] = async () => ({ default: url });
    }

    const loadFallback = async (): Promise<LoadedRigBundle> => {
      const fallbackLoader = getBuiltinRigLoader(modRig.fallbackCutoutId);
      if (!fallbackLoader) {
        throw new Error(`No fallback rig loader available for "${modRig.fallbackCutoutId}"`);
      }
      return cloneLoadedRigBundle(modRig.id, await fallbackLoader());
    };

    if (Object.keys(partImporters).length > 0) {
      const { loadCharacterRigBundle } = await import('../render/rig/rigCutoutLoader');
      try {
        return await loadCharacterRigBundle(modRig.id, partImporters, expressionImporters);
      } catch {
        return loadFallback();
      }
    }
    return loadFallback();
  };
}

function registerOperatorPortraits(operator: OperatorDef, assetDataUrls?: Record<string, string>): void {
  const visual = operator.visual;
  if (!visual) return;
  const ids = new Set<string>();
  if (visual.portraitId) ids.add(visual.portraitId);
  if (visual.portraitE2Id) ids.add(visual.portraitE2Id);
  for (const portraitId of Object.values(visual.expressionPortraitIds ?? {})) {
    if (portraitId) ids.add(portraitId);
  }
  for (const skin of visual.skins ?? []) {
    if (skin.portraitId) ids.add(skin.portraitId);
  }
  for (const id of ids) {
    const url = findAssetByLogicalId(id, assetDataUrls);
    if (url) registerRuntimePortrait(id, url);
  }
}

function cloneBanner(banner: GachaBannerDef): GachaBannerDef {
  return {
    ...banner,
    rateUpOperatorIds: [...banner.rateUpOperatorIds],
    featuredRarity2Ids: banner.featuredRarity2Ids ? [...banner.featuredRarity2Ids] : undefined,
    featuredRarity3Ids: banner.featuredRarity3Ids ? [...banner.featuredRarity3Ids] : undefined,
    featuredRarity5Ids: banner.featuredRarity5Ids ? [...banner.featuredRarity5Ids] : undefined,
    featuredRarity6Ids: banner.featuredRarity6Ids ? [...banner.featuredRarity6Ids] : undefined,
    operatorPoolIds: banner.operatorPoolIds ? [...banner.operatorPoolIds] : undefined,
  };
}

export function getEffectiveOperatorCatalog(entries: InstalledModEntry[]): OperatorDef[] {
  const catalog = [...OPERATORS];
  const seen = new Set(catalog.map((operator) => operator.id));
  for (const entry of entries) {
    if (!entry.enabled) continue;
    for (const operator of entry.pkg.operators ?? []) {
      if (!seen.has(operator.id)) {
        seen.add(operator.id);
        catalog.push(operator);
      }
    }
  }
  return catalog;
}

export function getEffectiveBanners(entries: InstalledModEntry[]): GachaBannerDef[] {
  const banners = DEFAULT_BANNERS.map(cloneBanner);
  const enabled = entries.filter((entry) => entry.enabled);
  const standard = banners.find((banner) => banner.poolType === 'standard');
  if (standard) {
    const poolEntries = enabled.filter((entry) => entry.pkg.manifest.entryMode === 'standard_pool');
    const modOperatorIds = poolEntries.flatMap((entry) =>
      (entry.pkg.operators ?? []).map((operator) => operator.id),
    );
    if (modOperatorIds.length > 0) {
      const catalogIds = getEffectiveOperatorCatalog(entries).map((operator) => operator.id);
      const pool = new Set(standard.operatorPoolIds ?? catalogIds);
      for (const id of modOperatorIds) pool.add(id);
      standard.operatorPoolIds = [...pool];
    }
  }

  const seen = new Set(banners.map((banner) => banner.id));
  for (const entry of enabled) {
    const modId = entry.pkg.manifest.id;
    for (const banner of entry.pkg.banners ?? []) {
      if (seen.has(banner.id)) continue;
      seen.add(banner.id);
      banners.push(cloneBanner({ ...banner, source: banner.source ?? modId }));
    }
  }
  return banners;
}

export function getEffectiveModStages(entries: InstalledModEntry[]): StageDef[] {
  const stages: StageDef[] = [];
  const seen = new Set<string>();
  for (const entry of entries) {
    if (!entry.enabled) continue;
    for (const stage of entry.pkg.stages ?? []) {
      if (seen.has(stage.id)) continue;
      seen.add(stage.id);
      stages.push(stage);
    }
  }
  return stages;
}

function addHookCostGain(context: object, block: TalentBlockRule): void {
  if (!block.hookCostGain) return;
  const mutable = context as unknown as { costGain?: number };
  mutable.costGain = (mutable.costGain ?? 0) + block.hookCostGain;
}

function createTalentHookListener(
  modId: string,
  operatorId: string,
  block: TalentBlockRule,
): BattleHookListener | null {
  const id = `mod-hook:${modId}:${operatorId}:${block.id}`;
  switch (block.hookTrigger) {
    case 'onDeploy':
      return {
        id,
        onDeploy: (ctx) => {
          if (ctx.operator.def.id === operatorId) addHookCostGain(ctx, block);
        },
      };
    case 'onKill':
      return {
        id,
        onKill: (ctx) => {
          if (ctx.sourceOperatorDefId === operatorId || ctx.sourceOperatorId === operatorId) {
            addHookCostGain(ctx, block);
          }
        },
      };
    case 'onHit':
      return {
        id,
        onHit: (ctx) => {
          if (ctx.sourceOperator?.def.id === operatorId) addHookCostGain(ctx, block);
        },
      };
    case 'onBeforeAttack':
      return {
        id,
        onBeforeAttack: (ctx) => {
          if (ctx.operator.def.id !== operatorId) return;
          addHookCostGain(ctx, block);
          if (block.hookBonusAtkPct) {
            ctx.atk *= 1 + block.hookBonusAtkPct / 100;
          }
        },
      };
    default:
      return null;
  }
}

export function buildModBattleHooks(entries: InstalledModEntry[]): BattleHookListener[] {
  const listeners: BattleHookListener[] = [];
  for (const entry of entries) {
    if (!entry.enabled) continue;
    const modId = entry.pkg.manifest.id;
    for (const [operatorId, blocks] of Object.entries(entry.pkg.talentBlocks ?? {})) {
      for (const block of blocks) {
        const listener = createTalentHookListener(modId, operatorId, block);
        if (listener) listeners.push(listener);
      }
    }
  }
  return listeners;
}

export interface ModRuntimeSyncResult {
  operators: OperatorDef[];
  banners: GachaBannerDef[];
  stages: StageDef[];
  hookListeners: BattleHookListener[];
  conflicts: ContentConflict[];
}

export function syncInstalledModsToRuntime(entries: InstalledModEntry[]): ModRuntimeSyncResult {
  defaultContentRegistry.clearExternal();
  clearRuntimeRigDefs();
  clearRuntimeAssetLoaders();

  for (const entry of entries) {
    if (!entry.enabled) continue;
    const pkg = entry.pkg;
    const modId = pkg.manifest.id;
    const assets = pkg.assetDataUrls;

    for (const operator of pkg.operators ?? []) {
      registerOperatorPortraits(operator, assets);
    }

    for (const rig of pkg.rigs ?? []) {
      registerRuntimeRigDef(rig.id, hydrateModRigDef(rig));
      registerRuntimeRigLoader(rig.id, buildModRigBundleLoader(rig, assets));
    }

    for (const operator of pkg.operators ?? []) {
      defaultContentRegistry.registerOperator(operator, modId);
    }

    for (const stage of pkg.stages ?? []) {
      defaultContentRegistry.registerStage(stage, modId);
    }
  }

  return {
    operators: defaultContentRegistry.list('operator'),
    banners: getEffectiveBanners(entries),
    stages: defaultContentRegistry.list('stage'),
    hookListeners: buildModBattleHooks(entries),
    conflicts: defaultContentRegistry.listConflicts(),
  };
}

/** Resolve any operator definition across built-in constants, caller catalogs, and runtime mod registries. */
export function resolveOperatorDef(
  operatorId: string,
  catalog?: OperatorDef[],
): OperatorDef | undefined {
  if (Object.hasOwn(OPERATOR_MAP, operatorId)) {
    return OPERATOR_MAP[operatorId];
  }
  if (catalog) {
    const match = catalog.find((entry) => entry.id === operatorId);
    if (match) return match;
  }
  return defaultContentRegistry.getOperator(operatorId);
}
