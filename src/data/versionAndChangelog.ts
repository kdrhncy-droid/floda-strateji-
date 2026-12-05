export const APP_VERSION = '1.7.9';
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
    version: '1.7.9',
    title: 'Ordu Birleştirme Düzeltmesi, FPS Ölçüm Aracı ve 2026 Sıralama Doğrulaması',
    dateLabel: 'Aralık 2026',
    isCurrent: true,
    highlights: [
      'Ricat Alayı Düzeltmesi: Savaştan sağ çıkan birlikler “Ricat Alayı” adıyla ve dolum işaretiyle ayrı yığın kalıyordu; eski kural bu yığını dokunulmaz saydığı için o eyaletteki TÜM birleştirmeyi bloke ediyordu. Artık adlı ve dolum işaretli AI yığınları da Ana Ordu’ya katılıyor.',
      'Ölçülen Etki: 180 günlük savaş simülasyonunda en dağınık ülkenin ordu sayısı 25 → 9’a, isimli ayrı yığın sayısı 284 → 54’e, dolum işaretli yığın 77 → 6’ya indi.',
      'FPS Ölçüm Aracı: `npm run fps:probe` gerçek oyunda (2026, Türkiye) kare sürelerini ölçüp `artifacts/shots/fps-report.json` yazar. İlk ölçüm: ortalama 50,5 FPS, p95 kare 16,8 ms, en kötü kare 466 ms, karelerin %1,7’si 100 ms üzeri.',
      'Tick Profili: 6 savaşlı 2026 dünyasında tick ortalaması 92,6 ms (p95 654 ms). Yükün %80’i günlük diplomasi/AI turu fazında (ort. 202 ms, p95 704 ms); tick zaten Web Worker’da çalıştığı için bu süre doğrudan FPS düşüşü değil, kare atlamalarının kaynağı.',
      'Sıralama Doğrulaması: 2026’da Türkiye 11. sıra (ABD · Çin · Hindistan · Japonya · Almanya · Rusya · BK · Fransa · İspanya · İtalya · Türkiye) oyun içi ekranda doğrulandı: “Küresel Sıranız: #11 / 182 Devlet”.',
      'Test Aracı: `npm run shots:gameplay -- --scenario=2026 --rankings` ile 2026 senaryosu ve Dünya Güç Sıralaması ekranı doğrudan görüntülenebiliyor.',
    ],
  },
  {
    version: '1.7.8',
    title: '2026 Güç Dengesi: Gerçek GSYH Ölçeği ve GSYH Merkezli Dünya Sıralaması',
    dateLabel: 'Aralık 2026',
    highlights: [
      'Gerçek GSYH Ölçeği: 2026 senaryosunda büyük ekonomiler artık birbirine sıkışmış değil. ABD 460’tan 740’a, Çin 601’e çıktı; Almanya, Japonya, Hindistan, Birleşik Krallık ve Fransa Türkiye’nin belirgin şekilde önüne geçti.',
      'GSYH Merkezli Sıralama: Dünya Güç Sıralaması artık eyalet ve bina sayısıyla değil, eyalet GSYH toplamıyla belirleniyor. Prestij ve eyalet sayısı yalnızca küçük bir katkı yapıyor.',
      'Türkiye 11. Sırada: 2026 senaryosunda sıralama ABD · Çin · Hindistan · Japonya · Almanya · Rusya · Birleşik Krallık · Fransa · İspanya · İtalya · Türkiye şeklinde. Türkiye’nin ekonomisi kalibre edilmiş hâliyle korundu, yalnızca rakiplerinin hak ettiği mesafe açıldı.',
      'Tek Kaynak Veri: Ülke GSYH’ları artık countries2026.json içine elle yazılmıyor; gerçek 2026 GSYH tablosundan tek bir kuvvet yasasıyla türetiliyor (scripts/apply-2026-power-profiles.ts).',
      'Kademe Tutarlılığı: Süper güç / büyük güç / bölgesel güç kademeleri tek bir fonksiyondan geliyor; ABD ve Çin artık gerçekten süper güç olarak başlıyor (başkent sarayı, ulusal müze, araştırma bonusu).',
      'Geriye Dönük Uyum: 1440, 1683 ve 1934 sıralamaları kontrol edildi; ilk üç sıra değişmedi (1440: Ming, Osmanlı, Memlük).',
    ],
  },
  {
    version: '1.7.7',
    title: 'Kış Sisi Düzeltmesi: Keskin Kar Sınırı ve Tanecik Dokusu',
    dateLabel: 'Aralık 2026',
    highlights: [
      'Kış Sisi Giderildi: Kar örtüsünün tepe saydamlığı 0,88’den 0,46ya indirildi; harita artık kışın da süt beyazı bir perde altında kalmıyor.',
      'Keskin Kar Sınırı: Düşük yoğunluklu bölgeler tamamen şeffaf, yüksek yoğunluk doygun. Kar yalnızca gerçekten biriken kuzey enlemlerinde ve dağ sıralarında görünüyor.',
      'Tanecik Dokusu: Yüksek frekanslı gürültü katmanı eklendi; örtü boya lekesi değil kar tanesi gibi okunuyor.',
      'Okunabilirlik: Ülke renkleri, eyalet sınırları ve isimler kar altında okunur kalıyor; dağ yarıklarının koyu gölgesi korundu.',
    ],
  },
  {
    version: '1.7.6',
    title: 'AI Ana Ordu Sistemi, Otomatik Birleşme ve Kalkınma Yatırımları',
    dateLabel: 'Aralık 2026',
    highlights: [
      'Ana Ordu (Main Stack) Sistemi: Yapay zekâ ordularını eyalet eyalet 0.1-0.7 birlikler hâlinde dağıtmayı bıraktı. Ülkenin toplam askerine göre dinamik ordu limiti (1-25) ve ideal ordu boyu (küçük devlet 20.0, büyük güç 50.0-80.0) hesaplanıyor.',
      'Otomatik Birleşme: Aynı eyalette duran AI orduları tek orduya katılıyor; fazlalık ve küçük ordular "MERGING" niyetiyle en yakın Ana Ordu’nun eyaletine yürüyor ve varışta birleşiyor.',
      'Savaş AI İzolasyonu: Birleşmek için yürüyen ordulara savaş AI’ı başka emir vermiyor; 2.000 askerin altındaki birlik tek başına saldırı, işgal veya devriye görevi almıyor.',
      'AI Kalkınma Bütçesi: Barışta ordu payı kademeli olarak düşüp ekonomi, bilim ve nüfus payı yükseliyor; savaşta ordu önceliği korunuyor.',
      'Yatırım Rezervi: AI hazinesini asker basmaya kadar boşaltmıyor; bina, araştırma ve medeniyet mirası yatırımlarına pay kalıyor.',
      'AI Nüfus Yatırımı: Yapay zekâ artık en kalabalık eyaletlerine insan gücü kademesi yatırımı yapıyor (daha önce hiç yapmıyordu).',
      'Cephe Koruması: Savaş sınırındaki eyalette 400 askerlik koruma garnizonu bırakılıyor, böylece ordu toplanırken sınır savunmasız kalmıyor.',
    ],
  },
  {
    version: '1.7.5',
    title: 'Yunanistan 10m Kıyıları, Ege & İyon Adaları ve Çift Ada Düzeltmesi',
    dateLabel: 'Aralık 2026',
    highlights: [
      'Yunanistan Kıyıları (10m): Ülkenin ana kara halkası 10m Natural Earth verisiyle değiştirildi; Attika, Mora, Halkidiki parmakları ve Ege kıyısındaki girinti-çıkıntılar gerçek hattına oturdu.',
      'Ege ve İyon Adaları: 10m veride ayrı halka olarak duran 55 ada (Girit, Eğriboz, Midilli, Sakız, Sisam, Kos, Rodos, Kerpe, Taşoz, Semadirek, İyon adaları, Kiklad ve Sporadlar) Yunanistan topraklarına bağlandı; adalar artık boş deniz olarak görünmüyor.',
      'Çift Ada Hatası Giderildi: 110m verisinin tek halkada birleştirdiği adaların (Girit, Sicilya gibi) hem kaba hem ince hâli birlikte çizilip ada üzerinde düz kirişler oluşturuyordu; eşleştirme iki geçişe ayrıldı ve tüm dünyada yinelenen ada halkası kalmadı.',
      'Sınır Bütünlüğü: Kara sınırı komşuları (Bulgaristan, Türkiye) 110m yaylarında bırakıldı; yalnızca kıyı halkaları inceltildi, ülke ve eyalet kimlikleri ile tohum sayıları değişmedi.',
    ],
  },
  {
    version: '1.7.4',
    title: '1x Uzak Görünüm Akıcılığı, Başkent Bayrakları, Siyah Şehir Etiketleri & Özgün Araştırma Görselleri',
    dateLabel: 'Aralık 2026',
    highlights: [
      '1x Uzak Görünüm Performansı: Haritadan tam uzaklaşıldığında yaşanan anlık kare düşüşleri giderildi; önbellek ve görünüm geçişleri akıcı hâle getirildi.',
      'Kademeli Harita Etiketleri & İç Sınırlar: Uzaklaşırken şehir isimleri daha erken gizlenip başkentlerin üzerinde ülkelerin kendi bayrakları belirir; orduların kaybolduğu uzaklıkta iç şehir sınırları ve bayraklar da gizlenerek yalnızca temiz ülke sınırları ve isimleri kalır.',
      'Sabit ve Kompakt Bayraklar: Başkent bayrakları küçültüldü ve haritayı kaydırırken bazı bayrakların kaybolmasına yol açan yerleştirme ve atlas sorunu giderildi.',
      'Siyah ve Ölçülü Şehir İsimleri: Gereğinden büyük görünen şehir etiketleri eyalet boyutuna göre küçültüldü ve net siyah yazı stiline geçirildi.',
      'Tek Fotoğraflı & Özgün Araştırma Kartları: Teknoloji ağacı kartlarındaki üçlü görsel kaldırılarak tam oturan tek büyük tarihî görsele geçildi ve tekrar eden görseller farklı sanat eserleriyle yenilendi.',
    ],
  },
  {
    version: '1.7.3',
    title: '1683 Viyana Senaryosu, 60 FPS Akıcılık, İç Sınır Parlaması & Bakım Dengesi',
    dateLabel: 'Aralık 2026',
    highlights: [
      '1683: II. Viyana Kuşatması Senaryosu: 1683 yılına özel sınırlar, ittifak/vasallık olmadan dengeli başlangıç, 57 devletin tamamı için döneme özgü tarihî hükümdarlar, din tanımları ve kültürel yağlıboya hükümdar/danışman portreleri eklendi.',
      'Savaş ve Hızlandırma Akıcılığı (FPS Düzeltmesi): Uzak görünümde ve 3x–5x hızlarda yaşanan kare düşüşlerini önlemek için ülke bazlı tek geçişli sınır parlaması, akıllı harita katman önbelleği, ikmal hattı önbelleği ve mobil tuval ölçeklendirmesi optimize edildi.',
      'Ülke Renginde İç Sınır Parlaması: Sınırlardaki soluk krem parıltı kaldırıldı; her ülkenin kendi harita rengini canlı biçimde koruyan çok katmanlı iç sınır parlaması eklendi.',
      'Temiz Senaryo Seçimi & Kayıt Uyumu: Sandbox, Ekonomik Hegemonya ve Küresel Koalisyon Krizi modları kaldırılarak yalnızca 6 ana senaryo bırakıldı; eski tarayıcı kayıtları açılışta otomatik olarak uyumlu senaryoya geçirilir.',
      'Ordu ve Donanma Bakım İndirimi: Kara ordularının asker başı temel günlük bakım oranı %15 düşürüldü; tüm çağlardaki savaş gemilerinin günlük bakım giderleri yaklaşık %15 azaltıldı.',
    ],
  },
  {
    version: '1.7.2',
    title: 'Ordu Rotaları, YZ ve Çevrimdışı İyileştirmeleri',
    dateLabel: 'Aralık 2026',
    highlights: [
      'Yürüyen Kara Orduları: Kendi hareket halindeki ordunuzu seçip Rotayı Değiştir ile yeni hedef verebilirsiniz. Güvenli bir geri dönüş mümkünse ordu konumunu koruyarak döner; diğer rotalar mevcut geçişten sonra uygulanır. Yeni savaş açılmaz ve ricat eden birliklerin rotası değiştirilemez.',
      'Deniz Sevki: Limana giden orduya çıkarma sonrası kara hedefi verilebilir. Mevcut deniz geçişi ve ara noktalar korunur; rota güvenli çıkarmadan sonra başlar. Denizdeyken çıkarma noktası veya açık deniz hedefi değiştirilemez.',
      'YZ Rotaları: Yeterli ve yakındaki yürüyen birlikler kuşatılan dost eyaletlere yardım edebilir. Planlı geçiş kapandığında YZ, mevcut hedefi için güvenli bir alternatif arar; uygun yol veya kuvvet bulunması garanti değildir.',
      'Çok Oyunculu: Rota komutları sunucuda ordu sahibine göre doğrulanır ve iki oyuncuya eşit şekilde gönderilir.',
      'Çevrimdışı Oynanış: Oyun görselleri ve ses efektleri de ilk çevrimiçi yüklemede önbelleğe alınır. Hazır olmasını bekledikten sonra tek oyunculu sefer açılabilir, kaydedilebilir ve yüklenebilir. İlk önbellek yaklaşık 19 MB’tır; çok oyunculu oyun bağlantı gerektirir.',
      'Telefon Ekranı: Oyun yatay kullanım için tasarlanmıştır; telefon dikey konumdayken yataya çevirme uyarısı gösterilir.',
      'Altyapı ve Güvenlik: Ordu hareketleri, harita, kayıt ve YZ kodunun bazı bölümleri ayrıştırıldı; bağımlılıklar güncellendi.',
    ],
  },
  {
    version: '1.7.1',
    title: 'Ordu Toparlanması, Yavaş Diplomasi & Senaryo Dengesi',
    dateLabel: 'Aralık 2026',
    highlights: [
      'Yürüyen Kara Orduları: Kendi ordunuzu seçip Rotayı Değiştir ile hedef seçebilir veya hedefe sağ tıklayabilirsiniz. Geri dönüş mümkünse ordu konumunu koruyarak hemen yön değiştirir; diğer rotalar mevcut geçişten sonra izlenir. Yeni savaş açılmaz. Ricat değiştirilemez; limana yönelen deniz sevkleri için çıkarma sonrası kara rotası seçilebilir. YZ yakın kuşatmalara yardım edebilir ve kapanan geçişlerde güvenli alternatif arar.',
      'YZ Savunması: Düşman tarafından kuşatılan şehirlerde YZ saldırı yerine önce ulaşılabilir ve yeterli kurtarma gücü arar; uygun takviye yoldayken tekrar göndermez. Stratejik YZ de kuşatma sürerken yeni saldırı başlatmaz. Ulaşım veya yeterli kuvvet yoksa kurtarma garanti değildir.',
      'Küçük YZ Birlikleri: Savaşta güvenli iç bölgelerdeki 1.000 veya daha az kişilik sıradan birlikler uygun komşu birliklerde toplanabilir; sınır, başkent, muharebe ve özel birlikler korunur.',
      'Yenilgi Barışı: Oyuncu savaş lideriyken savaş skoru -100 olursa, toprak talebi için gerekli kontrol yoksa dahi yalnızca mevcut hazinenin %25’iyle (en fazla 1.000 altın) sınırlı, toprak veya vasallık içermeyen yenilgi anlaşması açılır; oyuncu anlaşmayı onaylayınca savaş biter. Toprak taleplerinin mevcut koşulları korunur.',
      'Şekillendirilebilir Osmanlı İmparatorluğu: Kırmızı zemin, yeşil daire ve üç altın hilalli bayrak kullanılır; şekillendirildiğinde ülke rengi kırmızı olur ve ordu bayrakları yeni kimliği gösterir. Eski şekillendirilmiş kayıtlarda özel seçilmiş harita rengi korunur.',
      'Barış Sonrası Ateşkes: Yeni barış anlaşmalarında karşı taraflar arasında 3 yıl (1095 gün) ateşkes uygulanır; bu süre boyunca yeniden savaş sebebi hazırlanamaz veya savaş açılamaz. Önceden imzalanmış anlaşmaların süresi değişmez.',
      'Savunma Savaşı: Saldırıya uğrayan tarafın barışta aldığı toprak ve vasallık için agresif genişleme kazanımı %50 azaltıldı; barış ekranı indirimi gösterir. Saldıran tarafın maliyeti değişmedi.',
      'Koalisyon Eşiği: YZ koalisyon müdahalesi ve koalisyon paktı artık 100 agresif genişleme eşiğini kullanır; 100 altında normal savaş tehdidi ve savaş sebebi kuralları geçerlidir.',
      'Ordu ve Donanma Bakımı: Kara ordusunun temel günlük bakım oranı önceki değerden %10 daha azaltıldı; tüm gemi sınıflarının günlük bakım bedeli yaklaşık %10 azaltıldı (tam altına yuvarlanır). Savaş, ikmal aşımı ve diğer çarpanlar ile bina bakımı değişmedi.',
      'Barış Sonrası İşgal: Üçüncü bir devletin başka savaşta işgal ettiği topraklar yok sayılarak eski sahibinin erken ilhak edilmesi önlendi. Eski kayıtlarda önceki sahibi kesin kayıtlı ve elenmiş, iki tarafı da barışta olan sahipsiz işgaller kalıcı kontrol olarak onarılır; önceki sahibi yaşayan veya belirsiz işgaller otomatik ilhak edilmez.',
      'Denizden Ordu Sevki: Kıyıdan erişilemeyen kıyı veya iç bölge hedefine ordu güvenli deniz rotasını ve gerekirse dost limandan kara yolunu izleyebilir; düşman deniz hâkimiyeti veya kapanan boğaz ilerlemeyi durdurur, çıkarma ablukası kuralları korunur.',
      'Tam İlhakta Deniz Ganimeti: Tamamen ilhak edilen ülkenin ele geçirilen limanında hareketsiz ve muharebede olmayan filosunun gemilerinin yarısı (aşağı yuvarlanır) limanı alan ülkeye geçer, kalanlar dağıtılır. Açık denizdeki gemiler ganimet olmaz.',
      'Ülke Rengi: Devlet özeti üzerinden kendi harita renginizi seçebilir veya varsayılan kimlik rengine dönebilirsiniz; seçim kayıtta saklanır.',
      'Ana Kara Barışı: %90 toprak skoruna alternatif olarak düşman başkenti ve bağlı ana karasının en az %75’i kontrol edildiğinde bütçeyle sınırlı toprak talebi açılır. Hızlı ve YZ taleplerinde bu alternatif sömürgeleri otomatik seçmez; tam ilhak için mevcut koşullar geçerlidir. Eski kayıtlarda önceden taşınmış başkent tespit edilemeyebilir.',
      'Medeniyet Şartları: Geçici işgaller kalıcı sahiplikten ayrı gösterilir; şekillendirmeyi engelleyen hazine ve diğer tüm koşullar ekranda açıklanır.',
      'Başlangıçta Agresif Genişleme: Yeni senaryolarda devletler geçmiş fetih cezası eklenmeden sıfır agresif genişleme ile başlar. Savaş ilanı ve fetih gibi oyun içi eylemler artışa yol açmaya devam eder; eski kayıtlar değiştirilmez.',
      'Denizaşırı İkmal: Dost/coğrafi olarak erişilebilir limanda duran donanma, güvenli deniz yolu ve başkente bağlı liman varsa dost eyaletlerde konuşlu orduyu destekler; düşman ablukası hattı keser. Ortak savaş cephesinde kara ikmali de mümkün.',
      'Miras Dengesi: Aylık bina mirasının ilk 15 puanı tam, üzerindeki kısmı %25 oranında sayılır; başkent yatırımı ve bina dışı kaynaklar bu azalmadan etkilenmez.',
      'Savaş Sonrası Destek: Sizin eyaletinize gelen yabancı ordu savaş veya geçiş hakkı sona erdiğinde geri gönderilirse bildirim gösterilir.',
      'Kongo Limanı: Haritanın sadeleştirilmiş kıyı çizgisinde denize kapalı görünen Matadi, Kongo ağzı üzerinden liman olarak tanımlandı.',
      'Donanma YZ: Filolar ulaştıkları düşman kıyısındaki ablukayı sürekli başka limana yönelmek yerine korur; onarım ve düşman filosunu önleme önceliklidir.',
      'İnşaat Bilgileri: Yapı kartlarının i bölümünde doğrulanmış etkiler, kurulma şartları, temel bakım ve seçili şehir için yerel üretim tahmini açıklanır.',
      'Savunma Paktı: Yalnızca saldırıya uğrayan tarafın savunmasında geçerlidir; saldırı savaşında çağrı listesine eklenemez ve eski seçimlerle de taarruza katılmaz.',
      'Boş Eyaletler: Asker bulunmayan seçili eyaletlerde 0 kişilik ordu işareti ve boş ordu kartları gösterilmez.',
      '1934 Almanya Adı: Senaryoda başlangıç adı Nazi Almanyasıdır; Nazi İmparatorluğu adı yalnızca ilgili medeniyet şekillendirildiğinde alınır.',
      'Şekillendirilebilir Alman Medeniyeti: Nazi İmparatorluğu önizlemesinde tarihî devlet bayrağı gösterilir; şekillendirildiğinde ülke ve kara ordusu bayrakları bu kimliğe geçer ve yeni şekillendirmede harita rengi koyu gri olur. 1934 başlangıç bayrağı değişmedi; deniz birimlerinin bayrak görünümü korundu.',
      'Kara Ordusu İkmal Göstergesi: Sağdaki sarı çubuk ikmal bağlantısı varsa doludur; bağlantı kesildiğinde boş ve uyarı renkli görünür. Hareket ve kuşatma sırasında bilgi takip edilmediği için gri gösterilir. Asker sayısının altındaki şeritler kaldırıldı; donanma değişmedi.',
      'Savaş Sebebi: Yeni bir savaş sebebi araştırması başlatmak için ilişkilerin -30’un altında olması gerekir. Daha önce başlamış hazırlıklar korunur; YZ’nin oyuncuya yönelik normal savaş sebebi hazırlığında da aynı eşik geçerlidir.',
      'Barış Güvenliği ve Ödemeler: Savaşa katılmayan ülkeler barış imzalayamaz, savaş lideri ayrı ateşkesle savaşı bozuk durumda bırakamaz. Tazminat ve haraç ödemeleri yenilen ülkenin mevcut hazinesiyle sınırlıdır.',
      'Kuşatma: Askeri kalmamış kuşatmalar artık eyalet ele geçirmez veya boş bir birlikle savaş başlatmaz; kuşatma kaldırılır.',
      'Hızlı Barış: Savaş lideri bütçeye seçilen müttefik işgallerini ilhak edebilir; alınabilecek il yoksa anlaşma sahte ilhak haberi veya cezası üretmeden reddedilir.',
      'İnşaat Maliyetleri ve Süreleri: İndirimli yapım süresi önizlemesi tekli ve toplu inşaatın gerçek süresiyle eşleşir; kuyrukta bekleme bu süreye dahil değildir. Yapı kartlarında ilk seviye bedeli belirtilir; şehir seçiminde tek seferlik altın ve miras bedeli ile yeni seviyenin indirim öncesi günlük temel bakımı açıklanır. Toplu inşada varsa toplam miras maliyeti de gösterilir. Yerel üretim tahmini net altın geliri değildir.',
      'Ülke Renginde Sınır Parlaması: Ülke sınırları ve kıyılarında ülke rengine uygun ışık uzak görünümde de gösterilir. Ayarlar → Grafik → Ülke Sınır Parlaması ile açılıp kapatılabilir; savaş sisi altındaki bölgelerde parlama gösterilmez.',
      'Bağımsız Müzik ve Efekt Sesleri: Müzik seviyesi ve müziği açma/kapatma düğmesi efektlerden ayrıldı. Genel ses seviyesi her ikisini etkiler; ses değiştirirken parça geçişinin yarıda kalması düzeltildi. Tarayıcıların otomatik oynatma kuralları geçerlidir.',
      'Kara Ordusu Plakaları: Ülke rengine uyumlu koyu arka plan, beyaz asker sayısı, metal çerçeveli kalkan bayrak ve sağda ikmal göstergesi gösterilir; hareket ve kuşatmada ikmal bilgisi izlenmediğinde gri kalır. Deniz birimleri değişmedi.',
      '1934 Almanya Görünümü: Yeni senaryolarda ülke harita rengi siyaha yakın koyu griye değiştirildi; Adolf Hitler için diğer hükümdarlardan ayrı yeni bir portre kullanılıyor.',
      'Kara Ordusu Bakımı: Temel asker başına bakım oranı %10 azaltıldı; ikmal aşımı, savaş ve diğer çarpanlar korunur. Donanma ve bina bakımı değişmedi.',
      'YZ Ordularında Parçalanma: Düşman YZ ve otomatik komutan 10 kara ordusunu katı sınır değil, yumuşak hedef olarak değerlendirir; güvenli iç bölgelerde uygun sevklerde ordunun tamamı gönderilebilir. Uygun YZ birlikleri kendi eyaletlerinde birleşir; savunma, özel ve toparlanan birlikler için istisnalar vardır. Farklı eyaletlerdeki garnizonlar görünmeye devam eder.',
      'Seyrek İsyanlar: Çekirdek dışı ve işgal altında olmayan eyaletlerde %85 huzursuzluktan sonra haftalık en fazla %0,5 isyan olasılığı vardır. Ülke başına isyan veya yayılma arasında 180 gün beklenir. Mevcut birlikleri kaybetmemek için garnizonlu ve konuşlu ordulu eyaletlerde ele geçirme olmaz; güçlü garnizonlar nadiren girişimi bastırabilir. İsyan kışkırtma casusluğu şimdilik kapalıdır.',
      'Çatışmalar Listesi: Oyuncunun devam eden muharebe ve kuşatmaları listelenir; bir satıra dokunarak ilgili eyalete ve savaş paneline gidilebilir. Liste savaş yüzdesi göstergelerinin altında yer alır; uzun listeler kaydırılabilir. Toplu işlem paneli açıkken liste gizlenir.',
      'Teknoloji Avantaj Puanları: Tamamlanan her teknoloji 1 avantaj puanı verir; tamamlanan teknoloji sayısı 5’in katına ulaştığında 1 ek puan kazanılır. Daha önce tamamlanmış teknolojilere geriye dönük puan verilmez.',
      'Kaynak Açıklamaları: Üst çubukta basılı tutunca araştırma, insan gücü, nüfus ve ikmal için tek açıklama açılır. Araştırma puanı adı ve aylık değerlerin birimleri açıkça gösterilir.',
      'Yeni Menü ve Kaynak İkonları: Üst kaynak çubuğu, ana menü ve diplomasi işlemlerinde daha belirgin görseller kullanılır.',
      'Asker Alma ve İkmal: 1.000 temel piyade 70, karma alım 85 altından başlar. Birliğin türü ve ordunun modernizasyonu fiyatı artırır; reformlar ve savaş yorgunluğu uygulanır. Ulusal ikmal kapasitesi %25 artar; sınır aşıldığında bakım ve muharebe cezaları korunur. Paralı şirketlerin fiyatı ayrı hesaplanır.',
      'Menü İkonları ve Küçük Ekran: Hazine ve maliyet göstergelerinde altın görseli tutarlı kullanılır; askerî geçiş/savaş onayı ve kurulum yönergesi kısa ekranlarda kaydırılabilir.',
      'Yatay Asker Alımı: Birlikler daha kısa resimli satırlar, maliyet ve süreleriyle gösterilir; harita yan panelin dışında açık kalır. Haritadaki kara ordusu plakalarında ülke rengi arka planda gösterilir; ikmal göstergesi açıklaması Ordular sekmesindedir.',
      'Kuşatma ve Komşu İşgali: Kuşatma ilerlemesi %35 yavaşlar. Başarılı bir savaş kuşatmasından sonra aynı savunmacının doğrudan komşu, kendi çekirdeği olan savunmasız ve kalesiz eyaletleri işgal edilir; başkent, ordulu eyaletler ve başka muharebe veya kuşatma altındaki yerler etkilenmez. İşgal zincirleme yayılmaz ve barış şartı değişmez.',
      'Okunabilir İşlem Bildirimleri: Kısa süreli mesajlara dokunarak tam metni okuyabilir, son 10 işlem bildirimine oturum boyunca tekrar bakabilirsiniz. Panel yatay telefon ekranlarına uyum sağlar; dünya haberleri ayrı listede açılır.',
      'Daha Açık Diplomatik Olaylar: Yeni sınır gerilimi ve hakaret uyarıları, son olayın ilişkiye gerçek etkisini ve güncel ilişkiyi gösterir; ülkenin diplomasisini, savaş ilanı incelemesini veya görmezden gelmeyi seçebilirsiniz. Eski kayıtlarda olayın sayısal etkisi bulunmayabilir.',
      'Savaş Sonrası Sağ Kalanlar: Harita ve taktik savaşlarında hesaplanan sağ kalanlar, sonuç uygulanırken bir kez daha azaltılmaz veya asker alt sınırıyla yapay olarak artırılmaz. Kaybeden taraftan sağ kalanlar uygun bir dost eyalete çekilebilir.',
      'İnsan Gücüyle Toparlanma: Ricat alayları, savunmayı kazanan yerel birlikler ve kuşatma sonrasında yerleşen uygun saldırı birlikleri ulusal insan gücünden takviye alır. Savaş öncesi 1.000 veya daha büyük bir birliğin küçük kalıntısı 1.000’e toparlanabilir; daha küçük bir başlangıç birliği kendi eski büyüklüğünü aşmaz. Aynı insan gücü birden fazla ordu tarafından harcanamaz.',
      'Toparlanmanın Sınırları: Manuel bölünmüş birliklerin takviye hedefleri büyüklükleriyle sınırlıdır; takviye, aktif muharebe veya kuşatma sırasında yerel garnizona uygulanmaz. Müttefik toprağındaki ve art arda farklı savaşlara giren hareketli birliklerin tüm geçişlerinde toparlanma henüz garanti değildir.',
      'Ricat Yolu: Geri çekilen birliğin yeniden yakalanması otomatik imha değildir; yeni muharebe kayıp verir. Hedef eyalet düşerse komşu güvenli eyalet aranır; güvenli yer bulunamazsa birlik kaybedilebilir.',
      'Paralı Asker Dengesi: Paralı şirketlerin ücreti, aynı birlik bileşiminin temel normal asker alım maliyetinin en az %25 üzerinde hesaplanır. Normal asker maliyeti reform ve teknolojiyle ayrıca değişebilir; paralı asker alımı insan gücü gerektirmez.',
      'Yavaş İlişki Görevleri: Yeni ilişki geliştirme ve düşürme elçilikleri 30 gün sürer; düşürme günde 1, geliştirme günde 1 veya diplomatik avantaja bağlı olarak 2 puandır. Önceden başlatılmış görevler kendi ayarlarıyla devam eder. Olağan YZ sınır gerilimi ve yakınlaşması da 1 puanlık adımlarla değişir; hakaret ayrı ve ani bir eylemdir.',
      'Diplomatik Olay Bildirimleri: Oyuncuya yönelik YZ sınır gerilimi ve nadir hakaretler üst bildirim alanında gösterilir; benzer olaylar gruplanır. Hakaret bildiriminden savaş ilanı penceresi açılabilir veya bildirim göz ardı edilebilir; göz ardı etme aynı tür olayı oturum içinde 60 oyun günü bastırır. Bu bildirimler tüm ilişki düşüşlerini kapsamaz.',
      'Güçlü Komşuya Temkinli Yaklaşım: Barış zamanında çok daha zayıf bir devlet, güçlü komşusuyla olumsuz ilişkilerini bazen birer puan iyileştirmeye çalışabilir. Bu davranış savaşları bitirmez ve kalıcı barış garantisi vermez.',
      'Yeni Senaryo Başlangıçları: Devletler başlangıç ittifakı ve vasallığı olmadan başlar. Negatif başlangıç ilişkileri 50 puan iyileştirilir ve bu işlem tek başına sıfırın üzerine çıkarmaz; oyun başlangıcındaki rastgele değişim son skoru etkileyebilir. Mevcut kayıtlar ve oyun sırasında kurulan anlaşmalar korunur.',
      'Savaş & YZ Düzeltmeleri: Aynı gün müttefik olarak zaten katılınan bir savaşın yeniden açılması engellendi; savaş YZ sevkinde asker çoğalmasına yol açabilen hesap düzeltildi. Diplomasi değerlendirmesindeki gereksiz tekrarların bir kısmı azaltıldı.',
      '1934 Almanya Bayrağı: 1934 bayrağı siyah-beyaz-kırmızı olarak çizilir; kara ordusu ve muharebe göstergeleri bayrak kodunu eksiksiz kullanır. Fiziksel cihazda görsel doğrulama bekliyor.',
    ],
  },
  {
    version: '1.7.0',
    title: 'Hibrit Barış & Tam İlhak, Geri Çekilme & Alay Toparlanması, Ülkesiz İsyanlar, Gerçekçi Giderler, Fırsatçı YZ & Uzun Araştırma',
    dateLabel: 'Aralık 2026',
    highlights: [
      'Hibrit Barış & Tam İlhak Sistemi: 100 puanlık barış bütçosü ile tek masada 4–5 eyaletlik adil paylaşımlar; büyük devlet indirimleri, Çekirdek/Hak iddiası indirimi, %100 işgalde 32 eyalete kadar olan devletleri tek tıkla ilhak etme ve devasa imparatorluklara karşı taban tavanları.',
      'Geri Çekilme & İnsan Gücüyle Alay Toparlanması: Yenilen orduların görünür biçimde geri çekilmesi ve insan gücüyle takviye edilmesi eklendi. Savaş sonrası kayıp ve yakalanma kuralları 1.7.1’de değiştirildi; güncel ayrıntılar üstteki sürüm notlarındadır.',
      'Ülkesiz Yeni İsyan Sistemi (güncel sıklık ve koşullar 1.7.1 notlarında): İsyanlar eski bir devleti diriltmez, barış ya da ateşkes beklemez — eyalet hukuken sahibinde kalır, gri "İsyancılar" bayrağıyla yönetilir ve yalnızca bastırma kuşatmasıyla geri alınır; YZ devletler isyanları otomatik bastırmaya ordu gönderir.',
      'Gerçekçi Giderler: Her bina seviyesi için günlük bakım gideri ve 12 ücretsiz eyaletin üzerindeki her eyalet için yönetim gideri; mahkeme ve başkent sarayı bu giderleri düşürür, eyalet ve ulus ekonomi ekranlarında ayrı satırlar halinde görünür.',
      'Fırsatçı Yapay Zekâ: YZ devletler savaşta, isyanda, kuşatma altında, istikrarsız ya da savaş yorgunu komşularını çok daha düşük üstünlük eşikleriyle hedefler; haberlerde saldırının gerekçesi ("savaş yorgunluğu, 2 isyancı eyaleti…") açıklanır.',
      'Uzun Araştırma & Tek-Dal Ordu Teknolojisi Önlemi: Tüm teknolojiler %35 daha uzun araştırılır; tek bir dalı diğerlerinden uzaklaştıran koşu (ör. sadece ordu teknolojisi) kademeli olarak pahalılaşır, otomatik araştırma ve YZ dalları dengede tutar.',
      'Yatay Ekran (844×390 / 667×375) Desteği: Barış Konferansı iki bağımsız kayan bölme (46/54), sabit yükseklikte tiyatro haritası, iki sütunlu eyalet listesi ve 32px butonlar; HUD tek satıra iner, çekmece paneli haritanın yanına sabitlenir, başlık menüsü yan yana düzenleme geçer.',
      'Dünya Haritası Düzeltmeleri: Ege adaları, Türkiye sınırları ve 24 stratejik ada gerçek kıyı çizgisiyle eklendi, 44 deniz bölgesi adı yazıldı, senaryo sahiplikleri düzeltildi; Cebelitarık gibi ana kara parçasının içinde kalan küçük eyaletler artık her zaman üstte çizilir ve tıklanabilir.',
    ],
  },
  {
    version: '1.6.5',
    title: '1512 & 1876 Senaryoları, Donanma Sistemi, Dünya Atlası 60 FPS Motoru & Antlaşma Masası',
    dateLabel: 'Aralık 2026',
    highlights: [
      '1512 ve 1876 Tarihsel Senaryoları: "1512: Yavuz Selim & Cihan İhtişamı" ile "1876: Osmanlı’nın Hasta Adamı Yılları" dönemleri, özgün hükümdar portreleri, dönem bayrakları ve teknoloji ağaçlarıyla eklendi.',
      'Donanma, Tersane & Deniz Ablukası Sistemi: Çağlara özel hızlı, menzilli ve ağır savaş gemileri, açık deniz muharebeleri ve kıyı/boğaz abluka mekanikleri devreye alındı.',
      'Dünya Atlası Harita Önbelleği, Batimetrik Deniz & Web Worker Motoru: Uzaktan sıfır kasmalı 60 FPS harita kaydırma, kıyı derinliğini takip eden batimetrik okyanus dokusu ve arka plan çekirdeğinde çalışan delta simülasyon motoru kuruldu.',
      'Diplomatik Antlaşma Masası & Barış Tiyatro Haritası: Kabul puanı ve jeopolitik gerekçeleri gösteren etkileşimli teklif penceresi, Tam İttifak teklifleri, haritalı barış masası ve akıllı ikmal/miras uyarıları eklendi.',
      'Görsel Paket Sıkıştırması & Bulut Bağlantı Uyumluluğu: Gemi, amblem, yatırım ve hükümdar görselleri optimize edilerek önbellek boyutu ~14 MB küçültüldü; çok oyunculu sunucu bağlantı güvenliği genişletildi.',
    ],
  },
  {
    version: '1.6.4',
    title: 'Çevrimiçi Çok Oyunculu (1v1), Zorluk Seviyeleri, Ordu Savaş Kalitesi & Savaş Zamanı YZ Dengesi',
    dateLabel: 'Aralık 2026',
    highlights: [
      'Çevrimiçi Çok Oyunculu (1v1) & Oda Sistemi: Oda koduyla eşleşme, senaryo ve ülke seçimi, canlı senkronizasyon ve çevrimiçi kampanya kaydı kaydetme/yükleme desteği eklendi.',
      '4 Kademeli Kampanya Zorluğu: Kolay, Normal, Zor ve Efsanevi zorluk profilleri eklendi; başlangıç hazinesi, erken oyun geliri, insan gücü ve araştırma hızları zorluğa göre dengelendi.',
      'Ordu Savaş Kalitesi & Teknoloji Üstünlüğü: Teknoloji seviyesi, disiplin, askeri akademi, reform ve taktik bonusları savaş gücüne doğrudan etki eder; elit ve gelişmiş ordular kalabalık ama düşük teknolojili kuvvetlere karşı gerçekçi üstünlük kurar.',
      'Küçük Birlik Hareketleri & Toplama: 200 kişilik küçük müfrezeler dahil tüm aktif birliklerin yürüyüş, komşu birleştirme ve "Tümünü Topla" komutlarıyla kayıpsız toplanabilmesi sağlandı.',
      'Adil Savaş Zamanı YZ Asker Alımı: Yapay zeka devletlerinin savaşta bile oyuncuyla aynı altın maliyetinden sıraya asker alması sağlandı; yapay zeka hazine tabanı ve ekonomi dengesi sıkılaştırıldı.',
    ],
  },
  {
    version: '1.6.3',
    title: 'Diplomatik Bayrak Bildirimleri, Savaş Tehdidi İhbarı & Çevrimdışı Önbellek Koruması',
    dateLabel: 'Aralık 2026',
    highlights: [
      'Üst Sol Bayrak Bildirim Şeridi: Size karşı savaş sebebi arayan devletler ile ittifak, ticaret, savunma paktı ve geçiş teklifleri ekranı bölmeden sol üstte bayrak simgeleri halinde yan yana birikir.',
      'Savaş Tehdidi & Basılı Tutma İpucu: Savaş sebebi arayan ülke bayrağının üstüne basılı tutunca "Savaşa Hazırlan" uyarısı görünür; tıklayınca komutan brifing kartı açılır.',
      'Kabul Et Kazanç Önizlemesi: Gelen diplomatik tekliflerde "Kabul Et" butonunun üstüne gelince veya basılı tutunca anlaşmadan elde edilecek kazançlar (ilişki, altın, pakt süresi vb.) anında listelenir.',
      'Çevrimdışı Önbellek Koruması: İnternet yokken "Önbelleği Temizle & Güncelle" butonunun çevrimdışı PWA erişimini bozması engellendi; gerçek sunucu bağlantısı doğrulanmadan önbellek silinmez.',
      'Arayüz Metin Temizliği: Oyun içi tüm menülerde ve sürüm notlarında temiz, tutarlı Floda terminolojisi sağlandı.',
    ],
  },
  {
    version: '1.6.2',
    title: 'Topografik Kış/Kar Örtüsü, 60 FPS Harita Motoru, 28 Danışman Portresi & Görsel İkonlu Ülke HUD’ları',
    dateLabel: 'Kasım 2026',
    highlights: [
      'Topografik Dağ & Kış Kar Örtüsü: Toroslar, Kuzey Anadolu, Doğu Anadolu, Kafkaslar, Alpler ve 25 gerçek dağ silsilesi üzerinde 3B sırt gölgeli ve FBM dokulu gerçekçi kış/kar örtüsü.',
      '60 FPS Harita & Kış Performansı: Kışın kar yağışı sırasında etiket katmanını önbelleğe alan yeni çift tuval (labelsCanvas) mimarisi ve O(1) görünüm maskeli kar parçacıkları.',
      'Sınır İçi Ülke İsimleri: Uzaktan harita görünümünde her ülkenin ana eksen açısına (PCA) uyum sağlayan ve ülke sınırlarının dışına taşmayan kartografik ülke isimleri.',
      'Görsel İkonlu Ülke & Konsey HUD Şeridi: Kendi bayrağınıza ve diğer ülkelere bakarken yalnızca özel yağlıboya ikonlar ve altında miktarları gösteren (dokununca açıklamasını açan) sade HUD.',
      '28 Yağlıboya Konsey Danışman Portresi & Bildirim Temizliği: Kültür ve döneme uygun 28 farklı yağlıboya danışman portresi eklendi; diğer ülkelerdeki iç isyan bildirim kalabalığı gizlendi.',
    ],
  },
  {
    version: '1.6.1',
    title: 'Tam Ekran Teknoloji Ağacı, 16 Medeniyet Mirası, Yağlıboya İkonlar & Menü Hızı Optimizasyonu',
    dateLabel: 'Kasım 2026',
    highlights: [
      'Tam Ekran Teknoloji Ağacı & Akıllı Rota Kuyruğu: 12 Çağ (96 teknoloji) arasında kıvrımlı ön koşul hatları, gelecek teknolojilere tek tıkla otomatik adım adım rota kurma, sadeleştirilmiş tek satır üst şerit, sabit Çağ I–XII başlıkları ve kompakt yüzer inceleme kartı eklendi.',
      'Teknoloji Kartları & Medeniyet Avantajları Yenilemesi: Gereksiz "Aktif Araştırma" ve "Araştırılıyor (%)" kalabalığı kaldırılarak kart üzerinde açılan kare yağlıboya önizlemeleri ve 5 kademeli Medeniyet Avantajları düzeni oluşturuldu.',
      '16 Medeniyet Mirası & Panoramik Galeri: Medeniyet Mirası sistemi 4 dalda toplam 16 mirasa (48 kademe) çıkarıldı, miras puanı maliyetleri artırılıp dengelendi; her dal için 4 parçalı panoramik yağlıboya galeri ve Bölgesel Refah, İmparatorluk Darphanesi, Kurumsal Vergi Reformu, Sefer İkmali, Muhafız Geleneği, İstihkâm Doktrini, Elçilik Ağı ile Çifte İttifak Sözleşmesi bonusları eklendi.',
      'Yağlıboya İkon Seti & Yatırım Görselleri: Üst HUD, alt menü çubuğu, harita katmanları, diplomasi aksiyonları ve kalıcı devlet yatırımları özgün yağlıboya ikon ve sahnelerle yenilendi.',
      'JPEG Görsel Sıkıştırma & Yükleme Hızı: Yeni eklenen tüm HUD, menü, diplomasi, yatırım ve miras yağlıboya JPEG görselleri kalite kaybı olmadan küçültülerek toplam görsel paketi 26 MB’tan 5,7 MB’a (%78 tasarruf) indirildi.',
    ],
  },
  {
    version: '1.5.0',
    title: 'Gerçekçi Diplomasi Kuralları, 5 Yıllık Paktlar, Bayrak Kısayolu & Görsel Performans',
    dateLabel: 'Kasım 2026',
    highlights: [
      'Dinamik İttifak & Ticaret Kontenjanları: Devlet ölçeği, Diplomasi Teşkilatı/Tüccar Meclisi mirasları ve teknolojilere göre ölçeklenen gerçekçi müttefik/ticaret sınırları; senaryo başlangıcındaki aşırı pakt yığılmaları dengelendi.',
      'Coğrafi Mesafe, Deniz Erişimi & İdeoloji Uyumu: Kıta aşırı uzak devletlerin veya keskin zıt ideolojilerin ortak savaş düşmanı olmadan mantıksız askeri pakt kurması engellendi; şeffaf jeopolitik kabul hesabı eklendi.',
      '5 Yıllık Süreli İttifaklar & Zorunlu Ateşkes Kuralı: İttifaklar 5 yıllık (1.825 gün) süreyle imzalanır, yüksek güvende otomatik yenilenir veya uzatılabilir; tek taraflı bozulan ittifak (180 gün) ve saldırmazlık paktları (90 gün) sonrası zorunlu ateşkes uygulanır.',
      'Bayrak-Tıklama Ülke Kartı Kısayolu: Seçili eyalet alt çubuğundaki, eyalet çekmecesindeki ve üst HUD üzerindeki herhangi bir ülke bayrağına dokunulduğunda o devletin tam diplomasi ve istihbarat kartı anında açılır.',
      'Görsel Paket Sıkıştırması & Otomatik Kalite Denetimi (CI): Portre, bina ve birim görselleri kalite kaybı olmadan %80 küçültülerek (~16,7 MB tasarruf) mobil açılış hızı artırıldı.',
    ],
  },
  {
    version: '1.4.0',
    title: 'Medeniyet Mirası, Barış Bütçe Sınırı, Ekonomi/Teknoloji Yatırımları & Akıllı YZ',
    dateLabel: 'Kasım 2026',
    highlights: [
      'Medeniyet Mirası (Legacy) Sistemi & Miras Binaları: Ulusal Anıt, Milli Müze ve Hükümdarlık Sarayı ile aylık Miras üretimi ve 4 dalda 8 Medeniyet Mirası (Verimli Altyapı ile büyük güçlerde %24 daha hızlı inşaat).',
      'Barış Skoru & Kademeli İlhak: Tek savaşta orta/büyük devletlerin (örn. Yunanistan) 100/100 tam ilhak açığı kapatıldı; alınabilecek toprak devlet boyutu, güç dengesi ve Fetih Hukuku mirasına göre ölçekleniyor.',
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
      '1.341 Eyaletlik Dünya Haritası: Küresel sınırlar, adalar, boğazlar ve stratejik geçitler yüksek hassasiyetle genişletildi.',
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
    targetVersion: '1.8.0',
    title: 'Denge ve Arayüz İncelemeleri',
    statusLabel: 'Sıradaki Güncelleme',
    items: [
      'Oyuncu Ayarları: Oyuncuların kendi tercihlerine göre değiştirmek isteyeceği arayüz, harita, bildirim, ses ve oynanış seçenekleri mevcut ayarlar incelenerek değerlendirilecek; kapsam ve çevrim içi uyumluluk ayrıca belirlenecek.',
      'Ekonomi & İnşaat Dengesi: Geç oyunda bina ve teknoloji çarpanlarının birlikte aşırı büyümesi incelenecek; olası değişiklikler ayrıca değerlendirilecek.',
      'Teknoloji Açıklamaları: Araştırma hızı, ordu nesli maliyeti ve bina etkilerindeki önizlemelerin gerçek hesaplarla tutarlılığı gözden geçirilecek.',
      'Harita & Ordu Okunabilirliği: Çok sayıda farklı eyalet garnizonu bulunan cephelerde etiket yoğunluğunu azaltma seçenekleri değerlendirilecek.',
      'Seyrek İsyan Dengesi: Yeni olasılık ve yayılma sınırları, kayıtlardaki sonuçlara göre değerlendirilecek; casuslukla isyan kışkırtma şimdilik kapalı.',
    ],
  },
  {
    targetVersion: '1.9.0+',
    title: 'Daha Sonra Değerlendirilecek Fikirler',
    statusLabel: 'Planlanan',
    items: [
      'Başkent Taşıma, Eyalet Net Geliri ve Taksitli Kredi: Önceden listelenen fikirler; kapsamı ve önceliği henüz kesinleşmedi.',
      'Kurmay ve Uzman Generaller: Komutan bonusları ve savaş doktrinleri için önceki fikirler; uygulama tarihi kesin değil.',
      'Ülkelere Özel Tarihsel Görev Ağaçları: Osmanlı, Türkiye Cumhuriyeti ve büyük güçler için döneme özgü stratejik hedefler.',
      'Deniz Ticaret Filoları & Boğaz Abluka Doktrinleri: Açık deniz ticaret hatlarının korunması ve korsanlık/konvoy mekanikleri.',
    ],
  },
];
