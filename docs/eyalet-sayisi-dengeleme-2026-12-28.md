# 2026 Senaryosu Eyalet Sayısı Kıyaslama ve Dengeleme Raporu (Avrupa, Balkanlar & Dünya)

> Tarih: **28 Aralık 2026** · Sürüm: **`v1.14.0`** · Senaryo: **`STANDARD_2026`**
> Kaynak: `initializeWorld2026('STANDARD_2026')` + `d3-geo` gerçek küresel yüzölçümü ölçümü.
> Veri Üreticileri: `src/engine/dense3000/europeAndMedSeeds.ts`, `eurasiaAndMenaSeeds.ts`, `americasAfricaOceaniaSeeds.ts`.

---

## 1. Genel Dünya Ölçeği (FLODA vs AoH2 vs AoH3)

| Oyun / Harita | Toplam Eyalet | Not |
|---|---|---|
| **AoH3 — Tam Dünya Haritası** | **13.892** | PC odaklı ultra yoğun harita |
| **AoH3 — Smaller Map DLC (`EarthM`)** | **5.532** | Resmî hafifletilmiş alternatif |
| **AoH2 — Varsayılan Dünya** | **4.269** (~**3.988** kara) | Klasik mobil/PC dengesi |
| **FLODA (`STANDARD_2026`)** | **4.017 kara eyaleti** (`942` ana + `3.075` alt bölge / *dense*) | **182 ülke** — *eski kod yorumundaki "3.153" sayısından ~864 eyalet daha büyük!* |

> **Dürüstlük Notu (AoH3 Ülke Bazlı Sayılar):** AoH3'ün resmî wiki veya açık veritabanlarında ülke bazında sabit eyalet sayısı listesi yayımlanmamıştır (sadece küresel `13.892` / `5.532` sayıları resmîdir; tek bir ülkenin sayısını AoH3 içinde *Modern World* senaryosunu açıp ülkeye tıklayarak doğrulayabilirsin). Bu nedenle uydurma AoH3 ülke sayısı yazmak yerine, **kendi gerçek verilerimizle** ülke başına **`km²/il`**, **`il/100.000 km²`** ve **mobil dokunulabilirlik / FPS** dengesini ölçtük.

---

## 2. Şok Eden Dengesizlik Bulguları (Kendi Verimizden)

