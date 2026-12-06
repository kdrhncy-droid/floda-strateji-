import React from 'react';
import { Plus } from 'lucide-react';
import type { TechAdvantageDefinition } from '../../../types/game';
import type { TechArtworkAsset } from '../techArtwork';
import { AoH3GlyphSvg } from '../../illustrations/AoH3Illustrations';
import {
  getTierEmeraldBonusLabel,
  TECH_FAMILY_ACCENTS,
} from './techAdvantageVisuals';

export interface TechAdvantageCardProps {
  adv: TechAdvantageDefinition;
  currentTier: number;
  /** Kademe başına seçilmiş görsel (eski 5'li galerinin yerini tek amblem aldı) */
  tierArtworks: TechArtworkAsset[];
  canUpgrade: boolean;
  availablePoints: number;
  isInfoOpen: boolean;
  onToggleInfo: () => void;
  onUpgrade?: () => void;
  Icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
}

/**
 * Tek medeniyet avantajı kartı — v1.7.12 görsel yenilemesi.
 *
 * Yapı: solda büyük kademe amblemi, ortada ad + güncel/sıradaki kazanç,
 * altta 5 kademelik ray, sağda tek dokunuşluk yükseltme düğmesi.
 * Eski tasarımdaki 5 küçük fotoğraf yerine ray kullanıldığı için hem okunur
 * hem de kademe ilerlemesi tek bakışta anlaşılır.
 */
