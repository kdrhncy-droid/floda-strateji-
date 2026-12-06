# Floda Strateji — Baştan Sona Görev Listesi

**Kapsam:** İlk konuşmadan (5 Aralık 2026) bugüne (6 Aralık 2026) kadar yapılan **her** iş, sırasıyla.
**Sürüm:** `1.7.17` · **Dal:** `main` (son birleşme PR #46)
**Kaynak:** `git log`, `gh pr list`, changelog (`src/data/versionAndChangelog.ts`) ve `docs/yol-haritasi-ve-kod-kalitesi-2026-12.md`.

---

## 0. Tek bakışta

| # | Sürüm | İş | PR | Ana sonuç |
| --- | --- | --- | --- | --- |
| 1 | — | Kod denetimi + öncelik raporu + 18 maddelik istek dalga planı | — | 212.111 satır, 157 büyük dosya, 6 kırmızı test tespit edildi |
| 2 | **1.7.5** | Yunanistan 10m kıyı hattı + 55 Ege/İyon adası + çift ada hatası | #37 (paket) | Gerçek kıyı çizgisi, adalar denizde boşluk değil |
| 3 | **1.7.6** | AI Ana Ordu sistemi + kalkınma/nüfus yatırımları | #37 (paket) | 0.1–0.7'lik artık ordular bitti |
| 4 | **1.7.7** | Kış sisi düzeltmesi | #37 (paket) | Tepe saydamlık 0,88 → 0,46; kar artık perde değil |
| 5 | **1.7.8** | 2026 güç dengesi ve GSYH merkezli sıralama | #37 (paket) | ABD 460 → 740 GSYH; Türkiye #11 |
| 6 | **1.7.9** | Ordu birleştirme düzeltmesi + ilk FPS/tick ölçüm aracı | #37 (paket) | Dağınık ordu 25 → 9; ilk gerçek FPS verisi |
| 7 | **1.7.10** | AI turlarını günlere yayma | #38 | Tick p95 654 → 398 ms |
| 8 | — | `npm run test:changed` geliştirme döngüsü aracı | #39 | 6,5 dk → 0,4 sn |
| 9 | **1.7.11** | 6 kırmızı testin kapatılması | #40 | 619/619 yeşil |
| 10 | **1.7.12** | Medeniyet Avantajları görsel yenilemesi | #41 | Aile grupları + kademe rayı |
| 11 | **1.7.13** | Diplomasi kapasitesi (pakt yağmuru) | #42 | İttifak 1–2, medeniyet puanına bağlı |
| 12 | **1.7.14** | Barış ekranı yenilemesi + ateşkes 3 → 2 yıl | #43 | Barış puanı, talep karoları |
| 13 | **1.7.15** | Başlangıç kasası küçültmesi | #44 | 1.955 → 259 altın (≈3 aylık gelir) |
| 14 | **1.7.16** | Savaşta FPS ölçümü + taban katman önbelleği | #45 | Savaşta 32,3 FPS ölçüldü; kök neden daraltıldı |
| 15 | **1.7.17** | Abluka hesabı uzamsal indekse geçti | #46 | Savaşta **32 → 51 FPS** |
| 16 | **1.7.18** | Banka kredisi: faizli borç, günlük taksit, kredi notu | #47 | Gerçek vadeli borç enstrümanı + ekonomi kartı |
| 17 | **1.7.19** | YZ kredi davranışı: savaşta borç köprüsü, barışta kapama | — | 120 günde 8 YZ kredisi, dünya notu 69,1 |

---

## 1. Tur 1 — Denetim ve yol haritası (5 Aralık 2026)

**İstek:** "Çok fazla iş var, önceliğimiz ne olmalı?" + ardından 18 maddelik yeni istek listesi.

**Yapılan:**
- `src` taraması: 212.111 satır (170.071 üretim / 42.040 test).
- Büyük dosya envanteri: 500+ satır **157** dosya, 800+ satır **67**, 1.200+ satır **29**.
- Test sağlığı: **581/587** — 6 test kırmızı ve hepsi son değişikliklerden **önce de** kırıktı.
- `tsc` temiz, `check:arch` 0 ihlal çıktı (bu taban sonradan ratchet olarak sabitlendi).
- Öncelik sırası yazıldı: (1) üç görsel hata, (2) kırmızı testler, (3) büyük dosya bölme, (4) WebGL2 performans katmanı, (5) v1.8 dünya 50m tabanı.
- 18 istek **4 dalgaya** bölündü: **A** (görsel/UX, v1.7.7), **B** (ses-ayar-menü, v1.7.8), **C** (sistem: boğaz, vasallık, devlet kurma, başkent, kredi, formable), **D** (içerik: senaryo, eyalet sayısı).

**Çıktı:** `docs/yol-haritasi-ve-kod-kalitesi-2026-12.md` §1–§11 (canlı belge, her turda büyüyor).

---

## 2. Tur 2 — Görsel katman, dalga A (v1.7.5 → v1.7.9)

Tek PR'da toplandı (#37), çünkü dördü de aynı harita/geometri yüzeyine dokunuyordu.

| Sürüm | Ne yapıldı | Ölçüm / sonuç |
| --- | --- | --- |
| 1.7.5 | Yunanistan ana halkası 10m Natural Earth'e geçti; 55 ada (Girit, Eğriboz, Midilli, Sakız, Rodos…) toprağa bağlandı; 110m'in tek halkada birleştirdiği adaların çift çizilmesi (Girit'te düz kiriş) iki geçişli eşleştirmeyle giderildi | `refinedWorldGeometry.json` 300,4 KB (gzip ~94 kB); dünyada yinelenen ada halkası kalmadı |
| 1.7.6 | AI Ana Ordu (dinamik ordu limiti 1–25, ideal boy 20–80), otomatik birleşme, savaş AI izolasyonu, kalkınma bütçesi, hazine rezervi, nüfus yatırımı, cephe garnizonu | 60 günlük headless simülasyonda dağılma bitti; bina/teknoloji yatırımı ilk kez gerçekleşti |
| 1.7.7 | Kış sisi: tepe saydamlık 0,88 → 0,46, keskin kar sınırı, tanecik dokusu | Harita kışın okunur kaldı |
| 1.7.8 | 2026 GSYH'ları gerçek tablodan tek kuvvet yasasıyla türetildi; sıralama GSYH merkezli oldu | ABD 460 → 740, Çin 601; Türkiye **#11/182**; 1440/1683/1934 ilk üçü değişmedi |
| 1.7.9 | "Ricat Alayı" yığınlarının birleşmeyi kilitlemesi düzeltildi; `npm run fps:probe` ve tick profili eklendi | Dağınık ülke: ordu 25 → 9, isimli yığın 284 → 54; idle **50,5 FPS**, tick ort. 92,6 ms |

**Yan kazanç:** Chromium depoya alındı (`npm run setup:chromium`), `scripts/render-map-preview.ts` ve `scripts/screenshot-gameplay.mjs` eklendi — artık her görsel değişiklik tarayıcıda doğrulanabiliyor.

---

## 3. Tur 3 — Performans ve test borcu (v1.7.10 → v1.7.11)

- **v1.7.10 — AI turlarını günlere yayma (#38).** 182 ülke tek tick'te çalışıyordu (~700 ms takılma). Artık her gün 1/3'ü çalışıyor, kimlik bazlı sabit kova sayesinde her ülke tam 3 günde bir tur alıyor; 60'tan az AI ülkesi olan senaryolarda davranış eskisi gibi.
  → günlük faz p95 **609 → 362 ms**, tick p95 **654 → 398 ms**, en kötü tick **1.012 → 685 ms**.
  → `npx tsx scripts/bench-tick.ts` eklendi (faz bazlı ortalama/p95/maks).
  → Dürüst not: tarayıcı FPS'inde belirgin değişim yok; kare takılması artık motor değil çizim tarafında.
- **test:changed (#39).** Değişen dosyalara bağlı testleri seçip çalıştıran araç: geliştirme döngüsü **6,5 dk → 0,4 sn**. Bundan sonra her turda önce bu, sonra tam paket çalıştırıldı.
- **v1.7.11 — 6 kırmızı test kapandı (#40).** Para basan tazminat (bond bonusu), başka savaştaki işgali geri veren barış, son tick'te takılan zafer ekranı, kurulamayan Büyük Turan Kağanlığı (geçersiz eyalet id'leri), 1.444 senaryosunda ±4 tolerans, filo görünürlük testi.
  → **619/619 yeşil.**

---

## 4. Tur 4 — Arayüz ve diplomasi (v1.7.12 → v1.7.14)

- **v1.7.12 — Medeniyet Avantajları (#41).** Dağınık kart listesi yerine **aile grupları + kademe rayı**; avantajlar hangi aileye ait olduğu ve kaçıncı kademede olduğu üzerinden okunuyor.
- **v1.7.13 — Diplomasi kapasitesi (#42).** Ölçülen sorun: savaşsız 2026 simülasyonunda her ülke herkesle pakt yapıyordu. Yeni kural: ittifak **1–2**, artışı medeniyet puanına bağlı; pakt yağmuru durdu, savaşlar geri geldi.
- **v1.7.14 — Barış ekranı (#43).** Gerçek barış masası anatomisi (barış puanı, talep karoları, kabul/ret eşiği) örnek alınarak yeniden düzenlendi; barış sonrası ateşkes **3 yıl → 2 yıl**.

---

## 5. Tur 5 — Ekonomi ve ölçüm (v1.7.15 → v1.7.16)

- **v1.7.15 — Başlangıç kasası (#44).** 2026 Türkiye 1.955 altınla başlıyordu (aylık net gelirin ~22 katı). Tüm dünyaya aynı ölçekte küçültme: **259 altın (≈3 aylık gelir)**. Birim fiyatlar, maaşlar, inşaat bedelleri değişmedi — ilk 5-6 ayın planlama kararı hâline geldi.
- **v1.7.16 — Savaşta FPS ölçümü (#45).** İlk kez "savaş hâli" ölçüldü: barış ~39 FPS, savaş ~32 FPS (**−%18**). Muharebe işaretlerinin ek maliyeti olmadığı ayrıca doğrulandı (savaş-only koşu −%21,8).
  → `npm run fps:battle` (medyan, `--inject`, `--gate`, rapor JSON) eklendi.
  → Önbellek düzeltmesi: taban harita hash'i savaş skoru her güncellendiğinde değil, yalnızca **savaşan taraflar** değiştiğinde geçersiz oluyor (`computeWarStructureSignature`).
  → **636/636** test.

---

## 6. Tur 6 — Kök neden ve çözüm (v1.7.17)

- CDP `Profiler` ile 10 saniyelik CPU profili alındı (200 µs örnekleme).
  → `computeNavalFleetBlockadedTerritoryIds` aktif sürenin **%31,6**'sı; canvas çizimi değil.
- Neden: her ulusun ekonomi hesabında **128 filo × 3.153 vilayet ≈ 400.000 işlem**, her çiftte `isAtWar`.
- Çözüm: `navalBlockadeIndex.ts` (savaş dışı filolar atlanır + kıyı vilayetleri 4°'lik ızgarada) ve `navalBlockadeMemo.ts` (kimlik memo). Eski fonksiyon **referans uygulama** olarak korundu.
- Doğrulama: `navalBlockadeIndex.test.ts` (5 test) — indeksli sonuç eski sonuçla **birebir aynı**.
- Sonuç: savaş **32,3 → 50,7 FPS**, barış **39,4 → 54,7 FPS**, savaş p95 **150 → 33,3 ms**, >100 ms kare **%10,3 → %0,5**, profilde abluka payı **%31,6 → %0,4**. Test paketi 482 s → 372 s. **641/641** yeşil. → PR #46.

---

## 7. Rakamlarla ilerleme

| Ölçüm | Başlangıç | Şimdi |
| --- | --- | --- |
| Test | 581/587 | **641/641** |
| Sakin harita FPS | ~50,5 (1.7.9) → 39,4 (1.7.16) | **54,7** |
| Savaş FPS | 32,3 (1.7.16) | **50,7** |
| Savaş p95 kare | 150,0 ms | **33,3 ms** |
| Tick p95 | 654 ms | **398 ms** (1.7.10) |
| Tam test paketi süresi | ~482 s | **372 s** |
| Geliştirme döngüsü | 6,5 dk | **0,4 sn** (`test:changed`) |

---

## 8. Kalanlar (yapılmadı — sıradaki adaylar)

**Dalga B — ses/ayar/menü (hiç başlanmadı):** ses efektleri + müzikler, ayarlar ekranı, eski HUD'ların görselleştirilmesi, ana menü değişimi, yeni sefer başlatma ekranı, menülerdeki fazla metinlerin sadeleştirilmesi, ekonomi/nüfus yatırım menülerinin düzenlenmesi, savaş efektleri (kara + donanma görselleştirmesi).

**Dalga C — sistemler (v1.8):** köprüler/boğaz geçiş sistemi, vassallık ve benzeri sistemlerin düzenlenmesi, kendi devletini oluşturma, başkent taşıma, şekillendirilebilir medeniyetlerin genişletilmesi. ~~Kredi alma~~ → **v1.7.18'de yapıldı**.

**Dalga D — içerik (v1.9):** yeni senaryolar, eyalet sayısının artırılması (50m dünya tabanıyla birlikte).

**Performans tarafında kalanlar:** profilde artık `resolveFormableHighlightTerritoryIds` (%1,2) ve `buildPlayerTheaterContext` (%1,2) var — toplam ~%2,4, yani tek başına hissedilir bir kazanç değil. Bir sonraki büyük adım **üretim derlemesinde ölçüm** (dev build'de React'in `addObjectDiffToProperties` maliyeti %4,4 görünüyor, üretimde yok) ve ardından gerekirse WebGL2 çizim katmanı.

**Teknik borç:** 1.200+ satırlık 29 dosyanın mekanik bölünmesi; `check:arch` ratchet'ı bu turda 402 dosya / 166 motor dosyası olarak güncellendi.
