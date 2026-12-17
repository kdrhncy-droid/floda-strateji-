# Floda Strateji — Odak Ağacı, 1934 AI Akışı ve Ekonomi Dengesi Planı

> **Durum:** Faz 1.5 + PR #59 (ekonomi nerf) + PR #61 (yapısal sömürge suç/huzursuzluk düzeltmesi)
> tamamlandı ve yapısal düzeltme sonrası 6 yıllık üretim simülasyonu
> (`docs/balance-1934-6yil-structural.json`) doğrulandı. **A yolu** kapsamında §4.6 hedef bandı
> snowball sonrası rejime göre revize edildi: Y0 medyan **2.160/ay** (hedef 1.500–2.500), Y6 medyan
> **3.060/ay** (hedef 2.500–4.000), ABD/Japonya/SSCB snowball'ı kapandı, Fransa ve Britanya 6 yıl
> boyunca pozitif net gelirde kaldı ve pasif Türkiye 80 ille 6 yılı tamamladı. Ayrıntılar §1.10 ve
> §4.6'da.
> **Önceki düzeltmeler:** Faz 0 (`d487ce5`), Faz 1.5 ilk koşu (§1.9), PR #59 (`postnerf`), PR #61 (`structural`).

---

## 0. Kapsam ve Kısıtlar

- Hedef **HOI4'ün birebir kopyası değil**; mevcut odak motoru, jeopolitik çözümleyici,
  ekonomi tick'i ve testleriyle **uyumlu** bir büyüme.
- **Siyasi güç (PP), continuous focus ve multiplayer yok.**
- Odaklar mevcut modele göre: her odak bir süre (gün) sürer, `instantReward` + `passiveBonus`
  ve isteğe bağlı `geopolitics` etkisi verir, `aiPreferredMinTick` ile tarih kapısına sahiptir.
- Ekonomi hedefi (kullanıcı): **başlangıç geliri büyük güçlerde 2–3k bandına inmeli** ve
  **6 yılda aylık ~50–60k'ya fırlayan erken snowball engellenmeli.**

---

## 1. Bu Turda Ölçülen Durum (WW2_1934 ve STANDARD_2026, tick 0)

Ölçüm: `calculateNationEconomy(..., isPlayer:false)` → aylık = `netDailyGold × 30`.
(Tüm sayılar aylık net altın; `tax / prod / trade` ayrı bileşenlerdir.)

### 1.1 1934 başlangıç (seçili ülkeler)

| Ülke | Kasa | Net/ay | Vergi | Üretim | Ticaret | Gider | İl |
|---|---:|---:|---:|---:|---:|---:|---:|
| 643 SSCB | 2205 | **38.460** | 20.490 | 18.540 | 17.850 | 16.440 | 372 |
| 840 ABD | 2880 | 23.700 | 13.800 | 11.730 | 7.140 | 7.830 | 156 |
| 276 Almanya | 2070 | 17.310 | 9.960 | 8.040 | 6.810 | 6.630 | 144 |
| 380 İtalya | 1485 | 12.750 | 9.270 | 8.100 | 8.790 | 12.480 | 172 |
| 792 Türkiye | 1080 | 9.870 | 4.290 | 3.450 | 8.280 | 5.580 | 80 |
| 616 Polonya | 968 | 6.360 | — | — | — | — | 73 |
| 250 Fransa | 2025 | **−4.710** | 16.740 | 15.180 | 18.720 | 55.310 | 448 |
| 826 Britanya | 2520 | **−10.740** | 13.140 | 11.700 | 14.100 | 48.330 | 331 |
| 620 Portekiz | 743 | **−3.330** | 2.460 | 1.980 | 1.380 | 8.940 | 60 |

