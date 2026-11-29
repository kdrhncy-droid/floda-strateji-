import React, { useEffect, useMemo, useState } from 'react';
import { Check, Coins, Hammer, Info, MapPin, Star } from 'lucide-react';
import { BuildingType, Territory } from '../../types/game';
import { CommandDrawersProps } from './drawerTypes';
import { BUILDINGS, getBuildingDisplayName } from '../../data/world2026Data';
import {
  SPECIALTY_PRODUCTION_OPTIONS,
  SpecialtyProductionOption,
  getSpecialtyTerritoryEligibility,
} from '../../engine/empireAndArmyActions';
import { isTerritoryCoastal } from '../../engine/worldBuilder';
import { computeTechAdvantageModifiers } from '../../engine/researchAndAdvantagesEngine';
import {
  computeBuildingLegacyCost,
  computeCivilizationLegacyModifiers,
  getNationLegacyPoints,
} from '../../engine/civilizationLegacyEngine';
import { cleanProvinceName } from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';
import {
  AoH3GlyphName,
  AoH3GlyphSvg,
  ResourceSvg,
} from '../illustrations/AoH3Illustrations';
import {
  getBuildingArtwork,
  getSpecialtyArtwork,
} from './buildingArtwork';
import { TechArtworkAsset } from './techArtwork';

type ConstructionCategory = 'ALL' | 'ECONOMY' | 'SCIENCE' | 'DIPLOMACY' | 'MILITARY';

type ConstructionCatalogItem =
  | {
      kind: 'BUILDING';
      id: string;
      buildingType: BuildingType;
      title: string;
      description: string;
      numericBonuses: string[];
      categories: Exclude<ConstructionCategory, 'ALL'>[];
      baseCost: number;
      baseBuildDays: number;
      maxLevel: number;
      requiresCoastal?: boolean;
      requiresCapital?: boolean;
      requiredTechId?: string;
      glyph: AoH3GlyphName;
      artwork: TechArtworkAsset;
    }
  | {
      kind: 'SPECIALTY';
      id: string;
      option: SpecialtyProductionOption;
      title: string;
      description: string;
      numericBonuses: string[];
      categories: Exclude<ConstructionCategory, 'ALL'>[];
      baseCost: number;
      baseBuildDays: number;
      maxLevel: number;
      artwork: TechArtworkAsset;
    };

const BUILDING_CATEGORY_MAP: Record<BuildingType, Exclude<ConstructionCategory, 'ALL'>[]> = {
  factory: ['ECONOMY'],
  tradeHub: ['ECONOMY', 'DIPLOMACY'],
  supplyDepot: ['ECONOMY', 'MILITARY'],
  shipyard: ['ECONOMY', 'DIPLOMACY'],
  mint: ['ECONOMY'],
  granary: ['ECONOMY'],
  school: ['SCIENCE'],
  highSchool: ['SCIENCE'],
  university: ['SCIENCE'],
  capitalPalace: ['DIPLOMACY'],
  barracks: ['MILITARY'],
  armyHearth: ['MILITARY'],
  fortress: ['MILITARY'],
  artilleryFoundry: ['MILITARY', 'ECONOMY'],
  courthouse: ['DIPLOMACY', 'ECONOMY'],
  roadNetwork: ['ECONOMY', 'MILITARY'],
  observatory: ['SCIENCE'],
  monument: ['DIPLOMACY', 'ECONOMY'],
  nationalMuseum: ['DIPLOMACY', 'SCIENCE'],
};

const BUILDING_GLYPH_MAP: Record<BuildingType, AoH3GlyphName> = {
  factory: 'hammer',
  barracks: 'sword',
  armyHearth: 'shield',
  fortress: 'fortress',
  artilleryFoundry: 'artillery',
  courthouse: 'scale',
  roadNetwork: 'speed',
  observatory: 'science',
  school: 'book',
  highSchool: 'crown',
  university: 'science',
  capitalPalace: 'star',
  tradeHub: 'handshake',
  supplyDepot: 'scale',
  shipyard: 'anchor',
  mint: 'gold',
  granary: 'shield',
  monument: 'crown',
  nationalMuseum: 'book',
};

