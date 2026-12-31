import { getUniversalFocusCatalog } from '../data/nationalFocusCatalog';
import { calculateNationEconomy } from './simulationEngine';
import type {
  ActiveWar,
  DiplomaticRelation,
  GameModeId,
  Nation,
  NavalFleet,
  SpyNetworkAssignment,
  Territory,
  UnitComposition,
  WarJustification,
} from '../types/game';
import {
  buildEnemyUnitTemplatesIntel,
  type EnemyUnitTemplateIntelEntry,
} from './unitDesignVisibility';

export const SPY_DEPLOY_GOLD_COST = 120;
export const SPY_DEPLOY_DP_COST = 15;
export const SPY_DAILY_UPKEEP_GOLD = 2.5;
export const SPY_DAILY_PROGRESS_GAIN = 4.5;

export type SpyIntelTier = 0 | 1 | 2 | 3;

export interface SpyTargetIntelDossier {
  targetNationId: string;
  progress: number;
  tier: SpyIntelTier;
  tierLabel: string;
  nextMilestoneLabel: string | null;
  tier1?: {
    treasury: number;
    netDailyGold: number;
    grossDailyIncome: number;
    totalDailyExpense: number;
    manpower: number;
    stability: number;
    aggressiveExpansion: number;
    unlockedTechCount: number;
    activeFocusTitle: string | null;
    activeFocusProgressPct: number | null;
  };
  tier2?: {
    totalTroops: number;
    units: UnitComposition;
    fleetCount: number;
    totalWarships: number;
    fortressLevels: number;
    topGarrisonProvinces: Array<{
      id: string;
      name: string;
      garrison: number;
      fortressLevel: number;
    }>;
  };
  tier3?: {
    warExhaustion: number;
    activeWarCount: number;
    allyCount: number;
    modernizedArmyTier: number;
    modernizedNavalTier: number;
    activeJustifications: Array<{
      id: string;
      targetNationId: string;
      targetName: string;
      status: 'PREPARING' | 'READY';
      daysRemaining: number;
      targetsPlayer: boolean;
    }>;
  };
  /** Foreign / AI nation custom unit blueprints decoded by spy network (Tier 1 names/visuals, Tier 2+ full stats). */
  enemyUnitTemplates: EnemyUnitTemplateIntelEntry[];
}

export function getSpyIntelTier(progress: number): SpyIntelTier {
  if (progress >= 100) return 3;
  if (progress >= 60) return 2;
  if (progress >= 25) return 1;
  return 0;
}

export function getSpyIntelTierLabel(tier: SpyIntelTier): string {
  switch (tier) {
    case 3:
      return 'Seviye 3 · Tam Sızma İstihbaratı';
    case 2:
      return 'Seviye 2 · Askerî İstihbarat';
    case 1:
      return 'Seviye 1 · Temel İstihbarat';
    default:
      return 'Sızma Başlangıç Aşaması';
  }
}

