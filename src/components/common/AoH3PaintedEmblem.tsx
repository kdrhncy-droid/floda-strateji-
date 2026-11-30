import React, { useState } from 'react';

export type AoH3PaintedEmblemId =
  | 'gold'
  | 'population'
  | 'tech'
  | 'legacy'
  | 'army'
  | 'manpower'
  | 'war'
  | 'offensive_pact'
  | 'defensive_pact'
  | 'trade'
  | 'non_aggression'
  | 'vassal'
  | 'nav_province'
  | 'nav_economy'
  | 'nav_construction'
  | 'nav_diplomacy'
  | 'nav_government'
  | 'map_religion'
  | 'map_culture'
  | 'map_terrain'
  | 'map_weather';

export const AOH3_EMBLEM_URLS: Record<AoH3PaintedEmblemId, string> = {
  gold: new URL(
    '../../assets/images/hud_icon_gold_1796004346601.jpg',
    import.meta.url
  ).href,
  population: new URL(
    '../../assets/images/hud_icon_population_1796004347582.jpg',
    import.meta.url
  ).href,
  tech: new URL(
    '../../assets/images/hud_icon_tech_1796004349341.jpg',
    import.meta.url
  ).href,
  legacy: new URL(
    '../../assets/images/hud_icon_legacy_1796004348271.jpg',
    import.meta.url
  ).href,
  army: new URL(
    '../../assets/images/hud_icon_army_1796004350447.jpg',
    import.meta.url
  ).href,
  manpower: new URL(
    '../../assets/images/hud_icon_manpower_1796004350996.jpg',
    import.meta.url
  ).href,
  war: new URL(
    '../../assets/images/diplo_icon_war_1796004672479.jpg',
    import.meta.url
  ).href,
  offensive_pact: new URL(
    '../../assets/images/diplo_icon_offensive_pact_1796004672842.jpg',
    import.meta.url
  ).href,
  defensive_pact: new URL(
    '../../assets/images/diplo_icon_defensive_pact_1796004674084.jpg',
    import.meta.url
  ).href,
  trade: new URL(
    '../../assets/images/diplo_icon_trade_1796004676020.jpg',
    import.meta.url
  ).href,
  non_aggression: new URL(
    '../../assets/images/diplo_icon_non_aggression_1796004678959.jpg',
    import.meta.url
  ).href,
  vassal: new URL(
    '../../assets/images/diplo_icon_vassal_1796004676378.jpg',
    import.meta.url
  ).href,
  nav_province: new URL(
    '../../assets/images/nav_icon_province_1796005455278.jpg',
    import.meta.url
  ).href,
  nav_economy: new URL(
    '../../assets/images/nav_icon_economy_1796005457501.jpg',
    import.meta.url
  ).href,
  nav_construction: new URL(
    '../../assets/images/nav_icon_construction_1796005457917.jpg',
    import.meta.url
  ).href,
  nav_diplomacy: new URL(
    '../../assets/images/nav_icon_diplomacy_1796005460667.jpg',
    import.meta.url
  ).href,
  nav_government: new URL(
    '../../assets/images/nav_icon_government_1796005457690.jpg',
    import.meta.url
  ).href,
  map_religion: new URL(
    '../../assets/images/map_icon_religion_1796005458881.jpg',
    import.meta.url
  ).href,
  map_culture: new URL(
    '../../assets/images/map_icon_culture_1796005463775.jpg',
    import.meta.url
  ).href,
  map_terrain: new URL(
    '../../assets/images/map_icon_terrain_1796005462203.jpg',
    import.meta.url
  ).href,
  map_weather: new URL(
    '../../assets/images/map_icon_weather_1796005485265.jpg',
    import.meta.url
  ).href,
};

interface AoH3PaintedEmblemProps {
  id: AoH3PaintedEmblemId;
  size?: '2xs' | 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
  fallback?: React.ReactNode;
}

const SIZE_CLASSES: Record<NonNullable<AoH3PaintedEmblemProps['size']>, string> = {
  '2xs': 'w-4 h-4 rounded-[3px]',
  xs: 'w-5 h-5 rounded-[4px]',
  sm: 'w-6 h-6 rounded-[5px]',
  md: 'w-7 h-7 rounded-[6px]',
  lg: 'w-8 h-8 rounded-[6px]',
};

export const AoH3PaintedEmblem: React.FC<AoH3PaintedEmblemProps> = ({
  id,
  size = 'sm',
  className = '',
  fallback = null,
}) => {
  const [failed, setFailed] = useState(false);

  if (failed && fallback) {
    return <>{fallback}</>;
  }

  return (
    <img
      src={AOH3_EMBLEM_URLS[id]}
      alt=""
      aria-hidden="true"
      loading="eager"
      decoding="sync"
      onError={() => setFailed(true)}
      className={`${SIZE_CLASSES[size]} shrink-0 object-cover bg-[#130f0c] border border-[#c89d54]/40 shadow-[0_1px_3px_rgba(0,0,0,0.75)] pointer-events-none ${className}`}
    />
  );
};
