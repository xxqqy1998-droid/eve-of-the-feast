# V0.9 M1 / M2 引擎底座接入同步手册

> **基线位置**：`E:\ai work\antigravity`（`master`）
> **适用对象**：干员设计与实装（`eve-operator`）、敌人设计与实装（`eve-enemy`）、美术音频与 2D 动骨（`eve-art-rig`）
> **同步指令**：在各自干净的工作目录执行 `git merge master` 即可接入全部公共契约与底层逻辑（不要自行修改 `src/core/` 或 `src/data/saveStore.ts`）。

---

## 一、M1 底座：分精英阶段攻击 / 治疗范围（`rangeByElite`）

### 1. 数据接口（`src/data/types.ts`）
- 新增类型：
  - `EliteTier = 0 | 1 | 2`
  - `EliteRangeMap = Partial<Record<EliteTier, OffsetPos[]>>`（均为朝右偏移，向高阶查找时若缺失则自动回落至最近已定义的低阶）。
- **子职业模板**（`ArchetypeDef`）：可选配置 `defaultRangeByElite?: EliteRangeMap`。
- **干员个体**（`OperatorDef`）：可选配置 `rangeByElite?: EliteRangeMap`。

### 2. 解析与兼容规则（`src/data/archetypes.ts`）
- **`resolveOperatorRange(operator, elite)`**：
  1. 若未传 `elite`（如仅以字符串干员 ID 入局的旧测试），原样返回 `operator.range`，保持 100% 向后兼容；
  2. 若干员自身配置了 `rangeByElite`，优先取 `pickEliteRange(operator.rangeByElite, elite)`；
  3. 否则若该干员 `operator.range` 与所属分支 `archetype.defaultRange` 相同，且分支定义了 `defaultRangeByElite`，则自动继承分支对应精英阶段的范围；
  4. 若干员原本就覆盖了异于分支默认的 `operator.range`，则保留其自定义范围，不会被分支模板误覆盖。
- **已全链路打通**：[progression.ts](../src/data/progression.ts)（`buildBattleSquadMember`）、[BattleEngine.ts](../src/core/BattleEngine.ts)（`initBattle`）、[DessertBoardRenderer.ts](../src/render/DessertBoardRenderer.ts)（拖拽部署与选中范围）、[OperatorRosterView.tsx](../src/ui/OperatorRosterView.tsx)、[OperatorGrowthModals.tsx](../src/ui/OperatorGrowthModals.tsx)（突破预览范围对比）与 [CombatCodexView.tsx](../src/ui/CombatCodexView.tsx)（干员与职业分页）。

### 3. 给干员专项（`eve-operator`）的接线提示
- 公共模板范围变化可直接写入 `ARCHETYPES` 的 `defaultRangeByElite`，个体特殊范围写入对应干员的 `rangeByElite`（**保留各干员原有 `range` 为精 0 默认范围**，以兼容仅传 ID 的旧测试）。
- 若调整现有干员精 0（E0）范围，务必同步运行全量关卡参考解测试（含 `chapter1Data.test.ts`、`chapter1Redesign.test.ts`、`chapter2Stages.test.ts`、`BattleEngine.test.ts`）。

---

## 二、M2 底座：通用「元素损伤 / 爆条」管线与寒冷→冻结（`frost`）

### 1. 数据接口（`src/data/types.ts`）
- **元素家族**：`ElementalInjuryType = 'frost'`（后续可在 [ElementalInjury.ts](../src/core/ElementalInjury.ts) 的 `ELEMENTAL_INJURY_DEFS` 扩展新元素，无需修改核心流程）。
- **施加配置 `ElementalBuildupSpec`**：
  ```ts
  {
    type: 'frost',
    amount: number,                // 每次命中施加的元素累积值
    burstDuration?: number,        // 爆条持续时间覆盖（frost 默认 3.0 秒）
    burstPhysicalFragile?: number, // 冻结物理易伤覆盖（默认 0.25）
    decayDelay?: number,           // 停受累积后多少秒开始衰减（默认 5 秒）
  }
  ```
