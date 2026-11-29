import {
  CivilizationLegacyId,
  Nation,
  Territory,
} from '../../types/game';
import {
  CIVILIZATION_LEGACIES,
  computeInvestInProvinceEconomyCost,
  computeNationalTaxInfrastructureCost,
  computeResearchAcademyInvestmentCost,
  getNationLegacyPoints,
  unlockCivilizationLegacyTier,
} from '../civilizationLegacyEngine';
import { cleanProvinceName } from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';
import { EmpireActionPatch } from './empireActionTypes';

export function unlockCivilizationLegacyDomain(params: {
  legacyId: CivilizationLegacyId;
  nations: Record<string, Nation>;
  playerNationId: string;
}): EmpireActionPatch {
  const { legacyId, nations, playerNationId } = params;
  const p = nations[playerNationId];
  if (!p) return {};

  const res = unlockCivilizationLegacyTier(p, legacyId);
  if (!res.ok) {
    return { toastMessage: res.error };
  }
  const def = CIVILIZATION_LEGACIES.find((l) => l.id === legacyId);
  sound.playBuild();
  return {
    nations: {
      ...nations,
      [playerNationId]: res.nation,
    },
    toastMessage: `${def?.name || legacyId} — Kademe ${res.nextTier}/3 açıldı (-${res.spentLegacy} Miras Puanı).`,
  };
}

export function investInProvinceEconomyDomain(params: {
  territoryId?: string;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  playerNationId: string;
}): EmpireActionPatch {
  const { territoryId, territories, nations, playerNationId } = params;
  const p = nations[playerNationId];
  if (!p) return {};

  let target: Territory | undefined = territoryId
    ? territories[territoryId]
    : undefined;

  if (!target || target.ownerId !== playerNationId || target.isOccupied) {
    // Pick highest-headroom owned non-occupied city
    const candidates = Object.values(territories)
      .filter((t) => t && t.ownerId === playerNationId && !t.isOccupied)
      .map((t) => ({
        t,
        info: computeInvestInProvinceEconomyCost(t, p),
      }))
      .filter((x) => x.info.currentInvested < x.info.maxCap)
      .sort(
        (a, b) =>
          Number(b.t.isCapital) - Number(a.t.isCapital) ||
          b.info.maxCap - b.info.currentInvested - (a.info.maxCap - a.info.currentInvested)
      );
    target = candidates[0]?.t;
  }

  if (!target) {
    return {
      toastMessage:
        'Tüm eyaletleriniz nüfuslarına göre azami ekonomi yatırım tavanına ulaştı! (Nüfus ve şehirleşme arttıkça tavan yükselir.)',
    };
  }

  const info = computeInvestInProvinceEconomyCost(target, p);
  if (info.currentInvested >= info.maxCap) {
    return {
      toastMessage: `${cleanProvinceName(target.name)} eyaleti mevcut nüfusuna göre azami yatırım tavanına (${info.maxCap}) ulaştı!`,
    };
  }

  const availLegacy = getNationLegacyPoints(p);
  if (p.treasury < info.goldCost) {
    return {
      toastMessage: `Ekonomiye yatırım için yetersiz hazine! (${info.goldCost} Altın gerekli)`,
    };
  }
  if (availLegacy < info.legacyCost) {
    return {
      toastMessage: `Ekonomiye yatırım için yetersiz Miras Puanı! (${info.legacyCost} Miras gerekli)`,
    };
  }

  const nextInvested = Math.min(info.maxCap, info.currentInvested + info.gainGdp);
  const actualDelta = Math.max(1, nextInvested - info.currentInvested);

  sound.playBuild();
  return {
    nations: {
      ...nations,
      [playerNationId]: {
        ...p,
        treasury: p.treasury - info.goldCost,
        legacyPoints: Number((availLegacy - info.legacyCost).toFixed(2)),
      },
    },
    territories: {
      ...territories,
      [target.id]: {
        ...target,
        baseGdp: (target.baseGdp || 20) + actualDelta,
        economyInvested: nextInvested,
      },
    },
    toastMessage: `${cleanProvinceName(target.name)} ekonomisine yatırım yapıldı (+${actualDelta} Üretim · -${info.goldCost}A · -${info.legacyCost} Miras).`,
  };
}

export function upgradeNationalTaxInfrastructureDomain(params: {
  nations: Record<string, Nation>;
  playerNationId: string;
}): EmpireActionPatch {
  const { nations, playerNationId } = params;
  const p = nations[playerNationId];
  if (!p) return {};

  const info = computeNationalTaxInfrastructureCost(p);
  if (info.currentTier >= info.maxTier) {
    return {
      toastMessage: 'Ulusal Vergi & Altyapı Yatırımı zaten azami kademeye (10/10) ulaştı.',
    };
  }
  const availLegacy = getNationLegacyPoints(p);
  if (p.treasury < info.goldCost) {
    return {
      toastMessage: `Vergi & Altyapı hamlesi için yetersiz hazine! (${info.goldCost} Altın gerekli)`,
    };
  }
  if (availLegacy < info.legacyCost) {
    return {
      toastMessage: `Vergi & Altyapı hamlesi için yetersiz Miras Puanı! (${info.legacyCost} Miras gerekli)`,
    };
  }

  const nextTier = info.currentTier + 1;
  sound.playBuild();
  return {
    nations: {
      ...nations,
      [playerNationId]: {
        ...p,
        treasury: p.treasury - info.goldCost,
        legacyPoints: Number((availLegacy - info.legacyCost).toFixed(2)),
        economyInvestmentTier: nextTier,
      },
    },
    toastMessage: `Vergi Verimi & Altyapı Kademe ${nextTier}/${info.maxTier} tamamlandı (+%2,5 Vergi & +%2 Üretim · -${info.goldCost}A · -${info.legacyCost} Miras).`,
  };
}

export function investInResearchAcademyDomain(params: {
  nations: Record<string, Nation>;
  playerNationId: string;
}): EmpireActionPatch {
  const { nations, playerNationId } = params;
  const p = nations[playerNationId];
  if (!p) return {};

  const info = computeResearchAcademyInvestmentCost(p);
  if (info.currentTier >= info.maxTier) {
    return {
      toastMessage: 'Ulusal Akademi & Araştırma Yatırımı zaten azami kademeye (10/10) ulaştı.',
    };
  }
  const availLegacy = getNationLegacyPoints(p);
  if (p.treasury < info.goldCost) {
    return {
      toastMessage: `Araştırma yatırımı için yetersiz hazine! (${info.goldCost} Altın gerekli)`,
    };
  }
  if (availLegacy < info.legacyCost) {
    return {
      toastMessage: `Araştırma yatırımı için yetersiz Miras Puanı! (${info.legacyCost} Miras gerekli)`,
    };
  }

  const nextTier = info.currentTier + 1;
  sound.playBuild();
  return {
    nations: {
      ...nations,
      [playerNationId]: {
        ...p,
        treasury: p.treasury - info.goldCost,
        legacyPoints: Number((availLegacy - info.legacyCost).toFixed(2)),
        researchInvestmentTier: nextTier,
      },
    },
    toastMessage: `Araştırma & Akademi Yatırımı Kademe ${nextTier}/${info.maxTier} tamamlandı (+3,5 Aylık Bilim · +6 Tavan · -${info.goldCost}A · -${info.legacyCost} Miras).`,
  };
}
