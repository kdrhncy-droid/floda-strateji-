import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpCircle,
  Crown,
  RefreshCw,
  Sparkles,
  UserPlus,
  UserX,
  X,
} from 'lucide-react';
import { ReligionSvg } from '../illustrations/AoH3Illustrations';
import {
  ActiveWar,
  AdvisorSlotId,
  ArmyMovement,
  BattleDoctrineId,
  CourtAdvisor,
  DiplomaticRelation,
  GameModeId,
  IdeologyId,
  Nation,
  ReligionId,
  Territory,
} from '../../types/game';
import { buildNationDiplomacySummary } from '../../engine/nationDiplomacySummary';
import { formatRemainingDurationShort } from '../../engine/diplomaticRealismEngine';
import {
  AoH3PaintedEmblem,
  AoH3PaintedEmblemId,
} from '../common/AoH3PaintedEmblem';
import { NationFlagCanvasBadge } from '../../map/nationFlagRenderer';
import {
  ensureNationRulerState,
  getGameYearFromTick,
  getRulerModifiers,
} from '../../engine/dynastyAndSuccessionEngine';
import { RULER_TRAITS } from '../../data/historicalDynasties';
import { getRulerPortraitAsset } from '../common/rulerPortraitArtwork';
import { resolveAdvisorPortraitAsset } from '../common/advisorPortraitArtwork';
import {
  AoH3StatEmblemItem,
  AoH3StatEmblemStrip,
} from '../common/AoH3StatEmblemStrip';
import {
  calculateNationEconomy,
  computeNationEconomySummary,
  computeNationRegimentStats,
} from '../../engine/simulationEngine';
import {
  RELIGIONS,
  resolveTerritoryReligion,
} from '../../data/religionAndCultureData';
import {
  computeNationTechMetrics,
  FORMABLE_EMPIRES,
  getReformsForMode,
  getRiseErasForNation,
  getTechTreeForMode,
  IDEOLOGIES,
} from '../../data/world2026Data';
import {
  computeNationLegacyBreakdown,
  getNationLegacyPoints,
} from '../../engine/civilizationLegacyEngine';
import {
  ADVISOR_SLOTS,
  BATTLE_DOCTRINES,
  computeAdvisorHireCost,
  computeAdvisorPromoteCost,
  formatAdvisorBonusLine,
  generateAdvisorCandidates,
  getAdvisorSlotTitle,
  getMaxAdvisorSkillForNation,
  STATE_RELIGION_CHANGE_GOLD_COST,
  STATE_RELIGION_CHANGE_LEGACY_COST,
} from '../../engine/courtAdvisorsEngine';
import { NationPermanentInvestmentsTab } from './diplomacy/NationPermanentInvestmentsTab';
import {
  cleanNationName,
  cleanProvinceName,
  formatNumber,
  formatPopulation,
  formatTroops,
} from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';

type CouncilMainTab = 'COUNCIL' | 'INVESTMENTS' | 'MORE';
type CouncilSubPicker =
  | { kind: 'ADVISOR'; slot: AdvisorSlotId }
  | { kind: 'RELIGION' }
  | { kind: 'GOVERNMENT' }
  | null;

interface AoH3CouncilModalProps {
  playerNation: Nation;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations?: Record<string, DiplomaticRelation>;
  wars?: ActiveWar[];
  movements?: ArmyMovement[];
  playerEconomy?: ReturnType<typeof calculateNationEconomy> | null;
  tick: number;
  gameMode: GameModeId;
  playerWorldRank: number;
  initialTab?: CouncilMainTab;
  onClose: () => void;
  onHireCourtAdvisor: (advisor: CourtAdvisor) => void;
  onPromoteCourtAdvisor: (slot: AdvisorSlotId) => void;
  onDismissCourtAdvisor: (slot: AdvisorSlotId) => void;
  onSetBattleDoctrine: (doctrineId: BattleDoctrineId) => void;
  onChangeStateReligion: (newReligion: ReligionId) => void;
  onChangeIdeology: (ideology: IdeologyId) => void;
  onStartMissionary?: (territoryId: string) => void;
  onEnactReform: (reformId: string) => void;
  onFormEmpire: (empireId: string) => void;
  onUpgradeNationalTaxInfrastructure: () => void;
  onInvestInResearchAcademy: () => void;
  onInvestInMilitaryAcademy: () => void;
  onInvestInLogisticsMobilization: () => void;
  onInvestInCapitalDevelopment: () => void;
  onInvestInJusticePalace?: () => void;
  onOpenTechTree: () => void;
  onOpenLegacyModal: () => void;
  onOpenAdvantages: () => void;
  onOpenReformsDrawer: () => void;
  onOpenWorldRankings: () => void;
  onFocusTerritory?: (territoryId: string) => void;
  onInspectNation?: (nationId: string) => void;
  onOpenWarModal?: (warId: string) => void;
  onOpenDiplomacyDrawer?: () => void;
  onOpenPlayerDiplomacyModal?: () => void;
  onOpenFormableCivilizations?: () => void;
}

const SLOT_ICON_MAP: Record<AdvisorSlotId, React.ReactNode> = {
  ADMINISTRATIVE: <AoH3PaintedEmblem id="nav_construction" size="2xs" />,
  ECONOMIC: <AoH3PaintedEmblem id="gold" size="2xs" />,
  INNOVATION: <AoH3PaintedEmblem id="tech" size="2xs" />,
  MILITARY: <AoH3PaintedEmblem id="army" size="2xs" />,
};

