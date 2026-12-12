import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { AoH3GlyphSvg } from '../illustrations/AoH3Illustrations';
import { AoH3PaintedEmblem } from '../common/AoH3PaintedEmblem';
import {
  CivilizationLegacyBranch,
  CivilizationLegacyId,
  Nation,
  Territory,
} from '../../types/game';
import {
  CIVILIZATION_LEGACIES,
  CIVILIZATION_LEGACY_MAX_TIER,
  computeCivilizationLegacyModifiers,
  computeNationLegacyBreakdown,
  getCivilizationLegacyTier,
  getNationLegacyPoints,
} from '../../engine/civilizationLegacyEngine';
import { NationFlagCanvasBadge } from '../../map/nationFlagRenderer';
import { useAccessibleDialog } from '../../hooks/useAccessibleDialog';
import { cleanNationName } from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';

import legacyHeroHallImg from '../../assets/images/legacy_hero_hall_1796002571916.jpg';
import legacyBranchAdminImg from '../../assets/images/legacy_branch_admin_1796002573228.jpg';
import legacyBranchEconomyImg from '../../assets/images/legacy_branch_economy_1796002573846.jpg';
import legacyBranchMilitaryImg from '../../assets/images/legacy_branch_military_1796002574598.jpg';
import legacyBranchDiplomacyImg from '../../assets/images/legacy_branch_diplomacy_1796002574540.jpg';

import { TECH_ARTWORK_MAP } from '../drawers/techArtwork';
import { BUILDING_ARTWORK_MAP } from '../drawers/buildingArtwork';
import investLogisticsSupplyImg from '../../assets/images/invest_logistics_supply_1796003930316.jpg';
import investJusticePalaceImg from '../../assets/images/investment_justice_palace_1796085532361.jpg';
import investCapitalCityImg from '../../assets/images/invest_capital_city_1796003926998.jpg';
import investScienceAcademyImg from '../../assets/images/invest_science_academy_1796003929251.jpg';
import bldFoundryWorkshopImg from '../../assets/images/bld_foundry_workshop_1795623059165.jpg';
import investMilitaryAcademyImg from '../../assets/images/invest_military_academy_1796003929750.jpg';
import bldBarracksGarrisonImg from '../../assets/images/bld_barracks_garrison_1795623057346.jpg';

interface LegacyFullscreenModalProps {
  isOpen: boolean;
  playerNation: Nation | undefined;
  territories: Record<string, Territory>;
  onClose: () => void;
  onUnlockCivilizationLegacy: (legacyId: CivilizationLegacyId) => void;
  onOpenPermanentInvestments?: () => void;
}

interface BranchVisualConfig {
  id: CivilizationLegacyBranch;
  title: string;
  shortLabel: string;
  subtitle: string;
  artworkSrc: string;
  artworkAlt: string;
  fallbackGradient: string;
  accentText: string;
  borderAccent: string;
  icon: React.ReactNode;
}

/**
 * 16 Civilization Legacies -> 16 Distinct Full-Composition Oil Paintings!
 * Rendered at full 16:9 aspect ratio (width: 100%, height: 100%) so every painting
 * is completely visible in both landscape (`yatay ekran`) and portrait/desktop.
 */
export const LEGACY_CARD_ARTWORK: Record<
  CivilizationLegacyId,
  { src: string; objectPosition: string }
