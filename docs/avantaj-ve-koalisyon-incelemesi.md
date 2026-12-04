# Avantaj puanı ve koalisyon incelemesi

> Güncelleme: Aşağıdaki inceleme önceki durumu anlatır. Yeni uygulamada oyuncu ve YZ her tamamlanan teknoloji için 1, açık teknolojilerin toplamı 5’in katına ulaştığında 1 ek puan alır; eski teknolojilere geriye dönük puan verilmez. 100 agresiflikte uygun bağımsız devletler en fazla iki eyalet komşuluk adımı içinde bölgesel koalisyona katılabilir; ateşkesler korunur ve hedefle aynı mevcut savaşta bulunanlar yeni karşıt savaşa eklenmez. Uygun üye yoksa savaş açılmaz; günlük kontrolde yeniden değerlendirilir. Bu denge tercihleri uzun süreli simülasyonla henüz doğrulanmamıştır.

Kod incelemesidir; uzun süreli simülasyon veya gerçek cihazda oynanış testi yapılmamıştır.

## Teknoloji avantajları

- Beş ana senaryonun her birinde teknoloji ağacı 96 tanım içeriyor. 12 avantajın her biri en fazla 5 kademeli: toplam 60 harcama kademesi.
- Oyuncu ve YZ yeni bir teknolojiyi tamamladığında 1 avantaj puanı kazanıyor; YZ puanı kişiliğine göre otomatik harcıyor. Senaryo başlangıcında zaten açık teknolojiler için geriye dönük puan verilmez. Dolayısıyla ağaçta 96 teknoloji bulunması her başlangıçtan 96 puan kazanılacağı anlamına gelmez.
- Bir kademe örneğin ordu disiplinine %3,5, vergi/üretime %4, kuşatma hızına %8 veriyor. İki puana çıkarmak erken askerî ve ekonomik avantajları çok daha hızlı biriktirir; sadece kullanım rahatlığı değişikliği değildir. AoH3 geliştirici duyurusu tamamlanan teknoloji başına bir avantaj puanından söz ediyor: https://store.steampowered.com/news/posts/?feed=steam_community_announcements&enddate=1714679389
- Öneri: puanı hemen iki katına çıkarmak yerine önce seçili senaryolarda başlangıçta açık teknoloji sayısını, tamamlanabilir kalan teknolojileri ve puan kazanma aralıklarını ölçmek. Daha fazla puan isteniyorsa oyuncu ve YZ için eşit uygulanacak sınırlı bir ek kaynak veya belirli dönüm noktalarında ek puan değerlendirilebilir. Mevcut değerler bu incelemeyle değiştirilmedi.

## Savaş ve koalisyon

- `evaluateWorldCoalitionAt100AE`, 100 agresifliğe ulaşan herhangi bir yaşayan devlet için günlük çağrılır. Hedefin müttefikleri ve vasalları savunmaya eklenir; toprak sahibi diğer yaşayan devletler mesafe, güç ve ilişkinin derecesi gözetilmeden katılabilir.
- Yeni katılanların hedefle ateşkesi sıfırlanır; saldırmazlık, ticaret ve askerî geçiş anlaşmaları kaldırılır ve ilişki −100 olur. Bu, yakın zamanda yapılan barışın hemen bozulmasına ve uzak ülkelerin eşzamanlı savaşına yol açabilir. Önceden var olan savaşlar ve farklı vasallık ilişkileriyle çelişki ihtimali de ayrıca incelenmelidir.
- AE ≥55 ile normal YZ fırsatçı savaş hesabı aynı mekanik değildir; iki eşik birbirine karıştırılmamalı. Savaş değerlendirmesinde yorgunluk, isyan ve diğer savaşlar hedefin etkili kuvvetini düşürebilir.
- Barıştaki %90 toprak eşiği yalnızca genel muharebe savaş skoruna bakmaz: hedefin ve oyuncunun işgal oranlarından hesaplanan ayrı, simetrik toprak dengesini kullanır. Yeni komşu işgaller, doğru `occupiedFromId` ile kaydedildiğinden bu hesaba da girer. Genel savaş skoru ile karıştırılmamalıdır.
- Öneri: küresel koalisyonu değiştirmeden önce ateşkesin korunması, aynı savaştaki taraf çelişkileri, vasal/egemen uyumu ve bölgesel katılım için beklentiler belirlenmeli; mevcut testler dünya çapında katılımı açıkça bekliyor. Ani tek taraflı kısıtlama, YZ'nin tehditlere karşılık vermesini ve eski kayıtları etkileyebilir.

## Kuşatma riskleri

Komşu işgali bir adımla sınırlıdır, yalnızca garnizonsuz/kalesiz, çatışmasız ve aynı savunmacının çekirdek eyaletlerine uygulanır; başkent alınmaz. İşgal ordu oluşturmaz ve savaş bitene kadar işgal statüsündedir. Uzun vadeli hız ve dengenin gerçek oyun süresinde doğrulanması gerekir.
