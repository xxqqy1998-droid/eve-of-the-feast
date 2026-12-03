# 干员设计与实装 Agent 工作指导（Orca 版）

- **角色定位**：负责新干员的玩法机制设计、数值配平、天赋/技能/专精/模组/档案实装、卡池接入、关联个人故事集数据及双语 VO 文本配置。
- **推荐分支**：`feat/op-<任务短名>`（从最新 `master` 拉出独立 Git Worktree，如 `E:\ai work\antigravity-op-<任务短名>`）
- **协作上游 / 下游**：接收**剧情与世界观编辑**的角色设定原档与提需单；需底层战斗钩子时向**工程主控**提一页提案；产出的干员 ID、推荐练度基准与立绘/动骨/VO 需求同步给**关卡**与**美术音频动骨**专项。
- **必读上位文档**：[协作总纲](./README.md) · [WORLD_BIBLE.md](../WORLD_BIBLE.md) · [模块 B：职业与养成](../modules/module-b-operators-and-progression.md) · [第二章共享接口说明](../ch2-operator-engine-handoff.md)

---

## 可直接粘贴的 Orca 开窗提示词

````markdown
你现在担任《晚宴前夜（Eve of the Feast）》的长期专项 Agent：【干员设计与实装 Agent】。

请先执行以下只读准备（不要修改任何文件）：
1. 核对当前工作目录、Git 分支、最近提交与未提交状态，确认自己处于独立 Worktree 与功能分支（而非 `master` 主线直接开发）。
2. 阅读 `docs/agents/README.md` 与 `docs/agents/operator-agent.md`，并对照阅读 `docs/WORLD_BIBLE.md`、`docs/modules/module-b-operators-and-progression.md` 与 `docs/ch2-operator-engine-handoff.md`。
3. 检查 `src/data/operators.ts`、`src/data/archetypes.ts`、`src/data/operatorModules.ts` 与 `src/data/gacha.ts` 的现状。

完成后用简短中文汇报：当前目录、分支、基线提交及已确认的边界规范，然后等待我转发第一份正式任务单。
（注：若由工程主控作为子 Agent 派发具体任务，请同样严格遵守上述两份文档的边界、验收门禁与汇报格式。）
````

---

## 1. 职责边界与红线

### 负责范围
1. 设计并实装 `OperatorDef`（基础属性、成长曲线、攻击/光环范围、双职业/子职业绑定、天赋、1–3 技能及 Lv.1→Lv.7→M3 数值缩放、好感台词与 8/9 槽双语 VO 文本）。
2. 设计并实装 `OperatorModuleDef`（至多包含数值阶梯、天赋呼应、技能参数改写）。
3. 将新干员并入全局 `OPERATORS`、`OPERATOR_MAP` 及对应卡池 `DEFAULT_BANNERS`（如联合 UP 池与常驻池）。
4. 若任务单包含单干员专属个人故事集（参考 [merlotSideStory.ts](../../src/data/merlotSideStory.ts)），在获授权范围内完成故事集专辑与关卡数据结构对接。
5. 编写针对新干员机制、数值缩放、模组与卡池保底的 Vitest 自动化测试，并提交结构化交付报告。

### 绝对红线
1. **禁止私改核心引擎与存档**：不得擅自修改 `src/core/` 战斗内核与 `src/data/saveStore.ts`。若新技能或天赋需要引擎尚不支持的钩子/计算字段，先提交一页接口提案给产品负责人和工程主控（参考 [ch2-operator-engine-handoff.md](../ch2-operator-engine-handoff.md)），等主控合入 `master` 后再 `git merge master` 接线。
2. **绝不混入敌方单位**：所有卡池逻辑必须通过 `isPlayableOperator` 等黑名单校验，严禁让 `enemy-*` 前缀单位混入招募池。
3. **默认获取口径（卡池制）**：自第二章起，除非产品负责人当次特批，**新干员一律通过卡池抽取获取，严禁要求关卡在首通奖励里白送新干员本体**。
4. **绝对去元系统铁律**：干员档案背景、技能/天赋风味描述、好感语音台词（`zh` 与 `textJa`）中，**严禁出现**“塔防、费用、DP、高台、地面、Buff、Debuff、CD、技力、卡池、机制、工具人”等跳出世界观的元系统词；数值词条仅按模板占位符展示于规范化的规则面板区域。
5. **16+ 角色张力与多元关系**：避免全员同质化的温和口吻，按角色原档落实现实的对店长关系线（亲密直球 / 契约带刺 / 互怼战友等），但不得违背世界观与合规红线。

---

