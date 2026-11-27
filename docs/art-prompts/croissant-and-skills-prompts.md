# 甜点防线 · 美术资产生产提示词与规范手册（第一弹：泡芙·可颂）

> 适用工具：**本地 ComfyUI（Pony / Anima / Z-Image）** 负责精一/精二立绘；**GPT Image / ComfyUI** 负责 1:1 技能图标。
> 成品落盘路径：`src/assets/characters/croissant/`（生成后我可帮你用本地脚本自动抠底并压缩转成透明 `WebP`）。

---

## 一、 角色视觉锚点（泡芙·可颂 · CROISSANT）

为了让 5~7 头身正式立绘与局内 12 骨 Q 版小人保持“一眼认出是同一个人”，请固定以下关键外貌特征：
- **发型与头饰**：暖金黄油色微卷中短发 + 头顶翘起一撮呆毛（ahoge）+ 左侧/后侧扎着一小束珊瑚粉色蝴蝶结低马尾；头顶右侧斜戴一枚**烤至金黄酥脆的牛角可颂发饰（点缀两片嫩绿薄荷叶）**。
- **面容与气质**：5.5~6.5 头身日式二次元美少女（参考《明日方舟》与《碧蓝幻想》的精致笔触），暖琥珀金瞳孔，柔和红晕脸颊，元气、甜美、纯真可靠的小骑士笑容。
- **服装**：焦糖棕与奶白配色的**甜品女仆小骑士礼服**——短款棕色小披肩（带金边滚边）、领口珊瑚粉蝴蝶结+迷你金可颂胸针、奶白色荷叶边围裙（左下绣着金色可颂与麦穗纹章，胸前两颗金纽扣）、泡泡短袖+棕色金扣皮护腕、白色蕾丝短袜 + 棕色搭扣小皮靴。
- **武器（必须保留识别度）**：
  - **右手**：**黄油华夫剑**（华夫格造型护手 + 焦糖条纹剑柄 + 剑身淋着融化的金黄甜黄油光泽）。
  - **左手**：**草莓饼干圆盾**（曲奇饼干花边外圈 + 奶白糖霜盾面 + 中央一颗鲜红草莓配绿叶）。

---

## 二、 泡芙·可颂 · 精一（初始）立绘提示词

### 推荐规格与构图要求
- **分辨率**：竖版 `1024 × 1536`（或 `1280 × 1792`），出图后保留完整全身或大腿以上大半身。
- **背景**：纯白 `#FFFFFF` 或纯浅灰单色无阴影背景（方便无损抠底为透明通道）；**禁止文字、水印、边框与地面复杂阴影**。
- **UI 适配站位**：主大厅与干员档案均把立绘放在**画面右侧舞台**，左侧会覆盖半透明信息栏，因此**角色正面或微朝左（面向画面中心信息区）、剑盾自然展开、整体重心不要太靠左边界**效果最佳。

### 1. ComfyUI（Pony / Anima / Illustrious 系模型）英文提示词
**Positive Prompt:**
```text
masterpiece, best quality, official game character standing illustration, Arknights and Granblue Fantasy art style, anime girl, solo, 1girl, full body, clean solid pure white background, simple background, no text,
a sweet and innocent teenage anime knight girl with warm golden-blonde fluffy wavy bob hair, ahoge, side low ponytail tied with a coral-pink ribbon bow, wearing a golden baked croissant hairpiece with two fresh mint leaves on her head, sparkling honey-amber eyes, soft rosy cheeks, cheerful gentle smile,
wearing a caramel-brown and cream-white pastry maid knight dress, short brown capelet with gold trim, coral-pink neck ribbon bow with a tiny golden croissant brooch, ruffled white apron with two gold buttons and small embroidered croissant emblem, puff sleeves with brown leather-and-gold cuffs, white ruffled ankle socks, brown buckled ankle boots,
holding a glowing golden butter waffle sword (waffle-grid crossguard, melting golden butter on the blade) in her right hand, and a round scalloped strawberry frosting biscuit shield on her left arm,
heroic yet cute standing pose facing slightly left, crisp clean anime lineart, luminous pastel cel-shading with soft painterly highlights, warm cream and honey dessert color palette, adult-friendly refined anime aesthetics
```

**Negative Prompt:**
```text
chibi, 2-head-tall, SD, loli toddler proportion, dark gritty cyberpunk, horror, blood, text, watermark, logo, signature, frame, border, complex background, scenery, drop shadow on floor, extra limbs, extra fingers, deformed weapon, cropped head, cropped feet
```

### 2. GPT Image / 自然语言补充提示词（若用 GPT 辅助手稿）
```text
请绘制一张《明日方舟》与《碧蓝幻想》风格的日系二次元美少女角色全身立绘（5.5~6.5 头身真实日漫少女比例，禁止 Q 版大头小身），画风甜美可爱、纯真清新、光影精致干净。
角色是「泡芙·可颂」，一位甜品骑士团的元气少女：
1. 金黄色微卷中短发，头顶有一撮呆毛，侧边扎着珊瑚粉蝴蝶结小马尾，头上斜戴着带两片嫩绿薄荷叶的烤金黄可颂面包发饰；琥珀金色明亮大眼睛，温暖纯真的笑容。
2. 身穿焦糖棕配奶白色的甜品女仆骑士裙：棕色金边短披肩、珊瑚粉领结与金色可颂胸针、双金扣奶油色荷叶边围裙（裙摆绣有可颂与麦穗徽章）、白泡泡袖配棕色金扣护腕、白花边短袜与棕色搭扣短靴。
3. 右手举着「黄油华夫剑」（华夫饼纹路剑格、剑身流淌着亮晶晶的金黄融化黄油），左手臂挂着「草莓饼干圆盾」（曲奇花边圆盾，中央奶白糖霜上画着鲜红草莓）。
4. 构图要求：角色微朝左侧面向观众站立，全身完整入画，纯白 #FFFFFF 无杂质背景，没有任何文字、边框或地面投影，方便直接抠图为透明立绘。
```

