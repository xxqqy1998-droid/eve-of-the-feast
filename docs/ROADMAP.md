# 开发迭代路线图与版本记录（Roadmap & Changelog）

> 每推进一个小步骤，均需通过自动化测试（`npm test`）、类型检查（`npx tsc --noEmit`）、Lint（`npm run lint`）与生产构建（`npm run build`），并留下独立 Git 提交。

---

## 已完成阶段（Stage 1 ~ Stage 7 + 动骨小样本验证）

- [x] **Stage 1** (`1a4f31e`)：初始化项目结构，建立纯 TS `BattleEngine`、PixiJS 甜品风棋盘渲染器、`SB-01` 沙盒关与 3 名基础干员（先锋/医疗/狙击）、拖拽部署选朝向。
- [x] **Stage 2** (`e4b7114` / `a737a1a`)：修复 `Space` 全局暂停快捷键、还原远程敌人攻击瞬间停顿+间隔继续前进逻辑、调整 `SB-01` 平衡性、加入甜品沙盒调试盒、修复血条/SP条遮挡并改为跟随干员的半透明方舟式操作浮窗。
- [x] **Stage 3** (`2073f7b`)：修复部署后浮窗自动隐藏、新增 `SB-02 焦糖双道试炼`、完成主大厅、关卡选择与地形缩略图、干员档案图鉴与 `localStorage` 三星存档系统。
- [x] **Stage 4** (`6945536`)：接入 Vitest 自动化战斗模拟测试套件（含 `SB-01`/`SB-02` 整局通关模拟）、落地通用 Buff 系统、为泡芙·可颂实装双技能槽并发充能验证。
- [x] **Stage 5** (`f9693bf`)：精简临时模型动画，落地高复用受击 `tint` 变色、Buff 脚底光环、暴击/物理/法术/治疗弹性飘字、蓝门受损红框预警与 Web Audio 程序化合成音效及静音持久化。
- [x] **Stage 6** (`25b9b97`)：扩充至 6 职业阵营（新增重装「布丁·千层盾」、群体术师「蓝莓·黑巧塔」、减速辅助「薄荷·圣代」），新增高甲骑士与震慑小 Boss 及 `SB-03 蜜糖高墙要塞`，补全对应自动化模拟通关测试。
- [x] **Stage 7** (`d038693`)：精修 Trickcal 高级感甜品卡通 UI（字体、奶油滚动条、看板呼吸动效、职业筛选、小地图图例、Buff 实时胶囊）并在沙盒调试盒加入「波次预告时间轴」。
- [x] **小样本验证** (`eb3db19` ~ `2329672`)：搭建统一 12 骨 2D 切片动骨播放器 `DessertRigPlayer` 与 `Rig Lab` 实验室；实测接入 GPT 生成的 **泡芙·可颂** 10 部件切片 + 2×2 表情头，完成武器握持校准、一/二技能独立动作与特效、背面接敌自动转身、方舟式跪地撤退与打击帧/弹道落点伤害全同步。

---

## 全模块规格定稿总览（Architecture & Spec — 全部完成）

- [x] **模块 A**：底层战斗与地图机制内核 — [module-a-combat-core.md](./modules/module-a-combat-core.md)
- [x] **模块 B**：职业生态、多技能构筑、养成经济与 Mod/DLC 架构 — [module-b-operators-and-progression.md](./modules/module-b-operators-and-progression.md)
- [x] **模块 C**：主线战役、突袭挑战、剧场系统与无尽资源关 — [module-c-campaign-and-theater.md](./modules/module-c-campaign-and-theater.md)
- [x] **模块 D**：甜品奇境肉鸽（集成战略）— **已封存保留，仅预留接口** — [module-d-roguelike-reserved.md](./modules/module-d-roguelike-reserved.md)
- [x] **模块 E**：甜品工坊（双工作台）与高扩展 Mod 生态 — [module-e-workbench-and-mods.md](./modules/module-e-workbench-and-mods.md)
- [x] **模块 F**：正式美术、音频与多 Mod 高性能懒加载管线 — [module-f-art-and-audio-pipeline.md](./modules/module-f-art-and-audio-pipeline.md)
- [x] **模块 G**：单机桌面端打包与存档健壮性 — [module-g-packaging-and-saves.md](./modules/module-g-packaging-and-saves.md)

---

## 正式施工分步路线图（Stage 8 ~ Stage 22）

> 遵循：**先补齐单角色全套视听闭环 & 底层战斗内核（模块 A） -> 再搭职业养成与卡池注册（模块 B） -> 同步做地图工坊加速造图（模块 E-1） -> 落主线/无尽/剧场（模块 C） -> 补干员工坊与打包（模块 E-2 & G）**。

