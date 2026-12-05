import {
  Nation,
  ReligionId,
  Territory,
} from '../../../types/game';
import {
  RELIGIONS,
  resolveTerritoryReligion,
} from '../../../data/religionAndCultureData';
import { EmpireActionPatch } from '../empireActionTypes';

export function assimilateTerritoryDomain(params: {
  territoryId: string;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  playerNationId: string;
}): EmpireActionPatch {
  const { territoryId, territories, nations, playerNationId } = params;
  const t = territories[territoryId];
  const p = nations[playerNationId];
  if (!t || !p || t.ownerId !== playerNationId) return {};

  if (t.isOccupied) {
    return {
      toastMessage: `${t.name} geçici savaş işgali altında! Savaş bitip Barış Konferansı ile kalıcı ilhak yapılmadan asimilasyon başlatılamaz.`,
    };
  }

  if (t.isAssimilating) {
    return {
      toastMessage: `${t.name} eyaletinde asimilasyon süreci zaten devam ediyor (%${Math.round(t.assimilation ?? 30)} tamamlandı).`,
    };
  }

  if (t.coreOwnerId === playerNationId && (t.assimilation ?? 100) >= 100) {
    return { toastMessage: `${t.name} zaten Öz Vatan (Core) toprağınızdır.` };
  }

  const cost = 180;
  if (p.treasury < cost) {
    return { toastMessage: `Asimilasyon idari fonu için ${cost} Altın gerekli.` };
  }

  const startingAssimilation =
    t.coreOwnerId !== playerNationId
      ? Math.min(t.assimilation ?? 25, 75)
      : Math.min(t.assimilation ?? 75, 90);

  return {
    nations: {
      ...nations,
      [playerNationId]: { ...p, treasury: p.treasury - cost },
    },
    territories: {
      ...territories,
      [territoryId]: {
        ...t,
        isOccupied: false,
        occupiedById: undefined,
        isAssimilating: true,
        assimilation: startingAssimilation,
        unrest: Math.max(0, t.unrest - 12),
      },
    },
    soundCue: 'treaty',
    toastMessage: `${t.name}: Asimilasyon başlatıldı (%${Math.round(startingAssimilation)} → %100 Öz Vatan).`,
  };
}

export function startMissionaryDomain(params: {
  territoryId: string;
  targetReligion?: ReligionId;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  playerNationId: string;
}): EmpireActionPatch {
  const { territoryId, territories, nations, playerNationId } = params;
  const t = territories[territoryId];
  const p = nations[playerNationId];
  if (!t || !p || t.ownerId !== playerNationId) return {};
  if (t.isOccupied) {
    return {
      toastMessage: `${t.name} geçici savaş işgalinde! Barış antlaşmasıyla kalıcı alınmadan dini tebliğ başlatılamaz.`,
    };
  }

  const stateRel = params.targetReligion || p.stateReligion || 'ISLAM_SUNNI';
  const currentRel = t.religion || resolveTerritoryReligion(t, p);

  if (currentRel === stateRel) {
    return {
      toastMessage: `${t.name} ahalisi zaten ${RELIGIONS[stateRel]?.name || 'devlet dinine'} mensuptur.`,
    };
  }

  if (t.missionary) {
    const pct = Math.round(
      (t.missionary.progressDays / t.missionary.totalDays) * 100
    );
    return {
      toastMessage: `${t.name} eyaletinde dini tebliğ faaliyeti sürüyor (%${pct} tamamlandı).`,
    };
  }

  const cost = 120;
  if (p.treasury < cost) {
    return {
      toastMessage: `Misyoner ve ulema heyeti sevki için ${cost} Altın gerekli.`,
    };
  }

  const totalDays = 60; // 60 oyun günü (~2 ay)

  return {
    nations: {
      ...nations,
      [playerNationId]: { ...p, treasury: p.treasury - cost },
    },
    territories: {
      ...territories,
      [territoryId]: {
        ...t,
        missionary: {
          targetReligion: stateRel,
          progressDays: 0,
          totalDays,
        },
      },
    },
    soundCue: 'treaty',
    toastMessage: `${t.name} eyaletine tebliğ heyeti gönderildi! ${RELIGIONS[stateRel]?.name} irşadı başladı (${totalDays} Gün).`,
  };
}

