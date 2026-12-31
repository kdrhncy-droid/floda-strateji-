import { create } from 'zustand';
import { GameStoreState } from './storeTypes';
import { createCampaignAndTickSlice } from './slices/campaignAndTickSlice';
import { createMilitaryAndMovementSlice } from './slices/militaryAndMovementSlice';
import { createTemplateRecruitmentSlice } from './slices/templateRecruitmentSlice';
import { createEconomyAndGovernanceSlice } from './slices/economyAndGovernanceSlice';
import { createDiplomacyAndWarSlice } from './slices/diplomacyAndWarSlice';
import { createStrategySystemsSlice } from './slices/strategySystemsSlice';
import { createColonizationAndSandboxSlice } from './slices/colonizationAndSandboxSlice';
import { createCustomNationSlice } from './slices/customNationSlice';

export type { GameStoreState } from './storeTypes';

export const useGameStore = create<GameStoreState>((set, get, api) => ({
  ...createCampaignAndTickSlice(set, get, api),
  ...createMilitaryAndMovementSlice(set, get, api),
  ...createTemplateRecruitmentSlice(set, get, api),
  ...createEconomyAndGovernanceSlice(set, get, api),
  ...createDiplomacyAndWarSlice(set, get, api),
  ...createStrategySystemsSlice(set, get, api),
  ...createColonizationAndSandboxSlice(set, get, api),
  ...createCustomNationSlice(set, get, api),
}));

if (import.meta.env?.DEV && typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).__GAME_STORE__ = useGameStore;
}
