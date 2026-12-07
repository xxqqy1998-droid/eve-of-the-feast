export type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

export interface GridPos {
  x: number;
  y: number;
}

/** Relative offset when facing RIGHT (dx = forward, dy = down) */
export interface OffsetPos {
  dx: number;
  dy: number;
}

export type OperatorRole =
  | 'vanguard'
  | 'medic'
  | 'sniper'
  | 'guard'
  | 'defender'
  | 'caster'
  | 'supporter'
  | 'specialist';

export type BaseClassId = OperatorRole | (string & {});

export type ArchetypeId = string;

export type EliteTier = 0 | 1 | 2;
/** Per-elite attack/heal range offsets (right-facing). Missing higher tiers fall back to the nearest lower defined tier. */
export type EliteRangeMap = Partial<Record<EliteTier, OffsetPos[]>>;

export interface BaseClassDef {
  id: BaseClassId;
  name: string;
  englishName: string;
  description: string;
  defaultDeployType: DeployTerrain;
  accentColor: string;
}

export interface ArchetypeDef {
  id: ArchetypeId;
  baseClassId: BaseClassId;
  name: string;
  description: string;
  traitDescription: string;
  deployType: DeployTerrain;
  defaultBlockCount: number;
  defaultMaxTargets?: number;
  defaultRange: OffsetPos[];
  defaultRangeByElite?: EliteRangeMap;
  defaultDamageType: DamageType;
  defaultCanTargetAir: boolean;
  defaultTargetPriority?: OperatorTargetPriority;
  defaultTauntLevel?: number;
  defaultAttackInterval: number;
  defaultRedeployTime?: number;
}

export type MaterialRank = 1 | 2 | 3 | 4;

export type MaterialCategory =
  | 'exp'
  | 'currency'
  | 'skill'
  | 'elite'
  | 'module'
  | 'gift'
  | 'monster_drop';

export type MonsterDropFamily = 'sugar' | 'caramel' | 'tinplate' | 'spice' | 'frost' | 'boss';
export type MonsterDropTier = 'base' | 'refined' | 'boss';

export interface MaterialDef {
  id: string;
  name: string;
  rank: MaterialRank;
  category: MaterialCategory;
  description: string;
  accentColor: string;
  iconUrl?: string;
  dropFamily?: MonsterDropFamily;
  dropTier?: MonsterDropTier;
  sourceHint?: string;
}

export interface EnemyDropSpec {
  materialId: string;
  /** Independent per-kill Bernoulli drop chance in [0..1] */
  chance: number;
  /** Quantity awarded on each successful per-kill roll (default 1) */
  quantity?: number;
}

export interface GrowthCostSpec {
  /** Generic currency (`progressionTokens`) required by the upgrade */
  tokens?: number;
  /** Required inventory materials keyed by MaterialDef.id */
  materials: Record<string, number>;
}

export interface OperatorGrowthState {
  level: number;
  elite: 0 | 1 | 2;
  potential: number;
  trust: number;
  /** Per-skill level (1..7, default 1) */
  skillLevels: number[];
  /** Per-skill mastery tier (0..3) */
  masteries: number[];
  /** Equipped module tier (0..3) */
  moduleLevel: number;
  /** Currently equipped operator module branch (undefined = default first branch) */
  moduleId?: string;
  /** Indices of equipped skills for deployment (up to 1 at E0/E1, 2 at E2) */
  equippedSkillIndices: number[];
  activeSkinId?: string;
}

export interface OperatorGrowthSpec {
  hpPerLevel: number;
  atkPerLevel: number;
  defPerLevel: number;
  resPerElite?: number;
  costByElite?: [number, number, number];
  maxLevelByElite?: [number, number, number];
}

export type DeployTerrain = 'ground' | 'high' | 'all';

export type DamageType = 'physical' | 'arts' | 'true' | 'heal';

export type DisplacementKind = 'push' | 'pull';

export interface DisplacementSpec {
  kind: DisplacementKind;
  /** Push/pull tier (1–5) compared against enemy effective weight. */
  force: number;
}

export type SpRecoveryType = 'auto' | 'attack' | 'hit';

export type SkillTriggerType = 'manual' | 'auto' | 'passive';

export type OperatorTargetPriority =
  | 'default'
  | 'air'
  | 'lowestDef'
  | 'highestWeight'
  | 'unblocked';

/** Extensible elemental injury families. Future elements plug into ELEMENTAL_INJURY_DEFS. */
export type ElementalInjuryType = 'frost';

export interface ElementalBuildupSpec {
  type: ElementalInjuryType;
  /** Accumulation points applied toward the target's burst threshold (e.g. 350, 500, 1000). */
  amount: number;
  /** Optional override for the burst status duration in seconds. */
  burstDuration?: number;
  /** Optional override for frost freeze physicalFragile bonus (defaults to 0.25). */
  burstPhysicalFragile?: number;
  /** Optional override for delay in seconds before natural buildup decay begins. */
  decayDelay?: number;
}

export interface ElementalToleranceConfig {
  /** Base threshold required to trigger elemental burst (defaults: 1000 regular / 2000 boss). */
  threshold?: number;
  thresholdByType?: Partial<Record<ElementalInjuryType, number>>;
  /** Fractional incoming buildup resistance [0..1] (0.5 = 50% less buildup taken). */
  resistance?: number;
  resistanceByType?: Partial<Record<ElementalInjuryType, number>>;
  /** Element families this unit cannot accumulate or burst from. */
  immuneTypes?: ElementalInjuryType[];
}

