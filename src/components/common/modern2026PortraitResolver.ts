import modernEuropeWestPortrait from '../../assets/images/modern_leader_europe_west_1796839783990.jpg';
import modernEuropeFemalePortrait from '../../assets/images/modern_european_female_1796994294426.jpg';
import modernMideastTurkPortrait from '../../assets/images/modern_leader_mideast_turk_1796839782041.jpg';
import modernEastAsiaFemalePortrait from '../../assets/images/modern_leader_east_asia_1796839782357.jpg';
import modernEastAsiaMalePortrait from '../../assets/images/modern_east_asian_male_1796994293787.jpg';
import modernSlavicEurasiaPortrait from '../../assets/images/modern_slavic_president_1796994294239.jpg';
import americasIndigenousRulerPortrait from '../../assets/images/americas_indigenous_ruler_1796839784702.jpg';
import modernStatesmanPortrait from '../../assets/images/modern_global_statesman_clean_1796994338216.jpg';
import easternIslamicShahPortrait from '../../assets/images/eastern_islamic_shah_portrait_1795804990214.jpg';
import mideastMonarch1934Portrait from '../../assets/images/ruler_1934_mideast_monarch.jpg';
import eastAsianEmperorPortrait from '../../assets/images/east_asian_emperor_portrait_1795804989225.jpg';
import type {
  CultureId,
  IdeologyId,
  ReligionId,
} from '../../types/game';

export interface ModernOrAmericasPortraitAsset {
  id:
    | 'MODERN_EUROPE_WEST'
    | 'MODERN_EUROPE_FEMALE'
    | 'MODERN_MIDEAST_TURK'
    | 'MODERN_EAST_ASIA'
    | 'MODERN_EAST_ASIA_MALE'
    | 'MODERN_SLAVIC_EURASIA'
    | 'MODERN_STATESMAN'
    | 'AMERICAS_INDIGENOUS_RULER'
    | 'EASTERN_ISLAMIC_SHAH'
    | 'MIDEAST_MONARCH_1934'
    | 'EAST_ASIAN_EMPEROR';
  src: string;
  objectPosition: string;
  imageClassName?: string;
  caption: string;
}

const MODERN_EUROPE_WEST_IDS = new Set([
  '276', // Almanya
  '250', // Fransa
  '380', // İtalya
  '724', // İspanya
  '826', // Birleşik Krallık
  '620', // Portekiz
  '528', // Hollanda
  '056', // Belçika
  '040', // Avusturya
  '756', // İsviçre
  '752', // İsveç
  '578', // Norveç
  '208', // Danimarka
  '246', // Finlandiya
  '372', // İrlanda
  '300', // Yunanistan
  '196', // Kıbrıs
  '705', // Slovenya
  '008', // Arnavutluk
  '90174', // Kosova
  '352', // İzlanda
  '442', // Lüksemburg
  '470', // Malta
  '124', // Kanada
  '036', // Avustralya
  '554', // Yeni Zelanda
]);

const MODERN_SLAVIC_EURASIA_IDS = new Set([
  '643', // Rusya
  '804', // Ukrayna
  '112', // Belarus
  '616', // Polonya
  '203', // Çekya
  '703', // Slovakya
  '348', // Macaristan
  '642', // Romanya
  '100', // Bulgaristan
  '688', // Sırbistan
  '191', // Hırvatistan
  '070', // Bosna-Hersek
  '807', // Kuzey Makedonya
  '499', // Karadağ
  '498', // Moldova
  '440', // Litvanya
  '428', // Letonya
  '233', // Estonya
  '268', // Gürcistan
  '051', // Ermenistan
  '398', // Kazakistan
  '860', // Özbekistan
  '795', // Türkmenistan
  '417', // Kırgızistan
  '762', // Tacikistan
]);

