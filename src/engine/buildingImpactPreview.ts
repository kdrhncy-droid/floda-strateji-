import type { BuildingType, Nation, Territory } from '../types/game';
import { calculateProvinceDevelopment } from './core/provinceDevelopmentCalc';
import {
  BUILDING_MAINTENANCE_GOLD_PER_LEVEL,
  getEffectiveMaintenanceLevelWeight,
} from './simulationEngine';
import { getFactoryNextLevelMonthlyDelta } from './militaryFactoryEconomy';

/** Immediate hypothetical local development after completion, with all other inputs unchanged.
 * This is not national income: assimilation, taxes, maintenance, blockades and other effects
 * are applied elsewhere. Queued construction or future changes may alter the result.
 */
export function previewLocalBuildingImpact(
  territory: Territory,
  nation: Pick<Nation, 'unlockedTechs' | 'enactedReforms' | 'budget'>,
  building: BuildingType,
  extraBaseGdp = 0,
) {
  const before = calculateProvinceDevelopment(territory, nation);
  const after = calculateProvinceDevelopment(
    {
      ...territory,
      baseGdp:
        extraBaseGdp > 0
          ? Math.round((territory.baseGdp || 40) + extraBaseGdp)
          : territory.baseGdp,
      buildings: {
        ...territory.buildings,
        [building]: (territory.buildings[building] || 0) + 1,
      },
    },
    nation,
  );
  return { before, after };
}

export interface BuildingConcreteImpactPreview {
  energyDelta: number;
  maintenanceGold: number;
  gdpDelta: number;
  beforeGdp: number;
  afterGdp: number;
  beforeMult: number;
  afterMult: number;
  summaryText: string;
}

/**
 * Returns crystal-clear, player-facing concrete effects for constructing +1 level of a building
 * in a specific territory (energy balance, maintenance cost, and primary domain yield).
 */
