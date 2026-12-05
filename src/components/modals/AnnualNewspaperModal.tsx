import React, { useEffect, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Crown,
  Flame,
  Globe2,
  Handshake,
  Minus,
  Newspaper,
  ShieldAlert,
  Swords,
  TrendingUp,
  X,
} from 'lucide-react';
import { AnnualNewspaperEdition, Nation } from '../../types/game';
import { useAccessibleDialog } from '../../hooks/useAccessibleDialog';
import { NationFlagCanvasBadge } from '../../map/nationFlagRenderer';
import { formatTroopsShort } from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';

interface AnnualNewspaperModalProps {
  edition: AnnualNewspaperEdition | null;
  editions?: AnnualNewspaperEdition[];
  isOpen: boolean;
  playerNationId: string;
  nations: Record<string, Nation>;
  onClose: () => void;
  onInspectNation?: (nationId: string) => void;
}

export const AnnualNewspaperModal: React.FC<AnnualNewspaperModalProps> = ({
  edition: propEdition,
  editions,
  isOpen,
  playerNationId,
  nations,
  onClose,
  onInspectNation,
}) => {
  const availableEditions =
    editions && editions.length > 0
      ? editions
      : propEdition
      ? [propEdition]
      : [];
  const [selectedIndex, setSelectedIndex] = useState<number>(
    Math.max(0, availableEditions.length - 1)
  );

  useEffect(() => {
    if (isOpen) {
      setSelectedIndex(Math.max(0, availableEditions.length - 1));
    }
  }, [isOpen, availableEditions.length]);

  const edition =
    availableEditions[Math.min(selectedIndex, availableEditions.length - 1)] ||
    propEdition;

  const dialogRef = useAccessibleDialog(Boolean(isOpen && edition), onClose);

  if (!isOpen || !edition) return null;

  const is1440 =
    edition.gameMode === 'EMPIRES_1440' ||
    edition.gameMode === 'EMPIRES_1512' ||
    edition.gameMode === 'EMPIRES_1683' ||
    edition.gameMode === 'SICK_MAN_1876';
  const mastheadTitle = is1440
    ? 'CİHAN VE YEREL VAKAYİNÂME'
    : 'DÜNYA VE YEREL BASIN';
  const mastheadSubtitle = is1440
    ? 'Yeni Yıl Divan, Süper Güçler ve Sınır Havadisleri Özel Nüshası'
    : 'Yeni Yıl Küresel Süper Güçler ve Sınır Komşuları Özel Baskısı';

  const handleInspect = (nationId?: string) => {
    if (!nationId || !onInspectNation || !nations[nationId]) return;
    sound.playClick();
    onClose();
    onInspectNation(nationId);
  };

  return (
    <div
      data-testid="annual-newspaper-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-2.5 sm:p-4 overscroll-contain"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="annual-newspaper-title"
        tabIndex={-1}
        className="w-full max-w-5xl max-h-[calc(100dvh-1.25rem)] rounded-2xl bg-[#16120d] border-2 border-[#caa15a]/70 shadow-[0_28px_80px_rgba(0,0,0,0.92)] text-[#f3ead7] overflow-hidden flex flex-col"
      >
        {/* Newspaper Masthead */}
        <div className="px-4 sm:px-6 py-3.5 bg-gradient-to-b from-[#221b13] to-[#16120d] border-b-2 border-double border-[#caa15a]/55 shrink-0">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#2a2117] border border-[#caa15a]/50 flex items-center justify-center text-[#e0b86e] shrink-0">
                <Newspaper className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2 py-0.5 rounded bg-[#caa15a]/20 border border-[#caa15a]/45 text-[10px] font-bold tracking-wider text-[#e0b86e] uppercase">
                    {edition.year} YILBAŞI ÖZEL BASKI
                  </span>
                  <span className="font-mono-num text-[11px] text-[#b8a990]">
                    {edition.dateStr}
                  </span>
                  {availableEditions.length > 1 && (
                    <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/45 text-[10px] font-bold text-amber-200">
                      {availableEditions.length} Birikmiş Baskı
                    </span>
                  )}
                </div>
                <h2
                  id="annual-newspaper-title"
                  className="font-display text-base sm:text-xl font-extrabold tracking-wide text-[#faf3e3] truncate mt-0.5"
                >
                  {mastheadTitle}
                </h2>
                <p className="text-[11px] text-[#b8a990] truncate hidden sm:block">
                  {mastheadSubtitle}
                </p>
              </div>
            </div>

            <button
              type="button"
              data-testid="close-annual-newspaper-btn"
              onClick={() => {
                sound.playClick();
                onClose();
              }}
              aria-label="Yıllık gazeteyi kapat"
              className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#c7b89e] hover:text-[#faf3e3] bg-[#211a12] hover:bg-[#2c2318] border border-[#caa15a]/35 cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {availableEditions.length > 1 && (
            <div
              data-testid="annual-newspaper-edition-tabs"
              className="mt-2.5 pt-2 border-t border-[#caa15a]/25 flex items-center gap-1.5 overflow-x-auto"
            >
              {availableEditions.map((ed, idx) => {
                const isSelected = idx === selectedIndex;
                return (
                  <button
                    key={`${ed.year}-${ed.tick}`}
                    type="button"
                    data-testid={`annual-newspaper-tab-${ed.year}`}
                    onClick={() => {
                      sound.playNewspaper();
                      setSelectedIndex(idx);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer shrink-0 ${
                      isSelected
                        ? 'bg-[#caa15a] text-[#16120d] shadow-sm'
                        : 'bg-[#211a12] text-[#d6c5a9] border border-[#caa15a]/35 hover:border-[#caa15a]/70'
                    }`}
                  >
                    {ed.year} Baskısı
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Two-Column Broadsheet Body: Left = World Press, Right = Local Press */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-3.5 sm:p-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
            {/* LEFT COLUMN: WORLD PRESS (Top 10 Powers + Global Headlines) */}
            <div className="lg:col-span-7 flex flex-col gap-3.5 lg:border-r lg:border-[#caa15a]/25 lg:pr-5">
              <div className="flex items-center justify-between border-b border-[#caa15a]/30 pb-2">
                <div className="flex items-center gap-2">
                  <Globe2 className="w-4 h-4 text-[#e0b86e]" />
                  <h3 className="font-display text-xs sm:text-sm font-bold tracking-wider uppercase text-[#e0b86e]">
                    Dünya Basını · İlk 10 Süper Güç
                  </h3>
                </div>
                <span className="text-[10px] text-[#a79880]">
                  Yıllık Küresel Sıralama
                </span>
              </div>

              {/* Top 10 Powers Table */}
              <div className="rounded-xl bg-[#1d1711] border border-[#caa15a]/30 overflow-hidden">
                <div className="divide-y divide-[#caa15a]/15">
                  {edition.topPowers.map((entry) => {
                    const isPlayer = entry.nationId === playerNationId;
                    return (
                      <button
                        key={entry.nationId}
                        type="button"
                        onClick={() => handleInspect(entry.nationId)}
                        className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                          isPlayer
                            ? 'bg-[#caa15a]/18 hover:bg-[#caa15a]/25'
                            : 'hover:bg-[#261e16]'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-6 text-center font-mono-num text-xs font-extrabold shrink-0 ${
                              entry.rank === 1
                                ? 'text-amber-300'
                                : entry.rank <= 3
                                ? 'text-[#e0b86e]'
                                : 'text-[#a79880]'
                            }`}
                          >
                            #{entry.rank}
                          </span>

                          {/* Annual Rank Delta Indicator */}
                          <span className="w-8 flex items-center justify-center shrink-0">
                            {entry.rankDelta > 0 ? (
                              <span className="inline-flex items-center text-[10px] font-bold text-emerald-400">
                                <ArrowUpRight className="w-3 h-3" />
                                {entry.rankDelta}
                              </span>
                            ) : entry.rankDelta < 0 ? (
                              <span className="inline-flex items-center text-[10px] font-bold text-rose-400">
                                <ArrowDownRight className="w-3 h-3" />
                                {Math.abs(entry.rankDelta)}
                              </span>
                            ) : (
                              <Minus className="w-3 h-3 text-[#7c6f5b]" />
                            )}
                          </span>

                          <NationFlagCanvasBadge
                            nationId={entry.nationId}
                            flagCode={entry.flagCode}
                            color={entry.color}
                            className="w-6 h-4 rounded-xs border border-black/50 shrink-0"
                          />

                          <span
                            className={`text-xs font-bold truncate ${
                              isPlayer ? 'text-amber-200' : 'text-[#f3ead7]'
                            }`}
                          >
                            {entry.nationName}
                            {isPlayer ? ' (Siz)' : ''}
                          </span>
                        </div>

                        <div className="flex items-center gap-3 shrink-0 font-mono-num text-[11px]">
                          <span className="text-[#c7b89e] hidden sm:inline">
                            {entry.provinces} eyalet
                          </span>
                          <span className="text-rose-300">
                            ⚔ {formatTroopsShort(entry.army)}
                          </span>
                          <span className="font-bold text-[#e0b86e] min-w-[54px] text-right">
                            {entry.score.toLocaleString('tr-TR')}p
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* World Headlines */}
              <div className="space-y-2.5 pt-1">
                {edition.worldHeadlines.map((story) => (
                  <div
                    key={story.id}
                    className="p-3 rounded-xl bg-[#1c1610] border border-[#caa15a]/25 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-xs font-bold text-[#f7eedc]">
                        {story.category === 'SUPERPOWER' && (
                          <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                        )}
                        {story.category === 'WORLD_WAR' && (
                          <Flame className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                        )}
                        {story.category === 'CONQUEST' && (
                          <Swords className="w-3.5 h-3.5 text-orange-300 shrink-0" />
                        )}
                        {story.category === 'ECONOMY' && (
                          <TrendingUp className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        )}
                        <span>{story.title}</span>
                      </span>
                      {story.focusNationId &&
                        story.focusNationId !== playerNationId &&
                        nations[story.focusNationId] && (
                          <button
                            type="button"
                            onClick={() => handleInspect(story.focusNationId)}
                            className="text-[10px] font-semibold text-[#e0b86e] hover:underline shrink-0 cursor-pointer"
                          >
                            İncele →
                          </button>
                        )}
                    </div>
                    <p className="text-xs text-[#d3c5ad] leading-relaxed">
                      {story.body}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* RIGHT COLUMN: LOCAL PRESS (Land & Maritime Neighbors) */}
            <div className="lg:col-span-5 flex flex-col gap-3">
              <div className="flex items-center justify-between border-b border-[#caa15a]/30 pb-2">
                <div className="flex items-center gap-2">
                  <Swords className="w-4 h-4 text-rose-300" />
                  <h3 className="font-display text-xs sm:text-sm font-bold tracking-wider uppercase text-[#e0b86e]">
                    Yerel Basın · Sınır & Komşular
                  </h3>
                </div>
                <span className="text-[10px] text-[#a79880]">
                  Kara & Deniz Havzası
                </span>
              </div>

              <div className="space-y-2.5">
                {edition.localHeadlines.map((story) => {
                  const nb = story.neighborNationId
                    ? nations[story.neighborNationId]
                    : undefined;
                  return (
                    <div
                      key={story.id}
                      className="p-3.5 rounded-xl bg-[#1d1711] border border-[#caa15a]/30 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-[#faf3e3]">
                          {story.category === 'BORDER_WAR' && (
                            <Swords className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                          )}
                          {story.category === 'THREAT_AE' && (
                            <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          )}
                          {story.category === 'ALLIANCE' && (
                            <Handshake className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          )}
                          {story.category === 'MILITARY_BUILDUP' && (
                            <Flame className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                          )}
                          {story.category === 'PROSPERITY' && (
                            <TrendingUp className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
                          )}
                          <span>{story.title}</span>
                        </div>
                      </div>

                      <p className="text-xs text-[#d6c8b0] leading-relaxed">
                        {story.body}
                      </p>

                      {nb && (
                        <div className="pt-1 flex items-center justify-between gap-2 border-t border-[#caa15a]/15">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <NationFlagCanvasBadge
                              nationId={nb.id}
                              flagCode={nb.flagCode}
                              color={nb.color}
                              className="w-5 h-3.5 rounded-xs border border-black/50 shrink-0"
                            />
                            <span className="text-[11px] font-semibold text-[#c7b89e] truncate">
                              {nb.name}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleInspect(nb.id)}
                            className="px-2.5 py-1 rounded-lg bg-[#282017] hover:bg-[#34291d] border border-[#caa15a]/35 text-[10px] font-bold text-[#e0b86e] cursor-pointer shrink-0"
                          >
                            Diplomasiye Git
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Footer Action Bar */}
        <div className="px-4 sm:px-6 py-3 bg-[#120e0a] border-t border-[#caa15a]/30 flex items-center justify-between gap-3 shrink-0">
          <span className="text-[11px] text-[#9b8e78] truncate">
            İpucu: Bu bülteni istediğiniz an üst menüdeki Haberler penceresinden tekrar açabilirsiniz.
          </span>
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onClose();
            }}
            className="px-4 py-2 rounded-xl bg-[#caa15a] hover:bg-[#d8b16a] text-[#14100c] font-bold text-xs cursor-pointer shrink-0"
          >
            Seferi Sürdür
          </button>
        </div>
      </div>
    </div>
  );
};
