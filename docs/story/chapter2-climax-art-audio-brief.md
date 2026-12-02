# 第二章剧情向美术与音频协同提需单（剧场底图、高潮 CG 与专属 BGM）

> **协作对象**：美术音频 Agent / 工程主控 Agent  
> **上游剧本依据**：[chapter2-script-rewrite.md](./chapter2-script-rewrite.md)（2-1 ~ 2-10 全 20 幕正式台本）  
> **关联机制/单位提需**：5 名新干员立绘/技能徽章/Q版头像及双 UP 卡池海报规格详见 [chapter2-operator-agent-brief.md](./briefs/chapter2-operator-agent-brief.md)；3 名香辛新敌兵与「高压釜统领」萨拉米贴图详见 [chapter2-enemy-agent-brief.md](./briefs/chapter2-enemy-agent-brief.md)；战场地图地形砖块详见 [chapter2-stage-agent-brief.md](./briefs/chapter2-stage-agent-brief.md)。  
> **规则说明**：剧场底图与 CG 严禁自带边框、对话框或文字水印；Suno BGM 遵循 [suno-and-sfx-guide.md](../audio-prompts/suno-and-sfx-guide.md)，**`Lyrics` 保持完全空白**，`Styles` 固定携带纯音乐与无缝循环尾缀。

---

## 一、第二章通用剧场场景底图（6 张新底图 + 1 张复用）

> **路径规范**：`src/assets/ui/backdrops/bg_*.webp`，画幅 `1536×1024`（横向宽屏），于 `src/assets/uiAssets.ts` 的 `THEATER_BACKDROP_LOADERS` 注册。  
> **通用画风咒语**：`Anime fairytale background illustration, Arknights meets Trickcal vibrant painterly style, warm crisp lighting, rich environmental storytelling, NO characters, NO people, NO text, NO UI elements, wide 3:2 shot`

| 资源键（`backdrop`） | 落盘文件名 | 复用覆盖幕次 | 画面构图与 GPT 生图核心描述 |
| :--- | :--- | :--- | :--- |
| **`spice-foothill-station`** | `bg_spice_foothill_station.webp` | `2-1`、`2-2`（共 4 幕） | 香辛炽邦山脚驿站与黑椒石阶入口：赤褐色火山岩山道旁矗立古铜雕纹界碑与大红灯笼牌坊，石路边停靠一只挂满肉桂枝与小铜铃的手推木车摊位，远景可见层层叠叠冒着暖金炊烟的炽邦山城阶梯。 |
| **`spice-charcoal-alley`** | `bg_spice_charcoal_alley.webp` | `2-3` 战前、`2-4` 战前（共 2 幕） | 下城区赤铜炭炉街与沸油石桥长廊：红砖与铸铁烟囱林立的下城工坊老街，街边嵌着半熄的赤铜老炭灶与拉风箱，窄石桥护栏旁零星残留着微泛橙光的辣油泼溅与白色冷雾余迹。 |
| `bakery-kitchen-warm` *(复用)* | *(已有资产)* | `2-3` 战后、`2-4` 战后（共 2 幕） | 复用第一章暖黄灯火后厨底图，表现流动甜品餐车内部的夜宵炉火与温馨氛围（零新增成本）。 |
| **`spice-viaduct-rail`** | `bg_spice_viaduct_rail.webp` | `2-5`（共 2 幕） | 黑椒高架运煤铁道：双层铸铁铆钉高架铁路横跨火山蒸汽峡谷，铁轨旁堆着倾斜货箱，金属栏杆和道闸铁皮上刷着张扬挑衅的橙红爪印涂鸦漆，暮色暖光映亮钢轨。 |
| **`spice-herb-greenhouse`** | `bg_spice_herb_greenhouse.webp` | `2-6`、`2-7`（共 4 幕） | 暖雾药膳玻璃温室与熔岩阶梯通道：拱形黄铜玻璃大棚里垂满桂花枝、风干草药束与一只只带淡蓝寒气的琉璃大陶缸，阳光穿过湿润轻雾照在青石水渠上，门外隐约通向冒着热浪的赤岩长阶。 |
| **`spice-sub-furnace`** | `bg_spice_sub_furnace.webp` | `2-8`（共 2 幕） | 地下万味副炉阀门室：前文明超巨型青铜管道与现代火山岩壁交错的地下深室，壁面嵌着古老冷蓝微光的刻度盘阵与几座厚重圆盘青铜泄压阀门，四周翻涌着微红地热蒸汽。 |
| **`spice-main-furnace`** | `bg_spice_main_furnace.webp` | `2-9`、`2-10`（共 4 幕） | 赤焰广场与主炉祭坛：开阔宏伟的玄武岩祭坛广场正中燃着不熄金色赤焰主炉，主炉四周环绕铸铁龙纹石栏与两座古代泄压阀门柱，天空被炽热霞光与翻卷高压白汽割成明暗两半。 |

