import { CROISSANT_RIG_DEF } from './croissantRigData';
import type { RigCharacterDef } from './types';

export const RIG_DEF_REGISTRY: Record<string, RigCharacterDef> = {
  croissant: CROISSANT_RIG_DEF,
};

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