export interface BuffEffect {
  /** Multiplier on movement speed (e.g. 0.55 = 45% slow) */
  moveSpeedMultiplier?: number;
  /** Stun disables movement, attacks, skill activation, and blocking */
  stun?: boolean;
  /** Disables voluntary movement, attacks, and skill activation while allowing blocking and displacement */
  freeze?: {
    /** Physical vulnerability removed together with freeze if resisted */
    physicalFragile?: number;
  };
  /** Bind disables movement while still allowing attacks and blocking */
  bind?: boolean;
  /** Sleep disables movement, attacks, and blocking, making the target untargetable and invulnerable */
  sleep?: boolean;
  /** Levitate lifts a unit into the air, disabling movement/attack/ground-block and marking it airborne */
  levitate?: boolean;
  /** Camouflage makes deployed operator immune to enemy ranged lock-on (splash still hits) */
  camouflage?: boolean;
  /** Untargetable units cannot be acquired as primary target */
  untargetable?: boolean;
  /** Invulnerable operators cannot be targeted or damaged by enemy attacks */
  invulnerable?: boolean;
  /** Grants stealth reveal across attack range while active */
  reveal?: boolean;
  /** Additive taunt level shift fed into StatPipeline */
  tauntLevelFlat?: number;
  atkMultiplier?: number;
  defMultiplier?: number;
  aspdBonus?: number;
  /** Optional flat or percentage stat bonuses forwarded to StatPipeline */
  atkFlat?: number;
  atkPct?: number;
  defFlat?: number;
  defPct?: number;
  resFlat?: number;
  maxHpFlat?: number;
  blockCountBonus?: number;
  /** Damage over time per second (applied every 0.5s) */
  dotPerSec?: number;
  /** Damage type used when applying dotPerSec (defaults to 'arts') */
  dotDamageType?: Exclude<DamageType, 'heal'>;
  /** Heal over time per second (applied every 0.5s) */
  hotPerSec?: number;
  /** Percentage of unit max HP healed per second (applied every 0.5s, e.g. 0.03 = 3% max HP/s) */
  hotPctPerSec?: number;
  /** Fragile bonus multiplier (0.25 = target takes +25% damage from physical, arts, and true attacks) */
  fragile?: number;
  /** Physical-only fragile bonus independent of freeze */
  physicalFragile?: number;
  /** Arts-only fragile bonus multiplier (0.10 = target takes +10% arts damage) */
  artsFragile?: number;
  /** Incoming damage multipliers. 0.65 reduces matching damage by 35%. */
  dotDamageTakenMultiplier?: number;
  artsDamageTakenMultiplier?: number;
  /** Independent white shield capacity granted while buff is active */
  shieldAmount?: number;
  /** Flat DEF ignored by attacker [0..inf) */
  defPenFlat?: number;
  /** Percentage DEF ignored by attacker [0..1] */
  defPenPct?: number;
  /** Flat RES ignored by attacker [0..inf) */
  resPenFlat?: number;
  /** Percentage RES ignored by attacker [0..1] */
  resPenPct?: number;
  /** Physical dodge rate [0..1] */
  physicalDodge?: number;
  /** Arts dodge rate [0..1] */
  artsDodge?: number;
  /** Dynamic weight offset (e.g. -1 makes heavy enemies lighter to push/pull) */
  weightFlat?: number;
  /** Instant elemental buildup applied on buff delivery when duration is finite */
  elementalBuildup?: ElementalBuildupSpec;
}

export interface BuffDef {
  id: string;
  label: string;
  duration: number;
  color: string;
  effects: BuffEffect;
  /** Optional display category for a damage-over-time effect. */
  dotVisual?: 'burn' | 'poison';
  /** Marks an intermediate elemental debuff managed by the elemental injury gauge pipeline. */
  elementalType?: ElementalInjuryType;
  /** The actual current and maximum stacks, for battlefield indicators. */
  stacks?: Readonly<{ count: number; max: number }>;
}

