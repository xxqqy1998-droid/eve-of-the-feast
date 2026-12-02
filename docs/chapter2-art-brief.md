# 第二章（2-1 ~ 2-10）纯玩法向美术 / 音频需求草表

> 当前美术交付请以[主线缺失美术制作单](./art-prompts/mainline-art-gap-brief.md)为准，沸油及泄压阀的动画已按实装口径更新。以下保留关卡分支原始提案。
>
> 本文档只回答三件事：**这十关最省能复用几张场景底图、新地块要哪些状态贴图、新装置要哪些状态贴图**。不含剧情、角色设定与镜头需求——那些等剧本定稿后再并入最终美术音频提需单。
>
> 配套：逐关设计见 `docs/stages/chapter2-redesign.md`；交付说明见 `docs/chapter2-stage-delivery-report.md`。
>
> 分支 `codex/stage-ch2` · 基线 `27d578e`。**当前十关在没有任何新美术资源的情况下已可正常通关**，下文所有条目都是「有则更好、无则能玩」的增量，仅有 P0 三项例外（见第八节）。

---

## 〇、一句话结论

| 项 | 是否新增 | 说明 |
| :--- | :--- | :--- |
| 整张场景底图 | **0 ~ 4 张** | 工程里根本没有「整张底图」这一层（见第一节）。最省是 0 张；要画面分层，**4 张覆盖十关**，10 张是浪费 |
| 地块贴图 | **0 张** | 十关只用了现有 7 种地块（`ground/high/wall/no_deploy_ground/pit/spawn/goal`），一个新地块都没开 |
| 地形叠加贴图 | **1 套** | `boiling_oil`（沸油热浪格），规格对齐 `burn_caramel`，含 3 组动画 |
| 装置贴图 | **1 套** | `geothermal_valve`（地热泄压阀门），1 个 `device.json` + 4 个部件 + 1 个特效 + 5 个动画 clip |
| 敌人 | **4 名** | 图鉴立绘 ×4 + 战斗 rig ×4（含 Boss 的五表情头 + 两态罩层） |
| BGM | **1 首** | `bgm_boss_salami`（数据里已声明 `exclusiveBgm`） |
| 音效 | **3 ~ 4 条** | 阀门喷汽 / 破防命中 / 沸油环境音 / 喷汽哨兵开火 |

---

## 一、先看清现状：这个工程没有「整张场景底图」这一层

这一点决定了「复用几张底图最省」这个问题的答案。当前战场是**纯瓦片拼装**的：

- 地面完全由 `src/assets/maps/eve/` 下 **7 张地块贴图**平铺而成，全部十关共用同一套，**没有任何按关卡分背景的字段**（`StageDef` 里没有 `background` / `theme`）；
- 地块之上叠「地形特性」贴图（`src/assets/maps/traits/<trait>/`：一张底图 + `layers.json` + 若干帧动画目录）；
- 再之上摆装置道具（`src/assets/maps/devices/<device>/`：`device.json` + `parts/` + `effects/`）；
- 最后是角色与敌人。

所以：

1. **想要「2-1 是山道、2-10 是主炉」的画面差别，靠的不是底图，而是「地块材质 + 地形叠加 + 装置道具」的组合**。这恰恰是最省的路子。
2. 如果美术坚持要画整张底图，那需要**新增一层渲染系统**（`StageDef.backdrop` + 视差层 + 分辨率适配），属于程序侧改动，不在本次关卡范围。真要上，建议只做「远景带」而不是「整张战场底图」——远景带不进格子对齐逻辑，成本低一个量级。

---

## 二、场景底图：最省 4 张，覆盖十关

### 2.1 三方案对比

| 方案 | 底图数 | 工作量 | 视觉收益 | 建议 |
| :--- | :--- | :--- | :--- | :--- |
| A · 全共用 | **0** | 无 | 十关画面同质，「山道→主炉」的推进感只能从地图形状读出来 | 可交付底线，当前就是这个状态 |
| **B · 四区分组** | **4 + 每组 1 张变体** | 中 | 四个地理分区各自有辨识度，且同组内的关卡靠地形/装置区分 | **推荐** |
| C · 逐关独立 | 10 | 高 | 边际收益极低（2-4 与 2-6 都是 13×5 窄廊，画两张不同的没有玩法意义） | 不建议 |

