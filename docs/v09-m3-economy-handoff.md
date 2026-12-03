# 《晚宴前夜》V0.9 Phase B（M3 + M4）接入契约手册

> **适用对象**：美术音频专项（`eve-art-rig`）、敌人专项（`eve-enemy`）、关卡专项（`eve-stage`）。  
> **状态**：Phase B-0 底座已合入 `master`（存档版本 `CURRENT_SAVE_VERSION = 8`）。请各专项先从最新 `master` 同步后在各自工作树开工。

---

## 1. 类 RPG 11 种稀有怪物掉落素材清单（ID 严格锁定）

所有 11 种新增掉落素材均已注册于 [materials.ts](../src/data/materials.ts)（`category: 'monster_drop'`）。其中前 5 大生态分为 **初阶（Rank 2/3）** 与 **高阶变种（Rank 3/4）**，外加全首领共享的 **首领精密机芯（Rank 4）**：

| 素材 ID | 名称 | Rank | 生态 / 阶位 | 默认核心来源 | 图标文件名（供 `eve-art-rig`） |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `drop-sugar-crystal` | 结晶糖霜粉 | 2 | `sugar` / `base` | 姜饼卒、棉花糖、无人机、魔导塔丁 | `drop-sugar-crystal.webp` |
| `drop-sugar-prism` | 高纯琉璃糖晶 | 3 | `sugar` / `refined` | 暗影松露刺客、蛋白霜幻影、甜点统领 | `drop-sugar-prism.webp` |
| `drop-caramel-plate` | 焦糖硬甲片 | 2 | `caramel` / `base` | 焦糖重甲骑士、金箔威化巨盾 | `drop-caramel-plate.webp` |
| `drop-caramel-bulwark` | 炙炼焦糖重板 | 3 | `caramel` / `refined` | 太妃糖重岩卫、千层焦糖巨像 | `drop-caramel-bulwark.webp` |
| `drop-tinplate-seal` | 镀锡密封件 | 2 | `tinplate` / `base` | 饼干罐卒、自热辣油炮罐、胀气鲱鱼罐 | `drop-tinplate-seal.webp` |
| `drop-tinplate-valve` | 真空双层阀芯 | 3 | `tinplate` / `refined` | 沙丁鱼列队罐、拉环副官 | `drop-tinplate-valve.webp` |
| `drop-spice-core` | 赤铜香辛核 | 3 | `spice` / `base` | 爆椒干锅突击罐、高压喷汽哨兵 | `drop-spice-core.webp` |
| `drop-spice-ember` | 极燃炽椒结晶 | 4 | `spice` / `refined` | 热封隔热盾兵、高压釜统领·萨拉米 | `drop-spice-ember.webp` |
| `drop-frost-shard` | 冷库霜晶核 | 3 | `frost` / `base` | 冰晶皇冠主刀 | `drop-frost-shard.webp` |
| `drop-frost-marrow` | 绝对零度冰髓 | 4 | `frost` / `refined` | 白锡女爵·卡娜蕾 | `drop-frost-marrow.webp` |
| `drop-boss-core` | 首领精密机芯 | 4 | `boss` / `boss` | 全章节首领与无尽首领波 | `drop-boss-core.webp` |

### 美术规范（`eve-art-rig`）
- 请在 `src/assets/ui/materials/` 下输出以上 **11 枚 `256×256` RGBA 透明背景 `.webp`** 图标（画风与现有 `elite-badge-2.webp` / `module-block.webp` 对齐，同生态「初阶 → 高阶变种」需在轮廓细节、光泽、结晶饱满度上有清晰视觉升级）。
- 注册进 [uiAssets.ts](../src/assets/uiAssets.ts) 的 `UI_MATERIAL_ICONS` 并更新 [uiAssets.test.ts](../src/assets/__tests__/uiAssets.test.ts) 计数断言；UI 已预装 `MaterialIconBadge`，合入后将自动点亮全部页面图标。

---

## 2. `EnemyDef.drops` 逐只独立掷骰结算（供 `eve-enemy`）

