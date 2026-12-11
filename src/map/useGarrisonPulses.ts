import { useEffect, useRef } from 'react';
import type { Territory } from '../types/game';

/** Tracks short-lived highlights when a player's garrison grows. */
export function useGarrisonPulses(territories: Record<string, Territory>, playerNationId: string) {
  const prevPlayerGarrisonsRef = useRef<Map<string, number>>(new Map());
  const garrisonPulseUntilRef = useRef<Record<string, number>>({});

  useEffect(() => {
    if (!playerNationId || playerNationId === '__SPECTATOR__') {
      prevPlayerGarrisonsRef.current.clear();
      garrisonPulseUntilRef.current = {};
      return;
    }
    const now = Date.now();
    const prevMap = prevPlayerGarrisonsRef.current;
    const nextMap = new Map<string, number>();
    for (const id in territories) {
      const t = territories[id];
      if (!t || t.ownerId !== playerNationId) continue;
      const g = t.garrison || 0;
      nextMap.set(t.id, g);
      const prevG = prevMap.get(t.id);
      if (prevG !== undefined && g > prevG + 50) {
        garrisonPulseUntilRef.current[t.id] = now + 1400;
      }
    }
    prevPlayerGarrisonsRef.current = nextMap;
    // Prune expired pulses without allocating entries arrays
    const pulses = garrisonPulseUntilRef.current;
    for (const id in pulses) {
      if (pulses[id] <= now) {
        delete pulses[id];
      }
    }
  }, [territories, playerNationId]);

  return garrisonPulseUntilRef;
}
