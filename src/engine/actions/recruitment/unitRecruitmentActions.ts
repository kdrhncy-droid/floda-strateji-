import {
  GameModeId,
  Nation,
  QueuedArmyRecruitment,
  Territory,
  UnitType,
} from '../../../types/game';
import { getNationModernizedTier } from '../../../data/world2026Data';
import { computeCivilizationLegacyModifiers } from '../../civilizationLegacyEngine';
import { computeExtendedTechAdvantageBonuses } from '../../techAdvantageExtended';
import {
  ALL_LAND_UNIT_TYPES,
  LAND_UNIT_BY_ID,
  getLandUnitStats,
  isLandUnitUnlocked,
} from '../../../data/landUnitCatalog';
import { getTechTreeForMode } from '../../../data/tech/armyTiersAndReforms';
import { createSingleUnitComposition } from '../../core/unitHelpers';
import { EmpireActionPatch } from '../empireActionTypes';
import {
  BatchCustomUnitCounts,
  buildModernizedBatchUnitPackage,
  getModernizedUnitLabel,
  planCustomEmpireMobilization,
  resolveValidSpawnTerritory,
  selectBatchTargetCities,
} from '../batchMobilizationHelpers';
import {
  EquipmentCost,
  computeBaselineEquipmentStockpile,
  computeRecruitEquipmentCost,
} from '../../industrialEquipmentEngine';

export type { BatchCustomUnitCounts };

function deductRecruitEquipment(
  nation: Nation,
  cost: EquipmentCost,
  territories: Record<string, Territory>
): {
  equipmentLight: number;
  equipmentHeavy: number;
  shortfallNote: string;
} {
  let curLight = nation.equipmentLight;
  let curHeavy = nation.equipmentHeavy;
  if (curLight === undefined || curHeavy === undefined) {
    let ownedTroops = 0;
    let ownedHeavy = 0;
    let factoryScore = 0;
    for (const tid in territories) {
      const terr = territories[tid];
      if (!terr || terr.ownerId !== nation.id) continue;
      ownedTroops += terr.garrison || 0;
      ownedHeavy += (terr.units?.armor || 0) + (terr.units?.airDrone || 0);
      factoryScore += (terr.buildings?.factory || 0) + (terr.buildings?.industrialComplex || 0) * 2;
    }
    const baseline = computeBaselineEquipmentStockpile(ownedTroops, ownedHeavy, Math.max(4, factoryScore + 4));
    if (curLight === undefined) curLight = baseline.light;
    if (curHeavy === undefined) curHeavy = baseline.heavy;
  }

  const lightShort = cost.light > curLight;
  const heavyShort = cost.heavy > curHeavy;
  const nextLight = Math.max(0, Math.round(curLight - cost.light));
  const nextHeavy = Math.max(0, Math.round(curHeavy - cost.heavy));
  const shortfallNote =
    lightShort || heavyShort
      ? ' · Teçhizat açığı var (Askerî Sanayi artırın)'
      : '';
  return {
    equipmentLight: nextLight,
    equipmentHeavy: nextHeavy,
    shortfallNote,
  };
}

export const RECRUIT_GOLD_PER_1K: Record<UnitType, number> =
  ALL_LAND_UNIT_TYPES.reduce(
    (acc, id) => {
      acc[id] = LAND_UNIT_BY_ID[id].baseGoldPer1k;
      return acc;
    },
    {} as Record<UnitType, number>
  );

export const MIXED_2K_BASE_GOLD = 170;

