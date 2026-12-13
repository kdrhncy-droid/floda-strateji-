import React, { useMemo, useState } from "react";
import { X, Search } from "lucide-react";
import {
  ActiveBattle,
  ActiveWar,
  ArmyMovement,
  DiplomaticRelation,
  GameModeId,
  Nation,
  SeaArmy,
  Territory,
} from "../../types/game";
import type { GeoCountryFeature } from "../../engine/core/worldTypes";
import { NationFlagCanvasBadge } from "../../map/nationFlagRenderer";
import {
  calculateProjectedPeaceAE,
  calculateProvinceDevelopment,
  getOrCreateRelation,
} from "../../engine/simulationEngine";
import {
  calculateProvincePeaceScoreCost,
  calculateWarPeaceBudget,
  computeBorderProximities,
  PEACE_TERRITORY_DEMAND_MIN_SCORE,
  PeaceConferenceRequest,
  pickBudgetFittingPeaceProvinces,
  suggestBorderNearestPeaceProvinces,
} from "../../engine/diplomacyAndWarActions";
import {
  getFormablePriorityTerritoryIds,
  listFormableCivilizationsFor,
  resolveFormableHighlightTerritoryIds,
} from "../../engine/empireAndArmyActions";
import { sound } from "../../utils/soundEngine";
import { formatTroopsShort } from "../../utils/formatters";
import { useAccessibleDialog } from "../../hooks/useAccessibleDialog";
import { AoH3GlyphSvg } from "../illustrations/AoH3Illustrations";
import { PEACE_ARMY_CAP_COST } from "../../engine/actions/peaceBudgetCalculator";
import type { GameSettings } from "../../engine/gameSettings";
import { PeaceTheaterMap } from "./PeaceTheaterMap";
import { AoH3PeaceTreatyBoard } from "./diplomacy/AoH3PeaceTreatyBoard";
import { LiveMapPeaceDock } from "./diplomacy/LiveMapPeaceDock";

export interface UnifiedWarAndPeaceModalProps {
  war: ActiveWar;
  playerWars: ActiveWar[];
  playerNationId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  features?: GeoCountryFeature[];
  relations: Record<string, DiplomaticRelation>;
  movements: ArmyMovement[];
  battles?: ActiveBattle[];
  seaArmies?: SeaArmy[];
  tick: number;
  /** Era context for the Hibrit Barış era/tech scaled peace budget capacity. */
  gameMode?: GameModeId;
  settings?: Pick<GameSettings, 'allowEnemyAllianceLand'>;
  onSelectWar: (warId: string) => void;
  onCallAllyToWar: (warId: string, allyNationId: string) => void;
  onResolvePeaceConference: (request: PeaceConferenceRequest) => void;
  onClose: () => void;
  liveMapMode?: boolean;
  externalSelectedIds?: string[];
  onExternalSelectedIdsChange?: (ids: string[]) => void;
  onToggleLiveMapMode?: (live: boolean) => void;
}