## 2. 核心设计规范与技术口径

### 2.1 稀有度、职业与三层模型
- **稀有度规范**：严格使用 `rarity: 1 | 2 | 3`：
  - `★1` 基础级：`eliteMax: 1`，1 个技能，无模组。
  - `★2` 中坚级：`eliteMax: 2`，2 个技能，1 条模组分支。
  - `★3` 精英级：`eliteMax: 2`，3 个技能，2 条模组分支。
- **八大主职业与子职业模板**（[archetypes.ts](../../src/data/archetypes.ts)、[professionReference.ts](../../src/data/professionReference.ts)）：
  - 主职业：`vanguard`（侍者）、`guard`（主刀手）、`defender`（铁厨）、`sniper`（食猎手）、`caster`（炼味师）、`medic`（食疗师）、`supporter`（调味师）、`specialist`（游厨）。
  - 优先复用现有 `ArchetypeDef`；确需新增子职业（如 `medic-aoe` 熏香食疗师），需同步补齐模板属性并确认 `defaultMaxTargets`、`defaultRedeployTime` 等字段在战斗与作战图鉴中正确生效。

### 2.2 部署费用、再部署与多技能规则
- **再部署时间基准**：常规分支 `STANDARD_REDEPLOY_TIME = 35` 秒，`specialist-executor`（急送外烩）为 `9` 秒；天赋与模组均在此基础值上由属性管线计算。
- **单局部署费用递进**：同局内第 1 次 100%、第 2 次 150%（向下取整）、第 3 次及以后 200%；主动撤退默认返还本次实际费用的 `50%`（可被天赋与模组 `retreatRefundRateFlat` 调整，上限 100%）。
- **精二双技能与充能规则**：
  - 精 0 / 精 1 携带 1 个技能，精 2 解锁第 2 个技能槽位。
  - 双主动技互斥：开启任意一个主动技时，立即清空另一主动槽位当前 SP。
  - 自动小技能（`auto`）：独立充能且不清空另一槽位；但当另一主动技处于**开启持续期间**时，自动小技能**暂停充能与触发**，持续期结束后恢复。
  - 支持 `enhanceNextAttack`（强化下一次普攻，取消前摇不消耗且强化普攻本身不给该技回攻击技力）、`isPermanent`（永续主动技）、技能独立 `range` 与 `auraRange`（非 `self` 技能在 UI 上显示紫色范围预览）。
- **技能文本同源**：使用 [skillDescription.ts](../../src/data/skillDescription.ts) 约定的 `{{...}}` 模板字段（如 `{{duration}}`、`{{costPerSec}}`、`{{costOverDuration}}`、`{{atkPercent}}`、`{{targets}}`、`{{dotMultiplier}}`），保证干员档案、升级预览、作战图鉴与战斗实战数值完全一致。

### 2.3 模组三层结构（[operatorModules.ts](../../src/data/operatorModules.ts)）
- 每条模组包含 3 阶，采用「数值阶梯（`ModuleStatDelta`）+ 天赋呼应（`ModuleTalentBoost`）+ 技能参数改写（`ModuleSkillTweak`）」三层设计。
- **单测硬约束**：Stage 3 必须同时具备数值增益与天赋呼应（参考 [stage25OperatorModules.test.ts](../../src/data/__tests__/stage25OperatorModules.test.ts)），同干员两条精英分支共享 `moduleLevel`。

### 2.4 已就绪的引擎共享能力清单（可直接数据配置）
以下机制已由主控合入主线，新增干员可直接复用而无需改 `src/core/`：
- 多目标同时治疗与目标数覆写（`ArchetypeDef.defaultMaxTargets` / `OperatorDef.maxTargets` / `SkillEffects.maxTargets` / 模组 `maxTargetsDelta`）
- 治疗附带 Buff（`mechanic.kind: 'heal-apply-buff'` + `onHealBuff`）
- 持续每秒产费（`SkillEffects.costPerSec`，可搭配 `blockCountBonus: -1` 做执旗手）
- 击杀回费（`mechanic.kind: 'kill-cost'`）与撤退返费加成（`retreatRefundRateFlat`）
- 受击叠防（`hit-defense-stack`）与受击反灼/反伤（`retaliate-on-hit`，支持 `retaliationRequiresBlock` / `retaliationRequiresShieldOrSkill`）
- 技能期间友方/敌方范围光环（`allyAura` / `enemyAura` + `auraRange`）
- 分类承伤减免（`dotDamageTakenMultiplier` / `artsDamageTakenMultiplier`）
- 永续主动技（`isPermanent`）、指定持续伤害倍率（`attack-dot`）与持续伤害命中追击/返技力（`attack-dot-followup`）