**76 ülkenin medyanı ≈ 4.350/ay** (2026'da medyan ≈ 3.540/ay). 1934'te 63 ülke < 1.000 kasa,
5 ülke 2–3k kasa bandında, **hiçbir ülke ≥ 3k kasa ile başlamıyor**.
Yani kullanıcının "başlangıç 2–3k" algısı **kasayla** uyumlu; sorun **aylık akış**.

### 1.2 2026 başlangıç (karşılaştırma)

840 ABD 6.450, 380 İtalya 9.120, 250 Fransa 8.790, 643 Rusya 9.180, 276 Almanya 6.930,
792 Türkiye 5.370 (aylık net); en düşük 462 Maldivler 510; hiçbir ülke negatif değil.

### 1.3 Faz 1.5 öncesi baseline — 6 yıllık simülasyon, 792 pasif oyuncu

Bu, eski patch öncesi rapordur; güncel Faz 1.5 koşusuyla karşılaştırılabilir bir durumdur,
sonuçları §1.9'dadır. `computeGameTick` 2.190 gün, oyuncu (792) hiçbir şey yapmıyor:

| Yıl | Kasa | Net/ay | Vergi | Üretim | Ticaret | Gider |
|---|---:|---:|---:|---:|---:|---:|
| 0 | 1.080 | 9.870 | 4.290 | 3.450 | 8.280 | 5.580 |
| 1 | 122.769 | 9.390 | 4.470 | 3.600 | 8.040 | 5.580 |
| 2 | 230.506 | 8.370 | 4.470 | 3.600 | 7.980 | 5.580 |
| 3 | 324.423 | 6.780 | 4.470 | 3.600 | 7.380 | 5.580 |
| 4 | 363.222 | **0 (tüm iller kaybedildi)** | — | — | — | — |
| 5–6 | 363.222 | 0 (savaş sürüyor) | — | — | — | — |

**Bulgu:** Pasif oyuncuda snowball yok (net 9.870 → 6.780, çünkü ticaret zamanla eriyor).
Patlama **oyuncunun teknoloji + bina + yatırımından** geliyor. Ayrıca **4. yılda 5 ülke
koalisyonu (380 İtalya + 276 Almanya + 724 + 887 + 818) 792'ye savaş ilan ediyor** ve
pasif Türkiye'nin 80 ilinin tamamını alıyor (§4.5).

### 1.4 Yığılma senaryoları (792, tick 1095)

| Senaryo | Net/ay | Kat |
|---|---:|---:|
| Başlangıç | 9.090 | 1,00× |
| + tüm eco/sci tech (48 adet) | **76.830** | **8,45×** |
| + 5 odak | 82.920 | +%8 |
| + bina (il başına 2 factory + tradeHub + mint) | 103.500 | +%25 |
| + yatırım 25 | 121.860 | +%18 |

**Sorunun ~%80'i tek başına teknoloji çarpanı yığılmasından geliyor.**

### 1.5 Kademeli tech yığılması (792, aylık)

| Açılan tech | Net/ay |
|---|---:|
| ti≤2 | 13.320 |
| ti≤4 | 24.720 |
| ti≤6 | 39.870 |
| ti≤8 | 50.130 |
| ti≤12 | 76.830 |

Yani 2. yılda ~25k, 3.–4. yılda ~40–50k. Kullanıcının tespiti doğru; hatta 6 yıldan **erken**
ulaşılıyor.

### 1.6 Faz 1.5 öncesi AI gelir baseline'ı (6 yıl, seçili ülkeler, net/ay)

| Yıl | 276 Almanya | 643 SSCB | 840 ABD | 826 Britanya | 250 Fransa |
|---|---:|---:|---:|---:|---:|
| 1 | 570 | 32.340 | 19.170 | −15.840 | −12.990 |
| 2 | 7.440 | 36.840 | 18.120 | −20.820 | −13.020 |
| 3 | 25.620 | **104.370** | **56.370** | −22.200 | −19.350 |
| 4 | −7.020 | 115.920 | 63.720 | −14.370 | −12.780 |
| 6 | −6.330 | **120.960** | **94.440** | −4.020 | 3.780 |

AI tarafı da aynı eğriyi (hatta daha dikini) yaşıyor: SSCB 3. yılda 104k, 6. yılda 121k.
Almanya 4. yılda negatife düşüyor (savaş gideri + ilhak), Britanya/Fransa **hiç pozitife
dönmüyor** (6 yıl boyunca 0 kasa). Bu, 1934 senaryosunun en büyük yapısal kırılması.

### 1.7 Patch öncesi negatif bütçenin kök nedeni — sömürge büyüklüğü × sabit ceza

`scenario1934Builder.ts:239-240`:

```ts
coreOwnerId: isOverseasColony ? baseCountryId : coreOwnerId,
assimilation: isOverseasColony ? 52 : coreOwnerId === ownerId ? 100 : 72,
```

`getTerritoryAssimilationEfficiency` (`riseAndAssimilationHelpers.ts:52-63`):

```ts
const assim = territory.assimilation ?? (territory.coreOwnerId === effectiveOwner ? 100 : 25);
if (territory.coreOwnerId === effectiveOwner || assim >= 100) return 1.0;
return Number((0.35 + 0.65 * (clamped / 100)).toFixed(3));
```

Burada bir hata **yok**: sömürge ilinin `coreOwnerId` kendi ana ülkesidir (ör. Kolombo → `144`,
Britanya `826` değil), dolayısıyla 273 sömürge ili için verim **0,688** (0,35 + 0,65×0,52)
döner; 58 ana vatan ili 1,0 döner. Ölçüm: Britanya 331 il = 273 sömürge (`eff 0,688`) + 58
ana vatan (`1,0`); Fransa 448 il'de 312 sömürge; Portekiz 60 il'de 42 sömürge.

Ancak patch öncesi bu **verim kaybı** ile birlikte bir de **ölçeklenmeyen sabit ceza** vardı:

```ts
const overextensionUpkeep = Math.round(unassimilatedProvinceCount * 4.5 * adminCostMult);
```

`unassimilatedProvinceCount`, verimi `< 1,0` olan her ili sayıyor. Sonuç:

| Ülke | Sömürge ili | `overextension` /gün | `tax+prod` /gün | Oran | Kasa durumu (yıl 0–6) |
|---|---:|---:|---:|---:|---|
| 826 Britanya | 273 | **1.032** (×0,84 adminMult) | 828 | **1,25×** | 0 kasa, net hep negatif |
| 250 Fransa | 312 | **1.179** | 1.064 | **1,11×** | 0 kasa, net hep negatif |
| 620 Portekiz | 42 | 189 | 148 | 1,28× | negatif → 6. yılda +3,8k |
| 792 Türkiye | 0 | 0 | 258 | 0 | pozitif |
| 276 Almanya | 0 | 0 | 600 | 0 | 1. yıl 570 → 4. yıl negatif (savaş) |
| 643 SSCB | 0 | 0 | 1.301 | 0 | 32k → 121k |

Yani eski formülde Britanya ve Fransa'nın **gelirinin tamamı** sadece sömürge cezasına
gidiyordu; üstüne `infrastructureUpkeep` (Britanya 487/gün) ve garnizon gideri (Britanya
1.124/gün) biniyordu. Bu bir "zor ülke" değil, **ölçeklenmeyen sabit cezanın
(4,5 altın/il/gün) 1934 haritasındaki sömürge il sayısıyla çarpışması**. Faz 1.5 §4.4'te
ceza ölçeklendi; kolonilerin düşük gelir verimi ise bilerek korunuyor.


### 1.8 Faz 1.5 ilk patch tick-0 ölçümü

| Ülke | Yeni net/ay (tick 0) | Yeni overextension/ay |
|---|---:|---:|
| SSCB | 37.920 | 0 |
| ABD | 23.340 | 0 |
| Almanya | 17.010 | 0 |
| İtalya | 16.320 | 1.620 |
| Türkiye | 9.750 | 0 |
| Polonya | 6.780 | 120 |
| Fransa | 19.590 | 10.620 |
| Britanya | 10.500 | 9.300 |
| Portekiz | −60 | 2.400 |

Bu snapshot: `WW2_1934`, tick 0, normal AI hesabı; savaş/odak yatırımı yok. Başlangıç
hedefi **henüz sağlanmadı**. Güncel altı yıllık sonuç §1.9'da; hedef hâlâ karşılanmıyor.

### 1.9 Güncel Faz 1.5 patch — altı yıllık üretim simülasyonu

Koşu: `npx tsx scripts/simulate-balance.ts --mode WW2_1934 --years 6 --step 24 --out /tmp/balance-1934-current-rich.json`
(2.190 gün, `computeGameTick`, sabit seed; `hoursStep=24`, yani gerçek 5× saat değil,
keşif amaçlı kaba yıllık örnekleme). İlk rapordan sonra izlenen ülke gelirleri eklendi ve
aynı seed ile tekrar çalıştırıldı; aggregate ve Türkiye ölçümleri birebir aynı kaldı. Tam ham rapor
`docs/balance-1934-6yil-current.json` dosyasında; mevcut probe 10 izlenen ülkenin gelir
bileşenlerini de kaydeder. Eski ayrıntılı ülke raporu `docs/balance-1934-6yil.json`
karşılaştırma baseline'ı olarak korundu. Gelirler `calculateNationEconomy` ile hesaplanır;
Türkiye oyuncu, diğer izlenen ülkeler AI ekonomi görünümü olarak raporlanır.

| Yıl | Aktif ülke | Savaş | Negatif gelirli | Ülke medyanı /ay | Türkiye il | Hazine | Türkiye net/ay | Türkiye sıra |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 0 | 76 | 0 | 1 | 5.190 | 80 | 1.080 | 9.750 | 14 |
| 1 | 74 | 1 | 3 | 4.770 | 80 | 121.523 | 9.300 | 17 |
| 2 | 72 | 0 | 1 | 5.340 | 80 | 228.014 | 8.250 | 19 |
| 3 | 72 | 0 | 3 | 7.800 | 80 | 320.462 | 6.720 | 25 |
| 4 | 72 | 1 | 1 | 9.780 | 80 | 391.435 | 5.310 | 33 |
| 5 | 72 | 4 | 5 | 11.820 | 28 | 428.818 | 480 | 72 |
| 6 | 70 | 2 | 3 | 17.250 | 0 | 430.493 | 0* | 71 |

Aylık medyan, o örnekleme anında toprağı olan ülkelerin `netDailyGold × 30` değeridir;
aynı sabit ülke kohortu değildir. Türkiye neti de oyuncu hesabı yolundan ölçülür. `*` Y6'da
Türkiye'nin toprağı kalmadığından ekonomi örneğe alınmıyor; bu 0, faal ülkenin sürdürülebilir
bütçe ölçümü değildir.

**İzlenen ülkeler (aylık net altın):**

| Ülke | Y0 | Y1 | Y3 | Y5 | Y6 | Y6 il |
|---|---:|---:|---:|---:|---:|---:|
| SSCB | 37.920 | 35.670 | 78.450 | −15.000 | −12.240 | 420 |
| ABD | 23.340 | 17.580 | 43.920 | 33.060 | **66.870** | 156 |
| Almanya | 17.010 | 10.950 | 17.520 | 10.680 | 39.360 | 164 |
| İtalya | 16.320 | 10.200 | 16.110 | 10.380 | 37.890 | 172 |
| Japonya | 13.380 | 24.510 | 45.930 | 50.340 | **50.100** | 135 |
| Fransa | 19.590 | 9.060 | 2.130 | 14.700 | 15.120 | 448 |
| Britanya | 10.500 | −2.460 | −1.140 | −8.700 | 5.100 | 331 |
| Polonya | 6.780 | 8.250 | 7.830 | 17.700 | 22.740 | 73 |
| Türkiye | 9.750 | 9.300 | 6.720 | 480 | 0* | 0 |
| Portekiz | −60 | −1.140 | −2.490 | −3.450 | −6.090 | 60 |

**Değerlendirme:** 50–60k snowball büyük güçlerde hâlâ görülüyor: ABD Y6'da **66.870/ay**,
Japonya **50.100/ay**. Almanya 39.360, İtalya 37.890 ile 4.6'daki 25–35k çalışma bandını
aşıyor. Buna karşılık SSCB Y3'te 78.450'ye yükselip Y5–Y6'da negatife düşüyor; Britanya ve
Fransa düşük kalıyor. Dolayısıyla tek bir küresel gelir düşürücüsü farklı ülkeleri aynı
hedefe çekmez; gelir, ticaret ve imparatorluk giderleri ülke bazında ayrışıyor.

Türkiye 9.750/ay ile başlıyor (2,5–3,5k hedefinin üstünde), Y4'te 5.310/ay'a geriliyor;
Y5'te 80 ilden 28'ine, Y6'da 0 ile düşüyor. Kasa 430.493'e kadar büyüse de gelir üretimi ve
hayatta kalma aynı şey değil. `*` Y6'da Türkiye'nin toprağı kalmadığından gelir 0 olarak
raporlanıyor; bu sağ kalan oyuncunun Y6 bütçesini doğrulamaz.

Aktif/toprak sahibi ülkelerin medyanı 5.190/ay'dan 17.250/ay'a yükselerek 4.6'daki 5–7k Y6
bandını aşıyor; her yılda örneklenen ülke kohortu değişiyor. Başlangıç 2,5–3,5k hedefi de
geçmedi. Bu nedenle `startingIncomeMult` eklenmedi. Sonraki tasarım kararı ülke bazlı GDP
kalibrasyonu mu yoksa büyük güçler için farklı hedef bandı mı olacağı; simülasyon sonuçları
ikisini de bilgilendiriyor, ama seçim kullanıcıya ait.

Ek doğrulama: `LONG_SIM_1934=1 node scripts/run-tests.mjs src/engine/scenario1934LongSim.test.ts`
2557 günlük deterministik 1934–1941 koşusuyla 3/3 geçti; standart tarihî akış testinin sonucu
ayrıca §6'da kayıtlı.

### 1.10 Yapısal düzeltme sonrası 6 yıllık simülasyon (PR #59 + PR #61 — güncel ölçüm)

Koşu: `npx tsx scripts/simulate-balance.ts --mode WW2_1934 --years 6 --step 24 --out docs/balance-1934-6yil-structural.json`
(2.190 gün, `computeGameTick`, sabit seed, `hoursStep=24`). PR #59 sonrası baz ölçüm
`docs/balance-1934-6yil-postnerf.json` ile karşılaştırmalı olarak PR #61 yapısal sömürge
suç/huzursuzluk düzeltmesinin etkisini doğrular.

| Yıl | Aktif ülke | Savaş | Negatif gelirli | Ülke medyanı /ay | Türkiye il | Hazine | Türkiye net/ay | Türkiye sıra |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 0 | 76 | 0 | 1 | **2.160** | 80 | 1.080 | **2.580** | 14 |
| 1 | 73 | 0 | 2 | **2.220** | 80 | 35.542 | 2.880 | 14 |
| 2 | 71 | 1 | 0 | **2.100** | 80 | 68.205 | 2.430 | 15 |
| 3 | 70 | 1 | 0 | **2.160** | 80 | 95.650 | 2.070 | 19 |
| 4 | 70 | 1 | 0 | **2.370** | 80 | 116.987 | 1.530 | 22 |
| 5 | 70 | 0 | 0 | **2.880** | 80 | 133.215 | 1.050 | 25 |
| 6 | 70 | 3 | 1 | **3.060** | 80 | 143.482 | 660 | 33 |

**İzlenen ülkeler — yapısal düzeltme sonrası (aylık net altın ve Y6 il başına net):**

| Ülke | Y0 | Y1 | Y3 | Y5 | Y6 | Y6 il | Y0 net/il | Y6 net/il |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| SSCB | 10.320 | 14.970 | 16.680 | 21.330 | **16.590** | 388 | 27,7 | 42,8 |
| ABD | 7.380 | 7.440 | 6.060 | 9.960 | **11.220** | 156 | 47,3 | 71,9 |
| Japonya | 4.410 | 4.920 | 6.060 | 7.260 | **8.700** | 135 | 32,7 | 64,4 |
| Britanya | 4.020 | 3.840 | 4.050 | 7.170 | **7.470** | 331 | 12,1 | 22,6 |
| Fransa | 5.430 | 6.120 | 1.650 | 4.140 | **2.850** | 448 | 12,1 | 6,4 |
| Almanya | 5.160 | 6.930 | 2.160 | 4.800 | 720* | 164 | 35,8 | 4,4 |
| İtalya | 4.830 | 6.210 | 240 | 6.600 | −60* | 194 | 28,1 | −0,3 |
| Polonya | 2.640 | 2.250 | 3.210 | 2.970 | 1.200 | 85 | 36,2 | 14,1 |
| Türkiye (pasif) | 2.580 | 2.880 | 2.070 | 1.050 | 660 | 80 | 32,3 | 8,3 |
| Portekiz | −120 | −180 | 0 | 60 | **150** | 60 | −2,0 | 2,5 |

`*` Y6 örnekleme anında 3 aktif savaş sürüyor (Almanya ve İtalya cephe/seferberlik gideri altında).

**`postnerf` → `structural` karşılaştırmalı kazanımlar:**
- **Snowball kapandı:** ABD Y6 66.870 (§1.9) → 10.350 (`postnerf`) → **11.220/ay** (`structural`);
  Japonya 50.100 → 10.770 → **8.700/ay**; SSCB 78k/121k → 17.130 → **16.590/ay**.
- **Sömürge imparatorlukları çökmüyor:** `postnerf` koşusunda Y6'da Fransa −1.500/ay ve Britanya
  −4.920/ay'a düşüyordu; yapısal düzeltme sonrası ikisi de **6 yılın tamamında pozitif**
  (Fransa Y6 **+2.850/ay**, Britanya Y6 **+7.470/ay**).
- **Negatif gelirli ülke sayısı düştü:** Y2–Y5 boyunca **0 negatif gelirli ülke**; Portekiz Y0'da
  −120/ay ve Y1'de −180/ay ile açılıp Y2'de 0'a, Y4–Y6'da **+60/+150/ay** pozitife dönüyor
  (`postnerf`'te Y6 −1.770/ay idi).
- **Medyan hedef içinde:** Y0 medyan **2.160/ay** (p25: 1.320, p75: 2.850), Y6 medyan **3.060/ay**
  — Y0'da bandı aşan bir çakışma oluşmadı; dolayısıyla başlangıç akışına ek kırpım veya küresel
  `startingIncomeMult` gerekmedi.
- **Pasif Türkiye hayatta kaldı:** Türkiye 80 ilin tamamını 6 yıl boyunca korudu (Y0 **2.580/ay**,
  hazine 143.482); pasif ticaret erimesiyle Y6 net 660/ay'a indi.

---

## 2. Bulgular

### Bulgu 1 — `gameMode` odak çarpanlarına taşınmıyordu *(düzeltildi — `d487ce5`)*
`computeNationFocusModifiers(nation)` çağıran `constructionDuration.ts`, `nationalSupplyEngine.ts`,
`simulationEngine.ts` (`computeNationManpowerCap`, `computeNationRegimentStats`), `worldRankings.ts`
çağrıları `gameMode` iletmediği için `WW2_1934`'e özel odak pasifleri (ör. `buildDurationMult`)
sessizce yok sayılıyordu. `gameMode` parametresi eklendi ve tüm çağıranlara yayıldı.

### Bulgu 2 — İnşaat hızı çift sayılıyordu *(düzeltildi — `d487ce5`)*
Odakların `constructionSpeedPct` etkisi hem `buildDurationMult = 1/(1+c)` ile gün süresine,
hem de `dailyProvinceQueuesPhase`'de günlük ilerlemeye (`× (1+c)`) uygulanıyordu.
`computeNationFocusModifiers.buildDurationMult` artık `1`; hız yalnız günlük ilerlemede.

### Bulgu 3 — Sömürge cezası (`overextensionUpkeep`) ölçeklenmiyor *(Faz 1.5'te düzeltildi)*
Patch öncesi §1.7'de görüldüğü gibi `unassimilatedProvinceCount × 4,5 × adminCostMult`
sabit il cezası Britanya/Fransa gelirlerini aşıyordu. Bu patch'te gider `effectiveProvinces`
ile küçültülür (en çok %70 indirim); sömürge verimliliği 0,688 olarak korunur. Patch sonrası
tick-0 neti Britanya'da +10.500, Fransa'da +19.590/ay oldu (§1.8). Altı yıllık güncel
koşudaki ülke geneli sonuç §1.9'dadır; ekonomik düzeltme askerî ilhakı/haritadan silinmeyi
önlemedi.

### Bulgu 4 — Tech çarpanları oyuncu ve AI'da ayrı kopya ve biri eksik *(Faz 1.5'te ortaklaştırıldı)*
- Patch öncesi oyuncu: vergi için 11 tech (+%112 yığılma), üretim için 12 tech (+%140 yığılma).
- Patch öncesi AI: vergi için 6 tech (`eco_1/3b/4/6/8/10`), üretim için 5 tech
  (`eco_2/6/8/10/sci_4`).
- Sonuç: aynı ülke + aynı tüm eco/sci tech ile oyuncu 136.320/ay iken AI gross 94.731/ay
  (oran 0,69); savaş/odak çarpanı AI'da hiç yok. **Bu patch öncesi teşhistir:** Faz 1.5'te
  vergi/üretim tech listeleri ortaklaştırıldı, AI üretim katsayısı `0,008` yapıldı ve
  overextension hesabı ortaklandı. Tam parite henüz yok; AI ticaret hesabı ayrı basitleştirilmiş
  (ayrıntı §4.3).

### Bulgu 5 — 1934 il başına GDP ve ticaret tabanı 2026'nın 2–3 katı *(yeni, Faz 1.5)*
- `baseGdp`: 1934 toplam 30.822 / 4.017 il (ort. 7,67), 2026 toplam 25.306 / 4.017 (ort. 6,30).
- Sömürge imparatorlukları `provinceOwnerOverrides` ile haritayı **5–15 kat** büyütüyor:
  Britanya 59 il → 331 il, Fransa 136 → 448; `empireScale` taban 0,18'de kalıyor ama
  `baseProduction` yine de 4–6 kat artıyor.
- Ticaret tarafı: `baseDomesticTrade = baseProduction × 0.16 × tradeMult`; `tradeMult`'e
  eklenen `ref_free_trade_zones` +20%, tech'ler (`eco_3` +30, `eco_4b` +18, `eco_6b` +25,
  `eco_8b` +25, `eco_9b` +25), `math.min(0.7, tradeAgreements × 0.12)` (Türkiye 5 anlaşma = +60%),
  `tradeHubBonus` normalization (+%2–41) ve **tüm bunların üzerine `legMods.tradeMult` ve
  `focusMods.tradeMult` çarpanı**. Ölçülen `tradeMult` Türkiye 5,6× / İngiltere 3,8× /
  Fransa 4,4×. Ticaret, baseProduction'ın %16'sı olarak tasarlanmışken fiilen
  **vergi+üretimin %70–100'ü** kadar geliyor.

### Bulgu 6 — Başlangıç kasası formülü 1934'te çalışmıyor *(`worldBuilder`'da sadece 2026 için)*
`nations` bloğundaki `treasury = max(150, seed.treasury × startingGoldMultiplier × 0.18)`
yolu 1934 devletleri için `scenario1934Builder.ts:293`'teki `treasury: Math.round(stDef.treasury × 0.45)`
ile **eziliyor** (ör. 276: 4600 × 0.45 = 2070). Yani 1934'te 0,18 katsayısı devre dışı; kasa
2026'nın ~2,5×'i. Bu tutarsızlık Faz 1.5.1'de tek kurala bağlanmalı.

---

## 3. Faz 0 — Tamamlanan (referans)

| Hata | Düzeltme | Commit |
|---|---|---|
| Bulgu 1 | `gameMode` odak çarpanlarına ve tüm çağıranlara taşındı | `d487ce5` |
| Bulgu 2 | `buildDurationMult = 1`; hız tek yerde (günlük kuyruk) | `d487ce5` |

Testler: `constructionDuration.test.ts` 4/0, `tsc --noEmit` temiz, `check-circular-deps.mjs`
yalnız 650 satır uyarısı. `nationalFocusEngine.ts` satır sayısı 650 sınırına yaklaşıyor —
Faz 2 odak eklerken yeni tipler/yardımcılar ayrı dosyalara çıkarılmalı.

---

## 4. Faz 1.5 — Ekonomi Dengesi ve Erken Snowball (yeni ana başlık)

Amaç: **başlangıç akışı büyük güçlerde ~2–3k/ay**, **6. yılda ~25–35k/ay** ve **AI-oyuncu
parite**. Alt başlıklar aşağıda; her biri ayrı PR/diff olacak şekilde sıralıdır.

### 4.1 Başlangıç net gelirini 2–3k bandına indirme — tek katsayı doğrulanmadı

Hedef değişmedi: 1934'te büyük güçlerin aylık **net** geliri 2,5–3,5k olsun; hazine miktarı
ayrı bir değişkendir. Ancak bu hedefi tek bir `startingIncomeMult` ile çözme önerisi
ölçümde doğrulanmadı.

**Gerçek giderlerle yapılan hesap:** Faz 1.5'in sömürge cezası değişikliği ve ortak tech
formülü sonrası, katsayısız tick 0 netleri SSCB 37.920, ABD 23.340, Almanya 17.010,
İtalya 16.320, Türkiye 9.750, Polonya 6.780, Fransa 19.590, Britanya 10.500 ve
Portekiz −60/ay. Planlanan katsayı `difficultyIncomeMult` içine eklenirse **vergi+üretimi**
çarpacak; ticaret ve giderler sabit kalacak. Bu gerçek uygulama biçimine göre:

| Ülke | Hedef 2,5–3,5k net için gereken `k` | `k=0,25` olursa net/ay |
|---|---:|---:|
| SSCB | 0,080–0,106 | 9.030 |
| ABD | 0,173–0,213 | 4.440 |
| Almanya | 0,182–0,238 | 3.713 |
| İtalya | 0,193–0,252 | 3.473 |
| Türkiye | 0,049–0,180 | 4.035 |
| Polonya | 0,462–0,587 | 818 |
| Fransa | 0,457–0,489 | −4.012 |
| Britanya | 0,673–0,714 | −7.837 |
| Portekiz | 1,577–1,802 | −3.390 |

**Sonuç:** Tek bir küresel katsayı hedefi karşılamıyor: aynı `k` SSCB'yi fazla yüksek
bırakırken Fransa/Britanya'yı negatife itiyor. `0,25` de hedef dışı (SSCB 9k, ABD 4,4k,
Fransa/Britanya negatif). Bu yüzden katsayı **koda eklenmedi**. Güncel altı yıllık rapor
(§1.9) büyük güçler arasındaki farkı doğruluyor: Y6 ABD 66.870, Japonya 50.100, Almanya
39.360 ve İtalya 37.890/ay; SSCB Y3'te 78.450 iken Y6'da −12.240, Britanya 5.100 ve Fransa
15.120/ay. GDP ülke bazlı kalibrasyonu ile süper güçlere ayrı hedef bandı seçeneklerinden
hangisinin tercih edileceği kullanıcı kararı olarak açık bırakıldı.

