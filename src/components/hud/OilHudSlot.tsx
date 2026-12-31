import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import type { DiplomaticRelation, Nation, Territory } from '../../types/game';
import {
  buildOilHudBreakdown,
  formatCompactOilAmount,
  OIL_FULL_WARNING_TR,
} from '../../engine/oilEconomyAndTrade';
import { computeNationFactoryProduction } from '../../engine/militaryFactoryEconomy';
import { sound } from '../../utils/soundEngine';
import { CrispHudBadge } from '../common/CrispHudBadge';
import { AoH3SculptedSvgIcon } from '../common/AoH3SculptedSvgIcons';

/** AoH3-style 3D sculpted oil barrel & amber-obsidian droplet emblem matching Gold/Tech/Legacy/Army HUD icons. */
export const OilBarrelIcon: React.FC<{ className?: string; full?: boolean }> = ({
  className = 'w-6 h-6',
  full = false,
}) => (
  <span
    aria-hidden="true"
    className={`inline-flex items-center justify-center shrink-0 transition-transform ${
      full
        ? 'drop-shadow-[0_0_5px_rgba(245,180,55,0.65)] scale-[1.04]'
        : 'drop-shadow-[0_1.5px_2px_rgba(0,0,0,0.85)]'
    } ${className}`}
  >
    <AoH3SculptedSvgIcon id="oil" className="w-full h-full" />
  </span>
);

export interface OilHudSlotProps {
  playerNation: Nation;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  variant?: 'modern' | 'hoi4-compact';
  topBorderCellCls?: string;
  metricLabelCls?: string;
  metricValueCls?: string;
  metricActiveCls?: string;
  metricHoverCls?: string;
  intlLocale?: string;
}

