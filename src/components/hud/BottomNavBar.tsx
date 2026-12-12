import React from 'react';
import {
  Globe,
  TrendingUp,
  Handshake,
  Landmark,
  Hammer,
  Swords,
} from 'lucide-react';
import { BottomDrawerTab } from '../../types/game';
import { sound } from '../../utils/soundEngine';
import { useTranslation } from '../../i18n/useTranslation';
import {
  AoH3PaintedEmblem,
  AoH3PaintedEmblemId,
} from '../common/AoH3PaintedEmblem';
import {
  isTutorialHighlightTarget,
  type TutorialTargetId,
  useGuidedTutorialState,
} from '../../hooks/useGuidedTutorial';
import { MODERN_UI_PROFILE_ID } from '../../data/modProfiles';
import { useModProfiles } from '../../hooks/useModProfiles';
import { ModernLeftCommandRail } from './ModernLeftCommandRail';

interface BottomNavBarProps {
  activeTab: BottomDrawerTab;
  activeWarCount: number;
  techAdvantagePoints?: number;
  isNationalFocusIdle?: boolean;
  onSetActiveTab: (tab: BottomDrawerTab) => void;
}

const BottomNavBarInner: React.FC<BottomNavBarProps> = ({
  activeTab,
  activeWarCount,
  isNationalFocusIdle = false,
  onSetActiveTab,
}) => {
  const { t } = useTranslation();
  const { activeProfile } = useModProfiles();
  const tutorialState = useGuidedTutorialState();
  if (activeProfile.id === MODERN_UI_PROFILE_ID) {
    return (
      <ModernLeftCommandRail
        activeTab={activeTab}
        activeWarCount={activeWarCount}
        isNationalFocusIdle={isNationalFocusIdle}
        onSetActiveTab={onSetActiveTab}
      />
    );
  }
  const tabs: ReadonlyArray<{
    id: Exclude<BottomDrawerTab, 'NONE'>;
    label: string;
    emblemId: AoH3PaintedEmblemId;
    icon: typeof Globe;
    badge: number;
    badgeTone: 'war' | 'advantage';
    focusIdleAlert?: boolean;
  }> = [
    {
      id: 'TERRITORY',
      label: t('nav.TERRITORY'),
      emblemId: 'nav_province',
      icon: Globe,
      badge: 0,
      badgeTone: 'war',
    },
    {
      id: 'ECONOMY',
      label: t('nav.ECONOMY'),
      emblemId: 'nav_economy',
      icon: TrendingUp,
      badge: 0,
      badgeTone: 'war',
    },
    {
      id: 'CONSTRUCTION',
      label: t('nav.CONSTRUCTION'),
      emblemId: 'nav_construction',
      icon: Hammer,
      badge: 0,
      badgeTone: 'war',
    },
    {
      id: 'MILITARY',
      label: t('nav.MILITARY'),
      emblemId: 'army',
      icon: Swords,
      badge: 0,
      badgeTone: 'war',
    },
    {
      id: 'DIPLOMACY',
      label: t('nav.DIPLOMACY'),
      emblemId: 'nav_diplomacy',
      icon: Handshake,
      badge: activeWarCount,
      badgeTone: 'war',
    },
    {
      id: 'GOVERNMENT',
      label: t('nav.GOVERNMENT'),
      emblemId: 'nav_government',
      icon: Landmark,
      badge: 0,
      badgeTone: 'advantage',
      focusIdleAlert: isNationalFocusIdle,
    },
  ];

  return (
    <nav aria-label={t('nav.barAria')} className="hud-bottom-nav aoh3-nav h-16 pb-safe hud-surface grid grid-cols-6 items-center z-30 shrink-0 px-1">
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = activeTab === tab.id;
        const isFocusAlert = Boolean(tab.focusIdleAlert);
        const ariaText = isFocusAlert
          ? `${tab.label} — Ulusal Odak Ağacı Boşta`
          : tab.badge > 0
            ? tab.badgeTone === 'advantage'
              ? t('nav.advBadgeAria', { label: tab.label, count: tab.badge })
              : t('nav.warBadgeAria', { label: tab.label, count: tab.badge })
            : tab.label;
        const isTutorialHighlighted = isTutorialHighlightTarget(
          tutorialState,
          `nav-${tab.id}` as TutorialTargetId
        );
        return (
          <button
            key={tab.id}
            data-testid={`nav-tab-${tab.id.toLowerCase()}`}
            data-focus-idle={isFocusAlert ? 'true' : undefined}
            title={ariaText}
            aria-label={ariaText}
            onClick={() => {
              sound.playClick();
              onSetActiveTab(isActive ? 'NONE' : tab.id);
            }}
            className={`hud-bottom-nav-btn relative min-h-[48px] flex flex-col items-center justify-center rounded-xl transition-colors ${
              isActive
                ? 'hud-nav-active'
                : isFocusAlert
                ? 'hud-nav-idle hud-nav-focus-alert'
                : 'hud-nav-idle'
            }${isTutorialHighlighted ? ' tutorial-spotlight-ring' : ''}`}
            aria-pressed={isActive}
          >
            <AoH3PaintedEmblem
              id={tab.emblemId}
              size="md"
              className={`w-6 h-6 sm:w-7 sm:h-7 rounded-[6px] transition-transform ${
                isActive
                  ? 'border-[#14100c]/80 ring-1 ring-[#fff1cc]/60 scale-[1.04]'
                  : isFocusAlert
                  ? 'border-rose-400/90 ring-1 ring-rose-500/75 shadow-[0_0_10px_rgba(244,63,94,0.65)]'
                  : 'border-[#c89d54]/45'
              }`}
              fallback={<Icon className="w-5 h-5 shrink-0" />}
            />
            {isFocusAlert && (
              <span
                aria-hidden="true"
                data-testid="nav-gov-focus-idle-dot"
                className="absolute top-1 right-1.5 w-2.5 h-2.5 rounded-full bg-rose-500 border border-[#14100c] shadow-[0_0_8px_rgba(244,63,94,0.95)]"
              />
            )}
            {tab.badge > 0 && (
              <span
                aria-hidden="true"
                data-testid={
                  tab.badgeTone === 'advantage'
                    ? 'nav-gov-advantage-badge'
                    : 'nav-dip-war-badge'
                }
                className={`absolute top-1 right-1 min-w-[16px] h-[16px] px-1 rounded-full text-[9px] font-mono-num font-bold leading-none flex items-center justify-center border border-[#14100c] ${
                  tab.badgeTone === 'advantage'
                    ? 'bg-amber-400 text-[#14100c] shadow-[0_0_8px_rgba(245,158,11,0.55)]'
                    : 'bg-rose-600 text-white'
                }`}
              >
                {tab.badgeTone === 'advantage' ? `+${tab.badge}` : tab.badge}
              </span>
            )}
            <span className="text-[10px] font-semibold tracking-tight mt-0.5 whitespace-nowrap truncate max-w-[94%]">
              {tab.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
};

export const BottomNavBar = React.memo(BottomNavBarInner);
