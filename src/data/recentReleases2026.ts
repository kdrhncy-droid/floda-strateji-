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
    version: '1.18.5',
    title: 'İnce Bildirimler, Ferah Eyalet Paneli & Tam Arayüz Ölçeği',
    dateLabel: '30 Aralık 2026',
    isCurrent: true,
    highlights: [
      'İnce Tek Satırlı Başarım Bildirimi: Kalın 3 satırlı başarım kutusu ince ve zarif bir şeride indirildi; açıklama dokunulduğunda veya üzerine gelindiğinde açılır, sağ üstteki boş alanda haritayı kapatmadan durur.',
      'Temiz Mobil Rehber Şeridi: Yatay telefon ekranında dar alanda kısalan adım başlığı kaldırıldı; sade "Adım 1/5", eylem düğmesi ve küçültme/kapatma kontrolleri bırakıldı.',
      'Daha Kompakt Eyalet Paneli, Sağ Uyarılar ve Yıllık Gazete: Seçili eyalet aksiyon düğmeleri, sağ üst uyarı çipleri ve yıllık gazete rozeti yatay mobil görünümde inceltilerek daha geniş harita alanı açıldı.',
      'Tam Arayüz Ölçeği (Kompakt / Standart / Büyük): Ayarlardaki arayüz boyutu seçeneği artık üst çubuk ve menüyle sınırlı kalmayıp bildirimler, başarım şeridi, rehber, sağ uyarılar, mini harita, eyalet paneli ve yan çekmecelerin tamamına köşelerinden kaymadan uygulanır.',
    ],
  },
  {
    version: '1.18.4',
    title: 'Mobil Yatay Düzen, Kış Okunabilirliği & 1512 Başkent Düzeltmesi',
    dateLabel: '30 Aralık 2026',
    isCurrent: false,
    highlights: [
      'Üst-Sol Eğitim & Bildirim Çakışması Giderildi: Mobil yatay ekranda "Adım 1/5" rehber şeridi üst-sol bayrak bildirimleriyle üst üste binmeyecek şekilde daraltılıp dengelendi.',
      'Sadeleşmiş Eyalet Birlik Şeridi: Mobil yatay görünümde boş (0) birlik kartları gizlenip aktif sınıflar ve "+ Birlik" düğmesi öne çıkarıldı; alt panel alanı ferahladı.',
      'Kış Karı & Ülke Adı Okunabilirliği: Kış örtüsünün saydamlığı yumuşatıldı ve ülke adlarına daha belirgin parşömen hale/mürekkep kontrastı eklendi.',
      '1512 Başkent Yıldızı Düzeltmesi: Başkenti taşınan tarihî senaryolarda (ör. 1512’de Ankara yerine Kostantiniyye) eski başkentte ikinci yıldız çıkması engellendi.',
      'Yeni Oyun Kurulum Hizası: Yatay telefon ekranında "Tema" ok düğmeleri kaydırmasız görünür hâle getirildi ve ideoloji/din bilgisi kesilmeden sarılıyor.',
    ],
  },
  {
    version: '1.18.3',
    title: 'Canlı Akış Şeridi Kaldırıldı & Mobil Harita Alanı Açıldı',
    dateLabel: '30 Aralık 2026',
    isCurrent: false,
    highlights: [
      'Canlı Akış (Minimap Üstü 3 Satırlı Olay Şeridi) Kaldırıldı: Sağ alt harita bölgesini kapatan ve mobil yatay ekranda yazıları kesilen canlı olay şeridi ile ayarlardaki aç/kapa anahtarı tamamen temizlendi; dünya olayları haber çekmecesi ve bildirim rozetlerinden izlenmeye devam eder.',
    ],
  },
  {
    version: '1.18.2',
    title: 'Ses, Bildirim Filtresi, Senaryo Etiketi ve TR/EN Çeviri Düzeltmeleri',
    dateLabel: '30 Aralık 2026',
    isCurrent: false,
    highlights: [
      'Dönem Müziği Geçiş Düzeltmesi: Savaş bittiğinde veya farklı tarihî senaryoya geçildiğinde eski marşın (Plevne/Mebusan/Diplomasi) takılı kalması giderildi; yeni oyun başlatıldığında dönem parçası ilk andan doğru seçilir.',
      'Konumsal Savaş Sesi İyileştirmeleri: Kaleli eyaletlerde kuşatma (SIEGE) sesi aktif edildi, deniz savaşları ile harita dünya-sarma ofsetleri eklendi ve küresel muharebe sesiyle cooldown çakışması ayrıldı.',
      'Bildirim Filtresi Hassasiyeti & TR/EN Çeviri: Savaş bildirimleri kapatıldığında saldırmazlık paktı gibi diplomatik uyarıların yutulması engellendi; yeni ses, müzik kütüphanesi ve bildirim filtresi ekranları İngilizce (EN) dil desteğine bağlandı.',
      'Senaryo Yükleme Etiketi Güvenliği & Test Kararlılığı: Harici senaryo değişimi veya zaman aşımı durumunda yükleme göstergesinin takılı kalması önlendi ve müzik geçiş testi kararlı hâle getirildi.',
    ],
  },
  {
    version: '1.18.1',
    title: 'Döneme Uygun Müzik Kütüphanesi, Konumsal Savaş Sesi & Bildirim Filtreleri',
    dateLabel: '30 Aralık 2026',
    isCurrent: false,
    highlights: [
      'Tüm 11 Senaryoya Dönem Müziği Eşleştirmesi: 1836–1934 Osmanlı/Türkiye seferleri Plevne ve Mebusan marşlarına, 1939–1950 dönemleri orkestral sefer temasına, 1991 ise diplomasi temasına bağlandı; Ayarlar → Ses & Müzik altına tek tıkla 6 parçalık çevrimdışı müzik seçici eklendi.',
      'Konumsal Savaş Sesi: Haritada yakınlaştırılan cephelerdeki çatışma ve topçu sesleri ekranın sağ/sol konumuna ve mesafeye göre stereo dengelenerek çalar; Ayarlar’dan tek dokunuşla açılıp kapatılabilir.',
      'Gelişmiş Bildirim Filtreleri (4 Kategori): Savaş & Kuşatma, Diplomasi & Pakt, İnşaat & Altyapı ve Hanedan & Veraset bildirimleri ayrı ayrı filtrelenebilir ve cihazda saklanır.',
      'Anlık Senaryo Etiket Senkronu: Yeni Oyun kurulumunda büyük tarihî senaryolara geçerken köşe etiketi beklemeden yeni dönemi gösterir.',
    ],
  },
  {
    version: '1.18.0',
    title: 'Mobil Hız Sıçraması: WebP Görsel Sıkıştırma (-119 MB) & Otomatik Performans Dengesi',
    dateLabel: '30 Aralık 2026',
    isCurrent: false,
    highlights: [
      'Paket Boyutu %94 Küçüldü (127 MB → 8 MB): Kullanılmayan 46 MB ham referans görseller temizlendi; 69 MB tutan 10 salgın kartı ve 1 tarihî olay görseli 1024px WebP formatına (58–93 KB) sıkıştırılarak toplam görsel boyutu 72 MB’tan 762 KB’a indirildi.',
      'Otomatik Performans Dengesi (FPS): Uzun savaşlarda çizim süresi yükseldiğinde harita kalitesini seçili tavanı aşmadan geçici düşürüp rahatlayınca geri yükselten akıllı dengeleyici eklendi; Ayarlar → Grafik altından tek dokunuşla açılıp kapatılabilir.',
      'Akıcı Görsel Çözme & Önbellek Yenilemesi: Olay ve salgın banner görsellerine eşzamansız çözme (decoding="async") eklendi, medya önbelleği v2’ye taşındı ve yeni eklenen görseller için 260 KB otomatik boyut sınırı koruma testine bağlandı.',
    ],
  },
  {
    version: '1.17.0',
    title: '5 Yeni Tarihî Senaryo (1836–1991), Genişletilmiş Lider Arşivi & Topluluk Senaryo Editörü',
    dateLabel: '30 Aralık 2026',
    isCurrent: false,
    highlights: [
      '5 Yeni Tarihî Senaryo (Toplam 11 Dönem): 1836 (Viktorya & Tanzimat Çağı), 1914 (I. Dünya Savaşı Eşiğinde), 1939 (II. Dünya Savaşı Şafağı), 1950 (Soğuk Savaş & Demir Perde) ve 1991 (Yeni Dünya Düzeni) başlangıç haritaları, dönem blok ittifakları ve sınırlarıyla eklendi.',
      'Genişletilmiş Tarihî Lider, Hanedan & Portre Arşivi: II. Mahmud, V. Mehmed Reşad, İsmet İnönü, Celal Bayar, Turgut Özal, II. Wilhelm, Adolf Hitler, Harry S. Truman, Josef Stalin ve Boris Yeltsin dahil her yeni dönem için 20+ büyük/bölgesel gücün tarihî liderleri, halef kuyrukları ve döneme uygun portreleri bağlandı.',
      'Topluluk Senaryo Editörü (4 Sekmeli Stüdyo & JSON Paylaşım): Senaryo Seç ekranındaki "Senaryo Editörü" ile kendi alternatif tarih veya tarihî senaryonu kur; ülke adı, lider, hazine, ordu gücü, toprak devri ve başlangıç ittifak/savaşlarını düzenle, JSON olarak dışa/içe aktar ve tek dokunuşla "Kaydet & Haritada Başlat" ile canlı haritada oyna.',
      '5 Çağ Sekmeli Hızlı Katalog & Kayıtlı Topluluk Şeridi: 11 tarihî senaryo için 5 çağ filtresi (Tümü, 1440–1683, 1836–1914, 1934–1950, 1991–2026) ve cihazda saklanan "Topluluk Senaryolarım" hızlı başlatma/düzenleme şeridi eklendi.',
      'Düzeltme — Tek Merkezli Tarih & Takvim Sistemi (1836–1991): Yeni 5 senaryoda oyun içi saat, takvim, hava durumu, mevsim, zaman atlaması, yıllık gazete, kanal açılışları, koalisyon duyuruları ve araştırma yılı hesabının 2026 yerine gerçek başlangıç yılını (1836/1914/1939/1950/1991) göstermesi sağlandı.',
    ],
  },
  {
    version: '1.16.1',
    title: 'Mat Politik & Keskin Dağ Haritası, Katman Anahtarları, Senaryo Arama ve Altın Sınır Vurgusu',
    dateLabel: '30 Aralık 2026',
    isCurrent: false,
    highlights: [
      'Yeni "Mat Politik & Keskin Dağ" Harita Stili: Siyasi ülke renklerini boğmadan temiz mat tonlar üstüne keskin dağ sırtları ve topoğrafik kabartma işleyen yeni harita teması Ayarlar → Harita ve Yeni Oyun kurulum çubuğuna eklendi.',
      'Görsel Katman Performans Anahtarları: Ayarlar → Harita sekmesine "Dağ Kabartması & Arazi Dokusu" ile "Kale & Sur Zincirleri" için tek dokunuşla canlı aç/kapa anahtarları eklendi.',
      'Senaryo Arama, Çağ Filtresi & Öne Çıkan Güçler: Yeni Oyun senaryo ekranına Türkçe karakter duyarsız arama çubuğu, çağ filtresi sekmeleri (Tümü, 1440–1683, 1876–1934, Modern) ve kartlarda öne çıkan güçler şeridi eklendi.',
      'Seçili Ülke Parlak Altın Sınır Vurgusu: Yeni Oyun harita kurulumunda seçili ülkenin kara ve kıyı sınırları parlak altın ışık çerçevesiyle anında öne çıkarılır.',
    ],
  },
  {
    version: '1.16.0',
    title: '2.5D Dönem Askerleri, Tek Tıkla Cephe Hattı, Portreli Amiraller, Büyük Kanallar & Canlı Akış',
    dateLabel: '30 Aralık 2026',
    isCurrent: false,
    highlights: [
      '6 Dönemlik 2.5D Asker Figürleri, Tanklar & Başkent Siluetleri: 1440 Orta Çağ baltalı piyadeden 2026 modern taktik askere ve zırhlı tanklara kadar gölgeli, animasyonlu 2.5D birlik figürleri ile medeniyetlere özel 2.5D başkent siluetleri eklendi (Ayarlar’dan tek dokunuşla açılıp kapatılabilir).',
      'Kompakt Tek-Üst-Bar Mobil Düzen: Yatay telefonlarda haritanın %91’inden fazlasını açan sade tek üst bar ve Ayarlar’dan aç/kapa seçeneği eklendi.',
      'Tek Tıkla Cephe Hattı & Portreli Amiraller: İç eyalet ihtiyatlarını aktif düşman sınırlarına tek dokunuşla dağıtan Cephe Hattı düğmesi ile yağlı boya portreli Amiral kiralama/filoya atama (saldırı, zırh, hız ve moral bonusları) eklendi.',
      'Süveyş (1869), Kiel (1895) & Panama (1914) Kanal Olayları ve Savaş Mülteci Akışı: Tarihî kanal açılışları, haftalık geçiş ücreti gelirleri, tek tıkla konuma odaklanma ile savaş bölgelerinden mülteci akışı ve "Açık Kapı / Sınır Kontrolü" politika seçimi eklendi.',
      'Kültür Aileleri, Ulusal Para Birimi & 3 Satırlık Canlı Olay Şeridi: 6 Kültür Ailesi ve 11 Kültürün dünya paylarını gösteren İstatistik sekmesi, çağa/ülkeye uygun Ulusal Para Birimi gücü göstergesi ve mini harita üstünde kapatılabilen 3 satırlık Canlı Olay Şeridi eklendi.',
    ],
  },
  {
    version: '1.15.0',
    title: 'Ticari İmtiyazlar, Kale/Sur Zinciri, 6’lı Mini Birlik Kartı, Askerî Üsler & Denge Paketi',
    dateLabel: '29 Aralık 2026',
    isCurrent: false,
    highlights: [
      'Ürün Bazlı Küresel Pazar, 5–10 Yıllık Ticari İmtiyazlar & Deniz Ablukası: Pasta grafikli ürün pazarı, peşin altın karşılığı 5/10 yıllık ticari imtiyaz anlaşmaları ve deniz ablukasının ticaret ile imtiyaz akışına doğrudan etkisi eklendi.',
      'Fiziksel Kale/Sur Zinciri & 6’lı Resimli Mini Ordu Kartı: Komşu tahkimatları birleştiren taş sur hatları ile yıldız tabyalar haritaya eklendi; seçili ordu ve eyalet alt çubuğunda çağa uygun 6 resimli birlik kartı gösterilmeye başlandı.',
      '5 Yıllık Askerî Üsler & Dengelenmiş Casusluk İsyan Kışkırtma: Dost ülkelerde stratejik askerî üs kiralama (ikmal/hareket/savaş sisi desteğiyle) ve %60+ sızma şartlı iki kademeli İsyan Kışkırtma operasyonu aktif edildi.',
      'İlişki Düşürme Kampanyası, Snowball Önleme & Eyalet Dengeleme: 30 günlük gerçekçi diplomatik ilişki düşürme, büyük imparatorluklarda aşırı genişleme/enflasyon paritesi, 3.498 eyalet optimizasyonu, sadeleştirilmiş 4 hızlı + "Diğer" harita modu ve yabancı bildirim spam temizliği tamamlandı.',
    ],
  },
  {
    version: '1.14.0',
    title: 'Teçhizat & Taktik Savaş Devrimi, 5 Görselli Ordu Doktrini ve Mobil Rötuşlar',
    dateLabel: '28 Aralık 2026',
    isCurrent: false,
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
    targetVersion: '2.0.0',
    title: '%100 İngilizce Dil Desteği, Hotseat Modu ve Ülkelere Özel Kampanya Görev Zincirleri',
    statusLabel: 'Sıradaki Güncelleme',
    items: [
      '%100 İngilizce Dil Desteği (i18n): Tüm diplomasi, ekonomi, savaş ve olay pencerelerinde eksiksiz Türkçe / İngilizce dil geçişi.',
      'Tek Cihazda Hotseat Çok Oyunculu Mod: Aynı telefon veya tablet üzerinden sırayla arkadaşlarla çok oyunculu büyük strateji kampanyası.',
      'Büyük Ülkelere Özel Kampanya Görev Zincirleri: Tarihî karar ağaçları, dönem hedefleri ve özel zafer senaryoları.',
    ],
  },
];
