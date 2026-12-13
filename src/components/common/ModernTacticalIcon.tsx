import React from 'react';
import {
  AlertTriangle,
  Anchor,
  ArrowLeftRight,
  Award,
  Ban,
  BarChart3,
  Bell,
  CloudSnow,
  Coins,
  Compass,
  Crosshair,
  Crown,
  FileCheck2,
  Flame,
  FlaskConical,
  Gauge,
  Hammer,
  Handshake,
  HeartHandshake,
  Landmark,
  Map as MapIcon,
  Banknote,
  Church,
  HardHat,
  MessageSquareWarning,
  Mountain,
  Palette,
  ScrollText,
  Shield,
  ShieldAlert,
  Ship,
  Sparkles,
  Sword,
  Swords,
  TrendingDown,
  TrendingUp,
  Trophy,
  UserPlus,
  Users,
  Zap,
} from 'lucide-react';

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

type LucideIconComp = React.ComponentType<{ className?: string; strokeWidth?: number }>;

interface ModernIconSpec {
  icon: LucideIconComp;
  color: string;
  bg: string;
  border: string;
}

const MODERN_ICON_MAP: Record<AoH3PaintedEmblemId, ModernIconSpec> = {
  gold: {
    icon: Coins,
    color: 'text-[#f0cf80]',
    bg: 'bg-[#252118]',
    border: 'border-[#d8b97a]/40',
  },
  population: {
    icon: Users,
    color: 'text-[#f3f4f6]',
    bg: 'bg-[#212328]',
    border: 'border-white/18',
  },
  tech: {
    icon: FlaskConical,
    color: 'text-[#7dd3fc]',
    bg: 'bg-[#17222b]',
    border: 'border-[#7dd3fc]/35',
  },
  legacy: {
    icon: Award,
    color: 'text-[#f0cf80]',
    bg: 'bg-[#252118]',
    border: 'border-[#d8b97a]/40',
  },
  army: {
    icon: Swords,
    color: 'text-[#fca5a5]',
    bg: 'bg-[#29191a]',
    border: 'border-[#f87171]/40',
  },
  manpower: {
    icon: HardHat,
    color: 'text-[#6ee7b7]',
    bg: 'bg-[#162520]',
    border: 'border-[#6ee7b7]/35',
  },
  improve_relations: {
    icon: HeartHandshake,
    color: 'text-[#6ee7b7]',
    bg: 'bg-[#162520]',
    border: 'border-[#6ee7b7]/35',
  },
  damage_relations: {
    icon: TrendingDown,
    color: 'text-[#fb7185]',
    bg: 'bg-[#28191c]',
    border: 'border-[#fb7185]/35',
  },
  insult: {
    icon: MessageSquareWarning,
    color: 'text-[#f43f5e]',
    bg: 'bg-[#2a181b]',
    border: 'border-[#f43f5e]/40',
  },
  embargo: {
    icon: Ban,
    color: 'text-[#fb923c]',
    bg: 'bg-[#281f17]',
    border: 'border-[#fb923c]/40',
  },
  war: {
    icon: Flame,
    color: 'text-[#f87171]',
    bg: 'bg-[#2b1818]',
    border: 'border-[#f87171]/45',
  },
  offensive_pact: {
    icon: Crosshair,
    color: 'text-[#fb923c]',
    bg: 'bg-[#281e17]',
    border: 'border-[#fb923c]/40',
  },
  defensive_pact: {
    icon: Shield,
    color: 'text-[#34d399]',
    bg: 'bg-[#162520]',
    border: 'border-[#34d399]/40',
  },
  trade: {
    icon: ArrowLeftRight,
    color: 'text-[#f0cf80]',
    bg: 'bg-[#252118]',
    border: 'border-[#d8b97a]/40',
  },
  non_aggression: {
    icon: FileCheck2,
    color: 'text-[#93c5fd]',
    bg: 'bg-[#19212c]',
    border: 'border-[#93c5fd]/35',
  },
  vassal: {
    icon: Crown,
    color: 'text-[#c4b5fd]',
    bg: 'bg-[#221d2b]',
    border: 'border-[#c4b5fd]/35',
  },
  nav_province: {
    icon: MapIcon,
    color: 'text-[#f0cf80]',
    bg: 'bg-[#212328]',
    border: 'border-white/16',
  },
  nav_economy: {
    icon: TrendingUp,
    color: 'text-[#6ee7b7]',
    bg: 'bg-[#19221e]',
    border: 'border-[#6ee7b7]/28',
  },
  nav_construction: {
    icon: Hammer,
    color: 'text-[#fbbf24]',
    bg: 'bg-[#232018]',
    border: 'border-[#fbbf24]/28',
  },
  nav_diplomacy: {
    icon: Handshake,
    color: 'text-[#93c5fd]',
    bg: 'bg-[#1a2028]',
    border: 'border-[#93c5fd]/28',
  },
  nav_government: {
    icon: Landmark,
    color: 'text-[#e5c478]',
    bg: 'bg-[#221f18]',
    border: 'border-[#d8b97a]/32',
  },
  map_religion: {
    icon: Church,
    color: 'text-[#e5c478]',
    bg: 'bg-[#221f18]',
    border: 'border-[#d8b97a]/30',
  },
  map_culture: {
    icon: Palette,
    color: 'text-[#c4b5fd]',
    bg: 'bg-[#201c28]',
    border: 'border-[#c4b5fd]/30',
  },
  map_terrain: {
    icon: Mountain,
    color: 'text-[#6ee7b7]',
    bg: 'bg-[#16231e]',
    border: 'border-[#6ee7b7]/30',
  },
  map_weather: {
    icon: CloudSnow,
    color: 'text-[#93c5fd]',
    bg: 'bg-[#18212a]',
    border: 'border-[#93c5fd]/30',
  },
  trophy_rank: {
    icon: Trophy,
    color: 'text-[#e5c478]',
    bg: 'bg-[#221f18]',
    border: 'border-[#d8b97a]/35',
  },
  aggressive_threat: {
    icon: AlertTriangle,
    color: 'text-[#f87171]',
    bg: 'bg-[#281919]',
    border: 'border-[#f87171]/35',
  },
  reforms_edict: {
    icon: ScrollText,
    color: 'text-[#e4e6eb]',
    bg: 'bg-[#1f2126]',
    border: 'border-white/15',
  },
  advantages_crest: {
    icon: Sparkles,
    color: 'text-[#e5c478]',
    bg: 'bg-[#221f18]',
    border: 'border-[#d8b97a]/35',
  },
  doctrine_seal: {
    icon: Compass,
    color: 'text-[#e5c478]',
    bg: 'bg-[#221f18]',
    border: 'border-[#d8b97a]/35',
  },
  strait_customs: {
    icon: Ship,
    color: 'text-[#7dd3fc]',
    bg: 'bg-[#172128]',
    border: 'border-[#7dd3fc]/30',
  },
  bank_vault: {
    icon: Banknote,
    color: 'text-[#e5c478]',
    bg: 'bg-[#221f18]',
    border: 'border-[#d8b97a]/35',
  },
  power_grid: {
    icon: Zap,
    color: 'text-[#fbbf24]',
    bg: 'bg-[#232017]',
    border: 'border-[#fbbf24]/35',
  },
  eco_invest: {
    icon: BarChart3,
    color: 'text-[#6ee7b7]',
    bg: 'bg-[#16231e]',
    border: 'border-[#6ee7b7]/30',
  },
  stat_attack: {
    icon: Sword,
    color: 'text-[#f87171]',
    bg: 'bg-[#26191a]',
    border: 'border-[#f87171]/35',
  },
  stat_defense: {
    icon: Shield,
    color: 'text-[#7dd3fc]',
    bg: 'bg-[#172128]',
    border: 'border-[#7dd3fc]/30',
  },
  stat_speed: {
    icon: Gauge,
    color: 'text-[#6ee7b7]',
    bg: 'bg-[#16231e]',
    border: 'border-[#6ee7b7]/30',
  },
  stat_anchor: {
    icon: Anchor,
    color: 'text-[#93c5fd]',
    bg: 'bg-[#192029]',
    border: 'border-[#93c5fd]/30',
  },
  stat_blockade: {
    icon: ShieldAlert,
    color: 'text-[#fb7185]',
    bg: 'bg-[#26191c]',
    border: 'border-[#fb7185]/35',
  },
  notif_scroll: {
    icon: Bell,
    color: 'text-[#e5c478]',
    bg: 'bg-[#221f18]',
    border: 'border-[#d8b97a]/35',
  },
};

