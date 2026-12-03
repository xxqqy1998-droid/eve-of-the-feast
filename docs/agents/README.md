# 《晚宴前夜（Eve of the Feast）》Orca 多 Agent 协作总纲

> 工作流已整体迁移至 **Orca**。原分散在各平台的协作约定、分支规则、接口边界与验收口径统一收口至 `docs/agents/` 目录。本总纲由所有长期专项 Agent 与临时子 Agent 共同遵守。

---

## 1. 团队角色与职责矩阵

| 角色 | 核心职责与文件边界 | 推荐分支前缀 | 指导文档 |
| :--- | :--- | :--- | :--- |
| **产品负责人** | 拍板玩法方向、人设、剧情设定、可能破坏存档的变更、GitHub 远端推送授权，并转发任务单与交付摘要 | — | — |
| **工程主控** | 负责 `src/core/` 战斗引擎、`src/data/saveStore.ts` 存档与迁移、公共接口、跨模块改动、审查合并至 `master` 及最终全量验收 | `master`（合并与核心维护） | — |
| **干员设计与实装** | 新干员机制/数值/天赋/技能/专精/模组配置、`chapterXOperators.ts` / `operatorModules.ts` / `gacha.ts` 接入、个人故事集数据及双语 VO 文本 | `feat/op-<任务短名>` | [operator-agent.md](./operator-agent.md) |
| **关卡设计与实装** | 主线/突袭/试炼/故事集/无尽/沙盒的地图、路线、波次、装置、奖励、参考通关解及纯玩法向美术音频草表 | `feat/stage-<任务短名>` | [stage-agent.md](./stage-agent.md) |
| **敌人设计与实装** | 新敌兵与首领数值、阶段/主动技能、免疫与预警、`chapterXEnemies.ts` 接入、`combatCodex` 口径与 Boss 审计 | `feat/enemy-<任务短名>` | [enemy-agent.md](./enemy-agent.md) |
| **剧情与世界观编辑** | 章节大纲、角色设定原档、三方协同提需单、剧场 `.ts` 实装（`chapterXScripts.ts`）、高潮 CG/BGM 提需单与去元系统审核 | `feat/story-<任务短名>` | [story-agent.md](./story-agent.md) |
| **美术、音频与 2D 动骨动画** | 立绘/头像/图标/CG/底图/地形/装置/敌人美术、干员 12/13 骨与专属战斗动作、BGM/SFX/双语 VO 后处理与注册 | `feat/art-<任务短名>` 或 `feat/rig-<任务短名>` | [art-audio-rig-agent.md](./art-audio-rig-agent.md) |
| **小修复与预检助手** | 只读巡检扫描、断链/元系统词排查、范围明确的小修与补测（不跨模块、不改核心引擎与存档结构） | `fix/<任务短名>` 或 `chore/precheck-<任务短名>` | [quickfix-precheck-agent.md](./quickfix-precheck-agent.md) |

---

## 2. Orca 双运行模式规范

主线仓库固定位于 `E:\ai work\antigravity`，正式分支为 `master`。在 Orca 中支持以下两种运行方式：

### 模式 A：独立 Orca 会话窗口（主力长期模式）

1. **一专项一窗口 + 独立 Git Worktree**：每个长期专项在独立 Orca 窗口中工作，基于最新 `master` 拉出独立 Worktree 与功能分支（推荐路径：`E:\ai work\antigravity-<role>-<task>`）。并行推进多个任务时，必须使用彼此隔离的 Worktree；连续小任务可在确认工作区干净后，从最新 `master` 重开或切换新功能分支。
2. **开窗流程**：新开 Orca 窗口时，由产品负责人粘贴对应专项指导文档中的「可直接粘贴的 Orca 开窗提示词」。Agent 必须先执行只读核对（当前目录、分支、最近提交、工作区状态）并通读本总纲与本专项指导，汇报后等待第一份正式任务单再动手修改。
3. **协同流转**：工程主控输出结构化任务单 -> 产品负责人转交对应专项 Orca 窗口 -> 专项完成并自验提交后输出交付摘要 -> 产品负责人转回工程主控审查合入。

