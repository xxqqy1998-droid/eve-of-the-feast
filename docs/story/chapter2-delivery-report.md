# 第二章剧情、高潮 CG/BGM 与花椒立绘集成交付报告

> **交付 Worktree / 分支**：`E:\ai work\antigravity-story-ch2`（`story/ch2-script-and-briefs`）  
> **同步基底**：已合并最新 `master`（含第二章 5 名新干员、`stage-2-1` ~ `stage-2-10` 关卡与敌方契约实装，提交 `3e0ce7a`）  
> **合并目标**：供 **工程主控 Agent** 审阅并合并至 `master`

---

## 一、本次实装内容总览

### 1. 第二章 20 幕正式剧场剧本与回放图鉴对接
- **核心文件**：[chapter2Scripts.ts](../../src/data/chapter2Scripts.ts)、[theaterScripts.ts](../../src/data/theaterScripts.ts)、[chapter2-script-rewrite.md](./chapter2-script-rewrite.md)
- **内容要点**：
  - 完整实装 **`ch2-2-1-before` ~ `ch2-2-10-after` 共 20 幕剧场**，一一对应 [chapter2Stages.ts](../../src/data/chapter2Stages.ts) 中 `stage-2-1` ~ `stage-2-10` 预留的 `beforeScriptId` / `afterScriptId` 锚点，自动进入大厅「剧情回放图鉴」第 2 章分类页签。
  - 老班底随行精简为 **泡芙·可颂** 与 **绯椒·炙刃**（汐盐·焦浪通过信条串场），聚焦塑造 **炙铜·茴香、蜜珀·姜花、琥珀·卡西、炽砂·库敏、脆釜·米莎** 五位第二章新干员、**「赤铁」花椒长老** 及关底纯粹反派 **「高压釜统领」萨拉米**。
  - 严守绝对去元系统红线：台词与摘要零玩法/系统术语，战斗掩护与地形机关全部以火候、厨具、花棚石台与古代青铜泄压阀等世界观叙事表达。
  - `2-10` 战后凭借《高温灭菌物流批号单》与汐盐急信双线并拢，正式引出第三章主线航向 **「发酵湿地」**（联动既有的 **醉酿·梅洛** 故事线），并保留 **姜花** 提及北方冷境中间人 **「白芍」** 的远期伏笔。

### 2. 第二章剧场底图、4 幅高潮单幅 CG 与花椒长老立绘接入
- **底图与 CG 注册**（[uiAssets.ts](../../src/assets/uiAssets.ts)、`src/assets/ui/backdrops/`）：
  - **6 张场景底图**：`spice-foothill-station`、`spice-charcoal-alley`、`spice-viaduct-rail`、`spice-herb-greenhouse`、`spice-sub-furnace`、`spice-main-furnace`（`2-3`/`2-4` 战后餐车夜灯直接复用现有 `bakery-kitchen-warm`）。
  - **4 幅按句触发的高潮全画幅 Event CG**：
    - `cg_ch2_anise_midnight`（`ch2-2-3-after` 第 3~5 句：茴香深夜松甲偷尝辣蜜可颂）
    - `cg_ch2_ginger_cooldown`（`ch2-2-6-after` 第 3~5 句：姜花 16+ 直球贴身降温）
    - `cg_ch2_ancient_resonance`（`ch2-2-8-after` 第 2~5 句：旧工牌冷蓝共鸣重启万味副炉古代泄压阀）
    - `cg_ch2_salami_autoclave`（`ch2-2-10-before` 第 1~2、4 句：萨拉米立于赤焰主炉祭坛宣布 121℃ 高压灭菌）
- **辅助 NPC 与敌方 SVG 占位兼容性增强**：
  - [characterAssets.ts](../../src/assets/characterAssets.ts) 注册 `'huajiao'` 立绘（`src/assets/characters/huajiao/portrait.webp`），并在 [TheaterDialogPlayer.tsx](../../src/ui/TheaterDialogPlayer.tsx) 扩充 `SpeakerStage`，使无编入干员/敌人图鉴的 `npc-elder-huajiao` 可通过 `portraitId: 'huajiao'` 正常显示全身立绘。
  - [ChibiAvatar.tsx](../../src/ui/ChibiAvatar.tsx) 为 `can_heat_shield`、`can_chili_rusher`、`can_steam_sentry`、`boss_salami` 补充机械罐头/压力釜占位 SVG 轮廓（后续正式敌方立绘交付后仍由 `OperatorPortrait` / 图鉴资源优先覆盖）。

### 3. 第二章专属 BGM 实装与逐句联动
- **音频落盘与注册**（`src/assets/audio/bgm/`、[defaultBgmPack.ts](../../src/audio/defaultBgmPack.ts)）：
  - 已从 `C:\Users\abc42\Desktop\甜品塔防_BGM` 迁入并注册 **`bgm_boss_salami.mp3`**（`2-10` 战前萨拉米登场 CG 曲 & `enemy-boss-salami.exclusiveBgm` 专属战曲）与 **`bgm_ch2_spice_fest.mp3`**（香辛炽邦集市与热闹场景剧场氛围曲）。
  - `2-5` 战前拉环登场句延续复用 **`bgm_boss_ringpull`**，`2-8` 古代广播及 `2-10` 战后收尾延续复用 **`bgm_theater_tension`**；退出剧场或切入作战均由现有双层 BGM 管理器平稳切曲停音。

---

## 二、自动化验收记录（在 `E:\ai work\antigravity-story-ch2` 实测）

| 检查项 | 命令 | 结果 |
| :--- | :--- | :--- |
| **自动化测试** | `npm test` | **41 个测试文件、401 条测试全部通过**（含新增 [chapter2Scripts.test.ts](../../src/data/__tests__/chapter2Scripts.test.ts)、更新 [stage24TheaterArchive.test.ts](../../src/data/__tests__/stage24TheaterArchive.test.ts) 与 [enemyExclusiveBgm.test.ts](../../src/audio/__tests__/enemyExclusiveBgm.test.ts)） |
| **类型检查** | `npx tsc --noEmit` | **0 报错** |
| **代码规范** | `npm run lint` (`oxlint`) | **0 警告、0 报错**（168 files） |
| **生产构建** | `npm run build` | **构建成功**（`tsc -b && vite build`，`built in 4.82s`） |