export function calculateRecruitGoldCost(
  unitType: UnitType | 'MIXED',
  amount: number,
  nation?: Pick<Nation, 'enactedReforms' | 'unlockedTechs' | 'warExhaustion' | 'civilizationLegacies' | 'techAdvantages' | 'modernizedArmyTier'> | null,
  overrideBaseCost?: number
): number {
  const standardBase =
    unitType === 'MIXED'
      ? Math.round((amount / 2000) * MIXED_2K_BASE_GOLD)
      : Math.round((amount / 1000) * RECRUIT_GOLD_PER_1K[unitType]);
  const effectiveBase =
    typeof overrideBaseCost === 'number' && overrideBaseCost > standardBase
      ? overrideBaseCost
      : standardBase;

  // Modernized armies have better equipment and cost more, for humans and AI alike.
  const qualityMultiplier = 1 + getNationModernizedTier(nation) * 0.15;
  let mult = nation?.enactedReforms?.includes('ref_national_defense_industry')
    ? 0.8
    : 1.0;
  if (nation?.unlockedTechs?.includes('mil_4b')) {
    mult *= 0.9;
  }
  if (nation?.civilizationLegacies) {
    mult *= computeCivilizationLegacyModifiers(nation).recruitCostMult;
  }
  if (nation?.techAdvantages) {
    mult *= computeExtendedTechAdvantageBonuses(nation).recruitCostMult;
  }
  // War exhaustion inflates recruitment cost up to +80% at 100% exhaustion
  const warEx = Math.max(0, Math.min(100, nation?.warExhaustion || 0));
  mult *= 1 + warEx * 0.008;

  return Math.max(10, Math.round(effectiveBase * mult * qualityMultiplier));
}

/**
 * Computes training duration (in game days) scaled by troop count.
 * Asker Ocağı (armyHearth) cuts training duration by 15% per level (max -60%),
 * and Kışla (barracks) cuts it by 5% per level (max -25%).
 */
export function calculateRecruitmentDurationDays(
  amount: number,
  unitType: UnitType | 'MIXED',
  territory?: Pick<Territory, 'buildings'> | null,
  nation?: Pick<Nation, 'unlockedTechs'> | null
): number {
  const safeAmount = Math.max(100, amount);
  const unitMult =
    unitType === 'MIXED'
      ? 2.6
      : LAND_UNIT_BY_ID[unitType]?.trainingMult ?? 2.2;
  const baseDays = Math.max(2, Math.ceil((safeAmount / 1000) * unitMult));

  const hearthLvl = territory?.buildings?.armyHearth || 0;
  const barracksLvl = territory?.buildings?.barracks || 0;
  const acadLvl = territory?.buildings?.militaryAcademy || 0;
  const hearthFactor = 1 - Math.min(0.6, hearthLvl * 0.15);
  const barracksFactor = 1 - Math.min(0.25, barracksLvl * 0.05);
  const acadFactor = 1 - Math.min(0.24, acadLvl * 0.08);
  const techFactor = nation?.unlockedTechs?.includes('mil_7') ? 0.88 : 1.0;

  return Math.max(1, Math.round(baseDays * hearthFactor * barracksFactor * acadFactor * techFactor));
}

export function getTreatyArmyCapViolation(
  nation: Nation,
  territories: Record<string, Territory>,
  requestedTroops: number,
  tick: number
): string | null {
  if (
    !nation.treatyArmyCapUntilTick ||
    tick >= nation.treatyArmyCapUntilTick ||
    !nation.treatyMaxTroops ||
    nation.treatyMaxTroops <= 0
  ) {
    return null;
  }
  let currentTotal = 0;
  for (const t of Object.values(territories)) {
    if (!t || t.ownerId !== nation.id) continue;
    currentTotal += t.garrison || 0;
    for (const q of t.recruitmentQueue || []) {
      currentTotal += q.troops || 0;
    }
  }
  if (currentTotal + requestedTroops > nation.treatyMaxTroops) {
    return `Barış antlaşması ordu sınırlandırması yürürlükte! (Mevcut: ${currentTotal.toLocaleString('tr-TR')} / Sınır: ${nation.treatyMaxTroops.toLocaleString('tr-TR')} asker)`;
  }
  return null;
}