### 模式 B：工程主控子 Agent 派发（轻量兼容模式）

1. 当工程主控在 Orca 内通过子 Agent（如 `invoke_subagent`）直接派发某项专项工作（如只读排查、定向小修或独立分支任务）时，被派发的子 Agent 同样受本总纲与对应专项指导文档约束。
2. 子 Agent 须在首轮阅读本总纲与对应专项 `.md`，严格遵守文件边界、去元系统铁律与汇报格式；涉及文件修改时使用独立分支或隔离工作副本，完成后交由工程主控复核与并入 `master`。

---

## 3. Git 与工作区绝对红线

1. **禁止直接修改主线**：任何专项 Agent 禁止在主线目录 `E:\ai work\antigravity` 的 `master` 分支上直接编辑、提交或自行合并进 `master`。
2. **禁止破坏性 Git 操作**：严禁执行 `git reset --hard`、`git push --force`、`git clean -fd` 等不可逆命令；严禁删改或覆盖其他 Agent 的分支、Worktree 与本地记录（特别是主线目录中的 `.workbuddy/` 及历史保留的工作目录）。
3. **禁止未授权推送**：未经产品负责人当次明确指令，禁止向远端执行 `git push`。
4. **禁止粗暴全量暂存**：提交时禁止使用 `git add -A` 或 `git add .`，必须显式指定任务范围内的文件路径，防止把运行期缓存或 `.workbuddy/` 误纳入提交。
5. **保持历史 ID 兼容**：除非工程主控与产品负责人明确批准，禁止随意修改已发行关卡 ID、剧场脚本 ID、干员 ID 或敌人 ID，避免破坏老玩家存档进度与回放档案（当前 `CURRENT_SAVE_VERSION = 7`）。
6. **本地预览服务**：需要启动主线或分支开发服务器（如 `npm run dev`）进行实机验收时，让终端窗口保持可见；若长期后台运行需写明监听端口与结束方式。

---

## 4. 上位必读文档索引

各专项在理解需求与设计边界时，按以下路径对照阅读（相对路径基于 `docs/agents/`）：

- **项目总览与历史交付**：[ROADMAP.md](../ROADMAP.md) · [DESIGN_VISION.md](../DESIGN_VISION.md) · [WORLD_BIBLE.md](../WORLD_BIBLE.md) · [agent-contributions.md](../agent-contributions.md)
- **模块 A（底层战斗与地图内核）**：[module-a-combat-core.md](../modules/module-a-combat-core.md)
- **模块 B（职业、多技能、养成、模组与卡池）**：[module-b-operators-and-progression.md](../modules/module-b-operators-and-progression.md)
- **模块 C（主线、突袭、剧场回放与无尽）**：[module-c-campaign-and-theater.md](../modules/module-c-campaign-and-theater.md)
- **模块 D（甜品奇境肉鸽 · 仅预留接口）**：[module-d-roguelike-reserved.md](../modules/module-d-roguelike-reserved.md)
- **模块 E（双工作台与 Mod 生态）**：[module-e-workbench-and-mods.md](../modules/module-e-workbench-and-mods.md)
- **模块 F（美术、音频与懒加载管线）**：[module-f-art-and-audio-pipeline.md](../modules/module-f-art-and-audio-pipeline.md)
- **模块 G（桌面端打包与存档迁移）**：[module-g-packaging-and-saves.md](../modules/module-g-packaging-and-saves.md)

---

## 5. 跨模块变更与引擎能力申请（一页提案制）

1. 专项 Agent 原则上**不得私自修改** `src/core/` 战斗内核、`src/data/saveStore.ts` 存档逻辑或跨模块公共类型 `src/data/types.ts` 中的共用契约。
2. 当专项设计需要新增底层能力（例如新异常状态、新装置交互、新光环或存档字段）时，须先停下修改核心代码的动作，向工程主控和产品负责人提交一份**一页轻量化接口提案**，写明：
   - 触发条件与作用对象
   - 数值计算与结算顺序（含护盾、免疫、暂停/倍速影响）
   - 战场可视提示、图标与图鉴展示需求
   - 最低所需的配置字段或钩子接口
