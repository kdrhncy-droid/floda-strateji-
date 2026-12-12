# FLODA Kod Denetim Raporu

**Tarih:** 2026-12-12  
**Kapsam:** Store/engine akışları; tutorial/onboarding; toast/notification; resource/economy; military; diplomacy; focus/tech; mobil performans/FPS riskleri.  
**Yöntem:** Yalnızca statik kaynak kodu okundu. Kod değiştirilmedi; çalışma ağacında denetim öncesinden mevcut görünen değişiklikler korunmuştur.

## 1. Yönetici özeti

FLODA oyuncuya “ilk ne yapmalıyım?” sorusuna cevap veren işleyen bir onboarding sunuyor: başkent seçimi → ekonomi/araştırma → ordu → zamanı başlatıp yürüyüş → diplomasi. Bu akış, `useGuidedTutorial.ts:69-120` ve `QuickOnboardingOverlay.tsx:271-303` içinde somut hedef ve gerçek UI aksiyonlarına bağlanmış; adım tamamlanınca otomatik ödül veriliyor (`useGuidedTutorial.ts:403-431`, `QuickOnboardingOverlay.tsx:87-105`). Bu nedenle oyuna girişte yön kaybı riski düşük-orta düzeyde.

Buna karşılık ilerleme hissi ve sistemlerin birbirine bağlandığının oyuncuya anlatılması, sistemlerin kodda gerçekten bağlı olmasından daha zayıf. Ekonomi, araştırma, askerî ikmal/teçhizat, ticaret boğazları, diplomasi ve focus ayrı panellerde doğru verileri gösteriyor; fakat ilk rehber bunların nedensel zincirini (“bu yatırımla şu gelir/araştırma artar; bu ordu ikmal sınırını aşarsa bütçe düşer; teknoloji askeri üretim ve savaş gücüne bağlanır”) öğretmiyor. Oyuncu çoğu zaman sonucu görür, sebep-sonuç ilişkisini kendi keşfetmek zorunda kalır.

En belirgin kopma noktaları: (1) başlangıçta 5 adımın çok farklı sistemlere sıçraması, (2) ekonomi/military/government panellerinde yüksek bilgi yoğunluğu, (3) toast’ların tek aktif mesaj ve kısa görünür alanla sınırlı olması, (4) haritada aktif animasyonlar sırasında DPR ve çok katmanlı canvas çiziminin mobil cihazlarda pahalı olabilmesi.

## 2. Store / engine akışı

- Store, campaign/tick, military, economy/governance, diplomacy/war, strategy ve colonization slice’larını tek Zustand store’da birleştiriyor (`src/store/useGameStore.ts:12-19`). Bu mimari sistemler arası erişimi kolaylaştırıyor; aynı zamanda büyük `nations`/`territories` nesnelerinin tick ve UI güncellemelerinde çok geniş abonelikleri tetikleme riskini artırıyor.
- Oyun başlangıcı `TITLE_MENU` ve hız 0 ile başlıyor (`campaignAndTickSlice.ts:383-405`); `startNewGame` ise yeni kampanyayı `PLAYING`, hız 1, aktif araştırma ve iki başlangıç komutanıyla kuruyor (`campaignAndTickSlice.ts:683-841`). Başlangıç araştırmasının otomatik seçilmesi (`:719-753`) iyi bir “boş ekran” önlemi; oyuncuya ilk seçimi zorunlu kılmıyor.
- Tick girdisi ekonomi/asker/diplomasi durumunu birlikte engine’e taşıyor (`campaignAndTickSlice.ts:178-212`), çıktı da savaşlar, hareketler, filolar, haberler, elçiler, casus belli, krizler, succession, gazete ve toast’ları aynı commit’te güncelliyor (`:215-380`). Sistemik bağ kod düzeyinde güçlü.
- Tick’in ilerlemesini engelleyen çok sayıda modal/kriz/peace durumu var (`campaignAndTickSlice.ts:165-176`). Bu, kritik kararların kaçırılmasını önler; ancak oyuncu neden zamanın durduğunu her durumda aynı açıklıkta görmeyebilir.
- `advanceGameTickAsync` ve worker akışı (ilgili store devamı; `src/workers/simulationWorkerClient.ts:126-195`) ana thread’i koruyor; worker yoksa veya hata/timeout olursa senkron fallback var (`:129-137`, `:191-194`). 6 saniyelik timeout mobilde nadir takılmalarda algılanabilir “zaman durdu” davranışı yaratabilir.

