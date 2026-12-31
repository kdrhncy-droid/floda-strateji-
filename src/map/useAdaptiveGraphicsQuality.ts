import { useCallback, useEffect, useRef, useState } from 'react';
import type { GraphicsQualityOption } from '../engine/gameSettings';
import {
  createPerformanceGovernorState,
  recordDrawTimeSample,
  resolveEffectiveGraphicsQuality,
} from '../utils/performanceGovernor';

export function useAdaptiveGraphicsQuality(
  userGraphicsQuality: GraphicsQualityOption,
  enabled: boolean
): {
  effectiveQuality: GraphicsQualityOption;
  recordFrameDraw: (drawDurationMs: number, elapsedMs: number, nowMs: number) => void;
} {
  const [autoTier, setAutoTier] = useState<GraphicsQualityOption>(userGraphicsQuality);
  const governorRef = useRef(createPerformanceGovernorState(userGraphicsQuality));

  useEffect(() => {
    governorRef.current = createPerformanceGovernorState(
      userGraphicsQuality,
      typeof performance !== 'undefined' ? performance.now() : 0
    );
    setAutoTier(userGraphicsQuality);
  }, [userGraphicsQuality, enabled]);

  const recordFrameDraw = useCallback(
    (drawDurationMs: number, elapsedMs: number, nowMs: number) => {
      if (!enabled) return;
      const res = recordDrawTimeSample(
        governorRef.current,
        drawDurationMs,
        elapsedMs,
        nowMs,
        userGraphicsQuality
      );
      governorRef.current = res.state;
      if (res.changed) {
        setAutoTier(res.state.currentTier);
      }
    },
    [enabled, userGraphicsQuality]
  );

  const effectiveQuality = resolveEffectiveGraphicsQuality(
    userGraphicsQuality,
    autoTier,
    enabled
  );

  return { effectiveQuality, recordFrameDraw };
}
