import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { GameModeId } from '../../types/game';
import type {
  NationConstructionCapacity,
  NationEnergyProfile,
} from '../../engine/energyAndConstructionEngine';
import type { StrategicStockpileProfile } from '../../engine/strategicEquipmentEconomy';
import { AoH3GlyphSvg } from '../illustrations/AoH3Illustrations';

export type TelemetryDetailKey =
  | 'site'
  | 'weapons'
  | 'tankParts'
  | 'navalParts'
  | 'oil';

const LONG_PRESS_MS = 320;
const CANCEL_MOVE_PX = 10;

interface TelemetryDetailContent {
  key: TelemetryDetailKey;
  title: string;
  accentClass: string;
  badgeText: string;
  description: string;
  stats: Array<{ label: string; value: string }>;
  hint: string;
}

function buildDetailContent(
  key: TelemetryDetailKey,
  cap: NationConstructionCapacity,
  stockpiles?: StrategicStockpileProfile
): TelemetryDetailContent | null {
  if (key === 'site') {
    return {
      key: 'site',
      title: 'Şantiye Kapasitesi',
      accentClass: 'text-[#f3d285]',
      badgeText: `${cap.activeCount}/${cap.maxConcurrent} Aktif`,
      description:
        'Ülke genelinde aynı anda sürebilen toplam inşaat sayısıdır. Eyalet sayısı arttıkça ve Şantiye Teşkilatı ile ekonomi/idare teknolojileri geliştikçe yeni şantiye yuvaları açılır.',
      stats: [
        { label: 'Aktif İnşaat', value: `${cap.activeCount}` },
        { label: 'Boş Şantiye', value: `${cap.remainingSlots}` },
        { label: 'Azami Kapasite', value: `${cap.maxConcurrent}` },
      ],
      hint: 'Tüm şantiyeler dolduğunda yeni inşaat için mevcut işlerin bitmesini bekleyin.',
    };
  }
  if (!stockpiles) return null;

  if (key === 'weapons') {
    return {
      key: 'weapons',
      title: 'Silah Teçhizatı',
      accentClass: 'text-[#f3d285]',
      badgeText: `+${stockpiles.monthlyWeaponsProduction}/ay`,
      description:
        'Piyade (Asker) birliklerinin eğitiminde ve donatılmasında kullanılan temel askerî teçhizattır. Silah Fabrikası kurup yükselterek aylık üretimi kalıcı olarak artırabilirsiniz.',
      stats: [
        {
          label: 'Mevcut Stok',
          value: `${Math.floor(stockpiles.weapons).toLocaleString('tr-TR')} / ${stockpiles.maxWeaponsCap.toLocaleString('tr-TR')}`,
        },
        { label: 'Aylık Üretim', value: `+${stockpiles.monthlyWeaponsProduction}/ay` },
        { label: 'Silah Fabrikası', value: `${stockpiles.factoryCounts.weaponsFactory} adet` },
        { label: 'Fabrika Katkısı', value: `+${stockpiles.weaponsFactoryMonthly}/ay` },
      ],
      hint: 'Sv.1: +10/ay · Sv.2: +20/ay · Sv.3: +35/ay · Sv.4: +50/ay · Sv.5: +70/ay.',
    };
  }

  if (key === 'tankParts') {
    return {
      key: 'tankParts',
      title: 'Tank Parçası',
      accentClass: 'text-amber-300',
      badgeText: `+${stockpiles.monthlyTankPartsProduction}/ay`,
      description:
        'Zırhlı (Tank) birliklerin üretiminde Petrol, İnsan Gücü ve Altın ile birlikte tüketilir. Tank Fabrikası ve çelik/bakır kaynaklı eyaletler üretimi hızlandırır.',
      stats: [
        {
          label: 'Mevcut Stok',
          value: `${Math.floor(stockpiles.tankParts).toLocaleString('tr-TR')} / ${stockpiles.maxTankPartsCap.toLocaleString('tr-TR')}`,
        },
        { label: 'Aylık Üretim', value: `+${stockpiles.monthlyTankPartsProduction}/ay` },
        { label: 'Tank Fabrikası', value: `${stockpiles.factoryCounts.tankFactory} adet` },
        { label: 'Çelik/Bakır Eyaleti', value: `${Math.round(stockpiles.steelProvinceCount)} adet` },
      ],
      hint: 'Tank Fabrikası seviyesini yükselterek ağır birlik üretimini kesintisiz tutun.',
    };
  }

  if (key === 'navalParts') {
    return {
      key: 'navalParts',
      title: 'Deniz Parçası',
      accentClass: 'text-sky-300',
      badgeText: `+${stockpiles.monthlyNavalPartsProduction}/ay`,
      description:
        'Donanma (Deniz) gemilerinin inşasında Petrol, İnsan Gücü ve Altın ile birlikte kullanılır. Sadece kıyı eyaletlerine kurulabilen Tersane ana üretim kaynağıdır.',
      stats: [
        {
          label: 'Mevcut Stok',
          value: `${Math.floor(stockpiles.navalParts).toLocaleString('tr-TR')} / ${stockpiles.maxNavalPartsCap.toLocaleString('tr-TR')}`,
        },
        { label: 'Aylık Üretim', value: `+${stockpiles.monthlyNavalPartsProduction}/ay` },
        { label: 'Tersane', value: `${stockpiles.factoryCounts.shipyard} adet` },
        { label: 'Kıyı / Kereste', value: `${stockpiles.coastalProvinceCount} / ${Math.round(stockpiles.timberProvinceCount)}` },
      ],
      hint: 'Tersane yalnızca denize kıyısı olan eyaletlere inşa edilebilir.',
    };
  }

  return {
    key: 'oil',
    title: 'Petrol',
    accentClass: 'text-emerald-300',
    badgeText: `+${stockpiles.monthlyOilProduction}/ay`,
    description:
      'Tank ve Deniz birliklerinin üretiminde kullanılan stratejik yakıttır. Petrol Rafinerisi inşa ederek, petrol/doğalgaz eyaletlerini kontrol ederek ve ticaret anlaşmaları yaparak artırabilirsiniz.',
    stats: [
      {
        label: 'Mevcut Stok',
        value: `${Math.floor(stockpiles.oil).toLocaleString('tr-TR')} / ${stockpiles.maxOilCap.toLocaleString('tr-TR')}`,
      },
      { label: 'Aylık Üretim', value: `+${stockpiles.monthlyOilProduction}/ay` },
      { label: 'Petrol Rafinerisi', value: `${stockpiles.factoryCounts.oilRefinery} adet` },
      { label: 'Petrol/Gaz Eyaleti', value: `${Math.round(stockpiles.oilProvinceCount)} adet` },
    ],
    hint: `Aktif ticaret ortağı sayısı: ${stockpiles.tradePartnerCount} (yakıt arzına ek katkı sağlar).`,
  };
}

