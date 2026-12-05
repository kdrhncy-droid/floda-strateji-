import React from 'react';
import { Check } from 'lucide-react';
import { getRecommendedStarterNations } from '../../data/recommendedStarterNations';
import { NationFlagCanvasBadge } from '../../map/nationFlagRenderer';
import { GameModeId, Nation } from '../../types/game';
import { formatTroopsShort } from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';

export interface NationQuickStats {
  provinces: number;
  totalGarrison: number;
  totalGdp: number;
}

interface RecommendedStarterNationsRowProps {
  selectedMode: GameModeId;
  selectedNationId: string;
  nations: Record<string, Nation>;
  nationStatsMap: Record<string, NationQuickStats>;
  language?: string;
  onSelectNation: (nationId: string) => void;
}

const TIER_TEXT_CLASS = {
  EASY: 'text-[#6eb887]',
  MEDIUM: 'text-[#e0bc78]',
  HARD: 'text-[#d47272]',
} as const;

export const RecommendedStarterNationsRow: React.FC<
  RecommendedStarterNationsRowProps
> = ({
  selectedMode,
  selectedNationId,
  nations,
  nationStatsMap,
  language = 'tr',
  onSelectNation,
}) => {
  const isEn = language === 'en';
  const picks = getRecommendedStarterNations(selectedMode).filter(
    (entry) => Boolean(nations[entry.nationId])
  );

  if (picks.length === 0) return null;

  return (
    <section
      data-testid="recommended-starter-nations"
      aria-label={
        isEn
          ? 'Recommended starter nations for beginners'
          : 'Yeni başlayanlar için önerilen ülkeler'
      }
      className="aoh3-menu-panel rounded-xl p-4 flex flex-col gap-3"
    >
      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
        <h2 className="font-display text-base sm:text-lg font-bold text-[#f0e6d2]">
          {isEn
            ? 'Recommended Nations for This Era'
            : 'Yeni Başlayanlar İçin Önerilen 3 Ülke'}
        </h2>
        <p className="text-xs text-[#b2a58f]">
          {isEn
            ? 'Pick a balanced starting power in one tap or browse all nations below.'
            : 'Tek dokunuşla başlangıç gücünü seç veya aşağıdan tüm ülkelere göz at.'}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        {picks.map((entry) => {
          const nation = nations[entry.nationId];
          if (!nation) return null;
          const stats = nationStatsMap[nation.id] || {
            provinces: 1,
            totalGarrison: 15000,
            totalGdp: 70,
          };
          const isSelected = selectedNationId === nation.id;
          const tierLabel = isEn ? entry.tierLabelEn : entry.tierLabelTr;
          const playstyle = isEn ? entry.playstyleEn : entry.playstyleTr;
          const pitch = isEn ? entry.pitchEn : entry.pitchTr;

          return (
            <button
              key={entry.nationId}
              type="button"
              data-testid={`starter-nation-card-${entry.tier.toLowerCase()}`}
              aria-pressed={isSelected}
              onClick={() => {
                sound.playSelectTerritory();
                onSelectNation(nation.id);
              }}
              className={`text-left p-3.5 rounded-lg border transition-colors min-h-[104px] flex flex-col justify-between gap-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e0bc78] ${
                isSelected
                  ? 'bg-[#c89d54]/18 border-[#e0bc78] text-[#f5ecd9] shadow-md'
                  : 'bg-[#15120f]/90 border-[#3a3228] text-[#cfc3ae] hover:border-[#7a5e2f]'
              }`}
            >
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <NationFlagCanvasBadge
                    nationId={nation.id}
                    flagCode={nation.flagCode}
                    color={nation.color}
                    width={40}
                    height={28}
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#f0e6d2] truncate">
                      {nation.name}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-[#a89b86] truncate">
                      <span className={`font-bold ${TIER_TEXT_CLASS[entry.tier]}`}>
                        {tierLabel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{playstyle}</span>
                    </div>
                  </div>
                </div>

                {isSelected && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#e0bc78] shrink-0">
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isEn ? 'Selected' : 'Seçili'}</span>
                  </span>
                )}
              </div>

              <p className="text-xs text-[#c7baa2] leading-snug line-clamp-2">
                {pitch}
              </p>

              <div className="flex items-center gap-2 text-[11px] font-mono-num tabular-nums text-[#a89b86] pt-1 border-t border-[#2d261d]">
                <span>
                  {stats.provinces} {isEn ? 'prov.' : 'eyalet'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-[#e0bc78]">
                  {stats.totalGdp} {isEn ? 'GDP' : 'GSYİH'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-[#6eb887]">
                  {formatTroopsShort(stats.totalGarrison)} {isEn ? 'troops' : 'asker'}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};