export function previewBuildingConcreteImpact(
  territory: Territory,
  nation: Pick<Nation, 'unlockedTechs' | 'enactedReforms' | 'budget'>,
  building: BuildingType,
  extraBaseGdp = 0,
): BuildingConcreteImpactPreview {
  const { before, after } = previewLocalBuildingImpact(
    territory,
    nation,
    building,
    extraBaseGdp,
  );
  const gdpDelta = Number((after.effectiveDailyGdp - before.effectiveDailyGdp).toFixed(1));
  const curLvl = Math.max(0, Math.floor(territory.buildings[building] || 0));
  const marginalWeight =
    getEffectiveMaintenanceLevelWeight(curLvl + 1) -
    getEffectiveMaintenanceLevelWeight(curLvl);
  const maintenanceGold = Number(
    ((BUILDING_MAINTENANCE_GOLD_PER_LEVEL[building] ?? 0.5) * marginalWeight).toFixed(2)
  );
  const monthlyMaintenanceGold = Math.max(1, Math.round(maintenanceGold * 30));
  const energyDelta = 0;

  const fmt1 = (n: number) =>
    n.toLocaleString('tr-TR', { minimumFractionDigits: 0, maximumFractionDigits: 1 });
  const fmtInt = (n: number) => n.toLocaleString('tr-TR');

  let summaryText = '';
  switch (building) {
    case 'weaponsFactory': {
      const gain = getFactoryNextLevelMonthlyDelta(curLvl);
      summaryText = `+${gain}/ay Silah Teçhizatı · Bakım -${fmtInt(monthlyMaintenanceGold)} A/ay`;
      break;
    }
    case 'tankFactory': {
      const gain = getFactoryNextLevelMonthlyDelta(curLvl);
      summaryText = `+${gain}/ay Tank Parçası · Bakım -${fmtInt(monthlyMaintenanceGold)} A/ay`;
      break;
    }
    case 'oilRefinery': {
      const gain = getFactoryNextLevelMonthlyDelta(curLvl);
      summaryText = `+${gain}/ay Petrol · Bakım -${fmtInt(monthlyMaintenanceGold)} A/ay`;
      break;
    }
    case 'shipyard': {
      const gain = getFactoryNextLevelMonthlyDelta(curLvl);
      summaryText = `+${gain}/ay Deniz Parçası · +%18 Deniz Ticareti · Bakım -${fmtInt(monthlyMaintenanceGold)} A/ay`;
      break;
    }
    case 'airDefenseComplex': {
      summaryText = `+%22 Savunma · -%5 Savunma Zayiatı · Bakım -${fmtInt(monthlyMaintenanceGold)} A/ay`;
      break;
    }
    case 'militaryAcademy': {
      summaryText = `+%6 Muharebe · +%20 Asker Havuzu · -%6 Bakım`;
      break;
    }
    case 'industrialComplex': {
      summaryText = `+%16 Üretim · +%15 Bilim · Bakım -${fmtInt(monthlyMaintenanceGold)} A/ay`;
      break;
    }
    case 'centralBankBranch': {
      summaryText = `+%20 Yerel Vergi · +%10 Ticaret · Bakım -${fmtInt(monthlyMaintenanceGold)} A/ay`;
      break;
    }
    case 'researchCenter': {
      summaryText = `+%30 Bilim · +%12 Miras · Bakım -${fmtInt(monthlyMaintenanceGold)} A/ay`;
      break;
    }
    case 'diplomaticEmbassy': {
      summaryText = `+%14 Miras · -%10 İdare Gideri · Bakım -${fmtInt(monthlyMaintenanceGold)} A/ay`;
      break;
    }
    case 'hospital': {
      summaryText = `+%15 Nüfus Artışı · +%10 İnsan Gücü · -%11 Kayıp · Bakım -${fmtInt(monthlyMaintenanceGold)} A/ay`;
      break;
    }
    case 'policeStation': {
      summaryText = `Suç ↓ · -0,24 Huzursuzluk/Gün · Bakım -${fmtInt(monthlyMaintenanceGold)} A/ay`;
      break;
    }
    case 'barracks': {
      summaryText = `+%15 İnsan Gücü · +%18 Asker Havuzu · Bakım -${fmtInt(monthlyMaintenanceGold)} A/ay`;
      break;
    }
    case 'armyHearth': {
      summaryText = `-%12 Ordu Bakımı · -%15 Eğitim Süresi · Bakım -${fmtInt(monthlyMaintenanceGold)} A/ay`;
      break;
    }
    case 'fortress': {
      summaryText = `+%16 Şehir Savunması · +%20 Kuşatma Direnci · Bakım -${fmtInt(monthlyMaintenanceGold)} A/ay`;
      break;
    }
    case 'artilleryFoundry': {
      summaryText = `+%14 Topçu & Kuşatma · +%10 Üretim · Bakım -${fmtInt(monthlyMaintenanceGold)} A/ay`;
      break;
    }
    case 'supplyDepot': {
      summaryText = `+%18 İkmal Kapasitesi · +%15 Kuşatma Dayanımı · Bakım -${fmtInt(monthlyMaintenanceGold)} A/ay`;
      break;
    }
    case 'school': {
      summaryText = `+%10 Bilim · +%5 Kalkınma · Bakım -${fmtInt(monthlyMaintenanceGold)} A/ay`;
      break;
    }
    case 'highSchool': {
      summaryText = `+%16 Bilim · +%8 Üretim · Bakım -${fmtInt(monthlyMaintenanceGold)} A/ay`;
      break;
    }
    case 'university': {
      summaryText = `+%24 Bilim · +0,75 Maks Tek. Tavanı · Bakım -${fmtInt(monthlyMaintenanceGold)} A/ay`;
      break;
    }
    case 'observatory': {
      summaryText = `+%22 Bilim · +%8 Kalkınma · Bakım -${fmtInt(monthlyMaintenanceGold)} A/ay`;
      break;
    }
    case 'courthouse': {
      summaryText = `-%12 İdare Gideri · -0,20 Huzursuzluk/Gün · Bakım -${fmtInt(monthlyMaintenanceGold)} A/ay`;
      break;
    }
    case 'monument': {
      summaryText = `+%10 Medeniyet Mirası · Bakım -${fmtInt(monthlyMaintenanceGold)} A/ay`;
      break;
    }
    case 'nationalMuseum': {
      summaryText = `+%22 Miras · +%10 Bilim · Bakım -${fmtInt(monthlyMaintenanceGold)} A/ay`;
      break;
    }
    case 'capitalPalace': {
      summaryText = `+%25 Miras · -%15 İdare Gideri · Bakım -${fmtInt(monthlyMaintenanceGold)} A/ay`;
      break;
    }
    case 'granary': {
      summaryText = `+%12 Nüfus · +%10 İnsan Gücü · Bakım -${fmtInt(monthlyMaintenanceGold)} A/ay`;
      break;
    }
    default: {
      summaryText = `Üretim +${fmt1(gdpDelta)} · Bakım -${fmtInt(monthlyMaintenanceGold)} A/ay`;
      break;
    }
  }

  return {
    energyDelta,
    maintenanceGold,
    gdpDelta,
    beforeGdp: before.effectiveDailyGdp,
    afterGdp: after.effectiveDailyGdp,
    beforeMult: before.buildingInvestmentMult,
    afterMult: after.buildingInvestmentMult,
    summaryText,
  };
}