### 2.2 方案 B 的四组划分（按十关的地理动线）

| 组 | 区域名 | 覆盖关卡 | 一组底图里必须有 | 组内靠什么区分 |
| :--- | :--- | :--- | :--- | :--- |
| **A 组** | 焦糖山道与外城石阶 | 2-1、2-2 | 碎石护坡、往下掉的雾谷、两级不同高度的石阶、门楼剪影 | 2-1 单排高台窄路 vs 2-2 反向双阶汇门楼 |
| **B 组** | 外城炉街区（含铁道与温室） | 2-3、2-4、2-5、2-6 | 赤铜炉门、熄火炭炉排、铺装街面、钢桁架与信号灯 | 2-4 长廊两侧的盐椒木架与滑轨；2-6 玻璃顶棚与药圃架；2-5 高架枕木 |
| **C 组** | 炉心熔岩阶 | 2-7、2-9 | 熔岩长阶（要能读出上坡）、四面围栏、地下车道井口 | 2-9 中央凉茶摊是独立道具（已有 `supply_station` 的视觉可用） |
| **D 组** | 主炉内部与祭坛 | 2-8、2-10 | 成排横过天花板的蒸汽管道、双臂烟囱、祭坛地面纹理 | 2-8 阀门室的三个手轮锚点 vs 2-10 祭坛的对称双阀 |

> **4 张的边界理由**：A/B 之间是「城外 → 城内」，B/C 之间是「铺装 → 裸岩」，C/D 之间是「露天 → 室内」。这三条线是玩家真能感到的切换点，其余细分都是过度设计。

### 2.3 如果只能给 1 张

按 **D 组（主炉内部）** 画——它是终局关 2-10 与最复杂的 2-8 所在，观感权重最高；其余九关继续用纯瓦片，不会穿帮。

---

## 三、地块贴图：0 张新图

十关地图全部由现有 7 种地块拼成，**没有引入任何新 tile 类型**。这是刻意压下来的：第二章的「新」放在地形特性与装置上，而不是再开一套地块。

需要美术确认的只有一条：**沸油格与灼烧格的区分度**。两者都是暖色，玩家在 2-10 会同时看到两种（`(6,1)/(12,1)` 灼烧、`(6,7)/(12,7)` 沸油），必须一眼分得开——见下一节的颜色口径。

---

## 四、地形叠加 `boiling_oil`（沸油热浪格）：1 套

### 4.1 目录与规格

严格对齐 `src/assets/maps/traits/burn_caramel/` 的现成结构：

```
src/assets/maps/traits/boiling_oil/
├─ texture.png              512×512  分层合成源（给后续改动用）
├─ boiling_oil.webp         512×512  游戏实际加载的单图（透明底）
├─ layers.json                       见下
├─ bubbles/  00..05.png     256×256  PNG RGBA，循环
└─ douse/    00..03.png     256×256  PNG RGBA，一次性
```

`layers.json` 骨架（可直接照抄 `burn_caramel` 的字段）：

```json
{
  "id": "boiling_oil",
  "label": "沸油热浪格",
  "canvas": [512, 512],
  "origin": [256, 256],
  "layers": ["texture.png"],
  "gameTexture": "boiling_oil.webp",
  "alignment": "tile-center",
  "animations": [
    { "id": "bubbles", "format": "PNG RGBA", "dimensions": [256, 256],
      "frames": ["bubbles/00.png", "...", "bubbles/05.png"], "frameMs": 110, "loop": true },
    { "id": "douse", "format": "PNG RGBA", "dimensions": [256, 256],
      "frames": ["douse/00.png", "...", "douse/03.png"], "frameMs": 90, "loop": false }
  ]
}
```

### 4.2 三层状态（这是本节的重点）

