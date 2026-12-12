# FLODA oyuncu deneyimi ve FPS raporu

**Tarih:** 12 Aralık 2026  
**Sürüm:** 1.9.0  
**Kapsam:** Oyuncunun ilk yönlendirmesi, sistemler arası bağ, askerî/teçhizat menüsü, mobil okunabilirlik, FPS ve doğrulama komutları.

## Karar

FLODA'nın temel oyun döngüsü çalışıyor. Oyuncu oyuna girince başlangıç için bir rehber görüyor. Ekonomi, araştırma, askerî üretim, ikmal, diplomasi, savaş ve focus sistemleri engine/store seviyesinde birbirine bağlı.

Eksik olan bölüm çoğunlukla sistemlerin kendisi değil, bu bağın oyuncuya tek bakışta anlatılması. Oyuncu sonuçları farklı panellerde görüyor. Ancak “neden oldu?” ve “şimdi hangi düğmeye basmalıyım?” soruları her zaman aynı ekranda cevaplanmıyor.

## Oyuncunun ilk dakikaları

Onboarding güçlü bir temel sunuyor. Başkent, ekonomi/araştırma, ordu, hareket ve diplomasi adımları gerçek UI eylemlerine bağlanmış. Adımların kalıcı tutulması ve ödül verilmesi de olumlu.

Üç noktada yönlendirme zayıflıyor:

- İkinci adım üç farklı eylemi aynı hedef olarak kabul ediyor. Oyuncu yatırım mı, bina mı, devlet ekranı mı seçmesi gerektiğini öğrenmiyor.
- Ordu adımı asker sayısını doğruluyor. İkmal ve ekipman sonucunu gerçekten görmeyi doğrulamıyor.
- Diplomasi adımı sekmeyi veya ülke kartını açmakla tamamlanabiliyor. Oyuncu ilişki, kapasite ve savaş maliyeti arasındaki bağı uygulayarak öğrenmiyor.

### Önerilen ilk 10 dakika akışı

1. Net günlük gelir pozitif hâle getir.
2. Tek bir ekonomik yatırım veya bina yap.
3. Aktif araştırmanın etkisini göster.
4. Hafif teçhizat stokunu hedefe getir.
5. Birlik topla ve ikmal durumunu kontrol et.
6. Bir orduyu kısa mesafede hareket ettir.
7. Diplomasi ekranından bir komşuyla ilişki veya pakt kararı ver.
8. “Önce / şimdi” kartında hazine, hazırlık, araştırma ve ordu değerlerini göster.

Bu sıra bir rehber metni değil, oyuncuya sistemlerin nasıl birbirine bağlandığını gösteren tek bir küçük kampanya döngüsü olmalı.

## Sistem bağlantısı

Kod denetiminde aşağıdaki bağlar gerçek ve çalışır durumda görüldü:

- Ekonomi, bakım, ikmal aşımı, üretim ve yatırım sonuçlarını etkiliyor.
- Askerî üretim ekipman stoklarına, asker toplama ve savaş hazırlığına bağlanıyor.
- Hareket emirleri ikmal ve savaş durumuna bağlanıyor.
- Diplomasi savaş, ittifak kapasitesi, ticaret koridorları ve ülke gücüyle birlikte çalışıyor.
- Araştırma, focus, miras, ordu nesli ve teknoloji avantajları ayrı sistemler olarak bağlı.
- Worker ve senkron fallback akışları aynı oyun tick sonucunu üretmek üzere tasarlanmış.

Oyuncuya görünür kopma noktası panel sınırlarında oluşuyor. Örneğin üretim payı değiştirildiğinde, bunun ağır teçhizat hedefini kaç gün içinde karşılayacağı doğrudan aynı kartta yazmıyor. Modernizasyon kartı da ekipman ihtiyacını ve savaş gücü sonucunu yeterince birleştirmiyor.

## Askerî ve teçhizat menüsü

Mevcut menüde veri var, fakat veri hiyerarşisi zayıf. Oyuncu hafif/ağır stok, hedef, kapasite ve net üretimi görebiliyor; bunları anlamak için farklı bölümlere bakması gerekiyor.

Öncelikli sorunlar:

- Üst askerî şeritte hafif ve ağır stok ayrımı önce yalnızca `title` bilgisinde kalıyordu. Telefonda hover olmadığı için bu bilgi görünür değildi.
- Altı sekme dar ekranda tek satıra sıkışıyordu. İkonlar telefonda gizleniyor ve dokunma hedefi küçülüyordu.
- Yatay iPhone CSS kuralı askerî drawer'ı sol navigasyon rayının üzerine taşıyabiliyordu.
- Nesil ağacında geçmiş, aktif ve sonraki nesil aynı tip yeşil onay işaretiyle gösteriliyordu.
- Modernizasyon maliyeti veya eksik altın görünse de ekipman ve savaş gücü etkisi aynı blokta anlatılmıyordu.

Bu oturumda iki düşük riskli düzeltme yapıldı:

- Askerî sekmeler ikonlu, yatay kaydırılabilir ve en az 44px dokunma yüksekliğine sahip hâle getirildi.
- Üst askerî şeritte hafif ve ağır mevcut stokları görünür `H` ve `A` değerleriyle gösterildi.
- Yatay kısa ekranda askerî drawer sol navigasyon rayının sağına sabitlendi.
- Yatay askerî sekmelerin hedefi 40px'e çıkarıldı ve ikonlar korunarak metin taranabilirliği artırıldı.

Bir sonraki askerî UI adımı, Teçhizat sekmesini şu iki büyük kartla düzenlemektir:

- **Hafif teçhizat:** mevcut / hedef / kapasite, günlük üretim, günlük tüketim, net değişim, hedefe tahmini gün.
- **Ağır teçhizat:** aynı bilgiler ve ağır teçhizatın savaş etkisi.

