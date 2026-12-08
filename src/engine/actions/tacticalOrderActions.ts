import {
  ActiveBattle,
  ActiveWar,
  GameModeId,
  Nation,
  Territory,
} from '../../types/game';
import { getUnitCompositionTotal, scaleUnits } from '../core/unitHelpers';
import { RETREAT_MIN_SURVIVORS } from '../core/armyRetreatHelpers';
import { appendOwnArmyStackToTerritory, markBattleSurvivorsForRecovery } from '../core/separateArmiesHelpers';
import { evaluateCampaignOutcome } from '../core/campaignOutcome';

export type TacticalOrderKind = 'TURAN' | 'BOMBARD' | 'RETREAT';
export type TacticalCampaignOutcome = 'VICTORY' | 'DEFEAT';

export interface TacticalOrderDomainResult {
  battles?: ActiveBattle[];
  wars?: ActiveWar[];
  nations?: Record<string, Nation>;
  territories?: Record<string, Territory>;
  closeBattleOverview?: boolean;
  campaignOutcome?: TacticalCampaignOutcome | null;
  toastMessage?: string;
}

function normalizeBattleUnits(
  units: ActiveBattle['attackerUnits'],
  troopCount: number
) {
  if (troopCount <= 0) return { infantry: 0, armor: 0, airDrone: 0 };
  const unitTotal = getUnitCompositionTotal(units);
  return unitTotal > 0
    ? scaleUnits(units, troopCount / unitTotal)
    : { infantry: troopCount, armor: 0, airDrone: 0 };
}

