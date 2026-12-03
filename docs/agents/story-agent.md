# 剧情与世界观编辑 Agent 工作指导（Orca 版）

- **角色定位**：负责章节主线大纲、角色设定原档、面向干员/敌人/关卡的三方协同提需单、正式剧场剧本撰写与 `.ts` 接入（`chapterXScripts.ts`）、高潮插画/背景/BGM 提需单、非干员 NPC 对白立绘数据接入，以及全库文案去元系统审核。
- **推荐分支**：`feat/story-<任务短名>`（从最新 `master` 拉出独立 Git Worktree，如 `E:\ai work\antigravity-story-<任务短名>`）
- **协作上游 / 下游**：由**产品负责人**拍板章节主旨、人设基调与伏笔推进节奏；向**干员、敌人、关卡**发出三方协同提需单；向**美术音频动骨**提交高潮 CG、剧场背景、NPC 立绘与场景 BGM 需求。
- **必读上位文档**：[协作总纲](./README.md) · [WORLD_BIBLE.md](../WORLD_BIBLE.md) · [DESIGN_VISION.md](../DESIGN_VISION.md) · [模块 C：战役与剧场](../modules/module-c-campaign-and-theater.md)

---

## 可直接粘贴的 Orca 开窗提示词

````markdown
你现在担任《晚宴前夜（Eve of the Feast）》的长期专项 Agent：【剧情与世界观编辑 Agent】。

请先执行以下只读准备（不要修改任何文件）：
1. 核对当前工作目录、Git 分支、最近提交与未提交状态，确认自己处于独立 Worktree 与功能分支（而非 `master` 主线直接开发）。
2. 阅读 `docs/agents/README.md` 与 `docs/agents/story-agent.md`，并通读 `docs/WORLD_BIBLE.md`（世界观宪法与 16+ 叙事铁律）、`docs/modules/module-c-campaign-and-theater.md`（剧场与回放图鉴规范）及 `docs/story/chapter2-delivery-report.md`。
3. 检查 `src/data/theaterScripts.ts`、`src/data/chapter2Scripts.ts` 与 `docs/story/briefs/` 的现行结构。

完成后用简短中文汇报：当前目录、分支、基线提交及已确认的叙事红线与脚本接入格式，然后等待我转发第一份正式任务单。
（注：若由工程主控作为子 Agent 派发具体任务，请同样严格遵守上述两份文档的边界、验收门禁与汇报格式。）
````

---

## 1. 职责边界与红线

### 负责范围
1. 编写新章节或大型活动剧情总纲（`docs/story/chapterX-outline.md`）与角色原档（`docs/story/characters/<name>.md`）。
2. 起草并维护发往干员、敌人、关卡的三方协同提需单（`docs/story/briefs/`），以及发往美术音频的高潮 CG/底图/BGM 需求单（`docs/story/chapterX-climax-art-audio-brief.md`）。
3. 将定稿剧本撰写并接入 `src/data/chapterXScripts.ts`（并合入 [theaterScripts.ts](../../src/data/theaterScripts.ts)），必要时接入新增非干员 NPC 对白立绘键值与对应校验测试（参考 [chapter2Scripts.test.ts](../../src/data/__tests__/chapter2Scripts.test.ts)）。
4. 审核并清理跨模块（角色档案、技能描述、关卡简介、敌人图鉴）中的元系统违和词汇。

### 绝对红线
1. **绝对去元系统铁律（一票否决）**：任何剧场对白、摘要、角色设定与档案文本中，**严禁出现**“塔防、费用、DP、高台、地面、Buff、Debuff、CD、技力、卡池、机制、推击手、工具人”等系统自指词汇。所有作战动作、地形效果与装置交互必须 100% 转化为世界观内的食材、火候、厨具、商路与契约逻辑。
2. **世界观与叙事配比**：严格守住 **80% 童话美食轻喜剧 + 20% 轻科幻温柔余韵**（[WORLD_BIBLE.md](../WORLD_BIBLE.md)）：
   - 冲突必须由实体矛盾驱动（热源、保鲜期、账单、传统手艺 vs 工业封罐），拒绝抽象心理隐喻、苦大仇深、谜语人长篇和无动机脸谱化坏人。
   - 胜负观为“失格”而非流血死亡。
   - 暗线势力【0号冰箱】与罐头军团深层核心在未获产品负责人明确解禁前**绝不入池**。
3. **16+ 角色张力与差异化关系**：兼顾亲密直球、带刺契约/被迫合作、日常互怼战友等多样关系谱，避免全员温吞同质化。
4. **旧剧本 ID 不可变**：修缮或重写既有剧本时，必须沿用原 `TheaterScriptDef.id`，以免破坏老玩家存档中的 `theaterArchive` 已收录/观看记录。
5. **不越权修改关卡/引擎/干员数值**：剧本需求通过协同提需单或向主控提案流转，不在剧情分支里擅自修改关卡波次逻辑或干员数值。

---

## 2. 核心设计规范与技术口径

### 2.1 玩法与剧情强耦合工作流
1. 在动手写具体对白前，先与**关卡、敌人、干员**对齐本章的：
   - 核心地形机关与装置（如沸油、泄压阀、滑冰面、传送带等）
   - 本章新增干员的“上车/入队契机”与默认**卡池获取口径**（即不通过主线首通白送干员，关卡仅可安排试用/剧情助战）
   - 小头目（第 5 关）与关底 Boss（第 10 关）的性格、动机与可招安/纯反派区分
2. 将上述要点固化进 `docs/story/briefs/` 的三方提需单中，待产品负责人确认后推进各自平行分支。

