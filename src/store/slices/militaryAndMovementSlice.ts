import { redirectMarchingArmy } from '../../engine/actions/redirectMarchingArmy';
import { buildUndoableArmyOrderRecord, undoArmyOrderDomain } from '../../engine/actions/undoArmyMove';
import {
  GameScreenState,
  SpeedLevel,
  WorldNewsEvent,
} from '../../types/game';
import { formatGameDate } from '../../engine/simulationEngine';
import { executeWartimeTradeRaidDomain } from '../../engine/straitsAndTradeEngine';
import { executeTacticalOrderDomain } from '../../engine/actions/tacticalOrderActions';
import { hireForeignNationMercenaryDomain } from '../../engine/mercenaryMarketEngine';
import {
  batchBorderMobilizationDomain,
  batchRecruitUnitsDomain,
  disbandArmyDomain,
  disbandSeaArmyDomain,
  executeArmyMoveDomain,
  executeBatchArmyMoveDomain,
  executeDisembarkFromSeaDomain,
  executeEmbarkToSeaDomain,
  gatherAllArmiesToTerritoryDomain,
  hireMercenaryDomain,
  launchNuclearStrikeDomain,
  mergeNeighborArmiesDomain,
  mergeProvinceArmiesDomain,
  modernizeNationalArmyDomain,
  recruitOrAssignGeneralDomain,
  recruitUnitDomain,
  siegeBombardmentDomain,
  splitProvinceArmyDomain,
} from '../../engine/empireAndArmyActions';
import {
  buildNavalShipDomain,
  disbandNavalFleetDomain,
  modernizeNationalNavyDomain,
  orderNavalFleetMoveDomain,
  returnNavalFleetToHomePortDomain,
} from '../../engine/actions/navalFleetActions';
import { evaluatePlayerAiCommander } from '../../engine/playerAiCommander';
import { resolveTacticalBattleOutcomeDomain } from '../../engine/diplomacyAndWarActions';
import { sound } from '../../utils/soundEngine';
import { playEmpireSoundCue, withSoundCue } from '../playDomainSoundCue';
import { tryDispatchOnlineAction } from '../../multiplayer/multiplayerBridge';
import {
  evaluateCampaignOutcome,
  GameStoreSlice,
  GameStoreState,
} from '../storeTypes';
import { getRuntimeActiveModProfile, MODERN_UI_PROFILE_ID } from '../../data/modProfiles';
import { loadModernModPrefs } from '../../data/modernModFeatures';

type MilitaryAndMovementSliceKeys =
  | 'pendingWarMove'
  | 'aiCommanderEnabled'
  | 'aiCommanderStance'
  | 'aiCommanderScope'
  | 'activeTacticalBattle'
  | 'recentRecruitFeedback' | 'lastUndoableArmyOrder'
  | 'setPendingWarMove'
  | 'confirmPendingWarMove'
  | 'toggleAiCommander'
  | 'setAiCommanderStance'
  | 'setAiCommanderScope'
  | 'applyTacticalOrder'
  | 'recruitUnit'
  | 'hireMercenary' | 'hireForeignNationMercenary'
  | 'launchNuclearStrike'
  | 'recruitOrAssignGeneral'
  | 'batchBorderMobilization'
  | 'batchRecruitUnits'
  | 'executeArmyMove' | 'undoLastArmyOrder'
  | 'redirectMarchingArmy'
  | 'executeBatchArmyMove'
  | 'executeEmbarkToSea'
  | 'executeDisembarkFromSea'
  | 'disbandSeaArmy'
  | 'buildNavalShip'
  | 'orderNavalFleetMove'
  | 'returnNavalFleetToHomePort'
  | 'disbandNavalFleet'
  | 'modernizeNationalNavy'
  | 'mergeNeighborArmies'
  | 'mergeProvinceArmies'
  | 'splitProvinceArmy'
  | 'gatherAllArmies'
  | 'disbandArmy'
  | 'modernizeNationalArmy'
  | 'siegeBombardment'
  | 'raidEnemyTradeRoutes'
  | 'applyBattleOutcome';

export const createMilitaryAndMovementSlice: GameStoreSlice<
  Pick<GameStoreState, MilitaryAndMovementSliceKeys>
