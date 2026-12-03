import { RELIGIONS, resolveTerritoryReligion } from '../data/religionAndCultureData';
import {
  AdvisorSlotId,
  BattleDoctrineId,
  CourtAdvisor,
  CourtAdvisorBonus,
  CultureId,
  GameModeId,
  Nation,
  ReligionId,
  Territory,
} from '../types/game';
import { sound } from '../utils/soundEngine';
import { getGameYearFromTick } from './dynastyAndSuccessionEngine';

function readLegacyPoints(nation: Pick<Nation, 'legacyPoints'> | null | undefined): number {
  if (!nation) return 0;
  if (typeof nation.legacyPoints === 'number' && Number.isFinite(nation.legacyPoints)) {
    return Math.max(0, Number(nation.legacyPoints.toFixed(2)));
  }
  return 24;
}

function readLegacyTier(
  nation: Pick<Nation, 'civilizationLegacies'> | null | undefined,
  id: NonNullable<keyof NonNullable<Nation['civilizationLegacies']>>
): number {
  const raw = nation?.civilizationLegacies?.[id] ?? 0;
  return Math.max(0, Math.min(3, Math.floor(raw)));
}

export const ADVISOR_SLOTS: readonly AdvisorSlotId[] = [
  'ADMINISTRATIVE',
  'ECONOMIC',
  'INNOVATION',
  'MILITARY',
] as const;

export interface BattleDoctrineDefinition {
  id: BattleDoctrineId;
  name: string;
  shortDesc: string;
  attackBonusPct: number;
  defenseBonusPct: number;
}

export const BATTLE_DOCTRINES: Record<BattleDoctrineId, BattleDoctrineDefinition> = {
  CAREFUL_ADVANCE: {
    id: 'CAREFUL_ADVANCE',
    name: 'Dengeli Nizâm',
    shortDesc: 'Taarruz +%2 · Savunma +%2',
    attackBonusPct: 2,
    defenseBonusPct: 2,
  },
  SHOCK_ASSAULT: {
    id: 'SHOCK_ASSAULT',
    name: 'Yıldırım Taarruzu',
    shortDesc: 'Taarruz +%5 · Savunma -%2',
    attackBonusPct: 5,
    defenseBonusPct: -2,
  },
  IRON_DEFENSE: {
    id: 'IRON_DEFENSE',
    name: 'Tahkimli Müdafaa',
    shortDesc: 'Savunma +%5 · Taarruz -%1',
    attackBonusPct: -1,
    defenseBonusPct: 5,
  },
};

export function getAdvisorSlotTitle(
  slot: AdvisorSlotId,
  gameMode: GameModeId
): string {
  const isImperial =
    gameMode === 'EMPIRES_1440' ||
    gameMode === 'EMPIRES_1512' ||
    gameMode === 'SICK_MAN_1876';
  switch (slot) {
    case 'ADMINISTRATIVE':
      return isImperial ? 'İdari Danışman (Sadrazam)' : 'İdari Danışman';
    case 'ECONOMIC':
      return isImperial ? 'Ekonomi Danışmanı (Başdefterdar)' : 'Ekonomi Danışmanı';
    case 'INNOVATION':
      return isImperial ? 'İnovasyon Danışmanı (Kazasker)' : 'İnovasyon Danışmanı';
    case 'MILITARY':
      return isImperial ? 'Askerî Danışman (Serasker)' : 'Askerî Danışman';
  }
}

