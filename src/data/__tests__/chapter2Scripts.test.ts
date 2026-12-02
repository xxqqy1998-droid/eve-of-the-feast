import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { assetLifecycleManager } from '../../assets/AssetLifecycleManager';
import { acquireOperatorPortrait, hasPortraitLoader } from '../../assets/characterAssets';
import { acquireTheaterBackdrop } from '../../assets/uiAssets';
import { SoundManager } from '../../audio/SoundManager';
import { registerDefaultBgmPack } from '../../audio/defaultBgmPack';
import { resolveEffectiveLineBgmTrack } from '../../audio/stageBgm';
import { TheaterDialogPlayer } from '../../ui/TheaterDialogPlayer';
import { CHAPTER2_SCRIPTS } from '../chapter2Scripts';
import { CHAPTER2_STAGES } from '../chapter2Stages';
import { ENEMY_MAP } from '../enemies';
import { OPERATOR_MAP } from '../operators';
import { THEATER_SCRIPT_MAP } from '../theaterScripts';

const FORBIDDEN_DIALOGUE = /塔防|费用|DP|部署|血条|关卡|CD|机制|高台|法伤|物防|奶量|群奶|卡池|技力/;
const ALLOWED_NPC_SPEAKERS = new Set(['npc-elder-huajiao', 'npc-fridge-zero']);

describe('Chapter 2 theater scripts manifest & integration', () => {
  it('binds all 20 before/after scripts cleanly to stage-2-1 through stage-2-10 without meta jargon', () => {
    expect(CHAPTER2_SCRIPTS).toHaveLength(20);
    expect(CHAPTER2_STAGES).toHaveLength(10);

    for (const stage of CHAPTER2_STAGES) {
      for (const [timing, scriptId] of [
        ['before', stage.beforeScriptId],
        ['after', stage.afterScriptId],
      ] as const) {
        expect(scriptId).toBeDefined();
        const script = THEATER_SCRIPT_MAP[scriptId!];
        expect(script).toMatchObject({
          chapter: 2,
          stageId: stage.id,
          timing,
        });
        expect(script.backdrop).toBeTruthy();
        expect(script.summary).not.toMatch(FORBIDDEN_DIALOGUE);
        expect(script.lines.length).toBeGreaterThanOrEqual(4);

        const seenLineIds = new Set<string>();
        for (const line of script.lines) {
          expect(seenLineIds.has(line.id)).toBe(false);
          seenLineIds.add(line.id);
          expect(line.text.trim().length).toBeGreaterThan(0);
          expect(line.text).not.toMatch(FORBIDDEN_DIALOGUE);
          expect(line.speakerId).toBeTruthy();

          const isKnownSpeaker =
            Object.hasOwn(OPERATOR_MAP, line.speakerId!) ||
            Object.hasOwn(ENEMY_MAP, line.speakerId!) ||
            ALLOWED_NPC_SPEAKERS.has(line.speakerId!);
          expect(isKnownSpeaker).toBe(true);
          if (line.portraitId) expect(hasPortraitLoader(line.portraitId)).toBe(true);

          if (line.speakerId === 'npc-elder-huajiao') {
            expect(line.portraitId).toBe('huajiao');
          }
        }
      }
    }
  });

  it('loads all referenced backgrounds, event illustrations and the current chapter operator art', async () => {
    const scope = assetLifecycleManager.createScope('test:chapter2-theater-art');
    try {
      const backdropIds = new Set(CHAPTER2_SCRIPTS.flatMap((script) => [
        script.backdrop,
        ...script.lines.map((line) => line.cgBackdropId),
      ]).filter((id): id is string => Boolean(id)));
      for (const id of backdropIds) expect(await acquireTheaterBackdrop(scope, id)).toMatch(/\.webp(?:\?|$)/);

      for (const name of ['anise', 'ginger', 'cassia', 'cumin', 'misha'] as const) {
        const { visual } = OPERATOR_MAP[`op-${name}`];
        const url = await acquireOperatorPortrait(scope, visual.portraitId!);
        expect(url).toContain(`/characters/${name}/portrait.webp`);
        for (const expression of ['normal', 'happy', 'focus', 'surprised'] as const) {
          const expressionUrl = await acquireOperatorPortrait(scope, visual.expressionPortraitIds![expression]!);
          expect(expressionUrl).toContain(`/characters/${name}/expr_${expression}.webp`);
        }
      }
      expect(await acquireOperatorPortrait(scope, 'huajiao')).toContain('/characters/huajiao/portrait.webp');
      expect(await acquireOperatorPortrait(scope, 'enemy-can-hotpot')).toContain('/enemies/codex/enemy-can-hotpot.webp');
    } finally {
      scope.dispose();
    }
  });

  it('registers Elder Huajiao portrait and all Chapter 2 climax BGM/CG cues', () => {
    expect(hasPortraitLoader('huajiao')).toBe(true);
    expect(hasPortraitLoader('anise')).toBe(true);
    expect(hasPortraitLoader('ginger')).toBe(true);
    expect(hasPortraitLoader('cassia')).toBe(true);
    expect(hasPortraitLoader('cumin')).toBe(true);
    expect(hasPortraitLoader('misha')).toBe(true);

    const manager = new SoundManager();
    registerDefaultBgmPack(manager);

    const cuedTracks = new Set<string>();
    const cuedCgs = new Set<string>();
    for (const script of CHAPTER2_SCRIPTS) {
      if (script.bgmTrack) cuedTracks.add(script.bgmTrack);
      for (const line of script.lines) {
        if (line.bgmTrack) cuedTracks.add(line.bgmTrack);
        if (line.cgBackdropId) cuedCgs.add(line.cgBackdropId);
      }
    }

    expect(Array.from(cuedTracks).sort()).toEqual([
      'bgm_boss_ringpull',
      'bgm_boss_salami',
      'bgm_ch2_spice_fest',
      'bgm_theater_tension',
    ]);
    for (const track of cuedTracks) {
      expect(manager.resolveBgmUrl('theater', track)).toBeTruthy();
    }

    expect(Array.from(cuedCgs).sort()).toEqual([
      'cg_ch2_ancient_resonance',
      'cg_ch2_anise_midnight',
      'cg_ch2_ginger_cooldown',
      'cg_ch2_salami_autoclave',
    ]);

    const script25Before = THEATER_SCRIPT_MAP['ch2-2-5-before'];
    expect(resolveEffectiveLineBgmTrack(script25Before, script25Before.lines, 0)).toBeNull();
    expect(resolveEffectiveLineBgmTrack(script25Before, script25Before.lines, 4)).toBe(
      'bgm_boss_ringpull',
    );

    const script28After = THEATER_SCRIPT_MAP['ch2-2-8-after'];
    expect(resolveEffectiveLineBgmTrack(script28After, script28After.lines, 0)).toBeNull();
    expect(resolveEffectiveLineBgmTrack(script28After, script28After.lines, 1)).toBe(
      'bgm_theater_tension',
    );
  });

  it('renders Chapter 2 scripts with enemy SVG fallbacks and Huajiao NPC portraits cleanly', () => {
    const noop = () => undefined;
    for (const scriptId of ['ch2-2-3-after', 'ch2-2-8-after', 'ch2-2-10-before']) {
      const script = THEATER_SCRIPT_MAP[scriptId];
      const html = renderToStaticMarkup(
        createElement(TheaterDialogPlayer, {
          isOpen: true,
          script,
          onClose: noop,
        }),
      );
      expect(html).toContain(script.title);
      expect(html).toContain(script.lines[0].speakerName);
    }
  });
});
