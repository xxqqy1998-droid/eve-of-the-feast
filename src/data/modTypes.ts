import type { RigModParameters, RigSkillFxConfig, BoneNodeDef, Keyframe, BoneName, ProjectileVisualStyle } from '../render/rig/types';
import type {
  DamageType,
  GachaBannerDef,
  OperatorDef,
  SkillTriggerType,
  SpRecoveryType,
  StageDef,
  TalentEffects,
} from './types';

export type ModPermissionLevel = 'standard' | 'advanced_hooks';

export type ModEntryMode = 'standard_pool' | 'custom_banner' | 'stages_only';

export type ModTriggerHook =
  | 'onDeploy'
  | 'onBeforeAttack'
  | 'onHit'
  | 'onKill'
  | 'onSkillStart'
  | 'onTakeDamage'
  | 'manualSkill'
  | 'autoSkill';

export type SkillBlockTargetScope = 'self' | 'singleEnemy' | 'aoeEnemies' | 'injuredAlly';

export interface SkillBlockEffectSpec {
  atkMultiplier?: number;
  defMultiplier?: number;
  aspdBonus?: number;
  instantCostGain?: number;
  instantShield?: number;
  aoeSplashRadius?: number;
  defPenFlat?: number;
  resPenFlat?: number;
  slowMultiplier?: number;
  slowDuration?: number;
  stunDuration?: number;
  pushForce?: number;
  pullForce?: number;
  maxTargets?: number;
  damageTypeOverride?: DamageType;
  resetAttackCooldown?: boolean;
  stopBlocking?: boolean;
  /** Optional declarative math formula for advanced mod scaling (e.g. "atk * 1.6 + def * 0.5") */
  customFormula?: string;
}

export interface SkillBlockRule {
  id: string;
  name: string;
  description: string;
  accentColor: string;
  trigger: ModTriggerHook;
  triggerType: SkillTriggerType;
  target: SkillBlockTargetScope;
  spType: SpRecoveryType;
  initSp: number;
  maxSp: number;
  duration: number;
  maxCharges?: number;
  effects: SkillBlockEffectSpec;
}

export interface TalentBlockRule {
  id: string;
  name: string;
  description: string;
  unlockElite: 0 | 1 | 2;
  effects: TalentEffects;
  hookTrigger?: 'onDeploy' | 'onKill' | 'onHit' | 'onBeforeAttack';
  hookCostGain?: number;
  hookBonusAtkPct?: number;
}

export interface MotionTemplateDef {
  id: string;
  name: string;
  description: string;
  baseClassHint: string;
  fallbackCutoutId: 'croissant' | 'souffle' | 'macaron' | 'pudding' | 'blueberry' | 'mint';
  defaultParams: RigModParameters;
  clipOverrides?: Record<
    string,
    {
      name?: string;
      duration?: number;
      hitPoint?: number;
      overrides?: Partial<Record<BoneName, Keyframe[]>>;
    }
  >;
}

export interface VfxPresetDef {
  id: string;
  name: string;
  description: string;
  projectileStyle: ProjectileVisualStyle;
  skillFx: RigSkillFxConfig;
}

export interface SfxPresetDef {
  id: string;
  name: string;
  sfxKey: 'deploy' | 'skill' | 'hit_physical' | 'hit_arts' | 'hit_heal' | 'cost_gain';
  description: string;
}

export interface ModRigConfig {
  id: string;
  name: string;
  codename: string;
  motionTemplateId: string;
  vfxPresetId: string;
  sfxPresetId?: string;
  motionParams: RigModParameters;
  fallbackCutoutId: 'croissant' | 'souffle' | 'macaron' | 'pudding' | 'blueberry' | 'mint';
  bones?: BoneNodeDef[];
  /** Optional custom 10-part cutout PNG/WebP data URLs or mod-relative asset paths */
  partAssets?: Record<string, string>;
  /** Optional custom expression head PNG/WebP data URLs or mod-relative asset paths */
  expressionAssets?: Partial<Record<'happy' | 'focus' | 'hurt' | 'blink', string>>;
}

export interface ModManifestDef {
  id: string;
  name: string;
  version: string;
  author: string;
  description: string;
  entryMode: ModEntryMode;
  permissionLevel: ModPermissionLevel;
  createdAt: number;
  updatedAt: number;
}

export interface DessertModPackage {
  formatVersion: 1;
  manifest: ModManifestDef;
  operators: OperatorDef[];
  rigs: ModRigConfig[];
  banners: GachaBannerDef[];
  stages: StageDef[];
  skillBlocks?: Record<string, SkillBlockRule[]>;
  talentBlocks?: Record<string, TalentBlockRule[]>;
  /** Relative asset path -> base64 data URL (used by zip/directory imports & exports) */
  assetDataUrls?: Record<string, string>;
}

export interface InstalledModEntry {
  pkg: DessertModPackage;
  enabled: boolean;
  installedAt: number;
  source: 'workbench' | 'zip' | 'directory';
}

export interface ModValidationIssue {
  severity: 'error' | 'warning';
  code: string;
  message: string;
  path?: string;
}

export interface ModValidationResult {
  valid: boolean;
  issues: ModValidationIssue[];
}
