# FLODA: Çağların Hükümdarı — Gerçekçi Değerlendirme, Dosya Puanları ve 100 Geliştirme Önerisi

> Hazırlanma Tarihi: Aralık 2026 · Referans Sürüm: `v1.7.3`  
> Kapsam: 375+ kaynak dosya, ~200.000 satır TypeScript/React kodu, 0 döngüsel bağımlılık, 68 adet 650+ satırlık büyük dosya.

---

## 1. Fikir ve Dosya Puanları (10 Üzerinden)

### Genel Fikir Puanı: **8.0 / 10**
Tarayıcıdan kurulumsuz açılan, çevrimdışı PWA destekli, gerçek zamanlı duraklatılabilir (RTS / Grand Strategy), 6 tarihsel çağlı (`1440`, `1512`, `1683`, `1876`, `1934`, `2026`) ve Türkçe merkezli bir strateji oyunu fikri özellikle Türkiye, Türk dünyası ve tarih/harita stratejisi kitlesinde güçlü bir boşluğu dolduruyor. Başarısı doğrudan oynanış hissi, mobil akıcılık, öğretici akış ve içerik derinliğine bağlıdır.

### Modül ve Dosya Grupları Puanlaması

| Modül / Dosya Grubu | Kapsam | Puan | Değerlendirme |
|---|---|---:|---|
| **`src/engine/` (Simülasyon Çekirdeği)** | 220 dosya, ~99.2K satır | **8.2 / 10** | İkmal, miras, din/kültür, donanma, koalisyon, taktik savaş ve test kapsamı çok güçlü. Eksiği: `polygonSubdivider.ts` (1667L), `aiWartimeOperations.ts` (1543L), `playerAiCommander.ts` (1533L) fazla büyümüş. |
| **`src/map/` (Harita & Çizim Motoru)** | 43 dosya, ~16.1K satır | **7.0 / 10** | Kartografik görünüm, dağ/kar örtüsü, bayrak çizimi (`nationFlagRenderer.ts` 2820L) ve ülke renginde iç sınır parlaması görsel olarak çok iyi. Ancak saf Canvas 2D kullanımı mobil Safari GPU/CPU sınırını zorluyor. |
| **`src/components/` (Arayüz & Modallar)** | 119 dosya, ~54.3K satır | **6.8 / 10** | Görsel kalite ve yatay telefon uyumu emek verilmiş; ancak `AoH3CouncilModal.tsx` (1983L), `UnifiedWarAndPeaceModal.tsx` (1703L), `SelectedProvinceBar.tsx` (1526L), `FullScreenTechTreeModal.tsx` (1426L) ve `TitleMenuModal.tsx` (1343L) aşırı büyük. |
| **`src/data/` (Tarihsel Veri & Teknoloji)** | 20 dosya, ~12.2K satır | **8.3 / 10** | 6 dönem, 96 teknoloji, tarihsel hükümdarlar ve 3.153+ eyalet verisi doyurucu. `world2026Data.ts` (1817L) ve teknoloji verilerinin parçalara/JSON’a ayrılması bakımı kolaylaştırır. |
| **`src/store/` (Durum Yönetimi - Zustand)** | 8 dosya, ~4.0K satır | **7.4 / 10** | Dilimlere ayrılmış olması temiz; yine de `campaignAndTickSlice.ts` (1140L) ve `militaryAndMovementSlice.ts` (931L) büyük. Seçici (selector) disiplini sıkılaştırılmalı. |
| **`src/server/` & `src/multiplayer/`** | 14 dosya, ~6.1K satır | **7.5 / 10** | 1v1 oda sistemi, sunucu doğrulamalı rota ve kayıt aktarımı iyi tasarlanmış (`roomActionDispatcher.ts` 1085L, `multiplayerRoomManager.ts` 1076L). 2+ oyuncu, matchmaking ve reconnect eksik. |
| **`src/workers/` (Web Worker Altyapısı)** | 6 dosya, ~1.2K satır | **8.0 / 10** | Dünya kurulumu ve simülasyon tick’ini Worker’a taşımak tarayıcı tabanlı strateji için büyük avantaj. |
| **`src/services/` & `src/utils/`** | 12 dosya, ~3.2K satır | **7.7 / 10** | Müzik, ses, kayıt yöneticisi, timelapse arşivi ve PWA güncelleme koruması sağlam. |
| **`src/hooks/`** | 16 dosya, ~2.5K satır | **7.6 / 10** | Klavye kısayolları, navigasyon ve kampanya döngüleri modüler. |
| **`src/i18n/` (Çoklu Dil Desteği)** | 2 dosya, 606 satır | **4.5 / 10** | En zayıf halka. UI metinlerinin, olayların ve açıklamaların önemli bölümü hâlâ sabit Türkçe yazılmış durumda; küresel açılım için tam i18n şart. |
| **`src/types/game.ts`** | 1 dosya, 1413 satır | **7.2 / 10** | Sıfır döngüsel bağımlılık ve katı tip kontrolü harika; ancak domain tiplerinin alt dosyalara bölünmesi gerekiyor. |
| **`server.ts` & `vite.config.ts`** | 2 dosya, 600 satır | **7.8 / 10** | Tek süreçte Vite/Express/WS ve PWA önbellek yönetimi düzenli; kalıcı üretim ölçeklemesi yok. |
| **Test & Mimari Denetim (`*.test.*`, `scripts/`)** | 40+ test dosyası | **8.8 / 10** | Bağımsız bir proje için test disiplini ve mimari denetim (`check-circular-deps.mjs`) profesyonel seviyede. |