const BUILDING_NUMERIC_BONUSES: Record<BuildingType, string[]> = {
  factory: ['Üretim Geliri: +%13', 'Aylık Gelir: +9 Altın'],
  tradeHub: ['Ticaret Geliri: +%12', 'Vergi Verimi: +%5'],
  supplyDepot: ['İkmal Limiti: +12.000', 'Bakım Maliyeti: -%8'],
  shipyard: ['Deniz Ticareti: +%14', 'Filo Hızı: +%12'],
  mint: ['Vergi Verimi: +%10', 'Enflasyon: -%0.4/ay'],
  granary: ['Nüfus Artışı: +%14', 'İnsan Gücü: +180/ay'],
  school: ['Günlük Bilim: +1.4 RP', 'Tek. Tavanı: +0.25'],
  highSchool: ['Günlük Bilim: +2.6 RP', 'Üretim: +%4'],
  university: ['Günlük Bilim: +4.5 RP', 'Miras: +0.20/ay'],
  capitalPalace: ['Miras: +1.85/ay', 'Vergi: +%8 · Bilim: +3.5'],
  monument: ['Miras: +0.35/ay', 'İstikrar & Prestij: +4'],
  nationalMuseum: ['Miras: +1.65/ay', 'Günlük Bilim: +1.2 RP'],
  barracks: ['İnsan Gücü: +320/ay', 'Garnizon Kapasitesi: +%15'],
  armyHearth: ['Asker Bakımı: -%12', 'Eğitim Süresi: -%15'],
  fortress: ['Savunma Bonusu: +%25', 'Kuşatma Direnci: +%30'],
  artilleryFoundry: ['Topçu Gücü: +%14', 'Kuşatma Hızı: +%12'],
  courthouse: ['Huzursuzluk: -%18', 'Asimilasyon Hızı: +%15'],
  roadNetwork: ['Yürüyüş Hızı: +%18', 'Ticaret Akışı: +%10'],
  observatory: ['Günlük Bilim: +3.8 RP', 'Miras: +0.20/ay'],
};

function getCityBeforeAfterGain(
  item: ConstructionCatalogItem,
  t: Territory,
  currentLvl: number
): string {
  if (item.kind === 'SPECIALTY') {
    return `+${item.option.gdpBonus} Üretim`;
  }
  switch (item.buildingType) {
    case 'factory':
      return `+${Math.round(Math.max(8, t.baseGdp * 0.16))}A/ay`;
    case 'tradeHub':
      return `+${Math.round(Math.max(10, t.baseGdp * 0.18))}A/ay`;
    case 'mint':
      return `Vergi +%${(currentLvl + 1) * 12}`;
    case 'granary':
      return `+${(currentLvl + 1) * 180} İG/ay`;
    case 'barracks':
      return `+${(currentLvl + 1) * 320} İG/ay`;
    case 'armyHearth':
      return `Bakım -%${Math.min(60, (currentLvl + 1) * 12)}`;
    case 'fortress':
      return `Sav. +%${(currentLvl + 1) * 25}`;
    case 'school':
      return `+1.4 RP/g`;
    case 'highSchool':
      return `+2.6 RP/g`;
    case 'university':
      return `+4.5 RP/g`;
    case 'observatory':
      return `+3.8 RP/g`;
    case 'capitalPalace':
      return `+1.85 Miras/ay`;
    case 'monument':
      return `+0.35 Miras/ay`;
    case 'nationalMuseum':
      return `+1.65 Miras/ay`;
    case 'roadNetwork':
      return `Hız +%${(currentLvl + 1) * 18}`;
    case 'supplyDepot':
      return `İkmal +12B`;
    case 'shipyard':
      return `Tic. +%${(currentLvl + 1) * 22}`;
    case 'courthouse':
      return `Huzur +%18`;
    case 'artilleryFoundry':
      return `Topçu +%14`;
    default:
      return `Sv.${currentLvl} → ${currentLvl + 1}`;
  }
}

