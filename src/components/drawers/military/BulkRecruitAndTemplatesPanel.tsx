import React, { useMemo, useState } from 'react';
import { BookmarkPlus, Check, Edit3, Globe2, MapPin, Minus, Play, Plus, RotateCcw, Trash2 } from 'lucide-react';
import type { GameModeId, Nation, Territory, UnitType } from '../../../types/game';
import type { BatchCustomUnitCounts, BatchRecruitScope, BatchRecruitUnitMode } from '../../../engine/empireAndArmyActions';
import {
  ArmyTemplate,
  STARTER_ARMY_TEMPLATES,
  computeArmyTemplateSummary,
  createArmyTemplate,
} from '../../../engine/armyTemplates';
import {
  loadSavedArmyTemplates,
  saveArmyTemplates,
} from '../../../services/armyTemplateStorage';
import { cleanProvinceName, formatTroopsShort } from '../../../utils/formatters';
import { sound } from '../../../utils/soundEngine';
import { UnitEraArtworkThumb } from '../UnitEraArtworkThumb';
import { computeRecruitEquipmentCost } from '../../../engine/industrialEquipmentEngine';
import type { NationIndustrialEquipmentProfile } from '../../../engine/industrialEquipmentEngine';

export interface BulkRecruitUnitOption {
  unitType: UnitType;
  title: string;
  shortName: string;
  atk: number;
  def: number;
  baseGold: number;
  baseDays: number;
}

export interface BulkRecruitAndTemplatesPanelProps {
  mode: 'BULK' | 'TEMPLATES';
  playerNation: Nation;
  gameMode: GameModeId;
  activeRecruitCity: Territory;
  ownedProvinces: Territory[];
  setRecruitCityId: (id: string) => void;
  unitOptions: BulkRecruitUnitOption[];
  onRecruitUnit: (
    territoryId: string,
    unitType: UnitType,
    amount: number,
    goldCost: number
  ) => void;
  onBatchRecruitUnits?: (
    scope: BatchRecruitScope,
    unitMode?: BatchRecruitUnitMode,
    territoryId?: string,
    roundsPerCity?: number,
    spawnTerritoryId?: string,
    customUnitCounts?: BatchCustomUnitCounts
  ) => void;
  onSwitchToBulkMode: () => void;
  nationalSupply?: { activeTroops: number; totalCapacity: number } | null;
  equipmentProfile?: NationIndustrialEquipmentProfile;
}

