import {
  CultureDefinition,
  CultureId,
  Nation,
  ReligionDefinition,
  ReligionId,
  Territory,
} from '../types/game';

export const RELIGIONS: Record<ReligionId, ReligionDefinition> = {
  ISLAM_SUNNI: {
    id: 'ISLAM_SUNNI',
    name: 'Sünni İslam',
    symbol: '☪',
    color: '#059669', // Emerald
    description: 'Şeriat, ulema nizâmı ve hilafet otoritesi. Yüksek askeri moral ve ordu disiplini sağlar.',
    moralBonus: 10,
    stabilityBonus: 8,
  },
  ISLAM_SHIA: {
    id: 'ISLAM_SHIA',
    name: 'Şii İslam',
    symbol: '☪',
    color: '#0D9488', // Teal
    description: 'Ehl-i Beyt bağlılığı ve fedai ruhu. Savunma harplerinde ve kuşatma direncinde üstündür.',
    moralBonus: 12,
    stabilityBonus: 6,
  },
  CHRISTIAN_ORTHODOX: {
    id: 'CHRISTIAN_ORTHODOX',
    name: 'Doğu Ortodoksluk',
    symbol: '☦',
    color: '#D97706', // Amber Gold
    description: 'Patrikhane otoritesi ve imparatorluk litürjisi. Yüksek ulusal birlik ve düşük isyan riski sağlar.',
    moralBonus: 8,
    stabilityBonus: 10,
  },
  CHRISTIAN_CATHOLIC: {
    id: 'CHRISTIAN_CATHOLIC',
    name: 'Roma Katolikliği',
    symbol: '✝',
    color: '#4F46E5', // Royal Indigo
    description: 'Papalık ruhbanı ve haçlı seferi seferberliği. Diplomatik pakt ve koalisyon kurmada güçlüdür.',
    moralBonus: 10,
    stabilityBonus: 8,
  },
  TENGERISM_STEPPE: {
    id: 'TENGERISM_STEPPE',
    name: 'Tengricilik & Bozkır',
    symbol: '🐺',
    color: '#0284C7', // Sky Blue
    description: 'Kök Tengri inancı ve bozkır töresi. Akıncı süvarilere üstün manevra ve taarruz gücü verir.',
    moralBonus: 15,
    stabilityBonus: 4,
  },
  BUDDHISM_EAST: {
    id: 'BUDDHISM_EAST',
    name: 'Doğu Budizmi & Konfüçyüs',
    symbol: '☸',
    color: '#EA580C', // Saffron
    description: 'Dharma ahlakı ve bürokratik liyakat. Yüksek vergi verimliliği ve bilimsel araştırma sağlar.',
    moralBonus: 6,
    stabilityBonus: 14,
  },
  HINDUISM_VEDIC: {
    id: 'HINDUISM_VEDIC',
    name: 'Vedik Hinduizm',
    symbol: '🕉️',
    color: '#E11D48', // Crimson Rose
    description: 'Vedalar ve kast nizâmı. Tarımsal üretim ve insan gücü nüfus artışında etkilidir.',
    moralBonus: 8,
    stabilityBonus: 8,
  },
  INDIGENOUS_AMERICAN: {
    id: 'INDIGENOUS_AMERICAN',
    name: 'Güneş İnancı (Mezoamerika & İnka)',
    symbol: '🦅',
    color: '#9333EA', // Purple
    description: 'İnti (Güneş Tanrısı) kültü. Savaşçı tarikatlarına tavizsiz cesaret kazandırır.',
    moralBonus: 14,
    stabilityBonus: 6,
  },
};

