import React from 'react';
import { ArrowLeft, Check, Hammer } from 'lucide-react';
import type { BuildingType, GameModeId, Territory } from '../../types/game';
import type { SpecialtyProductionOption } from '../../engine/empireAndArmyActions';
import type { AffordableBatchBuildPlan } from '../../engine/constructionBatchHelper';
import { calculateBuildingConstructionDays } from '../../engine/constructionDuration';
import type {
  NationConstructionCapacity,
  NationEnergyProfile,
} from '../../engine/energyAndConstructionEngine';
import {
  BUILDING_ENERGY_CONSUMPTION_PER_LEVEL,
  FUSION_REACTOR_BASE_ENERGY_PER_LEVEL,
  getEnergyGridDisplayLabel,
  POWER_PLANT_BASE_ENERGY_PER_LEVEL,
} from '../../engine/energyAndConstructionEngine';
import { BUILDING_MAINTENANCE_GOLD_PER_LEVEL } from '../../engine/simulationEngine';
import {
  BUILDINGS,
  getBuildingDisplayName,
  getTechTreeForMode,
  RESOURCE_INFO,
} from '../../data/world2026Data';
import { cleanProvinceName } from '../../utils/formatters';
import { AoH3GlyphName, AoH3GlyphSvg, ResourceSvg } from '../illustrations/AoH3Illustrations';
import { VisualEffectStrip } from '../common/VisualEffectChips';
import { TechArtworkAsset } from './techArtwork';

export type ConstructionCategory =
  | 'ALL'
  | 'ECONOMY'
  | 'MILITARY'
  | 'SCIENCE'
  | 'DIPLOMACY'
  | 'RESOURCES';

export type ConstructionCatalogItem =
  | {
      kind: 'BUILDING';
      id: string;
      buildingType: BuildingType;
      title: string;
      description: string;
      numericBonuses: string[];
      categories: Exclude<ConstructionCategory, 'ALL'>[];
      baseCost: number;
      baseBuildDays: number;
      maxLevel: number;
      requiresCoastal?: boolean;
      requiresCapital?: boolean;
      requiredTechId?: string;
      glyph: AoH3GlyphName;
      artwork: TechArtworkAsset;
    }
  | {
      kind: 'SPECIALTY';
      id: string;
      option: SpecialtyProductionOption;
      title: string;
      description: string;
      numericBonuses: string[];
      categories: Exclude<ConstructionCategory, 'ALL'>[];
      baseCost: number;
      baseBuildDays: number;
      maxLevel: number;
      artwork: TechArtworkAsset;
    };

export const BUILDING_CATEGORY_MAP: Record<
  BuildingType,
  Exclude<ConstructionCategory, 'ALL'>[]
> = {
  powerPlant: ['ECONOMY'],
  factory: ['ECONOMY'],
  mint: ['ECONOMY'],
  tradeHub: ['ECONOMY'],
  granary: ['ECONOMY'],
  shipyard: ['ECONOMY'],
  roadNetwork: ['ECONOMY'],
  barracks: ['MILITARY'],
  armyHearth: ['MILITARY'],
  fortress: ['MILITARY'],
  artilleryFoundry: ['MILITARY'],
  supplyDepot: ['MILITARY'],
  school: ['SCIENCE'],
  highSchool: ['SCIENCE'],
  university: ['SCIENCE'],
  observatory: ['SCIENCE'],
  hospital: ['DIPLOMACY'],
  policeStation: ['DIPLOMACY'],
  courthouse: ['DIPLOMACY'],
  monument: ['DIPLOMACY'],
  nationalMuseum: ['DIPLOMACY'],
  capitalPalace: ['DIPLOMACY'],
  fusionReactor: ['ECONOMY', 'SCIENCE'],
  airDefenseComplex: ['MILITARY'],
  militaryAcademy: ['MILITARY'],
  industrialComplex: ['ECONOMY'],
  centralBankBranch: ['ECONOMY'],
  researchCenter: ['SCIENCE'],
  diplomaticEmbassy: ['DIPLOMACY'],
};

