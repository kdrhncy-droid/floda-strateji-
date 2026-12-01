import { create } from 'zustand';
import type {
  MultiplayerChatMessage,
  MultiplayerMapPing,
  MultiplayerRoomSummary,
  MultiplayerSeat,
  PartnerDiplomacyOffer,
} from '../multiplayer/protocol';

export type MultiplayerConnectionStatus =
  | 'IDLE'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'RECONNECTING'
  | 'ERROR';

export interface MultiplayerStoreState {
  isLobbyModalOpen: boolean;
  initialJoinCode: string;
  connectionStatus: MultiplayerConnectionStatus;
  seat: MultiplayerSeat | null;
  /** Kept strictly in volatile JS memory — never persisted to localStorage/sessionStorage. */
  sessionToken: string | null;
  room: MultiplayerRoomSummary | null;
  isInOnlineMatch: boolean;
  yourNationId: string | null;
  partnerNationId: string | null;
  chatMessages: MultiplayerChatMessage[];
  unreadChatCount: number;
  isChatOpen: boolean;
  activeMapPing: MultiplayerMapPing | null;
  pendingPartnerOffer: PartnerDiplomacyOffer | null;
  errorMessage: string | null;
  roomClosedNotice: string | null;
  latencyMs: number | null;
  focusCoordsSignal: { coords: [number, number]; seq: number } | null;

  openLobbyModal: (joinCode?: string) => void;
  closeLobbyModal: () => void;
  setChatOpen: (open: boolean) => void;
  clearError: () => void;
  clearRoomClosedNotice: () => void;
  triggerFocusCoords: (coords: [number, number]) => void;
  resetSession: (notice?: string | null) => void;
}

export const useMultiplayerStore = create<MultiplayerStoreState>((set) => ({
  isLobbyModalOpen: false,
  initialJoinCode: '',
  connectionStatus: 'IDLE',
  seat: null,
  sessionToken: null,
  room: null,
  isInOnlineMatch: false,
  yourNationId: null,
  partnerNationId: null,
  chatMessages: [],
  unreadChatCount: 0,
  isChatOpen: false,
  activeMapPing: null,
  pendingPartnerOffer: null,
  errorMessage: null,
  roomClosedNotice: null,
  latencyMs: null,
  focusCoordsSignal: null,

  openLobbyModal: (joinCode = '') =>
    set({
      isLobbyModalOpen: true,
      initialJoinCode: joinCode,
      errorMessage: null,
      roomClosedNotice: null,
    }),

  closeLobbyModal: () =>
    set({
      isLobbyModalOpen: false,
      errorMessage: null,
    }),

  setChatOpen: (open) =>
    set((s) => ({
      isChatOpen: open,
      unreadChatCount: open ? 0 : s.unreadChatCount,
    })),

  clearError: () => set({ errorMessage: null }),

  clearRoomClosedNotice: () => set({ roomClosedNotice: null }),

  triggerFocusCoords: (coords) =>
    set((s) => ({
      focusCoordsSignal: {
        coords,
        seq: (s.focusCoordsSignal?.seq ?? 0) + 1,
      },
    })),

  resetSession: (notice = null) =>
    set({
      connectionStatus: 'IDLE',
      seat: null,
      sessionToken: null,
      room: null,
      isInOnlineMatch: false,
      yourNationId: null,
      partnerNationId: null,
      chatMessages: [],
      unreadChatCount: 0,
      isChatOpen: false,
      activeMapPing: null,
      pendingPartnerOffer: null,
      errorMessage: null,
      roomClosedNotice: notice,
      latencyMs: null,
    }),
}));
