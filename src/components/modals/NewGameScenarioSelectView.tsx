import React, { useMemo, useState } from 'react';
import { ArrowLeft, Calendar, ChevronRight, Globe2, Pencil, Search, Swords, Trash2, Wrench, X } from 'lucide-react';
import { GAME_MODES } from '../../data/world2026Data';
import type { GameModeId } from '../../types/game';
import {
  filterScenarioModes,
  getScenarioPreviewMeta,
  SCENARIO_ERA_FILTERS,
  type ScenarioEraFilterId,
} from '../../engine/scenarioCatalogFilter';
import type { CommunityScenarioDefinition } from '../../engine/customScenarioEditorEngine';
import { sound } from '../../utils/soundEngine';
import scenario1440Art from '../../assets/images/floda_loading_siege_bastion_1795459892243.jpg';
import scenario1512Art from '../../assets/images/floda_loading_cavalry_charge_1795459893299.jpg';
import scenario1683Art from '../../assets/images/floda_main_menu_war_room_1795459892773.jpg';
import scenario1876Art from '../../assets/images/tech_steam_railway_1796498830103.jpg';
import scenario1934Art from '../../assets/images/unit_era3_mechanized_tank_1795830742883.jpg';
import scenario2026Art from '../../assets/images/unit_era4_modern_mbt_1795830746627.jpg';
import { ScenarioMapPreviewCanvas } from './ScenarioMapPreviewCanvas';

export interface NewGameScenarioSelectViewProps {
  selectedMode: GameModeId;
  warRoomArt: string;
  backdropBroken: boolean;
  onBackdropError: () => void;
  onBackToHome: () => void;
  onPickScenario: (mode: GameModeId) => void;
  communityScenarios?: CommunityScenarioDefinition[];
  onOpenCommunityEditor?: (existing?: CommunityScenarioDefinition | null) => void;
  onPlayCommunityScenario?: (scenario: CommunityScenarioDefinition) => void;
  onDeleteCommunityScenario?: (scenarioId: string) => void;
}

const SCENARIO_CARD_ARTWORK: Record<GameModeId, { src: string; objectPos: string }> = {
  EMPIRES_1440: { src: scenario1440Art, objectPos: 'center 38%' },
  EMPIRES_1512: { src: scenario1512Art, objectPos: 'center 35%' },
  EMPIRES_1683: { src: scenario1683Art, objectPos: 'center 42%' },
  VICTORIA_1836: { src: scenario1876Art, objectPos: 'center 45%' },
  SICK_MAN_1876: { src: scenario1876Art, objectPos: 'center 45%' },
  GREAT_WAR_1914: { src: scenario1876Art, objectPos: 'center 45%' },
  WW2_1934: { src: scenario1934Art, objectPos: 'center 45%' },
  WW2_1939: { src: scenario1934Art, objectPos: 'center 45%' },
  COLD_WAR_1950: { src: scenario1934Art, objectPos: 'center 45%' },
  POST_SOVIET_1991: { src: scenario2026Art, objectPos: 'center 45%' },
  STANDARD_2026: { src: scenario2026Art, objectPos: 'center 45%' },
};

