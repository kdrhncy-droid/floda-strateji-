import React, { useMemo } from 'react';
import { AlertTriangle, Anchor, Clock, Shield, Sparkles, Swords, Wrench, X, Zap } from 'lucide-react';
import type { GameModeId, Nation, Territory } from '../../../types/game';
import {
  buildResourceRequirementRows,
  computeMaxAffordableTemplateBatches,
  getNationAvailableResourceBundle,
} from '../../../engine/customRecruitmentEngine';
import {
  getRecruitableTemplatesForCategory,
  resolveUnitTemplateStats,
} from '../../../engine/unitTemplates';
import { useGameStore } from '../../../store/useGameStore';
import { sound } from '../../../utils/soundEngine';
import { UnitVisualPaintingThumb } from '../../modals/unitDesigner/UnitVisualPaintingThumb';
import { ResourceBottleneckQuickFixBar } from './ResourceBottleneckQuickFixBar';

export interface CustomNavalTemplateListProps {
  playerNation: Nation;
  territories: Record<string, Territory>;
  activePort: Territory;
  gameMode: GameModeId;
}

function fmtNum(val: number): string {
  if (val >= 10000) return `${(val / 1000).toFixed(1).replace(/\.0$/, '')}B`;
  return Math.round(val).toLocaleString('tr-TR');
}