export const ConstructionTelemetryStrip: React.FC<{
  cap: NationConstructionCapacity;
  energy?: NationEnergyProfile;
  stockpiles?: StrategicStockpileProfile;
  gameMode: GameModeId;
}> = ({ cap, stockpiles }) => {
  const [activeDetail, setActiveDetail] = useState<TelemetryDetailKey | null>(null);
  const [pressingKey, setPressingKey] = useState<TelemetryDetailKey | null>(null);
  const timerRef = useRef<number | null>(null);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    startPosRef.current = null;
    setPressingKey(null);
  }, []);

  useEffect(() => clearTimer, [clearTimer]);

  // Dismiss detail card when user taps outside the telemetry strip
  useEffect(() => {
    if (!activeDetail) return;
    const handleOutside = (e: PointerEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setActiveDetail(null);
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, [activeDetail]);

  const startLongPress = (key: TelemetryDetailKey, e: React.PointerEvent) => {
    e.stopPropagation();
    clearTimer();
    startPosRef.current = { x: e.clientX, y: e.clientY };
    setPressingKey(key);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      startPosRef.current = null;
      setPressingKey(null);
      setActiveDetail(key);
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(14);
        } catch {
          // Ignore unsupported vibrate errors on iOS Safari
        }
      }
    }, LONG_PRESS_MS);
  };

  const handleMove = (e: React.PointerEvent) => {
    if (!startPosRef.current) return;
    const dx = Math.abs(e.clientX - startPosRef.current.x);
    const dy = Math.abs(e.clientY - startPosRef.current.y);
    if (dx > CANCEL_MOVE_PX || dy > CANCEL_MOVE_PX) {
      clearTimer();
    }
  };

  const usagePct = Math.min(
    100,
    Math.round((cap.activeCount / Math.max(1, cap.maxConcurrent)) * 100)
  );
  const detail = activeDetail ? buildDetailContent(activeDetail, cap, stockpiles) : null;

  const resourceItems: Array<{
    key: Exclude<TelemetryDetailKey, 'site'>;
    label: string;
    value: number;
    monthly: number;
  }> = stockpiles
    ? [
        {
          key: 'weapons',
          label: 'Silah',
          value: Math.floor(stockpiles.weapons),
          monthly: stockpiles.monthlyWeaponsProduction,
        },
        {
          key: 'tankParts',
          label: 'Tank P.',
          value: Math.floor(stockpiles.tankParts),
          monthly: stockpiles.monthlyTankPartsProduction,
        },
        {
          key: 'navalParts',
          label: 'Deniz P.',
          value: Math.floor(stockpiles.navalParts),
          monthly: stockpiles.monthlyNavalPartsProduction,
        },
        {
          key: 'oil',
          label: 'Petrol',
          value: Math.floor(stockpiles.oil),
          monthly: stockpiles.monthlyOilProduction,
        },
      ]
    : [];

  return (
    <div ref={wrapperRef} className="relative flex flex-col gap-1">
      <div
        data-testid="construction-energy-and-sites-strip"
        className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-2 gap-y-1 px-2 py-1 rounded-lg bg-[#120e0a] border border-[#caa15a]/30 text-[9.5px] sm:text-[10px] font-mono-num tabular-nums select-none"
      >
        <button
          type="button"
          data-testid="telemetry-item-site"
          aria-expanded={activeDetail === 'site'}
          aria-label="Şantiye kapasitesi. Detaylı açıklama için basılı tutun."
          onPointerDown={(e) => startLongPress('site', e)}
          onPointerMove={handleMove}
          onPointerUp={clearTimer}
          onPointerCancel={clearTimer}
          onPointerLeave={clearTimer}
          onContextMenu={(e) => {
            e.preventDefault();
            clearTimer();
            setActiveDetail('site');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setActiveDetail((prev) => (prev === 'site' ? null : 'site'));
            }
          }}
          className={`shrink-0 inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 transition-colors cursor-pointer touch-manipulation ${
            activeDetail === 'site'
              ? 'bg-[#caa15a]/20 ring-1 ring-[#e0b86e]/60'
              : pressingKey === 'site'
              ? 'bg-[#caa15a]/15'
              : 'hover:bg-white/5'
          }`}
        >
          <span
            className={`inline-flex items-center gap-1 font-bold whitespace-nowrap ${
              cap.remainingSlots === 0 ? 'text-amber-300' : 'text-[#faf3e3]'
            }`}
          >
            <AoH3GlyphSvg name="hammer" className="w-3 h-3 text-[#e0b86e] shrink-0" />
            <span>
              Şantiye {cap.activeCount}/{cap.maxConcurrent}
            </span>
          </span>
          <span className="hidden md:inline-block w-14 h-1.5 rounded-full bg-[#241b12] overflow-hidden shrink-0">
            <span
              className={`block h-full transition-all duration-200 ${
                cap.remainingSlots === 0
                  ? 'bg-amber-400'
                  : usagePct >= 75
                  ? 'bg-[#e0b86e]'
                  : 'bg-emerald-400/85'
              }`}
              style={{ width: `${Math.max(usagePct, cap.activeCount > 0 ? 6 : 0)}%` }}
            />
          </span>
          <span className="text-[9px] font-semibold text-[#b8a990] whitespace-nowrap sm:hidden">
            ({cap.remainingSlots > 0 ? `${cap.remainingSlots} boş` : 'Dolu'})
          </span>
        </button>

        {resourceItems.length > 0 && (
          <div
            data-testid="construction-monthly-stockpiles-strip"
            className="grid grid-cols-4 sm:flex sm:items-center gap-x-1 gap-y-0.5 flex-1 min-w-0 justify-end text-[9px] sm:text-[9.5px] leading-tight text-[#e6d5b8]"
          >
            {resourceItems.map((res) => {
              const isActive = activeDetail === res.key;
              const isPressing = pressingKey === res.key;
              const rateText = res.monthly > 0 ? `+${res.monthly}/ay` : `${res.monthly}/ay`;
              return (
                <button
                  key={res.key}
                  type="button"
                  data-testid={`telemetry-item-${res.key}`}
                  aria-expanded={isActive}
                  aria-label={`${res.label}: ${res.value} (${rateText}). Detaylı açıklama için basılı tutun.`}
                  onPointerDown={(e) => startLongPress(res.key, e)}
                  onPointerMove={handleMove}
                  onPointerUp={clearTimer}
                  onPointerCancel={clearTimer}
                  onPointerLeave={clearTimer}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    clearTimer();
                    setActiveDetail(res.key);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActiveDetail((prev) => (prev === res.key ? null : res.key));
                    }
                  }}
                  className={`flex flex-col sm:flex-row sm:items-center sm:gap-1 min-w-0 rounded px-1 py-0.5 text-left transition-colors cursor-pointer touch-manipulation ${
                    isActive
                      ? 'bg-[#caa15a]/20 ring-1 ring-[#e0b86e]/65'
                      : isPressing
                      ? 'bg-[#caa15a]/15'
                      : 'hover:bg-white/5'
                  }`}
                >
                  <span className="text-[#a99b84] truncate text-[8.5px] sm:text-[9.5px]">{res.label}</span>
                  <span className="font-bold text-[#faf3e3] whitespace-nowrap">
                    {res.value.toLocaleString('tr-TR')}{' '}
                    <span className={`font-semibold ${res.monthly > 0 ? 'text-emerald-300' : 'text-[#b5a48a]'}`}>
                      ({rateText})
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {detail && (
        <div
          role="region"
          aria-label={detail.title}
          data-testid="construction-telemetry-detail-card"
          className="absolute left-0 right-0 top-full mt-1 z-[60] max-h-[205px] overflow-y-auto overscroll-contain rounded-xl border border-[#e0b86e]/85 bg-[#15100b] px-2.5 py-2 shadow-[0_14px_34px_rgba(0,0,0,0.92)] space-y-1 text-[10px] text-[#e6dcc9]"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className={`font-display text-[11px] font-bold truncate ${detail.accentClass}`}>
                {detail.title}
              </span>
              <span className="text-[9.5px] font-mono-num font-bold text-[#faf3e3] bg-black/70 border border-[#caa15a]/45 px-1.5 py-0.5 rounded shrink-0">
                {detail.badgeText}
              </span>
            </div>
            <button
              type="button"
              aria-label="Açıklamayı kapat"
              data-testid="construction-telemetry-detail-close"
              onClick={() => setActiveDetail(null)}
              className="w-6 h-6 rounded-lg flex items-center justify-center text-[#b8a990] hover:text-white hover:bg-white/10 shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="leading-snug text-[#ded3bf] text-[9.5px]">{detail.description}</p>
          <div className="grid grid-cols-2 gap-1 font-mono-num tabular-nums">
            {detail.stats.map((s) => (
              <div
                key={s.label}
                className="rounded-md bg-[#0e0b08] border border-[#caa15a]/25 px-1.5 py-0.5"
              >
                <div className="text-[8.5px] font-sans text-[#a99b84] truncate">{s.label}</div>
                <div className="text-[10px] font-bold text-[#faf3e3] truncate">{s.value}</div>
              </div>
            ))}
          </div>
          <p className="text-[9px] text-[#cbbca3] leading-snug">{detail.hint}</p>
        </div>
      )}
    </div>
  );
};
