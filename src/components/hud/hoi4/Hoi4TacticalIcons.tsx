import React from 'react';

export interface TacticalIconProps {
  className?: string;
}

/**
 * Multi-layered brass, steel, crimson and cyan vector SVG emblems
 * strictly scoped to the HOI4 x AoH3 Tactical mod UI.
 */

export const FocusGearEmblem: React.FC<TacticalIconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="h4_gold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#fde68a" />
        <stop offset="55%" stopColor="#d97706" />
        <stop offset="100%" stopColor="#92400e" />
      </linearGradient>
      <linearGradient id="h4_steel" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#e2e8f0" />
        <stop offset="100%" stopColor="#475569" />
      </linearGradient>
    </defs>
    <rect x="2" y="2" width="28" height="28" rx="6" fill="#0f172a" stroke="#475569" strokeWidth="1.2" />
    <path d="M16 5.5v4M16 22.5v4M5.5 16h4M22.5 16h4" stroke="#94a3b8" strokeWidth="1.6" strokeLinecap="round" />
    <rect x="11" y="5" width="10" height="5.5" rx="1.5" fill="url(#h4_gold)" stroke="#1e293b" strokeWidth="1" />
    <rect x="4" y="20.5" width="9" height="6" rx="1.5" fill="#1e3a5f" stroke="#38bdf8" strokeWidth="1.1" />
    <rect x="19" y="20.5" width="9" height="6" rx="1.5" fill="#7f1d1d" stroke="#f87171" strokeWidth="1.1" />
    <path d="M16 10.5v4.5m0 0H8.5v5.5m7.5-5.5h7.5v5.5" fill="none" stroke="url(#h4_steel)" strokeWidth="1.7" strokeLinejoin="round" />
    <circle cx="16" cy="15" r="2.2" fill="#f59e0b" stroke="#0f172a" strokeWidth="0.9" />
  </svg>
);

export const ScienceBeakerEmblem: React.FC<TacticalIconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
    <rect x="2" y="2" width="28" height="28" rx="6" fill="#0d1b2a" stroke="#38bdf8" strokeOpacity="0.45" strokeWidth="1.2" />
    <path d="M12.5 6h7M13.5 6v6.5L7.8 23.2A2.2 2.2 0 0 0 9.7 26.5h12.6a2.2 2.2 0 0 0 1.9-3.3L18.5 12.5V6" fill="#16283d" stroke="#bae6fd" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
    <path d="M9.6 20.5h12.8l1.6 2.9a1.2 1.2 0 0 1-1.1 1.8H9.1a1.2 1.2 0 0 1-1.1-1.8l1.6-2.9Z" fill="#0ea5e9" />
    <circle cx="14" cy="22.5" r="1.2" fill="#e0f2fe" />
    <circle cx="18" cy="18" r="1.1" fill="#7dd3fc" />
    <circle cx="15.5" cy="15.2" r="0.9" fill="#bae6fd" />
  </svg>
);

export const ProductionAnvilEmblem: React.FC<TacticalIconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
    <rect x="2" y="2" width="28" height="28" rx="6" fill="#1c1917" stroke="#f59e0b" strokeOpacity="0.45" strokeWidth="1.2" />
    <path d="M6 12h15l5 3-5 3h-3v4.5h3.5V25h-14v-2.5H11V18H8l-3.5-4.2L6 12Z" fill="#94a3b8" stroke="#0f172a" strokeWidth="1.1" strokeLinejoin="round" />
    <path d="M9 12h11v2.5H9z" fill="#e2e8f0" />
    <path d="M19.5 6.5 25 12l-2.4 2.4-5.5-5.5L19.5 6.5Z" fill="#d97706" stroke="#fde68a" strokeWidth="0.9" />
    <path d="M13 15 18.5 9.5" stroke="#fde68a" strokeWidth="2.1" strokeLinecap="round" />
  </svg>
);

export const TradeScaleEmblem: React.FC<TacticalIconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
    <rect x="2" y="2" width="28" height="28" rx="6" fill="#17191f" stroke="#d97706" strokeOpacity="0.5" strokeWidth="1.2" />
    <path d="M16 6.5v17.5M10.5 25.5h11M7.5 11h17" stroke="#fbbf24" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M7.5 11 5 17.5h5L7.5 11ZM24.5 11 22 17.5h5L24.5 11Z" fill="none" stroke="#94a3b8" strokeWidth="1.2" />
    <path d="M4.5 17.5a3 2.5 0 0 0 6 0Zm17 0a3 2.5 0 0 0 6 0Z" fill="#f59e0b" stroke="#78350f" strokeWidth="0.9" />
    <circle cx="16" cy="7" r="1.8" fill="#fde68a" />
  </svg>
);

