import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CRISIS_EVENTS,
  GAME_MODES,
  getArmyGenerationInfo,
  getCommandersForMode,
  getReformsForMode,
  getTechTreeForMode,
} from '../data/world2026Data';
import {
  getScenarioConfig,
  isEarlyEmpireMode,
  isHistoricalScenarioMode,
  isOttomanHeritageMode,
} from '../data/scenarioRegistry';
import {
  HISTORICAL_RULERS_1683,
  HISTORICAL_AI_LORDS_1683,
} from '../data/historicalRulers1683';
import { COMMANDERS_1683, CRISES_1683 } from '../data/commandersAndCrises1683';
import { formatGameDate } from './simulationEngine';
import { initializeWorld2026 } from './worldBuilder';
import { calculateAheadOfTimePenalty } from './researchAndAdvantagesEngine';
import { cleanNationName } from '../utils/formatters';
import { drawNationFlagOnCanvas } from '../map/nationFlagRenderer';
import { DEFAULT_NATIONS_BY_MODE } from '../server/multiplayer/roomTypes';

function createMockFlagCtx() {
  const fillStyles: string[] = [];
  let fillRectCount = 0;
  let arcCount = 0;
  let lineToCount = 0;
  let currentFillStyle = '#000000';
  let currentStrokeStyle = '#000000';

  const ctx = {
    get fillStyle() {
      return currentFillStyle;
    },
    set fillStyle(val: string) {
      currentFillStyle = String(val);
      fillStyles.push(currentFillStyle);
    },
    get strokeStyle() {
      return currentStrokeStyle;
    },
    set strokeStyle(val: string) {
      currentStrokeStyle = String(val);
    },
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    save() {},
    restore() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {
      lineToCount += 1;
    },
    quadraticCurveTo() {},
    bezierCurveTo() {},
    arc() {
      arcCount += 1;
    },
    ellipse() {
      arcCount += 1;
    },
    rect() {},
    clip() {},
    fill() {},
    stroke() {},
    fillRect() {
      fillRectCount += 1;
    },
    strokeRect() {},
    clearRect() {},
    translate() {},
    scale() {},
    rotate() {},
  } as unknown as CanvasRenderingContext2D;

  const isSection23Fallback = (): boolean =>
    fillStyles.includes('rgba(255,255,255,0.12)') &&
    fillStyles.includes('rgba(0,0,0,0.18)') &&
    fillStyles[fillStyles.length - 1] === '#e2c07d' &&
    fillRectCount === 3 &&
    arcCount === 0;

  return {
    ctx,
    isSection23Fallback,
    get drawCount() {
      return fillRectCount + arcCount + lineToCount;
    },
  };
}

test('EMPIRES_1683 registry metadata, start date, and cleanNationName', () => {
  const cfg = getScenarioConfig('EMPIRES_1683');
  assert.equal(cfg.startYear, 1683);
  assert.equal(isEarlyEmpireMode('EMPIRES_1683'), true);
  assert.equal(isOttomanHeritageMode('EMPIRES_1683'), true);
  assert.equal(isHistoricalScenarioMode('EMPIRES_1683'), true);
  assert.ok(GAME_MODES.some((m) => m.id === 'EMPIRES_1683'));
  assert.ok(formatGameDate(0, 'EMPIRES_1683').includes('1683'));
  assert.equal(
    cleanNationName('Osmanlı İmparatorluğu (1683)'),
    'Osmanlı İmparatorluğu'
  );
});

