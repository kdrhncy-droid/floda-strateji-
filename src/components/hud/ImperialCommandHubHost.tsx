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
          className="hud-achievement-banner fixed top-[calc(env(safe-area-inset-top,0px)+4.5rem)] left-1/2 -translate-x-1/2 [@media(max-height:540px)_and_(orientation:landscape)]:top-[82px] [@media(max-height:540px)_and_(orientation:landscape)]:left-auto [@media(max-height:540px)_and_(orientation:landscape)]:right-2 [@media(max-height:540px)_and_(orientation:landscape)]:translate-x-0 [@media(max-height:540px)_and_(orientation:landscape)]:max-w-[238px] [@media(max-height:540px)_and_(orientation:landscape)]:px-0 z-[84] pointer-events-auto px-3 max-w-[92vw]"
        >
          <div className="flex items-center gap-2 px-2.5 py-1.5 [@media(max-height:540px)_and_(orientation:landscape)]:px-2 [@media(max-height:540px)_and_(orientation:landscape)]:py-1 rounded-lg bg-[#19140d]/95 border border-[#e0b86e]/70 shadow-xl backdrop-blur-sm">
            <div className="w-6 h-6 [@media(max-height:540px)_and_(orientation:landscape)]:w-5 [@media(max-height:540px)_and_(orientation:landscape)]:h-5 rounded bg-[#2b2112] border border-[#e0b86e]/50 flex items-center justify-center text-[#e8c67a] shrink-0">
              <Award className="w-3.5 h-3.5 [@media(max-height:540px)_and_(orientation:landscape)]:w-3 [@media(max-height:540px)_and_(orientation:landscape)]:h-3" />
            </div>
            <button
              type="button"
              title={`${chronicles.recentUnlocked.title} — ${chronicles.recentUnlocked.description}`}
              onClick={() => {
                chronicles.dismissRecentUnlocked();
                setTab('ACHIEVEMENTS');
                setOpen(true);
              }}
              className="text-left min-w-0 cursor-pointer flex items-center gap-1.5"
            >
              <span className="text-[9.5px] font-extrabold uppercase tracking-wider text-[#e0b86e] shrink-0">
                Başarım
              </span>
              <span className="text-[#7c6a4a] text-[10px] shrink-0">·</span>
              <span className="text-[11px] font-bold text-[#faf1de] truncate">
                {chronicles.recentUnlocked.title}
              </span>
            </button>
            <button
              type="button"
              onClick={chronicles.dismissRecentUnlocked}
              aria-label="Bildirimi kapat"
              className="w-5 h-5 rounded bg-[#251d13] hover:bg-[#34291b] text-[#c5b496] flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}
    </>
  );
};
