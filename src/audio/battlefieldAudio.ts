import type { BattleEvent, EnemyInstance } from '../core/types';
import type { TheaterLineDef, VoiceLanguage, VoiceLineDef } from '../data/types';
import voiceLines from '../assets/audio/battlefield/voiceLines.json';
import type { SoundManager } from './SoundManager';

type LocalizedClips = Partial<Record<VoiceLanguage, readonly string[]>>;

const voiceUrls = import.meta.glob<string>('../assets/audio/battlefield/voices/**/*.ogg', {
  eager: true, query: '?url&no-inline', import: 'default',
});
const sfxUrls = import.meta.glob<string>('../assets/audio/battlefield/sfx/*.ogg', {
  eager: true, query: '?url&no-inline', import: 'default',
});

function resolveVoice(clips: LocalizedClips | undefined): VoiceLineDef | undefined {
  if (!clips) return;
  return {
    text: clips.zh?.[1] ?? '',
    textJa: clips.ja?.[1],
    audioUrls: {
      zh: clips.zh && voiceUrls[`../assets/audio/${clips.zh[0]}`],
      ja: clips.ja && voiceUrls[`../assets/audio/${clips.ja[0]}`],
    },
  };
}

export function getTheaterLineVoice(line: Pick<TheaterLineDef, 'id' | 'text'>): VoiceLineDef | undefined {
  const clips = (voiceLines.story as Record<string, LocalizedClips>)[line.id];
  // An older recording must never speak over a rewritten line with the same ID.
  return clips?.zh?.[1] === line.text ? resolveVoice(clips) : undefined;
}

export function getEnemyVoice(enemyId: string, cue: string): VoiceLineDef | undefined {
  return resolveVoice((voiceLines.battle as Record<string, LocalizedClips>)[`${enemyId}:${cue}`]);
}

type EnemyCue = Extract<BattleEvent, { type: 'enemy_cue' }>['cue'] | 'release' | 'impact' | 'dodge' | 'defeat';

const ENEMY_SOUNDS: Record<string, Partial<Record<EnemyCue, string>>> = {
  'enemy-can-biscuit': { windup: 'biscuit_lid_rattle', shield_break: 'biscuit_shield_break' },
  'enemy-can-hotpot': { windup: 'hotpot_steam', release: 'hotpot_fire', impact: 'hotpot_oil_hit' },
  'enemy-can-sardine': { release: 'sardine_scrape' },
  'enemy-can-surstromming': { windup: 'herring_shell_hiss', impact: 'herring_corrosion' },
  'enemy-caster': { windup: 'caster_charge', release: 'caster_cast' },
  'enemy-knight': { release: 'knight_swing' },
  'enemy-marshmallow-puff': { push: 'marshmallow_push' },
  'enemy-drone': { spawn: 'drone_hover', release: 'drone_pellet' },
  'enemy-boss': { release: 'blackforest_cast' },
  'enemy-truffle-assassin': { reveal: 'truffle_reveal', release: 'truffle_cut' },
  'enemy-colossus-mille': { shield_break: 'mille_shield_break' },
  'enemy-meringue-phantom': { release: 'meringue_gust' },
  'enemy-frost-royal': { release: 'frost_flight', shield_break: 'frost_royal_shield_break' },
  'enemy-toffee-golem': { impact: 'toffee_stomp' },
  'enemy-boss-ringpull': {
    windup: 'ringpull_windup', release: 'ringpull_throw', impact: 'ringpull_hit', dodge: 'ringpull_dodge', defeat: 'ringpull_smoke',
  },
  'enemy-boss-canele': {
    spawn: 'canele_shield_on', windup: 'canele_windup', release: 'canele_release',
    impact: 'canele_frost_hit', shield_break: 'canele_shield_break',
  },
};