export const DiplomacyHandshakeEmblem: React.FC<TacticalIconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
    <rect x="2" y="2" width="28" height="28" rx="6" fill="#111827" stroke="#60a5fa" strokeOpacity="0.45" strokeWidth="1.2" />
    <path d="M4.5 13.5 10 9l5.5 4.2L19 9.5l8.5 4-4 7.5-4-1.5-3.5 3-4.5-2-2.5 1.5-4.5-8.5Z" fill="#38bdf8" fillOpacity="0.22" stroke="#bae6fd" strokeWidth="1.4" strokeLinejoin="round" />
    <path d="M10.5 15.5 14 19l4.5-4.5M14 19l2.5 2.5m2-4.5 2.5 2.5" stroke="#fbbf24" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="16" cy="7.5" r="2" fill="#fbbf24" />
  </svg>
);

export const ArmyHelmetEmblem: React.FC<TacticalIconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
    <rect x="2" y="2" width="28" height="28" rx="6" fill="#181c16" stroke="#84cc16" strokeOpacity="0.45" strokeWidth="1.2" />
    <path d="M6.5 19.5c0-6.2 4.2-10.5 9.5-10.5s9.5 4.3 9.5 10.5l1.5 2H5l1.5-2Z" fill="#4d6b3c" stroke="#d9f99d" strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M9 18.5h14" stroke="#1e293b" strokeWidth="1.6" />
    <path d="M16 11v6.5M13.5 14.5h5" stroke="#fbbf24" strokeWidth="1.5" strokeLinecap="round" />
    <path d="M9.5 22.5h13" stroke="#94a3b8" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

export const ManpowerEmblem: React.FC<TacticalIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <circle cx="9.5" cy="7" r="3.2" fill="#bae6fd" stroke="#0c4a6e" strokeWidth="1" />
    <path d="M3.5 19c0-3.2 2.7-5.5 6-5.5s6 2.3 6 5.5H3.5Z" fill="#38bdf8" stroke="#0c4a6e" strokeWidth="1" />
    <circle cx="16.5" cy="8.5" r="2.5" fill="#94a3b8" />
    <path d="M14.5 19h6.5c0-2.6-1.8-4.5-4.3-4.5" fill="#64748b" />
  </svg>
);

export const TreasuryCoinsEmblem: React.FC<TacticalIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <ellipse cx="10" cy="17.5" rx="6.5" ry="2.6" fill="#b45309" stroke="#fef3c7" strokeWidth="0.9" />
    <ellipse cx="10" cy="14" rx="6.5" ry="2.6" fill="#d97706" stroke="#fef3c7" strokeWidth="0.9" />
    <ellipse cx="10" cy="10.5" rx="6.5" ry="2.6" fill="#fbbf24" stroke="#fef3c7" strokeWidth="0.9" />
    <circle cx="16.5" cy="8" r="4" fill="#fde047" stroke="#92400e" strokeWidth="1.1" />
    <path d="M16.5 6v4m-1.5-2h3" stroke="#78350f" strokeWidth="1.2" strokeLinecap="round" />
  </svg>
);

export const LegacyStarEmblem: React.FC<TacticalIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      d="M12 2.5 14.9 8.4l6.5.9-4.7 4.6 1.1 6.4L12 17.2l-5.8 3.1 1.1-6.4L2.6 9.3l6.5-.9L12 2.5Z"
      fill="#fbbf24"
      stroke="#92400e"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <circle cx="12" cy="12" r="2.2" fill="#fef3c7" />
  </svg>
);

export const StabilityScaleEmblem: React.FC<TacticalIconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path d="M12 4v15M7 20h10M5 8h14" stroke="#38bdf8" strokeWidth="2" strokeLinecap="round" />
    <path d="M3 13.5a2.5 2 0 0 0 5 0L5.5 8Zm13 0a2.5 2 0 0 0 5 0L18.5 8Z" fill="#7dd3fc" stroke="#0284c7" strokeWidth="0.9" />
  </svg>
);

