import type { GameModeId } from '../types/game';
import type {
  NationalFocusDef,
  NationalFocusPassiveBonuses,
  NationalFocusReward,
  NationalFocusRiskWarning,
} from './nationalFocusTypes';
import { getHistoricalFocuses1934ForNation } from './historicalFocusPacks1934';

interface HistoricalCountryPack {
  nationIds: string[];
  preIndustrial: NationalFocusDef[];
  modern: NationalFocusDef[];
}

function makeHist(
  id: string,
  tier: 1 | 2 | 3 | 4,
  title: string,
  subtitle: string,
  durationDays: number,
  prerequisites: string[],
  effectSummary: string,
  instantReward: NationalFocusReward,
  passiveBonus: NationalFocusPassiveBonuses,
  opts?: {
    gridCol?: number;
    gridRow?: number;
    mutuallyExclusiveGroup?: string;
    anyPrerequisite?: boolean;
    upfrontTreasuryCost?: number;
    riskWarning?: NationalFocusRiskWarning;
  }
): NationalFocusDef {
  return {
    id,
    branch: 'HISTORICAL',
    tier,
    gridCol: opts?.gridCol ?? 1.5,
    gridRow: opts?.gridRow ?? tier,
    title,
    subtitle,
    durationDays: Math.round(durationDays * 1.6),
    prerequisites,
    mutuallyExclusiveGroup: opts?.mutuallyExclusiveGroup,
    anyPrerequisite: opts?.anyPrerequisite,
    upfrontTreasuryCost: opts?.upfrontTreasuryCost,
    riskWarning: opts?.riskWarning,
    effectSummary,
    instantReward,
    passiveBonus,
  };
}

