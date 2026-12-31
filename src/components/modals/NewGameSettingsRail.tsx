import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  List,
  Map as MapIcon,
  Wand2,
  X,
} from 'lucide-react';
import type { CampaignDifficulty, GameModeId } from '../../types/game';
import { getCampaignDifficultyProfile } from '../../engine/campaignDifficulty';
import {
  AI_AGGRESSIVENESS_OPTIONS,
  CRISIS_FREQUENCY_OPTIONS,
  type GameSettings,
  MAP_COLOR_THEME_OPTIONS,
} from '../../engine/gameSettings';
import { useGameStore } from '../../store/useGameStore';
import { sound } from '../../utils/soundEngine';

export function getScenarioShortName(modeId: GameModeId): string {
  switch (modeId) {
    case 'EMPIRES_1440':
      return '1440 · Çağların Başlangıcı';
    case 'EMPIRES_1512':
      return '1512 · Cihan İmparatorlukları';
    case 'EMPIRES_1683':
      return '1683 · Viyana Kuşatması';
    case 'VICTORIA_1836':
      return '1836 · Viktorya Çağı';
    case 'SICK_MAN_1876':
      return '1876 · Hasta Adam';
    case 'GREAT_WAR_1914':
      return '1914 · Büyük Savaş';
    case 'WW2_1934':
      return '1934 · Fırtına Öncesi';
    case 'WW2_1939':
      return '1939 · II. Dünya Savaşı';
    case 'COLD_WAR_1950':
      return '1950 · Soğuk Savaş';
    case 'POST_SOVIET_1991':
      return '1991 · Yeni Dünya Düzeni';
    default:
      return '2026 · Modern Dünya';
  }
}

interface NewGameSettingsRailProps {
  selectedMode: GameModeId;
  isScenarioLoading?: boolean;
  campaignDifficulty: CampaignDifficulty;
  settings: GameSettings;
  searchOpen: boolean;
  onToggleSearch: (open: boolean) => void;
  onCloseMobile: () => void;
  onUpdateSettings: (partial: Partial<GameSettings>) => void;
  onCycleScenario: (delta: number) => void;
  onCycleDifficulty: (delta: number) => void;
  onCycleAiAggressiveness: (delta: number) => void;
  onCycleCrisisFrequency: (delta: number) => void;
  onCycleMapTheme: (delta: number) => void;
}