1. **11 Balkan Ülkesi = `386` Eyalet (Dünyanın %9,6'sı!)**
   - 11 Balkan ülkesinin toplam yüzölçümü **`762.404 km²`** — yani **Türkiye'den (`783.048 km²`) daha küçük!**
   - Buna rağmen Türkiye'de **81** eyalet varken, aynı büyüklükteki Balkanlarda **386** eyalet var (**4,76 kat fazla!**).
2. **Batı Avrupa "Büyük 4" (`FRA 136 + DEU 130 + ESP 125 + ITA 124 = 515`) = Dünyanın %12,8'i!**
   - Bu 4 ülkenin toplamı **Rusya (`194`) + ABD (`152`) + Çin (`144`) = `490`** toplamından bile **FAZLA!**
3. **Yunanistan (`76` eyalet):**
   - Brezilya (`77` — **65 kat büyük!**) ile neredeyse aynı!
   - Ukrayna (`66`), Polonya (`64`), İngiltere (`59`), Kanada (`55`), Meksika (`40`), Avustralya (`40`), Endonezya (`38`)'dan **DAHA FAZLA!**
4. **Karadağ (`14` eyalet) — Oyundaki En Aşırı Bölünmüş Ülke:**
   - Sadece `13.427 km²` üzerinde **14 eyalet** (`959 km²/il`, **104,3 il/100k km²**) — yatay telefonda parmakla seçmek bile zorlaşıyor.
5. **İran (`106` eyalet):**
   - Hem Türkiye (`81`)'den hem **Hindistan (`101`, 1.4B nüfus & 2× alan)**'dan fazla!

---

## 3. AŞIRI FAZLA Bölünmüş Ülkeler (Azaltma Önerisi — Avrupa & Balkanlar)

| Ülke | Şu An (`ana` + `dense`) | `km²/il` | `il/100k km²` | **Önerilen Hedef** | Fark |
|---|---|---|---|---|---|
| **Karadağ** | **14** (1+13) | 959 | **104,3** | **3 – 4** | **−10** |
| **Kosova** | **10** (1+9) | 1.122 | **89,1** | **2 – 3** | **−7** |
| **Slovenya** | **16** (3+13) | 1.193 | **83,8** | **4 – 5** | **−11** |
| **Arnavutluk** | **22** (3+19) | 1.348 | **74,2** | **5 – 6** | **−16** |
| **Kuzey Makedonya** | **18** (1+17) | 1.390 | **72,0** | **4 – 5** | **−13** |
| **Hırvatistan** | **38** (3+35) | 1.538 | **65,0** | **9 – 11** | **−27** |
| **Bosna-Hersek** | **32** (3+29) | 1.579 | **63,3** | **7 – 9** | **−23** |
| **Yunanistan** | **76** (14+62) | 1.723 | **58,0** | **20 – 24** | **−52** |
| **Sırbistan** | **42** (4+38) | 1.815 | **55,1** | **11 – 14** | **−28** |
| **Bulgaristan** | **48** (5+43) | 2.292 | **43,6** | **14 – 16** | **−32** |
| **Romanya** | **70** (10+60) | 3.397 | **29,4** | **26 – 30** | **−40** |
| **Belçika** | **13** (2+11) | 2.310 | 43,3 | **5 – 6** | **−7** |
| **İtalya** | **124** (18+106) | 2.430 | 41,1 | **48 – 56** | **−68** |
| **Almanya** | **130** (20+110) | 2.739 | 36,5 | **52 – 60** | **−70** |
| **Hollanda** | **14** (4+10) | 2.844 | 35,2 | **6 – 8** | **−6** |
| **İspanya** | **125** (20+105) | 4.061 | 24,6 | **55 – 65** | **−60** |
| **Fransa** | **136** (20+116) | 4.734 | 21,1 | **65 – 75** | **−61** |
| **İngiltere** | **59** (16+43) | 3.995 | 25,0 | **32 – 38** | **−21** |
| **Polonya** | **64** (12+52) | 4.831 | 20,7 | **36 – 42** | **−22** |
| **Japonya** | **74** (15+59) | 4.930 | 20,3 | **42 – 48** | **−26** |
| **İran** | **106** (15+91) | 15.216 | 6,6 | **60 – 70** | **−36** |
| **Güney Kore** | **34** (12+22) | 2.819 | 35,5 | **16 – 20** | **−14** |
| **Moldova** | **10** (3+7) | 3.223 | 31,0 | **4 – 5** | **−5** |
| **Danimarka** | **13** (5+8) | 3.379 | 29,6 | **6 – 8** | **−5** |
| **İsviçre** | **13** (2+11) | 3.541 | 28,2 | **5 – 7** | **−6** |
| **Slovakya** | **12** (4+8) | 3.910 | 25,6 | **6 – 8** | **−4** |
| **Çekya** | **18** (4+14) | 4.498 | 22,2 | **10 – 12** | **−6** |
| **Macaristan** | **20** (6+14) | 4.612 | 21,7 | **11 – 14** | **−6** |
| **İrlanda** | **14** (3+11) | 4.804 | 20,8 | **7 – 9** | **−5** |
| **Portekiz** | **18** (8+10) | 4.947 | 20,2 | **10 – 12** | **−6** |

> **Balkanlar 11 Ülke Özeti:** `386` → **`~105 – 125`** eyalet (**~−260 ila −280 eyalet**).
> **Batı/Orta Avrupa Özeti:** `~700+` → **`~320 – 380`** eyalet (**~−350 eyalet**).

---

## 4. DENGELİ / REFERANS Ülkeler (Dokunma veya Ufak İnce Ayar)

| Ülke | Şu An (`ana` + `dense`) | `km²/il` | `il/100k km²` | Değerlendirme |
|---|---|---|---|---|
| **Türkiye** | **81** (38+43) | 9.667 | 10,3 | **İdeal referans!** (Gerçek 81 il; mobil için max **65–81** arası çok temiz) |
| **Ukrayna** | **66** (10+56) | 9.091 | 11,0 | Gayet dengeli (istersen `48–55`e çekilebilir) |
| **Belarus** | **20** (4+16) | 10.406 | 9,6 | Dengeli (`14–18`) |
| **Avusturya** | **15** (5+10) | 5.658 | 17,7 | Hafif fazla (`9–11`) |
| **Litvanya / Letonya / Estonya** | **11 / 9 / 7** | 5.776–7.070 | 14,1–17,3 | Hafif azaltılabilir (`6 / 5 / 4`) |
| **Gürcistan / Ermenistan / Azerbaycan** | **10 / 6 / 12** | 4.769–7.585 | 13,2–21,0 | Hafif azaltılabilir (`7 / 4 / 8`) |
| **İsveç / Norveç / Finlandiya** | **25 / 23 / 23** | 14.770–18.088 | 5,5–6,8 | Çok dengeli! |
| **Mısır** | **43** (10+33) | 23.284 | 4,3 | İyi (Nil vadisi yoğunluğu mantıklı) |
| **Suriye / Irak** | **17 / 20** | 10.891 / 21.873 | — | Gayet iyi (Irak hafif artırılabilir: `24–28`) |

---

## 5. ÇOK AZ Eyaletli Kalan Büyük Ülkeler (Çoğaltma Önerisi)

Avrupa ve Balkanlar'dan boşalacak bütçenin bir kısmı (tamamını değil, mobil FPS'i korumak için sadece en stratejik olanları!) şu ülkelere aktarılabilir:

| Ülke | Şu An (`ana` + `dense`) | `km²/il` | `il/100k km²` | **Önerilen Hedef** | Fark |
|---|---|---|---|---|---|
| **Hindistan** | **101** (27+74) | 31.235 | 3,2 | **125 – 145** | **+25/+44** |
| **Rusya** | **194** (45+149) | 86.454 | 1,2 | **220 – 245** | **+26/+51** |
| **ABD** | **152** (36+116) | 62.461 | 1,6 | **175 – 200** | **+23/+48** |
| **Çin** | **144** (34+110) | 65.333 | 1,5 | **165 – 190** | **+21/+46** |
| **Brezilya** | **77** (17+60) | 110.919 | 0,9 | **95 – 110** | **+18/+33** |
| **Endonezya** | **38** (10+28) | 48.311 | 2,1 | **55 – 65** | **+17/+27** |
| **Kanada** | **55** (24+31) | 181.551 | 0,6 | **65 – 75** | **+10/+20** |
| **Avustralya** | **40** (14+26) | 192.559 | 0,5 | **50 – 60** | **+10/+20** |
| **Meksika** | **40** (13+27) | 49.349 | 2,0 | **50 – 58** | **+10/+18** |
| **Arjantin** | **32** (6+26) | 87.014 | 1,1 | **42 – 50** | **+10/+18** |
| **Pakistan** | **25** (7+18) | 35.009 | 2,9 | **35 – 42** | **+10/+17** |
| **Nijerya** | **30** (8+22) | 30.292 | 3,3 | **38 – 45** | **+8/+15** |
| **Cezayir / Libya / Suudi Arabistan** | **26 / 22 / 32** | 60k–89k | 1,1–1,7 | **+6 ila +10 her biri** | Çöl içi değil, kıyı/stratejik koridor |

---

## 6. Mobil & FPS Açısından Net Kazanım

- **Şu an:** `4.017` kara eyaleti (aşırı mikro Balkanlar & Avrupa).
- **Dengeleme sonrası hedef:** **`~3.350 – 3.500`** kara eyaleti (**net ~−550 ila −650 eyalet**, *hem* Avrupa/Balkanlar ferahlıyor *hem* Hindistan/ABD/Rusya/Çin/Brezilya/Endonezya güçleniyor!).
- **Üçlü Kazanç:**
  1. **Telefonda dokunma rahatlığı:** Karadağ, Kosova, Yunanistan, Hırvatistan, İtalya gibi yerlerde eyaletler parmakla kolayca seçilir.
  2. **Doğrudan FPS & Bellek artışı:** Tick döngüsü, AI taramaları ve worker delta sync **~%15 daha az eyaletle** çalışır.
  3. **Tarihsel & coğrafi adalet:** 11 Balkan ülkesi artık Türkiye'nin 5 katı değil, **~1,3–1,5 katı** eyalet sayısına sahip olur; Hindistan/ABD/Rusya/Çin gerçek ağırlığını haritada gösterir.
- **Kritik Dikkat Noktası:** Eyalet silmeden/birleştirmeden önce **eski senaryo kayıtları** (`1440/1512/1683/1876/1934`), **kurulabilir devlet** (`formableCivilizations.ts`) şart eyalet ID'leri ve **sınır/komşuluk (`neighbors`)** grafiği kontrol edilip migrate edilmelidir.
