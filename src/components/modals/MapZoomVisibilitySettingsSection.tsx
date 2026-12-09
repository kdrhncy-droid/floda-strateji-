import React from 'react';
import { Eye, RotateCcw } from 'lucide-react';
import { GameSettings, MapZoomThresholdsSetting } from '../../engine/gameSettings';
import { sound } from '../../utils/soundEngine';

interface MapZoomVisibilitySettingsSectionProps {
  settings: GameSettings;
  onUpdateSettings: (partial: Partial<GameSettings>) => void;
}

type ZoomLayerKey = keyof MapZoomThresholdsSetting;

interface ZoomLayerConfig {
  key: ZoomLayerKey;
  labelTr: string;
  labelEn: string;
  hintTr: string;
  hintEn: string;
  min: number;
  max: number;
  autoDefaultLabelTr: string;
  autoDefaultLabelEn: string;
}

const ZOOM_LAYERS: readonly ZoomLayerConfig[] = [
  {
    key: 'countryNamesMaxZoom',
    labelTr: 'Ülke İsimleri (Uzak Görünüm)',
    labelEn: 'Country Names (Overview)',
    hintTr: 'Ülke isimlerinin hangi yakınlaşmaya kadar ekranda kalacağını belirler.',
    hintEn: 'Maximum zoom level while country realm names remain visible.',
    min: 1.5,
    max: 9.0,
    autoDefaultLabelTr: 'Otomatik (~4.5x)',
    autoDefaultLabelEn: 'Auto (~4.5x)',
  },
  {
    key: 'provinceBordersMinZoom',
    labelTr: 'Şehir Sınır Çizgileri',
    labelEn: 'Province Border Lines',
    hintTr: 'İç şehir/eyalet sınır çizgilerinin belirmeye başladığı yakınlık.',
    hintEn: 'Minimum zoom level to show internal province borders.',
    min: 1.5,
    max: 10.0,
    autoDefaultLabelTr: 'Otomatik (~4.5x)',
    autoDefaultLabelEn: 'Auto (~4.5x)',
  },
  {
    key: 'cityNamesMinZoom',
    labelTr: 'Şehir İsimleri',
    labelEn: 'City Names',
    hintTr: 'Başkent ve şehir isimlerinin haritada görünmeye başladığı yakınlık.',
    hintEn: 'Minimum zoom level to display capital and city names.',
    min: 2.0,
    max: 10.0,
    autoDefaultLabelTr: 'Otomatik (~5.8x)',
    autoDefaultLabelEn: 'Auto (~5.8x)',
  },
  {
    key: 'armiesMinZoom',
    labelTr: 'Kara Askerleri & Birlikler',
    labelEn: 'Land Armies & Units',
    hintTr: 'Şehir garnizonları ve yürüyen orduların görünme eşiği.',
    hintEn: 'Minimum zoom level to display garrisons and marching armies.',
    min: 1.5,
    max: 10.0,
    autoDefaultLabelTr: 'Otomatik (~4.5x)',
    autoDefaultLabelEn: 'Auto (~4.5x)',
  },
  {
    key: 'navyMinZoom',
    labelTr: 'Donanma & Deniz Birlikleri',
    labelEn: 'Navy & Sea Forces',
    hintTr: 'Savaş filoları ve deniz sevkiyatlarının görünme eşiği.',
    hintEn: 'Minimum zoom level to display naval fleets and embarked armies.',
    min: 1.5,
    max: 10.0,
    autoDefaultLabelTr: 'Otomatik (~4.5x)',
    autoDefaultLabelEn: 'Auto (~4.5x)',
  },
];

export const MapZoomVisibilitySettingsSection: React.FC<
  MapZoomVisibilitySettingsSectionProps