export const NewGameScenarioSelectView: React.FC<NewGameScenarioSelectViewProps> = ({
  selectedMode,
  warRoomArt,
  backdropBroken,
  onBackdropError,
  onBackToHome,
  onPickScenario,
  communityScenarios = [],
  onOpenCommunityEditor,
  onPlayCommunityScenario,
  onDeleteCommunityScenario,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [eraFilter, setEraFilter] = useState<ScenarioEraFilterId>('ALL');

  const filteredModes = useMemo(
    () => filterScenarioModes(GAME_MODES, searchQuery, eraFilter),
    [searchQuery, eraFilter]
  );

  const hasActiveFilter = searchQuery.trim().length > 0 || eraFilter !== 'ALL';

  return (
    <div
      data-testid="new-game-scenario-select"
      className="relative flex-1 w-full h-full flex flex-col overflow-hidden bg-[#110f0d]"
    >
      {/* Subtle War Room Backdrop */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none overflow-hidden"
      >
        {!backdropBroken && (
          <img
            src={warRoomArt}
            alt=""
            referrerPolicy="no-referrer"
            onError={onBackdropError}
            className="w-full h-full object-cover opacity-35"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-[#110f0d]/92 via-[#15120f]/82 to-[#110f0d]/96" />
      </div>

      {/* Header Bar with Integrated Search & Era Filters */}
      <header className="relative z-10 flex flex-wrap items-center justify-between gap-2 sm:gap-3 px-3 sm:px-6 pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] py-2.5 pt-[max(0.5rem,env(safe-area-inset-top,0px))] [@media(max-height:540px)_and_(orientation:landscape)]:py-1.5 [@media(max-height:540px)_and_(orientation:landscape)]:pt-[max(0.35rem,env(safe-area-inset-top,0px))] border-b border-[#c89d54]/35 bg-[#14110e]/95 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            data-testid="back-to-home-btn"
            onClick={() => {
              sound.playClick();
              onBackToHome();
            }}
            className="min-h-[36px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[30px] px-2.5 py-1 rounded-lg bg-[#231d16] hover:bg-[#30271d] border border-[#c89d54]/35 text-xs font-semibold text-[#e6c580] flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Ana Menü</span>
          </button>
          <div className="min-w-0">
            <h1
              id="title-menu-heading"
              className="font-display text-sm sm:text-base font-bold tracking-wide text-[#f5ecd9] truncate"
            >
              Senaryo Seç
            </h1>
          </div>
        </div>

        {/* Era Filter Segmented Control + Search Input */}
        <div className="flex items-center gap-2 min-w-0 flex-1 sm:flex-initial justify-end">
          <div
            role="group"
            aria-label="Çağ filtresi"
            className="hidden md:flex [@media(max-height:540px)_and_(orientation:landscape)]:flex items-center gap-1 p-0.5 rounded-lg bg-[#0d0a08] border border-[#3a3024] shrink-0"
          >
            {SCENARIO_ERA_FILTERS.map((opt) => {
              const active = eraFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`scenario-era-filter-${opt.id.toLowerCase()}`}
                  aria-pressed={active}
                  onClick={() => {
                    sound.playClick();
                    setEraFilter(opt.id);
                  }}
                  className={`min-h-[28px] px-2 py-0.5 rounded-md text-[10.5px] font-bold whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#c89d54] text-[#14100c]'
                      : 'text-[#c9bba3] hover:text-[#f5ecd9]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="relative flex-1 sm:flex-initial sm:w-44 [@media(max-height:540px)_and_(orientation:landscape)]:w-36 min-w-[118px]">
            <Search
              aria-hidden="true"
              className="w-3.5 h-3.5 text-[#c89d54] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              type="text"
              data-testid="scenario-search-input"
              aria-label="Senaryo veya yıl ara"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Yıl, çağ..."
              className="w-full min-h-[34px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[30px] pl-8 pr-7 py-1 rounded-lg bg-[#0d0a08] border border-[#4a3c2c] focus:border-[#e0bc78] focus:outline-none text-xs text-[#f5ecd9] placeholder:text-[#8f826e]"
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                data-testid="scenario-search-clear-btn"
                aria-label="Aramayı temizle"
                onClick={() => setSearchQuery('')}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded text-[#bfb29b] hover:text-[#f5ecd9] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {onOpenCommunityEditor && (
            <button
              type="button"
              data-testid="open-community-scenario-editor-btn"
              onClick={() => {
                sound.playClick();
                onOpenCommunityEditor(null);
              }}
              className="min-h-[34px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[30px] px-2.5 py-1 rounded-lg bg-[#2c2215] hover:bg-[#3a2d1b] border border-[#c89d54]/60 text-[11px] font-bold text-[#f0cf88] flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer"
            >
              <Wrench className="w-3.5 h-3.5 text-[#e0bc78]" />
              <span>Senaryo Editörü</span>
            </button>
          )}
        </div>
      </header>

      {/* Scenario Cards Grid */}
      <main className="relative z-10 flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 sm:px-6 pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] py-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] [@media(max-height:540px)_and_(orientation:landscape)]:py-2 [@media(max-height:540px)_and_(orientation:landscape)]:pb-[max(0.5rem,env(safe-area-inset-bottom,0px))] flex flex-col">
        {filteredModes.length === 0 ? (
          <div
            data-testid="scenario-search-empty"
            className="max-w-md w-full mx-auto my-auto rounded-xl border border-[#3c3226] bg-[#17130f]/95 p-5 text-center space-y-2.5"
          >
            <Globe2 className="w-7 h-7 text-[#c89d54] mx-auto" />
            <div className="text-sm font-bold text-[#f5ecd9]">
              Eşleşen senaryo bulunamadı
            </div>
            <p className="text-xs text-[#b8a990]">
              &ldquo;{searchQuery}&rdquo; için kayıtlı bir çağ veya yıl yok. Farklı bir yıl (ör. 1440, 1876, 1934) deneyin.
            </p>
            {hasActiveFilter && (
              <button
                type="button"
                data-testid="scenario-reset-filters-btn"
                onClick={() => {
                  sound.playClick();
                  setSearchQuery('');
                  setEraFilter('ALL');
                }}
                className="min-h-[36px] px-4 py-1.5 rounded-lg bg-[#c89d54] text-[#14100c] text-xs font-extrabold cursor-pointer"
              >
                Filtreleri Temizle
              </button>
            )}
          </div>
        ) : (
          <div className="max-w-5xl w-full mx-auto space-y-3">
            {communityScenarios.length > 0 && !hasActiveFilter && (
              <section
                data-testid="community-scenarios-section"
                className="rounded-xl border border-[#c89d54]/40 bg-[#18130e]/95 p-2.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-xs font-bold text-[#f0cf88]">
                    Topluluk Senaryolarım ({communityScenarios.length})
                  </h2>
                  {onOpenCommunityEditor && (
                    <button
                      type="button"
                      onClick={() => {
                        sound.playClick();
                        onOpenCommunityEditor(null);
                      }}
                      className="text-[11px] font-bold text-[#e6c580] hover:underline cursor-pointer"
                    >
                      + Yeni Senaryo Oluştur
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {communityScenarios.map((cs) => (
                    <div
                      key={cs.id}
                      data-testid={`community-scenario-card-${cs.id}`}
                      className="rounded-lg border border-[#3e3326] bg-[#120e0a] p-2 flex items-center justify-between gap-2"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          sound.playClick();
                          onPlayCommunityScenario?.(cs);
                        }}
                        className="min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <div className="text-xs font-bold text-[#faf2e0] truncate">
                          {cs.startYear} · {cs.name}
                        </div>
                        <div className="text-[10px] text-[#b8a990] truncate">
                          {cs.author} · {cs.nationOverrides.length} ülke · {cs.diplomacyOverrides.length} pakt
                        </div>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          aria-label={`${cs.name} düzenle`}
                          onClick={() => onOpenCommunityEditor?.(cs)}
                          className="p-1.5 rounded bg-[#211b14] hover:bg-[#2d241a] text-[#e0bc78] cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`${cs.name} sil`}
                          onClick={() => onDeleteCommunityScenario?.(cs.id)}
                          className="p-1.5 rounded bg-[#211b14] hover:bg-red-950/70 text-red-300 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 [@media(max-height:540px)_and_(orientation:landscape)]:grid-cols-3 [@media(max-height:540px)_and_(orientation:landscape)]:gap-2">
            {filteredModes.map((mode) => {
              const isCurrent = selectedMode === mode.id;
              const meta = getScenarioPreviewMeta(mode.id);
              const art = SCENARIO_CARD_ARTWORK[mode.id] || SCENARIO_CARD_ARTWORK.STANDARD_2026;
              return (
                <button
                  key={mode.id}
                  type="button"
                  data-testid={`scenario-card-${mode.id.toLowerCase()}`}
                  onClick={() => {
                    sound.playClick();
                    onPickScenario(mode.id);
                  }}
                  className={`group text-left rounded-xl border overflow-hidden flex flex-col justify-between transition-all cursor-pointer ${
                    isCurrent
                      ? 'bg-gradient-to-b from-[#2b2115]/95 to-[#18130e]/95 border-[#facc15] ring-1 ring-[#facc15]/55 shadow-[0_8px_28px_rgba(250,204,21,0.22)]'
                      : 'bg-[#17130f]/92 border-[#3c3226] hover:border-[#e0bc78]/85 hover:bg-[#1f1913]/95'
                  }`}
                >
                  {/* Real Scenario Mini World Map Preview */}
                  <div className="relative w-full h-28 sm:h-32 [@media(max-height:540px)_and_(orientation:landscape)]:h-16 overflow-hidden bg-[#0c1620] shrink-0">
                    <ScenarioMapPreviewCanvas
                      modeId={mode.id}
                      alt={`${mode.name} dünya haritası`}
                      fallbackSrc={art.src}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#17130f] via-transparent to-black/25 pointer-events-none" />
                    <div className="absolute top-1.5 left-2 right-2 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#120e0b]/88 border border-[#c89d54]/55 font-mono-num text-[11px] font-extrabold text-[#f0cf88]">
                        <Calendar className="w-3 h-3 text-[#c89d54]" />
                        <span>{meta.yearLabel}</span>
                      </span>
                      <span className="text-[10px] font-bold text-[#f5ecd9] drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] truncate">
                        {isCurrent ? 'Aktif · ' : ''}{meta.eraTag}
                      </span>
                    </div>
                  </div>

                  {/* Card Copy */}
                  <div className="p-3 sm:p-3.5 [@media(max-height:540px)_and_(orientation:landscape)]:p-2 flex-1 flex flex-col justify-between gap-1.5">
                    <div className="space-y-0.5">
                      <h2 className="font-display text-sm sm:text-base [@media(max-height:540px)_and_(orientation:landscape)]:text-xs font-bold text-[#faf2e0] group-hover:text-[#f0cf88] leading-snug truncate">
                        {mode.name}
                      </h2>
                      <div className="text-[10.5px] [@media(max-height:540px)_and_(orientation:landscape)]:text-[9.5px] font-semibold text-[#d4b06a] truncate">
                        {meta.featuredPowers.slice(0, 4).join(' · ')}
                      </div>
                      <p className="text-[11px] [@media(max-height:540px)_and_(orientation:landscape)]:text-[9.5px] text-[#bfb29b] leading-snug line-clamp-2">
                        {mode.description}
                      </p>
                    </div>

                    <div className="pt-1.5 [@media(max-height:540px)_and_(orientation:landscape)]:pt-1 border-t border-[#342a1f] flex items-center justify-between text-[11px] font-bold text-[#e6c580]">
                      <span className="inline-flex items-center gap-1.5">
                        <Swords className="w-3.5 h-3.5" />
                        <span>Haritayı Aç</span>
                      </span>
                      <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
          </div>
        )}
      </main>
    </div>
  );
};
