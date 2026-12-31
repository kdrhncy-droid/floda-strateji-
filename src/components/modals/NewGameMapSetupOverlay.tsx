import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Dices, Flag, Play, Search, Sliders, X } from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';
import { CustomNationCreatorPanel } from './CustomNationCreatorPanel';
import {
  GAME_MODES,
  IDEOLOGIES,
  PRESET_COUNTRIES_2026,
  RESOURCE_INFO,
} from '../../data/world2026Data';
import { RELIGIONS } from '../../data/religionAndCultureData';
import type {
  CampaignDifficulty,
  GameModeId,
  Nation,
  Territory,
} from '../../types/game';
import { CAMPAIGN_DIFFICULTY_ORDER } from '../../engine/campaignDifficulty';
import {
  AI_AGGRESSIVENESS_OPTIONS,
  CRISIS_FREQUENCY_OPTIONS,
  type GameSettings,
  MAP_COLOR_THEME_OPTIONS,
} from '../../engine/gameSettings';
import { setActiveMapColorTheme } from '../../map/terrainCartographyRenderer';
import { NationFlagCanvasBadge } from '../../map/nationFlagRenderer';
import { ensureNationRulerState } from '../../engine/dynastyAndSuccessionEngine';
import { getRulerPortraitAsset } from '../common/rulerPortraitArtwork';
import { cleanNationName, cleanProvinceName } from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';
import {
  getScenarioShortName,
  NewGameSettingsRail,
} from './NewGameSettingsRail';
import {
  NewGameNationCardDesktop,
  NewGameNationCardPortrait,
} from './NewGameNationCard';

export interface NewGameMapSetupOverlayProps {
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  selectedMode: GameModeId;
  selectedNationId: string;
  campaignDifficulty: CampaignDifficulty;
  settings: GameSettings;
  nationStatsMap: Record<
    string,
    { provinces: number; totalGarrison: number; totalGdp: number }
  >;
  difficultyPreview: {
    treasury: number;
    manpower: number;
    techCount: number;
    worldRank: number;
  };
  onUpdateSettings: (partial: Partial<GameSettings>) => void;
  onSelectMode: (mode: GameModeId) => void;
  onSelectNation: (nationId: string) => void;
  onFocusCoords?: (coords: [number, number]) => void;
  onSelectDifficulty?: (difficulty: CampaignDifficulty) => void;
  onBackToScenarios: () => void;
  onStartNewGame: () => void;
}

