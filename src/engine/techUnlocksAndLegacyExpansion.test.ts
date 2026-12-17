import test from 'node:test';
import assert from 'node:assert/strict';
import { mkFaz3Nation, mkFaz3Territory } from '../testHelpers/mockWorldFactories';
import { BUILDINGS, getTechTreeForMode } from '../data/world2026Data';
import {
  getLandUnitStats,
  getLandUnitsUnlockedByTech,
  isLandUnitUnlocked,
} from '../data/landUnitCatalog';
import { buildTechUnlockPreview } from './techUnlockPreview';
import { getTechNodeUnlockChips } from '../components/modals/techTreeUnlockChips';
import {
  computeFusionReactorLevelOutput,
  computeNationConstructionCapacity,
  computeNationEnergyProfile,
  FUSION_REACTOR_BASE_ENERGY_PER_LEVEL,
} from './energyAndConstructionEngine';
import {
  CIVILIZATION_LEGACIES,
  computeCivilizationLegacyModifiers,
  computeNationLegacyBreakdown,
} from './civilizationLegacyEngine';
import { computeExtendedLegacyBonuses } from './civilizationLegacyExtended';
import {
  calculateNationResearchProfile,
  computeTechAdvantageModifiers,
  spendTechAdvantagePoint,
  TECH_ADVANTAGES,
} from './researchAndAdvantagesEngine';
import { computeExtendedTechAdvantageBonuses } from './techAdvantageExtended';
import {
  calculateNationEconomy,
  computeNationManpowerCap,
} from './simulationEngine';
import {
  computeArmyCombatQualityProfile,
  computeCombatStrength,
} from './core/combatAndNavalCalc';
import { upgradeBuildingDomain } from './actions/development/buildingUpgradeActions';
import { calculateRecruitGoldCost } from './actions/recruitmentActions';
import { unlockCivilizationLegacyDomain } from './empireAndArmyActions';
import { evaluateAiDomesticGovernanceAndBuild } from './ai/aiDomesticAndEconomy';
import type { BuildingType, Territory, TerritoryBuildings } from '../types/game';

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

test('All 7 new tech-unlocked buildings require their respective techs and appear in buildTechUnlockPreview & tech node chips', () => {
  const expectedMapping: Array<{ id: BuildingType; techId: string }> = [
    { id: 'fusionReactor', techId: 'sci_4b' },
    { id: 'airDefenseComplex', techId: 'mil_2b' },
    { id: 'militaryAcademy', techId: 'mil_3' },
    { id: 'industrialComplex', techId: 'eco_2' },
    { id: 'centralBankBranch', techId: 'eco_3b' },
    { id: 'researchCenter', techId: 'sci_5' },
    { id: 'diplomaticEmbassy', techId: 'adm_2b' },
  ];

  const techTree = getTechTreeForMode('STANDARD_2026');
  const nation = mkFaz3Nation('T1', { unlockedTechs: [], treasury: 50_000, legacyPoints: 500 });

  for (const { id, techId } of expectedMapping) {
    const def = BUILDINGS.find((b) => b.id === id);
    assert.ok(def, `Building ${id} must exist in BUILDINGS catalog`);
    assert.equal(def!.requiredTechId, techId);

    const tech = techTree.find((t) => t.id === techId);
    assert.ok(tech, `Tech ${techId} must exist in STANDARD_2026 tech tree`);

    const preview = buildTechUnlockPreview(tech!, nation, 'STANDARD_2026');
    assert.ok(
      preview.unlockedBuildings.some((b) => b.id === id),
      `Tech ${techId} preview must list unlocked building ${id}`
    );

    const chips = getTechNodeUnlockChips(techId);
    assert.ok(
      chips.some((c) => c.label.includes('Bina')),
      `Tech node ${techId} must display a +Bina unlock chip`
    );

    // Attempting to build without the required tech must be rejected
    const prov = mkFaz3Territory('P1', { ownerId: 'T1', buildings: mkBuildings(), population: 3_000_000 });
    const blocked = upgradeBuildingDomain({
      territoryId: 'P1',
      building: id,
      territories: { P1: prov },
      nations: { T1: nation },
      playerNationId: 'T1',
    });
    assert.equal(blocked.territories, undefined, `Building ${id} must be blocked before ${techId}`);

    // Unlocking the tech permits queueing construction
    const unlockedNation = { ...nation, unlockedTechs: [techId] };
    const allowed = upgradeBuildingDomain({
      territoryId: 'P1',
      building: id,
      territories: { P1: prov },
      nations: { T1: unlockedNation },
      playerNationId: 'T1',
    });
    assert.equal(
      allowed.territories?.P1.constructionQueue?.length,
      1,
      `Building ${id} must be buildable after unlocking ${techId}`
    );
  }
});

