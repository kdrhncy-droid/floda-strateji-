import React from 'react';
import { ArrowLeft, Calendar, ChevronRight, Globe2, Swords } from 'lucide-react';
import { GAME_MODES } from '../../data/world2026Data';
import type { GameModeId } from '../../types/game';
import { sound } from '../../utils/soundEngine';
import scenario1440Art from '../../assets/images/floda_loading_siege_bastion_1795459892243.jpg';
import scenario1512Art from '../../assets/images/floda_loading_cavalry_charge_1795459893299.jpg';
import scenario1683Art from '../../assets/images/floda_main_menu_war_room_1795459892773.jpg';
import scenario1876Art from '../../assets/images/tech_steam_railway_1796498830103.jpg';
import scenario1934Art from '../../assets/images/unit_era3_mechanized_tank_1795830742883.jpg';
import scenario2026Art from '../../assets/images/unit_era4_modern_mbt_1795830746627.jpg';
import { ScenarioMapPreviewCanvas } from './ScenarioMapPreviewCanvas';

export interface NewGameScenarioSelectViewProps {
  selectedMode: GameModeId;
  warRoomArt: string;
  backdropBroken: boolean;
  onBackdropError: () => void;
  onBackToHome: () => void;
  onPickScenario: (mode: GameModeId) => void;
}

const SCENARIO_CARD_ARTWORK: Record<GameModeId, { src: string; objectPos: string }> = {
  EMPIRES_1440: { src: scenario1440Art, objectPos: 'center 38%' },
  EMPIRES_1512: { src: scenario1512Art, objectPos: 'center 35%' },
  EMPIRES_1683: { src: scenario1683Art, objectPos: 'center 42%' },
  SICK_MAN_1876: { src: scenario1876Art, objectPos: 'center 45%' },
  WW2_1934: { src: scenario1934Art, objectPos: 'center 45%' },
  STANDARD_2026: { src: scenario2026Art, objectPos: 'center 45%' },
};

function getScenarioYearBadge(modeId: GameModeId): string {
  switch (modeId) {
    case 'EMPIRES_1440':
      return '1440';
    case 'EMPIRES_1512':
      return '1512';
    case 'EMPIRES_1683':
      return '1683';
    case 'SICK_MAN_1876':
      return '1876';
    case 'WW2_1934':
      return '1934';
    default:
      return '2026';
  }
}

