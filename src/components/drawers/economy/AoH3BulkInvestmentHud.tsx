import React, { useMemo, useState } from 'react';
import { ArrowRight, ChevronRight, Coins, FlaskConical, Sparkles, TrendingUp } from 'lucide-react';
import type { Nation, Territory } from '../../../types/game';
import {
  computeBulkEconomyInvestmentPackages,
  computeTechnologyInvestmentPackages,
} from '../../../engine/actions/development/bulkInvestmentEngine';
import {
  computeNationalTaxInfrastructureCost,
  getNationInvestmentMaxTier,
  getNationLegacyPoints,
} from '../../../engine/civilizationLegacyEngine';
import { ProvinceEconomyInvestCard } from './ProvinceEconomyInvestCard';
import { AoH3PaintedEmblem } from '../../common/AoH3PaintedEmblem';
import { AoH3GlyphSvg } from '../../illustrations/AoH3Illustrations';
import { sound } from '../../../utils/soundEngine';
import ecoProvinceInvestBannerImg from '../../../assets/images/eco_province_invest_banner_1796582404937.jpg';
import bldUniversityArt from '../../../assets/images/invest_science_academy_1796003929251.jpg';

interface AoH3BulkInvestmentHudProps {
  playerNation: Nation;
  territories: Record<string, Territory>;
  focusProvince?: Territory;
  dailyResearch?: number;
  onInvestInProvinceEconomy?: (territoryId?: string) => void;
  onInvestInResearchAcademy?: () => void;
  onOpenPlayerInvestments?: () => void;
  defaultMode?: 'ECONOMY' | 'TECHNOLOGY';
}

