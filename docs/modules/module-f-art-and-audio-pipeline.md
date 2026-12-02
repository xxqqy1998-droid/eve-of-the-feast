# 模块 F：正式美术、音频与多 Mod 高性能懒加载管线（技术规格书）

> 状态：**全链路已在「泡芙·可颂（`op-croissant`）」实机跑通验证（Stage 8~9）**
> 定位：固化从 GPT Image / ComfyUI / Suno / Kenney CC0 / 本地 Qwen3-TTS 到游戏实机的端到端标准化管线、目录约束与内存生命周期铁律，供后续批量补齐初始干员及模块 E 甜品工坊遵循。

---

## 1. 美术风格与 UI 展示口径（已拍板）

1. **双比例协同定位（外围局部小景立绘 × 局内 Q 版甜品动骨）**：
   - **干员正式立绘（精一 / 精二 / 时装皮肤）**：采用 **《明日方舟》/《碧蓝幻想》式真实比例日式少女 ACG 立绘（5.5~6.5 头身）**，整体保持**甜美、可爱、纯真**的奶油甜品幻想基调。
   - **透明底“局部小景 / 异形贴纸式”立绘构图（Die-Cut Vignette）**：不在整张矩形画布铺满背景 CG，而是仅在角色身后绘制**与人设强绑定的局部背景小景与装饰元素**（精一配轻量甜品纹章/台座，精二配半截取景拱门/甜品器皿/光环/丝带），**外围其余全部留作透明通道**，与 UI 半透明面板顺滑融合不裁切。
   - 透明底素材在深色背景上验收发丝、手臂、武器与饰品之间的空隙。去底时保留服装、眼白、反光和特效原有的浅色区域。
   - **局内小人与图鉴预览**：统一使用 **Trickcal 风 12 骨 Q 版动骨模型（`DessertRigPlayer`）**，在干员档案页直接嵌入实时 `RigModelPreview` 动骨预览（无需额外生成 Q 版静态立绘）。
2. **关键界面展示规范**：
   - **主大厅（`HomeView`）**：左侧为功能入口与指挥室简报，右侧为无边框开放式看板娘大立绘舞台；顶栏带安全间距不遮挡台词气泡；支持 **3 句主界面问候台词与对应语音 1:1 轮播匹配**（`homeTap`, `homeTap2`, `homeTap3`）及 `中文 / 日本語` 配音切换。
   - **干员档案（`OperatorRosterView`）**：
     - 左侧列表：`128×128` 方框头像（`avatar.webp`），**必须完整包含头饰、帽子与后发卷尾**，不可只裁切裸头。
     - 中央主看板：右侧舞台支持 **精一（E1）/ 精二（E2）/ 时装皮肤** 切换；左侧信息面板采用**从右向左不透明度递增的渐隐半透明遮罩**，兼顾立绘通透感与属性易读性。
     - 信息面板内：左上嵌入 `RigModelPreview` 实时 Q 版小人；每个技能展示 `64×64` 无多余内留白的圆角技能图标；VO 区域按 `2×4` 网格展示 **8 个标准语音槽位**并支持独立切换中/日语试听。
     - 最右侧：竖排职业筛选栏。

---

## 2. 已跑通的美术生产链路与标准产物规范

### 2.1 多工具分工与省额度合并铁律
1. **禁止占用编程 Agent 原生生图额度**：批量生图统一由 GPT Image（自然语言提示词）或本地 ComfyUI（Anima / Pony / Z-Image）产出。
2. **严禁经由聊天窗口压缩图转存**：GPT 生图后必须从**本地原始输出目录读取原生透明 RGBA（或无压缩纯白底 `#FFFFFF`）PNG**，再交由脚本转码，严禁通过 JPG 缩略图二次保存导致锯齿或画质受损。
3. **小件合并产出铁律**：技能图标、道具、Buff 徽章等精细度要求适中的 1:1 小图，**必须合并成单张网格合图（如 `2×1`、`2×2`、`3×2`、`2×3`）一次性生成**，网格间留足纯白空白、禁止画分割线和文字，随后交由脚本切分并缩至 `256×256`。

### 2.2 单名干员完整美术目录结构与尺寸标准
每名干员产出两套资产目录（以可颂为例，`croissant` 为资产键 `assetId`）：

1. **外围 UI 目录：`src/assets/characters/<assetId>/`**
   - `portrait.webp`：精一（E1）透明底立绘，**原生分辨率（max height `1536px`，标准 `1024×1536` RGBA WebP `quality=96`）**，不降采样。
   - `portrait_e2.webp`：精二（E2）晋升透明底立绘，**`1024×1536` RGBA WebP `quality=96`**。
   - `avatar.webp`：**`128×128` 透明 WebP**，由 Q 版头/后发/头饰按骨骼比例合成（或精细抠底方框构图），完整包含头饰与后发。
   - `skill_s1.webp` / `skill_s2.webp`：**`256×256` RGBA WebP `quality=96`**，通过脚本 `alpha>12` **零外边距紧贴裁切（flush crop）**，确保界面 `64×64` 圆角槽内填满无白边/空圈。
