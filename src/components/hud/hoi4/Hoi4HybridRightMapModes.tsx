import React from 'react';
import { MapMode } from '../../../types/game';
import { sound } from '../../../utils/soundEngine';
import { MapModeEmblem } from './Hoi4TacticalIcons';

export interface Hoi4HybridRightMapModesProps {
  mapMode: MapMode;
  onSetMapMode: (mode: MapMode) => void;
}

const RIGHT_PILLS: ReadonlyArray<{
  mode: 'POLITICAL' | 'TERRAIN' | 'ECONOMIC' | 'WEATHER' | 'MILITARY' | 'WARS';
  label: string;
}> = [
  { mode: 'POLITICAL', label: 'Siyasi' },
  { mode: 'TERRAIN', label: 'Arazi' },
  { mode: 'ECONOMIC', label: 'İkmal' },
  { mode: 'WEATHER', label: 'Hava' },
  { mode: 'MILITARY', label: 'Deniz' },
  { mode: 'WARS', label: 'Harekat' },
];

export const Hoi4HybridRightMapModes: React.FC<Hoi4HybridRightMapModesProps> = ({
  mapMode,
  onSetMapMode,
}) => {
  return (
    <div
      data-testid="hoi4-right-mapmode-pills"
      role="toolbar"
      aria-label="HOI4 Harita modları"
      className="mt-1.5 flex flex-col items-end gap-1 p-1 rounded-md bg-[#0b1017]/94 border border-slate-700/80 shadow-xl"
    >
      {RIGHT_PILLS.map(({ mode, label }) => {
        const active = mapMode === mode;
        return (
          <button
            key={mode}
            type="button"
            data-testid={`hoi4-mapmode-${mode}`}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => {
              sound.playClick();
              onSetMapMode(mode);
            }}
            aria-label={`${label} harita modu`}
            aria-pressed={active}
            className={`w-[104px] sm:w-[116px] px-2 py-1 [@media(max-height:540px)]:py-0.5 rounded flex items-center justify-between gap-1.5 border text-[10.5px] font-bold tracking-tight cursor-pointer transition-colors ${
              active
                ? 'bg-[#0e324d] border-sky-400 text-sky-100 shadow-[0_0_10px_rgba(56,189,248,0.28)]'
                : 'bg-[#161c26] border-slate-700/85 text-slate-300 hover:border-slate-500 hover:text-white'
            }`}
          >
            <span className="truncate">{label}</span>
            <MapModeEmblem mode={mode} className="w-4 h-4 shrink-0" />
          </button>
        );
      })}
    </div>
  );
};