**Genel Ortalama:** **7.4 / 10**

---

## 2. Bu Oyun Tutar mı? — Artılar & Eksiler

### Piyasa Gerçeği
* **Niş kitlede (Türkiye, Türk dünyası, tarih/harita stratejisi toplulukları):** **Evet, tutar.** YouTube, TikTok ve Discord’da kısa senaryo hikâyeleri ve zaman atlamalı (timelapse) harita videolarıyla organik yayılma potansiyeli yüksektir.
* **Küresel pazarda (Global Mobil / Steam):** Mevcut haliyle zorlanır; çünkü İngilizce tam çeviri, etkileşimli öğretici (onboarding), mobil WebGL/atlas performansı ve mağaza paketlemesi (App Store / Google Play / Steam) henüz tamamlanmamıştır.

### Artılar
1. **Gerçek Mekanik Derinliği:** Ulusal ikmal, tedarik hattı kesilmesi, donanma/abluka, 96 teknoloji, 16 medeniyet mirası, din/kültür, hanedan, koalisyon ve hibrit barış masası.
2. **Kurulumsuz & Çevrimdışı PWA + Timelapse:** İnternet yokken bile sefer açıp kaydedebilme ve sonradan harita geçmişini izleme.
3. **Tarihsel Dönem Zenginliği:** 1440, 1512, 1683, 1876, 1934 ve 2026 dönemleri.
4. **Görsel Kalite:** Yağlıboya portreler, kalkan bayraklar, dağ kar dokuları ve ülke renginde iç sınır parlaması.
5. **1v1 Çok Oyunculu Altyapısı:** Tarayıcı tabanlı grand strategy için güçlü ayrıştırıcı.

### Eksiler
1. **Onboarding / Öğretici Eksikliği:** İlk 2 dakikada yeni oyuncu ne yapacağını anlayamayabilir.
2. **Aşırı Şişmiş Dosyalar ve Yoğun UI:** 68 büyük dosya ve kalabalık paneller geliştirme hızını ve mobil okunabilirliği düşürüyor.
3. **Canvas 2D Mobil Performans Sınırı:** WebGL/sprite atlasına kıyasla yüksek hızlarda mobil GPU/CPU baskısı yüksek.
4. **Tam İngilizce/Çoklu Dil Eksikliği:** Global kitleyi doğrudan dışarıda bırakıyor.
5. **Geç Oyun Monotonluğu:** Kartopu etkisi başlayınca otomasyon (cephe/isyan) ve ülkeye özel tarihsel görev ağacı eksikliği hissediliyor.

---

## 3. Şu An Yapılması Gereken En Önemli 10 Şey

