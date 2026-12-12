import {
  BuildingType,
  Nation,
  Territory,
} from '../../../types/game';
import { BUILDINGS } from '../../../data/world2026Data';
import {
  canAddBuildingToProvinceSlot,
  computeNationConstructionCapacity,
  getBuildingLevelTechRequirement,
  getEffectiveBuildingMaxLevel,
} from '../../energyAndConstructionEngine';
import { EmpireActionPatch } from '../empireActionTypes';

export type SpecialtyProductionId =
  | 'AUTO_NATURAL'
  | 'SIGIR_FARM'
  | 'PAMUK_FIELD'
  | 'KERESTE_MILL'
  | 'TAHIL_GRANARY'
  | 'DEMIR_FOUNDRY'
  | 'ALTIN_MINT'
  | 'PETROL_REFINERY'
  | 'DOGALGAZ_PLANT'
  | 'TICARET_PORT'
  | 'FINANS_EXCHANGE'
  | 'YARI_ILETKEN_FAB'
  | 'NADIR_TOPRAK_MINE'
  | 'KOMUR_MINE'
  | 'BAKIR_SMELTER'
  | 'IPEK_CARAVANSERAI'
  | 'ZEYTIN_ORCHARD'
  | 'BALIK_FISHERY'
  | 'MERMER_QUARRY';

export interface SpecialtyProductionOption {
  id: Exclude<SpecialtyProductionId, 'AUTO_NATURAL'>;
  name: string;
  shortName: string;
  icon: string;
  resource: Territory['resource'];
  buildingBoost: BuildingType;
  costGold: number;
  gdpBonus: number;
  buildDays: number;
  description: string;
}