export function batchAssimilateDomain(params: {
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  playerNationId: string;
}): EmpireActionPatch {
  const { territories, nations, playerNationId } = params;
  const p = nations[playerNationId];
  if (!p) return {};

  const eligible = Object.values(territories)
    .filter(
      (t) =>
        t &&
        t.ownerId === playerNationId &&
        !t.isOccupied &&
        !t.isAssimilating &&
        (t.coreOwnerId !== playerNationId ||
          (t.assimilation ?? 100) < 100)
    )
    .sort((a, b) => (b.unrest || 0) - (a.unrest || 0) || (b.baseGdp || 0) - (a.baseGdp || 0));

  if (eligible.length === 0) {
    const occupiedCount = Object.values(territories).filter(
      (t) => t && t.ownerId === playerNationId && t.isOccupied
    ).length;
    return {
      toastMessage:
        occupiedCount > 0
          ? `Geçici savaş işgalindeki ${occupiedCount} şehir barış antlaşmasıyla kalıcı ilhak edilmeden asimile edilemez.`
          : 'Asimile edilecek kalıcı yabancı toprak bulunmuyor; tüm şehirler Öz Vatan.',
    };
  }

  const costPerCity = 180;
  if (p.treasury < costPerCity) {
    return {
      toastMessage: `Toplu Asimilasyon için şehir başına ${costPerCity} Altın gerekli.`,
    };
  }

  let remainingGold = p.treasury;
  let startedCount = 0;
  const nextTerritories = { ...territories };

  for (const t of eligible) {
    if (remainingGold < costPerCity) break;
    remainingGold -= costPerCity;
    startedCount++;
    const startingAssimilation =
      t.coreOwnerId !== playerNationId
        ? Math.min(t.assimilation ?? 25, 75)
        : Math.min(t.assimilation ?? 75, 90);
    nextTerritories[t.id] = {
      ...t,
      isOccupied: false,
      occupiedById: undefined,
      isAssimilating: true,
      assimilation: startingAssimilation,
      unrest: Math.max(0, t.unrest - 12),
    };
  }

  const spent = startedCount * costPerCity;
  const skippedByGold = eligible.length - startedCount;
  return {
    nations: {
      ...nations,
      [playerNationId]: { ...p, treasury: remainingGold },
    },
    territories: nextTerritories,
    soundCue: 'treaty',
    toastMessage:
      skippedByGold > 0
        ? `${startedCount} şehirde Toplu Asimilasyon başlatıldı (-${spent.toLocaleString('tr-TR')} Altın · ${skippedByGold} şehir bütçe yetersizliğiyle ertelendi).`
        : `${startedCount} şehirde Toplu Asimilasyon başlatıldı (-${spent.toLocaleString('tr-TR')} Altın).`,
  };
}

export function batchStabilityFestivalDomain(params: {
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  playerNationId: string;
}): EmpireActionPatch {
  const { territories, nations, playerNationId } = params;
  const p = nations[playerNationId];
  if (!p) return {};

  const restless = Object.values(territories)
    .filter((t) => t && t.ownerId === playerNationId && (t.unrest || 0) >= 10)
    .sort((a, b) => (b.unrest || 0) - (a.unrest || 0));

  if (restless.length === 0) {
    return {
      toastMessage: 'Tüm eyaletlerde asayiş yerinde (Huzursuzluk %10 altında).',
    };
  }

  const costPerCity = 140;
  if (p.treasury < costPerCity) {
    return {
      toastMessage: `Toplu Şenlik & İstikrar Yatırımı için şehir başına ${costPerCity} Altın gerekli.`,
    };
  }

  let remainingGold = p.treasury;
  let calmedCount = 0;
  const nextTerritories = { ...territories };

  for (const t of restless) {
    if (remainingGold < costPerCity) break;
    remainingGold -= costPerCity;
    calmedCount++;
    nextTerritories[t.id] = {
      ...t,
      unrest: Math.max(0, Number((t.unrest - 15).toFixed(1))),
    };
  }

  const spent = calmedCount * costPerCity;
  const stabilityGain = calmedCount * 2;
  return {
    nations: {
      ...nations,
      [playerNationId]: {
        ...p,
        treasury: remainingGold,
        stability: Math.min(100, p.stability + stabilityGain),
      },
    },
    territories: nextTerritories,
    soundCue: 'treaty',
    toastMessage: `${calmedCount} eyalette Şenlik & Dirlik fermanı ilan edildi (-15 huzursuzluk, +${stabilityGain} İstikrar, -${spent.toLocaleString('tr-TR')} Altın).`,
  };
}
