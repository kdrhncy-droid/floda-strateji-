import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { ActiveBattle, Nation, Territory, UnitComposition } from '../types/game';
import {
  evaluateTacticalBattleMatchup,
  getDoctrineDisplayTitle,
  getEquipmentDoctrineSpec,
} from './tacticalCombatEngine';
import {
  computeNationEquipmentCombatMultiplier,
  computeNationIndustrialEquipmentProfile,
} from './industrialEquipmentEngine';
import { simulateBattleRounds } from './tick/combat/battleRoundSimulation';

function makeNation(overrides: Partial<Nation> = {}): Nation {
  return {
    id: 'NAT_A',
    name: 'Test Devleti',
    color: '#c89b3c',
    treasury: 5000,
    taxRate: 0.15,
    ideology: 'DEMOCRACY',
    manpower: 100000,
    stability: 80,
    modernizedArmyTier: 1,
    militaryFactoryShare: 50,
    equipmentLight: 4000,
    equipmentHeavy: 2000,
    equipmentDoctrine: 'BALANCED',
    ...overrides,
  } as Nation;
}

function makeTerritory(overrides: Partial<Territory> = {}): Territory {
  return {
    id: 'PROV_1',
    name: 'Anadolu',
    ownerId: 'NAT_DEF',
    coreOwnerId: 'NAT_DEF',
    population: 450000,
    garrison: 20000,
    terrain: 'OVA',
    buildings: { barracks: 1, tradeHub: 1, supplyDepot: 0, factory: 3, university: 1, fortress: 0 },
    ...overrides,
  } as Territory;
}

