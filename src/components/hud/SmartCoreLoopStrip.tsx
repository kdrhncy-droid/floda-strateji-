import React, { useMemo, useState } from 'react';
import {
  FlaskConical,
  Hammer,
  Handshake,
  ShieldAlert,
  Swords,
  X,
} from 'lucide-react';
import type {
  ActiveWar,
  BottomDrawerTab,
  DiplomaticRelation,
  GameModeId,
  Nation,
  Territory,
} from '../../types/game';
import {
  computeSmartCoreLoopAlerts,
  type SmartCoreLoopAlert,
} from '../../engine/gameplayFeelAndAlerts';
import type { NationPowerRankingEntry } from '../../engine/worldRankings';
import { sound } from '../../utils/soundEngine';

export interface SmartCoreLoopStripProps {
  visible: boolean;
  playerNation: Nation | undefined;
  playerNationId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  gameMode: GameModeId;
  tick: number;
  worldRankings?: NationPowerRankingEntry[];
  embedded?: boolean;
  precomputedAlerts?: SmartCoreLoopAlert[];
  onDismissAlert?: (alertId: string) => void;
  onOpenWarModal: (warId: string) => void;
  onOpenTechTree: () => void;
  onSetActiveTab: (tab: BottomDrawerTab) => void;
  onInspectNation: (nationId: string) => void;
}

export const SmartCoreLoopStrip: React.FC<SmartCoreLoopStripProps> = ({
  visible,
  playerNation,
  playerNationId,
  nations,
  territories,
  relations,
  wars,
  gameMode,
  tick,
  worldRankings,
  embedded = false,
  precomputedAlerts,
  onDismissAlert,
  onOpenWarModal,
  onOpenTechTree,
  onSetActiveTab,
  onInspectNation,
}) => {
  const [dismissedIds, setDismissedIds] = useState<Record<string, number>>({});

  const alerts = useMemo(() => {
    if (!visible) return [];
    if (precomputedAlerts) return precomputedAlerts;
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
    precomputedAlerts,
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

  if (!visible || alerts.length === 0) return null;

  const handleTrigger = (alert: SmartCoreLoopAlert) => {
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

  const renderIcon = (kind: SmartCoreLoopAlert['kind']) => {
    switch (kind) {
      case 'PEACE_READY':
        return <Handshake className="w-3.5 h-3.5 shrink-0 text-[#e0b86e]" />;
      case 'COALITION_THREAT':
        return <ShieldAlert className="w-3.5 h-3.5 shrink-0 text-rose-300" />;
      case 'IDLE_RESEARCH':
        return <FlaskConical className="w-3.5 h-3.5 shrink-0 text-[#e0b86e]" />;
      case 'IDLE_CONSTRUCTION':
        return <Hammer className="w-3.5 h-3.5 shrink-0 text-amber-300" />;
      case 'RIVAL_BLOC':
        return <Swords className="w-3.5 h-3.5 shrink-0 text-amber-300" />;
    }
  };

  return (
    <div
      data-testid="smart-core-loop-strip"
      className={
        embedded
          ? 'flex flex-col items-stretch gap-1.5 w-full'
          : 'fixed top-[calc(env(safe-area-inset-top,0px)+3.55rem)] [@media(max-height:540px)_and_(orientation:landscape)]:top-[calc(env(safe-area-inset-top,0px)+2.85rem)] right-2 sm:right-3 z-[26] flex flex-col items-end gap-1.5 pointer-events-none max-w-[260px] sm:max-w-[290px]'
      }
    >
      {alerts.map((alert) => {
        const borderClass =
          alert.severity === 'rose'
            ? 'border-rose-500/60 bg-[#231012]/94'
            : alert.severity === 'amber'
            ? 'border-amber-500/50 bg-[#1a140e]/94'
            : 'border-[#caa15a]/60 bg-[#17120d]/94';
        return (
          <div
            key={alert.id}
            data-testid={`core-loop-alert-${alert.kind.toLowerCase()}`}
            className={`pointer-events-auto w-full rounded-xl border shadow-xl backdrop-blur-md px-2.5 py-1.5 flex items-center gap-2 text-[#f3ead7] ${borderClass}`}
          >
            {renderIcon(alert.kind)}
            <button
              type="button"
              onClick={() => handleTrigger(alert)}
              className="flex-1 min-w-0 text-left cursor-pointer group"
            >
              <div className="text-[11px] font-bold leading-tight text-[#faf1de] group-hover:text-[#e0b86e] truncate">
                {alert.title}
              </div>
              <div className="text-[10px] leading-tight text-[#c4b59a] truncate">
                {alert.detail}
              </div>
            </button>
            <button
              type="button"
              onClick={() => handleTrigger(alert)}
              className="px-2 py-1 rounded-md bg-[#caa15a]/20 hover:bg-[#caa15a]/35 border border-[#caa15a]/45 text-[10px] font-bold text-[#e8c67e] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {alert.actionLabel}
            </button>
            <button
              type="button"
              aria-label="Uyarıyı gizle"
              onClick={() => {
                sound.playClick();
                if (onDismissAlert) {
                  onDismissAlert(alert.id);
                } else {
                  setDismissedIds((prev) => ({ ...prev, [alert.id]: tick }));
                }
              }}
              className="w-6 h-6 rounded flex items-center justify-center text-[#b8a990] hover:text-white shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
