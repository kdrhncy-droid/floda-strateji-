# Kod kalitesi ve modülerlik incelemesi

## Kapsam ve yöntem

`src` altındaki `.ts` ve `.tsx` dosyaları sayıldı; test dosyaları ve `__tests__` klasörleri kaynak satır sayısına dahil edilmedi. Satır sayısı; boş satır, yorum ve veri içerir, tek başına kalite ölçüsü değildir. Aşağıdaki sorumluluklar doğrudan dosya incelemesinden, performans gözlemleri ise ayrı 1440/30 günlük başsız CPU profilinden gelir. Tam kod incelemesi, tarayıcı performans ölçümü veya kapsamlı test kapsama oranı değildir.

- 293 üretim TypeScript/TSX dosyası, toplam **158.329 satır**.
- **48 dosya 1.000 satırdan**, **13 dosya 1.500 satırdan** uzun.
- 56 adet `.test.ts` / `.test.tsx` dosyası mevcut; bu sayı kapsama oranı anlamına gelmez.
- `npm run lint` başarılı: TypeScript ve mevcut mimari kontrolü geçti.
- Mimari aracı 110 engine `.ts` dosyasını tarayarak döngü veya `components` içe aktarımı bulmadı. Kontrolün kapsamı dar: tüm uygulamayı, dinamik importları veya engine dışı katman bağımlılıklarını ispatlamaz.

## En büyük dosyalar ve öncelik

| Dosya | Satır | Başlıca sorumluluk ve değerlendirme | Öncelik |
|---|---:|---|---|
| `src/map/nationFlagRenderer.ts` | 2.772 | Bayrak çizim yardımcıları, çok sayıda ülke tasarımı, formable bayraklar ve React rozeti; çoğu uzunluk çizim verisi. Hatalı öncelik ve görsel tutarlılık riski var. | Orta |
| `src/components/modals/AoH3CouncilModal.tsx` | 1.982 | Konsey sekmeleri, hesaplanmış göstergeler ve yönetim arayüzü. Sekme bileşenlerine ayrılabilir. | Orta |
| `src/App.tsx` | 1.932 | Store aboneliği, oyun ekranı, modallar, otomatik kayıt, klavye, bildirim ve oyun döngüsünün koordinasyonu. Yüksek bağlantılı ana bileşen; değişikliklerin birbirini etkileme riski yüksek. | Yüksek |
| `src/components/WorldMapCanvas.tsx` | 1.864 | Girdi/hit-test, kamera, önbellek, canvas render katmanları, animasyon ve seçim. FPS için kritik; ölçümle ve küçük adımlarla ayrılmalı. | Yüksek |
| `src/data/world2026Data.ts` | 1.835 | Mod ve oyun verileri ağırlıklı; büyük olması kendi başına god object demek değil. Önce veri alanlarına bölünebilir. | Düşük |
| `src/engine/playerAiCommander.ts` | 1.784 | Tek büyük kara komutanı fonksiyonu; kuşatma yardımı, isyan bastırma, cephe, kıskanç, müttefik ve deniz kararları. Aşırı ordu bölünmesinin inceleneceği noktalardan biri. | Yüksek |
| `src/components/modals/UnifiedWarAndPeaceModal.tsx` | 1.695 | Savaş özeti ve barış arayüzü. Alt görünümler ve saf hesaplama seçicileri ayrılabilir. | Orta |
| `src/map/mapPolygonRenderer.ts` | 1.669 | Harita ve birlik çizimi; performans kritik. Profilden önce topluca değiştirilmemeli. | Orta |
| `src/engine/polygonSubdivider.ts` | 1.667 | Harita geometri/alt bölümlendirme. Algoritma ve veri sınırları incelenmeli; sırf büyük diye değiştirmenin topoloji riski var. | Orta |
| `src/engine/actions/armyMovementActions.ts` | 1.649 | Ordu hareketiyle ilgili eylemler ve doğrulama. Kara/deniz, savaş ve hareket kararları için sözleşmelerle bölünmeli. | Yüksek |
| `src/engine/actions/diplomaticActions.ts` | 1.601 | Büyük bir eylem dağıtıcısı: pakt, ambargo, savaş, erişim ve başka diplomasi işlemleri. `soundEngine` çağrıları domain eylemlerinin yan etki içerdiğini gösteriyor. | Yüksek |
| `src/engine/ai/aiWartimeOperations.ts` | 1.533 | Tek büyük savaş YZ fonksiyonu: seferberlik, yardım, saldırı, cephe toplama ve deniz harekâtı. Oyuncu komutanıyla benzer problem alanları var ama birebir aynı algoritma varsayılmamalı. | Yüksek |
| `src/components/hud/SelectedProvinceBar.tsx` | 1.522 | Seçili eyalet/birlik bilgisi ve eylemleri; yoğun bileşen, açıklık ve mobil test riski. | Orta |
| `src/engine/ai/aiDomesticAndEconomy.ts` | 1.484 | YZ iç yönetimi, inşaat, yatırım, ordu ve teknoloji kararları. Ekonomi ve strateji regresyonları için testlerle ayrılmalı. | Yüksek |
| `src/engine/tick/movementTickPhase.ts` | 1.425 | Büyük hareket aşaması; varış, deniz, geri çekilme, müttefik istasyonu, kuşatma ve savaş geçişleri. | Yüksek |
| `src/engine/simulationEngine.ts` | 1.168 | Ekonomi, bakım, insan gücü, alay ve savaşa katılım; ortak dışa aktarımlar da içeriyor. Uygun aday alan bazlı ayrıştırma. | Yüksek |
| `src/store/slices/campaignAndTickSlice.ts` | 1.132 | Oyun başlangıcı, tick girdisi/çıktısı, state ve bildirim/yan etkiler; state sınırları incelenmeli. | Orta-yüksek |