---

## 二、第二章高潮专用单幅 Event CG（共 4 幅 · 按台词句全画幅触发）

> **呈现规范**：触发 `cgBackdropId` 时剧场播放器隐藏角色立绘并用 `object-contain` 完整铺满视口，因此**构图务必保持 1536×1024 横幅全场景完整，角色头部与重要道具留足边缘呼吸空间，切忌贴边裁切**。  
> 若遇 16+ 剪裁姿势（如茴香解胸甲、姜花薄纱贴近）遭到常规通道保守拦截，沿用本项目既定方案交由授权备用高自由度通道生成，并严格对齐日系清透厚涂画风。

| 资源键（`cgBackdropId`） | 落盘文件名 | 触发剧本与精确台词句 | 画面构图、16+ 张力与情绪要点 | 优先级 |
| :--- | :--- | :--- | :--- | :--- |
| **`cg_ch2_anise_midnight`** | `cg_ch2_anise_midnight.webp` | `ch2-2-3-after` 第 3~5 句 | **深夜偷吃反差名场面**：餐车微弱暖橘夜灯下，平时一板一眼的守城女官**炙铜·茴香**解开了前胸厚重的赤铜胸甲皮带透口气，露出修身内衬锁骨与微泛红晕的脸颊耳尖；她正偷偷把半块拉丝融化辣蜜牛角包咬在唇边，突然听见门帘动静惊慌回眸瞪大微光龙瞳，嘴角还沾着一点蜜糖芝麻屑，桌面摆着小记事本与铁尺。 | **高（P1）** · 确立茴香外冷内热反差萌 |
| **`cg_ch2_ginger_cooldown`** | `cg_ch2_ginger_cooldown.webp` | `ch2-2-6-after` 第 3~5 句 | **16+ 直球贴近降温名场面**：午后温室碎金柔光穿过摇曳薄纱与桂花清雾，**蜜珀·姜花**慵懒斜倚在阴凉竹藤软榻边缘，穿轻薄半透琥珀药膳纱袖微露精致肩颈锁骨与修长双腿，一手托着凝满水珠的冰镇桂花姜蜜玻璃碗，另一只白皙指尖沾着一缕晶亮蜜珀糖浆凑近镜头第一人称视角，半阖琥珀美眸带着狡黠又软糯的笑意轻哄着靠向玩家肩头。 | **高（P1）** · 第二章核心 ★3 情感名场面 |
| **`cg_ch2_ancient_resonance`** | `cg_ch2_ancient_resonance.webp` | `ch2-2-8-after` 第 2~5 句 | **20% 轻科幻高光突破**：昏暗炙热的地下青铜阀门室里，一道冷静纯粹的冷蓝色前文明全息弧光骤然从主控石碑与玩家胸前遗物工牌同时绽放，半空中浮现残缺却工整的古代管网数据波纹；身后两座巨型青铜泄压阀门轰然喷涌洁白降温冰雾冲散漫天赤红热浪，前方的可颂、绯椒、茴香与库敏抬手遮光震撼仰望。 | **高（P1）** · 全章核心世界观暗线爆发 |
| **`cg_ch2_salami_autoclave`** | `cg_ch2_salami_autoclave.webp` | `ch2-2-10-before` 第 1~2、4 句 | **关底 Boss 压迫感降临**：火光冲天的赤焰主炉玄武岩祭坛尽头，身披铆钉白铜耐压重甲、肩立双座喷吐白汽的高压烟囱的**「高压釜统领」萨拉米**冷峻屹立。他胸腹嵌着的巨大机械压力表红指针稳稳停在 `121℃` 红线，左手厚重旋转铸钢锅盖巨盾重重砸地，漫卷白雾与橙红炉火形成窒息级工业压迫感。 | **高（P1）** · 呼应第一章白锡女爵登场 CG |

---

## 三、剧场辅助 NPC 立绘需求（轻量可控）

