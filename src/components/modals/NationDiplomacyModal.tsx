import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Building2,
  Columns2,
  Crown,
  Handshake,
  Landmark,
  Maximize2,
  Swords,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  ActiveBattle,
  ActiveWar,
  AiCommanderDomainScope,
  AiCommanderStance,
  ArmyMovement,
  BottomDrawerTab,
  CampaignDifficulty,
  DiplomaticRelation,
  GameModeId,
  Nation,
  SeaArmy,
  Territory,
} from '../../types/game';
import {
  computeNationTechMetrics,
  IDEOLOGIES,
} from '../../data/world2026Data';
import { buildNationDiplomacySummary } from '../../engine/nationDiplomacySummary';
import { computeNationActiveTroops } from '../../engine/nationalSupplyEngine';
import {
  calculateNationEconomy,
  computeNationEconomySummary,
  computeNationRegimentStats,
  getOrCreateRelation,
  isAtWar,
} from '../../engine/simulationEngine';
import { buildNationBudgetLedger } from '../../engine/core/menuStatsLedger';
import {
  EconomySourcesPopover,
  useLongPress,
} from '../common/EconomySourcesPopover';
import {
  AI_PERSONALITY_META,
  resolveNationAiPersonality,
} from '../../engine/seasonSupplyAndAiProfile';
import { calculateVassalAnnexCost } from '../../engine/diplomacyAndWarActions';
import { computeWorldPowerRankings } from '../../engine/worldRankings';
import { NationFlagCanvasBadge } from '../../map/nationFlagRenderer';
import { useAccessibleDialog } from '../../hooks/useAccessibleDialog';
import { sound } from '../../utils/soundEngine';
import { cleanNationName, cleanProvinceName } from '../../utils/formatters';
import { DiplomaticActionType, PeaceDealType } from '../drawers/drawerTypes';
import { AoH3MenuBanner } from '../illustrations/AoH3Illustrations';
import { AoH3PaintedEmblem } from '../common/AoH3PaintedEmblem';
import { NationOverviewTab } from './diplomacy/NationOverviewTab';
import { NationRelationsWebTab } from './diplomacy/NationRelationsWebTab';
import { NationEconomyTab } from './diplomacy/NationEconomyTab';
import { NationPermanentInvestmentsTab } from './diplomacy/NationPermanentInvestmentsTab';
import { NationFormablesTab } from './diplomacy/NationFormablesTab';
import { computeMonthlyPopGrowthPct } from './diplomacy/nationModalHelpers';
import { DiplomaticProposalModal } from './diplomacy/DiplomaticProposalModal';
import { MilitaryAidModal } from './diplomacy/MilitaryAidModal';
import { OilTradePanel } from './diplomacy/OilTradePanel';
import {
  DiplomaticProposalActionKind,
  evaluateDiplomaticProposal,
  isDiplomaticProposalAction,
} from '../../engine/diplomaticProposalEngine';
import { useMultiplayerStore } from '../../store/useMultiplayerStore';
import { useGameStore } from '../../store/useGameStore';

export type NationDiplomacyModalTabId =
  | 'INVESTMENTS'
  | 'OVERVIEW'
  | 'DIPLOMACY'
  | 'ECONOMY'
  | 'FORMABLES';

interface NationDiplomacyModalProps {
  isOpen: boolean;
  inspectedNationId: string | null;
  initialTab?: NationDiplomacyModalTabId;
  playerNationId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  battles?: ActiveBattle[];
  movements: ArmyMovement[];
  tick: number;
  gameMode: GameModeId;
  campaignDifficulty?: CampaignDifficulty;
  aiCommanderEnabled?: boolean;
  aiCommanderStance?: AiCommanderStance;
  aiCommanderScope?: AiCommanderDomainScope;
  isPlayerAtWar?: boolean;
  onToggleAiCommander?: () => void;
  onSetAiCommanderStance?: (stance: AiCommanderStance) => void;
  onSetAiCommanderScope?: (scope: AiCommanderDomainScope) => void;
  onClose: () => void;
  onSelectInspectedNation: (nationId: string) => void;
  onSelectTerritory: (territoryId: string) => void;
  onSetActiveTab: (tab: BottomDrawerTab) => void;
  onDiplomaticAction: (
    targetNationId: string,
    action: DiplomaticActionType
  ) => void;
  onSendMilitaryAid?: (params: {
    targetNationId: string;
    sourceTerritoryId: string;
    armyStackId?: string | null;
    troopsToSend: number;
  }) => void;
  onPeaceDeal: (warId: string, dealType: PeaceDealType) => void;
  onOpenWarModal?: (warId: string) => void;
  onUpgradeNationalTaxInfrastructure?: () => void;
  onInvestInResearchAcademy?: () => void;
  onInvestInMilitaryAcademy?: () => void;
  onInvestInLogisticsMobilization?: () => void;
  onInvestInCapitalDevelopment?: () => void;
  onInvestInJusticePalace?: () => void;
  onInvestInConstructionOffice?: () => void;
  onOpenLegacyModal?: () => void;
  onFormCivilization?: (civId: string) => void;
  onShowFormableOnMap?: (
    territoryIds: string[],
    label: string,
    focusTerritoryId?: string
  ) => void;
  seaArmies?: SeaArmy[];
  landscapeLayout?: 'HALF' | 'FULL';
  onChangeLandscapeLayout?: (next: 'HALF' | 'FULL') => void;
  toastMessage?: string | null;
  onDismissToast?: () => void;
}

