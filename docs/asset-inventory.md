# Floda ReignOf Asset Envanteri

> 2026-12-14 tarihinde `main` dalındaki 1.065 takip edilen dosya üzerinden oluşturuldu.

## İlk audit özeti

- `public/`: 70 dosya
- `src/assets` ve `src/data`: 224 dosya
- `public/assets/aistudio/`: 13 ham görsel, yaklaşık 34 MB
- `public/assets/aistudio/` içindeki 13 dosyanın dosya adı kaynak kod, test ve public referanslarında bulunmadı.
- Bu nedenle bu klasörün runtime asset olmadığı kabul edildi ve ilk temizlikte repodan çıkarıldı.
- `public/assets/audio/` auditinde 6 eski ve referanssız SFX dosyası belirlendi ve repodan çıkarıldı.
- Aktif ses manifestindeki 18 SFX ve 6 müzik parçası korundu.
- `public/assets/audio/music/SOURCES.md` Plevne ve Mebusan marşlarının kaynaklarını belgeler; Wesnoth parçaları için lisans/kaynak doğrulaması hâlâ ayrı bir görevdir.
- Görsel auditinde `src/assets/images/menu_economy.jpg` ve eski `modern_leader_slavic_eurasia_1796839785453.jpg` dosyalarının hiçbir import, resolver, glob veya test referansı bulunmadı; bu iki dosya da repodan çıkarıldı.
- `src/assets/images/` ve harita verileri dinamik resolver/canvas akışları nedeniyle bu aşamada silinmedi.

## Temizlik politikası

Bir asset silinmeden önce şu kontroller uygulanır:

1. Statik kaynak/test referansı aranır.
2. Dinamik resolver, manifest veya glob kullanımı kontrol edilir.
3. Aynı içeriğin hash ile duplicate olup olmadığı incelenir.
4. Build ve ilgili E2E/görsel testleri çalıştırılır.
5. Temizlik ayrı ve geri alınabilir bir Git commit'i olarak yapılır.

## Sonraki audit adayları

- `public/assets/audio/`: Wesnoth müziklerinin lisans doğrulaması ve aktif ses manifestinin tek dosyada toplanması.
- `src/assets/images/`: aktif resolver ve senaryo bazlı kullanım haritası.
- Büyük JPG görseller: kalite karşılaştırmalı WebP/AVIF denemesi; toplu dönüşüm henüz uygulanmadı.
- `src/data/json/refinedWorldGeometry.json`: sıkıştırma/lazy loading değerlendirmesi.
- Büyük runtime görselleri: WebP/AVIF dönüşümünün kalite ve mobil performans karşılaştırması.

Ham üretim görselleri gelecekte gerekiyorsa Git deposunda runtime klasöründe tutulmamalı; ayrı arşiv, Git LFS veya harici asset depolama kullanılmalıdır.
