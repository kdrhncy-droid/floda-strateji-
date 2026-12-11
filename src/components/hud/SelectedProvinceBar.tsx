import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import {
  RESOURCE_INFO,
  getArmyGenerationInfo,
  getNationModernizedTier,
} from '../../data/world2026Data';
import { computeVisibleTerritoryIds } from '../../engine/fogOfWarEngine';
import { TERRAIN_INFO } from '../../engine/core/terrainAndRulerHelpers';
import {
  calculateProvinceDevelopment,
  getOrCreateRelation,
  isAtWar,
  NationEconomyBreakdown,
} from '../../engine/simulationEngine';
import { computeProvinceSupplyContribution } from '../../engine/nationalSupplyEngine';
import {
  computeSupplyMoraleAndCombatPenalty,
  getTerritorySupplyGraceDays,
} from '../../engine/supplyLineEngine';
import { getProvinceWeather } from '../../engine/seasonalWeatherEngine';
import { getProvinceStraitBadge } from '../../engine/straitsAndTradeEngine';
import {
  ActiveBattle,
  ActiveWar,
  DiplomaticRelation,
  GameModeId,
  Nation,
  Territory,
  UnitType,
} from '../../types/game';
import {
  BatchRecruitScope,
  BatchRecruitUnitMode,
  NUCLEAR_STRIKE_GOLD_COST,
} from '../../engine/empireAndArmyActions';
import {
  MIN_MARCH_TROOPS,
  computeSendableTroops,
} from '../../engine/actions/armyMovementActions';
import { getStationedArmyForOwner } from '../../engine/core/stationedArmyHelpers';
import {
  getOwnerStationedStacks,
  getProvinceOwnArmies,
} from '../../engine/core/separateArmiesHelpers';
import { estimateProvinceEconomyInvestmentRoi } from '../../engine/core/economyInvestmentRoi';
import { getNationLegacyPoints } from '../../engine/civilizationLegacyEngine';
import { NationFlagCanvasBadge } from '../../map/nationFlagRenderer';
import {
  cleanNationName,
  cleanProvinceName,
  formatTroopsShort,
} from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';
import {
  AoH3GlyphSvg,
  ResourceSvg,
  TerrainPanoramaSvg,
} from '../illustrations/AoH3Illustrations';
import { AoH3PaintedEmblem } from '../common/AoH3PaintedEmblem';
import { UnitEraArtworkThumb } from '../drawers/UnitEraArtworkThumb';
import { ProvinceQuickRecruitCard } from './ProvinceQuickRecruitCard';
import { FrontierColonizationCard } from './FrontierColonizationCard';
import { useGameStore } from '../../store/useGameStore';
import {
  isTutorialHighlightTarget,
  useGuidedTutorialState,
} from '../../hooks/useGuidedTutorial';

interface SelectedProvinceBarProps {
  territory: Territory;
  playerNationId: string;
  playerEconomy?: NationEconomyBreakdown;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  battles?: ActiveBattle[];
  tick?: number;
  gameMode: GameModeId;
  fogOfWarEnabled: boolean;
  armyOrderSourceId: string | null;
  selectedArmyStackId?: string | null;
  moveRatio: number;
  onSetMoveRatio: (ratio: number) => void;
  onSelectArmyStack?: (stackId: string | null) => void;
  onStartArmyOrder: (territoryId: string | null) => void;
  onQuickRecruitInfantry: (territoryId: string) => void;
  onRecruitUnit?: (
    territoryId: string,
    unitType: UnitType,
    amount: number,
    goldCost: number
  ) => void;
  onBatchRecruitUnits?: (
    scope: BatchRecruitScope,
    unitMode?: BatchRecruitUnitMode,
    territoryId?: string,
    roundsPerCity?: number
  ) => void;
  onAssimilateTerritory?: (territoryId: string) => void;
  onInvestInProvinceEconomy?: (territoryId?: string) => void;
  onMergeArmies?: (territoryId: string) => void;
  onMergeProvinceArmies?: (territoryId: string) => void;
  onSplitProvinceArmy?: (
    territoryId: string,
    armyStackId?: string | null
  ) => void;
  onGatherAllArmies?: (territoryId: string, moveRatio?: number) => void;
  onDisbandArmy?: (territoryId: string, ratio: 0.5 | 1) => void;
  onLaunchNuclearStrike?: (territoryId: string) => void;
  onSelectTerritory: (territoryId: string) => void;
  onOpenFullDrawer: () => void;
  onInspectNation?: (nationId: string) => void;
  onOpenBattleOverview?: () => void;
  onClear: () => void;
}