export const UnifiedWarAndPeaceModal: React.FC<UnifiedWarAndPeaceModalProps> = ({
  war, playerWars, playerNationId, nations, territories, features = [], relations, movements,
  battles = [], seaArmies = [], tick, gameMode, onSelectWar, onCallAllyToWar, onResolvePeaceConference, onClose,
  liveMapMode = false, externalSelectedIds, onExternalSelectedIdsChange, onToggleLiveMapMode,
  settings,
}) => {
  const dialogRef = useAccessibleDialog(Boolean(war), onClose);

  const budgetInfo = useMemo(
    () =>
      calculateWarPeaceBudget(war, playerNationId, territories, undefined, {
        nations,
        gameMode,
        allowEnemyAllianceLand: settings?.allowEnemyAllianceLand ?? true,
      }),
    [war, playerNationId, territories, nations, gameMode, settings?.allowEnemyAllianceLand]
  );

  const {
    signedWarScore,
    warBalanceScore,
    occupiedEnemyProvinces,
    playerOccupiedEnemyProvinces,
    claimableEnemyProvinces,
    availableBudget,
    maxBudgetCapacity,
    canFullAnnexUnconditionally,
    enemyNationId,
    isPlayerAttackerSide,
    isPlayerWarLeader,
    allyWarLeaderId,
  } = budgetInfo;

  const playerNation = nations[playerNationId];
  const enemyNation = nations[enemyNationId];

  const playerSideIds = useMemo(
    () =>
      Array.from(
        new Set([
          playerNationId,
          ...(isPlayerAttackerSide ? war.attackers : war.defenders),
        ])
      ),
    [playerNationId, isPlayerAttackerSide, war.attackers, war.defenders]
  );

  const warAllies = useMemo(
    () =>
      playerSideIds
        .filter((id) => id !== playerNationId && nations[id] && !nations[id].isEliminated)
        .map((id) => nations[id]),
    [playerSideIds, playerNationId, nations]
  );

  const victorProvinceCount = useMemo(
    () =>
      Object.values(territories).filter(
        (t) =>
          t &&
          ((t.ownerId === playerNationId && !t.isOccupied) ||
            (t.isOccupied &&
              (t.occupiedFromId ?? t.coreOwnerId) === playerNationId))
      ).length,
    [territories, playerNationId]
  );

  const [internalSelectedIds, setInternalSelectedIds] = useState<string[]>([]);
  const selectedTerritoryIds = externalSelectedIds ?? internalSelectedIds;
  const setSelectedTerritoryIds = (next: string[] | ((prev: string[]) => string[])) => {
    const resolved = typeof next === "function" ? next(selectedTerritoryIds) : next;
    if (onExternalSelectedIdsChange) onExternalSelectedIdsChange(resolved);
    else setInternalSelectedIds(resolved);
  };
  // Default FALSE so conquering alongside an ally never silently hands everything to the ally
  const [grantAllyOccupationsToAllies, setGrantAllyOccupationsToAllies] =
    useState<boolean>(false);
  const [recipientByTerritoryId, setRecipientByTerritoryId] = useState<
    Record<string, string>
  >({});
  const [provinceSearch, setProvinceSearch] = useState<string>("");
  const [demandVassal, setDemandVassal] = useState<boolean>(false);
  const [demandTribute, setDemandTribute] = useState<boolean>(false);
  const [demandReparations, setDemandReparations] = useState<boolean>(false);
  const [demandArmyCap, setDemandArmyCap] = useState<boolean>(false);

  // Eligible unformed historical civilizations for the player, sorted with those requiring enemy provinces in this war first
  const formableOptions = useMemo(() => {
    if (!playerNation) return [];
    const completed = new Set<string>(playerNation.completedCivilizationIds || []);
    if (playerNation.formedCivilizationId) {
      completed.add(playerNation.formedCivilizationId);
    }
    const claimableIdSet = new Set(claimableEnemyProvinces.map((t) => t.id));
    return listFormableCivilizationsFor(playerNationId, gameMode)
      .filter((civ) => !completed.has(civ.id))
      .map((civ) => {
        const highlightIds = resolveFormableHighlightTerritoryIds(civ, territories);
        const matchingEnemyIds = highlightIds.filter((id) => claimableIdSet.has(id));
        return { civ, highlightIds, matchingEnemyIds };
      })
      .sort((a, b) => {
        if (b.matchingEnemyIds.length !== a.matchingEnemyIds.length) {
          return b.matchingEnemyIds.length - a.matchingEnemyIds.length;
        }
        return a.civ.name.localeCompare(b.civ.name, "tr");
      });
  }, [playerNation, playerNationId, gameMode, territories, claimableEnemyProvinces]);

  const defaultFormableId = useMemo(() => {
    const firstRelevant = formableOptions.find((o) => o.matchingEnemyIds.length > 0);
    return firstRelevant ? firstRelevant.civ.id : null;
  }, [formableOptions]);

  const [selectedFormableId, setSelectedFormableId] = useState<string | null>(
    () => defaultFormableId
  );
  const [showFormableBorders, setShowFormableBorders] = useState<boolean>(true);

  const activeFormableOption = useMemo(() => {
    if (selectedFormableId) {
      const found = formableOptions.find((o) => o.civ.id === selectedFormableId);
      if (found) return found;
    }
    return defaultFormableId
      ? formableOptions.find((o) => o.civ.id === defaultFormableId) || null
      : null;
  }, [selectedFormableId, formableOptions, defaultFormableId]);

  const activeFormableHighlightIds = useMemo(() => {
    if (!showFormableBorders || !activeFormableOption) return [];
    return activeFormableOption.highlightIds;
  }, [showFormableBorders, activeFormableOption]);

  const activeFormableHighlightSet = useMemo(
    () => new Set(activeFormableHighlightIds),
    [activeFormableHighlightIds]
  );

  const priorityTerritoryIds = useMemo(() => {
    const { priorityTerritoryIds: ids } = getFormablePriorityTerritoryIds({
      nationId: playerNationId,
      nation: playerNation,
      territories,
      gameMode,
      targetCivId: activeFormableOption?.civ.id ?? null,
    });
    return ids;
  }, [playerNationId, playerNation, territories, gameMode, activeFormableOption]);

  const enemySideIds = useMemo(
    () => Array.from(new Set([enemyNationId, ...(isPlayerAttackerSide ? war.defenders : war.attackers)])),
    [enemyNationId, isPlayerAttackerSide, war.attackers, war.defenders]
  );

  const enemyAllies = useMemo(
    () => enemySideIds.filter((id) => id !== enemyNationId && nations[id] && !nations[id].isEliminated).map((id) => nations[id]),
    [enemySideIds, enemyNationId, nations]
  );

  // Sum ALL active forces per nation: garrisons, marching armies, besieging armies, field battle attackers, and fleets
  const armyByNation = useMemo(() => {
    const map: Record<string, number> = {};
    const battleTerrIds = new Set(battles.map((b) => b.territoryId));
    for (const t of Object.values(territories)) {
      if (!t) continue;
      if (t.ownerId) {
        map[t.ownerId] = (map[t.ownerId] || 0) + (t.garrison || 0);
      }
      if (
        t.siege &&
        t.siege.attackerId &&
        t.siege.attackerTroops > 0 &&
        !battleTerrIds.has(t.id)
      ) {
        map[t.siege.attackerId] =
          (map[t.siege.attackerId] || 0) + t.siege.attackerTroops;
      }
    }
    for (const mv of movements) {
      if (!mv?.ownerId) continue;
      map[mv.ownerId] = (map[mv.ownerId] || 0) + (mv.troops || 0);
    }
    for (const btl of battles) {
      if (!btl) continue;
      if (btl.attackerId && btl.attackerTroops > 0) {
        map[btl.attackerId] = (map[btl.attackerId] || 0) + btl.attackerTroops;
      }
      const terrOwner = territories[btl.territoryId]?.ownerId;
      if (btl.defenderId && btl.defenderId !== terrOwner && btl.defenderTroops > 0) {
        map[btl.defenderId] = (map[btl.defenderId] || 0) + btl.defenderTroops;
      }
    }
    for (const sa of seaArmies) {
      if (!sa?.ownerId || sa.troops <= 0) continue;
      map[sa.ownerId] = (map[sa.ownerId] || 0) + sa.troops;
    }
    return map;
  }, [territories, movements, battles, seaArmies]);

  const ourTotalArmy = playerSideIds.reduce(
    (sum, id) => sum + (armyByNation[id] || 0),
    0
  );
  const enemyTotalArmy = enemySideIds.reduce(
    (sum, id) => sum + (armyByNation[id] || 0),
    0
  );
  const combinedArmy = ourTotalArmy + enemyTotalArmy;
  const ourPowerPct =
    combinedArmy <= 0 ? 50 : Math.round((ourTotalArmy / combinedArmy) * 100);
  const ourBarWidthPct =
    combinedArmy <= 0
      ? 50
      : ourTotalArmy <= 0
      ? 0
      : enemyTotalArmy <= 0
      ? 100
      : Math.max(6, Math.min(94, ourPowerPct));

  const ourCasualties = isPlayerAttackerSide
    ? war.casualtiesAttacker
    : war.casualtiesDefender;
  const enemyCasualties = isPlayerAttackerSide
    ? war.casualtiesDefender
    : war.casualtiesAttacker;

  // Allies eligible to be called into this war
  const callableAllies = useMemo(() => {
    const list: Nation[] = [];
    for (const nat of Object.values(nations)) {
      if (
        !nat ||
        nat.isEliminated ||
        nat.id === playerNationId ||
        playerSideIds.includes(nat.id) ||
        enemySideIds.includes(nat.id)
      ) {
        continue;
      }
      const rel = getOrCreateRelation(relations, playerNationId, nat.id);
      const isAllyOrPact =
        rel.isAllied ||
        Boolean(rel.allianceType) ||
        nat.vassalOf === playerNationId;
      if (!isAllyOrPact) continue;

      const relWithEnemy = getOrCreateRelation(relations, nat.id, enemyNationId);
      if (relWithEnemy.truceUntilTick > tick && nat.vassalOf !== playerNationId) {
        continue;
      }
      list.push(nat);
    }
    return list;
  }, [
    nations,
    playerNationId,
    playerSideIds,
    enemySideIds,
    relations,
    enemyNationId,
    tick,
  ]);

  // Border proximities from player homeland so border-adjacent provinces clearly stand out
  const borderProximities = useMemo(() => {
    const anchorIds = Object.values(territories)
      .filter((t) => t && t.ownerId === playerNationId && !t.isOccupied)
      .map((t) => t.id);
    return computeBorderProximities(anchorIds, territories);
  }, [territories, playerNationId]);

  const borderHopMap = useMemo(() => {
    const map: Record<string, number> = {};
    borderProximities.forEach((v, k) => {
      map[k] = v.hopDist;
    });
    return map;
  }, [borderProximities]);

  // Enrich claimable enemy provinces with border distance, occupier, dev score & peace point cost
  const provinceEntries = useMemo(() => {
    return claimableEnemyProvinces
      .map((terr) => {
        const isOccupiedByUs =
          playerSideIds.includes(terr.ownerId) && Boolean(terr.isOccupied);
        const isOccupiedByPlayer =
          terr.ownerId === playerNationId && Boolean(terr.isOccupied);
        const isOccupiedByAlly = isOccupiedByUs && !isOccupiedByPlayer;
        const dev = calculateProvinceDevelopment(terr, enemyNation);
        const pointCost = calculateProvincePeaceScoreCost(
          terr,
          enemyNation,
          isOccupiedByUs,
          {
            victorNation: playerNation,
            victorProvinceCount,
            defeatedProvinceCount: claimableEnemyProvinces.length,
          }
        );
        const prox = borderProximities.get(terr.id) ?? {
          hopDist: Number.POSITIVE_INFINITY,
          minGeoDist: Number.POSITIVE_INFINITY,
        };
        return {
          territory: terr,
          isOccupiedByUs,
          isOccupiedByPlayer,
          isOccupiedByAlly,
          devScore: dev.developmentScore,
          pointCost,
          hopDist: prox.hopDist,
          minGeoDist: prox.minGeoDist,
        };
      })
      .sort((a, b) => {
        if (a.hopDist !== b.hopDist) return a.hopDist - b.hopDist;
        if (Math.abs(a.minGeoDist - b.minGeoDist) > 1e-4) {
          return a.minGeoDist - b.minGeoDist;
        }
        if (a.isOccupiedByPlayer !== b.isOccupiedByPlayer) {
          return a.isOccupiedByPlayer ? -1 : 1;
        }
        return a.pointCost - b.pointCost;
      });
  }, [
    claimableEnemyProvinces,
    playerSideIds,
    playerNationId,
    enemyNation,
    playerNation,
    victorProvinceCount,
    borderProximities,
  ]);

  const provinceCostMap = useMemo(() => {
    const m: Record<string, number> = {};
    for (const item of provinceEntries) {
      m[item.territory.id] = item.pointCost;
    }
    return m;
  }, [provinceEntries]);

  const canDemandTerritory = budgetInfo.canDemandTerritory;
  const effectivePeaceScore = Math.max(warBalanceScore, signedWarScore);

  const validSelectedIds = useMemo(() => {
    if (!canDemandTerritory) return [];
    const validSet = new Set(provinceEntries.map((p) => p.territory.id));
    return selectedTerritoryIds.filter((id) => validSet.has(id));
  }, [selectedTerritoryIds, provinceEntries, canDemandTerritory]);

  const resolveRecipientForProvince = (terr: Territory): string => {
    if (!isPlayerWarLeader && allyWarLeaderId) {
      return terr.ownerId === playerNationId ? playerNationId : allyWarLeaderId;
    }
    const requested = recipientByTerritoryId[terr.id];
    if (requested === playerNationId) return playerNationId;
    if (
      requested &&
      playerSideIds.includes(requested) &&
      nations[requested] &&
      !nations[requested].isEliminated
    ) {
      return requested;
    }
    if (
      grantAllyOccupationsToAllies &&
      terr.isOccupied &&
      terr.ownerId !== playerNationId &&
      playerSideIds.includes(terr.ownerId) &&
      !nations[terr.ownerId]?.isEliminated
    ) {
      return terr.ownerId;
    }
    return playerNationId;
  };

  const { playerAssignedIds, allyAssignedCount } = useMemo(() => {
    const pIds: string[] = [];
    let aCount = 0;
    for (const id of validSelectedIds) {
      const t = territories[id];
      if (!t) continue;
      if (resolveRecipientForProvince(t) === playerNationId) {
        pIds.push(id);
      } else {
        aCount++;
      }
    }
    return { playerAssignedIds: pIds, allyAssignedCount: aCount };
  }, [
    validSelectedIds,
    territories,
    recipientByTerritoryId,
    grantAllyOccupationsToAllies,
    playerNationId,
    isPlayerWarLeader,
    allyWarLeaderId,
  ]);

  const isFullAnnexSelected =
    provinceEntries.length > 0 &&
    validSelectedIds.length === provinceEntries.length;

  const fullEnemyCost = useMemo(
    () => provinceEntries.reduce((s, item) => s + item.pointCost, 0),
    [provinceEntries]
  );

  const rawTerritoryCost = useMemo(() => {
    const selSet = new Set(validSelectedIds);
    let sum = 0;
    for (const item of provinceEntries) {
      if (selSet.has(item.territory.id)) {
        sum += item.pointCost;
      }
    }
    return sum;
  }, [validSelectedIds, provinceEntries]);

  const remainingProvincesCount = Math.max(
    0,
    provinceEntries.length - validSelectedIds.length
  );
  const vassalCost =
    demandVassal && remainingProvincesCount > 0
      ? remainingProvincesCount <= 3
        ? 35
        : remainingProvincesCount <= 7
        ? 50
        : remainingProvincesCount <= 11
        ? 78
        : 115
      : 0;
  const tributeCost = demandTribute ? 20 : 0;
  const reparationsCost = demandReparations ? 15 : 0;
  const armyCapCost =
    demandArmyCap && !isFullAnnexSelected ? PEACE_ARMY_CAP_COST : 0;
  const totalSpentPoints =
    rawTerritoryCost + vassalCost + tributeCost + reparationsCost + armyCapCost;

  // Hibrit Barış "Komple İlhak Et": %100 işgal + <=32 il -> tam ilhak bütçe duvarını aşmaz (tek tık).
  // Yalnızca SAF tam ilhak için geçerli; vassal/haraç/tazminat eklenirse normal bütçe uygulanır.
  const unconditionalFullAnnexSelected =
    canFullAnnexUnconditionally &&
    isFullAnnexSelected &&
    !demandVassal &&
    !demandTribute &&
    !demandReparations &&
    !demandArmyCap;
  const isOverBudget =
    !unconditionalFullAnnexSelected && totalSpentPoints > availableBudget;
  const hasTerritoryDemand = validSelectedIds.length > 0;
  const hasAnyDemand =
    hasTerritoryDemand ||
    demandVassal ||
    demandTribute ||
    demandReparations ||
    demandArmyCap ||
    unconditionalFullAnnexSelected;
  const canSignDemands =
    totalSpentPoints > 0 &&
    !isOverBudget &&
    (effectivePeaceScore >= 25 || (hasTerritoryDemand && canDemandTerritory)) &&
    (!hasTerritoryDemand || canDemandTerritory);

  const peaceAE = useMemo(
    () =>
      calculateProjectedPeaceAE({
        territories,
        demandedTerritoryIds: playerAssignedIds,
        isFullAnnex: isFullAnnexSelected && playerAssignedIds.length > 0,
        demandVassal: demandVassal && !isFullAnnexSelected,
        conquerorNation: playerNation,
        isDefensiveWar: !isPlayerAttackerSide,
      }),
    [
      territories,
      playerAssignedIds,
      isFullAnnexSelected,
      demandVassal,
      playerNation,
      isPlayerAttackerSide,
    ]
  );

  const filteredProvinceEntries = useMemo(() => {
    const q = provinceSearch.trim().toLocaleLowerCase("tr-TR");
    if (!q) return provinceEntries;
    return provinceEntries.filter((e) =>
      e.territory.name.toLocaleLowerCase("tr-TR").includes(q)
    );
  }, [provinceEntries, provinceSearch]);

  const toggleProvinceDemand = (territoryId: string) => {
    if (!canDemandTerritory) {
      sound.playClick();
      return;
    }
    sound.playClick();
    setSelectedTerritoryIds((prev) =>
      prev.includes(territoryId)
        ? prev.filter((id) => id !== territoryId)
        : [...prev, territoryId]
    );
  };

  const automaticCandidates = budgetInfo.capitalMainlandControlled && warBalanceScore < PEACE_TERRITORY_DEMAND_MIN_SCORE
    ? claimableEnemyProvinces.filter((t) => budgetInfo.enemyMainlandTerritoryIds.includes(t.id))
    : claimableEnemyProvinces;

  const handleSuggestNearest = () => {
    if (!canDemandTerritory) {
      sound.playClick();
      return;
    }
    sound.playClick();
    const suggested = suggestBorderNearestPeaceProvinces({
      claimableEnemyProvinces: automaticCandidates,
      allTerritories: territories,
      playerNationId,
      playerSideIds,
      victorNation: playerNation,
      enemyNation,
      availableBudget,
      victorProvinceCount,
      onlyOccupied: false,
      priorityTerritoryIds,
    });
    setSelectedTerritoryIds(suggested);
    setDemandVassal(false);
  };

  const selectPlayerOccupied = () => {
    if (!canDemandTerritory) {
      sound.playClick();
      return;
    }
    sound.playClick();
    setSelectedTerritoryIds(
      pickBudgetFittingPeaceProvinces({
        claimableEnemyProvinces:
          playerOccupiedEnemyProvinces.length > 0
            ? playerOccupiedEnemyProvinces.filter((t) => automaticCandidates.some((candidate) => candidate.id === t.id))
            : automaticCandidates,
        playerSideIds: [playerNationId],
        victorNation: playerNation,
        enemyNation,
        availableBudget,
        victorProvinceCount,
        onlyOccupied: true,
        priorityTerritoryIds,
      })
    );
  };

  const selectFullAnnexation = () => {
    if (!canDemandTerritory) {
      sound.playClick();
      return;
    }
    sound.playClick();
    if (canFullAnnexUnconditionally || (automaticCandidates.length === claimableEnemyProvinces.length && fullEnemyCost <= availableBudget)) {
      setSelectedTerritoryIds(provinceEntries.map((p) => p.territory.id));
      setDemandVassal(false);
    } else {
      setSelectedTerritoryIds(
        suggestBorderNearestPeaceProvinces({
          claimableEnemyProvinces: automaticCandidates,
          allTerritories: territories,
          playerNationId,
          playerSideIds,
          victorNation: playerNation,
          enemyNation,
          availableBudget,
          victorProvinceCount,
          onlyOccupied: false,
          priorityTerritoryIds,
        })
      );
      setDemandVassal(false);
    }
  };

  const cycleProvinceRecipient = (terr: Territory) => {
    if (!isPlayerWarLeader || warAllies.length === 0) return;
    sound.playClick();
    const options = [playerNationId, ...warAllies.map((a) => a.id)];
    const current = resolveRecipientForProvince(terr);
    const idx = options.indexOf(current);
    const nextRecip = options[(idx + 1) % options.length];
    setRecipientByTerritoryId((prev) => ({ ...prev, [terr.id]: nextRecip }));
    if (canDemandTerritory && !validSelectedIds.includes(terr.id)) {
      setSelectedTerritoryIds((prev) =>
        prev.includes(terr.id) ? prev : [...prev, terr.id]
      );
    }
  };

  if (!playerNation || !enemyNation) return null;
  const displayScore = warBalanceScore;
  if (liveMapMode) {
    const costMap = Object.fromEntries(provinceEntries.map((p) => [p.territory.id, p.pointCost]));
    const submitDemands = () => onResolvePeaceConference({ warId: war.id, mode: "PEACE_DEMANDS", demandedTerritoryIds: validSelectedIds, recipientByTerritoryId, grantAllyOccupationsToAllies, demandVassal: demandVassal && !isFullAnnexSelected, demandTribute, demandReparations, demandArmyCap: demandArmyCap && !isFullAnnexSelected, fullAnnexation: unconditionalFullAnnexSelected });
    return <LiveMapPeaceDock
      war={war} playerWars={playerWars} playerNation={playerNation} enemyNation={enemyNation} enemyAllies={enemyAllies} territories={territories}
      warBalanceScore={warBalanceScore} effectivePeaceScore={effectivePeaceScore} ourCasualties={ourCasualties ?? 0} enemyCasualties={enemyCasualties ?? 0}
      callableAllies={callableAllies} availableBudget={availableBudget} maxBudgetCapacity={maxBudgetCapacity} spentPoints={totalSpentPoints} canDemandTerritory={canDemandTerritory}
      isOverBudget={isOverBudget} selectedTerritoryIds={validSelectedIds} provinceCostById={costMap} provincePointCost={rawTerritoryCost}
      projectedAE={peaceAE.projectedTotal} triggersCoalition={peaceAE.triggersCoalition} remainingProvincesCount={remainingProvincesCount} canFullAnnexUnconditionally={canFullAnnexUnconditionally}
      unconditionalFullAnnexSelected={unconditionalFullAnnexSelected} isPlayerWarLeader={isPlayerWarLeader} hasAnyDemand={hasAnyDemand} hasTerritoryDemand={hasTerritoryDemand}
      demandVassal={demandVassal} demandTribute={demandTribute} demandReparations={demandReparations} demandArmyCap={demandArmyCap}
      occupiedCount={occupiedEnemyProvinces.length} claimableCount={claimableEnemyProvinces.length} onSelectWar={onSelectWar}
      onToggleProvince={toggleProvinceDemand} onSuggestProvinces={handleSuggestNearest} onSelectOccupied={selectPlayerOccupied}
      onClearProvinces={() => setSelectedTerritoryIds([])} onToggleFullAnnex={selectFullAnnexation}
      onToggleVassal={() => setDemandVassal((v) => !v)} onToggleTribute={() => setDemandTribute((v) => !v)}
      onToggleReparations={() => setDemandReparations((v) => !v)} onToggleArmyCap={() => setDemandArmyCap((v) => !v)}
      onSubmitDemands={submitDemands} onResolvePeaceConference={onResolvePeaceConference}
      onCallAllyToWar={onCallAllyToWar} onExpandFullView={() => onToggleLiveMapMode?.(false)} onClose={onClose}
    />;
  }

  return (
    <div
      className="peace-conference-overlay fixed inset-0 z-[70] flex items-center justify-center p-2 sm:p-4 [@media(max-height:540px)_and_(orientation:landscape)]:p-1 bg-black/82"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="unified-war-modal-title"
        tabIndex={-1}
        className="peace-conference-dialog w-full max-w-5xl max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-2rem)] [@media(max-height:540px)_and_(orientation:landscape)]:max-w-none [@media(max-height:540px)_and_(orientation:landscape)]:max-h-[calc(100dvh-0.5rem)] [@media(max-height:540px)_and_(orientation:landscape)]:h-[calc(100dvh-0.5rem)] [@media(max-height:540px)_and_(orientation:landscape)]:rounded-xl bg-[#14110e] border border-[#caa15a]/50 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-[#f3ead7]"
      >
        {/* Top Header + Active War Switcher */}
        <div className="px-3.5 sm:px-5 py-2.5 sm:py-3 [@media(max-height:540px)_and_(orientation:landscape)]:px-2.5 [@media(max-height:540px)_and_(orientation:landscape)]:py-1 [@media(max-height:540px)_and_(orientation:landscape)]:flex-nowrap [@media(max-height:540px)_and_(orientation:landscape)]:gap-1.5 bg-[#17120d] border-b border-[#caa15a]/35 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex items-center gap-1.5 px-2 py-1 rounded-xl bg-[#100d09] border border-[#caa15a]/35">
              <NationFlagCanvasBadge
                nationId={playerNation.id}
                flagCode={playerNation.flagCode}
                color={playerNation.color}
                width={26}
                height={18}
              />
              <AoH3GlyphSvg name="sword" className="w-3.5 h-3.5 text-[#e0b86e]" />
              <NationFlagCanvasBadge
                nationId={enemyNation.id}
                flagCode={enemyNation.flagCode}
                color={enemyNation.color}
                width={26}
                height={18}
              />
            </div>
            <div className="min-w-0">
              <h2
                id="unified-war-modal-title"
                className="font-display font-bold text-sm sm:text-base [@media(max-height:540px)_and_(orientation:landscape)]:text-xs [@media(max-height:540px)_and_(orientation:landscape)]:leading-tight text-[#faf3e3] truncate"
              >
                {war.name.replace(/\s*\((1440|2026)\)\s*/g, "")}
              </h2>
              <p className="text-[11px] text-[#c5b79e] [@media(max-height:540px)_and_(orientation:landscape)]:hidden">
                Barış Konferansı · Toprak skoru veya başkent ve ana kara kontrolü
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 min-w-0 shrink">
            {playerWars.length > 1 && (
              <select
                value={war.id}
                onChange={(e) => {
                  sound.playClick();
                  onSelectWar(e.target.value);
                }}
                aria-label="Aktif savaş seç"
                className="min-w-0 max-w-[min(15rem,35vw)] px-2.5 py-1.5 rounded-xl bg-[#100d09] border border-[#caa15a]/40 text-xs font-bold text-[#e0b86e]"
              >
                {playerWars.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            )}
            {onToggleLiveMapMode && (
              <button type="button" data-testid="peace-switch-live-map-btn" onClick={() => { sound.playClick(); onToggleLiveMapMode(true); }} className="shrink-0 px-2.5 py-1.5 rounded-xl bg-[#271e12] hover:bg-[#352919] border border-[#caa15a]/50 text-[11px] font-bold text-[#f0cf88] cursor-pointer whitespace-nowrap">
                Haritadan Seç
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Savaş masasını kapat"
              className="shrink-0 w-8 h-8 [@media(max-height:540px)_and_(orientation:landscape)]:w-7 [@media(max-height:540px)_and_(orientation:landscape)]:h-7 [@media(max-height:540px)_and_(orientation:landscape)]:rounded-lg bg-[#100d09] hover:bg-[#241c13] border border-[#caa15a]/30 flex items-center justify-center text-[#d8cbb5] hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Live Power Balance & Territory-Only War Score Strip */}
        <div className="px-4 py-2.5 [@media(max-height:540px)_and_(orientation:landscape)]:px-2.5 [@media(max-height:540px)_and_(orientation:landscape)]:py-1 [@media(max-height:540px)_and_(orientation:landscape)]:space-y-1 bg-[#1b1510] border-b border-[#caa15a]/25 space-y-1.5 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs [@media(max-height:540px)_and_(orientation:landscape)]:flex-nowrap [@media(max-height:540px)_and_(orientation:landscape)]:overflow-x-auto [@media(max-height:540px)_and_(orientation:landscape)]:text-[10.5px] [@media(max-height:540px)_and_(orientation:landscape)]:whitespace-nowrap">
            <span className="font-bold text-[#e0b86e] inline-flex items-center gap-1.5 shrink-0">
              <AoH3GlyphSvg name="shield" className="w-3.5 h-3.5 shrink-0" />
              <span data-testid="peace-our-casualties">
                Bizim Cephe: {formatTroopsShort(ourTotalArmy)} Asker · Kayıp:{" "}
                {formatTroopsShort(ourCasualties)}
              </span>
            </span>
            <span
              data-testid="war-balance-score-badge"
              className={`px-2.5 py-0.5 rounded-lg font-mono-num font-extrabold text-xs [@media(max-height:540px)_and_(orientation:landscape)]:text-[10.5px] [@media(max-height:540px)_and_(orientation:landscape)]:px-2 border shrink-0 ${
                displayScore >= PEACE_TERRITORY_DEMAND_MIN_SCORE
                  ? "bg-emerald-950/80 border-emerald-500/60 text-emerald-200"
                  : displayScore > 0
                  ? "bg-[#241c13] border-[#caa15a]/55 text-[#e0b86e]"
                  : displayScore < 0
                  ? "bg-rose-950/75 border-rose-500/55 text-rose-200"
                  : "bg-[#14100c] border-[#caa15a]/40 text-[#f3ead7]"
              }`}
            >
              Toprak Skoru: {displayScore > 0 ? `+${displayScore}%` : `${displayScore}%`} · İşgal:{" "}
              {occupiedEnemyProvinces.length}/{claimableEnemyProvinces.length} Şehir
              <span data-testid="peace-territory-score-requirement"> (Toprak Şartı: %{PEACE_TERRITORY_DEMAND_MIN_SCORE}+)</span>
            </span>
            <span className="font-bold text-rose-300 inline-flex items-center gap-1.5 shrink-0">
              <AoH3GlyphSvg name="sword" className="w-3.5 h-3.5 shrink-0" />
              <span data-testid="peace-enemy-casualties">
                Karşı Cephe: {formatTroopsShort(enemyTotalArmy)} Asker · Kayıp:{" "}
                {formatTroopsShort(enemyCasualties)}
              </span>
            </span>
          </div>
          <div className="w-full h-2.5 [@media(max-height:540px)_and_(orientation:landscape)]:h-1.5 rounded-md bg-rose-900/70 overflow-hidden flex border border-black/50">
            <div
              className="h-full bg-gradient-to-r from-[#8f6a34] to-[#e0b86e] transition-all duration-300"
              style={{ width: `${ourBarWidthPct}%` }}
            />
            <div
              className="h-full bg-gradient-to-r from-rose-600 to-rose-800 transition-all duration-300"
              style={{ width: `${100 - ourBarWidthPct}%` }}
            />
          </div>
        </div>

        {/* Scrollable Content — portrait: one column. Landscape (AoH3 Barış Konferansı): two independently
            scrolling panes — left: cephe özeti + teklif/bütçe, right: harita + toprak seçimi + şartlar. */}
        <div
          data-testid="peace-conference-body"
          className="peace-conference-body flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-5 flex flex-col gap-4 text-xs [@media(max-height:540px)_and_(orientation:landscape)]:grid [@media(max-height:540px)_and_(orientation:landscape)]:grid-cols-[minmax(0,46fr)_minmax(0,54fr)] [@media(max-height:540px)_and_(orientation:landscape)]:grid-rows-[minmax(0,1fr)] [@media(max-height:540px)_and_(orientation:landscape)]:gap-2 [@media(max-height:540px)_and_(orientation:landscape)]:p-2 [@media(max-height:540px)_and_(orientation:landscape)]:overflow-hidden"
        >
          {/* Left pane: war overview + peace offer builder + coalitions */}
          <div className="peace-conference-pane flex flex-col gap-4 min-w-0 [@media(max-height:540px)_and_(orientation:landscape)]:h-full [@media(max-height:540px)_and_(orientation:landscape)]:min-h-0 [@media(max-height:540px)_and_(orientation:landscape)]:gap-2 [@media(max-height:540px)_and_(orientation:landscape)]:overflow-y-auto [@media(max-height:540px)_and_(orientation:landscape)]:overscroll-contain [@media(max-height:540px)_and_(orientation:landscape)]:pr-0.5">
          {/* 2a. AoH3 tarzı barış panosu: bayraklar, barış puanı, talep karoları */}
          <div className="p-3.5 [@media(max-height:540px)_and_(orientation:landscape)]:p-2.5 rounded-2xl [@media(max-height:540px)_and_(orientation:landscape)]:rounded-xl bg-[#1b1510] border border-[#caa15a]/40 space-y-3 [@media(max-height:540px)_and_(orientation:landscape)]:space-y-2">
            {!isPlayerWarLeader && (
              <div className="px-3 py-2 rounded-xl border border-sky-500/40 bg-[#12161d] text-[11px] text-sky-100">
                Bu savaşın lideri müttefikiniz:{" "}
                <strong className="text-sky-200">
                  {(allyWarLeaderId &&
                    nations[allyWarLeaderId]?.name.replace(/\s*\((1440|2026)\)\s*$/, "")) ||
                    "Müttefik"}
                </strong>
                . Kendi işgal ettiğiniz şehirleri talep edebilir veya <strong>Ayrı Ateşkes</strong> ile çıkabilirsiniz.
              </div>
            )}
            <AoH3PeaceTreatyBoard
              embedded
              playerNation={playerNation}
              enemyNation={enemyNation}
              territories={territories}
              warBalanceScore={warBalanceScore}
              effectivePeaceScore={effectivePeaceScore}
              availableBudget={availableBudget}
              maxBudgetCapacity={maxBudgetCapacity}
              spentPoints={totalSpentPoints}
              canDemandTerritory={canDemandTerritory}
              isOverBudget={isOverBudget}
              selectedProvinceCount={validSelectedIds.length}
              provincePointCost={rawTerritoryCost}
              projectedAE={peaceAE.projectedTotal}
              triggersCoalition={peaceAE.triggersCoalition}
              remainingProvincesCount={remainingProvincesCount}
              canFullAnnexUnconditionally={canFullAnnexUnconditionally}
              unconditionalFullAnnexSelected={unconditionalFullAnnexSelected}
              demandVassal={demandVassal}
              demandTribute={demandTribute}
              demandReparations={demandReparations}
              demandArmyCap={demandArmyCap}
              onToggleFullAnnex={selectFullAnnexation}
              onToggleVassal={() => {
                sound.playClick();
                setDemandVassal((v) => !v);
              }}
              onToggleTribute={() => {
                sound.playClick();
                setDemandTribute((v) => !v);
              }}
              onToggleReparations={() => {
                sound.playClick();
                setDemandReparations((v) => !v);
              }}
              onToggleArmyCap={() => {
                sound.playClick();
                setDemandArmyCap((v) => !v);
              }}
            />

            {/* Explicit Ally Distribution Control Bar (shown whenever player has war allies!) */}
            {warAllies.length > 0 && isPlayerWarLeader && (
              <div
                data-testid="peace-ally-sharing-panel"
                className="p-2.5 rounded-xl bg-[#12161d] border border-sky-500/40 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <AoH3GlyphSvg name="users" className="w-4 h-4 text-sky-300 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-bold text-sky-200 text-xs">
                      Müttefiklere Toprak Paylaşımı ({warAllies.length} Müttefik)
                    </div>
                    <div className="text-[10.5px] text-sky-200/75">
                      Varsayılan olarak tüm toprakları <strong>siz</strong> alırsınız; isterseniz tek tek şehirden veya buradan müttefike pay verebilirsiniz.
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="peace-allies-keep-all-btn"
                    onClick={() => {
                      sound.playClick();
                      setGrantAllyOccupationsToAllies(false);
                      setRecipientByTerritoryId({});
                    }}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                      !grantAllyOccupationsToAllies &&
                      Object.values(recipientByTerritoryId).every(
                        (r) => r === playerNationId
                      )
                        ? "bg-emerald-700/80 border-emerald-400 text-white"
                        : "bg-[#1a1e26] hover:bg-[#242a35] border-sky-500/35 text-sky-200"
                    }`}
                  >
                    Tümünü Ben Al
                  </button>
                  <button
                    type="button"
                    data-testid="peace-allies-give-occ-btn"
                    onClick={() => {
                      sound.playClick();
                      setGrantAllyOccupationsToAllies(true);
                      setRecipientByTerritoryId({});
                    }}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                      grantAllyOccupationsToAllies
                        ? "bg-sky-600 border-sky-300 text-white"
                        : "bg-[#1a1e26] hover:bg-[#242a35] border-sky-500/35 text-sky-200"
                    }`}
                  >
                    Müttefik İşgallerini Müttefike Ver
                  </button>
                </div>
              </div>
            )}

          </div>

          {/* 1. War Coalitions & Call Ally Bar (lives inside Left pane so landscape stays strictly 2-column!) */}
          <div className="grid grid-cols-1 md:grid-cols-2 [@media(max-height:540px)_and_(orientation:landscape)]:grid-cols-1 gap-3 [@media(max-height:540px)_and_(orientation:landscape)]:gap-2">
            <div className="p-3 [@media(max-height:540px)_and_(orientation:landscape)]:p-2 rounded-xl bg-[#1b1510] border border-[#caa15a]/40 space-y-2.5 [@media(max-height:540px)_and_(orientation:landscape)]:space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#e0b86e] flex items-center gap-1.5">
                  <AoH3GlyphSvg name="shield" className="w-3.5 h-3.5" />
                  <span>Bizim Cephe &amp; Müttefikler ({playerSideIds.length})</span>
                </span>
                <span className="text-[11px] font-mono-num text-[#f3ead7]">
                  Güç Oranı: %{ourPowerPct}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {playerSideIds.map((nId) => {
                  const nat = nations[nId];
                  if (!nat) return null;
                  return (
                    <div
                      key={nId}
                      className="px-2 py-1 rounded-lg bg-[#120e0b] border border-[#caa15a]/30 flex items-center gap-1.5"
                    >
                      <NationFlagCanvasBadge
                        nationId={nat.id}
                        flagCode={nat.flagCode}
                        color={nat.color}
                        width={18}
                        height={12}
                      />
                      <span className="font-bold text-[#f3ead7] text-[11px]">
                        {nat.name.replace(/\s*\((1440|2026)\)\s*$/, "")}
                      </span>
                      <span className="text-[10px] font-mono-num text-[#e0b86e]">
                        {formatTroopsShort(armyByNation[nId] || 0)}
                      </span>
                    </div>
                  );
                })}
              </div>

              {callableAllies.length > 0 && (
                <div className="pt-1.5 border-t border-[#caa15a]/20 space-y-1.5">
                  <div className="text-[11px] font-bold text-[#e0b86e] flex items-center gap-1">
                    <AoH3GlyphSvg name="users" className="w-3.5 h-3.5" />
                    <span>Savaşa Çağrılabilir Müttefikler ({callableAllies.length}):</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {callableAllies.map((ally) => (
                      <button
                        key={ally.id}
                        type="button"
                        onClick={() => { sound.playWarHorn(); onCallAllyToWar(war.id, ally.id); }}
                        className="px-2.5 py-1 rounded-lg bg-[#241c13] hover:bg-[#31261a] border border-[#caa15a]/50 text-[#f3ead7] text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <NationFlagCanvasBadge
                          nationId={ally.id}
                          flagCode={ally.flagCode}
                          color={ally.color}
                          width={16}
                          height={11}
                        />
                        <AoH3GlyphSvg name="horn" className="w-3 h-3 text-[#e0b86e]" />
                        <span>{ally.name.replace(/\s*\((1440|2026)\)\s*$/, "")} Çağır</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="p-3 [@media(max-height:540px)_and_(orientation:landscape)]:p-2 rounded-xl bg-rose-950/20 border border-rose-500/35 space-y-2.5 [@media(max-height:540px)_and_(orientation:landscape)]:space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-rose-300 flex items-center gap-1.5">
                  <AoH3GlyphSvg name="sword" className="w-3.5 h-3.5" />
                  <span>Karşı Cephe &amp; Müttefikleri ({enemySideIds.length})</span>
                </span>
                <span className="text-[11px] font-mono-num text-rose-200">
                  Güç Oranı: %{100 - ourPowerPct}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {enemySideIds.map((nId) => {
                  const nat = nations[nId];
                  if (!nat) return null;
                  return (
                    <div
                      key={nId}
                      className="px-2 py-1 rounded-lg bg-black/45 border border-rose-500/30 flex items-center gap-1.5"
                    >
                      <NationFlagCanvasBadge
                        nationId={nat.id}
                        flagCode={nat.flagCode}
                        color={nat.color}
                        width={18}
                        height={12}
                      />
                      <span className="font-bold text-white text-[11px]">
                        {nat.name.replace(/\s*\((1440|2026)\)\s*$/, "")}
                      </span>
                      <span className="text-[10px] font-mono-num text-rose-300">
                        {formatTroopsShort(armyByNation[nId] || 0)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          </div>

          {/* Right pane: theater map + territory picker + treaty clauses */}
          <div className="peace-conference-pane flex flex-col gap-4 min-w-0 [@media(max-height:540px)_and_(orientation:landscape)]:h-full [@media(max-height:540px)_and_(orientation:landscape)]:min-h-0 [@media(max-height:540px)_and_(orientation:landscape)]:gap-2 [@media(max-height:540px)_and_(orientation:landscape)]:overflow-y-auto [@media(max-height:540px)_and_(orientation:landscape)]:overscroll-contain [@media(max-height:540px)_and_(orientation:landscape)]:pl-0.5">
          {/* 2b. Territory Demand & Treaty Clauses */}
          <div className="p-3.5 [@media(max-height:540px)_and_(orientation:landscape)]:p-2.5 rounded-2xl [@media(max-height:540px)_and_(orientation:landscape)]:rounded-xl bg-[#1b1510] border border-[#caa15a]/40 space-y-3 [@media(max-height:540px)_and_(orientation:landscape)]:space-y-2">
            {/* Formable Civilization Border Preview Bar inside Peace Conference */}
            {formableOptions.length > 0 && (
              <div
                data-testid="peace-formable-preview-bar"
                className="px-2.5 py-2 rounded-xl bg-[#14100b] border border-[#e0b86e]/40 flex flex-wrap items-center justify-between gap-2 text-[11px]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {activeFormableOption ? (
                    <NationFlagCanvasBadge
                      nationId={activeFormableOption.civ.id}
                      flagCode={activeFormableOption.civ.newFlagCode}
                      color={activeFormableOption.civ.newColor}
                      width={26}
                      height={17}
                    />
                  ) : (
                    <AoH3GlyphSvg name="crown" className="w-4 h-4 text-[#e0b86e] shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="font-bold text-[#f3ead7] flex items-center gap-1.5 flex-wrap">
                      <span>Hedef Medeniyet Sınırları</span>
                      {activeFormableOption &&
                        activeFormableOption.matchingEnemyIds.length > 0 && (
                          <span className="font-mono-num text-[10px] text-amber-300 font-extrabold">
                            · {activeFormableOption.matchingEnemyIds.length} kilit şehir bu savaşta
                          </span>
                        )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <select
                    aria-label="Hedef medeniyet sınırı seç"
                    data-testid="peace-formable-select"
                    value={activeFormableOption?.civ.id ?? ""}
                    onChange={(e) => {
                      sound.playClick();
                      const val = e.target.value || null;
                      setSelectedFormableId(val);
                      if (val) setShowFormableBorders(true);
                    }}
                    className="px-2 py-1 rounded-lg bg-[#0d0a07] border border-[#caa15a]/45 text-[11px] font-bold text-[#e0b86e] max-w-[180px]"
                  >
                    <option value="">Medeniyet Seç…</option>
                    {formableOptions.map((opt) => (
                      <option key={opt.civ.id} value={opt.civ.id}>
                        {opt.civ.name}
                        {opt.matchingEnemyIds.length > 0
                          ? ` (${opt.matchingEnemyIds.length} şehir)`
                          : ""}
                      </option>
                    ))}
                  </select>

                  {activeFormableOption && (
                    <button
                      type="button"
                      data-testid="peace-toggle-formable-borders-btn"
                      onClick={() => {
                        sound.playClick();
                        setShowFormableBorders((v) => !v);
                      }}
                      className={`px-2 py-1 rounded-lg border text-[10.5px] font-bold cursor-pointer ${
                        showFormableBorders
                          ? "bg-amber-500/20 border-amber-400 text-amber-200"
                          : "bg-[#1c1610] border-[#caa15a]/30 text-[#c5b79e]"
                      }`}
                    >
                      {showFormableBorders ? "Sınırlar Açık" : "Sınırları Göster"}
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Interactive SVG Theater Map for Direct Touch / Click Territory Selection */}
            {features.length > 0 && claimableEnemyProvinces.length > 0 && (
              <PeaceTheaterMap
                features={features}
                territories={territories}
                nations={nations}
                claimableEnemyProvinces={claimableEnemyProvinces}
                playerNationId={playerNationId}
                playerSideIds={playerSideIds}
                selectedTerritoryIds={validSelectedIds}
                recipientByTerritoryId={recipientByTerritoryId}
                grantAllyOccupationsToAllies={grantAllyOccupationsToAllies}
                isPlayerWarLeader={isPlayerWarLeader}
                allyWarLeaderId={allyWarLeaderId}
                canDemandTerritory={canDemandTerritory}
                warBalanceScore={warBalanceScore}
                provinceCostMap={provinceCostMap}
                borderHopMap={borderHopMap}
                formableHighlightTerritoryIds={activeFormableHighlightIds}
                formableHighlightName={activeFormableOption?.civ.name ?? null}
                onToggleProvince={toggleProvinceDemand}
              />
            )}

            {/* Territory Demand Toolbar + Search + Province List */}
            <div className="space-y-2 [@media(max-height:540px)_and_(orientation:landscape)]:space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-[#f3ead7] inline-flex items-center gap-1.5">
                  <AoH3GlyphSvg name="pin" className="w-3.5 h-3.5 text-[#e0b86e]" />
                  <span>
                    Toprak Seçimi ({validSelectedIds.length}/{provinceEntries.length} Seçili · {rawTerritoryCost}P
                    {warAllies.length > 0 && validSelectedIds.length > 0
                      ? ` · Sana: ${playerAssignedIds.length} · Müttefike: ${allyAssignedCount}`
                      : ""}
                    )
                  </span>
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="peace-suggest-btn"
                    disabled={!canDemandTerritory || availableBudget <= 0}
                    onClick={handleSuggestNearest}
                    title="Eyalet sınırınıza en yakın toprakları bütçenize göre otomatik önerir"
                    className="px-3 py-1 rounded-lg bg-gradient-to-r from-[#b8893a] to-[#e0b86e] hover:from-[#cca04f] hover:to-[#f0c778] disabled:opacity-40 disabled:cursor-not-allowed text-[#14100c] text-[11px] font-extrabold cursor-pointer inline-flex items-center gap-1 shadow"
                  >
                    <AoH3GlyphSvg name="compass" className="w-3.5 h-3.5" />
                    <span>
                      {activeFormableOption && activeFormableOption.matchingEnemyIds.length > 0
                        ? "Öner (Medeniyet + Sınır)"
                        : "Öner (Sınıra En Yakın)"}
                    </span>
                  </button>
                  <button
                    type="button"
                    data-testid="peace-select-player-occupied-btn"
                    disabled={!canDemandTerritory || playerOccupiedEnemyProvinces.length === 0}
                    onClick={selectPlayerOccupied}
                    className="px-2.5 py-1 rounded-lg bg-[#241c13] hover:bg-[#31261a] disabled:opacity-40 disabled:cursor-not-allowed border border-[#caa15a]/55 text-[#e0b86e] text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
                  >
                    <AoH3GlyphSvg name="bolt" className="w-3 h-3" />
                    <span>Senin İşgalin ({playerOccupiedEnemyProvinces.length})</span>
                  </button>
                  <button
                    type="button"
                    data-testid="peace-select-max-btn"
                    disabled={!canDemandTerritory || availableBudget <= 0}
                    onClick={selectFullAnnexation}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1 ${
                      isFullAnnexSelected
                        ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14110e] border-[#f3ead7]/60"
                        : "bg-[#1d1710] hover:bg-[#2a2117] border-[#caa15a]/45 text-[#f3ead7]"
                    }`}
                  >
                    <AoH3GlyphSvg name="flag" className="w-3 h-3" />
                    <span>
                      {canFullAnnexUnconditionally
                        ? `Komple İlhak Et (${provinceEntries.length} il · Tek Tık)`
                        : fullEnemyCost <= availableBudget
                        ? `Tam İlhak (${fullEnemyCost}P)`
                        : `Maksimum Seç (${fullEnemyCost}P)`}
                    </span>
                  </button>
                  {validSelectedIds.length > 0 && (
                    <button
                      type="button"
                      data-testid="peace-clear-selection-btn"
                      onClick={() => {
                        sound.playClick();
                        setSelectedTerritoryIds([]);
                      }}
                      className="px-2 py-1 rounded-lg bg-[#120e0b] hover:bg-[#1e1813] border border-[#caa15a]/25 text-[#c5b79e] text-[11px] font-semibold cursor-pointer"
                    >
                      Temizle
                    </button>
                  )}
                </div>
              </div>

              {/* Search bar for large maps */}
              {provinceEntries.length > 8 && (
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#a9987a] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={provinceSearch}
                    onChange={(e) => setProvinceSearch(e.target.value)}
                    placeholder="Eyalet veya şehir adıyla ara..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#0e0b08] border border-[#caa15a]/30 text-xs text-[#f3ead7] placeholder:text-[#7f715a] focus:outline-none focus:border-[#e0b86e]"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 [@media(max-height:540px)_and_(orientation:landscape)]:grid-cols-2 [@media(max-height:540px)_and_(orientation:landscape)]:lg:grid-cols-3 gap-1.5 [@media(max-height:540px)_and_(orientation:landscape)]:gap-1 max-h-52 [@media(max-height:540px)_and_(orientation:landscape)]:max-h-40 overflow-y-auto p-1.5 rounded-xl bg-[#0e0b08] border border-[#caa15a]/20">
                {filteredProvinceEntries.map(
                  ({
                    territory,
                    isOccupiedByPlayer,
                    isOccupiedByAlly,
                    devScore,
                    pointCost,
                    hopDist,
                  }) => {
                    const isSelected = validSelectedIds.includes(territory.id);
                    const isFormableTarget = activeFormableHighlightSet.has(territory.id);
                    const recipId = resolveRecipientForProvince(territory);
                    const isForAlly = recipId !== playerNationId;
                    const recipName =
                      recipId === playerNationId
                        ? "Bana"
                        : (nations[recipId]?.name.replace(/\s*\((1440|2026)\)\s*$/, "") ||
                            "Müttefik");
                    const occAllyName = isOccupiedByAlly
                      ? nations[territory.ownerId]?.name.replace(
                          /\s*\((1440|2026)\)\s*$/,
                          ""
                        ) || "Müttefik"
                      : "";

                    return (
                      <div
                        key={territory.id}
                        className={`rounded-lg border transition-all flex flex-col justify-between gap-1 p-2 ${
                          isSelected
                            ? isForAlly
                              ? "bg-[#152436] border-sky-400 text-[#f3ead7] shadow"
                              : "bg-[#192b22] border-[#e0b86e] text-[#f3ead7] shadow"
                            : isFormableTarget
                            ? "bg-[#221a0f] border-amber-400/75 text-[#faf1de] shadow"
                            : isOccupiedByPlayer
                            ? "bg-[#1d1710] border-[#caa15a]/50 text-[#f3ead7]"
                            : isOccupiedByAlly
                            ? "bg-[#141a22] border-sky-500/35 text-[#d7e6f7]"
                            : "bg-[#120e0b] border-[#caa15a]/20 text-[#c5b79e]"
                        } ${!canDemandTerritory ? "opacity-65" : ""}`}
                      >
                        <button
                          type="button"
                          data-testid={`peace-province-btn-${territory.id}`}
                          disabled={!canDemandTerritory}
                          onClick={() => toggleProvinceDemand(territory.id)}
                          className="w-full text-left flex items-start justify-between gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-[11px] truncate flex items-center gap-1">
                              {isFormableTarget && (
                                <AoH3GlyphSvg
                                  name="crown"
                                  className="w-3 h-3 text-amber-400 shrink-0"
                                />
                              )}
                              <span>{territory.name.replace(/^★\s*/, "")}</span>
                            </div>
                            <div className="text-[10px] text-[#c5b79e] flex flex-wrap items-center gap-1 mt-0.5">
                              {hopDist === 1 && (
                                <span className="text-emerald-300 font-bold">
                                  Sınırda ·
                                </span>
                              )}
                              <span className="inline-flex items-center gap-0.5">
                                <AoH3GlyphSvg
                                  name="star"
                                  className="w-2.5 h-2.5 text-[#caa15a]"
                                />
                                <span>{devScore}</span>
                              </span>
                              {isOccupiedByPlayer && (
                                <span className="text-[#e0b86e] font-semibold">
                                  · İşgalimiz
                                </span>
                              )}
                              {isOccupiedByAlly && (
                                <span className="text-sky-300 font-semibold truncate max-w-[90px]">
                                  · {occAllyName}
                                </span>
                              )}
                            </div>
                          </div>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-mono-num font-extrabold shrink-0 ${
                              isSelected
                                ? "bg-[#e0b86e] text-[#14100c]"
                                : "bg-[#14100c] text-[#e0b86e] border border-[#caa15a]/30"
                            }`}
                          >
                            {pointCost}P
                          </span>
                        </button>

                        {warAllies.length > 0 && isPlayerWarLeader && (
                          <button
                            type="button"
                            data-testid={`peace-recipient-${territory.id}`}
                            disabled={!canDemandTerritory}
                            onClick={() => cycleProvinceRecipient(territory)}
                            className={`w-full px-1.5 py-0.5 rounded text-[10px] font-bold border text-center cursor-pointer disabled:cursor-not-allowed truncate ${
                              isForAlly
                                ? "bg-sky-900/60 hover:bg-sky-800/70 border-sky-400/55 text-sky-200"
                                : "bg-[#241c13] hover:bg-[#31261a] border-[#caa15a]/40 text-[#e0b86e]"
                            }`}
                          >
                            Verilecek: {recipName}
                          </button>
                        )}
                      </div>
                    );
                  }
                )}
              </div>
            </div>

          </div>
          </div>
        </div>

        {/* Bottom Unified Action Bar: Peace Demand / White Peace / Surrender */}
        <div className="px-3.5 sm:px-5 py-3 [@media(max-height:540px)_and_(orientation:landscape)]:px-2.5 [@media(max-height:540px)_and_(orientation:landscape)]:py-1.5 [@media(max-height:540px)_and_(orientation:landscape)]:flex-nowrap bg-[#17120d] border-t border-[#caa15a]/35 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div data-testid="peace-action-scroll" role="group" aria-label="Barış işlemleri; yatay kaydırılabilir" tabIndex={0} className="flex flex-wrap items-center gap-2 min-w-0 [@media(max-height:540px)_and_(orientation:landscape)]:flex-1 [@media(max-height:540px)_and_(orientation:landscape)]:flex-nowrap [@media(max-height:540px)_and_(orientation:landscape)]:overflow-x-auto [@media(max-height:540px)_and_(orientation:landscape)]:overscroll-x-contain">
            <button
              type="button"
              data-testid="peace-sign-demands-btn"
              disabled={!canSignDemands}
              title={
                hasTerritoryDemand && !canDemandTerritory
                  ? `Toprak talep edebilmek için en az %${PEACE_TERRITORY_DEMAND_MIN_SCORE} toprak skoru gerekir (Mevcut: %${displayScore})`
                  : effectivePeaceScore < 25 && !(hasTerritoryDemand && canDemandTerritory)
                  ? `Barış antlaşması için en az +25% Savaş Skoru gereklidir`
                  : undefined
              }
              onClick={() => { sound.playTreaty(); onResolvePeaceConference({
                warId: war.id,
                mode: "PEACE_DEMANDS",
                demandedTerritoryIds: validSelectedIds,
                recipientByTerritoryId,
                grantAllyOccupationsToAllies,
                demandVassal: demandVassal && !isFullAnnexSelected,
                demandTribute,
                demandReparations,
                demandArmyCap: demandArmyCap && !isFullAnnexSelected,
                fullAnnexation: unconditionalFullAnnexSelected,
              }); }}
              className="min-h-[40px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[32px] px-4 [@media(max-height:540px)_and_(orientation:landscape)]:px-3 py-2 [@media(max-height:540px)_and_(orientation:landscape)]:py-1 rounded-xl [@media(max-height:540px)_and_(orientation:landscape)]:rounded-lg bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:from-[#d9b26b] hover:to-[#ecc77f] disabled:opacity-45 disabled:cursor-not-allowed text-[#14110e] font-extrabold text-xs [@media(max-height:540px)_and_(orientation:landscape)]:text-[11px] shadow-lg flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <AoH3GlyphSvg
                name={
                  (effectivePeaceScore < 25 && !(hasTerritoryDemand && canDemandTerritory)) || (hasTerritoryDemand && !canDemandTerritory)
                    ? "lock"
                    : "scroll"
                }
                className="w-3.5 h-3.5 shrink-0"
              />
              <span>
                {!canDemandTerritory && hasTerritoryDemand
                  ? `Toprak Talebi için %${PEACE_TERRITORY_DEMAND_MIN_SCORE}+ Şartı`
                  : effectivePeaceScore < 25 && !(hasTerritoryDemand && canDemandTerritory)
                  ? "Barış İmzala (+25% Skor Şartı)"
                  : unconditionalFullAnnexSelected
                  ? `Komple İlhak Et (${validSelectedIds.length} il · ${enemyNation.name} haritadan silinir)`
                  : `Barış Talebini İmzala (${totalSpentPoints}/${availableBudget} Puan)`}
              </span>
            </button>

            {!isPlayerWarLeader ? (
              <button
                type="button"
                data-testid="separate-peace-btn"
                onClick={() =>
                  onResolvePeaceConference({
                    warId: war.id,
                    mode: "SEPARATE_PEACE",
                  })
                }
                className="min-h-[40px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[32px] px-3.5 [@media(max-height:540px)_and_(orientation:landscape)]:px-2.5 py-2 [@media(max-height:540px)_and_(orientation:landscape)]:py-1 rounded-xl [@media(max-height:540px)_and_(orientation:landscape)]:rounded-lg bg-[#211a12] hover:bg-[#2c2318] border border-[#caa15a]/45 text-[#f3ead7] font-bold text-xs [@media(max-height:540px)_and_(orientation:landscape)]:text-[11px] flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <AoH3GlyphSvg
                  name="dove"
                  className="w-3.5 h-3.5 text-[#e0b86e] shrink-0"
                />
                <span>Savaştan Çekil (Ayrı Ateşkes)</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={effectivePeaceScore < 25}
                title={
                  effectivePeaceScore < 25
                    ? `Beyaz barış için en az +25% Savaş Skoru gereklidir (Mevcut: %${displayScore})`
                    : undefined
                }
                onClick={() =>
                  onResolvePeaceConference({
                    warId: war.id,
                    mode: "WHITE_PEACE",
                  })
                }
                className="min-h-[40px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[32px] px-3.5 [@media(max-height:540px)_and_(orientation:landscape)]:px-2.5 py-2 [@media(max-height:540px)_and_(orientation:landscape)]:py-1 rounded-xl [@media(max-height:540px)_and_(orientation:landscape)]:rounded-lg bg-[#211a12] hover:bg-[#2c2318] disabled:opacity-45 disabled:cursor-not-allowed border border-[#caa15a]/35 text-[#f3ead7] font-bold text-xs [@media(max-height:540px)_and_(orientation:landscape)]:text-[11px] flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <AoH3GlyphSvg
                  name={effectivePeaceScore < 25 ? "lock" : "dove"}
                  className="w-3.5 h-3.5 text-[#e0b86e] shrink-0"
                />
                <span>
                  {effectivePeaceScore < 25
                    ? "Galipsiz Barış (+25% Şart)"
                    : "Galipsiz Barış (Beyaz Barış)"}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                onResolvePeaceConference({
                  warId: war.id,
                  mode: "SURRENDER",
                })
              }
              className="min-h-[40px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[32px] px-3.5 [@media(max-height:540px)_and_(orientation:landscape)]:px-2.5 py-2 [@media(max-height:540px)_and_(orientation:landscape)]:py-1 rounded-xl [@media(max-height:540px)_and_(orientation:landscape)]:rounded-lg bg-rose-950/80 hover:bg-rose-900 border border-rose-500/50 text-rose-200 font-bold text-xs [@media(max-height:540px)_and_(orientation:landscape)]:text-[11px] flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <AoH3GlyphSvg name="flag" className="w-3.5 h-3.5 shrink-0" />
              <span>Teslim Ol</span>
            </button>
          </div>

          <button
            type="button"
            data-testid="peace-return-map-btn"
            onClick={onClose}
            className="min-h-[40px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[32px] px-3.5 [@media(max-height:540px)_and_(orientation:landscape)]:px-2.5 py-2 [@media(max-height:540px)_and_(orientation:landscape)]:py-1 rounded-xl [@media(max-height:540px)_and_(orientation:landscape)]:rounded-lg bg-[#120e0b] hover:bg-[#1e1813] border border-[#caa15a]/35 text-[#e6d7bd] font-semibold text-xs [@media(max-height:540px)_and_(orientation:landscape)]:text-[11px] shrink-0 whitespace-nowrap cursor-pointer"
          >
            Haritaya Dön
          </button>
        </div>
      </div>
    </div>
  );
};
