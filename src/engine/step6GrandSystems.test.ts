import test from 'node:test';
import assert from 'node:assert/strict';
import type { ActiveWar, Nation, NavalFleet, Territory } from '../types/game';
import {
  deployOneClickFrontlineDomain,
  findFrontlineCandidates,
} from './frontlineAssignmentEngine';
import {
  assignAdmiralToFleetDomain,
  computeAdmiralFleetBonuses,
  findFleetAdmiral,
  getAvailableAdmiralPool,
  hireNavalAdmiralDomain,
} from './admiralEngine';
import { computeFleetStats } from './navalFleetEngine';
import {
  evaluateWeeklyGreatCanalEvents,
  resolveGreatCanalStatuses,
} from './canalEventsEngine';
import { evaluateWeeklyRefugeeFlows } from './refugeeFlowEngine';
import {
  computeCultureFamilyReport,
  computeNationCurrencyReport,
  resolveNationCurrency,
} from './cultureFamilyAndCurrency';
import { buildCompactLiveTickerItems } from './liveEventTicker';

function makeNation(overrides: Partial<Nation> & { id: string; name: string }): Nation {
  return {
    flagCode: 'tr',
    color: '#c8102e',
    capitalTerritoryId: 'p1',
    ideology: 'MONARCHY',
    treasury: 5000,
    manpower: 10000,
    stability: 78,
    inflation: 2.5,
    researchPoints: 100,
    taxRate: 30,
    budget: { taxation: 30, military: 30, goods: 20, research: 20 } as any,
    aggressiveExpansion: 0,
    unlockedTechs: [],
    enactedReforms: [],
    recruitedGeneralIds: [],
    activeGeneralId: null,
    isEliminated: false,
    ...overrides,
  };
}

function makeTerritory(
  overrides: Partial<Territory> & { id: string; name: string; ownerId: string }
): Territory {
  return {
    centroid: [30, 40],
    population: 1200,
    baseGdp: 40,
    garrison: 2000,
    resource: 'TAHIL',
    neighbors: [],
    isCapital: false,
    isCoastal: false,
    buildings: {},
    ...overrides,
  } as Territory;
}

test('Step 6.1: One-Click Frontline distributes interior reserves across active enemy border provinces', () => {
  const nations: Record<string, Nation> = {
    '792': makeNation({ id: '792', name: 'Osmanlı', capitalTerritoryId: 'ankara' }),
    '300': makeNation({ id: '300', name: 'Bizans', capitalTerritoryId: 'athens' }),
  };
  const territories: Record<string, Territory> = {
    ankara: makeTerritory({
      id: 'ankara',
      name: 'Ankara',
      ownerId: '792',
      garrison: 6000,
      neighbors: ['edirne', 'selanik'],
      centroid: [32.8, 39.9],
    }),
    konya: makeTerritory({
      id: 'konya',
      name: 'Konya',
      ownerId: '792',
      garrison: 4500,
      neighbors: ['ankara', 'selanik'],
      centroid: [32.5, 37.8],
    }),
    edirne: makeTerritory({
      id: 'edirne',
      name: 'Edirne',
      ownerId: '792',
      garrison: 1200,
      neighbors: ['ankara', 'athens'],
      centroid: [26.5, 41.6],
    }),
    selanik: makeTerritory({
      id: 'selanik',
      name: 'Selanik',
      ownerId: '792',
      garrison: 800,
      neighbors: ['ankara', 'konya', 'athens'],
      centroid: [22.9, 40.6],
    }),
    athens: makeTerritory({
      id: 'athens',
      name: 'Atina',
      ownerId: '300',
      garrison: 5000,
      neighbors: ['edirne', 'selanik'],
      centroid: [23.7, 37.9],
    }),
  };
  const wars: ActiveWar[] = [
    {
      id: 'war_1',
      name: 'Osmanlı-Bizans Savaşı',
      attackerId: '792',
      defenderId: '300',
      attackers: ['792'],
      defenders: ['300'],
      startedTick: 1,
      attackerWarScore: 0,
      casualtiesAttacker: 0,
      casualtiesDefender: 0,
    },
  ];

  const candidates = findFrontlineCandidates({
    playerNationId: '792',
    territories,
    nations,
    wars,
  });
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].isAtWar, true);
  assert.equal(candidates[0].borderProvinceIds.length, 2);

  const res = deployOneClickFrontlineDomain({
    playerNationId: '792',
    territories,
    nations,
    relations: {},
    wars,
    battles: [],
    movements: [],
  });

  assert.equal(res.dispatchedMovements, 2);
  assert.ok(res.dispatchedTroops > 4000);
  assert.equal(res.borderProvinceCount, 2);
  const newMovements = res.patch.movements || [];
  assert.equal(newMovements.length, 2);
  const targets = new Set(newMovements.map((m) => m.finalDestinationId));
  assert.ok(targets.has('edirne') || targets.has('selanik'));
  // Safe garrison floor preserved in interior cities
  assert.ok((res.patch.territories?.ankara.garrison || 0) >= 200);
});

