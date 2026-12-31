import { Commander, CrisisEventDefinition } from "../types/game";
import { COMMANDERS_1683, HISTORICAL_1683_COMMANDER_IDS, CRISES_1683 } from "./commandersAndCrises1683";

export const COMMANDERS: Commander[] = [
  // 1440 Historical Ottoman Commanders & Lords
  {
    id: 'cmd_candarli',
    name: 'Çandarlı Halil Paşa',
    title: 'Veziriazam & Divan Başveziri',
    specialty: 'İktisat & Tımar İdaresi',
    costGold: 550,
    attackBonus: 14,
    defenseBonus: 22,
    casualtyReduction: 20,
  },
  {
    id: 'cmd_zaganos',
    name: 'Zağanos Paşa',
    title: 'Rumeli Beylerbeyi & Kuşatma Kurmayı',
    specialty: 'Şahi Darbzen Kuşatma Topu & Taarruz',
    costGold: 680,
    attackBonus: 26,
    defenseBonus: 12,
    casualtyReduction: 15,
  },
  {
    id: 'cmd_turahan',
    name: 'Turahan Bey',
    title: 'Akıncılar Ocağı Başbuğu',
    specialty: 'Tımarlı Sipahi & Kanat Yarma',
    costGold: 600,
    attackBonus: 24,
    defenseBonus: 10,
    casualtyReduction: 14,
  },
  {
    id: 'cmd_sehabeddin',
    name: 'Şahabeddin Paşa',
    title: 'Yeniçeri Ağası & Kapıkulu Komutanı',
    specialty: 'Yeniçeri & Sur Tahkimatı',
    costGold: 620,
    attackBonus: 18,
    defenseBonus: 24,
    casualtyReduction: 18,
  },
  {
    id: 'cmd_baltaoglu',
    name: 'Baltaoğlu Süleyman Bey',
    title: 'Kaptan-ı Derya',
    specialty: 'Kadırga Donanması & Boğazlar',
    costGold: 580,
    attackBonus: 20,
    defenseBonus: 16,
    casualtyReduction: 16,
  },
  // Modern Commanders (2026 Senaryoları İçin)
  {
    id: 'cmd_mete',
    name: 'Mareşal Mete Korkmaz',
    title: 'Zırhlı Yarma ve Yıldırım Harekatı Uzmanı',
    specialty: 'Zırhlı Tugay & Taarruz Doktrini',
    costGold: 650,
    attackBonus: 22,
    defenseBonus: 8,
    casualtyReduction: 12,
  },
  {
    id: 'cmd_selim',
    name: 'Orgeneral Selim Aksoy',
    title: 'SİHA Sürü ve Hava-Kara Entegrasyonu Komutanı',
    specialty: 'Otonom Sürü & Nokta İmha',
    costGold: 750,
    attackBonus: 18,
    defenseBonus: 14,
    casualtyReduction: 24,
  },
  {
    id: 'cmd_elena',
    name: 'Mareşal Elena Rostova',
    title: 'Derin Savunma ve Tahkimat Kurmayı',
    specialty: 'Kuşatma Kırma & Siper Harbi',
    costGold: 600,
    attackBonus: 8,
    defenseBonus: 28,
    casualtyReduction: 18,
  },
  {
    id: 'cmd_kenji',
    name: 'Amiral Kenji Sato',
    title: 'Amfibi Çıkarma ve Lojistik Koridor Komutanı',
    specialty: 'Boğaz Kontrolü & İkmal Hatları',
    costGold: 700,
    attackBonus: 16,
    defenseBonus: 18,
    casualtyReduction: 15,
  },
  {
    id: 'cmd_viktor',
    name: 'General Viktor Vance',
    title: 'Ağ Merkezli Müşterek Kuvvetler Komutanı',
    specialty: 'Büyük Koalisyon Muharebeleri',
    costGold: 850,
    attackBonus: 25,
    defenseBonus: 15,
    casualtyReduction: 16,
  },
  // 1934–1945 Interwar & WWII Generals
  {
    id: 'cmd_1934_fevzi',
    name: 'Mareşal Fevzi Çakmak',
    title: 'Genelkurmay Başkanı',
    specialty: 'Müstahkem Hat & Derinlikli Savunma',
    costGold: 520,
    attackBonus: 16,
    defenseBonus: 26,
    casualtyReduction: 18,
  },
  {
    id: 'cmd_1934_fahrettin',
    name: 'Orgeneral Fahrettin Altay',
    title: 'Süvari & Zırhlı Kolordu Komutanı',
    specialty: 'Çevik Kuşatma & Yıldırım Manevrası',
    costGold: 560,
    attackBonus: 22,
    defenseBonus: 14,
    casualtyReduction: 14,
  },
  {
    id: 'cmd_1934_manstein',
    name: 'Erich von Manstein',
    title: 'Zırhlı Ordu Grubu Kurmayı',
    specialty: 'Yıldırım Harbi & Karşı Darbe',
    costGold: 740,
    attackBonus: 26,
    defenseBonus: 14,
    casualtyReduction: 12,
  },
  {
    id: 'cmd_1934_zhukov',
    name: 'Georgi Jukov',
    title: 'Cephe Mareşali',
    specialty: 'Kış Karşı Taarruzu & Kuşatma Halkası',
    costGold: 780,
    attackBonus: 24,
    defenseBonus: 20,
    casualtyReduction: 14,
  },
  {
    id: 'cmd_1934_patton',
    name: 'George S. Patton',
    title: 'Üçüncü Zırhlı Ordu Komutanı',
    specialty: 'Zırhlı Yarma & Hızlı Takip',
    costGold: 720,
    attackBonus: 27,
    defenseBonus: 12,
    casualtyReduction: 13,
  },
  // 1512 Yavuz Sultan Selim & Early 16th-Century Commanders
  {
    id: 'cmd_1512_hadim_sinan',
    name: 'Hadım Sinan Paşa',
    title: 'Veziriazam & Rumeli Serdarı',
    specialty: 'Çaldıran & Mısır Seferi Taarruz',
    costGold: 660,
    attackBonus: 26,
    defenseBonus: 16,
    casualtyReduction: 17,
  },
  {
    id: 'cmd_1512_piri_mehmed',
    name: 'Pîrî Mehmed Paşa',
    title: 'Başdefterdar & Divan Veziri',
    specialty: 'Menzil Lojistiği & İkmal Nizâmı',
    costGold: 560,
    attackBonus: 15,
    defenseBonus: 22,
    casualtyReduction: 22,
  },
  {
    id: 'cmd_1512_bıyıklı_mehmed',
    name: 'Bıyıklı Mehmed Paşa',
    title: 'Diyarbekir Beylerbeyi',
    specialty: 'Doğu Anadolu Kuşatma & Akın',
    costGold: 620,
    attackBonus: 24,
    defenseBonus: 14,
    casualtyReduction: 15,
  },
  {
    id: 'cmd_1512_yunus_pasa',
    name: 'Yunus Paşa',
    title: 'Yeniçeri Ağası & Serdar',
    specialty: 'Tüfekli Yeniçeri Tabur Ateşi',
    costGold: 640,
    attackBonus: 22,
    defenseBonus: 20,
    casualtyReduction: 16,
  },
  {
    id: 'cmd_1512_barbaros',
    name: 'Hızır Hayreddin (Barbaros)',
    title: 'Akdeniz Reis & Kaptan-ı Derya',
    specialty: 'Kadırga Donanması & Kıyı Baskını',
    costGold: 700,
    attackBonus: 25,
    defenseBonus: 18,
    casualtyReduction: 18,
  },
  // 1876 Russo-Turkish War (93 Harbi) & Late-Imperial Commanders
  {
    id: 'cmd_1876_gazi_osman',
    name: 'Gazi Osman Paşa',
    title: 'Plevne Müşîri & Serdar',
    specialty: 'Tabya Tahkimatı & Müdafaa',
    costGold: 640,
    attackBonus: 16,
    defenseBonus: 32,
    casualtyReduction: 22,
  },
  {
    id: 'cmd_1876_ahmet_muhtar',
    name: 'Gazi Ahmed Muhtar Paşa',
    title: 'Anadolu Şark Ordusu Müşîri',
    specialty: 'Dağlık Cephe & Karşı Taarruz',
    costGold: 600,
    attackBonus: 22,
    defenseBonus: 22,
    casualtyReduction: 18,
  },
  {
    id: 'cmd_1876_suleyman_husnu',
    name: 'Süleyman Hüsnü Paşa',
    title: 'Balkan Orduları Başkumandanı',
    specialty: 'Şıpka Geçidi Hücumu & Nizâmiye',
    costGold: 560,
    attackBonus: 24,
    defenseBonus: 14,
    casualtyReduction: 14,
  },
  {
    id: 'cmd_1876_moltke',
    name: 'Helmuth von Moltke',
    title: 'Prusya-Alman Genelkurmay Şefi',
    specialty: 'Demiryolu Seferberliği & Krupp Topçusu',
    costGold: 760,
    attackBonus: 28,
    defenseBonus: 18,
    casualtyReduction: 16,
  },
  {
    id: 'cmd_1876_skobelev',
    name: 'Mihail Skobelev',
    title: 'Çarlık Ordusu Piyade Generali',
    specialty: 'Süngülü Yarma & Hızlı Manevra',
    costGold: 700,
    attackBonus: 26,
    defenseBonus: 15,
    casualtyReduction: 13,
  },
  ...COMMANDERS_1683,
];

