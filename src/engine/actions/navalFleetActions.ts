import {
  ActiveNavalBattle,
  ActiveWar,
  DiplomaticRelation,
  GameModeId,
  Nation,
  NavalFleet,
  NavalShipClass,
  SpeedLevel,
  Territory,
} from '../../types/game';
import {
  NAVAL_RETREAT_IMMUNITY_DAYS,
  NAVAL_SAFE_RETREAT_CLEARANCE_DEG,
} from '../tick/navalRetreatHelper';
import {
  calculateNavyModernizationCost,
  computeFleetStats,
  computeOffshorePortAnchor,
  getNationModernizedNavalTier,
  getNavalEraLabel,
  getNavalShipDefinition,
  getTotalShipCount,
} from '../navalFleetEngine';
import { isTerritoryCoastal } from '../worldBuilder';
import {
  explainNavalRouteBlockReason,
  findNavalSeaRoute,
} from '../pathfindingEngine';
import { isAtWar } from '../core/diplomacyHelpers';
import { resolveSeaRegionName } from '../core/combatAndNavalCalc';
import { buildNavalRouteTransitSummary } from '../straitDiplomacyActions';
import type { PendingStraitTransitOrder } from '../../types/economy';
import type { EmpireSoundCue } from './empireActionTypes';

export interface NavalActionPatch {
  nations?: Record<string, Nation>;
  territories?: Record<string, Territory>;
  navalFleets?: NavalFleet[];
  navalBattles?: ActiveNavalBattle[];
  selectedNavalFleetId?: string | null;
  navalFleetOrderSourceId?: string | null;
  pendingStraitTransit?: PendingStraitTransitOrder | null;
  speed?: SpeedLevel;
  toastMessage?: string;
  soundCue?: EmpireSoundCue;
}

/**
 * Builds a Heavy, Ranged, or Fast warship at an owned coastal province.
 * Warships are expensive in gold, inherit the nation's modernized naval era tier,
 * and join or form a NavalFleet anchored offshore right outside that home port.
 */