export const CULTURES: Record<CultureId, CultureDefinition> = {
  TURKIC_OGHUZ: {
    id: 'TURKIC_OGHUZ',
    name: 'Oğuz Türkü (Türkmen)',
    color: '#DC2626', // Red
    description: 'Anadolu, Azerbaycan ve Horasan Türkmen boyları. Süvari ve fetih geleneği.',
  },
  GREEK_BYZANTINE: {
    id: 'GREEK_BYZANTINE',
    name: 'Bizans Grek',
    color: '#A855F7', // Violet
    description: 'Mora, Ege, Karadeniz ve Konstantinopolis halkı. Ticaret ve denizcilik.',
  },
  ARABIC_LEVANT: {
    id: 'ARABIC_LEVANT',
    name: 'Arap (Levant & Mısır)',
    color: '#10B981', // Emerald
    description: 'Hicaz, Şam, Kahire ve Nil Deltası ahalisi. Kervan ticareti ve ilim merkezleri.',
  },
  PERSIAN_IRANIC: {
    id: 'PERSIAN_IRANIC',
    name: 'Fars & Tacik',
    color: '#F59E0B', // Amber
    description: 'İran platosu, Horasan ve Maveraünnehir şehirleri. Minyatür, şiir ve bürokrasi.',
  },
  SLAVIC_EAST_SOUTH: {
    id: 'SLAVIC_EAST_SOUTH',
    name: 'Slav (Balkan & Rus)',
    color: '#3B82F6', // Blue
    description: 'Balkanlar, Ukrayna ve Rus knezlikleri. Dayanıklı piyadeler ve tahıl üretimi.',
  },
  GERMANIC_CENTRAL: {
    id: 'GERMANIC_CENTRAL',
    name: 'Germen & Sakson',
    color: '#64748B', // Slate
    description: 'Kutsal Roma ve Ren şehirleri. Zırhlı şövalyeler ve metalürji ustalığı.',
  },
  ROMANCE_LATIN: {
    id: 'ROMANCE_LATIN',
    name: 'Latin & Frank',
    color: '#6366F1', // Indigo
    description: 'Fransa, İtalya ve İberya şehir devletleri. Bankacılık ve deniz filoları.',
  },
  MONGOL_STEPPE: {
    id: 'MONGOL_STEPPE',
    name: 'Moğol & Bozkır',
    color: '#06B6D4', // Cyan
    description: 'Deşt-i Kıpçak ve Altay göçebeleri. Atlı okçular ve kervan yolları denetimi.',
  },
  SINIC_HAN: {
    id: 'SINIC_HAN',
    name: 'Han Çinlisi',
    color: '#E11D48', // Rose Red
    description: 'Sarı Nehir ve Yangtze havzası. Yüksek nüfus, porselen ve ipek üretimi.',
  },
  JAPANESE_YAMATO: {
    id: 'JAPANESE_YAMATO',
    name: 'Yamato (Japon)',
    color: '#BE185D', // Dark Rose
    description: 'Şogunluklar ve samuray klanları. Bushido onuru ve kılıç zanaati.',
  },
  AMERINDIAN: {
    id: 'AMERINDIAN',
    name: 'Yerli Amerika',
    color: '#7C3AED', // Deep Violet
    description: 'Tenochtitlan, Maya ormanları ve And Dağları sakinleri. Astronomi ve taş işçiliği.',
  },
};

export function resolveTerritoryReligion(
  t: Territory,
  owner?: Nation
): ReligionId {
  if (t.religion) return t.religion;
  if (owner?.stateReligion) return owner.stateReligion;
  const oId = t.ownerId;
  const lon = t.centroid[0];
  const lat = t.centroid[1];

  // Specific fallback rules
  if (oId === '792') {
    if (lon < 26.8 && lat > 39.5) return 'CHRISTIAN_ORTHODOX';
    return 'ISLAM_SUNNI';
  }
  if (oId === '300' || oId === '268' || oId === '643') return 'CHRISTIAN_ORTHODOX';
  if (oId === '818' || oId === '682' || oId === '887' || oId === '788' || oId === '012' || oId === '504') return 'ISLAM_SUNNI';
  if (oId === '031' || oId === '364') return 'ISLAM_SHIA';
  if (oId === '860' || oId === '804' || oId === '902' || oId === '903' || oId === '398') return 'ISLAM_SUNNI';
  if (oId === '348' || oId === '276' || oId === '250' || oId === '724' || oId === '826' || oId === '616' || oId === '380' || oId === '620' || oId === '905' || oId === '428' || oId === '040' || oId === '203' || oId === '528' || oId === '756' || oId === '440') {
    return 'CHRISTIAN_CATHOLIC';
  }
  if (oId === '642' || oId === '498' || oId === '688') return 'CHRISTIAN_ORTHODOX';
  if (oId === '156' || oId === '392' || oId === '410') return 'BUDDHISM_EAST';
  if (oId === '356' || oId === '904') return 'HINDUISM_VEDIC';

  // Geographic regional fallback
  if (lon >= 20 && lon <= 65 && lat >= 10 && lat <= 42) return 'ISLAM_SUNNI';
  if (lon >= -15 && lon <= 45 && lat >= 35 && lat <= 70) return 'CHRISTIAN_CATHOLIC';
  if (lon >= 20 && lon <= 60 && lat >= 43 && lat <= 65) return 'CHRISTIAN_ORTHODOX';
  if (lon >= 65 && lon <= 145 && lat >= 15 && lat <= 55) return 'BUDDHISM_EAST';

  return 'CHRISTIAN_CATHOLIC';
}

