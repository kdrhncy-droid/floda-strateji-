import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeWorld2026 } from './worldBuilder';
import { formatGameDate } from './core/combatAndNavalCalc';
import { getGameYearForTick, validateCampaignTimelapse, createInitialTimelapse } from './timelapseEngine';
import { getGameYearFromTick } from './dynastyAndSuccessionEngine';
import { calculateAheadOfTimePenalty } from './researchAndAdvantagesEngine';
import {
  BUILDINGS,
  GAME_MODES,
  IDEOLOGIES,
  computeNationTechMetrics,
  getArmyGenerationInfo,
  getBuildingDisplayName,
  getCommandersForMode,
  getNationTagForMode,
  getReformsForMode,
  getTechTreeForMode,
} from '../data/world2026Data';
import { pickEligibleCrisisEvent } from './tick/tickContext';
import { computeGameTick } from './tickEngine';
import { applyEnemyPeaceDictateDomain, buildEnemyPeaceDictateOffer } from './ai/aiPeaceSettlements';
import { evaluatePlayerAiCommander } from './playerAiCommander';
import { relationKey } from './core/diplomacyHelpers';
import { drawNationFlagOnCanvas } from '../map/nationFlagRenderer';
import {
  STRATEGIC_STRAITS,
  TRADE_CORRIDORS,
  evaluateActiveStraits,
  getProvinceCorridorNames,
  getStraitEraNote,
  getTradeCorridorName,
} from './straitsAndTradeEngine';
import {
  MERCENARY_COMPANIES,
  getMercenaryCompanyDisplayName,
  hireMercenaryDomain,
  recruitUnitDomain,
} from './empireAndArmyActions';
import * as nodeModule from 'node:module';
import { renderOceanAndPolygons } from '../map/mapPolygonRenderer';
import { useGameStore } from '../store/useGameStore';
import { ActiveWar } from '../types/game';

function ensureStaticAssetHook() {
  const g = globalThis as Record<string, unknown>;
  if (g.__flodaHappyDomReady || g.__flodaStaticAssetHookReady) return;
  const regHooks = (
    nodeModule as unknown as {
      registerHooks?: (hooks: {
        load: (url: string, context: unknown, nextLoad: (u: string, c: unknown) => unknown) => unknown;
      }) => void;
    }
  ).registerHooks;
  if (regHooks) {
    regHooks({
      load(url, context, nextLoad) {
        if (/\.(?:jpg|jpeg|png|webp|gif|svg|mp3|ogg|wav|css)(?:\?.*)?$/i.test(url)) {
          return {
            format: 'module',
            shortCircuit: true,
            source: `export default ${JSON.stringify(url)};`,
          };
        }
        return nextLoad(url, context);
      },
    });
  }
  g.__flodaStaticAssetHookReady = true;
}

