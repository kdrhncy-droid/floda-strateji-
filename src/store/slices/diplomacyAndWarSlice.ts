import { withPlayerNationColor } from '../../engine/core/playerNationColor';
import { captureAnnexedPortFleets } from '../../engine/annexedNavalSpoils';
import {
  DiplomaticEnvoy,
  GameScreenState,
  SpeedLevel,
  WarJustification,
} from '../../types/game';
import {
  callAllyToWarDomain,
  evaluateLandPurchaseDomain,
  executeDiplomaticActionDomain,
  issueProvinceUltimatumDomain,
  resolvePeaceConferenceDomain,
  resolvePeaceDealDomain,
  respondToDiplomaticOfferDomain,
} from '../../engine/diplomacyAndWarActions';
import { sendMilitaryAidDomain } from '../../engine/actions/militaryAidActions';
import { canStartWarJustification, computeJustificationDurationDays } from '../../engine/warJustificationEngine';
import { getOrCreateRelation, isAtWar } from '../../engine/simulationEngine';
import { cleanNationName } from '../../utils/formatters';
import { applyEnemyPeaceDictateDomain } from '../../engine/ai/aiPeaceSettlements';
import { recordTimelapseProgress } from '../../engine/timelapseEngine';
import { buildPeaceConquestSummary } from '../../engine/gameplayFeelAndAlerts';
import { sound } from '../../utils/soundEngine';
import { playEmpireSoundCue as playDomainSoundCue } from '../playDomainSoundCue';
import { tryDispatchOnlineAction } from '../../multiplayer/multiplayerBridge';
import {
  evaluateCampaignOutcome,
  GameStoreSlice,
  GameStoreState,
} from '../storeTypes';

type DiplomacyAndWarSliceKeys =
  | 'incomingDiplomaticOffer'
  | 'incomingDiplomaticOffers'
  | 'pendingEnemyPeaceDictate'
  | 'postPeaceAssimilationPrompt'
  | 'showAssimilationModal'
  | 'pendingWarDeclarationTargetId'
  | 'diplomaticEnvoys'
  | 'warJustifications'
  | 'activeCasusBelliJustificationId'
  | 'activeWarAnnouncement'
  | 'peaceConquestSummary'
  | 'setShowAssimilationModal'
  | 'dismissPostPeaceAssimilationPrompt'
  | 'openPostPeaceAssimilationScreen'
  | 'openWarDeclarationModal'
  | 'dismissWarAnnouncement'
  | 'dismissPeaceConquestSummary'
  | 'cancelDiplomaticEnvoy'
  | 'confirmWarDeclaration'
  | 'startWarJustification'
  | 'cancelWarJustification'
  | 'openCasusBelliChoice'
  | 'executeJustifiedWarDeclaration'
  | 'diplomaticAction'
  | 'sendMilitaryAid'
  | 'respondToDiplomaticOffer'
  | 'offerLandPurchase'
  | 'issueProvinceUltimatum'
  | 'setPlayerNationColor'
  | 'peaceDeal'
  | 'callAllyToWar'
  | 'resolvePeaceConference'
  | 'acceptEnemyPeaceDictate';

export const createDiplomacyAndWarSlice: GameStoreSlice<
  Pick<GameStoreState, DiplomacyAndWarSliceKeys>