> = {
  EFFICIENT_INFRASTRUCTURE: {
    src: investLogisticsSupplyImg,
    objectPosition: 'center 52%',
  },
  EFFICIENT_TAXATION: {
    src: legacyBranchAdminImg,
    objectPosition: 'center 46%',
  },
  UNIFIED_BUREAUCRACY: {
    src: investJusticePalaceImg,
    objectPosition: 'center 44%',
  },
  IMPERIAL_PROSPERITY: {
    src: investCapitalCityImg,
    objectPosition: 'center 48%',
  },
  INNOVATION_HUBS: {
    src: investScienceAcademyImg,
    objectPosition: 'center 46%',
  },
  MERCHANT_COUNCIL: {
    src: legacyBranchEconomyImg,
    objectPosition: 'center 48%',
  },
  AGRICULTURAL_REVOLUTION: {
    src: TECH_ARTWORK_MAP.AGRICULTURE.src,
    objectPosition: 'center 50%',
  },
  ECONOMIC_BOOM: {
    src: bldFoundryWorkshopImg,
    objectPosition: 'center 46%',
  },
  CENTRALIZED_COMMAND: {
    src: legacyBranchMilitaryImg,
    objectPosition: 'center 44%',
  },
  IMPERIAL_DOCTRINE: {
    src: TECH_ARTWORK_MAP.ARTILLERY.src,
    objectPosition: 'center 48%',
  },
  VETERAN_GENERALS: {
    src: investMilitaryAcademyImg,
    objectPosition: 'center 46%',
  },
  ARMY_TRADITION: {
    src: bldBarracksGarrisonImg,
    objectPosition: 'center 44%',
  },
  CONQUEST_CLAIMS: {
    src: TECH_ARTWORK_MAP.FORTRESS.src,
    objectPosition: 'center 46%',
  },
  DIPLOMATIC_CORPS: {
    src: legacyBranchDiplomacyImg,
    objectPosition: 'center 45%',
  },
  ALLIANCE_HEGEMONY: {
    src: TECH_ARTWORK_MAP.COURT.src,
    objectPosition: 'center 46%',
  },
  DIPLOMATIC_DETENTE: {
    src: legacyHeroHallImg,
    objectPosition: 'center 48%',
  },
  ENERGY_SOVEREIGNTY: { src: BUILDING_ARTWORK_MAP.fusionReactor.src, objectPosition: 'center 48%' },
  INDUSTRIAL_SYNERGY: { src: BUILDING_ARTWORK_MAP.industrialComplex.src, objectPosition: 'center 48%' },
  ELITE_CORPS_TRADITION: { src: BUILDING_ARTWORK_MAP.airDefenseComplex.src, objectPosition: 'center 46%' },
  CULTURAL_SOFT_POWER: { src: BUILDING_ARTWORK_MAP.researchCenter.src, objectPosition: 'center 46%' },
};

const BRANCH_CONFIGS: BranchVisualConfig[] = [
  {
    id: 'ADMINISTRATION',
    title: 'İdari Miras',
    shortLabel: 'İdari',
    subtitle: 'Bayındırlık, bürokrasi, asimilasyon ve imparatorluk refahı',
    artworkSrc: legacyBranchAdminImg,
    artworkAlt: 'İmparatorluk maliye ve bayındırlık dairesi yağlı boya tablosu',
    fallbackGradient: 'from-[#2a1f12] via-[#1c140c] to-[#120e0a]',
    accentText: 'text-[#e0b86e]',
    borderAccent: 'border-[#caa15a]/45',
    icon: <AoH3PaintedEmblem id="nav_government" size="xs" fallback={<AoH3GlyphSvg name="crown" className="w-4 h-4 text-[#e0b86e] shrink-0" />} />,
  },
  {
    id: 'ECONOMY',
    title: 'Ekonomik & Bilim Mirası',
    shortLabel: 'Ekonomik',
    subtitle: 'Maliye, ziraat devrimi, lonca üretimi ve bilimsel akademiler',
    artworkSrc: legacyBranchEconomyImg,
    artworkAlt: 'Tarihi liman ticareti ve bilim usturlabı yağlı boya tablosu',
    fallbackGradient: 'from-[#1b281c] via-[#141911] to-[#100d0a]',
    accentText: 'text-emerald-300',
    borderAccent: 'border-emerald-500/35',
    icon: <AoH3PaintedEmblem id="nav_economy" size="xs" fallback={<AoH3GlyphSvg name="gold" className="w-4 h-4 text-emerald-300 shrink-0" />} />,
  },
  {
    id: 'MILITARY',
    title: 'Askerî Miras',
    shortLabel: 'Askerî',
    subtitle: 'Seferberlik disiplini, duayen komutanlar, talim ve kuşatma sanatı',
    artworkSrc: legacyBranchMilitaryImg,
    artworkAlt: 'Savaş meclisi ve kale surları önünde kuşatma topları yağlı boya tablosu',
    fallbackGradient: 'from-[#2c1513] via-[#1c110e] to-[#120e0a]',
    accentText: 'text-rose-300',
    borderAccent: 'border-rose-400/35',
    icon: <AoH3PaintedEmblem id="army" size="xs" fallback={<AoH3GlyphSvg name="sword" className="w-4 h-4 text-rose-300 shrink-0" />} />,
  },
  {
    id: 'DIPLOMACY',
    title: 'Diplomatik Miras',
    shortLabel: 'Diplomatik',
    subtitle: 'İttifak hegemonyası, müzakere itibarı ve antlaşma diplomasisi',
    artworkSrc: legacyBranchDiplomacyImg,
    artworkAlt: 'Saray elçilerinin balmumu mühürlü antlaşma imzalaması yağlı boya tablosu',
    fallbackGradient: 'from-[#181f2a] via-[#13151a] to-[#120e0a]',
    accentText: 'text-sky-300',
    borderAccent: 'border-sky-400/35',
    icon: <AoH3PaintedEmblem id="nav_diplomacy" size="xs" fallback={<AoH3GlyphSvg name="handshake" className="w-4 h-4 text-sky-300 shrink-0" />} />,
  },
];