test('Fusion Reactor is neutralized under removed electricity system: zero deficit, 1.0 efficiency, and AI avoids removed energy buildings', () => {
  const nation = mkFaz3Nation('F1', {
    unlockedTechs: ['sci_4b'],
    treasury: 30_000,
    legacyPoints: 200,
  });

  const plainCity = mkFaz3Territory('P1', {
    ownerId: 'F1',
    resource: 'TAHIL',
    population: 4_000_000,
    buildings: mkBuildings({ factory: 6, university: 4, industrialComplex: 2, fusionReactor: 0 }),
  });

  const fusionOut = computeFusionReactorLevelOutput(plainCity, nation);
  assert.equal(fusionOut, FUSION_REACTOR_BASE_ENERGY_PER_LEVEL);
  assert.equal(fusionOut, 0);

  const beforeProfile = computeNationEnergyProfile(nation, [plainCity]);
  assert.equal(beforeProfile.hasDeficit, false);
  assert.equal(beforeProfile.productionMultiplier, 1);
  assert.equal(beforeProfile.researchMultiplier, 1);

  const withFusion: Territory = {
    ...plainCity,
    buildings: { ...plainCity.buildings, fusionReactor: 2 },
  };
  const afterProfile = computeNationEnergyProfile(nation, [withFusion]);
  assert.equal(afterProfile.hasDeficit, false);
  assert.equal(afterProfile.productionMultiplier, 1);

  // AI should NOT waste treasury queueing removed energy buildings (fusionReactor / powerPlant)
  const aiNation = mkFaz3Nation('AI1', {
    unlockedTechs: ['sci_4b'],
    treasury: 25_000,
    legacyPoints: 150,
    manpower: 45_000,
    capitalTerritoryId: 'AP1',
  });
  const aiProv = mkFaz3Territory('AP1', {
    ownerId: 'AI1',
    isCapital: true,
    resource: 'TAHIL',
    population: 3_500_000,
    garrison: 12_000,
    buildings: mkBuildings({ factory: 5, university: 4, mint: 3, powerPlant: 0, fusionReactor: 0 }),
  });
  const terrs: Record<string, Territory> = { AP1: aiProv };
  const res = evaluateAiDomesticGovernanceAndBuild({
    actorId: 'AI1',
    actorNation: aiNation,
    ownedProvinces: [aiProv],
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
  const queued = res.updatedTerritories?.AP1.constructionQueue ?? [];
  assert.equal(
    queued.some((q) => q.building === 'fusionReactor' || q.building === 'powerPlant'),
    false,
    `AI must not queue removed energy buildings, got: ${queued.map((q) => q.building).join(',')}`
  );
});

test('Advanced buildings deliver real simulation benefits (economy, manpower cap, combat defense, research, legacy)', () => {
  const nation = mkFaz3Nation('S1', {
    unlockedTechs: ['eco_2', 'eco_3b', 'mil_2b', 'mil_3', 'sci_5', 'adm_2b', 'sci_4b'],
  });
  const baseProv = mkFaz3Territory('P1', {
    ownerId: 'S1',
    population: 5_000_000,
    buildings: mkBuildings({ fusionReactor: 3 }),
  });
  const boostedProv = mkFaz3Territory('P1', {
    ownerId: 'S1',
    population: 5_000_000,
    buildings: mkBuildings({
      fusionReactor: 3,
      industrialComplex: 2,
      centralBankBranch: 2,
      militaryAcademy: 2,
      airDefenseComplex: 2,
      researchCenter: 2,
      diplomaticEmbassy: 2,
    }),
  });

  const baseEco = calculateNationEconomy(nation, { P1: baseProv }, { S1: nation }, {}, []);
  const boostedEco = calculateNationEconomy(nation, { P1: boostedProv }, { S1: nation }, {}, []);
  assert.ok(boostedEco.taxIncome > baseEco.taxIncome, 'Central Bank + Industrial Complex must boost tax income');
  assert.ok(boostedEco.productionIncome > baseEco.productionIncome, 'Industrial Complex must boost production income');

  const baseRes = calculateNationResearchProfile({
    nation,
    territories: { P1: baseProv },
    gameMode: 'STANDARD_2026',
  });
  const boostedRes = calculateNationResearchProfile({
    nation,
    territories: { P1: boostedProv },
    gameMode: 'STANDARD_2026',
  });
  assert.ok(boostedRes.monthlyResearchGain > baseRes.monthlyResearchGain, 'Research Center must boost monthly research');

  const baseCap = computeNationManpowerCap(nation, { P1: baseProv });
  const boostedCap = computeNationManpowerCap(nation, { P1: boostedProv });
  assert.ok(boostedCap >= baseCap + 15_000, 'Lv.2 Military Academy must add at least +15,000 manpower cap');

  const baseLegacy = computeNationLegacyBreakdown(nation, { P1: baseProv });
  const boostedLegacy = computeNationLegacyBreakdown(nation, { P1: boostedProv });
  assert.ok(boostedLegacy.monthlyLegacyGain > baseLegacy.monthlyLegacyGain, 'Research Center & Diplomatic Embassy must increase monthly legacy');

  const baseStrength = computeCombatStrength(nation, baseProv, true, { infantry: 5000, armor: 0, airDrone: 0 });
  const defendedStrength = computeCombatStrength(nation, boostedProv, true, { infantry: 5000, armor: 0, airDrone: 0 });
  assert.ok(defendedStrength > baseStrength, 'Air Defense Complex + Military Academy must strengthen province defense');
});

test('Commando (mil_3) and Air Defense Unit (mil_4) unlock properly, appear in tech preview, and add combat/shield power', () => {
  const lockedNation = mkFaz3Nation('U1', { unlockedTechs: [] });
  assert.equal(isLandUnitUnlocked('commando', lockedNation), false);
  assert.equal(isLandUnitUnlocked('airDefenseUnit', lockedNation), false);

  const unlockedNation = mkFaz3Nation('U1', { unlockedTechs: ['mil_3', 'mil_4'] });
  assert.equal(isLandUnitUnlocked('commando', unlockedNation), true);
  assert.equal(isLandUnitUnlocked('airDefenseUnit', unlockedNation), true);

  assert.ok(getLandUnitsUnlockedByTech('mil_3').some((u) => u.id === 'commando'));
  assert.ok(getLandUnitsUnlockedByTech('mil_4').some((u) => u.id === 'airDefenseUnit'));

  const commandoStats = getLandUnitStats('commando', 3, 'STANDARD_2026');
  const adStats = getLandUnitStats('airDefenseUnit', 4, 'STANDARD_2026');
  assert.ok(commandoStats.attack > 25 && commandoStats.speed >= 1.3);
  assert.ok(adStats.defense > 24);

  assert.ok(getTechNodeUnlockChips('mil_3').some((c) => c.label.includes('Birlik')));
  assert.ok(getTechNodeUnlockChips('mil_4').some((c) => c.label.includes('Birlik')));

  const prov = mkFaz3Territory('P1', { ownerId: 'U1', terrain: 'DAGLIK' });
  const pureInf = computeCombatStrength(unlockedNation, prov, false, { infantry: 4000, armor: 0, airDrone: 0 });
  const withCommando = computeCombatStrength(unlockedNation, prov, false, { infantry: 2000, armor: 0, airDrone: 0, commando: 2000 });
  assert.ok(withCommando > pureInf, 'Commando divisions must outperform basic infantry in attack');

  const baseQuality = computeArmyCombatQualityProfile({
    nation: unlockedNation,
    territory: prov,
    isDefender: true,
    units: { infantry: 4000, armor: 0, airDrone: 0 },
  });
  const shieldedQuality = computeArmyCombatQualityProfile({
    nation: unlockedNation,
    territory: prov,
    isDefender: true,
    units: { infantry: 2500, armor: 0, airDrone: 0, airDefenseUnit: 1500 },
  });
  assert.ok(
    shieldedQuality.casualtyReduction > baseQuality.casualtyReduction,
    'Air Defense Unit must increase casualty reduction shield'
  );
});

test('8 extended Civilization Legacies (24 total) unlock via Legacy Points and apply real simulation bonuses & trade-offs', () => {
  assert.equal(CIVILIZATION_LEGACIES.length, 24);
  const baseNation = mkFaz3Nation('L1', { legacyPoints: 1600, civilizationLegacies: {} });

  const newIds = [
    'ENERGY_SOVEREIGNTY',
    'GOVERNORATE_CHARTERS',
    'INDUSTRIAL_SYNERGY',
    'MARITIME_CHARTERS',
    'ELITE_CORPS_TRADITION',
    'FORTRESS_ENGINEERING',
    'CULTURAL_SOFT_POWER',
    'CHANCERY_NETWORK',
  ] as const;

  let curNation = baseNation;
  for (const id of newIds) {
    const res = unlockCivilizationLegacyDomain({
      nations: { L1: curNation },
      playerNationId: 'L1',
      legacyId: id,
    });
    assert.ok(res.nations?.L1, `Legacy ${id} must unlock cleanly`);
    curNation = res.nations!.L1;
    assert.equal(curNation.civilizationLegacies?.[id], 1);
  }

  const baseMods = computeCivilizationLegacyModifiers(baseNation);
  const boostedMods = computeCivilizationLegacyModifiers(curNation);
  const baseExt = computeExtendedLegacyBonuses(baseNation);
  const boostedExt = computeExtendedLegacyBonuses(curNation);

  assert.ok(boostedExt.energyOutputMult > baseExt.energyOutputMult);
  assert.ok(boostedMods.buildingMaintenanceMult < baseMods.buildingMaintenanceMult);
  assert.ok(boostedExt.casualtyReduction > baseExt.casualtyReduction);
  assert.ok(boostedMods.dailyDiplomacyBonus > baseMods.dailyDiplomacyBonus);
  assert.ok(boostedExt.extraProductionPct > baseExt.extraProductionPct);
  assert.ok(boostedMods.researchSpeedMult > baseMods.researchSpeedMult);
  assert.ok(boostedMods.assimilationSpeedMult > baseMods.assimilationSpeedMult);
  assert.ok(boostedMods.aeDecayMult > baseMods.aeDecayMult);
});

test('Tech Advantages (18 total) spend points, enforce per-advantage maxTier, and apply real effects', () => {
  assert.equal(TECH_ADVANTAGES.length, 18);
  const baseNation = mkFaz3Nation('A1', {
    techAdvantagePoints: 20,
    techAdvantages: {},
  });

  // CONSTRUCTION_CAPACITY has maxTier: 5
  let cur = baseNation;
  for (let i = 0; i < 5; i++) {
    const res = spendTechAdvantagePoint(cur, 'CONSTRUCTION_CAPACITY');
    assert.ok(res.ok, `CONSTRUCTION_CAPACITY tier ${i + 1} should succeed`);
    cur = res.nation;
  }
  const overCap = spendTechAdvantagePoint(cur, 'CONSTRUCTION_CAPACITY');
  assert.equal(overCap.ok, false, 'CONSTRUCTION_CAPACITY must cap at tier 5');

  // Spend 2 tiers each on the other 3 new advantages
  for (const id of ['ENERGY_GRID_MASTERY', 'ARMY_LOGISTICS_UPKEEP', 'RESEARCH_ACCELERATION'] as const) {
    const r1 = spendTechAdvantagePoint(cur, id);
    assert.ok(r1.ok);
    const r2 = spendTechAdvantagePoint(r1.nation, id);
    assert.ok(r2.ok);
    cur = r2.nation;
  }

  const baseMods = computeTechAdvantageModifiers(baseNation);
  const boostedMods = computeTechAdvantageModifiers(cur);
  const baseExt = computeExtendedTechAdvantageBonuses(baseNation);
  const boostedExt = computeExtendedTechAdvantageBonuses(cur);

  assert.ok(boostedExt.energyOutputMult > baseExt.energyOutputMult);
  assert.ok(boostedExt.armyUpkeepMult < baseExt.armyUpkeepMult);
  assert.ok(boostedExt.recruitCostMult < baseExt.recruitCostMult);
  assert.equal(boostedExt.bonusConstructionSites, 5);
  assert.ok(boostedMods.researchSpeedMult > baseMods.researchSpeedMult);
  assert.ok(boostedExt.monthlyLegacyBonus > baseExt.monthlyLegacyBonus);

  // Verify construction capacity & recruit cost consume the new modifiers
  const prov = mkFaz3Territory('P1', { ownerId: 'A1', population: 2_000_000, buildings: mkBuildings() });
  const baseCap = computeNationConstructionCapacity(baseNation, [prov]);
  const boostedCap = computeNationConstructionCapacity(cur, [prov]);
  assert.equal(boostedCap.maxConcurrent, baseCap.maxConcurrent + 5);

  const baseRecruit = calculateRecruitGoldCost('infantry', 1000, baseNation);
  const cheapRecruit = calculateRecruitGoldCost('infantry', 1000, cur);
  assert.ok(cheapRecruit < baseRecruit, 'ARMY_LOGISTICS_UPKEEP must reduce recruit gold cost');
});