/** Concise percentage-based benefits shown vertically on each construction card. */
export const BUILDING_CLEAR_HIGHLIGHTS: Record<BuildingType, string[]> = {
  powerPlant: ['Eski Yapı'],
  fusionReactor: ['Eski Yapı'],
  factory: ['+%11 Şehir Üretimi', '+%10 Ordu Teçhizatı'],
  industrialComplex: ['+%16 Şehir Üretimi', '+%15 Bilim Üretimi', '+%14 Ordu Teçhizatı'],
  mint: ['+%13 Vergi Geliri'],
  centralBankBranch: ['+%20 Vergi Geliri', '+%10 Ticaret Geliri'],
  tradeHub: ['+%17 Ticaret Geliri'],
  granary: ['+%12 Nüfus Artışı', '+%10 İnsan Gücü'],
  roadNetwork: ['+%12 Yürüyüş Hızı', '+%10 Ticaret Geliri', '+%12 İkmal Kapasitesi'],
  barracks: ['+%15 İnsan Gücü', '+%18 Asker Havuzu'],
  armyHearth: ['-%12 Ordu Bakımı', '-%15 Eğitim Süresi'],
  supplyDepot: ['+%18 İkmal Kapasitesi', '+%15 Kuşatma Dayanımı'],
  fortress: ['+%16 Şehir Savunması', '+%20 Kuşatma Direnci'],
  artilleryFoundry: ['+%14 Topçu & Kuşatma', '+%10 Şehir Üretimi'],
  shipyard: ['+10/+20/+35/ay Deniz Parçası', 'Sadece kıyı eyaletleri'],
  militaryAcademy: ['+%6 Muharebe Gücü', '+%20 Asker Havuzu', '-%6 Ordu Bakımı'],
  airDefenseComplex: ['+%22 Şehir Savunması', '-%5 Asker Kaybı'],
  school: ['+%10 Bilim Üretimi', '+%5 Eyalet Kalkınması'],
  highSchool: ['+%16 Bilim Üretimi', '+%8 Şehir Üretimi'],
  university: ['+%24 Bilim Üretimi', '+%8 Kalkınma'],
  observatory: ['+%22 Bilim Üretimi', '+%8 Kalkınma'],
  researchCenter: ['+%30 Bilim Üretimi', '+%12 Medeniyet Mirası'],
  capitalPalace: ['+%25 Medeniyet Mirası', '-%15 İdare Gideri'],
  courthouse: ['-%12 İdare Gideri', '+%5 Kalkınma'],
  policeStation: ['+%8 Vergi Verimi', '+%4 Kalkınma'],
  hospital: ['+%18 Nüfus Artışı', '-%11 Asker Kaybı'],
  monument: ['+%10 Medeniyet Mirası'],
  nationalMuseum: ['+%22 Medeniyet Mirası', '+%10 Bilim Üretimi'],
  diplomaticEmbassy: ['+%14 Medeniyet Mirası', '-%10 İdare Gideri'],
  weaponsFactory: ['+10/+20/+35/ay Silah Teçhizatı'],
  tankFactory: ['+10/+20/+35/ay Tank Parçası'],
  oilRefinery: ['+10/+20/+35/ay Petrol'],
};

const SPECIALTY_BOOST_PERCENT_HIGHLIGHT: Partial<Record<BuildingType, string>> = {
  factory: '+%11 Sanayi Üretimi',
  tradeHub: '+%17 Ticaret Geliri',
  supplyDepot: '+%18 İkmal Kapasitesi',
  university: '+%24 Bilim Üretimi',
  artilleryFoundry: '+%14 Topçu & Kuşatma',
  granary: '+%12 Nüfus Artışı',
  monument: '+%10 Medeniyet Mirası',
};

