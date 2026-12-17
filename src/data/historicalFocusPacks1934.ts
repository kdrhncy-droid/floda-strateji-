import type {
  NationalFocusDef,
  NationalFocusGeopoliticalEffect,
  NationalFocusPassiveBonuses,
  NationalFocusReward,
  NationalFocusRiskWarning,
} from './nationalFocusTypes';

interface HistoricalCountryPack1934 {
  nationIds: string[];
  focuses: NationalFocusDef[];
}

function make1934(
  id: string,
  tier: 1 | 2 | 3 | 4 | 5 | 6,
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
    geopolitics?: NationalFocusGeopoliticalEffect;
    aiPreferredMinTick?: number;
    aiAvoidWhileAtWar?: boolean;
    aiWeightBoost?: number;
  }
): NationalFocusDef {
  return {
    id,
    branch: 'HISTORICAL',
    tier,
    gridCol: opts?.gridCol ?? 1,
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
    geopolitics: opts?.geopolitics,
    aiPreferredMinTick: opts?.aiPreferredMinTick,
    aiAvoidWhileAtWar: opts?.aiAvoidWhileAtWar,
    aiWeightBoost: opts?.aiWeightBoost,
  };
}

const HISTORICAL_PACKS_1934: HistoricalCountryPack1934[] = [
  {
    nationIds: ['792'], // Türkiye Cumhuriyeti (1934)
    focuses: [
      make1934(
        'focus_34_tur_inkilap',
        1,
        'Birinci Sanayi Planı & Devletçilik',
        'Sümerbank ve Etibank ile Anadolu sanayileşmesini başlatır',
        35,
        [],
        '+500 Altın · +1 Fabrika · +6 İstikrar · +%8 Üretim · +%8 İnşaat',
        {
          treasuryGold: 500,
          stability: 6,
          grantBuilding: { building: 'factory', levels: 1 },
        },
        { productionPct: 8, constructionSpeedPct: 8 },
        { gridCol: 0.5, gridRow: 1 }
      ),
      make1934(
        'focus_34_tur_montro',
        2,
        'Montrö Boğazlar Sözleşmesi',
        'İstanbul ve Çanakkale Boğazları üzerinde tam askerî egemenlik sağlar',
        40,
        ['focus_34_tur_inkilap'],
        '+1 Kale · +1 Tersane · +35 Diplomasi · +%8 İkmal · +%5 Savaş Gücü',
        {
          diplomaticPoints: 35,
          grantBuilding: { building: 'fortress', levels: 1 },
        },
        { supplyCapPct: 8, combatPowerPct: 5 },
        {
          gridCol: -0.2,
          gridRow: 2,
          geopolitics: {
            relationAdjustments: [
              { nationId: '826', delta: 15 },
              { nationId: '250', delta: 12 },
              { nationId: '643', delta: 12 },
            ],
            headline: 'Montrö Sözleşmesi ile Boğazlar tamamen Türk egemenliğine geçti.',
          },
        }
      ),
      make1934(
        'focus_34_tur_balkan',
        2,
        'Balkan Antantı & Sadâbâd Paktı',
        'Doğu ve batı sınırlarında bölgesel saldırmazlık kuşağı kurarak komşularla diplomatik güven sağlar.',
        40,
        ['focus_34_tur_inkilap'],
        '+45 Diplomasi · -4 Saldırganlık · +%7 Ticaret · Balkan & İran Saldırmazlık',
        { diplomaticPoints: 45, aggressiveExpansionDelta: -4 },
        { tradePct: 7 },
        {
          gridCol: 1.2,
          gridRow: 2,
          geopolitics: {
            signNonAggressionWithNationIds: ['300', '688', '642', '364', '368'],
            relationAdjustments: [
              { nationId: '300', delta: 18 },
              { nationId: '688', delta: 15 },
              { nationId: '364', delta: 18 },
            ],
            headline: 'Ankara öncülüğünde Balkan Antantı ve Sadâbâd Paktı imzalandı.',
          },
        }
      ),
      make1934(
        'focus_34_tur_rail_industry',
        2,
        'Anadolu Demiryolu & Şeker Fabrikaları',
        'İç pazarı ve maden havzalarını birbirine bağlayarak inşaat hızını ve sivil sanayiyi büyütür.',
        40,
        ['focus_34_tur_inkilap'],
        '+420 Altın · +1 Yol Ağı · +1 Darphane · +%8 İnşaat · +%6 Vergi',
        {
          treasuryGold: 420,
          grantBuilding: { building: 'roadNetwork', levels: 1 },
        },
        { constructionSpeedPct: 8, taxPct: 6 },
        { gridCol: 2.3, gridRow: 2 }
      ),
      make1934(
        'focus_34_tur_hatay',
        3,
        'Hatay Millî Davası (İskenderun Sancağı)',
        'Fransa üzerindeki diplomatik baskıyla Hatay’ın anavatana katılmasını ister',
        45,
        ['focus_34_tur_montro', 'focus_34_tur_balkan'],
        '+5.000 İG · +8 İstikrar · +80 Miras · Fransa’dan Hatay (İskenderun) Talebi',
        { manpower: 5000, stability: 8, legacyPoints: 80 },
        { manpowerCapPct: 6 },
        {
          gridCol: 0.5,
          gridRow: 3,
          anyPrerequisite: true,
          aiPreferredMinTick: 260,
          aiWeightBoost: 12,
          geopolitics: {
            territorialDemands: [
              {
                provinceIds: ['792_HTY'],
                targetNationId: '250',
                peacefulYieldChanceBias: 92,
                warOnRefusal: true,
                grantCore: true,
                regionLabel: 'Hatay (İskenderun Sancağı)',
              },
            ],
            headline: 'Hatay Halkoylaması ve Millî Meclis kararıyla Hatay davası sonuçlandı.',
          },
        }
      ),
      make1934(
        'focus_34_tur_axis',
        4,
        "Mihver'e Katıl (Berlin-Ankara Paktı)",
        'Almanya ve İtalya blokuna katılarak revizyonist yayılmacı siyaset izler',
        50,
        ['focus_34_tur_hatay'],
        '+280 Hafif / +220 Ağır · +1 Silah Fab. · +%8 Savaş Gücü · Almanya & İtalya İttifakı',
        {
          equipmentLight: 280,
          equipmentHeavy: 220,
          aggressiveExpansionDelta: 8,
          grantBuilding: { building: 'artilleryFoundry', levels: 1 },
        },
        { combatPowerPct: 8, militaryProdPct: 10 },
        {
          gridCol: -1,
          gridRow: 4,
          mutuallyExclusiveGroup: 'tur_34_alignment',
          upfrontTreasuryCost: 180,
          geopolitics: {
            shiftIdeology: 'AUTHORITARIAN',
            setAiPersonality: 'CONQUEROR',
            breakAlliancesWithNationIds: ['826', '250', '643'],
            joinAllianceWithNationIds: ['276', '380'],
            relationAdjustments: [
              { nationId: '276', delta: 45 },
              { nationId: '380', delta: 35 },
              { nationId: '826', delta: -35 },
              { nationId: '250', delta: -35 },
              { nationId: '643', delta: -35 },
            ],
            headline: 'Türkiye Cumhuriyeti Mihver Devletleri ile askerî ittifak paktı imzaladı!',
          },
        }
      ),
      make1934(
        'focus_34_tur_neutral',
        4,
        'Yurtta Sulh (Silahlı Tarafsızlık)',
        'Büyük güçler arasında denge ve silahlı tarafsızlık politikası yürütür',
        50,
        ['focus_34_tur_hatay'],
        '+750 Altın · +10 İstikrar · -8 Saldırganlık · +%10 İkmal · Büyük Güçlerle Saldırmazlık',
        { treasuryGold: 750, stability: 10, aggressiveExpansionDelta: -8 },
        { supplyCapPct: 10, taxPct: 9, researchPct: 8 },
        {
          gridCol: 0,
          gridRow: 4,
          mutuallyExclusiveGroup: 'tur_34_alignment',
          aiWeightBoost: 8,
          geopolitics: {
            setAiPersonality: 'DEFENDER',
            signNonAggressionWithNationIds: ['276', '826', '250', '643'],
            relationAdjustments: [
              { nationId: '276', delta: 15 },
              { nationId: '826', delta: 15 },
              { nationId: '250', delta: 15 },
              { nationId: '643', delta: 15 },
            ],
            headline: 'Ankara, tüm büyük güçlerle saldırmazlık ve silahlı tarafsızlık ilan etti.',
          },
        }
      ),
      make1934(
        'focus_34_tur_allies',
        4,
        "Müttefikler'e Katıl (Londra-Paris Paktı)",
        'Batı demokrasileriyle savunma ittifakı kurarak Akdeniz cephesine hazırlanır',
        50,
        ['focus_34_tur_hatay'],
        '+600 Altın · +1 Tersane · +50 Diplomasi · +%8 Ticaret · İngiltere & Fransa İttifakı',
        {
          treasuryGold: 600,
          diplomaticPoints: 50,
          grantBuilding: { building: 'shipyard', levels: 1 },
        },
        { tradePct: 8, combatPowerPct: 5, supplyCapPct: 6 },
        {
          gridCol: 1,
          gridRow: 4,
          mutuallyExclusiveGroup: 'tur_34_alignment',
          geopolitics: {
            shiftIdeology: 'DEMOCRACY',
            setAiPersonality: 'DEFENDER',
            breakAlliancesWithNationIds: ['276', '380'],
            joinAllianceWithNationIds: ['826', '250'],
            relationAdjustments: [
              { nationId: '826', delta: 45 },
              { nationId: '250', delta: 40 },
              { nationId: '276', delta: -35 },
              { nationId: '380', delta: -35 },
            ],
            headline: 'Türkiye, İngiltere ve Fransa ile Üçlü Savunma İttifakına katıldı!',
          },
        }
      ),
      make1934(
        'focus_34_tur_soviet',
        4,
        "Sovyetler'e Katıl (Ankara-Moskova Paktı)",
        'SSCB ile askerî ve endüstriyel ittifak kurarak Komintern cephesine yönelir',
        50,
        ['focus_34_tur_hatay'],
        '+240 Hafif / +200 Ağır · +1 Fabrika · +%14 Askerî Sanayi · SSCB İttifakı',
        {
          equipmentLight: 240,
          equipmentHeavy: 200,
          aggressiveExpansionDelta: 6,
          grantBuilding: { building: 'factory', levels: 1 },
        },
        { militaryProdPct: 14, manpowerCapPct: 8 },
        {
          gridCol: 2,
          gridRow: 4,
          mutuallyExclusiveGroup: 'tur_34_alignment',
          upfrontTreasuryCost: 160,
          geopolitics: {
            shiftIdeology: 'SOCIALIST',
            setAiPersonality: 'CONQUEROR',
            breakAlliancesWithNationIds: ['276', '380', '826', '250'],
            joinAllianceWithNationIds: ['643'],
            relationAdjustments: [
              { nationId: '643', delta: 50 },
              { nationId: '276', delta: -35 },
              { nationId: '826', delta: -25 },
            ],
            headline: 'Türkiye ve Sovyetler Birliği ortak savunma ve kalkınma paktı imzaladı!',
          },
        }
      ),
      make1934(
        'focus_34_tur_axis_war',
        5,
        'Musul & Levant Seferi',
        'Eski Misak-ı Millî toprakları ve Irak cephesi için taarruz başlatır',
        50,
        ['focus_34_tur_axis'],
        '+6.500 İG · +1 Avantaj · +%7 Savaş Gücü · Irak’a Savaş & Halep/Şam Talebi',
        { manpower: 6500, techAdvantagePoints: 1, aggressiveExpansionDelta: 10 },
        { combatPowerPct: 7 },
        {
          gridCol: -1,
          gridRow: 5,
          aiPreferredMinTick: 650,
          aiAvoidWhileAtWar: true,
          geopolitics: {
            territorialDemands: [
              {
                provinceIds: ['760_ALP', '760'],
                targetNationId: '250',
                peacefulYieldChanceBias: 12,
                warOnRefusal: true,
                grantCore: true,
                regionLabel: 'Halep & Şam',
              },
            ],
            declareWarOnNationIds: ['368'],
            warTitle: 'Misak-ı Millî & Levant Harekatı',
            headline: 'Türk orduları Musul ve Levant hattında taarruz başlattı!',
          },
        }
      ),
      make1934(
        'focus_34_tur_neutral_apex',
        5,
        'Oniki Ada Diplomasisi & Millî Zirve',
        'Rodos ve Oniki Ada için diplomatik girişimde bulunup yerli sanayiyi taçlandırır',
        55,
        ['focus_34_tur_neutral'],
        '+1 Avantaj · +150 Miras · +%10 Araştırma · İtalya’dan Rodos Diplomasisi',
        { techAdvantagePoints: 1, legacyPoints: 150 },
        { researchPct: 10, combatPowerPct: 5 },
        {
          gridCol: 0,
          gridRow: 5,
          aiPreferredMinTick: 650,
          geopolitics: {
            territorialDemands: [
              {
                provinceIds: ['300_RHO', '300_KOS'],
                targetNationId: '380',
                peacefulYieldChanceBias: 55,
                warOnRefusal: false,
                grantCore: true,
                regionLabel: 'Rodos & Oniki Ada',
              },
            ],
          },
        }
      ),
      make1934(
        'focus_34_tur_allies_war',
        5,
        'Akdeniz & Oniki Ada Harekatı',
        'Müttefik donanmasıyla birlikte İtalya’ya karşı Ege taarruzu açar',
        50,
        ['focus_34_tur_allies'],
        '+1 Avantaj · +5.500 İG · +%8 Savaş Gücü · İtalya’ya Savaş İlanı',
        { techAdvantagePoints: 1, manpower: 5500, aggressiveExpansionDelta: 6 },
        { combatPowerPct: 8, tradePct: 6 },
        {
          gridCol: 1,
          gridRow: 5,
          aiPreferredMinTick: 650,
          aiAvoidWhileAtWar: true,
          geopolitics: {
            declareWarOnNationIds: ['380'],
            warTitle: 'Ege & Oniki Ada Harekâtı',
            headline: 'Türkiye, Oniki Ada ve Ege güvenliği için İtalya’ya savaş açtı!',
          },
        }
      ),
      make1934(
        'focus_34_tur_soviet_war',
        5,
        'Kafkas-İran Müşterek Harekatı',
        'Sovyet birlikleriyle koordineli şekilde İran koridorunu kontrol altına alır',
        50,
        ['focus_34_tur_soviet'],
        '+1 Avantaj · +6.000 İG · +%8 Savaş Gücü · İran’a Savaş İlanı',
        { techAdvantagePoints: 1, manpower: 6000, aggressiveExpansionDelta: 8 },
        { combatPowerPct: 8, supplyCapPct: 6 },
        {
          gridCol: 2,
          gridRow: 5,
          aiPreferredMinTick: 650,
          aiAvoidWhileAtWar: true,
          geopolitics: {
            declareWarOnNationIds: ['364'],
            warTitle: 'Kafkasya & İran Koridoru Harekatı',
            headline: 'Türk-Sovyet ortak harekâtı ile İran cephesi açıldı!',
          },
        }
      ),
    ],
  },
  {
    nationIds: ['276'], // Nazi Almanyası (1934)
    focuses: [
      make1934(
        'focus_34_ger_rhineland',
        1,
        'Renanya & Dört Yıllık Silahlanma',
        'Versay kısıtlarını kırarak Ruhr silah sanayisini tam kapasiteye çıkarır',
        35,
        [],
        '+500 Altın · +1 Fabrika · +220 Hafif · +%10 Üretim · +%12 Askerî Üretim (+6 Saldırganlık)',
        {
          treasuryGold: 500,
          equipmentLight: 220,
          aggressiveExpansionDelta: 6,
          grantBuilding: { building: 'factory', levels: 1 },
        },
        { productionPct: 10, militaryProdPct: 12 },
        {
          gridCol: 1,
          gridRow: 1,
          aiWeightBoost: 10,
          geopolitics: {
            setAiPersonality: 'CONQUEROR',
            relationAdjustments: [{ nationId: '250', delta: -15 }],
            headline: 'Alman birlikleri Renanya’yı yeniden askerîleştirdi!',
          },
        }
      ),
      make1934(
        'focus_34_ger_anschluss',
        2,
        'Anschluss: Avusturya İlhakı',
        'Viyana üzerindeki baskıyla Avusturya’nın Reich’a katılmasını ister (Redde savaş)',
        45,
        ['focus_34_ger_rhineland'],
        '+6.500 İG · +160 Ağır · Avusturya’yı İlhak Talebi (Reddederse Savaş)',
        { manpower: 6500, equipmentHeavy: 160, aggressiveExpansionDelta: 10 },
        { manpowerCapPct: 8 },
        {
          gridCol: 1,
          gridRow: 2,
          aiPreferredMinTick: 220,
          aiAvoidWhileAtWar: true,
          aiWeightBoost: 12,
          geopolitics: {
            territorialDemands: [
              {
                annexNationId: '040',
                targetNationId: '040',
                peacefulYieldChanceBias: 82,
                warOnRefusal: true,
                grantCore: true,
                regionLabel: 'Avusturya (Anschluss)',
              },
            ],
            headline: 'Anschluss: Almanya Avusturya topraklarını birleştirme kararı aldı!',
          },
        }
      ),
      make1934(
        'focus_34_ger_sudeten',
        3,
        'Münih & Südetler Talebi',
        'Çekoslovakya’nın Südet sınır bölgesinin devrini talep eder (Redde savaş)',
        45,
        ['focus_34_ger_anschluss'],
        '+1 Silah Fab. · +240 Ağır · Çekoslovakya’dan Südetler Talebi (Redde Savaş)',
        {
          equipmentHeavy: 240,
          aggressiveExpansionDelta: 10,
          grantBuilding: { building: 'artilleryFoundry', levels: 1 },
        },
        { militaryProdPct: 10, combatPowerPct: 5 },
        {
          gridCol: 1,
          gridRow: 3,
          aiPreferredMinTick: 420,
          aiAvoidWhileAtWar: true,
          aiWeightBoost: 12,
          geopolitics: {
            territorialDemands: [
              {
                provinceIds: ['203_KLV', '203_LBC', '203_UST', '203_MST', '203_OSR'],
                targetNationId: '203',
                peacefulYieldChanceBias: 74,
                warOnRefusal: true,
                grantCore: true,
                regionLabel: 'Südetler',
              },
            ],
            headline: 'Münih Krizi: Almanya Südetler bölgesini talep etti!',
          },
        }
      ),
      make1934(
        'focus_34_ger_molotov',
        4,
        'Molotov-Ribbentrop Paktı',
        'Batı harekâtı öncesi Sovyetler Birliği ile saldırmazlık anlaşması imzalar',
        40,
        ['focus_34_ger_sudeten'],
        '+240 Ağır · -5 Saldırganlık · SSCB ile Saldırmazlık Paktı',
        { equipmentHeavy: 240, aggressiveExpansionDelta: -5 },
        { supplyCapPct: 8 },
        {
          gridCol: 0,
          gridRow: 4,
          mutuallyExclusiveGroup: 'ger_34_east_pact',
          aiPreferredMinTick: 540,
          aiWeightBoost: 10,
          geopolitics: {
            signNonAggressionWithNationIds: ['643'],
            relationAdjustments: [{ nationId: '643', delta: 35 }],
            headline: 'Berlin ve Moskova arasında Molotov-Ribbentrop Saldırmazlık Paktı imzalandı!',
          },
        }
      ),
      make1934(
        'focus_34_ger_anticomintern',
        4,
        'Anti-Komintern & Çelik Pakt',
        'İtalya ve Japonya ile ideolojik ve askerî bloku sertleştirir',
        40,
        ['focus_34_ger_sudeten'],
        '+1 Avantaj · +%7 Savaş Gücü · İtalya & Japonya İttifakı',
        { techAdvantagePoints: 1, aggressiveExpansionDelta: 6 },
        { combatPowerPct: 7 },
        {
          gridCol: 2,
          gridRow: 4,
          mutuallyExclusiveGroup: 'ger_34_east_pact',
          aiPreferredMinTick: 540,
          geopolitics: {
            joinAllianceWithNationIds: ['380', '392'],
            relationAdjustments: [{ nationId: '643', delta: -45 }],
            headline: 'Berlin-Roma-Tokyo Anti-Komintern Cephesi imzalandı!',
          },
        }
      ),
      make1934(
        'focus_34_ger_danzig',
        5,
        'Danzig veya Savaş! (Polonya Seferi)',
        'Polonya’dan Danzig Koridorunu talep eder; ret halinde II. Dünya Savaşı başlar',
        50,
        ['focus_34_ger_molotov', 'focus_34_ger_anticomintern'],
        '+320 Hafif / +280 Ağır · +%7 Savaş Gücü · Polonya’dan Danzig Talebi & Savaş',
        { equipmentLight: 320, equipmentHeavy: 280, aggressiveExpansionDelta: 12 },
        { combatPowerPct: 7, militaryProdPct: 8 },
        {
          gridCol: 1,
          gridRow: 5,
          anyPrerequisite: true,
          // Start ~80 days before 1 Sep 1939 so completion lands near Fall Weiss.
          aiPreferredMinTick: 1989,
          aiAvoidWhileAtWar: true,
          aiWeightBoost: 14,
          geopolitics: {
            territorialDemands: [
              {
                provinceIds: ['616_GDN'],
                targetNationId: '616',
                peacefulYieldChanceBias: 8,
                warOnRefusal: true,
                grantCore: true,
                regionLabel: 'Danzig Koridoru',
              },
            ],
            warTitle: 'Polonya Seferi (Fall Weiss)',
            headline: 'Danzig krizi savaşa dönüştü: Alman zırhlıları Polonya sınırını geçti!',
          },
        }
      ),
      make1934(
        'focus_34_ger_westfront',
        6,
        'Batı Yıldırım Harbi (Fall Gelb)',
        'Benelüks üzerinden Fransa’ya yıldırım taarruzu başlatır',
        50,
        ['focus_34_ger_danzig'],
        '+1 Avantaj · +300 Hafif · +%8 Savaş Gücü · Fransa & Benelüks’e Savaş',
        { techAdvantagePoints: 1, equipmentLight: 300, aggressiveExpansionDelta: 10 },
        { combatPowerPct: 8 },
        {
          gridCol: 0,
          gridRow: 6,
          // Start ~80 days before 10 May 1940.
          aiPreferredMinTick: 2241,
          geopolitics: {
            declareWarOnNationIds: ['250', '056', '528'],
            warTitle: 'Batı Cephesi Yıldırım Harekatı',
            headline: 'Fall Gelb başladı: Alman birlikleri Batı Cephesinde taarruza geçti!',
          },
        }
      ),
      make1934(
        'focus_34_ger_barbarossa',
        6,
        'Barbarossa Harekatı (Doğu Cephesi)',
        'Sovyetler Birliği’ne karşı tarihin en büyük doğu taarruzunu açar',
        55,
        ['focus_34_ger_danzig'],
        '+8.000 İG · +320 Ağır · +%8 Savaş Gücü · SSCB’ye Savaş İlanı',
        { manpower: 8000, equipmentHeavy: 320, aggressiveExpansionDelta: 12 },
        { combatPowerPct: 8, supplyCapPct: 6 },
        {
          gridCol: 2,
          gridRow: 6,
          // Start ~88 days before 22 Jun 1941.
          aiPreferredMinTick: 2641,
          aiAvoidWhileAtWar: true,
          geopolitics: {
            declareWarOnNationIds: ['643'],
            warTitle: 'Barbarossa Harekatı',
            headline: 'Barbarossa Harekatı başladı: Almanya ile SSCB arasında dev savaş patlak verdi!',
          },
        }
      ),
    ],
  },
  {
    nationIds: ['643'], // Sovyetler Birliği (1934)
    focuses: [
      make1934(
        'focus_34_sov_five_year',
        1,
        'İkinci Beş Yıllık Plan',
        'Ural ve Sibirya ağır sanayi komplekslerini hızla kurar',
        35,
        [],
        '+550 Altın · +1 Fabrika · +%10 Üretim · +%10 İG Rezervi (-4 İstikrar)',
        {
          treasuryGold: 550,
          stability: -4,
          grantBuilding: { building: 'factory', levels: 1 },
        },
        { productionPct: 10, manpowerCapPct: 10 },
        { gridCol: 1, gridRow: 1 }
      ),
      make1934(
        'focus_34_sov_red_army',
        2,
        'Kızıl Ordu & T-34 Zırhlı Reformu',
        'Kitlesel tank ve topçu üretim hatlarını harekete geçirir',
        45,
        ['focus_34_sov_five_year'],
        '+340 Hafif / +260 Ağır · +1 Silah Fab. · +%15 Askerî Üretim',
        {
          equipmentLight: 340,
          equipmentHeavy: 260,
          grantBuilding: { building: 'artilleryFoundry', levels: 1 },
        },
        { militaryProdPct: 15 },
        { gridCol: 1, gridRow: 2, upfrontTreasuryCost: 200 }
      ),
      make1934(
        'focus_34_sov_baltics',
        3,
        'Baltık Ültimatomu',
        'Letonya ve Estonya’dan güvenlik gerekçesiyle Sovyetlere katılım ister',
        45,
        ['focus_34_sov_red_army'],
        '+6.500 İG · Letonya & Estonya İlhak Talebi (Redde Savaş)',
        { manpower: 6500, aggressiveExpansionDelta: 8 },
        { supplyCapPct: 8 },
        {
          gridCol: 0,
          gridRow: 3,
          aiPreferredMinTick: 600,
          aiAvoidWhileAtWar: true,
          geopolitics: {
            territorialDemands: [
              {
                annexNationId: '428',
                targetNationId: '428',
                peacefulYieldChanceBias: 70,
                warOnRefusal: true,
                grantCore: true,
                regionLabel: 'Letonya',
              },
              {
                annexNationId: '233',
                targetNationId: '233',
                peacefulYieldChanceBias: 70,
                warOnRefusal: true,
                grantCore: true,
                regionLabel: 'Estonya',
              },
            ],
            headline: 'Moskova, Baltık cumhuriyetlerine ültimatom gönderdi!',
          },
        }
      ),
      make1934(
        'focus_34_sov_winter_war',
        3,
        'Karelya & Kış Savaşı (Finlandiya)',
        'Leningrad güvenliği için Finlandiya’dan Viipuri bölgesini ister (Redde savaş)',
        45,
        ['focus_34_sov_red_army'],
        '+1 Kale · +220 Ağır · Finlandiya’dan Viipuri Talebi (Redde Savaş)',
        {
          equipmentHeavy: 220,
          aggressiveExpansionDelta: 8,
          grantBuilding: { building: 'fortress', levels: 1 },
        },
        { armyUpkeepReductionPct: 6 },
        {
          gridCol: 2,
          gridRow: 3,
          // Start ~72 days before 30 Nov 1939.
          aiPreferredMinTick: 2087,
          aiAvoidWhileAtWar: true,
          geopolitics: {
            territorialDemands: [
              {
                provinceIds: ['643_VBG'],
                targetNationId: '246',
                peacefulYieldChanceBias: 15,
                warOnRefusal: true,
                grantCore: true,
                regionLabel: 'Karelya (Viipuri)',
              },
            ],
            warTitle: 'Kış Savaşı (Sovyet-Fin Savaşı)',
            headline: 'Karelya krizi: Kızıl Ordu Finlandiya sınırında harekete geçti!',
          },
        }
      ),
      make1934(
        'focus_34_sov_comintern',
        4,
        'Komintern & Büyük Vatan Savunması',
        'Derin ikmal ve sonsuz ihtiyat doktriniyle Kızıl Orduyu zirveye taşır',
        55,
        ['focus_34_sov_baltics', 'focus_34_sov_winter_war'],
        '+10.000 İG · +1 Avantaj · +%10 İkmal · +%7 Savaş Gücü',
        { manpower: 10000, techAdvantagePoints: 1 },
        { supplyCapPct: 10, combatPowerPct: 7 },
        { gridCol: 1, gridRow: 4, anyPrerequisite: true }
      ),
    ],
  },
  {
    nationIds: ['380'], // İtalya Krallığı (1934)
    focuses: [
      make1934(
        'focus_34_ita_autarky',
        1,
        'Otarşi & Fiat-Ansaldo Sanayisi',
        'Yerli silah ve zırhlı üretim tesislerini büyütür',
        35,
        [],
        '+500 Altın · +1 Fabrika · +180 Hafif · +%9 Üretim',
        {
          treasuryGold: 500,
          equipmentLight: 180,
          grantBuilding: { building: 'factory', levels: 1 },
        },
        { productionPct: 9 },
        { gridCol: 1, gridRow: 1 }
      ),
      make1934(
        'focus_34_ita_ethiopia',
        2,
        'Habeşistan Seferi',
        'Doğu Afrika’da yeni Roma İmparatorluğu için Etiyopya’ya savaş açar',
        40,
        ['focus_34_ita_autarky'],
        '+240 Hafif / +160 Ağır · +%6 Savaş Gücü · Etiyopya’ya Savaş İlanı',
        { equipmentLight: 240, equipmentHeavy: 160, aggressiveExpansionDelta: 8 },
        { combatPowerPct: 6 },
        {
          gridCol: 1,
          gridRow: 2,
          // Start ~64 days before 3 Oct 1935.
          aiPreferredMinTick: 576,
          aiAvoidWhileAtWar: true,
          geopolitics: {
            setAiPersonality: 'CONQUEROR',
            declareWarOnNationIds: ['231'],
            warTitle: 'Habeşistan Seferi',
            headline: 'İtalya Krallığı, Habeşistan İmparatorluğu’na savaş ilan etti!',
          },
        }
      ),
      make1934(
        'focus_34_ita_albania',
        3,
        'Arnavutluk İlhakı',
        'Adriyatik kapısını kilitlemek için Arnavutluk’un birleşmesini talep eder',
        40,
        ['focus_34_ita_ethiopia'],
        '+5.000 İG · +1 Tersane · Arnavutluk’u İlhak Talebi (Redde Savaş)',
        {
          manpower: 5000,
          aggressiveExpansionDelta: 7,
          grantBuilding: { building: 'shipyard', levels: 1 },
        },
        { supplyCapPct: 8 },
        {
          gridCol: 0,
          gridRow: 3,
          aiPreferredMinTick: 560,
          aiAvoidWhileAtWar: true,
          geopolitics: {
            territorialDemands: [
              {
                annexNationId: '008',
                targetNationId: '008',
                peacefulYieldChanceBias: 72,
                warOnRefusal: true,
                grantCore: true,
                regionLabel: 'Arnavutluk',
              },
            ],
            headline: 'Roma hükümeti Arnavutluk üzerinde himaye ve ilhak ilan etti!',
          },
        }
      ),
      make1934(
        'focus_34_ita_steel_pact',
        3,
        'Çelik Pakt & Mihver İşbirliği',
        'Almanya ve Japonya ile ortak taarruz ve teknoloji anlaşması kurar',
        40,
        ['focus_34_ita_ethiopia'],
        '+1 Silah Fab. · +%14 Askerî Sanayi · Almanya & Japonya İttifakı',
        { grantBuilding: { building: 'artilleryFoundry', levels: 1 } },
        { militaryProdPct: 14, researchPct: 6 },
        {
          gridCol: 2,
          gridRow: 3,
          geopolitics: {
            joinAllianceWithNationIds: ['276', '392'],
            relationAdjustments: [
              { nationId: '276', delta: 35 },
              { nationId: '392', delta: 25 },
            ],
          },
        }
      ),
      make1934(
        'focus_34_ita_mare_nostrum',
        4,
        'Mare Nostrum & Yunanistan Seferi',
        'Akdeniz hâkimiyeti için Yunanistan’a ültimatom verip savaş açar',
        55,
        ['focus_34_ita_albania', 'focus_34_ita_steel_pact'],
        '+1 Avantaj · +1 Tersane · +%7 Savaş Gücü · Yunanistan’a Savaş İlanı',
        {
          techAdvantagePoints: 1,
          aggressiveExpansionDelta: 9,
          grantBuilding: { building: 'shipyard', levels: 1 },
        },
        { combatPowerPct: 7, tradePct: 6 },
        {
          gridCol: 1,
          gridRow: 4,
          anyPrerequisite: true,
          // Start ~88 days before 28 Oct 1940.
          aiPreferredMinTick: 2404,
          aiAvoidWhileAtWar: true,
          geopolitics: {
            declareWarOnNationIds: ['300'],
            warTitle: 'Yunanistan Seferi',
            headline: 'İtalya Akdeniz’de taarruza geçti: Yunanistan cephesi açıldı!',
          },
        }
      ),
    ],
  },
  {
    nationIds: ['392'], // Japon İmparatorluğu (1934)
    focuses: [
      make1934(
        'focus_34_jap_zaibatsu',
        1,
        'Zaibatsu Ağır Sanayi & Mançurya',
        'Ağır sanayi tekelleri ve tersanelerle imparatorluk üretimini büyütür',
        35,
        [],
        '+600 Altın · +1 Fabrika · +1 Tersane · +%10 Üretim',
        {
          treasuryGold: 600,
          grantBuilding: { building: 'factory', levels: 1 },
        },
        { productionPct: 10, tradePct: 6 },
        { gridCol: 1, gridRow: 1 }
      ),
      make1934(
        'focus_34_jap_marco_polo',
        2,
        'Marco Polo Köprüsü & Çin Seferi',
        'Kuzey Çin sınırındaki çatışmayı büyüterek Çin Cumhuriyeti’ne savaş açar',
        45,
        ['focus_34_jap_zaibatsu'],
        '+300 Hafif / +220 Ağır · +%7 Savaş Gücü · Çin’e Savaş İlanı',
        { equipmentLight: 300, equipmentHeavy: 220, aggressiveExpansionDelta: 10 },
        { combatPowerPct: 7, militaryProdPct: 10 },
        {
          gridCol: 1,
          gridRow: 2,
          // Start ~72 days before 7 Jul 1937.
          aiPreferredMinTick: 1211,
          aiAvoidWhileAtWar: true,
          geopolitics: {
            setAiPersonality: 'CONQUEROR',
            declareWarOnNationIds: ['156'],
            warTitle: 'İkinci Çin-Japon Savaşı',
            headline: 'Marco Polo Köprüsü olayı sonrası Japonya Çin’e tam taarruz başlattı!',
          },
        }
      ),
      make1934(
        'focus_34_jap_kantai',
        3,
        'Kantai Kessen & Uçak Gemisi Filosu',
        'Pasifik donanma doktriniyle deniz ateş gücünü artırır',
        50,
        ['focus_34_jap_marco_polo'],
        '+1 Tersane · +220 Ağır · +%10 İkmal · +%7 Savaş Gücü',
        {
          equipmentHeavy: 220,
          grantBuilding: { building: 'shipyard', levels: 1 },
        },
        { supplyCapPct: 10, combatPowerPct: 7 },
        { gridCol: 0, gridRow: 3, mutuallyExclusiveGroup: 'jap_34_doctrine' }
      ),
      make1934(
        'focus_34_jap_south',
        3,
        'Güney Hamlesi & Pasifik Meydan Okuması',
        'Batılı güçlerin sömürge kaynaklarına yönelerek gerilimi tırmandırır',
        50,
        ['focus_34_jap_marco_polo'],
        '+1 Avantaj · +8.000 İG · +%10 Araştırma · ABD & Britanya ile Gerilim',
        { techAdvantagePoints: 1, manpower: 8000, aggressiveExpansionDelta: 8 },
        { researchPct: 10, combatPowerPct: 6 },
        {
          gridCol: 2,
          gridRow: 3,
          mutuallyExclusiveGroup: 'jap_34_doctrine',
          geopolitics: {
            relationAdjustments: [
              { nationId: '840', delta: -45 },
              { nationId: '826', delta: -45 },
            ],
            headline: 'Tokyo, Pasifik kaynakları için Güney Hamlesi doktrinini ilan etti!',
          },
        }
      ),
    ],
  },
  {
    nationIds: ['826'], // Britanya İmparatorluğu (1934)
    focuses: [
      make1934(
        'focus_34_uk_rearm',
        1,
        'Gölge Fabrikalar & Yeniden Silahlanma',
        'Kıta gerginliğine karşı sivil fabrikaları savunma üretimine hazırlar',
        35,
        [],
        '+600 Altın · +1 Fabrika · +240 Hafif · +%12 Askerî Üretim',
        {
          treasuryGold: 600,
          equipmentLight: 240,
          grantBuilding: { building: 'factory', levels: 1 },
        },
        { militaryProdPct: 12, supplyCapPct: 8 },
        { gridCol: 1, gridRow: 1 }
      ),
      make1934(
        'focus_34_uk_polish_guarantee',
        2,
        'Polonya & Balkan Garantisi',
        'Polonya, Romanya ve Yunanistan ile savunma paktı kurarak Alman yayılmasını çevirir',
        45,
        ['focus_34_uk_rearm'],
        '+50 Diplomasi · +%6 Savaş Gücü · Polonya, Romanya & Yunanistan İttifakı',
        { diplomaticPoints: 50 },
        { combatPowerPct: 6 },
        {
          gridCol: 0,
          gridRow: 2,
          mutuallyExclusiveGroup: 'uk_34_policy',
          geopolitics: {
            joinAllianceWithNationIds: ['616', '642', '300'],
            relationAdjustments: [
              { nationId: '616', delta: 30 },
              { nationId: '276', delta: -25 },
            ],
            headline: 'Londra, Polonya ve Balkan devletlerinin bağımsızlığına askerî garanti verdi!',
          },
        }
      ),
      make1934(
        'focus_34_uk_appease',
        2,
        'Yatıştırma & İmparatorluk Ticareti',
        'Avrupa’da geçici sulh arayıp Dominyon ticaret gelirlerini büyütür',
        45,
        ['focus_34_uk_rearm'],
        '+950 Altın · +1 Ticaret Merkezi · +%14 Ticaret · Almanya ile Saldırmazlık',
        {
          treasuryGold: 950,
          grantBuilding: { building: 'tradeHub', levels: 1 },
        },
        { tradePct: 14, taxPct: 6 },
        {
          gridCol: 2,
          gridRow: 2,
          mutuallyExclusiveGroup: 'uk_34_policy',
          geopolitics: {
            signNonAggressionWithNationIds: ['276'],
            relationAdjustments: [{ nationId: '276', delta: 15 }],
          },
        }
      ),
      make1934(
        'focus_34_uk_radar',
        3,
        'Radar Zinciri & Bletchley Park',
        'Şifre çözme ve erken uyarı radarıyla savunma üstünlüğü kurar',
        55,
        ['focus_34_uk_polish_guarantee', 'focus_34_uk_appease'],
        '+1 Avantaj · +1 Üniversite · +%12 Araştırma · +%7 Savaş Gücü',
        {
          techAdvantagePoints: 1,
          grantBuilding: { building: 'university', levels: 1 },
        },
        { researchPct: 12, combatPowerPct: 7 },
        { gridCol: 1, gridRow: 3, anyPrerequisite: true }
      ),
    ],
  },
  {
    nationIds: ['250'], // Üçüncü Fransız Cumhuriyeti (1934)
    focuses: [
      make1934(
        'focus_34_fra_maginot',
        1,
        'Majino Hattı Tahkimatları',
        'Doğu sınırını betonarme kaleler ve ağır toplarla zırhlar',
        35,
        [],
        '+1 Kale · +220 Ağır · +%14 İkmal · +%8 Vergi',
        {
          equipmentHeavy: 220,
          grantBuilding: { building: 'fortress', levels: 1 },
        },
        { supplyCapPct: 14, taxPct: 8 },
        { gridCol: 1, gridRow: 1 }
      ),
      make1934(
        'focus_34_fra_little_entente',
        2,
        'Küçük Antant & Doğu Kalkanı',
        'Çekoslovakya, Polonya, Romanya ve Yugoslavya ile savunma ittifakını güçlendirir',
        45,
        ['focus_34_fra_maginot'],
        '+50 Diplomasi · +%6 Savaş Gücü · Çekoslovakya & Polonya Blok İttifakı',
        { diplomaticPoints: 50 },
        { combatPowerPct: 6, militaryProdPct: 8 },
        {
          gridCol: 0,
          gridRow: 2,
          mutuallyExclusiveGroup: 'fra_34_policy',
          geopolitics: {
            joinAllianceWithNationIds: ['203', '616', '642', '688'],
            relationAdjustments: [
              { nationId: '203', delta: 25 },
              { nationId: '616', delta: 25 },
            ],
            headline: 'Paris, Orta Avrupa’daki Küçük Antant ittifakını askerî olarak pekiştirdi!',
          },
        }
      ),
      make1934(
        'focus_34_fra_popular_front',
        2,
        'Halk Cephesi Reformları',
        'İç siyasi gerilimi yatıştırıp sanayi istikrarını yükseltir',
        45,
        ['focus_34_fra_maginot'],
        '+600 Altın · +10 İstikrar · +1 Fabrika · +%10 Üretim',
        {
          treasuryGold: 600,
          stability: 10,
          grantBuilding: { building: 'factory', levels: 1 },
        },
        { productionPct: 10 },
        { gridCol: 2, gridRow: 2, mutuallyExclusiveGroup: 'fra_34_policy' }
      ),
      make1934(
        'focus_34_fra_degaulle',
        3,
        'De Gaulle Zırhlı Karşı Taarruz Doktrini',
        'Hareketli tank birlikleriyle savunma kilitlenmesini aşar',
        55,
        ['focus_34_fra_little_entente', 'focus_34_fra_popular_front'],
        '+1 Avantaj · +240 Ağır · +%10 Araştırma · +%7 Savaş Gücü',
        { techAdvantagePoints: 1, equipmentHeavy: 240 },
        { researchPct: 10, combatPowerPct: 7 },
        { gridCol: 1, gridRow: 3, anyPrerequisite: true }
      ),
    ],
  },
  {
    nationIds: ['840'], // ABD (1934)
    focuses: [
      make1934(
        'focus_34_usa_new_deal',
        1,
        'New Deal & Büyük Altyapı Programı',
        'Büyük Buhran’ı dev bayındırlık ve sanayi yatırımlarıyla aşar',
        35,
        [],
        '+900 Altın · +1 Fabrika · +8 İstikrar · +%11 Üretim',
        {
          treasuryGold: 900,
          stability: 8,
          grantBuilding: { building: 'factory', levels: 1 },
        },
        { productionPct: 11, constructionSpeedPct: 8 },
        { gridCol: 1, gridRow: 1 }
      ),
      make1934(
        'focus_34_usa_arsenal',
        2,
        'Demokrasinin Cephaneliği',
        'Detroit ve tersane devlerini seri harp teçhizatı üretimine bağlar',
        45,
        ['focus_34_usa_new_deal'],
        '+360 Hafif / +300 Ağır · +1 Silah Fab. · +%18 Askerî Üretim',
        {
          equipmentLight: 360,
          equipmentHeavy: 300,
          grantBuilding: { building: 'artilleryFoundry', levels: 1 },
        },
        { militaryProdPct: 18 },
        { gridCol: 1, gridRow: 2 }
      ),
      make1934(
        'focus_34_usa_allies',
        3,
        'Ödünç Verme & Müttefik İttifakı',
        'İzolasyonizmi kırarak Britanya ve Fransa ile küresel savunma ittifakı kurar',
        55,
        ['focus_34_usa_arsenal'],
        '+1 Avantaj · +1 Tersane · +%12 Araştırma · +%8 Savaş Gücü · Müttefik İttifakı',
        {
          techAdvantagePoints: 1,
          aggressiveExpansionDelta: 5,
          grantBuilding: { building: 'shipyard', levels: 1 },
        },
        { researchPct: 12, combatPowerPct: 8 },
        {
          gridCol: 1,
          gridRow: 3,
          aiPreferredMinTick: 820,
          geopolitics: {
            setAiPersonality: 'CONQUEROR',
            joinAllianceWithNationIds: ['826', '250'],
            relationAdjustments: [
              { nationId: '826', delta: 40 },
              { nationId: '250', delta: 35 },
              { nationId: '276', delta: -35 },
              { nationId: '392', delta: -35 },
            ],
            headline: 'Washington Ödünç Verme Yasasıyla Müttefik cephesine katıldı!',
          },
        }
      ),
    ],
  },
  {
    nationIds: ['616'], // İkinci Polonya Cumhuriyeti (1934)
    focuses: [
      make1934(
        'focus_34_pol_cop',
        1,
        'Merkez Sanayi Bölgesi (COP)',
        'Varşova-Krakov hattında yerli mühimmat ve demiryolu sanayisi kurar',
        35,
        [],
        '+500 Altın · +1 Fabrika · +200 Hafif · +%10 Üretim',
        {
          treasuryGold: 500,
          equipmentLight: 200,
          grantBuilding: { building: 'factory', levels: 1 },
        },
        { productionPct: 10 },
        { gridCol: 1, gridRow: 1 }
      ),
      make1934(
        'focus_34_pol_intermarium',
        2,
        'Międzymorze (Denizler Arası İttifak)',
        'Doğu Avrupa devletleriyle ortak savunma bloku kurar',
        45,
        ['focus_34_pol_cop'],
        '+50 Diplomasi · +%6 İkmal · Romanya & Baltık İttifakı',
        { diplomaticPoints: 50 },
        { supplyCapPct: 6 },
        {
          gridCol: 0,
          gridRow: 2,
          geopolitics: {
            joinAllianceWithNationIds: ['642', '428', '233'],
            relationAdjustments: [{ nationId: '642', delta: 25 }],
          },
        }
      ),
      make1934(
        'focus_34_pol_danzig_fort',
        2,
        'Danzig & Vistül Tahkimat Hattı',
        'Kuzey koridorunu ve başkenti ağır tahkimatlarla savunur',
        45,
        ['focus_34_pol_cop'],
        '+1 Kale · +6.000 İG · +%6 Savaş Gücü',
        {
          manpower: 6000,
          grantBuilding: { building: 'fortress', levels: 1 },
        },
        { combatPowerPct: 6, manpowerCapPct: 8 },
        { gridCol: 2, gridRow: 2 }
      ),
      make1934(
        'focus_34_pol_home_army',
        3,
        'Ulusal Seferberlik & Süvari Tugayları',
        'İki cepheli baskıya karşı ordu direncini ve saha muharebe gücünü zirveye taşır.',
        55,
        ['focus_34_pol_intermarium', 'focus_34_pol_danzig_fort'],
        '+1 Avantaj · +240 Hafif · +%8 Savaş Gücü · -%6 Ordu Bakımı',
        { techAdvantagePoints: 1, equipmentLight: 240 },
        { combatPowerPct: 8, armyUpkeepReductionPct: 6 },
        { gridCol: 1, gridRow: 3, anyPrerequisite: true }
      ),
      make1934(
        'focus_34_pol_gold_reserve',
        4,
        'Altın Rezervi & Sürgün İkmal Hattı',
        'Devlet hazinesini güvenceye alır ve uzun savunma savaşları için lojistik dayanıklılık sağlar.',
        50,
        ['focus_34_pol_home_army'],
        '+650 Altın · +5.000 İG · +%10 İkmal · +5 İstikrar',
        { treasuryGold: 650, manpower: 5000, stability: 5 },
        { supplyCapPct: 10, productionPct: 5 },
        { gridCol: 1, gridRow: 4 }
      ),
    ],
  },
];

export function getHistoricalFocuses1934ForNation(
  nationId: string
): NationalFocusDef[] {
  const pack = HISTORICAL_PACKS_1934.find((p) => p.nationIds.includes(nationId));
  return pack ? [...pack.focuses] : [];
}
