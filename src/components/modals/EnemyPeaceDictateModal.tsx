import React from 'react';
import {
  EnemyPeaceDictateOffer,
  GameModeId,
  Nation,
  Territory,
} from '../../types/game';
import { NationFlagCanvasBadge } from '../../map/nationFlagRenderer';
import {
  cleanNationName,
  cleanProvinceName,
} from '../../utils/formatters';
import {
  ensureNationRulerState,
  formatRulerFullTitle,
} from '../../engine/dynastyAndSuccessionEngine';
import { getRulerPortraitAsset } from '../common/rulerPortraitArtwork';
import { AoH3GlyphSvg } from '../illustrations/AoH3Illustrations';
import { AoH3PaintedEmblem } from '../common/AoH3PaintedEmblem';
import { sound } from '../../utils/soundEngine';

interface EnemyPeaceDictateModalProps {
  offer: EnemyPeaceDictateOffer;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  gameMode: GameModeId;
  tick: number;
  onAccept: () => void;
}

export const EnemyPeaceDictateModal: React.FC<EnemyPeaceDictateModalProps> = ({
  offer,
  nations,
  territories,
  gameMode,
  tick,
  onAccept,
}) => {
  const winnerRaw = nations[offer.winnerNationId];
  const winner = winnerRaw
    ? ensureNationRulerState(winnerRaw, gameMode, tick)
    : null;
  const winnerName = cleanNationName(winner?.name || offer.winnerNationId);
  const portraitAsset =
    winner && winner.ruler
      ? getRulerPortraitAsset({
          nationId: winner.id,
          dynastyName: winner.ruler.dynastyName,
          rulerName: winner.ruler.name,
          rulerTitle: winner.ruler.title,
          isElected: winner.ruler.isElected,
          primaryCulture: winner.primaryCulture,
          stateReligion: winner.stateReligion,
          ideology: winner.ideology,
          gameMode,
        })
      : null;

  const isFullAnnexation = offer.playerRemainingProvincesAfter <= 0;
  const annexedNames = offer.annexedTerritoryIds.map((id: string) =>
    cleanProvinceName(territories[id]?.name || id)
  );

  return (
    <div
      data-testid="enemy-peace-dictate-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="enemy-peace-dictate-title"
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4"
    >
      <div className="w-full max-w-lg rounded-2xl bg-[#130f0b] border border-[#caa15a]/70 shadow-[0_24px_64px_rgba(0,0,0,0.85)] overflow-hidden flex flex-col max-h-[90dvh]">
        {/* Header Bar */}
        <div className="px-4 py-3 bg-gradient-to-r from-[#4b1818] via-[#2a1110] to-[#1a120d] border-b border-[#caa15a]/50 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <AoH3PaintedEmblem
              id="war"
              size="sm"
              fallback={<AoH3GlyphSvg name="alert" className="w-5 h-5 text-rose-400 shrink-0" />}
            />
            <h2
              id="enemy-peace-dictate-title"
              className="font-display text-sm sm:text-base font-extrabold text-[#faf3e3] truncate"
            >
              Yenilgi — Barış Antlaşması Dayatması
            </h2>
          </div>
          <span className="px-2 py-0.5 rounded bg-rose-950/80 border border-rose-500/60 font-mono-num text-[10px] font-extrabold text-rose-200 shrink-0">
            Savaş Skoru -100%
          </span>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3.5 overflow-y-auto">
          {/* Victor Identity + Oil Painting Ruler Portrait */}
          <div className="flex items-center gap-3 p-3 rounded-xl bg-[#1b1510] border border-[#caa15a]/35">
            {portraitAsset && (
              <div className="w-16 h-20 rounded-lg overflow-hidden border border-[#caa15a]/70 bg-[#0f0c09] shrink-0 shadow-md">
                <img
                  src={portraitAsset.src}
                  alt={winnerName}
                  style={{ objectPosition: portraitAsset.objectPosition }}
                  className={`w-full h-full object-cover ${
                    portraitAsset.imageClassName || ''
                  }`}
                />
              </div>
            )}
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-2 min-w-0">
                {winner && (
                  <NationFlagCanvasBadge
                    nationId={winner.id}
                    flagCode={winner.flagCode}
                    color={winner.color}
                    width={28}
                    height={18}
                  />
                )}
                <span className="font-display text-sm sm:text-base font-extrabold text-[#faf3e3] truncate">
                  {winnerName}
                </span>
              </div>
              {winner?.ruler && (
                <div className="text-[11px] font-semibold text-[#e0b86e] truncate">
                  {formatRulerFullTitle(winner.ruler)}
                </div>
              )}
              <div className="text-[11px] text-[#c7b9a2] truncate">
                {offer.warName}
              </div>
            </div>
          </div>

          {/* Terms Breakdown */}
          <div className="space-y-2.5">
            {offer.isCoalitionLiberation && (
              <div
                data-testid="coalition-liberation-banner"
                className="rounded-xl bg-amber-950/55 border border-amber-400/50 p-3 space-y-1.5"
              >
                <div className="text-xs font-extrabold text-amber-200">
                  Koalisyon Dayatması: Eski Sınırlarına Döndürülme
                </div>
                <p className="text-[11px] text-amber-100/90 leading-snug">
                  Koalisyon savaşını kaybettiğiniz için fethettiğiniz ülkeler bağımsızlığına kavuşacak ve devletiniz anavatan sınırlarına döndürülecektir.
                </p>
                {offer.liberatedNationNames && offer.liberatedNationNames.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {offer.liberatedNationNames.map((natName) => (
                      <span
                        key={natName}
                        className="px-2 py-0.5 rounded bg-amber-900/70 border border-amber-400/50 text-[10px] font-bold text-amber-100"
                      >
                        Kurtarılan: {natName}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="rounded-xl bg-[#19140e] border border-[#caa15a]/30 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#f3ead7]">
                <span className="inline-flex items-center gap-1.5">
                  <AoH3GlyphSvg
                    name="flag"
                    className="w-3.5 h-3.5 text-rose-400 shrink-0"
                  />
                  <span>
                    {offer.isCoalitionLiberation
                      ? 'Eski Sahiplerine İade Edilecek Fetihler'
                      : isFullAnnexation
                      ? 'Tam İlhak (Tüm Eyaletler)'
                      : 'Devredilecek Eyaletler'}
                  </span>
                </span>
                <span className="font-mono-num text-rose-300 font-extrabold">
                  {annexedNames.length} Eyalet
                </span>
              </div>
              {annexedNames.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pr-0.5">
                  {annexedNames.map((name: string, idx: number) => (
                    <span
                      key={`${name}_${idx}`}
                      className="px-2 py-0.5 rounded-md bg-rose-950/65 border border-rose-500/45 text-[11px] font-semibold text-rose-100"
                    >
                      {name}
                    </span>
                  ))}
                </div>
              ) : (
                <div className="text-[11px] text-[#b8a990]">
                  Toprak kaybı yok (tazminat / statü düzenlemesi).
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-[#19140e] border border-[#caa15a]/30 p-2.5 flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[#c7b9a2] inline-flex items-center gap-1.5">
                  <AoH3GlyphSvg
                    name="gold"
                    className="w-3.5 h-3.5 text-[#e0b86e] shrink-0"
                  />
                  <span>Savaş Tazminatı</span>
                </span>
                <span className="font-mono-num text-xs font-extrabold text-rose-300">
                  -{offer.goldReparations.toLocaleString('tr-TR')} Altın
                </span>
              </div>

              <div className="rounded-xl bg-[#19140e] border border-[#caa15a]/30 p-2.5 flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[#c7b9a2] inline-flex items-center gap-1.5">
                  {isFullAnnexation ? (
                    <AoH3GlyphSvg name="revolt" className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  ) : (
                    <AoH3GlyphSvg name="crown" className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
                  )}
                  <span>Devlet Statüsü</span>
                </span>
                <span
                  className={`text-[11px] font-extrabold ${
                    isFullAnnexation
                      ? 'text-rose-400'
                      : offer.vassalizePlayer
                      ? 'text-amber-300'
                      : 'text-emerald-400'
                  }`}
                >
                  {isFullAnnexation
                    ? 'Yıkılış'
                    : offer.vassalizePlayer
                    ? 'Vasallık'
                    : 'Bağımsız'}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            data-testid="accept-enemy-peace-dictate-btn"
            onClick={() => {
              sound.playTreaty();
              onAccept();
            }}
            className="w-full min-h-[44px] rounded-xl bg-gradient-to-b from-[#d9ae62] to-[#ad7f37] hover:brightness-110 border border-[#f5dfa9] text-[#14100c] font-display font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg cursor-pointer transition-all"
          >
            <AoH3GlyphSvg name="handshake" className="w-4 h-4 shrink-0" />
            <span>Antlaşmayı İmzala (Şartları Kabul Et)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
