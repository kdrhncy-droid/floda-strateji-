import type { GameModeId, Nation, NavalAdmiral, NavalAdmiralPortraitKey, NavalFleet } from '../types/game';
import type { EmpireActionPatch } from './actions/empireActionTypes';

export interface AdmiralFleetBonuses {
  attackMult: number;
  defenseMult: number;
  speedMult: number;
  moraleRecoveryBonus: number;
}

const DEFAULT_BONUS: AdmiralFleetBonuses = {
  attackMult: 1,
  defenseMult: 1,
  speedMult: 1,
  moraleRecoveryBonus: 0,
};

interface AdmiralTemplate {
  id: string;
  name: string;
  title: string;
  portraitKey: NavalAdmiralPortraitKey;
  traitLabel: string;
  attackBonusPct: number;
  defenseBonusPct: number;
  speedBonusPct: number;
  moraleBonus: number;
  hireCost: number;
}

const OTTOMAN_HISTORIC_ADMIRALS: AdmiralTemplate[] = [
  {
    id: 'adm_barbaros',
    name: 'Barbaros Hayreddin Paşa',
    title: 'Kaptan-ı Derya',
    portraitKey: 'OTTOMAN_MED',
    traitLabel: 'Akdeniz Kurdu',
    attackBonusPct: 24,
    defenseBonusPct: 16,
    speedBonusPct: 18,
    moraleBonus: 12,
    hireCost: 1450,
  },
  {
    id: 'adm_piri_reis',
    name: 'Piri Reis',
    title: 'Hint Kaptanı',
    portraitKey: 'OTTOMAN_MED',
    traitLabel: 'Usta Haritacı',
    attackBonusPct: 14,
    defenseBonusPct: 14,
    speedBonusPct: 22,
    moraleBonus: 10,
    hireCost: 1100,
  },
  {
    id: 'adm_turgut_reis',
    name: 'Turgut Reis',
    title: 'Trablusgarp Beylerbeyi',
    portraitKey: 'OTTOMAN_MED',
    traitLabel: 'Kuşatma & Abluka',
    attackBonusPct: 20,
    defenseBonusPct: 18,
    speedBonusPct: 14,
    moraleBonus: 11,
    hireCost: 1320,
  },
];

const TURKEY_MODERN_ADMIRALS: AdmiralTemplate[] = [
  {
    id: 'adm_rauf_orbay',
    name: 'Hüseyin Rauf Orbay',
    title: 'Hamidiye Kahramanı',
    portraitKey: 'MODERN_NAVY',
    traitLabel: 'Akın Taktisyeni',
    attackBonusPct: 22,
    defenseBonusPct: 14,
    speedBonusPct: 20,
    moraleBonus: 12,
    hireCost: 1400,
  },
  {
    id: 'adm_mavi_vatan',
    name: 'Oramiral Kemalettin Koral',
    title: 'Donanma Komutanı',
    portraitKey: 'MODERN_NAVY',
    traitLabel: 'Mavi Vatan Doktrini',
    attackBonusPct: 18,
    defenseBonusPct: 22,
    speedBonusPct: 14,
    moraleBonus: 10,
    hireCost: 1300,
  },
  {
    id: 'adm_ege_filo',
    name: 'Koramiral Selim Karahan',
    title: 'Fırkateyn Filo Amiralı',
    portraitKey: 'MODERN_NAVY',
    traitLabel: 'Hızlı Müdahale',
    attackBonusPct: 15,
    defenseBonusPct: 13,
    speedBonusPct: 21,
    moraleBonus: 9,
    hireCost: 980,
  },
];

const EUROPEAN_HISTORIC_ADMIRALS: AdmiralTemplate[] = [
  {
    id: 'adm_nelson_line',
    name: 'Amiral Horatio Vance',
    title: 'Filo Komutanı',
    portraitKey: 'EUROPEAN_FLEET',
    traitLabel: 'Hat Yarması',
    attackBonusPct: 23,
    defenseBonusPct: 17,
    speedBonusPct: 15,
    moraleBonus: 12,
    hireCost: 1420,
  },
  {
    id: 'adm_tirpitz_line',
    name: 'Büyük Amiral Friedrich von Falk',
    title: 'Açık Deniz Amiralı',
    portraitKey: 'EUROPEAN_FLEET',
    traitLabel: 'Çelik Zırh',
    attackBonusPct: 17,
    defenseBonusPct: 24,
    speedBonusPct: 10,
    moraleBonus: 11,
    hireCost: 1350,
  },
  {
    id: 'adm_de_ruyter',
    name: 'Amiral Willem van der Zee',
    title: 'Ticaret Filosu Koruyucusu',
    portraitKey: 'EUROPEAN_FLEET',
    traitLabel: 'Rüzgâr Ustası',
    attackBonusPct: 14,
    defenseBonusPct: 16,
    speedBonusPct: 20,
    moraleBonus: 9,
    hireCost: 1020,
  },
];

