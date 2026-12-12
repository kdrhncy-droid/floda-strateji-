import React from 'react';
import { Check, Layers, Palette, ShieldOff, Sparkles, Target } from 'lucide-react';
import {
  MODERN_ACCENT_PRESETS,
  type ModernAccentId,
  type ModernHudSurfaceMode,
} from '../../data/modernModFeatures';
import { useModernModPrefs } from '../../hooks/useModernModPrefs';
import { useModProfiles } from '../../hooks/useModProfiles';
import { MODERN_UI_PROFILE_ID } from '../../data/modProfiles';
import { sound } from '../../utils/soundEngine';

/**
 * Modern Mod Customization Studio — rendered inside Settings ONLY when the
 * built-in Modern Overhaul Mod is active. Allows live accent color switching,
 * matte vs. tactical HUD surface styling, Outliner visibility, and toggling the
 * equipment-free streamlined military system.
 */
export const ModernSettingsStudioCard: React.FC = () => {
  const { activeProfile } = useModProfiles();
  const { prefs, updatePrefs } = useModernModPrefs();

  if (activeProfile.id !== MODERN_UI_PROFILE_ID) {
    return null;
  }

  const surfaceOptions: ReadonlyArray<{
    id: ModernHudSurfaceMode;
    label: string;
    desc: string;
  }> = [
    { id: 'matte', label: 'Mat Karbon', desc: 'Yüksek kontrastlı opak paneller' },
    { id: 'tactical', label: 'Taktik Şeffaf', desc: 'Haritayı hissettiren ince katman' },
  ];

  const handleAccent = (accentId: ModernAccentId) => {
    sound.playClick();
    updatePrefs({ accentId });
  };

  return (
    <section
      data-testid="modern-settings-studio"
      className="rounded-2xl border border-[var(--floda-mod-border-gold,rgba(216,185,122,0.44))] bg-[#131519] overflow-hidden shadow-lg"
    >
      {/* Header */}
      <div className="px-3.5 py-2.5 border-b border-white/10 bg-[#181b21] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[var(--floda-mod-accent,#d8b97a)]/18 border border-[var(--floda-mod-accent,#d8b97a)]/45 flex items-center justify-center shrink-0">
            <Sparkles className="w-3.5 h-3.5 text-[var(--floda-mod-accent,#d8b97a)]" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs font-extrabold text-[#f5f6f8] tracking-tight truncate">
              Modern Mod Stüdyosu
            </h3>
            <p className="text-[10px] text-[#989da8] truncate">
              Canlı tema rengi, HUD katmanı ve mod-özel oynanış ayarları
            </p>
          </div>
        </div>
        <span className="shrink-0 px-2 py-0.5 rounded-md bg-white/8 border border-white/10 text-[9.5px] font-bold text-[var(--floda-mod-accent,#d8b97a)]">
          MOD AKTİF
        </span>
      </div>

      <div className="p-3.5 space-y-3.5">
        {/* 1. Live Accent Color Picker */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#e2e5ec]">
            <Palette className="w-3.5 h-3.5 text-[var(--floda-mod-accent,#d8b97a)]" />
            <span>Vurgu Rengi (Canlı Uygulanır)</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {MODERN_ACCENT_PRESETS.map((preset) => {
              const active = prefs.accentId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`modern-accent-btn-${preset.id}`}
                  aria-pressed={active}
                  onClick={() => handleAccent(preset.id)}
                  className={`flex items-center gap-2 px-2.5 py-2 rounded-xl border text-left transition-all cursor-pointer ${
                    active
                      ? 'bg-white/10 border-white/40 text-white shadow-sm'
                      : 'bg-[#191b20] border-white/10 text-[#b4b9c4] hover:border-white/25 hover:text-white'
                  }`}
                >
                  <span
                    className="w-4 h-4 rounded-full shrink-0 flex items-center justify-center border border-black/35 shadow-inner"
                    style={{ backgroundColor: preset.swatch }}
                  >
                    {active && <Check className="w-2.5 h-2.5 text-[#0b0c0e] stroke-[3]" />}
                  </span>
                  <span className="text-[10.5px] font-bold truncate">{preset.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. HUD Surface Mode */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#e2e5ec]">
            <Layers className="w-3.5 h-3.5 text-[var(--floda-mod-accent,#d8b97a)]" />
            <span>HUD Yüzey Stili</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {surfaceOptions.map((opt) => {
              const active = prefs.surfaceMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`modern-surface-btn-${opt.id}`}
                  aria-pressed={active}
                  onClick={() => {
                    sound.playClick();
                    updatePrefs({ surfaceMode: opt.id });
                  }}
                  className={`px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#f0eadc] border-[#faf5e8] text-[#0c0d0f]'
                      : 'bg-[#191b20] border-white/10 text-[#c9cdd6] hover:border-white/25'
                  }`}
                >
                  <div className="text-[11px] font-extrabold leading-tight">{opt.label}</div>
                  <div
                    className={`text-[9.5px] mt-0.5 leading-snug ${
                      active ? 'text-[#2a2d35]' : 'text-[#8e939e]'
                    }`}
                  >
                    {opt.desc}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Mod-Exclusive Gameplay & HUD Switches */}
        <div className="divide-y divide-white/8 rounded-xl border border-white/10 bg-[#16181d] overflow-hidden">
          {/* Toggle: Right Tactical Outliner */}
          <div className="flex items-center justify-between gap-3 px-3 py-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              <Target className="w-4 h-4 text-[var(--floda-mod-accent,#d8b97a)] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-[11.5px] font-bold text-[#f3f4f6]">
                  Sağ İmparatorluk Takip Paneli
                </div>
                <div className="text-[10px] text-[#989da8] leading-snug">
                  Altın Çağ hedefleri, canlı cephe odası ve hareket hâlindeki orduları tek panelde gösterir.
                </div>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={prefs.showOutliner}
              data-testid="modern-toggle-outliner"
              onClick={() => {
                sound.playClick();
                updatePrefs({ showOutliner: !prefs.showOutliner });
              }}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                prefs.showOutliner ? 'bg-emerald-500' : 'bg-[#2c303a]'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                  prefs.showOutliner ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Toggle: Streamlined Equipment-Free Military */}
          <div className="flex items-center justify-between gap-3 px-3 py-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              <ShieldOff className="w-4 h-4 text-[var(--floda-mod-accent,#d8b97a)] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-[11.5px] font-bold text-[#f3f4f6]">
                  Teçhizatsız Hızlı Ordu Sistemi
                </div>
                <div className="text-[10px] text-[#989da8] leading-snug">
                  Teçhizat sekmesini ve stok kısıtlamalarını gizler; saf Altın ve İnsan Gücü ile hızlı seferberlik sağlar.
                </div>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={prefs.streamlinedMilitary}
              data-testid="modern-toggle-streamlined-military"
              onClick={() => {
                sound.playClick();
                updatePrefs({ streamlinedMilitary: !prefs.streamlinedMilitary });
              }}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                prefs.streamlinedMilitary ? 'bg-emerald-500' : 'bg-[#2c303a]'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                  prefs.streamlinedMilitary ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