export const SPECIALTY_PRODUCTION_OPTIONS: ReadonlyArray<SpecialtyProductionOption> = [
  {
    id: 'SIGIR_FARM',
    name: 'İnek & Sığır Çiftliği',
    shortName: 'İnek Çiftliği',
    icon: '🐄',
    resource: 'SIGIR',
    buildingBoost: 'supplyDepot',
    costGold: 300,
    gdpBonus: 14,
    buildDays: 115,
    description: '+1 İkmal/Mera seviyesi ve +14 üretim kazandırır (115 gün).',
  },
  {
    id: 'PAMUK_FIELD',
    name: 'Pamuk Tarlası & Dokuma',
    shortName: 'Pamuk Tarlası',
    icon: '🌿',
    resource: 'PAMUK',
    buildingBoost: 'factory',
    costGold: 330,
    gdpBonus: 18,
    buildDays: 135,
    description: '+1 İmalat/Dokuma seviyesi ve +18 üretim kazandırır (135 gün).',
  },
  {
    id: 'KERESTE_MILL',
    name: 'Kereste & Odun Ocağı',
    shortName: 'Kereste Ocağı',
    icon: '🪵',
    resource: 'KERESTE',
    buildingBoost: 'factory',
    costGold: 290,
    gdpBonus: 15,
    buildDays: 120,
    description: '+1 Atölye seviyesi ve +15 üretim kazandırır (120 gün).',
  },
  {
    id: 'TAHIL_GRANARY',
    name: 'Tahıl Tarlası & Sulama',
    shortName: 'Tahıl Tarlası',
    icon: '🌾',
    resource: 'TAHIL',
    buildingBoost: 'supplyDepot',
    costGold: 270,
    gdpBonus: 13,
    buildDays: 110,
    description: '+1 Erzak/İkmal seviyesi ve +13 üretim kazandırır (110 gün).',
  },
  {
    id: 'DEMIR_FOUNDRY',
    name: 'Demir & Çelik Dökümhanesi',
    shortName: 'Demir Ocağı',
    icon: '⛏',
    resource: 'DEMIR_CELIK',
    buildingBoost: 'factory',
    costGold: 360,
    gdpBonus: 20,
    buildDays: 145,
    description: '+1 Dökümhane/Sanayi seviyesi ve +20 üretim kazandırır (145 gün).',
  },
  {
    id: 'ALTIN_MINT',
    name: 'Altın Madeni & Darphane',
    shortName: 'Altın Ocağı',
    icon: '🪙',
    resource: 'ALTIN',
    buildingBoost: 'tradeHub',
    costGold: 380,
    gdpBonus: 22,
    buildDays: 160,
    description: '+1 Ticaret/Darphane seviyesi ve +22 üretim kazandırır (160 gün).',
  },
  {
    id: 'PETROL_REFINERY',
    name: 'Petrol & Enerji Rafinerisi',
    shortName: 'Rafineri',
    icon: '🛢',
    resource: 'PETROL',
    buildingBoost: 'factory',
    costGold: 410,
    gdpBonus: 25,
    buildDays: 175,
    description: '+1 Sanayi seviyesi ve +25 üretim kazandırır (175 gün).',
  },
  {
    id: 'DOGALGAZ_PLANT',
    name: 'Doğalgaz & Enerji Santrali',
    shortName: 'Doğalgaz Tesisi',
    icon: '🔥',
    resource: 'DOGALGAZ',
    buildingBoost: 'factory',
    costGold: 390,
    gdpBonus: 23,
    buildDays: 160,
    description: '+1 Sanayi seviyesi ve +23 üretim kazandırır (160 gün).',
  },
  {
    id: 'TICARET_PORT',
    name: 'Ticaret Limanı & Kervansaray',
    shortName: 'Ticaret Limanı',
    icon: '⚓',
    resource: 'TICARET_BOGAZI',
    buildingBoost: 'tradeHub',
    costGold: 365,
    gdpBonus: 21,
    buildDays: 150,
    description: '+1 Kervansaray/Liman seviyesi ve +21 üretim kazandırır (150 gün).',
  },
  {
    id: 'FINANS_EXCHANGE',
    name: 'Bedesten & Finans Merkezi',
    shortName: 'Bedesten / Finans',
    icon: '🏛️',
    resource: 'FINANS_MERKEZI',
    buildingBoost: 'tradeHub',
    costGold: 375,
    gdpBonus: 22,
    buildDays: 150,
    description: '+1 Bedesten/Finans seviyesi ve +22 üretim kazandırır (150 gün).',
  },
  {
    id: 'YARI_ILETKEN_FAB',
    name: 'İleri Teknoloji & Zanaat Külliyesi',
    shortName: 'Zanaat Külliyesi',
    icon: '🔬',
    resource: 'YARI_ILETKEN',
    buildingBoost: 'university',
    costGold: 400,
    gdpBonus: 24,
    buildDays: 175,
    description: '+1 Akademi/Ar-Ge seviyesi ve +24 üretim kazandırır (175 gün).',
  },
  {
    id: 'NADIR_TOPRAK_MINE',
    name: 'Nadir Maden & Cevher İşletmesi',
    shortName: 'Cevher Ocağı',
    icon: '💎',
    resource: 'NADIR_TOPRAK',
    buildingBoost: 'factory',
    costGold: 400,
    gdpBonus: 23,
    buildDays: 165,
    description: '+1 Cevher/Sanayi seviyesi ve +23 üretim kazandırır (165 gün).',
  },
  {
    id: 'KOMUR_MINE',
    name: 'Kömür Madeni & Kok Fırını',
    shortName: 'Kömür Ocağı',
    icon: '🪨',
    resource: 'KOMUR',
    buildingBoost: 'factory',
    costGold: 340,
    gdpBonus: 20,
    buildDays: 140,
    description: '+1 Üretim Fabrikası seviyesi ve +20 üretim kazandırır (140 gün).',
  },
  {
    id: 'BAKIR_SMELTER',
    name: 'Bakır Madeni & Tunç İzabehanesi',
    shortName: 'Bakır İzabehanesi',
    icon: '🥉',
    resource: 'BAKIR',
    buildingBoost: 'artilleryFoundry',
    costGold: 350,
    gdpBonus: 19,
    buildDays: 145,
    description: '+1 Tophane/İmalat seviyesi ve +19 üretim kazandırır (145 gün).',
  },
  {
    id: 'IPEK_CARAVANSERAI',
    name: 'İpek Dokuma Hanı & Baharat Çarşısı',
    shortName: 'İpek Hanı',
    icon: '🧣',
    resource: 'IPEK_BAHARAT',
    buildingBoost: 'tradeHub',
    costGold: 375,
    gdpBonus: 22,
    buildDays: 150,
    description: '+1 Ticaret Merkezi seviyesi ve +22 üretim kazandırır (150 gün).',
  },
  {
    id: 'ZEYTIN_ORCHARD',
    name: 'Zeytinlik, Bağ & Yağhane Tesisi',
    shortName: 'Zeytin Yağhanesi',
    icon: '🫒',
    resource: 'ZEYTIN_MEYVE',
    buildingBoost: 'granary',
    costGold: 295,
    gdpBonus: 16,
    buildDays: 120,
    description: '+1 Tahıl/Ziraat seviyesi ve +16 üretim kazandırır (120 gün).',
  },
  {
    id: 'BALIK_FISHERY',
    name: 'Balıkçı Limanı & Tuzlama İskelesi',
    shortName: 'Balıkçı İskelesi',
    icon: '🐟',
    resource: 'BALIK_DENIZ',
    buildingBoost: 'granary',
    costGold: 285,
    gdpBonus: 15,
    buildDays: 115,
    description: '+1 Gıda/Erzak seviyesi ve +15 üretim kazandırır (115 gün).',
  },
  {
    id: 'MERMER_QUARRY',
    name: 'Mermer & Mimari Taş Ocağı',
    shortName: 'Mermer Ocağı',
    icon: '🏛️',
    resource: 'MERMER_TAS',
    buildingBoost: 'monument',
    costGold: 325,
    gdpBonus: 18,
    buildDays: 135,
    description: '+1 Anıt/Mimari seviyesi ve +18 üretim kazandırır (135 gün).',
  },
];

