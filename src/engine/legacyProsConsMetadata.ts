import type { CivilizationLegacyId } from '../types/game';

export interface LegacyProsConsEntry {
  pros: string[];
  cons: string[];
  strategicNote: string;
}

export const LEGACY_PROS_CONS_MAP: Record<CivilizationLegacyId, LegacyProsConsEntry> = {
  EFFICIENT_INFRASTRUCTURE: {
    pros: [
      'Tüm eyaletlerde bina inşaat süresini kademe başına %8 kısaltır (-%40\'a kadar).',
      'İnşaat altın maliyetini her kademede %5 düşürür (-%25\'e kadar).',
    ],
    cons: [
      'Doğrudan hazine geliri veya ordu vuruş gücü sağlamaz; faydadan yararlanmak için yüksek inşaat bütçesi gerekir.',
      'Üst kademelerde (Sv.3+) 1300–2500 Miras puanı tüketerek askerî/diplomatik mirasları geciktirir.',
    ],
    strategicNote: 'Geniş çaplı sanayileşme ve hızlı kale/kışla ağı kurmak isteyen büyük ülkeler için idealdir.',
  },
  EFFICIENT_TAXATION: {
    pros: [
      'Ulusal vergi verimini %4 ile %24 arasında doğrudan artırır.',
      'Eyalet ekonomisi yatırım maliyetini %6–%30 aralığında düşürür.',
    ],
    cons: [
      'Vergiye dayalı büyüme sağlar; dış ticaret ve bilim hızında doğrudan artış vermez.',
      'Askerî seferler sırasında cephe gücü veya ikmal hızı kazandırmaz.',
    ],
    strategicNote: 'Kalabalık eyaletlerde nakit akışını hızla büyütmek ve eyalet yatırım maliyetini kırmak için önceliklidir.',
  },
  UNIFIED_BUREAUCRACY: {
    pros: [
      'Yeni fethedilen topraklarda asimilasyon hızını %10–%58 artırır.',
      'Eyalet huzursuzluğu tırmanışını %8–%40 oranında bastırır.',
    ],
    cons: [
      'Barış dönemindeki küçük, homojen devletlerde getirisi sınırlıdır.',
      'Ekonomi veya askerî üretim katsayılarını doğrudan yükseltmez.',
    ],
    strategicNote: 'Hızlı fetih yapan imparatorluklarda isyan riskini ve entegrasyon süresini azaltır.',
  },
  IMPERIAL_PROSPERITY: {
    pros: [
      'Aylık Medeniyet Mirası üretimini %2–%14 oranında çarpanla büyütür.',
      'Günlük ulusal istikrar toparlanmasına +0.03 ile +0.20 arası kalıcı katkı verir.',
    ],
    cons: [
      'Başlangıç maliyeti yüksektir (185+ Miras); kısa vadede somut altın veya asker katkısı sunmaz.',
      'Yatırımın kendini amorti etmesi için uzun soluklu oyun gerekir.',
    ],
    strategicNote: 'Uzun vadede daha fazla miras kademesi açmak için erken/orta oyunda bileşik getiri sağlar.',
  },
  ENERGY_SOVEREIGNTY: {
    pros: [
      'Eşzamanlı inşaat şantiye sayısını +1 ve +2 kademede artırır.',
      'İnşaat süresine ek %3–%10 hızlandırma uygular.',
    ],
    cons: [
      'Yüksek hazine nakdi olmayan devletlerde boş kalan şantiye slotları gelir getirmez.',
      'İlk ve 3. kademelerde şantiye artışı vermeden önce yalnızca süre indirimi sunar.',
    ],
    strategicNote: 'Çok sayıda eyaleti aynı anda geliştirmek isteyen zengin orta/büyük güçler için kilit öneme sahiptir.',
  },
  GOVERNORATE_CHARTERS: {
    pros: [
      'Asimilasyon hızını %8–%42 artırır ve huzursuzluk artışını %5–%26 düşürür.',
      'Sv.2\'den itibaren günlük istikrar toparlanmasını destekler (+0.04..+0.14).',
    ],
    cons: [
      'Yerel valilik imtiyazları merkezî vergi verimini %1 ile %5 arasında azaltır.',
      'Vergi gelirine sıkı bağlı küçük devletlerde bütçeyi zorlayabilir.',
    ],
    strategicNote: 'Çok kültürlü ve sık savaşan ülkelerde vergi payından feragat ederek iç barışı güvenceye alır.',
  },
  INNOVATION_HUBS: {
    pros: [
      'Aylık bilim puanını (+4..+30) ve teknoloji araştırma hızını (%4..%24) yükseltir.',
      'Bilim puanı birikim tavanını +8 ile +52 puan arasında genişletir.',
    ],
    cons: [
      'Kısa vadeli krizlerde askeri veya mali savunma sağlamaz.',
      'Yüksek seviye teknolojiler öne çekildikçe çağ dışı maliyeti daha erken hissedilebilir.',
    ],
    strategicNote: 'Teknolojik üstünlükle modern birliklere ve ileri binalara erken geçmek isteyenler için temel taştır.',
  },
  MERCHANT_COUNCIL: {
    pros: [
      'Hem sanayi üretimini hem dış ticaret verimini %4–%24 oranında güçlendirir.',
      'Ekonomik yaptırım ve vergi kısıtı olmadan gelir tabanını genişletir.',
    ],
    cons: [
      'Bilim veya nüfus büyümesine ek çarpan vermez.',
      'Savaş zamanı ticaret yolları kesilirse getirinin bir kısmı baskılanır.',
    ],
    strategicNote: 'İmalat ve ticaret merkezi şehirleri güçlü olan devletler için en istikrarlı gelir mirasıdır.',
  },
  AGRICULTURAL_REVOLUTION: {
    pros: [
      'Eyalet nüfus artış hızını %12–%75 oranında katlar.',
      'Kırsal vergi tabanına ek %2–%12 vergi verimi ekler.',
    ],
    cons: [
      'Nüfus artışının insan gücü ve GSYH\'ye dönüşmesi zaman alır; anlık savaş bonusu yoktur.',
      'İmar veya ordu bakım giderlerini düşürmez.',
    ],
    strategicNote: 'Orta ve uzun vadede insan gücü havuzunu ve eyalet ekonomisini büyütmek için idealdir.',
  },
  ECONOMIC_BOOM: {
    pros: [
      'Üretim ve ticaret gelirine %3–%20 ek katkı sağlar.',
      'Kronik enflasyonu her gün düzenli olarak düşürür (+0.015..+0.100).',
    ],
    cons: [
      'Kademe maliyetleri en pahalı gruptadır (200 / 600 / 1500 Miras).',
      'Enflasyonu düşük seyreden barışçıl ülkelerde sönüm avantajı sınırlı hissedilir.',
    ],
    strategicNote: 'Yüksek harcama ve savaş tahvili sonrası enflasyonu kontrol altına alırken üretimi büyütür.',
  },
  INDUSTRIAL_SYNERGY: {
    pros: [
      'Ülke genelindeki bina bakım maliyetlerini %6–%32 oranında düşürür.',
      'Üretim ve araştırma hızına eşzamanlı %3–%19 bonus ekler.',
    ],
    cons: [
      'Az sayıda binası olan ülkelerde bakım indirimi küçük rakamlarda kalır.',
      'Vergi oranına veya askerî morallere doğrudan dokunmaz.',
    ],
    strategicNote: 'Her şehirde gelişmiş fabrika, üniversite ve banka kuran ileri sanayi devletlerinde altın tasarrufu sağlar.',
  },
  MARITIME_CHARTERS: {
    pros: [
      'Vergi ile üretim/ticaret verimini %3–%18 artırır ve ekonomi yatırım maliyetini %3–%15 düşürür.',
      'Deniz ticareti ve liman gelirlerini destekler.',
    ],
    cons: [
      'Gümrük teşkilatı gideri olarak bina bakım maliyetini %2–%8 artırır.',
      'Altyapısı zayıf, az binalı tarım devletlerinde bakım artışı kârı dengeleyebilir.',
    ],
    strategicNote: 'Bina bakımını azaltan sanayi mirası veya yüksek vergi tabanıyla eşleştirildiğinde çok kârlıdır.',
  },
  CENTRALIZED_COMMAND: {
    pros: [
      'İnsan gücü yenilenme hızını %6–%30 artırır.',
      'Aktif ordu bakım giderlerini %4–%20 oranında ucuzlatır.',
    ],
    cons: [
      'Doğrudan muharebe vuruş gücü veya kuşatma hızı eklemez.',
      'Küçük düzenli ordu besleyen ülkelerde bakım tasarrufu düşük kalır.',
    ],
    strategicNote: 'Büyük daimi ordular besleyen ve uzun yıpratma savaşlarına giren devletler için hazineyi kurtarır.',
  },
  IMPERIAL_DOCTRINE: {
    pros: [
      'Ordu muharebe disiplinini %3–%18 artırır.',
      'Kale kuşatma hızını %7–%40 oranında hızlandırır.',
    ],
    cons: [
      'Ordu bakımını ve insan gücü maliyetini azaltmaz.',
      'Ekonomi veya diplomaside hiçbir yan fayda sunmaz.',
    ],
    strategicNote: 'Müstahkem hatları hızla yarmak ve eşit ordulara karşı disiplin farkı koymak için seçilir.',
  },
  VETERAN_GENERALS: {
    pros: [
      'Ordunun doğrudan taarruz gücünü (%3–%18) ve savunma direncini (%2–%15) yükseltir.',
      'Tüm cephelerde anında muharebe avantajı verir.',
    ],
    cons: [
      'Asker basım maliyetini veya insan gücü yenilenmesini etkilemez.',
      'Barış dönemlerinde ekonomik kalkınmaya katkısı sıfırdır.',
    ],
    strategicNote: 'Sıcak savaş tehdidi altındayken muharebe skorunu doğrudan lehine çevirmenin en net yoludur.',
  },
  ARMY_TRADITION: {
    pros: [
      'Toplam insan gücü tavanını %6–%42 genişletir.',
      'Yeni birlik eğitim maliyetini %5–%25 oranında düşürür.',
    ],
    cons: [
      'Başlangıç Miras maliyeti yüksektir (200 / 600 / 1500).',
      'İnsan gücü yenilenme hızını tek başına artırmaz; yalnızca havuzu büyütür ve basımı ucuzlatır.',
    ],
    strategicNote: 'Savaş öncesi hızla büyük ihtiyat ordusu kurmak isteyen devletler için vazgeçilmezdir.',
  },
  ELITE_CORPS_TRADITION: {
    pros: [
      'Muharebe zayiatlarını %4–%20 azaltarak asker ömrünü uzatır.',
      'Savunma (%2–%14) ve taarruza (%2–%13) dengeli katkı sağlar.',
    ],
    cons: [
      'Kademe maliyetleri ortalamanın biraz üzerindedir (185 / 560 / 1425).',
      'Kuşatma hızı veya insan gücü tavanı bonusu içermez.',
    ],
    strategicNote: 'Nüfusu kısıtlı ama nitelikli orduyla ağır kayıplardan kaçınmak isteyen ülkeler için birebirdir.',
  },
  FORTRESS_ENGINEERING: {
    pros: [
      'Savunma gücünü %3–%17, disiplini %2–%11 ve kuşatma hızını %4–%24 artırır.',
      'Sınır savunması ve kale harplerinde çok yönlü dayanıklılık verir.',
    ],
    cons: [
      'Ağır istihkâm donanımı nedeniyle asker basım maliyetini %2–%8 artırır.',
      'Hızlı taarruz doktrininde bütçe yükü oluşturabilir.',
    ],
    strategicNote: 'Savunma derinliği ve hızlı kuşatma isteyen ülkeler için güçlü bir askerî takastır.',
  },
  CONQUEST_CLAIMS: {
    pros: [
      'Barış masasında eyalet savaş skoru bedelini %6–%30 düşürür.',
      'Fetihlerden doğan agresif genişleme (AE) puanını %5–%25 azaltır.',
    ],
    cons: [
      'Kademe başına en yüksek Miras maliyetlerinden birine sahiptir (200+).',
      'Barışçı diplomasi veya savunma savaşlarında pasif kalır.',
    ],
    strategicNote: 'Tek savaşta daha fazla toprak almak ve koalisyon eşiğinin altında kalmak için kilit önemdedir.',
  },
  DIPLOMATIC_CORPS: {
    pros: [
      'Günlük diplomasi puanını +0.25 ile +1.70 arasında artırır.',
      'Diplomatik teklif kabul oranını (%3–%18) ve antlaşma kotalarını yükseltir.',
    ],
    cons: [
      'Askerî veya sınai üretim bonusu sağlamaz.',
      'İttifak kurmaya kapalı yalnız kurt stratejilerinde değeri düşer.',
    ],
    strategicNote: 'Sürekli ittifak, vasal ve ticaret anlaşması kuran aktif dış politika devletleri içindir.',
  },
  ALLIANCE_HEGEMONY: {
    pros: [
      'İttifak kotasını +4\'e, ticaret paktı kotasını +4\'e kadar artırır.',
      'Teklif kabul şansına %2–%12 ek destek verir.',
    ],
    cons: [
      'Günlük diplomasi puanı üretmez; yalnızca pakt kotalarını açar.',
      'Küçük diplomasi puanı havuzuyla yeni ittifakları doldurmak zorlaşabilir.',
    ],
    strategicNote: 'Geniş bir koalisyon veya vasal/ittifak ağı yönetmek isteyen büyük güçler için uygundur.',
  },
  DIPLOMATIC_DETENTE: {
    pros: [
      'Biriken agresif genişleme (AE) puanının erime hızını %12–%78 artırır.',
      'Aylık Medeniyet Mirasını %2–%10 oranında güçlendirir.',
    ],
    cons: [
      'Yeni fetihlerde üretilen ilk AE miktarını değil, zamanla sönümünü hızlandırır.',
      'Askerî kapasite veya vergi gelirine doğrudan katkı vermez.',
    ],
    strategicNote: 'Arka arkaya savaş açtıktan sonra dünya koalisyonunu yatıştırmak için hayat kurtarır.',
  },
  CULTURAL_SOFT_POWER: {
    pros: [
      'Aylık Medeniyet Mirasını %4–%24 artırır ve günlük diplomasi puanı (+0.20..+1.25) ekler.',
      'Ülke içi huzursuzluk tırmanışını %6–%28 düşürür.',
    ],
    cons: [
      'İttifak kotası veya barış skoru indirimi gibi sert diplomatik avantajlar sunmaz.',
      'Savaşta doğrudan cephe desteği sağlamaz.',
    ],
    strategicNote: 'Hem mirası büyütmek hem de iç düzenle diplomasi puanını beslemek isteyen dengeli ülkeler içindir.',
  },
  CHANCERY_NETWORK: {
    pros: [
      'Günlük DP (+0.20..+1.20), kabul oranı (%2–%14) ve AE sönümünü (%8–%44) bir arada artırır.',
      'Elçilik diplomasisini her cephede esnek kılar.',
    ],
    cons: [
      'Yurt dışı elçilik ağı nedeniyle bina bakım giderlerini %1–%5 artırır.',
      'Askerî birlik maliyeti veya üretim üzerinde olumlu etkisi yoktur.',
    ],
    strategicNote: 'Küçük bir bakım payı karşılığında diplomatik erişim ve hızlı AE temizliği sunar.',
  },
  STRATEGIC_OIL_RESERVES: {
    pros: [
      'Maksimum petrol depolama kapasitesini %15–%95 ve kademe başına +50 birim artırır.',
      'Tank ve donanma seferberliği ile petrol ithalatı için geniş stratejik rezerv alanı açar.',
    ],
    cons: [
      'Tek başına yeni petrol üretimi sağlamaz; yalnızca depolama tavanını büyütür.',
      'Yüksek kademeler (Sv.3+) 1320–2500 Miras puanı gerektirir.',
    ],
    strategicNote: 'Petrol ticareti yapan, zırhlı veya deniz gücü hedefleyen devletler için kritik bir altyapı mirasıdır.',
  },
};
