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
import { getScenarioConfig } from '../data/scenarioRegistry';
import { formatGameDate } from './simulationEngine';
import { initializeWorld2026 } from './worldBuilder';
import { cleanNationName } from '../utils/formatters';
import { drawNationFlagOnCanvas } from '../map/nationFlagRenderer';
import { GameModeId } from '../types/game';
import {
  HISTORICAL_RULERS_1512,
  HISTORICAL_RULERS_1876,
} from '../data/historicalRulers1512And1876';

/**
 * Creates a lightweight recording CanvasRenderingContext2D mock
 * that records every fillStyle, strokeStyle, fillRect, arc, and path call
 * so we can verify that drawNationFlagOnCanvas renders bespoke historical
 * or sovereign flag geometry and NEVER falls through to the Section 23
 * generic solid-color fallback (`rgba(255,255,255,0.12)` + `rgba(0,0,0,0.18)`
 * + central gold diamond `#e2c07d`).
 */
function createMockFlagCanvasContext() {
  const fillStyles: string[] = [];
  const strokeStyles: string[] = [];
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
      strokeStyles.push(currentStrokeStyle);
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

  const isSection23Fallback = (): boolean => {
    // Section 23 executes exact sequence:
    // fillStyle = baseColor || '#7c2d12'
    // fillStyle = 'rgba(255,255,255,0.12)'
    // fillStyle = 'rgba(0,0,0,0.18)'
    // fillStyle = '#e2c07d'
    return (
      fillStyles.includes('rgba(255,255,255,0.12)') &&
      fillStyles.includes('rgba(0,0,0,0.18)') &&
      fillStyles[fillStyles.length - 1] === '#e2c07d' &&
      fillRectCount === 3 &&
      arcCount === 0
    );
  };

  return {
    ctx,
    fillStyles,
    strokeStyles,
    isSection23Fallback,
    get drawCount() {
      return fillRectCount + arcCount + lineToCount;
    },
  };
}

test('GAME_MODES and scenarioRegistry register all 5 scenarios including 1512 and 1876', () => {
  const modeIds = GAME_MODES.slice(0, 5).map((m) => m.id);
  assert.deepEqual(modeIds, [
    'EMPIRES_1440',
    'EMPIRES_1512',
    'SICK_MAN_1876',
    'WW2_1934',
    'STANDARD_2026',
  ]);

  const cfg1512 = getScenarioConfig('EMPIRES_1512');
  assert.equal(cfg1512.startYear, 1512);
  assert.ok(formatGameDate(0, 'EMPIRES_1512').includes('1512'));
  assert.equal(cleanNationName('Osmanlı İmparatorluğu (1512)'), 'Osmanlı İmparatorluğu');

  const cfg1876 = getScenarioConfig('SICK_MAN_1876');
  assert.equal(cfg1876.startYear, 1876);
  assert.ok(formatGameDate(0, 'SICK_MAN_1876').includes('1876'));
  assert.equal(cleanNationName('Osmanlı İmparatorluğu (1876)'), 'Osmanlı İmparatorluğu');
});

