# AoH3 ↔ FLODA: Sistem Denetimi (İlk Tur)

**Kapsam:** AoH3'ün yayıncı/developer tanıtımındaki sistem listesi ve erişilebilir mekanik referansları; FLODA'nın tipleri, veri katalogları, senaryo kurucuları, tick fazları ve diplomasi eylemleriyle karşılaştırıldı. Bu raporun takip çalışmasında iki din eşlemesi ve bir açıklama metni düzeltildi; diplomasi dengesi kararı açık kaldı.

**Önemli ayrım:** “Hata” başlığındaki maddeler, koddaki somut yanlış varsayılanlar veya AoH3 değerleriyle açık tutarsızlıklardır. “Parite açığı” maddeleri FLODA'da bulunmayan ya da daha küçük/türetilmiş biçimde bulunan AoH3 sistemleridir; bunlar tek başına runtime bug kanıtı değildir.

**Uygulama takibi:** 7 Aralık 2026'da tarihî senaryolardaki bilinmeyen ülke/eyalet dinlerine uygulanan Sünni/Katolik zorunlu varsayılan kaldırıldı; eşleşmeyen kayıt artık var olan değeri koruyor veya boş kalıyor. Yerli Amerikan dini açıklamasındaki “İntihrist” yazımı da düzeltildi. Diplomasi maliyetleri tasarım kararı gerektirdiğinden bu turda değiştirilmedi.

## 1. Doğrulanmış sorunlar

### P1 — DÜZELTİLDİ: Tarihî senaryolarda eksik ülke dinleri Sünni İslam'a düşüyordu

İlk incelemede `religionEarlyById` tablosu dışında kalan her 1440/1512/1683 devletinin `ISLAM_SUNNI` aldığı görüldü. Senaryo JSON'larıyla yapılan ID karşılaştırmasında:

- 1440 ve 1512: 5 devlet açık eşleşme dışında.
- 1683: 3 devlet açık eşleşme dışında.
- Örnekler: Hırvatistan Banlığı (`191`), Norveç & İzlanda Krallığı (`578`) ve 1440'ta Büyük Zimbabve & Mutapa (`716`).

Düzeltme: yalnızca tabloda açıkça eşleşen devletlere din atanıyor; eşleşmeyen devlet/eyalet mevcut kaynak verisini koruyor, yoksa din alanı boş kalıyor. Eksik bilgiye dayanarak Sünni kimliği uydurulmuyor.

### P1 — DÜZELTİLDİ: Modern/1876/1934 din ataması eşleşmeyen her ülkeyi Katolik yapıyordu

İlk incelemede `resolveModernReligionByBaseId` tablosunda olmayan tüm ID'ler `CHRISTIAN_CATHOLIC` alıyordu. Düzeltme: eşleşmeyen ID için var olan din verisi korunuyor; yoksa din alanı boş bırakılıyor. Bağımsız kapsam açığı olarak FLODA'nın din enum'unda yalnızca 8 seçenek var (`src/types/game.ts:638+`); bu yüzden Anglikan, Protestan, Kıpti, Yahudilik, Şinto, Sihizm, Zerdüştlük ve çok sayıda yerel inanç ayrı temsil edilemiyor.

### P1 — Diplomatik hakaret AoH3 maliyetini ve kaynak tipini uygulamıyor

- FLODA: `INSULT: 10` DP (`src/engine/actions/diplomacyActionHelpers.ts:35–52`); eylemde Legacy harcanmıyor (`relationsAndAccessActions.ts:210–225`).
- AoH3 referansı: 25 Diplomacy Point + 30 Leadership/Legacy Point.

Bu nedenle AoH3'teki maliyet/ekonomi dengesi korunmuyor; FLODA'da hakaret, hedefe −30 ilişki ve oyuncuya +1 prestij veriyor.

### P2 — Askerî geçiş teklifi fazla pahalı ve ek Altın transferi istiyor

- FLODA: `OFFER_MILITARY_ACCESS: 10` DP (`diplomacyActionHelpers.ts:41`) ve ayrıca `calculateMilitaryAccessOfferCost` ile Altın şartı (`relationsAndAccessActions.ts:425–438`).
- AoH3 referansı: teklif için 5 DP; tabloda ilave Altın bedeli yok.