`startingGoldMultiplier` / başlangıç hazinesi, aylık akıştan ayrıdır; 1934 kasa formülü ve
trade tabanını bu patch'te değiştirmedim. Bunlar başlangıç akışı kalibrasyonu netleşince
ayrı ölçülecek.

### 4.2 Tech çarpanlarını ortak ve matematiksel olarak güvenli hâle getirme

Eski planın `1,45 + (x−1,45)^0,72` eğrisi yanlıştı: `x=2,12` için yaklaşık `2,20`,
`x=2,40` için yaklaşık `2,41` üretir; iddia edilen 1,72 / 1,85 değerlerini vermez ve bazı
aralıklarda girdiyi büyütür. Kodda bu formül kullanılmıyor.

**Uygulanan ortak tech soft-cap:**

`effectiveBonus = rawBonus × 0,45 / (rawBonus + 0,45)`

Her ek tech pozitif ama azalan marjinal getiri sağlar; tech kaynaklı çarpan 1,45'e
asimptotik yaklaşır, üstüne çıkmaz. Oyuncu ve AI aynı
`src/engine/core/techEconomyModifiers.ts` fonksiyonunu kullanır.

- 48 eco/sci tech'in ham vergi bonusu **+2,14** → etkin vergi tech çarpanı **1,372**.
- Ham üretim tech bonusu **+4,00** → etkin üretim tech çarpanı **1,404**.
- `TECH_INVESTMENT_BONUS` için eski tam teknoloji sonucu aynı 1934 snapshot'ında **4,53**
  idi; yatırım tech çarpanı artık **2,8 tavanlı** ve eşik üstünde %75 marjinal getiri alır.
  İl yatırımının değerli kalması için test edilen Pamuk/Oil karşılaştırması korunur.