## Güçlü taraflar

- `tickEngine.ts`, hareket, deniz, savaş ve günlük simülasyonu ayrı aşamalara yönlendiren kısa bir orkestratör. Bu yapı genişletilebilir.
- YZ, `ai/` altında ekonomi, diplomasi, savaş ve barış gibi dosyalara bölünmüş; büyük fonksiyonlar kalmış olsa da tüm mantık tek dosyada değil.
- Zustand slice'ları, worker protokolü, render katmanları ve çeşitli testler mevcut. Mimari için kullanılabilecek temel zaten var.
- `npm run lint` geçti; bu yalnızca statik tür ve belirtilen sınırlı bağımlılık kontrolünün geçtiğini gösterir, davranış doğruluğunu değil.

## Temel riskler

1. **Büyük fonksiyonlar ve paylaşılan durum:** Oyuncu komutanı ve savaş YZ'si çok sayıda önceliği aynı akışta yönetiyor. Küçük değişiklikler başka öncelikleri etkileyebilir; saf karar fonksiyonları ve senaryo testleri gerekir.
2. **Tekrar eden dünya taramaları:** 1440'ın 30 günlük başsız örneğinde diplomatik kota ve yakınlık hesapları sıcak noktaydı. Bu, genel FPS ölçümü değildir; geçerli durumun mutable olması nedeniyle kalıcı WeakMap önbelleği tek başına güvenli varsayılamaz.
3. **Domain ve yan etkiler:** Örneğin `diplomaticActions.ts` içinden doğrudan ses çalınması saf domain testini ve UI/server/worker ayrımını zorlaştırır. Kademeli olarak sonuçta ses olayı döndürüp tüketici katmanında çalmak daha güvenli olabilir.
4. **Merkezî arayüz ve render:** `App.tsx` ile harita bileşeni çok fazla farklı yaşam döngüsü taşıyor. Bunun yeniden çizime etkisi ölçülmeli; büyüklük tek başına FPS kanıtı değildir.
5. **Gözlemlenebilirlik:** Simülasyonda oyuncu kararları ve duraklamalar işlenmiyor; yıllık örneklerden geçen tüm savaşları çıkarmak mümkün değil. Olay bazlı savaş/ekonomi/ordu karar kayıtları ve tekrarlanabilir test tohumları gerekli.

## Güvenli düzenleme sırası

1. **Davranış sabitleme:** Oyuncu ve düşman YZ için ordu sayısı, birlik bütünlüğü, savaş ve ekonomi testleri; mümkünse sabit tohumlu önce/sonra durum karşılaştırmaları.
2. **Dar performans iyileştirmesi:** Diplomatik kota/yakınlık için tek YZ geçişi boyunca geçerli yerel indeks; mülkiyet değiştiğinde güncelleme veya geçersiz kılma. Aynı kararlar ve aynı YZ sıklığı test edilmeli.
3. **Savaş/ordu:** `movementTickPhase`, `aiWartimeOperations` ve `playerAiCommander` içindeki kararları küçük saf aşamalara çıkar; önce çağrı sırasını ve çıktıları koru, sonra dengeyi değiştir.
4. **Diplomasi ve ekonomi:** Eylemleri bağımsız alan dosyalarına ayır; saf hesaplar ile ses/arayüz bildirimlerini ayır. Ambargo ve savaş kuralları tek yetkili yerde doğrulansın.
5. **Arayüz ve harita:** `App` içindeki autosave ve modal koordinasyonunu hook/bileşenlere; haritada girdi, kamera ve çizim katmanlarını ayır. Her adımda mobil ve masaüstü görsel/performans testi yap.
6. **Veri ve bayraklar:** Önceliği daha düşük; senaryo veya ülke gruplarına böl, görsel regresyonlarla koru.

Tek seferde büyük bir yeniden yazım önerilmiyor. Amaç daha fazla dosya değil; açık sorumluluk, değişmeyen davranış ve ölçülebilir bakım kolaylığıdır.