const MODERN_EAST_ASIA_IDS = new Set([
  '156', // Çin
  '392', // Japonya
  '410', // Güney Kore
  '408', // Kuzey Kore
  '158', // Tayvan
  '704', // Vietnam
  '764', // Tayland
  '360', // Endonezya
  '458', // Malezya
  '608', // Filipinler
  '702', // Singapur
  '104', // Myanmar
  '116', // Kamboçya
  '418', // Laos
  '496', // Moğolistan
]);

const MODERN_TURKIC_MED_IDS = new Set([
  '792', // Türkiye
  '031', // Azerbaycan
]);

const MODERN_ARAB_MONARCHY_IDS = new Set([
  '682', // Suudi Arabistan
  '784', // BAE
  '634', // Katar
  '512', // Umman
  '414', // Kuveyt
  '048', // Bahreyn
  '400', // Ürdün
  '504', // Fas
]);

const FEMALE_LEADER_NAME_PATTERN =
  /(?:^|[\s.-])(giorgia|claudia|maia|vjosa|nataša|natasa|gordana|mette|dina|sanae|paetongtarn|kaja|ursula|ingrida|evika|zuzana|katalin|katrin|sophie|camille|elena|anna|maria|claire|elisabeth|elizabeth|margaret|yingluck)(?:$|[\s.-])/i;

function isFemaleModernRuler(rulerName?: string): boolean {
  if (!rulerName) return false;
  return FEMALE_LEADER_NAME_PATTERN.test(rulerName.toLocaleLowerCase('tr-TR'));
}

export const EXTRA_PORTRAIT_ASSETS: Record<
  ModernOrAmericasPortraitAsset['id'],
  ModernOrAmericasPortraitAsset
> = {
  MODERN_EUROPE_WEST: {
    id: 'MODERN_EUROPE_WEST',
    src: modernEuropeWestPortrait,
    objectPosition: '50% 20%',
    imageClassName: 'scale-[1.03]',
    caption: '2026 Avrupa Devlet Lideri',
  },
  MODERN_EUROPE_FEMALE: {
    id: 'MODERN_EUROPE_FEMALE',
    src: modernEuropeFemalePortrait,
    objectPosition: '50% 18%',
    caption: '2026 Kadın Devlet Lideri',
  },
  MODERN_MIDEAST_TURK: {
    id: 'MODERN_MIDEAST_TURK',
    src: modernMideastTurkPortrait,
    objectPosition: '50% 17%',
    imageClassName: 'scale-[1.03]',
    caption: '2026 Cumhurbaşkanı',
  },
  MODERN_EAST_ASIA: {
    id: 'MODERN_EAST_ASIA',
    src: modernEastAsiaFemalePortrait,
    objectPosition: '50% 18%',
    imageClassName: 'scale-[1.03]',
    caption: '2026 Doğu Asya Kadın Devlet Lideri',
  },
  MODERN_EAST_ASIA_MALE: {
    id: 'MODERN_EAST_ASIA_MALE',
    src: modernEastAsiaMalePortrait,
    objectPosition: '50% 18%',
    caption: '2026 Doğu Asya Devlet Lideri',
  },
  MODERN_SLAVIC_EURASIA: {
    id: 'MODERN_SLAVIC_EURASIA',
    src: modernSlavicEurasiaPortrait,
    objectPosition: '50% 18%',
    caption: '2026 Avrasya Devlet Başkanı',
  },
  MODERN_STATESMAN: {
    id: 'MODERN_STATESMAN',
    src: modernStatesmanPortrait,
    objectPosition: '50% 18%',
    caption: 'Modern Devlet Lideri',
  },
  AMERICAS_INDIGENOUS_RULER: {
    id: 'AMERICAS_INDIGENOUS_RULER',
    src: americasIndigenousRulerPortrait,
    objectPosition: '50% 24%',
    imageClassName: 'scale-[1.22]',
    caption: 'Amerika İmparatoru & Hükümdarı',
  },
  EASTERN_ISLAMIC_SHAH: {
    id: 'EASTERN_ISLAMIC_SHAH',
    src: easternIslamicShahPortrait,
    objectPosition: '50% 18%',
    caption: 'Doğu & İslam Hükümdarı',
  },
  MIDEAST_MONARCH_1934: {
    id: 'MIDEAST_MONARCH_1934',
    src: mideastMonarch1934Portrait,
    objectPosition: '50% 18%',
    imageClassName: 'scale-[1.05]',
    caption: 'Orta Doğu Hükümdarı',
  },
  EAST_ASIAN_EMPEROR: {
    id: 'EAST_ASIAN_EMPEROR',
    src: eastAsianEmperorPortrait,
    objectPosition: '50% 20%',
    imageClassName: 'scale-[1.1]',
    caption: 'Doğu Asya İmparatoru',
  },
};

