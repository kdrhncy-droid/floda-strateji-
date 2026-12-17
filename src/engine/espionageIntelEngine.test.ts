import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceNationSpyNetworksDaily,
  buildTargetNationIntelDossier,
  getSpyIntelTier,
} from './espionageIntelEngine';
import { handleEspionageAction } from './actions/diplomacy/espionageActions';
import { getOrCreateRelation } from './simulationEngine';
import type { Nation, Territory, WarJustification } from '../types/game';

function makeNation(id: string, name: string, treasury = 1000): Nation {
  return {
    id,
    name,
    flagCode: id,
    color: '#999999',
    capitalTerritoryId: `${id}_1`,
    ideology: 'MONARCHY',
    treasury,
    diplomacyPoints: 100,
    manpower: 15000,
    stability: 78,
    inflation: 2,
    researchPoints: 40,
    taxRate: 25,
    budget: { military: 30, administration: 20, research: 25, infrastructure: 25 },
    aggressiveExpansion: 14,
    unlockedTechs: ['agricultural_tools', 'metallurgy'],
    enactedReforms: [],
    recruitedGeneralIds: [],
    activeGeneralId: null,
    isEliminated: false,
  };
}

function makeTerritory(id: string, ownerId: string, garrison = 2500): Territory {
  return {
    id,
    name: `Province ${id}`,
    ownerId,
    coreOwnerId: ownerId,
    isCapital: true,
    population: 120000,
    economyValue: 18,
    developmentLevel: 1,
    terrain: 'PLAINS',
    resource: 'DEMIR_CELIK',
    buildings: {
      factory: 1,
      barracks: 1,
      fortress: 2,
      university: 1,
      tradeHub: 1,
      supplyDepot: 1,
    },
    garrison,
    units: { infantry: garrison, armor: 0, airDrone: 0 },
    unrest: 0,
    isOccupied: false,
    centroid: [30, 40],
    neighbors: [],
  };
}

test('Intelligence spy deployment, daily progress, recall, and 3-tier dossier', () => {
  const plr = makeNation('PLR', 'Osmanlı');
  const trg = makeNation('TRG', 'Bizans', 420);
  const nations = { PLR: plr, TRG: trg };
  const territories = {
    PLR_1: makeTerritory('PLR_1', 'PLR', 4000),
    TRG_1: makeTerritory('TRG_1', 'TRG', 3200),
  };

  const rel = getOrCreateRelation({}, 'PLR', 'TRG');
  const sent = handleEspionageAction({
    targetNationId: 'TRG',
    action: 'SEND_SPY',
    playerNationId: 'PLR',
    totalPlayerGarrison: 4000,
    playerNation: plr,
    target: trg,
    key: 'PLR_TRG',
    currentRel: rel,
    tick: 5,
    gameMode: 'EMPIRES_1440',
    nations,
    territories,
    relations: { PLR_TRG: rel },
    wars: [],
    movements: [],
    newsEvents: [],
  });
  assert.ok(sent?.nations?.PLR.spyNetworks?.TRG);
  assert.equal(sent?.nations?.PLR.treasury, 880);

  let curNations = sent!.nations!;
  for (let d = 6; d <= 26; d++) {
    const res = advanceNationSpyNetworksDaily({
      nextTick: d,
      nations: curNations,
      territories,
    });
    curNations = res.nations;
  }

  const spy = curNations.PLR.spyNetworks!.TRG;
  assert.equal(getSpyIntelTier(spy.progress), 3);

  const warJustification: WarJustification = {
    id: 'wj_1',
    attackerId: 'TRG',
    targetNationId: 'PLR',
    startedTick: 20,
    durationDays: 10,
    readyTick: 30,
    calledAllyIds: [],
    status: 'PREPARING',
  };

  const dossier = buildTargetNationIntelDossier({
    spy,
    targetNation: curNations.TRG,
    playerNationId: 'PLR',
    nations: curNations,
    territories,
    relations: { PLR_TRG: rel },
    wars: [],
    navalFleets: [],
    warJustifications: [warJustification],
    gameMode: 'EMPIRES_1440',
    tick: 26,
  });

  assert.equal(dossier.tier, 3);
  assert.equal(dossier.tier1?.treasury, 420);
  assert.equal(dossier.tier2?.totalTroops, 3200);
  assert.equal(dossier.tier3?.activeJustifications.length, 1);
  assert.equal(dossier.tier3?.activeJustifications[0].targetsPlayer, true);

  const recalled = handleEspionageAction({
    targetNationId: 'TRG',
    action: 'RECALL_SPY',
    playerNationId: 'PLR',
    totalPlayerGarrison: 4000,
    playerNation: curNations.PLR,
    target: curNations.TRG,
    key: 'PLR_TRG',
    currentRel: rel,
    tick: 27,
    gameMode: 'EMPIRES_1440',
    nations: curNations,
    territories,
    relations: { PLR_TRG: rel },
    wars: [],
    movements: [],
    newsEvents: [],
  });
  assert.equal(recalled?.nations?.PLR.spyNetworks?.TRG, undefined);
});
