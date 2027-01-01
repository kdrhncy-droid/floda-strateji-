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
import { computeSmartCoreLoopAlerts, type SmartCoreLoopAlert } from '../../engine/gameplayFeelAndAlerts';
import type { NationPowerRankingEntry } from '../../engine/worldRankings';
import { buildRightTraySummary, pickPrimaryCoreLoopAlert } from '../../utils/nextBestMove';
import { sound } from '../../utils/soundEngine';
import { EnvoyHudOverlay } from './EnvoyHudOverlay';
import { SmartCoreLoopStrip } from './SmartCoreLoopStrip';

export interface CompactRightAlertTrayProps {
  visible: boolean;
  suppressAlerts?: boolean;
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
  suppressAlerts = false,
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
    if (!visible || suppressAlerts) return [];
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
    suppressAlerts,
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

  const primaryAlert = pickPrimaryCoreLoopAlert(alerts);
  const summary = buildRightTraySummary(primaryAlert, alerts.length, activeEnvoys.length);
  const hasUrgent = primaryAlert?.severity === 'rose' || alerts.some((a) => a.severity === 'rose');
  const hasGold = primaryAlert?.severity === 'gold' || alerts.some((a) => a.severity === 'gold');

  const triggerAlert = (alert: SmartCoreLoopAlert) => {
    sound.playClick();
    if (alert.kind === 'PEACE_READY' && alert.warId) {
      onOpenWarModal(alert.warId);
      return;
    }
    if (alert.kind === 'IDLE_RESEARCH') {
      onOpenTechTree();
      return;
    }
    if (alert.kind === 'IDLE_CONSTRUCTION') {
      onSetActiveTab('CONSTRUCTION');
      return;
    }
    if ((alert.kind === 'COALITION_THREAT' || alert.kind === 'RIVAL_BLOC') && alert.nationId) {
      onInspectNation(alert.nationId);
      return;
    }
    onSetActiveTab('DIPLOMACY');
  };

  const pillToneClass = hasUrgent
    ? 'border-rose-400/70 bg-[#251114]/94 text-rose-100'
    : hasGold || alerts.length > 0
    ? 'border-[#e0b86e]/65 bg-[#18130e]/94 text-[#faf1de]'
    : 'border-emerald-400/55 bg-[#111915]/94 text-emerald-100';

  return (
    <div
      data-testid="compact-right-alert-tray"
      className="hud-right-alert-tray fixed top-[calc(env(safe-area-inset-top,0px)+3.55rem)] [@media(max-height:540px)_and_(orientation:landscape)]:top-[calc(env(safe-area-inset-top,0px)+2.85rem)] right-[max(0.5rem,env(safe-area-inset-right,0px))] z-[26] flex flex-col items-end gap-1.5 pointer-events-none max-w-[min(276px,calc(100vw-5.5rem-env(safe-area-inset-right,0px)))]"
    >
      <div className="pointer-events-auto flex items-center gap-1">
        {primaryAlert && !expanded && (
          <button
            type="button"
            data-testid="compact-right-primary-action-btn"
            onClick={() => triggerAlert(primaryAlert)}
            title={primaryAlert.detail}
            className={`min-h-[34px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[27px] px-2.5 [@media(max-height:540px)_and_(orientation:landscape)]:px-2 py-1 [@media(max-height:540px)_and_(orientation:landscape)]:py-0.5 rounded-full border shadow-xl backdrop-blur-md flex items-center gap-1.5 text-[11px] [@media(max-height:540px)_and_(orientation:landscape)]:text-[10.5px] font-bold transition-colors cursor-pointer ${pillToneClass}`}
          >
            {hasUrgent ? (
              <ShieldAlert className="w-3.5 h-3.5 [@media(max-height:540px)_and_(orientation:landscape)]:w-3 [@media(max-height:540px)_and_(orientation:landscape)]:h-3 text-rose-300 shrink-0" />
            ) : (
              <Bell className="w-3.5 h-3.5 [@media(max-height:540px)_and_(orientation:landscape)]:w-3 [@media(max-height:540px)_and_(orientation:landscape)]:h-3 text-[#e0b86e] shrink-0" />
            )}
            <span className="truncate max-w-[140px]">{summary.primaryLabel}</span>
          </button>
        )}

        <button
          type="button"
          data-testid="compact-right-alert-pill"
          aria-expanded={expanded}
          onClick={() => {
            sound.playClick();
            setExpanded((prev) => !prev);
          }}
          title={
            primaryAlert
              ? 'Tüm önerileri ve aktif elçileri göster'
              : 'Aktif elçileri göster'
          }
          className={`min-h-[34px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[27px] px-2.5 [@media(max-height:540px)_and_(orientation:landscape)]:px-2 py-1 [@media(max-height:540px)_and_(orientation:landscape)]:py-0.5 rounded-full border shadow-xl backdrop-blur-md flex items-center gap-1 text-[11px] [@media(max-height:540px)_and_(orientation:landscape)]:text-[10.5px] font-bold transition-colors cursor-pointer ${pillToneClass}`}
        >
          {!primaryAlert && (
            <Handshake className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
          )}
          <span className="whitespace-nowrap">
            {primaryAlert
              ? expanded
                ? 'Gizle'
                : summary.secondaryCountLabel ?? 'Detay'
              : summary.primaryLabel}
          </span>
          {expanded ? (
            <ChevronUp className="w-3.5 h-3.5 opacity-80 shrink-0" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 opacity-80 shrink-0" />
          )}
        </button>
      </div>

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