export const MoraleCrestEmblem: React.FC<TacticalIconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path d="M12 3 4.5 6.2v5.6c0 4.8 3.2 8.2 7.5 9.7 4.3-1.5 7.5-4.9 7.5-9.7V6.2L12 3Z" fill="#065f46" stroke="#34d399" strokeWidth="1.4" />
    <path d="M8.5 12.2 11 14.7l4.8-5" fill="none" stroke="#a7f3d0" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const FactoryEmblem: React.FC<TacticalIconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path d="M3 20V10l5.5 3.5V10l5.5 3.5V8h7v12H3Z" fill="#64748b" stroke="#e2e8f0" strokeWidth="1.1" strokeLinejoin="round" />
    <rect x="16" y="4" width="3.5" height="4" fill="#f97316" />
    <rect x="6" y="15" width="2.5" height="2.5" fill="#fbbf24" />
    <rect x="11" y="15" width="2.5" height="2.5" fill="#fbbf24" />
    <rect x="16" y="15" width="2.5" height="2.5" fill="#fbbf24" />
  </svg>
);

export const SupplyCrateEmblem: React.FC<TacticalIconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <rect x="4" y="6" width="16" height="14" rx="2" fill="#92400e" stroke="#fbbf24" strokeWidth="1.2" />
    <path d="M4 10.5h16M9 6v14M15 6v14" stroke="#f59e0b" strokeWidth="1.1" />
    <path d="M8 4h8l1 2H7l1-2Z" fill="#fbbf24" />
  </svg>
);

export const BellAlertEmblem: React.FC<TacticalIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path d="M12 3.5a5.5 5.5 0 0 0-5.5 5.5v4.2L4.5 16v1.5h15V16l-2-2.8V9A5.5 5.5 0 0 0 12 3.5Z" fill="#fbbf24" stroke="#78350f" strokeWidth="1.2" strokeLinejoin="round" />
    <circle cx="12" cy="19.5" r="2" fill="#f59e0b" />
  </svg>
);

export const TrophyEmblem: React.FC<TacticalIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path d="M7 4h10v5.5a5 5 0 0 1-10 0V4Z" fill="#fbbf24" stroke="#92400e" strokeWidth="1.2" />
    <path d="M7 5.5H4.2a2.5 2.5 0 0 0 2.8 4.2M17 5.5h2.8a2.5 2.5 0 0 1-2.8 4.2" fill="none" stroke="#f59e0b" strokeWidth="1.5" />
    <path d="M12 14.5V19m-4 1.5h8" stroke="#fde047" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

export const SearchSpyglassEmblem: React.FC<TacticalIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <circle cx="10.5" cy="10.5" r="6" fill="#0ea5e9" fillOpacity="0.24" stroke="#bae6fd" strokeWidth="1.8" />
    <path d="m15.2 15.2 4.8 4.8" stroke="#fbbf24" strokeWidth="2.5" strokeLinecap="round" />
  </svg>
);

export const NewsGlobeEmblem: React.FC<TacticalIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <rect x="4" y="5" width="16" height="14" rx="2" fill="#1e293b" stroke="#94a3b8" strokeWidth="1.3" />
    <rect x="6.5" y="8" width="5" height="4.5" fill="#38bdf8" />
    <path d="M13 8.5h4.5M13 11.5h4.5M6.5 15h11" stroke="#e2e8f0" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

export const SettingsCogEmblem: React.FC<TacticalIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      d="M12 2.8 13.7 5l2.6-.3.9 2.5 2.4 1-.6 2.5 1.8 1.9-1.8 1.9.6 2.5-2.4 1-.9 2.5-2.6-.3L12 21.2 10.3 19l-2.6.3-.9-2.5-2.4-1 .6-2.5L3.2 12 5 10.1l-.6-2.5 2.4-1 .9-2.5 2.6.3L12 2.8Z"
      fill="#64748b"
      stroke="#e2e8f0"
      strokeWidth="1.1"
    />
    <circle cx="12" cy="12" r="3.4" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.3" />
  </svg>
);

