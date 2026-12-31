import { GameModeId } from '../types/game';

export type StarterDifficultyTier = 'EASY' | 'MEDIUM' | 'HARD';

export interface RecommendedStarterNation {
  nationId: string;
  tier: StarterDifficultyTier;
  tierLabelTr: string;
  tierLabelEn: string;
  playstyleTr: string;
  playstyleEn: string;
  pitchTr: string;
  pitchEn: string;
}

export const RECOMMENDED_STARTER_NATIONS_BY_MODE: Record<
  GameModeId,
  readonly RecommendedStarterNation[]
> = {
  EMPIRES_1440: [
    {
      nationId: '792',
      tier: 'EASY',
      tierLabelTr: 'Kolay',
      tierLabelEn: 'Easy',
      playstyleTr: 'Hızlı Fetih',
      playstyleEn: 'Rapid Expansion',
      pitchTr:
        'Güçlü ordu ve merkezî ekonomiyle Balkanlar ile Anadolu’yu hızlıca birleştir.',
      pitchEn:
        'Unify Anatolia and the Balkans quickly backed by a strong standing army and treasury.',
    },
    {
      nationId: '250',
      tier: 'MEDIUM',
      tierLabelTr: 'Orta',
      tierLabelEn: 'Medium',
      playstyleTr: 'Dengeli Krallık',
      playstyleEn: 'Balanced Kingdom',
      pitchTr:
        'Batı Avrupa’da İngiltere ve Burgonya baskısını aşarak krallığı toparla.',
      pitchEn:
        'Outmaneuver England and Burgundy to consolidate Western Europe.',
    },
    {
      nationId: '300',
      tier: 'HARD',
      tierLabelTr: 'Zor',
      tierLabelEn: 'Hard',
      playstyleTr: 'Hayatta Kalma',
      playstyleEn: 'Survival Challenge',
      pitchTr:
        'Kuşatılmış az sayıdaki eyaletle diplomasi ve kalelere yaslanarak imparatorluğu dirilt.',
      pitchEn:
        'Rely on forts and tight alliances with scarce provinces to revive the empire.',
    },
  ],
  EMPIRES_1512: [
    {
      nationId: '792',
      tier: 'EASY',
      tierLabelTr: 'Kolay',
      tierLabelEn: 'Easy',
      playstyleTr: 'Cihan Hâkimiyeti',
      playstyleEn: 'Imperial Dominance',
      pitchTr:
        'Yavuz Sultan Selim ile Doğu ve Akdeniz cephelerinde büyük seferlere çık.',
      pitchEn:
        'Lead sweeping campaigns across the East and Mediterranean with top-tier armies.',
    },
    {
      nationId: '364',
      tier: 'MEDIUM',
      tierLabelTr: 'Orta',
      tierLabelEn: 'Medium',
      playstyleTr: 'Ticaret ve Savunma',
      playstyleEn: 'Trade & Defense',
      pitchTr:
        'Batı sınırını tahkim ederken İpek Yolu gelirleriyle doğu gücünü büyüt.',
      pitchEn:
        'Fortify the western frontier while scaling Silk Road trade revenues.',
    },
    {
      nationId: '643',
      tier: 'HARD',
      tierLabelTr: 'Zor',
      tierLabelEn: 'Hard',
      playstyleTr: 'Kuzey Yükselişi',
      playstyleEn: 'Northern Rise',
      pitchTr:
        'Bozkır hanlıkları ve kuzey rakipleri arasında birleşik çarlığa giden yolu aç.',
      pitchEn:
        'Forge a unified northern realm amid steppe khanates and Baltic rivals.',
    },
  ],
  EMPIRES_1683: [
    {
      nationId: '250',
      tier: 'EASY',
      tierLabelTr: 'Kolay',
      tierLabelEn: 'Easy',
      playstyleTr: 'Kıta Süper Gücü',
      playstyleEn: 'Continental Giant',
      pitchTr:
        'Avrupa’nın en güçlü hazinesi ve modern ordusuyla kıta dengelerine yön ver.',
      pitchEn:
        'Shape European politics with the strongest treasury and standing force.',
    },
    {
      nationId: '040',
      tier: 'MEDIUM',
      tierLabelTr: 'Orta',
      tierLabelEn: 'Medium',
      playstyleTr: 'İttifak Diplomasisi',
      playstyleEn: 'Coalition Diplomacy',
      pitchTr:
        'Kutsal İttifak’ı yöneterek Tuna havzasındaki sınırları lehine çevir.',
      pitchEn:
        'Lead the Holy League to turn the Danube front in your favor.',
    },
    {
      nationId: '792',
      tier: 'HARD',
      tierLabelTr: 'Zor',
      tierLabelEn: 'Hard',
      playstyleTr: 'Çok Cepheli Savunma',
      playstyleEn: 'Multi-Front Defense',
      pitchTr:
        'Viyana kapılarında geniş sınırları ve çok cepheli koalisyon baskısını yönet.',
      pitchEn:
        'Hold vast borders against multi-front coalitions at the gates of Vienna.',
    },
  ],
  SICK_MAN_1876: [
    {
      nationId: '276',
      tier: 'EASY',
      tierLabelTr: 'Kolay',
      tierLabelEn: 'Easy',
      playstyleTr: 'Sanayi Lokomotifi',
      playstyleEn: 'Industrial Powerhouse',
      pitchTr:
        'Yüksek teknoloji, demiryolu ve disiplinli orduyla Avrupa’nın merkezinde hızla güçlen.',
      pitchEn:
        'Expand from Central Europe with high tech and industrial momentum.',
    },
    {
      nationId: '392',
      tier: 'MEDIUM',
      tierLabelTr: 'Orta',
      tierLabelEn: 'Medium',
      playstyleTr: 'Ada Modernleşmesi',
      playstyleEn: 'Island Modernization',
      pitchTr:
        'Deniz güvenliğinin arkasında hızla reform yapıp Doğu Asya’ya açıl.',
      pitchEn:
        'Modernize behind island borders before projecting naval power into East Asia.',
    },
    {
      nationId: '792',
      tier: 'HARD',
      tierLabelTr: 'Zor',
      tierLabelEn: 'Hard',
      playstyleTr: 'Reform ve Direniş',
      playstyleEn: 'Reform & Recovery',
      pitchTr:
        'Büyük güçlerin baskısı altında ekonomiyi toparla, reform yap ve sınırları koru.',
      pitchEn:
        'Stabilize finances, pass reforms, and defend borders against great powers.',
    },
  ],
  WW2_1934: [
    {
      nationId: '840',
      tier: 'EASY',
      tierLabelTr: 'Kolay',
      tierLabelEn: 'Easy',
      playstyleTr: 'Güvenli Dev',
      playstyleEn: 'Safe Superpower',
      pitchTr:
        'İki okyanus arasındaki devasa sanayi gücüyle rahatça hazırlan ve dünyaya müdahale et.',
      pitchEn:
        'Build an unmatched industrial base across two oceans at your own pace.',
    },
    {
      nationId: '792',
      tier: 'MEDIUM',
      tierLabelTr: 'Orta',
      tierLabelEn: 'Medium',
      playstyleTr: 'Denge Stratejisi',
      playstyleEn: 'Strategic Balance',
      pitchTr:
        'Boğazların kilidini tutarken dengeli diplomasi ve sanayileşmeyle bölgesel güç ol.',
      pitchEn:
        'Guard the Straits while growing through careful diplomacy and industry.',
    },
    {
      nationId: '616',
      tier: 'HARD',
      tierLabelTr: 'Zor',
      tierLabelEn: 'Hard',
      playstyleTr: 'Zorlu Cephe',
      playstyleEn: 'Frontline Survival',
      pitchTr:
        'İki dev komşu arasında erken tahkimat ve ittifaklarla hayatta kalmayı başar.',
      pitchEn:
        'Survive between two giant neighbors through early forts and diplomacy.',
    },
  ],
  VICTORIA_1836: [
    {
      nationId: '826',
      tier: 'EASY',
      tierLabelTr: 'Kolay',
      tierLabelEn: 'Easy',
      playstyleTr: 'Sanayi İmparatorluğu',
      playstyleEn: 'Industrial Empire',
      pitchTr: 'Buhar sanayisi ve okyanus filosuyla Viktorya çağını domine et.',
      pitchEn: 'Dominate the Victorian era with unmatched industry and naval power.',
    },
    {
      nationId: '792',
      tier: 'MEDIUM',
      tierLabelTr: 'Orta',
      tierLabelEn: 'Medium',
      playstyleTr: 'Tanzimat Reformu',
      playstyleEn: 'Reform & Renewal',
      pitchTr: 'II. Mahmud reformlarını tamamla ve Kavalalı krizini aş.',
      pitchEn: 'Complete the Tanzimat reforms and overcome the Egyptian crisis.',
    },
    {
      nationId: '276',
      tier: 'HARD',
      tierLabelTr: 'Zor',
      tierLabelEn: 'Hard',
      playstyleTr: 'Alman Birliği',
      playstyleEn: 'German Unification',
      pitchTr: 'Prusya ordusunu modernize ederek Orta Avrupa liderliğini al.',
      pitchEn: 'Modernize Prussia to unify Central Europe.',
    },
  ],
  GREAT_WAR_1914: [
    {
      nationId: '276',
      tier: 'EASY',
      tierLabelTr: 'Kolay',
      tierLabelEn: 'Easy',
      playstyleTr: 'Kıta Gücü',
      playstyleEn: 'Continental Power',
      pitchTr: 'Avrupa’nın en disiplinli ordusu ve sanayisiyle cepheleri yar.',
      pitchEn: 'Break the European fronts with premier industry and army.',
    },
    {
      nationId: '792',
      tier: 'MEDIUM',
      tierLabelTr: 'Orta',
      tierLabelEn: 'Medium',
      playstyleTr: 'Çok Cepheli Savunma',
      playstyleEn: 'Multi-Front Defense',
      pitchTr: 'Boğazları ve Anadolu’yu koruyarak büyük savaşta dengeyi değiştir.',
      pitchEn: 'Hold the Straits and turn the tide of the Great War.',
    },
    {
      nationId: '688',
      tier: 'HARD',
      tierLabelTr: 'Zor',
      tierLabelEn: 'Hard',
      playstyleTr: 'Balkan Direnişi',
      playstyleEn: 'Balkan Stand',
      pitchTr: 'Temmuz Krizi’nin merkezinde müttefik desteğiyle hayatta kal.',
      pitchEn: 'Survive at the epicenter of the July Crisis.',
    },
  ],
  WW2_1939: [
    {
      nationId: '276',
      tier: 'EASY',
      tierLabelTr: 'Kolay',
      tierLabelEn: 'Easy',
      playstyleTr: 'Yıldırım Harbi',
      playstyleEn: 'Armored Blitz',
      pitchTr: 'Zırhlı tümenlerle Avrupa cephelerinde hızlı sonuç al.',
      pitchEn: 'Spearhead across Europe with mechanized armored formations.',
    },
    {
      nationId: '792',
      tier: 'MEDIUM',
      tierLabelTr: 'Orta',
      tierLabelEn: 'Medium',
      playstyleTr: 'Denge Politikası',
      playstyleEn: 'Strategic Balance',
      pitchTr: 'İsmet İnönü ile tarafsızlığı koru veya kritik anda savaşa gir.',
      pitchEn: 'Navigate Axis and Allied pressure with strategic diplomacy.',
    },
    {
      nationId: '616',
      tier: 'HARD',
      tierLabelTr: 'Zor',
      tierLabelEn: 'Hard',
      playstyleTr: 'İki Ateş Arası',
      playstyleEn: 'Between Giants',
      pitchTr: 'Müttefik garantileri ve tahkimatlarla savunma mucizesi yarat.',
      pitchEn: 'Hold the line between two superpowers with forts and allies.',
    },
  ],
  COLD_WAR_1950: [
    {
      nationId: '840',
      tier: 'EASY',
      tierLabelTr: 'Kolay',
      tierLabelEn: 'Easy',
      playstyleTr: 'Küresel Süper Güç',
      playstyleEn: 'Global Superpower',
      pitchTr: 'NATO ittifakı ve dev ekonomiyle Soğuk Savaş dengesini yönet.',
      pitchEn: 'Lead NATO and global trade during the Cold War standoff.',
    },
    {
      nationId: '792',
      tier: 'MEDIUM',
      tierLabelTr: 'Orta',
      tierLabelEn: 'Medium',
      playstyleTr: 'Kanat Kalesi',
      playstyleEn: 'Strategic Flank',
      pitchTr: 'Boğazlar ve Ortadoğu arasında bölgesel liderlik kur.',
      pitchEn: 'Guard the Straits and grow rapidly between blocs.',
    },
    {
      nationId: '688',
      tier: 'HARD',
      tierLabelTr: 'Zor',
      tierLabelEn: 'Hard',
      playstyleTr: 'Bağlantısız Yol',
      playstyleEn: 'Non-Aligned Path',
      pitchTr: 'Doğu ve Batı blokları arasında bağımsız Balkan gücü kur.',
      pitchEn: 'Forge an independent Balkan path between superpowers.',
    },
  ],
  POST_SOVIET_1991: [
    {
      nationId: '840',
      tier: 'EASY',
      tierLabelTr: 'Kolay',
      tierLabelEn: 'Easy',
      playstyleTr: 'Tek Kutup Lideri',
      playstyleEn: 'Unipolar Power',
      pitchTr: 'Soğuk Savaş sonrası küresel düzeni şekillendir.',
      pitchEn: 'Shape the post-Cold War international order.',
    },
    {
      nationId: '792',
      tier: 'MEDIUM',
      tierLabelTr: 'Orta',
      tierLabelEn: 'Medium',
      playstyleTr: 'Türk Dünyası Köprüsü',
      playstyleEn: 'Eurasian Bridge',
      pitchTr: 'Yeni bağımsız Türk cumhuriyetleriyle stratejik birlik kur.',
      pitchEn: 'Build strategic ties across newly independent Eurasia.',
    },
    {
      nationId: '804',
      tier: 'HARD',
      tierLabelTr: 'Zor',
      tierLabelEn: 'Hard',
      playstyleTr: 'Yeni Bağımsızlık',
      playstyleEn: 'New Independence',
      pitchTr: 'Genç devletin ekonomisini ve sınır güvenliğini hızla inşa et.',
      pitchEn: 'Consolidate a newly independent state in Eastern Europe.',
    },
  ],
  STANDARD_2026: [
    {
      nationId: '840',
      tier: 'EASY',
      tierLabelTr: 'Kolay',
      tierLabelEn: 'Easy',
      playstyleTr: 'Küresel Lider',
      playstyleEn: 'Global Leader',
      pitchTr:
        'Yüksek teknoloji, güçlü donanma ve dev ekonomiyle mekanikleri rahatça öğren.',
      pitchEn:
        'Learn every system comfortably with leading tech, navy, and economy.',
    },
    {
      nationId: '792',
      tier: 'MEDIUM',
      tierLabelTr: 'Orta',
      tierLabelEn: 'Medium',
      playstyleTr: 'Bölgesel Güç',
      playstyleEn: 'Regional Power',
      pitchTr:
        'Stratejik konumu, savunma sanayisi ve aktif diplomasisiyle güç dengesi kur.',
      pitchEn:
        'Leverage strategic geography, defense production, and diplomacy.',
    },
    {
      nationId: '616',
      tier: 'HARD',
      tierLabelTr: 'Zor',
      tierLabelEn: 'Hard',
      playstyleTr: 'Sınır Savunması',
      playstyleEn: 'Border Defense',
      pitchTr:
        'Doğu Avrupa cephesinde ekonomini büyütürken ittifak ağını dikkatle ör.',
      pitchEn:
        'Scale your economy while weaving tight defensive alliances on the eastern flank.',
    },
  ],
};

export function getRecommendedStarterNations(
  modeId: GameModeId
): readonly RecommendedStarterNation[] {
  return (
    RECOMMENDED_STARTER_NATIONS_BY_MODE[modeId] ||
    RECOMMENDED_STARTER_NATIONS_BY_MODE.EMPIRES_1440
  );
}