AoH3'e benzetme hedefleniyorsa iki ayrı fark var: DP iki katı ve teklife fazladan Gold maliyeti eklenmiş.

### P2 — İlişki iyileştirme AoH3'e göre çok hızlı

FLODA `IMPROVE` için 5 DP peşin alıp 30 gün boyunca günde +1 ilişki veriyor (`diplomacyActionHelpers.ts:36`, `relationsAndAccessActions.ts:150–170`): toplam yaklaşık +30. AoH3 referansında +1.75/30 gün, 0.25 DP/ay sürekli maliyet. Bu önemli bir diplomasi dengesi farkı; bire bir parite isteniyorsa 30 günlük sonuç ve puan akışı yeniden ayarlanmalı.

### P3 — DÜZELTİLDİ: Yerli Amerikan dini açıklamasında anlamı tersine çeviren yazım

`src/data/religionAndCultureData.ts` içindeki `INDIGENOUS_AMERICAN` açıklamasında “İntihrist ve Güneş Tanrısı” yazıyor. “İntihrist” Türkçede Antichrist anlamına gelir; burada kastedilen İnka güneş tanrısı İnti olmalı. Metin tarihî ve anlamsal olarak yanlış.

## 2. AoH3 parite açıkları (runtime hatası olarak sınıflandırılmadı)

