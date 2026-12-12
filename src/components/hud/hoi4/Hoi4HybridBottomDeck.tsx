import React from 'react';
import { Pause, Play } from 'lucide-react';
import {
  AirWingEmblem,
  AttackSwordEmblem,
  BattleArrowEmblem,
  DefenseShieldEmblem,
  EntrenchShovelEmblem,
  NavalAnchorEmblem,
  RecruitTroopEmblem,
  WarCrosshairsEmblem,
} from './Hoi4TacticalIcons';
import type { GameStoreState } from '../../../store/storeTypes';
import type { BottomDrawerTab, Nation, Territory } from '../../../types/game';
import { cleanProvinceName, formatTroops } from '../../../utils/formatters';
import { sound } from '../../../utils/soundEngine';
import type { MapMacroMode } from '../MapModePillBar';
import type { InspectedLandArmy } from '../SelectedArmyHudBar';

export interface Hoi4HybridBottomDeckProps {
  playerNation: Nation;
  playerNationId: string;
  territories: Record<string, Territory>;
  selectedTerritory: Territory | null;
  inspectedLandArmy: InspectedLandArmy | null;
  armyOrderSourceId: string | null;
  speed: number;
  activeTab: BottomDrawerTab;
  macroMode: MapMacroMode;
  onSetActiveTab: (tab: BottomDrawerTab) => void;
  onActivateMacroMode: (mode: MapMacroMode) => void;
  onOpenTechTreeModal: () => void;
  actions: GameStoreState;
}

