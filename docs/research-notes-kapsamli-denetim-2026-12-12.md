# FLODA kapsamlı denetim araştırma notları

## YouTube / Davetiye

- Video: https://www.youtube.com/watch?v=V0PN06RmYjQ
- Başlık: `Davetiye Şiiri - Hüseyin Nihal Atsız (Kağan Çapar)`
- Kanal/seslendiren: Kağan Çapar.
- Süre: 6:10.
- Yayın: 26 Aralık 2019.
- YouTube sayfasında 1,1 milyon civarı izlenme ve yaklaşık 19 bin beğeni görünür.
- Açıklamada şiirin seslendireninin Kağan Çapar olduğu, ayrıca Spotify, Amazon Music, Apple Music ve Deezer bağlantıları bulunduğu yazıyor.
- Açıklama, yeniden kullanım lisansı vermiyor. Video veya ses dosyası oyuna doğrudan alınmamalı; hak sahibinden açık yazılı izin veya lisanslı bir dosya alınmalı.

Kaynak: https://www.youtube.com/watch?v=V0PN06RmYjQ

## Şiirin bağlamı

- Davetiye, Hüseyin Nihal Atsız’ın kendi beyanına göre 1940’ta Mussolini’ye hitaben yazılmıştır.
- Şiir `Yolların Sonu` kitabında yer alır.
- Atsız’ın kendi sitesi şiirin Mussolini’nin İstanbul Boğazı’na yönelik olası saldırısı/tehdidi bağlamında yazıldığını ve 1934 tarihli yazısındaki İtalya tehdidi bağlamını anlatır.
- Akademik Dergipark makalesi, şiirin Atsız tarafından 1940’ta yazıldığını ve 1946’da basıldığını; İtalya’nın Arnavutluk işgali sonrası Türkiye’ye yönelik olası harekât bağlamını doğrular.

Kaynaklar:
- https://huseyinnihalatsiz.com/siir/davetiye/
- https://dergipark.org.tr/en/download/article-file/2109101

## Age of History 3 resmi ürün bilgisi

- Steam resmi sayfası AoH3’ü ekonomi, diplomasi ve savaş odaklı grand strategy olarak tanımlar.
- Resmi sayfada teknoloji ağacı, 63’ten fazla birlik türü, ön/arka hat savaş sistemi, günlük muharebe, geri çekilme ve moral kaybı, insan gücünün asker toplama ve takviyede kullanılması, insan gücünün zamanla yenilenmesi, konsey/danışman/general sistemi, 90’dan fazla bina, 48 kaynak, medeniyet mirasları/avantajları, yasalar/reformlar ve dinler listelenir.
- Steam sayfası seviye editörünü ve Steam Workshop’u da ürün özelliği olarak gösterir.

Kaynak: https://store.steampowered.com/app/2772750/Age_of_History_3/

## Age of History 3 senaryo/modlama

- Arama sonucu ve resmi Steam güncelleme başlıkları AoH3’te senaryo editörü, ulus şablonları, vassal serbest bırakma ve Workshop paylaşımı bulunduğunu gösteriyor.
- FLODA’da yeni senaryo, ortak dünya üretimi + senaryo dönüştürücü + registry + tarihsel din/ideoloji/ruler finalization hattına bağlanıyor.

Kaynaklar:
- https://store.steampowered.com/news/app/2772750/view/532125848715658037
- https://store.steampowered.com/news/app/2772750/view/497226756796711615
- https://store.steampowered.com/news/app/2772750/view/4533527459037003435

## Yerel kod bulguları

