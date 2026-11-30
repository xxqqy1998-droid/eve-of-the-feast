import { useEffect, useMemo, useRef, useState } from 'react';
import { Application, Graphics } from 'pixi.js';
import {
  ArrowLeft,
  Bone,
  FlipHorizontal2,
  Play,
  RotateCcw,
  Sliders,
  Sparkles,
  ZoomIn,
} from 'lucide-react';
import { assetLifecycleManager } from '../assets/AssetLifecycleManager';
import { acquireRigBundle } from '../assets/characterAssets';
import { getRegisteredRigIds, getRigDef } from '../render/rig/rigRegistry';
import type { RigPartAssetEntry } from '../render/rig/croissantPlaceholderTextures';
import { DessertRigPlayer } from '../render/rig/DessertRigPlayer';
import type { ExpressionMood, RigModParameters } from '../render/rig/types';

interface RigLabViewProps {
  onBack: () => void;
}

const CLIP_ORDER = ['idle', 'move', 'attack', 'skill_charge', 'skill', 'hit', 'retreat'] as const;

function stripClipSuffix(name: string): string {
  return name.replace(/\s*\([^)]*\)\s*$/, '').trim();
}

const MOOD_BUTTONS: { id: ExpressionMood; label: string }[] = [
  { id: 'normal', label: '自动联动' },
  { id: 'happy', label: '开心笑容' },
  { id: 'focus', label: '认真出击' },
  { id: 'hurt', label: '委屈晕眩' },
  { id: 'blink', label: '闭眼休息' },
];