export interface SkillEffects {
  /** Instant DP gain upon activation */
  instantCostGain?: number;
  /** Whole deployment points are earned over the active skill's simulated time. */
  costPerSec?: number;
  /** Attack multiplier while active (e.g., 1.25 = +25% ATK) */
  atkMultiplier?: number;
  /** Defense multiplier while active */
  defMultiplier?: number;
  /** Attack speed bonus percentage while active (e.g., 80 = +80 ASPD) */
  aspdBonus?: number;
  /** Max simultaneous targets while active (e.g., medic healing 2 allies) */
  maxTargets?: number;
  /** Block adjustment for the exact duration of the skill. */
  blockCountBonus?: number;
  /** In-range status while active. The aura lifetime supersedes BuffDef.duration. */
  allyAura?: BuffDef;
  enemyAura?: BuffDef;
  /** Splash damage radius in tiles */
  aoeSplashRadius?: number;
  /** Buff applied to targets hit while skill is active */
  onHitBuff?: BuffDef;
  /** Buff applied to self upon activation */
  selfBuff?: BuffDef;
  /** Buff applied once to targets in skill range upon activation (does not trigger on subsequent attacks) */
  activationBuff?: BuffDef;
  /** Override damage type while active (e.g. 'true') */
  damageTypeOverride?: Exclude<DamageType, 'heal'>;
  /** Flat white shield granted on skill activation */
  instantShield?: number;
  /** Flat DEF ignored by skill attacks */
  defPenFlat?: number;
  /** Percentage DEF ignored by skill attacks [0..1] */
  defPenPct?: number;
  /** Flat RES ignored by skill attacks */
  resPenFlat?: number;
  /** Percentage RES ignored by skill attacks [0..1] */
  resPenPct?: number;
  /** Temporary physical dodge rate while active [0..1] */
  physicalDodge?: number;
  /** Temporary arts dodge rate while active [0..1] */
  artsDodge?: number;
  /** Instant push/pull pulse across the skill's range on activation */
  activationDisplacement?: DisplacementSpec;
  /** Push/pull applied to targets hit while skill is active */
  onHitDisplacement?: DisplacementSpec;
  /** Multiplier applied to newly applied/refreshed talent DoT while skill is active */
  dotMultiplier?: number;
  /** Optional tag matching the operator DoT buff affected by dotMultiplier */
  dotMultiplierTag?: string;
  /** Elemental buildup applied to targets hit while skill is active */
  onHitElemental?: ElementalBuildupSpec;
  /** Optional bonus damage & extra elemental buildup when target already has an active elemental status/gauge */
  bonusVsElemental?: {
    element: ElementalInjuryType;
    atkMultiplierBonus?: number;
    extraElementalAmount?: number;
  };
}

export interface SkillInitSpScaling {
  /** Init SP bonus per skill rank above Lv.1 (floored). */
  perRank?: number;
  /** Init SP bonus per mastery tier M1-M3 (floored). */
  perMastery?: number;
}

export interface SkillDisplacementForceStep {
  /** Minimum skill rank (1-7) required for this bonus (defaults to 1). */
  minRank?: number;
  /** Minimum mastery tier (0-3) required for this bonus (defaults to 0). */
  minMastery?: number;
  /** Additive displacement force tier delta (e.g. +1 from 小力 to 中力). */
  bonus: number;
}

export interface SkillDef {
  id: string;
  name: string;
  description: string;
  accentColor: string;
  /** Lazy-load identifier or URL for 1:1 square skill icon */
  iconId?: string;
  iconUrl?: string;
  spType: SpRecoveryType;
  triggerType: SkillTriggerType;
  initSp: number;
  maxSp: number;
  /** Optional init SP growth per skill rank and mastery tier, clamped to [0, scaledMaxSp]. */
  initSpScaling?: SkillInitSpScaling;
  /** Optional displacement force tier steps unlocked by rank/mastery (capped at tier 4 before modules). */
  displacementForceScaling?: readonly SkillDisplacementForceStep[];
  /** Facing-right offsets for this skill. 'self' hides the range overlay. Otherwise defaults to normal reach. */
  range?: readonly OffsetPos[] | 'self';
  /** Optional aura-only facing-right offsets. Defaults to the skill range or the surrounding eight tiles. */
  auraRange?: readonly OffsetPos[];
  /** An automatic, duration-zero skill that enhances a normal attack instead of firing independently. */
  enhanceNextAttack?: true;
  /** Max stored activation charges for auto-trigger skills (defaults to 1). */
  maxCharges?: number;
  /** Optional explicit override determining whether auto-trigger waits for a valid target in range. */
  requiresTarget?: boolean;
  /** Duration in seconds; 0 means instant trigger */
  duration: number;
  /** Marks a toggle/permanent skill that stays active until retreat or battle end */
  isPermanent?: boolean;
  /** Immediately resets basic attack windup/cooldown upon skill activation (Module A §1) */
  resetAttackCooldown?: boolean;
  effects: SkillEffects;
}

export type PortraitStageKey = 'e1' | 'e2';

export interface OperatorSkinDef {
  id: string;
  name: string;
  /** Lazy-load portrait ID or direct URL for this skin */
  portraitId?: string;
  portraitUrl?: string;
  /** Optional rig skin override ID */
  rigId?: string;
}

export type VoiceLanguage = 'zh' | 'ja';

export interface VoiceLineDef {
  text: string;
  textJa?: string;
  /** Optional audio file URL; when omitted, slot stays reserved silently */
  audioUrl?: string;
  /** Optional bilingual audio URL map (zh / ja) */
  audioUrls?: Partial<Record<VoiceLanguage, string>>;
}

export interface CharacterVisualDef {
  /** Sweet-style theme colors for placeholder vector chibi & UI */
  primaryColor: string;
  secondaryColor: string;
  outlineColor: string;
  cheekColor: string;
  motif:
    | 'croissant'
    | 'strawberry'
    | 'macaron'
    | 'pudding'
    | 'blueberry'
    | 'mint'
    | 'sera'
    | 'cayenne'
    | 'gingerbread'
    | 'truffle'
    | 'marshmallow'
    | 'knight'
    | 'boss'
    | 'can_biscuit'
    | 'can_sardine'
    | 'can_hotpot'
    | 'can_surstromming'
    | 'boss_ringpull'
    | 'boss_canele'
    | 'custom'
    | (string & {});
  /** Lightweight square avatar thumbnail (<=128x128) including hair/headgear */
  avatarUrl?: string;
  /** Lazy-load identifier for default/E1 standing portrait */
  portraitId?: string;
  /** Optional E2 promotion standing portrait identifier */
  portraitE2Id?: string;
  /** Optional expression-specific half-body portrait IDs for AVG theater closeups */
  expressionPortraitIds?: Partial<Record<TheaterSpeakerExpression, string>>;
  /** Optional alternative skins */
  skins?: OperatorSkinDef[];
  /** Lazy-load identifier for 2D skeletal rig bundle (resolved via AssetLifecycleManager) */
  rigId?: string;
  /** Reserved for future external URL override */
  portraitUrl?: string;
  /** Optional expression-specific portrait URLs for AVG theater closeups */
  expressionPortraitUrls?: Partial<Record<TheaterSpeakerExpression, string>>;
  spriteUrl?: string;
}

