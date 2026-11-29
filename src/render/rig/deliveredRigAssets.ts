import { loadCharacterRigBundle, type RigAssetImporter } from './rigCutoutLoader';
import type { ExpressionMood } from './types';

const cutouts = import.meta.glob<{ default: string }>([
  '../../assets/characters/basic-*_rig/*.png',
  '../../assets/characters/sera_rig/*.png',
  '../../assets/characters/cayenne_rig/*.png',
]);

const PARTS = ['head', 'hairBack', 'hat', 'torso', 'armFront', 'armBack', 'legFront', 'legBack', 'weapon', 'shield'];
const EXPRESSIONS = ['happy', 'focus', 'hurt', 'blink'] as const satisfies readonly ExpressionMood[];

export function loadDeliveredRigBundle(rigId: string) {
  const getPart = (fileName: string): RigAssetImporter => {
    const importer = cutouts[`../../assets/characters/${rigId}_rig/${fileName}.png`];
    if (!importer) throw new Error(`Missing rig part: ${rigId}/${fileName}.png`);
    return importer;
  };
  return loadCharacterRigBundle(
    rigId,
    Object.fromEntries(PARTS.map((part) => [part, getPart(part)])),
    Object.fromEntries(EXPRESSIONS.map((mood) => [mood, getPart('head_' + mood)])),
  );
}
