import React, { useMemo, useState } from 'react';
import { AlertTriangle, Clock, Shield, Sparkles, Swords, Wrench, X, Zap } from 'lucide-react';
import type {
  ActiveWar,
  DiplomaticRelation,
  GameModeId,
  Nation,
  Territory,
} from '../../../types/game';
import {
  buildResourceRequirementRows,
  computeMaxAffordableTemplateBatches,
  getActiveLandTemplatesForNation,
  getNationAvailableResourceBundle,
  scaleResourceBundleSafe,
} from '../../../engine/customRecruitmentEngine';
import { resolveUnitTemplateStats } from '../../../engine/unitTemplates';
import { classifyUnitTemplateRole } from '../../../engine/unitDesignVisibility';
import { useGameStore } from '../../../store/useGameStore';
import { formatTroopsShort } from '../../../utils/formatters';
import { sound } from '../../../utils/soundEngine';
import { UnitVisualPaintingThumb } from '../../modals/unitDesigner/UnitVisualPaintingThumb';
import { ResourceBottleneckQuickFixBar } from './ResourceBottleneckQuickFixBar';

export interface CustomSingleRecruitListProps {
  playerNation: Nation;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  activeRecruitCity: Territory;
  gameMode: GameModeId;
}

type LandFilterTab = 'ALL' | 'infantry' | 'tank';

function formatCompactVal(val: number): string {
  if (val >= 10000) return `${(val / 1000).toFixed(1).replace(/\.0$/, '')}B`;
  return Math.round(val).toLocaleString('tr-TR');
}

