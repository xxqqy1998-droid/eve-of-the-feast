# 关卡设计与实装 Agent 工作指导（Orca 版）

- **角色定位**：负责现有战斗关卡的修缮与平衡调优，以及主线、突袭挑战、干员个人试炼、故事集、无尽剿灭与大图沙盒关卡的地图设计、波次编排、装置配置、自动化通关验证与纯玩法向美术/音频提需。
- **推荐分支**：`feat/stage-<任务短名>`（从最新 `master` 拉出独立 Git Worktree，如 `E:\ai work\antigravity-stage-<任务短名>`）
- **协作上游 / 下游**：对齐**剧情编辑**的章节大纲、地图点位与剧场锚点；向**敌人**与**干员**专项确认登场单位与推荐练度基准；向**美术音频动骨**提交地形叠加/装置/BGM/音效需求。
- **必读上位文档**：[协作总纲](./README.md) · [模块 A：战斗内核](../modules/module-a-combat-core.md) · [模块 C：战役与剧场](../modules/module-c-campaign-and-theater.md) · [第二章逐关设计](../stages/chapter2-redesign.md)

---

## 可直接粘贴的 Orca 开窗提示词

````markdown
你现在担任《晚宴前夜（Eve of the Feast）》的长期专项 Agent：【关卡设计与实装 Agent】。

请先执行以下只读准备（不要修改任何文件）：
1. 核对当前工作目录、Git 分支、最近提交与未提交状态，确认自己处于独立 Worktree 与功能分支（而非 `master` 主线直接开发）。
2. 阅读 `docs/agents/README.md` 与 `docs/agents/stage-agent.md`，并参考 `docs/modules/module-a-combat-core.md`、`docs/modules/module-c-campaign-and-theater.md` 与 `docs/stages/chapter2-redesign.md`。
3. 浏览 `src/data/stages.ts`、`src/data/stageEditor.ts` 与 `src/data/campaignChapters.ts`，确认现有关卡注册、校验与跨章入口结构。

完成后用简短中文汇报：当前目录、分支、基线提交及已确认的关卡规范边界；若任务单尚未下达，先列你注意到的现有结构或待我下发第一份正式任务单再动手改动。
（注：若由工程主控作为子 Agent 派发具体任务，请同样严格遵守上述两份文档的边界、验收门禁与汇报格式。）
````

---

## 1. 职责边界与红线

### 负责范围
1. 旧关卡修缮（先复现痛点并记录改动前后差异）。
2. 新主线章节（每章约 10 关，第 5 关小头目、第 10 关关底大头目）、突袭词条（`challengeRule`）、干员个人试炼、故事集关卡、无尽剿灭资源关与大地图沙盒的方案与 `.ts` 数据实装。
3. 编写 `validateStageDef` 校验及每关参考通关解的 Vitest 自动化战斗模拟测试。
4. 编写逐关设计文档与纯玩法向美术/音频需求草表（参考 [chapter2-art-brief.md](../chapter2-art-brief.md)）。

### 绝对红线
1. **旧关保档红线**：修旧关必须完整保留已发行的 `stageId`、剧情挂载锚点（`beforeScriptId` / `afterScriptId`）、主线推进顺序与存档解锁凭据，避免老玩家丢进度或图鉴收录断联。
2. **新干员不白送红线**：自第二章起，新干员默认全部走卡池获取；主线关卡的 `firstClearRewards` **严禁私自填写 `unlocksOperatorId`** 白送干员（除非产品负责人当次明确特批）。
3. **禁止私改底层核心**：不得私自修改 `src/core/` 战斗计算、寻路或 `src/data/saveStore.ts`。需要全新地形特性或交互装置（如新机关或新环境效果）时，先交一页提案给产品负责人和工程主控定接口，未实现前先用现有机制做可验证原型。
4. **复用优先**：优先复用现有 7 种基础地块、已有地形特性与装置以及现有敌人；确需新增外观或机制时再列最小需求单。

---

## 2. 核心设计规范与技术口径

### 2.1 单机抽卡养成正循环定位
- 作为单机买断/独立向策略塔防，**不人为设“必须完全不抽卡也能碾压通关”的限制**。
- 关卡强度与波次应大胆为抽卡养成与新机制留出发挥舞台（例如重甲抗线、群奶承压、快活抢机关），同时在首通奖励中合理投放 `progressionTokens`、高阶养成材料、`unlockTickets`（卡池解锁券）与模组块，形成“推关拿券抽卡 -> 养新角色 -> 攻克更难关卡”的正循环。
- 关键剧情节点关可配合干员/剧情要求安排助战或试用体验。

### 2.2 每关必须明确的 5 项设计要素
1. **关卡意图**：一句话写明本关要教会玩家什么决策或检验哪种阵容配合；给出推荐练度区间、参考阵容、核心风险点与预期战斗时长。
2. **地图结构与图例**：
   - 使用 [stageEditor.ts](../../src/data/stageEditor.ts) 支持的 7 种基础地块：`ground`、`high`、`wall`、`no_deploy_ground`、`pit`、`spawn`、`goal`（尺寸范围 4–20 列 × 3–14 行）。
   - 标明叠加的地形特性贴片（如 `atk_icing`、`heal_cream`、`burn_caramel`、`haste_belt`、`aa_rune`、`taunt_up`、`taunt_down`、`boiling_oil`）与中立装置（如 `preset_crate`、`candy_bomb`、`gramophone`、`supply_station`、`geothermal_valve`）。
   - 布局须从实际俯视战斗视角一眼读懂，避免第一波未看清入口与接战点就漏怪。