const CULTURE_ADVISOR_NAMES: Record<string, { first: string[]; last: string[] }> = {
  TURKIC_ANATOLIAN: {
    first: ['Çandarlı', 'Zağanos', 'Kemankeş', 'Köprülü', 'Lütfi', 'Sokullu', 'Pîrî', 'Katip', 'Nişancı', 'Mimar', ' Halil', 'İbrahim'],
    last: ['Paşa', 'Çelebi', 'Efendi', 'Bey', 'zade Mehmet', 'Mustafa', 'Ahmet', 'Sinan', 'Mahmut'],
  },
  ARABIC_LEVANT: {
    first: ['İbn', 'Takıyyüddin', 'Şemseddin', 'Kemaleddin', 'Fahreddin', 'Nasır', 'Halil'],
    last: ['Haldun', 'el-Makrizi', 'el-Ömeri', 'Mansur', 'eş-Şirazi', 'Barakat'],
  },
  PERSIAN_IRANIAN: {
    first: ['Hace', 'Nizam', 'Gıyaseddin', 'Mirza', 'Emin', 'Rüstem'],
    last: ['Reşidüddin', 'Tûsî', 'Kaşânî', 'İsfahânî', 'Şirâzî', 'Tebrizî'],
  },
  SLAVIC_EAST: {
    first: ['Afanasiy', 'Mikhail', 'Boris', 'Pyotr', 'Dmitriy', 'Alexei', 'Ivan'],
    last: ['Ordin', 'Vorotynsky', 'Morozov', 'Golitsyn', 'Shuvalov', 'Suvorov'],
  },
  EAST_ASIAN: {
    first: ['Zhang', 'Yu', 'Li', 'Wang', 'Xu', 'Chen', 'Hayashi'],
    last: ['Juzheng', 'Qian', 'Guangqi', 'Yangming', 'Hongzhang', 'Razan'],
  },
  DEFAULT_WESTERN: {
    first: ['Lorenzo', 'Jean-Baptiste', 'ambrosio', 'Heinrich', 'Thomas', 'Guillaume', 'Alfonso', 'Jakob'],
    last: ['Colbert', 'Miranda', 'Fugger', 'Cromwell', 'de Witt', 'Mendoza', 'Sully', 'Parmentier'],
  },
};

function pickCulturePool(culture?: CultureId, religion?: ReligionId) {
  if (culture === 'TURKIC_OGHUZ' || culture === 'MONGOL_STEPPE') {
    return CULTURE_ADVISOR_NAMES.TURKIC_ANATOLIAN;
  }
  if (culture === 'ARABIC_LEVANT') return CULTURE_ADVISOR_NAMES.ARABIC_LEVANT;
  if (culture === 'PERSIAN_IRANIC') return CULTURE_ADVISOR_NAMES.PERSIAN_IRANIAN;
  if (culture === 'SLAVIC_EAST_SOUTH') return CULTURE_ADVISOR_NAMES.SLAVIC_EAST;
  if (culture === 'SINIC_HAN' || culture === 'JAPANESE_YAMATO') {
    return CULTURE_ADVISOR_NAMES.EAST_ASIAN;
  }
  if (religion === 'ISLAM_SUNNI' || religion === 'ISLAM_SHIA') {
    return CULTURE_ADVISOR_NAMES.TURKIC_ANATOLIAN;
  }
  return CULTURE_ADVISOR_NAMES.DEFAULT_WESTERN;
}

const SLOT_BONUS_TEMPLATES: Record<
  AdvisorSlotId,
  ReadonlyArray<[CourtAdvisorBonus, CourtAdvisorBonus]>
> = {
  ADMINISTRATIVE: [
    [
      { kind: 'CONSTRUCTION_COST', baseValue: 5.5 },
      { kind: 'CONSTRUCTION_SPEED', baseValue: 8.0 },
    ],
    [
      { kind: 'ASSIMILATION_SPEED', baseValue: 9.0 },
      { kind: 'CONSTRUCTION_COST', baseValue: 4.5 },
    ],
    [
      { kind: 'CONSTRUCTION_SPEED', baseValue: 9.5 },
      { kind: 'ASSIMILATION_SPEED', baseValue: 7.5 },
    ],
  ],
  ECONOMIC: [
    [
      { kind: 'ECONOMY_INVEST_COST', baseValue: 6.0 },
      { kind: 'PRODUCTION_INCOME', baseValue: 4.5 },
    ],
    [
      { kind: 'TAX_EFFICIENCY', baseValue: 4.5 },
      { kind: 'ECONOMY_INVEST_COST', baseValue: 5.0 },
    ],
    [
      { kind: 'PRODUCTION_INCOME', baseValue: 5.0 },
      { kind: 'TAX_EFFICIENCY', baseValue: 3.8 },
    ],
  ],
  INNOVATION: [
    [
      { kind: 'MONTHLY_RESEARCH', baseValue: 5.5 },
      { kind: 'RESEARCH_SPEED', baseValue: 4.5 },
    ],
    [
      { kind: 'MONTHLY_LEGACY', baseValue: 0.9 },
      { kind: 'MONTHLY_RESEARCH', baseValue: 4.0 },
    ],
    [
      { kind: 'MONTHLY_RESEARCH', baseValue: 6.8 },
      { kind: 'ARMY_DEFENSE', baseValue: 2.0 },
    ],
  ],
  MILITARY: [
    [
      { kind: 'ARMY_ATTACK', baseValue: 3.5 },
      { kind: 'ARMY_UPKEEP', baseValue: 4.5 },
    ],
    [
      { kind: 'ARMY_DEFENSE', baseValue: 4.0 },
      { kind: 'MANPOWER_RECOVERY', baseValue: 6.5 },
    ],
    [
      { kind: 'ARMY_ATTACK', baseValue: 3.0 },
      { kind: 'ARMY_DEFENSE', baseValue: 3.0 },
    ],
  ],
};