export function getSpecialtyOptionForResource(
  resource: Territory['resource']
): SpecialtyProductionOption {
  return (
    SPECIALTY_PRODUCTION_OPTIONS.find((o) => o.resource === resource) ||
    SPECIALTY_PRODUCTION_OPTIONS[3]
  );
}

export function getSpecialtyTerritoryEligibility(
  territory: Territory,
  option: SpecialtyProductionOption,
  nation?: Pick<Nation, 'capitalInvestmentTier'> | null
): { eligible: boolean; reason: 'OK' | 'MAXED' | 'IN_PROGRESS'; currentLvl: number; maxLvl: number } {
  const bDef = BUILDINGS.find((b) => b.id === option.buildingBoost);
  const maxLvl = getEffectiveBuildingMaxLevel(bDef || option.buildingBoost, nation);
  const currentLvl = territory.buildings?.[option.buildingBoost] || 0;
  const queue = territory.constructionQueue || [];
  const hasQueuedSame = queue.some((q) => q.building === option.buildingBoost);

  if (currentLvl >= maxLvl) {
    return { eligible: false, reason: 'MAXED', currentLvl, maxLvl };
  }
  if (hasQueuedSame) {
    return { eligible: false, reason: 'IN_PROGRESS', currentLvl, maxLvl };
  }
  return { eligible: true, reason: 'OK', currentLvl, maxLvl };
}

