# 《晚宴前夜》关卡设计 Agent 委托提示词（已迁移至 Orca 新版规范）

> **迁移说明**：随着项目多 Agent 工作流整体迁移至 **Orca**，原《关卡设计 Agent 委托提示词》已全面升级并整合进新版规范体系，本文件仅作为历史路径兼容与跳转入口保留，不再单独维护旧版正文。

## 新版入口

- **关卡设计与实装 Agent 指导（含可直接粘贴的 Orca 开窗提示词）**：[docs/agents/stage-agent.md](./agents/stage-agent.md)
- **Orca 多 Agent 协作总纲（双运行模式、Git 红线、接口提案制与统一验收门禁）**：[docs/agents/README.md](./agents/README.md)

## 本次升级的主要变化

1. **统一协作入口与工作方式**：改用 Orca 独立会话窗口（配独立 Git Worktree，如 `feat/stage-<任务短名>`）为主，同时兼容工程主控在 Orca 内通过子 Agent 派发。
2. **同步第二章定稿后的实战口径**：明确自第二章起新干员默认走卡池抽取（主线 `firstClearRewards` 严禁擅自填 `unlocksOperatorId` 白送）、单机抽卡养成正循环定位、现有瓦片 + 地形叠加 + 装置渲染架构下的纯玩法向素材提需标准，以及 `DEFAULT_COST_REGEN_PER_SEC = 1` 与跨章入口规范。
3. **对齐统一工程验收门禁与交接格式**：明确 `npx tsc --noEmit`、`npx tsc --noEmit -p tsconfig.app.json`、`npm run lint`、`npx vitest run`、`npm run build`、参考解模拟通关与实机自检清单。
