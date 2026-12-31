import React, { useCallback, useEffect, useState } from 'react';
import {
  Anchor,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Coins,
  Handshake,
  Hammer,
  Navigation,
  Swords,
  X,
} from 'lucide-react';
import type {
  ActiveWar,
  ArmyMovement,
  BottomDrawerTab,
  Nation,
  NavalFleet,
  SpeedLevel,
  Territory,
} from '../../types/game';
import {
  CONTEXTUAL_TIPS,
  GUIDED_TUTORIAL_STEPS,
  advanceTutorialStepManually,
  dismissCompletionBanner,
  dismissContextualTip,
  evaluateGuidedTutorialEffects,
  skipGuidedTutorial,
  toggleTutorialCollapsed,
  useGuidedTutorialState,
} from '../../hooks/useGuidedTutorial';
import { useGameStore } from '../../store/useGameStore';
import { sound } from '../../utils/soundEngine';

export interface QuickOnboardingOverlayProps {
  visible: boolean;
  isTopDocked?: boolean;
  isInOnlineMatch?: boolean;
  playerNation: Nation | undefined;
  playerNationId: string;
  territories: Record<string, Territory>;
  selectedTerritory: Territory | null;
  selectedNavalFleet: NavalFleet | null;
  activeTab: BottomDrawerTab;
  speed: SpeedLevel;
  wars: ActiveWar[];
  movements: ArmyMovement[];
  inspectedNationId?: string | null;
  showTechTreeModal?: boolean;
  supplyOveragePct?: number;
  supplyActiveTroops?: number;
  supplyCapacity?: number;
  supplyUpkeepSurchargePct?: number;
  onSelectTerritory?: (territoryId: string) => void;
  onFocusCapital?: () => void;
  onSetActiveTab?: (tab: BottomDrawerTab) => void;
  onSetSpeed?: (speed: SpeedLevel) => void;
}

const STEP_ICONS = [Compass, Hammer, Swords, Navigation, Handshake] as const;

