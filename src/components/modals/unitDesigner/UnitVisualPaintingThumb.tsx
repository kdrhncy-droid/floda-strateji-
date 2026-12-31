import React, { useState } from 'react';
import { Anchor, Shield, Swords } from 'lucide-react';
import type { GameModeId, UnitTemplateCategory } from '../../../types/game';
import { getUnitVisualAsset } from '../../drawers/unitVisualLibrary';

export interface UnitVisualPaintingThumbProps {
  visualId?: string | null;
  category: UnitTemplateCategory;
  gameMode?: GameModeId | string;
  alt: string;
  className?: string;
  imgClassName?: string;
  showScrim?: boolean;
}

/**
 * Resilient oil-painting unit thumbnail with Zero-Broken-Image gradient + emblem fallback.
 */
export const UnitVisualPaintingThumb: React.FC<UnitVisualPaintingThumbProps> = ({
  visualId,
  category,
  gameMode = 'WW2_1939',
  alt,
  className = 'w-16 h-16 rounded-xl',
  imgClassName = '',
  showScrim = false,
}) => {
  const asset = getUnitVisualAsset(visualId, category, gameMode);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = Boolean(asset.src) && failedSrc !== asset.src;

  const FallbackIcon =
    category === 'naval' ? Anchor : category === 'tank' ? Shield : Swords;

  return (
    <div
      className={`relative shrink-0 overflow-hidden border border-[#caa15a]/40 bg-[#14100c] ${className}`}
      style={{ background: asset.fallbackGradient }}
    >
      {showImage ? (
        <img
          src={asset.src}
          alt={alt}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(asset.src)}
          style={{ objectPosition: asset.objectPosition }}
          className={`w-full h-full object-cover modern-preserve-img ${imgClassName}`}
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center gap-1 p-1 text-[#e8d5b0]">
          <FallbackIcon className="w-5 h-5 opacity-80" aria-hidden="true" />
        </div>
      )}
      {showScrim && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent"
        />
      )}
    </div>
  );
};
