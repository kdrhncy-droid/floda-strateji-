import React from 'react';
import type { ProductPieSlice } from '../../../engine/economy/tradeConcessionEngine';

interface TradeProductPieChartProps {
  productShortName: string;
  productColor: string;
  slices: ProductPieSlice[];
  playerNationId: string;
  playerSharePct: number;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeDonutSlice(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  startAngle: number,
  endAngle: number
): string {
  const outerStart = polarToCartesian(cx, cy, outerR, endAngle);
  const outerEnd = polarToCartesian(cx, cy, outerR, startAngle);
  const innerStart = polarToCartesian(cx, cy, innerR, endAngle);
  const innerEnd = polarToCartesian(cx, cy, innerR, startAngle);
  const largeArc = endAngle - startAngle > 180 ? 1 : 0;

  return [
    `M ${outerStart.x.toFixed(2)} ${outerStart.y.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 0 ${outerEnd.x.toFixed(2)} ${outerEnd.y.toFixed(2)}`,
    `L ${innerEnd.x.toFixed(2)} ${innerEnd.y.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 1 ${innerStart.x.toFixed(2)} ${innerStart.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

export const TradeProductPieChart: React.FC<TradeProductPieChartProps> = ({
  productShortName,
  productColor,
  slices,
  playerNationId,
  playerSharePct,
}) => {
  const totalPct = slices.reduce((sum, s) => sum + Math.max(0, s.sharePct), 0) || 100;
  const cx = 60;
  const cy = 60;
  const outerR = 52;
  const innerR = 30;

  let cursorAngle = 0;
  const renderedSlices = slices.map((slice) => {
    const sweep = (Math.max(0, slice.sharePct) / totalPct) * 360;
    const startAngle = cursorAngle;
    const endAngle = cursorAngle + sweep;
    cursorAngle = endAngle;
    return { slice, startAngle, endAngle, sweep };
  });

  return (
    <div
      data-testid="trade-product-pie-chart"
      className="flex items-center gap-2.5 rounded-xl bg-[#19140f] border border-[#caa15a]/25 p-2"
    >
      <div className="relative w-[94px] h-[94px] shrink-0">
        <svg
          viewBox="0 0 120 120"
          className="w-full h-full"
          role="img"
          aria-label={`${productShortName} küresel üretici payı pasta grafiği`}
        >
          <circle cx={cx} cy={cy} r={outerR} fill="#120e0a" />
          {renderedSlices.length === 1 && renderedSlices[0].sweep >= 359.5 ? (
            <circle
              cx={cx}
              cy={cy}
              r={(outerR + innerR) / 2}
              fill="none"
              stroke={renderedSlices[0].slice.color}
              strokeWidth={outerR - innerR}
            />
          ) : (
            renderedSlices.map(({ slice, startAngle, endAngle, sweep }) => {
              if (sweep < 0.8) return null;
              const safeEnd = sweep >= 359.5 ? startAngle + 359.4 : endAngle;
              return (
                <path
                  key={slice.id}
                  d={describeDonutSlice(cx, cy, outerR, innerR, startAngle, safeEnd)}
                  fill={slice.color}
                  stroke="#14100c"
                  strokeWidth={1.2}
                />
              );
            })
          )}
          <circle cx={cx} cy={cy} r={innerR - 0.5} fill="#14100c" />
        </svg>

        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-1.5">
          <span
            className="text-[8.5px] font-bold uppercase tracking-wide leading-tight truncate max-w-[46px]"
            style={{ color: productColor }}
          >
            {productShortName}
          </span>
          <span className="font-mono-num tabular-nums text-[11px] font-extrabold text-[#faf3e3] leading-tight">
            %{playerSharePct.toFixed(playerSharePct >= 10 ? 0 : 1)}
          </span>
          <span className="text-[8px] text-[#9f917a] leading-none">Payınız</span>
        </div>
      </div>

      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#b8a990] pb-0.5 border-b border-[#caa15a]/15">
          Başlıca Üreticiler
        </div>
        {slices.map((slice) => {
          const isPlayer = slice.nationId === playerNationId;
          return (
            <div
              key={slice.id}
              className="flex items-center justify-between gap-2 text-[10.5px] leading-tight py-[1px]"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="w-2 h-2 rounded-[2px] shrink-0 border border-black/30"
                  style={{ backgroundColor: slice.color }}
                />
                <span
                  className={`truncate ${
                    isPlayer ? 'font-bold text-[#e0b86e]' : 'text-[#e9dec8]'
                  }`}
                >
                  {slice.label}
                  {isPlayer ? ' (Sen)' : ''}
                </span>
              </div>
              <span className="font-mono-num tabular-nums text-[10px] font-bold text-[#faf3e3] shrink-0">
                %{slice.sharePct.toFixed(1)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