test('WW2_1934 scenario builds authentic 1 Jan 1934 world borders, leaders, colonies, and capitals', () => {
  const world2026 = initializeWorld2026('STANDARD_2026');
  const world1934 = initializeWorld2026('WW2_1934');

  assert.equal(
    world1934.features.length,
    world2026.features.length,
    '1934 scenario must render 100% of world landmass polygons without holes'
  );
  assert.ok(world1934.features.length >= 1300, 'AoH3 global density must exceed 1300 provinces');

  // Calendar & year helpers
  assert.equal(formatGameDate(0, 'WW2_1934', 8), '1 Oca 1934 · 08:00');
  assert.equal(getGameYearForTick(0, 'WW2_1934'), 1934);
  assert.equal(getGameYearFromTick(365 * 5 + 1, 'WW2_1934'), 1939);

  // Timelapse validation supports WW2_1934
  const tl = createInitialTimelapse({
    gameMode: 'WW2_1934',
    playerNationId: '792',
    nations: world1934.nations,
    territories: world1934.territories,
    tick: 0,
  });
  assert.ok(validateCampaignTimelapse(tl), 'Timelapse validator must accept WW2_1934');

  // Türkiye (Atatürk -> İsmet İnönü) & French Mandate of Hatay with Turkish core
  assert.equal(world1934.nations['792'].name, 'Türkiye Cumhuriyeti');
  assert.equal(world1934.nations['792'].ruler?.name, 'Mustafa Kemal Atatürk');
  assert.equal(world1934.nations['792'].heir?.name, 'İsmet İnönü');
  assert.equal(world1934.territories['792_HTY'].ownerId, '250', 'Hatay should be under French Mandate in Jan 1934');
  assert.equal(world1934.territories['792_HTY'].coreOwnerId, '792', 'Hatay must retain Turkish core in 1934');

  // Germany (East Prussia, Breslau, Stettin) + independent Austria & unified Czechoslovakia
  assert.equal(world1934.nations['276'].ruler?.name, 'Adolf Hitler');
  assert.equal(world1934.nations['276'].color, '#252A2E');
  assert.notEqual(world2026.nations['276'].color, '#252A2E');
  assert.equal(world1934.territories['643_KGD'].ownerId, '276', 'Königsberg (East Prussia) belongs to Germany in 1934');
  assert.equal(world1934.territories['616_WRO'].ownerId, '276', 'Breslau belongs to Germany in 1934');
  assert.equal(world1934.territories['616_SZZ'].ownerId, '276', 'Stettin belongs to Germany in 1934');
  assert.equal(world1934.territories['040'].ownerId, '040', 'Austria is independent in Jan 1934');
  assert.equal(world1934.nations['040'].ruler?.name, 'Engelbert Dollfuss');
  assert.equal(world1934.territories['703'].ownerId, '203', 'Slovakia is part of Czechoslovakia in 1934');
  assert.equal(world1934.territories['804_UZH'].ownerId, '203', 'Subcarpathian Rus belongs to Czechoslovakia in 1934');

  // Second Polish Republic (Kresy, Wilno, Corridor) & Lithuania capital in Kaunas
  assert.equal(world1934.nations['616'].ruler?.name, 'Józef Piłsudski');
  assert.equal(world1934.territories['616_GDN'].ownerId, '616', 'Danzig corridor belongs to Poland in 1934');
  assert.equal(world1934.territories['804_LVV'].ownerId, '616', 'Lwów belongs to Poland in 1934');
  assert.equal(world1934.territories['440'].ownerId, '616', 'Wilno belongs to Poland in 1934');
  assert.equal(world1934.nations['440'].capitalTerritoryId, '440_KUN', 'Lithuania temporary capital is Kaunas in 1934');

  // USSR (Stalin, Leningrad, Stalingrad) & Finland (Viipuri)
  assert.equal(world1934.nations['643'].ruler?.name, 'Josef Stalin');
  assert.equal(world1934.territories['643_LED'].name, 'Leningrad');
  assert.equal(world1934.territories['643_VOG'].name, 'Stalingrad');
  assert.equal(world1934.territories['643_VBG'].ownerId, '246', 'Viipuri belongs to Finland before the Winter War');
  assert.equal(getNationTagForMode('643', 'WW2_1934'), 'SOV');

  // Italy (Libya, Eritrea, Somalia, Rhodes) & Independent Ethiopian Empire (Haile Selassie)
  assert.equal(world1934.nations['380'].ruler?.name, 'Benito Mussolini');
  assert.equal(world1934.territories['434'].ownerId, '380', 'Libya is Italian in 1934');
  assert.equal(world1934.territories['232'].ownerId, '380', 'Eritrea is Italian in 1934');
  assert.equal(world1934.territories['706'].ownerId, '380', 'Somalia is Italian in 1934');
  assert.equal(world1934.territories['300_RHO'].ownerId, '380', 'Rhodes (Dodecanese) is Italian in 1934');
  assert.equal(world1934.territories['231'].ownerId, '231', 'Ethiopia is independent in Jan 1934');
  assert.equal(world1934.nations['231'].ruler?.name, 'Haile Selassie');

  // Imperial Japan, Manchukuo puppet, Republic of China (Nanjing), British Raj
  assert.equal(world1934.nations['392'].ruler?.name, 'İmparator Hirohito');
  assert.equal(world1934.territories['410'].ownerId, '392', 'Korea is under Japanese rule in 1934');
  assert.equal(world1934.territories['158'].ownerId, '392', 'Taiwan is under Japanese rule in 1934');
  assert.equal(world1934.nations['934'].name, 'Mançukuo İmparatorluğu');
  assert.equal(world1934.nations['934'].vassalOf, '392');
  assert.equal(world1934.nations['156'].capitalTerritoryId, '156_NKG');
  assert.equal(world1934.nations['156'].ruler?.name, 'Çan Kay-şek');
  assert.equal(world1934.nations['356'].vassalOf, '826');
  assert.equal(world1934.territories['104'].ownerId, '356', 'Burma is part of British Raj in 1934');

  // Unique city names within every 1934 realm & capital-only starting armies
  const seenNames = new Map<string, Set<string>>();
  for (const t of Object.values(world1934.territories)) {
    const clean = t.name.replace(/^★\s*/, '');
    let set = seenNames.get(t.ownerId);
    if (!set) {
      set = new Set();
      seenNames.set(t.ownerId, set);
    }
    assert.ok(!set.has(clean), `Duplicate 1934 city name "${clean}" in ${t.ownerId}`);
    set.add(clean);
    if (!t.isCapital) {
      assert.equal(t.garrison, 0, `Non-capital 1934 province ${t.id} must start with 0 garrison`);
    } else {
      assert.ok(t.garrison > 0, `Capital 1934 province ${t.id} must start with standing army`);
    }
  }

  // Every 1934 nation must have a valid IdeologyId in IDEOLOGIES (prevents TitleMenuModal crash)
  for (const n of Object.values(world1934.nations)) {
    assert.ok(
      Boolean(IDEOLOGIES[n.ideology]),
      `1934 nation ${n.id} (${n.name}) has invalid ideology "${n.ideology}"`
    );
  }
  const ww2Mode = GAME_MODES.find((m) => m.id === 'WW2_1934');
  assert.equal(ww2Mode?.name, '1934: Fırtına Öncesi Sessizlik');
});

