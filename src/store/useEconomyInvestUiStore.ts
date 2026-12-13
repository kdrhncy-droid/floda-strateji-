import { create } from 'zustand';
import { ECONOMY_INVEST_MAX_REPEAT } from '../engine/actions/economyInvestmentBatchActions';

export type EconomyInvestPanelMode = 'INVEST' | 'EXPLOIT';

interface EconomyInvestUiState {
  mode: EconomyInvestPanelMode;
  repeatCount: number;
  setMode: (mode: EconomyInvestPanelMode) => void;
  toggleMode: () => void;
  incrementRepeat: () => void;
  decrementRepeat: () => void;
  setRepeatCount: (count: number) => void;
  reset: () => void;
}

/**
 * Lightweight UI state shared between the left Economy Investment drawer,
 * direct map clicks, and the floating top-center "Bir Eyalet Seç" map prompt.
 */
export const useEconomyInvestUiStore = create<EconomyInvestUiState>((set) => ({
  mode: 'INVEST',
  repeatCount: 1,
  setMode: (mode) => set({ mode }),
  toggleMode: () =>
    set((s) => ({ mode: s.mode === 'INVEST' ? 'EXPLOIT' : 'INVEST' })),
  incrementRepeat: () =>
    set((s) => ({
      repeatCount: Math.min(ECONOMY_INVEST_MAX_REPEAT, s.repeatCount + 1),
    })),
  decrementRepeat: () =>
    set((s) => ({ repeatCount: Math.max(1, s.repeatCount - 1) })),
  setRepeatCount: (count) =>
    set({
      repeatCount: Math.max(
        1,
        Math.min(ECONOMY_INVEST_MAX_REPEAT, Math.floor(count || 1))
      ),
    }),
  reset: () => set({ mode: 'INVEST', repeatCount: 1 }),
}));
