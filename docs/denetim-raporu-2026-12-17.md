# FLODA: Çağların Hükümdarı — Kapsamlı Denetim Raporu

**Tarih:** 17 Aralık 2026
**İncelenen sürüm:** `v1.11.6` (son push: `cd2efbc "K"`, dal `arena/62822237-floda-strateji`, main ile aynı)
**Yöntem:** Tüm kaynak okundu (627 kaynak dosya, ~300.000 satır,167 test dosyası/946 test), tip kontrolü çalıştırıldı, **testler kullanıcı isteği üzerine çalıştırılmadı**. Bulgular dosya/satır kanıtıyla verilmiştir.

---

# ÖZET PUAN: 7.4 / 10

| Alan | Puan | Tek cümlelik gerekçe |
|---|---:|---|
| Kod mühendisliği | **8.0** |0 TODO,0 console.log,2 `as any`,167 test dosyası; ama `npm run lint` kırmızı. |
| Mimari | **9.0** | Saf motor + worker + delta sync + dilimli store; döngüsel bağımlılık0. |
| İçerik / kapsam | **8.5** |3 senaryo,4017 eyalet,96 teknoloji,odaklar, miras, casusluk, nükleer, koloni, donanma. |
| Oynanış / eğlence | **7.5** | Çok derin; fakat denge hedefi doğrulanmamış, geç oyun şişebiliyor. |
| Denge / zorluk | **6.0** | Kendi belgesi "hedef eğri geçmedi" diyor;6 yılda ABD66.870/ay snowball kanıtı. |
| Grafik / sanat | **8.0** | Yağlıboya portreler,2800 satırlık canvas bayrak motoru, tutarlı obsidian-altın tema. |
| Performans / FPS | **7.5*** | Mimari çok iyi (worker, önbellek, LOD); *ölçüm artifacts'ı yok, sayısal FPS doğrulanamadı. |
| Ses | **7.0** |19 SFX +6 müzik +4 otobüs + ducking; "geçersiz/hata" sesi yok, müzik çeşidi az. |
| Anlaşılırlık / UX | **7.0** |8 adımlı ödüllü rehber var; ama55 modal yoğunluğu ve i18n yarım. |
| Kararlılık / bug | **5.5** | Kanıtlı P0 çökme (casusluk) + tip kontrolü kapısı kırmızı. |

**Eğlence tarafı tek cümle:** Derinlik olarak Türkiye'de yapılmış en ciddi tarayıcı grand-strategy'si; bir oyuncu ilk saatlerde "acaba ne yapmalıyım" yerine "şunu da yapayım" diyecek kadar çok katmanlı — ama dengesi kanıtlanmamış olduğu için "adil mi" sorusu açık.

---

# BÖLÜM 1 — BULUNAN HATALAR (kritikten küçüğe)

## P0-1 — Casusluk istihbarat paneli oyunu çökertiyor (KANITLI ZİNCİR)

**Etki:** Oyuncu diplomasi ekranında bir ülkeye casus gönderdiğinde, casus ilerlemesi ~4 oyun gününde25'e ulaştığında (başlangıç10, günlük +4.5 → `SPY_DAILY_PROGRESS_GAIN`), **İstihbarat dosyası hesaplanırken `TypeError` fırlatır ve `GameErrorBoundary` devreye girer** — yani casusluk paneli oyunu hata ekranına düşürür.

**Zincir (kanıt):**

1. `src/components/modals/diplomacy/NationSpyIntelSection.tsx:51` → `buildTargetNationIntelDossier({ ..., wars, navalFleets, ... })` çağırır. (Bu bölüm `NationOverviewTab.tsx:1093` üzerinden doğrudan kullanıcı erişiminde.)
2. `src/engine/espionageIntelEngine.ts:241-248`:
   ```ts
   const econ = calculateNationEconomy(
     targetNation, territories, nations, relations,
     wars,        // ← ActiveWar[], ama burada `activeMovements: ArmyMovement[]` parametresi var
     navalFleets, // ← NavalFleet[], ama burada `wars: ActiveWar[]` parametresi var
     gameMode
   );
   ```
   İmza: `simulationEngine.ts:443-450` → `(nation, territories, nations, relations, activeMovements, wars, gameMode, ...)`. **5. ve6. argüman yer değiştirmiş.**
