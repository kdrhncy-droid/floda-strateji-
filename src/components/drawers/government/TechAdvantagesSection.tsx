import React from 'react';
import {
  Award,
  CheckCircle2,
  Coins,
  FlaskConical,
  Hammer,
  Handshake,
  Landmark,
  Shield,
  Sparkles,
  Swords,
  Users,
} from 'lucide-react';
import { Nation, TechAdvantageId } from '../../../types/game';
import {
  computeTechAdvantageModifiers,
  getTechAdvantageTier,
  TECH_ADVANTAGES,
} from '../../../engine/researchAndAdvantagesEngine';
import { sound } from '../../../utils/soundEngine';

interface TechAdvantagesSectionProps {
  playerNation: Nation;
  onUpgradeTechAdvantage?: (advantageId: TechAdvantageId) => void;
}

const ADVANTAGE_ICONS: Record<
  TechAdvantageId,
  React.ComponentType<{ className?: string }>
> = {
  TAX_PRODUCTION: Coins,
  ARMY_DISCIPLINE: Swords,
  SIEGE_SPEED: Shield,
  CONSTRUCTION_EFFICIENCY: Hammer,
  MANPOWER_GROWTH: Users,
  ASSIMILATION_SPEED: Landmark,
  DIPLOMATIC_REPUTATION: Handshake,
  RESEARCH_CAP: FlaskConical,
};

const CATEGORY_LABELS: Record<'ECONOMY' | 'MILITARY' | 'ADMINISTRATION' | 'SCIENCE', string> = {
  ECONOMY: 'Ekonomi',
  MILITARY: 'Askerî',
  ADMINISTRATION: 'İdare & Diplomasi',
  SCIENCE: 'Bilim & Tavan',
};