- `provinceDevelopmentCalc` içindeki bina, toplam yatırım ve GDP-bina eğrileri de eşik
  üstünde yalnızca ham artışın yarısını uygular; soft-cap artık değeri şişirmez.

**Statik sonuç:** aynı 1934 Türkiye snapshot'ına 48 eco/sci tech bir anda verildiğinde net
aylık **79.170 → 26.970** oldu (statik karşılaştırma; gerçek altı yıllık simülasyon yerine
geçmez). Altı yıllık simülasyon tamamlandı (§1.9), ancak Türkiye Y6'da toprağını kaybettiği
için 25–35k hedefini test etmedi; ülke-geneli medyan da hedefin üzerinde kaldı. Bu yüzden bu
koşu tek başına tech getirisi için yeni sayısal ayar gerekçesi oluşturmuyor.

### 4.3 AI gelir modeli paritesi

- Oyuncu ve AI vergi/üretim tech bonuslarını ortak `calculateEconomyTechnologyModifiers`
  ile alır; AI'nin eksik tech listesi kaldırıldı.
- AI ekonomi bütçesinin üretim katsayısı oyuncuyla aynı `0,008` oldu.
- Oyuncu ve AI sömürge/overextension gideri de aynı ortak fonksiyondan geçer.
- Tam AI gelir paritesi henüz iddia edilmiyor: AI'nin ticaret hesabı basitleştirilmiş ve
  `grossWeeklyGain` alt sınırı 260/hafta olarak duruyor. §1.9'daki izlenen gelirler
  `calculateNationEconomy` raporudur; 792 oyuncu hesabı, diğer ülkeler `isPlayer:false` ile
  ölçülür. Bu, AI'nin gerçek haftalık bütçe planlayıcısıyla birebir eşitlik testi değildir;
  AI/oyuncu gelir paritesi ayrıca doğrulanmalı. Bu turda değiştirilmedi.

