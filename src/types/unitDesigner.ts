import type { UnitType } from './navalAndAidTypes';

export type UnitTemplateCategory = 'infantry' | 'tank' | 'naval';

export type InfantrySlotKey = 'primaryWeapon' | 'supportGear' | 'protection';
export type TankSlotKey = 'chassis' | 'mainCannon' | 'engineOptics';
export type NavalSlotKey = 'hull' | 'armament' | 'propulsion';

export type UnitEquipmentSlotKey =
  | InfantrySlotKey
  | TankSlotKey
  | NavalSlotKey;

export type UnitEraGroup = 'EARLY' | 'INDUSTRIAL' | 'INTERWAR' | 'MODERN';

export interface ResourceBundle {
  gold: number;
  manpower: number;
  /** Silah Teçhizatı (backed by nation.equipmentLight for full legacy compatibility) */
  weapons: number;
  /** Petrol */
  oil: number;
  /** Tank Parçası */
  tankParts: number;
  /** Deniz Parçası */
  navalParts: number;
}

export interface UnitEquipmentStatMods {
  attack?: number;
  defense?: number;
  speed?: number;
  armor?: number;
  piercing?: number;
  hullHp?: number;
  blockadeRadiusDeg?: number;
  siegeBonusPct?: number;
}

export interface UnitEquipmentCostMods {
  gold?: number;
  manpower?: number;
  weapons?: number;
  oil?: number;
  tankParts?: number;
  navalParts?: number;
  buildDays?: number;
  dailyUpkeepGold?: number;
}

export interface UnitEquipmentModuleDef {
  id: string;
  category: UnitTemplateCategory;
  slot: UnitEquipmentSlotKey;
  tier: 0 | 1 | 2 | 3 | 4;
  name: string;
  shortName: string;
  eraNames?: Partial<Record<UnitEraGroup, { name: string; shortName: string }>>;
  description: string;
  /** Optional tech tree ID required to unlock this equipment module */
  requiredTechId?: string;
  /** Baseline era group where this module is considered standard/starting equipment */
  minEraGroup?: UnitEraGroup;
  statMods: UnitEquipmentStatMods;
  costMods: UnitEquipmentCostMods;
}

export interface UnitTemplate {
  id: string;
  category: UnitTemplateCategory;
  /** Trimmed Turkish-safe custom name (max 32 characters) */
  name: string;
  /** Slot key -> equipment module ID */
  slots: Record<string, string>;
  /** Incremented whenever the template is upgraded in-place */
  version: number;
  /** Marks the default/primary recruitable template inside its category */
  isDefault: boolean;
  /** True for era-generated starter templates */
  isBuiltIn?: boolean;
  /** Optional art/portrait identifier for oil-painting visuals */
  iconKey?: string;
  /** Legacy land UnitType mapping so combat & army stacks remain 100% compatible */
  legacyUnitType?: UnitType;
  /** Naval ship class mapping so existing NavalFleet combat stays 100% compatible */
  navalShipClass?: 'heavy' | 'ranged' | 'fast';
  updatedAtTick?: number;
}

export interface UnitTemplateSnapshot {
  templateId: string;
  category: UnitTemplateCategory;
  name: string;
  version: number;
  slots: Record<string, string>;
  attack: number;
  defense: number;
  speed: number;
  armor: number;
  piercing: number;
  hullHp: number;
  blockadeRadiusDeg: number;
  siegeBonusPct: number;
  dailyUpkeepGold: number;
  legacyUnitType?: UnitType;
  navalShipClass?: 'heavy' | 'ranged' | 'fast';
  iconKey?: string;
}

export interface ResolvedUnitTemplateStats {
  category: UnitTemplateCategory;
  eraGroup: UnitEraGroup;
  attack: number;
  defense: number;
  speed: number;
  armor: number;
  piercing: number;
  hullHp: number;
  blockadeRadiusDeg: number;
  siegeBonusPct: number;
  buildDays: number;
  dailyUpkeepGold: number;
  powerScore: number;
  /** Cost per single standard recruitment batch (1,000 troops for land, 1 ship for naval) */
  unitCost: ResourceBundle;
  isFullyUnlocked: boolean;
  lockedModuleIds: string[];
  highestTier: number;
}

export type UnitTemplateEraResolverMode = string;

export interface UnitTemplateRefFields {
  templateId?: string;
  templateVersion?: number;
  templateName?: string;
  templateSnapshot?: UnitTemplateSnapshot;
}

export interface QueuedTemplateFields {
  paidResources?: Partial<ResourceBundle>;
  templateId?: string;
  templateVersion?: number;
  templateSnapshot?: UnitTemplateSnapshot;
}

