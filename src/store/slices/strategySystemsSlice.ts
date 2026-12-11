import type {
  StraitNationAccessRule,
  StraitPolicyMode,
  VassalAutonomyLevel,
  VassalTributeRate,
} from '../../types/economy';
import { relocateCapitalDomain } from '../../engine/capitalRelocationEngine';
import {
  pacifyVassalDomain,
  releaseVassalDomain,
  setVassalPolicyDomain,
} from '../../engine/vassalGovernanceEngine';
import {
  requestStraitPassageDomain,
  setStraitNationAccessDomain,
  setStraitPolicyDomain,
} from '../../engine/straitPolicyEngine';
import { retaliateStraitBlockDomain } from '../../engine/straitDiplomacyActions';
import { orderNavalFleetMoveDomain } from '../../engine/actions/navalFleetActions';
import { playEmpireSoundCue } from '../playDomainSoundCue';
import { sound } from '../../utils/soundEngine';
import type { GameStoreSlice, GameStoreState } from '../storeTypes';

type StrategySystemsSliceKeys =
  | 'pendingStraitTransit'
  | 'showFocusTreeModal'
  | 'setShowFocusTreeModal'
  | 'relocateCapital'
  | 'setVassalPolicy'
  | 'pacifyVassal'
  | 'releaseVassal'
  | 'setStraitPolicy'
  | 'setStraitNationAccess'
  | 'requestStraitPassage'
  | 'retaliateStraitBlock'
  | 'confirmPendingStraitTransit'
  | 'dismissPendingStraitTransit';

export const createStrategySystemsSlice: GameStoreSlice<
  Pick<GameStoreState, StrategySystemsSliceKeys>