| 状态 | 画面要求 | 触发时机 | 必需 |
| :--- | :--- | :--- | :--- |
| **静置** | `boiling_oil.webp` 单帧：深橙油面 + 边缘焦褐结壳 + 中央翻滚的亮斑 | 常驻 | 是 |
| **冒泡（loop）** | `bubbles` 6 帧：油面气泡鼓起→破裂→油花溅开，循环看不出接缝 | 常驻叠加 | 是 |
| **浇灭（once）** | `douse` 4 帧：白汽从格心炸开盖住油面，1 帧起白汽浓、4 帧散尽，**末帧留一层薄雾** | 阀门命中带 `dotVisual: 'burn'` 的敌人时，同时浇灭它脚下这一格 | **是**（见 4.4） |

### 4.3 颜色口径（必须与灼烧格拉开）

代码里已经定死了两个色（`src/core/TerrainAndDevices.ts`）：`fillColor: 0xffedd5` / `strokeColor: 0xea580c`，UI 徽章 `border-[#EA580C] bg-[#FFEDD5] text-[#9A3412]`。

贴图请对齐这组色，并有意做如下区分：

| | 灼烧格 `burn_caramel` | 沸油格 `boiling_oil` |
| :--- | :--- | :--- |
| 主色 | 浅黄焦糖（高明度、低饱和） | **深橙油面（低明度、高饱和）** |
| 动态 | 火星飞溅（`sparks`）+ 热浪扭曲（`heat_wisp`） | **油面冒泡**（`bubbles`），没有火花 |
| 语义 | 只烫敌人 = 玩家的免费 AOE | **两边都烫** = 地面位的负债 |

一句话给美术：**灼烧格看起来「暖」，沸油格看起来「烫且脏」**。

### 4.4 为什么 `douse` 是必需而不是锦上添花

阀门的功能里有一步是「浇灭命中敌人身上的灼烧」。如果被浇灭的那一刻油面毫无反应，玩家会以为阀门只是扣了血——**机制读不出来**。4 帧白汽就够，不必做流体。

---

## 五、装置 `geothermal_valve`（地热泄压阀门）：1 套

### 5.1 目录与部件

对齐 `src/assets/maps/devices/supply_station/` 的结构（`canvas` 256×256 / `floorAnchor` [128,183] / `facing: "up-left-near-top-down-three-quarter"`）：

```
src/assets/maps/devices/geothermal_valve/
├─ device.json
├─ parts/
│  ├─ base.png      阀体与管道基座（含地面接缝）
│  ├─ wheel.png     手轮，独立部件，需要能绕自身轴心旋转
│  └─ gauge.png     压力表，独立部件，指针需要单独一层
├─ effects/
│  └─ steam_burst.png   白汽喷发（单张，靠 scale + alpha 关键帧播）
└─ shadow.png
```

| 部件 | fittedSize 建议 | 枢轴要求 | 备注 |
| :--- | :--- | :--- | :--- |
| `base` | 132×96 | 底部中心落地 | 沿用 `supply_station.body` 的 `pivotUV ≈ [0.51, 0.74]` |
| `wheel` | 76×76 | **正中心**，必须能原地旋转 | 手轮是「这个装置能点」的唯一视觉信号，**要大、要一眼认出** |
| `gauge` | 34×34 | 表盘中心 | 指针建议做进动画帧，不单独拆层 |

### 5.2 五个 clip（缺两个就没法读机制）

| clip id | loop | 内容 | 为什么必需 |
| :--- | :--- | :--- | :--- |
| `idle` | true | 待机：手轮静止，表针在绿区微抖 | 常驻 |
| `ready` | true | 可用：手轮缓慢泛光一圈，表针在**红区**抖动 | 玩家得能扫一眼看出「现在能拉」 |
| `cooling` | true | 冷却中：手轮发暗、表针回落到绿区 | 12s / 16s 冷却期不提示就会误点 |
| `vent` | false | **喷汽**：手轮转 90°→白汽从喷口炸开→盖住半径范围，`triggerFrame0Based` 落在白汽出来的那一帧 | 触发反馈，必需 |
| `rupture` | false | **破防命中**：白汽里叠一层赤红闪光（把 Boss 领域罩层撕开的瞬间） | **这是 2-10 唯一的正反馈**。没有它，玩家不会知道自己打断了领域 |

> `triggerFrame0Based` 的用法与 `candy_bomb` 的 `trigger` clip 完全一致，程序侧不需要新写逻辑。

