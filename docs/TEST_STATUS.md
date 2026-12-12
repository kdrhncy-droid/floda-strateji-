# FLODA test durumu — 1.9.3

## Sürüm kapsamı

1.9.3; yatırım ROI tahmininin kapsamını açıklığa kavuşturur, toplu inşaat önizlemesi ile gerçek başlatma sırasını ve teknoloji kilidini hizalar, rehberde asker alımı ile teçhizat/ulusal ikmal sonuçlarını gösterir.

## Bu değişiklikler için çalıştırılan hedefli testler

- `src/engine/core/economyInvestmentRoi.test.ts`: **4/4 geçti**. Standart 2026 taban örneği canlı ekonomi tick’iyle karşılaştırıldı; yüksek teknoloji ve ekonomi bütçesi koşulunda tahminin gerçek tick ile eşit olma garantisi vermediği doğrulandı.
- `src/engine/constructionBatchAndZoom.test.tsx`: **8/8 geçti**. Teknoloji kilidi, eşit GSYİH’de deterministik öncelik, önizleme/başlatma tutarlılığı ve ilişkili UI kontrolleri doğrulandı.
- `src/uiFlows/guidedTutorial.test.tsx`: **3/3 geçti**. Rehber adımları ve asker alımından sonra teçhizat, ordu, ikmal kapasitesi ve aşım kaynaklı bakım ek yükünün önce/sonra kartında gösterilmesi doğrulandı.

**Hedefli toplam: 15/15 başarılı.** Kullanıcının isteği doğrultusunda tam test paketi çalıştırılmadı; bu nedenle 1.9.3 için tam paket sonucu iddia edilmez. Önceki tam paket sonucu daha eski bir kod tabanına aittir ve bu sürümün doğrulaması yerine geçmez.

## Diğer kontroller

- `npm run lint`: başarılı — TypeScript, mimari, dairesel bağımlılık, katman ve tip güvenliği kontrolleri geçti.
- `npm run build`: başarılı. Vite, minify sonrası büyük JavaScript chunk uyarısı verdi; üretim build’i tamamlandı.
- `git diff --check`: başarılı.
- `package.json`, `package-lock.json`, `public/version.json` ve oyun içi sürüm: **1.9.3** olarak eşleşiyor.

## Bilinen kapsam sınırı

Yatırım kartındaki günlük Altın ve amorti değerleri yaklaşık tahmindir; oyun içindeki teknoloji, bütçe, savaş, abluka, enerji ve olay çarpanları gerçek günlük ekonomi sonucunu değiştirebilir. Miras maliyeti Altın amorti hesabına dahil değildir. Daha geniş abluka, asimilasyon ve olay birleşimleri için test kapsamı sonraki incelemeye bırakılmıştır.

## GitHub

Bu belge 1.9.3 sürüm doğrulama kaydıdır ve değişikliklerin `main` dalı gönderim paketiyle birlikte tutulur. Tam test paketi çalıştırılmadığı bilgisi sürüm kaydında özellikle korunmuştur.
