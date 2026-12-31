import React, { useId } from 'react';

export type CrispHudBadgeId =
  | 'gold'
  | 'tech'
  | 'legacy'
  | 'oil'
  | 'army'
  | 'war'
  | 'improve_relations'
  | 'damage_relations'
  | 'insult'
  | 'trade'
  | 'embargo'
  | 'offensive_pact'
  | 'defensive_pact'
  | 'non_aggression'
  | 'military_access'
  | 'military_base'
  | 'vassal'
  | 'population'
  | 'stability'
  | 'province'
  | 'economy'
  | 'ae'
  | 'spy'
  | 'renew'
  | 'kick'
  | 'scroll';

interface SculptedIconProps {
  id: CrispHudBadgeId;
  className?: string;
  inverted?: boolean;
}

/**
 * Authentic Age of History 3-inspired freestanding shaded miniature emblems.
 * Borderless, transparent-background SVGs with multi-stop metallic, leather,
 * marble, and steel gradients so they sit cleanly on the dark HUD bar with zero
 * neon square frames.
 */
export const AoH3SculptedSvgIcon: React.FC<SculptedIconProps> = ({
  id,
  className = 'w-6 h-6',
  inverted = false,
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const g = (name: string) => `${uid}_${name}`;

  if (inverted) {
    // High-contrast ink silhouette when nested on bright gold CTA buttons
    return (
      <svg
        viewBox="0 0 32 32"
        className={`${className} shrink-0`}
        aria-hidden="true"
      >
        {id === 'war' ? (
          <g fill="none" stroke="#14100c" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 26L23 9M23 9l3-3M23 9l-2-2M17 19l5 5M26 26L9 9M9 9L6 6M9 9l2-2M15 19l-5 5" />
          </g>
        ) : (
          <g fill="none" stroke="#14100c" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 6h14a2 2 0 0 1 2 2v16l-9-4-9 4V8a2 2 0 0 1 2-2z" />
            <path d="M12 12h8M12 16h5" />
          </g>
        )}
      </svg>
    );
  }

  switch (id) {
    // 1. HAZİNE — AoH3 3D Stacked Gold Coins (gleaming milled coin stacks + front coin)
    case 'gold':
      return (
        <svg viewBox="0 0 32 32" className={`${className} shrink-0`} aria-hidden="true">
          <defs>
            <linearGradient id={g('gTop')} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fff7c2" />
              <stop offset="45%" stopColor="#f0bd42" />
              <stop offset="100%" stopColor="#b07616" />
            </linearGradient>
            <linearGradient id={g('gSide')} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#945f10" />
              <stop offset="40%" stopColor="#e5ad32" />
              <stop offset="75%" stopColor="#ffd976" />
              <stop offset="100%" stopColor="#7c4d0b" />
            </linearGradient>
            <radialGradient id={g('gFace')} cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#fff8cc" />
              <stop offset="50%" stopColor="#ecb73c" />
              <stop offset="100%" stopColor="#9a6310" />
            </radialGradient>
          </defs>
          {/* Back tall coin stack */}
          <path d="M7 22v3c0 1.9 3.6 3.3 8 3.3s8-1.4 8-3.3v-3H7z" fill={`url(#${g('gSide')})`} stroke="#4c2d04" strokeWidth="0.7" />
          <path d="M7 18.2v3.3c0 1.9 3.6 3.3 8 3.3s8-1.4 8-3.3v-3.3H7z" fill={`url(#${g('gSide')})`} stroke="#4c2d04" strokeWidth="0.7" />
          <path d="M7 14.4v3.3c0 1.9 3.6 3.3 8 3.3s8-1.4 8-3.3v-3.3H7z" fill={`url(#${g('gSide')})`} stroke="#4c2d04" strokeWidth="0.7" />
          <path d="M7 10.6v3.3c0 1.9 3.6 3.3 8 3.3s8-1.4 8-3.3v-3.3H7z" fill={`url(#${g('gSide')})`} stroke="#4c2d04" strokeWidth="0.7" />
          <ellipse cx="15" cy="10.6" rx="8" ry="3.2" fill={`url(#${g('gTop')})`} stroke="#613b06" strokeWidth="0.75" />
          <ellipse cx="15" cy="10.6" rx="5.5" ry="1.9" fill="none" stroke="#fff6be" strokeOpacity="0.65" strokeWidth="0.7" />
          {/* Front-right leaning stack */}
          <path d="M16.5 23.5v2.6c0 1.4 2.7 2.4 6 2.4s6-1 6-2.4v-2.6h-12z" fill={`url(#${g('gSide')})`} stroke="#4c2d04" strokeWidth="0.7" />
          <ellipse cx="22.5" cy="23.5" rx="6" ry="2.4" fill={`url(#${g('gTop')})`} stroke="#613b06" strokeWidth="0.7" />
          {/* Front-left upright coin */}
          <circle cx="9.8" cy="22.5" r="5.6" fill={`url(#${g('gFace')})`} stroke="#573405" strokeWidth="0.85" />
          <circle cx="9.8" cy="22.5" r="3.9" fill="none" stroke="#fff5b8" strokeOpacity="0.7" strokeWidth="0.7" />
          <path d="M8.5 20.6c1-0.6 2.5-0.4 2.6 0.7 0.1 1-1.9 1.1-2 2.2 0 1 1.6 1.3 2.5 0.7" fill="none" stroke="#7d4b08" strokeWidth="1" strokeLinecap="round" />
        </svg>
      );

    // 2. BİLİM / ARAŞTIRMA — AoH3 Open Illuminated Leather Tome (3/4 isometric book)
    case 'tech':
      return (
        <svg viewBox="0 0 32 32" className={`${className} shrink-0`} aria-hidden="true">
          <defs>
            <linearGradient id={g('leather')} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#9c3f26" />
              <stop offset="55%" stopColor="#6c2313" />
              <stop offset="100%" stopColor="#3c1108" />
            </linearGradient>
            <linearGradient id={g('pageL')} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fff7e2" />
              <stop offset="70%" stopColor="#e5cf9f" />
              <stop offset="100%" stopColor="#b89862" />
            </linearGradient>
            <linearGradient id={g('pageR')} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f5e6c3" />
              <stop offset="65%" stopColor="#d4b882" />
              <stop offset="100%" stopColor="#9c7e4a" />
            </linearGradient>
          </defs>
          {/* Leather cover base */}
          <path
            d="M3.5 16.5L13.8 8.2c0.8-0.6 1.9-0.5 2.7 0.1l12 8.4c0.6 0.4 0.6 1.2 0 1.7l-10.2 8.6c-0.9 0.7-2.1 0.8-3 0.1L3.5 18.4c-0.6-0.5-0.6-1.4 0-1.9z"
            fill={`url(#${g('leather')})`}
            stroke="#2a0c05"
            strokeWidth="0.9"
          />
          {/* Book page block thickness */}
          <path
            d="M5.5 16.7l10.3 7.4 10.6-8.4v2.1L15.8 26.2 5.5 18.6v-1.9z"
            fill="#b8965d"
            stroke="#4a2b10"
            strokeWidth="0.55"
          />
          {/* Left open curved page */}
          <path
            d="M5.5 15.6c2.6-2.7 6.3-5.8 9.2-7.4 1.6 1.3 3.4 2.7 5.2 4.3-2.9 2-6.1 4.6-8.7 7.3-2-1.4-4-2.8-5.7-4.2z"
            fill={`url(#${g('pageL')})`}
            stroke="#6d4f27"
            strokeWidth="0.65"
          />
          {/* Right open curved page */}
          <path
            d="M11.2 19.8c2.7-2.6 6-5.2 8.8-7.2 2.2 1.5 4.4 2.9 6.5 4.2-2.8 2.4-6.2 5.1-9.5 7.4-1.9-1.4-3.9-2.9-5.8-4.4z"
            fill={`url(#${g('pageR')})`}
            stroke="#6d4f27"
            strokeWidth="0.65"
          />
          {/* Spine shadow + gold bookmark */}
          <path d="M11.2 19.8L20 12.6" stroke="#7d5824" strokeWidth="0.9" />
          <path d="M16.5 23.6l1.8 3.6 1.7-1.1-1.3-3.4z" fill="#e5b84b" stroke="#6b4408" strokeWidth="0.55" />
          {/* Delicate parchment script strokes */}
          <path d="M9.4 14.2l3.8-2.9M10.9 15.6l3.9-3M14.7 19.2l4.4-3.4M16.4 20.6l4.3-3.3" stroke="#856538" strokeOpacity="0.7" strokeWidth="0.75" strokeLinecap="round" />
        </svg>
      );

    // 3. MİRAS — AoH3 Classical Sculpted Marble Greco-Roman Bust
    case 'legacy':
      return (
        <svg viewBox="0 0 32 32" className={`${className} shrink-0`} aria-hidden="true">
          <defs>
            <linearGradient id={g('marble')} x1="0.15" y1="0" x2="0.9" y2="1">
              <stop offset="0%" stopColor="#fdfbf6" />
              <stop offset="48%" stopColor="#dcd6c9" />
              <stop offset="82%" stopColor="#9c9588" />
              <stop offset="100%" stopColor="#655f55" />
            </linearGradient>
            <linearGradient id={g('plinth')} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#777064" />
              <stop offset="45%" stopColor="#d4cdc0" />
              <stop offset="100%" stopColor="#5a544b" />
            </linearGradient>
          </defs>
          {/* Pedestal base */}
          <path d="M10 26.2h12l1.2 2.6H8.8L10 26.2z" fill={`url(#${g('plinth')})`} stroke="#2b2722" strokeWidth="0.75" />
          <path d="M12.5 23.4h7l0.8 2.8h-8.6l0.8-2.8z" fill={`url(#${g('plinth')})`} stroke="#2b2722" strokeWidth="0.65" />
          {/* Draped shoulders / bust chest */}
          <path
            d="M7.8 20.2c0.6-3.1 3.7-4.5 6.2-4.9h4c2.5 0.4 5.6 1.8 6.2 4.9l-1.8 3.6H9.6l-1.8-3.6z"
            fill={`url(#${g('marble')})`}
            stroke="#36322c"
            strokeWidth="0.8"
          />
          {/* Toga fold carving */}
          <path d="M10.4 17.7c2.4 2.2 6.8 2.6 10.6 0.4M11.6 20.7c2.2 1.1 5.6 1.1 8.4-0.3" fill="none" stroke="#7c7569" strokeWidth="0.8" strokeLinecap="round" />
          {/* Neck */}
          <path d="M13.7 13.5h4.6v2.8c0 0.8-1 1.4-2.3 1.4s-2.3-0.6-2.3-1.4v-2.8z" fill={`url(#${g('marble')})`} stroke="#403b34" strokeWidth="0.65" />
          {/* Sculpted Head */}
          <path
            d="M11.3 9.4c0-3.2 2.1-5.5 4.8-5.5 2.8 0 4.8 2.1 4.8 5.2 0 3.1-1.9 5.9-4.8 6.1-2.8-0.2-4.8-2.6-4.8-5.8z"
            fill={`url(#${g('marble')})`}
            stroke="#36322c"
            strokeWidth="0.8"
          />
          {/* Classical carved hair crown & laurel contour */}
          <path
            d="M10.8 8.8c0.3-3.1 2.4-5.2 5.3-5.2 2.8 0 4.9 1.8 5.2 4.7-1.1-1.4-2.6-2-4.7-1.9-2.2 0.1-4.1 1-5.8 2.4z"
            fill="#ebe6da"
            stroke="#5b554b"
            strokeWidth="0.7"
          />
          {/* Subtle brow & nose shadow */}
          <path d="M13.8 9.2h4.4M16 9.3v2.4M14.7 13h2.6" stroke="#7d7669" strokeWidth="0.75" strokeLinecap="round" />
        </svg>
      );

    // 3.5 PETROL — AoH3 3D Isometric Gilded-Bronze Oil Barrel & Luminous Black-Gold Droplet
    case 'oil':
      return (
        <svg viewBox="0 0 32 32" className={`${className} shrink-0`} aria-hidden="true">
          <defs>
            <linearGradient id={g('drumBody')} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#1b1917" />
              <stop offset="28%" stopColor="#4f4841" />
              <stop offset="52%" stopColor="#7a7065" />
              <stop offset="78%" stopColor="#322d28" />
              <stop offset="100%" stopColor="#12100e" />
            </linearGradient>
            <linearGradient id={g('drumTop')} x1="0.1" y1="0" x2="0.9" y2="1">
              <stop offset="0%" stopColor="#cfc4b4" />
              <stop offset="48%" stopColor="#6a6056" />
              <stop offset="100%" stopColor="#26211d" />
            </linearGradient>
            <linearGradient id={g('brassHoop')} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#7a4e0c" />
              <stop offset="35%" stopColor="#e5b343" />
              <stop offset="60%" stopColor="#fff1b8" />
              <stop offset="85%" stopColor="#b98020" />
              <stop offset="100%" stopColor="#5c3807" />
            </linearGradient>
            <radialGradient id={g('oilDrop')} cx="36%" cy="32%" r="72%">
              <stop offset="0%" stopColor="#fff4b8" />
              <stop offset="34%" stopColor="#eca026" />
              <stop offset="74%" stopColor="#6d3507" />
              <stop offset="100%" stopColor="#1b0d04" />
            </radialGradient>
          </defs>
          {/* Ground shadow subtle oval */}
          <ellipse cx="14.5" cy="27.2" rx="9" ry="2.2" fill="#090705" fillOpacity="0.55" />
          {/* 3D Barrel Cylindrical Body */}
          <path
            d="M5.5 8.8v15.4c0 2 3.8 3.5 8.5 3.5s8.5-1.5 8.5-3.5V8.8H5.5z"
            fill={`url(#${g('drumBody')})`}
            stroke="#15120f"
            strokeWidth="0.9"
          />
          {/* Lower Gilded Brass Structural Hoop */}
          <path
            d="M5.1 19.6v2.3c0 1.9 4 3.4 8.9 3.4s8.9-1.5 8.9-3.4v-2.3c0 1.9-4 3.4-8.9 3.4s-8.9-1.5-8.9-3.4z"
            fill={`url(#${g('brassHoop')})`}
            stroke="#3d2405"
            strokeWidth="0.65"
          />
          {/* Upper Gilded Brass Structural Hoop */}
          <path
            d="M5.1 13.4v2.3c0 1.9 4 3.4 8.9 3.4s8.9-1.5 8.9-3.4v-2.3c0 1.9-4 3.4-8.9 3.4s-8.9-1.5-8.9-3.4z"
            fill={`url(#${g('brassHoop')})`}
            stroke="#3d2405"
            strokeWidth="0.65"
          />
          {/* Vertical metallic specular sheen on drum */}
          <path d="M11.6 11.4v14.8" stroke="#f5ebd6" strokeOpacity="0.22" strokeWidth="1.35" strokeLinecap="round" />
          {/* 3D Top Rim & Recessed Lid */}
          <ellipse cx="14" cy="8.8" rx="8.5" ry="3.3" fill={`url(#${g('brassHoop')})`} stroke="#3c2405" strokeWidth="0.8" />
          <ellipse cx="14" cy="8.8" rx="6.9" ry="2.4" fill={`url(#${g('drumTop')})`} stroke="#211d19" strokeWidth="0.65" />
          {/* Raised Brass Bung Cap on Lid */}
          <ellipse cx="16.4" cy="8.3" rx="2.1" ry="1.05" fill={`url(#${g('brassHoop')})`} stroke="#452905" strokeWidth="0.55" />
          <ellipse cx="16.4" cy="8.1" rx="1.1" ry="0.45" fill="#fff5c8" fillOpacity="0.7" />
          {/* Front-Right Sculpted 3D Golden-Obsidian Oil Droplet */}
          <path
            d="M23.1 12.2c0 0-5.4 6.2-5.4 10.1 0 3.2 2.4 5.7 5.4 5.7s5.4-2.5 5.4-5.7c0-3.9-5.4-10.1-5.4-10.1z"
            fill={`url(#${g('oilDrop')})`}
            stroke="#2b1404"
            strokeWidth="0.95"
            strokeLinejoin="round"
          />
          {/* Glossy Liquid Crescent Highlight */}
          <path
            d="M20.3 21.8c-0.1-2.1 1.1-4.5 2.4-6.4-0.6 2.1-0.9 4.2-0.5 6.3 0.2 1.1 0.8 2 1.6 2.5-2.1 0.1-3.4-0.9-3.5-2.4z"
            fill="#fff7cc"
            fillOpacity="0.72"
          />
          {/* Golden inner droplet shimmer dot */}
          <circle cx="24.6" cy="24.4" r="1.1" fill="#f7c95c" fillOpacity="0.6" />
        </svg>
      );

    // 4. ORDU & İNSAN GÜCÜ — AoH3 Armored Steel Knight Helm & Pauldrons Bust
    case 'army':
      return (
        <svg viewBox="0 0 32 32" className={`${className} shrink-0`} aria-hidden="true">
          <defs>
            <linearGradient id={g('steel')} x1="0.1" y1="0" x2="0.95" y2="1">
              <stop offset="0%" stopColor="#f2f6fa" />
              <stop offset="42%" stopColor="#adb6c2" />
              <stop offset="78%" stopColor="#5c6470" />
              <stop offset="100%" stopColor="#2e333b" />
            </linearGradient>
            <linearGradient id={g('bronze')} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f6d586" />
              <stop offset="55%" stopColor="#c4943a" />
              <stop offset="100%" stopColor="#6f4c12" />
            </linearGradient>
          </defs>
          {/* Armored pauldrons & chestplate */}
          <path
            d="M5.4 24.4c0.6-4.4 3.4-6.9 7.2-7.6h6.8c3.8 0.7 6.6 3.2 7.2 7.6l-1.5 3.6H6.9l-1.5-3.6z"
            fill={`url(#${g('steel')})`}
            stroke="#1e2228"
            strokeWidth="0.9"
          />
          {/* Pauldron ridge lines & gilded gorget */}
          <path d="M7.2 21.8c2.1-1.3 4.3-1.8 6.4-1.8M24.8 21.8c-2.1-1.3-4.3-1.8-6.4-1.8" stroke="#363c46" strokeWidth="0.85" strokeLinecap="round" />
          <path d="M11.8 16.5h8.4l-1.2 2.9h-6l-1.2-2.9z" fill={`url(#${g('bronze')})`} stroke="#452d06" strokeWidth="0.65" />
          {/* Center breastplate ridge */}
          <path d="M16 19.4v8.2" stroke="#eef3f8" strokeOpacity="0.65" strokeWidth="1" />
          {/* Knight's Bascinet / Sallet Helm */}
          <path
            d="M10.4 11.2c0-4.2 2.4-7.1 5.6-7.1s5.6 2.9 5.6 7.1c0 2.7-1.5 5.2-5.6 6.2-4.1-1-5.6-3.5-5.6-6.2z"
            fill={`url(#${g('steel')})`}
            stroke="#1e2228"
            strokeWidth="0.9"
          />
          {/* Helm top crest */}
          <path d="M16 4.1v4.2" stroke="#f5d482" strokeWidth="1.2" strokeLinecap="round" />
          {/* Dark visor slit & breathing vents */}
          <path d="M11.9 10.7l4.1 1.1 4.1-1.1" fill="none" stroke="#15181d" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M13.3 13.4h1.4M17.3 13.4h1.4" stroke="#22272f" strokeWidth="1" strokeLinecap="round" />
        </svg>
      );

    // 5. SAVAŞ — Crossed Burnished Steel Longswords
    case 'war':
      return (
        <svg viewBox="0 0 32 32" className={`${className} shrink-0`} aria-hidden="true">
          <defs>
            <linearGradient id={g('blade')} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f5f8fc" />
              <stop offset="50%" stopColor="#b0b8c4" />
              <stop offset="100%" stopColor="#5a616d" />
            </linearGradient>
          </defs>
          {/* Blade 1 */}
          <path d="M25.5 5.2l1.4 1.4-13.2 14.5-2.6-2.6L25.5 5.2z" fill={`url(#${g('blade')})`} stroke="#252930" strokeWidth="0.7" />
          <path d="M8.5 16.5l7 7-1.4 1.4-7-7 1.4-1.4z" fill="#d9a63d" stroke="#573906" strokeWidth="0.65" />
          <path d="M9.7 21.1l-3.8 3.8 1.5 1.5 3.8-3.8" fill="#8b2626" stroke="#3c0e0e" strokeWidth="0.65" />
          {/* Blade 2 */}
          <path d="M6.5 5.2L5.1 6.6l13.2 14.5 2.6-2.6L6.5 5.2z" fill={`url(#${g('blade')})`} stroke="#252930" strokeWidth="0.7" />
          <path d="M23.5 16.5l-7 7 1.4 1.4 7-7-1.4-1.4z" fill="#e8ba52" stroke="#573906" strokeWidth="0.65" />
          <path d="M22.3 21.1l3.8 3.8-1.5 1.5-3.8-3.8" fill="#a82c2c" stroke="#3c0e0e" strokeWidth="0.65" />
        </svg>
      );

    // 6. İLİŞKİ GELİŞTİR — AoH3 White Peace Dove with Olive Branch
    case 'improve_relations':
      return (
        <svg viewBox="0 0 32 32" className={`${className} shrink-0`} aria-hidden="true">
          <defs>
            <linearGradient id={g('dove')} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="60%" stopColor="#e2e6ec" />
              <stop offset="100%" stopColor="#9aa3b0" />
            </linearGradient>
          </defs>
          <path
            d="M5.5 23.2c3.2-0.2 5.9-1.5 7.6-3.7-2.6-2.5-4.3-6.1-3.9-10.3 2.7 1.9 5.5 4.4 7.5 6.8 1.2-2.6 3.5-4.7 6.3-5.3 0.7-0.1 1.4 0.3 1.8 0.9l2.4 0.7-2.2 1.2c-0.1 4.8-3.3 9-8.1 10.6-3.6 1.2-7.8 1.1-11.4-0.9z"
            fill={`url(#${g('dove')})`}
            stroke="#3a404a"
            strokeWidth="0.8"
            strokeLinejoin="round"
          />
          <path d="M12.2 12.2c2.1 1.8 4 3.8 5.2 5.8" stroke="#b9c2cf" strokeWidth="0.8" strokeLinecap="round" />
          <path d="M24.6 12.9c1.2 1.1 2.2 2.4 2.8 3.9" stroke="#53a668" strokeWidth="1.2" strokeLinecap="round" />
          <circle cx="23.2" cy="11.7" r="0.7" fill="#23272e" />
        </svg>
      );

    // 7. İLİŞKİ DÜŞÜR — Fractured Crimson Seal & Downward Rift
    case 'damage_relations':
      return (
        <svg viewBox="0 0 32 32" className={`${className} shrink-0`} aria-hidden="true">
          <defs>
            <radialGradient id={g('wax')} cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#f07171" />
              <stop offset="55%" stopColor="#b92b2b" />
              <stop offset="100%" stopColor="#631111" />
            </radialGradient>
          </defs>
          <path
            d="M15.2 5.5c-5.6 0.4-9.7 5-9.7 10.5 0 5.4 4.1 9.9 9.4 10.4l1.1-4.8-2.2-3.4 2.4-4-1.8-3.7 0.8-5z"
            fill={`url(#${g('wax')})`}
            stroke="#3a0a0a"
            strokeWidth="0.8"
          />
          <path
            d="M17.8 5.6l-0.9 5 1.8 3.7-2.4 4 2.2 3.4-1.1 4.8c5.2-0.6 9.1-5 9.1-10.5 0-5.4-3.7-9.8-8.7-10.4z"
            fill={`url(#${g('wax')})`}
            stroke="#3a0a0a"
            strokeWidth="0.8"
          />
        </svg>
      );

    // 8. HAKARET — Blazing Crimson-Gold Flame Seal
    case 'insult':
      return (
        <svg viewBox="0 0 32 32" className={`${className} shrink-0`} aria-hidden="true">
          <defs>
            <linearGradient id={g('fire')} x1="0.5" y1="0" x2="0.5" y2="1">
              <stop offset="0%" stopColor="#ffe58f" />
              <stop offset="45%" stopColor="#f97316" />
              <stop offset="100%" stopColor="#991b1b" />
            </linearGradient>
          </defs>
          <path
            d="M16.5 4.2c1.4 3.7 5.7 5.8 6.8 10.4 0.9 3.6-0.4 7.7-3.4 10.2-1.8 1.5-4.3 2.2-6.8 1.7-3.8-0.8-6.4-4.2-6.1-8.2 0.2-2.9 1.9-5.3 3.4-7.4 0.1 1.7 0.9 2.7 1.7 3.2-0.3-3.6 1.8-7.4 4.4-9.9z"
            fill={`url(#${g('fire')})`}
            stroke="#4c0d0d"
            strokeWidth="0.85"
          />
          <path
            d="M16 14.5c1.6 1.8 2.8 4 2.4 6.4-0.3 1.8-1.6 3.1-3.1 3.1-1.7 0-2.8-1.4-2.7-3.2 0.1-2.2 1.8-4.1 3.4-6.3z"
            fill="#fff3b0"
          />
        </svg>
      );

    // 9. TİCARET — Gilded Brass Merchant Balance Scales
    case 'trade':
      return (
        <svg viewBox="0 0 32 32" className={`${className} shrink-0`} aria-hidden="true">
          <defs>
            <linearGradient id={g('brass')} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fff1b0" />
              <stop offset="50%" stopColor="#dfa93a" />
              <stop offset="100%" stopColor="#7c5310" />
            </linearGradient>
          </defs>
          <path d="M16 6.5v19M11.5 25.5h9M7.5 10.5h17" stroke={`url(#${g('brass')})`} strokeWidth="2.1" strokeLinecap="round" />
          <path d="M8.5 11l-3 7.5h6l-3-7.5zM23.5 11l-3 7.5h6l-3-7.5z" fill="none" stroke="#d4a446" strokeWidth="1.1" />
          <path d="M4.8 18.5c0 2.1 1.7 3.3 3.7 3.3s3.7-1.2 3.7-3.3H4.8zM19.8 18.5c0 2.1 1.7 3.3 3.7 3.3s3.7-1.2 3.7-3.3h-7.4z" fill={`url(#${g('brass')})`} stroke="#573906" strokeWidth="0.7" />
          <circle cx="16" cy="6.2" r="2" fill="#ffe794" stroke="#6a460b" strokeWidth="0.7" />
        </svg>
      );

    // 10. SAVUNMA PAKTI — Heraldic Steel & Gold Kite Shield
    case 'defensive_pact':
      return (
        <svg viewBox="0 0 32 32" className={`${className} shrink-0`} aria-hidden="true">
          <defs>
            <linearGradient id={g('shld')} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#4672a8" />
              <stop offset="55%" stopColor="#264369" />
              <stop offset="100%" stopColor="#14243b" />
            </linearGradient>
          </defs>
          <path
            d="M16 4.5l9.5 3.6v7.4c0 5.8-3.8 10.1-9.5 12.2-5.7-2.1-9.5-6.4-9.5-12.2V8.1L16 4.5z"
            fill={`url(#${g('shld')})`}
            stroke="#e0b860"
            strokeWidth="1.5"
          />
          <path d="M16 7.5v17.5M9.5 14h13" stroke="#f0cd79" strokeWidth="2.1" strokeLinecap="round" />
        </svg>
      );

    // 11. SALDIRI İTTİFAKI — Gilded War Banner & Spear
    case 'offensive_pact':
      return (
        <svg viewBox="0 0 32 32" className={`${className} shrink-0`} aria-hidden="true">
          <defs>
            <linearGradient id={g('ban')} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f5c65c" />
              <stop offset="55%" stopColor="#c47d1e" />
              <stop offset="100%" stopColor="#7a4208" />
            </linearGradient>
          </defs>
          <path d="M9.5 5v22" stroke="#d9d0be" strokeWidth="2" strokeLinecap="round" />
          <path d="M10.5 6.8l14.5 4.2-3.5 3.4 3.5 3.4-14.5 3.2V6.8z" fill={`url(#${g('ban')})`} stroke="#4c2805" strokeWidth="0.85" />
          <circle cx="9.5" cy="5.2" r="1.8" fill="#ffe694" stroke="#5a3906" strokeWidth="0.6" />
        </svg>
      );

    // 12. SALDIRMAZLIK — Sealed Parchment Treaty Scroll
    case 'non_aggression':
    case 'scroll':
      return (
        <svg viewBox="0 0 32 32" className={`${className} shrink-0`} aria-hidden="true">
          <defs>
            <linearGradient id={g('parch')} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fbf0d5" />
              <stop offset="65%" stopColor="#d7ba84" />
              <stop offset="100%" stopColor="#9c7c49" />
            </linearGradient>
          </defs>
          <path
            d="M8 6.5h14.5c1.7 0 3 1.3 3 3v14c0 1.4-1.1 2.5-2.5 2.5H9.5c-1.7 0-3-1.3-3-3v-14c0-1.4 0.7-2.5 1.5-2.5z"
            fill={`url(#${g('parch')})`}
            stroke="#5a401d"
            strokeWidth="0.9"
          />
          <path d="M10.5 11h10M10.5 14.8h10M10.5 18.6h6" stroke="#75572c" strokeWidth="1.2" strokeLinecap="round" />
          <circle cx="20.2" cy="20.5" r="3.4" fill={id === 'non_aggression' ? '#2e8b57' : '#b82a2a'} stroke="#3b1610" strokeWidth="0.75" />
        </svg>
      );

    // 13. VASAL — Jeweled Imperial Gold Crown
    case 'vassal':
      return (
        <svg viewBox="0 0 32 32" className={`${className} shrink-0`} aria-hidden="true">
          <defs>
            <linearGradient id={g('crn')} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fff2ae" />
              <stop offset="50%" stopColor="#e3ab35" />
              <stop offset="100%" stopColor="#8a580e" />
            </linearGradient>
          </defs>
          <path
            d="M5.5 21.5L7.4 10.2l5.2 5.2L16 8.2l3.4 7.2 5.2-5.2 1.9 11.3H5.5z"
            fill={`url(#${g('crn')})`}
            stroke="#4e3105"
            strokeWidth="0.85"
            strokeLinejoin="round"
          />
          <rect x="6.2" y="21.5" width="19.6" height="3.6" rx="1.2" fill={`url(#${g('crn')})`} stroke="#4e3105" strokeWidth="0.8" />
          <circle cx="16" cy="18.2" r="1.4" fill="#c92a2a" />
          <circle cx="11" cy="18.8" r="1.1" fill="#3b82f6" />
          <circle cx="21" cy="18.8" r="1.1" fill="#3b82f6" />
        </svg>
      );

    // 14. AMBARGO / KOVMA — Heavy Crimson-Bronze Ban Crest
    case 'embargo':
    case 'kick':
      return (
        <svg viewBox="0 0 32 32" className={`${className} shrink-0`} aria-hidden="true">
          <circle cx="16" cy="16" r="10.2" fill="#4f1616" stroke="#d9534f" strokeWidth="2.4" />
          <path d="M9.5 9.5l13 13" stroke="#f08080" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      );

    // 15. ASKERÎ GEÇİŞ — Antique Brass Compass Rose
    case 'military_access':
      return (
        <svg viewBox="0 0 32 32" className={`${className} shrink-0`} aria-hidden="true">
          <circle cx="16" cy="16" r="10.5" fill="#1e2733" stroke="#d4aa52" strokeWidth="1.7" />
          <path d="M16 7.5l2.8 8.5L16 24.5 13.2 16 16 7.5z" fill="#e6be62" stroke="#4d3608" strokeWidth="0.6" />
          <path d="M7.5 16l8.5-2.6L24.5 16 16 18.6 7.5 16z" fill="#c5cedb" stroke="#2d343e" strokeWidth="0.6" />
          <circle cx="16" cy="16" r="1.6" fill="#231c14" />
        </svg>
      );

    // 15b. ASKERÎ ÜS — Sculpted Stone Bastion with Gold Pennant
    case 'military_base':
      return (
        <svg viewBox="0 0 32 32" className={`${className} shrink-0`} aria-hidden="true">
          <path d="M16 5.5v10" stroke="#d8b468" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M16 6l8.5 3L16 12z" fill="#e6be62" stroke="#4d3608" strokeWidth="0.6" />
          <path d="M7.5 16h17v9.5h-17z" fill="#a89e8c" stroke="#3c352b" strokeWidth="0.9" />
          <path d="M7.5 16v-3h3.2v3h3.6v-3h3.4v3h3.6v-3h3.2v3z" fill="#cfc6b4" stroke="#3c352b" strokeWidth="0.85" />
          <rect x="13.5" y="19.5" width="5" height="6" rx="2.2" fill="#261f17" stroke="#524637" strokeWidth="0.7" />
        </svg>
      );

    // 16. NÜFUS — Sculpted Citizen Figures (AoH3 style)
    case 'population':
      return (
        <svg viewBox="0 0 32 32" className={`${className} shrink-0`} aria-hidden="true">
          <circle cx="10.5" cy="12" r="3" fill="#cfc7b8" stroke="#3c362e" strokeWidth="0.7" />
          <path d="M6.2 22.5c0.4-3.3 2.1-5 4.3-5s3.9 1.7 4.3 5H6.2z" fill="#a89f90" stroke="#3c362e" strokeWidth="0.7" />
          <circle cx="21.5" cy="12" r="3" fill="#cfc7b8" stroke="#3c362e" strokeWidth="0.7" />
          <path d="M17.2 22.5c0.4-3.3 2.1-5 4.3-5s3.9 1.7 4.3 5h-8.6z" fill="#a89f90" stroke="#3c362e" strokeWidth="0.7" />
          <circle cx="16" cy="10.2" r="3.6" fill="#f2ece0" stroke="#3c362e" strokeWidth="0.75" />
          <path d="M10.8 24c0.5-4.1 2.6-6.2 5.2-6.2s4.7 2.1 5.2 6.2H10.8z" fill="#e0d6c4" stroke="#3c362e" strokeWidth="0.8" />
        </svg>
      );

    // 17. İSTİKRAR / HÜKÜMET — Classical Marble Temple
    case 'stability':
      return (
        <svg viewBox="0 0 32 32" className={`${className} shrink-0`} aria-hidden="true">
          <path d="M5.5 12.2L16 6l10.5 6.2H5.5z" fill="#e6dfd1" stroke="#453f36" strokeWidth="0.85" />
          <path d="M8.5 12.5v10M13.5 12.5v10M18.5 12.5v10M23.5 12.5v10" stroke="#d9d1c2" strokeWidth="2.2" />
          <rect x="5.5" y="22.5" width="21" height="3" rx="0.8" fill="#c7beae" stroke="#453f36" strokeWidth="0.8" />
        </svg>
      );

    // 18. EYALET / EKONOMİ / AE / CASUS / YENİLE
    case 'economy':
      return (
        <svg viewBox="0 0 32 32" className={`${className} shrink-0`} aria-hidden="true">
          <path d="M6.5 23.5h19" stroke="#9e875c" strokeWidth="1.4" strokeLinecap="round" />
          <rect x="7.5" y="17" width="3.8" height="6" rx="0.6" fill="#c99a3e" stroke="#4d3307" strokeWidth="0.6" />
          <rect x="14" y="13" width="3.8" height="10" rx="0.6" fill="#e4b64c" stroke="#4d3307" strokeWidth="0.6" />
          <rect x="20.5" y="8.5" width="3.8" height="14.5" rx="0.6" fill="#6cc784" stroke="#1f5730" strokeWidth="0.65" />
        </svg>
      );

    case 'ae':
      return (
        <svg viewBox="0 0 32 32" className={`${className} shrink-0`} aria-hidden="true">
          <path d="M16 5.2L27 25H5L16 5.2z" fill="#c9581a" stroke="#f7be6d" strokeWidth="1.3" strokeLinejoin="round" />
          <path d="M16 12v6.2M16 21.4v0.6" stroke="#fff7df" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );

    case 'spy':
      return (
        <svg viewBox="0 0 32 32" className={`${className} shrink-0`} aria-hidden="true">
          <path d="M4.5 16c2.7-4.8 6.8-7.2 11.5-7.2S24.8 11.2 27.5 16c-2.7 4.8-6.8 7.2-11.5 7.2S7.2 20.8 4.5 16z" fill="#232c3d" stroke="#d1b06a" strokeWidth="1.4" />
          <circle cx="16" cy="16" r="4" fill="#8bb0d9" stroke="#17202e" strokeWidth="0.9" />
          <circle cx="16" cy="16" r="1.7" fill="#10151f" />
        </svg>
      );

    case 'renew':
      return (
        <svg viewBox="0 0 32 32" className={`${className} shrink-0`} aria-hidden="true">
          <path d="M23.5 13a8 8 0 0 0-14.3-2.5M8.5 19a8 8 0 0 0 14.3 2.5" fill="none" stroke="#e4b855" strokeWidth="2.3" strokeLinecap="round" />
          <path d="M24 8.5v5h-5M8 23.5v-5h5" fill="none" stroke="#f7d883" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'province':
    default:
      return (
        <svg viewBox="0 0 32 32" className={`${className} shrink-0`} aria-hidden="true">
          <path d="M16 5.5c-4.4 0-8 3.4-8 7.8 0 5.4 8 13.2 8 13.2s8-7.8 8-13.2c0-4.4-3.6-7.8-8-7.8z" fill="#cfa044" stroke="#4f3508" strokeWidth="0.9" />
          <circle cx="16" cy="13.2" r="3" fill="#fff2c2" stroke="#6b480c" strokeWidth="0.7" />
        </svg>
      );
  }
};
