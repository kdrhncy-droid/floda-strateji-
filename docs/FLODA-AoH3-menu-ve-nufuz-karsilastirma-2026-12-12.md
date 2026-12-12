# FLODA ve Age of History 3 menü karşılaştırması

**Tarih:** 12 Aralık 2026  
**İncelenen sürüm:** FLODA 1.9.0  
**Kapsam:** Nüfus/insan gücü akışı, asker toplama, nüfuz kazanımı, konsey, güç sıralaması, teknoloji, bina-inşaat ve ilgili görsel bilgi mimarisi.

## Sonuç: FLODA’da asker toplamak gerçekten fazla kolay hissediliyor

FLODA’nın asker toplama sistemi kod düzeyinde altın, insan gücü, teknoloji, ekipman, eğitim süresi ve antlaşma ordu sınırını kontrol ediyor. Oyuncu ekranında ise bu maliyetler tek bir karar anında yeterince ağır görünmüyor. Özellikle başlangıçta hazine, insan gücü ve ekipman stokları yüksek gösterildiği için “asker al” düğmesi güçlü bir stratejik karar yerine hızlı bir üretim düğmesi gibi algılanıyor.

Nüfuz tarafında da aynı sorun var. `clanInfluence` savaş sonucundan kazanılabiliyor. Paşa/feodal sisteminde ise nüfuz artışı 6 taban puanına, komutan sayısına ve fief sayısına bağlanıyor. Bu artışın hangi zaman aralığında ve hangi davranışla oluştuğu oyuncuya açık bir ilerleme çubuğu veya harcama planı olarak sunulmuyor. Nüfuz bu yüzden nadir siyasi sermaye değil, zaman geçtikçe dolan ikincil bir kaynak gibi hissediliyor.

Age of History 3’te askerî kapasite, insan gücü ve nüfus aynı stratejik çerçevede daha görünür bir kaynak baskısı oluşturuyor. Resmî açıklama insan gücünü asker toplama ve mevcut orduları takviye etme kapasitesi olarak tanımlıyor. Ayrıca insan gücünün zamanla yenilendiğini ve savaş planlamasında dikkate alınması gerektiğini açıkça belirtiyor.[1]

## Görsel kanıtlar

### FLODA konsey ekranı

![FLODA konsey ekranı](../artifacts/shots/floda-council-desktop.png)

FLODA’nın konsey ekranı zengin ve işlevsel. Ruler portresi, dünya sırası, dört temel gösterge, danışman koltukları, muharebe doktrini ve diplomatik özet aynı panelde bulunuyor. Sorun içerik eksikliği değil, içerik yoğunluğu. Oyuncu aynı anda “devletimin mevcut sorunu nedir?”, “hangi danışmanı almalıyım?” ve “hangi yatırım en fazla farkı yaratır?” sorularına cevap arıyor.

Danışman koltukları görsel olarak dört ayrı satıra ayrılmış olsa da boş koltukların ortak metni tekrar ediyor: maliyet ve süre bilgisi var, fakat danışmanın devletin o anki açığını kapatıp kapatmadığı gösterilmiyor. Örneğin net hazine negatifse ekonomi danışmanı, araştırma gerideyse inovasyon danışmanı neden öneriliyor sorusu açık kalıyor.

### Age of History 3 konsey ekranı

![Age of History 3 konsey ve danışman seçimi](../artifacts/comparison/aoh3/aoh3-council-advisors.jpg)

Age of History 3 örneğinde konsey ekranı daha az metinle daha belirgin bir görev ayrımı kuruyor. Sol panelde mevcut danışmanlar ve etkileri, sağ panelde aynı koltuk için seçilebilir adaylar bulunuyor. Her adayın maliyeti, yaşı ve doğrudan etkisi aynı kartta gösteriliyor. Bu yapı karşılaştırmayı kolaylaştırıyor.

FLODA’nın farkı, devlet yönetimini daha kapsamlı ve daha karakterli göstermesi. Zayıf yanı, öneri katmanının eksik olması. FLODA danışman ekranı şu üç bilgiyi aynı kartta vermeli:

- **Devlet açığı:** “Net hazine düşük”, “araştırma kapasitesi düşük” veya “ordu ikmali riskli”.
- **Danışman etkisi:** Bu adayın hangi değeri ne kadar değiştireceği.
- **Karar bedeli:** Altın, miras ve koltuk süresi.

Böylece oyuncu portreye bakıp tahmin yürütmek yerine adayları gerçek bir ihtiyaç sırasına göre seçer.

## Nüfus, insan gücü ve asker toplama akışı

### FLODA’nın mevcut akışı

![FLODA nüfus ve ekonomi ekranı](../artifacts/shots/floda-population-desktop.png)

FLODA üst çubuğunda nüfus ve insan gücü ayrı kaynaklar olarak gösteriliyor. Nüfus göstergesine basıldığında oyuncu Ekonomi drawer’ına gidiyor. İnsan gücü göstergesine basıldığında ise insan gücü yatırımı modalı açılıyor. Bu ayrım sistem açısından doğru, fakat oyuncu açısından iki kaynak arasındaki ilişki doğrudan anlatılmıyor.

İnsan gücü modalı teknik olarak güçlüdür. Havuz, aylık artış, seferberlik kullanımı, toplu yatırım paketleri, şehir araması ve şehir bazlı yatırım düğmeleri aynı ekranda bulunuyor. Buna rağmen ana soru ilk bakışta cevaplanmıyor: “Bu insan gücüyle kaç asker basabilirim ve bunu yaparsam şehir gelişimim ne kadar yavaşlar?”

Asker toplama fonksiyonu şu kontrolleri yapıyor:

- Altın yeterli mi?
- İnsan gücü yeterli mi?
- Birim teknolojisi açık mı?
- İşgal altındaki şehir uygun mu?
- Antlaşma ordu sınırı aşılıyor mu?
- Gerekli hafif/ağır ekipman var mı?
- Eğitim süresi kaç gün?

Bu kontrollerin çoğu asker toplama kartında tek bir “uygun/uygunsuz” sonucu olarak sıkışıyor. Oyuncu maliyetleri görse bile asker basmanın sonraki etkisini aynı kartta görmüyor. Önerilen görünüm:

`+20B asker → -20B insan gücü → -X hafif ekipman → -Y altın → Z gün eğitim → ikmal kullanımında +N`

Bu satır asker üretimini anlık düğme olmaktan çıkarıp bütçe, ekipman ve ikmal kararı hâline getirir.

### Age of History 3 nüfus ekranı

![Age of History 3 nüfus ekranı](../artifacts/comparison/aoh3/aoh3-population.jpg)

Age of History 3 nüfus ekranı toplam nüfusu ülke ve bölge listeleriyle birlikte gösteriyor. Görsel daha sade olsa da nüfusun ülke gücündeki yeri tek bir tablo üzerinden anlaşılır. FLODA’da nüfus, vergi geliri ve insan gücü farklı ekranlara dağıldığı için oyuncu önce ekonomi drawer’ına, sonra insan gücü modalına, sonra ordu drawer’ına geçmek zorunda kalıyor.

FLODA’nın burada zayıf yönü veri eksikliği değil, akış eksikliği. Nüfus ekranına şu ortak özet eklenmeli:

- Toplam nüfus.
- Askerlik çağındaki nüfus veya insan gücü kapasitesi.
- Aylık insan gücü artışı.
- Mevcut asker toplama kapasitesi.
- Birlik toplandığında kalan havuz.
- Nüfus yatırımının vergi ve insan gücü etkisi.

## Nüfuz kazanımı ve harcama baskısı

FLODA’daki nüfuz iki nedenle kolay hissediliyor.

İlk neden, savaş zaferinin araştırma puanının yanında nüfuz da vermesi. Bu, savaş kazanan oyuncuyu ödüllendiriyor ancak nüfuzun kaynağını yalnızca zafer ve zaman akışına yaklaştırıyor.