test('WW2_1934 tech tree, army tiers, reforms, generals, crises, and flags are strictly period-authentic', () => {
  const tree1934 = getTechTreeForMode('WW2_1934');
  assert.equal(tree1934.length, 97);
  assert.equal(tree1934.filter((tech) => !tech.repeatable).length, 96);
  for (const tech of tree1934) {
    assert.ok(
      !/SİHA|Kuantum|Yapay Zekâ|2nm|Endüstri 5\.0|Fintech/i.test(
        `${tech.name} ${tech.shortTitle} ${tech.description}`
      ),
      `1934 tech ${tech.id} (${tech.name}) contains anachronistic 2026 terminology`
    );
  }

  const tier1Penalty = calculateAheadOfTimePenalty({
    tech: tree1934.find((t) => t.id === 'mil_1')!,
    tick: 0,
    gameMode: 'WW2_1934',
  });
  assert.equal(tier1Penalty.penaltyPct, 0, 'Tier 1 tech must have 0% ahead-of-time penalty in 1934');

  const gen0 = getArmyGenerationInfo('WW2_1934', 0);
  const gen2 = getArmyGenerationInfo('WW2_1934', 2);
  assert.match(gen0.eraTitle, /1934/);
  assert.match(gen2.eraTitle, /1939/);
  assert.equal(getReformsForMode('WW2_1934').length, 6);
  assert.ok(
    getCommandersForMode('WW2_1934').some((c) => c.name.includes('Fevzi Çakmak')),
    '1934 commanders must include Mareşal Fevzi Çakmak'
  );
  for (let i = 0; i < 12; i++) {
    const ev = pickEligibleCrisisEvent('WW2_1934');
    assert.ok(ev.id.startsWith('crisis_1934_'), `Expected 1934 crisis event, got ${ev.id}`);
  }

  // Render all new 1934 historical flags without throwing
  const noop = () => {};
  const stubGradient = { addColorStop: noop };
  const stubCtx = new Proxy(
    {},
    {
      get: (_target, prop) => {
        if (prop === 'canvas') return { width: 48, height: 32 };
        if (prop === 'createLinearGradient' || prop === 'createRadialGradient') {
          return () => stubGradient;
        }
        return noop;
      },
      set: () => true,
    }
  ) as unknown as CanvasRenderingContext2D;

  for (const code of ['SU', 'DE34', 'ES34', 'YU', 'ROC', 'MAN', 'JP34', 'IT34', 'RAJ']) {
    assert.doesNotThrow(() => {
      drawNationFlagOnCanvas(stubCtx, 0, 0, 36, 24, '792', code, '#DC2626');
    });
  }
});

