import React, { useState } from 'react';
import {
  Coins,
  Crown,
  FlaskConical,
  Hammer,
  Handshake,
  Landmark,
  Scale,
  Shield,
  Sparkles,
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
import { TechAdvantageCard } from './TechAdvantageCard';
import { TECH_FAMILY_ACCENTS, type TechAdvantageFamily } from './techAdvantageVisuals';

const FAMILY_ORDER: TechAdvantageFamily[] = ['ECONOMY', 'MILITARY', 'ADMINISTRATION', 'SCIENCE'];
import { BUILDING_ARTWORK_MAP } from '../buildingArtwork';
import { INVESTMENT_ARTWORK_ASSETS } from '../../../assets/aoh3MediaCatalog';

interface TechAdvantagesSectionProps {
  playerNation: Nation;
  onUpgradeTechAdvantage?: (advantageId: TechAdvantageId) => void;
}

const ADVANTAGE_ICONS: Record<
  TechAdvantageId,
  React.ComponentType<{ className?: string; style?: React.CSSProperties }>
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
  MAX_CONSTRUCTION_OFFICE_LEVEL: Hammer,
  DIPLOMATIC_CAPACITY: Handshake,
  ENERGY_GRID_MASTERY: Hammer,
  ARMY_LOGISTICS_UPKEEP: Truck,
  CONSTRUCTION_CAPACITY: Hammer,
  RESEARCH_ACCELERATION: Sparkles,
  OIL_STORAGE_LOGISTICS: Truck,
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
  MAX_CONSTRUCTION_OFFICE_LEVEL: [
    BUILDING_ARTWORK_MAP.factory,
    TECH_ARTWORK_MAP.ENGINEERING,
    BUILDING_ARTWORK_MAP.industrialComplex,
    INVEST_ART_CAPITAL,
    BUILDING_ARTWORK_MAP.industrialComplex,
  ],
  DIPLOMATIC_CAPACITY: [
    TECH_ARTWORK_MAP.COURT,
    TECH_ARTWORK_MAP.TRADE,
    TECH_ARTWORK_MAP.TREASURY,
    INVEST_ART_CAPITAL,
    TECH_ARTWORK_MAP.COURT,
  ],
  ENERGY_GRID_MASTERY: [
    BUILDING_ARTWORK_MAP.powerPlant,
    BUILDING_ARTWORK_MAP.industrialComplex,
    BUILDING_ARTWORK_MAP.fusionReactor,
    TECH_ARTWORK_MAP.ENGINEERING,
    BUILDING_ARTWORK_MAP.fusionReactor,
  ],
  ARMY_LOGISTICS_UPKEEP: [
    INVEST_ART_LOGISTICS,
    BUILDING_ARTWORK_MAP.barracks,
    BUILDING_ARTWORK_MAP.militaryAcademy,
    TECH_ARTWORK_MAP.INFANTRY,
    INVEST_ART_LOGISTICS,
  ],
  CONSTRUCTION_CAPACITY: [
    BUILDING_ARTWORK_MAP.factory,
    BUILDING_ARTWORK_MAP.industrialComplex,
    TECH_ARTWORK_MAP.ENGINEERING,
    BUILDING_ARTWORK_MAP.shipyard,
    INVEST_ART_CAPITAL,
  ],
  RESEARCH_ACCELERATION: [
    BUILDING_ARTWORK_MAP.school,
    TECH_ARTWORK_MAP.OBSERVATORY,
    BUILDING_ARTWORK_MAP.researchCenter,
    TECH_ARTWORK_MAP.ENGINEERING,
    BUILDING_ARTWORK_MAP.researchCenter,
  ],
  OIL_STORAGE_LOGISTICS: [
    INVEST_ART_LOGISTICS,
    BUILDING_ARTWORK_MAP.oilRefinery,
    BUILDING_ARTWORK_MAP.industrialComplex,
    BUILDING_ARTWORK_MAP.shipyard,
    BUILDING_ARTWORK_MAP.oilRefinery,
  ],
};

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

  const totalRatio = maxTotalTiers > 0 ? mods.totalSpentTiers / maxTotalTiers : 0;
  const ringRadius = 16;
  const ringCircumference = 2 * Math.PI * ringRadius;

  return (
    <div className="space-y-2" data-testid="tech-advantages-section">
      <div className="grid grid-cols-2 gap-1.5 text-[10.5px]">
        <div className="rounded-lg bg-[#14100c] border border-[#caa15a]/25 px-2 py-1 text-[#d8cbb5]">
          <strong className="text-[#e0b86e]">1 Teknoloji</strong> → +1 Avantaj Puanı
        </div>
        <div className="rounded-lg bg-[#14100c] border border-[#caa15a]/25 px-2 py-1 text-[#d8cbb5]">
          <strong className="text-emerald-300">Her 5. Teknoloji</strong> → +1 Ek Puan
        </div>
      </div>

      {/* Başlık madalyonu: toplam ilerleme halkası + puan sayacı */}
      <div className="flex items-center gap-2.5 rounded-xl border border-[#caa15a]/40 bg-gradient-to-br from-[#18120c] to-[#0e0b08] px-3 py-2">
        <div className="relative h-11 w-11 shrink-0">
          <svg viewBox="0 0 40 40" className="h-11 w-11 -rotate-90">
            <circle cx="20" cy="20" r={ringRadius} fill="none" stroke="#2a2118" strokeWidth="3.5" />
            <circle
              cx="20"
              cy="20"
              r={ringRadius}
              fill="none"
              stroke="#e0b86e"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringCircumference * (1 - Math.min(1, totalRatio))}
            />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center font-mono-num text-[10px] font-black text-[#f3ead7]">
            {mods.totalSpentTiers}
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-display text-xs font-bold text-[#f3ead7]">
            Medeniyet Avantajları
          </h3>
          <div className="font-mono-num text-[10.5px] text-[#c7b9a1]">
            {TECH_ADVANTAGES.length} avantaj · {maxTotalTiers} kademe
          </div>
        </div>
        <div
          data-testid="tech-advantage-points-counter"
          className={`shrink-0 rounded-lg border px-2.5 py-1 text-center font-mono-num text-xs font-extrabold ${
            availablePoints > 0
              ? 'border-[#e0b86e] bg-amber-950/70 text-amber-300 shadow-[0_0_10px_rgba(251,191,36,0.25)]'
              : 'border-[#caa15a]/25 bg-[#100d0a] text-[#9b8e78]'
          }`}
        >
          {availablePoints} Puan
        </div>
      </div>

      {FAMILY_ORDER.map((family) => {
        const familyAdvantages = TECH_ADVANTAGES.filter((a) => a.category === family);
        if (familyAdvantages.length === 0) return null;
        const accent = TECH_FAMILY_ACCENTS[family];
        const familySpent = familyAdvantages.reduce(
          (sum, a) => sum + getTechAdvantageTier(playerNation, a.id),
          0
        );
        const familyMax = familyAdvantages.reduce((sum, a) => sum + a.maxTier, 0);

        return (
          <div key={family} className="space-y-1.5">
            <div className="flex items-center gap-1.5 px-0.5 pt-1">
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ background: accent.fill, boxShadow: `0 0 6px ${accent.fill}80` }}
              />
              <span className="font-display text-[11px] font-bold uppercase tracking-[0.14em] text-[#dcd0ba]">
                {accent.label}
              </span>
              <span className="h-px flex-1 bg-gradient-to-r from-[#caa15a]/25 to-transparent" />
              <span className="font-mono-num text-[10px] text-[#c7b9a1]">
                {familySpent}/{familyMax}
              </span>
            </div>

            {familyAdvantages.map((adv) => {
              const Icon = ADVANTAGE_ICONS[adv.id];
              const currentTier = getTechAdvantageTier(playerNation, adv.id);
              const isMaxed = currentTier >= adv.maxTier;
              const canUpgrade =
                !isMaxed && availablePoints > 0 && Boolean(onUpgradeTechAdvantage);
              const tierArts =
                ADVANTAGE_TIER_ARTWORKS[adv.id] ||
                Array(adv.maxTier).fill(TECH_ARTWORK_MAP.OBSERVATORY);

              return (
                <TechAdvantageCard
                  key={adv.id}
                  adv={adv}
                  currentTier={currentTier}
                  tierArtworks={tierArts}
                  canUpgrade={canUpgrade}
                  availablePoints={availablePoints}
                  isInfoOpen={openInfoId === adv.id}
                  onToggleInfo={() => {
                    sound.playClick();
                    setOpenInfoId((prev) => (prev === adv.id ? null : adv.id));
                  }}
                  onUpgrade={() => {
                    if (!canUpgrade || !onUpgradeTechAdvantage) return;
                    sound.playTreaty();
                    onUpgradeTechAdvantage(adv.id);
                  }}
                  Icon={Icon}
                />
              );
            })}
          </div>
        );
      })}
    </div>
  );
};
