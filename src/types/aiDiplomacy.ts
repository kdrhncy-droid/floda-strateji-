export type AiStrategicDecisionAction =
  | 'DIPLOMATIC_DISCUSSION'
  | 'SIGN_IMPERIAL_ALLIANCE'
  | 'SIGN_DEFENSIVE_PACT'
  | 'SIGN_TRADE_AND_CONCESSION'
  | 'SIGN_RESOURCE_DISCOUNT_DEAL'
  | 'SELL_PROVINCE_TO_PLAYER'
  | 'BUY_PROVINCE_FROM_PLAYER'
  | 'SEND_ECONOMIC_AID_TO_PLAYER'
  | 'RECEIVE_ECONOMIC_AID_FROM_PLAYER'
  | 'JOIN_JOINT_WAR'
  | 'LEAK_PLOT_AND_SANCTION'
  | 'ACCEPT_LIMITED_WAR_PROMISE'
  | 'INTERVENE_MILITARY_AID'
  | 'INTERVENE_ENTER_WAR'
  | 'IMPOSE_DIRECT_SANCTIONS'
  | 'SHARE_BACKCHANNEL_INTEL'
  | 'REJECT_WITH_REASON';

export interface PendingDiplomaticLetterDispatch {
  id: string;
  speakerNationId: string;
  speakerNationName: string;
  playerMessage: string;
  sentTick: number;
  arrivalTick: number;
  explicitTargetNationId?: string | null;
}

export interface ResourceDiscountContract {
  id: string;
  supplierNationId: string;
  supplierNationName: string;
  buyerNationId: string;
  resource: string;
  resourceLabel: string;
  baseMarketPrice: number;
  agreedUnitPrice: number;
  discountPct: number;
  createdTick: number;
}

export interface AiTradableProvinceInfo {
  id: string;
  name: string;
  resource: string;
  gdp: number;
  population: number;
  estimatedGoldPrice: number;
  isBorderWithCounterparty: boolean;
}

export interface AiBackchannelTalk {
  id: string;
  tick: number;
  dateLabel: string;
  initiatorId: string;
  initiatorName: string;
  receiverId: string;
  receiverName: string;
  subjectNationId?: string;
  subjectNationName?: string;
  topic: string;
  proposalSummary: string;
  outcomeSummary: string;
  agreedAction:
    | 'JOINT_CONTAINMENT'
    | 'SECRET_PACT'
    | 'REJECTED_PLOT'
    | 'TRADE_CORRIDOR'
    | 'SPHERE_DIVISION';
}

export interface WarPromiseCommitment {
  id: string;
  warId: string;
  watcherNationId: string;
  watcherNationName: string;
  defenderNationId: string;
  defenderNationName: string;
  maxProvincesAllowed: number;
  promiseSummary: string;
  createdTick: number;
}

export interface ThirdPartyInterventionNotice {
  id: string;
  warId: string;
  interveningNationId: string;
  interveningNationName: string;
  interveningRulerName: string;
  defenderNationId: string;
  defenderNationName: string;
  initialMessage: string;
  geopoliticalReason: string;
  createdTick: number;
  resolved: boolean;
}

export interface SanctionLeakAlert {
  id: string;
  leakerNationId: string;
  leakerNationName: string;
  sanctioningNationId: string;
  sanctioningNationName: string;
  sanctioningRulerName: string;
  leakerMessage: string;
  sanctionTelegram: string;
  effectsSummary: string[];
  createdTick: number;
}

export interface AiLeaderChatMessage {
  id: string;
  sender: 'PLAYER' | 'LEADER' | 'SYSTEM_OUTCOME';
  text: string;
  logicalReasoning?: string;
  decisionAction?: AiStrategicDecisionAction;
  appliedEffects?: string[];
  leakedAlert?: SanctionLeakAlert;
  tick: number;
}