export type VoiceLineSlot =
  | 'deploy'
  | 'select'
  | 'skill1'
  | 'skill2'
  | 'skill3'
  | 'victory'
  | 'homeTap'
  | 'homeTap2'
  | 'homeTap3';

export type OperatorRarity = 1 | 2 | 3;

export interface TalentEffects {
  maxHpPct?: number;
  atkPct?: number;
  defPct?: number;
  resFlat?: number;
  aspdBonus?: number;
  blockCountFlat?: number;
  costFlat?: number;
  redeployTimePct?: number;
  retreatRefundRateFlat?: number;
  defPenPct?: number;
  resPenFlat?: number;
}

export type TalentMechanicKind =
  | 'croissant-guard-cost'
  | 'strawberry-low-hp-shield'
  | 'macaron-focus-stacks'
  | 'pudding-hit-shell'
  | 'blueberry-splash-pen'
  | 'mint-control-aura'
  | 'sera-terrain-collision'
  | 'sera-ledger-retreat'
  | 'cayenne-melee-burn'
  | 'cayenne-heat-stacks'
  | 'attack-dot'
  | 'attack-dot-followup'
  | 'kill-cost'
  | 'hit-defense-stack'
  | 'retaliate-on-hit'
  | 'heal-apply-buff';

export interface TalentMechanicSpec {
  kind: TalentMechanicKind;
  blockDefPct?: number;
  blockAspdBonus?: number;
  blockCostGain?: number;
  blockCostMaxPerDeploy?: number;
  healThresholdPct?: number;
  healBonusPct?: number;
  healShieldRatio?: number;
  healShieldDuration?: number;
  aspdPerStack?: number;
  maxStacks?: number;
  airStackGain?: number;
  minRetainedStacks?: number;
  hitsPerTrigger?: number;
  spGainPerTrigger?: number;
  defPctPerStack?: number;
  resFlatPerStack?: number;
  stackDuration?: number;
  minTargets?: number;
  extraResPenFlat?: number;
  artsFragile?: number;
  artsFragileDuration?: number;
  triggerOnSlowOrBind?: boolean;
  selfAspdBonus?: number;
  auraFragile?: number;
  highTileAtkPct?: number;
  groundTileDefPct?: number;
  collisionAtkRatio?: number;
  collisionSpGain?: number;
  collisionSpCooldown?: number;
  maxLedgerStacks?: number;
  costRefundPerStack?: number;
  redeployPctPerStack?: number;
  burnAtkRatio?: number;
  burnDuration?: number;
  meleeBurnMultiplier?: number;
  burnTrueDamage?: boolean;
  meleeDefPenPct?: number;
  meleeResPenFlat?: number;
  initHeatStacks?: number;
  atkPctPerStack?: number;
  decayDelay?: number;
  decayInterval?: number;
  whiteHotThreshold?: number;
  dotAtkRatio?: number;
  attackDot?: { tag: string; buff: BuffDef };
  requiredAttackDotId?: string;
  dotTargetDamageBonus?: number;
  dotExtraTick?: boolean;
  dotSpGain?: number;
  dotSpCooldown?: number;
  killCostGain?: number;
  /** Optional defensive stack status applied when an enemy attack lands. */
  hitStackBuff?: BuffDef;
  /** Enemy status on a successful incoming attack, including attacks absorbed by shields. */
  retaliationBuff?: BuffDef;
  retaliationRequiresBlock?: boolean;
  retaliationRequiresShieldOrSkill?: boolean;
  /** Ally status applied after a successful heal. */
  onHealBuff?: BuffDef;
  /** Optional elemental buildup applied on basic attacks when this talent is unlocked. */
  onHitElemental?: ElementalBuildupSpec;
}

export interface TalentDef {
  id: string;
  name: string;
  description: string;
  unlockElite: 0 | 1 | 2;
  effects?: TalentEffects;
  mechanic?: TalentMechanicSpec;
}

