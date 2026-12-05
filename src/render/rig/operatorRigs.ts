import { BLUEBERRY_V2_CLIPS, MACARON_V2_CLIPS, MINT_V2_CLIPS, PUDDING_V2_CLIPS, SOUFFLE_V2_CLIPS } from './chibiV2Motion';
import blueberryRigJson from './configs/blueberry.rig.json';
import macaronRigJson from './configs/macaron.rig.json';
import mintRigJson from './configs/mint.rig.json';
import puddingRigJson from './configs/pudding.rig.json';
import souffleRigJson from './configs/souffle.rig.json';
import { buildRigDefFromJson, type CharacterRigJsonConfig } from './rigConfigLoader';
import type { RigCharacterDef } from './types';

export const SOUFFLE_RIG_DEF: RigCharacterDef = {
  ...buildRigDefFromJson(souffleRigJson as unknown as CharacterRigJsonConfig),
  battleScale: 0.62,
  projectileMuzzle: [0.21, 0.08],
  clips: SOUFFLE_V2_CLIPS,
};
export const MACARON_RIG_DEF: RigCharacterDef = {
  ...buildRigDefFromJson(macaronRigJson as unknown as CharacterRigJsonConfig),
  clips: MACARON_V2_CLIPS,
};
export const PUDDING_RIG_DEF: RigCharacterDef = {
  ...buildRigDefFromJson(puddingRigJson as unknown as CharacterRigJsonConfig),
  clips: PUDDING_V2_CLIPS,
};
export const BLUEBERRY_RIG_DEF: RigCharacterDef = {
  ...buildRigDefFromJson(blueberryRigJson as unknown as CharacterRigJsonConfig),
  clips: BLUEBERRY_V2_CLIPS,
};
export const MINT_RIG_DEF: RigCharacterDef = {
  ...buildRigDefFromJson(mintRigJson as unknown as CharacterRigJsonConfig),
  battleScale: 0.62,
  projectileMuzzle: [0.45, 0.23],
  clips: MINT_V2_CLIPS,
};