### 4.4 Gider tarafı — sömürge cezası ve yönetim

**Uygulanan:** sabit `4,5 altın/il/gün` overextension gideri, etkin idare edilen il sayısına
göre ölçeklenir:

`dailyOverextension = round(unassimCount × 4.5 × adminCostMult × clamp(12 / max(12, effectiveProvinces), 0.3, 1))`

`effectiveProvinces`, altyapı/yönetim hesabıyla aynı sayımdır (normal il 1, yoğun alt il
0,25). Büyük imparatorluk indirimi en fazla %70'tir; sömürge cezası sıfırlanmaz. Oyuncu ve
AI haftalık hesapları aynı fonksiyonu kullanır.

| Ülke | Eski overextension /ay | Yeni /ay | Patch sonrası net /ay |
|---|---:|---:|---:|
| Britanya | 30.960 | 9.300 | 10.500 |
| Fransa | 35.370 | 10.620 | 19.590 |
| Portekiz | 5.670 | 2.400 | −60 |
| İtalya | 5.430 | 1.620 | 16.320 |

Sömürge verimliliği 0,688'de kalır; değiştirilmedi. **Yönetim** sabiti de bu patch'te
2,4 altın/il/gün ve 12 ücretsiz il olarak kaldı; önceki 1,6 / 14 önerisi bu patch'te
uygulanmadı ve simülasyon sonrası ayrıca test edilmeli. Britanya ve Fransa artık başlangıçta
pozitif, fakat hâlâ
2,5–3,5k hedefinin üstünde; başlangıç gelir ölçeği §4.1'de ayrı karardır.