const HISTORICAL_PACKS: HistoricalCountryPack[] = [
  {
    nationIds: ['792'], // Türkiye / Osmanlı
    preIndustrial: [
      makeHist(
        'focus_hist_tur_1',
        1,
        'Enderun & Kapıkulu Islahı',
        'Merkezî disiplin kurulurken eski ocaklarda huzursuzluk doğabilir',
        35,
        [],
        '+4.500 İG · +120 Miras · +6 İstikrar · +%5 Vergi',
        { manpower: 4500, legacyPoints: 120, stability: 6 },
        { taxPct: 5, manpowerCapPct: 6 },
        {
          riskWarning: {
            label: 'Ocak Tepkisi Riski',
            severity: 'MEDIUM',
            chancePct: 22,
            title: 'Kapıkulu & Yeniçeri Kazanı',
            penaltySummary: '-5 İstikrar · -180 Altın',
            penalty: { stability: -5, treasuryGold: -180 },
          },
        }
      ),
      makeHist(
        'focus_hist_tur_2',
        2,
        'Tophâne-i Âmire Seferberliği',
        'Ağır kuşatma topçusu bütçe ve enflasyonu zorlar',
        45,
        ['focus_hist_tur_1'],
        '+260 Tüfek / +180 Topçu · +1 Tophâne · +%14 Askerî Üretim (+1.5 Enflasyon)',
        {
          equipmentLight: 260,
          equipmentHeavy: 180,
          inflationDelta: 1.5,
          grantBuilding: { building: 'artilleryFoundry', levels: 1 },
        },
        { militaryProdPct: 14 },
        { upfrontTreasuryCost: 180 }
      ),
      makeHist(
        'focus_hist_tur_3a',
        3,
        'Kaptan-ı Derya & Tersane-i Âmire',
        'Akdeniz ve Karadeniz hâkimiyeti için donanmayı büyütür',
        50,
        ['focus_hist_tur_2'],
        '+1 Tersane · +550 Altın · +%9 Ticaret · +%6 İkmal (+4 Saldırganlık)',
        {
          treasuryGold: 550,
          aggressiveExpansionDelta: 4,
          grantBuilding: { building: 'shipyard', levels: 1 },
        },
        { tradePct: 9, supplyCapPct: 6 },
        { gridCol: 1, gridRow: 3, mutuallyExclusiveGroup: 'hist_tur_pre_t3', upfrontTreasuryCost: 200 }
      ),
      makeHist(
        'focus_hist_tur_3b',
        3,
        'Rumeli & Anadolu Serhat Kaleleri',
        'Sınır kaleleri ve sipahi taarruz düzenini tahkim eder',
        50,
        ['focus_hist_tur_2'],
        '+1 Kale · +4.000 İG · +160 Topçu · +%6 Savaş Gücü (+6 Saldırganlık)',
        {
          manpower: 4000,
          equipmentHeavy: 160,
          aggressiveExpansionDelta: 6,
          grantBuilding: { building: 'fortress', levels: 1 },
        },
        { combatPowerPct: 6 },
        { gridCol: 2, gridRow: 3, mutuallyExclusiveGroup: 'hist_tur_pre_t3', upfrontTreasuryCost: 180 }
      ),
      makeHist(
        'focus_hist_tur_3',
        4,
        'Cihanşümul İpek & Boğaz Hâkimiyeti',
        'Boğaz tekeli büyük güçlerin diplomatik tepkisini çekebilir',
        65,
        ['focus_hist_tur_3a', 'focus_hist_tur_3b'],
        '+950 Altın · +1 Avantaj · +%10 Ticaret · +%6 Savaş Gücü (-4 İstikrar · +8 Saldırganlık)',
        { treasuryGold: 950, techAdvantagePoints: 1, stability: -4, aggressiveExpansionDelta: 8 },
        { tradePct: 10, combatPowerPct: 6 },
        {
          anyPrerequisite: true,
          riskWarning: {
            label: 'Boğaz Krizi Riski',
            severity: 'HIGH',
            chancePct: 28,
            title: 'Akdeniz Koalisyon & Ambargo Gerilimi',
            penaltySummary: '+7 Saldırganlık · -250 Altın',
            penalty: { aggressiveExpansionDelta: 7, treasuryGold: -250 },
          },
        }
      ),
    ],
    modern: [
      makeHist(
        'focus_hist_tur_mod1',
        1,
        'Devletçilik & Sanayi Planı',
        'Anadolu genelinde devlet eliyle fabrika ağını kurar (+1.2 Enflasyon)',
        35,
        [],
        '+450 Altın · +200 Hafif · +1 Fabrika · +%8 İnşaat Hızı (+1.2 Enflasyon)',
        {
          treasuryGold: 450,
          equipmentLight: 200,
          inflationDelta: 1.2,
          grantBuilding: { building: 'factory', levels: 1 },
        },
        { constructionSpeedPct: 8, productionPct: 6 }
      ),
      makeHist(
        'focus_hist_tur_mod2',
        2,
        'Millî Savunma & MKE Atılımı',
        'Yerli silah ve mühimmat yatırımı bütçeyi zorlar',
        45,
        ['focus_hist_tur_mod1'],
        '+320 Hafif / +200 Ağır · +1 Silah Fab. · +%15 Askerî Üretim (-3 İstikrar)',
        {
          equipmentLight: 320,
          equipmentHeavy: 200,
          stability: -3,
          grantBuilding: { building: 'artilleryFoundry', levels: 1 },
        },
        { militaryProdPct: 15, supplyCapPct: 8 },
        { upfrontTreasuryCost: 220 }
      ),
      makeHist(
        'focus_hist_tur_mod3a',
        3,
        'Mavi Vatan & Gölcük Tersanesi',
        'Deniz savunma gücü ve kıyı korumayı tahkim eder',
        50,
        ['focus_hist_tur_mod2'],
        '+1 Tersane · +600 Altın · +%8 Ticaret · +%6 İkmal (+6 Saldırganlık)',
        {
          treasuryGold: 600,
          aggressiveExpansionDelta: 6,
          grantBuilding: { building: 'shipyard', levels: 1 },
        },
        { tradePct: 8, supplyCapPct: 6 },
        { gridCol: 1, gridRow: 3, mutuallyExclusiveGroup: 'hist_tur_mod_t3', upfrontTreasuryCost: 200 }
      ),
      makeHist(
        'focus_hist_tur_mod3b',
        3,
        'Anadolu Demiryolu & Teknokentleri',
        'İç lojistik ve mühendislik araştırmalarını hızlandırır',
        50,
        ['focus_hist_tur_mod2'],
        '+1 İkmal Deposu · +120 Miras · +%9 Araştırma · +%6 Üretim (+1.5 Enflasyon)',
        {
          legacyPoints: 120,
          inflationDelta: 1.5,
          grantBuilding: { building: 'supplyDepot', levels: 1 },
        },
        { researchPct: 9, productionPct: 6 },
        { gridCol: 2, gridRow: 3, mutuallyExclusiveGroup: 'hist_tur_mod_t3', upfrontTreasuryCost: 180 }
      ),
      makeHist(
        'focus_hist_tur_mod3',
        4,
        'Bölgesel Güç & Boğaz Caydırıcılığı',
        'Sert askerî caydırıcılık bölgesel tansiyonu yükseltir',
        65,
        ['focus_hist_tur_mod3a', 'focus_hist_tur_mod3b'],
        '+1 Avantaj · +140 Miras · +6.000 İG · +%6 Savaş Gücü (+8 Saldırganlık · +4 Savaş Yorg.)',
        {
          techAdvantagePoints: 1,
          legacyPoints: 140,
          manpower: 6000,
          aggressiveExpansionDelta: 8,
          warExhaustionDelta: 4,
        },
        { combatPowerPct: 6, researchPct: 8 },
        {
          anyPrerequisite: true,
          upfrontTreasuryCost: 260,
          riskWarning: {
            label: 'Diplomatik Baskı',
            severity: 'MEDIUM',
            chancePct: 25,
            title: 'Bölgesel İttifak & Ambargo Tepkisi',
            penaltySummary: '+6 Saldırganlık · -4 İstikrar',
            penalty: { aggressiveExpansionDelta: 6, stability: -4 },
          },
        }
      ),
    ],
  },
  {
    nationIds: ['276', '277'], // Almanya / Prusya
    preIndustrial: [
      makeHist(
        'focus_hist_ger_1',
        1,
        'Prusya Kurmay Disiplini',
        'Eyalet garnizonlarını modern kurmay emrine bağlar',
        35,
        [],
        '+3.500 İG · +120 Tüfek · +%6 Savaş Gücü',
        { manpower: 3500, equipmentLight: 120 },
        { combatPowerPct: 6 }
      ),
      makeHist(
        'focus_hist_ger_2',
        2,
        'Ren & Ruhr Çelik Ocakları',
        'Ağır topçu ve zırh üretim kapasitesini artırır',
        45,
        ['focus_hist_ger_1'],
        '+160 Ağır · +1 Fabrika · +%14 Askerî Üretim',
        {
          equipmentHeavy: 160,
          grantBuilding: { building: 'factory', levels: 1 },
        },
        { militaryProdPct: 14, productionPct: 6 }
      ),
      makeHist(
        'focus_hist_ger_3a',
        3,
        'Zollverein Gümrük Birliği',
        'Orta Avrupa ticaret yolları ve demir ağlarını birleştirir',
        50,
        ['focus_hist_ger_2'],
        '+650 Altın · +1 Ticaret Merkezi · +%10 Ticaret',
        {
          treasuryGold: 650,
          grantBuilding: { building: 'tradeHub', levels: 1 },
        },
        { tradePct: 10, productionPct: 5 },
        { gridCol: 1, gridRow: 3, mutuallyExclusiveGroup: 'hist_ger_pre_t3' }
      ),
      makeHist(
        'focus_hist_ger_3b',
        3,
        'Krupp Ağır Kuşatma Bataryaları',
        'Saha ve kale topçusuyla cephe yarma gücü kazandırır (+6 Saldırganlık)',
        50,
        ['focus_hist_ger_2'],
        '+220 Ağır · +1 Tophâne · +%7 Savaş Gücü (+6 Saldırganlık)',
        {
          equipmentHeavy: 220,
          aggressiveExpansionDelta: 6,
          grantBuilding: { building: 'artilleryFoundry', levels: 1 },
        },
        { combatPowerPct: 7 },
        { gridCol: 2, gridRow: 3, mutuallyExclusiveGroup: 'hist_ger_pre_t3', upfrontTreasuryCost: 220 }
      ),
      makeHist(
        'focus_hist_ger_3',
        4,
        'Orta Avrupa Birlik Vizyonu',
        'Bilim ve askerî üstünlüğü pekiştirir',
        65,
        ['focus_hist_ger_3a', 'focus_hist_ger_3b'],
        '+1 Avantaj · +750 Altın · +%9 Araştırma · +%8 İkmal',
        { techAdvantagePoints: 1, treasuryGold: 750 },
        { researchPct: 9, supplyCapPct: 8 },
        { anyPrerequisite: true }
      ),
    ],
    modern: [
      makeHist(
        'focus_hist_ger_mod1',
        1,
        'Renanya Ağır Sanayi Restorasyonu',
        'Endüstriyel kapasite ve sivil üretimi hızlandırır',
        35,
        [],
        '+500 Altın · +1 Fabrika · +%9 Üretim · +%8 İnşaat Hızı',
        {
          treasuryGold: 500,
          grantBuilding: { building: 'factory', levels: 1 },
        },
        { productionPct: 9, constructionSpeedPct: 8 }
      ),
      makeHist(
        'focus_hist_ger_mod2',
        2,
        'Krupp & Zırhlı Üretim Hatları',
        'Ağır teçhizat ve mekanize tümen üretimini artırır',
        45,
        ['focus_hist_ger_mod1'],
        '+260 Hafif / +240 Ağır · +1 Silah Fab. · +%15 Askerî Üretim',
        {
          equipmentLight: 260,
          equipmentHeavy: 240,
          grantBuilding: { building: 'artilleryFoundry', levels: 1 },
        },
        { militaryProdPct: 15 },
        {
          upfrontTreasuryCost: 220,
          riskWarning: {
            label: 'Enflasyon & Grev Riski',
            severity: 'MEDIUM',
            chancePct: 24,
            title: 'Ruhr Maden & Fabrika Gerginliği',
            penaltySummary: '-4 İstikrar · +1.8 Enflasyon',
            penalty: { stability: -4, inflationDelta: 1.8 },
          },
        }
      ),
      makeHist(
        'focus_hist_ger_mod3a',
        3,
        'Panzer & Hava İndirme Kolorduları',
        'Hızlı zırhlı yarma ve cephe manevra kabiliyetini artırır (+7 Saldırganlık)',
        50,
        ['focus_hist_ger_mod2'],
        '+280 Ağır · +1 Kışla · +%7 Savaş Gücü (+7 Saldırganlık)',
        {
          equipmentHeavy: 280,
          aggressiveExpansionDelta: 7,
          grantBuilding: { building: 'barracks', levels: 1 },
        },
        { combatPowerPct: 7, supplyCapPct: 6 },
        { gridCol: 1, gridRow: 3, mutuallyExclusiveGroup: 'hist_ger_mod_t3', upfrontTreasuryCost: 240 }
      ),
      makeHist(
        'focus_hist_ger_mod3b',
        3,
        'Kaiser Wilhelm Araştırma Enstitüleri',
        'Mühendislik, kimya ve sivil sanayi verimliliğini katlar',
        50,
        ['focus_hist_ger_mod2'],
        '+1 Üniversite · +120 Miras · +%11 Araştırma · +%7 Üretim',
        {
          legacyPoints: 120,
          grantBuilding: { building: 'university', levels: 1 },
        },
        { researchPct: 11, productionPct: 7 },
        { gridCol: 2, gridRow: 3, mutuallyExclusiveGroup: 'hist_ger_mod_t3', upfrontTreasuryCost: 180 }
      ),
      makeHist(
        'focus_hist_ger_mod3',
        4,
        'Yıldırım Doktrini & Ar-Ge Zirvesi',
        'Teknoloji ve cephe manevra gücünü yüksek saldırganlık pahasına birleştirir',
        65,
        ['focus_hist_ger_mod3a', 'focus_hist_ger_mod3b'],
        '+1 Avantaj · +150 Miras · +%6 Savaş Gücü · +%10 Araştırma (+9 Saldırganlık)',
        { techAdvantagePoints: 1, legacyPoints: 150, aggressiveExpansionDelta: 9 },
        { combatPowerPct: 6, researchPct: 10 },
        {
          anyPrerequisite: true,
          riskWarning: {
            label: 'Cephe Çevreleme Riski',
            severity: 'HIGH',
            chancePct: 28,
            title: 'Avrupa Koalisyon Tepkisi',
            penaltySummary: '+8 Saldırganlık · +4 Savaş Yorgunluğu',
            penalty: { aggressiveExpansionDelta: 8, warExhaustionDelta: 4 },
          },
        }
      ),
    ],
  },
  {
    nationIds: ['643', '644'], // Rusya / SSCB
    preIndustrial: [
      makeHist(
        'focus_hist_rus_1',
        1,
        'Ural Demir & Silah Ocakları',
        'Geniş toprakların hammaddesini orduya yönlendirir',
        35,
        [],
        '+5.500 İG · +180 Tüfek · +1 Fabrika',
        {
          manpower: 5500,
          equipmentLight: 180,
          grantBuilding: { building: 'factory', levels: 1 },
        },
        { manpowerCapPct: 10 }
      ),
      makeHist(
        'focus_hist_rus_2',
        2,
        'Büyük Bozkır Lojistiği',
        'Uzun cephe hatları için ikmal kapasitesini büyütür',
        45,
        ['focus_hist_rus_1'],
        '+160 Ağır · +1 İkmal Deposu · +%14 İkmal · +%10 Askerî Üretim',
        {
          equipmentHeavy: 160,
          grantBuilding: { building: 'supplyDepot', levels: 1 },
        },
        { supplyCapPct: 14, militaryProdPct: 10 }
      ),
      makeHist(
        'focus_hist_rus_3a',
        3,
        'Baltık & Karadeniz Tersaneleri',
        'Buzsuz limanlara erişim ve açık deniz gücü kurar',
        50,
        ['focus_hist_rus_2'],
        '+1 Tersane · +550 Altın · +%8 Ticaret',
        {
          treasuryGold: 550,
          grantBuilding: { building: 'shipyard', levels: 1 },
        },
        { tradePct: 8, supplyCapPct: 6 },
        { gridCol: 1, gridRow: 3, mutuallyExclusiveGroup: 'hist_rus_pre_t3', upfrontTreasuryCost: 200 }
      ),
      makeHist(
        'focus_hist_rus_3b',
        3,
        'Kazak Süvarisi & Garnizon Alayları',
        'Sınır boylarında muazzam insan gücü seferberliği kurar (-3 İstikrar)',
        50,
        ['focus_hist_rus_2'],
        '+7.000 İG · +1 Kışla · +%12 İG Tavanı · -%6 Bakım (-3 İstikrar · +4 Saldırganlık)',
        {
          manpower: 7000,
          stability: -3,
          aggressiveExpansionDelta: 4,
          grantBuilding: { building: 'barracks', levels: 1 },
        },
        { manpowerCapPct: 12, armyUpkeepReductionPct: 6 },
        { gridCol: 2, gridRow: 3, mutuallyExclusiveGroup: 'hist_rus_pre_t3' }
      ),
      makeHist(
        'focus_hist_rus_3',
        4,
        'Avrasya Topçu Üstünlüğü',
        'Kitle orduları ve ağır ateş gücü sağlar',
        65,
        ['focus_hist_rus_3a', 'focus_hist_rus_3b'],
        '+350 Hafif / +220 Ağır · +%6 Savaş Gücü · -%6 Ordu Bakımı (+6 Saldırganlık)',
        { equipmentLight: 350, equipmentHeavy: 220, aggressiveExpansionDelta: 6 },
        { combatPowerPct: 6, armyUpkeepReductionPct: 6 },
        { anyPrerequisite: true, upfrontTreasuryCost: 240 }
      ),
    ],
    modern: [
      makeHist(
        'focus_hist_rus_mod1',
        1,
        'Ural & Sibirya Beş Yıllık Planı',
        'Zorunlu sanayileşme ağır halk baskısı ve istikrar maliyeti yaratır',
        35,
        [],
        '+450 Altın · +1 Fabrika · +%9 Üretim · +%10 İG Rezervi (-5 İstikrar)',
        {
          treasuryGold: 450,
          stability: -5,
          grantBuilding: { building: 'factory', levels: 1 },
        },
        { productionPct: 9, manpowerCapPct: 10 },
        {
          riskWarning: {
            label: 'Sanayi Kıtlığı Riski',
            severity: 'MEDIUM',
            chancePct: 24,
            title: 'Kırsal Tepki & Lojistik Sıkışması',
            penaltySummary: '-5 İstikrar · +1.5 Enflasyon',
            penalty: { stability: -5, inflationDelta: 1.5 },
          },
        }
      ),
      makeHist(
        'focus_hist_rus_mod2',
        2,
        'Kızıl Topçu & Tank Fabrikaları',
        'Kitlesel zırhlı ve hafif silah üretimine geçer',
        45,
        ['focus_hist_rus_mod1'],
        '+320 Hafif / +240 Ağır · +1 Silah Fab. · +%15 Askerî Üretim (+1.5 Enflasyon)',
        {
          equipmentLight: 320,
          equipmentHeavy: 240,
          inflationDelta: 1.5,
          grantBuilding: { building: 'artilleryFoundry', levels: 1 },
        },
        { militaryProdPct: 15 },
        { upfrontTreasuryCost: 200 }
      ),
      makeHist(
        'focus_hist_rus_mod3a',
        3,
        'Sovyet Bilim & Roket Enstitüsü',
        'Balistik ve ağır mühendislik araştırmalarını hızlandırır',
        50,
        ['focus_hist_rus_mod2'],
        '+1 Üniversite · +120 Miras · +%11 Araştırma',
        {
          legacyPoints: 120,
          grantBuilding: { building: 'university', levels: 1 },
        },
        { researchPct: 11, militaryProdPct: 6 },
        { gridCol: 1, gridRow: 3, mutuallyExclusiveGroup: 'hist_rus_mod_t3', upfrontTreasuryCost: 220 }
      ),
      makeHist(
        'focus_hist_rus_mod3b',
        3,
        'Demir Kuşak Tahkimat & Rezerv',
        'Geniş cephede derin savunma ve ikmal sağlar',
        50,
        ['focus_hist_rus_mod2'],
        '+1 Kale · +7.500 İG · +%10 İkmal · -%6 Bakım (+5 Saldırganlık)',
        {
          manpower: 7500,
          aggressiveExpansionDelta: 5,
          grantBuilding: { building: 'fortress', levels: 1 },
        },
        { supplyCapPct: 10, armyUpkeepReductionPct: 6 },
        { gridCol: 2, gridRow: 3, mutuallyExclusiveGroup: 'hist_rus_mod_t3' }
      ),
      makeHist(
        'focus_hist_rus_mod3',
        4,
        'Derin Harekât & İkmal Doktrini',
        'Geniş cephe ikmali ve taarruz dayanıklılığı kazandırır',
        65,
        ['focus_hist_rus_mod3a', 'focus_hist_rus_mod3b'],
        '+8.000 İG · +1 Avantaj · +%12 İkmal · +%6 Savaş Gücü',
        { manpower: 8000, techAdvantagePoints: 1 },
        { supplyCapPct: 12, combatPowerPct: 6 },
        { anyPrerequisite: true }
      ),
    ],
  },
  {
    nationIds: ['826'], // İngiltere / Britanya
    preIndustrial: [
      makeHist(
        'focus_hist_uk_1',
        1,
        'Kraliyet Donanma Şartı',
        'Ada tersaneleri ve deniz ticareti imtiyazlarını genişletir',
        35,
        [],
        '+600 Altın · +1 Tersane · +%10 Ticaret',
        {
          treasuryGold: 600,
          grantBuilding: { building: 'shipyard', levels: 1 },
        },
        { tradePct: 10 }
      ),
      makeHist(
        'focus_hist_uk_2',
        2,
        'Denizaşırı Kumpanya & Ticaret Filosu',
        'Okyanus ötesi ticaret yolları ve hazine akışını katlar',
        45,
        ['focus_hist_uk_1'],
        '+750 Altın · +1 Ticaret Merkezi · +%12 Ticaret · +%6 Vergi',
        {
          treasuryGold: 750,
          grantBuilding: { building: 'tradeHub', levels: 1 },
        },
        { tradePct: 12, taxPct: 6 }
      ),
      makeHist(
        'focus_hist_uk_3a',
        3,
        'Woolwich Kraliyet Cephaneliği',
        'Seferî ordular için deniz aşırı silah sevkiyatı kurar',
        50,
        ['focus_hist_uk_2'],
        '+260 Tüfek / +180 Topçu · +1 Tophâne · +%13 Askerî Üretim',
        {
          equipmentLight: 260,
          equipmentHeavy: 180,
          grantBuilding: { building: 'artilleryFoundry', levels: 1 },
        },
        { militaryProdPct: 13 },
        { gridCol: 1, gridRow: 3, mutuallyExclusiveGroup: 'hist_uk_pre_t3', upfrontTreasuryCost: 210 }
      ),
      makeHist(
        'focus_hist_uk_3b',
        3,
        'Buhar & Manchester Tekstil Devrimi',
        'Erken sanayileşme ile üretim ve inşaat hızını artırır (-4 İstikrar)',
        50,
        ['focus_hist_uk_2'],
        '+650 Altın · +1 Fabrika · +%12 Sivil Üretim (-4 İstikrar)',
        {
          treasuryGold: 650,
          stability: -4,
          grantBuilding: { building: 'factory', levels: 1 },
        },
        { productionPct: 12, constructionSpeedPct: 8 },
        {
          gridCol: 2,
          gridRow: 3,
          mutuallyExclusiveGroup: 'hist_uk_pre_t3',
          riskWarning: {
            label: 'İşçi Ayaklanması Riski',
            severity: 'MEDIUM',
            chancePct: 22,
            title: 'Sanayi Kenti Çalkantısı',
            penaltySummary: '-4 İstikrar · -180 Altın',
            penalty: { stability: -4, treasuryGold: -180 },
          },
        }
      ),
      makeHist(
        'focus_hist_uk_4',
        4,
        'Dalgaların Hakimi · Pax Britannica',
        'Küresel deniz hegemonyası diğer büyük güçleri alarma geçirir',
        65,
        ['focus_hist_uk_3a', 'focus_hist_uk_3b'],
        '+1 Avantaj · +140 Miras · +%9 Araştırma · +%6 Savaş Gücü (+7 Saldırganlık)',
        { techAdvantagePoints: 1, legacyPoints: 140, aggressiveExpansionDelta: 7 },
        { researchPct: 9, combatPowerPct: 6 },
        { anyPrerequisite: true, upfrontTreasuryCost: 240 }
      ),
    ],
    modern: [
      makeHist(
        'focus_hist_uk_mod1',
        1,
        'Ada Savunma & Kraliyet Tersaneleri',
        'Deniz devriyesi ve kıyı hava savunmasını tahkim eder',
        35,
        [],
        '+500 Altın · +1 Tersane · +%10 İkmal · +%8 Ticaret',
        {
          treasuryGold: 500,
          grantBuilding: { building: 'shipyard', levels: 1 },
        },
        { supplyCapPct: 10, tradePct: 8 }
      ),
      makeHist(
        'focus_hist_uk_mod2',
        2,
        'Gölge Fabrikalar & Hava Üretimi',
        'Sivil sanayiyi stratejik savunma üretimine bağlar',
        45,
        ['focus_hist_uk_mod1'],
        '+260 Hafif / +200 Ağır · +1 Fabrika · +%13 Askerî Üretim',
        {
          equipmentLight: 260,
          equipmentHeavy: 200,
          grantBuilding: { building: 'factory', levels: 1 },
        },
        { militaryProdPct: 13 }
      ),
      makeHist(
        'focus_hist_uk_mod3',
        3,
        'Oxford & Bletchley Bilim Konseyi',
        'Radar, şifre kırma ve yüksek teknoloji araştırmalarını katlar',
        55,
        ['focus_hist_uk_mod2'],
        '+1 Avantaj · +1 Üniversite · +%12 Araştırma · +%6 Savaş Gücü',
        {
          techAdvantagePoints: 1,
          grantBuilding: { building: 'university', levels: 1 },
        },
        { researchPct: 12, combatPowerPct: 6 }
      ),
    ],
  },
  {
    nationIds: ['250'], // Fransa
    preIndustrial: [
      makeHist(
        'focus_hist_fra_1',
        1,
        'Merkezî Krallık & Maliye Islahı',
        'Vergi toplama ve krallık otoritesini merkezileştirir',
        35,
        [],
        '+550 Altın · +6 İstikrar · +%8 Vergi',
        { treasuryGold: 550, stability: 6 },
        { taxPct: 8 }
      ),
      makeHist(
        'focus_hist_fra_2',
        2,
        'Vauban Kaleleri & Topçu Birliği',
        'Sınır tahkimatı ve ağır batarya ateş gücünü yükseltir',
        45,
        ['focus_hist_fra_1'],
        '+1 Kale · +180 Topçu · +%12 İkmal · +%5 Savaş Gücü',
        {
          equipmentHeavy: 180,
          grantBuilding: { building: 'fortress', levels: 1 },
        },
        { supplyCapPct: 12, combatPowerPct: 5 },
        { upfrontTreasuryCost: 160 }
      ),
      makeHist(
        'focus_hist_fra_3',
        3,
        'Grande Armée & Aydınlanma Akademisi',
        'Büyük seferî kolordular Avrupa dengelerini sarsar',
        60,
        ['focus_hist_fra_2'],
        '+5.500 İG · +1 Avantaj · +140 Miras · +%9 Araştırma · +%6 Savaş Gücü (-4 İstikrar · +8 Saldırganlık)',
        { manpower: 5500, techAdvantagePoints: 1, legacyPoints: 140, stability: -4, aggressiveExpansionDelta: 8 },
        { researchPct: 9, combatPowerPct: 6 },
        {
          riskWarning: {
            label: 'Koalisyon Riski',
            severity: 'HIGH',
            chancePct: 26,
            title: 'Kıta Koalisyonları & İç Baskı',
            penaltySummary: '+7 Saldırganlık · -3 İstikrar',
            penalty: { aggressiveExpansionDelta: 7, stability: -3 },
          },
        }
      ),
    ],
    modern: [
      makeHist(
        'focus_hist_fra_mod1',
        1,
        'Üçüncü Cumhuriyet & Sanayi İstikrarı',
        'Mali istikrarı ve savunma harcamalarını dengeler',
        35,
        [],
        '+550 Altın · +8 İstikrar · +%8 Vergi',
        { treasuryGold: 550, stability: 8 },
        { taxPct: 8 }
      ),
      makeHist(
        'focus_hist_fra_mod2',
        2,
        'Sınır Tahkimatı & Zırhlı Modernizasyon',
        'Ağır tahkimat bütçeyi ve enflasyonu zorlar',
        45,
        ['focus_hist_fra_mod1'],
        '+260 Hafif / +220 Ağır · +1 Kale · +%13 Askerî Üretim (+1.5 Enflasyon)',
        {
          equipmentLight: 260,
          equipmentHeavy: 220,
          inflationDelta: 1.5,
          grantBuilding: { building: 'fortress', levels: 1 },
        },
        { militaryProdPct: 13, supplyCapPct: 8 },
        { upfrontTreasuryCost: 220 }
      ),
      makeHist(
        'focus_hist_fra_mod3',
        3,
        'Avrupa Diplomasisi & Teknoloji Hamlesi',
        'Araştırma kurumlarını ve stratejik caydırıcılığı zirveye taşır',
        60,
        ['focus_hist_fra_mod2'],
        '+1 Avantaj · +60 Diplomasi · +%11 Araştırma · +%6 Savaş Gücü (+5 Saldırganlık)',
        { techAdvantagePoints: 1, diplomaticPoints: 60, aggressiveExpansionDelta: 5 },
        { researchPct: 11, combatPowerPct: 6 }
      ),
    ],
  },
  {
    nationIds: ['840'], // ABD
    preIndustrial: [
      makeHist(
        'focus_hist_usa_1',
        1,
        'Anayasal Birlik & Kıta Ticareti',
        'Federal maliyeyi ve iç pazarı kurumsallaştırır',
        35,
        [],
        '+650 Altın · +100 Miras · +%9 Ticaret',
        { treasuryGold: 650, legacyPoints: 100 },
        { tradePct: 9 }
      ),
      makeHist(
        'focus_hist_usa_2',
        2,
        'Batıya Genişleme & Demiryolu',
        'Üretim, tarım ve sanayi altyapısını kıtaya yayar',
        45,
        ['focus_hist_usa_1'],
        '+1 Fabrika · +4.500 İG · +%10 İnşaat Hızı · +%9 Üretim',
        {
          manpower: 4500,
          grantBuilding: { building: 'factory', levels: 1 },
        },
        { constructionSpeedPct: 10, productionPct: 9 }
      ),
      makeHist(
        'focus_hist_usa_3',
        3,
        'İki Okyanus Tersaneleri',
        'Atlantik ve Pasifik için sanayi ve donanma temeli atar',
        60,
        ['focus_hist_usa_2'],
        '+1 Tersane · +260 Tüfek / +160 Topçu · +1 Avantaj · +%6 Savaş Gücü',
        {
          equipmentLight: 260,
          equipmentHeavy: 160,
          techAdvantagePoints: 1,
          aggressiveExpansionDelta: 6,
          grantBuilding: { building: 'shipyard', levels: 1 },
        },
        { combatPowerPct: 6, researchPct: 8 },
        { upfrontTreasuryCost: 220 }
      ),
    ],
    modern: [
      makeHist(
        'focus_hist_usa_mod1',
        1,
        'Kıta Devrimi & Endüstriyel Finans',
        'Devasa sivil fabrika ve sermaye kapasitesini harekete geçirir',
        35,
        [],
        '+800 Altın · +1 Fabrika · +%10 Üretim · +%8 Ticaret (+1.2 Enflasyon)',
        {
          treasuryGold: 800,
          inflationDelta: 1.2,
          grantBuilding: { building: 'factory', levels: 1 },
        },
        { productionPct: 10, tradePct: 8 }
      ),
      makeHist(
        'focus_hist_usa_mod2',
        2,
        'Demokrasinin Cephaneliği',
        'Seri silah üretimi enflasyonu artırıp sivil payı kısar',
        45,
        ['focus_hist_usa_mod1'],
        '+340 Hafif / +280 Ağır · +1 Silah Fab. · +%16 Askerî Üretim (+1.8 Enflasyon · -%4 Sivil)',
        {
          equipmentLight: 340,
          equipmentHeavy: 280,
          inflationDelta: 1.8,
          grantBuilding: { building: 'artilleryFoundry', levels: 1 },
        },
        { militaryProdPct: 16, productionPct: -4 },
        { upfrontTreasuryCost: 240 }
      ),
      makeHist(
        'focus_hist_usa_mod3',
        3,
        'İki Okyanus Filosu & Ar-Ge Zirvesi',
        'Küresel deniz-hava projeksiyonu büyük güçlerin tepkisini çekebilir',
        60,
        ['focus_hist_usa_mod2'],
        '+1 Tersane · +1 Avantaj · +%12 Araştırma · +%7 Savaş Gücü (+7 Saldırganlık)',
        {
          techAdvantagePoints: 1,
          aggressiveExpansionDelta: 7,
          grantBuilding: { building: 'shipyard', levels: 1 },
        },
        { researchPct: 12, combatPowerPct: 7 },
        {
          riskWarning: {
            label: 'Okyanus Gerilimi',
            severity: 'MEDIUM',
            chancePct: 22,
            title: 'Küresel Deniz Silahlanma Yarışı',
            penaltySummary: '+6 Saldırganlık · -250 Altın',
            penalty: { aggressiveExpansionDelta: 6, treasuryGold: -250 },
          },
        }
      ),
    ],
  },
  {
    nationIds: ['392', '156', '380'], // Japonya, Çin, İtalya
    preIndustrial: [
      makeHist(
        'focus_hist_east_1',
        1,
        'Hanedan & Şehir Loncaları Islahı',
        'Vergi, üretim ve saray otoritesini güçlendirir',
        35,
        [],
        '+500 Altın · +110 Miras · +6 İstikrar · +%7 Vergi',
        { treasuryGold: 500, legacyPoints: 110, stability: 6 },
        { taxPct: 7 }
      ),
      makeHist(
        'focus_hist_east_2',
        2,
        'İmparatorluk Cephaneliği & Donanma',
        'Kıyı tersaneleri ve düzenli silah üretimini artırır',
        45,
        ['focus_hist_east_1'],
        '+240 Tüfek / +160 Topçu · +1 Tersane · +%12 Askerî Üretim',
        {
          equipmentLight: 240,
          equipmentHeavy: 160,
          grantBuilding: { building: 'shipyard', levels: 1 },
        },
        { militaryProdPct: 12, supplyCapPct: 8 }
      ),
      makeHist(
        'focus_hist_east_3',
        3,
        'Doğu Bilim & Büyük Savunma Doktrini',
        'Disiplinli ordu ve kadim bilim kurumlarını harmanlar',
        60,
        ['focus_hist_east_2'],
        '+5.500 İG · +1 Avantaj · +%9 Araştırma · +%6 Savaş Gücü',
        { manpower: 5500, techAdvantagePoints: 1 },
        { researchPct: 9, combatPowerPct: 6 }
      ),
    ],
    modern: [
      makeHist(
        'focus_hist_east_mod1',
        1,
        'Hızlı Sanayileşme & İhracat Hamlesi',
        'Modern fabrikalar ve teknoloji transferiyle üretimi büyütür',
        35,
        [],
        '+600 Altın · +1 Fabrika · +%9 Üretim · +%8 İnşaat Hızı',
        {
          treasuryGold: 600,
          grantBuilding: { building: 'factory', levels: 1 },
        },
        { productionPct: 9, constructionSpeedPct: 8 }
      ),
      makeHist(
        'focus_hist_east_mod2',
        2,
        'Deniz & Hava Savunma Sanayii',
        'Ağır tersane ve ileri harp teçhizatını yerlileştirir',
        45,
        ['focus_hist_east_mod1'],
        '+280 Hafif / +220 Ağır · +1 Tersane · +%14 Askerî Üretim',
        {
          equipmentLight: 280,
          equipmentHeavy: 220,
          grantBuilding: { building: 'shipyard', levels: 1 },
        },
        { militaryProdPct: 14 }
      ),
      makeHist(
        'focus_hist_east_mod3',
        3,
        'Yüksek Teknoloji & Stratejik Caydırıcılık',
        'Bilimsel atılım ve müşterek ateş gücünü zirveye taşır',
        60,
        ['focus_hist_east_mod2'],
        '+1 Avantaj · +150 Miras · +%11 Araştırma · +%6 Savaş Gücü',
        { techAdvantagePoints: 1, legacyPoints: 150, aggressiveExpansionDelta: 6 },
        { researchPct: 11, combatPowerPct: 6 },
        {
          upfrontTreasuryCost: 220,
          riskWarning: {
            label: 'Aşırı Büyüme Riski',
            severity: 'MEDIUM',
            chancePct: 22,
            title: 'Bölgesel Deniz Ablukası Tepkisi',
            penaltySummary: '+6 Saldırganlık · -3 İstikrar',
            penalty: { aggressiveExpansionDelta: 6, stability: -3 },
          },
        }
      ),
    ],
  },
  {
    nationIds: ['724', '040', '364', '818', '616'], // İspanya, Avusturya, İran, Mısır, Polonya
    preIndustrial: [
      makeHist(
        'focus_hist_reg_1',
        1,
        'İmparatorluk Divanı & Eyalet Seferberliği',
        'Köklü hanedan ve eyalet kaynaklarını merkezde toplar',
        35,
        [],
        '+450 Altın · +4.000 İG · +100 Miras · +%6 Vergi',
        { treasuryGold: 450, manpower: 4000, legacyPoints: 100 },
        { taxPct: 6 }
      ),
      makeHist(
        'focus_hist_reg_2',
        2,
        'Tercio & Kale Topçusu Reformu',
        'Karma piyade ve ateşli silah düzenini modernize eder (+5 Saldırganlık)',
        45,
        ['focus_hist_reg_1'],
        '+240 Tüfek / +160 Topçu · +1 Tophâne · +%13 Askerî Üretim (+5 Saldırganlık)',
        {
          equipmentLight: 240,
          equipmentHeavy: 160,
          aggressiveExpansionDelta: 5,
          grantBuilding: { building: 'artilleryFoundry', levels: 1 },
        },
        { militaryProdPct: 13 },
        { upfrontTreasuryCost: 160 }
      ),
      makeHist(
        'focus_hist_reg_3',
        3,
        'Tarihî Miras & Bölge Liderliği',
        'Bölge liderliği iddiası komşularda tepki doğurabilir',
        60,
        ['focus_hist_reg_2'],
        '+750 Altın · +1 Avantaj · +%8 Ticaret · +%6 Savaş Gücü (+6 Saldırganlık)',
        { treasuryGold: 750, techAdvantagePoints: 1, aggressiveExpansionDelta: 6 },
        { tradePct: 8, combatPowerPct: 6 },
        {
          riskWarning: {
            label: 'Eyalet Gerilimi',
            severity: 'MEDIUM',
            chancePct: 20,
            title: 'Bölgesel Rakip Koalisyon Tepkisi',
            penaltySummary: '-4 İstikrar · +5 Saldırganlık',
            penalty: { stability: -4, aggressiveExpansionDelta: 5 },
          },
        }
      ),
    ],
    modern: [
      makeHist(
        'focus_hist_reg_mod1',
        1,
        'Ulusal Kalkınma & Altyapı Programı',
        'Enerji, ulaşım ve temel üretim tesislerini büyütür',
        35,
        [],
        '+550 Altın · +1 Fabrika · +%8 Üretim · +%8 İnşaat Hızı',
        {
          treasuryGold: 550,
          grantBuilding: { building: 'factory', levels: 1 },
        },
        { productionPct: 8, constructionSpeedPct: 8 }
      ),
      makeHist(
        'focus_hist_reg_mod2',
        2,
        'Bölgesel Savunma & Cephanelik Modernizasyonu',
        'Düzenli ordu donanımını ve ikmal hatlarını yeniler (+5 Saldırganlık)',
        45,
        ['focus_hist_reg_mod1'],
        '+260 Hafif / +190 Ağır · +1 Silah Fab. · +%13 Askerî Üretim (+5 Saldırganlık)',
        {
          equipmentLight: 260,
          equipmentHeavy: 190,
          aggressiveExpansionDelta: 5,
          grantBuilding: { building: 'artilleryFoundry', levels: 1 },
        },
        { militaryProdPct: 13, supplyCapPct: 8 },
        { upfrontTreasuryCost: 170 }
      ),
      makeHist(
        'focus_hist_reg_mod3',
        3,
        'Stratejik Otonomi & Bilim Hamlesi',
        'Ekonomik direnci ve teknolojik bağımsızlığı artırır',
        60,
        ['focus_hist_reg_mod2'],
        '+1 Avantaj · +140 Miras · +5.000 İG · +%9 Araştırma (+5 Saldırganlık)',
        { techAdvantagePoints: 1, legacyPoints: 140, manpower: 5000, aggressiveExpansionDelta: 5 },
        { researchPct: 9, combatPowerPct: 5 },
        {
          riskWarning: {
            label: 'Dış Baskı Riski',
            severity: 'LOW',
            chancePct: 18,
            title: 'Ticaret Yaptırımı Gerilimi',
            penaltySummary: '-180 Altın · +4 Saldırganlık',
            penalty: { treasuryGold: -180, aggressiveExpansionDelta: 4 },
          },
        }
      ),
    ],
  },
];

export function getHistoricalFocusesForNation(
  nationId: string,
  gameMode: GameModeId = 'STANDARD_2026'
): NationalFocusDef[] {
  if (gameMode === 'WW2_1934') {
    const pack1934 = getHistoricalFocuses1934ForNation(nationId);
    if (pack1934.length > 0) return pack1934;
  }
  const pack = HISTORICAL_PACKS.find((p) => p.nationIds.includes(nationId));
  if (!pack) return [];
  const preIndustrial =
    gameMode === 'EMPIRES_1440' ||
    gameMode === 'EMPIRES_1512' ||
    gameMode === 'EMPIRES_1683' ||
    gameMode === 'SICK_MAN_1876';
  return preIndustrial ? [...pack.preIndustrial] : [...pack.modern];
}
