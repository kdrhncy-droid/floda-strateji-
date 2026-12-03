import React, { useMemo, useState } from 'react';
import {
  Building2,
  Check,
  Coins,
  Crown,
  Handshake,
  Landmark,
  Lock,
  Sparkles,
  Swords,
  X,
} from 'lucide-react';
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
  subtitle: string;
  artworkSrc: string;
  artworkAlt: string;
  fallbackGradient: string;
  accentText: string;
  borderAccent: string;
  icon: React.ReactNode;
}

const BRANCH_CONFIGS: BranchVisualConfig[] = [
  {
    id: 'ADMINISTRATION',
    title: 'İdari Miras',
    subtitle: 'Bayındırlık, bürokrasi, asimilasyon ve imparatorluk refahı',
    artworkSrc: legacyBranchAdminImg,
    artworkAlt: 'İmparatorluk maliye ve bayındırlık dairesi yağlı boya tablosu',
    fallbackGradient: 'from-[#2a1f12] via-[#1c140c] to-[#120e0a]',
    accentText: 'text-[#e0b86e]',
    borderAccent: 'border-[#caa15a]/45',
    icon: <Building2 className="w-4 h-4 text-[#e0b86e] shrink-0" />,
  },
  {
    id: 'ECONOMY',
    title: 'Ekonomik & Bilim Mirası',
    subtitle: 'Maliye, ziraat devrimi, lonca üretimi ve bilimsel akademiler',
    artworkSrc: legacyBranchEconomyImg,
    artworkAlt: 'Tarihi liman ticareti ve bilim usturlabı yağlı boya tablosu',
    fallbackGradient: 'from-[#1b281c] via-[#141911] to-[#100d0a]',
    accentText: 'text-emerald-300',
    borderAccent: 'border-emerald-500/35',
    icon: <Coins className="w-4 h-4 text-emerald-300 shrink-0" />,
  },
  {
    id: 'MILITARY',
    title: 'Askerî Miras',
    subtitle: 'Seferberlik disiplini, duayen komutanlar, talim ve kuşatma sanatı',
    artworkSrc: legacyBranchMilitaryImg,
    artworkAlt: 'Savaş meclisi ve kale surları önünde kuşatma topları yağlı boya tablosu',
    fallbackGradient: 'from-[#2c1513] via-[#1c110e] to-[#120e0a]',
    accentText: 'text-rose-300',
    borderAccent: 'border-rose-400/35',
    icon: <Swords className="w-4 h-4 text-rose-300 shrink-0" />,
  },
  {
    id: 'DIPLOMACY',
    title: 'Diplomatik Miras',
    subtitle: 'İttifak hegemonyası, müzakere itibarı ve antlaşma diplomasisi',
    artworkSrc: legacyBranchDiplomacyImg,
    artworkAlt: 'Saray elçilerinin balmumu mühürlü antlaşma imzalaması yağlı boya tablosu',
    fallbackGradient: 'from-[#181f2a] via-[#13151a] to-[#120e0a]',
    accentText: 'text-sky-300',
    borderAccent: 'border-sky-400/35',
    icon: <Handshake className="w-4 h-4 text-sky-300 shrink-0" />,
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
        {/* Compact Hero Oil-Painting Header (Medeniyet Mirası Salonu) */}
        <header className="relative shrink-0 h-24 sm:h-28 [@media(max-height:540px)]:h-11 border-b border-[#c89d54]/35 overflow-hidden bg-[#120e0a]">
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

          <div className="absolute inset-0 bg-gradient-to-r from-[#0c0907]/95 via-[#0c0907]/72 to-[#0c0907]/55" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0c0907] via-transparent to-black/35" />

          <div className="relative z-10 h-full max-w-[1440px] mx-auto px-4 sm:px-6 [@media(max-height:540px)]:px-3 py-3 sm:py-4 [@media(max-height:540px)]:py-1 flex flex-col [@media(max-height:540px)]:flex-row [@media(max-height:540px)]:items-center justify-between gap-1">
            <div className="flex items-center justify-between [@media(max-height:540px)]:justify-start gap-2.5 min-w-0">
              <div className="flex items-center gap-2.5 [@media(max-height:540px)]:gap-2 min-w-0">
                <div className="rounded-lg p-0.5 bg-[#1d1610]/90 border border-[#c89d54]/55 shrink-0 [@media(max-height:540px)]:scale-90 [@media(max-height:540px)]:origin-left">
                  <NationFlagCanvasBadge
                    nationId={playerNation.id}
                    flagCode={playerNation.flagCode}
                    color={playerNation.color}
                    width={46}
                    height={30}
                  />
                </div>
                <div className="min-w-0 flex flex-col [@media(max-height:540px)]:flex-row [@media(max-height:540px)]:items-baseline [@media(max-height:540px)]:gap-2">
                  <p className="text-[11px] font-medium text-[#d8b471] truncate [@media(max-height:540px)]:hidden">
                    {cleanName} · 16 Medeniyet Mirası ({BRANCH_CONFIGS.length} Dal × 4 · Maks Sv.{CIVILIZATION_LEGACY_MAX_TIER})
                  </p>
                  <h1
                    id="legacy-fullscreen-title"
                    className="font-display font-bold text-lg sm:text-2xl [@media(max-height:540px)]:text-sm text-[#faf2e0] tracking-wide leading-tight truncate"
                  >
                    Medeniyet Mirası
                  </h1>
                  <span className="hidden [@media(max-height:540px)]:inline text-[11px] font-mono-num text-[#cfc3ae] whitespace-nowrap">
                    ({legMods.totalUnlockedLegacyTiers}/{maxTotalTiers})
                  </span>
                </div>
              </div>

              <div className="flex [@media(max-height:540px)]:hidden items-center gap-2 shrink-0">
                {onOpenPermanentInvestments && (
                  <button
                    type="button"
                    data-testid="legacy-modal-open-investments-btn"
                    onClick={() => {
                      sound.playClick();
                      onOpenPermanentInvestments();
                    }}
                    className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#1d160f]/90 hover:bg-[#2a2016] border border-[#c89d54]/55 text-[#e0b86e] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  >
                    <Crown className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">Kalıcı Yatırımlar</span>
                    <span className="sm:hidden">Yatırım</span>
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
                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#1a140f]/90 hover:bg-[#2a2118] border border-[#4a3e30] text-[#e7dcc6] hover:text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4 shrink-0" />
                  <span>Kapat</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between [@media(max-height:540px)]:justify-end gap-2">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs [@media(max-height:540px)]:text-[11px] text-[#cfc3ae] font-mono-num tabular-nums">
                <span className="[@media(max-height:540px)]:hidden">
                  Açılan:{' '}
                  <strong
                    data-testid="legacy-fullscreen-unlocked-total"
                    className="text-[#f6ecd7]"
                  >
                    {legMods.totalUnlockedLegacyTiers}/{maxTotalTiers}
                  </strong>
                </span>
                <span className="text-[#695c4a] [@media(max-height:540px)]:hidden" aria-hidden="true">·</span>
                <span className="hidden sm:inline [@media(max-height:540px)]:hidden">
                  Egemenlik <strong className="text-[#f6ecd7]">+{breakdown.baseMonthly.toFixed(1)}</strong>
                </span>
                <span className="text-[#695c4a] hidden sm:inline [@media(max-height:540px)]:hidden" aria-hidden="true">·</span>
                <span className="hidden sm:inline [@media(max-height:540px)]:hidden">
                  Anıt &amp; Müze <strong className="text-[#e0b86e]">+{breakdown.buildingsMonthly.toFixed(1)}</strong>
                </span>
                <span className="text-[#695c4a] hidden md:inline [@media(max-height:540px)]:hidden" aria-hidden="true">·</span>
                <span className="hidden md:inline [@media(max-height:540px)]:hidden">
                  Kaynak <strong className="text-emerald-300">+{(breakdown.resourcesMonthly + breakdown.advantageMonthly).toFixed(1)}</strong>
                </span>
              </div>

              <div className="flex items-center gap-2 font-mono-num tabular-nums shrink-0">
                <span
                  data-testid="legacy-fullscreen-points"
                  className="font-display font-bold text-xl sm:text-2xl [@media(max-height:540px)]:text-sm text-[#e8c277] inline-flex items-center gap-1"
                >
                  <Landmark className="w-4 h-4 [@media(max-height:540px)]:w-3.5 [@media(max-height:540px)]:h-3.5 text-[#c89d54] shrink-0" />
                  <span>{availableLegacy.toFixed(1)}</span>
                </span>
                <span className="text-xs [@media(max-height:540px)]:text-[10.5px] font-bold text-emerald-300">
                  +{breakdown.monthlyLegacyGain.toFixed(2)}/ay
                </span>

                {/* Compact Landscape Header Action Buttons */}
                <div className="hidden [@media(max-height:540px)]:flex items-center gap-1.5 ml-1">
                  {onOpenPermanentInvestments && (
                    <button
                      type="button"
                      onClick={() => {
                        sound.playClick();
                        onOpenPermanentInvestments();
                      }}
                      className="min-h-[28px] px-2 py-0.5 rounded-md bg-[#1d160f]/95 hover:bg-[#2a2016] border border-[#c89d54]/55 text-[#e0b86e] text-[10.5px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Crown className="w-3 h-3 shrink-0" />
                      <span>Yatırım</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      sound.playClick();
                      onClose();
                    }}
                    aria-label="Medeniyet Mirası Salonunu kapat"
                    className="min-h-[28px] px-2 py-0.5 rounded-md bg-[#1a140f]/95 hover:bg-[#2a2118] border border-[#4a3e30] text-[#e7dcc6] hover:text-white text-[10.5px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5 shrink-0" />
                    <span>Kapat</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Main 4 Stacked Panoramic Strips (4 Slices Each = 16 Total Legacies) */}
        <main className="flex-1 overflow-y-auto overscroll-contain px-3 sm:px-6 [@media(max-height:540px)]:px-2.5 py-2 [@media(max-height:540px)]:py-1.5">
          <div className="max-w-[1440px] mx-auto space-y-2 [@media(max-height:540px)]:space-y-1.5">
            {BRANCH_CONFIGS.map((branch) => {
              const items = CIVILIZATION_LEGACIES.filter(
                (l) => l.branch === branch.id
              );
              const branchUnlocked = items.reduce(
                (acc, item) =>
                  acc + getCivilizationLegacyTier(playerNation, item.id),
                0
              );
              const branchMax = items.length * CIVILIZATION_LEGACY_MAX_TIER;
              const imgFailed = Boolean(failedImages[branch.id]);

              return (
                <section
                  key={branch.id}
                  data-testid={`legacy-branch-${branch.id.toLowerCase()}`}
                  className={`rounded-xl [@media(max-height:540px)]:rounded-lg bg-[#14100c] border ${branch.borderAccent} overflow-hidden shadow-lg`}
                >
                  {/* Slim Branch Bar Header: Icon + Name | Açılan: X/20 */}
                  <div className="px-3.5 [@media(max-height:540px)]:px-2.5 py-1.5 [@media(max-height:540px)]:py-1 bg-[#1a1510] border-b border-[#caa15a]/25 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 [@media(max-height:540px)]:gap-1.5 min-w-0">
                      {branch.icon}
                      <h2 className="font-display font-bold text-xs sm:text-sm [@media(max-height:540px)]:text-[11.5px] text-[#faf2e0] truncate">
                        {branch.title}
                      </h2>
                      <span className="hidden md:inline [@media(max-height:540px)]:hidden text-[11px] text-[#a79880] truncate">
                        — {branch.subtitle}
                      </span>
                    </div>
                    <span
                      className={`text-xs [@media(max-height:540px)]:text-[10.5px] font-mono-num tabular-nums font-bold whitespace-nowrap shrink-0 ${branch.accentText}`}
                    >
                      Açılan: {branchUnlocked}/{branchMax}
                    </span>
                  </div>

                  {/* Panoramic 4-Slice Continuous Oil Painting Strip (4 columns in landscape & desktop) */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 [@media(max-height:540px)_and_(orientation:landscape)]:grid-cols-4 divide-y lg:divide-y-0 [@media(max-height:540px)_and_(orientation:landscape)]:divide-y-0 divide-x divide-[#caa15a]/20">
                    {items.map((leg, sliceIdx) => {
                      const currentTier = getCivilizationLegacyTier(
                        playerNation,
                        leg.id
                      );
                      const isUnlocked = currentTier >= 1;
                      const isMaxed = currentTier >= leg.maxTier;
                      const nextCost = isMaxed ? 0 : leg.tierCosts[currentTier];
                      const canAfford = !isMaxed && availableLegacy >= nextCost;
                      const isSelected = inspectedLegacy.id === leg.id;

                      return (
                        <div
                          key={leg.id}
                          data-testid={`legacy-slice-${leg.id}`}
                          className={`flex flex-col transition-all ${
                            isSelected
                              ? 'ring-2 ring-inset ring-[#f3ead7]/90'
                              : ''
                          }`}
                        >
                          {/* Clickable Panoramic Painting Slice Button (Inspects Detail) */}
                          <button
                            type="button"
                            onClick={() => {
                              sound.playClick();
                              setSelectedLegacyId(leg.id);
                            }}
                            aria-label={`${leg.name} detayını incele`}
                            className="group relative h-20 sm:h-[80px] [@media(max-height:540px)]:h-12 w-full overflow-hidden text-left cursor-pointer focus:outline-none"
                          >
                            {!imgFailed ? (
                              <img
                                src={branch.artworkSrc}
                                alt={`${leg.name} yağlı boya sahnesi`}
                                referrerPolicy="no-referrer"
                                onError={() => markFailed(branch.id)}
                                draggable={false}
                                style={{
                                  width: '400%',
                                  maxWidth: 'none',
                                  height: '100%',
                                  transform: `translateX(-${sliceIdx * 25}%)`,
                                }}
                                className={`object-cover transition-all duration-500 ${
                                  isUnlocked
                                    ? 'grayscale-0 brightness-105 contrast-105'
                                    : 'grayscale brightness-[0.58] group-hover:brightness-75'
                                }`}
                              />
                            ) : (
                              <div
                                className={`w-full h-full bg-gradient-to-br ${branch.fallbackGradient}`}
                              />
                            )}

                            {/* Warm Scrim & Gold Unlock Sheen */}
                            <div
                              className={`absolute inset-0 transition-opacity ${
                                isUnlocked
                                  ? 'bg-gradient-to-t from-[#0f0b07]/95 via-[#0f0b07]/30 to-black/25'
                                  : 'bg-gradient-to-t from-[#0d0a07]/95 via-[#0d0a07]/50 to-black/40'
                              }`}
                            />

                            {/* Top Row Over Slice: 5 Tier Pips + Sv X/5 */}
                            <div className="absolute top-2 [@media(max-height:540px)]:top-1 inset-x-2.5 [@media(max-height:540px)]:inset-x-1.5 flex items-center justify-between gap-2 z-10">
                              <div className="flex items-center gap-1 [@media(max-height:540px)]:gap-0.5">
                                {[1, 2, 3, 4, 5].map((pip) => {
                                  const pipLit = pip <= currentTier;
                                  return (
                                    <span
                                      key={pip}
                                      className={`w-3 [@media(max-height:540px)]:w-2 h-1.5 [@media(max-height:540px)]:h-1 rounded-[2px] border ${
                                        pipLit
                                          ? 'bg-[#e8c277] border-[#faf2e0] shadow-[0_0_6px_rgba(232,194,119,0.65)]'
                                          : 'bg-black/60 border-[#caa15a]/35'
                                      }`}
                                    />
                                  );
                                })}
                              </div>
                              <span
                                className={`px-1.5 [@media(max-height:540px)]:px-1 py-0.5 rounded font-mono-num text-[10px] [@media(max-height:540px)]:text-[8.5px] font-extrabold leading-none ${
                                  isMaxed
                                    ? 'bg-emerald-950/90 border border-emerald-400/50 text-emerald-300'
                                    : isUnlocked
                                    ? 'bg-[#2a2013]/90 border border-[#e0b86e]/60 text-[#e0b86e]'
                                    : 'bg-black/75 border border-[#caa15a]/25 text-[#b8a990]'
                                }`}
                              >
                                Sv.{currentTier}/{leg.maxTier}
                              </span>
                            </div>

                            {/* Bottom Slice Title & Next Tier Bonus */}
                            <div className="absolute bottom-2 [@media(max-height:540px)]:bottom-1 inset-x-2.5 [@media(max-height:540px)]:inset-x-1.5 z-10 space-y-0.5 [@media(max-height:540px)]:space-y-0">
                              <h3 className="font-display font-bold text-xs sm:text-sm [@media(max-height:540px)]:text-[10.5px] text-[#faf2e0] leading-tight drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)] line-clamp-1">
                                {leg.name}
                              </h3>
                              <p
                                className={`text-[10.5px] [@media(max-height:540px)]:text-[9px] font-semibold leading-tight line-clamp-1 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] ${
                                  isUnlocked
                                    ? 'text-emerald-300'
                                    : 'text-[#d8cbb5]'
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

                          {/* Sibling Bottom Action Strip (No Nested Buttons!) */}
                          <div className="px-2 [@media(max-height:540px)]:px-1.5 py-1.5 [@media(max-height:540px)]:py-0.5 bg-[#120e0a] border-t border-[#caa15a]/15 flex items-center justify-between gap-2">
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
                              className={`w-full min-h-[32px] [@media(max-height:540px)]:min-h-[24px] px-2.5 [@media(max-height:540px)]:px-1.5 py-1 [@media(max-height:540px)]:py-0.5 rounded-lg [@media(max-height:540px)]:rounded-md text-[11px] [@media(max-height:540px)]:text-[9.5px] font-extrabold font-mono-num flex items-center justify-center gap-1.5 [@media(max-height:540px)]:gap-1 transition-colors ${
                                isMaxed
                                  ? 'bg-[#1d1812] text-emerald-300 border border-emerald-500/30 cursor-default'
                                  : canAfford
                                  ? 'bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-105 text-[#14100c] shadow cursor-pointer'
                                  : 'bg-[#19140f] text-[#857a68] border border-[#3a3126] cursor-not-allowed'
                              }`}
                            >
                              {isMaxed ? (
                                <>
                                  <Check className="w-3.5 h-3.5 [@media(max-height:540px)]:w-3 [@media(max-height:540px)]:h-3 shrink-0" />
                                  <span>Tamamlandı</span>
                                </>
                              ) : canAfford ? (
                                <>
                                  <Sparkles className="w-3.5 h-3.5 [@media(max-height:540px)]:w-3 [@media(max-height:540px)]:h-3 shrink-0" />
                                  <span>
                                    Kademe {currentTier + 1} · {nextCost} Miras
                                  </span>
                                </>
                              ) : (
                                <>
                                  <Lock className="w-3 h-3 [@media(max-height:540px)]:w-2.5 [@media(max-height:540px)]:h-2.5 shrink-0" />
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

        {/* Bottom Selected Legacy Inspector Bar */}
        <footer className="shrink-0 bg-[#14100c] border-t border-[#caa15a]/35 px-4 sm:px-6 [@media(max-height:540px)]:px-3 py-2.5 [@media(max-height:540px)]:py-1">
          <div className="max-w-[1440px] mx-auto flex flex-col lg:flex-row [@media(max-height:540px)_and_(orientation:landscape)]:flex-row [@media(max-height:540px)_and_(orientation:landscape)]:items-center lg:items-center justify-between gap-2 [@media(max-height:540px)]:gap-1.5">
            <div className="min-w-0 flex-1 space-y-1 [@media(max-height:540px)]:space-y-0.5">
              <div className="flex flex-wrap items-center gap-2 [@media(max-height:540px)]:gap-1.5">
                {inspectedBranchCfg.icon}
                <span className="font-display font-bold text-sm [@media(max-height:540px)]:text-xs text-[#faf2e0]">
                  {inspectedLegacy.name}
                </span>
                <span className="font-mono-num text-xs [@media(max-height:540px)]:text-[10.5px] font-bold text-[#e0b86e]">
                  Sv. {inspectedTier}/{inspectedLegacy.maxTier}
                </span>
                <span className="text-xs text-[#b8a990] hidden sm:inline [@media(max-height:540px)]:hidden">
                  — {inspectedLegacy.description}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 [@media(max-height:540px)]:gap-1 text-[11px] [@media(max-height:540px)]:text-[9.5px] font-mono-num">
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

            <button
              type="button"
              disabled={inspectedIsMaxed || !inspectedCanAfford}
              onClick={() => {
                if (inspectedIsMaxed || !inspectedCanAfford) return;
                sound.playClick();
                onUnlockCivilizationLegacy(inspectedLegacy.id);
              }}
              className={`min-h-[36px] [@media(max-height:540px)]:min-h-[28px] px-4 [@media(max-height:540px)]:px-2.5 py-1.5 [@media(max-height:540px)]:py-0.5 rounded-lg [@media(max-height:540px)]:rounded-md text-xs [@media(max-height:540px)]:text-[10.5px] font-extrabold whitespace-nowrap shrink-0 transition-colors ${
                inspectedIsMaxed
                  ? 'bg-[#201b15] text-emerald-300 border border-emerald-500/25 cursor-default'
                  : inspectedCanAfford
                  ? 'bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-105 text-[#14100c] cursor-pointer'
                  : 'bg-[#1d1712] text-[#857a68] border border-[#3a3126] cursor-not-allowed'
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