Askeri gider `BASE_ARMY_UPKEEP_PER_THOUSAND = 2,3065` olarak korundu; barış zamanı
başlangıç garnizonuna `×0,6` indirimi bu patch'te uygulanmadı.

### 4.5 Pasif oyuncunun haritadan silinmesi (ayrı denge konusu)

Patch öncesi baseline'da 792 (pasif Türkiye) 4. yılda 5 ülkelik koalisyon
(380+276+724+887+818) tarafından 80 ilinin tamamından ediliyordu. Güncel simülasyonda
(§1.9) Türkiye 4. yıl sonuna kadar 80 ilde kalıyor; 5. yılda 28'e, 6. yılda 0'a düşüyor.
Hazine 430.493 iken net gelir 0; ülke sırası da 14'ten 71'e geriliyor. Yani gider patch'i
başlangıçtaki bütçe baskısını azalttı ama askerî yenilgiyi önlemedi.

1934'ün tarihsel akışı için saldırı beklenebilir; **pasif bir ülkenin tamamen ilhakı** ayrı
bir savaş/barış dengesi konusu. Güncel probe savaşın saldırgan listesini/ilhak anını
raporlamadığından, önce bunu telemetriyle izlemek gerekir. Sonraki seçenek: 1934 barış skor
eşiklerini **×1,25** ölçekle ve tam ilhak için "saldırganın il sayısı ≥ 2× hedef" koşulu
getir; tarihî odak/AI akışıyla birlikte değerlendirilmelidir.

### 4.6 Hedef eğri (revize kabul kriteri — A yolu)

Eski §4.6 medyan bandı (Y0 900–1.400 → Y6 5.000–7.000) snowball öncesi yüksek AI enflasyonuna göre
kurulmuştu. PR #59 ve PR #61 sonrası snowball kaldırıldığı ve büyük imparatorluklar il sayısına
göre ayrıştığı için **A yolu** kapsamında hedef tablosu revize edildi:

| Yıl | Aktif oyuncu net/ay (büyük güç)* | Medyan ulus net/ay | Mega-imparatorluk (400+ il) net/ay | Mega-imparatorluk net/il/ay | Not |
|---|---:|---:|---:|---:|---|
| 0 (1934) | 2.500–3.500 | **1.500–2.500** | 3.500–12.000 | **8–30 / il** | başlangıç bandı |
| 1 | 4.500–6.500 | **1.700–2.700** | 3.500–16.000 | **8–42 / il** | erken büyüme |
| 3 | 9.000–14.000 | **2.000–3.200** | 1.500–19.000 | **3–48 / il** | savaş/mobilizasyon toleranslı |
| 6 | **25.000–35.000** | **2.500–4.000** | 2.500–22.000 | **6–55 / il** | snowball tavanı |

**Kapsam ve ölçüm kuralları:**
- `*` **Aktif oyuncu bandı (Y6 25.000–35.000/ay) korunur; ancak pasif headless simülasyon
  (`scripts/simulate-balance.ts`) bunu ölçemez.** Pasif simde oyuncu (792 Türkiye) teknoloji, bina,
  yatırım, odak ve savaş kararı almadığı için yalnızca başlangıç akışını (Y0 **2.580/ay** — hedef
  içinde), pasif hayatta kalmayı ve AI/dünya medyan dengesini doğrular. Y6 25–35k aktif oyuncu
  bandı el ile oynanan kampanya veya aktif oyuncu botuyla doğrulanmalıdır.
- **Mega-imparatorluk (400+ il) il başına gelir bandı:** Ham toplam gelir yerine `netMonthlyGold / provinces`
  ile değerlendirilir; sömürge ağırlıklı mega-imparatorluk (ör. Fransa 448 il, %70 sömürge →
  **6–15 altın/il/ay**; yakın ölçekli karşılaştırma Britanya 331 il → **11–23 altın/il/ay**) ile
  çekirdek ağırlıklı karasal mega-güç (ör. SSCB 372→388 il → **28–55 altın/il/ay**) aynı tabloda
  ayrıştırılır. Hiçbir AI gücü 50–60k/ay snowball bölgesine çıkmamalıdır.
