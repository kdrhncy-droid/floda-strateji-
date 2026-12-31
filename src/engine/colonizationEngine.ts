import {
  Nation,
  Territory,
  WorldNewsEvent,
} from '../types/game';
import {
  applyScenarioColonizationFrontiers,
  evaluateScenarioFrontierStatus,
  UNCLAIMED_OWNER_ID,
} from './world/scenarioColonizationFrontiers';

export {
  UNCLAIMED_OWNER_ID,
  evaluateScenarioFrontierStatus,
  applyScenarioColonizationFrontiers,
};
export const EXPLORATION_GOLD_COST = 120;
export const EXPLORATION_DURATION_DAYS = 14;
export const COLONIZATION_GOLD_COST = 180;
export const COLONIZATION_MANPOWER_COST = 1200;
export const COLONIZATION_DURATION_DAYS = 20;

/**
 * Checks whether `nationId` can reach `territory` for exploration or colonization
 * (either via an adjacent owned province, a stationed army in or adjacent to `territory`,
 * or via sea from any owned coastal port when `territory.isCoastal` or adjacent to an explored province).
 */
export function canNationReachFrontier(
  nationId: string,
  territory: Territory,
  territories: Record<string, Territory>
): { reachable: boolean; reason?: string; sourceTerritoryId?: string } {
  // 1. Direct land neighbor owned by nationId or explored neighbor
  for (const nId of territory.neighbors) {
    const nb = territories[nId];
    if (!nb) continue;
    if (nb.ownerId === nationId && !nb.isOccupied) {
      return { reachable: true, sourceTerritoryId: nb.id };
    }
    if (
      Array.isArray(nb.stationedArmies) &&
      nb.stationedArmies.some((sa) => sa.ownerId === nationId && sa.troops > 0)
    ) {
      return { reachable: true, sourceTerritoryId: nb.id };
    }
  }

  // 2. Army already stationed inside the territory
  if (
    Array.isArray(territory.stationedArmies) &&
    territory.stationedArmies.some(
      (sa) => sa.ownerId === nationId && sa.troops > 0
    )
  ) {
    return { reachable: true, sourceTerritoryId: territory.id };
  }

  // 3. Maritime colonial reach: if the nation owns any coastal province, it can launch naval exploration
  //    to any coastal frontier OR any frontier adjacent to an already-explored province!
  const ownedProvs = Object.values(territories).filter(
    (t) => t && t.ownerId === nationId && !t.isOccupied
  );
  const ownedCoastal = ownedProvs.find((t) => Boolean(t.isCoastal));
  const hasExploredNeighbor = territory.neighbors.some(
    (nId) => territories[nId] && !territories[nId].isUnexplored
  );

  if (ownedCoastal && (territory.isCoastal || hasExploredNeighbor)) {
    return { reachable: true, sourceTerritoryId: ownedCoastal.id };
  }

  // 4. Fallback: if the nation has any province at all and is exploring an edge of Terra Incognita
  if (ownedProvs.length > 0 && hasExploredNeighbor) {
    return { reachable: true, sourceTerritoryId: ownedProvs[0].id };
  }

  return {
    reachable: false,
    reason:
      'Bu bölgeye sefer göndermek için komşu bir eyalete, kıyı limanına veya sınırda keşfedilmiş bir güzergâha ihtiyacınız var.',
  };
}

/**
 * Starts an Exploration Expedition (`Keşif Seferi`) on an unexplored territory.
 */
