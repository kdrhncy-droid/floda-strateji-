import {
  ActiveNavalBattle,
  ActiveWar,
  GameModeId,
  Nation,
  NavalEraTier,
  NavalFleet,
  NavalShipClass,
  NavalShipComposition,
  NavalShipDefinition,
  Territory,
} from '../types/game';
import { isAtWar } from './core/diplomacyHelpers';
import { resolveSeaRegionName } from './core/combatAndNavalCalc';
import { isTerritoryCoastal } from './worldBuilder';

export const NAVAL_SHIP_CLASSES: NavalShipClass[] = ['heavy', 'ranged', 'fast'];

export const NAVAL_ERA_LABELS: Record<NavalEraTier, string> = {
  0: 'I. Nesil · Kadırga & Kalyon Çağı',
  1: 'II. Nesil · Hat Gemisi & Barut Filosu',
  2: 'III. Nesil · Dretnot & Çelik Donanma',
  3: 'IV. Nesil · Nükleer & Füze Donanması',
};

/**
 * 4 Naval Eras x 3 Warship Classes = 12 Distinct Warships.
 * - Heavy (Ağır): Highest firepower & hull armor, slow speed, medium blockade radius, highest cost & upkeep.
 * - Ranged (Menzilli): Widest coastal blockade boundary & long-range bombardment, balanced speed & cost.
 * - Fast (Seri): Highest sea speed & pursuit, narrowest blockade radius, lowest cost among warships (still far pricier than land troops).
 */