const ORTHODOX_MODERN_IDS = new Set([
  '643', '804', '112', '300', '196', '100', '642', '498', '688', '499', '807',
  '268', '051', '231', '232',
]);
const SHIA_MODERN_IDS = new Set(['364', '031', '368', '048']);
const SUNNI_MODERN_IDS = new Set([
  '792', '90160', '682', '818', '760', '400', '422', '275', '414', '634', '784',
  '512', '887', '012', '504', '788', '434', '732', '478', '729', '706', '90167',
  '262', '686', '270', '466', '562', '148', '324', '854', '586', '050', '004',
  '398', '860', '795', '417', '762', '360', '458', '096', '008', '90174', '070',
]);
const HINDU_MODERN_IDS = new Set(['356', '524']);
const BUDDHISM_EAST_MODERN_IDS = new Set([
  '156', '158', '392', '410', '408', '496', '704', '418', '116', '764', '104',
  '144', '064', '702', '934',
]);

const IDEOLOGY_2026_OVERRIDES: Record<string, Nation['ideology']> = {
  // Democracies (Europe, Americas, Oceania, Asia, Africa)
  '032': 'DEMOCRACY', '036': 'DEMOCRACY', '040': 'DEMOCRACY', '044': 'DEMOCRACY',
  '051': 'DEMOCRACY', '056': 'DEMOCRACY', '070': 'DEMOCRACY', '072': 'DEMOCRACY',
  '076': 'DEMOCRACY', '084': 'DEMOCRACY', '100': 'DEMOCRACY', '124': 'DEMOCRACY',
  '144': 'DEMOCRACY', '152': 'DEMOCRACY', '158': 'DEMOCRACY', '170': 'DEMOCRACY',
  '188': 'DEMOCRACY', '191': 'DEMOCRACY', '196': 'DEMOCRACY', '203': 'DEMOCRACY',
  '208': 'DEMOCRACY', '214': 'DEMOCRACY', '218': 'DEMOCRACY', '233': 'DEMOCRACY',
  '242': 'DEMOCRACY', '246': 'DEMOCRACY', '250': 'DEMOCRACY', '268': 'DEMOCRACY',
  '270': 'DEMOCRACY', '276': 'DEMOCRACY', '288': 'DEMOCRACY', '300': 'DEMOCRACY',
  '304': 'DEMOCRACY', '320': 'DEMOCRACY', '328': 'DEMOCRACY', '340': 'DEMOCRACY',
  '348': 'DEMOCRACY', '352': 'DEMOCRACY', '356': 'DEMOCRACY', '360': 'DEMOCRACY',
  '372': 'DEMOCRACY', '376': 'DEMOCRACY', '380': 'DEMOCRACY', '388': 'DEMOCRACY',
  '392': 'DEMOCRACY', '404': 'DEMOCRACY', '410': 'DEMOCRACY', '428': 'DEMOCRACY',
  '430': 'DEMOCRACY', '440': 'DEMOCRACY', '442': 'DEMOCRACY', '454': 'DEMOCRACY',
  '458': 'DEMOCRACY', '470': 'DEMOCRACY', '484': 'DEMOCRACY', '496': 'DEMOCRACY',
  '498': 'DEMOCRACY', '499': 'DEMOCRACY', '516': 'DEMOCRACY', '524': 'DEMOCRACY',
  '528': 'DEMOCRACY', '548': 'DEMOCRACY', '554': 'DEMOCRACY', '566': 'DEMOCRACY',
  '578': 'DEMOCRACY', '591': 'DEMOCRACY', '598': 'DEMOCRACY', '600': 'DEMOCRACY',
  '604': 'DEMOCRACY', '608': 'DEMOCRACY', '616': 'DEMOCRACY', '620': 'DEMOCRACY',
  '626': 'DEMOCRACY', '642': 'DEMOCRACY', '686': 'DEMOCRACY', '688': 'DEMOCRACY',
  '694': 'DEMOCRACY', '703': 'DEMOCRACY', '705': 'DEMOCRACY', '710': 'DEMOCRACY',
  '724': 'DEMOCRACY', '740': 'DEMOCRACY', '752': 'DEMOCRACY', '756': 'DEMOCRACY',
  '780': 'DEMOCRACY', '792': 'DEMOCRACY', '804': 'DEMOCRACY', '807': 'DEMOCRACY',
  '826': 'DEMOCRACY', '840': 'DEMOCRACY', '858': 'DEMOCRACY', '894': 'DEMOCRACY',
  '90160': 'DEMOCRACY', '90174': 'DEMOCRACY', '008': 'DEMOCRACY', '050': 'DEMOCRACY',
  '068': 'DEMOCRACY', '090': 'DEMOCRACY', '368': 'DEMOCRACY', '422': 'DEMOCRACY',
  '586': 'DEMOCRACY', '204': 'DEMOCRACY', '384': 'DEMOCRACY', '450': 'DEMOCRACY',
  '702': 'TECHNO_CORPORATISM', '784': 'MONARCHY',
  // Monarchies
  '682': 'MONARCHY', '400': 'MONARCHY', '504': 'MONARCHY', '512': 'MONARCHY',
  '634': 'MONARCHY', '414': 'MONARCHY', '048': 'MONARCHY', '096': 'MONARCHY',
  '064': 'MONARCHY', '764': 'MONARCHY', '116': 'MONARCHY', '426': 'MONARCHY',
  '748': 'MONARCHY',
  // Socialist states
  '156': 'SOCIALIST', '192': 'SOCIALIST', '418': 'SOCIALIST', '704': 'SOCIALIST',
  '862': 'SOCIALIST', '558': 'SOCIALIST',
  // Military Juntas
  '104': 'MILITARY_JUNTA', '408': 'MILITARY_JUNTA', '466': 'MILITARY_JUNTA',
  '562': 'MILITARY_JUNTA', '854': 'MILITARY_JUNTA', '324': 'MILITARY_JUNTA',
  '729': 'MILITARY_JUNTA', '148': 'MILITARY_JUNTA', '266': 'MILITARY_JUNTA',
  // Authoritarian / Presidential strongholds
  '004': 'AUTHORITARIAN', '012': 'AUTHORITARIAN', '024': 'AUTHORITARIAN',
  '031': 'AUTHORITARIAN', '108': 'AUTHORITARIAN', '112': 'AUTHORITARIAN',
  '120': 'AUTHORITARIAN', '140': 'AUTHORITARIAN', '178': 'AUTHORITARIAN',
  '180': 'AUTHORITARIAN', '222': 'AUTHORITARIAN', '226': 'AUTHORITARIAN',
  '231': 'AUTHORITARIAN', '232': 'AUTHORITARIAN', '262': 'AUTHORITARIAN',
  '332': 'AUTHORITARIAN', '364': 'AUTHORITARIAN', '398': 'AUTHORITARIAN',
  '417': 'AUTHORITARIAN', '434': 'AUTHORITARIAN', '478': 'AUTHORITARIAN',
  '508': 'AUTHORITARIAN', '624': 'AUTHORITARIAN', '643': 'AUTHORITARIAN',
  '646': 'AUTHORITARIAN', '706': 'AUTHORITARIAN', '716': 'AUTHORITARIAN',
  '728': 'AUTHORITARIAN', '760': 'AUTHORITARIAN', '762': 'AUTHORITARIAN',
  '768': 'AUTHORITARIAN', '788': 'AUTHORITARIAN', '795': 'AUTHORITARIAN',
  '800': 'AUTHORITARIAN', '818': 'AUTHORITARIAN', '834': 'AUTHORITARIAN',
  '860': 'AUTHORITARIAN', '887': 'AUTHORITARIAN', '275': 'AUTHORITARIAN',
};

