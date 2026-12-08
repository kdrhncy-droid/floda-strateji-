import { create } from 'zustand';
import {
  applyAiStrategicDecisionDomain,
  buildAiNegotiationPayload,
  detectMentionedThirdPartyNation,
  detectThirdPartyWarIntervention,
  generateAiBackchannelTalks,
} from '../engine/diplomacy/aiStrategicBrainEngine';
import type {
  AdminLabTokenStats,
  AiLeaderChatMessage,
  AiNationalDecreeResponsePayload,
  AiNegotiationResponsePayload,
  AiTokenUsageSnapshot,
  NationalDecreeHistoryRecord,
  PendingDiplomaticLetterDispatch,
  ResourceDiscountContract,
  SanctionLeakAlert,
  SocialFactionApprovalState,
  ThirdPartyInterventionNotice,
  WarPromiseCommitment,
} from '../types/aiDiplomacy';
import { cleanNationName } from '../utils/formatters';
import {
  accumulateTokenUsageHelper,
  applyNationalDecreeOutcomeHelper,
  buildNationalDecreeRequestHelper,
  enforceWarPromiseBreachHelper,
  postAuthenticatedAiJson,
  revokeAdminLabSessionOnServer,
} from './aiDiplomacyStoreHelpers';
import { playEmpireSoundCue } from './playDomainSoundCue';
import { useGameStore } from './useGameStore';

interface AiDiplomacyStoreState {
  chatsByNationId: Record<string, AiLeaderChatMessage[]>;
  isLoadingByNationId: Record<string, boolean>;
  errorByNationId: Record<string, string | null>;
  activeInterventionNotice: ThirdPartyInterventionNotice | null;
  activeSanctionLeakAlert: SanctionLeakAlert | null;
  activeWarPromises: WarPromiseCommitment[];
  checkedWarIds: Record<string, boolean>;
  discussedWarTargets: Record<string, boolean>;
  pendingLetters: PendingDiplomaticLetterDispatch[];
  customPlayerRulerName: string;
  resourceDiscountContracts: ResourceDiscountContract[];
  socialApprovals: SocialFactionApprovalState;
  decreeHistory: NationalDecreeHistoryRecord[];
  isEvaluatingDecree: boolean;
  decreeError: string | null;
  // Session token stays strictly in JS memory
  adminLabToken: string | null;
  adminLabUnlocked: boolean;
  tokenStats: AdminLabTokenStats;

  setAdminLabSession: (token: string) => void;
  lockAdminLab: () => Promise<void>;
  recordTokenUsage: (usage?: AiTokenUsageSnapshot | null) => void;
  setCustomPlayerRulerName: (name: string) => void;

  sendLeaderMessage: (params: {
    speakerNationId: string;
    playerMessage: string;
    explicitTargetNationId?: string | null;
    isInterventionReply?: boolean;
    channelLabel?: 'PHONE_CALL' | 'ENVOY_LETTER';
  }) => Promise<AiNegotiationResponsePayload | null>;

  dispatchDiplomaticLetter: (params: {
    speakerNationId: string;
    playerMessage: string;
    explicitTargetNationId?: string | null;
  }) => void;

  processArrivedDiplomaticLetters: (currentTick: number) => void;

  submitNationalDecree: (
    decreeText: string
  ) => Promise<AiNationalDecreeResponsePayload | null>;

  checkNewPlayerWarsForIntervention: () => void;
  enforceWarPromisesOnAnnexation: (
    defenderNationId: string,
    annexedProvinceCount: number
  ) => void;
  dismissInterventionNotice: () => void;
  dismissSanctionLeakAlert: () => void;
  clearChatError: (nationId: string) => void;
}

