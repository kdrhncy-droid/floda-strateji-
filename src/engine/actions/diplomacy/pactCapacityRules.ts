import type { DiplomaticRelation, Nation, Territory } from '../../../types/game';
import {
  computeNationDiplomaticQuotas,
  countActiveDiplomaticPacts,
} from '../../diplomaticRealismEngine';

/**
 * v1.7.13 — Diplomasi kapasitesi kuralları.
 *
 * Oyuncu ve AI aynı kapıdan geçsin diye ittifak / saldırmazlık / ticaret
 * kontenjan kontrolleri tek yerde toplandı. Temel hak 1-2 pakt; artırmak için
 * Medeniyet Avantajları > Diplomatik Kapasite, Diplomasi Teşkilatı mirası veya
 * idari teknoloji gerekir.
 */

export interface PactCapacityVerdict {
  allowed: boolean;
  reason?: string;
}

export interface PactCapacityLine {
  tierLabel: string;
  alliances: { used: number; max: number };
  nonAggression: { used: number; max: number };
  trade: { used: number; max: number };
}

function label(nation: Nation | undefined, fallback: string): string {
  const name = nation?.name?.trim();
  return name && name.length > 0 ? name : fallback;
}

/** Bir devletin anlık kapasite tablosu (UI ve kontroller için). */
export function describePactCapacity(params: {
  nation: Nation;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  nations: Record<string, Nation>;
}): PactCapacityLine {
  const { nation, territories, relations, nations } = params;
  const quotas = computeNationDiplomaticQuotas(nation, territories);
  const counts = countActiveDiplomaticPacts(nation.id, nations, relations);
  return {
    tierLabel: quotas.tierLabel,
    alliances: { used: counts.activeAlliances, max: quotas.maxAlliances },
    nonAggression: {
      used: counts.activeNonAggressionPacts,
      max: quotas.maxNonAggression,
    },
    trade: { used: counts.activeTradePacts, max: quotas.maxTradePacts },
  };
}

export function checkAllianceCapacity(params: {
  actor: Nation;
  peer: Nation;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
}): PactCapacityVerdict {
  const { actor, peer, nations, territories, relations } = params;
  const actorQuotas = computeNationDiplomaticQuotas(actor, territories);
  const peerQuotas = computeNationDiplomaticQuotas(peer, territories);
  const actorCounts = countActiveDiplomaticPacts(actor.id, nations, relations);
  const peerCounts = countActiveDiplomaticPacts(peer.id, nations, relations);

  if (actorCounts.activeAlliances >= actorQuotas.maxAlliances) {
    return {
      allowed: false,
      reason: `İttifak kapasiteniz dolu (${actorCounts.activeAlliances}/${actorQuotas.maxAlliances} · ${actorQuotas.tierLabel}). Artırmak için Medeniyet Avantajları > Diplomatik Kapasite'yi yükseltin ya da mevcut bir ittifakı sonlandırın.`,
    };
  }
  if (peerCounts.activeAlliances >= peerQuotas.maxAlliances) {
    return {
      allowed: false,
      reason: `${label(peer, 'Hedef devlet')} ittifak kapasitesi dolu (${peerCounts.activeAlliances}/${peerQuotas.maxAlliances} · ${peerQuotas.tierLabel}).`,
    };
  }
  return { allowed: true };
}

export function checkNonAggressionCapacity(params: {
  actor: Nation;
  peer: Nation;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  /** true ise yalnızca aktörün kapasitesi kontrol edilir (AI teklifi gibi) */
  actorOnly?: boolean;
}): PactCapacityVerdict {
  const { actor, peer, nations, territories, relations, actorOnly } = params;
  const actorQuotas = computeNationDiplomaticQuotas(actor, territories);
  const actorCounts = countActiveDiplomaticPacts(actor.id, nations, relations);

  if (actorCounts.activeNonAggressionPacts >= actorQuotas.maxNonAggression) {
    return {
      allowed: false,
      reason: `Saldırmazlık paktı kapasiteniz dolu (${actorCounts.activeNonAggressionPacts}/${actorQuotas.maxNonAggression}). Artırmak için Diplomatik Kapasite avantajını yükseltin.`,
    };
  }
  if (actorOnly) return { allowed: true };

  const peerQuotas = computeNationDiplomaticQuotas(peer, territories);
  const peerCounts = countActiveDiplomaticPacts(peer.id, nations, relations);
  if (peerCounts.activeNonAggressionPacts >= peerQuotas.maxNonAggression) {
    return {
      allowed: false,
      reason: `${label(peer, 'Hedef devlet')} saldırmazlık kapasitesi dolu (${peerCounts.activeNonAggressionPacts}/${peerQuotas.maxNonAggression}).`,
    };
  }
  return { allowed: true };
}

export function checkTradeCapacity(params: {
  actor: Nation;
  peer: Nation;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
}): PactCapacityVerdict {
  const { actor, peer, nations, territories, relations } = params;
  const actorQuotas = computeNationDiplomaticQuotas(actor, territories);
  const peerQuotas = computeNationDiplomaticQuotas(peer, territories);
  const actorCounts = countActiveDiplomaticPacts(actor.id, nations, relations);
  const peerCounts = countActiveDiplomaticPacts(peer.id, nations, relations);

  if (actorCounts.activeTradePacts >= actorQuotas.maxTradePacts) {
    return {
      allowed: false,
      reason: `Ticaret anlaşması kapasiteniz dolu (${actorCounts.activeTradePacts}/${actorQuotas.maxTradePacts}). Tüccar Meclisi mirası veya genişleme kapasiteyi artırır.`,
    };
  }
  if (peerCounts.activeTradePacts >= peerQuotas.maxTradePacts) {
    return {
      allowed: false,
      reason: `${label(peer, 'Hedef devlet')} ticaret kapasitesi dolu (${peerCounts.activeTradePacts}/${peerQuotas.maxTradePacts}).`,
    };
  }
  return { allowed: true };
}

/** AI↔AI: iki tarafın da saldırmazlık kapasitesi müsait mi? */
export function aiCanSignNonAggression(
  actor: Nation,
  peer: Nation,
  nations: Record<string, Nation>,
  territories: Record<string, Territory>,
  relations: Record<string, DiplomaticRelation>
): boolean {
  return checkNonAggressionCapacity({ actor, peer, nations, territories, relations }).allowed;
}

/** Yalnızca verilen devletin NAP kapasitesi müsait mi? (AI teklif filtresi) */
export function hasNonAggressionCapacity(
  nation: Nation,
  nations: Record<string, Nation>,
  territories: Record<string, Territory>,
  relations: Record<string, DiplomaticRelation>
): boolean {
  return checkNonAggressionCapacity({
    actor: nation,
    peer: nation,
    nations,
    territories,
    relations,
    actorOnly: true,
  }).allowed;
}
