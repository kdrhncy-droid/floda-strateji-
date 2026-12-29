# Mobil Bildirim, Yabancı Devlet Sesi, FPS, Hata Kalkanı ve Arayüz Sadeleştirme Denetimi

> Tarih: **28 Aralık 2026** · Sürüm: **`v1.14.0`** · Hedef Platform: **iPhone & Android (yatay telefon)**
> Kapsam: Gerçek kaynak kod taraması (salt okunur denetim — henüz kod değişikliği yapılmadı).

---

## 1. Mobil (iPhone & Android) Bildirim Spamı ve AoH3 Kıyaslı Fazlalık Analizi

### Kök Neden: Üst Üste Binen **13+ Bildirim Yüzeyi** ve Çift/Üçlü Gösterim
Kod tabanında `src/components/hud/` altında aynı anda ekranda yer kaplayan veya aynı olayı tekrar eden çok sayıda uyarı bileşeni tespit edildi:

| Bileşen | Nerede Görünür | Sorun | AoH3 Karşılığı / Karar |
|---|---|---|---|
| `AoH3TopLeftFlagNotifications.tsx` (626 satır) | Sol üst (savaşta `translate-y-[54px]` aşağı kayıyor) | 8'e kadar bayrak balonu; teklif, ilişki düşüşü, savaş gerekçesi | **Kalsın (tek kaynak)** — en fazla 4–5 bayrak, sessiz |
| `DiplomaticAlertRibbon.tsx` (750 satır) | Ekran üst şeridi | **BİREBİR KOPYA!** Aynı `incomingThreats` ve `validOffers` verilerini ikinci kez gösterip odak çalıyor | **KALDIR / BİRLEŞTİR** |
| `WorldEventToastStack.tsx` (366 satır) | Sağ üst / minimap üstü | `toastMessage` + `liveToasts` + gazete rozeti + `setInterval(..., 300)` sürekli zamanlayıcı | **Sadeleştir:** max 2 satır kısa özet, `setInterval` yerine tek `setTimeout` |
| `ImperialParchmentHub.tsx` + `parchmentAlertBuilders.ts` (644 satır) | Parşömen / zil çekmecesi | **21 farklı uyarı türü** üretiyor (bina bitti, miras hazır, reform hazır, danışman eksik, hazine gelişimi, ordu/donanma modernizasyon, dünya haberleri...) — zil rozetini sürekli şişiriyor | **Böl:** Acil/Diplomasi vs. Pasif Öneriler (pasifler rozet sayısını artırmasın!) |
| `CompactRightAlertTray.tsx` (193 satır) + `SmartCoreLoopStrip.tsx` (197 satır) | Sağ üst hap kutu | Araştırma boşta, inşaat boşta, barış hazır, koalisyon tehdidi vb. aynı anda yığılıyor | **Sadeleştir:** Aynı anda en fazla **1** sakin "Sıradaki Hamle" kartı |
| `BlockadeDamageNotice.tsx`, `SupplyOverflowBanner.tsx`, `MissingAdvisorsHudAlert.tsx`, `UnlockNotificationBanner.tsx`, `WarAnnouncementBanner.tsx` | Ekranın çeşitli köşeleri | Mobil yatay ekranda haritayı kapatan tekil afişler | Tek merkezi kompakt bant / parşömen içine taşı |

> **Çift/Üçlü Tekrar Örneği:** Tek bir düşman savaş gerekçesi veya diplomatik teklif aynı anda **(1)** sol üst bayraklarda, **(2)** `DiplomaticAlertRibbon`'da, **(3)** Parşömen zil rozetinde, **(4)** `WorldEventToastStack` toast afişinde ve **(5)** `CompactRightAlertTray`'de görünebiliyor.

