import type { GameModeId, Nation, Territory, WorldNewsEvent } from '../types/game';
import { getCivilizationLegacyTier } from './civilizationLegacyEngine';

function formatShortGameDate(tick: number, modeId: GameModeId): string {
  const startYear = modeId === 'EMPIRES_1440' ? 1440 : modeId === 'EMPIRES_1512' ? 1512 : modeId === 'EMPIRES_1683' ? 1683 : modeId === 'SICK_MAN_1876' ? 1876 : modeId === 'WW2_1934' ? 1934 : 2026;
  const d = new Date(Date.UTC(startYear, 0, 1));
  d.setUTCDate(d.getUTCDate() + Math.max(0, Math.floor(tick || 0)));
  const months = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  return `${d.getUTCDate()} ${months[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** 2-year cooldown between voluntary capital relocations (prevents combat teleport abuse) */
export const CAPITAL_RELOCATION_COOLDOWN_TICKS = 730;
/** 90-day transition window after relocation during which capital defense ramps 25% -> 100% */
export const CAPITAL_TRANSITION_TICKS = 90;
/** Minimum assimilation required to make a city the national capital */
export const CAPITAL_MIN_ASSIMILATION = 70;
/** Full sovereign capital combat defense bonus (+15%) */
export const CAPITAL_BASE_DEFENSE_BONUS = 0.15;
/** Full sovereign capital defender casualty reduction (-10%) */
export const CAPITAL_BASE_CASUALTY_REDUCTION = 0.1;
/** Full sovereign capital siege speed multiplier (0.80 = +20% siege resistance) */
export const CAPITAL_SIEGE_SPEED_MULT = 0.8;

export interface CapitalDefenseBonusProfile {
  isActiveCapital: boolean;
  /** 0..1 transition completion (1 = fully established, 0.25..1 during first 90 days) */
  transitionProgress: number;
  transitionDaysRemaining: number;
  defenseBonusDelta: number;
  defenderCasualtyReduction: number;
  siegeSpeedMultiplier: number;
  statusLabel: string;
}

export interface CapitalRelocationEvaluation {
  canRelocate: boolean;
  reason?: string;
  goldCost: number;
  legacyCost: number;
  cooldownDaysRemaining: number;
  willTransferPalaceLevel: number;
}

export interface RelocateCapitalResult {
  nations?: Record<string, Nation>;
  territories?: Record<string, Territory>;
  newsEvents?: WorldNewsEvent[];
  toast: string;
  soundCue?: 'treaty' | 'error';
}

/**
 * Computes active sovereign Capital Defense Doctrine bonuses for a defending nation
 * in its capital province, accounting for the 90-day post-relocation transition ramp.
 */
export function computeCapitalDefenseBonuses(
  nation: Pick<Nation, 'id' | 'capitalTerritoryId' | 'capitalRelocatedTick'> | null | undefined,
  territory: Pick<Territory, 'id' | 'ownerId' | 'isCapital' | 'isOccupied' | 'rebelHeld'> | null | undefined,
  currentTick = 0
): CapitalDefenseBonusProfile {
  const isActiveCapital = Boolean(
    nation &&
      territory &&
      territory.ownerId === nation.id &&
      !territory.isOccupied &&
      !territory.rebelHeld &&
      (territory.isCapital || territory.id === nation.capitalTerritoryId)
  );

  if (!isActiveCapital) {
    return {
      isActiveCapital: false,
      transitionProgress: 0,
      transitionDaysRemaining: 0,
      defenseBonusDelta: 0,
      defenderCasualtyReduction: 0,
      siegeSpeedMultiplier: 1,
      statusLabel: 'Başkent Değil',
    };
  }

  let transitionProgress = 1;
  let transitionDaysRemaining = 0;
  if (
    typeof nation?.capitalRelocatedTick === 'number' &&
    Number.isFinite(nation.capitalRelocatedTick) &&
    currentTick >= nation.capitalRelocatedTick
  ) {
    const elapsed = currentTick - nation.capitalRelocatedTick;
    if (elapsed < CAPITAL_TRANSITION_TICKS) {
      transitionDaysRemaining = Math.max(1, Math.ceil(CAPITAL_TRANSITION_TICKS - elapsed));
      transitionProgress = Number(
        (0.25 + 0.75 * (elapsed / CAPITAL_TRANSITION_TICKS)).toFixed(3)
      );
    }
  }

  const defenseBonusDelta = Number(
    (CAPITAL_BASE_DEFENSE_BONUS * transitionProgress).toFixed(3)
  );
  const defenderCasualtyReduction = Number(
    (CAPITAL_BASE_CASUALTY_REDUCTION * transitionProgress).toFixed(3)
  );
  const siegeSpeedMultiplier = Number(
    (1 - (1 - CAPITAL_SIEGE_SPEED_MULT) * transitionProgress).toFixed(3)
  );

  return {
    isActiveCapital: true,
    transitionProgress,
    transitionDaysRemaining,
    defenseBonusDelta,
    defenderCasualtyReduction,
    siegeSpeedMultiplier,
    statusLabel:
      transitionDaysRemaining > 0
        ? `Taşınma Geçişi (${transitionDaysRemaining} gün)`
        : 'Tam Başkent Savunması',
  };
}

/**
 * Evaluates whether `nation` may voluntarily relocate its capital to `targetTerritory`,
 * returning exact Gold + Legacy costs, cooldown state, and palace transfer preview.
 */
export function evaluateCapitalRelocation(params: {
  nation: Nation | undefined;
  targetTerritory: Territory | undefined;
  territories: Record<string, Territory>;
  currentTick: number;
}): CapitalRelocationEvaluation {
  const { nation, targetTerritory, territories, currentTick } = params;
  if (!nation || !targetTerritory) {
    return {
      canRelocate: false,
      reason: 'Geçerli bir devlet veya eyalet seçilmedi.',
      goldCost: 0,
      legacyCost: 0,
      cooldownDaysRemaining: 0,
      willTransferPalaceLevel: 0,
    };
  }

  const ownedProvs = Object.values(territories).filter(
    (t) => t && t.ownerId === nation.id
  );
  const infraDiscount = Math.min(
    0.25,
    getCivilizationLegacyTier(nation, 'EFFICIENT_INFRASTRUCTURE') * 0.05
  );
  const goldCost = Math.round(
    Math.min(2400, 450 + ownedProvs.length * 18) * (1 - infraDiscount)
  );
  const legacyCost = 20;

  const oldCapital =
    territories[nation.capitalTerritoryId] ||
    ownedProvs.find((t) => t.isCapital);
  const willTransferPalaceLevel = oldCapital?.buildings?.capitalPalace || 0;

  let cooldownDaysRemaining = 0;
  if (
    typeof nation.capitalRelocatedTick === 'number' &&
    Number.isFinite(nation.capitalRelocatedTick) &&
    currentTick >= nation.capitalRelocatedTick
  ) {
    const elapsed = currentTick - nation.capitalRelocatedTick;
    if (elapsed < CAPITAL_RELOCATION_COOLDOWN_TICKS) {
      cooldownDaysRemaining = Math.ceil(CAPITAL_RELOCATION_COOLDOWN_TICKS - elapsed);
    }
  }

  if (targetTerritory.ownerId !== nation.id) {
    return {
      canRelocate: false,
      reason: 'Başkent yalnızca kendi toprağınıza taşınabilir.',
      goldCost,
      legacyCost,
      cooldownDaysRemaining,
      willTransferPalaceLevel,
    };
  }
  if (targetTerritory.isCapital || targetTerritory.id === nation.capitalTerritoryId) {
    return {
      canRelocate: false,
      reason: 'Bu şehir zaten mevcut başkentiniz.',
      goldCost,
      legacyCost,
      cooldownDaysRemaining,
      willTransferPalaceLevel,
    };
  }
  if (targetTerritory.isOccupied || targetTerritory.rebelHeld || targetTerritory.siege) {
    return {
      canRelocate: false,
      reason: 'İşgal, isyan veya kuşatma altındaki şehre başkent taşınamaz.',
      goldCost,
      legacyCost,
      cooldownDaysRemaining,
      willTransferPalaceLevel,
    };
  }
  if ((targetTerritory.assimilation ?? 100) < CAPITAL_MIN_ASSIMILATION) {
    return {
      canRelocate: false,
      reason: `Başkent taşıma için en az %${CAPITAL_MIN_ASSIMILATION} asimilasyon gerekir (mevcut: %${Math.round(targetTerritory.assimilation ?? 0)}).`,
      goldCost,
      legacyCost,
      cooldownDaysRemaining,
      willTransferPalaceLevel,
    };
  }
  if (cooldownDaysRemaining > 0) {
    return {
      canRelocate: false,
      reason: `Başkent yeni taşındı. Tekrar taşımak için ${cooldownDaysRemaining} gün beklemelisiniz.`,
      goldCost,
      legacyCost,
      cooldownDaysRemaining,
      willTransferPalaceLevel,
    };
  }
  if ((nation.treasury ?? 0) < goldCost) {
    return {
      canRelocate: false,
      reason: `Yetersiz hazine (${goldCost} Altın gerekli).`,
      goldCost,
      legacyCost,
      cooldownDaysRemaining,
      willTransferPalaceLevel,
    };
  }
  if ((nation.legacyPoints ?? 0) < legacyCost) {
    return {
      canRelocate: false,
      reason: `Yetersiz Medeniyet Mirası (${legacyCost} Miras gerekli).`,
      goldCost,
      legacyCost,
      cooldownDaysRemaining,
      willTransferPalaceLevel,
    };
  }

  return {
    canRelocate: true,
    goldCost,
    legacyCost,
    cooldownDaysRemaining: 0,
    willTransferPalaceLevel,
  };
}

/**
 * Pure domain action: relocates a nation's sovereign capital to `targetTerritoryId`,
 * transferring `isCapital`, `capitalTerritoryId`, and any `capitalPalace` levels cleanly.
 */
export function relocateCapitalDomain(params: {
  nationId: string;
  targetTerritoryId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  newsEvents: WorldNewsEvent[];
  currentTick: number;
  gameMode: GameModeId;
}): RelocateCapitalResult {
  const {
    nationId,
    targetTerritoryId,
    nations,
    territories,
    newsEvents,
    currentTick,
    gameMode,
  } = params;
  const nation = nations[nationId];
  const target = territories[targetTerritoryId];

  const evalRes = evaluateCapitalRelocation({
    nation,
    targetTerritory: target,
    territories,
    currentTick,
  });
  if (!evalRes.canRelocate || !nation || !target) {
    return {
      toast: evalRes.reason || 'Başkent taşınamadı.',
      soundCue: 'error',
    };
  }

  const nextTerritories: Record<string, Territory> = { ...territories };
  let transferredPalace = 0;

  for (const t of Object.values(territories)) {
    if (!t || t.ownerId !== nationId) continue;
    if (t.isCapital || t.id === nation.capitalTerritoryId) {
      transferredPalace = Math.max(transferredPalace, t.buildings?.capitalPalace || 0);
      nextTerritories[t.id] = {
        ...t,
        isCapital: false,
        buildings: {
          ...t.buildings,
          capitalPalace: 0,
        },
      };
    }
  }

  const targetPalace = Math.max(
    target.buildings?.capitalPalace || 0,
    transferredPalace
  );
  nextTerritories[targetTerritoryId] = {
    ...target,
    isCapital: true,
    unrest: Math.max(0, (target.unrest || 0) - 8),
    buildings: {
      ...target.buildings,
      ...(targetPalace > 0 ? { capitalPalace: targetPalace } : {}),
    },
  };

  const nextNation: Nation = {
    ...nation,
    capitalTerritoryId: targetTerritoryId,
    capitalRelocatedTick: currentTick,
    treasury: Math.max(0, Number((nation.treasury - evalRes.goldCost).toFixed(1))),
    legacyPoints: Math.max(
      0,
      Number(((nation.legacyPoints ?? 0) - evalRes.legacyCost).toFixed(2))
    ),
  };

  const newsEntry: WorldNewsEvent = {
    id: `cap_reloc_${nationId}_${targetTerritoryId}_${currentTick}`,
    tick: currentTick,
    dateStr: formatShortGameDate(currentTick, gameMode),
    title: `${nation.name} Başkentini ${target.name} Şehrine Taşıdı`,
    description: `${nation.name} devlet merkezi ${target.name} şehrine taşındı.${
      transferredPalace > 0 ? ` Başkent Sarayı (Sv.${transferredPalace}) yeni merkeze aktarıldı.` : ''
    } Tam başkent savunma bonusu ${CAPITAL_TRANSITION_TICKS} gün içinde devreye girecek.`,
    type: 'REFORM',
  };

  return {
    nations: {
      ...nations,
      [nationId]: nextNation,
    },
    territories: nextTerritories,
    newsEvents: [newsEntry, ...newsEvents].slice(0, 80),
    soundCue: 'treaty',
    toast: `Başkent ${target.name} şehrine taşındı (-${evalRes.goldCost} Altın · -${evalRes.legacyCost} Miras).`,
  };
}

/**
 * Ensures any living nation whose capital was lost or invalidated automatically
 * establishes a new capital in its strongest secure homeland city (AI & fallback safety).
 */
export function ensureNationValidCapital(
  nation: Nation,
  territories: Record<string, Territory>
): { nation: Nation; territoriesChanged: Record<string, Territory> | null } {
  if (!nation || nation.isEliminated) {
    return { nation, territoriesChanged: null };
  }
  const currentCap = territories[nation.capitalTerritoryId];
  if (currentCap && currentCap.ownerId === nation.id) {
    if (!currentCap.isCapital) {
      return {
        nation,
        territoriesChanged: {
          [currentCap.id]: { ...currentCap, isCapital: true },
        },
      };
    }
    return { nation, territoriesChanged: null };
  }

  // Keep the nation's de-jure capital intact while it is only under wartime occupation;
  // it should only relocate if permanently annexed in a peace treaty.
  if (
    currentCap &&
    currentCap.isOccupied &&
    (currentCap.occupiedFromId ?? currentCap.coreOwnerId) === nation.id
  ) {
    return { nation, territoriesChanged: null };
  }

  const owned = Object.values(territories).filter(
    (t) => t && t.ownerId === nation.id
  );
  if (owned.length === 0) {
    return { nation, territoriesChanged: null };
  }

  const best = [...owned].sort((a, b) => {
    const aSafe = !a.isOccupied && !a.rebelHeld ? 1 : 0;
    const bSafe = !b.isOccupied && !b.rebelHeld ? 1 : 0;
    if (aSafe !== bSafe) return bSafe - aSafe;
    const aScore = (a.baseGdp || 0) * 3 + (a.population || 0) * 0.002 + (a.buildings?.fortress || 0) * 40;
    const bScore = (b.baseGdp || 0) * 3 + (b.population || 0) * 0.002 + (b.buildings?.fortress || 0) * 40;
    return bScore - aScore;
  })[0];

  const changed: Record<string, Territory> = {};
  for (const t of owned) {
    if (t.isCapital && t.id !== best.id) {
      changed[t.id] = { ...t, isCapital: false };
    }
  }
  changed[best.id] = { ...best, isCapital: true };

  return {
    nation: {
      ...nation,
      capitalTerritoryId: best.id,
    },
    territoriesChanged: changed,
  };
}
