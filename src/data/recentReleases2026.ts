export interface VersionReleaseEntry {
  version: string;
  title: string;
  dateLabel: string;
  isCurrent?: boolean;
  highlights: string[];
}

export interface RoadmapMilestone {
  targetVersion: string;
  title: string;
  statusLabel: 'Sıradaki Güncelleme' | 'Planlanan';
  items: string[];
}

export const RECENT_RELEASES_V112_TO_V114: VersionReleaseEntry[] = [
  {
    version: '1.14.0',
    title: 'Teçhizat & Taktik Savaş Devrimi, 5 Görselli Ordu Doktrini ve Mobil Rötuşlar',
    dateLabel: '28 Aralık 2026',
    isCurrent: true,
    highlights: [
      'Sayı Değil Strateji & Teçhizat Üstünlüğü: Kritik teçhizat eksikliğinde savaş gücü %48’e kadar düşerken tam dolu depolar +%16 ekstra güç verir; zırh–delme, hava/topçu–hava savunma, karma ordu sinerjisi (+%16 / -%10) ve dar cepheye aşırı yığılma cezası (-%24) canlı muharebeleri doğrudan belirler.',
      '5 Özel Görselli Teçhizat & Savaş Doktrini: Ordu → Teçhizat sekmesine 5 yağlıboya görselli doktrin (Dengeli Cephane, Zırhlı Mızrak Başı, Üstün Piyade Ateş Gücü, Hava & Topçu Hâkimiyeti, Anti-Zırh & Hava Savunma), 2 görsel depo kartı ve düz Türkçe "Ne zaman seç?" rehberi eklendi.',
      '3 Saniyede Anlaşılır Canlı Muharebe Raporu: Savaş penceresine görsel özet, taraf bazlı silah/doktrin/karma ordu karşılaştırması ve "Savaşı Neler Belirliyor?" maddeleri eklendi.',
      'Android & iPhone Düzeltmeleri: Dikey telefon kilidindeki (Yatay Ekrana Çevirin) 16 piksellik alt HUD sızması tamamen kapatıldı; yatay telefonlarda Hızlı Arama ve İstatistik penceresi ekrana daha sıkı oturtuldu.',
    ],
  },
  {
    version: '1.13.0',
    title: 'Ülke/Eyalet Arama, İstatistik Grafikleri, 28 Başarım, Geri Al ve Ses Cilası',
    dateLabel: '28 Aralık 2026',
    isCurrent: false,
    highlights: [
      'Hızlı Ülke & Eyalet Arama: Türkçe harf duyarsız arama penceresiyle haritada herhangi bir ülkeye veya eyalete tek dokunuşla odaklanma ve diplomasi açma.',
      'Zaman Serisi İstatistik Grafikleri & 28 Başarım: GSYİH, gelir, nüfus, ordu gücü ve toprak büyümesini gösteren grafikler ile 28 kampanya başarımı eklendi.',
      'Son Ordu Emrini Geri Alma (Undo) & Yeni Ses Efektleri: Yanlış yürüyüş emirlerini geri alma ve kilitli/red, sekme geçişi ile başarım ses efektleri eklendi.',
    ],
  },
  {
    version: '1.12.0',
    title: 'Harita & Görsel Sıçrama Paketi',
    dateLabel: '28 Aralık 2026',
    isCurrent: false,
    highlights: [
      'Keskin Eyalet İç Sınırları & Kıyı Parlaması: Yakınlaştırıldığında kaybolan eyalet iç sınırları netleştirildi; kıyı ve ülke sınırlarına yumuşak iç parlama eklendi.',
      'Yenilenen Kış Karı & Deniz Etiketleri: Bloklu kış karı yamaları yerine pürüzsüz mevsimsel kar katmanı getirildi; dar deniz etiketlerinin kıyıya taşması engellendi.',
      'Başkent Kamera Odaklaması & Kırmızı İkmal Hatları: Yeni oyunda kamera seçili ülkenin başkentine otomatik odaklanır; ikmali kopan ordular haritada kırmızı kesikli ikmal hattı ve uyarı şeridiyle görünür.',
    ],
  },
];

export const CURRENT_UPCOMING_ROADMAP: RoadmapMilestone[] = [
  {
    targetVersion: '1.15.0',
    title: 'Ürün Bazlı Ticaret, 10 Yıllık İmtiyazlar ve Fiziksel Sur Hattı',
    statusLabel: 'Sıradaki Güncelleme',
    items: [
      'Pasta Grafikli Ticaret & 10 Yıllık İmtiyazlar: Ürünler, Ülkeler, Teklifler ve İmtiyazlar sekmeleri; peşin altın karşılığı 5–10 yıllık kaynak geliri kiralama/satma ve deniz ablukası ticaret kesintisi.',
      'Haritada Fiziksel Kale/Sur Zinciri: Komşu kaleli eyaletler arasında harita üzerinde görünen yıldız-kale ve taş sur hattı (Maginot / Çin Seddi görünümü).',
      'Anlık 6’lı Resimli Mini Ordu Kartı: Haritada orduya dokununca büyük menü açmadan hemen yanında piyade, tank, topçu ve hava savunma sayılarını tek bakışta gösteren mini kart.',
    ],
  },
  {
    targetVersion: '1.16.0',
    title: 'Mikro-Diplomasi, Cephe Hattı, Amiraller ve Canlı Olay Şeridi',
    statusLabel: 'Planlanan',
    items: [
      'Yeni Barış & Diplomasi Hamleleri: Asker Sınırlaması, Müttefiklik Bozma, İttifaktan Kovma, Askerî Destek, Askerî Üs Kurma ve dengelenmiş Casusluk İsyan Kışkırtma.',
      'Cephe Hattı & Amiraller: Tek tıkla düşman sınırına cephe atama, portreli Amiral işe alma/atama ve Süveyş/Kiel/Panama kanal açılış olayları.',
      'Mülteciler, Kültür Aileleri & 3 Satırlık Olay Şeridi: Savaş mülteci akışı, Kültür Aileleri harita modu ve minimap üstünde ekranı kapatmayan 3 satırlık canlı olay akışı.',
    ],
  },
  {
    targetVersion: '2.0.0',
    title: 'Mobil Kompakt Arayüz, 2.5D Askerler, Yeni Senaryolar ve Performans',
    statusLabel: 'Planlanan',
    items: [
      'Mobil Tek-Üst-Bar & 60 FPS Gölgeli 2.5D Asker Figürleri: Yatay telefonlarda haritayı %90+ açan sade üst bar ve batarya dostu dönem asker figürleri.',
      'Yeni Harita Stili & Senaryo Paketi: Temiz Mat Politik + Keskin Dağ Kabartması harita seçeneği, senaryo mini-haritaları, 1914 / 1836 / 1939 / 1950 / 1991 senaryoları ve genişletilmiş lider havuzu.',
      'Mobil Hız & Küresel Sürüm: Görsel varlıkların WebP/AVIF sıkıştırması, %100 İngilizce çeviri (i18n) ve tek cihazda arkadaşla oynanan Hotseat modu.',
    ],
  },
];
