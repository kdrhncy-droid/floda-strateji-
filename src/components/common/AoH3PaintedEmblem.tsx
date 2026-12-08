import React, { useEffect, useState } from 'react';

import hudIconGold from '../../assets/images/resource_treasury.jpg';
import hudIconPopulation from '../../assets/images/resource_population.jpg';
import hudIconTech from '../../assets/images/resource_research.jpg';
import hudIconLegacy from '../../assets/images/resource_legacy.jpg';
import hudIconArmy from '../../assets/images/resource_army.jpg';
import hudIconManpower from '../../assets/images/resource_manpower.jpg';
import diploImprove from '../../assets/images/diplomacy_improve.jpg';
import diploDamage from '../../assets/images/diplomacy_damage.jpg';
import diploInsult from '../../assets/images/diplomacy_insult.jpg';
import diploEmbargo from '../../assets/images/diplomacy_embargo.jpg';
import diploIconWar from '../../assets/images/diplo_icon_war_1796004672479.jpg';
import diploIconOffensivePact from '../../assets/images/diplo_icon_offensive_pact_1796004672842.jpg';
import diploIconDefensivePact from '../../assets/images/diplo_icon_defensive_pact_1796004674084.jpg';
import diploIconTrade from '../../assets/images/diplo_icon_trade_1796004676020.jpg';
import diploIconNonAggression from '../../assets/images/diplo_icon_non_aggression_1796004678959.jpg';
import diploIconVassal from '../../assets/images/diplo_icon_vassal_1796004676378.jpg';
import navIconProvince from '../../assets/images/menu_province.jpg';
import navIconEconomy from '../../assets/images/menu_economy.jpg';
import navIconConstruction from '../../assets/images/menu_construction.jpg';
import navIconDiplomacy from '../../assets/images/menu_diplomacy.jpg';
import navIconGovernment from '../../assets/images/menu_government.jpg';
import mapIconReligion from '../../assets/images/map_icon_religion_1796005458881.jpg';
import mapIconCulture from '../../assets/images/map_icon_culture_1796005463775.jpg';
import mapIconTerrain from '../../assets/images/map_icon_terrain_1796005462203.jpg';
import mapIconWeather from '../../assets/images/map_icon_weather_1796005485265.jpg';
import emblemTrophyRank from '../../assets/images/emblem_trophy_rank_1796247546428.jpg';
import emblemAggressiveThreat from '../../assets/images/emblem_aggressive_threat_1796247547181.jpg';
import emblemReformsEdict from '../../assets/images/emblem_reforms_edict_1796247546483.jpg';
import emblemAdvantagesCrest from '../../assets/images/emblem_advantages_crest_1796247546903.jpg';
import emblemDoctrineSeal from '../../assets/images/emblem_doctrine_seal_1796247548276.jpg';
import ecoStraitCustoms from '../../assets/images/eco_strait_customs_1796578108368.jpg';
import ecoImperialBank from '../../assets/images/eco_imperial_bank_1796578108605.jpg';
import ecoPowerGrid from '../../assets/images/eco_power_grid_1796578109181.jpg';
import ecoInvestEmblem from '../../assets/images/eco_invest_emblem_1796582403813.jpg';
import emblemStatAttack from '../../assets/images/emblem_stat_attack_1796754928463.jpg';
import emblemStatDefense from '../../assets/images/emblem_stat_defense_1796754927306.jpg';
import emblemStatSpeed from '../../assets/images/emblem_stat_speed_1796754926314.jpg';
import emblemStatAnchor from '../../assets/images/emblem_stat_anchor_1796754929948.jpg';
import emblemStatBlockade from '../../assets/images/emblem_stat_blockade_1796754929919.jpg';
import emblemNotifScroll from '../../assets/images/emblem_notif_scroll_1796754927682.jpg';