### 5.3 一套贴图怎么覆盖 5 座阀

| 关卡 | 阀门数 | 复用方式 |
| :--- | :--- | :--- |
| 2-8 | 3 座（西 / 中 / 总） | 同一套贴图，`tint` 略作区分；总阀可放大 1.15 倍 |
| 2-10 | 2 座（西 / 东） | 同一套贴图，纯镜像摆放；**手轮朝内的方向要能翻转**（`scaleX = -1`） |

不需要为「总阀」单独出一套，也不要做两版尺寸。

---

## 六、敌人：4 名

> 现状：4 名敌人的**数值与机制已全部实装并跑通**，立绘是占位——`src/assets/enemyCodexArt.ts` 里挂了 `PLACEHOLDER_BY_FAMILY` 映射（`heat-shield → wafer-taunt`、`chili-rusher → marshmallow-puff`、`steam-sentry → caster`、`boss-salami → boss-canele`）。**真图放进 `codex/` 后占位自动失效**（直查优先），不需要改代码。

### 6.1 图鉴立绘（`src/assets/enemies/codex/enemy-*.webp`）

| ID | 名称 | 立绘必须读出的一眼信息 |
| :--- | :--- | :--- |
| `enemy-heat-shield` | 热封隔热盾兵 | **正面一扇双层真空白铜炉门**，门缝里透出真空腔的冷光。玩家要能立刻想到「物理砍不动，得用法伤烧」 |
| `enemy-chili-rusher` | 爆椒干锅突击罐 | 矮胖、**两只小铁脚**（速度感的来源）、罐口滴着滚油 |
| `enemy-steam-sentry` | 高压喷汽哨兵 | 瘦长、**背着两支亮银汽罐**、端一根细长铜嘴喷阀。要能读出「它站得远、往高处喷」 |
| `enemy-boss-salami` | 「高压釜统领」萨拉米 | 白铜压力釜身躯、**双肩泄压烟囱**、**胸前 121℃ 赤红压力表**、右手灭菌喷枪、左手旋转锁紧的厚锅盖 |

### 6.2 战斗 rig（`src/assets/enemies/battle/enemy-*/`）

普通敌人按 `enemy-can-biscuit` 的规格（`body.png` + 若干部件 + `rig.json`）：

| 敌人 | 部件 | 额外特效 |
| :--- | :--- | :--- |
| `heat-shield` | `body` / `shieldPlate` / `footFront` / `footBack` | **`shield_break`**（`initialShield: 350`，壳碎要有一帧爆点） |
| `chili-rusher` | `body` / `footFront` / `footBack` / `lid` | 跑动滴油（可复用 `hotpot_oil_hit`） |
| `steam-sentry` | `body` / `tankL` / `tankR` / `nozzle` / `footFront` / `footBack` | **白雾弹道**（`projectileSpeed 5.5`，射程 1.9，打高台） |

### 6.3 Boss 萨拉米：rig 与两态表现

按 `enemy-boss-canele` 的全切件规格（`head` / `head_blink` / `head_focus` / `head_happy` / `head_hurt` / `torso` / `armFront` / `armBack` / `legFront` / `legBack` / `weapon` / `cape`…），另有两条**玩法必需**的表现：

| 状态 | 数据来源 | 画面要求 | 必需 |
| :--- | :--- | :--- | :--- |
| **高压灭菌领域（8s）** | `buff-salami-pressure-domain`（DEF ×1.9 / RES +35 / ASPD +15 / 半径 3.4 / 我方 45 真实灼烧每秒） | 半径 3.4 的赤红半透明罩层（能看出边界）+ **胸前压力表指针打进红区** + 双肩烟囱冒红汽 | **是**——这是「别打了，去拉阀门」的唯一信号 |
| **过热虚弱（9s）** | `buff-salami-overheat`（DEF ×0.42 / RES −25 / 移速 ×0.6 / 易伤 35%） | 罩层换成青蓝蒸汽并碎裂消散 + **表针回落** + 机体冒白汽 | **是**——这是「全力集火」的唯一信号 |

另外需要 `boss_salami_portrait.webp` + 4 张表情（`expr_normal` / `expr_focus` / `expr_hurt` / `expr_surprised`），命名对齐现有 `boss_ringpull_expr_*`。