İkinci neden, paşa/feodal motorunda nüfuz artışının otomatik olması. Taban artışına komutan ve fief katkısı ekleniyor. Oyuncu bu artışın hangi ekranda biriktiğini, bir sonraki siyasi hamleye ne zaman yeteceğini ve nüfuzun neden azaldığını tek bakışta göremiyor.

Önerilen denge değişiklikleri:

1. **Nüfuz için görünür aylık akış:** `Mevcut 130 · +8/ay · sonraki eşik 160`.
2. **Kaynak ayrımı:** Zafer nüfuzu, paşa nüfuzu ve diplomatik nüfuz aynı toplam içinde sessizce birleşmemeli.
3. **Daha fazla düzenli harcama:** Kuşatma baskını, danışman, reform, paşa ataması, savaş hazırlığı ve diplomatik baskı nüfuzun farklı kullanım alanları olmalı.
4. **Yumuşak tavan:** 999’a kadar biriken kaynak yerine yüksek nüfuzda saray maliyeti veya verimsizlik uygulanmalı.
5. **Karar öncesi sonuç:** “Bu hamleden sonra nüfuz 130 → 110; bir sonraki danışman için 40 eksik” gösterilmeli.

Bu değişiklikler asker toplamayı doğrudan zorlaştırmaz. Fakat savaş, danışmanlık ve askerî ayrıcalıklar aynı siyasi sermayeyi tükettiği için oyuncu her düğmeye basmadan önce öncelik belirlemek zorunda kalır.

## Güç sıralaması karşılaştırması

### FLODA sıralaması

![FLODA 1934 küresel güç sıralaması](../artifacts/shots/floda-rankings-desktop.png)

FLODA’nın güç sıralaması görsel olarak Age of History 3’e göre daha açıklayıcıdır. Toplam, ekonomi, ordu, teknoloji, miras, inşaat, toprak ve prestij filtreleri bulunuyor. Her devlet satırında toplam skor, ekonomi değeri, neden güçlü açıklaması ve çeşitli alt metrikler gösteriliyor.

Bu zenginlik aynı zamanda zayıflık yaratıyor. Satır başına çok fazla küçük rozet var. Oyuncu “toplam güç” ile “savaşta kazanma ihtimali”ni aynı şey sanabilir. “Ordu +17.1” gibi neden açıklamaları güçlü bir başlangıçtır, fakat bu değerlerin toplam güce ağırlığı açıklanmıyor.

### Age of History 3 sıralaması

![Age of History 3 medeniyet sıralaması](../artifacts/comparison/aoh3/aoh3-ranking.jpg)

Age of History 3 örneğinde sıralama daha dar bir tabloyla veriliyor. Sıra, isim, prestij, ekonomi ve ordu kolonları doğrudan karşılaştırılıyor. Arayüz daha eski ve görsel olarak daha sade; buna karşılık satır taraması daha hızlı.

FLODA’nın zayıf yönleri:

- Toplam güç formülünün ağırlıkları görünür değil.
- Aynı devletin ekonomi, ordu ve prestij sıralaması arasında hızlı geçiş yok.
- “Bu devlete saldırırsam ne olur?” sorusuna tahmini savaş gücü veya ikmal bilgisi bağlanmıyor.
- Oyuncunun kendi sırası üstte görünse de hedef devletle doğrudan karşılaştırma kartı bulunmuyor.
- 76 devletin tamamını tek uzun akışta görmek mobilde yorucu.

Önerilen sıralama satırı:

`#14 Türkiye · Toplam 8.240 · Ordu #11 · Ekonomi #18 · Teknoloji #9 · +3 sıra için gereken: +12 ağır teçhizat/gün`

Bir devlete basıldığında ikinci bir karşılaştırma paneli açılmalı:

`Türkiye vs Almanya: Ordu / İkmal / Ekonomi / Teknoloji / İnsan gücü / Savaş yorgunluğu`

Bu, sıralamayı pasif istatistik listesinden hedef belirleme aracına dönüştürür.