export function advanceNationSpyNetworksDaily(params: {
  nextTick: number;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
}): {
  nations: Record<string, Nation>;
  changed: boolean;
  playerToasts: string[];
} {
  const { nextTick, nations, territories } = params;
  const ownerSet = new Set<string>();
  for (const t of Object.values(territories)) {
    if (t?.ownerId) ownerSet.add(t.ownerId);
  }

  let changed = false;
  let nextNations = nations;
  const playerToasts: string[] = [];

  for (const [nationId, nation] of Object.entries(nations)) {
    if (!nation || nation.isEliminated) continue;
    const networks = nation.spyNetworks;
    if (!networks) continue;
    const entries = Object.entries(networks);
    if (entries.length === 0) continue;

    let nationChanged = false;
    const updatedNetworks: Record<string, SpyNetworkAssignment> = {};
    let nextTreasury = nation.treasury;

    for (const [targetId, spy] of entries) {
      const target = nations[targetId];
      if (!target || target.isEliminated || !ownerSet.has(targetId)) {
        nationChanged = true;
        if (!nation.isEliminated && Object.keys(networks).length > 0) {
          playerToasts.push(
            `${target?.name || targetId} devleti yıkıldığı için casus ağımız geri çekildi.`
          );
        }
        continue;
      }

      const upkeep = spy.dailyUpkeepGold ?? SPY_DAILY_UPKEEP_GOLD;
      const canPayUpkeep = nextTreasury >= upkeep;
      if (canPayUpkeep) {
        nextTreasury = Number((nextTreasury - upkeep).toFixed(2));
        nationChanged = true;
      }

      const prevProgress = spy.progress ?? 0;
      const prevTier = getSpyIntelTier(prevProgress);
      const nextProgress = canPayUpkeep
        ? Math.min(100, Number((prevProgress + SPY_DAILY_PROGRESS_GAIN).toFixed(1)))
        : prevProgress;
      const nextTier = getSpyIntelTier(nextProgress);

      if (nextProgress !== prevProgress) {
        nationChanged = true;
      }

      if (nextTier > prevTier) {
        if (nextTier === 1) {
          playerToasts.push(
            `İstihbarat Raporu (${target.name}): Temel hazine, odak ve ekonomi verilerine ulaşıldı.`
          );
        } else if (nextTier === 2) {
          playerToasts.push(
            `İstihbarat Raporu (${target.name}): Ordu, donanma ve garnizon konuşlanması deşifre edildi.`
          );
        } else if (nextTier === 3) {
          playerToasts.push(
            `Tam Sızma Başarılı (${target.name}): Savaş hazırlıkları ve diplomatik dosyalar tamamen açıldı!`
          );
        }
      }

      updatedNetworks[targetId] = {
        ...spy,
        startedTick: spy.startedTick ?? nextTick,
        dailyUpkeepGold: upkeep,
        progress: nextProgress,
      };
    }

    if (nationChanged) {
      if (!changed) {
        nextNations = { ...nations };
        changed = true;
      }
      nextNations[nationId] = {
        ...nation,
        treasury: nextTreasury,
        spyNetworks: updatedNetworks,
      };
    }
  }

  return { nations: nextNations, changed, playerToasts };
}

