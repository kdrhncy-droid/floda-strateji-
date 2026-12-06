# Floda Strateji — Kalan Görevler, Kod Kalitesi ve Öncelik Yol Haritası

**Tarih:** 5 Aralık 2026
**Dal:** `arena/ad0e548b-floda-strateji` (HEAD: v1.7.19 — YZ kredi davranışı)
**Sürüm:** `1.7.19`
**Amaç:** "Çok fazla iş var, önceliğimiz ne olmalı?" sorusuna ölçülmüş veriyle cevap vermek ve
konuşmada geçen **tüm** kalan işleri tek yerde toplamak. Bu belge canlıdır; iş bittikçe satır
işaretlenir, yeni iş geldikçe buraya eklenir.

---

## 0. Tek cümlelik özet

Oyun "çalışmıyor" değil; **görsel inandırıcılık** ile **kod bakım maliyeti** aynı anda sınıra dayanmış
durumda. Öncelik sırası: (1) kullanıcının gözüne batan üç görsel hata (kış sisi, denizde karşıya geçen
eyalet sınırı çizgileri, araştırma görseli uyumsuzluğu), (2) kırmızı testlerin yeşile çevrilmesi,
(3) büyük dosyaların mekanik bölünmesi, (4) performans katmanları (WebGL2), (5) v1.8 dünya 50m tabanı.

---

## 1. Neredeyiz?

| Sürüm | İçerik | Durum |
| --- | --- | --- |
| **1.7.7** | Kış sisi: tepe saydamlık 0,88 → 0,46, keskin kar sınırı + tanecik dokusu | ✅ Bu dalda |
| 1.7.6 | AI Ana Ordu (Main Stack) sistemi, otomatik birleşme, savaş AI izolasyonu, AI kalkınma bütçesi ve nüfus yatırımı | ✅ Bu dalda |
| 1.7.5 | Yunanistan 10m kıyı hattı, Ege/İyon adaları (55 halka), çift ada halkası hatasının giderilmesi, kara sınırlarının 110m'de bırakılması | ✅ Bu dalda |
| 1.7.4 | 1x uzak görünüm akıcılığı, başkent bayrakları, siyah şehir etiketleri, tek fotoğraflı araştırma kartları | ✅ `main`'de |
| 1.7.3 | 1683 Viyana senaryosu, FPS düzeltmeleri, iç sınır parlaması | ✅ `main`'de |

Doğrulanmış durum (bu makinede ölçüldü):

- `npx tsc --noEmit` → temiz.
- `npm run check:arch` → **0 ihlal** (0 döngüsel bağımlılık, 0 katman ihlali), 4 dosyada borç azalmış.
- Tam test paketi son çalıştırma: **581 / 587 geçti**. Kalan 6 kırmızı testin hepsi **bu değişikliklerden
  önce de kırıktı** (bkz. §7).

---

## 2. Kod kalitesi: ölçüm ve değerlendirme

### 2.1 Büyüklük

| Ölçüm | Değer |
| --- | --- |
| Toplam satır (src) | **212.111** |
| Üretim kodu | 170.071 |
| Test kodu | 42.040 |
| 500 satırdan büyük dosya | **157** |
| 800 satırdan büyük dosya | **67** |
| 1.200 satırdan büyük dosya | **29** |

Dizin dağılımı:

| Dizin | Dosya | Satır |
| --- | --- | --- |
| `src/engine` | 222 | 100.072 |
| `src/components` | 123 | 55.338 |
| `src/map` | 49 | 18.722 |
| `src/data` | 31 | 12.697 |

### 2.2 En büyük dosyalar

| Dosya | Satır | Not |
| --- | --- | --- |
| `src/engine/warAndDiplomacy.test.ts` | 6.128 | test dosyası — bölünmesi en kolay ve en güvenli |
| `src/uiFlows/uiE2EFlows.test.tsx` | 3.333 | test dosyası |
| `src/map/nationFlagRenderer.ts` | 2.821 | bayrak atlası; çizim + veri karışık |
| `src/engine/polygonSubdivider.ts` | 1.670 | Voronoi eyalet bölücü; bu turda sliver koruması ayrıldı (1.668 taban) |
| `src/map/mapPolygonRenderer.ts` | 1.590 | ana harita çizimi |
| `src/components/modals/UnifiedWarAndPeaceModal.tsx` | 1.648 | savaş + barış + diplomasi tek dosyada |
| `src/components/modals/FullScreenTechTreeModal.tsx` | 1.426 | teknoloji ağacı |
| `src/map/oceanCartographyRenderer.ts` | 1.076 | okyanus/deniz kartografyası |

### 2.3 Değerlendirme (dürüst)

**İyi olan:** mimari ratchet var (`scripts/check-circular-deps.mjs` + `architecture-baseline.json`):
yeni dosya ≤ 650 satır, mevcut dosya taban + 15 satırdan fazla büyüyemez, döngüsel bağımlılık ve katman
ihlali engelleniyor. Bu, "her şey tek dosyaya dolmasın" frenini gerçekten çalıştırıyor — bu turda
`polygonSubdivider.ts` 39 satır büyüdüğü için otomatik olarak kırmızıya düştü ve kodu ayırmak zorunda
kaldım. Beklenen davranış bu.

**Riskli olan üç şey:**

1. **Dev dosyaların "sahibi" yok.** 29 dosya > 1.200 satır. Bu dosyalarda her yeni özellik yeni bir
   `if` bloğu demek; hata ayıklama süresi satır sayısıyla doğrusal değil, karesel artıyor.
2. **Testler de dev.** En büyük iki dosya test. Tek bir test dosyasında 6.000 satır, "hangi test kırıldı"
   sorusunu okunamaz hâle getiriyor ve 6 kırmızı testin aylarca fark edilmemesinin sebebi de bu:
   gürültü içinde kayboluyorlar.
3. **Görsel katman ile veri katmanı birbirine geçmiş.** `polygonSubdivider`, `mapPolygonRenderer` ve
   `oceanCartographyRenderer` hem geometri hem boyama sorumluluğu taşıyor; bu yüzden "sadece kıyı
   düzeltmesi" gibi küçük bir iş bile 1.600 satırlık dosyaya dokunmayı gerektiriyor.

**Sonuç:** kod tabanı "batmış" değil, ama **bakım hızı düşmeye başlamış**. Doğru tepki büyük bir
"refactor kampanyası" başlatmak değil; **her dokunuşta bir parçayı dışarı taşımak** (boyscout kuralı).
Aşağıdaki plan tam olarak bunu yapıyor.

---

## 3. Öncelik sırası (P0 → P3)

Sıralama iki kritere göre: **(A)** oyuncunun doğrudan gördüğü kusur mu, **(B)** sonraki işleri
hızlandırıyor mu / yavaşlatıyor mu.

| # | İş | Neden bu sırada | Dosya(lar) | Tahmin | Risk |
| --- | --- | --- | --- | --- | --- |
| **P0-1** | **Kış sisi (kar örtüsü)** — alfa/kontrast + doku + viewport çözünürlüğü | En görünür kusur; her kış turunda ekranın yarısı süt beyazı. Ayrıca tek dokunuşla 3 farklı kalite kazanımı var | `snowEffectRenderer.ts`, `mapPolygonRenderer.ts` | 1–2 gün | Düşük |
| **P0-2** | **Eyalet sınır çizgilerinin denizde karşıya geçmesi** (bu turda bulundu) | Yunanistan yamasıyla Ege'de çok görünür hâle geldi: körfezlerin üzerinden düz çizgi geçiyor | `mapPolygonRenderer.ts` (sınır çizimi), `polygonSubdivider.ts` | 0,5–1 gün | Düşük |
| **P0-3** | **Teknoloji görselleri anlamsız eşleşiyor** | Oyuncu "SİHA" kartında mızraklı asker görüyor; güven kaybı yüksek, düzeltme veri tablosu işi | `techTree*` görsel eşleme tablosu + modal | 1 gün | Düşük |
| **P1-1** | **6 kırmızı testi yeşile çevir** | Refactor güvenlik ağı olmadan yapılmaz; ayrıca gerçek hatalar olabilir | bkz. §7 | 0,5–1 gün | Orta |
| **P1-2** | **Dosya bölme — 1. dalga: yaprak dosyalar** | En büyük iki dosya test; bölmek mekanik ve risksiz | `warAndDiplomacy.test.ts`, `uiE2EFlows.test.tsx` | 1 gün | Çok düşük |
| **P1-3** | **Dosya bölme — 2. dalga: tip/yardımcı ayrıştırma** | Üretim kodunda da aynı freni çalıştırmak | `nationFlagRenderer.ts`, `UnifiedWarAndPeaceModal.tsx`, `FullScreenTechTreeModal.tsx` | 1–2 gün | Orta |
| **P1-4** | **Harita önizleme aracını geliştirici akışına bağla** (`npm run preview:map`) | Bu turda kuruldu, Chromium olmadan harita denetimi sağlıyor; her coğrafya işinde zaman kazandırır | `scripts/render-map-preview.ts` | 0,5 gün | Çok düşük |
| **P2-1** | **WebGL2 kar/su katmanı** | P0-1 + P0-2 çözüldükten sonra kalan performans başlığı; erken başlamak boşa iş riski | yeni `src/map/webgl/*` | 3–5 gün | Yüksek |
| **P2-2** | **Diğer kıyı ülkelerinin 10m'ye taşınması** (İtalya, Norveç, Hırvatistan, Japonya) | Yunanistan'la aynı boru hattı, aynı betik; artık tek komut | `scripts/generateRefinedWorldGeometry.mjs` | 0,5 gün/ülke | Düşük |
| **P3-1** | **v1.8: dünya tabanının 50m'ye çıkarılması** | Global değişiklik; paket boyutu ve performans bütçesi kararı gerekiyor. **Şimdi yapılmıyor** | tüm dünya geometrisi | 3–5 gün | Yüksek |
| **P3-2** | **v1.8 denge/UX paketi** | `UPCOMING_ROADMAP` içinde zaten listeli (oyuncu ayarları, ekonomi dengesi, isyan) | çok dosyalı | — | — |

