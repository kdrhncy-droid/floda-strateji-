import React, { useState } from 'react';
import {
  Coins,
  Crown,
  FlaskConical,
  Landmark,
  Shield,
  Swords,
  Truck,
} from 'lucide-react';
import { Nation } from '../../../types/game';
import {
  computeCapitalInvestmentCost,
  computeCivilizationLegacyModifiers,
  computeLogisticsInvestmentCost,
  computeMilitaryAcademyInvestmentCost,
  computeNationalTaxInfrastructureCost,
  computeResearchAcademyInvestmentCost,
  getNationLegacyPoints,
  MAX_NATIONAL_INVESTMENT_TIER,
} from '../../../engine/civilizationLegacyEngine';
import { sound } from '../../../utils/soundEngine';

import investCapitalCityImg from '../../../assets/images/invest_capital_city_1796003926998.jpg';
import investTaxTreasuryImg from '../../../assets/images/invest_tax_treasury_1796003928649.jpg';
import investScienceAcademyImg from '../../../assets/images/invest_science_academy_1796003929251.jpg';
import investMilitaryAcademyImg from '../../../assets/images/invest_military_academy_1796003929750.jpg';
import investLogisticsSupplyImg from '../../../assets/images/invest_logistics_supply_1796003930316.jpg';

interface NationPermanentInvestmentsTabProps {
  nation: Nation;
  monthlyLegacyGain: number;
  capitalName?: string;
  capitalLevel?: number;
  onUpgradeNationalTaxInfrastructure?: () => void;
  onInvestInResearchAcademy?: () => void;
  onInvestInMilitaryAcademy?: () => void;
  onInvestInLogisticsMobilization?: () => void;
  onInvestInCapitalDevelopment?: () => void;
  onOpenLegacyModal?: () => void;
}

interface InvestmentPillarConfig {
  id: 'tax' | 'research' | 'military' | 'logistics';
  testId: string;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  artworkSrc: string;
  artworkAlt: string;
  artworkClassName?: string;
  fallbackGradient: string;
  tier: number;
  maxTier: number;
  goldCost: number;
  legacyCost: number;
  currentSummary: string;
  nextDelta: string;
  onUpgrade?: () => void;
}

export const NationPermanentInvestmentsTab: React.FC<
  NationPermanentInvestmentsTabProps