export const MapModeEmblem: React.FC<{
  mode: 'POLITICAL' | 'TERRAIN' | 'ECONOMIC' | 'WEATHER' | 'MILITARY' | 'WARS';
  className?: string;
}> = ({ mode, className = 'w-4 h-4' }) => {
  switch (mode) {
    case 'POLITICAL':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path d="M4 19h16M6 19v-7m4 7v-7m4 7v-7m4 7v-7M3.5 10 12 4.5 20.5 10H3.5Z" fill="#fbbf24" fillOpacity="0.25" stroke="#fbbf24" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
      );
    case 'TERRAIN':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path d="M2.5 19 8.5 7.5l4.2 6.3 3.3-4.3L21.5 19H2.5Z" fill="#65a30d" stroke="#d9f99d" strokeWidth="1.3" strokeLinejoin="round" />
          <path d="m7 10.5 1.5-3 1.8 2.6H7Z" fill="#f8fafc" />
        </svg>
      );
    case 'ECONOMIC':
      return <SupplyCrateEmblem className={className} />;
    case 'WEATHER':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="15.5" cy="8.5" r="3.5" fill="#fbbf24" />
          <path d="M6.5 17.5h9.5a3.5 3.5 0 0 0 .4-7 4.8 4.8 0 0 0-9.2-1 3.6 3.6 0 0 0-.7 8Z" fill="#bae6fd" stroke="#0284c7" strokeWidth="1.2" />
        </svg>
      );
    case 'MILITARY':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="12" cy="6" r="2.2" fill="#38bdf8" />
          <path d="M12 8.2v11.5M7 11.5h10M5.5 14.5a6.5 6.5 0 0 0 13 0" fill="none" stroke="#7dd3fc" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'WARS':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="7.5" fill="#7f1d1d" fillOpacity="0.45" stroke="#f87171" strokeWidth="1.6" />
          <path d="M12 2.5v4.5M12 17v4.5M2.5 12H7m10 0h4.5" stroke="#fca5a5" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="12" cy="12" r="2" fill="#ef4444" />
        </svg>
      );
  }
};

export const WarCrosshairsEmblem: React.FC<TacticalIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path d="M4 17 17 4l3 3L7 20H4v-3Z" fill="#38bdf8" stroke="#0f172a" strokeWidth="1" />
    <path d="m14 7 3 3" stroke="#f8fafc" strokeWidth="1.5" />
    <path d="M4.5 19.5h14" stroke="#64748b" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

export const AttackSwordEmblem: React.FC<TacticalIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path d="M5 19 17.5 4.5 19.5 6.5 7 19H5Z" fill="#fca5a5" stroke="#7f1d1d" strokeWidth="1" />
    <path d="M19 19 6.5 4.5 4.5 6.5 17 19h2Z" fill="#ef4444" stroke="#7f1d1d" strokeWidth="1" />
    <path d="M4 16.5 7.5 20m9-3.5L20 20" stroke="#fbbf24" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

export const DefenseShieldEmblem: React.FC<TacticalIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path d="M12 3.2 4.8 6.3v5.4c0 4.6 3.1 8 7.2 9.4 4.1-1.4 7.2-4.8 7.2-9.4V6.3L12 3.2Z" fill="#10b981" stroke="#ecfdf5" strokeWidth="1.3" />
    <path d="M12 5.5v13.5" stroke="#065f46" strokeWidth="1.5" />
    <path d="M7 11.5h10" stroke="#065f46" strokeWidth="1.5" />
  </svg>
);

export const EntrenchShovelEmblem: React.FC<TacticalIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path d="M15.5 4.5 19.5 8.5l-2 2-4-4 2-2Z" fill="#fbbf24" stroke="#78350f" strokeWidth="1" />
    <path d="m15.5 8.5-7 7" stroke="#e2e8f0" strokeWidth="2" strokeLinecap="round" />
    <path d="M4 17.5 8.5 13l2.5 2.5L6.5 20 4 20v-2.5Z" fill="#94a3b8" stroke="#1e293b" strokeWidth="1" />
  </svg>
);

export const BattleArrowEmblem: React.FC<TacticalIconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
    <path d="M4 21Q10 9 20 8" fill="none" stroke="#0f172a" strokeWidth="5.5" strokeLinecap="round" />
    <path d="M4 21Q10 9 20 8" fill="none" stroke="#ef4444" strokeWidth="3.2" strokeLinecap="round" />
    <path d="m24 7.5-7.5-3.8 1.8 4-2.3 3.7 8-3.9Z" fill="#f87171" stroke="#0f172a" strokeWidth="1.1" strokeLinejoin="round" />
  </svg>
);