3. İçeride `straitsAndTradeEngine.ts:518` → `evaluateActiveStraits(territories, wars=**navalFleets**)`.
4. `straitsAndTradeEngine.ts:425-432`:2 kıyı sahipli her boğaz için `isAtWar(navalFleets, a, b)` çağrılır. İngiltere Kanalı `shoreIds: ['826','250']` (straitsAndTradeEngine.ts:198) — Britanya + Fransa başlangıçta **farklı sahipler**, yani döngü her senaryoda çalışır.
5. `diplomacyHelpers.ts:435-439` → `isAtWar` içinde `w.attackers.includes(...)` — **`NavalFleet` tipinde `attackers` alanı yok** (`types/game.ts:200-220`) → `Cannot read properties of undefined (reading 'includes')`.
6. `navalFleets` her senaryoda başlangıçta boştur **değildir**: `navalFleetEngine.ts:674-686` →4+ il sahibi her kıyı devletine bile2 gemi verir.

**Yedek çökme yolu:** `straitsAndTradeEngine.ts:543` → `wars.filter((w) => w.attackers.includes(nationId))` — hedef ülke bir boğazı tolere ediyorsa (ör. Bizans/İspanya/Danimarka) yine aynı çökme.

**Neden testler yakalamadı:** `espionageIntelEngine.test.ts:130-131` → `wars: [], navalFleets: []` ile çağrılıyor; boş diziyle `find` predicate'i hiç çalışmıyor, çökme olmuyor. Yani test **fikstürü hatayı gizliyor.**

**Önerilen düzeltme:**
```ts
const econ = calculateNationEconomy(
  targetNation, territories, nations, relations,
  [],            // activeMovements: casusluk ekranında hareket verisi yok
  wars,          // wars artık doğru yerde
  gameMode,
  [],            // seaArmies (dossier'da yok)
  { navalFleets } // options.navalFleets → abluka hesabı doğru çalışır
);
```
+ `isAtWar`'a savunmacı `w.attackers?.includes(...)` eklenmeli (tip dışı nesneler için kalkan).
+ Aynı hataya karşı regresyon testi: **dolu** `navalFleets` +2 sahipli boğaz ile dossier.

## P0-2 — `npm run lint` ana dalda kırmızı (kalite kapısı ölü)

`npx tsc --noEmit` → **8 hata, hepsi casusluk dosyalarında** (exit=1):
- `espionageIntelEngine.ts(242)` → `ActiveWar[]`, `ArmyMovement[]`'a atanamıyor (P0-1'in tip kanıtı).
- `espionageIntelEngine.ts(262-271)` → `nationalFocus` `Nation` tipinde yok (aşağıda P1-3).
- `espionageIntelEngine.test.ts(27)` → `budget.administration` artık geçerli değil (doğru alan: `economy/welfare`).
- `espionageIntelEngine.test.ts(47)` → `terrain: 'PLAINS'` artık geçerli `TerrainType` değil.

**Sonuç:** `npm run lint` (tsc + döngüsel bağımlılık) hiç geçemiyor → bundan sonra **her yeni tip hatası sessizce birikecek.** `vite build` typecheck yapmadığı için hatalı kod üretime gidiyor.

## P1-3 — Casusluk "aktif ulusal odak" istihbaratı ölü kod

`espionageIntelEngine.ts:262-271` → `targetNation.nationalFocus.activeFocusId / totalDays / progressDays` okuyor. Oysa gerçek alan `types/economy.ts:95` → **`activeNationalFocus`** (`focusId`, `durationDays`, `progressDays` — `nationalFocusEngine.ts:240-246`). Alan adları bambaşka.

**Etki:** Çalışma zamanında `targetNation.nationalFocus` daima `undefined` → blok hiç çalışmıyor → casus dosyasında `activeFocusTitle`/`activeFocusProgressPct` **her zaman null**. Yani "Seviye1 ekonomi + odak" istihbaratının yarısı hiç gösterilmiyor. Çökmez (optional chaining ilk erişimde), ama özellik fiilen yok.

**Düzeltme:** `targetNation.activeNationalFocus?.focusId`, katalogda `findNationalFocusDef` ile arama, ilerleme `progressDays / durationDays`.

## P1-4 — Denge hedefi kendi belgelerinde "geçmedi" olarak kayıtlı