export const NationDiplomacyModal: React.FC<NationDiplomacyModalProps> = ({
  isOpen,
  inspectedNationId,
  initialTab,
  playerNationId,
  nations,
  territories,
  relations,
  wars,
  battles = [],
  movements,
  tick,
  gameMode,
  campaignDifficulty = 'NORMAL',
  aiCommanderEnabled = false,
  aiCommanderStance = 'BALANCED',
  aiCommanderScope = 'BOTH',
  isPlayerAtWar = false,
  onToggleAiCommander,
  onSetAiCommanderStance,
  onSetAiCommanderScope,
  onClose,
  onSelectInspectedNation,
  onSelectTerritory,
  onDiplomaticAction,
  onSendMilitaryAid,
  onPeaceDeal,
  onOpenWarModal,
  onUpgradeNationalTaxInfrastructure,
  onInvestInResearchAcademy,
  onInvestInMilitaryAcademy,
  onInvestInLogisticsMobilization,
  onInvestInCapitalDevelopment,
  onInvestInJusticePalace,
  onInvestInConstructionOffice,
  onOpenLegacyModal,
  onFormCivilization,
  onShowFormableOnMap,
  seaArmies = [],
  landscapeLayout = 'HALF',
  onChangeLandscapeLayout,
  toastMessage,
  onDismissToast,
}) => {
  const dialogRef = useAccessibleDialog(isOpen, onClose);
  const modalBackdropPressedRef = useRef(false);
  const targetId = inspectedNationId || playerNationId;
  const resolvedDefaultTab: NationDiplomacyModalTabId =
    initialTab || 'OVERVIEW';
  const [modalTab, setModalTab] =
    useState<NationDiplomacyModalTabId>(resolvedDefaultTab);
  const [showEconomyPopover, setShowEconomyPopover] = useState(false);
  const [pendingProposalAction, setPendingProposalAction] =
    useState<DiplomaticProposalActionKind | null>(null);
  const [showMilitaryAidModal, setShowMilitaryAidModal] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setPendingProposalAction(null);
      setShowMilitaryAidModal(false);
      return;
    }
    setPendingProposalAction(null);
    setShowMilitaryAidModal(false);
    if (initialTab && (targetId === playerNationId || initialTab !== 'FORMABLES')) {
      setModalTab(initialTab);
    } else if (targetId !== playerNationId) {
      setModalTab((prev) => (prev === 'FORMABLES' ? 'OVERVIEW' : prev));
    }
  }, [isOpen, targetId, playerNationId, initialTab]);

  const economyLongPress = useLongPress(() => {
    sound.playClick();
    setShowEconomyPopover(true);
  });

  const summary = useMemo(
    () =>
      isOpen
        ? buildNationDiplomacySummary({
            targetNationId: targetId,
            nations,
            territories,
            relations,
            wars,
            movements,
            battles,
            seaArmies,
            tick,
            gameMode,
          })
        : null,
    [isOpen, targetId, nations, territories, relations, wars, movements, battles, seaArmies, tick, gameMode]
  );

  const { livingNations, worldRankings } = useMemo(() => {
    if (!isOpen) {
      return { livingNations: [], worldRankings: [] };
    }
    const provCount: Record<string, number> = {};
    for (const t of Object.values(territories)) {
      if (!t?.ownerId) continue;
      provCount[t.ownerId] = (provCount[t.ownerId] || 0) + 1;
    }

    const alive = Object.values(nations).filter(
      (n) => n && !n.isEliminated && (provCount[n.id] || 0) > 0
    );

    const ranked = computeWorldPowerRankings(
      nations,
      territories,
      movements,
      gameMode,
      'SCORE'
    );

    return { livingNations: alive, worldRankings: ranked };
  }, [isOpen, nations, territories, movements, gameMode]);

  const playerNation = nations[playerNationId];
  const playerTotalArmy = useMemo(
    () =>
      isOpen
        ? computeNationActiveTroops({
            nationId: playerNationId,
            territories,
            movements,
            seaArmies,
            battles,
          })
        : 0,
    [isOpen, territories, movements, seaArmies, battles, playerNationId]
  );

  const proposalEvaluation = useMemo(() => {
    if (
      !isOpen ||
      !pendingProposalAction ||
      !summary ||
      !playerNation ||
      summary.nation.id === playerNationId
    ) {
      return null;
    }
    return evaluateDiplomaticProposal({
      action: pendingProposalAction,
      actor: playerNation,
      peer: summary.nation,
      nations,
      territories,
      relations,
      wars,
      gameMode,
      totalActorArmyOverride: playerTotalArmy,
    });
  }, [
    isOpen,
    pendingProposalAction,
    summary,
    playerNation,
    playerNationId,
    nations,
    territories,
    relations,
    wars,
    gameMode,
    playerTotalArmy,
  ]);

  const isSpectatorMode = useGameStore((s) => s.isSpectatorMode);
  const navalFleets = useGameStore((s) => s.navalFleets);
  const isInOnlineMatch = useMultiplayerStore((s) => s.isInOnlineMatch);
  const partnerNationId = useMultiplayerStore((s) => s.partnerNationId);

  if (!isOpen || !summary) return null;

  const isPlayerNation = !isSpectatorMode && summary.nation.id === playerNationId;
  const isHumanPartner = Boolean(
    isInOnlineMatch && partnerNationId && summary.nation.id === partnerNationId
  );
  const cleanName = cleanNationName(summary.nation.name);

  const econ = calculateNationEconomy(
    summary.nation,
    territories,
    nations,
    relations,
    movements,
    wars,
    gameMode,
    seaArmies,
    {
      tick,
      campaignDifficulty,
      isPlayer: isPlayerNation,
      battles,
      navalFleets,
    }
  );
  const economySummary = computeNationEconomySummary(summary.nation, territories);
  const techMetrics = computeNationTechMetrics(
    summary.nation,
    territories,
    gameMode,
    econ.dailyResearch
  );
  const monthlyPopGrowthPct = computeMonthlyPopGrowthPct(
    summary.nation,
    territories
  );

  const capitalTerritory =
    territories[summary.nation.capitalTerritoryId || summary.nation.id] ||
    Object.values(territories).find((t) => t.ownerId === summary.nation.id);
  const capitalName = cleanProvinceName(capitalTerritory?.name) || '—';

  const techCount = (summary.nation.unlockedTechs || []).length;
  const popLabel =
    econ.totalPopulation >= 1000
      ? `${(econ.totalPopulation / 1000).toFixed(1)}M`
      : `${Math.round(econ.totalPopulation)}B`;
  const budgetLedger = buildNationBudgetLedger(econ, summary.nation);
  const regimentStats = computeNationRegimentStats(
    summary.nation,
    territories,
    summary.totalArmy,
    gameMode
  );
  const monthlyNet = budgetLedger.monthly.netCashflow;
  const netGoldLabel = `${monthlyNet >= 0 ? '+' : ''}${monthlyNet.toLocaleString('tr-TR')}`;
  const grossDailyIncome = budgetLedger.monthly.grossIncome;
  const totalDailyExpense = budgetLedger.monthly.totalOperatingExpense + budgetLedger.monthly.loanInstallment;

  const rankIndex = worldRankings.findIndex(
    (r) => r.nation.id === summary.nation.id
  );
  const worldRank = rankIndex >= 0 ? rankIndex + 1 : livingNations.length;
  const playerRankIdx = worldRankings.findIndex((r) => r.nation.id === playerNationId);
  const playerWorldRank = playerRankIdx >= 0 ? playerRankIdx + 1 : livingNations.length;

  const playerRel = !isPlayerNation
    ? getOrCreateRelation(relations, playerNationId, summary.nation.id)
    : null;
  const activePlayerWar = !isPlayerNation
    ? isAtWar(wars, playerNationId, summary.nation.id)
    : undefined;
  const inspectedPersonalityMeta = !isPlayerNation
    ? AI_PERSONALITY_META[resolveNationAiPersonality(summary.nation, territories)]
    : null;
  const vassalAnnexCost = !isPlayerNation
    ? calculateVassalAnnexCost(summary.nation.id, territories)
    : 0;

  let warBlockReason: string | null = null;
  if (!isPlayerNation && !activePlayerWar && playerRel) {
    if (playerRel.isAllied || playerRel.allianceType) {
      warBlockReason =
        'Müttefik ülkeye savaş açılamaz (önce ittifakı feshedin).';
    } else if (playerRel.hasNonAggression) {
      warBlockReason = 'Saldırmazlık paktı aktif (önce paktı iptal edin).';
    } else if (playerRel.truceUntilTick > tick) {
      warBlockReason = `Ateşkes sürüyor (${Math.max(
        1,
        playerRel.truceUntilTick - tick
      )} gün kaldı).`;
    }
  }

  const focusNationCapital = () => {
    if (capitalTerritory) {
      sound.playClick();
      onSelectTerritory(capitalTerritory.id);
      onClose();
    }
  };

  const handleDiplomaticActionFromTab = (
    targetNationId: string,
    action: DiplomaticActionType
  ) => {
    const isCancellingActivePact =
      action === 'KICK_ALLY' ||
      (action === 'OFFENSIVE_PACT' &&
        playerRel?.allianceType === 'OFFENSIVE') ||
      (action === 'DEFENSIVE_PACT' &&
        playerRel?.allianceType === 'DEFENSIVE') ||
      (action === 'NON_AGGRESSION' && Boolean(playerRel?.hasNonAggression)) ||
      (action === 'TRADE' && Boolean(playerRel?.hasTradeAgreement)) ||
      (action === 'MILITARY_ACCESS' && Boolean(playerRel?.hasMilitaryAccess)) ||
      (action === 'MILITARY_BASE' && Boolean(playerRel?.hasMilitaryBase));

    if (
      !isPlayerNation &&
      !isCancellingActivePact &&
      targetNationId === summary.nation.id &&
      isDiplomaticProposalAction(action)
    ) {
      sound.playClick();
      setPendingProposalAction(action);
      return;
    }
    onDiplomaticAction(targetNationId, action);
  };

  const totalActiveDiplomacyCount =
    summary.activeWars.length +
    summary.offensiveAllies.length +
    summary.defensivePacts.length +
    summary.tradePartners.length +
    summary.nonAggressionPacts.length +
    summary.activeTruces.length +
    summary.vassals.length;

  const isHalfLandscape = landscapeLayout === 'HALF';
  return (
    <>
      <div
        data-landscape-layout={landscapeLayout}
        className={`fixed inset-0 z-[70] flex overscroll-contain p-2 sm:p-4 [@media(max-height:520px)]:p-1.5 pt-[max(0.5rem,env(safe-area-inset-top,0px))] pb-[max(0.5rem,env(safe-area-inset-bottom,0px))] pl-[max(0.5rem,env(safe-area-inset-left,0px))] pr-[max(0.5rem,env(safe-area-inset-right,0px))] ${
          isHalfLandscape
            ? 'items-center justify-center landscape:items-stretch landscape:justify-start bg-black/80 landscape:bg-black/30'
            : 'items-center justify-center bg-black/80'
        }`}
        onPointerDown={(e) => {
          modalBackdropPressedRef.current = e.target === e.currentTarget;
        }}
        onClick={(e) => {
          if (modalBackdropPressedRef.current && e.target === e.currentTarget) {
            onClose();
          }
          modalBackdropPressedRef.current = false;
        }}
      >
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="nation-diplomacy-modal-title"
          tabIndex={-1}
          data-testid="nation-diplomacy-dialog"
          className={`w-full max-h-[calc(100dvh-1rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] sm:max-h-[calc(100dvh-2rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] [@media(max-height:520px)]:max-h-[calc(100dvh-0.75rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] [@media(max-height:520px)]:h-[calc(100dvh-0.75rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] bg-[#17130f] border border-[#c89d54]/50 rounded-2xl shadow-2xl flex flex-col [@media(max-height:520px)]:flex-row overflow-hidden text-[#f0e6d2] ${
            isHalfLandscape
              ? 'max-w-4xl landscape:w-[min(60vw,640px)] landscape:max-w-none landscape:h-[calc(100dvh-1rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] [@media(max-height:520px)]:w-[min(64vw,600px)]'
              : 'max-w-4xl landscape:max-w-[calc(100vw-1rem-env(safe-area-inset-left,0px)-env(safe-area-inset-right,0px))] landscape:h-[calc(100dvh-1rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))]'
          }`}
        >
          {/* Header (Top bar on portrait/desktop, compact Left Navigation Rail on landscape phones) */}
          <div className="px-3 sm:px-5 py-2.5 [@media(max-height:520px)]:px-2.5 [@media(max-height:520px)]:py-2 bg-[#120f0c] border-b [@media(max-height:520px)]:border-b-0 [@media(max-height:520px)]:border-r border-[#c89d54]/30 flex flex-col gap-2 [@media(max-height:520px)]:w-[198px] [@media(max-height:520px)]:justify-between [@media(max-height:520px)]:overflow-y-auto shrink-0">
            <div className="flex items-center justify-between gap-2 [@media(max-height:520px)]:flex-col-reverse [@media(max-height:520px)]:items-stretch [@media(max-height:520px)]:gap-2">
              <div className="flex items-center gap-2.5 [@media(max-height:520px)]:flex-col [@media(max-height:520px)]:items-start [@media(max-height:520px)]:gap-1.5 min-w-0">
                <div className="rounded-lg p-0.5 bg-[#241d15] border border-[#c89d54]/45 shrink-0">
                  <NationFlagCanvasBadge
                    nationId={summary.nation.id}
                    flagCode={summary.nation.flagCode}
                    color={summary.nation.color}
                    width={42}
                    height={28}
                  />
                </div>
                <div className="min-w-0 [@media(max-height:520px)]:w-full">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h2
                      id="nation-diplomacy-modal-title"
                      className="font-display font-bold text-sm sm:text-base [@media(max-height:520px)]:text-[13px] text-[#f6ecd7] break-words leading-tight"
                    >
                      {cleanName}
                    </h2>
                    {isSpectatorMode ? (
                      <span className="px-1.5 py-0.5 rounded-md bg-sky-500/25 border border-sky-400/60 text-sky-200 text-[10px] [@media(max-height:520px)]:text-[9px] font-black tracking-wide">
                        İZLENİYOR
                      </span>
                    ) : isPlayerNation ? (
                      <span className="px-1.5 py-0.5 rounded-md bg-[#c89d54] text-[#110f0d] text-[10px] [@media(max-height:520px)]:text-[9px] font-black tracking-wide">
                        DEVLETİNİZ
                      </span>
                    ) : isHumanPartner ? (
                      <span className="px-1.5 py-0.5 rounded-md bg-emerald-800/90 border border-emerald-400/50 text-emerald-100 text-[10px] [@media(max-height:520px)]:text-[9px] font-bold tracking-wide">
                        CANLI PARTNER
                      </span>
                    ) : activePlayerWar ? (
                      <span className="px-1.5 py-0.5 rounded-md bg-rose-600 text-white text-[10px] [@media(max-height:520px)]:text-[9px] font-bold inline-flex items-center gap-1">
                        <AoH3PaintedEmblem
                          id="war"
                          size="2xs"
                          className="w-3.5 h-3.5 border-rose-200/40"
                          fallback={<Swords className="w-3 h-3" />}
                        />
                        <span>SAVAŞTA</span>
                      </span>
                    ) : playerRel ? (
                      <span
                        className={`px-1.5 py-0.5 rounded-md border font-mono-num text-[10px] [@media(max-height:520px)]:text-[9px] font-bold ${
                          playerRel.score >= 25
                            ? 'bg-[#211a11] border-[#e0b86e]/50 text-[#e0b86e]'
                            : playerRel.score <= -25
                            ? 'bg-rose-950/60 border-rose-500/40 text-rose-300'
                            : 'bg-[#221c15] border-[#42382b] text-[#cfc3ae]'
                        }`}
                      >
                        İlişki{' '}
                        {playerRel.score > 0
                          ? `+${playerRel.score}`
                          : playerRel.score}
                      </span>
                    ) : null}
                  </div>

                  <div className="text-[11px] [@media(max-height:520px)]:text-[10px] text-[#cfc3ae] flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-0.5">
                    <span className="text-[#e0bc78] font-semibold inline-flex items-center gap-1 min-w-0">
                      <AoH3PaintedEmblem
                        id="vassal"
                        size="2xs"
                        className="w-3.5 h-3.5"
                        fallback={<Crown className="w-3 h-3 text-[#c89d54] shrink-0" />}
                      />
                      <span className="break-words min-w-0">
                        {summary.rulerName}
                      </span>
                    </span>
                    <span className="text-[#5d5243] [@media(max-height:520px)]:hidden">·</span>
                    <span className="[@media(max-height:520px)]:hidden">
                      {IDEOLOGIES[summary.nation.ideology]?.name ?? 'Monarşi'}
                    </span>
                    {inspectedPersonalityMeta && (
                      <>
                        <span className="text-[#5d5243] [@media(max-height:520px)]:hidden">·</span>
                        <span
                          className="text-[#e0b86e] font-semibold [@media(max-height:520px)]:hidden"
                          title={inspectedPersonalityMeta.description}
                          data-testid="modal-ai-personality"
                        >
                          {inspectedPersonalityMeta.name}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-1.5 shrink-0 [@media(max-height:520px)]:w-full">
                {onChangeLandscapeLayout && (
                  <button
                    type="button"
                    data-testid="nation-layout-toggle-btn"
                    title={isHalfLandscape ? 'Yatayda Tam Ekrana Geç' : 'Yatayda Yarım Ekrana Geç'}
                    onClick={() => {
                      sound.playClick();
                      onChangeLandscapeLayout(isHalfLandscape ? 'FULL' : 'HALF');
                    }}
                    className="hidden landscape:inline-flex h-8 px-2 rounded-xl bg-[#211c16] hover:bg-[#2c251d] border border-[#c89d54]/45 items-center gap-1 text-[10px] font-bold text-[#e6c580] cursor-pointer"
                  >
                    {isHalfLandscape ? <Maximize2 className="w-3.5 h-3.5" /> : <Columns2 className="w-3.5 h-3.5" />}
                    <span>{isHalfLandscape ? 'Tam' : 'Yarım'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    onClose();
                  }}
                  aria-label="Ülke penceresini kapat"
                  className="w-10 h-10 [@media(max-height:520px)]:w-8 [@media(max-height:520px)]:h-8 rounded-xl bg-[#211c16] hover:bg-[#2c251d] border border-[#42382b] flex items-center justify-center text-[#cfc3ae] hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Segmented Tab Switcher (Horizontal 4-col bar on portrait/desktop, Vertical Rail on landscape phones) */}
            <div className="flex flex-col sm:flex-row sm:items-center [@media(max-height:520px)]:flex-col [@media(max-height:520px)]:flex-1 [@media(max-height:520px)]:justify-start gap-1.5">
              <div
                role="tablist"
                aria-label="Ülke inceleme sekmeleri"
                className={`grid ${isPlayerNation ? 'grid-cols-5' : 'grid-cols-4'} [@media(max-height:520px)]:grid-cols-1 gap-1 w-full bg-[#1d1813] p-1 rounded-xl border border-[#342d24]`}
              >
                {(
                  [
                    {
                      id: 'INVESTMENTS' as const,
                      shortLabel: 'Yatırım',
                      label: isPlayerNation
                        ? 'Kalıcı Yatırımlar'
                        : 'Devlet Yatırımları',
                      icon: (
                        <AoH3PaintedEmblem
                          id="nav_construction"
                          size="xs"
                          fallback={<Building2 className="w-3.5 h-3.5 shrink-0" />}
                        />
                      ),
                    },
                    {
                      id: 'OVERVIEW' as const,
                      shortLabel: 'Özet',
                      label: isPlayerNation
                        ? 'Devlet Özeti'
                        : 'Genel Özet',
                      icon: (
                        <AoH3PaintedEmblem
                          id="nav_government"
                          size="xs"
                          fallback={<Landmark className="w-3.5 h-3.5 shrink-0" />}
                        />
                      ),
                    },
                    {
                      id: 'DIPLOMACY' as const,
                      shortLabel: `İlişki (${totalActiveDiplomacyCount})`,
                      label: `İlişki Ağı (${totalActiveDiplomacyCount})`,
                      icon: (
                        <AoH3PaintedEmblem
                          id="nav_diplomacy"
                          size="xs"
                          fallback={<Handshake className="w-3.5 h-3.5 shrink-0" />}
                        />
                      ),
                    },
                    {
                      id: 'ECONOMY' as const,
                      shortLabel: 'Ekonomi',
                      label: 'Ekonomi & Bilim',
                      icon: (
                        <AoH3PaintedEmblem
                          id="nav_economy"
                          size="xs"
                          fallback={<TrendingUp className="w-3.5 h-3.5 shrink-0" />}
                        />
                      ),
                    },
                    ...(isPlayerNation ? [{
                      id: 'FORMABLES' as const,
                      shortLabel: 'Medeniyet',
                      label: 'Medeniyetler',
                      icon: <Crown className="w-3.5 h-3.5 shrink-0" />,
                    }] : []),
                  ]
                ).map((tab) => {
                  const active = (isPlayerNation ? modalTab : modalTab === 'FORMABLES' ? 'OVERVIEW' : modalTab) === tab.id;
                  const isEconomyTab = tab.id === 'ECONOMY';
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      data-testid={`modal-tab-${tab.id.toLowerCase()}`}
                      onPointerDown={
                        isEconomyTab ? economyLongPress.onPointerDown : undefined
                      }
                      onPointerUp={
                        isEconomyTab ? economyLongPress.onPointerUp : undefined
                      }
                      onPointerLeave={
                        isEconomyTab
                          ? economyLongPress.onPointerLeave
                          : undefined
                      }
                      onPointerCancel={
                        isEconomyTab
                          ? economyLongPress.onPointerCancel
                          : undefined
                      }
                      onClick={() => {
                        if (
                          isEconomyTab &&
                          economyLongPress.consumeLongPressFlag()
                        ) {
                          return;
                        }
                        sound.playClick();
                        setModalTab(tab.id);
                      }}
                      title={
                        isEconomyTab
                          ? 'Ekonomi kaynakları için basılı tutabilirsiniz'
                          : undefined
                      }
                      className={`min-h-[38px] [@media(max-height:520px)]:min-h-[34px] px-1.5 sm:px-2 [@media(max-height:520px)]:px-2 py-1.5 [@media(max-height:520px)]:py-1 rounded-lg text-[11px] sm:text-xs font-bold flex items-center justify-center [@media(max-height:520px)]:justify-start gap-1 sm:gap-1.5 transition-colors cursor-pointer select-none whitespace-nowrap ${
                        active
                          ? 'bg-[#c89d54] text-[#14100c] shadow'
                          : 'text-[#cfc3ae] hover:text-white hover:bg-[#272019]'
                      }`}
                    >
                      {tab.icon}
                      <span className="sm:hidden [@media(max-height:520px)]:hidden truncate">
                        {tab.shortLabel}
                      </span>
                      <span className="hidden sm:inline [@media(max-height:520px)]:inline truncate">
                        {tab.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Compact Landscape Rank & Province Pill at bottom of rail */}
              <div className="hidden [@media(max-height:520px)]:flex items-center justify-between gap-1 px-2 py-1 rounded-lg bg-[#19140f] border border-[#342d24] text-[10px] font-mono-num text-[#cfc3ae]">
                <span>#{worldRank} Güç</span>
                <span>·</span>
                <span>{summary.provinceCount} Eyalet</span>
              </div>
            </div>
          </div>

          {/* Right Pane (Inline Feedback + Full-Height Scrollable Content) */}
          <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
            {/* Inline Modal Feedback Ribbon (prevents diplomacy action results from hiding behind the modal) */}
            {toastMessage && (
              <div
                role="status"
                aria-live="polite"
                data-testid="nation-modal-inline-feedback"
                className="px-3 sm:px-5 py-2 [@media(max-height:520px)]:py-1.5 bg-[#231b12] border-b border-[#e0b86e]/45 flex items-center justify-between gap-2 text-xs text-[#faf1de] shrink-0"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Bell className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
                  <span className="leading-snug break-words">{toastMessage}</span>
                </div>
                {onDismissToast && (
                  <button
                    type="button"
                    onClick={() => onDismissToast()}
                    aria-label="Bildirimi kapat"
                    className="w-7 h-7 rounded-lg text-[#cfc3ae] hover:text-white hover:bg-black/40 flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            {/* Single Unified Scrollable Body */}
            <div className="p-3 sm:p-4 [@media(max-height:520px)]:p-2.5 overflow-y-auto overscroll-contain flex-1 space-y-3 [@media(max-height:520px)]:space-y-2">
            <AoH3MenuBanner
              artKey={activePlayerWar ? 'FORTRESS' : 'COURT'}
              branch={activePlayerWar ? 'MILITARY' : 'ADMINISTRATION'}
              icon={activePlayerWar ? 'sword' : 'crown'}
              title={`${cleanName} · ${summary.rulerName}`}
              subtitle={
                modalTab === 'DIPLOMACY'
                  ? `İlişki Ağı & Paktlar · ${totalActiveDiplomacyCount} Aktif Bağ`
                  : modalTab === 'ECONOMY'
                  ? `Ekonomi & Bilim · Sv.${techMetrics.techLevel} · ${netGoldLabel}/ay`
                  : modalTab === 'INVESTMENTS'
                  ? `Kalıcı Devlet Yatırımları · Başkent: ${capitalName}`
                  : modalTab === 'FORMABLES'
                  ? `Medeniyet Yükselişi & Şekillendirme`
                  : `${
                      IDEOLOGIES[summary.nation.ideology]?.name ?? 'Monarşi'
                    } · ${summary.provinceCount} Eyalet · #${worldRank} Güç Sırası`
              }
              className="hidden sm:block h-16 [@media(max-height:500px)]:hidden"
            />

            {/* Overlord Banner if vassal */}
            {summary.overlord && (
              <div className="rounded-xl bg-[#1b1510] border border-[#caa15a]/50 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                <span className="text-[#e0b86e] font-semibold flex items-center gap-1.5 min-w-0">
                  <Crown className="w-4 h-4 text-[#e0b86e] shrink-0" />
                  <span className="truncate">
                    Hami:{' '}
                    <strong className="text-[#f3ead7]">
                      {cleanNationName(summary.overlord.name)}
                    </strong>
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    onSelectInspectedNation(summary.overlord!.id);
                  }}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#251d14] hover:bg-[#31261a] border border-[#caa15a]/50 text-[#e0b86e] text-[11px] font-bold shrink-0 cursor-pointer"
                >
                  İncele
                </button>
              </div>
            )}

            {modalTab === 'INVESTMENTS' && (
              <NationPermanentInvestmentsTab
                nation={summary.nation}
                territories={territories}
                monthlyLegacyGain={econ.monthlyLegacyGain ?? 1.5}
                crimeGoldLoss={econ.crimeGoldLoss}
                capitalName={capitalName}
                capitalLevel={techMetrics.capitalLevel}
                readOnly={!isPlayerNation}
                onUpgradeNationalTaxInfrastructure={
                  isPlayerNation ? onUpgradeNationalTaxInfrastructure : undefined
                }
                onInvestInResearchAcademy={
                  isPlayerNation ? onInvestInResearchAcademy : undefined
                }
                onInvestInMilitaryAcademy={
                  isPlayerNation ? onInvestInMilitaryAcademy : undefined
                }
                onInvestInLogisticsMobilization={
                  isPlayerNation ? onInvestInLogisticsMobilization : undefined
                }
                onInvestInCapitalDevelopment={
                  isPlayerNation ? onInvestInCapitalDevelopment : undefined
                }
                onInvestInJusticePalace={
                  isPlayerNation ? onInvestInJusticePalace : undefined
                }
                onInvestInConstructionOffice={
                  isPlayerNation ? onInvestInConstructionOffice : undefined
                }
                onOpenLegacyModal={
                  isPlayerNation ? onOpenLegacyModal : undefined
                }
              />
            )}

            {(modalTab === 'OVERVIEW' || (!isPlayerNation && modalTab === 'FORMABLES')) && (
              <NationOverviewTab
                summary={summary}
                isPlayerNation={isSpectatorMode || isPlayerNation}
                playerNationId={playerNationId}
                nations={nations}
                relations={relations}
                wars={wars}
                tick={tick}
                gameMode={gameMode}
                econ={econ}
                economySummary={economySummary}
                regimentStats={regimentStats}
                techMetrics={techMetrics}
                monthlyPopGrowthPct={monthlyPopGrowthPct}
                capitalName={capitalName}
                techCount={techCount}
                popLabel={popLabel}
                netGoldLabel={netGoldLabel}
                grossDailyIncome={grossDailyIncome}
                totalDailyExpense={totalDailyExpense}
                worldRank={worldRank}
                playerWorldRank={playerWorldRank}
                livingNationsCount={livingNations.length}
                playerRel={isSpectatorMode ? null : playerRel}
                activePlayerWar={isSpectatorMode ? undefined : activePlayerWar}
                warBlockReason={isSpectatorMode ? null : warBlockReason}
                vassalAnnexCost={vassalAnnexCost}
                aiCommanderEnabled={aiCommanderEnabled}
                aiCommanderStance={aiCommanderStance}
                aiCommanderScope={aiCommanderScope}
                isPlayerAtWar={isPlayerAtWar}
                economyLongPress={economyLongPress}
                onToggleAiCommander={isSpectatorMode ? undefined : onToggleAiCommander}
                onSetAiCommanderStance={isSpectatorMode ? undefined : onSetAiCommanderStance}
                onSetAiCommanderScope={isSpectatorMode ? undefined : onSetAiCommanderScope}
                onSelectInspectedNation={onSelectInspectedNation}
                onFocusCapital={focusNationCapital}
                onOpenEconomyTab={() => setModalTab('ECONOMY')}
                onOpenDiplomacyTab={() => setModalTab('DIPLOMACY')}
                onDiplomaticAction={handleDiplomaticActionFromTab}
                onOpenMilitaryAidModal={
                  onSendMilitaryAid
                    ? () => setShowMilitaryAidModal(true)
                    : undefined
                }
                onPeaceDeal={onPeaceDeal}
                onOpenWarModal={onOpenWarModal}
                onClose={onClose}
              />
            )}

            {!isPlayerNation && !isSpectatorMode && playerNation && (modalTab === 'OVERVIEW' || modalTab === 'ECONOMY') && (
              <div className="mt-3">
                <OilTradePanel
                  buyerNation={playerNation}
                  sellerNation={summary.nation}
                  territories={territories}
                  relations={relations}
                  wars={wars}
                  tick={tick}
                />
              </div>
            )}

            {modalTab === 'DIPLOMACY' && (
              <NationRelationsWebTab
                summary={summary}
                isPlayerNation={isPlayerNation}
                playerRel={playerRel}
                activePlayerWar={activePlayerWar}
                tick={tick}
                personalityName={inspectedPersonalityMeta?.name ?? null}
                personalityDesc={inspectedPersonalityMeta?.description ?? null}
                onSelectInspectedNation={onSelectInspectedNation}
                onOpenActionsTab={() => setModalTab('OVERVIEW')}
              />
            )}

            {modalTab === 'ECONOMY' && (
              <NationEconomyTab
                inspectedNation={summary.nation}
                isPlayerNation={isPlayerNation}
                econ={econ}
                economySummary={economySummary}
                techMetrics={techMetrics}
                monthlyPopGrowthPct={monthlyPopGrowthPct}
                techCount={techCount}
                netGoldLabel={netGoldLabel}
                grossDailyIncome={grossDailyIncome}
                totalDailyExpense={totalDailyExpense}
                worldRank={worldRank}
                worldRankings={worldRankings}
                economyLongPress={economyLongPress}
                onOpenEconomyPopover={() => setShowEconomyPopover(true)}
                onSelectInspectedNation={onSelectInspectedNation}
              />
            )}

            {isPlayerNation && modalTab === 'FORMABLES' && (
              <NationFormablesTab
                nation={summary.nation}
                isPlayerNation={isPlayerNation}
                nations={nations}
                territories={territories}
                wars={wars}
                gameMode={gameMode}
                onFormCivilization={isPlayerNation ? onFormCivilization : undefined}
                onShowFormableOnMap={onShowFormableOnMap}
                onFocusTerritory={(tid) => {
                  onSelectTerritory(tid);
                  onClose();
                }}
              />
            )}
            </div>
          </div>
        </div>
      </div>

      {playerNation && !isPlayerNation && (
        <DiplomaticProposalModal
          isOpen={Boolean(pendingProposalAction && proposalEvaluation)}
          actorNation={playerNation}
          peerNation={summary.nation}
          evaluation={proposalEvaluation}
          isHumanPartner={isHumanPartner}
          onConfirm={() => {
            if (!pendingProposalAction) return;
            onDiplomaticAction(summary.nation.id, pendingProposalAction);
            setPendingProposalAction(null);
          }}
          onClose={() => setPendingProposalAction(null)}
        />
      )}

      {playerNation && !isPlayerNation && onSendMilitaryAid && (
        <MilitaryAidModal
          isOpen={showMilitaryAidModal}
          playerNationId={playerNationId}
          targetNation={summary.nation}
          nations={nations}
          territories={territories}
          battles={battles}
          gameMode={gameMode}
          currentRelationScore={playerRel?.score ?? 0}
          onSendMilitaryAid={(payload) => {
            onSendMilitaryAid(payload);
            setShowMilitaryAidModal(false);
          }}
          onClose={() => setShowMilitaryAidModal(false)}
        />
      )}

      <EconomySourcesPopover
        nation={showEconomyPopover ? summary.nation : null}
        territories={territories}
        onClose={() => setShowEconomyPopover(false)}
      />
    </>
  );
};
