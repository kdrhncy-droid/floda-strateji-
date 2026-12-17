import { calculateBuildingConstructionDays, getBuildingDurationMultiplier } from '../../constructionDuration';
import { compareConstructionBatchPriority } from '../../constructionBatchPriority';
import {
  BuildingType,
  CrisisEventDefinition,
  CrisisEventOption,
  GameModeId,
  Nation,
  Territory,
  WorldNewsEvent,
} from '../../../types/game';
import {
  BUILDINGS,
  getBuildingDisplayName,
  getTechTreeForMode,
} from '../../../data/world2026Data';
import {
  adjustAggressiveExpansionGain,
  formatGameDate,
} from '../../simulationEngine';
import { isTerritoryCoastal } from '../../worldBuilder';
import { computeTechAdvantageModifiers } from '../../researchAndAdvantagesEngine';
import {
  computeBuildingLegacyCost,
  computeCivilizationLegacyModifiers,
  getNationLegacyPoints,
} from '../../civilizationLegacyEngine';
import { cleanProvinceName } from '../../../utils/formatters';
import {
  canAddBuildingToProvinceSlot,
  computeNationConstructionCapacity,
  getBuildingLevelTechRequirement,
  getEffectiveBuildingMaxLevel,
} from '../../energyAndConstructionEngine';
import { EmpireActionPatch } from '../empireActionTypes';

export function computeBuildingUpgradeCost(
  baseCost: number,
  currentLvl: number,
  nation?: Nation | null
): number {
  const legCostMult = nation
    ? computeCivilizationLegacyModifiers(nation).buildCostMult
    : 1;
  let buildCostMult =
    (nation ? computeTechAdvantageModifiers(nation).buildCostMult : 1) *
    legCostMult;
  if (nation?.unlockedTechs?.includes('eco_2b')) buildCostMult *= 0.88;
  if (nation?.unlockedTechs?.includes('adm_1b')) buildCostMult *= 0.9;
  if (nation?.unlockedTechs?.includes('sci_4b')) buildCostMult *= 0.85;
  if (nation?.unlockedTechs?.includes('sci_6b')) buildCostMult *= 0.9;
  if (nation?.unlockedTechs?.includes('sci_11b')) buildCostMult *= 0.88;
  // Cap cumulative cost discounts at 30% and steepen Lv.4+ curves so late-game high-tier spam stays costly
  const clampedMult = Math.max(0.7, buildCostMult);
  const levelCurve =
    currentLvl <= 2
      ? Math.pow(1.6, currentLvl)
      : Math.pow(1.6, 2) * Math.pow(1.75, currentLvl - 2);
  return Math.max(80, Math.round(baseCost * levelCurve * clampedMult));
}

export function resolveCrisisDomain(params: {
  option: CrisisEventOption;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  playerNationId: string;
  activeCrisis: CrisisEventDefinition | null;
  tick: number;
  gameMode: GameModeId;
  newsEvents: WorldNewsEvent[];
}): EmpireActionPatch {
  const {
    option,
    nations,
    territories,
    playerNationId,
    activeCrisis,
    tick,
    gameMode,
    newsEvents,
  } = params;
  const p = nations[playerNationId];
  if (!p) return {};

  const eff = option.effects;
  const nextNations: Record<string, Nation> = {
    ...nations,
    [playerNationId]: {
      ...p,
      treasury: p.treasury + (eff.treasuryDelta || 0),
      manpower: Math.max(0, p.manpower + (eff.manpowerDelta || 0)),
      stability: Math.max(
        0,
        Math.min(100, p.stability + (eff.stabilityDelta || 0))
      ),
      inflation: Math.max(
        0.5,
        Math.min(
          65,
          Number((p.inflation + (eff.inflationDelta || 0)).toFixed(2))
        )
      ),
      researchPoints: Math.max(
        0,
        Number((p.researchPoints + (eff.researchDelta || 0)).toFixed(1))
      ),
      aggressiveExpansion: Math.max(
        0,
        Math.min(
          100,
          p.aggressiveExpansion + adjustAggressiveExpansionGain(p, eff.aeDelta || 0)
        )
      ),
      activeEpidemic:
        eff.epidemicPolicy && p.activeEpidemic
          ? { ...p.activeEpidemic, policy: eff.epidemicPolicy }
          : p.activeEpidemic,
    },
  };

  let nextTerritories = territories;
  if (eff.garrisonBonus) {
    const capId = p.capitalTerritoryId;
    const cap = territories[capId];
    if (cap) {
      nextTerritories = {
        ...territories,
        [capId]: {
          ...cap,
          garrison: cap.garrison + eff.garrisonBonus,
          units: {
            ...cap.units,
            infantry: cap.units.infantry + eff.garrisonBonus,
          },
        },
      };
    }
  }

  const nextNews = activeCrisis
    ? [
        {
          id: `news_${Date.now()}_crisis`,
          tick,
          dateStr: formatGameDate(tick, gameMode),
          title: `Kabine Kararı: ${activeCrisis.title}`,
          description: `${p.name} hükümeti "${option.label}" kararını yürürlüğe koydu (${option.effectSummary}).`,
          type: 'ECONOMY' as const,
        },
        ...newsEvents.slice(0, 39),
      ]
    : newsEvents;

  return {
    nations: nextNations,
    territories: nextTerritories,
    newsEvents: nextNews,
    activeCrisis: null,
    toastMessage: `Kabine kararı uygulandı: ${option.effectSummary}`,
  };
}

