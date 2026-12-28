import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BarChart3,
  Coins,
  Compass,
  Crown,
  Globe,
  MapPin,
  Search,
  Swords,
  Trophy,
  X,
} from 'lucide-react';
import type { GameModeId, Nation, Territory } from '../../types/game';
import {
  calculateProvinceDevelopment,
  type NationEconomyBreakdown,
} from '../../engine/simulationEngine';
import {
  buildNationBudgetLedger,
  getUnifiedActiveTroops,
} from '../../engine/core/menuStatsLedger';
import { computeNationTotalEconomyFast } from '../../engine/core/economySourcesSummary';
import type { CampaignHistoryPoint } from '../../engine/campaignHistoryTracker';
import type { AchievementEvaluationResult } from '../../engine/campaignAchievements';
import {
  searchCommandEntities,
  type QuickSearchResult,
} from '../../data/modernModFeatures';
import { NationFlagCanvasBadge } from '../../map/nationFlagRenderer';
import {
  cleanNationName,
  cleanProvinceName,
  formatTroopsShort,
} from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';
import { CampaignHistoryChart } from './CampaignHistoryChart';
import { CampaignAchievementsView } from './CampaignAchievementsView';

export type ImperialHubTab = 'SEARCH' | 'STATS' | 'ACHIEVEMENTS';
type SearchScope = 'ALL' | 'NATION' | 'PROVINCE';

interface ImperialCommandHubModalProps {
  open: boolean;
  initialTab: ImperialHubTab;
  gameMode: GameModeId;
  playerNation: Nation;
  playerEconomy: NationEconomyBreakdown;
  playerWorldRank: number;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  history: ReadonlyArray<CampaignHistoryPoint>;
  achievementResult: AchievementEvaluationResult | null;
  onClose: () => void;
  onFocusProvince: (territoryId: string, coords?: [number, number]) => void;
  onInspectNation: (nationId: string) => void;
}

