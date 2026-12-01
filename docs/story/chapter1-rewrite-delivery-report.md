# 第一章剧本重写、角色档案与高潮 CG/BGM 集成交付报告

> **交付分支**：`story/ch1-script-rewrite`（独立 worktree：`E:\ai work\antigravity-story-ch1`）  
> **起点提交**：`a681a0e`（`master` 未做任何修改）  
> **合并目标**：供 **工程主控 Agent** 审阅并合并至 `master`

---

## 一、本次交付内容总览

### 1. 第一章剧本全面重写与断层补全（20 幕完整剧场）
- **文件**：[chapter1Scripts.ts](../../src/data/chapter1Scripts.ts)、[chapter1Stages.ts](../../src/data/chapter1Stages.ts)、[chapter1-script-rewrite.md](./chapter1-script-rewrite.md)
- **改动要点**：
  - 将原先每幕仅 2~4 句、偏书面汇报的台本全面重写为**口语化、有来回交锋与生活烟火气**的对话演出，全章补齐 `1-1` ~ `1-10` 战前/战后共 **20 幕**。
  - 补全此前缺失的 `stage-1-4` 战前、`stage-1-6` 战前/战后、`stage-1-8` 战前、`stage-1-9` 战前/战后脚本绑定。
  - 修复穿帮：`焦糖·布丁` 统一为 `布丁·千层盾`；补全 `1-8` 战后摘要；在 `1-8` 战后明确缴获《区域封装计划表》；理清「泛黄旧笔记本（菜谱）」与「祖传旧工牌」双信物线索。
  - 重写 `1-10` 战后前往第二章（香辛炽邦）的四重现实动机：**陆路糖料断供 + 运河修复期（店面即将歇业）+ 绯椒熟路与商行高价护卫委托 + 旧工牌对炽邦地热编号共振**。

### 2. 第一章 4 名核心角色独立设定档案
- **目录**：`docs/story/characters/`
  - [sera.md](./characters/sera.md)（汐盐·焦浪 `op-sera`）
  - [cayenne.md](./characters/cayenne.md)（绯椒·炙刃 `op-cayenne`）
  - [ringpull.md](./characters/ringpull.md)（「拉环」`enemy-boss-ringpull`）
  - [canele.md](./characters/canele.md)（「白锡女爵·卡娜蕾」`enemy-boss-canele`）
- 包含性格反差、去脸谱化口语习惯、背景经历，以及含**未出场伏笔人物**（如「锚钩」海胆、「珍珠算盘」蛎皇、「赤铁」花椒长老、「焦糖公爵」布里欧、「高压釜统领」萨拉米）的关系网。

### 3. 高潮专用单幅 CG 按台词节点全画幅插入（3 幅）
- **素材路径**：`src/assets/ui/backdrops/`
  - `cg_ch1_ringpull_fireworks.webp` → `ch1-1-5-before` 第 3~4 句（拉环吹口哨初登场）
  - `cg_ch1_cayenne_tasting.webp` → `ch1-1-7-after` 第 3~5 句（绯椒甜辣试菜名场面）
  - `cg_ch1_canele_border.webp` → `ch1-1-10-before` 第 3~4 句（白锡女爵·卡娜蕾踏出霜雾自我介绍）
- **展示架构**（[types.ts](../../src/data/types.ts)、[TheaterDialogPlayer.tsx](../../src/ui/TheaterDialogPlayer.tsx)）：
  - `TheaterLineDef` 新增 `cgBackdropId?: string` 与 `bgmTrack?: string | null`：平时保持标准场景背景（如 `freight-yard-dusk`、`bakery-kitchen-warm`、`frost-border-gate`）与立绘对话，触发到对应高潮台词时隐藏立绘并以 `object-contain` + 氛围虚化边缘衬底全画幅铺满剧场视口（不裁切头部与构图）。

