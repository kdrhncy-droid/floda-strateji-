import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Hammer,
  Info,
  Layers,
  MapPin,
  Star,
} from 'lucide-react';
import { AoH3PaintedEmblem } from '../common/AoH3PaintedEmblem';
import { ConstructionOfficeUpgradeCard } from './ConstructionOfficeUpgradeCard';
import { Territory } from '../../types/game';
import { CommandDrawersProps } from './drawerTypes';
import {
  BUILDINGS,
  getBuildingDisplayName,
  getTechTreeForMode,
} from '../../data/world2026Data';
import {
  SPECIALTY_PRODUCTION_OPTIONS,
  getSpecialtyTerritoryEligibility,
} from '../../engine/empireAndArmyActions';
import {
  computeAffordableBatchPlan,
  HOLD_BUILD_DURATION_MS,
} from '../../engine/constructionBatchHelper';
import { isTerritoryCoastal } from '../../engine/worldBuilder';
import {
  BUILDING_CLEAR_HIGHLIGHTS,
  BUILDING_DETAILS,
  BUILDING_PURPOSE,
  previewBuildingConcreteImpact,
  previewLocalBuildingImpact,
} from '../../engine/buildingImpactPreview';
import { BUILDING_MAINTENANCE_GOLD_PER_LEVEL } from '../../engine/simulationEngine';
import {
  canAddBuildingToProvinceSlot,
  computeNationConstructionCapacity,
  computeNationEnergyProfile,
  computeProvinceBuildingSlots,
  getBuildingLevelTechRequirement,
} from '../../engine/energyAndConstructionEngine';
import { calculateBuildingConstructionDays, getBuildingDurationMultiplier } from '../../engine/constructionDuration';
import { computeTechAdvantageModifiers } from '../../engine/researchAndAdvantagesEngine';
import {
  computeBuildingLegacyCost,
  computeCivilizationLegacyModifiers,
  getNationLegacyPoints,
} from '../../engine/civilizationLegacyEngine';
import { cleanProvinceName } from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';
import { AoH3GlyphSvg, ResourceSvg } from '../illustrations/AoH3Illustrations';
import { getBuildingArtwork, getSpecialtyArtwork } from './buildingArtwork';
import {
  BUILDING_CATEGORY_MAP,
  BUILDING_GLYPH_MAP,
  BuildingCardEffectFooter,
  CATEGORY_LABEL_MAP,
  ConstructionCatalogItem,
  ConstructionCategory,
  ConstructionTelemetryStrip,
  LockedResourcesSection,
} from './ConstructionDrawerSubparts';

function getCityBeforeAfterGain(
  item: ConstructionCatalogItem,
  t: Territory,
  nation: CommandDrawersProps['playerNation'],
  isMaxed: boolean,
): string {
  if (isMaxed) return 'Azami seviye';
  const building = item.kind === 'BUILDING' ? item.buildingType : item.option.buildingBoost;
  const extraBaseGdp = item.kind === 'SPECIALTY' ? item.option.gdpBonus : 0;
  const { before, after } = previewLocalBuildingImpact(t, nation, building, extraBaseGdp);
  const formatMult = (value: number) => value.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `Yerel üretim ${before.effectiveDailyGdp} → ${after.effectiveDailyGdp} · Bina çarpanı ${formatMult(before.buildingInvestmentMult)} → ${formatMult(after.buildingInvestmentMult)}`;
}

