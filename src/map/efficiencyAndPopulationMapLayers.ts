import type { MapMode, Nation, Territory } from '../types/game';
import { calculateProvinceDevelopment } from '../engine/core/provinceDevelopmentCalc';

export interface MapOverlayLegendTier {
  label: string;
  rangeLabel: string;
  color: string;
  description: string;
}

export interface EconomicEfficiencyAssessment {
  /** Overall local economic efficiency percentage (e.g. 42..240). */
  efficiencyPct: number;
  /** Normalized 0..1 intensity within the choropleth scale. */
  normalized: number;
  /** Discrete 0..4 tier index matching ECONOMIC_EFFICIENCY_LEGEND_TIERS. */
  tierIndex: 0 | 1 | 2 | 3 | 4;
  tierLabel: string;
  shortTag: string;
  fillColor: string;
  borderAccent: string;
}

export interface PopulationDensityAssessment {
  /** Raw territory population stored in thousands (e.g. 1250 = 1.25M). */
  populationThousands: number;
  /** Area/urban-adjusted density index in thousands-equivalent. */
  densityScore: number;
  /** Normalized 0..1 intensity within the choropleth scale. */
  normalized: number;
  /** Discrete 0..4 tier index matching POPULATION_DENSITY_LEGEND_TIERS. */
  tierIndex: 0 | 1 | 2 | 3 | 4;
  tierLabel: string;
  shortTag: string;
  fillColor: string;
  borderAccent: string;
}

/**
 * Distinct 5-tier cartographic ramp for Economic Efficiency:
 * Rust Crimson (<75%) -> Warm Amber (75-109%) -> Olive Chartreuse (110-144%)
 * -> Rich Jade (145-184%) -> Royal Deep Teal (185%+).
 * Visually separate from ECONOMIC's monochrome emerald investment gradient.
 */
export const ECONOMIC_EFFICIENCY_LEGEND_TIERS: readonly MapOverlayLegendTier[] = [
  {
    label: 'Düşük',
    rangeLabel: '<%75',
    color: '#A63A32',
    description: 'İşgal, yüksek huzursuzluk veya düşük yerel üretkenlik',
  },
  {
    label: 'Gelişmekte',
    rangeLabel: '%75–%109',
    color: '#C78A32',
    description: 'Temel vergi ve tarımsal üretim dengesi',
  },
  {
    label: 'Dengeli',
    rangeLabel: '%110–%144',
    color: '#7E9E35',
    description: 'İstikrarlı yerel altyapı ve sağlıklı vergi akışı',
  },
  {
    label: 'Yüksek',
    rangeLabel: '%145–%184',
    color: '#1E8A6E',
    description: 'Sanayi, ticaret ve vergi yatırımlarıyla güçlü verim',
  },
  {
    label: 'Zirve',
    rangeLabel: '%185+',
    color: '#0D5E78',
    description: 'Merkezî ekonomi motoru ve azami mali verimlilik',
  },
] as const;

/**
 * Distinct 5-tier cartographic ramp for Population Density:
 * Parchment Sand (<250B) -> Warm Ochre (250B-600B) -> Terracotta (600B-1.8M)
 * -> Deep Crimson Burgundy (1.8M-6M) -> Imperial Plum (6M+).
 */
export const POPULATION_DENSITY_LEGEND_TIERS: readonly MapOverlayLegendTier[] = [
  {
    label: 'Seyrek',
    rangeLabel: '<250B',
    color: '#C8B796',
    description: 'Çöl, bozkır, dağlık veya seyrek yerleşimli bölgeler',
  },
  {
    label: 'Düşük',
    rangeLabel: '250B–600B',
    color: '#D49A5A',
    description: 'Kırsal tarım havzaları ve küçük taşra yerleşimleri',
  },
  {
    label: 'Orta',
    rangeLabel: '600B–1.8M',
    color: '#C86443',
    description: 'Bölgesel kentler ve işlek ticaret koridorları',
  },
  {
    label: 'Yoğun',
    rangeLabel: '1.8M–6M',
    color: '#94293F',
    description: 'Yoğun sanayi kuşakları ve büyük şehir merkezleri',
  },
  {
    label: 'Metropol',
    rangeLabel: '6M+',
    color: '#4F143B',
    description: 'Küresel megakentler ve en yoğun nüfus havzaları',
  },
] as const;

type RgbTuple = readonly [number, number, number];

const EFFICIENCY_STOPS: readonly { value: number; rgb: RgbTuple }[] = [
  { value: 45, rgb: [148, 43, 38] },   // Deep rust crimson
  { value: 75, rgb: [188, 95, 44] },   // Burnt sienna / rust
  { value: 105, rgb: [199, 146, 52] }, // Warm ochre amber
  { value: 138, rgb: [122, 160, 56] }, // Olive chartreuse
  { value: 172, rgb: [30, 138, 110] }, // Rich jade
  { value: 215, rgb: [12, 92, 122] },  // Royal deep teal
];