test('EMPIRES_1683 world builds with 4,017 territories, 1683 borders, independent starts, and authentic rulers', () => {
  const world = initializeWorld2026('EMPIRES_1683');
  const territories = Object.values(world.territories);
  const nations = Object.values(world.nations);

  assert.equal(
    territories.length,
    4017,
    `Expected 4017 territories in EMPIRES_1683, got ${territories.length}`
  );
  assert.equal(nations.length, 57, `Expected 57 sovereign nations in EMPIRES_1683, got ${nations.length}`);

  for (const t of territories) {
    assert.ok(
      t.ownerId === 'UNCLAIMED' || world.nations[t.ownerId],
      `Territory ${t.id} has orphan ownerId ${t.ownerId} in EMPIRES_1683`
    );
  }

  for (const n of nations) {
    const cap = world.territories[n.capitalTerritoryId];
    assert.ok(
      cap,
      `Nation ${n.id} (${n.name}) has invalid capitalTerritoryId ${n.capitalTerritoryId}`
    );
    assert.equal(
      cap.ownerId,
      n.id,
      `Nation ${n.id} (${n.name}) does not own its capital ${n.capitalTerritoryId}`
    );
    assert.equal(n.vassalOf, null, `Nation ${n.id} starts independent`);
    assert.ok(n.ruler, `Nation ${n.id} (${n.name}) must have a ruler in 1683`);
    assert.equal(
      n.ruler.birthYear < 1683,
      true,
      `Nation ${n.id} ruler birthYear (${n.ruler.birthYear}) must be < 1683`
    );
  }

  // Key 1683 powers, rulers, and borders
  const ott = world.nations['792'];
  assert.ok(ott, 'Ottoman Empire (792) must exist');
  assert.equal(ott.capitalTerritoryId, '792_IST');
  assert.equal(ott.ruler?.name, 'IV. Mehmed (Avcı)');
  assert.equal(ott.activeGeneralId, 'cmd_1683_kara_mustafa');
  for (const provId of [
    '348',
    '300_CRT',
    '196',
    '368',
    '818',
    '760',
    '804_KMN',
    '792_ERZ',
  ]) {
    assert.equal(
      world.territories[provId]?.ownerId,
      '792',
      `Province ${provId} must belong to Ottomans (792) in 1683`
    );
  }

  // Habsburg Austria (040)
  const hab = world.nations['040'];
  assert.ok(hab, 'Habsburg Austria (040) must exist');
  assert.equal(hab.ruler?.name, 'I. Leopold (Habsburg)');
  assert.equal(world.territories['040']?.ownerId, '040');

  // Polish-Lithuanian Commonwealth (616)
  const plc = world.nations['616'];
  assert.ok(plc, 'Polish-Lithuanian Commonwealth (616) must exist');
  assert.equal(plc.ruler?.name, 'III. Jan Sobieski');
  assert.equal(world.territories['616']?.ownerId, '616');

  // France (250) & Tsardom of Russia (643)
  assert.equal(world.nations['250']?.ruler?.name, 'XIV. Louis (Güneş Kral)');
  assert.ok(world.nations['643']?.ruler?.name.includes('V. İvan'));
  assert.equal(world.territories['804']?.ownerId, '643', 'Left-Bank Ukraine & Kiev (804) should be Russian in 1683');

  // Safavid Persia (364)
  assert.equal(world.nations['364']?.ruler?.name, 'Şah Süleyman (Safevî)');
  assert.equal(world.nations['364']?.stateReligion, 'ISLAM_SHIA');
  assert.equal(world.territories['364_ISF']?.ownerId, '364');

  // Qing China (156), Mughal Empire (356), Maratha (904)
  assert.ok(world.nations['156']?.ruler?.name.includes('Kangxi'));
  assert.equal(world.nations['356']?.ruler?.name, 'Muhyiddin Evrengzib (Âlemgîr)');
  assert.equal(world.territories['356_PNQ']?.ownerId, '904');

  // Ottoman borderland autonomous polities (Crimea, Transylvania, Wallachia, Moldavia)
  assert.equal(world.nations['804']?.ruler?.name, 'Murad Giray');
  assert.equal(world.territories['643_KRR']?.ownerId, '804');
  assert.equal(world.territories['642_CLJ']?.ownerId, '348');
  assert.ok(world.nations['642']?.ruler?.name.includes('Cantacuzino'));
  assert.equal(world.nations['498']?.ruler?.name, 'Gheorghe Duca');

  // Multiplayer defaults must exist in EMPIRES_1683
  const [mpHost, mpGuest] = DEFAULT_NATIONS_BY_MODE.EMPIRES_1683;
  assert.ok(world.nations[mpHost], `Default MP host ${mpHost} missing`);
  assert.ok(world.nations[mpGuest], `Default MP guest ${mpGuest} missing`);
});

