import React, { useMemo, useState } from 'react';
import { Check, Hammer, MapPin, Search, Star } from 'lucide-react';
import { CommandDrawersProps } from '../../drawers/drawerTypes';
import { BUILDINGS, getBuildingDisplayName } from '../../../data/world2026Data';
import {
  SPECIALTY_PRODUCTION_OPTIONS,
  getSpecialtyTerritoryEligibility,
} from '../../../engine/empireAndArmyActions';
import { computeBuildingUpgradeCost } from '../../../engine/actions/development/buildingUpgradeActions';
import { computeAffordableBatchPlan } from '../../../engine/constructionBatchHelper';
import { isTerritoryCoastal } from '../../../engine/worldBuilder';
import {
  BUILDING_CLEAR_HIGHLIGHTS,
  BUILDING_DETAILS,
  BUILDING_PURPOSE,
  formatSpecialtyDescription,
  formatSpecialtyNumericBonuses,
  previewBuildingConcreteImpact,
} from '../../../engine/buildingImpactPreview';
import { BUILDING_MAINTENANCE_GOLD_PER_LEVEL } from '../../../engine/simulationEngine';
import {
  canAddBuildingToProvinceSlot,
  computeNationConstructionCapacity,
  computeProvinceBuildingSlots,
  getBuildingLevelTechRequirement,
  getEffectiveBuildingMaxLevel,
  REMOVED_ENERGY_BUILDING_TYPES,
} from '../../../engine/energyAndConstructionEngine';
import {
  calculateBuildingConstructionDays,
  getBuildingDurationMultiplier,
} from '../../../engine/constructionDuration';
import { computeTechAdvantageModifiers } from '../../../engine/researchAndAdvantagesEngine';
import {
  computeBuildingLegacyCost,
  computeCivilizationLegacyModifiers,
  getNationLegacyPoints,
} from '../../../engine/civilizationLegacyEngine';
import { cleanProvinceName } from '../../../utils/formatters';
import { sound } from '../../../utils/soundEngine';
import {
  BUILDING_CATEGORY_MAP,
  BUILDING_DISPLAY_ORDER,
  BUILDING_GLYPH_MAP,
  ConstructionCatalogItem,
  ConstructionCategory,
} from '../../drawers/ConstructionDrawerSubparts';
import { getBuildingArtwork, getSpecialtyArtwork } from '../../drawers/buildingArtwork';
import { AoH3GlyphSvg } from '../../illustrations/AoH3Illustrations';
import { FactoryEmblem, ProductionAnvilEmblem, SupplyCrateEmblem } from './Hoi4TacticalIcons';