export function investSpecialtyProductionDomain(params: {
  territoryIds: string[];
  specialtyId: SpecialtyProductionId;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  playerNationId: string;
}): EmpireActionPatch {
  const { territoryIds, specialtyId, territories, nations, playerNationId } = params;
  const p = nations[playerNationId];
  if (!p) return {};

  const validTerrs = Array.from(new Set(territoryIds))
    .map((id) => territories[id])
    .filter((t): t is Territory =>
      Boolean(t && t.ownerId === playerNationId && !t.isOccupied)
    );

  if (validTerrs.length === 0) {
    return {
      toastMessage: 'Önce haritadan yatırım yapılacak kendi şehirlerinizi seçin.',
    };
  }

  let candidateEntries: { territory: Territory; option: SpecialtyProductionOption }[] = [];

  if (specialtyId === 'AUTO_NATURAL') {
    candidateEntries = validTerrs.map((t) => ({
      territory: t,
      option: getSpecialtyOptionForResource(t.resource),
    }));
  } else {
    const opt = SPECIALTY_PRODUCTION_OPTIONS.find((o) => o.id === specialtyId);
    if (!opt) return {};
    const matchingTerrs = validTerrs.filter((t) => t.resource === opt.resource);
    if (matchingTerrs.length === 0) {
      return {
        toastMessage: `Seçili şehirlerde ${opt.shortName} doğal kaynağı bulunmuyor! Yalnızca şehirde var olan kaynaklara yatırım yapılabilir.`,
      };
    }
    candidateEntries = matchingTerrs.map((t) => ({
      territory: t,
      option: opt,
    }));
  }

  const constructionCap = computeNationConstructionCapacity(p, territories);
  if (constructionCap.remainingSlots <= 0) {
    return {
      toastMessage: `Ulusal şantiye kapasitesi dolu (${constructionCap.activeCount}/${constructionCap.maxConcurrent})! Mevcut inşaatların bitmesini bekleyin veya Ekonomi/İdare teknolojileriyle kapasiteyi büyütün.`,
    };
  }

  const targetEntries: {
    territory: Territory;
    option: SpecialtyProductionOption;
    targetLevel: number;
  }[] = [];
  let maxedSkipCount = 0;
  let queuedSkipCount = 0;
  let slotSkipCount = 0;
  let techSkipCount = 0;
  let capSkipCount = 0;

  for (const entry of candidateEntries) {
    const check = getSpecialtyTerritoryEligibility(entry.territory, entry.option, p);
    if (!check.eligible) {
      if (check.reason === 'MAXED') maxedSkipCount += 1;
      else queuedSkipCount += 1;
      continue;
    }
    const nextLvl = Math.min(check.maxLvl, check.currentLvl + 1);
    const reqLvlTech = getBuildingLevelTechRequirement(entry.option.buildingBoost, nextLvl);
    if (reqLvlTech && !(p.unlockedTechs || []).includes(reqLvlTech)) {
      techSkipCount += 1;
      continue;
    }
    const slotCheck = canAddBuildingToProvinceSlot(
      entry.territory,
      entry.option.buildingBoost,
      p
    );
    if (!slotCheck.allowed) {
      slotSkipCount += 1;
      continue;
    }
    if (targetEntries.length >= constructionCap.remainingSlots) {
      capSkipCount += 1;
      continue;
    }
    targetEntries.push({
      ...entry,
      targetLevel: nextLvl,
    });
  }

  if (targetEntries.length === 0) {
    if (techSkipCount > 0) {
      return {
        toastMessage: 'Bu tesisin üst seviyesi için ilgili Ekonomi/Bilim teknolojisini araştırmalısınız.',
      };
    }
    if (slotSkipCount > 0) {
      return {
        toastMessage: 'Seçili şehirlerde yeni bina türü için boş şehir slotu kalmadı.',
      };
    }
    if (maxedSkipCount > 0 && queuedSkipCount === 0) {
      return {
        toastMessage: 'Seçili şehirlerdeki bu tesis türü azami seviyeye (5/5) ulaştı! Daha fazla inşa edilemez.',
      };
    }
    if (queuedSkipCount > 0 && maxedSkipCount === 0) {
      return {
        toastMessage: 'Seçili şehirlerde bu tesisin inşaatı zaten devam ediyor!',
      };
    }
    return {
      toastMessage: 'Seçili şehirler bu tesis için azami seviyede veya inşaatı sürüyor.',
    };
  }

  const totalCost = targetEntries.reduce((sum, e) => sum + e.option.costGold, 0);
  if (p.treasury < totalCost) {
    return {
      toastMessage: `Yetersiz hazine! ${targetEntries.length} şehirde kaynak yatırımı için ${totalCost.toLocaleString('tr-TR')} Altın gerekli (Mevcut: ${Math.floor(p.treasury).toLocaleString('tr-TR')}).`,
    };
  }

  const nextTerritories = { ...territories };
  const stamp = Date.now();

  targetEntries.forEach(({ territory: t, option: opt, targetLevel }, idx) => {
    const existingQueue = t.constructionQueue || [];
    nextTerritories[t.id] = {
      ...t,
      resource: t.resource,
      constructionQueue: [
        ...existingQueue,
        {
          id: `${t.id}-spec-${opt.id}-${stamp}-${idx}`,
          building: opt.buildingBoost,
          targetLevel,
          progressDays: 0,
          totalDays: opt.buildDays,
          goldCost: opt.costGold,
          gdpBonus: opt.gdpBonus,
          specialtyName: opt.shortName,
        },
      ],
    };
  });

  const cityNames =
    targetEntries.length <= 2
      ? targetEntries.map((e) => e.territory.name).join(', ')
      : `${targetEntries.slice(0, 2).map((e) => e.territory.name).join(', ')} +${targetEntries.length - 2} şehir`;

  const firstOpt = targetEntries[0].option;
  const minDays = Math.min(...targetEntries.map((e) => e.option.buildDays));
  const maxDays = Math.max(...targetEntries.map((e) => e.option.buildDays));
  const daysText = minDays === maxDays ? `${minDays} gün` : `${minDays}–${maxDays} gün`;
  const label =
    specialtyId === 'AUTO_NATURAL' && targetEntries.length > 1
      ? 'Doğal Kaynak Tesisleri'
      : firstOpt.name;

  const skippedTotal =
    maxedSkipCount + queuedSkipCount + slotSkipCount + techSkipCount + capSkipCount;
  const skipSuffix =
    capSkipCount > 0
      ? ` (şantiye limiti ${constructionCap.maxConcurrent} nedeniyle ${capSkipCount} şehir bekledi)`
      : skippedTotal > 0
      ? ` (${skippedTotal} şehir sınır/inşaat nedeniyle atlandı)`
      : '';

  return {
    nations: {
      ...nations,
      [playerNationId]: {
        ...p,
        treasury: p.treasury - totalCost,
      },
    },
    territories: nextTerritories,
    soundCue: 'build',
    toastMessage: `${cityNames}: ${label} inşaatı başlatıldı (${daysText} · -${totalCost.toLocaleString('tr-TR')} Altın).${skipSuffix}`,
  };
}