const SOFT_ENEMIES = new Set(['enemy-drone', 'enemy-marshmallow-puff', 'enemy-meringue-phantom']);
const HARD_ENEMIES = new Set(['enemy-knight', 'enemy-colossus-mille', 'enemy-frost-royal', 'enemy-wafer-taunt',
  'enemy-boss-ringpull', 'enemy-boss-canele']);

function playSfx(manager: SoundManager, id: string | undefined, group?: string): boolean {
  if (!id) return false;
  const url = sfxUrls[`../assets/audio/battlefield/sfx/${id}.ogg`];
  return url ? manager.playBattlefieldSfx(url, group ?? id) : false;
}

function playBodySound(manager: SoundManager, enemyId: string, cue: 'hit' | 'defeat'): boolean {
  const material = SOFT_ENEMIES.has(enemyId) ? 'soft'
    : HARD_ENEMIES.has(enemyId) || enemyId.startsWith('enemy-can-') ? 'tin' : 'cookie';
  const variant = 1 + Math.floor(Math.random() * 3);
  return playSfx(manager, `${material}_${cue}_0${variant}`, `enemy-${cue}`);
}

function playVoice(manager: SoundManager, id: string, cue: string, priority = false): void {
  const line = getEnemyVoice(id, cue);
  if (line) manager.playEnemyVoice(id, line, priority);
}

export function playBattlefieldAudio(manager: SoundManager, events: readonly BattleEvent[], enemies: readonly EnemyInstance[]): void {
  if (events.length === 0) return;
  const enemyByInstance = new Map(enemies.map((enemy) => [enemy.instanceId, enemy.def.id]));
  for (const event of events) {
    if (event.type === 'enemy_die' && event.enemyId && event.enemyDefId) {
      enemyByInstance.set(event.enemyId, event.enemyDefId);
    }
  }

  for (const event of events) {
    const targetEnemy = 'targetId' in event && event.targetId ? enemyByInstance.get(event.targetId) : undefined;
    if (event.type === 'enemy_cue') {
      playSfx(manager, ENEMY_SOUNDS[event.enemyDefId]?.[event.cue]);
      if (event.cue === 'spawn') playVoice(manager, event.enemyDefId, 'intro', true);
      if (event.cue === 'shield_break') playVoice(manager, event.enemyDefId, 'shield_break');
    } else if (event.type === 'enemy_attack_release') {
      playSfx(manager, ENEMY_SOUNDS[event.enemyDefId]?.release);
      playVoice(manager, event.enemyDefId, 'attack');
    } else if (event.type === 'hit') {
      const impact = event.sourceEnemyDefId && ENEMY_SOUNDS[event.sourceEnemyDefId]?.impact;
      const usedSpecial = playSfx(manager, impact) || (targetEnemy && event.damageType !== 'heal' &&
        (targetEnemy === 'enemy-wafer-taunt' ? playSfx(manager, 'wafer_shield_knock', 'enemy-hit')
          : playBodySound(manager, targetEnemy, 'hit')));
      if (!usedSpecial) manager.playHit(event.damageType);
    } else if (event.type === 'enemy_die' && event.enemyDefId) {
      if (!playSfx(manager, ENEMY_SOUNDS[event.enemyDefId]?.defeat)) playBodySound(manager, event.enemyDefId, 'defeat');
      playVoice(manager, event.enemyDefId, 'defeated', event.enemyDefId.startsWith('enemy-boss-'));
    } else if (event.type === 'dodge' && targetEnemy && event.damageType === 'physical') {
      playSfx(manager, ENEMY_SOUNDS[targetEnemy]?.dodge);
      playVoice(manager, targetEnemy, 'dodge');
    } else if (event.type === 'device_trigger') {
      const sfx = event.deviceType === 'gramophone' ? (event.action === 'fire' ? 'gramophone_wave' : 'gramophone_capture')
        : event.deviceType === 'candy_bomb' ? 'candy_bomb_burst'
          : event.deviceType === 'supply_station' ? 'supply_station_heal' : undefined;
      playSfx(manager, sfx);
    }
  }
}