1. **3 Dakikalık Etkileşimli İlk Sefer Rehberi (Onboarding)** ekle.
2. **İngilizce Dil Desteğini (%100 Kapsamlı)** tamamla.
3. **Fiziksel iPhone / Android cihazlarda `5x` hız ve savaş FPS profili** doğrula.
4. **Haritayı kademeli WebGL / Offscreen bayrak sprite atlasına** taşıma planını uygula.
5. **En büyük 5–6 dev dosyayı** (`AoH3CouncilModal`, `UnifiedWarAndPeaceModal`, `SelectedProvinceBar`, `TitleMenuModal`, `nationFlagRenderer`, `world2026Data`) böl.
6. **Ana menüye "Yeni Başlayanlar İçin Önerilen 3 Ülke"** kartları ve kısa stratejik özet koy.
7. **Başlıca büyük ülkelere 6–8 adımlı Tarihsel Görev Ağacı ve Olaylar** ekle.
8. **Geç oyun otomasyonu** ("Otomatik isyan bastırma" ve "Otomatik cephe hattı atama") ekle.
9. **Error Boundary (çökme anında otomatik kayıt kurtarma) + 50 yıllık AI-vs-AI bot denge testi** kur.
10. **Tek tıkla Timelapse paylaşımı** ekleyip tarih/strateji topluluklarında açık beta başlat.

---

## 4. Oyun İçin 100 Somut Geliştirme Önerisi

### A. İlk İzlenim, Öğretici ve Arayüz (1–15)
- [ ] **1.** İlk açılışta "ekonomi yatırımı → asker al → savaş aç → barış imzala" akışını oklarla öğreten 3 dakikalık etkileşimli rehber ekle.
- [ ] **2.** İkmal aşımı, agresif genişleme, miras puanı gibi terimlerin üstüne basınca tek cümlelik net açıklama kutusu çıkar.
- [ ] **3.** Ana menüde Kolay/Orta/Zor etiketli "Yeni Başlayanlar İçin Önerilen 3 Ülke" kartları sun.
- [ ] **4.** Yatay telefonda hız kontrolü, ordu toplama ve harita modu butonlarını başparmağın doğal erişim alanına sabitle.
- [ ] **5.** Harita modu çubuğunda Siyasi, İkmal, Diplomasi ve Savaş modlarını önde tut; diğerlerini ikincil çekmeceye al.
- [ ] **6.** Aynı anda gelen küçük diplomasi bildirimlerini tek özet karta grupla ve "Tümünü Okundu İşaretle" butonu koy.
- [ ] **7.** Savaş ilanı öncesi kendi ittifakın vs düşman ittifakının toplam asker, donanma ve teknoloji farkını net çubukla göster.
- [ ] **8.** Oyuncu altın biriktirip unuttuğunda "En verimli 3 şehirde bina öner" asistanı sun.
- [ ] **9.** Kayıt yükleme ekranında tarih yanında küçük bayrak, eyalet sayısı ve hazine bilgisini önizle.
- [ ] **10.** Barış masasında alınan eyaletlerin agresif genişlemeyi koalisyon eşiği 100’ün üstüne çıkarıp çıkarmayacağını kırmızı uyarıyla göster.
- [ ] **11.** Gündüz dışarıda telefon ekranında haritanın parlamaması için yüksek kontrast harita profili ekle.
- [ ] **12.** "Savaş açılınca duraklat", "Başkent kuşatılınca duraklat", "İttifak bozulunca duraklat" gibi seçmeli otomatik duraklatma ayarları ekle.
- [ ] **13.** `AoH3CouncilModal.tsx` sekmelerini daha az kaydırmalı, görsel kart tabanlı yapıya böl.
- [ ] **14.** Bina kurarken "Şu an +12 → Sonra +18 Altın/gün" net farkını yeşil renkle vurgula.
- [ ] **15.** Küçük telefon ekranları için arayüz yazı boyutunu (%90 / %100 / %115) seçilebilir yap.