export const TechAdvantageCard: React.FC<TechAdvantageCardProps> = ({
  adv,
  currentTier,
  tierArtworks,
  canUpgrade,
  availablePoints,
  isInfoOpen,
  onToggleInfo,
  onUpgrade,
  Icon,
}) => {
  const accent = TECH_FAMILY_ACCENTS[adv.category] ?? TECH_FAMILY_ACCENTS.ECONOMY;
  const isMaxed = currentTier >= adv.maxTier;
  const emblemArt =
    tierArtworks[Math.max(0, Math.min(tierArtworks.length - 1, currentTier - 1))] ??
    tierArtworks[0];
  const nextArt =
    tierArtworks[Math.min(tierArtworks.length - 1, currentTier)] ?? emblemArt;
  const currentLabel = currentTier > 0 ? getTierEmeraldBonusLabel(adv.id, currentTier) : null;
  const nextLabel = isMaxed ? null : getTierEmeraldBonusLabel(adv.id, currentTier + 1);

  return (
    <article
      data-testid={`tech-advantage-card-${adv.id}`}
      className="relative overflow-hidden rounded-xl border bg-[#120e0a] transition-colors"
      style={{ borderColor: accent.border }}
    >
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 w-[3px]"
        style={{ background: `linear-gradient(180deg, ${accent.fill} 0%, transparent 100%)` }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background: `linear-gradient(100deg, ${accent.wash} 0%, rgba(0,0,0,0) 58%)`,
        }}
      />

      <div className="relative flex items-stretch gap-2.5 p-2">
        {/* Kademe amblemi: açık kademenin resmi; henüz açılmamışsa sıradaki soluk */}
        <div
          className="relative h-[58px] w-[58px] shrink-0 overflow-hidden rounded-lg ring-1"
          style={{ background: (currentTier > 0 ? emblemArt : nextArt).fallbackGradient, boxShadow: `inset 0 0 0 1px ${accent.border}` }}
        >
          <img
            src={(currentTier > 0 ? emblemArt : nextArt).src}
            alt={`${adv.name} kademe ${Math.max(1, currentTier)}`}
            loading="eager"
            decoding="sync"
            draggable={false}
            referrerPolicy="no-referrer"
            style={{ objectPosition: (currentTier > 0 ? emblemArt : nextArt).objectPosition }}
            className={`h-full w-full object-cover transition-all ${
              currentTier > 0 ? 'brightness-110' : 'opacity-40 grayscale'
            }`}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent" />
          <span className="absolute inset-x-0 bottom-0.5 text-center font-mono-num text-[9.5px] font-black tracking-tight text-[#f3ead7]">
            {currentTier}/{adv.maxTier}
          </span>
          {currentTier === 0 && (
            <span className="absolute left-1 top-1 rounded bg-black/55 p-0.5 text-[#d9cbb4]">
              <AoH3GlyphSvg name="lock" className="h-2.5 w-2.5" />
            </span>
          )}
          {isMaxed && (
            <span
              className="absolute right-1 top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full shadow"
              style={{ background: accent.fill, color: '#14100c' }}
            >
              <AoH3GlyphSvg name="check" className="h-2.5 w-2.5" />
            </span>
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col justify-between gap-1">
          <div className="flex items-start justify-between gap-1.5">
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <Icon className="h-3 w-3 shrink-0" style={{ color: accent.fill }} />
                <h4 className="truncate font-display text-[12px] font-bold leading-tight text-[#f7efdd]">
                  {adv.name}
                </h4>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[10px] leading-tight">
                {currentLabel ? (
                  <span className="font-mono-num font-bold text-emerald-400">
                    {currentLabel}
                  </span>
                ) : (
                  <span className="text-[#8c7f6a]">Kilitli</span>
                )}
                {nextLabel && (
                  <span className="font-mono-num text-[9.5px] text-[#8f8271]">
                    sonraki <span className="text-amber-300">{nextLabel}</span>
                  </span>
                )}
              </div>
            </div>

            <button
              type="button"
              aria-label={`${adv.name} bilgisi`}
              aria-expanded={isInfoOpen}
              title={`${adv.description} (${adv.perTierSummary})`}
              onClick={onToggleInfo}
              className={`flex h-8 w-8 [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition-colors ${
                isInfoOpen
                  ? 'border-[#e0b86e] bg-[#caa15a]/25 text-[#faf3e3]'
                  : 'border-[#caa15a]/35 bg-[#0f0c09] text-[#c7b9a2] hover:text-[#e0b86e]'
              }`}
            >
              <AoH3GlyphSvg name="book" className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* 5 kademelik ray + tek dokunuşluk yükseltme */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1" role="img" aria-label={`${adv.name}: ${currentTier}/${adv.maxTier} kademe`}>
              {Array.from({ length: adv.maxTier }).map((_, idx) => {
                const tierNum = idx + 1;
                const unlocked = tierNum <= currentTier;
                const isNext = tierNum === currentTier + 1;
                return (
                  <span
                    key={tierNum}
                    data-testid={`advantage-tile-${adv.id}-${tierNum}`}
                    title={`Kademe ${tierNum} · ${getTierEmeraldBonusLabel(adv.id, tierNum)}`}
                    className={`h-2.5 w-2.5 rotate-45 rounded-[2px] border transition-all ${
                      unlocked
                        ? 'border-transparent shadow-[0_0_4px_rgba(224,184,110,0.35)]'
                        : isNext
                        ? 'border-amber-300 bg-amber-400/25 shadow-[0_0_7px_rgba(251,191,36,0.45)]'
                        : 'border-[#3a2f22] bg-[#0d0a07]'
                    }`}
                    style={unlocked ? { background: accent.fill } : undefined}
                  />
                );
              })}
            </div>

            {canUpgrade ? (
              <button
                type="button"
                data-testid={`upgrade-advantage-btn-${adv.id}`}
                onClick={onUpgrade}
                title={`Kademe ${currentTier + 1} yükselt · 1 puan · ${nextLabel}`}
                className="flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-amber-300/70 pl-0.5 pr-1.5 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wide text-[#1b1409] shadow-[0_0_10px_rgba(251,191,36,0.35)] transition-transform hover:scale-[1.04] active:scale-95"
                style={{ background: 'linear-gradient(180deg, #f8dc9a 0%, #b8860b 100%)' }}
              >
                {/* Satın alınacak kademenin görseli: sanat ilerlemesi kaybolmasın */}
                <img
                  src={nextArt.src}
                  alt=""
                  aria-hidden
                  draggable={false}
                  referrerPolicy="no-referrer"
                  style={{ objectPosition: nextArt.objectPosition }}
                  className="h-4 w-4 rounded-sm object-cover ring-1 ring-black/40"
                />
                <Plus className="h-2.5 w-2.5 stroke-[3]" />
                1 Puan
              </button>
            ) : isMaxed ? (
              <div
                data-testid={`upgrade-advantage-btn-${adv.id}`}
                className="shrink-0 font-mono-num text-[9.5px] font-bold uppercase tracking-wide text-amber-300"
              >
                Azami
              </div>
            ) : (
              <span className="shrink-0 font-mono-num text-[9.5px] text-[#7d7261]">
                {availablePoints > 0 ? 'Kilidi açık' : 'Puan yok'}
              </span>
            )}
          </div>
        </div>
      </div>

      {isInfoOpen && (
        <p className="relative border-t border-[#caa15a]/20 bg-[#0b0806] px-3 py-2 text-xs leading-relaxed text-[#e6dcc9]">
          {adv.description}{' '}
          <strong className="font-mono-num" style={{ color: accent.text }}>
            ({adv.perTierSummary})
          </strong>
        </p>
      )}
    </article>
  );
};