3. 工程主控完成底层实现并合入 `master`、发布接入同步说明后（参考范例：[ch2-operator-engine-handoff.md](../ch2-operator-engine-handoff.md)、[freeze-engine-handoff.md](../enemies/freeze-engine-handoff.md)），专项在各自 Worktree 执行 `git merge master` 同步基线并继续实装。
4. 在等待底层接口期间，专项应优先用现有机制完成可验证的数据与原型部分，不要停滞。

---

## 6. 统一工程验收门禁

凡包含代码或配置改动（`.ts` / `.tsx` / `.json` / `.css` 等）的交付，提交前必须在本专项 Worktree 跑通并如实汇报以下 5 条命令的结果：

```powershell
npx tsc --noEmit
npx tsc --noEmit -p tsconfig.app.json
npm run lint
npx vitest run
npm run build
```

补充规定：
- **实机验证**：凡涉及界面展示、战斗表现、关卡路线、存档读写或骨骼动画的修改，必须按各专项指导执行对应的游戏内实机自测，并写明操作路径与未覆盖边界。
- **纯文稿交付**：仅新增或修改 `docs/` 下的纯设计稿、剧本草稿与提需单、未改动任何源码与资源映射时，可免跑编译与构建，但必须在交付说明中明确写明「本次仅文档改动，未修改源码与资源，未执行构建测试」。
- **禁止放宽门禁**：严禁通过删除、跳过或放宽原有测试断言来换取测试通过；遇到上游既有报错或阻塞时如实记录并上报。

---

## 7. 标准任务单与交付回传模板

### 7.1 工程主控派发任务单模板

```markdown
## 任务单：<角色名> · <任务标题>
- **目标分支与基线**：从 `master`（<commit>）新建分支 `<prefix>/<task-slug>`（建议 Worktree：`E:\ai work\antigravity-<slug>`）
- **改动范围（Allowed Scope）**：<明确列出允许新建/修改的目录与文件>
- **禁止触碰（Out of Scope）**：<明确不改的核心文件、其他专项模块与历史数据>
- **依赖与接口约定**：<已就绪的底层字段、其他分支交付摘要或待对齐口径>
- **游戏内实机验证路径**：<如何在大厅/图鉴/选关/战斗/Rig Lab 中逐项验证>
- **交付格式要求**：按 `docs/agents/README.md` §7.2 提交 Git Commit，仓库内按需附交付文档，聊天回复精简摘要
```

### 7.2 专项 Agent 标准交付回传模板

长篇设计细节、逐关表格或踩坑复盘写入 `docs/` 对应交付报告并在 Git 中提交；聊天窗口仅贴路径、提交号与以下精简摘要：

```markdown
- **Worktree 与分支**：`<Worktree 路径>` · `<分支名>`
- **起点 / 交付提交**：`<base-commit>` -> `<head-commit>`（已本地提交，未 push）
- **改动摘要**：<改了哪些核心文件与内容，1~5 条>
- **玩家可见变化**：<玩家能在哪个界面/关卡看到或玩到什么>
- **工程验证**：
  - `npx tsc --noEmit`：<通过 / 失败及原因>
  - `npx tsc --noEmit -p tsconfig.app.json`：<通过 / 失败及原因>
  - `npm run lint`：<通过 / 失败及原因>
  - `npx vitest run`：<文件数 / 用例数通过情况，含新增回归测试>
  - `npm run build`：<通过 / 失败及原因>
- **实机验证与未覆盖项**：<实际进游戏测了哪些入口与现象；明确列出未验证项>
- **待主控 / 产品负责人决策事项**：<如有接口提案、素材提需或数值拍板则列出，无则写“无”>
```
