import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type {
  ActiveWar,
  DiplomaticRelation,
  Nation,
  NavalFleet,
  ResourceType,
  Territory,
} from '../../types/game';
import {
  cancelTradeConcessionDomain,
  computeGlobalProductMarket,
  computeNationConcessionCashflow,
  computeNavalBlockadeTradeReport,
  computeTradeCountryRankings,
  evaluateTradeConcessionOffer,
  executeTradeConcessionOfferDomain,
  pruneExpiredAndWarTradeConcessions,
} from './tradeConcessionEngine';
import { calculateNationEconomy } from '../simulationEngine';
import { buildNationBudgetLedger } from '../core/menuStatsLedger';

function makeNation(id: string, name: string, treasury = 25000): Nation {
  return {
    id,
    name,
    flagCode: id,
    color: '#c89d54',
    isPlayer: id === 'OTT',
    isEliminated: false,
    treasury,
    manpower: 50000,
    maxManpower: 100000,
    stability: 75,
    inflation: 2,
    warExhaustion: 0,
    researchPoints: 50,
    unlockedTechs: [],
    ideology: 'MONARCHY',
    taxRate: 25,
    budget: { military: 30, infrastructure: 20, research: 20, diplomacy: 10 },
    capitalId: `${id}_1`,
  } as unknown as Nation;
}

function makeTerritory(
  id: string,
  ownerId: string,
  resource: ResourceType,
  overrides: Partial<Territory> = {}
): Territory {
  return {
    id,
    name: `Eyalet ${id}`,
    ownerId,
    coreNationIds: [ownerId],
    assimilationProgress: 100,
    population: 120000,
    baseGdp: 48,
    resource,
    isCoastal: true,
    isOccupied: false,
    rebelHeld: false,
    army: 2000,
    centroid: [30, 40],
    neighbors: [],
    buildings: {
      factory: 1,
      tradeHub: 1,
      shipyard: 1,
      fort: 0,
      barracks: 0,
      road: 0,
      school: 0,
      highSchool: 0,
      university: 0,
      courthouse: 0,
      farm: 0,
      mine: 0,
    },
    ...overrides,
  } as unknown as Territory;
}