AoH3 Steam sayfası 48 kaynak, 90'dan fazla bina, 63'ten fazla birim türü; ön/arka hat muharebesi, yasalar/reformlar, dinler ve teknoloji sistemlerini tanıtıyor ([Steam](https://store.steampowered.com/app/2772750/Age_of_History_3/)). FLODA'daki mevcut veri yüzeyi daha küçük:

| Sistem | FLODA'da görülen durum | AoH3 karşılaştırması | Değerlendirme |
|---|---|---|---|
| Kaynaklar | 18 `ResourceType`; `ResourceMetadata` ağırlıkla `baseValue`/`gdpMultiplier` içeriyor (`types/game.ts:79+`, `world2026Data.ts:579–`) | 48 kaynak | Kaynak ekonomisi daha soyut. Her kaynağın ayrı üretim fiyatı ve en büyük üretici ulusal bonusu bulunmuyor; `largest producer` / monopoli mekaniği kodda görünmüyor. |
| Binalar | 29 `BuildingType` ve 29 `BUILDINGS` tanımı (`types/game.ts:99+`, `world2026Data.ts:166+`) | 90+ bina | Büyük katalog/parite farkı. |
| Kara birimleri | 11 temel kara birimi arketipi (`landUnitCatalog.ts:45+`); dönem varyantları var | 63+ benzersiz birim türü | Katalog çeşitliliği ve AoH3'ün iki hatlı dağılımı daha geniş. FLODA ayrıca `FRONTLINE/FLANK/SUPPORT` üç sınıflı kendi modelini kullanıyor; bu bir tasarım farkı, otomatik bug değil. |
| Dinler | 8 `ReligionId` | Din sistemi var; ikincil referanslar 32 din listeliyor | Kapsam dar ve ülke eşlemesi yukarıdaki fallback sorunlarından etkileniyor. |
| Hükümet | 7 `IdeologyId`; ayrı AoH3 tarzı hükümet türü/grubu kataloğu görünmüyor (`types/game.ts:70+`) | AoH3 hükümet türleri ve grupları ayrı mekanik | FLODA'da rejim modeli daha kaba; teknoloji/AI/bonus etkileriyle parite belirsiz. |
| Yasalar ve reformlar | `ReformDefinition` / `enactedReforms` mevcut; bağımsız `LawDefinition`/Law sistemi bulunamadı | AoH3 tanıtımında laws & reforms birlikte listeleniyor | Reform benzeri parça var; ayrı yasa seçimi ve dönemsel yasa mekaniği görünmüyor. |
| Görevler | `mission` aramaları din misyonerliği ve diplomatik elçilerle sınırlı; görev ağacı yok | AoH3'ün görev ağacı var; resmi geliştirici mesajı görevlerin AI tarafından da kullanıldığını söylüyor | Eksik sistem. |
| Hastalıklar | Ayrı hastalık yayılım/ölüm motoru veya hastalık tipi yok; yalnızca tarihî kriz tanımları var | AoH3 wiki'sinde yayılım, dönem ve nüfus hasarlı hastalık sistemi var | Eksik sistem; tek bir veba krizi hastalık simülasyonunun karşılığı değil. |
| Çağ ilerlemesi | Ayrı `Age`/çağ state'i bulunamadı; başlangıç modları 1440–2026 dönemleri (`world2026Data.ts:16+`) | AoH3 tanıtımı medeniyetin çağlar boyunca ilerlemesini vurguluyor | Tech ağacı ilerleme sağlıyor olabilir; fakat çağ değişimi/çağ bonusu state'i görünmüyor. Antik çağ öncesi başlangıçlar da yok. |
| Altın Çağ | Golden Age ilerleme/ödül/süre sistemi bulunamadı | AoH3'te refah, askerî ve bilimsel Altın Çağlar raporlanıyor | Eksik sistem. |
| Harikalar | Ayrı `WonderDefinition`/harika kataloğu bulunamadı; bazı büyük yapılar normal bina tipleri olarak temsil ediliyor | AoH3 sistem başlıklarında Wonders var | İçerik/mekanik parite açığı. |
| Senaryolar | `GAME_MODES` içinde 6 başlangıç modu (`world2026Data.ts:16+`) | Resmi Steam duyurusu çıkışta 23 senaryo tanıtıyor | İçerik kapsamı farkı; kampanyalar ve senaryoları aynı kategori saymamak gerekir. |

Kaynak ekonomisi notu: `src/engine/core/provinceDevelopmentCalc.ts` kaynak başına üretim pazarı/fiyat eğrisi yerine `gdpMultiplier` ile eyalet gelişimine katsayı uyguluyor. AoH3'te kaynak fiyatı, üretim miktarı ve lider üretici bonusu temel ekonomi mekanikleri olarak sunuluyor ([resurs wiki](https://game.wiki/age-of-history-3/resources), [Steam](https://store.steampowered.com/app/2772750/Age_of_History_3/)).

AoH3'taki diplomasi maliyet tablosu ve din çeşitliliği için çapraz kontrol: [Diplomatic Interactions wiki](https://game.wiki/age-of-history-3/diplomatic-interactions), [Religions guide](https://gamerant.com/age-of-history-3-religions-how-switch/). Hükümet/mission/disease başlıkları: [Governments](https://game.wiki/age-of-history-3/governments), [Missions](https://game.wiki/age-of-history-3/missions), [Diseases](https://game.wiki/age-of-history-3/diseases). Wiki ve rehberler ikincil kaynak olduğundan, sayısal davranış farklarını “AoH3 parite farkı” olarak işaretledim; tek başına oyun içi bug kanıtı saymadım.

## 3. Önerilen düzeltme sırası

1. Tarihî/modern din fallback'lerini düzelt ve her senaryo için ülke-din doğrulama testi ekle; bilinmeyen ID sessizce din seçmesin.
2. Diplomatik maliyet/ilişki değerleri için açık bir karar ver: AoH3 değerlerine yaklaştırılacak mı, yoksa FLODA'ya özel tasarım olarak mı belgelenip dengelenecek?
3. `İntihrist` metin hatasını düzelt.
4. Parite hedefleniyorsa kaynak üretimi/en büyük üretici bonusları, görev ağacı, hastalıklar ve Altın Çağları ayrı fazlar halinde ele al; 48 kaynak/90 bina hedefi büyük içerik işidir.

## 4. Doğrulama sınırı ve uygulanan değişiklikler

İlk rapor statik kod/veri incelemesi ve referans karşılaştırmasıydı; her bina/birim/teknoloji değerinin AoH3'ün gerçek oyun dosyasıyla bire bir doğrulaması yapılmış değildir. Takip değişiklikleri için `src/data/religionAndCultureData.test.ts` eklendi. İlgili veri testleri ve 1683 senaryo entegrasyon testleri geçti; `npm run lint` (TypeScript + mimari denetimi) ve `git diff --check` temiz geçti. Tüm test paketi bu takip turunda çalıştırılmadı. Geliştirici Steam sayfasındaki özellik sayıları birincil karşılaştırma kaynağıdır; ayrıntılı diplomasi, din, görev ve hastalık sayfaları ikincil kaynaklardır.
