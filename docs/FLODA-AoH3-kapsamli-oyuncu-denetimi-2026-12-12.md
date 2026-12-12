# FLODA–AoH3 kapsamlı oyuncu denetimi

**Tarih:** 12 Aralık 2026  
**İncelenen FLODA sürümü:** 1.9.0  
**Son kod commit’i:** `aaa9849`
**Hedef platform:** Android ve iPhone  
**Hazırlayan:** Manus AI

FLODA’nın temel oyun döngüsü çalışıyor ve sistem sayısı bakımından artık küçük bir prototip değil. Oyuncunun eksik hissettiği şey çoğunlukla yeni bir mekanik değil, mevcut mekaniklerin aynı karar ekranında birbirine bağlanmaması. AoH3’ün sade ve yoğun bilgi veren ekranlarıyla kıyaslandığında FLODA daha karakterli, daha açıklayıcı ve daha derin bir temel sunuyor; ancak mobilde karar vermek için gereken bilgiyi daha fazla panele dağıtıyor.

## Puan ve ana karar

| Alan | FLODA puanı | Oyuncu kararı |
|---|---:|---|
| Temel oyun döngüsü | 8/10 | Ekonomi → teknoloji → üretim → ordu → savaş bağlantısı çalışıyor. |
| Ekonomi ve yatırım okunabilirliği | 6,5/10 | Motor güçlü, geri dönüş ve fırsat maliyeti aynı kartta yeterince görünür değil. |
| Diplomasi | 7,5/10 | Değerlendirme motoru AoH3’ten daha şeffaf; menü akışı hâlâ yoğun. |
| Savaş ve ikmal | 7,5/10 | İkmal, rota, boğaz ve cephe davranışı güçlü; sonuçların görsel açıklaması geride. |
| AI | 7/10 | Savaşta anlamlı davranışlar var; uzun oyun davranışını daha fazla ölçmek gerekiyor. |
| Mobil UI | 6,5/10 | Görsel dil güçlü, bilgi hiyerarşisi ve HUD yoğunluğu yoruyor. |
| Senaryo altyapısı | 8/10 | Yeni dönem eklemek için ortak hat hazır; tarihsel veri üretimi hâlâ el emeği istiyor. |
| Ses ve olay atmosferi | 6/10 | Hazır müzik temeli var; uzun şiir kaydı için lisanslı olay oynatıcı eksik. |
| Performans | 7/10 | Motor testleri geçiyor; gerçek cihaz FPS’i henüz ölçülmedi. |
| **Genel** | **7,2/10** | FLODA oynanabilir ve derinleşmiş; sıradaki iş yeni sistem eklemekten çok açıklık ve tempo. |

Bu puan, oyunun tasarım hedeflerine göre verilmiştir. AoH3’ün masaüstü arayüzünü birebir kopyalamak FLODA’yı daha iyi yapmaz. FLODA’nın avantajı, daha doğrudan neden-sonuç açıklaması ve dönem atmosferidir.

## Oyuncu deneyimindeki ana eksik: sistemler bağlı, fakat karar anı dağınık

Kod denetimi ekonomi, bakım, ikmal, üretim, insan gücü, araştırma, teknoloji avantajı, diplomasi, ticaret, focus, miras ve savaşın birbirine bağlı olduğunu doğruluyor. Oyuncu ise bir eylemin maliyetini bir panelde, sonucunu başka bir panelde, uzun vadeli etkisini üçüncü panelde görüyor.

Örneğin asker toplama artık altın, insan gücü, teknoloji, hafif/ağır ekipman, eğitim süresi ve antlaşma ordu sınırını kontrol ediyor. Buna rağmen oyuncunun ilk bakışta gördüğü şey hâlâ çoğu durumda “asker alabilirim” oluyor. Karar kartının şu biçime yaklaşması gerekiyor:

`+20.000 asker → -20.000 insan gücü → -X hafif ekipman → -Y altın → Z gün eğitim → ikmal kullanımında +N → hazırlık etkisi`

Aynı bilgi mimarisi ekonomi, araştırma, bina ve diplomasi ekranlarında da kullanılmalı: **mevcut durum → neden → bu eylemin bedeli → beklenen sonuç → önerilen sonraki adım**.

## Nüfus, insan gücü ve ordu: FLODA’nın en önemli okunabilirlik açığı

FLODA’da nüfus, insan gücü ve ordu ayrı sistemler olarak doğru bağlanmış durumda. Nüfus yatırımı şehir çıktısını ve insan gücü kapasitesini etkiliyor. İnsan gücü asker toplama ile tüketiliyor. Askerî üretim ekipman ve hazırlık oranını etkiliyor. Bu zincir motor açısından iyi.

Sorun, zincirin oyuncuya tek satırda gösterilmemesi. Nüfus ekranı, insan gücü modalı ve ordu çekmecesi arasında dolaşmak gerekiyor. AoH3’ün resmi açıklaması da manpower’ı hem yeni asker alımı hem de mevcut orduların takviyesi için kullanılan, zamanla yenilenen bir kaynak olarak merkezde tutuyor.[1] FLODA aynı bağlantıyı teknik olarak kurmuş, fakat üst düzey özet kartı eksik.

Önerilen ortak kart:

