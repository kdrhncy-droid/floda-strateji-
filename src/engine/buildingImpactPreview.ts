import type { BuildingType, Nation, Territory } from '../types/game';
import { calculateProvinceDevelopment } from './core/provinceDevelopmentCalc';
import {
  BUILDING_MAINTENANCE_GOLD_PER_LEVEL,
  getEffectiveMaintenanceLevelWeight,
} from './simulationEngine';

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
  const energyDelta = 0;

  const fmt1 = (n: number) =>
    n.toLocaleString('tr-TR', { minimumFractionDigits: 0, maximumFractionDigits: 1 });

  let summaryText = '';
  switch (building) {
    case 'airDefenseComplex': {
      summaryText = `+%22 Savunma · -%5 Savunma Zayiatı · Bakım -${fmt1(maintenanceGold)}A/g`;
      break;
    }
    case 'militaryAcademy': {
      summaryText = `+%6 Muharebe · +7.500 İG Tavanı · -%6 Bakım`;
      break;
    }
    case 'industrialComplex': {
      summaryText = `Üretim +${fmt1(gdpDelta)} · +1,1 Bilim/g · Bakım -${fmt1(maintenanceGold)}A/g`;
      break;
    }
    case 'centralBankBranch': {
      summaryText = `+%20 Yerel Vergi · -0,025 Enflasyon/g · Bakım -${fmt1(maintenanceGold)}A/g`;
      break;
    }
    case 'researchCenter': {
      summaryText = `+4,2 Bilim/g · +0,75 Miras/ay · Bakım -${fmt1(maintenanceGold)}A/g`;
      break;
    }
    case 'diplomaticEmbassy': {
      summaryText = `+0,85 Miras/ay · İdare gideri & huzursuzluk ↓`;
      break;
    }
    case 'hospital': {
      summaryText = `+Nüfus artışı · +75 İnsan Gücü/g · -%11 Kayıp · Bakım -${fmt1(maintenanceGold)}A/g`;
      break;
    }
    case 'policeStation': {
      summaryText = `-0,24/g Huzursuzluk · Suç ve vergi kaybı ↓ · Bakım -${fmt1(maintenanceGold)}A/g`;
      break;
    }
    case 'barracks': {
      summaryText = `+İnsan Gücü havuzu & kazanımı · Bakım -${fmt1(maintenanceGold)}A/g`;
      break;
    }
    case 'armyHearth': {
      summaryText = `Yerel ordu bakımı ↓ · Eğitim hızı ↑ · Bakım -${fmt1(maintenanceGold)}A/g`;
      break;
    }
    case 'fortress': {
      summaryText = `Şehir savunması & kuşatma direnci ↑ · Bakım -${fmt1(maintenanceGold)}A/g`;
      break;
    }
    case 'artilleryFoundry': {
      summaryText = `Topçu & kuşatma gücü ↑ · Üretim +${fmt1(gdpDelta)} · Bakım -${fmt1(maintenanceGold)}A/g`;
      break;
    }
    case 'supplyDepot': {
      summaryText = `+İkmal kapasitesi & +2g kuşatma dayanımı · Bakım -${fmt1(maintenanceGold)}A/g`;
      break;
    }
    case 'school': {
      summaryText = `+Bilim/g · Asimilasyon ↑ · Bakım -${fmt1(maintenanceGold)}A/g`;
      break;
    }
    case 'highSchool': {
      summaryText = `+Bilim/g · Üretim +${fmt1(gdpDelta)} · Bakım -${fmt1(maintenanceGold)}A/g`;
      break;
    }
    case 'university': {
      summaryText = `+Yüksek Bilim/g · +Miras · Bakım -${fmt1(maintenanceGold)}A/g`;
      break;
    }
    case 'observatory': {
      summaryText = `+Bilim/g · +Miras · Bakım -${fmt1(maintenanceGold)}A/g`;
      break;
    }
    case 'courthouse': {
      summaryText = `Huzursuzluk ↓ · İdare/bina bakımı ↓ · Suç ↓`;
      break;
    }
    case 'monument': {
      summaryText = `+Miras/ay · Huzursuzluk ↓ · Bakım -${fmt1(maintenanceGold)}A/g`;
      break;
    }
    case 'nationalMuseum': {
      summaryText = `+Yüksek Miras/ay · +Bilim · Bakım -${fmt1(maintenanceGold)}A/g`;
      break;
    }
    case 'capitalPalace': {
      summaryText = `+Miras/ay · İdare gideri ↓ · Bakım -${fmt1(maintenanceGold)}A/g`;
      break;
    }
    case 'granary': {
      summaryText = `+Nüfus & İnsan Gücü · Üretim +${fmt1(gdpDelta)} · Bakım -${fmt1(maintenanceGold)}A/g`;
      break;
    }
    default: {
      summaryText = `Üretim +${fmt1(gdpDelta)} · Bakım -${fmt1(maintenanceGold)}A/g`;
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

/** Concise plain-language benefits shown directly on each construction card. */
export const BUILDING_CLEAR_HIGHLIGHTS: Record<BuildingType, string[]> = {
  powerPlant: ['Eski Yapı'],
  fusionReactor: ['Eski Yapı'],
  factory: ['+%13 Şehir Üretimi', 'Ordu Teçhizatı'],
  industrialComplex: ['+%18 Şehir Üretimi', '+1,1 Bilim/g', 'Teçhizat'],
  mint: ['+%14 Vergi Geliri', 'Enflasyonu Düşürür'],
  centralBankBranch: ['+%20 Vergi Geliri', '-0,025 Enflasyon/g'],
  tradeHub: ['+%18 Ticaret Geliri', 'Enflasyonu Düşürür'],
  granary: ['+Nüfus Artışı', '+180 İnsan Gücü/g'],
  roadNetwork: ['+%12 Yürüyüş Hızı', '+Ticaret & +1.500 İkmal'],
  barracks: ['+280 İnsan Gücü/g', '+4.500 Asker Havuzu'],
  armyHearth: ['-%12 Ordu Bakımı', '-%15 Eğitim Süresi'],
  supplyDepot: ['+2.500 İkmal Limiti', '+2g Kuşatma Dayanımı'],
  fortress: ['+%16 Şehir Savunması', 'Kuşatma Direnci'],
  artilleryFoundry: ['+%14 Topçu & Kuşatma', '+%10 Üretim'],
  shipyard: ['Savaş Gemisi İnşası', '+%20 Deniz Ticareti'],
  militaryAcademy: ['+%6 Muharebe', '+7.500 Havuz', '-%6 Bakım'],
  airDefenseComplex: ['+%22 Şehir Savunması', '-%5 Zayiat'],
  school: ['+1,4 Bilim/g', '+%10 Asimilasyon'],
  highSchool: ['+2,2 Bilim/g', '+%8 Şehir Üretimi'],
  university: ['+3,2 Bilim/g', 'Bilim Tavanı & Miras'],
  observatory: ['+3,0 Bilim/g', '+0,65 Bilim Tavanı'],
  researchCenter: ['+4,2 Bilim/g', 'Bilim Tavanı & +0,75 Miras'],
  capitalPalace: ['+2,15 Miras/ay', '+1 Tüm Bina Tavanı'],
  courthouse: ['+%22 Asimilasyon', '-0,20 Huzursuzluk', '-%12 İdare'],
  policeStation: ['-Suç & Vergi Kaybı', '-0,24 Huzursuzluk/g'],
  hospital: ['+Nüfus Artışı', '-%11 Yıpranma', '-Savaş Yorgunluğu'],
  monument: ['+0,45 Miras/ay', '-0,08 Huzursuzluk/g'],
  nationalMuseum: ['+1,95 Miras/ay', '+1,2 Bilim/g'],
  diplomaticEmbassy: ['+0,85 Miras/ay', '-İdare & -Huzursuzluk'],
};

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
  policeStation: 'Asayiş, suçla mücadele ve düzen',
  fusionReactor: 'Kaldırılmış yapı',
  airDefenseComplex: 'Hava savunma, tahkimat ve zayiat azaltma',
  militaryAcademy: 'Komuta kalitesi, muharebe gücü ve insan gücü',
  industrialComplex: 'İleri sanayi üretimi, teknokent ve bilim',
  centralBankBranch: 'Vergi verimliliği, enflasyon kontrolü ve ticaret',
  researchCenter: 'İleri Ar-Ge üretimi, bilim tavanı ve miras',
  diplomaticEmbassy: 'Diplomasi, medeniyet mirası ve idari verim',
};

/** Clear, jargon-free descriptions shown inside each building's (i) details panel. */
export const BUILDING_DETAILS: Record<BuildingType, string> = {
  factory: 'Şehrin üretim gelirini büyütür ve ordunun silah/teçhizat üretim gücünü artırır.',
  barracks: 'Günlük insan gücü kazancını ve toplam asker havuzunu büyütür. Çekirdek (asimile olmuş) şehirlerde daha fazla asker çıkarır.',
  armyHearth: 'Bu şehirdeki orduların günlük maaş giderini düşürür ve yeni askerlerin daha hızlı eğitilmesini sağlar.',
  fortress: 'Şehirdeki savunma ordusunu güçlendirir ve düşman kuşatmalarının şehri düşürmesini zorlaştırır.',
  artilleryFoundry: 'Orduların topçu ateş gücünü ve kale kuşatma hızını artırır; aynı zamanda şehir üretimine destek olur.',
  courthouse: 'Şehirdeki isyan riskini düşürür, yeni fethedilen yerlerin asimilasyonunu hızlandırır ve devletin yönetim giderini azaltır.',
  roadNetwork: 'Orduların bu şehirden daha hızlı yürümesini sağlar, ticaret gelirini büyütür ve ordu ikmal kapasitesini artırır.',
  school: 'Teknoloji araştırması için günlük bilim puanı üretir ve şehrin asimilasyon sürecini hızlandırır.',
  highSchool: 'Günlük bilim puanını yükseltir ve nitelikli iş gücü sayesinde şehir ekonomisini güçlendirir.',
  university: 'Teknoloji araştırmaları için yüksek günlük bilim puanı ve her ay düzenli Medeniyet Mirası kazandırır.',
  observatory: 'Günlük bilim puanını artırır, aylık araştırma tavanını yükseltir ve Medeniyet Mirası sağlar.',
  capitalPalace: 'Yalnızca başkentte kurulur. Her ay yüksek Medeniyet Mirası üretir, idare giderini azaltır ve diğer şehir binalarının azami seviyesini +1 artırır.',
  monument: 'Her ay düzenli Medeniyet Mirası puanı üretir ve şehirdeki halk huzursuzluğunu yatıştırır.',
  nationalMuseum: 'Her ay yüksek Medeniyet Mirası puanı kazandırır ve günlük bilim üretimine destek olur.',
  tradeHub: 'Şehrin ticaret ve pazar gelirini artırır; ticaret yollarından gelen kazancı büyütür ve enflasyonu hafifletir.',
  supplyDepot: 'Ordunun erzak/ikmal sınırını yükseltir ve ikmal kesildiğinde ordunun dayanma süresini seviye başına 2 gün uzatır.',
  shipyard: 'Yalnızca kıyı şehirlerinde kurulur. Savaş gemisi üretmek için şarttır; ayrıca deniz ticaretini ve kıyı savunmasını güçlendirir.',
  mint: 'Şehrin vergi gelirini artırır ve hazinedeki enflasyon artışını günlük olarak aşağı çeker.',
  granary: 'Şehirdeki doğal nüfus artışını hızlandırır, insan gücü havuzunu büyütür ve yerel üretime katkı sağlar.',
  powerPlant: 'Bu yapı sistemden kaldırılmıştır.',
  hospital: 'Nüfus artışını hızlandırır, savaş/kış yıpranmasındaki asker kaybını azaltır ve ülkenin savaş yorgunluğunu düşürür.',
  policeStation: 'Ülke genelindeki suç kayıplarını azaltır; şehirdeki huzursuzluğu düşürüp asimilasyonu hızlandırır.',
  fusionReactor: 'Bu yapı sistemden kaldırılmıştır.',
  airDefenseComplex: 'Kale surları hasar görse bile şehrin savunma gücünü yüksek tutar ve savunmada verilen asker kaybını azaltır.',
  militaryAcademy: 'Ordunun muharebe gücünü ve insan gücü tavanını yükseltir; şehirdeki garnizonun bakım masrafını düşürür.',
  industrialComplex: 'Yüksek kapasiteli modern üretim hatları kurarak şehir ekonomisini, teçhizat üretimini ve günlük bilimi güçlü biçimde büyütür.',
  centralBankBranch: 'Şehirdeki vergi ve ticaret gelirini ciddi oranda artırır; ulusal enflasyon baskısını her gün düzenli olarak azaltır.',
  researchCenter: 'Ülkenin en yüksek günlük bilim puanını ve araştırma tavanı artışını üretir; ayrıca aylık Medeniyet Mirası kazandırır.',
  diplomaticEmbassy: 'Aylık Medeniyet Mirası üretimini artırır, yönetim giderlerini düşürür ve şehirdeki huzursuzluğu azaltır.',
};
