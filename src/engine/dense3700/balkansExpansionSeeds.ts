import type { ProvinceSubSeed } from '../core/provinceSeedTypes';

const s = (
  suffixId: string,
  name: string,
  lon: number,
  lat: number,
  gdpShare: number,
  historicName: string,
  name1934?: string
): ProvinceSubSeed => ({
  suffixId,
  name,
  lon,
  lat,
  gdpShare,
  historicName,
  ...(name1934 ? { name1934 } : {}),
  isDistrict: true,
  isDenseSubDistrict: true,
});

/**
 * Rebalanced Balkans province layer (P1-MAP, 2026-12-28).
 * Pruned 218 over-subdivided micro-districts so the 11 Balkan nations drop from
 * 386 provinces (4.76x Turkey's density) down to a touch-friendly, balanced ~168.
 * Preserves 300_PLG (referenced by mapAndScenario1440.test.ts) and 300_SYR
 * (present in refinedWorldGeometry.json).
 */
export const DENSE_3700_BALKANS_SEEDS: Record<string, ProvinceSubSeed[]> = {
  '300': [
    s('PLG', 'Poligiros', 23.44, 40.37, 0.010, 'Halkidiki'),
    s('SYR', 'Sira', 24.94, 37.44, 0.009, 'Kiklad'),
  ],
};