| Gösterge | Gösterilecek bilgi |
|---|---|
| Nüfus | Toplam nüfus, nüfus tavanı ve aylık değişim |
| İnsan gücü | Mevcut, aylık artış, asker toplama kapasitesi |
| Ordu | Mevcut asker, bakım gideri, ikmal kullanımı |
| Bir sonraki karar | “Bu ay en fazla X asker toplayabilirsin” |
| Fırsat maliyeti | “Bu alım, insan gücü yatırımını yaklaşık Y gün geciktirir” |

Bu kart eklenmeden asker toplama sisteminin gerçekte olduğundan kolay hissedilmesi devam eder.

## Ekonomi yatırımları ve şehir bilgileri

Ekonomi yatırımları artık yalnızca sayı artıran düğmeler değil. Yatırım maliyeti, şehir GSYH’si, azalan verim, miras bedeli, nüfus tavanı ve tahmini geri dönüş gibi unsurlar var. AI de barışta zengin eyaletlere yatırım yapıyor ve oyuncuyla aynı inşaat kapasitesini kullanıyor.

Oyuncu açısından eksik kalan bilgi “yatırım yaptım, şimdi ne değişti?” sorusudur. Yatırım kartında şu üç değer kalıcı görünmelidir:

- Yatırım öncesi ve sonrası günlük gelir.
- Altın bedelinin tahmini geri dönüş süresi.
- Nüfus ve insan gücü tavanına etkisi.

Şehir kartı da yalnızca bina listesi olmamalı. Şehrin kaynak türü, GSYH, nüfus, bina yuvaları, enerji dengesi, askerî önemi, ikmal rolü ve önerilen yatırım tek kartta özetlenmeli. AoH3’ün resmi ürün sayfası 90’dan fazla bina ve 48 kaynakla daha geniş bir ekonomik çeşitlilik iddiası taşıyor.[1] FLODA’nın farkı, kaynak–enerji–ikmal–şehir zincirini daha yerel ve görsel anlatabilmesi. Bunun için bina kartlarında “gelir”, “bakım”, “enerji”, “ikmal” ve “savaş etkisi” ayrı küçük rozetler olarak değil, öncelik sırasına göre tek net etki satırında gösterilmeli.

## Nüfuz, konsey ve asker toplama temposu

Önceki denetimde doğru tespit edilen sorun sürüyor: asker toplamak ve nüfuz kazanmak oyuncuya olduğundan kolay hissediyor. Motor maliyetleri gerçek, fakat başlangıç kaynakları ve karar öncesi sonuç ekranı bu bedeli yeterince ağırlaştırmıyor.

Nüfuzun savaş zaferi, paşa/komutan ve fief akışlarından geldiği görülüyor. Ancak oyuncu nüfuzun aylık artışını, bir sonraki eşiği, son harcamayı ve hangi siyasi kararın ertelendiğini aynı anda göremiyor. Konsey ekranı portreler, dünya sırası, danışman koltukları, doktrin ve diplomatik özetle zengin; fakat bir oyuncu için “şu anki açığımı hangi danışman kapatıyor?” sorusu öne çıkarılmalı.

Önerilen konsey üst kartı:

`Ana açık: net hazine negatif · Önerilen danışman: Maliye · Etki: +X günlük gelir · Bedel: Y altın / Z nüfuz · Sonuç: tahmini geri dönüş N gün`

Bu değişiklik yeni mekanik eklemeden konseyin stratejik değerini artırır.

## Diplomasi: motor güçlü, arayüz daha sade olabilir

`evaluateDiplomaticProposal` tek kaynaklı bir değerlendirme sistemi kullanıyor. Tekliflerde ilişki, kota, mesafe, agresif genişleme, din, ideoloji, savaş, ittifak ağı, ordu oranı ve altın/diplomasi puanı kalem kalem hesaplanıyor. Sert engeller ayrıca gösteriliyor. Bu, oyuncunun “neden reddetti?” sorusuna cevap verme açısından güçlü bir tasarım.

Oyuncunun zorlanabileceği nokta teklif türlerinin yoğunluğu. Ticaret, saldırmazlık, savunma paktı, tam ittifak, askerî geçiş, altın karşılığı geçiş, ültimatom ve vasallık aynı menüde eşit ağırlıkta durduğunda seçenek bolluğu karar kalitesini düşürüyor.

Diplomasi ekranında önerilen sıra:

1. **İlişki özeti:** dost / kararsız / tehdit.
2. **En mantıklı üç eylem:** ilişkiyi yükselt, ticaret kur, geçiş iste gibi.
3. **Teklif sonucu:** kabul olasılığı, maliyet, süre ve karşı tarafın temel gerekçesi.
4. **Ayrıntılar:** din, ideoloji, mesafe, AE ve ittifak ağı faktörleri.

Oyuncu “ne yapmak istiyorum?” ile “bu teklif neden kabul edilir?” sorularını aynı kartta görmelidir. AI tarafındaki teklif değerlendirmesi de aynı şeffaf mantığa yakınlaştırılmalıdır. AI’nin pakt spamını azaltan kota ve kapasite kuralları doğru yönde.

## AI davranışı ve gerçekçi mod

AI’nin negatif geliri gördüğünde otomatik olarak ordusunu silmediği doğrulandı. `aiEconomyBalance.ts` haftalık net kazancı hesaplıyor ve hazineyi sıfırın altına düşürmüyor. `aiLoanBehaviour.ts` yalnızca savaşta ve hazine haftalık gideri karşılamadığında kredi çekiyor. Borç varsa ve hazine iki haftalık giderin üzerine çıkarsa erken ödeme yapıyor. Bu yaklaşım, ordunun bir anda silinmesinden daha gerçekçi.