export function startTerritoryExplorationOrder(params: {
  nationId: string;
  territoryId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  expeditionTroops?: number;
  freeFromArmyArrival?: boolean;
}): {
  ok: boolean;
  toast: string;
  updatedNations?: Record<string, Nation>;
  updatedTerritories?: Record<string, Territory>;
} {
  const {
    nationId,
    territoryId,
    nations,
    territories,
    expeditionTroops = 1000,
    freeFromArmyArrival = false,
  } = params;

  const nation = nations[nationId];
  const terr = territories[territoryId];
  if (!nation || !terr) {
    return { ok: false, toast: 'Hedef bölge bulunamadı.' };
  }
  if (!terr.isUnexplored) {
    return { ok: false, toast: `${terr.name} zaten keşfedilmiş durumda.` };
  }
  if (terr.explorationProgress) {
    return {
      ok: false,
      toast: `${terr.name} bölgesinde zaten bir keşif seferi yürütülüyor (%${Math.round(
        (terr.explorationProgress.progressDays /
          Math.max(1, terr.explorationProgress.totalDays)) *
          100
      )}).`,
    };
  }

  if (!freeFromArmyArrival) {
    const reach = canNationReachFrontier(nationId, terr, territories);
    if (!reach.reachable) {
      return { ok: false, toast: reach.reason || 'Bölgeye ulaşılamıyor.' };
    }
    if (nation.treasury < EXPLORATION_GOLD_COST) {
      return {
        ok: false,
        toast: `Keşif seferi için ${EXPLORATION_GOLD_COST} Altın gerekli (Mevcut: ${Math.floor(
          nation.treasury
        )}).`,
      };
    }
  }

  const nextNations = freeFromArmyArrival
    ? nations
    : {
        ...nations,
        [nationId]: {
          ...nation,
          treasury: nation.treasury - EXPLORATION_GOLD_COST,
        },
      };

  const nextTerritories = {
    ...territories,
    [territoryId]: {
      ...terr,
      explorationProgress: {
        nationId,
        progressDays: 0,
        totalDays: EXPLORATION_DURATION_DAYS,
        expeditionTroops,
      },
    },
  };

  return {
    ok: true,
    toast: `${terr.name} bölgesine Keşif Seferi başlatıldı (${EXPLORATION_DURATION_DAYS} gün).`,
    updatedNations: nextNations,
    updatedTerritories: nextTerritories,
  };
}

/**
 * Starts a Colonization Order (`Koloni Kur / İskân Et`) on an explored unclaimed territory.
 */
export function startTerritoryColonizationOrder(params: {
  nationId: string;
  territoryId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  expeditionTroops?: number;
  freeFromArmyArrival?: boolean;
}): {
  ok: boolean;
  toast: string;
  updatedNations?: Record<string, Nation>;
  updatedTerritories?: Record<string, Territory>;
} {
  const {
    nationId,
    territoryId,
    nations,
    territories,
    expeditionTroops = 1500,
    freeFromArmyArrival = false,
  } = params;

  const nation = nations[nationId];
  const terr = territories[territoryId];
  if (!nation || !terr) {
    return { ok: false, toast: 'Hedef bölge bulunamadı.' };
  }
  if (terr.isUnexplored) {
    return {
      ok: false,
      toast: `${terr.name} henüz keşfedilmedi! Önce Keşif Seferi göndermelisiniz.`,
    };
  }
  if (!terr.isUnclaimed && terr.ownerId !== UNCLAIMED_OWNER_ID) {
    return {
      ok: false,
      toast: `${terr.name} sahipsiz bir toprak değil.`,
    };
  }
  if (terr.colonizationProgress) {
    const activeOwner = nations[terr.colonizationProgress.nationId]?.name || 'Bir devlet';
    return {
      ok: false,
      toast: `${terr.name} bölgesinde ${activeOwner} tarafından koloni kuruluyor (%${Math.round(
        (terr.colonizationProgress.progressDays /
          Math.max(1, terr.colonizationProgress.totalDays)) *
          100
      )}).`,
    };
  }

  if (!freeFromArmyArrival) {
    const reach = canNationReachFrontier(nationId, terr, territories);
    if (!reach.reachable) {
      return { ok: false, toast: reach.reason || 'Bölgeye ulaşılamıyor.' };
    }
    if (nation.treasury < COLONIZATION_GOLD_COST) {
      return {
        ok: false,
        toast: `Koloni kurmak için ${COLONIZATION_GOLD_COST} Altın gerekli (Mevcut: ${Math.floor(
          nation.treasury
        )}).`,
      };
    }
  }

  const deductedManpower = freeFromArmyArrival
    ? 0
    : Math.min(nation.manpower, COLONIZATION_MANPOWER_COST);

  const nextNations = freeFromArmyArrival
    ? nations
    : {
        ...nations,
        [nationId]: {
          ...nation,
          treasury: nation.treasury - COLONIZATION_GOLD_COST,
          manpower: Math.max(0, nation.manpower - deductedManpower),
        },
      };

  const nextTerritories = {
    ...territories,
    [territoryId]: {
      ...terr,
      colonizationProgress: {
        nationId,
        progressDays: 0,
        totalDays: COLONIZATION_DURATION_DAYS,
        expeditionTroops: Math.max(1200, expeditionTroops),
      },
    },
  };

  return {
    ok: true,
    toast: `${terr.name} bölgesinde Koloni İskânı başlatıldı (${COLONIZATION_DURATION_DAYS} gün).`,
    updatedNations: nextNations,
    updatedTerritories: nextTerritories,
  };
}

