import React from 'react';
import { RotateCcw } from 'lucide-react';
import { GameSettings, MapZoomThresholdsSetting } from '../../engine/gameSettings';
import { sound } from '../../utils/soundEngine';
import { SettingsSection } from './SettingsRowPrimitives';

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
    autoDefaultLabelTr: 'Oto (~4.5x)',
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
    autoDefaultLabelTr: 'Oto (~4.5x)',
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
    autoDefaultLabelTr: 'Oto (~5.8x)',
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
    autoDefaultLabelTr: 'Oto (~4.5x)',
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
    autoDefaultLabelTr: 'Oto (~4.5x)',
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
    <SettingsSection
      testId="map-zoom-visibility-settings"
      title={isEn ? 'Zoom Visibility Thresholds' : 'Yakınlaştırma Görünürlük Ayarları'}
      description={
        isEn
          ? 'Choose how close or far borders, city names, country names, armies, and fleets appear.'
          : 'Şehir çizgileri, isimler, askerler ve donanmanın hangi yakınlaşmada görüneceğini seçin.'
      }
      rightSlot={
        hasAnyCustom ? (
          <button
            type="button"
            data-testid="reset-map-zoom-visibility-btn"
            onClick={() => {
              sound.playClick();
              onUpdateSettings({ mapZoomVisibility: {} });
            }}
            className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[#231f1a] hover:bg-[#312920] border border-[#c89d54]/45 text-[10.5px] font-bold text-[#e0bc78] inline-flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>{isEn ? 'Reset' : 'Sıfırla'}</span>
          </button>
        ) : undefined
      }
    >
      {ZOOM_LAYERS.map((layer) => {
        const val = current[layer.key];
        const isAuto = val == null;
        const numericVal = typeof val === 'number' ? val : 4.5;
        return (
          <div key={layer.key} className="px-3.5 py-2.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#f3ead7]">
                  {isEn ? layer.labelEn : layer.labelTr}
                </div>
                <div className="text-[10.5px] text-[#a79a84] leading-snug">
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
                className={`min-h-[28px] px-2 py-0.5 rounded-lg border text-[10.5px] font-mono-num font-bold shrink-0 transition-colors cursor-pointer ${
                  isAuto
                    ? 'bg-[#211c16] border-[#42382c] text-[#cfc3ae]'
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

            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono-num text-[#9f8f75] w-7 shrink-0">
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
                className="flex-1 h-1.5 rounded-lg appearance-none bg-[#2b251e] accent-[#c89d54] cursor-pointer"
              />
              <span className="text-[10px] font-mono-num text-[#9f8f75] w-8 text-right shrink-0">
                {layer.max.toFixed(1)}x
              </span>
            </div>
          </div>
        );
      })}
    </SettingsSection>
  );
};
