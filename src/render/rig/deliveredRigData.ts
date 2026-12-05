import { CHIBI_V2_MOTION } from './chibiV2Motion';
import { DELIVERED_COMBAT_MOTIONS } from './deliveredCombatMotions';
import aniseConfig from './configs/anise.rig.json';
import basicCasterConfig from './configs/basic-caster.rig.json';
import basicDefenderConfig from './configs/basic-defender.rig.json';
import basicGuardConfig from './configs/basic-guard.rig.json';
import basicMedicConfig from './configs/basic-medic.rig.json';
import basicSniperConfig from './configs/basic-sniper.rig.json';
import basicSpecialistConfig from './configs/basic-specialist.rig.json';
import basicSupporterConfig from './configs/basic-supporter.rig.json';
import basicVanguardConfig from './configs/basic-vanguard.rig.json';
import cassiaConfig from './configs/cassia.rig.json';
import cuminConfig from './configs/cumin.rig.json';
import gingerConfig from './configs/ginger.rig.json';
import merlotConfig from './configs/merlot.rig.json';
import mishaConfig from './configs/misha.rig.json';
import seraConfig from './configs/sera.rig.json';
import { buildRigDefFromJson, type CharacterRigJsonConfig } from './rigConfigLoader';
import type { RigCharacterDef } from './types';

const cayenneBase = buildRigDefFromJson({
  id: 'rig-cayenne',
  name: '绯椒·炙刃',
  codename: 'CAYENNE',
  bones: [
    {name: 'root', label: '根节点', parent: null, restX: 0, restY: 0, restRotation: 0, zIndex: 0},
    {name: 'pelvis', label: '骨盆', parent: 'root', restX: 0, restY: -33.6449, restRotation: 0, zIndex: 5},
    {name: 'head', label: '头部与发饰', parent: 'torso', restX: 2.9159, restY: -33.757, restRotation: 0, zIndex: 80,
      partId: 'head', anchorX: 0.48663, anchorY: 0.94606, width: 62.9159, height: 54.0561},
    {name: 'hairBack', label: '波浪后发', parent: 'head', restX: -0.6729, restY: -9.757, restRotation: 0, zIndex: 10,
      partId: 'hairBack', anchorX: 0.52252, anchorY: 0.42878, width: 87.1402, height: 76.3738},
    {name: 'torso', label: '裙装躯干', parent: 'pelvis', restX: 0.0, restY: -1.4579, restRotation: 0, zIndex: 50,
      partId: 'torso', anchorX: 0.48711, anchorY: 0.8843, width: 39.1402, height: 40.7103},
    {name: 'armFront', label: '主手袖臂', parent: 'torso', restX: -11.4393, restY: -26.4673, restRotation: 0, zIndex: 65,
      partId: 'armFront', anchorX: 0.82, anchorY: 0.19, width: 23.5514, height: 40.1495},
    {name: 'forearmFront', label: '持刀侧前臂与握手', parent: 'armFront', restX: -5.4953, restY: 1.6822, restRotation: 26, zIndex: 70,
      partId: 'forearmFront', anchorX: 0.62, anchorY: 0.57, width: 20.2991, height: 17.6075},
    {name: 'pocketArm', label: '叉腰侧袖臂', parent: 'torso', restX: 16.486, restY: -24.0, restRotation: 0, zIndex: 64,
      partId: 'pocketArm', anchorX: 0.37, anchorY: 0.14, width: 23.215, height: 36.0},
    {name: 'weapon', label: '主手道具', parent: 'forearmFront', restX: -8.3226, restY: 0.088, restRotation: -96, zIndex: 68,
      partId: 'weapon', anchorX: 0.70563, anchorY: 0.71831, width: 29.6442, height: 60.3528},
    {name: 'dragonTail', label: '龙尾', parent: 'torso', restX: 14.3551, restY: -0.1121, restRotation: 0, zIndex: 12,
      partId: 'dragonTail', anchorX: 0.23009, anchorY: 0.13455, width: 25.3458, height: 30.8411},
    {name: 'legFront', label: '前腿', parent: 'torso', restX: -7.7383, restY: 1.2336, restRotation: 0, zIndex: 30,
      partId: 'legFront', anchorX: 0.56548, anchorY: 0.1547, width: 18.8411, height: 40.5981},
    {name: 'legBack', label: '后腿', parent: 'torso', restX: 7.9626, restY: 1.2336, restRotation: 0, zIndex: 20,
      partId: 'legBack', anchorX: 0.46541, anchorY: 0.15235, width: 17.8318, height: 40.486},
  ],
  defaultVariant: {
    id: 'standard', label: '标准动作', description: '平举待机，快速扫斩。',
    params: { tempoMultiplier: 1, bounceAmplitude: 1, swingAmplitude: 1 },
  },
});

const cayenneMotion = DELIVERED_COMBAT_MOTIONS.cayenne!;
const CAYENNE_V2_RIG_DEF: RigCharacterDef = {
  ...cayenneBase,
  ...cayenneMotion,
  battleScale: 0.62,
  clips: { ...CHIBI_V2_MOTION, ...cayenneMotion.clips },
};

function buildChibiV2DeliveredRig(
  id: string,
  config: CharacterRigJsonConfig,
): RigCharacterDef {
  const base = buildRigDefFromJson(config);
  const motion = DELIVERED_COMBAT_MOTIONS[id]!;
  return {
    ...base,
    ...motion,
    clips: { ...CHIBI_V2_MOTION, ...motion.clips },
  };
}

export const DELIVERED_RIG_DEFS = {
  'basic-vanguard': buildChibiV2DeliveredRig('basic-vanguard', basicVanguardConfig as unknown as CharacterRigJsonConfig),
  'basic-guard': buildChibiV2DeliveredRig('basic-guard', basicGuardConfig as unknown as CharacterRigJsonConfig),
  'basic-defender': buildChibiV2DeliveredRig('basic-defender', basicDefenderConfig as unknown as CharacterRigJsonConfig),
  'basic-sniper': buildChibiV2DeliveredRig('basic-sniper', basicSniperConfig as unknown as CharacterRigJsonConfig),
  'basic-caster': buildChibiV2DeliveredRig('basic-caster', basicCasterConfig as unknown as CharacterRigJsonConfig),
  'basic-medic': buildChibiV2DeliveredRig('basic-medic', basicMedicConfig as unknown as CharacterRigJsonConfig),
  'basic-supporter': buildChibiV2DeliveredRig('basic-supporter', basicSupporterConfig as unknown as CharacterRigJsonConfig),
  'basic-specialist': buildChibiV2DeliveredRig('basic-specialist', basicSpecialistConfig as CharacterRigJsonConfig),
  sera: buildChibiV2DeliveredRig('sera', seraConfig as CharacterRigJsonConfig),
  cayenne: CAYENNE_V2_RIG_DEF,
  merlot: buildChibiV2DeliveredRig('merlot', merlotConfig as CharacterRigJsonConfig),
  anise: buildChibiV2DeliveredRig('anise', aniseConfig as CharacterRigJsonConfig),
  ginger: buildChibiV2DeliveredRig('ginger', gingerConfig as CharacterRigJsonConfig),
  cassia: buildChibiV2DeliveredRig('cassia', cassiaConfig as CharacterRigJsonConfig),
  cumin: buildChibiV2DeliveredRig('cumin', cuminConfig as CharacterRigJsonConfig),
  misha: buildChibiV2DeliveredRig('misha', mishaConfig as unknown as CharacterRigJsonConfig),
};