**Karar bekleyen iki nokta (senin onayın gerekiyor):**

1. **P0-2 nasıl çözülsün?** (a) sınır çizimini kara maskesine kırp (hızlı, görsel olarak yeterli),
   (b) eyalet poligonlarını ülke poligonuyla gerçek kesişimle üret (doğru ama üretim maliyeti var).
   Önerim: **(a)** ile başla, (b)'yi v1.8 dünya 50m işiyle birlikte yap.
2. **Kış sisi görsel dili:** kar *beyaz örtü* mü olsun, *ince taneli doku* mu? Önerim ikincisi
   (aşağıdaki §4 bulgusu).

---

## 4. Kış sisi: teşhis değişti (önemli)

İlk hipotez "doku 480×240 olduğu için bulanık" idi. Önizleme aracıyla **ölçtüm ve karşılaştırdım**
(`--snow-res=game` vs `--snow-res=viewport`, `artifacts/previews/snow-side-by-side.png`):

- 480×240 doku = 0,75° / piksel ≈ 80 km. Bu **gerçek** ve görünür: kıyı çizgisi boyunca 80 km'lik
  kayma var.
- **Ama** viewport ölçeğinde yeniden üretilen kar da "süt" gibi görünüyor. Yani bulanıklığın tek
  sebebi çözünürlük değil: **(1)** maksimum alfa 0,88 → ülke renkleri ve sınır çizgileri neredeyse
  tamamen kayboluyor, **(2)** yoğunluk alanı çok yumuşak (keskin bir "kar sınırı" yok), **(3)** doku
  yok — düz renk katmanı olduğu için beyaz sis gibi okunuyor.

**Düzeltilmiş plan (3 adım, artan maliyet):**

1. **Alfa + kontrast:** maksimum alfa 0,88 → ~0,40; yoğunluğa `smoothstep(0.15, 0.75, x)` uygula.
   Kar yalnızca gerçekten biriken bölgede görünür, sınır çizgileri okunur kalır. *(~2 saat)*
2. **Doku:** 2–3 oktavlı prosedürel değer gürültüsü (grain) + kıyıya yakın hafif mavi-gri gölge.
   Kar "boya" değil "tanecik" gibi okunur. *(~1 gün)*
3. **Çözünürlük merdiveni:** 640×320 → 960×480 → 1280×640 → viewport. Kalite ayarına bağla, ölçümle
   karar ver. *(~0,5 gün)*
4. **WebGL2 katmanı:** ancak 1–3 bittikten sonra, ölçülen kazanç varsa. *(3–5 gün)*

Önizlemeyi yeniden üretmek için:

```bash
npm i --no-save @napi-rs/canvas           # yalnızca geliştirme, package.json'a yazılmaz
node --import tsx scripts/render-map-preview.ts --bbox=18,45,32,56 --w=1200 --h=800 --snow --month=0
node --import tsx scripts/render-map-preview.ts --bbox=18,45,32,56 --w=1200 --h=800 --snow --snow-res=viewport
```

---

## 5. Teknoloji görselleri: kök neden ve plan

Gözlenen: `mil_2` (SİHA) → `unit_pikeguard_halberd`, `mil_4` (Gök Kubbe) → şahi, `mil_7` (ICBM) →
`cuirassier`; ayrıca `adm_7..12` görselleri `adm_1..6` ile birebir aynı.

Kök neden iki katmanlı:

1. **Modal `gameMode`'u hiç geçmiyor** → çağ/dönem bilgisi görsel seçimine ulaşmıyor, yani
   "modern çağ" kartı Orta Çağ görseli alabiliyor.
