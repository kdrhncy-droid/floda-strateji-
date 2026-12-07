import { initializeWorld2026 } from '../engine/worldBuilder';
import { computeGameTick } from '../engine/tickEngine';
import { DEFAULT_GAME_SETTINGS } from '../engine/gameSettings';
import { getScenarioStartYear } from '../data/scenarioRegistry';
import { calculateNationEconomy } from '../engine/simulationEngine';
import type {
  ActiveWar,
  ArmyMovement,
  DiplomaticRelation,
  GameModeId,
  Nation,
  NavalFleet,
  SeaArmy,
  Territory,
  WorldNewsEvent,
} from '../types/game';

interface StartRequest {
  type: 'START';
  mode: GameModeId;
  years: number;
  seed: number;
}

type Request = StartRequest | { type: 'STOP' };

interface CountryResult {
  id: string;
  name: string;
  flagCode: string;
  color: string;
  eliminated: boolean;
  provinces: number;
  provinceDelta: number;
  treasury: number;
  treasuryDelta: number;
  manpower: number;
  stability: number;
  inflation: number;
  researchPoints: number;
  techAdvantagePoints: number;
  legacyPoints: number;
  loans: number;
  population: number;
  dailyIncome: number;
  netDailyGold: number;
  garrison: number;
  economyInvestment: number;
  economyTier: number;
  researchTier: number;
  militaryTier: number;
  unlockedTechs: number;
  buildings: number;
  buildingDelta: number;
  queuedConstructions: number;
  resources: Record<string, number>;
}

interface SimulationResult {
  mode: GameModeId;
  startYear: number;
  endTick: number;
  targetDays: number;
  stopped: boolean;
  seed: number;
  countries: CountryResult[];
  activeWars: number;
  newsEvents: WorldNewsEvent[];
  eliminatedCountries: Array<{ name: string; tick: number }>;
}

interface WorkerScope {
  postMessage: (message: unknown) => void;
  onmessage: ((event: MessageEvent<Request>) => void) | null;
}

const scope = globalThis as unknown as WorkerScope;
let stopRequested = false;
let runId = 0;

function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function countBuildings(territories: Record<string, Territory>, ownerId?: string) {
  let total = 0;
  for (const territory of Object.values(territories)) {
    if (ownerId && territory.ownerId !== ownerId) continue;
    for (const level of Object.values(territory.buildings || {})) {
      if (typeof level === 'number' && Number.isFinite(level)) total += level;
    }
  }
  return total;
}

function summarizeCountries(
  nations: Record<string, Nation>,
  territories: Record<string, Territory>,
  startNations: Record<string, Nation>,
  startTerritories: Record<string, Territory>,
  relations: Record<string, DiplomaticRelation>,
  movements: ArmyMovement[],
  wars: ActiveWar[],
  gameMode: GameModeId,
  tick: number,
  seaArmies: SeaArmy[],
  navalFleets: NavalFleet[]
): CountryResult[] {
  const result = Object.values(nations).map((nation) => {
    const owned = Object.values(territories).filter((territory) => territory.ownerId === nation.id);
    const startOwned = Object.values(startTerritories).filter((territory) => territory.ownerId === nation.id);
    const resources: Record<string, number> = {};
    let population = 0;
    let garrison = 0;
    let economyInvestment = 0;
    let queuedConstructions = 0;
    for (const territory of owned) {
      resources[territory.resource] = (resources[territory.resource] || 0) + 1;
      population += territory.population || 0;
      garrison += territory.garrison || 0;
      economyInvestment += territory.economyInvested || 0;
      queuedConstructions += territory.constructionQueue?.length || 0;
    }
    const buildings = countBuildings(territories, nation.id);
    const startNation = startNations[nation.id];
    const economy = calculateNationEconomy(
      nation,
      territories,
      nations,
      relations,
      movements,
      wars,
      gameMode,
      seaArmies,
      { tick, isPlayer: false, navalFleets }
    );
    const dailyIncome =
      economy.taxIncome + economy.productionIncome + economy.tradeIncome +
      economy.straitTollIncome + economy.caravanTradeIncome + economy.seizedBlockadeIncome +
      economy.vassalIncome;
    return {
      id: nation.id,
      name: nation.name,
      flagCode: nation.flagCode,
      color: nation.color,
      eliminated: nation.isEliminated,
      provinces: owned.length,
      provinceDelta: owned.length - startOwned.length,
      treasury: nation.treasury,
      treasuryDelta: nation.treasury - (startNation?.treasury ?? nation.treasury),
      manpower: nation.manpower,
      stability: nation.stability,
      inflation: nation.inflation,
      researchPoints: nation.researchPoints,
      techAdvantagePoints: nation.techAdvantagePoints || 0,
      legacyPoints: nation.legacyPoints || 0,
      loans: nation.loans?.reduce((sum, loan) => sum + loan.outstanding, 0) || 0,
      population,
      dailyIncome,
      netDailyGold: economy.netDailyGold,
      garrison,
      economyInvestment,
      economyTier: nation.economyInvestmentTier || 0,
      researchTier: nation.researchInvestmentTier || 0,
      militaryTier: nation.militaryAcademyTier || 0,
      unlockedTechs: nation.unlockedTechs.length,
      buildings,
      buildingDelta: buildings - countBuildings(startTerritories, nation.id),
      queuedConstructions,
      resources,
    } satisfies CountryResult;
  });
  return result.sort((a, b) => b.provinces - a.provinces || b.dailyIncome - a.dailyIncome);
}

