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

export function computeNationDiplomaticQuotas(
  nation: Pick<
    Nation,
    'id' | 'unlockedTechs' | 'civilizationLegacies' | 'techAdvantages'
  >,
  territories: Record<string, Territory>
): NationDiplomaticQuotas {
  let provinceCount = 0;
  let totalMapProvs = 0;
  for (const t of Object.values(territories)) {
    if (!t) continue;
    totalMapProvs += 1;
    if (t.ownerId === nation.id) {
      provinceCount += 1;
    }
  }

  // Synthetic headless tests with empty `territories: {}` default to medium-power quota
  if (totalMapProvs === 0) {
    provinceCount = 8;
  }

  // v1.7.13 — sıkı diplomasi kapasitesi.
  // Temel ittifak hakkı her devlet için 1-2; artırmak medeniyet puanı
  // (Diplomatik Kapasite avantajı), miras (Diplomasi Teşkilatı) ya da idari
  // teknoloji ile mümkün. Böylece dünya 4 ayda "herkes müttefik" olmuyor.
  let baseAlliances = 1;
  let baseNonAggression = 2;
  let baseTrade = 2;
  let tierLabel = 'Küçük Devlet';

  if (provinceCount >= 80) {
    baseAlliances = 2;
    baseNonAggression = 3;
    baseTrade = 6;
    tierLabel = 'Büyük Güç';
  } else if (provinceCount >= 35) {
    baseAlliances = 2;
    baseNonAggression = 3;
    baseTrade = 5;
    tierLabel = 'Büyük Güç';
  } else if (provinceCount >= 15) {
    baseAlliances = 1;
    baseNonAggression = 2;
    baseTrade = 4;
    tierLabel = 'Bölgesel Güç';
  } else if (provinceCount >= 5) {
    baseAlliances = 1;
    baseNonAggression = 2;
    baseTrade = 3;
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

/**
 * Counts a nation's active sovereign alliances (excluding vassals) and trade agreements.
 */
export function countActiveDiplomaticPacts(
  nationId: string,
  nations: Record<string, Nation>,
  relations: Record<string, DiplomaticRelation>
): ActivePactCounts {
  let activeAlliances = 0;
  let activeTradePacts = 0;
  let activeNonAggressionPacts = 0;
  let vassalCount = 0;

  for (const peer of Object.values(nations)) {
    if (!peer || peer.id === nationId || peer.isEliminated) continue;
    if (peer.vassalOf === nationId) {
      vassalCount += 1;
    }
    const rel = relations[
      nationId < peer.id ? `${nationId}_${peer.id}` : `${peer.id}_${nationId}`
    ];
    if (!rel) continue;

    const isVassalPair =
      peer.vassalOf === nationId || nations[nationId]?.vassalOf === peer.id;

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

  return {
    activeAlliances,
    activeTradePacts,
    activeNonAggressionPacts,
    vassalCount,
  };
}