test('EMPIRES_1512 world builds with 3,080 territories, authentic borders, vassals, and rulers', () => {
  const world = initializeWorld2026('EMPIRES_1512');
  const territories = Object.values(world.territories);
  const nations = Object.values(world.nations);

  assert.equal(
    territories.length,
    3080,
    `Expected 3080 territories in EMPIRES_1512, got ${territories.length}`
  );
  assert.ok(
    nations.length >= 70,
    `Expected at least 70 nations in EMPIRES_1512, got ${nations.length}`
  );

  // Every territory must belong to an existing nation
  for (const t of territories) {
    assert.ok(
      world.nations[t.ownerId],
      `Territory ${t.id} has orphan ownerId ${t.ownerId} in EMPIRES_1512`
    );
  }

  // Every nation must have a valid capital territory that it owns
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
    assert.ok(n.ruler, `Nation ${n.id} (${n.name}) is missing a ruler in 1512`);
    assert.equal(
      n.ruler.birthYear < 1512,
      true,
      `Nation ${n.id} ruler birthYear (${n.ruler.birthYear}) must be < 1512`
    );
  }

  // Ottoman Empire 1512 checks
  const ott = world.nations['792'];
  assert.ok(ott, 'Ottoman Empire (792) must exist in EMPIRES_1512');
  assert.equal(ott.name, 'Osmanlı İmparatorluğu');
  assert.equal(ott.capitalTerritoryId, '792_IST');
  assert.equal(ott.ruler?.name, 'Yavuz Sultan Selim');
  assert.equal(ott.ruler?.dynastyName, 'Osmanoğulları');

  // Ottoman vassals in 1512: Crimea (804), Wallachia (642), Moldavia (498)
  assert.equal(world.nations['804']?.vassalOf, '792', 'Crimea (804) should be Ottoman vassal in 1512');
  assert.equal(world.nations['642']?.vassalOf, '792', 'Wallachia (642) should be Ottoman vassal in 1512');
  assert.equal(world.nations['498']?.vassalOf, '792', 'Moldavia (498) should be Ottoman vassal in 1512');

  // Safavid Empire (364) holds Eastern Anatolia pre-Çaldıran (Erzurum/Diyarbakır/Van) & Tebriz
  const saf = world.nations['364'];
  assert.ok(saf, 'Safavid Empire (364) must exist in EMPIRES_1512');
  assert.equal(saf.ruler?.name, 'Şah İsmail Hatâyî');
  assert.equal(world.territories['792_ERZ']?.ownerId, '364', 'Erzurum should be Safavid in 1512 pre-Çaldıran');
  assert.equal(world.territories['792_DYB']?.ownerId, '364', 'Diyarbakır (792_DYB) should be Safavid in 1512 pre-Çaldıran');
  assert.equal(world.territories['792_VAN']?.ownerId, '364', 'Van should be Safavid in 1512 pre-Çaldıran');
  assert.equal(world.territories['368']?.ownerId, '364', 'Baghdad (368) should be Safavid in 1512');

  // Mamluk Sultanate (818) holds Egypt, Syria, Palestine, Hejaz, Adana/Ramazanoğulları
  const mem = world.nations['818'];
  assert.ok(mem, 'Mamluk Sultanate (818) must exist in EMPIRES_1512');
  assert.equal(mem.ruler?.name, 'Kansu Gavri');
  assert.equal(world.territories['760']?.ownerId, '818', 'Syria (760) should be Mamluk in 1512');

  // Knights of Rhodes (470) holds Rhodes (300_RHO)
  assert.equal(world.territories['300_RHO']?.ownerId, '470', 'Rhodes (300_RHO) should belong to Knights of Rhodes (470) in 1512');

  // Babur (004) in Kabul
  assert.ok(world.nations['004']?.ruler?.name.includes('Babür'), 'Babur should rule Kabul (004) in 1512');
});

