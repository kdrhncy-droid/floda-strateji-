import {
  ArmyMovement,
  DiplomaticRelation,
  GameModeId,
  Nation,
  QueuedArmyRecruitment,
  Territory,
  WorldNewsEvent,
} from '../../../types/game';
import {
  COMMANDERS,
  calculateArmyModernizationCost,
  getArmyGenerationInfo,
  getNationModernizedTier,
  getNationUnlockedMilTier,
} from '../../../data/world2026Data';
import {
  calculateNationEconomy,
  formatGameDate,
} from '../../simulationEngine';
import { EmpireActionPatch } from '../empireActionTypes';
import { refreshQueuedRecruitmentLabelsForTier } from '../batchMobilizationHelpers';
import { RECRUIT_GOLD_PER_1K } from './unitRecruitmentActions';

export interface MercenaryCompanyDef {
  id: string;
  name: string;
  historicalName: string;
  interwarName: string;
  modernName: string;
  icon: string;
  troops: number;
  composition: {
    infantry: number;
    armor: number;
    airDrone: number;
  };
  costGold: number;
  musterDays: number;
  tagline: string;
}

export const MERCENARY_COMPANIES: ReadonlyArray<MercenaryCompanyDef> = [
  {
    id: 'merc_vanguard',
    name: 'Sınır Akıncı & Öncü Bölüğü',
    historicalName: 'Rumeli Akıncı & Azeb Bölüğü',
    interwarName: 'Gönüllü Sınır Müfrezesi',
    modernName: 'Taktik Sınır Güvenlik Grubu',
    icon: '⚔️',
    troops: 2500,
    composition: { infantry: 1900, armor: 600, airDrone: 0 },
    costGold: 1150,
    musterDays: 2,
    tagline: 'İnsan gücü harcamadan kısa sürede (2 gün) cepheye toplanan vurucu birlik.',
  },
  {
    id: 'merc_pikemen',
    name: 'Zırhlı Mızraklı & Tüfekçi Alayı',
    historicalName: 'İsviçre Mızraklı & Ceneviz Arbalet Alayı',
    interwarName: 'Motorize & Zırhlı Gönüllü Tugayı',
    modernName: 'Zırhlı Mekanize Paralı Tugay',
    icon: '🛡️',
    troops: 5000,
    composition: { infantry: 3400, armor: 1200, airDrone: 400 },
    costGold: 2200,
    musterDays: 3,
    tagline: 'Yüksek savunma ve cephe yarma gücüne sahip profesyonel kiralık alay (3 gün).',
  },
  {
    id: 'merc_siege_corps',
    name: 'Büyük Kuşatma & Topçu Ordusu',
    historicalName: 'Macar & Venedik Kuşatma Topçu Kolordusu',
    interwarName: 'Ağır Obüs & İstihkâm Kolordusu',
    modernName: 'Ağır Topçu & SİHA Destekli Özel Kolordu',
    icon: '💣',
    troops: 9000,
    composition: { infantry: 5200, armor: 2200, airDrone: 1600 },
    costGold: 3900,
    musterDays: 4,
    tagline: 'Kaleleri yıkmak için kiralanan ağır paralı kolordu (4 gün toplanma).',
  },
];

export function getMercenaryCompanyDisplayName(
  company: MercenaryCompanyDef,
  gameMode: GameModeId | string = 'EMPIRES_1440'
): string {
  if (gameMode === 'EMPIRES_1440' || gameMode === 'EMPIRES_1512' || gameMode === 'EMPIRES_1683') {
    return company.historicalName;
  }
  if (gameMode === 'SICK_MAN_1876' || gameMode === 'WW2_1934') {
    return company.interwarName;
  }
  return company.modernName;
}