export const BUILDING_GLYPH_MAP: Record<BuildingType, AoH3GlyphName> = {
  powerPlant: 'bolt',
  fusionReactor: 'bolt',
  hospital: 'heart',
  policeStation: 'shield',
  factory: 'hammer',
  industrialComplex: 'hammer',
  barracks: 'sword',
  armyHearth: 'shield',
  fortress: 'fortress',
  airDefenseComplex: 'fortress',
  militaryAcademy: 'sword',
  artilleryFoundry: 'artillery',
  courthouse: 'scale',
  roadNetwork: 'speed',
  observatory: 'science',
  researchCenter: 'science',
  school: 'book',
  highSchool: 'book',
  university: 'science',
  capitalPalace: 'crown',
  tradeHub: 'caravan',
  supplyDepot: 'shield',
  shipyard: 'anchor',
  mint: 'gold',
  centralBankBranch: 'gold',
  granary: 'users',
  monument: 'star',
  nationalMuseum: 'scroll',
  diplomaticEmbassy: 'scroll',
};

export const CATEGORY_LABEL_MAP: Record<
  Exclude<ConstructionCategory, 'ALL'>,
  string
> = {
  ECONOMY: 'Ekonomi',
  MILITARY: 'Askerî',
  SCIENCE: 'Bilim',
  DIPLOMACY: 'İdare',
  RESOURCES: 'Kaynak Tesisi',
};

