import React from 'react';
import { Check, ChevronRight, Clock, Hammer, Info } from 'lucide-react';
import type { GameModeId, Nation, Territory } from '../../types/game';
import { getTechTreeForMode } from '../../data/world2026Data';
import type { NationEnergyProfile } from '../../engine/energyAndConstructionEngine';
import { previewLocalBuildingImpact } from '../../engine/buildingImpactPreview';
import { BUILDING_MAINTENANCE_GOLD_PER_LEVEL } from '../../engine/simulationEngine';
import type { AffordableBatchBuildPlan } from '../../engine/constructionBatchHelper';
import { cleanProvinceName } from '../../utils/formatters';
import { AoH3PaintedEmblem } from '../common/AoH3PaintedEmblem';
import { VisualEffectStrip } from '../common/VisualEffectChips';
import {
  CATEGORY_LABEL_MAP,
  ConstructionCatalogItem,
} from './ConstructionDrawerSubparts';

export interface CatalogItemStats {
  builtCount: number;
  maxedCount?: number;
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
  onOpenBatchReview?: (item: ConstructionCatalogItem) => void;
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
  playerNation,
  selectedTerritory,
  gameMode,
  onImageError,
  onPointerDown,
  onPointerMove,
  onCancelHold,
  onSelectItem,
  onOpenBatchReview,
  onToggleInfo,
}) => {
  const hasActiveBuild = stats.queuedCount > 0;
  const isAllMaxed =
    stats.eligibleTotal > 0 &&
    (stats.maxedCount ?? 0) >= stats.eligibleTotal &&
    stats.batchPlan.eligibleCount === 0 &&
    stats.queuedCount === 0;
  const isAllQueued =
    stats.eligibleTotal > 0 &&
    stats.batchPlan.eligibleCount === 0 &&
    stats.queuedCount > 0;
  const primaryCategoryLabel = CATEGORY_LABEL_MAP[item.categories[0]] || 'Ekonomi';
  const maint =
    item.kind === 'BUILDING'
      ? BUILDING_MAINTENANCE_GOLD_PER_LEVEL[item.buildingType] ?? 0.5
      : null;
  const monthlyMaint = maint !== null ? Math.round(maint * 30) : null;
  const hasBatchQuickBtn = Boolean(
    onOpenBatchReview && stats.batchPlan.affordableCount > 0
  );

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
      {/* Main Interactive Card Button (Click = City Picker, Hold = Build All Affordable) */}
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
        className="relative w-full text-left flex flex-col cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e0b86e]"
      >
        {/* Compact Hero Building Artwork with Overlaid Building Title & Effect Details */}
        <div
          data-testid={`construction-artwork-${item.id}`}
          className="relative w-full h-[76px] sm:h-[82px] lg:h-[104px] shrink-0 overflow-hidden"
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
            className="absolute inset-0 bg-gradient-to-t from-[#0d0a07]/96 via-[#0d0a07]/58 to-black/30 pointer-events-none"
          />

          {/* Top-left compact built ratio badge (text-only, no icons) */}
          <div className="absolute top-1 left-1 z-10 flex items-center gap-1 pr-7">
            <div className="bg-black/75 px-1.5 py-0.5 rounded border border-[#caa15a]/45 text-[9px] font-bold text-[#f3ead7] leading-none">
              <span className="font-mono-num tabular-nums text-[#e0b86e]">
                {stats.builtCount}/{stats.eligibleTotal}
              </span>
            </div>
            <span className="hidden xl:inline text-[9px] font-bold text-[#f3ead7] bg-black/70 border border-white/10 px-1.5 py-0.5 rounded truncate max-w-[82px] leading-none">
              {primaryCategoryLabel}
            </span>
            {item.kind === 'BUILDING' && item.requiresCoastal && (
              <span className="text-[8.5px] font-bold text-sky-200 bg-sky-950/85 border border-sky-400/45 px-1 py-0.5 rounded truncate max-w-[72px] leading-none">
                Kıyı
              </span>
            )}
          </div>

          {/* Building title & concrete effects overlaid directly on top of artwork */}
          <div
            data-testid={`construction-artwork-overlay-${item.id}`}
            className="absolute inset-x-0 bottom-0 z-10 px-1.5 sm:px-2 pb-1 pt-2 flex flex-col gap-0.5"
          >
            <div className="flex items-baseline justify-between gap-1">
              <h3 className="font-display text-[11px] sm:text-[11.5px] lg:text-[13px] font-bold text-[#faf3e3] leading-tight truncate drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
                {item.title}
              </h3>
              {monthlyMaint !== null && (
                <span className="hidden lg:inline text-[9px] font-mono-num tabular-nums font-bold text-[#e6d5b8] bg-black/65 px-1 py-0.5 rounded border border-[#caa15a]/30 shrink-0 leading-none">
                  -{monthlyMaint.toLocaleString('tr-TR')}A/ay
                </span>
              )}
            </div>
            <VisualEffectStrip summary={item.numericBonuses.join(' · ')} showIcons={false} stacked />
          </div>

          {hasActiveBuild && !isHoldingThis && (
            <div className="absolute bottom-0 inset-x-0 h-1 bg-black/75 z-20">
              <div
                className="h-full bg-emerald-400 origin-left"
                style={{
                  transform: `scaleX(${Math.max(0.12, stats.maxPct / 100)})`,
                }}
              />
            </div>
          )}
        </div>

        {/* Ultra-Compact Footer: Price, Duration, or Completed/In-Progress State */}
        <div
          data-testid={`construction-card-footer-${item.id}`}
          className={`w-full min-h-[28px] px-1.5 sm:px-2 py-1 flex items-center justify-between gap-1 bg-[#14100b] border-t border-[#caa15a]/25 ${
            hasBatchQuickBtn ? 'pr-[58px] lg:pr-[82px]' : ''
          }`}
        >
          {isAllMaxed ? (
            <div className="flex items-center gap-1 text-[9.5px] sm:text-[10px] font-bold text-emerald-300 truncate">
              <Check className="w-3 h-3 text-emerald-400 shrink-0" />
              <span className="truncate">Azami</span>
            </div>
          ) : isAllQueued ? (
            <div className="flex items-center gap-1 text-[9.5px] sm:text-[10px] font-mono-num tabular-nums font-bold text-emerald-300 truncate">
              <Hammer className="w-3 h-3 text-emerald-400 shrink-0" />
              <span className="truncate">
                {stats.queuedCount} İnşada{stats.maxPct > 0 ? ` %${stats.maxPct}` : ''}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-[10px] sm:text-[10.5px] font-mono-num tabular-nums text-[#f0e4cc] min-w-0 truncate">
              <span className="inline-flex items-center gap-1 text-[#f3d285] font-extrabold whitespace-nowrap">
                <AoH3PaintedEmblem id="gold" size="2xs" />
                <span className="lg:hidden">{displayCost}A</span>
                <span className="hidden lg:inline">{displayCost} Altın</span>
              </span>
              <span aria-hidden="true" className="text-[#caa15a]/40">·</span>
              <span className="inline-flex items-center gap-0.5 font-bold text-[#efe4cf] whitespace-nowrap">
                <Clock className="w-3 h-3 text-[#caa15a] shrink-0 hidden xl:inline" />
                <span className="lg:hidden">{displayDays}g</span>
                <span className="hidden lg:inline">{displayDays} gün</span>
              </span>
            </div>
          )}

          {!hasBatchQuickBtn && !isAllMaxed && (
            <ChevronRight className="w-3.5 h-3.5 text-[#f3d285] shrink-0" />
          )}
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
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-0.5 px-1.5 text-center bg-black/50">
              <span className="font-mono-num tabular-nums text-sm font-black text-[#fff7e2] drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
                %{holdPct}
              </span>
              <span className="text-[9px] font-extrabold text-[#faf3e3] bg-black/80 px-1.5 py-0.5 rounded border border-[#e0b86e]/60 truncate max-w-full">
                {stats.batchPlan.affordableCount > 0
                  ? `${stats.batchPlan.affordableCount} Şehir · ${stats.batchPlan.totalGoldCost.toLocaleString('tr-TR')}A`
                  : 'Yetersiz Altın'}
              </span>
            </div>
          </div>
        )}

        {/* Brief Completion Flash */}
        {flashLabel && !isHoldingThis && (
          <div
            data-testid="construction-batch-flash"
            className="absolute inset-0 z-20 bg-emerald-950/88 flex items-center justify-center px-2 pointer-events-none"
          >
            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-emerald-200 truncate">
              <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="truncate">{flashLabel}</span>
            </span>
          </div>
        )}
      </button>

      {/* Direct 1-Click Bulk Build Button (positioned in footer right without nesting buttons) */}
      {hasBatchQuickBtn && !isInfoOpen && (
        <button
          type="button"
          data-testid={`construction-quick-batch-${item.id}`}
          title={`${stats.batchPlan.affordableCount} uygun şehirde toplu inşa önizlemesi`}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onOpenBatchReview?.(item);
          }}
          className="absolute bottom-[3px] right-1 z-30 min-h-[22px] px-1.5 py-0.5 rounded-md bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-110 text-[9.5px] font-extrabold font-mono-num tabular-nums text-[#14100c] inline-flex items-center gap-0.5 shadow cursor-pointer"
        >
          <Hammer className="w-2.5 h-2.5 shrink-0" />
          <span className="lg:hidden">{stats.batchPlan.affordableCount}</span>
          <span className="hidden lg:inline">Toplu ({stats.batchPlan.affordableCount})</span>
        </button>
      )}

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
        className={`absolute top-1 right-1 z-30 w-6 h-6 rounded-md border flex items-center justify-center transition-colors cursor-pointer ${
          isInfoOpen
            ? 'bg-[#caa15a] border-[#f6d98e] text-[#14100c]'
            : 'bg-black/75 border-[#caa15a]/50 text-[#e0b86e] hover:text-white'
        }`}
      >
        <Info className="w-3 h-3" />
      </button>

      {isInfoOpen && (
        <div
          data-testid={`construction-info-${item.id}`}
          className="px-2 py-1.5 border-t border-[#caa15a]/25 bg-[#100d09] text-[10px] text-[#e6dcc9] leading-snug space-y-1"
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
                  ? 'Sadece kıyı eyaletlerine inşa edilebilir.'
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
                {Math.round(
                  (BUILDING_MAINTENANCE_GOLD_PER_LEVEL[item.buildingType] ?? 0.5) * 30
                ).toLocaleString('tr-TR')}{' '}
                Altın/ay (seviye başına).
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
