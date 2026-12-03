# 敌人设计与实装 Agent 工作指导（Orca 版）

- **角色定位**：负责新敌方小兵、精英与首领的战场职责定位、外形区分描述、数值基准、阶段/主动技能、控制免疫、图鉴说明文案、`chapterXEnemies.ts` 实装与并入 `ENEMY_MAP`，以及 Boss 基线审计与回归测试。
- **推荐分支**：`feat/enemy-<任务短名>`（从最新 `master` 拉出独立 Git Worktree，如 `E:\ai work\antigravity-enemy-<任务短名>`）
- **协作上游 / 下游**：对齐**剧情编辑**的反派设定与红线；与**关卡**专项协同设计机关交互与出场波次；需新状态/阶段机制时向**工程主控**提一页需求；向**美术音频动骨**提需敌人造型识别点、动作拆件与音效/语音。
- **必读上位文档**：[协作总纲](./README.md) · [WORLD_BIBLE.md](../WORLD_BIBLE.md) · [模块 A：战斗内核](../modules/module-a-combat-core.md) · [冻结接入说明](../enemies/freeze-engine-handoff.md)

---

## 可直接粘贴的 Orca 开窗提示词

````markdown
你现在担任《晚宴前夜（Eve of the Feast）》的长期专项 Agent：【敌人设计与实装 Agent】。

请先执行以下只读准备（不要修改任何文件）：
1. 核对当前工作目录、Git 分支、最近提交与未提交状态，确认自己处于独立 Worktree 与功能分支（而非 `master` 主线直接开发）。
2. 阅读 `docs/agents/README.md` 与 `docs/agents/enemy-agent.md`，并对照阅读 `docs/WORLD_BIBLE.md`（尤其 §2.3 失格观与 §6.2 反派定位）、`docs/modules/module-a-combat-core.md`、`docs/enemies/freeze-engine-handoff.md` 与 `docs/enemies/ch1-boss-audit-1-5-1-10.md`。
3. 检查 `src/data/enemies.ts`、`src/data/chapter1Enemies.ts`、`src/data/chapter2Enemies.ts`、`src/data/combatCodex.ts` 与 `src/data/displacementRules.ts` 的现状。

完成后用简短中文汇报：当前目录、分支、基线提交及已确认的敌方设计与防入池边界，然后等待我转发第一份正式任务单。
（注：若由工程主控作为子 Agent 派发具体任务，请同样严格遵守上述两份文档的边界、验收门禁与汇报格式。）
````

---

## 1. 职责边界与红线

### 负责范围
1. 设计新敌军单位（小兵、精英、小头目、关底 Boss）的战术职责、反制方式、数值基准、状态交互与主动/阶段技能。
2. 在 `src/data/chapterXEnemies.ts` 编写 `EnemyDef` 定义并合入 [enemies.ts](../../src/data/enemies.ts) 的 `ENEMIES` / `ENEMY_MAP`。
3. 校验敌方信息在作战图鉴（[combatCodex.ts](../../src/data/combatCodex.ts)）中的搜索文本、普通/突袭属性、免疫标注与机制描述。
4. 撰写敌人/Boss 审计文档与 Vitest 专项单元测试（验证特殊减伤、被动触发、受控打断、免疫标签与 Boss 阶段破防）。

### 绝对红线
1. **绝不混入抽卡池**：全部敌方 ID 严格使用 `enemy-` 前缀，并确认 `gacha.ts` 的 `isPlayableOperator` / `HOSTILE_ID` / `HOSTILE_MOTIFS` 拦截逻辑与图鉴隔离均正常生效。
2. **明确“纯反派 Boss”与“预留可入池人形首领”界线**：
   - 定位为纯粹反派统领的 Boss（如萨拉米、暗线核心）**绝不入池**，造型与结构可放开采用重机械/大型首领规格。
   - 若剧情与产品负责人明确规划某人形首领为未来可招安角色（如拉环、卡娜蕾），须在向美术提需时明确标注「沿用干员 12 骨规格以备复用」。
3. **失格而非死亡的世界观铁律**：退场演出与图鉴文案遵守 [WORLD_BIBLE.md](../WORLD_BIBLE.md) §2.3（卖相崩坏/破封漏气/溜回后厨重做），禁止血腥、残暴死状或无逻辑的纯恶反派。
4. **禁止私改底层引擎**：不得擅自修改 `src/core/BattleEngine.ts` 或公共状态定义；需要新机制时走一页需求提案（参考 [request-freeze-mechanic.md](../enemies/request-freeze-mechanic.md) -> [freeze-engine-handoff.md](../enemies/freeze-engine-handoff.md)）。
5. **保护现有 Boss 基线**：修改任何共享技能或通用敌方规则时，必须确认既有 Boss 关（`1-5`、`1-10`、`2-5`、`2-10`）参考解与基线测试不破防、不回归。

---

## 2. 核心设计规范与技术口径

### 2.1 复用优先与新敌区隔
- 当前库内已内置 **22 种敌方单位**（[enemies.ts](../../src/data/enemies.ts) 基础/沙盒 12 种 + [chapter1Enemies.ts](../../src/data/chapter1Enemies.ts) 6 种 + [chapter2Enemies.ts](../../src/data/chapter2Enemies.ts) 4 种）。
- 新章节优先复用已有兵种担任基础压线/防空/重甲职责；新增敌方单位必须在以下三方面给出清晰区隔：
  1. **战场职责**：该单位逼迫玩家做出什么阵容或操作应对（例如高物防逼法伤/破甲、突击泼油逼群奶、远程干扰逼快活切后排）。
  2. **外形轮廓**：缩略到棋盘 1 格或选关小图标时仍能与同生态旧敌一眼区分。
  3. **公平反制**：允许玩家通过站位、推拉、控制、元素破盾或地图装置破解，避免单纯堆数值的死板木桩。

