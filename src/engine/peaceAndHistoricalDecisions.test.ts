import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ActiveWar,
  DiplomaticRelation,
  Nation,
  Territory,
} from '../types/game';
import { resolvePeaceConferenceDomain } from './actions/peaceConferenceAction';
import { recruitUnitDomain } from './actions/recruitment/unitRecruitmentActions';
import { formEmpireDomain } from './actions/techAndReformActions';
import {
  evaluateCivilizationFormation,
  formCivilizationDomain,
  listFormableCivilizationsFor,
} from './actions/formableCivilizations';
import { computeCompletedRiseEraBonuses } from './core/riseAndAssimilationHelpers';
import { PEACE_TRUCE_TICKS, relationKey } from './core/diplomacyHelpers';

function makeTerritory(
  id: string,
  name: string,
  ownerId: string,
  coreOwnerId: string,
  garrison = 6000
): Territory {
  return {
    id,
    name,
    ownerId,
    coreOwnerId,
    isCapital: false,
    population: 120,
    baseGdp: 45,
    resource: 'TAHIL',
    buildings: {
      factory: 1,
      barracks: 1,
      fortress: 1,
      university: 0,
      tradeHub: 1,
      supplyDepot: 1,
    },
    garrison,
    units: { infantry: garrison, armor: 0, airDrone: 0 },
    unrest: 5,
    isOccupied: false,
    centroid: [30, 40],
    neighbors: [],
  };
}

function makeNation(id: string, name: string, capitalTerritoryId: string): Nation {
  return {
    id,
    name,
    flagCode: id === '792' ? 'TUR' : 'GRC',
    color: id === '792' ? '#DC2626' : '#7E22CE',
    capitalTerritoryId,
    ideology: 'MONARCHY',
    treasury: 2500,
    manpower: 45000,
    stability: 78,
    inflation: 2,
    researchPoints: 100,
    taxRate: 25,
    budget: { military: 35, economy: 30, research: 20, welfare: 15 },
    aggressiveExpansion: 10,
    unlockedTechs: ['mil_1', 'adm_1', 'eco_1', 'sci_1'],
    enactedReforms: [],
    recruitedGeneralIds: [],
    activeGeneralId: null,
    prestige: 100,
    isEliminated: false,
  };
}

test('Peace Conference: demandArmyCap disarms 55% of enemy garrisons, enforces treatyMaxTroops cap, and grants reparations & vassalization benefits', () => {
  const player = makeNation('792', 'Osmanlı Devleti', '792_BRS');
  player.unlockedTechs = ['mil_1', 'adm_1', 'adm_2', 'adm_3', 'adm_4', 'eco_1', 'sci_1'];
  const enemy = makeNation('300', 'Bizans', '300_ATH');
  enemy.treasury = 1000;
  enemy.manpower = 20000;

  const tPlayer = makeTerritory('792_BRS', 'Bursa', '792', '792', 8000);
  tPlayer.isCapital = true;

  // 3 enemy provinces, 2 occupied by player so warBalanceScore >= 66% (enough for non-territory treaty clauses)
  const tEnemyCap = makeTerritory('300_ATH', 'Atina', '792', '300', 10000);
  tEnemyCap.isCapital = true;
  tEnemyCap.isOccupied = true;
  tEnemyCap.occupiedById = '792';
  tEnemyCap.occupiedFromId = '300';

  const tEnemy2 = makeTerritory('300_MOR', 'Mora', '792', '300', 8000);
  tEnemy2.isOccupied = true;
  tEnemy2.occupiedById = '792';
  tEnemy2.occupiedFromId = '300';

  const tEnemy3 = makeTerritory('300_SEL', 'Selanik', '300', '300', 10000);

  const territories: Record<string, Territory> = {
    '792_BRS': tPlayer,
    '300_ATH': tEnemyCap,
    '300_MOR': tEnemy2,
    '300_SEL': tEnemy3,
  };
  const nations: Record<string, Nation> = {
    '792': player,
    '300': enemy,
  };
  const k = relationKey('792', '300');
  const relations: Record<string, DiplomaticRelation> = {
    [k]: {
      nationA: '300',
      nationB: '792',
      score: -80,
      isAllied: false,
      hasNonAggression: false,
      hasTradeAgreement: false,
      hasEmbargo: true,
      embargoingNationIds: ['300'],
      hasMilitaryAccess: false,
      truceUntilTick: 0,
    },
  };
  const war: ActiveWar = {
    id: 'war_1',
    name: 'Osmanlı - Bizans Savaşı',
    attackerId: '792',
    defenderId: '300',
    attackers: ['792'],
    defenders: ['300'],
    startedTick: 10,
    attackerWarScore: 85,
    casualtiesAttacker: 1200,
    casualtiesDefender: 6500,
  };

  const patch = resolvePeaceConferenceDomain({
    request: {
      warId: 'war_1',
      mode: 'PEACE_DEMANDS',
      demandedTerritoryIds: [],
      demandVassal: true,
      demandReparations: true,
      demandArmyCap: true,
    },
    playerNationId: '792',
    tick: 100,
    gameMode: 'EMPIRES_1440',
    nations,
    territories,
    relations,
    wars: [war],
    battles: [],
    movements: [],
    newsEvents: [],
  });

  assert.ok(patch.nations, 'Expected updated nations');
  assert.ok(patch.territories, 'Expected updated territories');
  assert.ok(patch.relations, 'Expected updated relations');

  const updatedEnemy = patch.nations['300'];
  const updatedPlayer = patch.nations['792'];

  // 1) Vassalization & Reparations
  assert.equal(updatedEnemy.vassalOf, '792');
  assert.equal(updatedEnemy.warReparationsTo, '792');
  assert.equal(updatedEnemy.warReparationsUntilTick, 100 + PEACE_TRUCE_TICKS);
  assert.ok(updatedPlayer.treasury > player.treasury + 600, 'Victor receives war reparations + army cap materiel gold');
  assert.equal(updatedPlayer.prestige, 100 + 25 + 15);

  const updatedRel = patch.relations[k];
  assert.ok(updatedRel.score >= 45, 'Vassal relation score is boosted to at least +45');
  assert.equal(updatedRel.hasMilitaryAccess, true);
  assert.equal(updatedRel.hasTradeAgreement, true);
  assert.equal(updatedRel.hasEmbargo, false);

  // 2) Army Cap (Ordu Sınırlandırma) reduces standing garrisons by ~55% and sets treatyMaxTroops
  assert.equal(updatedEnemy.treatyArmyCapUntilTick, 100 + PEACE_TRUCE_TICKS);
  assert.equal(updatedEnemy.treatyMaxTroops, 4500); // max(4000, 3 * 1500)
  assert.equal(patch.territories['300_SEL'].garrison, 4500); // 45% of 10000

  // 3) Attempting to recruit troops when already above treatyMaxTroops is blocked during truce
  const recruitBlocked = recruitUnitDomain({
    territoryId: '300_SEL',
    unitType: 'infantry',
    amount: 1000,
    baseGoldCost: 100,
    territories: patch.territories,
    nations: patch.nations,
    playerNationId: '300',
    tick: 150,
  });
  assert.equal(recruitBlocked.nations, undefined);
  assert.ok(
    recruitBlocked.toastMessage?.includes('ordu sınırlandırması yürürlükte'),
    'Expected treaty army cap toast message'
  );
});