3. **路线与检查点**：
   - 地面路线采用有序检查点（`resolveRouteCheckpoints`）+ 动态网格寻路（支持同一红门拆出多条路线）；标注哪些点位支持玩家路障改道，并通过防堵死校验。
   - 空中路线（`isAirRoute: true`）沿航线直线飞行，无视地面路障与坑洞，须保证防空高台视野合理。
4. **波次与费用节奏**：
   - 逐批写清 `enemyId`、`routeId`、`startTime`、`count`、`interval` 及战术压力。
   - **费用口径**：关卡默认每秒回复 `1` 点部署费用（`DEFAULT_COST_REGEN_PER_SEC = 1`，见 [stageRules.ts](../../src/data/stageRules.ts)）；仅当机制强需要时填写 `costRegenPerSec` 并在设计文档中写清原因。突袭的费用倍率基于该关回复速率计算。
   - 写明开局拿费窗口、压力爬升、波次峰值、喘息换防与收尾时间；首领出场前留足预警和对应准备窗口。
5. **候选解法、突袭与剧情/音频锚点**：
   - 尽量提供至少 1 套常规参考解与 1 套替代/边界思路，说明各特殊格与装置的实际博弈价值。
   - 每关配置明确的突袭词条 `challengeRule`（能真正改变布防或节奏，而非纯无聊加血）。
   - 预留剧场挂载 `beforeScriptId` / `afterScriptId`（或纯剧情关 `isStoryOnly: true` + `storyScriptId`）；Boss 关正确标注 `isBossStage: true` 并对齐敌方 `exclusiveBgm`。

### 2.3 现有战场渲染与素材提需口径
- **当前战场渲染体系**：战场由 `7 种瓦片贴图平铺 + src/assets/maps/traits/<trait>/ 地形特性叠加 + src/assets/maps/devices/<device>/ 装置道具` 拼装而成，**工程内没有逐关独立整张战场背景图层**（详情见 [chapter2-art-brief.md](../chapter2-art-brief.md) §1）。
- **素材提需格式**：写清「关卡 ID、资源 ID、用途、尺寸/视角、状态差分（闲置/冷却/触发/破防等）、触发时机、跨关复用范围、优先级、32–64px 同屏辨识度验收」。游戏数值由点击详情弹窗展示，严禁烙印进图片。

### 2.4 跨章入口与各玩法类型挂载
- 主线关汇入 `MAIN_STAGES`（[stages.ts](../../src/data/stages.ts)）并在 [campaignChapters.ts](../../src/data/campaignChapters.ts) 检查章节封面与跨章“下一关”跳转（如 `1-10 -> 2-1`）。
- 故事集走 [sideStories.ts](../../src/data/sideStories.ts)，无尽剿灭走 [endlessStages.ts](../../src/data/endlessStages.ts)，注意其各自解锁条件、波次模板与结算奖励结构。

---

## 3. 关键代码路径与参考样例

- **关卡数据与规则**：[stages.ts](../../src/data/stages.ts) · [chapter1Stages.ts](../../src/data/chapter1Stages.ts) · [chapter2Stages.ts](../../src/data/chapter2Stages.ts) · [campaignChapters.ts](../../src/data/campaignChapters.ts) · [largeSandboxStages.ts](../../src/data/largeSandboxStages.ts) · [endlessStages.ts](../../src/data/endlessStages.ts) · [sideStories.ts](../../src/data/sideStories.ts) · [stageEditor.ts](../../src/data/stageEditor.ts) · [stageRules.ts](../../src/data/stageRules.ts)
- **测试参考**：[chapter1Redesign.test.ts](../../src/data/__tests__/chapter1Redesign.test.ts) · [chapter2Stages.test.ts](../../src/data/__tests__/chapter2Stages.test.ts)
- **文档与交付范例**：[chapter1-redesign.md](../stages/chapter1-redesign.md) · [chapter2-redesign.md](../stages/chapter2-redesign.md) · [chapter2-stage-delivery-report.md](../chapter2-stage-delivery-report.md) · [chapter2-art-brief.md](../chapter2-art-brief.md)

---

## 4. 跨专项协同约定

1. **与剧情编辑对齐**：核对关卡地貌、装置名字（需符合世界观命名）、Boss 出场关序、剧场脚本 ID 与跨章悬念。
2. **与敌人 Agent 对齐**：若某敌人先以契约实现在关卡中验证，须显式写明 ID 与关键机关耦合契约（参考 [chapter2Enemies.ts](../../src/data/chapter2Enemies.ts) 顶部契约注释）。
3. **与美术/动骨对齐**：先给玩法向素材需求草表，标明复用最省方案与必须独立的 P0 视觉区分点（如沸油 vs 灼烧色差）。

---

## 5. 验收清单与交付要求

1. **校验与自动化通关**：`validateStageDef` 全数通过；每道新增或大改关卡必须在 Vitest 中跑通**零漏参考解自动化战斗模拟**（使用进度对应合理阵容与练度）及边界断言（路障防堵死、奖励规范、锚点存在性、Boss 标记等）。
2. **工程门禁**：跑通 [协作总纲 §6](./README.md#6-统一工程验收门禁) 全部 5 条命令。
3. **游戏内实机验证**：
   - 开场路线轨迹预演播放与跳过、暂停不走表。
   - 路障放置与防堵死提示、空中航线可视化与拦截。
   - 特殊地块点击详情、装置激活/冷却/联动效果、战斗不同窗口尺寸下格子点击与缩略图可读性。
   - 选关相册页、突袭切换、战前/战后剧场衔接、首通奖励与跨关“下一关”按钮。
4. **交付输出**：将逐关设计说明、纯玩法美术需求表与交付报告落入 `docs/` 并提交 Git，聊天窗口按 [标准交付回传模板](./README.md#72-专项-agent-标准交付回传模板) 汇报。
