import type { DiplomaticRelation, GameModeId } from '../../types/game';
import type { InitialWorldBundle } from '../core/worldTypes';
import { transformBundleTo1440Scenario } from '../scenario1440Builder';
import { transformBundleTo1512Scenario } from '../scenario1512Builder';
import { transformBundleTo1683Scenario } from '../scenario1683Builder';
import { transformBundleTo1876Scenario } from '../scenario1876Builder';
import { transformBundleTo1934Scenario } from '../scenario1934Builder';
import {
  transformBundleTo1836Scenario,
  transformBundleTo1914Scenario,
  transformBundleTo1939Scenario,
} from '../scenarioModernErasBuilder';
import {
  transformBundleTo1950Scenario,
  transformBundleTo1991Scenario,
} from '../scenarioColdWarBuilder';
import { ensureAllNationsHaveRulers } from '../dynastyAndSuccessionEngine';
import { normalizeInitialScenarioDiplomacy } from '../diplomaticRealismEngine';
import { assignHistoricalReligionsAndIdeologies } from '../../data/religionAndCultureData';
import { assignStartingCoastalShipyards } from './coastalGeography';
import { assignStartingMilitaryFactories } from '../militaryFactoryEconomy';
import { computeOilCapacityBreakdown } from '../oilEconomyAndTrade';
import { computeHistoricalStartingOilStockpile } from '../historicalOilEconomy';
import { applyScenarioColonizationFrontiers } from '../colonizationEngine';
import {
  finalizeScenarioRelationAlliances,
  prepareScenarioStartingRelations,
  resolveScenarioStartingVassal,
} from './historical1934Diplomacy';

export interface ScenarioPipelineEntry {
  /** Optional world transformer that reshapes borders, nations, and era stats from the base world. */
  transform?: (baseBundle: InitialWorldBundle) => InitialWorldBundle;
  /** Deterministic ruler generator seed for this historical era. */
  rulerSeed: number;
  /** Mode passed into assignHistoricalReligionsAndIdeologies. */
  religionMode: GameModeId;
}

const DEFAULT_2026_PIPELINE: ScenarioPipelineEntry = {
  rulerSeed: 2026,
  religionMode: 'STANDARD_2026',
};

/**
 * Data-driven scenario finalization registry.
 * Adding a new historical scenario (e.g. 1683, 1836, 1914, 1939, Cold War, 1991) only requires
 * registering a single entry here without branching inside worldBuilder.ts.
 */
export const SCENARIO_PIPELINE_REGISTRY: Partial<
  Record<GameModeId, ScenarioPipelineEntry>
> = {
  EMPIRES_1440: {
    transform: transformBundleTo1440Scenario,
    rulerSeed: 1440,
    religionMode: 'EMPIRES_1440',
  },
  EMPIRES_1512: {
    transform: transformBundleTo1512Scenario,
    rulerSeed: 1512,
    religionMode: 'EMPIRES_1512',
  },
  EMPIRES_1683: {
    transform: transformBundleTo1683Scenario,
    rulerSeed: 1683,
    religionMode: 'EMPIRES_1683',
  },
  VICTORIA_1836: {
    transform: transformBundleTo1836Scenario,
    rulerSeed: 1836,
    religionMode: 'SICK_MAN_1876',
  },
  SICK_MAN_1876: {
    transform: transformBundleTo1876Scenario,
    rulerSeed: 1876,
    religionMode: 'SICK_MAN_1876',
  },
  GREAT_WAR_1914: {
    transform: transformBundleTo1914Scenario,
    rulerSeed: 1914,
    religionMode: 'SICK_MAN_1876',
  },
  WW2_1934: {
    transform: transformBundleTo1934Scenario,
    rulerSeed: 1934,
    religionMode: 'WW2_1934',
  },
  WW2_1939: {
    transform: transformBundleTo1939Scenario,
    rulerSeed: 1939,
    religionMode: 'WW2_1934',
  },
  COLD_WAR_1950: {
    transform: transformBundleTo1950Scenario,
    rulerSeed: 1950,
    religionMode: 'COLD_WAR_1950',
  },
  POST_SOVIET_1991: {
    transform: transformBundleTo1991Scenario,
    rulerSeed: 1991,
    religionMode: 'POST_SOVIET_1991',
  },
};

/** Relax negative starting opinions by 50 points, without turning hostility into friendship.
 * This applies only when creating a scenario; loaded saves and later diplomacy are untouched.
 */
export function softenStartingRelations(
  relations: Record<string, DiplomaticRelation>
): Record<string, DiplomaticRelation> {
  return Object.fromEntries(
    Object.entries(relations).map(([key, relation]) => [
      key,
      relation.score < 0
        ? { ...relation, score: Math.min(0, relation.score + 50) }
        : relation,
    ])
  );
}

export function finalizeWorldForScenario(
  baseBundle: InitialWorldBundle,
  modeId: GameModeId
): InitialWorldBundle {
  const entry = SCENARIO_PIPELINE_REGISTRY[modeId] ?? DEFAULT_2026_PIPELINE;
  const rawTransformed = entry.transform ? entry.transform(baseBundle) : baseBundle;
  const transformed = applyScenarioColonizationFrontiers(rawTransformed, modeId);
  // Most scenarios start independent; 1934 preserves its historical protectorates and curated defense pacts.
  const preparedNations = Object.fromEntries(
    Object.entries(transformed.nations).map(([id, nation]) => [
      id,
      {
        ...nation,
        vassalOf: resolveScenarioStartingVassal(nation, transformed.nations, modeId),
      },
    ])
  );
  const nationsWithRulers = ensureAllNationsHaveRulers(
    preparedNations,
    modeId,
    0,
    entry.rulerSeed
  );
  assignHistoricalReligionsAndIdeologies(
    entry.religionMode,
    nationsWithRulers,
    transformed.territories
  );
  assignStartingCoastalShipyards(nationsWithRulers, transformed.territories);
  assignStartingMilitaryFactories(nationsWithRulers, transformed.territories, modeId);

  const ownedByNation = new Map<string, typeof transformed.territories[string][]>();
  for (const tid in transformed.territories) {
    const t = transformed.territories[tid];
    if (!t || !t.ownerId || t.ownerId === 'UNCLAIMED' || t.isOccupied || t.rebelHeld) continue;
    const list = ownedByNation.get(t.ownerId) || [];
    list.push(t);
    ownedByNation.set(t.ownerId, list);
  }
  for (const [nationId, nation] of Object.entries(nationsWithRulers)) {
    if (!nation || nation.isEliminated || typeof nation.oilStockpile === 'number') continue;
    const ownedProvinces = ownedByNation.get(nationId) || [];
    const cap = computeOilCapacityBreakdown({
      nation,
      territories: ownedProvinces,
      gameMode: modeId,
    }).maxOilCapacity;
    nation.oilStockpile = computeHistoricalStartingOilStockpile({
      nation,
      ownedProvinces,
      maxOilCapacity: cap,
      gameMode: modeId,
    });
  }

  const preparedRelations = prepareScenarioStartingRelations(transformed.relations, modeId);
  const normalizedRelations = softenStartingRelations(
    normalizeInitialScenarioDiplomacy({
      nations: nationsWithRulers,
      territories: transformed.territories,
      relations: preparedRelations,
    })
  );

  return {
    ...transformed,
    nations: nationsWithRulers,
    relations: finalizeScenarioRelationAlliances(normalizedRelations, modeId),
  };
}
