import React, { useState } from 'react';
import {
  AlertTriangle,
  Coins,
  Crown,
  Eye,
  FlaskConical,
  Hammer,
  Landmark,
  Scale,
  Shield,
  Swords,
  Truck,
} from 'lucide-react';
import { Nation, Territory } from '../../../types/game';
import {
  computeCapitalInvestmentCost,
  computeCivilizationLegacyModifiers,
  computeConstructionOfficeInvestmentCost,
  computeJusticePalaceInvestmentCost,
  computeLogisticsInvestmentCost,
  computeMilitaryAcademyInvestmentCost,
  computeNationCrimeProfile,
  computeNationalTaxInfrastructureCost,
  computeResearchAcademyInvestmentCost,
  getNationLegacyPoints,
} from '../../../engine/civilizationLegacyEngine';
import {
  computeNationConstructionCapacity,
  MAX_CONSTRUCTION_SITES,
} from '../../../engine/energyAndConstructionEngine';
import { sound } from '../../../utils/soundEngine';
import { INVESTMENT_ARTWORK_ASSETS } from '../../../assets/aoh3MediaCatalog';

interface NationPermanentInvestmentsTabProps {
  nation: Nation;
  territories?: Record<string, Territory>;
  monthlyLegacyGain: number;
  crimeGoldLoss?: number;
  capitalName?: string;
  /** @deprecated Investment title no longer shows the research-era capital level. */
  capitalLevel?: number;
  /** Single-column Council drawer mode vs multi-column wide mode */
  compactLayout?: boolean;
  /** True when inspecting a foreign country's investments */
  readOnly?: boolean;
  onUpgradeNationalTaxInfrastructure?: () => void;
  onInvestInResearchAcademy?: () => void;
  onInvestInMilitaryAcademy?: () => void;
  onInvestInLogisticsMobilization?: () => void;
  onInvestInCapitalDevelopment?: () => void;
  onInvestInJusticePalace?: () => void;
  onInvestInConstructionOffice?: () => void;
  onOpenLegacyModal?: () => void;
}

interface InvestmentRowConfig {
  id: 'capital' | 'justice' | 'tax' | 'research' | 'military' | 'logistics' | 'construction';
  cardTestId: string;
  btnTestId: string;
  title: string;
  icon: React.ReactNode;
  artworkSrc: string;
  artworkAlt: string;
  fallbackGradient: string;
  tier: number;
  maxTier: number;
  goldCost: number;
  legacyCost: number;
  activeEffect: string;
  nextDelta: string;
  expandableByTech?: boolean;
  featured?: boolean;
  onUpgrade?: () => void;
}

export const NationPermanentInvestmentsTab: React.FC<
  NationPermanentInvestmentsTabProps
