import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeWorld2026 } from './worldBuilder';
import { mkFaz3Nation, mkFaz3Territory } from '../testHelpers/mockWorldFactories';
import {
  canAddBuildingToProvinceSlot,
  computeHospitalAttritionReduction,
  computeNationConstructionCapacity,
  computeNationEnergyProfile,
  computeNationHospitalWarExhaustionFactor,
  computePowerPlantLevelOutput,
  computeProvinceBuildingSlots,
  getBuildingLevelTechRequirement,
} from './energyAndConstructionEngine';
import {
  computeBuildingUpgradeCost,
  upgradeBuildingDomain,
} from './actions/development/buildingUpgradeActions';
import { investSpecialtyProductionDomain } from './actions/development/specialtyProductionActions';
import { investInConstructionOfficeDomain } from './actions/legacyAndInvestmentActions';
import { calculateNationEconomy } from './simulationEngine';
import { computeNationCrimeProfile } from './civilizationLegacyEngine';
import { evaluateAiDomesticGovernanceAndBuild } from './ai/aiDomesticAndEconomy';
import type { Nation, Territory, TerritoryBuildings } from '../types/game';

function mkBuildings(overrides: Partial<TerritoryBuildings> = {}): TerritoryBuildings {
  return {
    factory: 0,
    barracks: 0,
    fortress: 0,
    university: 0,
    tradeHub: 0,
    supplyDepot: 0,
    ...overrides,
  };
}

test('Turkey starts with zero PETROL provinces in STANDARD_2026 and unlocks PETROL_REFINERY only after conquering an oil city', () => {
  const world = initializeWorld2026('STANDARD_2026');
  const turBase = Object.values(world.nations).find((n) => n && n.tag === 'TUR');
  assert.ok(turBase, 'Turkey must exist in STANDARD_2026');
  const turId = turBase!.id;
  const turkeyProvs = Object.values(world.territories).filter(
    (t) => t && t.ownerId === turId
  );
  assert.ok(turkeyProvs.length > 0, 'Turkey must own provinces');
  const turkeyOilProvs = turkeyProvs.filter((t) => t.resource === 'PETROL');
  assert.equal(
    turkeyOilProvs.length,
    0,
    `Turkey should not start with PETROL provinces, found: ${turkeyOilProvs.map((t) => t.id).join(', ')}`
  );

  // Attempting to build PETROL_REFINERY on Turkey's starting cities must not queue anything
  const turNation: Nation = { ...turBase!, treasury: 50_000 };
  const attemptFail = investSpecialtyProductionDomain({
    territories: world.territories,
    nations: { ...world.nations, [turId]: turNation },
    playerNationId: turId,
    territoryIds: [turkeyProvs[0].id],
    specialtyId: 'PETROL_REFINERY',
  });
  assert.equal(
    attemptFail.territories,
    undefined,
    'Building PETROL_REFINERY on a non-PETROL province must be rejected'
  );

  // Conquering an oil province unlocks PETROL_REFINERY there
  const worldOilProv = Object.values(world.territories).find(
    (t) => t && t.resource === 'PETROL' && t.ownerId !== turId
  );
  assert.ok(worldOilProv, 'World should still contain real PETROL provinces elsewhere');
  const conqueredTerrs: Record<string, Territory> = {
    ...world.territories,
    [worldOilProv.id]: {
      ...worldOilProv,
      ownerId: turId,
      isOccupied: false,
      constructionQueue: [],
    },
  };
  const attemptOk = investSpecialtyProductionDomain({
    territories: conqueredTerrs,
    nations: { ...world.nations, [turId]: turNation },
    playerNationId: turId,
    territoryIds: [worldOilProv.id],
    specialtyId: 'PETROL_REFINERY',
  });
  assert.ok(
    attemptOk.territories &&
      (attemptOk.territories[worldOilProv.id].constructionQueue?.length ?? 0) > 0,
    'Conquered PETROL province should allow queueing PETROL_REFINERY'
  );
});

