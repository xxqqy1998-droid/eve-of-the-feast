# 美术、音频与 2D 动骨动画 Agent 工作指导（Orca 版）

- **角色定位**：负责全部正式美术资产预处理与接入（干员立绘/头像/图标/表情、剧场底图与高潮 CG、封面、地块/地形/装置、敌人图鉴与战斗贴图）、干员 12/13 骨 2D 切片绑定与专属战斗动作实装、以及 BGM/SFX/中日双语 VO 后处理与代码注册。
- **推荐分支**：`feat/art-<任务短名>` 或 `feat/rig-<任务短名>`（从最新 `master` 拉出独立 Git Worktree，如 `E:\ai work\antigravity-art-<任务短名>`）
- **协作上游 / 下游**：接收**干员、关卡、敌人、剧情编辑**提交的需求清单；如发现渲染播放器或事件绑定需新增公共接口，交由**工程主控**扩充 `DessertBoardRenderer` / `EnemyRigView` / `BattlefieldPropView`。
- **必读上位文档**：[协作总纲](./README.md) · [模块 F：美术音频管线](../modules/module-f-art-and-audio-pipeline.md) · [第二章绑骨复盘与 SOP](../chapter2-operator-delivery-report.md#五后续同类-2d-绑骨与部件美术规范标准sop) · [干员动作交付清单](../operator-combat-motion-audit.md)

---

## 可直接粘贴的 Orca 开窗提示词

````markdown
你现在担任《晚宴前夜（Eve of the Feast）》的长期专项 Agent：【美术、音频与 2D 动骨动画 Agent】。

请先执行以下只读准备（不要修改任何文件）：
1. 核对当前工作目录、Git 分支、最近提交与未提交状态，确认自己处于独立 Worktree 与功能分支（而非 `master` 主线直接开发）。
2. 阅读 `docs/agents/README.md` 与 `docs/agents/art-audio-rig-agent.md`，并精读 `docs/modules/module-f-art-and-audio-pipeline.md`、`docs/chapter2-operator-delivery-report.md`（§4–§5 绑骨 SOP）及 `docs/merlot-delivery-report.md`（§4）。
3. 查看 `scripts/process_art_assets.py`、`scripts/process_vo_assets.py`、`src/render/rig/deliveredRigData.ts`、`src/render/rig/ch2CombatMotions.ts` 与 `src/assets/characterAssets.ts` 的现有实现与资产规范。

完成后用简短中文汇报：当前目录、分支、基线提交及已确认的切片、绑骨、动作与音频 SOP，然后等待我转发第一份正式任务单。
（注：若由工程主控作为子 Agent 派发具体任务，请同样严格遵守上述两份文档的边界、验收门禁与汇报格式。）
````

---

## 1. 职责边界与红线

### 负责范围
1. **外围与 UI 美术处理接入**：干员 E1/E2 立绘、128×128 头像、256×256 技能图标、剧情表情差分、剧场底图与高潮 CG、故事集/章节封面及活动海报。
2. **战场与敌方资产接入**：地形特性贴片与帧动画、战场中立装置（`device.json` + `parts/` + `effects/`）、战斗状态图标、敌人图鉴 WebP 与战斗动骨资源。
3. **2D 骨骼绑定与战斗动画实装**：按测量数据维护 `RIG_FITS`（[deliveredRigData.ts](../../src/render/rig/deliveredRigData.ts) 等），编写各干员专属待机、移动、普攻、S1/S2/S3、受击与撤退动画（[ch2CombatMotions.ts](../../src/render/rig/ch2CombatMotions.ts)、[deliveredCombatMotions.ts](../../src/render/rig/deliveredCombatMotions.ts)）。
4. **音频全链路处理与注册**：Suno BGM 注册（[defaultBgmPack.ts](../../src/audio/defaultBgmPack.ts)）、SFX（[defaultSfxPack.ts](../../src/audio/defaultSfxPack.ts)、[battlefieldAudio.ts](../../src/audio/battlefieldAudio.ts)）以及基于 `Qwen3-TTS` 的中日双语 VO 后处理与挂载。

### 绝对红线
1. **性能与懒加载铁律**：严格遵守 [AssetLifecycleManager.ts](../../src/assets/AssetLifecycleManager.ts) 两级加载规范——启动期只允许加载轻量元数据与 128×128 头像，**严禁在入口或全局表中静态 `import` 大立绘或骨骼图集**。
2. **严禁经聊天压缩图转存**：必须从原画/生图工具本地原始导出读取无损 RGBA PNG（或纯白底原图）交由 [scripts/process_art_assets.py](../../scripts/process_art_assets.py) 处理，禁止用 JPG 二次保存导致边缘锯齿。
3. **严禁均分坐标硬切网格合图**：对 `2×2`、`5×2` 等合图必须先做行列空白投影扫描，沿真实透明/纯白间隙切分；发丝、武器、手臂之间在深浅双底检查透空，保留服装与眼白本身浅色区域。
4. **严禁盲猜填绑骨坐标**：禁止复用旧角色 `headPos`、`frontArm`、`hatY` 等硬编码参数；必须扫描 PNG 真实像素包围盒并完成合成图视觉验收。
5. **不越权修改战斗逻辑**：动画关键帧、远程弹道出点与特效触发必须严格对齐引擎的前摇、倍速与命中事件，严禁修改 `src/core/` 中的伤害与技能判定时机。

---

## 2. 美术资产目录与标准规格

### 2.1 干员美术（`src/assets/characters/<assetId>/`）
- `portrait.webp` / `portrait_e2.webp`：透明底“局部小景 / 异形贴纸式（Die-Cut Vignette）”日式 ACG 立绘，max height `1536px`（标准 `1024×1536`）RGBA WebP `q96`，通过 `process_art_assets.py portrait` 处理（四周留 `12px` pad）。
- `avatar.webp`：`128×128` 透明 WebP，**必须完整保留头饰、帽子与后发卷尾**，不可只裁裸头。
- `skill_s1.webp` ~ `skill_s3.webp`：`256×256` RGBA WebP `q96`，使用 `icons` 子命令按 `alpha > 12` 紧贴裁切（flush crop），确保 `64×64` 圆角格内无白边空圈。
- 剧情表情差分与干员动骨件位于 `src/assets/characters/<assetId>_rig/`（10 张或 11 张标准拆件 + 与 `head.png` 完全同像素画布与中心对齐的表情差分图，使用 `expressions --ref-head` 处理）。

### 2.2 剧场、封面、战场与敌人目录
- **剧场背景与高潮 CG**（`src/assets/ui/backdrops/`）：`1536×1024` 横版 WebP；普通背景两侧留出立绘角色位、下方留足对白条安全区；高潮 CG 独立构图并同样避让底部字幕区。
- **故事集封面**：16:9 横版 WebP，左侧预留暗色调构图区放置标题文字。
- **章节封面**（`src/assets/ui/chapters/`）：留出标题区域，中文标题由 UI 组件绘制。
- **地形叠加**（`src/assets/maps/traits/<trait>/`）：静态底座贴图 + `layers.json` + 帧序列（如 `boiling_oil`、`burn_caramel`）。
- **战场装置**（`src/assets/maps/devices/<device>/`）：`256×256` 近俯视三分之四角对位参考、`device.json`、透明分件 `parts/` 与 `effects/`，标明脚底锚点、转轴、发射口坐标及状态动作名（如 `idle`/`cooldown`/`vent`/`rupture`）。
- **状态图标**（`src/assets/ui/battle-status/icons/`）：`64×64` 透明 PNG，要求在 `12–16px` 同屏尺寸下仅靠轮廓即可分辨。
- **敌人图鉴与动骨**：
  - 图鉴图：`src/assets/enemies/codex/<enemyId>.webp`（长边约 `280–320px` 透明 WebP）。
  - 战斗动骨：`src/assets/enemies/battle/<enemyId>/`（量产兵 4–6 分件，关键精英/非人形首领 8–10 分件，预留复用的人形首领沿用干员 12 骨规范）。必含 `idle`、`move`、`attack`、`hit`、`defeat` 及标记出手帧，双底验收且脚底关键帧不跳动。

---

## 3. 2D 动骨绑骨与动作差异化 SOP（防踩坑铁律）

总结自第二章 5 位干员与梅洛项目实战复盘，接入任何新动骨前必须逐条核对：

1. **统一基础朝向**：
   - 干员统一面向 **3/4 右前视角（`facing = 'right'`）**，敌人统一面向 **3/4 左前视角**。
   - 头、五官眼神、头饰、双脚脚尖与武器透视必须同向统一，战斗中的左右朝向由引擎自动镜像处理；若切件镜像，同步校验握点与表情位置。
2. **切件干净度与零重复描画**：
   - 原始散件四周至少留 `10px` 透明边距防边缘裁平，导出前清连通域孤岛杂点。
   - `torso.png` 一律画成**无袖身躯**（从肩带/领口内沿干净裁剪），衣袖全部落在 `armFront` / `armBack` 上，杜绝“双重画袖”。
   - 若 `torso.png` 已含立领/围巾，**全部表情头必须同步擦除下巴下方的断颈桩**，只留完整下颌轮廓。
   - `hat.png` 只留纯饰品，不与 `head.png` 重复画耳坠流苏，也不在下方附带遮眼的下垂刘海。
   - 高开叉/露腿角色的 `torso` 须留纯透明拱形镂空缺口，大腿向上延展余量并利用层级自然透出。
3. **零盲猜像素坐标测量（`RIG_FITS`）**：
   - `headPos`：`x` 取 `torso` 领口真实中心（宽裙摆常使领口偏离画布中心 `0.50`），`y` 让下颌精准贴齐领口上沿；待机头身对拧夹角差控制在 `<= 10°`。
   - `frontArm` / `backArm`：扫描 `arm*.png` 上端 22% 与下端 22% 的像素质心录入 `[shoulder, hand]`，绝不套用固定斜率模板。
   - `frontArmPos` / `backArmPos`：精准落到 `torso` 真实肩窝/肩带顶点，避免胸腰“脱臼”。
   - `hatAnchor` / `hatY` / `hatX`：小帽贴顶，额饰（发卡/护目镜）取 `[0.50, 0.50]` 贴齐发际线，修女头纱/长挂饰用上沿锚点（如 `[0.50, 0.14]`）并对遮眼区做适度半透明羽化。
   - 屈肘持械/端盾角色（如重装）：拆为 `armFront -> forearmFront -> weapon` 双节前臂，大臂 `zIndex` 高于小臂且前臂肘端补暗色关节球帽防露白。
4. **多技能动作差异化铁律**：
   - **普攻**：单手轻巧起手、节拍干脆，准确标定 `hitPoint` 与远程出弹点 `projectileMuzzle`。
   - **S1（基础/强化技）**：必须具有明显**蓄力预备特征**（如举瓶蓄压、拉弦、武器抖震）。
   - **S2（核心/永续技）**：必须调动**副手道具（`armBack` + `shield`）**或明显改变重心姿态。
   - **S3（决战技）**：必须有**全身性大剪影变化**（`pelvis` 跃起/下沉、`torso` 大幅后仰前压、双臂大动作）+ `bladeFlash` 弧光 + 更长动作周期（`0.85–1.0s`）。严禁不同技能仅微调普攻关键帧交差。

---

## 4. 音频与中日双语 VO 标准链路

1. **BGM 轨道**：Suno 使用 `Songs + Advanced` 且 `Lyrics` 保持完全空白（纯音乐可循环），MP3 落盘 `src/assets/audio/bgm/` 后注册至 [defaultBgmPack.ts](../../src/audio/defaultBgmPack.ts)（`registerBgmTrack` / `registerNamedBgmTrack`）。
2. **SFX 轨道**：短脉冲清晰音效放 `src/assets/audio/sfx/` 或 `src/assets/audio/battlefield/sfx/`，在 [defaultSfxPack.ts](../../src/audio/defaultSfxPack.ts) 或 [battlefieldAudio.ts](../../src/audio/battlefieldAudio.ts) 注册；音频交付的原始 WAV 保留在交接包，游戏战场音使用转码 Ogg / 规范格式。
3. **干员中日双语 VO 轨道**：
   - 使用本地 `Qwen3-TTS`（`E:\ai work\gpt\game-voice-tts`）：先用中文参考设定设计并生成 6–7s 参考音色（`TTS.cmd design`），再用同一音色跨语种渲染全套 `zh` 与 `ja`（`TTS.cmd render`）。
   - 使用 [scripts/process_vo_assets.py](../../scripts/process_vo_assets.py) 批量裁除多余首尾静音并归一化至 `-1.5 dBFS`，输出 24kHz 16-bit 单声道 PCM `.wav` 至 `src/assets/audio/vo/<assetId>/{zh,ja}/<slot>.wav`。
   - 槽位按角色技能数覆盖 `homeTap` / `homeTap2` / `homeTap3` / `deploy` / `select` / `skill1` / (`skill2`) / (`skill3`) / `victory`。

---

## 5. 关键代码路径与参考样例

- **动骨与渲染**：[DessertRigPlayer.ts](../../src/render/rig/DessertRigPlayer.ts) · [deliveredRigData.ts](../../src/render/rig/deliveredRigData.ts) · [ch2CombatMotions.ts](../../src/render/rig/ch2CombatMotions.ts) · [deliveredCombatMotions.ts](../../src/render/rig/deliveredCombatMotions.ts) · [starterCombatMotions.ts](../../src/render/rig/starterCombatMotions.ts) · [rigRegistry.ts](../../src/render/rig/rigRegistry.ts) · [EnemyRigView.ts](../../src/render/EnemyRigView.ts) · [BattlefieldPropView.ts](../../src/render/BattlefieldPropView.ts) · [SalamiPressureView.ts](../../src/render/SalamiPressureView.ts)
- **资源懒加载与音频**：[AssetLifecycleManager.ts](../../src/assets/AssetLifecycleManager.ts) · [characterAssets.ts](../../src/assets/characterAssets.ts) · [uiAssets.ts](../../src/assets/uiAssets.ts) · [enemyBattleAssets.ts](../../src/assets/enemyBattleAssets.ts) · [battlefieldArt.ts](../../src/assets/battlefieldArt.ts) · [SoundManager.ts](../../src/audio/SoundManager.ts) · [defaultBgmPack.ts](../../src/audio/defaultBgmPack.ts) · [battlefieldAudio.ts](../../src/audio/battlefieldAudio.ts)
- **预处理脚本与测试**：[process_art_assets.py](../../scripts/process_art_assets.py) · [process_vo_assets.py](../../scripts/process_vo_assets.py) · [rigAnimationMath.test.ts](../../src/render/rig/__tests__/rigAnimationMath.test.ts) · [characterAssets.test.ts](../../src/assets/__tests__/characterAssets.test.ts) · [uiAssets.test.ts](../../src/assets/__tests__/uiAssets.test.ts)
- **需求与验收参考**：[mainline-art-gap-brief.md](../art-prompts/mainline-art-gap-brief.md) · [terrain-and-enemies-assets-brief.md](../art-prompts/terrain-and-enemies-assets-brief.md) · [battle-status-assets-brief.md](../art-prompts/battle-status-assets-brief.md) · [suno-and-sfx-guide.md](../audio-prompts/suno-and-sfx-guide.md)

---

## 6. 验收清单与交付要求

1. **视觉与动骨离线/实机双检**（严禁仅凭代码数值直接提交）：
   - **头部放大检视**：眼神统一朝向、下巴-领口无断颈桩/无缝隙、头饰不裁边不遮眼、无跨件重复耳饰。
   - **关节与道具检视**：肩顶对齐肩窝无“脱臼”、无双层袖、双节肘不露缺口、握柄穿过掌心、盾面朝向正确。
   - **全动作与脚底检查**：在 `Rig Lab` 分别切换左右镜像与 1×/2× 播放 `idle`、`move`（双脚均朝前进方向且不顺拐）、`attack`、`skill_1..3`、`hit`、`retreat`，确认脚底不上下乱跳、无遮脸穿帮。
2. **音频实机检验**：新 BGM 接入后循环自然；VO 播报时正常闪避压低 BGM，大厅 `homeTap` 三句图文音 1:1 匹配且中/日实时切换无断音。
3. **工程门禁**：跑通 [协作总纲 §6](./README.md#6-统一工程验收门禁) 全部 5 条命令并核查资源加载测试绿灯。
4. **交付输出**：附素材/动骨交付清单与截图复盘（如需要新增复盘文档落入 `docs/`），聊天窗口按 [标准交付回传模板](./README.md#72-专项-agent-标准交付回传模板) 汇报。
