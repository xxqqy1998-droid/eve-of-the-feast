# 第二章干员共享接口 · 同步说明

本次提供共享机制。角色数值、正式技能、模组、立绘与卡池配置由 `codex/operator-ch2` 接入。干员 Worktree 在 `E:/ai work/antigravity-ch2`，和主线共用仓库。在干员 Worktree 内确认当前分支后执行 `git merge master`。

| 干员 | 配置方法 |
| --- | --- |
| 姜花 | `archetypeId: 'medic-aoe'`。职业模板采用朝右 `dx: -1..2`、`dy: -1..1` 的 12 格范围、2.85 秒治疗间隔和 3 个基础目标。将模板的 `defaultRange` 填入干员的 `range`。`OperatorDef.maxTargets` 可覆写基础值，技能 `effects.maxTargets` 可覆写普攻上限，模组 `maxTargetsDelta` 在该技能已有的目标数或干员基础数之上增减。 |
| 姜花 | 治疗附甘露用天赋 `mechanic: { kind: 'heal-apply-buff', onHealBuff }`。治疗实际生效后附 `onHealBuff`。S3 用 `effects.allyAura` 持续提供范围减伤及回复，可加 `hotPerSec`。 |
| 卡西 | S1 设 `duration: 10` 和 `effects: { costPerSec: 1.4, blockCountBonus: -1 }`，S2 设 `duration: 15` 和 `costPerSec: 1.2`，打满分别额外获得 14 和 18 点。S2 另加 `allyAura.effects: { aspdBonus, hotPerSec }`。描述可用 `{{costPerSec}}` 或 `{{costOverDuration}}`。 |
| 米莎 | `effects: { retreatRefundRateFlat: 0.5 }` 和 `mechanic: { kind: 'kill-cost', killCostGain: 1 }`。杀敌时须在场，拥有最终击杀归属，按每名敌人结算一次。主动撤退按实际部署费用全额返还。 |
| 茴香 | 受击叠防用 `mechanic.kind: 'hit-defense-stack'`，配 `hitStackBuff`、`maxStacks`、`defPctPerStack`、`resFlatPerStack` 和可选 `stackDuration`。反灼用另一天赋 `kind: 'retaliate-on-hit'`，给 `retaliationBuff` 配置 `dotVisual: 'burn'`、`dotPerSec`、`dotDamageType` 和持续时间。可用 `retaliationRequiresBlock` 或 `retaliationRequiresShieldOrSkill` 限制反伤条件。两个效果在同一天赋时，也可用 `retaliate-on-hit` 一并配置。技能期间用 `effects.enemyAura` 配置攻速和移速减益，并以 `blockCountBonus: 1` 增加阻挡。 |
| 库敏 | 如需模组提高撤退返费，用模组阶段 `stats.retreatRefundRateFlat`。该数值与天赋加值汇总后以 100% 为上限。 |

## 配置与施法规则

- `allyAura`、`enemyAura` 使用 `BuffDef` 的标识、名字、颜色及效果。持续期跟随技能。`SkillDef.auraRange` 指定独立、随朝向旋转的格子范围，保留原普攻范围。没有 `auraRange` 时沿用技能 `range`，两个都缺省时使用周围八格。需要影响自身时将 `{ dx: 0, dy: 0 }` 加入范围。相同光环 ID 只生效一份。
- 持续回费按战斗经过时间累计到整点，遵守费用上限，受暂停和倍速影响。技能结束或撤退时停止。`costPerSec` 由数据指定，各技能等级沿用设定的产费速率。
- `dotDamageTakenMultiplier: 0.65` 将持续承伤降至 65%。`artsDamageTakenMultiplier: 0.75` 将法术承伤降至 75%。各类取当前最强减免，法术持续伤害同时乘以两者。普通法术伤害先算抗性、脆弱和法伤脆弱，再乘承伤倍率，最后扣护盾或生命。
- 茴香在实际命中后叠层，护盾吸收的命中也可触发，闪避与取消伤害的攻击跳过。重复命中刷新同类叠层剩余时间，反灼保留击杀归属。

## 联合 UP

在干员分支的 `DEFAULT_BANNERS` 中注册 `banner-scorchspire-up`。

- `featuredRarity3Ids: ['op-anise', 'op-ginger']`
- `featuredRarity2Ids: ['op-cassia', 'op-cumin']`
- `rateUpOperatorIds` 包含上面四人和 `op-misha`
- 有正式联合海报时填写 `bannerPoster`。等待海报期间使用双三星立绘合成预览。

界面列出五位 UP 干员。概率明细显示当前保底下的逐人单抽概率。正常情况下，两位三星均分对应星级的 UP 份额，歪后均分整个三星出率。两个二星和一星继续按所在星级的规则计算。
