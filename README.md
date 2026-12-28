# FLODA: Çağların Hükümdarı

**Yapımcı & Yönetici:** Kadir  
**Güncel Sürüm:** `v1.13.0`

**FLODA: Çağların Hükümdarı**, *Age of History 3* ve klasik büyük strateji (grand strategy) mekaniklerinden ilham alan, **1.341 eyaletlik** gerçek dünya haritası üzerinde hem mobil (dokunmatik) hem de masaüstü tarayıcılarda çevrimdışı (PWA) çalışabilen tarihsel ve modern strateji oyunudur.

---

## Senaryolar (6 Tarihsel & Modern Çağ)

- **1440: İmparatorluklar Çağı (`EMPIRES_1440`)** — Osmanlı, Bizans, Memlük, Timur, Ming ve Avrupa hanedanları; veraset sistemi, kuşatma/topçu mekanikleri ve 96 kademeli teknoloji ağacı.
- **1512: Cihan Hâkimiyeti (`OTTOMAN_1512`)** — Yavuz Sultan Selim dönemi, Safevî-Memlük-Habsburg dengesi, erken modern ateşli silahlar ve keşifler çağı.
- **1683: Büyük Kuşatma (`VIENNA_1683`)** — II. Viyana Kuşatması ve Kutsal İttifak mücadelesi, barut imparatorlukları ve sömürge rekabeti.
- **1876: Büyük Oyun (`VICTORIAN_1876`)** — Sanayi Devrimi, sömürge paylaşımı, Balkan bunalımı ve büyük güçler diplomasisi.
- **1934: Fırtına Öncesi (`WW2_1934`)** — II. Dünya Savaşı arifesinde 68 tarihsel devlet, yağlıboya devlet lideri portreleri, sanayi devleri kalibrasyonu ve ideolojik kutuplaşma.
- **2026: Modern Dünya (`WORLD_2026`)** — Günümüz jeopolitiği, modern zırhlı/SİHA doktrinleri, küresel ticaret koridorları ve stratejik caydırıcılık.

---

## Öne Çıkan Sistemler

- **Harita & Görsel Kalite (`v1.12.0`):** Çift konturlu antika altın + koyu vinyet dış ülke sınırları, 4 mevsimlik atmosferik kar/sıcaklık tonlaması, başkent taç işaretçisi, kıyı şeridi çift tonlu derinlik katmanı ve dönemine uygun 3 kademeli asker/zırhlı harita nişanları.
- **Hızlı Arama, İstatistik Grafikleri & Başarımlar (`v1.13.0`):** Türkçe karakter duyarsız ülke ve eyalet arama çubuğu (`Ctrl+F` / `F`), 6 metriklik canlı zaman serisi grafiği (`G`), tarayıcıda kalıcı 28 sefer başarımı, son ordu emrini kayıpsız geri alma (`Ctrl+Z`) ve sentezli red/sekme/başarım ses efektleri.
- **Gerçekçi Diplomasi & AoH3 Ülke Kartı:** Devlet gücüne göre dinamik ittifak/ticaret kontenjanları, coğrafi mesafe ve ideoloji uyumu hesabı, 5 yıllık süreli ittifaklar, bozulan paktlar sonrası zorunlu ateşkes ve herhangi bir ülke bayrağına dokunulduğunda açılan diplomasi ekranı.
- **Medeniyet Mirası & Kalkınma Yatırımları:** Ulusal Anıt, Milli Müze ve Hükümdarlık Sarayı ile aylık Miras (Legacy) üretimi, 4 dalda 8 Medeniyet Mirası, nüfus kapasitesine bağlı Eyalet Ekonomisi ve Akademi yatırımları.
- **Kademeli Barış Konferansı & Koalisyonlar:** 100 barış puanı tavanı, savunan devletin büyüklüğüne ve güç dengesine göre ölçeklenen eyalet savaş skoru maliyeti ve 100 Agresiflik (AE) eşiğinde Dünya Koalisyon Savaşı.
- **Stratejik Harita Görünümü & Tek Tıkla Ordu Toplama:** Uzaktan ülke görünümünde (`Zoom LOD`) ve Savaş Sisinde (`Fog of War`) orduların gizlenmesi; tüm imparatorluk ordularını tek tıkla hedef vilayette toplama ve birleştirme.

---

## Mimari Yapı

- `src/engine/` — Saf (pure) TypeScript simülasyon çekirdeği (`0` döngüsel bağımlılık, `0` UI katman ihlali):
  - `tick/` — Saatlik/günlük ordu yürüyüşü, gerçek zamanlı meydan/deniz muharebeleri, kuşatma, ekonomi ve diplomasi fazları.
  - `actions/` — Diplomasi, barış konferansı, ordu hareketi, emir geri alma (`undoArmyMove`), inşaat, miras ve yatırım domain aksiyonları.
  - `ai/` — Kişilik profilli (`CONQUEROR`, `MERCHANT`, `DIPLOMAT`, `REVANCHIST` vd.) paralel inşaat, yatırım, cephe ve diplomasi yapay zekâsı.
  - `campaignHistoryTracker.ts` & `campaignAchievements.ts` — Zaman serisi kayıt motoru ve 28 başarım değerlendiricisi.
- `src/map/` — `d3-geo` tabanlı çok katmanlı HTML5 Canvas harita motoru, mekansal indeks (`spatialIndex`) ve bayrak önbelleği.
- `src/store/` — Dilimlenmiş (`slices`) Zustand durum yönetimi ve otomatik şema doğrulamalı `saveManager` (`IndexedDB` + `localStorage` geri dönüşü).
- `src/components/` — Obsidian & Antik Altın temalı AoH3 HUD, çekmeceler (`drawers`) ve erişilebilir diyalog pencereleri (`modals`).

---

## Geliştirme & Doğrulama Komutları

```bash
# Bağımlılıkları yükle
npm ci

# Geliştirme sunucusunu başlat (http://localhost:3000)
npm run dev

# Tip kontrolü (tsc --noEmit) + Mimari döngüsel bağımlılık denetimi
npm run lint

# Tüm birim, stres simülasyonu ve React 19 E2E UI testlerini çalıştır
npm test

# Üretim (Vite + PWA Service Worker) derlemesi
npm run build
```
