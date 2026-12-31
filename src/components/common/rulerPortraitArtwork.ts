import {
  CultureId,
  GameModeId,
  IdeologyId,
  ReligionId,
} from '../../types/game';
import {
  EXTRA_PORTRAIT_ASSETS,
  getAmericasIndigenousRulerPortrait,
  resolveModern2026RulerPortrait,
} from './modern2026PortraitResolver';
import ottomanSultanPortrait from '../../assets/images/ottoman_sultan_portrait_1795804192269.jpg';
import ottomanConquerorPortrait from '../../assets/images/ottoman_conqueror_portrait_1795804983781.jpg';
import yavuzSultanSelimPortrait from '../../assets/images/yavuz_sultan_selim_portrait_1796260802334.jpg';
import europeanMonarchPortrait from '../../assets/images/european_monarch_portrait_1795804985333.jpg';
import slavicTsarPortrait from '../../assets/images/slavic_tsar_portrait_1795804988141.jpg';
import easternIslamicShahPortrait from '../../assets/images/eastern_islamic_shah_portrait_1795804990214.jpg';
import eastAsianEmperorPortrait from '../../assets/images/east_asian_emperor_portrait_1795804989225.jpg';
import modernStatesmanPortrait from '../../assets/images/modern_global_statesman_clean_1796994338216.jpg';
import ataturkRepublic1934Portrait from '../../assets/images/ruler_1934_ataturk_republic.jpg';
import westernPresident1934Portrait from '../../assets/images/ruler_1934_western_president.jpg';
import britishMonarch1934Portrait from '../../assets/images/ruler_1934_british_monarch.jpg';
import sovietPremier1934Portrait from '../../assets/images/ruler_1934_soviet_premier.jpg';
import hitler1934Portrait from '../../assets/images/ruler_1934_hitler.jpg';
import reichChancellor1934Portrait from '../../assets/images/ruler_1934_reich_chancellor.jpg';
import europeanMarshal1934Portrait from '../../assets/images/ruler_1934_european_marshal.jpg';
import eastAsianLeader1934Portrait from '../../assets/images/ruler_1934_east_asian_leader.jpg';
import mideastMonarch1934Portrait from '../../assets/images/ruler_1934_mideast_monarch.jpg';
import ottomanSultan1876Portrait from '../../assets/images/ruler_1876_ottoman_sultan_1796249777869.jpg';
import europeanMonarch1876Portrait from '../../assets/images/ruler_1876_european_monarch_1796249777124.jpg';

export type RulerPortraitArchetypeId =
  | 'OTTOMAN_SULTAN'
  | 'OTTOMAN_CONQUEROR'
  | 'OTTOMAN_YAVUZ_SELIM'
  | 'EUROPEAN_MONARCH'
  | 'SLAVIC_TSAR'
  | 'EASTERN_ISLAMIC_SHAH'
  | 'EAST_ASIAN_EMPEROR'
  | 'MODERN_STATESMAN'
  | 'OTTOMAN_SULTAN_1876'
  | 'EUROPEAN_MONARCH_1876'
  | 'ATATURK_REPUBLIC_1934'
  | 'WESTERN_PRESIDENT_1934'
  | 'BRITISH_MONARCH_1934'
  | 'SOVIET_PREMIER_1934'
  | 'HITLER_1934'
  | 'REICH_CHANCELLOR_1934'
  | 'EUROPEAN_MARSHAL_1934'
  | 'EAST_ASIAN_LEADER_1934'
  | 'MIDEAST_MONARCH_1934'
  | 'MODERN_EUROPE_WEST'
  | 'MODERN_EUROPE_FEMALE'
  | 'MODERN_MIDEAST_TURK'
  | 'MODERN_EAST_ASIA'
  | 'MODERN_EAST_ASIA_MALE'
  | 'MODERN_SLAVIC_EURASIA'
  | 'AMERICAS_INDIGENOUS_RULER';