test('National energy system penalizes deficits, rewards fuel provinces, and scales with tech', () => {
  const baseNation = mkFaz3Nation('E1', { unlockedTechs: [] });
  const highTechNation = mkFaz3Nation('E1', {
    unlockedTechs: ['eco_2', 'eco_5', 'eco_9', 'sci_3', 'sci_6', 'sci_9'],
  });

  const plainCity = mkFaz3Territory('P1', {
    ownerId: 'E1',
    resource: 'TAHIL',
    buildings: mkBuildings({ factory: 5, university: 5, mint: 5, powerPlant: 0 }),
  });
  const oilCity = mkFaz3Territory('P2', {
    ownerId: 'E1',
    resource: 'PETROL',
    buildings: mkBuildings({ powerPlant: 1 }),
  });

  // Heavy industry without power plants creates an energy deficit -> lower production & research multipliers
  const deficitProfile = computeNationEnergyProfile(baseNation, [plainCity]);
  assert.equal(deficitProfile.hasDeficit, true);
  assert.ok(deficitProfile.productionMultiplier < 1.0);
  assert.ok(deficitProfile.researchMultiplier < 1.0);

  // Power plant on a PETROL city outputs more than on a TAHIL city, and tech boosts output
  const plainOutBase = computePowerPlantLevelOutput(plainCity, baseNation);
  const oilOutBase = computePowerPlantLevelOutput(oilCity, baseNation);
  const oilOutTech = computePowerPlantLevelOutput(oilCity, highTechNation);
  assert.ok(oilOutBase > plainOutBase, 'PETROL province should boost powerPlant output');
  assert.ok(oilOutTech > oilOutBase, 'Energy technologies should boost powerPlant output');

  // Adding sufficient power plants removes the deficit and restores 1.0 multipliers
  const balancedProfile = computeNationEnergyProfile(highTechNation, [
    plainCity,
    { ...oilCity, buildings: mkBuildings({ powerPlant: 3 }) },
  ]);
  assert.equal(balancedProfile.hasDeficit, false);
  assert.equal(balancedProfile.productionMultiplier, 1.0);
  assert.equal(balancedProfile.researchMultiplier, 1.0);

  // Economy calculation reflects energy deficit in productionIncome
  const econDeficit = calculateNationEconomy(
    baseNation,
    { P1: plainCity },
    { E1: baseNation },
    {},
    []
  );
  const poweredCity = {
    ...plainCity,
    buildings: mkBuildings({ factory: 5, university: 5, mint: 5, powerPlant: 4 }),
  };
  const econPowered = calculateNationEconomy(
    baseNation,
    { P1: poweredCity },
    { E1: baseNation },
    {},
    []
  );
  assert.ok(
    econPowered.productionIncome > econDeficit.productionIncome,
    'Resolving energy deficit must increase production income'
  );
});

test('Hospital reduces attrition & war exhaustion, and policeStation reduces crime rate', () => {
  const nation = mkFaz3Nation('H1', { taxRate: 45 });
  const baseProv = mkFaz3Territory('H1_A', {
    ownerId: 'H1',
    buildings: mkBuildings({ hospital: 0, policeStation: 0 }),
  });
  const hospProv = mkFaz3Territory('H1_A', {
    ownerId: 'H1',
    buildings: mkBuildings({ hospital: 3, policeStation: 0 }),
  });
  const policeProv = mkFaz3Territory('H1_A', {
    ownerId: 'H1',
    buildings: mkBuildings({ hospital: 0, policeStation: 3 }),
  });

  assert.equal(computeHospitalAttritionReduction(baseProv), 0);
  assert.ok(computeHospitalAttritionReduction(hospProv) > 0.25);

  const weBase = computeNationHospitalWarExhaustionFactor([baseProv]);
  const weHosp = computeNationHospitalWarExhaustionFactor([hospProv]);
  assert.ok(weHosp.buildupMult < weBase.buildupMult);
  assert.ok(weHosp.dailyDecayBonus > weBase.dailyDecayBonus);

  const crimeBase = computeNationCrimeProfile(nation, [baseProv]);
  const crimePolice = computeNationCrimeProfile(nation, [policeProv]);
  assert.ok(
    crimePolice.crimeRatePct < crimeBase.crimeRatePct,
    'Police station must reduce national crime rate'
  );
});