export const ImperialCommandHubModal: React.FC<ImperialCommandHubModalProps> = ({
  open,
  initialTab,
  gameMode,
  playerNation,
  playerEconomy,
  playerWorldRank,
  territories,
  nations,
  history,
  achievementResult,
  onClose,
  onFocusProvince,
  onInspectNation,
}) => {
  const [activeTab, setActiveTab] = useState<ImperialHubTab>(initialTab);
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<SearchScope>('ALL');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setQuery('');
      setActiveIndex(0);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open || activeTab !== 'SEARCH') return;
    const t = window.setTimeout(() => inputRef.current?.focus(), 40);
    return () => window.clearTimeout(t);
  }, [open, activeTab]);

  const rawResults = useMemo(() => {
    if (!open) return [];
    return searchCommandEntities({
      query,
      territories,
      nations,
      playerNationId: playerNation.id,
      limit: 24,
    });
  }, [open, query, territories, nations, playerNation.id]);

  const results = useMemo(() => {
    if (scope === 'ALL') return rawResults.slice(0, 14);
    return rawResults.filter((r) => r.kind === scope).slice(0, 14);
  }, [rawResults, scope]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, scope]);

  const handleSelectResult = (item: QuickSearchResult, openDiplomacy = false) => {
    sound.playClick();
    if (item.kind === 'PROVINCE') {
      onFocusProvince(item.id, item.coords);
    } else if (openDiplomacy) {
      onInspectNation(item.id);
    } else {
      const targetNation = nations[item.id];
      const capId = targetNation?.capitalTerritoryId;
      if (capId && territories[capId]) {
        onFocusProvince(capId, territories[capId].centroid);
      } else {
        onInspectNation(item.id);
      }
    }
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        sound.playClick();
        onClose();
        return;
      }
      if (activeTab !== 'SEARCH' || results.length === 0) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (prev + 1) % results.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => (prev - 1 + results.length) % results.length);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const picked = results[activeIndex] ?? results[0];
        if (picked) handleSelectResult(picked, false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const analytics = useMemo(() => {
    if (!open) return null;
    const owned = Object.values(territories).filter(
      (t) => t && t.ownerId === playerNation.id
    );
    const topCities = owned
      .map((city) => ({
        city,
        effectiveGdp: calculateProvinceDevelopment(city, playerNation)
          .effectiveDailyGdp,
      }))
      .sort((a, b) => b.effectiveGdp - a.effectiveGdp)
      .slice(0, 5);
    const biggestGarrison =
      [...owned].sort((a, b) => (b.garrison || 0) - (a.garrison || 0))[0] ??
      null;
    const capitalCity = territories[playerNation.capitalTerritoryId] ?? null;
    const ledger = buildNationBudgetLedger(playerEconomy, playerNation);
    const totalGdp = Math.round(computeNationTotalEconomyFast(playerNation, owned));

    return {
      ownedCount: owned.length,
      topCities,
      richestCity: topCities[0]?.city ?? null,
      biggestGarrison,
      capitalCity,
      totalGdp,
      activeTroops: getUnifiedActiveTroops(playerEconomy),
      monthlyNet: Math.round((playerEconomy.netDailyGold || 0) * 30),
      grossMonthlyIncome: Math.round((ledger.grossDailyIncome || 0) * 30),
      grossMonthlyExpense: Math.round(
        ((ledger.totalOperatingExpense || 0) +
          (ledger.dailyLoanInstallment || 0)) *
          30
      ),
    };
  }, [open, territories, playerNation, playerEconomy]);

  if (!open) return null;

  const unlockedLabel = achievementResult
    ? `${achievementResult.unlockedCount}/${achievementResult.totalCount}`
    : '';

  return (
    <div
      data-testid="imperial-command-hub-modal"
      className="fixed inset-0 z-[88] bg-black/75 flex items-start justify-center p-2.5 sm:p-3 pt-10 sm:pt-14 [@media(max-height:460px)]:pt-2"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          sound.playClick();
          onClose();
        }
      }}
    >
      <div className="w-full max-w-3xl rounded-xl border border-[#caa15a]/45 bg-[#16120d] shadow-2xl overflow-hidden flex flex-col max-h-[84dvh] [@media(max-height:460px)]:max-h-[94dvh]">
        {/* Header Bar with 3 Clear Tabs */}
        <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-[#1e1810] border-b border-[#caa15a]/25">
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              data-testid="hub-tab-search"
              onClick={() => {
                sound.playTabSwitch();
                setActiveTab('SEARCH');
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-extrabold border transition-colors cursor-pointer ${
                activeTab === 'SEARCH'
                  ? 'bg-[#2e2415] border-[#e0b86e]/70 text-[#faf1de]'
                  : 'bg-[#17130d] border-white/10 text-[#a69880] hover:text-[#faf1de]'
              }`}
            >
              <Search className="w-3.5 h-3.5 text-[#e0b86e]" />
              Hızlı Arama
            </button>
            <button
              type="button"
              data-testid="hub-tab-stats"
              onClick={() => {
                sound.playTabSwitch();
                setActiveTab('STATS');
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-extrabold border transition-colors cursor-pointer ${
                activeTab === 'STATS'
                  ? 'bg-[#2e2415] border-[#e0b86e]/70 text-[#faf1de]'
                  : 'bg-[#17130d] border-white/10 text-[#a69880] hover:text-[#faf1de]'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5 text-[#e0b86e]" />
              İstatistikler
            </button>
            <button
              type="button"
              data-testid="hub-tab-achievements"
              onClick={() => {
                sound.playTabSwitch();
                setActiveTab('ACHIEVEMENTS');
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-extrabold border transition-colors cursor-pointer ${
                activeTab === 'ACHIEVEMENTS'
                  ? 'bg-[#2e2415] border-[#e0b86e]/70 text-[#faf1de]'
                  : 'bg-[#17130d] border-white/10 text-[#a69880] hover:text-[#faf1de]'
              }`}
            >
              <Award className="w-3.5 h-3.5 text-[#e0b86e]" />
              Başarımlar
              {unlockedLabel && (
                <span className="font-mono-num text-[10px] text-[#e0b86e]">
                  ({unlockedLabel})
                </span>
              )}
            </button>
          </div>

          <button
            type="button"
            data-testid="hub-close-btn"
            onClick={() => {
              sound.playClick();
              onClose();
            }}
            aria-label="Kapat"
            className="w-7 h-7 rounded-md bg-[#231c13] hover:bg-[#322719] border border-[#caa15a]/30 text-[#d8ccb5] flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body Content */}
        <div className="p-4 overflow-y-auto flex-1">
          {activeTab === 'SEARCH' && (
            <div className="space-y-3">
              {/* Search Box + Scope Filter */}
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#caa15a] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={inputRef}
                    data-testid="imperial-search-input"
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Ülke veya eyalet ara... (örn. İstanbul, Türkiye, Fransa)"
                    className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#0f0c09] border border-[#caa15a]/40 focus:border-[#e0b86e] outline-none text-sm text-[#faf1de] placeholder-[#827560]"
                  />
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {(
                    [
                      { id: 'ALL', label: 'Tümü' },
                      { id: 'NATION', label: 'Ülkeler' },
                      { id: 'PROVINCE', label: 'Eyaletler' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        sound.playTabSwitch();
                        setScope(opt.id);
                      }}
                      className={`px-2.5 py-2 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                        scope === opt.id
                          ? 'bg-[#2a2114] border-[#e0b86e]/65 text-[#faf1de]'
                          : 'bg-[#120e0a] border-white/10 text-[#9c8f78] hover:text-[#faf1de]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Quick Empire Anchors when query is empty */}
              {!query.trim() && analytics && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {analytics.capitalCity && (
                    <button
                      type="button"
                      onClick={() => {
                        sound.playClick();
                        onFocusProvince(
                          analytics.capitalCity!.id,
                          analytics.capitalCity!.centroid
                        );
                        onClose();
                      }}
                      className="flex items-center gap-2 p-2.5 rounded-lg bg-[#1c160f] hover:bg-[#261e14] border border-[#caa15a]/25 text-left cursor-pointer transition-colors"
                    >
                      <Crown className="w-4 h-4 text-[#e0b86e] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[10px] uppercase tracking-wider text-[#9c8f78] font-bold">
                          Başkent
                        </div>
                        <div className="text-xs font-extrabold text-[#faf1de] truncate">
                          {cleanProvinceName(analytics.capitalCity.name)}
                        </div>
                      </div>
                    </button>
                  )}
                  {analytics.richestCity && (
                    <button
                      type="button"
                      onClick={() => {
                        sound.playClick();
                        onFocusProvince(
                          analytics.richestCity!.id,
                          analytics.richestCity!.centroid
                        );
                        onClose();
                      }}
                      className="flex items-center gap-2 p-2.5 rounded-lg bg-[#1c160f] hover:bg-[#261e14] border border-[#caa15a]/25 text-left cursor-pointer transition-colors"
                    >
                      <Coins className="w-4 h-4 text-emerald-400 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[10px] uppercase tracking-wider text-[#9c8f78] font-bold">
                          En Zengin Şehir
                        </div>
                        <div className="text-xs font-extrabold text-[#faf1de] truncate">
                          {cleanProvinceName(analytics.richestCity.name)}
                        </div>
                      </div>
                    </button>
                  )}
                  {analytics.biggestGarrison && (
                    <button
                      type="button"
                      onClick={() => {
                        sound.playClick();
                        onFocusProvince(
                          analytics.biggestGarrison!.id,
                          analytics.biggestGarrison!.centroid
                        );
                        onClose();
                      }}
                      className="flex items-center gap-2 p-2.5 rounded-lg bg-[#1c160f] hover:bg-[#261e14] border border-[#caa15a]/25 text-left cursor-pointer transition-colors"
                    >
                      <Swords className="w-4 h-4 text-rose-400 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[10px] uppercase tracking-wider text-[#9c8f78] font-bold">
                          En Büyük Garnizon
                        </div>
                        <div className="text-xs font-extrabold text-[#faf1de] truncate">
                          {cleanProvinceName(analytics.biggestGarrison.name)} ·{' '}
                          {formatTroopsShort(analytics.biggestGarrison.garrison)}
                        </div>
                      </div>
                    </button>
                  )}
                </div>
              )}

              {/* Results List */}
              <div
                data-testid="imperial-search-results"
                className="space-y-1.5 max-h-[44vh] overflow-y-auto pr-0.5"
              >
                {results.length === 0 ? (
                  <div className="py-10 text-center text-xs text-[#9b8d75]">
                    &ldquo;{query}&rdquo; ile eşleşen ülke veya eyalet bulunamadı.
                  </div>
                ) : (
                  results.map((item, idx) => {
                    const isFocused = idx === activeIndex;
                    const nationObj =
                      item.kind === 'NATION'
                        ? nations[item.id]
                        : territories[item.id]
                        ? nations[territories[item.id].ownerId]
                        : undefined;
                    return (
                      <div
                        key={`${item.kind}-${item.id}`}
                        data-testid={`search-result-${item.kind.toLowerCase()}-${item.id}`}
                        onMouseEnter={() => setActiveIndex(idx)}
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border transition-colors ${
                          isFocused
                            ? 'bg-[#261e14] border-[#e0b86e]/65'
                            : 'bg-[#120e0a] border-white/8 hover:border-[#caa15a]/35'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectResult(item, false)}
                          className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          {nationObj ? (
                            <div className="w-8 h-5 rounded-sm overflow-hidden border border-[#caa15a]/45 shrink-0">
                              <NationFlagCanvasBadge
                                nationId={nationObj.id}
                                flagCode={nationObj.flagCode}
                                color={nationObj.color}
                                width={32}
                                height={20}
                                className="w-full h-full object-cover"
                              />
                            </div>
                          ) : (
                            <div className="w-8 h-5 rounded-sm bg-[#231c13] border border-white/10 flex items-center justify-center text-[#a69880] shrink-0">
                              {item.kind === 'NATION' ? (
                                <Globe className="w-3.5 h-3.5" />
                              ) : (
                                <MapPin className="w-3.5 h-3.5" />
                              )}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-extrabold text-[#faf1de] truncate">
                                {item.title}
                              </span>
                              <span className="text-[10px] font-bold uppercase tracking-wider text-[#caa15a] shrink-0">
                                {item.kind === 'NATION' ? 'Ülke' : 'Eyalet'}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#9c8f78] truncate">
                              {item.subtitle}
                            </div>
                          </div>
                        </button>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleSelectResult(item, false)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#231b12] hover:bg-[#322618] border border-[#caa15a]/40 text-[11px] font-bold text-[#f4e5c3] cursor-pointer transition-colors"
                          >
                            <Compass className="w-3 h-3 text-[#e0b86e]" />
                            Harita
                          </button>
                          {item.kind === 'NATION' && (
                            <button
                              type="button"
                              onClick={() => handleSelectResult(item, true)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#1b241d] hover:bg-[#233227] border border-emerald-500/40 text-[11px] font-bold text-emerald-200 cursor-pointer transition-colors"
                            >
                              <Globe className="w-3 h-3" />
                              Diplomasi
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="flex items-center justify-between text-[10px] text-[#8d806b] pt-1 border-t border-white/6">
                <span>Türkçe karakter duyarsız arama · ↑ ↓ seç · Enter odaklan</span>
                <span className="font-mono-num">Kısayol: Ctrl+F / F</span>
              </div>
            </div>
          )}

          {activeTab === 'STATS' && analytics && (
            <div className="space-y-3.5">
              {/* 4-KPI Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="rounded-lg border border-[#caa15a]/25 bg-[#120e0a] p-2.5">
                  <div className="text-[10px] uppercase tracking-wider text-[#9c8f78] font-bold">
                    Hazine
                  </div>
                  <div className="text-sm font-extrabold font-mono-num text-[#e8c67a] mt-0.5">
                    {Math.round(playerNation.treasury).toLocaleString('tr-TR')} A
                  </div>
                </div>
                <div className="rounded-lg border border-[#caa15a]/25 bg-[#120e0a] p-2.5">
                  <div className="text-[10px] uppercase tracking-wider text-[#9c8f78] font-bold">
                    Aylık Net Gelir
                  </div>
                  <div
                    className={`text-sm font-extrabold font-mono-num mt-0.5 ${
                      analytics.monthlyNet >= 0
                        ? 'text-emerald-400'
                        : 'text-rose-400'
                    }`}
                  >
                    {analytics.monthlyNet >= 0 ? '+' : ''}
                    {analytics.monthlyNet.toLocaleString('tr-TR')} A
                  </div>
                </div>
                <div className="rounded-lg border border-[#caa15a]/25 bg-[#120e0a] p-2.5">
                  <div className="text-[10px] uppercase tracking-wider text-[#9c8f78] font-bold">
                    Aktif Ordu
                  </div>
                  <div className="text-sm font-extrabold font-mono-num text-[#faf1de] mt-0.5">
                    {Math.round(analytics.activeTroops).toLocaleString('tr-TR')}
                  </div>
                </div>
                <div className="rounded-lg border border-[#caa15a]/25 bg-[#120e0a] p-2.5">
                  <div className="text-[10px] uppercase tracking-wider text-[#9c8f78] font-bold flex items-center gap-1">
                    <Trophy className="w-3 h-3 text-[#e0b86e]" />
                    Dünya Sırası
                  </div>
                  <div className="text-sm font-extrabold font-mono-num text-[#faf1de] mt-0.5">
                    #{playerWorldRank} · {analytics.ownedCount} eyalet
                  </div>
                </div>
              </div>

              {/* Interactive SVG Time-Series Chart */}
              <CampaignHistoryChart history={history} />

              {/* Empire Economic Breakdown + Top 5 Provinces */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-lg border border-white/10 bg-[#120e0a] p-3 space-y-2">
                  <div className="text-xs font-extrabold text-[#faf1de]">
                    {cleanNationName(playerNation.name)} · Mali Özet
                  </div>
                  <div className="space-y-1.5 text-xs font-mono-num">
                    <div className="flex justify-between">
                      <span className="text-[#9c8f78]">Aylık Brüt Gelir</span>
                      <span className="text-emerald-400 font-bold">
                        +{analytics.grossMonthlyIncome.toLocaleString('tr-TR')} A
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#9c8f78]">Aylık Toplam Gider</span>
                      <span className="text-rose-400 font-bold">
                        -{analytics.grossMonthlyExpense.toLocaleString('tr-TR')} A
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#9c8f78]">Toplam GSYİH</span>
                      <span className="text-[#faf1de] font-bold">
                        {analytics.totalGdp.toLocaleString('tr-TR')}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#9c8f78]">Toplam Nüfus</span>
                      <span className="text-[#faf1de] font-bold">
                        {Math.round(playerEconomy.totalPopulation).toLocaleString('tr-TR')}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border border-white/10 bg-[#120e0a] p-3 space-y-2">
                  <div className="text-xs font-extrabold text-[#faf1de]">
                    En Değerli 5 Eyalet
                  </div>
                  <div className="space-y-1">
                    {analytics.topCities.map(({ city, effectiveGdp }, idx) => (
                      <button
                        key={city.id}
                        type="button"
                        onClick={() => {
                          sound.playClick();
                          onFocusProvince(city.id, city.centroid);
                          onClose();
                        }}
                        className="w-full flex items-center justify-between px-2 py-1 rounded bg-[#18130d] hover:bg-[#241c13] text-xs cursor-pointer transition-colors"
                      >
                        <span className="text-[#eadcc2] truncate">
                          <span className="text-[#caa15a] font-mono-num mr-1.5">
                            {idx + 1}.
                          </span>
                          {cleanProvinceName(city.name)}
                        </span>
                        <span className="font-mono-num font-bold text-[#e8c67a] shrink-0">
                          {Math.round(effectiveGdp).toLocaleString('tr-TR')} GSYİH
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'ACHIEVEMENTS' && (
            <CampaignAchievementsView result={achievementResult} />
          )}
        </div>
      </div>
    </div>
  );
};