`docs/ekonomi-ve-odak-plani.md` (§1.9, §4.6, §8):
- **Kabul kriteri:** Y0 oyuncu2.500–3.500/ay, Y6 medyan5.000–7.000/ay, Y6 oyuncu25.000–35.000/ay.
- **Gerçek:** Y0 Türkiye9.750, medyan5.190 (ikisi de bandın üstü). Y6 medyan17.250. **ABD Y6:66.870/ay, Japonya50.100, Almanya39.360** — yani6 yıl sonra bile net snowball.
- Pasif oyuncu testinde Türkiye: Y4→80 il, Y5→28 il, Y6→**0 il (elendi)**, kasa430.493 iken gelir0.
-1934 başlangıcında Fransa **−4.710/ay**, Britanya **−10.740/ay**, Portekiz −3.340/ay (devletler negatif bütçeyle açılıyor).
- `changelog1.11.2` "artık aşırı gelirle rakipsizleşmez" diyor, belge "hedef geçmedi" diyor — **iki kayıt birbiriyle çelişiyor; sonradan yapılan kapların (+%85 bina GSYH tavanı, tech soft-cap1.65/2.55, overextension ölçekleme) sonrası yeniden ölçüm belgede yok.**

## P1-5 — Erken snowball & geç denge korumaları doğrulanmamış

Mevcut korumalar kodda var: `economyBalanceConstants.ts` (empire scale, soft1.65/hard2.55 cap, overextension1.8/il), `campaignDifficulty.ts` (AI çarpanları), changelog1.11.4 "kartopu koruması". Ancak:
-6 yıllık simülasyonda medyan5.190→17.250 (3.3×) — erken/orta oyun gelir eğrisi hâlâ dik.
- Zor/Efsanevi'de AI'a "12 ilden sonra durmama + haftalık yatırım" verilmiş → **oyuncu lehine snowball yerine AI lehine sürekli baskı** riski; Efsanevi'de oyuncu erken yenilip yeniden denemeli hissi zayıflanabilir.

## P2-6 — "Kendi Ülkeni Kur": `extraTechCount` ölü parametre

`customNationBuilder.ts:339` → `techTree.slice(0, Math.max(2, cls.extraTechCount))`. Sınıfların `extraTechCount` değerleri1 (BALANCED/MILITARY/TRADE/NAVAL) ve2 (SCIENCE) → `max(2,·)` yüzünden **hepsi2 teknoloji**. Yani:
- BALANCED rozeti "+1 Başlangıç Teknolojisi" diyor ama2 alıyor.
- SCIENCE "+2" diyor ve2 alıyor — **+1 vs +2 farkı hiçbir zaman gerçekleşmiyor.**
- Test (`customNationBuilder.test.ts`) yalnız `>=2` kontrolü yaptığı için yakalamıyor.

## P2-7 — "Kendi Ülkeni Kur": ordu önizlemesi gerçek toplamı göstermiyor

`customNationBuilder.ts:316-320`: başkent **tam** `startingArmy` garnizonu alır, diğer her il `max(1200, startingArmy/(n*2))` alır. Toplam garnizon önizlemenin **%130–150'i** (n=3→%133, n=5→%140–150). Paneldeki "Ordu" kutusu yanıltıcı düşük.

## P2-8 — "Kendi Ülkeni Kur":0 ilde "Oyna" sessiz fallback

`NewGameMapSetupOverlay.tsx:506-511` → alt bar "Oyna" butonu her zaman açık. `campaignAndTickSlice.ts:738` → `if (isCustomNationPickerActive && provinceIds.length > 0)` şartı sağlanmıyorsa **picker sessizce kapanır** (`isCustomNationPickerActive: false`) ve oyuncu seçtiği normal ulusla başlar. Panel içi buton doğru şekilde `disabled` (`Önce Haritadan Toprak Seç`) ama alt bardaki "Oyna" değil → kullanıcı "ülkemi kuruyorum" derken başka bir ülkeyle başlayabilir.

## P2-9 — "Kendi Ülkeni Kur": etiket mikro-tutarsızlığı

- `customNationSlice.ts:28-31` → picker açılışında0 il ise "Haritadan eyalet seçin".
- `customNationSlice.ts:46-48` (isim değişikliğinde) ve `:66` (son il kaldırıldığında) → her koşulda **"X (0 il)"** yazıyor.
Yani ismi yazdığınızda veya son ili sildiğinizde etiket "Yeni İmparatorluk (0 il)" oluyor; açılış metniyle tutarsız.