- **Başlangıç akışı kararı:** Y0 medyanı **2.160/ay** ile revize **1.500–2.500/ay** bandının
  içinde kaldığından ek başlangıç akışı kırpımına gerek görülmedi; küresel `startingIncomeMult`
  reddedilmiş karar olarak kapalı kalır.

**Yapısal koşu doğrulaması (§1.10 — `docs/balance-1934-6yil-structural.json`):**
- **Y0:** Medyan **2.160/ay** (✓ 1.500–2.500), Türkiye **2.580/ay** (✓ 2.500–3.500), Fransa 448 il
  **5.430/ay (12,1/il)** (✓ 8–30/il).
- **Y1:** Medyan **2.220/ay** (✓ 1.700–2.700), Fransa **6.120/ay (13,7/il)** (✓), Britanya
  **3.840/ay (11,6/il)** (✓).
- **Y3:** Medyan **2.160/ay** (✓ 2.000–3.200), Fransa **1.650/ay (3,8/il)** (✓), SSCB 382 il
  **16.680/ay (43,7/il)** (✓).
- **Y6:** Medyan **3.060/ay** (✓ 2.500–4.000), Fransa 448 il **2.850/ay (6,4/il)** (✓ 6–55/il),
  SSCB 388 il **16.590/ay (42,8/il)** (✓), ABD **11.220/ay** (snowball yok ✓), Japonya
  **8.700/ay** (snowball yok ✓).
- **Açık kalan tek Y0 açığı:** Portekiz Y0 **−120/ay** (Y1 −180/ay, Y2'de 0, Y4–Y6 pozitif +60/+150/ay);
  hedefli Y0 Portekiz kalibrasyonu P1 #2 maddesinde ele alınır.

### 4.7 Dokunulacak dosyalar (Faz 1.5)

| Dosya | Değişiklik |
|---|---|
| `src/engine/simulationEngine.ts` | ortak tech modifier ve ölçeklenen overextension gideri |
| `src/engine/ai/aiEconomyBalance.ts` | aynı tech/upkeep formülleri; AI bütçe katsayısı paritesi |
| `src/engine/core/techEconomyModifiers.ts` | oyuncu/AI ortak vergi ve üretim tech soft-cap'i |
| `src/engine/core/provinceDevelopmentCalc.ts` | yatırım tech tavanı ve şişirmeyen diminishing returns |
| `src/engine/realisticExpenses.test.ts` | overextension AI/oyuncu paritesi |
| `src/engine/core/techEconomyModifiers.test.ts` | soft-cap matematiği ve ortak tech listesi |
| `src/engine/core/provinceDevelopmentCalc.test.ts` | il yatırımı tavanı ve yatırım getirisinin korunması |

---

## 5. Faz 2 — Odak Ağacı Büyütme

Mevcut durum: `nationalFocusCatalog.ts` 28 evrensel odak (INDUSTRIAL 5, MILITARY 6, NAVAL_AIR 6,
STATECRAFT 6, DOCTRINE/apex), `historicalFocusPacks1934.ts` **49 tarihî odak** (792: 12, 276: 8,
643: 5, 380: 5, 392: 4, 826: 4, 250: 4, 840: 3, 616: 4).

Öneri (HOI4 klonu değil, mevcut `NationalFocusDef` modeliyle):
1. **Türkiye'yi 12 → 18 odağa çıkar** (ilk turda zaten 12 var; eksik dallar: ordu modernizasyonu,
   demiryolu/maden, sanayi bölgeleri, Boğazlar savunması, Hatay/Balkan alternatifleri).
2. **Her büyük güç için 2–3 "ekonomi/kalkınma" odağı** ekle (demir-çelik, elektrik, silah
   fabrikası, tarım) — hepsi `passiveBonus` ile **§4.2 tavanlarına tabi** (+%3–6 üretim gibi),
   böylece odaklar da snowball üretmez.
3. **Yeni odak tipi yok**: mevcut `instantReward`, `passiveBonus`, `geopolitics`,
   `aiPreferredMinTick`, `mutuallyExclusiveGroup` alanları yeterli.
4. **Kısıt:** `nationalFocusEngine.ts` 650 satır sınırına yakın; yeni odaklar yalnız veri
   dosyalarına eklenir, mantık ayrı modüle (`nationalFocusCatalog` alt dosyası) çıkarılır.
5. **Kabul:** her ülke için en az 3 dallı ağaç olmalı, `getNationalFocusCatalogForNation`
   her 1934 ülkesi için ≥ 4 odak döndürmeli; `aiPreferredMinTick` tarih kapıları korunur.

---

## 6. Faz 3 — WW2_1934 AI'sının Tarihî Akışı

Mevcut 49 odak zaten büyük ölçüde akışı tanımlıyor: Renanya → Anschluss (220) → Südet (420)
→ Molotov/Anti-Komintern (540) → Danzig (2019) → Batı Cephesi (2271) / Barbarossa (2674).
Patch öncesi ayrıntılı `docs/balance-1934-6yil.json` koşusunda Almanya 1. yılda 3 eco tech,
3. yılda 6, 6. yılda 11 eco tech açmış; 1 ilhaktan (159 il) 2 ilhaka (170), 3. yılda 181'e
çıkmıştı. Bu eski gelir tablosu Faz 1.5 sonucu olarak okunmamalı; güncel koşunun özeti §1.9.
Güncel tam tarihî test 2557 gün/1941'e kadar tamamlandı ve temel simülasyon/diplomasi
invariant'ları geçti; gerçek tarihî savaş sonuçlarını ince ayarlama hedefi sonraki fazda.

Faz 3 hedefleri:
1. **Barışçıl ilhak akışı:** Anschluss (040) ve Südet (203_Sudetler) `peacefulYieldChanceBias`
   (82/74) — simülasyonda gerçekleşmesi için Almanya'nın ilhak sonrası **core** kabul etmesi
   ve AE'nin (aggressive expansion) ittifak kırıcı olmaması gerekir.
2. **İttifaklar:** Molotov (643 ile saldırmazlık) vs Anti-Komintern (380/392 ile ittifak)
   karşılıklı dışlayan; AI `pickAiDesiredNationalFocus` skorlamasında `aiWeightBoost` ile
   kişilik (`CONQUEROR/REVANCHIST`) ağırlığı zaten var — savaş sırasında `aiAvoidWhileAtWar`
   odakları -25 ceza alıyor. Bu, Barbarossa'nın 1941'e kadar gecikmesini sağlıyor.