export const OilHudSlot: React.FC<OilHudSlotProps> = ({
  playerNation,
  territories,
  relations,
  variant = 'modern',
  topBorderCellCls = '',
  metricLabelCls = '',
  metricValueCls = '',
  metricActiveCls = '',
  metricHoverCls = '',
  intlLocale = 'tr-TR',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const ownedProvs = useMemo(
    () =>
      Object.values(territories).filter(
        (t) => t && t.ownerId === playerNation.id && !t.rebelHeld && !t.isOccupied
      ),
    [territories, playerNation.id]
  );

  const monthlyProduction = useMemo(() => {
    const factory = computeNationFactoryProduction(playerNation.id, ownedProvs);
    let oilProvs = 0;
    for (let i = 0; i < ownedProvs.length; i++) {
      const rt = ownedProvs[i].resource;
      if (rt === 'PETROL' || rt === 'DOGALGAZ') oilProvs++;
    }
    let tradePartners = 0;
    for (const rel of Object.values(relations)) {
      if (
        rel?.hasTradeAgreement &&
        (rel.nationA === playerNation.id || rel.nationB === playerNation.id)
      ) {
        tradePartners++;
      }
    }
    return Math.max(1, Math.round(factory.oilMonthly + 2 + oilProvs * 4 + Math.min(10, tradePartners)));
  }, [ownedProvs, relations, playerNation.id]);

  const oil = useMemo(() => {
    const raw = buildOilHudBreakdown({
      nation: playerNation,
      territories: ownedProvs,
      relations,
      monthlyProduction,
    });
    if (typeof playerNation.oilStockpile !== 'number' || !Number.isFinite(playerNation.oilStockpile)) {
      const seeded = Math.round(raw.maxOilCapacity * 0.6);
      return buildOilHudBreakdown({
        nation: { ...playerNation, oilStockpile: seeded },
        territories: ownedProvs,
        relations,
        monthlyProduction,
      });
    }
    return raw;
  }, [playerNation, ownedProvs, relations, monthlyProduction]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const netLabel = `${oil.monthlyNet >= 0 ? '+' : ''}${oil.monthlyNet}/ay`;
  const compactCurrent = formatCompactOilAmount(oil.currentOil);
  const compactMax = formatCompactOilAmount(oil.maxOilCapacity);
  const subColorCls = oil.isFull
    ? 'text-amber-300'
    : oil.monthlyNet > 0
    ? 'text-emerald-400'
    : oil.monthlyNet < 0
    ? 'text-rose-400'
    : 'text-[#c9bca3]';

  const techPctLabel = Math.round(oil.techBonusPct * 100);
  const legacyPctLabel = Math.round(oil.legacyBonusPct * 100);

  return (
    <>
      {variant === 'hoi4-compact' ? (
        <button
          ref={triggerRef}
          type="button"
          data-testid="hoi4-hud-oil-btn"
          aria-expanded={isOpen}
          aria-label={`Petrol ${oil.currentOil} / ${oil.maxOilCapacity}, aylık net ${netLabel}${oil.isFull ? ', Depo Dolu' : ''}`}
          title={`Petrol: ${oil.currentOil}/${oil.maxOilCapacity} (${netLabel})${oil.isFull ? ' — Depo Dolu' : ''}`}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            sound.playClick();
            setIsOpen((prev) => !prev);
          }}
          className={`inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
            oil.isFull
              ? 'text-amber-300 hover:text-amber-200'
              : 'text-sky-300 hover:text-sky-200'
          }`}
        >
          <OilBarrelIcon className="w-3.5 h-3.5 shrink-0" full={oil.isFull} />
          <span data-testid="hoi4-hud-oil-value" className="font-bold tabular-nums">
            {compactCurrent}/{compactMax}
          </span>
          <span
            data-testid="hoi4-hud-oil-net"
            className={`hidden md:inline text-[10px] tabular-nums ${subColorCls}`}
          >
            ({oil.isFull ? 'Dolu' : netLabel})
          </span>
        </button>
      ) : (
        <button
          ref={triggerRef}
          type="button"
          data-testid="hud-oil-btn"
          aria-expanded={isOpen}
          aria-label={`Petrol ${oil.currentOil} / ${oil.maxOilCapacity}, aylık net ${netLabel}${oil.isFull ? ', Depo Dolu' : ''}`}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            sound.playClick();
            setIsOpen((prev) => !prev);
          }}
          className={`modern-hud-metric relative group min-h-[44px] sm:min-h-0 px-2 py-1 sm:px-2.5 sm:py-1.5 flex items-center gap-1.5 text-left border-t transition-colors cursor-pointer ${topBorderCellCls} ${
            isOpen
              ? metricActiveCls
              : oil.isFull
              ? 'bg-amber-950/35 ring-1 ring-inset ring-amber-400/55 hover:bg-amber-900/45'
              : metricHoverCls
          }`}
        >
          <CrispHudBadge
            id="oil"
            size="hud"
            active={isOpen || oil.isFull}
            className="crisp-hud-badge"
          />
          <span className="min-w-0 flex flex-col leading-[1.15]">
            <span
              className={`modern-hud-metric-lbl text-[8.5px] font-semibold tracking-[0.04em] ${
                oil.isFull ? 'text-amber-200' : metricLabelCls
              }`}
            >
              Petrol
            </span>
            <span
              data-testid="hud-oil-value"
              className={`modern-hud-metric-val font-mono-num tabular-nums text-[11px] sm:text-[12px] font-extrabold mt-0.5 whitespace-nowrap ${
                oil.isFull ? 'text-amber-200' : metricValueCls
              }`}
            >
              {compactCurrent}/{compactMax}
            </span>
            <span
              data-testid="hud-oil-net"
              className={`modern-hud-metric-sub font-mono-num tabular-nums text-[9px] sm:text-[9.5px] leading-[1.2] pb-[1px] font-bold mt-0.5 truncate ${subColorCls}`}
            >
              {oil.isFull ? `Dolu · ${netLabel}` : netLabel}
            </span>
          </span>
        </button>
      )}

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-testid="hud-oil-popover-backdrop"
            className="fixed inset-0 z-[120] flex items-start justify-center pt-[max(3.1rem,env(safe-area-inset-top,0px))] px-3 pb-[max(0.5rem,env(safe-area-inset-bottom,0px))] bg-black/45"
            onClick={() => setIsOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="false"
              aria-label="Petrol Deposu ve Kapasite Özeti"
              data-testid="hud-oil-popover"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[460px] max-h-[calc(100dvh-3.75rem)] overflow-y-auto rounded-xl border border-[#caa15a]/55 bg-[#15110d]/98 shadow-[0_18px_40px_rgba(0,0,0,0.8)] p-2.5 sm:p-3 text-[#f3ead7] space-y-2"
            >
              <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#caa15a]/25">
                <div className="flex items-center gap-2 min-w-0">
                  <OilBarrelIcon className="w-5 h-5 sm:w-6 sm:h-6" full={oil.isFull} />
                  <div className="leading-tight">
                    <div className="font-display text-sm font-bold text-[#f6ecd7]">Petrol Rezervi</div>
                    <div className="text-[10px] text-[#b9a88a]">
                      Doluluk: %{Math.round(oil.fillRatio * 100)}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Petrol özetini kapat"
                  onClick={() => setIsOpen(false)}
                  className="w-8 h-8 rounded-lg border border-[#caa15a]/30 bg-[#211a11] hover:bg-[#2f2518] flex items-center justify-center text-[#d6c5a5] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {oil.isFull && (
                <div
                  data-testid="hud-oil-full-warning"
                  className="rounded-lg border border-amber-400/60 bg-amber-950/60 px-2.5 py-1 text-[11px] font-bold text-amber-200"
                >
                  {OIL_FULL_WARNING_TR}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="rounded-lg bg-[#1d1711] border border-[#3a2f22] px-2.5 py-1.5">
                  <div className="text-[9.5px] text-[#b5a48a]">Mevcut Petrol</div>
                  <div className="font-mono-num font-extrabold text-sm text-[#faf2e0]">
                    {oil.currentOil.toLocaleString(intlLocale)}
                  </div>
                </div>
                <div className="rounded-lg bg-[#1d1711] border border-[#3a2f22] px-2.5 py-1.5">
                  <div className="text-[9.5px] text-[#b5a48a]">Kalan Depo Alanı</div>
                  <div className={`font-mono-num font-extrabold text-sm ${oil.isFull ? 'text-amber-300' : 'text-emerald-300'}`}>
                    {oil.remainingSpace.toLocaleString(intlLocale)}
                  </div>
                </div>
              </div>

              <div className="w-full h-1.5 sm:h-2 rounded-full bg-[#0a0806] border border-[#3a3126] overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    oil.isFull ? 'bg-amber-400' : oil.fillRatio >= 0.8 ? 'bg-amber-500' : 'bg-emerald-500'
                  }`}
                  style={{ width: `${Math.round(oil.fillRatio * 100)}%` }}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="rounded-lg bg-[#120e0a] border border-[#2f261b] p-2 space-y-1 text-[10.5px]">
                  <div className="font-bold text-[#e0b86e] flex justify-between">
                    <span>Maksimum Kapasite</span>
                    <span className="font-mono-num">{oil.maxOilCapacity.toLocaleString(intlLocale)}</span>
                  </div>
                  <div className="flex justify-between text-[#cfc3ae]">
                    <span>Temel Kapasite</span>
                    <span className="font-mono-num">+{oil.baseCapacity}</span>
                  </div>
                  <div className="flex justify-between text-[#cfc3ae]">
                    <span>Petrol Eyaletleri ({oil.oilProvinceCount})</span>
                    <span className="font-mono-num">+{oil.provinceBonus}</span>
                  </div>
                  <div className="flex justify-between text-[#cfc3ae]">
                    <span>Rafineri (Sv.{oil.refineryLevels})</span>
                    <span className="font-mono-num">+{oil.refineryBonus}</span>
                  </div>
                  <div className="flex justify-between text-[#cfc3ae]">
                    <span>Teknoloji (Sv.{oil.techTier}/5)</span>
                    <span className="font-mono-num">+{oil.techFlatBonus} / +%{techPctLabel}</span>
                  </div>
                  <div className="flex justify-between text-[#cfc3ae]">
                    <span>Miras (Sv.{oil.legacyTier}/5)</span>
                    <span className="font-mono-num">+{oil.legacyFlatBonus} / +%{legacyPctLabel}</span>
                  </div>
                </div>

                <div className="rounded-lg bg-[#120e0a] border border-[#2f261b] p-2 space-y-1 text-[10.5px]">
                  <div className="font-bold text-[#e0b86e] flex justify-between">
                    <span>Aylık Net Üretim</span>
                    <span className={`font-mono-num ${subColorCls}`}>{netLabel}</span>
                  </div>
                  <div className="flex justify-between text-[#cfc3ae]">
                    <span>Eyalet &amp; Rafineri</span>
                    <span className="font-mono-num text-emerald-300">+{oil.monthlyProduction}/ay</span>
                  </div>
                  <div className="flex justify-between text-[#cfc3ae]">
                    <span>Ticaret İthalatı</span>
                    <span className="font-mono-num text-sky-300">+{oil.monthlyTradeImports}/ay</span>
                  </div>
                  <div className="flex justify-between text-[#cfc3ae]">
                    <span>Ticaret İhracatı</span>
                    <span className="font-mono-num text-rose-300">-{oil.monthlyTradeExports}/ay</span>
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