export function upgradeBuildingDomain(params: {
  territoryId: string;
  building: BuildingType;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  playerNationId: string;
  gameMode?: GameModeId;
}): EmpireActionPatch {
  const {
    territoryId,
    building,
    territories,
    nations,
    playerNationId,
    gameMode = 'EMPIRES_1440',
  } = params;
  const t = territories[territoryId];
  const p = nations[playerNationId];
  if (!t || !p || t.ownerId !== playerNationId) return {};
  if (t.isOccupied) {
    return {
      toastMessage: `${cleanProvinceName(t.name)} geçici savaş işgalinde! Barış antlaşmasıyla kalıcı alınmadan bina kurulamaz.`,
    };
  }
  const def = BUILDINGS.find((b) => b.id === building);
  if (!def) return {};
  const buildingTitle = getBuildingDisplayName(def, gameMode);

  if (def.requiresCoastal && !isTerritoryCoastal(t)) {
    return {
      toastMessage: `${buildingTitle} yalnızca denize kıyısı olan şehirlerde kurulabilir!`,
    };
  }

  if (def.requiresCapital && !t.isCapital && t.id !== p.capitalTerritoryId) {
    return {
      toastMessage: `${buildingTitle} yalnızca devletin Başkentinde inşa edilebilir!`,
    };
  }

  if (def.requiredTechId && !(p.unlockedTechs || []).includes(def.requiredTechId)) {
    const reqTech =
      getTechTreeForMode(gameMode).find((tc) => tc.id === def.requiredTechId) ||
      getTechTreeForMode('EMPIRES_1440').find((tc) => tc.id === def.requiredTechId) ||
      getTechTreeForMode('STANDARD_2026').find((tc) => tc.id === def.requiredTechId);
    return {
      toastMessage: `${buildingTitle} inşası için önce "${reqTech?.shortTitle || reqTech?.name || def.requiredTechId}" teknolojisini araştırmalısınız!`,
    };
  }

  const currentLvl = t.buildings[building] || 0;
  const maxLvl = getEffectiveBuildingMaxLevel(def, p);
  if (currentLvl >= maxLvl) {
    return {
      toastMessage: `${cleanProvinceName(t.name)}: ${buildingTitle} zaten azami seviyede (Sv.${currentLvl}/${maxLvl}).`,
    };
  }

  const targetLvl = currentLvl + 1;
  const reqLevelTechId = getBuildingLevelTechRequirement(building, targetLvl);
  if (reqLevelTechId && !(p.unlockedTechs || []).includes(reqLevelTechId)) {
    const reqTech =
      getTechTreeForMode(gameMode).find((tc) => tc.id === reqLevelTechId) ||
      getTechTreeForMode('EMPIRES_1440').find((tc) => tc.id === reqLevelTechId) ||
      getTechTreeForMode('STANDARD_2026').find((tc) => tc.id === reqLevelTechId);
    return {
      toastMessage: `${buildingTitle} Seviye ${targetLvl} için önce "${reqTech?.shortTitle || reqTech?.name || reqLevelTechId}" teknolojisini araştırmalısınız!`,
    };
  }

  const queue = t.constructionQueue || [];
  if (queue.some((q) => q.building === building)) {
    const existing = queue.find((q) => q.building === building);
    const pct = existing ? Math.round((existing.progressDays / existing.totalDays) * 100) : 0;
    return { toastMessage: `Bu binanın inşası zaten devam ediyor (%${pct} tamamlandı).` };
  }

  const slotCheck = canAddBuildingToProvinceSlot(t, building, p);
  if (!slotCheck.allowed) {
    return {
      toastMessage: `${cleanProvinceName(t.name)} bina slotu dolu (${slotCheck.slots.usedSlots}/${slotCheck.slots.maxSlots})! Mevcut binaları yükseltebilir veya İdare/Ekonomi teknolojileriyle yeni slot açabilirsiniz.`,
    };
  }

  const constructionCap = computeNationConstructionCapacity(p, territories);
  if (constructionCap.remainingSlots <= 0) {
    return {
      toastMessage: `Ulusal şantiye kapasitesi dolu (${constructionCap.activeCount}/${constructionCap.maxConcurrent})! Mevcut bir inşaat bitince yeni şantiye açabilirsiniz.`,
    };
  }

  const cost = computeBuildingUpgradeCost(def.baseCost, currentLvl, p);
  const legacyCost = computeBuildingLegacyCost(building, currentLvl);
  const availableLegacy = getNationLegacyPoints(p);
  if (p.treasury < cost) {
    return { toastMessage: `Yetersiz hazine! (${cost} Altın gerekli)` };
  }
  if (legacyCost > 0 && availableLegacy < legacyCost) {
    return {
      toastMessage: `Yetersiz Medeniyet Mirası! Seviye ${currentLvl + 1} ${buildingTitle} için ${legacyCost} Miras Puanı gerekli (Anıt, Ulusal Müze veya Başkent Sarayı kurarak Miras kazanın).`,
    };
  }

  // Constructions are major multi-month / multi-hundred-day strategic projects (120–480+ days)
  const totalDays = calculateBuildingConstructionDays(def.baseBuildDays, currentLvl, getBuildingDurationMultiplier(p, gameMode));

  return {
    nations: {
      ...nations,
      [playerNationId]: {
        ...p,
        treasury: p.treasury - cost,
        ...(legacyCost > 0
          ? { legacyPoints: Number((availableLegacy - legacyCost).toFixed(2)) }
          : {}),
      },
    },
    territories: {
      ...territories,
      [territoryId]: {
        ...t,
        constructionQueue: [
          ...queue,
          {
            id: `${territoryId}-${building}-${Date.now()}`,
            building,
            targetLevel: currentLvl + 1,
            progressDays: 0,
            totalDays,
            goldCost: cost,
          },
        ],
      },
    },
    soundCue: 'build',
    toastMessage: `${cleanProvinceName(t.name)}: ${buildingTitle} Seviye ${currentLvl + 1} inşası başladı (${totalDays} Gün${legacyCost > 0 ? ` · -${legacyCost} Miras` : ''}).`,
  };
}

