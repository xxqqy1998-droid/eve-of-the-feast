# 甜点防线 · 音频资产生产指南（Suno BGM + SFX 音效 + 本地 Qwen3-TTS 双语 VO）

> 对应工程音频架构：[SoundManager.ts](../../src/audio/SoundManager.ts)（已打通 **BGM / SFX / VO 三轨独立控制 + 语音闪避 BGM + 中/日双语切换 + 首触自动解锁**）。

---

## 一、 BGM 音乐生产：Suno 实战流程（已验证出歌 `bgm_home.mp3`）

### 第 1 步：界面设置（新版 Suno `Songs + Advanced`）
1. 进入 Suno **Create（创作）** 页面，顶部选 **`Songs`**，模式切到 **`Advanced`**（即自定义模式）。
2. **`Lyrics`（歌词框）保持完全空白**：留空即纯音乐（`Leave this empty for an instrumental`）。
3. 在 **`Styles`（曲风框）** 填入英文曲风描述，并固定带上 `instrumental, no vocals, loopable background music, steady tempo`。
4. 点 **`Create`** 后挑选旋律自然、鼓点不炸耳的版本，下载 **MP3 Audio**（或 WAV 转 MP3）交给程序目录即可。

### 第 2 步：4 首核心场景 Suno 提示词与实装状态
1. **主大厅 / 选关日常曲（`src/assets/audio/bgm/bgm_home.mp3`）—— 【已实装】**
   - 实测成品：`Pastry Shop Waltz.mp3`（159.6s 3/4 拍暖阳华尔兹），已通过 [defaultBgmPack.ts](../../src/audio/defaultBgmPack.ts) 同时绑定 `'home'` 与 `'stages'`，切换大厅/档案/选关无缝不断轨。
   - 参考 `Styles`：
     ```text
     instrumental, no vocals, cozy anime cafe game lobby BGM, warm acoustic guitar, gentle music box, soft marimba, light pizzicato strings, gentle waltz 3/4 rhythm, sweet peaceful relaxing pastry shop atmosphere, steady calm tempo, seamless loopable background music, clean studio mix
     ```
2. **选关独立整备曲（可选拆分 `bgm_stages.mp3`）**
   ```text
   instrumental, no vocals, lighthearted anime strategy RPG menu BGM, bright piano, playful woodwinds, glockenspiel chimes, soft brushed percussion, upbeat curious mood, clean steady rhythm, loopable video game background music
   ```
3. **普通关卡战斗曲（`bgm_battle.mp3`）—— 【待补】**
   ```text
   instrumental, no vocals, upbeat cute fantasy tower defense battle BGM, bouncy pizzicato strings, crisp snare march, cheerful flute, bright marimba, energetic yet cute and non-fatiguing, steady 128 BPM, seamless loopable game combat music
   ```
4. **Boss 战 / 高难曲（`bgm_boss.mp3`）—— 【待补】**
   ```text
   instrumental, no vocals, anime fantasy boss battle BGM, dramatic strings, harpsichord, energetic orchestral percussion, bright brass accents, urgent thrilling yet colorful fairytale tone, steady 145 BPM, loopable video game boss music
   ```

---

## 二、 SFX 音效轨道（【已实装】Kenney CC0 11 条基础包）