const IDEOLOGY_1934_FALLBACK_OVERRIDES: Record<string, Nation['ideology']> = {
  '004': 'MONARCHY', '064': 'MONARCHY', '512': 'MONARCHY', '524': 'MONARCHY',
  '634': 'MONARCHY', '784': 'MONARCHY', '887': 'MONARCHY', '414': 'MONARCHY',
  '764': 'MONARCHY', '008': 'MONARCHY', '208': 'MONARCHY', '442': 'MONARCHY',
  '192': 'AUTHORITARIAN', '214': 'AUTHORITARIAN', '218': 'AUTHORITARIAN',
  '222': 'AUTHORITARIAN', '320': 'AUTHORITARIAN', '332': 'AUTHORITARIAN',
  '340': 'AUTHORITARIAN', '558': 'AUTHORITARIAN', '600': 'AUTHORITARIAN',
  '862': 'AUTHORITARIAN', '068': 'AUTHORITARIAN', '428': 'AUTHORITARIAN',
  '440': 'AUTHORITARIAN', '430': 'DEMOCRACY', '591': 'DEMOCRACY',
  '858': 'DEMOCRACY', '246': 'DEMOCRACY', '496': 'SOCIALIST',
};

/**
 * Assigns historically accurate state religions, province religions, and ideologies
 * across all three scenarios (1440, 1934, 2026) so no scenario inherits mismatched era defaults.
 */
