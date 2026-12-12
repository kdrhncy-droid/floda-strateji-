# FLODA test durumu — 1.9.4

## Sürüm kapsamı

1.9.4; barış dock’unda cephe kayıpları ve müttefik çağrısını, savaş ilanı öncesi hedef ordusunun gizlenmesini, ülke bildirimlerinin görünürlüğünü, düşük frekanslı savaş seslerinin kaldırılmasını, akıcı/iptal edilebilir kamera odaklarını, teknolojiyle açılan 5 şantiye kademesini ve daha kompakt inşaat kataloğunu kapsar. İpuçları/roadmap penceresi ve paket sürüm metadata’sı da 1.9.4’e eşlenmiştir.

## Bu değişiklikler için çalıştırılan hedefli testler

Aşağıdaki altı test dosyası çalıştırıldı: `src/uiFlows/uiE2EFlows.test.tsx`, `src/uiFlows/landscapeLayout.test.tsx`, `src/engine/techUnlocksAndLegacyExpansion.test.ts`, `src/engine/audioAndMusic.test.ts`, `src/map/useMapGestures.test.tsx` ve `src/engine/constructionBatchAndZoom.test.tsx`.

**Hedefli toplam: 49/49 başarılı.** Barış ekranındaki iki cephe kaybı ve çağrılabilir müttefik, savaş öncesi ordu bilgisinin gizlenmesi, bildirim CSS’i, düşük frekanslı WAR_DRUM, kamera easing ve sürüklemede animasyon iptali, 5. şantiye kademesi ve kompakt katalog doğrulandı. Tam test paketi çalıştırılmadı.

## Diğer kontroller

- `npm run lint`: başarılı — TypeScript ve mimari kontrolleri geçti; dairesel bağımlılık, katman ve tip güvenliği ihlali yok.
- `npm run build`: başarılı. Vite, minify sonrasında 1.2 MB’ı aşan chunk uyarısı verdi; build tamamlandı.
- `git diff --check`: başarılı.
- `package.json`, `package-lock.json`, `public/version.json` ve oyun içi sürüm: **1.9.4** olarak eşleşiyor.

## Altın harcaması değerlendirmesi

Yeni kaynak dönüştürme, zorunlu bakım vergisi veya sınırsız bir Altın gideri eklenmedi. Mevcut seçenekler; eyaletlerde yapı kurma/yükseltme ve ekonomi yatırımı, ulusal uzmanlık/yatırım kademeleri ile askerî ve diplomatik harcamalardır. Büyük bakiye tek başına yeni bir harcama mekaniği eklemek için yeterli kanıt sayılmadı: önce geç oyun kayıtlarında oyuncuların Altın fazlası ve erişilebilir yatırım kapasitesi ölçülmeli; ardından gerekiyorsa mevcut fiyatlar/kademeler ayarlanmalı. Böylece kaynak enflasyonunu ve yeni zorunlu tıklama yükünü artırma riski azaltılır.

## Bilinen kapsam sınırı

Tam test paketi çalıştırılmadı. Vite bundle-size uyarısı bu değişikliklerden kaynaklandığı kanıtlanmış yeni bir hata değildir; build başarılı olsa da büyük chunk’ların boyutu ayrı performans çalışmasında ele alınabilir.

## GitHub

1.9.4 kod değişiklikleri `origin/main` dalına `dae526a` commit’iyle gönderildi. Bu doğrulama kaydı da aynı sürüm notlarına aittir.