test('Audit Bugfixes: map selection keeps Military/Economy/Territory drawers open, coalition total-defeat triggers peace dictate & normalizes vassal relation, and AI commander mobilizes allied stationedArmies', () => {
  // 1. Map click preserves MILITARY / ECONOMY / TERRITORY drawer for owned provinces
  useGameStore.getState().selectScenarioMode('WW2_1934');
  useGameStore.getState().selectPlayerNation('792');
  useGameStore.getState().startNewGame();
  useGameStore.getState().setActiveTab('MILITARY');
  useGameStore.getState().selectTerritoryOnMap('792_IST');
  assert.equal(
    useGameStore.getState().activeTab,
    'MILITARY',
    'Clicking owned province on map must keep MILITARY drawer open for 1-click recruitment'
  );
  assert.equal(useGameStore.getState().selectedTerritoryId, '792_IST');

  // 2. Coalition junior-partner losing all provinces triggers EnemyPeaceDictateModal & normalizes vassal relation
  const world = initializeWorld2026('WW2_1934');
  const territories = { ...world.territories };
  for (const t of Object.values(territories)) {
    if (t.ownerId === '008') {
      territories[t.id] = {
        ...t,
        ownerId: '688',
        isOccupied: true,
        occupiedById: '688',
        occupiedFromId: '008',
        garrison: 2000,
      };
    }
  }
  const coalitionWar: ActiveWar = {
    id: 'war_coal_test',
    name: 'Balkan Savaşı',
    attackerId: '688',
    defenderId: '380',
    attackers: ['688'],
    defenders: ['380', '008'],
    startedTick: 1,
    casualtiesAttacker: 0,
    casualtiesDefender: 5000,
    attackerWarScore: 35,
  };
  const tickOut = computeGameTick({
    tick: 14,
    hour: 22,
    hoursStep: 4,
    speed: 1,
    gameMode: 'WW2_1934',
    playerNationId: '008',
    nations: world.nations,
    territories,
    relations: world.relations,
    wars: [coalitionWar],
    battles: [],
    movements: [],
    seaArmies: [],
    newsEvents: [],
    diplomaticEnvoys: [],
    settings: useGameStore.getState().settings,
  });
  assert.ok(
    tickOut.triggeredEnemyPeaceDictate,
    'Junior coalition partner player with 0 remaining homeland provinces must receive EnemyPeaceDictateOffer'
  );

  // Applying vassalize dictate normalizes overlord-vassal relation >= +25 and removes junior partner from war cleanly
  const vTerrs = { ...world.territories };
  for (const t of Object.values(vTerrs)) {
    if (t.ownerId === '792') {
      vTerrs[t.id] = {
        ...t,
        ownerId: '688',
        isOccupied: true,
        occupiedById: '688',
        occupiedFromId: '792',
      };
    }
  }
  const vOffer = buildEnemyPeaceDictateOffer({
    war: coalitionWar,
    winnerNationId: '688',
    playerNationId: '792',
    nextTick: 15,
    nations: world.nations,
    territories: vTerrs,
  });
  assert.ok(vOffer);
  const relKey = relationKey('792', '688');
  const hostileRelations = {
    ...world.relations,
    [relKey]: {
      nationA: '688',
      nationB: '792',
      score: -100,
      isAllied: false,
      allianceType: null,
      hasNonAggression: false,
      hasTradeAgreement: false,
      hasEmbargo: true,
      embargoingNationIds: ['688'],
      hasMilitaryAccess: false,
      truceUntilTick: 0,
    },
  };
  const settled = applyEnemyPeaceDictateDomain({
    offer: { ...vOffer!, vassalizePlayer: true, annexedTerritoryIds: ['792_EDR'] },
    playerNationId: '792',
    tick: 15,
    gameMode: 'WW2_1934',
    nations: world.nations,
    territories: world.territories,
    relations: hostileRelations,
    wars: [
      {
        ...coalitionWar,
        defenders: ['380', '792'],
      },
    ],
    battles: [],
    movements: [],
    newsEvents: [],
  });
  assert.equal(settled.nations['792'].vassalOf, '688');
  assert.ok(
    settled.relations[relKey].score >= 25,
    `Expected overlord-vassal relation >= 25, got ${settled.relations[relKey].score}`
  );
  assert.equal(settled.relations[relKey].hasEmbargo, false);
  assert.equal(settled.relations[relKey].hasMilitaryAccess, true);
  assert.equal(
    settled.wars[0]?.defenders.includes('792'),
    false,
    'Junior coalition partner signing separate peace dictate must exit the ongoing AI war'
  );

  // 3. Player AI Commander mobilizes player stationedArmies parked inside an allied border city
  const allyTerr = { ...world.territories['300_AXD'] };
  const enemyTerr = { ...world.territories['100_PDV'], garrison: 1000 };
  const testTerrs = {
    ...world.territories,
    '300_AXD': {
      ...allyTerr,
      neighbors: Array.from(new Set([...allyTerr.neighbors, '100_PDV'])),
      stationedArmies: [
        {
          id: 'sta_tur_1',
          ownerId: '792',
          troops: 12000,
          units: { infantry: 9000, armor: 2000, airDrone: 1000 },
        },
      ],
    },
    '100_PDV': {
      ...enemyTerr,
      neighbors: Array.from(new Set([...enemyTerr.neighbors, '300_AXD'])),
    },
  };
  const allyRelKey = relationKey('792', '300');
  const aiOut = evaluatePlayerAiCommander({
    tick: 10,
    playerNationId: '792',
    stance: 'AGGRESSIVE',
    nations: world.nations,
    territories: testTerrs,
    relations: {
      ...world.relations,
      [allyRelKey]: {
        nationA: '300',
        nationB: '792',
        score: 80,
        isAllied: true,
        allianceType: 'OFFENSIVE' as const,
        hasNonAggression: true,
        hasTradeAgreement: true,
        hasEmbargo: false,
        embargoingNationIds: [],
        hasMilitaryAccess: true,
        truceUntilTick: 0,
      },
    },
    wars: [
      {
        id: 'w_tur_bul',
        name: 'Trakya Harekâtı',
        attackerId: '792',
        defenderId: '100',
        attackers: ['792', '300'],
        defenders: ['100'],
        startedTick: 1,
        casualtiesAttacker: 0,
        casualtiesDefender: 0,
        attackerWarScore: 0,
      },
    ],
    battles: [],
    movements: [],
    seaArmies: [],
  });
  assert.ok(aiOut, 'AI Commander output should be defined during active war');
  assert.ok(
    aiOut!.newMovements.some((m) => m.fromTerritoryId === '300_AXD' && m.ownerId === '792'),
    'AI Commander must mobilize player stationedArmies from allied territory toward enemy front'
  );
});

