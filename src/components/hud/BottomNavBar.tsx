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
  const unspentAdvPoints = Math.max(0, Math.floor(techAdvantagePoints));
  const tabs = [
    { id: 'TERRITORY' as const, label: 'Eyalet', icon: Globe, badge: 0, badgeTone: 'war' as const },
    { id: 'ECONOMY' as const, label: 'Ekonomi', icon: TrendingUp, badge: 0, badgeTone: 'war' as const },
    { id: 'CONSTRUCTION' as const, label: 'İnşaat', icon: Hammer, badge: 0, badgeTone: 'war' as const },
    { id: 'MILITARY' as const, label: 'Ordu', icon: Swords, badge: 0, badgeTone: 'war' as const },
    {
      id: 'DIPLOMACY' as const,
      label: 'Diplomasi',
      icon: Handshake,
      badge: activeWarCount,
      badgeTone: 'war' as const,
    },
    {
      id: 'GOVERNMENT' as const,
      label: 'Yönetim',
      icon: Landmark,
      badge: unspentAdvPoints,
      badgeTone: 'advantage' as const,
    },
  ];

  return (
    <nav aria-label="Ana aksiyon şeridi" className="hud-bottom-nav aoh3-nav h-16 pb-safe hud-surface grid grid-cols-6 items-center z-30 shrink-0 px-1">
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = activeTab === tab.id;
        const ariaText =
          tab.badge > 0
            ? tab.badgeTone === 'advantage'
              ? `${tab.label} (${tab.badge} harcanmamış teknoloji avantaj puanı)`
              : `${tab.label} (${tab.badge} savaş)`
            : tab.label;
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
            }`}
            aria-pressed={isActive}
          >
            <Icon className="w-5 h-5 shrink-0" />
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
            <span className="text-[10px] font-semibold tracking-tight mt-1 whitespace-nowrap truncate max-w-[92%]">
              {tab.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
};

export const BottomNavBar = React.memo(BottomNavBarInner);