### B. Harita, Görsellik ve Atmosfer (16–30)
- [ ] **16.** Büyük taarruzlarda haritada kesikli oklarla saldırı yönünü ve tahmini varış gününü göster.
- [ ] **17.** Kuşatılan şehirlerin üstünde haritadan okunabilen dairesel kuşatma ilerleme halkası çiz.
- [ ] **18.** Başkentlere uzaktan bile seçilebilen taç veya yıldız ikonu ekle.
- [ ] **19.** İlkbahar, yaz, sonbahar ve kış mevsimlerinin renk sıcaklığını harita topografyasına hafifçe yansıt.
- [ ] **20.** Deniz muharebelerinde ve çıkarmalarda performans dostu duman/top parlaması efekti ekle.
- [ ] **21.** Tuna, Nil, Fırat, Ren gibi büyük nehirleri haritada göster ve nehir geçişine savaş cezası tanımla.
- [ ] **22.** Ayasofya/Topkapı, Piramitler, Kolezyum gibi tarihsel yapıları yakınlaştırmada şehir ikonu olarak göster.
- [ ] **23.** Oyuncunun başkentini taşıyabilmesine ve isterse devlet adını düzenleyebilmesine izin ver.
- [ ] **24.** İdeoloji değiştiğinde (Monarşi → Cumhuriyet → Askerî Cunta) ülke bayrağını dinamik olarak güncelle.
- [ ] **25.** Barış imzalandığında toplam kayıp, batırılan gemi ve alınan eyaleti gösteren tek ekranlık "Savaş Sonu Gazetesi" çıkar.
- [ ] **26.** Yıllık dünya gazetesinin manşet olayına döneme uygun gravür veya hükümdar portresi iliştir.
- [ ] **27.** Ticaret anlaşması olan limanlar arasında kapatılabilir ince hareketli deniz ticaret hatları çiz.
- [ ] **28.** Yüksek agresif genişlemede sana karşı koalisyon kurabilecek ülkeleri haritada kırmızı uyarı çerçevesiyle göster.
- [ ] **29.** İki ordu birleştiğinde kısa bir ses + sayı büyüme geri bildirimi ver.
- [ ] **30.** Tüm parlamaları, kar efektini ve su dokusunu tek tuşla kapatan "Ultra Pil Tasarrufu Modu" ekle.

### C. Oynanış, Strateji ve Savaş Derinliği (31–55)
- [ ] **31.** Osmanlı, Avusturya, Fransa, Rusya, İran, Lehistan ve Türkiye için her senaryoya özel 8–12 adımlı ödüllü tarihsel görev ağacı ekle.
- [ ] **32.** Savaşlardan tecrübe kazanan ve özellik açan Komutan / General sistemi ekle.
- [ ] **33.** Kış aylarında soğuk bölgelerde (Rusya, Anadolu, Alpler) ikmal tüketimini ve yıpranmayı artır.
- [ ] **34.** Tamamen kuşatılmış ve ikmali kesilmiş kalelerin açlıktan daha hızlı düşmesini sağla.
- [ ] **35.** Casusluk sistemine Teknoloji Çalma, Hazine Sabotajı, Ordu Görünürlüğü ve İttifak Bozma eylemleri ekle.
- [ ] **36.** Barış masasında altın dışında düşmanın stratejik kaynak gelirinin bir kısmını talep etme seçeneği sun.
- [ ] **37.** Dost ülkelerle barışçıl sınır düzeltmesi için eyalet satın alma veya toprak takası ekle.
- [ ] **38.** Vasallara "Uç Beyi / Marş (asker)", "Haraçgüzar (altın)" ve "İlhak Sürecinde" otonomi türleri ekle.
- [ ] **39.** Düşman deniz ticaret gelirini baltalayan "Akıncı / Korsan Filo" görevi ekle.
- [ ] **40.** Denizaşırı sömürge eyaletleri için yüksek yönetim maliyetine karşı "Ticaret Kumpanyası" seçeneği sun.
- [ ] **41.** Zorla asimilasyon dışında "İstimalet / Hoşgörü" politikasıyla düşük huzursuzluk ve dengeli vergi seçeneği koy.
- [ ] **42.** Barut, Çelik ve Petrol kıtlığında elit birliklerin (topçu, tank, modern gemi) savaş gücünü düşürerek kaynağı kritik hale getir.
- [ ] **43.** Düşman başkenti ele geçince "Yağmala (altın + yüksek AE)" veya "Düzeni Koru (düşük huzursuzluk)" seçimi sun.
- [ ] **44.** Kutsal İttifak, Mihver, Müttefikler gibi senaryo blokları için tarih tetiklemeli olay zincirleri ekle.
- [ ] **45.** Küçük komşulara savaş öncesi "Toprak Ver / Vasalım Ol" ültimatomu gönderme mekaniği ekle.
- [ ] **46.** Savaş bitiminde esir değişimi ile insan gücü geri kazanımı veya barış puanı takası ekle.
- [ ] **47.** Seçili orduya "Ülke içi isyanları otomatik bastır" devriye modu ver.
- [ ] **48.** Savaşta seçili orduları sınıra otomatik yerleştiren "Cephe Hattı Ata" komutu ekle.
- [ ] **49.** Hazinenin bitmesi halinde kısa vadeli yüksek faizli kredi ve ödenmezse iflas mekaniği ekle.
- [ ] **50.** 1683 Kırım/Erdel desteği, 1876 Kanun-i Esasi, 1934 Montrö gibi dönemsel tarihsel karar pencereleri ekle.
- [ ] **51.** 2026 ve geç 1934 çağlarında yüksek maliyetli stratejik caydırıcılık silahları ile geç oyunu canlı tut.
- [ ] **52.** İstanbul/Çanakkale, Cebelitarık, Süveyş ve Malakka boğaz geçiş ücretlerini ve kapatma kontrolünü daha belirginleştir.
- [ ] **53.** Yüksek savaş yorgunluğunu altın veya miras puanıyla düşüren propaganda / şenlik kararı ekle.
- [ ] **54.** Bizans, Roma, Büyük Selçuklu, Altın Orda, İber Birliği, Büyük Britanya, İskandinavya ve Pan-Arap Birliği gibi şekillendirilebilir devletler ekle.
- [ ] **55.** Sadece dünya fethi değil; Hegemonya (%35 güç), Ekonomik Zafer, Diplomatik Zafer ve Tarihsel Hedef Zaferi ekle.

