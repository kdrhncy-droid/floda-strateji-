# FLODA test durumu

## GitHub durumu

Değişiklikler henüz `origin/main` dalına gönderilmedi. Push koşulu, tam test paketinin sıfır hata ile tamamlanmasıdır.

## Son doğrulanan düzeltmeler

- AI ülkelerinin staggered haftalık bucket akışı araştırma, teknoloji avantajı ve altyapı gideri testleriyle hizalandı.
- 4017 özellikli yoğun dünya verisi için eski 3700 bölge beklentileri güncellendi.
- UI sürüm penceresi beklentileri `1.9.0` sürüm notları ve `1.9.1` yol haritasıyla hizalandı.
- Barış bütçesinde oynanabilir yoğun alt-bölgeler ile egemen eyalet sayımı ayrıldı.
- Belçika ana kara kontrolü ve küçük devletlerde tam ilhak akışı düzeltildi.
- Yunanistan’ın yoğun alt-bölgeleri tam ilhak ve hızlı barış sırasında ana eyaletle birlikte devrediliyor.

## Başarılı hedef testler

- AI araştırma, teknoloji avantajı ve ekonomi testleri: **13/13**
- AI ordu bütünlüğü ve garnizon gideri testi: başarılı
- 4017 bölgeli dünya ve tıklama doğrulaması: başarılı
- Belçika ana kara barışı: başarılı
- Yunanistan hibrit barış ve hızlı ilhak: başarılı
- UI akışları: **21/21**

## Performans ve son doğrulama

Büyük savaş performans testi artık geçiyor. Test, 35 devletli dünya savaşı altında 30 ardışık 12 saatlik tick çalıştırıyor ve ortalama tick süresini 120 ms sınırında tutuyor.

Performans düzeltmeleri şunları içeriyor:

- Aynı tick içindeki kara rotaları, tarafsız koridorlar ve amfibi deniz geçişleri memoize edildi.
- Stratejik boğaz kenarı sorgusu sabit O(1) lookup tablosuna alındı.
- İkmal darboğazı haritaları yalnızca aktörün gerçek temas cephesindeki düşmanlar için hesaplanıyor.
- Günlük ikmal ağında savaş, oyuncu veya yabancı konuşlu birlik açısından ilgili ülkeler korunurken barıştaki uzak ülkelerin gereksiz BFS taraması kaldırıldı.
- 5x hızda taktik savaş AI’si dört günlük oyun aralığıyla sınırlandı; normal hızdaki günlük ve gün ortası davranış korunuyor.

Son kontroller:

- Tam test paketi: **802/802 başarılı**
- Savaş, ikmal ve diplomasi hedef grubu: **73/73 başarılı**
- `npm run lint`: **başarılı**
- `npm run build`: **başarılı**
- `git diff --check`: **başarılı**

Build sırasında büyük JavaScript chunk uyarıları veriliyor, ancak production build başarısız olmuyor. Bu uyarı sonraki kod bölme çalışmasının konusu olarak bırakıldı.

## GitHub durumu

Tüm doğrulamalar başarılı olduğu için değişiklikler tek anlamlı commit ile `origin/main` dalına gönderilmeye hazır.