2. **战斗 Q 版 12 骨切片目录：`src/assets/characters/<assetId>_rig/`**
   - **10 张标准结构分件 RGBA PNG**：
     `head.png`、`hairBack.png`、`hat.png`、`torso.png`、`armFront.png`、`armBack.png`、`legFront.png`、`legBack.png`、`weapon.png`、`shield.png`（若该职业无盾牌，则改为副手饰件/法典/药瓶等，或在骨骼配置中省略对应挂件）。
   - **4 张整头表情差分 RGBA PNG（`2×2` 合图切片）**：
     `head_happy.png`、`head_focus.png`、`head_hurt.png`、`head_blink.png`。**关键铁律：4 张差分图必须与 `head.png` 保持完全一致的像素画布尺寸（如 `232×230`）与轮廓居中对齐**，才能让 `DessertRigPlayer` 在受击/出招/眨眼时切换表情零跳变。
3. **标准化处理脚本**：
   - 使用 [scripts/process_art_assets.py](../../scripts/process_art_assets.py)：
     - `portrait` 子命令：裁切透明边缘留 `12px` pad，输出 `<=1536px` 高保真 `WebP q96`（加 `--remove-white` 可自动洪水填充清除边缘纯白底并保留主体高光）。
     - `icons` 子命令：按 `--cols` / `--rows` 切分合图、边缘透明裁紧并铺满输出 `256×256 WebP q96`。
     - `expressions` 子命令：切分 `2×2` 表情头并用 `--ref-head head.png` 像素级对齐尺寸。

---

## 3. 抗数 GB 多 Mod 卡顿架构：`AssetLifecycleManager`（核心性能铁律）

针对长期安装大量 Mod 后“启动慢、翻页卡顿、显存爆炸”痛点，强制采用**两级生命周期隔离**：
1. **启动期零大图加载（Metadata-Only Boot）**：
   - 启动及读取干员列表时，仅加载轻量 TS/JSON 元数据与 **`128×128` 头像缩略图（几 KB/人）**；E1/E2 大立绘与 10 部件骨骼图集一律不得首屏静默全量导入。
2. **按需懒加载 + 引用计数销毁（[AssetLifecycleManager.ts](../../src/assets/AssetLifecycleManager.ts) & [characterAssets.ts](../../src/assets/characterAssets.ts)）**：
   - **UI 立绘（`portrait:<id>`）**：仅在进入大厅看板、点开干员详情或切换 E1/E2/皮肤时异步解码加载，采用**有界 `lru` 缓存**自动淘汰久未查看的大图。
   - **战斗动骨集（`rig:<id>`）**：仅在进入关卡或 Rig Lab 时通过 `preloadBattleRigs(scope, squadIds)` 加载**本场实际出战成员（≤12 人）**；**离开战斗场景/卸载组件时立即递减引用计数并执行 `texture.destroy(true)` 销毁显存纹理**。

---

## 4. 已跑通的三轨音频与中/日双语配音（VO）标准链路

详细提示词与参数操作参见 [docs/audio-prompts/suno-and-sfx-guide.md](../audio-prompts/suno-and-sfx-guide.md)。

1. **BGM 音乐轨道（Suno `Songs + Advanced`）**：
   - 生成时保持 `Lyrics` 为空以输出纯音乐，并在 `Styles` 加入 `instrumental, no vocals, loopable background music`。
   - **实机资源**：`Pastry Shop Waltz.mp3` 在大厅、图鉴和选关共享播放。战斗优先读取关卡 `bgmTrack`，接着按出场配置顺序选首领或其他敌人的 `exclusiveBgm`。缺少配置或音轨未注册时，首领场景使用 40 秒循环《锡门前的对峙》（`bgm_boss.ogg`），常规战斗沿用程序配乐。1-5、1-10 分别使用拉环和卡娜蕾的战曲，剧情高潮曲按台词触发。[配乐注册](../../src/audio/defaultBgmPack.ts)
   - **音频引擎机制**：[SoundManager.ts](../../src/audio/SoundManager.ts) 内置首次用户手势自动恢复播放解锁、BGM/VO 独立静音与音量记忆、以及播放语音时对 BGM 自动温柔压低闪避（`* 0.55`）。
2. **SFX 音效轨道（Kenney CC0 11 条基础包）**：
   - 存放于 `src/assets/audio/sfx/`（附 [LICENSE-KENNEY-CC0.txt](../../src/assets/audio/sfx/LICENSE-KENNEY-CC0.txt)），由 [defaultSfxPack.ts](../../src/audio/defaultSfxPack.ts) 预加载解码至 Web Audio 内存池，保留程序化合成作为无文件兜底。