const CONTAINER_SIZES = {
  '2xs': 'w-4 h-4 rounded-[3px]',
  xs: 'w-5 h-5 rounded-[4px]',
  sm: 'w-6 h-6 rounded-[5px]',
  md: 'w-7 h-7 rounded-[6px]',
  lg: 'w-8 h-8 rounded-[6px]',
} as const;

const GLYPH_SIZES = {
  '2xs': 'w-2.5 h-2.5',
  xs: 'w-3 h-3',
  sm: 'w-3.5 h-3.5',
  md: 'w-4 h-4',
  lg: 'w-4.5 h-4.5',
} as const;

interface ModernTacticalIconProps {
  id: AoH3PaintedEmblemId;
  size?: '2xs' | 'xs' | 'sm' | 'md' | 'lg';
  variant?: 'badge' | 'hud';
  className?: string;
}

/**
 * Crisp modern vector replacement for historical painted emblems, rendered ONLY
 * when the built-in Modern Tactical UI Overhaul Mod is enabled.
 */
export const ModernTacticalIcon: React.FC<ModernTacticalIconProps> = ({
  id,
  size = 'sm',
  variant = 'badge',
  className = '',
}) => {
  const spec = MODERN_ICON_MAP[id];
  const Icon = spec.icon;

  if (variant === 'hud') {
    return (
      <span
        aria-hidden="true"
        data-modern-icon={id}
        className={`modern-hud-icon inline-flex items-center justify-center shrink-0 rounded-[4px] border ${spec.bg} ${spec.border} ${spec.color} ${className}`}
      >
        <Icon className="w-[62%] h-[62%]" strokeWidth={2.1} />
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      data-modern-icon={id}
      className={`modern-tactical-icon inline-flex items-center justify-center shrink-0 border pointer-events-none ${CONTAINER_SIZES[size]} ${spec.bg} ${spec.border} ${spec.color} ${className}`}
    >
      <Icon className={GLYPH_SIZES[size]} strokeWidth={2.1} />
    </span>
  );
};