const ASIAN_PACIFIC_ADMIRALS: AdmiralTemplate[] = [
  {
    id: 'adm_zheng_he',
    name: 'Amiral Zheng Lang',
    title: 'Okyanus Filosu Amiralı',
    portraitKey: 'PACIFIC_ASIAN',
    traitLabel: 'Uzak Sefer',
    attackBonusPct: 16,
    defenseBonusPct: 20,
    speedBonusPct: 19,
    moraleBonus: 11,
    hireCost: 1280,
  },
  {
    id: 'adm_togo_line',
    name: 'Amiral Kenji Takahashi',
    title: 'Birleşik Filo Komutanı',
    portraitKey: 'PACIFIC_ASIAN',
    traitLabel: 'T-Manevrası',
    attackBonusPct: 24,
    defenseBonusPct: 15,
    speedBonusPct: 16,
    moraleBonus: 12,
    hireCost: 1440,
  },
  {
    id: 'adm_yi_line',
    name: 'Amiral Sun-Hwan',
    title: 'Boğaz Savunma Amiralı',
    portraitKey: 'PACIFIC_ASIAN',
    traitLabel: 'Kıyı Kalkanı',
    attackBonusPct: 15,
    defenseBonusPct: 23,
    speedBonusPct: 13,
    moraleBonus: 10,
    hireCost: 1120,
  },
];

const MODERN_GLOBAL_ADMIRALS: AdmiralTemplate[] = [
  {
    id: 'adm_nimitz_line',
    name: 'Amiral Marcus Sterling',
    title: 'Taşıyıcı Görev Grubu Amiralı',
    portraitKey: 'MODERN_NAVY',
    traitLabel: 'Hava-Deniz Koordinasyonu',
    attackBonusPct: 23,
    defenseBonusPct: 18,
    speedBonusPct: 15,
    moraleBonus: 12,
    hireCost: 1460,
  },
  {
    id: 'adm_atlantic_line',
    name: 'Koramiral Elena Lindholm',
    title: 'Kuzey Filosu Komutanı',
    portraitKey: 'MODERN_NAVY',
    traitLabel: 'Füze Kalkanı',
    attackBonusPct: 16,
    defenseBonusPct: 23,
    speedBonusPct: 14,
    moraleBonus: 10,
    hireCost: 1240,
  },
  {
    id: 'adm_swift_strike',
    name: 'Tümamiral Rafael Cortez',
    title: 'Hızlı Taarruz Komutanı',
    portraitKey: 'MODERN_NAVY',
    traitLabel: 'Yüksek Sürat',
    attackBonusPct: 18,
    defenseBonusPct: 12,
    speedBonusPct: 22,
    moraleBonus: 9,
    hireCost: 980,
  },
];

const MEDITERRANEAN_ISLAMIC_IDS = new Set([
  '792', '818', '504', '012', '788', '434', '682', '364', '368', '760', '512', '887',
]);
const EAST_ASIAN_IDS = new Set([
  '156', '392', '410', '408', '704', '764', '360', '458', '608', '158',
]);

/**
 * Returns the nation- and era-appropriate pool of Naval Admirals available to hire.
 */
export function getAvailableAdmiralPool(params: {
  nationId: string;
  gameMode: GameModeId;
  hiredAdmirals?: NavalAdmiral[];
}): NavalAdmiral[] {
  const { nationId, gameMode, hiredAdmirals = [] } = params;
  const isModernEra = gameMode === 'STANDARD_2026' || gameMode === 'WW2_1934';
  const hiredIds = new Set(hiredAdmirals.map((a) => a.id));

  let baseTemplates: AdmiralTemplate[];
  if (nationId === '792') {
    baseTemplates = isModernEra ? TURKEY_MODERN_ADMIRALS : OTTOMAN_HISTORIC_ADMIRALS;
  } else if (MEDITERRANEAN_ISLAMIC_IDS.has(nationId)) {
    baseTemplates = isModernEra ? MODERN_GLOBAL_ADMIRALS : OTTOMAN_HISTORIC_ADMIRALS;
  } else if (EAST_ASIAN_IDS.has(nationId)) {
    baseTemplates = ASIAN_PACIFIC_ADMIRALS;
  } else if (isModernEra) {
    baseTemplates = MODERN_GLOBAL_ADMIRALS;
  } else {
    baseTemplates = EUROPEAN_HISTORIC_ADMIRALS;
  }

  return baseTemplates
    .filter((tpl) => !hiredIds.has(tpl.id))
    .map((tpl) => ({
      ...tpl,
    }));
}

export function findFleetAdmiral(
  fleet: Pick<NavalFleet, 'ownerId' | 'admiralId'>,
  nations: Record<string, Nation> | undefined
): NavalAdmiral | null {
  if (!fleet.admiralId || !nations) return null;
  const owner = nations[fleet.ownerId];
  const list = owner?.hiredAdmirals;
  if (!list || list.length === 0) return null;
  return list.find((a) => a.id === fleet.admiralId) || null;
}

