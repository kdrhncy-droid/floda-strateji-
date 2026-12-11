import React from 'react';
import { Columns2, Map, Maximize2 } from 'lucide-react';
import {
  GameSettings,
  InspectedNationLandscapeLayout,
  MAP_COLOR_THEME_OPTIONS,
  MapColorThemeOption,
} from '../../engine/gameSettings';
import {
  normalizeMapColorTheme,
  setActiveMapColorTheme,
} from '../../map/terrainCartographyRenderer';
import { sound } from '../../utils/soundEngine';

interface DisplayLayoutSettingsSectionProps {
  settings: GameSettings;
  onUpdateSettings: (partial: Partial<GameSettings>) => void;
}

const LAYOUT_OPTIONS: ReadonlyArray<{
  value: InspectedNationLandscapeLayout;
  titleTr: string;
  titleEn: string;
  descTr: string;
  descEn: string;
}> = [
  {
    value: 'HALF',
    titleTr: 'Yarım Ekran (Harita Açık)',
    titleEn: 'Half Screen (Map Visible)',
    descTr: 'Yatay ekranda ülke incelerken sağ tarafta dünya haritası ve sınırlar görünür kalır.',
    descEn: 'Keeps the live world map visible beside the nation panel in landscape.',
  },
  {
    value: 'FULL',
    titleTr: 'Tam Ekran (Geniş Panel)',
    titleEn: 'Full Screen (Wide Panel)',
    descTr: 'Ülke inceleme ve diplomasi penceresini yatay ekranda tam genişlikte açar.',
    descEn: 'Expands the nation diplomacy panel across the full landscape viewport.',
  },
];

export const DisplayLayoutSettingsSection: React.FC<
  DisplayLayoutSettingsSectionProps
> = ({ settings, onUpdateSettings }) => {
  const isEn = settings.language === 'en';
  const activeLayout: InspectedNationLandscapeLayout =
    settings.inspectedNationLandscapeLayout === 'FULL' ? 'FULL' : 'HALF';
  const activeMapTheme: MapColorThemeOption = normalizeMapColorTheme(
    settings.mapColorTheme
  );

  const handleSelectMapTheme = (nextTheme: MapColorThemeOption) => {
    sound.playClick();
    setActiveMapColorTheme(nextTheme);
    onUpdateSettings({ mapColorTheme: nextTheme });
  };

  return (
    <div className="space-y-4">
      <section
        data-testid="map-style-settings-section"
        className="rounded-xl bg-[#13110e] border border-[#342d24] p-3.5 sm:p-4 space-y-2.5"
      >
        <div>
          <h3 className="text-xs sm:text-sm font-bold text-[#e0bc78]">
            {isEn ? 'Map Color Theme' : 'Harita Renk Teması'}
          </h3>
          <p className="text-[11px] text-[#b2a58f] mt-0.5">
            {isEn
              ? 'Choose the political atlas color palette for borders and country fills.'
              : 'Ülke renkleri ve siyasi atlas görünümü için renk paletini seçin.'}
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {MAP_COLOR_THEME_OPTIONS.map((opt) => {
            const isActive = activeMapTheme === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={isActive}
                data-testid={`map-style-btn-${opt.value}`}
                onClick={() => handleSelectMapTheme(opt.value)}
                className={`min-h-[48px] p-2.5 rounded-xl border text-left transition-colors cursor-pointer flex items-start gap-2.5 ${
                  isActive
                    ? 'bg-[#c89d54]/20 border-[#c89d54] text-[#f0e6d2]'
                    : 'bg-[#1c1814] border-[#342d24] text-[#cfc3ae] hover:border-[#7a5e2f]'
                }`}
              >
                <Map className="w-4 h-4 text-[#e0bc78] shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#e0bc78]">
                      {opt.label}
                    </span>
                    <span className="flex items-center gap-0.5 shrink-0">
                      {opt.swatches.map((sw, idx) => (
                        <span
                          key={idx}
                          className="w-2.5 h-2.5 rounded-sm border border-black/40"
                          style={{ backgroundColor: sw }}
                        />
                      ))}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#b2a58f] mt-0.5 leading-snug">
                    {opt.desc}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section
        data-testid="inspected-nation-layout-settings"
        className="rounded-xl bg-[#13110e] border border-[#342d24] p-3.5 sm:p-4 space-y-2.5"
      >
        <div>
          <h3 className="text-xs sm:text-sm font-bold text-[#e0bc78]">
            {isEn
              ? 'Landscape Nation Inspection Mode'
              : 'Yatay Ekranda Ülke İnceleme Görünümü'}
          </h3>
          <p className="text-[11px] text-[#b2a58f] mt-0.5">
            {isEn
              ? 'Choose whether inspecting another nation fills the landscape screen or docks half-width beside the map.'
              : 'Yatay ekranda başka bir devleti veya konseyini incelerken yarım ekran ya da tam ekran açılışını seçin.'}
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {LAYOUT_OPTIONS.map((opt) => {
            const isActive = activeLayout === opt.value;
            const Icon = opt.value === 'HALF' ? Columns2 : Maximize2;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={isActive}
                data-testid={`nation-layout-btn-${opt.value}`}
                onClick={() => {
                  sound.playClick();
                  onUpdateSettings({ inspectedNationLandscapeLayout: opt.value });
                }}
                className={`min-h-[48px] p-2.5 rounded-xl border text-left transition-colors cursor-pointer flex items-start gap-2.5 ${
                  isActive
                    ? 'bg-[#c89d54]/20 border-[#c89d54] text-[#f0e6d2]'
                    : 'bg-[#1c1814] border-[#342d24] text-[#cfc3ae] hover:border-[#7a5e2f]'
                }`}
              >
                <Icon className="w-4 h-4 text-[#e0bc78] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#e0bc78]">
                    {isEn ? opt.titleEn : opt.titleTr}
                  </div>
                  <div className="text-[11px] text-[#b2a58f] mt-0.5 leading-snug">
                    {isEn ? opt.descEn : opt.descTr}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