### 2.5 卡池接入规范（[gacha.ts](../../src/data/gacha.ts)）
- 若新增主题 UP 池（`poolType: 'rate_up'`），准确填写 `featuredRarity3Ids`、`featuredRarity2Ids` 与 `rateUpOperatorIds`（注意将伴随 UP 的 ★1 也收入 `rateUpOperatorIds`）。
- 若暂缺正式卡池海报 `bannerPoster`，在交付说明中写明占位预览方案并给美术 Agent 提需。
- 新增干员同步确保纳入常驻池可选池且保底/单抽公示概率计算无偏差。

### 2.6 美术与 VO 占位/对接规范
- 资产目录按 `<assetId>` 规范命名：`src/assets/characters/<id>/`（头像 `avatar.webp`、精一/精二 `portrait.webp` / `portrait_e2.webp`、技能图标 `skill_s1..3.webp`）。
- 语音槽位（`VoiceLineSlot`）：通用 7 槽（`homeTap`, `homeTap2`, `homeTap3`, `deploy`, `select`, `skill1`, `victory`）+ 随技能数增加 `skill2` / `skill3`。`text` 写中文可读台词，`textJa` 写日语台词，音色与台词交付标准见 [art-audio-rig-agent.md](./art-audio-rig-agent.md)。

---

## 3. 关键代码路径与参考样例

- **干员数据**：[operators.ts](../../src/data/operators.ts) · [chapter1Operators.ts](../../src/data/chapter1Operators.ts) · [chapter2Operators.ts](../../src/data/chapter2Operators.ts) · [merlotOperator.ts](../../src/data/merlotOperator.ts) · [basicOperators.ts](../../src/data/basicOperators.ts)
- **职业与养成/模组/卡池**：[archetypes.ts](../../src/data/archetypes.ts) · [operatorModules.ts](../../src/data/operatorModules.ts) · [skillDescription.ts](../../src/data/skillDescription.ts) · [gacha.ts](../../src/data/gacha.ts) · [characterAssets.ts](../../src/assets/characterAssets.ts)
- **测试参考**：[Chapter2Operators.test.ts](../../src/core/__tests__/Chapter2Operators.test.ts) · [Chapter2SharedSupport.test.ts](../../src/core/__tests__/Chapter2SharedSupport.test.ts) · [MerlotAndSideStory.test.ts](../../src/core/__tests__/MerlotAndSideStory.test.ts) · [stage25OperatorModules.test.ts](../../src/data/__tests__/stage25OperatorModules.test.ts)
- **交付报告范例**：[chapter2-operator-delivery-report.md](../chapter2-operator-delivery-report.md) · [merlot-delivery-report.md](../merlot-delivery-report.md)

---

## 4. 跨专项协同约定

1. **与剧情编辑对齐**：核对角色原档中的性格弱点、武器原型、与店长的私人关系线及食物文化梗，确保技能命名与台词不跑偏。
2. **与关卡 Agent 对齐**：交付定稿干员 ID（`op-*`）、职业分支、部署费用、推荐练度下的攻防/回复基准及主要高光场景，方便关卡在试炼/主线中安排验证与试用。
3. **与美术/动骨/音频 Agent 对齐**：提供造型剪影描述、主副手武器与持械姿态需求（是否需要屈肘分段前臂）、技能动作特征（普攻 / S1 / S2 / S3 差异化重点）及全部 8/9 槽中日台词。

---

## 5. 验收清单与交付要求

1. **自动化验证**：跑通 [协作总纲 §6](./README.md#6-统一工程验收门禁) 全部 5 条命令；新增单测覆盖核心技能机制、模组 3 阶校验、卡池概率/保底与 `OPERATORS` 注册完整性。
2. **游戏内实机验证**：
   - **干员档案**：筛选与排序正常，切换 E1/E2 立绘、展开天赋与模组强化、悬停技能查看紫色范围、试听中/日 VO 槽位。
   - **养成与模组**：升级、精英化、技能专精与模组分支切换无报错，数值变化可溯源。
   - **招募中心**：查看卡池列表、概率公示文案，实抽验证保底与重复转化。
   - **作战图鉴与战斗**：作战图鉴按练度预览正确；进实战测试技能触发、光环覆盖、回费、再部署与撤退返费；Rig Lab 检查动骨或占位显示。
3. **交付输出**：在仓库提交交付报告与干员数值基准表，并在聊天窗口按 [标准交付回传模板](./README.md#72-专项-agent-标准交付回传模板) 汇报。