export interface RulerPortraitAsset {
  id: RulerPortraitArchetypeId;
  src: string;
  objectPosition: string;
  imageClassName?: string;
  caption: string;
}

const PORTRAIT_ASSETS: Record<RulerPortraitArchetypeId, RulerPortraitAsset> = {
  ...EXTRA_PORTRAIT_ASSETS,
  OTTOMAN_SULTAN: {
    id: 'OTTOMAN_SULTAN',
    src: ottomanSultanPortrait,
    objectPosition: '50% 18%',
    caption: 'Osmanlı Padişahı',
  },
  OTTOMAN_CONQUEROR: {
    id: 'OTTOMAN_CONQUEROR',
    src: ottomanConquerorPortrait,
    objectPosition: '50% 17%',
    caption: 'Fatih / Cihangir Padişah',
  },
  OTTOMAN_YAVUZ_SELIM: {
    id: 'OTTOMAN_YAVUZ_SELIM',
    src: yavuzSultanSelimPortrait,
    objectPosition: '50% 24%',
    caption: 'Yavuz Sultan Selim Han',
  },
  EUROPEAN_MONARCH: {
    id: 'EUROPEAN_MONARCH',
    src: europeanMonarchPortrait,
    objectPosition: '50% 18%',
    caption: 'Avrupa Hükümdarı',
  },
  SLAVIC_TSAR: {
    id: 'SLAVIC_TSAR',
    src: slavicTsarPortrait,
    objectPosition: '50% 18%',
    caption: 'Çar & Büyük Knez',
  },
  EASTERN_ISLAMIC_SHAH: {
    id: 'EASTERN_ISLAMIC_SHAH',
    src: easternIslamicShahPortrait,
    objectPosition: '50% 18%',
    caption: 'Doğu & İslam Hükümdarı',
  },
  EAST_ASIAN_EMPEROR: {
    id: 'EAST_ASIAN_EMPEROR',
    src: eastAsianEmperorPortrait,
    objectPosition: '50% 20%',
    imageClassName: 'scale-[1.1]',
    caption: 'Doğu Asya İmparatoru',
  },
  MODERN_STATESMAN: {
    id: 'MODERN_STATESMAN',
    src: modernStatesmanPortrait,
    objectPosition: '50% 18%',
    caption: 'Modern Devlet Lideri',
  },
  ATATURK_REPUBLIC_1934: {
    id: 'ATATURK_REPUBLIC_1934',
    src: ataturkRepublic1934Portrait,
    objectPosition: '50% 18%',
    imageClassName: 'scale-[1.04]',
    caption: 'Cumhuriyet Kurucu Lideri',
  },
  WESTERN_PRESIDENT_1934: {
    id: 'WESTERN_PRESIDENT_1934',
    src: westernPresident1934Portrait,
    objectPosition: '50% 18%',
    imageClassName: 'scale-[1.04]',
    caption: '1934 Devlet Başkanı',
  },
  BRITISH_MONARCH_1934: {
    id: 'BRITISH_MONARCH_1934',
    src: britishMonarch1934Portrait,
    objectPosition: '50% 18%',
    imageClassName: 'scale-[1.04]',
    caption: '1934 Meşruti Kral-İmparator',
  },
  SOVIET_PREMIER_1934: {
    id: 'SOVIET_PREMIER_1934',
    src: sovietPremier1934Portrait,
    objectPosition: '50% 18%',
    imageClassName: 'scale-[1.04]',
    caption: '1934 Sovyet Lideri',
  },
  HITLER_1934: {
    id: 'HITLER_1934',
    src: hitler1934Portrait,
    objectPosition: '50% 25%',
    caption: 'Adolf Hitler',
  },
  REICH_CHANCELLOR_1934: {
    id: 'REICH_CHANCELLOR_1934',
    src: reichChancellor1934Portrait,
    objectPosition: '50% 18%',
    imageClassName: 'scale-[1.04]',
    caption: '1934 Otoriter Şansölye',
  },
  EUROPEAN_MARSHAL_1934: {
    id: 'EUROPEAN_MARSHAL_1934',
    src: europeanMarshal1934Portrait,
    objectPosition: '50% 18%',
    imageClassName: 'scale-[1.04]',
    caption: '1934 Mareşal & Devlet Başkanı',
  },
  EAST_ASIAN_LEADER_1934: {
    id: 'EAST_ASIAN_LEADER_1934',
    src: eastAsianLeader1934Portrait,
    objectPosition: '50% 17%',
    imageClassName: 'scale-[1.05]',
    caption: '1934 Doğu Asya Hükümdarı',
  },
  MIDEAST_MONARCH_1934: {
    id: 'MIDEAST_MONARCH_1934',
    src: mideastMonarch1934Portrait,
    objectPosition: '50% 18%',
    imageClassName: 'scale-[1.05]',
    caption: '1934 Orta Doğu Hükümdarı',
  },
  OTTOMAN_SULTAN_1876: {
    id: 'OTTOMAN_SULTAN_1876',
    src: ottomanSultan1876Portrait,
    objectPosition: '50% 18%',
    imageClassName: 'scale-[1.04]',
    caption: '1876 Osmanlı Padişahı',
  },
  EUROPEAN_MONARCH_1876: {
    id: 'EUROPEAN_MONARCH_1876',
    src: europeanMonarch1876Portrait,
    objectPosition: '50% 18%',
    imageClassName: 'scale-[1.04]',
    caption: '1876 İmparator & Hükümdar',
  },
};

