import type {
  ActiveWar,
  ArmyMovement,
  DiplomaticRelation,
  Nation,
  NavalFleet,
  Territory,
  UnitComposition,
} from '../../types/game';
import { deductFromProvinceOwnArmy, mergeProvinceArmiesInPlace } from '../core/separateArmiesHelpers';
import { findArmyRouteAStar, sphericalDegDist } from '../pathfindingEngine';
import { isAiMergeableStack } from './armyConsolidation';

/**
 * AoH3 tarzı "Ana Ordu (Main Stack) + Otomatik Birleşme" yapay zekâ katmanı.
 *
 * Problem: savaş AI'ı orduları eyalet eyalet bölüyor (0.1 / 0.2 / 0.5 birimlik artıklar) ve
 * her biri ayrı bir "ordu" gibi davranıyor. Sonuç: bitmeyen mikro savaşlar, boşa giden
 * lojistik ve tek tek yenilen birlikler.
 *
 * Çözüm (bu dosya, tamamen bağımsız):
 *  1. Aynı eyaletteki sade AI orduları tek orduya katılır (`executeSameProvinceMerges`).
 *  2. Ülkenin toplam asker sayısına göre dinamik "ideal ordu boyu" ve "maksimum ordu sayısı"
 *     hesaplanır (`computeTargetStackSize`, `computeDynamicMaxArmies`).
 *  3. İlk `maxArmies` kadar ordu **Ana Ordu** olur; geri kalanı `MERGING` niyetiyle en yakın
 *     Ana Ordu'nun eyaletine doğru yürür (`assignAutoMergeOrders`).
 *  4. `MERGING` niyetli yürüyüşler `ArmyMovement.aiMergeIntent = true` ile işaretlenir; savaş
 *     AI'ı bu hareketleri devralmaz (bkz. `repairAiMarchRoutes`, `redirectSiegeRelief`).
 *
 * Bu modül hiçbir UI/store dosyasına dokunmaz; AI turunun başında tek çağrı ile çalışır.
 */

/** 2.0 (2.000 asker) altındaki AI birliği tek başına saldırı / işgal / devriye görevi almaz. */
export const AI_MIN_COMBAT_SIZE = 2_000;

/** Hiçbir koşulda aşılmayan ordu sayısı tavanı. */
export const AI_MAX_ARMY_CAP = 25;

/** Küçük / orta devletler için ideal ordu boyu (20.0 = 20.000 asker). */
export const AI_SMALL_STATE_STACK_SIZE = 20_000;

/** Büyük güç eşiği: toplam 200.0 (200.000) asker. */
export const AI_GREAT_POWER_SOLDIER_THRESHOLD = 200_000;

/** Büyük güçler için ideal ordu boyu aralığı. */
export const AI_GREAT_POWER_MIN_STACK_SIZE = 50_000;
export const AI_GREAT_POWER_MAX_STACK_SIZE = 80_000;

/** Bir AI turunda ülke başına verilebilecek en fazla birleşme emri (performans freni). */
export const AI_MAX_MERGE_ORDERS_PER_NATION = 4;

/** Cephe eyaletinde bırakılan koruma (stay-behind) garnizonu üst sınırı. */
export const AI_FRONTLINE_STAY_BEHIND = 400;

/**
 * Cephedeki garnizon bu eşiğin altındaysa (0.1–0.55K gibi tek başına savunma yapamayacak
 * kalıntılar), 400 bırakma kuralı yüzünden haritada donup kalmak yerine tamamı en yakın
 * Ana Ordu'ya çekilip birleştirilir.
 */
export const AI_FRONTLINE_HELPLESS_PULLBACK_MAX = 550;

/** Asker başına eşleşme adayı kısa listesi (A* çağrılarını sınırlamak için). */
const NEAREST_MAIN_STACK_CANDIDATES = 3;

