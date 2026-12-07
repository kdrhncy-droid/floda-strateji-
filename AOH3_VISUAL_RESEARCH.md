# AoH3 Görsel Araştırması ve FLODA İçin UI Önerileri

**Amaç:** AoH3'ün gerçek arayüz ekranlarından sistemlerin nasıl sunulduğunu incelemek ve FLODA için özgün, uygulanabilir görsel yön önermek. Referanslar tasarım ilhamıdır; ekran görüntüleri ve oyun varlıkları kopyalanmamalı.

## İncelenen görsel referanslar

### Ekonomi, kaynaklar ve binalar

- [Kaynaklar ve üretim — geliştirici forumu](http://www.ageofcivilizationsgame.com/topic/241782-resources-and-production/): kaynak/üretim bilgisinin ülke gelişimiyle nasıl bağlandığını gösteren ekranlar.
- [Bina yuvaları ve altyapı — GameRant](https://gamerant.com/age-of-history-3-how-increase-building-slots/): eyalet seçimi, altyapı seviyesi ve bina kapasitesinin okunması.
- [SteamDB patch-notes görsel arşivi](https://steamdb.info/patchnotes/16886461/): kaynak ve eyalet ekranı görselleri.

**Görsel olarak öne çıkanlar:** Harita ekranda kalırken sol panelde bina kategorileri sekmelere ayrılıyor. Bina satırında görsel, mevcut/azami seviye, Altın maliyeti, süre ve ekonomik etki aynı bakışta görülebiliyor. Altyapı geliştirme ayrı bir eyalet-listesi ekranında maliyet/limit ile sunuluyor.

### Ordu, birim geliştirme ve savaş

- [Ordu ve alay yükseltme — GameRant](https://gamerant.com/age-of-history-3-how-create-upgrade-army/): “Upgrade All Regiments” aksiyonu ve orduların tek listede incelenmesi.
- [AoH3 mobil mağaza ekranları — Google Play](https://play.google.com/store/apps/details?id=age.of.history3.lukasz.jakowski): ordu konuşlandırma ve savaş arayüzü.
- [Birliklerin iki hatlı savaşta kullanımı — Steam](https://store.steampowered.com/app/2772750/Age_of_History_3/): ön hattın dayanıklılığı ve ikinci hattın menzilli/destek işlevi.

**Görsel olarak öne çıkanlar:** Harita ile ordu paneli aynı anda görünür; toplu alay yükseltme ayrı ve kolay bulunur bir aksiyondur. Savaşta birlik hattı, birlik sayısı ve muharebe genişliği kompozisyon seçiminden kopuk değildir.

### Teknoloji, yönetim ve din

- [AoH3 teknoloji ağacı önizlemesi — geliştirici forumu](http://www.ageofcivilizationsgame.com/topic/237653-age-of-history-3-technology-tree-wip/): düğüm-bağlantı temelli ağaç görünümü.
- [AoH3 teknoloji ağacı görseli — forum görseli](https://i.imgur.com/CZ79bTQ.png): teknoloji düğümleri ve bina/birim açılışlarını gösteren örnek.
- [Din değiştirme ekranı — GameRant](https://gamerant.com/age-of-history-3-religions-how-switch/): yönetim panelinden din ve eyalet dönüşümüne geçiş.
- [Din ekranı — GameRant](https://gamerant.com/age-of-history-3-religions-how-switch/): mevcut din bonusu, değişiklik maliyeti ve tüm eyaletleri dönüştürme eylemi.

**Görsel olarak öne çıkanlar:** Teknoloji ağacı ayrı, geniş çalışma alanı gibi davranıyor; bağlantılar önkoşulları açıklıyor. Yönetim/din ekranında geçiş maliyeti, mevcut bonus ve eyalet bazlı dönüşüm tek akışta gösteriliyor.

## FLODA için görsel öneriler

### 1. Kaynak ve ekonomi: “harita + ölçülebilir üretim” paneli

FLODA'nın mevcut kaynak kataloğu daha küçük olduğu için ekranı AoH3 kadar yoğun yapmadan aynı bilgi hiyerarşisini kullan:

- Üstte ülke özeti: Hazine, net gelir, toplam üretim ve bütçe payları.
- Kaynak satırlarında: kaynak adı/ikon, sahip olunan eyalet sayısı, ulusal üretim, gelir katkısı ve geliştirme için en iyi eyalet.
- Kaynağa tıklanınca haritada eyaletleri renkle vurgula; sağ/alt panelde bina ve yatırım seçeneklerini göster.
- Bina kartında **maliyet + süre + seviye/slot + net etkiler + yaklaşık geri ödeme süresi** aynı kartta olsun.
- Toplu inşa/yatırım eylemleri için seçim fırçası ve seçilen eyalet adedi; her eyalete tek tek gitme zorunluluğunu azalt.
- Kaynak fiyatı/üretici bonusları yapılana kadar bunları varmış gibi göstermeyip, mevcut `gdpMultiplier` değerini ve hesabın etkisini açık etiketle.

### 2. İnşaat: hızlı tarama ve güvenli toplu eylem

- “Yönetim / Askerî / Ekonomi / Özel” gibi net kategori sekmeleri; arama ve teknoloji filtresi.
- Kompakt kart: küçük görsel, bina adı, mevcut seviye, yeni seviye maliyeti, süre ve 2–3 temel etki.
- Seçili eyalet/ülke için kapasite doluluk göstergesi; maliyet yetersizliği ve teknoloji kilidi butonun yanında açıklansın.
- Toplu inşa önizlemesinde toplam maliyet, kaç eyaletin uygun olduğu ve ilk/son sıradaki inşaat tamamlanma tahmini gösterilsin.
- Yeni kaynak/kapasite sistemleri geldikçe aynı kart şablonu kullanılsın; ayrı modal yığını oluşturulmasın.

### 3. Askerî yönetim ve muharebe: sayıları savaşa bağla

- Ordu panelinde birim türlerini rol gruplarında göster; birlik seçiminin etkisini saldırı, savunma, hız, kuşatma ve moraliyle kıyasla.
- Toplu yükseltme/reform aksiyonu belirgin olsun; önce tahmini Altın/insan gücü maliyetini ve uygun alay sayısını önizle.
- Muharebe ekranında hatları, genişliği, günlük kayıpları, moral ve takviyeyi aynı sahnede göster.
- FLODA'nın `FRONTLINE / FLANK / SUPPORT` modelini AoH3'ün ön/arka hat görseline zorla dönüştürmek yerine, ön/arka ana sahne + kanat rolü rozeti kullan; böylece mevcut taktik farklılık korunur.
- Haritadaki ordu seçimiyle panelde seçili ordunun rengi/işareti tutarlı olsun; geri çekilme ve kuşatma durumu sadece küçük renk değişimine bırakılmasın.

### 4. Teknoloji ve hükümet: düğümler, açılışlar, sonuçlar

- Teknoloji ağacında düğüm kartları; önkoşul çizgileri, maliyet, tamamlanma yüzdesi ve açılacak bina/birim tek görünümde.
- Yakınlaştırma seviyesinde kart ayrıntısını kademeli göster; küçük ekranda ağacı yatay kaydırılabilir, seçili teknoloji ayrıntısını altta sabit panel yap.
- Hükümet/reform/ideoloji seçimlerinde “şu an → seçim sonrası” karşılaştırması: bonuslar, cezalar, diplomatik/AI etkisi, ödenecek DP/Legacy/Altın ayrı ayrı.
- Uygulanmayan AoH3 mekaniğini (yasa, görev veya Altın Çağ gibi) görsel etikette mevcut sistemmiş gibi sunma; önce oyun kuralı ve veri modeli eklensin.

### 5. Diplomasi ve ulusal bildirimler

- Ülke kartında bayrak, ilişki, pakt türü/süresi, kabul olasılığı ve teklif maliyeti aynı bilgi bloğunda olsun.
- Teklif penceresinde her kaynak ayrı satırda (DP, Altın, Legacy), “kabul edilirse ne değişir?” özeti ve geri alınamaz sonuç uyarısı.
- Ülke bayraklı bildirim yığını (son görevde eklendi) AoH3'ün hızlı bayrak navigasyonu yaklaşımıyla uyumlu: rozet sayısı, aciliyet, bir dokunuşla ilgili ülke/diplomasiye geçiş.
- Parşömen geçmiş/arşiv olarak kalsın; canlı aksiyon, kabul/ret ve odak değişimi küçük bildirim panelinde yapılsın.

### 6. Görev, hastalık ve Altın Çağ gibi eksik sistemler

Bu sistemler eklenirse önce UI değil, oyun kuralı ve kayıt modeli tanımlansın:

- Görev ağacı: önkoşul çizgileri, tamamlanma göstergesi, ödül ve “başlat/tamamla” durumu.
- Hastalık: harita katmanı, etkilenen eyaletler, yayılım yönü, nüfus etkisi ve bitiş koşulu; tek bir acil durum toast'ına indirgenmesin.
- Altın Çağ: ilerleme göstergesi, hangi eylemlerin puan kattığı, kalan süre ve etkin bonuslar.
- Hepsi için bildirimler üst üste yığılmak yerine tür/ülkeye göre gruplanmalı; kritik olaylar sabit, arşivlenebilir haber kaydına yazılmalı.

## Görsel sistem önerilen ortak kuralları

1. Haritayı ana bağlam olarak bırak; yönetim paneli haritayı tamamen kapatmasın.
2. Her karar kartında **maliyet, süre, kilit/önkoşul ve sonuç** aynı yerde bulunsun.
3. Renk tek başına anlam taşımasın: ikon + metin + renk beraber kullanılsın.
4. Telefonda dikey panel; yatay ekranda harita/panel iki sütun; güvenli alan ve kaydırılabilir liste korunmalı.
5. Referans görsellerdeki doku/ikonları kopyalama; FLODA'nın mevcut parşömen, koyu zemin ve altın vurgusuyla özgün çizim/ikon kullan.

## Önerilen öncelik sırası

1. **Veri doğruluğu:** Tarihî din fallback'leri ve diplomatik maliyet davranışı (bir önceki `AOH3_PARITY_AUDIT.md` raporundaki somut bulgular).
2. **Mevcut sistemlerin görsel netliği:** Kaynak kartı, bina maliyet/süre/ROI gösterimi, muharebe önizlemesi.
3. **Sistem genişletme:** Top üretici kaynak bonusu, görev ağacı, hastalıklar, Altın Çağ ve hükümet/yasa ayrımı.

Bu dosyadaki görsel referanslar AoH3'ün ekran düzenini incelemek için kullanıldı; doğrudan varlık kopyalamak için değil. Uygulama takibi: 7 Aralık 2026'da Ekonomi > Şehirler listesine “Gelişim” ve “Geri dönüş” sıralaması eklendi. Geri dönüş seçeneği yatırım kotası dolmamış eyaletleri en kısa tahmini geri ödeme süresine göre sıralar. Eyaletler işaretlendiğinde toplu yatırım önizlemesi Altın/Miras toplamını, tahmini GSYİH ve günlük getiri artışını, geri ödeme süresini gösterir; onay sonrası seçili eyaletlerde yatırımlar tek tek uygulanır. UI akış testi sıralamayı, maliyet toplamını ve toplu onayı doğrular. İnşaat ekranında “Hepsini Kur” artık önce önizlemeyi açar: toplu Altın/Miras bedeli, uygun şehirlerden kaçının başlayacağı, boş ulusal şantiye sayısı ve tahmini süre aralığı görünür. Hem plan düğmesi hem basılı tutma akışı kullanıcı ayrıca onaylayana kadar inşaat başlatmaz. Geri dönüş sıralaması artık gerçek eyalet üretim hesabındaki yuvarlanmış GSYİH farkını kullanır; hazine dönüşü tahminidir, ulusal günlük gelir yuvarlaması nedeniyle yaklaşık kalır ve Miras maliyetini Altın'a çevirmeden ayrı gösterir.
