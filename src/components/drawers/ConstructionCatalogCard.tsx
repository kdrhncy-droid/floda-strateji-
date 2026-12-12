import React from 'react';
import { Check, ChevronRight, Info } from 'lucide-react';
import type { GameModeId, Nation, Territory } from '../../types/game';
import { getTechTreeForMode } from '../../data/world2026Data';
import type { NationEnergyProfile } from '../../engine/energyAndConstructionEngine';
import { previewLocalBuildingImpact } from '../../engine/buildingImpactPreview';
import { BUILDING_MAINTENANCE_GOLD_PER_LEVEL } from '../../engine/simulationEngine';
import type { AffordableBatchBuildPlan } from '../../engine/constructionBatchHelper';
import { cleanProvinceName } from '../../utils/formatters';
import { AoH3PaintedEmblem } from '../common/AoH3PaintedEmblem';
import { AoH3GlyphSvg, ResourceSvg } from '../illustrations/AoH3Illustrations';
import {
  BuildingCardEffectFooter,
  CATEGORY_LABEL_MAP,
  ConstructionCatalogItem,
} from './ConstructionDrawerSubparts';

export interface CatalogItemStats {
  builtCount: number;
  eligibleTotal: number;
  queuedCount: number;
  maxPct: number;
  batchPlan: AffordableBatchBuildPlan;
}

