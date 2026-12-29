# FLODA: Çağların Hükümdarı (v1.11.9) vs Kerem Yılmaz — Conquerors v3.1

**Tarih:** 28 Aralık 2026  
**İncelenen Kaynaklar:**
- Kerem Yılmaz YouTube Kanalı (`@keremyilmazyt`) son 30 video + Conquerors v3.1 "Fix" serisi
- Conquerors resmî sitesi (`conquerorsmod.com`) özellik listesi & galeri ekran görüntüleri
- FLODA canlı uygulama incelemesi (`http://localhost:3000`, `v1.11.9`) + proje denetim ve ekonomi belgeleri (`docs/denetim-raporu-2026-12-17.md`, `docs/kalan-gorevler.md`, `docs/ekonomi-ve-odak-plani.md`)
- **Ekran Görüntüsü Arşivi (15 adet):** `.aistudio/artifacts/computer_use/`

---

# BÖLÜM 1 — 1. ARAŞTIRMA: FLODA vs CONQUERORS v3.1 KIYASLAMA, SORUNLAR VE PUANLAMA

## 1.1 Adil Bağlam
- **Conquerors v3.1**, hazır **Age of History 3** (Java + LibGDX masaüstü motoru, ~1,5 GB) üzerine geliştirilmiş bir moddur. Orijinal oyunun olgun harita geometrisi, OpenGL çizim hattı ve geniş veri tabanı üzerine sonradan yeni sistemler eklenmiştir.
- **FLODA: Çağların Hükümdarı (`v1.11.9`)**, sıfırdan tarayıcı ve çevrimdışı mobil (**PWA**) için yazılmış, kendi harita motoruna (`d3-geo` + HTML5 Canvas), kendi simülasyon worker'ına ve kendi **2 kişilik online çok oyunculu** altyapısına sahip özgün bir grand-strategy oyunudur.
- **Stratejik Mülkiyet Farkı:** Kerem Yılmaz başkasının kapalı motorunu modladığı için geliştirici Łukasz Jakowski ile ciddi bir telif/sahiplik krizi yaşamış ve *"Mod Yapmayı Bırakıyorum"* videosunu çekmek zorunda kalmıştır. FLODA'ya eklenen her özellik ise **%100 kalıcı olarak bizim kendi oyunumuzun ve markamızın değeri** olarak kalır.

## 1.2 FLODA'nın Güçlü Olduğu Alanlar (Bizim Artılarımız)
1. **Kurulumsuz, Çevrimdışı Mobil + Masaüstü PWA:** Java/JDK kurulumu veya 1,5 GB indirme gerektirmeden tarayıcıdan ve telefondan oynanabilir.
2. **Yerleşik Online Çok Oyunculu:** 2 kişilik özel oda / çevrim içi lobi mevcuttur.
3. **Çekirdek Sistem Derinliği Zaten Kurulu:** Donanma & abluka, boğaz politikaları/geçiş ücretleri, ikmal hattı motoru, yıllık gazete, koalisyon/AE, barış konferansı, ulusal odak ağaçları, 96 kademeli yatay teknoloji ağacı, Medeniyet Mirası, casusluk, nükleer, salgınlar ve **Kendi Ülkeni Kur** (bayrak tasarımı + sınıf + harita boyama) altyapısı halihazırda çalışıyor.
4. **Sanat & Tema Kimliği:** Obsidian & antik altın ana menü (`07-floda-ana-menu.png`), yağlıboya dönem lider portreleri ve bütünlüklü parşömen arayüz dili çok şık ve kendine özgü.
5. **Temiz Mühendislik Mimarisi:** UI'dan tamamen ayrık saf TypeScript simülasyon çekirdeği, 0 döngüsel bağımlılık, worker delta-sync ve kapsamlı otomatik test altyapısı.

## 1.3 Conquerors v3.1'in Bizi Net Şekilde Geçtiği Alanlar
1. **Harita Görselliği & Atmosfer (`03`, `11`, `12`, `14`, `15`):**
   - Sığ/derin kıyı suyu geçişi, ince dalga dokusu ve denizde güneş parlaması (*sun glint*).
   - Net siyah kıyı/ülke sınırları + keskin eyalet iç sınırları + belirgin topografik dağ/rölyef gölgelendirmesi.
   - **3D Şehirler**, **3D Gemiler**, **3D Askerler**, **3D Kanallar (Süveyş/Panama/Kiel)** ve **3D Küre Dünya (Globe View)**.
2. **Savaş & Cephe Hissiyatı (`05`, `06`):**
   - HOI4 benzeri **Cephe Savaşları (Frontline Logic)**, haritada kesikli kırmızı ikmal kopma hatları ve ordu kartında gözden kaçmayan kırmızı **"Ordu ikmal alamıyor."** uyarısı.
   - EU4 tarzı **Sur Savaşları** ve donanma için ayrı **Amiral işe alma/atama** ekranı (portreli, saldırı/savunma istatistikli).
3. **Ekonomi, Ticaret & Mikro-Diplomasi (`04`, `13`):**
   - Pasta grafikli ürün bazlı **Ticaret Sistemi** + **10 yıllık İmtiyaz Teklifi** (peşin nakit karşılığı ürün gelirini devretme/satın alma).
   - **Para Birimi (Currency)**, **Kültür Aileleri** ekranı, **Mülteci Sistemi**, **Askerî Üsler**, **Ülke Arama (Country Search)**.
   - Diplomasi/barış ince hamleleri: **Asker sınırlaması getirme**, **müttefiklik bozma**, **ittifaktan kovma**, **askerî destek**.
