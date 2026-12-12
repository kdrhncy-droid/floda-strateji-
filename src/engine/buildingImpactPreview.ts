import type { BuildingType, Nation, Territory } from '../types/game';
import { calculateProvinceDevelopment } from './core/provinceDevelopmentCalc';
import {
  BUILDING_ENERGY_CONSUMPTION_PER_LEVEL,
  computeFusionReactorLevelOutput,
  computePowerPlantLevelOutput,
  POWER_PLANT_RESOURCE_MULT,
} from './energyAndConstructionEngine';
import { BUILDING_MAINTENANCE_GOLD_PER_LEVEL } from './simulationEngine';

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
  const maintenanceGold = BUILDING_MAINTENANCE_GOLD_PER_LEVEL[building] ?? 0.5;
  const energyDelta =
    building === 'powerPlant'
      ? Number(computePowerPlantLevelOutput(territory, nation).toFixed(1))
      : building === 'fusionReactor'
      ? Number(computeFusionReactorLevelOutput(territory, nation).toFixed(1))
      : -(BUILDING_ENERGY_CONSUMPTION_PER_LEVEL[building] ?? 0);

  const fmt1 = (n: number) =>
    n.toLocaleString('tr-TR', { minimumFractionDigits: 0, maximumFractionDigits: 1 });

  let summaryText = '';
  switch (building) {
    case 'powerPlant': {
      const fuelMult = POWER_PLANT_RESOURCE_MULT[territory.resource] ?? 1.0;
      const fuelTag = fuelMult > 1.0 ? ` (Yakıt ×${fuelMult.toFixed(1)})` : '';
      summaryText = `+${fmt1(energyDelta)} Enerji${fuelTag} · Bakım -${fmt1(maintenanceGold)}A/g`;
      break;
    }
    case 'fusionReactor': {
      summaryText = `+${fmt1(energyDelta)} Temiz Enerji · +0,9 Bilim/g · Bakım -${fmt1(maintenanceGold)}A/g`;
      break;
    }
    case 'airDefenseComplex': {
      summaryText = `+%22 Savunma · -%5 Savunma Zayiatı · ⚡ ${fmt1(energyDelta)}`;
      break;
    }
    case 'militaryAcademy': {
      summaryText = `+%6 Muharebe · +7.500 İG Tavanı · -%6 Bakım · ⚡ ${fmt1(energyDelta)}`;
      break;
    }
    case 'industrialComplex': {
      summaryText = `Üretim +${fmt1(gdpDelta)} · +1,1 Bilim/g · ⚡ ${fmt1(energyDelta)}`;
      break;
    }
    case 'centralBankBranch': {
      summaryText = `+%20 Yerel Vergi · -0,025 Enflasyon/g · ⚡ ${fmt1(energyDelta)}`;
      break;
    }
    case 'researchCenter': {
      summaryText = `+4,2 Bilim/g · +0,75 Miras/ay · ⚡ ${fmt1(energyDelta)}`;
      break;
    }
    case 'diplomaticEmbassy': {
      summaryText = `+0,85 Miras/ay · İdare gideri & huzursuzluk ↓ · ⚡ ${fmt1(energyDelta)}`;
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
      summaryText = `Topçu & kuşatma gücü ↑ · Üretim +${fmt1(gdpDelta)} · ⚡ ${fmt1(energyDelta)}`;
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
      summaryText = `+Bilim/g · Üretim +${fmt1(gdpDelta)} · ⚡ ${fmt1(energyDelta)}`;
      break;
    }
    case 'university': {
      summaryText = `+Yüksek Bilim/g · +Miras · ⚡ ${fmt1(energyDelta)}`;
      break;
    }
    case 'observatory': {
      summaryText = `+Bilim/g · +Miras · ⚡ ${fmt1(energyDelta)}`;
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
      summaryText = `+Yüksek Miras/ay · +Bilim · ⚡ ${fmt1(energyDelta)}`;
      break;
    }
    case 'capitalPalace': {
      summaryText = `+Miras/ay · İdare gideri ↓ · ⚡ ${fmt1(energyDelta)}`;
      break;
    }
    case 'granary': {
      summaryText = `+Nüfus & İnsan Gücü · Üretim +${fmt1(gdpDelta)} · Bakım -${fmt1(maintenanceGold)}A/g`;
      break;
    }
    default: {
      const energyPart = energyDelta < 0 ? ` · ⚡ ${fmt1(energyDelta)}` : '';
      summaryText = `Üretim +${fmt1(gdpDelta)} · Bakım -${fmt1(maintenanceGold)}A/g${energyPart}`;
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

/** Concise plain-language concrete benefits shown directly on each construction card. */
export const BUILDING_CLEAR_HIGHLIGHTS: Record<BuildingType, string[]> = {
  powerPlant: ['Şehirlere ve fabrikalara elektrik verir', 'Petrol, gaz veya kömür şehrinde bonus'],
  hospital: ['Nüfus artışını hızlandırır, kaybı azaltır', 'Savaş yorgunluğunu düşürür'],
  policeStation: ['Suçtan doğan altın kaybını azaltır', 'Huzursuzluğu düşürür, asimilasyonu hızlandırır'],
  factory: ['Şehir üretimini ve kaynak gelirini artırır', 'Ordu için silah ve teçhizat üretir'],
  mint: ['Vergi gelirini artırır, enflasyonu düşürür', 'Orta düzeyde enerji harcar'],
  tradeHub: ['Ticaret geliri ve şehir üretimini artırır', 'Düşük enerji harcar'],
  granary: ['Nüfus artışı ve insan gücü havuzunu büyütür', 'Elektrik harcamaz'],
  shipyard: ['Savaş gemisi üretimi ve deniz ticareti sağlar', 'Yalnızca kıyı şehirlerinde kurulur'],
  roadNetwork: ['Orduların yürüyüş hızını ve ticareti artırır', 'Elektrik harcamaz'],
  barracks: ['İnsan gücü havuzu ve asker eğitimini büyütür', 'Elektrik harcamaz'],
  armyHearth: ['Şehirdeki ordunun bakım giderini düşürür', 'Asker eğitim süresini kısaltır'],
  fortress: ['Şehir savunmasını ve kuşatma direncini artırır', 'Elektrik harcamaz'],
  artilleryFoundry: ['Topçu gücünü ve kuşatma hızını artırır', 'Ağır silah üretimini güçlendirir'],
  supplyDepot: ['Ordu ikmal kapasitesini artırır', 'Kuşatmada +2 gün/sv dayanım sağlar'],
  school: ['Günlük bilim puanı ve asimilasyonu artırır', 'Düşük bakım gideri'],
  highSchool: ['Bilim puanını ve şehir üretimini artırır', 'Düşük enerji harcar'],
  university: ['Yüksek bilim puanı ve aylık miras sağlar', 'Ulusal enerji harcar'],
  observatory: ['Bilim puanı ve aylık medeniyet mirası verir', 'Düşük enerji harcar'],
  courthouse: ['Huzursuzluk, suç ve bina bakımını azaltır', 'Asimilasyonu hızlandırır'],
  monument: ['Aylık medeniyet mirası üretir', 'Şehirdeki huzursuzluğu yatıştırır'],
  nationalMuseum: ['Yüksek medeniyet mirası ve bilim kazandırır', 'Düşük enerji harcar'],
  capitalPalace: ['Başkentte miras üretir, devlet giderini azaltır', 'Yalnızca başkentte kurulur'],
  fusionReactor: ['+26 Temiz Enerji/sv (yakıttan bağımsız)', 'Bilim ve ileri sanayiyi besler'],
  airDefenseComplex: ['+%22 şehir savunması (sur yıkılsa da korur)', 'Savunma kayıplarını azaltır'],
  militaryAcademy: ['+%6 muharebe gücü ve +7.500 havuz tavanı', 'Garnizon bakımını düşürür'],
  industrialComplex: ['+%18 şehir üretimi ve +1,1 Bilim/gün', 'Hafif ve ağır teçhizat üretimini büyütür'],
  centralBankBranch: ['+%20 vergi verimi ve enflasyon düşüşü sağlar', 'Ticaret hacmini büyütür'],
  researchCenter: ['+4,2 Bilim/gün ve daha yüksek bilim tavanı', 'Aylık +0,75 Medeniyet Mirası sağlar'],
  diplomaticEmbassy: ['Aylık +0,85 Medeniyet Mirası kazandırır', 'İdare giderini ve huzursuzluğu düşürür'],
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
  powerPlant: 'Ulusal enerji üretimi ve sanayi şebekesi',
  hospital: 'Halk sağlığı, nüfus ve kayıp azaltma',
  policeStation: 'Asayiş, suçla mücadele ve düzen',
  fusionReactor: 'Yüksek kapasiteli temiz enerji üretimi ve bilim',
  airDefenseComplex: 'Hava savunma, tahkimat ve zayiat azaltma',
  militaryAcademy: 'Komuta kalitesi, muharebe gücü ve insan gücü',
  industrialComplex: 'İleri sanayi üretimi, teknokent ve bilim',
  centralBankBranch: 'Vergi verimliliği, enflasyon kontrolü ve ticaret',
  researchCenter: 'İleri Ar-Ge üretimi, bilim tavanı ve miras',
  diplomaticEmbassy: 'Diplomasi, medeniyet mirası ve idari verim',
};

/** Player-facing descriptions based on active simulation effects, not legacy catalog effectSummary strings. */
export const BUILDING_DETAILS: Record<BuildingType, string> = {
  factory: 'Eyaletin üretim hesabını ve kaynak yatırım çarpanını yükseltir. Elde edilen değer doğrudan net hazine geliri değildir ve sanayi için ulusal enerji tüketir.',
  barracks: 'Ülkenin insan gücü havuzu ve insan gücü kazanımına katkı sağlar. Katkı eyaletin asimilasyon durumundan ve ülke çarpanlarından etkilenir.',
  armyHearth: 'Bu şehirdeki ordunun bakım indirimini ve asker eğitimi hızını artırır. Eğitim süresi ve bakım indirimleri ayrı üst sınırlara tabidir.',
  fortress: 'Şehir savunmasına ve kuşatma direncine katkı sağlar. Savunma etkisi surların mevcut durumuna da bağlıdır.',
  artilleryFoundry: 'Yerel üretime ve topçu gücüne katkı sağlar; ülkedeki dökümhaneler kuşatma hızını da artırır. Muharebe ve kuşatma bonuslarında üst sınırlar vardır.',
  courthouse: 'İşgal altında olmayan eyalette huzursuzluğu azaltmaya ve asimilasyonu hızlandırmaya yardımcı olur. Ülkenin bina ve idare gideri hesabını da etkiler.',
  roadNetwork: 'Eyaletin üretimine ve kaynak yatırımına katkı sağlar; ticaret koridoru ağırlığını ve orduların yürüyüşünü etkiler.',
  school: 'Araştırma üretimine ve kaynak yatırımına katkı sağlar; şehirdeki asimilasyonu hızlandırır.',
  highSchool: 'Araştırma üretimine, yerel üretime ve kaynak yatırımına katkı sağlar ve şebekeden enerji kullanır.',
  university: 'Araştırma üretimine, kaynak yatırımına ve aylık medeniyet mirasına katkı sağlar; kampüsler ulusal şebekeden enerji tüketir.',
  observatory: 'Araştırma üretimine, kaynak yatırımına ve aylık medeniyet mirasına katkı sağlar.',
  capitalPalace: 'Başkentte medeniyet mirası üretir; araştırma, yerel kalkınma ve ülkenin idare gideri hesabına katkı sağlar.',
  monument: 'Aylık medeniyet mirası ve araştırmaya katkı sağlar; işgal altında olmayan şehirde huzursuzluğun azalmasına yardımcı olur.',
  nationalMuseum: 'Aylık medeniyet mirası, araştırma ve yerel üretime katkı sağlar.',
  tradeHub: 'Kaynak yatırımına katkı sağlar ve ticaret koridorlarındaki pay hesabını etkiler.',
  supplyDepot: 'İkmal kapasitesine katkı sağlar; seviyesi başına ikmal kesintisine dayanma süresini 2 gün uzatır. Huzursuzluk ve yerel kalkınmaya da katkısı vardır.',
  shipyard: 'Kıyıda donanma gemisi üretimi için gereklidir; ticaret koridoruna, kaynak yatırımına ve kıyı savunmasına katkı sağlar.',
  mint: 'Kaynak yatırımına ve ülkenin mali hesaplarına katkı sağlar; inşa sonrası net gelir diğer gider ve çarpanlara bağlıdır.',
  granary: 'İnsan gücü havuzu, nüfus artışı ve kaynak yatırımına katkı sağlar. Gerçek katkı eyalet ve ülke koşullarına bağlıdır.',
  powerPlant: 'Fabrika, darphane, üniversite ve dökümhane gibi gelişmiş yapıların ihtiyaç duyduğu ulusal enerjiyi sağlar. Petrol, doğalgaz, kömür ve nadir toprak şehirlerinde çok daha verimli çalışır; ekonomi ve bilim teknolojileriyle şebeke çıktısı büyür.',
  hospital: 'Şehirde doğal nüfus artışını hızlandırır, günlük insan gücü toparlanmasını destekler ve mevsimsel veya ikmal kaynaklı asker kayıplarını azaltır. Ülke genelinde hastaneler savaş yorgunluğunun birikmesini yavaşlatır.',
  policeStation: 'Ülke genelindeki suç oranını ve suçtan doğan vergi kayıplarını azaltır. Kurulduğu işgal altında olmayan eyalette huzursuzluğu her gün düşürür ve asimilasyon sürecini hızlandırır.',
  fusionReactor: 'Fosil yakıt kaynaklarına bağımlı olmadan ulusal şebekeye yüksek kapasiteli temiz enerji sağlar. İleri sanayi ve araştırma komplekslerini besler, yerel kalkınmaya ve bilime katkı verir.',
  airDefenseComplex: 'Eyaletin savunma gücünü kale surlarının hasarından bağımsız olarak artırır ve savunma muharebelerinde asker kayıplarını azaltır.',
  militaryAcademy: 'Kurmay eğitimi ile eyalet muharebe gücünü, ulusal insan gücü tavanını ve günlük seferberliği artırır; şehirdeki garnizon bakımını düşürür.',
  industrialComplex: 'Yüksek enerjili ileri üretim bantları kurarak eyaletin GSYİH çıktısını, kaynak çarpanını ve günlük araştırma üretimini ciddi biçimde büyütür.',
  centralBankBranch: 'Eyaletin vergi ve ticaret verimliliğini artırırken ulusal enflasyon baskısını her gün düzenli olarak azaltır.',
  researchCenter: 'Ülkenin en yüksek günlük bilim puanı ve aylık araştırma tavanı katkısını üretir; aynı zamanda aylık Medeniyet Mirasına destek olur.',
  diplomaticEmbassy: 'Aylık Medeniyet Mirası üretimini artırır, ulusal idare ve bina bakım giderlerini düşürür ve kurulduğu şehirde huzursuzluğu yatıştırır.',
};