- **抗性与阈值配置 `ElementalToleranceConfig`**：
  ```ts
  {
    threshold?: number,            // 爆条阈值覆写（默认普通 1000 / Boss 2000）
    thresholdByType?: Partial<Record<ElementalInjuryType, number>>,
    resistance?: number,           // 累积减免比例 [0..1]
    resistanceByType?: Partial<Record<ElementalInjuryType, number>>,
    immuneTypes?: ElementalInjuryType[], // 完全免疫对应元素累积
  }
  ```
- **支持挂载的位置**：
  - 干员：`OperatorDef.onHitElemental`、`SkillEffects.onHitElemental`、`OperatorDef.elementalTolerance`
  - 模组：`ModuleSkillTweak.onHitElementalAmountDelta`（以及模板占位符 `{{elementalAmount}}`）
  - 敌人：`EnemyDef.onHitElemental`、`EnemyBarrageSpec.onHitElemental`、`EnemyDef.elementalTolerance`
  - 状态：`BuffEffect.elementalBuildup`（仅在有限时长 `BuffDef` 生效时触发一次，持续光环 `Infinity` 不会误触发）

### 2. `'frost'`（寒冷 → 冻结）核心规则默认参数
- **爆条阈值**：普通单位默认 `1000`，首领单位（`enemy-boss` / `enemy-boss-*`）默认 `2000`，均可被 `elementalTolerance` 覆写。
- **自然衰减**：最后一次受到有效累积 `5` 秒后未再受击，按 `150 / 秒` 平滑下降；归零后自动解除寒冷中间态。
- **未爆条中间态（`0 < buildup < threshold`）**：挂载寒冷中间态（`aspdBonus: -30`、`moveSpeedMultiplier: 0.75`）。
- **爆条期（`buildup >= threshold`）**：清空累积条、摘除寒冷中间态，进入 **冻结**（`freeze`，默认 `3.0` 秒，**保留阻挡**、禁止移动/普攻/放技能，并附带默认 `25%` 物理易伤）。爆条持续期间暂停同类元素累积，结束恢复可再累积。
- **免疫层次**：
  - `immuneTypes: ['frost']`：直接免疫寒冷累积与爆条（飘字 `寒冷免疫`）；
  - `immuneFreeze: true`：可受寒冷中间态，但满条爆条时免受冻结（飘字 `冻结免疫`）；
  - `immuneSlow: true`：寒冷期间免受移速减益，仍承受攻速减益且可正常爆条冻结。

### 3. 给三方专项的接线提示
- **干员专项（`eve-operator`）**：可在干员普攻或技能（如 `op-mint` 等）直接配置 `onHitElemental` 与 `onHitElementalAmountDelta`，并在 [CombatCodexView.tsx](../src/ui/CombatCodexView.tsx) 查看自动生成的描述。
- **敌人专项（`eve-enemy`）**：可在 `EnemyDef` / `EnemyBarrageSpec` 配置 `onHitElemental` 与 `elementalTolerance`；如将 `1-10` 卡娜蕾等改用寒冷→冻结，注意按 `bossBaseline.test.ts` 复测 `1-10` 普通与突袭参考解。
- **美术专项（`eve-art-rig`）**：
  - 矢量回退图标已在 [BattleStatusHud.ts](../src/render/BattleStatusHud.ts) 就位；正式 64×64 透明 PNG 只需落盘至 **`src/assets/ui/battle-status/icons/chill.png`**，[battleStatusAssets.ts](../src/assets/battleStatusAssets.ts) 会自动加载接管，无需改动渲染代码。
  - 战场元素累积条与碎冰爆条表现已接入 [DessertBoardRenderer.ts](../src/render/DessertBoardRenderer.ts)；后续如有专属帧动画资源可按 `BattleStatusEffects.ts` 模式补充。
