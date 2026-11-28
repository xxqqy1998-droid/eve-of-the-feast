# 晚宴前夜（Eve of the Feast）终局设计大纲

> 本文档为项目最高设计纲领，记录终局产品定位、核心设计铁律与 7 大模块划分，供后续跨会话协作与架构演进对照。叙事与阵营宪法请参阅 [WORLD_BIBLE.md](./WORLD_BIBLE.md)。

## 1. 终局产物定位
- **类型**：单机版 · 二次元童话美食卡通风 · 策略塔防 × 轻肉鸽桌面游戏。
- **美学定位**：参考《嘟嘟脸恶作剧（Trickcal）》的柔和奶油甜品卡通风格，保持成年人也觉得舒适耐看的排版、留白与高级感；职业体系使用世界观厨务命名（**侍者 / 铁厨 / 主刀手 / 食猎手 / 炼味师 / 食疗师 / 调味师 / 游厨**）。
- **核心差异化体验**：
  1. **完整还原方舟级硬核策略深度**（动态寻路/箱子改路、推拉重量位移、攻击前后摇与弹道、双端嘲讽矩阵、地形机关、天赋光环）。
  2. **突破单技能限制的多技能构筑**：支持单名干员同时携带多技能槽位并自由组合上场。
  3. **长期可玩与高扩展性**：支持主线/突袭词条、甜品奇境肉鸽模式（集成战略）、内置可视化关卡编辑器，以及面向 Mod / DLC 的高度数据驱动干员扩展接口。

## 2. 架构设计铁律（不可打破）
1. **逻辑与渲染彻底分离**：`src/core/` 为纯 TypeScript 战斗引擎，不依赖 React 或 PixiJS，所有机制均可通过 Vitest 跑纯逻辑自动化模拟测试。
2. **数据驱动 & 管线化计算**：属性、技能、Buff、地形特性、再部署时间、索敌优先级全部通过规范化管线与配置驱动，拒绝在核心循环里写死特例分支。
3. **每一步小步迭代 + 测试守门 + Git 存档**：每次改动后必须通过 `npm test`、`npx tsc --noEmit`、`npm run lint`、`npm run build`，再提交独立 Git commit。

## 3. 整体 7 大模块拆分
| 模块编号 | 模块名称 | 核心职责 | 文档链接 |
| :--- | :--- | :--- | :--- |
| **模块 A** | 底层战斗与地图机制内核 | 物理位移、前后摇与弹道、双端嘲讽矩阵、三段式属性管线、A*动态寻路、地形与钩子总线 | [module-a-combat-core.md](./modules/module-a-combat-core.md) |
| **模块 B** | 职业生态、多技能与 Mod/DLC 架构 | 职业模板、干员养成/精英化、多技能规则、皮肤换装、Mod/DLC 外部扩展包机制 | [module-b-operators-and-progression.md](./modules/module-b-operators-and-progression.md) |
| **模块 C** | 主线战役、突袭词条与剧场系统 | 每章 10 关锚点、Rank 掉落、突袭挑战、轻日常剧场、无尽剿灭资源关 | [module-c-campaign-and-theater.md](./modules/module-c-campaign-and-theater.md) |
| **模块 D** | 甜品奇境肉鸽（集成战略） | **【已封存保留】** 初版暂不实装重玩法，仅保留 `BattleSquadMember` 快照与 `HookBus` 扩展接口 | [module-d-roguelike-reserved.md](./modules/module-d-roguelike-reserved.md) |
| **模块 E** | 甜品工坊与高扩展 Mod 生态 | 地图/干员双工作台（兼顾 AI Agent Schema）、内置共享动作/特效/音效资料库、积木+进阶扩展接口 | [module-e-workbench-and-mods.md](./modules/module-e-workbench-and-mods.md) |
| **模块 F** | 甜品正式美术与音频资产管线 | 多工具生产流（GPT/ComfyUI）、两级元数据+引用计数懒加载防爆内存、三轨音频与语音槽 | [module-f-art-and-audio-pipeline.md](./modules/module-f-art-and-audio-pipeline.md) |
| **模块 G** | 单机打包与存档健壮性 | Tauri v2 轻量化桌面 `.exe`、双份原子本地存档、`saveVersion` 迁移与导出备份 | [module-g-packaging-and-saves.md](./modules/module-g-packaging-and-saves.md) |
