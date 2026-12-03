# FLODA: Çağların Hükümdarı — v1.7.0 sonrası KALAN GÖREVLER (başka bir yapay zekâya verilecek prompt)

> Bu dosya doğrudan prompt olarak kopyalanabilir. Aşağıdaki metin, görevi sıfırdan alan bir yapay zekânın ihtiyaç duyduğu her şeyi (bağlam, dosya yolları, mevcut altyapı, kabul kriterleri, kırılmaması gereken kurallar) içerir.

---

## 0. Bağlam

- Proje: **FLODA: Çağların Hükümdarı** — React 19 + TypeScript + Vite + Tailwind v4 + Zustand, tarihi büyük strateji oyunu (AoH3 benzeri). UI dili **Türkçe**.
- Repo: `kdrhncy-droid/floda-strateji-`. Bu çalışma **`arena/0cd76fea-floda-strateji`** dalında, HEAD `fd422d0`'dan devam eder. Yeni dal açabilirsin ama `main`'e direkt commit atma; çalıştığın dalı `git push origin <dal>` ile it.
- Sürüm **1.7.0** yayımlandı (Hibrit Barış & Tam İlhak, harita düzeltmeleri, ricat/toparlanma, ülkesiz isyan, gerçekçi giderler, fırsatçı YZ, uzun araştırma, yatay ekran). Tam test süitesi **403/403** yeşil, `npm run lint` temiz, `npm run build` başarılı.
- **İtiraf:** 1.7.0 için vaat edilen ama **yapılmayan** iki Adım 5 maddesi var: (1) **Formable Civilizations** (Bayrak menüsü, *Haritada Göster*, YZ kuruluşu, barış konferansında otomatik eyalet seçimi) ve (2) **Yeni Sefer haritalı ülke seçici**. Ayrıca Adım 5'teki "şehir sınır/isimleri" maddesinin kapsamı netleşmeden açık kaldı. Bu prompt'un ana işi bunlar.