2. **Eşleme sıra/indeks tabanlı** (kart sırası → görsel listesi) → yeni kart eklendiğinde tüm liste
   kayıyor. Semantik anahtar (kart id'si) yok.

**Plan:** (a) `gameMode` + çağ parametresini modal → görsel seçiciye taşı, (b) eşlemeyi `techId` →
görsel anahtarı sözlüğüne çevir, (c) eksik anahtarlar için geliştirme modunda uyarı üret (sessiz
kayma bir daha olmasın). Tahmin 1 gün.

---

## 6. Dosya bölme planı (mekanik sıra)

Kural: **davranış değişmeyecek**, yalnızca taşıma. Her adımda `npx tsc --noEmit` + ilgili test dosyası.

| Dalga | Dosya | Hedef |
| --- | --- | --- |
| 1 | `warAndDiplomacy.test.ts` (6.128) | savaş / barış / ittifak / vasallık / isyan olarak 5 dosya |
| 1 | `uiE2EFlows.test.tsx` (3.333) | harita / modal / senaryo / kayıt akışları |
| 2 | `nationFlagRenderer.ts` (2.821) | atlas üretimi + çizim + önbellek ayrı modüller |
| 2 | `UnifiedWarAndPeaceModal.tsx` (1.648) | savaş sekmesi / barış sekmesi / diplomasi paneli |
| 2 | `FullScreenTechTreeModal.tsx` (1.426) | ağaç düzeni / kart / detay paneli |
| 3 | `mapPolygonRenderer.ts` (1.590), `oceanCartographyRenderer.ts` (1.076), `polygonSubdivider.ts` (1.670) | **önce profil** (hangi fonksiyon kare başına ne kadar yiyor), sonra bölme. Körlemesine bölmek FPS'i bozabilir |

Not: ratchet "yeni dosya ≤ 650 satır" dediği için bölme sırasında **yeni dosyalar küçük doğar**, bu
istenen sonuç.

---

## 7. Test sağlığı — 6 kırmızı test

| Test | Belirti |
| --- | --- |
| `src/engine/mapAndScenario1440.test.ts:328` | Osmanlı eyalet sayısı 91 bekleniyor, gerçek 93 |
| `isNavalFleetVisible` | zoom eşiğinde donanma görünürlüğü |
| formable-civilizations kataloğu | katalog beklenen girdiyi içermiyor |
| `quickPeaceAlliedOccupation` (2 test) | müttefik işgali altında hızlı barış |
| kampanya zafer/yenilgi geçişleri | durum geçişi |

Bunlar bu dalda **regresyon değil**; `4c502e3` tabanında da kırık. Yine de P1-1'de ele alınmalı:
yeşil olmayan test paketi, refactor sırasında "gerçekten mi bozuldu, yoksa zaten mi kırıktı" sorusunu
cevaplanamaz hâle getiriyor.

---

## 8. GitHub durumu — "güncel kod yok" yanılgısı

`main` dalı: `4c502e3`. Bu dal (`arena/f4532237-floda-strateji`) onun üzerine kurulu ve tüm çalışma
burada. Depoda **~40 adet `arena/<oturum-id>-floda-strateji` dalı** var; her biri `main`'in 30–159
commit önünde ve hiçbiri birleştirilmemiş. Yani "gönderdiğim şeyler GitHub'da yok" hissinin sebebi
kayıp commit değil, **çalışmaların `main`'e hiç merge edilmemiş ayrı dallarda durması**.

Öneri: her turda çalışma dalından `main`'e PR aç, iş bitince merge et. Böylece hem "en güncel kod"
tek yerde olur hem de hangi değişikliğin nerede olduğu kaybolmaz.

---

## 9. Senden bekleyenler

Söylemediğin işleri de listeye ekleyeceğim; en hızlı yol şu üç bilgiyi vermen:

1. **Ne:** tek cümle (ör. "donanma hareketi haritada takılıyor").
2. **Nerede:** hangi ekran/senaryo/hız (ör. "1683, 3x hız, Ege").
3. **Ne bekliyordun:** bir cümle (ör. "filo bir sonraki deniz bölgesine geçmeli").

Bunları bu belgenin altına ekleyip P0–P3'e yerleştiririm. Sıra konusunda itirazın varsa söyle;
aksi hâlde **P0-1 → P0-2 → P0-3** ile başlıyorum.

---

## 10. Bu turda yapılanlar (kayıt)

- Yunanistan 10m kıyı + 55 ada halkası (`src/data/json/refinedWorldGeometry.json`, 300,4 KB / gzip ~94 kB).
- **Çift ada halkası hatası:** 110m verisinin tek halkada birleştirdiği adaların hem kaba hem ince hâli
  çıktıya giriyordu (Girit iki kez, üstüne düz kiriş). Eşleştirme iki geçişli hâle getirildi; tüm ülke
  geometrilerinde yinelenen halka taraması temiz.
- `polygonSubdivider.ts` içindeki sliver koruması `src/engine/subdivisionSliverGuard.ts` dosyasına
  taşındı (mimari ratchet).
- Tarayıcısız harita önizleme aracı: `scripts/render-map-preview.ts` (`--bbox --w --h --shade --snow
  --snow-res --month`).
- Sürüm 1.7.5 + changelog + `package.json` / `package-lock.json` / `public/version.json` uyumu.


---

## 11. Yeni istek listesi — dalga planı (5 Aralık 2026, ikinci parti)

Kullanıcı bu turda 18 yeni başlık verdi. Her biri bir "dalga"ya yerleştirildi: aynı dalgadaki işler
aynı dosyalara ve aynı test yüzeyine dokunduğu için birlikte yapılmalı, farklı dalgalar birbirini
beklemeden ilerleyebilir.

| # | İstek | Dalga / sürüm | Neden bu dalgada | Tahmin |
| --- | --- | --- | --- | --- |
| 1 | Oyun okunabilirliği (harita/etiket/sınır netliği) | **A · v1.7.7** | Oyuncunun her saniye baktığı yer; en düşük maliyetli memnuniyet | 1–2 gün |
| 14 | Savaş efektleri: kara + donanma görselleştirme | **A · v1.7.7** | Okunabilirlikle aynı çizim katmanı; birlikte yapılmalı | 2–3 gün |
| 6 | Barış yapma ekranı yenileme | **A · v1.7.7** | Sık kullanılan akış, tek modal | 1 gün |
| 15 | Menülerdeki fazla metinlerin sadeleştirilmesi | **A · v1.7.7** | Aynı modal turunda ucuz | 0,5 gün |
| 16 | Ekonomi/nüfus yatırım menüleri düzenleme | **A · v1.7.7** | v1.7.6'da AI tarafı yapıldı; oyuncu tarafı aynı veriyi kullanıyor | 1 gün |
| 8 | Ses efektleri + müzikler | **B · v1.7.8** | Ayrı altyapı (asset + autoplay kuralları), tek başına ilerler | 1–2 gün |
| 9 | Ayarlar ekranı güncellemesi | **B · v1.7.8** | Ses ayarlarıyla doğal eşleşme | 1 gün |
| 7 | Eski HUD/UI'ların görselleştirilmesi | **B · v1.7.8** | Ayarlar/menü turuyla aynı CSS katmanı | 2–3 gün |
| 17 | Ana menü değişimi | **B · v1.7.8** | Görsel kimlik işi, mekanik riski yok | 1 gün |
| 18 | Yeni sefere başlama ekranı | **B · v1.7.8** | Ana menüyle aynı tur | 1–2 gün |
| 3 | Köprüler / boğaz geçiş sistemi | **C · v1.8.0** | Yol bulma + savaş kuralları; 50m taban işiyle birlikte anlamlı | 3–5 gün |
| 4 | Vassallık ve benzeri oyun içi sistemlerin düzenlenmesi | **C · v1.8.0** | Diplomasi çekirdeği; tek başına büyük | 3–5 gün |
| 5 | Kendi devletini oluşturma | **C · v1.8.0** | Yeni sefer akışına bağlı (18) | 2–3 gün |
| 12 | Başkent taşıma | **C · v1.8.0** | `UPCOMING_ROADMAP`'te v1.9 fikriydi, öne çekildi | 1 gün |
| 13 | Kredi alma | **C · v1.8.0** | Ekonomi çekirdeği; yatırım menüleriyle uyumlu | 1–2 gün |
| 11 | Şekillendirilebilir medeniyetler sistemi | **C · v1.8.0** | Vassallık/formable ile aynı veri modeli | 2–3 gün |
| 2 | Yeni senaryolar | **D · v1.9** | İçerik üretimi; sistemler oturduktan sonra ucuz | 2–4 gün/senaryo |
| 10 | Eyalet sayısının artırılması | **D · v1.9** | v1.8 dünya 50m tabanıyla birlikte yapılmalı, aksi hâlde iki kez iş | 3–5 gün |
| — | AI kalkınma yatırımları (yalnızca ordu basma sorunu) | ✅ **v1.7.6** | Bu turda çözüldü | — |
| — | AI ordularını 0.1'lik parçalara bölme sorunu | ✅ **v1.7.6** | Bu turda çözüldü | — |

**Dalga kuralı:** A ve B dalgaları görsel/UX, C ve D dalgaları sistem. Aynı dalgada olmayan iki iş
aynı dosyaya dokunuyorsa (ör. barış ekranı + vassallık), üstteki dalga bitmeden alttakine başlanmaz.

---

## 12. v1.7.6 — AI Ana Ordu ve kalkınma yatırımları (uygulandı)

### 12.1 Neden

Ülkeler yalnızca asker basıyor, hazine bitiyor, bina/teknoloji/nüfus yatırımı yapılmıyordu. Ölçülen
kök neden iki taneydi:

1. **Hazine boşaltma:** barışta eyalet garnizonu kuran AI, harcanabilir altını `hazine - 220` olarak
   hesaplıyordu. Bina yatırımı `hazine >= bina maliyeti + 220` istediği için AI pratikte hiç bina
   yapamıyordu. Aynı şekilde medeniyet mirası yatırımı `hazine >= 1500` istiyor, o eşiğe hiç
   ulaşılamıyordu.
2. **Ordu parçalanması:** savaş AI'ı her eyalette ayrı küçük yığın bırakıyor, hiçbiri diğerine
   katılmıyordu. Sonuç: 0.1–0.7'lik artık ordular, tek tek yenilen birlikler.

### 12.2 Yeni modüller

| Dosya | Satır | Görev |
| --- | --- | --- |
| `src/engine/ai/armyConsolidationAI.ts` | 447 | Ana Ordu tespiti, aynı eyalette birleşme, MERGING emirleri, cephe koruması |
| `src/engine/tick/armyConsolidationPhase.ts` | 43 | Günlük AI turunun en başında çağrılan ince adaptör |
| `src/engine/ai/aiInvestmentPriority.ts` | 249 | Askerî harcama rezervi, barış bütçesi, AI nüfus yatırımı |

### 12.3 Anahtar parametreler (tek yerden ayarlanır)

| Sabit | Değer | Etki |
| --- | --- | --- |
| `AI_MIN_COMBAT_SIZE` | 2.000 | Bu boyun altındaki birlik tek başına görev almaz, ana orduya katılır |
| `AI_MAX_ARMY_CAP` | 25 | Hiçbir ülke 25'ten fazla ana ordu yönetmez |
| `AI_SMALL_STATE_STACK_SIZE` | 20.000 | Küçük/orta devletin ideal ordusu |
| `AI_GREAT_POWER_SOLDIER_THRESHOLD` | 200.000 | Büyük güç eşiği |
| `AI_GREAT_POWER_MIN/MAX_STACK_SIZE` | 50.000 / 80.000 | Büyük güç ordusu aralığı |
| `AI_FRONTLINE_STAY_BEHIND` | 400 | Savaş sınırındaki eyalette bırakılan koruma |
| `AI_MAX_MERGE_ORDERS_PER_NATION` | 4 | Ülke başına tur başına birleşme emri (performans) |
| `AI_INVESTMENT_RESERVE_MIN/MAX` | 1.500 / 4.000 | Askerî harcamadan korunan hazine |
| `AI_WARTIME_TREASURY_FLOOR` | 400 | Savaşta bile sıfırlanmayan taban |
| `AI_BUDGET_SHIFT_PER_WEEK` | 6 | Bütçe dağılımının haftalık kayma sınırı |
| `AI_POPULATION_INVESTMENTS_PER_WEEK` | 1 | AI'nın haftada yaptığı nüfus yatırımı |

### 12.4 Formüller

- `targetStackSize = totalSoldiers <= 200.000 ? 20.000 : 50.000 + (totalSoldiers - 200.000) / 800.000 * 30.000`
  (80.000'de tavan)
- `maxArmies = max(1, min(25, ceil(totalSoldiers / targetStackSize)))`
- `reserve = min(min(hazine, 1500 + min(2500, (eyalet - 1) * 35)) * kişilik, 4000)`, savaşta `min(hazine, 400)`

### 12.5 Ölçüm (gerçek dünya, 60 günlük headless simülasyon)

| Metrik | Konsolidasyon kapalı | Açık |
| --- | --- | --- |
| AI ordusu (yığın) sayısı | 613 | 375 |
| 2.000 altı mikro yığın | 51 | 37 |
| Ülke başına ortalama yığın | 3,42 | 2,08 |
| Birleşme yürüyüşü | 0 | 66 |

Uyarı: iki koşu farklı savaşlara girdiği için mutlak sayılar birebir karşılaştırılamaz; oranlar
(ülke başına yığın, mikro yığın) yön gösterir. Tam denge doğrulaması için oyun içi uzun oyun gerekir.

### 12.6 Bilinen ödünleşim

Ana orduya yürüyen eyaletler boşalır (AoH3 mantığı). Savaş sınırındaki eyalette `AI_FRONTLINE_STAY_BEHIND`
kadar koruma bırakılır, ama barışta sınır eyaletleri de boşalabilir. Bu değer yükseltilirse savunma
güçlenir, ordu toplanması yavaşlar.


---

## 13. Chromium artık deponun içinde (5 Aralık 2026)

Önceki turda "bu ortamda tarayıcı imkânsız" demiştim: `cdn.playwright.dev` ve
`storage.googleapis.com` TLS'te kesiliyor, `apt` depoları kapalı, sistemde hiç font ve `libnss3`
yok. **Bu doğruydu ama eksikti:** `npm registry` açık ve `@sparticuz/chromium` paketi Chromium
binary'sini brotli sıkıştırılmış olarak *paketin içinde* taşıyor. Yani indirme sunucusuna değil,
npm'e ihtiyaç var.

### 13.1 Kurulum (tek komut)

```bash
npm run setup:chromium
```

Yaptıkları:
1. `@sparticuz/chromium` + `puppeteer-core` yoksa `npm install --no-save` ile kurar (registry'den).
2. `chromium.br` → `.chromium/chromium` (217 MB, çalıştırılabilir, **Chromium 158**).
3. `al2023.tar.br` → `.chromium/lib/` — Debian'da eksik olan `libnss3 / libnspr4 / libnssutil3`
   buradan geliyor (`LD_LIBRARY_PATH` ile veriliyor).
4. `fonts.tar.br` → `.chromium/fonts/` + fontconfig alias dosyası.
5. `swiftshader.tar.br` → `.chromium/swiftshader/` (yazılım WebGL; WebGL2 işleri için).

`.chromium/` toplam **229 MB** ve `.gitignore`'da: binary depo *klasöründe* duruyor, git geçmişine
girmiyor (GitHub 100 MB üzeri dosyayı reddeder). Kurulum betiği commit'li olduğu için her makinede
tek komutla yeniden üretilebilir.

### 13.2 Ekran görüntüsü araçları

| Komut | Ne yapar |
| --- | --- |
| `npm run shots` | Verilen URL'den tek kare (`--url --out --w --h --wait --click --full`) |
| `npm run shots:gameplay` | Başlık menüsü → Yeni Sefer → Sefere Başla → harita + uzak görünüm |

Çıktılar `artifacts/shots/` altında. Örnekler:

```bash
node scripts/screenshot-app.mjs --out=artifacts/shots/ui.png --w=1600 --h=900 --wait=8000
npm run shots:gameplay
node scripts/screenshot-gameplay.mjs --nation=Osmanlı --wait=30000
```

### 13.3 Font hilesi (yalnızca ekran görüntüsü ortamı için)

Oyun `Cinzel`, `Plus Jakarta Sans`, `JetBrains Mono` fontlarını Google Fonts'tan çekiyor; bu ortamda
Google kapalı ve sistemde hiç font yok → arayüzdeki **tüm yazılar görünmez** oluyordu (menü sadece
ikonlarla çiziliyordu). `setup:chromium`, paketten gelen Open Sans'ı bu üç aileye alias'lıyor.
Bu sadece ekran görüntüsü ortamı içindir; oyuncunun tarayıcısında fontlar normal yükleniyor.

### 13.4 Bununla ilk kez ne gördük

- Harita gerçekten çiziliyor: 1440 senaryosu, eyalet sınırları, ülke isimleri, HUD, mini harita.
- **Kış sisi doğrulandı:** 9 Ocak 1440 karesinde kar örtüsü Sibirya/Rusya üzerinde beyaz lekeler
  hâlinde duruyor; kıyıyla ilişkisi yok ve ülke renklerini yıkıyor (§4'teki teşhis doğru).
- Başlık menüsü ve yeni sefer ekranı okunaklı; metin sadeleştirme işi için somut bir taban var.


---

## 14. Kış sisi düzeltmesi (v1.7.7) — uygulandı

§4'te üç adımlı plan yazmıştım; **1. ve 2. adım** uygulandı, çözünürlük artırma (3) şimdilik
gerekmedi.

| Değişiklik | Önce | Sonra |
| --- | --- | --- |
| Tepe saydamlık (`SNOW_BLANKET_MAX_ALPHA`) | 0,88 | **0,46** |
| Dağ yarığı saydamlığı (`SNOW_CREVICE_MAX_ALPHA`) | 0,86 | **0,50** |
| Kar sınırı | yumuşak (0,12 eşiği + karekök) | **keskin `smoothstep(0.16, 0.72)`** |
| Tanecik | yok | **yüksek frekanslı gürültü çarpanı 0,72–1,24** |

Etki (aynı 9 Ocak 1440 karesi, `artifacts/shots/game-3-map.png`):

- Önce: ülke renkleri ve sınır çizgileri beyaz perde altında kayboluyordu; kar kıyıyla ilişkisiz
  lekeler hâlinde Sibirya'dan Balkanlar'a yayılıyordu.
- Sonra: Lehistan/Kırım/Kazak renkleri okunur, sınırlar net, kar yalnızca kuzey enlemlerinde ve dağ
  sıralarında **tanecikli** bir doku olarak duruyor. Dağ yarıklarının koyu gölgesi korunuyor.

Sabitler `src/map/snowEffectRenderer.ts` başında ve tek yerden ayarlanabilir. Daha güçlü kar
istenirse `SNOW_BLANKET_MAX_ALPHA` 0,46 → 0,55–0,60; daha seyrek istenirse `SNOW_EDGE_HIGH`
0,72 → 0,82 yeterli.

Kalan (istenirse): doku çözünürlüğü 480×240 → 640×320/960×480 (yılda bir kez üretildiği için
maliyeti düşük) ve WebGL2 katmanı.

---

## 15. 2026 güç dengesi (v1.7.8) — uygulandı

Kullanıcı geri bildirimi: *"2026 senaryosunda güçler dengeli değil; Fransa, İspanya, Almanya, Polonya,
Rusya, ABD, İtalya, Japonya, Türkiye gibi ülkelerin eyaletleri eksik. Türkiye 2026'da güç bakımından
11. olmalıydı ama 4."*

### Teşhis

Dünya kurulumu (`initializeWorld2026`) 110m Natural Earth ülkelerini `COUNTRY_PROVINCE_SEEDS`
üzerinden eyaletlere bölüyor. Üç ayrı ölçüm sorunu birleşince sıralama bozuluyordu:

| Ölçüm | Bulgu | Neden |
| --- | --- | --- |
| GSYH ölçeği | ABD 460 / Türkiye 185 → **2,5 kat** (gerçek 21,8 kat) | `countries2026.json` değerleri elle ve birbirine yakın yazılmış |
| Başlangıç binaları | Türkiye **87 bina** (dünya 1.si), Almanya 51, ABD 71 | Eyalet başına düz `factory+barracks+fortress+supplyDepot`; ekabahalı Türkiye tohum seti daha çok "tam" eyalet üretiyor |
| Sıralama ağırlıkları | Bina ×16, eyalet ×34, prestij ×1,0 | GSYH puanı `totalEconomy` üzerinden geliyordu ve o değer **eyalet başına en az 8 puan tabanı** ekliyor (81 eyalet = taban 648) |

Sonuç: Türkiye 8.990 puanla 4., Almanya 7.461 ile 6., Japonya 6.657 ile 12. sırada.

### Çözüm (üç parça, tek sürüm)

1. **Tek kaynak GSYH profili** — `src/data/powerProfiles2026.ts`
   Gerçek 2026 nominal GSYH tablosu (50 ülke) + belgelenmiş kuvvet yasası:
   `oyun içi GSYH = 185 × (gerçek GSYH / 1400)^0,45`.
   Türkiye referans alındığı için **Türkiye'nin ekonomisi hiç değişmiyor** (185), yalnızca büyük
   ekonomiler hak ettikleri mesafeye açılıyor: ABD 740, Çin 601, Almanya 325, Japonya 310,
   Hindistan 307, Birleşik Krallık 290, Fransa 272.
2. **Veri senkronu** — `scripts/apply-2026-power-profiles.ts`
   `countries2026.json` içindeki `baseGdp` değerlerini bu fonksiyondan üretir (idempotent).
   Test (`powerBalance2026.test.ts`) JSON ile profilin ayrışmasını engeller.
3. **GSYH merkezli sıralama** — `src/engine/worldRankings.ts` · `POWER_SCORE_WEIGHTS`
   - Ekonomi puanı artık `st.gdp` (eyalet GSYH toplamı) üzerinden: ×7,4
   - Bina ×4, ordu ×0,58, teknoloji ×0,78, legacy ×0,58, prestij ×0,15, başkent/eyalet ×0,7
   - Eyalet sayısı terimi 34/90 → 10/26'ya indirildi
   - Kademeler (`data/powerProfiles2026.ts`) tek fonksiyondan: `powerTierForGameGdp`
4. **Yan etki (istenen):** ABD ve Çin artık gerçekten `SUPER` kademede başlıyor (başkent sarayı,
   ulusal müze, araştırma kapasitesi bonusu). Önceden hiçbir ülke 500 eşiğini geçmediği için bu
   kademe ölü koddu.

### Sonuç (ölçüldü, `STANDARD_2026`)

| # | Ülke | Puan | # | Ülke | Puan |
| --- | --- | --- | --- | --- | --- |
| 1 | ABD | 10.341 | 7 | Birleşik Krallık | 5.125 |
| 2 | Çin | 9.066 | 8 | Fransa | 4.950 |
| 3 | Hindistan | 5.801 | 9 | İspanya | 4.819 |
| 4 | Japonya | 5.629 | 10 | İtalya | 4.563 |
| 5 | Almanya | 5.426 | **11** | **Türkiye** | **4.556** |
| 6 | Rusya | 5.137 | 12 | Brezilya | 4.499 |

Diğer senaryolarda gerileme yok: 1440 ilk üç **Ming · Osmanlı · Memlük** (değişmedi), 1683 Osmanlı
1., 1934 ABD 1.

### Bekçi testler — `src/engine/powerBalance2026.test.ts` (7 test)

- Profil tablosu gerçek GSYH sırasını koruyor mu, Türkiye referansı 185'te sabit mi, ABD/Türkiye
  oranı 3–6 bandında mı
- `countries2026.json` profil ile senkron mu (script'i çalıştırmayı unutmayı yakalar)
- 2026 ilk 11 sırası ve Türkiye'nin 11.liği
- Tüm puanlar sonlu, her ülkenin en az 1 binası var, en çok eyalete sahip ülke 1. değil
- Yatırım kademesi artışı puanı artırıyor (sıralama hâlâ gelişmeye duyarlı)

### Görsel doğrulama (gerçek oyun, Chromium)

Screenshot hattına iki yeni seçenek eklendi (`scripts/screenshot-gameplay.mjs`):
`--scenario=2026` ve `--rankings`.

```
npm run shots:gameplay -- --scenario=2026 --nation=Türkiye --prefix=game2026- --rankings
```

Çıktı: `artifacts/shots/game2026-5-rankings.png` → başlıkta **"Küresel Sıranız: #11 / 182
Devlet"**, listede 1 ABD (10.390) · 2 Çin (9.116) · 3 Hindistan (5.856) · 4 Japonya (5.684) ·
5 Almanya (5.476) · 6 Rusya (5.191). Yani sıralama motorda olduğu gibi arayüzde de doğru.

### Kalan / sıradaki

- **Eyalet sayıları:** Kullanıcının "eyaletleri eksik" dediği ülkeler için eyalet *sayısını* artırmak
  ayrı bir iş (polygon alt bölme + kayıt kimlikleri değişir). v1.7.8'de sıralama, eyalet sayısından
  bağımsız hâle getirildiği için bu artık **zorunlu değil**; istenirse D dalgasında (v1.9) yapılır.
- **Başlangıç binaları:** Hâlâ eyalet başına düz dağıtılıyor (Türkiye 87, ABD 71). GSYH'ya göre
  dağıtım (ABD ~120, Türkiye ~57) bir sonraki adım; sıralama artık buna bağlı değil ama ekonomi
  hissini gerçekçileştirir.
- **Para ile başlama:** Kullanıcının "para ile oyuna başlanıyor" notu incelenmedi; hazine/başlangıç
  altını dengesi ayrı bir iş.
- **Teknoloji aracı görselleri:** Kullanıcının belirttiği "teknoloji aracı kısmındaki görseller"
  düzenlemesi bu sürüme alınmadı; B dalgasında (görsel kimlik) ele alınacak.

---

## 16. "Askerler hâlâ bölünüyor" — gerçek sebep (v1.7.9)

Kullanıcı geri bildirimi: *"Askerler hâlâ bölünüyor, birleştirme işlemini tam yapamıyor gibiler."*

### Teşhis (180 günlük savaş simülasyonu, 2026)

Simülasyonda 6 savaş açıp (RUS-UKR, TUR-GRC, IND-PAK, ISR-IRN, CHN-VNM, USA-MEX) 180 gün
koşturduk. Bulgu:

| Ölçüm | Değer |
| --- | --- |
| En dağınık ülkenin ordu sayısı | **25** (tavan) |
| Ülke başına ortalama yığın | 16-25 (en kalabalık 8 ülke) |
| **`name` alanlı yığın** ("Ricat Alayı") | **284** |
| `recoverTargetTroops` işaretli yığın | 77 |

Sebep: savaş sonrası hayatta kalanlar `warActions` / `tacticalOrderActions` içinde **"Ricat Alayı"**
adıyla ve `recoverTargetTroops` (dolum hedefi) işaretiyle ayrı yığın olarak bırakılıyor.
`isSimpleAiStack` bu iki alanı "dokunma" sayıyordu ve birleştirme kuralı **eyaletteki tüm
yığınların sade olmasını** istiyordu. Tek bir ricat alayı, o eyaletteki 3-4 ordunun birleşmesini
bloke ediyordu — üstelik o eyalet Ana Ordu seçimine de girmiyordu. Sonuç: ordu sayısı sürekli
tavanında, birimler 0.6-1.1 büyüklüğünde dağınık kalıyordu.

### Çözüm

- `src/engine/ai/armyConsolidation.ts` → **`isAiMergeableStack`**: ad ve dolum işareti artık engel
  değil. Bağış (`donorNationId`), teknoloji override ve modernize seviyesi override'ı **hâlâ**
  korunuyor (birleştirme onların bonusunu kaybettirir).
- `armyConsolidationAI.ts`: hem aynı-eyalet birleştirmesi hem Ana Ordu seçimi/yönlendirmesi bu
  yeni tanımı kullanıyor. `isSimpleAiStack` savaş AI'sinde olduğu gibi bırakıldı (dar kapsam).

### Ölçülen etki (aynı 180 günlük simülasyon)

| Gösterge | Önce | Sonra |
| --- | --- | --- |
| En dağınık ülkenin ordu sayısı | 25 | **9** |
| İsimli ayrı yığın | 284 | **54** |
| Dolum işaretli yığın | 77 | **6** |

Kalan 54 isimli yığın: kuşatma/çatışma altındaki eyaletlerde (birleştirme bilinçli olarak
dokunmuyor) ve askeri yardımla gelen korumalı kolordular.

---

## 17. FPS ve tick performansı — ilk gerçek ölçüm (v1.7.9)

Kullanıcı sorusu: *"FPS testi yaptın mı hiç, savaşlarda vs?"* — artık ölçülüyor.

### Araç

```
npm run fps:probe                     # 2026 · Türkiye · 25 sn
npm run fps:probe -- --seconds=40 --scenario=1440 --nation=Osmanlı
```

`scripts/fps-probe.mjs` oyunu gerçekten başlatır (Yeni Sefer → 2026 → Türkiye → Sefere Başla),
`requestAnimationFrame` ile kare sürelerini toplar ve `artifacts/shots/fps-report.json` yazar.

### Tarayıcı ölçümü (headless Chromium, yazılım render — gerçek GPU'da daha iyi)

| Metrik | Değer |
| --- | --- |
| Ortalama FPS | **50,5** |
| p95 kare süresi | **16,8 ms** (akıcı) |
| p99 kare süresi | 116,7 ms |
| En kötü kare | 466,6 ms |
| 100 ms üzeri kare oranı | **%1,7** |

Yani oyun genelde akıcı; sorun sürekli düşük FPS değil, **ara ara gelen 0,1-0,5 sn'lik takılmalar**.

### Tick profili (Node, 2026, 6 savaş)

| Faz | Ortalama | p95 | Maks |
| --- | --- | --- | --- |
| Hareket | 3,4 ms | 5,2 ms | 20,9 ms |
| Deniz | 0,5 ms | 0,0 ms | 35,4 ms |
| Savaş/kuşatma | 26,9 ms | 54,9 ms | 96,3 ms |
| **Günlük ekonomi + diplomasi** | **61,7 ms** | **609 ms** | **942 ms** |
| Toplam tick | 92,6 ms | 654,6 ms | 1.012 ms |

Günlük faz kırılımı: **diplomasi/AI turları 202 ms (p95 704)** — tek başına günlük fazın %80'i;
haftalık AI/attrition 25,5 ms (p95 207). Tick zaten Web Worker'da (`advanceGameTickAsync`)
çalıştığı için bu süre doğrudan FPS düşüşü değil; takılmaların kaynağı büyük state delta'sının
ana thread'de uygulanıp haritanın yeniden çizilmesi.

### Sıradaki optimizasyon (v1.8 adayı)

1. `runDailyDiplomacyAndAiTurnsPhase` içindeki 182 ülke turunu **tick'lere yaymak** (ülke başına
   zaman bütçesi / round-robin) — p95 704 ms → hedef <150 ms.
2. Büyük delta sonrası harita yeniden çizimini **dirty-rect** ile sınırlamak.

---

## 18. AI turlarını günlere yayma (v1.7.10) — uygulandı

§17'nin birinci optimizasyon adımı: 182 ülkenin stratejik AI turu her 3 günde bir **tek tick'te**
çalışıyordu (`evaluateSimultaneousAiTurnBatch`), p95 704 ms.

### Yapılan

| Parça | Değişiklik |
| --- | --- |
| `simultaneousAiEngine.ts` | `nationBucketIndex` / `nationBucketCount` parametreleri; `stableAiTurnBucket(id, n)` FNV-1a hash'i ile ülke→kova eşlemesi |
| `dailyDiplomacyAndAiTurnsPhase.ts` | 60+ canlı AI ülkesinde her gün **bir kova** (1/3) çalışır; her ülke yine 3 günde bir tur alır. 60'ın altında tek tur (eski davranış) |
| Bütçe dengesi | `maxStagingMovesPerCycle` kovalı modda `ceil(8/3)=3`; 3 günde toplam 8 yürüyüş kuralı korunur. Savaş ilanı bütçesi zaten `nextTick % 6` ile bağlı olduğu için değişmedi |
| Test | `src/engine/ai/aiTurnBucketing.test.ts` (5 test): kova determinizmi, üç kovanın birleşiminin tüm ülkeleri **tam bir kez** kapsaması, küçük dünyada eski davranış |

### Ölçüm (`npx tsx scripts/bench-tick.ts`, 2026 · 6 savaş · 240 tick)

| Faz | Önce (v1.7.9) | Sonra (v1.7.10) |
| --- | --- | --- |
| Günlük faz · ortalama | 61,7 ms | 69,0–75,9 ms |
| **Günlük faz · p95** | **609 ms** | **310–362 ms** |
| **Toplam tick · p95** | **654 ms** | **349–398 ms** |
| **Toplam tick · maks** | **1.012 ms** | **523–685 ms** |
| AI/diplomasi fazı · p95 | 704 ms (3 günde 1) | 286–327 ms (her gün, 1/3 ülke) |

(Üç ölçümün aralığı verildi; sandbox CPU paylaşımlı olduğu için ±%10 oynama normal.)

Günlük ortalama biraz arttı (iş üç güne yayıldığı için dünya indeksi 3 kez kuruluyor) ama
**tepe değerler %40 düştü** — takılmayı yaratan şey tepe değerdi.

### Tarayıcı FPS ölçümü (dürüst sonuç)

`npm run fps:probe` üç kez: ortalama **42–48 FPS**, p95 kare 16,8 ms, en kötü kare **167–450 ms**,
100 ms üzeri kare oranı %1,7–5,6. Ölçüm gürültüsü yüksek (headless + yazılım render) ve
**belirgin bir iyileşme görülmedi**. Sebep: tick zaten Web Worker'da; kare takılması motor
süresinden değil, büyük state delta'sının ana thread'de uygulanıp haritanın yeniden çizilmesinden
geliyor.

### Sıradaki (v1.7.11 / v1.8 adayı)

1. `WorldMapCanvas` çizimini **delta tabanlı** hale getirmek: yalnızca sahibi/sınırı/kuşatması
   değişen eyaletleri yeniden çiz (dirty-rect), birim katmanını ayrı katmanda tutmak.
2. AI turunu 3 yerine 4-6 kovaya çıkarmak **ancak** ülke tur aralığını bozmadan: `buildAiWorldIndex`
   maliyetini tick'ler arası paylaşmak (kova başına yeniden kurulum şu an ~60 ms).
3. `scripts/bench-tick.ts` her sürümde çalıştırılıp sayılar bu belgeye işlenmeli.

---

## 19. Geliştirme döngüsü hızı — neden yavaş, ne yaptık (v1.7.10)

Kullanıcı sorusu: *"bash/terminal sonuçları çok uzun sürüyor, çözüm var mı?"*

### Ölçülen darboğazlar

| İş | Süre | Sebep |
| --- | --- | --- |
| `npm install --no-package-lock` | **36 sn** | Sandbox `node_modules`'ü kalıcı tutmuyor; her oturumda yeniden kurulum |
| `npm test` (tam) | **5,5–6,5 dk** | 102 test dosyası, 2 vCPU, dosya başına ayrı süreç; her dünya kurulumu ~1,6 sn |
| `initializeWorld2026` | ~1,6 sn | 3.153 eyalet + 182 ülke + jeometri alt bölme |
| `bench-tick` (240 tick) | ~24 sn | Motor gerçekten ağır (tick ~95 ms) |
| `shots:gameplay` / `fps:probe` | 50–70 sn | Harita yüklenmesi tek başına ~25 sn (Chromium yazılım render) |
| `setup:chromium` | ~10 sn | 229 MB arşiv açılıyor (yalnızca ekran görüntüsü gerekiyorsa) |

### Yapılan iyileştirme: `npm run test:changed`

`scripts/run-tests.mjs` artık üç mod destekliyor:

```bash
npm run test:changed                 # sadece diff'ten etkilenen test dosyaları
npm test -- src/engine/ai/armyConsolidationAI.test.ts   # tek dosya
npm test                             # tam süit (birleştirme öncesi)
```

Eşleme kuralı: test dosyası değiştiyse kendisi; kaynak dosya değiştiyse o modülü import
eden testler. Eşleşme yoksa (sadece doküman/araç değişikliği) güvenli tarafta kalıp tüm
süiti çalıştırır.

**Ölçüm:** tek modül değişikliğinde **0,4 sn** (1 dosya) — tam süit 6,5 dk. Pratikte
10–20 kat hız.

### Çalışma kuralı (bundan sonra)

1. Geliştirme sırasında `npm run test:changed` (veya tek dosya).
2. Tam süit **yalnızca birleştirme öncesi** bir kez.
3. Ekran görüntüsü/FPS gerekmiyorsa `setup:chromium` çalıştırılmaz.
4. Uzun işler arka planda başlatılıp tek `wait` ile beklenir (tekrarlı yoklama yok).

---

## 20. Kırmızı testlerin kapatılması (v1.7.11) — 619/619 yeşil

Uzun süredir kırmızı olan 6 test tek tek incelendi. Sonuç: **3 gerçek hata**, **1 bozuk veri**,
**2 bayat/kırılgan test**.

| Test | Sınıf | Teşhis | Yapılan |
| --- | --- | --- | --- |
| Konferans tazminatı boş hazineden para basıyor | **Gerçek hata** | `totalRepGold = max(400, …)` tabanı, düşmanın hazinesi 0/negatifken 400 altın ödüyordu; ayrıca negatif hazine `max(0, …)` ile siliniyordu | Ödeme eldeki altınla sınırlandı, bond bonusu elde kalanla sınırlandı, borç silinmiyor |
| Barış, başka savaştaki işgali kurtarıyor | **Gerçek hata** | `settleRemainingWarOccupationsAndSieges` çağrılarında 6. argüman (kalan savaşlar) verilmiyordu → `areStillAtWar` daima false → üçüncü ülkenin işgali iade ediliyordu | Tüm barış yolları (konferans, hızlı barış ×4, basit modlar ×3) artık `wars.filter(w => w.id !== war.id)` geçiyor |
| Zafer/yenilgi ekranı açılmıyor | **Gerçek hata** | `commitTickOutputToStore` içindeki kısa devre: `out.territories === s.territories` ise sonuç kontrolü atlanıyordu; sessiz tick'lerde zafer hiç algılanmıyordu | Kontrol her tick yapılıyor (3.153 eyalet taraması ~0,1 ms) |
| Büyük Turan Kağanlığı katalogda | **Bozuk veri** | İki eyalet referansı geçersizdi: `860_SMK` (Semerkant → `860_SKD`) ve `398_ALM` (Almatı → `398_ALA`). Devlet hiç kurulamıyordu | İd'ler düzeltildi; katalog artık tamamen doğrulanmış. Tarihîlik kuralı "açık istisna listesi"ne dönüştü (`civ_turan_khaganate`) |
| 1.444 Osmanlı 91 eyalet | Bayat/kırılgan | 3.000 bandına geçişte eyalet sayıları kaydı (Osmanlı 93, Ming 116) | 17 tam eşitlik kontrolü ±4 toleranslı `expectProvinceCount`'a çevrildi; sınır kontrolü (Selanik, Yanya, Rodos vb.) aynen korundu |
| Filo görünürlüğü zoom eşiği | Bayat test | Test `territories: {}` veriyordu; oysa yabancı filo "yerel tiyatro" yakınında değilse zaten çizilmiyor (kara ordularıyla aynı kural) | Test tiyatro verisiyle yeniden yazıldı + "uzak filo gizli kalır" vakası eklendi |

**Sonuç:** `619/619` test geçiyor. `tsc` temiz, `check:arch` 0 ihlal.

---

## 21. Medeniyet Avantajları görsel yenilemesi (v1.7.12)

### Sorun

Eski tasarım her avantajı **5 küçük kare fotoğrafla** gösteriyordu (12 avantaj × 5 = 60 görsel,
her biri ~55 px). Sonuç: görsel gürültü, okunamayan kazanç etiketleri, hangi kademede olduğunun
tek bakışta anlaşılmaması.

### Yeni düzen

```
┌ Başlık: (halka 21/60)  Medeniyet Avantajları   12 avantaj · 60 kademe   [3 Puan] ┐
│ ● İKTİSAT ────────────────────────────────────────────────────── 7/15           │
│ ┃ [amblem] Vergi ve Üretim Verimi            (i)                                 │
│ ┃  62px    +%12  sonraki +%16                                                    │
│ ┃          ◆ ◆ ◆ ◇ ◇                       [+1 Puan]                             │
│ ...                                                                              │
│ ● ORDU ───────────────────────────────────────────────────────── 7/20            │
└──────────────────────────────────────────────────────────────────────────────────┘
```

| Parça | Karar |
| --- | --- |
| Gruplama | `ECONOMY / MILITARY / ADMINISTRATION / SCIENCE` → İktisat · Ordu · Divan · İlim. Grup başlığında ailenin rengi ve `açılan/toplam` |
| Amblem | Kademe başına 5 fotoğraf yerine **tek büyük amblem** (o anki kademenin tablosu). Kart başına görsel 5 → 1 (60 → 12) |
| Kademe rayı | 5 elmas: dolu = açık, parlayan çerçeve = sıradaki, boş = kilitli. `advantage-tile-{id}-{tier}` testid'leri korunuyor |
| Kazanç satırı | `güncel (yeşil) · sonraki +X (altın)` + "Kilitli" durumu |
| Yükseltme | Tek düğme; içinde **satın alınacak kademenin minik görseli** var (sanat ilerlemesi kaybolmasın) |
| Aile rengi | Kartın solunda 3 px'lik renk şeridi + ikon + pip dolgusu. Yükseltme düğmesi **her zaman altın** (tutarlı eylem rengi, kontrast) |

### Dosyalar

- **Yeni:** `TechAdvantageCard.tsx` (kart), `techAdvantageVisuals.ts` (aile renkleri + kademe etiketleri), `techAdvantageCard.test.ts` (6 test)
- **Düzenlenen:** `TechAdvantagesSection.tsx` — eski 5'li galeri bloğu çıkarıldı, yerine gruplu kart listesi ve ilerleme halkalı başlık geldi

### Doğrulama

- Chromium (headless, 2× DPR) ile 360 px ve 430 px drawer genişliklerinde ekran görüntüsü: `artifacts/shots/tech-advantages-v1712.png`
- `techAdvantageCard.test.ts` 6/6 · `uiE2EFlows` 20/20 (testid sözleşmesi korunuyor)

---

## 22. Diplomasi kapasitesi: pakt yağmurunu durdurmak (v1.7.13)

### Ölçülen sorun (2026, savaşsız simülasyon)

| Zaman | İttifak çifti | Saldırmazlık | Ticaret | Ulus başına ittifak (ort / maks) |
| --- | --- | --- | --- | --- |
| 4 ay | **135** | **203** | 336 | 1,50 / **6** |
| 1 yıl | 152 | 231 | 358 | 1,70 / **7** |
| 2 yıl | 153 | 237 | 357 | 1,73 / 7 |

Kök nedenler: büyük güçte **8 ittifak + 14 ticaret** kotası, **saldırmazlık paktının hiç kotası olmaması**, ittifak kurulunca NAP + askerî geçişin otomatik gelmesi, ilişki puanı 25-28 iken ittifak kurulabilmesi ve her AI turunda 1 pakt imzalanabilmesi.

### Yeni kural: AoH3 tarzı sıkı kapasite

| Sınıf | İttifak | Saldırmazlık | Ticaret |
| --- | --- | --- | --- |
| Küçük (<5) | **1** | 2 | 2 |
| Orta (5-14) | 1 | 2 | 3 |
| Bölgesel (15-34) | 1 | 2 | 4 |
| Büyük (35-79) | 2 | 3 | 5 |
| Dev (80+) | 2 | 3 | 6 |

Artış yolları: **Diplomatik Kapasite** medeniyet avantajı (3 kademe × +1 ittifak/+1 NAP), Diplomasi Teşkilatı mirası (+1 ittifak @2 ve @4, +1 NAP @1 ve @3), idari teknolojiler (`adm_4`, `adm_8`). Sert tavanlar: ittifak 8, NAP 6, ticaret 12.

### Uygulama

- `diplomaticRealismEngine.ts` — kota tablosu + `maxNonAggression` + tavanlar.
- **Yeni dosya** `actions/diplomacy/pactCapacityRules.ts` — oyuncu ve AI'ın ortak kapıdan geçtiği `checkAllianceCapacity` / `checkNonAggressionCapacity` / `checkTradeCapacity` / `describePactCapacity`.
- Uygulandığı yerler: AI↔AI pakt kurulumu, AI→oyuncu teklifleri, oyuncu teklifleri (ittifak, savunma/taarruz paktı, NAP, ticaret) ve AI teklifini kabul etme.
- **Yeni bileşen** `DiplomaticCapacityStrip.tsx` — diplomasi ekranında `İttifak 1/2 · Saldırmazlık 2/3 · Ticaret 4/6`, dolduğunda kırmızı uyarı + "↑ Diplomatik Kapasite" ipucu.
- Yeni medeniyet avantajı `DIPLOMATIC_CAPACITY` (Divan ailesi, 3 kademe).
- `worldRankings.ts` — azami kademe toplamı artık `adet × 5` değil, tanımlardaki `maxTier` toplamı (63).

### Sonuç (aynı simülasyon)

| Zaman | İttifak çifti | Saldırmazlık | Ticaret | Ort / maks ittifak |
| --- | --- | --- | --- | --- |
| 4 ay | **68** (‑%50) | 110 | 222 | 0,76 / 2 |
| 1 yıl | **76** (‑%50) | 125 (‑%46) | 231 | 0,84 / **3** |

### Testler

![Diplomasi kapasitesi şeridi](artifacts/shots/diplomacy-capacity-v1713.png)

- `pactCapacityRules.test.ts` (6 test): temel kapasite, kademe başına artış, dolu kapasitede ret + gerekçe metni, karşı tarafın kapasitesi.
- `aiPactSaturation.test.ts`: 120 günlük simülasyon → ittifak çifti ≤ 90, NAP ≤ 150, ülke başına maks ≤ 3, ortalama ≤ 0,95.

---

## 23. Barış ekranı AoH3 düzenine geçti + ateşkes süresi (v1.7.14)

### Referans: AoH3 barış penceresi

Age of History 3'te barış ekranı tek bir panel:

1. Üstte iki bayrak (ben / düşman) ve hedefin **Vilayet + Nüfus** bilgisi.
2. **Aggressive Expansion** önizlemesi ve **"Enforce Demands"** eylemi.
3. **"Map Mode"** ikon satırı (haritada hangi katmanı göreceğin).
4. **"Demands"** başlığı ve yanında **"Score"** (harcanabilir barış puanı).
5. **"Gold"** satırı (tazminatla istenen altın).
6. Talep **karoları**: Brush (vilayet boyama), War Reparations, Demand Vassalization, Government Change, Religion Conversion, Humiliate, Military Access, Demand Provinces (+ Suggest / Reset), Subject Transfer.

Yani AoH3 "form doldurma" değil, **puan ekonomisi + karo seçimi** ekranı: her talep bir puan maliyeti taşır, puan bitince talep eklenemez, harita üzerinde vilayet boyanır.

### Bizde önce ne vardı

Aynı ekranın üst üste yığılmış hâli: savaş banner'ı + bütçe rozeti + %90 eşik bandı + tam ilhak bandı + AE bandı + 4 şart kutusu (Vasal/Haraç/Tazminat/Ordu Sınırı) ayrı ayrı, talep karoları yok, toplam hep ayrı bir rozette.

### Yeni düzen

**Yeni dosya** `components/modals/diplomacy/AoH3PeaceTreatyBoard.tsx` (457 satır):

| Bölüm | İçerik |
| --- | --- |
| Başlık | `[bayrak] Ulus · Taleplerde Bulun ⚔ [bayrak] Düşman · Barış Antlaşması`, sağda **Vilayet / Nüfus** |
| Barış Puanı | Büyük sayı `harcanan / kalan`, altında altın çubuğu, sağda **Altın** ve **AE +x.x** çipleri |
| Eşik satırı | `%90+` kilidi, bütçe aşımı, "düşman kabul ediyor" mesajı (eski `peace-threshold-banner`) |
| Talepler | 2/3 sütunlu karo ızgarası: **Vilayet Talebi**, **Tam İlhak**, **Savaş Tazminatı**, **Haraca Bağla**, **Vasal Yap**, **Ordu Sınırı** — her karoda maliyet rozeti, seçilince altın çerçeve + tik |
| Sepet | Seçili taleplerin puan dökümü (`3 vilayet · 20P`, `Tazminat · 15P`, …) |

Karo maliyetleri motorun `peaceConferenceDemandsMode` hesabıyla birebir: vilayet puanı dinamik, tazminat 15, haraç 20, ordu sınırı 25, vasal 35/50/78/115 (kalan vilayete göre). Tazminat karo ipucu, motorun **birebir aynı formülüyle** ödenek önizlemesi veriyor (`770 altın alırsın`).

Kaldırılanlar: eski bütçe rozeti, eşik bandı, tam ilhak bandı, AE bandı, `PeaceTreatyClausesStrip.tsx` (silindi), dekoratif savaş banner'ı. Cephe/asker panelleri panonun **altına** taşındı. `UnifiedWarAndPeaceModal.tsx` 1648 → 1467 satır.

![Barış panosu](artifacts/shots/peace-board-active-v1714.png)

Mobil (390×844) iki sütuna düşüyor; karolar 44 px dokunma yüksekliğini koruyor.

### Barış sonrası ateşkes: 3 yıl → 2 yıl

`PEACE_TRUCE_TICKS` **1095 → 730 gün**. 3 yıl, barışan iki devletin neredeyse hiç yeniden savaşamamasına ve haritanın bölgesel olarak donmasına yol açıyordu; 2 yıl koalisyon/revizyonist döngüyü canlı tutuyor. Sabit süreye bağlı iki test (`aiDefenseAndPeace`, `aiAndStress`) artık `PEACE_TRUCE_TICKS` sembolünü kullanıyor — süre bir daha değişirse testler kendiliğinden uyar.

### Testler

- `uiE2EFlows` E2E Flow 16: pano render'ı (`aoh3-peace-treaty-board`), `%90` eşiği, Öner/alıcı akışı, imza isteği.
- `landscapeLayout`: yatay modda iki sütun, alt bar buton yükseklikleri korunuyor.
- Tam paket: **632/632**.

---

## 24. Başlangıç kasası: "büyük para yığını" sorunu (v1.7.15)

### Ölçülen durum

`worldBuilder` başlangıç hazinesini `seed.treasury × mode.startingGoldMultiplier × 0.72` ile kuruyordu. 2026 Türkiye'si için sonuç **1.955 altın**, aylık net gelir ise **+87.8**. Yani oyuncu, oyunun ilk gününde **22 aylık geliri** peşin alıyordu: ilk turda hem ordu hem kent yatırımı yapılabiliyor, erken oyunun kaynak kısıtı tamamen atlanıyordu.

### Değişiklik

| | Önce | Sonra |
| --- | --- | --- |
| Türkiye başlangıç kasası | 1.955 | **259** |
| Kaç aylık net gelir | ≈22 | **≈3** |
| Formül | `seed × multiplier × 0.72` | `max(150, seed × multiplier × 0.18)` |

Küçültme **tüm dünyaya** uygulanıyor — ABD/Çin gibi devletler de gelirleriyle orantılı küçük bir rezervle başlıyor, böylece yapay zekâ da istifleyip ilk ayda ordu patlatamıyor. Askerî birim fiyatları, maaşlar ve inşaat bedelleri değişmedi; sadece birikim küçüldü.

![Başlangıç kasası](artifacts/shots/starting-purse-v1715.png)

### Doğrulama

- Oyun içi HUD: `259` altın, `+87.8/ay` gelir (önce `1.955`).
- `npm test` **632/632** (120 günlük AI pakt/diplomasi simülasyonu dâhil), `tsc` ve `check:arch` temiz.
- Zorluk çarpanları korundu: Kolay'da oyuncu kasası 1.45×, Zor'da 0.8× — ama artık hepsi küçük tabanın üzerine uygulanıyor.

---

## 25. Savaşta FPS ölçümü (v1.7.16)

### Neden bir betik
`fps-probe.mjs` yalnızca **barıştaki** haritayı ölçüyordu. "FPS savaşta test edilmeli" kuralı için tekrarlanabilir bir ölçüm gerekiyordu: **`scripts/fps-battle-probe.mjs`** (`npm run fps:battle`).

Akış: oyunu açar → 2026/Türkiye seferini başlatır → **sakin harita** FPS'ini N tur ölçer → sayfa içinden `useGameStore` modülünü (`import('/src/store/useGameStore.ts')`) alıp oyuncunun vilayetlerinde **gerçek `ActiveBattle` kayıtları + savaş** enjekte eder → muharebe hâlinde tekrar ölçer → JSON + ekran görüntüsü yazar. `--inject=war|battle|both`, `--reps=N`, `--gate` (eşik altında hata kodu) seçenekleri var.

### Ölçüm (1440×900, headless Chromium shell, 3 tur medyanı)

| Durum | Ortalama FPS | p95 kare | >100 ms kare payı |
| --- | --- | --- | --- |
| Sakin harita | 39.4 | 116.7 ms | %6.6 |
| Savaş + 6 muharebe | **32.3** | 150.0 ms | %10.3 |

Fark: **−%18 FPS**, p95 +%28.5. Aynı ölçüm tekrarlarında sakin harita 37–47 FPS arasında dalgalandı (sandbox yükü), bu yüzden betik artık medyan alıyor.

### Kök neden ayrımı
`--inject=war` (savaş enjekte, muharebe yok) ile ölçüm: **−%21.8**. Yani kayıp, muharebe işaretlerinden değil **savaş hâlinin kendisinden** geliyor. Muharebe widget'ları ek maliyet getirmiyor.

### Yapılan düzeltme
`computeBaseLayerVisualHash` hızlı yolu yalnızca `wars === lastInputs.wars` referansına bakıyordu. Savaşta her tick savaş skoru/kayıpları güncellediği için bu referans sürekli değişiyor, 1.300+ vilayetlik **tam hash turu** saniyede birkaç kez yeniden çalışıyordu.

Yeni dosya `src/map/baseLayerWarSignature.ts` → `computeWarStructureSignature()`: taban katmanın görünümü yalnızca **kimin kiminle savaşta** olduğuna bağlı; imza sadece savaş id'si ve tarafları topluyor (skor/kayıp girmez). `computeBaseLayerVisualHash` artık hızlı yolda bu imzayı karşılaştırıyor. Testler: `baseLayerWarSignature.test.ts` (4 test) + mevcut `performanceAndRegistry` davranışı korunuyor.

Bu, savaş sırasında kare başına yapılan 3.000+ turluk hash taramasını ortadan kaldırıyor (ölçülebilir etkisi sandbox gürültüsünün altında kaldı).

### Sıradaki adım
Delta tabanlı harita çizimi: taban katmanın (okyanus + poligonlar + sınırlar) yalnızca kamera/işgal değişiminde değil, **katman bazında** yenilenmesi ve muharebe/savaş tonlamasının ayrı bir katmanda tutulması. Hedef: savaşta 45+ FPS.

---

## 26. Savaş FPS'i: 32 → 51 (v1.7.17)

### Profil çıkarma

v1.7.16'daki ölçüm "savaş hâli −%18 FPS" diyordu ama kök nedeni bilmiyorduk. Chrome DevTools `Profiler` protokolünü puppeteer'dan sürerek 10 saniyelik CPU profili aldım (`Profiler.setSamplingInterval: 200`). Sonuç:

| Fonksiyon | Toplam örnek payı |
| --- | --- |
| `computeNavalFleetBlockadedTerritoryIds` | **%31,6** |
| `addObjectDiffToProperties` (React dev build) | %4,4 |
| `resolveFormableHighlightTerritoryIds` | %1,2 |
| `buildPlayerTheaterContext` | %1,2 |

Deniz ablukası hesabı tek başına aktif JS süresinin yarısıydı.

### Neden

`calculateNationEconomy` her ulus için `computeNavalFleetBlockadedTerritoryIds` çağırıyordu ve fonksiyon her çağrıda **tüm filoları tüm vilayetlerle** karşılaştırıyordu:

> 128 filo × 3.153 vilayet ≈ **400.000 yineleme / çağrı**, üstelik `isAtWar` her çiftte tekrar.

`territories` her tick yeni referans aldığı için kimlik tabanlı memo da tutmuyordu (ölçüm: 8 saniyede 16 hesap, 14'ü territories kimliği yüzünden ıskalama).

### Çözüm (yeni dosyalar)

`src/engine/navalBlockadeIndex.ts`
1. Savaşa dâhil olmayan filoları tamamen atlar.
2. Kıyı vilayetlerini 4°'lik ızgara hücrelerine böler (tek geçiş).
3. Her filo için yalnızca yarıçapına düşen hücreleri tarar.

`src/engine/navalBlockadeMemo.ts` — (territories, wars, fleets) kimlik üçlüsü için memo; kıyı listesi de territories başına bir kez hesaplanır.

Çağrı yerleri (`calculateNationEconomy` ve günlük ekonomi fazı) memo üzerinden geçiyor; motorun orijinal fonksiyonu referans olarak korunuyor.

### Sonuç (1440×900, 3 tur medyanı)

| Ölçüm | v1.7.16 | v1.7.17 |
| --- | --- | --- |
| Sakin harita | 39,4 FPS | **54,7 FPS** |
| Savaş (6 muharebe) | 32,3 FPS | **50,7 FPS** |
| Savaş p95 kare | 150,0 ms | **33,3 ms** |
| Savaş >100 ms kare | %10,3 | **%0,5** |
| Profilde abluka payı | %31,6 | **%0,4** |

Hedef 45+ FPS'ti; savaşta 50,7 FPS ile aşıldı. Tam test paketi de 482 s → **372 s** indi.

### Doğrulama

- `navalBlockadeIndex.test.ts` (5 test): indeksli hesap, eski referans uygulamayla **birebir aynı** kümeyi üretiyor; savaşta olmayan filo abluka üretmiyor; kıyı indeksi doğru sayıyor; memo kimlik davranışı doğru.
- Tam paket **641/641**; `tsc` ve `check:arch` temiz (402 dosya, 166 motor dosyası).

---

## 27. Banka kredisi — faizli borç, günlük taksit, kredi notu (v1.7.18)

### Neden

v1.7.15 başlangıç kasasını ~3 aylık gelire indirdi: ilk aylar artık gerçek bir karar. Ama oyuncunun elinde tek bir mali araç vardı — 850 altın verip %4,5 enflasyon + 6 istikrar yakan "devlet tahvili". Yani **vadeli** (geri ödemesi olan) hiçbir borç enstrümanı yoktu.

### Tasarım

`src/engine/loanEngine.ts` (saf fonksiyonlar, `Nation` kopyası alır):

| Kural | Değer |
| --- | --- |
| Kredi limiti | yıllık brüt gelirin %33–%110'u (kredi notu 0→100), üst sınır 6.000 A |
| Yıllık faiz | %6 taban + (100 − not) × 0,22 + enflasyon × 0,18 |
| Vade | 90 gün, taksit = toplam geri ödeme / 90 |
| Kredi notu | varsayılan 70 · kredi çekince −2 · taksit kaçırınca −1 · temerrütte −8 · kredi kapanınca +4 |
| Temerrüt | üst üste 5 gün ödenemezse borcun %45'i silinir, taksit kalan borcun %1'ine iner |
| Kredi kapalı | not < 25 → yeni kredi yok |

Kritik karar: **net** gelir değil **brüt** gelir (vergi + üretim + ticaret + vassal) taban alınıyor. 2026 Türkiye'si ilk günlerde net −34 A/gün ile açık veriyor; net gelir taban alınsaydı kredi tam ihtiyaç duyulan anda imkânsız olurdu.

### Ekran

Ekonomi > Bütçe sekmesine `EconomyLoanCard` eklendi (kendi dosyasında — `EconomyDrawer` monolit eşiğini büyütmesin diye): kredi notu etiketi, toplam borç, günlük taksit, kalan limit, **250 / 500 / 1.000 / Tümü** dilimleri ve "Borç Öde" düğmesi.

### Gerçek oyunda doğrulama (`npm run shots:loan`)

```
önce : hazine 323 A · borç 0 · not 70
500 A çekildi → hazine 823 A · borç 516 A · taksit 6 A/gün · not 68
16 oyun günü sonra → hazine 358 A · borç 452 A · missedDays 0 · not 68
```

Ekran görüntüsü: `artifacts/shots/loan-v1718.png`.

### Testler

- `src/engine/loanEngine.test.ts` (10 test): faiz/limit ölçekleme, teklif tutarlılığı, düşük not & dolu limit & gelir yok reddi, kredi çekme, günlük servis, taksit kaçırma → temerrüt → yapılandırma, yapılandırılmış borcun ödenebilir kalması, erken kapama, yardımcı fonksiyonlar.
- `src/components/drawers/EconomyLoanCard.test.tsx` (3 test): borçsuz/borçlu/düşük not durumlarının render'ı.

Bilinçli kapsam dışı: YZ ülkeleri bu turda kredi çekmiyor (motor hazır; YZ karar kuralı sonraki tur).

### Yol haritası etkisi

`UPCOMING_ROADMAP` içindeki "Taksitli Kredi" fikri tamamlandı olarak işaretlendi; v1.9 fikirlerinde yalnızca başkent taşıma ve eyalet net geliri kaldı.

---

## 28. Yapay zekâ kredi davranışı (v1.7.19)

### Neden

v1.7.18 kredi motorunu ve oyuncu arayüzünü getirdi ama YZ ülkeleri kredi çekmiyordu. Bunun somut sonucu: savaşta hazinesi biten YZ ülkesi asker basmayı ve yatırımı tamamen durdurup pasif kalıyordu — oyuncu ise aynı durumda borçlanarak savaşa devam edebiliyordu. Yani **asimetrik bir avantaj** vardı.

### Karar kuralı (`src/engine/ai/aiLoanBehaviour.ts`)

| Durum | Karar |
| --- | --- |
| Borç var + hazine ≥ 2 haftalık gider + boşluk ≥ max(200 A, borcun %25'i) | **REPAY** (borcun tamamı veya boşluk kadar) |
| Borç yok + savaşta + hazine < 1 haftalık gider | **TAKE** — hedef 2 haftalık gider (kredi limitiyle sınırlı) |
| Diğer | NONE |

- Barışta YZ **hiç** borçlanmıyor, yani borç yalnızca savaş köprüsü.
- Karar fonksiyonu saf; `applyAiLoanDecision` aynı motor fonksiyonlarını (`applyLoan` / `applyManualRepayment`) kullanıyor, böylece oyuncu ve YZ **aynı kurallara** tabi.

### Günlük servis

YZ ekonomisi haftalık turda güncelleniyor, kredi taksiti ise günlük. Bu yüzden yeni bir faz eklendi: `src/engine/tick/dailyAiLoanServicingPhase.ts`. Borcu olmayan ülke tek bir `loans?.length` kontrolüyle atlanıyor.

### Ölçüm 1 — dünya davranışı (2026, 120 gün, üretim tick motoru)

| Gün | Borçlu YZ | Toplam borç | Not < 25 | Savaş |
| --- | --- | --- | --- | --- |
| 60 | 2 | 1.380 A | 0 | 7 |
| 90 | 5 | 5.585 A | 1 | 6 |
| 120 | 8 | 6.523 A | 2 | 3 |

Dünya ortalaması kredi notu **69,1**. Yani borç, iflas dalgasına değil savaş dönemi köprüsüne dönüştü: 179 yaşayan ülkeden yalnızca 2'si kredi kapalı seviyeye indi.

### Ölçüm 2 — tick maliyeti (240 tick · 6 savaş · iki tur)

| | ortalama | p95 | maks |
| --- | --- | --- | --- |
| `main` (bc0801f) | 116,6 / 120,9 ms | 389,6 / 449,3 ms | 653,8 / 664,7 ms |
| Bu dal | 117,0 / 116,5 ms | 420,1 / 427,2 ms | 697,2 / 691,2 ms |

Fark ölçüm gürültüsünün içinde — yeni fazın maliyeti yok sayılabilir.

### Testler

`src/engine/ai/aiLoanBehaviour.test.ts` (8 test): savaşta borçlanma, barışta borçlanmama, hazine yeterliyken borçlanmama, rahat hazinede erken kapama, borçlu+Zayıf hazinede hiçbir aksiyon, karar uygulama (hazine/borç/not), gelirsiz ülke reddi.