AI’nin savaşta yaptığı doğrulanmış davranışlar şunlar:

- Oyuncu ile savaştaki düşmanlara ve müttefiklere öncelik verme.
- Savaşta insan gücü ve altın sınırına göre asker kuyruğu açma.
- Paralı asker kiralama.
- Kuşatılmış kendi şehirlerine ve müttefik şehirlerine yardım gönderme.
- Başkent ve boğaz kıyılarını daha yüksek tehdit olarak değerlendirme.
- Küçük arka bölge yığınlarını birleştirme.
- İkmal darboğazlarını hedefleme.
- Kara rotası, tarafsız koridor, deniz geçişi ve boğaz kurallarını kullanma.
- Yeni ele geçirilen cephe şehirlerinden saldırıyı sürdürme.

Gerçekçi/agresif/chaos ve realistic/legendary zorluklarda AI araştırma puanı, yatırım, bina, enerji, ikmal ve hazine rezervi davranışları güçleniyor. Bu, “gerçekçi mod”un yalnızca savaş bonusu olmadığını gösteriyor. Yine de kaliteli bir gerçekçi mod için üç ek ölçüm gerekir: AI’nin yüz gün sonunda ekonomi/ordu/teknoloji dağılımı, savaş açma nedenlerinin oyuncuya görünmesi ve uzun savaşlarda borç/ikmal/insan gücü çöküşü.

Kesin sorun, AI’nin kötü olması değil. Sorun, oyuncunun AI’nin neden geri çekildiğini, neden yatırım yaptığını veya neden savaşı uzattığını her zaman görememesi. AI haber akışında “X ikmal darboğazını hedefliyor”, “X savaş kredisi çekti”, “X hazine rezervi nedeniyle seferberliği yavaşlattı” gibi açıklamalar olmalıdır.

## Savaş sistemi, AI savaşı ve AoH3 farkı

AoH3 resmi sayfası ön ve ikinci hat birliklerinin günlük menzil temelli çarpıştığını, kayıp, geri çekilme ve moral kaybı oluştuğunu; ayrıca 63’ten fazla birlik türü bulunduğunu açıklar.[1] FLODA ise daha küçük ama daha bağlı bir savaş modeli kuruyor. Birlik türleri, hazırlık, ekipman, komutan/paşa, ikmal, arazi, teknoloji, ideoloji ve ikmal hatları birlikte çalışıyor.

FLODA’nın güçlü tarafı, savaşın yalnızca “iki sayı çarpıştı” düzeyinde kalmaması. İkmal hatları, stratejik boğazlar, deniz geçişi, garnizon, cephe ve kuşatma davranışı savaşı haritaya bağlıyor. AoH3’ün güçlü tarafı ise birlik kompozisyonunu daha görünür bir taktik karar hâline getirmesi.

FLODA’da yapılması gereken yeni birlik türleri eklemek değil, mevcut savaş sonucunu açıklamak:

- “Bu muharebeyi neden kazandım?”
- “İkmal eksiği kaç asker kaybettirdi?”
- “Paşa bonusu toplam gücün ne kadarını değiştirdi?”
- “Ağır teçhizat eksikliği hangi hatta yansıdı?”
- “Rakip neden geri çekildi?”

Muharebe sonucu ekranı bu soruları önce üç satırda, ayrıntıyı açılır panelde cevaplamalıdır.

## Paşa sistemi ile AoH3 general sistemi

AoH3 resmi özelliklerinde konsey, danışman ve generaller ayrı bir temel sistem olarak listelenir.[1] FLODA’da paşa/komutan sistemi askerî güç, miras, nüfuz, doktrin ve devlet yönetimiyle daha sıkı bağlanıyor. Bu FLODA’nın kimlik avantajıdır.

Bozukluk veya zayıflık şu üç noktadadır:

- Paşanın hangi cephede neden etkili olduğu her zaman görünür değil.
- Paşa bonusu ile teçhizat, ikmal ve ideoloji bonusu aynı toplam güce karışıyor.
- Paşanın yaralanması, ölümü, terfisi veya görev değişiminin oyuncuya uzun vadeli anlamı yeterince anlatılmıyor.

Her paşa kartında “cephe rolü”, “güç bonusu”, “ikmal etkisi”, “uygun arazi”, “siyasi bedel” ve “risk” gösterilmelidir. Paşa atamak yalnızca daha yüksek bir sayı vermemeli; oyuncuya bir komuta tercihi yaptığını hissettirmelidir.

## Barış sistemi, ilhak ve erken oyun kartopu etkisi

FLODA’nın barış sistemi AoH3’e göre daha ayrıntılı ve daha fazla talep türünü tek konferansta göstermeye çalışıyor. İlave olarak hızlı barış, hızlı ilhak, vasallık, tazminat, ordu sınırı, AE ve koalisyon riski gibi sonuçlar var. Bu derinlik iyi, fakat mobilde seçenek sepeti ve toplam barış puanı aynı anda fazla bilgi taşıyor.

Barış ekranının ilk görünümü yalnızca şunları göstermeli:

`Savaş sonucu · Kullanılabilir puan · Seçilen talepler · Savaş sonrası ateşkes · AE/koalisyon riski`