export const QuickOnboardingOverlay: React.FC<QuickOnboardingOverlayProps> = ({
  visible,
  isTopDocked = false,
  isInOnlineMatch = false,
  playerNation,
  playerNationId,
  territories,
  selectedTerritory,
  selectedNavalFleet,
  activeTab,
  speed,
  wars,
  movements,
  inspectedNationId = null,
  showTechTreeModal = false,
  supplyOveragePct = 0,
  supplyActiveTroops = 0,
  supplyCapacity = 0,
  supplyUpkeepSurchargePct = 0,
  onSelectTerritory,
  onFocusCapital,
  onSetActiveTab,
  onSetSpeed,
}) => {
  const tutorial = useGuidedTutorialState();
  const [rewardBanner, setRewardBanner] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);

  const awardTutorialBonus = useCallback(
    (gold: number, manpower: number, label: string) => {
      if (isInOnlineMatch || (!gold && !manpower)) return;
      useGameStore.setState((state) => {
        const nation = state.nations[state.playerNationId];
        if (!nation) return state;
        return {
          nations: {
            ...state.nations,
            [state.playerNationId]: {
              ...nation,
              treasury: nation.treasury + gold,
              manpower: nation.manpower + manpower,
            },
          },
        };
      });
      setRewardBanner(label);
    },
    [isInOnlineMatch]
  );

  useEffect(() => {
    if (!rewardBanner) return;
    const id = window.setTimeout(() => setRewardBanner(null), 2600);
    return () => window.clearTimeout(id);
  }, [rewardBanner]);

  useEffect(() => {
    evaluateGuidedTutorialEffects({
      isPlaying: visible && !isInOnlineMatch,
      isInOnlineMatch,
      playerNation,
      playerNationId,
      territories,
      selectedTerritory,
      selectedNavalFleet,
      activeTab,
      speed,
      wars,
      movements,
      inspectedNationId,
      showTechTreeModal,
      supplyOveragePct,
      supplyActiveTroops,
      supplyCapacity,
      supplyUpkeepSurchargePct,
      onAwardBonus: awardTutorialBonus,
    });
  }, [
    visible,
    isInOnlineMatch,
    playerNation,
    playerNationId,
    territories,
    selectedTerritory,
    selectedNavalFleet,
    activeTab,
    speed,
    wars,
    movements,
    inspectedNationId,
    showTechTreeModal,
    supplyOveragePct,
    supplyActiveTroops,
    supplyCapacity,
    supplyUpkeepSurchargePct,
    awardTutorialBonus,
  ]);

  if (!visible || isInOnlineMatch) return null;

  const isLeftDockedDrawerOpen =
    activeTab === 'MILITARY' ||
    activeTab === 'ECONOMY_INVEST' ||
    activeTab === 'POPULATION_GROWTH' ||
    activeTab === 'TAX_EFFICIENCY' ||
    activeTab === 'MANPOWER_INVEST';
  const hideInShortLandscapeWithDrawer =
    activeTab !== 'NONE'
      ? ' [@media(max-height:540px)_and_(orientation:landscape)]:hidden'
      : '';
  const horizontalAnchorClass = isLeftDockedDrawerOpen
    ? 'right-3 lg:right-4 left-auto translate-x-0 w-[min(calc(100vw-30rem),520px)]'
    : 'left-1/2 -translate-x-1/2 w-[min(calc(100vw-6rem),560px)] [@media(max-height:540px)_and_(orientation:landscape)]:w-[min(calc(100vw-27rem),390px)] [@media(max-height:540px)_and_(orientation:landscape)]:left-[calc(50%+10px)]';
  const positionClass = isTopDocked
    ? `hud-onboarding-card is-top-docked fixed top-[60px] lg:top-[66px] [@media(max-height:540px)_and_(orientation:landscape)]:top-[50px] ${horizontalAnchorClass} z-30 pointer-events-none${hideInShortLandscapeWithDrawer}`
    : `hud-onboarding-card fixed top-[60px] lg:top-[66px] [@media(max-height:540px)_and_(orientation:landscape)]:top-[50px] ${horizontalAnchorClass} z-30 pointer-events-none${hideInShortLandscapeWithDrawer}`;

  // Completion Celebration Banner
  if (tutorial.completionBannerVisible) {
    return (
      <div
        data-testid="guided-tutorial-complete-card"
        className={positionClass}
      >
        <div className="pointer-events-auto rounded-xl bg-[#14100c]/95 border border-[#caa15a]/60 shadow-2xl px-3 py-2 text-[#f3ead7] backdrop-blur-md flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-6 h-6 rounded-md bg-emerald-500/18 border border-emerald-400/50 flex items-center justify-center shrink-0">
              <Check className="w-3.5 h-3.5 text-emerald-300" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display font-bold text-xs text-[#e0b86e] truncate">
                Temel Eğitim Tamamlandı
              </h3>
              <div className="text-[10.5px] text-[#b8aa92] truncate">
                Komutan göreve hazır · Önemli anlarda kısa ipuçları görünecek
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                sound.playTreaty();
                dismissCompletionBanner();
              }}
              className="min-h-[30px] px-3 py-1 rounded-lg bg-[#caa15a] hover:bg-[#e0b86e] text-[#14100c] font-bold text-[11px] whitespace-nowrap cursor-pointer transition-colors"
            >
              Devam Et
            </button>
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                dismissCompletionBanner();
              }}
              aria-label="Eğitim bildirimini kapat"
              className="w-7 h-7 rounded-lg bg-[#1b1510] hover:bg-[#2a2117] border border-[#caa15a]/30 text-[#b8aa92] hover:text-[#f3ead7] flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Contextual First-Time Tip
  if (tutorial.status !== 'ACTIVE' && tutorial.activeContextualTip) {
    const tip = CONTEXTUAL_TIPS[tutorial.activeContextualTip];
    return (
      <div
        data-testid={`contextual-tip-${tip.id}`}
        className={positionClass}
      >
        <div className="pointer-events-auto rounded-xl bg-[#14100c]/95 border border-[#caa15a]/50 shadow-2xl px-3 py-2 text-[#f3ead7] backdrop-blur-md">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-6 h-6 rounded-md bg-[#caa15a]/20 border border-[#caa15a]/45 flex items-center justify-center shrink-0">
                {tip.id === 'FIRST_NAVAL_FLEET' ? (
                  <Anchor className="w-3.5 h-3.5 text-[#e0b86e]" />
                ) : (
                  <Compass className="w-3.5 h-3.5 text-[#e0b86e]" />
                )}
              </div>
              <h3 className="font-display font-bold text-xs text-[#e0b86e] truncate">
                {tip.title}
              </h3>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  dismissContextualTip(tip.id);
                }}
                className="min-h-[28px] px-2.5 py-0.5 rounded-lg bg-[#caa15a] hover:bg-[#e0b86e] text-[#14100c] font-bold text-[11px] whitespace-nowrap cursor-pointer"
              >
                Anladım
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  dismissContextualTip(tip.id);
                }}
                aria-label="İpucunu kapat"
                className="w-7 h-7 rounded-lg bg-[#1b1510] hover:bg-[#2a2117] border border-[#caa15a]/25 text-[#b8aa92] hover:text-[#f3ead7] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <p className="text-[11px] text-[#d4c8b4] leading-snug mt-1">
            {tip.body}
          </p>
        </div>
      </div>
    );
  }

  if (tutorial.status !== 'ACTIVE') return null;

  const step = GUIDED_TUTORIAL_STEPS[tutorial.stepIndex] ?? GUIDED_TUTORIAL_STEPS[0];
  const Icon = STEP_ICONS[tutorial.stepIndex] ?? Compass;

  const handlePrimaryAction = () => {
    sound.playClick();
    if (tutorial.stepIndex === 0) {
      onFocusCapital?.();
      if (playerNation?.capitalTerritoryId) {
        onSelectTerritory?.(playerNation.capitalTerritoryId);
      }
      return;
    }
    if (tutorial.stepIndex === 1) {
      onSetActiveTab?.('CONSTRUCTION');
      return;
    }
    if (tutorial.stepIndex === 2) {
      onSetActiveTab?.('MILITARY');
      return;
    }
    if (tutorial.stepIndex === 3) {
      if (speed === 0) {
        onSetSpeed?.(2);
      } else {
        onSetActiveTab?.('NONE');
        onFocusCapital?.();
        if (playerNation?.capitalTerritoryId) {
          onSelectTerritory?.(playerNation.capitalTerritoryId);
        }
      }
      return;
    }
    if (tutorial.stepIndex === 4) {
      onSetActiveTab?.('DIPLOMACY');
    }
  };

  const primaryLabel =
    tutorial.stepIndex === 3 && speed > 0 ? 'Başkenti Seç' : step.actionLabel;

  if (tutorial.collapsed) {
    return (
      <div
        data-testid="guided-tutorial-collapsed"
        className={`hud-onboarding-card fixed top-[60px] lg:top-[66px] [@media(max-height:540px)_and_(orientation:landscape)]:top-[46px] left-1/2 -translate-x-1/2 z-30 pointer-events-none${hideInShortLandscapeWithDrawer}`}
      >
        <button
          type="button"
          onClick={() => {
            sound.playClick();
            toggleTutorialCollapsed();
          }}
          className="pointer-events-auto min-h-[34px] px-3 py-1 rounded-lg bg-[#14100c]/95 hover:bg-[#1e1711] border border-[#caa15a]/50 shadow-lg text-[11px] font-bold text-[#e0b86e] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          <Icon className="w-3.5 h-3.5 shrink-0" />
          <span className="font-mono-num">
            Rehber · {tutorial.stepIndex + 1}/{GUIDED_TUTORIAL_STEPS.length}
          </span>
          <ChevronDown className="w-3.5 h-3.5 shrink-0" />
        </button>
      </div>
    );
  }

  return (
    <div
      data-testid="guided-tutorial-card"
      data-onboarding-expanded={detailsOpen ? 'true' : 'false'}
      className={positionClass}
    >
      <div className="pointer-events-auto rounded-xl bg-[#14100c]/94 border border-[#caa15a]/50 shadow-xl px-2.5 py-1.5 [@media(max-height:540px)_and_(orientation:landscape)]:px-2 [@media(max-height:540px)_and_(orientation:landscape)]:py-1 text-[#f3ead7] backdrop-blur-md">
        {/* Slim 1-row landscape onboarding strip */}
        <div className="flex items-center justify-between gap-2 [@media(max-height:540px)_and_(orientation:landscape)]:gap-1.5">
          <div className="flex items-center gap-2 [@media(max-height:540px)_and_(orientation:landscape)]:gap-1.5 min-w-0">
            <div className="w-6 h-6 [@media(max-height:540px)_and_(orientation:landscape)]:w-5 [@media(max-height:540px)_and_(orientation:landscape)]:h-5 rounded-md bg-[#caa15a]/18 border border-[#caa15a]/45 flex items-center justify-center shrink-0">
              <Icon className="w-3.5 h-3.5 [@media(max-height:540px)_and_(orientation:landscape)]:w-3 [@media(max-height:540px)_and_(orientation:landscape)]:h-3 text-[#e0b86e]" />
            </div>
            <span className="font-mono-num text-[10.5px] font-bold text-[#e0b86e] whitespace-nowrap shrink-0">
              Adım {tutorial.stepIndex + 1}/{GUIDED_TUTORIAL_STEPS.length}
            </span>
            <span aria-hidden="true" className="text-[#786852] text-xs shrink-0 [@media(max-height:540px)_and_(orientation:landscape)]:hidden">
              ·
            </span>
            <h3 className="font-display font-bold text-[11.5px] sm:text-xs text-[#f5ecda] truncate [@media(max-height:540px)_and_(orientation:landscape)]:hidden">
              {step.title}
            </h3>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handlePrimaryAction}
              className="min-h-[30px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[25px] px-2.5 [@media(max-height:540px)_and_(orientation:landscape)]:px-2 py-1 [@media(max-height:540px)_and_(orientation:landscape)]:py-0.5 rounded-lg bg-[#caa15a] hover:bg-[#e0b86e] text-[#14100c] font-bold text-[11px] [@media(max-height:540px)_and_(orientation:landscape)]:text-[10.5px] flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors"
            >
              <span>{primaryLabel}</span>
              <ArrowRight className="w-3 h-3 shrink-0" />
            </button>
            <button
              type="button"
              data-testid="guided-tutorial-details-toggle"
              aria-expanded={detailsOpen}
              aria-label={detailsOpen ? 'Rehber detayını gizle' : 'Rehber detayını göster'}
              title={detailsOpen ? 'Detayı gizle' : 'Detayları göster'}
              onClick={() => {
                sound.playClick();
                setDetailsOpen((prev) => !prev);
              }}
              className="min-h-[30px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[25px] px-2 [@media(max-height:540px)_and_(orientation:landscape)]:px-1.5 py-1 [@media(max-height:540px)_and_(orientation:landscape)]:py-0.5 rounded-lg bg-[#1d1711] hover:bg-[#2a2117] border border-[#caa15a]/30 text-[10.5px] font-semibold text-[#d9ccb4] hover:text-[#f8f0df] flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              <span className="hidden sm:inline">{detailsOpen ? 'Gizle' : 'Detay'}</span>
              {detailsOpen ? (
                <ChevronUp className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 shrink-0" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                toggleTutorialCollapsed();
              }}
              aria-label="Rehberi küçült"
              title="Şeridi küçült"
              className="w-7 h-7 [@media(max-height:540px)_and_(orientation:landscape)]:w-6 [@media(max-height:540px)_and_(orientation:landscape)]:h-6 rounded-lg bg-[#1b1510] hover:bg-[#2a2117] border border-[#caa15a]/25 text-[#b8aa92] hover:text-[#f3ead7] flex items-center justify-center cursor-pointer"
            >
              <ChevronUp className="w-3.5 h-3.5 [@media(max-height:540px)_and_(orientation:landscape)]:w-3 [@media(max-height:540px)_and_(orientation:landscape)]:h-3" />
            </button>
            <button
              type="button"
              data-testid="guided-tutorial-close-btn"
              onClick={() => {
                sound.playClick();
                skipGuidedTutorial();
              }}
              aria-label="Rehberi kapat"
              title="Rehberi kapat"
              className="w-7 h-7 [@media(max-height:540px)_and_(orientation:landscape)]:w-6 [@media(max-height:540px)_and_(orientation:landscape)]:h-6 rounded-lg bg-[#1b1510] hover:bg-[#2a2117] border border-[#caa15a]/25 text-[#b8aa92] hover:text-[#f3ead7] flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5 [@media(max-height:540px)_and_(orientation:landscape)]:w-3 [@media(max-height:540px)_and_(orientation:landscape)]:h-3" />
            </button>
          </div>
        </div>

        {rewardBanner && (
          <div className="mt-1 text-[11px] font-bold text-emerald-300">
            Ödül kazanıldı: {rewardBanner}
          </div>
        )}

        {/* Expandable detail panel (collapsed by default so map stays unobstructed) */}
        {detailsOpen && (
          <div className="mt-2 pt-2 border-t border-[#caa15a]/20 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-[#b8aa92]">
              <span className="text-[#e0b86e] font-semibold inline-flex items-center gap-1">
                <Coins className="w-3 h-3 shrink-0" />
                Ödül: {step.rewardLabel}
              </span>
              <div className="flex items-center gap-1">
                {GUIDED_TUTORIAL_STEPS.map((s, idx) => (
                  <span
                    key={s.id}
                    className={`h-1.5 rounded-sm transition-all ${
                      idx < tutorial.stepIndex
                        ? 'w-3 bg-emerald-400/80'
                        : idx === tutorial.stepIndex
                        ? 'w-5 bg-[#e0b86e]'
                        : 'w-2 bg-[#2a2117]'
                    }`}
                  />
                ))}
              </div>
            </div>

            <p className="text-[11px] text-[#d4c8b4] leading-relaxed">
              {step.body}
            </p>

            {tutorial.stepIndex === 3 && tutorial.lastRecruitmentSummary && (
              <section
                data-testid="guided-recruitment-result"
                className="rounded-lg border border-sky-400/35 bg-sky-950/30 px-2.5 py-1.5 text-[10px] text-[#d4e5ef]"
              >
                <h4 className="mb-1 font-bold text-sky-200">Asker alımı · önce → sonra</h4>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono-num">
                  <span>
                    Ordu + kuyruk: {tutorial.lastRecruitmentSummary.troopsBefore.toLocaleString('tr-TR')} → {tutorial.lastRecruitmentSummary.troopsAfter.toLocaleString('tr-TR')}
                  </span>
                  <span>
                    Hafif teçhizat: {tutorial.lastRecruitmentSummary.equipmentLightBefore.toLocaleString('tr-TR')} → {tutorial.lastRecruitmentSummary.equipmentLightAfter.toLocaleString('tr-TR')}
                  </span>
                  <span>
                    Ağır teçhizat: {tutorial.lastRecruitmentSummary.equipmentHeavyBefore.toLocaleString('tr-TR')} → {tutorial.lastRecruitmentSummary.equipmentHeavyAfter.toLocaleString('tr-TR')}
                  </span>
                  <span>
                    Ulusal ikmal: {tutorial.lastRecruitmentSummary.supplyActiveTroopsBefore.toLocaleString('tr-TR')}/{tutorial.lastRecruitmentSummary.supplyCapacityBefore.toLocaleString('tr-TR')} → {tutorial.lastRecruitmentSummary.supplyActiveTroopsAfter.toLocaleString('tr-TR')}/{tutorial.lastRecruitmentSummary.supplyCapacityAfter.toLocaleString('tr-TR')}
                  </span>
                </div>
              </section>
            )}

            <div className="flex items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  skipGuidedTutorial();
                }}
                className="min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-semibold text-[#9d8f76] hover:text-[#f3ead7] whitespace-nowrap cursor-pointer"
              >
                Atla
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  advanceTutorialStepManually(awardTutorialBonus, isInOnlineMatch);
                }}
                className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[#231b13] hover:bg-[#31261b] border border-[#caa15a]/35 text-[11px] font-semibold text-[#e0b86e] whitespace-nowrap cursor-pointer"
              >
                Tamamla
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