export function getAdvisorSkillMultiplier(skillLevel: number): number {
  const clamped = Math.max(1, Math.min(4, Math.floor(skillLevel || 1)));
  if (clamped === 1) return 1.0;
  if (clamped === 2) return 1.55;
  if (clamped === 3) return 2.15;
  return 2.75;
}

export function getMaxAdvisorSkillForNation(
  nation: Pick<Nation, 'civilizationLegacies'> | null | undefined
): number {
  const dipHeg = readLegacyTier(nation, 'ALLIANCE_HEGEMONY');
  const dipCorps = readLegacyTier(nation, 'DIPLOMATIC_CORPS');
  return 2 + (dipHeg >= 2 ? 1 : 0) + (dipCorps >= 3 ? 1 : 0);
}

export function formatAdvisorBonusLine(
  bonus: CourtAdvisorBonus,
  skillLevel: number
): { label: string; valueText: string } {
  const mult = getAdvisorSkillMultiplier(skillLevel);
  const val = bonus.baseValue * mult;
  switch (bonus.kind) {
    case 'CONSTRUCTION_COST':
      return { label: 'İnşaat Maliyeti', valueText: `-%${val.toFixed(1)}` };
    case 'CONSTRUCTION_SPEED':
      return { label: 'İnşaat Süresi', valueText: `-%${val.toFixed(1)}` };
    case 'ASSIMILATION_SPEED':
      return { label: 'Asimilasyon Hızı', valueText: `+%${val.toFixed(1)}` };
    case 'TAX_EFFICIENCY':
      return { label: 'Vergi Verimi', valueText: `+%${val.toFixed(1)}` };
    case 'PRODUCTION_INCOME':
      return { label: 'Üretim Geliri', valueText: `+%${val.toFixed(1)}` };
    case 'ECONOMY_INVEST_COST':
      return { label: 'Ekonomi Yatırım Bedeli', valueText: `-%${val.toFixed(1)}` };
    case 'MONTHLY_RESEARCH':
      return { label: 'Aylık Araştırma', valueText: `+${val.toFixed(1)}` };
    case 'MONTHLY_LEGACY':
      return { label: 'Aylık Miras', valueText: `+${val.toFixed(2)}` };
    case 'RESEARCH_SPEED':
      return { label: 'Araştırma Hızı', valueText: `+%${val.toFixed(1)}` };
    case 'ARMY_ATTACK':
      return { label: 'Birlik Taarruzu', valueText: `+%${val.toFixed(1)}` };
    case 'ARMY_DEFENSE':
      return { label: 'Birlik Savunması', valueText: `+%${val.toFixed(1)}` };
    case 'ARMY_UPKEEP':
      return { label: 'Ordu Bakımı', valueText: `-%${val.toFixed(1)}` };
    case 'MANPOWER_RECOVERY':
      return { label: 'İnsan Gücü Artışı', valueText: `+%${val.toFixed(1)}` };
  }
}

export function computeAdvisorHireCost(
  nation: Pick<Nation, 'civilizationLegacies'> | null | undefined
): { goldCost: number; legacyCost: number } {
  const boomTier = readLegacyTier(nation, 'ECONOMIC_BOOM');
  const discount = 1 - boomTier * 0.1;
  return {
    goldCost: Math.max(60, Math.round(140 * discount)),
    legacyCost: Math.max(5, Math.round(9 * discount)),
  };
}

export function computeAdvisorPromoteCost(
  advisor: CourtAdvisor,
  nation: Pick<Nation, 'civilizationLegacies'> | null | undefined
): { goldCost: number; legacyCost: number } {
  const boomTier = readLegacyTier(nation, 'ECONOMIC_BOOM');
  const discount = 1 - boomTier * 0.1;
  const nextLvl = advisor.skillLevel + 1;
  return {
    goldCost: Math.max(90, Math.round(160 * nextLvl * discount)),
    legacyCost: Math.max(7, Math.round(10 * nextLvl * discount)),
  };
}

