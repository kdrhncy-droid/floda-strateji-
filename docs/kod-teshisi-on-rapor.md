# Oyun sistemleri: kod üzerinden ön teşhis

Bu belge kod okumasına dayanır; tek bir senaryo koşusunu veya hipotezi genel denge sonucu olarak sunmaz. Değerler ve dosyalar, mevcut çalışma ağacındaki uygulamaya aittir.

## Savaşların üst üste binmesi

- `src/engine/ai/aiPeaceAndDiplomacy.ts`: normal saldırganlıkta dünya çapında savaş sınırı `3 + yaşayan YZ devletleri / 22` (tam sayı bölümü). Bu sınır hedef ülke başına değildir. Saldıran ülke başka savaşta olmamalıdır; ancak hedefin zaten savaşta olması yeni saldırıyı engellemez.
- `computeOpportunisticWeaknessMultiplier`: her aktif hedef savaşı gerekli üstünlük katsayısını %15 azaltır (bu bileşende taban 0,6); isyan, kuşatma, düşük istikrar ve savaş yorgunluğu da çarpılabilir. Nihai çarpan en az 0,5'tir. Bu, başka koşullar sağlandığında zayıflayan bir ülkeye art arda saldırıyı teşvik eder; sıklığı henüz ölçülmemiştir.
- `warJustificationEngine.ts`: ayrı ülkelerin aynı hedefe hazırlıkları aynı gün tamamlanabilir. Hazır hazırlıklar için ilişki ve antlaşma kontrolü vardır, fakat o döngüde oluşan `newWars`, sonraki hazırlıkların `isAtWar(wars, ...)` kontrolüne eklenmez. Bu durumun özellikle aynı taraflar veya ortak müttefikler için etkisi ayrı test gerektirir; tüm çoklu savaşları bununla açıklamak doğru değildir.
- `simulationEngine.ts` / `resolveWarParticipants`: saldırganın saldırı paktı müttefikleri, savunmacının savunma/saldırı paktı müttefikleri ve vasalları aynı savaşa otomatik katılabilir. Bu, birkaç ülkenin **bir savaşa katılması** ile birbirinden ayrı **birkaç savaş ilanı** arasındaki ayrımdır.

Önerilen testler: aynı günde olgunlaşan hazırlıklar; oyuncu zaten savaşta iken ikinci saldırı; saldırgan/savunmacı ittifak katılım nedenleri; barış ve ateşkes; insan oyuncuya ön uyarı. Davranış değiştirilmeden önce riskler ayrı ölçülmeli.

## Ekonomi ve ambargo

- `simulationEngine.ts`: net günlük gelir = vergi + üretim + ticaret + vasal geliri − vasal ödemesi − askerî bakım − altyapı bakımı − enflasyon cezası. Fethedilmiş asimile edilmemiş eyalet bakımının adı `overextensionUpkeep`; askerî bakım toplamına ekleniyor.
- `dailyHumanEconomyAndResearchPhase.ts` oyuncu hazinesini günlük güncellemede sıfıra sıkıştırır. `aiEconomyBalance.ts` YZ haftalık hazinesini sıfıra sıkıştırır; bu, negatif net gelir ve başka işlemlerin nedenlerini çözmez. Ülke bazında açık bileşenleri ve harcama davranışı incelenmelidir.
- `diplomaticActions.ts` oyuncuya zaten ambargo açma/kaldırma eylemi sunuyor. Bu işlemde ilk 15 güç şartı bulunmuyor; sunumda erişilebilirlik ayrıca test edilmeli.
- `simulationEngine.ts` her ambargoyu sayı olarak topluyor ve ticaret çarpanını ambargo başına 0,18 azaltıyor (araştırma direnci ve %35 tabanla); ambargo koyanın sırasına göre ölçekleme yok. Basılı tutma ile gerçek zarar gösteriminin eylem yönünü, toplam ticareti ve diğer ambargoları hesaba katması gerekir.

## Ordular

- `formatTroopsShort` değerleri bin cinsinden sunar; örneğin 600 → `0.6`. Bu format girdi 1000 altındaysa en az `0.1` gösterir; dolayısıyla gerçek küçük kalıntı büyüklüğünü gizleyebilir. Kesirli asker varlığı ayrı kontrol edilmelidir.
- `aiWartimeOperations.ts` düşman/YZ müttefik sevkiyatlarında garnizonun %52–80'i gibi oranlar kullanır, koşula bağlı asgari sevk büyüklükleri vardır. Oyuncu komutanı `playerAiCommander.ts` farklı görev, rezerv ve sevk mantığı kullanır. İki yolu da tekrar eden küçük kalıntılar ve sevkiyatlar açısından ayrı test etmek gerekir.
- Başlangıç orduları farklı senaryo kurucularında ve başlangıç verilerinde belirlenir; bütün senaryoları tek bir çarpanla azaltmak tarihî güç sırasını bozabilir.

## Performans

- Başsız 60 günlük CPU profilinde `evaluateSimultaneousAiTurnBatch` ve `evaluateAiDiplomacyAndOffers` öne çıktı; bu süreler tarayıcı FPS ölçümü değildir.
- `navalFleetsRenderer.ts` yabancı donanma için görünür eyaletleri tarar; filolar ve görünür eyaletler çoğalınca kare başına iş artabilir. Tarayıcı profilinde çizim, görünürlük ve simülasyon maliyetini ayırmadan tek bir sebep ilan edilmemelidir.

## Test aracı sınırlaması

`scripts/simulate-balance.ts` insan oyuncuyu otomatik oynatmaz, oyunun duraklama istemlerini yanıtlamaz ve 12 saatlik adımla çalışır. Dolayısıyla hızlı oyuncu yenilgisi gerçek insan oynanışının dengesi değildir. Yıllık örnekler arasında başlayıp biten savaşlar mevcut `newWarsThisYear` ölçümüne girmez. Arka planda hâlen çalışan süreç eski betiği yüklediğinden ekonomi örneklerinde donanma listesini geçmiyor ve bakım eksik kalabilir; betik sonraki çalıştırmalar için düzeltildi. Bu sınırlamalar sonuçlarda açıkça belirtilmelidir.