> = (set, get) => ({
  pendingWarMove: null,
  aiCommanderEnabled: false,
  aiCommanderStance: 'BALANCED',
  aiCommanderScope: 'BOTH',
  activeTacticalBattle: null,
  recentRecruitFeedback: null,
  lastUndoableArmyOrder: null,

  setPendingWarMove: (pendingWarMove) => set({ pendingWarMove }),

  confirmPendingWarMove: () => {
    const cur = get();
    if (cur.pendingWarMove) {
      const pwm = cur.pendingWarMove;
      const ratio = pwm.moveRatio ?? cur.moveRatio;
      const dispatched = pwm.sourceSeaArmyId
        ? tryDispatchOnlineAction({
            type: 'DISEMBARK_FROM_SEA',
            sourceSeaArmyId: pwm.sourceSeaArmyId,
            toTerritoryId: pwm.toId,
            moveRatio: ratio,
            forceDeclareWar: true,
          })
        : pwm.sourceTerritoryIds && pwm.sourceTerritoryIds.length > 0
        ? tryDispatchOnlineAction({
            type: 'BATCH_ARMY_MOVE',
            sourceIds: pwm.sourceTerritoryIds,
            toId: pwm.toId,
            moveRatio: ratio,
            forceDeclareWar: true,
          })
        : tryDispatchOnlineAction({
            type: 'ARMY_MOVE',
            fromId: pwm.fromId,
            toId: pwm.toId,
            moveRatio: ratio,
            forceDeclareWar: true,
          });
      if (dispatched) {
        set({ pendingWarMove: null, moveRatio: 1 });
        return;
      }
    }
    set((s) => {
      if (!s.pendingWarMove) return {};
      const sourceIds = s.pendingWarMove.sourceTerritoryIds;
      const sourceSeaArmyId = s.pendingWarMove.sourceSeaArmyId;
      const patch = withSoundCue(
        sourceSeaArmyId
          ? executeDisembarkFromSeaDomain({
              ...s,
              sourceSeaArmyId,
              toTerritoryId: s.pendingWarMove.toId,
              moveRatio: s.pendingWarMove.moveRatio ?? s.moveRatio,
              forceDeclareWar: true,
            })
          : sourceIds && sourceIds.length > 0
          ? executeBatchArmyMoveDomain({
              ...s,
              sourceIds,
              moveRatio: s.pendingWarMove.moveRatio ?? s.moveRatio,
              toId: s.pendingWarMove.toId,
              forceDeclareWar: true,
            })
          : executeArmyMoveDomain({
              ...s,
              fromId: s.pendingWarMove.fromId,
              toId: s.pendingWarMove.toId,
              armyStackId: s.pendingWarMove.armyStackId ?? null,
              forceDeclareWar: true,
            })
      );
      return {
        ...patch,
        pendingWarMove: patch.pendingWarMove ?? null,
        selectedArmyStackId: patch.movements ? null : s.selectedArmyStackId,
        moveRatio: patch.pendingWarMove ? s.pendingWarMove.moveRatio ?? s.moveRatio : 1,
        ...(patch.warAnnouncement
          ? { activeWarAnnouncement: patch.warAnnouncement }
          : {}),
        ...(patch.movements && s.speed === 0
          ? { speed: 1 as SpeedLevel, toastMessage: 'Emir verildi — zaman başlatıldı.' }
          : {}),
      };
    });
  },

  toggleAiCommander: () =>
    set((s) => {
      const nextEnabled = !s.aiCommanderEnabled;
      sound.playClick();
      if (!nextEnabled) {
        return {
          aiCommanderEnabled: false,
          toastMessage:
            'Yapay Zekâ Komutanı kapatıldı; ordu kontrolü tamamen sizde.',
        };
      }
      const inWar = s.wars.some(
        (w) =>
          w.attackerId === s.playerNationId ||
          w.defenderId === s.playerNationId ||
          w.attackers.includes(s.playerNationId) ||
          w.defenders.includes(s.playerNationId)
      );
      const hasRebels = Object.values(s.territories).some(
        (t) => t && t.ownerId === s.playerNationId && Boolean(t.rebelHeld)
      );
      if (!inWar && !hasRebels) {
        return {
          aiCommanderEnabled: true,
          toastMessage:
            'Yapay Zekâ Komutanı hazır! Barıştasınız — yeni bir savaşta veya isyanda orduları otomatik yönetecek.',
        };
      }
      const immediateRes = evaluatePlayerAiCommander({
        tick: s.tick,
        playerNationId: s.playerNationId,
        nations: s.nations,
        territories: s.territories,
        relations: s.relations,
        wars: s.wars,
        battles: s.battles,
        navalBattles: s.navalBattles,
        movements: s.movements,
        seaArmies: s.seaArmies,
        navalFleets: s.navalFleets,
        stance: s.aiCommanderStance,
        scope: s.aiCommanderScope,
      });
      if (immediateRes) {
        sound.playMarch();
        return {
          aiCommanderEnabled: true,
          territories: immediateRes.updatedTerritories,
          ...(immediateRes.updatedSeaArmies
            ? { seaArmies: immediateRes.updatedSeaArmies }
            : {}),
          ...(immediateRes.updatedNavalFleets
            ? { navalFleets: immediateRes.updatedNavalFleets }
            : {}),
          movements: [...s.movements, ...immediateRes.newMovements],
          toastMessage:
            immediateRes.summaryToast ||
            'Yapay Zekâ Komutanı aktif! Savaş cepheleri devralındı.',
        };
      }
      return {
        aiCommanderEnabled: true,
        toastMessage:
          'Yapay Zekâ Komutanı aktif! Uygun cephe fırsatı oluştuğunda birlikleri otomatik yönetecek.',
      };
    }),

  setAiCommanderStance: (stance) =>
    set((s) => {
      sound.playClick();
      const stanceName =
        stance === 'AGGRESSIVE'
          ? 'Taarruz Duruşu (Agresif İlerleyiş)'
          : stance === 'DEFENSIVE'
          ? 'Savunma Duruşu (Güçlü Garnizon & Kuşatma Kurtarma)'
          : 'Dengeli Duruş (Standart Strateji)';
      return {
        aiCommanderStance: stance,
        toastMessage: s.aiCommanderEnabled
          ? `YZ Cephe Duruşu güncellendi: ${stanceName}`
          : `YZ Cephe Duruşu seçildi: ${stanceName}`,
      };
    }),

  setAiCommanderScope: (scope) =>
    set((s) => {
      sound.playClick();
      const scopeLabel =
        scope === 'LAND_ONLY'
          ? 'Sadece Kara Orduları'
          : scope === 'NAVAL_ONLY'
          ? 'Sadece Donanma Filoları'
          : 'Her İkisi (Kara & Donanma)';
      return {
        aiCommanderScope: scope,
        toastMessage: s.aiCommanderEnabled
          ? `YZ Komuta Kapsamı güncellendi: ${scopeLabel}`
          : `YZ Komuta Kapsamı seçildi: ${scopeLabel}`,
      };
    }),

  applyTacticalOrder: (territoryId, tactic) => {
    if (
      tryDispatchOnlineAction({
        type: 'APPLY_TACTICAL_ORDER',
        territoryId,
        tactic,
      })
    ) {
      return;
    }
    set((s) => {
      const patch = executeTacticalOrderDomain({
        territoryId,
        tactic,
        playerNationId: s.playerNationId,
        tick: s.tick,
        gameMode: s.gameMode,
        nations: s.nations,
        territories: s.territories,
        wars: s.wars,
        battles: s.battles,
        dismissedVictoryBanner: s.dismissedVictoryBanner,
        hasPendingEnemyPeaceDictate: Boolean(s.pendingEnemyPeaceDictate),
      });
      return {
        ...(patch.battles ? { battles: patch.battles } : {}),
        ...(patch.wars ? { wars: patch.wars } : {}),
        ...(patch.nations ? { nations: patch.nations } : {}),
        ...(patch.territories ? { territories: patch.territories } : {}),
        ...(patch.closeBattleOverview
          ? { activeBattleOverviewTerritoryId: null }
          : {}),
        ...(patch.toastMessage ? { toastMessage: patch.toastMessage } : {}),
        ...(patch.campaignOutcome
          ? {
              campaignOutcome: patch.campaignOutcome,
              screenState: 'VICTORY_SUMMARY' as GameScreenState,
              speed: 0 as SpeedLevel,
            }
          : {}),
      };
    });
  },

  recruitUnit: (territoryId, unitType, amount, baseGoldCost) => {
    if (
      tryDispatchOnlineAction({
        type: 'RECRUIT_UNIT',
        territoryId,
        unitType,
        amount,
        baseGoldCost,
      })
    ) {
      sound.playRecruit();
      return;
    }
    set((s) => {
      const bypassEquipment =
        getRuntimeActiveModProfile().id === MODERN_UI_PROFILE_ID &&
        loadModernModPrefs().streamlinedMilitary;
      const patch = withSoundCue(recruitUnitDomain({
        territoryId, unitType, amount, baseGoldCost, territories: s.territories,
        nations: s.nations, playerNationId: s.playerNationId, gameMode: s.gameMode, tick: s.tick,
        bypassEquipment,
      }));
      return { ...patch, ...(patch.recruitFeedback ? { recentRecruitFeedback: patch.recruitFeedback } : {}) };
    });
  },

  hireMercenary: (territoryId, companyId, customTroops) => {
    if (
      tryDispatchOnlineAction({
        type: 'HIRE_MERCENARY',
        territoryId,
        companyId,
        customTroops,
      })
    ) {
      sound.playRecruit();
      return;
    }
    set((s) => {
      const patch = withSoundCue(hireMercenaryDomain({
        territoryId, companyId, customTroops, territories: s.territories,
        nations: s.nations, playerNationId: s.playerNationId, gameMode: s.gameMode, tick: s.tick,
      }));
      return { ...patch, ...(patch.recruitFeedback ? { recentRecruitFeedback: patch.recruitFeedback } : {}) };
    });
  },
  hireForeignNationMercenary: (territoryId, sellerNationId, customTroops) => {
    set((s) => {
      const patch = withSoundCue(hireForeignNationMercenaryDomain({
        territoryId, sellerNationId, customTroops, territories: s.territories, nations: s.nations,
        relations: s.relations, wars: s.wars, playerNationId: s.playerNationId, gameMode: s.gameMode, tick: s.tick,
      }));
      return { ...patch, ...(patch.recruitFeedback ? { recentRecruitFeedback: patch.recruitFeedback } : {}) };
    });
  },

  launchNuclearStrike: (territoryId) => {
    if (tryDispatchOnlineAction({ type: 'LAUNCH_NUCLEAR_STRIKE', territoryId })) return;
    set((s) => {
      const patch = withSoundCue(launchNuclearStrikeDomain({
        territoryId, territories: s.territories, nations: s.nations, relations: s.relations,
        wars: s.wars, playerNationId: s.playerNationId, tick: s.tick, gameMode: s.gameMode, newsEvents: s.newsEvents,
      }));
      return { ...patch, ...(patch.warAnnouncement ? { activeWarAnnouncement: patch.warAnnouncement } : {}) };
    });
  },

  recruitOrAssignGeneral: (generalId) =>
    set((s) => withSoundCue(recruitOrAssignGeneralDomain({ generalId, nations: s.nations, playerNationId: s.playerNationId }))),

  batchBorderMobilization: () => {
    if (tryDispatchOnlineAction({ type: 'BATCH_BORDER_MOBILIZATION' })) {
      sound.playRecruit();
      return;
    }
    set((s) => {
      const patch = withSoundCue(batchBorderMobilizationDomain({
        territories: s.territories, nations: s.nations, playerNationId: s.playerNationId, gameMode: s.gameMode, tick: s.tick,
      }));
      return { ...patch, ...(patch.recruitFeedback ? { recentRecruitFeedback: patch.recruitFeedback } : {}) };
    });
  },

  batchRecruitUnits: (
    scope,
    unitMode = 'MIXED',
    territoryId,
    roundsPerCity = 1,
    spawnTerritoryId,
    customUnitCounts
  ) => {
    const cur = get();
    if (
      tryDispatchOnlineAction({
        type: 'BATCH_RECRUIT',
        scope,
        unitMode,
        territoryId: territoryId || cur.selectedTerritoryId || undefined,
        roundsPerCity,
        spawnTerritoryId,
        customUnitCounts,
      })
    ) {
      sound.playRecruit();
      return;
    }
    set((s) => {
      const patch = withSoundCue(batchRecruitUnitsDomain({
        territories: s.territories, nations: s.nations, playerNationId: s.playerNationId,
        scope, unitMode, territoryId: territoryId || s.selectedTerritoryId || undefined,
        roundsPerCity, spawnTerritoryId, customUnitCounts, gameMode: s.gameMode, tick: s.tick,
      }));
      return { ...patch, ...(patch.recruitFeedback ? { recentRecruitFeedback: patch.recruitFeedback } : {}) };
    });
  },

  redirectMarchingArmy: (movementId, targetId) => {
    if (tryDispatchOnlineAction({ type: 'REDIRECT_MARCH', movementId, targetId })) return;
    set((s) => {
      const movement = s.movements.find((m) => m.id === movementId);
      if (!movement) return { toastMessage: 'Ordu artık hareket halinde değil.' };
      const result = redirectMarchingArmy({ ...s, movement, ownerId: s.playerNationId, targetId });
      if (!result.movement) return { toastMessage: result.error };
      return { movements: s.movements.map((m) => m.id === movementId ? result.movement! : m), toastMessage: movement.isNaval ? 'Yeni rota çıkarma sonrasında uygulanacak.' : 'Orduya yeni rota verildi.' };
    });
  },

  executeArmyMove: (fromId, toId) => {
    const cur = get();
    const activeStackId =
      cur.selectedTerritoryId === fromId ? cur.selectedArmyStackId : null;
    if (
      tryDispatchOnlineAction({
        type: 'ARMY_MOVE',
        fromId,
        toId,
        moveRatio: cur.moveRatio,
      })
    ) {
      sound.playMarch();
      set({ armyOrderSourceId: null, selectedArmyStackId: null, moveRatio: 1 });
      return;
    }
    set((s) => {
      const stackId =
        s.selectedTerritoryId === fromId ? s.selectedArmyStackId : activeStackId;
      const patch = withSoundCue(executeArmyMoveDomain({
        ...s,
        fromId,
        toId,
        armyStackId: stackId,
      }));
      const undoRec = patch.movements ? buildUndoableArmyOrderRecord({ previousMovements: s.movements, nextMovements: patch.movements, playerNationId: s.playerNationId, toTerritoryId: toId, tick: s.tick, targetName: s.territories[toId]?.name }) : null;
      return {
        ...patch,
        ...(patch.warAnnouncement ? { activeWarAnnouncement: patch.warAnnouncement } : {}),
        ...(patch.movements ? { moveRatio: 1, selectedArmyStackId: null } : {}),
        ...(undoRec ? { lastUndoableArmyOrder: undoRec } : {}),
      };
    });
  },

  undoLastArmyOrder: () => {
    const s = get();
    const res = undoArmyOrderDomain({ record: s.lastUndoableArmyOrder, movements: s.movements, territories: s.territories, playerNationId: s.playerNationId });
    if (!res.ok) {
      sound.playDeny();
      set({ lastUndoableArmyOrder: null, toastMessage: res.reason === 'EXPIRED_OR_TOO_FAR' ? 'Ordu artık geri çağrılamayacak kadar ilerledi.' : 'Geri alınabilecek son ordu emri bulunamadı.' });
      return false;
    }
    sound.playClick();
    set({ movements: res.movements, territories: res.territories, lastUndoableArmyOrder: null, toastMessage: `Son ordu emri iptal edildi (+${res.restoredTroops.toLocaleString('tr-TR')} asker başlangıç eyaletine döndü).` });
    return true;
  },

  executeBatchArmyMove: (sourceIds, toId, ratioOverride) => {
    const cur = get();
    if (
      tryDispatchOnlineAction({
        type: 'BATCH_ARMY_MOVE',
        sourceIds,
        toId,
        moveRatio: ratioOverride ?? cur.moveRatio,
      })
    ) {
      sound.playMarch();
      set({ armyOrderSourceId: null, moveRatio: 1 });
      return;
    }
    set((s) => {
      const patch = withSoundCue(executeBatchArmyMoveDomain({
        ...s,
        sourceIds,
        toId,
        moveRatio: ratioOverride ?? s.moveRatio,
      }));
      const undoRec = patch.movements ? buildUndoableArmyOrderRecord({ previousMovements: s.movements, nextMovements: patch.movements, playerNationId: s.playerNationId, toTerritoryId: toId, tick: s.tick, targetName: s.territories[toId]?.name }) : null;
      return {
        ...patch,
        ...(patch.warAnnouncement ? { activeWarAnnouncement: patch.warAnnouncement } : {}),
        ...(patch.movements ? { moveRatio: 1 } : {}),
        ...(undoRec ? { lastUndoableArmyOrder: undoRec } : {}),
      };
    });
  },

  executeEmbarkToSea: (targetCoords, targetSeaArmyId = null) => {
    const pickSources = (st: GameStoreState) => {
      const seaId = st.seaArmyOrderSourceId || (st.seaArmies.some((sa) => sa.id === st.selectedSeaArmyId && sa.ownerId === st.playerNationId) ? st.selectedSeaArmyId : null);
      const terr = st.selectedTerritoryId ? st.territories[st.selectedTerritoryId] : null;
      const landId = st.armyOrderSourceId || (!seaId && terr?.ownerId === st.playerNationId && !terr.isOccupied ? terr.id : null);
      return { sourceTerritoryId: landId, sourceSeaArmyId: seaId };
    };
    const cur = get();
    const curSources = pickSources(cur);
    if (
      tryDispatchOnlineAction({
        type: 'EMBARK_TO_SEA',
        sourceTerritoryId: curSources.sourceTerritoryId,
        sourceSeaArmyId: curSources.sourceSeaArmyId,
        targetCoords,
        targetSeaArmyId,
        moveRatio: cur.moveRatio,
      })
    ) {
      sound.playMarch();
      set({ armyOrderSourceId: null, seaArmyOrderSourceId: null, moveRatio: 1 });
      return;
    }
    set((s) => {
      const src = pickSources(s);
      const patch = withSoundCue(executeEmbarkToSeaDomain({
        sourceTerritoryId: src.sourceTerritoryId,
        sourceSeaArmyId: src.sourceSeaArmyId,
        targetCoords,
        targetSeaArmyId,
        territories: s.territories,
        nations: s.nations,
        relations: s.relations,
        wars: s.wars,
        movements: s.movements,
        seaArmies: s.seaArmies,
        navalFleets: s.navalFleets,
        playerNationId: s.playerNationId,
        moveRatio: s.moveRatio,
        speed: s.speed,
      }));
      return {
        ...patch,
        ...(patch.movements ? { moveRatio: 1 } : {}),
        ...(patch.movements && s.speed === 0
          ? { speed: 1 as SpeedLevel, toastMessage: 'Emir verildi — zaman başlatıldı.' }
          : {}),
      };
    });
  },

  executeDisembarkFromSea: (sourceSeaArmyId, toTerritoryId) => {
    const cur = get();
    if (
      tryDispatchOnlineAction({
        type: 'DISEMBARK_FROM_SEA',
        sourceSeaArmyId,
        toTerritoryId,
        moveRatio: cur.moveRatio,
      })
    ) {
      sound.playMarch();
      set({ seaArmyOrderSourceId: null, moveRatio: 1 });
      return;
    }
    set((s) => {
      const patch = withSoundCue(executeDisembarkFromSeaDomain({
        sourceSeaArmyId,
        toTerritoryId,
        territories: s.territories,
        nations: s.nations,
        relations: s.relations,
        wars: s.wars,
        movements: s.movements,
        seaArmies: s.seaArmies,
        navalFleets: s.navalFleets,
        playerNationId: s.playerNationId,
        moveRatio: s.moveRatio,
        tick: s.tick,
        gameMode: s.gameMode,
        newsEvents: s.newsEvents,
        speed: s.speed,
      }));
      return {
        ...patch,
        ...(patch.warAnnouncement
          ? { activeWarAnnouncement: patch.warAnnouncement }
          : {}),
        ...(patch.movements ? { moveRatio: 1 } : {}),
        ...(patch.movements && s.speed === 0
          ? { speed: 1 as SpeedLevel, toastMessage: 'Emir verildi — zaman başlatıldı.' }
          : {}),
      };
    });
  },

  disbandSeaArmy: (seaArmyId, ratio) => {
    if (tryDispatchOnlineAction({ type: 'DISBAND_SEA_ARMY', seaArmyId, ratio })) {
      return;
    }
    set((s) => {
      const patch = withSoundCue(disbandSeaArmyDomain({
        seaArmyId,
        ratio,
        seaArmies: s.seaArmies,
        nations: s.nations,
        playerNationId: s.playerNationId,
      }));
      const cleanedPatch = { ...patch };
      if (cleanedPatch.seaArmyOrderSourceId === undefined) {
        delete cleanedPatch.seaArmyOrderSourceId;
      }
      return cleanedPatch;
    });
  },

  buildNavalShip: (territoryId, shipClass, count = 1) => {
    if (
      tryDispatchOnlineAction({
        type: 'BUILD_NAVAL_SHIP',
        territoryId,
        shipClass,
        count,
      })
    ) {
      sound.playBuild();
      return;
    }
    set((s) =>
      withSoundCue(buildNavalShipDomain({
        territoryId,
        shipClass,
        count,
        territories: s.territories,
        nations: s.nations,
        navalFleets: s.navalFleets,
        playerNationId: s.playerNationId,
        gameMode: s.gameMode,
      }))
    );
  },

  orderNavalFleetMove: (fleetId, targetCoords, isTargetLand = false, targetTerritoryId = null) => {
    if (
      tryDispatchOnlineAction({
        type: 'ORDER_NAVAL_FLEET_MOVE',
        fleetId,
        targetCoords,
        isTargetLand,
        targetTerritoryId,
      })
    ) {
      sound.playNavalHorn();
      set({ navalFleetOrderSourceId: null });
      return;
    }
    set((s) => {
      const patch = withSoundCue(orderNavalFleetMoveDomain({
        fleetId,
        targetCoords,
        isTargetLand,
        targetTerritoryId,
        territories: s.territories,
        nations: s.nations,
        relations: s.relations,
        wars: s.wars,
        navalFleets: s.navalFleets,
        navalBattles: s.navalBattles,
        tick: s.tick,
        playerNationId: s.playerNationId,
        speed: s.speed,
        requireTransitConfirmation: true,
      }));
      if (patch.navalFleets) sound.playNavalHorn();
      else if (patch.pendingStraitTransit) sound.playClick();
      return patch;
    });
  },

  returnNavalFleetToHomePort: (fleetId) => {
    if (tryDispatchOnlineAction({ type: 'RETURN_NAVAL_FLEET', fleetId })) {
      sound.playNavalHorn();
      return;
    }
    set((s) => {
      const patch = withSoundCue(returnNavalFleetToHomePortDomain({
        fleetId,
        territories: s.territories,
        nations: s.nations,
        relations: s.relations,
        wars: s.wars,
        navalFleets: s.navalFleets,
        navalBattles: s.navalBattles,
        tick: s.tick,
        playerNationId: s.playerNationId,
        speed: s.speed,
      }));
      if (patch.navalFleets) sound.playNavalHorn();
      return patch;
    });
  },

  disbandNavalFleet: (fleetId, ratio) => {
    if (tryDispatchOnlineAction({ type: 'DISBAND_NAVAL_FLEET', fleetId, ratio })) {
      return;
    }
    set((s) =>
      withSoundCue(disbandNavalFleetDomain({
        fleetId,
        ratio,
        navalFleets: s.navalFleets,
        nations: s.nations,
        playerNationId: s.playerNationId,
      }))
    );
  },

  modernizeNationalNavy: () => {
    if (tryDispatchOnlineAction({ type: 'MODERNIZE_NAVY' })) return;
    set((s) =>
      withSoundCue(modernizeNationalNavyDomain({
        nations: s.nations,
        navalFleets: s.navalFleets,
        playerNationId: s.playerNationId,
        gameMode: s.gameMode,
      }))
    );
  },

  mergeNeighborArmies: (targetTerritoryId) => {
    if (
      tryDispatchOnlineAction({
        type: 'MERGE_NEIGHBOR_ARMIES',
        targetTerritoryId,
      })
    ) {
      sound.playMarch();
      return;
    }
    set((s) =>
      withSoundCue(mergeNeighborArmiesDomain({
        targetTerritoryId,
        territories: s.territories,
        wars: s.wars,
        battles: s.battles,
        movements: s.movements,
        playerNationId: s.playerNationId,
        speed: s.speed,
      }))
    );
  },

  mergeProvinceArmies: (territoryId) => {
    set((s) => {
      const patch = withSoundCue(mergeProvinceArmiesDomain({
        territoryId,
        territories: s.territories,
        battles: s.battles,
        playerNationId: s.playerNationId,
      }));
      return {
        ...patch,
        ...(patch.territories ? { selectedArmyStackId: null } : {}),
      };
    });
  },

  splitProvinceArmy: (territoryId, armyStackId = null) => {
    set((s) => {
      const targetStackId =
        armyStackId ??
        (s.selectedTerritoryId === territoryId ? s.selectedArmyStackId : null);
      const patch = withSoundCue(splitProvinceArmyDomain({
        territoryId,
        armyStackId: targetStackId,
        territories: s.territories,
        battles: s.battles,
        playerNationId: s.playerNationId,
      }));
      return {
        ...patch,
        ...(patch.territories ? { selectedArmyStackId: null } : {}),
      };
    });
  },

  gatherAllArmies: (targetTerritoryId, moveRatio = 1) => {
    if (
      tryDispatchOnlineAction({
        type: 'GATHER_ALL_ARMIES',
        targetTerritoryId,
        moveRatio,
      })
    ) {
      sound.playMarch();
      return;
    }
    set((s) =>
      withSoundCue(gatherAllArmiesToTerritoryDomain({
        targetTerritoryId,
        territories: s.territories,
        nations: s.nations,
        relations: s.relations,
        wars: s.wars,
        battles: s.battles,
        movements: s.movements,
        navalFleets: s.navalFleets,
        playerNationId: s.playerNationId,
        speed: s.speed,
        moveRatio,
      }))
    );
  },

  disbandArmy: (territoryId, ratio) => {
    if (tryDispatchOnlineAction({ type: 'DISBAND_ARMY', territoryId, ratio })) {
      return;
    }
    set((s) =>
      withSoundCue(disbandArmyDomain({
        territoryId,
        ratio,
        territories: s.territories,
        nations: s.nations,
        battles: s.battles,
        playerNationId: s.playerNationId,
      }))
    );
  },

  modernizeNationalArmy: () => {
    if (tryDispatchOnlineAction({ type: 'MODERNIZE_ARMY' })) return;
    set((s) => withSoundCue(modernizeNationalArmyDomain(s)));
  },

  siegeBombardment: (territoryId, method) => {
    if (
      tryDispatchOnlineAction({
        type: 'SIEGE_BOMBARDMENT',
        territoryId,
        method,
      })
    ) {
      return;
    }
    set((s) =>
      withSoundCue(siegeBombardmentDomain({
        territoryId,
        method,
        territories: s.territories,
        nations: s.nations,
        wars: s.wars,
        playerNationId: s.playerNationId,
        gameMode: s.gameMode,
      }))
    );
  },

  raidEnemyTradeRoutes: () => {
    if (tryDispatchOnlineAction({ type: 'RAID_ENEMY_TRADE_ROUTES' })) return;
    const s = get();
    const res = executeWartimeTradeRaidDomain({
      playerNationId: s.playerNationId,
      gameMode: s.gameMode,
      tick: s.tick,
      nations: s.nations,
      territories: s.territories,
      wars: s.wars,
    });
    if (!res.ok) {
      sound.playClick();
      set({ toastMessage: res.toastMessage });
      return;
    }
    sound.playMarch();
    const nextNews: WorldNewsEvent[] = [
      {
        id: `raid_${s.tick}_${Math.random().toString(36).slice(2, 7)}`,
        tick: s.tick,
        dateStr: formatGameDate(s.tick, s.gameMode),
        title: `Ticaret Hattı Baskını (+${res.plunderedGold} Altın)`,
        description: `Akıncı ve donanma müfrezelerimiz ${res.targetNationName} kontrolündeki (${res.corridorName}) hattını vurarak +${res.plunderedGold} Altın ganimet ele geçirdi!`,
        type: 'WAR',
      },
      ...s.newsEvents.slice(0, 39),
    ];
    set({
      nations: res.nations,
      territories: res.territories,
      newsEvents: nextNews,
      toastMessage: res.toastMessage,
    });
  },

  applyBattleOutcome: (finalBattle) => {
    const s = get();
    const patch = resolveTacticalBattleOutcomeDomain({
      finalBattle,
      playerNationId: s.playerNationId,
      tick: s.tick,
      gameMode: s.gameMode,
      nations: s.nations,
      territories: s.territories,
      relations: s.relations,
      wars: s.wars,
      newsEvents: s.newsEvents,
      movements: s.movements,
    });
    playEmpireSoundCue(patch.soundCue);

    const nextTerritories = patch.territories || s.territories;
    const outcome = evaluateCampaignOutcome(
      nextTerritories,
      s.playerNationId,
      s.dismissedVictoryBanner
    );

    set({
      activeTacticalBattle: null,
      ...(patch.nations ? { nations: patch.nations } : {}),
      ...(patch.territories ? { territories: patch.territories } : {}),
      ...(patch.relations ? { relations: patch.relations } : {}),
      ...(patch.wars ? { wars: patch.wars } : {}),
      ...(patch.movements ? { movements: patch.movements } : {}),
      ...(patch.newsEvents ? { newsEvents: patch.newsEvents } : {}),
      ...(patch.toast ? { toastMessage: patch.toast } : {}),
      ...(outcome
        ? {
            campaignOutcome: outcome,
            screenState: 'VICTORY_SUMMARY' as GameScreenState,
            speed: 0 as SpeedLevel,
          }
        : {}),
    });
  },
});
