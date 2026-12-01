# 提需工程主控：新增「寒冷 → 冻结」状态管线

> 提出人：敌方单位设计与平衡 Agent
> 状态：**已过评审、P0 已实装**（主线 `f099424`，接入说明 `docs/enemies/freeze-engine-handoff.md`）。
> 敌方侧已迁到冻结并完成复测，见 `ch1-boss-audit-1-5-1-10.md` 第 11 节；
> **P1 的寒冷叠层（`chillAspdPerStack` / `freezeAtStacks`）尚未实装**，等第一轮试玩结果再定。
> 关联：`docs/enemies/ch1-boss-audit-1-5-1-10.md` 第 10、11 节

---

## 1. 为什么提这个需求

本轮给 1-10 卡娜蕾补了「无菌霜环」，它的命中效果叫**「霜封冻结」**，但实装时用的是
`effects: { stun: true }` —— 也就是说**它其实只是眩晕换了个名字**。
`grep stun: true` 全仓只有 4 处施加点，`isUnitStunned` / `canUnitBlock` / `canUnitAttack`
里也没有任何「冻结」专属分支。

这带来一个语义上的硬伤：**眩晕会解除阻挡**（`canUnitBlock` 检查 stun）。
于是一次「把脚下冻住」的效果，实际表现是让铁厨**松开了卡娜蕾**，
Boss 顺势往前走 —— 和「冻结」该有的手感正好相反。

产品期望的语义是：

| 状态 | 攻击 | 释放技能 | **阻挡** | 物理受伤 |
| :--- | :--- | :--- | :--- | :--- |
| **眩晕** | ✗ | ✗ | **✗ 解除** | 正常 |
| **冻结**（新） | ✗ | ✗ | **✓ 保持** | **加深** |
| **寒冷**（新，中间态） | ✓（攻速降低） | ✓ | ✓ | 正常 |

并且「冻结」**不是一次施加就到位的状态**，而是**寒冷叠满后的产物**：
寒冷每层降攻速 → 叠到阈值 → 转成冻结。

**结论：需要新增一条状态管线，而不是继续复用 stun。**

---

## 2. 引擎现状（改动落点）

| 关注点 | 现状 | 位置 |
| :--- | :--- | :--- |
| 状态标志 | `BuffEffect` 有 `stun / bind / sleep / levitate` | `src/data/types.ts:120-127` |
| 眩晕判定 | `buffs.some(b => b.effects.stun)` | `src/core/CombatMechanics.ts:244` |
| 攻击门禁 | `canUnitAttack` = `!stun && !sleep && !levitate` | `CombatMechanics.ts:264` |
| **阻挡门禁** | `canUnitBlock` = **与 canUnitAttack 函数体完全相同** | `CombatMechanics.ts:268` |
| 技能门禁（自动） | `hasAutoSkillValidTarget` 另外单独查了 stun | `BattleEngine.ts:3938` |
| 技能门禁（手动） | **`activateSkill` 完全不查 stun** ← 既有缺口 | `BattleEngine.ts:1165` |
| 易伤 | `fragile`（全伤害）与 `artsFragile`（仅法术） | `CombatMechanics.ts:101 / 134 / 153` |
| 物理分支 | `raw * fragileMul`，**没有**物理专属易伤 | `CombatMechanics.ts:140-145` |
| buff 施加 | `applyBuffToUnit` → `filterBuffForImmunities` → `syncUnitShieldAndStatus` | `BattleEngine.ts:1869 / 1804` |

`artsFragile` 的存在说明「按伤害类型区分易伤」已有先例，加 `physicalFragile` 是对称的。

---

## 3. 建议的接口

### 3.1 数据层（`src/data/types.ts`）

```ts
// BuffEffect 新增
/** 冻结：不可攻击、不可释放技能，但【保持阻挡】，受到物理伤害加深 */
freeze?: boolean;
/** 物理易伤倍率（0.25 = 受到物理伤害 +25%），与 artsFragile 对称 */
physicalFragile?: number;

/** 寒冷：施加时累加层数，每层降攻速；叠到 freezeAtStacks 转为冻结 */
chillAspdPerStack?: number;   // 每层攻速减益，负数表示降
chillStacksApplied?: number;  // 本次施加加几层（默认 1）
freezeAtStacks?: number;      // 叠到几层转冻结
```

