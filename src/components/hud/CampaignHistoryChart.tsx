import React, { useMemo, useState } from 'react';
import {
  computeHistoryMetricSeries,
  type CampaignHistoryMetric,
  type CampaignHistoryPoint,
} from '../../engine/campaignHistoryTracker';
import { sound } from '../../utils/soundEngine';

interface CampaignHistoryChartProps {
  history: ReadonlyArray<CampaignHistoryPoint>;
}

interface MetricOption {
  id: CampaignHistoryMetric;
  label: string;
  stroke: string;
  fillTop: string;
  formatValue: (v: number) => string;
}

const formatCompactTr = (value: number): string => {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 10_000) return `${sign}${Math.round(abs / 1_000)}B`;
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(1)}B`;
  return `${Math.round(value).toLocaleString('tr-TR')}`;
};

const METRIC_OPTIONS: ReadonlyArray<MetricOption> = [
  {
    id: 'monthlyIncome',
    label: 'Aylık Gelir',
    stroke: '#34d399',
    fillTop: 'rgba(52, 211, 153, 0.28)',
    formatValue: (v) => `${v >= 0 ? '+' : ''}${formatCompactTr(v)} A`,
  },
  {
    id: 'treasury',
    label: 'Hazine',
    stroke: '#e0b86e',
    fillTop: 'rgba(224, 184, 110, 0.30)',
    formatValue: (v) => `${formatCompactTr(v)} A`,
  },
  {
    id: 'gdp',
    label: 'GSYİH',
    stroke: '#60a5fa',
    fillTop: 'rgba(96, 165, 250, 0.26)',
    formatValue: (v) => formatCompactTr(v),
  },
  {
    id: 'activeArmy',
    label: 'Ordu Gücü',
    stroke: '#f87171',
    fillTop: 'rgba(248, 113, 113, 0.26)',
    formatValue: (v) => `${formatCompactTr(v)} asker`,
  },
  {
    id: 'territories',
    label: 'Eyalet',
    stroke: '#c084fc',
    fillTop: 'rgba(192, 132, 252, 0.26)',
    formatValue: (v) => `${Math.round(v).toLocaleString('tr-TR')}`,
  },
  {
    id: 'population',
    label: 'Nüfus',
    stroke: '#fbbf24',
    fillTop: 'rgba(251, 191, 36, 0.26)',
    formatValue: (v) => formatCompactTr(v),
  },
];

const CHART_W = 640;
const CHART_H = 200;
const PAD_L = 56;
const PAD_R = 18;
const PAD_T = 16;
const PAD_B = 28;
const PLOT_W = CHART_W - PAD_L - PAD_R;
const PLOT_H = CHART_H - PAD_T - PAD_B;

export const CampaignHistoryChart: React.FC<CampaignHistoryChartProps> = ({
  history,
}) => {
  const [metric, setMetric] = useState<CampaignHistoryMetric>('monthlyIncome');

  const activeOption =
    METRIC_OPTIONS.find((m) => m.id === metric) ?? METRIC_OPTIONS[0];

  const series = useMemo(
    () => computeHistoryMetricSeries(history, metric),
    [history, metric]
  );

  const geometry = useMemo(() => {
    const pts = series.points;
    if (pts.length === 0) return null;

    let minV = series.min;
    let maxV = series.max;
    if (minV === maxV) {
      const pad = Math.max(10, Math.abs(maxV) * 0.15);
      minV = minV >= 0 ? Math.max(0, minV - pad) : minV - pad;
      maxV = maxV + pad;
    } else {
      const range = maxV - minV;
      minV = minV >= 0 ? Math.max(0, minV - range * 0.08) : minV - range * 0.1;
      maxV = maxV + range * 0.08;
    }

    const span = Math.max(1, maxV - minV);
    const toY = (val: number) => PAD_T + PLOT_H - ((val - minV) / span) * PLOT_H;

    const coords =
      pts.length === 1
        ? [
            { x: PAD_L, y: toY(pts[0].value), point: pts[0] },
            { x: PAD_L + PLOT_W, y: toY(pts[0].value), point: pts[0] },
          ]
        : pts.map((point, idx) => ({
            x: PAD_L + (idx / (pts.length - 1)) * PLOT_W,
            y: toY(point.value),
            point,
          }));

    const linePath = coords
      .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');
    const baselineY = PAD_T + PLOT_H;
    const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(
      1
    )} ${baselineY.toFixed(1)} L ${coords[0].x.toFixed(1)} ${baselineY.toFixed(1)} Z`;

    const gridTicks = [0, 0.33, 0.66, 1].map((t) => {
      const value = maxV - t * span;
      return {
        y: PAD_T + t * PLOT_H,
        label: formatCompactTr(value),
      };
    });

    const firstDate = pts[0].dateLabel;
    const midDate =
      pts.length >= 3 ? pts[Math.floor(pts.length / 2)].dateLabel : null;
    const lastDate = pts[pts.length - 1].dateLabel;

    return {
      coords,
      linePath,
      areaPath,
      gridTicks,
      firstDate,
      midDate,
      lastDate,
      lastCoord: coords[coords.length - 1],
    };
  }, [series]);

  const gradientId = `floda-history-grad-${metric}`;
  const deltaSign = series.delta > 0 ? '+' : '';
  const deltaText =
    series.points.length > 1
      ? `${deltaSign}${formatCompactTr(series.delta)}${
          series.deltaPct !== null ? ` (${deltaSign}${series.deltaPct}%)` : ''
        }`
      : 'Başlangıç noktası';

  return (
    <div
      data-testid="campaign-history-chart"
      className="rounded-lg border border-[#caa15a]/25 bg-[#110e0a] p-3"
    >
      {/* Metric selector strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex flex-wrap items-center gap-1">
          {METRIC_OPTIONS.map((opt) => {
            const active = opt.id === metric;
            return (
              <button
                key={opt.id}
                type="button"
                data-testid={`chart-metric-${opt.id}`}
                onClick={() => {
                  sound.playTabSwitch();
                  setMetric(opt.id);
                }}
                className={`px-2.5 py-1 rounded text-[11px] font-bold transition-colors cursor-pointer border ${
                  active
                    ? 'bg-[#2a2114] border-[#e0b86e]/65 text-[#f7e7c2]'
                    : 'bg-[#17130e] border-white/8 text-[#a69880] hover:text-[#eadcc2] hover:border-[#caa15a]/35'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 text-xs font-mono-num">
          <span className="font-extrabold text-[#faf1de]">
            {activeOption.formatValue(series.latest)}
          </span>
          <span className="text-[#caa15a]/45">·</span>
          <span
            className={`text-[11px] font-bold ${
              series.delta > 0
                ? 'text-emerald-400'
                : series.delta < 0
                ? 'text-rose-400'
                : 'text-[#a69880]'
            }`}
          >
            {deltaText}
          </span>
        </div>
      </div>

      {/* Responsive SVG plot */}
      {geometry ? (
        <div className="relative">
          <svg
            viewBox={`0 0 ${CHART_W} ${CHART_H}`}
            className="w-full h-[185px] sm:h-[205px] block select-none"
            role="img"
            aria-label={`${activeOption.label} zaman serisi grafiği`}
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={activeOption.fillTop} />
                <stop offset="100%" stopColor="rgba(17, 14, 10, 0)" />
              </linearGradient>
            </defs>

            {geometry.gridTicks.map((gt, idx) => (
              <g key={idx}>
                <line
                  x1={PAD_L}
                  y1={gt.y}
                  x2={CHART_W - PAD_R}
                  y2={gt.y}
                  stroke="rgba(202, 161, 90, 0.12)"
                  strokeDasharray="3 4"
                />
                <text
                  x={PAD_L - 8}
                  y={gt.y + 3.5}
                  textAnchor="end"
                  fill="#9b8d75"
                  fontSize="10"
                  fontFamily="ui-monospace, SFMono-Regular, monospace"
                >
                  {gt.label}
                </text>
              </g>
            ))}

            <path d={geometry.areaPath} fill={`url(#${gradientId})`} />
            <path
              d={geometry.linePath}
              fill="none"
              stroke={activeOption.stroke}
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle
              cx={geometry.lastCoord.x}
              cy={geometry.lastCoord.y}
              r="4"
              fill="#110e0a"
              stroke={activeOption.stroke}
              strokeWidth="2.2"
            />

            {/* X-axis dates */}
            <text
              x={PAD_L}
              y={CHART_H - 7}
              textAnchor="start"
              fill="#8f826b"
              fontSize="10"
              fontFamily="ui-monospace, SFMono-Regular, monospace"
            >
              {geometry.firstDate}
            </text>
            {geometry.midDate && (
              <text
                x={PAD_L + PLOT_W / 2}
                y={CHART_H - 7}
                textAnchor="middle"
                fill="#8f826b"
                fontSize="10"
                fontFamily="ui-monospace, SFMono-Regular, monospace"
              >
                {geometry.midDate}
              </text>
            )}
            {series.points.length > 1 && (
              <text
                x={CHART_W - PAD_R}
                y={CHART_H - 7}
                textAnchor="end"
                fill="#c5b496"
                fontSize="10"
                fontFamily="ui-monospace, SFMono-Regular, monospace"
              >
                {geometry.lastDate}
              </text>
            )}
          </svg>

          {series.points.length <= 1 && (
            <p className="mt-1.5 text-[11px] text-[#9b8d75]">
              Zaman ilerledikçe her 15 oyun gününde bir yeni veri noktası grafiğe eklenir.
            </p>
          )}
        </div>
      ) : (
        <div className="h-[180px] flex items-center justify-center text-xs text-[#9b8d75]">
          Tarihsel kayıt toplanıyor...
        </div>
      )}
    </div>
  );
};