describe('tacticalCombatEngine & equipment superiority', () => {
  it('applies decisive 0.48x to 1.16x equipment readiness curve while keeping legacy nations neutral', () => {
    const legacyNation = makeNation({
      equipmentLight: undefined,
      equipmentHeavy: undefined,
    });
    const legacy = computeNationEquipmentCombatMultiplier(legacyNation, 20000);
    assert.equal(legacy.combatMultiplier, 1.0);
    assert.equal(legacy.status, 'ADEQUATE');

    const starvedNation = makeNation({
      equipmentLight: 40,
      equipmentHeavy: 5,
    });
    const starved = computeNationEquipmentCombatMultiplier(starvedNation, 50000);
    assert.equal(starved.status, 'CRITICAL');
    assert.ok(starved.combatMultiplier <= 0.56, `Expected <= 0.56, got ${starved.combatMultiplier}`);

    const surplusNation = makeNation({
      equipmentLight: 5000,
      equipmentHeavy: 3000,
    });
    const surplus = computeNationEquipmentCombatMultiplier(surplusNation, 20000);
    assert.equal(surplus.status, 'SURPLUS');
    assert.equal(surplus.combatMultiplier, 1.16);
  });

  it('David vs Goliath: 18K well-equipped combined-arms force decisively defeats 55K poorly equipped mono-infantry horde in mountains', () => {
    const hordeAttacker = makeNation({
      id: 'HORDE',
      name: 'Kalabalık Ordu',
      modernizedArmyTier: 0,
      equipmentLight: 80,
      equipmentHeavy: 10,
      equipmentDoctrine: 'BALANCED',
    });
    const eliteDefender = makeNation({
      id: 'ELITE',
      name: 'Nizami Savunma',
      modernizedArmyTier: 2,
      equipmentLight: 6000,
      equipmentHeavy: 4000,
      equipmentDoctrine: 'ANTI_ARMOR_DEFENSE',
    });

    const attackerUnits: UnitComposition = {
      infantry: 55000,
      armor: 0,
      airDrone: 0,
    };
    const defenderUnits: UnitComposition = {
      infantry: 10000,
      armor: 3200,
      airDrone: 2400,
      commando: 2400,
    };

    const mountainProvince = makeTerritory({
      id: 'MOUNTAIN_PASS',
      ownerId: 'ELITE',
      terrain: 'DAGLIK',
      garrison: 18000,
      buildings: { barracks: 1, tradeHub: 1, supplyDepot: 0, factory: 3, university: 1, fortress: 1 },
      units: { ...defenderUnits },
    });

    const battle: ActiveBattle = {
      id: 'BTL_DAVID_GOLIATH',
      territoryId: mountainProvince.id,
      attackerId: 'HORDE',
      defenderId: 'ELITE',
      attackerTroops: 55000,
      defenderTroops: 18000,
      attackerUnits: { ...attackerUnits },
      defenderUnits: { ...defenderUnits },
      attackerMorale: 100,
      defenderMorale: 100,
      combatWidth: 12000,
      round: 0,
      attackerInitialTroops: 55000,
      defenderInitialTroops: 18000,
    };

    const res = simulateBattleRounds({
      btl: battle,
      target: mountainProvince,
      attackerNation: hordeAttacker,
      defenderNation: eliteDefender,
      isRebelBattle: false,
      isDefEncircled: false,
      attNationalSupply: null,
      defNationalSupply: null,
      roundsToSimulate: 12,
      nextTick: 22,
      gameMode: 'WW2_1934',
    });

    const attLossRatio = (55000 - res.attTroops) / 55000;
    const defLossRatio = (18000 - res.defTroops) / 18000;

    assert.ok(
      res.defPowerFinal > res.attPowerFinal * 1.4,
      `Expected elite defender power (${res.defPowerFinal}) to overwhelm horde (${res.attPowerFinal})`
    );
    assert.ok(
      attLossRatio > defLossRatio * 2.0,
      `Expected horde loss ratio (${attLossRatio.toFixed(2)}) > 2x elite loss ratio (${defLossRatio.toFixed(2)})`
    );
    assert.ok(
      res.defTroops > 0 && (res.attMorale < res.defMorale || res.attTroops <= res.attRoutThreshold),
      `Expected elite defender to hold and break horde morale (attMorale=${res.attMorale}, defMorale=${res.defMorale})`
    );
  });

  it('rewards uncontested armor spearhead on plains and lets anti-armor defense counter it', () => {
    const plains = makeTerritory({ terrain: 'OVA' });
    const spearhead = makeNation({
      id: 'ARM',
      modernizedArmyTier: 2,
      equipmentDoctrine: 'ARMOR_SPEARHEAD',
      equipmentLight: 4000,
      equipmentHeavy: 4000,
    });
    const lightInfDef = makeNation({
      id: 'INF',
      modernizedArmyTier: 0,
      equipmentDoctrine: 'BALANCED',
      equipmentLight: 3000,
      equipmentHeavy: 200,
    });

    const breakthrough = evaluateTacticalBattleMatchup({
      attackerNation: spearhead,
      defenderNation: lightInfDef,
      attackerUnits: { infantry: 8000, armor: 10000, airDrone: 2000 },
      defenderUnits: { infantry: 20000, armor: 0, airDrone: 0 },
      attackerTroops: 20000,
      defenderTroops: 20000,
      territory: plains,
      combatWidth: 25000,
    });

    assert.ok(breakthrough.attackerPowerMult > 1.2, `Got ${breakthrough.attackerPowerMult}`);
    assert.ok(breakthrough.attackerDamageTakenMult < 0.9, `Got ${breakthrough.attackerDamageTakenMult}`);
    const armorFactor = breakthrough.factors.find((f) => f.id === 'ARMOR_VS_PIERCING');
    assert.equal(armorFactor?.advantageSide, 'ATTACKER');

    const antiArmorDef = makeNation({
      id: 'AT',
      modernizedArmyTier: 2,
      equipmentDoctrine: 'ANTI_ARMOR_DEFENSE',
      equipmentLight: 5000,
      equipmentHeavy: 4000,
    });
    const countered = evaluateTacticalBattleMatchup({
      attackerNation: spearhead,
      defenderNation: antiArmorDef,
      attackerUnits: { infantry: 12000, armor: 6000, airDrone: 2000 },
      defenderUnits: { infantry: 6000, commando: 5000, pikeGuard: 3000, armor: 3000, airDrone: 0, airDefenseUnit: 3000 },
      attackerTroops: 20000,
      defenderTroops: 20000,
      territory: makeTerritory({ terrain: 'DAGLIK' }),
      combatWidth: 12000,
    });

    const counterFactor = countered.factors.find((f) => f.id === 'ARMOR_VS_PIERCING');
    assert.equal(counterFactor?.advantageSide, 'DEFENDER');
    assert.ok(
      countered.defenderPowerMult > countered.attackerPowerMult,
      `Expected anti-armor defender (${countered.defenderPowerMult}) > armored attacker (${countered.attackerPowerMult})`
    );
  });

  it('handles air dominance vs air defense shield and flags combat-width overstacking', () => {
    const airAtt = makeNation({
      id: 'AIR',
      modernizedArmyTier: 2,
      equipmentDoctrine: 'AIR_ARTILLERY_DOMINANCE',
      equipmentLight: 5000,
      equipmentHeavy: 5000,
    });
    const noAaDef = makeNation({
      id: 'NOAA',
      modernizedArmyTier: 1,
      equipmentDoctrine: 'BALANCED',
      equipmentLight: 5000,
      equipmentHeavy: 5000,
    });

    const airDom = evaluateTacticalBattleMatchup({
      attackerNation: airAtt,
      defenderNation: noAaDef,
      attackerUnits: { infantry: 10000, armor: 3000, airDrone: 7000 },
      defenderUnits: { infantry: 20000, armor: 0, airDrone: 0 },
      attackerTroops: 20000,
      defenderTroops: 20000,
      territory: makeTerritory({ terrain: 'OVA' }),
      combatWidth: 25000,
    });
    assert.ok(airDom.extraDefenderMoraleShock > 0);
    assert.equal(
      airDom.factors.find((f) => f.id === 'AIR_VS_AA')?.advantageSide,
      'ATTACKER'
    );

    const aaDef = makeNation({
      id: 'AA',
      modernizedArmyTier: 2,
      equipmentDoctrine: 'ANTI_ARMOR_DEFENSE',
      equipmentLight: 5000,
      equipmentHeavy: 5000,
    });
    const aaShield = evaluateTacticalBattleMatchup({
      attackerNation: airAtt,
      defenderNation: aaDef,
      attackerUnits: { infantry: 50000, armor: 5000, airDrone: 5000 },
      defenderUnits: { infantry: 8000, armor: 2000, airDrone: 0, airDefenseUnit: 8000 },
      attackerTroops: 60000,
      defenderTroops: 18000,
      territory: makeTerritory({ terrain: 'DAGLIK' }),
      combatWidth: 12000,
    });
    assert.equal(
      aaShield.factors.find((f) => f.id === 'AIR_VS_AA')?.advantageSide,
      'DEFENDER'
    );
    const widthFactor = aaShield.factors.find((f) => f.id === 'COMBAT_WIDTH');
    assert.equal(widthFactor?.advantageSide, 'DEFENDER');
    assert.ok((widthFactor?.impactPct ?? 0) >= 15);
  });

  it('shifts industrial light/heavy production according to selected equipment doctrine and renders era-appropriate titles', () => {
    const owned = [
      makeTerritory({ id: 'P1', ownerId: 'NAT_A', buildings: { factory: 6, barracks: 2, tradeHub: 1, supplyDepot: 0, university: 1, fortress: 0 } }),
      makeTerritory({ id: 'P2', ownerId: 'NAT_A', buildings: { factory: 4, barracks: 1, tradeHub: 1, supplyDepot: 0, university: 1, fortress: 0 } }),
    ];

    const balanced = computeNationIndustrialEquipmentProfile({
      nation: makeNation({ equipmentDoctrine: 'BALANCED' }),
      territories: owned,
      wars: [],
      gameMode: 'WW2_1934',
    });
    const armorSpearhead = computeNationIndustrialEquipmentProfile({
      nation: makeNation({ equipmentDoctrine: 'ARMOR_SPEARHEAD' }),
      territories: owned,
      wars: [],
      gameMode: 'WW2_1934',
    });
    const infantryFire = computeNationIndustrialEquipmentProfile({
      nation: makeNation({ equipmentDoctrine: 'INFANTRY_FIREPOWER' }),
      territories: owned,
      wars: [],
      gameMode: 'WW2_1934',
    });

    assert.ok(
      armorSpearhead.dailyHeavyProduction > balanced.dailyHeavyProduction * 1.2,
      `Expected +25% heavy prod: ${armorSpearhead.dailyHeavyProduction} vs ${balanced.dailyHeavyProduction}`
    );
    assert.ok(
      infantryFire.dailyLightProduction > balanced.dailyLightProduction * 1.2,
      `Expected +25% light prod: ${infantryFire.dailyLightProduction} vs ${balanced.dailyLightProduction}`
    );

    const spec = getEquipmentDoctrineSpec('ARMOR_SPEARHEAD');
    assert.equal(getDoctrineDisplayTitle(spec, 'EMPIRES_1440'), 'Ağır Süvari & Zırhlı Hücum');
    assert.equal(getDoctrineDisplayTitle(spec, 'WW2_1934'), 'Zırhlı Mızrak Başı');
  });
});
