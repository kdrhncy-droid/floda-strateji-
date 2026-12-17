import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { initializeWorld2026 } from './worldBuilder';
import { computeGameTick } from './tickEngine';
import { formatGameDate } from './core/combatAndNavalCalc';
import { getGameYearForTick } from './timelapseEngine';
import { DEFAULT_GAME_SETTINGS } from './gameSettings';
import {
  calculateProjectedPeaceAE,
  DEFENSIVE_PEACE_AE_FACTOR,
  getOrCreateRelation,
} from './core/diplomacyHelpers';
import {
  computeNationDiplomaticQuotas,
  countActiveDiplomaticPacts,
} from './diplomaticRealismEngine';
import type {
  ActiveBattle,
  ActiveWar,
  ArmyMovement,
  DiplomaticEnvoy,
  NavalFleet,
  SeaArmy,
  WorldNewsEvent,
} from '../types/game';

/** Mulberry32 deterministic PRNG so seeded 1934 simulations reproduce bit-for-bit. */
function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function withSeededMathRandom<T>(seed: number, fn: () => T): T {
  const original = Math.random;
  Math.random = createSeededRandom(seed);
  try {
    return fn();
  } finally {
    Math.random = original;
  }
}

interface MilestoneSnapshot {
  tick: number;
  date: string;
  year: number;
  activeWarCount: number;
  activeWarNames: string[];
  germanyFocusCount: number;
  italyFocusCount: number;
  ussrFocusCount: number;
  ukFocusCount: number;
  germanyItalyRelation: number;
  germanyItalyAllied: boolean;
  italyInWarWithGermanyEnemies: boolean;
  maxAlliancesObserved: number;
  maxNapObserved: number;
  opposingWarPactConflicts: number;
}

interface SimWindowOptions {
  seed: number;
  startTick: number;
  days: number;
  preCompletedFocusesByNation?: Record<string, string[]>;
}

interface Sim1934RunResult {
  seed: number;
  startTick: number;
  totalDays: number;
  finalTick: number;
  finalDate: string;
  finalYear: number;
  dateRegressionCount: number;
  totalWarsObserved: number;
  seenWarTitles: string[];
  majorPowerWarsObserved: string[];
  milestones: MilestoneSnapshot[];
  germanyCompletedFocuses: string[];
  italyCompletedFocuses: string[];
  ussrCompletedFocuses: string[];
  ukCompletedFocuses: string[];
  franceCompletedFocuses: string[];
  japanCompletedFocuses: string[];
  maxOpposingPactConflicts: number;
}

