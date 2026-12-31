import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Minus, Plus } from 'lucide-react';
import type { GameModeId, Nation, Territory } from '../../../types/game';
import {
  getArmyGenerationInfo,
  getNationUnlockedMilTier,
} from '../../../data/world2026Data';
import {
  computeBatchTemplatePlan,
  getActiveLandTemplatesForNation,
  resolveBulkPresetsForNation,
} from '../../../engine/customRecruitmentEngine';
import { useGameStore } from '../../../store/useGameStore';
import { cleanProvinceName, formatTroopsShort } from '../../../utils/formatters';
import { AoH3GlyphSvg } from '../../illustrations/AoH3Illustrations';
import { UnitVisualPaintingThumb } from '../../modals/unitDesigner/UnitVisualPaintingThumb';
import { ResourceBottleneckQuickFixBar } from './ResourceBottleneckQuickFixBar';

export interface BatchMobilizationCardProps {
  playerNation: Nation;
  gameMode: GameModeId;
  modernizedTier: number;
  activeArmyGen: ReturnType<typeof getArmyGenerationInfo>;
  ownedProvinces: Territory[];
  activeRecruitCity: Territory;
  onModernizeNationalArmy: () => void;
}

function fmtShort(val: number): string {
  if (val >= 10000) return `${(val / 1000).toFixed(1).replace(/\.0$/, '')}B`;
  return Math.round(val).toLocaleString('tr-TR');
}