export const NAVAL_SHIP_CATALOG: NavalShipDefinition[] = [
  // ERA 0 — 1440 Orta Çağ / Erken Yelkenli Donanması
  {
    id: 'ship_e0_heavy',
    eraTier: 0,
    shipClass: 'heavy',
    name: 'Büyük Kalyon',
    shortName: 'Kalyon',
    roleLabel: 'Ağır Savaş Gemisi',
    description:
      'Çok katlı bronz topları ve kalın meşe gövdesiyle deniz muharebelerinin ağır vurucu gücü. Yavaş fakat son derece dayanıklıdır.',
    attack: 52,
    defense: 58,
    hullHp: 130,
    speedMult: 0.72,
    blockadeRadiusDeg: 3.8,
    goldCost: 1450,
    dailyUpkeepGold: 4,
    buildDays: 14,
  },
  {
    id: 'ship_e0_ranged',
    eraTier: 0,
    shipClass: 'ranged',
    name: 'Topçu Karavelası',
    shortName: 'Karavela',
    roleLabel: 'Menzilli Savaş Gemisi',
    description:
      'Uzun namlulu borda toplarıyla geniş kıyı şeridini abluka altında tutar ve düşman çıkarmalarını açık denizden döver.',
    attack: 44,
    defense: 36,
    hullHp: 95,
    speedMult: 0.96,
    blockadeRadiusDeg: 5.6,
    goldCost: 1150,
    dailyUpkeepGold: 3,
    buildDays: 11,
  },
  {
    id: 'ship_e0_fast',
    eraTier: 0,
    shipClass: 'fast',
    name: 'Seri Kadırga',
    shortName: 'Kadırga',
    roleLabel: 'Seri Savaş Gemisi',
    description:
      'Kürek ve latin yelkeni sayesinde rüzgârsız denizlerde bile hızla manevra yapan çevik vur-kaç savaş gemisi.',
    attack: 28,
    defense: 24,
    hullHp: 72,
    speedMult: 1.44,
    blockadeRadiusDeg: 2.9,
    goldCost: 820,
    dailyUpkeepGold: 2,
    buildDays: 8,
  },

  // ERA 1 — Hat Gemisi & Barut Filosu (Teknoloji: mil_3b veya mil_5)
  {
    id: 'ship_e1_heavy',
    eraTier: 1,
    shipClass: 'heavy',
    name: 'Üç Ambarlı Hat Gemisi',
    shortName: 'Hat Gemisi',
    roleLabel: 'Ağır Savaş Gemisi',
    description:
      'Üç güverteli 100 topluk dev amiral gemisi. Düşman hattını ezici borda ateşiyle yarıp dağıtır.',
    attack: 78,
    defense: 86,
    hullHp: 175,
    speedMult: 0.78,
    blockadeRadiusDeg: 4.3,
    goldCost: 2150,
    dailyUpkeepGold: 5,
    buildDays: 16,
    requiredTechId: 'mil_3b',
  },
  {
    id: 'ship_e1_ranged',
    eraTier: 1,
    shipClass: 'ranged',
    name: 'Bombardıman Fırkateyni',
    shortName: 'Bomb. Fırkateyni',
    roleLabel: 'Menzilli Savaş Gemisi',
    description:
      'Ağır havan ve uzun menzilli kıyı toplarıyla geniş deniz sahalarında kesintisiz abluka kurar.',
    attack: 66,
    defense: 54,
    hullHp: 128,
    speedMult: 1.05,
    blockadeRadiusDeg: 6.4,
    goldCost: 1720,
    dailyUpkeepGold: 4,
    buildDays: 13,
    requiredTechId: 'mil_3b',
  },
  {
    id: 'ship_e1_fast',
    eraTier: 1,
    shipClass: 'fast',
    name: 'Buharlı Korvet',
    shortName: 'Korvet',
    roleLabel: 'Seri Savaş Gemisi',
    description:
      'Yüksek süratli keşif, akın ve filo koruma gemisi. Düşman devriyelerini hızla yakalar.',
    attack: 44,
    defense: 38,
    hullHp: 96,
    speedMult: 1.56,
    blockadeRadiusDeg: 3.3,
    goldCost: 1240,
    dailyUpkeepGold: 3,
    buildDays: 10,
    requiredTechId: 'mil_3b',
  },

  // ERA 2 — 1934 II. Dünya Savaşı Çelik Donanması (Teknoloji: mil_7b veya mil_8)
  {
    id: 'ship_e2_heavy',
    eraTier: 2,
    shipClass: 'heavy',
    name: 'Dretnot Zırhlısı',
    shortName: 'Dretnot',
    roleLabel: 'Ağır Savaş Gemisi',
    description:
      'Kalın zırh kuşağı ve devasa 380mm taretleriyle okyanusların tartışmasız ağır çelik kalesi.',
    attack: 116,
    defense: 128,
    hullHp: 245,
    speedMult: 0.85,
    blockadeRadiusDeg: 4.9,
    goldCost: 3200,
    dailyUpkeepGold: 6,
    buildDays: 18,
    requiredTechId: 'mil_7b',
  },
  {
    id: 'ship_e2_ranged',
    eraTier: 2,
    shipClass: 'ranged',
    name: 'Ağır Kruvazör',
    shortName: 'Kruvazör',
    roleLabel: 'Menzilli Savaş Gemisi',
    description:
      'Radar destekli uzun menzilli top bataryalarıyla çok geniş deniz bölgelerini abluka altında tutar.',
    attack: 96,
    defense: 80,
    hullHp: 176,
    speedMult: 1.16,
    blockadeRadiusDeg: 7.4,
    goldCost: 2550,
    dailyUpkeepGold: 5,
    buildDays: 14,
    requiredTechId: 'mil_7b',
  },
  {
    id: 'ship_e2_fast',
    eraTier: 2,
    shipClass: 'fast',
    name: 'Muhrip',
    shortName: 'Muhrip',
    roleLabel: 'Seri Savaş Gemisi',
    description:
      'Torpido ve yüksek süratli türbinleriyle çevik deniz muharebelerinin vazgeçilmez seri refakat gemisi.',
    attack: 64,
    defense: 56,
    hullHp: 132,
    speedMult: 1.7,
    blockadeRadiusDeg: 3.9,
    goldCost: 1850,
    dailyUpkeepGold: 3,
    buildDays: 11,
    requiredTechId: 'mil_7b',
  },

  // ERA 3 — 2026 Modern Nükleer & Füze Donanması (Teknoloji: mil_10 veya mil_11b)
  {
    id: 'ship_e3_heavy',
    eraTier: 3,
    shipClass: 'heavy',
    name: 'Uçak Gemisi',
    shortName: 'Uçak Gemisi',
    roleLabel: 'Ağır Savaş Gemisi',
    description:
      'Nükleer tahrikli yüzer hava üssü. Denizlerde ezici güç projeksiyonu sağlar ancak inşası ve bakımı servet gerektirir.',
    attack: 168,
    defense: 178,
    hullHp: 330,
    speedMult: 0.94,
    blockadeRadiusDeg: 5.8,
    goldCost: 4800,
    dailyUpkeepGold: 7,
    buildDays: 20,
    requiredTechId: 'mil_10',
  },
  {
    id: 'ship_e3_ranged',
    eraTier: 3,
    shipClass: 'ranged',
    name: 'Füze Kruvazörü',
    shortName: 'Füze Kruvazörü',
    roleLabel: 'Menzilli Savaş Gemisi',
    description:
      'Dikey fırlatma seyir ve gemisavar füzeleriyle yüzlerce kilometrelik kıyı şeridini tam abluka altına alır.',
    attack: 142,
    defense: 116,
    hullHp: 235,
    speedMult: 1.28,
    blockadeRadiusDeg: 8.6,
    goldCost: 3850,
    dailyUpkeepGold: 5,
    buildDays: 16,
    requiredTechId: 'mil_10',
  },
  {
    id: 'ship_e3_fast',
    eraTier: 3,
    shipClass: 'fast',
    name: 'Gizli Fırkateyn',
    shortName: 'Gizli Fırkateyn',
    roleLabel: 'Seri Savaş Gemisi',
    description:
      'Düşük radar izli gövdesi ve yüksek süratiyle hızlı müdahale, devriye ve önleme görevleri için tasarlanmıştır.',
    attack: 96,
    defense: 82,
    hullHp: 174,
    speedMult: 1.88,
    blockadeRadiusDeg: 4.5,
    goldCost: 2750,
    dailyUpkeepGold: 3,
    buildDays: 12,
    requiredTechId: 'mil_10',
  },
];

export function getTotalShipCount(
  ships: NavalShipComposition | undefined | null
): number {
  if (!ships) return 0;
  return (
    Math.max(0, Math.floor(ships.heavy || 0)) +
    Math.max(0, Math.floor(ships.ranged || 0)) +
    Math.max(0, Math.floor(ships.fast || 0))
  );
}

export function getNavalShipDefinition(
  eraTier: NavalEraTier,
  shipClass: NavalShipClass
): NavalShipDefinition {
  const safeTier = Math.max(0, Math.min(3, Math.floor(eraTier))) as NavalEraTier;
  return (
    NAVAL_SHIP_CATALOG.find(
      (s) => s.eraTier === safeTier && s.shipClass === shipClass
    ) || NAVAL_SHIP_CATALOG[0]
  );
}

