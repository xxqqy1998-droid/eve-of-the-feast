import type { EnemyDef } from './types';

/**
 * 第二章「香辛炽邦」新增敌军（`2-1` ~ `2-10`）。
 *
 * 说明：这四种单位已在 Phase B-1 正式化，并按下述契约保持稳定；
 * 本章物理攻击已按 M4 标尺顺平（热封隔热盾兵、爆椒干锅突击罐），
 * 确保第 2 章十关参考解继续零漏通关：
 *
 * - 敌人 ID：`enemy-heat-shield` / `enemy-chili-rusher` / `enemy-steam-sentry`
 *   / `enemy-boss-salami`
 * - 萨拉米的高压领域通过 `EnemyDef.phaseMechanic`（`type: 'pressure_domain'`）
 *   声明，`selfBuff.id` 必须保持 `buff-salami-pressure-domain`——关卡侧的
 *   「地热泄压阀门」按这个 ID 拔除领域并改写为过热虚弱。
 *
 * 数值口径按提需单「极高物防 / 低法抗 / 高机动 / 中程干扰」的要求给出，
 * 与第一章同档敌人保持可比（饼干罐卒 1200 血 / 70 防，沙丁鱼 2400 血 / 460 防）。
 */
export const CHAPTER2_ENEMIES: EnemyDef[] = [
  {
    id: 'enemy-heat-shield',
    name: '热封隔热盾兵',
    description:
      '正面竖起一扇双层真空白铜隔热炉门，把整条灶口焊死。砍上去只有闷响——但炉门后面那层真空腔，怕的是持续的火候而不是刀。',
    isFlying: false,
    maxHp: 3400,
    atk: 440,
    def: 780,
    res: 0,
    moveSpeed: 0.48,
    attackInterval: 2.0,
    attackWindup: 0.28,
    attackRange: 0,
    damageType: 'physical',
    canAttackHighGround: false,
    lifePointCost: 2,
    blockConsume: 2,
    initialShield: 350,
    weight: 3,
    drops: [{ materialId: 'drop-spice-ember', chance: 0.48 }],
    visual: {
      primaryColor: '#E2E8F0',
      secondaryColor: '#B45309',
      outlineColor: '#1E293B',
      cheekColor: '#FCA5A5',
      motif: 'can_heat_shield',
    },
  },
  {
    id: 'enemy-chili-rusher',
    name: '爆椒干锅突击罐',
    description:
      '被改成高压干锅形态的矮胖辣椒罐，两只小铁脚甩得飞快，罐口一路滴着滚油。它撞上谁，谁就得跟着一起辣。',
    isFlying: false,
    maxHp: 1750,
    atk: 365,
    def: 140,
    res: 5,
    moveSpeed: 1.02,
    attackInterval: 1.2,
    attackWindup: 0.14,
    attackRange: 0,
    damageType: 'physical',
    canAttackHighGround: false,
    lifePointCost: 1,
    weight: 1,
    onHitBuff: {
      id: 'buff-chili-scorch',
      label: '滚油灼烧',
      duration: 3.5,
      color: '#F97316',
      dotVisual: 'burn',
      effects: {
        dotPerSec: 55,
        dotDamageType: 'arts',
        aspdBonus: -10,
      },
    },
    drops: [{ materialId: 'drop-spice-core', chance: 0.38 }],
    visual: {
      primaryColor: '#EF4444',
      secondaryColor: '#7C2D12',
      outlineColor: '#450A0A',
      cheekColor: '#FCA5A5',
      motif: 'can_chili_rusher',
    },
  },
  {
    id: 'enemy-steam-sentry',
    name: '高压喷汽哨兵',
    description:
      '背着两支亮银压缩汽罐、端着细长铜嘴喷阀的瘦长罐头。它不急着走，只隔着半条街把滚烫白雾喷向高处——被雾气罩住的灶台会闷得使不上劲。',
    isFlying: false,
    maxHp: 1900,
    atk: 195,
    def: 210,
    res: 25,
    moveSpeed: 0.52,
    attackInterval: 2.8,
    attackWindup: 0.3,
    attackRange: 1.9,
    projectileSpeed: 5.5,
    damageType: 'arts',
    canAttackHighGround: true,
    lifePointCost: 1,
    weight: 2,
    onHitBuff: {
      id: 'buff-steam-stifle',
      label: '蒸气闷滞',
      duration: 4.0,
      color: '#CBD5E1',
      effects: {
        aspdBonus: -32,
      },
    },
    drops: [{ materialId: 'drop-spice-core', chance: 0.38 }],
    visual: {
      primaryColor: '#CBD5E1',
      secondaryColor: '#0EA5E9',
      outlineColor: '#0F172A',
      cheekColor: '#E0F2FE',
      motif: 'can_steam_sentry',
    },
  },
  {
    id: 'enemy-boss-salami',
    name: '「高压釜统领」萨拉米',
    exclusiveBgm: 'bgm_boss_salami',
    description:
      '双肩立着泄压烟囱的白铜压力釜，胸前那枚 121℃ 赤红压力表从不回落。他右手举着灭菌喷枪，左手擎着旋转锁紧的厚锅盖，笃信一切都该被封装在同一个温度里。',
    isFlying: false,
    maxHp: 16000,
    atk: 560,
    def: 620,
    res: 40,
    moveSpeed: 0.34,
    attackInterval: 2.5,
    attackWindup: 0.26,
    attackRange: 1.8,
    projectileSpeed: 6.0,
    damageType: 'physical',
    canAttackHighGround: true,
    lifePointCost: 3,
    initialShield: 1200,
    weight: 4,
    immuneStun: true,
    // 高压热釜对寒气更敏感：比默认首领阈值略低，给冰系留出针对窗口。
    elementalTolerance: {
      thresholdByType: { frost: 1800 },
    },
    onHitBuff: {
      id: 'buff-salami-sterilize',
      label: '高温灭菌灼伤',
      duration: 4.0,
      color: '#DC2626',
      dotVisual: 'burn',
      effects: {
        dotPerSec: 70,
        dotDamageType: 'true',
      },
    },
    phaseMechanic: {
      type: 'pressure_domain',
      interval: 22,
      duration: 8,
      selfBuff: {
        id: 'buff-salami-pressure-domain',
        label: '121℃ 高压灭菌领域',
        duration: 8,
        color: '#DC2626',
        effects: {
          defMultiplier: 1.9,
          resFlat: 35,
          aspdBonus: 15,
        },
      },
      auraRadius: 3.4,
      auraDotPerSec: 45,
      overheatBuff: {
        id: 'buff-salami-overheat',
        label: '过热虚弱',
        duration: 9,
        color: '#38BDF8',
        effects: {
          defMultiplier: 0.42,
          resFlat: -25,
          moveSpeedMultiplier: 0.6,
          fragile: 0.35,
        },
      },
    },
    drops: [
      { materialId: 'drop-boss-core', chance: 0.95 },
      { materialId: 'drop-spice-ember', chance: 0.8 },
    ],
    visual: {
      primaryColor: '#F1F5F9',
      secondaryColor: '#B91C1C',
      outlineColor: '#0F172A',
      cheekColor: '#FECACA',
      motif: 'boss_salami',
      portraitId: 'enemy-boss-salami',
      expressionPortraitIds: {
        normal: 'boss_salami:expr_normal',
        focus: 'boss_salami:expr_focus',
        hurt: 'boss_salami:expr_hurt',
        surprised: 'boss_salami:expr_surprised',
      },
    },
  },
];

export const CHAPTER2_ENEMY_MAP: Record<string, EnemyDef> = Object.fromEntries(
  CHAPTER2_ENEMIES.map((enemy) => [enemy.id, enemy]),
);