export interface OperatorDef {
  id: string;
  name: string;
  codename: string;
  title: string;
  role: OperatorRole;
  /** Optional Stage 16 archetype template ID */
  archetypeId?: ArchetypeId;
  /** Operator rarity tier (1=Basic, 2=Core, 3=Elite; defaults to 2) */
  rarity?: OperatorRarity;
  /** Max promotion tier (1 for 1-star, 2 for 2/3-star; defaults to 2) */
  eliteMax?: 1 | 2;
  /** Optional level/elite scaling curve for Stage 17 progression */
  growth?: OperatorGrowthSpec;
  /** Operator passive talents unlocked by elite tier */
  talents?: TalentDef[];
  deployType: DeployTerrain;
  cost: number;
  redeployTime: number;
  blockCount: number;
  /** Base simultaneous targets, overriding the archetype default. */
  maxTargets?: number;
  maxHp: number;
  atk: number;
  def: number;
  res: number;
  attackInterval: number;
  /** Base attack windup duration in seconds at 100 ASPD (Module A §1) */
  attackWindup?: number;
  /** Projectile speed in tiles/sec for ranged/heal operators (Module A §1) */
  projectileSpeed?: number;
  damageType: DamageType;
  canTargetAir: boolean;
  prioritizeAir?: boolean;
  /** Configurable operator target selection preference (Module A §3) */
  targetPriority?: OperatorTargetPriority;
  /** Base taunt level (0 default, +1 defenders, -1 low-aggro units) */
  tauntLevel?: number;
  /** Passively reveals isStealth enemies within this operator's attack tiles */
  revealsStealth?: boolean;
  /** Optional base splash radius for AOE casters/snipers */
  splashRadius?: number;
  /** Optional base buff applied on every hit */
  onHitBuff?: BuffDef;
  /** Optional base elemental buildup applied on every hit */
  onHitElemental?: ElementalBuildupSpec;
  /** Optional base push/pull applied on every basic attack */
  onHitDisplacement?: DisplacementSpec;
  /** Optional elemental injury threshold / resistance / immunity tuning */
  elementalTolerance?: ElementalToleranceConfig;
  /** Initial permanent white shield on deployment */
  initialShield?: number;
  /** Passive armor / RES penetration */
  defPenFlat?: number;
  defPenPct?: number;
  resPenFlat?: number;
  resPenPct?: number;
  /** Passive physical / arts dodge [0..1] */
  physicalDodge?: number;
  artsDodge?: number;
  /** Crowd-control immunity flags */
  immuneStun?: boolean;
  immuneFreeze?: boolean;
  immuneBind?: boolean;
  immuneSleep?: boolean;
  immuneSlow?: boolean;
  immuneLevitate?: boolean;
  range: OffsetPos[];
  rangeByElite?: EliteRangeMap;
  /** Multi-skill slot architecture: supports 1..N equipped skills natively */
  skills: SkillDef[];
  /** Reserved VO slots for deploy / select / skills / victory / homeTap (Module F) */
  voiceLines?: Partial<Record<VoiceLineSlot, VoiceLineDef>>;
  visual: CharacterVisualDef;
  /** Optional source tag ('builtin' | modId) for registry conflict & cleanup tracking */
  source?: string;
}

/** 敌方主动技能类型：轰炸 / 自我强化（含护盾回充）。 */
export type EnemyActiveSkillKind = 'barrage' | 'selfBuff';

/** 轰炸：在目标附近（或以自身为圆心）落下多个爆炸点，每个点独立结算伤害与附加效果。 */
export interface EnemyBarrageSpec {
  /** 单次轰炸的落点数量 */
  count: number;
  /** 单点基础伤害 = 敌人攻击力 × ratio */
  damageRatio: number;
  /** 单点爆炸半径（格） */
  radius: number;
  /** 落点散布半径（格）：以自身为圆心时是冲击环半径，以目标为锚点时是散布范围 */
  scatter: number;
  /** 以自身为圆心撒点（霜环类 AOE）；为 false 时围绕索敌目标撒点 */
  selfCentered?: boolean;
  /** 施放所需的最大索敌距离（格）；圈内没有干员时不会施放 */
  castRange: number;
  /** 是否可以命中高台干员（默认 true） */
  canHitHighGround?: boolean;
  /** 每个落点对命中干员施加的效果（眩晕等） */
  onHitBuff?: BuffDef;
  /** 每个落点对命中干员施加的元素累积（例如寒冷） */
  onHitElemental?: ElementalBuildupSpec;
}

/** 自我强化：给自身套增益，可选同时回充护盾。 */
export interface EnemySelfBuffSpec {
  /** 施加给自身的增益（攻速、闪避、防御等） */
  buff?: BuffDef;
  /** 护盾回充量与上限 */
  shield?: { amount: number; cap: number };
}

export interface EnemyActiveSkill {
  id: string;
  name: string;
  /** 图鉴里展示的一句话说明（机制 + 应对方向） */
  description: string;
  kind: EnemyActiveSkillKind;
  /** 两次施放的间隔（秒） */
  cooldown: number;
  /** 出场后第一次施放的延迟（秒）；省略表示只靠血线触发，没有固定节奏 */
  firstCastDelay?: number;
  /** 前摇/预警时长（秒），期间敌人停下并画出预警圈 */
  windup: number;
  /** 生命比例触发：血量跌破这些比例时立刻追加一次施放（阶段切换） */
  hpTriggers?: number[];
  /** 技能配色（预警圈、飘字） */
  color: string;
  barrage?: EnemyBarrageSpec;
  selfBuff?: EnemySelfBuffSpec;
  /** Post-cast forward rush window during which ranged stops are skipped to break past stunned blockers. */
  postCastRush?: {
    duration: number;
    speedMultiplier?: number;
  };
}

/** 常驻光环：不需要施放，只要该敌人在场就一直生效。 */
export interface EnemyAuraSpec {
  radius: number;
  color: string;
  /** 圈内干员持续承受的减益 */
  debuff: BuffDef;
  /**
   * 光环由护盾维持：只有该敌人身上还有护盾时才生效。
   * 护盾被打穿 → 光环立即崩解（减益在 debuff.duration 内自然消失），
   * 这是「打穿护盾 = 抢回输出窗口」的机制来源，也是玩家可读的正反馈。
   */
  requiresShield?: boolean;
  /** 光环崩解时是否再追加一次「崩解」表现事件（默认跟随 requiresShield） */
  collapseCue?: boolean;
}

