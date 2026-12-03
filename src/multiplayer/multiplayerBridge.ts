import type { OnlineGameAction } from './protocol';
import { useMultiplayerStore } from '../store/useMultiplayerStore';

type OnlineActionSender = (action: OnlineGameAction) => void;

let registeredSender: OnlineActionSender | null = null;

export function registerOnlineActionSender(sender: OnlineActionSender): void {
  registeredSender = sender;
}

export function isOnlineMultiplayerActive(): boolean {
  return useMultiplayerStore.getState().isInOnlineMatch;
}

/**
 * If the player is currently inside an active 2-player online match,
 * forwards the gameplay command to the authoritative server and returns `true`
 * so the local store skips mutating state directly.
 * In single-player mode, immediately returns `false` with zero overhead.
 */
export function tryDispatchOnlineAction(action: OnlineGameAction): boolean {
  if (!useMultiplayerStore.getState().isInOnlineMatch) {
    return false;
  }
  if (registeredSender) {
    registeredSender(action);
  }
  return true;
}