Eyalet bazlı ayrıntılar ikinci katmana alınmalı. Oyuncu “bu savaştan sonra ne kazanıyorum ve ne kadar süre yeni savaşa giremiyorum?” sorusunu tek bakışta görmeli.

Erken oyun kartopu etkisi önceki sürümlere göre azaltılmış durumda. Başlangıç hazinesi yaklaşık birkaç aylık işletme sermayesine çekilmiş, yatırımda azalan verim uygulanmış, AI de ekonomi ve teknoloji yatırımına katılıyor. Bu doğru yönde.

Kartopu tamamen çözülmüş sayılmaz. Erken dönemde komşuya karşı kazanılan savaş, şehir ve insan gücü artışıyla yatırım kapasitesini aynı anda büyütüyor. Çözüm fetih ödülünü kesmek değil, savaş sonrası yönetim maliyetini ve entegrasyon süresini daha görünür kılmak. Yeni ele geçirilen şehir için “hemen gelir”, “geçici huzursuzluk”, “asimilasyon süresi”, “ikmal yükü” ve “bina kilidi” aynı sonuç kartında gösterilmeli.

AoH3 için resmi olmayan topluluk değerlendirmelerinde sığ diplomasi ve geç oyun snowball eleştirileri de görülüyor. Bu, FLODA’nın aynı sorunu azaltmak için yatırım azalan verimi, savaş yorgunluğunu, ikmal yükünü ve ekonomik ölçeklemeyi birlikte kullanmasının doğru bir yön olduğunu gösterir; fakat bu fark oyuncuya anlatılmalıdır.[2]

## Harita görünümü ve ideoloji/din değişimi

Harita, FLODA’nın en güçlü sunum alanlarından biri. Canvas tabanlı ülke sınırları, şehir alt çubuğu, boğazlar, ordu hareketleri, ikmal ve farklı harita modları oyunu soyut bir tablo olmaktan çıkarıyor. Yağlı boya arka planlar olay, ekonomi, bina ve yönetim panellerinde dönem duygusunu güçlendiriyor.

Yağlı boya görselleri uygun, ancak her kartın arkasına konulmamalı. Görsel işlevi olmayan arka plan bilgi okunabilirliğini düşürür. Büyük görseller olay, bina türü, dönem ve ana modal kapaklarında tutulmalı. Kaynak, diplomasi faktörleri ve yoğun tablo kartlarında sade yüzey kullanılmalı.

İdeoloji ve din verileri senaryoya göre atanıyor. Din değişimi devlet dinini ve seçili eyaletin dinini etkiliyor; misyonerlik/tebliğ süreci huzursuzluk ve dönüşüm akışına bağlanıyor. İdeoloji vergi, araştırma, insan gücü, bakım veya askerî bonuslar üzerinden motoru etkiliyor. Diplomasi değerlendirmesinde din ve ideoloji faktörleri görünür.

Eksik kalan sonuç, haritada ideoloji değişiminin doğrudan okunmaması. Din değişiminde eyalet renkleri veya din harita modu anlamlı bir görsel sonuç vermeli. İdeoloji değişiminde ise ülke rengi aniden değişmek yerine başkent mührü, yönetim amblemi, devlet adı biçimi veya yönetim bandı gibi daha ölçülü bir değişim olmalı. AoH3’te hükümet/ideoloji seçimleri daha çok bonus ve devlet yapısı üzerinden okunurken, FLODA bunu diplomasi ve tarihî kimlikle birleştirebilir.

Cumhurbaşkanı/hükümdar isimleri ve portreleri için mevcut tarihsel doğrulama testleri bulunuyor. Buna rağmen her senaryo için üç ayrı denetim sürdürülmeli: isim–dönem uygunluğu, ideoloji–rejim uygunluğu ve din–bölge uygunluğu. Rastgele isim/portre fallback’i tarihî senaryolarda kullanılmamalı.

## Bildirimler ve oyuncunun unuttuğu eylemler

Bildirim sistemi artık boş değil. Araştırma boşluğu, kalıcı yatırım, hazine gelişimi, inşaat tamamlanması, savaş gerekçesi, ikmal tehlikesi, kuşatma ve diplomasi olayları için toast, bayrak ve parşömen katmanları var. İnşaat tamamlanmasının sessiz parşömen bildirimi olarak tasarlanması ses yorgunluğunu azaltıyor.

Oyuncunun yine unutabileceği işler şunlar:

- Araştırma bittiğinde yeni teknolojiyi seçmek.
- Üretim payını savaş sonrası sivil üretime döndürmek.
- Boş danışman koltuğunu doldurmak.
- Dolan insan gücü veya miras puanını harcamak.
- Ateşkes bitince diplomatik hedefi yeniden değerlendirmek.
- İkmal hattı düzelmesine rağmen orduyu yeniden konumlandırmak.
- Uzun inşaat kuyusunun hangi şehirde ilerlediğini kontrol etmek.

Bildirimler yalnızca “oldu” dememeli, düğme içermeli. Örneğin “Araştırma tamamlandı — yeni teknoloji seç” veya “Sivil üretim açığı — üretim payını düzelt” gibi tek eylemli bildirimler daha yararlı olur. Bildirim sayısı üst HUD’a yeni kalıcı ikonlar eklenerek değil, mevcut parşömen/outliner katmanında öncelik sıralamasıyla artırılmalı.