export function getNavalEraShips(
  eraTier: NavalEraTier
): [NavalShipDefinition, NavalShipDefinition, NavalShipDefinition] {
  return [
    getNavalShipDefinition(eraTier, 'heavy'),
    getNavalShipDefinition(eraTier, 'ranged'),
    getNavalShipDefinition(eraTier, 'fast'),
  ];
}

export function getNavalEraLabel(eraTier: NavalEraTier): string {
  const safeTier = Math.max(0, Math.min(3, Math.floor(eraTier))) as NavalEraTier;
  return NAVAL_ERA_LABELS[safeTier];
}

export function getNationStartingNavalTier(gameMode: GameModeId): NavalEraTier {
  if (gameMode === 'EMPIRES_1440' || gameMode === 'EMPIRES_1512' || gameMode === 'EMPIRES_1683') return 0;
  if (gameMode === 'SICK_MAN_1876') return 1;
  if (gameMode === 'WW2_1934') return 2;
  return 3;
}

/**
 * Highest naval generation unlocked by the nation's military/naval technologies.
 * Even when a new era is unlocked, existing fleets stay at their current tier until the nation upgrades its navy!
 */
export function getNationUnlockedNavalTier(
  nation: Pick<Nation, 'unlockedTechs'> | undefined | null,
  gameMode: GameModeId = 'EMPIRES_1440'
): NavalEraTier {
  const baseTier = getNationStartingNavalTier(gameMode);
  const unlocked = nation?.unlockedTechs || [];
  let techTier: NavalEraTier = baseTier;

  if (
    unlocked.includes('mil_10') ||
    unlocked.includes('mil_11b') ||
    unlocked.includes('mil_12')
  ) {
    techTier = Math.max(techTier, 3) as NavalEraTier;
  } else if (
    unlocked.includes('mil_7b') ||
    unlocked.includes('mil_8') ||
    unlocked.includes('mil_8b')
  ) {
    techTier = Math.max(techTier, 2) as NavalEraTier;
  } else if (
    unlocked.includes('mil_3b') ||
    unlocked.includes('mil_5') ||
    unlocked.includes('mil_6b')
  ) {
    techTier = Math.max(techTier, 1) as NavalEraTier;
  }

  return techTier;
}

export function getNationModernizedNavalTier(
  nation: Pick<Nation, 'modernizedNavalTier'> | undefined | null,
  gameMode: GameModeId = 'EMPIRES_1440'
): NavalEraTier {
  const baseTier = getNationStartingNavalTier(gameMode);
  const raw = nation?.modernizedNavalTier;
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return baseTier;
  return Math.max(baseTier, Math.min(3, Math.floor(raw))) as NavalEraTier;
}

export interface FleetCombatStats {
  totalShips: number;
  attackPower: number;
  defensePower: number;
  combatPower: number;
  totalHullHp: number;
  speedMult: number;
  blockadeRadiusDeg: number;
  dailyUpkeepGold: number;
  dominantClass: NavalShipClass;
}

