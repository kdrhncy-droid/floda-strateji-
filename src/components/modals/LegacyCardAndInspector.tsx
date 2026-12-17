import React, { useRef } from 'react';
import { HelpCircle, Minus, Plus, X } from 'lucide-react';
import { AoH3GlyphSvg } from '../illustrations/AoH3Illustrations';
import { useLongPress } from '../common/EconomySourcesPopover';
import { useAccessibleDialog } from '../../hooks/useAccessibleDialog';
import { LEGACY_PROS_CONS_MAP } from '../../engine/legacyProsConsMetadata';
import type {
  CivilizationLegacyDefinition,
  CivilizationLegacyId,
} from '../../types/game';
import { sound } from '../../utils/soundEngine';

export interface LegacyCardTileProps {
  legacy: CivilizationLegacyDefinition;
  currentTier: number;
  availableLegacy: number;
  isSelected: boolean;
  isSpotlight: boolean;
  cardArt: { src: string; objectPosition: string };
  fallbackGradient: string;
  imgFailed: boolean;
  onImageError: (id: CivilizationLegacyId) => void;
  onSelect: (id: CivilizationLegacyId) => void;
  onOpenDetail: (id: CivilizationLegacyId) => void;
  onUnlock: (id: CivilizationLegacyId) => void;
}