function hashSeed(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function generateAdvisorCandidates(params: {
  nation: Nation;
  slot: AdvisorSlotId;
  tick: number;
  gameMode: GameModeId;
  refreshIndex?: number;
}): CourtAdvisor[] {
  const { nation, slot, tick, gameMode, refreshIndex = 0 } = params;
  const year = getGameYearFromTick(tick, gameMode);
  const pool = pickCulturePool(nation.primaryCulture, nation.stateReligion);
  const templates = SLOT_BONUS_TEMPLATES[slot];
  const maxSkill = getMaxAdvisorSkillForNation(nation);
  const monthBucket = Math.floor(tick / 30);

  const usedVariants = new Set<number>();
  for (const s of ADVISOR_SLOTS) {
    const existing = nation.advisors?.[s];
    if (existing && typeof existing.portraitVariant === 'number') {
      usedVariants.add(existing.portraitVariant);
    }
  }

  return [0, 1, 2].map((idx) => {
    const seed = hashSeed(
      `${nation.id}:${slot}:${monthBucket}:${refreshIndex}:${idx}`
    );
    const first = pool.first[seed % pool.first.length].trim();
    const last = pool.last[(seed >>> 5) % pool.last.length].trim();
    const age = 26 + ((seed >>> 10) % 18);
    const pair = templates[(idx + (seed % templates.length)) % templates.length];
    const jitter = 0.92 + (((seed >>> 15) % 17) / 100);

    let variant = (seed + idx * 7) % 28;
    for (let step = 0; step < 28 && usedVariants.has(variant); step++) {
      variant = (variant + 1) % 28;
    }
    usedVariants.add(variant);

    return {
      id: `adv_${slot.toLowerCase()}_${seed.toString(36)}`,
      slot,
      name: `${first} ${last}`,
      birthYear: year - age,
      hiredYear: year,
      skillLevel: 1,
      maxSkill,
      portraitVariant: variant,
      bonuses: [
        {
          kind: pair[0].kind,
          baseValue: Number((pair[0].baseValue * jitter).toFixed(2)),
        },
        {
          kind: pair[1].kind,
          baseValue: Number((pair[1].baseValue * jitter).toFixed(2)),
        },
      ],
    };
  });
}

export interface AggregatedCourtModifiers {
  constructionCostDiscountPct: number;
  constructionSpeedDiscountPct: number;
  assimilationSpeedPct: number;
  taxEfficiencyPct: number;
  productionIncomePct: number;
  economyInvestDiscountPct: number;
  monthlyResearchBonus: number;
  monthlyLegacyBonus: number;
  researchSpeedPct: number;
  armyAttackPct: number;
  armyDefensePct: number;
  armyUpkeepDiscountPct: number;
  manpowerRecoveryPct: number;
}

export function computeCourtAdvisorsModifiers(
  nation: Pick<Nation, 'advisors' | 'battleTacticId'> | null | undefined
): AggregatedCourtModifiers {
  const out: AggregatedCourtModifiers = {
    constructionCostDiscountPct: 0,
    constructionSpeedDiscountPct: 0,
    assimilationSpeedPct: 0,
    taxEfficiencyPct: 0,
    productionIncomePct: 0,
    economyInvestDiscountPct: 0,
    monthlyResearchBonus: 0,
    monthlyLegacyBonus: 0,
    researchSpeedPct: 0,
    armyAttackPct: 0,
    armyDefensePct: 0,
    armyUpkeepDiscountPct: 0,
    manpowerRecoveryPct: 0,
  };

  const tactic =
    BATTLE_DOCTRINES[nation?.battleTacticId || 'CAREFUL_ADVANCE'] ||
    BATTLE_DOCTRINES.CAREFUL_ADVANCE;
  if (nation?.battleTacticId) {
    out.armyAttackPct += tactic.attackBonusPct;
    out.armyDefensePct += tactic.defenseBonusPct;
  }

  const advisors = nation?.advisors;
  if (!advisors) return out;

  for (const slot of ADVISOR_SLOTS) {
    const adv = advisors[slot];
    if (!adv) continue;
    const mult = getAdvisorSkillMultiplier(adv.skillLevel);
    for (const b of adv.bonuses) {
      const v = b.baseValue * mult;
      switch (b.kind) {
        case 'CONSTRUCTION_COST':
          out.constructionCostDiscountPct += v;
          break;
        case 'CONSTRUCTION_SPEED':
          out.constructionSpeedDiscountPct += v;
          break;
        case 'ASSIMILATION_SPEED':
          out.assimilationSpeedPct += v;
          break;
        case 'TAX_EFFICIENCY':
          out.taxEfficiencyPct += v;
          break;
        case 'PRODUCTION_INCOME':
          out.productionIncomePct += v;
          break;
        case 'ECONOMY_INVEST_COST':
          out.economyInvestDiscountPct += v;
          break;
        case 'MONTHLY_RESEARCH':
          out.monthlyResearchBonus += v;
          break;
        case 'MONTHLY_LEGACY':
          out.monthlyLegacyBonus += v;
          break;
        case 'RESEARCH_SPEED':
          out.researchSpeedPct += v;
          break;
        case 'ARMY_ATTACK':
          out.armyAttackPct += v;
          break;
        case 'ARMY_DEFENSE':
          out.armyDefensePct += v;
          break;
        case 'ARMY_UPKEEP':
          out.armyUpkeepDiscountPct += v;
          break;
        case 'MANPOWER_RECOVERY':
          out.manpowerRecoveryPct += v;
          break;
      }
    }
  }

  return out;
}

export function hireCourtAdvisorDomain(params: {
  nations: Record<string, Nation>;
  playerNationId: string;
  advisor: CourtAdvisor;
}): { nations?: Record<string, Nation>; toastMessage: string } {
  const { nations, playerNationId, advisor } = params;
  const p = nations[playerNationId];
  if (!p) return { toastMessage: 'Devlet bulunamadı.' };

  const cost = computeAdvisorHireCost(p);
  const availLegacy = readLegacyPoints(p);
  if (p.treasury < cost.goldCost) {
    return {
      toastMessage: `Danışman atamak için ${cost.goldCost} Altın gerekli.`,
    };
  }
  if (availLegacy < cost.legacyCost) {
    return {
      toastMessage: `Danışman atamak için ${cost.legacyCost} Miras Puanı gerekli.`,
    };
  }

  const maxSkill = getMaxAdvisorSkillForNation(p);
  sound.playCoin();
  return {
    nations: {
      ...nations,
      [playerNationId]: {
        ...p,
        treasury: p.treasury - cost.goldCost,
        legacyPoints: Number((availLegacy - cost.legacyCost).toFixed(2)),
        advisors: {
          ...(p.advisors || {}),
          [advisor.slot]: {
            ...advisor,
            maxSkill,
          },
        },
      },
    },
    toastMessage: `${advisor.name} Divan'a atandı (-${cost.goldCost} Altın · -${cost.legacyCost} Miras).`,
  };
}

export function promoteCourtAdvisorDomain(params: {
  nations: Record<string, Nation>;
  playerNationId: string;
  slot: AdvisorSlotId;
}): { nations?: Record<string, Nation>; toastMessage: string } {
  const { nations, playerNationId, slot } = params;
  const p = nations[playerNationId];
  const current = p?.advisors?.[slot];
  if (!p || !current) {
    return { toastMessage: 'Terfi ettirilecek danışman bulunamadı.' };
  }

  const maxSkill = getMaxAdvisorSkillForNation(p);
  if (current.skillLevel >= maxSkill) {
    return {
      toastMessage: `${current.name} zaten azami uzmanlık seviyesinde (${current.skillLevel}/${maxSkill}).`,
    };
  }

  const cost = computeAdvisorPromoteCost(current, p);
  const availLegacy = readLegacyPoints(p);
  if (p.treasury < cost.goldCost || availLegacy < cost.legacyCost) {
    return {
      toastMessage: `Terfi için ${cost.goldCost} Altın ve ${cost.legacyCost} Miras gerekli.`,
    };
  }

  const nextLvl = current.skillLevel + 1;
  sound.playCoin();
  return {
    nations: {
      ...nations,
      [playerNationId]: {
        ...p,
        treasury: p.treasury - cost.goldCost,
        legacyPoints: Number((availLegacy - cost.legacyCost).toFixed(2)),
        advisors: {
          ...(p.advisors || {}),
          [slot]: {
            ...current,
            skillLevel: nextLvl,
            maxSkill,
          },
        },
      },
    },
    toastMessage: `${current.name} Uzmanlık Sv.${nextLvl}/${maxSkill} seviyesine terfi etti!`,
  };
}

export function dismissCourtAdvisorDomain(params: {
  nations: Record<string, Nation>;
  playerNationId: string;
  slot: AdvisorSlotId;
}): { nations?: Record<string, Nation>; toastMessage: string } {
  const { nations, playerNationId, slot } = params;
  const p = nations[playerNationId];
  const current = p?.advisors?.[slot];
  if (!p || !current) return { toastMessage: 'Bu koltuk zaten boş.' };

  const nextAdvisors = { ...(p.advisors || {}) };
  delete nextAdvisors[slot];
  sound.playClick();
  return {
    nations: {
      ...nations,
      [playerNationId]: {
        ...p,
        advisors: nextAdvisors,
      },
    },
    toastMessage: `${current.name} görevden alındı.`,
  };
}

export function setBattleDoctrineDomain(params: {
  nations: Record<string, Nation>;
  playerNationId: string;
  doctrineId: BattleDoctrineId;
}): { nations?: Record<string, Nation>; toastMessage: string } {
  const { nations, playerNationId, doctrineId } = params;
  const p = nations[playerNationId];
  const def = BATTLE_DOCTRINES[doctrineId];
  if (!p || !def) return { toastMessage: 'Geçersiz muharebe doktrini.' };

  sound.playClick();
  return {
    nations: {
      ...nations,
      [playerNationId]: {
        ...p,
        battleTacticId: doctrineId,
      },
    },
    toastMessage: `Muharebe Doktrini güncellendi: ${def.name} (${def.shortDesc}).`,
  };
}

export const STATE_RELIGION_CHANGE_GOLD_COST = 250;
export const STATE_RELIGION_CHANGE_LEGACY_COST = 40;

export function changeStateReligionDomain(params: {
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  playerNationId: string;
  newReligion: ReligionId;
}): {
  nations?: Record<string, Nation>;
  territories?: Record<string, Territory>;
  toastMessage: string;
} {
  const { nations, territories, playerNationId, newReligion } = params;
  const p = nations[playerNationId];
  const relDef = RELIGIONS[newReligion];
  if (!p || !relDef) return { toastMessage: 'Geçersiz din seçimi.' };

  const capTerr = territories[p.capitalTerritoryId];
  const curRel =
    p.stateReligion ||
    (capTerr ? resolveTerritoryReligion(capTerr, p) : 'ISLAM_SUNNI');
  if (curRel === newReligion) {
    return { toastMessage: `${relDef.name} zaten devletinizin resmi inancıdır.` };
  }

  const availLegacy = readLegacyPoints(p);
  if (p.treasury < STATE_RELIGION_CHANGE_GOLD_COST) {
    return {
      toastMessage: `Devlet dinini değiştirmek için ${STATE_RELIGION_CHANGE_GOLD_COST} Altın gerekli.`,
    };
  }
  if (availLegacy < STATE_RELIGION_CHANGE_LEGACY_COST) {
    return {
      toastMessage: `Devlet dinini değiştirmek için ${STATE_RELIGION_CHANGE_LEGACY_COST} Miras gerekli.`,
    };
  }

  // Convert capital immediately and update stateReligion
  const capId = p.capitalTerritoryId;
  const nextTerritories = capId && territories[capId] && territories[capId].ownerId === playerNationId
    ? {
        ...territories,
        [capId]: {
          ...territories[capId],
          religion: newReligion,
          missionary: null,
        },
      }
    : territories;

  sound.playCoin();
  return {
    nations: {
      ...nations,
      [playerNationId]: {
        ...p,
        treasury: p.treasury - STATE_RELIGION_CHANGE_GOLD_COST,
        legacyPoints: Number(
          (availLegacy - STATE_RELIGION_CHANGE_LEGACY_COST).toFixed(2)
        ),
        stateReligion: newReligion,
        stability: Math.max(15, p.stability - 8),
      },
    },
    territories: nextTerritories,
    toastMessage: `Resmi Devlet İnanışı ${relDef.symbol} ${relDef.name} olarak ilan edildi!`,
  };
}