export function computeFleetStats(
  fleet: Pick<NavalFleet, 'eraTier' | 'ships' | 'morale' | 'hpPct'> & {
    templateSnapshot?: NavalFleet['templateSnapshot'];
  },
  navalBonusMult: number = 1.0,
  admiralBonuses?: { attackMult?: number; defenseMult?: number; speedMult?: number }
): FleetCombatStats {
  const heavyCount = Math.max(0, Math.floor(fleet.ships?.heavy || 0));
  const rangedCount = Math.max(0, Math.floor(fleet.ships?.ranged || 0));
  const fastCount = Math.max(0, Math.floor(fleet.ships?.fast || 0));
  const totalShips = heavyCount + rangedCount + fastCount;

  const heavyDef = getNavalShipDefinition(fleet.eraTier, 'heavy');
  const rangedDef = getNavalShipDefinition(fleet.eraTier, 'ranged');
  const fastDef = getNavalShipDefinition(fleet.eraTier, 'fast');

  if (totalShips <= 0) {
    return {
      totalShips: 0,
      attackPower: 0,
      defensePower: 0,
      combatPower: 0,
      totalHullHp: 0,
      speedMult: 1.0,
      blockadeRadiusDeg: 0,
      dailyUpkeepGold: 0,
      dominantClass: 'fast',
    };
  }

  const moraleMult = 0.65 + (Math.max(15, Math.min(100, fleet.morale ?? 100)) / 100) * 0.35;
  const hpMult = 0.6 + (Math.max(20, Math.min(100, fleet.hpPct ?? 100)) / 100) * 0.4;
  const { attackMult: admAtk = 1, defenseMult: admDef = 1, speedMult: admSpd = 1 } = admiralBonuses || {};
  const snap = fleet.templateSnapshot;
  const tplAtkMult = snap ? Math.max(0.9, Math.min(1.35, 1 + Math.max(0, (snap.attack - 24) / 140))) : 1;
  const tplDefMult = snap ? Math.max(0.9, Math.min(1.35, 1 + Math.max(0, (snap.defense - 24) / 140))) : 1;
  const tplHpMult = snap ? Math.max(0.9, Math.min(1.35, 1 + Math.max(0, (snap.hullHp - 120) / 500))) : 1;
  const tplSpdMult = snap ? Math.max(0.9, Math.min(1.25, 1 + Math.max(0, (snap.speed - 3) / 16))) : 1;
  const rawAttack = heavyCount * heavyDef.attack + rangedCount * rangedDef.attack + fastCount * fastDef.attack;
  const rawDefense = heavyCount * heavyDef.defense + rangedCount * rangedDef.defense + fastCount * fastDef.defense;
  const totalHullHp = Math.round((heavyCount * heavyDef.hullHp + rangedCount * rangedDef.hullHp + fastCount * fastDef.hullHp) * tplHpMult);
  const attackPower = Math.round(rawAttack * navalBonusMult * admAtk * tplAtkMult * moraleMult * hpMult);
  const defensePower = Math.round(rawDefense * navalBonusMult * admDef * tplDefMult * moraleMult * hpMult);
  const combatPower = Math.round(attackPower * 0.56 + defensePower * 0.44);
  const weightedSpeed =
    ((heavyCount * heavyDef.speedMult + rangedCount * rangedDef.speedMult + fastCount * fastDef.speedMult) /
      totalShips) *
    admSpd *
    tplSpdMult;

  // Dynamic blockade boundary: determined by the longest-range warship class present + modest fleet size projection
  let maxClassRadius = 0;
  if (rangedCount > 0) maxClassRadius = Math.max(maxClassRadius, rangedDef.blockadeRadiusDeg);
  if (heavyCount > 0) maxClassRadius = Math.max(maxClassRadius, heavyDef.blockadeRadiusDeg);
  if (fastCount > 0) maxClassRadius = Math.max(maxClassRadius, fastDef.blockadeRadiusDeg);
  const sizeBonus = Math.min(1.6, Math.log2(1 + totalShips) * 0.42);
  const blockadeRadiusDeg = Number((maxClassRadius + sizeBonus).toFixed(2));

  const dailyUpkeepGold = Math.round(
    heavyCount * heavyDef.dailyUpkeepGold +
      rangedCount * rangedDef.dailyUpkeepGold +
      fastCount * fastDef.dailyUpkeepGold
  );

  let dominantClass: NavalShipClass = 'fast';
  if (heavyCount > 0 && heavyCount >= rangedCount && heavyCount >= fastCount) {
    dominantClass = 'heavy';
  } else if (rangedCount > 0 && rangedCount >= fastCount) {
    dominantClass = 'ranged';
  } else if (heavyCount > 0 && fastCount === 0) {
    dominantClass = 'heavy';
  }

  return {
    totalShips,
    attackPower,
    defensePower,
    combatPower,
    totalHullHp,
    speedMult: Number(weightedSpeed.toFixed(2)),
    blockadeRadiusDeg,
    dailyUpkeepGold,
    dominantClass,
  };
}

export function computeNationNavalUpkeep(
  nationId: string,
  navalFleets: NavalFleet[] = []
): { dailyUpkeepGold: number; totalWarships: number; fleetCount: number } {
  let dailyUpkeepGold = 0;
  let totalWarships = 0;
  let fleetCount = 0;
  for (const fleet of navalFleets) {
    if (!fleet || fleet.ownerId !== nationId) continue;
    const stats = computeFleetStats(fleet, 1);
    if (stats.totalShips <= 0) continue;
    dailyUpkeepGold += stats.dailyUpkeepGold;
    totalWarships += stats.totalShips;
    fleetCount += 1;
  }
  return { dailyUpkeepGold, totalWarships, fleetCount };
}

export function calculateNavyModernizationCost(
  nation: Pick<Nation, 'id' | 'unlockedTechs' | 'modernizedNavalTier'> | undefined | null,
  navalFleets: NavalFleet[],
  gameMode: GameModeId
): {
  currentTier: NavalEraTier;
  targetTier: NavalEraTier;
  canUpgrade: boolean;
  totalShipsToUpgrade: number;
  goldCost: number;
} {
  const currentTier = getNationModernizedNavalTier(nation, gameMode);
  const targetTier = getNationUnlockedNavalTier(nation, gameMode);
  if (!nation || targetTier <= currentTier) {
    return {
      currentTier,
      targetTier,
      canUpgrade: false,
      totalShipsToUpgrade: 0,
      goldCost: 0,
    };
  }

  const ownedFleets = navalFleets.filter((f) => f && f.ownerId === nation.id);
  let totalShips = 0;
  let shipRetrofitGold = 0;
  const targetHeavy = getNavalShipDefinition(targetTier, 'heavy');
  const targetRanged = getNavalShipDefinition(targetTier, 'ranged');
  const targetFast = getNavalShipDefinition(targetTier, 'fast');

  for (const f of ownedFleets) {
    if (f.eraTier >= targetTier) continue;
    const h = Math.max(0, f.ships?.heavy || 0);
    const r = Math.max(0, f.ships?.ranged || 0);
    const fa = Math.max(0, f.ships?.fast || 0);
    totalShips += h + r + fa;
    shipRetrofitGold +=
      h * targetHeavy.goldCost * 0.48 +
      r * targetRanged.goldCost * 0.48 +
      fa * targetFast.goldCost * 0.48;
  }

  // Base naval dockyard doctrine retooling fee + per-ship retrofit cost
  const baseDockyardFee = 900 + targetTier * 650;
  const goldCost = Math.round(baseDockyardFee + shipRetrofitGold);

  return {
    currentTier,
    targetTier,
    canUpgrade: true,
    totalShipsToUpgrade: totalShips,
    goldCost,
  };
}

/**
 * Computes a deterministic offshore sea coordinate right next to a coastal province
 * by pushing outward away from nearby inland/land territory centroids so warships anchor on water, never on land.
 */