export function assignHistoricalReligionsAndIdeologies(
  modeId: 'EMPIRES_1440' | 'EMPIRES_1512' | 'EMPIRES_1683' | 'SICK_MAN_1876' | 'WW2_1934' | 'STANDARD_2026' | string,
  nations: Record<string, Nation>,
  territories: Record<string, Territory>
): void {
  if (modeId === 'EMPIRES_1440' || modeId === 'EMPIRES_1512' || modeId === 'EMPIRES_1683') {
    const religionEarlyById: Record<string, ReligionId> = {
      '792': 'ISLAM_SUNNI', '818': 'ISLAM_SUNNI', '682': 'ISLAM_SUNNI',
      '887': 'ISLAM_SUNNI', '788': 'ISLAM_SUNNI', '012': 'ISLAM_SUNNI',
      '504': 'ISLAM_SUNNI', '860': 'ISLAM_SUNNI',
      '804': 'ISLAM_SUNNI', '902': 'ISLAM_SUNNI', '398': 'ISLAM_SUNNI',
      '356': 'ISLAM_SUNNI', '050': 'ISLAM_SUNNI', '458': 'ISLAM_SUNNI',
      '566': 'ISLAM_SUNNI', '729': 'ISLAM_SUNNI', '706': 'ISLAM_SUNNI',
      '834': 'ISLAM_SUNNI', '004': 'ISLAM_SUNNI',
      '031': 'ISLAM_SHIA',
      '364': modeId === 'EMPIRES_1512' || modeId === 'EMPIRES_1683' ? 'ISLAM_SHIA' : 'ISLAM_SUNNI',
      '496': 'TENGERISM_STEPPE', '903': 'TENGERISM_STEPPE',
      '300': 'CHRISTIAN_ORTHODOX', '268': 'CHRISTIAN_ORTHODOX',
      '643': 'CHRISTIAN_ORTHODOX', '642': 'CHRISTIAN_ORTHODOX',
      '498': 'CHRISTIAN_ORTHODOX', '688': 'CHRISTIAN_ORTHODOX',
      '231': 'CHRISTIAN_ORTHODOX',
      '348': 'CHRISTIAN_CATHOLIC', '276': 'CHRISTIAN_CATHOLIC',
      '250': 'CHRISTIAN_CATHOLIC', '724': 'CHRISTIAN_CATHOLIC',
      '826': 'CHRISTIAN_CATHOLIC', '616': 'CHRISTIAN_CATHOLIC',
      '380': 'CHRISTIAN_CATHOLIC', '620': 'CHRISTIAN_CATHOLIC',
      '905': 'CHRISTIAN_CATHOLIC', '428': 'CHRISTIAN_CATHOLIC',
      '040': 'CHRISTIAN_CATHOLIC', '203': 'CHRISTIAN_CATHOLIC',
      '528': 'CHRISTIAN_CATHOLIC', '756': 'CHRISTIAN_CATHOLIC',
      '440': 'CHRISTIAN_CATHOLIC', '752': 'CHRISTIAN_CATHOLIC',
      '372': 'CHRISTIAN_CATHOLIC', '196': 'CHRISTIAN_CATHOLIC',
      '070': 'CHRISTIAN_CATHOLIC', '470': 'CHRISTIAN_CATHOLIC',
      '208': 'CHRISTIAN_CATHOLIC',
      '180': modeId === 'EMPIRES_1512' || modeId === 'EMPIRES_1683' ? 'CHRISTIAN_CATHOLIC' : 'ISLAM_SUNNI',
      '156': 'BUDDHISM_EAST', '392': 'BUDDHISM_EAST', '410': 'BUDDHISM_EAST',
      '764': 'BUDDHISM_EAST', '704': 'BUDDHISM_EAST', '104': 'BUDDHISM_EAST',
      '116': 'BUDDHISM_EAST', '144': 'BUDDHISM_EAST',
      '904': 'HINDUISM_VEDIC', '360': 'HINDUISM_VEDIC',
      '484': 'INDIGENOUS_AMERICAN', '076': 'INDIGENOUS_AMERICAN',
      '604': 'INDIGENOUS_AMERICAN', '840': 'INDIGENOUS_AMERICAN',
      '124': 'INDIGENOUS_AMERICAN', '906': 'INDIGENOUS_AMERICAN',
      '907': 'INDIGENOUS_AMERICAN', '170': 'INDIGENOUS_AMERICAN',
      '032': 'INDIGENOUS_AMERICAN', '192': 'INDIGENOUS_AMERICAN',
      '036': 'INDIGENOUS_AMERICAN', '710': 'INDIGENOUS_AMERICAN',
    };

    for (const nation of Object.values(nations)) {
      const mappedReligion = religionEarlyById[nation.id];
      // Do not invent a religion for countries absent from the curated historical table.
      if (mappedReligion) nation.stateReligion = mappedReligion;
    }
    for (const t of Object.values(territories)) {
      const owner = nations[t.ownerId];
      if (t.ownerId === '792' && t.centroid[0] < 26.8 && t.centroid[1] > 39.5) {
        t.religion = 'CHRISTIAN_ORTHODOX';
      } else if (owner?.stateReligion) {
        t.religion = owner.stateReligion;
      }
      // Unmapped territories keep their source religion (if any) instead of receiving a blanket Sunni default.
    }
    return;
  }

  // 1876, 1934 & 2026: Modern/Industrial era religions + authentic ideologies
  const resolveModernReligionByBaseId = (baseId: string): ReligionId | undefined => {
    if (ORTHODOX_MODERN_IDS.has(baseId)) return 'CHRISTIAN_ORTHODOX';
    if (SHIA_MODERN_IDS.has(baseId)) return 'ISLAM_SHIA';
    if (SUNNI_MODERN_IDS.has(baseId)) return 'ISLAM_SUNNI';
    if (HINDU_MODERN_IDS.has(baseId)) return 'HINDUISM_VEDIC';
    if (BUDDHISM_EAST_MODERN_IDS.has(baseId)) return 'BUDDHISM_EAST';
    return undefined;
  };

  for (const nation of Object.values(nations)) {
    const baseId = nation.id.split('_')[0];
    const mappedReligion = resolveModernReligionByBaseId(baseId);
    // Preserve authored/save data for IDs not covered by the historical mapping.
    if (mappedReligion) nation.stateReligion = mappedReligion;
    if (modeId === 'STANDARD_2026') {
      const exactIdeo = IDEOLOGY_2026_OVERRIDES[baseId];
      if (exactIdeo) {
        nation.ideology = exactIdeo;
      }
    } else if (modeId === 'WW2_1934') {
      const fallbackIdeo = IDEOLOGY_1934_FALLBACK_OVERRIDES[baseId];
      if (fallbackIdeo) {
        nation.ideology = fallbackIdeo;
      }
    } else if (modeId === 'SICK_MAN_1876') {
      // Uncurated 1876 remnants (e.g. Latin American republics vs monarchs) preserve plausible 19th-century governance
      if (baseId === '858' || baseId === '188' || baseId === '430' || baseId === '756') {
        nation.ideology = 'DEMOCRACY';
      } else if (
        baseId === '484' || baseId === '032' || baseId === '152' || baseId === '604' ||
        baseId === '862' || baseId === '068' || baseId === '218' || baseId === '600' ||
        baseId === '320' || baseId === '340' || baseId === '558' || baseId === '222' ||
        baseId === '332' || baseId === '214'
      ) {
        nation.ideology = 'AUTHORITARIAN';
      }
    }
  }

  for (const t of Object.values(territories)) {
    const provBaseId = t.id.split('_')[0];
    const mappedReligion = resolveModernReligionByBaseId(provBaseId);
    const ownerReligion = nations[t.ownerId]?.stateReligion;
    if (mappedReligion || ownerReligion) {
      t.religion = mappedReligion || ownerReligion;
    }
    // Keep existing province religion when neither the province nor its owner is curated.
  }
}

