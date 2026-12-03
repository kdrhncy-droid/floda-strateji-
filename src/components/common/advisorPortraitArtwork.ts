import {
  AdvisorSlotId,
  CultureId,
  GameModeId,
  ReligionId,
} from '../../types/game';

import adv01 from '../../assets/images/advisors/advisor_portrait_01.jpg';
import adv02 from '../../assets/images/advisors/advisor_portrait_02.jpg';
import adv03 from '../../assets/images/advisors/advisor_portrait_03.jpg';
import adv04 from '../../assets/images/advisors/advisor_portrait_04.jpg';
import adv05 from '../../assets/images/advisors/advisor_portrait_05.jpg';
import adv06 from '../../assets/images/advisors/advisor_portrait_06.jpg';
import adv07 from '../../assets/images/advisors/advisor_portrait_07.jpg';
import adv08 from '../../assets/images/advisors/advisor_portrait_08.jpg';
import adv09 from '../../assets/images/advisors/advisor_portrait_09.jpg';
import adv10 from '../../assets/images/advisors/advisor_portrait_10.jpg';

import ottomanSultan from '../../assets/images/ottoman_sultan_portrait_1795804192269.jpg';
import ottomanConqueror from '../../assets/images/ottoman_conqueror_portrait_1795804983781.jpg';
import europeanMonarch from '../../assets/images/european_monarch_portrait_1795804985333.jpg';
import slavicTsar from '../../assets/images/slavic_tsar_portrait_1795804988141.jpg';
import easternShah from '../../assets/images/eastern_islamic_shah_portrait_1795804990214.jpg';
import eastAsianEmperor from '../../assets/images/east_asian_emperor_portrait_1795804989225.jpg';
import modernStatesman from '../../assets/images/modern_statesman_portrait_1795804990800.jpg';
import westernPres1934 from '../../assets/images/ruler_1934_western_president.jpg';
import britishMonarch1934 from '../../assets/images/ruler_1934_british_monarch.jpg';
import sovietPremier1934 from '../../assets/images/ruler_1934_soviet_premier.jpg';
import europeanMarshal1934 from '../../assets/images/ruler_1934_european_marshal.jpg';
import eastAsianLeader1934 from '../../assets/images/ruler_1934_east_asian_leader.jpg';
import mideastMonarch1934 from '../../assets/images/ruler_1934_mideast_monarch.jpg';
import reichChancellor1934 from '../../assets/images/ruler_1934_reich_chancellor.jpg';
import era1Infantry from '../../assets/images/unit_era1_medieval_infantry_1795830738797.jpg';
import era2Sipahi from '../../assets/images/unit_era2_gunpowder_sipahi_1795830740837.jpg';
import era3Infantry from '../../assets/images/unit_era3_industrial_infantry_1795830743151.jpg';
import era4Commando from '../../assets/images/unit_era4_modern_commando_clean_1795830770768.jpg';

export interface AdvisorPortraitSpec {
  id: string;
  src: string;
  objectPosition: string;
  scaleClass: string;
  filterStyle?: string;
  preferredSlots: readonly AdvisorSlotId[];
  culturalSphere: 'ISLAMIC_EAST' | 'EUROPEAN_SLAVIC' | 'EAST_ASIAN' | 'MODERN_GLOBAL';
}

/**
 * 28 distinct oil-painted Court Advisor portraits spanning Administrative, Economic,
 * Innovation, and Military council roles across cultural spheres and historical eras.
 */