export function computeOffshorePortAnchor(
  portTerr: Territory,
  territories: Record<string, Territory>
): [number, number] {
  if (
    Array.isArray(portTerr.portAnchor) &&
    portTerr.portAnchor.length === 2 &&
    Number.isFinite(portTerr.portAnchor[0]) &&
    Number.isFinite(portTerr.portAnchor[1])
  ) {
    return [portTerr.portAnchor[0], portTerr.portAnchor[1]];
  }
  const [lon, lat] = portTerr.centroid;
  let sumDx = 0;
  let sumDy = 0;
  let count = 0;

  for (const nbId of portTerr.neighbors || []) {
    const nb = territories[nbId];
    if (!nb || !nb.centroid) continue;
    const dx = nb.centroid[0] - lon;
    const dy = nb.centroid[1] - lat;
    const d = Math.hypot(dx, dy);
    if (d > 0.05 && d < 9) {
      sumDx += dx / d;
      sumDy += dy / d;
      count += 1;
    }
  }

  // If no neighbor vector (isolated island!), offset slightly south-west into open water
  let outX = count > 0 ? -sumDx : -0.7;
  let outY = count > 0 ? -sumDy : -0.7;
  const mag = Math.hypot(outX, outY);
  if (mag < 0.08) {
    outX = 0.65;
    outY = -0.75;
  } else {
    outX /= mag;
    outY /= mag;
  }

  // Pick a clean coastal offshore distance (~1.2° to ~1.75°) that maximizes clearance from all province centroids
  let bestCoords: [number, number] = [
    Math.max(-178, Math.min(178, Number((lon + outX * 1.45).toFixed(3)))),
    Math.max(-68, Math.min(76, Number((lat + outY * 1.45).toFixed(3)))),
  ];
  let bestClearance = -1;

  const candidateAngles = [0, 0.35, -0.35, 0.75, -0.75, 1.15, -1.15, Math.PI];
  const allTerrs = Object.values(territories);
  for (const angleOffset of candidateAngles) {
    const cos = Math.cos(angleOffset);
    const sin = Math.sin(angleOffset);
    const rx = outX * cos - outY * sin;
    const ry = outX * sin + outY * cos;
    const candLon = Math.max(-178, Math.min(178, lon + rx * 1.45));
    const candLat = Math.max(-68, Math.min(76, lat + ry * 1.45));

    let minDist = 999;
    for (const other of allTerrs) {
      if (!other || !other.centroid) continue;
      const d = Math.hypot(other.centroid[0] - candLon, other.centroid[1] - candLat);
      if (d < minDist) minDist = d;
    }
    if (minDist > bestClearance) {
      bestClearance = minDist;
      bestCoords = [Number(candLon.toFixed(3)), Number(candLat.toFixed(3))];
    }
  }

  return bestCoords;
}

const HISTORIC_MARITIME_POWERS = new Set([
  '792', // Ottoman / Turkey
  '826', // England / UK
  '724', // Castile / Spain
  '620', // Portugal
  '250', // France
  '380', // Venice / Italy
  '840', // USA
  '392', // Japan
  '156', // Ming / China
  '643', // Russia / USSR
  '276', // Germany
  '528', // Netherlands
  '300', // Greece / Byzantium
  '818', // Mamluk / Egypt
  '752', // Sweden
  '208', // Denmark
]);

/**
 * Generates scarce, historically proportional starting NavalFleets for coastal nations.
 * - Landlocked nations receive 0 warships.
 * - Even major naval superpowers start with modest fleets (3-6 warships) anchored right outside their home port,
 *   because warships are expensive and carry heavy daily gold upkeep.
 */
export function generateStartingNavalFleets(
  nations: Record<string, Nation>,
  territories: Record<string, Territory>,
  gameMode: GameModeId
): NavalFleet[] {
  const fleets: NavalFleet[] = [];
  const startTier = getNationStartingNavalTier(gameMode);

  const coastalByNation = new Map<string, Territory[]>();
  const totalProvsByNation = new Map<string, number>();

  for (const t of Object.values(territories)) {
    if (!t || !t.ownerId) continue;
    totalProvsByNation.set(t.ownerId, (totalProvsByNation.get(t.ownerId) || 0) + 1);
    if (isTerritoryCoastal(t)) {
      const list = coastalByNation.get(t.ownerId) || [];
      list.push(t);
      coastalByNation.set(t.ownerId, list);
    }
  }

  for (const nation of Object.values(nations)) {
    if (!nation || nation.isEliminated) continue;
    const coastalList = coastalByNation.get(nation.id);
    if (!coastalList || coastalList.length === 0) continue;

    // Pick best home port: coastal capital > highest shipyard > highest population
    coastalList.sort(
      (a, b) =>
        Number(Boolean(b.isCapital)) - Number(Boolean(a.isCapital)) ||
        (b.buildings?.shipyard || 0) - (a.buildings?.shipyard || 0) ||
        (b.population || 0) - (a.population || 0)
    );
    const homePort = coastalList[0];
    const totalProvs = totalProvsByNation.get(nation.id) || coastalList.length;
    const isHistoricMaritime = HISTORIC_MARITIME_POWERS.has(nation.id);

    // Keep starting fleets genuinely small & precious (much smaller than land armies!)
    let ships: NavalShipComposition = { heavy: 0, ranged: 0, fast: 0 };
    if (gameMode === 'WW2_1934' && nation.id === '620') {
      // Historically, 1934 Estado Novo Portugal fielded light colonial escorts/sloops rather than dreadnoughts.
      ships = { heavy: 0, ranged: 1, fast: 2 };
    } else if (totalProvs >= 22 || (isHistoricMaritime && totalProvs >= 10)) {
      ships = { heavy: 2, ranged: 2, fast: 2 }; // 6 warships for top naval empires
    } else if (totalProvs >= 11 || (isHistoricMaritime && totalProvs >= 4)) {
      ships = { heavy: 1, ranged: 1, fast: 2 }; // 4 warships for strong regional coastal powers
    } else if (totalProvs >= 4 || coastalList.length >= 2) {
      ships = { heavy: 0, ranged: 1, fast: 1 }; // 2 warships for medium coastal states
    } else if (isHistoricMaritime || (homePort.population || 0) >= 600) {
      ships = { heavy: 0, ranged: 0, fast: 1 }; // 1 fast ship for small maritime states/islands
    }

    if (getTotalShipCount(ships) <= 0) continue;

    const anchorCoords = computeOffshorePortAnchor(homePort, territories);
    const seaLabel = resolveSeaRegionName(anchorCoords);

    fleets.push({
      id: `fleet_init_${nation.id}_${homePort.id}`,
      ownerId: nation.id,
      name: `${seaLabel} (${homePort.name})`,
      coords: anchorCoords,
      homePortTerritoryId: homePort.id,
      eraTier: startTier,
      ships,
      morale: 100,
      hpPct: 100,
    });
  }

  return fleets;
}

