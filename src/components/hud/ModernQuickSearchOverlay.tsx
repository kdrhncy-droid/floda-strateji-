import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Coins,
  Globe,
  MapPin,
  Search,
  Swords,
  Trophy,
  X,
} from 'lucide-react';
import type { Nation, Territory } from '../../types/game';
import {
  calculateProvinceDevelopment,
  type NationEconomyBreakdown,
} from '../../engine/simulationEngine';
import {
  buildNationBudgetLedger,
  getUnifiedActiveTroops,
} from '../../engine/core/menuStatsLedger';
import { searchCommandEntities } from '../../data/modernModFeatures';
import { cleanNationName, cleanProvinceName, formatTroopsShort } from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';

interface ModernQuickSearchOverlayProps {
  open: boolean;
  onClose: () => void;
  playerNation: Nation;
  playerEconomy: NationEconomyBreakdown;
  playerWorldRank: number;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  onFocusProvince: (territoryId: string, coords?: [number, number]) => void;
  onInspectNation: (nationId: string) => void;
}

export const ModernQuickSearchOverlay: React.FC<ModernQuickSearchOverlayProps> = ({
  open,
  onClose,
  playerNation,
  playerEconomy,
  playerWorldRank,
  territories,
  nations,
  onFocusProvince,
  onInspectNation,
}) => {
  const [mode, setMode] = useState<'SEARCH' | 'STATS'>('SEARCH');
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    const timer = window.setTimeout(() => {
      if (mode === 'SEARCH') inputRef.current?.focus();
    }, 50);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, mode, onClose]);

  const results = useMemo(
    () =>
      open
        ? searchCommandEntities({
            query,
            territories,
            nations,
            playerNationId: playerNation.id,
            limit: 12,
          })
        : [],
    [open, query, territories, nations, playerNation.id]
  );

  const empireAnalytics = useMemo(() => {
    if (!open) return null;
    const owned = Object.values(territories).filter(
      (t) => t && t.ownerId === playerNation.id
    );
    const topCities = owned
      .map((city) => ({
        city,
        effectiveGdp: calculateProvinceDevelopment(city, playerNation).effectiveDailyGdp,
      }))
      .sort((a, b) => b.effectiveGdp - a.effectiveGdp)
      .slice(0, 5);
    const biggestGarrison = [...owned].sort((a, b) => (b.garrison || 0) - (a.garrison || 0))[0] ?? null;
    const richestCity = topCities[0]?.city ?? null;
    const budgetLedger = buildNationBudgetLedger(playerEconomy, playerNation);

    return {
      ownedCount: owned.length,
      topCities,
      biggestGarrison,
      richestCity,
      activeTroops: getUnifiedActiveTroops(playerEconomy),
      totalIncome: Math.round(budgetLedger.grossDailyIncome),
      totalExpense: Math.round(
        budgetLedger.totalOperatingExpense + budgetLedger.dailyLoanInstallment
      ),
    };
  }, [open, territories, playerNation, playerEconomy]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[85] bg-black/70 flex items-start justify-center p-3 pt-14 sm:pt-20"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          sound.playClick();
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Modern Komuta Arama ve Sefer Karnesi"
        data-testid="modern-quick-search-modal"
        className="w-full max-w-xl rounded-xl border border-white/15 bg-[#121317] shadow-[0_24px_64px_rgba(0,0,0,0.82)] overflow-hidden text-[#f3f4f6]"
      >
        {/* Top Mode Bar */}
        <div className="flex items-center justify-between gap-2 px-3 py-2.5 border-b border-white/10 bg-[#17191e]">
          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#0d0e11] border border-white/10">
            <button
              type="button"
              data-testid="modern-cmd-tab-search"
              onClick={() => {
                sound.playClick();
                setMode('SEARCH');
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                mode === 'SEARCH' ? 'bg-[#f0eadc] text-[#0c0d0f]' : 'text-[#a4a9b4] hover:text-white'
              }`}
            >
              <Search className="w-3.5 h-3.5" />
              <span>Hızlı Arama</span>
            </button>
            <button
              type="button"
              data-testid="modern-cmd-tab-stats"
              onClick={() => {
                sound.playClick();
                setMode('STATS');
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                mode === 'STATS' ? 'bg-[#f0eadc] text-[#0c0d0f]' : 'text-[#a4a9b4] hover:text-white'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Sefer Karnesi</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onClose();
            }}
            aria-label="Kapat"
            className="w-8 h-8 rounded-lg bg-[#1d2027] hover:bg-[#272b34] border border-white/10 text-[#c9cdd6] hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {mode === 'SEARCH' ? (
          <div className="p-3 space-y-3">
            {/* Search Input */}
            <div className="relative">
              <Search className="w-4 h-4 text-[#8e94a0] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                data-testid="modern-quick-search-input"
                placeholder="Şehir veya ülke ara... (ör. İstanbul, Venedik, Fransa)"
                className="w-full h-10 pl-9 pr-3 rounded-lg bg-[#0d0e11] border border-white/14 focus:border-[var(--floda-mod-accent,#d8b97a)] text-sm text-[#f5f6f8] placeholder:text-[#7c828f] outline-none"
              />
            </div>

            {/* Instant Tactical Shortcuts */}
            {empireAnalytics && (
              <div className="grid grid-cols-2 gap-2">
                {empireAnalytics.richestCity && (
                  <button
                    type="button"
                    onClick={() => {
                      sound.playClick();
                      onFocusProvince(
                        empireAnalytics.richestCity!.id,
                        empireAnalytics.richestCity!.centroid
                      );
                      onClose();
                    }}
                    className="rounded-lg border border-white/10 bg-[#17191e] hover:bg-[#20232b] px-3 py-2 text-left flex items-center justify-between gap-2 cursor-pointer transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-[10px] text-[#989da8]">En Zengin Şehrim</div>
                      <div className="text-xs font-bold text-[#f5f6f8] truncate">
                        {cleanProvinceName(empireAnalytics.richestCity.name)}
                      </div>
                    </div>
                    <Coins className="w-4 h-4 text-[var(--floda-mod-accent,#d8b97a)] shrink-0" />
                  </button>
                )}
                {empireAnalytics.biggestGarrison && (
                  <button
                    type="button"
                    onClick={() => {
                      sound.playClick();
                      onFocusProvince(
                        empireAnalytics.biggestGarrison!.id,
                        empireAnalytics.biggestGarrison!.centroid
                      );
                      onClose();
                    }}
                    className="rounded-lg border border-white/10 bg-[#17191e] hover:bg-[#20232b] px-3 py-2 text-left flex items-center justify-between gap-2 cursor-pointer transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-[10px] text-[#989da8]">En Büyük Garnizon</div>
                      <div className="text-xs font-bold text-[#f5f6f8] truncate">
                        {cleanProvinceName(empireAnalytics.biggestGarrison.name)} (
                        {formatTroopsShort(empireAnalytics.biggestGarrison.garrison)})
                      </div>
                    </div>
                    <Swords className="w-4 h-4 text-rose-300 shrink-0" />
                  </button>
                )}
              </div>
            )}

            {/* Results List */}
            <div className="max-h-[46dvh] overflow-y-auto divide-y divide-white/8 rounded-lg border border-white/10 bg-[#0f1014]">
              {results.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-[#8e94a0]">
                  Eşleşen şehir veya devlet bulunamadı.
                </div>
              ) : (
                results.map((item) => (
                  <button
                    key={`${item.kind}-${item.id}`}
                    type="button"
                    onClick={() => {
                      sound.playClick();
                      if (item.kind === 'PROVINCE') {
                        onFocusProvince(item.id, item.coords);
                      } else {
                        onInspectNation(item.id);
                      }
                      onClose();
                    }}
                    className="w-full px-3 py-2.5 hover:bg-white/[0.06] flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0 border border-white/25"
                        style={{ backgroundColor: item.ownerColor || '#64748b' }}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#f5f6f8] truncate">
                          {item.title}
                        </div>
                        <div className="text-[10.5px] text-[#989da8] truncate">
                          {item.subtitle}
                        </div>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#c9cdd6] shrink-0">
                      {item.kind === 'PROVINCE' ? (
                        <>
                          <MapPin className="w-3 h-3 text-[var(--floda-mod-accent,#d8b97a)]" />
                          <span>Haritada Git</span>
                        </>
                      ) : (
                        <>
                          <Globe className="w-3 h-3 text-sky-300" />
                          <span>İncele</span>
                        </>
                      )}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        ) : (
          /* SEFER KARNESİ (CAMPAIGN DOSSIER) */
          <div className="p-4 space-y-4 max-h-[65dvh] overflow-y-auto" data-testid="modern-campaign-stats-view">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold text-[#f5f6f8]">
                  {cleanNationName(playerNation.name)}
                </h3>
                <p className="text-xs text-[#989da8]">
                  Canlı İmparatorluk Karnesi · {playerEconomy.territoryCount} Eyalet
                </p>
              </div>
              <div className="px-3 py-1.5 rounded-lg bg-[#1a1c22] border border-[var(--floda-mod-accent,#d8b97a)]/40 font-mono-num text-sm font-extrabold text-[var(--floda-mod-accent,#d8b97a)] inline-flex items-center gap-1.5">
                <Trophy className="w-4 h-4" />#{playerWorldRank}
              </div>
            </div>

            {empireAnalytics && (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="rounded-lg border border-white/10 bg-[#17191e] p-2.5">
                    <div className="text-[10px] text-[#989da8]">Günlük Gelir</div>
                    <div className="font-mono-num text-sm font-extrabold text-emerald-400 mt-0.5">
                      +{empireAnalytics.totalIncome.toLocaleString('tr-TR')} A
                    </div>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-[#17191e] p-2.5">
                    <div className="text-[10px] text-[#989da8]">Günlük Gider</div>
                    <div className="font-mono-num text-sm font-extrabold text-rose-400 mt-0.5">
                      -{empireAnalytics.totalExpense.toLocaleString('tr-TR')} A
                    </div>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-[#17191e] p-2.5">
                    <div className="text-[10px] text-[#989da8]">Aktif Ordu</div>
                    <div className="font-mono-num text-sm font-extrabold text-[#f5f6f8] mt-0.5">
                      {formatTroopsShort(empireAnalytics.activeTroops)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-[#17191e] p-2.5">
                    <div className="text-[10px] text-[#989da8]">Açılan Teknoloji</div>
                    <div className="font-mono-num text-sm font-extrabold text-sky-300 mt-0.5">
                      {playerNation.unlockedTechs.length}
                    </div>
                  </div>
                </div>

                {/* Top 5 Economic Engines */}
                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-[#d4d7de]">
                    İmparatorluğun En Zengin 5 Şehri
                  </div>
                  <div className="rounded-lg border border-white/10 bg-[#0f1014] divide-y divide-white/8">
                    {empireAnalytics.topCities.map(({ city, effectiveGdp }, i) => (
                      <button
                        key={city.id}
                        type="button"
                        onClick={() => {
                          sound.playClick();
                          onFocusProvince(city.id, city.centroid);
                          onClose();
                        }}
                        className="w-full px-3 py-2 hover:bg-white/[0.05] flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="font-mono-num text-xs font-extrabold text-[var(--floda-mod-accent,#d8b97a)] w-4">
                            {i + 1}.
                          </span>
                          <span className="text-xs font-bold text-[#f5f6f8] truncate">
                            {cleanProvinceName(city.name)}
                          </span>
                        </div>
                        <span className="font-mono-num text-xs font-semibold text-[#c9cdd6] shrink-0">
                          Ekonomi {Math.round(effectiveGdp).toLocaleString('tr-TR')}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