test('Anti-snowball gates: concurrent site cap, province slots, tech level gates, and 1.6^lvl cost curve', () => {
  const nation = mkFaz3Nation('G1', {
    treasury: 50_000,
    legacyPoints: 500,
    unlockedTechs: [],
  });

  // Cost curve grows at 1.6^lvl and respects 0.58 floor
  const lv0Cost = computeBuildingUpgradeCost(400, 0, nation);
  const lv2Cost = computeBuildingUpgradeCost(400, 2, nation);
  assert.ok(lv2Cost >= Math.round(lv0Cost * 2.4), 'Lv.2 cost should reflect 1.6^2 scaling');

  // Lv.3 requires tech unlock
  assert.equal(getBuildingLevelTechRequirement('factory', 2), null);
  assert.equal(getBuildingLevelTechRequirement('factory', 3), 'eco_3');

  // Province building slot limit blocks adding a new building type when slots are full
  const smallCity = mkFaz3Territory('G1_S', {
    ownerId: 'G1',
    baseGdp: 30,
    population: 100,
    isCapital: false,
    buildings: mkBuildings({
      factory: 1,
      mint: 1,
      tradeHub: 1,
      barracks: 1,
      fortress: 1,
    }),
  });
  const slots = computeProvinceBuildingSlots(smallCity, nation);
  assert.equal(slots.usedSlots, 5);
  assert.equal(slots.maxSlots, 5);
  assert.equal(canAddBuildingToProvinceSlot(smallCity, 'hospital', nation).allowed, false);
  // Upgrading an existing building in a full city is still allowed
  assert.equal(canAddBuildingToProvinceSlot(smallCity, 'factory', nation).allowed, true);

  // National concurrent construction site cap blocks queueing beyond maxConcurrent
  const terrs: Record<string, Territory> = {};
  for (let i = 0; i < 8; i++) {
    terrs[`G1_${i}`] = mkFaz3Territory(`G1_${i}`, {
      ownerId: 'G1',
      isCapital: i === 0,
      baseGdp: 100,
      buildings: mkBuildings(),
    });
  }
  const cap = computeNationConstructionCapacity(nation, terrs);
  let curTerrs = terrs;
  let curNations: Record<string, Nation> = { G1: nation };
  for (let i = 0; i < cap.maxConcurrent; i++) {
    const res = upgradeBuildingDomain({
      territories: curTerrs,
      nations: curNations,
      playerNationId: 'G1',
      territoryId: `G1_${i}`,
      building: 'factory',
      gameMode: 'STANDARD_2026',
    });
    assert.ok(res.territories && res.nations, `Site #${i + 1} should start`);
    curTerrs = res.territories!;
    curNations = res.nations!;
  }
  const overCap = upgradeBuildingDomain({
    territories: curTerrs,
    nations: curNations,
    playerNationId: 'G1',
    territoryId: `G1_${cap.maxConcurrent}`,
    building: 'factory',
    gameMode: 'STANDARD_2026',
  });
  assert.equal(
    overCap.territories,
    undefined,
    'Exceeding concurrent site cap must be rejected'
  );
});