export const CustomNavalTemplateList: React.FC<CustomNavalTemplateListProps> = ({
  playerNation,
  territories,
  activePort,
  gameMode,
}) => {
  const relations = useGameStore((s) => s.relations);
  const wars = useGameStore((s) => s.wars);
  const recruitFromTemplate = useGameStore((s) => s.recruitFromTemplate);
  const cancelQueuedNavalConstruction = useGameStore(
    (s) => s.cancelQueuedNavalConstruction
  );
  const openUnitDesignerModal = useGameStore((s) => s.openUnitDesignerModal);

  const navalTemplates = useMemo(
    () => getRecruitableTemplatesForCategory(playerNation, 'naval', gameMode),
    [playerNation, gameMode]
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

  const shipyardLvl = activePort.buildings?.shipyard || 0;
  const navalQueue = activePort.navalBuildQueue || [];

  return (
    <div className="space-y-2.5" data-testid="custom-naval-template-list">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#f3ead7]">
          <Anchor className="w-3.5 h-3.5 text-sky-300" />
          <span>Aktif Donanma Tasarımları ({navalTemplates.length})</span>
        </div>
        <button
          type="button"
          data-testid="naval-open-designer-btn"
          onClick={() => {
            sound.playClick();
            openUnitDesignerModal('naval');
          }}
          className="min-h-[34px] px-2.5 rounded-lg bg-[#231a11] hover:bg-[#312417] border border-[#e0b86e]/60 text-[#f5d896] text-[10.5px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Wrench className="w-3.5 h-3.5" />
          <span>Gemi Tasarla</span>
        </button>
      </div>

      {/* Live Naval Resource Strip */}
      <div className="grid grid-cols-4 gap-1 p-1.5 rounded-xl bg-[#130f0b] border border-[#caa15a]/25 text-[9.5px] font-mono-num tabular-nums">
        <div className="px-1.5 py-1 rounded-lg bg-[#1a140e] text-center">
          <div className="text-[#a89a82] text-[8.5px]">Altın</div>
          <div className="font-extrabold text-[#e0b86e]">{fmtNum(available.gold)}</div>
        </div>
        <div className="px-1.5 py-1 rounded-lg bg-[#1a140e] text-center">
          <div className="text-[#a89a82] text-[8.5px]">İnsan G.</div>
          <div className="font-extrabold text-emerald-300">{fmtNum(available.manpower)}</div>
        </div>
        <div className="px-1.5 py-1 rounded-lg bg-[#1a140e] text-center">
          <div className="text-[#a89a82] text-[8.5px]">Petrol</div>
          <div className="font-extrabold text-sky-300">{fmtNum(available.oil)}</div>
        </div>
        <div className="px-1.5 py-1 rounded-lg bg-[#1a140e] text-center">
          <div className="text-[#a89a82] text-[8.5px]">Deniz P.</div>
          <div className="font-extrabold text-cyan-300">{fmtNum(available.navalParts)}</div>
        </div>
      </div>

      {/* Active Naval Shipyard Queue */}
      {navalQueue.length > 0 && (
        <div
          data-testid="naval-build-queue-panel"
          className="rounded-xl bg-[#111820] border border-sky-500/40 p-2 space-y-1.5"
        >
          <div className="flex items-center justify-between text-[10px] font-extrabold text-sky-300">
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3 h-3" />
              Tersane İnşa Sırası ({navalQueue.length})
            </span>
            <span className="text-[#9cb4c9] font-normal">İptalde orantılı iade</span>
          </div>
          {navalQueue.slice(0, 4).map((job) => (
            <div
              key={job.id}
              data-testid={`queued-naval-item-${job.id}`}
              className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-[#17222d] border border-sky-400/25 text-[10.5px]"
            >
              <div className="min-w-0 flex-1">
                <div className="font-extrabold text-[#faf3e3] truncate">
                  {job.count}x {job.label}
                </div>
                <div className="text-[9.5px] font-mono-num text-sky-200/80">
                  {job.progressDays}/{job.totalDays} gün
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  cancelQueuedNavalConstruction(activePort.id, job.id);
                }}
                aria-label="Gemi inşasını iptal et"
                className="min-w-[32px] min-h-[32px] rounded-lg bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/40 text-rose-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Custom Naval Template Cards */}
      <div className="grid grid-cols-1 gap-2.5">
        {navalTemplates.map((tpl) => {
          const stats = resolveUnitTemplateStats(
            tpl,
            playerNation,
            gameMode,
            activePort
          );
          const maxInfo = computeMaxAffordableTemplateBatches({
            template: tpl,
            nation: playerNation,
            territory: activePort,
            territories,
            relations,
            wars,
            gameMode,
            maxCap: 5,
          });
          const reqRows = buildResourceRequirementRows(stats.unitCost, available);
          const missingRows = reqRows.filter((r) => !r.isSufficient);
          const hasShipyard = shipyardLvl >= 1 && !activePort.isOccupied;
          const canBuild1 = hasShipyard && stats.isFullyUnlocked && maxInfo.maxBatches >= 1;
          const canBuild2 = hasShipyard && stats.isFullyUnlocked && maxInfo.maxBatches >= 2;
          const canBuild3 = hasShipyard && stats.isFullyUnlocked && maxInfo.maxBatches >= 3;

          const shipClassLabel =
            tpl.navalShipClass === 'heavy'
              ? 'AĞIR SINIF'
              : tpl.navalShipClass === 'fast'
              ? 'SERİ SINIF'
              : 'MENZİLLİ SINIF';

          return (
            <div
              key={tpl.id}
              data-testid={`custom-naval-card-${tpl.id}`}
              className={`rounded-2xl bg-[#17120d] border overflow-hidden shadow-lg ${
                canBuild1 ? 'border-[#caa15a]/45' : 'border-rose-500/45'
              }`}
            >
              <div className="flex items-stretch gap-2.5 p-2.5 pb-2">
                <UnitVisualPaintingThumb
                  visualId={tpl.iconKey}
                  category="naval"
                  gameMode={gameMode}
                  alt={tpl.name}
                  className="w-[84px] h-[84px] rounded-xl border-sky-400/40"
                  showScrim
                />

                <div className="min-w-0 flex-1 flex flex-col justify-between gap-1">
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-1.5 py-0.5 rounded bg-sky-950/70 border border-sky-400/45 text-sky-200 text-[8.5px] font-extrabold uppercase tracking-wide">
                        {shipClassLabel}
                      </span>
                      {tpl.isDefault && (
                        <span className="px-1.5 py-0.5 rounded bg-[#caa15a]/20 border border-[#e0b86e]/50 text-[#f5d896] text-[8.5px] font-extrabold inline-flex items-center gap-0.5">
                          <Sparkles className="w-2.5 h-2.5" />
                          Varsayılan
                        </span>
                      )}
                    </div>
                    <h4
                      data-testid={`custom-naval-name-${tpl.id}`}
                      className="font-display text-[13.5px] font-extrabold text-[#faf3e3] leading-tight truncate mt-1"
                      title={tpl.name}
                    >
                      {tpl.name}
                    </h4>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono-num tabular-nums">
                    <span className="inline-flex items-center gap-1 text-rose-300 font-bold">
                      <Swords className="w-3 h-3" />
                      {Math.round(stats.attack)}
                    </span>
                    <span className="inline-flex items-center gap-1 text-sky-300 font-bold">
                      <Shield className="w-3 h-3" />
                      {Math.round(stats.defense)}
                    </span>
                    <span className="text-emerald-300 font-bold">
                      Gövde {Math.round(stats.hullHp)}
                    </span>
                    <span className="inline-flex items-center gap-1 text-amber-200 font-bold">
                      <Zap className="w-3 h-3" />
                      {stats.speed.toFixed(1)}
                    </span>
                    <span className="text-[#b8a990] ml-auto">{stats.buildDays}g</span>
                  </div>
                </div>
              </div>

              <div className="px-2.5 pb-2.5 space-y-1.5">
                <div className="grid grid-cols-2 gap-1.5">
                  {reqRows.map((row) => (
                    <div
                      key={row.key}
                      data-testid={`naval-resource-chip-${tpl.id}-${row.key}`}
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
                          {fmtNum(row.required)}
                        </span>
                        <span className="opacity-65">/{fmtNum(row.available)}</span>
                      </span>
                    </div>
                  ))}
                </div>

                {!hasShipyard ? (
                  <div className="px-2 py-1.5 rounded-lg bg-amber-950/60 border border-amber-500/45 text-[10px] font-bold text-amber-200 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>Gemi inşası için bu kıyı limanında en az Sv.1 Tersane gerekli.</span>
                    </div>
                    <ResourceBottleneckQuickFixBar
                      resourceKey="navalParts"
                      targetTerritoryId={activePort.id}
                      compact
                    />
                  </div>
                ) : missingRows.length > 0 ? (
                  <div className="px-2 py-1.5 rounded-lg bg-rose-950/70 border border-rose-500/60 text-[10px] font-extrabold text-rose-200 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-rose-300" />
                      <span className="truncate">
                        Yetersiz: {missingRows.map((m) => `${m.label} (-${fmtNum(m.deficit)})`).join(' · ')}
                      </span>
                    </div>
                    <ResourceBottleneckQuickFixBar
                      resourceKey={missingRows[0].key}
                      targetTerritoryId={activePort.id}
                      compact
                    />
                  </div>
                ) : maxInfo.bottleneckNoteTr && maxInfo.limitingResourceKey !== 'gold' ? (
                  <div className="px-2 py-1.5 rounded-lg bg-amber-950/55 border border-amber-500/45 text-[10px] font-bold text-amber-200 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-300" />
                      <span className="truncate">{maxInfo.bottleneckNoteTr}</span>
                    </div>
                    <ResourceBottleneckQuickFixBar
                      resourceKey={maxInfo.limitingResourceKey}
                      targetTerritoryId={activePort.id}
                      compact
                    />
                  </div>
                ) : null}

                <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                  {(
                    [
                      { count: 1, ok: canBuild1, label: '1 Gemi' },
                      { count: 2, ok: canBuild2, label: '2 Gemi' },
                      { count: 3, ok: canBuild3, label: '3 Gemi' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.count}
                      type="button"
                      disabled={!opt.ok}
                      data-testid={`custom-naval-build-${opt.count}-${tpl.id}`}
                      onClick={() => recruitFromTemplate(activePort.id, tpl.id, opt.count)}
                      className={`min-h-[44px] px-2 py-1 rounded-xl border text-center transition-colors ${
                        opt.ok
                          ? opt.count === 1
                            ? 'bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-105 text-[#14100c] border-[#e0b86e] font-extrabold cursor-pointer shadow'
                            : 'bg-[#221a12] hover:bg-[#312519] border-[#caa15a]/55 text-[#faf3e3] cursor-pointer'
                          : 'bg-[#120e0a] border-rose-500/30 text-rose-300/55 cursor-not-allowed'
                      }`}
                    >
                      <div className="text-[11px] font-extrabold leading-tight">{opt.label}</div>
                      <div className="text-[9.5px] font-mono-num tabular-nums opacity-85 leading-tight">
                        {(stats.unitCost.gold * opt.count).toLocaleString('tr-TR')}A
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
