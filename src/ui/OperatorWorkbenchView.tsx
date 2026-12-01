import { useState, type ChangeEvent, type ReactNode } from 'react';
import {
  CheckCircle2,
  Download,
  Save,
  Upload,
  Volume2,
  XCircle,
} from 'lucide-react';
import { soundManager, type SfxKey } from '../audio/SoundManager';
import { BASE_CLASSES, getArchetypesByBaseClass } from '../data/archetypes';
import { DISPLACEMENT_FORCE_LABELS } from '../data/displacementRules';
import { validateModFormula } from '../data/modFormula';
import { validateModPackage, hydrateModRigDef } from '../data/modRuntime';
import { exportModPackageToZip } from '../data/modZip';
import type {
  DessertModPackage,
  ModEntryMode,
  ModRigConfig,
  ModTriggerHook,
  SkillBlockEffectSpec,
  SkillBlockRule,
  SkillBlockTargetScope,
  TalentBlockRule,
} from '../data/modTypes';
import {
  DEFAULT_MOD_BONES,
  OFFICIAL_MOTION_TEMPLATES,
  OFFICIAL_SFX_PRESETS,
  OFFICIAL_VFX_PRESETS,
  compileSkillBlockToSkillDef,
  compileTalentBlockToTalentDef,
  createModOperatorScaffold,
} from '../data/officialCreationKit';
import type { GameSaveData } from '../data/saveStore';
import type {
  GachaBannerDef,
  OperatorDef,
  OperatorRarity,
  OperatorRole,
  SkillTriggerType,
  SpRecoveryType,
} from '../data/types';

export interface OperatorWorkbenchViewProps {
  saveData: GameSaveData;
  onSaveModPackage: (pkg: DessertModPackage, source: 'workbench' | 'zip' | 'directory') => void;
  initialStep?: 1 | 2 | 3 | 4;
}

type WizardStep = 1 | 2 | 3 | 4;

interface WizardStepMeta {
  step: WizardStep;
  label: string;
  hint: string;
}

const WIZARD_STEPS: WizardStepMeta[] = [
  { step: 1, label: '1. 身份与职业', hint: '编号、名字与职业模板' },
  { step: 2, label: '2. 12骨与官方素材库', hint: '动作、特效、音效与切图' },
  { step: 3, label: '3. 积木技能与天赋', hint: '触发-效果积木规则' },
  { step: 4, label: '4. 卡池投放与校验导出', hint: '投放方式、校验与打包' },
];

const CUTOUT_OPTIONS: { id: ModRigConfig['fallbackCutoutId']; label: string }[] = [
  { id: 'croissant', label: '可颂学徒' },
  { id: 'souffle', label: '舒芙蕾' },
  { id: 'macaron', label: '马卡龙' },
  { id: 'pudding', label: '布丁' },
  { id: 'blueberry', label: '蓝莓' },
  { id: 'mint', label: '薄荷' },
];

const PART_SLOTS: { id: string; label: string }[] = [
  { id: 'head', label: '头部头饰' },
  { id: 'hairBack', label: '后发' },
  { id: 'hat', label: '帽饰' },
  { id: 'torso', label: '躯干' },
  { id: 'armFront', label: '主手臂' },
  { id: 'armBack', label: '副手臂' },
  { id: 'legFront', label: '前腿' },
  { id: 'legBack', label: '后腿' },
  { id: 'weapon', label: '主手武器' },
  { id: 'shield', label: '副手盾饰' },
];

const EXPRESSION_SLOTS: { id: 'happy' | 'focus' | 'hurt' | 'blink'; label: string }[] = [
  { id: 'happy', label: '开心' },
  { id: 'focus', label: '专注' },
  { id: 'hurt', label: '受伤' },
  { id: 'blink', label: '眨眼' },
];

const SKILL_EFFECT_FIELDS = [
  { key: 'atkMultiplier', label: '攻击倍率', min: 0, max: 6, step: 0.05 },
  { key: 'defMultiplier', label: '防御倍率', min: 0, max: 6, step: 0.05 },
  { key: 'aspdBonus', label: '攻速加成', min: 0, max: 200, step: 1 },
  { key: 'instantCostGain', label: '瞬回费用', min: 0, max: 60, step: 1 },
  { key: 'instantShield', label: '瞬发护盾', min: 0, max: 5000, step: 10 },
  { key: 'aoeSplashRadius', label: '范围溅射半径', min: 0, max: 6, step: 0.1 },
  { key: 'defPenFlat', label: '无视防御', min: 0, max: 2000, step: 10 },
  { key: 'slowMultiplier', label: '减速倍率', min: 0, max: 1.5, step: 0.05 },
  { key: 'stunDuration', label: '眩晕时长', min: 0, max: 10, step: 0.1 },
] as const;

type SkillEffectKey = (typeof SKILL_EFFECT_FIELDS)[number]['key'] | 'pushForce' | 'pullForce';

const DEFAULT_EFFECT_VALUES: Record<SkillEffectKey, number> = {
  atkMultiplier: 2.2,
  defMultiplier: 0,
  aspdBonus: 25,
  instantCostGain: 0,
  instantShield: 0,
  aoeSplashRadius: 1.5,
  defPenFlat: 100,
  slowMultiplier: 0.8,
  stunDuration: 1,
  pushForce: 0,
  pullForce: 0,
};

const ALLOWED_FORMULA_VARS = ['atk', 'def', 'maxHp', 'res', 'elite', 'level', 'cost'] as const;

const DEFAULT_OPERATOR_ID = 'mod-op-caramel-chef';
const DEFAULT_OPERATOR_NAME = '焦糖主厨';
const DEFAULT_CODENAME = 'Caramel';
const DEFAULT_ROLE: OperatorRole = 'guard';
const DEFAULT_ARCHETYPE = getArchetypesByBaseClass(DEFAULT_ROLE)[0]?.id ?? 'guard-lord';

const SKILL_TRIGGERS: { value: ModTriggerHook; label: string }[] = [
  { value: 'manualSkill', label: '手动释放（manualSkill）' },
  { value: 'autoSkill', label: '自动触发（autoSkill）' },
];

const TRIGGER_TYPES: { value: SkillTriggerType; label: string }[] = [
  { value: 'manual', label: '手动操控' },
  { value: 'auto', label: '自动回复' },
  { value: 'passive', label: '被动常驻' },
];

const TARGET_SCOPES: { value: SkillBlockTargetScope; label: string }[] = [
  { value: 'self', label: '自身（self）' },
  { value: 'singleEnemy', label: '单个敌人（singleEnemy）' },
  { value: 'aoeEnemies', label: '范围敌人（aoeEnemies）' },
  { value: 'injuredAlly', label: '受伤友军（injuredAlly）' },
];

const SP_TYPES: { value: SpRecoveryType; label: string }[] = [
  { value: 'auto', label: '自动回复（auto）' },
  { value: 'attack', label: '攻击回复（attack）' },
  { value: 'hit', label: '受击回复（hit）' },
];