## Menü kalabalığı, üst HUD ve emoji/ikon kullanımı

FLODA’nın semantik ikon dili iyi bir temele sahip. İkonlar kaynak, inşaat, ordu, ikmal ve diplomasi kavramlarını metinden önce tanınabilir hâle getiriyor. Ancak her satırda ikon, rozet, renk ve emoji kullanımı başladığında ikonlar hiyerarşi kurmak yerine gürültü üretir.

Üst HUD’a yeni ikon eklemek ancak şu üç koşuldan biri varsa mantıklı:

- Oyuncunun sık kontrol ettiği kritik bir kaynak.
- Oyuncunun kaçırdığı ve gecikince ciddi bedel doğuran bir eylem.
- Haritada doğrudan karşılığı olan aktif tehdit.

Yeni ikonlar için üst sınır belirlenmeli. İkincil kaynaklar parşömen veya drawer içinde kalmalı. Emoji yerine mevcut özgün semantik SVG ikon dili kullanılmalı. Renk tek başına anlam taşımamalı; kırmızı uyarı yanında kısa yazı ve eylem düğmesi bulunmalı.

## Sesli Davetiye kararı

Kullanıcının gönderdiği YouTube kaydı 6 dakika 10 saniye uzunluğunda ve “Davetiye Şiiri - Hüseyin Nihal Atsız (Kağan Çapar)” başlığıyla Kağan Çapar’ın seslendirmesini içeriyor. Sayfa açıklamasında müzik platformu bağlantıları var, fakat oyunda kullanım izni veren bir lisans yok.[3]

Şiirin tarihî bağlamı oyuna uygundur. Atsız’ın kendi sitesinde şiirin 1940’ta Mussolini’ye hitaben yazıldığı, `Yolların Sonu` kitabında yer aldığı ve İtalya tehdidi bağlamında kaleme alındığı belirtilir.[4] Akademik çalışma da şiirin 1940’ta yazıldığını ve 1946’da basıldığını, İtalya’nın Arnavutluk işgali sonrası olası Türkiye harekâtı bağlamını doğrular.[5]

En güvenli ve iyi oyuncu deneyimi şu tasarımdır:

1. Mussolini tehdidi olayını açınca şiir metni ve yağlı boya olay görseli varsayılan olarak sessiz gösterilir.
2. Oyuncu ayrıca **Sesli oku** düğmesine basar. Ses olay kendiliğinden başlamaz.
3. Olay başına bir kez oynatma durumu tutulur. Modal kapanıp açıldığında ses otomatik yeniden başlamaz.
4. Kontroller `oynat/duraklat`, `durdur`, `15 saniye geri`, `15 saniye ileri`, `atla` ve `ses kapalı` seçeneklerini içerir.
5. Şiir sesi arka plan müziğinin yerine geçmez. Müzik olay sırasında otomatik olarak kısılır, şiir bitince yumuşak biçimde eski seviyesine döner.
6. Altı dakikadan uzun kayıt için ilerleme çubuğu, kalan süre ve metinde okunan bölüm vurgusu gösterilir.
7. Varsayılan animasyon, gerçek bir kişinin ağzını taklit eden yapay video yerine yağlı boya görsel üzerinde yavaş kamera hareketi, dalga formu ve metin ilerlemesi olur.
8. “Arka planda çal” seçeneği yalnızca oyuncu açıkça seçerse kullanılmalıdır. Mobilde uygulama arka plana alındığında davranış işletim sistemi ses politikalarına bağlıdır.

YouTube sesini doğrudan indirmek veya projeye koymak önerilmez. Kağan Çapar’dan ve varsa kayıt/müzik hak sahiplerinden yazılı izin alınmalı ya da aynı metin için FLODA’ya özel, hakları açık bir yeniden kayıt yaptırılmalıdır. Şiir metninin kamuya açık bir web sayfasında bulunması, belirli bir seslendirme kaydının kullanım lisansını vermez. Mevcut yağlı boya olay görseli kullanılabilir; ses dosyası için aynı lisans disiplini uygulanmalıdır.

## `(i)` butonu ve sürüm notları

`versionAndChangelog.ts` içinde uygulama sürümü `1.9.0` olarak tanımlı. Güncel sürüm başlığı, 1.9.0 özellikleri ve 1.9.1 yol haritası mevcut. Önceki UI testleri de sürüm penceresinin yeni metadatasıyla hizalanmış durumda. Bu nedenle `(i)` butonu içerik açısından güncel kabul edilebilir.

Düzeltilmesi gereken nokta, eski `TEST_STATUS.md` metninde hâlâ “değişiklikler origin/main’e gönderilmedi” cümlesinin bulunmasıdır. Bu rapor yazılırken gerçek Git durumu `HEAD == origin/main == 669fa0c` şeklindedir. Eski durum dosyası yeni raporla birlikte güncellenmelidir.

## Teknik doğrulama ve bilinen sorunlar

Son doğrulama özeti:

| Kontrol | Sonuç |
|---|---|
| Tam test paketi | 802/802 başarılı |
| Savaş/ikmal/diplomasi hedef grubu | 73/73 başarılı |
| `npm run lint` | Başarılı |
| `npm run build` | Başarılı |
| `git diff --check` | Başarılı |
| Mimari kontrol | 0 circular dependency, 0 layer violation, 0 type-safety violation |

