# 第一章高潮演出：专用单幅 CG 与专属 Suno BGM 提需单

> **协作对象**：Codex 美术音频 Agent / 工程主控 Agent  
> **规则说明**：遵循 [suno-and-sfx-guide.md](../../audio-prompts/suno-and-sfx-guide.md) 规范。Suno 制作时 **`Lyrics` 保持完全空白**，`Styles` 固定带纯音乐与循环尾缀。

---

## 一、专用单幅 CG 提需（共 3 幅关键高潮帧）

| 资源键 | 触发节点 | 画面构图与情绪要点 | 复用 / 优先级 |
| :--- | :--- | :--- | :--- |
| **`cg_ch1_ringpull_fireworks`** | `1-5` 战前/战后（「拉环」初登场） | 黄昏涂鸦货运站台，橙红抓痕喷漆的焦糖货柜上，「拉环」单脚踩在弹药木箱上，指尖勾着拉开一半引信的粉色调味爆弹，歪头吹口哨俯视下方；背景散落歪斜的铁皮罐与夕阳逆光。 | **高（P1）** · 树立首个魅力反派记忆点 |
| **`cg_ch1_cayenne_tasting`** | `1-7` 战后（绯椒甜辣试菜名场面） | 暖黄灯光的甜品屋后厨灶台旁，绯椒·炙刃半披大厨外套露出肩线，指尖轻挑起围裙角一滴半透明甜辣糊酱递向唇边，琥珀金眸笑意灼热地逼近镜头，灶火橙光打亮发尾星火。 | **高（P1）** · 第一章 16+ 核心情感名场面 |
| **`cg_ch1_canele_border`** | `1-10` 战前（白锡女爵·卡娜蕾登场） | 冰霜薄雾弥漫的糖霜界碑封锁线，纯白镀锡礼服铠甲的卡娜蕾独自伫立霜雾中央，身后是沉默的白色锡罐仪仗，身前地上是一层凝结白霜；她微垂眼帘，礼貌而冷峻地伸手示意“合盖封存”。 | **高（P1）** · 第一章关底高潮压迫感 |

---

## 二、专属 Suno BGM 提需（含敌方专属 BGM 机制联动）

> **工程联动**：当关卡波次中包含配置了 `exclusiveBgm` 的敌方角色（如 `enemy-boss-ringpull`、`enemy-boss-canele`）且对应音轨已注册时，进入战斗自动切换为该敌方专属 BGM（未注册音频文件时优雅回退至默认 `'boss'` / `'battle'` 音轨）。

### 1. 「拉环」专属战斗曲：`bgm_boss_ringpull`（对应 `1-5`）
- **文件落盘建议**：`src/assets/audio/bgm/bgm_boss_ringpull.mp3`
- **情绪定位**：俏皮、狡黠、混乱乐子人、爆破节奏感，带一点马戏/爵士摇摆的坏笑感。
- **Suno `Styles` 提示词**：
  ```text
  instrumental, no vocals, playful mischievous anime boss battle BGM, electro-swing brass stabs, bouncy slap bass, quirky xylophone, crisp snare and fireworks pop percussion, cheeky energetic carnival villain vibe, steady 138 BPM, seamless loopable game combat music, clean studio mix
  ```

### 2. 「白锡女爵·卡娜蕾」专属战斗曲：`bgm_boss_canele`（对应 `1-10`）
- **文件落盘建议**：`src/assets/audio/bgm/bgm_boss_canele.mp3`
- **情绪定位**：优雅、冰冷、悲悯与压迫感并存，兼具糖霜贵族下午茶的华丽与零度白锡封存的肃杀。
- **Suno `Styles` 提示词**：
  ```text
  instrumental, no vocals, dramatic gothic fairytale boss battle BGM, baroque harpsichord, icy celesta chimes, emotional sweeping cello and violin strings, heavy timpani and crisp orchestral percussion, tragic noble villainess elegance, steady 146 BPM, seamless loopable video game boss music, clean studio mix
  ```

### 3. 第一章剧情高潮 / 对峙通用曲：`bgm_theater_tension`（可选 · 用于 `1-8` 暗线微光、`1-10` 战前理念交锋）
- **文件落盘建议**：`src/assets/audio/bgm/bgm_theater_tension.mp3`
- **情绪定位**：轻悬疑与温柔余韵交织，避免沉重苦情，适合揭露前文明古码与理念对话。
- **Suno `Styles` 提示词**：
  ```text
  instrumental, no vocals, gentle mystery visual novel BGM, soft felt piano, subtle ambient synth pad, delicate ticking clockwork percussion, warm yet slightly melancholic sci-fi fairytale atmosphere, steady 92 BPM, seamless loopable background music, clean studio mix
  ```