export function executeTacticalOrderDomain(params: {
  territoryId: string;
  tactic: TacticalOrderKind;
  playerNationId: string;
  tick: number;
  gameMode: GameModeId;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  wars: ActiveWar[];
  battles: ActiveBattle[];
  dismissedVictoryBanner?: boolean;
  hasPendingEnemyPeaceDictate?: boolean;
}): TacticalOrderDomainResult {
  const {
    territoryId,
    tactic,
    playerNationId,
    tick,
    nations,
    territories,
    wars,
    battles,
    dismissedVictoryBanner = false,
    hasPendingEnemyPeaceDictate = false,
  } = params;

  const btlIdx = battles.findIndex((b) => b.territoryId === territoryId);
  const terr = territories[territoryId];
  if (btlIdx === -1 && (!terr || !terr.siege)) return {};

  if (btlIdx === -1 && tactic === 'BOMBARD' && terr?.siege) {
    if (terr.siege.attackerId !== playerNationId) {
      return {
        toastMessage:
          'Sur bombardımanı yalnız kuşatmacı tarafından emredilebilir.',
      };
    }
    const wallBefore = Math.max(
      0,
      Math.min(100, terr.castleWallHp ?? terr.siege.wallIntegrity ?? 100)
    );
    if (wallBefore <= 0) {
      return {
        toastMessage: `${terr.name} surları zaten yıkılmış durumda.`,
      };
    }
    const SIEGE_BOMBARD_COOLDOWN_DAYS = 10;
    if (
      terr.siege.lastBombardTick !== undefined &&
      tick - terr.siege.lastBombardTick < SIEGE_BOMBARD_COOLDOWN_DAYS
    ) {
      const remDays = Math.max(
        1,
        SIEGE_BOMBARD_COOLDOWN_DAYS - (tick - terr.siege.lastBombardTick)
      );
      return {
        toastMessage: `Topçu bataryaları yeniden mevzileniyor (${remDays} gün sonra tekrar bombardıman yapılabilir).`,
      };
    }
    const SIEGE_BOMBARD_GOLD_COST = 100;
    const playerNat = nations[playerNationId];
    if (playerNat && playerNat.treasury < SIEGE_BOMBARD_GOLD_COST) {
      return {
        toastMessage: `Sur bombardımanı için ${SIEGE_BOMBARD_GOLD_COST} Altın gerekli.`,
      };
    }
    const wallAfter = Math.max(0, wallBefore - 20);
    return {
      ...(playerNat
        ? {
            nations: {
              ...nations,
              [playerNationId]: {
                ...playerNat,
                treasury: Math.max(0, playerNat.treasury - SIEGE_BOMBARD_GOLD_COST),
              },
            },
          }
        : {}),
      territories: {
        ...territories,
        [territoryId]: {
          ...terr,
          castleWallHp: wallAfter,
          siege: {
            ...terr.siege,
            wallIntegrity: wallAfter,
            lastBombardTick: tick,
          },
        },
      },
      toastMessage: `${terr.name} surları bombardımanla %${wallBefore} → %${wallAfter} düştü${
        playerNat ? ` (-${SIEGE_BOMBARD_GOLD_COST} Altın)` : ''
      }.`,
    };
  }

  if (btlIdx === -1 || !terr) return {};

  const btl = battles[btlIdx];
  const isAttacker = btl.attackerId === playerNationId;
  const isDefender = btl.defenderId === playerNationId;
  if (!isAttacker && !isDefender) {
    return {
      toastMessage: 'Bu muharebede taraf olmadığınız için komut veremezsiniz.',
    };
  }

  if (tactic === 'RETREAT') {
    const survivingTroops = isAttacker ? btl.attackerTroops : btl.defenderTroops;
    const survivingUnits = normalizeBattleUnits(
      isAttacker ? btl.attackerUnits : btl.defenderUnits,
      survivingTroops
    );
    const candidateIds = Array.from(
      new Set([
        ...(isAttacker && btl.fromTerritoryId ? [btl.fromTerritoryId] : []),
        ...terr.neighbors,
      ])
    ).filter((id) => id !== territoryId);
    const fallbackTerr = candidateIds
      .map((id) => territories[id])
      .find((candidate) => candidate?.ownerId === playerNationId);
    const canWithdraw = survivingTroops >= RETREAT_MIN_SURVIVORS;
    if (canWithdraw && !fallbackTerr) {
      return {
        toastMessage:
          'Dost eyalete güvenli geri çekilme yolu yok; muharebe devam ediyor.',
      };
    }

    const updatedBattles = battles.filter((_, idx) => idx !== btlIdx);
    const updatedTerritories: Record<string, Territory> = { ...territories };
    if (fallbackTerr && canWithdraw) {
      updatedTerritories[fallbackTerr.id] = appendOwnArmyStackToTerritory(fallbackTerr, {
        troops: survivingTroops, units: survivingUnits,
        recoverTargetTroops: Math.min(1000, isAttacker
          ? (btl.attackerInitialTroops ?? survivingTroops)
          : (btl.defenderInitialTroops ?? survivingTroops)),
      });
    }

    let updatedNations = nations;
    if (isAttacker && btl.defenderId === terr.ownerId) {
      updatedTerritories[territoryId] = markBattleSurvivorsForRecovery({
        ...terr, garrison: btl.defenderTroops, units: btl.defenderUnits,
      }, btl.defenderInitialTroops ?? btl.defenderTroops);
    }
    if (!isAttacker) {
      const attackerSurvivors = Math.max(0, btl.attackerTroops);
      const occupyingUnits = normalizeBattleUnits(
        btl.attackerUnits,
        attackerSurvivors
      );
      const prevOwnerId = terr.ownerId;
      const occupiedFromId =
        terr.isOccupied && terr.occupiedFromId ? terr.occupiedFromId : prevOwnerId;
      updatedTerritories[territoryId] = {
        ...terr,
        ownerId: attackerSurvivors > 0 ? btl.attackerId : terr.ownerId,
        isOccupied: attackerSurvivors > 0,
        occupiedById: attackerSurvivors > 0 ? btl.attackerId : undefined,
        occupiedFromId:
          attackerSurvivors > 0 ? occupiedFromId : terr.occupiedFromId,
        isCapital: attackerSurvivors > 0 ? false : terr.isCapital,
        garrison: attackerSurvivors,
        ownArmies: attackerSurvivors > 0 && attackerSurvivors < Math.min(1000, btl.attackerInitialTroops ?? attackerSurvivors)
          ? [{ id: `arm_${terr.id}_retreat_victor`, troops: attackerSurvivors, units: occupyingUnits,
              recoverTargetTroops: Math.min(1000, btl.attackerInitialTroops ?? attackerSurvivors) }]
          : undefined,
        units: occupyingUnits,
        ...(attackerSurvivors > 0
          ? {
              fiefLordId: undefined,
              constructionQueue: [],
              recruitmentQueue: [],
              siege: null,
              stationedArmies: undefined,
              missionary: null,
              isAssimilating: false,
            }
          : {}),
      };

      const playerNation = nations[playerNationId];
      if (attackerSurvivors > 0 && playerNation?.capitalTerritoryId === territoryId) {
        const remainingTerritories = Object.values(updatedTerritories).filter(
          (candidate) => candidate.ownerId === playerNationId
        );
        const hasActivePlayerWar = wars.some(
          (w) =>
            w.attackerId === playerNationId ||
            w.defenderId === playerNationId ||
            w.attackers.includes(playerNationId) ||
            w.defenders.includes(playerNationId)
        );
        if (remainingTerritories.length > 0) {
          const nextCapital = remainingTerritories[0];
          updatedNations = {
            ...nations,
            [playerNationId]: {
              ...playerNation,
              capitalTerritoryId: nextCapital.id,
            },
          };
          updatedTerritories[nextCapital.id] = {
            ...updatedTerritories[nextCapital.id],
            isCapital: true,
          };
        } else if (!hasActivePlayerWar) {
          updatedNations = {
            ...nations,
            [playerNationId]: {
              ...playerNation,
              isEliminated: true,
            },
          };
        }
      }
    }

    const outcomeDecided = isAttacker || btl.attackerTroops > 0;
    const updatedWars = wars.map((war) => {
      const involvesBoth =
        (war.attackers.includes(btl.attackerId) &&
          war.defenders.includes(btl.defenderId)) ||
        (war.attackers.includes(btl.defenderId) &&
          war.defenders.includes(btl.attackerId));
      if (!involvesBoth) return war;
      const attackerSide = war.attackers.includes(btl.attackerId);
      const attackerWon = !isAttacker;
      const scoreDelta = outcomeDecided
        ? attackerWon === attackerSide
          ? 28
          : -28
        : 0;
      const attackerLosses = Math.max(
        0,
        (btl.attackerInitialTroops ?? btl.attackerTroops) - btl.attackerTroops
      );
      const defenderLosses = Math.max(
        0,
        (btl.defenderInitialTroops ?? btl.defenderTroops) - btl.defenderTroops
      );
      return {
        ...war,
        attackerWarScore: Math.max(
          -99,
          Math.min(99, (war.attackerWarScore ?? 0) + scoreDelta)
        ),
        casualtiesAttacker:
          (war.casualtiesAttacker ?? 0) +
          (attackerSide ? attackerLosses : defenderLosses),
        casualtiesDefender:
          (war.casualtiesDefender ?? 0) +
          (attackerSide ? defenderLosses : attackerLosses),
      };
    });

    const destinationText = fallbackTerr
      ? `${fallbackTerr.name} eyaletine`
      : 'dost topraklara';
    const toastMessage = isAttacker
      ? `Ordumuz ${terr.name} muharebesinden ${destinationText} ${survivingTroops.toLocaleString('tr-TR')} askerle çekildi.`
      : btl.attackerTroops > 0
      ? `Savunma hattı terk edildi; ${terr.name} eyaleti ${nations[btl.attackerId]?.name || 'düşman'} tarafından işgal edildi. ${survivingTroops.toLocaleString('tr-TR')} savunmacı ${destinationText} çekildi.`
      : `Savunma birlikleri ${destinationText} çekildi; düşman kuvveti kalmadı.`;

    const retreatOutcome = evaluateCampaignOutcome(
      updatedTerritories,
      playerNationId,
      dismissedVictoryBanner,
      {
        activeWars: updatedWars,
        hasPendingEnemyPeaceDictate,
      }
    );

    return {
      battles: updatedBattles,
      wars: updatedWars,
      nations: updatedNations,
      territories: updatedTerritories,
      closeBattleOverview: true,
      toastMessage,
      ...(retreatOutcome ? { campaignOutcome: retreatOutcome } : {}),
    };
  }

  if (tactic === 'TURAN') {
    const alreadyUsed = isAttacker
      ? Boolean(btl.attackerTuranUsed)
      : Boolean(btl.defenderTuranUsed);
    if (alreadyUsed) {
      return {
        toastMessage: 'Hilal & Turan taktiği bu muharebede zaten kullanıldı.',
      };
    }
    const updatedBattles = [...battles];
    updatedBattles[btlIdx] = {
      ...btl,
      attackerTuranUsed: isAttacker ? true : btl.attackerTuranUsed,
      defenderTuranUsed: isDefender ? true : btl.defenderTuranUsed,
      attackerTuranPowerBonus: isAttacker ? 18 : btl.attackerTuranPowerBonus,
      defenderTuranPowerBonus: isDefender ? 18 : btl.defenderTuranPowerBonus,
    };
    return {
      battles: updatedBattles,
      toastMessage:
        'Hilal & Turan taktiği hazır: bir sonraki muharebe raundunda +%18 güç sağlar.',
    };
  }

  if (tactic === 'BOMBARD') {
    const alreadyBombarded = isAttacker
      ? Boolean(btl.attackerBombardUsed)
      : Boolean(btl.defenderBombardUsed);
    if (alreadyBombarded) {
      return {
        toastMessage: 'Topçu bombardımanı bu muharebede zaten kullanıldı.',
      };
    }
    const enemyTroops = isAttacker ? btl.defenderTroops : btl.attackerTroops;
    const hit = Math.max(
      0,
      Math.min(Math.max(0, enemyTroops - 200), Math.round(enemyTroops * 0.15))
    );
    if (hit <= 0) {
      return {
        toastMessage:
          'Düşman kuvveti 200 asker tabanında; bombardıman ek kayıp vermedi.',
      };
    }
    const BATTLE_BOMBARD_GOLD_COST = 120;
    const playerNat = nations[playerNationId];
    if (playerNat && playerNat.treasury < BATTLE_BOMBARD_GOLD_COST) {
      return {
        toastMessage: `Topçu ateşi emri için ${BATTLE_BOMBARD_GOLD_COST} Altın gerekli.`,
      };
    }
    const remainingTroops = Math.max(0, enemyTroops - hit);
    const enemyUnits = isAttacker ? btl.defenderUnits : btl.attackerUnits;
    const remainingUnits = scaleUnits(
      enemyUnits,
      remainingTroops / Math.max(1, enemyTroops)
    );
    const updatedBattles = [...battles];
    updatedBattles[btlIdx] = {
      ...btl,
      attackerTroops: isAttacker ? btl.attackerTroops : remainingTroops,
      attackerUnits: isAttacker ? btl.attackerUnits : remainingUnits,
      defenderTroops: isAttacker ? remainingTroops : btl.defenderTroops,
      defenderUnits: isAttacker ? remainingUnits : btl.defenderUnits,
      attackerBombardUsed: isAttacker ? true : btl.attackerBombardUsed,
      defenderBombardUsed: isDefender ? true : btl.defenderBombardUsed,
    };
    return {
      ...(playerNat
        ? {
            nations: {
              ...nations,
              [playerNationId]: {
                ...playerNat,
                treasury: Math.max(
                  0,
                  playerNat.treasury - BATTLE_BOMBARD_GOLD_COST
                ),
              },
            },
          }
        : {}),
      battles: updatedBattles,
      toastMessage: `Topçu ateşi düşman kuvvetlerine ${hit.toLocaleString('tr-TR')} asker kayıp verdirdi${
        playerNat ? ` (-${BATTLE_BOMBARD_GOLD_COST} Altın)` : ''
      }.`,
    };
  }

  return {};
}