test('AI construction parity: queues multiple concurrent sites and prioritizes powerPlant during energy deficit', () => {
  const aiNation = mkFaz3Nation('AI1', {
    treasury: 15_000,
    legacyPoints: 200,
    manpower: 45_000,
    unlockedTechs: ['eco_1', 'eco_2', 'sci_1'],
    capitalTerritoryId: 'AI1_0',
  });
  const terrs: Record<string, Territory> = {};
  for (let i = 0; i < 8; i++) {
    terrs[`AI1_${i}`] = mkFaz3Territory(`AI1_${i}`, {
      ownerId: 'AI1',
      isCapital: i === 0,
      baseGdp: 110,
      garrison: 12_000,
      resource: i === 1 ? 'PETROL' : 'TAHIL',
      // Create an energy deficit across AI provinces
      buildings: mkBuildings({ factory: 2, mint: 1 }),
    });
  }
  const ownedProvinces = Object.values(terrs);
  const res = evaluateAiDomesticGovernanceAndBuild({
    actorId: 'AI1',
    actorNation: aiNation,
    ownedProvinces,
    nations: { AI1: aiNation },
    territories: terrs,
    relations: {},
    wars: [],
    nextTick: 10,
    stepIndex: 0,
    gameMode: 'STANDARD_2026',
    aiAggressiveness: 'NORMAL',
    actorPersonality: 'MERCHANT',
    actorInAnyWar: false,
  });

  assert.ok(res.updatedTerritories, 'AI should start construction');
  const queuedJobs = Object.values(res.updatedTerritories!).flatMap(
    (t) => t.constructionQueue || []
  );
  assert.ok(
    queuedJobs.length >= 2,
    `AI should queue multiple concurrent buildings up to player parity cap, got ${queuedJobs.length}`
  );
  assert.ok(
    queuedJobs.some((q) => q.building === 'powerPlant'),
    'AI must prioritize powerPlant when facing an energy deficit'
  );
  // First powerPlant should prefer the PETROL province (AI1_1)
  const oilProvQueue = res.updatedTerritories!['AI1_1'].constructionQueue || [];
  assert.equal(
    oilProvQueue[0]?.building,
    'powerPlant',
    'AI should prefer its PETROL province for powerPlant'
  );
});