const OTTOMAN_CONQUEROR_NAMES = [
  'fatih',
  'yavuz',
  'kanuni',
  'genç osman',
  'iv. murad',
];

const EUROPEAN_1440_IDS = new Set([
  '250', // Fransa
  '826', // İngiltere
  '724', // Kastilya / İspanya
  '620', // Portekiz
  '276', // Kutsal Roma / Almanya
  '040', // Avusturya
  '380', // Venedik
  '752', // Kalmar / İsveç
  '208', // Danimarka
  '578', // Norveç
  '348', // Macaristan
  '616', // Lehistan
  '440', // Litvanya
  '905', // İskoçya
  '428', // Töton Tarikatı
  '300', // Bizans
  '528', // Hollanda / Burgundiya
  '756', // İsviçre
  '203', // Bohemya
  '470', // Malta
  '498', // Boğdan
  '642', // Eflak
  '268', // Gürcistan
]);

const ISLAMIC_EAST_1440_IDS = new Set([
  '818', '364', '356', '050', '012', '504', '788', '682', '887', '904',
  '360', '458', '608', '466', '566', '706', '716', '729', '834', '004',
]);

export interface ResolvePortraitParams {
  nationId: string;
  dynastyName?: string;
  rulerName?: string;
  rulerTitle?: string;
  isElected?: boolean;
  primaryCulture?: CultureId;
  stateReligion?: ReligionId;
  ideology?: IdeologyId;
  gameMode: GameModeId;
}

const CONSTITUTIONAL_EURO_MONARCHY_1934_IDS = new Set([
  '826', // Birleşik Krallık (V. George)
  '056', // Belçika Krallığı
  '528', // Hollanda Krallığı
  '208', // Danimarka Krallığı
  '752', // İsveç Krallığı
  '578', // Norveç Krallığı
]);

const AUTHORITARIAN_CHANCELLOR_1934_IDS = new Set([
  '276', // Almanya
  '380', // İtalya
  '040', // Avusturya
  '620', // Portekiz (Estado Novo)
  '440', // Litvanya
]);

const MARSHAL_AND_BALKAN_CROWN_1934_IDS = new Set([
  '616', // Polonya (Piłsudski / Sikorski)
  '348', // Macaristan (Horthy)
  '688', // Yugoslavya
  '642', // Romanya
  '100', // Bulgaristan
  '008', // Arnavutluk
  '356', // Britanya Hindistanı (Genel Vali)
]);

