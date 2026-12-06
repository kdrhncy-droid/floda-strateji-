import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeWorld2026 } from '../worldBuilder';
import { createTickContext, finalizeTickOutput } from '../tick/tickContext';
import { runMovementTickPhase } from '../tick/movementTickPhase';
import { runNavalTickPhase } from '../tick/navalTickPhase';
import { runCombatAndSiegeTickPhase } from '../tick/combatAndSiegeTickPhase';
import { runRegimentRecoveryPhase } from '../tick/regimentRecoveryPhase';
import { runDailyHumanEconomyAndResearchPhase } from '../tick/dailyHumanEconomyAndResearchPhase';
import { runDailyProvinceQueuesPhase } from '../tick/dailyProvinceQueuesPhase';
import { runWeeklyAiAndAttritionPhase } from '../tick/weeklyAiAndAttritionPhase';
import { runDailyDiplomacyAndAiTurnsPhase } from '../tick/dailyDiplomacyAndAiTurnsPhase';
import { runDailyWarsSupplyAndEventsPhase } from '../tick/dailyWarsSupplyAndEventsPhase';
import { DEFAULT_GAME_SETTINGS } from '../gameSettings';
import type { DiplomaticRelation, Nation } from '../../types/game';

/**
 * v1.7.13 — Pakt doygunluğu regresyon testi.
 *
 * Şikâyet: "ülkeler birbirine savunma paktı / saldırmazlık / ticaret yağdırıyor".
 * Eski ayarlarla 2026 dünyası 4 ayda doyuyordu (135 ittifak çifti, ulus başına
 * ortalama 1,5 ittifak, maksimum 6). Yeni kapasite kurallarıyla (temel 1 ittifak,
 * artışı Diplomatik Kapasite avantajı/miras/teknoloji ile) aynı süre sonunda
 * çift sayısı yarıya indi ve ulus başına ortalama 1'in altına düştü.
 *
 * Bu test o davranışı kilitler: pakt ağı yeniden "herkes herkesle müttefik"
 * hâline dönerse kırmızı olur.
 */

const SIMULATED_DAYS = 120;

test(`v1.7.13: ${SIMULATED_DAYS} günlük simülasyonda pakt ağı doyuma ulaşmıyor`, () => {
  const bundle = initializeWorld2026('STANDARD_2026') as unknown as {
    nations: Record<string, Nation>;
    territories: Record<string, unknown>;
    relations: Record<string, DiplomaticRelation>;
  };

  let state = {
    tick: 0,
    hour: 8,
    hoursStep: 24,
    speed: 4,
    gameMode: 'STANDARD_2026',
    playerNationId: '792',
    nations: bundle.nations,
    territories: bundle.territories,
    relations: bundle.relations,
    wars: [],
    battles: [],
    movements: [],
    newsEvents: [],
    settings: DEFAULT_GAME_SETTINGS,
  } as never;

  for (let day = 0; day < SIMULATED_DAYS; day++) {
    const ctx = createTickContext(state);
    runMovementTickPhase(ctx);
    runNavalTickPhase(ctx);
    runCombatAndSiegeTickPhase(ctx);
    if (ctx.dayWrapped) {
      runRegimentRecoveryPhase(ctx);
      runDailyHumanEconomyAndResearchPhase(ctx);
      runDailyProvinceQueuesPhase(ctx);
      runWeeklyAiAndAttritionPhase(ctx);
      runDailyDiplomacyAndAiTurnsPhase(ctx);
      runDailyWarsSupplyAndEventsPhase(ctx);
    }
    const out = finalizeTickOutput(ctx);
    state = {
      ...(state as Record<string, unknown>),
      tick: out.nextTick,
      hour: out.nextHour,
      nations: out.nations,
      territories: out.territories,
      relations: out.relations,
      wars: out.wars,
      battles: out.battles,
      movements: out.movements,
      newsEvents: out.newsEvents,
    } as never;
  }

  const finalState = state as unknown as {
    nations: Record<string, Nation>;
    relations: Record<string, DiplomaticRelation>;
  };

  let alliancePairs = 0;
  let napPairs = 0;
  const allianceByNation: Record<string, number> = {};
  for (const nation of Object.values(finalState.nations)) {
    if (nation && !nation.isEliminated) allianceByNation[nation.id] = 0;
  }

  for (const rel of Object.values(finalState.relations)) {
    if (!rel) continue;
    const isAlliance = Boolean(rel.isAllied || rel.allianceType);
    if (isAlliance) {
      alliancePairs += 1;
      if (rel.nationA in allianceByNation) allianceByNation[rel.nationA] += 1;
      if (rel.nationB in allianceByNation) allianceByNation[rel.nationB] += 1;
    }
    if (rel.hasNonAggression) napPairs += 1;
  }

  const counts = Object.values(allianceByNation);
  const maxAlliances = counts.reduce((max, value) => Math.max(max, value), 0);
  const averageAlliances =
    counts.reduce((sum, value) => sum + value, 0) / Math.max(1, counts.length);

  assert.ok(
    alliancePairs <= 90,
    `${SIMULATED_DAYS} günde ittifak çifti 90'ı aşmamalı (bulunan ${alliancePairs})`
  );
  assert.ok(
    napPairs <= 150,
    `${SIMULATED_DAYS} günde saldırmazlık paktı 150'yi aşmamalı (bulunan ${napPairs})`
  );
  assert.ok(
    maxAlliances <= 3,
    `Bir ülkenin ittifak sayısı 3'ü aşmamalı (bulunan ${maxAlliances})`
  );
  assert.ok(
    averageAlliances <= 0.95,
    `Ulus başına ortalama ittifak 0,95'i aşmamalı (bulunan ${averageAlliances.toFixed(2)})`
  );
});