export const CustomSingleRecruitList: React.FC<CustomSingleRecruitListProps> = ({
  playerNation,
  territories,
  relations,
  wars,
  activeRecruitCity,
  gameMode,
}) => {
  const [filter, setFilter] = useState<LandFilterTab>('ALL');
  const recruitFromTemplate = useGameStore((s) => s.recruitFromTemplate);
  const cancelQueuedArmyRecruitment = useGameStore((s) => s.cancelQueuedArmyRecruitment);
  const openUnitDesignerModal = useGameStore((s) => s.openUnitDesignerModal);

  const activeTemplates = useMemo(
    () => getActiveLandTemplatesForNation(playerNation, gameMode),
    [playerNation, gameMode]
  );

  const filteredTemplates = useMemo(
    () =>
      filter === 'ALL'
        ? activeTemplates
        : activeTemplates.filter((t) => t.category === filter),
    [activeTemplates, filter]
  );

  const available = useMemo(
    () =>
      getNationAvailableResourceBundle({
        nation: playerNation,
        territories,
        relations,
        wars,
        gameMode,
      }),
    [playerNation, territories, relations, wars, gameMode]
  );

  const cityQueue = activeRecruitCity.recruitmentQueue || [];

  return (
    <div className="space-y-2.5" data-testid="custom-single-recruit-list">
      {/* Category Filter + Quick Designer Launch */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 px-1">
        <div className="flex items-center gap-1">
          {(
            [
              { id: 'ALL', label: `Tümü (${activeTemplates.length})` },
              {
                id: 'infantry',
                label: `Asker (${activeTemplates.filter((t) => t.category === 'infantry').length})`,
              },
              {
                id: 'tank',
                label: `Tank (${activeTemplates.filter((t) => t.category === 'tank').length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              data-testid={`single-recruit-filter-${tab.id}`}
              onClick={() => {
                sound.playClick();
                setFilter(tab.id);
              }}
              className={`min-h-[34px] px-2.5 rounded-lg text-[10.5px] font-extrabold border transition-colors cursor-pointer ${
                filter === tab.id
                  ? 'bg-[#caa15a] text-[#14100c] border-[#e0b86e]'
                  : 'bg-[#17120d] text-[#d8cbb5] border-[#caa15a]/30 hover:border-[#e0b86e]/60'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          data-testid="single-recruit-open-designer-btn"
          onClick={() => {
            sound.playClick();
            openUnitDesignerModal(filter === 'tank' ? 'tank' : 'infantry');
          }}
          className="min-h-[34px] px-2.5 rounded-lg bg-[#231a11] hover:bg-[#312417] border border-[#e0b86e]/60 text-[#f5d896] text-[10.5px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Wrench className="w-3.5 h-3.5" />
          <span>Tasarımcı</span>
        </button>
      </div>

      {/* Live Multi-Resource Stockpile Strip */}
      <div className="grid grid-cols-5 gap-1 p-1.5 rounded-xl bg-[#130f0b] border border-[#caa15a]/25 text-[9.5px] font-mono-num tabular-nums">
        <div className="px-1.5 py-1 rounded-lg bg-[#1a140e] text-center">
          <div className="text-[#a89a82] text-[8.5px]">Altın</div>
          <div className="font-extrabold text-[#e0b86e]">{formatCompactVal(available.gold)}</div>
        </div>
        <div className="px-1.5 py-1 rounded-lg bg-[#1a140e] text-center">
          <div className="text-[#a89a82] text-[8.5px]">İnsan G.</div>
          <div className="font-extrabold text-emerald-300">{formatCompactVal(available.manpower)}</div>
        </div>
        <div className="px-1.5 py-1 rounded-lg bg-[#1a140e] text-center">
          <div className="text-[#a89a82] text-[8.5px]">Silah</div>
          <div className="font-extrabold text-amber-200">{formatCompactVal(available.weapons)}</div>
        </div>
        <div className="px-1.5 py-1 rounded-lg bg-[#1a140e] text-center">
          <div className="text-[#a89a82] text-[8.5px]">Petrol</div>
          <div className="font-extrabold text-sky-300">{formatCompactVal(available.oil)}</div>
        </div>
        <div className="px-1.5 py-1 rounded-lg bg-[#1a140e] text-center">
          <div className="text-[#a89a82] text-[8.5px]">Tank P.</div>
          <div className="font-extrabold text-orange-300">{formatCompactVal(available.tankParts)}</div>
        </div>
      </div>

      {/* Active Queue in Selected City */}
      {cityQueue.length > 0 && (
        <div
          data-testid="single-recruit-city-queue"
          className="rounded-xl bg-[#16110c] border border-emerald-500/35 p-2 space-y-1.5"
        >
          <div className="flex items-center justify-between text-[10px] font-extrabold text-emerald-300">
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3 h-3" />
              Eğitim Sırası ({cityQueue.length})
            </span>
            <span className="text-[#b8a990] font-normal">İptalde orantılı iade</span>
          </div>
          <div className="space-y-1">
            {cityQueue.slice(0, 4).map((job) => (
              <div
                key={job.id}
                data-testid={`queued-army-item-${job.id}`}
                className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-[#1e1710] border border-[#caa15a]/25 text-[10.5px]"
              >
                <div className="min-w-0 flex-1">
                  <div className="font-extrabold text-[#faf3e3] truncate">
                    {job.label} · +{formatTroopsShort(job.troops)}
                  </div>
                  <div className="text-[9.5px] font-mono-num text-[#b8a990]">
                    {job.progressDays}/{job.totalDays} gün
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    cancelQueuedArmyRecruitment(activeRecruitCity.id, job.id);
                  }}
                  aria-label="Eğitim sırasını iptal et"
                  className="min-w-[32px] min-h-[32px] rounded-lg bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/40 text-rose-200 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Active Custom Unit Cards */}
      <div className="grid grid-cols-1 gap-2.5">
        {filteredTemplates.map((tpl) => {
          const stats = resolveUnitTemplateStats(
            tpl,
            playerNation,
            gameMode,
            activeRecruitCity
          );
          const maxInfo = computeMaxAffordableTemplateBatches({
            template: tpl,
            nation: playerNation,
            territory: activeRecruitCity,
            territories,
            relations,
            wars,
            gameMode,
            maxCap: 20,
          });
          const reqRows1x = buildResourceRequirementRows(stats.unitCost, available);
          const cost3x = scaleResourceBundleSafe(stats.unitCost, 3);
          const canAfford1 =
            !activeRecruitCity.isOccupied &&
            stats.isFullyUnlocked &&
            maxInfo.maxBatches >= 1;
          const canAfford3 =
            !activeRecruitCity.isOccupied &&
            stats.isFullyUnlocked &&
            maxInfo.maxBatches >= 3;
          const canAffordMax =
            !activeRecruitCity.isOccupied &&
            stats.isFullyUnlocked &&
            maxInfo.maxBatches >= 1;

          const missingRows = reqRows1x.filter((r) => !r.isSufficient);
          const isTank = tpl.category === 'tank';
          const role = classifyUnitTemplateRole(tpl, stats);

          return (
            <div
              key={tpl.id}
              data-testid={`custom-recruit-card-${tpl.id}`}
              className={`rounded-2xl bg-[#17120d] border overflow-hidden shadow-lg ${
                canAfford1 ? 'border-[#caa15a]/45' : 'border-rose-500/45'
              }`}
            >
              {/* Oil-Painting Artwork Header */}
              <div className="flex items-stretch gap-2.5 p-2.5 pb-2">
                <UnitVisualPaintingThumb
                  visualId={tpl.iconKey}
                  category={tpl.category}
                  gameMode={gameMode}
                  alt={tpl.name}
                  className="w-[82px] h-[82px] rounded-xl border-[#e0b86e]/50"
                  showScrim
                />

                <div className="min-w-0 flex-1 flex flex-col justify-between gap-1">
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[8.5px] font-extrabold uppercase tracking-wide border ${
                          isTank
                            ? 'bg-orange-950/70 border-orange-500/45 text-orange-200'
                            : 'bg-emerald-950/70 border-emerald-500/45 text-emerald-200'
                        }`}
                      >
                        {isTank ? 'TANK' : 'ASKER'}
                      </span>
                      {tpl.isDefault && (
                        <span className="px-1.5 py-0.5 rounded bg-[#caa15a]/20 border border-[#e0b86e]/50 text-[#f5d896] text-[8.5px] font-extrabold inline-flex items-center gap-0.5">
                          <Sparkles className="w-2.5 h-2.5" />
                          Varsayılan
                        </span>
                      )}
                      {(tpl.version || 1) > 1 && (
                        <span className="px-1.5 py-0.5 rounded bg-sky-950/60 border border-sky-400/40 text-sky-200 text-[8.5px] font-mono-num font-bold">
                          v{tpl.version}
                        </span>
                      )}
                    </div>
                    <h4
                      data-testid={`custom-recruit-name-${tpl.id}`}
                      className="font-display text-[13.5px] font-extrabold text-[#faf3e3] leading-tight truncate mt-1"
                      title={tpl.name}
                    >
                      {tpl.name}
                    </h4>
                    <div
                      className={`text-[10px] font-semibold truncate ${
                        role.tone === 'emerald'
                          ? 'text-emerald-300/90'
                          : role.tone === 'rose'
                          ? 'text-rose-300/90'
                          : role.tone === 'sky'
                          ? 'text-sky-300/90'
                          : 'text-[#d9be86]'
                      }`}
                    >
                      {role.labelTr}
                    </div>
                  </div>

                  {/* Live Calculated Combat Stats */}
                  <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono-num tabular-nums">
                    <span className="inline-flex items-center gap-1 text-rose-300 font-bold">
                      <Swords className="w-3 h-3" />
                      {Math.round(stats.attack)}
                    </span>
                    <span className="inline-flex items-center gap-1 text-sky-300 font-bold">
                      <Shield className="w-3 h-3" />
                      {Math.round(stats.defense)}
                    </span>
                    <span className="inline-flex items-center gap-1 text-amber-200 font-bold">
                      <Zap className="w-3 h-3" />
                      {stats.speed.toFixed(1)}
                    </span>
                    {isTank && stats.armor > 0 && (
                      <span className="text-orange-300 font-bold">
                        Zırh {Math.round(stats.armor)}
                      </span>
                    )}
                    <span className="text-[#b8a990] ml-auto">
                      {stats.buildDays}g · +1.000
                    </span>
                  </div>
                </div>
              </div>

              {/* Real-Time Required vs. Available Multi-Resource Grid */}
              <div className="px-2.5 pb-2 space-y-1.5">
                <div
                  data-testid={`custom-recruit-resources-${tpl.id}`}
                  className="grid grid-cols-2 gap-1.5"
                >
                  {reqRows1x.map((row) => (
                    <div
                      key={row.key}
                      data-testid={`resource-chip-${tpl.id}-${row.key}`}
                      data-insufficient={row.isSufficient ? 'false' : 'true'}
                      className={`px-2 py-1 rounded-lg border text-[10px] font-mono-num tabular-nums flex items-center justify-between gap-1 ${
                        row.isSufficient
                          ? 'bg-[#120e0a] border-[#caa15a]/25 text-[#d8cbb5]'
                          : 'bg-rose-950/75 border-rose-500/75 text-rose-200 font-extrabold'
                      }`}
                    >
                      <span className="truncate">{row.shortLabel}</span>
                      <span className="shrink-0">
                        <span className={row.isSufficient ? 'text-[#faf3e3] font-bold' : 'text-rose-200'}>
                          {formatCompactVal(row.required)}
                        </span>
                        <span className="opacity-65">/{formatCompactVal(row.available)}</span>
                      </span>
                    </div>
                  ))}
                </div>

                {/* Deficit or Bottleneck Warning Banner */}
                {!stats.isFullyUnlocked ? (
                  <div className="px-2 py-1 rounded-lg bg-rose-950/65 border border-rose-500/50 text-[10px] font-bold text-rose-200 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>Bazı ekipmanların teknolojisi henüz açılmamış.</span>
                  </div>
                ) : missingRows.length > 0 ? (
                  <div
                    data-testid={`custom-recruit-deficit-${tpl.id}`}
                    className="px-2 py-1.5 rounded-lg bg-rose-950/70 border border-rose-500/60 text-[10px] font-extrabold text-rose-200 space-y-1"
                  >
                    <div className="flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-rose-300" />
                      <span className="truncate">
                        Yetersiz: {missingRows.map((m) => `${m.label} (-${formatCompactVal(m.deficit)})`).join(' · ')}
                      </span>
                    </div>
                    <ResourceBottleneckQuickFixBar
                      resourceKey={missingRows[0].key}
                      targetTerritoryId={activeRecruitCity.id}
                      compact
                    />
                  </div>
                ) : maxInfo.bottleneckNoteTr && maxInfo.limitingResourceKey !== 'gold' ? (
                  <div
                    data-testid={`custom-recruit-bottleneck-${tpl.id}`}
                    className="px-2 py-1.5 rounded-lg bg-amber-950/55 border border-amber-500/45 text-[10px] font-bold text-amber-200 space-y-1"
                  >
                    <div className="flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-300" />
                      <span className="truncate">{maxInfo.bottleneckNoteTr}</span>
                    </div>
                    <ResourceBottleneckQuickFixBar
                      resourceKey={maxInfo.limitingResourceKey}
                      targetTerritoryId={activeRecruitCity.id}
                      compact
                    />
                  </div>
                ) : null}

                {/* Touch-Safe Recruitment Buttons (>=44px height) */}
                <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                  <button
                    type="button"
                    disabled={!canAfford1}
                    data-testid={`custom-recruit-1x-${tpl.id}`}
                    onClick={() => recruitFromTemplate(activeRecruitCity.id, tpl.id, 1)}
                    className={`min-h-[44px] px-2 py-1 rounded-xl border text-center transition-colors ${
                      canAfford1
                        ? 'bg-[#221a12] hover:bg-[#312519] border-[#caa15a]/55 text-[#faf3e3] cursor-pointer'
                        : 'bg-[#120e0a] border-rose-500/35 text-rose-300/60 cursor-not-allowed'
                    }`}
                  >
                    <div className="text-[11px] font-extrabold leading-tight">+1.000</div>
                    <div className="text-[9.5px] font-mono-num tabular-nums opacity-85 leading-tight">
                      {stats.unitCost.gold.toLocaleString('tr-TR')}A
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={!canAfford3}
                    data-testid={`custom-recruit-3x-${tpl.id}`}
                    onClick={() => recruitFromTemplate(activeRecruitCity.id, tpl.id, 3)}
                    className={`min-h-[44px] px-2 py-1 rounded-xl border text-center transition-colors ${
                      canAfford3
                        ? 'bg-[#221a12] hover:bg-[#312519] border-[#caa15a]/55 text-[#e0b86e] cursor-pointer'
                        : 'bg-[#120e0a] border-[#3a2f22] text-[#6e624f] cursor-not-allowed'
                    }`}
                  >
                    <div className="text-[11px] font-extrabold leading-tight">+3.000</div>
                    <div className="text-[9.5px] font-mono-num tabular-nums opacity-85 leading-tight">
                      {cost3x.gold.toLocaleString('tr-TR')}A
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={!canAffordMax}
                    data-testid={`custom-recruit-max-${tpl.id}`}
                    onClick={() =>
                      recruitFromTemplate(
                        activeRecruitCity.id,
                        tpl.id,
                        Math.max(1, maxInfo.maxBatches)
                      )
                    }
                    className={`min-h-[44px] px-2 py-1 rounded-xl text-center transition-colors ${
                      canAffordMax
                        ? 'bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-105 text-[#14100c] shadow cursor-pointer'
                        : 'bg-[#120e0a] border border-rose-500/35 text-rose-300/60 cursor-not-allowed'
                    }`}
                  >
                    <div className="text-[11px] font-extrabold leading-tight">
                      {canAffordMax ? `Maks (${maxInfo.maxBatches})` : 'Yetersiz'}
                    </div>
                    <div className="text-[9.5px] font-mono-num tabular-nums font-bold opacity-90 leading-tight">
                      {canAffordMax
                        ? `+${formatTroopsShort(maxInfo.maxBatches * 1000)}`
                        : maxInfo.limitingResourceLabel || 'Kaynak'}
                    </div>
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
