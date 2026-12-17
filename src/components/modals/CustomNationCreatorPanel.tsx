import React, { useMemo, useState } from 'react';
import {
  Check,
  Crown,
  Flag,
  Landmark,
  MapPin,
  Palette,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { IDEOLOGIES } from '../../data/world2026Data';
import { CULTURES, RELIGIONS } from '../../data/religionAndCultureData';
import type {
  CultureId,
  GameModeId,
  IdeologyId,
  ReligionId,
  Territory,
} from '../../types/game';
import {
  CUSTOM_NATION_CLASSES,
  CustomNationClassId,
  CustomNationDraft,
  computeCustomNationDraftPreview,
} from '../../engine/world/customNationBuilder';
import {
  CUSTOM_FLAG_EMBLEM_OPTIONS,
  CUSTOM_FLAG_PATTERN_OPTIONS,
  CUSTOM_NATION_COLOR_PALETTE,
} from '../../map/customFlagRenderer';
import { NationFlagCanvasBadge } from '../../map/nationFlagRenderer';
import { cleanProvinceName, formatNumber, formatTroops } from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';

interface CustomNationCreatorPanelProps {
  draft: CustomNationDraft;
  territories: Record<string, Territory>;
  gameMode: GameModeId;
  onUpdateDraft: (partial: Partial<CustomNationDraft>) => void;
  onToggleProvince: (territoryId: string) => void;
  onSetCapital: (territoryId: string) => void;
  onClearProvinces: () => void;
  onClose: () => void;
  onLaunchCustomNation: () => void;
}

type CreatorTab = 'IDENTITY' | 'GOVERNANCE' | 'TERRITORY';

export const CustomNationCreatorPanel: React.FC<CustomNationCreatorPanelProps> = ({
  draft,
  territories,
  gameMode,
  onUpdateDraft,
  onToggleProvince,
  onSetCapital,
  onClearProvinces,
  onClose,
  onLaunchCustomNation,
}) => {
  const [activeTab, setActiveTab] = useState<CreatorTab>('IDENTITY');

  const preview = useMemo(
    () => computeCustomNationDraftPreview(draft, territories, gameMode),
    [draft, territories, gameMode]
  );

  const selectedProvinces = useMemo(
    () =>
      draft.provinceIds
        .map((id) => territories[id])
        .filter((t): t is Territory => Boolean(t)),
    [draft.provinceIds, territories]
  );

  const canLaunch = draft.provinceIds.length > 0 && draft.countryName.trim().length > 0;

  return (
    <aside
      data-testid="custom-nation-creator-panel"
      className="pointer-events-auto flex flex-col w-full sm:w-[348px] md:w-[382px] max-h-full rounded-xl bg-[#15110d]/96 border border-[#c89d54]/65 shadow-2xl backdrop-blur-md overflow-hidden z-30 ml-auto"
    >
      {/* Header */}
      <div className="px-3 py-2 bg-gradient-to-r from-[#4b1a1d] via-[#341517] to-[#231412] border-b border-[#c89d54]/50 flex items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <NationFlagCanvasBadge
            nationId="CUSTOM_PLAYER"
            flagCode={preview.flagCode}
            color={draft.mapColor}
            width={44}
            height={29}
          />
          <div className="min-w-0">
            <h2 className="font-display text-xs sm:text-sm font-bold text-[#faf2e0] truncate">
              {draft.countryName.trim() || 'Yeni İmparatorluk'}
            </h2>
            <p className="text-[10px] text-[#e6c580] truncate">
              Kendi Ülkeni Kur · {preview.className}
            </p>
          </div>
        </div>
        <button
          type="button"
          data-testid="close-custom-nation-creator-btn"
          aria-label="Özel ülke kurucuyu kapat"
          onClick={() => {
            sound.playClick();
            onClose();
          }}
          className="w-7 h-7 rounded-lg bg-[#1d1712]/80 border border-[#c89d54]/40 text-[#d8c7a8] hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-3 border-b border-[#342a1f] bg-[#1b1510] shrink-0">
        <button
          type="button"
          data-testid="custom-nation-tab-identity"
          onClick={() => {
            sound.playClick();
            setActiveTab('IDENTITY');
          }}
          className={`py-1.5 px-1.5 text-[10.5px] font-bold flex items-center justify-center gap-1 border-b-2 cursor-pointer transition-colors ${
            activeTab === 'IDENTITY'
              ? 'border-[#e6c580] text-[#faf2e0] bg-[#c89d54]/14'
              : 'border-transparent text-[#b8aa92] hover:text-[#f0e4cd]'
          }`}
        >
          <Flag className="w-3 h-3 shrink-0" />
          <span className="truncate">Kimlik & Bayrak</span>
        </button>
        <button
          type="button"
          data-testid="custom-nation-tab-governance"
          onClick={() => {
            sound.playClick();
            setActiveTab('GOVERNANCE');
          }}
          className={`py-1.5 px-1.5 text-[10.5px] font-bold flex items-center justify-center gap-1 border-b-2 cursor-pointer transition-colors ${
            activeTab === 'GOVERNANCE'
              ? 'border-[#e6c580] text-[#faf2e0] bg-[#c89d54]/14'
              : 'border-transparent text-[#b8aa92] hover:text-[#f0e4cd]'
          }`}
        >
          <Shield className="w-3 h-3 shrink-0" />
          <span className="truncate">Yönetim & Sınıf</span>
        </button>
        <button
          type="button"
          data-testid="custom-nation-tab-territory"
          onClick={() => {
            sound.playClick();
            setActiveTab('TERRITORY');
          }}
          className={`py-1.5 px-1.5 text-[10.5px] font-bold flex items-center justify-center gap-1 border-b-2 cursor-pointer transition-colors ${
            activeTab === 'TERRITORY'
              ? 'border-[#e6c580] text-[#faf2e0] bg-[#c89d54]/14'
              : 'border-transparent text-[#b8aa92] hover:text-[#f0e4cd]'
          }`}
        >
          <MapPin className="w-3 h-3 shrink-0" />
          <span className="truncate">Toprak ({draft.provinceIds.length})</span>
        </button>
      </div>

      {/* Body */}
      <div className="p-2.5 space-y-2.5 overflow-y-auto overscroll-contain flex-1 min-h-0">
        {activeTab === 'IDENTITY' && (
          <>
            <div className="space-y-1.5">
              <label className="block">
                <span className="text-[10px] uppercase tracking-wider font-bold text-[#c89d54]">
                  Ülke Adı
                </span>
                <input
                  type="text"
                  data-testid="custom-nation-name-input"
                  value={draft.countryName}
                  maxLength={32}
                  onChange={(e) => onUpdateDraft({ countryName: e.target.value })}
                  placeholder="Ülke adı girin..."
                  className="mt-0.5 w-full px-2.5 py-1.5 rounded-lg bg-[#1e1812] border border-[#453728] focus:border-[#e6c580] text-xs font-bold text-[#faf2e0] focus:outline-none"
                />
              </label>

              <div className="grid grid-cols-2 gap-1.5">
                <label className="block">
                  <span className="text-[10px] uppercase tracking-wider font-bold text-[#c89d54]">
                    Hükümdar / Lider
                  </span>
                  <input
                    type="text"
                    value={draft.rulerName}
                    maxLength={28}
                    onChange={(e) => onUpdateDraft({ rulerName: e.target.value })}
                    className="mt-0.5 w-full px-2 py-1 rounded-lg bg-[#1e1812] border border-[#453728] focus:border-[#e6c580] text-[11px] font-semibold text-[#f3ead7] focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] uppercase tracking-wider font-bold text-[#c89d54]">
                    Hanedan / Soy
                  </span>
                  <input
                    type="text"
                    value={draft.dynastyName}
                    maxLength={28}
                    onChange={(e) => onUpdateDraft({ dynastyName: e.target.value })}
                    className="mt-0.5 w-full px-2 py-1 rounded-lg bg-[#1e1812] border border-[#453728] focus:border-[#e6c580] text-[11px] font-semibold text-[#f3ead7] focus:outline-none"
                  />
                </label>
              </div>
            </div>

            <div>
              <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider font-bold text-[#c89d54] mb-1">
                <Palette className="w-3 h-3" />
                <span>Harita Sınır Rengi</span>
              </div>
              <div className="grid grid-cols-6 gap-1.5">
                {CUSTOM_NATION_COLOR_PALETTE.map((hex) => {
                  const selected = draft.mapColor.toLowerCase() === hex.toLowerCase();
                  return (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Renk ${hex}`}
                      onClick={() => {
                        sound.playClick();
                        onUpdateDraft({ mapColor: hex });
                      }}
                      style={{ backgroundColor: hex }}
                      className={`h-6 rounded-md border flex items-center justify-center cursor-pointer transition-transform ${
                        selected
                          ? 'border-white ring-2 ring-[#e6c580] scale-105'
                          : 'border-white/25 opacity-85 hover:opacity-100'
                      }`}
                    >
                      {selected && <Check className="w-3 h-3 text-white drop-shadow" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-2 rounded-lg bg-[#1b1611] border border-[#342a1f] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] uppercase tracking-wider font-bold text-[#c89d54]">
                  Bayrak Tasarımı
                </span>
                <NationFlagCanvasBadge
                  nationId="CUSTOM_PLAYER"
                  flagCode={preview.flagCode}
                  color={draft.mapColor}
                  width={54}
                  height={34}
                />
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <label className="block">
                  <span className="text-[9.5px] font-bold text-[#b8aa92]">Desen</span>
                  <select
                    value={draft.flagPattern}
                    onChange={(e) =>
                      onUpdateDraft({
                        flagPattern: e.target.value as CustomNationDraft['flagPattern'],
                      })
                    }
                    className="mt-0.5 w-full px-2 py-1 rounded bg-[#14100c] border border-[#453728] text-[11px] font-semibold text-[#f3ead7]"
                  >
                    {CUSTOM_FLAG_PATTERN_OPTIONS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-[9.5px] font-bold text-[#b8aa92]">Arma / Sembol</span>
                  <select
                    value={draft.flagEmblem}
                    onChange={(e) =>
                      onUpdateDraft({
                        flagEmblem: e.target.value as CustomNationDraft['flagEmblem'],
                      })
                    }
                    className="mt-0.5 w-full px-2 py-1 rounded bg-[#14100c] border border-[#453728] text-[11px] font-semibold text-[#f3ead7]"
                  >
                    {CUSTOM_FLAG_EMBLEM_OPTIONS.map((em) => (
                      <option key={em.id} value={em.id}>
                        {em.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                <label className="flex items-center justify-between gap-1 px-2 py-1 rounded bg-[#14100c] border border-[#3a2f22]">
                  <span className="text-[9.5px] font-bold text-[#cfc3ae]">Renk 1</span>
                  <input
                    type="color"
                    value={draft.flagColor1}
                    onChange={(e) => onUpdateDraft({ flagColor1: e.target.value })}
                    className="w-6 h-5 bg-transparent border-0 cursor-pointer"
                  />
                </label>
                <label className="flex items-center justify-between gap-1 px-2 py-1 rounded bg-[#14100c] border border-[#3a2f22]">
                  <span className="text-[9.5px] font-bold text-[#cfc3ae]">Renk 2</span>
                  <input
                    type="color"
                    value={draft.flagColor2}
                    onChange={(e) => onUpdateDraft({ flagColor2: e.target.value })}
                    className="w-6 h-5 bg-transparent border-0 cursor-pointer"
                  />
                </label>
                <label className="flex items-center justify-between gap-1 px-2 py-1 rounded bg-[#14100c] border border-[#3a2f22]">
                  <span className="text-[9.5px] font-bold text-[#cfc3ae]">Renk 3</span>
                  <input
                    type="color"
                    value={draft.flagColor3}
                    onChange={(e) => onUpdateDraft({ flagColor3: e.target.value })}
                    className="w-6 h-5 bg-transparent border-0 cursor-pointer"
                  />
                </label>
              </div>
            </div>
          </>
        )}

        {activeTab === 'GOVERNANCE' && (
          <>
            <div>
              <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider font-bold text-[#c89d54] mb-1">
                <Sparkles className="w-3 h-3" />
                <span>Başlangıç Sınıfı</span>
              </div>
              <div className="space-y-1.5">
                {Object.values(CUSTOM_NATION_CLASSES).map((cls) => {
                  const isSel = draft.classId === cls.id;
                  return (
                    <button
                      key={cls.id}
                      type="button"
                      data-testid={`custom-class-${cls.id}`}
                      onClick={() => {
                        sound.playClick();
                        onUpdateDraft({ classId: cls.id as CustomNationClassId });
                      }}
                      className={`w-full text-left p-2 rounded-lg border transition-colors cursor-pointer ${
                        isSel
                          ? 'bg-[#c89d54]/20 border-[#e6c580] text-[#faf2e0]'
                          : 'bg-[#1c1611] border-[#342a1f] text-[#d6cbb6] hover:border-[#7a5e2f]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold">{cls.name}</span>
                        {isSel && (
                          <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-[#e6c580] text-[#15110d]">
                            Seçili
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-[#b8aa92] mt-0.5 leading-snug">
                        {cls.tagline}
                      </p>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {cls.bonusHighlights.map((h) => (
                          <span
                            key={h}
                            className="text-[9.5px] font-semibold px-1.5 py-0.5 rounded bg-[#14100c]/85 border border-[#3a2f22] text-[#e6c580]"
                          >
                            {h}
                          </span>
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider font-bold text-[#c89d54] mb-1">
                <Landmark className="w-3 h-3" />
                <span>Rejim / İdeoloji</span>
              </div>
              <div className="grid grid-cols-2 gap-1">
                {Object.values(IDEOLOGIES).map((ideo) => {
                  const isSel = draft.ideology === ideo.id;
                  return (
                    <button
                      key={ideo.id}
                      type="button"
                      onClick={() => {
                        sound.playClick();
                        onUpdateDraft({ ideology: ideo.id as IdeologyId });
                      }}
                      className={`px-2 py-1 rounded-md border text-[10px] font-bold text-left truncate cursor-pointer ${
                        isSel
                          ? 'bg-[#c89d54]/22 border-[#e6c580] text-[#faf2e0]'
                          : 'bg-[#1b1611] border-[#342a1f] text-[#cfc3ae] hover:border-[#7a5e2f]'
                      }`}
                    >
                      {ideo.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <label className="block">
                <span className="text-[10px] uppercase tracking-wider font-bold text-[#c89d54]">
                  Devlet Dini
                </span>
                <select
                  value={draft.stateReligion}
                  onChange={(e) =>
                    onUpdateDraft({ stateReligion: e.target.value as ReligionId })
                  }
                  className="mt-0.5 w-full px-2 py-1.5 rounded-lg bg-[#1e1812] border border-[#453728] text-[11px] font-semibold text-[#f3ead7]"
                >
                  {Object.values(RELIGIONS).map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.symbol} {r.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-[10px] uppercase tracking-wider font-bold text-[#c89d54]">
                  Ana Kültür
                </span>
                <select
                  value={draft.primaryCulture}
                  onChange={(e) =>
                    onUpdateDraft({ primaryCulture: e.target.value as CultureId })
                  }
                  className="mt-0.5 w-full px-2 py-1.5 rounded-lg bg-[#1e1812] border border-[#453728] text-[11px] font-semibold text-[#f3ead7]"
                >
                  {Object.values(CULTURES).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </>
        )}

        {activeTab === 'TERRITORY' && (
          <>
            <div className="p-2 rounded-lg bg-[#241b12] border border-[#c89d54]/45 text-[11px] text-[#f3e4c3] leading-snug">
              Harita üzerinde eyaletlere tıklayarak ülke sınırlarını çiz. İlk seçtiğin veya taç simgesine bastığın eyalet başkent olur.
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-bold text-[#e6c580]">
                Seçilen Topraklar ({selectedProvinces.length})
              </span>
              {selectedProvinces.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    onClearProvinces();
                  }}
                  className="px-2 py-1 rounded bg-[#2a1918] hover:bg-[#3c211f] border border-rose-500/40 text-[10px] font-bold text-rose-200 flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Temizle</span>
                </button>
              )}
            </div>

            {selectedProvinces.length === 0 ? (
              <div className="py-5 px-3 rounded-lg bg-[#1b1611] border border-dashed border-[#4a3c2c] text-center text-xs text-[#a89b86]">
                Henüz eyalet seçilmedi. Sol taraftaki haritadan dilediğin topraklara tıkla.
              </div>
            ) : (
              <div className="space-y-1">
                {selectedProvinces.map((terr) => {
                  const isCap = draft.capitalTerritoryId === terr.id;
                  return (
                    <div
                      key={terr.id}
                      className={`px-2 py-1.5 rounded-lg border flex items-center justify-between gap-2 ${
                        isCap
                          ? 'bg-[#c89d54]/18 border-[#e6c580]'
                          : 'bg-[#1c1611] border-[#342a1f]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#faf2e0] truncate flex items-center gap-1">
                          {isCap && <Crown className="w-3 h-3 text-[#f3d182] shrink-0" />}
                          <span>{cleanProvinceName(terr.name)}</span>
                        </div>
                        <div className="text-[10px] text-[#a89b86] font-mono-num">
                          GSYH {formatNumber(terr.baseGdp)} · Nüfus {formatNumber(terr.population)}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            sound.playClick();
                            onSetCapital(terr.id);
                          }}
                          title="Başkent Yap"
                          className={`px-1.5 py-1 rounded text-[10px] font-bold border cursor-pointer ${
                            isCap
                              ? 'bg-[#e6c580] text-[#15110d] border-[#f6e0a8]'
                              : 'bg-[#14100c] text-[#d6b36c] border-[#453728] hover:border-[#e6c580]'
                          }`}
                        >
                          {isCap ? 'Başkent' : 'Başkent Yap'}
                        </button>
                        <button
                          type="button"
                          aria-label={`${cleanProvinceName(terr.name)} çıkar`}
                          onClick={() => {
                            sound.playClick();
                            onToggleProvince(terr.id);
                          }}
                          className="w-6 h-6 rounded bg-[#2a1918] hover:bg-[#412220] border border-rose-500/35 text-rose-200 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      {/* Live Preview & Launch Footer */}
      <div className="p-2.5 border-t border-[#342a1f] bg-[#19140f] space-y-2 shrink-0">
        <div className="grid grid-cols-4 gap-1 text-center">
          <div className="p-1 rounded bg-[#14100c] border border-[#2f261c]">
            <div className="text-[9px] text-[#a89b86]">Hazine</div>
            <div className="text-[11px] font-extrabold text-[#f3d182] font-mono-num">
              {formatNumber(preview.startingTreasury)}
            </div>
          </div>
          <div className="p-1 rounded bg-[#14100c] border border-[#2f261c]">
            <div className="text-[9px] text-[#a89b86]">İnsan Gücü</div>
            <div className="text-[11px] font-extrabold text-emerald-300 font-mono-num">
              {formatTroops(preview.startingManpower)}
            </div>
          </div>
          <div className="p-1 rounded bg-[#14100c] border border-[#2f261c]">
            <div className="text-[9px] text-[#a89b86]">Ordu</div>
            <div className="text-[11px] font-extrabold text-sky-300 font-mono-num">
              {formatTroops(preview.startingArmy)}
            </div>
          </div>
          <div className="p-1 rounded bg-[#14100c] border border-[#2f261c]">
            <div className="text-[9px] text-[#a89b86]">GSYH</div>
            <div className="text-[11px] font-extrabold text-[#faf2e0] font-mono-num">
              {formatNumber(preview.totalGdp)}
            </div>
          </div>
        </div>

        <button
          type="button"
          data-testid="custom-nation-start-btn"
          disabled={!canLaunch}
          onClick={() => {
            sound.playClick();
            onLaunchCustomNation();
          }}
          className={`w-full min-h-[38px] px-4 py-2 rounded-lg font-display text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 shadow-lg transition-all ${
            canLaunch
              ? 'aoh3-menu-btn-primary cursor-pointer'
              : 'bg-[#2a2219] border border-[#453728] text-[#8f826d] cursor-not-allowed'
          }`}
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>
            {draft.provinceIds.length === 0
              ? 'Önce Haritadan Toprak Seç'
              : `Kur & Oyuna Başla (${draft.provinceIds.length} İl)`}
          </span>
        </button>
      </div>
    </aside>
  );
};