export interface AiNationSnapshot {
  id: string;
  name: string;
  rulerName: string;
  ideology: string;
  personality: string;
  provinceCount: number;
  totalArmy: number;
  treasury: number;
  aggressiveExpansion: number;
  isNeighborWithPlayer: boolean;
  distanceLabel: string;
  historicalEmpireGoal?: {
    empireName: string;
    regionLabel: string;
    requiredTerritoryNames: string[];
    conflictsWithPlayerEmpireGoal: boolean;
    overlapTerritoryNames: string[];
  };
  allies: string[];
  activeWarsAgainst: string[];
  hasTradeWithPlayer: boolean;
  isAlliedWithPlayer: boolean;
  hasEmbargoWithPlayer: boolean;
  relationScoreWithPlayer: number;
  exportedResources?: Array<{
    resource: string;
    label: string;
    liveMarketPrice: number;
    provinceCount: number;
  }>;
  tradableProvinces?: AiTradableProvinceInfo[];
}

export interface AiThirdPartySnapshot {
  id: string;
  name: string;
  rulerName: string;
  provinceCount: number;
  totalArmy: number;
  allies: string[];
  isAlliedWithSpeaker: boolean;
  hasTradeWithSpeaker: boolean;
  relationWithSpeaker: number;
  isAtWarWithPlayer: boolean;
}

export interface AiNegotiationRequestPayload {
  scenarioEra: string;
  playerMessage: string;
  interactionMode: 'DIRECT_DIPLOMACY' | 'WAR_INTERVENTION_REPLY';
  playerNation: {
    id: string;
    name: string;
    rulerName: string;
    ideology: string;
    provinceCount: number;
    totalArmy: number;
    treasury: number;
    aggressiveExpansion: number;
    historicalEmpireGoal?: {
      empireName: string;
      regionLabel: string;
      requiredTerritoryNames: string[];
    };
    allies: string[];
    activeWarsAgainst: string[];
    tradableProvinces?: AiTradableProvinceInfo[];
  };
  speakerNation: AiNationSnapshot;
  mentionedThirdParty?: AiThirdPartySnapshot | null;
  interventionContext?: {
    warId: string;
    defenderNationId: string;
    defenderNationName: string;
    initialWarningMessage: string;
    geopoliticalReason: string;
  } | null;
  recentBackchannelTalks: AiBackchannelTalk[];
  recentChatHistory: Array<{
    sender: 'PLAYER' | 'LEADER';
    text: string;
  }>;
}

export interface AiNegotiationResponsePayload {
  leaderReply: string;
  logicalReasoning: string;
  decisionAction: AiStrategicDecisionAction;
  targetNationId?: string;
  leakedNationReply?: string;
  promisedProvinceCap?: number;
  agreedResource?: string;
  agreedUnitPrice?: number;
  transferredProvinceId?: string;
  transferredGoldAmount?: number;
  economicAidGoldAmount?: number;
}

export interface SocialFactionApprovalState {
  publicWorkers: number; // Halk & İşçiler (0-100)
  militaryGenerals: number; // Ordu & Generaller (0-100)
  merchantsIndustrialists: number; // Tüccar & Sanayiciler (0-100)
  parliamentElites: number; // Meclis & Eşraf (0-100)
}

export interface NationalDecreeHistoryRecord {
  id: string;
  tick: number;
  decreeText: string;
  title: string;
  publicReactionSummary: string;
  economicAndPoliticalAnalysis: string;
  isBackfireOrNetDamage: boolean;
  appliedEffectsSummary: string[];
}

export interface AiNationalDecreeRequestPayload {
  scenarioEra: string;
  decreeText: string;
  playerNation: {
    id: string;
    name: string;
    rulerName: string;
    ideology: string;
    treasury: number;
    manpower: number;
    totalArmy: number;
    stability: number;
    inflationPct: number;
    activeWarsCount: number;
    embargoedByCount: number;
  };
  socialApprovals: SocialFactionApprovalState;
}

export interface AiNationalDecreeResponsePayload {
  title: string;
  publicReactionSummary: string;
  economicAndPoliticalAnalysis: string;
  isBackfireOrNetDamage: boolean;
  treasuryDelta: number;
  manpowerDelta: number;
  stabilityDelta: number;
  inflationDelta: number;
  publicWorkersDelta: number;
  militaryGeneralsDelta: number;
  merchantsIndustrialistsDelta: number;
  parliamentElitesDelta: number;
}

export interface AiTokenUsageSnapshot {
  model: string;
  promptTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export interface AdminLabTokenStats {
  calls: number;
  promptTokens: number;
  outputTokens: number;
  totalTokens: number;
  lastModel: string | null;
  lastCallTokens: number;
}
