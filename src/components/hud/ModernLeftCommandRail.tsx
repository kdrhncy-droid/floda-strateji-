import React from 'react';
import {
  Hammer,
  Handshake,
  Landmark,
  Map as MapIcon,
  Swords,
  TrendingUp,
} from 'lucide-react';
import { BottomDrawerTab } from '../../types/game';
import { sound } from '../../utils/soundEngine';
import {
  isTutorialHighlightTarget,
  type TutorialTargetId,
  useGuidedTutorialState,
} from '../../hooks/useGuidedTutorial';

interface ModernLeftCommandRailProps {
  activeTab: BottomDrawerTab;
  activeWarCount: number;
  isNationalFocusIdle: boolean;
  onSetActiveTab: (tab: BottomDrawerTab) => void;
}

const MODERN_NAV_ITEMS: ReadonlyArray<{
  id: Exclude<BottomDrawerTab, 'NONE'>;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  accentClass: string;
}> = [
  { id: 'TERRITORY', label: 'Eyalet', icon: MapIcon, accentClass: 'text-[#f0cf80]' },
  { id: 'ECONOMY', label: 'Ekonomi', icon: TrendingUp, accentClass: 'text-[#6ee7b7]' },
  { id: 'CONSTRUCTION', label: 'İnşaat', icon: Hammer, accentClass: 'text-[#fbbf24]' },
  { id: 'MILITARY', label: 'Ordu', icon: Swords, accentClass: 'text-[#fca5a5]' },
  { id: 'DIPLOMACY', label: 'Diplomasi', icon: Handshake, accentClass: 'text-[#93c5fd]' },
  { id: 'GOVERNMENT', label: 'Yönetim', icon: Landmark, accentClass: 'text-[#e5c988]' },
];

/**
 * Modern Floating Labeled Tactical Command Rail.
 * Strictly active ONLY when the Modern Tactical Overhaul Mod is enabled:
 * displays clear vector icon + Turkish label for every command drawer with
 * a signature left champagne accent bar and pulsing national-focus alert.
 */
export const ModernLeftCommandRail: React.FC<ModernLeftCommandRailProps> = ({
  activeTab,
  activeWarCount,
  isNationalFocusIdle,
  onSetActiveTab,
}) => {
  const tutorialState = useGuidedTutorialState();

  return (
    <nav
      aria-label="Modern Komuta Çubuğu"
      data-modern-left-rail="true"
      className="hud-bottom-nav aoh3-nav modern-left-rail h-16 pb-safe grid grid-cols-6 items-center gap-1 px-1.5 z-30 shrink-0 touch-manipulation"
    >
      {MODERN_NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = activeTab === item.id;
        const isFocusAlert = item.id === 'GOVERNMENT' && isNationalFocusIdle;
        const badgeCount = item.id === 'DIPLOMACY' ? activeWarCount : 0;
        const isTutorialHighlighted = isTutorialHighlightTarget(
          tutorialState,
          `nav-${item.id}` as TutorialTargetId
        );

        return (
          <button
            key={item.id}
            type="button"
            data-testid={`nav-tab-${item.id.toLowerCase()}`}
            data-focus-idle={isFocusAlert ? 'true' : undefined}
            aria-pressed={isActive}
            aria-label={isFocusAlert ? `${item.label} — Ulusal Odak Boşta` : item.label}
            title={isFocusAlert ? `${item.label} — Ulusal Odak Ağacı Boşta` : item.label}
            onClick={() => {
              sound.playClick();
              onSetActiveTab(isActive ? 'NONE' : item.id);
            }}
            className={`hud-bottom-nav-btn modern-rail-item relative min-h-[48px] px-1 py-1.5 rounded-md flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
              isActive
                ? 'hud-nav-active !bg-[#f0eadc] !text-[#0c0d0f]'
                : isFocusAlert
                ? 'hud-nav-idle hud-nav-focus-alert'
                : 'hud-nav-idle'
            }${isTutorialHighlighted ? ' tutorial-spotlight-ring' : ''}`}
          >
            {/* Active left accent bar on desktop floating rail */}
            {isActive && (
              <span
                aria-hidden="true"
                className="hidden lg:block absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-[#0c0d0f]"
              />
            )}

            <Icon
              className={`w-[18px] h-[18px] shrink-0 transition-transform ${
                isActive ? 'text-[#0c0d0f] scale-105' : isFocusAlert ? 'text-rose-200' : item.accentClass
              }`}
              strokeWidth={2.2}
            />

            <span
              className={`text-[9.5px] font-bold tracking-tight leading-none truncate max-w-full ${
                isActive ? 'text-[#0c0d0f]' : isFocusAlert ? 'text-rose-100' : 'text-[#d4d7de]'
              }`}
            >
              {item.label}
            </span>

            {isFocusAlert && (
              <span
                aria-hidden="true"
                data-testid="nav-gov-focus-idle-dot"
                className="absolute top-1 right-1 w-2 h-2 rounded-full bg-rose-400 border border-[#121317] shadow-[0_0_8px_rgba(244,63,94,0.95)]"
              />
            )}

            {badgeCount > 0 && (
              <span
                aria-hidden="true"
                className="absolute top-1 right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-rose-500 text-white font-mono-num text-[9px] font-extrabold flex items-center justify-center shadow"
              >
                {badgeCount > 9 ? '9+' : badgeCount}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
};