test('Step 6.2: Portraited Naval Admirals can be hired, assigned exclusively to fleets, and boost combat & speed', () => {
  const nations: Record<string, Nation> = {
    '792': makeNation({ id: '792', name: 'Osmanlı İmparatorluğu', treasury: 3000 }),
  };

  const pool1440 = getAvailableAdmiralPool({
    nationId: '792',
    gameMode: 'EMPIRES_1440',
  });
  assert.equal(pool1440[0].id, 'adm_barbaros');
  assert.equal(pool1440[0].portraitKey, 'OTTOMAN_MED');

  const pool2026 = getAvailableAdmiralPool({
    nationId: '792',
    gameMode: 'STANDARD_2026',
  });
  assert.equal(pool2026[0].portraitKey, 'MODERN_NAVY');

  const hireRes = hireNavalAdmiralDomain({
    nationId: '792',
    admiralId: 'adm_barbaros',
    nations,
    gameMode: 'EMPIRES_1440',
    currentTick: 10,
  });
  assert.ok(hireRes.nations && hireRes.hiredAdmiral);
  assert.equal(hireRes.nations['792'].treasury, 3000 - pool1440[0].hireCost);

  const fleets: NavalFleet[] = [
    {
      id: 'fleet_1',
      ownerId: '792',
      name: 'Akdeniz Donanması',
      coords: [28, 36],
      homePortTerritoryId: 'p1',
      eraTier: 0,
      ships: { heavy: 2, ranged: 2, fast: 2 },
      morale: 100,
      hpPct: 100,
    },
    {
      id: 'fleet_2',
      ownerId: '792',
      name: 'Karadeniz Filosu',
      coords: [32, 42],
      homePortTerritoryId: 'p1',
      eraTier: 0,
      ships: { heavy: 1, ranged: 1, fast: 1 },
      morale: 100,
      hpPct: 100,
    },
  ];

  const assign1 = assignAdmiralToFleetDomain({
    nationId: '792',
    fleetId: 'fleet_1',
    admiralId: 'adm_barbaros',
    nations: hireRes.nations,
    navalFleets: fleets,
  });
  assert.equal(assign1.navalFleets?.[0].admiralId, 'adm_barbaros');

  // Reassigning same admiral to fleet_2 clears fleet_1 cleanly
  const assign2 = assignAdmiralToFleetDomain({
    nationId: '792',
    fleetId: 'fleet_2',
    admiralId: 'adm_barbaros',
    nations: hireRes.nations,
    navalFleets: assign1.navalFleets!,
  });
  assert.equal(assign2.navalFleets?.[0].admiralId, undefined);
  assert.equal(assign2.navalFleets?.[1].admiralId, 'adm_barbaros');

  const baseStats = computeFleetStats(fleets[1], 1);
  const adm = findFleetAdmiral(assign2.navalFleets![1], hireRes.nations);
  const buffedStats = computeFleetStats(
    assign2.navalFleets![1],
    1,
    computeAdmiralFleetBonuses(adm)
  );
  assert.ok(buffedStats.attackPower > baseStats.attackPower);
  assert.ok(buffedStats.defensePower > baseStats.defensePower);
  assert.ok(buffedStats.speedMult > baseStats.speedMult);
});