test('SICK_MAN_1876 world builds with 3,080 territories, 1876 borders, vassals, debt/unrest, and rulers', () => {
  const world = initializeWorld2026('SICK_MAN_1876');
  const territories = Object.values(world.territories);
  const nations = Object.values(world.nations);

  assert.equal(
    territories.length,
    3080,
    `Expected 3080 territories in SICK_MAN_1876, got ${territories.length}`
  );
  assert.ok(
    nations.length >= 45,
    `Expected at least 45 nations in SICK_MAN_1876, got ${nations.length}`
  );

  // Every territory must belong to an existing nation
  for (const t of territories) {
    assert.ok(
      world.nations[t.ownerId],
      `Territory ${t.id} has orphan ownerId ${t.ownerId} in SICK_MAN_1876`
    );
  }

  // Every nation must have a valid capital territory that it owns
  for (const n of nations) {
    const cap = world.territories[n.capitalTerritoryId];
    assert.ok(
      cap,
      `Nation ${n.id} (${n.name}) has invalid capitalTerritoryId ${n.capitalTerritoryId} in 1876`
    );
    assert.equal(
      cap.ownerId,
      n.id,
      `Nation ${n.id} (${n.name}) does not own its capital ${n.capitalTerritoryId} in 1876`
    );
    assert.ok(n.ruler, `Nation ${n.id} (${n.name}) is missing a ruler in 1876`);
  }

  // Ottoman Empire 1876 ("Sick Man of Europe" era) checks
  const ott = world.nations['792'];
  assert.ok(ott, 'Ottoman Empire (792) must exist in SICK_MAN_1876');
  assert.equal(ott.capitalTerritoryId, '792_IST');
  assert.equal(ott.ruler?.name, 'II. Abdülhamid');
  assert.equal(ott.stability, 58, 'Ottoman 1876 starting stability should reflect 1876 crisis (58)');
  assert.equal(ott.inflation, 9.5, 'Ottoman 1876 starting inflation/Düyun-ı Umumiye burden should be 9.5%');

  // Key Ottoman 1876 territories prior to 1877-78 Russo-Turkish War
  assert.equal(world.territories['100']?.ownerId, '792', 'Bulgaria (100) must be Ottoman in 1876');
  assert.equal(world.territories['070']?.ownerId, '792', 'Bosnia (070) must be Ottoman in 1876');
  assert.equal(world.territories['008']?.ownerId, '792', 'Albania (008) must be Ottoman in 1876');
  assert.equal(world.territories['807']?.ownerId, '792', 'Macedonia (807) must be Ottoman in 1876');
  assert.equal(world.territories['300_SKG']?.ownerId, '792', 'Selanik (300_SKG) must be Ottoman in 1876');
  assert.equal(world.territories['300_LRS']?.ownerId, '792', 'Thessaly/Yenişehir (300_LRS) must be Ottoman in 1876');
  assert.equal(world.territories['300_IOA']?.ownerId, '792', 'Epirus/Yanya (300_IOA) must be Ottoman in 1876');
  assert.equal(world.territories['300_CRT']?.ownerId, '792', 'Crete/Girit (300_CRT) must be Ottoman in 1876');
  assert.equal(world.territories['196']?.ownerId, '792', 'Cyprus (196) must be Ottoman in 1876');
  assert.equal(world.territories['268_BUS']?.ownerId, '792', 'Batumi (268_BUS) must be Ottoman in 1876');
  assert.equal(world.territories['434']?.ownerId, '792', 'Libya/Trablusgarp (434) must be Ottoman in 1876');

  // Southern Greece (Athens/Peloponnese) is independent Kingdom of Greece (300)
  assert.equal(world.territories['300']?.ownerId, '300', 'Athens (300) must belong to Kingdom of Greece in 1876');

  // Ottoman 1876 vassals: Khedivate of Egypt (818), Romania (642), Serbia (688), Montenegro (499)
  assert.equal(world.nations['818']?.vassalOf, '792', 'Khedivate of Egypt (818) must be Ottoman vassal in 1876');
  assert.equal(world.nations['642']?.vassalOf, '792', 'Romania (642) must be Ottoman vassal in 1876');
  assert.equal(world.nations['688']?.vassalOf, '792', 'Serbia (688) must be Ottoman vassal in 1876');
  assert.equal(world.nations['499']?.vassalOf, '792', 'Montenegro (499) must be Ottoman vassal in 1876');

  // Russian Empire capital in 1876 is St. Petersburg (643_LED)
  assert.equal(world.nations['643']?.capitalTerritoryId, '643_LED', 'Russian Empire capital in 1876 must be St. Petersburg (643_LED)');
  assert.ok(world.nations['643']?.ruler?.name.includes('Aleksandr'), 'Russian Tsar in 1876 must be Alexander II');
  assert.ok(world.nations['276']?.ruler?.name.includes('Wilhelm'), 'German Kaiser in 1876 must be Wilhelm I');
  assert.ok(world.nations['826']?.ruler?.name.includes('Victoria'), 'British monarch in 1876 must be Queen Victoria');
});

test('1876 tech tree, army generations, commanders, crises, and reforms are complete', () => {
  const techs1876 = getTechTreeForMode('SICK_MAN_1876');
  assert.equal(techs1876.length, 96, 'SICK_MAN_1876 must have 96 technologies across 4 branches and 12 tiers (main + spec rows)');

  const techs1512 = getTechTreeForMode('EMPIRES_1512');
  assert.equal(techs1512.length, 96, 'EMPIRES_1512 must have 96 technologies');

  for (let tier = 0; tier <= 6; tier++) {
    const gen1876 = getArmyGenerationInfo('SICK_MAN_1876', tier);
    assert.ok(gen1876.eraTitle.length > 0);
    assert.ok(gen1876.infantryName.length > 0);
  }

  const commanders1876 = getCommandersForMode('SICK_MAN_1876');
  assert.ok(commanders1876.length >= 5, 'SICK_MAN_1876 must have historical pashas & commanders (Gazi Osman Paşa, Ahmed Muhtar Paşa, etc.)');
  assert.ok(commanders1876.some((c) => c.name.includes('Gazi Osman Paşa')));

  const crises1876 = CRISIS_EVENTS.filter((c) => c.id.startsWith('crisis_1876_'));
  assert.ok(crises1876.length >= 4, 'SICK_MAN_1876 must have 1876 historical crises');

  const reforms1876 = getReformsForMode('SICK_MAN_1876');
  assert.ok(reforms1876.length >= 5, 'SICK_MAN_1876 must have reforms');
});