/**
 * Checks whether a coastal province is currently blockaded by a hostile NavalFleet
 * at war with `landerNationId` (using each fleet's dynamic ship-class blockade radius).
 * Note: Embarked land armies (SeaArmy) NEVER blockade coasts — ONLY real NavalFleets do!
 */
export function findBlockadingEnemyFleetForCoast(params: {
  territory: Territory;
  landerNationId: string;
  navalFleets: NavalFleet[];
  wars: ActiveWar[];
}): NavalFleet | null {
  const { territory, landerNationId, navalFleets, wars } = params;
  if (!territory || !isTerritoryCoastal(territory) || !territory.centroid) {
    return null;
  }
  if (!navalFleets || navalFleets.length === 0 || !wars || wars.length === 0) {
    return null;
  }

  let strongestBlockader: NavalFleet | null = null;
  let strongestPower = -1;

  for (const fleet of navalFleets) {
    if (!fleet || fleet.ownerId === landerNationId || !fleet.coords) continue;
    const stats = computeFleetStats(fleet, 1);
    if (stats.totalShips <= 0) continue;
    if (!isAtWar(wars, landerNationId, fleet.ownerId)) continue;

    const dist = Math.hypot(
      fleet.coords[0] - territory.centroid[0],
      fleet.coords[1] - territory.centroid[1]
    );
    if (dist <= stats.blockadeRadiusDeg && stats.combatPower > strongestPower) {
      strongestPower = stats.combatPower;
      strongestBlockader = fleet;
    }
  }

  return strongestBlockader;
}

/**
 * Checks whether a sea embarkation or sea-crossing corridor (`fromCoords -> toCoords`, optionally departing `fromTerritory`)
 * is currently dominated/blocked by any warring enemy NavalFleet.
 * Land armies CANNOT embark onto sea or cross waters controlled by hostile warships until friendly warships destroy them!
 */
export function findHostileSeaControlFleet(params: {
  fromCoords: [number, number];
  toCoords: [number, number];
  fromTerritory?: Territory | null;
  toTerritory?: Territory | null;
  moverNationId: string;
  navalFleets?: NavalFleet[];
  wars: ActiveWar[];
}): NavalFleet | null {
  const { fromCoords, toCoords, fromTerritory, toTerritory, moverNationId, navalFleets, wars } = params;
  if (!navalFleets || navalFleets.length === 0 || !wars || wars.length === 0) return null;

  for (const coast of [fromTerritory, toTerritory]) {
    if (coast && isTerritoryCoastal(coast)) {
      const portBlockader = findBlockadingEnemyFleetForCoast({
        territory: coast, landerNationId: moverNationId, navalFleets, wars,
      });
      if (portBlockader) return portBlockader;
    }
  }

  const sampleRatios = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1.0];
  const midPoint: [number, number] = [(fromCoords[0] + toCoords[0]) * 0.5, (fromCoords[1] + toCoords[1]) * 0.5];
  const midRegion = resolveSeaRegionName(midPoint);
  let strongestFleet: NavalFleet | null = null;
  let strongestPower = -1;

  for (const fleet of navalFleets) {
    if (!fleet || fleet.ownerId === moverNationId || !fleet.coords) continue;
    const stats = computeFleetStats(fleet, 1);
    if (stats.totalShips <= 0 || !isAtWar(wars, moverNationId, fleet.ownerId)) continue;
    const denialRadius = Math.max(stats.blockadeRadiusDeg, 4.2);
    const sameBasin =
      midRegion !== 'Açık Deniz Filosu' &&
      resolveSeaRegionName(fleet.coords) === midRegion &&
      Math.hypot(fleet.coords[0] - midPoint[0], fleet.coords[1] - midPoint[1]) <= 6.2;

    if (sameBasin && stats.combatPower > strongestPower) {
      strongestPower = stats.combatPower;
      strongestFleet = fleet;
      continue;
    }
    for (const u of sampleRatios) {
      const px = fromCoords[0] + (toCoords[0] - fromCoords[0]) * u;
      const py = fromCoords[1] + (toCoords[1] - fromCoords[1]) * u;
      if (Math.hypot(fleet.coords[0] - px, fleet.coords[1] - py) <= denialRadius && stats.combatPower > strongestPower) {
        strongestPower = stats.combatPower;
        strongestFleet = fleet;
        break;
      }
    }
  }

  return strongestFleet;
}