export const AirWingEmblem: React.FC<TacticalIconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
    <path d="M14 4 16.5 11.5 25 14v2.5l-8.5-1.2-.5 5.2 3 2v1.8L14 23l-5 1.3v-1.8l3-2-.5-5.2L3 16.5V14l8.5-2.5L14 4Z" fill="#7dd3fc" stroke="#0c4a6e" strokeWidth="1.2" strokeLinejoin="round" />
  </svg>
);

export const NavalAnchorEmblem: React.FC<TacticalIconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
    <circle cx="14" cy="6.5" r="2.5" fill="#fbbf24" stroke="#1e293b" strokeWidth="1" />
    <path d="M14 9v13.5M8.5 12.5h11M6.5 16.5a7.5 7.5 0 0 0 15 0" fill="none" stroke="#38bdf8" strokeWidth="2.2" strokeLinecap="round" />
    <path d="m5.5 17.5 1.2-2.6 2.5 1.5M22.5 17.5l-1.2-2.6-2.5 1.5" stroke="#bae6fd" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

export const RecruitTroopEmblem: React.FC<TacticalIconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
    <path d="M6.5 14.5c0-4.2 3-7 6.5-7s6.5 2.8 6.5 7H6.5Z" fill="#4ade80" stroke="#064e3b" strokeWidth="1.2" />
    <path d="M7 22c0-3.2 2.7-5.2 6-5.2s6 2 6 5.2H7Z" fill="#22c55e" stroke="#064e3b" strokeWidth="1.2" />
    <circle cx="21.5" cy="9.5" r="4" fill="#fbbf24" stroke="#78350f" strokeWidth="1" />
    <path d="M21.5 7.5v4m-2-2h4" stroke="#451a03" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

export const InfantryUnitBadgeSvg: React.FC<TacticalIconProps> = ({ className = 'w-6 h-4' }) => (
  <svg viewBox="0 0 36 24" className={className} aria-hidden="true">
    <rect x="1.5" y="2" width="33" height="20" rx="3" fill="#27402a" stroke="#a3e635" strokeWidth="1.5" />
    <path d="M4 4.5 32 19.5M32 4.5 4 19.5" stroke="#d9f99d" strokeWidth="1.8" />
    <circle cx="18" cy="12" r="2.2" fill="#bef264" />
  </svg>
);

export const ArmorUnitBadgeSvg: React.FC<TacticalIconProps> = ({ className = 'w-6 h-4' }) => (
  <svg viewBox="0 0 36 24" className={className} aria-hidden="true">
    <rect x="1.5" y="2" width="33" height="20" rx="3" fill="#3a2f18" stroke="#fbbf24" strokeWidth="1.5" />
    <rect x="8.5" y="7.5" width="19" height="9" rx="4.5" fill="none" stroke="#fde68a" strokeWidth="1.9" />
    <circle cx="13" cy="12" r="1.4" fill="#fbbf24" />
    <circle cx="18" cy="12" r="1.4" fill="#fbbf24" />
    <circle cx="23" cy="12" r="1.4" fill="#fbbf24" />
  </svg>
);

export const ArtilleryUnitBadgeSvg: React.FC<TacticalIconProps> = ({ className = 'w-6 h-4' }) => (
  <svg viewBox="0 0 36 24" className={className} aria-hidden="true">
    <rect x="1.5" y="2" width="33" height="20" rx="3" fill="#3b1d1d" stroke="#f87171" strokeWidth="1.5" />
    <circle cx="18" cy="12" r="4.2" fill="#f87171" />
    <path d="M18 5.5v2M18 16.5v2M11 12h2M23 12h2" stroke="#fecaca" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

export const WarshipUnitBadgeSvg: React.FC<TacticalIconProps> = ({ className = 'w-6 h-4' }) => (
  <svg viewBox="0 0 36 24" className={className} aria-hidden="true">
    <rect x="1.5" y="2" width="33" height="20" rx="3" fill="#172554" stroke="#38bdf8" strokeWidth="1.5" />
    <path d="M6 15h24l-3 4H9l-3-4Zm5-4h10l2 4H9l2-4Zm4-4h3v4h-3V7Z" fill="#7dd3fc" />
  </svg>
);
