import React, { useState } from 'react';
import type { GameModeId } from '../../types/game';
import scenarioMap1440 from '../../assets/images/scenario_map_1440.png';
import scenarioMap1512 from '../../assets/images/scenario_map_1512.png';
import scenarioMap1683 from '../../assets/images/scenario_map_1683.png';
import scenarioMap1876 from '../../assets/images/scenario_map_1876.png';
import scenarioMap1934 from '../../assets/images/scenario_map_1934.png';
import scenarioMap2026 from '../../assets/images/scenario_map_2026.png';

const SCENARIO_MAP_PREVIEWS: Record<GameModeId, string> = {
  EMPIRES_1440: scenarioMap1440,
  EMPIRES_1512: scenarioMap1512,
  EMPIRES_1683: scenarioMap1683,
  VICTORIA_1836: scenarioMap1876,
  SICK_MAN_1876: scenarioMap1876,
  GREAT_WAR_1914: scenarioMap1876,
  WW2_1934: scenarioMap1934,
  WW2_1939: scenarioMap1934,
  COLD_WAR_1950: scenarioMap1934,
  POST_SOVIET_1991: scenarioMap2026,
  STANDARD_2026: scenarioMap2026,
};

export interface ScenarioMapPreviewCanvasProps {
  modeId: GameModeId;
  alt: string;
  fallbackSrc?: string;
}

export const ScenarioMapPreviewCanvas: React.FC<ScenarioMapPreviewCanvasProps> = ({
  modeId,
  alt,
  fallbackSrc,
}) => {
  const src = SCENARIO_MAP_PREVIEWS[modeId] || fallbackSrc || scenarioMap2026;
  const [imageSrc, setImageSrc] = useState(src);
  const [failed, setFailed] = useState(false);
  const safeFallback = fallbackSrc || scenarioMap2026;
  return (
    failed ? (
      <div
        role="img"
        aria-label={alt}
        data-testid={`scenario-map-preview-fallback-${modeId.toLowerCase()}`}
        className="w-full h-full bg-slate-900"
      />
    ) : (
      <img
        src={imageSrc}
        alt={alt}
        loading="eager"
        decoding="async"
        data-testid={`scenario-map-preview-${modeId.toLowerCase()}`}
        onError={() => {
          if (imageSrc !== safeFallback) setImageSrc(safeFallback);
          else setFailed(true);
        }}
        className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
      />
    )
  );
};
