import { useEffect, useRef } from 'react';
import type { Territory } from '../types/game';

/** Tracks short-lived highlights when a player's garrison grows. */
export function useGarrisonPulses(territories: Record<string, Territory>, playerNationId: string) {
  const prevPlayerGarrisonsRef = useRef<Map<string, number>>(new Map());
  const garrisonPulseUntilRef = useRef<Record<string, number>>({});

  useEffect(() => {
    const now = Date.now();
    const prevMap = prevPlayerGarrisonsRef.current;
    const nextMap = new Map<string, number>();
    for (const t of Object.values(territories)) {
      if (!t || t.ownerId !== playerNationId) continue;
      const g = t.garrison || 0;
      nextMap.set(t.id, g);
      const prevG = prevMap.get(t.id);
      if (prevG !== undefined && g > prevG + 50) {
        garrisonPulseUntilRef.current[t.id] = now + 1400;
      }
    }
    prevPlayerGarrisonsRef.current = nextMap;
    // Prune expired pulses
    for (const [id, until] of Object.entries(garrisonPulseUntilRef.current)) {
      if (until <= now) {
        delete garrisonPulseUntilRef.current[id];
      }
    }
  }, [territories, playerNationId]);

  return garrisonPulseUntilRef;
}
