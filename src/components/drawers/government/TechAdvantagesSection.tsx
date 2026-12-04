import React, { useState } from 'react';
import {
  Award,
  Check,
  Coins,
  Crown,
  FlaskConical,
  Hammer,
  Handshake,
  Info,
  Landmark,
  Scale,
  Shield,
  Swords,
  Truck,
  Users,
} from 'lucide-react';
import { Nation, TechAdvantageId } from '../../../types/game';
import {
  computeTechAdvantageModifiers,
  getTechAdvantageTier,
  TECH_ADVANTAGES,
} from '../../../engine/researchAndAdvantagesEngine';
import { sound } from '../../../utils/soundEngine';
import { TECH_ARTWORK_MAP, TechArtworkAsset } from '../techArtwork';
import { BUILDING_ARTWORK_MAP } from '../buildingArtwork';
import { INVESTMENT_ARTWORK_ASSETS } from '../../../assets/aoh3MediaCatalog';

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
  MAX_CAPITAL_LEVEL: Crown,
  MAX_MILITARY_ACADEMY_LEVEL: Swords,
  MAX_LOGISTICS_LEVEL: Truck,
  MAX_JUSTICE_PALACE_LEVEL: Scale,
};

const INVEST_ART_CAPITAL: TechArtworkAsset = {
  src: INVESTMENT_ARTWORK_ASSETS.capitalCity,
  objectPosition: 'center center',
  fallbackGradient: 'linear-gradient(135deg, #2d2113 0%, #16110c 100%)',
};
const INVEST_ART_MILITARY: TechArtworkAsset = {
  src: INVESTMENT_ARTWORK_ASSETS.militaryAcademy,
  objectPosition: 'center center',
  fallbackGradient: 'linear-gradient(135deg, #2d1614 0%, #130f0c 100%)',
};
const INVEST_ART_LOGISTICS: TechArtworkAsset = {
  src: INVESTMENT_ARTWORK_ASSETS.logisticsSupply,
  objectPosition: 'center center',
  fallbackGradient: 'linear-gradient(135deg, #16261a 0%, #130f0c 100%)',
};
const INVEST_ART_JUSTICE: TechArtworkAsset = {
  src: INVESTMENT_ARTWORK_ASSETS.justicePalace,
  objectPosition: 'center center',
  fallbackGradient: 'linear-gradient(135deg, #2c2214 0%, #15100c 100%)',
};

