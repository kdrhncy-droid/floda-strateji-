import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  Edit3,
  Globe2,
  MapPin,
  Minus,
  Play,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { GameModeId, Nation, Territory } from '../../../types/game';
import {
  ArmyTemplate,
  STARTER_ARMY_TEMPLATES,
  createCustomArmyTemplate,
  resolveArmyTemplateToCustomCounts,
} from '../../../engine/armyTemplates';
import {
  computeBatchTemplatePlan,
  getActiveLandTemplatesForNation,
} from '../../../engine/customRecruitmentEngine';
import { resolveUnitTemplateStats } from '../../../engine/unitTemplates';
import {
  loadSavedArmyTemplates,
  saveArmyTemplates,
} from '../../../services/armyTemplateStorage';
import { useGameStore } from '../../../store/useGameStore';
import { cleanProvinceName, formatTroopsShort } from '../../../utils/formatters';
import { sound } from '../../../utils/soundEngine';
import { UnitVisualPaintingThumb } from '../../modals/unitDesigner/UnitVisualPaintingThumb';

export interface BulkRecruitAndTemplatesPanelProps {
  mode: 'BULK' | 'TEMPLATES';
  playerNation: Nation;
  gameMode: GameModeId;
  activeRecruitCity: Territory;
  ownedProvinces: Territory[];
  setRecruitCityId: (id: string) => void;
  onSwitchToBulkMode: () => void;
  nationalSupply?: { activeTroops: number; totalCapacity: number } | null;
}

function fmtShort(val: number): string {
  if (val >= 10000) return `${(val / 1000).toFixed(1).replace(/\.0$/, '')}B`;
  return Math.round(val).toLocaleString('tr-TR');
}

export const BulkRecruitAndTemplatesPanel: React.FC<
  BulkRecruitAndTemplatesPanelProps
