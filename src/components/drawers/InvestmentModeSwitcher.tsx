import React from 'react';
import { Coins, Percent, UserPlus, Users } from 'lucide-react';
import type { BottomDrawerTab } from '../../types/game';
import { sound } from '../../utils/soundEngine';

export type InvestmentDrawerTab =
  | 'ECONOMY_INVEST'
  | 'POPULATION_GROWTH'
  | 'TAX_EFFICIENCY'
  | 'MANPOWER_INVEST';

export const INVESTMENT_DRAWER_TABS: ReadonlyArray<{
  id: InvestmentDrawerTab;
  label: string;
  title: string;
  accentActiveClass: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'ECONOMY_INVEST',
    label: 'Ekonomi',
    title: 'Ekonomiye Yatırım',
    accentActiveClass: 'bg-[#caa15a] text-[#14100c] border-[#f0cf80]',
    icon: Coins,
  },
  {
    id: 'POPULATION_GROWTH',
    label: 'Nüfus',
    title: 'Nüfus Artış Hızını Artır',
    accentActiveClass: 'bg-emerald-500/90 text-[#0c1612] border-emerald-300',
    icon: Users,
  },
  {
    id: 'TAX_EFFICIENCY',
    label: 'Verim',
    title: 'Vergi Verimliliğini Artır',
    accentActiveClass: 'bg-amber-400 text-[#16110a] border-amber-200',
    icon: Percent,
  },
  {
    id: 'MANPOWER_INVEST',
    label: 'İnsan Gücü',
    title: 'İnsan Gücünü Artır',
    accentActiveClass: 'bg-rose-400 text-[#1b0c0f] border-rose-200',
    icon: UserPlus,
  },
];

export function isInvestmentDrawerTab(tab: BottomDrawerTab): tab is InvestmentDrawerTab {
  return (
    tab === 'ECONOMY_INVEST' ||
    tab === 'POPULATION_GROWTH' ||
    tab === 'TAX_EFFICIENCY' ||
    tab === 'MANPOWER_INVEST'
  );
}

interface InvestmentModeSwitcherProps {
  activeTab: InvestmentDrawerTab;
  onSelectTab: (tab: InvestmentDrawerTab) => void;
}

/**
 * 4-way segmented switcher inside the unified Yatırım Merkezi drawer,
 * consolidating Economy, Population Growth, Tax Efficiency, and Manpower investments
 * under a single left-rail entry.
 */
export const InvestmentModeSwitcher: React.FC<InvestmentModeSwitcherProps> = ({
  activeTab,
  onSelectTab,
}) => {
  return (
    <div
      role="tablist"
      aria-label="Yatırım modu seçimi"
      data-testid="investment-mode-switcher"
      className="grid grid-cols-4 gap-1 px-3 sm:px-4 py-1.5 bg-[#110d09] border-b border-[#caa15a]/25 shrink-0"
    >
      {INVESTMENT_DRAWER_TABS.map((mode) => {
        const Icon = mode.icon;
        const isActive = activeTab === mode.id;
        return (
          <button
            key={mode.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            data-testid={`invest-mode-tab-${mode.id.toLowerCase()}`}
            title={mode.title}
            onClick={() => {
              if (isActive) return;
              sound.playClick();
              onSelectTab(mode.id);
            }}
            className={`min-h-[34px] px-1.5 py-1 rounded-lg border text-[10.5px] font-bold flex items-center justify-center gap-1 whitespace-nowrap transition-colors cursor-pointer ${
              isActive
                ? mode.accentActiveClass
                : 'bg-[#1a140e] hover:bg-[#261d14] text-[#d9ccb4] border-[#caa15a]/25'
            }`}
          >
            <Icon className="w-3 h-3 shrink-0" />
            <span className="truncate">{mode.label}</span>
          </button>
        );
      })}
    </div>
  );
};