export function recruitUnitDomain(params: {
  territoryId: string;
  unitType: UnitType;
  amount: number;
  baseGoldCost: number;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  playerNationId: string;
  gameMode?: GameModeId;
  tick?: number;
  bypassEquipment?: boolean;
}): EmpireActionPatch {
  const {
    territoryId,
    unitType,
    amount: rawAmount,
    territories,
    nations,
    playerNationId,
    gameMode = 'EMPIRES_1440',
    tick = 0,
    bypassEquipment = false,
  } = params;
  const amount = Number.isFinite(rawAmount) ? Math.floor(rawAmount) : 0;
  const t = territories[territoryId];
  const p = nations[playerNationId];
  if (!t || !p || t.ownerId !== playerNationId || amount <= 0 || !LAND_UNIT_BY_ID[unitType]) return {};
  if (t.isOccupied) {
    return {
      toastMessage: `${t.name} geçici savaş işgalinde! Barış antlaşması imzalanmadan bu şehirde asker basılamaz.`,
    };
  }
  const capError = getTreatyArmyCapViolation(p, territories, amount, tick);
  if (capError) {
    return { toastMessage: capError };
  }

  const unitDef = LAND_UNIT_BY_ID[unitType];
  if (unitDef?.requiredTechId && !isLandUnitUnlocked(unitType, p)) {
    const reqTech = getTechTreeForMode(gameMode).find(
      (tc) => tc.id === unitDef.requiredTechId
    );
    const unitStats = getLandUnitStats(unitType, getNationModernizedTier(p), gameMode);
    return {
      toastMessage: `${unitStats.name} birimini basmak için önce "${reqTech?.shortTitle || reqTech?.name || unitDef.requiredTechId}" teknolojisini araştırmalısınız!`,
    };
  }

  // The caller's quote may already include modifiers; recalculate from current state.
  const goldCost = calculateRecruitGoldCost(unitType, amount, p);

  if (p.treasury < goldCost) {
    return { toastMessage: `Yetersiz hazine! (${goldCost.toLocaleString('tr-TR')} Altın gerekli)` };
  }
  if (p.manpower < amount) {
    return {
      toastMessage: `Yetersiz insan gücü! (${amount.toLocaleString('tr-TR')} gerekli)`,
    };
  }

  const unitLabel = getModernizedUnitLabel(unitType, p, gameMode);
  const totalDays = calculateRecruitmentDurationDays(amount, unitType, t, p);
  const queuedItem: QueuedArmyRecruitment = {
    id: `recq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    unitMode: unitType,
    troops: amount,
    units: createSingleUnitComposition(unitType, amount),
    label: unitLabel,
    startedTick: tick,
    progressDays: 0,
    totalDays,
  };

  const equipResult = bypassEquipment
    ? {
        equipmentLight: p.equipmentLight,
        equipmentHeavy: p.equipmentHeavy,
        shortfallNote: '',
      }
    : deductRecruitEquipment(
        p,
        computeRecruitEquipmentCost(unitType, amount),
        territories
      );

  return {
    nations: {
      ...nations,
      [playerNationId]: {
        ...p,
        treasury: p.treasury - goldCost,
        manpower: p.manpower - amount,
        equipmentLight: equipResult.equipmentLight,
        equipmentHeavy: equipResult.equipmentHeavy,
      },
    },
    territories: {
      ...territories,
      [territoryId]: {
        ...t,
        recruitmentQueue: [...(t.recruitmentQueue || []), queuedItem],
      },
    },
    recruitFeedback: {
      id: `rec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      troopsAdded: amount,
      goldSpent: goldCost,
      label: `${t.name}: +${amount.toLocaleString('tr-TR')} (${totalDays}g eğitim)`,
      timestamp: Date.now(),
    },
    soundCue: 'recruit',
    toastMessage: `${t.name}: +${amount.toLocaleString('tr-TR')} ${unitLabel} eğitime alındı (${totalDays} gün, -${goldCost.toLocaleString('tr-TR')} Altın)${equipResult.shortfallNote}.`,
  };
}

export type BatchRecruitScope = 'BORDER' | 'ALL' | 'BARRACKS' | 'SINGLE_MAX';
export type BatchRecruitUnitMode = UnitType | 'MIXED';