export function buildNavalShipDomain(params: {
  territoryId: string;
  shipClass: NavalShipClass;
  count?: number;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  navalFleets: NavalFleet[];
  playerNationId: string;
  gameMode: GameModeId;
}): NavalActionPatch {
  const {
    territoryId,
    shipClass,
    count = 1,
    territories,
    nations,
    navalFleets,
    playerNationId,
    gameMode,
  } = params;

  const nation = nations[playerNationId];
  const portTerr = territories[territoryId];
  if (!nation || !portTerr) return {};

  if (portTerr.ownerId !== playerNationId || portTerr.isOccupied) {
    return {
      toastMessage: 'Savaş gemisi yalnızca kendi kontrolünüzdeki kıyı şehirlerinde inşa edilebilir.',
    };
  }
  if (!isTerritoryCoastal(portTerr)) {
    return {
      toastMessage: `${portTerr.name} kara içi bir şehirdir; donanma inşa etmek için bir kıyı limanı seçin.`,
    };
  }

  const shipyardLvl = portTerr.buildings?.shipyard || 0;
  if (shipyardLvl < 1) {
    return {
      toastMessage: `${portTerr.name.replace(/^★\s*/, '')} şehrinde Tersane (Liman) inşa edilmeden savaş gemisi basılamaz! Önce İnşaat menüsünden Tersane kurun.`,
    };
  }
  const safeCount = Math.max(1, Math.min(5, Math.floor(count)));
  const eraTier = getNationModernizedNavalTier(nation, gameMode);
  const shipDef = getNavalShipDefinition(eraTier, shipClass);
  // Shipyard slightly discounts construction cost (up to -15%) while warships remain genuinely expensive
  const discountMult = Math.max(0.85, 1 - shipyardLvl * 0.03);
  const totalGoldCost = Math.round(shipDef.goldCost * safeCount * discountMult);

  if (nation.treasury < totalGoldCost) {
    return {
      toastMessage: `${shipDef.name} inşası için ${totalGoldCost.toLocaleString('tr-TR')} Altın gerekli (Hazine: ${Math.floor(nation.treasury).toLocaleString('tr-TR')} Altın).`,
    };
  }

  const anchorCoords = computeOffshorePortAnchor(portTerr, territories);
  const existingHomeFleetIdx = navalFleets.findIndex(
    (f) =>
      f.ownerId === playerNationId &&
      !f.movingToCoords &&
      (f.homePortTerritoryId === portTerr.id ||
        Math.hypot(f.coords[0] - anchorCoords[0], f.coords[1] - anchorCoords[1]) <= 2.4)
  );

  let nextFleets: NavalFleet[];
  let selectedFleetId: string;

  if (existingHomeFleetIdx !== -1) {
    const existing = navalFleets[existingHomeFleetIdx];
    selectedFleetId = existing.id;
    nextFleets = navalFleets.map((f, idx) =>
      idx === existingHomeFleetIdx
        ? {
            ...f,
            eraTier: Math.max(f.eraTier, eraTier) as typeof f.eraTier,
            ships: {
              heavy: (f.ships.heavy || 0) + (shipClass === 'heavy' ? safeCount : 0),
              ranged: (f.ships.ranged || 0) + (shipClass === 'ranged' ? safeCount : 0),
              fast: (f.ships.fast || 0) + (shipClass === 'fast' ? safeCount : 0),
            },
            morale: Math.min(100, Math.round((f.morale + 100) / 2)),
            hpPct: Math.min(100, Math.round((f.hpPct + 100) / 2)),
          }
        : f
    );
  } else {
    const seaLabel = resolveSeaRegionName(anchorCoords);
    selectedFleetId = `fleet_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const newFleet: NavalFleet = {
      id: selectedFleetId,
      ownerId: playerNationId,
      name: `${seaLabel} (${portTerr.name})`,
      coords: anchorCoords,
      homePortTerritoryId: portTerr.id,
      eraTier,
      ships: {
        heavy: shipClass === 'heavy' ? safeCount : 0,
        ranged: shipClass === 'ranged' ? safeCount : 0,
        fast: shipClass === 'fast' ? safeCount : 0,
      },
      morale: 100,
      hpPct: 100,
    };
    nextFleets = [...navalFleets, newFleet];
  }

  return {
    nations: {
      ...nations,
      [playerNationId]: {
        ...nation,
        treasury: Math.max(0, nation.treasury - totalGoldCost),
      },
    },
    navalFleets: nextFleets,
    selectedNavalFleetId: selectedFleetId,
    toastMessage: `${portTerr.name} tersanesinden ${safeCount}x ${shipDef.name} denize indirildi (-${totalGoldCost.toLocaleString('tr-TR')} Altın · Bakım: ${shipDef.dailyUpkeepGold * safeCount} A/g).`,
    soundCue: 'build',
  };
}

/**
 * Orders a NavalFleet to sail to open-sea coordinates OR dock at any owned coastal province with a shipyard (port).
 * Strictly forbids landing on inland provinces or foreign territory!
 */
export function orderNavalFleetMoveDomain(params: {
  fleetId: string;
  targetCoords: [number, number];
  isTargetLand?: boolean;
  targetTerritoryId?: string | null;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  navalFleets: NavalFleet[];
  navalBattles?: ActiveNavalBattle[];
  tick?: number;
  playerNationId: string;
  speed: SpeedLevel;
  requireTransitConfirmation?: boolean;
}): NavalActionPatch {
  const {
    fleetId,
    targetCoords,
    isTargetLand = false,
    targetTerritoryId = null,
    territories,
    nations,
    relations,
    wars,
    navalFleets,
    navalBattles,
    tick = 0,
    playerNationId,
    speed,
    requireTransitConfirmation = false,
  } = params;

  const fleet = navalFleets.find(
    (f) => f.id === fleetId && f.ownerId === playerNationId
  );
  if (!fleet) return {};

  let resolvedTargetCoords = targetCoords;
  let resolvedToId: string | undefined;
  let nextHomePortId: string | undefined;
  let destinationLabel: string | null = null;

  if (isTargetLand) {
    const targetTerr = targetTerritoryId ? territories[targetTerritoryId] : null;
    if (
      targetTerr &&
      targetTerr.ownerId === playerNationId &&
      !targetTerr.isOccupied &&
      isTerritoryCoastal(targetTerr)
    ) {
      if ((targetTerr.buildings?.shipyard || 0) < 1) {
        return {
          toastMessage: `${targetTerr.name.replace(/^★\s*/, '')} şehrinde Tersane (Liman) yok! Savaş gemileri yalnızca limanı olan kendi şehirlerinize veya açık denize gidebilir.`,
        };
      }
      resolvedTargetCoords = computeOffshorePortAnchor(targetTerr, territories);
      resolvedToId = targetTerr.id;
      nextHomePortId = targetTerr.id;
      destinationLabel = targetTerr.name.replace(/^★\s*/, '');
    } else if (
      targetTerr &&
      isTerritoryCoastal(targetTerr) &&
      isAtWar(wars, playerNationId, targetTerr.ownerId)
    ) {
      resolvedTargetCoords = computeOffshorePortAnchor(targetTerr, territories);
      resolvedToId = targetTerr.id;
      destinationLabel = `${targetTerr.name.replace(/^★\s*/, '')} Ablukası`;
    } else {
      return {
        toastMessage:
          'Savaş donanmaları karaya çıkamaz! Yalnızca açık denize, Tersanesi (Liman) olan kendi kıyı şehirlerinize veya savaştığınız düşman kıyılarına gidebilir.',
      };
    }
  }

  const route = findNavalSeaRoute({
    fromCoords: fleet.coords,
    toCoords: resolvedTargetCoords,
    fromId: fleet.homePortTerritoryId,
    toId: resolvedToId,
    moverNationId: playerNationId,
    territories,
    nations,
    relations,
    wars,
  });

  if (!route || route.length === 0) {
    const blockReason = explainNavalRouteBlockReason({
      fromCoords: fleet.coords,
      toCoords: resolvedTargetCoords,
      fromId: fleet.homePortTerritoryId,
      toId: resolvedToId,
      moverNationId: playerNationId,
      territories,
      nations,
      relations,
      wars,
    });
    return {
      toastMessage: blockReason,
    };
  }

  const firstLeg = route[0];
  const remainingWaypoints = route.length > 1 ? route.slice(1) : undefined;
  const seaName = resolveSeaRegionName(resolvedTargetCoords);
  const fullTargetName = destinationLabel
    ? `${seaName} (${destinationLabel})`
    : seaName;
  const stats = computeFleetStats(fleet, 1);

  const transitSummary = buildNavalRouteTransitSummary({
    startCoords: fleet.coords,
    route,
    shipCount: stats.totalShips,
    moverNationId: playerNationId,
    territories,
    nations,
    relations,
    wars,
  });

  if (requireTransitConfirmation && transitSummary.totalTollGold > 0) {
    return {
      navalFleetOrderSourceId: null,
      pendingStraitTransit: {
        fleetId: fleet.id,
        fleetName: fleet.name,
        shipCount: stats.totalShips,
        targetCoords,
        isTargetLand,
        targetTerritoryId,
        destinationLabel: destinationLabel || seaName,
        totalTollGold: transitSummary.totalTollGold,
        straits: transitSummary.straits,
      },
    };
  }

  const tollNote =
    transitSummary.totalTollGold > 0
      ? ` · ${transitSummary.straits.length} boğaz geçiş ücreti: ~${transitSummary.totalTollGold} Altın`
      : '';

  const isOffensiveBlockadeOrder = Boolean(
    isTargetLand &&
      targetTerritoryId &&
      territories[targetTerritoryId] &&
      territories[targetTerritoryId].ownerId !== playerNationId &&
      isAtWar(wars, playerNationId, territories[targetTerritoryId].ownerId)
  );

  const wasInNavalBattle = Boolean(
    navalBattles?.some(
      (b) => b.attackerFleetId === fleet.id || b.defenderFleetId === fleet.id
    )
  );
  const nextNavalBattles =
    wasInNavalBattle && navalBattles
      ? navalBattles.filter(
          (b) => b.attackerFleetId !== fleet.id && b.defenderFleetId !== fleet.id
        )
      : undefined;

  return {
    navalFleets: navalFleets.map((f) =>
      f.id === fleet.id
        ? {
            ...f,
            ...(nextHomePortId ? { homePortTerritoryId: nextHomePortId } : {}),
            moveFromCoords: [...f.coords] as [number, number],
            movingToCoords: [...firstLeg] as [number, number],
            seaWaypoints: remainingWaypoints,
            moveProgress: 0,
            targetSeaName: fullTargetName,
            ...(isOffensiveBlockadeOrder
              ? { isRetreating: undefined, retreatImmunityUntilTick: undefined }
              : wasInNavalBattle
              ? {
                  isRetreating: true,
                  retreatImmunityUntilTick: tick + NAVAL_RETREAT_IMMUNITY_DAYS,
                }
              : {}),
          }
        : f
    ),
    ...(nextNavalBattles ? { navalBattles: nextNavalBattles } : {}),
    navalFleetOrderSourceId: null,
    pendingStraitTransit: null,
    ...(speed === 0 ? { speed: 1 as SpeedLevel } : {}),
    toastMessage: destinationLabel
      ? `${fleet.name} (${stats.totalShips} savaş gemisi · Hız ${stats.speedMult}x) ${destinationLabel} mevkiine yelken açtı${tollNote}.`
      : `${fleet.name} (${stats.totalShips} savaş gemisi · Hız ${stats.speedMult}x) ${seaName} mevkiine yelken açtı${tollNote}.`,
    soundCue: 'march',
  };
}

/**
 * Returns a NavalFleet directly to its anchored coastal home port (or nearest owned coastal port with a shipyard).
 */
export function returnNavalFleetToHomePortDomain(params: {
  fleetId: string;
  territories: Record<string, Territory>;
  nations?: Record<string, Nation>;
  relations?: Record<string, DiplomaticRelation>;
  wars?: ActiveWar[];
  navalFleets: NavalFleet[];
  navalBattles?: ActiveNavalBattle[];
  tick?: number;
  playerNationId: string;
  speed: SpeedLevel;
}): NavalActionPatch {
  const {
    fleetId,
    territories,
    nations = {},
    relations = {},
    wars = [],
    navalFleets,
    navalBattles,
    tick = 0,
    playerNationId,
    speed,
  } = params;
  const fleet = navalFleets.find(
    (f) => f.id === fleetId && f.ownerId === playerNationId
  );
  if (!fleet) return {};

  const ownedCoastal = Object.values(territories).filter(
    (t) => t && t.ownerId === playerNationId && isTerritoryCoastal(t)
  );
  if (ownedCoastal.length === 0) {
    return {
      toastMessage: 'Donanmanın dönebileceği bir kıyı limanınız kalmadı!',
    };
  }

  const enemyFleetCoords = navalFleets
    .filter(
      (ef) =>
        ef &&
        ef.ownerId !== playerNationId &&
        getTotalShipCount(ef.ships) > 0 &&
        isAtWar(wars, playerNationId, ef.ownerId)
    )
    .map((ef) => ef.coords);

  const isPortSafe = (port: Territory): boolean => {
    const anchor = computeOffshorePortAnchor(port, territories);
    return enemyFleetCoords.every(
      (ec) =>
        Math.hypot(anchor[0] - ec[0], anchor[1] - ec[1]) >=
        NAVAL_SAFE_RETREAT_CLEARANCE_DEG
    );
  };

  const candidatePorts = [...ownedCoastal].sort((a, b) => {
    const safeA = isPortSafe(a) ? 0 : 1;
    const safeB = isPortSafe(b) ? 0 : 1;
    if (safeA !== safeB) return safeA - safeB;
    const homeA = a.id === fleet.homePortTerritoryId ? 0 : 1;
    const homeB = b.id === fleet.homePortTerritoryId ? 0 : 1;
    if (homeA !== homeB) return homeA - homeB;
    const syA = (a.buildings?.shipyard || 0) >= 1 ? 0 : 1;
    const syB = (b.buildings?.shipyard || 0) >= 1 ? 0 : 1;
    if (syA !== syB) return syA - syB;
    return (
      Math.hypot(a.centroid[0] - fleet.coords[0], a.centroid[1] - fleet.coords[1]) -
      Math.hypot(b.centroid[0] - fleet.coords[0], b.centroid[1] - fleet.coords[1])
    );
  });

  let chosenPort: Territory | null = null;
  let chosenAnchor: [number, number] | null = null;
  let chosenRoute: [number, number][] | null = null;

  for (const cand of candidatePorts) {
    const anchor = computeOffshorePortAnchor(cand, territories);
    const r = findNavalSeaRoute({
      fromCoords: fleet.coords,
      toCoords: anchor,
      toId: cand.id,
      moverNationId: playerNationId,
      territories,
      nations,
      relations,
      wars,
    });
    if (r && r.length > 0) {
      chosenPort = cand;
      chosenAnchor = anchor;
      chosenRoute = r;
      break;
    }
  }

  if (!chosenPort || !chosenAnchor || !chosenRoute) {
    const fallbackPort = candidatePorts[0];
    const fallbackAnchor = computeOffshorePortAnchor(fallbackPort, territories);
    return {
      toastMessage: explainNavalRouteBlockReason({
        fromCoords: fleet.coords,
        toCoords: fallbackAnchor,
        toId: fallbackPort.id,
        moverNationId: playerNationId,
        territories,
        nations,
        relations,
        wars,
      }),
    };
  }

  const firstLeg = chosenRoute[0];
  const remainingWaypoints =
    chosenRoute.length > 1 ? chosenRoute.slice(1) : undefined;
  const hasNearbyEnemy = enemyFleetCoords.some(
    (ec) =>
      Math.hypot(fleet.coords[0] - ec[0], fleet.coords[1] - ec[1]) <=
      NAVAL_SAFE_RETREAT_CLEARANCE_DEG
  );
  const wasInNavalBattle = Boolean(
    navalBattles?.some(
      (b) => b.attackerFleetId === fleet.id || b.defenderFleetId === fleet.id
    )
  );
  const nextNavalBattles =
    wasInNavalBattle && navalBattles
      ? navalBattles.filter(
          (b) => b.attackerFleetId !== fleet.id && b.defenderFleetId !== fleet.id
        )
      : undefined;

  return {
    navalFleets: navalFleets.map((f) =>
      f.id === fleet.id
        ? {
            ...f,
            homePortTerritoryId: chosenPort.id,
            moveFromCoords: [...f.coords] as [number, number],
            movingToCoords: [...firstLeg] as [number, number],
            seaWaypoints: remainingWaypoints,
            moveProgress: 0,
            targetSeaName: `${resolveSeaRegionName(chosenAnchor)} (${chosenPort.name})`,
            ...(wasInNavalBattle || hasNearbyEnemy
              ? {
                  isRetreating: true,
                  retreatImmunityUntilTick: tick + NAVAL_RETREAT_IMMUNITY_DAYS,
                }
              : {}),
          }
        : f
    ),
    ...(nextNavalBattles ? { navalBattles: nextNavalBattles } : {}),
    navalFleetOrderSourceId: null,
    ...(speed === 0 ? { speed: 1 as SpeedLevel } : {}),
    toastMessage: `${fleet.name}, ana üssü ${chosenPort.name} limanına dönüyor.`,
    soundCue: 'march',
  };
}

/** Scuttles 50% or 100% of a NavalFleet to relieve high gold upkeep. */
export function disbandNavalFleetDomain(params: {
  fleetId: string;
  ratio: 0.5 | 1;
  navalFleets: NavalFleet[];
  nations: Record<string, Nation>;
  playerNationId: string;
}): NavalActionPatch {
  const { fleetId, ratio, navalFleets, nations, playerNationId } = params;
  const fleet = navalFleets.find((f) => f.id === fleetId && f.ownerId === playerNationId);
  const nation = nations[playerNationId];
  if (!fleet || !nation) return {};

  const removeHeavy = ratio === 1 ? fleet.ships.heavy : Math.floor(fleet.ships.heavy * 0.5);
  const removeRanged = ratio === 1 ? fleet.ships.ranged : Math.floor(fleet.ships.ranged * 0.5);
  const removeFast = ratio === 1 ? fleet.ships.fast : Math.floor(fleet.ships.fast * 0.5);
  const salvageGold = Math.round(
    (removeHeavy * getNavalShipDefinition(fleet.eraTier, 'heavy').goldCost +
      removeRanged * getNavalShipDefinition(fleet.eraTier, 'ranged').goldCost +
      removeFast * getNavalShipDefinition(fleet.eraTier, 'fast').goldCost) *
      0.22
  );

  const nextShips = {
    heavy: Math.max(0, fleet.ships.heavy - removeHeavy),
    ranged: Math.max(0, fleet.ships.ranged - removeRanged),
    fast: Math.max(0, fleet.ships.fast - removeFast),
  };
  const remTotal = getTotalShipCount(nextShips);
  const nextFleets =
    remTotal <= 0
      ? navalFleets.filter((f) => f.id !== fleet.id)
      : navalFleets.map((f) => (f.id === fleet.id ? { ...f, ships: nextShips } : f));

  return {
    nations: {
      ...nations,
      [playerNationId]: { ...nation, treasury: nation.treasury + salvageGold },
    },
    navalFleets: nextFleets,
    selectedNavalFleetId: remTotal <= 0 ? null : fleet.id,
    navalFleetOrderSourceId: null,
    toastMessage:
      remTotal <= 0
        ? `${fleet.name} hizmet dışına çıkarıldı (+${salvageGold.toLocaleString('tr-TR')} Altın hurda iadesi).`
        : `${fleet.name} filosu küçültüldü (${remTotal} gemi kaldı · +${salvageGold.toLocaleString('tr-TR')} Altın iade).`,
    soundCue: 'click',
  };
}

/** Upgrades the player's Naval Era Tier & retrofits ALL standing NavalFleets' 3 warship classes. */
export function modernizeNationalNavyDomain(params: {
  nations: Record<string, Nation>;
  navalFleets: NavalFleet[];
  playerNationId: string;
  gameMode: GameModeId;
}): NavalActionPatch {
  const { nations, navalFleets, playerNationId, gameMode } = params;
  const nation = nations[playerNationId];
  if (!nation) return {};

  const info = calculateNavyModernizationCost(nation, navalFleets, gameMode);
  if (!info.canUpgrade) {
    return {
      toastMessage:
        'Donanmanız mevcut deniz teknolojinizle zaten en güncel nesilde. Yeni deniz teknolojileri araştırın.',
    };
  }
  if (nation.treasury < info.goldCost) {
    return {
      toastMessage: `Donanma modernizasyonu için ${info.goldCost.toLocaleString('tr-TR')} Altın gerekli.`,
    };
  }

  const nextFleets = navalFleets.map((f) =>
    f.ownerId === playerNationId
      ? { ...f, eraTier: info.targetTier, hpPct: 100, morale: Math.min(100, Math.max(85, f.morale)) }
      : f
  );

  return {
    nations: {
      ...nations,
      [playerNationId]: {
        ...nation,
        treasury: Math.max(0, nation.treasury - info.goldCost),
        modernizedNavalTier: info.targetTier,
      },
    },
    navalFleets: nextFleets,
    toastMessage: `Donanma Modernize Edildi! Tüm 3 savaş gemisi sınıfı ${getNavalEraLabel(info.targetTier)} seviyesine yükseltildi.`,
    soundCue: 'build',
  };
}