const EAST_ASIA_1934_IDS = new Set([
  '392', // Japon İmparatorluğu (Hirohito)
  '156', // Çin Cumhuriyeti (Çan Kay-şek)
  '934', // Mançukuo İmparatorluğu (Puyi)
  '764', // Siyam Krallığı
  '496', // Moğolistan
  '608', // Filipinler
  '410', // Kore
]);

const MIDEAST_AND_AFRICAN_CROWN_1934_IDS = new Set([
  '364', // Pehlevi İran (Rıza Şah)
  '818', // Mısır Krallığı (I. Fuad / Faruk)
  '368', // Irak Krallığı (I. Gazi)
  '682', // Suudi Arabistan (İbn Suud)
  '231', // Habeşistan İmparatorluğu (Haile Selassie)
  '004', // Afganistan
  '887', // Yemen
]);

function resolve1934RulerPortrait(
  params: ResolvePortraitParams
): RulerPortraitAsset {
  const {
    nationId,
    rulerName = '',
    rulerTitle = '',
    primaryCulture,
    stateReligion,
    ideology,
  } = params;
  const lowerName = rulerName.toLocaleLowerCase('tr-TR');
  const lowerTitle = rulerTitle.toLocaleLowerCase('tr-TR');

  // The specific portrait must never be used for other rulers or successors.
  if (nationId === '276' && lowerName.includes('adolf hitler')) {
    return PORTRAIT_ASSETS.HITLER_1934;
  }

  // 1. Republic of Turkey: Mustafa Kemal Atatürk & historical successors
  if (nationId === '792') {
    if (lowerName.includes('inönü')) {
      return PORTRAIT_ASSETS.EUROPEAN_MARSHAL_1934;
    }
    if (lowerName.includes('bayar')) {
      return PORTRAIT_ASSETS.WESTERN_PRESIDENT_1934;
    }
    return PORTRAIT_ASSETS.ATATURK_REPUBLIC_1934;
  }

  // 2. East & Southeast Asia (Shōwa Japan, Nationalist China, Manchukuo, Siam, Mongolia)
  if (
    EAST_ASIA_1934_IDS.has(nationId) ||
    primaryCulture === 'SINIC_HAN' ||
    primaryCulture === 'JAPANESE_YAMATO' ||
    stateReligion === 'BUDDHISM_EAST'
  ) {
    return PORTRAIT_ASSETS.EAST_ASIAN_LEADER_1934;
  }

  // 3. Soviet Union & European Socialist States
  if (nationId === '643' || ideology === 'SOCIALIST') {
    if (lowerName.includes('molotov')) {
      return PORTRAIT_ASSETS.WESTERN_PRESIDENT_1934;
    }
    return PORTRAIT_ASSETS.SOVIET_PREMIER_1934;
  }

  // 4. Middle Eastern & Ethiopian Modernizing Monarchies / Realms
  if (
    MIDEAST_AND_AFRICAN_CROWN_1934_IDS.has(nationId) ||
    primaryCulture === 'ARABIC_LEVANT' ||
    primaryCulture === 'PERSIAN_IRANIC' ||
    stateReligion === 'ISLAM_SUNNI' ||
    stateReligion === 'ISLAM_SHIA'
  ) {
    return PORTRAIT_ASSETS.MIDEAST_MONARCH_1934;
  }

  // 5. Named military successors in democracies/kingdoms (De Gaulle, Mannerheim, Metaksas, Smuts, Badoglio, Dönitz)
  if (
    lowerName.includes('de gaulle') ||
    lowerName.includes('mannerheim') ||
    lowerName.includes('metaksas') ||
    lowerName.includes('smuts') ||
    lowerName.includes('badoglio') ||
    lowerName.includes('dönitz') ||
    lowerTitle.includes('mareşal') ||
    lowerTitle.includes('general') ||
    lowerTitle.includes('başkomutan')
  ) {
    return PORTRAIT_ASSETS.EUROPEAN_MARSHAL_1934;
  }

  // 6. Central/Southern European Interwar Authoritarian Chancellors
  if (
    AUTHORITARIAN_CHANCELLOR_1934_IDS.has(nationId) ||
    ideology === 'AUTHORITARIAN'
  ) {
    return PORTRAIT_ASSETS.REICH_CHANCELLOR_1934;
  }

  // 7. British & Northern/Western European Constitutional Monarchies
  if (CONSTITUTIONAL_EURO_MONARCHY_1934_IDS.has(nationId)) {
    if (
      lowerName.includes('churchill') ||
      (lowerTitle.includes('başbakan') && !lowerTitle.includes('kral'))
    ) {
      return PORTRAIT_ASSETS.WESTERN_PRESIDENT_1934;
    }
    return PORTRAIT_ASSETS.BRITISH_MONARCH_1934;
  }

  // 8. Military Juntas, Regents & Balkan/Viceroyal Crowns
  if (
    MARSHAL_AND_BALKAN_CROWN_1934_IDS.has(nationId) ||
    ideology === 'MILITARY_JUNTA' ||
    ideology === 'MONARCHY'
  ) {
    return PORTRAIT_ASSETS.EUROPEAN_MARSHAL_1934;
  }

  // 9. Democratic Republics & Commonwealth Dominions (USA Roosevelt/Truman, France, Czechoslovakia, Spain, Americas)
  return PORTRAIT_ASSETS.WESTERN_PRESIDENT_1934;
}

