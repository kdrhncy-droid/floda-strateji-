import { TechDefinition } from '../../types/game';
import { TECH_TREE } from './techTree2026Data';

const SICK_MAN_1876_TECH_LABELS: Record<
  string,
  { name: string; shortTitle: string; description: string }
> = {
  mil_1: {
    name: 'Kuyruktan Dolma Tüfek & Asâkir-i Nizâmiye',
    shortTitle: 'Nizâmiye Tüfeği',
    description:
      'Martini-Henry ve yivli tüfeklerle donatılmış düzenli alaylar ateş gücünü artırır, Nesil II Orduyu açar.',
  },
  mil_1b: {
    name: 'Zırhlı Fırkateyn & Kıyı Mayın Hattı',
    shortTitle: 'Zırhlı Fırkateyn',
    description:
      'Buharlı zırhlı savaş gemileri ve boğaz mayın hatları deniz hakimiyetini güçlendirir.',
  },
  mil_2: {
    name: 'Krupp Çelik Sahra Topçusu & Telgraf Karargâhı',
    shortTitle: 'Krupp Topçusu',
    description:
      'Arka doldurmalı çelik toplar ve sahra telgraf hatları ateş gücünü katlar, Nesil III Orduyu açar.',
  },
  mil_2b: {
    name: 'Toprak Tabya & Plevne Tarzı Siper İstihkâmı',
    shortTitle: 'Plevne Tabyası',
    description:
      'Derinlikli siper ve toprak tabya mühendisliği kuşatmalarda savunma direncini yükseltir.',
  },
  mil_3: {
    name: 'Genelkurmay Seferberliği & Demir Yolu Sevkiyatı',
    shortTitle: 'Demiryolu Sevkiyat',
    description:
      'Buharlı trenlerle hızlı ordu sevkiyatı ve kurmay planlaması Nesil IV Orduyu açar.',
  },
  mil_3b: {
    name: 'Torpidobot Filotillası & Açık Deniz Kruvazörü',
    shortTitle: 'Torpidobot Filosu',
    description:
      'Seri torpidobotlar ve çelik kruvazörler düşman ablukasını kırar.',
  },
  mil_4: {
    name: 'Dumansız Barut & Şarjörlü Mavzer Tüfeği',
    shortTitle: 'Mavzer & Barut',
    description:
      'Yüksek menzilli tekrarlı tüfekler ve makineli tüfek yuvaları Nesil V Orduyu açar.',
  },
  mil_4b: {
    name: 'Askerî İstihkâm Köprücü & İkmal Trenleri',
    shortTitle: 'İkmal Trenleri',
    description:
      'Seyyar fırın, sıhhiye ve ikmal vagonları cephe ikmal limitini büyütür.',
  },
  mil_5: {
    name: 'Seri Ateşli Obüs & Makineli Tüfek Doktrini',
    shortTitle: 'Makineli Doktrin',
    description:
      'Hidrolik geri tepmeli seri toplar ve ağır makineli birlikler vuruş gücünü artırır, bakımı azaltır.',
  },
  mil_5b: {
    name: 'Kuşatma Havanı & Ağır Çelik Kale Topları',
    shortTitle: 'Ağır Çelik Obüs',
    description:
      'Betonarme ve taş tabyaları ezen ağır kuşatma topları taarruz ivmesini yükseltir.',
  },
  mil_6: {
    name: 'Drednot Zırhlısı & Süngülü Hücum Kolordusu',
    shortTitle: 'Drednot & Hücum',
    description:
      'Modern buhar türbinli zırhlılar ve derinlikli hücum kıtaları kara ve denizde üstünlük kurar.',
  },
  mil_6b: {
    name: 'İlk Denizaltı & Deniz Mayın Ağı',
    shortTitle: 'Erken Denizaltı',
    description:
      'Dalgıç denizaltılar ve mayın tarama gemileri boğaz güvenliğini sağlar.',
  },
  mil_7: {
    name: 'Zırhlı Tren, Zırhlı Otomobil & Tayyare Bölüğü',
    shortTitle: 'Tayyare & Zırhlı',
    description:
      'İlk keşif tayyareleri ve zırhlı otomobiller muharebe sahasını değiştirir, Nesil VI Orduyu açar.',
  },
  mil_7b: {
    name: 'Buharlı Nakliye Filosu & Kıyı Çıkarma İstihkâmı',
    shortTitle: 'Çıkarma Filosu',
    description:
      'Büyük nakliye vapurları deniz aşırı sefer ve çıkarma maliyetini düşürür.',
  },
  mil_8: {
    name: 'İlk Muharebe Tankı & Telsizli Topçu Gözetleme',
    shortTitle: 'Erken Tank & Telsiz',
    description:
      'Zırhlı paletli tank öncüleri ve telsizli ateş idaresi Nesil VII Orduyu açar.',
  },
  mil_8b: {
    name: 'Tayyare Savar Bataryası & Projektör Ağı',
    shortTitle: 'Tayyare Savar',
    description:
      'Yüksek irtifa topları ve gece projektörleri başkent hava savunmasını tahkim eder.',
  },
  mil_9: {
    name: 'Mekanize Zırhlı Tugay & Çift Kanat Bomba Filosu',
    shortTitle: 'Mekanize Tugay',
    description:
      'Tam motorize kolordular ve bombardıman filoları stratejik derinlik sağlar.',
  },
  mil_9b: {
    name: 'Okyanus Muharebe Filosu & Süper Drednot',
    shortTitle: 'Süper Drednot',
    description:
      'Ağır kalibreli açık deniz zırhlı filosu kıtalararası güç projeksiyonu kurar.',
  },
  mil_10: {
    name: 'Topyekûn Süper Güç Doktrini & Stratejik Silahlanma',
    shortTitle: 'Stratejik Güç',
    description:
      'En üst düzey sanayi ve stratejik caydırıcılık silahlarını açar; Nesil VIII Orduya ulaşılır.',
  },
  mil_10b: {
    name: 'Müstahkem Mevki & Millî İhtiyat Seferberliği',
    shortTitle: 'Millî İhtiyat',
    description:
      'Yedek redif ve müstahkem hat doktrini savunma gücünü kalıcı olarak büyütür.',
  },
  mil_11: {
    name: 'Hücum Kıtası & Tam Motorize Kolordu',
    shortTitle: 'Motorize Kolordu',
    description:
      'Zırhlı taşıyıcılar ve ateş desteğiyle kuşatma hızını artırır.',
  },
  mil_11b: {
    name: 'Sahra Demiryolu & Hızlı Süvari Kolordusu',
    shortTitle: 'Hızlı Sevkiyat',
    description:
      'Dar hatlı sahra trenleri orduların yürüyüş hızını artırır ve ikmal kaybını azaltır.',
  },
  mil_12: {
    name: 'İmparatorluk Erkân-ı Harbiye Zirvesi',
    shortTitle: 'Erkân-ı Harbiye',
    description:
      'Kusursuz kurmay yönetimi ordu kapasitesini ve muharebe etkinliğini zirveye taşır.',
  },
  mil_12b: {
    name: 'Sınır Boyu Kale & Yedek Redif Depoları',
    shortTitle: 'Redif Depoları',
    description:
      'Ulusal seferberlik tavanını ve savunma direncini kalıcı olarak güçlendirir.',
  },

  eco_1: {
    name: 'Memleket Sandıkları & Millî Bankacılık',
    shortTitle: 'Millî Bankacılık',
    description:
      'Ziraat ve kredi sandıkları çiftçiyi ve hazineyi tefeci baskısından kurtarır.',
  },
  eco_1b: {
    name: 'Buharlı Harman Makinesi & Pamuk Ziraati',
    shortTitle: 'Modern Ziraat',
    description:
      'Makineli tarım ve sulama kanalları kırsal refahı ve insan gücü artışını besler.',
  },
  eco_2: {
    name: 'Buhar Makinesi, Çelik Dökümhane & Kömür Ocakları',
    shortTitle: 'Buhar & Çelik',
    description:
      'Zonguldak ve Ruhr benzeri kömür-demir havzaları imalat ve fabrika üretimini büyütür.',
  },
  eco_2b: {
    name: 'Maden Nizamnamesi & Demir-Krom İhracatı',
    shortTitle: 'Maden Havzaları',
    description:
      'Stratejik madenlerin devlet eliyle işletilmesi üretimi artırır, inşaat maliyetini düşürür.',
  },
  eco_3: {
    name: 'Anadolu-Bağdat & Trans-Kıta Şimendifer Hattı',
    shortTitle: 'Şimendifer Ağı',
    description:
      'Büyük demiryolu hatları tarım ve sanayi ürünlerini limanlara bağlayarak iç ticareti canlandırır.',
  },
  eco_3b: {
    name: 'Düyûn Reformu & Kaime-Altın Dengesi',
    shortTitle: 'Mali İslahat',
    description:
      'Dış borçların yapılandırılması ve mali denetim enflasyonu aşağı çeker.',
  },
  eco_4: {
    name: 'Bessemer Çelik Fırını & Buharlı Dokuma Fabrikaları',
    shortTitle: 'Çelik & Tekstil',
    description:
      'Seri çelik ve tekstil üretimi şehirlerin vergi matrahını ve refahını genişletir.',
  },
  eco_4b: {
    name: 'Şose Karayolları & Telgraf Posta Şebekesi',
    shortTitle: 'Telgraf & Şose',
    description:
      'Düzenli telgraf ve şose ağları ticaret hızını ve cephe ikmal kapasitesini artırır.',
  },
  eco_5: {
    name: 'Buharlı Ticaret Vapur Kumpanyaları & Rıhtımlar',
    shortTitle: 'Vapur Kumpanyası',
    description:
      'Şirket-i Hayriye benzeri denizcilik kumpanyaları boğaz ve deniz ticaretini büyütür.',
  },
  eco_5b: {
    name: 'Altın Sikke Standardı & Hazine Kontrolü',
    shortTitle: 'Altın Standardı',
    description:
      'Sağlam altın karşılığı para sistemi enflasyonu frenler, vergi verimini artırır.',
  },
  eco_6: {
    name: 'Ağır Makine İmalatı & Tophane Fabrikaları',
    shortTitle: 'Ağır İmalat',
    description:
      'Lokomotif, buhar kazanı ve top döküm fabrikaları ulusal üretimi sıçratır.',
  },
  eco_6b: {
    name: 'Süveyş & Cihan Deniz Ticaret İmtiyazları',
    shortTitle: 'Deniz İmtiyazları',
    description:
      'Uluslararası ticaret anlaşmaları liman gelirlerini artırır ve borç yükünü hafifletir.',
  },
  eco_7: {
    name: 'Petrol Kuyuları, Gazyağı & Kimya Sanayii',
    shortTitle: 'Erken Petrol & Kimya',
    description:
      'Bakü-Musul petrol arama hamlesi ve kimya tesisleri sanayi çarklarını hızlandırır.',
  },
  eco_7b: {
    name: 'Gümrük Tarifesi Bağımsızlığı & Kapitülasyon İlgası',
    shortTitle: 'Gümrük Bağımsızlığı',
    description:
      'Yerli tüccarı koruyan gümrük duvarları dış ticareti ve hazine gelirini büyütür.',
  },
  eco_8: {
    name: 'Elektrik Santralleri, Tramvay & Aydınlatma',
    shortTitle: 'Elektrik Çağı',
    description:
      'Şehir elektrik şebekeleri ve telgraf santralleri üretim gelirini zirveye taşır.',
  },
  eco_8b: {
    name: 'Modern Liman Vinçleri & Antrepo İskeleleri',
    shortTitle: 'Modern Rıhtımlar',
    description:
      'Derin rıhtımlar buharlı yük gemilerinin hacmini büyütür.',
  },
  eco_9: {
    name: 'İçten Yanmalı Motor & Otomotiv İmalathanesi',
    shortTitle: 'Motor Sanayii',
    description:
      'Dizel ve benzinli motor atölyeleri yüksek katma değerli üretim başlatır.',
  },
  eco_9b: {
    name: 'Millî İtibar Bankası & Sanayi Kredisi',
    shortTitle: 'İtibar Bankası',
    description:
      'Yerli sermaye bankacılığı yabancı borç bağımlılığını sona erdirir.',
  },
  eco_10: {
    name: 'İkinci Sanayi Devrimi & Tam Çelikleşmiş Ekonomi',
    shortTitle: 'Sanayi Devrimi',
    description:
      'Kimya, elektrik ve çelik entegrasyonu devlet ekonomisini küresel güç seviyesine çıkarır.',
  },
  eco_10b: {
    name: 'Kıtalararası Şimendifer & Posta Birliği',
    shortTitle: 'Şimendifer Birliği',
    description:
      'Demiryolu gümrük birliği ticareti büyütür ve enflasyonu kalıcı olarak bastırır.',
  },
  eco_11: {
    name: 'Hidroelektrik Barajlar & Ağır Metalurji',
    shortTitle: 'Ağır Metalurji',
    description:
      'Yüksek kapasiteli enerji tesisleri fabrika verimini kalıcı olarak artırır.',
  },
  eco_11b: {
    name: 'Petrol Boru Hatları & Demiryolu Tankerleri',
    shortTitle: 'Enerji Nakli',
    description:
      'Kesintisiz kömür ve petrol nakliyesi ticaret gelirini büyütür.',
  },
  eco_12: {
    name: 'Cihan İktisadı & Altın Çağ Sanayisi',
    shortTitle: 'Altın Çağ İktisadı',
    description:
      'Dünyanın sayılı sanayi merkezlerinden biri olarak hazineyi rakipsiz kılar.',
  },
  eco_12b: {
    name: 'Tam Borçsuzluk & Mali İstikrar',
    shortTitle: 'Mali İstikrar',
    description:
      'Düyûn-ı Umûmiye mirası tamamen tasfiye edilir, para istikrarı sağlanır.',
  },

  adm_1: {
    name: 'Vilâyet Nizamnâmesi & Meclis-i İdare Reformu',
    shortTitle: 'Vilâyet Reformu',
    description:
      'Taşra idaresinde yerel meclisler ve mülki disiplin eyalet huzursuzluğunu azaltır.',
  },
  adm_1b: {
    name: 'Arazi Kanunnâmesi & Tapu Kadastro',
    shortTitle: 'Arazi & Tapu',
    description:
      'Düzenli tapu ve vergi tahriri hem huzursuzluğu hem inşaat maliyetini azaltır.',
  },
  adm_2: {
    name: 'Hariciye Nezâreti & Büyük Güçler Dengesi',
    shortTitle: 'Hariciye Dengesi',
    description:
      'Sefaret diplomasisi ve denge siyaseti fetihlerin uluslararası tepkisini (AE) yumuşatır.',
  },
  adm_2b: {
    name: 'Berlin-Paris Kongre Diplomasisi',
    shortTitle: 'Kongre Diplomasisi',
    description:
      'Çok taraflı anlaşmalar diplomatik ittifakları kolaylaştırır ve agresifliği düşürür.',
  },
  adm_3: {
    name: 'Redif, Müstahfaz & Umumî Kura Nizâmı',
    shortTitle: 'Kura & Redif',
    description:
      'Düzenli askerlik şubeleri ve yedek redif teşkilatı insan gücü havuzunu büyütür.',
  },
  adm_3b: {
    name: 'Belediyecilik Kanunu & Nafıa İmarı',
    shortTitle: 'Nafıa İmarı',
    description:
      'Şehir belediyeleri ve bayındırlık dairesi inşaat sürelerini kısaltır.',
  },
  adm_4: {
    name: 'Eyalet-i Mümtaze & Vasal İdaresi Islahı',
    shortTitle: 'Mümtaze İdaresi',
    description:
      'Özerk vilayet ve vasallarla kurulan mali-askeri bağlar haraç ve ikmali artırır.',
  },
  adm_4b: {
    name: 'Yıldız İstihbarat & Jandarmanın Modernizasyonu',
    shortTitle: 'Jandarma & İstihbarat',
    description:
      'Telgraflı iç güvenlik ve jandarma teşkilatı asayişi ve seferberlik kapasitesini artırır.',
  },
  adm_5: {
    name: 'Kânûn-ı Esâsî & Meşrutî Yurttaşlık Hukuku',
    shortTitle: 'Kânûn-ı Esâsî',
    description:
      'Anayasal eşitlik ve ortak vatandaşlık ilkesi tüm eyaletlerde bütünleşmeyi hızlandırır.',
  },
  adm_5b: {
    name: 'Büyük Devletlerle Savunma İttifakları',
    shortTitle: 'İttifak Diplomasisi',
    description:
      'Güvenlik paktları bağlı devletlerin sadakatini ve haraç gelirini artırır.',
  },
  adm_6: {
    name: 'Merkezî Kabine & Bâb-ı Âli Reformu',
    shortTitle: 'Bâb-ı Âli Reformu',
    description:
      'Modern nezaret teşkilatı idari bütünleşmeyi ve iç istikrarı güçlendirir.',
  },
  adm_6b: {
    name: 'Düvel-i Muazzama Garantörlük Paktları',
    shortTitle: 'Garantörlük',
    description:
      'Büyük devlet garantörlükleri agresif genişleme baskısını düşürür.',
  },
  adm_7: {
    name: 'İstatistik Müdüriyeti & Modern Arşiv',
    shortTitle: 'Devlet Arşivi',
    description:
      'Merkezî nüfus ve bütçe kayıtları idari bütünleşme verimini yükseltir.',
  },
  adm_7b: {
    name: 'Lahey Konferansları & Uluslararası Tahkim',
    shortTitle: 'Tahkim Diplomasisi',
    description:
      'Uluslararası konferans diplomasisi elçi kapasitesini artırır ve AE cezasını düşürür.',
  },
  adm_8: {
    name: 'Maarif-i Umûmiye & Topyekûn Yurttaş Seferberliği',
    shortTitle: 'Umûmi Seferberlik',
    description:
      'Yaygın eğitim ve yurttaş bilinci insan gücünü büyütür, savaş yorgunluğunu azaltır.',
  },
  adm_8b: {
    name: 'Matbuat Nezâreti & Telgraf Ajansı',
    shortTitle: 'Matbuat & Ajans',
    description:
      'Günlük gazeteler ve devlet ajansı ulusal prestiji ve bağlı devlet sadakatini güçlendirir.',
  },
  adm_9: {
    name: 'İkinci Meşrutiyet & Parlamenter Reform',
    shortTitle: 'Parlamenter Reform',
    description:
      'Kapsamlı anayasal idare yeni kazanılan eyaletlerin hızla kaynaşmasını sağlar.',
  },
  adm_9b: {
    name: 'Cihan Barış Konferansı Diplomasisi',
    shortTitle: 'Barış Konferansı',
    description:
      'Uluslararası meşruiyet savaş yorgunluğunu ve AE birikimini hafifletir.',
  },
  adm_10: {
    name: 'Mülkiye Mektebi & Liyakat Bürokrasisi',
    shortTitle: 'Mülkiye Bürokrasisi',
    description:
      'Profesyonel kaymakam ve valiler idari masrafları kısar, asimilasyonu hızlandırır.',
  },
  adm_10b: {
    name: 'Daimi Sefaret & İttifak Blokları',
    shortTitle: 'İttifak Blokları',
    description:
      'Kalıcı sefaret ağları diplomatik nüfuzu artırır.',
  },
  adm_11: {
    name: 'Vilayet İmar & Kalkınma Müfettişlikleri',
    shortTitle: 'İmar Müfettişliği',
    description:
      'Taşra yatırımlarının yerinde denetimi idari yükü azaltır.',
  },
  adm_11b: {
    name: 'Kültürel Diplomasi & Küresel İtibar',
    shortTitle: 'Kültür Diplomasisi',
    description:
      'Uluslararası sergiler ve akademi bağları prestiji yükseltir.',
  },
  adm_12: {
    name: 'Sarsılmaz İmparatorluk Hukuku & Tam Bütünleşme',
    shortTitle: 'Tam Bütünleşme',
    description:
      'Tüm memlekette eşit kanun hakimiyeti iç barışı kalıcılaştırır.',
  },
  adm_12b: {
    name: 'Düvel-i Muazzama Hakemliği',
    shortTitle: 'Cihan Hakemliği',
    description:
      'Büyük krizlerde hakem konumu diplomasiyi zirveye taşır.',
  },

  sci_1: {
    name: 'Maarif-i Umûmiye Nizamnâmesi & Rüştiyeler',
    shortTitle: 'Maarif Reformu',
    description:
      'Modern rüştiye, idadi ve mühendishaneler ulusal araştırma hızını artırır.',
  },
  sci_1b: {
    name: 'Mekteb-i Tıbbiye, Karantina & Çiçek Aşısı',
    shortTitle: 'Tıbbiye & Aşı',
    description:
      'Modern sıhhiye ve aşı kampanyaları nüfus artışını ve sağlıklı insan gücünü büyütür.',
  },
  sci_2: {
    name: 'Mühendishâne-i Berrî-i Hümâyun & Metalurji',
    shortTitle: 'Mühendishâne',
    description:
      'Yerli demir-çelik ve top mühendisliği dış silah bağımlılığını ve ambargo etkisini azaltır.',
  },
  sci_2b: {
    name: 'Rasathane-i Âmire & Harita Dairesi',
    shortTitle: 'Rasathane & Harita',
    description:
      'Modern meteoroloji ve topografik haritalama bilimsel verimi yükseltir.',
  },
  sci_3: {
    name: 'Telgraf Teknolojisi & Kriptolu Şifre Kalemi',
    shortTitle: 'Telgraf & Şifre',
    description:
      'Kıtalararası telgraf hatları ve şifre dairesi dünya haritası istihbaratını açar.',
  },
  sci_3b: {
    name: 'Buharlı Hidrografi & Deniz Feneri Ağı',
    shortTitle: 'Deniz Bilimi',
    description:
      'Modern deniz haritaları ve kıyı gözetimi donanma gücünü artırır.',
  },
  sci_4: {
    name: 'Darülfünun Fen Fakültesi & Kimya Laboratuvarı',
    shortTitle: 'Darülfünun Fen',
    description:
      'Üniversite laboratuvarları sanayi kimyası ve fabrika üretim gelirini yükseltir.',
  },
  sci_4b: {
    name: 'Yüksek Basınçlı Buhar Türbini & Termodinamik',
    shortTitle: 'Buhar Türbini',
    description:
      'Yüksek verimli türbinler hem fabrikaları hem zırhlı gemileri hızlandırır.',
  },
  sci_5: {
    name: 'Ulusal Bilim Akademisi & Elektromanyetizma',
    shortTitle: 'Elektromanyetizma',
    description:
      'Dinamo ve elektrik araştırmaları bilimsel ilerlemeyi ve sanayiyi hızlandırır.',
  },
  sci_5b: {
    name: 'Mekanik Hesap Makinesi & İstatistik Tablosu',
    shortTitle: 'Mekanik Hesap',
    description:
      'Balistik ve mali hesap makineleri araştırma verimini yükseltir.',
  },
  sci_6: {
    name: 'Yüksek Mühendis Mektepleri & Politeknik Ağı',
    shortTitle: 'Politeknik Mektep',
    description:
      'Ülke genelindeki teknik enstitüler maksimum teknoloji tavanını büyütür.',
  },
  sci_6b: {
    name: 'Krupp & Nikel-Çelik Zırh Alaşımları',
    shortTitle: 'Zırh Alaşımları',
    description:
      'İleri çelik alaşımları hem ağır sanayiyi hem zırh teknolojisini güçlendirir.',
  },
  sci_7: {
    name: 'Telsiz Telgraf (Marconi) & Radyo Fiziği',
    shortTitle: 'Telsiz Telgraf',
    description:
      'Kablosuz iletişim ve fizik kürsüleri maksimum teknoloji tavanını yükseltir.',
  },
  sci_7b: {
    name: 'Endüstriyel Azot, Dinamit & İleri Kimya',
    shortTitle: 'İleri Kimya',
    description:
      'Modern patlayıcı, gübre ve kimya sanayisi üretimi artırır, inşaat maliyetini düşürür.',
  },
  sci_8: {
    name: 'İlk Havacılık Araştırmaları & Radyoaktif Fizik',
    shortTitle: 'Havacılık & Fizik',
    description:
      'Aerodinamik testler ve modern fizik deneyleri yeni bir bilimsel çağ başlatır.',
  },
  sci_8b: {
    name: 'Antiseptik Cerrahi & Hilâl-i Ahmer Hastaneleri',
    shortTitle: 'Modern Cerrahi',
    description:
      'Steril sahra cerrahisi cephe kayıplarını azaltır, nüfus artışını hızlandırır.',
  },
  sci_9: {
    name: 'Stratosfer Fiziği & Sıvı Yakıt Öncüleri',
    shortTitle: 'İleri Fizik',
    description:
      'Yüksek irtifa roket ve motor deneyleri araştırma hızını sıçratır.',
  },
  sci_9b: {
    name: 'Radyokimya & Stratejik Maden Rafinerisi',
    shortTitle: 'Radyokimya',
    description:
      'Nadir element araştırmaları ileri teknoloji kapasitesini büyütür.',
  },
  sci_10: {
    name: 'Modern Bilim Akademisi & Elektronik Çağı',
    shortTitle: 'Elektronik Öncüsü',
    description:
      'Vakum tüplü cihazlar ve ileri fizik laboratuvarları ülkeyi bilim lideri yapar.',
  },
  sci_10b: {
    name: 'Hıfzıssıhha Enstitüsü & Millî Tıp Fakülteleri',
    shortTitle: 'Hıfzıssıhha',
    description:
      'Koruyucu hekimlik enstitüleri insan gücü toparlanmasını destekler.',
  },
  sci_11: {
    name: 'Yüksek Atmosfer & Erken Radar Fiziği',
    shortTitle: 'Erken Radar Fiziği',
    description:
      'Elektromanyetik dalga araştırmaları teknoloji tavanını büyütür.',
  },
  sci_11b: {
    name: 'Çelik Kafes Köprüler & Betonarme Mühendisliği',
    shortTitle: 'Çelik Mühendisliği',
    description:
      'Modern köprü ve tahkimat mühendisliği inşaat maliyetini düşürür.',
  },
  sci_12: {
    name: 'Cihanşümul İlim Akademisi & Teknoloji Zirvesi',
    shortTitle: 'İlim Zirvesi',
    description:
      'Dünyanın seçkin âlim ve mühendislerini toplayarak medeniyet tacını kazandırır.',
  },
  sci_12b: {
    name: 'Evrensel Maarif & Mühendislik Mirası',
    shortTitle: 'Maarif Mirası',
    description:
      'Kuşaktan kuşağa aktarılan teknik eğitim geleneği kalıcı üstünlük sağlar.',
  },
};

export const TECH_TREE_1876: TechDefinition[] = TECH_TREE.map((tech) => {
  const override = SICK_MAN_1876_TECH_LABELS[tech.id];
  if (!override) return tech;
  return {
    ...tech,
    name: override.name,
    shortTitle: override.shortTitle,
    description: override.description.trim(),
  };
});