export function resolveTerritoryCulture(
  t: Territory,
  owner?: Nation
): CultureId {
  if (t.culture) return t.culture;
  const oId = t.ownerId;
  const lon = t.centroid[0];
  const lat = t.centroid[1];

  if (oId === '792') {
    if (lon < 26.5 && lat > 40.5) return 'SLAVIC_EAST_SOUTH';
    if (lon < 28.5 && lat < 39.5) return 'GREEK_BYZANTINE';
    return 'TURKIC_OGHUZ';
  }
  if (oId === '300') return 'GREEK_BYZANTINE';
  if (oId === '818' || oId === '504' || oId === '682' || oId === '887' || oId === '788' || oId === '012') return 'ARABIC_LEVANT';
  if (oId === '031') return 'TURKIC_OGHUZ';
  if (oId === '364') return 'PERSIAN_IRANIC';
  if (oId === '860' || oId === '804' || oId === '902' || oId === '903' || oId === '398' || oId === '496') return 'MONGOL_STEPPE';
  if (oId === '276' || oId === '040' || oId === '528' || oId === '756') return 'GERMANIC_CENTRAL';
  if (oId === '250' || oId === '724' || oId === '380' || oId === '620') return 'ROMANCE_LATIN';
  if (oId === '348' || oId === '616' || oId === '642' || oId === '498' || oId === '643' || oId === '440' || oId === '688') return 'SLAVIC_EAST_SOUTH';
  if (oId === '156') return 'SINIC_HAN';
  if (oId === '392') return 'JAPANESE_YAMATO';
  if (oId === '484' || oId === '076' || oId === '604' || oId === '840' || oId === '124' || oId === '906' || oId === '907' || oId === '170' || oId === '032' || oId === '192') {
    return 'AMERINDIAN';
  }

  // Regional coords
  if (lon >= 26 && lon <= 48 && lat >= 36 && lat <= 42) return 'TURKIC_OGHUZ';
  if (lon >= 30 && lon <= 55 && lat >= 12 && lat <= 35) return 'ARABIC_LEVANT';
  if (lon >= 48 && lon <= 68 && lat >= 25 && lat <= 40) return 'PERSIAN_IRANIC';
  if (lon <= -30) return 'AMERINDIAN';

  return owner?.primaryCulture || 'TURKIC_OGHUZ';
}