export interface EnemyDef {
  id: string;
  name: string;
  description: string;
  isFlying: boolean;
  maxHp: number;
  atk: number;
  def: number;
  res: number;
  moveSpeed: number; // tiles per second
  attackInterval: number;
  /** Base attack windup duration in seconds at 100 ASPD */
  attackWindup?: number;
  attackRange: number; // 0 = melee (only attacks blocker), >0 = ranged radius in tiles
  /** Projectile flight speed in tiles/sec when attackRange > 0 */
  projectileSpeed?: number;
  damageType: 'physical' | 'arts' | 'true';
  canAttackHighGround: boolean;
  lifePointCost: number;
  /** Optional named battle track for stages that feature this enemy. */
  exclusiveBgm?: string;
  /** Block slots consumed while blocked (default 1) */
  blockConsume?: number;
  /** Physical circular collision radius in tiles for attack-tile overlap (defaults to 0.22 / 0.28 for bosses) */
  hitboxRadius?: number;
  /** Ground unit that cannot be blocked by operators */
  unblockable?: boolean;
  /**
   * 重新被阻挡的判定半径（格），默认 0.45。
   * 用于「眩晕会打断阻挡」类首领：把半径放大到 0.8~0.9 之后，
   * 被打断的阻挡能在敌人走出该范围前重新接回，避免永久漏怪。
   */
  blockRecoverRadius?: number;
  /** Initial permanent white shield upon spawning */
  initialShield?: number;
  /** Armor / RES penetration & dodge [0..1] */
  defPenFlat?: number;
  defPenPct?: number;
  resPenFlat?: number;
  resPenPct?: number;
  physicalDodge?: number;
  artsDodge?: number;
  /** Crowd-control immunity flags */
  immuneStun?: boolean;
  immuneFreeze?: boolean;
  immuneBind?: boolean;
  immuneSleep?: boolean;
  immuneSlow?: boolean;
  immuneLevitate?: boolean;
  /** Optional physical weight (0..7) & taunt level (Module A) */
  /** Enemy weight tier (1–4, defaults to 1). */
  weight?: number;
  tauntLevel?: number;
  /** Stealth enemies cannot be locked onto unless blocked or inside a reveal zone */
  isStealth?: boolean;
  /** Enemies with this flag ignore blockers and prioritize high-ground targets when ranged */
  ignoreBlockRangedTarget?: boolean;
  untargetable?: boolean;
  /** Optional buff applied to attacked operators (e.g. stun) */
  onHitBuff?: BuffDef;
  /** Optional elemental buildup applied to attacked operators */
  onHitElemental?: ElementalBuildupSpec;
  /** Optional elemental injury threshold / resistance / immunity tuning */
  elementalTolerance?: ElementalToleranceConfig;
  /** 敌方主动技能（1..N 个，各自独立冷却） */
  activeSkills?: EnemyActiveSkill[];
  /** 常驻光环（例如低温保鲜域），在场即生效 */
  aura?: EnemyAuraSpec;
  /**
   * Optional periodic boss mechanic (Chapter 2): the unit cycles into an armored
   * "overpressure domain" that scalds nearby operators, and can be forcibly
   * vented by a `geothermal_valve` device, which strips the domain and applies
   * the overheat debuff instead.
   */
  phaseMechanic?: PressureDomainMechanic;
  /** Optional per-kill monster drop table (V0.9 M3 RPG drops) */
  drops?: EnemyDropSpec[];
  visual: CharacterVisualDef;
}

export interface PressureDomainMechanic {
  type: 'pressure_domain';
  /** Seconds the domain stays open once triggered. */
  duration: number;
  /** Seconds between two domain openings. */
  interval: number;
  /** Buff applied to the unit itself while the domain is open. */
  selfBuff: BuffDef;
  /** Radius in tiles of the scalding aura emitted while open. */
  auraRadius: number;
  /** True damage per second dealt to operators standing inside the aura. */
  auraDotPerSec: number;
  /** Buff applied instead when a relief valve forcibly breaks the domain. */
  overheatBuff: BuffDef;
}

export type TileType =
  | 'ground'
  | 'high'
  | 'wall'
  | 'spawn'
  | 'goal'
  | 'pit'
  | 'no_deploy_ground';

export interface SpawnWaveItem {
  id: string;
  enemyId: string;
  routeId: string;
  startTime: number; // seconds from wave/stage start
  count: number;
  interval: number; // seconds between spawns
  waypointWaitSec?: Record<number, number>;
}

export interface EnemyRoute {
  id: string;
  label: string;
  isAirRoute: boolean;
  waypoints: GridPos[];
  /** Optional ordered checkpoints expanded dynamically via A* around crates/obstacles */
  checkpoints?: GridPos[];
}

export type TerrainTraitType =
  | 'atk_icing'
  | 'heal_cream'
  | 'burn_caramel'
  | 'haste_belt'
  | 'aa_rune'
  | 'taunt_up'
  | 'taunt_down'
  /** Chapter 2: boiling oil ground that scathes BOTH enemies and operators standing on it. */
  | 'boiling_oil';