- 短脉冲交互/打击音效不建议用 Suno 生成。项目已实装来自 [Kenney.nl Audio](https://kenney.nl/assets?q=audio) 的 CC0 免费清晰音效包至 `src/assets/audio/sfx/`（含 [LICENSE-KENNEY-CC0.txt](../../src/assets/audio/sfx/LICENSE-KENNEY-CC0.txt)），并通过 [defaultSfxPack.ts](../../src/audio/defaultSfxPack.ts) 解码注册至 `AudioBuffer` 内存池：
  `ui_click.wav`、`deploy.wav`、`retreat.wav`、`hit_physical.ogg`、`hit_arts.ogg`、`hit_heal.wav`、`skill.wav`、`cost_gain.ogg`、`leak.wav`、`victory.ogg`、`defeat.wav`。
- 如后续需要替换任意一条，直接覆盖文件或调用 `soundManager.registerSfxOverride(key, url)` 即可。

---

## 三、 角色中/日双语配音（VO）生产路径：本地 Qwen3-TTS 工作流（【已实装】）

项目已验证通过 **本地 Qwen3-TTS 工具链（`E:\ai work\gpt\game-voice-tts`）** 为「泡芙·可颂」生成中/日双语音色完全一致的全套干员配音，单卡（6GB 显存 RTX 3060 Laptop）即可流畅跑通。

### 1. 标准 8 个语音槽位清单
每名干员建议统一产齐 8 个槽位的中/日双语（无二技能的角色可先产其余 7 槽，`skill2` 留空预留或一并预录）：
- `homeTap` / `homeTap2` / `homeTap3`（对应主界面看板娘 **3 句轮播气泡与语音 1:1 同步**，TTS `event` 名为 `hometap` / `hometap2` / `hometap3`）
- `deploy`（战场部署登场）
- `select`（战场选中待命回应）
- `skill1`（一技能发动）
- `skill2`（二技能发动）
- `victory`（作战胜利欢呼）

### 2. 一套音色跨语种生成的标准 4 步指令
1. **检查环境**：
   ```powershell
   Push-Location "E:\ai work\gpt\game-voice-tts"; .\TTS.cmd doctor; Pop-Location
   ```
2. **编写角色参考音色设计 `design.json`**（先设计该角色性格贴合的中文 `neutral` 音色，生成 6~7 秒高质量参考音频）：
   ```json
   [
     {
       "character": "souffle",
       "language": "zh",
       "emotion": "neutral",
       "instruct": "年轻甜美温柔的二次元甜品店医护少女声线，音色软糯暖亮、气息轻柔安定，咬字清晰有治愈感，像温暖可口的草莓舒芙蕾。",
       "text": "新鲜打发的草莓鲜奶油已经准备好啦，大家受伤了也别害怕，有我在呢！"
     }
   ]
   ```
   执行：
   ```powershell
   .\TTS.cmd design "<path>\design.json" --overwrite
   ```
3. **编写双语批量渲染任务 `jobs.json` 并生成 WAV**：
   - 将该角色 `zh` 与 `ja` 共 14~16 条台词放入同一个 JSON 数组；`tts.py` 会自动对 `ja` 条目跨语种复用 `zh/neutral` 参考音色，保证中日双语像同一位声优配音！
   - 注意：**日文台词的技能名、专有名词多用片假名+长音/停顿（如 `キャラメル・ファンファーレ！`）会大幅提升日语连贯度**；中文台词适当使用逗句号和感叹号控制语调，`~` 建议在 TTS 文本中写成 `！` 或 `啦` 避免拖音截断。
   执行：
   ```powershell
   .\TTS.cmd render "<path>\jobs.json" --overwrite --output "<temp_out>"
   ```
4. **静音裁边 + 响度归一化后直接落盘进工程目录**：
   ```powershell
   python scripts/process_vo_assets.py --src-root "<temp_out>" --character souffle --dst-dir "src/assets/audio/vo/souffle"
   ```
   - 脚本会自动将 `hometap` -> `homeTap.wav`、`hometap2` -> `homeTap2.wav`、`hometap3` -> `homeTap3.wav`，输出 24kHz 16-bit mono WAV（首尾 45ms/65ms 缓冲 + 5ms 淡入淡出 + `-1.5 dBFS` 限幅归一化）。
   - 在 [src/data/operators.ts](../../src/data/operators.ts) 中按 `voiceLines.<slot> = { text, textJa, audioUrls: { zh, ja } }` 挂载即可自动参与中/日切换、图鉴试听与战场触发！
