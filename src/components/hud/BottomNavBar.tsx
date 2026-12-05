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

interface BottomNavBarProps {
  activeTab: BottomDrawerTab;
  activeWarCount: number;
  techAdvantagePoints?: number;
  onSetActiveTab: (tab: BottomDrawerTab) => void;
}

const BottomNavBarInner: React.FC<BottomNavBarProps> = ({
  activeTab,
  activeWarCount,
  techAdvantagePoints = 0,
  onSetActiveTab,
}) => {
  const { t } = useTranslation();
  const tutorialState = useGuidedTutorialState();
  const unspentAdvPoints = Math.max(0, Math.floor(techAdvantagePoints));
  const tabs: ReadonlyArray<{
    id: Exclude<BottomDrawerTab, 'NONE'>;
    label: string;
    emblemId: AoH3PaintedEmblemId;
    icon: typeof Globe;
    badge: number;
    badgeTone: 'war' | 'advantage';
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
      badge: unspentAdvPoints,
      badgeTone: 'advantage',
    },
  ];

  return (
    <nav aria-label={t('nav.barAria')} className="hud-bottom-nav aoh3-nav h-16 pb-safe hud-surface grid grid-cols-6 items-center z-30 shrink-0 px-1">
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = activeTab === tab.id;
        const ariaText =
          tab.badge > 0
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
            title={ariaText}
            aria-label={ariaText}
            onClick={() => {
              sound.playClick();
              onSetActiveTab(isActive ? 'NONE' : tab.id);
            }}
            className={`hud-bottom-nav-btn relative min-h-[48px] flex flex-col items-center justify-center rounded-xl transition-colors ${
              isActive
                ? 'hud-nav-active'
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
                  : 'border-[#c89d54]/45'
              }`}
              fallback={<Icon className="w-5 h-5 shrink-0" />}
            />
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