test('WW2_1934 buildings, mercenaries, trade corridors, straits, tech curve, and unit artwork have zero 2026 anachronisms', async () => {
  ensureStaticAssetHook();
  const { getUnitVisualEraLabel, resolveUnitVisualEraIndex } = await import(
    '../components/drawers/buildingArtwork'
  );
  const anachronisticRe = /SİHA|Kuantum|Yarı İletken|Veri Enstitüsü|Süper Tanker|Otoyol|2026/i;

  for (const b of BUILDINGS) {
    const label = getBuildingDisplayName(b, 'WW2_1934');
    assert.ok(!anachronisticRe.test(label), `1934 building "${b.id}" label "${label}" is anachronistic`);
  }

  for (const merc of MERCENARY_COMPANIES) {
    const label = getMercenaryCompanyDisplayName(merc, 'WW2_1934');
    assert.ok(!anachronisticRe.test(label), `1934 mercenary "${merc.id}" label "${label}" is anachronistic`);
  }

  for (const corr of TRADE_CORRIDORS) {
    const label = getTradeCorridorName(corr, 'WW2_1934');
    assert.ok(!anachronisticRe.test(label), `1934 trade corridor "${corr.id}" label "${label}" is anachronistic`);
  }

  for (const st of STRATEGIC_STRAITS) {
    const note = getStraitEraNote(st, 'WW2_1934');
    assert.ok(!anachronisticRe.test(note), `1934 strait "${st.id}" note "${note}" is anachronistic`);
  }

  assert.ok(
    getProvinceCorridorNames('792_IST', 'WW2_1934').some((n) => n.includes('Demiryolu') || n.includes('Boğazlar')),
    'Istanbul trade corridors in 1934 must use period names'
  );

  // Unit artwork stays in Era 2 (WW2 industrial/mechanized) for tiers 0..6, only switching to Era 3 at tier 7
  for (let tier = 0; tier <= 6; tier++) {
    assert.equal(
      resolveUnitVisualEraIndex('WW2_1934', tier),
      2,
      `WW2_1934 tier ${tier} must use Era 2 industrial/WW2 artwork`
    );
  }
  assert.equal(resolveUnitVisualEraIndex('WW2_1934', 7), 3);
  assert.equal(getUnitVisualEraLabel('WW2_1934', 2), 'Cihan Harbi Çağı');

  const world1934 = initializeWorld2026('WW2_1934');
  const metrics1934 = computeNationTechMetrics(world1934.nations['792'], world1934.territories, 'WW2_1934', 10);
  assert.ok(metrics1934.techLevel >= 5.0 && metrics1934.techLevel < 9.5, '1934 Türkiye starts in interwar tech range');
  assert.equal(metrics1934.eraLabel, 'İki Savaş Arası Silahlanma (1934)');

  // Recruiting airDrone & hiring heavy siege merc in 1934 queues period-authentic labels
  const capId = world1934.nations['792'].capitalTerritoryId;
  const richNations = {
    ...world1934.nations,
    '792': { ...world1934.nations['792'], treasury: 20000, manpower: 20000 },
  };
  const recPatch = recruitUnitDomain({
    territoryId: capId,
    unitType: 'airDrone',
    amount: 1000,
    baseGoldCost: 260,
    territories: world1934.territories,
    nations: richNations,
    playerNationId: '792',
    gameMode: 'WW2_1934',
    tick: 1,
  });
  const recLabel = recPatch.territories?.[capId]?.recruitmentQueue?.[0]?.label || '';
  assert.ok(recLabel.includes('Topçu') && !/SİHA/i.test(recLabel), `Expected Topçu label, got "${recLabel}"`);

  const mercPatch = hireMercenaryDomain({
    territoryId: capId,
    companyId: 'merc_siege_corps',
    territories: world1934.territories,
    nations: richNations,
    playerNationId: '792',
    gameMode: 'WW2_1934',
    tick: 1,
  });
  const mercLabel = mercPatch.territories?.[capId]?.recruitmentQueue?.[0]?.label || '';
  assert.equal(mercLabel, 'Ağır Obüs & İstihkâm Kolordusu');
});

