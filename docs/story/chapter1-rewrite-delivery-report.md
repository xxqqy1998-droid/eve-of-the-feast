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

### 3. 高潮专用单幅 CG 接入（3 幅）
- **素材路径**：`src/assets/ui/backdrops/`
  - `cg_ch1_ringpull_fireworks.webp` → 绑定 `ch1-1-5-before`（1-5 拉环初登场）
  - `cg_ch1_cayenne_tasting.webp` → 绑定 `ch1-1-7-after`（1-7 绯椒甜辣试菜名场面）
  - `cg_ch1_canele_border.webp` → 绑定 `ch1-1-10-before`（1-10 白锡女爵登场）
- **注册与懒加载**：已在 [uiAssets.ts](../../src/assets/uiAssets.ts) 的 `THEATER_BACKDROP_LOADERS` 中注册。

### 4. 敌方专属 BGM 与剧情高潮 BGM 架构接入（申请并入 `master` 基础架构）
- **架构改动**：
  - [types.ts](../../src/data/types.ts)：`EnemyDef` 新增可选 `exclusiveBgm?: string`；`TheaterScriptDef` 新增可选 `bgmTrack?: string`。
  - [chapter1Enemies.ts](../../src/data/chapter1Enemies.ts)：为 `enemy-boss-ringpull` 绑定 `bgm_boss_ringpull`，为 `enemy-boss-canele` 绑定 `bgm_boss_canele`。
  - [SoundManager.ts](../../src/audio/SoundManager.ts)：新增 `registerNamedBgmTrack` 与 `setBgmScene(scene, trackKey)`，支持按命名音轨切曲并在未注册时优雅回退至默认 `'boss'` / `'battle'` 音轨。
  - [stageBgm.ts](../../src/audio/stageBgm.ts) & [App.tsx](../../src/App.tsx)：进入战斗时自动解析敌方专属 BGM 并切换。
  - [TheaterDialogPlayer.tsx](../../src/ui/TheaterDialogPlayer.tsx)：支持播放 `script.bgmTrack` 并在关闭剧场时恢复原 BGM（已绑定至 `ch1-1-8-after` 与 `ch1-1-10-before`）。
- **音频落盘与注册**：`bgm_boss_ringpull.mp3`、`bgm_boss_canele.mp3`、`bgm_theater_tension.mp3` 已落盘至 `src/assets/audio/bgm/` 并于 [defaultBgmPack.ts](../../src/audio/defaultBgmPack.ts) 完成注册。

---

## 二、自动化验收记录（在 `E:\ai work\antigravity-story-ch1` 实测）

| 检查项 | 命令 | 结果 |
| :--- | :--- | :--- |
| **自动化测试** | `npm test` | **32 个测试文件、316 条测试全部通过**（含 [enemyExclusiveBgm.test.ts](../../src/audio/__tests__/enemyExclusiveBgm.test.ts) 3/3、[chapter1Data.test.ts](../../src/data/__tests__/chapter1Data.test.ts) 13/13、[chapter1Redesign.test.ts](../../src/data/__tests__/chapter1Redesign.test.ts) 20/20、[stage24TheaterArchive.test.ts](../../src/data/__tests__/stage24TheaterArchive.test.ts) 15/15） |
| **类型检查** | `npx tsc --noEmit` | **0 报错** |
| **代码规范** | `npm run lint` (`oxlint`) | **0 警告、0 报错**（145 files） |
| **生产构建** | `npm run build` | **构建成功**（`built in 2.92s`，3 张 CG 与 3 首 BGM 均已正确打包） |

---

## 三、给工程主控 Agent 的合并提示

- `master` 分支保持纯净未动，所有变更均已提交在独立分支 `story/ch1-script-rewrite`。
- 请工程主控 Agent 审阅 `EnemyDef.exclusiveBgm`、`TheaterScriptDef.bgmTrack`、`SoundManager.registerNamedBgmTrack` 与 `resolveStageBgm` 的基础架构改动后，执行将 `story/ch1-script-rewrite` 合并至 `master`。
