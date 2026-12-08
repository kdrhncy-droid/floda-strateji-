/**
 * Tick performans ölçümü (headless).
 *
 * Kullanım:
 *   npx tsx scripts/bench-tick.ts
 *   npx tsx scripts/bench-tick.ts --scenario=STANDARD_2026 --wars=6 --ticks=240
 *   npx tsx scripts/bench-tick.ts --scenario=EMPIRES_1440 --wars=0
 *
 * Faz kırılımıyla ortalama / p95 / maks süreleri yazar. FPS değil, motor
 * maliyetini ölçer; tarayıcı FPS'i için `npm run fps:probe`.
 */
import { initializeWorld2026 } from '../src/engine/worldBuilder';
import { createTickContext, finalizeTickOutput } from '../src/engine/tick/tickContext';
import { runMovementTickPhase } from '../src/engine/tick/movementTickPhase';
import { runNavalTickPhase } from '../src/engine/tick/navalTickPhase';
import { runCombatAndSiegeTickPhase } from '../src/engine/tick/combatAndSiegeTickPhase';
import { runRegimentRecoveryPhase } from '../src/engine/tick/regimentRecoveryPhase';
import { runDailyHumanEconomyAndResearchPhase } from '../src/engine/tick/dailyHumanEconomyAndResearchPhase';
import { runDailyAiLoanServicingPhase } from '../src/engine/tick/dailyEconomyAndDiplomacyPhase';
import { runDailyProvinceQueuesPhase } from '../src/engine/tick/dailyProvinceQueuesPhase';
import { runWeeklyAiAndAttritionPhase } from '../src/engine/tick/weeklyAiAndAttritionPhase';
import { runDailyDiplomacyAndAiTurnsPhase } from '../src/engine/tick/dailyDiplomacyAndAiTurnsPhase';
import { runDailyWarsSupplyAndEventsPhase } from '../src/engine/tick/dailyWarsSupplyAndEventsPhase';
import { DEFAULT_GAME_SETTINGS } from '../src/engine/gameSettings';
import type { ActiveWar, GameModeId } from '../src/types/game';

const argv = process.argv.slice(2);
const arg = (name: string, fallback: string) => {
  const hit = argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};

const gameMode = arg('scenario', 'STANDARD_2026') as GameModeId;
const ticks = Number(arg('ticks', '240'));
const warCount = Number(arg('wars', '6'));

const bundle: any = initializeWorld2026(gameMode);
const byTag: Record<string, string> = {};
for (const n of Object.values(bundle.nations) as any[]) byTag[n.tag] = n.id;

const ALL_PAIRS: Array<[string, string]> = [
  ['RUS', 'UKR'],
  ['TUR', 'GRC'],
  ['IND', 'PAK'],
  ['ISR', 'IRN'],
  ['CHN', 'VNM'],
  ['USA', 'MEX'],
];
const pairs = ALL_PAIRS.slice(0, warCount);

const wars: ActiveWar[] = pairs
  .filter(([a, d]) => byTag[a] && byTag[d])
  .map(([a, d], i) => ({
    id: `bench_${i}`,
    name: `${a}-${d}`,
    attackerId: byTag[a],
    defenderId: byTag[d],
    attackers: [byTag[a]],
    defenders: [byTag[d]],
    startedTick: 0,
    attackerWarScore: 0,
    casualtiesAttacker: 0,
    casualtiesDefender: 0,
  }));

let state: any = {
  tick: 0,
  hour: 8,
  hoursStep: 6,
  speed: 4,
  gameMode,
  playerNationId: byTag.TUR ?? byTag.OTT ?? '792',
  nations: bundle.nations,
  territories: bundle.territories,
  relations: bundle.relations,
  wars,
  battles: [],
  movements: [],
  newsEvents: [],
  settings: DEFAULT_GAME_SETTINGS,
};

const acc: Record<string, number[]> = {
  movement: [],
  naval: [],
  combat: [],
  daily: [],
  daily_ai: [],
  weekly: [],
  TOTAL: [],
};

for (let i = 0; i < ticks; i++) {
  const tStart = performance.now();
  const ctx: any = createTickContext(state as any);

  runMovementTickPhase(ctx);
  let t = performance.now();
  const movementMs = t - tStart;

  runNavalTickPhase(ctx);
  let t2 = performance.now();
  const navalMs = t2 - t;
  t = t2;

  runCombatAndSiegeTickPhase(ctx);
  t2 = performance.now();
  const combatMs = t2 - t;
  t = t2;

  const dailyStart = t;
  if (ctx.dayWrapped) {
    runRegimentRecoveryPhase(ctx);
    runDailyHumanEconomyAndResearchPhase(ctx);
    runDailyAiLoanServicingPhase(ctx);
    runDailyProvinceQueuesPhase(ctx);
    runWeeklyAiAndAttritionPhase(ctx);
    const aiStart = performance.now();
    runDailyDiplomacyAndAiTurnsPhase(ctx);
    acc.daily_ai.push(performance.now() - aiStart);
    const afterAi = performance.now();
    runDailyWarsSupplyAndEventsPhase(ctx);
    acc.weekly.push(performance.now() - afterAi);
  }
  const dailyMs = performance.now() - dailyStart;

  const out: any = finalizeTickOutput(ctx);
  const totalMs = performance.now() - tStart;

  acc.movement.push(movementMs);
  acc.naval.push(navalMs);
  acc.combat.push(combatMs);
  acc.daily.push(dailyMs);
  acc.TOTAL.push(totalMs);

  state = {
    ...state,
    tick: out.nextTick,
    hour: out.nextHour,
    nations: out.nations,
    territories: out.territories,
    relations: out.relations,
    wars: out.wars,
    battles: out.battles,
    movements: out.movements,
    newsEvents: out.newsEvents,
  };
}

const stat = (values: number[]) => {
  if (values.length === 0) return 'n/a';
  const warm = values.slice(Math.floor(values.length * 0.2));
  const sorted = [...warm].sort((a, b) => a - b);
  const avg = warm.reduce((a, b) => a + b, 0) / warm.length;
  const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
  return `ort ${avg.toFixed(1)} / p95 ${p95.toFixed(1)} / maks ${sorted[sorted.length - 1].toFixed(1)} ms`;
};

console.log(`\n${gameMode} · ${ticks} tick · ${wars.length} savaş\n`);
for (const key of ['movement', 'naval', 'combat', 'daily', 'daily_ai', 'weekly', 'TOTAL']) {
  const label = {
    movement: 'hareket      ',
    naval: 'deniz        ',
    combat: 'savaş/kuşatma',
    daily: 'günlük faz   ',
    daily_ai: '  ↳ AI/diplo ',
    weekly: '  ↳ savaş/bül ',
    TOTAL: 'TOPLAM tick  ',
  }[key];
  console.log(`${label} : ${stat(acc[key])}`);
}