async function runSimulation(request: StartRequest, currentRun: number) {
  stopRequested = false;
  const originalRandom = Math.random;
  Math.random = createSeededRandom(request.seed);
  try {
    const bundle = initializeWorld2026(request.mode);
    const startNations = structuredClone(bundle.nations) as Record<string, Nation>;
    const startTerritories = structuredClone(bundle.territories) as Record<string, Territory>;
    let nations = bundle.nations;
    let territories = bundle.territories;
    let relations = bundle.relations;
    let tick = 0;
    let hour = 8;
    let wars: Parameters<typeof computeGameTick>[0]['wars'] = [];
    let battles: Parameters<typeof computeGameTick>[0]['battles'] = [];
    let movements: Parameters<typeof computeGameTick>[0]['movements'] = [];
    let seaArmies: Parameters<typeof computeGameTick>[0]['seaArmies'] = [];
    let navalFleets: Parameters<typeof computeGameTick>[0]['navalFleets'] = [];
    let navalBattles: Parameters<typeof computeGameTick>[0]['navalBattles'] = [];
    let newsEvents: WorldNewsEvent[] = [];
    const capturedEvents = new Map<string, WorldNewsEvent>();
    const eliminated = new Map<string, number>();
    const startYear = getScenarioStartYear(request.mode);
    const targetDays = Math.round(
      (Date.UTC(startYear + request.years, 0, 1) - Date.UTC(startYear, 0, 1)) / 86_400_000
    );
    let daysCompleted = 0;
    scope.postMessage({ type: 'PROGRESS', days: 0, targetDays, tick: 0 });
    const observerNationId = '__SIMULATION_LAB_OBSERVER__';

    while (daysCompleted < targetDays && !stopRequested && currentRun === runId) {
      const out = computeGameTick({
        tick,
        hour,
        hoursStep: 24,
        speed: 5,
        gameMode: request.mode,
        playerNationId: observerNationId,
        humanNationIds: [],
        nations,
        territories,
        relations,
        wars,
        battles,
        movements,
        seaArmies,
        navalFleets,
        navalBattles,
        newsEvents,
        settings: DEFAULT_GAME_SETTINGS,
        worldSeed: request.seed,
        campaignDifficulty: 'NORMAL',
      });
      tick = out.nextTick;
      hour = out.nextHour;
      nations = out.nations;
      territories = out.territories;
      relations = out.relations;
      wars = out.wars;
      battles = out.battles;
      movements = out.movements;
      seaArmies = out.seaArmies;
      navalFleets = out.navalFleets;
      navalBattles = out.navalBattles;
      newsEvents = out.newsEvents;
      daysCompleted = Math.min(targetDays, tick);

      for (const event of newsEvents) {
        if (!capturedEvents.has(event.id)) capturedEvents.set(event.id, event);
      }
      for (const nation of Object.values(nations)) {
        if (nation.isEliminated && !startNations[nation.id]?.isEliminated && !eliminated.has(nation.id)) {
          eliminated.set(nation.id, tick);
        }
      }

      // Yield once per simulated day so STOP messages can be processed; progress updates are throttled.
      if (daysCompleted % 10 === 0 || daysCompleted >= targetDays) {
        scope.postMessage({ type: 'PROGRESS', days: daysCompleted, targetDays, tick });
      }
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }

    if (currentRun !== runId) return;
    const result: SimulationResult = {
      mode: request.mode,
      startYear,
      endTick: tick,
      targetDays,
      stopped: stopRequested,
      seed: request.seed,
      countries: summarizeCountries(
        nations,
        territories,
        startNations,
        startTerritories,
        relations,
        movements,
        wars,
        request.mode,
        tick,
        seaArmies,
        navalFleets
      ),
      activeWars: wars.length,
      newsEvents: [...capturedEvents.values()].sort((a, b) => a.tick - b.tick).slice(-2000),
      eliminatedCountries: [...eliminated.entries()].map(([nationId, eliminatedAtTick]) => ({
        name: nations[nationId]?.name || nationId,
        tick: eliminatedAtTick,
      })),
    };
    scope.postMessage({ type: 'DONE', result });
  } catch (error) {
    if (currentRun === runId) {
      scope.postMessage({
        type: 'ERROR',
        message: error instanceof Error ? error.message : String(error),
      });
    }
  } finally {
    Math.random = originalRandom;
  }
}

scope.onmessage = (event) => {
  if (event.data.type === 'STOP') {
    stopRequested = true;
    return;
  }
  if (event.data.type === 'START') {
    const thisRun = ++runId;
    void runSimulation(event.data, thisRun);
  }
};