export function batchRecruitUnitsDomain(params: {
  scope: BatchRecruitScope;
  unitMode?: BatchRecruitUnitMode;
  territoryId?: string;
  roundsPerCity?: number;
  spawnTerritoryId?: string;
  customUnitCounts?: BatchCustomUnitCounts;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  playerNationId: string;
  gameMode?: GameModeId;
  tick?: number;
}): EmpireActionPatch {
  const {
    scope,
    unitMode = 'infantry',
    territoryId,
    roundsPerCity = 1,
    spawnTerritoryId,
    customUnitCounts,
    territories,
    nations,
    playerNationId,
    gameMode = 'EMPIRES_1440',
    tick = 0,
  } = params;
  const p = nations[playerNationId];
  if (!p) return {};
  const batchCapError = getTreatyArmyCapViolation(p, territories, 1000, tick);
  if (batchCapError) {
    return { toastMessage: batchCapError };
  }

  const ownedCities = Object.values(territories).filter(
    (t) => t && t.ownerId === playerNationId && !t.isOccupied && !t.rebelHeld
  );
  const spawnTerritory = resolveValidSpawnTerritory(
    spawnTerritoryId,
    territories,
    playerNationId
  );

  // Custom multi-unit empire-wide recruitment (distribute across all eligible provinces, rally to spawnTerritory)
  if (customUnitCounts && Object.keys(customUnitCounts).length > 0) {
    const targetCities = selectBatchTargetCities({
      scope,
      ownedCities,
      territories,
      playerNationId,
      territoryId,
      capitalTerritoryId: p.capitalTerritoryId,
    });
    if (targetCities.length === 0) {
      return { toastMessage: 'Asker toplanacak uygun şehir bulunamadı.' };
    }

    const plan = planCustomEmpireMobilization({
      customUnitCounts,
      targetCities,
      territories,
      playerNation: p,
      gameMode,
      spawnTerritory,
      tick,
      calculateGoldCost: calculateRecruitGoldCost,
      calculateDurationDays: calculateRecruitmentDurationDays,
    });
    if (plan.errorToast) {
      return { toastMessage: plan.errorToast };
    }
    const planCapErr = getTreatyArmyCapViolation(p, territories, plan.totalTroops, tick);
    if (planCapErr) {
      return { toastMessage: planCapErr };
    }

    const customEquipCost: EquipmentCost = { light: 0, heavy: 0 };
    for (const [uType, uCount] of Object.entries(customUnitCounts)) {
      if (typeof uCount === 'number' && uCount > 0) {
        const sub = computeRecruitEquipmentCost(uType as UnitType, uCount);
        customEquipCost.light += sub.light;
        customEquipCost.heavy += sub.heavy;
      }
    }
    const customEquipResult = deductRecruitEquipment(p, customEquipCost, territories);
    const spawnSuffix = spawnTerritory ? ` → ${spawnTerritory.name} eyaletinde toplanacak` : '';
    return {
      nations: {
        ...nations,
        [playerNationId]: {
          ...p,
          treasury: plan.remainingGold,
          manpower: plan.remainingManpower,
          equipmentLight: customEquipResult.equipmentLight,
          equipmentHeavy: customEquipResult.equipmentHeavy,
        },
      },
      territories: plan.nextTerritories,
      recruitFeedback: {
        id: `rec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        troopsAdded: plan.totalTroops,
        goldSpent: plan.totalGold,
        label: spawnTerritory
          ? `${plan.citiesUsed} Eyalet → ${spawnTerritory.name}: +${plan.totalTroops.toLocaleString('tr-TR')} (${plan.maxDays}g)`
          : `${plan.citiesUsed} Şehir: +${plan.totalTroops.toLocaleString('tr-TR')} (${plan.maxDays}g)`,
        timestamp: Date.now(),
      },
      soundCue: 'recruit',
      toastMessage: `Özel Seferberlik: ${plan.citiesUsed} eyalette +${plan.totalTroops.toLocaleString('tr-TR')} [${plan.summaryLabel}] eğitime alındı${spawnSuffix} (en fazla ${plan.maxDays} gün, -${plan.totalGold.toLocaleString('tr-TR')} Altın)${customEquipResult.shortfallNote}.`,
    };
  }

  if (unitMode !== 'MIXED' && !isLandUnitUnlocked(unitMode, p)) {
    const unitDef = LAND_UNIT_BY_ID[unitMode];
    const reqTech = unitDef?.requiredTechId
      ? getTechTreeForMode(gameMode).find((tc) => tc.id === unitDef.requiredTechId)
      : null;
    const stats = getLandUnitStats(unitMode, getNationModernizedTier(p), gameMode);
    return {
      toastMessage: `${stats.name} basımı için önce "${reqTech?.shortTitle || reqTech?.name || unitDef?.requiredTechId}" teknolojisini araştırmalısınız!`,
    };
  }

  const pkg = buildModernizedBatchUnitPackage(unitMode, p, gameMode);
  const troopStep = pkg.troops;
  const goldCostPerStep = calculateRecruitGoldCost(unitMode, troopStep, p);

  if (p.treasury < goldCostPerStep) {
    return {
      toastMessage: `Toplu ${pkg.label} basımı için en az ${goldCostPerStep.toLocaleString('tr-TR')} Altın gerekli.`,
    };
  }
  if (p.manpower < troopStep) {
    return {
      toastMessage: `Toplu ${pkg.label} basımı için en az ${troopStep.toLocaleString('tr-TR')} İnsan Gücü gerekli.`,
    };
  }

  // SINGLE_MAX: Enqueue maximum affordable regiments into a single target province
  if (scope === 'SINGLE_MAX') {
    const targetId = territoryId || p.capitalTerritoryId;
    const t = territories[targetId];
    if (!t || t.ownerId !== playerNationId) {
      return { toastMessage: 'Toplu asker basımı için kendi eyaletinizi seçin.' };
    }
    if (t.isOccupied) {
      return {
        toastMessage: `${t.name} geçici savaş işgalinde! Barış imzalanmadan bu şehirde asker basılamaz.`,
      };
    }
    const maxByGold = Math.floor(p.treasury / goldCostPerStep);
    const maxByManpower = Math.floor(p.manpower / troopStep);
    const steps = Math.max(0, Math.min(15, maxByGold, maxByManpower));
    if (steps <= 0) {
      return {
        toastMessage: `Yetersiz kaynak! (${goldCostPerStep.toLocaleString('tr-TR')} Altın ve ${troopStep.toLocaleString('tr-TR')} İG gerekli)`,
      };
    }

    const totalGold = steps * goldCostPerStep;
    const totalTroops = steps * troopStep;
    const totalDays = calculateRecruitmentDurationDays(totalTroops, unitMode, t, p);
    const queuedItem: QueuedArmyRecruitment = {
      id: `recq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      unitMode,
      troops: totalTroops,
      units: pkg.buildUnits(steps),
      label: pkg.label,
      startedTick: tick,
      progressDays: 0,
      totalDays,
      ...(spawnTerritory && spawnTerritory.id !== t.id
        ? { spawnTerritoryId: spawnTerritory.id }
        : {}),
    };

    const singleMaxEquip = deductRecruitEquipment(
      p,
      computeRecruitEquipmentCost(unitMode, totalTroops),
      territories
    );

    return {
      nations: {
        ...nations,
        [playerNationId]: {
          ...p,
          treasury: p.treasury - totalGold,
          manpower: p.manpower - totalTroops,
          equipmentLight: singleMaxEquip.equipmentLight,
          equipmentHeavy: singleMaxEquip.equipmentHeavy,
        },
      },
      territories: {
        ...territories,
        [t.id]: {
          ...t,
          recruitmentQueue: [...(t.recruitmentQueue || []), queuedItem],
        },
      },
      recruitFeedback: {
        id: `rec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        troopsAdded: totalTroops,
        goldSpent: totalGold,
        label: `${t.name}: +${totalTroops.toLocaleString('tr-TR')} (${totalDays}g)`,
        timestamp: Date.now(),
      },
      soundCue: 'recruit',
      toastMessage: `${t.name}: +${totalTroops.toLocaleString('tr-TR')} ${pkg.label} eğitime alındı${spawnTerritory && spawnTerritory.id !== t.id ? ` → ${spawnTerritory.name}` : ''} (${totalDays} gün, -${totalGold.toLocaleString('tr-TR')} Altın).`,
    };
  }

  const targetCities = selectBatchTargetCities({
    scope,
    ownedCities,
    territories,
    playerNationId,
    territoryId,
    capitalTerritoryId: p.capitalTerritoryId,
  });

  if (targetCities.length === 0) {
    return { toastMessage: 'Asker toplanacak uygun şehir bulunamadı.' };
  }

  let remainingGold = p.treasury;
  let remainingManpower = p.manpower;
  let totalSteps = 0;
  const stepsPerCity = new Map<string, number>();
  const passes = Math.max(1, Math.min(5, roundsPerCity));

  for (let pass = 0; pass < passes; pass++) {
    let anyAddedInPass = false;
    for (const baseCity of targetCities) {
      if (remainingGold < goldCostPerStep || remainingManpower < troopStep) {
        break;
      }
      remainingGold -= goldCostPerStep;
      remainingManpower -= troopStep;
      totalSteps++;
      anyAddedInPass = true;
      stepsPerCity.set(baseCity.id, (stepsPerCity.get(baseCity.id) || 0) + 1);
    }
    if (!anyAddedInPass) break;
  }

  const nextTerritories = { ...territories };
  let maxDays = 0;
  stepsPerCity.forEach((citySteps, cityId) => {
    const t = nextTerritories[cityId];
    if (!t) return;
    const cityTroops = citySteps * troopStep;
    const cityDays = calculateRecruitmentDurationDays(cityTroops, unitMode, t, p);
    if (cityDays > maxDays) maxDays = cityDays;
    const queuedItem: QueuedArmyRecruitment = {
      id: `recq_${Date.now()}_${cityId}_${Math.random().toString(36).slice(2, 5)}`,
      unitMode,
      troops: cityTroops,
      units: pkg.buildUnits(citySteps),
      label: pkg.label,
      startedTick: tick,
      progressDays: 0,
      totalDays: cityDays,
      ...(spawnTerritory && spawnTerritory.id !== cityId
        ? { spawnTerritoryId: spawnTerritory.id }
        : {}),
    };
    nextTerritories[cityId] = {
      ...t,
      recruitmentQueue: [...(t.recruitmentQueue || []), queuedItem],
    };
  });

  const totalTroops = totalSteps * troopStep;
  const totalGold = totalSteps * goldCostPerStep;
  const scopeLabel =
    scope === 'BORDER'
      ? 'Sınır Seferberliği'
      : scope === 'BARRACKS'
      ? 'Asker Ocağı & Kışla Seferberliği'
      : 'Ulusal Toplu Seferberlik';
  const spawnSuffix = spawnTerritory ? ` → ${spawnTerritory.name} eyaletinde toplanacak` : '';

  const batchEquip = deductRecruitEquipment(
    p,
    computeRecruitEquipmentCost(unitMode, totalTroops),
    territories
  );

  return {
    nations: {
      ...nations,
      [playerNationId]: {
        ...p,
        treasury: remainingGold,
        manpower: remainingManpower,
        equipmentLight: batchEquip.equipmentLight,
        equipmentHeavy: batchEquip.equipmentHeavy,
      },
    },
    territories: nextTerritories,
    ...(totalTroops > 0
      ? {
          recruitFeedback: {
            id: `rec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            troopsAdded: totalTroops,
            goldSpent: totalGold,
            label: spawnTerritory
              ? `${stepsPerCity.size} Şehir → ${spawnTerritory.name}: +${totalTroops.toLocaleString('tr-TR')} (${maxDays}g)`
              : `${stepsPerCity.size} Şehir: +${totalTroops.toLocaleString('tr-TR')} (${maxDays}g)`,
            timestamp: Date.now(),
          },
        }
      : {}),
    soundCue: 'recruit',
    toastMessage: `${scopeLabel}: ${stepsPerCity.size} şehirde +${totalTroops.toLocaleString('tr-TR')} ${pkg.label} eğitime alındı${spawnSuffix} (en fazla ${maxDays} gün, -${totalGold.toLocaleString('tr-TR')} Altın)${batchEquip.shortfallNote}.`,
  };
}

export function batchBorderMobilizationDomain(params: {
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  playerNationId: string;
  unitMode?: BatchRecruitUnitMode;
  scope?: BatchRecruitScope;
  gameMode?: GameModeId;
  tick?: number;
}): EmpireActionPatch {
  return batchRecruitUnitsDomain({
    scope: params.scope ?? 'BORDER',
    unitMode: params.unitMode ?? 'infantry',
    territories: params.territories,
    nations: params.nations,
    playerNationId: params.playerNationId,
    gameMode: params.gameMode,
    tick: params.tick,
  });
}