### D. Yapay Zekâ ve Oyun Dengesi (56–70)
- [ ] **56.** Zorluk yükseldikçe YZ’ye sadece hile vermek yerine daha iyi ittifak kurma, kuşatma kurtarma ve cephe kaydırma davranışı ekle.
- [ ] **57.** Çok büyüyen YZ imparatorluklarında iç huzursuzluk ve çevre koalisyonlarıyla doğal kartopu freni uygula.
- [ ] **58.** Ada devletlerinin (İngiltere, Japonya, Venedik) önce deniz üstünlüğü kurup sonra toplu çıkarma yapmasını güçlendir.
- [ ] **59.** Efendi ülke zayıfladığında vasalların bağımsızlık savaşı açma ihtimalini aktif hale getir.
- [ ] **60.** Yenilen YZ’nin oyuncunun gerçek savaş hedefine yakın, mantıklı barış teklifleri göndermesini sağla.
- [ ] **61.** Tüm senaryolarda ilk 10 yılda büyük devletlerin ekonomisinin çökmediğini veya sınırsız şişmediğini otomatik testlerle doğrula.
- [ ] **62.** 1–3 eyaletlik küçük devletlerin güçlü komşuya karşı daha sık savunma paktı kurup kale yükseltmesini sağla.
- [ ] **63.** Toprağının %60’ından fazlasını kaybeden küçük müttefikin liderden ayrı barış yapmaya yatkın olmasını sağla.
- [ ] **64.** Piyade, süvari, topçu, zırhlı ve hava birimleri arasındaki karşı-birim avantajını belirginleştir.
- [ ] **65.** Geç oyunda biriken altını eritecek Süveyş/Panama tipi büyük kanallar ve dünya fuarları ekle.
- [ ] **66.** Bakım yükünden kurtulmak için mevcut binaları yıkma / geri dönüştürme seçeneği ekle.
- [ ] **67.** Teknoloji yarışında çok geri kalan komşu devletlere hafif "Teknoloji Yayılım İndirimi" uygula.
- [ ] **68.** Topçu ve ağır silah oranının kuşatma gününü nasıl kısalttığını kuşatma panelinde net göster.
- [ ] **69.** Kanlı savaşlar sonrası insan gücü toparlanmasının barışı stratejik bir nefes alma sürecine çevirmesini sağla.
- [ ] **70.** Her senaryoyu 50 yıl AI-vs-AI koşturup çöken/donan/bozulan ekonomileri yakalayan otomatik bot denge testi ekle.