test('EMPIRES_1683 flags, techs, penalties, commanders, crises, rulers, and AI lords', () => {
  const world = initializeWorld2026('EMPIRES_1683');
  const fallbackHits: string[] = [];

  for (const nation of Object.values(world.nations)) {
    const mock = createMockFlagCtx();
    drawNationFlagOnCanvas(
      mock.ctx,
      0,
      0,
      66,
      44,
      nation.id,
      nation.flagCode,
      nation.color
    );
    assert.ok(mock.drawCount > 0, `0 flag draw ops for ${nation.id}`);
    if (mock.isSection23Fallback()) {
      fallbackHits.push(`${nation.id} (${nation.flagCode})`);
    }
  }
  assert.deepEqual(fallbackHits, [], `Fallback flags in 1683: ${fallbackHits.join(', ')}`);

  const techs1683 = getTechTreeForMode('EMPIRES_1683');
  assert.equal(techs1683.length, 97);
  assert.equal(techs1683.filter((tech) => !tech.repeatable).length, 96);

  const penT1 = calculateAheadOfTimePenalty({
    tech: { tier: 1, cost: 100 },
    tick: 0,
    gameMode: 'EMPIRES_1683',
  });
  assert.equal(penT1.currentYear, 1683);
  assert.equal(penT1.penaltyPct, 0);

  const cmds1683 = getCommandersForMode('EMPIRES_1683');
  assert.ok(cmds1683.length >= COMMANDERS_1683.length);
  assert.ok(cmds1683.some((c) => c.name.includes('Merzifonlu Kara Mustafa')));

  assert.ok(CRISES_1683.length >= 4);
  for (const c of CRISES_1683) {
    assert.ok(CRISIS_EVENTS.some((e) => e.id === c.id));
  }

  assert.ok(getReformsForMode('EMPIRES_1683').length >= 5);
  assert.ok(getArmyGenerationInfo('EMPIRES_1683', 2).infantryName.length > 0);
  assert.ok(Object.keys(HISTORICAL_RULERS_1683).length >= 55);
  assert.ok(Object.keys(HISTORICAL_AI_LORDS_1683).length >= 3);
});

test('EMPIRES_1683 resolves authentic portraits and advisors for every court without European mismatches', async () => {
  const nodeModule = await import('node:module');
  const regHooks = (
    nodeModule as unknown as {
      registerHooks?: (hooks: {
        load: (url: string, ctx: unknown, next: (u: string, c: unknown) => unknown) => unknown;
      }) => void;
    }
  ).registerHooks;
  regHooks?.({
    load(url, ctx, next) {
      if (/\.(?:jpg|jpeg|png|webp|svg|css)(?:\?.*)?$/i.test(url)) {
        return { format: 'module', shortCircuit: true, source: `export default ${JSON.stringify(url)};` };
      }
      return next(url, ctx);
    },
  });

  const { getRulerPortraitAsset } = await import('../components/common/rulerPortraitArtwork');
  const { resolveAdvisorPortraitAsset } = await import('../components/common/advisorPortraitArtwork');
  const world = initializeWorld2026('EMPIRES_1683');

  for (const nation of Object.values(world.nations)) {
    const asset = getRulerPortraitAsset({
      nationId: nation.id,
      dynastyName: nation.ruler?.dynastyName,
      rulerName: nation.ruler?.name,
      rulerTitle: nation.ruler?.title,
      isElected: nation.ruler?.isElected,
      primaryCulture: nation.primaryCulture,
      stateReligion: nation.stateReligion,
      ideology: nation.ideology,
      gameMode: 'EMPIRES_1683',
    });

    if (nation.stateReligion === 'INDIGENOUS_AMERICAN') {
      assert.equal(asset?.id, 'AMERICAS_INDIGENOUS_RULER');
    } else {
      assert.ok(asset && asset.src.length > 0, `Missing portrait for ${nation.id} (${nation.name})`);
      if (
        nation.stateReligion === 'ISLAM_SUNNI' ||
        nation.stateReligion === 'ISLAM_SHIA' ||
        nation.stateReligion === 'TENGERISM_STEPPE' ||
        nation.stateReligion === 'HINDUISM_VEDIC' ||
        nation.stateReligion === 'BUDDHISM_EAST'
      ) {
        assert.notEqual(
          asset.id,
          'EUROPEAN_MONARCH',
          `Non-European court ${nation.id} (${nation.name}) must not fall back to EUROPEAN_MONARCH`
        );
      }
    }

    const adv = resolveAdvisorPortraitAsset({
      advisorId: `adv_${nation.id}_mil`,
      slot: 'MILITARY',
      portraitVariant: 1,
      culture: nation.primaryCulture,
      religion: nation.stateReligion,
      gameMode: 'EMPIRES_1683',
      excludeSrc: asset?.src,
    });
    assert.ok(adv && adv.src.length > 0, `Missing advisor portrait for ${nation.id}`);
    if (nation.stateReligion === 'BUDDHISM_EAST') {
      assert.equal(adv.culturalSphere, 'EAST_ASIAN', `Buddhist realm ${nation.id} advisor sphere`);
    }
  }
});
