# 甜点防线 · 音频资产生产指南（Suno BGM + SFX 音效 + VO 语音）

> 对应工程音频架构：[SoundManager.ts](../../src/audio/SoundManager.ts)（已打通 **BGM / SFX / VO 三轨独立控制**，当前保留 Web Audio 程序化合成作为零资产兜底）。

---

## 一、 BGM 音乐生产：Suno 保姆级实战教程

Suno 非常适合零乐理基础产出高质量游戏配乐，按下面 5 步操作即可稳稳出好听又耐听的 BGM：

### 第 1 步：界面设置（对应新版 Suno 界面）
1. 进入 Suno **Create（创作）** 页面，顶部标签选 **`Songs`**，下面开关选 **`Advanced`**（你当前截图里已经选中了，这就是新版里的自定义模式）。
2. **`Lyrics`（歌词框）保持完全空白**：不要输入任何文字——新版界面提示了 `Leave this empty for an instrumental`，**留空就会自动生成纯音乐（无歌词/无人声）**。
3. 在下方的 **`Styles`（曲风框）** 中填入我们的英文曲风提示词（并且顺手带上 `instrumental, no vocals` 双重保险）。
4. 底部可选展开 `More Options`（如有 `Exclude styles` 排除框，可填 `vocals, singing, lyrics`；`Title` 填曲名），最后点底部 **`Create`** 即可！

### 第 2 步：写好 `Style of Music`（曲风框）的 4 个黄金要素
Suno 的 `Style of Music` 框建议用英文短语，按 **「游戏场景 + 乐器组合 + 情绪节奏 + 循环约束」** 拼接：
- **必须带上的游戏防翻车词**：`video game BGM, loopable background music, steady tempo, no sudden climax, clean mix`（防止结尾突然戛然而止或情绪大起大落影响玩游戏思考）。
- **甜点防线专属音色词**（贴合 Trickcal 奶油童话风）：`music box, warm marimba, pizzicato strings, acoustic guitar, soft glockenspiel, cozy piano, playful clarinet`（八音盒、马林巴木琴、拨弦、原声吉他、钢片琴、轻快单簧管）。

### 第 3 步：直接套用的 4 首核心场景 Suno 提示词

1. **主大厅日常曲（`bgm_home.mp3`）—— 暖阳甜品屋下午茶**
   - `Title`：`Pastry Shop Morning Waltz`
   - `Styles`：
     ```text
     instrumental, no vocals, cozy anime cafe game lobby BGM, warm acoustic guitar, gentle music box, soft marimba, light pizzicato strings, gentle waltz 3/4 rhythm, sweet peaceful relaxing pastry shop atmosphere, steady calm tempo, seamless loopable background music, clean studio mix
     ```
2. **选关与图鉴整备曲（`bgm_stages.mp3`）—— 轻快微策略准备**
   - `Title`：`Cream Knight Preparation`
   - `Styles`：
     ```text
     instrumental, no vocals, lighthearted anime strategy RPG menu BGM, bright piano, playful woodwinds, glockenspiel chimes, soft brushed percussion, upbeat curious mood, clean steady rhythm, loopable video game background music
     ```
3. **普通关卡战斗曲（`bgm_battle.mp3`）—— 元气甜品防线进行曲**
   - `Title`：`Butter Waffle March`
   - `Styles`：
     ```text
     instrumental, no vocals, upbeat cute fantasy tower defense battle BGM, bouncy pizzicato strings, crisp snare march, cheerful flute, bright marimba, energetic yet cute and non-fatiguing, steady 128 BPM, seamless loopable game combat music
     ```
4. **Boss 战 / 高难曲（`bgm_boss.mp3`）—— 焦糖风暴头目战**
   - `Title`：`Caramel Fortress Showdown`
   - `Styles`：
     ```text
     instrumental, no vocals, anime fantasy boss battle BGM, dramatic strings, harpsichord, energetic orchestral percussion, bright brass accents, urgent thrilling yet colorful fairytale tone, steady 145 BPM, loopable video game boss music
     ```