/**
 * Returns the set of coastal territory IDs currently blockaded by hostile real NavalFleets
 * (strictly warship fleets, NEVER embarked land armies), using each fleet's ship-class blockade radius.
 */
export function computeNavalFleetBlockadedTerritoryIds(
  territories: Record<string, Territory>,
  wars: ActiveWar[],
  navalFleets: NavalFleet[] = []
): Set<string> {
  const blockaded = new Set<string>();
  if (!navalFleets || navalFleets.length === 0 || !wars || wars.length === 0) {
    return blockaded;
  }

  for (const fleet of navalFleets) {
    if (!fleet || !fleet.coords) continue;
    const stats = computeFleetStats(fleet, 1);
    if (stats.totalShips <= 0) continue;
    for (const terr of Object.values(territories)) {
      if (!terr || terr.ownerId === fleet.ownerId) continue;
      if (!isTerritoryCoastal(terr) || !terr.centroid) continue;
      if (!isAtWar(wars, fleet.ownerId, terr.ownerId)) continue;
      const dist = Math.hypot(
        fleet.coords[0] - terr.centroid[0],
        fleet.coords[1] - terr.centroid[1]
      );
      if (dist <= stats.blockadeRadiusDeg) {
        blockaded.add(terr.id);
      }
    }
  }
  return blockaded;
}

export function resolveSeaConvoyRegionName(coords: [number, number]): string {
  const base = resolveSeaRegionName(coords);
  return base.replace(/\s+(?:Donanması|Filosu)$/i, ' Çıkarma Birliği');
}

/**
 * Computes coastal/maritime blockade casualty severity based on blockading fleet quality:
 * weak patrols still inflict heavy damage (~44-55%), while modernized heavy/ranged armadas
 * devastate up to 88% of crossing/landing forces.
 */
export function computeBlockadeLandingDevastation(
  initialTroops: number,
  blockadingFleet: NavalFleet,
  fleetNavalBonus = 1
): {
  lossRatio: number;
  lossPct: number;
  troopsLost: number;
  survivingTroops: number;
} {
  const safeInitial = Math.max(0, Math.floor(initialTroops));
  if (safeInitial <= 0) {
    return { lossRatio: 0, lossPct: 0, troopsLost: 0, survivingTroops: 0 };
  }

  const heavy = blockadingFleet.ships.heavy || 0;
  const ranged = blockadingFleet.ships.ranged || 0;
  const fast = blockadingFleet.ships.fast || 0;
  const firepowerScore =
    heavy * 1.8 +
    ranged * 1.25 +
    fast * 0.55 +
    (blockadingFleet.eraTier || 0) * 1.15 +
    Math.max(0, fleetNavalBonus - 1) * 6;
  const qualityFactor = Math.max(0, Math.min(1, firepowerScore / 11));
  const rawRatio = 0.44 + qualityFactor * 0.44;
  const clampedRatio = Number(Math.max(0.44, Math.min(0.88, rawRatio)).toFixed(3));

  const troopsLost = Math.min(
    safeInitial,
    Math.max(1, Math.round(safeInitial * clampedRatio))
  );
  const survivingTroops = Math.max(0, safeInitial - troopsLost);

  return {
    lossRatio: clampedRatio,
    lossPct: Math.round(clampedRatio * 100),
    troopsLost,
    survivingTroops,
  };
}

function applyShipLosses(
  ships: NavalShipComposition,
  shipsToSink: number
): NavalShipComposition {
  let rem = Math.max(0, Math.floor(shipsToSink));
  let fast = Math.max(0, Math.floor(ships.fast || 0));
  let ranged = Math.max(0, Math.floor(ships.ranged || 0));
  let heavy = Math.max(0, Math.floor(ships.heavy || 0));

  // Fast screen vessels take initial brunt, then ranged, then heavy capital ships
  const sinkFast = Math.min(fast, rem);
  fast -= sinkFast;
  rem -= sinkFast;

  const sinkRanged = Math.min(ranged, rem);
  ranged -= sinkRanged;
  rem -= sinkRanged;

  const sinkHeavy = Math.min(heavy, rem);
  heavy -= sinkHeavy;

  return { heavy, ranged, fast };
}

/**
 * Resolves a single day of prolonged naval fleet combat (NavalFleet vs NavalFleet ONLY).
 * Deliberately slower than land skirmishes: each day deals measured naval hull/morale damage so
 * fleet engagements span 5-14+ days until one side sinks or breaks morale and retreats.
 */