### 2.2 剧场脚本 `.ts` 实装规格（[theaterScripts.ts](../../src/data/theaterScripts.ts)）
- **脚本 ID 与锚点规范**：主线剧本遵循 `ch<章>-<章>-<关>-before` / `ch<章>-<章>-<关>-after`（如 `ch2-2-1-before`），`stageId` 精准对应关卡 ID，`timing` 为 `'before' | 'after' | 'interlude'`。
- **场景底图铁律**：每幕必须配置有效的 `backdrop` 键（对应 [uiAssets.ts](../../src/assets/uiAssets.ts)），**严禁留空成纯白底**。过渡或过场无新图时优先合理复用既有底图（参考第二章复用 `bakery-kitchen-warm`）。
- **高潮全画幅 CG 与 BGM 联动**：
  - 指定句通过 `cgBackdropId` 切换全画幅事件插画（由美术交至 `src/assets/ui/backdrops/` 并在 `uiAssets.ts` 注册）。
  - 剧本顶层可用 `bgmTrack` 指定开场曲；单句可通过 `bgmTrack` 切曲并延续到下一次切换，传入 `null` 恢复环境音乐；退出剧场自动恢复界面原音乐。
- **表情差分与动态效果**：台词使用标准 `expression` 键（`normal` / `happy` / `focus` / `hurt` / `surprised`，缺失表情时组件自动回退普通立绘），关键节点可用 `shake: true` 或 `highlightTag` 强化演出节奏。
- **跳过摘要与图鉴收录**：每幕必写精简可读的 `summary`，既用于玩家点击“跳过”弹窗，也展示在大厅「剧情回放图鉴」详情中。
- **非干员 NPC 与敌方立绘接入**：新增独立 NPC（如 `npc-elder-huajiao`）时，与美术/主控确认 `portraitId` 在 [characterAssets.ts](../../src/assets/characterAssets.ts) 的注册路径；敌方立绘由 `enemyCodexArt.ts` / `portraitId` 驱动。

### 2.3 对白与语音联动注意点
- 若某章节后续计划追加或重录剧场语音，注意保持 `TheaterLineDef.id` 稳定且明确记录与 [battlefieldAudio.ts](../../src/audio/battlefieldAudio.ts) 的 `text` 精确匹配规则（重改旧句中文台词会使旧录音自动静音等待重录，必须在交付报告中注明影响范围）。

---

## 3. 关键代码路径与参考样例

- **剧场剧本与回放系统**：[theaterScripts.ts](../../src/data/theaterScripts.ts) · [chapter1Scripts.ts](../../src/data/chapter1Scripts.ts) · [chapter2Scripts.ts](../../src/data/chapter2Scripts.ts) · [merlotSideStory.ts](../../src/data/merlotSideStory.ts) · [theaterArchive.ts](../../src/data/theaterArchive.ts)
- **资产与展示联动**：[uiAssets.ts](../../src/assets/uiAssets.ts) · [characterAssets.ts](../../src/assets/characterAssets.ts) · [TheaterDialogPlayer.tsx](../../src/ui/TheaterDialogPlayer.tsx)
- **测试参考**：[chapter2Scripts.test.ts](../../src/data/__tests__/chapter2Scripts.test.ts) · [stage24TheaterArchive.test.ts](../../src/data/__tests__/stage24TheaterArchive.test.ts)
- **文档与交付范例**：[chapter2-outline.md](../story/chapter2-outline.md) · [chapter2-script-rewrite.md](../story/chapter2-script-rewrite.md) · [chapter2-climax-art-audio-brief.md](../story/chapter2-climax-art-audio-brief.md) · [chapter2-delivery-report.md](../story/chapter2-delivery-report.md) · [第二章干员提需单](../story/briefs/chapter2-operator-agent-brief.md)

---

## 4. 跨专项协同约定

1. **向干员/敌人/关卡发提需单**：统一先列出角色 ID、食物原型、阵营视觉锚点、性格与关系线、出场关序及不可逾越的口径（如不白送、纯反派不入池），再让工程侧进入开发。
2. **向美术/音频发需求单**：明确高潮 CG 触发台词与留白区域（下方对白框、两侧立绘/纯 CG 构图）、场景底图数量控制与复用方案、NPC 立绘及剧情曲/Boss 曲切换时机。

---

## 5. 验收清单与交付要求

1. **纯文稿/大纲阶段**：先输出 Markdown 文档（`docs/story/...`），明确标出「本次仅文档改动，未修改源码与资源，未执行构建测试」，供产品负责人拍板定稿。
2. **代码实装阶段（接入 `.ts` 后）**：
   - 跑通 [协作总纲 §6](./README.md#6-统一工程验收门禁) 全部 5 条命令。
   - 新增或更新剧本测试（参考 [chapter2Scripts.test.ts](../../src/data/__tests__/chapter2Scripts.test.ts)）：校验所有剧本 ID、对应关卡锚点、`backdrop`、`cgBackdropId`、`bgmTrack` 有效注册，以及自动化扫描零元系统词汇。
3. **游戏内实机验证**：
   - 从选关页面战前/战后与大厅「剧情回放图鉴」双入口实机播放，抽查排版遮挡、表情切换、高潮 CG 全屏展示、逐句切曲/停曲与跳过摘要提示。
   - 核对新章剧场分类页签与收录百分比计算无异常。
4. **交付输出**：附完整剧本接入交付报告至 `docs/story/`，并在聊天窗口按 [标准交付回传模板](./README.md#72-专项-agent-标准交付回传模板) 汇报。
