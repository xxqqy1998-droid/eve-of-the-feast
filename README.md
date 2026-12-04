# 晚宴前夜 · Eve of the Feast

![第一章实机战斗画面 · Chapter 1 gameplay screenshot](docs/images/chapter-1-gameplay.jpg)

## 中文

《晚宴前夜》是一款开发中的单机策略塔防游戏，故事发生在一个以美食为主题的童话世界。玩家编组并部署干员，利用地形、攻击范围与技能守住防线。项目使用 TypeScript、React、Vite 和 PixiJS，并以 Tauri v2 为桌面端框架。

### 开发进度

- 已实装前两章主线，共 20 个关卡和 40 幕剧场剧情，另有 22 名内置干员、梅洛故事集和 3 个剿灭关卡。
- V0.9 已完成前两个阶段，加入按精英阶段变化的干员攻击与治疗范围、敌我双方的寒冷累积与冻结机制，并调整了敌人成长、关卡奖励和养成经济。养成素材可通过讨伐掉落或在商店购买。
- 接下来将打磨地图与干员编辑器，并验证 Windows 桌面安装包和存档流程，随后进入第三章开发。

## English

Eve of the Feast is a single-player strategy tower defense game in development, set in a food-themed fairy-tale world. Build a squad and deploy operators, using terrain, attack ranges, and skills to hold the line. The project uses TypeScript, React, Vite, and PixiJS, with Tauri v2 for the desktop app.

### Development progress

- The first two campaign chapters contain 20 stages and 40 story scenes. The game also includes 22 built-in operators, the Merlot side story, and three Annihilation stages.
- The first two phases of V0.9 are complete. Operator attack and healing ranges can change with promotion, both sides can build up chill and trigger freeze, and enemy scaling, stage rewards, and progression have been rebalanced. Upgrade materials can drop from enemies or be purchased in the shop.
- Next up are improvements to the map and operator editors and verification of the Windows installer and save workflow, followed by Chapter 3 development.

## 从源码运行网页版 · Run the browser build from source

需要 Node.js 22.12 或更高版本，以及随 Node.js 安装的 npm。已在 Windows 上使用 Node.js 24 验证。

Use Node.js 22.12 or newer and its bundled npm. Verified with Node.js 24 on Windows.

```sh
git clone https://github.com/xxqqy1998-droid/eve-of-the-feast.git
cd eve-of-the-feast
npm ci
npm run dev
```

打开终端显示的本地地址（通常为 `http://localhost:5173`），从「作战入口」进入第一章。

Open the local URL printed in the terminal (usually `http://localhost:5173`) and select **作战入口** (Operations) to reach Chapter 1.

## 反馈与文档 · Feedback and documentation

- 遇到问题可在 GitHub Issues 留下关卡编号、复现步骤及截图或报错。 For bug reports, include the stage number, steps to reproduce, and a screenshot or error message. [GitHub Issues](https://github.com/xxqqy1998-droid/eve-of-the-feast/issues)
- [V0.9 路线图 · V0.9 roadmap（中文）](docs/V0.9_CONSOLIDATION_ROADMAP.md)
- [素材来源与授权 · Asset credits and licensing](CREDITS.md)