const HISTORICAL_1440_COMMANDER_IDS = new Set([
  'cmd_candarli',
  'cmd_zaganos',
  'cmd_turahan',
  'cmd_sehabeddin',
  'cmd_baltaoglu',
]);

const HISTORICAL_1512_COMMANDER_IDS = new Set([
  'cmd_1512_hadim_sinan',
  'cmd_1512_piri_mehmed',
  'cmd_1512_bıyıklı_mehmed',
  'cmd_1512_yunus_pasa',
  'cmd_1512_barbaros',
]);

const HISTORICAL_1876_COMMANDER_IDS = new Set([
  'cmd_1876_gazi_osman',
  'cmd_1876_ahmet_muhtar',
  'cmd_1876_suleyman_husnu',
  'cmd_1876_moltke',
  'cmd_1876_skobelev',
]);

const HISTORICAL_1934_COMMANDER_IDS = new Set([
  'cmd_1934_fevzi',
  'cmd_1934_fahrettin',
  'cmd_1934_manstein',
  'cmd_1934_zhukov',
  'cmd_1934_patton',
]);

export function getCommandersForMode(gameMode?: string): Commander[] {
  if (gameMode === 'EMPIRES_1440') {
    return COMMANDERS.filter((c) => HISTORICAL_1440_COMMANDER_IDS.has(c.id));
  }
  if (gameMode === 'EMPIRES_1512') {
    return COMMANDERS.filter((c) => HISTORICAL_1512_COMMANDER_IDS.has(c.id));
  }
  if (gameMode === 'EMPIRES_1683') {
    return COMMANDERS.filter((c) => HISTORICAL_1683_COMMANDER_IDS.has(c.id));
  }
  if (gameMode === 'SICK_MAN_1876') {
    return COMMANDERS.filter((c) => HISTORICAL_1876_COMMANDER_IDS.has(c.id));
  }
  if (gameMode === 'WW2_1934') {
    return COMMANDERS.filter((c) => HISTORICAL_1934_COMMANDER_IDS.has(c.id));
  }
  return COMMANDERS.filter(
    (c) =>
      !HISTORICAL_1440_COMMANDER_IDS.has(c.id) &&
      !HISTORICAL_1512_COMMANDER_IDS.has(c.id) &&
      !HISTORICAL_1683_COMMANDER_IDS.has(c.id) &&
      !HISTORICAL_1876_COMMANDER_IDS.has(c.id) &&
      !HISTORICAL_1934_COMMANDER_IDS.has(c.id)
  );
}