test('Historical Conquest Decisions & Formable Civilizations: Kostantiniyye Kayser-i Rûm decree and Büyük Turan Kağanlığı', () => {
  const player = makeNation('792', 'Osmanlı Devleti', '792_BRS');
  const territories: Record<string, Territory> = {};
  for (let i = 1; i <= 8; i++) {
    const id = i === 1 ? '792_BRS' : i === 2 ? '792_IST' : i === 3 ? '792_EDR' : `792_P${i}`;
    territories[id] = makeTerritory(id, `Eyalet ${id}`, '792', '792', 4000);
  }
  territories['792_BRS'].isCapital = true;

  const nations: Record<string, Nation> = { '792': player };

  // Enact Kostantiniyye & Kayser-i Rûm Historical Conquest Decision via formCivilizationDomain
  const patch = formCivilizationDomain({
    civId: 'dec_kostantiniyye_kayser',
    nations,
    territories,
    wars: [],
    playerNationId: '792',
    tick: 200,
    gameMode: 'EMPIRES_1440',
    newsEvents: [],
  });

  assert.ok(patch.nations, 'Expected updated nations after enacting decision');
  const updatedPlayer = patch.nations['792'];
  assert.equal(updatedPlayer.name, 'Osmanlı Devleti', 'Conquest decision preserves nation identity');
  assert.equal(updatedPlayer.capitalTerritoryId, '792_IST', 'Relocates capital to Kostantiniyye');
  assert.equal(
    updatedPlayer.imperialTitle,
    'Kayser-i Rûm & Sultanü’l-Berreyn ve’l-Bahreyn'
  );
  assert.ok(updatedPlayer.completedRiseEraIds?.includes('dec_kostantiniyye_kayser'));

  const bonuses = computeCompletedRiseEraBonuses(updatedPlayer);
  assert.equal(bonuses.taxPct, 6);
  assert.equal(bonuses.militaryPct, 8);
  assert.equal(bonuses.assimilationPct, 10);

  // Verify formEmpireDomain also enacts conquest decisions
  const secondPatch = formEmpireDomain({
    empireId: 'dec_kostantiniyye_kayser',
    nations,
    territories,
    playerNationId: '792',
    tick: 210,
    gameMode: 'EMPIRES_1440',
    newsEvents: [],
  });
  assert.equal(secondPatch.nations?.['792']?.capitalTerritoryId, '792_IST');

  // Verify Büyük Turan Kağanlığı is available for nation 792
  const formables = listFormableCivilizationsFor('792', 'EMPIRES_1440');
  const turan = formables.find((c) => c.id === 'civ_turan_khaganate');
  assert.ok(turan, 'Expected Büyük Turan Kağanlığı in formables for 792');
  const evalRes = evaluateCivilizationFormation({
    civ: turan,
    nation: updatedPlayer,
    nations: patch.nations,
    territories: patch.territories || territories,
    wars: [],
  });
  assert.equal(evalRes.alreadyFormed, false);
});