export const ADVISOR_PORTRAIT_GALLERY: readonly AdvisorPortraitSpec[] = [
  {
    id: 'vizier_grand_emerald',
    src: adv01,
    objectPosition: '50% 22%',
    scaleClass: 'scale-[1.06]',
    preferredSlots: ['ADMINISTRATIVE', 'INNOVATION'],
    culturalSphere: 'ISLAMIC_EAST',
  },
  {
    id: 'defterdar_burgundy',
    src: adv02,
    objectPosition: '50% 20%',
    scaleClass: 'scale-[1.08]',
    preferredSlots: ['ECONOMIC', 'ADMINISTRATIVE'],
    culturalSphere: 'ISLAMIC_EAST',
  },
  {
    id: 'kazasker_astronomer',
    src: adv03,
    objectPosition: '50% 20%',
    scaleClass: 'scale-[1.08]',
    preferredSlots: ['INNOVATION', 'ADMINISTRATIVE'],
    culturalSphere: 'ISLAMIC_EAST',
  },
  {
    id: 'serasker_steel_pasha',
    src: adv04,
    objectPosition: '50% 20%',
    scaleClass: 'scale-[1.08]',
    preferredSlots: ['MILITARY', 'ADMINISTRATIVE'],
    culturalSphere: 'ISLAMIC_EAST',
  },
  {
    id: 'persian_sapphire_vizier',
    src: adv05,
    objectPosition: '50% 20%',
    scaleClass: 'scale-[1.08]',
    preferredSlots: ['ADMINISTRATIVE', 'ECONOMIC'],
    culturalSphere: 'ISLAMIC_EAST',
  },
  {
    id: 'levantine_financier',
    src: adv06,
    objectPosition: '50% 20%',
    scaleClass: 'scale-[1.08]',
    preferredSlots: ['ECONOMIC', 'INNOVATION'],
    culturalSphere: 'ISLAMIC_EAST',
  },
  {
    id: 'timurid_polymath',
    src: adv07,
    objectPosition: '50% 20%',
    scaleClass: 'scale-[1.08]',
    preferredSlots: ['INNOVATION', 'ECONOMIC'],
    culturalSphere: 'ISLAMIC_EAST',
  },
  {
    id: 'mamluk_cavalry_emir',
    src: adv08,
    objectPosition: '50% 20%',
    scaleClass: 'scale-[1.08]',
    preferredSlots: ['MILITARY'],
    culturalSphere: 'ISLAMIC_EAST',
  },
  {
    id: 'renaissance_chancellor',
    src: adv09,
    objectPosition: '50% 22%',
    scaleClass: 'scale-[1.15]',
    preferredSlots: ['ADMINISTRATIVE', 'INNOVATION'],
    culturalSphere: 'EUROPEAN_SLAVIC',
  },
  {
    id: 'venetian_treasurer',
    src: adv10,
    objectPosition: '50% 20%',
    scaleClass: 'scale-[1.12]',
    preferredSlots: ['ECONOMIC', 'ADMINISTRATIVE'],
    culturalSphere: 'EUROPEAN_SLAVIC',
  },
  {
    id: 'sipahi_commandant',
    src: era2Sipahi,
    objectPosition: '50% 18%',
    scaleClass: 'scale-[1.18]',
    preferredSlots: ['MILITARY'],
    culturalSphere: 'ISLAMIC_EAST',
  },
  {
    id: 'medieval_knight_marshal',
    src: era1Infantry,
    objectPosition: '50% 18%',
    scaleClass: 'scale-[1.18]',
    preferredSlots: ['MILITARY'],
    culturalSphere: 'EUROPEAN_SLAVIC',
  },
  {
    id: 'industrial_staff_general',
    src: era3Infantry,
    objectPosition: '50% 18%',
    scaleClass: 'scale-[1.16]',
    preferredSlots: ['MILITARY'],
    culturalSphere: 'MODERN_GLOBAL',
  },
  {
    id: 'modern_special_commander',
    src: era4Commando,
    objectPosition: '50% 18%',
    scaleClass: 'scale-[1.16]',
    preferredSlots: ['MILITARY'],
    culturalSphere: 'MODERN_GLOBAL',
  },
  {
    id: 'eastern_court_minister',
    src: easternShah,
    objectPosition: '50% 18%',
    scaleClass: 'scale-[1.1]',
    filterStyle: 'sepia(0.14) saturate(0.92)',
    preferredSlots: ['ADMINISTRATIVE', 'INNOVATION'],
    culturalSphere: 'ISLAMIC_EAST',
  },
  {
    id: 'imperial_divan_elder',
    src: ottomanSultan,
    objectPosition: '50% 18%',
    scaleClass: 'scale-[1.12]',
    filterStyle: 'hue-rotate(-14deg) saturate(0.88)',
    preferredSlots: ['ADMINISTRATIVE', 'ECONOMIC'],
    culturalSphere: 'ISLAMIC_EAST',
  },
  {
    id: 'imperial_frontier_bey',
    src: ottomanConqueror,
    objectPosition: '50% 17%',
    scaleClass: 'scale-[1.12]',
    filterStyle: 'sepia(0.18) contrast(1.04)',
    preferredSlots: ['MILITARY', 'ADMINISTRATIVE'],
    culturalSphere: 'ISLAMIC_EAST',
  },
  {
    id: 'mideast_royal_minister',
    src: mideastMonarch1934,
    objectPosition: '50% 18%',
    scaleClass: 'scale-[1.08]',
    preferredSlots: ['ADMINISTRATIVE', 'ECONOMIC'],
    culturalSphere: 'ISLAMIC_EAST',
  },
  {
    id: 'european_privy_councillor',
    src: europeanMonarch,
    objectPosition: '50% 18%',
    scaleClass: 'scale-[1.12]',
    filterStyle: 'sepia(0.15) saturate(0.9)',
    preferredSlots: ['ADMINISTRATIVE', 'INNOVATION'],
    culturalSphere: 'EUROPEAN_SLAVIC',
  },
  {
    id: 'slavic_boyar_minister',
    src: slavicTsar,
    objectPosition: '50% 18%',
    scaleClass: 'scale-[1.1]',
    preferredSlots: ['ADMINISTRATIVE', 'MILITARY'],
    culturalSphere: 'EUROPEAN_SLAVIC',
  },
  {
    id: 'european_field_marshal',
    src: europeanMarshal1934,
    objectPosition: '50% 18%',
    scaleClass: 'scale-[1.08]',
    preferredSlots: ['MILITARY'],
    culturalSphere: 'EUROPEAN_SLAVIC',
  },
  {
    id: 'royal_exchequer_lord',
    src: britishMonarch1934,
    objectPosition: '50% 18%',
    scaleClass: 'scale-[1.1]',
    preferredSlots: ['ECONOMIC', 'INNOVATION'],
    culturalSphere: 'EUROPEAN_SLAVIC',
  },
  {
    id: 'east_asian_grand_secretary',
    src: eastAsianEmperor,
    objectPosition: '50% 20%',
    scaleClass: 'scale-[1.12]',
    preferredSlots: ['ADMINISTRATIVE', 'INNOVATION'],
    culturalSphere: 'EAST_ASIAN',
  },
  {
    id: 'east_asian_minister',
    src: eastAsianLeader1934,
    objectPosition: '50% 18%',
    scaleClass: 'scale-[1.08]',
    preferredSlots: ['ECONOMIC', 'MILITARY'],
    culturalSphere: 'EAST_ASIAN',
  },
  {
    id: 'modern_cabinet_minister',
    src: modernStatesman,
    objectPosition: '50% 18%',
    scaleClass: 'scale-[1.08]',
    preferredSlots: ['ADMINISTRATIVE', 'ECONOMIC'],
    culturalSphere: 'MODERN_GLOBAL',
  },
  {
    id: 'western_treasury_secretary',
    src: westernPres1934,
    objectPosition: '50% 18%',
    scaleClass: 'scale-[1.08]',
    preferredSlots: ['ECONOMIC', 'INNOVATION'],
    culturalSphere: 'MODERN_GLOBAL',
  },
  {
    id: 'commissar_industry_planner',
    src: sovietPremier1934,
    objectPosition: '50% 18%',
    scaleClass: 'scale-[1.08]',
    preferredSlots: ['ECONOMIC', 'ADMINISTRATIVE'],
    culturalSphere: 'MODERN_GLOBAL',
  },
  {
    id: 'continental_science_director',
    src: reichChancellor1934,
    objectPosition: '50% 18%',
    scaleClass: 'scale-[1.1]',
    filterStyle: 'sepia(0.16) contrast(1.03)',
    preferredSlots: ['INNOVATION'],
    culturalSphere: 'MODERN_GLOBAL',
  },
];