export const AoH3BulkInvestmentHud: React.FC<AoH3BulkInvestmentHudProps> = ({
  playerNation,
  territories,
  focusProvince,
  dailyResearch = 1.5,
  onInvestInProvinceEconomy,
  onInvestInResearchAcademy,
  onOpenPlayerInvestments,
  defaultMode = 'ECONOMY',
}) => {
  const [mode, setMode] = useState<'ECONOMY' | 'TECHNOLOGY'>(defaultMode);

  const availLegacy = getNationLegacyPoints(playerNation);
  const taxInfra = useMemo(
    () => computeNationalTaxInfrastructureCost(playerNation),
    [playerNation]
  );
  const constructionOfficeMaxTier = getNationInvestmentMaxTier(playerNation, 'construction');

  const bulkEco = useMemo(
    () =>
      computeBulkEconomyInvestmentPackages(
        playerNation,
        territories,
        focusProvince?.id
      ),
    [playerNation, territories, focusProvince?.id]
  );

  const bulkTech = useMemo(
    () => computeTechnologyInvestmentPackages(playerNation),
    [playerNation]
  );

  const monthlyResearch = Number((dailyResearch * 30).toFixed(1));

  return (
    <div
      data-testid="aoh3-economy-investment-section"
      className="bg-[#14100c] border border-[#caa15a]/45 rounded-xl p-3 space-y-2.5 shadow-lg"
    >
      {/* Top Header + Mode Switcher (AoH3 Ekonomi Yatırımı vs Teknoloji Yatırımı) */}
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-display font-bold text-[#f3ead7] flex items-center gap-1.5">
          <AoH3PaintedEmblem
            id="eco_invest"
            size="2xs"
            fallback={<AoH3GlyphSvg name="gold" className="w-3.5 h-3.5 text-[#e0b86e]" />}
          />
          <span>Ulusal Kalkınma &amp; Toplu Yatırım</span>
        </h3>
        <span className="font-mono-num text-[10.5px] font-bold text-[#e0b86e]">
          {availLegacy.toFixed(1)} Miras
        </span>
      </div>

      <div className="grid grid-cols-2 gap-1 bg-[#0e0b08] p-1 rounded-xl border border-[#caa15a]/30">
        <button
          type="button"
          data-testid="aoh3-bulk-tab-economy"
          onClick={() => {
            sound.playClick();
            setMode('ECONOMY');
          }}
          className={`min-h-[34px] px-2 py-1 rounded-lg text-[10.5px] font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
            mode === 'ECONOMY'
              ? 'bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14100c] shadow'
              : 'text-[#d8cbb5] hover:text-[#faf3e3]'
          }`}
        >
          <AoH3GlyphSvg name="gold" className="w-3.5 h-3.5 shrink-0" />
          <span>Ekonomi Yatırımı</span>
        </button>
        <button
          type="button"
          data-testid="aoh3-bulk-tab-technology"
          onClick={() => {
            sound.playClick();
            setMode('TECHNOLOGY');
          }}
          className={`min-h-[34px] px-2 py-1 rounded-lg text-[10.5px] font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
            mode === 'TECHNOLOGY'
              ? 'bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14100c] shadow'
              : 'text-[#d8cbb5] hover:text-[#faf3e3]'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span>Teknoloji Yatırımı</span>
        </button>
      </div>

      {mode === 'ECONOMY' ? (
        <div className="space-y-2.5">
          {/* Visual Cause-and-Effect Flow: Gold -> City Output -> Daily Tax Income */}
          <div
            data-testid="economy-investment-visual-flow"
            className="rounded-xl bg-[#18130e] border border-[#caa15a]/30 p-2.5 space-y-1.5"
          >
            <div className="text-[11px] font-bold text-[#e0b86e] flex items-center gap-1.5">
              <Coins className="w-3.5 h-3.5 shrink-0" />
              <span>Ekonomi Yatırımı Ne İşe Yarar?</span>
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5 text-center text-[10.5px] leading-tight">
              <div className="rounded-lg bg-[#110d0a] border border-[#caa15a]/25 px-2 py-1.5">
                <div className="font-bold text-[#f0cf88]">1. Altın + Miras</div>
                <div className="text-[#cabca2] text-[10px] leading-tight">Hazine harcaması</div>
              </div>
              <ArrowRight className="w-3.5 h-3.5 text-[#caa15a]" />
              <div className="rounded-lg bg-[#110d0a] border border-[#caa15a]/25 px-2 py-1.5">
                <div className="font-bold text-[#faf3e3]">2. Şehir Üretimi</div>
                <div className="text-[#cabca2] text-[10px] leading-tight">Kalıcı taban gücü</div>
              </div>
              <ArrowRight className="w-3.5 h-3.5 text-[#caa15a]" />
              <div className="rounded-lg bg-[#110d0a] border border-emerald-500/30 px-2 py-1.5">
                <div className="font-bold text-emerald-300">3. Günlük Gelir</div>
                <div className="text-[#cabca2] text-[10px] leading-tight">Her gün artan vergi</div>
              </div>
            </div>
          </div>

          {/* Focus Province Card (Preserves single-province AoH3 HUD & test IDs) */}
          {focusProvince && onInvestInProvinceEconomy && (
            <ProvinceEconomyInvestCard
              territory={focusProvince}
              playerNation={playerNation}
              territories={territories}
              onInvestInProvinceEconomy={onInvestInProvinceEconomy}
              dataTestId="aoh3-invest-province-economy-btn"
              compact
            />
          )}

          {/* AoH3 Multi-Province Bulk Investment Packages (1x, 3x, 5x, 10x) */}
          {onInvestInProvinceEconomy && (
            <div
              data-testid="aoh3-bulk-economy-packages"
              className="rounded-xl bg-[#18130e] border border-[#caa15a]/35 overflow-hidden"
            >
              <div className="relative px-3 py-2 border-b border-[#caa15a]/25 overflow-hidden">
                <img
                  src={ecoProvinceInvestBannerImg}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full object-cover opacity-22 pointer-events-none"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-[#120e0a]/95 via-[#18120c]/85 to-[#120e0a]/95 pointer-events-none" />
                <div className="relative flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11.5px] font-extrabold text-[#faf2e0] flex items-center gap-1.5">
                      <TrendingUp className="w-3.5 h-3.5 text-[#e0b86e]" />
                      <span>Toplu Şehir Ekonomisi Yatırımı</span>
                    </div>
                    <div className="text-[10.5px] text-[#d6c8b0]">
                      En hızlı altın geri dönüşü sağlayan şehirleri otomatik seçer.
                    </div>
                  </div>
                  <div className="text-right font-mono-num shrink-0">
                    <div className="text-[9.5px] uppercase text-[#cabca2]">Ulusal Doluluk</div>
                    <div className="text-xs font-extrabold text-[#e0b86e]">
                      %{bulkEco.nationalUtilizationPct}
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {bulkEco.packages.map((pkg) => (
                  <button
                    key={pkg.batchSize}
                    type="button"
                    data-testid={`aoh3-bulk-eco-btn-${pkg.batchSize}`}
                    disabled={!pkg.canAfford || pkg.availableSteps === 0}
                    onClick={() => {
                      if (!pkg.canAfford || pkg.availableSteps === 0) return;
                      sound.playCoin?.();
                      for (const tid of pkg.targetTerritoryIds) {
                        onInvestInProvinceEconomy(tid);
                      }
                    }}
                    className={`rounded-xl p-2.5 border text-left transition-all flex flex-col justify-between gap-1.5 min-h-[56px] ${
                      pkg.canAfford && pkg.availableSteps > 0
                        ? 'bg-[#211a12] hover:bg-[#2b2217] border-[#caa15a]/55 hover:border-[#f0cf88] cursor-pointer shadow-sm'
                        : 'bg-[#120e0a]/80 border-[#caa15a]/20 opacity-60 cursor-not-allowed'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1.5">
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-[#faf3e3] truncate">
                          {pkg.label}
                        </div>
                        <div className="text-[10.5px] text-[#cabca2] line-clamp-2 leading-tight">
                          {pkg.targetNamesSummary}
                        </div>
                      </div>
                      <span className="px-1.5 py-0.5 rounded bg-[#14100c] border border-[#caa15a]/35 font-mono-num text-[10px] font-extrabold text-emerald-400 shrink-0">
                        +{pkg.totalGdpGain} Üretim
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-[#caa15a]/15 font-mono-num text-[10.5px]">
                      <span className="text-emerald-300 font-bold">
                        +{pkg.estimatedDailyGoldGain.toFixed(1)} Altın/gün
                      </span>
                      <span className="text-[#f0cf88] font-extrabold">
                        {pkg.totalGoldCost.toLocaleString('tr-TR')}A · {pkg.totalLegacyCost}M
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* TECHNOLOGY & SCIENCE BULK INVESTMENT PANEL */
        <div
          data-testid="aoh3-bulk-technology-packages"
          className="rounded-xl bg-[#16120e] border border-[#caa15a]/40 overflow-hidden space-y-2.5"
        >
          <div className="relative px-3 py-2.5 border-b border-[#caa15a]/30 overflow-hidden">
            <img
              src={bldUniversityArt}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover opacity-28 pointer-events-none"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#100d0a]/95 via-[#18130e]/82 to-[#100d0a]/92 pointer-events-none" />
            <div className="relative flex items-center justify-between gap-2.5">
              <div className="min-w-0">
                <div className="text-xs font-display font-extrabold text-[#faf2e0] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
                  <span className="truncate">Ulusal Teknoloji &amp; Akademi Yatırımı</span>
                </div>
                <div className="text-[10px] text-[#cabca2] mt-0.5">
                  Aylık Bilim: <strong className="text-emerald-300">+{monthlyResearch}/ay</strong> · Akademi Kademesi{' '}
                  <strong className="text-[#f0cf88]">
                    {bulkTech.currentTier}/{bulkTech.maxTier}
                  </strong>
                </div>
              </div>

              <div className="px-2 py-1 rounded-lg bg-[#120e0a]/90 border border-[#caa15a]/35 text-right font-mono-num shrink-0">
                <div className="text-[8.5px] uppercase text-[#b8a990]">Verim Dengesi</div>
                <div className="text-[10.5px] font-extrabold text-[#e0b86e]">
                  %{bulkTech.saturationDampenerPct} Etki
                </div>
              </div>
            </div>
          </div>

          <div className="px-2.5 pb-2.5 space-y-2">
            <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5 text-center text-[10.5px] leading-tight rounded-xl bg-[#110d0a] border border-[#caa15a]/25 p-2">
              <div>
                <div className="font-bold text-[#f0cf88] inline-flex items-center gap-1"><FlaskConical className="w-3 h-3" /> Akademi</div>
                <div className="text-[#cabca2] text-[10px] leading-tight">Altın + Miras</div>
              </div>
              <ArrowRight className="w-3.5 h-3.5 text-[#caa15a]" />
              <div>
                <div className="font-bold text-emerald-300">Kalıcı Bilim</div>
                <div className="text-[#cabca2] text-[10px] leading-tight">Aylık puan artışı</div>
              </div>
              <ArrowRight className="w-3.5 h-3.5 text-[#caa15a]" />
              <div>
                <div className="font-bold text-sky-300">Yeni Birim &amp; Yapı</div>
                <div className="text-[#cabca2] text-[10px] leading-tight">Araştırma hızlanır</div>
              </div>
            </div>

            <div className="space-y-1.5">
              {bulkTech.packages.map((pkg) => (
                <button
                  key={pkg.tierCount}
                  type="button"
                  data-testid={`aoh3-bulk-tech-btn-${pkg.tierCount}`}
                  disabled={!pkg.canAfford || !onInvestInResearchAcademy}
                  onClick={() => {
                    if (!pkg.canAfford || !onInvestInResearchAcademy) return;
                    sound.playCoin?.();
                    for (let i = 0; i < pkg.tierCount; i++) {
                      onInvestInResearchAcademy();
                    }
                  }}
                  className={`w-full rounded-xl p-2.5 border text-left transition-all flex items-center justify-between gap-2.5 ${
                    pkg.canAfford && onInvestInResearchAcademy
                      ? 'bg-[#211a12] hover:bg-[#2c2217] border-[#caa15a]/55 hover:border-[#f0cf88] cursor-pointer shadow-sm'
                      : 'bg-[#120e0a]/80 border-[#caa15a]/20 opacity-60 cursor-not-allowed'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="text-[11.5px] font-extrabold text-[#faf3e3] truncate">
                      {pkg.label}
                    </div>
                    <div className="text-[10px] text-[#b8a990] line-clamp-2 leading-tight">
                      {pkg.subtitle}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5 font-mono-num text-[10px]">
                      {pkg.permanentMonthlyScienceGain > 0 && (
                        <span className="text-emerald-300 font-bold">
                          +{pkg.permanentMonthlyScienceGain}/ay Kalıcı Bilim
                        </span>
                      )}
                      <span className="text-sky-300 font-bold">
                        +{pkg.instantResearchProgressGain} Anlık Ar-Ge
                      </span>
                    </div>
                  </div>

                  <div className="px-2.5 py-1.5 rounded-lg bg-[#14100c] border border-[#caa15a]/40 font-mono-num text-[10.5px] font-extrabold text-[#f0cf88] shrink-0">
                    {pkg.totalGoldCost.toLocaleString('tr-TR')}A · {pkg.totalLegacyCost}M
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {onOpenPlayerInvestments && (
        <button
          type="button"
          data-testid="eco-open-permanent-investments-btn"
          onClick={() => {
            sound.playClick();
            onOpenPlayerInvestments();
          }}
          className="w-full rounded-xl bg-[#1b1510] hover:bg-[#251d15] border border-[#caa15a]/35 hover:border-[#e0b86e] p-2.5 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AoH3PaintedEmblem id="bank_vault" size="xs" />
            <div className="min-w-0 space-y-0.5">
              <div className="text-[11px] font-bold text-[#f3ead7] flex items-center gap-1.5">
                <AoH3GlyphSvg name="fortress" className="w-3 h-3 text-[#e0b86e] shrink-0" />
                <span>Vergi, Şantiye &amp; Kalıcı Devlet Yatırımları</span>
              </div>
              <div className="text-[10px] text-[#b8a990] font-mono-num">
                Vergi Altyapısı ({taxInfra.currentTier}/{taxInfra.maxTier}) · Şantiye Teşkilatı ({playerNation.constructionOfficeTier ?? 0}/{constructionOfficeMaxTier})
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#e0b86e] shrink-0" />
        </button>
      )}
    </div>
  );
};
