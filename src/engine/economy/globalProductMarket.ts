import { RESOURCE_INFO } from '../../data/world2026Data';
import type {
  ActiveWar,
  DiplomaticRelation,
  Nation,
  NavalFleet,
  ResourceType,
  Territory,
} from '../../types/game';
import type { TradeConcession } from '../../types/economy';
import { relationKey, isAtWar, isNationEmbargoed } from '../core/diplomacyHelpers';
import { getTerritoryAssimilationEfficiency } from '../core/riseAndAssimilationHelpers';
import { getNavalFleetBlockadedTerritoryIds } from '../navalBlockadeMemo';
import { cleanNationName } from '../../utils/formatters';

export interface ProductProducerShare {
  nationId: string;
  nationName: string;
  flagCode: string;
  color: string;
  provinceCount: number;
  outputValue: number;
  sharePct: number;
  estimatedDailyTransferGold: number;
  hasActiveConcession: boolean;
}

export interface ProductPieSlice {
  id: string;
  label: string;
  color: string;
  sharePct: number;
  nationId: string | null;
}

export interface GlobalProductMarketEntry {
  resource: ResourceType;
  label: string;
  shortName: string;
  color: string;
  totalProvinces: number;
  totalOutput: number;
  warAffectedPct: number;
  producers: ProductProducerShare[];
  pieSlices: ProductPieSlice[];
}

export interface TradeCountrySummary {
  nationId: string;
  nationName: string;
  flagCode: string;
  color: string;
  totalOutput: number;
  provinceCount: number;
  topResources: Array<{ resource: ResourceType; label: string; color: string; sharePct: number }>;
  activeConcessionCount: number;
  relationScore: number;
  isAtWarWithPlayer: boolean;
  isEmbargoedWithPlayer: boolean;
  hasTradeAgreement: boolean;
}

export interface NavalBlockadeTradeReport {
  blockadedPortCount: number;
  totalCoastalPorts: number;
  blockadedPortIds: string[];
  blockadedPortNames: string[];
  blockadingEnemyNames: string[];
  dailyTradeLoss: number;
  monthlyTradeLoss: number;
  dailySeizedIncome: number;
  monthlySeizedIncome: number;
  blockadedCorridorCount: number;
  blockadeRatio: number;
  hasAnyActivity: boolean;
}

const OTHER_SLICE_COLOR = '#5a5042';

/** Returns all active trade concessions canonically stored on grantor nations. */
export function getAllTradeConcessions(
  nations: Record<string, Nation>
): TradeConcession[] {
  const all: TradeConcession[] = [];
  for (const n of Object.values(nations)) {
    if (!n || !Array.isArray(n.tradeConcessions) || n.tradeConcessions.length === 0) {
      continue;
    }
    for (const c of n.tradeConcessions) {
      if (c) all.push(c);
    }
  }
  return all;
}

/** Computes realistic daily concession revenue for a producer's resource output (3..32 A/g). */
export function estimateConcessionDailyTransferGold(outputValue: number): number {
  const safe = Math.max(0, Number.isFinite(outputValue) ? outputValue : 0);
  if (safe <= 0) return 0;
  return Math.max(3, Math.min(32, Math.round(Math.pow(safe, 0.46) * 0.45)));
}