function resolveDesiredSphere(
  culture?: CultureId,
  religion?: ReligionId,
  gameMode?: GameModeId
): AdvisorPortraitSpec['culturalSphere'] {
  if (
    gameMode === 'STANDARD_2026' ||
    gameMode === 'WW2_1934' ||
    gameMode === 'GLOBAL_COALITION_CRISIS' ||
    gameMode === 'ECONOMIC_HEGEMONY' ||
    gameMode === 'SANDBOX_EMPIRE'
  ) {
    return 'MODERN_GLOBAL';
  }
  if (culture === 'SINIC_HAN' || culture === 'JAPANESE_YAMATO') {
    return 'EAST_ASIAN';
  }
  if (
    culture === 'TURKIC_OGHUZ' ||
    culture === 'MONGOL_STEPPE' ||
    culture === 'ARABIC_LEVANT' ||
    culture === 'PERSIAN_IRANIC' ||
    religion === 'ISLAM_SUNNI' ||
    religion === 'ISLAM_SHIA'
  ) {
    return 'ISLAMIC_EAST';
  }
  return 'EUROPEAN_SLAVIC';
}

export function resolveAdvisorPortraitAsset(params: {
  advisorId: string;
  slot: AdvisorSlotId;
  portraitVariant: number;
  culture?: CultureId;
  religion?: ReligionId;
  gameMode?: GameModeId;
  excludeSrc?: string;
}): AdvisorPortraitSpec {
  const {
    advisorId,
    slot,
    portraitVariant,
    culture,
    religion,
    gameMode,
    excludeSrc,
  } = params;

  const sphere = resolveDesiredSphere(culture, religion, gameMode);

  // Rank gallery portraits so role-matching & culture-matching portraits come first,
  // while keeping all 28 portraits reachable and never duplicating the active ruler's portrait!
  const nonRulerPool = ADVISOR_PORTRAIT_GALLERY.filter(
    (p) => !excludeSrc || p.src !== excludeSrc
  );
  const pool = nonRulerPool.length > 0 ? nonRulerPool : ADVISOR_PORTRAIT_GALLERY;

  const preferred = pool.filter(
    (p) => p.culturalSphere === sphere && p.preferredSlots.includes(slot)
  );
  const sphereAny = pool.filter((p) => p.culturalSphere === sphere);
  const slotAny = pool.filter((p) => p.preferredSlots.includes(slot));

  // Build deduplicated ordered candidate list across all 28 portraits
  const seen = new Set<string>();
  const ordered: AdvisorPortraitSpec[] = [];
  for (const group of [preferred, sphereAny, slotAny, pool]) {
    for (const item of group) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        ordered.push(item);
      }
    }
  }

  let hash = Math.max(0, Math.floor(portraitVariant || 0));
  for (let i = 0; i < advisorId.length; i++) {
    hash = (Math.imul(hash ^ advisorId.charCodeAt(i), 16777619)) >>> 0;
  }
  const pickIdx = (Math.abs(portraitVariant) * 3 + (hash % 5)) % ordered.length;
  return ordered[pickIdx] || ordered[0];
}