export const NewGameSettingsRail: React.FC<NewGameSettingsRailProps> = ({
  selectedMode,
  isScenarioLoading = false,
  campaignDifficulty,
  settings,
  searchOpen,
  onToggleSearch,
  onCloseMobile,
  onUpdateSettings,
  onCycleScenario,
  onCycleDifficulty,
  onCycleAiAggressiveness,
  onCycleCrisisFrequency,
  onCycleMapTheme,
}) => {
  const sandboxEnabled = useGameStore((s) => s.sandboxEnabled);
  const isSpectatorMode = useGameStore((s) => s.isSpectatorMode);
  const activeCommunityScenario = useGameStore((s) => s.activeCommunityScenario);
  const setSandboxEnabled = useGameStore((s) => s.setSandboxEnabled);
  const setSpectatorMode = useGameStore((s) => s.setSpectatorMode);
  const activeDifficultyProfile = getCampaignDifficultyProfile(campaignDifficulty);
  const aiLabel =
    AI_AGGRESSIVENESS_OPTIONS.find((o) => o.value === settings.aiAggressiveness)?.label ||
    'Normal';
  const crisisLabel =
    CRISIS_FREQUENCY_OPTIONS.find((o) => o.value === settings.crisisFrequencyDays)?.label ||
    'Dengeli';
  const activeThemeVal = settings.mapColorTheme || 'CLASSIC_AOH3';
  const activeThemeOption =
    MAP_COLOR_THEME_OPTIONS.find((o) => o.value === activeThemeVal) ||
    MAP_COLOR_THEME_OPTIONS[0];

  const rowLabelCls =
    'px-2 py-1 [@media(max-height:540px)_and_(orientation:landscape)]:py-[1px] text-center text-[10.5px] [@media(max-height:540px)_and_(orientation:landscape)]:text-[9px] font-bold text-[#f3ead7] leading-tight break-words';
  const stepBtnCls =
    'h-6 [@media(max-height:540px)_and_(orientation:landscape)]:h-[15px] flex items-center justify-center bg-[#15110d] hover:bg-[#2a2117] text-[#d6b36c] cursor-pointer';
  const chevronCls =
    'w-3.5 h-3.5 [@media(max-height:540px)_and_(orientation:landscape)]:w-2.5 [@media(max-height:540px)_and_(orientation:landscape)]:h-2.5';

  return (
    <div
      data-testid="new-game-settings-rail"
      className="w-[184px] sm:w-[206px] lg:w-[228px] rounded-xl bg-[#15110d]/94 border border-[#c89d54]/55 shadow-2xl backdrop-blur-md overflow-hidden flex flex-col max-h-full"
    >
      <div className="px-3 py-1.5 [@media(max-height:540px)_and_(orientation:landscape)]:py-0.5 bg-gradient-to-r from-[#4b1a1d] via-[#341517] to-[#231412] border-b border-[#c89d54]/45 flex items-center justify-between gap-2 shrink-0">
        <span className="font-display text-xs [@media(max-height:540px)_and_(orientation:landscape)]:text-[10.5px] font-bold tracking-wide text-[#f7ecd6]">
          Ayarlar
        </span>
        <button
          type="button"
          onClick={() => {
            sound.playClick();
            onCloseMobile();
          }}
          aria-label="Ayarlar panelini kapat"
          className="portrait:flex hidden w-6 h-6 rounded items-center justify-center text-[#d8c7a8] hover:text-white cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="p-1.5 [@media(max-height:540px)_and_(orientation:landscape)]:p-[3px] space-y-1.5 [@media(max-height:540px)_and_(orientation:landscape)]:space-y-[3px] overflow-y-auto overscroll-contain flex-1 min-h-0 no-scrollbar">
        <div className="rounded-lg bg-[#1d1712] border border-[#3a2f22] overflow-hidden">
          <div className={rowLabelCls} data-testid="pregame-scenario-label">
            {activeCommunityScenario
              ? `${activeCommunityScenario.startYear} · ${activeCommunityScenario.name}`
              : `${getScenarioShortName(selectedMode)}${isScenarioLoading ? ' …' : ''}`}
          </div>
          <div className="grid grid-cols-2 border-t border-[#342a1f]">
            <button
              type="button"
              aria-label="Önceki senaryo"
              onClick={() => {
                useGameStore.getState().clearCommunityScenario();
                onCycleScenario(-1);
              }}
              className={`${stepBtnCls} border-r border-[#342a1f]`}
            >
              <ChevronLeft className={chevronCls} />
            </button>
            <button
              type="button"
              aria-label="Sonraki senaryo"
              onClick={() => {
                useGameStore.getState().clearCommunityScenario();
                onCycleScenario(1);
              }}
              className={stepBtnCls}
            >
              <ChevronRight className={chevronCls} />
            </button>
          </div>
        </div>

        <button
          type="button"
          data-testid="pregame-sandbox-toggle"
          aria-pressed={sandboxEnabled}
          onClick={() => {
            sound.playClick();
            setSandboxEnabled(!sandboxEnabled);
          }}
          className={`w-full min-h-[30px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[24px] px-2.5 py-1 [@media(max-height:540px)_and_(orientation:landscape)]:py-0.5 rounded-lg border text-[10.5px] [@media(max-height:540px)_and_(orientation:landscape)]:text-[9.5px] font-bold flex items-center justify-between gap-1.5 transition-colors cursor-pointer ${
            sandboxEnabled
              ? 'bg-[#2c2010] border-amber-400/65 text-amber-200'
              : 'bg-[#1d1712] border-[#3a2f22] text-[#bfb29b] hover:border-[#7a5e2f]'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 truncate">
            <Wand2 className="w-3 h-3 shrink-0" />
            <span>Sandbox Modu</span>
          </span>
          <span className="text-[10px] [@media(max-height:540px)_and_(orientation:landscape)]:text-[9px] shrink-0">
            {sandboxEnabled ? 'Açık' : 'Kapalı'}
          </span>
        </button>

        <button
          type="button"
          data-testid="pregame-spectator-toggle"
          aria-pressed={isSpectatorMode}
          onClick={() => {
            sound.playClick();
            setSpectatorMode(!isSpectatorMode);
          }}
          className={`w-full min-h-[30px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[24px] px-2.5 py-1 [@media(max-height:540px)_and_(orientation:landscape)]:py-0.5 rounded-lg border text-[10.5px] [@media(max-height:540px)_and_(orientation:landscape)]:text-[9.5px] font-bold flex items-center justify-between gap-1.5 transition-colors cursor-pointer ${
            isSpectatorMode
              ? 'bg-[#132533] border-sky-400/70 text-sky-200'
              : 'bg-[#1d1712] border-[#3a2f22] text-[#bfb29b] hover:border-[#7a5e2f]'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 truncate">
            <Eye className="w-3 h-3 shrink-0" />
            <span>İzleyici Modu</span>
          </span>
          <span className="text-[10px] [@media(max-height:540px)_and_(orientation:landscape)]:text-[9px] shrink-0">
            {isSpectatorMode ? 'Açık' : 'Kapalı'}
          </span>
        </button>

        <button
          type="button"
          data-testid="pregame-fog-of-war-toggle"
          aria-pressed={settings.fogOfWarEnabled}
          onClick={() => {
            sound.playClick();
            onUpdateSettings({ fogOfWarEnabled: !settings.fogOfWarEnabled });
          }}
          className={`w-full min-h-[30px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[24px] px-2.5 py-1 [@media(max-height:540px)_and_(orientation:landscape)]:py-0.5 rounded-lg border text-[10.5px] [@media(max-height:540px)_and_(orientation:landscape)]:text-[9.5px] font-bold flex items-center justify-between gap-1.5 transition-colors cursor-pointer ${
            settings.fogOfWarEnabled
              ? 'bg-[#1a2b1f] border-emerald-500/50 text-emerald-200'
              : 'bg-[#1d1712] border-[#3a2f22] text-[#bfb29b] hover:border-[#7a5e2f]'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 truncate">
            {settings.fogOfWarEnabled ? (
              <EyeOff className="w-3 h-3 shrink-0" />
            ) : (
              <Eye className="w-3 h-3 shrink-0" />
            )}
            <span>Savaş Sisi</span>
          </span>
          <span className="text-[10px] [@media(max-height:540px)_and_(orientation:landscape)]:text-[9px] shrink-0">
            {settings.fogOfWarEnabled ? 'Açık' : 'Kapalı'}
          </span>
        </button>

        <div
          data-testid="campaign-difficulty-selector"
          className="rounded-lg bg-[#1d1712] border border-[#3a2f22] overflow-hidden"
        >
          <div className={rowLabelCls}>
            Zorluk: <span className="text-[#e6c580]">{activeDifficultyProfile.label}</span>
          </div>
          <div className="grid grid-cols-2 border-t border-[#342a1f]">
            <button
              type="button"
              aria-label="Zorluğu azalt"
              onClick={() => onCycleDifficulty(-1)}
              className={`${stepBtnCls} border-r border-[#342a1f]`}
            >
              <ChevronLeft className={chevronCls} />
            </button>
            <button
              type="button"
              aria-label="Zorluğu artır"
              onClick={() => onCycleDifficulty(1)}
              className={stepBtnCls}
            >
              <ChevronRight className={chevronCls} />
            </button>
          </div>
        </div>

        <div className="rounded-lg bg-[#1d1712] border border-[#3a2f22] overflow-hidden">
          <div className={rowLabelCls}>
            YZ Saldırganlığı: <span className="text-[#e6c580]">{aiLabel}</span>
          </div>
          <div className="grid grid-cols-2 border-t border-[#342a1f]">
            <button
              type="button"
              aria-label="YZ saldırganlığını azalt"
              onClick={() => onCycleAiAggressiveness(-1)}
              className={`${stepBtnCls} border-r border-[#342a1f]`}
            >
              <ChevronLeft className={chevronCls} />
            </button>
            <button
              type="button"
              aria-label="YZ saldırganlığını artır"
              onClick={() => onCycleAiAggressiveness(1)}
              className={stepBtnCls}
            >
              <ChevronRight className={chevronCls} />
            </button>
          </div>
        </div>

        <div className="rounded-lg bg-[#1d1712] border border-[#3a2f22] overflow-hidden">
          <div className={rowLabelCls}>
            Kriz Sıklığı: <span className="text-[#e6c580]">{crisisLabel}</span>
          </div>
          <div className="grid grid-cols-2 border-t border-[#342a1f]">
            <button
              type="button"
              aria-label="Kriz sıklığını azalt"
              onClick={() => onCycleCrisisFrequency(-1)}
              className={`${stepBtnCls} border-r border-[#342a1f]`}
            >
              <ChevronLeft className={chevronCls} />
            </button>
            <button
              type="button"
              aria-label="Kriz sıklığını artır"
              onClick={() => onCycleCrisisFrequency(1)}
              className={stepBtnCls}
            >
              <ChevronRight className={chevronCls} />
            </button>
          </div>
        </div>

        <div
          data-testid="pregame-map-color-theme-selector"
          className="rounded-lg bg-[#1d1712] border border-[#3a2f22] overflow-hidden"
        >
          <div className={rowLabelCls}>
            Tema: <span className="text-[#e6c580]">{activeThemeOption.label}</span>
          </div>
          <div className="grid grid-cols-2 border-t border-[#342a1f]">
            <button
              type="button"
              aria-label="Önceki harita teması"
              onClick={() => onCycleMapTheme(-1)}
              className={`${stepBtnCls} border-r border-[#342a1f]`}
            >
              <ChevronLeft className={chevronCls} />
            </button>
            <button
              type="button"
              aria-label="Sonraki harita teması"
              onClick={() => onCycleMapTheme(1)}
              className={stepBtnCls}
            >
              <ChevronRight className={chevronCls} />
            </button>
          </div>
        </div>

      </div>

      <div className="shrink-0 p-1.5 [@media(max-height:540px)_and_(orientation:landscape)]:p-1 border-t border-[#3a2f22] bg-[#15110d]/96 grid grid-cols-2 gap-1">
        <button
          type="button"
          data-testid="new-game-view-map"
          aria-pressed={!searchOpen}
          onClick={() => {
            sound.playClick();
            onToggleSearch(false);
          }}
          className={`min-h-[28px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[24px] px-1.5 py-1 [@media(max-height:540px)_and_(orientation:landscape)]:py-0.5 rounded-md border text-[10px] [@media(max-height:540px)_and_(orientation:landscape)]:text-[9.5px] font-bold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${
            !searchOpen
              ? 'bg-[#c89d54] text-[#110f0d] border-[#f0d9a6]'
              : 'bg-[#19140f] text-[#cfc3ae] border-[#3a2f22] hover:border-[#7a5e2f]'
          }`}
        >
          <MapIcon className="w-3 h-3 shrink-0" />
          <span>Harita</span>
        </button>
        <button
          type="button"
          data-testid="new-game-view-list"
          aria-pressed={searchOpen}
          onClick={() => {
            sound.playClick();
            onToggleSearch(!searchOpen);
          }}
          className={`min-h-[28px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[24px] px-1.5 py-1 [@media(max-height:540px)_and_(orientation:landscape)]:py-0.5 rounded-md border text-[10px] [@media(max-height:540px)_and_(orientation:landscape)]:text-[9.5px] font-bold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${
            searchOpen
              ? 'bg-[#c89d54] text-[#110f0d] border-[#f0d9a6]'
              : 'bg-[#19140f] text-[#cfc3ae] border-[#3a2f22] hover:border-[#7a5e2f]'
          }`}
        >
          <List className="w-3 h-3 shrink-0" />
          <span>Liste</span>
        </button>
      </div>
    </div>
  );
};