1. **引擎统计**：[BattleEngine.ts](../src/core/BattleEngine.ts) 已在 `BattleSnapshot` 输出 `defeatedByEnemyId: Record<string, number>`，仅统计真实击杀（漏进蓝门与未出怪不计数）。
2. **独立伯努利判定**：[saveStore.ts](../src/data/saveStore.ts) 的 `rollEnemyKillDrops` 对每个被击杀敌人的每条 `EnemyDropSpec` 执行 **`kills` 次独立判定**（每次 `rng() < chance` 掉 `quantity ?? 1` 个；`chance >= 1` 必掉）。
3. **接线约定**：
   - [types.ts](../src/data/types.ts) 的 `EnemyDef` 已提供可选字段 `drops?: EnemyDropSpec[]`。
   - 目前 [materials.ts](../src/data/materials.ts) 暂通过 `DEFAULT_ENEMY_DROPS` 与 `resolveEnemyDrops(enemy)` 兜底；**`resolveEnemyDrops` 会在 `enemy.drops` 存在时优先读取敌军自身配置**。
   - 请 `eve-enemy` 在 [enemies.ts](../src/data/enemies.ts)、[chapter1Enemies.ts](../src/data/chapter1Enemies.ts)、[chapter2Enemies.ts](../src/data/chapter2Enemies.ts) 为 22 种敌人正式写入 `drops` 字段（若对逐只概率有精细微调一并落盘），同步修复第二章物理攻击倒挂与 `enemy-truffle-assassin` 过时反隐文案，并输出 `docs/enemies/enemy-scaling-rubric.md`。

---

## 3. 三元养成配方与商店里程碑限购（`progression.ts` & `shop.ts`）

- **等级提升**：消耗 `exp-sweet` / `exp-sweet-deluxe` 与轻量代币（精0 每级 `5` / 精1 每级 `10` / 精2 每级 `15`）。
- **精英化 / 技能 4→7 / 专精 I–III / 模组 Stage 1–3**：均采用 `GrowthCostSpec { tokens, materials }` 三元配方（通用代币 + 分类基础素材 + 职业绑定的生态讨伐掉落），高阶档位（精2 / 专精2–3 / 模组 Stage 2–3）额外消耗 `drop-boss-core`。详见 [progression.ts](../src/data/progression.ts)。
- **商店双分层与里程碑限购**（[shop.ts](../src/data/shop.ts)）：
  - **基础消耗与赠礼**（`exp-sweet`、`exp-sweet-deluxe`、`skill-book-basic`、`trust-gift`、`trust-gift-deluxe`）：与抽卡共用 `progressionTokens`，**不设限购**。
  - **中高阶材料与全部 11 种讨伐掉落**：使用高门槛代币定价并配置 `milestoneQuotas`（开局锁定高阶/顶阶，随 `stage-1-5`、`stage-1-10`、`stage-2-5`、`stage-2-10` 通关分档解锁并追加限购额度）。
  - **溢彩晶核直兑区**：补齐第二章全部 5 位干员（茴香、姜花、卡西、库敏、米莎）。
- **无损存档迁移**：[saveStore.ts](../src/data/saveStore.ts) 已升级至 `CURRENT_SAVE_VERSION = 8`，向下兼容迁移 `v1`–`v7` 老存档库存与养成进度。

---

## 4. 关卡配平与 `1-10` / `AN-03` 专项接棒说明（供 `eve-stage`）

1. **`1-10` 章末压迫感增强**：在卡娜蕾入场后的压境窗口给北封锁线补充高威胁物理护卫（与冻结 `+25% 物理易伤` 形成正配合，避免精 0 单奶+火地板轻松站桩），同时确保合理首通前编成仍可零漏满血通关。
2. **M3 基础素材投放分层**：让 [endlessStages.ts](../src/data/endlessStages.ts)（`AN-01`~`AN-03`）成为经验糖、技能书、徽章与模组块的主力稳定产区，主线首通稳步投放，主线常规重复刷取降低基础素材掉率，使单局总预期价值严格保持 `常规重刷 < 剿灭 < 常规首通`。
3. **M4 `AN-01~AN-03` 校准**：压平 `AN-03` 递增节奏与波次结构，使合理精二阵容能打到 **拉环与卡娜蕾正式出场波次** 并通过 [bossBaseline.test.ts](../src/data/__tests__/bossBaseline.test.ts) 双 Boss 实测校验。