export interface AiArmyGroup {
  territoryId: string;
  troops: number;
  /** Sade (isim/bağış/teknoloji geçersiz kılması olmayan) yığınlardan mı oluşuyor? */
  simpleOnly: boolean;
  /** Eyalette aktif kuşatma / savaş / işgal var mı? (böyle eyaletlere dokunulmaz) */
  busy: boolean;
  centroid: [number, number];
}

export interface ArmyConsolidationResult {
  updatedTerritories: Record<string, Territory>;
  newMovements: ArmyMovement[];
  /** Aynı eyalette birleştirilen yığın sayısı. */
  mergedStacks: number;
  /** Ana orduya yönlendirilen ordu sayısı. */
  redirectedStacks: number;
  changed: boolean;
}

/**
 * Toplam asker sayısına göre ideal ordu boyunu verir.
 * - 200.0 (200.000) altı: 20.0
 * - 200.0 üstü: ağırlığa göre 50.0 → 80.0 (1.000.000 askerde tavana oturur)
 */
export function computeTargetStackSize(totalSoldiers: number): number {
  const safe = Math.max(0, Number(totalSoldiers) || 0);
  if (safe <= AI_GREAT_POWER_SOLDIER_THRESHOLD) {
    return AI_SMALL_STATE_STACK_SIZE;
  }
  const over = safe - AI_GREAT_POWER_SOLDIER_THRESHOLD;
  const span = AI_GREAT_POWER_MAX_STACK_SIZE - AI_GREAT_POWER_MIN_STACK_SIZE;
  const scaled = AI_GREAT_POWER_MIN_STACK_SIZE + (over / 800_000) * span;
  return Math.round(Math.min(AI_GREAT_POWER_MAX_STACK_SIZE, scaled));
}

/**
 * Dinamik ordu limiti: `maxArmies = max(1, min(25, ceil(total / targetStackSize)))`.
 */
export function computeDynamicMaxArmies(totalSoldiers: number): {
  targetStackSize: number;
  maxArmies: number;
} {
  const safe = Math.max(0, Number(totalSoldiers) || 0);
  const targetStackSize = computeTargetStackSize(safe);
  const maxArmies = Math.max(
    1,
    Math.min(AI_MAX_ARMY_CAP, Math.ceil(safe / Math.max(1, targetStackSize)))
  );
  return { targetStackSize, maxArmies };
}

/** Tek başına görev alamayacak kadar küçük mü? */
export function isTooSmallForSoloOrders(troops: number): boolean {
  return Math.max(0, Number(troops) || 0) < AI_MIN_COMBAT_SIZE;
}

/**
 * 1) Aynı eyaletteki sade AI yığınlarını en büyük ordunun içinde birleştirir.
 * Korunan yığınlar (isimli, bağıştan gelen, geri toparlanma hedefli) ve savaş/kuşatma
 * altındaki eyaletler atlanır; insan oyuncunun eyaletlerine hiç dokunulmaz.
 */
export function executeSameProvinceMerges(params: {
  tick: number;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  humanNationIds: Set<string>;
  battleTerritoryIds?: Set<string>;
  writeTerritory: (territory: Territory) => void;
}): { mergedStacks: number; mergedProvinces: number } {
  const { tick: _tick, territories, nations, humanNationIds, battleTerritoryIds, writeTerritory } = params;
  let mergedStacks = 0;
  let mergedProvinces = 0;

  for (const territory of Object.values(territories)) {
    if (!territory || !territory.ownerId) continue;
    if (humanNationIds.has(territory.ownerId)) continue;
    if (territory.isOccupied || territory.rebelHeld || territory.siege) continue;
    if (battleTerritoryIds?.has(territory.id)) continue;
    if (!nations[territory.ownerId] || nations[territory.ownerId].isEliminated) continue;
    const stacks = territory.ownArmies;
    if (!stacks || stacks.length < 2) continue;
    // v1.7.9: adlı / dolum işaretli AI yığınları da birleşebilir (bkz. isAiMergeableStack).
    if (!stacks.every((stack) => stack && isAiMergeableStack(stack))) continue;

    const before = stacks.length;
    const merged = mergeProvinceArmiesInPlace(territory);
    if (merged.mergedCount <= 1) continue;
    writeTerritory(merged.updatedTerritory);
    mergedStacks += before - 1;
    mergedProvinces += 1;
  }

  return { mergedStacks, mergedProvinces };
}