export function formatSpecialtyNumericBonuses(
  gdpBonus: number,
  buildingBoost: BuildingType,
  fallbackBoostName: string,
): string[] {
  const ecoPct = Math.max(6, Math.round(gdpBonus * 0.55));
  const boostLabel =
    SPECIALTY_BOOST_PERCENT_HIGHLIGHT[buildingBoost] || `+%10 ${fallbackBoostName} Katkısı`;
  return [`+%${ecoPct} Ekonomi Artışı`, boostLabel];
}

export function formatSpecialtyDescription(
  gdpBonus: number,
  buildingBoost: BuildingType,
  boostName: string,
): string {
  const ecoPct = Math.max(6, Math.round(gdpBonus * 0.55));
  return `Bu kaynağa sahip şehirde ekonomiyi %${ecoPct} büyütür ve ${boostName} altyapısını güçlendirir.`;
}

/** Qualitative purpose only; exact effects depend on other game systems and context. */
export const BUILDING_PURPOSE: Record<BuildingType, string> = {
  factory: 'Üretim ve eyalet kalkınması',
  barracks: 'İnsan gücü ve asker yetiştirme',
  fortress: 'Eyalet savunması ve kuşatma direnci',
  university: 'Araştırma ve eyalet kalkınması',
  tradeHub: 'Ticaret ve eyalet kalkınması',
  supplyDepot: 'Ordu ikmali ve eyalet kalkınması',
  shipyard: 'Denizcilik ve ticaret',
  mint: 'Vergi ve eyalet kalkınması',
  granary: 'İnsan gücü ve eyalet kalkınması',
  school: 'Araştırma ve eyalet kalkınması',
  highSchool: 'Araştırma ve eyalet kalkınması',
  observatory: 'Araştırma ve eyalet kalkınması',
  armyHearth: 'Yerel ordu bakımı ve asker yetiştirme',
  artilleryFoundry: 'Topçu ve eyalet kalkınması',
  courthouse: 'İdare ve eyalet kalkınması',
  roadNetwork: 'Ulaşım, ticaret ve kalkınma',
  monument: 'Medeniyet mirası ve eyalet kalkınması',
  nationalMuseum: 'Medeniyet mirası ve araştırma',
  capitalPalace: 'Başkent idaresi ve medeniyet mirası',
  powerPlant: 'Kaldırılmış yapı',
  hospital: 'Halk sağlığı, nüfus ve kayıp azaltma',
  policeStation: 'Asayiş ve vergi verimliliği',
  fusionReactor: 'Kaldırılmış yapı',
  airDefenseComplex: 'Hava savunma, tahkimat ve zayiat azaltma',
  militaryAcademy: 'Komuta kalitesi, muharebe gücü ve insan gücü',
  industrialComplex: 'İleri sanayi üretimi, teknokent ve bilim',
  centralBankBranch: 'Vergi verimliliği ve ticaret',
  researchCenter: 'İleri Ar-Ge üretimi, bilim ve miras',
  diplomaticEmbassy: 'Diplomasi, medeniyet mirası ve idari verim',
  weaponsFactory: 'Aylık Silah Teçhizatı üretimi',
  tankFactory: 'Aylık Tank Parçası üretimi',
  oilRefinery: 'Aylık Petrol üretimi',
};