export interface TerrainTraitPlacement {
  x: number;
  y: number;
  trait: TerrainTraitType;
}

export type BattlefieldDeviceType =
  | 'preset_crate'
  | 'candy_bomb'
  | 'gramophone'
  | 'supply_station'
  /** Chapter 2: vent cold steam, damaging and breaking enemy overpressure states. */
  | 'geothermal_valve';

export interface BattlefieldDeviceDef {
  id: string;
  type: BattlefieldDeviceType;
  name: string;
  description: string;
  gridX: number;
  gridY: number;
  triggerCost?: number;
  radius?: number;
  power?: number;
  cooldown?: number;
}

export type StageKind = 'sandbox' | 'main' | 'challenge' | 'trial' | 'side-story' | 'endless' | 'custom';

export interface StageDropItem {
  materialId: string;
  /** Probability in [0..1] */
  chance: number;
  minCount: number;
  maxCount: number;
}

export interface StageFirstClearReward {
  tokens: number;
  unlockTickets?: number;
  unlocksOperatorId?: string;
  materials?: Record<string, number>;
}

export interface StageRepeatReward {
  tokens: number;
  drops: StageDropItem[];
}

export interface StageChallengeModifier {
  title: string;
  description: string;
  enemyHpMultiplier?: number;
  enemyAtkMultiplier?: number;
  enemyDefMultiplier?: number;
  enemyMoveSpeedMultiplier?: number;
  /** 敌方主动技能冷却倍率（0.75 = 施放节奏加快 25%） */
  enemySkillCooldownMultiplier?: number;
  costRegenMultiplier?: number;
  deploymentLimitOverride?: number;
  banRoles?: OperatorRole[];
  extraSpawns?: SpawnWaveItem[];
}

export type AnnihilationResourceFocus = 'currency' | 'exp' | 'skill' | 'module';

export interface AnnihilationWaveEscalation {
  hpPctPerWave: number;
  atkPctPerWave: number;
  defPctPerWave: number;
  moveSpeedPctPerWave?: number;
  maxScale?: number;
}

export interface AnnihilationWaveEntry {
  enemyId: string;
  routeId: string;
  delaySec: number;
  count: number;
  interval: number;
}

export interface AnnihilationWaveTemplate {
  waveLabel: string;
  entries: AnnihilationWaveEntry[];
  /** Injects an optional boss/elite enemy every N waves */
  bossEveryNWaves?: number;
  bossEnemyId?: string;
  bossRouteId?: string;
}

export interface AnnihilationRewardTier {
  minKills: number;
  label: string;
  tokens: number;
  materials?: Record<string, number>;
}

export interface AnnihilationStageRule {
  difficultyTier: 1 | 2 | 3;
  difficultyLabel: string;
  resourceFocus: AnnihilationResourceFocus[];
  mode: 'multi_wave' | 'endless';
  /** Preset extreme wave target for multi_wave mode */
  maxWaves?: number;
  wavePrepIntervalSec: number;
  escalation: AnnihilationWaveEscalation;
  waveTemplates: AnnihilationWaveTemplate[];
  killRewardTiers: AnnihilationRewardTier[];
  killCap?: number;
}

export interface AnnihilationStageRecord {
  bestKills: number;
  bestWave: number;
  runs: number;
  clears: number;
}

export interface StageDef {
  id: string;
  code: string;
  name: string;
  subtitle: string;
  description: string;
  /** Optional campaign chapter index (0 = sandbox/special, 1+ = story chapter) */
  chapter?: number;
  /** Stage category used by stage select, rewards, and theater hooks */
  stageKind?: StageKind;
  recommendedLevel?: string;
  isBossStage?: boolean;
  /** Optional named battle track that takes priority over enemy themes. */
  bgmTrack?: string;
  /** Marks a pure AVG theater node without tactical combat encounters. */
  isStoryOnly?: boolean;
  /** Explicit AVG theater script ID used for pure story-only stage nodes. */
  storyScriptId?: string;
  /** Theater script IDs triggered before/after entering or clearing this stage */
  beforeScriptId?: string;
  afterScriptId?: string;
  /** Operator featured in an unlimited-squad personal trial stage */
  trialOperatorId?: string;
  /** Parent side-story collection id when stageKind === 'side-story' */
  sideStoryId?: string;
  firstClearRewards?: StageFirstClearReward;
  repeatRewards?: StageRepeatReward;
  /** Optional Challenge Mode affix overlay applied when playing challenge difficulty */
  challengeRule?: StageChallengeModifier;
  /** Optional multi-wave / endless annihilation farming configuration (Module C-2) */
  annihilationRule?: AnnihilationStageRule;
  /** Optional source tag ('builtin' | 'custom' | modId) */
  source?: string;
  cols: number;
  rows: number;
  initialCost: number;
  maxCost: number;
  /** Optional special stage rate. Normal battles regenerate 1 DP per second. */
  costRegenPerSec?: number;
  initialLife: number;
  /** Optional max simultaneous deployed units counting toward limit (defaults to 8) */
  deploymentLimit?: number;
  /** Enables dynamic A* checkpoint pathfinding (also auto-enabled when crates are active) */
  useDynamicPathfinding?: boolean;
  /** Player roadblock crate stock available during battle */
  initialCrateStock?: number;
  /** DP cost to place one roadblock crate (defaults to 5) */
  crateCost?: number;
  /** Terrain trait overlays separated from base tile passability (Module A §8) */
  terrainTraits?: TerrainTraitPlacement[];
  /** Neutral interactive devices & preset obstacles placed at stage start */
  initialDevices?: BattlefieldDeviceDef[];
  /** Row-major grid of TileType strings */
  tiles: TileType[][];
  routes: EnemyRoute[];
  spawns: SpawnWaveItem[];
}