/**
 * 2 + 3 + 4) Orduları büyüklüğe göre sıralar, ilk `maxArmies` tanesini Ana Ordu ilan eder ve
 * kalan her orduyu en yakın Ana Ordu'nun eyaletine `MERGING` niyetiyle yürütür.
 */
export function assignAutoMergeOrders(params: {
  tick: number;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  movements: ArmyMovement[];
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  navalFleets?: NavalFleet[];
  humanNationIds: Set<string>;
  battleTerritoryIds?: Set<string>;
  maxOrdersPerNation?: number;
  writeTerritory: (territory: Territory) => void;
}): { redirectedStacks: number; newMovements: ArmyMovement[] } {
  const {
    tick,
    territories,
    nations,
    movements,
    relations,
    wars,
    navalFleets,
    humanNationIds,
    battleTerritoryIds,
    maxOrdersPerNation = AI_MAX_MERGE_ORDERS_PER_NATION,
    writeTerritory,
  } = params;

  const newMovements: ArmyMovement[] = [];
  let redirectedStacks = 0;

  // Eyaletleri sahiplerine göre grupla (tek O(T) geçiş).
  const ownedByOwner = new Map<string, Territory[]>();
  const marchingFrom = new Set<string>();
  const mergeTargetedDestinations = new Set<string>();
  for (const movement of movements) {
    if (movement.isNaval) continue;
    marchingFrom.add(`${movement.ownerId}|${movement.fromTerritoryId}`);
    if (movement.aiMergeIntent) {
      mergeTargetedDestinations.add(`${movement.ownerId}|${movement.finalDestinationId || movement.toTerritoryId}`);
    }
  }
  for (const territory of Object.values(territories)) {
    if (!territory || !territory.ownerId) continue;
    let list = ownedByOwner.get(territory.ownerId);
    if (!list) {
      list = [];
      ownedByOwner.set(territory.ownerId, list);
    }
    list.push(territory);
  }

  const aiOwners = [...ownedByOwner.keys()].filter((ownerId) => {
    if (humanNationIds.has(ownerId)) return false;
    const nation = nations[ownerId];
    return Boolean(nation && !nation.isEliminated);
  }).sort();

  for (const ownerId of aiOwners) {
    const owned = ownedByOwner.get(ownerId) || [];
    if (owned.length === 0) continue;

    const marchingTroops = movements
      .filter((m) => m.ownerId === ownerId && !m.isNaval && m.troops > 0)
      .reduce((sum, m) => sum + m.troops, 0);
    const garrisonTroops = owned.reduce((sum, t) => sum + Math.max(0, t.garrison || 0), 0);
    const { maxArmies } = computeDynamicMaxArmies(garrisonTroops + marchingTroops);

    // Aday ordular: kendi eyaletimizde, boşta, sade yığınlara sahip.
    const groups: AiArmyGroup[] = [];
    for (const territory of owned) {
      if (territory.isOccupied || territory.rebelHeld || territory.siege) continue;
      if (battleTerritoryIds?.has(territory.id)) continue;
      if (marchingFrom.has(`${ownerId}|${territory.id}`)) continue;
      const troops = Math.max(0, Math.round(territory.garrison || 0));
      if (troops <= 0) continue;
      const stacks = territory.ownArmies;
      const simpleOnly = !stacks || stacks.every((stack) => stack && isAiMergeableStack(stack));
      groups.push({
        territoryId: territory.id,
        troops,
        simpleOnly,
        busy: false,
        centroid: territory.centroid || [0, 0],
      });
    }
    if (groups.length <= 1) continue;

    groups.sort((a, b) => b.troops - a.troops || a.territoryId.localeCompare(b.territoryId));

    // Korumalı (isimli / bağış) yığınlar Ana Ordu olamaz ve yönlendirilemez.
    const eligible = groups.filter((group) => group.simpleOnly);
    if (eligible.length <= 1) continue;

    let mainStacks = eligible
      .filter((group) => group.troops >= AI_MIN_COMBAT_SIZE)
      .slice(0, maxArmies);
    if (mainStacks.length === 0) {
      // Hiçbiri savaş eşiğini geçmiyorsa en büyük ordu toplanma noktası olur.
      mainStacks = [eligible[0]];
    }
    const mainIds = new Set(mainStacks.map((group) => group.territoryId));

    let orders = 0;
    for (const group of eligible) {
      if (orders >= maxOrdersPerNation) break;
      if (mainIds.has(group.territoryId)) continue;
      if (mergeTargetedDestinations.has(`${ownerId}|${group.territoryId}`)) continue;

      const destination = pickNearestMainStack({
        ownerId,
        from: group,
        mainStacks,
        territories,
        nations,
        relations,
        wars,
        navalFleets,
      });
      if (!destination) continue;

      const sourceTerritory = territories[group.territoryId];
      if (!sourceTerritory) continue;
      const currentGarrison = Math.max(0, sourceTerritory.garrison || 0);
      // Cephedeki (savaş hâlindeki komşusu olan) eyalette güçlü bir birlik ayrılırken küçük bir
      // koruma garnizonu bırakılır; ancak garnizon zaten <= 550 (0.2–0.5K kalıntı) ise tek başına
      // tutunamayacağından donup kalmak yerine tamamen en yakın Ana Ordu'ya katılır.
      const stayBehind =
        isFrontlineTerritory(sourceTerritory, territories, wars) &&
        currentGarrison > AI_FRONTLINE_HELPLESS_PULLBACK_MAX
          ? Math.min(AI_FRONTLINE_STAY_BEHIND, currentGarrison)
          : 0;
      const sendTroops = Math.max(0, Math.round(currentGarrison - stayBehind));
      if (sendTroops < 5) continue;
      const detachment = deductFromProvinceOwnArmy(sourceTerritory, sendTroops);
      if (detachment.movedTroops < 5) continue;

      writeTerritory(detachment.updatedTerritory);
      const movement: ArmyMovement = {
        id: `ai_merge_${tick}_${group.territoryId}`,
        ownerId,
        fromTerritoryId: group.territoryId,
        toTerritoryId: destination.route.hops[0],
        finalDestinationId: destination.territoryId,
        routeQueue: destination.route.hops.slice(1),
        troops: detachment.movedTroops,
        units: detachment.sentUnits as UnitComposition,
        progress: 0,
        isAttack: false,
        // MERGING niyeti: savaş AI'ı bu yürüyüşü devralmaz, varışta ana orduya katılır.
        aiMergeIntent: true,
        mergeOnArrival: true,
        aiConsolidateOnArrival: 'all',
        ...(detachment.donorNationId ? { donorNationId: detachment.donorNationId } : {}),
        ...(detachment.techMultiplierOverride !== undefined
          ? { techMultiplierOverride: detachment.techMultiplierOverride }
          : {}),
        ...(detachment.modernizedTierOverride !== undefined
          ? { modernizedTierOverride: detachment.modernizedTierOverride }
          : {}),
      };
      newMovements.push(movement);
      marchingFrom.add(`${ownerId}|${group.territoryId}`);
      orders += 1;
      redirectedStacks += 1;
    }
  }

  return { redirectedStacks, newMovements };
}

