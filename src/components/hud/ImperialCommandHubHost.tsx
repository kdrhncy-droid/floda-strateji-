import React, { useEffect, useState } from 'react';
import { Award, X } from 'lucide-react';
import type {
  ActiveWar,
  DiplomaticRelation,
  GameModeId,
  Nation,
  NavalFleet,
  Territory,
} from '../../types/game';
import type { NationEconomyBreakdown } from '../../engine/simulationEngine';
import { useCampaignChronicles } from '../../hooks/useCampaignChronicles';
import { OPEN_MODERN_SEARCH_EVENT } from './ModernHudFeaturesLayer';
import {
  ImperialCommandHubModal,
  type ImperialHubTab,
} from './ImperialCommandHubModal';

export const OPEN_IMPERIAL_HUB_EVENT = 'floda:open-imperial-hub';

export function dispatchOpenImperialHub(tab: ImperialHubTab = 'SEARCH'): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<{ tab: ImperialHubTab }>(OPEN_IMPERIAL_HUB_EVENT, {
      detail: { tab },
    })
  );
}

interface ImperialCommandHubHostProps {
  visible: boolean;
  gameMode: GameModeId;
  tick: number;
  playerNation: Nation | undefined;
  playerNationId: string;
  playerEconomy: NationEconomyBreakdown;
  playerWorldRank: number;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  navalFleets: NavalFleet[];
  onFocusProvince: (territoryId: string, coords?: [number, number]) => void;
  onInspectNation: (nationId: string) => void;
}

export const ImperialCommandHubHost: React.FC<ImperialCommandHubHostProps> = ({
  visible,
  gameMode,
  tick,
  playerNation,
  playerNationId,
  playerEconomy,
  playerWorldRank,
  nations,
  territories,
  relations,
  wars,
  navalFleets,
  onFocusProvince,
  onInspectNation,
}) => {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<ImperialHubTab>('SEARCH');

  const chronicles = useCampaignChronicles({
    active: visible && Boolean(playerNation),
    gameMode,
    tick,
    playerNation,
    playerNationId,
    playerEconomy,
    playerWorldRank,
    territories,
    nations,
    relations,
    wars,
    navalFleets,
  });

  useEffect(() => {
    if (!visible) return;
    const onOpenHub = (ev: Event) => {
      const detail = (ev as CustomEvent<{ tab?: ImperialHubTab }>).detail;
      setTab(detail?.tab ?? 'SEARCH');
      setOpen(true);
    };
    const onLegacyModernSearch = () => {
      setTab('SEARCH');
      setOpen(true);
    };
    window.addEventListener(OPEN_IMPERIAL_HUB_EVENT, onOpenHub);
    window.addEventListener(OPEN_MODERN_SEARCH_EVENT, onLegacyModernSearch);
    return () => {
      window.removeEventListener(OPEN_IMPERIAL_HUB_EVENT, onOpenHub);
      window.removeEventListener(
        OPEN_MODERN_SEARCH_EVENT,
        onLegacyModernSearch
      );
    };
  }, [visible]);

  if (!visible || !playerNation) return null;

  return (
    <>
      <ImperialCommandHubModal
        open={open}
        initialTab={tab}
        gameMode={gameMode}
        playerNation={playerNation}
        playerEconomy={playerEconomy}
        playerWorldRank={playerWorldRank}
        territories={territories}
        nations={nations}
        history={chronicles.history}
        achievementResult={chronicles.achievementResult}
        onClose={() => setOpen(false)}
        onFocusProvince={onFocusProvince}
        onInspectNation={onInspectNation}
      />

      {chronicles.recentUnlocked && (
        <div
          data-testid="achievement-unlocked-banner"
          className="fixed top-[calc(env(safe-area-inset-top,0px)+4.5rem)] left-1/2 -translate-x-1/2 z-[84] pointer-events-auto px-3 max-w-[92vw]"
        >
          <div className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-[#19140d] border border-[#e0b86e]/75 shadow-2xl">
            <div className="w-8 h-8 rounded-md bg-[#2b2112] border border-[#e0b86e]/50 flex items-center justify-center text-[#e8c67a] shrink-0">
              <Award className="w-4 h-4" />
            </div>
            <button
              type="button"
              onClick={() => {
                chronicles.dismissRecentUnlocked();
                setTab('ACHIEVEMENTS');
                setOpen(true);
              }}
              className="text-left min-w-0 cursor-pointer"
            >
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#e0b86e]">
                Başarım Açıldı
              </div>
              <div className="text-xs font-extrabold text-[#faf1de] truncate">
                {chronicles.recentUnlocked.title}
              </div>
              <div className="text-[11px] text-[#b3a48b] truncate">
                {chronicles.recentUnlocked.description}
              </div>
            </button>
            <button
              type="button"
              onClick={chronicles.dismissRecentUnlocked}
              aria-label="Bildirimi kapat"
              className="w-6 h-6 rounded bg-[#251d13] hover:bg-[#34291b] text-[#c5b496] flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </>
  );
};