export type StageValidationSeverity = 'error' | 'warning';

export interface StageValidationIssue {
  severity: StageValidationSeverity;
  code: string;
  message: string;
  path?: string;
  coords?: GridPos;
}

export interface StageValidationResult {
  valid: boolean;
  issues: StageValidationIssue[];
}

export type GachaPoolType = 'starter' | 'standard' | 'rate_up';

export interface GachaBannerDef {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  poolType: GachaPoolType;
  /** Tickets needed to unlock a locked rate_up banner (0 = unlocked at start) */
  unlockTicketCost: number;
  singlePullCost: number;
  tenPullCost: number;
  rateUpOperatorIds: string[];
  featuredRarity2Ids?: string[];
  featuredRarity3Ids?: string[];
  /** Legacy fields kept optional for mod backward-compatibility */
  featuredRarity5Ids?: string[];
  featuredRarity6Ids?: string[];
  /** Optional subset pool for themed or Mod banners; defaults to full eligible registry */
  operatorPoolIds?: string[];
  bannerPoster?: string;
  accentColor: string;
  source?: string;
}

export interface GachaBannerState {
  unlocked: boolean;
  pullsSinceTwoStar?: number;
  pullsSinceThreeStar?: number;
  /** Legacy fields kept optional for save migration compatibility */
  pullsSinceFiveStar: number;
  pullsSinceSixStar: number;
  guaranteedFeaturedNext: boolean;
  totalPulls: number;
}

export interface GachaPullRecord {
  id: string;
  timestamp: number;
  bannerId: string;
  operatorId: string;
  rarity: OperatorRarity;
  isNew: boolean;
  convertedPotential: boolean;
  refundedTokens: number;
  overflowSparkTokens: number;
}

export interface GachaPullResult {
  records: GachaPullRecord[];
  spentTokens: number;
  refundedTokens: number;
  gainedSparkTokens: number;
  bonusMaterials: Record<string, number>;
}

export type ShopItemCategory = 'material' | 'gift' | 'ticket' | 'operator';
export type ShopCurrency = 'progressionTokens' | 'sparkTokens';

export interface ShopMilestoneQuota {
  /** Mainline stage ID required to unlock/expand quota (omit for base stock) */
  requiredStageId?: string;
  /** Short stage code displayed in the UI, e.g. '1-5' or '1-10' */
  stageCode?: string;
  /** Additional purchase quota granted once the milestone is cleared */
  addQuota: number;
}

export interface ShopItemDef {
  id: string;
  name: string;
  description: string;
  category: ShopItemCategory;
  currency: ShopCurrency;
  price: number;
  /** Optional static per-account purchase limit (undefined = unlimited) */
  maxPurchases?: number;
  /** Optional mainline milestone quota schedule (overrides static maxPurchases when set) */
  milestoneQuotas?: ShopMilestoneQuota[];
  rewardMaterialId?: string;
  rewardQuantity?: number;
  rewardOperatorId?: string;
  accentColor: string;
}

export type TheaterSpeakerExpression =
  | 'normal'
  | 'happy'
  | 'focus'
  | 'hurt'
  | 'blink'
  | 'surprised';

export type TheaterSpeakerSide = 'left' | 'right' | 'center';

export interface TheaterLineDef {
  id: string;
  speakerId?: string;
  speakerName: string;
  side?: TheaterSpeakerSide;
  expression?: TheaterSpeakerExpression;
  portraitId?: string;
  portraitUrl?: string;
  /** Optional full-frame event CG backdrop key shown on this line (hides character bust sprites). */
  cgBackdropId?: string;
  /** Optional named BGM track key cued from this line onward (`null` clears back to ambient). */
  bgmTrack?: string | null;
  text: string;
  shake?: boolean;
  highlightTag?: string;
}

export interface TheaterScriptDef {
  id: string;
  title: string;
  chapter: number;
  stageId?: string;
  /** Optional parent side-story collection id; keeps archive unlock/filtering isolated from main campaign */
  sideStoryId?: string;
  timing?: 'before' | 'after' | 'interlude';
  summary: string;
  backdrop?: string;
  /** Optional named BGM track key played while this theater script is active */
  bgmTrack?: string;
  lines: TheaterLineDef[];
}

export type SideStoryUnlockCondition =
  | { kind: 'always' }
  | { kind: 'stage-cleared'; stageId: string; hint?: string }
  | { kind: 'operator-owned'; operatorId: string; hint?: string };

export interface SideStoryDef {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  operatorId?: string;
  coverUrl?: string;
  accentColor: string;
  unlockCondition: SideStoryUnlockCondition;
  stages: StageDef[];
}

export type GuideCategory = 'basics' | 'combat' | 'displacement' | 'terrain' | 'progression';

export interface GuideEntryDef {
  id: string;
  category: GuideCategory;
  title: string;
  badge: string;
  summary: string;
  tips: string[];
  counterTips?: string[];
  accentColor: string;
}