export function resolveModern2026RulerPortrait(params: {
  nationId: string;
  rulerName?: string;
  isElected?: boolean;
  primaryCulture?: CultureId;
  stateReligion?: ReligionId;
  ideology?: IdeologyId;
}): ModernOrAmericasPortraitAsset {
  const { nationId, rulerName, isElected, primaryCulture, stateReligion, ideology } =
    params;
  const isFemale = isFemaleModernRuler(rulerName);

  if (MODERN_TURKIC_MED_IDS.has(nationId)) {
    return isFemale
      ? EXTRA_PORTRAIT_ASSETS.MODERN_EUROPE_FEMALE
      : EXTRA_PORTRAIT_ASSETS.MODERN_MIDEAST_TURK;
  }
  if (
    MODERN_ARAB_MONARCHY_IDS.has(nationId) ||
    (ideology === 'MONARCHY' &&
      !isElected &&
      (primaryCulture === 'ARABIC_LEVANT' || primaryCulture === 'PERSIAN_IRANIC'))
  ) {
    return EXTRA_PORTRAIT_ASSETS.MIDEAST_MONARCH_1934;
  }
  if (
    MODERN_EAST_ASIA_IDS.has(nationId) ||
    primaryCulture === 'SINIC_HAN' ||
    primaryCulture === 'JAPANESE_YAMATO' ||
    stateReligion === 'BUDDHISM_EAST'
  ) {
    return isFemale
      ? EXTRA_PORTRAIT_ASSETS.MODERN_EAST_ASIA
      : EXTRA_PORTRAIT_ASSETS.MODERN_EAST_ASIA_MALE;
  }
  if (isFemale) {
    return EXTRA_PORTRAIT_ASSETS.MODERN_EUROPE_FEMALE;
  }
  if (
    MODERN_SLAVIC_EURASIA_IDS.has(nationId) ||
    primaryCulture === 'SLAVIC_EAST_SOUTH'
  ) {
    return EXTRA_PORTRAIT_ASSETS.MODERN_SLAVIC_EURASIA;
  }
  if (
    MODERN_EUROPE_WEST_IDS.has(nationId) ||
    primaryCulture === 'GERMANIC_CENTRAL' ||
    primaryCulture === 'GREEK_BYZANTINE'
  ) {
    return EXTRA_PORTRAIT_ASSETS.MODERN_EUROPE_WEST;
  }
  return EXTRA_PORTRAIT_ASSETS.MODERN_STATESMAN;
}

export function getAmericasIndigenousRulerPortrait(): ModernOrAmericasPortraitAsset {
  return EXTRA_PORTRAIT_ASSETS.AMERICAS_INDIGENOUS_RULER;
}

const preloadedExtraPortraits: HTMLImageElement[] = [];
if (typeof window !== 'undefined' && typeof Image !== 'undefined') {
  Object.values(EXTRA_PORTRAIT_ASSETS).forEach((asset) => {
    const img = new Image();
    img.decoding = 'sync';
    img.src = asset.src;
    preloadedExtraPortraits.push(img);
    img.decode?.().catch(() => undefined);
  });
}