export function buildTargetNationIntelDossier(params: {
  spy: SpyNetworkAssignment;
  targetNation: Nation;
  playerNationId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  navalFleets: NavalFleet[];
  warJustifications: WarJustification[];
  gameMode: GameModeId;
  tick: number;
}): SpyTargetIntelDossier {
  const {
    spy,
    targetNation,
    playerNationId,
    nations,
    territories,
    relations,
    wars,
    navalFleets,
    warJustifications,
    gameMode,
    tick,
  } = params;

  const progress = Math.max(0, Math.min(100, spy.progress ?? 0));
  const tier = getSpyIntelTier(progress);
  const nextMilestoneLabel =
    tier === 0
      ? '%25 · Ekonomi & Odak'
      : tier === 1
      ? '%60 · Ordu & Donanma'
      : tier === 2
      ? '%100 · Savaş Hazırlıkları & Gizli Planlar'
      : null;

  const dossier: SpyTargetIntelDossier = {
    targetNationId: targetNation.id,
    progress,
    tier,
    tierLabel: getSpyIntelTierLabel(tier),
    nextMilestoneLabel,
    enemyUnitTemplates: buildEnemyUnitTemplatesIntel({
      targetNation,
      gameMode,
      spyTier: tier,
    }),
  };

  if (tier >= 1) {
    // P0 (2026-12-17): wars → activeMovements ve navalFleets → wars yuvaları
    // karışmıştı; filolar "savaş" listesine girip evaluateActiveStraits/isAtWar
    // içinde `w.attackers` erişimiyle TypeError'a yol açıyordu. Doğru çağrı:
    // hareketler boş, savaşlar kendi yuvasında, filolar options üzerinden.
    const econ = calculateNationEconomy(
      targetNation,
      territories,
      nations,
      relations,
      [],
      wars,
      gameMode,
      [],
      { navalFleets }
    );
    const grossDailyIncome = Number(
      (
        econ.taxIncome +
        econ.productionIncome +
        econ.tradeIncome +
        econ.straitTollIncome +
        econ.caravanTradeIncome +
        econ.vassalIncome +
        econ.seizedBlockadeIncome
      ).toFixed(1)
    );
    const totalDailyExpense = Number(
      Math.max(0, grossDailyIncome - econ.netDailyGold).toFixed(1)
    );
    let activeFocusTitle: string | null = null;
    let activeFocusProgressPct: number | null = null;
    // Nation'daki doğru alan `activeNationalFocus` (eski `nationalFocus` alanı yoktu).
    const activeFocus = targetNation.activeNationalFocus;
    if (activeFocus?.focusId) {
      const catalog = getUniversalFocusCatalog(gameMode);
      const found = catalog.find((f) => f.id === activeFocus.focusId);
      activeFocusTitle = found?.title ?? activeFocus.focusId;
      const total = Math.max(1, activeFocus.durationDays || 1);
      activeFocusProgressPct = Math.min(
        100,
        Math.round(((activeFocus.progressDays || 0) / total) * 100)
      );
    }
    dossier.tier1 = {
      treasury: Math.round(targetNation.treasury || 0),
      netDailyGold: Number((econ.netDailyGold || 0).toFixed(1)),
      grossDailyIncome,
      totalDailyExpense,
      manpower: Math.round(targetNation.manpower || 0),
      stability: Math.round(targetNation.stability || 0),
      aggressiveExpansion: Math.round(targetNation.aggressiveExpansion || 0),
      unlockedTechCount: targetNation.unlockedTechs?.length ?? 0,
      activeFocusTitle,
      activeFocusProgressPct,
    };
  }

  if (tier >= 2) {
    const owned = Object.values(territories).filter(
      (t) => t && t.ownerId === targetNation.id && !t.isOccupied
    );
    let totalTroops = 0;
    const units: UnitComposition = { infantry: 0, armor: 0, airDrone: 0 };
    let fortressLevels = 0;
    for (const p of owned) {
      totalTroops += p.garrison || 0;
      units.infantry += p.units?.infantry || 0;
      units.armor += p.units?.armor || 0;
      units.airDrone += p.units?.airDrone || 0;
      fortressLevels += p.buildings?.fortress || 0;
    }
    const targetFleets = navalFleets.filter((f) => f.ownerId === targetNation.id);
    const totalWarships = targetFleets.reduce(
      (acc, f) =>
        acc +
        (f.ships?.heavy || 0) +
        (f.ships?.ranged || 0) +
        (f.ships?.fast || 0),
      0
    );
    const topGarrisonProvinces = [...owned]
      .sort((a, b) => (b.garrison || 0) - (a.garrison || 0))
      .slice(0, 3)
      .map((p) => ({
        id: p.id,
        name: p.name,
        garrison: Math.round(p.garrison || 0),
        fortressLevel: p.buildings?.fortress || 0,
      }));

    dossier.tier2 = {
      totalTroops: Math.round(totalTroops),
      units,
      fleetCount: targetFleets.length,
      totalWarships,
      fortressLevels,
      topGarrisonProvinces,
    };
  }

  if (tier >= 3) {
    // Savunma zinciri: bozuk/eksik kayıtlarda `attackers` yoksa çökme yerine sayılır.
    const activeWarCount = wars.filter(
      (w) =>
        w.attackers?.includes(targetNation.id) ||
        w.defenders?.includes(targetNation.id)
    ).length;
    const allyCount = Object.values(relations).filter(
      (r) =>
        (r.nationA === targetNation.id || r.nationB === targetNation.id) &&
        (r.isAllied || Boolean(r.allianceType))
    ).length;
    const activeJustifications = warJustifications
      .filter((wj) => wj.attackerId === targetNation.id)
      .map((wj) => ({
        id: wj.id,
        targetNationId: wj.targetNationId,
        targetName: nations[wj.targetNationId]?.name || wj.targetNationId,
        status: wj.status,
        daysRemaining: Math.max(0, wj.readyTick - tick),
        targetsPlayer: wj.targetNationId === playerNationId,
      }));

    dossier.tier3 = {
      warExhaustion: Math.round(targetNation.warExhaustion || 0),
      activeWarCount,
      allyCount,
      modernizedArmyTier: targetNation.modernizedArmyTier ?? 0,
      modernizedNavalTier: targetNation.modernizedNavalTier ?? 0,
      activeJustifications,
    };
  }

  return dossier;
}
