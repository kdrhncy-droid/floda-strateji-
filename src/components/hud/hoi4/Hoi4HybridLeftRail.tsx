import React from 'react';
import { Coins } from 'lucide-react';
import {
  ArmyHelmetEmblem,
  DiplomacyHandshakeEmblem,
  FocusGearEmblem,
  ProductionAnvilEmblem,
  ScienceBeakerEmblem,
  TradeScaleEmblem,
} from './Hoi4TacticalIcons';
import { NationFlagCanvasBadge } from '../../../map/nationFlagRenderer';
import { useGameStore } from '../../../store/useGameStore';
import { BottomDrawerTab, Nation } from '../../../types/game';
import { cleanNationName, formatTroops } from '../../../utils/formatters';
import { sound } from '../../../utils/soundEngine';

export interface Hoi4HybridLeftRailProps {
  activeTab: BottomDrawerTab;
  activeWarCount: number;
  playerNation: Nation;
  totalTroops: number;
  divisionCount: number;
  onSetActiveTab: (tab: BottomDrawerTab) => void;
  onOpenTechTreeModal: () => void;
  onFocusBestArmy: () => void;
}

export const Hoi4HybridLeftRail: React.FC<Hoi4HybridLeftRailProps> = ({
  activeTab,
  activeWarCount,
  playerNation,
  totalTroops,
  divisionCount,
  onSetActiveTab,
  onOpenTechTreeModal,
  onFocusBestArmy,
}) => {
  const showFocusTreeModal = useGameStore((s) => s.showFocusTreeModal);
  const setShowFocusTreeModal = useGameStore((s) => s.setShowFocusTreeModal);
  const hasActiveResearch = Boolean(playerNation.activeResearch);
  const hasActiveFocus = Boolean(playerNation.activeNationalFocus);

  const toggleTab = (tab: BottomDrawerTab) => {
    sound.playClick();
    onSetActiveTab(activeTab === tab ? 'NONE' : tab);
  };

  const navItems: Array<{
    id: string;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
    active: boolean;
    badge?: boolean;
    onClick: () => void;
  }> = [
    {
      id: 'focus',
      label: 'Odak',
      Icon: FocusGearEmblem,
      active: showFocusTreeModal,
      badge: !hasActiveFocus,
      onClick: () => {
        sound.playClick();
        setShowFocusTreeModal(!showFocusTreeModal);
      },
    },
    {
      id: 'tech',
      label: 'Bilim',
      Icon: ScienceBeakerEmblem,
      active: false,
      badge: !hasActiveResearch || (playerNation.techAdvantagePoints ?? 0) > 0,
      onClick: () => {
        sound.playClick();
        onOpenTechTreeModal();
      },
    },
    {
      id: 'prod',
      label: 'Üretim',
      Icon: ProductionAnvilEmblem,
      active: activeTab === 'CONSTRUCTION',
      onClick: () => toggleTab('CONSTRUCTION'),
    },
    {
      id: 'trade',
      label: 'Ticaret',
      Icon: TradeScaleEmblem,
      active: activeTab === 'ECONOMY',
      onClick: () => toggleTab('ECONOMY'),
    },
    {
      id: 'invest',
      label: 'Yatırım',
      Icon: Coins,
      active: activeTab === 'ECONOMY_INVEST',
      onClick: () => toggleTab('ECONOMY_INVEST'),
    },
    {
      id: 'diplo',
      label: 'Diplomasi',
      Icon: DiplomacyHandshakeEmblem,
      active: activeTab === 'DIPLOMACY',
      badge: activeWarCount > 0,
      onClick: () => toggleTab('DIPLOMACY'),
    },
    {
      id: 'army',
      label: 'Ordu',
      Icon: ArmyHelmetEmblem,
      active: activeTab === 'MILITARY',
      onClick: () => toggleTab('MILITARY'),
    },
  ];

  const commanderTitle = playerNation.ruler?.name
    ? `${playerNation.ruler.name}`
    : `${cleanNationName(playerNation.name)} Komutanlığı`;

  return (
    <>
      {/* Left Vertical Tab Rail */}
      <nav
        data-testid="hoi4-hybrid-left-rail"
        aria-label="Hızlı yönetim menüleri"
        className="fixed left-[max(0.35rem,env(safe-area-inset-left,0px))] top-[3.6rem] [@media(max-height:540px)]:top-[2.95rem] z-35 pointer-events-auto flex flex-col gap-1 p-1 rounded-md bg-[#161b22]/96 border border-slate-700/80 shadow-xl w-[54px] sm:w-[60px]"
      >
        {navItems.map((item) => {
          const Icon = item.Icon;
          return (
            <button
              key={item.id}
              type="button"
              data-testid={`hoi4-left-tab-${item.id}`}
              onClick={item.onClick}
              aria-label={item.label}
              aria-pressed={item.active}
              className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 [@media(max-height:540px)]:py-1 px-0.5 rounded border text-center cursor-pointer transition-colors ${
                item.active
                  ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                  : 'bg-[#1f2631]/90 border-slate-700/75 text-slate-300 hover:border-slate-500 hover:text-white'
              }`}
            >
              <Icon className="w-5 h-5 [@media(max-height:540px)]:w-4 [@media(max-height:540px)]:h-4" />
              <span className="text-[9px] font-bold tracking-tight leading-none truncate max-w-full">
                {item.label}
              </span>
              {item.badge && (
                <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-amber-400" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Top-Left Floating Commander Banner (right beside Left Rail) */}
      <button
        type="button"
        data-testid="hoi4-commander-card"
        onClick={() => {
          sound.playClick();
          onFocusBestArmy();
        }}
        aria-label={`Başkomutan ${commanderTitle} — ${divisionCount} tümen`}
        className="fixed left-[calc(max(0.35rem,env(safe-area-inset-left,0px))+62px)] sm:left-[calc(max(0.35rem,env(safe-area-inset-left,0px))+68px)] top-[3.6rem] [@media(max-height:540px)]:top-[2.95rem] z-30 pointer-events-auto flex items-center gap-2 rounded-md bg-[#161b22]/94 hover:bg-[#1d242e] border border-slate-700/80 hover:border-sky-400/70 px-2 py-1 shadow-xl cursor-pointer transition-colors max-w-[240px]"
      >
        <div className="shrink-0 w-7 h-7 rounded border border-slate-500/70 overflow-hidden bg-slate-900">
          <NationFlagCanvasBadge
            nationId={playerNation.id}
            flagCode={playerNation.flagCode}
            color={playerNation.color}
            className="w-full h-full block"
          />
        </div>
        <div className="flex flex-col items-start min-w-0 text-left">
          <div className="text-[10.5px] font-bold text-slate-100 truncate max-w-[168px]">
            {commanderTitle} · {divisionCount} Tümen
          </div>
          <div className="text-[9.5px] font-mono-num text-sky-300 flex items-center gap-1.5">
            <span>{formatTroops(totalTroops)} Mevcut</span>
            <span className="text-slate-500">•</span>
            <span className="text-emerald-300">Hazır</span>
          </div>
        </div>
      </button>
    </>
  );
};