export const AoH3CouncilModal: React.FC<AoH3CouncilModalProps> = ({
  playerNation,
  nations,
  territories,
  relations = {},
  wars = [],
  movements = [],
  playerEconomy = null,
  tick,
  gameMode,
  playerWorldRank,
  initialTab = 'COUNCIL',
  onClose,
  onHireCourtAdvisor,
  onPromoteCourtAdvisor,
  onDismissCourtAdvisor,
  onSetBattleDoctrine,
  onChangeStateReligion,
  onChangeIdeology,
  onStartMissionary,
  onEnactReform,
  onFormEmpire,
  onUpgradeNationalTaxInfrastructure,
  onInvestInResearchAcademy,
  onInvestInMilitaryAcademy,
  onInvestInLogisticsMobilization,
  onInvestInCapitalDevelopment,
  onInvestInJusticePalace,
  onOpenTechTree,
  onOpenLegacyModal,
  onOpenAdvantages,
  onOpenReformsDrawer,
  onOpenWorldRankings,
  onFocusTerritory,
  onInspectNation,
  onOpenWarModal,
  onOpenDiplomacyDrawer,
  onOpenPlayerDiplomacyModal,
  onOpenFormableCivilizations,
}) => {
  const [activeTab, setActiveTab] = useState<CouncilMainTab>(initialTab);
  const [subPicker, setSubPicker] = useState<CouncilSubPicker>(null);
  const [candidateRefreshIdx, setCandidateRefreshIdx] = useState(0);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (subPicker) {
          setSubPicker(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [subPicker, onClose]);

  const ensured = useMemo(
    () => ensureNationRulerState(playerNation, gameMode, tick),
    [playerNation, gameMode, tick]
  );
  const ruler = ensured.ruler!;
  const heir = ensured.heir;
  const year = getGameYearFromTick(tick, gameMode);
  const rulerAge = Math.max(16, year - ruler.birthYear);
  const rulerTraitDef = RULER_TRAITS[ruler.traitId] || RULER_TRAITS.CAUTIOUS;
  const rulerMods = getRulerModifiers(ensured);

  const rulerPortrait = useMemo(
    () =>
      getRulerPortraitAsset({
        nationId: playerNation.id,
        dynastyName: ruler.dynastyName,
        rulerName: ruler.name,
        rulerTitle: ruler.title,
        isElected: ruler.isElected,
        primaryCulture: playerNation.primaryCulture,
        stateReligion: playerNation.stateReligion,
        ideology: playerNation.ideology,
        gameMode,
      }),
    [
      playerNation.id,
      playerNation.primaryCulture,
      playerNation.stateReligion,
      playerNation.ideology,
      gameMode,
      ruler.dynastyName,
      ruler.name,
      ruler.title,
      ruler.isElected,
    ]
  );

  const capitalTerritory = territories[playerNation.capitalTerritoryId];
  const stateReligionId: ReligionId =
    playerNation.stateReligion ||
    (capitalTerritory
      ? resolveTerritoryReligion(capitalTerritory, playerNation)
      : 'ISLAM_SUNNI');
  const stateReligion = RELIGIONS[stateReligionId] || RELIGIONS.ISLAM_SUNNI;
  const currentIdeology =
    IDEOLOGIES[playerNation.ideology] || Object.values(IDEOLOGIES)[0];

  const ownedTerritories = useMemo(
    () =>
      Object.values(territories).filter(
        (t) => t && t.ownerId === playerNation.id
      ),
    [territories, playerNation.id]
  );

  const nonStateRelTerritories = useMemo(
    () =>
      ownedTerritories.filter(
        (t) =>
          !t.isOccupied &&
          !t.missionary &&
          resolveTerritoryReligion(t, playerNation) !== stateReligionId
      ),
    [ownedTerritories, playerNation, stateReligionId]
  );

  const vassals = useMemo(
    () =>
      Object.values(nations).filter(
        (n) => !n.isEliminated && n.vassalOf === playerNation.id
      ),
    [nations, playerNation.id]
  );

  const legacyBreakdown = useMemo(
    () => computeNationLegacyBreakdown(playerNation, territories),
    [playerNation, territories]
  );
  const availLegacy = getNationLegacyPoints(playerNation);
  const treasury = Math.floor(playerNation.treasury || 0);
  const unspentAdvPoints = Math.max(
    0,
    Math.floor(playerNation.techAdvantagePoints ?? 0)
  );

  const techMetrics = useMemo(
    () => computeNationTechMetrics(playerNation, territories, gameMode),
    [playerNation, territories, gameMode]
  );

  const diplomacySummary = useMemo(
    () =>
      buildNationDiplomacySummary({
        targetNationId: playerNation.id,
        nations,
        territories,
        relations,
        wars,
        movements,
        tick,
        gameMode,
      }),
    [
      playerNation.id,
      nations,
      territories,
      relations,
      wars,
      movements,
      tick,
      gameMode,
    ]
  );
  const totalTechNodes = useMemo(
    () => getTechTreeForMode(gameMode).length,
    [gameMode]
  );
  const modeReforms = useMemo(() => getReformsForMode(gameMode), [gameMode]);

  const councilEconomySummary = useMemo(
    () => computeNationEconomySummary(playerNation, territories),
    [playerNation, territories]
  );

  const councilRegiments = useMemo(() => {
    let garrisons = 0;
    for (const t of ownedTerritories) {
      garrisons += t.garrison || 0;
    }
    let marching = 0;
    for (const m of movements) {
      if (m.ownerId === playerNation.id) {
        marching += m.troops || 0;
      }
    }
    return computeNationRegimentStats(
      playerNation,
      territories,
      garrisons + marching
    );
  }, [ownedTerritories, movements, playerNation, territories]);

  const totalPlayerPop = useMemo(() => {
    let pop = 0;
    for (const t of ownedTerritories) {
      pop += t.population || 0;
    }
    return pop;
  }, [ownedTerritories]);

  const councilStatItems = useMemo<AoH3StatEmblemItem[]>(() => {
    const capName = capitalTerritory
      ? cleanProvinceName(capitalTerritory.name)
      : 'Yok';
    const netBalance = playerEconomy
      ? Math.round(playerEconomy.netDailyGold * 10) / 10
      : null;
    return [
      {
        key: 'provinces',
        emblemId: 'nav_province',
        shortValue: String(ownedTerritories.length),
        valueColorClass: 'text-[#fbf4e4]',
        label: 'Eyalet Sayısı',
        detail: `${ownedTerritories.length} Toprak · Başkent: ${capName}`,
        actionLabel: capitalTerritory && onFocusTerritory ? 'Başkent' : undefined,
        onAction:
          capitalTerritory && onFocusTerritory
            ? () => onFocusTerritory(capitalTerritory.id)
            : undefined,
      },
      {
        key: 'regiments',
        emblemId: 'army',
        shortValue: `${councilRegiments.currentRegiments}/${councilRegiments.regimentLimit}`,
        valueColorClass:
          councilRegiments.currentRegiments > councilRegiments.regimentLimit
            ? 'text-amber-300'
            : 'text-[#fbf4e4]',
        label: 'Alay Sınırı (Toprak · Nüfus · İnsan Gücü)',
        detail: `${councilRegiments.currentRegiments}/${councilRegiments.regimentLimit} Alay (${formatTroops(councilRegiments.limitTroops)}) · Toprak (${councilRegiments.ownedTerritoryCount}): +${councilRegiments.territoryRegiments} · Nüfus: +${councilRegiments.populationRegiments} · İG: +${councilRegiments.manpowerRegiments} · Altyapı: +${councilRegiments.infrastructureRegiments}`,
        actionLabel: 'Yatırım',
        onAction: () => setActiveTab('INVESTMENTS'),
      },
      {
        key: 'economy',
        emblemId: 'nav_economy',
        shortValue: formatNumber(councilEconomySummary.totalEconomy),
        valueColorClass: 'text-emerald-300',
        label: 'Ekonomi Gücü',
        detail:
          netBalance !== null
            ? `Toplam Ekonomi: ${councilEconomySummary.totalEconomy.toLocaleString('tr-TR')} · Günlük Net: ${netBalance >= 0 ? '+' : ''}${netBalance}`
            : `Toplam Ekonomi: ${councilEconomySummary.totalEconomy.toLocaleString('tr-TR')} · Vergi: %${Math.round((playerNation.taxRate || 0.25) * 100)}`,
        actionLabel: 'Yatırım',
        onAction: () => setActiveTab('INVESTMENTS'),
      },
      {
        key: 'technology',
        emblemId: 'tech',
        shortValue: String(techMetrics.techLevel),
        valueColorClass: 'text-sky-300',
        label: 'Teknoloji Seviyesi',
        detail: `Seviye ${techMetrics.techLevel} · ${(playerNation.unlockedTechs || []).length}/${totalTechNodes} Araştırma`,
        actionLabel: 'Ağaç',
        onAction: () => {
          onClose();
          onOpenTechTree();
        },
      },
      {
        key: 'treasury',
        emblemId: 'gold',
        shortValue: formatNumber(treasury),
        valueColorClass: 'text-[#f0ca7d]',
        label: 'Devlet Hazinesi',
        detail: `${treasury.toLocaleString('tr-TR')} Altın · İstikrar: %${Math.round(playerNation.stability ?? 75)}`,
      },
      {
        key: 'population',
        emblemId: 'population',
        shortValue: formatPopulation(totalPlayerPop),
        valueColorClass: 'text-[#fbf4e4]',
        label: 'Toplam Nüfus ve İnsan Gücü',
        detail: `Nüfus: ${formatPopulation(totalPlayerPop)} · Yedek İnsan Gücü: ${formatTroops(Math.floor(playerNation.manpower || 0))}`,
      },
    ];
  }, [
    capitalTerritory,
    ownedTerritories.length,
    onFocusTerritory,
    councilRegiments,
    councilEconomySummary,
    playerEconomy,
    techMetrics.techLevel,
    playerNation.unlockedTechs,
    playerNation.stability,
    playerNation.manpower,
    playerNation.taxRate,
    totalTechNodes,
    treasury,
    totalPlayerPop,
    onClose,
    onOpenTechTree,
  ]);

  const candidates = useMemo(() => {
    if (!subPicker || subPicker.kind !== 'ADVISOR') return [];
    return generateAdvisorCandidates({
      nation: playerNation,
      slot: subPicker.slot,
      tick,
      gameMode,
      refreshIndex: candidateRefreshIdx,
    });
  }, [subPicker, playerNation, tick, gameMode, candidateRefreshIdx]);

  const hireCost = computeAdvisorHireCost(playerNation);
  const maxAdvisorSkill = getMaxAdvisorSkillForNation(playerNation);
  const activeDoctrine: BattleDoctrineId =
    playerNation.battleTacticId || 'CAREFUL_ADVANCE';

  const rulerTraitSummary = useMemo(() => {
    if (rulerMods.combatAttackDelta !== 0) {
      const pct = Math.round(rulerMods.combatAttackDelta * 100);
      return `${pct >= 0 ? '+' : ''}%${pct} Taarruz`;
    }
    if (rulerMods.taxMultDelta !== 0) {
      const pct = Math.round(rulerMods.taxMultDelta * 100);
      return `${pct >= 0 ? '+' : ''}%${pct} Vergi`;
    }
    if (rulerMods.researchMultDelta !== 0) {
      const pct = Math.round(rulerMods.researchMultDelta * 100);
      return `${pct >= 0 ? '+' : ''}%${pct} Bilim`;
    }
    if (rulerMods.combatDefenseDelta !== 0) {
      const pct = Math.round(rulerMods.combatDefenseDelta * 100);
      return `${pct >= 0 ? '+' : ''}%${pct} Savunma`;
    }
    return `İdare ${ruler.admin}/6`;
  }, [rulerMods, ruler.admin]);

  const renderSubPickerBody = () => {
    if (!subPicker) return null;

    if (subPicker.kind === 'ADVISOR') {
      const slot = subPicker.slot;
      const slotTitle = getAdvisorSlotTitle(slot, gameMode);
      const currentAdv = playerNation.advisors?.[slot];
      const canAffordHire =
        treasury >= hireCost.goldCost && availLegacy >= hireCost.legacyCost;

      return (
        <div
          data-testid="council-advisor-picker"
          className="flex flex-col h-full min-h-0"
        >
          <div className="px-3 py-2 bg-[#1e1711] border-b border-[#c89d54]/35 flex items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                setSubPicker(null);
              }}
              className="min-h-[34px] px-2 rounded-lg bg-[#14100c] border border-[#c89d54]/30 text-[#e0b86e] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Geri</span>
            </button>
            <div className="min-w-0 flex-1 text-center">
              <div className="text-xs font-display font-bold text-[#fbf4e4] truncate">
                Danışman Seç
              </div>
              <div className="text-[10px] text-[#c89d54] truncate">
                {slotTitle}
              </div>
            </div>
            <button
              type="button"
              title="Yeni Adaylar Çağır"
              onClick={() => {
                sound.playClick();
                setCandidateRefreshIdx((v) => v + 1);
              }}
              className="min-h-[34px] min-w-[34px] rounded-lg bg-[#14100c] hover:bg-[#271e15] border border-[#c89d54]/35 text-[#e0b86e] flex items-center justify-center cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-2.5 space-y-2 overflow-y-auto overscroll-contain flex-1 min-h-0">
            <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#120e0a] border border-[#c89d54]/25 text-[11px] font-mono-num">
              <span className="text-[#b8a990]">Atama Bedeli:</span>
              <span className="font-bold text-[#f0ca7d]">
                {hireCost.goldCost} Altın · {hireCost.legacyCost} Miras
              </span>
            </div>

            {currentAdv && (
              <div className="px-2.5 py-2 rounded-xl bg-[#1b140e] border border-[#e0b86e]/40 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] uppercase tracking-wider text-[#c89d54] font-bold">
                    Mevcut Görevde (Sv.{currentAdv.skillLevel}/{maxAdvisorSkill})
                  </div>
                  <div className="text-xs font-bold text-[#fbf4e4] truncate">
                    {currentAdv.name}
                  </div>
                </div>
                <button
                  type="button"
                  data-testid={`council-dismiss-${slot.toLowerCase()}`}
                  onClick={() => {
                    onDismissCourtAdvisor(slot);
                    setSubPicker(null);
                  }}
                  className="min-h-[36px] px-2.5 py-1 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/40 text-rose-200 text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <UserX className="w-3.5 h-3.5" />
                  <span>Azlet</span>
                </button>
              </div>
            )}

            {candidates.map((cand, idx) => {
              const b1 = formatAdvisorBonusLine(cand.bonuses[0], 1);
              const b2 = formatAdvisorBonusLine(cand.bonuses[1], 1);
              const candAge = Math.max(22, year - cand.birthYear);
              const candPortrait = resolveAdvisorPortraitAsset({
                advisorId: cand.id,
                slot,
                portraitVariant: cand.portraitVariant,
                culture: playerNation.primaryCulture,
                religion: stateReligionId,
                gameMode,
                excludeSrc: rulerPortrait?.src,
              });
              return (
                <div
                  key={cand.id}
                  data-testid={`council-candidate-${idx}`}
                  className="rounded-xl bg-[#15110c] border border-[#c89d54]/30 p-2.5 flex items-center gap-2.5"
                >
                  <div className="relative w-12 h-12 rounded-lg overflow-hidden border border-[#c89d54]/45 bg-[#0e0b08] shrink-0">
                    <img
                      src={candPortrait.src}
                      alt={cand.name}
                      className={`w-full h-full object-cover ${candPortrait.scaleClass}`}
                      style={{
                        objectPosition: candPortrait.objectPosition,
                        filter: candPortrait.filterStyle,
                      }}
                    />
                    <span className="absolute bottom-0 inset-x-0 bg-black/75 text-[9px] font-mono-num font-bold text-[#f0ca7d] text-center">
                      {candAge} Yaş
                    </span>
                  </div>

                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="text-xs font-display font-bold text-[#fbf4e4] truncate">
                      {cand.name}
                    </div>
                    <div className="text-[10.5px] font-mono-num text-emerald-300 truncate">
                      {b1.label}: <strong>{b1.valueText}</strong>
                    </div>
                    <div className="text-[10.5px] font-mono-num text-amber-200 truncate">
                      {b2.label}: <strong>{b2.valueText}</strong>
                    </div>
                  </div>

                  <button
                    type="button"
                    data-testid={`council-hire-candidate-${idx}`}
                    disabled={!canAffordHire}
                    onClick={() => {
                      onHireCourtAdvisor(cand);
                      setSubPicker(null);
                    }}
                    className={`min-h-[42px] px-3 py-1 rounded-lg text-[11px] font-bold font-mono-num shrink-0 transition-colors ${
                      canAffordHire
                        ? 'bg-gradient-to-b from-[#d8ae64] to-[#b98c42] hover:brightness-105 text-[#14100c] border border-[#f0d394]/60 shadow cursor-pointer'
                        : 'bg-[#1e1813] text-[#7f7361] border border-[#382f24] cursor-not-allowed'
                    }`}
                  >
                    Ata
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    if (subPicker.kind === 'RELIGION') {
      const canAffordRel =
        treasury >= STATE_RELIGION_CHANGE_GOLD_COST &&
        availLegacy >= STATE_RELIGION_CHANGE_LEGACY_COST;

      return (
        <div
          data-testid="council-religion-picker"
          className="flex flex-col h-full min-h-0"
        >
          <div className="px-3 py-2 bg-[#1e1711] border-b border-[#c89d54]/35 flex items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                setSubPicker(null);
              }}
              className="min-h-[34px] px-2 rounded-lg bg-[#14100c] border border-[#c89d54]/30 text-[#e0b86e] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Geri</span>
            </button>
            <div className="text-xs font-display font-bold text-[#fbf4e4] truncate">
              Devlet Dini &amp; İnanç Birliği
            </div>
            <span className="w-8" />
          </div>

          <div className="p-2.5 space-y-2 overflow-y-auto overscroll-contain flex-1 min-h-0">
            {onStartMissionary && nonStateRelTerritories.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onStartMissionary(nonStateRelTerritories[0].id);
                }}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-emerald-950/50 hover:bg-emerald-900/60 border border-emerald-500/40 text-left flex items-center justify-between gap-2 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-emerald-200 truncate">
                    Misyoner Gönder ({nonStateRelTerritories.length} Eyalet Farklı)
                  </div>
                  <div className="text-[10px] text-emerald-300/80 truncate">
                    İlk hedef: {cleanProvinceName(nonStateRelTerritories[0].name)}
                  </div>
                </div>
                <Sparkles className="w-4 h-4 text-emerald-300 shrink-0" />
              </button>
            )}

            <div className="text-[10.5px] font-mono-num text-[#b8a990] px-1 flex items-center justify-between">
              <span>Resmi İnanç Değişimi:</span>
              <span className="text-[#e0b86e] font-bold">
                {STATE_RELIGION_CHANGE_GOLD_COST}A · {STATE_RELIGION_CHANGE_LEGACY_COST}M
              </span>
            </div>

            {Object.values(RELIGIONS).map((rel) => {
              const isCurrent = rel.id === stateReligionId;
              return (
                <button
                  type="button"
                  key={rel.id}
                  disabled={isCurrent || !canAffordRel}
                  onClick={() => {
                    onChangeStateReligion(rel.id);
                    setSubPicker(null);
                  }}
                  className={`w-full min-h-[44px] px-2.5 py-2 rounded-xl border text-left flex items-center justify-between gap-2 transition-colors ${
                    isCurrent
                      ? 'bg-[#241c13] border-[#e0b86e] text-[#fbf4e4] cursor-default'
                      : canAffordRel
                      ? 'bg-[#15110c] hover:bg-[#211a12] border-[#c89d54]/30 text-[#e8dcc7] cursor-pointer'
                      : 'bg-[#130f0b] border-[#2e261d] text-[#7f7361] cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-[#120e0a] border border-[#c89d54]/35 flex items-center justify-center text-[#e0b86e] shrink-0">
                      <ReligionSvg religionId={rel.id} className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{rel.name}</div>
                      <div className="text-[10px] font-mono-num text-[#c89d54] truncate">
                        Moral +%{rel.moralBonus} · İstikrar +%{rel.stabilityBonus}
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold font-mono-num shrink-0 px-2 py-0.5 rounded bg-black/35 text-[#e0b86e]">
                    {isCurrent ? 'Aktif' : 'Seç'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    // GOVERNMENT switcher
    return (
      <div
        data-testid="council-government-picker"
        className="flex flex-col h-full min-h-0"
      >
        <div className="px-3 py-2 bg-[#1e1711] border-b border-[#c89d54]/35 flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              setSubPicker(null);
            }}
            className="min-h-[34px] px-2 rounded-lg bg-[#14100c] border border-[#c89d54]/30 text-[#e0b86e] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Geri</span>
          </button>
          <div className="text-xs font-display font-bold text-[#fbf4e4] truncate">
            Hükümet Biçimi Seç
          </div>
          <span className="w-8" />
        </div>

        <div className="p-2.5 space-y-1.5 overflow-y-auto overscroll-contain flex-1 min-h-0">
          {Object.values(IDEOLOGIES).map((ideo) => {
            const isCurrent = playerNation.ideology === ideo.id;
            return (
              <button
                type="button"
                key={ideo.id}
                onClick={() => {
                  if (!isCurrent) {
                    onChangeIdeology(ideo.id);
                  }
                  setSubPicker(null);
                }}
                className={`w-full min-h-[44px] px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                  isCurrent
                    ? 'bg-[#241c13] border-[#e0b86e] text-[#fbf4e4]'
                    : 'bg-[#15110c] hover:bg-[#211a12] border-[#c89d54]/30 text-[#e8dcc7]'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">{ideo.name}</div>
                  <div className="text-[10.5px] font-mono-num text-[#c89d54] truncate">
                    Vergi {ideo.taxBonus >= 0 ? `+${ideo.taxBonus}%` : `${ideo.taxBonus}%`} ·
                    Ordu {ideo.militaryAttackBonus >= 0 ? `+${ideo.militaryAttackBonus}%` : `${ideo.militaryAttackBonus}%`}
                  </div>
                </div>
                <span className="text-[10px] font-bold font-mono-num shrink-0 px-2 py-0.5 rounded bg-black/35 text-[#e0b86e]">
                  {isCurrent ? 'Mevcut' : 'Geç'}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div
      data-testid="aoh3-council-modal"
      className="fixed inset-0 z-50 pointer-events-none flex items-start justify-start pt-[calc(env(safe-area-inset-top,0px)+3.45rem)] [@media(max-height:540px)_and_(orientation:landscape)]:pt-[calc(env(safe-area-inset-top,0px)+2.7rem)] pb-[max(0.4rem,env(safe-area-inset-bottom,0px))] pl-[max(0.5rem,env(safe-area-inset-left,0px))] pr-[max(0.5rem,env(safe-area-inset-right,0px))]"
    >
      {/* Mobile-portrait subtle backdrop; desktop & landscape keep the world map crisp & visible on the right */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-black/45 sm:bg-transparent [@media(orientation:landscape)]:bg-transparent pointer-events-auto sm:pointer-events-none [@media(orientation:landscape)]:pointer-events-none"
      />

      <div className="relative z-10 flex items-start gap-2 w-full sm:w-auto max-h-full pointer-events-none">
        {/* Main AoH3 Left-Docked Council Panel */}
        <section
          role="dialog"
          aria-label={`${playerNation.name} Konseyi`}
          data-testid="council-modal-dialog"
          className="pointer-events-auto w-full sm:w-[405px] [@media(max-height:540px)_and_(orientation:landscape)]:w-[min(350px,44vw)] max-h-[calc(100dvh-4rem-env(safe-area-inset-bottom,0px))] [@media(max-height:540px)_and_(orientation:landscape)]:max-h-[calc(100dvh-2.75rem-env(safe-area-inset-bottom,0px))] rounded-2xl [@media(max-height:540px)_and_(orientation:landscape)]:rounded-xl bg-[#16120e]/98 border border-[#c89d54]/55 shadow-[0_20px_55px_rgba(0,0,0,0.85)] flex flex-col overflow-hidden touch-manipulation"
        >
          {/* 1. Slim AoH3 Mahogany Header Bar (Zero Duplicate Banners) */}
          <header className="px-3 py-2 [@media(max-height:540px)_and_(orientation:landscape)]:px-2.5 [@media(max-height:540px)_and_(orientation:landscape)]:py-1 bg-gradient-to-r from-[#241b12] via-[#1b150e] to-[#241b12] border-b border-[#c89d54]/40 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <NationFlagCanvasBadge
                nationId={playerNation.id}
                flagCode={playerNation.flagCode}
                color={playerNation.color}
                width={26}
                height={18}
              />
              <div className="min-w-0">
                <h2 className="font-display font-bold text-xs sm:text-sm [@media(max-height:540px)_and_(orientation:landscape)]:text-xs text-[#fbf4e4] truncate leading-tight">
                  {playerNation.name} ·{' '}
                  <span className="text-[#e0b86e]">
                    {gameMode === 'EMPIRES_1440' ||
                    gameMode === 'EMPIRES_1512' ||
                    gameMode === 'SICK_MAN_1876'
                      ? 'Divan'
                      : 'Konsey'}
                  </span>
                </h2>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onClose();
                  onOpenWorldRankings();
                }}
                title="Dünya Sıralaması"
                className="min-h-[30px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[26px] px-2 rounded-lg bg-[#120e0a] hover:bg-[#292016] border border-[#c89d54]/35 text-[11px] font-mono-num font-bold text-[#f0ca7d] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <AoH3PaintedEmblem
                  id="trophy_rank"
                  size="2xs"
                  fallback={<Crown className="w-3 h-3 text-[#e0b86e]" />}
                />
                <span>#{playerWorldRank}</span>
              </button>
              <button
                type="button"
                data-testid="council-close-btn"
                aria-label="Konseyi kapat"
                onClick={() => {
                  sound.playClick();
                  onClose();
                }}
                className="min-w-[34px] min-h-[34px] [@media(max-height:540px)_and_(orientation:landscape)]:min-w-[26px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[26px] rounded-lg bg-[#120e0a] hover:bg-[#2a2016] border border-[#c89d54]/35 text-[#e8dcc7] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4 [@media(max-height:540px)_and_(orientation:landscape)]:w-3.5 [@media(max-height:540px)_and_(orientation:landscape)]:h-3.5" />
              </button>
            </div>
          </header>

          {/* On narrow screens (<768px), if a sub-picker is open, show it cleanly inside the card so it never overflows! */}
          {subPicker && (
            <div className="md:hidden flex-1 min-h-0 flex flex-col overflow-hidden">
              {renderSubPickerBody()}
            </div>
          )}

          {/* Normal Council Content (always visible on md+, hidden on <md only while subPicker is open) */}
          <div
            className={`${
              subPicker ? 'hidden md:flex' : 'flex'
            } flex-col flex-1 min-h-0 overflow-hidden`}
          >
            {/* 2. Compact AoH3 Ruler Strip + 3 Interactive Tiles (Religion, Gov, Trait) */}
            <div className="px-3 py-2 [@media(max-height:540px)_and_(orientation:landscape)]:px-2 [@media(max-height:540px)_and_(orientation:landscape)]:py-1 bg-[#120e0b] border-b border-[#c89d54]/25 flex items-center gap-2.5 [@media(max-height:540px)_and_(orientation:landscape)]:gap-1.5 shrink-0">
              <div className="relative w-14 h-14 [@media(max-height:540px)_and_(orientation:landscape)]:w-9 [@media(max-height:540px)_and_(orientation:landscape)]:h-9 rounded-xl [@media(max-height:540px)_and_(orientation:landscape)]:rounded-lg overflow-hidden border-2 [@media(max-height:540px)_and_(orientation:landscape)]:border border-[#c89d54]/65 bg-[#0c0906] shrink-0 shadow-md">
                {rulerPortrait && (
                  <img
                    src={rulerPortrait.src}
                    alt={ruler.name}
                    className={`w-full h-full object-cover ${rulerPortrait.imageClassName || ''}`}
                    style={{ objectPosition: rulerPortrait.objectPosition }}
                  />
                )}
              </div>

              <div className="min-w-0 flex-1 space-y-1 [@media(max-height:540px)_and_(orientation:landscape)]:space-y-0.5">
                <div className="flex items-center justify-between gap-1.5">
                  <div className="text-xs [@media(max-height:540px)_and_(orientation:landscape)]:text-[11px] font-display font-bold text-[#fbf4e4] truncate">
                    <span className="text-[#e0b86e]">{ruler.title}</span>{' '}
                    {ruler.name}
                  </div>
                  <span className="text-[10px] [@media(max-height:540px)_and_(orientation:landscape)]:text-[9px] font-mono-num text-[#b8a990] shrink-0">
                    {rulerAge} Yaş
                    {heir ? ` · ${heir.name.split(' ')[0]}` : ''}
                  </span>
                </div>

                {/* 3 AoH3 Clickable Tiles: Religion | Government | Ruler Modifier */}
                <div className="grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    data-testid="council-tile-religion"
                    onClick={() => {
                      sound.playClick();
                      setSubPicker((cur) =>
                        cur?.kind === 'RELIGION' ? null : { kind: 'RELIGION' }
                      );
                    }}
                    className={`min-h-[36px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[26px] px-1.5 py-1 [@media(max-height:540px)_and_(orientation:landscape)]:py-0.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      subPicker?.kind === 'RELIGION'
                        ? 'bg-[#271e14] border-[#e0b86e]'
                        : 'bg-[#19140e] hover:bg-[#231b13] border-[#c89d54]/30'
                    }`}
                  >
                    <div className="text-[9px] text-[#a79982] leading-none [@media(max-height:540px)_and_(orientation:landscape)]:hidden">
                      Din
                    </div>
                    <div className="text-[10.5px] [@media(max-height:540px)_and_(orientation:landscape)]:text-[9.5px] font-bold text-[#fbf4e4] truncate mt-0.5 [@media(max-height:540px)_and_(orientation:landscape)]:mt-0 inline-flex items-center gap-1 max-w-full">
                      <ReligionSvg religionId={stateReligionId} className="w-3 h-3 text-[#e0b86e] shrink-0" />
                      <span className="truncate">{stateReligion.name}</span>
                    </div>
                  </button>

                  <button
                    type="button"
                    data-testid="council-tile-government"
                    onClick={() => {
                      sound.playClick();
                      setSubPicker((cur) =>
                        cur?.kind === 'GOVERNMENT'
                          ? null
                          : { kind: 'GOVERNMENT' }
                      );
                    }}
                    className={`min-h-[36px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[26px] px-1.5 py-1 [@media(max-height:540px)_and_(orientation:landscape)]:py-0.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      subPicker?.kind === 'GOVERNMENT'
                        ? 'bg-[#271e14] border-[#e0b86e]'
                        : 'bg-[#19140e] hover:bg-[#231b13] border-[#c89d54]/30'
                    }`}
                  >
                    <div className="text-[9px] text-[#a79982] leading-none [@media(max-height:540px)_and_(orientation:landscape)]:hidden">
                      Hükümet
                    </div>
                    <div className="text-[10.5px] [@media(max-height:540px)_and_(orientation:landscape)]:text-[9.5px] font-bold text-[#fbf4e4] truncate mt-0.5 [@media(max-height:540px)_and_(orientation:landscape)]:mt-0">
                      {currentIdeology?.name || 'Monarşi'}
                    </div>
                  </button>

                  <div className="min-h-[36px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[26px] px-1.5 py-1 [@media(max-height:540px)_and_(orientation:landscape)]:py-0.5 rounded-lg bg-[#19140e] border border-[#c89d54]/25 flex flex-col justify-center">
                    <div className="text-[9px] text-[#a79982] leading-none truncate [@media(max-height:540px)_and_(orientation:landscape)]:hidden">
                      {rulerTraitDef.name}
                    </div>
                    <div className="text-[10.5px] [@media(max-height:540px)_and_(orientation:landscape)]:text-[9.5px] font-mono-num font-bold text-emerald-300 truncate mt-0.5 [@media(max-height:540px)_and_(orientation:landscape)]:mt-0">
                      {rulerTraitSummary}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* 2B. Pure Visual Painted-Emblem National Stat Strip (Hidden on short landscape phones where the top HUD already shows all 6 stats!) */}
            <div className="px-2.5 py-1.5 bg-[#100c08] border-b border-[#c89d54]/25 shrink-0 [@media(max-height:540px)_and_(orientation:landscape)]:hidden">
              <AoH3StatEmblemStrip
                items={councilStatItems}
                compact
                testId="council-stat-emblem-strip"
              />
            </div>

            {/* 3. AoH3 3-Tab Switch + 4-Icon Quick Launcher Bar */}
            <div className="px-2.5 py-1.5 [@media(max-height:540px)_and_(orientation:landscape)]:px-2 [@media(max-height:540px)_and_(orientation:landscape)]:py-1 bg-[#17120d] border-b border-[#c89d54]/25 flex items-center justify-between gap-1.5 shrink-0">
              <div
                role="tablist"
                className="grid grid-cols-3 gap-1 bg-[#0f0c09] p-0.5 rounded-xl border border-[#c89d54]/25 flex-1"
              >
                {(
                  [
                    {
                      id: 'COUNCIL' as const,
                      label: 'Konsey',
                      testId: 'council-tab-advisors',
                    },
                    {
                      id: 'INVESTMENTS' as const,
                      label: 'Yatırımlar',
                      testId: 'council-tab-investments',
                    },
                    {
                      id: 'MORE' as const,
                      label: `Diğer${vassals.length ? ` (${vassals.length})` : ''}`,
                      testId: 'council-tab-more',
                    },
                  ] as const
                ).map((t) => {
                  const active = activeTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      data-testid={t.testId}
                      onClick={() => {
                        sound.playClick();
                        setActiveTab(t.id);
                      }}
                      className={`min-h-[34px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[26px] px-2 [@media(max-height:540px)_and_(orientation:landscape)]:px-1.5 py-1 [@media(max-height:540px)_and_(orientation:landscape)]:py-0.5 rounded-lg text-[11px] [@media(max-height:540px)_and_(orientation:landscape)]:text-[10px] font-bold transition-colors cursor-pointer truncate ${
                        active
                          ? 'bg-gradient-to-b from-[#d8ae64] to-[#b98c42] text-[#14100c] shadow'
                          : 'text-[#d8cbb5] hover:text-[#fbf4e4]'
                      }`}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>

              {/* AoH3 Mini Icon Toolbar (Tech, Legacy, Advantages, Reforms) */}
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  title={`Teknoloji Ağacı (${playerNation.unlockedTechs.length}/${totalTechNodes})`}
                  onClick={() => {
                    sound.playClick();
                    onClose();
                    onOpenTechTree();
                  }}
                  className="min-w-[34px] min-h-[34px] [@media(max-height:540px)_and_(orientation:landscape)]:min-w-[26px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[26px] rounded-lg bg-[#120e0a] hover:bg-[#251d14] border border-[#c89d54]/30 flex items-center justify-center cursor-pointer"
                >
                  <AoH3PaintedEmblem id="tech" size="xs" className="w-5 h-5 [@media(max-height:540px)_and_(orientation:landscape)]:w-4 [@media(max-height:540px)_and_(orientation:landscape)]:h-4" />
                </button>
                <button
                  type="button"
                  title="Medeniyet Mirası"
                  onClick={() => {
                    sound.playClick();
                    onClose();
                    onOpenLegacyModal();
                  }}
                  className="min-w-[34px] min-h-[34px] [@media(max-height:540px)_and_(orientation:landscape)]:min-w-[26px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[26px] rounded-lg bg-[#120e0a] hover:bg-[#251d14] border border-[#c89d54]/30 flex items-center justify-center cursor-pointer"
                >
                  <AoH3PaintedEmblem id="legacy" size="xs" className="w-5 h-5 [@media(max-height:540px)_and_(orientation:landscape)]:w-4 [@media(max-height:540px)_and_(orientation:landscape)]:h-4" />
                </button>
                <button
                  type="button"
                  title="Medeniyet Avantajları"
                  onClick={() => {
                    sound.playClick();
                    onClose();
                    onOpenAdvantages();
                  }}
                  className="relative min-w-[34px] min-h-[34px] [@media(max-height:540px)_and_(orientation:landscape)]:min-w-[26px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[26px] rounded-lg bg-[#120e0a] hover:bg-[#251d14] border border-[#c89d54]/30 flex items-center justify-center cursor-pointer"
                >
                  <AoH3PaintedEmblem id="advantages_crest" size="xs" className="w-5 h-5 [@media(max-height:540px)_and_(orientation:landscape)]:w-4 [@media(max-height:540px)_and_(orientation:landscape)]:h-4" />
                  {unspentAdvPoints > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[15px] h-[15px] px-0.5 rounded-full bg-amber-400 text-[#14100c] text-[9px] font-mono-num font-extrabold flex items-center justify-center">
                      {unspentAdvPoints}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  title="Yasalar ve Reformlar"
                  onClick={() => {
                    sound.playClick();
                    onClose();
                    onOpenReformsDrawer();
                  }}
                  className="min-w-[34px] min-h-[34px] [@media(max-height:540px)_and_(orientation:landscape)]:min-w-[26px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[26px] rounded-lg bg-[#120e0a] hover:bg-[#251d14] border border-[#c89d54]/30 flex items-center justify-center cursor-pointer"
                >
                  <AoH3PaintedEmblem id="reforms_edict" size="xs" className="w-5 h-5 [@media(max-height:540px)_and_(orientation:landscape)]:w-4 [@media(max-height:540px)_and_(orientation:landscape)]:h-4" />
                </button>
              </div>
            </div>

            {/* 4. Scrollable Tab Body (iOS/Android smooth touch scroll + overscroll-contain) */}
            <div className="p-2.5 [@media(max-height:540px)_and_(orientation:landscape)]:p-1.5 overflow-y-auto overscroll-contain flex-1 min-h-0 space-y-2 [@media(max-height:540px)_and_(orientation:landscape)]:space-y-1.5">
              {activeTab === 'COUNCIL' && (
                <>
                  {/* Live Gold & Legacy Micro-Bar */}
                  <div className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-[#110d0a] border border-[#c89d54]/20 text-[11px] font-mono-num">
                    <span className="text-[#e0b86e] font-bold">
                      {treasury.toLocaleString('tr-TR')} Altın
                    </span>
                    <span className="text-[#f3ead7] font-bold">
                      {availLegacy.toFixed(1)} Miras{' '}
                      <span className="text-emerald-300">
                        (+{legacyBreakdown.totalMonthlyLegacy.toFixed(1)}/ay)
                      </span>
                    </span>
                  </div>

                  {/* Aggressive Expansion (AE) & Coalition Risk Tracker (Visible in Portrait, Desktop & Landscape) */}
                  {(() => {
                    const aeScore = Math.min(
                      100,
                      Math.max(0, Math.round(playerNation.aggressiveExpansion || 0))
                    );
                    const isDanger = aeScore >= 75;
                    const isWarn = aeScore >= 45 && aeScore < 75;
                    return (
                      <div
                        data-testid="council-aggressive-expansion"
                        className={`px-2.5 py-1.5 rounded-lg border space-y-1 ${
                          isDanger
                            ? 'bg-rose-950/35 border-rose-500/45'
                            : isWarn
                            ? 'bg-amber-950/25 border-amber-500/35'
                            : 'bg-[#110d0a] border-[#c89d54]/20'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-bold text-[#f3ead7] inline-flex items-center gap-1.5">
                            <AoH3PaintedEmblem id="aggressive_threat" size="2xs" />
                            <span>Agresif Genişleme</span>
                          </span>
                          <div className="flex items-center gap-1.5 font-mono-num">
                            <span
                              className={`text-[10px] font-bold ${
                                isDanger
                                  ? 'text-rose-300'
                                  : isWarn
                                  ? 'text-amber-300'
                                  : 'text-emerald-300'
                              }`}
                            >
                              {aeScore >= 100
                                ? 'Koalisyon Aktif!'
                                : isDanger
                                ? 'Koalisyon Tehlikesi'
                                : isWarn
                                ? 'Gözlem Altında'
                                : 'Düşük Risk'}
                            </span>
                            <span className="font-extrabold text-[#fbf4e4]">
                              {aeScore}/100
                            </span>
                          </div>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-[#090705] border border-[#322920] overflow-hidden">
                          <div
                            className={`h-full transition-all duration-300 ${
                              isDanger
                                ? 'bg-rose-500'
                                : isWarn
                                ? 'bg-amber-400'
                                : 'bg-emerald-500'
                            }`}
                            style={{ width: `${aeScore}%` }}
                          />
                        </div>
                      </div>
                    );
                  })()}

                  {/* 4 Authentic AoH3 Court Advisor Slots */}
                  <div className="space-y-1.5">
                    {ADVISOR_SLOTS.map((slot) => {
                      const adv = playerNation.advisors?.[slot];
                      const slotTitle = getAdvisorSlotTitle(slot, gameMode);
                      const isPickerOpen =
                        subPicker?.kind === 'ADVISOR' &&
                        subPicker.slot === slot;

                      if (!adv) {
                        return (
                          <button
                            key={slot}
                            type="button"
                            data-testid={`council-slot-${slot.toLowerCase()}`}
                            onClick={() => {
                              sound.playClick();
                              setSubPicker({ kind: 'ADVISOR', slot });
                            }}
                            className={`w-full min-h-[56px] px-2.5 py-2 rounded-xl border text-left flex items-center justify-between gap-2.5 transition-colors cursor-pointer ${
                              isPickerOpen
                                ? 'bg-[#231b13] border-[#e0b86e]'
                                : 'bg-[#130f0c] hover:bg-[#1c1610] border-[#c89d54]/25'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-10 h-10 rounded-lg bg-[#0d0a07] border border-dashed border-[#c89d54]/40 flex items-center justify-center shrink-0">
                                <UserPlus className="w-4 h-4 text-[#c89d54]/80" />
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-display font-bold text-[#fbf4e4] flex items-center gap-1.5 truncate">
                                  {SLOT_ICON_MAP[slot]}
                                  <span className="truncate">{slotTitle}</span>
                                </div>
                                <div className="text-[10.5px] text-[#a79982] truncate">
                                  Koltuk boş — danışman atamak için dokunun
                                </div>
                              </div>
                            </div>

                            <span className="px-2.5 py-1 rounded-lg bg-[#221a12] border border-[#c89d54]/40 text-[10.5px] font-mono-num font-bold text-[#e0b86e] shrink-0">
                              {hireCost.goldCost}A · {hireCost.legacyCost}M
                            </span>
                          </button>
                        );
                      }

                      const b1 = formatAdvisorBonusLine(
                        adv.bonuses[0],
                        adv.skillLevel
                      );
                      const b2 = formatAdvisorBonusLine(
                        adv.bonuses[1],
                        adv.skillLevel
                      );
                      const promoteCost = computeAdvisorPromoteCost(
                        adv,
                        playerNation
                      );
                      const canPromote =
                        adv.skillLevel < maxAdvisorSkill &&
                        treasury >= promoteCost.goldCost &&
                        availLegacy >= promoteCost.legacyCost;
                      const advPortrait = resolveAdvisorPortraitAsset({
                        advisorId: adv.id,
                        slot,
                        portraitVariant: adv.portraitVariant,
                        culture: playerNation.primaryCulture,
                        religion: stateReligionId,
                        gameMode,
                        excludeSrc: rulerPortrait?.src,
                      });

                      return (
                        <div
                          key={slot}
                          data-testid={`council-slot-${slot.toLowerCase()}`}
                          className={`rounded-xl border px-2.5 py-2 flex items-center gap-2.5 transition-colors ${
                            isPickerOpen
                              ? 'bg-[#231b13] border-[#e0b86e]'
                              : 'bg-[#15100c] border-[#c89d54]/35'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              sound.playClick();
                              setSubPicker({ kind: 'ADVISOR', slot });
                            }}
                            title="Danışmanı değiştir veya azlet"
                            className="relative w-11 h-11 rounded-lg overflow-hidden border border-[#c89d54]/50 bg-[#0d0a07] shrink-0 cursor-pointer"
                          >
                            <img
                              src={advPortrait.src}
                              alt={adv.name}
                              className={`w-full h-full object-cover ${advPortrait.scaleClass}`}
                              style={{
                                objectPosition: advPortrait.objectPosition,
                                filter: advPortrait.filterStyle,
                              }}
                            />
                            <span className="absolute bottom-0 inset-x-0 bg-black/75 text-[9px] font-mono-num font-bold text-[#f0ca7d] text-center">
                              Sv.{adv.skillLevel}/{maxAdvisorSkill}
                            </span>
                          </button>

                          <div
                            onClick={() => {
                              sound.playClick();
                              setSubPicker({ kind: 'ADVISOR', slot });
                            }}
                            className="min-w-0 flex-1 cursor-pointer space-y-0.5"
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              {SLOT_ICON_MAP[slot]}
                              <span className="text-xs font-display font-bold text-[#fbf4e4] truncate">
                                {adv.name}
                              </span>
                            </div>
                            <div className="text-[10px] font-mono-num text-emerald-300 truncate">
                              {b1.label} {b1.valueText} · {b2.label}{' '}
                              {b2.valueText}
                            </div>
                          </div>

                          {adv.skillLevel < maxAdvisorSkill ? (
                            <button
                              type="button"
                              data-testid={`council-promote-${slot.toLowerCase()}`}
                              disabled={!canPromote}
                              onClick={() => onPromoteCourtAdvisor(slot)}
                              className={`min-h-[40px] px-2 py-1 rounded-lg text-right font-mono-num shrink-0 flex flex-col items-end justify-center leading-tight transition-colors ${
                                canPromote
                                  ? 'bg-gradient-to-b from-[#d8ae64] to-[#b98c42] text-[#14100c] border border-[#f0d394]/60 cursor-pointer'
                                  : 'bg-[#1c1712] text-[#7f7361] border border-[#352c22] cursor-not-allowed'
                              }`}
                            >
                              <span className="text-[10px] font-extrabold">
                                {promoteCost.goldCost}A·{promoteCost.legacyCost}M
                              </span>
                              <span className="text-[9.5px] font-sans font-bold inline-flex items-center gap-0.5">
                                <ArrowUpCircle className="w-2.5 h-2.5" />
                                Terfi
                              </span>
                            </button>
                          ) : (
                            <span className="px-2 py-1 rounded-lg bg-[#1e1812] border border-emerald-500/30 text-emerald-300 text-[10px] font-bold shrink-0">
                              Azami
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* AoH3 Battle Tactics Row */}
                  <div className="rounded-xl bg-[#120e0b] border border-[#c89d54]/25 p-2 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-display font-bold text-[#e0b86e] flex items-center gap-1.5">
                        <AoH3PaintedEmblem id="doctrine_seal" size="xs" />
                        <span>Muharebe Doktrini</span>
                      </span>
                      <span className="text-[10px] font-mono-num text-[#b8a990]">
                        {BATTLE_DOCTRINES[activeDoctrine].shortDesc}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {Object.values(BATTLE_DOCTRINES).map((doc) => {
                        const isSelected = activeDoctrine === doc.id;
                        return (
                          <button
                            key={doc.id}
                            type="button"
                            data-testid={`council-doctrine-${doc.id.toLowerCase()}`}
                            onClick={() => onSetBattleDoctrine(doc.id)}
                            className={`min-h-[36px] px-1.5 py-1 rounded-lg text-[10.5px] font-bold border transition-colors cursor-pointer truncate ${
                              isSelected
                                ? 'bg-[#2a2015] border-[#e0b86e] text-[#fbf4e4]'
                                : 'bg-[#17120d] hover:bg-[#211a12] border-[#c89d54]/25 text-[#b8a990]'
                            }`}
                          >
                            {doc.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Diplomatic Status & Treaties Board Directly Under Council */}
                  {diplomacySummary && (
                    <div
                      data-testid="council-diplomacy-overview"
                      className="rounded-xl bg-[#120e0b] border border-[#c89d54]/30 p-2.5 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 text-xs font-display font-bold text-[#e0b86e]">
                          <AoH3PaintedEmblem id="nav_diplomacy" size="xs" />
                          <span>Diplomatik Durum &amp; Antlaşmalar</span>
                        </div>
                        <div className="flex items-center gap-1">
                          {onOpenPlayerDiplomacyModal && (
                            <button
                              type="button"
                              data-testid="council-open-diplomacy-btn"
                              onClick={() => {
                                sound.playClick();
                                onClose();
                                onOpenPlayerDiplomacyModal();
                              }}
                              className="px-2 py-0.5 rounded-md bg-[#231b12] hover:bg-[#2f2418] border border-[#c89d54]/45 text-[10px] font-bold text-[#f0ca7d] cursor-pointer"
                            >
                              İlişki Ağı →
                            </button>
                          )}
                          {onOpenDiplomacyDrawer && (
                            <button
                              type="button"
                              data-testid="council-open-diplomacy-drawer-btn"
                              onClick={() => {
                                sound.playClick();
                                onClose();
                                onOpenDiplomacyDrawer();
                              }}
                              className="px-2 py-0.5 rounded-md bg-[#1a140e] hover:bg-[#271e14] border border-[#c89d54]/35 text-[10px] font-bold text-[#d8cbb5] cursor-pointer"
                            >
                              Diplomasi Listesi
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Diplomatic Quotas Strip */}
                      <div className="flex flex-wrap items-center justify-between gap-1.5 px-2 py-1 rounded-lg bg-[#18130e] border border-[#c89d54]/20 text-[10px] font-mono-num text-[#d8cbb5]">
                        <span>
                          Müttefik{' '}
                          <strong className="text-[#e0b86e]">
                            {diplomacySummary.pactCounts.activeAlliances}/
                            {diplomacySummary.quotas.maxAlliances}
                          </strong>
                        </span>
                        <span>·</span>
                        <span>
                          Savunma{' '}
                          <strong className="text-[#e0b86e]">
                            {diplomacySummary.defensivePacts.length}
                          </strong>
                        </span>
                        <span>·</span>
                        <span>
                          Ticaret{' '}
                          <strong className="text-[#e0b86e]">
                            {diplomacySummary.pactCounts.activeTradePacts}/
                            {diplomacySummary.quotas.maxTradePacts}
                          </strong>
                        </span>
                      </div>

                      {/* Overlord Banner if Player is a Vassal */}
                      {diplomacySummary.overlord && (
                        <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-[#1b1510] border border-[#caa15a]/45 text-[10.5px]">
                          <span className="font-bold text-[#e0b86e]">
                            Bağlı Olduğumuz Üst Devlet (Metbu):
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              sound.playClick();
                              onClose();
                              onInspectNation?.(diplomacySummary.overlord!.id);
                            }}
                            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#251d14] hover:bg-[#31261a] border border-[#caa15a]/40 text-[#fbf4e4] font-bold cursor-pointer"
                          >
                            <NationFlagCanvasBadge
                              nationId={diplomacySummary.overlord.id}
                              flagCode={diplomacySummary.overlord.flagCode}
                              color={diplomacySummary.overlord.color}
                              width={18}
                              height={12}
                            />
                            <span>
                              {cleanNationName(diplomacySummary.overlord.name)}
                            </span>
                          </button>
                        </div>
                      )}

                      {/* 11 Standard Diplomatic Categories + Conquered Nations */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {(
                          [
                            {
                              key: 'wars',
                              label: 'Savaşlar',
                              emblemId: 'war' as AoH3PaintedEmblemId,
                              emptyText: 'Aktif savaş yok',
                              colorClass:
                                'border-rose-500/50 bg-rose-950/35 hover:border-rose-400',
                              entries: diplomacySummary.activeWars,
                            },
                            {
                              key: 'offensive',
                              label: 'Müttefikler',
                              emblemId: 'offensive_pact' as AoH3PaintedEmblemId,
                              emptyText: 'Tam ittifak yok',
                              colorClass:
                                'border-[#caa15a]/50 bg-[#1b1510] hover:border-[#e0b86e]',
                              entries: diplomacySummary.offensiveAllies,
                            },
                            {
                              key: 'defensive',
                              label: 'Savunma Paktları',
                              emblemId: 'defensive_pact' as AoH3PaintedEmblemId,
                              emptyText: 'Savunma paktı yok',
                              colorClass:
                                'border-[#caa15a]/45 bg-[#1b1510] hover:border-[#e0b86e]',
                              entries: diplomacySummary.defensivePacts,
                            },
                            {
                              key: 'vassals',
                              label: 'Vasallar',
                              emblemId: 'vassal' as AoH3PaintedEmblemId,
                              emptyText: 'Bağlı vasal yok',
                              colorClass:
                                'border-[#caa15a]/50 bg-[#1b1510] hover:border-[#e0b86e]',
                              entries: diplomacySummary.vassals,
                            },
                            {
                              key: 'truce',
                              label: 'Barış Anlaşmaları',
                              emblemId: 'non_aggression' as AoH3PaintedEmblemId,
                              emptyText: 'Aktif ateşkes yok',
                              colorClass:
                                'border-[#caa15a]/40 bg-[#1b1510] hover:border-[#e0b86e]',
                              entries: diplomacySummary.activeTruces,
                            },
                            {
                              key: 'nap',
                              label: 'Saldırmazlık Paktları',
                              emblemId: 'non_aggression' as AoH3PaintedEmblemId,
                              emptyText: 'Saldırmazlık paktı yok',
                              colorClass:
                                'border-[#caa15a]/35 bg-[#1b1510] hover:border-[#e0b86e]',
                              entries: diplomacySummary.nonAggressionPacts,
                            },
                            {
                              key: 'access',
                              label: 'Askerî Geçiş Paktı',
                              emblemId: 'army' as AoH3PaintedEmblemId,
                              emptyText: 'Geçiş izni yok',
                              colorClass:
                                'border-[#caa15a]/35 bg-[#1b1510] hover:border-[#e0b86e]',
                              entries: diplomacySummary.militaryAccess,
                            },
                            {
                              key: 'trade',
                              label: 'Ticaret Anlaşmaları',
                              emblemId: 'trade' as AoH3PaintedEmblemId,
                              emptyText: 'Ticaret anlaşması yok',
                              colorClass:
                                'border-[#caa15a]/45 bg-[#1b1510] hover:border-[#e0b86e]',
                              entries: diplomacySummary.tradePartners,
                            },
                            {
                              key: 'friendly',
                              label: 'Dost Ülkeler (≥ +25)',
                              emblemId: 'non_aggression' as AoH3PaintedEmblemId,
                              emptyText: 'Dost ülke yok',
                              colorClass:
                                'border-emerald-500/40 bg-emerald-950/20 hover:border-emerald-400',
                              entries: diplomacySummary.friendlyNations,
                            },
                            {
                              key: 'hostile',
                              label: 'Düşmanlar (≤ -25)',
                              emblemId: 'war' as AoH3PaintedEmblemId,
                              emptyText: 'Hasım ülke yok',
                              colorClass:
                                'border-rose-500/40 bg-rose-950/25 hover:border-rose-400',
                              entries: diplomacySummary.hostileNations,
                            },
                            {
                              key: 'embargoes',
                              label: 'Ticaret Ambargoları',
                              emblemId: 'trade' as AoH3PaintedEmblemId,
                              emptyText: 'Aktif ambargo yok',
                              colorClass:
                                'border-rose-500/40 bg-rose-950/25 hover:border-rose-400',
                              entries: diplomacySummary.embargoes,
                            },
                          ] as const
                        ).map((grp) => (
                          <div
                            key={grp.key}
                            data-testid={`council-diplo-group-${grp.key}`}
                            className="rounded-lg bg-[#17120d] border border-[#c89d54]/20 p-2 space-y-1"
                          >
                            <div className="flex items-center justify-between gap-1 text-[10.5px] font-bold text-[#e2d6c1]">
                              <div className="flex items-center gap-1 min-w-0">
                                <AoH3PaintedEmblem id={grp.emblemId} size="2xs" />
                                <span className="truncate">{grp.label}</span>
                              </div>
                              <span className="font-mono-num text-[10px] text-[#9b8e78] shrink-0">
                                {grp.entries.length}
                              </span>
                            </div>

                            {grp.entries.length === 0 ? (
                              <div className="text-[10px] text-[#7f7361] italic">
                                {grp.emptyText}
                              </div>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {grp.entries.map((entry) => {
                                  const entryName = cleanNationName(
                                    entry.nation.name
                                  );
                                  const badgeText =
                                    grp.key === 'wars'
                                      ? `${
                                          (entry.warScore || 0) > 0
                                            ? `+${entry.warScore}`
                                            : entry.warScore || 0
                                        }%`
                                      : grp.key === 'truce' &&
                                        entry.truceDaysRemaining
                                      ? formatRemainingDurationShort(
                                          entry.truceDaysRemaining
                                        )
                                      : grp.key === 'friendly' ||
                                        grp.key === 'hostile'
                                      ? `${
                                          entry.relationScore > 0
                                            ? `+${entry.relationScore}`
                                            : entry.relationScore
                                        }`
                                      : grp.key === 'embargoes'
                                      ? entry.embargoDirection === 'MUTUAL'
                                        ? 'Karşılıklı'
                                        : entry.embargoDirection === 'OUTGOING'
                                        ? 'Giden'
                                        : 'Gelen'
                                      : entry.allianceDaysRemaining
                                      ? formatRemainingDurationShort(
                                          entry.allianceDaysRemaining
                                        )
                                      : null;
                                  return (
                                    <button
                                      key={entry.nation.id}
                                      type="button"
                                      data-testid={`council-diplo-flag-${grp.key}-${entry.nation.id}`}
                                      title={`${entryName}${
                                        badgeText ? ` · ${badgeText}` : ''
                                      }`}
                                      onClick={() => {
                                        sound.playClick();
                                        onClose();
                                        if (
                                          grp.key === 'wars' &&
                                          entry.warId &&
                                          onOpenWarModal
                                        ) {
                                          onOpenWarModal(entry.warId);
                                        } else {
                                          onInspectNation?.(entry.nation.id);
                                        }
                                      }}
                                      className={`px-1 py-0.5 rounded-md border flex items-center gap-1 transition-transform hover:scale-105 cursor-pointer ${grp.colorClass}`}
                                    >
                                      <NationFlagCanvasBadge
                                        nationId={entry.nation.id}
                                        flagCode={entry.nation.flagCode}
                                        color={entry.nation.color}
                                        width={22}
                                        height={14}
                                      />
                                      {badgeText && (
                                        <span className="text-[9px] font-mono-num font-bold text-[#f3ead7]">
                                          {badgeText}
                                        </span>
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        ))}

                        {/* 12th Category: Conquered & Annexed Nations */}
                        <div
                          data-testid="council-diplo-group-conquered"
                          className="rounded-lg bg-[#17120d] border border-[#c89d54]/20 p-2 space-y-1"
                        >
                          <div className="flex items-center justify-between gap-1 text-[10.5px] font-bold text-[#e2d6c1]">
                            <div className="flex items-center gap-1 min-w-0">
                              <AoH3PaintedEmblem id="vassal" size="2xs" />
                              <span className="truncate">
                                Fethedilen Devletler
                              </span>
                            </div>
                            <span className="font-mono-num text-[10px] text-[#9b8e78] shrink-0">
                              {diplomacySummary.conqueredNations.length}
                            </span>
                          </div>
                          {diplomacySummary.conqueredNations.length === 0 ? (
                            <div className="text-[10px] text-[#7f7361] italic">
                              Henüz fethedilen devlet yok
                            </div>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {diplomacySummary.conqueredNations.map((item) => (
                                <div
                                  key={item.nation.id}
                                  title={`${cleanNationName(item.nation.name)} · ${
                                    item.isEliminated
                                      ? `İlhak (${item.capturedProvinceCount} eyalet)`
                                      : `+${item.capturedProvinceCount} eyalet`
                                  }`}
                                  className="px-1 py-0.5 rounded-md border border-[#caa15a]/35 bg-[#1b1510] flex items-center gap-1"
                                >
                                  <NationFlagCanvasBadge
                                    nationId={item.nation.id}
                                    flagCode={item.nation.flagCode}
                                    color={item.nation.color}
                                    width={22}
                                    height={14}
                                  />
                                  <span className="text-[9px] font-mono-num font-bold text-[#e0b86e]">
                                    +{item.capturedProvinceCount}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}

              {activeTab === 'INVESTMENTS' && (
                <NationPermanentInvestmentsTab
                  nation={playerNation}
                  territories={territories}
                  monthlyLegacyGain={legacyBreakdown.totalMonthlyLegacy}
                  crimeGoldLoss={playerEconomy?.crimeGoldLoss}
                  capitalName={
                    capitalTerritory
                      ? cleanProvinceName(capitalTerritory.name)
                      : undefined
                  }
                  capitalLevel={techMetrics.capitalLevel}
                  compactLayout
                  onUpgradeNationalTaxInfrastructure={
                    onUpgradeNationalTaxInfrastructure
                  }
                  onInvestInResearchAcademy={onInvestInResearchAcademy}
                  onInvestInMilitaryAcademy={onInvestInMilitaryAcademy}
                  onInvestInLogisticsMobilization={
                    onInvestInLogisticsMobilization
                  }
                  onInvestInCapitalDevelopment={onInvestInCapitalDevelopment}
                  onInvestInJusticePalace={onInvestInJusticePalace}
                  onOpenLegacyModal={() => {
                    onClose();
                    onOpenLegacyModal();
                  }}
                />
              )}

              {activeTab === 'MORE' && (
                <div className="space-y-2">
                  {/* Formable Civilizations Direct Shortcut (AoH3 Flag Menu) */}
                  {onOpenFormableCivilizations && (
                    <button
                      type="button"
                      data-testid="council-open-formables-btn"
                      onClick={() => {
                        sound.playClick();
                        onOpenFormableCivilizations();
                      }}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-gradient-to-r from-[#261d12] to-[#1a140d] hover:from-[#322618] hover:to-[#241b11] border border-[#e0b86e]/60 flex items-center justify-between gap-2 text-left cursor-pointer shadow"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-display font-bold text-[#f6ecd7] flex items-center gap-1.5">
                          <Crown className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
                          <span>Şekillendirilebilir Medeniyetler</span>
                        </div>
                        <div className="text-[10.5px] text-[#d5b374] truncate">
                          Tarihî imparatorluk sınırlarını haritada gör, bayrak ve kimliğini dönüştür
                        </div>
                      </div>
                      <Sparkles className="w-4 h-4 text-[#e0b86e] shrink-0" />
                    </button>
                  )}

                  {/* Capital Quick Focus */}
                  {capitalTerritory && onFocusTerritory && (
                    <button
                      type="button"
                      onClick={() => {
                        sound.playClick();
                        onFocusTerritory(capitalTerritory.id);
                      }}
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#18120c] hover:bg-[#221a12] border border-[#c89d54]/40 flex items-center justify-between gap-2 text-left cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#fbf4e4] truncate">
                          Başkent: {cleanProvinceName(capitalTerritory.name)} (Sv.
                          {techMetrics.capitalLevel})
                        </div>
                        <div className="text-[10.5px] text-[#c89d54] truncate">
                          Haritada başkente odaklan ve imar durumunu aç
                        </div>
                      </div>
                      <AoH3PaintedEmblem id="nav_province" size="sm" />
                    </button>
                  )}

                  {/* Vassals List */}
                  <div className="rounded-xl bg-[#130f0c] border border-[#c89d54]/25 p-2.5 space-y-1.5">
                    <div className="text-xs font-display font-bold text-[#e0b86e] flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5">
                        <AoH3PaintedEmblem id="vassal" size="2xs" />
                        <span>Bağlı Vasallar</span>
                      </span>
                      <span className="font-mono-num text-[11px] text-[#b8a990]">
                        {vassals.length} Devlet
                      </span>
                    </div>
                    {vassals.length === 0 ? (
                      <div className="text-[11px] text-[#9b8e78]">
                        Henüz haraçgüzar vasal devletiniz bulunmuyor.
                      </div>
                    ) : (
                      <div className="space-y-1">
                        {vassals.map((v) => (
                          <div
                            key={v.id}
                            className="px-2 py-1.5 rounded-lg bg-[#1a140e] border border-[#c89d54]/20 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <NationFlagCanvasBadge
                                nationId={v.id}
                                flagCode={v.flagCode}
                                color={v.color}
                                width={20}
                                height={14}
                              />
                              <span className="font-bold text-[#fbf4e4] truncate">
                                {v.name}
                              </span>
                            </div>
                            <span className="text-[10.5px] font-mono-num text-emerald-300 shrink-0">
                              Haraç %20
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Quick Reforms Enactment */}
                  <div className="rounded-xl bg-[#130f0c] border border-[#c89d54]/25 p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-display font-bold text-[#e0b86e] inline-flex items-center gap-1.5">
                        <AoH3PaintedEmblem id="reforms_edict" size="2xs" />
                        <span>Devlet Fermanları &amp; Yasalar</span>
                      </span>
                      <span className="text-[10.5px] font-mono-num text-[#b8a990]">
                        {(playerNation.enactedReforms || []).length}/
                        {modeReforms.length}
                      </span>
                    </div>
                    <div className="space-y-1">
                      {modeReforms.slice(0, 4).map((ref) => {
                        const enacted = (
                          playerNation.enactedReforms || []
                        ).includes(ref.id);
                        const canAfford =
                          !enacted &&
                          treasury >= ref.costGold &&
                          playerNation.researchPoints >= ref.costResearch;
                        return (
                          <div
                            key={ref.id}
                            className="px-2 py-1.5 rounded-lg bg-[#19140e] border border-[#c89d54]/20 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="text-[11px] font-bold text-[#fbf4e4] truncate">
                                {ref.name}
                              </div>
                              <div className="text-[10px] text-[#c89d54] truncate">
                                {ref.effectLabel}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={!canAfford}
                              onClick={() => onEnactReform(ref.id)}
                              className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[10.5px] font-mono-num font-bold shrink-0 ${
                                enacted
                                  ? 'bg-[#221b13] text-emerald-300 border border-emerald-500/30'
                                  : canAfford
                                  ? 'bg-gradient-to-b from-[#d8ae64] to-[#b98c42] text-[#14100c] cursor-pointer'
                                  : 'bg-[#14100c] text-[#7c6f5c] border border-[#2f261d]'
                              }`}
                            >
                              {enacted
                                ? 'Aktif'
                                : `${ref.costGold}A · ${ref.costResearch}B`}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Historical Rise Eras */}
                  {getRiseErasForNation(playerNation.id).length > 0 && (
                    <div className="rounded-xl bg-[#130f0c] border border-[#c89d54]/25 p-2.5 space-y-1.5">
                      <div className="text-xs font-display font-bold text-[#e0b86e] inline-flex items-center gap-1.5">
                        <AoH3PaintedEmblem id="trophy_rank" size="2xs" />
                        <span>Tarihî Yükseliş Hedefleri</span>
                      </div>
                      {getRiseErasForNation(playerNation.id)
                        .slice(0, 2)
                        .map((emp) => {
                          const completed =
                            playerNation.formedEmpireId === emp.id ||
                            (playerNation.completedRiseEraIds || []).includes(
                              emp.id
                            );
                          const prereqOk =
                            !emp.prerequisiteEmpireId ||
                            (playerNation.completedRiseEraIds || []).includes(
                              emp.prerequisiteEmpireId
                            ) ||
                            playerNation.formedEmpireId ===
                              emp.prerequisiteEmpireId;
                          const prereqTitle = emp.prerequisiteEmpireId
                            ? FORMABLE_EMPIRES.find(
                                (e) => e.id === emp.prerequisiteEmpireId
                              )?.name
                            : null;
                          const reqTechs = emp.requiredTechCount ?? 0;
                          const reqStability = emp.requiredStability ?? 0;
                          const reqIds = emp.requiredTerritoryIds ?? [];
                          const hasAllKeyCities = reqIds.every((tid) => {
                            const t = territories[tid];
                            return t && t.ownerId === playerNation.id && !t.isOccupied;
                          });
                          const canForm =
                            !completed &&
                            prereqOk &&
                            ownedTerritories.length >= emp.requiredProvinces &&
                            playerNation.unlockedTechs.length >= reqTechs &&
                            (reqStability <= 0 || playerNation.stability >= reqStability) &&
                            treasury >= (emp.goldCost ?? 0) &&
                            hasAllKeyCities;
                          return (
                            <div
                              key={emp.id}
                              className="px-2 py-1.5 rounded-lg bg-[#19140e] border border-[#c89d54]/20 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="text-[11px] font-bold text-[#fbf4e4] truncate">
                                  {emp.name}
                                </div>
                                <div className="text-[10px] text-[#b8a990] truncate">
                                  {prereqTitle && !prereqOk
                                    ? `Ön Şart: ${prereqTitle}`
                                    : `${ownedTerritories.length}/${emp.requiredProvinces} Eyalet`}
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={!canForm}
                                onClick={() => onFormEmpire(emp.id)}
                                className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[10.5px] font-bold shrink-0 ${
                                  completed
                                    ? 'bg-[#221b13] text-emerald-300 border border-emerald-500/30'
                                    : canForm
                                    ? 'bg-gradient-to-b from-[#d8ae64] to-[#b98c42] text-[#14100c] cursor-pointer'
                                    : 'bg-[#14100c] text-[#7c6f5c] border border-[#2f261d]'
                                }`}
                              >
                                {completed ? 'Tamam' : 'İlan Et'}
                              </button>
                            </div>
                          );
                        })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Desktop & Wide-Tablet Adjacent AoH3 Sub-Picker Card (Opens Right Next to Council!) */}
        {subPicker && (
          <aside className="hidden md:flex pointer-events-auto w-[315px] max-h-[calc(100dvh-4rem-env(safe-area-inset-bottom,0px))] [@media(max-height:540px)_and_(orientation:landscape)]:max-h-[calc(100dvh-3rem-env(safe-area-inset-bottom,0px))] rounded-2xl bg-[#16120e]/98 border border-[#c89d54]/55 shadow-[0_20px_55px_rgba(0,0,0,0.85)] flex-col overflow-hidden">
            {renderSubPickerBody()}
          </aside>
        )}
      </div>
    </div>
  );
};
