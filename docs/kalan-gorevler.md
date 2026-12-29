# Kalan Görevler (Backlog)

> Kaynak: `docs/denetim-raporu-2026-12-17.md` + `docs/conquerors-kiyaslama-ve-yol-haritasi.md` (12 video / 48 kare incelemesi).
> Son güncelleme: **28 Aralık 2026** — `v1.14.0` (Faz 1, Faz 2 ve Faz 3A/1.5 tamamlandı).

## Kapatılanlar (17–28 Aralık 2026)

| Görev | Kanıt |
|---|---|
| P0-1 Casusluk istihbarat dosyası çökmesi (argüman sırası + `attackers?./defenders?` savunması + dolu filo fikstürü) | PR #60 |
| P0-2 `tsc --noEmit` kırmızısı (8 hata → **0 hata**) | PR #60 |
| P0-3 `nationalFocus` → `activeNationalFocus` (ölü istihbarat canlandı) | PR #60 |
| Araştırma tavanından yatırım (Bilim Akademisi +6, Başkent +5) ve bina (`advancedScienceBuildings×6.5`) payı kaldırıldı — hız/çıktı korundu; İ paneli metinleri senkron | PR #60 |
| Yapısal ekonomi1: sömürge imparatorluk suç sarmalı kırıldı (haftalık huzursuzluk4.2→3.0 + doyum sınırı, suç0.28→0.24 /6.5→5.5, aşırı il1.8→1.5) — Fransa Y1 NET3.810→6.240, Britanya1.380→4.140, Portekiz Y0 −300→−120 | PR #61 |
| Sürüm **1.11.7** bump + changelog (tüm değişiklikler) | PR #62 |
| Müttefik orduları savaşta cephede kalıyor (tahliye istisnası) | PR #62 |
| Barış dock'ında "Bizim Müttefikler" bölümü | PR #62 |
| YZ Komutanı0–4 askerlik mini artıkları da birleştiriyor | PR #62 |
| 6 yıllık baz ölçüm (PR #59 sonrası ekonomi) | `docs/balance-1934-6yil-postnerf.json` |
| P1-1 Yapısal düzeltme sonrası 6 yıllık koşu + §4.6 hedef bandı revizyonu | `docs/balance-1934-6yil-structural.json`, `docs/ekonomi-ve-odak-plani.md` |
| P1-2 Erken oyun negatif bütçeleri, 1934 barış güvenlik kilidi & 4 kademeli zafer puanı | `src/engine/p1BalanceAndPeaceGuardrails.test.ts` |
| P1-3 "Kendi Ülkeni Kur" P2 paketi (P2-6…P2-12) | `src/engine/world/customNationBuilder.test.ts` |
| P1-4 `economySourcesSummary` katsayı senkronizasyonu | `src/engine/core/economySourcesSummary.test.ts` |
| **Faz 1 (`v1.12.0`):** Harita eyalet iç sınırları, kıyı konturu/parlaması, yumuşak kış karı, deniz etiketi sığdırma, ülke seçim kamera odaklaması, haritada kırmızı ikmal kopma hatları | `docs/conquerors-kiyaslama-ve-yol-haritasi.md` |
| **Faz 2 (`v1.13.0`):** Ülke/Eyalet Arama, İstatistik Grafikleri, 28 Kampanya Başarımı, Son Ordu Emrini Geri Alma (Undo), Sentezli Red/Sekme/Başarım SFX, README güncellemesi | `src/engine/faz2QoLAndChronicles.test.ts` |
| **Faz 3A + 1.5 (`v1.14.0`):** Mobil dikey kilit %100 sızma düzeltmesi, yatay telefon modal sıkılaştırma, Teçhizat & Taktik Savaş Devrimi (`0.48x–1.16x`, Zırh/Delme, Hava/AA, Karma Ordu, Dar Cephe Cezası), 5 boyalı görselli Doktrin kartı + 3 saniyede anlaşılır savaş raporu | `src/engine/tacticalCombatEngine.ts`, `src/engine/tacticalCombatEngine.test.ts` |
| **P0-B Hata Kalkanı & Teşhis:** `crashDiagnostics.ts` (kısa hata kodu, son 10 hata tamponu, global `error`/`unhandledrejection`, iOS/Android kota tespiti), `GameErrorBoundary` (`componentDidCatch`, tek tıkla kopyalanabilir rapor, tüm açık modal/seçim sıfırlama, tehlikeli `startNewGame()` kaldırıldı, yatay telefon uyumlu büyük butonlar), `saveManager` kota uyarı takibi | `src/utils/crashDiagnostics.test.ts` (3/3 geçti) |
| **P0-A Yabancı Bildirim Sesleri & Mobil Spam Temizliği:** Yabancı kaynaklı `playDiplomaticAlert()`, `TREATY`, `WAR_DRUM` ve otomatik gazete sesi kaldırıldı (`campaignAndTickSlice`, `dailyDiplomacyAndAiTurnsPhase`, `wartimeTacticalAiPhase`, `dailyWarsSupplyAndEventsPhase`, `multiplayerClient`, `soundEngine` 2sn cooldown); rutin kuşatma/liman/ricat/miras/elçi/yenileme toast spamı filtrelendi; sol üst bayrak sınırı `8→5`; `WorldEventToastStack` `300ms` `setInterval` → tek kesin `setTimeout` | `src/utils/notificationFilter.test.ts` |
| **P0-C Geç Oyun FPS Paketi (4.017 Eyalet):** `siegeProgressionPhase` O(Kuşatma×4.017) topçu dökümhanesi taraması lazy tek-geçiş önbelleğe taşındı + kuşatma düşüşünde 3 tarama 1'e indirildi; `simulationWorkerDeltaSync` `movements` için `RefOrSame` eklendi; **testin yakaladığı hata düzeltildi:** `tickContext.ts` `finalizeTickOutput` sessiz tiklerde boş `movements` için her seferinde yeni `[]` döndürüyordu (`input.movements` referansı korundu); `useSimulationLoop` `STALE` yeniden deneme `16ms→64ms`; `weeklyAiAndAttritionPhase` gereksiz günlük `.sort()` kaldırıldı; `dailyWarsSupplyAndEventsPhase` iki tam tarama birleştirildi *(not: `provinceResourceIconsCanvas` `shadowBlur` tek seferlik offscreen sprite üretiminde olduğu için kare hızına etki etmediğinden korundu)* | `simulationWorkerDeltaSync.test.ts` + `siegeOccupation.test.ts` (6/6 geçti) |
| **P1-UX Arayüz Sadeleştirme (Çekirdek Paket):** Mini harita altındaki 14 etiketsiz ikon **4 hızlı mod (Siyasi/Ekonomi/Savaş/Diplomasi) + etiketli "Diğer" açılır menü** (`MinimapModeStrip.tsx`) yapıldı ve `AoH3Minimap.tsx` küçültüldü; sağ üst uyarı kapsülü **tek "Sıradaki 1 Hamle" butonu + `+N`/Elçi genişletme** (`nextBestMove.ts`, `CompactRightAlertTray.tsx`) düzenine çekildi; Ayarlar → Ekran'a **"Sade Arayüz (Mobil Öncelikli)"** (`simpleHudEnabled`) anahtarı eklendi (`ModernTopHudBar.tsx` ikincil kısayolları gizler) | `src/utils/nextBestMove.test.ts` (2/2 geçti) |
| **P1-MAP Eyalet Sayısı Dengeleme (`4.017 → 3.498`, −519 eyalet / −%12,9):** `balkansExpansionSeeds` 218 mikro eyalet temizlendi (`300_PLG` ve `300_SYR` korundu, Balkanlar `386→169`); `westernEuropeExpansionSeeds` 262 mikro eyalet temizlendi (Büyük 4 `515→254`: FRA 68, DEU 64, ITA 62, ESP 60); `iranExpansionSeeds` 41 tali il temizlendi (İran `106→65`). Türkiye (**81**), Rusya (**194**), ABD (**152**), Çin (**144**), Hindistan (**101**), Brezilya (**77**) korundu; 6 senaryonun tamamı `3.498` eyalet ve **0 eksik kurulabilir devlet ID'si**. *(Test sırasında güncellenen eski sabit beklentiler: `majorPowersExpansionAndScore.test.ts` `>=4000 → [3490,3505]`, `mapAndScenario1440.test.ts` dünya toplamı `[3490,3505]` ve 1444 Balkan/Avrupa dengeli sayıları)* | `mapAndScenario1440` (23/23), `dense3700AndClickAccuracy` (5/5), `majorPowersExpansionAndScore` (3/3), `scenario1683`, `scenarios1512And1876AndAssets`, `worldCoastlineAndIslandsRefiner`, `compile_applet` + `lint_applet` (0 hata) |
| **Toplu Mobil Regresyon Turu (iPhone `844×390` + Dikey `390×844` & Android `915×412`):** 3 gerçek hata yakalandı ve kapatıldı: **(1)** `.aoh3-minimap` `overflow: hidden` yüzünden **"Diğer" 10'lu harita katmanı menüsü kırpılıyor ve tıklanamıyordu** (düzeltildi: `src/index.css` `overflow: visible`, `MinimapModeStrip.tsx` `z-[60]` + alt köşe yuvarlama); **(2)** iPhone `844×390` yeni oyun kurulum sol panelindeki **`Harita \| Liste`** butonları alttan kesiliyordu (düzeltildi: `NewGameSettingsRail.tsx` sabit alt şerit); **(3)** `uiE2EFlows` Flow 23 testi `LandscapeGate` portalını `container` içinde aradığı için kırılıyordu (`document.body` yapıldı; portallı kilit ve `CompactRightAlertTray` doğrulandı). *Küçük açık gözlem: senaryo geçişi anında (2026 seçilirken henüz 1440 haritası çiziliyken) sağ kartta geçici olarak modern portre görünebiliyor; `Yeni Oyun` kartındaki alt yazı `844×390` ana menüde gizleniyor.* | `36/36` çekirdek + `userPolishFixes` (`7/7`) + `tacticalCombatEngine` (`5/5`) + Flow 11/23/24 (`3/3`) + canlı iPhone/Android Playwright (`0` konsol hatası, `0` taşma) + `compile_applet` & `lint_applet` (`0` hata) |

---

## Öncelik 0 (Önce Yapılacak): Bildirim/Ses Temizliği, FPS, Hata Kalkanı & Arayüz Sadeleştirme

> Detaylı gerçek kod denetimi ve dosya/satır referansları: **`docs/mobil-bildirim-fps-ux-denetimi-2026-12-28.md`**

- [x] **P0-A — Yabancı Devlet Bildirim Seslerini Kaldır:** Tamamlandı (`campaignAndTickSlice.ts`, `dailyDiplomacyAndAiTurnsPhase.ts`, `wartimeTacticalAiPhase.ts`, `dailyWarsSupplyAndEventsPhase.ts`, `multiplayerClient.ts`, `soundEngine.ts`). Yalnızca oyuncunun kendi eylemleri ve gerçek savaş ilanı duyulur.
- [x] **P0-A — Mobil Bildirim Spamını Kes (AoH3 Standardı):** Tamamlandı (`notificationFilter.ts`, `AoH3TopLeftFlagNotifications.tsx` max `5` bayrak, `WorldEventToastStack.tsx` tek `setTimeout`). *Not: `DiplomaticAlertRibbon.tsx` canlı arayüzde zaten bağlı değil, yalnızca eski Flow14 testinde kalmış durumda.*
- [x] **P0-B — Hata Kalkanı & Kurtarma Düzeltmesi:** Tamamlandı (`src/utils/crashDiagnostics.ts`, `GameErrorBoundary.tsx`, `src/main.tsx`, `src/services/saveManager.ts`). *Not: `timelapseArchive` kota uyarısı ve Ayarlar → Sorun Bildir içinde son hata kodunu otomatik gösterme ileride eklenebilir.*
- [x] **P0-C — Oyun Uzadıkça FPS Düşüşünü Çöz (4.017 Eyalet):** Çekirdek darboğazlar çözüldü (`siegeProgressionPhase.ts`, `simulationWorkerDeltaSync.ts`, `useSimulationLoop.ts`, `weeklyAiAndAttritionPhase.ts`, `dailyWarsSupplyAndEventsPhase.ts`). *Kalan isteğe bağlı ek kazanım: 10+ HUD bileşeni için paylaşılan `playerTerritoryIndex` ve `P1-MAP` eyalet sayısı dengelemesi.*
- [x] **P1-UX — Arayüz Sadeleştirme (Çekirdek Tamamlandı):**
  - **S1:** Tek bildirim merkezi (sessiz bayraklar + tek Parşömen butonu) — *Tamamlandı (`P0-A`)*.
  - **S2:** 14 harita modu **4 hızlı + etiketli "Diğer"** menü olarak gruplandı (`MinimapModeStrip.tsx`). *Not: alt/sol raydaki `Yatırım` sekmesi mevcut `userPolishFixes.test.tsx` testiyle bağlı olduğundan 6 temiz kapı korundu; çekmece içi "Temel/Uzman" katlama ileride tek tek eklenebilir.*
  - **S3:** Sağ üst kapsül tek sakin **"Sıradaki 1 Hamle"** doğrudan aksiyon butonuna dönüştürüldü (`CompactRightAlertTray.tsx`, `nextBestMove.ts`).
  - **S4:** Ayarlar → Ekran içine **"Sade Arayüz (Mobil Öncelikli)"** (`simpleHudEnabled`) anahtarı eklendi (`ModernTopHudBar.tsx`).
- [x] **P1-MAP — Eyalet Sayısı Dengeleme (Tamamlandı: `4.017 → 3.498`):** 11 Balkan ülkesi `386 → 169`, Batı Avrupa Büyük 4 `515 → 254`, İran `106 → 65`; Türkiye (`81`) ve büyük güçler (`RUS 194, USA 152, CHN 144, IND 101, BRA 77`) korundu; **0** kırık `formableCivilizations` veya senaryo ID'si. *İsteğe bağlı sonraki genişletme: ileride istenirse Hindistan/Endonezya/Brezilya/ABD/Rusya'ya ek stratejik eyalet eklenebilir (`docs/eyalet-sayisi-dengeleme-2026-12-28.md`).*

---

## Sıradaki Ana Yol Haritası (Mobil Öncelikli — Detaylar `docs/conquerors-kiyaslama-ve-yol-haritasi.md` Bölüm 6)

1. **Adım 2:** Ürün bazlı Ticaret (pasta grafiği) + 10 Yıllık İmtiyaz Teklifi + deniz ablukası ticaret kesintisi.
2. **Adım 3 *(Video Keşfi)*:** Haritada fiziksel **Kale/Sur Zinciri** (komşu kaleler arası sur çizgisi) + haritada orduya dokununca hemen açılan **6'lı resimli mini birlik kartı**.
3. **Adım 4:** Mikro-diplomasi (Asker Sınırlaması, Müttefiklik Bozma, İttifaktan Kovma, Askerî Destek, Askerî Üsler) + Casusluk "İsyan Kışkırtma" kilidini dengeleyip açma.
4. **Adım 5 *(Video Keşfi)*:** Tek tıkla Cephe Hattı (Frontline), portreli Amiraller, Süveyş/Kiel/Panama kanal olayları, Mülteci akışı, Kültür Aileleri + Para Birimi + sağ altta **3 satırlık kompakt Canlı Olay Şeridi**.
5. **Adım 6 *(Video Keşfi)*:** Yatay telefonlarda haritayı %90+ açan **Kompakt Tek-Üst-Bar** yerleşimi + 60 FPS **gölgeli 2.5D dönem asker figürleri** + opsiyonel 2.5D başkent siluetleri.
6. **Adım 7 *(Video Keşfi)*:** "Temiz Mat Politik + Keskin Dağ Kabartması" harita stili, senaryo kartlarında **mini dünya haritası önizlemesi & arama**, 4–6 yeni senaryo (1914/1836/1939/1950/1991), Wikidata lider boru hattı ve Topluluk Senaryo Editörü.

---

## P1 — Açık Gözlem

- **"Savaş ortasında ordular eriyor" şikâyeti (beklemede):** Mini artık temizliği düzeldi; büyük ordu erimesi için canlı oyundan ekran görüntüsü/kayıt bekleniyor.

---

## P2 & P3 — Teknik Hijyen & `v2.0` Kalanları

- **i18n taraması:** Kalan ~170 bileşeni İngilizceye tamamla (şu an ~35/204).
- **Ses genişletme:** Müzik kütüphanesi büyütme, konumsal savaş sesi, bildirim/filtre ayarları.
- **Mobil yükleme hızı:** `public/` içindeki ~117 MB görselleri WebP/AVIF + lazy-load ile sıkıştırma + FPS probe CI bağlantısı.
- **Hotseat multiplayer** + **Ülkelere özel kampanya görev zincirleri**.
- **Kod hijyeni:** Kilitli UI modlarını ya tamamla ya temizle; boş `catch` bloklarını sınıflandır; git geçmişini anlamlı commit'lere böl.

### Test borcu (önceden mevcut — baseline `cd2efbc`, düzeltilmedikçe sayılır)
- constructionBatchAndZoom footer `/Altın/`
- Tüm 20 Miras 5-kademe fiyat eğrisi (150-200/450-600/1200-1500/2000/2500) — 24≠20
- Ulusal odak×2 (savaşta bloklama + AI kesintisiz odak)
- Land army base upkeep %15
- Research multiplier labels `sci_2b`
- v1.6.4 Peacetime AI (Danışman/Yatırım)
- Alliance capacity; authoritative server
- uiE2E Flow6/9/13/15 — **Flow9 hızlı kazanç:** `assert.equal(APP_VERSION, '1.11.0')` stale çapayı format kontrolüne çevir.

---

*Bu dosya yaşayan bir backlog'dur: her tamamlanan madde "Kapatılanlar" tablosuna taşınır.*
