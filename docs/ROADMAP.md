# 开发迭代路线图与版本记录（Roadmap & Changelog）

> 每推进一个小步骤，均需通过自动化测试（`npm test`）、类型检查（`npx tsc --noEmit`）、Lint（`npm run lint`）与生产构建（`npm run build`），并留下独立 Git 提交。

---

## 已完成阶段（Stage 1 ~ Stage 7）

- [x] **Stage 1** (`1a4f31e`)：初始化项目结构，建立纯 TS `BattleEngine`、PixiJS 甜品风棋盘渲染器、`SB-01` 沙盒关与 3 名基础干员（先锋/医疗/狙击）、拖拽部署选朝向。
- [x] **Stage 2** (`e4b7114` / `a737a1a`)：修复 `Space` 全局暂停快捷键、还原远程敌人攻击瞬间停顿+间隔继续前进逻辑、调整 `SB-01` 平衡性、加入甜品沙盒调试盒、修复血条/SP条遮挡并改为跟随干员的半透明方舟式操作浮窗。
- [x] **Stage 3** (`2073f7b`)：修复部署后浮窗自动隐藏、新增 `SB-02 焦糖双道试炼`、完成主大厅、关卡选择与地形缩略图、干员档案图鉴与 `localStorage` 三星存档系统。
- [x] **Stage 4** (`6945536`)：接入 Vitest 自动化战斗模拟测试套件（含 `SB-01`/`SB-02` 整局通关模拟）、落地通用 Buff 系统、为泡芙·可颂实装双技能槽并发充能验证。
- [x] **Stage 5** (`f9693bf`)：精简临时模型动画，落地高复用受击 `tint` 变色、Buff 脚底光环、暴击/物理/法术/治疗弹性飘字、蓝门受损红框预警与 Web Audio 程序化合成音效及静音持久化。
- [x] **Stage 6** (`25b9b97`)：扩充至 6 职业阵营（新增重装「布丁·千层盾」、群体术师「蓝莓·黑巧塔」、减速辅助「薄荷·圣代」），新增高甲骑士与震慑小 Boss 及 `SB-03 蜜糖高墙要塞`，补全对应自动化模拟通关测试。
- [x] **Stage 7** (`d038693`)：精修 Trickcal 高级感甜品卡通 UI（字体、奶油滚动条、看板呼吸动效、职业筛选、小地图图例、Buff 实时胶囊）并在沙盒调试盒加入「波次预告时间轴」。

---

## 模块规格讨论进度（Architecture & Spec）

- [x] **模块 A**：底层战斗与地图机制内核 — 已定稿（[module-a-combat-core.md](./modules/module-a-combat-core.md)）
- [x] **模块 B**：职业生态、多技能构筑、养成经济与 Mod/DLC 架构 — 主体已定稿，且已完成 Q 版动骨小样本验证（[module-b-operators-and-progression.md](./modules/module-b-operators-and-progression.md)）
- [x] **模块 C**：主线战役、突袭挑战、剧场系统与无尽资源关 — 已定稿（[module-c-campaign-and-theater.md](./modules/module-c-campaign-and-theater.md)）
- [x] **模块 D**：甜品奇境肉鸽（集成战略） — 已封存保留，仅预留架构扩展接口（[module-d-roguelike-reserved.md](./modules/module-d-roguelike-reserved.md)）
- [x] **模块 E**：甜品工坊（双工作台）与高扩展 Mod 生态 — 已定稿（[module-e-workbench-and-mods.md](./modules/module-e-workbench-and-mods.md)）
- [ ] **模块 F ~ G**：正式美术音频资产管线、单机打包与存档健壮性（待讨论）

---

## 待规划推进阶段（模块 A 拆步草案，待其余模块讨论后最终排期）

> 以下为模块 A 的初步细化小步拆解，每一步对应独立可测试、可验收、可存档的迭代单元：

- [ ] **Stage 8（模块 A-1）**：三段式实时属性计算管线（`StatPipeline`）+ 再部署动态修饰器 + 浮窗/图鉴属性实时绿/红变色可视化。
- [ ] **Stage 9（模块 A-2）**：攻击动作帧（前摇 Windup / 后摇）+ 逻辑弹道实体（`ProjectileEntity` 实际飞行结算）+ 技能重置普攻机制。
- [ ] **Stage 10（模块 A-3）**：敌我双端嘲讽矩阵（`tauntLevel` + `targetPriority`）+ 隐匿/迷彩与反隐机制 + 完整索敌矩阵单元测试。
- [ ] **Stage 11（模块 A-4）**：伤害与防御扩展（真实伤害 `true`、防穿/法穿、闪避、独立白色护盾、脆弱）+ 多阻挡消耗（`blockConsume`）+ 状态异常与控制免疫（束缚/沉睡/浮空）。
- [ ] **Stage 12（模块 A-5）**：物理重量（`weight`）与推拉位移系统（`force` 演算、撞墙停止、坑洞地形杀）。
- [ ] **Stage 13（模块 A-6）**：动态网格寻路（A* / 检查点）+ 不可部署地面 + 障碍箱改路与防堵死校验 + 全局部署人数上限。
- [ ] **Stage 14（模块 A-7）**：地形特性贴片（加攻/回血/灼烧/加速等）+ 战场中立装置接口 + 全局事件钩子总线（`HookBus`）。
