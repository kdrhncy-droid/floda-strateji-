import { create } from 'zustand';

export interface DiplomacyWarWarningNotice {
  id: string;
  text: string;
  createdAtMs: number;
}

interface DiplomacyWarningState {
  warning: DiplomacyWarWarningNotice | null;
  triggerWarning: (text: string) => void;
  dismissWarning: () => void;
}

/**
 * Lightweight UI store for the centered top-of-screen semi-transparent black + red
 * wartime pact rejection alert, visible above all open diplomacy/peace modals (`z-[95]`).
 */
export const useDiplomacyWarningStore = create<DiplomacyWarningState>((set) => ({
  warning: null,
  triggerWarning: (text) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    set({
      warning: {
        id: `diplo_war_warn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        text: trimmed,
        createdAtMs: Date.now(),
      },
    });
  },
  dismissWarning: () => set({ warning: null }),
}));