test('Redesigned octagonal brass-and-obsidian harbor crests render cleanly across all scenarios and zoom levels', () => {
  const modes = ['EMPIRES_1440', 'WW2_1934', 'STANDARD_2026'] as const;
  const noop = () => {};
  const stubGrad = { addColorStop: noop };
  const strokeCalls: string[] = [];
  const stubCtx = new Proxy(
    {},
    {
      get: (_t, prop) => {
        if (prop === 'canvas') return { width: 1280, height: 720 };
        if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => stubGrad;
        if (prop === 'measureText') return () => ({ width: 24 });
        return noop;
      },
      set: (_t, prop, value) => {
        if (prop === 'strokeStyle' && typeof value === 'string') {
          strokeCalls.push(value);
        }
        return true;
      },
    }
  ) as unknown as CanvasRenderingContext2D;

  const mockProjection = ((coord: [number, number]) => [coord[0] * 3 + 500, 350 - coord[1] * 3]) as unknown as Parameters<
    typeof renderOceanAndPolygons
  >[0]['projection'];

  for (const gameMode of modes) {
    const world = initializeWorld2026(gameMode);
    const activeStraits = evaluateActiveStraits(world.territories, []);
    assert.equal(activeStraits.length, STRATEGIC_STRAITS.length, `${gameMode} must expose all strategic straits`);

    for (const [mapMode, k] of [
      ['POLITICAL', 1.2],
      ['POLITICAL', 3.0],
      ['ECONOMIC', 2.2],
    ] as const) {
      strokeCalls.length = 0;
      assert.doesNotThrow(() => {
        renderOceanAndPolygons({
          ctx: stubCtx,
          width: 1280,
          height: 720,
          transform: { k, x: 0, y: 0 },
          cache: {
            dimsKey: '1280x720',
            paths: {},
            spherePath: null,
            graticulePath: null,
            spatialTree: { all: () => [] } as unknown as Parameters<
              typeof renderOceanAndPolygons
            >[0]['cache']['spatialTree'],
          },
          visibleFeatures: [],
          territories: world.territories,
          nations: world.nations,
          relations: world.relations,
          wars: [],
          movements: [],
          projection: mockProjection,
          mapMode,
          playerNationId: '792',
          selectedTerritoryId: null,
          armyOrderSourceId: null,
          fogOfWarEnabled: false,
          visibleTerritoryIds: new Set(Object.keys(world.territories)),
          tick: 0,
          gameMode,
        });
      });

      assert.ok(
        !strokeCalls.includes('#38BDF8'),
        `${gameMode} (${mapMode} @ k=${k}) must not use old neon-cyan #38BDF8 port rim`
      );
    }
  }
});