### 4. 敌方专属 BGM 与剧情高潮逐句 BGM 架构接入（申请并入 `master` 基础架构）
- **架构改动**：
  - [types.ts](../../src/data/types.ts)：`EnemyDef` 新增可选 `exclusiveBgm?: string`；`TheaterScriptDef` 与 `TheaterLineDef` 支持 `bgmTrack`。
  - [chapter1Enemies.ts](../../src/data/chapter1Enemies.ts)：为 `enemy-boss-ringpull` 绑定 `bgm_boss_ringpull`，为 `enemy-boss-canele` 绑定 `bgm_boss_canele`。
  - [SoundManager.ts](../../src/audio/SoundManager.ts)：新增 `registerNamedBgmTrack`、基础/覆盖双层 BGM 管理（`setBgmScene` + `setBgmOverride` / `clearBgmOverride`），确保剧场逐句高潮切曲与页面主场景切曲互不踩踏。
  - [stageBgm.ts](../../src/audio/stageBgm.ts) & [App.tsx](../../src/App.tsx)：进入战斗自动解析敌方专属 BGM；在过关后打开战后剧场或点击「继续下一关作战」进入下一关 AVG（`pendingPreBattle` / `activePostScriptId` / `activeStoryNode`）时，自动切回舒缓场景 BGM，停止上一关战斗/Boss 专属曲。
  - [TheaterDialogPlayer.tsx](../../src/ui/TheaterDialogPlayer.tsx)：通过 `resolveEffectiveLineBgmTrack` 按行触发高潮曲（如 `ch1-1-5-before` 在拉环登场句切入 `bgm_boss_ringpull`、`ch1-1-8-after` 在计划表揭晓句切入 `bgm_theater_tension`、`ch1-1-10-before` 在卡娜蕾登场 CG 句切入 `bgm_theater_tension`），退出剧场自动清除覆盖。
- **音频落盘与注册**：`bgm_boss_ringpull.mp3`、`bgm_boss_canele.mp3`、`bgm_theater_tension.mp3` 已落盘至 `src/assets/audio/bgm/` 并于 [defaultBgmPack.ts](../../src/audio/defaultBgmPack.ts) 完成注册。

---

## 二、自动化验收记录（在 `E:\ai work\antigravity-story-ch1` 实测）

| 检查项 | 命令 | 结果 |
| :--- | :--- | :--- |
| **自动化测试** | `npm test` | **32 个测试文件、318 条测试全部通过**（含 [enemyExclusiveBgm.test.ts](../../src/audio/__tests__/enemyExclusiveBgm.test.ts) 5/5、[chapter1Data.test.ts](../../src/data/__tests__/chapter1Data.test.ts) 13/13、[chapter1Redesign.test.ts](../../src/data/__tests__/chapter1Redesign.test.ts) 20/20、[stage24TheaterArchive.test.ts](../../src/data/__tests__/stage24TheaterArchive.test.ts) 15/15、[wave2Views.test.ts](../../src/ui/__tests__/wave2Views.test.ts) 12/12） |
| **类型检查** | `npx tsc --noEmit` | **0 报错** |
| **代码规范** | `npm run lint` (`oxlint`) | **0 警告、0 报错**（145 files） |
| **生产构建** | `npm run build` | **构建成功**（`tsc -b && vite build`，`built in 2.05s`，3 张 CG 与 3 首 BGM 均已正确打包） |

---

## 三、给工程主控 Agent 的合并提示

- `master` 分支保持纯净未动，所有变更均已提交在独立分支 `story/ch1-script-rewrite`。
- 请工程主控 Agent 审阅 `EnemyDef.exclusiveBgm`、`TheaterScriptDef.bgmTrack`、`SoundManager.registerNamedBgmTrack` 与 `resolveStageBgm` 的基础架构改动后，执行将 `story/ch1-script-rewrite` 合并至 `master`。

## 四、主线集成记录

- 关卡可通过 `StageDef.bgmTrack` 指定战斗曲，优先于敌人主题。原通用首领曲《锡门前的对峙》继续作为缺省首领曲，剧场退出和摘要阶段恢复所在界面的音乐。
- 三幅插画在标题和对白之间完整展示。加载期间沿用普通场景与立绘。第一章已有的 14 个剧本编号保留，通关后还可回放新补的 6 幕。
- 第一版 10 句中日录音的文本已全部改写。旧录音保留，现行对白先用字幕，战斗语音继续沿用。
