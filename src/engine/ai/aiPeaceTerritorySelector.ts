import type { Territory } from '../../types/game';
import { isMaritimeNeighborHop } from '../pathfindingEngine';

export interface SmartAiPeaceCandidateScoreContext {
  winnerId: string;
  loserId: string;
  loserCapitalId?: string;
  territories: Record<string, Territory>;
  candidates: Territory[];
  maxProvinces: number;
  allowFullAnnex: boolean;
  /** Optional filter/validator called before committing each province (checks budget, AE, etc.). */
  canPickCandidate?: (candidate: Territory, pickedIds: string[]) => boolean;
  /** Optional callback when a candidate is committed (e.g., to accumulate spent peace score). */
  onPickCandidate?: (candidate: Territory, pickedIds: string[]) => void;
}

function sqDegDist(a?: [number, number], b?: [number, number]): number {
  if (!a || !b) return 9999;
  const dx = a[0] - b[0];
  const dy = a[1] - b[1];
  return dx * dx + dy * dy;
}

/**
 * Selects provinces for a victorious AI in a peace treaty using iterative frontier
 * expansion so annexed borders are contiguous, compact, and geographically sensible
 * instead of scattered bordergore or random isolated exclaves.
 *
 * Rules:
 * 1. Always expand from existing winner homeland borders (or coastal beachheads in
 *    overseas wars) — never jump to isolated inland exclaves while border-adjacent
 *    candidates remain available.
 * 2. Smooth borders by rewarding candidates that touch MORE winner/already-picked
 *    neighbors and fewer remaining loser neighbors (captures salients/edges first).
 * 3. Prioritize reclaiming the winner's own cores (`coreOwnerId === winnerId`) and
 *    provinces the winner actually occupied during the war.
 * 4. Avoid awkwardly sniping the loser's capital in a partial peace unless no other
 *    contiguous non-capital provinces remain or full annexation is being executed.
 */
