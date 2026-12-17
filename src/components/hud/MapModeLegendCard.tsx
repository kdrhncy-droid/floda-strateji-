import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Info } from 'lucide-react';
import { MapMode } from '../../types/game';
import { CULTURES, RELIGIONS } from '../../data/religionAndCultureData';
import { RESOURCE_INFO } from '../../data/world2026Data';
import {
  ECONOMIC_EFFICIENCY_LEGEND_TIERS,
  POPULATION_DENSITY_LEGEND_TIERS,
} from '../../map/efficiencyAndPopulationMapLayers';
import {
  ReligionSvg,
  ResourceSvg,
} from '../illustrations/AoH3Illustrations';

export function hasMapModeLegend(mapMode: MapMode): boolean {
  return (
    mapMode === 'ECONOMIC' ||
    mapMode === 'ECONOMIC_EFFICIENCY' ||
    mapMode === 'POPULATION_DENSITY' ||
    mapMode === 'RESOURCES' ||
    mapMode === 'WARS' ||
    mapMode === 'RELIGION' ||
    mapMode === 'CULTURE' ||
    mapMode === 'ASSIMILATION'
  );
}

interface MapModeLegendCardProps {
  mapMode: MapMode;
}

export const MapModeLegendCard: React.FC<MapModeLegendCardProps> = ({ mapMode }) => {
  const [legendOpen, setLegendOpen] = useState(true);

  if (!hasMapModeLegend(mapMode)) return null;

  return (
    <div
      data-testid="map-mode-legend-card"
      className="absolute bottom-3 left-2.5 z-20 pointer-events-auto max-w-[min(265px,calc(100vw-1.25rem))] sm:max-w-[295px] bg-[#14100c]/95 rounded-xl border border-[#caa15a]/45 shadow-2xl backdrop-blur-md overflow-hidden text-[#f3ead7]"
    >
      <button
        type="button"
        onClick={() => setLegendOpen(!legendOpen)}
        aria-expanded={legendOpen}
        aria-controls="map-mode-legend-content"
        className="w-full min-h-[38px] flex items-center justify-between px-2.5 py-1.5 bg-[#1b1510]/90 cursor-pointer select-none border-b border-[#3a2f22] text-left"
      >
        <div className="flex items-center gap-1.5 text-xs font-bold text-[#e0b86e]">
          <Info aria-hidden="true" className="w-3.5 h-3.5 text-[#e0b86e]" />
          <span>
            {mapMode === 'ECONOMIC' && 'Şehir Gelişim Puanı & Ekonomi'}
            {mapMode === 'ECONOMIC_EFFICIENCY' && 'Ekonomik Verimlilik Katmanı'}
            {mapMode === 'POPULATION_DENSITY' && 'Nüfus Yoğunluğu Katmanı'}
            {mapMode === 'RESOURCES' && 'Üretim Kaynakları & Değerleri'}
            {mapMode === 'WARS' && 'Dünyadaki Aktif Savaşlar'}
            {mapMode === 'RELIGION' && 'Din Haritası Lejantı'}
            {mapMode === 'CULTURE' && 'Kültür Haritası Lejantı'}
            {mapMode === 'ASSIMILATION' && 'Asimilasyon (Core) Lejantı'}
          </span>
        </div>
        <span aria-hidden="true" className="text-[#b8a990] hover:text-[#faf3e3] p-0.5">
          {legendOpen ? (
            <ChevronDown className="w-3.5 h-3.5" />
          ) : (
            <ChevronUp className="w-3.5 h-3.5" />
          )}
        </span>
      </button>

      {legendOpen && (
        <div
          id="map-mode-legend-content"
          className="p-2 flex flex-col gap-1 max-h-[min(285px,calc(100dvh-9rem))] sm:max-h-[min(350px,calc(100dvh-9rem))] overflow-y-auto no-scrollbar text-[11px]"
        >
          {mapMode === 'ECONOMIC' && (
            <div className="flex flex-col gap-1.5">
              <p className="text-[10px] text-[#e0b86e] leading-snug">
                Bina ve teknoloji yatırımı arttıkça şehrin <strong>Gelişim Puanı</strong> yükselir ve harita rengi koyu zümrüte döner:
              </p>
              {[
                { color: '#042F2E', title: '88+ Puan · İmparatorluk Metropolü', desc: 'Çok koyu zümrüt — en yüksek üretim ve vergi merkezi' },
                { color: '#064E3B', title: '70–87 Puan · Kalkınmış Sanayi Şehri', desc: 'Koyu zümrüt — gelişmiş sanayi ve liman yatırımı' },
                { color: '#047857', title: '54–69 Puan · Gelişen Ticaret Sancağı', desc: 'Derin yeşil — orta-üst ekonomik kapasite' },
                { color: '#10B981', title: '28–53 Puan · Orta Ölçekli Eyalet', desc: 'Canlı yeşil — yatırıma açık gelişmekte olan şehir' },
                { color: '#6EE7B7', title: '<28 Puan · Kırsal Taşra', desc: 'Açık nane — henüz bina yatırımı yapılmamış bölge' },
              ].map((tier) => (
                <div key={tier.title} className="flex items-center gap-2 p-1 rounded bg-[#1b1510]/80 border border-[#3a2f22]">
                  <span className="w-3.5 h-3.5 rounded-sm shrink-0 border border-white/20" style={{ backgroundColor: tier.color }} />
                  <div className="min-w-0">
                    <span className="font-bold text-[#faf3e3] block truncate">{tier.title}</span>
                    <span className="text-[9px] text-[#b8a990] block truncate">{tier.desc}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {mapMode === 'ECONOMIC_EFFICIENCY' && (
            <div className="flex flex-col gap-1">
              <p className="text-[10px] text-[#e0b86e] leading-snug mb-0.5">
                Vergi yatırımı, mali binalar, asimilasyon ve istikrar eyaletin <strong>ekonomik verimliliğini</strong> belirler:
              </p>
              {[...ECONOMIC_EFFICIENCY_LEGEND_TIERS].reverse().map((tier) => (
                <div key={tier.label} className="flex items-center gap-2 px-1.5 py-1 rounded bg-[#1b1510]/85 border border-[#3a2f22]">
                  <span className="w-3.5 h-3.5 rounded-sm shrink-0 border border-white/25" style={{ backgroundColor: tier.color }} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1 leading-tight">
                      <span className="font-bold text-[#faf3e3] truncate">{tier.label}</span>
                      <span className="text-[10px] font-mono-num text-[#e0b86e] font-bold shrink-0">{tier.rangeLabel}</span>
                    </div>
                    <span className="text-[9px] text-[#b8a990] block truncate leading-tight">{tier.description}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {mapMode === 'POPULATION_DENSITY' && (
            <div className="flex flex-col gap-1">
              <p className="text-[10px] text-[#e0b86e] leading-snug mb-0.5">
                Eyalet nüfusu ve kentsel yoğunluk birlikte ölçülür; yoğun havzalar koyu bordo-mürdüme döner:
              </p>
              {[...POPULATION_DENSITY_LEGEND_TIERS].reverse().map((tier) => (
                <div key={tier.label} className="flex items-center gap-2 px-1.5 py-1 rounded bg-[#1b1510]/85 border border-[#3a2f22]">
                  <span className="w-3.5 h-3.5 rounded-sm shrink-0 border border-white/25" style={{ backgroundColor: tier.color }} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1 leading-tight">
                      <span className="font-bold text-[#faf3e3] truncate">{tier.label}</span>
                      <span className="text-[10px] font-mono-num text-[#e0b86e] font-bold shrink-0">{tier.rangeLabel}</span>
                    </div>
                    <span className="text-[9px] text-[#b8a990] block truncate leading-tight">{tier.description}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {mapMode === 'RESOURCES' && (
            <div className="flex flex-col gap-1.5">
              <p className="text-[10px] text-[#e0b86e] leading-snug">
                Her kaynağın ham taban değeri vardır; ancak <strong>Sanayi, Liman ve Teknoloji yatırımı</strong> yapılan bir Pamuk/Odun şehri, yatırımsız Petrol/Altın şehrini geçer!
              </p>
              {Object.entries(RESOURCE_INFO).map(([resId, r]) => (
                <div
                  key={resId}
                  className="flex items-center justify-between gap-1.5 p-1 rounded bg-[#1b1510]/80 border border-[#3a2f22]"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="w-5 h-5 rounded flex items-center justify-center shrink-0 text-[#e0b86e] bg-[#14100c] border border-[#caa15a]/40">
                      <ResourceSvg resource={resId} className="w-3 h-3" />
                    </span>
                    <span className="font-bold text-[#faf3e3] truncate">{r.name}</span>
                  </div>
                  <span className="text-[10px] font-mono-num text-[#e0b86e] font-bold shrink-0">
                    Ham {r.baseValue}A
                  </span>
                </div>
              ))}
            </div>
          )}

          {mapMode === 'WARS' && (
            <div className="flex flex-col gap-1.5">
              <p className="text-[10px] text-[#e0b86e] leading-snug">
                Dünya genelinde aktif savaşta olan devletler haritada ve minimapte anlık olarak vurgulanır:
              </p>
              {[
                { color: '#DC2626', title: 'Savaşta Olduğumuz Düşman', desc: 'Ülkemizle aktif cephe savaşında olan rakip devletler' },
                { color: '#2563EB', title: 'Kendi Devletimiz (Savaşta)', desc: 'Aktif bir savaşa dâhil olan kendi topraklarımız' },
                { color: '#EA580C', title: 'Dünyada Savaşan Ülkeler', desc: 'Farklı cephelerde savaş yürüten yabancı devletler' },
                { color: '#334155', title: 'Barış Halindeki Ülkeler', desc: 'Şu an herhangi bir savaşta yer almayan devletler' },
              ].map((tier) => (
                <div key={tier.title} className="flex items-center gap-2 p-1 rounded bg-[#1b1510]/80 border border-[#3a2f22]">
                  <span className="w-3.5 h-3.5 rounded-sm shrink-0 border border-white/20" style={{ backgroundColor: tier.color }} />
                  <div className="min-w-0">
                    <span className="font-bold text-[#faf3e3] block truncate">{tier.title}</span>
                    <span className="text-[9px] text-[#b8a990] block truncate">{tier.desc}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {mapMode === 'RELIGION' &&
            Object.values(RELIGIONS).map((r) => (
              <div
                key={r.id}
                className="flex items-start gap-1.5 p-1 rounded bg-[#1b1510]/80 border border-[#3a2f22]"
              >
                <span
                  className="w-4 h-4 rounded-full shrink-0 mt-0.5 shadow-sm flex items-center justify-center text-[#faf3e3] border border-[#caa15a]/45"
                  style={{ backgroundColor: r.color }}
                >
                  <ReligionSvg religionId={r.id} className="w-2.5 h-2.5" />
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#faf3e3] truncate">{r.name}</span>
                    <span className="text-[9px] text-[#e0b86e] font-mono">
                      +{r.moralBonus}% M / +{r.stabilityBonus}% S
                    </span>
                  </div>
                  <p className="text-[10px] text-[#b8a990] line-clamp-1 leading-tight">
                    {r.description}
                  </p>
                </div>
              </div>
            ))}

          {mapMode === 'CULTURE' &&
            Object.values(CULTURES).map((c) => (
              <div
                key={c.id}
                className="flex items-start gap-1.5 p-1 rounded bg-[#1b1510]/80 border border-[#3a2f22]"
              >
                <span
                  className="w-3.5 h-3.5 rounded-sm shrink-0 mt-0.5 shadow-sm"
                  style={{ backgroundColor: c.color }}
                />
                <div className="flex-1 min-w-0">
                  <span className="font-bold text-[#faf3e3] block truncate">{c.name}</span>
                  <p className="text-[10px] text-[#b8a990] line-clamp-1 leading-tight">
                    {c.description}
                  </p>
                </div>
              </div>
            ))}

          {mapMode === 'ASSIMILATION' && (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2 p-1.5 rounded bg-emerald-950/40 border border-emerald-500/40">
                <span className="w-3.5 h-3.5 rounded-full bg-emerald-500 shrink-0 shadow" />
                <div>
                  <span className="font-bold text-emerald-300 block">Öz Vatan (%100 Core)</span>
                  <span className="text-[10px] text-[#d8cbb5]">
                    Milli vatan toprağı. Tam vergi ve ordu toplama.
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 p-1.5 rounded bg-[#241c13] border border-[#caa15a]/45">
                <span className="w-3.5 h-3.5 rounded-full bg-[#e0b86e] shrink-0 shadow animate-pulse" />
                <div>
                  <span className="font-bold text-[#e0b86e] block">Asimilasyon Sürecinde</span>
                  <span className="text-[10px] text-[#d8cbb5]">
                    Gün gün idari entegrasyon devam ediyor.
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 p-1.5 rounded bg-rose-950/40 border border-rose-500/40">
                <span className="w-3.5 h-3.5 rounded-full bg-rose-500 shrink-0 shadow" />
                <div>
                  <span className="font-bold text-rose-300 block">Yabancı / Entegre Değil</span>
                  <span className="text-[10px] text-[#d8cbb5]">
                    Yüksek isyan riski ve düşük vergi. Eyalet panelinden Asimile Et seçin.
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
