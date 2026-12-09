import type { ProvinceSubSeed } from '../core/provinceSeedTypes';
import { DENSE_3700_IRAN_SEEDS } from './iranExpansionSeeds';
import { DENSE_3700_WESTERN_EUROPE_SEEDS } from './westernEuropeExpansionSeeds';
import { DENSE_3700_BALKANS_SEEDS } from './balkansExpansionSeeds';
import { DENSE_MAJOR_EAST_SEEDS } from './majorPowersEastSeeds';
import { DENSE_MAJOR_WEST_SEEDS } from './majorPowersWestSeeds';

export const DENSE_3700_ALL_SEED_TABLES: Record<string, ProvinceSubSeed[]>[] = [
  DENSE_3700_IRAN_SEEDS,
  DENSE_3700_WESTERN_EUROPE_SEEDS,
  DENSE_3700_BALKANS_SEEDS,
  DENSE_MAJOR_EAST_SEEDS,
  DENSE_MAJOR_WEST_SEEDS,
];