export function resolveNavalBattleDay(params: {
  battle: ActiveNavalBattle;
  attNavalBonus: number;
  defNavalBonus: number;
}): {
  updatedBattle: ActiveNavalBattle;
  attSunkToday: number;
  defSunkToday: number;
  finished: boolean;
  winnerSide: 'ATTACKER' | 'DEFENDER' | null;
} {
  const { battle, attNavalBonus, defNavalBonus } = params;

  const attStats = computeFleetStats(
    {
      eraTier: battle.attackerEraTier,
      ships: battle.attackerShips,
      morale: battle.attackerMorale,
      hpPct: 100,
    },
    attNavalBonus
  );
  const defStats = computeFleetStats(
    {
      eraTier: battle.defenderEraTier,
      ships: battle.defenderShips,
      morale: battle.defenderMorale,
      hpPct: 100,
    },
    defNavalBonus
  );

  if (attStats.totalShips <= 0 || defStats.totalShips <= 0) {
    return {
      updatedBattle: battle,
      attSunkToday: 0,
      defSunkToday: 0,
      finished: true,
      winnerSide: attStats.totalShips > 0 ? 'ATTACKER' : 'DEFENDER',
    };
  }

  // Scale naval battle duration clearly with total engaged ships (similar to land combat width pacing)
  const engagementShips = getTotalShipCount(battle.attackerShips) + getTotalShipCount(battle.defenderShips);
  const durationFactor = Math.max(0.75, Math.min(2.35, Math.sqrt(engagementShips / 12)));
  const dailyDamageScale = 0.28 / durationFactor;
  const attDailyDmg = Math.max(
    8,
    attStats.attackPower * dailyDamageScale * (100 / Math.max(60, defStats.defensePower * 0.45 + 75))
  );
  const defDailyDmg = Math.max(
    8,
    defStats.attackPower * dailyDamageScale * (100 / Math.max(60, attStats.defensePower * 0.45 + 75))
  );

  const avgDefHull = Math.max(60, defStats.totalHullHp / Math.max(1, defStats.totalShips));
  const avgAttHull = Math.max(60, attStats.totalHullHp / Math.max(1, attStats.totalShips));

  const nextDefCarry = (battle.defenderDamageCarry || 0) + attDailyDmg;
  const nextAttCarry = (battle.attackerDamageCarry || 0) + defDailyDmg;

  const defSunkToday = Math.min(
    defStats.totalShips,
    Math.floor(nextDefCarry / avgDefHull)
  );
  const attSunkToday = Math.min(
    attStats.totalShips,
    Math.floor(nextAttCarry / avgAttHull)
  );

  const nextDefShips = applyShipLosses(battle.defenderShips, defSunkToday);
  const nextAttShips = applyShipLosses(battle.attackerShips, attSunkToday);

  const moraleScale = Math.max(0.45, Math.min(1.15, 1 / durationFactor));
  const defMoraleDrop = Math.max(
    2.2,
    Math.min(11, (3.0 + (attDailyDmg / Math.max(1, defStats.totalHullHp)) * 24 + defSunkToday * 3.8) * moraleScale)
  );
  const attMoraleDrop = Math.max(
    2.2,
    Math.min(11, (3.0 + (defDailyDmg / Math.max(1, attStats.totalHullHp)) * 24 + attSunkToday * 3.8) * moraleScale)
  );

  const nextDefMorale = Math.max(0, Number((battle.defenderMorale - defMoraleDrop).toFixed(1)));
  const nextAttMorale = Math.max(0, Number((battle.attackerMorale - attMoraleDrop).toFixed(1)));

  let attSunkFinal = attSunkToday, defSunkFinal = defSunkToday;
  let finalAttShips = nextAttShips, finalDefShips = nextDefShips;
  const attCollapsed = getTotalShipCount(finalAttShips) <= 0 || nextAttMorale <= 8;
  const defCollapsed = getTotalShipCount(finalDefShips) <= 0 || nextDefMorale <= 8;
  // A lone battered ship routed by an overwhelming fleet or heavy hull damage sinks instead of escaping forever at 1 ship
  if (attCollapsed && !defCollapsed && getTotalShipCount(finalAttShips) === 1 && (nextAttCarry >= avgAttHull * 0.45 || defStats.combatPower >= attStats.combatPower * 2.2)) {
    finalAttShips = { heavy: 0, ranged: 0, fast: 0 }; attSunkFinal += 1;
  } else if (defCollapsed && !attCollapsed && getTotalShipCount(finalDefShips) === 1 && (nextDefCarry >= avgDefHull * 0.45 || attStats.combatPower >= defStats.combatPower * 2.2)) {
    finalDefShips = { heavy: 0, ranged: 0, fast: 0 }; defSunkFinal += 1;
  }
  const attRemaining = getTotalShipCount(finalAttShips), defRemaining = getTotalShipCount(finalDefShips);
  let finished = false;
  let winnerSide: 'ATTACKER' | 'DEFENDER' | null = null;
  if (attCollapsed && defCollapsed) { finished = true; winnerSide = attRemaining >= defRemaining ? 'ATTACKER' : 'DEFENDER'; }
  else if (defCollapsed) { finished = true; winnerSide = 'ATTACKER'; }
  else if (attCollapsed) { finished = true; winnerSide = 'DEFENDER'; }

  const updatedBattle: ActiveNavalBattle = {
    ...battle, attackerShips: finalAttShips, defenderShips: finalDefShips,
    attackerMorale: nextAttMorale, defenderMorale: nextDefMorale,
    attackerDamageCarry: Number(Math.max(0, nextAttCarry - attSunkFinal * avgAttHull).toFixed(1)),
    defenderDamageCarry: Number(Math.max(0, nextDefCarry - defSunkFinal * avgDefHull).toFixed(1)),
    round: battle.round + 1,
  };
  return { updatedBattle, attSunkToday: attSunkFinal, defSunkToday: defSunkFinal, finished, winnerSide };
}