export const Hoi4ConstructionPanel: React.FC<CommandDrawersProps> = ({
  playerNation,
  territories,
  selectedTerritory,
  onUpgradeBuilding,
  onBatchUpgradeBuilding,
  onInvestSpecialtyProduction,
  onSelectTerritory,
  onSetActiveTab,
  onClose,
  gameMode = 'EMPIRES_1440',
}) => {
  const [category, setCategory] = useState<ConstructionCategory>('ALL');
  const [selectedItemId, setSelectedItemId] = useState<string>('bld:factory');
  const [citySearch, setCitySearch] = useState('');

  const ownedTerritories = useMemo(
    () =>
      Object.values(territories)
        .filter((t) => t && t.ownerId === playerNation.id && !t.isOccupied)
        .sort(
          (a, b) =>
            Number(b.isCapital) - Number(a.isCapital) ||
            b.baseGdp - a.baseGdp ||
            a.name.localeCompare(b.name, 'tr')
        ),
    [territories, playerNation.id]
  );

  const advMods = useMemo(
    () => computeTechAdvantageModifiers(playerNation),
    [playerNation.techAdvantages]
  );
  const legMods = useMemo(
    () => computeCivilizationLegacyModifiers(playerNation),
    [
      playerNation.civilizationLegacies,
      playerNation.economyInvestmentTier,
      playerNation.researchInvestmentTier,
    ]
  );
  const playerLegacyPoints = getNationLegacyPoints(playerNation);

  const buildCostMult = useMemo(() => {
    let m = advMods.buildCostMult * legMods.buildCostMult;
    const techs = playerNation.unlockedTechs || [];
    if (techs.includes('eco_2b')) m *= 0.88;
    if (techs.includes('adm_1b')) m *= 0.9;
    if (techs.includes('sci_4b')) m *= 0.85;
    if (techs.includes('sci_6b')) m *= 0.9;
    if (techs.includes('sci_11b')) m *= 0.88;
    return Math.max(0.58, m);
  }, [playerNation.unlockedTechs, advMods.buildCostMult, legMods.buildCostMult]);

  const buildDurationMult = useMemo(
    () => getBuildingDurationMultiplier(playerNation, gameMode),
    [playerNation, gameMode]
  );
  const cap = useMemo(
    () => computeNationConstructionCapacity(playerNation, territories),
    [playerNation, territories]
  );

  const catalogItems = useMemo<ConstructionCatalogItem[]>(() => {
    const unlockedTechs = playerNation.unlockedTechs || [];
    const bldItems: ConstructionCatalogItem[] = BUILDINGS.filter(
      (b) =>
        !REMOVED_ENERGY_BUILDING_TYPES.has(b.id) &&
        (!b.requiredTechId || unlockedTechs.includes(b.requiredTechId))
    )
      .slice()
      .sort((a, b) => (BUILDING_DISPLAY_ORDER[a.id] ?? 99) - (BUILDING_DISPLAY_ORDER[b.id] ?? 99))
      .map((b) => ({
        kind: 'BUILDING',
        id: `bld:${b.id}`,
        buildingType: b.id,
        title: getBuildingDisplayName(b, gameMode) || b.id,
        description: BUILDING_DETAILS[b.id],
        numericBonuses: BUILDING_CLEAR_HIGHLIGHTS[b.id] || [BUILDING_PURPOSE[b.id]],
        categories: BUILDING_CATEGORY_MAP[b.id] || ['ECONOMY'],
        baseCost: b.baseCost,
        baseBuildDays: b.baseBuildDays ?? 145,
        maxLevel: getEffectiveBuildingMaxLevel(b, playerNation),
        requiresCoastal: b.requiresCoastal,
        requiresCapital: b.requiresCapital,
        requiredTechId: b.requiredTechId,
        glyph: BUILDING_GLYPH_MAP[b.id] || 'hammer',
        artwork: getBuildingArtwork(b.id),
      }));

    const specItems: ConstructionCatalogItem[] = SPECIALTY_PRODUCTION_OPTIONS.filter((opt) =>
      ownedTerritories.some((t) => t.resource === opt.resource)
    ).map((opt) => {
      const boostDef = BUILDINGS.find((b) => b.id === opt.buildingBoost);
      const boostName = boostDef ? getBuildingDisplayName(boostDef, gameMode) : opt.buildingBoost;
      return {
        kind: 'SPECIALTY',
        id: `spec:${opt.id}`,
        option: opt,
        title: opt.name,
        description: formatSpecialtyDescription(opt.gdpBonus, opt.buildingBoost, boostName),
        numericBonuses: formatSpecialtyNumericBonuses(opt.gdpBonus, opt.buildingBoost, boostName),
        categories: ['RESOURCES'],
        baseCost: opt.costGold,
        baseBuildDays: opt.buildDays,
        maxLevel: getEffectiveBuildingMaxLevel(opt.buildingBoost, playerNation),
        artwork: getSpecialtyArtwork(opt.id),
      };
    });

    return [...bldItems, ...specItems];
  }, [gameMode, playerNation, ownedTerritories]);

  const filteredItems = useMemo(() => {
    if (category === 'ALL') return catalogItems;
    return catalogItems.filter((item) => item.categories.includes(category));
  }, [catalogItems, category]);

  const activeItem =
    filteredItems.find((i) => i.id === selectedItemId) ??
    catalogItems.find((i) => i.id === selectedItemId) ??
    filteredItems[0] ??
    null;

  const activeBatchPlan = useMemo(() => {
    if (!activeItem) return null;
    return computeAffordableBatchPlan({
      kind: activeItem.kind,
      buildingType: activeItem.kind === 'BUILDING' ? activeItem.buildingType : undefined,
      specialtyOption: activeItem.kind === 'SPECIALTY' ? activeItem.option : undefined,
      playerNation,
      ownedTerritories,
    });
  }, [activeItem, playerNation, ownedTerritories]);

  const activeQueueRows = useMemo(() => {
    const rows: Array<{
      territoryId: string;
      provinceName: string;
      buildingTitle: string;
      pct: number;
      remainingDays: number;
    }> = [];
    for (const t of ownedTerritories) {
      for (const job of t.constructionQueue || []) {
        const bDef = BUILDINGS.find((b) => b.id === job.building);
        rows.push({
          territoryId: t.id,
          provinceName: cleanProvinceName(t.name),
          buildingTitle: bDef ? getBuildingDisplayName(bDef, gameMode) : job.building,
          pct: Math.max(4, Math.min(100, Math.round((job.progressDays / Math.max(1, job.totalDays)) * 100))),
          remainingDays: Math.max(1, job.totalDays - job.progressDays),
        });
      }
    }
    return rows;
  }, [ownedTerritories, gameMode]);

  const cityRows = useMemo(() => {
    if (!activeItem) return [];
    const q = citySearch.trim().toLocaleLowerCase('tr-TR');
    return ownedTerritories
      .filter((t) => !q || cleanProvinceName(t.name).toLocaleLowerCase('tr-TR').includes(q))
      .map((t) => {
        const queue = t.constructionQueue || [];
        if (activeItem.kind === 'BUILDING') {
          const bType = activeItem.buildingType;
          const currentLvl = t.buildings?.[bType] || 0;
          const queueIdx = queue.findIndex((x) => x.building === bType);
          const cost = computeBuildingUpgradeCost(
            activeItem.baseCost,
            currentLvl,
            playerNation
          );
          const totalDays = calculateBuildingConstructionDays(
            activeItem.baseBuildDays,
            currentLvl,
            buildDurationMult
          );
          const legacyCost = computeBuildingLegacyCost(bType, currentLvl);
          const reqTech = getBuildingLevelTechRequirement(bType, currentLvl + 1);
          const missingTech = Boolean(reqTech && !(playerNation.unlockedTechs || []).includes(reqTech));
          const slotCheck = canAddBuildingToProvinceSlot(t, bType, playerNation);
          const slotInfo = computeProvinceBuildingSlots(t, playerNation);
          const impact = previewBuildingConcreteImpact(t, playerNation, bType, 0);
          const incompat =
            (activeItem.requiresCapital && !t.isCapital && t.id !== playerNation.capitalTerritoryId) ||
            (activeItem.requiresCoastal && !isTerritoryCoastal(t));
          let reason: string | null = null;
          if (currentLvl >= activeItem.maxLevel) reason = 'Azami';
          else if (queueIdx >= 0) reason = 'İnşada';
          else if (missingTech) reason = `Teknoloji Sv.${currentLvl + 1}`;
          else if (!slotCheck.allowed) reason = `Yuva Dolu (${slotInfo.usedSlots}/${slotInfo.maxSlots})`;
          else if (cap.remainingSlots <= 0) reason = 'Şantiye Dolu';
          return {
            territory: t,
            currentLvl,
            maxLvl: activeItem.maxLevel,
            cost,
            legacyCost,
            totalDays,
            slotLabel: `${slotInfo.usedSlots}/${slotInfo.maxSlots}`,
            gainLabel: impact.summaryText,
            hidden: incompat,
            eligible: !incompat && !reason,
            reason,
          };
        } else {
          const opt = activeItem.option;
          const elig = getSpecialtyTerritoryEligibility(t, opt, playerNation);
          const slotCheck = canAddBuildingToProvinceSlot(t, opt.buildingBoost, playerNation);
          const slotInfo = computeProvinceBuildingSlots(t, playerNation);
          const wrongRes = t.resource !== opt.resource;
          let reason: string | null = null;
          if (elig.reason === 'MAXED') reason = 'Azami';
          else if (elig.reason === 'IN_PROGRESS') reason = 'İnşada';
          else if (!slotCheck.allowed) reason = `Yuva Dolu (${slotInfo.usedSlots}/${slotInfo.maxSlots})`;
          else if (cap.remainingSlots <= 0) reason = 'Şantiye Dolu';
          return {
            territory: t,
            currentLvl: elig.currentLvl,
            maxLvl: elig.maxLvl,
            cost: opt.costGold,
            legacyCost: 0,
            totalDays: opt.buildDays,
            slotLabel: `${slotInfo.usedSlots}/${slotInfo.maxSlots}`,
            gainLabel: formatSpecialtyNumericBonuses(opt.gdpBonus, opt.buildingBoost, opt.shortName)[0],
            hidden: wrongRes,
            eligible: !wrongRes && !reason,
            reason,
          };
        }
      })
      .filter((r) => !r.hidden)
      .sort(
        (a, b) =>
          Number(a.reason === 'Azami') - Number(b.reason === 'Azami') ||
          Number(b.territory.id === selectedTerritory?.id) - Number(a.territory.id === selectedTerritory?.id)
      );
  }, [activeItem, ownedTerritories, citySearch, buildDurationMult, playerNation, cap.remainingSlots, selectedTerritory?.id]);

  const handleBatchBuild = () => {
    if (!activeItem || !activeBatchPlan || activeBatchPlan.affordableCount === 0) return;
    sound.playBuild();
    if (activeItem.kind === 'BUILDING') {
      if (onBatchUpgradeBuilding) onBatchUpgradeBuilding(activeItem.buildingType);
      else activeBatchPlan.affordableTerritoryIds.forEach((tid) => onUpgradeBuilding(tid, activeItem.buildingType));
    } else if (onInvestSpecialtyProduction) {
      onInvestSpecialtyProduction(activeBatchPlan.affordableTerritoryIds, activeItem.option.id);
    }
  };

  return (
    <div
      data-testid="hoi4-construction-panel"
      className="grid grid-cols-1 lg:grid-cols-12 gap-3 text-xs text-slate-100 h-full min-h-0"
    >
      {/* Column 1: YAPI KATALOĞU */}
      <section className="lg:col-span-4 rounded-md bg-[#121821] border border-slate-700/80 p-3 flex flex-col gap-2 min-h-0 max-h-[540px]">
        <div className="flex items-center justify-between border-b border-slate-700/70 pb-1.5 shrink-0">
          <span className="font-extrabold uppercase tracking-wide text-amber-200 flex items-center gap-1.5">
            <ProductionAnvilEmblem className="w-4 h-4" />
            <span>Yapı Kataloğu</span>
          </span>
          <span className="font-mono-num text-[10.5px] text-sky-300 font-bold">
            {filteredItems.length} Yapı
          </span>
        </div>

        <div role="tablist" aria-label="İnşaat kategorileri" className="grid grid-cols-3 gap-1 shrink-0">
          {(
            [
              { id: 'ALL', label: 'Tümü' },
              { id: 'ECONOMY', label: 'Ekonomi' },
              { id: 'MILITARY', label: 'Askerî' },
              { id: 'SCIENCE', label: 'Bilim' },
              { id: 'DIPLOMACY', label: 'İdare' },
              { id: 'RESOURCES', label: 'Kaynak' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={category === t.id}
              onClick={() => {
                sound.playClick();
                setCategory(t.id);
              }}
              className={`py-1 rounded border text-[10.5px] font-bold cursor-pointer ${
                category === t.id
                  ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                  : 'bg-[#0d1219] border-slate-700 text-slate-300 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="space-y-1.5 flex-1 min-h-0 overflow-y-auto pr-0.5">
          {filteredItems.map((item) => {
            const isSel = activeItem?.id === item.id;
            const cost =
              item.kind === 'BUILDING'
                ? computeBuildingUpgradeCost(item.baseCost, 0, playerNation)
                : item.baseCost;
            const days = item.kind === 'BUILDING' ? calculateBuildingConstructionDays(item.baseBuildDays, 0, buildDurationMult) : item.baseBuildDays;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`hoi4-construct-item-${item.id}`}
                onClick={() => {
                  sound.playClick();
                  setSelectedItemId(item.id);
                }}
                className={`w-full p-2 rounded border text-left flex items-center gap-2 cursor-pointer transition-colors ${
                  isSel ? 'bg-sky-950/70 border-sky-400' : 'bg-[#0d1219] border-slate-700/75 hover:border-slate-500'
                }`}
              >
                <div className="w-8 h-8 rounded bg-[#151d28] border border-slate-600/80 flex items-center justify-center shrink-0">
                  <AoH3GlyphSvg name={item.kind === 'BUILDING' ? item.glyph : 'hammer'} className="w-4 h-4 text-amber-300" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex justify-between gap-1 font-bold">
                    <span className="text-slate-100 truncate">{item.title}</span>
                    <span className="font-mono-num text-amber-300 shrink-0">{cost}A</span>
                  </div>
                  <div className="text-[10px] text-emerald-300/90 truncate">
                    {item.numericBonuses[0]} · {days}g
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Column 2: AKTİF İNŞAAT SIRASI & UYGUN ŞEHİRLER */}
      <section className="lg:col-span-4 rounded-md bg-[#121821] border border-slate-700/80 p-3 flex flex-col gap-2 min-h-0 max-h-[540px]">
        <div className="flex items-center justify-between border-b border-slate-700/70 pb-1.5 shrink-0">
          <span className="font-extrabold uppercase tracking-wide text-sky-200 truncate">
            {activeItem ? activeItem.title : 'Şehir Seçimi'}
          </span>
          <span className="font-mono-num text-[10px] text-emerald-300 shrink-0">
            {cityRows.filter((r) => r.eligible).length} Uygun
          </span>
        </div>

        {activeQueueRows.length > 0 && (
          <div className="p-2 rounded bg-[#0d1219] border border-sky-500/40 space-y-1 max-h-[110px] overflow-y-auto shrink-0">
            <div className="text-[10px] font-bold uppercase text-sky-300">
              Aktif İnşaat Sırası ({activeQueueRows.length})
            </div>
            {activeQueueRows.map((q, idx) => (
              <div key={`${q.territoryId}-${idx}`} className="space-y-0.5 text-[10px]">
                <div className="flex justify-between">
                  <span className="text-slate-200 truncate">{q.buildingTitle} · {q.provinceName}</span>
                  <span className="font-mono-num text-amber-300">{q.remainingDays}g (%{q.pct})</span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-900 overflow-hidden">
                  <div className="h-full bg-gradient-to-r from-sky-500 to-emerald-400" style={{ width: `${q.pct}%` }} />
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="relative shrink-0">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={citySearch}
            onChange={(e) => setCitySearch(e.target.value)}
            placeholder="Şehir ara..."
            className="w-full pl-8 pr-3 py-1.5 rounded bg-[#0c1017] border border-slate-700 focus:border-sky-400 focus:outline-none text-xs text-slate-100"
          />
        </div>

        <div className="space-y-1.5 flex-1 min-h-0 overflow-y-auto pr-0.5">
          {cityRows.map((row) => {
            const canAfford = playerNation.treasury >= row.cost && playerLegacyPoints >= row.legacyCost;
            const clickable = row.eligible && canAfford;
            return (
              <div
                key={row.territory.id}
                className={`p-2 rounded border flex items-center justify-between gap-2 ${
                  clickable ? 'bg-[#0d1219] border-slate-700/80' : 'bg-[#0b0f15] border-slate-800 opacity-70'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    sound.playSelectTerritory();
                    onSelectTerritory(row.territory.id);
                  }}
                  className="flex items-center gap-1.5 min-w-0 flex-1 text-left cursor-pointer"
                >
                  {row.territory.isCapital ? (
                    <Star className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  ) : (
                    <MapPin className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="font-bold text-slate-100 truncate">
                      {cleanProvinceName(row.territory.name)}{' '}
                      <span className="font-mono-num text-[9.5px] text-slate-400">Yuva {row.slotLabel}</span>
                    </div>
                    <div className="text-[10px] font-mono-num text-emerald-300 truncate">
                      Sv.{row.currentLvl}/{row.maxLvl} · {row.gainLabel} · {row.totalDays}g
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  disabled={!clickable || !activeItem}
                  data-testid={`construct-city-btn-${row.territory.id}`}
                  onClick={() => {
                    if (!activeItem) return;
                    sound.playBuild();
                    if (activeItem.kind === 'BUILDING') onUpgradeBuilding(row.territory.id, activeItem.buildingType);
                    else if (onInvestSpecialtyProduction) onInvestSpecialtyProduction([row.territory.id], activeItem.option.id);
                  }}
                  className={`px-2 py-1 rounded text-[10px] font-mono-num font-extrabold shrink-0 cursor-pointer border ${
                    clickable
                      ? 'bg-sky-700 hover:bg-sky-600 border-sky-400 text-white'
                      : 'bg-[#141a24] border-slate-700 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  {row.reason === 'Azami' ? (
                    <span className="inline-flex items-center gap-0.5"><Check className="w-3 h-3 text-emerald-400" />Azami</span>
                  ) : row.reason ? (
                    row.reason
                  ) : (
                    `${row.cost}A${row.legacyCost > 0 ? `·${row.legacyCost}M` : ''}`
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Column 3: SANAYİ KAPASİTESİ, ENERJİ & TOPLU İNŞA */}
      <section className="lg:col-span-4 rounded-md bg-[#121821] border border-slate-700/80 p-3 flex flex-col gap-2.5 max-h-[540px] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-700/70 pb-1.5">
          <span className="font-extrabold uppercase tracking-wide text-emerald-300 flex items-center gap-1.5">
            <FactoryEmblem className="w-4 h-4" />
            <span>Sanayi &amp; Kapasite</span>
          </span>
          <span className="font-mono-num text-amber-300 font-bold">
            {cap.activeCount}/{cap.maxConcurrent} Şantiye
          </span>
        </div>

        <div className="p-2.5 rounded bg-[#0d1219] border border-slate-700/70 space-y-1.5">
          <div className="flex justify-between text-[10.5px] font-bold">
            <span className="text-slate-300">Aktif Şantiye Kullanımı</span>
            <span className="font-mono-num text-sky-300">{cap.remainingSlots} Boş Şantiye</span>
          </div>
          <div className="h-2 rounded-full bg-slate-900 border border-slate-700 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-amber-500 to-sky-400"
              style={{ width: `${Math.min(100, Math.round((cap.activeCount / Math.max(1, cap.maxConcurrent)) * 100))}%` }}
            />
          </div>
          <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono-num pt-1">
            <div className="p-1.5 rounded bg-[#141a24] border border-slate-700/60">
              <div className="text-slate-400">Aktif Şantiye</div>
              <div className={`font-bold ${cap.remainingSlots > 0 ? 'text-emerald-300' : 'text-amber-300'}`}>
                {cap.activeCount}/{cap.maxConcurrent} ({cap.remainingSlots} boş)
              </div>
            </div>
            <div className="p-1.5 rounded bg-[#141a24] border border-slate-700/60">
              <div className="text-slate-400">Maliyet / Süre</div>
              <div className="font-bold text-amber-300">
                ×{buildCostMult.toFixed(2)} / ×{buildDurationMult.toFixed(2)}
              </div>
            </div>
          </div>
        </div>

        {activeItem && (
          <div className="p-2.5 rounded bg-[#0d1219] border border-slate-700/70 space-y-2">
            <div className="font-bold text-slate-100 flex items-center justify-between">
              <span>{activeItem.title}</span>
              {activeItem.kind === 'BUILDING' && (
                <span className="font-mono-num text-[10px] text-rose-300">
                  -{(BUILDING_MAINTENANCE_GOLD_PER_LEVEL[activeItem.buildingType] ?? 0.5).toLocaleString('tr-TR')} A/g
                </span>
              )}
            </div>
            <p className="text-[10.5px] text-slate-300 leading-relaxed">{activeItem.description}</p>
            {activeBatchPlan && activeBatchPlan.affordableCount > 0 && (
              <button
                type="button"
                data-testid="hoi4-batch-construct-btn"
                onClick={handleBatchBuild}
                className="w-full min-h-[38px] px-3 rounded bg-emerald-800/85 hover:bg-emerald-700 border border-emerald-400/65 text-white font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Hammer className="w-4 h-4" />
                <span>
                  Toplu İnşa ({activeBatchPlan.affordableCount} Şehir · {activeBatchPlan.totalGoldCost.toLocaleString('tr-TR')}A)
                </span>
              </button>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-1.5 pt-1 mt-auto">
          {onSetActiveTab && (
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                onSetActiveTab('ECONOMY');
              }}
              className="min-h-[36px] px-2 rounded bg-[#18202c] hover:bg-slate-700 border border-sky-400/50 text-sky-100 font-extrabold flex items-center justify-center gap-1 cursor-pointer"
            >
              <SupplyCrateEmblem className="w-3.5 h-3.5" />
              <span>Ekonomi</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onClose();
            }}
            className="min-h-[36px] px-2 rounded bg-rose-950/85 hover:bg-rose-900 border border-rose-500/55 text-rose-100 font-extrabold cursor-pointer"
          >
            Haritaya Dön
          </button>
        </div>
      </section>
    </div>
  );
};