> 备选：把 `chill*` 收成一个嵌套对象 `chill?: { aspdPerStack, freezeAtStacks }`。
> 现有 `BuffEffect` 是扁平风格，**建议保持扁平**；如果主控偏好嵌套也可以，我不坚持。

`UnitImmunityFlags` 需要同步加 `immuneFreeze`（现在是 `immuneStun / immuneBind / immuneSleep / immuneSlow / immuneLevitate`）。

### 3.2 运行态（`src/core/types.ts`）

```ts
interface OperatorInstance {
  // ...
  /** 寒冷层数，独立于 buffs 存在，因为层数要跨 buff 刷新累积 */
  chillStacks: number;
  /** 层数衰减倒计时；归零后每 tick 掉 1 层 */
  chillDecayTimer: number;
}
```
`EnemyInstance` 同步加（若后续要让干员也能冻敌人）。

### 3.3 判定层（`src/core/CombatMechanics.ts`）

```ts
export function isUnitFrozen(buffs) { return buffs.some(b => b.effects.freeze); }

// 攻击：眩晕 / 冻结都禁
export function canUnitAttack(buffs) {
  return !isUnitStunned(buffs) && !isUnitSleeping(buffs)
      && !isUnitLevitated(buffs) && !isUnitFrozen(buffs);
}

// 阻挡：保持原样 —— 冻结【不】进这里，这是本次需求的核心
export function canUnitBlock(buffs) {
  return !isUnitStunned(buffs) && !isUnitSleeping(buffs) && !isUnitLevitated(buffs);
}

// 新增：技能施放门禁，把现有两处不一致的判定统一掉
export function canUnitCastSkill(buffs) {
  return canUnitAttack(buffs);
}
```

### 3.4 结算层

- `BattleEngine.activateSkill`（`:1165`）开头加 `if (!canUnitCastSkill(op.buffs)) return false;`
  —— **顺带修掉既有缺口**：目前被眩晕的干员仍能手动开技能。
- `hasAutoSkillValidTarget`（`:3938`）改为复用 `canUnitCastSkill`。
- `filterBuffForImmunities` 增加 `immuneFreeze` 剥离，并对 `physicalFragile` 不做剥离。
- `DamageCalculationInput` 加 `physicalFragile?: number`；
  `calculateMitigatedDamage` 的 `physical` 分支改为
  `raw * fragileMul * (1 + physicalFragile)`（`true` 与法术分支不变）。
- 三处调用点补取值：`BattleEngine.ts:2937`（干员被打）、`:3204`、`:3888`（打敌人）。
- 新增 `getMaxPhysicalFragileFromBuffs(buffs)`，与 `getMaxFragileFromBuffs` 同构。

### 3.5 寒冷叠层 → 冻结

在 `applyBuffToUnit` 内（或 `resolveEnemyHit` 施加后统一处理）：

```
若 def.effects.chillAspdPerStack !== undefined:
  unit.chillStacks += def.effects.chillStacksApplied ?? 1
  unit.chillDecayTimer = def.duration
  把「寒冷×N」写成一个 buff（id/count 由层数决定，供 HUD 显示）
  若 unit.chillStacks >= (def.effects.freezeAtStacks ?? Infinity):
      移除寒冷 buff，挂 freeze buff（时长取 def.duration 或独立 freezeDuration）
      unit.chillStacks = 0
```

层数衰减放进 `tickBuffList` 同层级的单位 tick：`chillDecayTimer -= dt`，归零则每 0.5 秒掉 1 层（避免一脱离就瞬间清零）。

### 3.6 事件 / 表现 / 图鉴