## P2-10 — "Kendi Ülkeni Kur": komşuluk/erişilebilirlik kısıtı yok

`toggleCustomNationProvince` herhangi bir ili ekleyebiliyor — Ankara + Amazon + Avustralya gibi **kopuk parçalar** seçilebiliyor; oyun bunu kabul ediyor (coreOwnerId her ilde custom). Tasarım tercihi olabilir ama sınır görünümü ve "mantıklı devlet" hissini bozuyor; en azından panelde uyarı/opsiyonel "komşu il" modu düşünülmeli.

## P2-11 — "Kendi Ülkeni Kur": ilhak edilen uluslar sıfır ilişkiyle başlıyor

`applyCustomNationToWorldBundle` toprakları savaşsız alıyor, `relations`'a hiçbir kayıt yazılmıyor → Bizans'ın başkenti elinizdeyken ilişki **0 (nötr)**. `getOrCreateRelation` güvenli olduğu için çökmez, ama adalet/düşmanlık hissi yok. İlhak edilen her ulus için başlangıç ilişkisi (ör. −40) önerilir.

## P2-12 — "Kendi Ülkeni Kur": draft muhtemelen kalıcı değil

`customNationDraft` zustand diliminde; persist yapılandırmasında görünmüyor → sayfa yenilenince seçimlerin (bayrak, renkler, il listesi) sıfırlanması muhtemel. Kayıt (save) tarafı etkilenmiyor çünkü draft yalnız başlangıç ekranı durumu.

## P3-13 — README sürümü güncel değil

`README.md:4` → "Güncel Sürüm: `v1.9.0`" ama `APP_VERSION = '1.11.6'`. İlk izlenimde yanlış sürüm sinyali.

## P3-14 — Git geçmişi tek commit ("K")

`git log | wc -l` → **1**.300.000 satır tek commit'te: blame, hata ayıklama, kademeli inceleme, geri alma yok. Proje hijyeni açısından ciddi eksik.

## P3-15 —98 boş `catch {}`

Toplam98 `catch { }` (test hariç). Hataları yutuyor; özellikle ağ/PWA/save yollarında sessiz başarısızlık riski. En azından `console.warn` (veya merkezi logger) önerilir.

## P3-16 — i18n yarım:204 bileşenden yalnız35'i çevrili

`translations.ts`542 anahtar var; ama `CustomNationCreatorPanel`, `DiplomacyDrawer`, `EconomyDrawer`, `ConstructionDrawer`, `CrisisAndNewsModal`… gibi onlarca dosyada **hardcoded Türkçe**. İngilizce dil seçildiğinde oyun yarım Türkçe görünür.

## P3-17 — "Geçersiz/Hata" sesi yok

`SFX_PATHS` (soundEngine.ts:7-27) → click/select/march/build/recruit/treaty/coin/battleClash/siegeFall/victory/defeat/warDrum/warHorn/artillery/decree/diplomaticAlert/navalHorn/newspaper/research. **Deny/error/uyarı sesi yok** — yetersiz altın, geçersiz tıklama, kilitli buton sessiz. Oyuncuya "olmadı" geri bildirimi görsel metinle sınırlı.

## P3-18 — Zafer eşiği çok yüksek, ara hedef yok

`campaignOutcome.ts:55` → tüm eyaletlerin **%45'i** elde edilince VICTORY.4017 ilden ~1808 il;1341 ilden ~604 il. Pratikte çoğu oyuncu zafer ekranını **hiç görmeyecek**; arada "kısmi zafer/hükümet hedefi" yok. `dismissedVictoryBanner` sonrası bir daha da çıkmıyor.

## P3-19 — Mikro notlar

- `CustomNationCreatorPanel`'de select değişiklikleri (desen/arma/din/kültür) ses çalmıyor; butonlar çalıyor → küçük tutarsızlık.
- `campaignAndTickSlice.ts` `startNewGame` içinde `currentPlayerNation` bloğu yanlış girintide (kozmetik kod kalitesi).
- `metadata.json` "MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API" diyor — Gemini diplomasi kontrolcüsü var (`server/geminiDiplomacyController.ts`); API anahtarı/ücret bağımlılığı olduğu için çevrimdışı/PWA vaadiyle birlikte net iletişim gerekir.
- `docs/ekonomi-ve-odak-plani.md` "Siyasi güç (PP), continuous focus ve multiplayer yok" diyor; multiplayer aslında var (`src/multiplayer`, `server/multiplayer`) → doküman bayat.
- Casuslukla isyan kışkırtma **kapalı** (`rebellionEngine.ts:17 INCITE_REBELLION_ENABLED = false`) — roadmap'te de "şimdilik kapalı" yazıyor; özellik yarım.
- UI modları (eski arayüz varyantları)1.11.2'de "geçici olarak devre dışı" — o yarım kalmış iş de duruyor.

