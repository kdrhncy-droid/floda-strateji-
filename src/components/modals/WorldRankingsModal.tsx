import React, { useEffect, useMemo, useState } from 'react';
import { Trophy, X } from 'lucide-react';
import { ArmyMovement, GameModeId, Nation, Territory } from '../../types/game';
import { computeWorldPowerRankings } from '../../engine/worldRankings';
import { getScenarioRankingsTitle } from '../../data/scenarioRegistry';
import { sound } from '../../utils/soundEngine';
import { AoH3PaintedEmblem } from '../common/AoH3PaintedEmblem';
import {
  RankingSortBy,
  WorldRankingsSection,
} from '../drawers/military/WorldRankingsSection';
import { CampaignVictoryProgressPanel } from './CampaignVictoryProgressPanel';

interface WorldRankingsModalProps {
  isOpen: boolean;
  playerNation: Nation;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  movements: ArmyMovement[];
  gameMode: GameModeId;
  onClose: () => void;
  onInspectNation?: (nationId: string) => void;
  onSelectTerritory: (territoryId: string) => void;
}

export const WorldRankingsModal: React.FC<WorldRankingsModalProps> = ({
  isOpen,
  playerNation,
  nations,
  territories,
  movements,
  gameMode,
  onClose,
  onInspectNation,
  onSelectTerritory,
}) => {
  const [rankingSortBy, setRankingSortBy] = useState<RankingSortBy>('SCORE');

  const { rankedList, playerRankIndex } = useMemo(() => {
    if (!isOpen) {
      return { rankedList: [], playerRankIndex: -1 };
    }
    const list = computeWorldPowerRankings(
      nations,
      territories,
      movements,
      gameMode,
      rankingSortBy
    );
    return {
      rankedList: list,
      playerRankIndex: list.findIndex((r) => r.nation.id === playerNation.id),
    };
  }, [isOpen, nations, territories, movements, gameMode, rankingSortBy, playerNation.id]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        sound.playClick();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[58] bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4 pt-[max(0.5rem,env(safe-area-inset-top,0px))] pb-[max(0.5rem,env(safe-area-inset-bottom,0px))] pl-[max(0.5rem,env(safe-area-inset-left,0px))] pr-[max(0.5rem,env(safe-area-inset-right,0px))]"
      onClick={() => {
        sound.playClick();
        onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={getScenarioRankingsTitle(gameMode)}
        data-testid="world-rankings-modal"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[calc(100dvh-1.5rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] sm:max-h-[calc(100dvh-3rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] bg-[#14100c] border border-[#caa15a]/55 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-[#f3ead7]"
      >
        <div className="px-4 py-3 bg-[#100d09] border-b border-[#caa15a]/30 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#221a12] border border-[#caa15a]/45 flex items-center justify-center text-[#e0b86e] shrink-0 overflow-hidden">
              <AoH3PaintedEmblem
                id="trophy_rank"
                size="lg"
                className="w-full h-full rounded-[10px] border-0"
                fallback={<Trophy className="w-4 h-4" />}
              />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-sm sm:text-base text-[#faf3e3] truncate">
                {getScenarioRankingsTitle(gameMode)}
              </h2>
              <p className="text-[11px] text-[#c5b79e] font-mono-num truncate">
                {playerRankIndex >= 0
                  ? `Küresel Sıranız: #${playerRankIndex + 1} / ${rankedList.length} Devlet`
                  : `${rankedList.length} Bağımsız Devlet`}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="close-world-rankings-modal-btn"
            onClick={() => {
              sound.playClick();
              onClose();
            }}
            aria-label="Dünya sıralaması penceresini kapat"
            className="w-9 h-9 rounded-xl bg-[#1e1812] hover:bg-[#2a2219] border border-[#caa15a]/35 flex items-center justify-center text-[#d8cbb5] hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 sm:p-4 overflow-y-auto overscroll-contain flex-1 space-y-3">
          <CampaignVictoryProgressPanel
            territories={territories}
            playerNationId={playerNation.id}
          />
          <WorldRankingsSection
            playerNation={playerNation}
            territories={territories}
            gameMode={gameMode}
            rankedList={rankedList}
            playerRankIndex={playerRankIndex}
            rankingSortBy={rankingSortBy}
            onChangeRankingSortBy={setRankingSortBy}
            onInspectNation={
              onInspectNation
                ? (nationId) => {
                    onClose();
                    onInspectNation(nationId);
                  }
                : undefined
            }
            onSelectTerritory={(territoryId) => {
              onSelectTerritory(territoryId);
              onClose();
            }}
          />
        </div>
      </div>
    </div>
  );
};