export const SelectedProvinceBar: React.FC<SelectedProvinceBarProps> = ({
  territory,
  playerNationId,
  playerEconomy,
  nations,
  territories,
  relations,
  wars,
  battles = [],
  tick = 0,
  gameMode,
  fogOfWarEnabled,
  armyOrderSourceId,
  selectedArmyStackId = null,
  moveRatio,
  onSetMoveRatio,
  onSelectArmyStack,
  onStartArmyOrder,
  onQuickRecruitInfantry,
  onRecruitUnit,
  onBatchRecruitUnits,
  onAssimilateTerritory,
  onInvestInProvinceEconomy,
  onMergeArmies,
  onMergeProvinceArmies,
  onSplitProvinceArmy,
  onGatherAllArmies,
  onDisbandArmy,
  onLaunchNuclearStrike,
  onSelectTerritory,
  onOpenFullDrawer,
  onInspectNation,
  onOpenBattleOverview,
  onClear,
}) => {
  const tutorialState = useGuidedTutorialState();
  const isSpectatorMode = useGameStore((s) => s.isSpectatorMode);
  const [splitOpen, setSplitOpen] = useState(false);
  const [disbandOpen, setDisbandOpen] = useState(false);
  const [recruitOpen, setRecruitOpen] = useState(false);
  const [quickUnitType, setQuickUnitType] = useState<UnitType>('infantry');

  useEffect(() => {
    setSplitOpen(false);
    setDisbandOpen(false);
  }, [territory.id]);

  const visibleIds = useMemo(
    () =>
      computeVisibleTerritoryIds(
        territories,
        nations,
        relations,
        [],
        [],
        playerNationId
      ),
    [territories, nations, relations, playerNationId]
  );

  // Owned provinces list for 1-tap mobile cycling (< / >)
  const ownedTerritoryIds = useMemo(
    () =>
      Object.values(territories)
        .filter((t) => t.ownerId === playerNationId)
        .sort((a, b) => b.garrison - a.garrison)
        .map((t) => t.id),
    [territories, playerNationId]
  );

  const isUnclaimedFrontier = Boolean(
    territory.isUnclaimed || territory.ownerId === 'UNCLAIMED'
  );
  const owner =
    nations[territory.ownerId] ||
    (isUnclaimedFrontier && nations[playerNationId]
      ? {
          ...nations[playerNationId],
          id: 'UNCLAIMED',
          name: territory.isUnexplored
            ? 'Keşfedilmemiş Topraklar'
            : 'Sahipsiz Topraklar',
          color: territory.isUnexplored ? '#3a3022' : '#635847',
        }
      : undefined);
  if (!owner) return null;

  const isPlayerOwned = !isSpectatorMode && territory.ownerId === playerNationId;
  const hasIntel =
    isSpectatorMode || isPlayerOwned || !fogOfWarEnabled || visibleIds.has(territory.id);
  const atWar =
    !isSpectatorMode && !isPlayerOwned && Boolean(isAtWar(wars, playerNationId, owner.id));
  const rel = !isSpectatorMode && !isPlayerOwned
    ? getOrCreateRelation(relations, playerNationId, owner.id)
    : null;
  const isAllied = Boolean(rel?.isAllied || rel?.allianceType);

  const cycleOwnedProvince = (dir: -1 | 1) => {
    if (ownedTerritoryIds.length === 0) return;
    sound.playSelectTerritory();
    const idx = ownedTerritoryIds.indexOf(territory.id);
    if (idx === -1) {
      onSelectTerritory(ownedTerritoryIds[0]);
      return;
    }
    const nextIdx =
      (idx + dir + ownedTerritoryIds.length) % ownedTerritoryIds.length;
    onSelectTerritory(ownedTerritoryIds[nextIdx]);
  };

  const cleanName = cleanProvinceName(territory.name);
  const cleanOwnerName = cleanNationName(owner.name);
  const titleText = cleanName;
  const terrainMeta =
    TERRAIN_INFO[territory.terrain || 'OVA'] || TERRAIN_INFO.OVA;
  const resMeta = RESOURCE_INFO[territory.resource] || RESOURCE_INFO.TAHIL;
  const dev = calculateProvinceDevelopment(territory, owner);
  const quickEconInvest =
    isPlayerOwned && onInvestInProvinceEconomy
      ? estimateProvinceEconomyInvestmentRoi(territory, owner, territories)
      : null;
  const quickEconCapped = Boolean(
    territory.isOccupied ||
      (quickEconInvest && quickEconInvest.currentInvested >= quickEconInvest.maxCap)
  );
  const canQuickEconInvest = Boolean(
    quickEconInvest &&
      !quickEconCapped &&
      owner.treasury >= quickEconInvest.goldCost &&
      getNationLegacyPoints(owner) >= quickEconInvest.legacyCost
  );
  const straitBadge = getProvinceStraitBadge(territory.id, territories, wars);
  const isOrderActive = armyOrderSourceId === territory.id;
  const isUnderCombat =
    battles.some((b) => b.territoryId === territory.id) ||
    Boolean(territory.siege);
  const sendableTroops = computeSendableTroops(territory.garrison);

  const infK = (
    (territory.units?.infantry ?? territory.garrison) / 1000
  ).toFixed(1);
  const armK = ((territory.units?.armor ?? 0) / 1000).toFixed(1);
  const airK = ((territory.units?.airDrone ?? 0) / 1000).toFixed(1);
  const armyGen = getArmyGenerationInfo(
    gameMode,
    getNationModernizedTier(owner)
  );
  const provinceWeather = getProvinceWeather(territory, tick, gameMode);
  const nationalSupply = isPlayerOwned ? playerEconomy?.nationalSupply : undefined;
  const provSupplyContrib = computeProvinceSupplyContribution(territory, {
    isCapitalRoot:
      Boolean(territory.isCapital) &&
      !territory.isOccupied &&
      !territory.rebelHeld,
  }).rawTotal;
  const isSupplyConnected = nationalSupply
    ? nationalSupply.connectedProvinceIds.has(territory.id)
    : !territory.rebelHeld && !territory.isOccupied;
  const ownArmyStacks = useMemo(
    () => (isPlayerOwned ? getProvinceOwnArmies(territory) : []),
    [isPlayerOwned, territory]
  );
  const playerStationedStacks = useMemo(
    () =>
      !isPlayerOwned ? getOwnerStationedStacks(territory, playerNationId) : [],
    [isPlayerOwned, territory, playerNationId]
  );
  const selectablePlayerStacks = isPlayerOwned
    ? ownArmyStacks
    : playerStationedStacks;
  const activeSelectedStack = useMemo(
    () =>
      selectedArmyStackId
        ? selectablePlayerStacks.find((s) => s.id === selectedArmyStackId) || null
        : null,
    [selectablePlayerStacks, selectedArmyStackId]
  );
  const playerStationedArmy = !isPlayerOwned
    ? getStationedArmyForOwner(territory, playerNationId)
    : null;
  const stationedTroops = playerStationedArmy?.troops ?? 0;
  const effectiveSendable = activeSelectedStack
    ? computeSendableTroops(activeSelectedStack.troops)
    : isPlayerOwned
    ? sendableTroops
    : stationedTroops;
  const effectivePlannedSend = Math.min(
    effectiveSendable,
    Math.round(effectiveSendable * (Number.isFinite(moveRatio) ? moveRatio : 1))
  );

  const rawUnsuppliedDays = isPlayerOwned
    ? territory.unsuppliedDays || 0
    : playerStationedArmy
    ? playerStationedArmy.unsuppliedDays || 0
    : hasIntel
    ? territory.unsuppliedDays || 0
    : 0;
  const supplyGraceDays = getTerritorySupplyGraceDays(territory);
  const supplyStatusProfile =
    rawUnsuppliedDays > 0
      ? computeSupplyMoraleAndCombatPenalty(rawUnsuppliedDays, supplyGraceDays)
      : null;

  return (
    <div
      data-testid="selected-province-bar"
      className="hud-province-quickbar aoh3-quickbar absolute bottom-2.5 left-2.5 right-2.5 sm:right-auto sm:w-[432px] sm:max-w-[440px] z-20 rounded-2xl bg-[#14100c]/96 border border-[#caa15a]/50 shadow-2xl px-2.5 sm:px-3 py-2 flex flex-col gap-2"
    >
      {supplyStatusProfile && (
        <div
          data-testid="supply-line-warning-banner"
          className={`flex items-center justify-between gap-2 px-2.5 py-1 rounded-xl border text-[11px] font-semibold ${
            supplyStatusProfile.status === 'STARVING'
              ? 'bg-rose-950/90 border-rose-500/60 text-rose-100'
              : 'bg-amber-950/85 border-amber-500/55 text-amber-100'
          }`}
        >
          <span className="truncate">
            {supplyStatusProfile.status === 'STARVING'
              ? `İkmal Çöktü (${supplyStatusProfile.unsuppliedDays}. gün) · Güç -%${Math.round(
                  (1 - supplyStatusProfile.combatMultiplier) * 100
                )}`
              : `İkmal Kesildi (${supplyStatusProfile.unsuppliedDays}/${supplyStatusProfile.graceDays} gün erzak toleransı)`}
          </span>
          <span className="font-mono-num text-[10px] shrink-0 opacity-90">
            Moral Tavanı %{supplyStatusProfile.moraleCap}
          </span>
        </div>
      )}
      {/* Direct Movement Prompt Banner (No Forced Percentage Split!) */}
      {isOrderActive && (
        <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[#1b1510]/95 border border-[#caa15a]/55 text-[11px]">
          <span className="font-bold text-[#f3ead7] truncate">
            {territory.isCoastal
              ? `Hedef şehre veya açık denize dokunun · %${Math.round(moveRatio * 100)} (${effectivePlannedSend.toLocaleString('tr-TR')} asker)`
              : `Hedef şehre dokunun · %${Math.round(moveRatio * 100)} (${effectivePlannedSend.toLocaleString('tr-TR')} asker)`}
          </span>
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onStartArmyOrder(null);
            }}
            className="px-2 py-0.5 rounded-lg bg-[#241c13] hover:bg-[#32271b] text-[#f3ead7] text-[10px] font-bold border border-[#caa15a]/35 whitespace-nowrap shrink-0"
          >
            İptal
          </button>
        </div>
      )}

      {/* Optional Split Ratio Strip ("Böl") */}
      {splitOpen && isPlayerOwned && (
        <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[#241c13]/95 border border-[#caa15a]/50 text-[11px]">
          <span className="font-bold text-[#f3ead7] truncate flex items-center gap-1">
            <AoH3GlyphSvg name="flag" className="w-3 h-3 text-[#e0b86e] shrink-0" />
            <span className="truncate">Bölünerek gönderilecek ordu oranı:</span>
          </span>
          <div className="flex items-center gap-1 shrink-0">
            {[0.25, 0.5, 0.75].map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => {
                  sound.playClick();
                  onSetMoveRatio(r);
                  setSplitOpen(false);
                  onStartArmyOrder(territory.id);
                }}
                className={`px-2 py-0.5 rounded-lg font-mono-num text-[10px] font-bold whitespace-nowrap shrink-0 transition-colors ${
                  Math.abs(moveRatio - r) < 0.05 && isOrderActive
                    ? 'bg-[#caa15a] text-[#14100c]'
                    : 'bg-[#14100c] text-[#e0b86e] hover:bg-[#caa15a] hover:text-[#14100c] border border-[#caa15a]/40'
                }`}
              >
                %{Math.round(r * 100)}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setSplitOpen(false)}
              className="px-2 py-0.5 rounded-lg bg-[#14100c] text-[#d8cbb5] text-[10px] font-bold border border-[#3a2f22] whitespace-nowrap shrink-0"
            >
              Vazgeç
            </button>
          </div>
        </div>
      )}

      {/* Safe Disband Confirmation Strip ("Asker Sil") */}
      {disbandOpen && isPlayerOwned && !isUnderCombat && (
        <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-rose-950/90 border border-rose-500/50 text-[11px]">
          <span className="font-bold text-rose-200 truncate flex items-center gap-1">
            <AoH3GlyphSvg name="shield" className="w-3 h-3 text-rose-300 shrink-0" />
            <span className="truncate">Terhis (%75 İnsan Gücü İadesi):</span>
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                onDisbandArmy?.(territory.id, 0.5);
                setDisbandOpen(false);
              }}
              className="px-2 py-0.5 rounded-lg bg-rose-600/80 hover:bg-rose-500 text-white text-[10px] font-bold whitespace-nowrap shrink-0"
            >
              %50 Sil
            </button>
            <button
              type="button"
              onClick={() => {
                onDisbandArmy?.(territory.id, 1);
                setDisbandOpen(false);
              }}
              className="px-2 py-0.5 rounded-lg bg-rose-700 hover:bg-rose-600 text-white text-[10px] font-bold whitespace-nowrap shrink-0"
            >
              Tamamını Sil
            </button>
            <button
              type="button"
              onClick={() => setDisbandOpen(false)}
              className="px-2 py-0.5 rounded-lg bg-[#14100c] text-[#d8cbb5] text-[10px] font-bold border border-[#3a2f22] whitespace-nowrap shrink-0"
            >
              Vazgeç
            </button>
          </div>
        </div>
      )}

      {/* AoH3 Tactical Province Recruitment & Mobilization HUD Card ("+Asker Bas") */}
      {recruitOpen && isPlayerOwned && (
        <ProvinceQuickRecruitCard
          territory={territory}
          pNation={nations[playerNationId] || owner}
          cleanName={cleanName}
          gameMode={gameMode}
          armyGen={armyGen}
          nationalSupply={nationalSupply}
          provSupplyContrib={provSupplyContrib}
          quickUnitType={quickUnitType}
          onSelectUnitType={setQuickUnitType}
          onQuickRecruitInfantry={onQuickRecruitInfantry}
          onRecruitUnit={onRecruitUnit}
          onBatchRecruitUnits={onBatchRecruitUnits}
          onClose={() => setRecruitOpen(false)}
        />
      )}

      <div className="hud-province-summary flex flex-col gap-2">
        {/* Top Row: Illustrated Terrain Badge + Province Title + Army Breakdown */}
        <div className="flex items-center justify-between gap-2 min-w-0">
          {/* Mobile 1-Tap Province Cycle Left */}
          {ownedTerritoryIds.length > 1 && (
            <button
              onClick={() => cycleOwnedProvince(-1)}
              title="Önceki Eyaletimiz / Ordumuz"
              className="w-7 h-9 rounded-xl bg-[#1b1510] hover:bg-[#2a2117] border border-[#3a2f22] flex items-center justify-center text-[#e0b86e] shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}

          {/* AoH3 1-Tap Country Flag -> Opens NationDiplomacyModal Immediately */}
          <button
            type="button"
            data-testid="province-bar-flag-btn"
            onClick={() => {
              sound.playClick();
              if (onInspectNation) {
                onInspectNation(owner.id);
              } else {
                onOpenFullDrawer();
              }
            }}
            title={`${cleanOwnerName} — Diplomasi & Ülke Kartını Aç`}
            aria-label={`${cleanOwnerName} ülke diplomasi ekranını aç`}
            className="rounded-xl p-1 bg-[#1b1510] hover:bg-[#2a2117] border border-[#caa15a]/55 hover:border-[#e0b86e] shadow flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <NationFlagCanvasBadge
              nationId={owner.id}
              flagCode={owner.flagCode}
              color={owner.color}
              width={32}
              height={22}
            />
          </button>

          <button
            onClick={() => {
              sound.playClick();
              onOpenFullDrawer();
            }}
            className="flex items-center gap-2.5 min-w-0 text-left flex-1 cursor-pointer"
          >
            {/* Painted Classical Terrain Crest */}
            <div className="hud-province-thumb relative w-14 h-11 rounded-xl overflow-hidden border border-[#caa15a]/55 shrink-0 shadow-md">
              <TerrainPanoramaSvg
                terrain={territory.terrain || 'OVA'}
                fortLevel={territory.buildings.fortress}
                isCapital={territory.isCapital}
                isCoastal={Boolean(territory.isCoastal)}
                winterFrozen={
                  provinceWeather.condition === 'MILD_WINTER' ||
                  provinceWeather.condition === 'SEVERE_WINTER'
                }
                compact
                className="w-full h-full"
              />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-xs sm:text-sm font-bold text-[#faf3e3] truncate min-w-0 flex items-center gap-1">
                  {territory.isCapital && (
                    <AoH3GlyphSvg name="star" className="w-3 h-3 text-[#e0b86e] shrink-0" />
                  )}
                  <span className="truncate">{titleText}</span>
                </span>
                {territory.rebelHeld ? (
                  <span
                    data-testid="province-bar-rebel-badge"
                    title="İsyancılar kontrolünde — ordu göndererek bastırın (savaş ilanı / barış gerekmez)"
                    className="px-1.5 py-0.5 rounded bg-rose-950/85 text-rose-100 border border-rose-500/60 shrink-0 inline-flex items-center gap-1 text-[9px] font-extrabold uppercase tracking-wide"
                  >
                    <AoH3GlyphSvg name="revolt" className="w-2.5 h-2.5 text-rose-300 shrink-0" />
                    <span>İsyan</span>
                  </span>
                ) : straitBadge ? (
                  <span className="px-1.5 py-0.5 rounded bg-[#caa15a]/15 text-[#e0b86e] border border-[#caa15a]/45 shrink-0 inline-flex items-center gap-1 text-[9px] font-extrabold">
                    <AoH3PaintedEmblem
                      id="strait_customs"
                      size="2xs"
                      className="w-3 h-3"
                      fallback={<AoH3GlyphSvg name="anchor" className="w-2.5 h-2.5 shrink-0" />}
                    />
                    <span>+{straitBadge.dailyTollShare}G</span>
                  </span>
                ) : isPlayerOwned ? (
                  (!territory.constructionQueue || territory.constructionQueue.length === 0) && (
                    <span className="hidden sm:inline-flex text-[9.5px] font-extrabold text-[#e0b86e] shrink-0 items-center gap-1">
                      <AoH3GlyphSvg name="shield" className="w-2.5 h-2.5 shrink-0" />
                      <span>Bizim</span>
                    </span>
                  )
                ) : atWar ? (
                  <span className="px-1.5 py-0.5 rounded bg-rose-500/25 text-rose-200 border border-rose-500/55 shrink-0 inline-flex items-center gap-1 text-[9px] font-extrabold">
                    <AoH3PaintedEmblem
                      id="war"
                      size="2xs"
                      className="w-3 h-3"
                      fallback={<AoH3GlyphSvg name="sword" className="w-2.5 h-2.5 shrink-0" />}
                    />
                    <span>Düşman</span>
                  </span>
                ) : isAllied ? (
                  <span className="inline-flex items-center gap-1 text-[9.5px] font-extrabold text-emerald-300 shrink-0">
                    <AoH3GlyphSvg name="handshake" className="w-2.5 h-2.5 shrink-0" />
                    <span>Müttefik</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[9.5px] font-semibold text-[#b8a990] shrink-0">
                    <AoH3GlyphSvg name="flag" className="w-2.5 h-2.5 shrink-0" />
                    <span>Tarafsız</span>
                  </span>
                )}
                {territory.isAssimilating && (
                  <span className="px-1.5 py-0.5 rounded bg-[#caa15a]/15 text-[#e0b86e] border border-[#caa15a]/45 shrink-0 inline-flex items-center gap-0.5 text-[9px] font-extrabold">
                    <AoH3GlyphSvg name="globe" className="w-2.5 h-2.5 shrink-0" />
                    <span>Asimile %{Math.round(territory.assimilation ?? 30)}</span>
                  </span>
                )}
                {territory.constructionQueue && territory.constructionQueue.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-[#caa15a]/15 text-[#e0b86e] border border-[#caa15a]/45 shrink-0 inline-flex items-center gap-1 text-[9px] font-extrabold whitespace-nowrap">
                    <AoH3PaintedEmblem
                      id="nav_construction"
                      size="2xs"
                      className="w-3 h-3"
                      fallback={<AoH3GlyphSvg name="hammer" className="w-2.5 h-2.5 shrink-0" />}
                    />
                    <span>İnşa ({Math.max(1, territory.constructionQueue[0].totalDays - territory.constructionQueue[0].progressDays)}g)</span>
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] text-[#d8cbb5] mt-0.5 font-mono-num">
                <span className="text-[#c9b99c] truncate max-w-[110px] font-sans font-semibold">
                  {cleanOwnerName}
                </span>
                <span
                  className={`font-bold shrink-0 inline-flex items-center gap-1 ${
                    isPlayerOwned
                      ? 'text-[#f0cb75]'
                      : atWar
                      ? 'text-rose-300'
                      : 'text-[#e8dcc4]'
                  }`}
                >
                  <AoH3GlyphSvg name="users" className="w-2.5 h-2.5 shrink-0 opacity-85" />
                  {hasIntel ? territory.garrison > 0 ? (
                    <>
                      <span>{formatTroopsShort(territory.garrison)}</span>
                      <span className="hud-landscape-hide text-[9.5px] text-[#cfc3ae] font-sans">
                        ({armyGen.infantryShort} {infK}B · {armyGen.armorShort} {armK}B · {armyGen.airArtilleryShort} {airK}B)
                      </span>
                    </>
                  ) : (
                    <span>Savunmasız</span>
                  ) : (
                    <span>?</span>
                  )}
                </span>
                <span
                  className="text-[#f0cb75] font-bold shrink-0 font-sans inline-flex items-center gap-0.5"
                  title={`${resMeta.name}: Yatırımlı +${dev.effectiveResourceValue} Altın/gün (×${dev.totalInvestmentMult} Çarpan)`}
                >
                  <ResourceSvg resource={territory.resource} className="w-3 h-3 text-[#e0b86e] shrink-0" />
                  <span>{resMeta.shortName} +{dev.effectiveResourceValue}A/g</span>
                </span>
                <span
                  className="hidden sm:inline-flex items-center gap-0.5 text-[#cfc3ae] font-sans shrink-0"
                  title={`${terrainMeta.name}: Savunma +%${terrainMeta.defenseBonusPct}`}
                >
                  <AoH3GlyphSvg name="fortress" className="w-2.5 h-2.5 text-[#e0b86e] shrink-0" />
                  <span>Sav +%{terrainMeta.defenseBonusPct}</span>
                </span>
                <span
                  data-testid="province-weather-tag"
                  className="hidden sm:inline-flex items-center gap-1 shrink-0 font-sans font-semibold"
                  style={{ color: provinceWeather.accentHex }}
                  title={`${provinceWeather.label} · Yürüyüş Hızı %${Math.round(
                    provinceWeather.movementSpeedMultiplier * 100
                  )} · Yıpranma ×${provinceWeather.attritionMultiplier.toFixed(2)}`}
                >
                  <AoH3GlyphSvg name="compass" className="w-2.5 h-2.5 shrink-0" />
                  <span>{provinceWeather.shortLabel}</span>
                </span>
                {hasIntel && (
                  <span
                    className={`hidden sm:inline-flex items-center gap-0.5 shrink-0 ${
                      isPlayerOwned && !isSupplyConnected
                        ? 'text-rose-400 font-bold'
                        : 'text-emerald-300/90'
                    }`}
                    title={
                      isPlayerOwned && !isSupplyConnected
                        ? 'Başkent ikmal bağı kesik: Bu şehrin ikmali ulusal havuza toplanamıyor.'
                        : `${provinceWeather.label} · Başkent İkmal Katkısı: +${provSupplyContrib.toLocaleString('tr-TR')}`
                    }
                    data-testid="province-supply-status"
                  >
                    <AoH3GlyphSvg
                      name={isPlayerOwned && !isSupplyConnected ? 'alert' : 'caravan'}
                      className="w-2.5 h-2.5 shrink-0"
                    />
                    <span>
                      {isPlayerOwned && !isSupplyConnected
                        ? 'İkmal Kesik'
                        : `+${formatTroopsShort(provSupplyContrib)}`}
                    </span>
                  </span>
                )}
              </div>
            </div>
          </button>

          {/* Mobile 1-Tap Province Cycle Right */}
          {ownedTerritoryIds.length > 1 && (
            <button
              onClick={() => cycleOwnedProvince(1)}
              title="Sonraki Eyaletimiz / Ordumuz"
              className="w-7 h-9 rounded-xl bg-[#1b1510] hover:bg-[#2a2117] border border-[#3a2f22] flex items-center justify-center text-[#e0b86e] shrink-0"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          )}

          {/* Close Button on Top Right */}
          <button
            onClick={() => {
              sound.playClick();
              onClear();
            }}
            title="Seçimi Kaldır"
            aria-label="Eyalet seçimini kaldır"
            className="w-7 h-9 rounded-xl bg-[#1b1510] hover:bg-[#2a2117] border border-[#3a2f22] flex items-center justify-center text-[#b8a990] hover:text-[#faf3e3] shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Visual Land Army Unit Composition Strip (Infantry / Cavalry-Armor / Siege-Artillery) */}
        {hasIntel && (() => {
          const activeArmyUnits =
            !isPlayerOwned && playerStationedArmy
              ? playerStationedArmy.units
              : territory.units;
          const activeTotalTroops =
            !isPlayerOwned && playerStationedArmy
              ? playerStationedArmy.troops
              : territory.garrison;
          if (activeTotalTroops <= 0) return null;
          const activeArmyOwner =
            !isPlayerOwned && playerStationedArmy
              ? nations[playerNationId] || owner
              : owner;
          const activeModTier = getNationModernizedTier(activeArmyOwner);
          const activeGen = getArmyGenerationInfo(gameMode, activeModTier);
          const infCount = Math.max(
            0,
            activeArmyUnits?.infantry ?? activeTotalTroops
          );
          const armCount = Math.max(0, activeArmyUnits?.armor ?? 0);
          const airCount = Math.max(0, activeArmyUnits?.airDrone ?? 0);
          const unitCards: Array<{
            unitType: UnitType;
            testKey: string;
            shortName: string;
            fullName: string;
            count: number;
          }> = [
            {
              unitType: 'infantry',
              testKey: 'infantry',
              shortName: activeGen.infantryShort,
              fullName: activeGen.infantryName,
              count: infCount,
            },
            {
              unitType: 'armor',
              testKey: 'armor',
              shortName: activeGen.armorShort,
              fullName: activeGen.armorName,
              count: armCount,
            },
            {
              unitType: 'airDrone',
              testKey: 'air_drone',
              shortName: activeGen.airArtilleryShort,
              fullName: activeGen.airArtilleryName,
              count: airCount,
            },
          ];
          return (
            <div
              data-testid="province-army-composition-strip"
              className="grid grid-cols-3 gap-1.5 pt-0.5"
            >
              {unitCards.map((u) => (
                <div
                  key={u.unitType}
                  data-testid={`province-unit-card-${u.testKey}`}
                  title={`${u.fullName} (Sv.${activeModTier + 1}): ${u.count.toLocaleString('tr-TR')} Asker`}
                  className="flex items-center gap-1.5 px-2 py-1 rounded-xl bg-[#19130e]/95 border border-[#caa15a]/35"
                >
                  <UnitEraArtworkThumb
                    gameMode={gameMode}
                    unitType={u.unitType}
                    tier={activeModTier}
                    className="w-7 h-7 rounded-lg shrink-0"
                  />
                  <div className="min-w-0 flex-1 leading-tight">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[9.5px] font-bold text-[#d8cbb5] truncate">
                        {u.shortName}
                      </span>
                      <span className="text-[8.5px] font-mono-num font-bold text-[#caa15a] shrink-0">
                        Sv.{activeModTier + 1}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono-num font-extrabold text-[#faf3e3] truncate">
                      {formatTroopsShort(u.count)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          );
        })()}

        {/* Active Siege 0/100 -> 100/100 Progress Strip */}
        {territory.siege && (() => {
          const siegePct = Math.max(0, Math.min(100, Math.round(territory.siege.progress)));
          const besieger = nations[territory.siege.attackerId];
          const isPlayerAtt = territory.siege.attackerId === playerNationId;
          return (
            <div
              data-testid="province-siege-progress-strip"
              className="px-2.5 py-1.5 rounded-xl bg-[#1b1510]/95 border border-[#caa15a]/45 flex flex-col gap-1"
            >
              <div className="flex items-center justify-between gap-2 text-[10.5px]">
                <span className="font-bold text-[#f3ead7] flex items-center gap-1.5 truncate">
                  <AoH3GlyphSvg name="fortress" className="w-3 h-3 text-[#e0b86e] shrink-0" />
                  <span className="truncate">
                    {cleanNationName(besieger?.name || 'Kuşatmacı')} Kuşatması (
                    {formatTroopsShort(territory.siege.attackerTroops)})
                  </span>
                </span>
                <span className="font-mono-num font-extrabold text-[#e0b86e] shrink-0">
                  {siegePct}/100
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-[#0d0a07] border border-[#caa15a]/25 overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    isPlayerAtt
                      ? 'bg-gradient-to-r from-[#b8862d] to-[#facc15]'
                      : 'bg-gradient-to-r from-rose-700 to-rose-400'
                  }`}
                  style={{ width: `${Math.max(siegePct > 0 ? 3 : 0, siegePct)}%` }}
                />
              </div>
            </div>
          );
        })()}

        {/* Active Recruitment Queue Strip (Asker Eğitim Sırası) */}
        {isPlayerOwned &&
          Array.isArray(territory.recruitmentQueue) &&
          territory.recruitmentQueue.length > 0 && (() => {
            const activeJob = territory.recruitmentQueue[0];
            const doneDays = Math.max(0, activeJob.progressDays || 0);
            const remDays = Math.max(1, activeJob.totalDays - doneDays);
            const pct = Math.max(
              6,
              Math.min(
                100,
                Math.round((doneDays / Math.max(1, activeJob.totalDays)) * 100)
              )
            );
            const totalQueuedTroops = territory.recruitmentQueue.reduce(
              (acc, j) => acc + (j.troops || 0),
              0
            );
            const hearthLvl = territory.buildings?.armyHearth ?? 0;
            return (
              <div
                data-testid="province-recruitment-queue-strip"
                className="px-2.5 py-1.5 rounded-xl bg-[#18130d]/95 border border-[#caa15a]/40 flex flex-col gap-1"
              >
                <div className="flex items-center justify-between gap-2 text-[10.5px]">
                  <span className="font-bold text-[#f3ead7] flex items-center gap-1.5 truncate">
                    <AoH3PaintedEmblem
                      id="army"
                      size="2xs"
                      fallback={<AoH3GlyphSvg name="sword" className="w-3 h-3 text-[#e0b86e] shrink-0" />}
                    />
                    <span className="truncate">
                      Eğitimde: {activeJob.label} (+{formatTroopsShort(totalQueuedTroops)})
                      {territory.recruitmentQueue.length > 1
                        ? ` · ${territory.recruitmentQueue.length} Sıra`
                        : ''}
                    </span>
                  </span>
                  <span className="font-mono-num font-bold text-[#e0b86e] shrink-0">
                    {remDays}g kaldı
                    {hearthLvl > 0 ? ` · Ocak Sv.${hearthLvl}` : ''}
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#0d0a07] border border-[#caa15a]/25 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#caa15a] to-[#facc15] transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })()}

        {/* Player Stationed Army in Allied/Friendly Province */}
        {!isPlayerOwned && stationedTroops > 0 && (
          <div
            data-testid="province-stationed-army-strip"
            className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-emerald-950/55 border border-emerald-500/45 text-[11px]"
          >
            <span className="font-bold text-emerald-200 inline-flex items-center gap-1.5 truncate">
              <AoH3GlyphSvg name="shield" className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="truncate">
                Konuşlu Ordumuz:{' '}
                <strong className="font-mono-num text-emerald-300">
                  {formatTroopsShort(stationedTroops)}
                </strong>
              </span>
            </span>
            <button
              type="button"
              data-testid="stationed-army-march-btn"
              onClick={() => {
                sound.playClick();
                onSetMoveRatio(1);
                onStartArmyOrder(isOrderActive ? null : territory.id);
              }}
              className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isOrderActive
                  ? 'bg-[#f3ead7] text-[#14100c] animate-pulse'
                  : 'bg-[#caa15a] hover:bg-[#e0b86e] text-[#14100c]'
              }`}
            >
              <AoH3GlyphSvg name="compass" className="w-3 h-3 shrink-0" />
              <span>{isOrderActive ? 'Hedef Seç' : 'Orduyu Yürüt'}</span>
            </button>
          </div>
        )}

        {/* Separate Armies Selector Strip (×2 / ×N independent stacks in the same city) */}
        {selectablePlayerStacks.length >= 2 && (
          <div
            data-testid="province-separate-armies-strip"
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar px-2 py-1 rounded-xl bg-[#1b1510]/95 border border-[#e0b86e]/45 text-[10.5px]"
          >
            <span className="px-1.5 py-0.5 rounded bg-amber-900/75 border border-amber-400/70 font-mono-num font-extrabold text-amber-200 shrink-0">
              ×{selectablePlayerStacks.length}
            </span>
            <button
              type="button"
              data-testid="province-army-stack-chip-all"
              onClick={() => {
                sound.playClick();
                onSelectArmyStack?.(null);
              }}
              className={`px-2 py-0.5 rounded-lg border font-bold whitespace-nowrap cursor-pointer shrink-0 ${
                !activeSelectedStack
                  ? 'bg-[#caa15a] text-[#14100c] border-[#e0b86e]'
                  : 'bg-[#14100c] hover:bg-[#241c14] text-[#dfd0b2] border-[#caa15a]/30'
              }`}
            >
              Tümü ({formatTroopsShort(isPlayerOwned ? territory.garrison : stationedTroops)})
            </button>
            {selectablePlayerStacks.map((st, idx) => {
              const isChipSelected = activeSelectedStack?.id === st.id;
              const chipLabel =
                'name' in st && st.name ? st.name : `${idx + 1}. Ordu`;
              return (
                <button
                  key={st.id}
                  type="button"
                  data-testid={`province-army-stack-chip-${idx}`}
                  onClick={() => {
                    sound.playClick();
                    onSelectArmyStack?.(isChipSelected ? null : st.id);
                  }}
                  className={`px-2 py-0.5 rounded-lg border font-bold whitespace-nowrap cursor-pointer shrink-0 ${
                    isChipSelected
                      ? 'bg-[#caa15a] text-[#14100c] border-[#e0b86e]'
                      : 'bg-[#14100c] hover:bg-[#241c14] text-[#f3ead7] border-[#caa15a]/35'
                  }`}
                >
                  {chipLabel}: {formatTroopsShort(st.troops)}
                </button>
              );
            })}
          </div>
        )}

        {/* Bottom Row: Direct Army Actions + Province Controls */}
        <div className="hud-province-actions flex items-center gap-1.5 shrink-0 overflow-x-auto no-scrollbar">
          {isUnderCombat && onOpenBattleOverview && (
            <button
              onClick={() => {
                sound.playWarHorn();
                onOpenBattleOverview();
              }}
              className="min-h-[36px] px-2.5 rounded-xl bg-gradient-to-r from-rose-700 to-[#8f6a34] hover:from-rose-600 hover:to-[#caa15a] text-[#faf3e3] text-[11px] font-bold flex items-center justify-center gap-1 shadow-lg animate-pulse transition-all whitespace-nowrap shrink-0"
            >
              {territory.siege ? (
                <AoH3GlyphSvg name="fortress" className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <AoH3GlyphSvg name="sword" className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>
                {territory.siege
                  ? `Kuşatma (${Math.round(territory.siege.progress)}/100)`
                  : 'Muharebe'}
              </span>
            </button>
          )}

          {isPlayerOwned && territory.garrison >= MIN_MARCH_TROOPS && (
            <button
              type="button"
              data-testid="province-bar-march-btn"
              onClick={() => {
                sound.playClick();
                setSplitOpen(false);
                setDisbandOpen(false);
                onSetMoveRatio(1);
                onStartArmyOrder(isOrderActive ? null : territory.id);
              }}
              title={
                activeSelectedStack
                  ? `Seçili orduyu (${formatTroopsShort(activeSelectedStack.troops)}) hareket ettir`
                  : 'Ordunun tamamını (%100) doğrudan seçeceğiniz şehre hareket ettirin'
              }
              className={`min-h-[36px] px-2.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
                isOrderActive
                  ? 'bg-[#f3ead7] text-[#14100c] animate-pulse'
                  : 'bg-[#caa15a] hover:bg-[#e0b86e] text-[#14100c]'
              }${
                isTutorialHighlightTarget(tutorialState, 'province-march')
                  ? ' tutorial-spotlight-ring'
                  : ''
              }`}
            >
              <AoH3GlyphSvg name="compass" className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isOrderActive
                  ? 'Hedef Seç'
                  : activeSelectedStack
                  ? `Hareket (${formatTroopsShort(activeSelectedStack.troops)})`
                  : 'Hareket'}
              </span>
            </button>
          )}

          {!isUnderCombat &&
            onSplitProvinceArmy &&
            ((isPlayerOwned && territory.garrison >= 2) ||
              (!isPlayerOwned && stationedTroops >= 2)) && (
              <button
                type="button"
                data-testid="province-bar-split-half-btn"
                onClick={() => {
                  setSplitOpen(false);
                  setDisbandOpen(false);
                  onSplitProvinceArmy(territory.id, activeSelectedStack?.id ?? null);
                }}
                title="Seçili orduyu aynı şehir içinde iki eşit bağımsız orduya (%50 / %50) ayır"
                className="min-h-[36px] px-2.5 rounded-xl bg-[#1b1510] hover:bg-[#261e16] border border-[#e0b86e]/45 text-[#f3ead7] text-[11px] font-bold flex items-center justify-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <AoH3GlyphSvg name="flag" className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
                <span>İkiye Böl</span>
              </button>
            )}

          {!isUnderCombat &&
            selectablePlayerStacks.length >= 2 &&
            onMergeProvinceArmies && (
              <button
                type="button"
                data-testid="province-bar-merge-local-btn"
                onClick={() => {
                  setSplitOpen(false);
                  setDisbandOpen(false);
                  onMergeProvinceArmies(territory.id);
                }}
                title="Bu şehirde bekleyen tüm ayrı orduları tek komuta altında birleştir"
                className="min-h-[36px] px-2.5 rounded-xl bg-amber-950/75 hover:bg-amber-900/75 border border-amber-400/70 text-amber-100 text-[11px] font-extrabold flex items-center justify-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <AoH3GlyphSvg name="shield" className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>Birleştir (×{selectablePlayerStacks.length})</span>
              </button>
            )}

          {isPlayerOwned && territory.garrison >= 1500 && (
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                setDisbandOpen(false);
                setSplitOpen((prev) => !prev);
              }}
              title="Ordudan %25, %50 veya %75 oranında kuvvet ayırarak başka şehre yürüt"
              className={`min-h-[36px] px-2.5 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
                splitOpen
                  ? 'bg-[#caa15a]/25 border-[#e0b86e] text-[#f3ead7]'
                  : 'bg-[#1b1510] hover:bg-[#261e16] border-[#caa15a]/35 text-[#f3ead7]'
              }`}
            >
              <AoH3GlyphSvg name="flag" className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
              <span>Oran</span>
            </button>
          )}

          {isPlayerOwned && onMergeArmies && (
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                setSplitOpen(false);
                setDisbandOpen(false);
                onMergeArmies(territory.id);
              }}
              title="Komşu şehirlerdeki güvenli yedek birlikleri bu merkezde birleştir"
              className="min-h-[36px] px-2.5 rounded-xl bg-[#1b1510] hover:bg-[#261e16] border border-[#caa15a]/40 text-[#f3ead7] text-[11px] font-bold flex items-center justify-center gap-1 transition-colors whitespace-nowrap shrink-0"
            >
              <AoH3GlyphSvg name="shield" className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
              <span>
                {selectablePlayerStacks.length >= 2 ? 'Komşu Topla' : 'Birleştir'}
              </span>
            </button>
          )}

          {isPlayerOwned && onGatherAllArmies && (
            <button
              type="button"
              data-testid="province-bar-gather-all-btn"
              onClick={() => {
                sound.playClick();
                setSplitOpen(false);
                setDisbandOpen(false);
                onGatherAllArmies(territory.id, 1);
              }}
              title="Ülkenin tüm bölgelerindeki orduları tek tıkla bu eyalette toplayıp tek orduda birleştir"
              className="min-h-[36px] px-2.5 rounded-xl bg-gradient-to-r from-[#2b2114] to-[#1f170e] hover:from-[#382b1a] hover:to-[#291f13] border border-[#e0b86e]/65 text-[#f3ead7] text-[11px] font-extrabold flex items-center justify-center gap-1 transition-colors whitespace-nowrap shrink-0"
            >
              <AoH3GlyphSvg name="pin" className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
              <span>Tümünü Topla</span>
            </button>
          )}

          {isPlayerOwned && onDisbandArmy && territory.garrison > 0 && (
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                if (isUnderCombat) {
                  onDisbandArmy(territory.id, 0.5);
                  return;
                }
                setSplitOpen(false);
                setDisbandOpen((prev) => !prev);
              }}
              title={
                isUnderCombat
                  ? 'Muharebe veya kuşatma sırasında asker silinemez'
                  : 'Gereksiz askerleri terhis edip %75 İnsan Gücü iadesi al'
              }
              className={`min-h-[36px] px-2.5 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
                isUnderCombat
                  ? 'bg-[#1b1510]/50 border-[#3a2f22] text-[#7e705a] cursor-not-allowed'
                  : disbandOpen
                  ? 'bg-rose-600/30 border-rose-400 text-rose-200'
                  : 'bg-[#1b1510] hover:bg-rose-950/60 border-rose-500/40 text-rose-300'
              }`}
            >
              <AoH3GlyphSvg name="ban" className="w-3.5 h-3.5 shrink-0" />
              <span>Asker Sil</span>
            </button>
          )}

          {isPlayerOwned &&
            onAssimilateTerritory &&
            !territory.isOccupied &&
            !territory.isAssimilating &&
            (territory.coreOwnerId !== playerNationId ||
              (territory.assimilation ?? 100) < 100) && (
              <button
                type="button"
                onClick={() => {
                  onAssimilateTerritory(territory.id);
                }}
                title="Fethedilen şehri asimile ederek %100 Öz Vatan (Core) yap ve isyan riskini düşür (180 Altın)"
                className="min-h-[36px] px-2.5 rounded-xl bg-[#261d13] hover:bg-[#35281a] border border-[#caa15a]/55 text-[#f3ead7] text-[11px] font-bold flex items-center justify-center gap-1 transition-colors whitespace-nowrap shrink-0"
              >
                <AoH3GlyphSvg name="globe" className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
                <span>Asimile Et (180A)</span>
              </button>
            )}

          {isPlayerOwned && (
            <button
              type="button"
              data-testid="province-bar-recruit-toggle-btn"
              onClick={() => {
                sound.playClick();
                setSplitOpen(false);
                setDisbandOpen(false);
                if (onRecruitUnit || onBatchRecruitUnits) {
                  setRecruitOpen((prev) => !prev);
                } else {
                  onQuickRecruitInfantry(territory.id);
                }
              }}
              title={
                gameMode === 'EMPIRES_1440' ||
                gameMode === 'EMPIRES_1512' ||
                gameMode === 'EMPIRES_1683' ||
                gameMode === 'SICK_MAN_1876'
                  ? 'Asker Bas: Piyade, Süvari, Topçu ve Toplu Asker Basma'
                  : gameMode === 'WW2_1934'
                    ? 'Asker Bas: Piyade, Zırhlı, Topçu/Hava ve Toplu Asker Basma'
                    : 'Asker Bas: Piyade, Süvari/Zırhlı, Topçu/SİHA ve Toplu Asker Basma'
              }
              className={`min-h-[36px] px-2.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                recruitOpen
                  ? 'bg-[#caa15a] text-[#14100c] border-[#f3ead7] shadow'
                  : 'bg-[#2a2117] hover:bg-[#382b1d] text-[#f3ead7] border-[#caa15a]/55'
              }${
                isTutorialHighlightTarget(tutorialState, 'province-recruit')
                  ? ' tutorial-spotlight-ring'
                  : ''
              }`}
            >
              <AoH3PaintedEmblem
                id="army"
                size="2xs"
                className="w-3.5 h-3.5"
                fallback={<AoH3GlyphSvg name="sword" className="w-3.5 h-3.5 shrink-0" />}
              />
              <span>+Asker Bas</span>
            </button>
          )}

          {isPlayerOwned && onInvestInProvinceEconomy && quickEconInvest && (
            <button
              type="button"
              data-testid="province-bar-invest-economy-btn"
              disabled={!canQuickEconInvest}
              onClick={() => {
                if (!canQuickEconInvest) return;
                sound.playCoin();
                onInvestInProvinceEconomy(territory.id);
              }}
              title={
                quickEconCapped
                  ? 'Bu şehirdeki ekonomi yatırımı nüfus tavanına ulaştı'
                  : `Tek tıkla ekonomiye yatırım (+${quickEconInvest.gainGdp} GSYİH · +${quickEconInvest.estimatedDailyGoldGain.toFixed(1)}A/g · ~${quickEconInvest.paybackDays}g geri dönüş)`
              }
              className={`min-h-[36px] px-2.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 border ${
                quickEconCapped
                  ? 'bg-[#1a140e] border-[#e0b86e]/30 text-[#c9b386] cursor-default'
                  : canQuickEconInvest
                  ? 'bg-[#2a2117] hover:bg-[#382b1d] text-[#f3ead7] border-[#caa15a]/55 cursor-pointer'
                  : 'bg-[#17120d] border-[#caa15a]/20 text-[#7d705c] cursor-not-allowed'
              }`}
            >
              <AoH3PaintedEmblem
                id="eco_invest"
                size="2xs"
                className="w-3.5 h-3.5"
                fallback={<AoH3GlyphSvg name="gold" className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />}
              />
              <span>+Yatırım</span>
              <span className="font-mono-num text-[10px] text-[#e0b86e]">
                {quickEconCapped
                  ? 'Tavan'
                  : `${quickEconInvest.goldCost}A·${quickEconInvest.legacyCost}M`}
              </span>
            </button>
          )}

          {!isPlayerOwned &&
            atWar &&
            onLaunchNuclearStrike &&
            nations[playerNationId]?.unlockedTechs?.includes('mil_10') && (
              <button
                type="button"
                data-testid="province-bar-nuclear-strike-btn"
                onClick={() => {
                  sound.playWarHorn();
                  onLaunchNuclearStrike(territory.id);
                }}
                title={
                  gameMode === 'WW2_1934'
                    ? 'Atom Bombası Taarruzu: düşman garnizonunu ve tahkimatını yok eder (1500 Altın, +18 Agresiflik)'
                    : 'Nükleer Füze Saldırısı: düşman garnizonunu ve surlarını yok eder (1500 Altın, +18 Agresiflik)'
                }
                className="min-h-[36px] px-2.5 rounded-xl bg-gradient-to-r from-rose-700 to-amber-600 hover:from-rose-600 hover:to-amber-500 border border-amber-300/70 text-[#faf3e3] text-[11px] font-extrabold flex items-center justify-center gap-1 shadow-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <AoH3GlyphSvg name="bolt" className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {gameMode === 'WW2_1934' ? 'Atom Bombası' : 'Nükleer Füze'} ({NUCLEAR_STRIKE_GOLD_COST}A)
                </span>
              </button>
            )}

          {onInspectNation && !isPlayerOwned && !isUnclaimedFrontier && (
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                onInspectNation(owner.id);
              }}
              aria-label={`${cleanOwnerName} diplomasi ağını incele`}
              title={`${cleanOwnerName} ülkesinin savaşlarını, müttefiklerini ve paktlarını gör`}
              className="flex-1 sm:flex-initial min-h-[36px] px-2.5 rounded-xl bg-[#1b1510] hover:bg-[#261e16] border border-[#caa15a]/45 text-[#f3ead7] text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors"
            >
              <AoH3PaintedEmblem
                id="nav_diplomacy"
                size="2xs"
                className="w-3.5 h-3.5"
                fallback={<AoH3GlyphSvg name="globe" className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />}
              />
              <span>{isSpectatorMode ? 'Ülke Bilgileri' : 'Ülke'}</span>
            </button>
          )}

          {!isSpectatorMode && (
            <button
              onClick={() => {
                sound.playClick();
                onOpenFullDrawer();
              }}
              className="flex-1 sm:flex-initial min-h-[36px] px-2.5 sm:px-3 rounded-xl bg-[#1b1510] hover:bg-[#2a2117] border border-[#caa15a]/35 text-[#f3ead7] text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors"
            >
              <AoH3PaintedEmblem
                id="nav_province"
                size="2xs"
                className="w-3.5 h-3.5"
                fallback={<AoH3GlyphSvg name={isPlayerOwned ? 'crown' : 'pin'} className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />}
              />
              <span>{isPlayerOwned ? 'Eyalet' : 'İncele'}</span>
            </button>
          )}
        </div>

        {!isSpectatorMode && (territory.isUnexplored || isUnclaimedFrontier) && (
          <FrontierColonizationCard
            territory={territory}
            playerNation={nations[playerNationId]}
            nations={nations}
            territories={territories}
            compact
          />
        )}
      </div>
    </div>
  );
};