## 3. Tutorial / onboarding değerlendirmesi

### Güçlü taraflar

- Beş adımın hedefi ve ödülü açıkça tanımlı (`useGuidedTutorial.ts:69-120`). Adımlar gerçekten harita/sekme/hız kontrollerine bağlanıyor (`QuickOnboardingOverlay.tsx:271-303`).
- Adımlar yalnızca “Tamamla” ile geçilmiyor; metriklerle doğrulanıyor: bina/yatırım/araştırma (`useGuidedTutorial.ts:463-471`), asker (`:473-476`), hareket (`:478-481`), diplomasi (`:483-485`).
- Kalıcılık localStorage’da tutuluyor (`useGuidedTutorial.ts:152-189`, `:207-224`); tamamlanınca bağlamsal savaş/ikmal/donanma ipuçları devreye giriyor (`:497-526`).
- Rehber mobil kısa yatay ekranlarda drawer açıkken gizleniyor (`QuickOnboardingOverlay.tsx:153-159`). Bu çakışmayı azaltır, fakat küçük ekran oyuncusunun rehber hedefini geçici olarak görememesine de yol açabilir.

### UX kopmaları / riskler

- İkinci adım “İnşaat, Ekonomi veya Devlet sekmesi” diyerek üç farklı eylemi tek hedef sayıyor (`useGuidedTutorial.ts:81-88`). Oyuncu hangi seçimin stratejik olarak daha doğru olduğunu öğrenmiyor; `showTechTreeModal` açılması dahi adımı tamamlayabiliyor (`:463-471`).
- Üçüncü adımda “ordu kur ve ikmali gör” deniyor, fakat tamamlanma yalnızca asker miktarı artışına bakıyor (`:91-99`, `:473-476`). İkmal ekranını gerçekten görme/okuma doğrulanmıyor; oyuncu ikmal ilişkisinin önemini atlayabilir.
- Dördüncü adım zamanı 2x’e alıyor (`QuickOnboardingOverlay.tsx:284-297`), fakat hareket için hedef seçimi ve savaş ilanı gibi sonuçlar tutorial tarafından öğretilmiyor. “Hareket” aksiyonu yalnızca hareket sayısının artmasıyla tamamlanıyor (`useGuidedTutorial.ts:478-481`).
- “Tamamla” butonu her adımda manuel ödülle geçişe izin veriyor (`QuickOnboardingOverlay.tsx:415-435`). Bu erişilebilirlik için iyi, fakat oyuncunun sistemleri uygulamadan +altın/+insan gücü alıp ilerleme zincirini atlamasına izin veriyor.
- Tutorial `DISMISSED` olduğunda yalnızca bağlamsal ipuçları kalıyor (`useGuidedTutorial.ts:497-526`); rehberin yeniden açılma yolu kodda mevcut olsa da ana akışta görünür bir “rehberi yeniden aç” affordance’ı bu denetimde doğrulanmadı.

## 4. Toast / notification / feedback