### Phase 1：单角色视听闭环 + 战斗底层内核（模块 A & F-1）
- [x] **Stage 8（单角色全资产闭环小步）**：接入 `AssetLifecycleManager` 懒加载与引用计数释放雏形；为 **泡芙·可颂** 补齐正式立绘/看板展示、三轨音频接口（BGM + SFX + 语音槽位预留），跑通单名干员全路径体验。
- [x] **Stage 9（模块 A-1）**：三段式实时属性计算管线（`StatPipeline`）+ 再部署动态修饰器 + 浮窗/图鉴属性实时绿/红变色与加成来源明细；预留 `BattleSquadMember` 快照与 `externalModifiers` 肉鸽扩展口。
- [x] **Stage 10（模块 A-2）**：逻辑攻击前后摇（Windup / Cooldown，受攻速缩放，目标丢失/撤退取消前摇实现“撤退躲刀”）+ 独立物理飞行实体 `ProjectileEntity` + 技能重置普攻（`resetAttackCooldown`）+ 渲染器实时弹道与骨骼前摇同步。
- [x] **Stage 11（模块 A-3）**：敌我双端嘲讽权重矩阵（`tauntLevel` + `targetPriority` + `TargetSelection.ts` 纯函数比较器）+ 隐匿/迷彩与反隐（`isStealth` / `camouflage` / `revealsStealth`）+ 完整索敌矩阵单元测试 + `SB-04 暗影糖霜迷阵` 专属机制测试关。
- [x] **Stage 12（模块 A-4）**：伤害与防御扩展（真实伤害 `true`、穿透、闪避、独立白色护盾、脆弱）+ 多阻挡消耗（`blockConsume`）+ 状态异常与免疫（束缚/沉睡/浮空）+ `SB-05 白盾穿甲试炼场` 专属测试关。
- [x] **Stage 13（模块 A-5）**：物理重量（`weight`）与推拉位移系统（`force` 演算、撞墙停止、坑洞地形杀）+ `SB-06 焦糖深渊推拉场` 专属测试关。
- [x] **Stage 14（模块 A-6）**：动态网格寻路（A* / 检查点）+ 不可部署地面 + 障碍箱改路与防堵死校验 + 全局部署人数上限 + `SB-07 路障改道迷宫` 专属测试关。
- [x] **Stage 15（模块 A-7）**：地形特性贴片（加攻/回血/灼烧/加速等）+ 战场中立装置 + 全局事件钩子总线（`HookBus`）+ `SB-08 糖霜工坊终极试炼` 专属测试关。

### Phase 2：职业生态、养成、双技能规范与抽卡（模块 B）
- [x] **Stage 16（模块 B-1）**：三层职业模型（Base Class / Archetype / OperatorDef）重构 + `ContentRegistry` 动态内容注册中心（Metadata-Only 启动索引）。
- [x] **Stage 17（模块 B-2）**：落实精二双技能解锁规则 + 双主动互斥清槽 + 自动小技能于主动技持续期暂停充能规则 + 干员养成（等级/精英化/技能等级专精/模组/好感礼物）与 Rank 素材表及档案养成界面。
- [x] **Stage 18（模块 B-3）**：单机商城兑换 + 解锁券自由 UP 池与伪抽卡系统（软硬保底、潜能转化、满潜溢出兑井、动态卡池注册表）。

### Phase 3：甜品工坊前期工具 + 主线无尽与剧场（模块 E & C）
- [x] **Stage 19（模块 E-1）**：工作台 1「地图、地形特性与波次时间轴编辑器」（含连通校验、JSON Schema、一键试玩），用于批量生产正式关卡。
- [x] **Stage 20（模块 C-1）**：第 1 章 10 关主线地图（第 5/10 关头目锚点）+ 突袭词条模式 + 个人专属试炼关 + 轻日常剧场 AVG 对话系统 + 游戏指南教学百科。
- [x] **Stage 21（模块 C-2）**：多难度多波次 / 无尽剿灭专属资源关卡（代币/经验书/技能书/模组块）及剿灭数结算体系。

### Phase 4：干员 Mod 工坊、独立扩展包与桌面打包（模块 E-2 & F & G）
- [x] **Stage 22（模块 E-2）**：工作台 2「向导式干员/骨骼/积木技能/卡池制作台」+ 内置可复用官方动作/特效/音效库 + 游戏内 Mod 管理器（`.zip`/目录导入与校验）。
- [x] **Stage 23（模块 G）**：接入 Tauri v2 桌面打包（本地文件系统流式加载 `mods/` 与双份原子 `saves/`）+ `saveVersion` 自动迁移与导入/导出备份。

## Stage 23 后续迭代

- [x] 第一章补齐 1-1 战后、1-2 战前和战后衔接，接入地图区块纹理、第一章立绘与表情。
- [x] 大地图沙盒（`6e651cb`）新增 `SB-09`（14×8）与 `SB-10`（16×10）。
- [x] 新手阵容与存档 v6（`514ac7c`）加入一星八职业和可颂开局，旧存档保留干员、养成与编队。
- [x] 技能平衡（`de1cdc5`）调整中坚和精英技能，接入强化下一次普攻、独立技能范围和范围预览。
- [x] 新手资源接入覆盖八位一星正式名册、双语配音、15 枚技能图标、10 套战斗小人和 3 张第一章专用背景。汐盐与绯椒各 9 个触发时机的中日配音均已接入。详见[素材需求单](./art-prompts/starter-roster-assets-brief.md)。