export function batchUpgradeBuildingDomain(params: {
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  playerNationId: string;
  building: BuildingType;
  territoryIds?: string[];
  gameMode?: GameModeId;
}): EmpireActionPatch {
  const {
    territories,
    nations,
    playerNationId,
    building,
    territoryIds,
    gameMode = 'EMPIRES_1440',
  } = params;
  const p = nations[playerNationId];
  const def = BUILDINGS.find((b) => b.id === building);
  if (!p || !def) return {};
  const buildingTitle = getBuildingDisplayName(def, gameMode);

  if (def.requiredTechId && !(p.unlockedTechs || []).includes(def.requiredTechId)) {
    const reqTech =
      getTechTreeForMode(gameMode).find((tc) => tc.id === def.requiredTechId) ||
      getTechTreeForMode('EMPIRES_1440').find((tc) => tc.id === def.requiredTechId) ||
      getTechTreeForMode('STANDARD_2026').find((tc) => tc.id === def.requiredTechId);
    return {
      toastMessage: `${buildingTitle} inşası için önce "${reqTech?.shortTitle || reqTech?.name || def.requiredTechId}" teknolojisini araştırmalısınız!`,
    };
  }

  const constructionCap = computeNationConstructionCapacity(p, territories);
  if (constructionCap.remainingSlots <= 0) {
    return {
      toastMessage: `Ulusal şantiye kapasitesi dolu (${constructionCap.activeCount}/${constructionCap.maxConcurrent})! Mevcut inşaatlar tamamlanınca yeniden başlatabilirsiniz.`,
    };
  }

  const filterSet = territoryIds ? new Set(territoryIds) : null;
  let blockedByCoastCount = 0;
  let blockedBySlotCount = 0;
  let blockedByLevelTechCount = 0;
  const eligible = Object.values(territories)
    .filter((t) => {
      if (!t || t.ownerId !== playerNationId || t.isOccupied) return false;
      if (filterSet && !filterSet.has(t.id)) return false;
      if (def.requiresCapital && !t.isCapital && t.id !== p.capitalTerritoryId) {
        return false;
      }
      if (def.requiresCoastal && !isTerritoryCoastal(t)) {
        blockedByCoastCount++;
        return false;
      }
      const lvl = t.buildings?.[building] || 0;
      const effectiveMax = getEffectiveBuildingMaxLevel(def, p);
      if (lvl >= effectiveMax) return false;
      if ((t.constructionQueue || []).some((q) => q.building === building)) return false;
      const reqLvlTech = getBuildingLevelTechRequirement(building, lvl + 1);
      if (reqLvlTech && !(p.unlockedTechs || []).includes(reqLvlTech)) {
        blockedByLevelTechCount++;
        return false;
      }
      if (!canAddBuildingToProvinceSlot(t, building, p).allowed) {
        blockedBySlotCount++;
        return false;
      }
      return true;
    })
    .sort(compareConstructionBatchPriority);

  if (eligible.length === 0) {
    if (def.requiresCoastal && blockedByCoastCount > 0) {
      return {
        toastMessage: `${buildingTitle} yalnızca denize kıyısı olan şehirlerde kurulabilir!`,
      };
    }
    if (blockedByLevelTechCount > 0) {
      return {
        toastMessage: `${buildingTitle} üst seviyeleri için ilgili dönem teknolojisini araştırmalısınız!`,
      };
    }
    if (blockedBySlotCount > 0) {
      return {
        toastMessage: `Uygun şehirlerde ${buildingTitle} için boş bina slotu kalmadı!`,
      };
    }
    return {
      toastMessage: `${buildingTitle} için uygun şehir bulunmuyor (işgal altındaki şehirlerde barıştan önce inşaat yapılamaz).`,
    };
  }

  let remainingGold = p.treasury;
  let remainingLegacy = getNationLegacyPoints(p);
  let remainingSites = constructionCap.remainingSlots;
  let startedCount = 0;
  let totalSpent = 0;
  let totalLegacySpent = 0;
  let cappedBySites = 0;
  const nextTerritories = { ...territories };
  const ts = Date.now();
  const durationMult = getBuildingDurationMultiplier(p, gameMode);

  for (let idx = 0; idx < eligible.length; idx++) {
    if (remainingSites <= 0) {
      cappedBySites = eligible.length - idx;
      break;
    }
    const t = eligible[idx];
    const currentLvl = t.buildings?.[building] || 0;
    const cost = computeBuildingUpgradeCost(def.baseCost, currentLvl, p);
    const legCost = computeBuildingLegacyCost(building, currentLvl);
    if (remainingGold < cost || remainingLegacy < legCost) continue;
    remainingGold -= cost;
    remainingLegacy -= legCost;
    remainingSites -= 1;
    totalSpent += cost;
    totalLegacySpent += legCost;
    startedCount++;
    const totalDays = calculateBuildingConstructionDays(def.baseBuildDays, currentLvl, durationMult);
    nextTerritories[t.id] = {
      ...t,
      constructionQueue: [
        ...(t.constructionQueue || []),
        {
          id: `batch-${t.id}-${building}-${ts}-${idx}`,
          building,
          targetLevel: currentLvl + 1,
          progressDays: 0,
          totalDays,
          goldCost: cost,
        },
      ],
    };
  }

  if (startedCount === 0) {
    const cheapestCost = Math.min(
      ...eligible.map((t) =>
        computeBuildingUpgradeCost(def.baseCost, t.buildings?.[building] || 0, p)
      )
    );
    const cheapestLeg = Math.min(
      ...eligible.map((t) =>
        computeBuildingLegacyCost(building, t.buildings?.[building] || 0)
      )
    );
    if (cheapestLeg > 0 && remainingLegacy < cheapestLeg) {
      return {
        toastMessage: `Toplu ${buildingTitle} yükseltmesi için yetersiz Medeniyet Mirası (en az ${cheapestLeg} Miras gerekli).`,
      };
    }
    return {
      toastMessage: `Toplu ${buildingTitle} için yetersiz hazine (en az ${cheapestCost.toLocaleString('tr-TR')} Altın gerekli).`,
    };
  }

  const skipped = eligible.length - startedCount;
  const legacySuffix = totalLegacySpent > 0 ? ` · -${totalLegacySpent} Miras` : '';
  const tailNote =
    cappedBySites > 0
      ? ` · Şantiye limiti (${constructionCap.activeCount + startedCount}/${constructionCap.maxConcurrent}) doldu`
      : skipped > 0
      ? ` · ${skipped} şehir kaynak yetersizliğiyle kaldı`
      : '';
  return {
    nations: {
      ...nations,
      [playerNationId]: {
        ...p,
        treasury: remainingGold,
        ...(totalLegacySpent > 0
          ? { legacyPoints: Number(remainingLegacy.toFixed(2)) }
          : {}),
      },
    },
    territories: nextTerritories,
    soundCue: 'build',
    toastMessage: `${startedCount} şehirde ${buildingTitle} inşası başlatıldı (-${totalSpent.toLocaleString('tr-TR')} Altın${legacySuffix}${tailNote}).`,
  };
}