const HOOK_TRIGGERS: { value: NonNullable<TalentBlockRule['hookTrigger']>; label: string }[] = [
  { value: 'onDeploy', label: '部署时（onDeploy）' },
  { value: 'onKill', label: '击杀时（onKill）' },
  { value: 'onHit', label: '命中时（onHit）' },
  { value: 'onBeforeAttack', label: '攻击前（onBeforeAttack）' },
];

function playPresetSfx(sfxKey: SfxKey): void {
  const withPlaySfx = soundManager as unknown as { playSfx?: (key: SfxKey) => void };
  if (typeof withPlaySfx.playSfx === 'function') {
    withPlaySfx.playSfx(sfxKey);
    return;
  }
  switch (sfxKey) {
    case 'deploy':
      soundManager.playDeploy();
      break;
    case 'skill':
      soundManager.playSkill();
      break;
    case 'cost_gain':
      soundManager.playCostGain();
      break;
    case 'hit_heal':
      soundManager.playHit('heal');
      break;
    case 'hit_arts':
      soundManager.playHit('arts');
      break;
    default:
      soundManager.playHit('physical');
      break;
  }
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error ?? new Error('无法读取文件'));
    reader.readAsDataURL(file);
  });
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function fieldClass(): string {
  return 'w-full rounded-xl border-2 border-[#E6CDB2] bg-[#FFFDF9] px-2.5 py-1.5 text-xs font-bold text-[#4A3728] outline-none focus:border-[#E59856]';
}

interface NumberFieldProps {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (value: number) => void;
}

function NumberField({ label, value, min, max, step = 1, onChange }: NumberFieldProps) {
  return (
    <label className="flex flex-col gap-1 text-[11px] font-black text-[#8C6D56]">
      <span>{label}</span>
      <input
        type="number"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(event) => onChange(Number(event.target.value))}
        className={fieldClass()}
      />
    </label>
  );
}

interface RangeFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}

function RangeField({ label, value, min, max, step, onChange }: RangeFieldProps) {
  return (
    <label className="flex flex-col gap-1 text-[11px] font-black text-[#8C6D56]">
      <span className="flex items-center justify-between">
        <span>{label}</span>
        <span className="rounded-full bg-[#FFF8EC] px-2 py-0.5 text-[10px] font-black text-[#9A5B25]">
          {value}
        </span>
      </span>
      <input
        type="range"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(event) => onChange(Number(event.target.value))}
        className="accent-[#E59856]"
      />
    </label>
  );
}