export function calculateMercenaryGoldCostForTroops(
  company: { troops: number; costGold: number; composition?: { infantry: number; armor: number; airDrone: number } },
  requestedTroops: number,
  warExhaustion: number = 0
): number {
  const safeTroops = Math.max(500, Math.round(requestedTroops));
  const unitRatio = safeTroops / Math.max(1, company.troops);
  const warEx = Math.max(0, Math.min(100, warExhaustion));
  // Mercenaries bypass manpower, so compare like-for-like unit compositions
  // against normal base recruitment and charge at least a 25% premium.
  const c = company.composition;
  const compositionBase = c
    ? (c.infantry * RECRUIT_GOLD_PER_1K.infantry +
        c.armor * RECRUIT_GOLD_PER_1K.armor +
        c.airDrone * RECRUIT_GOLD_PER_1K.airDrone) / 1000
    : company.troops * RECRUIT_GOLD_PER_1K.infantry / 1000;
  return Math.max(
    80,
    Math.ceil(Math.max(company.costGold, compositionBase * 1.25) * unitRatio * (1 + warEx * 0.008))
  );
}

export function hireMercenaryDomain(params: {
  territoryId: string;
  companyId: string;
  customTroops?: number;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  playerNationId: string;
  gameMode?: GameModeId;
  tick?: number;
}): EmpireActionPatch {
  const {
    territoryId,
    companyId,
    customTroops,
    territories,
    nations,
    playerNationId,
    gameMode = 'EMPIRES_1440',
    tick = 0,
  } = params;
  const t = territories[territoryId];
  const p = nations[playerNationId];
  const company = MERCENARY_COMPANIES.find((c) => c.id === companyId);
  if (!t || !p || !company || t.ownerId !== playerNationId) return {};
  if (t.isOccupied) {
    return {
      toastMessage: `${t.name} geçici savaş işgalinde! Barış antlaşması imzalanmadan bu şehirde paralı asker toplanamaz.`,
    };
  }

  const desiredTroops =
    typeof customTroops === 'number' && Number.isFinite(customTroops) && customTroops > 0
      ? Math.max(500, Math.min(100_000, Math.round(customTroops / 100) * 100))
      : company.troops;
  const scaleRatio = desiredTroops / Math.max(1, company.troops);
  const finalCost = calculateMercenaryGoldCostForTroops(
    company,
    desiredTroops,
    p.warExhaustion || 0
  );

  if (p.treasury < finalCost) {
    return {
      toastMessage: `Paralı asker kiralamak için yeterli altın yok! (${finalCost.toLocaleString('tr-TR')} Altın gerekli)`,
    };
  }

  const displayName = getMercenaryCompanyDisplayName(company, gameMode);
  const hearthLvl = t.buildings?.armyHearth || 0;
  const scaledMusterBase = Math.max(2, Math.round(company.musterDays * Math.pow(scaleRatio, 0.55)));
  const totalDays = Math.max(
    1,
    Math.round(scaledMusterBase * (1 - Math.min(0.5, hearthLvl * 0.12)))
  );

  const rawInf = Math.round(company.composition.infantry * scaleRatio);
  const rawArm = Math.round(company.composition.armor * scaleRatio);
  const rawAir = Math.max(0, desiredTroops - rawInf - rawArm);

  const queuedItem: QueuedArmyRecruitment = {
    id: `mercq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    unitMode: 'MIXED',
    troops: desiredTroops,
    units: {
      infantry: rawInf,
      armor: rawArm,
      airDrone: rawAir,
    },
    label: displayName,
    startedTick: tick,
    progressDays: 0,
    totalDays,
  };

  return {
    nations: {
      ...nations,
      [playerNationId]: {
        ...p,
        treasury: p.treasury - finalCost,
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
      troopsAdded: desiredTroops,
      goldSpent: finalCost,
      label: `${t.name}: +${desiredTroops.toLocaleString('tr-TR')} (${totalDays}g)`,
      timestamp: Date.now(),
    },
    soundCue: 'warHorn',
    toastMessage: `${t.name}: +${desiredTroops.toLocaleString('tr-TR')} ${displayName} kiralandı — ${totalDays} günde toplanacak (-${finalCost.toLocaleString('tr-TR')} Altın, 0 İG).`,
  };
}

export function recruitOrAssignGeneralDomain(params: {
  generalId: string;
  nations: Record<string, Nation>;
  playerNationId: string;
}): EmpireActionPatch {
  const { generalId, nations, playerNationId } = params;
  const p = nations[playerNationId];
  const cmd = COMMANDERS.find((c) => c.id === generalId);
  if (!p || !cmd) return {};

  if (p.recruitedGeneralIds?.includes(generalId)) {
    return {
      nations: {
        ...nations,
        [playerNationId]: { ...p, activeGeneralId: generalId },
      },
      soundCue: 'treaty',
      toastMessage: `${cmd.name} Başkomutan olarak göreve atandı.`,
    };
  }

  if (p.treasury < cmd.costGold) {
    return {
      toastMessage: `Komutan ataması için ${cmd.costGold} Altın gerekli.`,
    };
  }

  return {
    nations: {
      ...nations,
      [playerNationId]: {
        ...p,
        treasury: p.treasury - cmd.costGold,
        recruitedGeneralIds: [...(p.recruitedGeneralIds || []), generalId],
        activeGeneralId: generalId,
      },
    },
    soundCue: 'treaty',
    toastMessage: `${cmd.name} Kurmay Heyetine katıldı ve Başkomutan olarak atandı!`,
  };
}

export function modernizeNationalArmyDomain(params: {
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  movements: ArmyMovement[];
  playerNationId: string;
  gameMode: GameModeId;
  tick: number;
  newsEvents: WorldNewsEvent[];
}): EmpireActionPatch {
  const {
    nations,
    territories,
    relations,
    movements,
    playerNationId,
    gameMode,
    tick,
    newsEvents,
  } = params;
  const playerNation = nations[playerNationId];
  if (!playerNation) return {};

  const unlockedTier = getNationUnlockedMilTier(playerNation);
  const currentTier = getNationModernizedTier(playerNation);
  if (unlockedTier <= currentTier) {
    return {
      toastMessage:
        'Ordularınız zaten mevcut en yüksek askeri teknolojinizle donatılmış durumda!',
    };
  }

  const econ = calculateNationEconomy(
    playerNation,
    territories,
    nations,
    relations,
    movements
  );
  const cost = calculateArmyModernizationCost(
    playerNation,
    econ.totalGarrison
  );
  if (playerNation.treasury < cost) {
    return {
      toastMessage: `Ulusal Ordu Modernizasyonu için ${cost} Altın gerekli (Mevcut: ${playerNation.treasury} Altın).`,
    };
  }

  const nextGen = getArmyGenerationInfo(gameMode, unlockedTier);

  const modernizedPlayerNation = {
    ...playerNation,
    modernizedArmyTier: unlockedTier,
  };
  const nextTerrs = { ...territories };
  Object.keys(nextTerrs).forEach((tId) => {
    const terr = nextTerrs[tId];
    if (!terr || terr.ownerId !== playerNationId) return;
    const inf = terr.units?.infantry || 0;
    const shiftToHeavy = Math.floor(inf * 0.12);
    const addArmor = Math.floor(shiftToHeavy * 0.65);
    const addAirArtillery = shiftToHeavy - addArmor;
    nextTerrs[tId] = {
      ...terr,
      units: {
        ...terr.units,
        infantry: Math.max(0, inf - shiftToHeavy),
        armor: (terr.units?.armor || 0) + addArmor,
        airDrone: (terr.units?.airDrone || 0) + addAirArtillery,
      },
      recruitmentQueue: refreshQueuedRecruitmentLabelsForTier(
        terr.recruitmentQueue,
        modernizedPlayerNation,
        gameMode
      ),
    };
  });

  return {
    nations: {
      ...nations,
      [playerNationId]: {
        ...playerNation,
        treasury: playerNation.treasury - cost,
        modernizedArmyTier: unlockedTier,
      },
    },
    territories: nextTerrs,
    newsEvents: [
      {
        id: `news_${Date.now()}_mod`,
        tick,
        dateStr: formatGameDate(tick, gameMode),
        title: `${playerNation.name} Orduları ${nextGen.generationLabel} Seviyesine Modernize Edildi`,
        description: `Tüm tümen ve garnizonlar ${nextGen.eraTitle} teçhizatına (${nextGen.infantryShort}, ${nextGen.armorShort}, ${nextGen.airArtilleryShort}) yükseltildi (+%${nextGen.combatBonusPct} Harp Gücü).`,
        type: 'REFORM',
      },
      ...newsEvents.slice(0, 39),
    ],
    soundCue: 'treaty',
    toastMessage: `Tüm ordular ${nextGen.generationLabel} (${nextGen.eraTitle}) seviyesine güncellendi! (+%${nextGen.combatBonusPct} Güç)`,
  };
}