function getCityBeforeAfterGain(
  item: ConstructionCatalogItem,
  t: Territory,
  nation: Nation,
  isMaxed: boolean
): string {
  if (isMaxed) return 'Azami seviye';
  if (!t || !nation) return '—';
  const building = item.kind === 'BUILDING' ? item.buildingType : item.option.buildingBoost;
  const extraBaseGdp = item.kind === 'SPECIALTY' ? item.option.gdpBonus : 0;
  const { before, after } = previewLocalBuildingImpact(t, nation, building, extraBaseGdp);
  const formatMult = (value: number) =>
    (value ?? 1).toLocaleString('tr-TR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  return `Yerel üretim ${before.effectiveDailyGdp ?? 0} → ${after.effectiveDailyGdp ?? 0} · Bina çarpanı ${formatMult(before.buildingInvestmentMult)} → ${formatMult(after.buildingInvestmentMult)}`;
}

interface ConstructionCatalogCardProps {
  item: ConstructionCatalogItem;
  stats: CatalogItemStats;
  isSelected: boolean;
  isInfoOpen: boolean;
  isHoldingThis: boolean;
  holdPct: number;
  flashLabel: string | null;
  imgBroken: boolean;
  displayCost: number;
  displayDays: number;
  nationEnergyProfile: NationEnergyProfile;
  playerNation: Nation;
  selectedTerritory: Territory | null;
  gameMode: GameModeId;
  onImageError: (itemId: string) => void;
  onPointerDown: (item: ConstructionCatalogItem, e: React.PointerEvent<HTMLButtonElement>) => void;
  onPointerMove: (e: React.PointerEvent<HTMLButtonElement>) => void;
  onCancelHold: () => void;
  onSelectItem: (item: ConstructionCatalogItem) => void;
  onToggleInfo: (itemId: string) => void;
}

export const ConstructionCatalogCard: React.FC<ConstructionCatalogCardProps> = ({
  item,
  stats,
  isSelected,
  isInfoOpen,
  isHoldingThis,
  holdPct,
  flashLabel,
  imgBroken,
  displayCost,
  displayDays,
  nationEnergyProfile,
  playerNation,
  selectedTerritory,
  gameMode,
  onImageError,
  onPointerDown,
  onPointerMove,
  onCancelHold,
  onSelectItem,
  onToggleInfo,
}) => {
  const hasActiveBuild = stats.queuedCount > 0;
  const primaryCategoryLabel = CATEGORY_LABEL_MAP[item.categories[0]] || 'Ekonomi';

  return (
    <div
      className={`relative rounded-xl border overflow-hidden transition-colors select-none ${
        isHoldingThis
          ? 'bg-[#251d13] border-[#f6d98e] ring-1 ring-[#f6d98e]/80 shadow-xl'
          : isSelected
          ? 'bg-[#201911] border-[#e0b86e]/85 shadow-lg'
          : 'bg-[#17120d] border-[#caa15a]/35 hover:border-[#e0b86e]/70'
      }`}
    >
      {/* Main Interactive Compact Card Button (Click = City Picker, Hold = Build All Affordable) */}
      <button
        type="button"
        data-testid={`construction-item-${item.id}`}
        onPointerDown={(e) => onPointerDown(item, e)}
        onPointerMove={onPointerMove}
        onPointerUp={onCancelHold}
        onPointerCancel={onCancelHold}
        onPointerLeave={onCancelHold}
        onContextMenu={(e) => e.preventDefault()}
        onClick={() => onSelectItem(item)}
        className="relative w-full text-left flex items-stretch cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e0b86e]"
      >
        {/* Compact Left Artwork Thumbnail */}
        <div
          className="relative w-[78px] sm:w-[90px] min-h-[68px] shrink-0 overflow-hidden border-r border-[#caa15a]/25"
          style={{ background: item.artwork.fallbackGradient }}
        >
          {!imgBroken && (
            <img
              src={item.artwork.src}
              alt={item.title}
              loading="eager"
              decoding="sync"
              draggable={false}
              referrerPolicy="no-referrer"
              onError={() => onImageError(item.id)}
              style={{ objectPosition: item.artwork.objectPosition }}
              className="w-full h-full object-cover"
            />
          )}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#120e0a]/90 via-black/25 to-black/35 pointer-events-none"
          />
          <div className="absolute top-1 left-1 z-10 flex items-center gap-1 bg-black/75 px-1.5 py-0.5 rounded border border-[#caa15a]/40 text-[9px] font-bold text-[#f3ead7]">
            {item.kind === 'BUILDING' ? (
              <AoH3GlyphSvg name={item.glyph} className="w-2.5 h-2.5 text-[#e0b86e]" />
            ) : (
              <ResourceSvg resource={item.option.resource} className="w-2.5 h-2.5" />
            )}
            <span className="font-mono-num tabular-nums text-[#e0b86e]">
              {stats.builtCount}/{stats.eligibleTotal}
            </span>
          </div>
          <span className="absolute bottom-1 left-1 z-10 text-[9.5px] font-bold text-[#f3ead7] bg-black/75 px-1.5 py-0.5 rounded truncate max-w-[74px]">
            {primaryCategoryLabel}
          </span>
          {hasActiveBuild && !isHoldingThis && (
            <div className="absolute bottom-0 inset-x-0 h-1 bg-black/75 z-10">
              <div
                className="h-full bg-emerald-400 origin-left"
                style={{
                  transform: `scaleX(${Math.max(0.12, stats.maxPct / 100)})`,
                }}
              />
            </div>
          )}
        </div>

        {/* Right Compact Details Column */}
        <div className="flex-1 min-w-0 px-2.5 py-1.5 flex flex-col justify-center gap-0.5 bg-[#16110c]">
          <div className="flex items-center justify-between gap-1.5 pr-9">
            <h3 className="font-display text-[13px] font-bold text-[#faf3e3] leading-tight truncate">
              {item.title}
            </h3>
            <ChevronRight className="w-3.5 h-3.5 text-[#f3d285] shrink-0" />
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] font-mono-num tabular-nums text-[#f0e4cc] pr-8">
            <span className="inline-flex items-center gap-1 text-[#f3d285] font-extrabold">
              <AoH3PaintedEmblem id="gold" size="2xs" />
              <span>
                {item.kind === 'BUILDING' ? 'Sv.1: ' : ''}
                {displayCost} Altın
              </span>
            </span>
            <span aria-hidden="true">·</span>
            <span>{displayDays} gün</span>
            {hasActiveBuild && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-300 font-bold">
                  {stats.queuedCount} İnşada
                </span>
              </>
            )}
          </div>

          <BuildingCardEffectFooter
            item={item}
            energy={nationEnergyProfile}
            affordableCount={stats.batchPlan.affordableCount}
          />
        </div>

        {/* Press-and-Hold Sweeping Progress Fill (Compositor-Only scaleX) */}
        {isHoldingThis && (
          <div
            data-testid={`construction-hold-progress-${item.id}`}
            className="absolute inset-0 pointer-events-none z-20"
          >
            <div
              className="absolute inset-0 bg-gradient-to-r from-[#caa15a]/55 via-emerald-500/45 to-emerald-400/55 origin-left"
              style={{ transform: `scaleX(${Math.max(0.02, holdPct / 100)})` }}
            />
            <div className="absolute inset-0 flex items-center justify-center gap-2.5 px-3 text-center bg-black/45">
              <span className="font-mono-num tabular-nums text-lg font-black text-[#fff7e2] drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
                %{holdPct}
              </span>
              <span className="text-[10.5px] font-extrabold text-[#faf3e3] bg-black/80 px-2 py-0.5 rounded-lg border border-[#e0b86e]/60">
                {stats.batchPlan.affordableCount > 0
                  ? `Toplu planı incele · ${stats.batchPlan.affordableCount} Şehir · ${stats.batchPlan.totalGoldCost.toLocaleString('tr-TR')}A`
                  : 'Yetersiz Altın / Uygun Şehir Yok'}
              </span>
            </div>
          </div>
        )}

        {/* Brief Completion Flash */}
        {flashLabel && !isHoldingThis && (
          <div
            data-testid="construction-batch-flash"
            className="absolute inset-0 z-20 bg-emerald-950/88 flex items-center justify-center px-3 pointer-events-none"
          >
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-200">
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{flashLabel}</span>
            </span>
          </div>
        )}
      </button>

      {/* Top-Right Compact Info Button (stops propagation cleanly) */}
      <button
        type="button"
        aria-label={`${item.title} detay bilgisi`}
        aria-expanded={isInfoOpen}
        title={item.description}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          onToggleInfo(item.id);
        }}
        className={`absolute top-1.5 right-1.5 z-30 w-7 h-7 [@media(pointer:coarse)]:w-8 [@media(pointer:coarse)]:h-8 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
          isInfoOpen
            ? 'bg-[#caa15a] border-[#f6d98e] text-[#14100c]'
            : 'bg-black/75 border-[#caa15a]/50 text-[#e0b86e] hover:text-white'
        }`}
      >
        <Info className="w-3.5 h-3.5" />
      </button>

      {isInfoOpen && (
        <div
          data-testid={`construction-info-${item.id}`}
          className="px-3 py-2 border-t border-[#caa15a]/25 bg-[#100d09] text-[11.5px] text-[#e6dcc9] leading-snug space-y-1.5"
        >
          <p>
            <strong className="text-[#e0b86e]">Ne işe yarar: </strong>
            {item.description}
          </p>
          {item.kind === 'BUILDING' && (
            <div className="space-y-1 text-[11px] text-[#d5c8b0]">
              <p>
                <strong className="text-[#f3ead7]">Şartlar: </strong>
                {item.requiresCapital
                  ? 'Yalnızca başkentte kurulur.'
                  : item.requiresCoastal
                  ? 'Yalnızca kıyı şehirlerinde kurulur.'
                  : 'Tüm uygun şehirlerde kurulur.'}{' '}
                {item.requiredTechId
                  ? `Teknoloji: ${getTechTreeForMode(gameMode).find((tech) => tech.id === item.requiredTechId)?.name || item.requiredTechId}. `
                  : ''}
                Azami Sv. {item.maxLevel}
                {!item.requiresCapital && (playerNation.capitalInvestmentTier ?? 0) > 0
                  ? ` (+${Math.floor(playerNation.capitalInvestmentTier ?? 0)} Başkent)`
                  : ''}
                .
              </p>
              <p>
                <strong className="text-[#f3ead7]">Bakım: </strong>
                {(BUILDING_MAINTENANCE_GOLD_PER_LEVEL[item.buildingType] ?? 0.5).toLocaleString(
                  'tr-TR'
                )}{' '}
                Altın/gün (seviye başına).
              </p>
              {selectedTerritory?.ownerId === playerNation.id && (
                <p>
                  <strong className="text-[#f3ead7]">
                    {cleanProvinceName(selectedTerritory.name)}:{' '}
                  </strong>
                  {getCityBeforeAfterGain(
                    item,
                    selectedTerritory,
                    playerNation,
                    (selectedTerritory.buildings?.[item.buildingType] || 0) >= item.maxLevel
                  )}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
