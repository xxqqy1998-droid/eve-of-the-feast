import { describe, expect, it } from 'vitest';
import { ENEMY_MAP } from '../../data/enemies';
import { OPERATOR_MAP } from '../../data/operators';
import { buildBattleSquadMember, createDefaultOperatorGrowth } from '../../data/progression';
import { STAGES } from '../../data/stages';
import type { EnemyDef, StageDef } from '../../data/types';
import { BattleEngine } from '../BattleEngine';

function createTestStage(overrides: Partial<StageDef> = {}): StageDef {
  return {
    ...STAGES[0],
    id: 'test-talent-stage',
    code: 'TT-01',
    name: '天赋机制测试台',
    subtitle: '测试专用',
    description: '测试专用地图',
    cols: 8,
    rows: 3,
    initialCost: 99,
    maxCost: 99,
    initialLife: 20,
    terrainTraits: undefined,
    tiles: [
      ['wall', 'high', 'high', 'high', 'high', 'high', 'high', 'wall'],
      ['spawn', 'ground', 'ground', 'ground', 'ground', 'ground', 'ground', 'goal'],
      ['wall', 'high', 'high', 'high', 'high', 'high', 'high', 'wall'],
    ],
    routes: [
      {
        id: 'r1',
        label: '测试路线',
        isAirRoute: false,
        waypoints: [
          { x: 0, y: 1 },
          { x: 7, y: 1 },
        ],
      },
    ],
    spawns: [
      {
        id: 'sp-hold',
        enemyId: 'enemy-gingerbread',
        routeId: 'r1',
        count: 1,
        interval: 1,
        startTime: 9999,
      },
    ],
    ...overrides,
  };
}

function spawnDirect(
  engine: BattleEngine,
  enemyDef: EnemyDef,
  routeId: string,
  pos: { x: number; y: number },
) {
  (engine as unknown as { spawnEnemy: (id: string, route: string) => void }).spawnEnemy(
    'enemy-gingerbread',
    routeId,
  );
  const enemies = (engine as unknown as { enemies: import('../types').EnemyInstance[] }).enemies;
  const enemy = enemies[enemies.length - 1];
  enemy.def = enemyDef;
  enemy.maxHp = enemyDef.maxHp;
  enemy.hp = enemyDef.maxHp;
  enemy.x = pos.x;
  enemy.y = pos.y;
  (engine as unknown as { refreshEnemyStats: (e: import('../types').EnemyInstance) => void }).refreshEnemyStats(
    enemy,
  );
  return enemy;
}

function advance(engine: BattleEngine, seconds: number, dt = 0.1): void {
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) {
    engine.step(dt);
  }
}

function makeDummyEnemy(id: string, overrides: Partial<EnemyDef> = {}): EnemyDef {
  return {
    ...ENEMY_MAP['enemy-gingerbread'],
    id,
    name: id,
    maxHp: 5000,
    atk: 100,
    def: 0,
    res: 0,
    moveSpeed: 0.8,
    attackInterval: 1.0,
    weight: 1,
    ...overrides,
  };
}

function buildMemberWithModule(operatorId: string, moduleId: string, moduleLevel: 0 | 3 = 3) {
  const op = OPERATOR_MAP[operatorId];
  const growth = createDefaultOperatorGrowth(op);
  growth.elite = 2;
  growth.level = op.growth?.maxLevelByElite?.[2] ?? 70;
  growth.moduleLevel = moduleLevel;
  growth.moduleId = moduleId;
  return buildBattleSquadMember(op, growth);
}

