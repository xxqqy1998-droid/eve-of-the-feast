import { CROISSANT_RIG_DEF } from './croissantRigData';
import { CROISSANT_V2_RIG_DEF } from './croissantV2RigData';
import { DELIVERED_RIG_DEFS } from './deliveredRigData';
import {
  BLUEBERRY_RIG_DEF,
  MACARON_RIG_DEF,
  MINT_RIG_DEF,
  PUDDING_RIG_DEF,
  SOUFFLE_RIG_DEF,
} from './operatorRigs';
import type { RigCharacterDef } from './types';

export const RIG_DEF_REGISTRY: Record<string, RigCharacterDef> = {
  croissant: CROISSANT_RIG_DEF,
  croissant_v2: CROISSANT_V2_RIG_DEF,
  souffle: SOUFFLE_RIG_DEF,
  macaron: MACARON_RIG_DEF,
  pudding: PUDDING_RIG_DEF,
  blueberry: BLUEBERRY_RIG_DEF,
  mint: MINT_RIG_DEF,
  ...DELIVERED_RIG_DEFS,
};

const BUILTIN_RIG_IDS = new Set(Object.keys(RIG_DEF_REGISTRY));

export function registerRuntimeRigDef(rigId: string, rigDef: RigCharacterDef): void {
  if (!rigId || BUILTIN_RIG_IDS.has(rigId)) return;
  RIG_DEF_REGISTRY[rigId] = rigDef;
}

export function clearRuntimeRigDefs(): void {
  for (const key of Object.keys(RIG_DEF_REGISTRY)) {
    if (!BUILTIN_RIG_IDS.has(key)) {
      delete RIG_DEF_REGISTRY[key];
    }
  }
}

/**
 * Resolves the skeletal rig definition for a given rigId,
 * falling back to CROISSANT_RIG_DEF when omitted or unknown.
 */
export function getRigDef(rigId?: string): RigCharacterDef {
  if (rigId && RIG_DEF_REGISTRY[rigId]) {
    return RIG_DEF_REGISTRY[rigId];
  }
  return CROISSANT_RIG_DEF;
}

export function getRegisteredRigIds(): string[] {
  return Object.keys(RIG_DEF_REGISTRY);
}