function SectionCard({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="rounded-3xl border-3 border-[#E2C7A8] bg-[#FFFDF9]/95 p-4 shadow-sm">
      <header className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-black text-[#4A3728]">{title}</h2>
        {hint && <p className="text-[11px] font-semibold text-[#8C6D56]">{hint}</p>}
      </header>
      {children}
    </section>
  );
}

export function OperatorWorkbenchView({
  saveData,
  onSaveModPackage,
  initialStep = 1,
}: OperatorWorkbenchViewProps) {
  const [step, setStep] = useState<WizardStep>(initialStep);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [operatorId, setOperatorId] = useState(DEFAULT_OPERATOR_ID);
  const [operatorName, setOperatorName] = useState(DEFAULT_OPERATOR_NAME);
  const [codename, setCodename] = useState(DEFAULT_CODENAME);
  const [title, setTitle] = useState('甜品工坊 · 自制干员');
  const [rarity, setRarity] = useState<OperatorRarity>(2);
  const [role, setRole] = useState<OperatorRole>(DEFAULT_ROLE);
  const [archetypeId, setArchetypeId] = useState(DEFAULT_ARCHETYPE);
  const [stats, setStats] = useState(() => {
    const scaffold = createModOperatorScaffold({
      id: DEFAULT_OPERATOR_ID,
      name: DEFAULT_OPERATOR_NAME,
      codename: DEFAULT_CODENAME,
      role: DEFAULT_ROLE,
      archetypeId: DEFAULT_ARCHETYPE,
      rarity: 2,
    });
    return {
      maxHp: scaffold.maxHp,
      atk: scaffold.atk,
      def: scaffold.def,
      res: scaffold.res,
      cost: scaffold.cost,
      blockCount: scaffold.blockCount,
      attackInterval: scaffold.attackInterval,
    };
  });
  const [portraitUrl, setPortraitUrl] = useState<string | undefined>(undefined);

  const [motionTemplateId, setMotionTemplateId] = useState(OFFICIAL_MOTION_TEMPLATES[0].id);
  const [vfxPresetId, setVfxPresetId] = useState(OFFICIAL_VFX_PRESETS[0].id);
  const [sfxPresetId, setSfxPresetId] = useState(OFFICIAL_SFX_PRESETS[0].id);
  const [motionParams, setMotionParams] = useState({ ...OFFICIAL_MOTION_TEMPLATES[0].defaultParams });
  const [fallbackCutoutId, setFallbackCutoutId] = useState<ModRigConfig['fallbackCutoutId']>(
    OFFICIAL_MOTION_TEMPLATES[0].fallbackCutoutId,
  );
  const [partAssets, setPartAssets] = useState<Record<string, string>>({});
  const [expressionAssets, setExpressionAssets] = useState<Partial<Record<'happy' | 'focus' | 'hurt' | 'blink', string>>>({});
  const [weaponAnchorX, setWeaponAnchorX] = useState(0.5);
  const [weaponAnchorY, setWeaponAnchorY] = useState(0.5);

  const [skillName, setSkillName] = useState('焦糖爆裂斩');
  const [skillTrigger, setSkillTrigger] = useState<ModTriggerHook>('manualSkill');
  const [skillTriggerType, setSkillTriggerType] = useState<SkillTriggerType>('manual');
  const [skillTarget, setSkillTarget] = useState<SkillBlockTargetScope>('aoeEnemies');
  const [spType, setSpType] = useState<SpRecoveryType>('auto');
  const [maxSp, setMaxSp] = useState(30);
  const [duration, setDuration] = useState(8);
  const [maxCharges, setMaxCharges] = useState(1);
  const [effectValues, setEffectValues] = useState<Record<SkillEffectKey, number>>({
    ...DEFAULT_EFFECT_VALUES,
  });
  const [stopBlocking, setStopBlocking] = useState(false);
  const [customFormula, setCustomFormula] = useState(false);
  const [formulaExpression, setFormulaExpression] = useState('atk * 1.5 + def * 0.4');

  const [talentName, setTalentName] = useState('焦糖余韵');
  const [unlockElite, setUnlockElite] = useState<0 | 1 | 2>(1);
  const [talentAtkPct, setTalentAtkPct] = useState(10);
  const [talentMaxHpPct, setTalentMaxHpPct] = useState(8);
  const [talentDefPct, setTalentDefPct] = useState(0);
  const [hookTrigger, setHookTrigger] = useState<NonNullable<TalentBlockRule['hookTrigger']>>('onDeploy');
  const [hookCostGain, setHookCostGain] = useState(2);
  const [hookBonusAtkPct, setHookBonusAtkPct] = useState(0);

  const [entryMode, setEntryMode] = useState<ModEntryMode>('custom_banner');
  const [bannerId, setBannerId] = useState('banner-mod-caramel-chef');
  const [bannerName, setBannerName] = useState('焦糖主厨 · 限时风味 UP');
  const [bannerSubtitle, setBannerSubtitle] = useState('甜品工坊特供主题卡池');
  const [unlockTicketCost, setUnlockTicketCost] = useState(1);
  const [singlePullCost, setSinglePullCost] = useState(180);
  const [tenPullCost, setTenPullCost] = useState(1800);
  const [bannerPosterUrl, setBannerPosterUrl] = useState<string | undefined>(undefined);
  const [timestamps] = useState(() => ({ createdAt: Date.now(), updatedAt: Date.now() }));

  const baseClass = BASE_CLASSES.find((entry) => entry.id === role) ?? BASE_CLASSES[0];
  const archetypes = getArchetypesByBaseClass(role);
  const accentColor = baseClass.accentColor;

  const rigId = `${operatorId}-rig`;
  const portraitId = `${operatorId}-portrait`;
  const modId = `${operatorId}-pack`;

  const bones = DEFAULT_MOD_BONES.map((bone) =>
    bone.name === 'weapon' ? { ...bone, anchorX: weaponAnchorX, anchorY: weaponAnchorY } : { ...bone },
  );

  const resolvedPartAssets = Object.fromEntries(
    PART_SLOTS.filter((slot) => partAssets[slot.id]).map((slot) => [slot.id, `assets/parts/${slot.id}.png`]),
  );
  const resolvedExpressionAssets = Object.fromEntries(
    EXPRESSION_SLOTS.filter((slot) => expressionAssets[slot.id]).map((slot) => [
      slot.id,
      `assets/expressions/${slot.id}.png`,
    ]),
  ) as Partial<Record<'happy' | 'focus' | 'hurt' | 'blink', string>>;

  const assetDataUrls: Record<string, string> = {};
  if (portraitUrl) assetDataUrls[portraitId] = portraitUrl;
  for (const [partId, url] of Object.entries(partAssets)) {
    assetDataUrls[`assets/parts/${partId}.png`] = url;
  }
  for (const [mood, url] of Object.entries(expressionAssets)) {
    if (url) assetDataUrls[`assets/expressions/${mood}.png`] = url;
  }

  const rig: ModRigConfig = {
    id: rigId,
    name: `${operatorName || '自制干员'} · 骨骼`,
    codename,
    motionTemplateId,
    vfxPresetId,
    sfxPresetId,
    motionParams: { ...motionParams },
    fallbackCutoutId,
    bones,
    partAssets: Object.keys(resolvedPartAssets).length > 0 ? resolvedPartAssets : undefined,
    expressionAssets: Object.keys(resolvedExpressionAssets).length > 0 ? resolvedExpressionAssets : undefined,
  };

  const skillEffects: SkillBlockEffectSpec = {
    atkMultiplier: effectValues.atkMultiplier,
    defMultiplier: effectValues.defMultiplier,
    aspdBonus: effectValues.aspdBonus,
    instantCostGain: effectValues.instantCostGain,
    instantShield: effectValues.instantShield,
    aoeSplashRadius: effectValues.aoeSplashRadius,
    defPenFlat: effectValues.defPenFlat,
    slowMultiplier: effectValues.slowMultiplier,
    stunDuration: effectValues.stunDuration,
    pushForce: effectValues.pushForce,
    pullForce: effectValues.pullForce,
    stopBlocking,
    customFormula: customFormula ? formulaExpression : undefined,
  };

  const skillBlock: SkillBlockRule = {
    id: `sk-${operatorId}-main`,
    name: skillName || '工坊招牌技能',
    description: '由积木技能编辑器编译的工坊自制技能。',
    accentColor,
    trigger: skillTrigger,
    triggerType: skillTriggerType,
    target: skillTarget,
    spType,
    initSp: 0,
    maxSp,
    duration,
    maxCharges: maxCharges > 0 ? maxCharges : undefined,
    effects: skillEffects,
  };

  const talentBlock: TalentBlockRule = {
    id: `tal-${operatorId}-core`,
    name: talentName || '工坊天赋',
    description: '由积木天赋编辑器编译的工坊自制天赋。',
    unlockElite,
    effects: {
      atkPct: talentAtkPct,
      maxHpPct: talentMaxHpPct,
      defPct: talentDefPct,
    },
    hookTrigger,
    hookCostGain,
    hookBonusAtkPct,
  };

  const compiledSkill = compileSkillBlockToSkillDef(skillBlock);
  const compiledTalent = compileTalentBlockToTalentDef(talentBlock);

  const scaffold = createModOperatorScaffold({
    id: operatorId,
    name: operatorName,
    codename,
    role,
    archetypeId,
    rarity,
  });

  const operator: OperatorDef = {
    ...scaffold,
    title: title || scaffold.title,
    cost: stats.cost,
    blockCount: stats.blockCount,
    maxHp: stats.maxHp,
    atk: stats.atk,
    def: stats.def,
    res: stats.res,
    attackInterval: stats.attackInterval,
    skills: [compiledSkill],
    talents: [compiledTalent],
    visual: {
      ...scaffold.visual,
      rigId,
      portraitId,
    },
  };

  const banner: GachaBannerDef | undefined =
    entryMode === 'custom_banner'
      ? {
          id: bannerId,
          name: bannerName,
          subtitle: bannerSubtitle,
          description: '由干员制作台创建的专属主题 UP 卡池。',
          poolType: 'rate_up',
          unlockTicketCost,
          singlePullCost,
          tenPullCost,
          rateUpOperatorIds: [operatorId],
          featuredRarity2Ids: rarity === 2 ? [operatorId] : [],
          featuredRarity3Ids: rarity === 3 ? [operatorId] : [],
          operatorPoolIds: [operatorId],
          bannerPoster: bannerPosterUrl,
          accentColor,
        }
      : undefined;

  const draftPkg: DessertModPackage = {
    formatVersion: 1,
    manifest: {
      id: modId,
      name: `${operatorName || '自制干员'} · 扩展包`,
      version: '1.0.0',
      author: '甜品工坊',
      description: '由向导式干员 / 骨骼 / 积木技能 / 卡池制作台生成的工坊扩展包。',
      entryMode,
      permissionLevel: customFormula ? 'advanced_hooks' : 'standard',
      createdAt: timestamps.createdAt,
      updatedAt: timestamps.updatedAt,
    },
    operators: [operator],
    rigs: [rig],
    banners: banner ? [banner] : [],
    stages: [],
    skillBlocks: { [operatorId]: [skillBlock] },
    talentBlocks: { [operatorId]: [talentBlock] },
    assetDataUrls: Object.keys(assetDataUrls).length > 0 ? assetDataUrls : undefined,
  };

  const existingPackages = saveData.installedMods
    .filter((entry) => entry.enabled)
    .map((entry) => entry.pkg);
  const validation = validateModPackage(draftPkg, existingPackages);

  const formulaValidation = validateModFormula(formulaExpression, ALLOWED_FORMULA_VARS);

  const rigPreview = (() => {
    try {
      const def = hydrateModRigDef(rig);
      return {
        ok: true as const,
        boneCount: def.bones.length,
        clipCount: Object.keys(def.clips).length,
        projectileStyle: def.projectileStyle ?? '未指定',
      };
    } catch (error) {
      return {
        ok: false as const,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  })();

  const motionTemplate = OFFICIAL_MOTION_TEMPLATES.find((entry) => entry.id === motionTemplateId);
  const vfxPreset = OFFICIAL_VFX_PRESETS.find((entry) => entry.id === vfxPresetId);
  const sfxPreset = OFFICIAL_SFX_PRESETS.find((entry) => entry.id === sfxPresetId);
  const validationErrors = validation.issues.filter((issue) => issue.severity === 'error');
  const validationWarnings = validation.issues.filter((issue) => issue.severity === 'warning');

  const changeRole = (nextRole: OperatorRole) => {
    setRole(nextRole);
    const nextArchetypes = getArchetypesByBaseClass(nextRole);
    setArchetypeId(nextArchetypes[0]?.id ?? '');
  };

  const changeMotionTemplate = (nextId: string) => {
    setMotionTemplateId(nextId);
    const preset = OFFICIAL_MOTION_TEMPLATES.find((entry) => entry.id === nextId);
    if (preset) {
      setMotionParams({ ...preset.defaultParams });
      setFallbackCutoutId(preset.fallbackCutoutId);
    }
  };

  const applyRoleTemplate = () => {
    const template = createModOperatorScaffold({
      id: operatorId,
      name: operatorName,
      codename,
      role,
      archetypeId,
      rarity,
    });
    setStats({
      maxHp: template.maxHp,
      atk: template.atk,
      def: template.def,
      res: template.res,
      cost: template.cost,
      blockCount: template.blockCount,
      attackInterval: template.attackInterval,
    });
    soundManager.playUiClick();
    setFeedback('已套用职业模板默认数值');
  };

  const handlePortraitUpload = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    void readFileAsDataUrl(file)
      .then((url) => setPortraitUrl(url))
      .catch(() => setFeedback('立绘读取失败，请重试'));
  };

  const handlePartUpload = (partId: string, event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    void readFileAsDataUrl(file)
      .then((url) => setPartAssets((prev) => ({ ...prev, [partId]: url })))
      .catch(() => setFeedback('切图读取失败，请重试'));
  };

  const handleExpressionUpload = (
    mood: 'happy' | 'focus' | 'hurt' | 'blink',
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    void readFileAsDataUrl(file)
      .then((url) => setExpressionAssets((prev) => ({ ...prev, [mood]: url })))
      .catch(() => setFeedback('表情头像读取失败，请重试'));
  };

  const handleBannerPosterUpload = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    void readFileAsDataUrl(file)
      .then((url) => setBannerPosterUrl(url))
      .catch(() => setFeedback('卡池海报读取失败，请重试'));
  };

  const savePackage = () => {
    if (!validation.valid) return;
    soundManager.playUiClick();
    onSaveModPackage(draftPkg, 'workbench');
    setFeedback('已保存并启用进游戏');
  };

  const exportZip = () => {
    soundManager.playUiClick();
    void exportModPackageToZip(draftPkg)
      .then((bytes) => {
        const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
        triggerDownload(new Blob([buffer], { type: 'application/zip' }), `${modId}.zip`);
        setFeedback('ZIP 扩展包已导出');
      })
      .catch(() => setFeedback('ZIP 导出失败，请检查素材后重试'));
  };

  const exportJson = () => {
    soundManager.playUiClick();
    triggerDownload(
      new Blob([JSON.stringify(draftPkg, null, 2)], { type: 'application/json' }),
      `${modId}.json`,
    );
    setFeedback('JSON 包已导出');
  };

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-gradient-to-b from-[#FFF9F0] to-[#F7E3CC] text-[#4A3728]">
      <header className="dessert-topbar flex flex-wrap items-center justify-between gap-3 px-5 py-3 backdrop-blur-md">
        <div>
          <h1 className="text-lg font-black text-[#4A3728]">向导式干员 / 骨骼 / 积木技能 / 卡池制作台</h1>
          <p className="text-[11px] font-medium text-[#8C6D56]">
            零代码制作属于甜品工坊的干员、骨骼动作与专属 UP 卡池
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-black">
          <span className="rounded-full bg-[#FFF8EC] px-3 py-1 text-[#9A5B25]">
            {operatorName || '未命名'} · {baseClass.name}
          </span>
          <span className="rounded-full bg-[#FFF8EC] px-3 py-1 text-[#9A5B25]">
            {entryMode === 'custom_banner' ? '专属 UP 池' : entryMode === 'standard_pool' ? '常驻合流' : '关卡包'}
          </span>
          {validation.valid ? (
            <span className="flex items-center gap-1 rounded-full border border-[#86EFAC] bg-[#ECFDF5] px-3 py-1 text-[#047857]">
              <CheckCircle2 className="h-3.5 w-3.5" /> 校验通过 ✓
            </span>
          ) : (
            <span className="flex items-center gap-1 rounded-full border border-[#FCA5A5] bg-[#FEF2F2] px-3 py-1 text-[#B91C1C]">
              <XCircle className="h-3.5 w-3.5" /> 错误 ×{validationErrors.length}
            </span>
          )}
        </div>
      </header>

      <nav className="dessert-scroll mx-auto flex w-full max-w-[1500px] flex-wrap items-center gap-2 overflow-x-auto px-5 py-2">
        {WIZARD_STEPS.map((meta) => (
          <button
            key={meta.step}
            type="button"
            aria-current={step === meta.step ? 'step' : undefined}
            onClick={() => {
              soundManager.playUiClick();
              setStep(meta.step);
            }}
            className={`flex cursor-pointer flex-col items-start rounded-2xl border-2 px-3.5 py-1.5 text-left transition ${
              step === meta.step
                ? 'border-[#D97706] bg-gradient-to-r from-[#FEF08A] to-[#FAD6A5] shadow-sm'
                : 'border-[#E2C7A8] bg-[#FFF8EC] hover:bg-[#FDEBD2]'
            }`}
          >
            <span className="text-xs font-black text-[#5C3D2E]">{meta.label}</span>
            <span className="text-[10px] font-semibold text-[#8C6D56]">{meta.hint}</span>
          </button>
        ))}
        <span className="ml-auto hidden rounded-full bg-[#FFF8EC] px-3 py-1 text-[11px] font-black text-[#9A5B25] sm:inline">
          第 {step} / 4 步
        </span>
      </nav>

      {feedback && (
        <div className="mx-auto w-full max-w-[1500px] px-5 pb-1">
          <p
            role="status"
            className="rounded-xl border border-[#86EFAC] bg-[#ECFDF5] px-3 py-1.5 text-[11px] font-black text-[#047857]"
          >
            {feedback}
          </p>
        </div>
      )}

      <div className="dessert-scroll mx-auto flex w-full max-w-[1500px] flex-1 flex-col gap-4 overflow-y-auto px-5 pb-5">
        {step === 1 && (
          <SectionCard title="身份与职业" hint="填写干员档案，选择职业与初始数值">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label className="flex flex-col gap-1 text-[11px] font-black text-[#8C6D56]">
                <span>干员编号（mod-op-...）</span>
                <input
                  value={operatorId}
                  onChange={(event) => setOperatorId(event.target.value)}
                  className={fieldClass()}
                />
              </label>
              <label className="flex flex-col gap-1 text-[11px] font-black text-[#8C6D56]">
                <span>中文名</span>
                <input
                  value={operatorName}
                  onChange={(event) => setOperatorName(event.target.value)}
                  className={fieldClass()}
                />
              </label>
              <label className="flex flex-col gap-1 text-[11px] font-black text-[#8C6D56]">
                <span>英文代号</span>
                <input
                  value={codename}
                  onChange={(event) => setCodename(event.target.value)}
                  className={fieldClass()}
                />
              </label>
              <label className="flex flex-col gap-1 text-[11px] font-black text-[#8C6D56]">
                <span>头衔</span>
                <input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  className={fieldClass()}
                />
              </label>
              <label className="flex flex-col gap-1 text-[11px] font-black text-[#8C6D56]">
                <span>稀有度</span>
                <select
                  value={rarity}
                  onChange={(event) => setRarity(Number(event.target.value) as OperatorRarity)}
                  className={fieldClass()}
                >
                  <option value={1}>★1 基础</option>
                  <option value={2}>★2 中坚</option>
                  <option value={3}>★3 精英</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 text-[11px] font-black text-[#8C6D56]">
                <span>职业（BaseClass）</span>
                <select
                  value={role}
                  onChange={(event) => changeRole(event.target.value as OperatorRole)}
                  className={fieldClass()}
                >
                  {BASE_CLASSES.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.name} · {entry.englishName}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-[11px] font-black text-[#8C6D56]">
                <span>分支模板（ArchetypeDef）</span>
                <select
                  value={archetypeId}
                  onChange={(event) => setArchetypeId(event.target.value)}
                  className={fieldClass()}
                >
                  {archetypes.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-[11px] font-black text-[#8C6D56] sm:col-span-2">
                <span>立绘上传（可选，转换为 base64 data URL）</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePortraitUpload}
                  className="rounded-xl border-2 border-dashed border-[#E6CDB2] bg-[#FFFDF9] px-2.5 py-1.5 text-[11px] font-bold text-[#8C6D56]"
                />
              </label>
            </div>

            {portraitUrl && (
              <div className="mt-3 flex items-center gap-3 rounded-2xl border-2 border-[#E2C7A8] bg-[#FFF8EC] p-2">
                <img src={portraitUrl} alt="干员立绘预览" className="h-20 w-16 rounded-xl object-cover" />
                <div className="text-[11px] font-bold text-[#8C6D56]">
                  <p className="font-black text-[#4A3728]">立绘已载入</p>
                  <p>将写入 assetDataUrls.{portraitId}</p>
                </div>
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={applyRoleTemplate}
                className="dessert-chip-pill flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-[#E59856] bg-[#FFF8EC] px-3 py-1.5 text-xs font-black text-[#5C3D2E] hover:bg-[#FDEBD2]"
              >
                <Upload className="h-3.5 w-3.5" /> 套用职业模板默认数值
              </button>
              <span className="text-[11px] font-semibold text-[#8C6D56]">
                当前模板：{archetypes.find((entry) => entry.id === archetypeId)?.name ?? '自定义'} · 部署类型{' '}
                {scaffold.deployType}
              </span>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <NumberField label="最大生命 maxHp" value={stats.maxHp} min={1} onChange={(value) => setStats((prev) => ({ ...prev, maxHp: value }))} />
              <NumberField label="攻击 atk" value={stats.atk} min={0} onChange={(value) => setStats((prev) => ({ ...prev, atk: value }))} />
              <NumberField label="防御 def" value={stats.def} min={0} onChange={(value) => setStats((prev) => ({ ...prev, def: value }))} />
              <NumberField label="法抗 res" value={stats.res} min={0} max={100} onChange={(value) => setStats((prev) => ({ ...prev, res: value }))} />
              <NumberField label="部署费用 cost" value={stats.cost} min={0} onChange={(value) => setStats((prev) => ({ ...prev, cost: value }))} />
              <NumberField label="阻挡数 blockCount" value={stats.blockCount} min={0} max={4} onChange={(value) => setStats((prev) => ({ ...prev, blockCount: value }))} />
              <NumberField
                label="攻击间隔 attackInterval"
                value={stats.attackInterval}
                min={0.1}
                step={0.05}
                onChange={(value) => setStats((prev) => ({ ...prev, attackInterval: value }))}
              />
            </div>
          </SectionCard>
        )}

        {step === 2 && (
          <>
            <SectionCard title="12骨与官方素材库" hint="骨骼动作、弹道特效、音效与切图素材">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <label className="flex flex-col gap-1 text-[11px] font-black text-[#8C6D56]">
                  <span>动作模板 Motion Template</span>
                  <select
                    value={motionTemplateId}
                    onChange={(event) => changeMotionTemplate(event.target.value)}
                    className={fieldClass()}
                  >
                    {OFFICIAL_MOTION_TEMPLATES.map((entry) => (
                      <option key={entry.id} value={entry.id}>
                        {entry.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-[11px] font-black text-[#8C6D56]">
                  <span>特效 / 弹道预设 VFX Preset</span>
                  <select
                    value={vfxPresetId}
                    onChange={(event) => setVfxPresetId(event.target.value)}
                    className={fieldClass()}
                  >
                    {OFFICIAL_VFX_PRESETS.map((entry) => (
                      <option key={entry.id} value={entry.id}>
                        {entry.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-[11px] font-black text-[#8C6D56]">
                  <span>音效预设 SFX Preset</span>
                  <select
                    value={sfxPresetId}
                    onChange={(event) => setSfxPresetId(event.target.value)}
                    className={fieldClass()}
                  >
                    {OFFICIAL_SFX_PRESETS.map((entry) => (
                      <option key={entry.id} value={entry.id}>
                        {entry.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[#8C6D56]">
                <button
                  type="button"
                  onClick={() => {
                    if (sfxPreset) playPresetSfx(sfxPreset.sfxKey);
                  }}
                  className="dessert-chip-pill flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-[#E59856] bg-[#FFF8EC] px-3 py-1.5 text-xs font-black text-[#5C3D2E]"
                >
                  <Volume2 className="h-3.5 w-3.5" /> 试听音效
                </button>
                <span>{motionTemplate?.description}</span>
                <span>·</span>
                <span>{vfxPreset?.description}</span>
                <span>·</span>
                <span>{sfxPreset?.description}</span>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <RangeField
                  label="节奏倍率 tempoMultiplier"
                  value={motionParams.tempoMultiplier}
                  min={0.5}
                  max={2}
                  step={0.05}
                  onChange={(value) => setMotionParams((prev) => ({ ...prev, tempoMultiplier: value }))}
                />
                <RangeField
                  label="弹跳幅度 bounceAmplitude"
                  value={motionParams.bounceAmplitude}
                  min={0}
                  max={2}
                  step={0.05}
                  onChange={(value) => setMotionParams((prev) => ({ ...prev, bounceAmplitude: value }))}
                />
                <RangeField
                  label="摆臂幅度 swingAmplitude"
                  value={motionParams.swingAmplitude}
                  min={0}
                  max={2}
                  step={0.05}
                  onChange={(value) => setMotionParams((prev) => ({ ...prev, swingAmplitude: value }))}
                />
              </div>
            </SectionCard>

            <SectionCard title="骨骼实时预览与锚点" hint="调用 hydrateModRigDef 校验骨骼配置">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-[#8C6D56]">
                {rigPreview.ok ? (
                  <span className="flex items-center gap-1 rounded-full border border-[#86EFAC] bg-[#ECFDF5] px-3 py-1 font-black text-[#047857]">
                    <CheckCircle2 className="h-3.5 w-3.5" /> 骨骼校验通过 ✓
                  </span>
                ) : (
                  <span className="flex items-center gap-1 rounded-full border border-[#FCA5A5] bg-[#FEF2F2] px-3 py-1 font-black text-[#B91C1C]">
                    <XCircle className="h-3.5 w-3.5" /> 骨骼校验失败：{rigPreview.error}
                  </span>
                )}
                <span>骨骼 {bones.length} 根</span>
                <span>· 动作 {motionTemplate?.name ?? motionTemplateId}</span>
                <span>· 弹道 {rigPreview.ok ? rigPreview.projectileStyle : '待校验'}</span>
                <span>· 自定义切图 {Object.keys(resolvedPartAssets).length} / 10</span>
                <span>· 表情头像 {Object.keys(resolvedExpressionAssets).length} / 4</span>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <RangeField
                  label="武器锚点 X（weapon anchorX）"
                  value={weaponAnchorX}
                  min={0}
                  max={1}
                  step={0.01}
                  onChange={setWeaponAnchorX}
                />
                <RangeField
                  label="武器锚点 Y（weapon anchorY）"
                  value={weaponAnchorY}
                  min={0}
                  max={1}
                  step={0.01}
                  onChange={setWeaponAnchorY}
                />
              </div>
            </SectionCard>

            <SectionCard title="兜底切图与自定义 10 部件" hint="未上传的自定义切图会自动回退到兜底甜品造型">
              <label className="flex max-w-xs flex-col gap-1 text-[11px] font-black text-[#8C6D56]">
                <span>兜底切图 Fallback Cutout</span>
                <select
                  value={fallbackCutoutId}
                  onChange={(event) => setFallbackCutoutId(event.target.value as ModRigConfig['fallbackCutoutId'])}
                  className={fieldClass()}
                >
                  {CUTOUT_OPTIONS.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                {PART_SLOTS.map((slot) => (
                  <label
                    key={slot.id}
                    className="flex flex-col gap-1 rounded-2xl border-2 border-[#E2C7A8] bg-[#FFF8EC] p-2 text-[10px] font-black text-[#8C6D56]"
                  >
                    <span className="flex items-center justify-between">
                      <span>{slot.label}</span>
                      {partAssets[slot.id] && <span className="text-[#047857]">✓</span>}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(event) => handlePartUpload(slot.id, event)}
                      className="w-full text-[9px] font-bold text-[#8C6D56]"
                    />
                  </label>
                ))}
              </div>

              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {EXPRESSION_SLOTS.map((slot) => (
                  <label
                    key={slot.id}
                    className="flex flex-col gap-1 rounded-2xl border-2 border-[#E2C7A8] bg-[#FFF8EC] p-2 text-[10px] font-black text-[#8C6D56]"
                  >
                    <span className="flex items-center justify-between">
                      <span>2×2 表情 · {slot.label}</span>
                      {expressionAssets[slot.id] && <span className="text-[#047857]">✓</span>}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(event) => handleExpressionUpload(slot.id, event)}
                      className="w-full text-[9px] font-bold text-[#8C6D56]"
                    />
                  </label>
                ))}
              </div>
            </SectionCard>
          </>
        )}

        {step === 3 && (
          <>
            <SectionCard title="积木技能编辑器（Trigger-Effect Block）" hint="无需写代码，用触发器与效果积木组合技能">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <label className="flex flex-col gap-1 text-[11px] font-black text-[#8C6D56]">
                  <span>技能名称</span>
                  <input value={skillName} onChange={(event) => setSkillName(event.target.value)} className={fieldClass()} />
                </label>
                <label className="flex flex-col gap-1 text-[11px] font-black text-[#8C6D56]">
                  <span>技能触发方式</span>
                  <select
                    value={skillTrigger}
                    onChange={(event) => setSkillTrigger(event.target.value as ModTriggerHook)}
                    className={fieldClass()}
                  >
                    {SKILL_TRIGGERS.map((entry) => (
                      <option key={entry.value} value={entry.value}>
                        {entry.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-[11px] font-black text-[#8C6D56]">
                  <span>触发类型 triggerType</span>
                  <select
                    value={skillTriggerType}
                    onChange={(event) => setSkillTriggerType(event.target.value as SkillTriggerType)}
                    className={fieldClass()}
                  >
                    {TRIGGER_TYPES.map((entry) => (
                      <option key={entry.value} value={entry.value}>
                        {entry.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-[11px] font-black text-[#8C6D56]">
                  <span>目标范围 target scope</span>
                  <select
                    value={skillTarget}
                    onChange={(event) => setSkillTarget(event.target.value as SkillBlockTargetScope)}
                    className={fieldClass()}
                  >
                    {TARGET_SCOPES.map((entry) => (
                      <option key={entry.value} value={entry.value}>
                        {entry.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-[11px] font-black text-[#8C6D56]">
                  <span>技力回复类型 spType</span>
                  <select
                    value={spType}
                    onChange={(event) => setSpType(event.target.value as SpRecoveryType)}
                    className={fieldClass()}
                  >
                    {SP_TYPES.map((entry) => (
                      <option key={entry.value} value={entry.value}>
                        {entry.label}
                      </option>
                    ))}
                  </select>
                </label>
                <NumberField label="最大技力 maxSp" value={maxSp} min={0} max={200} onChange={setMaxSp} />
                <NumberField label="持续时间 duration（秒）" value={duration} min={0} max={60} step={0.5} onChange={setDuration} />
                <NumberField label="充能层数 maxCharges" value={maxCharges} min={0} max={5} onChange={setMaxCharges} />
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {SKILL_EFFECT_FIELDS.map((field) => (
                  <NumberField
                    key={field.key}
                    label={field.label}
                    value={effectValues[field.key]}
                    min={field.min}
                    max={field.max}
                    step={field.step}
                    onChange={(value) =>
                      setEffectValues((prev) => ({
                        ...prev,
                        [field.key]: clampNumber(value, field.min, field.max),
                      }))
                    }
                  />
                ))}
                {(['pushForce', 'pullForce'] as const).map((key) => (
                  <label key={key} className="flex flex-col gap-1 text-[11px] font-black text-[#8C6D56]">
                    {key === 'pushForce' ? '推力' : '拉力'}
                    <select
                      value={effectValues[key]}
                      onChange={(event) => {
                        const force = Number(event.target.value);
                        setEffectValues((prev) => ({ ...prev, [key]: force }));
                      }}
                      className={fieldClass()}
                    >
                      <option value={0}>无</option>
                      {DISPLACEMENT_FORCE_LABELS.map((label, index) => (
                        <option key={label} value={index + 1}>{label}</option>
                      ))}
                    </select>
                  </label>
                ))}
                <label className="flex items-center gap-2 rounded-xl border-2 border-[#E6CDB2] bg-[#FFFDF9] px-2.5 py-2 text-[11px] font-black text-[#5C3D2E]">
                  <input
                    type="checkbox"
                    checked={stopBlocking}
                    onChange={(event) => setStopBlocking(event.target.checked)}
                    className="accent-[#E59856]"
                  />
                  技能期间停止阻挡（stopBlocking）
                </label>
              </div>
            </SectionCard>

            <SectionCard title="高阶自定义公式" hint="开启后扩展包权限提升为 advanced_hooks">
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 rounded-xl border-2 border-[#FCD34D] bg-[#FFFBEB] px-3 py-2 text-[11px] font-black text-[#B45309]">
                  <input
                    type="checkbox"
                    checked={customFormula}
                    onChange={(event) => setCustomFormula(event.target.checked)}
                    className="accent-[#D97706]"
                  />
                  高阶自定义公式
                </label>
                <span className="text-[11px] font-semibold text-[#8C6D56]">
                  可用变量：atk / def / maxHp / res / elite / level / cost
                </span>
              </div>
              <input
                value={formulaExpression}
                onChange={(event) => setFormulaExpression(event.target.value)}
                className={`${fieldClass()} mt-3 font-mono`}
              />
              <div className="mt-2 text-[11px] font-black">
                {formulaValidation.valid ? (
                  <span className="text-[#047857]">
                    公式校验通过 ✓ 引用变量：
                    {formulaValidation.referencedVars.length > 0 ? formulaValidation.referencedVars.join(', ') : '无'}
                    {!customFormula && '（当前未启用，勾选后生效）'}
                  </span>
                ) : (
                  <span className="text-[#B91C1C]">公式错误：{formulaValidation.error}</span>
                )}
              </div>
            </SectionCard>

            <SectionCard title="积木天赋编辑器（HookBus Talent Block）" hint="精英阶段解锁 + 被动属性 + HookBus 事件触发">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <label className="flex flex-col gap-1 text-[11px] font-black text-[#8C6D56]">
                  <span>天赋名称</span>
                  <input value={talentName} onChange={(event) => setTalentName(event.target.value)} className={fieldClass()} />
                </label>
                <label className="flex flex-col gap-1 text-[11px] font-black text-[#8C6D56]">
                  <span>精英解锁阶段 unlockElite</span>
                  <select
                    value={unlockElite}
                    onChange={(event) => setUnlockElite(Number(event.target.value) as 0 | 1 | 2)}
                    className={fieldClass()}
                  >
                    <option value={0}>精英 0</option>
                    <option value={1}>精英 1</option>
                    <option value={2}>精英 2</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-[11px] font-black text-[#8C6D56]">
                  <span>HookBus 事件触发</span>
                  <select
                    value={hookTrigger}
                    onChange={(event) =>
                      setHookTrigger(event.target.value as NonNullable<TalentBlockRule['hookTrigger']>)
                    }
                    className={fieldClass()}
                  >
                    {HOOK_TRIGGERS.map((entry) => (
                      <option key={entry.value} value={entry.value}>
                        {entry.label}
                      </option>
                    ))}
                  </select>
                </label>
                <NumberField label="攻击加成 atkPct（%）" value={talentAtkPct} min={0} max={200} onChange={setTalentAtkPct} />
                <NumberField label="生命加成 maxHpPct（%）" value={talentMaxHpPct} min={0} max={200} onChange={setTalentMaxHpPct} />
                <NumberField label="防御加成 defPct（%）" value={talentDefPct} min={0} max={200} onChange={setTalentDefPct} />
                <NumberField label="Hook 费用回复 hookCostGain" value={hookCostGain} min={0} max={30} onChange={setHookCostGain} />
                <NumberField
                  label="Hook 攻击加成 hookBonusAtkPct（%）"
                  value={hookBonusAtkPct}
                  min={0}
                  max={200}
                  onChange={setHookBonusAtkPct}
                />
              </div>
            </SectionCard>

            <SectionCard title="编译预览" hint="compileSkillBlockToSkillDef / compileTalentBlockToTalentDef 实时输出">
              <pre className="dessert-scroll max-h-72 overflow-auto rounded-2xl border-2 border-[#E2C7A8] bg-[#FFF8EC] p-3 text-[10px] font-semibold text-[#5C3D2E]">
                {JSON.stringify({ skill: compiledSkill, talent: compiledTalent }, null, 2)}
              </pre>
            </SectionCard>
          </>
        )}

        {step === 4 && (
          <>
            <SectionCard title="卡池投放方式" hint="选择并入常驻池，或创建专属主题 UP 池">
              <div className="grid gap-2 sm:grid-cols-2">
                <label
                  className={`flex cursor-pointer flex-col gap-1 rounded-2xl border-2 p-3 text-[11px] font-bold ${
                    entryMode === 'standard_pool'
                      ? 'border-[#D97706] bg-gradient-to-r from-[#FEF08A] to-[#FAD6A5]'
                      : 'border-[#E2C7A8] bg-[#FFF8EC]'
                  }`}
                >
                  <span className="flex items-center gap-2 font-black text-[#4A3728]">
                    <input
                      type="radio"
                      name="mod-entry-mode"
                      checked={entryMode === 'standard_pool'}
                      onChange={() => setEntryMode('standard_pool')}
                      className="accent-[#E59856]"
                    />
                    并入常驻风味池
                  </span>
                  <span className="text-[#8C6D56]">干员直接进入常驻招募池，不新增独立卡池。</span>
                </label>
                <label
                  className={`flex cursor-pointer flex-col gap-1 rounded-2xl border-2 p-3 text-[11px] font-bold ${
                    entryMode === 'custom_banner'
                      ? 'border-[#D97706] bg-gradient-to-r from-[#FEF08A] to-[#FAD6A5]'
                      : 'border-[#E2C7A8] bg-[#FFF8EC]'
                  }`}
                >
                  <span className="flex items-center gap-2 font-black text-[#4A3728]">
                    <input
                      type="radio"
                      name="mod-entry-mode"
                      checked={entryMode === 'custom_banner'}
                      onChange={() => setEntryMode('custom_banner')}
                      className="accent-[#E59856]"
                    />
                    创建专属主题 UP 池
                  </span>
                  <span className="text-[#8C6D56]">为干员创建独立主题卡池，可设置海报与抽卡费用。</span>
                </label>
              </div>

              {entryMode === 'custom_banner' && (
                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <label className="flex flex-col gap-1 text-[11px] font-black text-[#8C6D56]">
                    <span>卡池 ID</span>
                    <input value={bannerId} onChange={(event) => setBannerId(event.target.value)} className={fieldClass()} />
                  </label>
                  <label className="flex flex-col gap-1 text-[11px] font-black text-[#8C6D56]">
                    <span>卡池名称</span>
                    <input value={bannerName} onChange={(event) => setBannerName(event.target.value)} className={fieldClass()} />
                  </label>
                  <label className="flex flex-col gap-1 text-[11px] font-black text-[#8C6D56]">
                    <span>卡池副标题</span>
                    <input
                      value={bannerSubtitle}
                      onChange={(event) => setBannerSubtitle(event.target.value)}
                      className={fieldClass()}
                    />
                  </label>
                  <NumberField label="解锁券 unlockTicketCost" value={unlockTicketCost} min={0} max={10} onChange={setUnlockTicketCost} />
                  <NumberField label="单抽费用 singlePullCost" value={singlePullCost} min={1} onChange={setSinglePullCost} />
                  <NumberField label="十连费用 tenPullCost" value={tenPullCost} min={1} onChange={setTenPullCost} />
                  <label className="flex flex-col gap-1 text-[11px] font-black text-[#8C6D56] sm:col-span-2">
                    <span>卡池海报上传（可选）</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleBannerPosterUpload}
                      className="rounded-xl border-2 border-dashed border-[#E6CDB2] bg-[#FFFDF9] px-2.5 py-1.5 text-[11px] font-bold text-[#8C6D56]"
                    />
                  </label>
                  {bannerPosterUrl && (
                    <img src={bannerPosterUrl} alt="卡池海报预览" className="h-20 w-32 rounded-xl object-cover" />
                  )}
                </div>
              )}
            </SectionCard>

            <SectionCard title="扩展包校验与导出" hint="validateModPackage 实时校验，通过后方可保存进游戏">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-black">
                <span className="rounded-full bg-[#FFF8EC] px-3 py-1 text-[#9A5B25]">
                  干员 ×{draftPkg.operators.length} · 骨骼 ×{draftPkg.rigs.length} · 卡池 ×{draftPkg.banners.length} · 关卡 ×
                  {draftPkg.stages.length}
                </span>
                <span className="rounded-full bg-[#FFF8EC] px-3 py-1 text-[#9A5B25]">
                  权限：{draftPkg.manifest.permissionLevel === 'advanced_hooks' ? '高阶脚本/公式钩子' : '标准积木'}
                </span>
                <span className="rounded-full bg-[#FFF8EC] px-3 py-1 text-[#9A5B25]">
                  错误 {validationErrors.length} · 警告 {validationWarnings.length}
                </span>
              </div>

              <div className="mt-3 flex flex-col gap-1.5">
                {validation.issues.length === 0 && (
                  <p className="rounded-xl bg-[#ECFDF5] px-3 py-2 text-[11px] font-black text-[#047857]">
                    校验通过 ✓ 扩展包可以保存并启用进游戏
                  </p>
                )}
                {validation.issues.map((issue, index) => (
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
                    {issue.path && <span className="ml-1 opacity-80">({issue.path})</span>}
                  </div>
                ))}
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!validation.valid}
                  onClick={savePackage}
                  className="dessert-btn-jelly dessert-btn-shine flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-[#D97706] bg-gradient-to-r from-[#FEF08A] to-[#FAD6A5] px-3.5 py-1.5 text-xs font-black text-[#5C3D2E] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Save className="h-3.5 w-3.5" /> 保存并启用进游戏
                </button>
                <button
                  type="button"
                  onClick={exportZip}
                  className="dessert-chip-pill flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-[#E59856] bg-[#FFF8EC] px-3.5 py-1.5 text-xs font-black text-[#5C3D2E]"
                >
                  <Download className="h-3.5 w-3.5" /> 导出 .zip 扩展包
                </button>
                <button
                  type="button"
                  onClick={exportJson}
                  className="dessert-chip-pill flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-[#E59856] bg-[#FFF8EC] px-3.5 py-1.5 text-xs font-black text-[#5C3D2E]"
                >
                  <Download className="h-3.5 w-3.5" /> 导出 JSON 包
                </button>
              </div>
            </SectionCard>
          </>
        )}

        <div className="flex items-center justify-between pb-2">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => {
              soundManager.playUiClick();
              setStep((prev) => (prev > 1 ? ((prev - 1) as WizardStep) : prev));
            }}
            className="dessert-chip-pill cursor-pointer rounded-2xl border-2 border-[#E2C7A8] bg-[#FFF8EC] px-3.5 py-1.5 text-xs font-black text-[#5C3D2E] disabled:cursor-not-allowed disabled:opacity-45"
          >
            上一步
          </button>
          <button
            type="button"
            disabled={step === 4}
            onClick={() => {
              soundManager.playUiClick();
              setStep((prev) => (prev < 4 ? ((prev + 1) as WizardStep) : prev));
            }}
            className="dessert-btn-jelly cursor-pointer rounded-2xl border-2 border-[#D97706] bg-[#FDEBD2] px-3.5 py-1.5 text-xs font-black text-[#5C3D2E] disabled:cursor-not-allowed disabled:opacity-45"
          >
            下一步
          </button>
        </div>
      </div>
    </div>
  );
}
