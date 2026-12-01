import type { VoiceLanguage, VoiceLineSlot } from '../data/types';

const ch2VoModules = import.meta.glob<{ default: string }>(
  [
    './audio/vo/anise/*/*.wav',
    './audio/vo/ginger/*/*.wav',
    './audio/vo/cassia/*/*.wav',
    './audio/vo/cumin/*/*.wav',
    './audio/vo/misha/*/*.wav',
  ],
  { eager: true },
);

export function getCh2VoiceAudioUrls(
  character: 'anise' | 'ginger' | 'cassia' | 'cumin' | 'misha',
  slot: VoiceLineSlot,
): Partial<Record<VoiceLanguage, string>> {
  const zh = ch2VoModules[`./audio/vo/${character}/zh/${slot}.wav`]?.default;
  const ja = ch2VoModules[`./audio/vo/${character}/ja/${slot}.wav`]?.default;
  const result: Partial<Record<VoiceLanguage, string>> = {};
  if (zh) result.zh = zh;
  if (ja) result.ja = ja;
  return result;
}