export function computeAdmiralFleetBonuses(
  admiral: NavalAdmiral | null | undefined
): AdmiralFleetBonuses {
  if (!admiral) return DEFAULT_BONUS;
  return {
    attackMult: Number((1 + Math.max(0, admiral.attackBonusPct) / 100).toFixed(3)),
    defenseMult: Number((1 + Math.max(0, admiral.defenseBonusPct) / 100).toFixed(3)),
    speedMult: Number((1 + Math.max(0, admiral.speedBonusPct) / 100).toFixed(3)),
    moraleRecoveryBonus: Math.max(0, Math.round(admiral.moraleBonus * 0.35)),
  };
}

export function hireNavalAdmiralDomain(params: {
  nationId: string;
  admiralId: string;
  nations: Record<string, Nation>;
  gameMode: GameModeId;
  currentTick: number;
}): {
  nations?: Record<string, Nation>;
  hiredAdmiral?: NavalAdmiral;
  toast: string;
  soundCue: EmpireActionPatch['soundCue'];
} {
  const { nationId, admiralId, nations, gameMode, currentTick } = params;
  const nation = nations[nationId];
  if (!nation) {
    return { toast: 'Ülke bulunamadı.', soundCue: 'deny' };
  }

  const existing = nation.hiredAdmirals || [];
  if (existing.some((a) => a.id === admiralId)) {
    return { toast: 'Bu amiral zaten donanma kadronuzda görevli.', soundCue: 'deny' };
  }

  const pool = getAvailableAdmiralPool({
    nationId,
    gameMode,
    hiredAdmirals: existing,
  });
  const candidate = pool.find((a) => a.id === admiralId);
  if (!candidate) {
    return { toast: 'Seçilen amiral adayı bulunamadı.', soundCue: 'deny' };
  }

  if (nation.treasury < candidate.hireCost) {
    return {
      toast: `Yetersiz hazine! ${candidate.name} için ${candidate.hireCost.toLocaleString('tr-TR')} Altın gerekiyor.`,
      soundCue: 'deny',
    };
  }

  const hiredAdmiral: NavalAdmiral = {
    ...candidate,
    hiredTick: currentTick,
  };

  return {
    nations: {
      ...nations,
      [nationId]: {
        ...nation,
        treasury: Math.max(0, Math.round(nation.treasury - candidate.hireCost)),
        hiredAdmirals: [...existing, hiredAdmiral],
      },
    },
    hiredAdmiral,
    toast: `${hiredAdmiral.name} (${hiredAdmiral.title}) donanma komutanlığına atandı! (+%${hiredAdmiral.attackBonusPct} Saldırı · +%${hiredAdmiral.speedBonusPct} Hız)`,
    soundCue: 'treaty',
  };
}

export function assignAdmiralToFleetDomain(params: {
  nationId: string;
  fleetId: string;
  admiralId: string | null;
  nations: Record<string, Nation>;
  navalFleets: NavalFleet[];
}): {
  navalFleets?: NavalFleet[];
  toast: string;
  soundCue: EmpireActionPatch['soundCue'];
} {
  const { nationId, fleetId, admiralId, nations, navalFleets } = params;
  const nation = nations[nationId];
  if (!nation) return { toast: 'Ülke bulunamadı.', soundCue: 'deny' };

  const targetFleet = navalFleets.find((f) => f.id === fleetId && f.ownerId === nationId);
  if (!targetFleet) {
    return { toast: 'Seçili donanma filosu bulunamadı.', soundCue: 'deny' };
  }

  if (admiralId === null) {
    const nextFleets = navalFleets.map((f) =>
      f.id === fleetId ? { ...f, admiralId: undefined } : f
    );
    return {
      navalFleets: nextFleets,
      toast: `${targetFleet.name} filosundaki amiral görevden alındı.`,
      soundCue: 'click',
    };
  }

  const admiral = (nation.hiredAdmirals || []).find((a) => a.id === admiralId);
  if (!admiral) {
    return {
      toast: 'Önce bu amirali Tersane & Donanma bölümünden göreve alın.',
      soundCue: 'deny',
    };
  }

  // Ensure an admiral commands at most one fleet at a time
  const nextFleets = navalFleets.map((f) => {
    if (f.id === fleetId) {
      return { ...f, admiralId: admiral.id };
    }
    if (f.ownerId === nationId && f.admiralId === admiral.id) {
      return { ...f, admiralId: undefined };
    }
    return f;
  });

  return {
    navalFleets: nextFleets,
    toast: `${admiral.name}, ${targetFleet.name} filosunun başına geçti! (+%${admiral.attackBonusPct} Saldırı · +%${admiral.defenseBonusPct} Zırh · +%${admiral.speedBonusPct} Hız)`,
    soundCue: 'treaty',
  };
}
