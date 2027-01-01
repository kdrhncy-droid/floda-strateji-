import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { MapMode } from '../../types/game';
import { sound } from '../../utils/soundEngine';
import {
  AoH3GlyphName,
  AoH3GlyphSvg,
} from '../illustrations/AoH3Illustrations';
import {
  AoH3PaintedEmblem,
  AoH3PaintedEmblemId,
} from '../common/AoH3PaintedEmblem';

export interface MinimapModeMeta {
  id: MapMode;
  label: string;
  shortLabel: string;
  glyph: AoH3GlyphName;
  emblemId: AoH3PaintedEmblemId;
  tone: string;
  primary?: boolean;
}

export const MINIMAP_MODE_ICONS: ReadonlyArray<MinimapModeMeta> = [
  { id: 'POLITICAL', label: 'Siyasi', shortLabel: 'Siyasi', glyph: 'crown', emblemId: 'vassal', tone: 'text-[#e0b86e]', primary: true },
  { id: 'ECONOMIC', label: 'Ekonomi', shortLabel: 'Ekonomi', glyph: 'gold', emblemId: 'gold', tone: 'text-[#e0b86e]', primary: true },
  { id: 'WARS', label: 'Savaşlar', shortLabel: 'Savaş', glyph: 'sword', emblemId: 'war', tone: 'text-rose-400', primary: true },
  { id: 'DIPLOMATIC', label: 'Diplomasi', shortLabel: 'Diplo', glyph: 'scale', emblemId: 'trade', tone: 'text-[#e0b86e]', primary: true },
  { id: 'MILITARY', label: 'Askeri', shortLabel: 'Askeri', glyph: 'shield', emblemId: 'army', tone: 'text-[#e0b86e]' },
  { id: 'RESOURCES', label: 'Kaynaklar', shortLabel: 'Kaynak', glyph: 'gold', emblemId: 'strait_customs', tone: 'text-amber-300' },
  { id: 'ECONOMIC_EFFICIENCY', label: 'Verimlilik', shortLabel: 'Verim', glyph: 'gold', emblemId: 'bank_vault', tone: 'text-emerald-300' },
  { id: 'POPULATION_DENSITY', label: 'Nüfus Yoğunluğu', shortLabel: 'Nüfus', glyph: 'globe', emblemId: 'population', tone: 'text-rose-300' },
  { id: 'TERRAIN', label: 'Arazi', shortLabel: 'Arazi', glyph: 'compass', emblemId: 'map_terrain', tone: 'text-[#e0b86e]' },
  { id: 'WEATHER', label: 'Hava', shortLabel: 'Hava', glyph: 'bolt', emblemId: 'map_weather', tone: 'text-sky-300' },
  { id: 'CULTURE', label: 'Kültür', shortLabel: 'Kültür', glyph: 'flag', emblemId: 'map_culture', tone: 'text-[#e0b86e]' },
  { id: 'RELIGION', label: 'Din', shortLabel: 'Din', glyph: 'fleur', emblemId: 'map_religion', tone: 'text-[#e0b86e]' },
  { id: 'ASSIMILATION', label: 'Asimilasyon', shortLabel: 'Asim.', glyph: 'globe', emblemId: 'nav_province', tone: 'text-[#e0b86e]' },
  { id: 'IDEOLOGY', label: 'İdeoloji', shortLabel: 'İdeoloji', glyph: 'star', emblemId: 'legacy', tone: 'text-[#e0b86e]' },
];

export const PRIMARY_MINIMAP_MODES = MINIMAP_MODE_ICONS.filter((m) => m.primary);
export const SECONDARY_MINIMAP_MODES = MINIMAP_MODE_ICONS.filter((m) => !m.primary);

export function getMinimapModeMeta(mapMode: MapMode): MinimapModeMeta {
  return MINIMAP_MODE_ICONS.find((m) => m.id === mapMode) || MINIMAP_MODE_ICONS[0];
}

interface MinimapModeStripProps {
  mapMode: MapMode;
  onSetMapMode: (mode: MapMode) => void;
}

/**
 * Mobile-friendly 4 quick map modes + labeled "Diğer" popover for the remaining 10 layers.
 * Replaces the cramped 7×2 unlabeled icon grid so phone players immediately know each layer.
 */