export const Hoi4HybridBottomDeck: React.FC<Hoi4HybridBottomDeckProps> = ({
  playerNation,
  playerNationId,
  territories,
  selectedTerritory,
  inspectedLandArmy,
  armyOrderSourceId,
  speed,
  activeTab,
  macroMode,
  onSetActiveTab,
  onActivateMacroMode,
  onOpenTechTreeModal,
  actions,
}) => {
  const isPaused = speed === 0;
  const inspectedTerritoryId =
    inspectedLandArmy?.kind === 'PROVINCE_STACK'
      ? inspectedLandArmy.territory.id
      : inspectedLandArmy?.kind === 'MARCHING'
      ? inspectedLandArmy.movement.fromTerritoryId
      : selectedTerritory?.id ?? playerNation.capitalTerritoryId ?? null;

  const activeTerritory = inspectedTerritoryId
    ? territories[inspectedTerritoryId]
    : null;
  const isPlayerOwned = Boolean(
    activeTerritory && activeTerritory.ownerId === playerNationId
  );

  const selectedLabel =
    inspectedLandArmy?.kind === 'MARCHING'
      ? `${cleanProvinceName(territories[inspectedLandArmy.movement.fromTerritoryId]?.name || '')} → ${cleanProvinceName(territories[inspectedLandArmy.movement.toTerritoryId]?.name || '')}`
      : activeTerritory
      ? `${cleanProvinceName(activeTerritory.name)} Ordusu`
      : 'Başkomutanlık · Merkez Karargah';

  const selectedTroops =
    inspectedLandArmy?.kind === 'MARCHING'
      ? inspectedLandArmy.movement.troops
      : activeTerritory?.garrison ?? 0;

  const isOrderingFromHere = Boolean(
    armyOrderSourceId && activeTerritory && armyOrderSourceId === activeTerritory.id
  );

  const handleMoveOrAttack = () => {
    sound.playClick();
    if (activeTerritory && isPlayerOwned) {
      actions.setArmyOrderSourceId(isOrderingFromHere ? null : activeTerritory.id);
      return;
    }
    onActivateMacroMode(macroMode === 'BATCH_MARCH' ? 'NONE' : 'BATCH_MARCH');
  };

  const handleDefend = () => {
    sound.playClick();
    if (activeTerritory && isPlayerOwned) {
      actions.gatherAllArmies(activeTerritory.id, 0.5);
      return;
    }
    onSetActiveTab(activeTab === 'MILITARY' ? 'NONE' : 'MILITARY');
  };

  const handleEntrench = () => {
    sound.playClick();
    if (activeTerritory && isPlayerOwned) {
      actions.upgradeBuilding(activeTerritory.id, 'fortress');
      return;
    }
    onSetActiveTab(activeTab === 'CONSTRUCTION' ? 'NONE' : 'CONSTRUCTION');
  };

  return (
    <div
      data-testid="hoi4-hybrid-bottom-deck"
      className="fixed bottom-[max(0.35rem,env(safe-area-inset-bottom,0px))] inset-x-0 z-35 pointer-events-none px-2 flex items-end justify-between gap-2 max-w-[1920px] mx-auto"
    >
      {/* Left Spacer to preserve map breathing room beside left rail */}
      <div className="hidden md:block w-[62px] shrink-0" />

      {/* Center Compact Selected Army / Province Command Card */}
      <div className="pointer-events-auto mx-auto rounded-md bg-[#161b22]/96 border border-slate-700/85 px-2.5 py-1.5 shadow-2xl flex flex-col gap-1 min-w-[240px] max-w-[390px]">
        <div className="flex items-center justify-between gap-2 border-b border-slate-700/60 pb-1">
          <button
            type="button"
            data-testid="hoi4-open-province-btn"
            onClick={() => {
              sound.playClick();
              onSetActiveTab(activeTab === 'TERRITORY' ? 'NONE' : 'TERRITORY');
            }}
            className="text-[11px] font-bold text-slate-100 hover:text-sky-300 truncate flex items-center gap-1.5 cursor-pointer"
          >
            <span className="truncate">{selectedLabel}</span>
            <span className="px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/50 text-[9px] text-sky-200 shrink-0">
              Eyalet
            </span>
          </button>
          <div className="text-[10.5px] font-mono-num font-bold text-sky-300 shrink-0">
            {formatTroops(selectedTroops)} Asker
          </div>
        </div>

        <div className="grid grid-cols-4 gap-1">
          <button
            type="button"
            data-testid="hoi4-cmd-move"
            onClick={handleMoveOrAttack}
            aria-pressed={isOrderingFromHere}
            className={`px-2 py-1 rounded border text-[10.5px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
              isOrderingFromHere
                ? 'bg-sky-500/30 border-sky-400 text-sky-100'
                : 'bg-[#202733] border-slate-600/80 text-slate-200 hover:border-sky-400'
            }`}
          >
            <WarCrosshairsEmblem className="w-3.5 h-3.5 shrink-0" />
            <span>Hareket</span>
          </button>

          <button
            type="button"
            data-testid="hoi4-cmd-attack"
            onClick={handleMoveOrAttack}
            className="px-2 py-1 rounded border bg-rose-950/85 border-rose-500/60 text-rose-100 hover:bg-rose-900 text-[10.5px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors"
          >
            <AttackSwordEmblem className="w-3.5 h-3.5 shrink-0" />
            <span>Taarruz</span>
          </button>

          <button
            type="button"
            data-testid="hoi4-cmd-defend"
            onClick={handleDefend}
            className="px-2 py-1 rounded border bg-emerald-950/80 border-emerald-500/55 text-emerald-100 hover:bg-emerald-900 text-[10.5px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors"
          >
            <DefenseShieldEmblem className="w-3.5 h-3.5 shrink-0" />
            <span>Savun</span>
          </button>

          <button
            type="button"
            data-testid="hoi4-cmd-entrench"
            onClick={handleEntrench}
            className="px-2 py-1 rounded border bg-[#202733] border-slate-600/80 text-slate-200 hover:border-amber-400 text-[10.5px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors"
          >
            <EntrenchShovelEmblem className="w-3.5 h-3.5 shrink-0" />
            <span>Siper Al</span>
          </button>
        </div>
      </div>

      {/* Bottom-Right Action Tiles + Hero Circular Cyan EXECUTE / PLAY CTA */}
      <div className="pointer-events-auto flex items-end gap-1.5 shrink-0">
        <div className="hidden sm:flex items-center gap-1 rounded-md bg-[#161b22]/96 border border-slate-700/85 p-1 shadow-xl">
          <button
            type="button"
            data-testid="hoi4-action-arrow"
            onClick={() => {
              sound.playClick();
              onActivateMacroMode(macroMode === 'BATCH_MARCH' ? 'NONE' : 'BATCH_MARCH');
            }}
            aria-pressed={macroMode === 'BATCH_MARCH'}
            className={`w-[58px] py-1 px-1 rounded border flex flex-col items-center gap-0.5 cursor-pointer transition-colors ${
              macroMode === 'BATCH_MARCH'
                ? 'bg-rose-500/25 border-rose-400 text-rose-100'
                : 'bg-[#1f2631] border-slate-700 text-slate-200 hover:border-rose-400'
            }`}
          >
            <BattleArrowEmblem className="w-4 h-4 shrink-0" />
            <span className="text-[8.5px] font-bold leading-none">Saldırı Oku</span>
          </button>

          <button
            type="button"
            data-testid="hoi4-action-air"
            onClick={() => {
              sound.playClick();
              onOpenTechTreeModal();
            }}
            className="w-[52px] py-1 px-1 rounded border bg-[#1f2631] border-slate-700 text-slate-200 hover:border-sky-400 flex flex-col items-center gap-0.5 cursor-pointer transition-colors"
          >
            <AirWingEmblem className="w-4 h-4 shrink-0" />
            <span className="text-[8.5px] font-bold leading-none">Hava</span>
          </button>

          <button
            type="button"
            data-testid="hoi4-action-navy"
            onClick={() => {
              sound.playClick();
              onSetActiveTab(activeTab === 'MILITARY' ? 'NONE' : 'MILITARY');
            }}
            aria-pressed={activeTab === 'MILITARY'}
            className={`w-[52px] py-1 px-1 rounded border flex flex-col items-center gap-0.5 cursor-pointer transition-colors ${
              activeTab === 'MILITARY'
                ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                : 'bg-[#1f2631] border-slate-700 text-slate-200 hover:border-sky-400'
            }`}
          >
            <NavalAnchorEmblem className="w-4 h-4 shrink-0" />
            <span className="text-[8.5px] font-bold leading-none">Donanma</span>
          </button>

          <button
            type="button"
            data-testid="hoi4-action-recruit"
            onClick={() => {
              sound.playClick();
              onActivateMacroMode(
                macroMode === 'RECRUIT_INFANTRY' ? 'NONE' : 'RECRUIT_INFANTRY'
              );
            }}
            aria-pressed={macroMode === 'RECRUIT_INFANTRY'}
            className={`w-[52px] py-1 px-1 rounded border flex flex-col items-center gap-0.5 cursor-pointer transition-colors ${
              macroMode === 'RECRUIT_INFANTRY'
                ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100'
                : 'bg-[#1f2631] border-slate-700 text-slate-200 hover:border-emerald-400'
            }`}
          >
            <RecruitTroopEmblem className="w-4 h-4 shrink-0" />
            <span className="text-[8.5px] font-bold leading-none">Birim Bas</span>
          </button>
        </div>

        {/* Hero Circular Cyan Execute / Play Toggle Button */}
        <button
          type="button"
          data-testid="hoi4-execute-play-btn"
          onClick={() => {
            sound.playClick();
            actions.togglePause();
          }}
          aria-label={isPaused ? 'Planı yürüt ve oyunu başlat' : 'Oyunu duraklat'}
          aria-pressed={!isPaused}
          className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full border-2 flex flex-col items-center justify-center shadow-[0_0_24px_rgba(56,189,248,0.45)] cursor-pointer transition-transform active:scale-95 ${
            isPaused
              ? 'bg-gradient-to-b from-sky-500 to-cyan-700 border-sky-200 text-white'
              : 'bg-gradient-to-b from-cyan-600 to-slate-800 border-cyan-300 text-cyan-50'
          }`}
        >
          {isPaused ? (
            <Play className="w-5 h-5 fill-white ml-0.5" />
          ) : (
            <Pause className="w-5 h-5 fill-white" />
          )}
          <span className="text-[7.5px] font-extrabold tracking-tight leading-none mt-0.5 uppercase">
            {isPaused ? 'Yürüt' : 'Akışta'}
          </span>
        </button>
      </div>
    </div>
  );
};