function runDeterministic1934Window(opts: SimWindowOptions): Sim1934RunResult {
  const { seed, startTick, days, preCompletedFocusesByNation } = opts;
  return withSeededMathRandom(seed, () => {
    const world = initializeWorld2026('WW2_1934');
    const observerNationId = '756';
    let nations = { ...world.nations };
    if (preCompletedFocusesByNation) {
      for (const [nid, focuses] of Object.entries(preCompletedFocusesByNation)) {
        if (nations[nid]) {
          nations[nid] = {
            ...nations[nid],
            completedFocusIds: [...focuses],
            activeNationalFocus: null,
          };
        }
      }
    }
    let territories = world.territories;
    let relations = world.relations;
    let wars: ActiveWar[] = [];
    let battles: ActiveBattle[] = [];
    let movements: ArmyMovement[] = [];
    let seaArmies: SeaArmy[] = [];
    let navalFleets: NavalFleet[] = [];
    let newsEvents: WorldNewsEvent[] = [];
    let diplomaticEnvoys: DiplomaticEnvoy[] = [];

    const settings = {
      ...DEFAULT_GAME_SETTINGS,
      aiAggressiveness: 'NORMAL' as const,
      crisisFrequencyDays: 0 as const,
    };

    const majorIds = new Set(['276', '643', '826', '250', '380', '392', '616', '156', '840']);
    const seenWarIds = new Set<string>();
    const seenWarTitles = new Set<string>();
    const majorPowerWarsObserved = new Set<string>();
    const milestones: MilestoneSnapshot[] = [];

    let prevTick = startTick - 1;
    let dateRegressionCount = 0;
    let maxOpposingPactConflicts = 0;

    const captureMilestone = (currentTick: number) => {
      const date = formatGameDate(currentTick, 'WW2_1934', 0);
      const year = getGameYearForTick(currentTick, 'WW2_1934');
      const gerItaRel = getOrCreateRelation(relations, '276', '380');
      let maxAlliancesObserved = 0;
      let maxNapObserved = 0;
      for (const n of Object.values(nations)) {
        if (!n || n.isEliminated) continue;
        const counts = countActiveDiplomaticPacts(n.id, nations, relations);
        if (counts.activeAlliances > maxAlliancesObserved) {
          maxAlliancesObserved = counts.activeAlliances;
        }
        if (counts.activeNonAggressionPacts > maxNapObserved) {
          maxNapObserved = counts.activeNonAggressionPacts;
        }
      }

      let opposingWarPactConflicts = 0;
      for (const w of wars) {
        for (const a of w.attackers) {
          for (const d of w.defenders) {
            const rel = getOrCreateRelation(relations, a, d);
            if (rel.hasNonAggression || rel.hasTradeAgreement || rel.isAllied) {
              opposingWarPactConflicts++;
            }
          }
        }
      }
      if (opposingWarPactConflicts > maxOpposingPactConflicts) {
        maxOpposingPactConflicts = opposingWarPactConflicts;
      }

      const germanyWars = wars.filter(
        (w) => w.attackers.includes('276') || w.defenders.includes('276')
      );
      const italyInWarWithGermanyEnemies = germanyWars.some(
        (w) =>
          (w.attackers.includes('276') && w.attackers.includes('380')) ||
          (w.defenders.includes('276') && w.defenders.includes('380'))
      );

      milestones.push({
        tick: currentTick,
        date,
        year,
        activeWarCount: wars.length,
        activeWarNames: wars.map((w) => w.name),
        germanyFocusCount: nations['276']?.completedFocusIds?.length ?? 0,
        italyFocusCount: nations['380']?.completedFocusIds?.length ?? 0,
        ussrFocusCount: nations['643']?.completedFocusIds?.length ?? 0,
        ukFocusCount: nations['826']?.completedFocusIds?.length ?? 0,
        germanyItalyRelation: gerItaRel.score,
        germanyItalyAllied: Boolean(gerItaRel.isAllied || gerItaRel.allianceType),
        italyInWarWithGermanyEnemies,
        maxAlliancesObserved,
        maxNapObserved,
        opposingWarPactConflicts,
      });
    };

    captureMilestone(startTick);

    for (let offset = 0; offset < days; offset++) {
      const currentDayTick = startTick + offset;
      const out = computeGameTick({
        tick: currentDayTick,
        hour: 0,
        hoursStep: 24,
        speed: 5,
        gameMode: 'WW2_1934',
        playerNationId: observerNationId,
        spectatorMode: true,
        nations,
        territories,
        relations,
        wars,
        battles,
        movements,
        seaArmies,
        navalFleets,
        newsEvents,
        diplomaticEnvoys,
        settings,
      });

      const nextTick = out.nextTick;
      assert.equal(
        nextTick,
        currentDayTick + 1,
        `Tick must advance monotonically by +1 day (expected ${currentDayTick + 1}, got ${nextTick})`
      );
      if (nextTick <= prevTick) {
        dateRegressionCount++;
      }
      prevTick = nextTick;

      if (out.nations) nations = out.nations;
      if (out.territories) territories = out.territories;
      if (out.relations) relations = out.relations;
      if (out.wars) wars = out.wars;
      if (out.battles) battles = out.battles;
      if (out.movements) movements = out.movements;
      if (out.seaArmies) seaArmies = out.seaArmies;
      if (out.navalFleets) navalFleets = out.navalFleets;
      if (out.newsEvents) newsEvents = out.newsEvents;
      if (out.diplomaticEnvoys) diplomaticEnvoys = out.diplomaticEnvoys;

      for (const w of wars) {
        if (!seenWarIds.has(w.id)) {
          seenWarIds.add(w.id);
          seenWarTitles.add(w.name);
          const participants = new Set([...w.attackers, ...w.defenders]);
          let majorCount = 0;
          for (const pid of participants) {
            if (majorIds.has(pid)) majorCount++;
          }
          if (majorCount >= 2 || participants.size >= 3) {
            majorPowerWarsObserved.add(w.name);
          }
        }
      }

      if (offset === days - 1 || (offset + 1) % 30 === 0) {
        captureMilestone(nextTick);
      }
    }

    const finalTick = startTick + days;
    return {
      seed,
      startTick,
      totalDays: days,
      finalTick,
      finalDate: formatGameDate(finalTick, 'WW2_1934', 0),
      finalYear: getGameYearForTick(finalTick, 'WW2_1934'),
      dateRegressionCount,
      totalWarsObserved: seenWarIds.size,
      seenWarTitles: Array.from(seenWarTitles),
      majorPowerWarsObserved: Array.from(majorPowerWarsObserved),
      milestones,
      germanyCompletedFocuses: [...(nations['276']?.completedFocusIds ?? [])],
      italyCompletedFocuses: [...(nations['380']?.completedFocusIds ?? [])],
      ussrCompletedFocuses: [...(nations['643']?.completedFocusIds ?? [])],
      ukCompletedFocuses: [...(nations['826']?.completedFocusIds ?? [])],
      franceCompletedFocuses: [...(nations['250']?.completedFocusIds ?? [])],
      japanCompletedFocuses: [...(nations['392']?.completedFocusIds ?? [])],
      maxOpposingPactConflicts,
    };
  });
}