- Tick çıktısındaki toast’lar önem filtresinden geçiriliyor (`campaignAndTickSlice.ts:371-379`); bu gürültüyü azaltan doğru bir yaklaşım.
- UI, tek aktif `toastMessage` gösterirken eski mesajları oturum içi son 10 kayıt olarak tutuyor (`WorldEventToastStack.tsx:98-108`, `:262-297`). Toast’a dokunup “Oku” ile geçmiş açılabiliyor (`:227-257`).
- Haber toast’ları başlangıçta spam yapmamak için seed ediliyor; yeni olaylardan en fazla biri canlı kuyruğa alınıyor (`WorldEventToastStack.tsx:119-145`). Bu mobil ekranı korur; aynı tick’te birden çok önemli olayın görünürlük kaybı riski vardır.
- Canlı toast’lar her 300 ms’de interval ile temizleniyor (`WorldEventToastStack.tsx:147-157`). Tek toast varken düşük riskli; fakat mobilde interval’in yaşam döngüsü live toast uzun kaldıkça sürer. `document.hidden` kontrolü yok; arka planda gereksiz timer çalışması olabilir.
- Toast genişliği mobilde 176 px (`WorldEventToastStack.tsx:167-170`) ve metin iki satırla sınırlı (`:243-247`). Uzun ekonomi/diplomasi hata mesajları kesilebilir; geçmiş paneli bunu telafi ediyor ama kritik sebep ilk bakışta görünmeyebilir.
- Bazı kritik durumlar doğrudan modal/ribbon ile, bazıları toast/news ile, bazıları yalnızca panel telemetry’siyle veriliyor. Oyuncu için “tek bir olay günlüğü” hissi tam birleşmiş değil.

## 5. Resource / economy akışı

- Ekonomi drawer bütçe, kaynaklar ve şehirler olmak üzere üç alt sekmede ayrılmış (`EconomyDrawer.tsx:25-52`, `:147-201`). Net günlük bütçe, gelir-gider kalemleri, bakım, yönetim, enflasyon ve ikmal aşımı gösteriliyor (`:229-362`). Bu, “geliştim mi?” sorusu için güçlü temel.
- Kaynak ekranı kaynak türü, şehir sayısı, pay, bonus metni ve ticaret boğazlarını birlikte gösteriyor (`EconomyDrawer.tsx:429-511`). Koridorların açık/ablukada durumu ve günlük geliri görünür (`:513-567`); ekonomi-diplomasi-savaş bağlantısı kod ve UI’da mevcut.
- Şehir yatırımı ROI’si hesaplanıyor (`EconomyDrawer.tsx:84-98`) ve seçili eyalet yoksa başkent/ekonomik olarak en uygun eyalet seçiliyor (`:398-423`). Bu iyi bir varsayılan; ancak oyuncuya neden bu eyaletin seçildiği ve yatırımın ne kadar sürede geri döneceği her aksiyonda zorunlu biçimde gösterilmiyor.
- Store’da ekonomi eylemleri domain fonksiyonlarına bağlanmış (`economyAndGovernanceSlice.ts:135-181`, `:510-547`, `:550-610`). Başarılı ve başarısız aksiyonların çoğunda sound/toast var; fakat tüm eylemler için ortak “önce/sonra değişim” özeti garanti edilmiyor.
- Ekonomi ekranındaki çok sayıda kavram (hazine, net/gün, üretim, boğaz, kervan, vassal, bakım, governance, enflasyon, kredi, enerji, sanayi) ilk saat için yüksek bilişsel yük yaratıyor. Varsayılanın Bütçe sekmesi olması (`:52`) doğru, fakat ilk rehber oyuncuyu bu kalemlerden yalnızca bir tanesini seçerek açıklamıyor.

## 6. Military akışı

