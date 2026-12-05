# Harita, Kış Bulanıklığı, Teknoloji Görselleri ve Render Motoru İncelemesi

> Tarih: Aralık 2026 · İnceleme tabanı: `4c502e3` (`origin/main`, v1.7.4)
> Bu belge kod okumasına dayanır; tarayıcıda görsel doğrulama yapılmadı (sandbox'ta Chromium yok).

## 0. Depo durumu

`git ls-remote origin main` = `4c502e3` — yani GitHub'daki güncel kod, bu çalışma alanındaki taban commit'in
ta kendisi. Ek commit yok, çekilecek bir şey kalmamış.

---

## 1. Sınırlar keskin + adalar eksik + birçok ülkede hatalı sınır

### Kök neden
`src/engine/worldBuilder.ts:4` tüm dünyayı **yalnızca Natural Earth 110m** ile kuruyor:

```ts
import worldData from 'world-atlas/countries-110m.json';
```

110m, dünya ölçeğinde "kıta tanıma" verisidir; ülke başına birkaç düzine köşe noktası içerir.
Ölçtüğüm somut sayılar (`world-atlas@2.0.2`, 300 = Yunanistan):

| Çözünürlük | Yunanistan halka (ring) | Toplam köşe | Eğriboz/Evia var mı? | Dosya (gzip) |
|---|---:|---:|---|---:|
| 110m | **2** | **54** | **yok** | 37 kB |
| 50m | 40 | 923 | var | 224 kB |
| 10m | 74 | 6.066 | var | 899 kB |

54 nokta ile Atina/Sparta/Peloponez çizilince ortaya çıkan şey zorunlu olarak keskin ve köşeli oluyor;
sahildeki yüzlerce ada da hiç yok. Aynı sebep "birçok ülkede hatalı sınır" şikâyetinin de kaynağı:
110m'de kara sınırları 1–3 dereceye kadar düzleştirilmiş durumda.

Bugünkü kısmi çözüm: `src/engine/world/worldCoastlineAndIslandsRefiner.ts` + `src/data/json/refinedWorldGeometry.json`
(164 kB) sadece **Türkiye (792)** için 10m kıyıyı, 23 stratejik ada halkasını ve Kırım transferini yamalıyor.
Yunanistan bu yamada **yok**; sadece `strategicIslandsInjector` içindeki elle çizilmiş elipsler var
(Rodos, Midilli, Sakız, Kiklad, Limni, Sisam, İstanköy) ve `refinedWorldGeometry.json`'daki 7 gerçek halka
(Korfu, Naksos, Kefalonya, Zakintos, Taşoz, Semadirek, Kerpe).

Eksik kalanlar (kullanıcı raporuyla uyumlu): Eğriboz/Evia, Skiros, İkaria, Kalimnos, Santorini, Milos,
Paros, Mikonos, Egina, Salamis, Lefkada, İthaki, Kithira, Girit çevresindeki küçük adalar.

### Seçenekler ve maliyet
| Seçenek | Etki | Maliyet / risk |
|---|---|---|
| **A. Yunanistan'a 10m yama** (mevcut mekanizmayı genişlet) | Attika/Peloponez keskinliği biter, 74 halka (~61 kB gzip) gelir | Düşük. `scripts/generateRefinedWorldGeometry.mjs` +1 ülke, `countryGeometries['300']`. Türkiye'deki "kara sınırı köşeleri 110m yayında kalsın" kuralı aynen uygulanır |
| **B. Dünya tabanını 50m'e çıkar** | Kara sınırları tek hamlede düzelir, adalar çoğalır | Orta-yüksek. +187 kB gzip; Türkiye'nin 110m'e dikişli yaması geçersizleşir, 916 eyaletin alt bölünmesi/komşuluğu yeniden üretilir → test + kayıt göçü gerekir |
| **C. Zoom'a göre LOD döşeme** (uzakta 110m, yakında 10m) | En iyi kalite/boyut oranı | Yüksek. İki geometri seti, eyalet topolojisini bozmadan geçiş mantığı |

**Öneri:** Şimdi **A**, v1.8 hedefi olarak **B**. C'yi ancak B'den sonra, performans ölçümüyle düşünmek.

### 1c. Uygulanan düzeltme (Yunanistan 10m yaması)

`scripts/generateRefinedWorldGeometry.mjs` genelleştirildi (`refineCountryFromMap`) ve **Yunanistan (300)**
10m veriyle yamalandı:

- Anakara 10m kıyı çizgisi (**2.061 köşe**) + Girit (388) + 54 ada halkası → toplam **56 halka / 4.296 köşe**.
  Eğriboz/Evia (288 köşe), Skiros, İkaria, Skiathos, Milos, Mikonos, Santorini, Kithira, Lefkada artık haritada.
- Kara sınırları (Arnavutluk, Kuzey Makedonya, Bulgaristan, Türkiye) yine **110m yaylarına kilitli**;
  Türkiye'nin mevcut 10m yamasıyla paylaşılan sınır değişmedi (Türkiye 81 eyalet testi geçiyor).
- Kendi toprağı olan adalar (Midilli, Sakız, Rodos, Kiklad, Limni, Sisam, İstanköy) ve ada-ekleme geçişinin
  eklediği 7 ada dışarıda bırakıldı → hiçbir toprak iki kez sahiplenilmiyor.
- Ada/stratejik ada halkaları artık **önce 10m**, bulunamazsa 50m veriden alınıyor (daha gerçek kıyı).
- `polygonSubdivider`'a **1 km² altı kopmuş kırıntı temizliği** eklendi: yüksek çözünürlüklü kıyıda Voronoi
  böleni kıyıya paralel geçtiğinde oluşan görünmez yarıkları atar (Selanik tek parça kalır).

Etki: `refinedWorldGeometry.json` 164 kB → **301 kB** (gzip 55 kB → **94 kB**), yani **+39 kB gzip**.
Dünya kurulumu, eyalet sayısı (3.153 feature), komşuluk, kıyı sınıflandırması ve deniz etiketleri değişmedi;
`npm test` sonucu taban çizgiyle birebir aynı (6 önceden var olan hata, yenisi yok).

Bilinen takip işi: Yunanistan'da 33 eyalet tohumu var; 10m kıyıyla bazı eyaletler körfez karşısında ikinci
parça alabiliyor (ör. Volos + Skiathos). İstenirse ada gruplarına ayrı tohum (Sporades, Kiklad, Dodekanes)
verilerek eyaletler coğrafi olarak daha temiz bölünür — bu, feature sayısını artıracağı için ayrı bir iş.

---

## 2. Kışın toprakların bulanıklaşması (Rusya dahil)

### Kök neden
`src/map/snowEffectRenderer.ts:139-140` kar battaniyesi **tüm dünya** için tek seferde
**480×240 piksel**e pişiriliyor:

```ts
const texW = 480;
const texH = 240;
```

Dünya ekstresi (-180..180) bu dokuya sığdığı için **1 piksel ≈ 0,75° ≈ 80 km**. Üstüne
`worldLandMaskCache` aynı çözünürlükte maske üretiyor (`src/map/worldLandMaskCache.ts:29-30`, varsayılan 960×480)
ve `ctx.imageSmoothingEnabled = true` ile büyütülüyor (`snowEffectRenderer.ts:331`).

Sonuç: kış aylarında (a) kar, kıyı şeridinden 40–80 km taşarak denize sızıyor, (b) 80 km'lik
yumuşatılmış lekeler ülke içlerini süt beyazı bir bulanıklığa çeviriyor, (c) siyasi renkler ve iç sınırlar
bu örtünün altında kayboluyor. Rusya gibi geniş ülkelerde etki en görünür halde, çünkü tek bir "leke"
Kafkasya'dan Baltık'a kadar uzanıyor.

Aynı desen diğer yüzey katmanlarında da var: `terrainCartographyRenderer.ts:387-388` (960×480),
`oceanCartographyRenderer.ts:692-693` (512×256). Bunlar daha soluk karıştırıldığı için yazın fark edilmiyor,
kışın kar katmanıyla üst üste binince bulanıklık katlanıyor.

### Düzeltme sırası
1. **Hızlı (Canvas 2D, 1 gün):** doku çözünürlüğünü sabitten çıkarıp `dimsKey`/kalite ayarına bağla
   (`LOW 640×320 / BALANCED 960×480 / HIGH 1280×640`) ve kış örtüsünün alfa`sını düşük zoom'da azalt.
2. **Doğru çözüm (2–3 gün):** bu katmanları **dünya ekstresi yerine görünür viewport** için üret
   (span = kameranın ters projeksiyonu, çözünürlük ≈ canvas/2, zoom/pan'de debounce'lu yeniden üretim).
   O zaman hangi zoom'da olursan ol ~1–2 px/texel kalır, bulanıklık kökten biter.
3. **Shader (bkz. §5):** aynı alanı (fbm + dağ yüksekliği + kuraklık + kar) fragment shader'da değerlendirmek
   CPU'da pişirme ihtiyacını tamamen kaldırır.

---

## 3. Teknoloji araştırma görselleri ("tank araştırması, piyade resmi")

### Kök neden 1 — katalog tech **id**'sine bağlı, senaryoya değil
`src/components/drawers/techCardArtworkCatalog.ts` 96 tech id'si için tek bir görsel haritası tutuyor.
Ama **altı senaryo aynı 96 id'yi paylaşıyor** (`techTree2026Data.ts`, `techTree1876Data.ts` ve
`techTree1934Data.ts` sadece `name`/`description`'ı değiştiriyor). Örnekler (2026 ağacı):

| Tech | 2026 adı | Kartta çıkan resim |
|---|---|---|
| `mil_1` | Müşterek Ağ Merkezli Harp | `unit_era1_medieval_infantry` (ortaçağ piyadesi) |
| `mil_2` | SİHA & Otonom Sürü Doktrini | `unit_pikeguard_halberd` (kargılı muhafız) |
| `mil_4` | Entegre Gök Kubbe Savunması | `unit_siege_cannon_sahi` (Osmanlı şahi topu) |
| `mil_7` | Kıtalararası Seyir Füzesi & Ağ Harbi | `unit_heavy_cavalry_cuirassier` (zırhlı süvari) |

Yani "tank/füze araştırması, süvari-piyade resmi" şikâyeti birebir bu satırlardan geliyor.

### Kök neden 2 — `gameMode` hiç geçilmiyor
`FullScreenTechTreeModal.tsx:941`, `:1135`, `:1140` `getTechCardArtwork(tech)` çağırıyor; bileşenin elinde
`gameMode` prop'u olmasına rağmen fonksiyona verilmiyor. Fonksiyon da eşleşme bulamazsa
`techArtwork.ts:87-89` üzerinden **branch varsayılanına** düşüyor: `MILITARY → INFANTRY`.
Bu yüzden eşlemesi olmayan her askerî tech ortaçağ piyade tablosunu gösteriyor.

### Kök neden 3 — Bilim dalı askerî birlik resimleri gösteriyor
`SCIENCE` kartlarının 8 tanesi ordu/birlik görseli kullanıyor (`sci_5: unitLightArmorRecon`,
`sci_5b/sci_11b: unitAntitank`, `sci_6b: unitEra4Commando`, `sci_4b/sci_10b: shipEra3Ranged`).
Üstelik `adm_7…adm_12` görselleri `adm_1…adm_6` ile **birebir aynı** (6 kademe arayla tekrar).

Not: dosya adları da yanıltıcı — `units/unit_pikeguard_antitank.jpg` aslında modern bir tanksavar timi.
Sorun resimlerde değil, eşleme tablosunda.

### Çözüm
1. `getTechCardArtwork(tech, gameMode)` imzası; `TECH_ID_ARTWORK_MAP` yerine
   `(gameMode, techId)` kataloğu (veya `mode → era-shift` + `branch` kataloğu).
2. Zaten var olan semantik çözümleyiciyi yeniden kullan: `techUnlockIcons.ts` tech metninde
   `siha/uçak/füze/nükleer/uzay/tank/zırh/topçu/donanma` anahtar kelimelerini arıyor — kart görselinde de
   aynı çözümleyici çalışsın, böylece 2026'da `mil_2` SİHA görseli, `mil_7` füze görseli alır.
3. `SCIENCE` dalından birlik görsellerini çıkar; yerine gözlemevi/atölye/akademi/iletişim resimleri.
4. `techCardArtworkCatalog.test.ts`'i sıkılaştır: her senaryo için "modern tech'e ortaçağ resmi düşmesin"
   kuralı dosya adı kalıplarıyla (`era1/era2`, `halberd`, `cuirassier`, `sahi`) doğrulansın.

---

## 4. Bölünmesi gereken dosyalar (öncelik sırası)

| Dosya | Satır | Öneri | Risk |
|---|---:|---|---|
| `src/engine/warAndDiplomacy.test.ts` | 6.128 | savaş / diplomasi / koalisyon / barış olarak 4 dosya | Düşük |
| `src/uiFlows/uiE2EFlows.test.tsx` | 3.333 | akış başına ayır | Düşük |
| `src/map/nationFlagRenderer.ts` | 2.820 | `flags/data.ts` (çizim verisi) + `flags/draw.ts` (yardımcılar) + `FlagBadge.tsx` | Orta |
| `src/engine/polygonSubdivider.ts` | 1.667 | `subdivide/` altında geometri / tohum / iklim | Orta (topoloji) |
| `src/map/mapPolygonRenderer.ts` | 1.589 | dolgu, sınır, ordu, donanma katmanları | Orta (FPS) |
| `src/engine/ai/aiWartimeOperations.ts` | 1.543 | seferberlik / cephe / kuşatma | Orta |
| `src/components/hud/SelectedProvinceBar.tsx` | 1.539 | alt bileşenler + saf seçiciler | Düşük |
| `src/components/modals/AoH3CouncilModal.tsx` | 1.983 | sekme başına dosya | Düşük |
| `src/components/modals/UnifiedWarAndPeaceModal.tsx` | 1.647 | savaş özeti / barış şartları | Düşük |
| `src/types/game.ts` | 1.421 | `types/{nation,military,diplomacy,map,tech}.ts` | Düşük (tip-only) |
| `src/data/world2026Data.ts` | 1.826 | tohum tabloları / ülke metadatası / mod sabitleri | Düşük |
| `src/components/drawers/techCardArtworkCatalog.ts` | ~330 | `techArt/{modes,resolve}.ts` | Düşük |

Kural: **yaprak ve tip dosyalarından başla** (`types/game.ts`, test dosyaları, katalog), kartografi
(`mapPolygonRenderer`, `polygonSubdivider`) ancak profilleme sonrası bölünsün.

---

## 5. PixiJS mi, WebGL2 shader mı? — görüş

Kısa cevap: **şu an ikisi de değil; önce "yüzey katmanı" ayrımını yap.** Uzun cevap:

Sorun iki ayrı iş yükünden oluşuyor ve ikisi farklı araç istiyor:

1. **Vektör katmanı** (3.153 poligon, sınır çizgileri, etiketler, bayraklar, birim plakaları).
   Canvas 2D + `Path2D` + offscreen önbellek burada aslında iyi çalışıyor: çizgiler keskin, metin
   `fillText` ile hızlı, `ctx.clip`/gradient/blend desteği bedava. Bu katmanı PixiJS'e taşımak
   tüm kartografya görünümünü yeniden yazmak demek (gradient, clip, `multiply` blend, ölçekli
   `lineWidth`), karşılığında ölçülebilir bir kazanç garantisi yok.
2. **Yüzey katmanı** (kar, rölyef, okyanus dokusu, kuraklık, sis/savaş sisi). Asıl performans ve
   kalite problemi burada: her biri dünya ekstresinde 480×240–960×480 pişirilip büyütülüyor (§2).
   Bu iş CPU'da yapılmaya hiç uygun değil, GPU'da tek quad + fragment shader ile bedava.

| Yaklaşım | Kazanç | Maliyet | Risk | Karar |
|---|---|---|---|---|
| Tüm haritayı PixiJS'e taşı | Orta (batching) | Çok yüksek (~2.800 satır + görsel parite) | Yüksek | **Hayır** |
| Yalnız yüzey katmanını PixiJS `Mesh`+shader ile | Yüksek | Orta (+~150 kB bağımlılık, v8 API) | Düşük | Gereksiz |
| **Ham WebGL2 quad + GLSL** (bağımlılıksız, ~250 satır) | Yüksek (bulanıklık biter, CPU pişirme kalkar) | Orta | **Düşük** | **Evet** |
| İleride birim/efekt sprite'ları binlerce olursa PixiJS | Yüksek | Orta | Orta | Sonra değerlendir |

Uygulama sırası (her adım tek başına sevk edilebilir):
1. `MapSurfaceLayer` arayüzü: bugünkü Canvas 2D yüzey üretimini tek bir arayüzün arkasına al.
2. Aynı arayüzün **viewport tabanlı** Canvas 2D sürümünü yaz (§2.2) — WebGL olmadan da bulanıklık %80 azalır.
3. WebGL2 sürümünü ekle: fbm/dağ/kuraklık alanlarını GLSL'e taşı, kara maskesini yüksek çözünürlüklü
   tek doku olarak örnekle. Cihaz desteklemiyorsa (eski iOS, `webglcontextlost`) otomatik Canvas 2D'ye düş.
4. Ancak bundan sonra, ölçüm sonuçları hâlâ yetersizse vektör katmanı için PixiJS tartışılsın.

"webglshader2" ile kastedilen WebGL2 ise: evet, doğru yön — ama **tüm motoru değil, yüzey katmanını**
WebGL2'ye taşımak. iOS 15+ WebGL2'yi destekliyor; WebGPU'ya geçiş iOS'ta henüz yaygın değil, o yüzden
WebGL2 doğru hedef.

---

## 6. Önerilen uygulama sırası

| # | İş | Süre | Etki |
|---|---|---|---|
| 1 | Yunanistan 10m yama (adalar + Attika/Peloponez) | 0,5–1 gün | Yüksek görsel |
| 2 | Kış/yüzey dokularının çözünürlüğü + viewport tabanlı üretim | 1–2 gün | Yüksek görsel |
| 3 | Tech kart görsellerinin senaryo-farkında eşlenmesi | 1 gün | Yüksek görsel |
| 4 | Dosya bölme: `types/game.ts`, test dosyaları, `nationFlagRenderer` | 1–2 gün | Bakım |
| 5 | `MapSurfaceLayer` + WebGL2 shader yüzeyi | 3–5 gün | Performans + kalite |
| 6 | Dünya tabanı 50m (v1.8), ardından LOD döşeme | 1 hafta+ | Yapısal |