test('WW2_1934 calendar progresses strictly monotonically across 1934-1941 with leap years and zero loops', () => {
  let prevYear = 1934;
  let prevLabel = '';
  const seenLabels = new Set<string>();
  for (let tick = 0; tick <= 2557; tick++) {
    const label = formatGameDate(tick, 'WW2_1934', 0);
    const year = getGameYearForTick(tick, 'WW2_1934');
    assert.ok(year >= prevYear, `Year regressed at tick ${tick}: ${year} < ${prevYear}`);
    assert.notEqual(label, prevLabel, `Date stuck on repeat at tick ${tick}: ${label}`);
    assert.ok(!seenLabels.has(label), `Duplicate calendar date ${label} at tick ${tick}`);
    seenLabels.add(label);
    prevYear = year;
    prevLabel = label;
  }
  assert.equal(formatGameDate(0, 'WW2_1934', 0), '1 Oca 1934 · 00:00');
  assert.equal(formatGameDate(2069, 'WW2_1934', 0), '1 Eyl 1939 · 00:00');
  assert.equal(formatGameDate(2557, 'WW2_1934', 0), '1 Oca 1941 · 00:00');
});

test('WW2_1934 historical simulation flow (1934 opening + 1939 Danzig WW2 trigger): AI focus progression, war escalation, diplomacy & defensive AE', () => {
  // Optional full 7-year continuous burn-in when LONG_SIM_1934=1 is passed explicitly
  if (process.env.LONG_SIM_1934 === '1') {
    const fullSim = runDeterministic1934Window({
      seed: 19340901,
      startTick: 0,
      days: 2557,
    });
    if (process.env.WRITE_SIM_REPORT === '1') {
      const outPath = path.resolve(process.cwd(), 'docs', 'sim-1934-report.json');
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, `${JSON.stringify(fullSim, null, 2)}\n`, 'utf8');
    }
    assert.equal(fullSim.finalYear, 1941);
    assert.equal(fullSim.dateRegressionCount, 0);
    assert.equal(fullSim.maxOpposingPactConflicts, 0);
    assert.ok(fullSim.totalWarsObserved >= 3);
    assert.ok(fullSim.majorPowerWarsObserved.length >= 1);
    return;
  }

  // Phase A: 1934 Opening (Days 0 -> 65) — verify AI picks & finishes Tier-1 56d historical focuses,
  // Germany-Italy relation remains stable, Italy does not join premature German wars, and quotas hold.
  const opening = runDeterministic1934Window({
    seed: 19340101,
    startTick: 0,
    days: 65,
  });
  assert.equal(opening.dateRegressionCount, 0);
  assert.equal(opening.maxOpposingPactConflicts, 0);
  assert.ok(
    opening.germanyCompletedFocuses.includes('focus_34_ger_rhineland'),
    `Germany must complete Rhineland focus in 1934 opening (completed: ${opening.germanyCompletedFocuses.join(', ')})`
  );
  assert.ok(
    opening.italyCompletedFocuses.length >= 1 && opening.ussrCompletedFocuses.length >= 1,
    'Italy & USSR AI focus systems must advance without stalling'
  );
  const openingEnd = opening.milestones[opening.milestones.length - 1];
  assert.ok(
    openingEnd.germanyItalyRelation >= 60,
    `Germany-Italy relation must not collapse in early 1934 (got ${openingEnd.germanyItalyRelation})`
  );
  assert.equal(
    openingEnd.italyInWarWithGermanyEnemies,
    false,
    'Italy must not join premature 1934 German wars'
  );
  assert.ok(
    openingEnd.maxAlliancesObserved <= 14,
    `Diplomatic alliance count out of bounds: ${openingEnd.maxAlliancesObserved}`
  );

  // Phase B: 1939 WW2 Crisis Window (Ticks 1989 -> 2080, covering 1 Sep 1939 Fall Weiss)
  // Germany has completed prerequisites up to Molotov-Ribbentrop; verify 80d Danzig focus triggers
  // the Poland/WW2 escalation with zero opposing war-pact conflicts and Italy stays out until allied.
  const ww2Window = runDeterministic1934Window({
    seed: 19390901,
    startTick: 1989,
    days: 90,
    preCompletedFocusesByNation: {
      '276': [
        'focus_34_ger_rhineland',
        'focus_34_ger_anschluss',
        'focus_34_ger_sudeten',
        'focus_34_ger_molotov',
      ],
      '826': ['focus_34_uk_rearm', 'focus_34_uk_polish_guarantee'],
      '250': ['focus_34_fra_maginot', 'focus_34_fra_little_entente'],
    },
  });
  assert.equal(ww2Window.dateRegressionCount, 0);
  assert.equal(ww2Window.maxOpposingPactConflicts, 0);
  assert.ok(
    ww2Window.germanyCompletedFocuses.includes('focus_34_ger_danzig'),
    `Germany must complete Danzig focus in Sep 1939 window (completed: ${ww2Window.germanyCompletedFocuses.join(', ')})`
  );
  assert.ok(
    ww2Window.seenWarTitles.some((title) => /Danzig|Polonya/i.test(title)),
    `WW2 Poland/Danzig war must erupt in Sep 1939 window; seen wars: ${ww2Window.seenWarTitles.join(' | ')}`
  );
  const sep1939Snap = ww2Window.milestones[ww2Window.milestones.length - 1];
  assert.equal(
    sep1939Snap.italyInWarWithGermanyEnemies,
    false,
    'Unallied Italy must not be dragged unnecessarily into Germany’s 1939 Poland invasion'
  );

  // Phase C: Defensive counter-conquest AE discount & diplomatic quota sanity on 1934 world
  const world0 = initializeWorld2026('WW2_1934');
  const ukQuotas = computeNationDiplomaticQuotas(world0.nations['826'], world0.territories);
  assert.ok(ukQuotas.maxAlliances >= 2 && ukQuotas.maxAlliances <= 8);

  const targetProvs = ['276_BER', '616_WRO'].filter((id) => Boolean(world0.territories[id]));
  assert.ok(targetProvs.length >= 1);
  const offensiveAe = calculateProjectedPeaceAE({
    territories: world0.territories,
    demandedTerritoryIds: targetProvs,
    isFullAnnex: false,
    conquerorNation: { aggressiveExpansion: 0, unlockedTechs: [] },
    isDefensiveWar: false,
  });
  const defensiveAe = calculateProjectedPeaceAE({
    territories: world0.territories,
    demandedTerritoryIds: targetProvs,
    isFullAnnex: false,
    conquerorNation: { aggressiveExpansion: 0, unlockedTechs: [] },
    isDefensiveWar: true,
  });
  assert.equal(
    defensiveAe.adjustedGain,
    Number((offensiveAe.rawGain * DEFENSIVE_PEACE_AE_FACTOR).toFixed(1)),
    'Defensive counter-conquest must apply 50% AE reduction'
  );
});

test('WW2_1934 seeded simulation is deterministic across identical runs', () => {
  const runA = runDeterministic1934Window({
    seed: 424242,
    startTick: 0,
    days: 40,
  });
  const runB = runDeterministic1934Window({
    seed: 424242,
    startTick: 0,
    days: 40,
  });

  assert.equal(runA.finalDate, runB.finalDate);
  assert.equal(runA.totalWarsObserved, runB.totalWarsObserved);
  assert.deepEqual(runA.seenWarTitles, runB.seenWarTitles);
  assert.deepEqual(runA.germanyCompletedFocuses, runB.germanyCompletedFocuses);
  assert.deepEqual(runA.italyCompletedFocuses, runB.italyCompletedFocuses);
  assert.deepEqual(runA.ussrCompletedFocuses, runB.ussrCompletedFocuses);
  assert.deepEqual(runA.milestones, runB.milestones);
});