- Military drawer altı sekmeye ayrılmış: Asker Al, Teçhizat, Ordular, Ağaç, Deniz, Paşalar (`MilitaryDrawer.tsx:33`, `:338-375`). Üst telemetry aynı anda ordu, alay, ikmal, insan gücü, nesil, teçhizat ve donanmayı gösteriyor (`:377-477`). Sistemler arası görünür bağlantı güçlü.
- İkmal durumu ve equipment readiness doğrudan renkli gösteriliyor (`:412-430`, `:445-470`); Forces sekmesi harita renklerinin anlamını da açıklıyor (`:497-517`).
- Recruitment hedefi seçili dost eyaletle senkronize ediliyor (`:111-138`); bu harita → drawer bağlantısını iyi kuruyor.
- Store tarafında hareket, batch hareket, denize çıkma/inme, donanma, AI komutanı, toplu seferberlik, teçhizat ve savaş sonucu için çok sayıda gerçek domain bağlantısı mevcut (`militaryAndMovementSlice.ts:321-509`, `:512-723`, `:794-941`).
- Kopma riski: Askerî ekranda altı sekme ve çok sayıda aksiyon tek panelde; yeni oyuncu için “önce birlik bas, sonra ikmal kapasitesi, sonra teçhizat/ordu hareketi” sırası açıkça zorunlu kılınmıyor. Tutorial asker basmayı kontrol ediyor ama equipment/ikmal açıklamasını yalnızca metinle geçiyor (`useGuidedTutorial.ts:91-99`).
- `executeArmyMove` ve batch hareket başladığında hız 0 ise hız 1’e alınıyor (`militaryAndMovementSlice.ts:469-476`, `:501-508`). Oyuncu emir verdiğinde zamanın kendiliğinden başlaması faydalı, fakat “emir verdim ve oyun niçin oynuyor?” şaşkınlığı yaratabilir; görünür bir toast/işaret önerilir.

## 7. Diplomasi akışı

- Diplomasi, kapasite, ittifak/vasal, aktif savaşlar, savaş skoru, arama/filtre ve ülke kartlarını tek drawer’da sunuyor (`DiplomacyDrawer.tsx:215-264`, `:266-420`, `:424-476`, `:478-641`). Aktif savaşta skor ve Barış düğmesi üstte; bu, kritik durumu görünür kılıyor.
- Ülkeler savaş/ittifak/eyalet sayısına göre sıralanıyor (`:165-213`), komşu ve savaş filtreleri var (`:449-475`). Oyuncunun “kime odaklanmalıyım?” sorusuna yardımcı olur.
- Diplomasi ekranı orduları, hazineyi, ilişki skorunu ve savaş skorunu aynı satırda gösteriyor (`:524-619`), ekonomi/asker/diplomasi bağını iyi kuruyor.
- Ancak diplomasi eylemlerinin büyük kısmı ülke kartına tıklayıp modal açıldıktan sonra geliyor (`:524-530`). İlk bakışta “ilişki skorunu değiştirmek için ne yapmalıyım?” veya “savaş ilanı neye mal olur?” doğrudan görünmüyor. Tutorial yalnızca sekmeyi açmayı/ülke incelemeyi tamamlanma sayıyor (`useGuidedTutorial.ts:111-119`, `:483-485`), gerçek diplomatik eylem öğretmiyor.
- Çok sayıda ülke ve canvas bayrağı (`DiplomacyDrawer.tsx:504-619`) mobilde uzun liste/scroll maliyeti ve seçim hedefi yoğunluğu yaratabilir; arama/filtre bunu kısmen dengeliyor.

## 8. Focus / tech akışı

- Government drawer Divan, Odaklar, Reform, Avantaj sekmelerine ayrılmış (`GovernmentTechDrawer.tsx:44-52`, `:98-208`); ayrıca Teknoloji, Miras ve Yatırım için doğrudan launcher’lar var (`:212-280`). Teknoloji ilerlemesi, aylık bilim/kapasite, başkent seviyesi, bekleyen asker modernizasyonu ve avantaj puanı görünür (`:283-311`).
- Store, araştırma başlatma/rota/iptal/otomatik araştırma, tech unlock, advantage, legacy ve national focus aksiyonlarını domain’lere bağlıyor (`economyAndGovernanceSlice.ts:510-547`, `:356-369`). Başlangıç otomatik research (`campaignAndTickSlice.ts:719-753`) ve focus başlatma toast’ı (`economyAndGovernanceSlice.ts:356-369`) ilerleme boşluğunu azaltıyor.
- Focus modal mobil için tam ekran, iki panelli ve yatay dalları scroll edilebilir tasarlıyor (`NationalFocusTreeModal.tsx:211-223`, `:319-390`). Branch filtreleri tamamlanan/hazır sayısını gösteriyor (`:247-305`).
- Kritik UX açığı: Focus/tech ekranları ilerleme araçlarını iyi listeliyor ama “hangi seçim mevcut ekonomi/ordu/diplomasi hedefime hizmet eder?” önerisini kodda görmedim. Oyuncu hazır focus/tech sayısını görür (`GovernmentTechDrawer.tsx:229-233`) fakat etkilerin toplam stratejiye etkisi dağınık.
- Fullscreen tech ağacı açılışta aktif teknoloji tier’ına otomatik scroll ediyor (`FullScreenTechTreeModal.tsx:445-459`); iyi bir keşif kolaylığı. Buna rağmen çok geniş ağaçlarda mobilde yatay gezinme maliyeti ve detay okumak için modal değiştirme yükü sürüyor.