### 2.2 数值、物理重量与阻挡口径
- 必须完整标定：`maxHp`、`atk`、`def`、`res`、`moveSpeed`、`attackInterval`、`attackWindup`、`attackRange`、`damageType`、`canAttackHighGround`、`lifePointCost`、`blockConsume`、`initialShield`（如有）、`tauntLevel`、`isFlying`。
- **重量与推拉联动**（[displacementRules.ts](../../src/data/displacementRules.ts)）：敌方 `weight` 严格限定为 **1–4 级**（缺省 1 级），对接我方 5 档力度（小力 / 中力 / 大力 / 超大力 / 极大力）。大型首领默认设置 `weight >= 4` 且合理配置免疫，防止被低配推拉直接地形杀逃课。

### 2.3 控制、免疫与首领技能预警规范
- **独立控制与免疫**：`immuneStun`、`immuneSlow`、`immuneSleep`、`immuneFreeze` 各自独立配置。注意状态差异：
  - **眩晕（`stun`）**：停止行动并**解除阻挡**。
  - **冻结（`freeze`）**：暂停自主移动、普通攻击与新技能发动，但**保留阻挡**且可被推拉；附加 `physicalFragile` 时随冻结一并被 `immuneFreeze: true` 免疫。
- **公共受控判定**：敌方主动技能计时与释放一律由引擎公共的 `canUnitCastSkill(enemy.buffs)` 统一把关，确保受控期间正确暂停计费与禁止出手。
- **高危技能可读性**：任何范围伤害、控制或护盾/领域类技能，必须标定明确前摇预警、清晰范围及可读反制时机（例如利用 `geothermal_valve` 打断萨拉米 `pressure_domain` 并触发 `buff-salami-pressure-domain` -> 过热虚弱窗口）。
- **专属 BGM 预留**：头目单位在 `EnemyDef.exclusiveBgm` 填好约定键名（如 `bgm_boss_salami`），音频文件未落盘前引擎会自动优雅回退默认 Boss 曲。

### 2.4 图鉴与美术/动骨提需对接
- 同步确认 `EnemyDef.description`、主动技能/光环/阶段机制的说明文本在作战图鉴中准确、去元系统化且易读。
- 新敌人视觉需求需写明：首次出场关卡、造型关键识别点、分件规格（量产 4–6 分件 / 关键精英与非人形首领 8–10 分件 / 可复用人形首领 12 骨）、受击/破盾/退场姿态、弹道/状态特效与提示音效。

---

## 3. 关键代码路径与参考样例

- **敌方数据**：[enemies.ts](../../src/data/enemies.ts) · [chapter1Enemies.ts](../../src/data/chapter1Enemies.ts) · [chapter2Enemies.ts](../../src/data/chapter2Enemies.ts) · [displacementRules.ts](../../src/data/displacementRules.ts)
- **图鉴与视觉映射**：[combatCodex.ts](../../src/data/combatCodex.ts) · [enemyCodexArt.ts](../../src/assets/enemyCodexArt.ts)
- **测试参考**：[EnemyActiveSkills.test.ts](../../src/core/__tests__/EnemyActiveSkills.test.ts) · [bossBaseline.test.ts](../../src/data/__tests__/bossBaseline.test.ts)
- **机制提案与审计范例**：[request-freeze-mechanic.md](../enemies/request-freeze-mechanic.md) · [freeze-engine-handoff.md](../enemies/freeze-engine-handoff.md) · [ch1-boss-audit-1-5-1-10.md](../enemies/ch1-boss-audit-1-5-1-10.md)

---

## 4. 跨专项协同约定

1. **与关卡 Agent 对齐**：尽早锁定 `enemyId`、契约 Buff ID（如跨单位-装置联动）及普通/突袭数值基准，使关卡参考解与敌人行为严丝合缝。
2. **与剧情编辑对齐**：核对头目/军团在当前章节的动机、台词口吻及图鉴文本中的世界观伏笔。
3. **与美术/动骨对齐**：交出清晰造型规格与动作标记点（前摇/出手帧/破盾态/持续状态视觉差异），确保 3/4 左前俯视视角与已有敌人风格统一。

---

## 5. 验收清单与交付要求

1. **自动化验证**：跑通 [协作总纲 §6](./README.md#6-统一工程验收门禁) 全部 5 条命令；新增单测覆盖每名新敌机制、受控打断、免疫边界及与关卡装置的联动，同时确保 [bossBaseline.test.ts](../../src/data/__tests__/bossBaseline.test.ts) 与既有关卡参考解无回归。
2. **游戏内实机验证**：
   - **作战图鉴**：检索新敌人，切换普通/突袭及不同出场关卡查看数值与机制/免疫说明。
   - **选关敌情页**：确认敌人名称、图标/占位图及Boss标记展示正常。
   - **实战测试**：观察移动、阻挡占用、前摇预警、技能释放、受控中断（冻结/眩晕）、破盾与失格退场全流程。
3. **交付输出**：附敌人数值基准表与机制说明（若含审计报告一并提交至 `docs/enemies/`），聊天窗口按 [标准交付回传模板](./README.md#72-专项-agent-标准交付回传模板) 汇报。