export const ConstructionDrawer: React.FC<CommandDrawersProps> = ({
  playerNation,
  territories,
  onUpgradeBuilding,
  onInvestSpecialtyProduction,
  activeConstructionSelection,
  onChangeConstructionSelection,
  onSelectTerritory,
  gameMode = 'EMPIRES_1440',
}) => {
  const [category, setCategory] = useState<ConstructionCategory>('ALL');
  const [selectedItemId, setSelectedItemId] = useState<string>('bld:factory');
  const [expandedInfoId, setExpandedInfoId] = useState<string | null>(null);
  const [brokenArtworkIds, setBrokenArtworkIds] = useState<Record<string, boolean>>({});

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
    return m;
  }, [playerNation.unlockedTechs, advMods.buildCostMult, legMods.buildCostMult]);

  const buildDurationMult = useMemo(() => {
    let durMult = advMods.buildDurationMult * legMods.buildDurationMult;
    const techs = playerNation.unlockedTechs || [];
    if (techs.includes('adm_3b')) durMult *= 0.82;
    if (techs.includes('eco_11b')) durMult *= 0.9;
    return durMult;
  }, [playerNation.unlockedTechs, advMods.buildDurationMult, legMods.buildDurationMult]);

  const getBuildingCostAndDays = (
    defBaseCost: number,
    defBaseBuildDays: number,
    currentLvl: number
  ) => {
    const cost = Math.max(
      80,
      Math.round(defBaseCost * Math.pow(1.35, currentLvl) * buildCostMult)
    );
    const baseBuildDays = Math.max(110, (defBaseBuildDays || 145) + currentLvl * 65);
    const totalDays = Math.max(70, Math.round(baseBuildDays * buildDurationMult));
    return { cost, totalDays };
  };

  // Task 5.2: Strictly HIDE buildings whose requiredTechId is NOT unlocked yet
  const catalogItems = useMemo<ConstructionCatalogItem[]>(() => {
    const unlockedTechs = playerNation.unlockedTechs || [];
    const bldItems: ConstructionCatalogItem[] = BUILDINGS.filter(
      (b) => !b.requiredTechId || unlockedTechs.includes(b.requiredTechId)
    ).map((b) => ({
      kind: 'BUILDING',
      id: `bld:${b.id}`,
      buildingType: b.id,
      title: getBuildingDisplayName(b, gameMode) || b.id,
      description: b.description,
      numericBonuses: BUILDING_NUMERIC_BONUSES[b.id] || [b.effectSummary],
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
        description: opt.description,
        numericBonuses: [
          `Üretim Değeri: +${opt.gdpBonus}`,
          `Aylık Gelir: +${Math.round(opt.gdpBonus * 1.4)} Altın`,
        ],
        categories: ['ECONOMY'],
        baseCost: opt.costGold,
        baseBuildDays: opt.buildDays,
        maxLevel: 5,
        artwork: getSpecialtyArtwork(opt.id),
      })
    );

    return [...bldItems, ...specItems];
  }, [gameMode, playerNation.unlockedTechs]);

  // Built / Eligible counts + ongoing progress per item
  const itemCountsAndStats = useMemo(() => {
    const map: Record<
      string,
      { builtCount: number; eligibleTotal: number; queuedCount: number; maxPct: number }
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
      map[item.id] = { builtCount, eligibleTotal, queuedCount, maxPct };
    }
    return map;
  }, [catalogItems, ownedTerritories, playerNation.capitalTerritoryId]);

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
    filteredItems.find((i) => i.id === selectedItemId) ?? filteredItems[0] ?? null;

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
            gainLabel: getCityBeforeAfterGain(activeItem, t, currentLvl),
          };
        } else {
          const opt = activeItem.option;
          const wrongResource = t.resource !== opt.resource;
          const elig = getSpecialtyTerritoryEligibility(t, opt);
          const queueIdx = queue.findIndex((q) => q.building === opt.buildingBoost);
          const queueItem = queueIdx >= 0 ? queue[queueIdx] : undefined;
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
            gainLabel: getCityBeforeAfterGain(activeItem, t, elig.currentLvl),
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
  }, [activeItem, ownedTerritories, playerNation, buildCostMult, buildDurationMult]);

  const handleCityClick = (city: Territory) => {
    if (!activeItem) return;
    sound.playClick();
    if (activeItem.kind === 'BUILDING') {
      onUpgradeBuilding(city.id, activeItem.buildingType);
    } else if (onInvestSpecialtyProduction) {
      onInvestSpecialtyProduction([city.id], activeItem.option.id);
    }
  };

  return (
    <div
      className="flex flex-col gap-2 lg:h-full lg:min-h-0"
      data-testid="construction-drawer"
    >
      {/* Compact Treasury + Active Open-Map Build Indicator */}
      <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[#19140e] border border-[#caa15a]/40 text-[11px] shrink-0">
        <span className="inline-flex items-center gap-1.5 font-bold text-[#f3ead7] min-w-0">
          <Hammer className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
          <span className="truncate">
            {activeItem ? `${activeItem.title} · Haritadan tıkla` : 'Yapı Seçin'}
          </span>
        </span>
        <span className="font-mono-num font-extrabold text-[#e0b86e] shrink-0">
          {Math.floor(playerNation.treasury).toLocaleString('tr-TR')}A
        </span>
      </div>

      {/* Category Filter Bar */}
      <div
        role="tablist"
        aria-label="İnşaat kategorileri"
        className="grid grid-cols-5 gap-1 bg-[#100d09] p-1 rounded-xl border border-[#caa15a]/30 shrink-0"
      >
        {(
          [
            { id: 'ALL', label: 'Tümü' },
            { id: 'ECONOMY', label: 'Ekonomi' },
            { id: 'SCIENCE', label: 'Bilim' },
            { id: 'DIPLOMACY', label: 'İdare' },
            { id: 'MILITARY', label: 'Askeri' },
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
                    : visibleCatalogItems.filter((item) => item.categories.includes(tab.id));
                if (nextList.length > 0 && !nextList.some((i) => i.id === selectedItemId)) {
                  setSelectedItemId(nextList[0].id);
                }
              }}
              className={`min-h-[32px] px-1 py-1 rounded-lg text-[10.5px] font-bold transition-colors truncate cursor-pointer ${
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

      {/* AoH3 Vertical Oil-Painting Building Cards (No Locked Buildings, Zero Prose Paragraphs) */}
      <div className="space-y-1.5 max-h-[148px] sm:max-h-[172px] [@media(max-height:540px)]:max-h-[116px] lg:max-h-none lg:flex-[53] lg:min-h-0 overflow-y-auto pr-0.5">
        {filteredItems.map((item) => {
          const isSelected = activeItem?.id === item.id;
          const stats = itemCountsAndStats[item.id] || {
            builtCount: 0,
            eligibleTotal: 0,
            queuedCount: 0,
            maxPct: 0,
          };
          const hasActiveBuild = stats.queuedCount > 0;
          const imgBroken = brokenArtworkIds[item.id];
          const displayCost =
            item.kind === 'BUILDING'
              ? Math.max(80, Math.round(item.baseCost * buildCostMult))
              : item.baseCost;
          const displayDays =
            item.kind === 'BUILDING'
              ? Math.max(70, Math.round(item.baseBuildDays * buildDurationMult))
              : item.baseBuildDays;
          const isInfoOpen = expandedInfoId === item.id;

          return (
            <div
              key={item.id}
              className={`rounded-xl border overflow-hidden transition-all ${
                isSelected
                  ? 'bg-[#221a12] border-[#f0d08a] ring-1 ring-[#e0b86e]/70 shadow-lg'
                  : 'bg-[#17120d] border-[#caa15a]/30 hover:border-[#e0b86e]/65'
              }`}
            >
              <div className="flex items-stretch">
                {/* Left: Prominent Oil-Painting Thumbnail */}
                <button
                  type="button"
                  data-testid={`construction-item-${item.id}`}
                  onClick={() => {
                    sound.playClick();
                    setSelectedItemId(item.id);
                  }}
                  className="flex items-stretch flex-1 min-w-0 text-left cursor-pointer"
                >
                  <div
                    className="relative w-[72px] sm:w-[80px] shrink-0 overflow-hidden border-r border-[#caa15a]/30"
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
                        className="w-full h-full object-cover min-h-[64px]"
                      />
                    )}
                    <div className="absolute top-1 left-1 w-5 h-5 rounded bg-black/70 border border-[#caa15a]/45 flex items-center justify-center text-[#e0b86e]">
                      {item.kind === 'BUILDING' ? (
                        <AoH3GlyphSvg name={item.glyph} className="w-3 h-3" />
                      ) : (
                        <ResourceSvg
                          resource={item.option.resource}
                          className="w-3 h-3"
                        />
                      )}
                    </div>
                    {hasActiveBuild && (
                      <div className="absolute bottom-0 inset-x-0 h-1.5 bg-black/75">
                        <div
                          className="h-full bg-emerald-400"
                          style={{ width: `${Math.max(12, stats.maxPct)}%` }}
                        />
                      </div>
                    )}
                  </div>

                  {/* Center/Right: Title + Built/Eligible + Cost/Days + Bright Emerald Numeric Bonuses */}
                  <div className="flex-1 min-w-0 px-2.5 py-1.5 flex flex-col justify-between gap-0.5">
                    <div className="flex items-start justify-between gap-1.5 min-w-0">
                      <span className="font-display text-[11.5px] font-bold text-[#faf3e3] leading-tight line-clamp-2">
                        {item.title}
                      </span>
                      <span
                        className="font-mono-num text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-[#100d09] border border-[#caa15a]/35 text-[#e0b86e] shrink-0"
                        title="Kurulu / Uygun Eyalet"
                      >
                        {stats.builtCount}/{stats.eligibleTotal}
                      </span>
                    </div>

                    <div className="flex items-center gap-2.5 text-[10.5px] font-mono-num text-[#d8cbb5]">
                      <span className="inline-flex items-center gap-1 text-[#e0b86e] font-bold">
                        <Coins className="w-3 h-3 shrink-0" />
                        <span>{displayCost}A</span>
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#c5b79e]">
                        <Hammer className="w-3 h-3 text-[#caa15a] shrink-0" />
                        <span>{displayDays}g</span>
                      </span>
                      {hasActiveBuild && (
                        <span className="text-emerald-400 font-bold">
                          {stats.queuedCount} İnşada
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-mono-num font-bold text-emerald-400 leading-tight">
                      {item.numericBonuses.map((line, i) => (
                        <span key={i} className="truncate">
                          {line}
                        </span>
                      ))}
                    </div>
                  </div>
                </button>

                {/* Small Info Toggle Icon (Details hidden until clicked) */}
                <button
                  type="button"
                  aria-label={`${item.title} detay bilgisi`}
                  aria-expanded={isInfoOpen}
                  title={item.description}
                  onClick={(e) => {
                    e.stopPropagation();
                    sound.playClick();
                    setExpandedInfoId((prev) =>
                      prev === item.id ? null : item.id
                    );
                  }}
                  className={`w-7 shrink-0 border-l border-[#caa15a]/20 flex items-center justify-center transition-colors cursor-pointer ${
                    isInfoOpen
                      ? 'bg-[#caa15a]/25 text-[#faf3e3]'
                      : 'bg-[#120e0a]/70 text-[#a5967e] hover:text-[#e0b86e]'
                  }`}
                >
                  <Info className="w-3.5 h-3.5" />
                </button>
              </div>

              {isInfoOpen && (
                <div className="px-2.5 py-1.5 border-t border-[#caa15a]/20 bg-[#110d09] text-[10.5px] text-[#cbbda4] leading-snug">
                  {item.description}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Selected Building Eligible Cities List (With Emerald Before -> After Gain) */}
      {activeItem && (
        <div className="bg-[#120e0a] border border-[#caa15a]/35 rounded-xl p-2 flex flex-col gap-1.5 lg:flex-[47] lg:min-h-0">
          <div className="flex items-center justify-between gap-2 px-1 shrink-0">
            <span className="text-[11px] font-bold text-[#e0b86e] truncate">
              {activeItem.title} — Uygun Şehirler
            </span>
            <span className="font-mono-num text-[10px] font-bold text-emerald-400 shrink-0">
              {cityRows.filter((r) => r.eligible).length} Uygun
            </span>
          </div>

          <div
            data-testid="construction-city-list"
            className="space-y-1 max-h-[156px] sm:max-h-[188px] [@media(max-height:540px)]:max-h-[120px] lg:max-h-none lg:flex-1 lg:min-h-0 overflow-y-auto pr-0.5"
          >
            {cityRows.length === 0 ? (
              <div className="p-3 rounded-lg bg-[#17120d] border border-[#caa15a]/20 text-center text-[11px] text-[#9b8e78]">
                Uygun şehir bulunmuyor.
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
                    className={`rounded-lg border px-2 py-1.5 flex items-center justify-between gap-2 transition-colors ${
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
                      className="flex items-center gap-1.5 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      {row.territory.isCapital ? (
                        <Star className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
                      ) : (
                        <MapPin className="w-3.5 h-3.5 text-[#caa15a] shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="text-[11.5px] font-bold text-[#faf3e3] truncate">
                          {cleanProvinceName(row.territory.name)}
                        </div>
                        <div className="text-[10px] font-mono-num flex items-center gap-1.5 truncate">
                          <span className="text-[#b8a990]">
                            Sv.{row.currentLvl}/{row.maxLvl}
                          </span>
                          <span className="text-emerald-400 font-bold">
                            {row.gainLabel}
                          </span>
                          <span className="text-[#9b8e78]">{row.totalDays}g</span>
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      data-testid={`construct-city-btn-${row.territory.id}`}
                      disabled={!clickable}
                      onClick={() => handleCityClick(row.territory)}
                      className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[10.5px] font-extrabold font-mono-num inline-flex items-center gap-1 shrink-0 transition-colors whitespace-nowrap ${
                        clickable
                          ? 'bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-110 text-[#14100c] cursor-pointer shadow'
                          : 'bg-[#1b1510] border border-[#caa15a]/20 text-[#8e806a] cursor-not-allowed'
                      }`}
                    >
                      {row.isMaxed ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" />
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
                          <Coins className="w-3 h-3" />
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
      )}
    </div>
  );
};