describe('tradeConcessionEngine', () => {
  it('computes global product market shares summing ~100% and aggregates Top 5 + Diğer pie slices', () => {
    const ids = ['OTT', 'VEN', 'GEN', 'FRA', 'SPA', 'POR', 'ENG'];
    const nations: Record<string, Nation> = {};
    const territories: Record<string, Territory> = {};
    ids.forEach((id, idx) => {
      nations[id] = makeNation(id, `Devlet ${id}`);
      territories[`${id}_1`] = makeTerritory(`${id}_1`, id, 'IPEK_BAHARAT', {
        baseGdp: 80 - idx * 8,
      });
    });

    const market = computeGlobalProductMarket(territories, nations, []);
    assert.equal(market.length, 1);
    const silk = market[0];
    assert.equal(silk.resource, 'IPEK_BAHARAT');
    assert.equal(silk.producers.length, 7);
    assert.equal(silk.pieSlices.length, 6); // Top 5 + Diğer
    assert.equal(silk.pieSlices[5].id, '__OTHER__');
    const sliceSum = silk.pieSlices.reduce((s, sl) => s + sl.sharePct, 0);
    assert.ok(Math.abs(sliceSum - 100) <= 1.0, `Expected slice sum ~100, got ${sliceSum}`);

    const countries = computeTradeCountryRankings(market, nations, {}, [], 'OTT');
    assert.equal(countries[0].nationId, 'OTT');
    assert.equal(countries[0].topResources[0].resource, 'IPEK_BAHARAT');
  });

  it('evaluates generous/fair/low offers and enforces war, embargo, and treasury blocks', () => {
    const nations: Record<string, Nation> = {
      OTT: makeNation('OTT', 'Osmanlı İmparatorluğu', 50000),
      VEN: makeNation('VEN', 'Venedik Cumhuriyeti', 30000),
    };
    const territories: Record<string, Territory> = {
      OTT_1: makeTerritory('OTT_1', 'OTT', 'DEMIR_CELIK'),
      VEN_1: makeTerritory('VEN_1', 'VEN', 'IPEK_BAHARAT', { baseGdp: 60 }),
    };
    const relations: Record<string, DiplomaticRelation> = {
      'OTT_VEN': {
        nationA: 'OTT',
        nationB: 'VEN',
        score: 25,
        hasTradeAgreement: true,
        isAllied: false,
        hasNonAggression: false,
        hasMilitaryAccess: false,
        hasEmbargo: false,
      } as unknown as DiplomaticRelation,
    };
    const market = computeGlobalProductMarket(territories, nations, []);

    const fairEval = evaluateTradeConcessionOffer({
      direction: 'BUY_CONCESSION',
      resource: 'IPEK_BAHARAT',
      playerNation: nations.OTT,
      targetNation: nations.VEN,
      durationYears: 10,
      offerMultiplier: 1.0,
      market,
      relations,
      wars: [],
      nations,
    });
    assert.equal(fairEval.valuationLabel, 'Adil');
    assert.equal(fairEval.blockedReason, null);
    assert.equal(fairEval.willAccept, true);
    assert.ok(fairEval.playerNetBalanceGold > 0, '10y buy at fair price should yield positive net return');

    const generousEval = evaluateTradeConcessionOffer({
      direction: 'BUY_CONCESSION',
      resource: 'IPEK_BAHARAT',
      playerNation: nations.OTT,
      targetNation: nations.VEN,
      durationYears: 10,
      offerMultiplier: 1.2,
      market,
      relations,
      wars: [],
      nations,
    });
    assert.equal(generousEval.valuationLabel, 'Cömert');
    assert.ok(generousEval.acceptChancePct >= fairEval.acceptChancePct);

    const lowSellEval = evaluateTradeConcessionOffer({
      direction: 'SELL_CONCESSION',
      resource: 'DEMIR_CELIK',
      playerNation: nations.OTT,
      targetNation: nations.VEN,
      durationYears: 5,
      offerMultiplier: 1.25,
      market,
      relations,
      wars: [],
      nations,
    });
    assert.equal(lowSellEval.valuationLabel, 'Düşük');

    const warBlocked = evaluateTradeConcessionOffer({
      direction: 'BUY_CONCESSION',
      resource: 'IPEK_BAHARAT',
      playerNation: nations.OTT,
      targetNation: nations.VEN,
      durationYears: 10,
      offerMultiplier: 1.0,
      market,
      relations,
      wars: [
        {
          id: 'w1',
          attackerId: 'OTT',
          defenderId: 'VEN',
          attackers: ['OTT'],
          defenders: ['VEN'],
        } as unknown as ActiveWar,
      ],
      nations,
    });
    assert.ok(warBlocked.blockedReason?.includes('Savaş'));
    assert.equal(warBlocked.acceptChancePct, 0);

    const poorBlocked = evaluateTradeConcessionOffer({
      direction: 'BUY_CONCESSION',
      resource: 'IPEK_BAHARAT',
      playerNation: { ...nations.OTT, treasury: 50 },
      targetNation: nations.VEN,
      durationYears: 10,
      offerMultiplier: 1.0,
      market,
      relations,
      wars: [],
      nations,
    });
    assert.ok(poorBlocked.blockedReason?.includes('Yetersiz hazine'));
  });

  it('executes a 10-year concession and preserves exact simulationEngine + budget ledger identities', () => {
    const nations: Record<string, Nation> = {
      OTT: makeNation('OTT', 'Osmanlı İmparatorluğu', 80000),
      VEN: makeNation('VEN', 'Venedik Cumhuriyeti', 40000),
    };
    const territories: Record<string, Territory> = {
      OTT_1: makeTerritory('OTT_1', 'OTT', 'DEMIR_CELIK'),
      VEN_1: makeTerritory('VEN_1', 'VEN', 'IPEK_BAHARAT', { baseGdp: 65 }),
    };
    const relations: Record<string, DiplomaticRelation> = {
      'OTT_VEN': {
        nationA: 'OTT',
        nationB: 'VEN',
        score: 30,
        hasTradeAgreement: true,
        isAllied: false,
      } as unknown as DiplomaticRelation,
    };

    const res = executeTradeConcessionOfferDomain({
      direction: 'BUY_CONCESSION',
      resource: 'IPEK_BAHARAT',
      targetNationId: 'VEN',
      durationYears: 10,
      offerMultiplier: 1.0,
      playerNationId: 'OTT',
      nations,
      territories,
      relations,
      wars: [],
      newsEvents: [],
      currentTick: 100,
      dateStr: '10 Nisan 1440',
    });

    assert.equal(res.accepted, true);
    assert.ok(res.nations);
    const updatedOtt = res.nations!.OTT;
    const updatedVen = res.nations!.VEN;
    assert.equal(updatedVen.tradeConcessions?.length, 1);
    const conc = updatedVen.tradeConcessions![0];
    assert.equal(conc.expiresTick, 100 + 3650);
    assert.equal(updatedOtt.treasury, 80000 - conc.upfrontGold);
    assert.equal(updatedVen.treasury, 40000 + conc.upfrontGold);

    const ottEcon = calculateNationEconomy(
      updatedOtt,
      territories,
      res.nations!,
      res.relations!,
      [],
      [],
      'EMPIRES_1440',
      []
    );
    const venEcon = calculateNationEconomy(
      updatedVen,
      territories,
      res.nations!,
      res.relations!,
      [],
      [],
      'EMPIRES_1440',
      []
    );
    assert.equal(ottEcon.concessionIncome, conc.dailyTransferGold);
    assert.equal(venEcon.concessionOutflow, conc.dailyTransferGold);

    const ottLedger = buildNationBudgetLedger(ottEcon, updatedOtt);
    const venLedger = buildNationBudgetLedger(venEcon, updatedVen);
    assert.equal(
      ottLedger.grossDailyIncome - ottLedger.totalOperatingExpense,
      ottEcon.netDailyGold
    );
    assert.equal(
      venLedger.grossDailyIncome - venLedger.totalOperatingExpense,
      venEcon.netDailyGold
    );
    assert.equal(ottLedger.monthly.concessionIncome, conc.dailyTransferGold * 30);
    assert.equal(venLedger.monthly.concessionOutflow, conc.dailyTransferGold * 30);
  });

  it('applies naval blockade reduction to concession inflows and reports blockaded ports', () => {
    const nations: Record<string, Nation> = {
      OTT: makeNation('OTT', 'Osmanlı İmparatorluğu', 50000),
      VEN: makeNation('VEN', 'Venedik Cumhuriyeti', 40000),
      SPA: makeNation('SPA', 'İspanya', 40000),
    };
    nations.VEN.tradeConcessions = [
      {
        id: 'conc_1',
        resource: 'IPEK_BAHARAT',
        grantorNationId: 'VEN',
        holderNationId: 'OTT',
        durationYears: 10,
        startedTick: 10,
        expiresTick: 3660,
        upfrontGold: 12000,
        dailyTransferGold: 20,
      },
    ];

    const clearFlow = computeNationConcessionCashflow('OTT', nations, [], 0);
    assert.equal(clearFlow.concessionIncome, 20);

    const fullBlockadeFlow = computeNationConcessionCashflow('OTT', nations, [], 1.0);
    assert.equal(fullBlockadeFlow.concessionIncome, 10); // -50% maritime cut

    const territories: Record<string, Territory> = {
      OTT_1: makeTerritory('OTT_1', 'OTT', 'DEMIR_CELIK', {
        name: 'İzmir',
        isCoastal: true,
        centroid: [27.1, 38.4],
      }),
    };
    const wars: ActiveWar[] = [
      {
        id: 'w_spa',
        attackerId: 'SPA',
        defenderId: 'OTT',
        attackers: ['SPA'],
        defenders: ['OTT'],
      } as unknown as ActiveWar,
    ];
    const navalFleets: NavalFleet[] = [
      {
        id: 'f1',
        ownerId: 'SPA',
        name: 'İspanyol Donanması',
        coords: [27.15, 38.42],
        homePortTerritoryId: 'SPA_1',
        eraTier: 0,
        ships: { heavy: 2, ranged: 2, fast: 1 },
        morale: 100,
        hpPct: 100,
      },
    ];

    const report = computeNavalBlockadeTradeReport({
      nationId: 'OTT',
      territories,
      nations,
      wars,
      navalFleets,
      blockadePenaltyLoss: 42,
      seizedBlockadeIncome: 0,
      blockadedCorridorCount: 1,
    });
    assert.equal(report.hasAnyActivity, true);
    assert.equal(report.dailyTradeLoss, 42);
    assert.equal(report.monthlyTradeLoss, 1260);
    assert.equal(report.blockadedCorridorCount, 1);
    assert.ok(report.blockadedPortCount >= 1);
    assert.ok(report.blockadingEnemyNames.includes('İspanya'));
  });

  it('prunes expired or war-broken concessions and applies -12 relation on early cancel', () => {
    const nations: Record<string, Nation> = {
      OTT: makeNation('OTT', 'Osmanlı İmparatorluğu'),
      VEN: makeNation('VEN', 'Venedik Cumhuriyeti'),
    };
    nations.VEN.tradeConcessions = [
      {
        id: 'conc_exp',
        resource: 'IPEK_BAHARAT',
        grantorNationId: 'VEN',
        holderNationId: 'OTT',
        durationYears: 5,
        startedTick: 0,
        expiresTick: 1825,
        upfrontGold: 5000,
        dailyTransferGold: 12,
      },
    ];

    const beforeExpiry = pruneExpiredAndWarTradeConcessions(nations, [], 1824, 'OTT');
    assert.equal(beforeExpiry.changedNations.length, 0);

    const onExpiry = pruneExpiredAndWarTradeConcessions(nations, [], 1825, 'OTT');
    assert.equal(onExpiry.changedNations.length, 1);
    assert.equal(onExpiry.changedNations[0].nextConcessions.length, 0);
    assert.equal(onExpiry.playerToasts.length, 1);
    assert.ok(onExpiry.playerToasts[0].includes('sona erdi'));

    const relations: Record<string, DiplomaticRelation> = {
      'OTT_VEN': {
        nationA: 'OTT',
        nationB: 'VEN',
        score: 20,
      } as unknown as DiplomaticRelation,
    };
    const cancelled = cancelTradeConcessionDomain({
      concessionId: 'conc_exp',
      playerNationId: 'OTT',
      nations,
      relations,
    });
    assert.equal(cancelled.nations!.VEN.tradeConcessions?.length, 0);
    assert.equal(cancelled.relations!['OTT_VEN'].score, 8);
  });
});
