import { loadCharacterRigBundle, type RigAssetImporter } from './rigCutoutLoader';
import type { ExpressionMood } from './types';

const cutouts = import.meta.glob<{ default: string }>([
  '../../assets/characters/basic-*_rig/*.png',
  '../../assets/characters/sera_rig/*.png',
  '../../assets/characters/cayenne_rig/*.png',
  '../../assets/characters/merlot_rig/*.png',
]);

const PARTS = ['head', 'hairBack', 'hat', 'torso', 'armFront', 'armBack', 'legFront', 'legBack', 'weapon', 'shield'];
const CAYENNE_PARTS = [
  'head', 'hairBack', 'hat', 'torso', 'sabreSleeve', 'sabreForearm', 'pocketSleeve',
  'legFront', 'legBack', 'weapon',
];
const CAYENNE_PART_LABELS = {
  sabreSleeve: '持刀侧上臂',
  sabreForearm: '持刀侧前臂与握手',
  pocketSleeve: '插兜侧手臂',
};
const EXPRESSIONS = ['happy', 'focus', 'hurt', 'blink'] as const satisfies readonly ExpressionMood[];

export function loadDeliveredRigBundle(rigId: string) {
  const getPart = (fileName: string): RigAssetImporter => {
    const importer = cutouts[`../../assets/characters/${rigId}_rig/${fileName}.png`];
    if (!importer) throw new Error(`Missing rig part: ${rigId}/${fileName}.png`);
    return importer;
  };
  const isCayenne = rigId === 'cayenne';
  const parts = isCayenne ? CAYENNE_PARTS : PARTS;
  return loadCharacterRigBundle(
    rigId,
    Object.fromEntries(parts.map((part) => [part, getPart(part)])),
    Object.fromEntries(EXPRESSIONS.map((mood) => [mood, getPart('head_' + mood)])),
    isCayenne ? CAYENNE_PART_LABELS : undefined,
  );
}