test('Step 6.3: Great Canals (Suez 1869, Kiel 1895, Panama 1914) open historically and pay controller tolls', () => {
  const nations: Record<string, Nation> = {
    '818': makeNation({ id: '818', name: 'Mısır', treasury: 1000 }),
    '276': makeNation({ id: '276', name: 'Almanya', treasury: 1000 }),
    '591': makeNation({ id: '591', name: 'Panama', treasury: 1000 }),
  };
  const territories: Record<string, Territory> = {
    suez_p: makeTerritory({ id: 'suez_p', name: 'Süveyş', ownerId: '818', centroid: [32.3, 30.6] }),
    kiel_p: makeTerritory({ id: 'kiel_p', name: 'Holstein', ownerId: '276', centroid: [9.7, 54.2] }),
    panama_p: makeTerritory({ id: 'panama_p', name: 'Panama', ownerId: '591', centroid: [-79.6, 9.1] }),
  };

  // In 1440 none are open yet
  const st1440 = resolveGreatCanalStatuses({
    territories,
    nations,
    tick: 0,
    gameMode: 'EMPIRES_1440',
  });
  assert.equal(st1440.filter((s) => s.isOpen).length, 0);

  // In 1876 Suez is open, Kiel opens in 19 years (tick ~ 19 * 365)
  const st1876 = resolveGreatCanalStatuses({
    territories,
    nations,
    tick: 0,
    gameMode: 'SICK_MAN_1876',
  });
  assert.equal(st1876.find((s) => s.canal.id === 'SUEZ')?.isOpen, true);
  assert.equal(st1876.find((s) => s.canal.id === 'KIEL')?.isOpen, false);

  // Crossing 1895 triggers Kiel Canal opening event + weekly toll payout
  const kielOpenTick = (1895 - 1876) * 365;
  const kielEvent = evaluateWeeklyGreatCanalEvents({
    territories,
    nations,
    tick: kielOpenTick,
    gameMode: 'SICK_MAN_1876',
    playerNationId: '276',
  });
  assert.equal(kielEvent.newlyOpenedCanals.length, 1);
  assert.equal(kielEvent.newlyOpenedCanals[0].canal.id, 'KIEL');
  assert.ok((kielEvent.changedNations['276']?.treasury || 0) > 1000);
  assert.ok(kielEvent.newsItems[0].title.includes('Kiel Kanalı'));
});

test('Step 6.4: Wartime Refugee Flows displace civilians from besieged provinces and respect policy choice', () => {
  const nationsBase: Record<string, Nation> = {
    '792': makeNation({ id: '792', name: 'Türkiye', stability: 80, manpower: 5000, refugeePolicy: 'OPEN_DOORS' }),
    '760': makeNation({ id: '760', name: 'Suriye', stability: 50, manpower: 2000 }),
    '368': makeNation({ id: '368', name: 'Irak', stability: 50, manpower: 2000 }),
  };
  const territories: Record<string, Territory> = {
    aleppo: makeTerritory({
      id: 'aleppo',
      name: 'Halep',
      ownerId: '760',
      population: 4000,
      neighbors: ['gaziantep'],
      siege: { attackerId: '368', progress: 45, attackerTroops: 3000 } as any,
    }),
    gaziantep: makeTerritory({
      id: 'gaziantep',
      name: 'Gaziantep',
      ownerId: '792',
      population: 3000,
      neighbors: ['aleppo'],
    }),
  };
  const wars: ActiveWar[] = [
    {
      id: 'w1',
      name: 'Sınır Savaşı',
      attackerId: '368',
      defenderId: '760',
      attackers: ['368'],
      defenders: ['760'],
      startedTick: 1,
      attackerWarScore: 0,
      casualtiesAttacker: 0,
      casualtiesDefender: 0,
    },
  ];

  const openRes = evaluateWeeklyRefugeeFlows({
    territories,
    nations: nationsBase,
    wars,
    tick: 14,
    playerNationId: '792',
  });
  assert.equal(openRes.waves.length, 1);
  assert.ok(openRes.changedTerritories.gaziantep.population > 3000);
  assert.ok(openRes.changedTerritories.aleppo.population < 4000);
  assert.ok(openRes.changedNations['792'].manpower > 5000);

  const strictNations = {
    ...nationsBase,
    '792': { ...nationsBase['792'], refugeePolicy: 'BORDER_CONTROL' as const },
  };
  const strictRes = evaluateWeeklyRefugeeFlows({
    territories,
    nations: strictNations,
    wars,
    tick: 14,
    playerNationId: '792',
  });
  assert.ok(strictRes.waves[0].admittedCount < openRes.waves[0].admittedCount);
  assert.equal(strictRes.changedNations['792'].stability, 80);
  assert.ok(openRes.changedNations['792'].stability < 80);
});

