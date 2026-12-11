import React, { useState } from 'react';
import { TerrainType } from '../../types/game';
import { Shield, Crown } from 'lucide-react';

import terrainPlainsArt from '../../assets/images/terrain_plains_ova_1796851921606.jpg';
import terrainMountainArt from '../../assets/images/terrain_mountain_daglik_1796851921257.jpg';
import terrainForestArt from '../../assets/images/terrain_forest_orman_1796851920498.jpg';
import terrainDesertArt from '../../assets/images/terrain_desert_col_1796851920514.jpg';
import terrainMetropolisArt from '../../assets/images/terrain_metropolis_city_1796851922361.jpg';
import terrainCoastalPortArt from '../../assets/images/terrain_coastal_port_1796851921550.jpg';

const TERRAIN_ART_URLS: Record<TerrainType, string> = {
  OVA: terrainPlainsArt,
  DAGLIK: terrainMountainArt,
  ORMAN: terrainForestArt,
  COL: terrainDesertArt,
  METROPOL: terrainMetropolisArt,
};

const TERRAIN_FALLBACK_GRADIENT: Record<TerrainType, string> = {
  OVA: 'linear-gradient(135deg, #27321d 0%, #4b552c 52%, #17120c 100%)',
  DAGLIK: 'linear-gradient(135deg, #2a241f 0%, #52483f 50%, #14100d 100%)',
  ORMAN: 'linear-gradient(135deg, #17271c 0%, #2d442b 52%, #0f140e 100%)',
  COL: 'linear-gradient(135deg, #4b3117 0%, #865a2b 52%, #1b1109 100%)',
  METROPOL: 'linear-gradient(135deg, #1b191d 0%, #4b3922 52%, #110d0a 100%)',
};

export interface TerrainArtBackdropProps {
  terrain: TerrainType;
  fortLevel?: number;
  isCapital?: boolean;
  isCoastal?: boolean;
  winterFrozen?: boolean;
  className?: string;
  compact?: boolean;
}

export const TerrainArtBackdrop: React.FC<TerrainArtBackdropProps> = ({
  terrain,
  fortLevel = 0,
  isCapital = false,
  isCoastal = false,
  winterFrozen = false,
  className = 'w-full h-24',
  compact = false,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const imageSrc =
    isCoastal && terrain === 'OVA'
      ? terrainCoastalPortArt
      : TERRAIN_ART_URLS[terrain] || TERRAIN_ART_URLS.OVA;

  return (
    <div
      className={`relative overflow-hidden select-none ${className}`}
      style={{
        backgroundImage: TERRAIN_FALLBACK_GRADIENT[terrain] || TERRAIN_FALLBACK_GRADIENT.OVA,
      }}
    >
      {!imgFailed && (
        <img
          src={imageSrc}
          alt=""
          aria-hidden="true"
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`w-full h-full object-cover object-center transition-transform duration-500 ${
            winterFrozen ? 'saturate-[0.72] brightness-[1.06] contrast-[1.05]' : ''
          }`}
        />
      )}

      {/* Subtle oil-painting atmospheric vignette & warm gold border rim */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background: winterFrozen
            ? 'linear-gradient(180deg, rgba(186,220,245,0.22) 0%, rgba(16,13,9,0.25) 55%, rgba(12,10,7,0.82) 100%)'
            : 'linear-gradient(180deg, rgba(14,11,8,0.16) 0%, rgba(14,11,8,0.28) 55%, rgba(12,10,7,0.84) 100%)',
        }}
      />

      {/* Compact corner emblems for fort & capital without cluttering */}
      {!compact && (fortLevel > 0 || isCapital) && (
        <div
          aria-hidden="true"
          className="absolute top-2 right-2 flex items-center gap-1 pointer-events-none"
        >
          {isCapital && (
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-[#120e0a]/85 border border-[#e0b86e]/65 text-[9.5px] font-bold text-[#f6d98c] shadow">
              <Crown className="w-2.5 h-2.5" />
              <span>Başkent</span>
            </span>
          )}
          {fortLevel > 0 && (
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-[#120e0a]/85 border border-[#caa15a]/55 text-[9.5px] font-bold text-[#e6d6b8] shadow">
              <Shield className="w-2.5 h-2.5 text-[#e0b86e]" />
              <span>Hisar {fortLevel}</span>
            </span>
          )}
        </div>
      )}
    </div>
  );
};