> = (set) => ({
  pendingStraitTransit: null,
  showFocusTreeModal: false,
  setShowFocusTreeModal: (open) => set({ showFocusTreeModal: open }),
  relocateCapital: (territoryId) =>
    set((s) => {
      const res = relocateCapitalDomain({
        nationId: s.playerNationId,
        targetTerritoryId: territoryId,
        nations: s.nations,
        territories: s.territories,
        newsEvents: s.newsEvents,
        currentTick: s.tick,
        gameMode: s.gameMode,
      });
      if (res.soundCue === 'error') sound.playClick();
      else if (res.soundCue) playEmpireSoundCue(res.soundCue);
      return {
        ...(res.nations ? { nations: res.nations } : {}),
        ...(res.territories ? { territories: res.territories } : {}),
        ...(res.newsEvents ? { newsEvents: res.newsEvents } : {}),
        toastMessage: res.toast,
      };
    }),

  setVassalPolicy: (
    vassalId: string,
    policy: { tributeRate?: VassalTributeRate; autonomy?: VassalAutonomyLevel }
  ) =>
    set((s) => {
      const res = setVassalPolicyDomain({
        overlordId: s.playerNationId,
        vassalId,
        tributeRate: policy.tributeRate,
        autonomy: policy.autonomy,
        nations: s.nations,
        territories: s.territories,
        relations: s.relations,
        wars: s.wars,
        currentTick: s.tick,
      });
      if (res.soundCue === 'error') sound.playClick();
      else if (res.soundCue) playEmpireSoundCue(res.soundCue);
      return {
        ...(res.nations ? { nations: res.nations } : {}),
        toastMessage: res.toast,
      };
    }),

  pacifyVassal: (vassalId) =>
    set((s) => {
      const res = pacifyVassalDomain({
        overlordId: s.playerNationId,
        vassalId,
        nations: s.nations,
        territories: s.territories,
        relations: s.relations,
        wars: s.wars,
        currentTick: s.tick,
      });
      if (res.soundCue === 'error') sound.playClick();
      else if (res.soundCue) playEmpireSoundCue(res.soundCue);
      return {
        ...(res.nations ? { nations: res.nations } : {}),
        ...(res.relations ? { relations: res.relations } : {}),
        toastMessage: res.toast,
      };
    }),

  releaseVassal: (vassalId) =>
    set((s) => {
      const res = releaseVassalDomain({
        overlordId: s.playerNationId,
        vassalId,
        nations: s.nations,
        relations: s.relations,
        newsEvents: s.newsEvents,
        currentTick: s.tick,
        gameMode: s.gameMode,
      });
      if (res.soundCue === 'error') sound.playClick();
      else if (res.soundCue) playEmpireSoundCue(res.soundCue);
      return {
        ...(res.nations ? { nations: res.nations } : {}),
        ...(res.relations ? { relations: res.relations } : {}),
        ...(res.newsEvents ? { newsEvents: res.newsEvents } : {}),
        toastMessage: res.toast,
      };
    }),

  setStraitPolicy: (straitId: string, policy: StraitPolicyMode) =>
    set((s) => {
      const res = setStraitPolicyDomain({
        nationId: s.playerNationId,
        straitId,
        policy,
        nations: s.nations,
        territories: s.territories,
        relations: s.relations,
        wars: s.wars,
        newsEvents: s.newsEvents,
        currentTick: s.tick,
        gameMode: s.gameMode,
      });
      if (res.soundCue === 'error') sound.playClick();
      else if (res.soundCue) playEmpireSoundCue(res.soundCue);
      return {
        ...(res.nations ? { nations: res.nations } : {}),
        ...(res.relations ? { relations: res.relations } : {}),
        ...(res.newsEvents ? { newsEvents: res.newsEvents } : {}),
        toastMessage: res.toast,
      };
    }),

  setStraitNationAccess: (
    straitId: string,
    targetNationId: string,
    decision: StraitNationAccessRule | null
  ) =>
    set((s) => {
      const res = setStraitNationAccessDomain({
        nationId: s.playerNationId,
        straitId,
        targetNationId,
        decision,
        nations: s.nations,
        territories: s.territories,
        relations: s.relations,
        wars: s.wars,
      });
      if (res.soundCue === 'error') sound.playClick();
      else if (res.soundCue) playEmpireSoundCue(res.soundCue);
      return {
        ...(res.nations ? { nations: res.nations } : {}),
        ...(res.relations ? { relations: res.relations } : {}),
        toastMessage: res.toast,
      };
    }),

  requestStraitPassage: (straitId: string) =>
    set((s) => {
      const res = requestStraitPassageDomain({
        requesterId: s.playerNationId,
        straitId,
        nations: s.nations,
        territories: s.territories,
        relations: s.relations,
        wars: s.wars,
      });
      if (res.soundCue === 'error') sound.playClick();
      else if (res.soundCue) playEmpireSoundCue(res.soundCue);
      return {
        ...(res.nations ? { nations: res.nations } : {}),
        ...(res.relations ? { relations: res.relations } : {}),
        toastMessage: res.toast,
      };
    }),

  retaliateStraitBlock: (straitId: string) =>
    set((s) => {
      const res = retaliateStraitBlockDomain({
        nationId: s.playerNationId,
        straitId,
        nations: s.nations,
        territories: s.territories,
        relations: s.relations,
        wars: s.wars,
        warJustifications: s.warJustifications,
        newsEvents: s.newsEvents,
        currentTick: s.tick,
        gameMode: s.gameMode,
      });
      if (res.soundCue === 'error') sound.playClick();
      else if (res.soundCue) playEmpireSoundCue(res.soundCue);
      return {
        ...(res.nations ? { nations: res.nations } : {}),
        ...(res.relations ? { relations: res.relations } : {}),
        ...(res.warJustifications ? { warJustifications: res.warJustifications } : {}),
        ...(res.activeCasusBelliJustificationId
          ? { activeCasusBelliJustificationId: res.activeCasusBelliJustificationId }
          : {}),
        ...(res.newsEvents ? { newsEvents: res.newsEvents } : {}),
        toastMessage: res.toast,
      };
    }),

  confirmPendingStraitTransit: () =>
    set((s) => {
      const pending = s.pendingStraitTransit;
      if (!pending) return {};
      const patch = orderNavalFleetMoveDomain({
        fleetId: pending.fleetId,
        targetCoords: pending.targetCoords,
        isTargetLand: pending.isTargetLand,
        targetTerritoryId: pending.targetTerritoryId,
        territories: s.territories,
        nations: s.nations,
        relations: s.relations,
        wars: s.wars,
        navalFleets: s.navalFleets,
        playerNationId: s.playerNationId,
        speed: s.speed,
        requireTransitConfirmation: false,
      });
      if (patch.navalFleets) {
        sound.playNavalHorn();
      } else {
        sound.playClick();
      }
      return {
        ...patch,
        pendingStraitTransit: null,
      };
    }),

  dismissPendingStraitTransit: () => set({ pendingStraitTransit: null }),
});
