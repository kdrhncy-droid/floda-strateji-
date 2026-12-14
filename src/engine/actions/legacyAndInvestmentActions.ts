import {
  CivilizationLegacyId,
  Nation,
  Territory,
} from '../../types/game';
import {
  CIVILIZATION_LEGACIES,
  CIVILIZATION_LEGACY_MAX_TIER,
  computeCapitalInvestmentCost,
  computeConstructionOfficeInvestmentCost,
  computeInvestInProvinceEconomyCost,
  computeInvestInProvinceManpowerCost,
  computeJusticePalaceInvestmentCost,
  computeLogisticsInvestmentCost,
  computeMilitaryAcademyInvestmentCost,
  computeNationCrimeProfile,
  computeNationalTaxInfrastructureCost,
  computeResearchAcademyInvestmentCost,
  getNationLegacyPoints,
  unlockCivilizationLegacyTier,
} from '../civilizationLegacyEngine';
import { cleanProvinceName } from '../../utils/formatters';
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
  const tierSummary = def?.tierSummaries?.[res.nextTier - 1] || def?.description || '';
  return {
    soundCue: 'build',
    nations: {
      ...nations,
      [playerNationId]: res.nation,
    },
    activeUnlockBanner: {
      id: `leg_${legacyId}_${res.nextTier}_${Date.now()}`,
      category: 'Medeniyet Mirası',
      title: `${def?.name || legacyId} - Kilidi Açıldı`,
      subtitle: tierSummary
        ? `${(def?.name || legacyId).toLocaleUpperCase('tr-TR')}: ${tierSummary}`
        : `Kademe ${res.nextTier}/${CIVILIZATION_LEGACY_MAX_TIER}`,
      kind: 'LEGACY',
      createdAtMs: Date.now(),
    },
    toastMessage: `${def?.name || legacyId} — Kademe ${res.nextTier}/${CIVILIZATION_LEGACY_MAX_TIER} açıldı (-${res.spentLegacy} Miras Puanı).`,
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
      economyCapWarning: {
        id: `ecap_all_${Date.now()}`,
        text: 'Maksimum insan sayısı',
        createdAtMs: Date.now(),
      },
      toastMessage:
        'Tüm eyaletleriniz nüfuslarına göre azami ekonomi yatırım tavanına ulaştı! (Nüfus ve şehirleşme arttıkça tavan yükselir.)',
    };
  }

  const info = computeInvestInProvinceEconomyCost(target, p);
  if (info.currentInvested >= info.maxCap) {
    return {
      economyCapWarning: {
        id: `ecap_${target.id}_${Date.now()}`,
        text: 'Maksimum insan sayısı',
        territoryId: target.id,
        createdAtMs: Date.now(),
      },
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

  return {
    soundCue: 'build',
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

export function investInProvinceManpowerDomain(params: {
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
    const candidates = Object.values(territories)
      .filter((t) => t && t.ownerId === playerNationId && !t.isOccupied)
      .map((t) => ({
        t,
        info: computeInvestInProvinceManpowerCost(t, p),
      }))
      .filter((x) => x.info.currentLevel < x.info.maxLevel)
      .sort(
        (a, b) =>
          a.info.goldCost - b.info.goldCost ||
          Number(b.t.isCapital) - Number(a.t.isCapital)
      );
    target = candidates[0]?.t;
  }

  if (!target) {
    return {
      toastMessage:
        'Tüm şehirleriniz nüfuslarına göre azami İnsan Gücü Yatırım kademesine ulaştı!',
    };
  }

  const info = computeInvestInProvinceManpowerCost(target, p);
  if (info.currentLevel >= info.maxLevel) {
    return {
      toastMessage: `${cleanProvinceName(target.name)} şehri azami İnsan Gücü Yatırım kademesine (${info.maxLevel}) ulaştı!`,
    };
  }

  const availLegacy = getNationLegacyPoints(p);
  if (p.treasury < info.goldCost) {
    return {
      toastMessage: `İnsan gücü yatırımı için yetersiz hazine! (${info.goldCost} Altın gerekli)`,
    };
  }
  if (availLegacy < info.legacyCost) {
    return {
      toastMessage: `İnsan gücü yatırımı için yetersiz Miras Puanı! (${info.legacyCost} Miras gerekli)`,
    };
  }

  const nextLevel = info.currentLevel + 1;
  return {
    soundCue: 'build',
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
        manpowerInvested: nextLevel,
      },
    },
    toastMessage: `${cleanProvinceName(target.name)} insan gücüne yatırım yapıldı (Kademe ${nextLevel}/${info.maxLevel} · +${info.monthlyManpowerGain}/ay · -${info.goldCost}A · -${info.legacyCost} Miras).`,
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
      toastMessage: `Ulusal Vergi & Altyapı Yatırımı zaten azami kademeye (${info.maxTier}/${info.maxTier}) ulaştı.`,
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
  return {
    soundCue: 'build',
    nations: {
      ...nations,
      [playerNationId]: {
        ...p,
        treasury: p.treasury - info.goldCost,
        legacyPoints: Number((availLegacy - info.legacyCost).toFixed(2)),
        economyInvestmentTier: nextTier,
      },
    },
    toastMessage: `Vergi Verimi & Altyapı Kademe ${nextTier}/${info.maxTier} tamamlandı (+%1,2 Vergi & +%1,0 Üretim · -${info.goldCost}A · -${info.legacyCost} Miras).`,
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
  const availLegacy = getNationLegacyPoints(p);
  const unlockedCount = (p.unlockedTechs || []).length;

  if (info.currentTier >= info.maxTier) {
    const grantGold = Math.round(620 + unlockedCount * 65);
    const grantLegacy = Math.max(5, 6 + Math.floor(unlockedCount / 4));
    if (p.treasury < grantGold || availLegacy < grantLegacy) {
      return {
        toastMessage: `Ulusal Akademi & Araştırma Yatırımı azami kademede (${info.maxTier}/${info.maxTier}). Ek Ar-Ge teşviki için ${grantGold}A ve ${grantLegacy} Miras gerekli.`,
      };
    }
    const stepInstant = Math.max(
      12,
      Math.round(52 * (1 / (1 + unlockedCount * 0.11)))
    );
    const nextActive = p.activeResearch
      ? {
          ...p.activeResearch,
          progress: Number((p.activeResearch.progress + stepInstant).toFixed(2)),
        }
      : p.activeResearch;
    return {
      soundCue: 'build',
      nations: {
        ...nations,
        [playerNationId]: {
          ...p,
          treasury: p.treasury - grantGold,
          legacyPoints: Number((availLegacy - grantLegacy).toFixed(2)),
          researchPoints: Number(((p.researchPoints || 0) + stepInstant).toFixed(2)),
          activeResearch: nextActive,
        },
      },
      toastMessage: `Bilimsel Ar-Ge Teşvik Paketi uygulandı (+${stepInstant} Araştırma İlerlemesi · -${grantGold}A · -${grantLegacy} Miras).`,
    };
  }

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
  const stepInstant = Math.max(
    14,
    Math.round(48 * (1 / (1 + unlockedCount * 0.09 + info.currentTier * 0.12)))
  );
  const nextActive = p.activeResearch
    ? {
        ...p.activeResearch,
        progress: Number((p.activeResearch.progress + stepInstant).toFixed(2)),
      }
    : p.activeResearch;

  return {
    soundCue: 'build',
    nations: {
      ...nations,
      [playerNationId]: {
        ...p,
        treasury: p.treasury - info.goldCost,
        legacyPoints: Number((availLegacy - info.legacyCost).toFixed(2)),
        researchInvestmentTier: nextTier,
        researchPoints: Number(((p.researchPoints || 0) + stepInstant).toFixed(2)),
        activeResearch: nextActive,
      },
    },
    toastMessage: `Araştırma & Akademi Yatırımı Kademe ${nextTier}/${info.maxTier} tamamlandı (+3,5 Aylık Bilim · +${stepInstant} Anlık Ar-Ge · -${info.goldCost}A · -${info.legacyCost} Miras).`,
  };
}

export function investInMilitaryAcademyDomain(params: {
  nations: Record<string, Nation>;
  playerNationId: string;
}): EmpireActionPatch {
  const { nations, playerNationId } = params;
  const p = nations[playerNationId];
  if (!p) return {};

  const info = computeMilitaryAcademyInvestmentCost(p);
  if (info.currentTier >= info.maxTier) {
    return {
      toastMessage:
        info.maxTier < 20
          ? `Askerî Akademi mevcut üst sınıra (${info.maxTier}/${info.maxTier}) ulaştı. Teknoloji Avantajı ile sınırı yükseltebilirsiniz.`
          : `Askerî Akademi zaten azami kademeye (${info.maxTier}/${info.maxTier}) ulaştı.`,
    };
  }
  const availLegacy = getNationLegacyPoints(p);
  if (p.treasury < info.goldCost) {
    return {
      toastMessage: `Askerî Akademi yatırımı için yetersiz hazine! (${info.goldCost} Altın gerekli)`,
    };
  }
  if (availLegacy < info.legacyCost) {
    return {
      toastMessage: `Askerî Akademi yatırımı için yetersiz Miras Puanı! (${info.legacyCost} Miras gerekli)`,
    };
  }

  const nextTier = info.currentTier + 1;
  return {
    soundCue: 'build',
    nations: {
      ...nations,
      [playerNationId]: {
        ...p,
        treasury: p.treasury - info.goldCost,
        legacyPoints: Number((availLegacy - info.legacyCost).toFixed(2)),
        militaryAcademyTier: nextTier,
      },
    },
    toastMessage: `Askerî Akademi Kademe ${nextTier}/${info.maxTier} tamamlandı (+%3 Ordu Saldırı · +%3 Ordu Savunma · -${info.goldCost}A · -${info.legacyCost} Miras).`,
  };
}

export function investInLogisticsMobilizationDomain(params: {
  nations: Record<string, Nation>;
  playerNationId: string;
}): EmpireActionPatch {
  const { nations, playerNationId } = params;
  const p = nations[playerNationId];
  if (!p) return {};

  const info = computeLogisticsInvestmentCost(p);
  if (info.currentTier >= info.maxTier) {
    return {
      toastMessage:
        info.maxTier < 20
          ? `Lojistik & Seferberlik mevcut üst sınıra (${info.maxTier}/${info.maxTier}) ulaştı. Teknoloji Avantajı ile sınırı yükseltebilirsiniz.`
          : `Lojistik & Seferberlik Kurumu zaten azami kademeye (${info.maxTier}/${info.maxTier}) ulaştı.`,
    };
  }
  const availLegacy = getNationLegacyPoints(p);
  if (p.treasury < info.goldCost) {
    return {
      toastMessage: `Lojistik & Seferberlik yatırımı için yetersiz hazine! (${info.goldCost} Altın gerekli)`,
    };
  }
  if (availLegacy < info.legacyCost) {
    return {
      toastMessage: `Lojistik & Seferberlik yatırımı için yetersiz Miras Puanı! (${info.legacyCost} Miras gerekli)`,
    };
  }

  const nextTier = info.currentTier + 1;
  return {
    soundCue: 'build',
    nations: {
      ...nations,
      [playerNationId]: {
        ...p,
        treasury: p.treasury - info.goldCost,
        legacyPoints: Number((availLegacy - info.legacyCost).toFixed(2)),
        logisticsInvestmentTier: nextTier,
      },
    },
    toastMessage: `Lojistik & Seferberlik Kurumu Kademe ${nextTier}/${info.maxTier} tamamlandı (+%4 İnsan Gücü · -%2,5 Ordu Bakımı · -${info.goldCost}A · -${info.legacyCost} Miras).`,
  };
}

export function investInCapitalDevelopmentDomain(params: {
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  playerNationId: string;
}): EmpireActionPatch {
  const { nations, territories, playerNationId } = params;
  const p = nations[playerNationId];
  if (!p) return {};

  const info = computeCapitalInvestmentCost(p);
  if (info.currentTier >= info.maxTier) {
    return {
      toastMessage:
        info.maxTier < 20
          ? `Başkent Gelişimi mevcut üst sınıra (${info.maxTier}/${info.maxTier}) ulaştı. Teknoloji Avantajı ile sınırı yükseltebilirsiniz.`
          : `Başkent Gelişimi zaten azami kademeye (${info.maxTier}/${info.maxTier}) ulaştı.`,
    };
  }
  const availLegacy = getNationLegacyPoints(p);
  if (p.treasury < info.goldCost) {
    return {
      toastMessage: `Başkent Gelişimi için yetersiz hazine! (${info.goldCost} Altın gerekli)`,
    };
  }
  if (availLegacy < info.legacyCost) {
    return {
      toastMessage: `Başkent Gelişimi için yetersiz Miras Puanı! (${info.legacyCost} Miras gerekli)`,
    };
  }

  const capitalTerr =
    (p.capitalTerritoryId ? territories[p.capitalTerritoryId] : undefined) ||
    Object.values(territories).find(
      (t) => t && t.ownerId === playerNationId && t.isCapital
    );
  const canGrowCapital =
    Boolean(capitalTerr) &&
    capitalTerr!.ownerId === playerNationId &&
    !capitalTerr!.isOccupied;

  const nextTier = info.currentTier + 1;
  const capLabel = capitalTerr ? cleanProvinceName(capitalTerr.name) : 'Başkent';

  return {
    soundCue: 'build',
    nations: {
      ...nations,
      [playerNationId]: {
        ...p,
        treasury: p.treasury - info.goldCost,
        legacyPoints: Number((availLegacy - info.legacyCost).toFixed(2)),
        capitalInvestmentTier: nextTier,
      },
    },
    ...(canGrowCapital && capitalTerr
      ? {
          territories: {
            ...territories,
            [capitalTerr.id]: {
              ...capitalTerr,
              baseGdp: (capitalTerr.baseGdp || 20) + 4,
              population: (capitalTerr.population || 100) + 12,
            },
          },
        }
      : {}),
    toastMessage: `Başkent Gelişimi (${capLabel}) Kademe ${nextTier}/${info.maxTier} tamamlandı (+0,5/ay Miras · +%1,5 Vergi & Üretim · +5 Bilim Tavanı · +1 Azami Bina${
      canGrowCapital ? ' · +4 Başkent Üretimi' : ''
    } · -${info.goldCost}A · -${info.legacyCost} Miras).`,
  };
}

export function investInJusticePalaceDomain(params: {
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  playerNationId: string;
}): EmpireActionPatch {
  const { nations, territories, playerNationId } = params;
  const p = nations[playerNationId];
  if (!p) return {};

  const info = computeJusticePalaceInvestmentCost(p);
  if (info.currentTier >= info.maxTier) {
    return {
      toastMessage:
        info.maxTier < 20
          ? `Adalet Sarayı mevcut üst sınıra (${info.maxTier}/${info.maxTier}) ulaştı. Teknoloji Avantajı ile sınırı yükseltebilirsiniz.`
          : `Adalet Sarayı zaten azami kademeye (${info.maxTier}/${info.maxTier}) ulaştı.`,
    };
  }

  const availLegacy = getNationLegacyPoints(p);
  if (p.treasury < info.goldCost) {
    return {
      toastMessage: `Adalet Sarayı yatırımı için yetersiz hazine! (${info.goldCost.toLocaleString('tr-TR')} Altın gerekli)`,
    };
  }
  if (availLegacy < info.legacyCost) {
    return {
      toastMessage: `Adalet Sarayı yatırımı için yetersiz Miras Puanı! (${info.legacyCost} Miras gerekli)`,
    };
  }

  const nextTier = info.currentTier + 1;
  const nextNation: Nation = {
    ...p,
    treasury: p.treasury - info.goldCost,
    legacyPoints: Number((availLegacy - info.legacyCost).toFixed(2)),
    justicePalaceTier: nextTier,
    stability: Math.min(100, Number(((p.stability ?? 70) + 1.5).toFixed(1))),
  };

  // Upgrading Adalet Sarayı also calms unrest slightly across domestic provinces
  const nextTerritories: Record<string, Territory> = { ...territories };
  let calmedAny = false;
  for (const t of Object.values(territories)) {
    if (!t || t.ownerId !== playerNationId || t.isOccupied || (t.unrest || 0) <= 0) {
      continue;
    }
    nextTerritories[t.id] = {
      ...t,
      unrest: Math.max(0, Number((t.unrest - 1.5).toFixed(1))),
    };
    calmedAny = true;
  }

  const nextCrime = computeNationCrimeProfile(nextNation, nextTerritories);

  return {
    soundCue: 'build',
    nations: {
      ...nations,
      [playerNationId]: nextNation,
    },
    ...(calmedAny ? { territories: nextTerritories } : {}),
    toastMessage: `Adalet Sarayı Kademe ${nextTier}/${info.maxTier} tamamlandı (Suç Oranı: %${nextCrime.crimeRatePct.toFixed(1)} · Ekonomi Kaybı: -%${nextCrime.crimeEconomyPenaltyPct.toFixed(1)} · -${info.goldCost.toLocaleString('tr-TR')}A · -${info.legacyCost} Miras).`,
  };
}

export function investInConstructionOfficeDomain(params: {
  nations: Record<string, Nation>;
  playerNationId: string;
}): EmpireActionPatch {
  const { nations, playerNationId } = params;
  const p = nations[playerNationId];
  if (!p) return {};

  const info = computeConstructionOfficeInvestmentCost(p);
  if (info.currentTier >= info.maxTier) {
    return {
      toastMessage:
        info.maxTier < 20
          ? `Şantiye Teşkilatı mevcut üst sınıra (${info.maxTier}/${info.maxTier}) ulaştı. Teknoloji Avantajı ile sınırı 20 kademeye çıkarabilirsiniz.`
          : `Şantiye Teşkilatı zaten azami kademeye (${info.maxTier}/${info.maxTier}) ulaştı.`,
    };
  }
  const availLegacy = getNationLegacyPoints(p);
  if (p.treasury < info.goldCost) {
    return {
      toastMessage: `Şantiye Teşkilatı yatırımı için yetersiz hazine! (${info.goldCost.toLocaleString('tr-TR')} Altın gerekli)`,
    };
  }
  if (availLegacy < info.legacyCost) {
    return {
      toastMessage: `Şantiye Teşkilatı yatırımı için yetersiz Miras Puanı! (${info.legacyCost} Miras gerekli)`,
    };
  }

  const nextTier = info.currentTier + 1;
  return {
    soundCue: 'build',
    nations: {
      ...nations,
      [playerNationId]: {
        ...p,
        treasury: p.treasury - info.goldCost,
        legacyPoints: Number((availLegacy - info.legacyCost).toFixed(2)),
        constructionOfficeTier: nextTier,
      },
    },
    toastMessage: `Şantiye Teşkilatı Kademe ${nextTier}/${info.maxTier} tamamlandı (+1 Eşzamanlı Şantiye · -${info.goldCost.toLocaleString('tr-TR')}A · -${info.legacyCost} Miras).`,
  };
}
