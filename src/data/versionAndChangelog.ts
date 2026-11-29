export const APP_VERSION = '1.4.0';
export const APP_CREATOR = 'Kadir';
export const APP_CREATOR_TITLE = 'Yapımcı & Yönetici';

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

export const VERSION_RELEASES: VersionReleaseEntry[] = [
  {
    version: '1.4.0',
    title: 'Medeniyet Mirası, AoH3 Barış Sınırı, Ekonomi/Teknoloji Yatırımları & Akıllı YZ',
    dateLabel: 'Kasım 2026',
    isCurrent: true,
    highlights: [
      'Medeniyet Mirası (Legacy) Sistemi & Miras Binaları: Ulusal Anıt, Milli Müze ve Hükümdarlık Sarayı ile aylık Miras üretimi ve 4 dalda 8 Medeniyet Mirası (Verimli Altyapı ile büyük güçlerde %24 daha hızlı inşaat).',
      'AoH3 Barış Skoru & Kademeli İlhak: Tek savaşta orta/büyük devletlerin (örn. Yunanistan) 100/100 tam ilhak açığı kapatıldı; alınabilecek toprak devlet boyutu, güç dengesi ve Fetih Hukuku mirasına göre ölçekleniyor.',
      'Ekonomi & Teknoloji Yatırım Bölmeleri: Eyalet nüfusuna bağlı Ekonomiye Yatırım, Ulusal Vergi Verimi ve Akademi & Araştırma Yatırımı kartları eklendi.',
      'Tarihsel 1934 Ekonomi Kalibrasyonu, Dönem Portreleri & Güçlendirilmiş YZ: 1934 senaryosundaki tüm liderlere (Atatürk, Roosevelt, V. George, Stalin, Hirohito, Rıza Şah, Piłsudski vd.) döneme uygun yağlıboya portreler eklendi; kartopu hatası düzeltildi ve YZ paralel inşaat/yatırım yapacak şekilde güçlendirildi.',
      'Stratejik Harita Görünümü & Tek Tıkla Tüm Orduları Toplama: Uzaktan ülke görünümünde ve savaş sisinde ordular gizlenerek harita sadeleştirildi; tüm eyalet ordularını tek tıkla seçili vilayette toplama ve birleştirme komutu eklendi.',
    ],
  },
  {
    version: '1.3.0',
    title: 'Altyapı Temizliği, Otomatik Güncelleme & Eyalet İdaresi Yenilemesi',
    dateLabel: 'Kasım 2026',
    highlights: [
      'Otomatik PWA Sürüm Denetimi: Yeni güncellemeler yayınlandığında eski önbellek otomatik temizlenir; kayıtlı oyunlar korunarak en güncel sürüm açılır.',
      'Ana Menü Bilgi & Yol Haritası (i) Paneli: Sürüm geçmişi, gelecek güncellemeler ve tek dokunuşla önbellek yenileme aracı eklendi.',
      'Eyalet İdaresi Sadeleştirmesi: Eski tımar/paşa sadakati karmaşası kaldırılarak eyalet ekranına doğrudan Eyalet Yapıları & Kalkınma kartı yerleştirildi.',
      'Ekonomi & Harita Tutarlılığı: Vasal haraç gideri bütçe dökümüne eklendi, harita etiket yoğunluğu ayarı canlı tuvalle tam uyumlu hale getirildi ve kod mimarisi modülerleştirildi.',
    ],
  },
  {
    version: '1.2.0',
    title: '1934 II. Dünya Savaşı Arifesi Senaryosu & 1.341 Eyaletlik Dünya Haritası',
    dateLabel: 'Kasım 2026',
    highlights: [
      '1934: Fırtına Öncesi Senaryosu: 68 tarihsel devlet, döneme özgü lider kadrosu, sanayi ve askeri güç dengeleriyle eklendi.',
      '1.341 Eyaletlik AoH3 Ölçeğinde Harita: Küresel sınırlar, adalar, boğazlar ve stratejik geçitler yüksek hassasiyetle genişletildi.',
      'Çevrimdışı Çalışma & Mobil HUD İyileştirmeleri: İnternetsiz oynanış kararlılığı, dokunmatik hedefler ve harita çizim performansı güçlendirildi.',
    ],
  },
  {
    version: '1.1.0',
    title: '1440 İmparatorluklar Çağı, Taktik Meydan Muharebeleri & Hanedan Sistemi',
    dateLabel: 'Ekim 2026',
    highlights: [
      '1440 ve 2026 Senaryoları: Tarihsel hükümdarlar, teknoloji ağaçları, kuşatma/topçu mekanikleri ve deniz aşırı çıkartma harekâtları.',
      'Kayıt Yöneticisi & Zaman Atlamalı Arşiv (Timelapse): Çoklu kayıt yuvaları ve kampanya sınır geçmişini film gibi izleme özelliği.',
    ],
  },
];

export const UPCOMING_ROADMAP: RoadmapMilestone[] = [
  {
    targetVersion: '1.5.0',
    title: 'Gerçekçi Diplomasi Kuralları & AoH3 Bayrak-Tıklama Diplomasi Kartı',
    statusLabel: 'Sıradaki Güncelleme',
    items: [
      'İttifak & Ticaret Kontenjanları: Devlet gücüne göre dinamik ittifak/ticaret sınırı ve senaryo başlangıcındaki aşırı hazır paktların temizlenmesi.',
      'Coğrafi Mesafe, Deniz Komşuluğu & İdeoloji Hesabı: Çok uzaktaki veya zıt ideolojideki devletlerin mantıksız paktları reddetmesi.',
      '5 Yıllık Süreli İttifaklar & Ateşkes Kuralı: Süresi dolan ittifakların yenilenmesi ve bozulan paktlar sonrası zorunlu ateşkes süresi.',
      'Bayrağa Tıklayarak Hızlı Ülke & Diplomasi Kartı: Harita veya üst çubuktaki ülke bayrağına dokunulduğunda anında açılan AoH3 tarzı diplomasi ekranı.',
    ],
  },
  {
    targetVersion: '1.6.0+',
    title: 'Askerî Akademi, Başkent Taşıma & Taksitli Kredi Sistemi',
    statusLabel: 'Planlanan',
    items: [
      'Askerî Akademi & Kurmay Sistemi: Doğrudan ordulara atanan uzman generaller ve akademi gelenekleri.',
      'Başkent Taşıma, Eyalet Net Gelir Göstergesi & Taksitli Kredi Sistemi: Stratejik başkent değişimi ve şeffaf il bazlı ekonomi yönetimi.',
    ],
  },
];