4. **İçerik Hacmi:** MÖ 264 – 2026 arası **63 senaryo** ve **14.000 yeni lider** (FLODA'da şu an **6 senaryo**: 1440, 1512, 1683, 1876, 1934, 2026).

## 1.4 FLODA'daki Somut Sorunlar (Canlı İnceleme + Proje Denetimi)

### A) Harita & Görsel Sorunlar (En Yüksek Öncelik — Canlı Ekran Kanıtlı)
1. **Yakınlaşınca Eyalet Sınırları Kayboluyor & Zemin Bulanıklaşıyor (`10-floda-1934-yakin-harita-sinir-etiket.png`):**
   - 1934 Türkiye'sine yakınlaşıldığında Anadolu'nun içi düz somon renginde kalıyor, eyaletler arası iç sınır çizgileri neredeyse görünmüyor ve arazi rölyefi bulanık leke gibi duruyor. Conquerors'un Ege/Anadolu görüntüsüyle (`11-conquerors-ege-harita-detay.png`) kıyaslandığında okunabilirlik farkı çok büyük.
2. **Kış Karı Efekti Haritayı Çamurlaştırıyor (`09-floda-1512-kis-kari-sorunu.png`):**
   - 2 Ocak 1512 görünümünde kar dokusu araziyle zarifçe bütünleşmek yerine beyaz, bloklu/pikselli bulut yamaları gibi duruyor; İspanya, Balkanlar, Anadolu ve Rusya'da ülke sınırlarını ve yazılarını boğuyor.
3. **Deniz Etiketleri Kıyıya Taşıyor (`10-floda-1934-yakin-harita-sinir-etiket.png`):**
   - `"MARMARA DENİZİ"` etiketi dar su alanına sığmayıp İstanbul/Yalova kıyılarına taşıyor ve harfler üst üste biniyor.
4. **Ülke Seçim Kamerası Yanlış Yerde Açılıyor (`08-floda-ulke-secim-kamera-hatasi.png`):**
   - Yeni Oyun → senaryo seçildiğinde sağ kartta Osmanlı İmparatorluğu seçili olmasına rağmen harita kamerası Kuzey Atlas Okyanusu'na / Amerika kıyılarına bakıyor; seçili devlete otomatik odaklanmıyor.

### B) Oynanış, UX & Geri Bildirim Eksikleri
5. **Görünür Geri Bildirim & Yaşam Kalitesi Eksikleri:**
   - **Ülke Arama (Country Search)** yok (haritada küçük devlet aramak zor).
   - **Zaman serisi istatistik grafikleri** (gelir/nüfus/ordu eğrileri) ve **Başarımlar (Achievements)** yok.
   - **Son emri geri alma (Undo)** yok (yanlış barış talebi veya il hamlesi geri alınamıyor).
   - **Hata/Red (Deny) sesi yok** (yetersiz altın veya kilitli düğmeye basınca işitsel geri bildirim sessiz).
6. **Arayüz Yoğunluğu:** 60+ modal ve 20+ drawer ile bilgi mimarisi yeni oyuncu için yorucu; harita üzerinde doğrudan okunan görsel sinyaller (ikmal kopması, abluka, cephe hattı, kuşatma) yeterince dramatik değil.
7. **Denge & Açık Kullanıcı Şikâyeti:**
   - Beklemede olan *"savaş ortasında ordular eriyor"* şikâyeti ve aktif oyuncu 6. yıl ekonomi/snowball eğrisi henüz canlı oyun/bot testiyle tamamen kapanmamış.

### C) Yarım Kalan İşler & Teknik Hijyen
8. **Yarım İngilizce Çeviri (i18n):** ~204 bileşenden yalnızca ~35'i çevrili; İngilizce seçildiğinde çekmece ve modalların çoğu Türkçe kalıyor.
9. **Askıda Kalan Özellikler:** Alternatif UI modları (`UI_MODS_ENABLED = false`) kodda duruyor ama kilitli; casuslukta isyan kışkırtma (`INCITE_REBELLION_ENABLED = false`) kapalı; `README.md` hâlâ eski sürümü (`v1.9.0`) ve eski senaryo sayısını (3) gösteriyor.
10. **Ağır Asset Boyutu & Test Borcu:** `public/` klasörü ~117 MB (mobil PWA ilk yükleme için ağır); geçmişten kalan birkaç kırık baseline test ve boş `catch {}` blokları temizlenmeyi bekliyor.

## 1.5 Genel Puanlama Tablosu (10 Üzerinden)

| Kategori | FLODA (`v1.11.9`) | Conquerors `v3.1` | Kısa Gerekçe |
|---|---:|---:|---|
| **Harita Görselliği & Atmosfer** | **6.8** | **9.0** | Conquerors'ta keskin eyalet sınırları, deniz shader'ı, güneş parlaması, 3D modeller ve küre var; FLODA'da yakın sınırlar silik ve kış karı bloklu. |
| **Savaş, Cephe & Donanma** | **7.5** | **8.8** | FLODA'da donanma, boğaz ve ikmal motoru var ama Conquerors'ta cephe hattı mantığı, sur savaşları, amiraller ve çarpıcı ikmal uyarıları önde. |
| **Diplomasi, Ekonomi & Ticaret** | **7.8** | **8.7** | FLODA diplomasisi çok derin; Conquerors ürün bazlı ticaret, 10 yıllık imtiyaz, para birimi, mülteci, askerî üs ve mikro-diplomasi hamleleriyle öne geçiyor. |
| **İçerik Hacmi (Senaryo & Lider)** | **6.5** | **9.2** | 6 senaryoya karşılık 63 senaryo ve 14.000 lider. |
| **Arayüz Akıcılığı, Ses & Cila** | **7.0** | **8.3** | FLODA'nın ana menüsü ve portreleri çok şık ama ülke arama, grafikler, başarımlar, undo ve deny SFX eksik; i18n yarım. |
| **Platform, Erişilebilirlik & Özgünlük** | **8.8** | **7.5** | Çevrimdışı mobil/web PWA + online multiplayer + %100 özgün motor + Ulusal Odak & Miras sistemi FLODA'yı benzersiz kılıyor. |
| **GENEL PUAN** | **7.4 / 10** | **8.6 / 10** | FLODA sıfırdan motor için çok güçlü bir temel; görsel cila + vitrin mekaniklerle **8.5+** potansiyeli yüksek. |

---

# BÖLÜM 2 — 2. ARAŞTIRMA: KEREM YILMAZ YAPAY ZEKÂYA TAM OLARAK NE YAPTIRMIŞ?

## 2.1 İş Akışı: Neden 1–2 Günde Bir "Dev Özellik" Çıkarabiliyor?
Kerem Yılmaz'ın kanalındaki yükleme takvimine bakıldığında son 4 haftada neredeyse **her 1–2 günde bir** büyük bir Conquerors v3.1 "Fix" özellik videosu yayınlandığı görülüyor (`01` ve `02` ekran görüntüleri):
- **4 hafta önce:** Cephe Savaşları (*Frontline Logic*) + Yeni Odak Ağaçları
- **3 hafta önce:** Küre Dünya (*Globe*) + Kendi Ülkeni Kur + Özelleştirilebilir Medeniyetler → 7 Yeni Diplomasi Özelliği → EU4 Tarzı Sur Savaşları
- **2 hafta önce:** Mülteci Sistemi + Askerî Üsler
- **12–10 gün önce:** 3D Askerler + Yeni Arayüz + Yeni Grafik Paketi → 3D Gemiler + 14.000 Yeni Lider → 3D Şehirler + Amiraller + Kanallar
- **9 gün önce:** *"YAKIŞMADI LUKASZ.. - Mod Yapmayı Bırakıyorum"* (Łukasz Jakowski'nin bu videonun altına yazdığı doğrudan yorum: *"There is one thing that connects all of these mods, and I think you should know what it is: **the tool**."* — yani yapay zekâ kodlama aracı!)
- **8–7 gün önce:** Kültürler + Para Birimi + İkmal Hattı → Yeni Ticaret Sistemi (İmtiyaz Teklifi) + Ülke Arama + 3D Şehir Ayarları

**Temel Teknik Yöntem:**
1. AoH3, **Java + LibGDX (OpenGL)** ile yazılmış `.jar` tabanlı bir oyundur.
2. Mevcut `.jar` kaynak kodu **decompile** edilip doğrudan bir **AI kodlama ajanına** (Claude Code / Cursor / Codex sınıfı) verilmiştir.
3. Sıfırdan oyun motoru yazmak yerine, **hazır çalışan harita + eyalet grafiği + OpenGL çizim hattı + mevcut AoH3 UI pencere şablonları** üzerine her gün 1–2 izole, vitrin değeri yüksek modül yazdırılmıştır.

## 2.2 Ekran Görüntülerinden Tespit Edilen 7 Yapay Zekâ Çıktı Katmanı

### 1) GLSL Grafik Shader Paketi (`11-conquerors-ege-harita-detay.png`, `12-conquerors-grafik-ayarlari.png`)
- Ayarlar ekranı (`12`) AI'ya tam olarak hangi 4 bağımsız shader katmanının yazdırıldığını birebir ele veriyor:
  1. **Deniz Shader'ı:** Kıyı mesafesine göre sığ (açık mavi-turkuaz) → derin (koyu lacivert) geçişi + ince dalga dokusu.
  2. **Güneş Yansıması (Sun Glint):** Deniz üzerinde kamera konumuna bağlı parlak specular ışıltı noktası (`11` Ege ortası).
  3. **Sınır Yansıması:** Ülke renginin sınır çizgisine yakın bölgelerde yumuşak parlama/vinyet vermesi + 1–2 px keskin koyu ülke/kıyı konturu + net ince eyalet içi sınır çizgileri.
  4. **Kar Yağma Efektleri:** Arazi dokusuyla harmanlanan mevsimsel kar maskesi + düşen kar partikülleri.
- **Önemli Teknik İpucu (`12` sağdaki profiler):** Ayarlar ekranındaki performans tablosunda `Armies: %90 (2.698.200 ns)` görünüyor. Yani AI'ın eklediği yeni ordu/3D çizim geçişleri optimizasyon yapılmazsa FPS'i yiyebiliyor — bu yüzden her efekti **aç/kapa anahtarına** bağlamış ve tek çizim hatasında çökmemesi için **Crash Guard** ekletmiş!

### 2) Prosedürel 3D Modeller & Küre Dünya (`05`, `14`, `15`)
Ekran görüntülerine yakından bakıldığında bunların Blender'da haftalarca elde modellenmiş AAA varlıklar değil, **AI'ın doğrudan kodla (prosedürel mesh) ürettiği akıllı low-poly modeller** olduğu netçe görülüyor:
- **3D Şehirler (`05` orta panel):** Eyalet merkezine yerleştirilen basit küp/dikdörtgen binalar + ortada altın kubbe + uzun direkte dalgalanan ülke bayrağı + küçük liman/duman detayı.
- **3D Kanallar (`05` sol panel):** Süveyş/Panama/Kiel güzergâhına çizilmiş basit 3D duvar + ortadan akan mavi su şeridi.
- **3D Gemiler (`14` orta panel):** Prosedürel düşük poligonlu savaş gemisi (gövde + taret + baca + direk + iki bayrak + su izi).
- **3D Küre Dünya (`14` sağ panel, `15`):** Mevcut 2D dünya haritası texture'ının OpenGL'de bir **UV küresine (Sphere Mesh)** sarılıp etrafına mavi atmosfer halo shader'ı + yıldızlı uzay arka planı eklenmesi.

### 3) Otomatik Veri Kazıma & Dönüştürme Scriptleri (`14`)
- **14.000 Yeni Lider:** Hiçbir ekip 14.000 lideri elle girmez. AI'ya yazdırılan **Python/Node veri boru hattı (pipeline)** ile **Wikidata / Wikipedia API** ve **Wikimedia Commons** üzerinden tarihsel lider isimleri, görev tarihleri ve kamusal alan portre fotoğrafları (ör. siyah-beyaz Atatürk portresi) toplu çekilip oyun formatına derlenmiş.

### 4) AI Görsel & İkon Üretimi (`05` sağ panel, `13`)
- **Amiral Portreleri (`05`):** Yağlıboya üniformalı komutan/amiral portreleri (`Cagdas Aygun`, Saldırı: 6, Savunma: 4) AI görsel üreticiyle seri üretilmiş.
- **Kültür Aileleri İkonları (`13`):** Afrika kalkanı, Latin Amerika gitarı, Arap palmiyesi, Latin kemeri, Slav motifi, Okyanusya kaplumbağası gibi tematik ikon setleri AI ile üretilmiş.

### 5) Mevcut UI Temasını Taklit Eden Yeni Veri Ekranları (`04`, `13`)
- **Ticaret & İmtiyaz Sistemi (`04`):** Oyunun mevcut koyu lacivert + altın çerçeveli pencere stilinden türetilmiş 4 sekmeli ekran (`Ürünler | Ülkeler | Teklifler | İmtiyazlar`). Sol panelde kodla çizilmiş **pasta grafiği** (*Balık üreticileri: Kanada %13, Yeni Zelanda %8...*), sağ panelde ise çok sade ama heyecan verici bir matematiksel karar kartı var:
  - *"İspanya, 10 yıllığına Zeytin üretimimizin imtiyazını istiyor. Peşin alacağımız para: +2.140 | Aylık kaybımız: -23.4 | Süre: 10 yıl | Toplam kayıp: -2.812 | Teklifin değeri: Cömert."*
- **Kültür Aileleri Ekranı (`13`):** 2 sekmeli (`Kültür Aileleri | Kültürler`), renkli ilerleme çubuklu ve ülke sayılı temiz liste.

### 6) Mevcut Eyalet Grafiği Üzerinden Cephe, İkmal, Mülteci & Sur Sistemleri (`06`)
- **Cephe & İkmal Kopması (`06`):** Eyalet komşuluk grafiği (BFS/Dijkstra) üzerinden ordu başkent/ikmal merkezine bağlı mı kontrolü yapılır. Bağlantı kopunca haritada **kırmızı kesikli ikmal hattı okları**, ordu rozetinde **kırmızı aşağı ok** ve ordu penceresinde kocaman kırmızı çerçeveli **"Ordu ikmal alamıyor."** uyarısı çıkar.
- **Not:** Bu motorun matematiği (`supplyLineEngine.ts`) **bizde zaten var!** Kerem'in fark yarattığı şey **görsel dramatizasyon** (kırmızı kesikli oklar + kırmızı uyarı şeridi) ve **cephe hattı / kuşatma** sunumu.

### 7) Yüksek Görünürlüklü Mikro-Özellik Paketleri (Video Başlığı Odaklı Tasarım)
- Her güncellemeyi oyuncunun hemen fark edeceği, somut 3–7 maddelik paketlere bölmüş:
  - **Ülke Arama**, **Asker Sınırlama**, **Müttefiklik Bozma**, **İttifaktan Kovma**, **Askerî Destek**, **Mülteci Sistemi**, **Askerî Üsler**, **Para Birimi**.
- Bu yaklaşım hem geliştirme hızını (küçük, izole modüller) hem de oyuncu heyecanını ("her hafta yeni dev mekanik!") maksimuma çıkarıyor.

## 2.3 Kadir İçin Altın Değerinde 3 Stratejik Ders
1. **"Büyük görünen" özelliklerin %80'i ağır sanat işi değil, akıllı prosedürel kod:** Net eyalet sınırları, deniz parlaması, kırmızı ikmal kopma okları, pasta grafikli ticaret/imtiyaz ekranı, ülke arama ve hatta 2.5D/3D şehir/küre görünümü tamamen kodla yapılabilir.
2. **Mevcut motorun zaten güçlü; eksiğin "vitrin ve görünürlük":** FLODA'da ikmal hattı, boğazlar, donanma, odak ağacı ve ekonomi motoru arka planda çok gelişmiş; fakat oyuncu bunu haritada yeterince **net, keskin ve dramatik** görmüyor.
3. **Kendi motorumuzun sahibi biziz:** Conquerors'ın aksine FLODA bağımsız bir ürün. Görsel sıçrama + yüksek etkili mekaniklerle hem web/mobilde hem de Türk/global strateji topluluğunda kalıcı bir marka olma şansı çok daha sağlam.

---

# BÖLÜM 3 — EKRAN GÖRÜNTÜSÜ ENVANTERİ (`.aistudio/artifacts/computer_use/`)

| # | Dosya Adı | İçerik / Kanıt |
|---|---|---|
| 01 | `01-kerem-yt-mod-videolari-1.png` | Kerem Yılmaz YouTube kanalı — Ticaret, Kültürler, 3D Şehir/Amiral, 3D Gemi/14 bin Lider, Lukasz videosu |
| 02 | `02-kerem-yt-mod-videolari-2.png` | Kerem Yılmaz YouTube kanalı — Mülteci/Üs, Sur Savaşları, 7 Diplomasi Özelliği, Küre Dünya, Cephe Savaşları |
| 03 | `03-conquerors-galeri-grafikler.png` | Conquerors v3.1 galeri — WW2, Ege, 1440 ve 1836 harita grafikleri |
| 04 | `04-conquerors-ticaret-imtiyaz-ui.png` | Conquerors v3.1 — Pasta grafikli Ticaret paneli & 10 yıllık İmtiyaz Teklifi ekranı |
| 05 | `05-conquerors-3d-sehir-amiral-kanal.png` | Conquerors v3.1 — Prosedürel 3D Süveyş Kanalı, 3D İstanbul/şehir blokları ve Amiral işe alma kartı |
| 06 | `06-conquerors-cephe-ikmal-sistemi.png` | Conquerors v3.1 — Cephe savaşları, kırmızı kesikli ikmal hattı ve `"Ordu ikmal alamıyor."` uyarısı |
| 07 | `07-floda-ana-menu.png` | FLODA `v1.11.9` — Ana menü (güçlü sanat yönü referansı) |
| 08 | `08-floda-ulke-secim-kamera-hatasi.png` | FLODA `v1.11.9` — Ülke seçim ekranında kameranın Osmanlı yerine Atlas Okyanusu'na odaklanması sorunu |
| 09 | `09-floda-1512-kis-kari-sorunu.png` | FLODA `v1.11.9` — 1512 Ocak görünümünde kış karının bloklu/pikselli beyaz leke gibi haritayı örtmesi |
| 10 | `10-floda-1934-yakin-harita-sinir-etiket.png` | FLODA `v1.11.9` — 1934 Anadolu yakın zoom'da silik eyalet sınırları, bulanık zemin ve kıyıya taşan `"MARMARA DENİZİ"` yazısı |
| 11 | `11-conquerors-ege-harita-detay.png` | Conquerors v3.1 — Ege/Anadolu yakın zoom referansı (keskin sınırlar, rölyef, sığ kıyı, güneş parlaması) |
| 12 | `12-conquerors-grafik-ayarlari.png` | Conquerors v3.1 — 4 modüler grafik shader ayarı (Sınır Yansıması, Kar, Güneş Yansıması, Deniz Shader) + FPS profiler |
| 13 | `13-conquerors-kulturler-para-ikmal.png` | Conquerors v3.1 — Kültür Aileleri ekranı, AI ikonları ve kış harita dokusu |
| 14 | `14-conquerors-3d-gemiler-14bin-lider.png` | Conquerors v3.1 — Wikimedia lider portresi, prosedürel 3D savaş gemisi ve 3D Küre görünümü |
| 15 | `15-conquerors-kure-dunya-ozellestirme.png` | Conquerors v3.1 — 3D Küre Dünya (Globe View) tam ekran referansı |

---

# BÖLÜM 4 — FLODA İÇİN DÜZGÜN YOL ROTASI (`v1.12` → `v2.0`)

Hedef: FLODA'yı **7.4 / 10** seviyesinden, Conquerors v3.1'in görsel/mekanik çekiciliğini yakalayıp özgün web/mobil PWA + online avantajıyla geçen **8.7+ / 10** seviyesine taşımak.

---

## FAZ 1 — Harita & Görsel Sıçrama Paketi (`v1.12.0`)
> **Amaç:** Oyuncunun ilk 10 saniyede gördüğü "Conquerors daha keskin ve canlı duruyor" farkını kapatmak.  
> **Beklenen Puan Etkisi:** Harita Görselliği `6.8 → 8.3` | Genel Puan `7.4 → 7.9`

1. **Keskin Eyalet İç Sınırları & Kıyı Konturu (`mapClassifiedBordersPass` / `mapPolygonRenderer`):**
   - Yakın zoom seviyelerinde (LOD) eyalet içi sınır çizgilerini net koyu ince çizgi (0.7–1.1 px, ülke rengine göre kontrastlı) olarak belirginleştir.
   - Kıyı hatlarına ve uluslararası sınırlara keskin koyu kontur + içe doğru yumuşak ülke rengi parlaması (*inner border glow*) ekle.
2. **Arazi Rölyefi & Deniz Görseli İyileştirmesi (`terrainCartographyRenderer`, `oceanCartographyRenderer`):**
   - Yakın zoom'da düz pastel eyalet dolgusunun üstüne daha keskin (bulanık olmayan) topografik kabartma/dağ gölgelendirmesi (*multiply/overlay*) uygula.
   - Sığ kıyı parıltısı + opsiyonel **Güneş Yansıması (Sun Glint)** + tüm efektler için Ayarlar'da tek tek **Aç/Kapa anahtarları** (mobil FPS koruması için!).
3. **Kış Karı Yeniden Tasarımı (`snowEffectRenderer`, `snowReliefRaster`):**
   - Bloklu/pikselli beyaz yamaları kaldır; ince pürüzsüz arazi dokulu kar katmanı + yüksek enlem/rakım geçişi + hafif düşen kar partikülü ekle. Sınır çizgileri ve ülke isimleri her zaman karın **üstünde** çizilsin.
4. **Deniz Etiketi Sığdırma & Kamera Odaklama Düzeltmesi:**
   - Deniz etiketlerinde (`MARMARA DENİZİ` vb.) poligon genişliğine göre otomatik font küçültme veya çok darsa gizleme kuralı ekle.
   - Yeni Oyun → senaryo açılışında kamerayı seçili ülkenin başkentine (ör. Osmanlı → Kostantiniyye, 1934 Türkiye → Ankara) pürüzsüz odakla.
5. **Harita Üzerinde Dramatik İkmal & Savaş Görselleştirmesi (`warSupplyLineRenderer`):**
   - Zaten çalışan `supplyLineEngine.ts` verisini haritada Conquerors tarzı **kırmızı kesikli ikmal kopma hatları**, ordu rozetinde **kırmızı ikmal uyarı oku** ve seçili ordu kartında belirgin kırmızı **"Ordu ikmal alamıyor!"** şeridiyle görünür kıl.

---

## FAZ 2 — Yaşam Kalitesi (QoL), Geri Bildirim & Cilalama Paketi (`v1.13.0`)
> **Amaç:** Oyunun "olgun ticari strateji oyunu" hissini vermek ve bilinen UX/ses/denge açıklarını kapatmak.  
> **Beklenen Puan Etkisi:** Arayüz/Ses `7.0 → 8.3` | Genel Puan `7.9 → 8.3`

1. **Ülke & Eyalet Arama Çubuğu (Country/Province Search — `Ctrl+F` / HUD büyüteç):**
   - Herhangi bir ülkeyi veya eyaleti yazıp tek tıkla kamerayı oraya uçurma + ülke diplomasi kartını açma.
2. **İstatistik Grafikleri & Başarımlar Paneli:**
   - Her yıl/ay kaydedilen hafif zaman serisi verisiyle (GSYİH, aylık net gelir, ordu gücü, eyalet sayısı, nüfus) sade çizgi grafikleri + 25–30 hedefli **Kampanya Başarımı**.
3. **Ses Cilası & Geri Alma (Undo):**
   - Kritik eksik olan **Deny / Hata / Kilitli buton SFX** ekle; sekme/panel açılış seslerini ayrıştır; müzik kütüphanesini genişlet.
   - Son ordu yürüyüş emri veya barış seçimi için basit **Geri Al (Undo)** akışı ekle.
4. **Denge & Teknik Hijyen Kapanışı:**
   - "Savaş ortasında ordular eriyor" vakasını telemetri/tekrar koşusuyla doğrula ve kapat; aktif oyuncu 6. yıl ekonomi eğrisini doğrula.
   - `public/` içindeki 117 MB görsel varlıkları **WebP/AVIF + lazy-load** ile %60+ küçült (mobil PWA açılış hızı 2–3 kat artar).
   - Kırık kalan baseline test borcunu sıfırla, `README.md` sürüm/senaryo bilgilerini güncelle, kilitli UI modlarını ya temizle ya tamamla.

---

## FAZ 3 — Yüksek Etki Yaratan Mekanik Derinliği Paketi (`v1.14.0` – `v1.15.0`)
> **Amaç:** Conquerors v3.1'in en çok ses getiren mekaniklerini FLODA'nın temiz motoruna özgün ve dengeli biçimde kazandırmak.  
> **Beklenen Puan Etkisi:** Savaş `7.5 → 8.6` | Diplomasi/Ekonomi `7.8 → 8.8` | Genel Puan `8.3 → 8.6`

1. **Ürün Bazlı Ticaret & 10 Yıllık İmtiyaz Sistemi:**
   - Eyalet kaynakları (petrol, demir, tahıl, zeytin, ipek, balık vb.) üzerinden dünya üretici payı **pasta grafiği** (`Ürünler | Ülkeler | Teklifler | İmtiyazlar`).
   - **İmtiyaz Teklifi:** Bir devletten 5–10 yıllığına belirli bir ürünün üretim gelirini peşin altın karşılığında kiralama / satma (net peşin kazanç, aylık kayıp, toplam bakiye ve "Cömert / Adil / Düşük" değerleme göstergesiyle).
2. **Mikro-Diplomasi & Barış Hamleleri Paketi:**
   - Barış masasına ve diplomasiye **Asker Sınırlaması (Silahsızlandırma)**, **Müttefiklik Bozma Talebi**, **İttifaktan Kovma**, **Savaş Sübvansiyonu / Askerî Destek** ve **Askerî Üs Kurma Anlaşması** ekle.
   - Kapalı duran casusluk **"İsyan Kışkırtma"** özelliğini dengeleyip aç.
3. **Cephe Hattı (Frontline) & Kuşatma/Sur Derinliği:**
   - Düşman sınırına tek tıkla **Cephe Hattı Atama** (mevcut YZ Komutanı altyapısını cephe bazlı bölüştürmeye çevirme) + kale/sur seviyesi olan eyaletlerde aşamalı **Sur Gedik / Kuşatma Olayları**.
4. **Amiraller & Deniz/Kanal Zenginliği:**
   - Mevcut `navalFleetEngine.ts` filolarına portreli **Amiral işe alma/atama** (saldırı/savunma/hız statları) + Süveyş (1869), Kiel (1895), Panama (1914) kanallarının tarihsel açılış manşetleri + kıyı bataryası çatışma görseli.
5. **Mülteci & Kültür Aileleri Katmanı:**
   - Uzun/yıkıcı savaşlarda komşu barışçıl eyaletlere **mülteci/nüfus akışı** (ekonomik yük vs insan gücü tercihi) + haritada **Kültür Aileleri** görünümü ve paneli.

---

## FAZ 4 — İçerik Ölçekleme, 2.5D/3D Vitrin & Küresel Açılım (`v2.0`)
> **Amaç:** FLODA'yı hem Türkiye'de hem globalde uzun ömürlü, paylaşılabilir bir amiral gemisi strateji oyununa dönüştürmek.  
> **Beklenen Puan Etkisi:** İçerik `6.5 → 8.5` | Genel Puan `8.6 → 8.9+`

1. **Otomatik Tarihsel Lider & Senaryo Boru Hattı (AI + Wikidata):**
   - Elle tek tek veri girmek yerine Wikidata/Wikimedia tabanlı doğrulamalı bir JSON üretim script'i ile lider havuzunu yüzlerden **binlere** çıkar.
   - Topluluğun en çok sevdiği **4–6 yeni yüksek talep senaryo** ekle (ör. *1914 I. Dünya Savaşı*, *1836 Sanayi & Tanzimat*, *1939 II. Dünya Savaşı*, *1950 Soğuk Savaş*, *1991 SSCB Sonrası*, *MÖ 264 Antik Akdeniz*).
2. **Opsiyonel 2.5D/3D Harita Vitrini (Performans Güvenli):**
   - Başkent ve büyük metropollerde **izometrik / prosedürel 2.5D şehir siluetleri** + dalgalanan bayraklar + donanma için çağlara göre stilize gemi figürleri (Ayarlar'dan kapatılabilir).
   - İsteğe bağlı WebGL/Three.js **3D Küre (Globe) Harita Modu** (yüksek cihazlar için aç/kapa).
3. **Tam İngilizce Yerelleştirme (i18n %100) + Hotseat Multiplayer:**
   - Kalan ~170 bileşeni İngilizceye tamamla; tek cihazdan arkadaşla oynanabilen **Hotseat** modu ekle.
4. **Ülkelere Özel Kampanya Görev Zincirleri & Topluluk Senaryo Editörü:**
   - Oyuncuların kendi senaryolarını JSON olarak dışa/içe aktarıp paylaşabilmesi — böylece içerik havuzu toplulukla birlikte katlanarak büyür.

---

## Özet Öncelik Matrisi (Hemen Nereden Başlanmalı?)

| Sıra | İş Paketi | Efor | Oyuncu Etkisi | Puan Kazancı |
|---:|---|---:|---:|---:|
| **1** | **Faz 1:** Harita eyalet sınırları + kış karı + etiket/kamera + kırmızı ikmal hattı | Düşük–Orta | **Çok Yüksek** | `+0.5` |
| **2** | **Faz 2:** Ülke arama + istatistik grafikleri + deny SFX + asset WebP sıkıştırma | Orta | **Yüksek** | `+0.4` |
| **3** | **Faz 3A:** Ürün bazlı ticaret pasta grafiği + 10 yıllık İmtiyaz Teklifi + mikro-diplomasi | Orta | **Çok Yüksek** | `+0.3` |
| **4** | **Faz 3B:** Cephe hattı atama + Amiraller + Mülteci/Kültür Aileleri | Orta–Yüksek | **Yüksek** | `+0.2` |
| **5** | **Faz 4:** Yeni senaryolar (1914/1836/1950) + lider veri hattı + i18n %100 + 2.5D/3D vitrin | Yüksek | **Çok Yüksek** | `+0.3` |

*Bu yol haritası izlendiğinde FLODA, başkasının motoruna bağımlı olmadan hem görsel keskinlikte hem de mekanik zenginlikte Conquerors v3.1 seviyesini yakalayıp mobil/web + online avantajıyla önüne geçebilir.*

---

# BÖLÜM 5 — DERİN VİDEO İNCELEMESİ (12 Video · 48 Video İçi Kare)

**Ekran Görüntüsü Klasörü:** `.aistudio/artifacts/computer_use/videos/`  
**İncelenen 12 Conquerors v3.1 Videosu:** Ticaret/İmtiyaz (`aMXcQPjypaQ`), Kültürler/Para/İkmal (`NjgevO_yzo8`), Mülteci/Askerî Üs (`ryD3IER90ok`), Sur Savaşları (`dilDnw3t-Ag`), 7 Diplomasi Özelliği (`A25j8574XxQ`), Cephe Savaşları (`iiifFhF8Qmw`), 3D Askerler & Yeni Arayüz (`aSsLqcy8YYU`), 3D Şehir/Amiral/Kanal (`I_pXjaqd7Ks`), Odak Ağaçları (`CY4jc_WYzpc`), Küre & Ülke Kur (`eOco-z4tr0g`), Yeni Grafik Paketi (`Mu9QXV8EvqY`), 3D Gemi & 14 Bin Lider (`sQ58mmEUpjo`).

## 5.1 Gerçek Video İçi Karelerden Çıkan 6 Kritik Bulgu (İlk İncelemede Görünmeyenler)

1. **Sol Dikey Menüyü Tamamen Kaldırıp Tek Üst Yüzer Çubuğa Geçmiş (`16`, `17`, `26`):**
   - Eski videolarda (`19`, `20`, `21`, `24`) solda 11 ikonlu dikey sütun vardı. "Yeni Arayüz" videosundan sonra sol çubuğu tamamen silip tüm butonları **üst ortadaki tek yüzer çubukta** (ortada ülke bayrağı, altında küçük tarih kapsülü) toplamış. Ekranın %92'si saf harita kalıyor — **telefon yatay ekranı için en büyük UX dersi bu!**
2. **EU4 Tarzı Sur Savaşları Haritada Fiziksel Kale/Sur Zinciri Çiziyor (`19-sur-savaslari-hq2.jpg`):**
   - Sadece sayısal savunma bonusu değil; komşu kale/sur yapılan eyaletler harita üzerinde **yıldız-kale halkaları + aralarını birleştiren taş sur çizgisi** (Maginot Hattı / Çin Seddi gibi) oluşturuyor. Oyuncu savunma hattını haritada gözüyle görüyor.
3. **"3D Askerler" Aslında 2.5D Doku/Sprite + Gölge Hilesi (`22-3d-askerler-yeni-ui-hq2.jpg`):**
   - Yakın karede mızraklı askerin etrafındaki hafif doku çerçevesinden netçe görülüyor: ağır 3D iskelet modeli yerine **gölgeli 2.5D çizim/billboard sprite** + ayak ucunda minik asker sayısı rozeti (`41`, `24`). Bu sayede FLODA da **telefon bataryasını yormadan 60 FPS** ile dönemine özel 2.5D asker figürleri gösterebilir.
4. **Haritada Anlık Resimli Ordu Kartı (`21-cephe-savaslari-hq3.jpg`):**
   - Bir orduya tıklanınca büyük çekmece açılmadan hemen yanında **6 küçük resimli birlik kartı** yatay diziliyor (`3.000 | 2.000 | 3.000 | 1.000 | 10.000 | 1.000`). Oyuncu tek bakışta ordunun içinde kaç piyade, tank, topçu, hava savunma olduğunu anlıyor.
5. **Yeni Grafik Paketi = Temiz Mat Politik + Keskin Dağ Kabartması (`26` & `17`):**
   - Eski karanlık/çamurlu haritadan (`24`) çıkıp yüksek kontrastlı mat renkler, 1.5px net siyah ülke sınırları, ince eyalet çizgileri, canlı okyanus mavisi ve (rölyef modunda) çok keskin Alpler/Anadolu/Kafkasya dağ gölgelendirmesine geçmiş.
6. **Sağ Altta 3 Satırlık Canlı Olay Şeridi (`18`, `19`, `21`):**
   - Minimap'in hemen üstünde *"Savaş Kazanıldı: Al Hasakah | 6 Oca"*, *"Mülteciler: X kişi kaçtı | 30 May"*, *"İran: Savaşta | 6 Oca"* şeklinde 3 satırlık kompakt olay akışı duruyor; ekranı kapatmadan dünyada ne olduğunu bildiriyor.
7. **Senaryo Seçim Ekranında Mini Dünya Haritası + Arama Çubuğu (`27-3d-gemi-14bin-lider-hq2.jpg`):**
   - Her senaryo kartında o dönemin canlı mini dünya haritası önizlemesi, sol üstte senaryo `Ara` çubuğu ve tepede kısa tarihsel özet metni bulunuyor.
8. **Haritada Eyalet Kaynak Fotoğrafları & Seçili Ülke Altın Vurgusu (`18`, `23`):**
   - Yakın zoom'da eyaletlerin üstünde minik kaynak görselleri; ülke seçim ekranında seçilen devletin sınırında parlak altın vurgu çizgisi ve altta hızlı ülke bayrak şeridi var.

---

# BÖLÜM 6 — CANLI YAPILACAKLAR LİSTESİ (MASTER CHECKLIST · MOBİL ÖNCELİKLİ)

> **Temel İlke:** Oyun öncelikle **Android & iPhone yatay telefon ekranları** için tasarlanır; tüm yeni ekranlar dokunmatik dostu, 3 saniyede anlaşılır, bol görselli ve yüksek FPS odaklı geliştirilir.

## Tamamlananlar
- [x] **Faz 1 — Harita & Görsel Sıçrama (`v1.12.0`):** Keskin eyalet iç sınırları, kıyı konturu ve iç parlama, yumuşak/katmanlı kış karı, deniz etiketi otomatik sığdırma, ülke seçim kamerasının seçili başkente odaklanması, haritada kırmızı kesikli ikmal kopma hatları ve uyarıları.
- [x] **Faz 2 — Yaşam Kalitesi & Cila (`v1.13.0`):** Ülke & Eyalet Hızlı Arama, İstatistik Zaman Serisi Grafikleri, 28 Kampanya Başarımı, Son Ordu Emrini Geri Alma (Undo), Sentezli Red/Sekme/Başarım Sesleri, güncel README.
- [x] **Faz 3A + 1.5 — Mobil Rötuşlar & Teçhizat/Taktik Savaş Devrimi (`v1.14.0`):**
  - [x] Dikey telefon kilidindeki (`LandscapeGate`) 16 px alt HUD sızmasını tamamen kapatan tam ekran düzeltmesi.
  - [x] Yatay telefonlarda Hızlı Arama / İstatistik modalının üst boşluk ve yükseklik optimizasyonu.
  - [x] Sayı üstünlüğü yerine teçhizat + strateji odaklı savaş motoru (`0.48x–1.16x` teçhizat eğrisi, Zırh vs Delme, Hava/Topçu vs Hava Savunma, Karma Ordu Sinerjisi, Dar Cephe Yığılma Cezası).
  - [x] 5 Teçhizat & Savaş Doktrini + 5 özel yağlıboya görsel + 2 görsel depo kartı + düz Türkçe "Ne zaman seç?" rehberi + sadeleştirilmiş canlı savaş taktik raporu.

## Sıradaki Yapılacaklar (Öncelik Sırasıyla)
- [ ] **Adım 2 — Ürün Bazlı Ticaret, Deniz Ablukası & 10 Yıllık İmtiyazlar:**
  - [ ] Pasta grafikli 4 sekmeli Ticaret ekranı (`Ürünler | Ülkeler | Teklifler | İmtiyazlar`).
  - [ ] Peşin altın karşılığı 5–10 yıllık ürün geliri devretme / kiralama (**İmtiyaz Teklifi** — net kâr/zarar ve "Cömert / Adil / Düşük" etiketiyle).
  - [ ] Deniz ablukasının ticaret gelirini ve deniz aşırı ikmali fiilen kesmesi.
- [ ] **Adım 3 — Haritada Fiziksel Sur/Kale Hattı + Anlık Resimli Ordu Kartı *(Videolardan Yeni Eklendi)*:**
  - [ ] Komşu kaleli eyaletler arasında haritada fiziksel **yıldız-kale ve taş sur zinciri** (Maginot Hattı / Çin Seddi görünümü) + kuşatma sur gediği olayları.
  - [ ] Haritada bir orduya dokununca büyük çekmece açmadan hemen yanında çıkan **yatay 6'lı resimli mini birlik kartı** (piyade/tank/topçu/SİHA/hava savunma sayıları tek bakışta).
- [ ] **Adım 4 — Mikro-Diplomasi & Barış Hamleleri Paketi:**
  - [ ] Barış masası ve diplomasiye **Asker Sınırlaması (Silahsızlandırma)**, **Müttefiklik Bozma**, **İttifaktan Kovma**, **Askerî Destek / Savaş Sübvansiyonu** ve **Askerî Üs Kurma Anlaşması**.
  - [ ] Askıda bekleyen casusluk **"İsyan Kışkırtma"** özelliğini dengeleyip aktif etmek.
- [ ] **Adım 5 — Cephe Hattı, Amiraller, Mülteci & Kültür Aileleri + Canlı Olay Şeridi *(Videolardan Yeni Eklendi)*:**
  - [ ] Tek tıkla düşman sınırına **Cephe Hattı (Frontline)** atama.
  - [ ] Donanma filolarına özel portreli **Amiral işe alma/atama** + Süveyş/Kiel/Panama kanalı tarihsel açılış olayları.
  - [ ] Savaşlarda **Mülteci akışı**, **Kültür Aileleri** harita modu/paneli ve **Para Birimi** katmanı.
  - [ ] Minimap üstünde ekranı kapatmayan **3 satırlık kompakt Canlı Olay Şeridi** (*Savaş kazanıldı / Mülteci geldi / İttifak kuruldu*).
- [ ] **Adım 6 — Mobil Tek-Üst-Bar Sadeleştirmesi & 60 FPS Gölgeli 2.5D Asker Figürleri *(Videolardan Yeni Eklendi)*:**
  - [ ] Yatay telefonlarda haritayı %90+ açan sadeleştirilmiş **Kompakt Üst-Bar (Sol Kenar Çubuksuz)** yerleşim modu.
  - [ ] Telefon bataryasını yormadan çalışan, dönemine özel (1440 Yeniçeri, 1934 Piyade/Tank, 2026 Komando) **gölgeli 2.5D asker figürleri** + ayakta minik sayı rozeti + opsiyonel 2.5D başkent şehir siluetleri.
- [ ] **Adım 7 — Yeni Harita Stili, Senaryo Mini-Haritaları & İçerik Ölçekleme:**
  - [ ] Ayarlar'a **"Temiz Mat Politik + Keskin Dağ Kabartması"** harita grafik stili + performans için her görsel katmana aç/kapa anahtarı.
  - [ ] Yeni Oyun senaryo kartlarında **canlı mini dünya haritası önizlemesi**, senaryo arama çubuğu ve seçili ülkeye parlak altın sınır vurgusu.
  - [ ] Wikidata/Wikimedia boru hattıyla genişletilmiş tarihsel lider havuzu + 4–6 yeni yüksek talep senaryo (*1914, 1836, 1939, 1950 Soğuk Savaş, 1991*) + Topluluk Senaryo Editörü (JSON dışa/içe aktarım).
- [ ] **Adım 8 — Mobil Performans, Ses, i18n %100 & Teknik Hijyen (`v2.0`):**
  - [ ] `public/` klasöründeki ~117 MB görsel varlıkları **WebP/AVIF + lazy-load** ile küçültme (mobilde 2–3 kat hızlı açılış).
  - [ ] Kalan ~170 bileşeni İngilizceye tamamlayıp **i18n %100** yapmak.
  - [ ] Müzik kütüphanesini genişletme, konumsal savaş sesi, bildirim filtre ayarları.
  - [ ] **Hotseat (tek cihazda arkadaşla)** multiplayer + ülkelere özel kampanya görev zincirleri.
  - [ ] Kilitli/askıdaki eski UI modlarını temizlemek veya tamamlamak, boş `catch {}` bloklarını sınıflandırmak ve kalan eski baseline test borçlarını sıfırlamak.


