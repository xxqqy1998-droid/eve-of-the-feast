import blueberryRigJson from './configs/blueberry.rig.json';
import macaronRigJson from './configs/macaron.rig.json';
import mintRigJson from './configs/mint.rig.json';
import puddingRigJson from './configs/pudding.rig.json';
import souffleRigJson from './configs/souffle.rig.json';
import { buildRigDefFromJson, type CharacterRigJsonConfig } from './rigConfigLoader';
import type { RigCharacterDef } from './types';

export const SOUFFLE_RIG_DEF: RigCharacterDef = buildRigDefFromJson(
  souffleRigJson as unknown as CharacterRigJsonConfig,
);
export const MACARON_RIG_DEF: RigCharacterDef = buildRigDefFromJson(
  macaronRigJson as unknown as CharacterRigJsonConfig,
);
export const PUDDING_RIG_DEF: RigCharacterDef = buildRigDefFromJson(
  puddingRigJson as unknown as CharacterRigJsonConfig,
);
export const BLUEBERRY_RIG_DEF: RigCharacterDef = buildRigDefFromJson(
  blueberryRigJson as unknown as CharacterRigJsonConfig,
);
export const MINT_RIG_DEF: RigCharacterDef = buildRigDefFromJson(
  mintRigJson as unknown as CharacterRigJsonConfig,
);