/**
 * Advances active Exploration and Colonization orders every daily tick, and triggers
 * periodic AI exploration & colonization of reachable unclaimed lands.
 */
export function advanceDailyExplorationAndColonization(params: {
  tick: number;
  playerNationId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  formatDate: (tick: number) => string;
}): {
  changed: boolean;
  playerAlerts: string[];
  newsItems: WorldNewsEvent[];
} {
  const { tick, playerNationId, nations, territories, formatDate } = params;
  let changed = false;
  const playerAlerts: string[] = [];
  const newsItems: WorldNewsEvent[] = [];

  // 1. Advance active exploration & colonization orders (immutably so worker delta sync sees new refs)
  for (const rawTerr of Object.values(territories)) {
    if (!rawTerr) continue;
    let terr = rawTerr;
    let terrChanged = false;

    if (terr.explorationProgress) {
      const order = terr.explorationProgress;
      const explorer = nations[order.nationId];
      if (!explorer || explorer.isEliminated) {
        terr = { ...terr, explorationProgress: null };
        terrChanged = true;
      } else {
        const hasStationedArmy = Boolean(
          terr.stationedArmies?.some(
            (sa) => sa.ownerId === order.nationId && sa.troops > 0
          )
        );
        const nextDays = order.progressDays + (hasStationedArmy ? 2 : 1);
        if (nextDays >= order.totalDays) {
          const shouldAutoColonize =
            Boolean(terr.isUnclaimed) &&
            (hasStationedArmy || (order.expeditionTroops ?? 0) >= 1200);
          terr = {
            ...terr,
            isUnexplored: false,
            explorationProgress: null,
            ...(shouldAutoColonize
              ? {
                  colonizationProgress: {
                    nationId: order.nationId,
                    progressDays: 0,
                    totalDays: COLONIZATION_DURATION_DAYS,
                    expeditionTroops: Math.max(1500, order.expeditionTroops || 1500),
                  },
                }
              : {}),
          };
          nations[order.nationId] = {
            ...explorer,
            treasury: explorer.treasury + 45,
            prestige: (explorer.prestige ?? 100) + 8,
            researchPoints: explorer.researchPoints + 4,
          };
          terrChanged = true;

          if (order.nationId === playerNationId) {
            playerAlerts.push(
              `Keşif Tamamlandı: ${terr.name} haritaya açıldı! (+45 Altın, +8 Prestij)`
            );
          }
        } else {
          terr = {
            ...terr,
            explorationProgress: {
              ...order,
              progressDays: nextDays,
            },
          };
          terrChanged = true;
        }
      }
    }

    if (terr.colonizationProgress) {
      const order = terr.colonizationProgress;
      const colonizer = nations[order.nationId];
      if (!colonizer || colonizer.isEliminated) {
        terr = { ...terr, colonizationProgress: null };
        terrChanged = true;
      } else {
        const hasStationedArmy = Boolean(
          terr.stationedArmies?.some(
            (sa) => sa.ownerId === order.nationId && sa.troops > 0
          )
        );
        const nextDays = order.progressDays + (hasStationedArmy ? 2 : 1);
        if (nextDays >= order.totalDays) {
          const stationedFromOwner = (terr.stationedArmies || [])
            .filter((sa) => sa.ownerId === order.nationId)
            .reduce((s, sa) => s + sa.troops, 0);
          const remainingOtherStationed = (terr.stationedArmies || []).filter(
            (sa) => sa.ownerId !== order.nationId
          );
          const newGarrison = Math.max(
            1500,
            order.expeditionTroops + stationedFromOwner
          );

          terr = {
            ...terr,
            ownerId: order.nationId,
            coreOwnerId: order.nationId,
            isUnclaimed: false,
            isUnexplored: false,
            colonizationProgress: null,
            explorationProgress: null,
            assimilation: 100,
            isAssimilating: false,
            unrest: 2,
            garrison: newGarrison,
            units: { infantry: newGarrison, armor: 0, airDrone: 0 },
            stationedArmies:
              remainingOtherStationed.length > 0 ? remainingOtherStationed : undefined,
          };
          terrChanged = true;

          if (order.nationId === playerNationId) {
            playerAlerts.push(
              `Yeni Koloni Kuruldu: ${terr.name} artık devletimizin toprağı!`
            );
          }
          newsItems.push({
            id: `news_colony_${tick}_${terr.id}`,
            tick,
            dateStr: formatDate(tick),
            title: `Yeni Koloni: ${terr.name}`,
            description: `${colonizer.name}, sahipsiz ${terr.name} bölgesini iskân ederek topraklarına kattı.`,
            type: 'ECONOMY',
          });
        } else {
          terr = {
            ...terr,
            colonizationProgress: {
              ...order,
              progressDays: nextDays,
            },
          };
          terrChanged = true;
        }
      }
    }

    if (terrChanged) {
      territories[terr.id] = terr;
      changed = true;
    }
  }

  // 2. Periodic AI Exploration & Colonization (every 6 ticks so AI powers actively expand into unclaimed frontiers)
  if (tick > 0 && tick % 6 === 0) {
    const unclaimedList = Object.values(territories).filter(
      (t) =>
        t &&
        (t.isUnclaimed || t.ownerId === UNCLAIMED_OWNER_ID) &&
        !t.explorationProgress &&
        !t.colonizationProgress
    );

    if (unclaimedList.length > 0) {
      const HISTORICAL_COLONIZERS = new Set([
        '724', '620', '826', '250', '528', '643', '792', '208', '752', '840', '124', '076',
      ]);

      // Pick up to 2 eligible AI nations per 6-day cycle
      const activeOrdersByNation: Record<string, number> = {};
      for (const t of Object.values(territories)) {
        if (t?.explorationProgress) {
          activeOrdersByNation[t.explorationProgress.nationId] =
            (activeOrdersByNation[t.explorationProgress.nationId] || 0) + 1;
        }
        if (t?.colonizationProgress) {
          activeOrdersByNation[t.colonizationProgress.nationId] =
            (activeOrdersByNation[t.colonizationProgress.nationId] || 0) + 1;
        }
      }

      const candidateAiNations = Object.values(nations).filter(
        (n) =>
          n &&
          !n.isEliminated &&
          n.id !== playerNationId &&
          n.treasury >= 240 &&
          (activeOrdersByNation[n.id] || 0) < (HISTORICAL_COLONIZERS.has(n.id) ? 3 : 1)
      );

      candidateAiNations.sort((a, b) => {
        const aCol = HISTORICAL_COLONIZERS.has(a.id) ? 1 : 0;
        const bCol = HISTORICAL_COLONIZERS.has(b.id) ? 1 : 0;
        if (aCol !== bCol) return bCol - aCol;
        return b.treasury - a.treasury;
      });

      const claimedThisCycle = new Set<string>();
      let launched = 0;
      for (const aiNat of candidateAiNations) {
        if (launched >= 2) break;
        // Prefer adjacent unclaimed land first, then coastal unclaimed land for maritime powers
        const target =
          unclaimedList.find(
            (t) =>
              !claimedThisCycle.has(t.id) &&
              t.neighbors.some(
                (nbId) =>
                  territories[nbId]?.ownerId === aiNat.id &&
                  !territories[nbId]?.isOccupied
              )
          ) ||
          (HISTORICAL_COLONIZERS.has(aiNat.id)
            ? unclaimedList.find(
                (t) =>
                  !claimedThisCycle.has(t.id) &&
                  Boolean(t.isCoastal) &&
                  canNationReachFrontier(aiNat.id, t, territories).reachable
              )
            : undefined);

        if (!target) continue;
        claimedThisCycle.add(target.id);

        if (target.isUnexplored) {
          territories[target.id] = {
            ...target,
            explorationProgress: {
              nationId: aiNat.id,
              progressDays: 0,
              totalDays: EXPLORATION_DURATION_DAYS,
              expeditionTroops: 1200,
            },
          };
          nations[aiNat.id] = {
            ...aiNat,
            treasury: Math.max(0, aiNat.treasury - EXPLORATION_GOLD_COST),
          };
          changed = true;
          launched++;
        } else {
          territories[target.id] = {
            ...target,
            colonizationProgress: {
              nationId: aiNat.id,
              progressDays: 0,
              totalDays: COLONIZATION_DURATION_DAYS,
              expeditionTroops: 1500,
            },
          };
          nations[aiNat.id] = {
            ...aiNat,
            treasury: Math.max(0, aiNat.treasury - COLONIZATION_GOLD_COST),
          };
          changed = true;
          launched++;
        }
      }
    }
  }

  return { changed, playerAlerts, newsItems };
}
