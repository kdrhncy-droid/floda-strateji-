import { TechDefinition } from '../../types/game';
import { TECH_TREE } from './techTree2026Data';

const WW2_1934_TECH_LABELS: Record<
  string,
  { name: string; shortTitle: string; description: string }
> = {
  mil_1: {
    name: 'Telsizli Komuta & Motorize Keşif',
    shortTitle: 'Telsizli Komuta',
    description:
      ' Sahra telsizleri ve motorize keşif alayları cephe koordinasyonunu hızlandırır, Nesil II Ordu Modernizasyonunu açar.',
  },
  mil_1b: {
    name: 'Muhrip Filotillası & ASDIC Sonar',
    shortTitle: 'ASDIC & Muhrip',
    description:
      'Denizaltı savunma sonarı ve hızlı muhrip filotillaları kıyı ve boğaz hakimiyetini güçlendirir.',
  },
  mil_2: {
    name: 'Yıldırım Harbi & Pike Bombardıman',
    shortTitle: 'Yıldırım Harbi',
    description:
      'Zırhlı kama taarruzları ile yakın hava desteği düşman hatlarını yarar ve Nesil III Ordu Modernizasyonunu açar.',
  },
  mil_2b: {
    name: 'Betonarme Tahkimat & Uçaksavar Hatları',
    shortTitle: 'Müstahkem Mevki',
    description:
      'Derinlikli kazamatlar ve 88mm uçaksavar bataryaları sınır savunma direncini yükseltir.',
  },
  mil_3: {
    name: 'Eğik Zırhlı Tank & Müşterek Kolordu',
    shortTitle: 'Eğik Zırhlı Tank',
    description:
      'Orta ve ağır tank tümenleri ateş gücünü katlar ve Nesil IV Ordu Modernizasyonunu açar.',
  },
  mil_3b: {
    name: 'Filo Uçak Gemisi & Deniz Hava Görev Grubu',
    shortTitle: 'Uçak Gemisi Filosu',
    description:
      'Açık deniz uçak gemisi görev kuvvetleri okyanus muharebelerinde üstünlük ve konvoy güvenliği sağlar.',
  },
  mil_4: {
    name: 'Zincirli Radar & Bölgesel Hava Savunması',
    shortTitle: 'Zincirli Radar Ağı',
    description:
      'Erken ihbar radar kuleleri ve avcı önleme filoları ulusal hava sahasını korur, Nesil V Orduyu açar.',
  },
  mil_4b: {
    name: 'Hava İkmal Köprüsü & Kamyon Kolları',
    shortTitle: 'Motorize Lojistik',
    description:
      'Standart askeri kamyon konvoyları ve nakliye uçakları cephe ikmal limitini büyütür.',
  },
  mil_5: {
    name: 'Derin Harekât & Topyekûn Cephe Doktrini',
    shortTitle: 'Derin Harekât',
    description:
      'Ordular grubu ölçeğinde eşzamanlı yarma harekâtları vuruş gücünü artırır ve bakım israfını düşürür.',
  },
  mil_5b: {
    name: 'Katyuşa Çok Namlulu Roket & Sahra Topçusu',
    shortTitle: 'Roket Topçusu',
    description:
      'Yoğun roket topçu barajları düşman siperlerini baskılar ve taarruz ivmesini yükseltir.',
  },
  mil_6: {
    name: 'Ağır Zırhlı Tümenler & Gündüz Hava Üstünlüğü',
    shortTitle: 'Ağır Zırhlı Tümen',
    description:
      'Uzun namlulu ağır tanklar ve eskort avcı filoları hem taarruzda hem savunmada ezici üstünlük kurar.',
  },
  mil_6b: {
    name: 'Şnorkelli Denizaltı & Okyanus Donanması',
    shortTitle: 'Açık Deniz Filosu',
    description:
      'Uzun menzilli denizaltılar ve zırhlı refakat filoları deniz ikmal hatlarını güvenceye alır.',
  },
  mil_7: {
    name: 'Jet Avcı Filoları & Zırh Delici Roketler',
    shortTitle: 'Jet Avcı Çağı',
    description:
      'İlk nesil turbojet avcı uçakları gökyüzü hakimiyetini değiştirir ve Nesil VI Orduyu açar.',
  },
  mil_7b: {
    name: 'Amfibi Çıkarma Gemileri & Yüzer Limanlar',
    shortTitle: 'Amfibi Çıkarma',
    description:
      'Özel çıkarma araçları ve yüzer ikmal iskeleleri deniz aşırı harekât maliyetini azaltır.',
  },
  mil_8: {
    name: 'Gece Avcıları & Merkezî Ateş İdaresi',
    shortTitle: 'Gece Avcı Radarı',
    description:
      'Uçak içi radar ve mekanize gece muharebe doktrini Nesil VII Ordu Modernizasyonunu açar.',
  },
  mil_8b: {
    name: 'Güdümlü Uçaksavar & Stratejik Hava Kalkanı',
    shortTitle: 'Hava Kalkanı',
    description:
      'Yüksek irtifa uçaksavar komuta merkezleri stratejik bombardımanlara karşı ulusal savunmayı tahkim eder.',
  },
  mil_9: {
    name: 'V-2 Uzun Menzilli Balistik Roket Programı',
    shortTitle: 'Balistik Roketler',
    description:
      'Sıvı yakıtlı stratejik roket bataryaları derin hedefleri vurur ve atom silahı taşıyıcı altyapısını hazırlar.',
  },
  mil_9b: {
    name: 'Kıtalararası Stratejik Bombardıman Filoları',
    shortTitle: 'Süper Kale Filosu',
    description:
      'Basınçlı kabinli ağır bombardıman filoları kara ve deniz hedeflerine yüksek irtifadan darbe indirir.',
  },
  mil_10: {
    name: 'Manhattan Projesi & Atom Bombası Doktrini',
    shortTitle: 'Atom Bombası',
    description:
      'Nükleer fisyon silahlarını stratejik envantere katar; Atom Saldırısı kabiliyetini ve Nesil VIII Orduyu açar.',
  },
  mil_10b: {
    name: 'Mekanize Kıta Savunması & Yedek Kolordular',
    shortTitle: 'Mekanize Savunma',
    description:
      'Hazır mekanize ihtiyat kolorduları savunma gücünü artırır ve barış/savaş bakım giderini düşürür.',
  },
  mil_11: {
    name: 'Ok Açılı Süpersonik Jet & Zırhlı Taarruz',
    shortTitle: 'Süpersonik Jet',
    description:
      'Savaş sonrası süpersonik jetler ve stabilize toplu ana muharebe tankları kuşatma ve yarma hızını artırır.',
  },
  mil_11b: {
    name: 'Zırhlı Personel Taşıyıcı & Hava İndirme Tugayı',
    shortTitle: 'Hava İndirme',
    description:
      'Tam zırhlı intikal araçları orduların cephe yürüyüş hızını artırır ve ikmal kaybını azaltır.',
  },
  mil_12: {
    name: 'Küresel Süper Güç Karargâhı & Caydırıcılık',
    shortTitle: 'Süper Güç Komutası',
    description:
      'Kıtalararası müşterek komuta doktrini muharebe gücünü ve ulusal ordu kapasitesini zirveye taşır.',
  },
  mil_12b: {
    name: 'Aşılmaz Kıta Tahkimatı & Stratejik İhtiyat',
    shortTitle: 'Stratejik İhtiyat',
    description:
      'Derin ulusal seferberlik depoları savunmayı ve toplam insan gücü tavanını kalıcı olarak büyütür.',
  },

  eco_1: {
    name: 'Merkez Bankası & Millî İktisat Planı',
    shortTitle: 'Millî İktisat',
    description:
      'Büyük Buhran sonrası merkezî para ve vergi reformu devlet gelirlerini istikrara kavuşturur.',
  },
  eco_1b: {
    name: 'Traktörleşme & Modern Ziraat Enstitüleri',
    shortTitle: 'Mekanize Tarım',
    description:
      'Tarımda makineleşme ve tohum ıslahı kırsal nüfus artışını ve insan gücü havuzunu besler.',
  },
  eco_2: {
    name: 'Beş Yıllık Ağır Sanayi & Demir-Çelik Hamlesi',
    shortTitle: 'Ağır Sanayi Planı',
    description:
      'Yüksek fırınlar, haddehaneler ve montaj hatları ulusal fabrika üretimini hızla büyütür.',
  },
  eco_2b: {
    name: 'Kömür, Krom ve Stratejik Cevher Ocakları',
    shortTitle: 'Stratejik Madenler',
    description:
      'Zırh çeliği ve yakıt için hayati maden yataklarının işletilmesi üretimi artırır, inşaat maliyetini düşürür.',
  },
  eco_3: {
    name: 'Demiryolu Şebekesi & İç Pazar Bütünleşmesi',
    shortTitle: 'Demiryolu Ağı',
    description:
      'Ana sanayi havzalarını limanlara bağlayan çift hatlı demiryolları iç ticareti canlandırır.',
  },
  eco_3b: {
    name: 'Savaş Tahvilleri & Fiyat İstikrar Kurulu',
    shortTitle: 'Savaş Tahvilleri',
    description:
      'Milli tasarruf tahvilleri ve fiyat denetimi enflasyonu dizginlerken hazineye ek kaynak yaratır.',
  },
  eco_4: {
    name: 'Seri Montaj Hatları & Standart Kalıp Üretimi',
    shortTitle: 'Seri Montaj Hattı',
    description:
      'Standart parça ve vardiyalı seri üretim vergi matrahını ve sanayi kapasitesini genişletir.',
  },
  eco_4b: {
    name: 'Askerî Otoyollar & Kıtalararası Demiryolu',
    shortTitle: 'Stratejik Otoyol',
    description:
      'Modern karayolu ve ağır yük hatları ticaret akışını ve orduların ikmal limitini yükseltir.',
  },
  eco_5: {
    name: 'Açık Deniz Ticaret Filosu & Tersane Havuzları',
    shortTitle: 'Ticaret Filosu',
    description:
      'Seri inşa edilen yük gemileri boğaz ve okyanus ticaret gelirlerini büyütür.',
  },
  eco_5b: {
    name: 'Altın Döviz Standardı & Merkez Kasası',
    shortTitle: 'Altın Rezervi',
    description:
      'Güçlü altın ve döviz rezervleri ulusal parayı korur, vergi verimini artırır.',
  },
  eco_6: {
    name: 'Topyekûn Savaş Ekonomisi & Silah Fabrikaları',
    shortTitle: 'Savaş Ekonomisi',
    description:
      'Sivil tesislerin hızla savunma üretimine uyarlanması üretim ve vergi gelirlerini sıçratır.',
  },
  eco_6b: {
    name: 'Ödünç Verme ve Kiralama Ticaret Koridorları',
    shortTitle: 'Tedarik Koridoru',
    description:
      'Müttefik tedarik antlaşmaları dış ticareti büyütür ve savaş enflasyonunu dengeler.',
  },
  eco_7: {
    name: 'Sentetik Yakıt & Kimya Sanayii Kompleksleri',
    shortTitle: 'Sentetik Yakıt',
    description:
      'Kömürden sıvı yakıt ve sentetik kauçuk üretimi sanayi çarklarını kesintisiz döndürür.',
  },
  eco_7b: {
    name: 'Bretton Woods & Uluslararası Para Düzeni',
    shortTitle: 'Bretton Woods',
    description:
      'Uluslararası ticaret ve kambiyo mutabakatı ticaret gelirini artırır, enflasyonu düşürür.',
  },
  eco_8: {
    name: ' Petrokimya Rafinerileri & Çelik Konsorsiyumu',
    shortTitle: 'Petrokimya Sanayi',
    description:
      'Yüksek oktanlı yakıt rafinerileri ve dev çelik tesisleri üretim gelirini zirveye taşır.',
  },
  eco_8b: {
    name: 'Trans-Okyanus Limanları & Konteyner Öncüsü',
    shortTitle: 'Okyanus Limanları',
    description:
      'Derin su rıhtımları ve mekanize vinçler deniz ticaretini ve cephe ikmalini güçlendirir.',
  },
  eco_9: {
    name: 'Havacılık ve Hassas Makine Endüstrisi',
    shortTitle: 'Havacılık Sanayii',
    description:
      'Alüminyum alaşım ve hassas motor fabrikaları katma değerli sanayi üretimini büyütür.',
  },
  eco_9b: {
    name: 'Küresel Rezerv Para & İmar Bankası',
    shortTitle: 'İmar Bankası',
    description:
      'Uluslararası yeniden inşa kredileri ve rezerv para statüsü ticaret üstünlüğü sağlar.',
  },
  eco_10: {
    name: 'Savaş Sonrası Sanayi Mucizesi & Refah Hamlesi',
    shortTitle: 'Sanayi Mucizesi',
    description:
      'Tam kapasite sivil ve stratejik üretim imparatorluk ekonomisini küresel zirveye taşır.',
  },
  eco_10b: {
    name: 'Merkezî Kambiyo & Ticaret Birliği',
    shortTitle: 'Ticaret Birliği',
    description:
      'Gümrük birliği ve kambiyo istikrarı dış ticareti büyütür, enflasyonu kalıcı olarak bastırır.',
  },
  eco_11: {
    name: 'Sivil Nükleer Enerji & Ağır Elektrik Şebekesi',
    shortTitle: 'Elektrik Şebekesi',
    description:
      'Dev barajlar ve ilk enerji reaktörleri sanayi üretim verimini kalıcı olarak yükseltir.',
  },
  eco_11b: {
    name: 'Kıtalararası Boru Hatları & Tanker Filoları',
    shortTitle: 'Enerji Hatları',
    description:
      'Kesintisiz enerji nakil hatları ticaret gelirini artırır ve inşaat sürelerini kısaltır.',
  },
  eco_12: {
    name: 'Küresel Endüstri Hegemonyası & Altın Çağ',
    shortTitle: 'Endüstri Zirvesi',
    description:
      'Dünya üretiminin kalbi haline gelen sanayi havzaları hazineyi rakipsiz kılar.',
  },
  eco_12b: {
    name: 'Tam İstikrar & Küresel Finans Merkezliği',
    shortTitle: 'Finans Merkezliği',
    description:
      'Sarsılmaz mali disiplin enflasyonu sıfıra yaklaştırır ve ticaret gelirlerini taçlandırır.',
  },

  adm_1: {
    name: 'Merkezî Valilik & Taşra İdare Kanunu',
    shortTitle: 'Taşra İdaresi',
    description:
      'Modern mülki idare teşkilatı yeni bağlanan eyaletlerdeki huzursuzluk artışını azaltır.',
  },
  adm_1b: {
    name: 'Nüfus Sayımı, Kadastro ve Bayındırlık İdaresi',
    shortTitle: 'Kadastro & İmar',
    description:
      'Düzenli tapu, nüfus ve imar planlaması hem huzursuzluğu hem bina maliyetlerini düşürür.',
  },
  adm_2: {
    name: 'Hariciye Teşkilatı & Saldırmazlık Paktları',
    shortTitle: 'Hariciye Doktrini',
    description:
      'Profesyonel dışişleri kadroları fetihlerin diplomatik tepkisini (AE) yumuşatır.',
  },
  adm_2b: {
    name: 'Milletler Cemiyeti & Bölgesel Paktlar',
    shortTitle: 'Bölgesel Paktlar',
    description:
      'Çok taraflı paktlar diplomatik hareket kabiliyetini artırır ve agresif genişlemeyi düşürür.',
  },
  adm_3: {
    name: 'Milli Müdafaa & Seferberlik Mükellefiyeti',
    shortTitle: 'Milli Müdafaa',
    description:
      'Yedek subay okulları ve seferberlik dairesi insan gücü artışını ve tavanını büyütür.',
  },
  adm_3b: {
    name: 'Planlı Şehircilik & Kamu İmar Seferberliği',
    shortTitle: 'Kamu İmar Planı',
    description:
      'Standart kamu mimarisi inşaat sürelerini kısaltır ve şehir yatırım getirisini artırır.',
  },
  adm_4: {
    name: 'Manda, Dominyon ve Himaye İdaresi',
    shortTitle: 'Dominyon İdaresi',
    description:
      'Bağlı hükümetler ve dominyonlarla kurulan ortak komuta ikmal ve haraç gelirini yükseltir.',
  },
  adm_4b: {
    name: 'Sivil Savunma & İstihbarat Müsteşarlığı',
    shortTitle: 'İç Güvenlik',
    description:
      'Karşı-casusluk ve sivil savunma teşkilatı insan gücü tavanını ve bütünleşmeyi güçlendirir.',
  },
  adm_5: {
    name: 'Vatandaşlık Birliği & Kültür Evleri Hamlesi',
    shortTitle: 'Ulusal Bütünleşme',
    description:
      'Yaygın halk eğitimi ve ortak yurttaşlık hukuku eyalet asimilasyonunu hızlandırır.',
  },
  adm_5b: {
    name: 'Müttefik Yüksek Konseyi & Ortak Bildiri',
    shortTitle: 'Müttefik Konseyi',
    description:
      'Bağlı devletlerle eşgüdüm haraç akışını artırır ve iç cephede güven sağlar.',
  },
  adm_6: {
    name: 'Savaş Kabinesi & Olağanüstü Hal Koordinasyonu',
    shortTitle: 'Savaş Kabinesi',
    description:
      'Hızlı karar alan bakanlar kurulu asimilasyonu, insan gücünü ve iç düzeni güçlendirir.',
  },
  adm_6b: {
    name: 'Nüfuz Bölgeleri & Garantörlük Diplomasisi',
    shortTitle: 'Garantörlük Ağı',
    description:
      'Bölgesel güvenlik garantileri agresif genişleme baskısını azaltır ve vasal katkısını artırır.',
  },
  adm_7: {
    name: 'Modern Bürokratik Arşiv & İstatistik Enstitüsü',
    shortTitle: 'Devlet İstatistiği',
    description:
      'Delikli kartlı sayım ve merkezî planlama idari bütünleşmeyi hızlandırır.',
  },
  adm_7b: {
    name: 'Büyük Güçler Konferansı & Barış Masası',
    shortTitle: 'Zirve Diplomasisi',
    description:
      'Büyük güç zirvelerinde yürütülen diplomasi AE cezasını düşürür ve elçi kapasitesi kazandırır.',
  },
  adm_8: {
    name: 'Topyekûn İç Cephe & Kadın İşgücü Seferberliği',
    shortTitle: 'İç Cephe Gücü',
    description:
      'Fabrika ve cephe gerisinin tam seferberliği insan gücünü artırır, savaş yorgunluğunu azaltır.',
  },
  adm_8b: {
    name: 'Radyo Yayınları & Kamuoyu Aydınlatma Dairesi',
    shortTitle: 'Ulusal Radyo Ağı',
    description:
      'Kısa dalga radyo yayınları ulusal prestiji ve bağlı yönetimlerin sadakatini pekiştirir.',
  },
  adm_9: {
    name: 'Anayasal Reform & Yeniden İmar Yasası',
    shortTitle: 'İmar Anayasası',
    description:
      'Kapsamlı hukuk ve yerel idare reformu yeni eyaletlerin hızla kaynaşmasını sağlar.',
  },
  adm_9b: {
    name: 'Birleşmiş Milletler Güvenlik Diplomasisi',
    shortTitle: 'Güvenlik Konseyi',
    description:
      'Uluslararası meşruiyet ve caydırıcılık savaş yorgunluğunu ve AE kazanımını azaltır.',
  },
  adm_10: {
    name: 'Merkezî Planlama Teşkilatı & İdari Islahat',
    shortTitle: 'Planlama Teşkilatı',
    description:
      'Kurumsal liyakat sistemi idari giderleri kısar ve asimilasyon verimini artırır.',
  },
  adm_10b: {
    name: 'Uluslararası Hukuk & İttifak Paktları',
    shortTitle: 'İttifak Hukuku',
    description:
      'Kalıcı kolektif savunma paktları diplomatik nüfuzu artırır ve iç huzuru korur.',
  },
  adm_11: {
    name: 'Bölgesel Kalkınma Ajansları & Valilik Eşgüdümü',
    shortTitle: 'Kalkınma İdaresi',
    description:
      'Taşra yatırımlarının yerinde yönetimi idari yükü azaltır ve bütünleşmeyi hızlandırır.',
  },
  adm_11b: {
    name: 'Kültür Ataiceliği & Küresel İtibar Hamlesi',
    shortTitle: 'Küresel İtibar',
    description:
      'Uluslararası akademi ve kültür bağları agresiflik düşüşünü hızlandırır, prestij kazandırır.',
  },
  adm_12: {
    name: 'Sarsılmaz Devlet Nizâmı & Tam Bütünleşme',
    shortTitle: 'Sarsılmaz Devlet',
    description:
      'Tüm eyaletlerin tek bir hukuk ve vatandaşlık çatısında birleşmesi iç barışı kalıcılaştırır.',
  },
  adm_12b: {
    name: 'Dünya Barış Teşkilatı & Süper Güç Hakemliği',
    shortTitle: 'Küresel Hakemlik',
    description:
      'Uluslararası krizlerde hakem rolü savaş yorgunluğunu düşürür ve diplomasiyi güçlendirir.',
  },

  sci_1: {
    name: 'Teknik Üniversiteler & Uygulamalı Fizik Enstitüsü',
    shortTitle: 'Teknik Üniversite',
    description:
      'Modern mühendislik fakülteleri ve laboratuvarlar ulusal araştırma hızını artırır.',
  },
  sci_1b: {
    name: 'Koruyucu Hekimlik, Aşı ve Sıhhiye Hamlesi',
    shortTitle: 'Sıhhiye Hamlesi',
    description:
      'Salgınlarla mücadele ve modern hastaneler nüfus artışını ve sağlıklı kur\'a havuzunu büyütür.',
  },
  sci_2: {
    name: 'Metalurji & Hassas Optik Sanayii',
    shortTitle: 'Metalurji & Optik',
    description:
      'Yerli zırh alaşımları ve mesafe ölçer optikler dış ambargo etkisini yarıya indirir.',
  },
  sci_2b: {
    name: 'Elektromekanik Hesaplama & Balistik Cetveller',
    shortTitle: 'Balistik Hesap',
    description:
      'Topçu ve lojistik hesap makineleri bilimsel araştırma verimini yükseltir.',
  },
  sci_3: {
    name: 'Kriptanaliz Dairesi & Yüksek İrtifa Hava Keşfi',
    shortTitle: 'Kriptanaliz & Keşif',
    description:
      'Şifre çözme makineleri ve stratejik foto-keşif tüm dünya haritası istihbaratını açar.',
  },
  sci_3b: {
    name: 'Mikrodalga Radar & Denizaltı Tespit Ağı',
    shortTitle: 'Mikrodalga Radar',
    description:
      'Kavite magnetronlu suüstü radarları donanma gücünü ve boğaz güvenliğini artırır.',
  },
  sci_4: {
    name: 'Endüstri Mühendisliği & Kalite Kontrol',
    shortTitle: 'Endüstri Mühendisliği',
    description:
      'İstatistiksel kalite kontrol ve iş etüdü fabrika üretim gelirini önemli ölçüde yükseltir.',
  },
  sci_4b: {
    name: 'Yüksek Basınçlı Türbin & Hidroelektrik Santraller',
    shortTitle: 'Hidroelektrik Güç',
    description:
      'Büyük baraj türbinleri ucuz sanayi elektriği sağlayarak üretimi artırır ve maliyeti düşürür.',
  },
  sci_5: {
    name: 'Ulusal Bilimler Akademisi & Havacılık Rüzgâr Tüneli',
    shortTitle: 'Aerodinamik Ar-Ge',
    description:
      'Aerodinamik test merkezleri araştırma ve yüksek sanayi üretimini birlikte hızlandırır.',
  },
  sci_5b: {
    name: 'Vakum Tüplü İlk Elektronik Bilgisayarlar',
    shortTitle: 'Elektronik Hesap',
    description:
      'Kriptoloji ve nükleer fizik hesaplarını binlerce kat hızlandıran elektronik bilgisayarlar.',
  },
  sci_6: {
    name: 'Merkezî Araştırma Kampüsleri & Politeknik Ağı',
    shortTitle: 'Politeknik Ağı',
    description:
      'Ülke çapında kurulan araştırma enstitüleri teknoloji tavanını ve hızını yükseltir.',
  },
  sci_6b: {
    name: 'Jet Motoru Metalurjisi & Isıya Dayanıklı Alaşımlar',
    shortTitle: 'Süper Alaşımlar',
    description:
      'Türbin kanat alaşımları hem havacılık araştırmalarını hem ağır sanayi verimini artırır.',
  },
  sci_7: {
    name: 'Siklotron & Atom Çekirdeği Araştırma Merkezi',
    shortTitle: 'Atom Fiziği',
    description:
      'Parçacık hızlandırıcıları ve teorik fizik kürsüleri maksimum teknoloji tavanını büyütür.',
  },
  sci_7b: {
    name: 'Sentetik Polimerler, Naylon ve İleri Kimya',
    shortTitle: 'Sentetik Kimya',
    description:
      'Paraşüt, yalıtım ve endüstriyel polimer üretimi inşaat maliyetini düşürür, üretimi artırır.',
  },
  sci_8: {
    name: 'İlk Deneysel Nükleer Zincirleme Reaktör',
    shortTitle: 'Nükleer Reaktör',
    description:
      'Kontrollü çekirdek bölünmesi başarısı bilimsel araştırmada yeni bir çağ başlatır.',
  },
  sci_8b: {
    name: 'Penisilin Seri Üretimi & Modern Sahra Cerrahisi',
    shortTitle: 'Penisilin & Tıp',
    description:
      'Antibiyotiklerin seri üretimi kayıpları azaltır, nüfus ve insan gücü artışını hızlandırır.',
  },
  sci_9: {
    name: 'Yüksek İrtifa Roketçiliği & Aerodinamik Bilimi',
    shortTitle: 'Roket Bilimi',
    description:
      'Stratosferik sıvı yakıtlı roket araştırmaları teknoloji tavanını ve araştırma hızını sıçratır.',
  },
  sci_9b: {
    name: 'Uranyum Zenginleştirme & Ağır Su Tesisleri',
    shortTitle: 'Uranyum Tesisleri',
    description:
      'İzotop ayrıştırma kompleksleri atom araştırmalarını ve stratejik caydırıcılığı hızlandırır.',
  },
  sci_10: {
    name: 'Atom Çağı Bilim Akademisi & Elektronik Devrimi',
    shortTitle: 'Atom Çağı Bilimi',
    description:
      'Transistör öncüsü elektronik ve nükleer bilim merkezleri ülkeyi küresel bilim lideri yapar.',
  },
  sci_10b: {
    name: 'Modern Halk Sağlığı & Tıp Fakülteleri Ağı',
    shortTitle: 'Tıp Akademileri',
    description:
      'Yaygın tıp fakülteleri insan gücü toparlanmasını ve bilimsel üretimi destekler.',
  },
  sci_11: {
    name: 'Erken Uydu & Stratosfer Gözlem Programı',
    shortTitle: 'Stratosfer Programı',
    description:
      'Yüksek atmosfer roket sondaları araştırma hızını ve teknoloji tavanını büyütür.',
  },
  sci_11b: {
    name: 'Öngerilmeli Beton & Modern Köprü Mühendisliği',
    shortTitle: 'Modern Mühendislik',
    description:
      'Yeni nesil yapı mühendisliği bina maliyetlerini düşürür ve kale/tahkimat dayanımını artırır.',
  },
  sci_12: {
    name: 'Küresel Bilim Öncülüğü & Nükleer Çağ Zirvesi',
    shortTitle: 'Bilim Öncülüğü',
    description:
      'Dünyanın en seçkin bilim insanlarını toplayan akademiler medeniyet tacını kazandırır.',
  },
  sci_12b: {
    name: 'Evrensel Teknik Eğitim & Araştırma Mirası',
    shortTitle: 'Akademik Miras',
    description:
      'Kuşaktan kuşağa aktarılan mühendislik geleneği kalıcı araştırma ve üretim üstünlüğü sağlar.',
  },
};

export const TECH_TREE_1934: TechDefinition[] = TECH_TREE.map((tech) => {
  const override = WW2_1934_TECH_LABELS[tech.id];
  if (!override) return tech;
  return {
    ...tech,
    name: override.name,
    shortTitle: override.shortTitle,
    description: override.description.trim(),
  };
});
