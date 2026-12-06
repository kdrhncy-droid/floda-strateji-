import React from 'react';
import type { PactCapacityLine } from '../../../engine/actions/diplomacy/pactCapacityRules';
import { AoH3GlyphName, AoH3GlyphSvg } from '../../illustrations/AoH3Illustrations';

interface DiplomaticCapacityStripProps {
  capacity: PactCapacityLine;
  /** Kapasite artırma yolunu göster (oyuncu "neden reddedildi" sorusunun cevabını görsün) */
  showUpgradeHint?: boolean;
}

type StripRow = {
  key: string;
  label: string;
  used: number;
  max: number;
  glyph: AoH3GlyphName;
  iconClass: string;
  barClass: string;
};

/**
 * v1.7.13 — Diplomasi kapasitesi şeridi.
 *
 * İttifak 1-2 pakt ile sınırlı; artırmak medeniyet puanı (Diplomatik Kapasite
 * avantajı), Diplomasi Teşkilatı mirası veya idari teknoloji istiyor. Bu şerit,
 * oyuncunun kapasitesini ve dolduğunda neden yeni pakt kuramadığını gösterir.
 *
 * Görsel dil: her pakt türü kendi mikro kartında (ikon + büyük sayı + taban
 * çubuğu). Kapasite dolduğunda kart kızarır ve "kapasite dolu" etiketi çıkar.
 */
export const DiplomaticCapacityStrip: React.FC<DiplomaticCapacityStripProps> = ({
  capacity,
  showUpgradeHint = true,
}) => {
  const rows: StripRow[] = [
    {
      key: 'alliance',
      label: 'İttifak',
      ...capacity.alliances,
      glyph: 'handshake',
      iconClass: 'text-[#e0b86e]',
      barClass: 'bg-[#e0b86e]/85',
    },
    {
      key: 'nap',
      label: 'Saldırmazlık',
      ...capacity.nonAggression,
      glyph: 'shield',
      iconClass: 'text-sky-300',
      barClass: 'bg-sky-400/80',
    },
    {
      key: 'trade',
      label: 'Ticaret',
      ...capacity.trade,
      glyph: 'gold',
      iconClass: 'text-emerald-300',
      barClass: 'bg-emerald-400/80',
    },
  ];
  const isFull = rows.some((row) => row.used >= row.max);

  return (
    <div data-testid="diplomacy-capacity-strip" className="space-y-1.5">
      <div className="grid grid-cols-3 gap-1.5">
        {rows.map((row) => {
          const full = row.used >= row.max;
          const pct = row.max > 0 ? Math.min(100, Math.round((row.used / row.max) * 100)) : 0;
          return (
            <div
              key={row.key}
              data-testid={`diplomacy-capacity-${row.key}`}
              className={`relative overflow-hidden rounded-lg border px-2 pt-1.5 pb-2.5 ${
                full
                  ? 'border-rose-400/45 bg-rose-950/30'
                  : 'border-[#caa15a]/25 bg-[#171310]'
              }`}
            >
              <div className="flex items-center gap-1">
                <AoH3GlyphSvg
                  name={row.glyph}
                  className={`h-3 w-3 shrink-0 ${full ? 'text-rose-300' : row.iconClass}`}
                />
                <span className="truncate text-[8.5px] font-semibold uppercase leading-none tracking-[0.08em] text-[#9b8e78]">
                  {row.label}
                </span>
              </div>
              <div className="mt-1 flex items-baseline font-mono-num leading-none">
                <span
                  className={`text-[13px] font-bold ${full ? 'text-rose-300' : 'text-[#f3ead7]'}`}
                >
                  {row.used}
                </span>
                <span className="text-[9.5px] font-semibold text-[#7d7261]">/{row.max}</span>
              </div>
              <div
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-[2.5px] bg-[#caa15a]/12"
              >
                <div
                  className={`h-full transition-[width] duration-300 ${
                    full ? 'bg-rose-400/85' : row.barClass
                  }`}
                  style={{ width: `${pct === 0 ? 0 : Math.max(6, pct)}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex items-center justify-between gap-2">
        {isFull ? (
          <span className="text-[9px] font-bold uppercase tracking-[0.08em] text-rose-300/90">
            kapasite dolu
          </span>
        ) : (
          <span className="text-[9px] tracking-wide text-[#7d7261]">pakt kapasitesi</span>
        )}
        {showUpgradeHint && (
          <span
            className="inline-flex items-center gap-1 rounded-md border border-[#caa15a]/30 bg-[#caa15a]/10 px-1.5 py-[1px] text-[8.5px] font-semibold tracking-wide text-[#e0b86e]"
            title="Medeniyet Avantajları > Diplomatik Kapasite her kademede +1 ittifak ve +1 saldırmazlık hakkı verir."
          >
            <AoH3GlyphSvg name="star" className="w-2.5 h-2.5 shrink-0" />
            <span>Diplomatik Kapasite</span>
          </span>
        )}
      </div>
    </div>
  );
};