---

# BÖLÜM 2 — İYİ YANLAR (kanıtlı)

1. **Mimari olgunluk:** `src/engine/` saf TS, UI katmanına bağımlı değil; döngüsel bağımlılık denetimi script'i var; `0` console.log, `2` `as any`, `3` non-null assertion —300K satır için temiz.
2. **Test altyapısı:**167 test dosyası, ~946 test; uzun simülasyon testleri (`scenario1934LongSim`2557 gün), stres testleri, React19 E2E (12 spec), offline PWA E2E, worker delta-sync testleri.
3. **Simülasyon performans tasarımı:** Ayrı worker'lar (`simulation.worker`, `world.builder`),1.11.5'te tam eyalet kopyası yerine **yama (delta) aktarımı**, odak kataloğu önbelleği, değişmeyen tiklerde arayüz önbelleklerinin korunması.
4. **Harita render zinciri:** d3-geo + spatial index + hazır bayrak/kalkan blit'i + throttled etiket çizimi + wartime frame cache + DPR cap2 + zoom LOD + sis + mevsimsel kar + sınır parlaması. Tarayıcı oyunu için üst düzey.
5. **Ses motoru:** WebAudio buffer önbelleği,4 ses otobüsü (UI/ECONOMY/DIPLOMACY/MILITARY), müzik ducking, unlock listener (mobil autoplay politikası), ön yükleme.19 SFX +6 müzik.
6. **Diplomasi derinliği:** süreli ittifaklar, ambargo, boğaz politikaları, vasallık, ultimatum, arazi satın alma, casusluk, savaş gerekçesi, koalisyon,100 AE eşiği, barış konferansı (birden fazla mod), ateşkes/truce temizliği.
7. **Zorluk sistemi gerçekten farklı:**5 profil (Kolay→Efsanevi) yalnız etiket değil; hazine/erken gelir/AE/koalisyon eşiği/barış direnci/AI araştırma çarpanları **sayısal olarak** ayrı (campaignDifficulty.ts:46-170) ve "effectsSummary" ile oyuncuya açıklanıyor.
8. **Öğrenme desteği:** `useGuidedTutorial` →8 adımlı, **ödüllü** (altın/insan gücü), hedef vurgulu, ilerlemesi kaydedilen rehber; `StrategyTipsModal` strateji ipuçları; "Bu Odak Ne Sağlar?" açıklamaları; `EconomySourcesPopover` gelir kaynakları;138 tooltip.
9. **Oyuncu kontrolü:**0–5 hız + duraklat, toplu inşaat, toplu yatırım, tek tık ordu toplama, çok duraklı ordu yolu, böl/birleştir, ricat, deniz çıkarma, nükleer, otomatik kayıt (varsayılan90 gün, ayarlanabilir), IndexedDB+localStorage geri dönüşümlü kayıt, şema doğrulama.
10. **Kendi ülkeni kurma sistemi genel olarak tam:** Kimlik/bayrak (desen+arma+3 renk, gerçek zamanlı canvas bayrak),5 başlangıç sınıfı, rejim/din/kültür, haritadan il seçimi + başkent seçimi, canlı ekonomi önizlemesi, senaryo değişiminde geçersiz il filtresi, kaybedilen il için başkent yeniden atama/ülke eleme mantığı, bayrağın oyun içi her yerde (badge, HUD, diplomasi) çizilmesi —3/3 birim testi geçiyor.
11. **PWA/çevrimdışı:** Service Worker + güncelleme akışı, kurulum butonu, offline E2E, dikey ekran kilidi (LandscapeGate) — mobil hedef ciddiye alınıyor.
12. **Erişilebilirlik:** `useAccessibleDialog`, aria-label'lar, erişilebilir diyaloglar.

---

# BÖLÜM 3 — OYNANIŞ, KONTROL VE DUYGU ANALİZİ