/**
 * Bir ordu için erişilebilir en yakın Ana Ordu eyaletini bulur.
 * Yol bulma `findArmyRouteAStar` ile yapılır; savaş ilanı tetiklenmez.
 */
/** Eyaletin komşularından biri, sahibiyle savaş hâlinde olan bir ülkeye mi ait? */
function isFrontlineTerritory(
  territory: Territory,
  territories: Record<string, Territory>,
  wars: ActiveWar[]
): boolean {
  if (!territory.neighbors || territory.neighbors.length === 0) return false;
  const ownerId = territory.ownerId;
  const enemyIds = new Set<string>();
  for (const war of wars) {
    const attackers = new Set<string>([war.attackerId, ...(war.attackers || [])]);
    const defenders = new Set<string>([war.defenderId, ...(war.defenders || [])]);
    if (attackers.has(ownerId)) defenders.forEach((id) => enemyIds.add(id));
    else if (defenders.has(ownerId)) attackers.forEach((id) => enemyIds.add(id));
  }
  if (enemyIds.size === 0) return false;
  return territory.neighbors.some((neighborId) => {
    const neighborOwner = territories[neighborId]?.ownerId;
    return Boolean(neighborOwner && enemyIds.has(neighborOwner));
  });
}

function pickNearestMainStack(params: {
  ownerId: string;
  from: AiArmyGroup;
  mainStacks: AiArmyGroup[];
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  navalFleets?: NavalFleet[];
}): { territoryId: string; route: { hops: string[] } } | null {
  const { ownerId, from, mainStacks, territories, nations, relations, wars, navalFleets } = params;

  const shortlist = [...mainStacks]
    .sort(
      (a, b) =>
        sphericalDegDist(from.centroid, a.centroid) - sphericalDegDist(from.centroid, b.centroid)
    )
    .slice(0, NEAREST_MAIN_STACK_CANDIDATES);

  for (const candidate of shortlist) {
    if (candidate.territoryId === from.territoryId) continue;
    const route = findArmyRouteAStar({
      fromId: from.territoryId,
      toId: candidate.territoryId,
      moverNationId: ownerId,
      territories,
      nations,
      relations,
      wars,
      navalFleets,
      allowTargetWarDeclaration: false,
    });
    if (route.reachable && route.hops.length > 0) {
      return { territoryId: candidate.territoryId, route: { hops: route.hops } };
    }
  }
  return null;
}

