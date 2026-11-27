# 《甜点防线》UI 二期优化（V2）GPT 生图任务清单

配合本次 UI 排版升级（主界面壁纸左右切换按钮、二级卡片装饰角花、干员名册纯图标职业筛选、战场 HUD 费用与状态铭牌美化），只需在 GPT 批量生成以下 **3 张合并精灵表（Sprite Sheets）** 即可完成全部美术换装。

> 生图通用规范（延续 `docs/modules/module-f-art-and-audio-pipeline.md`）：
> - 纯正 `#FFFFFF` 白色底，无地面阴影、无网格线、无文字标签
> - 日系奶油童话手绘厚涂 + 温暖深可可棕描边 (`#5C3D2E`)
> - 下载原图直接放到 `E:\ai work\gpt_raw_art\ui-v2\`，不要经过聊天压缩转发

---

## Sheet 1：`ui_role_badges_4x2.png`（`1536×1024`，横向 `4×2` 网格 — 职业筛选徽章 + DP 费用水晶）

用于替换干员名册右侧栏纯文字职业筛选按钮，以及战场底部 DP 费用栏核心宝石图标：

- **Row 1 Col 1 (`role_all`)**: All-classes royal strawberry crown shield medallion with golden caramel rim and twin cream wings (for "All Operators").
- **Row 1 Col 2 (`role_vanguard`)**: Vanguard class emblem — two crossed golden croissant-waffle lances behind a honey pennant ribbon.
- **Row 1 Col 3 (`role_medic`)**: Medic class emblem — pastel pink strawberry-cream chalice crowned with a glowing mint-green & white healing cross emblem.
- **Row 1 Col 4 (`role_sniper`)**: Sniper class emblem — golden caramel sugar bow & feathered macaron-arrow crossing a glossy circular reticle ring.
- **Row 2 Col 1 (`role_defender`)**: Defender class emblem — heavy caramelized biscuit & whipped-cream kite shield studded with golden sugar rivets.
- **Row 2 Col 2 (`role_caster`)**: Caster class emblem — blueberry starlight magic tome & faceted amethyst-sugar wand orb with sparkling stars.
- **Row 2 Col 3 (`role_supporter`)**: Supporter class emblem — mint-blue frosted crystal snowflake medallion with swirling silk cream ribbons and tiny chime bells.
- **Row 2 Col 4 (`icon_dp_crystal`)**: Brilliant faceted honey-amber sugar gem coin / droplet embossed with a tiny golden star & mint leaf (Deployment Cost DP emblem).

### 可直接复制给 GPT 的英文提示词：
```text
Create a clean 4-column by 2-row grid sprite sheet (landscape 3:2) of 8 standalone fantasy-bakery UI emblem icons in a unified soft pastel hand-painted 2D anime mobile-game style (consistent crisp warm espresso-brown #5C3D2E outlines, glossy caramel shading, pastel highlights), on a pure solid #FFFFFF white background. Keep generous whitespace inside each grid cell; NO grid lines, NO borders, NO cast shadows, NO text.

Row 1 (left to right):
1. All-Roles Crest: golden strawberry crown resting over a cream-rimmed shield medallion.
2. Vanguard Emblem: crossed golden waffle-blade lances in front of a caramel honey ribbon crest.
3. Medic Emblem: glossy strawberry-pink chalice topped with a mint-green & white healing heart cross.
4. Sniper Emblem: golden caramel bow and feathered macaron-tipped arrow overlaid on a clean reticle ring.

Row 2 (left to right):
5. Defender Emblem: sturdy caramelized biscuit kite tower shield with whipped-cream filigree trim and golden rivets.
6. Caster Emblem: blueberry-indigo starlight spellbook orb paired with a sparkling sugar crystal wand.
7. Supporter Emblem: icy mint-crystal snowflake crest wrapped in flowing vanilla cream ribbons and tiny bells.
8. DP Cost Crystal: faceted radiant golden honey-amber diamond gem coin crowned with a tiny mint leaf.
```

---

## Sheet 2：`ui_lobby_controls_2x2.png`（`1024×1024`，`2×2` 网格 — 大厅左右壁纸切换箭头 + 次级横幅角花）

用于主界面的「左右边缘切换壁纸按钮」（对应主 UI 图 ① 黑色手绘箭头位置）与「干员名册 / 动骨实验室」卡片角花：

- **Row 1 Col 1 (`arrow_wallpaper_left`)**: Ornate left-pointing caramel-gold scalloped UI arrow medallion (`<` chevron shape sculpted from glossy golden biscuit & whipped-cream swirl, dotted with a tiny strawberry blossom gem, pointing sharply LEFT).
- **Row 1 Col 2 (`arrow_wallpaper_right`)**: Identical mirrored ornate right-pointing caramel-gold scalloped UI arrow medallion (`>` chevron pointing strictly RIGHT).
- **Row 2 Col 1 (`decor_roster_ribbon`)**: Corner decoration clasp for Operator Roster banner — rose-pink quilted silk ribbon bow with a tiny golden croissant charm and cream swirl curve (framed for top-left corner).
- **Row 2 Col 2 (`decor_riglab_corner`)**: Corner decoration clasp for Rig Lab banner — icy sky-blue sugar crystal gear tucked in vanilla cream scroll with gold sparkles (framed for top-left corner).

### 可直接复制给 GPT 的英文提示词：
```text
Create a clean 2x2 grid sprite sheet of 4 standalone UI ornament icons in a cohesive pastel patisserie anime mobile-game UI style with crisp warm brown #5C3D2E outlines, on a pure solid #FFFFFF background. Generous margin inside every quadrant, NO grid lines, NO text, NO cast shadows:

Top-Left: An ornate LEFT-pointing chevron arrow button medallion crafted from glossy caramel biscuit gold, scalloped whipped-cream filigree, and a tiny strawberry jewel accent, facing left (<).
Top-Right: A strictly mirrored matching RIGHT-pointing chevron arrow button medallion crafted from identical golden biscuit, whipped-cream filigree, and strawberry jewel accent, facing right (>).
Bottom-Left: A delicate top-left corner ornament featuring a pastel rose-pink satin bow, golden sugar-quill pearl, and piped vanilla cream scroll curve.
Bottom-Right: A delicate top-left corner ornament featuring an icy sky-blue faceted sugar gear, golden compass star, and piped vanilla cream scroll curve.
```

---

## Sheet 3：`ui_battle_hud_2x2.png`（`1024×1024`，`2×2` 网格 — 战场顶部 HUD 统一甜点风格徽章）

替换战斗页面顶部的纯色 Lucide 线条图标，统一成温柔烘焙风格的浮雕徽章：

- **Row 1 Col 1 (`hud_life_crest`)**: Crimson strawberry-jam heart cookie medallion wrapped in golden crust (Base Defense Life / 防线生命).
- **Row 1 Col 2 (`hud_wave_crest`)**: Caramel gingerbread pennant banner & twin tiny brass alarm bells (Enemy Waves / 敌方波次).
- **Row 2 Col 1 (`hud_deploy_crest`)**: Warm cream & sky-blue tea-salon chess pawn emblem on a golden saucer (Deploy Slots Limit / 可部署人数).
- **Row 2 Col 2 (`hud_debug_crest`)**: Pastel lavender pastry piping bag & golden miniature wrench emblem (Sandbox Debug Box / 沙盒调试).

### 可直接复制给 GPT 的英文提示词：
```text
Create a clean 2x2 grid sprite sheet of 4 compact game HUD badge icons in a soft pastel patisserie mobile-game UI style with crisp warm espresso-brown #5C3D2E outlines, on a pure solid #FFFFFF white background. Center each badge with wide margins, NO grid lines, NO text, NO drop shadow:

Top-Left: A glossy crimson strawberry-jam heart medallion nestled inside a scalloped golden cookie frame.
Top-Right: A pair of miniature crossed golden butter-biscuit swords behind a caramel battle flag with tiny bells.
Bottom-Left: A charming powder-blue & ivory porcelain queen chess piece standing on a tiny golden cream saucer.
Bottom-Right: A pastel lavender-frosting piping bag crossed neatly with a golden sugar-craft miniature wrench.
```