---

## 七、音频缺口

| 资产 | 类型 | 说明 | 必需 |
| :--- | :--- | :--- | :--- |
| `bgm_boss_salami` | BGM | 数据里已声明 `exclusiveBgm: 'bgm_boss_salami'`，缺失时会回落 `resolveStageBgm` 的通用 Boss 曲，所以**不阻塞**，但 2-10 的专属战曲是提需单明确要求的 | P1 |
| `sfx_valve_vent` | SFX | 手轮转动 + 高压白汽喷出（约 0.8s） | P0 |
| `sfx_valve_rupture` | SFX | 领域被撕开的瞬间（金属崩裂 + 赤红闪光），必须与喷汽声**可分辨** | P0 |
| `sfx_boiling_oil_loop` | 环境 loop | 油面翻滚的低频咕嘟声，2-4 / 2-7 / 2-10 常驻 | P2 |
| `sfx_steam_sentry_fire` | SFX | 哨兵喷白雾（射程 1.9，会打到高台） | P1 |

---

## 八、优先级与排期建议

### P0（不落地机制就读不出来）

1. `boiling_oil` 的**贴图 + `bubbles` + `douse`**（三者是一套，缺 `douse` 就等于阀门少一个功能反馈）
2. `geothermal_valve` 的**全套部件 + `vent` + `rupture` 两个 clip**
3. 萨拉米的**领域 / 过热两态罩层**（不用等全套 rig，先用色块罩层也能读，但要能看出半径 3.4 的边界）
4. `sfx_valve_vent` / `sfx_valve_rupture`

### P1（影响手感与完成度，不影响能否通关）

5. 4 名敌人的战斗 rig（含 `heat-shield` 的护盾破裂帧、`steam-sentry` 的白雾弹道）
6. 4 名敌人的图鉴立绘（占位已能跑，真图替换零改动）
7. 萨拉米五表情头 + 立绘 + 4 张表情立绘
8. `bgm_boss_salami`
9. `sfx_steam_sentry_fire`

### P2（氛围，可后置）

10. 4 张场景底图（方案 B，见第二节）
11. 2-10 祭坛中央「压力表」场景物（领域开启的**场景内**提示，与 Boss 身上的表互补）
12. 2-8 阀门室天花板的成排蒸汽管道
13. `sfx_boiling_oil_loop`

---

## 九、交付规格速查

| 类型 | 格式 | 尺寸 | 备注 |
| :--- | :--- | :--- | :--- |
| 地形底图 | `.webp` 透明底 | 512×512（`canvas` / `origin` 均 256） | 与 `burn_caramel` 完全一致，可直接换文件 |
| 地形动画帧 | PNG RGBA | 256×256，6 帧 / 组 | 目录名 = clip id，帧名 `00.png` 起 |
| 装置部件 | PNG RGBA | 合进 256×256 `canvas`，`fittedSize` 按上表 | 必须有 `device.json` 的 `pivot` / `pivotUV` |
| 装置特效 | PNG RGBA | 256×256 | 靠关键帧缩放，不需要序列帧 |
| 敌人 rig | PNG RGBA 切件 | 按 `enemy-can-biscuit` 的成品尺寸 | 必须给 `rig.json` |
| 图鉴立绘 | `.webp` 透明底 | 对齐 `src/assets/enemies/codex/` 现有尺寸 | 文件名 = 敌人 ID |
| BGM / SFX | 与 `src/assets/audio/` 现有格式一致 | — | 文件名为音频 key（如 `bgm_boss_salami`） |

---

## 十、给美术的一句话总结

**这十关最省的做法是一张整图都不画**：现有 7 种地块 + 1 套沸油叠加贴图 + 1 套阀门装置 + 4 名敌人的 rig，就足够把「山道 → 炉街 → 熔岩阶 → 主炉祭坛」四段推进讲清楚；真要加，请按方案 B 只加 **4 张分区底图**，不要再往十张走。真正卡玩法的只有 P0 那四项——**沸油要有油在滚、阀门要有手轮和白汽、萨拉米要有表针和罩层**，其余都是加分项。