export const LegacyCardTile: React.FC<LegacyCardTileProps> = ({
  legacy,
  currentTier,
  availableLegacy,
  isSelected,
  isSpotlight,
  cardArt,
  fallbackGradient,
  imgFailed,
  onImageError,
  onSelect,
  onOpenDetail,
  onUnlock,
}) => {
  const isUnlocked = currentTier >= 1;
  const isMaxed = currentTier >= legacy.maxTier;
  const nextCost = isMaxed ? 0 : legacy.tierCosts[currentTier];
  const canAfford = !isMaxed && availableLegacy >= nextCost;

  const {
    onPointerDown,
    onPointerUp,
    onPointerLeave,
    onPointerCancel,
    consumeLongPressFlag,
  } = useLongPress(() => {
    sound.playClick();
    onSelect(legacy.id);
    onOpenDetail(legacy.id);
  }, 260);

  return (
    <div
      data-testid={`legacy-slice-${legacy.id}`}
      className={`flex flex-col rounded-lg overflow-hidden border bg-[#16110c] transition-all ${
        isSelected
          ? 'border-[#e8c277] ring-1 ring-[#e8c277]/80 shadow-[0_0_12px_rgba(232,194,119,0.22)]'
          : isSpotlight
          ? 'border-[#e0b86e]/80 ring-1 ring-emerald-400/45 shadow-[0_0_10px_rgba(224,184,110,0.18)]'
          : 'border-[#33291e] hover:border-[#caa15a]/55'
      }`}
    >
      <button
        type="button"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerLeave}
        onPointerCancel={onPointerCancel}
        onClick={() => {
          if (consumeLongPressFlag()) return;
          sound.playClick();
          onSelect(legacy.id);
        }}
        title="Seçmek için tıkla · Artı/eksi açıklaması için basılı tut"
        aria-label={`${legacy.name} seç veya açıklama için basılı tut`}
        className="group relative w-full text-left cursor-pointer focus:outline-none flex flex-col flex-1 select-none"
      >
        <div className="relative w-full aspect-[16/9] min-h-[92px] sm:min-h-[108px] [@media(max-height:540px)]:min-h-[84px] overflow-hidden bg-[#120e0a]">
          {!imgFailed ? (
            <img
              src={cardArt.src}
              alt={`${legacy.name} yağlı boya sahnesi`}
              referrerPolicy="no-referrer"
              onError={() => onImageError(legacy.id)}
              draggable={false}
              style={{ objectPosition: cardArt.objectPosition }}
              className={`w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03] ${
                isUnlocked
                  ? 'brightness-105 contrast-105 saturate-105'
                  : 'brightness-[0.86] saturate-[0.82] group-hover:brightness-100'
              }`}
            />
          ) : (
            <div
              className={`w-full h-full bg-gradient-to-br ${fallbackGradient}`}
            />
          )}

          <div className="absolute inset-0 bg-gradient-to-t from-[#120e0a]/65 via-transparent to-black/25 pointer-events-none" />

          <div className="absolute top-1.5 inset-x-1.5 flex items-center justify-between gap-1 z-10 pointer-events-none">
            <div className="flex items-center gap-0.5 px-1 py-0.5 rounded bg-black/55 backdrop-blur-[1px]">
              {[1, 2, 3, 4, 5].map((pip) => {
                const pipLit = pip <= currentTier;
                return (
                  <span
                    key={pip}
                    className={`w-2 [@media(max-height:540px)]:w-1.5 h-1.5 [@media(max-height:540px)]:h-1 rounded-[2px] border ${
                      pipLit
                        ? 'bg-[#e8c277] border-[#faf2e0] shadow-[0_0_5px_rgba(232,194,119,0.7)]'
                        : 'bg-black/60 border-[#caa15a]/40'
                    }`}
                  />
                );
              })}
            </div>
            <div className="flex items-center gap-1">
              {isSpotlight && (
                <span
                  data-testid="legacy-spotlight-badge"
                  className={`px-1 py-0.5 rounded text-[8.5px] font-extrabold leading-none border ${
                    canAfford
                      ? 'bg-emerald-950/90 border-emerald-400/70 text-emerald-300'
                      : 'bg-[#2a1f10]/95 border-[#e8c277]/70 text-[#e8c277]'
                  }`}
                >
                  {canAfford ? 'Açılabilir' : 'En Yakın'}
                </span>
              )}
              <span
                className={`px-1.5 py-0.5 rounded font-mono-num text-[9.5px] [@media(max-height:540px)]:text-[8.5px] font-extrabold leading-none ${
                  isMaxed
                    ? 'bg-emerald-950/90 border border-emerald-400/50 text-emerald-300'
                    : isUnlocked
                    ? 'bg-[#2a2013]/90 border border-[#e0b86e]/60 text-[#e0b86e]'
                    : 'bg-black/75 border border-[#caa15a]/30 text-[#d8cbb5]'
                }`}
              >
                Sv.{currentTier}/{legacy.maxTier}
              </span>
            </div>
          </div>
        </div>

        <div className="px-2 [@media(max-height:540px)]:px-1.5 py-1.5 [@media(max-height:540px)]:py-1 bg-[#16110c] border-t border-[#caa15a]/20 flex-1 flex flex-col justify-center">
          <h3 className="font-display font-bold text-[11.5px] sm:text-xs [@media(max-height:540px)]:text-[10.5px] text-[#faf2e0] leading-snug line-clamp-1">
            {legacy.name}
          </h3>
          <p
            className={`text-[10px] [@media(max-height:540px)]:text-[9px] font-semibold leading-snug line-clamp-1 mt-0.5 ${
              isUnlocked ? 'text-emerald-300' : 'text-[#cabca4]'
            }`}
          >
            {
              legacy.tierSummaries[
                Math.max(
                  0,
                  Math.min(
                    legacy.maxTier - 1,
                    currentTier > 0 ? currentTier - 1 : 0
                  )
                )
              ]
            }
          </p>
        </div>
      </button>

      <div className="px-1.5 [@media(max-height:540px)]:px-1 py-1.5 [@media(max-height:540px)]:py-1 bg-[#120e0a] border-t border-[#caa15a]/15 flex items-center gap-1">
        <button
          type="button"
          data-testid={`fullscreen-legacy-unlock-${legacy.id}`}
          disabled={isMaxed || !canAfford}
          onClick={() => {
            if (isMaxed || !canAfford) return;
            sound.playClick();
            onSelect(legacy.id);
            onUnlock(legacy.id);
          }}
          className={`flex-1 min-w-0 min-h-[28px] [@media(max-height:540px)]:min-h-[24px] px-2 [@media(max-height:540px)]:px-1.5 py-1 [@media(max-height:540px)]:py-0.5 rounded-md text-[10.5px] [@media(max-height:540px)]:text-[9px] font-extrabold font-mono-num flex items-center justify-center gap-1 transition-colors ${
            isMaxed
              ? 'bg-[#1d1812] text-emerald-300 border border-emerald-500/30 cursor-default'
              : canAfford
              ? 'bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-105 text-[#14100c] shadow cursor-pointer'
              : 'bg-[#19140f] text-[#8f8370] border border-[#3a3126] cursor-not-allowed'
          }`}
        >
          {isMaxed ? (
            <>
              <AoH3GlyphSvg
                name="check"
                className="w-3 h-3 shrink-0"
              />
              <span className="truncate">Tamamlandı</span>
            </>
          ) : canAfford ? (
            <>
              <AoH3GlyphSvg
                name="star"
                className="w-3 h-3 shrink-0"
              />
              <span className="truncate">
                Sv.{currentTier + 1} · {nextCost}M
              </span>
            </>
          ) : (
            <>
              <AoH3GlyphSvg
                name="lock"
                className="w-3 h-3 shrink-0"
              />
              <span className="truncate">{nextCost} Miras</span>
            </>
          )}
        </button>

        <button
          type="button"
          data-testid={`legacy-info-${legacy.id}`}
          onClick={() => {
            sound.playClick();
            onSelect(legacy.id);
            onOpenDetail(legacy.id);
          }}
          title="Artıları, eksileri ve kademe detaylarını gör"
          aria-label={`${legacy.name} artıları ve eksileri`}
          className="min-h-[28px] [@media(max-height:540px)]:min-h-[24px] w-7 shrink-0 rounded-md bg-[#1d1711] hover:bg-[#2a2117] border border-[#4a3d2d] text-[#d9bc82] hover:text-[#faf2e0] flex items-center justify-center cursor-pointer transition-colors"
        >
          <HelpCircle className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

interface LegacyDetailInspectorModalProps {
  legacy: CivilizationLegacyDefinition | null;
  branchTitle: string;
  branchIcon: React.ReactNode;
  artwork: { src: string; objectPosition: string };
  currentTier: number;
  availableLegacy: number;
  onClose: () => void;
  onUnlock: (id: CivilizationLegacyId) => void;
}

export const LegacyDetailInspectorModal: React.FC<
  LegacyDetailInspectorModalProps
> = ({
  legacy,
  branchTitle,
  branchIcon,
  artwork,
  currentTier,
  availableLegacy,
  onClose,
  onUnlock,
}) => {
  const dialogRef = useAccessibleDialog(Boolean(legacy), onClose);
  const backdropPressedRef = useRef(false);

  if (!legacy) return null;

  const meta = LEGACY_PROS_CONS_MAP[legacy.id];
  const isMaxed = currentTier >= legacy.maxTier;
  const nextCost = isMaxed ? 0 : legacy.tierCosts[currentTier];
  const canAfford = !isMaxed && availableLegacy >= nextCost;

  return (
    <div
      data-testid="legacy-detail-modal"
      className="fixed inset-0 z-[72] bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
      onPointerDown={(e) => {
        backdropPressedRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (backdropPressedRef.current && e.target === e.currentTarget) {
          onClose();
        }
        backdropPressedRef.current = false;
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        aria-labelledby="legacy-detail-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[88dvh] rounded-2xl bg-[#14100c] border border-[#caa15a]/65 shadow-2xl text-[#f3ead7] flex flex-col overflow-hidden focus:outline-none"
      >
        <div className="relative h-36 sm:h-44 shrink-0 overflow-hidden bg-[#0e0b08] border-b border-[#caa15a]/35">
          <img
            src={artwork.src}
            alt={legacy.name}
            style={{ objectPosition: artwork.objectPosition }}
            className="w-full h-full object-cover brightness-90"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#14100c] via-[#14100c]/45 to-black/30" />
          <button
            type="button"
            data-testid="legacy-detail-close-btn"
            onClick={() => {
              sound.playClick();
              onClose();
            }}
            aria-label="Miras açıklamasını kapat"
            className="absolute top-3 right-3 w-8 h-8 rounded-lg bg-[#14100c]/90 hover:bg-[#261d14] border border-[#caa15a]/45 text-[#e6d5b8] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#e0b86e] mb-0.5">
                {branchIcon}
                <span>{branchTitle}</span>
              </div>
              <h2
                id="legacy-detail-title"
                className="font-display font-bold text-lg sm:text-xl text-[#faf2e0]"
              >
                {legacy.name}
              </h2>
            </div>
            <span className="px-2.5 py-1 rounded-md bg-[#1d160f]/95 border border-[#caa15a]/55 font-mono-num text-xs font-extrabold text-[#e8c277] shrink-0">
              Sv. {currentTier}/{legacy.maxTier}
            </span>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-3">
          <p className="text-xs sm:text-sm text-[#e6dac3] leading-relaxed">
            {legacy.description}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="rounded-xl bg-emerald-950/25 border border-emerald-500/35 p-3 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-300">
                <Plus className="w-3.5 h-3.5" />
                <span>Artıları</span>
              </div>
              <ul className="space-y-1.5 text-[11.5px] text-emerald-100/90 leading-snug">
                {meta.pros.map((line, i) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <span className="text-emerald-400 font-bold shrink-0">+</span>
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl bg-rose-950/25 border border-rose-500/35 p-3 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-rose-300">
                <Minus className="w-3.5 h-3.5" />
                <span>Eksileri &amp; Bedeli</span>
              </div>
              <ul className="space-y-1.5 text-[11.5px] text-rose-100/90 leading-snug">
                {meta.cons.map((line, i) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <span className="text-rose-400 font-bold shrink-0">-</span>
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="rounded-lg bg-[#1b150f] border border-[#caa15a]/25 px-3 py-2 text-[11.5px] text-[#d9c7a6]">
            <strong className="text-[#e8c277]">Stratejik Not: </strong>
            {meta.strategicNote}
          </div>

          <div className="space-y-1.5">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#bba98a]">
              Tüm Kademeler
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 font-mono-num text-[11px]">
              {legacy.tierSummaries.map((sum, idx) => {
                const unlocked = idx < currentTier;
                const isNext = idx === currentTier && !isMaxed;
                return (
                  <div
                    key={idx}
                    className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 ${
                      unlocked
                        ? 'bg-emerald-950/45 border-emerald-500/40 text-emerald-200 font-bold'
                        : isNext
                        ? 'bg-[#211a12] border-[#caa15a]/55 text-[#faf2e0]'
                        : 'bg-[#100d0a] border-[#2e261d] text-[#9b8e7a]'
                    }`}
                  >
                    <span>
                      Sv.{idx + 1}: {sum}
                    </span>
                    <span className="shrink-0 font-bold text-[#e0b86e]">
                      {legacy.tierCosts[idx]}M
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="px-4 py-3 bg-[#100d09] border-t border-[#caa15a]/30 flex items-center justify-between gap-2 shrink-0">
          <span className="text-xs font-mono-num text-[#cbbca3]">
            Mevcut Miras:{' '}
            <strong className="text-[#e8c277]">
              {availableLegacy.toFixed(1)}
            </strong>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                onClose();
              }}
              className="px-3 py-1.5 rounded-lg bg-[#1d1712] hover:bg-[#2a2119] border border-[#4a3e30] text-xs font-bold text-[#e6d5b8] cursor-pointer"
            >
              Kapat
            </button>
            <button
              type="button"
              data-testid="legacy-detail-unlock-btn"
              disabled={isMaxed || !canAfford}
              onClick={() => {
                if (isMaxed || !canAfford) return;
                sound.playClick();
                onUnlock(legacy.id);
              }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition-colors ${
                isMaxed
                  ? 'bg-[#201b15] text-emerald-300 border border-emerald-500/25 cursor-default'
                  : canAfford
                  ? 'bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-105 text-[#14100c] cursor-pointer'
                  : 'bg-[#1d1712] text-[#8f8370] border border-[#3a3126] cursor-not-allowed'
              }`}
            >
              {isMaxed
                ? 'Azami Seviye'
                : `Kademe ${currentTier + 1} Aç · ${nextCost} Miras`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
