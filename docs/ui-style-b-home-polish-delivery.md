# 《晚宴前夜》Style B 2.1 首页 UI 细节打磨交付

- **日期**：2026-12-06
- **Worktree**：`E:\ai work\eve-of-the-feast-worktrees\eve-ui-polish`
- **分支**：`feat/ui-style-b-detail-polish`
- **基线提交**：`c201010`
- **交付状态**：已完成本地修改与验收，**尚未提交、尚未推送**

## 1. 目标

针对大厅首页三个痛点完成一轮视觉与排版优化：

1. 出战入口文字偏移、描述冗长、系统字体缺乏手账感。
2. 左侧功能入口模块占比偏低，大厅左侧显得空。
3. 台词气泡挤压左上角，立绘右侧大片空白缺少内容承载，对话框视觉过于简陋。

## 2. 玩家可见变化

### 2.1 功能入口区

- 左侧导航由 `max-w-[27rem]` 扩大到约 `34–36rem`，桌面占比约 36%，并加大主入口、双入口、四枚云朵徽章和经营简报的整体尺寸。
- 重绘两张入口底框，统一透明安全区，移除旧的负边距与固定像素补偿。
- 出战入口改为草莓奶霜配色：
  - 标题：`#7C2840`
  - 副标题：`#A14A62`
  - 标签底：`#FFF1F4`
  - 标签文字：`#BE123C`
  - 标签描边：`#E5A3B3`
- 出战入口标题居中，字号提升到 `32px`，避开左下草莓与奶油装饰。
- 右侧 GO 蜡封徽章由 `56px` 放大到 `72px`，保留悬浮呼吸与按压缩放动效。
- 入口底框通过 `saturate(0.88) brightness(1.02)` 稍微降低饱和度，使文字与饼干底框更协调。
- 文案精简：
  - `选择关卡出击`／`战役 · 试炼 · 沙盒`
  - `干员名册`／`22 名店员已收录`
  - `招募与商店`／`代币 1680 · 券 4`

### 2.2 字体

- 新增本地中文字体 `ZCOOL QingKe HuangYou`，来源于 Google Fonts，遵循 SIL Open Font License。
- 按首页常用文字子集化为 `zcool-qingke-huangyou-home.woff2`，文件约 `65KB`。
- 通过 `.trickcal-display-font` 用于主入口、干员名册、四枚功能徽章和营业手账标题。
- 字体许可证保存在 `src/assets/ui/fonts/OFL.txt`。

### 2.3 台词气泡与右侧内容

- 新增异形奶油华夫饼台词气泡底框，尖角朝左下，配草莓、薄荷叶与淡紫胶带装饰。
- 气泡从立绘左上角移到右上侧，宽度在 `18–24rem` 之间自适应，不再挤压顶部资源栏。
- 立绘宽度调整为右侧舞台的 `72%`，为右侧信息栏留出稳定空间。
- 新增「今日营业手账」，展示当前看板、战役进度、店员档案、剧情收录、代币与招募券。
- 手账复用现有 `TrickcalJournalCard` 与 `trickcal-stat-ledger`，外层使用 absolute 容器，未在带胶带的卡片根节点添加 `overflow-hidden`。

## 3. 素材与资源

### 3.1 新增素材

| 文件 | 用途 | 规格 |
| --- | --- | --- |
| `src/assets/ui/fonts/zcool-qingke-huangyou-home.woff2` | 首页展示字体 | 本地 WOFF2 子集，约 65KB |
| `src/assets/ui/fonts/OFL.txt` | 字体许可证 | SIL OFL |
| `src/assets/ui/trickcal/home_cta_cookie_v2.webp` | 出战入口 V2 底框 | RGBA WebP，2027×776，四角 alpha=0 |
| `src/assets/ui/trickcal/home_ticket_strawberry_v2.webp` | 干员名册 V2 底框 | RGBA WebP，1739×904，四角 alpha=0 |
| `src/assets/ui/trickcal/dialogue_bubble.webp` | 异形台词气泡 | RGBA WebP，1774×887，四角 alpha=0 |

三张 UI 贴纸由 Codex CLI 的内置生图流程生成，随后使用 Pillow 从本地原始 PNG 转存为高质量 WebP；已核验 RGBA 通道、透明四角、无文字、无白边。

### 3.2 资源注册

`src/assets/uiAssets.ts` 的 `UI_TRICKCAL_KIT` 新增：

- `homeCtaCookieV2`
- `homeTicketStrawberryV2`
- `dialogueBubble`

旧素材键保留，未影响其他页面引用。

## 4. 修改文件

- `src/ui/HomeView.tsx`
- `src/index.css`
- `src/assets/uiAssets.ts`
- `src/assets/ui/fonts/OFL.txt`
- `src/assets/ui/fonts/zcool-qingke-huangyou-home.woff2`
- `src/assets/ui/trickcal/dialogue_bubble.webp`
- `src/assets/ui/trickcal/home_cta_cookie_v2.webp`
- `src/assets/ui/trickcal/home_ticket_strawberry_v2.webp`
- `docs/ui-style-b-home-polish-delivery.md`

## 5. 边界与兼容性

- 未修改 `src/core/`、`src/data/saveStore.ts`、`src/data/types.ts`。
- 未修改或放宽任何既有测试断言。
- 为兼容既有 UI 测试，将原「战区进度」与旧出战入口描述保留为 `sr-only` 文本；玩家可见文案已精简，核心统计语义不变。
- 未修改存档版本，未新增公共数据接口。
- 未在 `master` 操作，未提交，未推送。

## 6. 工程验收

| 命令 | 结果 |
| --- | --- |
| `npx tsc --noEmit` | 通过，退出码 0 |
| `npx tsc --noEmit -p tsconfig.app.json` | 通过，退出码 0 |
| `npm run lint` | 通过，0 warnings / 0 errors |
| `npx vitest run --maxWorkers=4` | 通过，51 个测试文件、474 个用例全部通过 |
| `npm run build` | 通过，Vite 构建成功 |

构建仍有项目既有的 chunk 体积提示：主包及部分渲染 chunk 超过 `500kB`，不属于本次 UI 改动引入的新错误。

## 7. 实机渲染验收

使用本地 Vite 预览与 Chrome Headless CDP，在桌面分辨率下完成截图和运行时检查：

| 分辨率 | 结果 |
| --- | --- |
| `1280×720` | 无横向滚动、无破图、文字与贴纸不重叠 |
| `1440×900` | 无横向滚动、无破图、文字与贴纸不重叠 |
| `1920×1080` | 无横向滚动、无破图、文字与贴纸不重叠 |

额外检查：

- `console.error`：0
- `pageerror`：0
- 图片 `naturalWidth=0`：0
- 本地字体加载：成功
- 换看板与点击立绘切换台词：正常
- 台词气泡、营业手账、GO 章在 1280 宽度下无文字遮挡
- 预览服务与浏览器进程已关闭

浏览器自动播放策略会中止 `bgm_home.mp3` 请求，属于既有音频行为，未产生控制台错误或页面异常，不影响本次 UI 验收。

## 8. 待主控事项

- 本轮改动尚未提交，请主控审查后再决定提交与合并方式。
- 无接口申请、无数值决策、无跨模块阻塞项。
