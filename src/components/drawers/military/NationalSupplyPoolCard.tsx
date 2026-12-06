import React from 'react';
import { NationalSupplyCapacityProfile } from '../../../engine/nationalSupplyEngine';
import { formatTroopsShort } from '../../../utils/formatters';
import { sound } from '../../../utils/soundEngine';
import { AoH3GlyphSvg } from '../../illustrations/AoH3Illustrations';
import { AoH3PaintedEmblem } from '../../common/AoH3PaintedEmblem';

export interface NationalSupplyPoolCardProps {
  supply: NationalSupplyCapacityProfile;
  logisticsTier?: number;
  capitalName?: string;
  compact?: boolean;
  onOpenLogisticsInvestment?: () => void;
}

export const NationalSupplyPoolCard: React.FC<NationalSupplyPoolCardProps> = ({
  supply,
  logisticsTier = 0,
  capitalName = 'Başkent',
  compact = false,
  onOpenLogisticsInvestment,
}) => {
  const isCritical = supply.status === 'CRITICAL';
  const isWarning = supply.status === 'WARNING';
  const isOver = isCritical || isWarning;
  const clampedPct = Math.min(100, Math.max(2, supply.utilizationPct));

  const borderTone = isCritical
    ? 'border-rose-500/65 bg-rose-950/20'
    : isWarning
    ? 'border-amber-500/65 bg-amber-950/20'
    : 'border-[#caa15a]/40 bg-[#14100c]';

  const barTone = isCritical
    ? 'bg-gradient-to-r from-amber-500 to-rose-500'
    : isWarning
    ? 'bg-gradient-to-r from-[#caa15a] to-amber-500'
    : 'bg-gradient-to-r from-[#caa15a] to-emerald-400';

  const statusBadge = isCritical ? (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-950/90 border border-rose-400/60 text-rose-200 text-[10px] font-bold">
      <AoH3GlyphSvg name="alert" className="w-3 h-3 shrink-0" />
      <span>Kritik Aşım (+%{supply.overagePct})</span>
    </span>
  ) : isWarning ? (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-950/90 border border-amber-400/60 text-amber-200 text-[10px] font-bold">
      <AoH3GlyphSvg name="alert" className="w-3 h-3 shrink-0" />
      <span>Kapasite Aşımı (+%{supply.overagePct})</span>
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-950/80 border border-emerald-500/45 text-emerald-300 text-[10px] font-bold">
      <AoH3GlyphSvg name="check" className="w-3 h-3 shrink-0" />
      <span>Güvenli İkmal</span>
    </span>
  );

  return (
    <section
      data-testid="national-supply-pool-card"
      className={`rounded-2xl border p-3 space-y-2.5 ${borderTone}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <AoH3PaintedEmblem id="army" size="xs" />
          <div className="min-w-0">
            <div className="text-xs font-display font-bold text-[#f3ead7] truncate">
              {capitalName} Merkezli Ulusal İkmal Havuzu
            </div>
            <div className="text-[10.5px] text-[#b8a990] truncate">
              {supply.connectedProvinceCount} bağlı şehir · Tek şehir yığma cezası yok
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {statusBadge}
          <span
            data-testid="national-supply-ratio-label"
            className={`font-mono-num tabular-nums text-xs font-extrabold ${
              isCritical
                ? 'text-rose-300'
                : isWarning
                ? 'text-amber-300'
                : 'text-emerald-300'
            }`}
          >
            {formatTroopsShort(supply.activeTroops)} /{' '}
            {formatTroopsShort(supply.totalCapacity)} İkmal
          </span>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="w-full h-2 rounded-full bg-[#1a140e] border border-[#caa15a]/25 overflow-hidden">
        <div
          className={`h-full transition-all duration-300 ${barTone}`}
          style={{ width: `${clampedPct}%` }}
        />
      </div>

      {/* Over-capacity or Severed Regions Advisory (Never pauses game) */}
      {isOver && (
        <div
          data-testid="national-supply-overage-notice"
          className={`rounded-xl border px-2.5 py-2 text-[11px] flex flex-wrap items-center justify-between gap-2 ${
            isCritical
              ? 'bg-rose-950/60 border-rose-500/45 text-rose-100'
              : 'bg-amber-950/60 border-amber-500/45 text-amber-100'
          }`}
        >
          <span>
            Kapasite <strong>%{supply.overagePct}</strong> aşıldı: Ordulara{' '}
            <strong className="font-mono-num">
              +%{supply.upkeepSurchargePct}
            </strong>{' '}
            altın bakım gideri ve savaşta kademeli moral düşüşü (Tavan{' '}
            <strong className="font-mono-num">
              %{supply.overCapacityMoraleCap}
            </strong>{' '}
            · Güç{' '}
            <strong className="font-mono-num">
              -%{Math.round((1 - supply.overCapacityCombatMultiplier) * 100)}
            </strong>
            ).
          </span>
          {onOpenLogisticsInvestment && (
            <button
              type="button"
              data-testid="national-supply-upgrade-logistics-btn"
              onClick={() => {
                sound.playClick();
                onOpenLogisticsInvestment();
              }}
              className="px-2.5 py-1 rounded-lg bg-[#caa15a] hover:bg-[#e0b86e] text-[#14100c] text-[10.5px] font-extrabold shrink-0 cursor-pointer"
            >
              Lojistik Yatırımı
            </button>
          )}
        </div>
      )}

      {(supply.capitalFallen || supply.disconnectedProvinceCount > 0) && (
        <div
          data-testid="national-supply-severed-notice"
          className="rounded-xl bg-[#241612] border border-rose-500/45 px-2.5 py-1.5 text-[11px] text-rose-200 flex items-center gap-2"
        >
          <AoH3GlyphSvg name="alert" className="w-3.5 h-3.5 text-rose-400 shrink-0" />
          <span>
            {supply.capitalFallen
              ? 'Başkent işgal altında: Geçici karargâh ile ikmal kapasitesi düştü! '
              : ''}
            {supply.disconnectedProvinceCount > 0
              ? `${supply.disconnectedProvinceCount} şehrin başkent bağı kesik/işgalde (−${formatTroopsShort(
                  supply.severedPotentialCapacity
                )} ikmal toplanamıyor).`
              : ''}
          </span>
        </div>
      )}

      {/* Breakdown Grid */}
      {!compact && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5 text-[10.5px] font-mono-num tabular-nums">
          <div className="rounded-lg bg-[#1a1510] border border-[#caa15a]/25 px-2 py-1.5">
            <div className="text-[9.5px] text-[#a79880] flex items-center gap-1 font-sans">
              <AoH3GlyphSvg name="crown" className="w-3 h-3 text-[#e0b86e] shrink-0" />
              <span className="truncate">Başkent &amp; Nüfus</span>
            </div>
            <div className="font-bold text-[#f3ead7] mt-0.5">
              +{formatTroopsShort(
                supply.breakdown.capitalHqBase +
                  supply.breakdown.populationAndCities
              )}
            </div>
          </div>

          <div className="rounded-lg bg-[#1a1510] border border-[#caa15a]/25 px-2 py-1.5">
            <div className="text-[9.5px] text-[#a79880] flex items-center gap-1 font-sans">
              <AoH3GlyphSvg name="users" className="w-3 h-3 text-emerald-400 shrink-0" />
              <span className="truncate">Tahıl Ambarı</span>
            </div>
            <div className="font-bold text-emerald-300 mt-0.5">
              +{formatTroopsShort(supply.breakdown.granaries)}
            </div>
          </div>

          <div className="rounded-lg bg-[#1a1510] border border-[#caa15a]/25 px-2 py-1.5">
            <div className="text-[9.5px] text-[#a79880] flex items-center gap-1 font-sans">
              <AoH3GlyphSvg name="shield" className="w-3 h-3 text-emerald-400 shrink-0" />
              <span className="truncate">İkmal Deposu</span>
            </div>
            <div className="font-bold text-emerald-300 mt-0.5">
              +{formatTroopsShort(supply.breakdown.supplyDepots)}
            </div>
          </div>

          <div className="rounded-lg bg-[#1a1510] border border-[#caa15a]/25 px-2 py-1.5">
            <div className="text-[9.5px] text-[#a79880] flex items-center gap-1 font-sans">
              <AoH3GlyphSvg name="caravan" className="w-3 h-3 text-[#e0b86e] shrink-0" />
              <span className="truncate">Tahıl/Sığır/Balık</span>
            </div>
            <div className="font-bold text-[#e0b86e] mt-0.5">
              +{formatTroopsShort(supply.breakdown.foodResources)}
            </div>
          </div>

          <div className="rounded-lg bg-[#1a1510] border border-[#caa15a]/25 px-2 py-1.5 flex items-center justify-between gap-1">
            <div className="min-w-0">
              <div className="text-[9.5px] text-[#a79880] flex items-center gap-1 font-sans">
                <AoH3GlyphSvg name="speed" className="w-3 h-3 text-[#e0b86e] shrink-0" />
                <span className="truncate">Lojistik (Sv.{logisticsTier})</span>
              </div>
              <div className="font-bold text-[#e0b86e] mt-0.5 truncate">
                +{formatTroopsShort(supply.breakdown.logisticsInvestmentFlat)}
                {supply.breakdown.logisticsMultiplierPct > 0
                  ? ` · +%${supply.breakdown.logisticsMultiplierPct}`
                  : ''}
              </div>
            </div>
            {onOpenLogisticsInvestment && !isOver && (
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onOpenLogisticsInvestment();
                }}
                title="Lojistik Yatırımı ile Ulusal İkmal Kapasitesini Büyüt"
                className="px-1.5 py-0.5 rounded bg-[#241c13] hover:bg-[#31261a] border border-[#caa15a]/45 text-[10px] font-sans font-bold text-[#e0b86e] shrink-0 cursor-pointer"
              >
                +
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