> = ({
  nation,
  monthlyLegacyGain,
  capitalName,
  capitalLevel,
  onUpgradeNationalTaxInfrastructure,
  onInvestInResearchAcademy,
  onInvestInMilitaryAcademy,
  onInvestInLogisticsMobilization,
  onInvestInCapitalDevelopment,
  onOpenLegacyModal,
}) => {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const availableLegacy = getNationLegacyPoints(nation);
  const treasury = Math.floor(nation.treasury || 0);
  const legMods = computeCivilizationLegacyModifiers(nation);

  const capitalCost = computeCapitalInvestmentCost(nation);
  const taxCost = computeNationalTaxInfrastructureCost(nation);
  const researchCost = computeResearchAcademyInvestmentCost(nation);
  const militaryCost = computeMilitaryAcademyInvestmentCost(nation);
  const logisticsCost = computeLogisticsInvestmentCost(nation);

  const pillars: InvestmentPillarConfig[] = [
    {
      id: 'tax',
      testId: 'perm-invest-tax',
      title: 'Vergi Verimliliği & Maliye',
      subtitle: 'Hazine vergi tahsilatı ve ulusal üretim altyapısını kalıcı güçlendirir.',
      icon: <Coins className="w-4 h-4 text-[#e0b86e] shrink-0" />,
      artworkSrc: investTaxTreasuryImg,
      artworkAlt: 'İmparatorluk hazinesi ve darphane yağlı boya tablosu',
      fallbackGradient: 'from-[#2a1f12] via-[#1c140c] to-[#130f0c]',
      tier: taxCost.currentTier,
      maxTier: taxCost.maxTier,
      goldCost: taxCost.goldCost,
      legacyCost: taxCost.legacyCost,
      currentSummary: `+%${(taxCost.currentTier * 2.5).toFixed(1)} Vergi · +%${taxCost.currentTier * 2} Üretim & Ticaret`,
      nextDelta: '+%2.5 Vergi · +%2 Üretim',
      onUpgrade: onUpgradeNationalTaxInfrastructure,
    },
    {
      id: 'research',
      testId: 'perm-invest-research',
      title: 'Bilim Akademisi',
      subtitle: 'Aylık araştırma üretimini ve ulusal bilim tavanını kalıcı yükseltir.',
      icon: <FlaskConical className="w-4 h-4 text-sky-300 shrink-0" />,
      artworkSrc: investScienceAcademyImg,
      artworkAlt: 'İmparatorluk bilim akademisi ve kütüphane yağlı boya tablosu',
      fallbackGradient: 'from-[#142030] via-[#131922] to-[#130f0c]',
      tier: researchCost.currentTier,
      maxTier: researchCost.maxTier,
      goldCost: researchCost.goldCost,
      legacyCost: researchCost.legacyCost,
      currentSummary: `+${(researchCost.currentTier * 3.5).toFixed(1)}/ay Bilim · +${researchCost.currentTier * 6} Bilim Tavanı`,
      nextDelta: '+3.5/ay Bilim · +6 Tavan',
      onUpgrade: onInvestInResearchAcademy,
    },
    {
      id: 'military',
      testId: 'perm-invest-military',
      title: 'Askerî Akademi',
      subtitle: 'Subay ve talim eğitimiyle tüm birliklerin saldırı ve savunma gücünü kalıcı artırır.',
      icon: <Swords className="w-4 h-4 text-rose-300 shrink-0" />,
      artworkSrc: investMilitaryAcademyImg,
      artworkAlt: 'Kale avlusunda askerî akademi talimi yağlı boya tablosu',
      fallbackGradient: 'from-[#2d1614] via-[#1d110e] to-[#130f0c]',
      tier: militaryCost.currentTier,
      maxTier: militaryCost.maxTier,
      goldCost: militaryCost.goldCost,
      legacyCost: militaryCost.legacyCost,
      currentSummary: `+%${militaryCost.currentTier * 3} Saldırı · +%${militaryCost.currentTier * 3} Savunma`,
      nextDelta: '+%3 Saldırı · +%3 Savunma',
      onUpgrade: onInvestInMilitaryAcademy,
    },
    {
      id: 'logistics',
      testId: 'perm-invest-logistics',
      title: 'Lojistik & Seferberlik Kurumu',
      subtitle: 'İnsan gücü toparlanmasını hızlandırır ve ordu bakım yükünü kalıcı düşürür.',
      icon: <Truck className="w-4 h-4 text-emerald-300 shrink-0" />,
      artworkSrc: investLogisticsSupplyImg,
      artworkAlt: 'Ordu ikmal konvoyu ve lojistik köprüsü yağlı boya tablosu',
      artworkClassName: 'scale-[1.15] group-hover:scale-[1.2]',
      fallbackGradient: 'from-[#16261a] via-[#141c15] to-[#130f0c]',
      tier: logisticsCost.currentTier,
      maxTier: logisticsCost.maxTier,
      goldCost: logisticsCost.goldCost,
      legacyCost: logisticsCost.legacyCost,
      currentSummary: `+%${logisticsCost.currentTier * 4} İnsan Gücü · -%${(logisticsCost.currentTier * 2.5).toFixed(1)} Ordu Bakımı`,
      nextDelta: '+%4 İnsan Gücü · -%2.5 Bakım',
      onUpgrade: onInvestInLogisticsMobilization,
    },
  ];

  const totalTiers =
    capitalCost.currentTier +
    taxCost.currentTier +
    researchCost.currentTier +
    militaryCost.currentTier +
    logisticsCost.currentTier;
  const maxTotalTiers = MAX_NATIONAL_INVESTMENT_TIER * 5;

  const capitalIsMaxed = capitalCost.currentTier >= capitalCost.maxTier;
  const capitalHasGold = treasury >= capitalCost.goldCost;
  const capitalHasLegacy = availableLegacy >= capitalCost.legacyCost;
  const canUpgradeCapital =
    !capitalIsMaxed &&
    capitalHasGold &&
    capitalHasLegacy &&
    Boolean(onInvestInCapitalDevelopment);

  let capitalMissingText: string | null = null;
  if (!capitalIsMaxed) {
    if (!capitalHasGold && !capitalHasLegacy) {
      capitalMissingText = 'Altın ve Miras yetersiz';
    } else if (!capitalHasGold) {
      capitalMissingText = `${(capitalCost.goldCost - treasury).toLocaleString('tr-TR')} Altın eksik`;
    } else if (!capitalHasLegacy) {
      capitalMissingText = `${Math.ceil(capitalCost.legacyCost - availableLegacy)} Miras eksik`;
    }
  }

  const displayCapitalTitle =
    capitalName && capitalName !== '—'
      ? `Başkent Gelişimi · ${capitalName}`
      : 'Başkent Gelişimi';

  return (
    <div
      data-testid="nation-permanent-investments-tab"
      className="space-y-3.5"
    >
      {/* Unified Header & Resource Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2.5 border-b border-[#c89d54]/20">
        <div className="min-w-0">
          <h3 className="font-display font-bold text-base text-[#f6ecd7]">
            Kalıcı Devlet Yatırımları
          </h3>
          <p className="text-xs text-[#b7aa93] mt-0.5">
            Başkentinizi ve tüm imparatorluk kurumlarını tek merkezden kalıcı olarak yükseltin.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono-num tabular-nums shrink-0">
          <span className="text-[#e0b86e] font-bold">
            Hazine: {treasury.toLocaleString('tr-TR')} Altın
          </span>
          <span className="text-[#5d5243]" aria-hidden="true">
            ·
          </span>
          <span className="text-[#f3ead7] font-bold">
            Miras: {availableLegacy.toFixed(1)}{' '}
            <span className="text-emerald-300 font-semibold">
              (+{monthlyLegacyGain.toFixed(1)}/ay)
            </span>
          </span>
          <span className="text-[#5d5243]" aria-hidden="true">
            ·
          </span>
          <span className="text-[#cfc3ae]">
            Toplam Kurum: {totalTiers}/{maxTotalTiers}
          </span>
        </div>
      </div>

      {/* Featured Capital Development Centerpiece + 2x2 Oil-Painted Institution Pillars */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {/* Featured Full-Width Capital Development Card */}
        <section
          data-testid="perm-invest-card-capital"
          className="group md:col-span-2 rounded-xl bg-[#16110c] border border-[#c89d54]/45 overflow-hidden flex flex-col"
        >
          {/* Oil Painting Panorama Header */}
          <div className="relative h-32 sm:h-36 w-full overflow-hidden bg-gradient-to-br from-[#2d2113] via-[#1c140c] to-[#16110c] border-b border-[#c89d54]/25">
            {!failedImages.capital && (
              <img
                src={investCapitalCityImg}
                alt="Gün batımında imparatorluk başkenti yağlı boya tablosu"
                loading="eager"
                onError={() =>
                  setFailedImages((prev) => ({ ...prev, capital: true }))
                }
                className="w-full h-full object-cover object-center transition-transform duration-700 group-hover:scale-[1.03]"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#16110c] via-[#16110c]/40 to-black/15" />

            <div className="absolute inset-x-0 bottom-0 px-3.5 sm:px-4 pb-2.5 pt-6 flex flex-col sm:flex-row sm:items-end justify-between gap-1.5">
              <div className="flex items-center gap-2 min-w-0">
                <Crown className="w-4 h-4 text-[#e8c27a] shrink-0 drop-shadow" />
                <h4 className="font-display font-bold text-sm sm:text-base text-[#fbf4e4] truncate drop-shadow">
                  {displayCapitalTitle}
                </h4>
              </div>
              <div className="flex items-center gap-2 text-xs font-mono-num tabular-nums shrink-0 drop-shadow">
                {typeof capitalLevel === 'number' && (
                  <>
                    <span className="text-[#e6dac3] font-semibold">
                      Başkent Sv. {capitalLevel}/10
                    </span>
                    <span className="text-[#8a7a61]" aria-hidden="true">
                      ·
                    </span>
                  </>
                )}
                <span className="font-bold text-[#f0ca7d] whitespace-nowrap">
                  Sv. {capitalCost.currentTier} / {capitalCost.maxTier}
                </span>
              </div>
            </div>
          </div>

          <div className="p-3.5 sm:p-4 flex flex-col gap-2.5">
            <p className="text-xs text-[#b7aa93] leading-relaxed">
              Başkentinizi imar ederek aylık miras gelirini, ulusal vergi ve üretimi, bilim tavanını ve başkent nüfusunu kalıcı güçlendirir.
            </p>

            {/* 10-Segment Antique Gold Tier Bar */}
            <div
              className="grid grid-cols-10 gap-1"
              aria-label={`${displayCapitalTitle} seviye ${capitalCost.currentTier}/${capitalCost.maxTier}`}
            >
              {Array.from({ length: capitalCost.maxTier }).map((_, idx) => (
                <span
                  key={idx}
                  className={`h-1.5 rounded-[2px] transition-colors ${
                    idx < capitalCost.currentTier ? 'bg-[#e0b86e]' : 'bg-[#2b231b]'
                  }`}
                />
              ))}
            </div>

            {/* Two-Column Interior Footer on Desktop */}
            <div className="pt-2 border-t border-[#c89d54]/15 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-col gap-1 text-xs font-mono-num tabular-nums min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="text-[#9e917c]">Aktif Etki:</span>
                  <span className="text-[#f0e6d2] font-semibold">
                    {capitalCost.currentTier > 0
                      ? `+${(capitalCost.currentTier * 0.5).toFixed(1)}/ay Miras · +%${(capitalCost.currentTier * 1.5).toFixed(1)} Vergi & Üretim · +${capitalCost.currentTier * 5} Bilim Tavanı`
                      : 'Henüz başkent yatırımı yok'}
                  </span>
                </div>
                {!capitalIsMaxed && (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="text-[#9e917c]">Sonraki Kademe:</span>
                    <span className="text-emerald-300 font-semibold">
                      +0.5/ay Miras · +%1.5 Vergi & Üretim · +5 Bilim Tavanı · +4 Başkent Üretimi
                    </span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between md:justify-end gap-3 shrink-0">
                <div className="text-xs font-mono-num tabular-nums text-left md:text-right">
                  {capitalIsMaxed ? (
                    <span className="text-emerald-300 font-semibold">
                      Azami Kademe Tamamlandı
                    </span>
                  ) : (
                    <div className="flex flex-col">
                      <span className="text-[#cfc3ae] whitespace-nowrap">
                        <span
                          className={
                            capitalHasGold
                              ? 'text-[#e0b86e] font-bold'
                              : 'text-rose-300 font-bold'
                          }
                        >
                          {capitalCost.goldCost.toLocaleString('tr-TR')} Altın
                        </span>
                        <span className="text-[#5d5243] mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        <span
                          className={
                            capitalHasLegacy
                              ? 'text-[#f3ead7] font-bold'
                              : 'text-rose-300 font-bold'
                          }
                        >
                          {capitalCost.legacyCost} Miras
                        </span>
                      </span>
                      {capitalMissingText && (
                        <span className="text-[11px] text-rose-300/90 mt-0.5">
                          {capitalMissingText}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  data-testid="perm-invest-capital"
                  disabled={!canUpgradeCapital}
                  onClick={() => {
                    if (!canUpgradeCapital || !onInvestInCapitalDevelopment) return;
                    sound.playClick();
                    onInvestInCapitalDevelopment();
                  }}
                  className={`min-h-[38px] px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                    capitalIsMaxed
                      ? 'bg-[#211c16] text-emerald-300/80 border border-emerald-500/25 cursor-default'
                      : canUpgradeCapital
                      ? 'bg-[#c89d54] hover:bg-[#d8ae64] text-[#14100c] cursor-pointer'
                      : 'bg-[#231d17] text-[#7f7463] border border-[#3a3126] cursor-not-allowed'
                  }`}
                >
                  {capitalIsMaxed
                    ? 'Azami'
                    : `Kademe ${capitalCost.currentTier + 1} Yükselt`}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 4 Permanent Institution Pillars (2x2 Grid with Oil Paintings) */}
        {pillars.map((item) => {
          const isMaxed = item.tier >= item.maxTier;
          const hasGold = treasury >= item.goldCost;
          const hasLegacy = availableLegacy >= item.legacyCost;
          const canUpgrade =
            !isMaxed && hasGold && hasLegacy && Boolean(item.onUpgrade);

          let missingText: string | null = null;
          if (!isMaxed) {
            if (!hasGold && !hasLegacy) {
              missingText = 'Altın ve Miras yetersiz';
            } else if (!hasGold) {
              missingText = `${(item.goldCost - treasury).toLocaleString('tr-TR')} Altın eksik`;
            } else if (!hasLegacy) {
              missingText = `${Math.ceil(item.legacyCost - availableLegacy)} Miras eksik`;
            }
          }

          return (
            <section
              key={item.id}
              data-testid={`perm-invest-card-${item.id}`}
              className="group rounded-xl bg-[#130f0c] border border-[#c89d54]/25 overflow-hidden flex flex-col"
            >
              {/* Oil Painting Card Header */}
              <div
                className={`relative h-28 w-full overflow-hidden bg-gradient-to-br ${item.fallbackGradient} border-b border-[#c89d54]/20`}
              >
                {!failedImages[item.id] && (
                  <img
                    src={item.artworkSrc}
                    alt={item.artworkAlt}
                    loading="eager"
                    onError={() =>
                      setFailedImages((prev) => ({ ...prev, [item.id]: true }))
                    }
                    className={`w-full h-full object-cover object-center transition-transform duration-700 ${
                      item.artworkClassName ?? 'group-hover:scale-[1.04]'
                    }`}
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#130f0c] via-[#130f0c]/40 to-black/10" />

                <div className="absolute inset-x-0 bottom-0 px-3.5 pb-2 pt-5 flex items-end justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {item.icon}
                    <h4 className="font-display font-bold text-sm text-[#fbf4e4] truncate drop-shadow">
                      {item.title}
                    </h4>
                  </div>
                  <span className="text-xs font-mono-num tabular-nums font-bold text-[#f0ca7d] whitespace-nowrap shrink-0 drop-shadow">
                    Sv. {item.tier} / {item.maxTier}
                  </span>
                </div>
              </div>

              {/* Card Body */}
              <div className="p-3.5 flex flex-col justify-between gap-2.5 flex-1">
                <div className="space-y-2">
                  <p className="text-xs text-[#b7aa93] leading-relaxed">
                    {item.subtitle}
                  </p>

                  {/* 10-Segment Tier Bar */}
                  <div
                    className="grid grid-cols-10 gap-1"
                    aria-label={`${item.title} seviye ${item.tier}/${item.maxTier}`}
                  >
                    {Array.from({ length: item.maxTier }).map((_, idx) => (
                      <span
                        key={idx}
                        className={`h-1.5 rounded-[2px] transition-colors ${
                          idx < item.tier ? 'bg-[#d8b066]' : 'bg-[#2b231b]'
                        }`}
                      />
                    ))}
                  </div>

                  {/* Current vs Next-Tier Bonuses */}
                  <div className="pt-1 flex flex-col gap-1 text-xs font-mono-num tabular-nums">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#9e917c]">Aktif Etki</span>
                      <span className="text-[#f0e6d2] font-semibold text-right">
                        {item.tier > 0 ? item.currentSummary : 'Henüz yatırım yok'}
                      </span>
                    </div>
                    {!isMaxed && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#9e917c]">Sonraki Kademe</span>
                        <span className="text-emerald-300 font-semibold text-right">
                          {item.nextDelta}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Action Row */}
                <div className="pt-2 border-t border-[#c89d54]/15 flex items-center justify-between gap-2">
                  <div className="text-xs font-mono-num tabular-nums min-w-0">
                    {isMaxed ? (
                      <span className="text-emerald-300 font-semibold">
                        Azami Kademe Tamamlandı
                      </span>
                    ) : (
                      <div className="flex flex-col">
                        <span className="text-[#cfc3ae]">
                          <span
                            className={
                              hasGold
                                ? 'text-[#e0b86e] font-bold'
                                : 'text-rose-300 font-bold'
                            }
                          >
                            {item.goldCost.toLocaleString('tr-TR')} Altın
                          </span>
                          <span className="text-[#5d5243] mx-1.5" aria-hidden="true">
                            ·
                          </span>
                          <span
                            className={
                              hasLegacy
                                ? 'text-[#f3ead7] font-bold'
                                : 'text-rose-300 font-bold'
                            }
                          >
                            {item.legacyCost} Miras
                          </span>
                        </span>
                        {missingText && (
                          <span className="text-[11px] text-rose-300/90 mt-0.5">
                            {missingText}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    data-testid={item.testId}
                    disabled={!canUpgrade}
                    onClick={() => {
                      if (!canUpgrade || !item.onUpgrade) return;
                      sound.playClick();
                      item.onUpgrade();
                    }}
                    className={`min-h-[38px] px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                      isMaxed
                        ? 'bg-[#211c16] text-emerald-300/80 border border-emerald-500/25 cursor-default'
                        : canUpgrade
                        ? 'bg-[#c89d54] hover:bg-[#d8ae64] text-[#14100c] cursor-pointer'
                        : 'bg-[#231d17] text-[#7f7463] border border-[#3a3126] cursor-not-allowed'
                    }`}
                  >
                    {isMaxed ? 'Azami' : `Kademe ${item.tier + 1} Yükselt`}
                  </button>
                </div>
              </div>
            </section>
          );
        })}
      </div>

      {/* Cumulative National Summary + Full-Screen Legacy Hall Shortcut */}
      <div className="pt-2.5 border-t border-[#c89d54]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="text-xs text-[#b7aa93] font-mono-num tabular-nums flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="inline-flex items-center gap-1 text-[#e0b86e] font-semibold">
            <Shield className="w-3.5 h-3.5 shrink-0" />
            <span>Toplam Katkı:</span>
          </span>
          <span className="text-[#f0e6d2]">
            Vergi +%{legMods.taxEfficiencyBonusPct.toFixed(1)}
          </span>
          <span className="text-[#5d5243]" aria-hidden="true">·</span>
          <span className="text-[#f0e6d2]">
            Bilim +{legMods.monthlyResearchBonus.toFixed(1)}/ay
          </span>
          <span className="text-[#5d5243]" aria-hidden="true">·</span>
          <span className="text-[#f0e6d2]">
            Saldırı/Savunma +%{Math.round(legMods.combatAttackDelta * 100)}
          </span>
          <span className="text-[#5d5243]" aria-hidden="true">·</span>
          <span className="text-[#f0e6d2]">
            Ordu Bakımı -%{Math.round((1 - legMods.armyUpkeepMult) * 100)}
          </span>
        </div>

        {onOpenLegacyModal && (
          <button
            type="button"
            data-testid="open-fullscreen-legacy-from-investments-btn"
            onClick={() => {
              sound.playClick();
              onOpenLegacyModal();
            }}
            className="min-h-[38px] px-4 py-2 rounded-lg bg-[#221b13] hover:bg-[#2d2318] border border-[#c89d54]/50 text-[#e0b86e] text-xs font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Landmark className="w-3.5 h-3.5 shrink-0" />
            <span>Medeniyet Mirası Salonu</span>
          </button>
        )}
      </div>
    </div>
  );
};