- Son commit ve origin/main: `669fa0c819f8f3c6f149fb0b100ce97f42ade9ad`.
- Tam test 802/802, hedef savaş/ikmal/diplomasi grubu 73/73, lint/build/diff check başarılı olarak önceki oturumda doğrulanmış.
- `versionAndChangelog.ts`: güncel sürüm `1.9.0`; sürüm notları ve `1.9.1` yol haritası var.
- `aiLoanBehaviour.ts`: AI yalnızca savaşta ve hazinesi haftalık giderini karşılamıyorsa kredi çekiyor; borç varsa ve hazine iki haftalık gideri aşıyorsa erken ödeme yapıyor.
- `aiEconomyBalance.ts`: AI haftalık net gelirini hesaplıyor ve hazineyi `Math.max(0, treasury + netWeeklyGain)` ile sıfırın altına düşürmüyor.
- AI kodunda negatif gelir nedeniyle otomatik `disband`/ordu silme davranışı bulunmadı. Ordu terhisi oyuncu aksiyonlarında var. AI savaşta garnizon/ordu taşır, yeni asker kuyruğu açar ve harcama rezervi kullanır.
- `aiDomesticAndEconomy.ts`: gerçekçi/agresif/chaos ve realistic/legendary kampanya zorluklarında araştırma, yatırım, bina, enerji, ikmal ve hazine rezervi davranışları güçleniyor.
- `aiWartimeOperations.ts`: savaşta seferberlik, paralı asker, kuşatma kurtarma, başkent savunması, güvenli geri yığın birleştirme, ikmal darboğazı hedefleme, karşı saldırı, kara/deniz rota ve boğaz kontrolü var.
- `diplomaticProposalEngine.ts`: teklif değerlendirmesi tek kaynakta; ilişki, kota, mesafe, AE, din, ideoloji, savaş, ittifak ağı ve ordu faktörlerini kalem kalem gösteriyor; sert engeller ve kabul yüzdesi var.
- `world/scenarioRegistry.ts`: 1440, 1512, 1683, 1876 ve 1934 senaryoları ortak registry üzerinden ayrı transform + ruler seed + religion/ideology mode ile finalization hattına bağlanıyor. 2026 default pipeline ile ortak worldBuilder korunuyor.
- Senaryo builder satırları: 1440=402, 1512=412, 1683=434, 1876=471, 1934=509; registry=114. Yeni senaryo için registry ve yeni transformer gerekir; altyapı hazır, fakat her yeni dönem için tarihsel veri ve test gerekir.
- Mimari kontrol: 517 src dosyasında 0 circular dependency, 0 layer violation, 0 type-safety violation.
- Büyük dosyalar: `warAndDiplomacy.test.ts` 6145, `uiE2EFlows.test.tsx` 3656, `nationFlagRenderer.ts` 2826, `AoH3CouncilModal.tsx` 1912, `polygonSubdivider.ts` 1679, `aiWartimeOperations.ts` 1625, `mapPolygonRenderer.ts` 1569, `playerAiCommander.ts` 1533, `aiPeaceAndDiplomacy.ts` 1476, `UnifiedWarAndPeaceModal.tsx` 1471, `aiDomesticAndEconomy.ts` 1466, `pathfindingEngine.ts` 1454.
- Bilinen uyarılar: boş `src` değeri, tekrarlanan `792_IST` React key uyarısı ve bazı `act()` dışı state güncelleme uyarıları; bunlar son test sonucunu başarısız yapmıyor fakat temizlenmeli.
- Build büyük chunk uyarıları veriyor: game-drawers yaklaşık 2 MB, simulationTick.worker yaklaşık 1.27 MB, worldBuilder.worker yaklaşık 1.07 MB, game-data yaklaşık 900 KB, game-modals yaklaşık 825 KB.
- Önceki FPS raporu headless Chromium ölçümünde 1440x900 sakin harita 42–46 FPS, altı aktif muharebede yaklaşık 42 FPS, 390x844 mobil profilde yaklaşık 57 FPS bildirdi. Bu gerçek cihaz ölçümü değil.

Kaynak/yerel dosyalar:
- `/home/ubuntu/floda-strateji-/src/data/versionAndChangelog.ts`
- `/home/ubuntu/floda-strateji-/src/engine/ai/aiLoanBehaviour.ts`
- `/home/ubuntu/floda-strateji-/src/engine/ai/aiEconomyBalance.ts`
- `/home/ubuntu/floda-strateji-/src/engine/ai/aiDomesticAndEconomy.ts`
- `/home/ubuntu/floda-strateji-/src/engine/ai/aiWartimeOperations.ts`
- `/home/ubuntu/floda-strateji-/src/engine/diplomaticProposalEngine.ts`
- `/home/ubuntu/floda-strateji-/src/engine/world/scenarioRegistry.ts`
- `/home/ubuntu/floda-strateji-/docs/oyuncu-deneyimi-ve-fps-raporu-2026-12-12.md`
