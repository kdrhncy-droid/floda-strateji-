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
import { INVESTMENT_ARTWORK_ASSETS } from '../../../assets/aoh3MediaCatalog';

interface NationPermanentInvestmentsTabProps {
  nation: Nation;
  monthlyLegacyGain: number;
  capitalName?: string;
  capitalLevel?: number;
  /** Single-column Council drawer mode vs multi-column wide mode */
  compactLayout?: boolean;
  onUpgradeNationalTaxInfrastructure?: () => void;
  onInvestInResearchAcademy?: () => void;
  onInvestInMilitaryAcademy?: () => void;
  onInvestInLogisticsMobilization?: () => void;
  onInvestInCapitalDevelopment?: () => void;
  onOpenLegacyModal?: () => void;
}

interface InvestmentRowConfig {
  id: 'capital' | 'tax' | 'research' | 'military' | 'logistics';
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
  featured?: boolean;
  onUpgrade?: () => void;
}

export const NationPermanentInvestmentsTab: React.FC<
  NationPermanentInvestmentsTabProps
> = ({
  nation,
  monthlyLegacyGain,
  capitalName,
  capitalLevel,
  compactLayout = false,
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

  const displayCapitalTitle =
    capitalName && capitalName !== '—'
      ? `Başkent · ${capitalName}${typeof capitalLevel === 'number' ? ` (Sv.${capitalLevel})` : ''}`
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
          ? `+${(capitalCost.currentTier * 0.5).toFixed(1)}/ay Miras · +%${(capitalCost.currentTier * 1.5).toFixed(1)} Vergi`
          : 'Miras, vergi ve bilim tavanı',
      nextDelta: '+0.5/ay Miras · +%1.5 Vergi · +5 Tavan',
      featured: true,
      onUpgrade: onInvestInCapitalDevelopment,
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
          ? `+%${(taxCost.currentTier * 2.5).toFixed(1)} Vergi · +%${taxCost.currentTier * 2} Üretim`
          : 'Vergi tahsilatı ve üretim',
      nextDelta: '+%2.5 Vergi · +%2 Üretim',
      onUpgrade: onUpgradeNationalTaxInfrastructure,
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
      onUpgrade: onInvestInResearchAcademy,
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
      onUpgrade: onInvestInMilitaryAcademy,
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

  return (
    <div
      data-testid="nation-permanent-investments-tab"
      className="space-y-2"
    >
      {/* Slim Single-Line Resource Strip */}
      <div className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1 px-2.5 py-1.5 rounded-lg bg-[#120e0b] border border-[#c89d54]/25 text-[11px] font-mono-num tabular-nums">
        <span className="text-[#e0b86e] font-bold">
          {treasury.toLocaleString('tr-TR')} Altın
        </span>
        <span className="text-[#f3ead7] font-bold">
          {availableLegacy.toFixed(1)} Miras{' '}
          <span className="text-emerald-300 font-semibold">
            (+{monthlyLegacyGain.toFixed(1)}/ay)
          </span>
        </span>
        <span className="text-[#b7aa93]">
          Kurum {totalTiers}/{maxTotalTiers}
        </span>
      </div>

      {/* Compact AoH3 Institution Rows — Landscape & Mobile Friendly (Zero Giant Cover Banners) */}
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
            !isMaxed && hasGold && hasLegacy && Boolean(item.onUpgrade);

          return (
            <section
              key={item.id}
              data-testid={item.cardTestId}
              className={`rounded-xl px-2.5 py-2 border flex items-center gap-2.5 transition-colors ${
                item.featured && !compactLayout
                  ? 'md:col-span-2 [@media(max-height:540px)_and_(orientation:landscape)]:col-span-2 bg-[#18120c] border-[#c89d54]/45'
                  : item.featured
                  ? 'bg-[#18120c] border-[#c89d54]/45'
                  : 'bg-[#130f0c] border-[#c89d54]/25'
              }`}
            >
              {/* Compact 44x44 Oil-Painted Thumbnail */}
              <div
                className={`relative w-11 h-11 rounded-lg overflow-hidden shrink-0 bg-gradient-to-br ${item.fallbackGradient} border border-[#c89d54]/35`}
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

              {/* Title + Mini 10-Segment Bar + Single-Line Bonus */}
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {item.icon}
                    <h4 className="font-display font-bold text-xs text-[#fbf4e4] truncate">
                      {item.title}
                    </h4>
                  </div>
                  <div
                    className="hidden xs:grid sm:grid grid-cols-10 gap-[2px] w-16 shrink-0"
                    aria-label={`${item.title} seviye ${item.tier}/${item.maxTier}`}
                  >
                    {Array.from({ length: item.maxTier }).map((_, idx) => (
                      <span
                        key={idx}
                        className={`h-1 rounded-[1px] ${
                          idx < item.tier ? 'bg-[#e0b86e]' : 'bg-[#2c241b]'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <div className="text-[10.5px] font-mono-num leading-tight truncate">
                  <span className="text-[#cfc3ae]">{item.activeEffect}</span>
                  {!isMaxed && (
                    <>
                      <span className="text-[#5d5243] mx-1">→</span>
                      <span className="text-emerald-300 font-semibold">
                        {item.nextDelta}
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* Single Thumb-Friendly Upgrade Button (42px min touch height for Android & iOS) */}
              <button
                type="button"
                data-testid={item.btnTestId}
                disabled={!canUpgrade}
                onClick={() => {
                  if (!canUpgrade || !item.onUpgrade) return;
                  sound.playClick();
                  item.onUpgrade();
                }}
                className={`min-h-[42px] px-2.5 py-1 rounded-lg text-right font-mono-num tabular-nums shrink-0 flex flex-col items-end justify-center leading-tight transition-colors ${
                  isMaxed
                    ? 'bg-[#211c16] text-emerald-300/85 border border-emerald-500/25 cursor-default text-[10.5px] font-bold px-3'
                    : canUpgrade
                    ? 'bg-gradient-to-b from-[#d8ae64] to-[#b98c42] hover:brightness-105 text-[#14100c] border border-[#f0d394]/60 shadow cursor-pointer'
                    : 'bg-[#1e1813] text-[#8d806d] border border-[#382f24] cursor-not-allowed'
                }`}
              >
                {isMaxed ? (
                  <span>Azami</span>
                ) : (
                  <>
                    <span className="text-[10.5px] font-extrabold whitespace-nowrap">
                      <span className={!canUpgrade && !hasGold ? 'text-rose-300' : ''}>
                        {item.goldCost.toLocaleString('tr-TR')}A
                      </span>
                      <span className="opacity-60 mx-0.5">·</span>
                      <span className={!canUpgrade && !hasLegacy ? 'text-rose-300' : ''}>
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
            </section>
          );
        })}
      </div>

      {/* Compact Footer Strip + Fullscreen Legacy Hall Button */}
      <div className="pt-1.5 border-t border-[#c89d54]/20 flex flex-wrap items-center justify-between gap-2">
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
        </div>

        {onOpenLegacyModal && (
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