export const CRISIS_EVENTS: CrisisEventDefinition[] = [
  ...CRISES_1683,
  {
    id: 'crisis_1934_straits_convention',
    title: 'Boğazlar ve Deniz Silahlanması Konferansı',
    category: 'JEOPOLITIK',
    description:
      'Avrupa ve Akdeniz güçleri arasında deniz tonaj sınırları ve stratejik boğazların tahkimi konusunda acil diplomatik konferans toplandı.',
    options: [
      {
        id: 'opt_1',
        label: 'Boğazları ve Kıyı Topçusunu Derhal Tahkim Et',
        effectSummary: '-320 Altın · +6 İstikrar · +6 Agresif Genişleme',
        effects: { treasuryDelta: -320, stabilityDelta: 6, aeDelta: 6 },
      },
      {
        id: 'opt_2',
        label: 'Çok Taraflı Egemenlik Sözleşmesi İmzala',
        effectSummary: '+420 Altın · +45 Araştırma Puanı · -8 Agresif Genişleme',
        effects: { treasuryDelta: 420, researchDelta: 45, aeDelta: -8 },
      },
      {
        id: 'opt_3',
        label: 'Ticaret Gemilerine Serbest Geçiş Garantisi Ver',
        effectSummary: '+780 Altın · -%1.5 Enflasyon',
        effects: { treasuryDelta: 780, inflationDelta: -1.5 },
      },
    ],
  },
  {
    id: 'crisis_1934_atsiz_davetiye',
    title: 'Boğazlara Yönelik Tehdit ve “Davetiye”',
    category: 'JEOPOLITIK',
    description:
      '1940 yılında İtalya’nın Boğazlar’a yönelik tehditkâr tutumuna dair haberler Ankara’da yankı buldu. Nihal Atsız’ın Mussolini’ye hitaben yazdığı “Davetiye” şiiri, bu gerilime alaycı ve meydan okuyucu bir cevap olarak gündeme geldi. Hükümet şimdi bu metni siyasî bir karşılık olarak gönderip göndermemeye karar vermeli.',
    artworkSrc: '/assets/images/event_1934_atsiz_davetiye_oil.webp',
    historicalNote:
      'Tarihî olay ile oyun kurgusu ayrıdır: “Davetiye” Atsız’ın 1940 tarihli şiiridir; aşağıdaki sonuçlar FLODA’nın alternatif tarih oyun mekaniğine aittir. Şiirin tam metni yerine olayın tarihî bağlamı ve kararın sonuçları gösterilir.',
    sourceUrl: 'https://huseyinnihalatsiz.com/siir/davetiye/',
    options: [
      {
        id: 'send_atsiz_davetiye',
        label: 'Nihal Atsız’ın “Davetiye” şiirini gönder',
        effectSummary: '+8 İstikrar · +6 Agresif Genişleme · +4000 İnsan Gücü',
        effects: { stabilityDelta: 8, aeDelta: 6, manpowerDelta: 4000 },
      },
      {
        id: 'silent_prepare_atsiz_crisis',
        label: 'Sessiz kal ve Boğazlar’ı tahkim et',
        effectSummary: '-260 Altın · +5 İstikrar · +900 Garnizon Gücü',
        effects: { treasuryDelta: -260, stabilityDelta: 5, garrisonBonus: 900 },
      },
    ],
  },
  {
    id: 'crisis_1934_rearmament_plan',
    title: 'Beş Yıllık Ağır Sanayi ve Silahlanma Hamlesi',
    category: 'EKONOMI',
    description:
      'Büyük Buhran sonrası dünya hızla kutuplaşırken Genelkurmay ve İktisat Vekaleti yeni demir-çelik ve mühimmat fabrikaları için bütçe talep ediyor.',
    options: [
      {
        id: 'opt_1',
        label: 'Topyekûn Sanayi Seferberliği Başlat',
        effectSummary: '-550 Altın · +85 Araştırma Puanı · +8000 İnsan Gücü',
        effects: { treasuryDelta: -550, researchDelta: 85, manpowerDelta: 8000 },
      },
      {
        id: 'opt_2',
        label: 'Devlet Demiryolu ve Kömür Havzalarına Yatırım Yap',
        effectSummary: '-300 Altın · -%2.0 Enflasyon · +7 İstikrar',
        effects: { treasuryDelta: -300, inflationDelta: -2.0, stabilityDelta: 7 },
      },
      {
        id: 'opt_3',
        label: 'Savaş Tahvili İhracıyla Hazineyi Güçlendir',
        effectSummary: '+850 Altın · +%1.0 Enflasyon',
        effects: { treasuryDelta: 850, inflationDelta: 1.0 },
      },
    ],
  },
  {
    id: 'crisis_1934_radar_armor',
    title: 'Zırhlı Tümen ve Erken Radar Doktrini Tartışması',
    category: 'TEKNOLOJI',
    description:
      'Genç kurmay subaylar bağımsız zırhlı tümenler ve elektromanyetik erken ihbar istasyonları kurulmasını öneriyor.',
    options: [
      {
        id: 'opt_1',
        label: 'Bağımsız Zırhlı Kolordu ve Radar Enstitüsü Kur',
        effectSummary: '-480 Altın · +95 Araştırma Puanı · +4 İstikrar',
        effects: { treasuryDelta: -480, researchDelta: 95, stabilityDelta: 4 },
      },
      {
        id: 'opt_2',
        label: 'Müstahkem Sınır Hatlarına Öncelik Ver',
        effectSummary: '-250 Altın · +8 İstikrar · +5000 İnsan Gücü',
        effects: { treasuryDelta: -250, stabilityDelta: 8, manpowerDelta: 5000 },
      },
    ],
  },
  {
    id: 'crisis_energy_corridor',
    title: 'Uluslararası Enerji Koridoru Anlaşmazlığı',
    category: 'JEOPOLITIK',
    description:
      'Bölgesel boru hatları ve sıvılaştırılmış doğalgaz (LNG) geçiş tarifeleri üzerinde büyük güçler arasında kriz patlak verdi. Kabineniz acil karar bekliyor.',
    options: [
      {
        id: 'opt_1',
        label: 'Boğaz ve Boru Hattı Geçiş Vergilerini Artır',
        effectSummary: '+950 Altın · +8 Agresif Genişleme',
        effects: { treasuryDelta: 950, aeDelta: 8 },
      },
      {
        id: 'opt_2',
        label: 'Ortak Enerji Konsorsiyumu Kur',
        effectSummary: '+450 Altın · +45 Araştırma Puanı · -6 Agresif Genişleme',
        effects: { treasuryDelta: 450, researchDelta: 45, aeDelta: -6 },
      },
      {
        id: 'opt_3',
        label: 'Stratejik Rezervleri İç Pazara Sübvanse Et',
        effectSummary: '-300 Altın · -%2.0 Enflasyon · +8 İstikrar',
        effects: { treasuryDelta: -300, inflationDelta: -2.0, stabilityDelta: 8 },
      },
    ],
  },
  {
    id: 'crisis_chip_breakthrough',
    title: 'Milli Yarı İletken ve SİHA Çipi Atılımı',
    category: 'TEKNOLOJI',
    description:
      'Üniversite ve savunma sanayii mühendislerimiz yeni nesil 2nm askeri işlemci tasarımını tamamladı. Seri üretim için kaynak tahsisi gerekiyor.',
    options: [
      {
        id: 'opt_1',
        label: 'Seri Üretim Tesisi İçin Hazine Fonu Ayır',
        effectSummary: '-550 Altın · +95 Araştırma Puanı · +5 İstikrar',
        effects: { treasuryDelta: -550, researchDelta: 95, stabilityDelta: 5 },
      },
      {
        id: 'opt_2',
        label: 'Teknolojiyi Dost Ülkelere Lisansla',
        effectSummary: '+850 Altın · +30 Araştırma Puanı',
        effects: { treasuryDelta: 850, researchDelta: 30 },
      },
    ],
  },
  {
    id: 'crisis_military_mobilization',
    title: 'Sınır Ötesi Güvenlik ve Seferberlik Çağrısı',
    category: 'ASKERI',
    description:
      'Sınırlarımızdaki askeri hareketlilik üzerine Genelkurmay Başkanlığı gönüllü rezerv birliklerin silah altına alınmasını ve zırhlı tugayların takviye edilmesini öneriyor.',
    options: [
      {
        id: 'opt_1',
        label: 'Tam Seferberlik ve Başkent Garnizon Takviyesi',
        effectSummary: '-400 Altın · +18.000 İnsan Gücü · +8.000 Başkent Garnizonu',
        effects: { treasuryDelta: -400, manpowerDelta: 18000, garrisonBonus: 8000 },
      },
      {
        id: 'opt_2',
        label: 'Diplomatik İtidal ve Sınır Ticaretini Koruma',
        effectSummary: '+500 Altın · -8 Agresif Genişleme · +4 İstikrar',
        effects: { treasuryDelta: 500, aeDelta: -8, stabilityDelta: 4 },
      },
    ],
  },
  {
    id: 'crisis_inflation_wave',
    title: 'Küresel Tedarik Zinciri ve Enflasyon Baskısı',
    category: 'EKONOMI',
    description:
      'Küresel emtia fiyatlarındaki dalgalanma iç piyasada maliyetleri artırdı. Ekonomi Bakanlığı iki farklı müdahale planı sundu.',
    options: [
      {
        id: 'opt_1',
        label: 'Sıkı Para Politikası ve Faiz Müdahalesi',
        effectSummary: '-450 Altın · -%3.2 Enflasyon · +6 İstikrar',
        effects: { treasuryDelta: -450, inflationDelta: -3.2, stabilityDelta: 6 },
      },
      {
        id: 'opt_2',
        label: 'İhracat Odaklı Büyüme ve Likidite Genişlemesi',
        effectSummary: '+1.100 Altın · +%1.8 Enflasyon',
        effects: { treasuryDelta: 1100, inflationDelta: 1.8 },
      },
    ],
  },
  {
    id: 'crisis_sovereign_summit',
    title: 'Küresel Güvenlik ve Ticaret Zirvesi',
    category: 'JEOPOLITIK',
    description:
      'Başkentimizde düzenlenen uluslararası zirvede hem ticaret koridorları hem de savunma işbirliği anlaşmaları masada.',
    options: [
      {
        id: 'opt_1',
        label: 'Küresel Yatırım ve Ticaret Fonunu İmzala',
        effectSummary: '+800 Altın · -%1.5 Enflasyon · -10 Agresif Genişleme',
        effects: { treasuryDelta: 800, inflationDelta: -1.5, aeDelta: -10 },
      },
      {
        id: 'opt_2',
        label: 'Askeri Teknoloji ve İstihbarat Paylaşımı Yap',
        effectSummary: '+70 Araştırma Puanı · +12.000 İnsan Gücü',
        effects: { researchDelta: 70, manpowerDelta: 12000 },
      },
    ],
  },
  // 1440 Historical Ottoman & Imperial Crises
  {
    id: 'crisis_yeniceri_kazan',
    title: 'Yeniçeri Ocağı Bahşiş ve Sefer Talebi',
    category: 'ASKERI',
    description:
      'Payitahtta toplanan Kapıkulu ve Yeniçeriler, sefer öncesi ulufe ve cülus bahşişinin artırılmasını talep ediyor. Divan-ı Hümayun karar bekliyor.',
    options: [
      {
        id: 'opt_1',
        label: 'Hazineden Cömert Cülus Bahşişi Dağıt',
        effectSummary: '-450 Altın · +%20 Ordu Morali & +14.000 Yeniçeri Sadakati',
        effects: { treasuryDelta: -450, manpowerDelta: 14000, stabilityDelta: 6 },
      },
      {
        id: 'opt_2',
        label: 'Ocak Disiplinini Sıkılaştır ve Reddet',
        effectSummary: '+0 Altın · -8 İstikrar · +15 Klan Nüfuzu',
        effects: { stabilityDelta: -8, aeDelta: -4 },
      },
    ],
  },
  {
    id: 'crisis_silk_road_caravan',
    title: 'İpek Yolu Kervanı ve Boğazlar Gümrüğü',
    category: 'EKONOMI',
    description:
      'Tebriz ve Semerkant üzerinden gelen zengin baharat ve ipek kervanları Anadolu boğazlarına ulaştı. Venedik ve Ceneviz elçileri imtiyaz istiyor.',
    options: [
      {
        id: 'opt_1',
        label: 'Yüksek Gümrük ve Boğaz Geçiş Akçesi Al',
        effectSummary: '+1.100 Altın · +%1.2 Enflasyon',
        effects: { treasuryDelta: 1100, inflationDelta: 1.2 },
      },
      {
        id: 'opt_2',
        label: 'Tüccarlara Ahidname Vererek Ticareti Genişlet',
        effectSummary: '+550 Altın · +40 Araştırma · -12 Agresif Genişleme',
        effects: { treasuryDelta: 550, researchDelta: 40, aeDelta: -12 },
      },
    ],
  },
  {
    id: 'crisis_sahi_casting',
    title: 'Şahi Darbzen Kuşatma Topu Dökümü',
    category: 'TEKNOLOJI',
    description:
      'Edirne Tophane dökümhanesinde çalışan ustalar, aşılmaz kale surlarını yerle bir edecek devasa tunç Şahi topları dökmeyi teklif ediyor.',
    options: [
      {
        id: 'opt_1',
        label: 'Tüm Bakır ve Bronz Kaynaklarını Tophaneye Tahsis Et',
        effectSummary: '-600 Altın · +85 Araştırma · Kale Kuşatması +%45',
        effects: { treasuryDelta: -600, researchDelta: 85, garrisonBonus: 4000 },
      },
      {
        id: 'opt_2',
        label: 'Hafif Süvari ve Sipahi Teşkilatına Öncelik Ver',
        effectSummary: '-200 Altın · +16.000 İnsan Gücü',
        effects: { treasuryDelta: -200, manpowerDelta: 16000 },
      },
    ],
  },
  {
    id: 'crisis_timar_tahriri',
    title: 'Genel Sancak ve Tımar Tahriri',
    category: 'JEOPOLITIK',
    description:
      'Anadolu ve Rumeli sancaklarındaki sipahilerin tımar tahrir defterleri güncelleniyor. Köy ve kasabalardaki vergilerin adil dağılımı tartışılıyor.',
    options: [
      {
        id: 'opt_1',
        label: 'Adil Tahrir Uygula ve Köylüye Vergi Kolaylığı Sağla',
        effectSummary: '-150 Altın · -%25 Eyalet Huzursuzluğu · +10 İstikrar',
        effects: { treasuryDelta: -150, stabilityDelta: 10 },
      },
      {
        id: 'opt_2',
        label: 'Sancakbeyleri ve Paşalara Yeni Tımarlar Bağışla',
        effectSummary: '+750 Altın · +%35 Lord Sadakati & Sancak Ordusu',
        effects: { treasuryDelta: 750, manpowerDelta: 10000 },
      },
    ],
  },
  {
    id: 'crisis_1440_akce',
    title: 'Darphane-i Âmire ve Gümüş Akçe Ayarı',
    category: 'EKONOMI',
    description:
      'Artan sefer masrafları üzerine Başdefterdar gümüş akçenin ayarını düşürerek hazineye nakit sağlamayı veya tam ayarlı sikke basıp piyasayı rahatlatmayı arz ediyor.',
    options: [
      {
        id: 'opt_1',
        label: 'Tam Ayarlı Gümüş Akçe Bas (Sikke Tashihi)',
        effectSummary: '-400 Altın · -%3.0 Enflasyon · +7 İstikrar',
        effects: { treasuryDelta: -400, inflationDelta: -3.0, stabilityDelta: 7 },
      },
      {
        id: 'opt_2',
        label: 'Akçe Tağşişi ile Sefer Hazinesini Doldur',
        effectSummary: '+1.050 Altın · +%1.8 Enflasyon · -3 İstikrar',
        effects: { treasuryDelta: 1050, inflationDelta: 1.8, stabilityDelta: -3 },
      },
    ],
  },
  {
    id: 'crisis_1440_plague',
    title: 'Kıyı Limanlarında Salgın Tehlikesi',
    category: 'JEOPOLITIK',
    description:
      'Akdeniz ticaret kadırgalarıyla liman şehirlerimize taşınan salgın hastalık haberi ulaştı. Hekimbaşı karantina ve darüşşifa tedbirleri öneriyor.',
    options: [
      {
        id: 'opt_1',
        label: 'Darüşşifaları Aç ve Liman Karantinası Uygula',
        effectSummary: '-350 Altın · +8 İstikrar · +35 Araştırma',
        effects: { treasuryDelta: -350, stabilityDelta: 8, researchDelta: 35 },
      },
      {
        id: 'opt_2',
        label: 'Deniz Ticaretini Kapatmadan Akışa İzin Ver',
        effectSummary: '+650 Altın · -6 İstikrar',
        effects: { treasuryDelta: 650, stabilityDelta: -6 },
      },
    ],
  },
  {
    id: 'crisis_1440_scholars',
    title: 'Semerkant Rasathanesi Âlimlerinin Daveti',
    category: 'TEKNOLOJI',
    description:
      'Doğu medreselerinden yetişen ünlü matematik ve astronomi âlimleri payitahtımıza davet edilmeyi bekliyor.',
    options: [
      {
        id: 'opt_1',
        label: 'Âlimlere Vakıf ve Medrese Kürsüsü Tahsis Et',
        effectSummary: '-450 Altın · +95 Araştırma Puanı · +5 İstikrar',
        effects: { treasuryDelta: -450, researchDelta: 95, stabilityDelta: 5 },
      },
      {
        id: 'opt_2',
        label: 'Haritacılık ve Denizcilik Risalelerini Satın Al',
        effectSummary: '-180 Altın · +45 Araştırma Puanı',
        effects: { treasuryDelta: -180, researchDelta: 45 },
      },
    ],
  },
  // 1512 Yavuz Selim & Early 16th-Century Crises
  {
    id: 'crisis_1512_caldiran_frontier',
    title: 'Doğu Serhaddi ve Kızılbaş İsyanı Raporları',
    category: 'JEOPOLITIK',
    description:
      'Tebriz sarayından gönderilen halifelerin Anadolu uçlarında huzursuzluğu körüklediği ve doğu sınırında gerilimin tırmandığı bildirildi.',
    options: [
      {
        id: 'opt_1',
        label: 'Tüfekli Yeniçeri ve Topçu Alaylarını Doğuya Sevk Et',
        effectSummary: '-450 Altın · +16.000 İnsan Gücü · +8 Agresif Genişleme',
        effects: { treasuryDelta: -450, manpowerDelta: 16000, aeDelta: 8 },
      },
      {
        id: 'opt_2',
        label: 'Sınır Beyleriyle İttifak Kur ve Ticareti Açık Tut',
        effectSummary: '+550 Altın · +6 İstikrar · -6 Agresif Genişleme',
        effects: { treasuryDelta: 550, stabilityDelta: 6, aeDelta: -6 },
      },
    ],
  },
  {
    id: 'crisis_1512_spice_monopoly',
    title: 'Hint Okyanusu & Süveyş Baharat Yolu Rekabeti',
    category: 'EKONOMI',
    description:
      'Ümit Burnu’nu aşan Portekiz kalyonları Kızıldeniz ve İskenderiye baharat ticaretini tehdit ediyor. Hazinedar yeni kadırga ve ticaret tedbirleri sunuyor.',
    options: [
      {
        id: 'opt_1',
        label: 'Kızıldeniz ve Akdeniz Tersanelerinde Yeni Kadırga Başlat',
        effectSummary: '-550 Altın · +70 Araştırma · +6 İstikrar',
        effects: { treasuryDelta: -550, researchDelta: 70, stabilityDelta: 6 },
      },
      {
        id: 'opt_2',
        label: 'İpek Yolu ve Karadeniz Gümrük Tarifelerini Yükselt',
        effectSummary: '+1.050 Altın · +%1.1 Enflasyon',
        effects: { treasuryDelta: 1050, inflationDelta: 1.1 },
      },
    ],
  },
  {
    id: 'crisis_1512_piri_map',
    title: 'Yeni Dünya Bahriyyesi ve Pîrî Reis Haritası',
    category: 'TEKNOLOJI',
    description:
      'Akdeniz’in tecrübeli denizcileri Atlantik keşiflerini ve dünya portolan haritalarını derleyip saraya arz etmek için ödenek talep ediyor.',
    options: [
      {
        id: 'opt_1',
        label: 'Donanma Haritacılığı ve Kalyon Mühendisliğini Destekle',
        effectSummary: '-420 Altın · +105 Araştırma Puanı · +4 İstikrar',
        effects: { treasuryDelta: -420, researchDelta: 105, stabilityDelta: 4 },
      },
      {
        id: 'opt_2',
        label: 'Mevcut Kadırga Filosuna Mürettebat Topla',
        effectSummary: '-180 Altın · +12.000 İnsan Gücü',
        effects: { treasuryDelta: -180, manpowerDelta: 12000 },
      },
    ],
  },
  {
    id: 'crisis_1512_culuscuk',
    title: 'Yeniçeri Cülus Bahşişi & Taht İradı',
    category: 'ASKERI',
    description:
      'Taht değişikliği sonrasında Kapıkulu ocakları geleneksel cülus bahşişi ve sefer ulufesi bekliyor.',
    options: [
      {
        id: 'opt_1',
        label: 'Cülus Bahşişini Tam Dağıt ve Ocağı Sefere Hazırla',
        effectSummary: '-500 Altın · +18.000 İnsan Gücü · +8 İstikrar',
        effects: { treasuryDelta: -500, manpowerDelta: 18000, stabilityDelta: 8 },
      },
      {
        id: 'opt_2',
        label: 'Sıkı Disiplin Uygula ve Akçe Tasarrufu Sağla',
        effectSummary: '+400 Altın · -6 İstikrar',
        effects: { treasuryDelta: 400, stabilityDelta: -6 },
      },
    ],
  },
  // 1876 Sick Man of Europe / Tersane Conference / 93 Harbi Crises
  {
    id: 'crisis_1876_tersane_conference',
    title: 'İstanbul Tersane Konferansı ve Balkan Muhtırası',
    category: 'JEOPOLITIK',
    description:
      'Düvel-i Muazzama elçileri Haliç Tersanesi’nde toplanarak Bosna, Hersek ve Bulgaristan vilayetleri için özerklik şartları dayatıyor.',
    options: [
      {
        id: 'opt_1',
        label: 'Dayatmayı Reddet ve Tuna Kalelerini Seferber Et',
        effectSummary: '-400 Altın · +20.000 İnsan Gücü · +9 İstikrar · +6 AE',
        effects: { treasuryDelta: -400, manpowerDelta: 20000, stabilityDelta: 9, aeDelta: 6 },
      },
      {
        id: 'opt_2',
        label: 'Kânûn-ı Esâsî İlanıyla Büyük Güçleri Dengele',
        effectSummary: '+350 Altın · +55 Araştırma · -10 Agresif Genişleme',
        effects: { treasuryDelta: 350, researchDelta: 55, aeDelta: -10 },
      },
    ],
  },
  {
    id: 'crisis_1876_duyun_crisis',
    title: 'Hazine Borç Krizi & Düyûn-ı Umûmiye Baskısı',
    category: 'EKONOMI',
    description:
      'Avrupa alacaklı komiteleri dış borç faizlerinin ödenememesi üzerine rüsumat ve tütün reji gelirlerine el koymayı teklif ediyor.',
    options: [
      {
        id: 'opt_1',
        label: 'Sıkı Bütçe Tasarrufu ile Kaime Enflasyonunu Düşür',
        effectSummary: '-450 Altın · -%3.4 Enflasyon · +6 İstikrar',
        effects: { treasuryDelta: -450, inflationDelta: -3.4, stabilityDelta: 6 },
      },
      {
        id: 'opt_2',
        label: 'Acil Yabancı Kredi ve Şimendifer İmtiyazı Ver',
        effectSummary: '+1.150 Altın · +%1.9 Enflasyon · -3 İstikrar',
        effects: { treasuryDelta: 1150, inflationDelta: 1.9, stabilityDelta: -3 },
      },
    ],
  },
  {
    id: 'crisis_1876_krupp_martini',
    title: 'Krupp Çelik Top & Martini-Henry Tüfek Siparişi',
    category: 'TEKNOLOJI',
    description:
      'Tophane Müşîriyeti yaklaşan büyük Balkan savaşı öncesi ordunun eski ağızdan dolma toplarını Krupp çelik bataryaları ve modern tüfeklerle yenilemek istiyor.',
    options: [
      {
        id: 'opt_1',
        label: 'Hazine Kaynağıyla Krupp Çelik Topları Satın Al',
        effectSummary: '-580 Altın · +95 Araştırma · +6.000 Başkent Garnizonu',
        effects: { treasuryDelta: -580, researchDelta: 95, garrisonBonus: 6000 },
      },
      {
        id: 'opt_2',
        label: 'Yerli Tophane Tezgâhlarını Genişlet ve Redif Topla',
        effectSummary: '-240 Altın · +45 Araştırma · +14.000 İnsan Gücü',
        effects: { treasuryDelta: -240, researchDelta: 45, manpowerDelta: 14000 },
      },
    ],
  },
  {
    id: 'crisis_1876_constitutional_reform',
    title: 'Birinci Meşrutiyet & Meclis-i Mebûsan Tartışması',
    category: 'JEOPOLITIK',
    description:
      'Bâb-ı Âli devlet adamları ile genç aydınlar imparatorluğu dağılmaktan kurtarmak için anayasal meşrutiyet ile mutlak merkezî idare arasında karar bekliyor.',
    options: [
      {
        id: 'opt_1',
        label: 'Kânûn-ı Esâsî ve Maarif Reformunu Yürürlüğe Koy',
        effectSummary: '-250 Altın · +11 İstikrar · +60 Araştırma Puanı',
        effects: { treasuryDelta: -250, stabilityDelta: 11, researchDelta: 60 },
      },
      {
        id: 'opt_2',
        label: 'Merkezî Yıldız İdaresiyle Orduyu Doğrudan Tahkim Et',
        effectSummary: '+500 Altın · +15.000 İnsan Gücü',
        effects: { treasuryDelta: 500, manpowerDelta: 15000 },
      },
    ],
  },
];