3. **Savaş çıktıları ve ilhak:** `focusGeopoliticsResolver.ts` `declareWarOnNationIds` /
   `territorialDemands` / `annexNationId`; barış masası `docs`'ta yok, ancak `aiPeaceSettlements.ts`
   ve `actions/peaceBudgetCalculator.ts` mevcut. **Eksik olan:** "Danzig sonrası Polonya'nın
   ilhakı", "Fransa'nın teslimi", "Barbarossa'da SSCB'nin geri çekilmesi" gibi tarihî
   sonuçların **AI barış seçimi** tarafından tercih edilmesi. Öneri: her zaferden sonra
   `aiPeaceSettlements` tarafına "tarihî hedef il listesi" (ör. Almanya için 616_GDN, 616_WRO,
   616_PZN, 250_*) öncelik sırası eklenir; bu liste `historicalFocusPacks1934.ts`'teki
   `territorialDemands` verisinden türetilir (yeni veri yok).
4. **Doğrulama:** normal `scenario1934LongSim.test.ts` koşusu Phase A (1934 açılışı),
   Phase B (2019+ Danzig) ve deterministik seed kontrollerini **3/3** geçti. Ayrı
   `LONG_SIM_1934=1` koşusu da tam 2.557 günü 1941'e kadar ilerletip **3/3** geçti; bu yol
   Phase A/B kısa senaryoları yerine tam simülasyon invariant'larını sınar. Faz 3'te mevcut
   eşikler korunur; yeni hedef: **1940–1941'de Batı Cephesi/Barbarossa'nın gerçekleşmesi**.

---

## 7. Faz 4 — Test ve Doğrulama

**Tamamlanan doğrulama (2026-12-14):**
- Dokuz hedefli test dosyası (ekonomi, tech, yatırımlar, inşaat süresi, sanayi ekipmanı,
  odaklar ve ikmal): **72/72 test geçti**.
- Geniş `--changed` koşusu: **349/352 geçti**. Kalan üç hata `warAndDiplomacy.test.ts`'teki
  iki `pendingWarMove` beklentisi ve `multiplayerRoomManager.test.ts`'teki geri bildirim
  beklentisi; ilgili test ve `singleArmyMovement` / multiplayer manager kaynakları bu patch'te
  değiştirilmedi. Bu başarısızlıklar ekonomi doğrulamasına dahil değil.
- `node scripts/run-tests.mjs src/engine/scenario1934LongSim.test.ts`: **3/3 geçti**
  (1934 açılışı, 1939 Danzig penceresi, deterministik seed).
- `LONG_SIM_1934=1 node scripts/run-tests.mjs src/engine/scenario1934LongSim.test.ts`:
  **3/3 geçti**; tam 2.557 günlük koşu 1941'e ulaştı; tarih gerilemesi ve karşıt pakt
  çakışması yok, en az bir büyük-güç savaşı gözlendi.
- `npx tsc --noEmit`: geçti.
- `node scripts/check-circular-deps.mjs`: 607 kaynak dosyada 0 circular dependency,
  0 katman ihlali, 0 type-safety ihlali.
- Altı yıllık üretim raporu: `docs/balance-1934-6yil-current.json`;
  sonuç yorumu §1.9'da.

**Güncel kabul durumu (2026-12-17, yapısal koşu §1.10 + revize §4.6):**
- Y0–Y6 medyan eğrisi (2.160 → 3.060/ay), Y0 Türkiye açılışı (2.580/ay), mega-imparatorluk il
  başına gelir bandı (Fransa 448 il: 12,1 → 6,4/il; Britanya 331 il: 12,1 → 22,6/il; SSCB:
  27,7 → 42,8/il) ve 50–60k snowball engeli **geçti**.
- **Açık kalanlar:** Portekiz Y0 −120/ay (P1 #2); aktif oyuncu Y6 25–35k hedefi (pasif sim
  ölçemez, aktif kampanya/bot testi gerekir); AI haftalık bütçe planlayıcısı ile
  `calculateNationEconomy` birebir parite doğrulaması.

---

## 8. Onaylanan kararlar

Kullanıcı şu kararları onayladı: **(1)** 1934 büyük güç başlangıç net hedefi 2,5–3,5k;
**(2)** tech bonusu için +%45 soft-cap; **(3)** sömürge giderini tamamen kaldırmak yerine
ülke büyüklüğüne göre ölçekleme + suç/huzursuzluk sarmalının yapısal kırılması (PR #61);
**(4)** önce ekonomi, sonra AI/odak akışı; **(5)** **A yolu** — küresel `startingIncomeMult`
eklenmeden §4.6 medyan bandının post-snowball ölçüme göre revize edilmesi ve 400+ il
mega-imparatorluklar için ayrı il başına gelir bandı tanımlanması.

Yapısal 6 yıllık koşu (`docs/balance-1934-6yil-structural.json`) Y0 medyanını **2.160/ay**,
Y6 medyanını **3.060/ay** olarak doğruladığı için başlangıç akışına ek kırpım gerekmedi;
yalnız Portekiz Y0 (−120/ay) hedefli olarak P1 #2'ye bırakıldı.

---

## Ek — Ölçüm komutları ve ham veriler

- `docs/balance-1934-6yil.json`: Faz 1.5 öncesi ayrıntılı ülke gelir baseline'ı, karşılaştırma
  için korundu.
- `docs/balance-1934-6yil-current.json`: Faz 1.5 ilk patch 6 yıllık simülasyonu (§1.9).
- `docs/balance-1934-6yil-postnerf.json`: PR #59 ekonomi nerf'leri sonrası 6 yıllık baz ölçüm.
- `docs/balance-1934-6yil-structural.json`: PR #61 yapısal sömürge/suç düzeltmesi sonrası 6 yıllık
  güncel doğrulama koşusu (§1.10, §4.6).
- Ölçüm probeları (geçici `/tmp/`): `seed_income.ts`, `growth_probe.ts`, `mult_probe.ts`,
  `techcost2.ts`, `supply_probe.ts`, `overext.ts`, `trademult_probe.ts`, `ai_parity.ts`,
  `upkeep_probe.ts`, `new_econ_probe.ts`.
- Temel sabitler: `PROVINCE_GOVERNANCE_GOLD_PER_DAY = 2,4`; `FREE_GOVERNED_PROVINCES = 12`;
  `BASE_ARMY_UPKEEP_PER_THOUSAND = 2,3065`; `TECH_RESEARCH_LENGTHEN_MULT = 1,35`;
  `EXPECTED_TIER_YEARS_1934` (tier 12 → 1948); `empireScale = max(0,18, 1,56/pow(provs,0,68))`.
- 1934 hedef GDP'leri (`scenario1934.json`): 840 2150, 826 1780, 643 1680, 276 1520,
  250 1460, 392 1280, 156 1120, 380 1060, 616 680, 792 620 (40 devlet, toplam 26.940).
