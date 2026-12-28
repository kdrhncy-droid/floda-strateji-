export interface CampaignHistoryPoint {
  tick: number;
  dateLabel: string;
  treasury: number;
  monthlyIncome: number;
  gdp: number;
  activeArmy: number;
  territories: number;
  population: number;
  worldRank: number;
}

export type CampaignHistoryMetric =
  | 'monthlyIncome'
  | 'treasury'
  | 'gdp'
  | 'activeArmy'
  | 'territories'
  | 'population';

export interface HistoryMetricSeries {
  metric: CampaignHistoryMetric;
  points: Array<{ tick: number; dateLabel: string; value: number }>;
  min: number;
  max: number;
  latest: number;
  delta: number;
  deltaPct: number | null;
}

export const MAX_CAMPAIGN_HISTORY_POINTS = 180;
export const HISTORY_SAMPLE_INTERVAL_TICKS = 15;

/**
 * Pure, immutable campaign time-series recorder.
 * Captures the initial campaign baseline immediately and then samples every 15 game days
 * (twice a month), downsampling gracefully if a campaign exceeds 180 samples.
 */
export function recordCampaignHistoryPoint(
  history: ReadonlyArray<CampaignHistoryPoint>,
  sample: CampaignHistoryPoint,
  intervalTicks = HISTORY_SAMPLE_INTERVAL_TICKS
): CampaignHistoryPoint[] {
  if (!Number.isFinite(sample.tick)) return [...history];

  const sanitized: CampaignHistoryPoint = {
    tick: Math.max(0, Math.floor(sample.tick)),
    dateLabel: sample.dateLabel,
    treasury: Math.round(Number.isFinite(sample.treasury) ? sample.treasury : 0),
    monthlyIncome: Math.round(Number.isFinite(sample.monthlyIncome) ? sample.monthlyIncome : 0),
    gdp: Math.round(Number.isFinite(sample.gdp) ? sample.gdp : 0),
    activeArmy: Math.max(0, Math.round(Number.isFinite(sample.activeArmy) ? sample.activeArmy : 0)),
    territories: Math.max(0, Math.round(Number.isFinite(sample.territories) ? sample.territories : 0)),
    population: Math.max(0, Math.round(Number.isFinite(sample.population) ? sample.population : 0)),
    worldRank: Math.max(1, Math.round(Number.isFinite(sample.worldRank) ? sample.worldRank : 1)),
  };

  if (history.length === 0) {
    return [sanitized];
  }

  const last = history[history.length - 1];
  // If same tick (e.g. player spent gold or recruited before time moved), refresh latest sample
  if (sanitized.tick === last.tick) {
    const next = history.slice(0, -1);
    next.push(sanitized);
    return next;
  }

  // If tick went backwards (e.g. new game / loaded earlier save), restart cleanly
  if (sanitized.tick < last.tick) {
    return [sanitized];
  }

  if (sanitized.tick - last.tick < Math.max(1, intervalTicks)) {
    return history as CampaignHistoryPoint[];
  }

  const next = [...history, sanitized];
  if (next.length <= MAX_CAMPAIGN_HISTORY_POINTS) {
    return next;
  }

  // Keep first point, latest 60 points verbatim, and thin older middle entries by 2x
  const head = next.slice(0, next.length - 60).filter((_, idx) => idx === 0 || idx % 2 === 0);
  const tail = next.slice(next.length - 60);
  return [...head, ...tail];
}

/**
 * Extracts a chart-ready time series with min/max bounds and period delta for any metric.
 */
export function computeHistoryMetricSeries(
  history: ReadonlyArray<CampaignHistoryPoint>,
  metric: CampaignHistoryMetric
): HistoryMetricSeries {
  if (history.length === 0) {
    return {
      metric,
      points: [],
      min: 0,
      max: 0,
      latest: 0,
      delta: 0,
      deltaPct: null,
    };
  }

  const points = history.map((pt) => ({
    tick: pt.tick,
    dateLabel: pt.dateLabel,
    value: pt[metric],
  }));

  let min = points[0].value;
  let max = points[0].value;
  for (let i = 1; i < points.length; i++) {
    const v = points[i].value;
    if (v < min) min = v;
    if (v > max) max = v;
  }

  const first = points[0].value;
  const latest = points[points.length - 1].value;
  const delta = latest - first;
  const deltaPct =
    Math.abs(first) > 0 ? Number(((delta / Math.abs(first)) * 100).toFixed(1)) : null;

  return {
    metric,
    points,
    min,
    max,
    latest,
    delta,
    deltaPct,
  };
}
