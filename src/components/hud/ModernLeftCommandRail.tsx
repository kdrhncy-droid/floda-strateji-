import React from 'react';
import {
  Coins,
  Hammer,
  Handshake,
  Landmark,
  Map as MapIcon,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react';
import { BottomDrawerTab } from '../../types/game';
import { sound } from '../../utils/soundEngine';
import {
  isTutorialHighlightTarget,
  type TutorialTargetId,
  useGuidedTutorialState,
} from '../../hooks/useGuidedTutorial';
import {
  AoH3PaintedEmblem,
  type AoH3PaintedEmblemId,
} from '../common/AoH3PaintedEmblem';

interface ModernLeftCommandRailProps {
  visualStyle?: 'original' | 'modern';
  activeTab: BottomDrawerTab;
  activeWarCount: number;
  techAdvantagePoints?: number;
  isNationalFocusIdle: boolean;
  onSetActiveTab: (tab: BottomDrawerTab) => void;
}

const MODERN_NAV_ITEMS: ReadonlyArray<{
  id: Exclude<BottomDrawerTab, 'NONE'>;
  label: string;
  emblemId: AoH3PaintedEmblemId;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  accentClass: string;
}> = [
  { id: 'TERRITORY', label: 'Eyalet', emblemId: 'nav_province', icon: MapIcon, accentClass: 'text-[#f0cf80]' },
  { id: 'ECONOMY', label: 'Ekonomi', emblemId: 'nav_economy', icon: TrendingUp, accentClass: 'text-[#6ee7b7]' },
  { id: 'ECONOMY_INVEST', label: 'Yatırım', emblemId: 'gold', icon: Coins, accentClass: 'text-[#fde047]' },
  { id: 'POPULATION_GROWTH', label: 'Nüfus', emblemId: 'population', icon: Users, accentClass: 'text-[#44a879]' },
  { id: 'TAX_EFFICIENCY', label: 'Verim', emblemId: 'nav_economy', icon: Coins, accentClass: 'text-[#c9973a]' },
  { id: 'MANPOWER_INVEST', label: 'Güç', emblemId: 'manpower', icon: UserPlus, accentClass: 'text-[#b04b56]' },
  { id: 'CONSTRUCTION', label: 'İnşaat', emblemId: 'nav_construction', icon: Hammer, accentClass: 'text-[#fbbf24]' },
  { id: 'DIPLOMACY', label: 'Diplomasi', emblemId: 'nav_diplomacy', icon: Handshake, accentClass: 'text-[#93c5fd]' },
  { id: 'GOVERNMENT', label: 'Yönetim', emblemId: 'nav_government', icon: Landmark, accentClass: 'text-[#e5c988]' },
];

/**
 * Unified Floating Labeled Command Rail shared by both FLODA Original
 * (using painted image emblems & warm obsidian-bronze-gold surfaces) and
 * Modern Tactical Overhaul Mod (using crisp Lucide vector icons & matte carbon-graphite).
 */
export const ModernLeftCommandRail: React.FC<ModernLeftCommandRailProps> = ({
  visualStyle = 'modern',
  activeTab,
  activeWarCount,
  techAdvantagePoints = 0,
  isNationalFocusIdle,
  onSetActiveTab,
}) => {
  const tutorialState = useGuidedTutorialState();
  const isModern = visualStyle === 'modern';
  const unspentTechPoints = Math.max(0, Math.floor(techAdvantagePoints));

  return (
    <nav
      aria-label={isModern ? 'Modern Komuta Çubuğu' : 'Komuta Çubuğu'}
      data-modern-left-rail="true"
      data-hud-visual-style={visualStyle}
      className={`hud-bottom-nav aoh3-nav modern-left-rail modern-left-rail-shell h-16 pb-safe grid grid-cols-9 items-center gap-0.5 sm:gap-1 px-1 sm:px-1.5 z-30 shrink-0 touch-manipulation ${
        isModern
          ? ''
          : 'bg-[#16120d]/96 border-[#caa15a]/45 shadow-[0_14px_34px_rgba(0,0,0,0.65)]'
      }`}
    >
      {MODERN_NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = activeTab === item.id;
        const isFocusAlert = item.id === 'GOVERNMENT' && isNationalFocusIdle;
        const isTechPointsAlert = item.id === 'GOVERNMENT' && unspentTechPoints > 0;
        const badgeCount = item.id === 'DIPLOMACY' ? activeWarCount : 0;
        const isTutorialHighlighted = isTutorialHighlightTarget(
          tutorialState,
          `nav-${item.id}` as TutorialTargetId
        );

        const activeBtnCls = isModern
          ? 'hud-nav-active !bg-[#f0eadc] !text-[#0c0d0f]'
          : 'hud-nav-active !bg-gradient-to-b !from-[#caa15a] !to-[#e0b86e] !text-[#14100c] shadow-[0_4px_14px_rgba(202,161,90,0.35)]';

        const alertLabelSuffix = [
          isFocusAlert ? 'Ulusal Odak Boşta' : '',
          isTechPointsAlert ? `${unspentTechPoints} Teknoloji Puanı Hazır` : '',
        ]
          .filter(Boolean)
          .join(' · ');

        return (
          <button
            key={item.id}
            type="button"
            data-testid={`nav-tab-${item.id.toLowerCase()}`}
            data-focus-idle={isFocusAlert ? 'true' : undefined}
            data-tech-points-ready={isTechPointsAlert ? 'true' : undefined}
            aria-pressed={isActive}
            aria-expanded={isActive}
            aria-label={alertLabelSuffix ? `${item.label} — ${alertLabelSuffix}` : item.label}
            title={alertLabelSuffix ? `${item.label} — ${alertLabelSuffix}` : item.label}
            onClick={() => {
              sound.playClick();
              onSetActiveTab(isActive ? 'NONE' : item.id);
            }}
            className={`hud-bottom-nav-btn modern-rail-item relative min-h-[48px] px-1 py-1.5 rounded-md flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
              isActive
                ? activeBtnCls
                : isFocusAlert
                ? 'hud-nav-idle hud-nav-focus-alert'
                : isTechPointsAlert
                ? 'hud-nav-idle hud-nav-tech-points-alert bg-amber-950/75 border border-amber-400/80 shadow-[0_0_12px_rgba(251,191,36,0.45)]'
                : isModern
                ? 'hud-nav-idle'
                : 'hud-nav-idle hover:bg-[#261d13]'
            }${isTutorialHighlighted ? ' tutorial-spotlight-ring' : ''}`}
          >
            {/* Active left accent bar on desktop floating rail */}
            {isActive && (
              <span
                aria-hidden="true"
                className={`hidden lg:block absolute left-0 top-2 bottom-2 w-[3px] rounded-r ${
                  isModern ? 'bg-[#0c0d0f]' : 'bg-[#14100c]'
                }`}
              />
            )}

            {isModern ? (
              <Icon
                className={`w-[18px] h-[18px] shrink-0 transition-transform ${
                  isActive
                    ? 'text-[#0c0d0f] scale-105'
                    : isFocusAlert
                    ? 'text-rose-200'
                    : isTechPointsAlert
                    ? 'text-amber-200'
                    : item.accentClass
                }`}
                strokeWidth={2.2}
              />
            ) : (
              <AoH3PaintedEmblem
                id={item.emblemId}
                size="md"
                className={`w-6 h-6 sm:w-7 sm:h-7 rounded-[6px] transition-transform ${
                  isActive
                    ? 'border-[#14100c]/80 ring-1 ring-[#fff1cc]/70 scale-[1.04]'
                    : isFocusAlert
                    ? 'border-rose-400/90 ring-1 ring-rose-500/75 shadow-[0_0_10px_rgba(244,63,94,0.65)]'
                    : isTechPointsAlert
                    ? 'border-amber-400/90 ring-1 ring-amber-400/75 shadow-[0_0_10px_rgba(251,191,36,0.65)]'
                    : 'border-[#caa15a]/55'
                }`}
                fallback={<Icon className="w-[18px] h-[18px] shrink-0" />}
              />
            )}

            <span
              className={`modern-rail-label text-[9.5px] font-bold tracking-tight leading-none truncate max-w-full ${
                isActive
                  ? isModern
                    ? 'text-[#0c0d0f]'
                    : 'text-[#14100c]'
                  : isFocusAlert
                  ? 'text-rose-100'
                  : isTechPointsAlert
                  ? 'text-amber-100'
                  : isModern
                  ? 'text-[#d4d7de]'
                  : 'text-[#e8dcc4]'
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

            {isTechPointsAlert && (
              <span
                aria-hidden="true"
                data-testid="nav-gov-tech-points-badge"
                className={`absolute top-1 ${
                  isFocusAlert ? 'left-1' : 'right-1'
                } min-w-[15px] h-[15px] px-1 rounded-full bg-amber-400 text-[#14100c] font-mono-num text-[9px] font-extrabold flex items-center justify-center shadow-[0_0_8px_rgba(251,191,36,0.9)]`}
              >
                +{unspentTechPoints > 9 ? '9' : unspentTechPoints}
              </span>
            )}

            {badgeCount > 0 && (
              <span
                aria-hidden="true"
                data-testid="nav-dip-war-badge"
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
