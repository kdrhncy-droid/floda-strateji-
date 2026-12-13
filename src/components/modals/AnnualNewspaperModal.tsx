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

  // Combine World & Neighbor stories into crisp square editorial tiles
  const newsTiles = [
    ...edition.worldHeadlines.map((story) => ({
      id: story.id,
      scope: 'DÜNYA' as const,
      category: story.category,
      title: story.title,
      body: story.body,
      nationId: story.focusNationId,
    })),
    ...edition.localHeadlines.map((story) => ({
      id: story.id,
      scope: 'KOMŞU' as const,
      category: story.category,
      title: story.title,
      body: story.body,
      nationId: story.neighborNationId,
    })),
  ];

  return (
    <div
      data-testid="annual-newspaper-modal"
      className="fixed inset-0 z-[70] flex items-stretch justify-center bg-black/85 backdrop-blur-sm p-1.5 sm:p-3 [@media(max-height:540px)_and_(orientation:landscape)]:p-1 overscroll-contain"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="annual-newspaper-title"
        tabIndex={-1}
        className="w-full h-full max-w-[1440px] rounded-2xl [@media(max-height:540px)_and_(orientation:landscape)]:rounded-xl bg-[#15110c] border-2 border-[#caa15a]/70 shadow-[0_24px_70px_rgba(0,0,0,0.92)] text-[#f3ead7] overflow-hidden flex flex-col"
      >
        {/* Compact Newspaper Masthead */}
        <div className="px-3 sm:px-5 py-2 sm:py-2.5 [@media(max-height:540px)_and_(orientation:landscape)]:py-1.5 bg-gradient-to-b from-[#231b12] to-[#16120d] border-b-2 border-double border-[#caa15a]/55 shrink-0 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#2a2117] border border-[#caa15a]/50 flex items-center justify-center text-[#e0b86e] shrink-0">
              <Newspaper className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="px-1.5 py-[1px] rounded bg-[#caa15a]/20 border border-[#caa15a]/45 text-[9.5px] font-extrabold tracking-wider text-[#e0b86e] uppercase">
                  {edition.year} ÖZEL BASKI
                </span>
                <span className="font-mono-num text-[10px] text-[#b8a990]">
                  {edition.dateStr}
                </span>
                <span className="hidden md:inline text-[10px] text-[#9e8f77] truncate">
                  · {mastheadSubtitle}
                </span>
              </div>
              <h2
                id="annual-newspaper-title"
                className="font-display text-sm sm:text-lg [@media(max-height:540px)_and_(orientation:landscape)]:text-xs font-extrabold tracking-wide text-[#faf3e3] truncate"
              >
                {mastheadTitle}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {availableEditions.length > 1 && (
              <div
                data-testid="annual-newspaper-edition-tabs"
                className="hidden sm:flex items-center gap-1 max-w-[260px] overflow-x-auto"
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
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-colors cursor-pointer shrink-0 ${
                        isSelected
                          ? 'bg-[#caa15a] text-[#16120d]'
                          : 'bg-[#211a12] text-[#d6c5a9] border border-[#caa15a]/35'
                      }`}
                    >
                      {ed.year}
                    </button>
                  );
                })}
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                onClose();
              }}
              className="px-3 py-1.5 rounded-lg bg-[#caa15a] hover:bg-[#d8b16a] text-[#14100c] font-extrabold text-[11px] cursor-pointer shrink-0"
            >
              Seferi Sürdür
            </button>
            <button
              type="button"
              data-testid="close-annual-newspaper-btn"
              onClick={() => {
                sound.playClick();
                onClose();
              }}
              aria-label="Yıllık gazeteyi kapat"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[#c7b89e] hover:text-[#faf3e3] bg-[#211a12] hover:bg-[#2c2318] border border-[#caa15a]/35 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Full-Screen Square-Card Editorial Grid */}
        <div
          data-testid="annual-newspaper-grid"
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2 sm:p-3 [@media(max-height:540px)_and_(orientation:landscape)]:p-1.5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-2.5 [@media(max-height:540px)_and_(orientation:landscape)]:grid-cols-4 [@media(max-height:540px)_and_(orientation:landscape)]:gap-1.5 auto-rows-fr">
            {/* Tile 1: Compact Top Powers Ranking Square Card */}
            <div className="sm:col-span-2 lg:col-span-1 lg:row-span-2 [@media(max-height:540px)_and_(orientation:landscape)]:col-span-1 [@media(max-height:540px)_and_(orientation:landscape)]:row-span-2 rounded-xl bg-[#1b150f] border border-[#caa15a]/40 p-2 flex flex-col min-h-[180px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-0 overflow-hidden">
              <div className="flex items-center justify-between border-b border-[#caa15a]/25 pb-1 mb-1 shrink-0">
                <span className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-[#e0b86e]">
                  <Globe2 className="w-3.5 h-3.5" />
                  <span>İlk 10 Güç</span>
                </span>
                <span className="text-[9px] text-[#a79880]">Puan</span>
              </div>
              <div className="flex-1 overflow-y-auto divide-y divide-[#caa15a]/12 pr-0.5">
                {edition.topPowers.map((entry) => {
                  const isPlayer = entry.nationId === playerNationId;
                  return (
                    <button
                      key={entry.nationId}
                      type="button"
                      onClick={() => handleInspect(entry.nationId)}
                      className={`w-full py-1 px-1 flex items-center justify-between gap-1 text-left transition-colors cursor-pointer rounded ${
                        isPlayer
                          ? 'bg-[#caa15a]/20'
                          : 'hover:bg-[#261e16]'
                      }`}
                    >
                      <div className="flex items-center gap-1 min-w-0">
                        <span className="w-5 font-mono-num text-[10px] font-extrabold text-[#e0b86e] shrink-0">
                          #{entry.rank}
                        </span>
                        <span className="w-3.5 flex items-center justify-center shrink-0">
                          {entry.rankDelta > 0 ? (
                            <ArrowUpRight className="w-2.5 h-2.5 text-emerald-400" />
                          ) : entry.rankDelta < 0 ? (
                            <ArrowDownRight className="w-2.5 h-2.5 text-rose-400" />
                          ) : (
                            <Minus className="w-2.5 h-2.5 text-[#6e6250]" />
                          )}
                        </span>
                        <NationFlagCanvasBadge
                          nationId={entry.nationId}
                          flagCode={entry.flagCode}
                          color={entry.color}
                          className="w-4 h-3 rounded-xs border border-black/50 shrink-0"
                        />
                        <span className={`text-[10px] font-bold truncate ${isPlayer ? 'text-amber-200' : 'text-[#f3ead7]'}`}>
                          {entry.nationName}
                        </span>
                      </div>
                      <span className="font-mono-num text-[10px] font-bold text-[#e0b86e] shrink-0">
                        {entry.score.toLocaleString('tr-TR')}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Editorial Square Cards for World & Neighbor Developments (incl. Bulk Constructions!) */}
            {newsTiles.slice(0, 9).map((tile) => {
              const targetNation = tile.nationId ? nations[tile.nationId] : undefined;
              const isWorld = tile.scope === 'DÜNYA';
              return (
                <article
                  key={tile.id}
                  data-testid={`newspaper-tile-${tile.id}`}
                  className="rounded-xl bg-[#1b150f] border border-[#caa15a]/30 hover:border-[#e0b86e]/60 p-2.5 [@media(max-height:540px)_and_(orientation:landscape)]:p-2 flex flex-col justify-between gap-1.5 min-h-[132px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[104px] transition-colors"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 px-1.5 py-[1px] rounded text-[9px] font-extrabold tracking-wide uppercase ${
                          isWorld
                            ? 'bg-[#caa15a]/18 text-[#f0cf88] border border-[#caa15a]/35'
                            : 'bg-sky-950/70 text-sky-200 border border-sky-400/35'
                        }`}
                      >
                        {tile.category === 'SUPERPOWER' && <Crown className="w-2.5 h-2.5" />}
                        {(tile.category === 'WORLD_WAR' || tile.category === 'MILITARY_BUILDUP') && (
                          <Flame className="w-2.5 h-2.5 text-rose-400" />
                        )}
                        {(tile.category === 'CONQUEST' || tile.category === 'BORDER_WAR') && (
                          <Swords className="w-2.5 h-2.5 text-orange-300" />
                        )}
                        {tile.category === 'THREAT_AE' && (
                          <ShieldAlert className="w-2.5 h-2.5 text-amber-400" />
                        )}
                        {tile.category === 'ALLIANCE' && (
                          <Handshake className="w-2.5 h-2.5 text-emerald-400" />
                        )}
                        {(tile.category === 'ECONOMY' || tile.category === 'PROSPERITY') && (
                          <TrendingUp className="w-2.5 h-2.5 text-emerald-400" />
                        )}
                        <span>{tile.scope}</span>
                      </span>
                      {targetNation && (
                        <NationFlagCanvasBadge
                          nationId={targetNation.id}
                          flagCode={targetNation.flagCode}
                          color={targetNation.color}
                          className="w-5 h-3.5 rounded-xs border border-black/50 shrink-0"
                        />
                      )}
                    </div>

                    <h3 className="font-display text-[11.5px] [@media(max-height:540px)_and_(orientation:landscape)]:text-[10.5px] font-bold text-[#faf3e3] leading-snug line-clamp-2">
                      {tile.title}
                    </h3>
                    <p className="text-[10.5px] [@media(max-height:540px)_and_(orientation:landscape)]:text-[9.5px] text-[#d3c5ad] leading-snug line-clamp-4">
                      {tile.body}
                    </p>
                  </div>

                  {targetNation && targetNation.id !== playerNationId && (
                    <div className="pt-1 border-t border-[#caa15a]/15 flex items-center justify-between gap-1">
                      <span className="text-[9.5px] font-mono-num text-[#a89b84] truncate">
                        {formatTroopsShort(
                          edition.topPowers.find((p) => p.nationId === targetNation.id)?.army || 0
                        ) !== '0'
                          ? `⚔ ${formatTroopsShort(
                              edition.topPowers.find((p) => p.nationId === targetNation.id)?.army || 0
                            )}`
                          : targetNation.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleInspect(targetNation.id)}
                        className="text-[10px] font-bold text-[#e0b86e] hover:underline cursor-pointer shrink-0"
                      >
                        İncele →
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
