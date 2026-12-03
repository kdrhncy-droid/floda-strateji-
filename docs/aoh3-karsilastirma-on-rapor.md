# AoH3 ve Floda: ön karşılaştırma

Bu rapor ilk incelemedir; AoH3'ün koduna veya tüm sürümlerine erişim iddiası değildir. Floda'nın beş senaryosunun 10 yıllık testleri henüz tamamlanmadı. Dolayısıyla sayısal denge eşitliği ya da kesin performans sonucu çıkarılamaz.

## Referanslar ve görsel inceleme

- [Diplomasi etkileşimleri (topluluk vikisi)](https://age-of-history-3.fandom.com/wiki/Diplomatic_Interactions): diplomatik eylemler ülke üzerinden açılıyor; maliyet ve koşullar listeleniyor. Bilgiler sürüme göre değişebilir.
- [Ordu kurma ve geliştirme rehberi](https://gamerant.com/age-of-history-3-how-create-upgrade-army/): birlik bileşimi, eyalette ordu kurma ve araştırmayla yükseltme akışı.
- [Ekonomi ve savaş incelemesi](https://www.vgchartz.com/game/235024/age-of-history-iii/reviews/1488/): nüfus, eyalet yatırımı ve gelir arasındaki ilişkiye dair bağımsız değerlendirme.
- [Resmî Steam duyuruları](https://steamcommunity.com/app/2772750/announcements/): incelenen ültimatom görselinde harita görünürken ülke özeti ve etkileşimler solda; maliyet, iki taraf ve sonuçlar merkezde. Küçük ikonlar ve sıkışık metinler yine de okunabilirlik sorunu oluşturabilir.
- [Danışman ekranı örneği](https://gamerant.com/age-of-history-3-how-get-more-civilization-legacy-points/): danışmanlar ve bonuslar kısa satırlarda, seçim ve maliyetler ayrı pencerede gösteriliyor.

## Floda'da doğrulanmış başlangıç noktası

- `EconomyDrawer.tsx` zaten günlük net geliri, askerî bakımı ve başka giderleri gösteriyor. Gereksinim bunları yeniden icat etmek değil, en önemli sonuca daha hızlı ulaştırmak ve açıklamaları dokunmatik erişilebilir yapmak.
- `WarDeclarationModal.tsx` savunma müttefiklerini ve çağrılabilecek müttefikleri zaten gösteriyor. Bunların niçin savaşa katıldığını ve tahminlerin kesin olup olmadığını araştırmak gerekiyor.
- `formatTroopsShort` asker sayılarını binlik birimle gösteriyor: 600, `0.6` biçiminde görünebiliyor. Bu tek başına kesirli asker hatası kanıtı değildir; açık birim veya tam sayı gösterimi değerlendirilmeli.
- `navalFleetsRenderer.ts` yabancı filoların görünürlüğü için görünür eyaletleri tarıyor; maliyeti gerçek tarayıcıda ölçülmeden FPS nedeni olarak kesinleştirilmemeli.
- `aiPeaceAndDiplomacy.ts` başka savaşlar ve kuşatmalar yaşayan hedeflerin fırsatçı saldırıya daha açık olmasını destekliyor; ayrıca farklı devletler ayrı savaş hazırlığı başlatabiliyor. Simülasyon ve olay kayıtları gerçek sıklığı göstermeli.

## Önerilen yol

1. Beş senaryoda temel simülasyonu tamamla ve sınırlamalarını raporla. 12 saatlik adım 5x saat profilidir, fakat oyuncu istemleri otomatik yanıtlanmaz ve duraklamalar göz ardı edilir.
2. Ekonomi ve savaş açıklamalarını sadeleştir: önce günlük net değişim, sebepler ve ne yapılabileceği; savaş onayında ülke, ittifak nedeni ve maliyet.
3. Ordu kartlarında sayıların birimini açık göster, seçili birlik ile hareket hedefini ayrıştır; bu değişiklik için mobil ve masaüstü görünüm testleri yap.
4. Donanma hareketini ve diplomasi hesaplarını tarayıcıda profille; görünürlük indeksi ve çizim önbelleğini ancak ölçüm ve doğruluk testlerinden sonra uygula.
5. Oyun kurallarını baz veriye göre ayarla: başlangıç orduları, ekonomi, savaş sıklığı, oyuncu ve düşman yapay zekâsı. Ambargo, Türkiye sırası ve İran sınır/gücü için ayrı kabul testleri ekle.
6. AoH3'ten etkileşim ilkelerini al; görselleri, varlıkları ve düzeni birebir kopyalama. Kendi görsel dilini erişilebilir tipografi ve kontrastla kur.

## Açık sınırlamalar

Floda'nın canlı arayüzü bu incelemede tarayıcıda görüntülenemedi: Playwright Chromium ikili dosyası mevcut değil. Bu yüzden gerçek ekran görüntüsü karşılaştırması ve FPS ölçümü henüz yapılmadı. Sayısal AoH3 formülleri doğrulanmadı; topluluk kaynakları resmî kurallar olarak alınmamalı.