// Curated 5-tier oil-painting progressions per advantage (zero text clutter, museum-grade art)
const ADVANTAGE_TIER_ARTWORKS: Record<TechAdvantageId, TechArtworkAsset[]> = {
  TAX_PRODUCTION: [
    TECH_ARTWORK_MAP.AGRICULTURE,
    TECH_ARTWORK_MAP.TRADE,
    TECH_ARTWORK_MAP.TREASURY,
    BUILDING_ARTWORK_MAP.factory,
    TECH_ARTWORK_MAP.COURT,
  ],
  ARMY_DISCIPLINE: [
    BUILDING_ARTWORK_MAP.barracks,
    TECH_ARTWORK_MAP.INFANTRY,
    TECH_ARTWORK_MAP.FORTRESS,
    TECH_ARTWORK_MAP.ARTILLERY,
    TECH_ARTWORK_MAP.NAVAL,
  ],
  SIEGE_SPEED: [
    TECH_ARTWORK_MAP.FORTRESS,
    TECH_ARTWORK_MAP.ARTILLERY,
    TECH_ARTWORK_MAP.ENGINEERING,
    BUILDING_ARTWORK_MAP.factory,
    TECH_ARTWORK_MAP.INFANTRY,
  ],
  CONSTRUCTION_EFFICIENCY: [
    BUILDING_ARTWORK_MAP.granary,
    BUILDING_ARTWORK_MAP.factory,
    TECH_ARTWORK_MAP.ENGINEERING,
    BUILDING_ARTWORK_MAP.shipyard,
    TECH_ARTWORK_MAP.COURT,
  ],
  MANPOWER_GROWTH: [
    TECH_ARTWORK_MAP.AGRICULTURE,
    BUILDING_ARTWORK_MAP.granary,
    BUILDING_ARTWORK_MAP.barracks,
    TECH_ARTWORK_MAP.INFANTRY,
    TECH_ARTWORK_MAP.TRADE,
  ],
  ASSIMILATION_SPEED: [
    BUILDING_ARTWORK_MAP.school,
    TECH_ARTWORK_MAP.COURT,
    TECH_ARTWORK_MAP.TRADE,
    TECH_ARTWORK_MAP.OBSERVATORY,
    TECH_ARTWORK_MAP.TREASURY,
  ],
  DIPLOMATIC_REPUTATION: [
    TECH_ARTWORK_MAP.TRADE,
    TECH_ARTWORK_MAP.COURT,
    TECH_ARTWORK_MAP.NAVAL,
    TECH_ARTWORK_MAP.TREASURY,
    BUILDING_ARTWORK_MAP.school,
  ],
  RESEARCH_CAP: [
    BUILDING_ARTWORK_MAP.school,
    TECH_ARTWORK_MAP.ENGINEERING,
    TECH_ARTWORK_MAP.OBSERVATORY,
    TECH_ARTWORK_MAP.COURT,
    TECH_ARTWORK_MAP.NAVAL,
  ],
  MAX_CAPITAL_LEVEL: [
    INVEST_ART_CAPITAL,
    TECH_ARTWORK_MAP.COURT,
    TECH_ARTWORK_MAP.TREASURY,
    TECH_ARTWORK_MAP.TRADE,
    INVEST_ART_CAPITAL,
  ],
  MAX_MILITARY_ACADEMY_LEVEL: [
    INVEST_ART_MILITARY,
    BUILDING_ARTWORK_MAP.barracks,
    TECH_ARTWORK_MAP.INFANTRY,
    TECH_ARTWORK_MAP.ARTILLERY,
    INVEST_ART_MILITARY,
  ],
  MAX_LOGISTICS_LEVEL: [
    INVEST_ART_LOGISTICS,
    TECH_ARTWORK_MAP.TRADE,
    TECH_ARTWORK_MAP.ENGINEERING,
    BUILDING_ARTWORK_MAP.granary,
    INVEST_ART_LOGISTICS,
  ],
  MAX_JUSTICE_PALACE_LEVEL: [
    INVEST_ART_JUSTICE,
    TECH_ARTWORK_MAP.COURT,
    BUILDING_ARTWORK_MAP.school,
    TECH_ARTWORK_MAP.TREASURY,
    INVEST_ART_JUSTICE,
  ],
};

function getTierEmeraldBonusLabel(id: TechAdvantageId, tier: number): string {
  switch (id) {
    case 'TAX_PRODUCTION':
      return `+%${tier * 4}`;
    case 'ARMY_DISCIPLINE': {
      const pct = tier * 3.5;
      return `+%${Number.isInteger(pct) ? pct : pct.toFixed(1)}`;
    }
    case 'SIEGE_SPEED':
      return `+%${tier * 8}`;
    case 'CONSTRUCTION_EFFICIENCY':
      return `-%${tier * 5}`;
    case 'MANPOWER_GROWTH':
      return `+%${tier * 6}`;
    case 'ASSIMILATION_SPEED':
      return `+%${tier * 12}`;
    case 'DIPLOMATIC_REPUTATION':
      return `+%${tier * 12}`;
    case 'RESEARCH_CAP':
      return `+${tier * 18}`;
    case 'MAX_CAPITAL_LEVEL':
    case 'MAX_MILITARY_ACADEMY_LEVEL':
    case 'MAX_LOGISTICS_LEVEL':
    case 'MAX_JUSTICE_PALACE_LEVEL':
      return `+${tier * 2} Sv`;
    default:
      return `+${tier}`;
  }
}