## Teknoloji ağacı

### FLODA teknoloji ağacı

![FLODA teknoloji ağacı](../artifacts/shots/floda-research-desktop.png)

FLODA’nın teknoloji ağacı Age of History 3’e göre çok daha modern ve açıklayıcıdır. Çağ sütunları, dal kategorileri, kilit durumu, araştırma maliyeti, bina/birim etkileri ve sağdaki seçili teknoloji paneli birlikte çalışıyor. “Mekanize Tarım” gibi bir teknoloji nüfus artışı ve insan gücüyle ilişkilendiriliyor. Bu, oyuncuya sistem bağlantısını gösteren iyi bir örnektir.

Zayıf yön, ekranın aynı anda çok fazla teknoloji göstermesi. Kartlar küçük ve bazı etkiler rozetlere sıkışıyor. Yeni oyuncu için “şu an hangi teknoloji benim sorunumu çözer?” sorusu hâlâ açık kalıyor. Aktif araştırma kartı açık olsa da ekonomi, askerî ikmal veya inşaat ihtiyacıyla karşılaştırmalı öneri yok.

### Age of History 3 teknoloji ağacı

![Age of History 3 teknoloji ağacı](../artifacts/comparison/aoh3/aoh3-tech-tree.jpg)

Age of History 3 teknoloji ağacı daha seyrek düğümler ve daha geniş bağlantılar kullanıyor. Ön koşul ilişkileri daha rahat izleniyor. FLODA daha fazla bilgiyi bir ekrana sığdırıyor, fakat görsel yol haritasında düğüm ilişkileri sıkışıyor.

FLODA için öneri:

- Varsayılan görünümde yalnızca mevcut çağ, aktif dal ve önerilen üç sonraki teknoloji gösterilsin.
- “Devlet ihtiyacına göre öner” filtresi eklensin: ekonomi, ordu, deniz, nüfus, diplomasi.
- Her teknoloji kartında tek bir ana sonuç satırı olsun.
- “Bu teknoloji açılınca” bölümünde bina, birlik, üretim, ikmal veya nüfus etkileri tek listede toplansın.
- Ön koşul yolu seçili karta kadar parlak, diğer ağacın geri kalanı daha soluk gösterilsin.

## Bina ve inşaat menüsü

### FLODA’nın mevcut yönü

FLODA inşaat menüsünde teknoloji kilidi, bina yuvaları, enerji, inşaat kapasitesi, yatırım etkisi ve şehir seçimlerini birlikte ele alıyor. Bu teknik olarak güçlü bir temel. Ekonomi ekranındaki “Ekonomi Yatırımı” ve “Teknoloji Yatırımı” ayrımı da anlaşılır.

Zayıf nokta, oyuncunun bina seçerken sonuçları karşılaştırmak zorunda kalması. Bir bina kartı “kurulabilir” görünse bile yatırımın geri dönüş süresi, nüfus etkisi, askerî üretim etkisi ve sonraki teknolojiye katkısı aynı görsel hiyerarşide değil.

### Age of History 3 bina örneği

![Age of History 3 bütçe ve bölge bağlamı](../artifacts/comparison/aoh3/aoh3-budget-building-context.jpg)

Age of History 3’ün bina ve bütçe örnekleri görsel olarak daha eski görünür. Ancak bina, aylık üretim, bakım ve bölge bağlamı tek sol panelde okunur. Bina seçiminin ekonomi ekranına etkisi doğrudan izlenebilir.

FLODA’nın önerilen bina kartı şu sırayı kullanmalı:

`Bina adı → Şehir → maliyet/süre → mevcut kapasite → aylık net etki → hangi sistemleri değiştirir → önerilen/uygun değil`

Örnek:

`Askerî Akademi · Ankara · 360A · 3 ay · +%8 eğitim hızı · +%4 insan gücü verimi · mevcut hedefin: 1/3`

