import { useEffect, useMemo, useState } from 'react';
import type { ActiveWar, BottomDrawerTab, GameModeId, GameScreenState, IncomingDiplomaticOffer } from '../types/game';

/** Tracks which wars and diplomatic offers the player has viewed in this campaign. */
export function useDiplomacyNotifications({
  wars, playerNationId, screenState, gameMode, tick, activeTab,
  incomingDiplomaticOffer, incomingDiplomaticOffers,
}: {
  wars: ActiveWar[];
  playerNationId: string;
  screenState: GameScreenState;
  gameMode: GameModeId;
  tick: number;
  activeTab: BottomDrawerTab;
  incomingDiplomaticOffer: IncomingDiplomaticOffer | null;
  incomingDiplomaticOffers: IncomingDiplomaticOffer[];
}) {
  const [acknowledgedPlayerWarIds, setAcknowledgedPlayerWarIds] = useState<string[]>([]);
  const [acknowledgedOfferId, setAcknowledgedOfferId] = useState<string | null>(null);

  const playerWars = useMemo(
    () =>
      wars.filter(
        (w) =>
          w.attackerId === playerNationId ||
          w.defenderId === playerNationId ||
          w.attackers.includes(playerNationId) ||
          w.defenders.includes(playerNationId)
      ),
    [wars, playerNationId]
  );

  // Reset diplomacy unread acknowledgment when switching campaigns or returning to title menu
  useEffect(() => {
    if (screenState === 'TITLE_MENU' || tick === 0) {
      setAcknowledgedPlayerWarIds([]);
      setAcknowledgedOfferId(null);
    }
  }, [screenState, playerNationId, gameMode, tick]);

  // Clear unread Diplomacy badge when player opens the Diplomacy drawer
  useEffect(() => {
    if (activeTab === 'DIPLOMACY') {
      if (playerWars.length > 0) {
        setAcknowledgedPlayerWarIds((prev) => {
          const merged = new Set(prev);
          let changed = false;
          for (const w of playerWars) {
            if (!merged.has(w.id)) {
              merged.add(w.id);
              changed = true;
            }
          }
          return changed ? Array.from(merged) : prev;
        });
      }
      if (incomingDiplomaticOffer?.id) {
        setAcknowledgedOfferId(incomingDiplomaticOffer.id);
      }
    }
  }, [activeTab, playerWars, incomingDiplomaticOffer]);

  const diplomacyUnreadCount = useMemo(() => {
    const ackSet = new Set(acknowledgedPlayerWarIds);
    const unseenWars = playerWars.filter((w) => !ackSet.has(w.id)).length;
    const queuedCount =
      incomingDiplomaticOffers.length > 0
        ? incomingDiplomaticOffers.filter((o) => o.id !== acknowledgedOfferId).length
        : incomingDiplomaticOffer &&
          incomingDiplomaticOffer.id !== acknowledgedOfferId
        ? 1
        : 0;
    return unseenWars + queuedCount;
  }, [
    playerWars,
    acknowledgedPlayerWarIds,
    incomingDiplomaticOffer,
    incomingDiplomaticOffers,
    acknowledgedOfferId,
  ]);

  return { playerWars, diplomacyUnreadCount };
}