##3.1 "Oyunu kontrol etmek" nasıl?
- **Güçlü:** Duraklat +5 hız; emirler anlık; toplu araçlar; ordu toplama tek tık; otomatik araştırma; ulusal odaklar AI tarafından da yönetilebiliyor; her çekmecede sayısal özet.
- **Zayıf:** **Geri alma (undo) yok** — yanlış tıklama (ör. barışta fazla talep, yanlış il satışı) geri alınamıyor. Strateji oyunlarında standart olan "son emri geri al" yok. Hız5'te ekonomi/ordu kararları arasında kaybolma riski var; bildirim yığını1.11.6'da kısmen temizlendi ama savaş/haber akışı yoğun kalıyor.

##3.2 Menülerde zorluk çekiliyor mu?
- **İyi:** Sol komuta9→6 sekmeye indirildi (Eyalet/Ekonomi/Yatırım/Inşaat/Diplomasi/Yönetim); yatırım modları tek anahtarda; ayarlar5 sekmeli (Grafik/Harita/Ses/Oynanış/Kısayollar); kısayol grubu dokümante.
- **Risk:** Toplam**55 modal +17 drawer +204 bileşen**. Yeni oyuncu için "hangi ekranda ne var" öğrenme eşiği yüksek; dikey ekran yasak (doğru ama kısıt); teknoloji ağacı modal-içi yatay gezinme telefonda zor (çözülmüş ama dik öğrenme). Rehber8 adım ile başlangıcı kapatıyor ama **orta oyun hedefleri** (ne zaman savaş açmalı, ne zaman barış yapmalı) için yönlendirme strateji ipuçlarıyla sınırlı.

##3.3 Snowball erken mi başlıyor?
- **Evet, kanıt mevcut:**6 yıllık pasif simülasyonda medyan gelir3.3× arttı (5.190→17.250), ABD66.870/ay'a çıktı; erken oyunda1. yılda121.523 kasa birikiyor (Türkiye pasif,4. yılda koalisyonla eziliyor). Yani **hem gelir snowball'ı (geç) hem de erken askerî ezilme (5. yıl)** aynı anda var. Kaplar eklendi ama hedef eğri yeniden doğrulanmamış (P1-4).

##3.4 Zorluk hissi
- Kolay/Efsanevi aralığı iyi kurgulanmış; Gerçekçi modda AE1.6× +65 eşik agresif davranışı cezalandırıyor — "adil zorluk" için doğru fikir. Eksik: **zorluk oyun içinde değiştirilemiyor mu?** (kodda `setCampaignDifficulty` var; menüden erişim doğrulandı ama oyun içi değişim akışı net değil.) Ayrıca zorluk seçimi "başlangıç" ile sınırlıysa oyuncu yanlış seçimle uzun kampanyada sıkışabilir.

---

# BÖLÜM 4 — GRAFİKLER (8.0/10)

**Güçlü:**
- Tutarlı sanat yönü: obsidian + antik altın tema, parşömen HUD, tutarlı tipografi.
- Yağlıboya devlet lideri portreleri (1934/2026 dönem kıyafetleriyle; `public/assets/aistudio`41MB), bina illüstrasyonları, salgın kart görselleri (10 jpg), AoH3 tarzı illüstrasyonlar.
- **Bayrak motoru:** `nationFlagRenderer.ts`2.832 satır + `customFlagRenderer.ts` — tarihsel bayraklar, hanedan armaları, özel bayrak desenleri hepsi canvas ile;1px'lik bayrak rozetleri dahi gerçek çizim.
- Harita: sahil/ada rafinerisi, polylabel etiket yerleşimi, deniz adları, sınırlar, işgal deseni, sis, mevsimsel kar, ekonomi/nüfus ısı katmanları (Y/U), mini harita2×7 düzen.
- Efektler: sınır parlaması, ordu animasyonu (interpolasyon), parşömen bildirimler, gazete sayfası.

**Zayıf:**
- Ölçüm/kanıt yok: ekran görüntüsü/FP-scope artifacts repoda değil (`artifacts/` yok) → "şu sahnede şu kadar iyi" iddiası doğrulanamıyor.
- `public/` toplam **117MB** (images69 + aistudio41 + audio6) → ilk PWA indirmesi ağır; lazy-load/boyut denetimi yok.
- Birçok bina/görsel için AI üretilmiş jpg'ler (`_1795…` timestamp'li) → kalite tutarlılığı zaman zaman sırıtabilir (dosya adlarından anlaşılan üretim izi).