export const TechAdvantagesSection: React.FC<TechAdvantagesSectionProps> = ({
  playerNation,
  onUpgradeTechAdvantage,
}) => {
  const availablePoints = Math.max(0, Math.floor(playerNation.techAdvantagePoints ?? 0));
  const mods = computeTechAdvantageModifiers(playerNation);
  const maxTotalTiers = TECH_ADVANTAGES.reduce((sum, a) => sum + a.maxTier, 0);

  return (
    <div className="space-y-3" data-testid="tech-advantages-section">
      {/* Header Summary Plaque */}
      <div className="rounded-xl bg-[#16120e] border border-[#caa15a]/45 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-[#e0b86e] shrink-0" />
            <h3 className="font-display text-sm font-bold text-[#f3ead7]">
              Medeniyet &amp; Teknoloji Avantajları
            </h3>
          </div>
          <p className="text-[11px] text-[#c5b79e] leading-snug">
            Tamamlanan her yeni teknoloji araştırması +1 Teknoloji Avantaj Puanı kazandırır. Kademeli yükseltmeler devletinize kalıcı bonus sağlar.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div
            data-testid="tech-advantage-points-counter"
            className={`px-3 py-2 rounded-xl border text-center min-w-[104px] ${
              availablePoints > 0
                ? 'bg-amber-950/60 border-[#e0b86e] text-[#f7efe0]'
                : 'bg-[#120e0a] border-[#caa15a]/30 text-[#b8a990]'
            }`}
          >
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#d8b471]">
              Harcanabilir Puan
            </div>
            <div className="font-mono-num text-base font-extrabold text-[#e0b86e] leading-tight">
              {availablePoints} Puan
            </div>
          </div>
          <div className="px-2.5 py-2 rounded-xl bg-[#120e0a] border border-[#caa15a]/25 text-center">
            <div className="text-[10px] font-semibold text-[#9e927d]">Kademe</div>
            <div className="font-mono-num text-sm font-bold text-[#f3ead7]">
              {mods.totalSpentTiers}/{maxTotalTiers}
            </div>
          </div>
        </div>
      </div>

      {/* Tiered Upgrade Cards Grid (2-col on desktop/tablet, 1-col in mobile landscape left drawer) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 landscape-left-single-col">
        {TECH_ADVANTAGES.map((adv) => {
          const Icon = ADVANTAGE_ICONS[adv.id];
          const currentTier = getTechAdvantageTier(playerNation, adv.id);
          const isMaxed = currentTier >= adv.maxTier;
          const canUpgrade = !isMaxed && availablePoints > 0 && Boolean(onUpgradeTechAdvantage);

          return (
            <div
              key={adv.id}
              data-testid={`tech-advantage-card-${adv.id}`}
              className={`rounded-xl border p-3 flex flex-col justify-between gap-2.5 transition-colors ${
                isMaxed
                  ? 'bg-[#1f1810] border-[#e0b86e]/65'
                  : currentTier > 0
                  ? 'bg-[#18130e] border-[#caa15a]/45'
                  : 'bg-[#14100c] border-[#caa15a]/25'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${
                        isMaxed
                          ? 'bg-[#caa15a]/25 border-[#e0b86e]/70 text-[#f3ead7]'
                          : 'bg-[#1e1710] border-[#caa15a]/35 text-[#e0b86e]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[#b8a990]">
                        {CATEGORY_LABELS[adv.category]}
                      </div>
                      <h4 className="font-display text-xs sm:text-sm font-bold text-[#f3ead7] leading-snug">
                        {adv.name}
                      </h4>
                    </div>
                  </div>

                  <span
                    className={`font-mono-num text-[11px] font-extrabold px-2 py-0.5 rounded-lg border shrink-0 ${
                      isMaxed
                        ? 'bg-[#caa15a]/25 border-[#e0b86e]/65 text-[#f7efe0]'
                        : 'bg-[#120e0a] border-[#caa15a]/30 text-[#e0b86e]'
                    }`}
                  >
                    {currentTier}/{adv.maxTier}
                  </span>
                </div>

                {/* 5-Step Segmented Tier Bar */}
                <div
                  className="grid grid-cols-5 gap-1"
                  aria-label={`Kademe ${currentTier} / ${adv.maxTier}`}
                >
                  {Array.from({ length: adv.maxTier }).map((_, idx) => {
                    const filled = idx < currentTier;
                    return (
                      <div
                        key={idx}
                        className={`h-2 rounded-sm transition-colors ${
                          filled
                            ? 'bg-gradient-to-r from-[#caa15a] to-[#e6c47a] shadow-[0_0_6px_rgba(224,184,110,0.45)]'
                            : 'bg-[#0e0b08] border border-[#caa15a]/20'
                        }`}
                      />
                    );
                  })}
                </div>

                <p className="text-[11px] text-[#c5b79e] leading-snug">
                  {adv.description}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-mono-num pt-0.5">
                  <span className="text-[#a79880]">Kademe başı:</span>
                  <span className="text-[#e0b86e] font-bold">{adv.perTierSummary}</span>
                </div>
              </div>

              <button
                type="button"
                data-testid={`upgrade-advantage-btn-${adv.id}`}
                disabled={!canUpgrade}
                onClick={() => {
                  if (!canUpgrade || !onUpgradeTechAdvantage) return;
                  sound.playTreaty();
                  onUpgradeTechAdvantage(adv.id);
                }}
                className={`w-full min-h-[42px] px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  isMaxed
                    ? 'bg-[#221a11] border border-[#e0b86e]/45 text-[#e0b86e] cursor-default'
                    : canUpgrade
                    ? 'bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:from-[#d9b26b] hover:to-[#ecc77f] text-[#14110e] shadow'
                    : 'bg-[#120e0a] border border-[#caa15a]/20 text-[#7d705d] cursor-not-allowed'
                }`}
              >
                {isMaxed ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Azami Kademe ({adv.maxTier}/{adv.maxTier})</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Kademe {currentTier + 1}/{adv.maxTier} Yükselt (1 Puan)
                    </span>
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