### Motor Tarafındaki Toast Spam Kaynakları (`src/engine/tick/` içinde **88 adet `toasts.push`**)
Savaş sırasında telefonda bildirim yağmuruna neden olan başlıca satırlar:
- `src/engine/tick/movement/hostileArrival.ts` (`:314`, `:317`) — her şehir kuşatması başlangıcında toast + `'MARCH'` sesi (`kuşatma başladı! (0/100)`).
- `src/engine/tick/movement/friendlyAndTransitArrival.ts` (`10+` çağrı) — her liman varışı, boğaz engeli, birleşmede toast (`:48`, `:59`, `:93`, `:106`, `:170`, `:195`, `:236`, `:268`, `:324`, `:440`, `:473`, `:504`, `:519`, `:524`, `:543`, `:564`).
- `src/engine/tick/movement/navalAndRetreatArrival.ts` — her ricat rota güncellemesinde toast (`:358` vb.).
- `src/engine/tick/combat/siegeProgressionPhase.ts` (`:326–480`) ve `battleResolutionPhase.ts` (`:115`, `:119`, `:214`, `:218`, `:388`, `:391`, `:395`) — her küçük çarpışma / 100 askerin imhası / kuşatma sonucu.
- `src/engine/tick/combat/wartimeTacticalAiPhase.ts` (`:110`) — YZ Komutanının tüm `playerAlerts` mesajlarını doğrudan toast'a basıyor.
- `src/engine/tick/dailyWarsSupplyAndEventsPhase.ts` (`:264`, `:282`) — ikmal uyarısı her 4–5 günde bir tekrarlanıyor.
- `src/engine/tick/dailyHumanEconomyAndResearchPhase.ts` (`:286`, `:394`) — bina bitişleri ve miras hazır mesajları.
- `src/engine/tick/dailyDiplomacyAndAiTurnsPhase.ts` (`:74–435`) — elçi, ittifak yenileme, geçiş izni, AI askeri yardım bildirimleri.

### AoH3'teki Gibi Kaldırılacak / Kısılacak Fazlalık Bildirimler
- **Ekrandan tamamen kaldırılacak (veya sessiz olay günlüğüne alınacak):** liman varışı, ricat rota güncellemesi, birlik birleşme, kuşatma başladı (0/100), sıradan bina tamamlandı, "hazine gelişimi mümkün", "modernizasyon yapılabilir", "dünya haberi (oyuncu dışı)", YZ askeri yardım ara mesajları.
- **Sadece tek sakin bayrak/rozet olarak kalacak:** gelen diplomatik teklif, düşman savaş gerekçesi, savaş ilanı, barış diktesi, kritik isyan, ikmal hattı kopması.
- **Sadece rozetsiz "Öneriler" sekmesinde duracak:** eksik danışman, miras hazır, reform hazır, kurulabilir devlet, boşta araştırma.

---

## 2. Yabancı Devletlerden Bildirim Gelince Çıkan Sesler (Kaldırılacak Tam Liste)

Bir yabancı devletten teklif, savaş gerekçesi, kriz, elçilik veya YZ haberi geldiğinde çalan **tüm ses tetikleri** tespit edildi:

| Öncelik | Dosya & Satır | Tetiklenen Ses | Ne Zaman Çalar | Yapılacak İşlem |
|---|---|---|---|---|
| **P0** | `src/store/slices/campaignAndTickSlice.ts:188-201` | `sound.playDiplomaticAlert()` (`diplomatic-alert-realistic.mp3`, `volumeScale: 0.85`) | `incomingDiplomaticOffer`, `triggeredCrisis`, `triggeredSuccession`, `triggeredEnemyPeaceDictate`, `enemyWarJustificationAlert`, `warAnnouncements`, `shouldPause` | **Kaldır / varsayılan olarak kapalı** (yalnızca oyuncu isterse Ayarlar'dan açabilsin) |
| **P0** | `src/engine/tick/dailyDiplomacyAndAiTurnsPhase.ts:403` | `ctx.sounds.push('TREATY')` (`treaty-realistic.mp3`, **`highPriority` → müziği kısıyor!**) | AI devletten herhangi bir diplomatik teklif geldiğinde | **Kaldır** (ses sadece oyuncu teklifi *imzaladığında* çalsın) |
| **P0** | `src/engine/tick/combat/wartimeTacticalAiPhase.ts:99` | `ctx.sounds.push('TREATY')` | AI askeri geçiş/destek teklifi yolladığında | **Kaldır** |
| **P0** | `src/engine/tick/dailyDiplomacyAndAiTurnsPhase.ts:221, 225` | `ctx.sounds.push('TREATY')` | AI askeri yardım teklifi / toast geldiğinde | **Kaldır** |
| **P1** | `src/engine/tick/dailyDiplomacyAndAiTurnsPhase.ts:124` | `ctx.sounds.push('TREATY')` | Elçi görevi bittiğinde | **Kaldır** |
| **P1** | `src/engine/tick/dailyDiplomacyAndAiTurnsPhase.ts:343` | `ctx.sounds.push('WAR_DRUM')` | AI savaş gerekçesi başlattığında | **Kaldır** (sadece sessiz bayrak uyarısı çıksın) |
| **P1** | `src/engine/tick/dailyWarsSupplyAndEventsPhase.ts:65, 360, 391, 414` | `ctx.sounds.push('WAR_DRUM')` | Koalisyon, salgın, veraset, kabine krizi | **Sessizleştir veya tek ayar altına al** |
| **P1** | `src/store/slices/campaignAndTickSlice.ts:305, 605` | `sound.playNewspaper()` | Yıllık gazete geldiğinde | **Varsayılan kapalı** |
| **P2** | `src/engine/tick/dailyHumanEconomyAndResearchPhase.ts:225, 397` | `ctx.sounds.push('TREATY')` | Teknoloji veya miras hazır olduğunda | Müziği kısmayan hafif UI sesine çek / kapat |
| **P2** | `src/multiplayer/multiplayerClient.ts:539, 545` | `playDiplomaticAlert()` / `playTreaty()` | Çok oyunculu teklif geldiğinde | Ayarlar anahtarına bağla |
| **P2** | `src/utils/soundEngine.ts:239, 273` | HTML5 Audio fallback (`base.cloneNode(true)`, 8 eşzamanlı kopya) | Arka arkaya çok bildirimde ses üst üste binmesi | Tek kanal + min cooldown (`1.5sn`) ekle |

> **Temel İlke:** `diplomatic-alert-realistic.mp3` ve yabancı devlet kaynaklı `TREATY` (müziği kısan) tetikleri varsayılan olarak **tamamen susturulacak**. Oyuncunun *kendi* yaptığı tıklama/anlaşma/hareket sesleri ise korunacak.

---

## 3. Oyun Uzadıkça FPS Düşme Sebepleri (3.153 Eyalet / 182+ Ülke Ölçeğinde)

Kod taramasında iyi yapılmış optimizasyonlar da var (`worldAtlas` / `baseCanvas` önbelleği, `computeEffectiveMapDpr` mobilde `1.5x` tavanı, `computeMapAnimationFrameIntervalMs` hız bazlı kare sınırı, `newsEvents`'te `.slice(0, 45)` sınırı, AI tur kovalaması). **Buna rağmen oyun uzadıkça FPS'i çökerten gerçek darboğazlar şunlardır:**

1. **`Object.values(ctx.nextTerritories)` fırtınası (41 ayrı nokta — 3.153 eyalet × her gün):**
   - `src/engine/tick/combat/siegeProgressionPhase.ts:213` — **O(Kuşatma × 3.153)!** Aktif kuşatma sayısı arttıkça (geç oyun dünya savaşı = 40+ kuşatma), *her kuşatma için* 3.153 eyalet baştan taranıp `artilleryFoundry` toplanıyor! Savaş uzadıkça tek başına yüz binlerce gereksiz iterasyon demek.
   - `siegeProgressionPhase.ts:331, 366, 489` — her şehir düşüşünde 3.153 eyalet tekrar taranıyor.
   - `dailyWarsSupplyAndEventsPhase.ts:76, 207, 225` ve `dailyProvinceQueuesPhase.ts:41, 366` ve `regimentRecoveryPhase.ts:85` — her gün aynı 3.153 eyalet tekrar tekrar diziye çevriliyor.
   - `src/engine/ai/aiPeaceSettlements.ts:149, 152, 190, 664, 666, 686, 772` — barış değerlendirmelerinde tekrar tekrar tam tarama.
   - **Çözüm:** `TickContext` başında **tek bir geçişte** `ownerStats` / `ownedByOwner` / `foundryCountByOwner` / `hasAnyStationed` haritasını üret, tüm fazlar onu kullansın (O(N²) → O(N)).

2. **Worker Delta Sync'te %45 eşiği aşılınca FULL 3.153 eyalet kopyalama (`src/workers/simulationWorkerDeltaSync.ts:103, 122, 134, 368`):**
   - Geç oyunda çok sayıda eyaletin garnizon/huzursuzluk/ikmal/savaş değeri aynı gün değişince `patchCount > 0.45 * 3153` oluyor ve `encodeRecordDelta` **`FULL`** moda düşüp **tüm 3.153 eyalet nesnesini** worker↔ana thread arasında `structuredClone` ile serileştiriyor.
   - Ayrıca `movements` (`:368`) her tick **ref kontrolü bile olmadan** tüm liste olarak gönderiliyor (dünya savaşında yüzlerce ordu hareketi!).
   - **Çözüm:** Eyaletlerden statik/değişmeyen alanları ayır; `movements` için `encodeRef` ekle; haftalık/günlük toplu yazımlarda gerçekten değişmeyen nesnelere yeni referans üretme (`writeTerritory` öncesi eşitlik kontrolü).

3. **Geç oyunda büyüyen `wars`, `movements`, `battles`, `stationedArmies` ve React HUD taramaları:**
   - `PlayingHudOverlayLayer` altındaki **10+ HUD bileşeni** (`Hoi4MilitaryPanel`, `Hoi4ConstructionPanel`, `Hoi4EconomyPanel`, `Hoi4DiplomacyPanel`, `ModernTacticalOutliner`, `AoH3OutlinerWidget`, `ActiveBattleList`, `ProductionQueueHudWidget`, `AoH3TopLeftFlagNotifications`, `parchmentAlertBuilders.ts:568`) her render/tick değişiminde `Object.values(territories)` ile 3.153 eyaleti ayrı ayrı tarıyor!
   - **Çözüm:** `campaignAndTickSlice` veya paylaşılan memoized selector ile tek bir `playerTerritoryIndex` üret (oyuncu eyaletleri + aktif kuşatma/savaş id listesi); HUD bileşenleri 3.153 yerine sadece oyuncunun eyaletlerini tarasın.

4. **Her tick koşulsuz `evaluateCampaignOutcome` + `Object.values(ctx.nextNations)` (`campaignAndTickSlice.ts:209`):**
   - 5x hızda ve dünya genelinde 180+ devlet hayattayken her gün hem ana thread'de hem worker'da tam taramalar + `dailyDiplomacyAndAiTurnsPhase.ts:290` AI turu + `weeklyAiAndAttritionPhase.ts:134` günlük 182 ülke ekonomi hesabı birikiyor.
   - `weeklyAiAndAttritionPhase.ts:447` her tick `Object.keys(ctx.nextNations).sort()` çalıştırıyor (gereksiz sıralama).

5. **Mobil UI zamanlayıcısı ve Canvas katmanı:**
   - `WorldEventToastStack.tsx:159` — toast varken sürekli `300ms` `setInterval` (React state yeniden çizimi).
   - `src/map/labels/provinceResourceIconsCanvas.ts:20, 546` — kalan 2 `ctx.shadowBlur = 4` çağrısı (mobilde GPU/CPU yavaşlatan efekt).
   - **Aynı anda çalışan 2+ `buildImperialParchmentAlerts` / `computeSmartCoreLoopAlerts`:** her tick değişiminde 21 kontrol birden hesaplanıyor; `tick % 3 === 0` veya sadece ilgili veri değişince hesaplanmalı.

6. **`useSimulationLoop.ts:115-119` (`STALE` döngüsü):**
   - Oyuncu savaşta hızlı komut verirken worker tick'i `STALE` dönerse **16ms sonra** hemen yeni tick deniyor; telefonda hızlı dokunmalarda üst üste worker yeniden senkronizasyonu CPU'yu ısıtıp FPS düşürebiliyor. (`16ms` → `64ms` + debounce).

---

## 4. Olası Error / Çökme Noktaları ve Kurtarma Planı

Gerçek kodda yakalanan somut hata ve kurtarma zafiyetleri:

1. **`src/components/GameErrorBoundary.tsx` yetersiz kurtarma & veri kaybı riski:**
   - `:49` — **"Ana Menüye Dön" butonu `st.startNewGame()` çağırıyor!** Mevcut seferin üzerine gereksiz ağır dünya yeniden kurulumu çalıştırıyor ve menüye dönerken ikinci bir çökme/kilitlenme yaratabiliyor.
   - `:25-39` — **"Seferi Onar ve Devam Et" butonu**, çökmeye sebep olabilecek seçili/açık UI durumlarını temizlemiyor (`inspectedNationId`, `activeWarModalId`, `selectedTerritoryId`, `showParchmentHub`, `activeDiplomaticOffer`, `pendingCrisis`). Bu yüzden aynı modal/ülke tekrar render edilip **tekrar error** verebilir!
   - **Hata kaydı yok:** `componentDidCatch` uygulanmadığı için hata stack'i ve hangi sekme/modal açıkken çöktüğü kaydedilmiyor (`sessionStorage`'da son 1 hata kaydı + kopyalanabilir kısa hata kodu olmalı).

2. **`src/services/saveManager.ts` ve `src/services/timelapseArchive.ts` sessiz `catch {}` blokları:**
   - 20'den fazla boş `catch {}` / `.catch(() => {})` var. Mobilde `localStorage` **5 MB kotası** dolduğunda (`QuotaExceededError`) veya IndexedDB yazması reddedildiğinde kullanıcıya hiçbir uyarı verilmeden kayıt sessizce başarısız olabiliyor; bozuk/yarım kayıt sonraki açılışta JSON veya veri uyuşmazlığı hatası doğurabiliyor.

3. **`src/workers/simulationWorkerClient.ts:57-78` (Worker hata ve bellek sınırı):**
   - `worker.onerror` durumunda sessizce `workerUnavailable = true` yapıp tüm yükü **ana thread'e (`computeGameTick`)** yıkıyor! Telefonda bu andan sonra oyun donma/FPS çakılması + bellek taşması (iOS Safari tab crash!) yaşayabilir.
   - `decodeWorkerTickOutput` (`:58-65`) hata verirse sadece `mainSyncSnapshot = {}` sıfırlıyor, ama `pending.input` üzerinde yine ana thread'de `computeGameTick` koşuyor (çift maliyet).

4. **`localStorage` & `JSON.parse` korumaları ve iOS Safari bellek baskısı:**
   - `ModernTacticalOutliner.tsx:97`, `AoH3TopLeftFlagNotifications.tsx:123`, `ModManagerView.tsx:53` gibi yerlerde şema doğrulaması (shape check) eksikse bozuk veri UI render sırasında `TypeError: Cannot read properties of undefined` fırlatabilir.
   - `public/` içindeki ~117 MB büyük görsellerin mobil Safari'de bellek baskısı yaratma riski (lazy-load + WebP/AVIF sıkıştırma backlog'da zaten mevcut, önceliklendirilmeli).