const POPULATION_STOPS: readonly { value: number; rgb: RgbTuple }[] = [
  { value: 40, rgb: [212, 198, 169] },    // Pale parchment sand
  { value: 250, rgb: [204, 174, 122] },   // Warm dry sand
  { value: 600, rgb: [212, 142, 82] },    // Ochre-amber
  { value: 1800, rgb: [198, 92, 64] },    // Terracotta coral
  { value: 6000, rgb: [146, 39, 64] },    // Deep burgundy crimson
  { value: 18000, rgb: [76, 20, 58] },    // Imperial plum
];

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function sampleLogOrLinearRamp(
  value: number,
  stops: readonly { value: number; rgb: RgbTuple }[],
  useLog: boolean
): string {
  if (value <= stops[0].value) {
    const [r, g, b] = stops[0].rgb;
    return rgbToHex(r, g, b);
  }
  const last = stops[stops.length - 1];
  if (value >= last.value) {
    const [r, g, b] = last.rgb;
    return rgbToHex(r, g, b);
  }

  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (value >= a.value && value <= b.value) {
      const t = useLog
        ? clamp01(
            (Math.log1p(value) - Math.log1p(a.value)) /
              Math.max(1e-6, Math.log1p(b.value) - Math.log1p(a.value))
          )
        : clamp01((value - a.value) / Math.max(1e-6, b.value - a.value));
      return rgbToHex(
        a.rgb[0] + (b.rgb[0] - a.rgb[0]) * t,
        a.rgb[1] + (b.rgb[1] - a.rgb[1]) * t,
        a.rgb[2] + (b.rgb[2] - a.rgb[2]) * t
      );
    }
  }

  const [r, g, b] = last.rgb;
  return rgbToHex(r, g, b);
}

export function isDataOverlayMapMode(mapMode: MapMode): boolean {
  return mapMode === 'ECONOMIC_EFFICIENCY' || mapMode === 'POPULATION_DENSITY';
}

/**
 * Formats territory population (stored in thousands) into compact Turkish map notation:
 * - 185 -> "185B" (185 Bin)
 * - 1420 -> "1.4M"
 * - 14800 -> "15M"
 */
export function formatCompactTurkishPopulation(popThousands: number): string {
  const safe = Math.max(0, Number.isFinite(popThousands) ? popThousands : 0);
  if (safe < 1000) {
    return `${Math.max(1, Math.round(safe))}B`;
  }
  const millions = safe / 1000;
  if (millions < 10) {
    return `${(Math.round((millions + 1e-9) * 10) / 10).toFixed(1)}M`;
  }
  return `${Math.round(millions + 1e-9)}M`;
}

/**
 * Computes a province's real local economic efficiency percentage grounded in
 * simulationEngine.ts tax/production mechanics:
 * - Core/assimilation efficiency
 * - Unrest & occupation penalties
 * - Tax efficiency & economic investments (provinceDevelopmentCalc)
 * - Fiscal & industrial infrastructure buildings (mint, centralBankBranch, factory, market, railway, tradePort, capitalPalace)
 * - Local baseline GDP productivity & national stability/war exhaustion
 */