export const NewGameScenarioSelectView: React.FC<NewGameScenarioSelectViewProps> = ({
  selectedMode,
  warRoomArt,
  backdropBroken,
  onBackdropError,
  onBackToHome,
  onPickScenario,
}) => {
  return (
    <div
      data-testid="new-game-scenario-select"
      className="relative flex-1 w-full h-full flex flex-col overflow-hidden bg-[#110f0d]"
    >
      {/* Subtle War Room Backdrop */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none overflow-hidden"
      >
        {!backdropBroken && (
          <img
            src={warRoomArt}
            alt=""
            referrerPolicy="no-referrer"
            onError={onBackdropError}
            className="w-full h-full object-cover opacity-35"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-[#110f0d]/92 via-[#15120f]/82 to-[#110f0d]/96" />
      </div>

      {/* Header Bar */}
      <header className="relative z-10 flex items-center justify-between gap-3 px-4 sm:px-6 pl-[max(1rem,env(safe-area-inset-left,0px))] pr-[max(1rem,env(safe-area-inset-right,0px))] py-3 pt-[max(0.65rem,env(safe-area-inset-top,0px))] [@media(max-height:540px)_and_(orientation:landscape)]:py-1.5 [@media(max-height:540px)_and_(orientation:landscape)]:pt-[max(0.375rem,env(safe-area-inset-top,0px))] border-b border-[#c89d54]/35 bg-[#14110e]/92 backdrop-blur-md shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            data-testid="back-to-home-btn"
            onClick={() => {
              sound.playClick();
              onBackToHome();
            }}
            className="min-h-[38px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[32px] px-3 py-1.5 rounded-lg bg-[#231d16] hover:bg-[#30271d] border border-[#c89d54]/35 text-xs font-semibold text-[#e6c580] flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Ana Menü</span>
          </button>
          <div className="min-w-0">
            <h1
              id="title-menu-heading"
              className="font-display text-sm sm:text-lg font-bold tracking-wide text-[#f5ecd9] truncate"
            >
              Senaryo Seç
            </h1>
          </div>
        </div>

        <div className="hidden sm:flex items-center gap-2 text-xs text-[#cbbda4] shrink-0">
          <Globe2 className="w-4 h-4 text-[#d4aa5a]" />
          <span>Bir çağ seç, ardından haritada devletini belirle</span>
        </div>
      </header>

      {/* Scenario Cards Grid */}
      <main className="relative z-10 flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 sm:px-6 pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] py-4 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] [@media(max-height:540px)_and_(orientation:landscape)]:py-2 [@media(max-height:540px)_and_(orientation:landscape)]:pb-[max(0.5rem,env(safe-area-inset-bottom,0px))] flex flex-col">
        <div className="max-w-5xl w-full mx-auto my-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 [@media(max-height:540px)_and_(orientation:landscape)]:grid-cols-3 [@media(max-height:540px)_and_(orientation:landscape)]:gap-2">
          {GAME_MODES.map((mode) => {
            const isCurrent = selectedMode === mode.id;
            const yearLabel = getScenarioYearBadge(mode.id);
            const art = SCENARIO_CARD_ARTWORK[mode.id] || SCENARIO_CARD_ARTWORK.STANDARD_2026;
            return (
              <button
                key={mode.id}
                type="button"
                data-testid={`scenario-card-${mode.id.toLowerCase()}`}
                onClick={() => {
                  sound.playClick();
                  onPickScenario(mode.id);
                }}
                className={`group text-left rounded-xl border overflow-hidden flex flex-col justify-between transition-all cursor-pointer ${
                  isCurrent
                    ? 'bg-gradient-to-b from-[#2b2115]/95 to-[#18130e]/95 border-[#e0bc78] shadow-[0_8px_28px_rgba(202,161,90,0.2)]'
                    : 'bg-[#17130f]/92 border-[#3c3226] hover:border-[#c89d54]/75 hover:bg-[#1f1913]/95'
                }`}
              >
                {/* Zoomed-out Real Scenario World Map Preview */}
                <div className="relative w-full h-28 sm:h-32 [@media(max-height:540px)_and_(orientation:landscape)]:h-16 overflow-hidden bg-[#0c1620] shrink-0">
                  <ScenarioMapPreviewCanvas
                    modeId={mode.id}
                    alt={`${mode.name} dünya haritası`}
                    fallbackSrc={art.src}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#17130f] via-transparent to-transparent pointer-events-none" />
                  <div className="absolute top-2 left-2.5 right-2.5 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#120e0b]/85 border border-[#c89d54]/50 font-mono-num text-[11px] font-extrabold text-[#f0cf88]">
                      <Calendar className="w-3 h-3 text-[#c89d54]" />
                      <span>{yearLabel}</span>
                    </span>
                    {isCurrent && (
                      <span className="px-2 py-0.5 rounded-md bg-[#c89d54] text-[#14100c] text-[10px] font-extrabold">
                        Seçili
                      </span>
                    )}
                  </div>
                </div>

                {/* Card Copy */}
                <div className="p-3 sm:p-3.5 [@media(max-height:540px)_and_(orientation:landscape)]:p-2 flex-1 flex flex-col justify-between gap-2">
                  <div className="space-y-1 [@media(max-height:540px)_and_(orientation:landscape)]:space-y-0.5">
                    <h2 className="font-display text-sm sm:text-base [@media(max-height:540px)_and_(orientation:landscape)]:text-xs font-bold text-[#faf2e0] group-hover:text-[#f0cf88] leading-snug">
                      {mode.name}
                    </h2>
                    <div className="text-[11px] [@media(max-height:540px)_and_(orientation:landscape)]:text-[10px] font-semibold text-[#d4b06a]">
                      {mode.subtitle}
                    </div>
                    <p className="text-[11px] [@media(max-height:540px)_and_(orientation:landscape)]:text-[9.5px] text-[#bfb29b] leading-relaxed line-clamp-2">
                      {mode.description}
                    </p>
                  </div>

                  <div className="pt-2 [@media(max-height:540px)_and_(orientation:landscape)]:pt-1 border-t border-[#342a1f] flex items-center justify-between text-[11px] font-bold text-[#e6c580]">
                    <span className="inline-flex items-center gap-1.5">
                      <Swords className="w-3.5 h-3.5" />
                      <span>Haritayı Aç</span>
                    </span>
                    <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </main>
    </div>
  );
};
