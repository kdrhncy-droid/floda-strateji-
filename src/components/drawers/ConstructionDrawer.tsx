import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  MapPin,
  Star,
} from 'lucide-react';
import { AoH3PaintedEmblem } from '../common/AoH3PaintedEmblem';
import { Territory } from '../../types/game';
import { CommandDrawersProps } from './drawerTypes';
import {
  BUILDINGS,
  getBuildingDisplayName,
} from '../../data/world2026Data';
import {
  SPECIALTY_PRODUCTION_OPTIONS,
  getSpecialtyTerritoryEligibility,
} from '../../engine/empireAndArmyActions';
import { computeBuildingUpgradeCost } from '../../engine/actions/development/buildingUpgradeActions';
import {
  computeAffordableBatchPlan,
  HOLD_BUILD_DURATION_MS,
} from '../../engine/constructionBatchHelper';
import { isTerritoryCoastal } from '../../engine/worldBuilder';
import {
  BUILDING_CLEAR_HIGHLIGHTS,
  BUILDING_DETAILS,
  BUILDING_PURPOSE,
  formatSpecialtyDescription,
  formatSpecialtyNumericBonuses,
  previewBuildingConcreteImpact,
} from '../../engine/buildingImpactPreview';
import { BUILDING_MAINTENANCE_GOLD_PER_LEVEL } from '../../engine/simulationEngine';
import {
  canAddBuildingToProvinceSlot,
  computeNationConstructionCapacity,
  computeNationEnergyProfile,
  computeProvinceBuildingSlots,
  getBuildingLevelTechRequirement,
  getEffectiveBuildingMaxLevel,
  REMOVED_ENERGY_BUILDING_TYPES,
} from '../../engine/energyAndConstructionEngine';
import { computeNationStrategicStockpileProfile } from '../../engine/strategicEquipmentEconomy';
import { calculateBuildingConstructionDays, getBuildingDurationMultiplier } from '../../engine/constructionDuration';
import {
  computeBuildingLegacyCost,
  getNationLegacyPoints,
} from '../../engine/civilizationLegacyEngine';
import { cleanProvinceName } from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';
import { getBuildingArtwork, getSpecialtyArtwork } from './buildingArtwork';
import { ConstructionCatalogCard } from './ConstructionCatalogCard';
import { HOI4_HYBRID_PROFILE_ID } from '../../data/modProfiles';
import { useModProfiles } from '../../hooks/useModProfiles';
import { Hoi4ConstructionPanel } from '../hud/hoi4/Hoi4ConstructionPanel';
import {
  BUILDING_CATEGORY_MAP,
  BUILDING_DISPLAY_ORDER,
  BUILDING_GLYPH_MAP,
  CATEGORY_SECTION_TITLE_MAP,
  CONSTRUCTION_SECTION_ORDER,
  ConstructionBatchReviewForItem,
  ConstructionCatalogItem,
  ConstructionCategory,
  ConstructionCityPickerToolbar,
  ConstructionTelemetryStrip,
  LockedResourcesSection,
} from './ConstructionDrawerSubparts';

export const ConstructionDrawer: React.FC<CommandDrawersProps> = (props) => {
  const { activeProfile } = useModProfiles();
  if (activeProfile.id === HOI4_HYBRID_PROFILE_ID) {
    return <Hoi4ConstructionPanel {...props} />;
  }
  return <ClassicConstructionDrawer {...props} />;
};