## 9. Mobil performans / FPS riskleri

### Yüksek öncelik

1. **Harita canvas’ında yüksek piksel alanı ve katmanlı çizim:** `WorldMapCanvas.tsx:384-405` viewport boyutu ve DPR ile canvas’ı ölçekliyor. Mobil için etkin DPR hesaplanıyor (`:395-397`), ancak orta/yüksek kalite ve yüksek DPR cihazlarda `pixelW * pixelH` büyür. Aynı render pass içinde ordu, donanma, muharebe efektleri, kar ve etiket buffer’ı çiziliyor (`:900-976`). Bu, FPS düşüşünün ana adayıdır.
2. **Koşullu ama sürekli `requestAnimationFrame`:** Yürüyen ordular, pulse, kar veya combat VFX aktifse animation loop tekrar tekrar çiziliyor (`WorldMapCanvas.tsx:995-1033`). Mobilde `computeMapAnimationFrameIntervalMs` fren görevi görüyor (`:1017-1024`), fakat savaş/kar/yürüyüş aynı anda aktif olduğunda pahalı composite frame devam eder.
3. **Büyük state nesnelerinin tick’te yeniden yazılması:** Her tick’te nations, territories, wars, battles, movements, seaArmies, navalFleets, navalBattles ve newsEvents set ediliyor (`campaignAndTickSlice.ts:264-291`). Zustand abonelikleri geniş seçiciler kullanıyorsa tüm HUD/drawer hesapları yeniden çalışabilir. Özellikle Economy/Military/Diplomacy useMemo’ları `playerNation`, `territories`, `wars`, `movements` değişimlerine bağlı (`EconomyDrawer.tsx:66-98`; `MilitaryDrawer.tsx:89-239`; `DiplomacyDrawer.tsx:45-213`).
4. **Tekrarlanan tam dünya taramaları:** Diplomacy tarafında her render’da territories/nations üstünden map ve özet hesapları (`DiplomacyDrawer.tsx:45-151`), Military’de owned provinces/armies/standing army taramaları (`MilitaryDrawer.tsx:89-225`), Economy’de owned territories ve ROI satırları (`EconomyDrawer.tsx:71-98`) yapılıyor. Büyük haritalarda drawer açıkken tick başına CPU yükü artar.

### Orta öncelik

5. **Canvas asset hazır olunca viewport revision tetiklenmesi:** Donanma katmanında her asset hazır olduğunda `setViewportRevision` çağrılıyor (`WorldMapCanvas.tsx:906-912`). Çok sayıda asset gecikmeli gelirse ardışık render/re-render dalgası oluşabilir.
6. **Notification interval’i:** Live toast aktifken 300 ms interval kuruluyor (`WorldEventToastStack.tsx:147-157`). Düşük maliyetli olsa da arka plan görünürlük kontrolü yok.
7. **Focus/tech scroll ve büyük DOM:** Focus ağacı pointer move’da `scrollLeft/scrollTop` yazıyor (`NationalFocusTreeModal.tsx:359-380`) ve geniş bir birleşik ağaç DOM’u taşıyor. Sürekli pointer hareketi düşük cihazlarda layout/paint baskısı yaratabilir; modal açıkken oyun haritası da görünür katmanda kalıyorsa toplam kompozit maliyet artar.
8. **Worker mesajında büyük tam senkronizasyon:** İlk tick veya world seed/mode değişiminde full mirror gönderiliyor (`simulationWorkerClient.ts:139-155`, `:171-189`). Worker sonraki tick’lerde delta kullanıyor; ancak büyük `nations/territories` full sync mobilde kısa süreli kopyalama/GC sıçraması yaratabilir. Worker yoksa senkron fallback (`:129-137`) FPS’i doğrudan etkileyebilir.