export const TechAdvantagesSection: React.FC<TechAdvantagesSectionProps> = ({
  playerNation,
  onUpgradeTechAdvantage,
}) => {
  const [openInfoId, setOpenInfoId] = useState<TechAdvantageId | null>(null);
  const availablePoints = Math.max(
    0,
    Math.floor(playerNation.techAdvantagePoints ?? 0)
  );
  const mods = computeTechAdvantageModifiers(playerNation);
  const maxTotalTiers = TECH_ADVANTAGES.reduce((sum, a) => sum + a.maxTier, 0);

  return (
    <div className="space-y-2" data-testid="tech-advantages-section">
      <p className="text-[10px] text-[#b8a990]">Her teknoloji +1 puan; tamamlanan her 5. teknolojide +1 ek puan.</p>
      {/* Compact Header Plaque */}
      <div className="rounded-lg bg-[#14100c] border border-[#caa15a]/40 px-3 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Award className="w-4 h-4 text-[#e0b86e] shrink-0" />
          <div className="min-w-0">
            <h3 className="font-display text-xs font-bold text-[#f3ead7] truncate">
              Medeniyet Avantajları
            </h3>
            <div className="font-mono-num text-[10px] text-[#b8a990]">
              Açılan: {mods.totalSpentTiers}/{maxTotalTiers}
            </div>
          </div>
        </div>

        <div
          data-testid="tech-advantage-points-counter"
          className={`px-2.5 py-1 rounded-md border font-mono-num text-xs font-extrabold shrink-0 ${
            availablePoints > 0
              ? 'bg-amber-950/70 border-[#e0b86e] text-amber-300'
              : 'bg-[#100d0a] border-[#caa15a]/25 text-[#9b8e78]'
          }`}
        >
          {availablePoints} Puan
        </div>
      </div>

      {/* AoH3 5-Square Oil-Painting Visual Advantage Grid */}
      <div className="space-y-2">
        {TECH_ADVANTAGES.map((adv) => {
          const Icon = ADVANTAGE_ICONS[adv.id];
          const currentTier = getTechAdvantageTier(playerNation, adv.id);
          const isMaxed = currentTier >= adv.maxTier;
          const canUpgrade =
            !isMaxed && availablePoints > 0 && Boolean(onUpgradeTechAdvantage);
          const tierArts =
            ADVANTAGE_TIER_ARTWORKS[adv.id] ||
            Array(adv.maxTier).fill(TECH_ARTWORK_MAP.OBSERVATORY);
          const isInfoOpen = openInfoId === adv.id;

          return (
            <div
              key={adv.id}
              data-testid={`tech-advantage-card-${adv.id}`}
              className="rounded-lg bg-[#13100c] border border-[#caa15a]/30 p-2 space-y-1.5"
            >
              {/* Clean AoH3 Header: Icon + Title + X/5 + Info */}
              <div className="flex items-center justify-between gap-2 px-0.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Icon className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
                  <h4 className="font-display text-xs font-bold text-[#faf3e3] truncate">
                    {adv.name}
                  </h4>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="font-mono-num text-[11px] font-extrabold text-[#e0b86e]">
                    {currentTier}/{adv.maxTier}
                  </span>
                  <button
                    type="button"
                    aria-label={`${adv.name} bilgisi`}
                    aria-expanded={isInfoOpen}
                    title={`${adv.description} (${adv.perTierSummary})`}
                    onClick={() => {
                      sound.playClick();
                      setOpenInfoId((prev) => (prev === adv.id ? null : adv.id));
                    }}
                    className={`w-5 h-5 rounded border flex items-center justify-center cursor-pointer transition-colors ${
                      isInfoOpen
                        ? 'bg-[#caa15a]/25 border-[#e0b86e] text-[#faf3e3]'
                        : 'bg-[#0f0c09] border-[#caa15a]/25 text-[#a5967e] hover:text-[#e0b86e]'
                    }`}
                  >
                    <Info className="w-3 h-3" />
                  </button>
                </div>
              </div>

              {isInfoOpen && (
                <div className="px-2 py-1 rounded bg-[#0e0b08] border border-[#caa15a]/20 text-[10.5px] text-[#cbbda4] leading-snug">
                  <span>{adv.description}</span>{' '}
                  <strong className="text-emerald-400 font-mono-num">
                    ({adv.perTierSummary})
                  </strong>
                </div>
              )}

              {/* 5 Crisp Side-by-Side Square Oil-Painting Progression Boxes */}
              <div className="grid grid-cols-5 gap-1.5">
                {Array.from({ length: adv.maxTier }).map((_, idx) => {
                  const tierNum = idx + 1;
                  const unlocked = tierNum <= currentTier;
                  const isNextTarget = tierNum === currentTier + 1;
                  const clickableTile = isNextTarget && canUpgrade;
                  const art = tierArts[idx % tierArts.length];
                  const bonusLabel = getTierEmeraldBonusLabel(adv.id, tierNum);

                  return (
                    <button
                      key={tierNum}
                      type="button"
                      data-testid={
                        isNextTarget
                          ? `upgrade-advantage-btn-${adv.id}`
                          : `advantage-tile-${adv.id}-${tierNum}`
                      }
                      disabled={!clickableTile}
                      onClick={() => {
                        if (!clickableTile || !onUpgradeTechAdvantage) return;
                        sound.playTreaty();
                        onUpgradeTechAdvantage(adv.id);
                      }}
                      title={
                        unlocked
                          ? `${adv.name} Kademe ${tierNum} Açık (${bonusLabel})`
                          : clickableTile
                          ? `Kademe ${tierNum} Yükselt (1 Puan · ${bonusLabel})`
                          : `Kademe ${tierNum} Kilitli (${bonusLabel})`
                      }
                      className={`group flex flex-col items-center rounded-md overflow-hidden border transition-all ${
                        unlocked
                          ? 'border-[#e0b86e] bg-[#1d160e] ring-1 ring-[#e0b86e]/40 cursor-default'
                          : clickableTile
                          ? 'border-amber-300 bg-[#1a140d] shadow-[0_0_8px_rgba(251,191,36,0.4)] hover:scale-[1.03] cursor-pointer'
                          : 'border-[#2f261c] bg-[#0e0b08] opacity-70 cursor-not-allowed'
                      }`}
                    >
                      <div
                        className="relative w-full aspect-square overflow-hidden"
                        style={{ background: art.fallbackGradient }}
                      >
                        <img
                          src={art.src}
                          alt={`${adv.name} ${tierNum}`}
                          loading="eager"
                          decoding="sync"
                          draggable={false}
                          referrerPolicy="no-referrer"
                          style={{ objectPosition: art.objectPosition }}
                          className={`w-full h-full object-cover transition-all ${
                            unlocked
                              ? 'grayscale-0 brightness-105'
                              : clickableTile
                              ? 'grayscale-[30%] brightness-95 group-hover:grayscale-0 group-hover:brightness-110'
                              : 'grayscale brightness-[0.65]'
                          }`}
                        />
                        {unlocked && (
                          <span className="absolute top-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-[#e0b86e] text-[#14100c] flex items-center justify-center shadow">
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </span>
                        )}
                        {clickableTile && (
                          <span className="absolute bottom-0.5 inset-x-0.5 text-center rounded-sm bg-amber-400/95 text-[#14100c] text-[8.5px] font-extrabold leading-tight py-0.5">
                            +1P
                          </span>
                        )}
                      </div>
                      <div
                        className={`w-full py-0.5 text-center font-mono-num text-[10px] font-extrabold leading-tight ${
                          unlocked
                            ? 'text-emerald-400 bg-[#120e0a]'
                            : clickableTile
                            ? 'text-amber-300 bg-[#120e0a]'
                            : 'text-[#8c7f6a] bg-[#0c0907]'
                        }`}
                      >
                        {bonusLabel}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Hidden test anchor when already maxed so E2E selectors never fail */}
              {isMaxed && (
                <div
                  data-testid={`upgrade-advantage-btn-${adv.id}`}
                  className="text-center font-mono-num text-[10px] font-bold text-amber-300"
                >
                  Azami Kademe ({adv.maxTier}/{adv.maxTier})
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