5. **Güvenli Çökme Kalkanı Önerisi (uygulanacak):**
   - `GameErrorBoundary`: `componentDidCatch` ile son hatayı (`message`, `stack` ilk 5 satır, `activeTab`, `openModal`, `tick`, `version`) `sessionStorage`'a yaz + ekranda **"Hata Detayını Kopyala"** + güvenli **"Otomatik Kayıttan Dön"** + `startNewGame()` çağırmayan **"Ana Menü"** butonları.
   - Küresel `window.addEventListener('error' | 'unhandledrejection')` dinleyicisi (son 10 hatayı bellekte tut, kullanıcı Ayarlar → Sorun Bildir'de tek tıkla kopyalasın).
   - `saveManager` için kota doluluk uyarısı ve `timelapse` arşivine kayıt sınırı.

---

## 5. Profesyonel Arayüz Sadeleştirme Planı ("Oyuncu Ne Yapacağını Şaşırıyor")

### Mevcut Karmaşanın Sayısal Kanıtı
- `src/components/modals/`: **78 `.tsx` dosyası**
- `src/components/drawers/`: **47 `.tsx` dosyası**
- `src/components/hud/`: **64 `.tsx` dosyası**
- `ModernTopHudBar.tsx`: **14 ayrı buton**, `MapModePillBar.tsx`: **18 harita modu butonu**, `AoH3TopMenu.tsx`: **5 buton**, `ModernLeftCommandRail.tsx`: **6 ana sekme** (ekranda üst bar + alt/sol bar + bayraklar + toast + sağ üst kutu + outliner + minimap + harita modları).
- `parchmentAlertBuilders.ts`: **21 ayrı uyarı/öneri türü**.
- Yeni veya geri dönen oyuncu ilk 10 saniyede **"şimdi nereye tıklamalıyım?"** sorusuyla karşılaşıyor.

### 4 Fazlı Profesyonel Sadeleştirme Mimarisi (Progressive Disclosure)

#### Faz S1 — "Gürültüyü Sustur" (1. Öncelik, Hızlı Kazanım)
1. **Tek Bildirim Sistemi:** `DiplomaticAlertRibbon` kaldırılacak; tek kaynak **sol üstteki AoH3 bayrakları (en fazla 4–5 bayrak)** + **tek Parşömen butonu (sadece gerçekten acil öğeler kırmızı rozet üretir)**.
2. **Yabancı Devlet Seslerini Kapat:** `playDiplomaticAlert()` ve yabancı kaynaklı `TREATY`/`WAR_DRUM` tetikleri varsayılan kapalı (Ayarlar → Ses'te isteğe bağlı anahtar).
3. **Toast Diyete Girsin:** 88 `toasts.push` noktasının sadece **kritik 15'i** ekrana düşecek; kalanı sessiz "Günlük/Gazete" sekmesinde birikecek.

#### Faz S2 — "5 Ana Kapı" ve Akıllı Katlama (Mobil Ergonomi)
1. **Ekranda en fazla 5 temiz çekmece:** `Askerî` · `Ekonomi` · `Diplomasi` · `Teknoloji` · `Devlet`.
   - `Yatırım` ve `İnşaat` **Ekonomi** altında 2 temiz sekme olarak birleşebilir veya **6. buton** yerine alt sekme yapılabilir (yatay telefonda büyük dokunma alanları!).
2. **Her çekmecede "Temel / Uzman" ayrımı:**
   - **Temel görünüm (varsayılan):** oyuncunun zamanının %85'inde kullandığı 3–4 büyük, görselli kart.
   - **Uzman / Gelişmiş (katlı bölüm):** kredi notu, detaylı gümrük/enflasyon kırılımı, mikroyönetim ayarları, casusluk ince ayarları.
3. **18 Harita Modunu grupla:** En sık kullanılan **4 hızlı mod** (Siyasi, Askerî/İkmal, Ekonomi, Diplomasi) açıkta; kalan 14 mod `"Diğer +"` altında.

#### Faz S3 — "Sıradaki En İyi 1 Hamle" (Karar Felcini Çöz)
- Şu an 21 uyarı ve 5 ayrı kutu oyuncuya aynı anda *"onu yap, bunu yap, şuna bak"* diye bağırıyor.
- Yerine tek sakin **1 satırlık "Sıradaki Adım" hap kartı** (öncelik sırası):
  1. Savaşta isen ve barış skoru ≥ %80 → `Barış Masasını Aç`
  2. İkmal hattı koptuysa → `Cepheye Odaklan`
  3. Teknoloji boşta → `Araştırma Seç`
  4. Ulusal odak boşta → `Odak Seç`
  5. Hiçbiri yoksa → **kart tamamen gizlenir, harita tertemiz kalır.**

#### Faz S4 — Kademeli Açılım (İlk 30 Dakika / İlk 5 Yıl) + Basit/Tam Mod
- **Yeni Oyuncu için "Kademeli Başlangıç" (isteğe bağlı varsayılan açık):** İlk dakikalarda sadece **Harita, Ordu, İnşaat, Diplomasi, Hız** aktif görünür; *Mirasa, Konsey/Danışmanlara, Kurulabilir Devletlere, Casusluğa* oyuncu ilgili kilometre taşına gelince yumuşak bir tanıtım kartıyla dikkat çekilir.
- **Basit HUD / Tam HUD anahtarı:** Yeni/mobil oyuncu "Sade Arayüz" ile tertemiz %90+ harita görür; deneyimli oyuncu tek tıkla tüm ileri panelleri açar.
- **Açılışta Tek Hedef Kartı:** Ülke seçip başlayınca ortada 3 maddelik kısa **"İlk 3 Adım"** kartı (1. Bir araştırma seç, 2. Sınırına ordu topla, 3. İlk binanı kur) — her adım yapılınca yeşil tik alır ve kaybolur.

---

## 6. Önerilen Uygulama Sırası (Sürüm Planı)

| Paket | Tahmini Etki | Kapsam |
|---|---|---|
| **P0-A: Ses + Bildirim Temizliği** | Spam ve rahatsız edici ses **%80 azalır** | Yabancı bildirim seslerini sustur, `DiplomaticAlertRibbon` kaldır, `toasts.push` filtrele, `parchmentAlertBuilders` pasif rozetleri kapat |
| **P0-B: Hata Kalkanı & Teşhis** | Tekrar eden error ve veri kaybı biter | `GameErrorBoundary` tam sıfırlama + `startNewGame()` kaldırma + `componentDidCatch` hata kaydı + `saveManager` kota uyarısı |
| **P0-C: Geç Oyun FPS Paketi** | Uzun savaşlarda ciddi FPS artışı | `siegeProgressionPhase:213` O(N²) kaldır, `TickContext` tek-geçiş önbellekleri, worker `movements` `encodeRef`, `STALE` backoff 16→64ms, `shadowBlur` temizliği |
| **P1-UX: Arayüz Sadeleştirme (S2–S4)** | Oyuncu ne yapacağını hemen anlar | 5 Ana Kapı + Temel/Uzman katlama, 18→4+Diğer harita modu, tek "Sıradaki 1 Hamle" kartı, Sade/Tam HUD anahtarı |