---

## 三、 泡芙·可颂 · 精二（晋升 E2）立绘提示词

### 设计差异（对照《明日方舟》精二立绘语言）
- 精一为“安静站姿手办级立绘”；**精二**改为**华丽动态大立绘**：剑身黄油金光绽放、背后展开甜品骑士团金色纹章光环/飘扬的焦糖丝带与飞舞的麦穗糖霜粒子，神情更加自信闪耀，同时保持可爱纯真基调与透明抠底友好度（背景为纯白 `#FFFFFF` 上飘散独立特效元素，或干净的纯白背景以便切图）。

### 1. ComfyUI 英文提示词（推荐分辨率 `1280 × 1792` 或横宽 `1536 × 1536` 方便大背景展示）
**Positive Prompt:**
```text
masterpiece, best quality, Arknights Elite 2 promotion illustration style, Granblue Fantasy full art style, anime girl, solo, 1girl, dynamic action splash art on clean pure white background, no text, no border,
golden-blonde wavy bob hair flowing dynamically in the wind, ahoge, side ponytail with fluttering coral-pink ribbon, golden croissant beret with fresh mint leaves, sparkling honey-amber eyes full of determination and pure joy,
same caramel-brown and cream pastry maid knight dress upgraded with flowing golden-trimmed capelet and billowing ribbons, embroidered croissant-and-wheat apron, brown buckled boots in mid-step dynamic lunge pose,
raising her radiant Butter Waffle Sword high with swirling golden caramel aura and warm glowing butter light arcs, holding her Strawberry Frosting Biscuit Shield forward catching golden sparkles,
surrounded by floating golden wheat ears, tiny sugar-crystal stars, delicate buttercream light ribbons, and a translucent golden pastry crest halo behind her,
crisp detailed anime illustration, rich luminous cel-shading and soft rim lighting, warm honey-gold and strawberry-cream palette, clean silhouette against solid white background
```

**Negative Prompt:**
```text
chibi, SD, dark moody grime, blood, text, watermark, signature, dark busy background, black background, cropped head, bad anatomy, extra hands, distorted sword
```

---

## 四、 技能图标（Skill Icons）生产提示词与规范

### 通用规范（适配干员档案技能槽位 & 战斗底部技能按钮）
- **尺寸**：生图 `512 × 512`（1:1 正方形），最终裁切/缩放为 `128 × 128` 透明或圆角深棕底 `WebP`。
- **构图铁律**：**绝对禁止文字、数字、字母**；主体图标占画幅 70%~80%，轮廓清晰（深焦糖棕描边 `#5C3D2E`），高饱和奶油暖色调，一眼能看懂技能机制。
- **保存命名**：
  - `src/assets/characters/croissant/skill_s1.webp`（焦糖冲锋号）
  - `src/assets/characters/croissant/skill_s2.webp`（黄油旋风护盾）

### 1. 泡芙·可颂 S1「焦糖冲锋号」图标提示词（GPT Image / ComfyUI 通用）
```text
2D game skill icon, 1:1 square icon, Trickcal and Arknights cute dessert style, NO text, NO letters, NO numbers,
a glossy golden caramel herald horn (bugle) tilted diagonally upward, wrapped with a fluttering coral-pink ribbon, blowing out sparkling golden butter-syrup musical notes, glowing cream stars, and two tiny golden croissant-coin emblems,
clean thick warm dark-brown outline, soft cel-shading, warm cream-yellow radial glow background (#FFF4D6 to #F59E0B), centered bold silhouette, high readability at small 48x48 icon size
```

### 2. 泡芙·可颂 S2「黄油旋风护盾」图标提示词（GPT Image / ComfyUI 通用）
```text
2D game skill icon, 1:1 square icon, Trickcal and Arknights cute dessert style, NO text, NO letters, NO numbers,
a scalloped golden-biscuit round shield with white frosting and a bright red strawberry emblem at the center, encircled by a dynamic swirling golden butter whirlwind ring and crisp waffle-sword slash arcs, plus tiny mint-green healing sparkles,
clean thick warm dark-brown outline, glossy anime shading, soft apricot-orange radiant background (#FFF1E0 to #FB923C), centered bold silhouette, high readability at small 48x48 icon size
```

### 3. 通用扩展模板（后续其他角色/工坊技能图标直接套用）
```text
2D game skill icon, 1:1 square icon, pastel dessert fantasy RPG style, NO text, NO letters, NO numbers,
[主体道具/特效，如：双层鲜奶油裱花袋与爱心草莓 / 柠檬跳跳糖连珠弹道 / 焦糖布丁三层塔盾 / 爆浆蓝莓法杖流星 / 极地薄荷冰晶旋涡],
clean thick dark-brown outline (#5C3D2E), luminous cel-shading, soft gradient background matching [主色], bold centered silhouette readable at 48x48 px
```