const ClassicConstructionDrawer: React.FC<CommandDrawersProps> = ({
  playerNation,
  selectedTerritory,
  territories,
  onUpgradeBuilding,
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
  const [batchReviewItemId, setBatchReviewItemId] = useState<string | null>(null);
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
  const catalogScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (viewMode === 'CATALOG' && catalogScrollRef.current) {
      catalogScrollRef.current.scrollTop = 0;
    }
  }, [category, viewMode]);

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

  const playerLegacyPoints = getNationLegacyPoints(playerNation);

  const buildDurationMult = useMemo(
    () => getBuildingDurationMultiplier(playerNation, gameMode),
    [playerNation, gameMode]
  );

  const nationEnergyProfile = useMemo(
    () => computeNationEnergyProfile(playerNation, ownedTerritories),
    [playerNation, ownedTerritories]
  );

  const nationConstructionCap = useMemo(
    () => computeNationConstructionCapacity(playerNation, territories),
    [playerNation, territories]
  );

  const strategicStockpileProfile = useMemo(
    () =>
      computeNationStrategicStockpileProfile({
        nation: playerNation,
        territories,
        gameMode,
      }),
    [playerNation, territories, gameMode]
  );

  const getBuildingCostAndDays = (
    defBaseCost: number,
    defBaseBuildDays: number,
    currentLvl: number
  ) => {
    const cost = computeBuildingUpgradeCost(defBaseCost, currentLvl, playerNation);
    const totalDays = calculateBuildingConstructionDays(defBaseBuildDays, currentLvl, buildDurationMult);
    return { cost, totalDays };
  };

  // Strictly hide buildings whose requiredTechId is NOT unlocked yet, sorted in logical category progression
  const catalogItems = useMemo<ConstructionCatalogItem[]>(() => {
    const unlockedTechs = playerNation.unlockedTechs || [];
    const bldItems: ConstructionCatalogItem[] = BUILDINGS.filter(
      (b) =>
        !REMOVED_ENERGY_BUILDING_TYPES.has(b.id) &&
        (!b.requiredTechId || unlockedTechs.includes(b.requiredTechId))
    )
      .slice()
      .sort(
        (a, b) =>
          (BUILDING_DISPLAY_ORDER[a.id] ?? 99) - (BUILDING_DISPLAY_ORDER[b.id] ?? 99)
      )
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

    const specItems: ConstructionCatalogItem[] = SPECIALTY_PRODUCTION_OPTIONS.map(
      (opt) => {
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
      }
    );

    return [...bldItems, ...specItems];
  }, [gameMode, playerNation.unlockedTechs, playerNation.capitalInvestmentTier]);

  // Built / Eligible counts + ongoing progress + affordable batch plan per item
  const itemCountsAndStats = useMemo(() => {
    const map: Record<
      string,
      {
        builtCount: number;
        maxedCount: number;
        eligibleTotal: number;
        queuedCount: number;
        maxPct: number;
        batchPlan: ReturnType<typeof computeAffordableBatchPlan>;
      }
    > = {};
    for (const item of catalogItems) {
      let builtCount = 0;
      let maxedCount = 0;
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
            const lvl = t.buildings?.[item.buildingType] || 0;
            if (lvl > 0) builtCount += 1;
            if (lvl >= item.maxLevel) maxedCount += 1;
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
            const elig = getSpecialtyTerritoryEligibility(t, item.option, playerNation);
            if (elig.currentLvl > 0) builtCount += 1;
            if (elig.reason === 'MAXED') maxedCount += 1;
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

      map[item.id] = { builtCount, maxedCount, eligibleTotal, queuedCount, maxPct, batchPlan };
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
    return visibleCatalogItems
      .filter((item) => item.categories.includes(category))
      .sort((a, b) => {
        const aPrimary = a.categories[0] === category ? 0 : 1;
        const bPrimary = b.categories[0] === category ? 0 : 1;
        return aPrimary - bPrimary;
      });
  }, [visibleCatalogItems, category]);

  const groupedCatalogSections = useMemo(() => {
    if (category !== 'ALL') {
      return [{ id: category, title: null as string | null, items: filteredItems }];
    }
    return CONSTRUCTION_SECTION_ORDER.map((secId) => ({
      id: secId,
      title: CATEGORY_SECTION_TITLE_MAP[secId],
      items: visibleCatalogItems.filter((item) => item.categories[0] === secId),
    })).filter((sec) => sec.items.length > 0);
  }, [category, filteredItems, visibleCatalogItems]);

  const activeItem =
    filteredItems.find((i) => i.id === selectedItemId) ??
    filteredItems[0] ??
    visibleCatalogItems[0] ??
    null;

  useEffect(() => {
    if (activeItem && activeItem.id !== selectedItemId) {
      setSelectedItemId(activeItem.id);
    }
  }, [activeItem, selectedItemId]);

  useEffect(() => {
    if (!onChangeConstructionSelection) return;
    if (!activeItem) {
      if (activeConstructionSelection !== null) {
        onChangeConstructionSelection(null);
      }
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
  }, [activeItem, activeConstructionSelection, onChangeConstructionSelection]);

  useEffect(() => {
    return () => {
      onChangeConstructionSelection?.(null);
    };
  }, [onChangeConstructionSelection]);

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
      if (!plan || plan.affordableCount === 0 || plan.affordableTerritoryIds.length === 0) {
        setCompletedFlash({ itemId: item.id, label: 'Bütçe / Uygun Şehir Yetersiz' });
        if (flashTimerRef.current !== null) {
          window.clearTimeout(flashTimerRef.current);
        }
        flashTimerRef.current = window.setTimeout(() => {
          setCompletedFlash(null);
        }, 1500);
        return;
      }

      if (item.kind === 'BUILDING') {
        if (onBatchUpgradeBuilding) {
          onBatchUpgradeBuilding(item.buildingType);
        } else {
          plan.affordableTerritoryIds.forEach((tid) =>
            onUpgradeBuilding(tid, item.buildingType)
          );
        }
      } else if (onInvestSpecialtyProduction) {
        onInvestSpecialtyProduction(plan.affordableTerritoryIds, item.option.id);
      }

      const flashMsg = `${plan.affordableCount} Şehirde Başlatıldı (-${plan.totalGoldCost.toLocaleString('tr-TR')}A${plan.totalLegacyCost > 0 ? ` · ${plan.totalLegacyCost.toLocaleString('tr-TR')}M` : ''})`;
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
            disabledReason = `Yuva Dolu (${slotInfo.usedSlots}/${slotInfo.maxSlots})`;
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
            slotLabel: `Yuva ${slotInfo.usedSlots}/${slotInfo.maxSlots}`,
            energyDelta: concreteImpact.energyDelta,
            gainLabel:
              currentLvl >= activeItem.maxLevel
                ? 'Azami seviye'
                : concreteImpact.summaryText,
          };
        } else {
          const opt = activeItem.option;
          const wrongResource = t.resource !== opt.resource;
          const elig = getSpecialtyTerritoryEligibility(t, opt, playerNation);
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
            disabledReason = `Yuva Dolu (${slotInfo.usedSlots}/${slotInfo.maxSlots})`;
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
            slotLabel: `Yuva ${slotInfo.usedSlots}/${slotInfo.maxSlots}`,
            energyDelta: concreteImpact.energyDelta,
            gainLabel:
              elig.reason === 'MAXED'
                ? 'Azami seviye'
                : `${formatSpecialtyNumericBonuses(opt.gdpBonus, opt.buildingBoost, opt.shortName)[0]} · ${concreteImpact.summaryText}`,
          };
        }
      })
      .filter((row) => !row.isHiddenIncompatible)
      .sort((a, b) => {
        // Keep maxed cities at the bottom, but keep eligible & in-progress cities in a stable order
        // so clicking "İnşa Et" immediately locks that exact row into "İnşada %0" right under the pointer.
        if (a.isMaxed !== b.isMaxed) return a.isMaxed ? 1 : -1;
        return (
          Number(b.territory.isCapital) - Number(a.territory.isCapital) ||
          b.territory.baseGdp - a.territory.baseGdp
        );
      });
  }, [
    activeItem,
    ownedTerritories,
    playerNation,
    buildDurationMult,
    nationConstructionCap.activeCount,
    nationConstructionCap.maxConcurrent,
    nationConstructionCap.remainingSlots,
  ]);

  const handleCityClick = (row: (typeof cityRows)[number]) => {
    if (!activeItem || !row.eligible) return;
    const city = row.territory;
    const queue = city.constructionQueue || [];
    const targetBld =
      activeItem.kind === 'BUILDING'
        ? activeItem.buildingType
        : activeItem.option.buildingBoost;
    if (queue.some((q) => q.building === targetBld)) return;
    sound.playClick();
    if (activeItem.kind === 'BUILDING') {
      onUpgradeBuilding(city.id, activeItem.buildingType);
    } else if (onInvestSpecialtyProduction) {
      onInvestSpecialtyProduction([city.id], activeItem.option.id);
    }
  };

  const activeItemStats = activeItem ? itemCountsAndStats[activeItem.id] : null;
  const hasBatchAction = activeItem?.kind === 'BUILDING'
    ? Boolean(onBatchUpgradeBuilding || onUpgradeBuilding)
    : Boolean(onInvestSpecialtyProduction);

  return (
    <div
      className="flex flex-col flex-1 gap-1.5 h-full max-h-full min-h-0 overflow-hidden"
      data-testid="construction-drawer"
      data-construction-view={viewMode}
    >
      {/* Unified Sticky Top HUD: Şantiye Capacity + Monthly Resource Strip (+ Category Tabs in CATALOG mode) */}
      <div
        data-testid="construction-sticky-header"
        className="sticky top-0 z-40 shrink-0 flex flex-col gap-1.5 bg-[#0f0d0a]/98 pb-1 border-b border-[#caa15a]/20"
      >
        <ConstructionTelemetryStrip
          cap={nationConstructionCap}
          energy={nationEnergyProfile}
          stockpiles={strategicStockpileProfile}
          gameMode={gameMode}
        />

        {viewMode === 'CATALOG' && (
          <div className="space-y-1 shrink-0">
            <div
              role="tablist"
              aria-label="İnşaat kategorileri"
              className="landscape-construction-category-tabs grid grid-cols-6 gap-1 bg-[#100d09] p-1 rounded-xl border border-[#caa15a]/30"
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
                    className={`landscape-construction-category-tab min-h-[40px] sm:min-h-[34px] px-1 py-1 rounded-lg text-[10.5px] font-bold transition-colors truncate whitespace-nowrap cursor-pointer ${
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

            <div className="flex items-center justify-between gap-2 px-1 text-[10px] leading-tight text-[#d6c8b0]">
              <span className="truncate">
                Dokun: Şehir seç · Basılı tut: Çoklu inşa
              </span>
              <span className="font-mono-num tabular-nums text-[#e0b86e] font-bold shrink-0">
                {filteredItems.length} Yapı
              </span>
            </div>
          </div>
        )}
      </div>

      {viewMode === 'CATALOG' ? (
        <>
          {/* Compact Illustrated Oil-Painting Building Cards (Only this region scrolls) */}
          <div
            ref={catalogScrollRef}
            data-testid="construction-catalog-list"
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y [-webkit-overflow-scrolling:touch] pr-0.5 pb-2 space-y-1.5"
          >
            {groupedCatalogSections.map((section) => (
              <div
                key={section.id}
                data-testid={
                  section.title ? `construction-section-${section.id}` : undefined
                }
                className="space-y-1.5"
              >
                {section.title && (
                  <div className="flex items-center justify-between gap-2 px-2 py-1 mt-1 first:mt-0 rounded-lg bg-[#120e0a] border border-[#caa15a]/25">
                    <span className="text-[10.5px] font-display font-bold uppercase tracking-wider text-[#e0b86e]">
                      {section.title}
                    </span>
                    <span className="text-[10px] font-mono-num tabular-nums font-bold text-[#a99b84]">
                      {section.items.length}
                    </span>
                  </div>
                )}

                {section.items.map((item) => {
                  const stats = itemCountsAndStats[item.id] || {
                    builtCount: 0,
                    maxedCount: 0,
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
                      remainingConstructionSlots: nationConstructionCap.remainingSlots,
                    },
                  };
                  const displayCost =
                    item.kind === 'BUILDING'
                      ? computeBuildingUpgradeCost(item.baseCost, 0, playerNation)
                      : item.baseCost;
                  const displayDays =
                    item.kind === 'BUILDING'
                      ? calculateBuildingConstructionDays(item.baseBuildDays, 0, buildDurationMult)
                      : item.baseBuildDays;
                  const isHoldingThis = holdState?.itemId === item.id;

                  return (
                    <ConstructionCatalogCard
                      key={item.id}
                      item={item}
                      stats={stats}
                      isSelected={activeItem?.id === item.id}
                      isInfoOpen={expandedInfoId === item.id}
                      isHoldingThis={isHoldingThis}
                      holdPct={isHoldingThis ? holdState.pct : 0}
                      flashLabel={completedFlash?.itemId === item.id ? completedFlash.label : null}
                      imgBroken={Boolean(brokenArtworkIds[item.id])}
                      displayCost={displayCost}
                      displayDays={displayDays}
                      nationEnergyProfile={nationEnergyProfile}
                      playerNation={playerNation}
                      selectedTerritory={selectedTerritory}
                      gameMode={gameMode}
                      onImageError={(itemId) =>
                        setBrokenArtworkIds((prev) => ({
                          ...prev,
                          [itemId]: true,
                        }))
                      }
                      onPointerDown={startHoldForItem}
                      onPointerMove={handleHoldPointerMove}
                      onCancelHold={cancelHoldTimer}
                      onSelectItem={(selected) => {
                        if (didCompleteHoldRef.current) {
                          didCompleteHoldRef.current = false;
                          return;
                        }
                        sound.playClick();
                        setBatchReviewItemId(null);
                        setSelectedItemId(selected.id);
                        setViewMode('CITIES');
                      }}
                      onOpenBatchReview={(selected) => {
                        sound.playClick();
                        setSelectedItemId(selected.id);
                        setViewMode('CITIES');
                        setBatchReviewItemId(selected.id);
                      }}
                      onToggleInfo={(itemId) => {
                        sound.playClick();
                        setExpandedInfoId((prev) => (prev === itemId ? null : itemId));
                      }}
                    />
                  );
                })}
              </div>
            ))}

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
            <ConstructionCityPickerToolbar
              plan={activeItemStats?.batchPlan}
              onBack={() => {
                sound.playClick();
                setBatchReviewItemId(null);
                setViewMode('CATALOG');
              }}
              onReview={() => {
                sound.playClick();
                setBatchReviewItemId(activeItem.id);
              }}
            />

            <div className="rounded-xl overflow-hidden border border-[#caa15a]/45 bg-[#17120d] shrink-0">
              <div
                className="relative h-[54px] w-full overflow-hidden"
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
                <div className="absolute bottom-1 inset-x-2.5 flex items-end justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-display text-xs sm:text-sm font-bold text-[#faf3e3] truncate">
                      {activeItem.title}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 text-[9.5px] font-mono-num font-bold text-emerald-400">
                      {activeItem.numericBonuses.map((line, i) => (
                        <span key={i} className="truncate">
                          {line}
                        </span>
                      ))}
                    </div>
                  </div>
                  <span className="font-mono-num tabular-nums text-[10px] font-extrabold text-emerald-300 shrink-0">
                    {cityRows.filter((r) => r.eligible).length} Uygun
                  </span>
                </div>
              </div>
            </div>
            {batchReviewItemId === activeItem.id && activeItemStats && (
              <ConstructionBatchReviewForItem
                item={activeItem}
                plan={activeItemStats.batchPlan}
                territories={territories}
                durationMultiplier={buildDurationMult}
                canExecute={hasBatchAction}
                onCancel={() => setBatchReviewItemId(null)}
                onConfirm={() => {
                  if (activeItemStats.batchPlan.affordableCount === 0) return;
                  executeBatchBuildForItem(activeItem);
                  setBatchReviewItemId(null);
                }}
              />
            )}

            <div
              data-testid="construction-city-list"
              className="space-y-1 flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y [-webkit-overflow-scrolling:touch] pr-0.5 pb-1"
            >
            <div data-testid="construction-cost-explanation" className="text-[10.5px] leading-snug text-[#d6c8b0] px-1.5 py-1 rounded-lg bg-[#120e0a] border border-[#caa15a]/20">
              İnşa bedeli tek seferlik Altın (A) ve varsa Miras (M) tutarıdır. Bitince seviye başı <strong className="text-[#f3d285]">{Math.round((BUILDING_MAINTENANCE_GOLD_PER_LEVEL[activeItem.kind === 'BUILDING' ? activeItem.buildingType : activeItem.option.buildingBoost] ?? 0.5) * 30).toLocaleString('tr-TR')} Altın/ay</strong> temel bakım işler.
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
                        onClick={() => handleCityClick(row)}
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
