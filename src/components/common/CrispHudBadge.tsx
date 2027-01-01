import React from 'react';
import type { AoH3PaintedEmblemId } from './AoH3PaintedEmblem';
import {
  AoH3SculptedSvgIcon,
  type CrispHudBadgeId,
} from './AoH3SculptedSvgIcons';

export type { CrispHudBadgeId };

export type CrispHudBadgeSize = '2xs' | 'xs' | 'sm' | 'hud' | 'md';

const SIZE_CLASSES: Record<CrispHudBadgeSize, string> = {
  '2xs': 'w-4 h-4',
  xs: 'w-[18px] h-[18px]',
  sm: 'w-5 h-5',
  hud: 'w-6 h-6 sm:w-[26px] sm:h-[26px]',
  md: 'w-7 h-7',
};

export function mapEmblemIdToCrispBadgeId(
  emblemId: AoH3PaintedEmblemId
): CrispHudBadgeId {
  switch (emblemId) {
    case 'gold':
    case 'strait_customs':
      return 'gold';
    case 'bank_vault':
      return 'trade';
    case 'tech':
    case 'power_grid':
      return 'tech';
    case 'legacy':
      return 'legacy';
    case 'trophy_rank':
      return 'vassal';
    case 'advantages_crest':
      return 'scroll';
    case 'manpower':
      return 'defensive_pact';
    case 'army':
    case 'doctrine_seal':
    case 'stat_attack':
    case 'stat_speed':
    case 'stat_anchor':
      return 'army';
    case 'war':
    case 'stat_blockade':
      return 'war';
    case 'improve_relations':
    case 'nav_diplomacy':
      return 'improve_relations';
    case 'damage_relations':
      return 'damage_relations';
    case 'insult':
      return 'insult';
    case 'trade':
      return 'trade';
    case 'embargo':
      return 'embargo';
    case 'offensive_pact':
      return 'offensive_pact';
    case 'defensive_pact':
    case 'stat_defense':
      return 'defensive_pact';
    case 'non_aggression':
      return 'non_aggression';
    case 'vassal':
      return 'vassal';
    case 'population':
      return 'population';
    case 'nav_government':
    case 'reforms_edict':
      return 'stability';
    case 'nav_province':
    case 'map_terrain':
    case 'map_weather':
    case 'map_culture':
    case 'map_religion':
      return 'province';
    case 'nav_economy':
    case 'nav_construction':
    case 'eco_invest':
      return 'economy';
    case 'aggressive_threat':
      return 'ae';
    case 'notif_scroll':
    default:
      return 'scroll';
  }
}

export interface CrispHudBadgeProps {
  id: CrispHudBadgeId;
  size?: CrispHudBadgeSize;
  className?: string;
  active?: boolean;
  /** Optional override when nested inside a bright solid button (e.g. gold peace button) */
  inverted?: boolean;
}

/**
 * Borderless AoH3-inspired sculpted HUD emblem.
 * Renders directly on the dark bar/panel with a crisp drop shadow — no neon square frames.
 */
export const CrispHudBadge: React.FC<CrispHudBadgeProps> = ({
  id,
  size = 'sm',
  className = '',
  active = false,
  inverted = false,
}) => {
  const dims = SIZE_CLASSES[size];

  return (
    <span
      aria-hidden="true"
      className={`inline-flex items-center justify-center shrink-0 transition-transform ${dims} ${
        inverted
          ? ''
          : active
          ? 'drop-shadow-[0_0_5px_rgba(232,193,104,0.55)] scale-[1.04]'
          : 'drop-shadow-[0_1.5px_2px_rgba(0,0,0,0.85)]'
      } ${className}`}
    >
      <AoH3SculptedSvgIcon
        id={id}
        className="w-full h-full"
        inverted={inverted}
      />
    </span>
  );
};