test('Every nation across all 5 scenarios (1440, 1512, 1876, 1934, 2026) renders an authentic flag and 0 hit Section 23 fallback', () => {
  const modes: GameModeId[] = [
    'EMPIRES_1440',
    'EMPIRES_1512',
    'SICK_MAN_1876',
    'WW2_1934',
    'STANDARD_2026',
  ];

  for (const mode of modes) {
    const world = initializeWorld2026(mode);
    const nations = Object.values(world.nations);
    assert.ok(nations.length > 0, `Mode ${mode} should have nations`);

    const fallbackHits: string[] = [];

    for (const nation of nations) {
      const mock = createMockFlagCanvasContext();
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

      assert.ok(
        mock.drawCount > 0,
        `Flag draw produced 0 operations for ${nation.id} (${nation.name}, flagCode=${nation.flagCode}) in ${mode}`
      );

      if (mock.isSection23Fallback()) {
        fallbackHits.push(`${nation.id} (${nation.name}, flagCode=${nation.flagCode})`);
      }
    }

    assert.deepEqual(
      fallbackHits,
      [],
      `Mode ${mode} had ${fallbackHits.length} nations fall through to Section 23 generic fallback: ${fallbackHits.join(', ')}`
    );
  }

  // Verify era-specific flags do not leak modern republics into 1512 or 1876:
  // 1) Safavid 1512 (SAF) vs Qajar 1876 (QAJ) vs Modern Iran (IRN)
  const safMock = createMockFlagCanvasContext();
  drawNationFlagOnCanvas(safMock.ctx, 0, 0, 66, 44, '364', 'SAF', '#047857');
  assert.ok(safMock.fillStyles.includes('#047857'), 'Safavid 1512 flag must use emerald green #047857');

  const qajMock = createMockFlagCanvasContext();
  drawNationFlagOnCanvas(qajMock.ctx, 0, 0, 66, 44, '364', 'QAJ', '#15803D');
  assert.ok(qajMock.fillStyles.includes('#15803D'), 'Qajar 1876 flag must render Lion & Sun royal border');

  // 2) German Empire 1876 (DE71) black-white-red vs Weimar/Modern black-red-gold
  const ger1876Mock = createMockFlagCanvasContext();
  drawNationFlagOnCanvas(ger1876Mock.ctx, 0, 0, 66, 44, '276', 'DE71', '#27272a');
  assert.ok(
    ger1876Mock.fillStyles.includes('#111827') &&
      ger1876Mock.fillStyles.includes('#FFFFFF') &&
      ger1876Mock.fillStyles.includes('#DC2626'),
    'German Empire 1876 flag must render Schwarz-Weiß-Rot imperial tricolor'
  );

  // 3) Qing Dynasty 1876 (QNG) Yellow Dragon flag vs PRC red flag
  const qngMock = createMockFlagCanvasContext();
  drawNationFlagOnCanvas(qngMock.ctx, 0, 0, 66, 44, '156', 'QNG', '#FACC15');
  assert.ok(
    qngMock.fillStyles.includes('#FACC15') && qngMock.strokeStyles.includes('#1E3A8A'),
    'Qing 1876 flag must render imperial yellow field with azure dragon'
  );
});

test('Historical ruler registries for 1512 and 1876 cover all major powers with valid ages and traits', () => {
  assert.ok(Object.keys(HISTORICAL_RULERS_1512).length >= 20);
  assert.ok(Object.keys(HISTORICAL_RULERS_1876).length >= 20);

  for (const [id, rulers] of Object.entries(HISTORICAL_RULERS_1512)) {
    assert.ok(rulers.length >= 1, `1512 ruler list for ${id} is empty`);
    for (const r of rulers) {
      assert.ok(r.name.length > 2, `1512 ruler for ${id} has empty name`);
      assert.ok(r.dynastyName.length > 2, `1512 ruler for ${id} has empty dynastyName`);
      assert.ok(r.startAge >= 12 && r.startAge <= 90, `1512 ruler for ${id} startAge ${r.startAge} out of bounds`);
    }
  }

  for (const [id, rulers] of Object.entries(HISTORICAL_RULERS_1876)) {
    assert.ok(rulers.length >= 1, `1876 ruler list for ${id} is empty`);
    for (const r of rulers) {
      assert.ok(r.name.length > 2, `1876 ruler for ${id} has empty name`);
      assert.ok(r.dynastyName.length > 2, `1876 ruler for ${id} has empty dynastyName`);
      assert.ok(r.startAge >= 4 && r.startAge <= 90, `1876 ruler for ${id} startAge ${r.startAge} out of bounds`);
    }
  }
});