export const ConstructionDrawer: React.FC<CommandDrawersProps> = ({
  playerNation,
  selectedTerritory,
  territories,
  onUpgradeBuilding,
  onUpgradeConstructionOffice,
  onBatchUpgradeBuilding,
  onInvestSpecialtyProduction,
  activeConstructionSelection,
  onChangeConstructionSelection,
  onSelectTerritory,
  gameMode = 'EMPIRES_1440',
}) => {
  const [category, setCategory] = useState<ConstructionCategory>('ALL');
  const [selectedItemId, setSelectedItemId] = useState<string>('bld:factory');
  const [viewMode, setViewMode] = useState<'CATALOG' | 'CITIES'>('CATALOG');
  const [expandedInfoId, setExpandedInfoId] = useState<string | null>(null);
  const [brokenArtworkIds, setBrokenArtworkIds] = useState<Record<string, boolean>>({});

  // Press-and-hold batch build state (0 -> 100 over HOLD_BUILD_DURATION_MS)
  const [holdState, setHoldState] = useState<{
    itemId: string;
    pct: number;
  } | null>(null);
  const [completedFlash, setCompletedFlash] = useState<{
    itemId: string;
    label: string;
  } | null>(null);

  const holdRafRef = useRef<number | null>(null);
  const holdStartMsRef = useRef<number>(0);
  const holdOriginRef = useRef<{ x: number; y: number } | null>(null);
  const holdItemRef = useRef<ConstructionCatalogItem | null>(null);
  const didCompleteHoldRef = useRef<boolean>(false);
  const flashTimerRef = useRef<number | null>(null);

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
    () => getBuildingDurationMultiplier(playerNation),
    [playerNation]
  );

  const nationEnergyProfile = useMemo(
    () => computeNationEnergyProfile(playerNation, ownedTerritories),
    [playerNation, ownedTerritories]
  );

  const nationConstructionCap = useMemo(
    () => computeNationConstructionCapacity(playerNation, territories),
    [playerNation, territories]
  );

  const getBuildingCostAndDays = (
    defBaseCost: number,
    defBaseBuildDays: number,
    currentLvl: number
  ) => {
    const cost = Math.max(
      80,
      Math.round(defBaseCost * Math.pow(1.6, currentLvl) * buildCostMult)
    );
    const totalDays = calculateBuildingConstructionDays(defBaseBuildDays, currentLvl, buildDurationMult);
    return { cost, totalDays };
  };

  // Strictly hide buildings whose requiredTechId is NOT unlocked yet
  const catalogItems = useMemo<ConstructionCatalogItem[]>(() => {
    const unlockedTechs = playerNation.unlockedTechs || [];
    const bldItems: ConstructionCatalogItem[] = BUILDINGS.filter(
      (b) => !b.requiredTechId || unlockedTechs.includes(b.requiredTechId)
    ).map((b) => ({
      kind: 'BUILDING',
      id: `bld:${b.id}`,
      buildingType: b.id,
      title: getBuildingDisplayName(b, gameMode) || b.id,
      description: BUILDING_DETAILS[b.id],
      numericBonuses: BUILDING_CLEAR_HIGHLIGHTS[b.id] || [BUILDING_PURPOSE[b.id]],
      categories: BUILDING_CATEGORY_MAP[b.id] || ['ECONOMY'],
      baseCost: b.baseCost,
      baseBuildDays: b.baseBuildDays ?? 145,
      maxLevel: b.maxLevel,
      requiresCoastal: b.requiresCoastal,
      requiresCapital: b.requiresCapital,
      requiredTechId: b.requiredTechId,
      glyph: BUILDING_GLYPH_MAP[b.id] || 'hammer',
      artwork: getBuildingArtwork(b.id),
    }));

    const specItems: ConstructionCatalogItem[] = SPECIALTY_PRODUCTION_OPTIONS.map(
      (opt) => ({
        kind: 'SPECIALTY',
        id: `spec:${opt.id}`,
        option: opt,
        title: opt.name,
        description: `Tamamlandığında temel GSYİH +${opt.gdpBonus} ve ${getBuildingDisplayName(BUILDINGS.find((b) => b.id === opt.buildingBoost)!, gameMode)} için +1 seviye sağlar. Yerel üretimdeki değişim şehre bağlıdır.`,
        numericBonuses: [
          `Temel GSYİH: +${opt.gdpBonus}`,
          'Eyalet etkisi şehre göre değişir',
        ],
        categories: ['RESOURCES'],
        baseCost: opt.costGold,
        baseBuildDays: opt.buildDays,
        maxLevel: 5,
        artwork: getSpecialtyArtwork(opt.id),
      })
    );

    return [...bldItems, ...specItems];
  }, [gameMode, playerNation.unlockedTechs]);

  // Built / Eligible counts + ongoing progress + affordable batch plan per item
  const itemCountsAndStats = useMemo(() => {
    const map: Record<
      string,
      {
        builtCount: number;
        eligibleTotal: number;
        queuedCount: number;
        maxPct: number;
        batchPlan: ReturnType<typeof computeAffordableBatchPlan>;
      }
    > = {};
    for (const item of catalogItems) {
      let builtCount = 0;
      let eligibleTotal = 0;
      let queuedCount = 0;
      let maxPct = 0;

      for (const t of ownedTerritories) {
        if (item.kind === 'BUILDING') {
          const compat =
            (!item.requiresCapital ||
              t.isCapital ||
              t.id === playerNation.capitalTerritoryId) &&
            (!item.requiresCoastal || isTerritoryCoastal(t));
          if (compat) {
            eligibleTotal += 1;
            if ((t.buildings?.[item.buildingType] || 0) > 0) {
              builtCount += 1;
            }
          }
          const q = t.constructionQueue || [];
          q.forEach((job, idx) => {
            if (job.building === item.buildingType) {
              queuedCount += 1;
              if (idx === 0) {
                const pct = Math.min(
                  99,
                  Math.round((job.progressDays / Math.max(1, job.totalDays)) * 100)
                );
                maxPct = Math.max(maxPct, pct);
              }
            }
          });
        } else {
          if (t.resource === item.option.resource) {
            eligibleTotal += 1;
            const elig = getSpecialtyTerritoryEligibility(t, item.option);
            if (elig.currentLvl > 0) builtCount += 1;
            if (elig.reason === 'IN_PROGRESS') queuedCount += 1;
          }
        }
      }

      const batchPlan = computeAffordableBatchPlan({
        kind: item.kind,
        buildingType: item.kind === 'BUILDING' ? item.buildingType : undefined,
        specialtyOption: item.kind === 'SPECIALTY' ? item.option : undefined,
        playerNation,
        ownedTerritories,
      });

      map[item.id] = { builtCount, eligibleTotal, queuedCount, maxPct, batchPlan };
    }
    return map;
  }, [catalogItems, ownedTerritories, playerNation]);

  const lockedResourceItems = useMemo(() => {
    if (ownedTerritories.length === 0) return [];
    return catalogItems.filter(
      (item): item is Extract<ConstructionCatalogItem, { kind: 'SPECIALTY' }> =>
        item.kind === 'SPECIALTY' &&
        (itemCountsAndStats[item.id]?.eligibleTotal ?? 0) === 0
    );
  }, [catalogItems, itemCountsAndStats, ownedTerritories.length]);

  const visibleCatalogItems = useMemo(() => {
    if (ownedTerritories.length === 0) return catalogItems;
    return catalogItems.filter((item) => {
      if (item.kind === 'SPECIALTY') {
        return (itemCountsAndStats[item.id]?.eligibleTotal ?? 0) > 0;
      }
      return true;
    });
  }, [catalogItems, itemCountsAndStats, ownedTerritories.length]);

  const filteredItems = useMemo(() => {
    if (category === 'ALL') return visibleCatalogItems;
    return visibleCatalogItems.filter((item) => item.categories.includes(category));
  }, [visibleCatalogItems, category]);

  const activeItem =
    filteredItems.find((i) => i.id === selectedItemId) ??
    visibleCatalogItems.find((i) => i.id === selectedItemId) ??
    filteredItems[0] ??
    null;

  useEffect(() => {
    if (activeItem && activeItem.id !== selectedItemId) {
      setSelectedItemId(activeItem.id);
    }
  }, [activeItem, selectedItemId]);

  // Sync active construction selection to App so clicking a province on the open map immediately builds
  useEffect(() => {
    if (!onChangeConstructionSelection) return;
    if (!activeItem) {
      onChangeConstructionSelection(null);
      return;
    }
    if (activeItem.kind === 'BUILDING') {
      if (
        activeConstructionSelection?.kind !== 'BUILDING' ||
        activeConstructionSelection.building !== activeItem.buildingType
      ) {
        onChangeConstructionSelection({
          kind: 'BUILDING',
          building: activeItem.buildingType,
        });
      }
    } else if (
      activeConstructionSelection?.kind !== 'SPECIALTY' ||
      activeConstructionSelection.specialtyId !== activeItem.option.id
    ) {
      onChangeConstructionSelection({
        kind: 'SPECIALTY',
        specialtyId: activeItem.option.id,
      });
    }
  }, [
    activeItem,
    activeConstructionSelection,
    onChangeConstructionSelection,
  ]);

  const cancelHoldTimer = useCallback(() => {
    if (holdRafRef.current !== null) {
      cancelAnimationFrame(holdRafRef.current);
      holdRafRef.current = null;
    }
    holdOriginRef.current = null;
    holdItemRef.current = null;
    setHoldState(null);
  }, []);

  useEffect(() => {
    return () => {
      if (holdRafRef.current !== null) cancelAnimationFrame(holdRafRef.current);
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
    };
  }, []);

  const executeBatchBuildForItem = useCallback(
    (item: ConstructionCatalogItem) => {
      const plan = itemCountsAndStats[item.id]?.batchPlan;
      setSelectedItemId(item.id);
      if (item.kind === 'BUILDING') {
        if (onBatchUpgradeBuilding) {
          onBatchUpgradeBuilding(item.buildingType);
        } else if (plan && plan.affordableTerritoryIds.length > 0) {
          plan.affordableTerritoryIds.forEach((tid) =>
            onUpgradeBuilding(tid, item.buildingType)
          );
        }
      } else if (onInvestSpecialtyProduction) {
        if (plan && plan.affordableTerritoryIds.length > 0) {
          onInvestSpecialtyProduction(plan.affordableTerritoryIds, item.option.id);
        } else {
          const fallbackIds = ownedTerritories
            .filter((t) => t.resource === item.option.resource)
            .slice(0, 1)
            .map((t) => t.id);
          if (fallbackIds.length > 0) {
            onInvestSpecialtyProduction(fallbackIds, item.option.id);
          }
        }
      }

      const flashMsg =
        plan && plan.affordableCount > 0
          ? `${plan.affordableCount} Şehirde Başlatıldı (-${plan.totalGoldCost.toLocaleString('tr-TR')}A${plan.totalLegacyCost > 0 ? ` · ${plan.totalLegacyCost.toLocaleString('tr-TR')}M` : ''})`
          : 'Bütçe / Uygun Şehir Yetersiz';
      setCompletedFlash({ itemId: item.id, label: flashMsg });
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
      flashTimerRef.current = window.setTimeout(() => {
        setCompletedFlash(null);
      }, 1500);
    },
    [
      itemCountsAndStats,
      onBatchUpgradeBuilding,
      onUpgradeBuilding,
      onInvestSpecialtyProduction,
      ownedTerritories,
    ]
  );

  const startHoldForItem = useCallback(
    (item: ConstructionCatalogItem, e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      cancelHoldTimer();
      didCompleteHoldRef.current = false;
      holdItemRef.current = item;
      holdOriginRef.current = { x: e.clientX, y: e.clientY };
      holdStartMsRef.current = performance.now();
      setHoldState({ itemId: item.id, pct: 2 });

      const step = (now: number) => {
        if (!holdItemRef.current || holdItemRef.current.id !== item.id) return;
        const elapsed = now - holdStartMsRef.current;
        const pct = Math.min(100, Math.round((elapsed / HOLD_BUILD_DURATION_MS) * 100));
        setHoldState({ itemId: item.id, pct });

        if (elapsed >= HOLD_BUILD_DURATION_MS) {
          didCompleteHoldRef.current = true;
          cancelHoldTimer();
          executeBatchBuildForItem(item);
          return;
        }
        holdRafRef.current = requestAnimationFrame(step);
      };
      holdRafRef.current = requestAnimationFrame(step);
    },
    [cancelHoldTimer, executeBatchBuildForItem]
  );

  const handleHoldPointerMove = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      const origin = holdOriginRef.current;
      if (!origin) return;
      const dx = e.clientX - origin.x;
      const dy = e.clientY - origin.y;
      if (dx * dx + dy * dy > 14 * 14) {
        cancelHoldTimer();
      }
    },
    [cancelHoldTimer]
  );

  const cityRows = useMemo(() => {
    if (!activeItem) return [];

    return ownedTerritories
      .map((t) => {
        const queue = t.constructionQueue || [];
        if (activeItem.kind === 'BUILDING') {
          const bType = activeItem.buildingType;
          const currentLvl = t.buildings?.[bType] || 0;
          const queueIdx = queue.findIndex((q) => q.building === bType);
          const queueItem = queueIdx >= 0 ? queue[queueIdx] : undefined;
          const { cost, totalDays } = getBuildingCostAndDays(
            activeItem.baseCost,
            activeItem.baseBuildDays,
            currentLvl
          );
          const legacyCost = computeBuildingLegacyCost(bType, currentLvl);

          const requiredLevelTech = getBuildingLevelTechRequirement(
            bType,
            currentLvl + 1
          );
          const missingLevelTech = Boolean(
            requiredLevelTech &&
              !(playerNation.unlockedTechs || []).includes(requiredLevelTech)
          );
          const slotCheck = canAddBuildingToProvinceSlot(t, bType, playerNation);
          const slotInfo = computeProvinceBuildingSlots(t, playerNation);
          const concreteImpact = previewBuildingConcreteImpact(t, playerNation, bType, 0);

          let disabledReason: string | null = null;
          if (
            activeItem.requiresCapital &&
            !t.isCapital &&
            t.id !== playerNation.capitalTerritoryId
          ) {
            disabledReason = 'Sadece Başkent';
          } else if (activeItem.requiresCoastal && !isTerritoryCoastal(t)) {
            disabledReason = 'Kıyı Gerekli';
          } else if (currentLvl >= activeItem.maxLevel) {
            disabledReason = 'Azami';
          } else if (queueItem) {
            if (queueIdx === 0) {
              const pct = Math.round(
                (queueItem.progressDays / Math.max(1, queueItem.totalDays)) * 100
              );
              disabledReason = `İnşada %${pct}`;
            } else {
              disabledReason = `Sırada #${queueIdx + 1}`;
            }
          } else if (missingLevelTech) {
            disabledReason = `Teknoloji (Sv.${currentLvl + 1})`;
          } else if (!slotCheck.allowed) {
            disabledReason = `Slot Dolu (${slotInfo.usedSlots}/${slotInfo.maxSlots})`;
          } else if (nationConstructionCap.remainingSlots <= 0) {
            disabledReason = `Şantiye Dolu (${nationConstructionCap.activeCount}/${nationConstructionCap.maxConcurrent})`;
          }

          return {
            territory: t,
            currentLvl,
            maxLvl: activeItem.maxLevel,
            cost,
            legacyCost,
            totalDays,
            queueLen: queue.length,
            isMaxed: currentLvl >= activeItem.maxLevel,
            isHiddenIncompatible:
              (activeItem.requiresCapital &&
                !t.isCapital &&
                t.id !== playerNation.capitalTerritoryId) ||
              (activeItem.requiresCoastal && !isTerritoryCoastal(t)),
            eligible: !disabledReason,
            disabledReason,
            slotLabel: `Slot ${slotInfo.usedSlots}/${slotInfo.maxSlots}`,
            energyDelta: concreteImpact.energyDelta,
            gainLabel:
              currentLvl >= activeItem.maxLevel
                ? 'Azami seviye'
                : concreteImpact.summaryText,
          };
        } else {
          const opt = activeItem.option;
          const wrongResource = t.resource !== opt.resource;
          const elig = getSpecialtyTerritoryEligibility(t, opt);
          const queueIdx = queue.findIndex((q) => q.building === opt.buildingBoost);
          const queueItem = queueIdx >= 0 ? queue[queueIdx] : undefined;
          const requiredLevelTech = getBuildingLevelTechRequirement(
            opt.buildingBoost,
            elig.currentLvl + 1
          );
          const missingLevelTech = Boolean(
            requiredLevelTech &&
              !(playerNation.unlockedTechs || []).includes(requiredLevelTech)
          );
          const slotCheck = canAddBuildingToProvinceSlot(
            t,
            opt.buildingBoost,
            playerNation
          );
          const slotInfo = computeProvinceBuildingSlots(t, playerNation);
          const concreteImpact = previewBuildingConcreteImpact(
            t,
            playerNation,
            opt.buildingBoost,
            opt.gdpBonus
          );
          let disabledReason: string | null = null;
          if (wrongResource) {
            disabledReason = 'Kaynak Uygun Değil';
          } else if (elig.reason === 'MAXED') {
            disabledReason = 'Azami';
          } else if (elig.reason === 'IN_PROGRESS') {
            if (queueItem && queueIdx === 0) {
              const pct = Math.round(
                (queueItem.progressDays / Math.max(1, queueItem.totalDays)) * 100
              );
              disabledReason = `İnşada %${pct}`;
            } else if (queueIdx > 0) {
              disabledReason = `Sırada #${queueIdx + 1}`;
            } else {
              disabledReason = 'İnşada';
            }
          } else if (missingLevelTech) {
            disabledReason = `Teknoloji (Sv.${elig.currentLvl + 1})`;
          } else if (!slotCheck.allowed) {
            disabledReason = `Slot Dolu (${slotInfo.usedSlots}/${slotInfo.maxSlots})`;
          } else if (nationConstructionCap.remainingSlots <= 0) {
            disabledReason = `Şantiye Dolu (${nationConstructionCap.activeCount}/${nationConstructionCap.maxConcurrent})`;
          }
          return {
            territory: t,
            currentLvl: elig.currentLvl,
            maxLvl: elig.maxLvl,
            legacyCost: 0,
            cost: opt.costGold,
            totalDays: opt.buildDays,
            queueLen: queue.length,
            isMaxed: elig.reason === 'MAXED',
            isHiddenIncompatible: wrongResource,
            eligible: !disabledReason,
            disabledReason,
            slotLabel: `Slot ${slotInfo.usedSlots}/${slotInfo.maxSlots}`,
            energyDelta: concreteImpact.energyDelta,
            gainLabel:
              elig.reason === 'MAXED'
                ? 'Azami seviye'
                : `+${opt.gdpBonus} GSYİH · ${concreteImpact.summaryText}`,
          };
        }
      })
      .filter((row) => !row.isHiddenIncompatible)
      .sort((a, b) => {
        if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
        return (
          Number(b.territory.isCapital) - Number(a.territory.isCapital) ||
          b.territory.baseGdp - a.territory.baseGdp
        );
      });
  }, [
    activeItem,
    ownedTerritories,
    playerNation,
    buildCostMult,
    buildDurationMult,
    nationConstructionCap.activeCount,
    nationConstructionCap.maxConcurrent,
    nationConstructionCap.remainingSlots,
  ]);

  const handleCityClick = (city: Territory) => {
    if (!activeItem) return;
    sound.playClick();
    if (activeItem.kind === 'BUILDING') {
      onUpgradeBuilding(city.id, activeItem.buildingType);
    } else if (onInvestSpecialtyProduction) {
      onInvestSpecialtyProduction([city.id], activeItem.option.id);
    }
  };

  const activeItemStats = activeItem ? itemCountsAndStats[activeItem.id] : null;

  return (
    <div
      className="flex flex-col gap-1.5 h-full min-h-0"
      data-testid="construction-drawer"
      data-construction-view={viewMode}
    >
      {/* Top Bar: Active Build Sync Indicator, Construction Sites, Energy & Treasury */}
      <div className="space-y-1 shrink-0">
        <div className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-xl bg-[#19140e] border border-[#caa15a]/40 text-[11px]">
          <span className="inline-flex items-center gap-1.5 font-bold text-[#f3ead7] min-w-0">
            <Hammer className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
            <span className="truncate">
              {activeItem ? `${activeItem.title} · Haritadan tıkla` : 'Yapı Seçin'}
            </span>
          </span>
          <span className="font-mono-num tabular-nums font-extrabold text-[#e0b86e] shrink-0">
            {Math.floor(playerNation.treasury).toLocaleString('tr-TR')}A
          </span>
        </div>

        <ConstructionTelemetryStrip cap={nationConstructionCap} energy={nationEnergyProfile} gameMode={gameMode} />
        <ConstructionOfficeUpgradeCard nation={playerNation} onUpgrade={onUpgradeConstructionOffice} />
      </div>

      {viewMode === 'CATALOG' ? (
        <>
          {/* Sticky Category Filter Bar + Clean Hold-to-Build Hint */}
          <div className="landscape-left-sticky-tabs space-y-1 shrink-0">
            <div
              role="tablist"
              aria-label="İnşaat kategorileri"
              className="grid grid-cols-6 gap-1 bg-[#100d09] p-1 rounded-xl border border-[#caa15a]/30"
            >
              {(
                [
                  { id: 'ALL', label: 'Tümü' },
                  { id: 'ECONOMY', label: 'Ekonomi' },
                  { id: 'MILITARY', label: 'Askerî' },
                  { id: 'SCIENCE', label: 'Bilim' },
                  { id: 'DIPLOMACY', label: 'İdare' },
                  { id: 'RESOURCES', label: 'Kaynak' },
                ] as const
              ).map((tab) => {
                const active = category === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-testid={`construction-filter-${tab.id}`}
                    onClick={() => {
                      sound.playClick();
                      setCategory(tab.id);
                      const nextList =
                        tab.id === 'ALL'
                          ? visibleCatalogItems
                          : visibleCatalogItems.filter((item) =>
                              item.categories.includes(tab.id)
                            );
                      if (
                        nextList.length > 0 &&
                        !nextList.some((i) => i.id === selectedItemId)
                      ) {
                        setSelectedItemId(nextList[0].id);
                      }
                    }}
                    className={`min-h-[30px] sm:min-h-[34px] px-1 py-1 rounded-lg text-[10.5px] font-bold transition-colors truncate whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14100c] shadow'
                        : 'text-[#d8cbb5] hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2 px-1 text-[10px] text-[#c5b79e]">
              <span className="truncate">
                Dokun: Şehir seç · Basılı tut: Toplu inşa · Fiyat ve süre ilk seviye içindir
              </span>
              <span className="font-mono-num tabular-nums text-[#e0b86e] shrink-0">
                {filteredItems.length} Yapı
              </span>
            </div>
          </div>

          {/* Large Illustrated Oil-Painting Building Cards (Full Height, No Bottom City Split) */}
          <div
            data-testid="construction-catalog-list"
            className="flex-1 min-h-0 overflow-y-auto pr-0.5 pb-2 space-y-2.5"
          >
            {filteredItems.map((item) => {
              const isSelected = activeItem?.id === item.id;
              const stats = itemCountsAndStats[item.id] || {
                builtCount: 0,
                eligibleTotal: 0,
                queuedCount: 0,
                maxPct: 0,
                batchPlan: {
                  eligibleCount: 0,
                  affordableCount: 0,
                  affordableTerritoryIds: [],
                  totalGoldCost: 0,
                  totalLegacyCost: 0,
                  firstCityCost: 0,
                },
              };
              const hasActiveBuild = stats.queuedCount > 0;
              const imgBroken = brokenArtworkIds[item.id];
              const displayCost =
                item.kind === 'BUILDING'
                  ? Math.max(80, Math.round(item.baseCost * buildCostMult))
                  : item.baseCost;
              const displayDays =
                item.kind === 'BUILDING'
                  ? calculateBuildingConstructionDays(item.baseBuildDays, 0, buildDurationMult)
                  : item.baseBuildDays;
              const isInfoOpen = expandedInfoId === item.id;
              const isHoldingThis = holdState?.itemId === item.id;
              const holdPct = isHoldingThis ? holdState.pct : 0;
              const flashThis = completedFlash?.itemId === item.id ? completedFlash : null;
              const primaryCategoryLabel = CATEGORY_LABEL_MAP[item.categories[0]] || 'Ekonomi';

              return (
                <div
                  key={item.id}
                  className={`relative rounded-2xl border overflow-hidden transition-colors select-none ${
                    isHoldingThis
                      ? 'bg-[#251d13] border-[#f6d98e] ring-1 ring-[#f6d98e]/80 shadow-xl'
                      : isSelected
                      ? 'bg-[#201911] border-[#e0b86e]/85 shadow-lg'
                      : 'bg-[#17120d] border-[#caa15a]/35 hover:border-[#e0b86e]/70'
                  }`}
                >
                  {/* Main Interactive Large-Artwork Card Button (Click = City Picker, Hold = Build All Affordable) */}
                  <button
                    type="button"
                    data-testid={`construction-item-${item.id}`}
                    onPointerDown={(e) => startHoldForItem(item, e)}
                    onPointerMove={handleHoldPointerMove}
                    onPointerUp={cancelHoldTimer}
                    onPointerCancel={cancelHoldTimer}
                    onPointerLeave={cancelHoldTimer}
                    onContextMenu={(e) => e.preventDefault()}
                    onClick={() => {
                      if (didCompleteHoldRef.current) {
                        didCompleteHoldRef.current = false;
                        return;
                      }
                      sound.playClick();
                      setSelectedItemId(item.id);
                      setViewMode('CITIES');
                    }}
                    className="w-full text-left block cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e0b86e]"
                  >
                    {/* Large Full-Width Oil-Painted Building Showcase Artwork */}
                    <div
                      className="relative w-full h-[108px] sm:h-[118px] overflow-hidden border-b border-[#caa15a]/30"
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
                          onError={() =>
                            setBrokenArtworkIds((prev) => ({
                              ...prev,
                              [item.id]: true,
                            }))
                          }
                          style={{ objectPosition: item.artwork.objectPosition }}
                          className="w-full h-full object-cover"
                        />
                      )}

                      {/* Measured Scrim for Guaranteed Contrast */}
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-gradient-to-t from-[#120e0a] via-black/35 to-black/20 pointer-events-none"
                      />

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
                          <div className="absolute inset-0 flex flex-col items-center justify-center px-3 text-center">
                            <span className="font-mono-num tabular-nums text-2xl font-black text-[#fff7e2] drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
                              %{holdPct}
                            </span>
                            <span className="text-[11px] font-extrabold text-[#faf3e3] bg-black/75 px-2.5 py-0.5 rounded-lg border border-[#e0b86e]/60 mt-1">
                              {stats.batchPlan.affordableCount > 0
                                ? `Tüm Parayla Kur · ${stats.batchPlan.affordableCount} Şehir (-${stats.batchPlan.totalGoldCost.toLocaleString('tr-TR')}A${stats.batchPlan.totalLegacyCost > 0 ? ` · ${stats.batchPlan.totalLegacyCost.toLocaleString('tr-TR')}M` : ''})`
                                : 'Yetersiz Altın / Uygun Şehir Yok'}
                            </span>
                          </div>
                        </div>
                      )}

                      {/* Brief Completion Flash */}
                      {flashThis && !isHoldingThis && (
                        <div
                          data-testid="construction-batch-flash"
                          className="absolute inset-0 z-20 bg-emerald-950/85 flex items-center justify-center px-3 pointer-events-none"
                        >
                          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-200">
                            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                            <span>{flashThis.label}</span>
                          </span>
                        </div>
                      )}

                      {/* Top-Left Category Glyph & Quiet Text Metadata */}
                      <div className="absolute top-2 left-2 z-10 flex items-center gap-1.5 bg-black/70 px-2 py-0.5 rounded-lg border border-[#caa15a]/40 text-[10px] font-bold text-[#f3ead7]">
                        {item.kind === 'BUILDING' ? (
                          <AoH3GlyphSvg name={item.glyph} className="w-3.5 h-3.5 text-[#e0b86e]" />
                        ) : (
                          <ResourceSvg
                            resource={item.option.resource}
                            className="w-3.5 h-3.5"
                          />
                        )}
                        <span>{primaryCategoryLabel}</span>
                        <span aria-hidden="true" className="text-[#caa15a]/60">·</span>
                        <span className="font-mono-num tabular-nums text-[#e0b86e]">
                          {stats.builtCount}/{stats.eligibleTotal}
                        </span>
                      </div>

                      {/* Bottom Title & Cost Overlay directly on Artwork Scrim */}
                      <div className="absolute bottom-2 inset-x-2.5 z-10 flex items-end justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="font-display text-sm font-bold text-[#faf3e3] leading-tight truncate drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
                            {item.title}
                          </h3>
                          <div className="flex items-center gap-2 text-[10.5px] font-mono-num tabular-nums text-[#e5d8c0] mt-0.5">
                            <span className="inline-flex items-center gap-1 text-[#f3d285] font-extrabold">
                              <AoH3PaintedEmblem id="gold" size="2xs" />
                              <span>{item.kind === 'BUILDING' ? 'Sv.1: ' : ''}{displayCost}A</span>
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{displayDays}g</span>
                            {hasActiveBuild && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-emerald-300 font-bold">
                                  {stats.queuedCount} İnşada
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[#f3d285] shrink-0">
                          <span>Şehir Seç</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </span>
                      </div>

                      {/* Active Construction Progress Strip */}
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

                    <BuildingCardEffectFooter
                      item={item}
                      energy={nationEnergyProfile}
                      affordableCount={stats.batchPlan.affordableCount}
                    />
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
                      sound.playClick();
                      setExpandedInfoId((prev) => (prev === item.id ? null : item.id));
                    }}
                    className={`absolute top-1.5 right-1.5 z-30 w-9 h-9 [@media(pointer:coarse)]:w-11 [@media(pointer:coarse)]:h-11 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                      isInfoOpen
                        ? 'bg-[#caa15a] border-[#f6d98e] text-[#14100c]'
                        : 'bg-black/75 border-[#caa15a]/50 text-[#e0b86e] hover:text-white'
                    }`}
                  >
                    <Info className="w-4 h-4" />
                  </button>

                  {isInfoOpen && (
                    <div data-testid={`construction-info-${item.id}`} className="px-3 py-2.5 border-t border-[#caa15a]/25 bg-[#100d09] text-xs text-[#e6dcc9] leading-relaxed space-y-1.5">
                      <p><strong className="text-[#f3ead7]">Ne işe yarar: </strong>{item.description}</p>
                      {item.kind === 'BUILDING' && (
                        <>
                          <p><strong className="text-[#f3ead7]">Şartlar: </strong>
                            {item.requiresCapital ? 'Yalnızca başkent. ' : item.requiresCoastal ? 'Yalnızca kıyı eyaleti. ' : 'Uygun, işgal altında olmayan eyalet. '}
                            {item.requiredTechId ? `Gerekli teknoloji: ${getTechTreeForMode(gameMode).find((tech) => tech.id === item.requiredTechId)?.name || item.requiredTechId}. ` : ''}
                            Azami seviye {item.maxLevel} (Sv.3+ için dönem teknolojileri gerekir).
                          </p>
                          <p><strong className="text-[#f3ead7]">Bakım: </strong>Her yeni seviye için {BUILDING_MAINTENANCE_GOLD_PER_LEVEL[item.buildingType].toLocaleString('tr-TR')} A/gün temel bakım; ülke çapındaki indirimler nihai gideri değiştirir.</p>
                          {selectedTerritory?.ownerId === playerNation.id && (
                            <p><strong className="text-[#f3ead7]">{cleanProvinceName(selectedTerritory.name)} (tahmin): </strong>
                              {getCityBeforeAfterGain(item, selectedTerritory, playerNation, (selectedTerritory.buildings?.[item.buildingType] || 0) >= item.maxLevel)}. Bu üretim, net hazine geliri değildir; kurulabilirlik şehir seçiminde kontrol edilir.
                            </p>
                          )}
                        </>
                      )}
                      <p>Şehir seçimi ekranında ücret, süre, şehir slotu ve varsa miras bedeli gösterilir.</p>
                    </div>
                  )}
                </div>
              );
            })}

            <LockedResourcesSection items={category === 'RESOURCES' ? lockedResourceItems : []} category={category} unlockedTechs={playerNation.unlockedTechs} gameMode={gameMode} />
          </div>
        </>
      ) : (
        /* Dedicated City Picker View (Entered by clicking a building card) */
        activeItem && (
          <div
            data-testid="construction-city-picker-view"
            className="flex flex-col gap-2 flex-1 min-h-0"
          >
            {/* Back Navigation + Selected Building Header */}
            <div className="flex items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                data-testid="construction-back-btn"
                onClick={() => {
                  sound.playClick();
                  setViewMode('CATALOG');
                }}
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#1e1710] hover:bg-[#2a2016] border border-[#caa15a]/45 text-xs font-bold text-[#f3ead7] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-[#e0b86e]" />
                <span>Yapılara Dön</span>
              </button>

              {activeItemStats && activeItemStats.batchPlan.affordableCount > 0 && (
                <button
                  type="button"
                  data-testid="construction-city-view-build-all-btn"
                  onClick={() => {
                    sound.playClick();
                    executeBatchBuildForItem(activeItem);
                  }}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-105 text-[#14100c] text-[11px] font-extrabold font-mono-num tabular-nums inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 shadow"
                >
                  <Layers className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Hepsini Kur ({activeItemStats.batchPlan.affordableCount} · -
                    {activeItemStats.batchPlan.totalGoldCost.toLocaleString('tr-TR')}A
                    {activeItemStats.batchPlan.totalLegacyCost > 0
                      ? ` · ${activeItemStats.batchPlan.totalLegacyCost.toLocaleString('tr-TR')}M`
                      : ''})
                  </span>
                </button>
              )}
            </div>

            {/* Selected Building Compact Visual Header */}
            <div className="rounded-xl overflow-hidden border border-[#caa15a]/45 bg-[#17120d] shrink-0">
              <div
                className="relative h-[74px] w-full overflow-hidden"
                style={{ background: activeItem.artwork.fallbackGradient }}
              >
                {!brokenArtworkIds[activeItem.id] && (
                  <img
                    src={activeItem.artwork.src}
                    alt={activeItem.title}
                    draggable={false}
                    referrerPolicy="no-referrer"
                    style={{ objectPosition: activeItem.artwork.objectPosition }}
                    className="w-full h-full object-cover"
                  />
                )}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#120e0a] via-black/45 to-black/15"
                />
                <div className="absolute bottom-1.5 inset-x-2.5 flex items-end justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-display text-sm font-bold text-[#faf3e3] truncate">
                      {activeItem.title}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 text-[10px] font-mono-num font-bold text-emerald-400">
                      {activeItem.numericBonuses.map((line, i) => (
                        <span key={i} className="truncate">
                          {line}
                        </span>
                      ))}
                    </div>
                  </div>
                  <span className="font-mono-num tabular-nums text-[10.5px] font-extrabold text-emerald-300 shrink-0">
                    {cityRows.filter((r) => r.eligible).length} Uygun
                  </span>
                </div>
              </div>
            </div>

            {/* Full-Height Eligible Cities List */}
            <div
              data-testid="construction-city-list"
              className="space-y-1.5 flex-1 min-h-0 overflow-y-auto pr-0.5 pb-1"
            >
            <div data-testid="construction-cost-explanation" className="text-[10px] leading-snug text-[#c7b9a2] px-1 space-y-1">
              <p>Tek seferlik bedel: altın (A), varsa miras puanı (M). İnşaat tamamlanınca her yeni seviye için temel bakım: <strong className="text-[#f3d285]">{BUILDING_MAINTENANCE_GOLD_PER_LEVEL[activeItem.kind === 'BUILDING' ? activeItem.buildingType : activeItem.option.buildingBoost].toLocaleString('tr-TR')} A/gün</strong>.</p>
              <p>Süre, sırada bekleme hariçtir. Bu bakım indirim öncesidir; adliye, saray ve idare teknolojileri ülke giderini değiştirebilir. Yerel üretim tahmini net altın geliri değildir; vergi, asimilasyon ve diğer etkiler dahil değildir.</p>
            </div>
              {cityRows.length === 0 ? (
                <div className="p-4 rounded-xl bg-[#17120d] border border-[#caa15a]/25 text-center text-xs text-[#b8a990]">
                  Bu yapı için uygun şehir bulunmuyor.
                </div>
              ) : (
                cityRows.map((row) => {
                  const canAffordGold = playerNation.treasury >= row.cost;
                  const canAffordLegacy = playerLegacyPoints >= (row.legacyCost || 0);
                  const canAfford = canAffordGold && canAffordLegacy;
                  const clickable = row.eligible && canAfford;

                  return (
                    <div
                      key={row.territory.id}
                      className={`rounded-xl border px-2.5 py-2 flex items-center justify-between gap-2 transition-colors ${
                        clickable
                          ? 'bg-[#1a1510] border-[#caa15a]/35 hover:border-[#e0b86e]'
                          : 'bg-[#14100c] border-[#caa15a]/15 opacity-75'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          sound.playSelectTerritory();
                          onSelectTerritory(row.territory.id);
                        }}
                        className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        {row.territory.isCapital ? (
                          <Star className="w-4 h-4 text-[#e0b86e] shrink-0" />
                        ) : (
                          <MapPin className="w-4 h-4 text-[#caa15a] shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-[#faf3e3] truncate">
                              {cleanProvinceName(row.territory.name)}
                            </span>
                            <span className="text-[9.5px] font-mono-num text-[#9b8e78] shrink-0">
                              {row.slotLabel}
                            </span>
                          </div>
                          <div className="text-[10.5px] font-mono-num tabular-nums flex flex-wrap items-center gap-1.5">
                            <span className="text-[#b8a990]">
                              Sv.{row.currentLvl}/{row.maxLvl}
                            </span>
                            <span aria-hidden="true" className="text-[#786a55]">·</span>
                            <span className="text-emerald-400 font-bold">
                              {row.gainLabel}
                            </span>
                            <span aria-hidden="true" className="text-[#786a55]">·</span>
                            <span className="text-[#9b8e78]">{row.totalDays}g</span>
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        data-testid={`construct-city-btn-${row.territory.id}`}
                        disabled={!clickable}
                        onClick={() => handleCityClick(row.territory)}
                        className={`min-h-[38px] px-3 py-1.5 rounded-xl text-[11px] font-extrabold font-mono-num tabular-nums inline-flex items-center gap-1 shrink-0 transition-colors whitespace-nowrap ${
                          clickable
                            ? 'bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-110 text-[#14100c] cursor-pointer shadow'
                            : 'bg-[#1b1510] border border-[#caa15a]/20 text-[#8e806a] cursor-not-allowed'
                        }`}
                      >
                        {row.isMaxed ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Azami</span>
                          </>
                        ) : row.disabledReason ? (
                          <span>{row.disabledReason}</span>
                        ) : !canAfford ? (
                          <span className="text-rose-300">
                            {row.cost}A
                            {row.legacyCost > 0 ? ` · ${row.legacyCost}M` : ''}
                          </span>
                        ) : (
                          <>
                            <AoH3PaintedEmblem id="gold" size="2xs" />
                            <span>
                              {row.cost}A
                              {row.legacyCost > 0 ? ` · ${row.legacyCost}M` : ''}
                            </span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )
      )}
    </div>
  );
};