function resolve1876RulerPortrait(
  params: ResolvePortraitParams
): RulerPortraitAsset {
  const {
    nationId,
    rulerName = '',
    rulerTitle = '',
    primaryCulture,
    stateReligion,
    ideology,
  } = params;
  const lowerName = rulerName.toLocaleLowerCase('tr-TR');
  const lowerTitle = rulerTitle.toLocaleLowerCase('tr-TR');

  // 1. Ottoman Empire & Khedivate of Egypt (Fez & Imperial Uniform)
  if (nationId === '792' || nationId === '818') {
    return PORTRAIT_ASSETS.OTTOMAN_SULTAN_1876;
  }

  // 2. East Asia (Qing Empire, Meiji Japan, Joseon Korea, Siam)
  if (
    nationId === '156' ||
    nationId === '392' ||
    nationId === '410' ||
    nationId === '764' ||
    primaryCulture === 'SINIC_HAN' ||
    primaryCulture === 'JAPANESE_YAMATO' ||
    stateReligion === 'BUDDHISM_EAST'
  ) {
    return nationId === '392'
      ? PORTRAIT_ASSETS.EAST_ASIAN_LEADER_1934
      : PORTRAIT_ASSETS.EAST_ASIAN_EMPEROR;
  }

  // 3. Qajar Iran, Bukhara, Afghanistan, Arabia, Morocco, Sokoto, Zanzibar
  if (
    nationId === '364' ||
    nationId === '860' ||
    nationId === '004' ||
    nationId === '682' ||
    nationId === '504' ||
    nationId === '566' ||
    nationId === '834' ||
    primaryCulture === 'ARABIC_LEVANT' ||
    primaryCulture === 'PERSIAN_IRANIC' ||
    stateReligion === 'ISLAM_SUNNI' ||
    stateReligion === 'ISLAM_SHIA'
  ) {
    return PORTRAIT_ASSETS.MIDEAST_MONARCH_1934;
  }

  // 4. Republics of 1876 (USA Ulysses S. Grant, French Third Republic MacMahon, Latin American Republics, Swiss)
  if (
    ideology === 'DEMOCRACY' ||
    nationId === '840' ||
    nationId === '250' ||
    nationId === '756' ||
    lowerTitle.includes('cumhurbaşkanı') ||
    lowerTitle.includes('başkan')
  ) {
    if (lowerName.includes('macmahon') || lowerName.includes('grant')) {
      return PORTRAIT_ASSETS.EUROPEAN_MARSHAL_1934;
    }
    return PORTRAIT_ASSETS.WESTERN_PRESIDENT_1934;
  }

  // 5. German Empire, Russian Empire, Austria-Hungary, British Empire, Italy, Brazil, Spain, Balkan Principalities
  if (
    nationId === '276' ||
    nationId === '643' ||
    nationId === '040' ||
    nationId === '076' ||
    nationId === '380' ||
    nationId === '724'
  ) {
    return PORTRAIT_ASSETS.EUROPEAN_MONARCH_1876;
  }

  if (
    nationId === '826' ||
    nationId === '528' ||
    nationId === '056' ||
    nationId === '752' ||
    nationId === '208'
  ) {
    return PORTRAIT_ASSETS.BRITISH_MONARCH_1934;
  }

  return PORTRAIT_ASSETS.EUROPEAN_MONARCH_1876;
}