export const ConstructionTelemetryStrip: React.FC<{
  cap: NationConstructionCapacity;
  energy: NationEnergyProfile;
  gameMode: GameModeId;
}> = ({ cap, energy, gameMode }) => (
  <div
    data-testid="construction-energy-and-sites-strip"
    className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg bg-[#120e0a] border border-[#caa15a]/25 text-[10.5px] font-mono-num tabular-nums"
  >
    <span
      className={`inline-flex items-center gap-1 font-bold ${
        cap.remainingSlots === 0 ? 'text-amber-300' : 'text-[#d8cbb5]'
      }`}
      title="Aynı anda devam edebilecek ulusal inşaat şantiyesi sayısı (Teknoloji ve büyüklükle artar)."
    >
      <AoH3GlyphSvg name="hammer" className="w-3 h-3 text-[#e0b86e] shrink-0" />
      <span>
        Şantiye {cap.activeCount}/{cap.maxConcurrent}
      </span>
    </span>

    <span
      data-testid="construction-energy-status"
      className={`inline-flex items-center gap-1 font-bold ${
        energy.hasDeficit
          ? 'text-rose-400'
          : energy.utilizationRatio >= 0.85
          ? 'text-amber-300'
          : 'text-emerald-400'
      }`}
      title={`${getEnergyGridDisplayLabel(gameMode)}: Üretilen ${energy.totalProduced} / Tüketilen ${energy.totalConsumed}. Açık oluşursa sanayi üretimi ve araştırma düşer.`}
    >
      <AoH3GlyphSvg name="bolt" className="w-3 h-3 shrink-0" />
      <span>
        Enerji {energy.totalProduced}/{energy.totalConsumed} (
        {energy.balance >= 0 ? `+${energy.balance}` : energy.balance})
      </span>
    </span>
  </div>
);

export const BuildingCardEffectFooter: React.FC<{
  item: ConstructionCatalogItem;
  energy: NationEnergyProfile;
  affordableCount: number;
}> = ({ item, energy, affordableCount }) => {
  const maint =
    item.kind === 'BUILDING'
      ? BUILDING_MAINTENANCE_GOLD_PER_LEVEL[item.buildingType] ?? 0.5
      : null;
  const eCost =
    item.kind === 'BUILDING'
      ? BUILDING_ENERGY_CONSUMPTION_PER_LEVEL[item.buildingType] ?? 0
      : 0;
  const isPlant =
    item.kind === 'BUILDING' &&
    (item.buildingType === 'powerPlant' || item.buildingType === 'fusionReactor');
  const plantBase =
    item.kind === 'BUILDING' && item.buildingType === 'fusionReactor'
      ? FUSION_REACTOR_BASE_ENERGY_PER_LEVEL
      : POWER_PLANT_BASE_ENERGY_PER_LEVEL;
  const plantOut = Number(
    (plantBase * energy.techProfile.techMultiplier).toFixed(1)
  );

  return (
    <div className="px-3 py-2 flex items-center justify-between gap-2 bg-[#16110c]">
      <div className="flex flex-col gap-1 min-w-0">
        <VisualEffectStrip summary={item.numericBonuses.join(' · ')} />
        {maint !== null && (
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] font-mono-num tabular-nums text-[#b8a990]">
            <span className="inline-flex items-center gap-1">
              <AoH3GlyphSvg name="gold" className="w-2.5 h-2.5 shrink-0 text-[#e0b86e]" />
              <span>Bakım -{maint.toLocaleString('tr-TR')}A/g</span>
            </span>
            {isPlant ? (
              <span className="inline-flex items-center gap-1 text-emerald-300 font-bold">
                <AoH3GlyphSvg name="bolt" className="w-2.5 h-2.5 shrink-0" />
                <span>+{plantOut.toLocaleString('tr-TR')} Enerji/sv</span>
              </span>
            ) : eCost > 0 ? (
              <span className="inline-flex items-center gap-1 text-amber-300 font-bold">
                <AoH3GlyphSvg name="bolt" className="w-2.5 h-2.5 shrink-0" />
                <span>-{eCost.toLocaleString('tr-TR')} Enerji/sv</span>
              </span>
            ) : null}
          </div>
        )}
      </div>
      {affordableCount > 0 && (
        <span className="text-[10px] font-mono-num tabular-nums font-bold text-[#e0b86e] whitespace-nowrap shrink-0">
          Basılı Tut: {affordableCount} Şehir
        </span>
      )}
    </div>
  );
};

export const LockedResourcesSection: React.FC<{
  items: Extract<ConstructionCatalogItem, { kind: 'SPECIALTY' }>[];
  category?: ConstructionCategory;
  unlockedTechs?: string[];
  gameMode?: GameModeId;
}> = ({ items, category = 'RESOURCES', unlockedTechs = [], gameMode = 'EMPIRES_1440' }) => {
  const lockedTechBuildings =
    category === 'RESOURCES'
      ? []
      : BUILDINGS.filter((b) => {
          if (!b.requiredTechId || unlockedTechs.includes(b.requiredTechId)) return false;
          if (category === 'ALL') return true;
          return (BUILDING_CATEGORY_MAP[b.id] || ['ECONOMY']).includes(category);
        });

  if (items.length === 0 && lockedTechBuildings.length === 0) return null;

  const techTree = lockedTechBuildings.length > 0 ? getTechTreeForMode(gameMode) : [];

  return (
    <>
      {items.length > 0 && (
        <div
          data-testid="construction-locked-resources-section"
          className="pt-2 space-y-2 border-t border-[#caa15a]/25"
        >
          <div className="flex items-center justify-between px-1 text-[10.5px] font-bold text-[#b8a990]">
            <span className="inline-flex items-center gap-1.5">
              <AoH3GlyphSvg name="lock" className="w-3 h-3 text-[#caa15a]" />
              <span>Kilitli Kaynak Tesisleri (İlgili kaynaklı şehir gerekli)</span>
            </span>
            <span className="font-mono-num">{items.length}</span>
          </div>
          {items.map((locked) => {
            const resName =
              RESOURCE_INFO[locked.option.resource]?.name || locked.option.resource;
            return (
              <div
                key={locked.id}
                data-testid={`construction-locked-item-${locked.id}`}
                className="rounded-xl border border-[#caa15a]/20 bg-[#120e0a]/90 px-3 py-2 flex items-center justify-between gap-2.5 opacity-70"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#1a140e] border border-[#caa15a]/25 flex items-center justify-center shrink-0">
                    <ResourceSvg
                      resource={locked.option.resource}
                      className="w-4 h-4 opacity-80"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#d8cbb5] truncate">
                      {locked.title}
                    </div>
                    <div className="text-[10px] text-[#9c8e78] truncate">
                      {resName} bulunan bir şehir ele geçirince açılır
                    </div>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#1b1510] border border-[#caa15a]/25 text-[10px] font-bold text-[#a99b84] shrink-0">
                  <AoH3GlyphSvg name="lock" className="w-3 h-3" />
                  <span>Kilitli</span>
                </span>
              </div>
            );
          })}
        </div>
      )}

      {lockedTechBuildings.length > 0 && (
        <div
          data-testid="construction-locked-tech-buildings-section"
          className="pt-2 space-y-2 border-t border-[#caa15a]/25"
        >
          <div className="flex items-center justify-between px-1 text-[10.5px] font-bold text-[#b8a990]">
            <span className="inline-flex items-center gap-1.5">
              <AoH3GlyphSvg name="lock" className="w-3 h-3 text-[#caa15a]" />
              <span>Teknolojiyle Açılacak İleri Yapılar</span>
            </span>
            <span className="font-mono-num">{lockedTechBuildings.length}</span>
          </div>
          {lockedTechBuildings.map((bld) => {
            const techDef = techTree.find((t) => t.id === bld.requiredTechId);
            const techName = techDef?.shortTitle || techDef?.name || bld.requiredTechId;
            return (
              <div
                key={bld.id}
                data-testid={`construction-locked-tech-${bld.id}`}
                className="rounded-xl border border-[#caa15a]/20 bg-[#120e0a]/90 px-3 py-2 flex items-center justify-between gap-2.5 opacity-80"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#1a140e] border border-[#caa15a]/25 flex items-center justify-center shrink-0">
                    <AoH3GlyphSvg
                      name={BUILDING_GLYPH_MAP[bld.id] || 'hammer'}
                      className="w-4 h-4 text-[#caa15a]/80"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#e5dac4] truncate">
                      {getBuildingDisplayName(bld, gameMode)}
                    </div>
                    <div className="text-[10px] text-[#a7977d] truncate">
                      Teknoloji: <strong className="text-[#e0b86e]">{techName}</strong> · {bld.effectSummary}
                    </div>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#1b1510] border border-[#caa15a]/25 text-[10px] font-bold text-[#b8a990] shrink-0">
                  <AoH3GlyphSvg name="lock" className="w-3 h-3" />
                  <span>Ar-Ge</span>
                </span>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
};

export const ConstructionCityPickerToolbar: React.FC<{
  plan?: AffordableBatchBuildPlan;
  onBack: () => void;
  onReview: () => void;
}> = ({ plan, onBack, onReview }) => (
  <div className="flex items-center justify-between gap-2 shrink-0">
    <button
      type="button"
      data-testid="construction-back-btn"
      onClick={onBack}
      className="min-h-[34px] px-2.5 py-1 rounded-xl bg-[#1b1510] hover:bg-[#271e15] border border-[#caa15a]/40 text-xs font-bold text-[#f3ead7] inline-flex items-center gap-1.5 cursor-pointer"
    >
      <ArrowLeft className="w-3.5 h-3.5 text-[#e0b86e]" />
      <span>Yapılara Dön</span>
    </button>

    {plan && plan.affordableCount > 0 && (
      <button
        type="button"
        data-testid="construction-city-view-build-all-btn"
        onClick={onReview}
        className="min-h-[34px] px-2.5 py-1 rounded-xl bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-110 text-[11px] font-extrabold text-[#14100c] inline-flex items-center gap-1.5 shadow cursor-pointer"
      >
        <Hammer className="w-3.5 h-3.5 shrink-0" />
        <span>
          Toplu İnşa ({plan.affordableCount} Şehir · {plan.totalGoldCost.toLocaleString('tr-TR')}A)
        </span>
      </button>
    )}
  </div>
);

export const ConstructionBatchReviewForItem: React.FC<{
  item: ConstructionCatalogItem;
  plan: AffordableBatchBuildPlan;
  territories: Record<string, Territory>;
  durationMultiplier: number;
  canExecute: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}> = ({
  item,
  plan,
  territories,
  durationMultiplier,
  canExecute,
  onCancel,
  onConfirm,
}) => {
  const sampleDays = plan.affordableTerritoryIds.map((tid) => {
    const t = territories[tid];
    if (item.kind === 'SPECIALTY') return item.baseBuildDays;
    const lvl = t?.buildings?.[item.buildingType] || 0;
    return calculateBuildingConstructionDays(item.baseBuildDays, lvl, durationMultiplier);
  });
  const minDays = sampleDays.length > 0 ? Math.min(...sampleDays) : item.baseBuildDays;
  const maxDays = sampleDays.length > 0 ? Math.max(...sampleDays) : item.baseBuildDays;
  const durationLabel = minDays === maxDays ? `${minDays} gün` : `${minDays}–${maxDays} gün`;
  const cityNames = plan.affordableTerritoryIds
    .slice(0, 5)
    .map((tid) => cleanProvinceName(territories[tid]?.name || tid));

  return (
    <div
      data-testid="construction-batch-review"
      className="rounded-xl border border-[#e0b86e]/65 bg-[#1b150e] p-2.5 space-y-2 text-[11px] text-[#e6dcc9] shrink-0 shadow-lg"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-display font-bold text-[#faf3e3]">
          Toplu İnşa Onayı · {item.title}
        </span>
        <span className="font-mono-num text-[10.5px] font-bold text-[#e0b86e]">
          {plan.affordableCount} Şehir
        </span>
      </div>

      <div className="grid grid-cols-2 gap-1.5 font-mono-num text-[10.5px]">
        <div className="rounded-lg bg-[#120e0a] border border-[#caa15a]/25 px-2 py-1">
          <div className="text-[9.5px] font-sans text-[#b8a990]">Toplam bedel</div>
          <div className="font-extrabold text-[#f3d285]">
            {plan.totalGoldCost.toLocaleString('tr-TR')} A
            {plan.totalLegacyCost > 0 ? ` · ${plan.totalLegacyCost.toLocaleString('tr-TR')} M` : ''}
          </div>
        </div>
        <div className="rounded-lg bg-[#120e0a] border border-[#caa15a]/25 px-2 py-1">
          <div className="text-[9.5px] font-sans text-[#b8a990]">İnşaat süresi</div>
          <div className="font-extrabold text-[#f3ead7]">{durationLabel}</div>
        </div>
      </div>

      {cityNames.length > 0 && (
        <div className="text-[10px] text-[#c7b9a2] truncate">
          Hedefler: {cityNames.join(', ')}
          {plan.affordableTerritoryIds.length > cityNames.length
            ? ` +${plan.affordableTerritoryIds.length - cityNames.length}`
            : ''}
        </div>
      )}

      <div className="flex items-center justify-end gap-1.5 pt-0.5">
        <button
          type="button"
          data-testid="construction-batch-cancel"
          onClick={onCancel}
          className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#14100c] hover:bg-[#221b13] border border-[#caa15a]/30 text-[11px] font-bold text-[#d8cbb5] cursor-pointer"
        >
          Vazgeç
        </button>
        <button
          type="button"
          data-testid="construction-batch-confirm"
          disabled={!canExecute || plan.affordableCount === 0}
          onClick={onConfirm}
          className="min-h-[32px] px-3 py-1 rounded-lg bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-110 disabled:opacity-50 text-[11px] font-extrabold text-[#14100c] inline-flex items-center gap-1 cursor-pointer"
        >
          <Check className="w-3.5 h-3.5" />
          <span>Onayla ve Başlat</span>
        </button>
      </div>
    </div>
  );
};