describe('Operator Talent Rework (6 Core + 2 Elite)', () => {
  it('Croissant: grants block DEF/ASPD and gains cost once per blocked enemy up to cap (4 base, 6 with CRS-X)', () => {
    const stage = createTestStage({ initialCost: 20 });
    const dummy = makeDummyEnemy('dummy-croissant-target', { moveSpeed: 1.2, maxHp: 99999, atk: 1 });
    const engine = new BattleEngine(stage, ['op-croissant']);
    const op = engine.deployOperator('op-croissant', 4, 1, 'LEFT')!;
    expect(op.buffs.some((b) => b.id === 'buff-talent-croissant-guard')).toBe(false);

    const costBeforeBlock = Math.floor(engine.getSnapshot().cost);
    const e1 = spawnDirect(engine, dummy, 'r1', { x: 4.1, y: 1 });
    advance(engine, 0.1);
    expect(op.blockedEnemyIds).toContain(e1.instanceId);
    expect(op.buffs.some((b) => b.id === 'buff-talent-croissant-guard')).toBe(true);
    expect(Math.floor(engine.getSnapshot().cost)).toBe(costBeforeBlock + 1);

    // 推开同一名敌人再让它走回来阻挡，不能重复产费
    e1.blockedByOperatorId = null;
    op.blockedEnemyIds = [];
    e1.x = 3.2;
    advance(engine, 0.1);
    e1.x = 4.1;
    advance(engine, 0.1);
    expect(op.blockedEnemyIds).toContain(e1.instanceId);
    expect(Math.floor(engine.getSnapshot().cost)).toBe(costBeforeBlock + 1);

    // 测试未装模组上限 4 次：清掉阻挡后再接 4 个新敌人，最多再拿 3 费（共 4 次）
    op.blockedEnemyIds = [];
    e1.hp = 0;
    advance(engine, 0.1);
    for (let i = 0; i < 4; i++) {
      const next = spawnDirect(engine, dummy, 'r1', { x: 4.1, y: 1 });
      advance(engine, 0.1);
      op.blockedEnemyIds = [];
      next.hp = 0;
      advance(engine, 0.1);
    }
    expect(Math.floor(engine.getSnapshot().cost)).toBe(costBeforeBlock + 4);

    // 装备 CRS-X Stage 3 后，上限提升至 6 次
    const modMember = buildMemberWithModule('op-croissant', 'mod-croissant-caramel-base', 3);
    const modEngine = new BattleEngine(stage, [modMember]);
    const modOp = modEngine.deployOperator('op-croissant', 4, 1, 'LEFT')!;
    const modCostStart = Math.floor(modEngine.getSnapshot().cost);
    for (let i = 0; i < 7; i++) {
      const next = spawnDirect(modEngine, dummy, 'r1', { x: 4.1, y: 1 });
      advance(modEngine, 0.1);
      modOp.blockedEnemyIds = [];
      next.hp = 0;
      advance(modEngine, 0.1);
    }
    expect(Math.floor(modEngine.getSnapshot().cost)).toBe(modCostStart + 6);
  });

  it('Soufflé: boosts heal and grants non-stacking icing shield only below threshold (60% base, 75% with SFL-X)', () => {
    const stage = createTestStage();
    const engine = new BattleEngine(stage, ['op-strawberry', 'op-pudding']);
    const medic = engine.deployOperator('op-strawberry', 2, 0, 'DOWN')!;
    const ally = engine.deployOperator('op-pudding', 2, 1, 'RIGHT')!;

    // 血量 80%（高于 60%）：不应触发护盾
    ally.hp = Math.round(ally.maxHp * 0.8);
    advance(engine, 3.5);
    expect(ally.buffs.some((b) => b.id === 'buff-talent-strawberry-icing')).toBe(false);

    // 血量 40%（低于 60%）：触发 +25% 治疗与 20% 护盾，且连续治疗不累加
    ally.hp = Math.round(ally.maxHp * 0.4);
    advance(engine, 3.5);
    const icingBuff = ally.buffs.find((b) => b.id === 'buff-talent-strawberry-icing');
    expect(icingBuff).toBeDefined();
    const firstShield = icingBuff!.shieldRemaining!;
    expect(firstShield).toBeGreaterThan(0);

    // 再次触发时护盾不累加（取高刷新）
    ally.hp = Math.round(ally.maxHp * 0.4);
    advance(engine, 3.5);
    const secondBuff = ally.buffs.find((b) => b.id === 'buff-talent-strawberry-icing');
    expect(secondBuff!.shieldRemaining).toBe(firstShield);

    // 装备 SFL-X Stage 3 后，70% 血量（<75%）也能触发护盾
    const modMember = buildMemberWithModule('op-strawberry', 'mod-strawberry-nozzle-valve', 3);
    const modEngine = new BattleEngine(stage, [modMember, 'op-pudding']);
    modEngine.deployOperator('op-strawberry', 2, 0, 'DOWN');
    const modAlly = modEngine.deployOperator('op-pudding', 2, 1, 'RIGHT')!;
    modAlly.hp = Math.round(modAlly.maxHp * 0.7);
    advance(modEngine, 3.5);
    expect(modAlly.buffs.some((b) => b.id === 'buff-talent-strawberry-icing')).toBe(true);
    expect(medic.hp).toBeGreaterThan(0);
  });

  it('Macaron: stacks ASPD on consecutive hits (double on air), halves on target switch, and scales with MCR-X', () => {
    const stage = createTestStage();
    const tanky = makeDummyEnemy('dummy-macaron-ground', { maxHp: 50000, moveSpeed: 0 });
    const flyer = makeDummyEnemy('dummy-macaron-air', { maxHp: 50000, isFlying: true, moveSpeed: 0 });
    const engine = new BattleEngine(stage, ['op-macaron']);
    const macaron = engine.deployOperator('op-macaron', 1, 0, 'RIGHT')!;
    const baseAspd = macaron.computedStats.aspd.final;

    // 攻击空中目标：每次叠 2 层（+16 攻速），上限 4 层（+32）
    const airEnemy = spawnDirect(engine, flyer, 'r1', { x: 2, y: 1 });
    advance(engine, 1.5);
    expect(macaron.computedStats.aspd.final).toBe(baseAspd + 16);
    advance(engine, 1.5);
    expect(macaron.computedStats.aspd.final).toBe(baseAspd + 32);
    expect(engine.getSnapshot().operators[0].buffs.find((b) => b.id === 'buff-talent-macaron-focus')?.stacks)
      .toEqual({ count: 4, max: 4 });

    // 切换目标到地面怪：4 层减半为 2 层，本次命中再 +1 层 = 3 层（+24 攻速）
    airEnemy.hp = 0;
    advance(engine, 0.2);
    (engine as unknown as { projectiles: unknown[] }).projectiles.length = 0;
    macaron.attackState = 'idle';
    macaron.windupRemaining = 0;
    macaron.attackCooldown = 0;
    spawnDirect(engine, tanky, 'r1', { x: 2, y: 1 });
    advance(engine, 0.7);
    expect(macaron.computedStats.aspd.final).toBe(baseAspd + 24);

    // 装备 MCR-X Stage 3 后，上限 6 层（+48 攻速），切目标保留至少 2 层
    const modMember = buildMemberWithModule('op-macaron', 'mod-macaron-sour-lens', 3);
    const modEngine = new BattleEngine(stage, [modMember]);
    const modMacaron = modEngine.deployOperator('op-macaron', 1, 0, 'RIGHT')!;
    const modBaseAspd = modMacaron.computedStats.aspd.final;
    const f2 = spawnDirect(modEngine, flyer, 'r1', { x: 2, y: 1 });
    advance(modEngine, 6.0);
    expect(modMacaron.computedStats.aspd.final).toBe(modBaseAspd + 48);
    f2.hp = 0;
    advance(modEngine, 0.1);
    // 手动触发 1 次切换：6 层减半为 3 层，再 +1 = 4 层
    spawnDirect(modEngine, tanky, 'r1', { x: 2, y: 1 });
    advance(modEngine, 1.0);
    expect(modMacaron.computedStats.aspd.final).toBeGreaterThanOrEqual(modBaseAspd + 24);
  });

  it('Pudding: gains 1 SP for all inactive skills and stacks Caramel Shell every 4 hits with NO ICD (3 hits with PDG-X)', () => {
    const stage = createTestStage();
    const fastHitter = makeDummyEnemy('dummy-fast-hitter', {
      atk: 20,
      attackInterval: 0.2,
      attackWindup: 0.05,
      moveSpeed: 0.5,
    });
    const engine = new BattleEngine(stage, ['op-pudding']);
    const pudding = engine.deployOperator('op-pudding', 3, 1, 'RIGHT')!;
    const s1Before = pudding.skills[0].sp;
    const s2Before = pudding.skills[1].sp;

    // 放 3 只满阻挡高频小怪同时攻击，验证无内置冷却且 1、2 技能均回 SP
    for (let i = 0; i < 3; i++) {
      spawnDirect(engine, fastHitter, 'r1', { x: 3.0, y: 1 });
    }
    advance(engine, 1.5);
    // 至少受到 4 次攻击：受击回(s1)每击+1共+4 + 天赋额外+1；自回(s2)仅靠天赋+1（加0.3s自回）
    expect(pudding.skills[0].sp).toBeGreaterThanOrEqual(s1Before + 5);
    expect(pudding.skills[1].sp).toBeGreaterThanOrEqual(s2Before + 1.3);
    expect(pudding.buffs.some((b) => b.id === 'buff-talent-pudding-shell')).toBe(true);

    // 装备 PDG-X Stage 3 后 3 次受击即触发
    const modMember = buildMemberWithModule('op-pudding', 'mod-pudding-lamination-press', 3);
    const modEngine = new BattleEngine(stage, [modMember]);
    const modPudding = modEngine.deployOperator('op-pudding', 3, 1, 'RIGHT')!;
    for (let i = 0; i < 3; i++) {
      spawnDirect(modEngine, fastHitter, 'r1', { x: 3.0, y: 1 });
    }
    advance(modEngine, 1.2);
    expect(modPudding.buffs.some((b) => b.id === 'buff-talent-pudding-shell')).toBe(true);
  });

  it('Blueberry: triggers extra RES pen and artsFragile only on >=2 hits (or slowed single target with BLB-X)', () => {
    const stage = createTestStage();
    const highRes = makeDummyEnemy('dummy-high-res', { res: 40, maxHp: 10000, moveSpeed: 0 });
    const engine = new BattleEngine(stage, ['op-blueberry']);
    engine.deployOperator('op-blueberry', 1, 0, 'RIGHT');

    // 单目标：不触发可可余韵
    const e1 = spawnDirect(engine, highRes, 'r1', { x: 2.0, y: 1 });
    advance(engine, 1.5);
    expect(e1.buffs.some((b) => b.id === 'buff-talent-blueberry-aftertaste')).toBe(false);

    // 双目标：用新引擎同时放置 2 名敌人，同时命中 >= 2 人，触发可可余韵（artsFragile: 0.1）
    const dualEngine = new BattleEngine(stage, ['op-blueberry']);
    dualEngine.deployOperator('op-blueberry', 1, 0, 'RIGHT');
    const d1 = spawnDirect(dualEngine, highRes, 'r1', { x: 2.0, y: 1 });
    const d2 = spawnDirect(dualEngine, highRes, 'r1', { x: 2.1, y: 1 });
    advance(dualEngine, 1.5);
    expect(d1.hp).toBeLessThan(highRes.maxHp);
    expect(d2.hp).toBeLessThan(highRes.maxHp);
    expect(d1.buffs.some((b) => b.id === 'buff-talent-blueberry-aftertaste')).toBe(true);
    expect(d2.buffs.some((b) => b.id === 'buff-talent-blueberry-aftertaste')).toBe(true);

    // 装备 BLB-X Stage 3 后，命中带减速的单目标也能触发
    const modMember = buildMemberWithModule('op-blueberry', 'mod-blueberry-cocoa-crucible', 3);
    const modEngine = new BattleEngine(stage, [modMember]);
    modEngine.deployOperator('op-blueberry', 1, 0, 'RIGHT');
    const slowed = spawnDirect(modEngine, highRes, 'r1', { x: 2.0, y: 1 });
    slowed.buffs.push({
      id: 'test-slow',
      label: '测试减速',
      color: '#38BDF8',
      duration: 10,
      remaining: 10,
      tickTimer: 0.5,
      effects: { moveSpeedMultiplier: 0.5 },
    });
    advance(modEngine, 1.5);
    expect(slowed.buffs.some((b) => b.id === 'buff-talent-blueberry-aftertaste')).toBe(true);
  });

  it('Mint: aura amplifies damage via fragile pipeline taking max (non-stacking with existing fragile)', () => {
    const stage = createTestStage();
    const dummy = makeDummyEnemy('dummy-mint', { maxHp: 20000, moveSpeed: 0 });
    const sniperDef = OPERATOR_MAP['op-macaron'];

    // 场景 A：无薄荷、无脆弱 -> 基准伤害
    const engBase = new BattleEngine(stage, [sniperDef.id]);
    engBase.deployOperator(sniperDef.id, 1, 0, 'RIGHT');
    const eBase = spawnDirect(engBase, dummy, 'r1', { x: 2, y: 1 });
    advance(engBase, 1.5);
    const baseDmg = dummy.maxHp - eBase.hp;

    // 场景 B：有薄荷（+12% 光环）+ 目标已有 15% 脆弱 -> 互斥取最高值 15%，而非 27%
    const engBoth = new BattleEngine(stage, [sniperDef.id, 'op-mint']);
    engBoth.deployOperator(sniperDef.id, 1, 0, 'RIGHT');
    engBoth.deployOperator('op-mint', 2, 0, 'DOWN');
    const eBoth = spawnDirect(engBoth, dummy, 'r1', { x: 2, y: 1 });
    eBoth.buffs.push({
      id: 'test-fragile',
      label: '测试脆弱',
      color: '#A855F7',
      duration: 10,
      remaining: 10,
      tickTimer: 0.5,
      effects: { fragile: 0.15, moveSpeedMultiplier: 0.5 },
    });
    advance(engBoth, 1.5);
    // 只取 15% 脆弱，且仅 1 发狙击（在 1.5s 内薄荷还没打死它）
    const bothHits = engBoth
      .consumeEvents()
      .filter(
        (ev): ev is Extract<typeof ev, { type: 'hit' }> =>
          ev.type === 'hit' && Boolean(ev.sourceOperatorId?.includes('op-inst-1')),
      );
    expect(bothHits.length).toBeGreaterThan(0);
    expect(bothHits[0].amount).toBe(Math.round(baseDmg * 1.15));

    // 场景 C：薄荷装备 MNT-X Stage 3（18% 光环）> 15% 脆弱 -> 取最高值 18%
    const modMint = buildMemberWithModule('op-mint', 'mod-mint-frost-pump', 3);
    const engMod = new BattleEngine(stage, [sniperDef.id, modMint]);
    engMod.deployOperator(sniperDef.id, 1, 0, 'RIGHT');
    engMod.deployOperator('op-mint', 2, 0, 'DOWN');
    const eMod = spawnDirect(engMod, dummy, 'r1', { x: 2, y: 1 });
    eMod.buffs.push({
      id: 'test-fragile',
      label: '测试脆弱',
      color: '#A855F7',
      duration: 10,
      remaining: 10,
      tickTimer: 0.5,
      effects: { fragile: 0.15, moveSpeedMultiplier: 0.5 },
    });
    advance(engMod, 1.5);
    const modHits = engMod
      .consumeEvents()
      .filter(
        (ev): ev is Extract<typeof ev, { type: 'hit' }> =>
          ev.type === 'hit' && Boolean(ev.sourceOperatorId?.includes('op-inst-1')),
      );
    expect(modHits[0].amount).toBe(Math.round(baseDmg * 1.18));
  });

  it('Sera: adapts stats to high/ground tiles, deals collision damage + SP on wall hit, and caps retreat refund at deploy cost', () => {
    const stage = createTestStage({ initialCost: 50 });
    const dummy = makeDummyEnemy('dummy-sera', { maxHp: 10000, moveSpeed: 0, weight: 0 });
    const engine = new BattleEngine(stage, ['op-sera']);

    // 地面部署触发物理防御 +18%
    const seraGround = engine.deployOperator('op-sera', 3, 1, 'UP')!;
    expect(seraGround.buffs.some((b) => b.label === '盐海压舱(地面)')).toBe(true);

    // 敌人贴着上方墙 (3, 0)，汐盐向上推使其撞墙并触发 45% 撞击伤害 + 1 SP
    const eWall = spawnDirect(engine, dummy, 'r1', { x: 3, y: 0.7 });
    const spBefore = seraGround.skills[1].sp;
    engine.activateSkill(seraGround.instanceId, 1);
    advance(engine, 1.5);
    expect(eWall.hp).toBeLessThan(dummy.maxHp);
    expect(seraGround.skills[1].sp).toBeGreaterThan(spBefore);

    // 清理 eWall 后，击杀多名敌人攒满账目，撤退返费为 base + 6，且严格封顶 ≤ 部署费用
    eWall.hp = 0;
    advance(engine, 0.2);
    const heavyDummy = makeDummyEnemy('dummy-sera-heavy', { maxHp: 10000, moveSpeed: 0, weight: 10 });
    for (let i = 0; i < 7; i++) {
      const target = spawnDirect(engine, heavyDummy, 'r1', { x: 3, y: 1 });
      target.hp = 1;
      advance(engine, 2.0);
    }
    const costBeforeRetreat = engine.getSnapshot().cost;
    const deployCost = seraGround.computedStats.cost.final;
    engine.retreatOperator(seraGround.instanceId);
    const refunded = Math.round(engine.getSnapshot().cost - costBeforeRetreat);
    expect(refunded).toBe(Math.min(deployCost, Math.floor(deployCost * 0.5) + 6));
    expect(refunded).toBeLessThanOrEqual(deployCost);

    // 高台部署触发攻击力 +12%
    const highEngine = new BattleEngine(stage, ['op-sera']);
    const seraHigh = highEngine.deployOperator('op-sera', 2, 0, 'DOWN')!;
    expect(seraHigh.buffs.some((b) => b.label === '盐海压舱(高台)')).toBe(true);
  });

  it('Cayenne: applies melee double burn & dual pen, stacks Heat with White-Hot skill reset, and enhances with CYN-X/Y', () => {
    const stage = createTestStage();
    const highDefRes = makeDummyEnemy('dummy-cayenne', {
      maxHp: 30000,
      def: 400,
      res: 60,
      moveSpeed: 0,
    });
    const engine = new BattleEngine(stage, ['op-cayenne']);
    const cayenne = engine.deployOperator('op-cayenne', 2, 1, 'RIGHT')!;

    // 近身目标（曼哈顿距离 1）：挂余火灼烧，叠 5 层火候后开技触发白炽重置冷却
    const meleeEnemy = spawnDirect(engine, highDefRes, 'r1', { x: 3, y: 1 });
    advance(engine, 7.0);
    expect(meleeEnemy.buffs.find((b) => b.id === 'buff-talent-cayenne-burn')?.dotVisual).toBe('burn');
    expect(cayenne.buffs.some((b) => b.id === 'buff-talent-cayenne-heat')).toBe(true);

    cayenne.attackCooldown = 1.1;
    engine.healAndChargeAllOperators();
    expect(engine.activateSkill(cayenne.instanceId, 1)).toBe(true);
    expect(cayenne.attackCooldown).toBe(0);

    // CYN-X Stage 3：近身灼烧转为真实伤害
    const cynX = buildMemberWithModule('op-cayenne', 'mod-cayenne-dragon-duct', 3);
    const engX = new BattleEngine(stage, [cynX]);
    engX.deployOperator('op-cayenne', 2, 1, 'RIGHT');
    const eX = spawnDirect(engX, highDefRes, 'r1', { x: 3, y: 1 });
    advance(engX, 1.5);
    const burnBuff = eX.buffs.find((b) => b.id === 'buff-talent-cayenne-burn');
    expect(burnBuff?.effects.dotDamageType).toBe('true');

    // CYN-Y Stage 3：部署即自带 4 层火候（+16 攻速、+12% 攻击），上限 10 层
    const cynY = buildMemberWithModule('op-cayenne', 'mod-cayenne-tasting-chopsticks', 3);
    const engY = new BattleEngine(stage, [cynY]);
    const opY = engY.deployOperator('op-cayenne', 2, 1, 'RIGHT')!;
    const initHeatBuff = opY.buffs.find((b) => b.id === 'buff-talent-cayenne-heat');
    expect(initHeatBuff?.label).toBe('火候×4');
    expect(initHeatBuff?.stacks).toEqual({ count: 4, max: 10 });
    expect(initHeatBuff?.effects.aspdBonus).toBe(16);
    expect(initHeatBuff?.effects.atkPct).toBeCloseTo(0.12, 5);
  });

  it('Review P1-1: resets talent runtime state cleanly on battle reset (Croissant cost gain)', () => {
    const stage = createTestStage({ initialCost: 20 });
    const dummy = makeDummyEnemy('dummy-reset', { maxHp: 99999, moveSpeed: 1.0, atk: 1 });
    const engine = new BattleEngine(stage, ['op-croissant']);

    engine.deployOperator('op-croissant', 4, 1, 'LEFT');
    const c1Before = Math.floor(engine.getSnapshot().cost);
    spawnDirect(engine, dummy, 'r1', { x: 4.1, y: 1 });
    advance(engine, 0.1);
    expect(Math.floor(engine.getSnapshot().cost)).toBe(c1Before + 1);

    engine.reset();
    engine.deployOperator('op-croissant', 4, 1, 'LEFT');
    const c2Before = Math.floor(engine.getSnapshot().cost);
    spawnDirect(engine, dummy, 'r1', { x: 4.1, y: 1 });
    advance(engine, 0.1);
    expect(Math.floor(engine.getSnapshot().cost)).toBe(c2Before + 1);
  });

  it('Review P1-2: Cayenne S3 hitting 3 targets in one swing grants only 1 stack of Heat', () => {
    const stage = createTestStage();
    const dummy = makeDummyEnemy('dummy-s3-heat', { maxHp: 50000, moveSpeed: 0 });
    const engine = new BattleEngine(stage, ['op-cayenne']);
    const cayenne = engine.deployOperator('op-cayenne', 2, 1, 'RIGHT')!;
    engine.healAndChargeAllOperators();
    expect(engine.activateSkill(cayenne.instanceId, 2)).toBe(true);

    spawnDirect(engine, dummy, 'r1', { x: 3, y: 1 });
    spawnDirect(engine, dummy, 'r1', { x: 4, y: 1 });
    spawnDirect(engine, dummy, 'r1', { x: 5, y: 1 });
    advance(engine, 1.0);

    const heatBuff = cayenne.buffs.find((b) => b.id === 'buff-talent-cayenne-heat');
    expect(heatBuff?.label).toBe('火候×1');
    expect(heatBuff?.effects.aspdBonus).toBe(3);
    advance(engine, 1.6, 0.05);
    const updatedHeat = cayenne.buffs.find((b) => b.id === 'buff-talent-cayenne-heat');
    expect(updatedHeat).toMatchObject({ label: '火候×2', effects: { aspdBonus: 6 } });
  });

  it('Review P1-3: Mint first hit on an uncontrolled enemy does not trigger Mint Frost Domain ASPD', () => {
    const stage = createTestStage();
    const dummy = makeDummyEnemy('dummy-mint-first', { maxHp: 20000, moveSpeed: 0 });
    const engine = new BattleEngine(stage, ['op-mint']);
    const mint = engine.deployOperator('op-mint', 1, 0, 'RIGHT')!;
    const enemy = spawnDirect(engine, dummy, 'r1', { x: 2, y: 1 });

    // 仅打中第一下（命中前敌人尚未减速/受控），不应获得薄荷霜域自身攻速加成
    advance(engine, 1.5);
    expect(enemy.hp).toBeLessThan(dummy.maxHp);
    expect(mint.buffs.some((b) => b.id === 'buff-talent-mint-self-aspd')).toBe(false);

    // 目标已处于减速状态后，薄荷再次命中才会触发薄荷霜域攻速加成
    const hpAfterFirstHit = enemy.hp;
    enemy.buffs.push({
      id: 'test-pre-slow',
      label: '测试减速',
      color: '#38BDF8',
      duration: 5,
      remaining: 5,
      tickTimer: 0.5,
      effects: { moveSpeedMultiplier: 0.5 },
    });
    advance(engine, 4.0);
    expect(enemy.hp).toBeLessThan(hpAfterFirstHit);
    expect(mint.buffs.some((b) => b.id === 'buff-talent-mint-self-aspd')).toBe(true);
  });

  it('Mint drops stealth reveal, gates basic frost at E1 talent (150), and echoes frost with S2 bonusVsElemental', () => {
    const mintDef = OPERATOR_MAP['op-mint'];
    expect(mintDef.revealsStealth).toBeUndefined();
    expect(mintDef.onHitElemental).toBeUndefined();

    // 1. E0 Mint does not reveal stealth enemies and inflicts 0 frost buildup on basic hits
    const stageE0 = createTestStage();
    stageE0.tiles[1][1] = 'high';
    const e0Engine = new BattleEngine(stageE0, [
      buildBattleSquadMember(mintDef, { ...createDefaultOperatorGrowth(mintDef), elite: 0, level: 1 }),
    ], { rng: () => 0.99 });
    e0Engine.deployOperator('op-mint', 1, 1, 'RIGHT');
    const stealthDummy = makeDummyEnemy('dummy-mint-no-reveal', { isStealth: true, maxHp: 20000, moveSpeed: 0 });
    const hiddenTarget = spawnDirect(e0Engine, stealthDummy, 'r1', { x: 2, y: 1 });
    const normalDummy = makeDummyEnemy('dummy-mint-e0-normal', { maxHp: 20000, moveSpeed: 0 });
    const e0Target = spawnDirect(e0Engine, normalDummy, 'r1', { x: 3, y: 1 });
    advance(e0Engine, 2.0);
    expect(hiddenTarget.isRevealed).toBe(false);
    expect(e0Target.hp).toBeLessThan(normalDummy.maxHp);
    expect(e0Target.elementalGauges.frost?.buildup ?? 0).toBe(0);

    // 2. E1 Mint unlocks basic-attack 150 frost buildup and S2 echoes chilled/frozen targets with bonus Arts dmg +200 extra frost
    const growthE1 = { ...createDefaultOperatorGrowth(mintDef), elite: 1 as const, level: 1, equippedSkillIndices: [1] };
    const e1Member = buildBattleSquadMember(mintDef, growthE1);

    const basicStage = createTestStage();
    const basicEngine = new BattleEngine(basicStage, [e1Member], { rng: () => 0.99 });
    basicEngine.deployOperator('op-mint', 1, 0, 'RIGHT');
    const e1Target = spawnDirect(basicEngine, makeDummyEnemy('dummy-mint-e1-basic', { maxHp: 20000, moveSpeed: 0 }), 'r1', { x: 2, y: 1 });
    advance(basicEngine, 1.8);
    expect(e1Target.elementalGauges.frost?.buildup).toBeGreaterThanOrEqual(150);

    // S2 (MINT_PULL_RANGE: dx 1..4, dy 0) on unchilled target vs chilled target
    const freshStage = createTestStage();
    freshStage.tiles[1][1] = 'high';
    const freshEngine = new BattleEngine(freshStage, [e1Member], { rng: () => 0.99 });
    const freshMint = freshEngine.deployOperator('op-mint', 1, 1, 'RIGHT')!;
    freshEngine.healAndChargeAllOperators();
    const freshEnemy = spawnDirect(freshEngine, makeDummyEnemy('dummy-mint-s2-fresh', { maxHp: 20000, moveSpeed: 0 }), 'r1', { x: 3, y: 1 });
    expect(freshEngine.activateSkill(freshMint.instanceId, 0)).toBe(true);
    const freshDmg = 20000 - freshEnemy.hp;
    const freshFrost = freshEnemy.elementalGauges.frost?.buildup ?? 0;
    expect(freshDmg).toBeGreaterThan(0);
    expect(freshFrost).toBe(400);

    const chilledStage = createTestStage();
    chilledStage.tiles[1][1] = 'high';
    const chilledEngine = new BattleEngine(chilledStage, [e1Member], { rng: () => 0.99 });
    const chilledMint = chilledEngine.deployOperator('op-mint', 1, 1, 'RIGHT')!;
    chilledEngine.healAndChargeAllOperators();
    const chilledEnemy = spawnDirect(chilledEngine, makeDummyEnemy('dummy-mint-s2-chilled', { maxHp: 20000, moveSpeed: 0 }), 'r1', { x: 3, y: 1 });
    chilledEnemy.elementalGauges.frost = {
      type: 'frost',
      buildup: 150,
      threshold: 1000,
      burstRemaining: 0,
      burstDuration: 2.0,
      decayDelayRemaining: 10,
    };
    chilledEnemy.buffs.push({
      id: 'buff-elemental-frost-chill',
      label: '寒冷',
      color: '#67E8F9',
      duration: 10,
      remaining: 10,
      tickTimer: 0.5,
      elementalType: 'frost',
      effects: { aspdBonus: -30, moveSpeedMultiplier: 0.75 },
    });
    expect(chilledEngine.activateSkill(chilledMint.instanceId, 0)).toBe(true);
    const chilledDmg = 20000 - chilledEnemy.hp;
    const chilledFrost = chilledEnemy.elementalGauges.frost?.buildup ?? 0;
    expect(chilledDmg).toBeGreaterThan(freshDmg);
    expect(chilledFrost).toBe(750);
  });

  it('Review P2-4: Cayenne burn kill attributes sourceOperatorId and cause=burn to HookBus onKill', () => {
    const stage = createTestStage();
    const dummy = makeDummyEnemy('dummy-burn-kill', { maxHp: 1000, res: 0, moveSpeed: 0 });
    const killRecords: Array<{ sourceOperatorId?: string; sourceOperatorDefId?: string; cause: string }> = [];
    const engine = new BattleEngine(stage, ['op-cayenne'], {
      externalHooks: [
        {
          id: 'test-burn-kill-listener',
          onKill: ({ sourceOperatorId, sourceOperatorDefId, cause }) => {
            killRecords.push({ sourceOperatorId, sourceOperatorDefId, cause });
          },
        },
      ],
    });
    const cayenne = engine.deployOperator('op-cayenne', 2, 1, 'RIGHT')!;
    const target = spawnDirect(engine, dummy, 'r1', { x: 3, y: 1 });

    // 让绯椒普攻挂上余火灼烧后立刻撤退，仅靠灼烧把残血敌人烧死
    advance(engine, 1.0);
    expect(target.buffs.some((b) => b.id === 'buff-talent-cayenne-burn')).toBe(true);
    engine.retreatOperator(cayenne.instanceId);
    target.hp = 10;
    advance(engine, 1.0);

    expect(killRecords.length).toBe(1);
    expect(killRecords[0]).toMatchObject({
      sourceOperatorId: cayenne.instanceId, sourceOperatorDefId: 'op-cayenne', cause: 'burn',
    });
  });
});