### 第 4 步：挑歌与无缝循环处理
1. 每次生成会出 2 个版本（约 2~4 分钟），重点听 **前 30 秒 ~ 1 分钟主旋律是否抓耳、鼓点是否太吵**。
2. 觉得满意后点右下角 **`Download -> MP3 Audio`**（如果有会员可下 WAV，最后统一转 192kbps `.mp3` 或 `.ogg`）。
3. **交给猫娘收尾**：把下载好的文件发到本地路径给我，我用本地脚本帮你裁掉前后静音、挑最顺滑的 32/64 拍段落做首尾交叉淡入淡出（Crossfade），保证游戏里无限循环播放零卡顿！

---

## 二、 SFX 音效产出路径（不要用 Suno 做短音效）

Suno 适合整首旋律，不适合 0.1~0.4 秒的脆响点击或挥砍音效。SFX 推荐两条最省力的路径：

1. **首选（零成本最稳）：CC0 免费游戏音效库筛选 + 本地精剪**
   - **推荐素材站**：[Kenney.nl Audio](https://kenney.nl/assets?q=audio)（全站 CC0 免费商用，里面的 `Interface Sounds`、`RPG Audio`、`Impact Sounds` 极其清脆干净）或 `Freesound.org`（筛选 `CC0` 协议）。
   - **甜点防线核心音效清单（仅 10 条即可覆盖全游戏）**：
     - `ui_click.ogg`（轻脆木头/糖果按钮点击）
     - `deploy.ogg`（干员落格 Q 弹落声 + 叮咚）
     - `retreat.ogg`（轻快收回咻声）
     - `hit_physical.ogg`（清脆剑盾打击）
     - `hit_arts.ogg`（柔和法术糖晶炸裂）
     - `hit_heal.ogg`（温暖奶油风铃回复）
     - `skill.ogg`（技能开启闪光音）
     - `cost_gain.ogg`（清亮金币/回费叮声）
     - `leak.ogg`（柔和警示低音）
     - `victory.ogg` / `defeat.ogg`（结算短号角）
2. **备选（AI 定向生成）：ElevenLabs Sound Effects / Stable Audio**
   - 直接输入短句生成（如 `cute crisp wooden sword slash impact, dry game sound effect, no reverb`），再切掉尾音空白即可。
3. **已实装落盘路径（Kenney CC0 11 条基础包已就位）**：`src/assets/audio/sfx/`（含 [LICENSE-KENNEY-CC0.txt](../../src/assets/audio/sfx/LICENSE-KENNEY-CC0.txt)），并通过 [defaultSfxPack.ts](../../src/audio/defaultSfxPack.ts) 自动注册至 `SoundManager` 内存 `AudioBuffer` 解码池；后续如需替换任意一条，只需覆盖对应文件或再次调用 `SoundManager.registerSfxOverride()`。

---

## 三、 角色语音（VO）产出路径建议

1. **开发期节奏（最稳健）**：
   - 初版先只写好台词文本（如 `op-croissant` 已配齐 6 个槽位），音频 URL 留空静默不报错；等首批 6~10 名核心干员立绘、人设性格全部定型后，再一次性统一配音，避免反复改台词返工。
2. **后续配音工具选型**：
   - **中文甜美二次元风**：**GPT-SoVITS**（本地免费，选好甜美少女底模可批量生成全角色台词）或 **阿里云/讯飞/ElevenLabs 多语言 TTS**。
   - **日语二次元风**：**VOICEVOX**（免费开源日本二次元语音合成神器，含大量元气少女/软萌/大姐姐音色，商用需按具体声库署名）或 **Style-Bert-VITS2**。
3. **落盘规范**：`src/assets/audio/vo/<operatorId>/<slot>.mp3`（如 `vo/op-croissant/deploy.mp3`），单个语音控制在 `20~50 KB`，同样遵循按需加载不卡启动。