### Phase 5：剧情回放与干员模组（模块 C-3 & B-4）
- [x] **Stage 24（模块 C-3）**：剧情回放图鉴（Theater Replay Archive）——剧场脚本统一收录、按章节/战前战后间章筛选与关键词检索、回放已收录剧情、通关自动解锁推导规则，`saveVersion` 6 → 7 迁移新增 `theaterArchive` 观看档案（首次收录时间 / 完整观看次数 / 最近观看时间）。

- [x] **Stage 25（模块 B-4）**：干员模组系统 — 为 6 名中坚 + 2 名精英干员实装 10 个专属模组（精英各 2 条分支），采用「数值阶梯 + 天赋呼应 + 技能参数改写」三层结构；`StatPipeline` 新增 `module` 来源便于面板溯源，`buildBattleSquadMember` 在专精缩放后叠加技能改写，`saveVersion` 6 → 7 迁移 `moduleId`；模组弹窗支持分支切换、三阶效果逐条展示与属性前后对比。详见 [module-b §7](./modules/module-b-operators-and-progression.md)。
- [x] 技能档案、升级预览和战斗共用实际养成数值。可颂二技能附带回费，薄荷二技能结合牵引、法术伤害和减速。详见[干员与养成](./modules/module-b-operators-and-progression.md)。
- [x] **Stage 26（模块 B）**：重做 6 位中坚与 2 位精英的战术天赋，10 个专属模组同步强化对应机制。战斗重开、受控判定、叠层显示与持续伤害击杀均有回归检查。
- [x] **Stage 27（模块 B & F）**：为八位一星干员及汐盐、绯椒接入各自的待机、普攻和技能动作。实验室与战斗使用同一套动作，普攻释放跟随引擎前摇。详见[动作交付清单](./operator-combat-motion-audit.md)。
- [x] 战斗底栏支持溢出滚动和左右翻动。技能范围跟随鼠标悬停，移开恢复普攻范围。敌我状态在血条上显示，已接入 18 枚正式图标与 5 套循环特效。[美术规格](./art-prompts/battle-status-assets-brief.md)。
- [x] 7 种原创战斗地块，及饼干罐卒、拉环、卡娜蕾首批 3 套动骨。走路、攻击、退场和破盾与战斗事件同步，原有地形提示与状态图标继续叠加显示。[制作需求单](./art-prompts/terrain-and-enemies-assets-brief.md)。
- [x] 补齐剩余 15 种敌人动骨与 13 种专属特效，接入通用首领曲《锡门前的对峙》、中日战斗语音与战斗音效。[资源接入说明](./modules/module-f-art-and-audio-pipeline.md)
- [x] 醉酿·梅洛与三关故事集《地窖里的微醺祈祷》。获得梅洛后开放首关。支持永续主动技、指定持续伤害增幅，以及针对自身持续伤害的命中追击。故事集沿用原存档中的关卡进度和剧场回放记录。[干员交付报告](./merlot-delivery-report.md)。
- [ ] 梅洛故事集各幕的专属场景图。当前封面已接入，剧场在复用游戏内现有背景。解锁条件与奖励按交付版配置，正式平衡仍待确认。
- [x] 战斗看板支持部署前查看，显示等级、精英徽章、技能等级与专精、已装配模组。特殊地块在棋盘上用轮廓标识，点击查看效果详情。
- [x] 七种特殊地块和五种战场道具接入正式贴图与动作。浏览器验收留声机接管、炸弹引爆、玩家箱放置与回收。[制作需求单](./art-prompts/terrain-and-enemies-assets-brief.md)
- [x] 增加[关卡设计委托](./stage-design-agent-prompt.md)，覆盖旧关修缮、新关原型、素材提需和实机验收。
- [x] 重做第一章 1-1 至 1-10 的地图、敌人路线和波次。逐关用首通前可获得的阵容跑通，实测 1-8 三路改道与 1-10 防空高台。原关卡编号和奖励继续兼容旧存档。[新版关卡与验收](./stages/chapter1-redesign.md)
- [x] 关卡默认每秒回 1 费。开战前逐条预演敌人进军路线，战斗开始后隐藏。干员看板可展开已激活天赋与模组强化。推拉扩充为五档，敌人重量统一为四级。[战斗机制](./modules/module-a-combat-core.md) · [关卡规则](./modules/module-c-campaign-and-theater.md)
- [x] 第一章重写至完整的 20 幕战前和战后剧情，接入 3 张高潮插画、拉环和卡娜蕾的专属战曲及一首剧情曲。图鉴沿用旧剧本编号和观看次数。[编辑交付报告](./story/chapter1-rewrite-delivery-report.md)
- [ ] 第一章改写后的敌方剧场对白需重录。旧版十句录音保留，战斗触发语音继续播放。
- [x] 大厅加入作战图鉴。搜索内置敌人与干员，查看普通与突袭数值、出场、机制和养成预览，并复制带数据的修改意见。
- 已有[专项 Agent 交付清单](./agent-contributions.md)。