Kartların altında yalnızca duruma göre bir CTA görünmeli. Örneğin `Ağır açık → askerî üretim payını %75'e çıkar` veya `Stok yeterli → Asker Al'a geç`.

## Diğer menüler için okunabilirlik standardı

Her ana panelde aynı bilgi sırası kullanılmalı:

1. Başlık ve durum rozeti.
2. Büyük ana gösterge.
3. Bu değerin neden böyle olduğu.
4. Bir sonraki önerilen eylem.
5. İsteğe bağlı ayrıntılar.

Telefon için sekmeler ikon + kısa etiket kullanmalı. Kritik düğmeler 44px altına düşmemeli. İkincil metinler 10px altına indirilmemeli. Tooltip'e bağlı bilgi doğrudan görünür bir satırla tekrarlanmalı.

## FPS ölçümü

Ölçüm, Puppeteer bağımlılığı eksik olduğu için mevcut probe dosyalarıyla alınamadı. Projede zaten bulunan Playwright ve sistem Chromium kullanılarak aynı akış yeniden çalıştırıldı. Ölçüm, `requestAnimationFrame` kare aralıklarından üretildi.

| Senaryo | Çözünürlük | Süre | Ortalama | p95 kare süresi | 100ms üzeri kare | En kötü kare |
|---|---:|---:|---:|---:|---:|---:|
| 1934 sakin harita | 1440×900 | 15 sn | **46.1 FPS** | 33.4 ms | %0.3 | 716.7 ms |
| 1934 sakin harita | 1440×900 | 8 sn | 44.1 FPS | 33.4 ms | %0.3 | 683.3 ms |
| 1934, 6 aktif muharebe | 1440×900 | 8 sn | **42.4 FPS** | 33.4 ms | %0.6 | 116.6 ms |
| 1934 sakin harita | 390×844 | 8 sn | **56.8 FPS** | 16.8 ms | %0.2 | 199.9 ms |

Savaş enjeksiyonu ortalama FPS'i 44.1'den 42.4'e düşürdü. Bu yaklaşık %3.9 kayıp demek. Bu testte savaş yükü tek başına büyük bir çöküş üretmedi.

Yine de 1440×900 ölçümündeki 42–46 FPS değeri ideal 60 FPS hedefinin altında. Test headless Chromium üzerinde yapıldığı için doğrudan gerçek iPhone FPS'i olarak yorumlanmamalı. 390×844 ölçümü mobil hedefe daha yakın bir yük verdi ve daha iyi sonuç aldı. Gerçek cihazlarda özellikle düşük/orta seviye Android modellerinde canvas DPR, kar, yürüyüş ve savaş efektleri birlikte daha pahalı olabilir.

### Performans öncelikleri

- Canvas DPR'ını düşük/orta cihazlarda daha agresif sınırlamak.
- Kar ve düşük öncelikli savaş efektlerini kalite ayarına bağlamak.
- Drawer açıkken aynı `territories` ve `nations` koleksiyonlarının tekrar tekrar taranmasını azaltmak.
- Tick başına büyük Zustand nesnelerinin yeniden yazılmasını dar seçicilerle sınırlandırmak.
- Worker full-sync ve GC sıçramalarını ölçmek.
- Toast interval'ini `document.hidden` durumunda durdurmak.

## Doğrulama durumu

- `npm run lint`: başarılı.
- `npm run build`: başarılı. PWA 237 dosyayı önbelleğe aldı. Büyük chunk uyarıları sürüyor.
- `npm test`: test süreci çalıştı, fakat mevcut çalışma ağacında başarısız testler var.

Başarısızlıklar tek bir yeni UI değişikliğine indirgenemiyor. Görülen başlıklar arasında eski sürüm beklentileri, senaryo bölge sayısı beklentileri, müzik katalog beklentileri, AI ekonomi/araştırma davranışı, savaş tick bütçesi, JPEG boyut sınırı ve bazı eski barış akışı beklentileri bulunuyor. Özellikle `version metadata ... 1.8.8` testi mevcut `1.9.0` sürümüyle doğrudan çelişiyor.

Bu nedenle test sonucu şu an “temiz” değil. Build ve TypeScript doğrulaması temiz, fakat test sözleşmeleri 1.9.0 çalışma ağacıyla eşitlenmemiş durumda.

## Öncelik sırası

### P0

- Askerî üst özetinde hafif/ağır mevcut-hedef-net değerlerini görünür tutmak.
- Mobil sekmeleri 44px dokunma hedefi ve yatay kaydırma ile kullanmak.
- Yatay drawer çakışmasını gerçek iPhone ve Android yatay cihazda doğrulamak.
- Testlerdeki 1.8.8 sürüm beklentisini 1.9.0 ile eşitlemek.

### P1

- Tek “Önerilen sonraki adım” CTA'sını askerî, ekonomi ve hükümet panellerine eklemek.
- Üretim değişikliğinde hedefe tahmini gün ve önce/sonra net üretimi göstermek.
- Tutorial'ın asker toplama kadar ekipman ve ikmal sonucunu da doğrulamasını sağlamak.
- Nesil kartlarını `ESKİ / AKTİF / SONRAKİ / YÜKSELT` durumlarıyla ayırmak.

### P2

- Tüm ana panellerde aynı neden-sonuç bilgi mimarisini kullanmak.
- Gelişim hissi için önce/şimdi karşılaştırması ve somut kilometre taşları eklemek.
- Canvas ve worker performansını gerçek cihazlarda, düşük/orta/yüksek kalite profilleriyle ölçmek.
- Müzik, senaryo bölge sayısı ve asset boyutu test beklentilerini güncel ürün sözleşmesiyle eşitlemek.