export const NewGameMapSetupOverlay: React.FC<NewGameMapSetupOverlayProps> = ({
  nations,
  territories,
  selectedMode,
  selectedNationId,
  campaignDifficulty,
  settings,
  nationStatsMap,
  difficultyPreview,
  onUpdateSettings,
  onSelectMode,
  onSelectNation,
  onFocusCoords,
  onSelectDifficulty,
  onBackToScenarios,
  onStartNewGame,
}) => {
  const [mobileSettingsOpen, setMobileSettingsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [portraitBroken, setPortraitBroken] = useState(false);

  const isCustomNationPickerActive = useGameStore((s) => s.isCustomNationPickerActive);
  const customNationDraft = useGameStore((s) => s.customNationDraft);
  const openCustomNationCreator = useGameStore((s) => s.openCustomNationCreator);
  const closeCustomNationCreator = useGameStore((s) => s.closeCustomNationCreator);
  const updateCustomNationDraft = useGameStore((s) => s.updateCustomNationDraft);
  const toggleCustomNationProvince = useGameStore((s) => s.toggleCustomNationProvince);
  const setCustomNationCapital = useGameStore((s) => s.setCustomNationCapital);
  const clearCustomNationProvinces = useGameStore((s) => s.clearCustomNationProvinces);

  const activeNation = nations[selectedNationId];
  const activeCapId = activeNation?.capitalTerritoryId || selectedNationId;
  const activeTerritory =
    territories[activeCapId] ||
    Object.values(territories).find((t) => t.ownerId === selectedNationId) ||
    null;
  const activeStats = nationStatsMap[selectedNationId] || {
    provinces: 1,
    totalGarrison: activeTerritory?.garrison || 15000,
    totalGdp: activeTerritory?.baseGdp || 80,
  };
  const activeIdeology = activeNation
    ? IDEOLOGIES[activeNation.ideology] || IDEOLOGIES.MONARCHY
    : null;
  const activeReligion = activeNation?.stateReligion
    ? RELIGIONS[activeNation.stateReligion]
    : null;
  const activeResource = activeTerritory
    ? RESOURCE_INFO[activeTerritory.resource]
    : null;

  const hydratedRuler = useMemo(() => {
    if (!activeNation) return null;
    return ensureNationRulerState(activeNation, selectedMode, 0).ruler ?? null;
  }, [activeNation, selectedMode]);

  useEffect(() => {
    setPortraitBroken(false);
  }, [activeNation?.id, selectedMode]);

  // Center the live background map on the default/active nation's capital once when
  // entering New Game setup or switching scenarios (manual map clicks never trigger snap).
  const lastAutoFocusedModeRef = useRef<GameModeId | null>(null);
  useEffect(() => {
    if (!onFocusCoords || !activeTerritory?.centroid) return;
    if (lastAutoFocusedModeRef.current === selectedMode) return;
    lastAutoFocusedModeRef.current = selectedMode;
    onFocusCoords(activeTerritory.centroid);
  }, [selectedMode, activeTerritory, onFocusCoords]);

  const portraitAsset = useMemo(() => {
    if (!activeNation || !hydratedRuler) return null;
    return getRulerPortraitAsset({
      nationId: activeNation.id,
      dynastyName: hydratedRuler.dynastyName,
      rulerName: hydratedRuler.name,
      rulerTitle: hydratedRuler.title,
      isElected: hydratedRuler.isElected,
      primaryCulture: activeNation.primaryCulture,
      stateReligion: activeNation.stateReligion,
      ideology: activeNation.ideology,
      gameMode: selectedMode,
    });
  }, [activeNation, hydratedRuler, selectedMode]);

  const flagStripNations = useMemo(() => {
    const allPlayable = Object.values(nations).filter((n) => !n.isEliminated);
    const sorted = [...allPlayable].sort((a, b) => {
      const aPreset = selectedMode === 'STANDARD_2026' && PRESET_COUNTRIES_2026[a.id] ? 1 : 0;
      const bPreset = selectedMode === 'STANDARD_2026' && PRESET_COUNTRIES_2026[b.id] ? 1 : 0;
      if (aPreset !== bPreset) return bPreset - aPreset;
      return (nationStatsMap[b.id]?.totalGdp || 0) - (nationStatsMap[a.id]?.totalGdp || 0);
    });
    const topList = sorted.slice(0, 28);
    if (activeNation && !topList.some((n) => n.id === activeNation.id)) {
      topList.unshift(activeNation);
    }
    return topList;
  }, [nations, nationStatsMap, selectedMode, activeNation]);

  const filteredSearchNations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return Object.values(nations)
      .filter((n) => !n.isEliminated)
      .filter((n) => (!q ? true : cleanNationName(n.name).toLowerCase().includes(q)))
      .sort((a, b) => (nationStatsMap[b.id]?.totalGdp || 0) - (nationStatsMap[a.id]?.totalGdp || 0))
      .slice(0, 48);
  }, [nations, nationStatsMap, searchQuery]);

  const selectNationFromExplicitShortcut = (nationId: string) => {
    sound.playSelectTerritory();
    onSelectNation(nationId);
    // Harita tıklaması bu kısayol işleyicisini kullanmaz; yalnızca bayrak,
    // arama ve rastgele seçim gibi açık seçimlerde başkente uçulur.
    const nat = nations[nationId];
    const capTerr =
      (nat?.capitalTerritoryId ? territories[nat.capitalTerritoryId] : null) ||
      Object.values(territories).find((t) => t.ownerId === nationId);
    if (capTerr?.centroid && onFocusCoords) {
      onFocusCoords(capTerr.centroid);
    }
  };

  const handlePickRandomNation = () => {
    const playable = Object.values(nations).filter(
      (n) => !n.isEliminated && (nationStatsMap[n.id]?.provinces || 0) > 0
    );
    if (playable.length === 0) return;
    selectNationFromExplicitShortcut(playable[Math.floor(Math.random() * playable.length)].id);
  };

  const [displayPendingMode, setDisplayPendingMode] = useState<GameModeId | null>(null);
  const prevSelectedModeRef = useRef<GameModeId>(selectedMode);
  useEffect(() => {
    const modeChangedExternally = prevSelectedModeRef.current !== selectedMode;
    prevSelectedModeRef.current = selectedMode;
    if (displayPendingMode && (displayPendingMode === selectedMode || modeChangedExternally)) {
      setDisplayPendingMode(null);
    }
  }, [selectedMode, displayPendingMode]);
  useEffect(() => {
    if (!displayPendingMode) return;
    const timeoutId = window.setTimeout(() => {
      setDisplayPendingMode(null);
    }, 8000);
    return () => window.clearTimeout(timeoutId);
  }, [displayPendingMode]);
  const effectiveDisplayMode = displayPendingMode ?? selectedMode;
  const isScenarioLoading = Boolean(displayPendingMode && displayPendingMode !== selectedMode);

  const cycleScenario = (delta: number) => {
    const idx = Math.max(0, GAME_MODES.findIndex((m) => m.id === effectiveDisplayMode));
    sound.playClick();
    const nextId = GAME_MODES[(idx + delta + GAME_MODES.length) % GAME_MODES.length].id;
    setDisplayPendingMode(nextId);
    onSelectMode(nextId);
  };

  const cycleDifficulty = (delta: number) => {
    if (!onSelectDifficulty) return;
    const idx = CAMPAIGN_DIFFICULTY_ORDER.indexOf(campaignDifficulty);
    sound.playClick();
    onSelectDifficulty(
      CAMPAIGN_DIFFICULTY_ORDER[
        (idx + delta + CAMPAIGN_DIFFICULTY_ORDER.length) % CAMPAIGN_DIFFICULTY_ORDER.length
      ]
    );
  };

  const cycleAiAggressiveness = (delta: number) => {
    const idx = AI_AGGRESSIVENESS_OPTIONS.findIndex((o) => o.value === settings.aiAggressiveness);
    const cur = idx >= 0 ? idx : 1;
    sound.playClick();
    onUpdateSettings({
      aiAggressiveness:
        AI_AGGRESSIVENESS_OPTIONS[
          (cur + delta + AI_AGGRESSIVENESS_OPTIONS.length) % AI_AGGRESSIVENESS_OPTIONS.length
        ].value,
    });
  };

  const cycleCrisisFrequency = (delta: number) => {
    const idx = CRISIS_FREQUENCY_OPTIONS.findIndex((o) => o.value === settings.crisisFrequencyDays);
    const cur = idx >= 0 ? idx : 2;
    sound.playClick();
    onUpdateSettings({
      crisisFrequencyDays:
        CRISIS_FREQUENCY_OPTIONS[
          (cur + delta + CRISIS_FREQUENCY_OPTIONS.length) % CRISIS_FREQUENCY_OPTIONS.length
        ].value,
    });
  };

  const cycleMapTheme = (delta: number) => {
    const activeThemeVal = settings.mapColorTheme || 'CLASSIC_AOH3';
    const idx = MAP_COLOR_THEME_OPTIONS.findIndex((o) => o.value === activeThemeVal);
    const cur = idx >= 0 ? idx : 0;
    const nextVal =
      MAP_COLOR_THEME_OPTIONS[
        (cur + delta + MAP_COLOR_THEME_OPTIONS.length) % MAP_COLOR_THEME_OPTIONS.length
      ].value;
    sound.playClick();
    setActiveMapColorTheme(nextVal);
    onUpdateSettings({ mapColorTheme: nextVal });
  };

  const nationFlavorText = useMemo(() => {
    if (!activeNation) return '';
    const capName = activeTerritory ? cleanProvinceName(activeTerritory.name) : '';
    const resName = activeResource?.name || 'Tarım';
    const ideoText = activeIdeology?.description || '';
    return capName
      ? `${capName} merkezli ${cleanNationName(activeNation.name)}, ${resName.toLowerCase()} ağırlıklı ekonomisiyle bölgesel liderlik hedefliyor. ${ideoText}`
      : ideoText;
  }, [activeNation, activeTerritory, activeResource, activeIdeology]);

  const ideologyName = activeIdeology?.name || 'Monarşi';
  const religionName = activeReligion?.name || 'Laik';
  const rulerName = hydratedRuler?.name || 'Hükümdar';
  const resourceName = activeResource?.name || 'Tarım';
  const portraitSrc = portraitAsset?.src ?? null;

  return (
    <div
      data-testid="new-game-interactive-map-selector"
      className="relative flex-1 w-full h-full flex flex-col justify-between pointer-events-none select-none overflow-hidden"
    >
      <div className="portrait:flex hidden items-center justify-between gap-2 px-2.5 pl-[max(0.625rem,env(safe-area-inset-left,0px))] pr-[max(0.625rem,env(safe-area-inset-right,0px))] pt-[max(0.5rem,env(safe-area-inset-top,0px))] pointer-events-none">
        <button
          type="button"
          onClick={() => {
            sound.playClick();
            setMobileSettingsOpen((v) => !v);
          }}
          className="pointer-events-auto min-h-[36px] px-3 py-1.5 rounded-lg bg-[#16120d]/95 border border-[#c89d54]/55 text-xs font-bold text-[#f3ead7] flex items-center gap-1.5 shadow-xl cursor-pointer whitespace-nowrap"
        >
          <Sliders className="w-3.5 h-3.5 text-[#e6c580]" />
          <span>Ayarlar</span>
        </button>
        <div className="pointer-events-auto px-3 py-1.5 rounded-lg bg-[#16120d]/90 border border-[#c89d54]/40 text-[11px] font-bold text-[#e6c580] truncate max-w-[50vw]">
          {getScenarioShortName(effectiveDisplayMode)}
          {isScenarioLoading ? ' …' : ''}
        </div>
        <button
          type="button"
          onClick={() => {
            sound.playClick();
            setSearchOpen((v) => !v);
          }}
          aria-label="Ülke ara"
          className="pointer-events-auto min-h-[36px] w-9 rounded-lg bg-[#16120d]/95 border border-[#c89d54]/55 text-[#e6c580] flex items-center justify-center shadow-xl cursor-pointer shrink-0"
        >
          <Search className="w-4 h-4" />
        </button>
      </div>

      <div className="relative flex-1 min-h-0 flex items-start justify-between gap-2 pl-[max(0.5rem,env(safe-area-inset-left,0px))] pr-[max(0.5rem,env(safe-area-inset-right,0px))] pt-[max(0.45rem,env(safe-area-inset-top,0px))] [@media(max-height:540px)_and_(orientation:landscape)]:pt-[max(0.375rem,env(safe-area-inset-top,0px))] pb-1.5 pointer-events-none overflow-hidden">
        <div
          className={`pointer-events-auto h-full flex items-start z-20 ${
            mobileSettingsOpen ? 'flex' : 'hidden landscape:flex md:flex'
          }`}
        >
          <NewGameSettingsRail
            selectedMode={effectiveDisplayMode}
            isScenarioLoading={isScenarioLoading}
            campaignDifficulty={campaignDifficulty}
            settings={settings}
            searchOpen={searchOpen}
            onToggleSearch={setSearchOpen}
            onCloseMobile={() => setMobileSettingsOpen(false)}
            onUpdateSettings={onUpdateSettings}
            onCycleScenario={cycleScenario}
            onCycleDifficulty={cycleDifficulty}
            onCycleAiAggressiveness={cycleAiAggressiveness}
            onCycleCrisisFrequency={cycleCrisisFrequency}
            onCycleMapTheme={cycleMapTheme}
          />
        </div>

        {searchOpen && (
          <div
            data-testid="new-game-nation-search-popover"
            className="pointer-events-auto z-30 w-[236px] sm:w-[270px] max-h-full rounded-xl bg-[#15110d]/96 border border-[#c89d54]/60 shadow-2xl backdrop-blur-md flex flex-col overflow-hidden"
          >
            <div className="p-2 border-b border-[#342a1f] flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5 text-[#c89d54] shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Ülke ara..."
                aria-label="Ülke ara"
                className="flex-1 min-w-0 bg-transparent text-xs text-[#f5ecd9] placeholder:text-[#8f826d] focus:outline-none"
              />
              <button
                type="button"
                aria-label="Aramayı kapat"
                onClick={() => setSearchOpen(false)}
                className="w-6 h-6 rounded flex items-center justify-center text-[#a89b86] hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="overflow-y-auto overscroll-contain p-1.5 space-y-1 flex-1 min-h-0">
              {filteredSearchNations.map((n) => {
                const st = nationStatsMap[n.id];
                const isSel = n.id === selectedNationId;
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      selectNationFromExplicitShortcut(n.id);
                      setSearchOpen(false);
                    }}
                    className={`w-full px-2 py-1.5 rounded-lg border text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      isSel
                        ? 'bg-[#c89d54]/22 border-[#e0bc78] text-[#faf3e3]'
                        : 'bg-[#1a1510] border-[#30271d] text-[#d6cbb6] hover:border-[#7a5e2f]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <NationFlagCanvasBadge
                        nationId={n.id}
                        flagCode={n.flagCode}
                        color={n.color}
                        width={24}
                        height={16}
                      />
                      <span className="text-[11px] font-bold truncate">
                        {cleanNationName(n.name)}
                      </span>
                    </span>
                    <span className="font-mono-num text-[10px] text-[#e6c580] shrink-0">
                      {st?.provinces || 1} il
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {isCustomNationPickerActive ? (
          <CustomNationCreatorPanel
            draft={customNationDraft}
            territories={territories}
            gameMode={selectedMode}
            onUpdateDraft={updateCustomNationDraft}
            onToggleProvince={toggleCustomNationProvince}
            onSetCapital={setCustomNationCapital}
            onClearProvinces={clearCustomNationProvinces}
            onClose={closeCustomNationCreator}
            onLaunchCustomNation={onStartNewGame}
          />
        ) : (
          activeNation && (
            <NewGameNationCardDesktop
              activeNation={activeNation}
              activeTerritory={activeTerritory}
              activeStats={activeStats}
              difficultyPreview={difficultyPreview}
              ideologyName={ideologyName}
              religionName={religionName}
              rulerName={rulerName}
              resourceName={resourceName}
              flavorText={nationFlavorText}
              portraitSrc={portraitSrc}
              portraitObjectPosition={portraitAsset?.objectPosition}
              portraitImageClassName={portraitAsset?.imageClassName}
              portraitBroken={portraitBroken}
              onPortraitError={() => setPortraitBroken(true)}
            />
          )
        )}
      </div>

      {!isCustomNationPickerActive && activeNation && (
        <NewGameNationCardPortrait
          activeNation={activeNation}
          activeStats={activeStats}
          difficultyPreview={difficultyPreview}
          ideologyName={ideologyName}
          religionName={religionName}
          rulerName={rulerName}
          portraitSrc={portraitSrc}
          portraitObjectPosition={portraitAsset?.objectPosition}
          portraitImageClassName={portraitAsset?.imageClassName}
          portraitBroken={portraitBroken}
          onPortraitError={() => setPortraitBroken(true)}
        />
      )}

      <footer
        data-testid="new-game-bottom-flag-bar"
        className="pointer-events-auto w-full bg-[#13100d]/96 border-t border-[#c89d54]/55 pl-[max(0.5rem,env(safe-area-inset-left,0px))] pr-[max(0.5rem,env(safe-area-inset-right,0px))] py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom,0px))] flex items-center gap-2 shadow-[0_-8px_24px_rgba(0,0,0,0.6)] shrink-0 z-20"
      >
        <button
          type="button"
          data-testid="new-game-back-to-scenarios-btn"
          onClick={() => {
            sound.playClick();
            closeCustomNationCreator();
            onBackToScenarios();
          }}
          className="min-h-[36px] px-3 sm:px-4 py-1.5 rounded-lg bg-[#221c16] hover:bg-[#30271d] border border-[#c89d54]/40 text-xs font-bold text-[#e6d5b8] flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-[#c89d54]" />
          <span>Geri</span>
        </button>

        <button
          type="button"
          data-testid="open-custom-nation-creator-btn"
          onClick={() => {
            sound.playClick();
            if (isCustomNationPickerActive) closeCustomNationCreator();
            else openCustomNationCreator();
          }}
          className={`min-h-[36px] px-2.5 sm:px-3.5 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer transition-colors ${
            isCustomNationPickerActive
              ? 'bg-[#c89d54] text-[#15110d] border-[#f6e0a8] shadow-md'
              : 'bg-[#2a1b14] hover:bg-[#3a251b] border-[#c89d54]/60 text-[#f3d182]'
          }`}
        >
          <Flag className="w-3.5 h-3.5 shrink-0" />
          <span>Kendi Ülkeni Kur</span>
        </button>

        <button
          type="button"
          data-testid="new-game-random-nation-btn"
          onClick={handlePickRandomNation}
          title="Rastgele Devlet Seç"
          aria-label="Rastgele devlet seç"
          className="min-h-[36px] w-9 rounded-lg bg-[#1d1712] hover:bg-[#2c2319] border border-[#c89d54]/40 text-[#e6c580] flex items-center justify-center shrink-0 cursor-pointer"
        >
          <Dices className="w-4 h-4" />
        </button>

        <div className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          {flagStripNations.map((nation) => {
            const isSel = nation.id === selectedNationId;
            return (
              <button
                key={nation.id}
                type="button"
                title={cleanNationName(nation.name)}
                aria-label={cleanNationName(nation.name)}
                aria-pressed={isSel}
                onClick={() => selectNationFromExplicitShortcut(nation.id)}
                className={`p-0.5 rounded-md border transition-all shrink-0 cursor-pointer ${
                  isSel
                    ? 'border-[#f3d182] bg-[#c89d54]/30 ring-1 ring-[#f3d182] scale-[1.06]'
                    : 'border-[#3c3226] bg-[#1a1510] opacity-85 hover:opacity-100 hover:border-[#c89d54]/70'
                }`}
              >
                <NationFlagCanvasBadge
                  nationId={nation.id}
                  flagCode={nation.flagCode}
                  color={nation.color}
                  width={34}
                  height={23}
                />
              </button>
            );
          })}
        </div>

        {(() => {
          const validCustomProvCount = customNationDraft.provinceIds.filter((id) =>
            Boolean(territories[id])
          ).length;
          const isCustomPlayBlocked =
            isCustomNationPickerActive &&
            (validCustomProvCount === 0 ||
              customNationDraft.countryName.trim().length === 0);
          return (
            <button
              type="button"
              data-start="true"
              data-testid="new-game-play-btn"
              disabled={isCustomPlayBlocked}
              title={
                isCustomPlayBlocked
                  ? validCustomProvCount === 0
                    ? 'Özel ülkeyi başlatmak için önce haritadan en az 1 eyalet seçin'
                    : 'Özel ülke için bir ad girin'
                  : 'Seferi Başlat'
              }
              onClick={() => {
                if (isCustomPlayBlocked) return;
                sound.playClick();
                onStartNewGame();
              }}
              className={`min-h-[36px] px-4 sm:px-6 py-1.5 rounded-lg font-display text-xs sm:text-sm font-extrabold flex items-center gap-1.5 shrink-0 whitespace-nowrap shadow-lg transition-all ${
                isCustomPlayBlocked
                  ? 'bg-[#2a2219] border border-[#453728] text-[#8f826d] cursor-not-allowed'
                  : 'aoh3-menu-btn-primary cursor-pointer'
              }`}
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>
                {isCustomPlayBlocked && validCustomProvCount === 0
                  ? 'Önce Toprak Seç'
                  : 'Oyna'}
              </span>
            </button>
          );
        })()}
      </footer>
    </div>
  );
};