/**
 * AI turunun en başında çağrılan tek giriş noktası:
 * önce aynı eyaletteki artıkları birleştirir, sonra kalan dağınık orduları Ana Ordu'ya yönlendirir.
 */
export function runArmyConsolidationAI(params: {
  tick: number;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  movements: ArmyMovement[];
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  navalFleets?: NavalFleet[];
  humanNationIds: Set<string>;
  battleTerritoryIds?: Set<string>;
  maxMergeOrdersPerNation?: number;
}): ArmyConsolidationResult {
  const { tick, nations, territories, movements, relations, wars, navalFleets, humanNationIds } = params;

  let working: Record<string, Territory> = territories;
  let changed = false;

  const writeTerritory = (territory: Territory) => {
    if (!changed) {
      working = { ...territories };
      changed = true;
    }
    working[territory.id] = territory;
  };

  const mergeResult = executeSameProvinceMerges({
    tick,
    territories: working,
    nations,
    humanNationIds,
    battleTerritoryIds: params.battleTerritoryIds,
    writeTerritory,
  });

  const orderResult = assignAutoMergeOrders({
    tick,
    territories: working,
    nations,
    movements,
    relations,
    wars,
    navalFleets,
    humanNationIds,
    battleTerritoryIds: params.battleTerritoryIds,
    maxOrdersPerNation: params.maxMergeOrdersPerNation,
    writeTerritory,
  });

  return {
    updatedTerritories: changed ? working : territories,
    newMovements: orderResult.newMovements,
    mergedStacks: mergeResult.mergedStacks,
    redirectedStacks: orderResult.redirectedStacks,
    changed: changed || orderResult.newMovements.length > 0,
  };
}