Bilinen sorunlar testleri bozmasa da temizlenmelidir:

- Bazı bileşenlerde boş `src` değeri React uyarısı üretiyor.
- `792_IST` anahtarıyla ilişkili tekrarlanan React key uyarısı bulunuyor. Bu, İstanbul’un başkent/eyalet kimliğinin bazı listelerde iki kez render edilmesiyle ilişkili olabilir.
- Bazı React state güncellemeleri `act()` dışında yapılıyor. Testler geçse bile bu uyarılar UI test sözleşmesinin tam temiz olmadığını gösteriyor.
- Production build büyük chunk uyarıları veriyor. Uyarı başarısızlık değil, mobil ilk yükleme ve bellek riski.
- Headless ölçümde 1440×900 sakin haritada yaklaşık 42–46 FPS, altı aktif muharebede yaklaşık 42 FPS ve 390×844 profilde yaklaşık 57 FPS görüldü. Bunlar gerçek Android/iPhone ölçümü değildir. Düşük ve orta seviye gerçek cihaz profilleri ayrıca ölçülmelidir.

## Büyük dosyalar ve ayrıştırma önceliği

Proje 517 kaynak dosyasında mimari kontrolü geçiyor. Satır sayısı yüksek dosyalar bakım ve mobil bundle riski oluşturuyor.

| Dosya | Satır | Öncelik | Önerilen ayrıştırma |
|---|---:|---:|---|
| `src/engine/warAndDiplomacy.test.ts` | 6145 | P2 | Savaş, barış, diplomasi ve regresyon testlerini alanlara bölmek |
| `src/engine/__tests__/uiE2EFlows.test.tsx` | 3656 | P2 | Akışları panel bazlı test dosyalarına ayırmak |
| `src/map/nationFlagRenderer.ts` | 2826 | P1 | Atlas, cache, bayrak yerleşimi ve çizim katmanlarını bölmek |
| `src/components/modals/AoH3CouncilModal.tsx` | 1912 | P1 | Konsey özeti, danışmanlar, doktrin ve diplomasi kartlarını ayırmak |
| `src/engine/polygonSubdivider.ts` | 1679 | P1 | Geometri bölme, seed dağıtımı ve doğrulama modülleri |
| `src/engine/ai/aiWartimeOperations.ts` | 1625 | P1 | Seferberlik, kuşatma yardımı, rota/ikmal ve saldırı hedefleme |
| `src/map/mapPolygonRenderer.ts` | 1569 | P1 | Ülke sınırı, gölge, iç sınır ve map-mode katmanları |
| `src/engine/playerAiCommander.ts` | 1533 | P1 | Hareket, karar, komut doğrulama ve raporlama |
| `src/engine/ai/aiPeaceAndDiplomacy.ts` | 1476 | P1 | Savaş kararı, paktlar, ilişki ve barış değerlendirmesi |
| `src/components/modals/UnifiedWarAndPeaceModal.tsx` | 1471 | P1 | Savaş özeti, talepler, bütçe ve sonuç önizlemesi |
| `src/engine/ai/aiDomesticAndEconomy.ts` | 1466 | P1 | Araştırma, inşaat, yatırım, garnizon ve danışmanlar |
| `src/engine/pathfindingEngine.ts` | 1454 | P1 | Kara A*, deniz geçişi, tarafsız koridor ve cache |

İlk dört kritik dosya `nationFlagRenderer.ts`, `AoH3CouncilModal.tsx`, `polygonSubdivider.ts` ve `aiWartimeOperations.ts` olarak kalmalıdır. Test dosyalarını bölmekten önce runtime dosyalarının ayrıştırılması daha fazla bakım getirisi sağlar.

## Yeni senaryo eklemek mantıklı mı?

Evet, yeni senaryo eklemek mantıklı; ancak her yeni tarih yalnızca yeni bir ülke listesi olarak eklenmemeli. FLODA’nın `worldBuilder.ts` ortak dünya üretimi, `scenarioRegistry.ts` kayıt hattı ve 1440/1512/1683/1876/1934 transformer’ları yeni dönemleri eklemek için hazır bir mimari sunuyor. Her senaryo kendi dönüşümünü, ruler seed’ini ve tarihsel din/ideoloji modunu alıyor.

Yeni senaryo eklemek için gereken minimum paket:

- Döneme uygun ülke sınırları ve başkentler.
- Hükümdar/başkan isimleri ve portreleri.
- İdeoloji, din, kültür ve başlangıç diplomasi ilişkileri.
- Ekonomi ve ordu başlangıç profilleri.
- Döneme uygun teknoloji ve birlik adları.
- En az bir savaş/ekonomi/diplomasi regresyon testi.
- Yeni senaryonun harita yoğunluğu için performans testi.

İlk öneri, birbirinden çok uzak iki yeni dönem yerine mevcut akışa yakın bir **1914 veya 1918** senaryosu olur. Bu dönem, 1934 motoruna yakın olduğu için veri ve test maliyeti daha düşük; aynı zamanda seferberlik, ittifak, ikmal ve savaş sanayisini öne çıkarabilir. Senaryo sayısı ürün değerini artırır, fakat UI’de altı ana senaryo zaten yoğun olduğundan seçim ekranında dönem filtresi veya kart gruplaması gerekir.