export const BulkRecruitAndTemplatesPanel: React.FC<BulkRecruitAndTemplatesPanelProps> = ({
  mode,
  playerNation,
  gameMode,
  activeRecruitCity,
  ownedProvinces,
  setRecruitCityId,
  unitOptions,
  onRecruitUnit,
  onBatchRecruitUnits,
  onSwitchToBulkMode,
  nationalSupply,
  equipmentProfile,
}) => {
  const [counts, setCounts] = useState<Partial<Record<UnitType, number>>>({
    infantry: 3,
  });
  const [allCitiesParallel, setAllCitiesParallel] = useState<boolean>(true);
  const [savedTemplates, setSavedTemplates] = useState<ArmyTemplate[]>(() =>
    loadSavedArmyTemplates()
  );
  const [templateName, setTemplateName] = useState<string>('');
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  const canParallelRally = Boolean(onBatchRecruitUnits) && ownedProvinces.length > 1;
  const useParallelRally = canParallelRally && allCitiesParallel;

  const adjustCount = (unitType: UnitType, delta: number) => {
    sound.playClick();
    setCounts((prev) => {
      const next = Math.max(0, Math.min(50, (prev[unitType] || 0) + delta));
      const updated = { ...prev };
      if (next <= 0) delete updated[unitType];
      else updated[unitType] = next;
      return updated;
    });
  };

  const bulkSummary = useMemo(
    () =>
      computeArmyTemplateSummary({
        counts,
        nation: playerNation,
        territory: activeRecruitCity,
        gameMode,
      }),
    [counts, playerNation, activeRecruitCity, gameMode]
  );

  const canAffordBulk =
    bulkSummary.totalRegiments > 0 &&
    playerNation.treasury >= bulkSummary.totalGold &&
    playerNation.manpower >= bulkSummary.totalTroops;

  const bulkEquipment = useMemo(
    () =>
      bulkSummary.entries.reduce(
        (acc, entry) => {
          const cost = computeRecruitEquipmentCost(entry.unitType, entry.troops);
          return { light: acc.light + cost.light, heavy: acc.heavy + cost.heavy };
        },
        { light: 0, heavy: 0 }
      ),
    [bulkSummary.entries]
  );
  const projectedSupplyLoad = nationalSupply
    ? nationalSupply.activeTroops + bulkSummary.totalTroops
    : null;
  const projectedSupplyOverage = nationalSupply
    ? Math.max(0, projectedSupplyLoad! - nationalSupply.totalCapacity)
    : 0;
  const equipmentShortfall = equipmentProfile
    ? Math.max(0, bulkEquipment.light - equipmentProfile.currentLight) +
      Math.max(0, bulkEquipment.heavy - equipmentProfile.currentHeavy)
    : 0;

  const deployCountsToCity = (targetCounts: Partial<Record<UnitType, number>>) => {
    const summary = computeArmyTemplateSummary({
      counts: targetCounts,
      nation: playerNation,
      territory: activeRecruitCity,
      gameMode,
    });
    if (summary.entries.length === 0) return;
    sound.playClick();
    if (useParallelRally && onBatchRecruitUnits) {
      const customCounts: BatchCustomUnitCounts = {};
      for (const entry of summary.entries) {
        customCounts[entry.unitType] = (customCounts[entry.unitType] || 0) + entry.troops;
      }
      onBatchRecruitUnits(
        'ALL',
        'MIXED',
        activeRecruitCity.id,
        1,
        activeRecruitCity.id,
        customCounts
      );
      return;
    }
    for (const entry of summary.entries) {
      onRecruitUnit(activeRecruitCity.id, entry.unitType, entry.troops, entry.goldCost);
    }
  };

  const handleSaveTemplate = () => {
    const fallbackName = `Ordu Şablonu ${savedTemplates.length + 1}`;
    const created = createArmyTemplate(templateName.trim() || fallbackName, counts);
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
    setCounts({ ...tpl.counts });
    onSwitchToBulkMode();
  };

  const allTemplates = useMemo(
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
          className="max-w-[145px] px-2 py-1 rounded-lg bg-[#1d1711] border border-[#caa15a]/40 text-[10.5px] font-bold text-[#f3ead7]"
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
          className={`w-full px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center justify-between gap-2 cursor-pointer ${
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
      <div data-testid="army-templates-panel" className="space-y-2">
        {rallyBanner}

        <div className="space-y-2">
          {allTemplates.map((tpl) => {
            const summary = computeArmyTemplateSummary({
              counts: tpl.counts,
              nation: playerNation,
              territory: activeRecruitCity,
              gameMode,
            });
            const affordable =
              summary.totalRegiments > 0 &&
              playerNation.treasury >= summary.totalGold &&
              playerNation.manpower >= summary.totalTroops;

            return (
              <div
                key={tpl.id}
                data-testid={`army-template-card-${tpl.id}`}
                className="rounded-xl bg-[#17120d] border border-[#caa15a]/35 p-2.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-display text-xs font-bold text-[#faf2e0] truncate">
                        {tpl.name}
                      </span>
                      {tpl.isStarter && (
                        <span className="px-1.5 py-[1px] rounded bg-[#caa15a]/15 border border-[#caa15a]/30 text-[9px] font-bold text-[#e0b86e]">
                          Hazır
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] font-mono-num text-[#b8a98e]">
                      {formatTroopsShort(summary.totalTroops)} Asker · {summary.totalGold.toLocaleString('tr-TR')} Altın · {useParallelRally ? 'Paralel' : `${summary.maxDays}g`}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleLoadIntoBuilder(tpl)}
                      title="Toplu basım düzenleyicide aç"
                      className="p-1.5 rounded-lg bg-[#221b13] hover:bg-[#302519] border border-[#caa15a]/35 text-[#e6c580] cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    {!tpl.isStarter && (
                      <button
                        type="button"
                        aria-label={`${tpl.name} şablonunu sil`}
                        onClick={() => handleDeleteTemplate(tpl.id)}
                        className="p-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/40 text-rose-200 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-1">
                  {summary.entries.map((e) => (
                    <span
                      key={e.unitType}
                      className="px-1.5 py-0.5 rounded-md bg-[#0f0c08] border border-[#caa15a]/25 text-[10px] text-[#e8dcc2] font-mono-num"
                    >
                      {e.regiments}× {e.label}
                    </span>
                  ))}
                </div>

                <button
                  type="button"
                  data-testid={`deploy-template-${tpl.id}`}
                  disabled={!affordable}
                  onClick={() => deployCountsToCity(tpl.counts)}
                  className="w-full min-h-[34px] px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:from-[#d9b26b] hover:to-[#ecc77f] disabled:opacity-45 disabled:cursor-not-allowed text-[#14110e] font-extrabold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3 h-3 fill-current" />
                  <span className="truncate">
                    {useParallelRally
                      ? `Tüm Şehirlerde Bas → ${cleanProvinceName(activeRecruitCity.name)} (${formatTroopsShort(summary.totalTroops)})`
                      : `${cleanProvinceName(activeRecruitCity.name)} Şehrinde Bas (${formatTroopsShort(summary.totalTroops)})`}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div data-testid="army-bulk-recruit-panel" className="space-y-2">
      {rallyBanner}
      {/* Unit Steppers (- / +) */}
      <div className="space-y-1.5">
        {unitOptions.map((u) => {
          const regCount = counts[u.unitType] || 0;
          return (
            <div
              key={u.unitType}
              data-testid={`bulk-unit-row-${u.unitType}`}
              className={`rounded-xl border p-2 flex items-center justify-between gap-2 transition-colors ${
                regCount > 0
                  ? 'bg-[#211a11] border-[#e0b86e]/60'
                  : 'bg-[#14100b] border-[#caa15a]/25'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <UnitEraArtworkThumb
                  unitType={u.unitType}
                  gameMode={gameMode}
                  tier={1}
                  className="w-9 h-9 rounded-lg"
                />
                <div className="min-w-0">
                  <div className="text-[11.5px] font-bold text-[#faf2e0] truncate">
                    {u.title}
                  </div>
                  <div className="text-[9.5px] font-mono-num text-[#b8a98e]">
                    ⚔ {u.atk} · 🛡 {u.def} · {u.baseGold}A/1B
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  data-testid={`bulk-dec-${u.unitType}`}
                  aria-label={`${u.title} azalt`}
                  disabled={regCount <= 0}
                  onClick={() => adjustCount(u.unitType, -1)}
                  className="w-8 h-8 rounded-lg bg-[#100d09] hover:bg-[#261d13] disabled:opacity-35 border border-[#caa15a]/40 flex items-center justify-center text-[#f3ead7] cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <div
                  data-testid={`bulk-count-${u.unitType}`}
                  className="w-10 text-center font-mono-num text-xs font-extrabold text-[#f5d896]"
                >
                  {regCount}
                </div>
                <button
                  type="button"
                  data-testid={`bulk-inc-${u.unitType}`}
                  aria-label={`${u.title} artır`}
                  onClick={() => adjustCount(u.unitType, 1)}
                  className="w-8 h-8 rounded-lg bg-[#2a2013] hover:bg-[#3a2c1a] border border-[#e0b86e]/55 flex items-center justify-center text-[#f5d896] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => adjustCount(u.unitType, 5)}
                  className="h-8 px-1.5 rounded-lg bg-[#1b150e] hover:bg-[#2c2216] border border-[#caa15a]/35 font-mono-num text-[10px] font-bold text-[#e6c580] cursor-pointer"
                >
                  +5
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Totals & Spawn Province Summary */}
      <div className="rounded-xl bg-[#120e0a] border border-[#caa15a]/40 p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono-num">
          <span className="text-[#cbb999]">
            Toplam: <strong className="text-[#faf2e0]">{formatTroopsShort(bulkSummary.totalTroops)}</strong>
          </span>
          <span className={playerNation.treasury >= bulkSummary.totalGold ? 'text-[#f0cf88] font-bold' : 'text-rose-400 font-bold'}>
            {bulkSummary.totalGold.toLocaleString('tr-TR')} Altın
          </span>
          <span className="text-[#a89b84]">
            {useParallelRally ? `${ownedProvinces.length} Şehir` : `${bulkSummary.maxDays || 0}g`}
          </span>
        </div>

        <div
          data-testid="bulk-recruit-decision-preview"
          className="rounded-xl bg-[#0d0a07] border border-[#e0b86e]/45 p-2 space-y-1.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wide text-[#e0b86e]">Karar özeti</span>
            <span className="text-[9.5px] text-[#9e907a]">Basınca kuyruğa girer</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono-num tabular-nums">
            <div className="rounded-lg bg-[#18120c] border border-[#caa15a]/20 px-2 py-1">
              <div className="text-[#9e907a]">İnsan gücü</div>
              <strong className={playerNation.manpower >= bulkSummary.totalTroops ? 'text-emerald-300' : 'text-rose-300'}>
                -{formatTroopsShort(bulkSummary.totalTroops)}
              </strong>
            </div>
            <div className="rounded-lg bg-[#18120c] border border-[#caa15a]/20 px-2 py-1">
              <div className="text-[#9e907a]">Teçhizat</div>
              <strong className={equipmentShortfall === 0 ? 'text-emerald-300' : 'text-amber-300'}>
                -{bulkEquipment.light.toLocaleString('tr-TR')}H{bulkEquipment.heavy > 0 ? ` / -${bulkEquipment.heavy.toLocaleString('tr-TR')}A` : ''}
              </strong>
            </div>
            <div className="rounded-lg bg-[#18120c] border border-[#caa15a]/20 px-2 py-1">
              <div className="text-[#9e907a]">Eğitim</div>
              <strong className="text-amber-200">{bulkSummary.maxDays || 0} gün</strong>
            </div>
            <div className="rounded-lg bg-[#18120c] border border-[#caa15a]/20 px-2 py-1">
              <div className="text-[#9e907a]">İkmal sonrası</div>
              <strong className={projectedSupplyOverage > 0 ? 'text-rose-300' : 'text-emerald-300'}>
                {projectedSupplyLoad !== null
                  ? `${formatTroopsShort(projectedSupplyLoad)}/${formatTroopsShort(nationalSupply!.totalCapacity)}`
                  : 'Hazır'}
              </strong>
            </div>
          </div>
          <div className={`text-[10px] font-semibold ${projectedSupplyOverage > 0 || equipmentShortfall > 0 ? 'text-amber-200' : 'text-[#b8a98e]'}`}>
            {projectedSupplyOverage > 0
              ? `İkmal kapasitesi ${formatTroopsShort(projectedSupplyOverage)} aşılacak; bakım ve muharebe etkilenebilir.`
              : equipmentShortfall > 0
              ? 'Depo yetersiz: eksik teçhizat hazırlığı düşürebilir.'
              : 'Bu karar mevcut hazine, insan gücü, teçhizat ve ikmal kapasitesiyle uyumlu.'}
          </div>
        </div>

        {/* Save as Template row */}
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            data-testid="army-template-name-input"
            value={templateName}
            onChange={(e) => setTemplateName(e.target.value)}
            placeholder="Şablon adı (ör. Balkan Ordusu)"
            maxLength={36}
            className="flex-1 min-w-0 min-h-[34px] px-2.5 py-1 rounded-lg bg-[#1c1610] border border-[#caa15a]/35 text-[11px] text-[#faf2e0] placeholder:text-[#7e7260] focus:outline-none focus:border-[#e0b86e]"
          />
          <button
            type="button"
            data-testid="army-save-template-btn"
            disabled={bulkSummary.totalRegiments === 0}
            onClick={handleSaveTemplate}
            className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#241c12] hover:bg-[#332718] disabled:opacity-40 border border-[#caa15a]/50 text-[10.5px] font-bold text-[#f0cf88] inline-flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            <span>Kaydet</span>
          </button>
          {bulkSummary.totalRegiments > 0 && (
            <button
              type="button"
              onClick={() => setCounts({})}
              title="Sıfırla"
              className="min-h-[34px] px-2 rounded-lg bg-[#1a140f] hover:bg-[#281f16] border border-[#caa15a]/30 text-[#c9b799] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {saveFeedback && (
          <div className="flex items-center gap-1 text-[10.5px] font-bold text-emerald-300">
            <Check className="w-3.5 h-3.5" />
            <span>{saveFeedback}</span>
          </div>
        )}

        <button
          type="button"
          data-testid="bulk-recruit-execute-btn"
          disabled={!canAffordBulk}
          onClick={() => deployCountsToCity(counts)}
          className="w-full min-h-[38px] px-3 py-2 rounded-xl bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:from-[#d9b26b] hover:to-[#ecc77f] disabled:opacity-45 disabled:cursor-not-allowed text-[#14110e] font-extrabold text-xs shadow-lg flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span className="truncate">
            {useParallelRally
              ? `Tüm Şehirlerde Bas → ${cleanProvinceName(activeRecruitCity.name)}'da Topla (${formatTroopsShort(bulkSummary.totalTroops)})`
              : `${cleanProvinceName(activeRecruitCity.name)} Şehrinde Toplu Bas (${formatTroopsShort(bulkSummary.totalTroops)})`}
          </span>
        </button>
      </div>
    </div>
  );
};