> = ({ settings, onUpdateSettings }) => {
  const isEn = settings.language === 'en';
  const current = settings.mapZoomVisibility ?? {};
  const hasAnyCustom = ZOOM_LAYERS.some((l) => current[l.key] != null);

  const updateLayer = (key: ZoomLayerKey, value: number | null) => {
    onUpdateSettings({
      mapZoomVisibility: {
        ...current,
        [key]: value,
      },
    });
  };

  return (
    <section
      data-testid="map-zoom-visibility-settings"
      className="rounded-xl bg-[#13110e] border border-[#342d24] p-3.5 sm:p-4 space-y-3"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-xs sm:text-sm font-bold text-[#e0bc78] flex items-center gap-1.5">
            <Eye className="w-3.5 h-3.5 text-[#c89d54] shrink-0" />
            <span>
              {isEn
                ? 'Zoom Visibility Thresholds'
                : 'Yakınlaştırma Görünürlük Ayarları'}
            </span>
          </h3>
          <p className="text-[11px] text-[#b2a58f] mt-0.5">
            {isEn
              ? 'Choose how close or far borders, city names, country names, armies, and fleets appear.'
              : 'Şehir çizgileri, şehir/ülke isimleri, askerler ve donanmanın hangi yakınlaşmada görüneceğini seçin.'}
          </p>
        </div>
        {hasAnyCustom && (
          <button
            type="button"
            data-testid="reset-map-zoom-visibility-btn"
            onClick={() => {
              sound.playClick();
              onUpdateSettings({ mapZoomVisibility: {} });
            }}
            className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#231f1a] hover:bg-[#312920] border border-[#c89d54]/45 text-[11px] font-bold text-[#e0bc78] inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
            <span>{isEn ? 'Reset Auto' : 'Varsayılana Sıfırla'}</span>
          </button>
        )}
      </div>

      <div className="space-y-2.5">
        {ZOOM_LAYERS.map((layer) => {
          const val = current[layer.key];
          const isAuto = val == null;
          const numericVal = typeof val === 'number' ? val : 4.5;
          return (
            <div
              key={layer.key}
              className="rounded-xl bg-[#1a1612] border border-[#2f2820] p-2.5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#f0e6d2]">
                    {isEn ? layer.labelEn : layer.labelTr}
                  </div>
                  <div className="text-[10.5px] text-[#a79982]">
                    {isEn ? layer.hintEn : layer.hintTr}
                  </div>
                </div>
                <button
                  type="button"
                  data-testid={`zoom-vis-auto-${layer.key}`}
                  onClick={() => {
                    sound.playClick();
                    updateLayer(layer.key, isAuto ? 4.5 : null);
                  }}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-[11px] font-mono-num font-bold shrink-0 transition-colors cursor-pointer ${
                    isAuto
                      ? 'bg-[#2a231b] border-[#504231] text-[#cfc3ae]'
                      : 'bg-[#c89d54] border-[#e0bc78] text-[#110f0d]'
                  }`}
                >
                  {isAuto
                    ? isEn
                      ? layer.autoDefaultLabelEn
                      : layer.autoDefaultLabelTr
                    : `${numericVal.toFixed(2)}x`}
                </button>
              </div>

              <div className="flex items-center gap-2.5">
                <span className="text-[10px] font-mono-num text-[#9f8f75] w-8 shrink-0">
                  {layer.min.toFixed(1)}x
                </span>
                <input
                  type="range"
                  min={layer.min}
                  max={layer.max}
                  step={0.25}
                  data-testid={`zoom-vis-slider-${layer.key}`}
                  aria-label={isEn ? layer.labelEn : layer.labelTr}
                  value={numericVal}
                  onChange={(e) => updateLayer(layer.key, Number(e.target.value))}
                  className="flex-1 h-2.5 rounded-lg appearance-none bg-[#2b251e] accent-[#c89d54] cursor-pointer"
                />
                <span className="text-[10px] font-mono-num text-[#9f8f75] w-9 text-right shrink-0">
                  {layer.max.toFixed(1)}x
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