## Daha önce karşılaştırılmamış ana sistemlerin AoH3 ile özeti

| Sistem | FLODA | AoH3 | FLODA’nın önceliği |
|---|---|---|---|
| Teknoloji | Etkileri bina, ordu, enerji, nüfus ve ikmale bağlı | Resmi sayfa teknolojiyle bina ve birlik açılımını vurgular | “Şu an hangi sorunu çözer?” filtresi |
| Kaynaklar | Kaynak, yatırım, üretim, enerji ve boğaz ticareti bağlı | 48 kaynak ve üretici bonusları resmi özellik olarak listelenir [1] | Kaynak etkisini şehir kartında görünür yapmak |
| Binalar | Şehir slotu, enerji, inşaat kuyusu, miras ve teknoloji bağlı | 90’dan fazla bina resmi özellik olarak listelenir [1] | Net aylık etki ve geri dönüşü tek kartta göstermek |
| İnsan gücü | Nüfus ve asker üretimiyle bağlı | Yenilenir, asker ve takviye için kullanılır [1] | Oyuncuya asker kapasitesi özetini vermek |
| Generaller/paşalar | Paşa, nüfuz, miras, doktrin ve savaş etkisiyle bağlı | General ve danışman konseyi ayrı temel sistem [1] | Paşa rolünü ve riskini görünür yapmak |
| Diplomasi | Kota, mesafe, din, ideoloji, AE, ittifak ağı ve ordu hesabı | Daha tanıdık pakt/vassal akışı; toplulukta sığlık eleştirileri var [2] | Teklifleri üç önerilen eyleme indirmek |
| Savaş | İkmal, rota, boğaz, ekipman, hazırlık, cephe ve kuşatma | Ön/arka hat, menzil, moral ve günlük muharebe [1] | Muharebe neden-sonuç özetini güçlendirmek |
| Barış | Talep karoları, hızlı barış, vasallık, tazminat, AE ve entegrasyon | Warscore/talep mantığı daha tanıdık | Varsayılan barış görünümünü sadeleştirmek |
| Harita | Canvas, modlar, ikmal, boğaz ve olay görselleri | Harita merkezli grand strategy | HUD katmanlarını sınırlamak |
| Senaryolar | Kod tabanlı ortak builder ve registry | Seviye editörü ve Workshop [1] | Veri paketlerini daha bağımsız yapmak |
| Atmosfer | Yağlı boya olay/bina görselleri ve hazır müzik | Daha genel ürün sunumu | Lisanslı olay sesleri ve ölçülü animasyon |

## Kesin sorunlar

1. Asker toplama, gerçek maliyetleri olmasına rağmen karar öncesi kartta hâlâ fazla kolay görünüyor.
2. Nüfus → insan gücü → ordu zinciri tek bakışta görünmüyor.
3. Konsey ve diplomasi ekranlarında bilgi var, fakat oyuncunun o anki ihtiyacına göre önceliklendirme zayıf.
4. Barış konferansı derin, ancak ilk görünüm mobil için kalabalık.
5. AI’nin gerçekçi davranışları var, fakat nedenleri oyuncuya yeterince raporlanmıyor.
6. Büyük chunk uyarıları ve gerçek cihaz FPS ölçüm eksikliği mobil yayın öncesi teknik risktir.
7. Boş `src`, tekrarlanan `792_IST` key ve `act()` uyarıları temiz kod kalitesini düşürüyor.
8. YouTube’daki Davetiye seslendirmesi lisans doğrulanmadan oyuna eklenemez.

## Öneri ve önceliklendirilmiş yol haritası

### P0: oyuncunun kararını netleştiren işler

- Nüfus–insan gücü–ordu ortak özet kartı.
- Asker toplama önizlemesinde tüm maliyet, eğitim ve ikmal etkisi.
- Diplomasi tekliflerinde önerilen üç eylem ve tek satırlık sonuç.
- Barış ekranında sade varsayılan görünüm.
- Davetiye olayı için lisanslı ses olmadan yalnızca sessiz metin ve görsel akışı.

### P1: derinliği oyuncuya hissettiren işler

- Konseyde “devletimin ana açığı” önerisi.
- Şehir yatırımında önce/sonra gelir ve geri dönüş.
- AI haberlerinde karar gerekçeleri.
- Muharebe sonunda ikmal, paşa, teçhizat ve arazi katkı özeti.
- Bildirimleri eylem düğmeli hâle getirmek.

### P2: teknik kalite ve içerik

- Gerçek Android/iPhone cihazlarında 30/45/60 FPS profilleri.
- Büyük runtime dosyalarını alan bazlı ayırmak.
- Build chunk’larını drawer, modal, map ve worker bazında daha geç yüklemek.
- `792_IST`, boş `src` ve `act()` uyarılarını temizlemek.
- 1914/1918 gibi yeni senaryolardan birini tarihsel veri ve test paketiyle eklemek.

## Şimdilik dokunulmaması gerekenler

- Hazır müziklerin tamamını yeniden üretmek yerine lisansı açık mevcut katalog korunmalı.
- Oyuncu rehberini yeni bir metin duvarına dönüştürmemek gerekir. Rehber, küçük karar kartları ve gerçek eylemlerle ilerlemeli.
- Haritaya yeni kalıcı HUD ikonları eklemek yerine mevcut outliner ve bildirim katmanı sadeleştirilmeli.
- AoH3’ün tüm özelliklerini birebir kopyalamak yerine FLODA’nın ikmal, boğaz, enerji, miras ve dönem atmosferi korunmalı.
- Lisans belgesi olmadan YouTube sesini veya başka bir sanatçının kaydını projeye kopyalamak.

