import React, { useMemo, useState } from 'react';
import { Bell, ChevronDown, ChevronUp, Handshake, ShieldAlert } from 'lucide-react';
import type {
  ActiveWar,
  BottomDrawerTab,
  DiplomaticEnvoy,
  DiplomaticRelation,
  GameModeId,
  Nation,
  Territory,
} from '../../types/game';
import { computeSmartCoreLoopAlerts } from '../../engine/gameplayFeelAndAlerts';
import type { NationPowerRankingEntry } from '../../engine/worldRankings';
import { sound } from '../../utils/soundEngine';
import { EnvoyHudOverlay } from './EnvoyHudOverlay';
import { SmartCoreLoopStrip } from './SmartCoreLoopStrip';

export interface CompactRightAlertTrayProps {
  visible: boolean;
  playerNation: Nation | undefined;
  playerNationId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  diplomaticEnvoys: DiplomaticEnvoy[];
  gameMode: GameModeId;
  tick: number;
  worldRankings?: NationPowerRankingEntry[];
  onOpenWarModal: (warId: string) => void;
  onOpenTechTree: () => void;
  onSetActiveTab: (tab: BottomDrawerTab) => void;
  onInspectNation: (nationId: string) => void;
  onCancelEnvoy: (envoyId: string) => void;
}

/**
 * Unifies top-right smart strategic alerts and active diplomatic envoy cards
 * into a single collapsible compact pill so the map stays unobstructed on phones.
 */
export const CompactRightAlertTray: React.FC<CompactRightAlertTrayProps> = ({
  visible,
  playerNation,
  playerNationId,
  nations,
  territories,
  relations,
  wars,
  diplomaticEnvoys,
  gameMode,
  tick,
  worldRankings,
  onOpenWarModal,
  onOpenTechTree,
  onSetActiveTab,
  onInspectNation,
  onCancelEnvoy,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [dismissedIds, setDismissedIds] = useState<Record<string, number>>({});

  const alerts = useMemo(() => {
    if (!visible) return [];
    return computeSmartCoreLoopAlerts({
      playerNation,
      playerNationId,
      nations,
      territories,
      relations,
      wars,
      gameMode,
      tick,
      dismissedIds,
      precomputedRankings: worldRankings,
    });
  }, [
    visible,
    playerNation,
    playerNationId,
    nations,
    territories,
    relations,
    wars,
    gameMode,
    tick,
    dismissedIds,
    worldRankings,
  ]);

  const activeEnvoys = useMemo(
    () =>
      visible
        ? diplomaticEnvoys.filter((e) => {
            const target = nations[e.targetNationId];
            return Boolean(target && !target.isEliminated);
          })
        : [],
    [visible, diplomaticEnvoys, nations]
  );

  if (!visible || (alerts.length === 0 && activeEnvoys.length === 0)) {
    return null;
  }

  const hasUrgent = alerts.some((a) => a.severity === 'rose');
  const hasGold = alerts.some((a) => a.severity === 'gold');

  const pillToneClass = hasUrgent
    ? 'border-rose-400/70 bg-[#251114]/94 text-rose-100'
    : hasGold || alerts.length > 0
    ? 'border-[#e0b86e]/65 bg-[#18130e]/94 text-[#faf1de]'
    : 'border-emerald-400/55 bg-[#111915]/94 text-emerald-100';

  const summaryParts: string[] = [];
  if (alerts.length > 0) summaryParts.push(`${alerts.length} Öneri`);
  if (activeEnvoys.length > 0) summaryParts.push(`${activeEnvoys.length} Elçi`);

  return (
    <div
      data-testid="compact-right-alert-tray"
      className="fixed top-[calc(env(safe-area-inset-top,0px)+3.55rem)] [@media(max-height:540px)_and_(orientation:landscape)]:top-[calc(env(safe-area-inset-top,0px)+2.85rem)] right-[max(0.5rem,env(safe-area-inset-right,0px))] z-[26] flex flex-col items-end gap-1.5 pointer-events-none max-w-[min(276px,calc(100vw-5.5rem-env(safe-area-inset-right,0px)))]"
    >
      <button
        type="button"
        data-testid="compact-right-alert-pill"
        aria-expanded={expanded}
        onClick={() => {
          sound.playClick();
          setExpanded((prev) => !prev);
        }}
        className={`pointer-events-auto min-h-[34px] px-2.5 py-1 rounded-full border shadow-xl backdrop-blur-md flex items-center gap-1.5 text-[11px] font-bold transition-colors cursor-pointer ${pillToneClass}`}
      >
        {hasUrgent ? (
          <ShieldAlert className="w-3.5 h-3.5 text-rose-300 shrink-0" />
        ) : alerts.length > 0 ? (
          <Bell className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
        ) : (
          <Handshake className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
        )}
        <span className="whitespace-nowrap">{summaryParts.join(' · ')}</span>
        {expanded ? (
          <ChevronUp className="w-3.5 h-3.5 opacity-80 shrink-0" />
        ) : (
          <ChevronDown className="w-3.5 h-3.5 opacity-80 shrink-0" />
        )}
      </button>

      {expanded && (
        <div
          data-testid="compact-right-alert-panel"
          className="pointer-events-auto w-[min(268px,calc(100vw-5.5rem-env(safe-area-inset-right,0px)))] max-h-[min(58dvh,310px)] [@media(max-height:540px)_and_(orientation:landscape)]:max-h-[min(34dvh,134px)] overflow-y-auto overscroll-contain flex flex-col gap-1.5 pr-0.5"
        >
          {alerts.length > 0 && (
            <SmartCoreLoopStrip
              visible
              embedded
              precomputedAlerts={alerts}
              onDismissAlert={(alertId) =>
                setDismissedIds((prev) => ({ ...prev, [alertId]: tick }))
              }
              playerNation={playerNation}
              playerNationId={playerNationId}
              nations={nations}
              territories={territories}
              relations={relations}
              wars={wars}
              gameMode={gameMode}
              tick={tick}
              worldRankings={worldRankings}
              onOpenWarModal={onOpenWarModal}
              onOpenTechTree={onOpenTechTree}
              onSetActiveTab={onSetActiveTab}
              onInspectNation={onInspectNation}
            />
          )}

          {activeEnvoys.length > 0 && (
            <EnvoyHudOverlay
              embedded
              envoys={activeEnvoys}
              playerNationId={playerNationId}
              nations={nations}
              relations={relations}
              onCancelEnvoy={onCancelEnvoy}
              onInspectNation={onInspectNation}
            />
          )}
        </div>
      )}
    </div>
  );
};