> = ({
  nation,
  territories = {},
  monthlyLegacyGain,
  crimeGoldLoss,
  capitalName,
  compactLayout = false,
  readOnly = false,
  onUpgradeNationalTaxInfrastructure,
  onInvestInResearchAcademy,
  onInvestInMilitaryAcademy,
  onInvestInLogisticsMobilization,
  onInvestInCapitalDevelopment,
  onInvestInJusticePalace,
  onInvestInConstructionOffice,
  onOpenLegacyModal,
}) => {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const availableLegacy = getNationLegacyPoints(nation);
  const treasury = Math.floor(nation.treasury || 0);
  const legMods = computeCivilizationLegacyModifiers(nation);
  const crimeProfile = computeNationCrimeProfile(nation, territories);

  const capitalCost = computeCapitalInvestmentCost(nation);
  const justiceCost = computeJusticePalaceInvestmentCost(nation);
  const taxCost = computeNationalTaxInfrastructureCost(nation);
  const researchCost = computeResearchAcademyInvestmentCost(nation);
  const militaryCost = computeMilitaryAcademyInvestmentCost(nation);
  const logisticsCost = computeLogisticsInvestmentCost(nation);
  const constructionCost = computeConstructionOfficeInvestmentCost(nation);
  const constructionCap = computeNationConstructionCapacity(nation, territories);

  // Capital investment tier is already shown on the card badge (`tier/maxTier`) and the
  // upgrade button; repeating the unrelated research-era capital level as "(Sv.X)" in the
  // title read as a wrong investment level, so the title only names the capital.
  const displayCapitalTitle =
    capitalName && capitalName !== '—'
      ? `Başkent · ${capitalName}`
      : 'Başkent Gelişimi';

  const rows: InvestmentRowConfig[] = [
    {
      id: 'capital',
      cardTestId: 'perm-invest-card-capital',
      btnTestId: 'perm-invest-capital',
      title: displayCapitalTitle,
      icon: <Crown className="w-3.5 h-3.5 text-[#e8c27a] shrink-0" />,
      artworkSrc: INVESTMENT_ARTWORK_ASSETS.capitalCity,
      artworkAlt: 'Başkent imarı',
      fallbackGradient: 'from-[#2d2113] to-[#16110c]',
      tier: capitalCost.currentTier,
      maxTier: capitalCost.maxTier,
      goldCost: capitalCost.goldCost,
      legacyCost: capitalCost.legacyCost,
      activeEffect:
        capitalCost.currentTier > 0
          ? `+${(capitalCost.currentTier * 0.5).toFixed(1)}/ay Miras · +%${(capitalCost.currentTier * 0.8).toFixed(1)} Vergi · +${capitalCost.currentTier} Azami Bina`
          : 'Miras, vergi, tavan ve bina üst sınırı',
      nextDelta: '+0.5/ay Miras · +%0.8 Vergi · +5 Tavan · +1 Azami Bina',
      expandableByTech: true,
      featured: true,
      onUpgrade: readOnly ? undefined : onInvestInCapitalDevelopment,
    },
    {
      id: 'justice',
      cardTestId: 'perm-invest-card-justice',
      btnTestId: 'perm-invest-justice',
      title: 'Adalet Sarayı',
      icon: <Scale className="w-3.5 h-3.5 text-amber-300 shrink-0" />,
      artworkSrc: INVESTMENT_ARTWORK_ASSETS.justicePalace,
      artworkAlt: 'Adalet Sarayı yağlı boya',
      fallbackGradient: 'from-[#2c2214] to-[#15100c]',
      tier: justiceCost.currentTier,
      maxTier: justiceCost.maxTier,
      goldCost: justiceCost.goldCost,
      legacyCost: justiceCost.legacyCost,
      activeEffect:
        justiceCost.currentTier > 0
          ? `-%${crimeProfile.justiceReductionPct.toFixed(1)} Suç Oranı · Huzur & Hukuk`
          : 'Suç oranını düşürür, ekonomiyi korur',
      nextDelta: '-%2.8 Suç · +1.5 İstikrar',
      expandableByTech: true,
      featured: true,
      onUpgrade: readOnly ? undefined : onInvestInJusticePalace,
    },
    {
      id: 'tax',
      cardTestId: 'perm-invest-card-tax',
      btnTestId: 'perm-invest-tax',
      title: 'Vergi & Maliye',
      icon: <Coins className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />,
      artworkSrc: INVESTMENT_ARTWORK_ASSETS.taxTreasury,
      artworkAlt: 'İmparatorluk hazinesi',
      fallbackGradient: 'from-[#2a1f12] to-[#130f0c]',
      tier: taxCost.currentTier,
      maxTier: taxCost.maxTier,
      goldCost: taxCost.goldCost,
      legacyCost: taxCost.legacyCost,
      activeEffect:
        taxCost.currentTier > 0
          ? `+%${(taxCost.currentTier * 1.2).toFixed(1)} Vergi · +%${(taxCost.currentTier * 1.0).toFixed(1)} Üretim`
          : 'Vergi tahsilatı ve üretim',
      nextDelta: '+%1.2 Vergi · +%1.0 Üretim',
      onUpgrade: readOnly ? undefined : onUpgradeNationalTaxInfrastructure,
    },
    {
      id: 'research',
      cardTestId: 'perm-invest-card-research',
      btnTestId: 'perm-invest-research',
      title: 'Bilim Akademisi',
      icon: <FlaskConical className="w-3.5 h-3.5 text-sky-300 shrink-0" />,
      artworkSrc: INVESTMENT_ARTWORK_ASSETS.scienceAcademy,
      artworkAlt: 'Bilim akademisi',
      fallbackGradient: 'from-[#142030] to-[#130f0c]',
      tier: researchCost.currentTier,
      maxTier: researchCost.maxTier,
      goldCost: researchCost.goldCost,
      legacyCost: researchCost.legacyCost,
      activeEffect:
        researchCost.currentTier > 0
          ? `+${(researchCost.currentTier * 3.5).toFixed(1)}/ay Bilim · +${researchCost.currentTier * 6} Tavan`
          : 'Aylık araştırma ve bilim tavanı',
      nextDelta: '+3.5/ay Bilim · +6 Tavan',
      onUpgrade: readOnly ? undefined : onInvestInResearchAcademy,
    },
    {
      id: 'military',
      cardTestId: 'perm-invest-card-military',
      btnTestId: 'perm-invest-military',
      title: 'Askerî Akademi',
      icon: <Swords className="w-3.5 h-3.5 text-rose-300 shrink-0" />,
      artworkSrc: INVESTMENT_ARTWORK_ASSETS.militaryAcademy,
      artworkAlt: 'Askerî akademi',
      fallbackGradient: 'from-[#2d1614] to-[#130f0c]',
      tier: militaryCost.currentTier,
      maxTier: militaryCost.maxTier,
      goldCost: militaryCost.goldCost,
      legacyCost: militaryCost.legacyCost,
      activeEffect:
        militaryCost.currentTier > 0
          ? `+%${militaryCost.currentTier * 3} Saldırı · +%${militaryCost.currentTier * 3} Savunma`
          : 'Subay talimi ve muharebe gücü',
      nextDelta: '+%3 Saldırı · +%3 Savunma',
      expandableByTech: true,
      onUpgrade: readOnly ? undefined : onInvestInMilitaryAcademy,
    },
    {
      id: 'logistics',
      cardTestId: 'perm-invest-card-logistics',
      btnTestId: 'perm-invest-logistics',
      title: 'Lojistik & İkmal',
      icon: <Truck className="w-3.5 h-3.5 text-emerald-300 shrink-0" />,
      artworkSrc: INVESTMENT_ARTWORK_ASSETS.logisticsSupply,
      artworkAlt: 'Lojistik kurumu',
      fallbackGradient: 'from-[#16261a] to-[#130f0c]',
      tier: logisticsCost.currentTier,
      maxTier: logisticsCost.maxTier,
      goldCost: logisticsCost.goldCost,
      legacyCost: logisticsCost.legacyCost,
      activeEffect:
        logisticsCost.currentTier > 0
          ? `+%${logisticsCost.currentTier * 4} İnsan Gücü · -%${(logisticsCost.currentTier * 2.5).toFixed(1)} Bakım`
          : 'İnsan gücü artışı ve ordu bakımı',
      nextDelta: '+%4 İnsan Gücü · -%2.5 Bakım',
      expandableByTech: true,
      onUpgrade: readOnly ? undefined : onInvestInLogisticsMobilization,
    },
    {
      id: 'construction',
      cardTestId: 'perm-invest-card-construction',
      btnTestId: 'perm-invest-construction',
      title: 'Şantiye Teşkilatı',
      icon: <Hammer className="w-3.5 h-3.5 text-amber-300 shrink-0" />,
      artworkSrc: INVESTMENT_ARTWORK_ASSETS.constructionOffice,
      artworkAlt: 'Şantiye teşkilatı',
      fallbackGradient: 'from-[#2b1f14] to-[#130f0c]',
      tier: constructionCost.currentTier,
      maxTier: constructionCost.maxTier,
      goldCost: constructionCost.goldCost,
      legacyCost: constructionCost.legacyCost,
      activeEffect:
        constructionCost.currentTier > 0
          ? `Şantiye ${constructionCap.activeCount}/${constructionCap.maxConcurrent} (+${constructionCost.currentTier} Teşkilat · Azami ${MAX_CONSTRUCTION_SITES})`
          : `Şantiye ${constructionCap.activeCount}/${constructionCap.maxConcurrent} · Azami ${MAX_CONSTRUCTION_SITES}`,
      nextDelta: '+1 Eşzamanlı Şantiye',
      expandableByTech: true,
      onUpgrade: readOnly ? undefined : onInvestInConstructionOffice,
    },
  ];

  const totalTiers =
    capitalCost.currentTier +
    justiceCost.currentTier +
    taxCost.currentTier +
    researchCost.currentTier +
    militaryCost.currentTier +
    logisticsCost.currentTier +
    constructionCost.currentTier;
  const maxTotalTiers =
    capitalCost.maxTier +
    justiceCost.maxTier +
    taxCost.maxTier +
    researchCost.maxTier +
    militaryCost.maxTier +
    logisticsCost.maxTier +
    constructionCost.maxTier;

  const crimeSeverityClass =
    crimeProfile.crimeRatePct <= 4
      ? 'border-emerald-500/35 bg-emerald-950/25 text-emerald-300'
      : crimeProfile.crimeRatePct <= 14
      ? 'border-amber-500/40 bg-amber-950/25 text-amber-300'
      : 'border-rose-500/45 bg-rose-950/30 text-rose-300';

  return (
    <div
      data-testid="nation-permanent-investments-tab"
      className="space-y-1.5"
    >
      {/* Slim Single-Line Resource Strip (or Foreign State Read-Only Header) */}
      <div className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1 px-2.5 py-1.5 rounded-lg bg-[#120e0b] border border-[#c89d54]/25 text-[11px] font-mono-num tabular-nums">
        {readOnly ? (
          <span
            data-testid="foreign-investments-readonly-badge"
            className="inline-flex items-center gap-1.5 text-[#e0b86e] font-bold font-sans"
          >
            <Eye className="w-3.5 h-3.5 shrink-0" />
            <span>Yabancı Devlet Yatırımları (İnceleme)</span>
          </span>
        ) : (
          <>
            <span className="text-[#e0b86e] font-bold">
              {treasury.toLocaleString('tr-TR')} Altın
            </span>
            <span className="text-[#f3ead7] font-bold">
              {availableLegacy.toFixed(1)} Miras{' '}
              <span className="text-emerald-300 font-semibold">
                (+{monthlyLegacyGain.toFixed(1)}/ay)
              </span>
            </span>
          </>
        )}
        <span className="text-[#b7aa93]">
          Kurum {totalTiers}/{maxTotalTiers}
        </span>
      </div>

      {/* Live National Crime Rate & Economic Impact Banner */}
      <div
        data-testid="nation-crime-rate-banner"
        className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-mono-num tabular-nums ${crimeSeverityClass}`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span className="font-sans font-bold text-[#f3ead7]">
            Suç Oranı:
          </span>
          <span className="font-extrabold">
            %{crimeProfile.crimeRatePct.toFixed(1)}
          </span>
          {crimeProfile.justiceReductionPct > 0 && (
            <span className="text-[10px] text-emerald-300 font-semibold">
              (Adalet Sarayı -%{crimeProfile.justiceReductionPct.toFixed(1)})
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 text-[10.5px]">
          <span className="font-bold">
            Ekonomi Etkisi: -%{crimeProfile.crimeEconomyPenaltyPct.toFixed(1)}
          </span>
          {typeof crimeGoldLoss === 'number' && crimeGoldLoss > 0 && !readOnly && (
            <span className="text-rose-300 font-bold">
              (-{crimeGoldLoss.toFixed(0)} A/g)
            </span>
          )}
        </div>
      </div>

      {/* Compact AoH3 Institution Rows — Landscape & Mobile Friendly */}
      <div
        className={
          compactLayout
            ? 'flex flex-col gap-1.5'
            : 'grid grid-cols-1 md:grid-cols-2 [@media(max-height:540px)_and_(orientation:landscape)]:grid-cols-2 gap-1.5'
        }
      >
        {rows.map((item) => {
          const isMaxed = item.tier >= item.maxTier;
          const hasGold = treasury >= item.goldCost;
          const hasLegacy = availableLegacy >= item.legacyCost;
          const canUpgrade =
            !readOnly &&
            !isMaxed &&
            hasGold &&
            hasLegacy &&
            Boolean(item.onUpgrade);
          const progressPct = Math.min(
            100,
            Math.round((item.tier / Math.max(1, item.maxTier)) * 100)
          );

          return (
            <section
              key={item.id}
              data-testid={item.cardTestId}
              className={`rounded-xl px-2 py-1.5 border flex items-center gap-2 transition-colors ${
                item.featured
                  ? 'bg-[#18120c] border-[#c89d54]/45'
                  : 'bg-[#130f0c] border-[#c89d54]/25'
              }`}
            >
              {/* Oil-Painted Thumbnail */}
              <div
                className={`relative w-10 h-10 sm:w-11 sm:h-11 rounded-lg overflow-hidden shrink-0 bg-gradient-to-br ${item.fallbackGradient} border border-[#c89d54]/40`}
              >
                {!failedImages[item.id] ? (
                  <img
                    src={item.artworkSrc}
                    alt={item.artworkAlt}
                    loading="lazy"
                    onError={() =>
                      setFailedImages((prev) => ({ ...prev, [item.id]: true }))
                    }
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    {item.icon}
                  </div>
                )}
                <span className="absolute bottom-0 inset-x-0 bg-black/75 text-[9px] font-mono-num font-bold text-[#f0ca7d] text-center leading-tight py-[1px]">
                  {item.tier}/{item.maxTier}
                </span>
              </div>

              {/* Title + Dynamic Progress Bar + Single-Line Bonus */}
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {item.icon}
                    <h4 className="font-display font-bold text-xs text-[#fbf4e4] truncate">
                      {item.title}
                    </h4>
                  </div>
                  <div
                    className="hidden sm:block w-16 h-1.5 rounded-full bg-[#2c241b] overflow-hidden shrink-0"
                    aria-label={`${item.title} seviye ${item.tier}/${item.maxTier}`}
                  >
                    <div
                      className="h-full bg-[#e0b86e] transition-all"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>

                <div className="text-[10.5px] font-mono-num leading-snug break-words">
                  <span className="text-[#ded2bd]">{item.activeEffect}</span>
                  {!readOnly && !isMaxed && (
                    <>
                      <span className="text-[#8e7f68] mx-1">→</span>
                      <span className="text-emerald-300 font-semibold">
                        {item.nextDelta}
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* Read-Only Foreign State Tier Pill OR Player Upgrade Button */}
              {readOnly ? (
                <div
                  data-testid={`foreign-invest-tier-${item.id}`}
                  className={`min-h-[38px] px-2.5 py-1 rounded-lg text-right font-mono-num tabular-nums shrink-0 flex flex-col items-end justify-center leading-tight border ${
                    item.tier > 0
                      ? 'bg-[#211a11] border-[#e0b86e]/45 text-[#f0ca7d]'
                      : 'bg-[#17130f] border-[#342b21] text-[#8d806d]'
                  }`}
                >
                  <span className="text-[11px] font-extrabold">
                    Sv. {item.tier}
                  </span>
                  <span className="text-[9px] text-[#b7aa93]">
                    Azami {item.maxTier}
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  data-testid={item.btnTestId}
                  disabled={!canUpgrade}
                  onClick={() => {
                    if (!canUpgrade || !item.onUpgrade) return;
                    sound.playClick();
                    item.onUpgrade();
                  }}
                  title={
                    isMaxed && item.expandableByTech && item.maxTier < 20
                      ? 'Teknoloji Avantaj Puanı ile azami seviyeyi 20 kademeye kadar yükseltebilirsiniz.'
                      : undefined
                  }
                  className={`min-h-[42px] px-2.5 py-1 rounded-lg text-right font-mono-num tabular-nums shrink-0 flex flex-col items-end justify-center leading-tight transition-colors ${
                    isMaxed
                      ? 'bg-[#211c16] text-emerald-300/85 border border-emerald-500/25 cursor-default text-[10px] font-bold px-2.5'
                      : canUpgrade
                      ? 'bg-gradient-to-b from-[#d8ae64] to-[#b98c42] hover:brightness-105 text-[#14100c] border border-[#f0d394]/60 shadow cursor-pointer'
                      : 'bg-[#1e1813] text-[#8d806d] border border-[#382f24] cursor-not-allowed'
                  }`}
                >
                  {isMaxed ? (
                    <>
                      <span>Azami</span>
                      {item.expandableByTech && item.maxTier < 20 && (
                        <span className="text-[8.5px] font-sans text-amber-300/80">
                          Teknoloji +2
                        </span>
                      )}
                    </>
                  ) : (
                    <>
                      <span className="text-[10.5px] font-extrabold whitespace-nowrap">
                        <span
                          className={!canUpgrade && !hasGold ? 'text-rose-300' : ''}
                        >
                          {item.goldCost.toLocaleString('tr-TR')}A
                        </span>
                        <span className="opacity-60 mx-0.5">·</span>
                        <span
                          className={
                            !canUpgrade && !hasLegacy ? 'text-rose-300' : ''
                          }
                        >
                          {item.legacyCost}M
                        </span>
                      </span>
                      <span
                        className={`text-[9.5px] font-sans font-bold ${
                          canUpgrade ? 'text-[#241a0d]' : 'text-[#736756]'
                        }`}
                      >
                        Sv.{item.tier + 1} Yükselt
                      </span>
                    </>
                  )}
                </button>
              )}
            </section>
          );
        })}
      </div>

      {/* Compact Footer Strip + Fullscreen Legacy Hall Button */}
      <div className="pt-1.5 pb-1 border-t border-[#c89d54]/20 flex flex-wrap items-center justify-between gap-2">
        <div className="text-[10.5px] text-[#b7aa93] font-mono-num tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="inline-flex items-center gap-1 text-[#e0b86e] font-semibold">
            <Shield className="w-3 h-3 shrink-0" />
            <span>Toplam:</span>
          </span>
          <span className="text-[#f0e6d2]">
            Vergi +%{legMods.taxEfficiencyBonusPct.toFixed(1)}
          </span>
          <span className="text-[#5d5243]">·</span>
          <span className="text-[#f0e6d2]">
            Bilim +{legMods.monthlyResearchBonus.toFixed(1)}/ay
          </span>
          <span className="text-[#5d5243]">·</span>
          <span className="text-[#f0e6d2]">
            Ordu +%{Math.round(legMods.combatAttackDelta * 100)}
          </span>
          <span className="text-[#5d5243]">·</span>
          <span className="text-amber-300">
            Suç -%{crimeProfile.justiceReductionPct.toFixed(1)}
          </span>
        </div>

        {!readOnly && onOpenLegacyModal && (
          <button
            type="button"
            data-testid="open-fullscreen-legacy-from-investments-btn"
            onClick={() => {
              sound.playClick();
              onOpenLegacyModal();
            }}
            className="min-h-[36px] px-3 py-1 rounded-lg bg-[#221b13] hover:bg-[#2d2318] border border-[#c89d54]/50 text-[#e0b86e] text-[11px] font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Landmark className="w-3.5 h-3.5 shrink-0" />
            <span>Medeniyet Mirası</span>
          </button>
        )}
      </div>
    </div>
  );
};