| 角色代号 | 中文名 | 在剧本中的作用 | 美术建议与工程处理 |
| :--- | :--- | :--- | :--- |
| **`npc-elder-huajiao`** | **「赤铁」花椒长老** | `2-8`、`2-9`、`2-10` 核心见证 NPC（绯椒与茴香之师，最终替甜辣正名） | **推荐补 1 张通用立绘（P2）**：身着朱红绣金长老宽袍、白眉短须、神情威严却腰挂旧铜勺的炽邦老龙裔宗师半身像（可先以默认平静表情复用，无需 6 套表情差分）；若美术档期紧张，当前 `TheaterDialogPlayer` 亦支持自动回退徽章显示。 |
| **`npc-fridge-zero`** | **未知古代播报** | `2-8` 战后通过墙体冷蓝控制台发声的前文明总控音 | **零美术开销**：剧本已配置 `side: 'center'` 配合 `cg_ch2_ancient_resonance` 全画幅展示，不占左右立绘位，无需任何角色头像。 |

---

## 四、第二章专属 Suno BGM 提需（`Lyrics` 留空）

> **复用说明**：
> - `2-5` 战前拉环登场句及 `2-5` 战斗已直接绑定既有曲目 **`bgm_boss_ringpull`**。
> - `2-8` 战后古代共鸣及 `2-10` 战后收尾已直接绑定既有曲目 **`bgm_theater_tension`**。

### 1. 「高压釜统领」萨拉米专属战斗/登场曲：`bgm_boss_salami`（**P1 必做** · 对应 `2-10` Boss 战与 `ch2-2-10-before` CG）
- **文件落盘建议**：`src/assets/audio/bgm/bgm_boss_salami.mp3`
- **工程绑定**：`enemy-boss-salami.exclusiveBgm = 'bgm_boss_salami'`，并于 `defaultBgmPack.ts` 注册为命名曲目；过关切出或点选下一关时自动由现有基础/覆盖双层 BGM 系统平滑停曲。
- **情绪定位**：冷酷、沉重、精密高压蒸汽工业压迫感与赤焰祭坛史诗碰撞，节奏利落有重型活塞和铜锣冲击力，区别于卡娜蕾的巴洛克冰冷悲悯。
- **Suno `Styles` 提示词**：
  ```text
  instrumental, no vocals, heavy industrial orchestral anime boss battle BGM, driving low brass, metallic anvil and steam piston percussion, blazing distorted cello ostinato, tense urgent heroic strings, fierce fiery showdown atmosphere, steady 150 BPM, seamless loopable video game boss music, clean studio mix
  ```

### 2. 香辛炽邦市集与日常剧场氛围曲：`bgm_ch2_spice_fest`（**P2 可选加分** · 对应 `2-1` / `2-4` / `2-6` 炽邦剧场）
- **文件落盘建议**：`src/assets/audio/bgm/bgm_ch2_spice_fest.mp3`
- **情绪定位**：热烈、俏皮、充满市井香料集市与炭火锅气的生活喜剧感（未实装时剧场自动优雅保持现有日常音乐，不影响上线）。
- **Suno `Styles` 提示词**：
  ```text
  instrumental, no vocals, upbeat lively fantasy market visual novel BGM, rhythmic acoustic guitar, warm marimba, playful wooden percussion, bright tambourine and handpan, cheerful bustling spice bazaar fairytale vibe, steady 112 BPM, seamless loopable background music, clean studio mix
  ```

---

## 五、给工程主控 / 美术音频 Agent 的接入对照

1. **底图与 CG 注册**：6 张新 `bg_spice_*.webp` 与 4 张 `cg_ch2_*.webp` 落盘至 `src/assets/ui/backdrops/` 后，补充至 `src/assets/uiAssets.ts` 的 `THEATER_BACKDROP_LOADERS` 映射表。
2. **音乐注册**：`bgm_boss_salami.mp3`（及可选 `bgm_ch2_spice_fest.mp3`）落盘至 `src/assets/audio/bgm/` 后，于 `src/audio/defaultBgmPack.ts` 调用 `registerNamedBgmTrack`。
3. **剧本正式入库时机**：待干员 Agent（5 名新干员 ID）、敌人 Agent（3 新兵 + `enemy-boss-salami`）与关卡 Agent（`stage-2-1` ~ `stage-2-10`）分支定稿合入或对齐后，再将 [chapter2-script-rewrite.md](./chapter2-script-rewrite.md) 转为 `src/data/chapter2Scripts.ts` 并同步完成自动化测试与回归。