export type AoH3PaintedEmblemId =
  | 'gold'
  | 'population'
  | 'tech'
  | 'legacy'
  | 'army'
  | 'manpower'
  | 'improve_relations'
  | 'damage_relations'
  | 'insult'
  | 'embargo'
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
  | 'map_weather'
  | 'trophy_rank'
  | 'aggressive_threat'
  | 'reforms_edict'
  | 'advantages_crest'
  | 'doctrine_seal'
  | 'strait_customs'
  | 'bank_vault'
  | 'power_grid'
  | 'eco_invest'
  | 'stat_attack'
  | 'stat_defense'
  | 'stat_speed'
  | 'stat_anchor'
  | 'stat_blockade'
  | 'notif_scroll';

export const AOH3_EMBLEM_URLS: Record<AoH3PaintedEmblemId, string> = {
  gold: hudIconGold,
  population: hudIconPopulation,
  tech: hudIconTech,
  legacy: hudIconLegacy,
  army: hudIconArmy,
  manpower: hudIconManpower,
  improve_relations: diploImprove,
  damage_relations: diploDamage,
  insult: diploInsult,
  embargo: diploEmbargo,
  war: diploIconWar,
  offensive_pact: diploIconOffensivePact,
  defensive_pact: diploIconDefensivePact,
  trade: diploIconTrade,
  non_aggression: diploIconNonAggression,
  vassal: diploIconVassal,
  nav_province: navIconProvince,
  nav_economy: navIconEconomy,
  nav_construction: navIconConstruction,
  nav_diplomacy: navIconDiplomacy,
  nav_government: navIconGovernment,
  map_religion: mapIconReligion,
  map_culture: mapIconCulture,
  map_terrain: mapIconTerrain,
  map_weather: mapIconWeather,
  trophy_rank: emblemTrophyRank,
  aggressive_threat: emblemAggressiveThreat,
  reforms_edict: emblemReformsEdict,
  advantages_crest: emblemAdvantagesCrest,
  doctrine_seal: emblemDoctrineSeal,
  strait_customs: ecoStraitCustoms,
  bank_vault: ecoImperialBank,
  power_grid: ecoPowerGrid,
  eco_invest: ecoInvestEmblem,
  stat_attack: emblemStatAttack,
  stat_defense: emblemStatDefense,
  stat_speed: emblemStatSpeed,
  stat_anchor: emblemStatAnchor,
  stat_blockade: emblemStatBlockade,
  notif_scroll: emblemNotifScroll,
};

// Eagerly preload and decode all HUD and navigation emblems at module load
const preloadedEmblemImages: HTMLImageElement[] = [];
if (typeof window !== 'undefined' && typeof Image !== 'undefined') {
  Object.values(AOH3_EMBLEM_URLS).forEach((src) => {
    if (!src) return;
    const img = new Image();
    img.decoding = 'sync';
    img.src = src;
    preloadedEmblemImages.push(img);
    img.decode?.().catch(() => undefined);
  });
}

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

const EDGE_TRIM_IDS = new Set<AoH3PaintedEmblemId>([
  'reforms_edict',
  'doctrine_seal',
  'strait_customs',
  'bank_vault',
  'power_grid',
  'eco_invest',
  'stat_attack',
  'stat_defense',
  'stat_speed',
  'stat_anchor',
  'stat_blockade',
  'notif_scroll',
]);

export const AoH3PaintedEmblem: React.FC<AoH3PaintedEmblemProps> = ({
  id,
  size = 'sm',
  className = '',
  fallback = null,
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [id]);

  const src = AOH3_EMBLEM_URLS[id];
  if ((failed || !src) && fallback) {
    return <>{fallback}</>;
  }

  return (
    <img
      src={src || undefined}
      alt=""
      aria-hidden="true"
      loading="eager"
      decoding="sync"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${SIZE_CLASSES[size]} shrink-0 object-cover bg-[#130f0c] border border-[#c89d54]/40 shadow-[0_1px_3px_rgba(0,0,0,0.75)] pointer-events-none ${
        EDGE_TRIM_IDS.has(id) ? 'scale-[1.08]' : ''
      } ${className}`}
    />
  );
};