> = (set, get) => ({
  incomingDiplomaticOffer: null,
  incomingDiplomaticOffers: [],
  pendingEnemyPeaceDictate: null,
  postPeaceAssimilationPrompt: null,
  showAssimilationModal: false,
  pendingWarDeclarationTargetId: null,
  diplomaticEnvoys: [],
  warJustifications: [],
  activeCasusBelliJustificationId: null,
  activeWarAnnouncement: null,
  peaceConquestSummary: null,

  setShowAssimilationModal: (open) => set({ showAssimilationModal: open }),

  dismissPostPeaceAssimilationPrompt: () =>
    set({ postPeaceAssimilationPrompt: null }),

  openPostPeaceAssimilationScreen: () =>
    set((s) => {
      const firstId = s.postPeaceAssimilationPrompt?.territoryIds?.[0] || null;
      sound.playClick();
      return {
        postPeaceAssimilationPrompt: null,
        showAssimilationModal: true,
        ...(firstId ? { selectedTerritoryId: firstId } : {}),
      };
    }),

  openWarDeclarationModal: (targetNationId) =>
    set({ pendingWarDeclarationTargetId: targetNationId }),

  dismissWarAnnouncement: () => set({ activeWarAnnouncement: null }),

  dismissPeaceConquestSummary: () => set({ peaceConquestSummary: null }),

  cancelDiplomaticEnvoy: (envoyId) =>
    set((s) => {
      const targetEnvoy = s.diplomaticEnvoys.find((e) => e.id === envoyId);
      if (!targetEnvoy) return {};
      const targetName = s.nations[targetEnvoy.targetNationId]?.name || 'Ülke';
      sound.playClick();
      return {
        diplomaticEnvoys: s.diplomaticEnvoys.filter((e) => e.id !== envoyId),
        toastMessage: `${targetName} elçilik görevi iptal edildi.`,
      };
    }),

  confirmWarDeclaration: (targetNationId, calledAllyIds) => {
    if (
      tryDispatchOnlineAction({
        type: 'CONFIRM_WAR_DECLARATION',
        targetNationId,
        calledAllyIds,
      })
    ) {
      set({ pendingWarDeclarationTargetId: null });
      return;
    }
    const s = get();
    const totalPlayerGarrison = Object.values(s.territories)
      .filter((t) => t.ownerId === s.playerNationId)
      .reduce((sum, t) => sum + t.garrison, 0);

    const patch = executeDiplomaticActionDomain({
      targetNationId,
      action: 'DECLARE_WAR',
      playerNationId: s.playerNationId,
      totalPlayerGarrison,
      tick: s.tick,
      gameMode: s.gameMode,
      nations: s.nations,
      territories: s.territories,
      relations: s.relations,
      wars: s.wars,
      movements: s.movements,
      newsEvents: s.newsEvents,
      calledAllyIds,
      campaignDifficulty: s.campaignDifficulty,
      aiAggressiveness: s.settings.aiAggressiveness,
    });
    playDomainSoundCue(patch.soundCue);

    set({
      pendingWarDeclarationTargetId: null,
      ...(patch.nations ? { nations: patch.nations } : {}),
      ...(patch.territories ? { territories: patch.territories } : {}),
      ...(patch.relations ? { relations: patch.relations } : {}),
      ...(patch.wars ? { wars: patch.wars } : {}),
      ...(patch.movements ? { movements: patch.movements } : {}),
      ...(patch.newsEvents ? { newsEvents: patch.newsEvents } : {}),
      ...(patch.warAnnouncement
        ? { activeWarAnnouncement: patch.warAnnouncement }
        : {}),
      ...(patch.toast ? { toastMessage: patch.toast } : {}),
    });
  },

  startWarJustification: (targetNationId, calledAllyIds) => {
    const s = get();
    const player = s.nations[s.playerNationId];
    const target = s.nations[targetNationId];
    if (!player || !target || target.isEliminated || target.id === player.id) {
      return;
    }
    if (isAtWar(s.wars, player.id, target.id)) {
      set({ toastMessage: `${cleanNationName(target.name)} ile zaten savaş halindesiniz.` });
      return;
    }
    const rel = getOrCreateRelation(s.relations, player.id, target.id);
    if (rel.isAllied || rel.allianceType) {
      set({
        toastMessage: `${cleanNationName(target.name)} ile aktif ittifak bulunuyor! Önce ittifakı feshedin.`,
      });
      return;
    }
    if (rel.hasNonAggression) {
      set({
        toastMessage: `${cleanNationName(target.name)} ile Saldırmazlık Paktı aktif! Önce paktı iptal edin.`,
      });
      return;
    }
    if (rel.truceUntilTick > s.tick) {
      const rem = Math.max(1, rel.truceUntilTick - s.tick);
      set({
        toastMessage: `${cleanNationName(target.name)} ile ateşkes devam ediyor (${rem} gün kaldı).`,
      });
      return;
    }

    const existing = s.warJustifications.find(
      (j) => j.attackerId === player.id && j.targetNationId === target.id
    );
    if (existing) {
      if (existing.status === 'READY') {
        sound.playClick();
        set({
          pendingWarDeclarationTargetId: null,
          activeCasusBelliJustificationId: existing.id,
        });
      } else {
        const rem = Math.max(1, existing.readyTick - s.tick);
        set({
          pendingWarDeclarationTargetId: null,
          toastMessage: `${cleanNationName(target.name)} için savaş sebebi zaten hazırlanıyor (${rem} gün kaldı).`,
        });
      }
      return;
    }

    if (!canStartWarJustification(rel.score)) {
      set({ toastMessage: `Savaş sebebi araştırmak için ilişkiler -30'un altında olmalı (şu an ${rel.score}).` });
      return;
    }

    const durationDays = computeJustificationDurationDays({
      attacker: player,
      relationScore: rel.score,
      isAi: false,
    });
    const newJust: WarJustification = {
      id: `just_${player.id}_${target.id}_${Date.now()}`,
      attackerId: player.id,
      targetNationId: target.id,
      startedTick: s.tick,
      durationDays,
      readyTick: s.tick + durationDays,
      calledAllyIds: [...calledAllyIds],
      status: 'PREPARING',
    };
    sound.playTreaty();
    set({
      pendingWarDeclarationTargetId: null,
      warJustifications: [...s.warJustifications, newJust],
      toastMessage: `${cleanNationName(target.name)} için savaş sebebi aranıyor (~${durationDays} gün / ${Math.max(1, Math.round(durationDays / 30))} ay).`,
    });
  },

  cancelWarJustification: (justificationId) =>
    set((s) => {
      const target = s.warJustifications.find((j) => j.id === justificationId);
      if (!target) return {};
      const targetName = cleanNationName(
        s.nations[target.targetNationId]?.name || 'Ülke'
      );
      sound.playClick();
      return {
        warJustifications: s.warJustifications.filter(
          (j) => j.id !== justificationId
        ),
        activeCasusBelliJustificationId:
          s.activeCasusBelliJustificationId === justificationId
            ? null
            : s.activeCasusBelliJustificationId,
        toastMessage: `${targetName} üzerindeki savaş sebebi hazırlığı iptal edildi.`,
      };
    }),

  openCasusBelliChoice: (justificationId) =>
    set({ activeCasusBelliJustificationId: justificationId }),

  executeJustifiedWarDeclaration: (justificationId, optionId) => {
    const s = get();
    const just = s.warJustifications.find((j) => j.id === justificationId);
    if (!just || just.status !== 'READY' || !just.options) {
      set({ activeCasusBelliJustificationId: null });
      return;
    }
    const chosenOption =
      just.options.find((opt) => opt.id === optionId) || just.options[0];
    const totalPlayerGarrison = Object.values(s.territories)
      .filter((t) => t.ownerId === s.playerNationId)
      .reduce((sum, t) => sum + t.garrison, 0);

    const patch = executeDiplomaticActionDomain({
      targetNationId: just.targetNationId,
      action: 'DECLARE_WAR',
      playerNationId: s.playerNationId,
      totalPlayerGarrison,
      tick: s.tick,
      gameMode: s.gameMode,
      nations: s.nations,
      territories: s.territories,
      relations: s.relations,
      wars: s.wars,
      movements: s.movements,
      newsEvents: s.newsEvents,
      calledAllyIds: just.calledAllyIds,
      casusBelli: chosenOption,
      campaignDifficulty: s.campaignDifficulty,
      aiAggressiveness: s.settings.aiAggressiveness,
    });
    playDomainSoundCue(patch.soundCue);

    const warStarted = Boolean(patch.wars && patch.wars.length > s.wars.length);
    const remainingOffersAfterWar = warStarted
      ? s.incomingDiplomaticOffers.filter((o) => o.fromNationId !== just.targetNationId)
      : s.incomingDiplomaticOffers;
    set({
      ...(warStarted
        ? {
            warJustifications: s.warJustifications.filter(
              (j) => j.id !== justificationId
            ),
            activeCasusBelliJustificationId: null,
            incomingDiplomaticOffers: remainingOffersAfterWar,
            incomingDiplomaticOffer: remainingOffersAfterWar[0] ?? null,
          }
        : {}),
      ...(patch.nations ? { nations: patch.nations } : {}),
      ...(patch.territories ? { territories: patch.territories } : {}),
      ...(patch.relations ? { relations: patch.relations } : {}),
      ...(patch.wars ? { wars: patch.wars } : {}),
      ...(patch.movements ? { movements: patch.movements } : {}),
      ...(patch.newsEvents ? { newsEvents: patch.newsEvents } : {}),
      ...(patch.warAnnouncement
        ? { activeWarAnnouncement: patch.warAnnouncement }
        : {}),
      ...(patch.toast ? { toastMessage: patch.toast } : {}),
    });
  },

  diplomaticAction: (targetNationId, action) => {
    if (action === 'DECLARE_WAR') {
      sound.playClick();
      set({ pendingWarDeclarationTargetId: targetNationId });
      return;
    }
    if (
      tryDispatchOnlineAction({
        type: 'DIPLOMATIC_ACTION',
        targetNationId,
        action,
      })
    ) {
      sound.playClick();
      return;
    }
    const s = get();
    const isEnvoyMission = action === 'IMPROVE' || action === 'DAMAGE';
    if (
      isEnvoyMission &&
      s.diplomaticEnvoys.length >= 3 &&
      !s.diplomaticEnvoys.some((e) => e.targetNationId === targetNationId)
    ) {
      sound.playClick();
      set({
        toastMessage:
          'Aynı anda en fazla 3 diplomatik elçilik görevi yürütebilirsiniz. Önce bir elçiliği kapatın.',
      });
      return;
    }

    const totalPlayerGarrison = Object.values(s.territories)
      .filter((t) => t.ownerId === s.playerNationId)
      .reduce((sum, t) => sum + t.garrison, 0);

    const patch = executeDiplomaticActionDomain({
      targetNationId,
      action,
      playerNationId: s.playerNationId,
      totalPlayerGarrison,
      tick: s.tick,
      gameMode: s.gameMode,
      nations: s.nations,
      territories: s.territories,
      relations: s.relations,
      wars: s.wars,
      movements: s.movements,
      newsEvents: s.newsEvents,
      campaignDifficulty: s.campaignDifficulty,
      aiAggressiveness: s.settings.aiAggressiveness,
    });
    playDomainSoundCue(patch.soundCue);

    let nextEnvoys = s.diplomaticEnvoys;
    if (patch.startEnvoy) {
      const envoy: DiplomaticEnvoy = {
        ...patch.startEnvoy,
        id: `envoy_${patch.startEnvoy.targetNationId}_${Date.now()}`,
        startedTick: s.tick,
      };
      nextEnvoys = [
        ...s.diplomaticEnvoys.filter(
          (e) => e.targetNationId !== patch.startEnvoy!.targetNationId
        ),
        envoy,
      ];
    }

    const finalNationsForEnvoy = patch.nations || s.nations;
    const cleanedEnvoys = nextEnvoys.filter(
      (e) => !finalNationsForEnvoy[e.targetNationId]?.isEliminated
    );

    const pending = s.pendingWarMove;
    const isAccessAction =
      action === 'MILITARY_ACCESS' ||
      action === 'OFFER_MILITARY_ACCESS' ||
      action === 'ULTIMATUM_MILITARY_ACCESS';
    const nextRels = patch.relations || s.relations;
    const rKeySorted =
      s.playerNationId < targetNationId
        ? `${s.playerNationId}_${targetNationId}`
        : `${targetNationId}_${s.playerNationId}`;
    const grantedAccessNow = Boolean(
      isAccessAction && nextRels[rKeySorted]?.hasMilitaryAccess
    );

    set({
      ...(patch.nations ? { nations: patch.nations } : {}),
      ...(patch.territories ? { territories: patch.territories } : {}),
      ...(patch.relations ? { relations: patch.relations } : {}),
      ...(patch.wars ? { wars: patch.wars } : {}),
      ...(patch.movements ? { movements: patch.movements } : {}),
      ...(patch.newsEvents ? { newsEvents: patch.newsEvents } : {}),
      ...(patch.startEnvoy || cleanedEnvoys.length !== s.diplomaticEnvoys.length
        ? { diplomaticEnvoys: cleanedEnvoys }
        : {}),
      ...(patch.warAnnouncement
        ? { activeWarAnnouncement: patch.warAnnouncement }
        : {}),
      ...(patch.toast ? { toastMessage: patch.toast } : {}),
    });

    // If a pending army march was blocked by this country and Military Access just opened, auto-dispatch the march!
    if (
      grantedAccessNow &&
      pending &&
      (pending.corridorBlockingNationId === targetNationId ||
        pending.targetNationId === targetNationId)
    ) {
      const diplomaticToast = patch.toast || '';
      set({ pendingWarMove: null });
      if (pending.sourceTerritoryIds && pending.sourceTerritoryIds.length > 0) {
        get().executeBatchArmyMove(
          pending.sourceTerritoryIds,
          pending.toId,
          pending.moveRatio ?? 1
        );
      } else if (!pending.sourceSeaArmyId) {
        if (pending.moveRatio !== undefined) {
          set({ moveRatio: pending.moveRatio });
        }
        get().executeArmyMove(pending.fromId, pending.toId);
      }
      if (diplomaticToast) {
        const afterMoveToast = get().toastMessage;
        set({
          toastMessage: afterMoveToast
            ? `${diplomaticToast} · ${afterMoveToast}`
            : diplomaticToast,
        });
      }
    }
  },

  respondToDiplomaticOffer: (accept, offerId) => {
    const s = get();
    const queue =
      s.incomingDiplomaticOffers.length > 0
        ? s.incomingDiplomaticOffers
        : s.incomingDiplomaticOffer
        ? [s.incomingDiplomaticOffer]
        : [];
    const targetOffer = offerId
      ? queue.find((o) => o.id === offerId)
      : queue[0] ?? s.incomingDiplomaticOffer;
    if (!targetOffer) return;

    const patch = respondToDiplomaticOfferDomain({
      offer: targetOffer,
      accept,
      playerNationId: s.playerNationId,
      tick: s.tick,
      gameMode: s.gameMode,
      nations: s.nations,
      territories: s.territories,
      relations: s.relations,
      wars: s.wars,
      newsEvents: s.newsEvents,
    });
    playDomainSoundCue(patch.soundCue);
    const remaining = queue.filter((o) => o.id !== targetOffer.id);
    set({
      incomingDiplomaticOffers: remaining,
      incomingDiplomaticOffer: remaining[0] ?? null,
      ...(patch.nations ? { nations: patch.nations } : {}),
      ...(patch.territories ? { territories: patch.territories } : {}),
      ...(patch.relations ? { relations: patch.relations } : {}),
      ...(patch.wars ? { wars: patch.wars } : {}),
      ...(patch.newsEvents ? { newsEvents: patch.newsEvents } : {}),
      ...(patch.toast ? { toastMessage: patch.toast } : {}),
    });
  },

  offerLandPurchase: (territoryId) => {
    if (tryDispatchOnlineAction({ type: 'OFFER_LAND_PURCHASE', territoryId })) {
      return;
    }
    const s = get();
    const patch = evaluateLandPurchaseDomain({
      territoryId,
      playerNationId: s.playerNationId,
      tick: s.tick,
      gameMode: s.gameMode,
      nations: s.nations,
      territories: s.territories,
      relations: s.relations,
      wars: s.wars,
      newsEvents: s.newsEvents,
    });
    playDomainSoundCue(patch.soundCue);
    const nextTerritories = patch.territories || s.territories;
    const outcome = evaluateCampaignOutcome(
      nextTerritories,
      s.playerNationId,
      s.dismissedVictoryBanner
    );
    set({
      ...(patch.nations ? { nations: patch.nations } : {}),
      ...(patch.territories ? { territories: patch.territories } : {}),
      ...(patch.relations ? { relations: patch.relations } : {}),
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

  sendMilitaryAid: ({
    targetNationId,
    sourceTerritoryId,
    armyStackId = null,
    troopsToSend,
  }) => {
    const s = get();
    const res = sendMilitaryAidDomain({
      senderNationId: s.playerNationId,
      targetNationId,
      sourceTerritoryId,
      armyStackId,
      troopsToSend,
      nations: s.nations,
      territories: s.territories,
      relations: s.relations,
      wars: s.wars,
      battles: s.battles,
      newsEvents: s.newsEvents,
      tick: s.tick,
      gameMode: s.gameMode,
    });
    if (!res.ok) {
      sound.playClick();
      set({ toastMessage: res.toastMessage });
      return;
    }
    sound.playTreaty();
    set({
      ...(res.nations ? { nations: res.nations } : {}),
      ...(res.territories ? { territories: res.territories } : {}),
      ...(res.relations ? { relations: res.relations } : {}),
      ...(res.newsEvents ? { newsEvents: res.newsEvents } : {}),
      selectedArmyStackId: null,
      toastMessage: res.toastMessage,
    });
  },

  issueProvinceUltimatum: (territoryId) => {
    if (tryDispatchOnlineAction({ type: 'ISSUE_ULTIMATUM', territoryId })) {
      return;
    }
    const s = get();
    const patch = issueProvinceUltimatumDomain({
      territoryId,
      playerNationId: s.playerNationId,
      tick: s.tick,
      gameMode: s.gameMode,
      nations: s.nations,
      territories: s.territories,
      relations: s.relations,
      wars: s.wars,
      newsEvents: s.newsEvents,
    });
    playDomainSoundCue(patch.soundCue);
    const nextTerritories = patch.territories || s.territories;
    const outcome = evaluateCampaignOutcome(
      nextTerritories,
      s.playerNationId,
      s.dismissedVictoryBanner
    );
    set({
      ...(patch.nations ? { nations: patch.nations } : {}),
      ...(patch.territories ? { territories: patch.territories } : {}),
      ...(patch.relations ? { relations: patch.relations } : {}),
      ...(patch.wars ? { wars: patch.wars } : {}),
      ...(patch.newsEvents ? { newsEvents: patch.newsEvents } : {}),
      ...(patch.warAnnouncement
        ? { activeWarAnnouncement: patch.warAnnouncement }
        : {}),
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

  setPlayerNationColor: (color) => {
    if (color !== null && !/^#[0-9a-f]{6}$/i.test(color)) return;
    if (tryDispatchOnlineAction({ type: 'SET_PLAYER_COLOR', color })) return;
    set((s) => {
      const nation = s.nations[s.playerNationId];
      if (!nation) return {};
      return { nations: { ...s.nations, [nation.id]: withPlayerNationColor(nation, color) } };
    });
  },

  peaceDeal: (warId, dealType) => {
    if (tryDispatchOnlineAction({ type: 'PEACE_DEAL', warId, dealType })) {
      set({ activeWarModalId: null });
      return;
    }
    const s = get();
    const patch = resolvePeaceDealDomain({
      warId,
      dealType,
      playerNationId: s.playerNationId,
      tick: s.tick,
      gameMode: s.gameMode,
      nations: s.nations,
      territories: s.territories,
      relations: s.relations,
      wars: s.wars,
      movements: s.movements,
      battles: s.battles,
      newsEvents: s.newsEvents,
      campaignDifficulty: s.campaignDifficulty,
      aiAggressiveness: s.settings.aiAggressiveness,
      allowEnemyAllianceLand: s.settings.allowEnemyAllianceLand ?? true,
    });
    playDomainSoundCue(patch.soundCue);

    const nextTerritories = patch.territories || s.territories;
    const outcome = evaluateCampaignOutcome(
      nextTerritories,
      s.playerNationId,
      s.dismissedVictoryBanner
    );

    const finalNations = patch.nations || s.nations;
    const filteredEnvoys = s.diplomaticEnvoys.filter(
      (e) => !finalNations[e.targetNationId]?.isEliminated
    );

    set({
      ...(patch.nations && patch.territories ? { navalFleets: captureAnnexedPortFleets({ beforeNations: s.nations, afterNations: patch.nations, beforeTerritories: s.territories, afterTerritories: patch.territories, fleets: s.navalFleets, battles: s.navalBattles }) } : {}),
      ...(patch.nations ? { nations: patch.nations } : {}),
      ...(patch.territories ? { territories: patch.territories } : {}),
      ...(patch.relations ? { relations: patch.relations } : {}),
      ...(patch.wars ? { wars: patch.wars } : {}),
      ...(patch.movements ? { movements: patch.movements } : {}),
      ...(patch.battles ? { battles: patch.battles } : {}),
      ...(patch.newsEvents ? { newsEvents: patch.newsEvents } : {}),
      ...(filteredEnvoys.length !== s.diplomaticEnvoys.length
        ? { diplomaticEnvoys: filteredEnvoys }
        : {}),
      ...(patch.warAnnouncement
        ? { activeWarAnnouncement: patch.warAnnouncement }
        : {}),
      ...(patch.postPeaceAssimilationPrompt
        ? { postPeaceAssimilationPrompt: patch.postPeaceAssimilationPrompt }
        : {}),
      ...(patch.toast ? { toastMessage: patch.toast } : {}),
      ...(patch.wars ? { activeWarModalId: null } : {}),
      timelapse: recordTimelapseProgress(s.timelapse, {
        nextTick: s.tick,
        gameMode: s.gameMode,
        playerNationId: s.playerNationId,
        nations: patch.nations || s.nations,
        territories: nextTerritories,
        newsEvents: patch.newsEvents || s.newsEvents,
      }),
      ...(outcome
        ? {
            campaignOutcome: outcome,
            screenState: 'VICTORY_SUMMARY' as GameScreenState,
            speed: 0 as SpeedLevel,
          }
        : {}),
    });
  },

  callAllyToWar: (warId, allyNationId) => {
    if (
      tryDispatchOnlineAction({
        type: 'CALL_ALLY_TO_WAR',
        warId,
        allyId: allyNationId,
      })
    ) {
      return;
    }
    const s = get();
    const patch = callAllyToWarDomain({
      warId,
      allyNationId,
      playerNationId: s.playerNationId,
      tick: s.tick,
      gameMode: s.gameMode,
      nations: s.nations,
      relations: s.relations,
      wars: s.wars,
      newsEvents: s.newsEvents,
    });
    playDomainSoundCue(patch.soundCue);
    set({
      ...(patch.wars ? { wars: patch.wars } : {}),
      ...(patch.relations ? { relations: patch.relations } : {}),
      ...(patch.newsEvents ? { newsEvents: patch.newsEvents } : {}),
      ...(patch.toast ? { toastMessage: patch.toast } : {}),
    });
  },

  resolvePeaceConference: (request) => {
    if (tryDispatchOnlineAction({ type: 'PEACE_CONFERENCE', request })) {
      set({ activeWarModalId: null });
      return;
    }
    const s = get();
    const patch = resolvePeaceConferenceDomain({
      request,
      playerNationId: s.playerNationId,
      tick: s.tick,
      gameMode: s.gameMode,
      nations: s.nations,
      territories: s.territories,
      relations: s.relations,
      wars: s.wars,
      movements: s.movements,
      battles: s.battles,
      newsEvents: s.newsEvents,
      campaignDifficulty: s.campaignDifficulty,
      aiAggressiveness: s.settings.aiAggressiveness,
      allowEnemyAllianceLand: s.settings.allowEnemyAllianceLand ?? true,
    });
    playDomainSoundCue(patch.soundCue);
    const playerWasAttacked = patch.warAnnouncement?.isPlayerDefender === true;
    if (playerWasAttacked) {
      sound.playTickCues(['WAR_DRUM'], s.speed);
    }

    const nextTerritories = patch.territories || s.territories;
    const outcome = evaluateCampaignOutcome(
      nextTerritories,
      s.playerNationId,
      s.dismissedVictoryBanner
    );

    const finalNations = patch.nations || s.nations;
    const filteredEnvoys = s.diplomaticEnvoys.filter(
      (e) => !finalNations[e.targetNationId]?.isEliminated
    );
    const resolvedWar = s.wars.find((w) => w.id === request.warId);
    const summary = resolvedWar && patch.wars
      ? buildPeaceConquestSummary({
          request, war: resolvedWar, playerNationId: s.playerNationId, tick: s.tick, gameMode: s.gameMode,
          beforeNations: s.nations, afterNations: finalNations, beforeTerritories: s.territories,
          afterTerritories: nextTerritories, afterRelations: patch.relations || s.relations,
        })
      : null;

    set({
      ...(patch.nations && patch.territories ? { navalFleets: captureAnnexedPortFleets({ beforeNations: s.nations, afterNations: patch.nations, beforeTerritories: s.territories, afterTerritories: patch.territories, fleets: s.navalFleets, battles: s.navalBattles }) } : {}),
      ...(patch.nations ? { nations: patch.nations } : {}),
      ...(patch.territories ? { territories: patch.territories } : {}),
      ...(patch.relations ? { relations: patch.relations } : {}),
      ...(patch.wars ? { wars: patch.wars, activeWarModalId: null } : {}),
      ...(patch.movements ? { movements: patch.movements } : {}),
      ...(patch.battles ? { battles: patch.battles } : {}),
      ...(patch.newsEvents ? { newsEvents: patch.newsEvents } : {}),
      ...(filteredEnvoys.length !== s.diplomaticEnvoys.length ? { diplomaticEnvoys: filteredEnvoys } : {}),
      ...(patch.warAnnouncement ? { activeWarAnnouncement: patch.warAnnouncement } : {}),
      ...(playerWasAttacked ? { speed: 0 as SpeedLevel } : {}),
      ...(summary ? { peaceConquestSummary: summary } : {}),
      ...(patch.postPeaceAssimilationPrompt ? { postPeaceAssimilationPrompt: patch.postPeaceAssimilationPrompt } : {}),
      ...(patch.toast ? { toastMessage: patch.toast } : {}),
      timelapse: recordTimelapseProgress(s.timelapse, {
        nextTick: s.tick,
        gameMode: s.gameMode,
        playerNationId: s.playerNationId,
        nations: patch.nations || s.nations,
        territories: nextTerritories,
        newsEvents: patch.newsEvents || s.newsEvents,
      }),
      ...(outcome
        ? {
            campaignOutcome: outcome,
            screenState: 'VICTORY_SUMMARY' as GameScreenState,
            speed: 0 as SpeedLevel,
          }
        : {}),
    });
  },

  acceptEnemyPeaceDictate: () => {
    const s = get();
    if (!s.pendingEnemyPeaceDictate) return;
    sound.playTreaty();
    const res = applyEnemyPeaceDictateDomain({
      offer: s.pendingEnemyPeaceDictate,
      playerNationId: s.playerNationId,
      tick: s.tick,
      gameMode: s.gameMode,
      nations: s.nations,
      territories: s.territories,
      relations: s.relations,
      wars: s.wars,
      movements: s.movements,
      battles: s.battles,
      newsEvents: s.newsEvents,
    });

    const outcome = res.playerEliminated
      ? 'DEFEAT'
      : evaluateCampaignOutcome(
          res.territories,
          s.playerNationId,
          s.dismissedVictoryBanner,
          { activeWars: res.wars, hasPendingEnemyPeaceDictate: false }
        );

    set({
      pendingEnemyPeaceDictate: null,
      activeWarModalId: null,
      navalFleets: captureAnnexedPortFleets({ beforeNations: s.nations, afterNations: res.nations, beforeTerritories: s.territories, afterTerritories: res.territories, fleets: s.navalFleets, battles: s.navalBattles }),
      nations: res.nations,
      territories: res.territories,
      relations: res.relations,
      wars: res.wars,
      movements: res.movements,
      battles: res.battles,
      newsEvents: res.newsEvents,
      toastMessage: res.toast,
      timelapse: recordTimelapseProgress(s.timelapse, {
        nextTick: s.tick,
        gameMode: s.gameMode,
        playerNationId: s.playerNationId,
        nations: res.nations,
        territories: res.territories,
        newsEvents: res.newsEvents,
      }),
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