export const MinimapModeStrip: React.FC<MinimapModeStripProps> = ({
  mapMode,
  onSetMapMode,
}) => {
  const [moreOpen, setMoreOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const activeSecondary = SECONDARY_MINIMAP_MODES.find((m) => m.id === mapMode) ?? null;

  useEffect(() => {
    if (!moreOpen) return;
    const handleOutside = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setMoreOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMoreOpen(false);
    };
    document.addEventListener('pointerdown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [moreOpen]);

  return (
    <div
      ref={rootRef}
      data-testid="minimap-mapmode-frame"
      role="toolbar"
      aria-label="Harita katmanları"
      className="relative p-1 rounded-b-[3px] border-t border-[#caa15a]/35 bg-[#120e0a]/95"
    >
      {moreOpen && (
        <div
          data-testid="minimap-more-modes-popover"
          role="menu"
          aria-label="Diğer harita katmanları"
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute bottom-full right-0 mb-1.5 w-[224px] max-w-[calc(100vw-1rem)] rounded-lg border border-[#caa15a]/55 bg-[#15100b]/98 p-1.5 shadow-2xl backdrop-blur-md z-[60] grid grid-cols-2 gap-1"
        >
          {SECONDARY_MINIMAP_MODES.map((m) => {
            const isActive = mapMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                role="menuitemradio"
                aria-checked={isActive}
                data-testid={`minimap-mode-${m.id}`}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => {
                  sound.playClick();
                  onSetMapMode(m.id);
                  setMoreOpen(false);
                }}
                className={`min-h-[34px] px-1.5 py-1 rounded flex items-center gap-1.5 border text-left transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#caa15a]/35 border-[#f3ead7] text-[#faf2e0]'
                    : 'bg-[#1c1610] border-[#caa15a]/25 text-[#d9cbb3] hover:border-[#caa15a]/70 hover:bg-[#271e15]'
                }`}
              >
                <AoH3PaintedEmblem
                  id={m.emblemId}
                  size="xs"
                  className="w-4 h-4 rounded-[3px] shrink-0 border-transparent"
                  fallback={
                    <AoH3GlyphSvg
                      name={m.glyph}
                      className={`w-3.5 h-3.5 shrink-0 ${m.tone}`}
                    />
                  }
                />
                <span className="text-[10.5px] font-semibold leading-tight truncate">
                  {m.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div className="grid grid-cols-[repeat(4,minmax(0,1fr))_auto] gap-0.5">
        {PRIMARY_MINIMAP_MODES.map((m) => {
          const isActive = mapMode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              data-testid={`minimap-mode-${m.id}`}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => {
                sound.playClick();
                setMoreOpen(false);
                onSetMapMode(m.id);
              }}
              title={m.label}
              aria-label={`${m.label} haritası`}
              aria-pressed={isActive}
              className={`h-[30px] sm:h-[32px] p-0.5 rounded flex items-center justify-center border transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[#caa15a]/35 border-[#f3ead7] ring-1 ring-[#e0b86e]/70 shadow-sm'
                  : 'bg-[#1a140e]/90 border-[#caa15a]/25 hover:border-[#caa15a]/70 hover:bg-[#251d14]'
              }`}
            >
              <AoH3PaintedEmblem
                id={m.emblemId}
                size="xs"
                className={`w-5 h-5 rounded-[3px] ${
                  isActive ? 'border-[#fff1cc]/75' : 'border-transparent'
                }`}
                fallback={
                  <AoH3GlyphSvg
                    name={m.glyph}
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isActive ? 'text-[#f3ead7]' : m.tone
                    }`}
                  />
                }
              />
            </button>
          );
        })}

        <button
          type="button"
          data-testid="minimap-more-modes-btn"
          aria-expanded={moreOpen}
          aria-haspopup="menu"
          title={
            activeSecondary
              ? `Aktif katman: ${activeSecondary.label} (Diğer katmanları aç)`
              : 'Diğer harita katmanları'
          }
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => {
            sound.playClick();
            setMoreOpen((prev) => !prev);
          }}
          className={`h-[30px] sm:h-[32px] px-1.5 rounded flex items-center justify-center gap-0.5 border text-[9.5px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            activeSecondary || moreOpen
              ? 'bg-[#caa15a]/30 border-[#f3ead7] text-[#faf2e0]'
              : 'bg-[#1a140e]/90 border-[#caa15a]/30 text-[#d8cbb5] hover:border-[#caa15a]/70 hover:bg-[#251d14]'
          }`}
        >
          <span>{activeSecondary ? activeSecondary.shortLabel : 'Diğer'}</span>
          {moreOpen ? (
            <ChevronDown className="w-2.5 h-2.5 shrink-0" />
          ) : (
            <ChevronUp className="w-2.5 h-2.5 shrink-0" />
          )}
        </button>
      </div>
    </div>
  );
};