/** Clear, jargon-free descriptions shown inside each building's (i) details panel. */
export const BUILDING_DETAILS: Record<BuildingType, string> = {
  factory: 'Şehrin üretim gelirini büyütür ve ordunun silah/teçhizat üretim gücünü artırır.',
  barracks: 'Günlük insan gücü kazancını ve toplam asker havuzunu büyütür. Çekirdek (asimile olmuş) şehirlerde daha fazla asker çıkarır.',
  armyHearth: 'Bu şehirdeki orduların günlük maaş giderini düşürür ve yeni askerlerin daha hızlı eğitilmesini sağlar.',
  fortress: 'Şehirdeki savunma ordusunu güçlendirir ve düşman kuşatmalarının şehri düşürmesini zorlaştırır.',
  artilleryFoundry: 'Orduların topçu ateş gücünü ve kale kuşatma hızını artırır; aynı zamanda şehir üretimine destek olur.',
  courthouse: 'Devletin yönetim giderini azaltır ve şehir idaresinin verimliliğini artırır.',
  roadNetwork: 'Orduların bu şehirden daha hızlı yürümesini sağlar, ticaret gelirini büyütür ve ordu ikmal kapasitesini artırır.',
  school: 'Teknoloji araştırması için günlük bilim puanı üretir ve eyaletin kalkınma hızını artırır.',
  highSchool: 'Günlük bilim puanını yükseltir ve nitelikli iş gücü sayesinde şehir ekonomisini güçlendirir.',
  university: 'Teknoloji araştırmaları için yüksek günlük bilim puanı ve her ay düzenli Medeniyet Mirası kazandırır.',
  observatory: 'Günlük bilim puanını artırır, Medeniyet Mirası kazandırır ve eyalet kalkınmasına katkı sağlar.',
  capitalPalace: 'Yalnızca başkentte kurulur. Her ay yüksek Medeniyet Mirası üretir, idare giderini azaltır ve diğer şehir binalarının azami kapasitesini genişletir.',
  monument: 'Her ay düzenli Medeniyet Mirası puanı üretir ve şehir refahına katkı sağlar.',
  nationalMuseum: 'Her ay yüksek Medeniyet Mirası puanı kazandırır ve günlük bilim üretimine destek olur.',
  tradeHub: 'Şehrin ticaret ve pazar gelirini artırır; ticaret yollarından gelen kazancı büyütür.',
  supplyDepot: 'Ordunun erzak/ikmal sınırını yükseltir ve ikmal kesildiğinde ordunun dayanma süresini uzatır.',
  shipyard: 'Sadece kıyı eyaletlerine inşa edilebilir. Savaş gemisi üretmek için şarttır; ayrıca her ay Deniz Parçası (Sv.1: +10, Sv.2: +20, Sv.3: +35/ay) üretir ve deniz ticaretini güçlendirir.',
  mint: 'Şehrin vergi gelirini ve hazine verimliliğini artırır.',
  granary: 'Şehirdeki doğal nüfus artışını hızlandırır, insan gücü havuzunu büyütür ve yerel üretime katkı sağlar.',
  powerPlant: 'Bu yapı sistemden kaldırılmıştır.',
  hospital: 'Nüfus artışını hızlandırır ve savaş/kış yıpranmasındaki asker kaybını azaltır.',
  policeStation: 'Şehirde asayişi sağlar, düzeni korur ve vergi toplama verimini artırır.',
  fusionReactor: 'Bu yapı sistemden kaldırılmıştır.',
  airDefenseComplex: 'Kale surları hasar görse bile şehrin savunma gücünü yüksek tutar ve savunmada verilen asker kaybını azaltır.',
  militaryAcademy: 'Ordunun muharebe gücünü ve insan gücü tavanını yükseltir; şehirdeki garnizonun bakım masrafını düşürür.',
  industrialComplex: 'Yüksek kapasiteli modern üretim hatları kurarak şehir ekonomisini, teçhizat üretimini ve günlük bilimi güçlü biçimde büyütür.',
  centralBankBranch: 'Şehirdeki vergi ve ticaret gelirini ciddi oranda artırır.',
  researchCenter: 'Ülkenin en yüksek günlük bilim puanını üretir ve aylık Medeniyet Mirası kazandırır.',
  diplomaticEmbassy: 'Aylık Medeniyet Mirası üretimini artırır ve yönetim giderlerini düşürür.',
  weaponsFactory: 'Piyade birlikleri için her ay düzenli Silah Teçhizatı üretir (Sv.1: +10, Sv.2: +20, Sv.3: +35, Sv.4: +50, Sv.5: +70/ay).',
  tankFactory: 'Tank ve zırhlı birlikler için her ay düzenli Tank Parçası üretir (Sv.1: +10, Sv.2: +20, Sv.3: +35, Sv.4: +50, Sv.5: +70/ay).',
  oilRefinery: 'Tank ve donanma birlikleri için her ay düzenli Petrol üretir (Sv.1: +10, Sv.2: +20, Sv.3: +35, Sv.4: +50, Sv.5: +70/ay).',
};

