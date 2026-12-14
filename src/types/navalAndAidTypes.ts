export type CoreUnitType = 'infantry' | 'armor' | 'airDrone';

export type SpecializedUnitType =
  | 'pikeGuard'
  | 'skirmisher'
  | 'lightCavalry'
  | 'heavyCavalry'
  | 'siegeEngine'
  | 'fieldMedic'
  | 'commando'
  | 'airDefenseUnit';

export type UnitType = CoreUnitType | SpecializedUnitType;

export interface UnitComposition {
  infantry: number;
  armor: number;
  airDrone: number;
  pikeGuard?: number;
  skirmisher?: number;
  lightCavalry?: number;
  heavyCavalry?: number;
  siegeEngine?: number;
  fieldMedic?: number;
  commando?: number;
  airDefenseUnit?: number;
}

export interface NavalBlockadeDisasterAlert {
  id: string;
  territoryId: string;
  territoryName: string;
  enemyNationId: string;
  enemyNationName: string;
  enemyFlagCode: string;
  enemyFleetName: string;
  troopsLost: number;
  initialTroops: number;
  survivingTroops: number;
  lossPct: number;
  createdAtMs: number;
}

export interface BlockadeDamageNotice {
  id: string;
  message: string;
  createdAtMs: number;
}

export interface PendingMilitaryAidOffer {
  id: string;
  senderNationId: string;
  senderNationName: string;
  senderFlagCode: string;
  senderColor: string;
  recipientNationId: string;
  sourceTerritoryId: string;
  armyStackId?: string | null;
  destinationTerritoryId: string;
  destinationTerritoryName: string;
  troops: number;
  units: UnitComposition;
  techMultiplierOverride?: number;
  modernizedTierOverride?: number;
  donorCurrentSupplyPct: number;
  projectedPlayerSupplyPct: number;
  playerCurrentSupplyPct: number;
  createdTick: number;
  createdAtMs: number;
}