> = ({
  mode,
  playerNation,
  gameMode,
  activeRecruitCity,
  ownedProvinces,
  setRecruitCityId,
  onSwitchToBulkMode,
  nationalSupply,
}) => {
  const territories = useGameStore((s) => s.territories);
  const relations = useGameStore((s) => s.relations);
  const wars = useGameStore((s) => s.wars);
  const recruitBatchTemplates = useGameStore((s) => s.recruitBatchTemplates);

  const activeTemplates = useMemo(
    () => getActiveLandTemplatesForNation(playerNation, gameMode),
    [playerNation, gameMode]
  );

  const [templateCounts, setTemplateCounts] = useState<Record<string, number>>(() => {
    const firstId = activeTemplates[0]?.id;
    return firstId ? { [firstId]: 3 } : {};
  });
  const [allCitiesParallel, setAllCitiesParallel] = useState<boolean>(true);
  const [savedTemplates, setSavedTemplates] = useState<ArmyTemplate[]>(() =>
    loadSavedArmyTemplates()
  );
  const [templateName, setTemplateName] = useState<string>('');
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  // Clean deleted template IDs if templates change in Unit Designer
  useEffect(() => {
    const validIds = new Set(activeTemplates.map((t) => t.id));
    setTemplateCounts((prev) => {
      const next: Record<string, number> = {};
      let changed = false;
      for (const [id, cnt] of Object.entries(prev)) {
        if (validIds.has(id) && cnt > 0) next[id] = cnt;
        else changed = true;
      }
      if (Object.keys(next).length === 0 && activeTemplates[0]) {
        next[activeTemplates[0].id] = 2;
        changed = true;
      }
      return changed ? next : prev;
    });
  }, [activeTemplates]);

  const canParallelRally = ownedProvinces.length > 1;
  const useParallelRally = canParallelRally && allCitiesParallel;

  const adjustCount = (templateId: string, delta: number) => {
    sound.playClick();
    setTemplateCounts((prev) => {
      const next = Math.max(0, Math.min(50, (prev[templateId] || 0) + delta));
      const updated = { ...prev };
      if (next <= 0) delete updated[templateId];
      else updated[templateId] = next;
      return updated;
    });
  };

  const bulkPlan = useMemo(
    () =>
      computeBatchTemplatePlan({
        templateCounts,
        nation: playerNation,
        territory: activeRecruitCity,
        territories,
        relations,
        wars,
        gameMode,
      }),
    [templateCounts, playerNation, activeRecruitCity, territories, relations, wars, gameMode]
  );

  const projectedSupplyOverage = nationalSupply
    ? Math.max(0, nationalSupply.activeTroops + bulkPlan.totalTroops - nationalSupply.totalCapacity)
    : 0;

  const deployTemplateCounts = (
    targetCounts: Record<string, number>,
    capToAffordable = false
  ) => {
    sound.playClick();
    recruitBatchTemplates({
      templateCounts: targetCounts,
      scope: useParallelRally ? 'ALL' : 'SINGLE_CITY',
      targetTerritoryId: activeRecruitCity.id,
      spawnTerritoryId: useParallelRally ? activeRecruitCity.id : undefined,
      capToAffordable,
    });
  };

  const handleSaveTemplate = () => {
    const fallbackName = `Ordu Şablonu ${savedTemplates.length + 1}`;
    const created = createCustomArmyTemplate({
      name: templateName.trim() || fallbackName,
      templateCounts,
      nation: playerNation,
      gameMode,
    });
    if (!created) return;
    sound.playClick();
    const updated = [created, ...savedTemplates];
    setSavedTemplates(updated);
    saveArmyTemplates(updated);
    setTemplateName('');
    setSaveFeedback(`"${created.name}" kaydedildi`);
    window.setTimeout(() => setSaveFeedback(null), 2200);
  };

  const handleDeleteTemplate = (id: string) => {
    sound.playClick();
    const updated = savedTemplates.filter((t) => t.id !== id);
    setSavedTemplates(updated);
    saveArmyTemplates(updated);
  };

  const handleLoadIntoBuilder = (tpl: ArmyTemplate) => {
    sound.playClick();
    const resolved = resolveArmyTemplateToCustomCounts(tpl, playerNation, gameMode);
    setTemplateCounts(resolved);
    onSwitchToBulkMode();
  };

  const allArmyTemplates = useMemo(
    () => [...savedTemplates, ...STARTER_ARMY_TEMPLATES],
    [savedTemplates]
  );

  const rallyBanner = (
    <div className="rounded-xl bg-[#110e0a] border border-[#caa15a]/30 p-2 space-y-1.5 text-[10.5px]">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[#cbb999] truncate">
          <MapPin className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
          <span>Toplanma:</span>
          <strong className="text-[#faf2e0] truncate">
            {cleanProvinceName(activeRecruitCity.name)}
          </strong>
        </span>
        <select
          aria-label="Şablon çıkış eyaleti"
          value={activeRecruitCity.id}
          onChange={(e) => setRecruitCityId(e.target.value)}
          className="max-w-[145px] min-h-[32px] px-2 py-1 rounded-lg bg-[#1d1711] border border-[#caa15a]/40 text-[10.5px] font-bold text-[#f3ead7]"
        >
          {ownedProvinces.map((p) => (
            <option key={p.id} value={p.id}>
              {cleanProvinceName(p.name)}
            </option>
          ))}
        </select>
      </div>
      {canParallelRally && (
        <button
          type="button"
          data-testid="bulk-parallel-toggle"
          onClick={() => {
            sound.playClick();
            setAllCitiesParallel((v) => !v);
          }}
          className={`w-full min-h-[32px] px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center justify-between gap-2 cursor-pointer ${
            allCitiesParallel
              ? 'bg-[#caa15a]/15 border-[#e0b86e]/55 text-[#f3d47c]'
              : 'bg-[#17120d] border-[#caa15a]/25 text-[#c5b79e]'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 truncate">
            <Globe2 className="w-3 h-3 shrink-0" />
            <span className="truncate">
              {allCitiesParallel
                ? `Tüm uygun şehirlerde (${ownedProvinces.length}) paralel bas → burada topla`
                : `Sadece ${cleanProvinceName(activeRecruitCity.name)} şehrinde eğit`}
            </span>
          </span>
          <span className="font-mono-num shrink-0">
            {allCitiesParallel ? 'Açık' : 'Tekil'}
          </span>
        </button>
      )}
    </div>
  );

  if (mode === 'TEMPLATES') {
    return (
      <div data-testid="army-templates-panel" className="space-y-2.5">
        {rallyBanner}

        <div className="space-y-2.5">
          {allArmyTemplates.map((armyTpl) => {
            const resolvedCounts = resolveArmyTemplateToCustomCounts(
              armyTpl,
              playerNation,
              gameMode
            );
            const plan = computeBatchTemplatePlan({
              templateCounts: resolvedCounts,
              nation: playerNation,
              territory: activeRecruitCity,
              territories,
              relations,
              wars,
              gameMode,
            });
            const affordable = plan.canAffordAll;

            return (
              <div
                key={armyTpl.id}
                data-testid={`army-template-card-${armyTpl.id}`}
                className={`rounded-2xl bg-[#17120d] border p-2.5 space-y-2 shadow-lg ${
                  affordable ? 'border-[#caa15a]/40' : 'border-rose-500/45'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-display text-xs font-extrabold text-[#faf2e0] truncate">
                        {armyTpl.name}
                      </span>
                      {armyTpl.isStarter && (
                        <span className="px-1.5 py-[1px] rounded bg-[#caa15a]/15 border border-[#caa15a]/30 text-[9px] font-bold text-[#e0b86e]">
                          Hazır
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] font-mono-num text-[#b8a98e]">
                      {formatTroopsShort(plan.totalTroops)} Asker · {useParallelRally ? 'Paralel' : `${plan.maxDays}g`}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleLoadIntoBuilder(armyTpl)}
                      title="Toplu basım düzenleyicide aç"
                      className="min-w-[34px] min-h-[34px] rounded-lg bg-[#221b13] hover:bg-[#302519] border border-[#caa15a]/35 text-[#e6c580] flex items-center justify-center cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    {!armyTpl.isStarter && (
                      <button
                        type="button"
                        aria-label={`${armyTpl.name} şablonunu sil`}
                        onClick={() => handleDeleteTemplate(armyTpl.id)}
                        className="min-w-[34px] min-h-[34px] rounded-lg bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/40 text-rose-200 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Custom Units Composition Badges with Oil-Painting Artwork */}
                <div className="flex flex-wrap gap-1.5">
                  {plan.entries.map((entry) => (
                    <div
                      key={entry.template.id}
                      className="flex items-center gap-1.5 pr-2 pl-1 py-1 rounded-lg bg-[#100d09] border border-[#caa15a]/30 max-w-full"
                    >
                      <UnitVisualPaintingThumb
                        visualId={entry.template.iconKey}
                        category={entry.template.category}
                        gameMode={gameMode}
                        alt={entry.template.name}
                        className="w-6 h-6 rounded-md"
                      />
                      <span className="text-[10px] font-bold text-[#faf2e0] truncate">
                        {entry.batches}× {entry.template.name}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Combined Multi-Resource Cost Breakdown (Required vs Available) */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1">
                  {plan.resourceRows.map((row) => (
                    <div
                      key={row.key}
                      data-insufficient={row.isSufficient ? 'false' : 'true'}
                      className={`px-2 py-1 rounded-lg border text-[9.5px] font-mono-num tabular-nums flex items-center justify-between gap-1 ${
                        row.isSufficient
                          ? 'bg-[#120e0a] border-[#caa15a]/25 text-[#d8cbb5]'
                          : 'bg-rose-950/75 border-rose-500/75 text-rose-200 font-extrabold'
                      }`}
                    >
                      <span>{row.shortLabel}</span>
                      <span>
                        {fmtShort(row.required)}/{fmtShort(row.available)}
                      </span>
                    </div>
                  ))}
                </div>

                {plan.bottleneck && (
                  <div className="px-2 py-1 rounded-lg bg-rose-950/65 border border-rose-500/55 text-[10px] font-bold text-rose-200 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{plan.bottleneck.noteTr}</span>
                  </div>
                )}

                <button
                  type="button"
                  data-testid={`deploy-template-${armyTpl.id}`}
                  disabled={!affordable}
                  onClick={() => deployTemplateCounts(resolvedCounts, false)}
                  className="w-full min-h-[42px] px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-105 disabled:opacity-45 disabled:cursor-not-allowed text-[#14110e] font-extrabold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer shadow"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span className="truncate">
                    {affordable
                      ? `Orduyu Bas (+${formatTroopsShort(plan.totalTroops)})`
                      : `Yetersiz ${plan.bottleneck?.limitingResourceLabel || 'Kaynak'}`}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // BULK RECRUITMENT & ARMY COMPOSER MODE
  return (
    <div data-testid="army-bulk-recruit-panel" className="space-y-2.5">
      {rallyBanner}

      {/* Custom Template Unit Steppers (- / +) */}
      <div className="space-y-1.5">
        {activeTemplates.map((tpl) => {
          const stats = resolveUnitTemplateStats(
            tpl,
            playerNation,
            gameMode,
            activeRecruitCity
          );
          const regCount = templateCounts[tpl.id] || 0;
          const isTank = tpl.category === 'tank';

          return (
            <div
              key={tpl.id}
              data-testid={`bulk-unit-row-${tpl.id}`}
              className={`rounded-xl border p-2 flex items-center justify-between gap-2 transition-colors ${
                regCount > 0
                  ? 'bg-[#211a11] border-[#e0b86e]/65'
                  : 'bg-[#14100b] border-[#caa15a]/25'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <UnitVisualPaintingThumb
                  visualId={tpl.iconKey}
                  category={tpl.category}
                  gameMode={gameMode}
                  alt={tpl.name}
                  className="w-10 h-10 rounded-lg"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-[11.5px] font-extrabold text-[#faf2e0] truncate">
                    {tpl.name}
                  </div>
                  <div className="text-[9.5px] font-mono-num text-[#b8a98e] truncate">
                    ⚔ {Math.round(stats.attack)} · 🛡 {Math.round(stats.defense)} · {stats.unitCost.gold}A
                    {isTank
                      ? ` · ${stats.unitCost.oil}P · ${stats.unitCost.tankParts}TP`
                      : ` · ${stats.unitCost.weapons}S`}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  data-testid={`bulk-dec-${tpl.id}`}
                  aria-label={`${tpl.name} azalt`}
                  disabled={regCount <= 0}
                  onClick={() => adjustCount(tpl.id, -1)}
                  className="w-9 h-9 rounded-lg bg-[#100d09] hover:bg-[#261d13] disabled:opacity-35 border border-[#caa15a]/40 flex items-center justify-center text-[#f3ead7] cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <div
                  data-testid={`bulk-count-${tpl.id}`}
                  className="w-9 text-center font-mono-num text-xs font-extrabold text-[#f5d896]"
                >
                  {regCount}
                </div>
                <button
                  type="button"
                  data-testid={`bulk-inc-${tpl.id}`}
                  aria-label={`${tpl.name} artır`}
                  onClick={() => adjustCount(tpl.id, 1)}
                  className="w-9 h-9 rounded-lg bg-[#2a2013] hover:bg-[#3a2c1a] border border-[#e0b86e]/55 flex items-center justify-center text-[#f5d896] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  data-testid={`bulk-inc5-${tpl.id}`}
                  onClick={() => adjustCount(tpl.id, 5)}
                  className="h-9 px-2 rounded-lg bg-[#1b150e] hover:bg-[#2c2216] border border-[#caa15a]/35 font-mono-num text-[10px] font-bold text-[#e6c580] cursor-pointer"
                >
                  +5
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Multi-Resource Decision & Bottleneck Summary */}
      <div
        data-testid="bulk-recruit-decision-preview"
        className="rounded-2xl bg-[#120e0a] border border-[#caa15a]/40 p-2.5 space-y-2"
      >
        <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono-num">
          <span className="text-[#cbb999]">
            Toplam:{' '}
            <strong className="text-[#faf2e0]">
              {bulkPlan.totalBatches} birlik ({formatTroopsShort(bulkPlan.totalTroops)})
            </strong>
          </span>
          <span className="text-[#a89b84]">
            {useParallelRally ? `${ownedProvinces.length} Şehir` : `${bulkPlan.maxDays}g`}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1">
          {bulkPlan.resourceRows.map((row) => (
            <div
              key={row.key}
              data-testid={`bulk-resource-row-${row.key}`}
              data-insufficient={row.isSufficient ? 'false' : 'true'}
              className={`px-2 py-1 rounded-lg border text-[10px] font-mono-num tabular-nums flex items-center justify-between gap-1 ${
                row.isSufficient
                  ? 'bg-[#18120c] border-[#caa15a]/25 text-[#d8cbb5]'
                  : 'bg-rose-950/75 border-rose-500/75 text-rose-200 font-extrabold'
              }`}
            >
              <span>{row.shortLabel}</span>
              <span>
                {fmtShort(row.required)}/{fmtShort(row.available)}
              </span>
            </div>
          ))}
        </div>

        {projectedSupplyOverage > 0 && (
          <div className="text-[10px] text-amber-300 font-semibold">
            İkmal uyarısı: ulusal kapasiteyi +{formatTroopsShort(projectedSupplyOverage)} aşacak.
          </div>
        )}

        {bulkPlan.bottleneck && (
          <div
            data-testid="bulk-bottleneck-warning"
            className="px-2.5 py-1.5 rounded-xl bg-rose-950/70 border border-rose-500/60 text-[10.5px] font-extrabold text-rose-200 flex items-center gap-1.5"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-300" />
            <span>{bulkPlan.bottleneck.noteTr}</span>
          </div>
        )}

        {/* Action Buttons: Deploy Full, Deploy Capped (if partial affordable), Reset */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="bulk-deploy-btn"
            disabled={!bulkPlan.canAffordAll}
            onClick={() => deployTemplateCounts(templateCounts, false)}
            className="flex-1 min-h-[44px] px-3 rounded-xl bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-105 disabled:opacity-45 disabled:cursor-not-allowed text-[#14100c] font-extrabold text-[11.5px] flex items-center justify-center gap-1.5 cursor-pointer shadow"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span className="truncate">
              Toplu Bas (+{formatTroopsShort(bulkPlan.totalTroops)})
            </span>
          </button>

          {!bulkPlan.canAffordAll &&
            bulkPlan.bottleneck &&
            bulkPlan.bottleneck.maxAffordableBatches > 0 && (
              <button
                type="button"
                data-testid="bulk-deploy-capped-btn"
                onClick={() => deployTemplateCounts(templateCounts, true)}
                className="min-h-[44px] px-2.5 rounded-xl bg-amber-950/80 hover:bg-amber-900/80 border border-amber-400/65 text-amber-200 font-extrabold text-[10.5px] whitespace-nowrap cursor-pointer"
              >
                Karşılananı Bas ({bulkPlan.bottleneck.maxAffordableBatches})
              </button>
            )}

          <button
            type="button"
            aria-label="Seçimi sıfırla"
            onClick={() => {
              sound.playClick();
              setTemplateCounts({});
            }}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[#1b150e] hover:bg-[#2a2015] border border-[#caa15a]/35 text-[#cbb999] flex items-center justify-center cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>

        {/* Save Current Custom Composition as Army Template */}
        <div className="pt-2 border-t border-[#caa15a]/20 flex items-center gap-1.5">
          <input
            type="text"
            maxLength={36}
            value={templateName}
            onChange={(e) => setTemplateName(e.target.value)}
            placeholder="Ordu şablonu adı (örn: Zırhlı Kolordu)"
            data-testid="save-army-template-input"
            className="flex-1 min-w-0 min-h-[38px] px-2.5 rounded-lg bg-[#1a140e] border border-[#caa15a]/35 text-[11px] text-[#faf2e0] placeholder:text-[#7f725e] outline-none focus:border-[#e0b86e]"
          />
          <button
            type="button"
            data-testid="save-army-template-btn"
            disabled={bulkPlan.totalBatches <= 0}
            onClick={handleSaveTemplate}
            className="min-h-[38px] px-3 rounded-lg bg-[#241c12] hover:bg-[#322618] disabled:opacity-40 border border-[#e0b86e]/55 text-[#f5d896] text-[10.5px] font-extrabold inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            {saveFeedback ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span>Kaydedildi</span>
              </>
            ) : (
              <>
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>Şablon Kaydet</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