/**
 * Resolves a historical or era-appropriate oil-painting portrait for any 1440, 1512, 1876, 1934, or 2026 ruler.
 * Returns null only when no culturally appropriate portrait exists (e.g. 1440/1512 Pre-Columbian Americas).
 */
export function getRulerPortraitAsset(
  params: ResolvePortraitParams
): RulerPortraitAsset | null {
  const {
    nationId,
    dynastyName,
    rulerName = '',
    rulerTitle = '',
    isElected,
    primaryCulture,
    stateReligion,
    ideology,
    gameMode,
  } = params;

  // 1a. 1836, 1876 & 1914 Late-Imperial / Tanzimat / Great War Scenarios
  if (gameMode === 'VICTORIA_1836' || gameMode === 'SICK_MAN_1876' || gameMode === 'GREAT_WAR_1914') {
    return resolve1876RulerPortrait(params);
  }
  // 1b. 1934, 1939 & 1950 Mid-Century Scenarios — period-authentic 1930s-1950s oil-painting portraits
  if (gameMode === 'WW2_1934' || gameMode === 'WW2_1939' || gameMode === 'COLD_WAR_1950') {
    return resolve1934RulerPortrait(params);
  }

  // 1c. 2026 Modern Scenario — region & gender-matched modern leader oil portraits
  if (gameMode !== 'EMPIRES_1440' && gameMode !== 'EMPIRES_1512' && gameMode !== 'EMPIRES_1683') {
    return resolveModern2026RulerPortrait({
      nationId,
      rulerName,
      isElected,
      primaryCulture,
      stateReligion,
      ideology,
    });
  }

  // 2. 1440, 1512 & 1683 Historical Scenarios
  const lowerName = rulerName.toLowerCase();
  const lowerTitle = rulerTitle.toLowerCase();

  // 2a. Ottoman Empire — dedicated Yavuz Sultan Selim portrait, plus conqueror portrait for Fatih, Kanuni, Genç Osman, IV. Murad
  if (nationId === '792' || dynastyName === 'Osmanoğulları') {
    if (
      lowerName.includes('yavuz') ||
      lowerName.includes('i. selim') ||
      (gameMode === 'EMPIRES_1512' && !lowerName)
    ) {
      return PORTRAIT_ASSETS.OTTOMAN_YAVUZ_SELIM;
    }
    const isConquerorSultan = OTTOMAN_CONQUEROR_NAMES.some((key) =>
      lowerName.includes(key)
    );
    return isConquerorSultan
      ? PORTRAIT_ASSETS.OTTOMAN_CONQUEROR
      : PORTRAIT_ASSETS.OTTOMAN_SULTAN;
  }

  // 2b. Pre-Columbian Americas: dedicated Inca/Aztec sovereign oil portrait
  if (
    primaryCulture === 'AMERINDIAN' ||
    stateReligion === 'INDIGENOUS_AMERICAN' ||
    nationId === '076' ||
    nationId === '484'
  ) {
    return getAmericasIndigenousRulerPortrait();
  }

  // 2c. East & Southeast Asia (Qing/Ming, Japan, Joseon, Siam, Dai Viet, Burma, Khmer, Kandy)
  if (
    nationId === '156' || nationId === '392' || nationId === '410' ||
    nationId === '764' || nationId === '704' || nationId === '104' ||
    nationId === '116' || nationId === '144' ||
    primaryCulture === 'SINIC_HAN' || primaryCulture === 'JAPANESE_YAMATO' ||
    stateReligion === 'BUDDHISM_EAST'
  ) {
    return PORTRAIT_ASSETS.EAST_ASIAN_EMPEROR;
  }

  // 2d. Muscovy / Russia & Orthodox Slavic Principalities
  if (
    nationId === '643' ||
    (primaryCulture === 'SLAVIC_EAST_SOUTH' &&
      stateReligion === 'CHRISTIAN_ORTHODOX') ||
    lowerTitle.includes('çar') ||
    lowerTitle.includes('knez')
  ) {
    return PORTRAIT_ASSETS.SLAVIC_TSAR;
  }

  // 2e. Karakoyunlu / Akkoyunlu -> Safavid transition
  if (nationId === '031') {
    return lowerTitle.includes('şah')
      ? PORTRAIT_ASSETS.EASTERN_ISLAMIC_SHAH
      : PORTRAIT_ASSETS.OTTOMAN_SULTAN;
  }

  // 2f. European & Byzantine Kingdoms / Duchies / Republics
  if (
    EUROPEAN_1440_IDS.has(nationId) ||
    primaryCulture === 'ROMANCE_LATIN' ||
    primaryCulture === 'GERMANIC_CENTRAL' ||
    primaryCulture === 'GREEK_BYZANTINE' ||
    primaryCulture === 'SLAVIC_EAST_SOUTH' ||
    stateReligion === 'CHRISTIAN_CATHOLIC' ||
    stateReligion === 'CHRISTIAN_ORTHODOX'
  ) {
    return PORTRAIT_ASSETS.EUROPEAN_MONARCH;
  }

  // 2g. Steppe Turco-Mongol Khanates (Crimea, Golden Horde, Uzbek, Kazakh, Dzungar)
  if (
    primaryCulture === 'MONGOL_STEPPE' ||
    stateReligion === 'TENGERISM_STEPPE' ||
    nationId === '804' || nationId === '902' || nationId === '860' ||
    nationId === '903' || nationId === '496' || nationId === '398'
  ) {
    return PORTRAIT_ASSETS.OTTOMAN_SULTAN;
  }

  // 2h. Middle Eastern, Persian, North African & South Asian Courts
  if (
    ISLAMIC_EAST_1440_IDS.has(nationId) ||
    primaryCulture === 'ARABIC_LEVANT' ||
    primaryCulture === 'PERSIAN_IRANIC' ||
    stateReligion === 'ISLAM_SHIA' ||
    stateReligion === 'ISLAM_SUNNI' ||
    stateReligion === 'HINDUISM_VEDIC'
  ) {
    return PORTRAIT_ASSETS.EASTERN_ISLAMIC_SHAH;
  }

  // 2i. Remaining Turkmen/Oghuz minor realms
  if (primaryCulture === 'TURKIC_OGHUZ') {
    return PORTRAIT_ASSETS.OTTOMAN_SULTAN;
  }

  return PORTRAIT_ASSETS.EUROPEAN_MONARCH;
}

// Eagerly decode local portrait artwork so iOS Safari paints immediately inside modals/drawers.
const preloadedPortraits: HTMLImageElement[] = [];
if (typeof window !== 'undefined' && typeof Image !== 'undefined') {
  Object.values(PORTRAIT_ASSETS).forEach((asset) => {
    const img = new Image();
    img.decoding = 'sync';
    img.src = asset.src;
    preloadedPortraits.push(img);
    img.decode?.().catch(() => undefined);
  });
}