---

# BÖLÜM 5 — PERFORMANS / FPS (7.5/10 — mimari puan, ölçüm yok)

**Mimari (kanıt):**
- Simülasyon ayrı worker'da;1.11.5 ile **4.017 eyaletin tam kopyası yerine değişen yamalar** →1–5x hızda büyük kazanç (changelog iddiası).
- Harita: statik katmanlar ön-render + blit; etiketler throttle'lı (60fps mobil spike önlemi, WorldMapCanvas.tsx:938); wartime frame cache; DPR≤2; spatial index; zoom LOD.
- Odağa göre odak kataloğu önbelleği; değişmeyen tiklerde React/önbellek bozulmuyor.

**Eksik:**
- `scripts/fps-probe.mjs` hazır ama **rapor dosyası repoda yok** → sayısal FPS bilinmiyor. Şüpheli alanlar:4.000+ eyaletli dense senaryoda aynı anda çok sayıda ordu/hareket/battle badge'i; saf React state güncellemeleri (tick başına store set'i); yüksek hızda bildirim/gazete üretimi.
- **Öneri:** `npm run fps:probe` ile senaryo bazlı (2026/1934/1440) masaüstü + mobil DPR ölçümü; artifacts'ı CI'a koymak.

---

# BÖLÜM 6 — SES (7.0/10)

**İyi:**19 SFX gerçek kayıt hissi ("realistic" serisi),4 otobüs ayrı ses seviyesi, müzik ducking, WebAudio decode önbelleği, mobil unlock, ayarlarda ana/ögе/müzik (+%0 kapatma) kontrolleri, olay bazlı çalar (barış, araştır, gazete, savaş borusu…),6 müzik (2 Türk marsı +4 Wesnoth).

**Eksik:**
1. **Deny/hata sesi yok** (P3-17) — en kritik UX sesi eksiği.
2. Müzik6 parçayla sınırlı; uzun kampanyada tekrar hissi. Ana menü/oyun ayrımı var ama faz çeşitliliği az.
3. Savaş meydanı sesleri için konumsal/yoğunluk tabanlı karışım yok (kalabalık muharebede tek `battleClash` döngüsü).
4. Ses efekti **çeşitliliği aksiyon başına** dar (ör. tüm tıklamalar aynı `click`; sekme/panel açılışları ayırt edilmiyor).
5. Okunabilirlikle ses bağı: bazı kritik uyarılar yalnız görsel.

---

# BÖLÜM 7 — AoH3 İLE KIYAS

**Bizde olup AoH3'ün öne çıkmadığı alanlar (avantaj):**
- Tam **çevrimdışı PWA** + kurulum + offline E2E (AoH3 mobilde ağırlık/bağımlılık daha yüksek).
- **Kendi ülkeni kur** (bayrak tasarımı + sınıf + harita boyama) — AoH3'te bu derinlikte yok.
- **Ulusal odak ağacı** (HOI4 tarzı,1934/evrensel paketler, "Bu odak ne sağlar") — AoH3'te yok denecek kadar farklı bir katman.
- **Medeniyet Mirası** sistemi, yıllık gazete, strateji ipuçları + ödüllü rehber,2026 modern senaryosu, ekonomi ısı/nüfus harita katmanları, gemiler/deniz savaşları/SİHA birimleri, nükleer.
- Türkçe yerelleştirme derinliği ve tarihsel senaryo dokusu (Osmanlı odakları, döneme özel portreler).

**AoH3'ün bizi geçtiği alanlar (dezavantaj):**
1. **Denge & cila:** AoH3 yıllarca kalibre edilmiş "her ulus oynanabilir" hissi; bizde kendi belgemiz hedef eğrinin geçmediğini,4. yılda koalisyonla ezilmeyi, devletlerin negatif açılış bütçelerini yazıyor.
2. **Hata temizliği:** Bizde kanıtlı P0 çökme + kırmızı tip kontrolü; ticari/olgun ürünlerde bu sınıf hatalar nadir.
3. **İstatistik/geri bildirim:** AoH3'te ülke eğilimleri/istatistikler daha görünür; bizde **zaman serisi grafikleri, başarımlar, kampanya özeti/rota hedefleri yok** (yalnız zafer ekranı).
4. **Çok oyunculu:** AoH3'ün hotseat/yerel modu yaygın; bizde yalnız online WebSocket var, **hotseat yok**.
5. **İçerik ritmi:** Bizde hikâye/misyon katmanı yok (1934 tarihi akış testleri var ama oyuncuya görev zinciri sunulmuyor); AoH3 tarzı "kampanya hissi" zayıf.
6. **İngilizce/uluslararası:** i18n yarım (35/204) — AoH3 karşısında küresel oyuncuya açılışta eksik.
7. **Görsel cila kuyruğu:** kendi UI modları "geçici devre dışı", UI tutarlılık işi bitmemiş (changelog1.11.2).