export function RigLabView({ onBack }: RigLabViewProps) {
  const stageHostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<DessertRigPlayer | null>(null);

  const registeredRigIds = useMemo(() => getRegisteredRigIds(), []);
  const [selectedRigId, setSelectedRigId] = useState<string>(registeredRigIds[0] ?? 'croissant');
  const rigDef = useMemo(() => getRigDef(selectedRigId), [selectedRigId]);

  const [activeClip, setActiveClip] = useState<string>('idle');
  const [selectedVariantId, setSelectedVariantId] = useState<string>(
    rigDef.variants[0].id,
  );
  const [params, setParams] = useState<RigModParameters>({
    ...rigDef.variants[0].params,
  });
  const [aspd, setAspd] = useState<number>(100);
  const [mood, setMood] = useState<ExpressionMood>('normal');
  const [facing, setFacing] = useState<'right' | 'left'>('right');
  const [zoomScale, setZoomScale] = useState<number>(1.85);
  const [showBones, setShowBones] = useState<boolean>(false);
  const [autoCombatDemo, setAutoCombatDemo] = useState<boolean>(false);
  const [hitPulseCount, setHitPulseCount] = useState<number>(0);
  const [stageError, setStageError] = useState<string | null>(null);
  const [rigParts, setRigParts] = useState<Record<string, RigPartAssetEntry>>({});
  const [rigRefCount, setRigRefCount] = useState<number>(0);

  const selectedVariant = useMemo(
    () =>
      rigDef.variants.find((v) => v.id === selectedVariantId) ??
      rigDef.variants[0],
    [rigDef, selectedVariantId],
  );

  // Initialize PixiJS preview stage
  useEffect(() => {
    const host = stageHostRef.current;
    if (!host) return;

    let disposed = false;
    let appInitialized = false;
    const app = new Application();
    const assetScope = assetLifecycleManager.createScope(`riglab:${selectedRigId}`);
    let player: DessertRigPlayer | null = null;

    const init = async () => {
      try {
        const [bundle] = await Promise.all([
          acquireRigBundle(assetScope, selectedRigId),
          app
            .init({
              width: 520,
              height: 420,
              backgroundAlpha: 0,
              antialias: true,
              resolution: window.devicePixelRatio || 1,
              autoDensity: true,
            })
            .then(() => {
              appInitialized = true;
            }),
        ]);

        if (disposed) {
          assetScope.dispose();
          if (appInitialized) {
            app.destroy(true, { children: true });
          }
          return;
        }

        setRigParts(bundle.parts);
        setRigRefCount(assetLifecycleManager.getRefCount(`rig:${selectedRigId}`));

        host.innerHTML = '';
        host.appendChild(app.canvas);
        app.canvas.style.width = '100%';
        app.canvas.style.height = '100%';
        app.canvas.style.objectFit = 'contain';

        // Draw a cozy dessert pedestal grid under the character
        const stageBg = new Graphics();
        const cx = 260;
        const cy = 322;
        // 3-tile dessert floor strip
        for (let i = -1; i <= 1; i++) {
          const tx = cx + i * 96 - 44;
          const ty = cy - 26;
          stageBg
            .roundRect(tx, ty, 88, 52, 14)
            .fill({ color: i === 0 ? 0xfef3c7 : 0xfdebd2, alpha: i === 0 ? 0.95 : 0.72 })
            .stroke({ width: 2.5, color: i === 0 ? 0xd97706 : 0xe5c199 });
        }
        // Subtle center tile highlight ring
        stageBg.ellipse(cx, cy + 2, 42, 14).stroke({ width: 2, color: 0xf59e0b, alpha: 0.45 });
        app.stage.addChild(stageBg);

        player = new DessertRigPlayer(rigDef, bundle.parts);
        player.setExpressionHeadTextures(bundle.expressionHeads);
        player.view.position.set(cx, cy);
        player.setScale(zoomScale);
        player.setShowBones(showBones);
        player.setFacing(facing);
        player.setAspd(aspd);
        player.setExpression(mood);
        player.setVariantConfig(params, selectedVariant.clipOverrides ?? {});
        app.stage.addChild(player.view);
        playerRef.current = player;
        setStageError(null);

        app.ticker.add((ticker) => {
          const dt = Math.min(0.05, ticker.deltaMS / 1000);
          player?.update(dt);
        });
      } catch (err) {
        if (!disposed) {
          setStageError(err instanceof Error ? err.message : String(err));
        }
      }
    };

    void init();

    return () => {
      disposed = true;
      playerRef.current = null;
      player?.destroy();
      if (appInitialized) {
        app.destroy(true, { children: true });
      }
      assetScope.dispose();
    };
    // Re-init Pixi stage when selectedRigId changes; live state sync handled in dedicated effects below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedRigId]);

  useEffect(() => {
    playerRef.current?.setVariantConfig(params, selectedVariant.clipOverrides ?? {});
  }, [params, selectedVariant]);

  useEffect(() => {
    playerRef.current?.setScale(zoomScale);
  }, [zoomScale]);

  useEffect(() => {
    playerRef.current?.setShowBones(showBones);
  }, [showBones]);

  useEffect(() => {
    playerRef.current?.setFacing(facing);
  }, [facing]);

  useEffect(() => {
    playerRef.current?.setAspd(aspd);
  }, [aspd]);

  useEffect(() => {
    playerRef.current?.setExpression(mood);
  }, [mood]);

  // Optional auto combat cadence demo
  useEffect(() => {
    if (!autoCombatDemo) return;
    const authoredSkills = Object.values(rigDef.skillAnimations ?? {})
      .flatMap(({ activation, attack }) => [activation, attack])
      .filter((clipId): clipId is string => Boolean(clipId));
    const sequence = rigDef.skillAnimations
      ? ['attack', ...authoredSkills, 'hit']
      : rigDef.clips.skill_charge
        ? ['attack', 'skill_charge', 'attack', 'skill', 'hit']
        : ['attack', 'skill', 'hit'];
    let idx = 0;

    const timer = window.setInterval(() => {
      const clipId = sequence[idx % sequence.length];
      idx += 1;
      setActiveClip(clipId);
      if (clipId === 'hit') {
        playerRef.current?.triggerHitFlash();
      }
      playerRef.current?.play(clipId, {
        forceRestart: true,
        onHitFrame: () => setHitPulseCount((n) => n + 1),
      });
    }, 1350);

    return () => window.clearInterval(timer);
  }, [autoCombatDemo, rigDef]);

  const handlePlayClip = (clipId: string) => {
    setAutoCombatDemo(false);
    setActiveClip(clipId);
    if (clipId === 'hit') {
      playerRef.current?.triggerHitFlash();
    }
    playerRef.current?.play(clipId, {
      forceRestart: true,
      onHitFrame: () => setHitPulseCount((n) => n + 1),
      onComplete: () => {
        if (clipId === 'retreat') {
          window.setTimeout(() => {
            playerRef.current?.play('idle', { blendDuration: 0.1, forceRestart: true });
            setActiveClip('idle');
          }, 450);
        } else {
          setActiveClip('idle');
        }
      },
    });
  };

  const handleSelectVariant = (variantId: string) => {
    const v = rigDef.variants.find((item) => item.id === variantId);
    if (!v) return;
    setSelectedVariantId(v.id);
    setParams({ ...v.params });
  };

  const handleSelectRig = (rigId: string) => {
    const nextDef = getRigDef(rigId);
    setSelectedRigId(rigId);
    setActiveClip('idle');
    setSelectedVariantId(nextDef.variants[0].id);
    setParams({ ...nextDef.variants[0].params });
  };

  const clipButtons = useMemo(() => {
    const orderedIds = CLIP_ORDER.filter((id) => Boolean(rigDef.clips[id]));
    const extraIds = Object.keys(rigDef.clips).filter(
      (id) => !(CLIP_ORDER as readonly string[]).includes(id),
    );
    return [...orderedIds, ...extraIds].map((id) => {
      const clip = rigDef.clips[id];
      const skillIndex = Object.values(rigDef.skillAnimations ?? {})
        .findIndex((motion) => id === motion.activation || id === motion.attack);
      const badge = clip.loop ? 'Loop'
        : skillIndex >= 0 ? `Skill ${skillIndex + 1}`
        : id === 'skill_charge' ? 'Skill 1'
        : id === 'skill' ? rigDef.clips.skill_charge ? 'Skill 2' : 'Skill 1'
        : 'Once';
      return {
        id,
        label: stripClipSuffix(clip.name),
        badge,
      };
    });
  }, [rigDef]);

  const diffPreviewJson = useMemo(() => {
    return JSON.stringify(
      {
        rigId: rigDef.id,
        extends: 'baseTemplate.json',
        variant: selectedVariant.id,
        skillFx: rigDef.skillFx ?? null,
        projectileStyle: rigDef.projectileStyle ?? null,
        params: {
          tempoMultiplier: Number(params.tempoMultiplier.toFixed(2)),
          bounceAmplitude: Number(params.bounceAmplitude.toFixed(2)),
          swingAmplitude: Number(params.swingAmplitude.toFixed(2)),
        },
        clipOverrides: selectedVariant.clipOverrides ?? {},
      },
      null,
      2,
    );
  }, [params, rigDef, selectedVariant]);

  const partList = useMemo(() => {
    return rigDef.bones
      .filter((b) => Boolean(b.partId && rigParts[b.partId]))
      .map((b) => ({
        bone: b,
        asset: rigParts[b.partId!],
      }))
      .sort((a, b) => b.bone.zIndex - a.bone.zIndex);
  }, [rigDef, rigParts]);

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-gradient-to-br from-[#FFF9F0] via-[#FCEFD9] to-[#F7E0C4] text-[#4A3728]">
      {/* Header */}
      <header className="flex shrink-0 items-center justify-between border-b-2 border-[#EEDCC5] bg-[#FFFDF9]/85 px-6 py-3.5 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-[#E2C7A8] bg-[#FFFDF9] px-3.5 py-1.5 text-xs font-extrabold text-[#5C3D2E] transition hover:border-[#D97706] hover:bg-[#FFF4E6]"
          >
            <ArrowLeft className="h-4 w-4" />
            返回大本营
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-black text-[#4A3728]">Q 版动骨视觉实验室 · Rig Lab</h1>
              <span className="rounded-full bg-[#FEF08A] px-2.5 py-0.5 text-[10px] font-black text-[#854D0E]">
                SAMPLE PROTOTYPE
              </span>
            </div>
            <p className="text-[11px] font-semibold text-[#8C6D56]">
              已接入 GPT 精绘 10 部件透明切片 · 实机验证 Trickcal 甜品动骨基调与关键帧差分
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {registeredRigIds.length > 1 && (
            <div className="flex items-center gap-1 rounded-xl border border-[#E2C7A8] bg-[#FFFDF9] p-1">
              {registeredRigIds.map((rid) => (
                <button
                  key={rid}
                  type="button"
                  onClick={() => handleSelectRig(rid)}
                  className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-black transition ${
                    rid === selectedRigId
                      ? 'bg-[#FEF08A] text-[#78350F]'
                      : 'text-[#8C6D56] hover:bg-[#FFF4E6]'
                  }`}
                >
                  {getRigDef(rid).name}
                </button>
              ))}
            </div>
          )}
          <span className="rounded-xl border border-[#BAE6FD] bg-[#E0F2FE] px-3 py-1 text-xs font-bold text-[#0369A1]">
            纹理引用计数：<strong className="tabular-nums">{rigRefCount}</strong>
          </span>
          <span className="rounded-xl border border-[#E6CDB2] bg-[#FFFDF9] px-3 py-1 text-xs font-bold text-[#9A5B25]">
            命中帧触发计数：<strong className="tabular-nums text-[#D97706]">{hitPulseCount}</strong>
          </span>
        </div>
      </header>

      {/* Main Layout */}
      <main className="mx-auto grid min-h-0 w-full max-w-7xl flex-1 grid-cols-12 gap-5 p-5">
        {/* Left: Live Pixi Stage & Action Bar */}
        <section className="col-span-5 flex min-h-0 flex-col gap-3 rounded-3xl border-3 border-[#E5C199] bg-[#FFFDF9]/95 p-4 shadow-md">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-[#FDEBD2] px-2.5 py-0.5 text-[11px] font-black text-[#9A5B25]">
                {rigDef.name}
              </span>
              <span className="text-xs font-bold text-[#8C6D56]">
                当前动作：{rigDef.clips[activeClip]?.name ?? activeClip}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFacing((f) => (f === 'right' ? 'left' : 'right'))}
                className="flex cursor-pointer items-center gap-1 rounded-xl border border-[#E2C7A8] bg-[#FFF9F0] px-2.5 py-1 text-[11px] font-bold text-[#5C3D2E] hover:bg-[#FDEBD2]"
              >
                <FlipHorizontal2 className="h-3.5 w-3.5" />
                {facing === 'right' ? '朝右' : '朝左'}
              </button>
              <button
                type="button"
                onClick={() => setZoomScale((z) => (z > 1.4 ? 1.0 : 1.85))}
                className="flex cursor-pointer items-center gap-1 rounded-xl border border-[#E2C7A8] bg-[#FFF9F0] px-2.5 py-1 text-[11px] font-bold text-[#5C3D2E] hover:bg-[#FDEBD2]"
              >
                <ZoomIn className="h-3.5 w-3.5" />
                {zoomScale > 1.4 ? '1.85x 检视' : '1.0x 实战'}
              </button>
              <button
                type="button"
                onClick={() => setShowBones((b) => !b)}
                className={`flex cursor-pointer items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-bold transition ${
                  showBones
                    ? 'border-[#0EA5E9] bg-[#E0F2FE] text-[#0369A1]'
                    : 'border-[#E2C7A8] bg-[#FFF9F0] text-[#5C3D2E]'
                }`}
              >
                <Bone className="h-3.5 w-3.5" />
                骨骼线
              </button>
            </div>
          </div>

          {/* Canvas Stage */}
          <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-[#EAD5BC] bg-gradient-to-b from-[#FFF8EC] to-[#FCE9CF]">
            <div ref={stageHostRef} className="h-full w-full" />
            {stageError && (
              <div className="absolute inset-4 flex items-center justify-center rounded-xl bg-white/90 p-4 text-xs font-bold text-[#BE123C]">
                渲染初始化异常：{stageError}
              </div>
            )}
            <button
              type="button"
              onClick={() => setAutoCombatDemo((v) => !v)}
              className={`absolute right-3 bottom-3 flex cursor-pointer items-center gap-1.5 rounded-full border-2 px-3 py-1 text-[11px] font-black shadow-xs transition ${
                autoCombatDemo
                  ? 'border-[#E11D48] bg-[#FFF1F2] text-[#BE123C]'
                  : 'border-[#D97706] bg-[#FFFDF9] text-[#B45309] hover:bg-[#FEF08A]'
              }`}
            >
              <Play className="h-3.5 w-3.5" />
              {autoCombatDemo ? '停止自动战斗节拍' : '自动循环战斗演示'}
            </button>
          </div>

          {/* Action Trigger Grid */}
          <div>
            <div className="mb-1.5 text-[11px] font-black text-[#8C6D56]">动作触发（自动柔和交叉融合回待机）</div>
            <div className="grid grid-cols-3 gap-2">
              {clipButtons.map((btn) => {
                const isActive = activeClip === btn.id;
                return (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => handlePlayClip(btn.id)}
                    className={`flex cursor-pointer items-center justify-between rounded-xl border-2 px-2.5 py-2 text-left text-xs font-extrabold transition active:scale-97 ${
                      isActive
                        ? 'border-[#D97706] bg-[#FEF08A]/75 text-[#78350F]'
                        : 'border-[#EEDCC5] bg-[#FFFBF4] text-[#5C3D2E] hover:border-[#E59856]'
                    }`}
                  >
                    <span>{btn.label}</span>
                    <span className="rounded-md bg-white/85 px-1.5 py-0.5 text-[9px] font-black text-[#A17C5E]">
                      {btn.badge}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Expression Mood Selector */}
          <div>
            <div className="mb-1.5 text-[11px] font-black text-[#8C6D56]">
              面部表情差分切换（自动联动会在出招/受击/撤退时自动切换表情）
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {MOOD_BUTTONS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMood(m.id)}
                  className={`cursor-pointer rounded-xl border px-1.5 py-1.5 text-[11px] font-bold transition ${
                    mood === m.id
                      ? 'border-[#FB7185] bg-[#FFF1F2] text-[#BE123C]'
                      : 'border-[#EEDCC5] bg-[#FFFDF9] text-[#6B4F3B] hover:border-[#FDBA74]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Middle: Template Inheritance & Keyframe Micro-variation Controls */}
        <section className="col-span-4 flex min-h-0 flex-col gap-3 rounded-3xl border-3 border-[#E5C199] bg-[#FFFDF9]/95 p-4 shadow-md">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-sm font-black text-[#4A3728]">
              <Sliders className="h-4 w-4 text-[#D97706]" />
              模板复用 &amp; 关键帧差分调节
            </h2>
            <button
              type="button"
              onClick={() => {
                handleSelectVariant(selectedVariant.id);
                setAspd(100);
              }}
              className="flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-[#9A5B25] hover:bg-[#FDEBD2]"
            >
              <RotateCcw className="h-3 w-3" />
              重置参数
            </button>
          </div>

          {/* Variant Presets */}
          <div className="flex flex-col gap-2">
            {rigDef.variants.map((v) => {
              const selected = v.id === selectedVariantId;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => handleSelectVariant(v.id)}
                  className={`cursor-pointer rounded-2xl border-2 p-2.5 text-left transition ${
                    selected
                      ? 'border-[#D97706] bg-[#FFF4E0]'
                      : 'border-[#EEDCC5] bg-[#FFFDF9] hover:border-[#E59856]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-[#4A3728]">{v.label}</span>
                    {v.clipOverrides && (
                      <span className="rounded-full bg-[#FFE4E6] px-2 py-0.5 text-[9px] font-black text-[#BE123C]">
                        含关键帧覆写
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] leading-snug text-[#7C5F49]">{v.description}</p>
                </button>
              );
            })}
          </div>

          {/* Sliders */}
          <div className="flex flex-col gap-2.5 rounded-2xl border border-[#EEDCC5] bg-[#FFF9F0] p-3 text-xs">
            <label className="flex flex-col gap-1">
              <div className="flex justify-between font-bold">
                <span>动作节奏 Tempo</span>
                <span className="tabular-nums text-[#B45309]">{params.tempoMultiplier.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min={0.6}
                max={1.6}
                step={0.05}
                value={params.tempoMultiplier}
                onChange={(e) =>
                  setParams((p) => ({ ...p, tempoMultiplier: Number(e.target.value) }))
                }
                className="accent-[#D97706]"
              />
            </label>

            <label className="flex flex-col gap-1">
              <div className="flex justify-between font-bold">
                <span>软糯 Q 弹幅度 Bounce</span>
                <span className="tabular-nums text-[#B45309]">{params.bounceAmplitude.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min={0.4}
                max={1.6}
                step={0.05}
                value={params.bounceAmplitude}
                onChange={(e) =>
                  setParams((p) => ({ ...p, bounceAmplitude: Number(e.target.value) }))
                }
                className="accent-[#D97706]"
              />
            </label>

            <label className="flex flex-col gap-1">
              <div className="flex justify-between font-bold">
                <span>挥砍与臂摆幅度 Swing</span>
                <span className="tabular-nums text-[#B45309]">{params.swingAmplitude.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={1.6}
                step={0.05}
                value={params.swingAmplitude}
                onChange={(e) =>
                  setParams((p) => ({ ...p, swingAmplitude: Number(e.target.value) }))
                }
                className="accent-[#D97706]"
              />
            </label>

            <label className="flex flex-col gap-1">
              <div className="flex justify-between font-bold">
                <span>模块 A 攻速同步模拟 ASPD</span>
                <span className="tabular-nums text-[#E11D48]">{aspd}</span>
              </div>
              <input
                type="range"
                min={60}
                max={200}
                step={10}
                value={aspd}
                onChange={(e) => setAspd(Number(e.target.value))}
                className="accent-[#E11D48]"
              />
            </label>
          </div>

          {/* Live Diff JSON Preview */}
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="mb-1 flex items-center justify-between text-[11px] font-black text-[#8C6D56]">
              <span>实际只需保存的差分补丁 JSON</span>
              <span className="text-[#059669]">无需重写整套动作</span>
            </div>
            <pre className="dessert-scroll min-h-0 flex-1 overflow-auto rounded-2xl border border-[#EEDCC5] bg-[#3B2A1E] p-3 font-mono text-[10px] leading-relaxed text-[#FDE68A]">
              {diffPreviewJson}
            </pre>
          </div>
        </section>

        {/* Right: 10-Part Breakdown Atlas */}
        <section className="col-span-3 flex min-h-0 flex-col gap-3 rounded-3xl border-3 border-[#E5C199] bg-[#FFFDF9]/95 p-4 shadow-md">
          <div>
            <h2 className="flex items-center gap-1.5 text-sm font-black text-[#4A3728]">
              <Sparkles className="h-4 w-4 text-[#FB7185]" />
              单角色拆件图集（共 {partList.length} 件）
            </h2>
            <p className="mt-0.5 text-[11px] font-semibold text-[#8C6D56]">
              从高到低渲染层级（zIndex），换套图即可直接驱动
            </p>
          </div>

          <div className="dessert-scroll flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pr-1">
            {partList.map(({ bone, asset }) => (
              <div
                key={bone.name}
                className="flex items-center gap-2.5 rounded-2xl border border-[#EEDCC5] bg-[#FFF9F0] p-2"
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#E5C199] bg-white p-1">
                  <img
                    src={asset.imageUrl}
                    alt={asset.label}
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-extrabold text-[#4A3728]">
                    {asset.label}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[10px] font-bold text-[#8C6D56]">
                    <span className="rounded bg-[#FDEBD2] px-1.5 py-0.5 text-[#9A5B25]">
                      z:{bone.zIndex}
                    </span>
                    <span className="truncate">挂点 → {bone.parent}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