| 层 | 内容 |
| :--- | :--- |
| 事件 | 新增 `unit_freeze { phase: 'apply' \| 'shatter', x, y, label }`；寒冷层数变化可复用现有浮字 |
| 渲染 | 冻结：干员身上覆一层冰蓝色描边 + 静止姿态，**不播「松手」动作**；寒冷：脚下一圈淡蓝叠层指示 |
| 音频 | `freeze_apply` / `freeze_shatter`；寒冷复用现有减速音 |
| 图鉴 | `describeBuffEffects`（`src/data/combatCodex.ts:83`）现在只有 `if (effects.stun) lines.push('眩晕，期间无法攻击或阻挡')`，需要加 `freeze → '冻结，期间无法攻击或释放技能，但仍保持阻挡，受到物理伤害加深'` 与寒冷层数说明 |

---

## 4. 迁移影响 —— 这条必须先定

全仓 `stun: true` 只有 4 处：

| # | 位置 | 时长 | 建议 |
| :-- | :--- | :--- | :--- |
| 1 | `BattleEngine.ts:1502`（炸弹装置） | 3.0s | **保持眩晕** |
| 2 | `chapter1Enemies.ts:188`（拉环 · 爆弹雨） | 0.45s | **保持眩晕**（爆弹震开阻挡，语义正确） |
| 3 | `chapter1Enemies.ts:315`（卡娜蕾 · 无菌霜环） | 0.6s | **改为 寒冷×N → 冻结** |
| 4 | `enemies.ts:126`（可可 · 震慑） | 0.5s | **保持眩晕** |

**推荐路径：只增能力、不改语义。** 眩晕继续是唯一解除阻挡的状态，
新状态只给卡娜蕾的霜环用 —— 这样存量关卡（1-1~1-9、突袭、剿灭）的战斗结果**完全不变**。

**唯一需要复测的是 1-10**：霜环不再解除阻挡后，`(12,1)` 铁厨不会在冻结期间松手，
理论上对玩家更有利；但干员 0.6 秒不能攻击也会拉长输出时间。
两者方向相反，**必须跑参考解确认通关时长，必要时回退 `attackInterval` 或 `atk`**。
我可以负责这次复测和数值收口。

---

## 5. 分期建议

- **P0（最小闭环，建议先做）**：`freeze` + `physicalFragile` + `canUnitCastSkill` + 事件/图鉴。
  卡娜蕾霜环直接改成「冻结 + 物理易伤」，暂不做寒冷叠层。
  → 一次就能解决「冻结却松开阻挡」这个最刺眼的语义错误。
- **P1**：寒冷叠层与阈值转化（`chillStacks` / 衰减 / 叠层显示）。
  → 让「霜」有一个预热过程，玩家能看到层数在涨，才有「快要被冻住了」的预期。

---

## 6. 待主控决策的开放问题

1. **冻结要不要禁移动？** 干员不移动无所谓；若将来用于敌人，我建议禁（符合「冻住」的直觉），
   但这会额外动 `updateEnemies` 的行走分支，所以先问。
2. **冻结期间能否被位移？** 建议**可以**（保留用推击打断冻结期的战术），但也可以做成不可位移换取更强的控制感。
3. **物理易伤与现有 `fragile` 是加算还是乘算？** 建议乘算（`fragileMul × (1 + physicalFragile)`），
   与 `artsFragile` 在法术分支的写法保持一致。
4. **`immuneStun` 的单位要不要自动 `immuneFreeze`？** 建议**不自动**，分别配置（卡娜蕾自己是 `immuneStun`，
   但她不应该免疫别人给她的冻结之外的语义——这层由数据显式声明更清楚）。
5. **寒冷层数上限与衰减速度**由数据给，引擎只读阈值；默认 `freezeAtStacks` 未配置时**永不自动冻结**，
   避免给所有减速 buff 意外加上冻结。

---

## 7. 验收方式（我来做）

1. `EnemyActiveSkills.test.ts` 扩用例：冻结期间 `isAttackingRanged === false`、
   **`blockedByOperatorId` 保持不变**、`activateSkill` 返回 `false`、物理伤害按 `physicalFragile` 放大而法术不放大。
2. 1-10 普通 / 突袭参考解复跑，记录 `t / life / leak / 铁厨最低血`，与当前基线
   （152.3s / 8/8 / 0 / 113）对比；若通关时长或残血明显恶化，回退数值并重测。
3. `npx tsc --noEmit` / `npm run lint` / `npx vitest run` / `npm run build` 四件套。