### Olumlu korumalar

- Simulation loop arka plan sekmesinde duruyor (`useSimulationLoop.ts:22-33`, `:54-75`, `:106-110`).
- Tick, 16 ms headroom ve paint sonrası rAF ile planlanıyor (`useSimulationLoop.ts:36-42`, `:121-134`); bu, yüksek hızda ana thread bloklanmasını azaltıyor.
- Harita statik etiketleri buffer’a çizilip pulse yenilemesi throttle ediliyor (`WorldMapCanvas.tsx:929-975`).
- Scenario map’te sürekli rAF yerine state değişiminde canvas render yaklaşımı kullanıldığı grep çıktısında görüldü; bu doğru bir mobil tercih.

## 10. Önceliklendirilmiş öneriler

1. **İlk 5 dakikayı tek bir ekonomik-askerî döngüye bağlayın:** Tutorial’a “net gelir → bir yatırım/bina → araştırma → birlik → ikmal sonucu” şeklinde tek örnek zincir eklenmeli. Sadece sekme açmayı değil, sonuç metriğinin değişmesini doğrulamalı.
2. **Her büyük sistem için tek satırlık neden-sonuç metni:** Örn. “İkmal aşımı: bakım +X A/g ve savaş gücü -Y%”; “Bu teknoloji: araştırma süresi / teçhizat / saldırı etkisi”; “Bu focus: süre + tamamlanınca şu üç değişim.”
3. **Toast’ları kategorize edip ortak olay günlüğünde birleştirin:** Action feedback, savaş, diplomasi, ekonomi ve yıllık gazete için filtrelenebilir geçmiş; canlı toast tek kalabilir ama kritik olaylar kaybolmamalı.
4. **Mobil kalite basamaklarını daha agresif uygulayın:** Düşük/orta cihazda DPR tavanı, kar ve düşük öncelikli combat VFX otomatik kapatma, etiket pulse frekansı düşürme, yürüyüş animasyonunu 15–30 FPS’e sabitleme.
5. **Drawer açıkken hesaplamaları azaltın:** Selector seviyesinde dar Zustand seçimleri, precomputed nation/territory summaries ve tick başına memoized indeksler kullanılması; Diplomacy/Military/Economy’nin aynı `territories` nesnesini ayrı ayrı taraması azaltılmalı.
6. **Otomatik hız değişimlerini görünürleştirin:** Hareket emriyle hız 0’dan 1’e çıkıyorsa kısa “Emir verildi — zaman başlatıldı” bildirimi; modal nedeniyle tick durduğunda “Karar bekleniyor” durumu.

## 11. Sonuç

Oyuncu oyuna girince temel olarak ne yapacağını anlayabiliyor; bunun ana nedeni gerçek kontrollerle çalışan, ödüllü ve kalıcı guided tutorial. Geliştiğini hissetmesi de altyapı olarak mümkün: hazine/net gelir, teknoloji ilerlemesi, ordu/ikmal, teçhizat readiness, savaş skoru, ittifak kapasitesi ve focus yüzdeleri kodda izlenebilir. Ancak bu göstergeler farklı ekranlara dağıldığı için ilerleme hissi oyuncuya otomatik olarak tek bir “devletim güçleniyor” anlatısı olarak sunulmuyor. Sistemler engine/store düzeyinde büyük ölçüde birbirine bağlı; kopma esas olarak öğretim, görünür neden-sonuç ve mobil render/hesap maliyetinde oluşuyor.