3. **角色中/日双语配音轨道（本地 `Qwen3-TTS` 工作流）**：
   - **本地工具路径**：`E:\ai work\gpt\game-voice-tts`（`TTS.cmd doctor` 验证 CUDA / BF16 -> `TTS.cmd design` 为角色设计并固化 6~7s 中文参考音色 -> `TTS.cmd render` 使用同一参考音色跨语种克隆输出 `zh` 与 `ja` 全套语音）。
   - **标准 VO 槽位（`VoiceLineSlot`）**随技能数显示。通用 7 槽，二、三技能各增加 1 槽。
     | 槽位键（TS） | TTS `event` 名 | 用途与匹配规则 |
     | :--- | :--- | :--- |
     | `homeTap` | `hometap` | 大厅看板第 1 句问候（图文语音 1:1 同步） |
     | `homeTap2` | `hometap2` | 大厅看板第 2 句问候（图文语音 1:1 同步） |
     | `homeTap3` | `hometap3` | 大厅看板第 3 句问候（图文语音 1:1 同步） |
     | `deploy` | `deploy` | 战场部署登场 |
     | `select` | `select` | 战斗点击选中待命 |
     | `skill1` | `skill1` | 一技能发动 |
     | `skill2` | `skill2` | 二技能发动 |
     | `skill3` | `skill3` | 三技能发动 |
     | `victory` | `victory` | 作战胜利结算 |
   - **统一音频后处理脚本**：使用 [scripts/process_vo_assets.py](../../scripts/process_vo_assets.py) 批量裁除多余首尾静音（保留 45ms 前导 / 65ms 尾音 + 5ms 淡入淡出）并归一化至 `-1.5 dBFS`（RMS ≤ `-14 dBFS`），输出 24kHz 16-bit 单声道 PCM `.wav` 至 `src/assets/audio/vo/<assetId>/{zh,ja}/<slot>.wav`。
   - **双语字幕展示规范**：玩家可通过大厅或图鉴的 `配音：中文 / 日本語` 开关实时切换语音（存档记忆在 `saveStore.ts`）；**图鉴试听卡片内随语种预览 `textJa` 日语台词，主大厅气泡与战斗触发事件始终输出中文可读台词 `text`**，兼顾原汁原味日配听感与中文玩家无障碍阅读。

---

## 5. 敌人动骨分级规范

- **量产敌人**交简易动骨，通常用 **4–6 个**透明分件。至少有待机、移动循环、攻击、受击、失格退场。原地播放时要能看出部件各自的动作。
- **非人形首领和关键精英**交 **8–10 个**部件的强化动骨，按造型拆武器、重甲、触手等关键部位。
- **拉环和卡娜蕾等需要保留干员复用能力的人形首领**沿用第 2.2 节的干员骨架和分件命名，交同尺寸对齐的表情差分、可编辑动作与武器挂点。首领特效独立交付。
- 各类正式交付包含可编辑绑定与动作、透明分件、组装对位、动作预览及出手点。单张站姿可作对位参考。首批敌人的动作和验收样例见[制作需求单](../art-prompts/terrain-and-enemies-assets-brief.md)。
- 已接入 18 套敌人动骨（原三套和补齐批十五套）。只加载本关出场敌人的分件和特效。弹道从武器挂点出发，护盾、破盾、显形和棉花糖兵受推跟随实战状态。无人机的飞行部件与地面影子分开绘制。
- 作战图鉴和选关敌情按敌人 ID 读取 `src/assets/enemies/codex/` 中的透明 WebP。普通敌人使用交付包的组装图裁去空白并压缩，列表与详情共用。拉环和卡娜蕾使用交付头像，详情沿用剧情立绘。选关敌情在缺少该敌人的正式素材时沿用原占位图。
- 七种原创基础格沿用来源色。七种特殊格按关卡的地形特性叠加透明贴图，灼烧和加速带按战斗时间播放，点击详情保留原效果说明与数值。

## 6. 战场道具与敌方声音接入

- 装置以解算结果驱动 `device.json` 的动作。留声机按充能、接管和实弹发射切换动作，唱片在盘面旋转，弹道从号角口出发。糖果炸弹在触发帧隐藏主体并播爆破。补给台在实际回复时播周期动作，手动补给优先显示。预设箱和玩家箱分别加载，玩家箱放置和拆除各有动作。
- 中日剧场录音按台词 ID 和现行中文台词匹配。第一章重写后，已保留的 20 个旧版剧场音频文件暂不触发，新台词以字幕展示，等待重录。翻页、跳过与关闭都停止上一句。战斗中根据出场、出手、护盾、闪避与退场继续播短句。
- 音频交付的 WAV 原件留在交接包。游戏使用转码的 Ogg。随事件使用 55 条音效，另四条口哨、短笑或衣物拟音留作剧情演出备选。