### E. Performans, Teknik Mimari ve Kod Sağlığı (71–85)
- [ ] **71.** Orta vadede 3.153+ poligon ve sınır parlaması çizimini Canvas 2D’den WebGL (PixiJS veya özel shader) altyapısına taşı.
- [ ] **72.** `AoH3CouncilModal.tsx`, `UnifiedWarAndPeaceModal.tsx`, `SelectedProvinceBar.tsx`, `nationFlagRenderer.ts` ve `world2026Data.ts` başta olmak üzere 68 büyük dosyayı böl.
- [ ] **73.** React bileşenlerinin Zustand store’dan yalnızca ihtiyaç duyduğu atomik alanları seçmesini sıkılaştır.
- [ ] **74.** `world2026Data.ts` içindeki dev poligon koordinatlarını sıkıştırılmış TopoJSON / TypedArray formatına geçir.
- [ ] **75.** Günlük tick hesaplamalarının UI thread’ini bloklamaması için Worker’dan yalnızca değişen delta yamalarını gönder.
- [ ] **76.** iOS Safari bellek limitine takılmamak için önbellek tuval boyutlarını cihaz RAM profiline göre sınırla.
- [ ] **77.** `5x` hızda 30 günlük simülasyon + harita çizim süresini ölçen otomatik performans benchmark testi ekle.
- [ ] **78.** Büyük sefer kayıtlarını IndexedDB içinde sıkıştırılmış formatta sakla.
- [ ] **79.** Her yeni sürümde eski kayıtların hatasız açıldığını doğrulayan otomatik kayıt göç (migration) testleri yaz.
- [ ] **80.** Kod tabanında kalan eski `AoH3*` dosya ve sembol adlarını tamamen `Floda*` olarak standartlaştır.
- [ ] **81.** Beklenmedik JS hatasında beyaz ekran yerine "Güvenli Kurtarma & Son Otomatik Kaydı Yükle" Error Boundary ekranı koy.
- [ ] **82.** Yalnızca aktif senaryonun portre ve dönem görsellerini belleğe yükleyen lazy-loading sistemi kur.
- [ ] **83.** Mobilde haritayı kaydırırken yanlışlıkla eyalete tıklamayı önleyen 8–10px dokunma eşiği uygula.
- [ ] **84.** `nationFlagRenderer.ts` bayrak çizimlerini başlangıçta bir kez sprite atlasına basıp haritada tek `drawImage` ile çiz.
- [ ] **85.** 1413 satırlık `src/types/game.ts` dosyasını `nation.ts`, `military.ts`, `diplomacy.ts` ve `map.ts` olarak böl.

### F. Çok Oyunculu, Yayınlama ve Büyüme (86–100)
- [ ] **86.** Önce İngilizce, ardından İspanyolca, Rusça, Almanca, Arapça ve Lehçe ile tam çoklu dil (`i18n`) çevirisini tamamla.
- [ ] **87.** Seçim, top ateşi, deniz zaferi, barış mührü, isyan çanı ve döneme özgü fon müzikleriyle ses tasarımını derinleştir.
- [ ] **88.** 1v1’in yanına arkadaş grupları için 4–8 oyunculu çok oyunculu lobiler ve AI doldurma seçeneği ekle.
- [ ] **89.** Telefonda ekran kapanınca oturum düşmemesi için sunucu tarafında kalıcı oda ve 10 saniyede otomatik yeniden bağlanma kur.
- [ ] **90.** Aynı anda çevrim içi olamayan arkadaşlar için asenkron / sıra beklemeli çok oyunculu mod seçeneği ekle.
- [ ] **91.** Oyuncuların kendi başlangıç sınırlarını, ülkelerini ve hükümdarlarını oluşturup paylaşabileceği Senaryo Editörü ekle.
- [ ] **92.** Oyun sonu harita geçmişini doğrudan MP4/GIF olarak indirip TikTok ve YouTube Shorts’ta paylaşma butonu ekle.
- [ ] **93.** "Viyana Kapıları (1683)", "Kızıl Elma", "Denizlerin Hâkimi" gibi oyun içi Başarım (Achievement) rozetleri ekle.
- [ ] **94.** Bilgisayarda başlanan sefere telefondan devam edebilmek için hesap tabanlı bulut kayıt senkronizasyonu kur.
- [ ] **95.** PWA’nın yanında Capacitor ile Google Play (Android) ve App Store (iOS) paketlemesi yap.
- [ ] **96.** Masaüstü oyuncuları için Steam / Electron sürümü, klavye kısayolları ve Steam Workshop entegrasyonu planla.
- [ ] **97.** Haritada yalnızca AI ülkelerin kapışmasını izleyip video çekilebilen Gözlemci (Observer) modu ekle.
- [ ] **98.** Ana menüden tek tıkla ulaşılabilen Discord topluluk bağlantısı ve oyun içi hata/öneri formu ekle.
- [ ] **99.** Gelir modeli kuracaksan kesinlikle P2W olmadan kozmetik harita temaları, portre paketleri, müzik paketleri veya tek seferlik Destekçi sürümü kullan.
- [ ] **100.** Kusursuz olmasını beklemeden 60 saniyelik oynanış videosu ve canlı web bağlantısıyla tarih/strateji topluluklarında açık beta başlatıp gerçek oyuncu verisine göre güncelle.