/** Computes global product market breakdown and SVG pie slices across all active scenario goods. */
export function computeGlobalProductMarket(
  territories: Record<string, Territory>,
  nations: Record<string, Nation>,
  wars: ActiveWar[]
): GlobalProductMarketEntry[] {
  const nationsAtWar = new Set<string>();
  for (const w of wars) {
    if (!w) continue;
    nationsAtWar.add(w.attackerId);
    nationsAtWar.add(w.defenderId);
    for (const id of w.attackers || []) nationsAtWar.add(id);
    for (const id of w.defenders || []) nationsAtWar.add(id);
  }

  const activeConcessions = getAllTradeConcessions(nations);
  const concessionSet = new Set(
    activeConcessions.map((c) => `${c.grantorNationId}:${c.resource}`)
  );

  const byRes = new Map<
    ResourceType,
    {
      totalOutput: number;
      totalProvinces: number;
      warProvinces: number;
      byNation: Map<string, { output: number; count: number }>;
    }
  >();

  for (const t of Object.values(territories)) {
    if (!t || !t.ownerId || t.rebelHeld) continue;
    const owner = nations[t.ownerId];
    if (!owner || owner.isEliminated) continue;

    const res: ResourceType = t.resource || 'TAHIL';
    const assimEff = getTerritoryAssimilationEfficiency(t, owner.id);
    const subWeight = t.isDenseSubDistrict ? 0.35 : 1.0;
    const factoryBoost =
      1 + (t.buildings?.factory || 0) * 0.25 + (t.buildings?.tradeHub || 0) * 0.15;
    const output = Math.max(
      4,
      (t.baseGdp || 24) * subWeight * assimEff * factoryBoost * (t.isOccupied ? 0.45 : 1)
    );

    let bucket = byRes.get(res);
    if (!bucket) {
      bucket = { totalOutput: 0, totalProvinces: 0, warProvinces: 0, byNation: new Map() };
      byRes.set(res, bucket);
    }
    bucket.totalOutput += output;
    bucket.totalProvinces += 1;
    if (t.isOccupied || nationsAtWar.has(owner.id)) bucket.warProvinces += 1;

    const prev = bucket.byNation.get(owner.id) || { output: 0, count: 0 };
    prev.output += output;
    prev.count += 1;
    bucket.byNation.set(owner.id, prev);
  }

  const entries: GlobalProductMarketEntry[] = [];
  for (const [resource, bucket] of byRes.entries()) {
    if (bucket.totalProvinces <= 0 || bucket.totalOutput <= 0) continue;
    const meta = RESOURCE_INFO[resource] || RESOURCE_INFO.TAHIL;

    const producers: ProductProducerShare[] = Array.from(bucket.byNation.entries())
      .map(([nationId, agg]) => {
        const n = nations[nationId];
        const sharePct = Number(((agg.output / bucket.totalOutput) * 100).toFixed(1));
        return {
          nationId,
          nationName: n ? cleanNationName(n.name) : nationId,
          flagCode: n?.flagCode || nationId,
          color: n?.color || '#c89d54',
          provinceCount: agg.count,
          outputValue: Math.round(agg.output),
          sharePct,
          estimatedDailyTransferGold: estimateConcessionDailyTransferGold(agg.output),
          hasActiveConcession: concessionSet.has(`${nationId}:${resource}`),
        };
      })
      .sort((a, b) => b.outputValue - a.outputValue);

    const top5 = producers.slice(0, 5);
    const top5Sum = top5.reduce((s, p) => s + p.sharePct, 0);
    const pieSlices: ProductPieSlice[] = top5.map((p) => ({
      id: p.nationId,
      label: p.nationName,
      color: p.color,
      sharePct: p.sharePct,
      nationId: p.nationId,
    }));
    const remainderPct = Number(Math.max(0, 100 - top5Sum).toFixed(1));
    if (producers.length > 5 && remainderPct >= 0.5) {
      pieSlices.push({
        id: '__OTHER__',
        label: `Diğer (${producers.length - 5})`,
        color: OTHER_SLICE_COLOR,
        sharePct: remainderPct,
        nationId: null,
      });
    }

    entries.push({
      resource,
      label: meta.name,
      shortName: meta.shortName,
      color: meta.color,
      totalProvinces: bucket.totalProvinces,
      totalOutput: Math.round(bucket.totalOutput),
      warAffectedPct: Math.round((bucket.warProvinces / bucket.totalProvinces) * 100),
      producers,
      pieSlices,
    });
  }

  return entries.sort((a, b) => b.totalOutput - a.totalOutput);
}

/** Builds ranked list of trading countries for the "Ülkeler" tab. */
export function computeTradeCountryRankings(
  market: GlobalProductMarketEntry[],
  nations: Record<string, Nation>,
  relations: Record<string, DiplomaticRelation>,
  wars: ActiveWar[],
  playerNationId: string
): TradeCountrySummary[] {
  const byNation = new Map<
    string,
    {
      totalOutput: number;
      provinceCount: number;
      resources: Array<{
        resource: ResourceType;
        label: string;
        color: string;
        sharePct: number;
        output: number;
      }>;
    }
  >();

  for (const entry of market) {
    for (const p of entry.producers) {
      let agg = byNation.get(p.nationId);
      if (!agg) {
        agg = { totalOutput: 0, provinceCount: 0, resources: [] };
        byNation.set(p.nationId, agg);
      }
      agg.totalOutput += p.outputValue;
      agg.provinceCount += p.provinceCount;
      agg.resources.push({
        resource: entry.resource,
        label: entry.shortName,
        color: entry.color,
        sharePct: p.sharePct,
        output: p.outputValue,
      });
    }
  }

  const allConcessions = getAllTradeConcessions(nations);
  const concessionCountByNation = new Map<string, number>();
  for (const c of allConcessions) {
    concessionCountByNation.set(
      c.grantorNationId,
      (concessionCountByNation.get(c.grantorNationId) || 0) + 1
    );
    concessionCountByNation.set(
      c.holderNationId,
      (concessionCountByNation.get(c.holderNationId) || 0) + 1
    );
  }

  const list: TradeCountrySummary[] = [];
  for (const [nationId, agg] of byNation.entries()) {
    const n = nations[nationId];
    if (!n || n.isEliminated) continue;
    const rel =
      nationId === playerNationId
        ? undefined
        : relations[relationKey(playerNationId, nationId)];
    agg.resources.sort((a, b) => b.output - a.output);
    list.push({
      nationId,
      nationName: cleanNationName(n.name),
      flagCode: n.flagCode,
      color: n.color,
      totalOutput: Math.round(agg.totalOutput),
      provinceCount: agg.provinceCount,
      topResources: agg.resources.slice(0, 2).map(({ resource, label, color, sharePct }) => ({
        resource,
        label,
        color,
        sharePct,
      })),
      activeConcessionCount: concessionCountByNation.get(nationId) || 0,
      relationScore: rel?.score ?? 0,
      isAtWarWithPlayer:
        nationId !== playerNationId && Boolean(isAtWar(wars, playerNationId, nationId)),
      isEmbargoedWithPlayer: Boolean(rel && isNationEmbargoed(rel, playerNationId)),
      hasTradeAgreement: Boolean(rel?.hasTradeAgreement),
    });
  }

  return list.sort((a, b) => b.totalOutput - a.totalOutput);
}