test('Base construction capacity starts at 5, scales naturally, and Şantiye Teşkilatı adds +10 base (up to +20 with tech advantage)', async () => {
  const { spendTechAdvantagePoint } = await import('./researchAndAdvantagesEngine');
  const { upgradeBuildingDomain, batchUpgradeBuildingDomain } = await import('./actions/provinceDevelopmentActions');
  const { getEffectiveBuildingMaxLevel } = await import('./energyAndConstructionEngine');

  const baseNation = mkFaz3Nation('C1', {
    treasury: 5_000_000,
    legacyPoints: 5000,
    unlockedTechs: [],
    constructionOfficeTier: 0,
    techAdvantagePoints: 5,
  });
  const oneProv = [mkFaz3Territory('C1_0', { ownerId: 'C1' })];
  const baseCap = computeNationConstructionCapacity(baseNation, oneProv);
  assert.equal(baseCap.maxConcurrent, 5, 'Base construction site capacity should be 5');

  const manyProvs = Array.from({ length: 35 }, (_, i) =>
    mkFaz3Territory(`C1_P${i}`, { ownerId: 'C1' })
  );
  const naturalScaledCap = computeNationConstructionCapacity(baseNation, manyProvs);
  assert.equal(
    naturalScaledCap.maxConcurrent,
    12,
    '35 provinces should grant 5 base + 7 natural scaling sites = 12'
  );

  let nations: Record<string, Nation> = { C1: baseNation };
  for (let tier = 1; tier <= 10; tier++) {
    const res = investInConstructionOfficeDomain({ nations, playerNationId: 'C1' });
    assert.ok(res.nations?.C1, `Şantiye Teşkilatı tier ${tier} must succeed`);
    nations = res.nations!;
    assert.equal(nations.C1.constructionOfficeTier, tier);
    const updatedCap = computeNationConstructionCapacity(nations.C1, oneProv);
    assert.equal(updatedCap.maxConcurrent, 5 + tier);
  }

  const overBaseMax = investInConstructionOfficeDomain({ nations, playerNationId: 'C1' });
  assert.equal(overBaseMax.nations, undefined, 'Şantiye Teşkilatı base cap should be 10/10');
  assert.match(overBaseMax.toastMessage || '', /10\/10/);

  // Unlock MAX_CONSTRUCTION_OFFICE_LEVEL x5 -> cap increases 10 -> 20
  let techNation = nations.C1;
  for (let i = 0; i < 5; i++) {
    const advRes = spendTechAdvantagePoint(techNation, 'MAX_CONSTRUCTION_OFFICE_LEVEL');
    assert.ok(advRes.ok, `MAX_CONSTRUCTION_OFFICE_LEVEL tier ${i + 1} must succeed`);
    techNation = advRes.nation;
  }
  nations = { ...nations, C1: techNation };
  for (let tier = 11; tier <= 20; tier++) {
    const res = investInConstructionOfficeDomain({ nations, playerNationId: 'C1' });
    assert.ok(res.nations?.C1, `Expanded Şantiye Teşkilatı tier ${tier} must succeed`);
    nations = res.nations!;
    assert.equal(nations.C1.constructionOfficeTier, tier);
    assert.equal(computeNationConstructionCapacity(nations.C1, oneProv).maxConcurrent, 5 + tier);
  }
  const overTechMax = investInConstructionOfficeDomain({ nations, playerNationId: 'C1' });
  assert.equal(overTechMax.nations, undefined, 'Şantiye Teşkilatı should cap at 20/20 with full tech');
  assert.match(overTechMax.toastMessage || '', /20\/20/);

  // Capital Development raises non-capital buildings max upgrade cap +1 per tier, while capitalPalace stays at base max 5
  const capUpNation = mkFaz3Nation('C2', {
    treasury: 5_000_000,
    legacyPoints: 5000,
    capitalTerritoryId: 'C2_CAP',
    capitalInvestmentTier: 2,
    unlockedTechs: ['eco_1', 'eco_3', 'eco_4', 'eco_6', 'eco_8', 'eco_9', 'adm_2', 'adm_3', 'adm_6', 'adm_9'],
  });
  assert.equal(getEffectiveBuildingMaxLevel('factory', capUpNation), 7, 'Factory cap should be 5 + 2 = 7');
  assert.equal(getEffectiveBuildingMaxLevel('capitalPalace', capUpNation), 5, 'Capital palace stays at 5');
  const capProv = mkFaz3Territory('C2_CAP', {
    ownerId: 'C2',
    isCapital: true,
    baseGdp: 180,
    population: 4000,
    buildings: mkBuildings({ factory: 5, capitalPalace: 5 }),
  });
  const subProv = mkFaz3Territory('C2_SUB', {
    ownerId: 'C2',
    isCapital: false,
    baseGdp: 120,
    population: 3000,
    buildings: mkBuildings({ factory: 5 }),
  });
  const facUpRes = upgradeBuildingDomain({
    territoryId: 'C2_SUB',
    building: 'factory',
    territories: { C2_CAP: capProv, C2_SUB: subProv },
    nations: { C2: capUpNation },
    playerNationId: 'C2',
  });
  assert.equal(facUpRes.territories?.C2_SUB.constructionQueue?.[0]?.targetLevel, 6, 'Non-capital building upgrades beyond Lv.5 to Lv.6');
  const palUpRes = upgradeBuildingDomain({
    territoryId: 'C2_CAP',
    building: 'capitalPalace',
    territories: { C2_CAP: capProv, C2_SUB: subProv },
    nations: { C2: capUpNation },
    playerNationId: 'C2',
  });
  assert.equal(palUpRes.territories, undefined, 'Capital palace must remain capped at Lv.5');
  const batchFacRes = batchUpgradeBuildingDomain({
    territories: { C2_CAP: capProv, C2_SUB: subProv },
    nations: { C2: capUpNation },
    playerNationId: 'C2',
    building: 'factory',
  });
  assert.ok(batchFacRes.territories?.C2_CAP.constructionQueue?.length, 'Batch upgrade honors expanded max level');
});
