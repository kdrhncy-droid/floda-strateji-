import React from 'react';
import { AoH3GlyphName, AoH3GlyphSvg } from '../illustrations/AoH3Illustrations';

function inferEffectGlyph(token: string): AoH3GlyphName {
  const lower = token.toLocaleLowerCase('tr-TR');
  if (lower.includes('bilim') || lower.includes('araştırma') || lower.includes('tek') || lower.includes('tavan')) {
    return 'science';
  }
  if (lower.includes('vergi') || lower.includes('altın') || lower.includes('gelir') || lower.includes('üretim') || lower.includes('ticaret') || lower.includes('gsy')) {
    return 'gold';
  }
  if (lower.includes('savunma') || lower.includes('kuşatma') || lower.includes('zırh') || lower.includes('garnizon')) {
    return 'shield';
  }
  if (lower.includes('taarruz') || lower.includes('saldırı') || lower.includes('ordu') || lower.includes('moral') || lower.includes('disiplin')) {
    return 'sword';
  }
  if (lower.includes('donanma') || lower.includes('deniz') || lower.includes('boğaz') || lower.includes('gemi')) {
    return 'anchor';
  }
  if (lower.includes('nüfus') || lower.includes('insan') || lower.includes('asimil') || lower.includes('büyüme')) {
    return 'users';
  }
  if (lower.includes('istikrar') || lower.includes('huzur') || lower.includes('diplomasi')) {
    return 'scale';
  }
  if (lower.includes('enerji') || lower.includes('hız') || lower.includes('şantiye')) {
    return 'bolt';
  }
  if (lower.includes('miras') || lower.includes('prestij')) {
    return 'crown';
  }
  return 'star';
}

export const VisualEffectStrip: React.FC<{
  summary: string;
  className?: string;
  showIcons?: boolean;
  stacked?: boolean;
}> = ({ summary, className = '', showIcons = true, stacked = false }) => {
  const tokens = summary
    .split(/[·,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (tokens.length === 0) return null;

  return (
    <div
      className={
        stacked
          ? `flex flex-col items-start gap-0.5 ${className}`
          : `flex flex-wrap items-center gap-x-2.5 gap-y-1 ${className}`
      }
    >
      {tokens.map((tok, idx) => {
        const isNegative =
          /(?:^|\s)-\s*%?\d/.test(tok) &&
          !/bakım|maliyet|enflasyon|zayiat|açık|ücret|idare|süre|kayıp|yıpranma|huzursuz/i.test(tok);
        const isPositiveReduction =
          /(?:^|\s)-\s*%?\d/.test(tok) &&
          /bakım|maliyet|enflasyon|zayiat|ücret|idare|süre|kayıp|yıpranma|huzursuz/i.test(tok);
        const tone = isNegative
          ? 'text-rose-300'
          : isPositiveReduction || /\+/.test(tok)
          ? 'text-emerald-300'
          : 'text-[#e0b86e]';

        return (
          <span
            key={`${tok}-${idx}`}
            className={`inline-flex items-center gap-1 text-[10.5px] font-mono-num font-bold leading-snug ${tone}`}
          >
            {showIcons && (
              <AoH3GlyphSvg name={inferEffectGlyph(tok)} className="w-3 h-3 shrink-0 opacity-90" />
            )}
            <span>{tok}</span>
          </span>
        );
      })}
    </div>
  );
};