/** Summarizes active enemy naval blockade trade damage & our own seized blockade trade. */
export function computeNavalBlockadeTradeReport(input: {
  nationId: string;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  wars: ActiveWar[];
  navalFleets: NavalFleet[];
  blockadePenaltyLoss: number;
  seizedBlockadeIncome: number;
  blockadedCorridorCount: number;
}): NavalBlockadeTradeReport {
  const {
    nationId,
    territories,
    nations,
    wars,
    navalFleets,
    blockadePenaltyLoss,
    seizedBlockadeIncome,
    blockadedCorridorCount,
  } = input;

  const blockadedSet =
    wars.length > 0 && navalFleets.length > 0
      ? getNavalFleetBlockadedTerritoryIds(territories, wars, navalFleets)
      : new Set<string>();

  let totalCoastalPorts = 0;
  const blockadedPortIds: string[] = [];
  const blockadedPortNames: string[] = [];

  for (const t of Object.values(territories)) {
    if (!t || t.ownerId !== nationId || t.isOccupied || t.rebelHeld) continue;
    const isPort = Boolean(t.isCoastal || (t.buildings?.shipyard || 0) > 0);
    if (isPort) totalCoastalPorts += 1;
    if (blockadedSet.has(t.id)) {
      blockadedPortIds.push(t.id);
      blockadedPortNames.push(t.name);
    }
  }

  const enemyIds = new Set<string>();
  if (blockadedPortIds.length > 0) {
    for (const w of wars) {
      const att = w.attackers?.length ? w.attackers : [w.attackerId];
      const def = w.defenders?.length ? w.defenders : [w.defenderId];
      if (att.includes(nationId)) def.forEach((id) => enemyIds.add(id));
      else if (def.includes(nationId)) att.forEach((id) => enemyIds.add(id));
    }
  }

  const blockadingEnemyNames = Array.from(
    new Set(
      navalFleets
        .filter(
          (f) =>
            f &&
            (f.ships.heavy || 0) + (f.ships.ranged || 0) + (f.ships.fast || 0) > 0 &&
            enemyIds.has(f.ownerId)
        )
        .map((f) => cleanNationName(nations[f.ownerId]?.name || f.ownerId))
    )
  ).slice(0, 3);

  const dailyTradeLoss = Math.max(0, Math.round(blockadePenaltyLoss || 0));
  const dailySeizedIncome = Math.max(0, Math.round(seizedBlockadeIncome || 0));
  const blockadeRatio =
    totalCoastalPorts > 0
      ? Math.min(1, blockadedPortIds.length / totalCoastalPorts)
      : 0;

  return {
    blockadedPortCount: blockadedPortIds.length,
    totalCoastalPorts,
    blockadedPortIds,
    blockadedPortNames: blockadedPortNames.slice(0, 4),
    blockadingEnemyNames,
    dailyTradeLoss,
    monthlyTradeLoss: Math.round(dailyTradeLoss * 30),
    dailySeizedIncome,
    monthlySeizedIncome: Math.round(dailySeizedIncome * 30),
    blockadedCorridorCount: Math.max(0, blockadedCorridorCount || 0),
    blockadeRatio,
    hasAnyActivity:
      blockadedPortIds.length > 0 ||
      dailyTradeLoss > 0 ||
      dailySeizedIncome > 0 ||
      blockadedCorridorCount > 0,
  };
}