export const useAiDiplomacyStore = create<AiDiplomacyStoreState>((set, get) => ({
  chatsByNationId: {},
  isLoadingByNationId: {},
  errorByNationId: {},
  activeInterventionNotice: null,
  activeSanctionLeakAlert: null,
  activeWarPromises: [],
  checkedWarIds: {},
  discussedWarTargets: {},
  pendingLetters: [],
  customPlayerRulerName: '',
  resourceDiscountContracts: [],
  socialApprovals: {
    publicWorkers: 64,
    militaryGenerals: 70,
    merchantsIndustrialists: 62,
    parliamentElites: 66,
  },
  decreeHistory: [],
  isEvaluatingDecree: false,
  decreeError: null,
  adminLabToken: null,
  adminLabUnlocked: false,
  tokenStats: { calls: 0, promptTokens: 0, outputTokens: 0, totalTokens: 0, lastModel: null, lastCallTokens: 0 },

  setAdminLabSession: (token: string) => set({ adminLabToken: token, adminLabUnlocked: true }),
  lockAdminLab: async () => {
    const token = get().adminLabToken;
    set({ adminLabToken: null, adminLabUnlocked: false, activeInterventionNotice: null, activeSanctionLeakAlert: null });
    await revokeAdminLabSessionOnServer(token);
  },
  recordTokenUsage: (usage?: AiTokenUsageSnapshot | null) => {
    if (!usage) return;
    set((s) => ({ tokenStats: accumulateTokenUsageHelper(s.tokenStats, usage) }));
  },

  setCustomPlayerRulerName: (name: string) => {
    const trimmed = name.trim();
    set({ customPlayerRulerName: trimmed });
    const gs = useGameStore.getState();
    const player = gs.nations[gs.playerNationId];
    if (player && player.ruler && trimmed) {
      useGameStore.setState({
        nations: {
          ...gs.nations,
          [player.id]: {
            ...player,
            ruler: {
              ...player.ruler,
              name: trimmed,
            },
          },
        },
      });
    }
  },

  clearChatError: (nationId) =>
    set((s) => ({ errorByNationId: { ...s.errorByNationId, [nationId]: null } })),
  dismissInterventionNotice: () => set({ activeInterventionNotice: null }),
  dismissSanctionLeakAlert: () => set({ activeSanctionLeakAlert: null }),

  dispatchDiplomaticLetter: ({
    speakerNationId,
    playerMessage,
    explicitTargetNationId = null,
  }) => {
    if (!get().adminLabUnlocked || !get().adminLabToken) return;
    const trimmed = playerMessage.trim();
    if (!trimmed) return;
    const gs = useGameStore.getState();
    const speaker = gs.nations[speakerNationId];
    if (!speaker) return;

    const cleanSpeaker = cleanNationName(speaker.name);
    const travelDays = 3;
    const arrivalTick = gs.tick + travelDays;

    // Also pre-register any mentioned 3rd party country so if war starts right after informing them, we know it was discussed
    const mentioned = detectMentionedThirdPartyNation({
      playerMessage: trimmed,
      explicitTargetNationId,
      playerNationId: gs.playerNationId,
      speakerNationId,
      nations: gs.nations,
    });

    const letterEntry: PendingDiplomaticLetterDispatch = {
      id: `letter_${speakerNationId}_${Date.now()}`,
      speakerNationId,
      speakerNationName: cleanSpeaker,
      playerMessage: trimmed,
      sentTick: gs.tick,
      arrivalTick,
      explicitTargetNationId: mentioned?.id || explicitTargetNationId,
    };

    const existingChat = get().chatsByNationId[speakerNationId] || [];
    const dispatchMsg: AiLeaderChatMessage = {
      id: `msg_letter_sent_${Date.now()}`,
      sender: 'PLAYER',
      text: `[Mühürlü Diplomatik Mektup · Varış: ${travelDays} Gün] ${trimmed}`,
      tick: gs.tick,
    };

    playEmpireSoundCue('click');
    useGameStore.setState({
      toastMessage: `${cleanSpeaker} başkentine diplomatik elçi ve mektup yola çıktı (${travelDays} gün içinde yanıt ulaşacak).`,
    });

    set((s) => ({
      pendingLetters: [...s.pendingLetters, letterEntry],
      chatsByNationId: {
        ...s.chatsByNationId,
        [speakerNationId]: [...existingChat, dispatchMsg],
      },
      ...(mentioned
        ? {
            discussedWarTargets: {
              ...s.discussedWarTargets,
              [`${speakerNationId}_${mentioned.id}`]: true,
              [`ANY_${mentioned.id}`]: true,
            },
          }
        : {}),
    }));
  },

  processArrivedDiplomaticLetters: (currentTick: number) => {
    if (!get().adminLabUnlocked || !get().adminLabToken) return;
    const { pendingLetters, isLoadingByNationId } = get();
    if (pendingLetters.length === 0) return;

    const arrived = pendingLetters.find(
      (l) => currentTick >= l.arrivalTick && !isLoadingByNationId[l.speakerNationId]
    );
    if (!arrived) return;

    set((s) => ({
      pendingLetters: s.pendingLetters.filter((l) => l.id !== arrived.id),
    }));

    void get().sendLeaderMessage({
      speakerNationId: arrived.speakerNationId,
      playerMessage: arrived.playerMessage,
      explicitTargetNationId: arrived.explicitTargetNationId,
      channelLabel: 'ENVOY_LETTER',
    });
  },

  checkNewPlayerWarsForIntervention: () => {
    if (!get().adminLabUnlocked || !get().adminLabToken) return;
    const gs = useGameStore.getState();
    const {
      checkedWarIds,
      activeInterventionNotice,
      discussedWarTargets,
      activeWarPromises,
    } = get();
    if (activeInterventionNotice) return;

    for (const war of gs.wars) {
      if (checkedWarIds[war.id]) continue;
      if (war.attackerId !== gs.playerNationId) continue;

      const nextChecked = { ...checkedWarIds, [war.id]: true };

      // Check if player already discussed or obtained approval for this target country!
      const alreadyHasPromise = activeWarPromises.some(
        (p) => p.defenderNationId === war.defenderId
      );
      if (alreadyHasPromise || discussedWarTargets[`ANY_${war.defenderId}`]) {
        set({ checkedWarIds: nextChecked });
        continue;
      }

      const notice = detectThirdPartyWarIntervention({
        playerNationId: gs.playerNationId,
        defenderNationId: war.defenderId,
        warId: war.id,
        tick: gs.tick,
        nations: gs.nations,
        territories: gs.territories,
        relations: gs.relations,
        wars: gs.wars,
      });

      if (
        notice &&
        !discussedWarTargets[`${notice.interveningNationId}_${war.defenderId}`]
      ) {
        const existingMsgs =
          get().chatsByNationId[notice.interveningNationId] || [];
        const initialChatMsg: AiLeaderChatMessage = {
          id: `msg_init_${notice.id}`,
          sender: 'LEADER',
          text: notice.initialMessage,
          logicalReasoning: `Bölgesel Çıkar & Müdahale Gerekçesi: ${notice.geopoliticalReason}`,
          tick: gs.tick,
        };

        useGameStore.getState().setSpeed(0);
        playEmpireSoundCue('warHorn');
        set({
          checkedWarIds: nextChecked,
          activeInterventionNotice: notice,
          chatsByNationId: {
            ...get().chatsByNationId,
            [notice.interveningNationId]: [...existingMsgs, initialChatMsg],
          },
        });
        return;
      } else {
        set({ checkedWarIds: nextChecked });
      }
    }
  },

  enforceWarPromisesOnAnnexation: (defenderNationId, annexedProvinceCount) => {
    if (!get().adminLabUnlocked || !get().adminLabToken) return;
    const { activeWarPromises } = get();
    const matchingPromise = activeWarPromises.find(
      (p) => p.defenderNationId === defenderNationId
    );
    if (!matchingPromise) return;

    set({
      activeWarPromises: activeWarPromises.filter(
        (p) => p.id !== matchingPromise.id
      ),
    });

    if (annexedProvinceCount <= matchingPromise.maxProvincesAllowed) return;
    enforceWarPromiseBreachHelper(matchingPromise, annexedProvinceCount);
  },

  sendLeaderMessage: async ({
    speakerNationId,
    playerMessage,
    explicitTargetNationId = null,
    isInterventionReply = false,
    channelLabel = 'PHONE_CALL',
  }) => {
    const authToken = get().adminLabToken;
    if (!get().adminLabUnlocked || !authToken) return null;
    const trimmed = playerMessage.trim();
    if (!trimmed) return null;

    const gs = useGameStore.getState();
    const existingChat = get().chatsByNationId[speakerNationId] || [];
    const activeNotice = get().activeInterventionNotice;
    const relevantNotice =
      isInterventionReply &&
      activeNotice &&
      activeNotice.interveningNationId === speakerNationId
        ? activeNotice
        : null;

    // If this came from an arrived ENVOY_LETTER, the player's sent message was already added when dispatched
    const nextChatWithPlayer =
      channelLabel === 'ENVOY_LETTER'
        ? existingChat
        : [
            ...existingChat,
            {
              id: `msg_p_${Date.now()}`,
              sender: 'PLAYER' as const,
              text: trimmed,
              tick: gs.tick,
            },
          ];

    set((s) => ({
      chatsByNationId: {
        ...s.chatsByNationId,
        [speakerNationId]: nextChatWithPlayer,
      },
      isLoadingByNationId: {
        ...s.isLoadingByNationId,
        [speakerNationId]: true,
      },
      errorByNationId: {
        ...s.errorByNationId,
        [speakerNationId]: null,
      },
    }));

    const backchannelTalks = generateAiBackchannelTalks({
      tick: gs.tick,
      gameMode: gs.gameMode,
      playerNationId: gs.playerNationId,
      speakerNationId,
      nations: gs.nations,
      territories: gs.territories,
      relations: gs.relations,
      wars: gs.wars,
    });

    const recentHistory = existingChat
      .filter((m): m is AiLeaderChatMessage & { sender: 'PLAYER' | 'LEADER' } =>
        m.sender === 'PLAYER' || m.sender === 'LEADER'
      )
      .slice(-6)
      .map((m) => ({ sender: m.sender, text: m.text }));

    const requestPayload = buildAiNegotiationPayload({
      playerMessage: trimmed,
      interactionMode: relevantNotice
        ? 'WAR_INTERVENTION_REPLY'
        : 'DIRECT_DIPLOMACY',
      playerNationId: gs.playerNationId,
      speakerNationId,
      explicitTargetNationId,
      interventionNotice: relevantNotice,
      recentChatHistory: recentHistory,
      recentBackchannelTalks: backchannelTalks,
      tick: gs.tick,
      gameMode: gs.gameMode,
      nations: gs.nations,
      territories: gs.territories,
      relations: gs.relations,
      wars: gs.wars,
    });

    if (!requestPayload) {
      set((s) => ({
        isLoadingByNationId: { ...s.isLoadingByNationId, [speakerNationId]: false },
      }));
      return null;
    }

    const customName = get().customPlayerRulerName;
    if (customName) {
      requestPayload.playerNation.rulerName = customName;
    }

    try {
      const { status, ok, data } = await postAuthenticatedAiJson<{
        ok?: boolean;
        message?: string;
        decision?: AiNegotiationResponsePayload;
        tokenUsage?: AiTokenUsageSnapshot;
      }>('/api/diplomacy/ai-decide', authToken, requestPayload);

      if (status === 403) {
        set((s) => ({
          adminLabToken: null,
          adminLabUnlocked: false,
          isLoadingByNationId: { ...s.isLoadingByNationId, [speakerNationId]: false },
          errorByNationId: { ...s.errorByNationId, [speakerNationId]: data.message || 'Yönetici AI test oturumu sona erdi.' },
        }));
        return null;
      }
      if (!ok || !data.ok || !data.decision) {
        set((s) => ({
          isLoadingByNationId: { ...s.isLoadingByNationId, [speakerNationId]: false },
          errorByNationId: { ...s.errorByNationId, [speakerNationId]: data.message || 'Diplomatik hat meşgul.' },
        }));
        return null;
      }
      get().recordTokenUsage(data.tokenUsage);

      const decision = data.decision;
      const latestGs = useGameStore.getState();
      const applied = applyAiStrategicDecisionDomain({
        decision,
        playerNationId: latestGs.playerNationId,
        speakerNationId,
        interventionNotice: relevantNotice,
        tick: latestGs.tick,
        gameMode: latestGs.gameMode,
        nations: latestGs.nations,
        territories: latestGs.territories,
        relations: latestGs.relations,
        wars: latestGs.wars,
        newsEvents: latestGs.newsEvents,
      });

      playEmpireSoundCue(applied.soundCue);

      useGameStore.setState({
        nations: applied.nations,
        territories: applied.territories,
        relations: applied.relations,
        wars: applied.wars,
        newsEvents: applied.newsEvents,
        toastMessage: applied.toastMessage,
      });

      const discussedThirdPartyId =
        decision.targetNationId ||
        requestPayload.mentionedThirdParty?.id ||
        explicitTargetNationId ||
        null;

      const leaderReplyMsg: AiLeaderChatMessage = {
        id: `msg_l_${Date.now()}`,
        sender: 'LEADER',
        text: decision.leaderReply,
        logicalReasoning: decision.logicalReasoning,
        decisionAction: decision.decisionAction,
        appliedEffects: applied.appliedEffects,
        ...(applied.sanctionLeakAlert
          ? { leakedAlert: applied.sanctionLeakAlert }
          : {}),
        tick: latestGs.tick,
      };

      set((s) => {
        const curList = s.chatsByNationId[speakerNationId] || [];
        const nextContracts = applied.resourceDiscountContract
          ? [
              ...s.resourceDiscountContracts.filter(
                (c) =>
                  !(
                    c.buyerNationId ===
                      applied.resourceDiscountContract!.buyerNationId &&
                    c.resource === applied.resourceDiscountContract!.resource
                  )
              ),
              applied.resourceDiscountContract,
            ]
          : s.resourceDiscountContracts;

        const nextDiscussed = { ...s.discussedWarTargets };
        if (
          discussedThirdPartyId &&
          decision.decisionAction !== 'INTERVENE_ENTER_WAR' &&
          decision.decisionAction !== 'LEAK_PLOT_AND_SANCTION'
        ) {
          nextDiscussed[`${speakerNationId}_${discussedThirdPartyId}`] = true;
          nextDiscussed[`ANY_${discussedThirdPartyId}`] = true;
        }

        return {
          chatsByNationId: {
            ...s.chatsByNationId,
            [speakerNationId]: [...curList, leaderReplyMsg],
          },
          isLoadingByNationId: {
            ...s.isLoadingByNationId,
            [speakerNationId]: false,
          },
          discussedWarTargets: nextDiscussed,
          resourceDiscountContracts: nextContracts,
          ...(applied.sanctionLeakAlert
            ? { activeSanctionLeakAlert: applied.sanctionLeakAlert }
            : {}),
          ...(applied.warPromise
            ? {
                activeWarPromises: [
                  ...s.activeWarPromises.filter(
                    (p) =>
                      p.defenderNationId !==
                      applied.warPromise!.defenderNationId
                  ),
                  applied.warPromise,
                ],
              }
            : {}),
          ...(relevantNotice
            ? {
                activeInterventionNotice: {
                  ...relevantNotice,
                  resolved: true,
                },
              }
            : {}),
        };
      });

      return decision;
    } catch (err: unknown) {
      set((s) => ({
        isLoadingByNationId: { ...s.isLoadingByNationId, [speakerNationId]: false },
        errorByNationId: {
          ...s.errorByNationId,
          [speakerNationId]:
            err instanceof Error ? err.message : 'Bağlantı hatası oluştu.',
        },
      }));
      return null;
    }
  },

  submitNationalDecree: async (decreeText: string) => {
    const authToken = get().adminLabToken;
    if (!get().adminLabUnlocked || !authToken) return null;
    const trimmed = decreeText.trim();
    if (!trimmed) return null;

    const reqPayload = buildNationalDecreeRequestHelper(
      trimmed,
      get().customPlayerRulerName,
      get().socialApprovals
    );
    if (!reqPayload) return null;

    set({ isEvaluatingDecree: true, decreeError: null });

    try {
      const { status, ok, data } = await postAuthenticatedAiJson<{
        ok?: boolean;
        message?: string;
        decree?: AiNationalDecreeResponsePayload;
        tokenUsage?: AiTokenUsageSnapshot;
      }>('/api/diplomacy/ai-decree', authToken, reqPayload);

      if (status === 403) {
        set({ adminLabToken: null, adminLabUnlocked: false, isEvaluatingDecree: false, decreeError: data.message || 'Yönetici AI test oturumu sona erdi.' });
        return null;
      }
      if (!ok || !data.ok || !data.decree) {
        set({ isEvaluatingDecree: false, decreeError: data.message || 'Kararname değerlendirilemedi.' });
        return null;
      }
      get().recordTokenUsage(data.tokenUsage);

      const applied = applyNationalDecreeOutcomeHelper(
        trimmed,
        data.decree,
        get().socialApprovals
      );
      if (!applied) {
        set({ isEvaluatingDecree: false });
        return null;
      }

      set((s) => ({
        isEvaluatingDecree: false,
        socialApprovals: applied.nextSocial,
        decreeHistory: [applied.record, ...s.decreeHistory].slice(0, 15),
      }));

      return data.decree;
    } catch (err: unknown) {
      set({
        isEvaluatingDecree: false,
        decreeError: err instanceof Error ? err.message : 'Bağlantı hatası.',
      });
      return null;
    }
  },
}));