Kartta ayrıca “Bu bina asker toplama maliyetini düşürmez; yalnızca eğitim süresini kısaltır” gibi tek cümlelik sınır açıklaması bulunmalı. Bu tür cümleler yanlış beklentiyi azaltır.

## Beş menü için ortak zayıf yönler

| Alan | FLODA’nın güçlü yanı | FLODA’nın zayıf yanı | Öncelik |
|---|---|---|---|
| Nüfus / insan gücü | Şehir bazlı yatırım, toplu paketler, aylık artış | Nüfus → insan gücü → asker zinciri tek kartta görünmüyor | P0 |
| Asker toplama | Altın, insan gücü, teknoloji, ekipman ve süre motoru bağlı | İlk bakışta hızlı ve ucuz görünüyor; sonuç maliyeti dağınık | P0 |
| Nüfuz | Savaş, paşa ve fief sistemleriyle bağlı | Kazanım akışı ve kullanım baskısı görünür değil | P0 |
| Konsey | Portreler, roller, doktrin, diplomasi ve yatırımlar zengin | Çok kalabalık; danışman önerisi yok | P1 |
| Güç sıralaması | Çok sayıda filtre ve “neden güçlü” açıklaması var | Toplam skorun anlamı ve hedef karşılaştırması zayıf | P1 |
| Teknoloji | Görseller, çağlar, dallar ve etkiler güçlü | Kart yoğunluğu fazla; öneri yolu zayıf | P1 |
| İnşaat | Kilit, slot, enerji ve yatırım kontrolleri gerçek | Bina seçiminin net geri dönüşü aynı kartta değil | P1 |

## Uygulanabilir düzeltme sırası

1. **Asker toplama önizleme kartı:** asker sayısı, altın, insan gücü, hafif/ağır ekipman, eğitim günü ve ikmal etkisi tek yerde gösterilmeli.
2. **Nüfuz akış kartı:** mevcut, aylık kazanım, kaynaklar, son üç harcama ve bir sonraki eşik görünmeli.
3. **Nüfus–insan gücü–ordu zinciri:** nüfus modalına “Bu ay asker toplama kapasitesi” ve “şehir yatırımından gelen pay” satırları eklenmeli.
4. **Konseyde ihtiyaç önerisi:** devlet açığına göre tek bir “öncelikli danışman” kartı gösterilmeli.
5. **Sıralama karşılaştırması:** seçilen iki devletin ordu, ekonomi, teknoloji, insan gücü ve ikmal değerleri yan yana gösterilmeli.
6. **Teknoloji filtreleri:** “Şu an bana ne kazandırır?” ve “ordu / ekonomi / nüfus / diplomasi” filtreleri eklenmeli.
7. **Bina net etki satırı:** maliyet, süre, bakım, aylık kazanç ve hangi askerî/ekonomik metriği değiştirdiği tek kartta birleştirilmeli.

## Kaynaklar

[1]: https://store.steampowered.com/app/2772750/Age_of_History_3/ "Age of History 3 resmi Steam sayfası"
[2]: https://files.manuscdn.com/search-media/310519663244299853/hpS8Toq6uNpnDczkZFw4MG/pAGTZ7agCyFjVsAVRpZWVP.jpg "Age of History 3 council and advisors screenshot"
[3]: https://files.manuscdn.com/search-media/310519663244299853/hpS8Toq6uNpnDczkZFw4MG/t6eUHg6psjedPzjfCPgsbb.jpg "Age of History 3 technology tree screenshot"
[4]: https://www.reddit.com/r/AgeOfCivilizations/comments/1i7w4qk/apparently_we_will_have_historically_accurate_population_for_aoh3/ "Age of History 3 population screenshot source"
[5]: https://www.reddit.com/r/AgeOfCivilizations/comments/1g2p1nq/ranking_system_for_age_of_history_3/ "Age of History 3 ranking screenshot source"
[6]: https://files.manuscdn.com/search-media/310519663244299853/hpS8Toq6uNpnDczkZFw4MG/oEPfSN77rSyGik8UYzmbmP.jpg "Age of History 3 building and budget context screenshot"