test('Step 6.5: Culture Families group cultures cleanly and National Currencies adapt by era and inflation', () => {
  const nations: Record<string, Nation> = {
    '792': makeNation({ id: '792', name: 'Osmanlı', primaryCulture: 'TURKIC_OGHUZ', inflation: 3, stability: 85 }),
    '276': makeNation({ id: '276', name: 'Almanya', primaryCulture: 'GERMANIC_CENTRAL', inflation: 28, stability: 45 }),
  };
  const territories: Record<string, Territory> = {
    t1: makeTerritory({ id: 't1', name: 'İstanbul', ownerId: '792', population: 3000, culture: 'TURKIC_OGHUZ' }),
    t2: makeTerritory({ id: 't2', name: 'Berlin', ownerId: '276', population: 2000, culture: 'GERMANIC_CENTRAL' }),
  };

  const report = computeCultureFamilyReport(territories, nations);
  assert.equal(report.totalWorldPopulation, 5000);
  assert.equal(report.families.length, 2);
  assert.equal(report.families[0].id, 'TURKIC_ALTAIC');
  assert.equal(report.families[0].worldSharePct, 60);

  assert.equal(resolveNationCurrency('792', 'EMPIRES_1440').name, 'Osmanlı Akçesi');
  assert.equal(resolveNationCurrency('792', 'SICK_MAN_1876').name, 'Osmanlı Lirası');
  assert.equal(resolveNationCurrency('792', 'STANDARD_2026').symbol, '₺');
  assert.equal(resolveNationCurrency('276', 'STANDARD_2026').symbol, '€');

  const strongCur = computeNationCurrencyReport(nations['792'], 'STANDARD_2026');
  const weakCur = computeNationCurrencyReport(nations['276'], 'STANDARD_2026');
  assert.ok(strongCur.strengthIndex > weakCur.strengthIndex + 25);
});

test('Step 6.6: Compact Live Event Ticker surfaces active battles first and caps cleanly at 3 lines', () => {
  const nations: Record<string, Nation> = {
    '792': makeNation({ id: '792', name: 'Türkiye' }),
    '300': makeNation({ id: '300', name: 'Yunanistan' }),
  };
  const territories: Record<string, Territory> = {
    izmir: makeTerritory({ id: 'izmir', name: 'İzmir', ownerId: '792', centroid: [27.1, 38.4] }),
  };
  const items = buildCompactLiveTickerItems({
    playerNationId: '792',
    tick: 30,
    gameMode: 'STANDARD_2026',
    nations,
    territories,
    battles: [
      {
        id: 'b1',
        territoryId: 'izmir',
        attackerId: '300',
        defenderId: '792',
        attackerTroops: 3000,
        defenderTroops: 4000,
        attackerMorale: 80,
        defenderMorale: 85,
        round: 2,
      } as any,
    ],
    navalBattles: [],
    newsEvents: [
      { id: 'n1', tick: 28, dateStr: '28 Oca 2026', title: 'Süveyş Kanalı Hizmete Açıldı', description: '', type: 'ECONOMY' },
      { id: 'n2', tick: 25, dateStr: '25 Oca 2026', title: 'Mülteci Akışı: Halep → Gaziantep', description: '', type: 'REFORM' },
      { id: 'n3', tick: 20, dateStr: '20 Oca 2026', title: 'Barış İmzalandı', description: '', type: 'PEACE' },
    ],
    maxItems: 3,
  });

  assert.equal(items.length, 3);
  assert.equal(items[0].badge, 'MUHAREBE');
  assert.equal(items[0].focusTerritoryId, 'izmir');
  assert.equal(items[1].badge, 'KANAL');
  assert.equal(items[2].badge, 'MÜLTECİ');
});