export function computeProvinceEconomicEfficiency(
  territory: Territory,
  owner?: Nation
): EconomicEfficiencyAssessment {
  const isCore = !territory.coreOwnerId || territory.coreOwnerId === territory.ownerId;
  const assimilation = territory.assimilation ?? (isCore ? 100 : 60);
  const assimMult = isCore ? 1.0 : 0.45 + 0.55 * clamp01(assimilation / 100);

  const unrest = Math.max(0, Math.min(100, territory.unrest ?? 0));
  const unrestMult = Math.max(0.35, 1 - unrest * 0.006);

  const occupationMult = territory.isOccupied || territory.rebelHeld ? 0.52 : 1.0;

  const dev = calculateProvinceDevelopment(territory, owner);
  const buildings = territory.buildings;
  const fiscalBuildingBonus =
    (buildings.mint ?? 0) * 0.14 +
    (buildings.centralBankBranch ?? 0) * 0.16 +
    (buildings.capitalPalace ?? 0) * 0.12 +
    (buildings.factory ?? 0) * 0.07 +
    (buildings.industrialComplex ?? 0) * 0.10 +
    (buildings.tradeHub ?? 0) * 0.06 +
    (buildings.roadNetwork ?? 0) * 0.06 +
    (buildings.shipyard ?? 0) * 0.05;

  const taxInvestBonus = (territory.taxEfficiencyInvested ?? 0) * 0.09;
  const ecoInvestBonus = Math.min(0.42, (dev.totalInvestmentMult - 1) * 0.45);
  const infraAndInvestmentMult = Math.min(
    2.4,
    1 + taxInvestBonus + ecoInvestBonus + Math.min(0.95, fiscalBuildingBonus)
  );

  // Baseline local productivity gives realistic Day-1 contrast across industrial vs frontier provinces
  const baseGdp = Math.max(1, territory.baseGdp ?? 15);
  const pop = Math.max(25, territory.population ?? 100);
  const gdpPerCapita = baseGdp / pop;
  const productivityBase =
    0.72 +
    Math.min(0.38, Math.log1p(baseGdp / 32) * 0.17) +
    Math.min(0.28, Math.log1p(gdpPerCapita * 18) * 0.14);

  const stabilityFactor = owner
    ? 0.86 + clamp01((owner.stability ?? 60) / 100) * 0.24
    : 1.0;
  const warExhaustionPenalty = owner
    ? Math.max(0.76, 1 - Math.max(0, owner.warExhaustion ?? 0) * 0.0035)
    : 1.0;
  const techBonus = owner
    ? Math.min(0.24, (owner.unlockedTechs?.length ?? 0) * 0.012)
    : 0;

  const rawEfficiency =
    productivityBase *
    assimMult *
    unrestMult *
    occupationMult *
    infraAndInvestmentMult *
    stabilityFactor *
    warExhaustionPenalty *
    (1 + techBonus);

  const efficiencyPct = Math.max(20, Math.min(260, Math.round(rawEfficiency * 100)));
  const normalized = clamp01((efficiencyPct - 45) / (215 - 45));

  const tierIndex: 0 | 1 | 2 | 3 | 4 =
    efficiencyPct < 75
      ? 0
      : efficiencyPct < 110
      ? 1
      : efficiencyPct < 145
      ? 2
      : efficiencyPct < 185
      ? 3
      : 4;

  const tier = ECONOMIC_EFFICIENCY_LEGEND_TIERS[tierIndex];

  return {
    efficiencyPct,
    normalized,
    tierIndex,
    tierLabel: tier.label,
    shortTag: `%${efficiencyPct}`,
    fillColor: sampleLogOrLinearRamp(efficiencyPct, EFFICIENCY_STOPS, false),
    borderAccent: tier.color,
  };
}

/**
 * Computes a province's population density assessment from its real population
 * (stored in thousands) with a compact-area urban density factor so dense
 * sub-districts and metropolises highlight accurately alongside mega-provinces.
 */
export function computeProvincePopulationDensity(
  territory: Territory
): PopulationDensityAssessment {
  const populationThousands = Math.max(0, territory.population ?? 0);

  let areaCompactnessFactor = 1.0;
  if (territory.terrain === 'METROPOL') {
    areaCompactnessFactor *= 1.3;
  } else if (territory.terrain === 'COL') {
    areaCompactnessFactor *= 0.86;
  }
  if (territory.isDenseSubDistrict) {
    areaCompactnessFactor *= 1.24;
  } else if (territory.isDistrict) {
    areaCompactnessFactor *= 1.1;
  }

  const densityScore = Math.round(populationThousands * areaCompactnessFactor);
  const normalized = clamp01(
    (Math.log1p(densityScore) - Math.log1p(40)) /
      (Math.log1p(18000) - Math.log1p(40))
  );

  const tierIndex: 0 | 1 | 2 | 3 | 4 =
    densityScore < 250
      ? 0
      : densityScore < 600
      ? 1
      : densityScore < 1800
      ? 2
      : densityScore < 6000
      ? 3
      : 4;

  const tier = POPULATION_DENSITY_LEGEND_TIERS[tierIndex];

  return {
    populationThousands,
    densityScore,
    normalized,
    tierIndex,
    tierLabel: tier.label,
    shortTag: formatCompactTurkishPopulation(populationThousands),
    fillColor: sampleLogOrLinearRamp(densityScore, POPULATION_STOPS, true),
    borderAccent: tier.color,
  };
}

export function getEconomicEfficiencyFillColor(
  territory: Territory,
  owner?: Nation
): string {
  return computeProvinceEconomicEfficiency(territory, owner).fillColor;
}

export function getPopulationDensityFillColor(territory: Territory): string {
  return computeProvincePopulationDensity(territory).fillColor;
}

export function getDataOverlayMapMetric(
  territory: Territory,
  owner: Nation | undefined,
  mapMode: MapMode
): { shortTag: string; borderAccent: string; tierLabel: string } | null {
  if (mapMode === 'ECONOMIC_EFFICIENCY') {
    const res = computeProvinceEconomicEfficiency(territory, owner);
    return {
      shortTag: res.shortTag,
      borderAccent: res.borderAccent,
      tierLabel: res.tierLabel,
    };
  }
  if (mapMode === 'POPULATION_DENSITY') {
    const res = computeProvincePopulationDensity(territory);
    return {
      shortTag: res.shortTag,
      borderAccent: res.borderAccent,
      tierLabel: res.tierLabel,
    };
  }
  return null;
}