export const LegacyFullscreenModal: React.FC<LegacyFullscreenModalProps> = ({
  isOpen,
  playerNation,
  territories,
  onClose,
  onUnlockCivilizationLegacy,
  onOpenPermanentInvestments,
}) => {
  const dialogRef = useAccessibleDialog(isOpen, onClose);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [selectedLegacyId, setSelectedLegacyId] =
    useState<CivilizationLegacyId>('EFFICIENT_INFRASTRUCTURE');
  const [activeBranchFilter, setActiveBranchFilter] = useState<
    'ALL' | CivilizationLegacyBranch
  >('ALL');

  const breakdown = useMemo(
    () =>
      playerNation
        ? computeNationLegacyBreakdown(playerNation, territories)
        : null,
    [playerNation, territories]
  );

  const legMods = useMemo(
    () => (playerNation ? computeCivilizationLegacyModifiers(playerNation) : null),
    [playerNation]
  );

  if (!isOpen || !playerNation || !breakdown || !legMods) return null;

  const availableLegacy = getNationLegacyPoints(playerNation);
  const cleanName = cleanNationName(playerNation.name);
  const maxTotalTiers = CIVILIZATION_LEGACIES.length * CIVILIZATION_LEGACY_MAX_TIER;
  const markFailed = (key: string) =>
    setFailedImages((prev) => (prev[key] ? prev : { ...prev, [key]: true }));

  const inspectedLegacy =
    CIVILIZATION_LEGACIES.find((l) => l.id === selectedLegacyId) ??
    CIVILIZATION_LEGACIES[0];
  const inspectedTier = getCivilizationLegacyTier(
    playerNation,
    inspectedLegacy.id
  );
  const inspectedIsMaxed = inspectedTier >= inspectedLegacy.maxTier;
  const inspectedNextCost = inspectedIsMaxed
    ? 0
    : inspectedLegacy.tierCosts[inspectedTier];
  const inspectedCanAfford =
    !inspectedIsMaxed && availableLegacy >= inspectedNextCost;
  const inspectedBranchCfg =
    BRANCH_CONFIGS.find((b) => b.id === inspectedLegacy.branch) ??
    BRANCH_CONFIGS[0];
  const inspectedArtwork =
    LEGACY_CARD_ARTWORK[inspectedLegacy.id] ?? {
      src: inspectedBranchCfg.artworkSrc,
      objectPosition: 'center center',
    };

  const spotlightLegacy = CIVILIZATION_LEGACIES.map((leg) => {
    const tier = getCivilizationLegacyTier(playerNation, leg.id);
    if (tier >= leg.maxTier) return null;
    const cost = leg.tierCosts[tier];
    return { id: leg.id, cost, deficit: Math.max(0, cost - availableLegacy), tier };
  })
    .filter((x): x is NonNullable<typeof x> => Boolean(x))
    .sort((a, b) => a.deficit - b.deficit || a.cost - b.cost || a.tier - b.tier)[0] ?? null;

  const visibleBranches =
    activeBranchFilter === 'ALL'
      ? BRANCH_CONFIGS
      : BRANCH_CONFIGS.filter((b) => b.id === activeBranchFilter);

  return (
    <div
      data-testid="legacy-fullscreen-modal"
      className="fixed inset-0 w-[100dvw] h-[100dvh] z-[64] bg-[#0c0907] text-[#f0e6d2] flex flex-col overflow-hidden"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="legacy-fullscreen-title"
        tabIndex={-1}
        className="flex flex-col w-full h-full overflow-hidden focus:outline-none"
      >
        {/* Compact Hero Oil-Painting Header */}
        <header className="relative shrink-0 border-b border-[#c89d54]/35 overflow-hidden bg-[#120e0a]">
          {!failedImages.hero ? (
            <img
              src={legacyHeroHallImg}
              alt="İmparatorluk Medeniyet Mirası Arşiv Salonu yağlı boya tablosu"
              referrerPolicy="no-referrer"
              onError={() => markFailed('hero')}
              className="absolute inset-0 w-full h-full object-cover object-center"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-[#2a1e12] via-[#17110c] to-[#0c0907]" />
          )}

          <div className="absolute inset-0 bg-gradient-to-r from-[#0c0907]/95 via-[#0c0907]/75 to-[#0c0907]/60" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0c0907] via-transparent to-black/35" />

          <div className="relative z-10 max-w-[1440px] mx-auto px-3 sm:px-6 pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] pt-[max(0.5rem,env(safe-area-inset-top,0px))] py-2.5 [@media(max-height:540px)]:py-1.5 [@media(max-height:540px)]:pt-[max(0.375rem,env(safe-area-inset-top,0px))] flex flex-col gap-1.5 [@media(max-height:540px)]:gap-1">
            {/* Top Row: Flag + Title + Points + Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 [@media(max-height:540px)]:gap-2 min-w-0">
                <div className="rounded-lg p-0.5 bg-[#1d1610]/90 border border-[#c89d54]/55 shrink-0 [@media(max-height:540px)]:scale-90 [@media(max-height:540px)]:origin-left">
                  <NationFlagCanvasBadge
                    nationId={playerNation.id}
                    flagCode={playerNation.flagCode}
                    color={playerNation.color}
                    width={44}
                    height={28}
                  />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-[#d8b471] truncate [@media(max-height:540px)]:hidden">
                    {cleanName} · {CIVILIZATION_LEGACIES.length} Medeniyet Mirası ({BRANCH_CONFIGS.length} Dal × 5 · Maks Sv.{CIVILIZATION_LEGACY_MAX_TIER})
                  </p>
                  <div className="flex items-baseline gap-2">
                    <h1
                      id="legacy-fullscreen-title"
                      className="font-display font-bold text-lg sm:text-xl [@media(max-height:540px)]:text-sm text-[#faf2e0] tracking-wide leading-tight truncate"
                    >
                      Medeniyet Mirası
                    </h1>
                    <span className="text-xs [@media(max-height:540px)]:text-[11px] text-[#cfc3ae] font-mono-num tabular-nums whitespace-nowrap">
                      Açılan:{' '}
                      <strong
                        data-testid="legacy-fullscreen-unlocked-total"
                        className="text-[#f6ecd7]"
                      >
                        {legMods.totalUnlockedLegacyTiers}/{maxTotalTiers}
                      </strong>
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 font-mono-num tabular-nums shrink-0">
                <div className="hidden md:flex [@media(max-height:540px)]:hidden items-center gap-2 text-xs text-[#cfc3ae] mr-1">
                  <span>
                    Egemenlik <strong className="text-[#f6ecd7]">+{breakdown.baseMonthly.toFixed(2)}</strong>
                  </span>
                  <span className="text-[#695c4a]" aria-hidden="true">·</span>
                  <span>
                    <span title="Bina üretiminde ilk 15 puan tam, üzerindeki bölüm %25 oranında sayılır. Başkent yatırımı etkilenmez.">Binalar &amp; Başkent <strong className="text-[#e0b86e]">+{breakdown.buildingsMonthly.toFixed(2)}</strong></span>
                  </span>
                  <span className="text-[#695c4a]" aria-hidden="true">·</span>
                  <span>
                    Kaynak <strong className="text-emerald-300">+{(breakdown.resourcesMonthly + breakdown.advantageMonthly).toFixed(2)}</strong>
                  </span>
                </div>

                <span
                  data-testid="legacy-fullscreen-points"
                  className="font-display font-bold text-lg sm:text-xl [@media(max-height:540px)]:text-sm text-[#e8c277] inline-flex items-center gap-1.5"
                >
                  <AoH3PaintedEmblem id="legacy" size="xs" fallback={<AoH3GlyphSvg name="scroll" className="w-4 h-4 text-[#c89d54] shrink-0" />} />
                  <span>{availableLegacy.toFixed(1)}</span>
                </span>
                <span className="text-xs [@media(max-height:540px)]:text-[10.5px] font-bold text-emerald-300">
                  +{breakdown.monthlyLegacyGain.toFixed(2)}/ay
                </span>

                {onOpenPermanentInvestments && (
                  <button
                    type="button"
                    data-testid="legacy-modal-open-investments-btn"
                    onClick={() => {
                      sound.playClick();
                      onOpenPermanentInvestments();
                    }}
                    className="min-h-[32px] [@media(max-height:540px)]:min-h-[26px] px-2.5 [@media(max-height:540px)]:px-2 py-1 [@media(max-height:540px)]:py-0.5 rounded-lg bg-[#1d160f]/95 hover:bg-[#2a2016] border border-[#c89d54]/55 text-[#e0b86e] text-xs [@media(max-height:540px)]:text-[10.5px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  >
                    <AoH3GlyphSvg name="crown" className="w-3.5 h-3.5 [@media(max-height:540px)]:w-3 [@media(max-height:540px)]:h-3 shrink-0" />
                    <span className="hidden sm:inline [@media(max-height:540px)]:hidden">Kalıcı Yatırımlar</span>
                    <span className="sm:hidden [@media(max-height:540px)]:inline">Yatırım</span>
                  </button>
                )}
                <button
                  type="button"
                  data-testid="legacy-fullscreen-close-btn"
                  onClick={() => {
                    sound.playClick();
                    onClose();
                  }}
                  aria-label="Medeniyet Mirası Salonunu kapat"
                  className="min-h-[32px] [@media(max-height:540px)]:min-h-[26px] px-2.5 [@media(max-height:540px)]:px-2 py-1 [@media(max-height:540px)]:py-0.5 rounded-lg bg-[#1a140f]/95 hover:bg-[#2a2118] border border-[#4a3e30] text-[#e7dcc6] hover:text-white text-xs [@media(max-height:540px)]:text-[10.5px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  <X className="w-3.5 h-3.5 shrink-0" />
                  <span>Kapat</span>
                </button>
              </div>
            </div>

            {breakdown.rawBuildingMonthly > 15 && (
              <p data-testid="legacy-diminishing-note" className="text-[10px] leading-snug text-[#d8cbb5]">
                Bina mirası: ilk 15/ay tam, üzeri %25 sayılır. Başkent yatırımı ve diğer kaynaklar etkilenmez.
              </p>
            )}

            {/* Branch Quick-Filter Pills (Especially Handy in Mobile Landscape!) */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              <button
                type="button"
                data-testid="legacy-filter-all"
                onClick={() => {
                  sound.playClick();
                  setActiveBranchFilter('ALL');
                }}
                className={`px-2.5 py-0.5 rounded-md text-[11px] [@media(max-height:540px)]:text-[10px] font-bold whitespace-nowrap border transition-colors cursor-pointer ${
                  activeBranchFilter === 'ALL'
                    ? 'bg-[#caa15a] text-[#14100c] border-[#e8c277]'
                    : 'bg-[#17120d]/90 text-[#cfc3ae] border-[#3d3124] hover:border-[#caa15a]/50'
                }`}
              >
                Tüm Dallar ({CIVILIZATION_LEGACIES.length})
              </button>
              {BRANCH_CONFIGS.map((br) => {
                const isActive = activeBranchFilter === br.id;
                return (
                  <button
                    key={br.id}
                    type="button"
                    data-testid={`legacy-filter-${br.id.toLowerCase()}`}
                    onClick={() => {
                      sound.playClick();
                      setActiveBranchFilter(br.id);
                    }}
                    className={`px-2.5 py-0.5 rounded-md text-[11px] [@media(max-height:540px)]:text-[10px] font-bold whitespace-nowrap border inline-flex items-center gap-1 transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#caa15a] text-[#14100c] border-[#e8c277]'
                        : 'bg-[#17120d]/90 text-[#cfc3ae] border-[#3d3124] hover:border-[#caa15a]/50'
                    }`}
                  >
                    <span>{br.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </header>

        {/* Main 4 Branch Grids — Full 16:9 Uncropped Oil Paintings on Every Card! */}
        <main className="flex-1 overflow-y-auto overscroll-contain px-3 sm:px-6 [@media(max-height:540px)]:px-2.5 py-2.5 [@media(max-height:540px)]:py-2">
          <div className="max-w-[1440px] mx-auto space-y-3 [@media(max-height:540px)]:space-y-2.5">
            {visibleBranches.map((branch) => {
              const items = CIVILIZATION_LEGACIES.filter(
                (l) => l.branch === branch.id
              );
              const branchUnlocked = items.reduce(
                (acc, item) =>
                  acc + getCivilizationLegacyTier(playerNation, item.id),
                0
              );
              const branchMax = items.length * CIVILIZATION_LEGACY_MAX_TIER;

              return (
                <section
                  key={branch.id}
                  data-testid={`legacy-branch-${branch.id.toLowerCase()}`}
                  className={`rounded-xl bg-[#14100c] border ${branch.borderAccent} overflow-hidden shadow-lg`}
                >
                  {/* Branch Bar Header */}
                  <div className="px-3.5 [@media(max-height:540px)]:px-2.5 py-1.5 [@media(max-height:540px)]:py-1 bg-[#1a1510] border-b border-[#caa15a]/25 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      {branch.icon}
                      <h2 className="font-display font-bold text-xs sm:text-sm [@media(max-height:540px)]:text-xs text-[#faf2e0] truncate">
                        {branch.title}
                      </h2>
                      <span className="hidden md:inline [@media(max-height:540px)]:hidden text-[11px] text-[#a79880] truncate">
                        — {branch.subtitle}
                      </span>
                    </div>
                    <span
                      className={`text-xs [@media(max-height:540px)]:text-[11px] font-mono-num tabular-nums font-bold whitespace-nowrap shrink-0 ${branch.accentText}`}
                    >
                      Açılan: {branchUnlocked}/{branchMax}
                    </span>
                  </div>

                  {/* 5 Cards Per Branch — Full 16:9 Painting Visible on Every Screen & Orientation! */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 [@media(orientation:landscape)]:grid-cols-5 gap-2 [@media(max-height:540px)]:gap-1.5 p-2 [@media(max-height:540px)]:p-1.5 bg-[#100c09]">
                    {items.map((leg) => {
                      const currentTier = getCivilizationLegacyTier(
                        playerNation,
                        leg.id
                      );
                      const isUnlocked = currentTier >= 1;
                      const isMaxed = currentTier >= leg.maxTier;
                      const nextCost = isMaxed ? 0 : leg.tierCosts[currentTier];
                      const canAfford = !isMaxed && availableLegacy >= nextCost;
                      const isSelected = inspectedLegacy.id === leg.id;
                      const isSpotlight = spotlightLegacy?.id === leg.id;
                      const cardArt =
                        LEGACY_CARD_ARTWORK[leg.id] ?? {
                          src: branch.artworkSrc,
                          objectPosition: 'center center',
                        };
                      const imgFailed = Boolean(failedImages[leg.id]);

                      return (
                        <div
                          key={leg.id}
                          data-testid={`legacy-slice-${leg.id}`}
                          className={`flex flex-col rounded-lg overflow-hidden border bg-[#16110c] transition-all ${
                            isSelected
                              ? 'border-[#e8c277] ring-1 ring-[#e8c277]/80 shadow-[0_0_12px_rgba(232,194,119,0.22)]'
                              : isSpotlight
                              ? 'border-[#e0b86e]/80 ring-1 ring-emerald-400/45 shadow-[0_0_10px_rgba(224,184,110,0.18)]'
                              : 'border-[#33291e] hover:border-[#caa15a]/55'
                          }`}
                        >
                          {/* Full 16:9 Oil Painting Frame — Zero 400% Zoom Cropping, Zero Text Blocking! */}
                          <button
                            type="button"
                            onClick={() => {
                              sound.playClick();
                              setSelectedLegacyId(leg.id);
                            }}
                            aria-label={`${leg.name} detayını incele`}
                            className="group relative w-full text-left cursor-pointer focus:outline-none flex flex-col flex-1"
                          >
                            <div className="relative w-full aspect-[16/9] min-h-[96px] sm:min-h-[116px] [@media(max-height:540px)]:min-h-[88px] overflow-hidden bg-[#120e0a]">
                              {!imgFailed ? (
                                <img
                                  src={cardArt.src}
                                  alt={`${leg.name} yağlı boya sahnesi`}
                                  referrerPolicy="no-referrer"
                                  onError={() => markFailed(leg.id)}
                                  draggable={false}
                                  style={{ objectPosition: cardArt.objectPosition }}
                                  className={`w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03] ${
                                    isUnlocked
                                      ? 'brightness-105 contrast-105 saturate-105'
                                      : 'brightness-[0.86] saturate-[0.82] group-hover:brightness-100'
                                  }`}
                                />
                              ) : (
                                <div
                                  className={`w-full h-full bg-gradient-to-br ${branch.fallbackGradient}`}
                                />
                              )}

                              {/* Light Subtle Edge Vignette Only — Painting Center Stays 100% Clear! */}
                              <div className="absolute inset-0 bg-gradient-to-t from-[#120e0a]/65 via-transparent to-black/25 pointer-events-none" />

                              {/* Compact Top Corner Tier Pips + Level Badge */}
                              <div className="absolute top-1.5 inset-x-2 flex items-center justify-between gap-1.5 z-10 pointer-events-none">
                                <div className="flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-black/55 backdrop-blur-[1px]">
                                  {[1, 2, 3, 4, 5].map((pip) => {
                                    const pipLit = pip <= currentTier;
                                    return (
                                      <span
                                        key={pip}
                                        className={`w-2.5 [@media(max-height:540px)]:w-2 h-1.5 [@media(max-height:540px)]:h-1 rounded-[2px] border ${
                                          pipLit
                                            ? 'bg-[#e8c277] border-[#faf2e0] shadow-[0_0_5px_rgba(232,194,119,0.7)]'
                                            : 'bg-black/60 border-[#caa15a]/40'
                                        }`}
                                      />
                                    );
                                  })}
                                </div>
                                <div className="flex items-center gap-1">
                                  {isSpotlight && (
                                    <span data-testid="legacy-spotlight-badge" className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold leading-none border ${canAfford ? 'bg-emerald-950/90 border-emerald-400/70 text-emerald-300' : 'bg-[#2a1f10]/95 border-[#e8c277]/70 text-[#e8c277]'}`}>
                                      {canAfford ? 'Açılabilir' : 'En Yakın'}
                                    </span>
                                  )}
                                  <span className={`px-1.5 py-0.5 rounded font-mono-num text-[10px] [@media(max-height:540px)]:text-[9px] font-extrabold leading-none ${isMaxed ? 'bg-emerald-950/90 border border-emerald-400/50 text-emerald-300' : isUnlocked ? 'bg-[#2a2013]/90 border border-[#e0b86e]/60 text-[#e0b86e]' : 'bg-black/75 border border-[#caa15a]/30 text-[#d8cbb5]'}`}>
                                    Sv.{currentTier}/{leg.maxTier}
                                  </span>
                                </div>
                              </div>
                            </div>

                            {/* Dedicated Card Caption Below Painting — Artwork Remains Uncovered! */}
                            <div className="px-2.5 [@media(max-height:540px)]:px-2 py-1.5 [@media(max-height:540px)]:py-1 bg-[#16110c] border-t border-[#caa15a]/20 flex-1 flex flex-col justify-center">
                              <h3 className="font-display font-bold text-xs sm:text-[13px] [@media(max-height:540px)]:text-[11px] text-[#faf2e0] leading-snug line-clamp-1">
                                {leg.name}
                              </h3>
                              <p
                                className={`text-[10.5px] [@media(max-height:540px)]:text-[9.5px] font-semibold leading-snug line-clamp-1 mt-0.5 ${
                                  isUnlocked
                                    ? 'text-emerald-300'
                                    : 'text-[#cabca4]'
                                }`}
                              >
                                {leg.tierSummaries[
                                  Math.max(
                                    0,
                                    Math.min(
                                      leg.maxTier - 1,
                                      currentTier > 0 ? currentTier - 1 : 0
                                    )
                                  )
                                ]}
                              </p>
                            </div>
                          </button>

                          {/* Sibling Bottom Action Strip */}
                          <div className="px-2 [@media(max-height:540px)]:px-1.5 py-1.5 [@media(max-height:540px)]:py-1 bg-[#120e0a] border-t border-[#caa15a]/15 flex items-center justify-between gap-2">
                            <button
                              type="button"
                              data-testid={`fullscreen-legacy-unlock-${leg.id}`}
                              disabled={isMaxed || !canAfford}
                              onClick={() => {
                                if (isMaxed || !canAfford) return;
                                sound.playClick();
                                setSelectedLegacyId(leg.id);
                                onUnlockCivilizationLegacy(leg.id);
                              }}
                              className={`w-full min-h-[30px] [@media(max-height:540px)]:min-h-[24px] px-2.5 [@media(max-height:540px)]:px-1.5 py-1 [@media(max-height:540px)]:py-0.5 rounded-md text-[11px] [@media(max-height:540px)]:text-[9.5px] font-extrabold font-mono-num flex items-center justify-center gap-1.5 [@media(max-height:540px)]:gap-1 transition-colors ${
                                isMaxed
                                  ? 'bg-[#1d1812] text-emerald-300 border border-emerald-500/30 cursor-default'
                                  : canAfford
                                  ? 'bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-105 text-[#14100c] shadow cursor-pointer'
                                  : 'bg-[#19140f] text-[#8f8370] border border-[#3a3126] cursor-not-allowed'
                              }`}
                            >
                              {isMaxed ? (
                                <>
                                  <AoH3GlyphSvg name="check" className="w-3.5 h-3.5 [@media(max-height:540px)]:w-3 [@media(max-height:540px)]:h-3 shrink-0" />
                                  <span>Tamamlandı</span>
                                </>
                              ) : canAfford ? (
                                <>
                                  <AoH3GlyphSvg name="star" className="w-3.5 h-3.5 [@media(max-height:540px)]:w-3 [@media(max-height:540px)]:h-3 shrink-0" />
                                  <span>
                                    Kademe {currentTier + 1} · {nextCost} Miras
                                  </span>
                                </>
                              ) : (
                                <>
                                  <AoH3GlyphSvg name="lock" className="w-3 h-3 [@media(max-height:540px)]:w-2.5 [@media(max-height:540px)]:h-2.5 shrink-0" />
                                  <span>{nextCost} Miras Gerekli</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        </main>

        {/* Bottom Selected Legacy Inspector Bar (with 16:9 Artwork Preview) */}
        <footer className="shrink-0 bg-[#14100c] border-t border-[#caa15a]/35 px-3 sm:px-6 py-2 [@media(max-height:540px)]:py-1">
          <div className="max-w-[1440px] mx-auto flex flex-col lg:flex-row [@media(orientation:landscape)]:flex-row [@media(orientation:landscape)]:items-center lg:items-center justify-between gap-2 [@media(max-height:540px)]:gap-1.5">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              {!failedImages[inspectedLegacy.id] && (
                <div className="hidden sm:block [@media(orientation:landscape)]:block w-20 [@media(max-height:540px)]:w-16 aspect-[16/9] rounded-md overflow-hidden border border-[#caa15a]/45 shrink-0 bg-[#0f0c09]">
                  <img
                    src={inspectedArtwork.src}
                    alt={inspectedLegacy.name}
                    style={{ objectPosition: inspectedArtwork.objectPosition }}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}

              <div className="min-w-0 flex-1 space-y-1 [@media(max-height:540px)]:space-y-0.5">
                <div className="flex flex-wrap items-center gap-2 [@media(max-height:540px)]:gap-1.5">
                  {inspectedBranchCfg.icon}
                  <span className="font-display font-bold text-sm [@media(max-height:540px)]:text-xs text-[#faf2e0]">
                    {inspectedLegacy.name}
                  </span>
                  <span className="font-mono-num text-xs [@media(max-height:540px)]:text-[10.5px] font-bold text-[#e0b86e]">
                    Sv. {inspectedTier}/{inspectedLegacy.maxTier}
                  </span>
                  <span className="text-xs text-[#b8a990] hidden md:inline [@media(max-height:540px)]:hidden">
                    — {inspectedLegacy.description}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 [@media(max-height:540px)]:gap-1 text-[11px] [@media(max-height:540px)]:text-[9.5px] font-mono-num">
                  {inspectedLegacy.tierSummaries.map((sum, idx) => {
                    const unlocked = idx < inspectedTier;
                    const isNext = idx === inspectedTier && !inspectedIsMaxed;
                    return (
                      <span
                        key={idx}
                        className={`px-2 [@media(max-height:540px)]:px-1.5 py-0.5 [@media(max-height:540px)]:py-0 rounded border ${
                          unlocked
                            ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300 font-bold'
                            : isNext
                            ? 'bg-[#211a12] border-[#caa15a]/50 text-[#f3ead7] font-semibold'
                            : 'bg-[#0f0c09] border-[#2e261d] text-[#847866]'
                        }`}
                      >
                        {idx + 1}. {sum} ({inspectedLegacy.tierCosts[idx]}M)
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={inspectedIsMaxed || !inspectedCanAfford}
              onClick={() => {
                if (inspectedIsMaxed || !inspectedCanAfford) return;
                sound.playClick();
                onUnlockCivilizationLegacy(inspectedLegacy.id);
              }}
              className={`min-h-[34px] [@media(max-height:540px)]:min-h-[26px] px-3.5 [@media(max-height:540px)]:px-2.5 py-1.5 [@media(max-height:540px)]:py-0.5 rounded-lg [@media(max-height:540px)]:rounded-md text-xs [@media(max-height:540px)]:text-[10.5px] font-extrabold whitespace-nowrap shrink-0 transition-colors ${
                inspectedIsMaxed
                  ? 'bg-[#201b15] text-emerald-300 border border-emerald-500/25 cursor-default'
                  : inspectedCanAfford
                  ? 'bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-105 text-[#14100c] cursor-pointer'
                  : 'bg-[#1d1712] text-[#8f8370] border border-[#3a3126] cursor-not-allowed'
              }`}
            >
              {inspectedIsMaxed
                ? 'Azami Seviye'
                : `Kademe ${inspectedTier + 1} Aç · ${inspectedNextCost} Miras`}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};
