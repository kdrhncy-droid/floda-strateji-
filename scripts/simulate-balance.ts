/**
 * Headless multi-scenario balance probe.
 *
 * Usage:
 *   npx tsx scripts/simulate-balance.ts --mode STANDARD_2026 --years 10 --step 24
 *   npx tsx scripts/simulate-balance.ts --all --years 10 --step 24 --out docs/balance-report.json
 *
 * The probe never mutates the browser save. It runs the exact production tick
 * engine and samples once per in-game year so economy/AI/war drift is visible.
 * Use --step 12 for the actual 5x clock; 24 is a synthetic coarse approximation.
 * Player prompts are not resolved, pauses are ignored, and annual war counts
 * only include wars still active at the sampling time. Results are exploratory.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { initializeWorld2026 } from '../src/engine/worldBuilder';
import { computeGameTick, type GameTickOutput } from '../src/engine/tickEngine';
import { computeWorldPowerRankings } from '../src/engine/worldRankings';
import { calculateNationEconomy } from '../src/engine/simulationEngine';
import { DEFAULT_GAME_SETTINGS } from '../src/engine/gameSettings';
import { GAME_MODES } from '../src/data/world2026Data';
import type {
  ActiveBattle,
  ActiveWar,
  ArmyMovement,
  DiplomaticRelation,
  GameModeId,
  Nation,
  NavalFleet,
  Territory,
  WorldNewsEvent,
} from '../src/types/game';

interface Sample {
  year: number;
  tick: number;
  wallMs: number;
  msPerTick: number;
  activeNations: number;
  wars: number;
  warParticipants: number;
  battles: number;
  movements: number;
  armiesInProvinces: number;
  maxArmiesInOneProvince: number;
  provincesWithSplitArmies: number;
  totalGarrisonTroops: number;
  totalMovingTroops: number;
  fractionalGarrisons: number;
  fractionalMovements: number;
  tinyGarrisons: number;
  tinyMovements: number;
  negativeTreasuryNations: number;
  zeroTreasuryNations: number;
  negativeIncomeNations: number;
  aggregateNetDailyGold: number;
  medianTreasury: number;
  medianNetDailyGold: number;
  newWarsThisYear: number;
  maxNewWarAttackers: number;
  maxWarAttackers: number;
  turkey: {
    exists: boolean;
    rank: number | null;
    score: number | null;
    treasury: number;
    manpower: number;
    provinces: number;
    army: number;
    movements: number;
    provinceArmies: number;
    netDailyGold: number;
    militaryUpkeep: number;
    infrastructureUpkeep: number;
    wars: number;
  };
  watchedNationEconomies: Array<{
    id: string;
    name: string;
    isPlayerEconomy: boolean;
    provinces: number;
    treasury: number;
    netMonthlyGold: number;
    taxMonthlyGold: number;
    productionMonthlyGold: number;
    tradeMonthlyGold: number;
    expensesMonthlyGold: number;
    ecoScienceTechs: number;
  }>;
  top10: Array<{ id: string; name: string; rank: number; score: number }>;
}

function argValue(name: string, fallback: string): string {
  const idx = process.argv.indexOf(`--${name}`);
  return idx >= 0 && process.argv[idx + 1] ? process.argv[idx + 1] : fallback;
}

function hasFlag(name: string): boolean {
  return process.argv.includes(`--${name}`);
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function countNewWars(wars: ActiveWar[], fromTick: number, toTick: number): ActiveWar[] {
  return wars.filter((w) => w.startedTick > fromTick && w.startedTick <= toTick);
}

const WATCHED_ECONOMY_NATION_IDS = [
  '643', // Soviet Union
  '840', // United States
  '276', // Germany
  '380', // Italy
  '792', // Turkey / player
  '616', // Poland
  '250', // France
  '826', // United Kingdom
  '620', // Portugal
  '392', // Japan
] as const;

function makeRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function sampleState(params: {
  mode: GameModeId;
  year: number;
  tick: number;
  wallMs: number;
  ticksThisYear: number;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  battles: ActiveBattle[];
  movements: ArmyMovement[];
  newsEvents: WorldNewsEvent[];
  previousTick: number;
  navalFleets: NavalFleet[];
}): Sample {
  const {
    mode,
    year,
    tick,
    wallMs,
    ticksThisYear,
    nations,
    territories,
    relations,
    wars,
    battles,
    movements,
    previousTick,
    navalFleets,
  } = params;
  const nationList = Object.values(nations).filter((n) => !n.isEliminated);
  const ownedProvinces = new Map<string, number>();
  let totalGarrisonTroops = 0;
  let fractionalGarrisons = 0;
  let tinyGarrisons = 0;
  let armiesInProvinces = 0;
  let maxArmiesInOneProvince = 0;
  let provincesWithSplitArmies = 0;
  for (const t of Object.values(territories)) {
    ownedProvinces.set(t.ownerId, (ownedProvinces.get(t.ownerId) || 0) + 1);
    totalGarrisonTroops += t.garrison || 0;
    if (!Number.isInteger(t.garrison)) fractionalGarrisons++;
    if (t.garrison > 0 && t.garrison < 100) tinyGarrisons++;
    const stackCount = t.ownArmies?.length || 0;
    armiesInProvinces += stackCount;
    if (stackCount > maxArmiesInOneProvince) maxArmiesInOneProvince = stackCount;
    if (stackCount > 1) provincesWithSplitArmies++;
  }
  let totalMovingTroops = 0;
  let fractionalMovements = 0;
  let tinyMovements = 0;
  for (const mv of movements) {
    totalMovingTroops += mv.troops || 0;
    if (!Number.isInteger(mv.troops)) fractionalMovements++;
    if (mv.troops > 0 && mv.troops < 100) tinyMovements++;
  }

  const economyByNation = new Map<string, ReturnType<typeof calculateNationEconomy>>();
  for (const n of nationList) {
    if ((ownedProvinces.get(n.id) || 0) === 0) continue;
    economyByNation.set(
      n.id,
      calculateNationEconomy(
        n,
        territories,
        nations,
        relations,
        movements,
        wars,
        mode,
        [],
        { tick, isPlayer: n.id === '792', navalFleets }
      )
    );
  }
  const economies = [...economyByNation.values()];
  const netValues = economies.map((e) => e.netDailyGold);
  const rankings = computeWorldPowerRankings(nations, territories, movements, mode);
  const turkeyRank = rankings.findIndex((r) => r.nation.id === '792');
  const turkeyEntry = turkeyRank >= 0 ? rankings[turkeyRank] : null;
  const turkeyNation = nations['792'];
  const turkeyEcon = economyByNation.get('792');
  const turkeyMovements = movements.filter((m) => m.ownerId === '792');
  let turkeyProvinceArmies = 0;
  for (const t of Object.values(territories)) {
    if (t.ownerId === '792') turkeyProvinceArmies += t.ownArmies?.length || 0;
  }
  const newWars = countNewWars(wars, previousTick, tick);

  return {
    year,
    tick,
    wallMs: Math.round(wallMs),
    msPerTick: Number((wallMs / Math.max(1, ticksThisYear)).toFixed(2)),
    activeNations: nationList.filter((n) => (ownedProvinces.get(n.id) || 0) > 0).length,
    wars: wars.length,
    warParticipants: new Set(wars.flatMap((w) => [...w.attackers, ...w.defenders])).size,
    battles: battles.length,
    movements: movements.length,
    armiesInProvinces,
    maxArmiesInOneProvince,
    provincesWithSplitArmies,
    totalGarrisonTroops: Math.round(totalGarrisonTroops),
    totalMovingTroops: Math.round(totalMovingTroops),
    fractionalGarrisons,
    fractionalMovements,
    tinyGarrisons,
    tinyMovements,
    negativeTreasuryNations: nationList.filter((n) => n.treasury < 0).length,
    zeroTreasuryNations: nationList.filter((n) => Math.abs(n.treasury) < 1e-9).length,
    negativeIncomeNations: economies.filter((e) => e.netDailyGold < 0).length,
    aggregateNetDailyGold: Math.round(netValues.reduce((a, b) => a + b, 0)),
    medianTreasury: Math.round(median(nationList.map((n) => n.treasury))),
    medianNetDailyGold: Math.round(median(netValues)),
    newWarsThisYear: newWars.length,
    maxNewWarAttackers: newWars.reduce((m, w) => Math.max(m, w.attackers.length), 0),
    maxWarAttackers: wars.reduce((m, w) => Math.max(m, w.attackers.length), 0),
    turkey: {
      exists: Boolean(turkeyNation && !turkeyNation.isEliminated),
      rank: turkeyRank >= 0 ? turkeyRank + 1 : null,
      score: turkeyEntry?.score ?? null,
      treasury: Math.round(turkeyNation?.treasury ?? 0),
      manpower: Math.round(turkeyNation?.manpower ?? 0),
      provinces: turkeyEntry?.ownedCount ?? 0,
      army: Math.round(turkeyEntry?.army ?? 0),
      movements: turkeyMovements.length,
      provinceArmies: turkeyProvinceArmies,
      netDailyGold: turkeyEcon?.netDailyGold ?? 0,
      militaryUpkeep: turkeyEcon?.militaryUpkeep ?? 0,
      infrastructureUpkeep: turkeyEcon?.infrastructureUpkeep ?? 0,
      wars: wars.filter((w) => w.attackers.includes('792') || w.defenders.includes('792')).length,
    },
    watchedNationEconomies: WATCHED_ECONOMY_NATION_IDS.map((nationId) => {
      const nation = nations[nationId];
      const economy = economyByNation.get(nationId);
      const provinces = ownedProvinces.get(nationId) ?? 0;
      return {
        id: nationId,
        name: nation?.name ?? nationId,
        isPlayerEconomy: nationId === '792',
        provinces,
        treasury: Math.round(nation?.treasury ?? 0),
        netMonthlyGold: Math.round((economy?.netDailyGold ?? 0) * 30),
        taxMonthlyGold: Math.round((economy?.taxIncome ?? 0) * 30),
        productionMonthlyGold: Math.round((economy?.productionIncome ?? 0) * 30),
        tradeMonthlyGold: Math.round((economy?.tradeIncome ?? 0) * 30),
        expensesMonthlyGold: Math.round(
          ((economy?.militaryUpkeep ?? 0) + (economy?.infrastructureUpkeep ?? 0)) * 30
        ),
        ecoScienceTechs:
          nation?.unlockedTechs.filter((tech) => tech.startsWith('eco_') || tech.startsWith('sci_'))
            .length ?? 0,
      };
    }),
    top10: rankings.slice(0, 10).map((r, i) => ({

      id: r.nation.id,
      name: r.nation.name,
      rank: i + 1,
      score: r.score,
    })),
  };
}

async function runMode(mode: GameModeId, years: number, hoursStep: number): Promise<{
  mode: GameModeId;
  name: string;
  initial: Sample;
  yearly: Sample[];
}> {
  const modeName = GAME_MODES.find((m) => m.id === mode)?.name ?? mode;
  const originalRandom = Math.random;
  Math.random = makeRng(0x1a2b3c4d ^ mode.length);
  try {
    const started = performance.now();
    const bundle = initializeWorld2026(mode);
    let tick = 0;
    let hour = 8;
    let nations = bundle.nations;
    let territories = bundle.territories;
    let relations = bundle.relations;
    let wars: ActiveWar[] = [];
    let battles: ActiveBattle[] = [];
    let movements: ArmyMovement[] = [];
    let newsEvents: WorldNewsEvent[] = [];
    let auxiliary: Partial<GameTickOutput> = {};
    const initial = sampleState({
      mode,
      year: 0,
      tick,
      wallMs: performance.now() - started,
      ticksThisYear: 0,
      nations,
      territories,
      relations,
      wars,
      battles,
      movements,
      newsEvents,
      previousTick: 0,
      navalFleets: [],
    });
    const yearly: Sample[] = [];
    const totalDays = Math.round(years * 365);
    const stepsPerDay = Math.max(1, Math.round(24 / hoursStep));
    const totalSteps = totalDays * stepsPerDay;
    let yearStarted = performance.now();
    let previousTick = 0;

    for (let step = 0; step < totalSteps; step++) {
      const out = computeGameTick({
        tick,
        hour,
        hoursStep,
        speed: hoursStep === 12 ? 5 : hoursStep === 6 ? 4 : hoursStep === 4 ? 3 : hoursStep === 3 ? 2 : 1,
        gameMode: mode,
        playerNationId: '792',
        nations,
        territories,
        relations,
        wars,
        battles,
        movements,
        newsEvents,
        seaArmies: auxiliary.seaArmies,
        navalFleets: auxiliary.navalFleets,
        navalBattles: auxiliary.navalBattles,
        diplomaticEnvoys: auxiliary.diplomaticEnvoys,
        warJustifications: auxiliary.warJustifications,
        activeIncomingOffer: auxiliary.incomingDiplomaticOffer,
        activeIncomingOffers: auxiliary.incomingDiplomaticOffers,
        activeEnemyPeaceDictate: auxiliary.triggeredEnemyPeaceDictate,
        previousAnnualNewspaper: auxiliary.triggeredAnnualNewspaper,
        settings: DEFAULT_GAME_SETTINGS,
        worldSeed: 202603,
      });
      auxiliary = {
        ...out,
        incomingDiplomaticOffer: out.clearIncomingOffer ? null : (out.incomingDiplomaticOffer ?? auxiliary.incomingDiplomaticOffer),
        incomingDiplomaticOffers: out.incomingDiplomaticOffers ?? auxiliary.incomingDiplomaticOffers,
        triggeredEnemyPeaceDictate: out.triggeredEnemyPeaceDictate ?? auxiliary.triggeredEnemyPeaceDictate,
        triggeredAnnualNewspaper: out.triggeredAnnualNewspaper ?? auxiliary.triggeredAnnualNewspaper,
        diplomaticEnvoys: out.diplomaticEnvoys ?? auxiliary.diplomaticEnvoys,
        warJustifications: out.warJustifications ?? auxiliary.warJustifications,
      };
      tick = out.nextTick;
      hour = out.nextHour;
      nations = out.nations;
      territories = out.territories;
      relations = out.relations;
      wars = out.wars;
      battles = out.battles;
      movements = out.movements;
      newsEvents = out.newsEvents;

      if ((step + 1) % (365 * stepsPerDay) === 0) {
        const year = (step + 1) / (365 * stepsPerDay);
        const now = performance.now();
        yearly.push(
          sampleState({
            mode,
            year,
            tick,
            wallMs: now - yearStarted,
            ticksThisYear: 365 * stepsPerDay,
            nations,
            territories,
            relations,
            wars,
            battles,
            movements,
            newsEvents,
            previousTick,
            navalFleets: out.navalFleets,
          })
        );
        if (outPath) {
          mkdirSync(dirname(outPath), { recursive: true });
          writeFileSync(`${outPath}.${mode}.partial.json`, JSON.stringify({ mode, name: modeName, initial, yearly }, null, 2) + "\n");
        }
        previousTick = tick;
        yearStarted = now;
        const s = yearly[yearly.length - 1];
        console.error(
          `[${mode}] Y${year}: ${Math.round(s.wallMs / 1000)}s | wars=${s.wars} nations=${s.activeNations} negIncome=${s.negativeIncomeNations} TR=#${s.turkey.rank} treasury=${s.turkey.treasury} army=${s.turkey.army}`
        );
      }
    }
    return { mode, name: modeName, initial, yearly };
  } finally {
    Math.random = originalRandom;
  }
}

const years = Math.max(1, Number(argValue('years', '10')));
const hoursStep = Math.max(1, Math.min(24, Number(argValue('step', '24'))));
const outPath = argValue('out', '');
const all = hasFlag('all');
const requestedMode = argValue('mode', 'STANDARD_2026') as GameModeId;
const modesArg = argValue('modes', '');
const modes: GameModeId[] = modesArg
  ? modesArg.split(',').map((id) => {
      if (!GAME_MODES.some((mode) => mode.id === id)) throw new Error(`Unknown game mode: ${id}`);
      return id as GameModeId;
    })
  : all ? GAME_MODES.map((m) => m.id) : [requestedMode];

const report: {
  generatedAt: string;
  engine: string;
  years: number;
  hoursStep: number;
  scenarios: Awaited<ReturnType<typeof runMode>>[];
} = {
  generatedAt: new Date().toISOString(),
  engine: 'computeGameTick (production headless)',
  years,
  hoursStep,
  scenarios: [],
};

for (const mode of modes) {
  report.scenarios.push(await runMode(mode, years, hoursStep));
}

if (outPath) {
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.error(`Report written to ${outPath}`);
} else {
  console.log(JSON.stringify(report, null, 2));
}