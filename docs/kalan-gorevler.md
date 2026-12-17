# Kalan Görevler (Backlog)

> Kaynak: `docs/denetim-raporu-2026-12-17.md` (BÖLÜM 8 eylem planı) +17 Aralık 2026 oturumu.
> Son güncelleme: **17 Aralık 2026** — main `5110d6c` (PR #62) itibarıyla.

## Kapatılanlar (17 Aralık 2026)

| Görev | Kanıt |
|---|---|
| P0-1 Casusluk istihbarat dosyası çökmesi (argüman sırası + `attackers?./defenders?` savunması + dolu filo fikstürü) | PR #60 |
| P0-2 `tsc --noEmit` kırmızısı (8 hata → **0 hata**) | PR #60 |
| P0-3 `nationalFocus` → `activeNationalFocus` (ölü istihbarat canlandı) | PR #60 |
| Araştırma tavanından yatırım (Bilim Akademisi +6, Başkent +5) ve bina (`advancedScienceBuildings×6.5`) payı kaldırıldı — hız/çıktı korundu; İ paneli metinleri senkron | PR #60 |
| Yapısal ekonomi1: sömürge imparatorluk suç sarmalı kırıldı (haftalık huzursuzluk4.2→3.0 + doyum sınırı, suç0.28→0.24 /6.5→5.5, aşırı il1.8→1.5) — Fransa Y1 NET3.810→6.240, Britanya1.380→4.140, Portekiz Y0 −300→−120 | PR #61 |
| Sürüm **1.11.7** bump + changelog (tüm değişiklikler) | PR #62 |
| Müttefik orduları savaşta cephede kalıyor (tahliye istisnası) | PR #62 |
| Barış dock'ında "Bizim Müttefikler" bölümü | PR #62 |
| YZ Komutanı0–4 askerlik mini artıkları da birleştiriyor | PR #62 |
|6 yıllık baz ölçüm (PR #59 sonrası ekonomi) | `docs/balance-1934-6yil-postnerf.json` |
| P1-1 Yapısal düzeltme sonrası 6 yıllık koşu + §4.6 hedef bandı revizyonu (A yolu: medyan Y0 1.500–2.500 / Y6 2.500–4.000, 400+ il mega-imparatorluk il başına gelir bandı, aktif oyuncu notu) — ölçüm: Y0 medyan **2.160**, Y6 medyan **3.060**, Fransa/Britanya 6 yıl pozitif, pasif Türkiye 80 ille sağ kaldı | `docs/balance-1934-6yil-structural.json`, `docs/ekonomi-ve-odak-plani.md` (§1.10, §4.6) |
| P1-2 Erken oyun negatif bütçeleri & denge kalanları: (1) Portekiz 1934 hedefli kalibrasyonu (`targetGdp` 460→780 + tarihsel sömürge eskort filosu `{0,1,2}`): canlı Y0 bütçesi **+120/ay** ve başlangıç filoları dâhil 76/76 devlet pozitif; (2) `WW2_1934` barış skoru maliyet ve eşik çarpanı **×1.25** + tam ilhak güvenlik kilidi (`galip il >= 2 × hedef il`, 1 illi mikro devlet hariç); (3) 4 kademeli zafer puanı (`0–100`, kıta/GSYİH/dünya payı — Bölgesel → Kıtasal → Küresel Süper Güç 75p / Büyük Cihan %45) motoru + `WorldRankingsModal` & `CampaignOutcomeModal` paneli | `src/data/json/scenario1934.json`, `src/engine/navalFleetEngine.ts`, `src/engine/actions/provincePeaceScoreCost.ts`, `src/engine/ai/aiPeaceSettlements.ts`, `src/engine/core/victoryProgress.ts`, `src/components/modals/CampaignVictoryProgressPanel.tsx`, `src/engine/p1BalanceAndPeaceGuardrails.test.ts` |
| P1-3 "Kendi Ülkeni Kur" P2 paketi (P2-6…P2-12): (1) `extraTechCount` gerçek değere bağlandı (+1 vs +2); (2) ordu önizlemesi tüm illerin gerçek toplam garnizonunu gösteriyor; (3) 0 ilde alt bar "Oyna" kilitlendi (`disabled`, sessiz fallback yok); (4) 0 ilde etiket tutarlılığı (`Haritadan eyalet seçin`); (5) kopuk toprak uyarısı + opsiyonel `Sadece Komşu İl Seç` modu; (6) ilhak edilen devletlere −40 başlangıç ilişkisi (çoklu il/başkentte ek ceza); (7) `customNationDraft` `localStorage` kalıcılığı | `src/engine/world/customNationBuilder.ts`, `src/store/slices/customNationSlice.ts`, `src/components/modals/CustomNationCreatorPanel.tsx`, `src/components/modals/NewGameMapSetupOverlay.tsx`, `src/engine/world/customNationBuilder.test.ts` |
| P1-4 `economySourcesSummary` katsayı senkronizasyonu: `economyBalanceConstants` tek doğruluk kaynağına bağlandı (`0.51` yatırım GSYİH üssü `0.78`, `0.08` iç ticaret, `0.9` bina gelir nerfi, darphane/saray/ticaret ağırlıkları ve yumuşatılmış miras çarpanı); eyalet ekonomi yatırımı kendi satırına ayrıldı, ileri binalar ve asimilasyon/huzursuzluk ölçeği eklendi, `EconomySourcesPopover` güncel özet metinlerini gösteriyor, `computeNationTotalEconomyFast` bit-düzeyinde eşleşiyor | `src/engine/core/economyBalanceConstants.ts`, `src/engine/core/economySourcesSummary.ts`, `src/engine/core/provinceDevelopmentCalc.ts`, `src/engine/simulationEngine.ts`, `src/components/common/EconomySourcesPopover.tsx`, `src/engine/core/economySourcesSummary.test.ts` |

---

## P1 — Bu ay (sıralı)

### 5. "Savaş ortasında ordular eriyor" şikâyeti (beklemede)
- Mini artık temizliği düzeldi (PR #62); büyük ordu erimesi için **kullanıcıdan ekran görüntüsü** bekleniyor (YZ Komutanı açıkken eyalet/ordu sayıları).

---

## P2 —1–2 ay

6. **i18n taraması:** en çok açılan20 bileşen (drawer + modal) İngilizceye; sonra kalan (35/204).
7. **Ses:** deny/hata SFX (en kritik eksik), farklı tıklama/sekmе sesleri, müzik kütüphanesi genişletme, konumsal savaş sesi.
8. **Başarımlar + istatistik paneli** (gelir/ülke zaman serisi grafiği) — AoH3'e karşı en görünür eksik.
9. Son emir için geri alma (undo); bildirim/filtre ayarları.
10. FPS probe'u CI'a bağla (`artifacts/shots/fps-report.json`);117MB `public` için görsel sıkıştırma/parçalama.
11. Boş `catch`'leri sınıflandır (en az log); README sürümünü güncelle.

### Test borcu (önceden mevcut — baseline `cd2efbc`, düzeltilmedikçe sayılır)
- constructionBatchAndZoom footer `/Altın/`
- Tüm20 Miras5-kademe fiyat eğrisi (150-200/450-600/1200-1500/2000/2500) —24≠20
- Ulusal odak×2 (savaşta bloklama + AI kesintisiz odak)
- Land army base upkeep %15
- Research multiplier labels `sci_2b`
- v1.6.4 Peacetime AI (Danışman/Yatırım)
- Alliance capacity; authoritative server
- uiE2E Flow6/9/13/15 — **Flow9 hızlı kazanç:** `assert.equal(APP_VERSION, '1.11.0')` stale çapayı format kontrolüne çevir (sürüm bump'ında kırılıyor).

---

## P3 —2.0 roadmap ile birlikte

12. Hotseat multiplayer.
13. Ülkelere özel görev/hedef zinciri (kampanya hissi).
14. Casusluk "isyan kışkırtma" dengeleyip açma.
15. UI modlarını ya bitir ya kaldır ("geçici devre dışı" tutarsızlığı).
16. Git geçmişini anlamlı commit'lere böl (ilerisi için).

---

*Bu dosya yaşayan bir backlog'dur: her tamamlanan madde "Kapatılanlar" tablosuna taşınır.*
