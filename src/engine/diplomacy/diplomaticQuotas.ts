import type { DiplomaticRelation, Nation, Territory } from '../../types/game';
import { computeCivilizationLegacyModifiers } from '../civilizationLegacyEngine';

/**
 * v1.7.13 — Diplomasi kapasitesi (AoH3 tarzı sıkı pakt limitleri).
 *
 * `diplomaticRealismEngine` monolitinden çıkarıldı. Temel ittifak hakkı 1-2;
 * artırmak medeniyet puanı (Diplomatik Kapasite avantajı), Diplomasi Teşkilatı
 * mirası veya idari teknoloji ister. Saldırmazlık paktının da kotası vardır.
 */

export interface NationDiplomaticQuotas {
  provinceCount: number;
  maxAlliances: number;
  maxNonAggression: number;
  maxTradePacts: number;
  tierLabel: string;
}

export interface ActivePactCounts {
  activeAlliances: number;
  activeTradePacts: number;
  activeNonAggressionPacts: number;
  vassalCount: number;
}

const territoryOwnerCountCache = new WeakMap<
  Record<string, Territory>,
  { total: number; counts: Map<string, number> }
>();

function getCachedTerritoryOwnerCounts(
  territories: Record<string, Territory>
): { total: number; counts: Map<string, number> } {
  const hit = territoryOwnerCountCache.get(territories);
  if (hit) return hit;
  let total = 0;
  const counts = new Map<string, number>();
  for (const tid in territories) {
    const t = territories[tid];
    if (!t) continue;
    total += 1;
    counts.set(t.ownerId, (counts.get(t.ownerId) || 0) + 1);
  }
  const entry = { total, counts };
  territoryOwnerCountCache.set(territories, entry);
  return entry;
}

export function computeNationDiplomaticQuotas(
  nation: Pick<
    Nation,
    'id' | 'unlockedTechs' | 'civilizationLegacies' | 'techAdvantages'
  >,
  territories: Record<string, Territory>
): NationDiplomaticQuotas {
  const { total: totalMapProvs, counts } = getCachedTerritoryOwnerCounts(territories);
  let provinceCount = counts.get(nation.id) || 0;

  // Synthetic headless tests with empty `territories: {}` default to medium-power quota
  if (totalMapProvs === 0) {
    provinceCount = 8;
  }

  // Temel savunma paktı / ittifak hakkı her devlet için 1, temel ticaret anlaşması hakkı 3'tür;
  // artırmak medeniyet puanı (Diplomatik Kapasite avantajı), miras (Diplomasi Teşkilatı / Tüccar Meclisi)
  // ya da teknoloji ile mümkündür.
  const baseAlliances = 1;
  let baseNonAggression = 2;
  const baseTrade = 3;
  let tierLabel = 'Küçük Devlet';

  if (provinceCount >= 80) {
    baseNonAggression = 3;
    tierLabel = 'Büyük Güç';
  } else if (provinceCount >= 35) {
    baseNonAggression = 3;
    tierLabel = 'Büyük Güç';
  } else if (provinceCount >= 15) {
    baseNonAggression = 2;
    tierLabel = 'Bölgesel Güç';
  } else if (provinceCount >= 5) {
    baseNonAggression = 2;
    tierLabel = 'Orta Ölçekli Devlet';
  }

  const legLevels = nation.civilizationLegacies || {};
  const dipLegacyTier = legLevels.DIPLOMATIC_CORPS || 0;
  const merchLegacyTier = legLevels.MERCHANT_COUNCIL || 0;
  const legMods = computeCivilizationLegacyModifiers(nation);
  const techs = nation.unlockedTechs || [];

  // Diplomatik Kapasite avantajı: her kademe +1 ittifak / +1 saldırmazlık.
  const capacityTier = Math.max(
    0,
    Math.min(3, Math.floor(nation.techAdvantages?.DIPLOMATIC_CAPACITY ?? 0))
  );
  const bonusAlliances =
    (dipLegacyTier >= 2 ? 1 : 0) +
    (dipLegacyTier >= 4 ? 1 : 0) +
    legMods.bonusAlliances +
    capacityTier +
    (techs.includes('adm_4') ? 1 : 0) +
    (techs.includes('adm_8') ? 1 : 0);
  const bonusNonAggression =
    (dipLegacyTier >= 1 ? 1 : 0) +
    (dipLegacyTier >= 3 ? 1 : 0) +
    capacityTier;
  const bonusTrade =
    (merchLegacyTier >= 2 ? 1 : 0) +
    (merchLegacyTier >= 4 ? 1 : 0) +
    (dipLegacyTier >= 3 ? 1 : 0) +
    (dipLegacyTier >= 5 ? 1 : 0) +
    legMods.bonusTradePacts +
    (techs.includes('eco_4') || techs.includes('eco_7') ? 1 : 0);

  return {
    provinceCount,
    // Sert tavan: miras + teknoloji yığılsa bile kapasite sonsuza açılmasın.
    maxAlliances: Math.min(8, baseAlliances + bonusAlliances),
    maxNonAggression: Math.min(6, baseNonAggression + bonusNonAggression),
    maxTradePacts: Math.min(12, baseTrade + bonusTrade),
    tierLabel,
  };
}

