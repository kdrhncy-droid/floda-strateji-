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

test('Electricity system is removed: zero deficit, 1.0 multipliers, and zero powerPlant production penalty', () => {
  const baseNation = mkFaz3Nation('E1', { unlockedTechs: [] });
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

  // Heavy industry without power plants has zero energy deficit and full 1.0 multipliers
  const profile = computeNationEnergyProfile(baseNation, [plainCity]);
  assert.equal(profile.hasDeficit, false);
  assert.equal(profile.productionMultiplier, 1.0);
  assert.equal(profile.researchMultiplier, 1.0);
  assert.equal(computePowerPlantLevelOutput(oilCity, baseNation), 0);

  // Economy calculation is unaffected by legacy powerPlant levels
  const econPlain = calculateNationEconomy(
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
  assert.equal(
    econPowered.productionIncome,
    econPlain.productionIncome,
    'Legacy powerPlant levels must not alter production income after electricity removal'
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
    treasury: 500_000,
    legacyPoints: 5_000,
    unlockedTechs: [],
  });

  // Cost curve grows at 1.6^lvl (steepening to 1.75x at Lv.4+) and respects 0.70 floor
  const lv0Cost = computeBuildingUpgradeCost(400, 0, nation);
  const lv2Cost = computeBuildingUpgradeCost(400, 2, nation);
  const lv4Cost = computeBuildingUpgradeCost(400, 4, nation);
  assert.ok(lv2Cost >= Math.round(lv0Cost * 2.4), 'Lv.2 cost should reflect 1.6^2 scaling');
  assert.ok(lv4Cost > Math.round(lv0Cost * 7.5), 'Lv.4+ cost should steepen past 1.6^4');

  const heavyDiscountNation = mkFaz3Nation('D1', {
    unlockedTechs: ['eco_2b', 'adm_1b', 'sci_4b', 'sci_6b', 'sci_11b'],
  });
  assert.ok(
    computeBuildingUpgradeCost(1000, 0, heavyDiscountNation) >= 700,
    'Cumulative building cost discounts must floor at 0.70 (max 30% off)'
  );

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
      granary: 1,
    }),
  });
  const slots = computeProvinceBuildingSlots(smallCity, nation);
  assert.equal(slots.usedSlots, 6);
  assert.equal(slots.maxSlots, 6);
  assert.equal(canAddBuildingToProvinceSlot(smallCity, 'hospital', nation).allowed, false);
  // Upgrading an existing building in a full city is still allowed
  assert.equal(canAddBuildingToProvinceSlot(smallCity, 'factory', nation).allowed, true);

  // National concurrent construction site cap blocks queueing beyond maxConcurrent.
  // Provide enough provinces for the natural scale bonus plus one spare for the over-cap check.
  const terrs: Record<string, Territory> = {};
  for (let i = 0; i < 40; i++) {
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

test('AI construction parity: queues multiple concurrent sites and never builds removed power plants', () => {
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
  assert.equal(
    queuedJobs.some((q) => q.building === 'powerPlant' || q.building === 'fusionReactor'),
    false,
    'AI must never construct removed energy plants'
  );
});

test('Base construction capacity starts at 20, scales naturally up to 125 for 300+ provinces, and Şantiye Teşkilatı adds +10 base (up to +20 with tech advantage)', async () => {
  const { spendTechAdvantagePoint } = await import('./researchAndAdvantagesEngine');
  const { upgradeBuildingDomain, batchUpgradeBuildingDomain } = await import('./actions/provinceDevelopmentActions');
  const { getEffectiveBuildingMaxLevel, MAX_CONSTRUCTION_SITES } = await import('./energyAndConstructionEngine');

  assert.equal(MAX_CONSTRUCTION_SITES, 125, 'Global maximum construction site cap should be 125');

  const baseNation = mkFaz3Nation('C1', {
    treasury: 5_000_000,
    legacyPoints: 5000,
    unlockedTechs: [],
    constructionOfficeTier: 0,
    techAdvantagePoints: 5,
  });
  const oneProv = [mkFaz3Territory('C1_0', { ownerId: 'C1' })];
  const baseCap = computeNationConstructionCapacity(baseNation, oneProv);
  assert.equal(baseCap.maxConcurrent, 20, 'Base construction site capacity should be 20');

  const manyProvs = Array.from({ length: 35 }, (_, i) =>
    mkFaz3Territory(`C1_P${i}`, { ownerId: 'C1' })
  );
  const naturalScaledCap = computeNationConstructionCapacity(baseNation, manyProvs);
  assert.equal(
    naturalScaledCap.maxConcurrent,
    28,
    '35 provinces should grant 20 base + 8 natural scaling sites = 28'
  );

  // 300+ province empire scales naturally to 95 base and reaches 125 max with office + techs + legacy
  const megaEmpireProvs = Array.from({ length: 320 }, (_, i) =>
    mkFaz3Territory(`C1_M${i}`, { ownerId: 'C1' })
  );
  const megaBaseCap = computeNationConstructionCapacity(baseNation, megaEmpireProvs);
  assert.equal(megaBaseCap.maxConcurrent, 95, '300+ provinces should grant 20 base + 75 scale = 95 sites');

  const maxedMegaNation = mkFaz3Nation('C1', {
    constructionOfficeTier: 20,
    logisticsInvestmentTier: 10,
    capitalInvestmentTier: 9,
    techAdvantages: { MAX_CONSTRUCTION_OFFICE_LEVEL: 5 },
    unlockedTechs: ['adm_2', 'eco_5', 'adm_6', 'eco_9'],
  });
  const maxedMegaCap = computeNationConstructionCapacity(maxedMegaNation, megaEmpireProvs);
  assert.equal(maxedMegaCap.maxConcurrent, 125, 'Maxed 300+ province empire should hit the 125 cap');

  let nations: Record<string, Nation> = { C1: baseNation };
  for (let tier = 1; tier <= 10; tier++) {
    const res = investInConstructionOfficeDomain({ nations, playerNationId: 'C1' });
    assert.ok(res.nations?.C1, `Şantiye Teşkilatı tier ${tier} must succeed`);
    nations = res.nations!;
    assert.equal(nations.C1.constructionOfficeTier, tier);
    const updatedCap = computeNationConstructionCapacity(nations.C1, oneProv);
    assert.equal(updatedCap.maxConcurrent, 20 + tier);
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
    assert.equal(computeNationConstructionCapacity(nations.C1, oneProv).maxConcurrent, 20 + tier);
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

test('Large Legendary AI continuously constructs beyond 6 sites and beyond top 12 provinces', () => {
  const aiNation = mkFaz3Nation('LEG_EMP', {
    treasury: 120_000,
    legacyPoints: 1_200,
    manpower: 180_000,
    unlockedTechs: ['eco_1', 'eco_2', 'eco_3', 'sci_1', 'adm_1'],
    capitalTerritoryId: 'LEG_0',
  });
  const terrs: Record<string, Territory> = {};
  for (let i = 0; i < 65; i++) {
    // Top 12 provinces are already busy/full so the AI MUST scan beyond top 12!
    terrs[`LEG_${i}`] = mkFaz3Territory(`LEG_${i}`, {
      ownerId: 'LEG_EMP',
      isCapital: i === 0,
      baseGdp: 200 - i,
      garrison: 10_000,
      buildings: mkBuildings(),
      constructionQueue:
        i < 12
          ? [
              {
                id: `busy_${i}`,
                building: 'factory',
                targetLevel: 1,
                progressDays: 10,
                totalDays: 100,
                goldCost: 300,
              },
            ]
          : [],
    });
  }
  const ownedProvinces = Object.values(terrs);
  const res = evaluateAiDomesticGovernanceAndBuild({
    actorId: 'LEG_EMP',
    actorNation: aiNation,
    ownedProvinces,
    nations: { LEG_EMP: aiNation },
    territories: terrs,
    relations: {},
    wars: [],
    nextTick: 40,
    stepIndex: 0,
    gameMode: 'STANDARD_2026',
    aiAggressiveness: 'AGGRESSIVE',
    campaignDifficulty: 'LEGENDARY',
    actorPersonality: 'MERCHANT',
    actorInAnyWar: false,
  });
  assert.ok(res.updatedTerritories, 'Legendary large AI must queue new constructions');
  const newlyQueued = Object.values(res.updatedTerritories!).filter(
    (t) =>
      Number(t.id.replace('LEG_', '')) >= 12 &&
      (t.constructionQueue?.length ?? 0) > 0
  );
  assert.ok(
    newlyQueued.length > 6,
    `Legendary 65-province AI should queue > 6 buildings beyond top 12 provinces, got ${newlyQueued.length}`
  );
});