export function selectSmartAiPeaceTerritories(
  ctx: SmartAiPeaceCandidateScoreContext
): Territory[] {
  const {
    winnerId,
    loserId,
    loserCapitalId,
    territories,
    candidates,
    maxProvinces,
    allowFullAnnex,
    canPickCandidate,
    onPickCandidate,
  } = ctx;

  if (maxProvinces <= 0 || candidates.length === 0) return [];

  const winnerHomelandIds = new Set<string>();
  const winnerHomelandCoords: Array<[number, number]> = [];
  for (const t of Object.values(territories)) {
    if (t && t.ownerId === winnerId && !t.isOccupied) {
      winnerHomelandIds.add(t.id);
      if (t.centroid) winnerHomelandCoords.push(t.centroid);
    }
  }

  const ownedOrPickedIds = new Set<string>(winnerHomelandIds);
  const remaining = new Map<string, Territory>(candidates.map((c) => [c.id, c]));
  const picked: Territory[] = [];
  const pickedIds: string[] = [];

  const isLandNeighbor = (a: Territory, bId: string): boolean => {
    if (!territories[bId]) return false;
    return !isMaritimeNeighborHop(a.id, bId);
  };

  const countTouches = (cand: Territory, targetSet: Set<string>, landOnly: boolean): number => {
    let touches = 0;
    for (const nbId of cand.neighbors || []) {
      if (!targetSet.has(nbId)) continue;
      if (landOnly && !isLandNeighbor(cand, nbId)) continue;
      touches++;
    }
    return touches;
  };

  const hasAnyLandBorderWithWinner = candidates.some(
    (c) => countTouches(c, winnerHomelandIds, true) > 0
  );

  const minDistToWinnerHomeland = (cand: Territory): number => {
    if (!cand.centroid || winnerHomelandCoords.length === 0) return 0;
    let best = Infinity;
    for (const pt of winnerHomelandCoords) {
      const d = sqDegDist(cand.centroid, pt);
      if (d < best) best = d;
    }
    return Number.isFinite(best) ? Math.sqrt(best) : 0;
  };

  const isLoserCapital = (t: Territory): boolean =>
    Boolean(t.isCapital || (loserCapitalId && t.id === loserCapitalId));

  while (picked.length < maxProvinces && remaining.size > 0) {
    const remainingList = Array.from(remaining.values());

    // Determine whether any directly connected (land-adjacent, or coastal in overseas wars)
    // candidate exists right now so we never create disconnected exclaves unnecessarily.
    const eligible = remainingList.filter((cand) =>
      canPickCandidate ? canPickCandidate(cand, pickedIds) : true
    );
    if (eligible.length === 0) break;

    const landConnected = eligible.filter(
      (cand) => countTouches(cand, ownedOrPickedIds, true) > 0
    );
    const anyConnected =
      landConnected.length > 0
        ? landConnected
        : eligible.filter((cand) => countTouches(cand, ownedOrPickedIds, false) > 0);
    const coastalBeachhead =
      !hasAnyLandBorderWithWinner && picked.length === 0
        ? eligible.filter((cand) => Boolean(cand.isCoastal))
        : [];

    // Strict contiguity pool: prefer land-connected -> maritime-connected -> coastal beachhead -> fallback
    const activePool =
      landConnected.length > 0
        ? landConnected
        : anyConnected.length > 0
        ? anyConnected
        : coastalBeachhead.length > 0
        ? coastalBeachhead
        : eligible;

    const isLikelyFullAnnex = allowFullAnnex && maxProvinces >= candidates.length;
    const hasNonCapitalInPool = activePool.some((c) => !isLoserCapital(c));

    let bestCand: Territory | null = null;
    let bestScore = -Infinity;

    for (const cand of activePool) {
      const landTouches = countTouches(cand, ownedOrPickedIds, true);
      const allTouches = countTouches(cand, ownedOrPickedIds, false);
      const remainingLoserNeighbors = (cand.neighbors || []).filter(
        (nbId) =>
          remaining.has(nbId) &&
          nbId !== cand.id &&
          isLandNeighbor(cand, nbId)
      ).length;

      let score = 0;

      // 1. Contiguity & border smoothing (strongest signal: fills pockets & avoids thin tentacles)
      if (landTouches > 0) {
        score += 14000 + landTouches * 4800;
      } else if (allTouches > 0) {
        score += 7500 + allTouches * 2600;
      } else if (cand.isCoastal) {
        score += 3500;
      } else {
        score -= 22000;
      }

      // Prefer edge/salient provinces over punching deep holes inside loser territory
      score -= remainingLoserNeighbors * 850;

      // 2. Reclaiming own historical cores always comes first along the frontier
      if (cand.coreOwnerId === winnerId) {
        score += 9500;
      }

      // 3. Strongly prefer provinces the winner's own army actually occupied
      if (cand.isOccupied && cand.ownerId === winnerId) {
        score += 3600;
      } else if (cand.isOccupied && cand.ownerId !== loserId) {
        score += 1400;
      }

      // 4. Avoid carving out ONLY the loser's capital in a partial peace when other border tiles exist
      if (isLoserCapital(cand) && !isLikelyFullAnnex && hasNonCapitalInPool) {
        score -= 7200;
      }

      // 5. Compact proximity to winner's homeland + strategic economic/coastal value
      score -= minDistToWinnerHomeland(cand) * 260;
      score += Math.min(2400, (cand.baseGdp || 0) * 18);
      if (cand.isCoastal) score += 450;

      // Deterministic tiebreaker (avoid arbitrary map insertion order)
      if (
        score > bestScore ||
        (score === bestScore && bestCand && cand.id < bestCand.id)
      ) {
        bestScore = score;
        bestCand = cand;
      }
    }

    if (!bestCand) break;
    picked.push(bestCand);
    pickedIds.push(bestCand.id);
    ownedOrPickedIds.add(bestCand.id);
    if (bestCand.centroid) winnerHomelandCoords.push(bestCand.centroid);
    remaining.delete(bestCand.id);
    onPickCandidate?.(bestCand, pickedIds);
  }

  return picked;
}