**Beraberlik sayabileceğimiz:** diplomasi derinliği (bizde muhtemelen daha derin), formable devletler, barış konferansı, casusluk, vassallık, koalisyon, teknoloji.

---

# BÖLÜM 8 — ÖNCELİKLİ EYLEM PLANI

## P0 (bu hafta)
1. **Casusluk çökmesini düzelt** (argüman sırası + `isAtWar` optional-chain + **dolu filo** fikstürlü regresyon testi). *(~1–2 saat)*
2. **`tsc --noEmit`'i yeşile al** (espionage test fikstürünü güncel tiplere çek;8 hata). CI/lint kapısını tekrar anlamlı kıl. *(~1 saat)*
3. `nationalFocus` → `activeNationalFocus` düzeltmesi (ölü istihbaratı canlandır). *(~30 dk)*

## P1 (bu ay)
4. **Denge yeniden ölçümü:** `scripts/simulate-balance.ts --years6` ile changelog1.11.2/1.11.4 kaplarından **sonra** bir koşu; §4.6 hedef eğrisine göre karar (ülke bazlı GDP kalibrasyonu vs süper güç bandı — belgede açıkta duran kullanıcı kararı).
5. Erken oyun negatif bütçelerini (1934 Fransa/Britanya/Portekiz) ve pasif/orta oyuncu5. yıl ezilmesini ele al (barış skoru ×1.25 + tam ilhak koşulu önerisi belgede hazır).
6. Zafer eşiğini kademeliye bağla (ör. kıta/ulus hedefleri, %45 tek sefer yerine aşamalı zafer puanı).
7. Custom nation P2 paketi (önerilen sırayla): `extraTechCount` düzelt, önizleme ordu=gerçek toplam, "Oyna"0 ilde disabled, "(0 il)" etiket tutarlılığı, ilhak ilişkisi (−40 vb.), draft persist.

## P2 (1–2 ay)
8. **i18n taraması:** en çok açılan20 bileşeni (drawer'lar + modallar) İngilizceye çevir; sonra kalan.
9. Deny/hata SFX'i +几个 farklı tıklama sesi; müzik kütüphanesi genişletme.
10. Başarımlar + basit istatistik paneli (gelir/ülke eğrisi) — AoH3'e karşı en görünür eksik.
11. Geri alma (undo) son emir için; bildirim/filtre ayarları.
12. FPS probe'u CI'a bağla, `artifacts/shots/fps-report.json` ürettir;117MB public için görsel sıkıştırma/parçalama.
13. Boş catch'leri sınıflandır (en az log); README sürümünü güncelle.

## P3 (2.0 roadmap ile birlikte)
14. Hotseat multiplayer; hedef/görev zinciri (ülkelere özel görev ağaçları zaten roadmapte); casusluk isyan kışkırtmayı dengeleyip açma; UI modlarını ya bitir ya kaldır; git geçmişini anlamlı commit'lere böl (ilerisi için).

---

# KAPANIŞ

FLODA, **içerik ve mimari olarak7.5+ seviyede, denge ve hata temizliği olarak6 seviyede** bir oyun. En büyük gücü: tek kişi/dar ekip ölçeğinde şaşırtıcı derinlik (3 senaryo,4.017 eyalet,96 tech,odaklar, miras, casusluk, donanma, nükleer, kendi ülkeni kur) ve temiz mühendislik kültürü. En büyük riski: **kanıtlanmış bir P0 çökme + kırmızı lint kapısı + doğrulanmamış denge** — bunlar üçü de kısa sürede kapatılabilir. Bu üçü kapatıldıktan sonra hakkaniyetle **8.2–8.5** bandına çıkar; AoH3'e karşı "derinlik" argümanımız güçlü, "cila ve denge" argümanımız zayıf.
