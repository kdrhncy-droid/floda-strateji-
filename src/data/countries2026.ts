import { IdeologyId, ResourceType } from '../types/game';
import countries2026Data from './json/countries2026.json';
import { getNationTag } from './nationTagRegistry';

export interface PresetCountrySeed {
  isoNumeric: string;
  tag?: string;
  name: string;
  flagCode: string;
  color: string;
  ideology: IdeologyId;
  population: number; // in thousands
  baseGdp: number;
  treasury: number;
  manpower: number;
  garrison: number;
  resource: ResourceType;
}

export const PRESET_COUNTRIES_2026: Record<string, PresetCountrySeed> = Object.fromEntries(
  Object.values(
    countries2026Data.presetCountriesByTag as Record<string, PresetCountrySeed>
  ).map((seed) => [seed.isoNumeric, seed])
);

export const TURKISH_COUNTRY_NAMES: Record<string, string> =
  countries2026Data.turkishCountryNames;

export const PALETTE_COLORS: string[] = countries2026Data.paletteColors;

const RESOURCE_LIST: ResourceType[] = [
  'KERESTE',
  'SIGIR',
  'PAMUK',
  'TAHIL',
  'DEMIR_CELIK',
  'ALTIN',
  'PETROL',
  'DOGALGAZ',
  'NADIR_TOPRAK',
  'TICARET_BOGAZI',
  'YARI_ILETKEN',
  'FINANS_MERKEZI',
];

const IDEOLOGY_LIST: IdeologyId[] = [
  'DEMOCRACY',
  'AUTHORITARIAN',
  'MONARCHY',
  'SOCIALIST',
  'MILITARY_JUNTA',
  'TECHNO_CORPORATISM',
];

const ISO_NUMERIC_TO_FLAG_CODE: Record<string, string> = {
  '004': 'AF', '008': 'AL', '024': 'AO', '044': 'BS', '048': 'BH', '050': 'BD',
  '051': 'AM', '064': 'BT', '068': 'BO', '070': 'BA', '072': 'BW', '084': 'BZ',
  '090': 'SB', '096': 'BN', '104': 'MM', '108': 'BI', '112': 'BY', '116': 'KH',
  '120': 'CM', '140': 'CF', '144': 'LK', '148': 'TD', '158': 'TW', '178': 'CG',
  '180': 'CD', '188': 'CR', '191': 'HR', '192': 'CU', '196': 'CY', '203': 'CZ',
  '204': 'BJ', '208': 'DK', '214': 'DO', '218': 'EC', '222': 'SV', '226': 'GQ',
  '231': 'ET', '232': 'ER', '233': 'EE', '238': 'FK', '242': 'FJ', '246': 'FI',
  '262': 'DJ', '266': 'GA', '268': 'GE', '270': 'GM', '275': 'PS', '288': 'GH',
  '292': 'GI', '304': 'GL', '320': 'GT', '324': 'GN', '328': 'GY', '332': 'HT',
  '340': 'HN', '352': 'IS', '368': 'IQ', '372': 'IE', '383': 'XK', '384': 'CI',
  '388': 'JM', '400': 'JO', '404': 'KE', '414': 'KW', '417': 'KG', '418': 'LA',
  '422': 'LB', '426': 'LS', '428': 'LV', '430': 'LR', '434': 'LY', '440': 'LT',
  '442': 'LU', '450': 'MG', '454': 'MW', '458': 'MY', '466': 'ML', '470': 'MT',
  '478': 'MR', '496': 'MN', '498': 'MD', '499': 'ME', '508': 'MZ', '512': 'OM',
  '516': 'NA', '524': 'NP', '540': 'NC', '548': 'VU', '554': 'NZ', '558': 'NI',
  '562': 'NE', '591': 'PA', '598': 'PG', '600': 'PY', '608': 'PH', '624': 'GW',
  '626': 'TL', '630': 'PR', '634': 'QA', '646': 'RW', '686': 'SN', '694': 'SL',
  '702': 'SG', '703': 'SK', '705': 'SI', '706': 'SO', '716': 'ZW', '728': 'SS',
  '729': 'SD', '732': 'EH', '740': 'SR', '748': 'SZ', '760': 'SY', '762': 'TJ',
  '768': 'TG', '780': 'TT', '784': 'AE', '788': 'TN', '795': 'TM', '800': 'UG',
  '807': 'MK', '834': 'TZ', '854': 'BF', '858': 'UY', '860': 'UZ', '862': 'VE',
  '887': 'YE', '894': 'ZM', '90174': 'XK',
};

export function buildSeedForFeature(
  isoId: string,
  rawName: string,
  index: number
): PresetCountrySeed {
  const paddedId = isoId.padStart(3, '0');
  if (PRESET_COUNTRIES_2026[paddedId]) {
    return PRESET_COUNTRIES_2026[paddedId];
  }
  if (PRESET_COUNTRIES_2026[isoId]) {
    return PRESET_COUNTRIES_2026[isoId];
  }

  const trName = TURKISH_COUNTRY_NAMES[rawName] || rawName || `Bölge-${isoId}`;
  const hash = (parseInt(isoId, 10) || index * 31) + rawName.length * 17;

  return {
    isoNumeric: paddedId,
    tag: getNationTag(paddedId, '2026'),
    name: trName,
    flagCode:
      ISO_NUMERIC_TO_FLAG_CODE[paddedId] ||
      ISO_NUMERIC_TO_FLAG_CODE[isoId] ||
      `F${paddedId.slice(-2)}`,
    color: PALETTE_COLORS[hash % PALETTE_COLORS.length],
    ideology: IDEOLOGY_LIST[hash % IDEOLOGY_LIST.length],
    population: 8500 + (hash % 32) * 1400,
    baseGdp: 65 + (hash % 75),
    treasury: 1200 + (hash % 15) * 110,
    manpower: 28000 + (hash % 25) * 1200,
    garrison: 14000 + (hash % 14) * 900,
    resource: RESOURCE_LIST[hash % RESOURCE_LIST.length],
  };
}