### Komutlar
- Tek test dosyası: `node --import tsx --test src/engine/xxx.test.ts`
- Tam süit (arka planda çalıştır, ~10 dk): `npm test > /tmp/full_test.log 2>&1` → sonunda `# pass / # fail` ve `EXIT` satırlarına bak.
- Lint: `npm run lint` = `tsc --noEmit` + `node scripts/check-circular-deps.mjs` (döngüsel bağımlılık = 0, UI katmanı engine'e ihlal = 0 olmalı).
- Derleme: `npm run build` (Tailwind çıktısını doğrulamak için `dist/assets/*.css`'te grep yapılabilir).
- Geçici probe'lar `.scratch/` altında (`npx tsx .scratch/x.ts`), commit öncesi sil.

### Kırılmasın (değişmezler)
- `PEACE_WHITE_PEACE_MIN_SCORE = 25`, `PEACE_TERRITORY_DEMAND_MIN_SCORE = 90`, `HYBRID_PEACE_FULL_ANNEX_MAX_PROVINCES = 32` (`src/engine/actions/peaceBudgetCalculator.ts`).
- Harita: feature sayısı **3095** (izin verilen aralık 2950–3200), `COUNTRY_PROVINCE_SEEDS['792'].length === 81`, mikro-devletler `['196','442','064','242','044','262','634','096']` ≤ 2 seed, her eyaletin `neighbors.length >= 1`, 1440 `countByOwner` tam listesi `src/engine/mapAndScenario1440.test.ts` ~:326–365 (`'792':91, '300':15, '818':86, …`). Harita adalarını test sayılarını uydurmak için silme.
- Sürüm notlarında (`src/data/versionAndChangelog.ts`) "AoH3" / "Age of History" **geçmemeli** (test var: `v163AlertsAndOfflineCache.test.ts`).
- UI dosyaları `src/engine/ai/*` gibi iç modülleri import etmemeli (döngüsel bağımlılık kontrolü).
- Python ile TS/TSX yamalarken f-string kullanma (JSX `{}` ve `${}` patlar); `assert s.count(old) == 1` ile doğrula.
- happy-dom UI testleri: statik asset loader (`registerHooks`) ve `Window` kurulumu için `src/uiFlows/uiE2EFlows.test.tsx` → `ensureHappyDomInstalled` + `mountComponent` desenini kopyala; UI bileşenlerini `registerHooks`'tan **önce** statik import etme (`ERR_UNKNOWN_FILE_EXTENSION`).
- Yatay ekran kancaları: `[@media(max-height:540px)_and_(orientation:landscape)]:…` (Tailwind v4 arbitrary variant, derlenince `@media (height<=540px) and (orientation:landscape)`) ve `landscape:` varyantı; elle yazılmış bloklar `src/index.css`'te (`@media (max-height: 540px) and (orientation: landscape)`). Yeni modal/çekmece ekliyorsan bu kancaları ekle; `src/uiFlows/landscapeLayout.test.tsx` desenine bak.

---

## 1. GÖREV A — Formable Civilizations (Kurulabilir Medeniyetler)

### Mevcut altyapı (bunları yeniden icat etme, genişlet)
- Veri: `FORMABLE_EMPIRES` — `src/data/world2026Data.ts` ~:623. 12 tanım, hepsi "Yükseliş Dönemi" (`rise_*`): Osmanlı (792) 3 kademe, Bizans (300) 3, İran (364/031) 3, Memlük (818) 3. Arayüz: `FormableEmpireDefinition` (`src/types/game.ts` ~:383): `id, name, eraTitle1440?, stage?, prerequisiteEmpireId?, keepIdentity?, newFlagCode, newColor, requiredProvinces, requiredTerritoryIds?, requiredTerritoryNames?, requiredTechCount?, requiredStability?, goldCost?, allowedNationIds?, description, bonusSummary, treasuryReward, manpowerReward, stabilityReward, permanentTaxBonusPct, permanentMilitaryBonusPct`.
- Oyuncu kurulumu: `formEmpireDomain` — `src/engine/actions/techAndReformActions.ts` ~:40–150. Kontroller: `completedRiseEraIds`/`formedEmpireId` tekrar kontrolü, `prerequisiteEmpireId`, kalıcı (işgal edilmemiş) eyalet sayısı, `requiredTerritoryIds` sahipliği, teknoloji sayısı, istikrar, altın. Başarıda: `name/flagCode/color` değişir (`keepIdentity === false` ise), `formedEmpireId`, `completedRiseEraIds`, `prestige`, ödüller, haber (`type: 'REFORM'`), toast. Store: `formEmpire` — `src/store/slices/economyAndGovernanceSlice.ts` ~:238 (`formEmpireDomain`'i çağırır). UI butonları: `src/components/drawers/government/StateReformsSection.tsx` ~:279 ve `src/components/modals/AoH3CouncilModal.tsx` ~:1925 (`onFormEmpire`).
- Bonuslar: `computeCompletedRiseEraBonuses` — `src/engine/core/riseAndAssimilationHelpers.ts` (FORMABLE_EMPIRES'i `completedRiseEraIds` ile eşler; vergi/askeri/araştırma/istikrar bonusları).
- Bayrak menüsü = ülke inceleme modalı: `src/components/modals/NationDiplomacyModal.tsx` (sekmeler: `NationOverviewTab`, `NationEconomyTab`, `diplomacy/*`). Haritadaki/il barındaki bayrak butonu `onInspectNation(nationId)` ile açar (`SelectedProvinceBar.tsx` ~:749, `data-testid="province-bar-flag-btn"`).
- Harita: `src/components/WorldMapCanvas.tsx` (ağır oyun tuvali; props arasında `selectedTerritoryId`, `multiSelectedTerritoryIds`), çizim `src/map/mapPolygonRenderer.ts` (çoklu seçim çizimi ~:652–660 bu görevde örnek alınacak), mekânsal indeks `src/map/spatialIndex.ts` (`queryVisibleFeatures` büyük→küçük sıralı; `hitTestTerritoryAtPoint` en küçük poligonu döndürür — Cebelitarık gibi iç içe eyaletler için).
- Barış konferansı otomatik seçim: `suggestBorderNearestPeaceProvinces` — `src/engine/actions/peaceBudgetCalculator.ts` ~:276 (parametreler: `claimableEnemyProvinces, allTerritories, playerNationId, playerSideIds, victorNation?, enemyNation?, availableBudget, victorProvinceCount?, onlyOccupied?` → `string[]`), ve `pickBudgetFittingPeaceProvinces` (Maksimum Seç). Çağıran: `UnifiedWarAndPeaceModal.tsx` `handleSuggestNearest` ~:507 (`data-testid="peace-suggest-btn"`), `selectPlayerOccupied` ~:528.

### Yapılacaklar
**A1. Veri — `FORMABLE_CIVILIZATIONS`** (yeni export, `src/data/world2026Data.ts`; mevcut `rise_*` tanımlarına dokunma). Aynı `FormableEmpireDefinition` arayüzünü kullan (gerekiyorsa opsiyonel alanlar ekle: `eraTitle1876?`, `eraTitle1934?`, `eraTitle2026?`, `requiredCoreProvinces?` senaryoya göre). İçerik: 15–25 klasik kurulabilir medeniyet; her biri `allowedNationIds` (hangi devletler kurabilir; mümkünse 1440/1512/1876/1934/2026 senaryolarındaki gerçek id'ler — `src/engine/scenario*Builder.ts` ve `src/data/json/scenario*.json` `states`'lerine bak, id formatı `792`, `300`, `818`…; `392_OKA` **Okayama**'dır, seed son eklerini yeniden kullanma), `requiredTerritoryIds` (kilit şehirler; hepsi gerçek eyalet id'leri olmalı — `initializeWorld2026(mode).territories` ile doğrula), `requiredProvinces`, `newName/newFlagCode/newColor` (`keepIdentity:false`), teknoloji/istikrar/altın eşikleri, bonuslar, Türkçe `description`. Önerilen set (oyuncunun orijinal listesini biliyorsan onu kullan): Roma İmparatorluğu, Bizans/Doğu Roma, Osmanlı İmparatorluğu, Büyük Selçuklu, Moğol İmparatorluğu, Abbasi, Emevi, Memlük Mısırı, Ahameniş/Sasani İran, Ming/Çing Çin, Babür Hindistanı, Moskova→Rus Çarlığı→Rus İmparatorluğu, Frank/Napolyon Fransası, Kastilya-Aragon→İspanya, İngiltere→Büyük Britanya, Prusya→Alman İmparatorluğu, ABD, Japonya, Türkiye Cumhuriyeti (2026/1934). Bayrak kodları mevcut `flagCode` setini kullanın (`src/utils`/flag renderer'ına bak; yeni görsel gerekiyorsa mevcut bayrak asset klasörüne ekle ve boyutu küçük tut).

**A2. Motor** (`src/engine/actions/` yeni dosya örn. `formableCivilizations.ts`, döngüsel bağımlılık yok):
- `listFormableCivilizationsFor(nationId, mode)` → o devletin kurabileceği tanımlar.
- `evaluateCivilizationFormation({ civ, nation, nations, territories, gameMode })` → `{ ok: boolean; missing: string[]; progress: { citiesOwned: number; citiesRequired: number; provincesOwned: number; provincesRequired: number } }` — saf fonksiyon; `formEmpireDomain`'deki kontrollerle aynı semantik (işgal edilmemiş eyalet sayılır).
- `formCivilizationDomain({ civId, nations, territories, playerNationId, tick, gameMode, newsEvents })` → oyuncu için `EmpireActionPatch` (başarıda `name/flagCode/color`, `formedCivilizationId`, `completedCivilizationIds`, ödüller, haber `type:'REFORM'`, toast; başarısızlıkta Türkçe gerekçeli toast). Mümkünse `formEmpireDomain` ile ortak yardımcıları paylaş.
- **YZ kuruluşu**: `evaluateAiCivilizationFormation({ actorId, actorNation, nations, territories, tick, gameMode })` → koşullar sağlanıyorsa ve hazine ≥ `goldCost` × 1.2 ise aynı patch mantığını AI devlete uygular (isim/bayrak/renk değişimi dahil) ve haber üretir (`"${actor.name}, ${civ.name} medeniyetini yeniden kurdu!"`, `type:'REFORM'`). Çağrı noktası: `src/engine/aiAndRebellionEngine.ts` AI adım listesi (1. Tech → … → 5. WarDeclaration sırasına "1b. Formable civilization" olarak ekle; `updatedNations` döndürme desenine uy) ya da haftalık `src/engine/tick/weeklyAiAndAttritionPhase.ts` (`applyAiNationalInvestments` yanına). Hazine tabanı: AI hazinesi zaten `>45k ×0.28` çarpanıyla kısılıyor, `goldCost`'u çok düşürme.
- `Nation` tipine gerekli alanları ekle (`src/types/game.ts`; `formedCivilizationId?: string | null`, `completedCivilizationIds?: string[]`). Kayıt doğrulayıcıları (`src/server/multiplayer/preparedSaveValidator.ts`) yeni alanlara opsiyonel olarak izin vermeli.

**A3. Bayrak menüsü UI** — `NationDiplomacyModal.tsx` içine yeni "Kurulabilir Medeniyetler" bölümü (özette ya da yeni sekme): her tanım için kart — ad, dönem başlığı, açıklama, ilerleme (kilit şehirler `x/y`, eyalet `x/y`, teknoloji/istikrar/altın ✓/✗), oyuncu için **"Kur"** butonu (`onFormCivilization(civId)` → store action), herkes için **"Haritada Göster"** butonu (`data-testid="civ-show-on-map-${civ.id}"`). AI devletler için "Kur" gösterilmez, sadece durum.

**A4. Haritada Göster** — store'a `mapHighlightTerritoryIds: string[]` + `setMapHighlightTerritoryIds`; `WorldMapCanvas`'a `highlightTerritoryIds?: string[]` prop'u; `mapPolygonRenderer.ts`'te `multiSelectedTerritoryIds` çizimine benzer ama altın/kehribar renkli kalın çerçeve + yarı saydam dolgu (fog of war'a takılmasın, vurgu her zaman görünür). Modal kapanınca ya da başka bir vurgu isteğinde temizle. Mümkünse ilk kilit şehre kamera odakla (mevcut `onFocusCapital` benzeri odaklama yardımcısını bul).

**A5. Barış konferansı otomatik seçim** — `suggestBorderNearestPeaceProvinces` ve `pickBudgetFittingPeaceProvinces`'a opsiyonel `priorityTerritoryIds?: string[]`: bu id'lerden düşmana ait olanlar önce seçilir, kalan bütçe mevcut sınır-en-yakın mantığıyla doldurulur (bütçe aşma yok, `%90 toprak şartı` değişmez). `UnifiedWarAndPeaceModal`: oyuncunun `completedCivilizationIds`'de olmayan, `allowedNationIds` içinde oyuncunun olduğu medeniyetlerin `requiredTerritoryIds` birleşimini `priorityTerritoryIds` olarak geçir; panelde "Öner (medeniyet öncelikli)" satırında hangi medeniyetin hedeflendiği küçük bir rozetle gösterilsin.

**A6. Testler** (yeni `src/engine/formableCivilizations.test.ts` + UI testi):
- Veri bütünlüğü: her `requiredTerritoryIds` gerçek eyalet id'si (beş senaryonun en az birinde var), `allowedNationIds` gerçek devlet id'si, `newFlagCode` boş değil, id'ler benzersiz, `rise_*` ile çakışmıyor.
- `evaluateCivilizationFormation` başarı/başarısızlık nedenleri (işgaldeki şehir sayılmaz, eksik şehir listelenir).
- Oyuncu kurulumu patch'i: isim/bayrak/renk değişimi, `completedCivilizationIds`, haber, altın düşer.
- YZ: koşulları sağlayan AI devlet bir AI adımında kurar, haberi düşer; koşul yoksa kurmaz.
- Öneri: `priorityTerritoryIds` verilince o eyaletler seçilenler arasında ve bütçe aşılmıyor.
- UI (happy-dom): `NationDiplomacyModal` bölümü render oluyor, "Haritada Göster" tıklanınca `setMapHighlightTerritoryIds` doğru id'lerle çağrılır; `NationDiplomacyModal` yatay ekran sınıflarını taşıyor.

---

## 2. GÖREV B — Yeni Sefer haritalı ülke seçici

- Yer: `src/components/TitleMenuModal.tsx` ~:1128–1170 — bugün arama kutusu + bayraklı liste (`nationList.map(...)`, `nationStatsMap` ~:141, `onSelectNation(nation.id)`, `selectedNationId`, `selectedMode`, `nations`, `territories` prop'ları zaten var).
- İstenen: listenin yanına (veya yerine, tercihen "Harita / Liste" iki görünüm) **tıklanabilir dünya haritası**: seçili senaryodaki devletler kendi renkleriyle, tıklayınca `onSelectNation(id)`, seçili devlet parlak çerçeveli, hover'da ad; arama kutusuna yazınca eşleşen devlet haritada vurgulanır (ilk eşleşmeye otomatik kaydırma/odak). Ülke sayısı fazla olduğunda küçük devletler tıklanabilir kalabiliyor (yakınlık ile seçim: `spatialIndex.ts` `hitTestTerritoryAtPoint` `allowProximityFallback` mantığı örnek).
- Bileşen: oyun tuvali (`WorldMapCanvas`) yerine **hafif SVG/Canvas** — `src/map/PeaceTheaterMap.tsx` (SVG + d3-geo) ve `AoH3Minimap` yaklaşımını örnek al; geometri `initializeWorld2026(selectedMode)` ya da `nationStatsMap`'in kullandığı kaynaktan (nasıl hesaplandığına bak). 3095 feature ile ilk çizim < 300 ms hedefi; gerekirse basitleştirilmiş (düşük çözünürlüklü) ülke birleşim poligonları kullan (`geoPath` + `land`/ülke bazında birleştirme ya da `src/data/json/refinedWorldGeometry.json`).
- Yatay ekran: `landscape:` varyantlarıyla `844×390` ve `667×375`'te panel (`aside` `landscape:w-[300px]`) içinde taşma olmasın; harita alanı `min-h-0` ile küçülebilsin, liste `max-h-40` gibi sınırlandırılsın.
- Testler (happy-dom, `src/uiFlows/uiE2EFlows.test.tsx` deseni): harita SVG render oluyor ve en az N ülke path'i var; bir ülke path'ine tıklayınca `onSelectNation` doğru id ile çağrılıyor; seçili ülke vurgulu; arama filtresi çalışıyor; landscape sınıfları mevcut. `src/engine/__tests__` ya da `src/uiFlows/landscapeLayout.test.tsx`'e başlık menüsü haritalı seçici için bir assertion ekle.

---

## 3. GÖREV C — "Şehir sınır/isimleri" denetimi (kapsamı belirsiz; önce ölç, sonra düzelt)

Kullanıcının orijinal isteğinde "şehir sınır/isimleri" düzeltmesi var; hangi şehirler olduğu net değil. Yapılacaklar:
1. `scripts/auditProvinceNames.mjs` yaz (Node ESM, `tsx` gerekmez; `src/engine/worldBuilder.ts` `initializeWorld2026`'yı `npx tsx scripts/auditProvinceNames.ts` ile kullanabilirsin): beş senaryo için — (a) aynı ada sahip iki eyalet, (b) boş/`undefined`/İngilizce kalan (`Province`, `State`, `_` içeren) adlar, (c) şehir `centroid`'i kendi poligonunun dışında (`isPointInGeometry`, `src/engine/world/worldGeometryHelpers.ts`), (d) adı ülke koduyla uyumsuz olanlar (ör. Japonya altında Türkçe olmayan ya da yanlış şehir adı — bilinen tuzak: `392_OKA` **Okayama**), (e) `requiredTerritoryNames` ile gerçek eyalet adı uyuşmazlıkları (`FORMABLE_EMPIRES` + yeni medeniyetler). Sonuçları `docs/audit/province-names-<mode>.md`'ye yaz.
2. Bariz hataları (yanlış ad, tekrar ad, yanlış ülkeye bağlı şehir) düzelt; test ekle (`src/engine/world/provinceNameAudit.test.ts` — tekrar ad yok, boş ad yok, tüm centroid'ler kendi poligonunda).
3. Kullanıcıya raporda **hangi şehirleri kastettiğini** sor; listedekiler dışında kapsamlı yeniden adlandırma yapma.

---

## 4. GÖREV D — Küçük kalanlar

1. **Yatay ekran görsel doğrulama** (gerçek tarayıcı, 844×390 ve 667×375): Barış Konferansı, üst HUD + il barı, başlık menüsü, teknoloji ağacı inceleyicisi (yeni "maliyet dökümü" satırı dahil), Ekonomi çekmecesi (6d'nin iki yeni satırı), Savaş Genel Bakış modalı. Taşma/örtüşme varsa `src/index.css` yatay bloklarını ya da ilgili bileşendeki `[@media(max-height:540px)_and_(orientation:landscape)]:` kancalarını düzelt; `src/uiFlows/landscapeLayout.test.tsx`'i güncelle.
2. **2026 senaryosu büyük devlet bütçeleri**: Çin/ABD/Hindistan negatif net günlük altınla başlıyor (brüt gelir < askeri bakım; 6d bu giderleri biraz derinleştirdi). Geçici probe ile `calculateNationEconomy` çıktısını incele (`.scratch/econ_probe.ts` deseni: `mkFaz3Nation` + `computeGameTick` ya da gerçek senaryo), minimal bir denge değişikliği yap (ör. büyük devletlerde `taxIncome` ölçeği ya da bakım çarpanı) ve `realisticExpenses.test.ts` / `economyAndTrade.test.ts` eşiklerini bozmadan test ekle.
3. **Ölü kod**: `ensureRebellionWarAndClearTruce` (`src/engine/core/diplomacyHelpers.ts` ~:620) artık motor tarafından kullanılmıyor (6c ülkesiz isyan motoru `rebelHeld` bayrağı kullanıyor); yalnızca `warAndDiplomacy.test.ts` ~:4830'daki bir test kullanıyor. Testini de güncelleyip kaldır ya da doc-comment'a "yalnızca ulus-tabanlı isyanlar içindir" notu düş.
4. **Sürüm notları**: `src/data/versionAndChangelog.ts` → 1.7.0 girişinin `highlights`'ına Formable Medeniyetler ve haritalı ülke seçici **ancak gerçekten eklenince** yaz; 1.7.0 yayımlandı sayılıyorsa kullanıcıya 1.7.1'e geçmeyi sor. "AoH3" geçmemeli.

---

## 5. Teslimat standardı

- Her görev için test önce/sonra: yeni testler yeşil, mevcut testler yeşil, `npm run lint` temiz, `npm run build` başarılı, tam süit (`npm test`, arka plan) `EXIT 0`.
- Anlamlı commit mesajları (Türkçe/İngilizce karışabilir, önceki stile uy: `feat: …`, `fix: …`), her görev ayrı commit; çalışılan dalı push et.
- Son rapor: yapılanlar (dosya yolları), test sayıları (eski/yeni), açık sorular (özellikle Görev C'nin kapsamı ve medeniyet listesi), kullanıcıya sorulacaklar.