export const BatchMobilizationCard: React.FC<BatchMobilizationCardProps> = ({
  playerNation,
  gameMode,
  modernizedTier,
  activeArmyGen,
  ownedProvinces,
  activeRecruitCity,
  onModernizeNationalArmy,
}) => {
  const territories = useGameStore((s) => s.territories);
  const relations = useGameStore((s) => s.relations);
  const wars = useGameStore((s) => s.wars);
  const recruitBatchTemplates = useGameStore((s) => s.recruitBatchTemplates);

  const [panelMode, setPanelMode] = useState<'QUICK' | 'CUSTOM'>('QUICK');
  const [explicitLocalSpawn, setExplicitLocalSpawn] = useState<boolean>(false);
  const [spawnProvinceId, setSpawnProvinceId] = useState<string>(
    () => activeRecruitCity?.id || ''
  );
  const [batchMultiplier, setBatchMultiplier] = useState<number>(3);

  const presets = useMemo(
    () => resolveBulkPresetsForNation(playerNation, gameMode),
    [playerNation, gameMode]
  );
  const activeLandTemplates = useMemo(
    () => getActiveLandTemplatesForNation(playerNation, gameMode),
    [playerNation, gameMode]
  );

  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    () => presets[0]?.id || 'MIXED'
  );
  const [customCounts, setCustomCounts] = useState<Record<string, number>>(() => {
    const firstId = activeLandTemplates[0]?.id;
    return firstId ? { [firstId]: 2 } : {};
  });

  useEffect(() => {
    if (!presets.some((p) => p.id === selectedPresetId) && presets[0]) {
      setSelectedPresetId(presets[0].id);
    }
  }, [presets, selectedPresetId]);

  useEffect(() => {
    if (!explicitLocalSpawn && activeRecruitCity?.id) {
      setSpawnProvinceId(activeRecruitCity.id);
    }
  }, [activeRecruitCity?.id, explicitLocalSpawn]);

  useEffect(() => {
    if (
      spawnProvinceId &&
      !ownedProvinces.some((p) => p.id === spawnProvinceId)
    ) {
      setSpawnProvinceId(activeRecruitCity?.id || '');
    }
  }, [spawnProvinceId, ownedProvinces, activeRecruitCity?.id]);

  const unlockedMilTier = getNationUnlockedMilTier(playerNation);
  const hasPendingUpgrade = unlockedMilTier > modernizedTier;

  const selectedPreset =
    presets.find((p) => p.id === selectedPresetId) || presets[0];

  const scaledPresetCounts = useMemo(() => {
    const map: Record<string, number> = {};
    if (!selectedPreset) return map;
    for (const [tplId, baseCnt] of Object.entries(selectedPreset.templateCountsPerCity)) {
      map[tplId] = baseCnt * batchMultiplier;
    }
    return map;
  }, [selectedPreset, batchMultiplier]);

  const quickPlan = useMemo(
    () =>
      computeBatchTemplatePlan({
        templateCounts: scaledPresetCounts,
        nation: playerNation,
        territory: activeRecruitCity,
        territories,
        relations,
        wars,
        gameMode,
      }),
    [scaledPresetCounts, playerNation, activeRecruitCity, territories, relations, wars, gameMode]
  );

  const customPlan = useMemo(
    () =>
      computeBatchTemplatePlan({
        templateCounts: customCounts,
        nation: playerNation,
        territory: activeRecruitCity,
        territories,
        relations,
        wars,
        gameMode,
      }),
    [customCounts, playerNation, activeRecruitCity, territories, relations, wars, gameMode]
  );

  const spawnProvince = useMemo(
    () => ownedProvinces.find((p) => p.id === spawnProvinceId) || null,
    [ownedProvinces, spawnProvinceId]
  );
  const effectiveSpawnId = spawnProvince?.id || undefined;
  const effectiveSpawnLabel = spawnProvince
    ? cleanProvinceName(spawnProvince.name)
    : null;

  const adjustCustomTpl = (tplId: string, delta: number) => {
    setCustomCounts((prev) => {
      const next = Math.max(0, Math.min(30, (prev[tplId] || 0) + delta));
      const updated = { ...prev };
      if (next <= 0) delete updated[tplId];
      else updated[tplId] = next;
      return updated;
    });
  };

  const quickAffordableBatches = quickPlan.canAffordAll
    ? quickPlan.totalBatches
    : quickPlan.bottleneck?.maxAffordableBatches || 0;

  return (
    <div
      data-testid="military-batch-recruit-panel"
      className="batch-mobilization-card p-2.5 rounded-2xl bg-[#14100c] border border-[#caa15a]/35 space-y-2"
    >
      {/* Header + Quick / Custom Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 px-0.5">
        <span className="text-[11px] font-extrabold text-[#e0b86e] flex items-center gap-1 min-w-0">
          <AoH3GlyphSvg name="bolt" className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Hızlı Toplu Seferberlik</span>
          <span className="px-1.5 py-0.5 rounded bg-[#241c13] border border-[#caa15a]/40 font-mono-num text-[9px] text-[#f3d285] shrink-0">
            {activeArmyGen.generationLabel}
          </span>
        </span>
        <div className="inline-flex rounded-lg bg-[#1b1510] border border-[#caa15a]/30 p-0.5 shrink-0">
          <button
            type="button"
            data-testid="military-batch-quick-tab"
            onClick={() => setPanelMode('QUICK')}
            className={`px-2 py-0.5 rounded-md text-[9.5px] font-extrabold cursor-pointer transition-colors ${
              panelMode === 'QUICK'
                ? 'bg-[#c89d54] text-[#14100c]'
                : 'text-[#cfc3ae] hover:text-white'
            }`}
          >
            Hızlı
          </button>
          <button
            type="button"
            data-testid="military-batch-custom-tab"
            onClick={() => setPanelMode('CUSTOM')}
            className={`px-2 py-0.5 rounded-md text-[9.5px] font-extrabold cursor-pointer transition-colors ${
              panelMode === 'CUSTOM'
                ? 'bg-[#c89d54] text-[#14100c]'
                : 'text-[#cfc3ae] hover:text-white'
            }`}
          >
            Özel Paket
          </button>
        </div>
      </div>

      {hasPendingUpgrade && (
        <div className="rounded-xl px-2 py-1.5 bg-[#241b11] border border-[#e0b86e]/55 flex items-center justify-between gap-2">
          <span className="text-[10px] text-[#f3ead7] leading-tight min-w-0">
            Yeni nesil ordular açıldı — güncel birlikleri basmak için ordunuzu yükseltin.
          </span>
          <button
            type="button"
            data-testid="military-batch-modernize-btn"
            onClick={onModernizeNationalArmy}
            className="px-2 py-1 rounded-lg bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14100c] text-[10px] font-extrabold shrink-0 cursor-pointer whitespace-nowrap"
          >
            Yükselt
          </button>
        </div>
      )}

      {/* Spawn / Rally Province Selector */}
      <div className="rounded-xl bg-[#1a140f] border border-[#caa15a]/25 p-1.5 space-y-1">
        <div className="flex items-center justify-between gap-1.5 text-[10px]">
          <span className="font-bold text-[#e0b86e] flex items-center gap-1 min-w-0">
            <AoH3GlyphSvg name="pin" className="w-3 h-3 shrink-0" />
            <span className="truncate">Çıkış (Spawn) Eyaleti</span>
          </span>
          <button
            type="button"
            data-testid="military-batch-spawn-current-btn"
            onClick={() =>
              setSpawnProvinceId((cur) => {
                const next = cur === activeRecruitCity.id ? '' : activeRecruitCity.id;
                setExplicitLocalSpawn(next === '');
                return next;
              })
            }
            className={`px-1.5 py-0.5 rounded-md border text-[9.5px] font-bold cursor-pointer truncate max-w-[55%] ${
              spawnProvinceId === activeRecruitCity.id
                ? 'bg-[#c89d54] text-[#14100c] border-[#e0b86e]'
                : 'bg-[#120e0a] text-[#d8cbb5] border-[#caa15a]/35 hover:border-[#e0b86e]'
            }`}
          >
            {spawnProvinceId === activeRecruitCity.id
              ? `✓ ${cleanProvinceName(activeRecruitCity.name)}`
              : `Seçili: ${cleanProvinceName(activeRecruitCity.name)}`}
          </button>
        </div>
        <select
          aria-label="Asker çıkış eyaleti"
          data-testid="military-batch-spawn-select"
          value={spawnProvinceId}
          onChange={(e) => {
            const val = e.target.value;
            setExplicitLocalSpawn(val === '');
            setSpawnProvinceId(val);
          }}
          className="w-full min-h-[32px] px-2 py-1 rounded-lg bg-[#120e0a] border border-[#caa15a]/35 text-[11px] font-semibold text-[#f3ead7] outline-none focus:border-[#e0b86e] cursor-pointer"
        >
          <option value="">Her eyalet kendi şehrinde çıkarsın</option>
          {ownedProvinces.map((prov) => (
            <option key={prov.id} value={prov.id}>
              {prov.isCapital ? '★ ' : ''}
              {cleanProvinceName(prov.name)}
              {prov.id === activeRecruitCity.id ? ' (Seçili)' : ''} —{' '}
              {formatTroopsShort(prov.garrison)} garnizon
            </option>
          ))}
        </select>
      </div>

      {panelMode === 'QUICK' ? (
        <div className="space-y-2">
          {/* Dynamic Custom Unit Presets with Oil-Painting Icons */}
          <div className="grid grid-cols-2 gap-1.5" data-testid="dynamic-bulk-preset-grid">
            {presets.map((preset) => {
              const isActive = preset.id === selectedPreset?.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`military-batch-preset-${preset.id}`}
                  onClick={() => setSelectedPresetId(preset.id)}
                  className={`min-h-[44px] p-1.5 rounded-xl border text-left flex items-center gap-2 transition-colors cursor-pointer min-w-0 ${
                    isActive
                      ? 'bg-gradient-to-r from-[#312312] to-[#23190d] border-[#e0b86e] ring-1 ring-[#e0b86e]/50 shadow'
                      : 'bg-[#1b1510] border-[#caa15a]/25 hover:border-[#caa15a]/55'
                  }`}
                >
                  <UnitVisualPaintingThumb
                    visualId={preset.iconKey}
                    category={preset.category === 'infantry' ? 'infantry' : 'tank'}
                    gameMode={gameMode}
                    alt={preset.label}
                    className="w-8 h-8 rounded-lg"
                  />
                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-[10.5px] font-extrabold truncate leading-tight ${
                        isActive ? 'text-[#f8e1a6]' : 'text-[#e8dcc2]'
                      }`}
                    >
                      {preset.label}
                    </div>
                    <div className="text-[9px] text-[#b8a990] truncate leading-tight">
                      {preset.subtitle}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Batch Size Selector (x1, x3, x5, x10) */}
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[10px] font-bold text-[#c5b79e]">Paket Adedi:</span>
            <div className="flex items-center gap-1">
              {[1, 3, 5, 10].map((mult) => (
                <button
                  key={mult}
                  type="button"
                  data-testid={`batch-quick-mult-${mult}`}
                  onClick={() => setBatchMultiplier(mult)}
                  className={`min-h-[30px] px-2 rounded-lg font-mono-num text-[10px] font-extrabold border cursor-pointer ${
                    batchMultiplier === mult
                      ? 'bg-[#e0b86e] text-[#14100c] border-[#e0b86e]'
                      : 'bg-[#1a140f] text-[#d8cbb5] border-[#caa15a]/30'
                  }`}
                >
                  {mult}×
                </button>
              ))}
            </div>
          </div>

          {/* Live Combined Multi-Resource Cost Breakdown */}
          <div
            data-testid="batch-quick-resource-summary"
            className="grid grid-cols-2 sm:grid-cols-3 gap-1"
          >
            {quickPlan.resourceRows.map((row) => (
              <div
                key={row.key}
                data-insufficient={row.isSufficient ? 'false' : 'true'}
                className={`px-2 py-1 rounded-lg border text-[9.5px] font-mono-num tabular-nums flex items-center justify-between gap-1 ${
                  row.isSufficient
                    ? 'bg-[#100d09] border-[#caa15a]/25 text-[#d8cbb5]'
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

          {/* Explicit Bottleneck Highlight + 1-Tap Quick-Fix */}
          {quickPlan.bottleneck && (
            <div
              data-testid="batch-quick-bottleneck-banner"
              className="px-2 py-1.5 rounded-lg bg-rose-950/70 border border-rose-500/60 text-[10px] font-extrabold text-rose-200 space-y-1"
            >
              <div className="flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-rose-300" />
                <span>{quickPlan.bottleneck.noteTr}</span>
              </div>
              <ResourceBottleneckQuickFixBar
                resourceKey={quickPlan.bottleneck.limitingResourceKey}
                targetTerritoryId={activeRecruitCity.id}
                compact
              />
            </div>
          )}

          {/* Scope Dispatch Buttons */}
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              disabled={quickAffordableBatches <= 0}
              data-testid="military-batch-border-btn"
              onClick={() =>
                recruitBatchTemplates({
                  templateCounts: scaledPresetCounts,
                  scope: 'BORDER',
                  targetTerritoryId: activeRecruitCity.id,
                  spawnTerritoryId: effectiveSpawnId,
                  capToAffordable: true,
                })
              }
              className="min-h-[42px] px-1.5 rounded-xl bg-[#1b1510] hover:bg-[#261d14] disabled:opacity-45 disabled:cursor-not-allowed border border-[#caa15a]/45 text-[#f3ead7] text-[10.5px] font-extrabold cursor-pointer flex flex-col items-center justify-center"
            >
              <span>Sınırlara</span>
              <span className="text-[9px] font-mono-num text-[#e0b86e]">
                {quickAffordableBatches} birlik
              </span>
            </button>
            <button
              type="button"
              disabled={quickAffordableBatches <= 0}
              data-testid="military-batch-all-btn"
              onClick={() =>
                recruitBatchTemplates({
                  templateCounts: scaledPresetCounts,
                  scope: 'ALL',
                  targetTerritoryId: activeRecruitCity.id,
                  spawnTerritoryId: effectiveSpawnId,
                  capToAffordable: true,
                })
              }
              className="min-h-[42px] px-1.5 rounded-xl bg-[#1b1510] hover:bg-[#261d14] disabled:opacity-45 disabled:cursor-not-allowed border border-[#caa15a]/45 text-[#f3ead7] text-[10.5px] font-extrabold cursor-pointer flex flex-col items-center justify-center"
            >
              <span>Tüm Ülke</span>
              <span className="text-[9px] font-mono-num text-[#e0b86e]">
                {quickAffordableBatches} birlik
              </span>
            </button>
            <button
              type="button"
              disabled={quickAffordableBatches <= 0}
              data-testid="military-batch-single-max-btn"
              onClick={() =>
                recruitBatchTemplates({
                  templateCounts: scaledPresetCounts,
                  scope: 'SINGLE_CITY',
                  targetTerritoryId: activeRecruitCity.id,
                  spawnTerritoryId: effectiveSpawnId,
                  capToAffordable: true,
                })
              }
              className="min-h-[42px] px-1.5 rounded-xl bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-105 disabled:opacity-45 disabled:cursor-not-allowed text-[#14100c] text-[10.5px] font-extrabold cursor-pointer flex flex-col items-center justify-center shadow"
            >
              <span>{quickPlan.canAffordAll ? 'Şehirde Bas' : 'Karşılananı Bas'}</span>
              <span className="text-[9px] font-mono-num font-bold opacity-90">
                +{formatTroopsShort(quickAffordableBatches * 1000)}
              </span>
            </button>
          </div>
          {effectiveSpawnLabel && (
            <div className="text-[9.5px] text-[#b8a990] text-center">
              Toplanma: <strong className="text-[#f3d285]">{effectiveSpawnLabel}</strong>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="space-y-1.5">
            {activeLandTemplates.map((tpl) => {
              const cnt = customCounts[tpl.id] || 0;
              return (
                <div
                  key={tpl.id}
                  className="flex items-center justify-between gap-2 p-1.5 rounded-xl bg-[#1a140f] border border-[#caa15a]/25"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <UnitVisualPaintingThumb
                      visualId={tpl.iconKey}
                      category={tpl.category}
                      gameMode={gameMode}
                      alt={tpl.name}
                      className="w-8 h-8 rounded-lg"
                    />
                    <span className="text-[10.5px] font-extrabold text-[#faf3e3] truncate">
                      {tpl.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => adjustCustomTpl(tpl.id, -1)}
                      disabled={cnt <= 0}
                      className="w-7 h-7 rounded-lg bg-[#120e0a] border border-[#caa15a]/35 text-[#e0b86e] disabled:opacity-35 flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="w-7 text-center font-mono-num text-[11px] font-extrabold text-[#f5d896]">
                      {cnt}
                    </span>
                    <button
                      type="button"
                      onClick={() => adjustCustomTpl(tpl.id, 1)}
                      className="w-7 h-7 rounded-lg bg-[#2a2013] border border-[#e0b86e]/50 text-[#f5d896] flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {customPlan.resourceRows.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1">
              {customPlan.resourceRows.map((row) => (
                <div
                  key={row.key}
                  className={`px-2 py-1 rounded-lg border text-[9.5px] font-mono-num tabular-nums flex items-center justify-between gap-1 ${
                    row.isSufficient
                      ? 'bg-[#100d09] border-[#caa15a]/25 text-[#d8cbb5]'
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
          )}

          {customPlan.bottleneck && (
            <div className="px-2 py-1.5 rounded-lg bg-rose-950/70 border border-rose-500/60 text-[10px] font-extrabold text-rose-200 space-y-1">
              <div className="flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>{customPlan.bottleneck.noteTr}</span>
              </div>
              <ResourceBottleneckQuickFixBar
                resourceKey={customPlan.bottleneck.limitingResourceKey}
                targetTerritoryId={activeRecruitCity.id}
                compact
              />
            </div>
          )}

          <button
            type="button"
            disabled={customPlan.totalBatches <= 0 || !customPlan.canAffordAll}
            data-testid="military-batch-custom-deploy-btn"
            onClick={() =>
              recruitBatchTemplates({
                templateCounts: customCounts,
                scope: ownedProvinces.length > 1 ? 'ALL' : 'SINGLE_CITY',
                targetTerritoryId: activeRecruitCity.id,
                spawnTerritoryId: effectiveSpawnId,
                capToAffordable: false,
              })
            }
            className="w-full min-h-[40px] px-3 rounded-xl bg-gradient-to-r from-[#caa15a] to-[#e0b86e] disabled:opacity-45 disabled:cursor-not-allowed text-[#14100c] text-[11px] font-extrabold cursor-pointer"
          >
            Özel Paketi Bas (+{formatTroopsShort(customPlan.totalTroops)})
          </button>
        </div>
      )}
    </div>
  );
};