const activePactCountCache = new WeakMap<
  Record<string, DiplomaticRelation>,
  WeakMap<Record<string, Nation>, Map<string, ActivePactCounts>>
>();

/**
 * Counts a nation's active sovereign alliances (excluding vassals) and trade agreements.
 */
export function countActiveDiplomaticPacts(
  nationId: string,
  nations: Record<string, Nation>,
  relations: Record<string, DiplomaticRelation>
): ActivePactCounts {
  let byNations = activePactCountCache.get(relations);
  if (!byNations) {
    byNations = new WeakMap();
    activePactCountCache.set(relations, byNations);
  }
  let byNationId = byNations.get(nations);
  if (!byNationId) {
    byNationId = new Map();
    byNations.set(nations, byNationId);
  }
  const cached = byNationId.get(nationId);
  if (cached) return cached;

  let activeAlliances = 0;
  let activeTradePacts = 0;
  let activeNonAggressionPacts = 0;
  let vassalCount = 0;
  const selfVassalOf = nations[nationId]?.vassalOf;

  for (const peerId in nations) {
    const peer = nations[peerId];
    if (!peer || peerId === nationId || peer.isEliminated) continue;
    if (peer.vassalOf === nationId) {
      vassalCount += 1;
    }
    const rel = relations[
      nationId < peerId ? `${nationId}_${peerId}` : `${peerId}_${nationId}`
    ];
    if (!rel) continue;

    const isVassalPair = peer.vassalOf === nationId || selfVassalOf === peerId;

    if (!isVassalPair && (rel.isAllied || Boolean(rel.allianceType))) {
      activeAlliances += 1;
    }
    if (rel.hasTradeAgreement) {
      activeTradePacts += 1;
    }
    if (rel.hasNonAggression) {
      activeNonAggressionPacts += 1;
    }
  }

  const res: ActivePactCounts = {
    activeAlliances,
    activeTradePacts,
    activeNonAggressionPacts,
    vassalCount,
  };
  byNationId.set(nationId, res);
  return res;
}

export function invalidateDiplomaticPactCache(
  relations: Record<string, DiplomaticRelation>
): void {
  activePactCountCache.delete(relations);
}

export function invalidateTerritoryQuotaCache(
  territories: Record<string, Territory>
): void {
  territoryOwnerCountCache.delete(territories);
  territoriesByOwnerCache.delete(territories);
}

const territoriesByOwnerCache = new WeakMap<
  Record<string, Territory>,
  Map<string, Territory[]>
>();

export function getTerritoriesByOwnerCached(
  territories: Record<string, Territory>
): Map<string, Territory[]> {
  const hit = territoriesByOwnerCache.get(territories);
  if (hit) return hit;
  const byOwner = new Map<string, Territory[]>();
  for (const tid in territories) {
    const t = territories[tid];
    if (!t) continue;
    let list = byOwner.get(t.ownerId);
    if (!list) {
      list = [];
      byOwner.set(t.ownerId, list);
    }
    list.push(t);
  }
  territoriesByOwnerCache.set(territories, byOwner);
  return byOwner;
}