## Son karar

FLODA’da yeni mekanik ekleme ihtiyacı var, fakat şu an en yüksek getiriyi yeni bir kaynak veya birlik türü değil, mevcut kararların neden-sonuç bilgisini tek kartta toplamak sağlar. Yeni senaryo altyapısı hazırdır ve en az bir yeni tarih eklemek mantıklıdır. Gerçekçi AI modu temel olarak iyi bir yöne ilerlemiştir; performansı uzun simülasyonlarla ölçülmeli ve karar gerekçeleri oyuncuya gösterilmelidir.

Davetiye için en mantıklı çözüm, olay tetiklendiğinde varsayılan olarak sessiz açılan ve oyuncunun **Sesli oku** düğmesiyle başlattığı, duraklatma/durdurma/ileri-geri/atlama kontrollerine sahip geçici anlatım katmanıdır. YouTube’daki Kağan Çapar kaydı için yazılı kullanım izni alınmadan dosya oyuna eklenmemelidir.

## 12 Aralık 2026 son uygulama durumu

Son uygulama paketi `aaa9849` commit’iyle GitHub `main` dalına gönderildi. Paket, önceki savaş ve barış konferansı düzeltmelerini de içerir.

### Tamamlanan düzeltmeler

- Rutin kara, deniz ve abluka çatışma sesleri kaldırıldı. Oyuncu ve AI savaş ilanları tek, düşük ve seyrek ortak bildirim cue’suna bağlandı.
- Savaş ilanı bildirimi müttefikleri gösteriyor. Oyuncu savunma tarafındaysa oyun duruyor ve görsel bildiri açılıyor.
- Barış konferansında iki tarafın mevcut asker ve kayıpları görünür. Anlaşma agresif genişlemeyi koalisyon eşiğine taşıyorsa açık uyarı gösteriliyor.
- iPhone çentiği ve Dynamic Island için safe-area değişkenleri sabit HUD bildirimlerine, modal yüksekliklerine ve savaş bildirimi kapatma düğmesine uygulandı. `index.html` içinde `viewport-fit=cover` korunuyor.
- Dünya olayları ve doğrudan toast bildirimleri ortak sabit merkezde gösteriliyor. Aynı olayın üst-sol bayrak şeridinde ikinci kez görünmesi kapatıldı. Parchment Hub ayrıntılı bildirim kutusu olarak kaldı.
- Medeniyet Mirası ve Teknoloji Avantajı kademeleri kredi sistemine bağlandı. Finansal Kurumlar, Devlet Bankası ve Tahvil Piyasası kademeleri kredi limitini artırıyor ve faizi düşürüyor. Kredi kartı bu ilerlemeyi ve kilit durumunu gösteriyor. AI aynı kredi motorunu kullanıyor.

### Doğrulama kaydı

`npm run lint`, mimari bağımlılık kontrolü ve `npm run build` başarılıdır. `aaa9849` sonrasında tam test paketi 801/802 geçti. Tek hata geç oyun 5× dünya savaşı performans eşiğidir: ölçülen ortalama 199,2 ms, hedef 120 ms altıdır. Test dosyası `src/engine/aiAndStress.test.ts` içindedir ve ses, kredi veya safe-area akışını doğrudan test etmez.

### Açık teknik işler

- Geç oyun 5× dünya savaşı performans testindeki 120 ms eşiğini karşılamak veya eşik gerekçesini yeniden değerlendirmek.
- Eski `COMBAT_CLASH` ve `WAR_HORN` beklentilerini ses testlerinden temizlemek veya yeni sessiz davranışa göre güncellemek.
- Kredi kademeleri için ayrı motor ve UI regresyon testleri eklemek.
- Gerçek iPhone ve Android cihazlarında portre/yatay safe-area ve FPS ölçümü yapmak.
- `792_IST` tekrar eden React key uyarısını, boş görsel `src` uyarısını ve testlerdeki `act()` uyarılarını temizlemek.

## Referanslar

[1]: https://store.steampowered.com/app/2772750/Age_of_History_3/ "Age of History 3 resmi Steam ürün sayfası"
[2]: https://store.steampowered.com/app/2772750/Age_of_History_3/ "Age of History 3 Steam kullanıcı değerlendirmeleri ve ürün özellikleri"
[3]: https://www.youtube.com/watch?v=V0PN06RmYjQ "Davetiye Şiiri - Hüseyin Nihal Atsız (Kağan Çapar)"
[4]: https://huseyinnihalatsiz.com/siir/davetiye/ "Davetiye — Hüseyin Nihal Atsız şiiri ve tarihsel bağlamı"
[5]: https://dergipark.org.tr/en/download/article-file/2109101 "İkinci Dünya Savaşında Türk-İtalyan İlişkilerinin Türk Şiirine Yansıması"
[6]: https://store.steampowered.com/news/app/2772750/view/532125848715658037 "Age of History 3 senaryo editörü ve ulus şablonları güncellemesi"
[7]: https://store.steampowered.com/news/app/2772750/view/4533527459037003435 "Age of History 3 Steam Workshop ve generaller/danışmanlar duyurusu"
